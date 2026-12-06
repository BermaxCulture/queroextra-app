import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Modelo de repasse manual (Path C): o freelancer NAO tem subconta ValidaPay
// (o onboarding PF esta indisponivel). O dinheiro das vagas fica na conta
// master da plataforma. Quando o freelancer pede saque, nao chamamos nenhuma
// API de transferencia: reservamos o saldo liberado (status em_saque) e
// criamos um pedido na fila de repasses (withdrawal_requests). O admin paga a
// chave PIX manualmente e marca como pago no painel, o que libera as
// transacoes para 'sacado' (RPC admin_pay_withdrawal).
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Auth: identifica o usuário via JWT
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'Não autorizado' }, 401)

    const { data: { user }, error: authError } = await createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    ).auth.getUser()

    if (authError || !user) return json({ error: 'Não autorizado' }, 401)

    // Service role para buscar e atualizar dados
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    // Verifica se o usuário tem o tipo freelancer
    const { data: profile } = await supabase
      .from('profiles')
      .select('tipo')
      .eq('id', user.id)
      .single()

    if (profile?.tipo !== 'freelancer') {
      return json({ error: 'Acesso negado: apenas freelancers podem solicitar saques' }, 403)
    }

    // Busca o freelancer vinculado ao usuário autenticado
    const { data: freelancer } = await supabase
      .from('freelancers')
      .select('id, cpf, pix_key, pix_key_type')
      .eq('profile_id', user.id)
      .single()

    if (!freelancer) return json({ error: 'Perfil de freelancer não encontrado' }, 404)

    // Para o repasse manual o admin precisa saber PARA ONDE pagar: chave PIX,
    // tipo da chave e CPF do titular. Sem isso, nao da pra criar o pedido.
    if (!freelancer.pix_key || !freelancer.pix_key_type || !freelancer.cpf) {
      return json({ error: 'Chave PIX ou CPF não configurados. Atualize suas informações de pagamento.' }, 422)
    }

    // Buscar aplicações do freelancer
    const { data: applications } = await supabase
      .from('applications')
      .select('id')
      .eq('freelancer_id', freelancer.id)

    if (!applications || applications.length === 0) {
      return json({ error: 'Nenhuma transação disponível para saque' }, 422)
    }

    const applicationIds = applications.map(app => app.id)

    // Buscar transações com status liberado — mais antigas primeiro, pois
    // vamos consumi-las em ordem (FIFO) pra cobrir o valor solicitado.
    const { data: transactions } = await supabase
      .from('transactions')
      .select('id, valor_liquido, is_test')
      .in('application_id', applicationIds)
      .eq('status', 'liberado')
      .order('created_at', { ascending: true })

    if (!transactions || transactions.length === 0) {
      return json({ error: 'Saldo disponível para saque é zero' }, 422)
    }

    const totalAvailable = transactions.reduce((acc, tx) => acc + Number(tx.valor_liquido), 0)

    // Lê o amount do body (opcional — se não informado, saca tudo)
    let requestedAmount = totalAvailable
    try {
      const body = await req.json().catch(() => ({}))
      if (body?.amount && typeof body.amount === 'number' && body.amount > 0) {
        requestedAmount = body.amount
      }
    } catch { /* body vazio — usa totalAvailable */ }

    if (requestedAmount > totalAvailable) {
      return json({ error: 'O valor solicitado é maior que o saldo disponível' }, 422)
    }

    // Cada transação representa o pagamento de um turno específico — não dá
    // pra sacar "metade" de uma. Consome transações inteiras (mais antigas
    // primeiro) até cobrir o valor pedido; o total final pode ficar um pouco
    // acima do solicitado se não bater exatamente com a soma disponível, mas
    // nunca fica abaixo.
    const selected: typeof transactions = []
    let totalAmount = 0
    for (const tx of transactions) {
      if (totalAmount >= requestedAmount) break
      selected.push(tx)
      totalAmount += Number(tx.valor_liquido)
    }
    const transactionIds = selected.map(tx => tx.id)
    const isTest = selected.every(tx => tx.is_test === true)

    console.log(`[request-withdrawal] Repasse manual de R$${totalAmount} para PIX ${freelancer.pix_key} (freelancer ${freelancer.id})`)

    // Reserva as transações ANTES de criar o pedido — só transiciona quem
    // ainda estiver 'liberado'. Trava otimista: se duas solicitações
    // concorrentes (duplo clique, retry) tentarem sacar o mesmo saldo, só uma
    // reserva todas as linhas; a outra vê `reserved.length` menor e aborta,
    // evitando dois pedidos de repasse sobre o mesmo dinheiro.
    const { data: reserved, error: reserveError } = await supabase
      .from('transactions')
      .update({ status: 'em_saque' })
      .in('id', transactionIds)
      .eq('status', 'liberado')
      .select('id')

    if (reserveError || !reserved || reserved.length !== transactionIds.length) {
      if (reserved && reserved.length > 0) {
        await supabase.from('transactions').update({ status: 'liberado' }).in('id', reserved.map(r => r.id))
      }
      console.error('[request-withdrawal] Corrida detectada ao reservar transações para saque:', reserveError)
      return json({ error: 'Seu saldo mudou nesse instante — tente novamente' }, 409)
    }

    // Cria o pedido de repasse na fila do admin, com o snapshot de PARA ONDE
    // pagar (chave PIX / CPF ficam gravados no pedido, mesmo que o freelancer
    // mude depois).
    const { data: request, error: reqError } = await supabase
      .from('withdrawal_requests')
      .insert({
        freelancer_id: freelancer.id,
        valor: totalAmount,
        pix_key: freelancer.pix_key,
        pix_key_type: freelancer.pix_key_type,
        cpf: freelancer.cpf,
        transaction_ids: transactionIds,
        status: 'pendente',
        is_test: isTest,
      })
      .select('id')
      .single()

    if (reqError || !request) {
      // Não conseguiu registrar o pedido — devolve o saldo reservado pra não
      // deixar o freelancer sem acesso a um dinheiro que não entrou em fila.
      await supabase.from('transactions').update({ status: 'liberado' }).in('id', transactionIds)
      console.error('[request-withdrawal] Erro ao criar pedido de repasse:', reqError)
      return json({ error: 'Não foi possível registrar o pedido de saque. Tente novamente.' }, 500)
    }

    return json({
      success: true,
      message: 'Saque solicitado! O repasse PIX será feito pela equipe em até 1 dia útil.',
      withdrawalId: request.id,
      amount: totalAmount,
    })

  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido'
    console.error('[request-withdrawal] Erro:', message)
    return json({ error: message }, 500)
  }
})

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { validaPayFetch } from '../_shared/validapay.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Repasse automático: o admin aperta "Pagar via ValidaPay" e esta function
// manda o PIX pra chave do freelancer usando /v1/wallet/pix-transfer. Se a
// ValidaPay recusar (ex.: feature desabilitada na conta), NADA é alterado no
// banco e o erro volta pro front — aí o admin usa o repasse manual.
const PIX_TYPE_MAP: Record<string, string> = {
  cpf: 'CPF', telefone: 'PHONE', email: 'EMAIL', chave_aleatoria: 'EVP',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'Não autorizado' }, 401)

    const { data: { user }, error: authError } = await createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    ).auth.getUser()

    if (authError || !user) return json({ error: 'Não autorizado' }, 401)

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    // Só admin
    const { data: profile } = await supabase
      .from('profiles')
      .select('tipo')
      .eq('id', user.id)
      .single()
    if (profile?.tipo !== 'admin') {
      return json({ error: 'Acesso negado' }, 403)
    }

    const { request_id } = await req.json()
    if (!request_id) return json({ error: 'request_id é obrigatório' }, 400)

    const { data: wr, error: wrErr } = await supabase
      .from('withdrawal_requests')
      .select('id, status, valor, pix_key, pix_key_type, cpf, transaction_ids')
      .eq('id', request_id)
      .single()

    if (wrErr || !wr) return json({ error: 'Pedido de repasse não encontrado' }, 404)
    if (wr.status !== 'pendente') return json({ error: `Este pedido já foi ${wr.status}` }, 409)

    // Chama a ValidaPay pra transferir o PIX pra chave do freelancer (terceiro)
    const pixKeyTypeApi = PIX_TYPE_MAP[wr.pix_key_type] ?? String(wr.pix_key_type).toUpperCase()
    const res = await validaPayFetch('/v1/wallet/pix-transfer', {
      method: 'POST',
      body: JSON.stringify({
        amount: Number(wr.valor),
        pixKey: wr.pix_key,
        pixKeyType: pixKeyTypeApi,
        documentNumber: String(wr.cpf).replace(/\D/g, ''),
        description: 'Repasse Quero Extra',
      }),
    })

    if (!res.ok) {
      const errText = await res.text()
      console.error('[pay-withdrawal] ValidaPay recusou:', errText)
      // Nada é alterado — o admin pode cair no repasse manual.
      return json({ error: errText, code: 'VALIDAPAY_ERROR' }, 502)
    }

    const data = await res.json().catch(() => ({}))

    // Sucesso: as transações reservadas viram sacado e o pedido fecha.
    await supabase
      .from('transactions')
      .update({ status: 'sacado' })
      .in('id', wr.transaction_ids)
      .eq('status', 'em_saque')

    await supabase
      .from('withdrawal_requests')
      .update({
        status: 'pago',
        paid_at: new Date().toISOString(),
        paid_by: user.id,
        comprovante: `ValidaPay: ${data?.transferId ?? data?.id ?? 'ok'}`,
      })
      .eq('id', request_id)

    return json({ success: true, automated: true, transfer: data })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido'
    console.error('[pay-withdrawal] Erro:', message)
    return json({ error: message }, 500)
  }
})

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

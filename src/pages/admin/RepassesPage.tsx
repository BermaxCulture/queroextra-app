import * as React from 'react'
import { supabase } from '@/lib/supabase'
import { Button, useToast, EmptyState, ResponsiveSheet, SkeletonCard } from '@/components/ui'
import {
  Banknote, Copy, CheckCircle, XCircle, Clock, User, Hash, FlaskConical,
} from 'lucide-react'

type WithdrawalStatus = 'pendente' | 'pago' | 'cancelado'

interface WithdrawalRequest {
  id: string
  valor: number
  pix_key: string
  pix_key_type: string
  cpf: string
  status: WithdrawalStatus
  created_at: string
  paid_at: string | null
  is_test: boolean
  freelancer: {
    id: string
    profiles: { nome: string | null; email: string | null } | null
  } | null
}

const PIX_TYPE_LABEL: Record<string, string> = {
  cpf: 'CPF', email: 'E-mail', telefone: 'Celular', chave_aleatoria: 'Chave aleatória',
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

export default function RepassesPage() {
  const { showToast } = useToast()
  const [loading, setLoading] = React.useState(true)
  const [requests, setRequests] = React.useState<WithdrawalRequest[]>([])

  // Confirmacao de repasse pago
  const [payTarget, setPayTarget] = React.useState<WithdrawalRequest | null>(null)
  const [processing, setProcessing] = React.useState(false)
  const [autoProcessing, setAutoProcessing] = React.useState(false)

  const fetchRequests = React.useCallback(async () => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('withdrawal_requests')
        .select('id, valor, pix_key, pix_key_type, cpf, status, created_at, paid_at, is_test, freelancer:freelancer_id ( id, profiles:profile_id ( nome, email ) )')
        .order('created_at', { ascending: false })

      if (error) throw error
      setRequests((data as unknown as WithdrawalRequest[]) || [])
    } catch (err: any) {
      console.error('[RepassesPage] Erro ao carregar repasses:', err)
      showToast('Nao foi possivel carregar os repasses.', 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  React.useEffect(() => { fetchRequests() }, [fetchRequests])

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      showToast(`${label} copiado`, 'success')
    } catch {
      showToast('Nao foi possivel copiar', 'error')
    }
  }

  // Repasse automatico: a ValidaPay manda o PIX pra chave do freelancer.
  const payViaValidaPay = async () => {
    if (!payTarget) return
    try {
      setAutoProcessing(true)
      const { data, error } = await supabase.functions.invoke('pay-withdrawal', {
        body: { request_id: payTarget.id },
      })
      if (error) {
        // Em erro HTTP, o motivo real da ValidaPay vem no corpo da resposta.
        let detail = error.message || 'Falha no repasse automatico'
        try {
          const body = await (error as any)?.context?.json?.()
          if (body?.error) detail = body.error
        } catch { /* mantem error.message */ }
        throw new Error(detail)
      }
      if (data?.error) throw new Error(data.error)
      showToast('Repasse enviado pela ValidaPay.', 'success')
      setPayTarget(null)
      await fetchRequests()
    } catch (err: any) {
      showToast(`ValidaPay nao concluiu o repasse: ${err.message}. Use o pagamento manual.`, 'error')
    } finally {
      setAutoProcessing(false)
    }
  }

  // Repasse manual: o admin ja pagou pelo banco e so registra.
  const confirmPay = async () => {
    if (!payTarget) return
    try {
      setProcessing(true)
      const { error } = await supabase.rpc('admin_pay_withdrawal', { p_request_id: payTarget.id })
      if (error) throw error
      showToast('Repasse marcado como pago.', 'success')
      setPayTarget(null)
      await fetchRequests()
    } catch (err: any) {
      showToast(err.message || 'Erro ao marcar repasse como pago', 'error')
    } finally {
      setProcessing(false)
    }
  }

  const cancelRequest = async (req: WithdrawalRequest) => {
    try {
      const { error } = await supabase.rpc('admin_cancel_withdrawal', { p_request_id: req.id })
      if (error) throw error
      showToast('Pedido cancelado. Saldo devolvido ao freelancer.', 'success')
      await fetchRequests()
    } catch (err: any) {
      showToast(err.message || 'Erro ao cancelar pedido', 'error')
    }
  }

  const pendentes = requests.filter(r => r.status === 'pendente')
  const historico = requests.filter(r => r.status !== 'pendente')
  const totalPendente = pendentes.reduce((acc, r) => acc + Number(r.valor), 0)

  const freelancerName = (r: WithdrawalRequest) =>
    r.freelancer?.profiles?.nome || r.freelancer?.profiles?.email || 'Freelancer'

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-h1 font-bold text-qe-gray-900">Repasses</h1>
        <p className="text-[14px] text-qe-gray-500 mt-1">
          Pedidos de saque dos freelancers. Pague a chave PIX pelo seu banco e marque como pago aqui.
        </p>
      </div>

      {loading ? (
        <div className="space-y-4"><SkeletonCard /><SkeletonCard /></div>
      ) : (
        <>
          {/* Pendentes */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-qe-gray-900 flex items-center gap-2">
                <Clock size={16} className="text-amber-500" />
                Pendentes ({pendentes.length})
              </h2>
              {pendentes.length > 0 && (
                <span className="text-[13px] font-bold text-qe-gray-700">
                  Total: {formatCurrency(totalPendente)}
                </span>
              )}
            </div>

            {pendentes.length === 0 ? (
              <EmptyState
                icon={<Banknote size={40} className="text-qe-gray-300" />}
                title="Nenhum repasse pendente"
                description="Quando um freelancer solicitar saque, o pedido aparece aqui."
              />
            ) : (
              pendentes.map((r) => (
                <div key={r.id} className="bg-white rounded-qe-md border border-qe-gray-200 shadow-qe-sm p-5 space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <User size={15} className="text-qe-gray-400 shrink-0" />
                        <span className="font-bold text-qe-gray-900 truncate">{freelancerName(r)}</span>
                        {r.is_test && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                            <FlaskConical size={11} /> Teste
                          </span>
                        )}
                      </div>
                      <p className="text-[12px] text-qe-gray-400 mt-0.5">Solicitado em {formatDate(r.created_at)}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[20px] font-bold text-qe-gray-900">{formatCurrency(Number(r.valor))}</div>
                    </div>
                  </div>

                  {/* Dados para pagar */}
                  <div className="bg-qe-gray-50 border border-qe-gray-100 rounded-qe-sm p-3 space-y-2 text-[13px]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-qe-gray-400">Chave PIX ({PIX_TYPE_LABEL[r.pix_key_type] ?? r.pix_key_type})</span>
                        <p className="font-bold text-qe-gray-900 truncate">{r.pix_key}</p>
                      </div>
                      <Button variant="ghost" size="sm" className="shrink-0 text-qe-gray-500" onClick={() => copy(r.pix_key, 'Chave PIX')}>
                        <Copy size={14} />
                      </Button>
                    </div>
                    <div className="flex items-center gap-2 text-qe-gray-500">
                      <Hash size={13} className="text-qe-gray-400" />
                      <span>CPF do titular: <span className="font-medium text-qe-gray-700">{r.cpf}</span></span>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="font-bold text-qe-error hover:bg-qe-error-bg flex items-center gap-1"
                      onClick={() => cancelRequest(r)}
                    >
                      <XCircle size={15} /> Cancelar
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      className="font-bold flex items-center gap-1"
                      onClick={() => setPayTarget(r)}
                    >
                      <CheckCircle size={15} /> Marcar como pago
                    </Button>
                  </div>
                </div>
              ))
            )}
          </section>

          {/* Historico */}
          {historico.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-[15px] font-bold text-qe-gray-900">Histórico</h2>
              <div className="space-y-2">
                {historico.map((r) => (
                  <div key={r.id} className="bg-white rounded-qe-sm border border-qe-gray-100 px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-qe-gray-900 truncate">{freelancerName(r)}</p>
                      <p className="text-[12px] text-qe-gray-400">
                        {r.status === 'pago'
                          ? `Pago em ${r.paid_at ? formatDate(r.paid_at) : '-'}`
                          : `Cancelado`}
                        {' · '}{r.pix_key}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[14px] font-bold text-qe-gray-700">{formatCurrency(Number(r.valor))}</div>
                      <span className={[
                        'text-[11px] font-bold px-2 py-0.5 rounded-full',
                        r.status === 'pago' ? 'text-green-700 bg-green-100' : 'text-qe-gray-500 bg-qe-gray-100',
                      ].join(' ')}>
                        {r.status === 'pago' ? 'Pago' : 'Cancelado'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Confirmacao de pagamento */}
      <ResponsiveSheet
        open={!!payTarget}
        onClose={() => !processing && !autoProcessing && setPayTarget(null)}
        title="Confirmar repasse"
      >
        {payTarget && (
          <div className="p-4 space-y-5">
            <div className="bg-qe-gray-50 border border-qe-gray-100 rounded-qe-sm p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-qe-gray-500">Valor</span>
                <span className="text-[18px] font-bold text-qe-gray-900">{formatCurrency(Number(payTarget.valor))}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] text-qe-gray-500">PIX ({PIX_TYPE_LABEL[payTarget.pix_key_type] ?? payTarget.pix_key_type})</span>
                <span className="text-[13px] font-bold text-qe-gray-900 truncate">{payTarget.pix_key}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-qe-gray-500">Para</span>
                <span className="text-[13px] font-medium text-qe-gray-700 truncate">{freelancerName(payTarget)}</span>
              </div>
            </div>

            {/* Automatico: a ValidaPay faz o PIX */}
            <div className="space-y-2">
              <Button
                variant="primary"
                size="lg"
                className="w-full font-bold"
                loading={autoProcessing}
                disabled={processing}
                onClick={payViaValidaPay}
              >
                Pagar via ValidaPay
              </Button>
              <p className="text-[12px] text-qe-gray-400 text-center leading-relaxed">
                A ValidaPay envia o PIX direto pra chave do freelancer. Se a conta não tiver
                a transferência liberada, use a opção manual abaixo.
              </p>
            </div>

            {/* Manual: o admin ja pagou pelo banco e so registra */}
            <div className="pt-3 border-t border-qe-gray-100">
              <Button
                variant="secondary"
                size="md"
                className="w-full font-bold"
                loading={processing}
                disabled={autoProcessing}
                onClick={confirmPay}
              >
                Já paguei na mão, registrar
              </Button>
            </div>
          </div>
        )}
      </ResponsiveSheet>
    </div>
  )
}

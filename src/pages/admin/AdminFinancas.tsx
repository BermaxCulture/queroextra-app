import * as React from 'react'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  TrendingUp,
  Users,
} from 'lucide-react'
import { Badge, Button, EmptyState, Select, StatCard, Tabs, useToast } from '@/components/ui'
import { supabase } from '@/lib/supabase'

// ─── Types ───────────────────────────────────────────────────────────────────

interface Transaction {
  id: string
  job_id: string | null
  valor_bruto: number
  taxa_plataforma: number | null
  valor_liquido: number | null
  status: string | null
  em_disputa: boolean
  created_at: string
  jobs?: {
    titulo: string
    companies?: { profiles?: { nome: string | null } | null } | null
  } | null
  applications?: {
    freelancers?: { profiles?: { nome: string } | null } | null
  } | null
}

interface Dispute {
  id: string
  status: string | null
  motivo_disputa: string | null
  disputa_aberta_por: string | null
  disputa_aberta_em: string | null
  jobs: {
    id: string
    titulo: string
    companies?: {
      profile_id: string | null
      profiles?: { nome: string; email: string | null } | null
    } | null
  } | null
  applications: {
    freelancers?: {
      profile_id: string | null
      profiles?: { nome: string; email: string | null } | null
    } | null
  } | null
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

function getPeriodStart(period: string): string | null {
  if (period === 'todos') return null
  const d = new Date()
  d.setDate(d.getDate() - parseInt(period, 10))
  return d.toISOString()
}

function txStatusBadgeVariant(status: string | null): 'pending' | 'confirmed' | 'urgent' {
  if (status === 'liberado' || status === 'sacado') return 'confirmed'
  if (status === 'estornado') return 'urgent'
  return 'pending'
}

function txStatusLabel(status: string | null): string {
  switch (status) {
    case 'pendente': return 'Pendente'
    case 'retido': return 'Retido'
    case 'liberado': return 'Liberado'
    case 'sacado': return 'Sacado'
    case 'estornado': return 'Estornado'
    default: return status ?? '—'
  }
}

function getPageNumbers(current: number, total: number): (number | '...')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages: (number | '...')[] = [1]
  if (current > 3) pages.push('...')
  for (let p = Math.max(2, current - 1); p <= Math.min(total - 1, current + 1); p++) {
    pages.push(p)
  }
  if (current < total - 2) pages.push('...')
  pages.push(total)
  return pages
}

// ─── Constants ───────────────────────────────────────────────────────────────

const TX_PAGE_SIZE = 10

const PERIOD_OPTIONS = [
  { label: 'Todos os períodos', value: 'todos' },
  { label: 'Últimos 7 dias', value: '7' },
  { label: 'Últimos 30 dias', value: '30' },
  { label: 'Últimos 90 dias', value: '90' },
]

const TX_STATUS_OPTIONS = [
  { label: 'Todos os status', value: 'todos' },
  { label: 'Pendente', value: 'pendente' },
  { label: 'Retido', value: 'retido' },
  { label: 'Liberado', value: 'liberado' },
  { label: 'Sacado', value: 'sacado' },
  { label: 'Estornado', value: 'estornado' },
]

const FINANCE_TABS = [
  { value: 'transacoes', label: 'Transações' },
  { value: 'disputas', label: 'Disputas' },
]

// ─── Paginação comum ──────────────────────────────────────────────────────────

const PaginationBar: React.FC<{
  currentPage: number
  totalPages: number
  total: number
  pageSize: number
  unit: string
  onPageChange: (p: number) => void
}> = ({ currentPage, totalPages, total, pageSize, unit, onPageChange }) => (
  <div className="flex items-center justify-between mt-4">
    <p className="text-[13px] text-qe-gray-500">
      Mostrando{' '}
      <span className="font-semibold text-qe-gray-900">
        {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, total)}
      </span>{' '}
      de <span className="font-semibold text-qe-gray-900">{total}</span> {unit}
    </p>
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage === 1}
        aria-label="Página anterior"
        className="w-8 h-8 flex items-center justify-center rounded-qe-sm border border-qe-gray-200 text-qe-gray-500 hover:bg-qe-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
      >
        <ChevronLeft size={16} />
      </button>
      {getPageNumbers(currentPage, totalPages).map((p, i) =>
        p === '...' ? (
          <span key={`ellipsis-${i}`} className="w-8 text-center text-[13px] text-qe-gray-400">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            aria-current={p === currentPage ? 'page' : undefined}
            className={[
              'w-8 h-8 flex items-center justify-center rounded-qe-sm text-[13px] font-semibold border transition-colors',
              p === currentPage
                ? 'bg-qe-yellow border-qe-yellow text-qe-black'
                : 'border-qe-gray-200 text-qe-gray-700 hover:bg-qe-gray-100',
            ].join(' ')}
          >
            {p}
          </button>
        )
      )}
      <button
        type="button"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
        aria-label="Próxima página"
        className="w-8 h-8 flex items-center justify-center rounded-qe-sm border border-qe-gray-200 text-qe-gray-500 hover:bg-qe-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
      >
        <ChevronRight size={16} />
      </button>
    </div>
  </div>
)

// ─── Transações Tab ───────────────────────────────────────────────────────────

const TransacoesTab: React.FC = () => {
  const { showToast } = useToast()
  const [transactions, setTransactions] = React.useState<Transaction[]>([])
  const [loading, setLoading] = React.useState(true)
  const [period, setPeriod] = React.useState('30')
  const [statusFilter, setStatusFilter] = React.useState('todos')
  const [page, setPage] = React.useState(1)

  React.useEffect(() => {
    fetchTransactions(period)
  }, [period])

  const fetchTransactions = async (p: string) => {
    setLoading(true)
    let query = supabase
      .from('transactions')
      .select(
        'id, job_id, valor_bruto, taxa_plataforma, valor_liquido, status, em_disputa, created_at, jobs(titulo, companies(profiles(nome))), applications(freelancers(profiles(nome)))'
      )
      .order('created_at', { ascending: false })

    const since = getPeriodStart(p)
    if (since) query = query.gte('created_at', since)

    const { data, error } = await query
    if (!error && data) {
      setTransactions(data as unknown as Transaction[])
    } else {
      console.error('[FinancasPage] Erro ao carregar transações:', error)
      showToast('Erro ao carregar transações', 'error')
    }
    setLoading(false)
  }

  // KPIs computed from loaded data
  const volumeTotal = transactions.reduce((s, t) => s + (t.valor_bruto ?? 0), 0)
  const taxaTotal = transactions.reduce((s, t) => s + (t.taxa_plataforma ?? 0), 0)
  const liberadoTotal = transactions
    .filter((t) => t.status === 'liberado' || t.status === 'sacado')
    .reduce((s, t) => s + (t.valor_liquido ?? 0), 0)

  const filtered = React.useMemo(
    () =>
      statusFilter === 'todos'
        ? transactions
        : transactions.filter((t) => t.status === statusFilter),
    [transactions, statusFilter]
  )

  const totalPages = Math.max(1, Math.ceil(filtered.length / TX_PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageItems = filtered.slice((currentPage - 1) * TX_PAGE_SIZE, currentPage * TX_PAGE_SIZE)

  React.useEffect(() => { setPage(1) }, [statusFilter])

  return (
    <div className="space-y-5 mt-5">

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Volume Total de Transações"
          value={loading ? '—' : formatBRL(volumeTotal)}
          subtext={loading ? undefined : `${transactions.length} transações no período`}
          icon={<DollarSign size={20} />}
        />
        <StatCard
          label="Taxa Arrecadada pela Plataforma"
          value={loading ? '—' : formatBRL(taxaTotal)}
          icon={<TrendingUp size={20} />}
        />
        <StatCard
          label="Total Liberado a Freelancers"
          value={loading ? '—' : formatBRL(liberadoTotal)}
          subtext={loading ? undefined : `${transactions.filter((t) => t.status === 'liberado' || t.status === 'sacado').length} liberadas/sacadas`}
          icon={<Users size={20} />}
        />
      </div>

      {/* Filtros */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="w-full sm:w-[210px]">
          <Select options={PERIOD_OPTIONS} value={period} onChange={setPeriod} placeholder="Período" />
        </div>
        <div className="w-full sm:w-[200px]">
          <Select options={TX_STATUS_OPTIONS} value={statusFilter} onChange={setStatusFilter} placeholder="Status" />
        </div>
      </div>

      {/* Tabela */}
      <div className="bg-qe-white rounded-qe-md border border-qe-gray-200 shadow-qe-sm overflow-hidden">
        {loading ? (
          <div className="divide-y divide-qe-gray-100">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-4">
                <div className="shimmer h-3.5 w-32 rounded-qe-xs" />
                <div className="shimmer h-3.5 w-28 rounded-qe-xs" />
                <div className="shimmer h-3.5 w-28 rounded-qe-xs" />
                <div className="shimmer h-3.5 w-20 rounded-qe-xs ml-auto" />
                <div className="shimmer h-3.5 w-16 rounded-qe-xs" />
                <div className="shimmer h-3.5 w-16 rounded-qe-xs" />
                <div className="shimmer h-5 w-16 rounded-qe-pill" />
                <div className="shimmer h-3.5 w-20 rounded-qe-xs" />
              </div>
            ))}
          </div>
        ) : pageItems.length === 0 ? (
          <EmptyState
            icon={<DollarSign size={40} />}
            title="Nenhuma transação encontrada"
            description="Tente ajustar os filtros selecionados"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[860px]">
              <thead>
                <tr className="border-b border-qe-gray-200 bg-qe-gray-50">
                  <th className="px-4 py-3.5 text-[11px] font-bold text-qe-gray-400 uppercase tracking-wide whitespace-nowrap">Job</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold text-qe-gray-400 uppercase tracking-wide whitespace-nowrap">Empresa</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold text-qe-gray-400 uppercase tracking-wide whitespace-nowrap">Freelancer</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold text-qe-gray-400 uppercase tracking-wide whitespace-nowrap text-right">Valor Bruto</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold text-qe-gray-400 uppercase tracking-wide whitespace-nowrap text-right">Taxa</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold text-qe-gray-400 uppercase tracking-wide whitespace-nowrap text-right">Valor Líquido</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold text-qe-gray-400 uppercase tracking-wide whitespace-nowrap">Status</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold text-qe-gray-400 uppercase tracking-wide whitespace-nowrap">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-qe-gray-100">
                {pageItems.map((tx) => (
                  <tr key={tx.id} className="hover:bg-qe-gray-50 transition-colors">
                    <td className="px-4 py-3.5">
                      <p className="text-[13px] font-medium text-qe-gray-900 max-w-[150px] truncate">
                        {tx.jobs?.titulo ?? '—'}
                      </p>
                      <p className="text-[11px] text-qe-gray-400 font-mono mt-0.5 max-w-[130px] truncate">
                        {tx.job_id ?? tx.id}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="text-[13px] text-qe-gray-700">
                        {tx.jobs?.companies?.profiles?.nome ?? '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="text-[13px] text-qe-gray-700">
                        {tx.applications?.freelancers?.profiles?.nome ?? '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <span className="text-[13px] font-semibold text-qe-gray-900">
                        {formatBRL(tx.valor_bruto ?? 0)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <span className="text-[13px] text-qe-error">
                        {formatBRL(tx.taxa_plataforma ?? 0)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <span className="text-[13px] font-semibold text-qe-success">
                        {formatBRL(tx.valor_liquido ?? 0)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <Badge variant={txStatusBadgeVariant(tx.status)}>
                          {txStatusLabel(tx.status)}
                        </Badge>
                        {tx.em_disputa && (
                          <Badge variant="urgent">Em disputa</Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="text-[13px] text-qe-gray-500">
                        {formatDate(tx.created_at)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!loading && filtered.length > TX_PAGE_SIZE && (
        <PaginationBar
          currentPage={currentPage}
          totalPages={totalPages}
          total={filtered.length}
          pageSize={TX_PAGE_SIZE}
          unit="transações"
          onPageChange={(p) => setPage(Math.max(1, Math.min(p, totalPages)))}
        />
      )}
    </div>
  )
}

// ─── Disputa Card ─────────────────────────────────────────────────────────────

type DisputeAction = 'estornado' | 'liberado' | 'sem_acao'

interface DisputaCardProps {
  dispute: Dispute
  onResolve: (id: string, action: DisputeAction, observacao: string) => Promise<void>
}

const DisputaCard: React.FC<DisputaCardProps> = ({ dispute, onResolve }) => {
  const [pendingAction, setPendingAction] = React.useState<DisputeAction | null>(null)
  const [observacao, setObservacao] = React.useState('')
  const [confirmedManual, setConfirmedManual] = React.useState(false)
  const [loading, setLoading] = React.useState(false)

  const empresaNome = dispute.jobs?.companies?.profiles?.nome ?? '—'
  const freelancerNome = dispute.applications?.freelancers?.profiles?.nome ?? '—'

  const abertaPorEmpresa = dispute.disputa_aberta_por === dispute.jobs?.companies?.profile_id
  const abertaPorFreelancer = dispute.disputa_aberta_por === dispute.applications?.freelancers?.profile_id
  const abertaPorLabel = abertaPorEmpresa ? 'empresa' : abertaPorFreelancer ? 'freelancer' : null

  // Estornar manda o dinheiro de volta pra empresa — isso não é automático,
  // exige uma ação manual do time na própria ValidaPay antes de confirmar
  // aqui. Liberar não precisa dessa trava: só desbloqueia o saque do
  // freelancer, que já passa pelo nosso fluxo normal (request-withdrawal).
  const requiresManualConfirmation = pendingAction === 'estornado'
  const canConfirm = observacao.trim().length > 0 && (!requiresManualConfirmation || confirmedManual)

  const resetPending = () => {
    setPendingAction(null)
    setObservacao('')
    setConfirmedManual(false)
  }

  const handleConfirm = async () => {
    if (!pendingAction || !canConfirm) return
    setLoading(true)
    await onResolve(dispute.id, pendingAction, observacao)
    setLoading(false)
  }

  return (
    <div className="bg-qe-white rounded-qe-md border border-qe-gray-200 shadow-qe-sm p-5">
      {/* Cabeçalho */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1.5">
            <AlertCircle size={15} className="text-qe-warning shrink-0" />
            <span className="text-[15px] font-bold text-qe-gray-900 leading-tight truncate">
              {dispute.jobs?.titulo ?? 'Vaga'}
            </span>
            {abertaPorLabel && (
              <Badge variant="pending">Aberta pela {abertaPorLabel}</Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-qe-gray-500">
            <span>
              <span className="font-medium text-qe-gray-700">Empresa:</span> {empresaNome}
            </span>
            <span>
              <span className="font-medium text-qe-gray-700">Freelancer:</span> {freelancerNome}
            </span>
          </div>
        </div>
        <span className="text-[12px] text-qe-gray-400 whitespace-nowrap shrink-0 mt-0.5">
          {dispute.disputa_aberta_em ? `Aberta em ${formatDate(dispute.disputa_aberta_em)}` : ''}
        </span>
      </div>

      {/* Motivo */}
      {dispute.motivo_disputa && (
        <div className="bg-qe-warning-bg rounded-qe-sm px-4 py-3 mb-4">
          <p className="text-[11px] font-semibold text-qe-gray-500 uppercase tracking-wide mb-1">
            Motivo da Disputa
          </p>
          <p className="text-[13px] text-qe-gray-700 leading-relaxed">
            {dispute.motivo_disputa}
          </p>
        </div>
      )}

      {/* Ações */}
      {pendingAction === null ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="danger" size="sm" onClick={() => setPendingAction('estornado')}>
            Estornar Pagamento
          </Button>
          <Button variant="primary" size="sm" onClick={() => setPendingAction('liberado')}>
            Liberar Pagamento
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setPendingAction('sem_acao')}>
            Resolver sem alterar pagamento
          </Button>
        </div>
      ) : (
        <div className="border-t border-qe-gray-100 pt-4 space-y-3">
          <div>
            <label className="text-[13px] font-semibold text-qe-gray-700 block mb-1.5">
              Decisão:{' '}
              <span className={
                pendingAction === 'estornado' ? 'text-qe-error'
                  : pendingAction === 'liberado' ? 'text-qe-success'
                  : 'text-qe-gray-700'
              }>
                {pendingAction === 'estornado' ? 'Estorno' : pendingAction === 'liberado' ? 'Liberação' : 'Sem alteração no pagamento'}
              </span>
              {' '}— Observação <span className="text-qe-error">*</span>
            </label>
            <textarea
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder={
                pendingAction === 'sem_acao'
                  ? 'Explique por que não há ação a tomar (ex: pagamento já foi sacado corretamente pelo titular, nada a reverter)...'
                  : 'Registre os detalhes e justificativa da decisão... (empresa e freelancer recebem essa observação por e-mail)'
              }
              rows={3}
              className="w-full border-[1.5px] border-qe-gray-200 rounded-qe-sm px-3.5 py-2.5 text-[14px] font-sans text-qe-gray-900 placeholder:text-qe-gray-400 outline-none focus:border-qe-yellow focus:shadow-[0_0_0_3px_rgba(245,192,0,0.15)] resize-none transition-all"
            />
          </div>

          {requiresManualConfirmation && (
            <label className="flex items-start gap-2.5 bg-qe-gray-50 border border-qe-gray-200 rounded-qe-sm px-3.5 py-3 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedManual}
                onChange={(e) => setConfirmedManual(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-qe-gray-300 text-qe-yellow focus:ring-qe-yellow cursor-pointer"
              />
              <span className="text-[13px] text-qe-gray-700 leading-relaxed">
                Já processei o estorno manualmente na ValidaPay — este botão só registra a decisão
                no QueroExtra e avisa a empresa e o freelancer por e-mail, não movimenta dinheiro.
              </span>
            </label>
          )}

          <div className="flex gap-2">
            <Button
              variant={pendingAction === 'estornado' ? 'danger' : pendingAction === 'liberado' ? 'primary' : 'secondary'}
              size="sm"
              loading={loading}
              disabled={!canConfirm}
              onClick={handleConfirm}
            >
              {pendingAction === 'estornado' ? 'Confirmar Estorno' : pendingAction === 'liberado' ? 'Confirmar Liberação' : 'Confirmar Resolução'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={resetPending}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Disputas Tab ─────────────────────────────────────────────────────────────

const DisputasTab: React.FC = () => {
  const { showToast } = useToast()
  const [disputes, setDisputes] = React.useState<Dispute[]>([])
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    fetchDisputes()
  }, [])

  const fetchDisputes = async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('transactions')
      .select(
        'id, status, motivo_disputa, disputa_aberta_por, disputa_aberta_em, jobs(id, titulo, companies(profile_id, profiles(nome, email))), applications(freelancers(profile_id, profiles(nome, email)))'
      )
      .eq('em_disputa', true)
      .order('disputa_aberta_em', { ascending: false })

    if (!error && data) {
      setDisputes(data as unknown as Dispute[])
    } else {
      console.error('[FinancasPage] Erro ao carregar disputas:', error)
      showToast('Erro ao carregar disputas', 'error')
    }
    setLoading(false)
  }

  const handleResolve = async (
    id: string,
    action: 'estornado' | 'liberado' | 'sem_acao',
    observacao: string
  ) => {
    try {
      const dispute = disputes.find((d) => d.id === id)

      // 'sem_acao' encerra a disputa sem mexer no status da transação — faz
      // sentido pra casos já sacados, onde não há o que estornar nem liberar.
      const { error: txErr } = await supabase
        .from('transactions')
        .update({
          ...(action !== 'sem_acao' ? { status: action } : {}),
          em_disputa: false,
          decisao_admin: observacao,
          disputa_resolvida_em: new Date().toISOString(),
        })
        .eq('id', id)
      if (txErr) throw txErr

      // Notificação por e-mail (falha silenciosa — a resolução já foi salva)
      try {
        await supabase.functions.invoke('send-dispute-resolved', {
          body: {
            transaction_id: id,
            titulo: dispute?.jobs?.titulo,
            decisao: action,
            observacao,
            empresa_email: dispute?.jobs?.companies?.profiles?.email,
            freelancer_email: dispute?.applications?.freelancers?.profiles?.email,
          },
        })
      } catch (e) {
        console.error('[FinancasPage] Falha ao notificar resolução da disputa:', e)
      }

      setDisputes((prev) => prev.filter((d) => d.id !== id))
      showToast(
        action === 'estornado' ? 'Pagamento estornado com sucesso'
          : action === 'liberado' ? 'Pagamento liberado com sucesso'
          : 'Disputa encerrada sem alteração no pagamento',
        'success'
      )
    } catch (err) {
      console.error('[FinancasPage] Erro ao resolver disputa:', err)
      showToast('Erro ao resolver disputa', 'error')
    }
  }

  if (loading) {
    return (
      <div className="mt-5 space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="bg-qe-white rounded-qe-md border border-qe-gray-200 p-5 space-y-3">
            <div className="shimmer h-4 w-56 rounded-qe-xs" />
            <div className="shimmer h-3.5 w-80 rounded-qe-xs" />
            <div className="shimmer h-14 w-full rounded-qe-sm" />
            <div className="flex gap-2">
              <div className="shimmer h-9 w-36 rounded-qe-pill" />
              <div className="shimmer h-9 w-36 rounded-qe-pill" />
            </div>
          </div>
        ))}
      </div>
    )
  }

  if (disputes.length === 0) {
    return (
      <div className="mt-5">
        <EmptyState
          icon={<AlertCircle size={40} />}
          title="Nenhuma disputa em aberto"
          description="Todas as disputas foram resolvidas"
        />
      </div>
    )
  }

  return (
    <div className="mt-5 space-y-4">
      <p className="text-[13px] text-qe-gray-500">
        <span className="font-semibold text-qe-gray-900">{disputes.length}</span>{' '}
        disputa{disputes.length !== 1 ? 's' : ''} em aberto
      </p>
      {disputes.map((d) => (
        <DisputaCard key={d.id} dispute={d} onResolve={handleResolve} />
      ))}
    </div>
  )
}

// ─── Financas Page ────────────────────────────────────────────────────────────

export default function AdminFinancas() {
  const [activeTab, setActiveTab] = React.useState('transacoes')

  return (
    <div className="max-w-[1280px] mx-auto">
      <div className="mb-6">
        <h1 className="text-[22px] font-bold text-qe-gray-900">Finanças</h1>
        <p className="text-[14px] text-qe-gray-500 mt-0.5">
          Transações da plataforma e gestão de disputas
        </p>
      </div>

      <Tabs tabs={FINANCE_TABS} activeTab={activeTab} onChange={setActiveTab} />

      {activeTab === 'transacoes' && <TransacoesTab />}
      {activeTab === 'disputas' && <DisputasTab />}
    </div>
  )
}

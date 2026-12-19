import * as React from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Search,
  Users,
  X,
} from 'lucide-react'
import { Badge, Button, EmptyState, Input, Select, useToast } from '@/components/ui'
import { supabase } from '@/lib/supabase'

// ─── Types ───────────────────────────────────────────────────────────────────

// Schema real: companies.cnpj_cpf, companies.documento_url (text[])
// companies.profile_id tem UNIQUE constraint → PostgREST retorna objeto, não array
interface CompanyData {
  id: string
  status: string | null
  cnpj_cpf: string | null
  area: string | null
  documento_url: string[] | null
  is_test_account: boolean | null
}

// Schema real: freelancers.habilidades (text[])
// freelancers.profile_id tem UNIQUE constraint → retorna objeto, não array
interface FreelancerData {
  id: string
  habilidades: string[] | null
}

interface Profile {
  id: string
  nome: string | null
  email: string | null
  tipo: 'freelancer' | 'empresa' | 'admin'
  status: string | null      // 'ativo' | 'suspenso' | null
  created_at: string
  companies?: CompanyData | null
  freelancers?: FreelancerData | null
}

type DisplayStatus = 'verificado' | 'pendente' | 'bloqueado'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getDisplayStatus(profile: Profile): DisplayStatus {
  // Conta suspensa prevalece sobre qualquer outro status
  if (profile.status === 'suspenso') return 'bloqueado'

  if (profile.tipo === 'empresa') {
    const s = profile.companies?.status
    if (s === 'aprovado') return 'verificado'
    if (s === 'rejeitado' || s === 'bloqueado') return 'bloqueado'
    return 'pendente'
  }

  // freelancer / admin: 'ativo' = verificado
  if (profile.status === 'ativo') return 'verificado'
  return 'pendente'
}

function statusBadgeVariant(status: DisplayStatus): 'confirmed' | 'pending' | 'urgent' {
  if (status === 'verificado') return 'confirmed'
  if (status === 'bloqueado') return 'urgent'
  return 'pending'
}

function statusLabel(status: DisplayStatus): string {
  if (status === 'verificado') return 'Verificado'
  if (status === 'bloqueado') return 'Bloqueado'
  return 'Pendente'
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

function tipoLabel(tipo: string): string {
  const map: Record<string, string> = {
    freelancer: 'Freelancer',
    empresa: 'Empresa',
    admin: 'Administrador',
  }
  return map[tipo] ?? tipo
}

function getInitials(nome: string | null): string {
  if (!nome) return '?'
  return nome
    .split(' ')
    .slice(0, 2)
    .map((n) => n[0] ?? '')
    .join('')
    .toUpperCase()
}

// ─── Constants ───────────────────────────────────────────────────────────────

const PAGE_SIZE = 5

const TIPO_OPTIONS = [
  { label: 'Todos os tipos', value: 'todos' },
  { label: 'Freelancer', value: 'freelancer' },
  { label: 'Empresa', value: 'empresa' },
  { label: 'Administrador', value: 'admin' },
]

const STATUS_OPTIONS = [
  { label: 'Todos os status', value: 'todos' },
  { label: 'Verificado', value: 'verificado' },
  { label: 'Pendente', value: 'pendente' },
  { label: 'Bloqueado', value: 'bloqueado' },
]

// ─── Field ────────────────────────────────────────────────────────────────────

const Field: React.FC<{ label: string; children: React.ReactNode; className?: string }> = ({
  label,
  children,
  className = '',
}) => (
  <div className={className}>
    <p className="text-[11px] font-semibold text-qe-gray-400 uppercase tracking-wide mb-1">
      {label}
    </p>
    {children}
  </div>
)

// ─── User Detail Panel ────────────────────────────────────────────────────────

interface PanelProps {
  profile: Profile
  onClose: () => void
  onUpdate: (id: string, changes: Partial<Profile>) => void
  onRemove: (id: string) => void
}

interface CompanyStats { vagasTotal: number; vagasAtivas: number }
interface FreelancerStats { candidaturasTotal: number; extrasRealizados: number }

const UserDetailPanel: React.FC<PanelProps> = ({ profile, onClose, onUpdate, onRemove: _onRemove }) => {
  const { showToast } = useToast()
  const [activeAction, setActiveAction] = React.useState<string | null>(null)
  const [showRejectForm, setShowRejectForm] = React.useState(false)
  const [rejectReason, setRejectReason] = React.useState('')
  const [signedUrls, setSignedUrls] = React.useState<string[]>([])
  const [stats, setStats] = React.useState<CompanyStats | FreelancerStats | null>(null)
  const [statsLoading, setStatsLoading] = React.useState(false)

  const company = profile.companies ?? null
  const isBlocked = profile.status === 'suspenso'
  const displayStatus = getDisplayStatus(profile)
  const habilidades = profile.freelancers?.habilidades ?? null

  // documento_url armazena paths do Storage — gera signed URLs ao abrir o painel
  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    setShowRejectForm(false)
    setRejectReason('')
    setSignedUrls([])

    const paths = company?.documento_url
    if (!Array.isArray(paths) || paths.length === 0) return

    let cancelled = false
    const loadUrls = async () => {
      const results: string[] = []
      for (const path of paths) {
        if (!path) continue
        const { data } = await supabase.storage
          .from('company-docs')
          .createSignedUrl(path, 3600)
        if (data?.signedUrl && !cancelled) results.push(data.signedUrl)
      }
      if (!cancelled) setSignedUrls(results)
    }

    loadUrls()
    return () => { cancelled = true }
  }, [profile.id])

  // Busca métricas de atividade ao abrir o painel
  React.useEffect(() => {
    setStats(null)
    if (profile.tipo === 'empresa' && company) {
      setStatsLoading(true)
      Promise.all([
        supabase.from('jobs').select('*', { count: 'exact', head: true }).eq('company_id', company.id),
        supabase.from('jobs').select('*', { count: 'exact', head: true })
          .eq('company_id', company.id)
          .not('status', 'in', '(finalizada,cancelada)'),
      ]).then(([total, ativas]) => {
        setStats({ vagasTotal: total.count ?? 0, vagasAtivas: ativas.count ?? 0 })
        setStatsLoading(false)
      })
    } else if (profile.tipo === 'freelancer' && profile.freelancers) {
      setStatsLoading(true)
      const fId = profile.freelancers.id
      Promise.all([
        supabase.from('applications').select('*', { count: 'exact', head: true }).eq('freelancer_id', fId),
        supabase.from('applications').select('*', { count: 'exact', head: true })
          .eq('freelancer_id', fId)
          .eq('status', 'concluido'),
      ]).then(([total, concluidos]) => {
        setStats({ candidaturasTotal: total.count ?? 0, extrasRealizados: concluidos.count ?? 0 })
        setStatsLoading(false)
      })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.id])

  // ── Actions ───────────────────────────────────────────────────────────────

  const handleApprove = async () => {
    if (!company) return
    setActiveAction('aprovar')
    try {
      const { error } = await supabase
        .from('companies')
        .update({ status: 'aprovado' })
        .eq('id', company.id)
      if (error) throw error
      supabase.functions.invoke('send-company-status', {
        body: { email: profile.email, nome: profile.nome, status: 'aprovado' },
      })
      onUpdate(profile.id, { companies: { ...company, status: 'aprovado' } })
      showToast('Empresa aprovada com sucesso', 'success')
      onClose()
    } catch {
      showToast('Erro ao aprovar empresa', 'error')
    } finally {
      setActiveAction(null)
    }
  }

  const handleRejectConfirm = async () => {
    if (!rejectReason.trim() || !company) return
    setActiveAction('rejeitar')
    try {
      const { error } = await supabase
        .from('companies')
        .update({ status: 'rejeitado' })
        .eq('id', company.id)
      if (error) throw error
      supabase.functions.invoke('send-company-status', {
        body: { email: profile.email, nome: profile.nome, status: 'rejeitado', motivo: rejectReason },
      })
      onUpdate(profile.id, { companies: { ...company, status: 'rejeitado' } })
      showToast('Empresa rejeitada', 'info')
      onClose()
    } catch {
      showToast('Erro ao rejeitar empresa', 'error')
    } finally {
      setActiveAction(null)
    }
  }

  const handleBlock = async () => {
    setActiveAction('bloquear')
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ status: 'suspenso' })
        .eq('id', profile.id)
      if (error) throw error
      onUpdate(profile.id, { status: 'suspenso' })
      showToast('Usuário suspenso', 'info')
      onClose()
    } catch {
      showToast('Erro ao suspender usuário', 'error')
    } finally {
      setActiveAction(null)
    }
  }

  const handleUnblock = async () => {
    setActiveAction('reativar')
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ status: 'ativo' })
        .eq('id', profile.id)
      if (error) throw error
      onUpdate(profile.id, { status: 'ativo' })
      showToast('Usuário reativado', 'success')
      onClose()
    } catch {
      showToast('Erro ao reativar usuário', 'error')
    } finally {
      setActiveAction(null)
    }
  }

  const handleToggleTestAccount = async () => {
    if (!company) return
    const next = !company.is_test_account
    setActiveAction('conta-teste')
    try {
      const { error } = await supabase
        .from('companies')
        .update({ is_test_account: next })
        .eq('id', company.id)
      if (error) throw error
      onUpdate(profile.id, { companies: { ...company, is_test_account: next } })
      showToast(
        next ? 'Empresa marcada como conta de teste' : 'Empresa desmarcada como conta de teste',
        'success'
      )
    } catch {
      showToast('Erro ao atualizar conta de teste', 'error')
    } finally {
      setActiveAction(null)
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-5 border-b border-qe-gray-100 shrink-0">
        <h2 className="text-[17px] font-bold text-qe-gray-900">Detalhes do Usuário</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar painel"
          className="w-8 h-8 flex items-center justify-center rounded-qe-sm text-qe-gray-400 hover:bg-qe-gray-100 hover:text-qe-gray-700 transition-colors"
        >
          <X size={18} />
        </button>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {/* Avatar + identity */}
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-qe-gray-100 flex items-center justify-center text-[18px] font-bold text-qe-gray-600 shrink-0 select-none">
            {getInitials(profile.nome)}
          </div>
          <div className="min-w-0">
            <p className="text-[16px] font-bold text-qe-gray-900 leading-tight">
              {profile.nome ?? '—'}
            </p>
            <p className="text-[11px] text-qe-gray-400 font-mono mt-1 truncate">
              {profile.id}
            </p>
          </div>
        </div>

        {/* Campos principais */}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Tipo">
            <span className="text-[14px] text-qe-gray-900">{tipoLabel(profile.tipo)}</span>
          </Field>
          <Field label="Status">
            <Badge variant={statusBadgeVariant(displayStatus)}>
              {statusLabel(displayStatus)}
            </Badge>
          </Field>
          <Field label="E-mail" className="col-span-2">
            <span className="text-[14px] text-qe-gray-900 break-all">
              {profile.email ?? '—'}
            </span>
          </Field>
          <Field label="Data de Cadastro" className="col-span-2">
            <span className="text-[14px] text-qe-gray-900">
              {formatDate(profile.created_at)}
            </span>
          </Field>
        </div>

        {/* Stats de atividade */}
        {(profile.tipo === 'empresa' || profile.tipo === 'freelancer') && (
          <div className="grid grid-cols-2 gap-3">
            {statsLoading ? (
              <>
                <div className="shimmer h-16 rounded-qe-sm" />
                <div className="shimmer h-16 rounded-qe-sm" />
              </>
            ) : stats && profile.tipo === 'empresa' && 'vagasTotal' in stats ? (
              <>
                <div className="rounded-qe-sm border border-qe-gray-200 px-4 py-3 text-center">
                  <p className="text-[22px] font-bold text-qe-gray-900 leading-none">
                    {(stats as CompanyStats).vagasTotal}
                  </p>
                  <p className="text-[11px] text-qe-gray-500 mt-1">Vagas publicadas</p>
                </div>
                <div className="rounded-qe-sm border border-qe-gray-200 px-4 py-3 text-center">
                  <p className="text-[22px] font-bold text-qe-yellow leading-none">
                    {(stats as CompanyStats).vagasAtivas}
                  </p>
                  <p className="text-[11px] text-qe-gray-500 mt-1">Vagas ativas</p>
                </div>
              </>
            ) : stats && profile.tipo === 'freelancer' && 'candidaturasTotal' in stats ? (
              <>
                <div className="rounded-qe-sm border border-qe-gray-200 px-4 py-3 text-center">
                  <p className="text-[22px] font-bold text-qe-gray-900 leading-none">
                    {(stats as FreelancerStats).candidaturasTotal}
                  </p>
                  <p className="text-[11px] text-qe-gray-500 mt-1">Candidaturas</p>
                </div>
                <div className="rounded-qe-sm border border-qe-gray-200 px-4 py-3 text-center">
                  <p className="text-[22px] font-bold text-qe-success leading-none">
                    {(stats as FreelancerStats).extrasRealizados}
                  </p>
                  <p className="text-[11px] text-qe-gray-500 mt-1">Extras realizados</p>
                </div>
              </>
            ) : null}
          </div>
        )}

        {/* Freelancer: habilidades */}
        {profile.tipo === 'freelancer' &&
          Array.isArray(habilidades) &&
          habilidades.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-qe-gray-400 uppercase tracking-wide mb-2">
                Habilidades
              </p>
              <div className="flex flex-wrap gap-1.5">
                {habilidades.map((h) => (
                  <Badge key={h} variant="category">{h}</Badge>
                ))}
              </div>
            </div>
          )}

        {/* Empresa: dados + documentos */}
        {profile.tipo === 'empresa' && company && (
          <>
            <div className="border-t border-qe-gray-100 pt-4">
              <p className="text-[11px] font-semibold text-qe-gray-400 uppercase tracking-wide mb-3">
                Dados da Empresa
              </p>
              <div className="grid grid-cols-2 gap-4">
                <Field label="CNPJ / CPF">
                  <span className="text-[14px] text-qe-gray-900 font-mono">
                    {company.cnpj_cpf ?? '—'}
                  </span>
                </Field>
                <Field label="Área de Atuação">
                  <span className="text-[14px] text-qe-gray-900">
                    {company.area ?? '—'}
                  </span>
                </Field>
                <Field label="Status da Verificação" className="col-span-2">
                  <span className="text-[14px] text-qe-gray-900 capitalize">
                    {company.status ?? '—'}
                  </span>
                </Field>
              </div>

              <div className="flex items-center justify-between mt-4 pt-4 border-t border-qe-gray-100">
                <div>
                  <p className="text-[14px] font-medium text-qe-gray-900">Conta de teste</p>
                  <p className="text-[12px] text-qe-gray-500 mt-0.5">
                    Permite criar vagas a partir de R$1 (mínimo padrão é R$50) para testar
                    pagamentos sem custo real
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!!company.is_test_account}
                  disabled={activeAction !== null}
                  onClick={handleToggleTestAccount}
                  className={[
                    'relative inline-flex h-7 w-12 items-center rounded-full transition-colors border-none cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed',
                    company.is_test_account ? 'bg-qe-yellow' : 'bg-qe-gray-200',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'inline-block h-5 w-5 transform rounded-full bg-white transition-transform shadow-sm',
                      company.is_test_account ? 'translate-x-6' : 'translate-x-1',
                    ].join(' ')}
                  />
                </button>
              </div>
            </div>

            {signedUrls.length > 0 && (
              <div className="border-t border-qe-gray-100 pt-4">
                <p className="text-[11px] font-semibold text-qe-gray-400 uppercase tracking-wide mb-3">
                  Documentos
                </p>
                <div className="space-y-2">
                  {signedUrls.map((url, i) => (
                    <a
                      key={i}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 p-3 rounded-qe-sm border border-qe-gray-200 hover:border-qe-gray-400 hover:bg-qe-gray-50 transition-all group"
                    >
                      <FileText size={16} className="text-qe-gray-400 shrink-0" />
                      <span className="text-[13px] text-qe-gray-700 font-medium flex-1 truncate">
                        Documento {i + 1}
                      </span>
                      <ExternalLink
                        size={14}
                        className="text-qe-gray-400 group-hover:text-qe-gray-700 transition-colors shrink-0"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Rodapé de ações */}
      <div className="shrink-0 px-6 pt-4 pb-6 border-t border-qe-gray-100 space-y-2.5">

        {/* Empresa: aprovar / rejeitar / bloquear */}
        {profile.tipo === 'empresa' && !showRejectForm && (
          <>
            {company?.status !== 'aprovado' && !isBlocked && (
              <Button
                variant="primary"
                size="sm"
                className="w-full"
                loading={activeAction === 'aprovar'}
                disabled={activeAction !== null && activeAction !== 'aprovar'}
                onClick={handleApprove}
              >
                Aprovar Empresa
              </Button>
            )}
            {!isBlocked && (
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                disabled={activeAction !== null}
                onClick={() => setShowRejectForm(true)}
              >
                Rejeitar
              </Button>
            )}
            {isBlocked ? (
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                loading={activeAction === 'reativar'}
                disabled={activeAction !== null && activeAction !== 'reativar'}
                onClick={handleUnblock}
              >
                Reativar Empresa
              </Button>
            ) : (
              <Button
                variant="danger"
                size="sm"
                className="w-full"
                loading={activeAction === 'bloquear'}
                disabled={activeAction !== null && activeAction !== 'bloquear'}
                onClick={handleBlock}
              >
                Suspender Empresa
              </Button>
            )}
          </>
        )}

        {/* Empresa: formulário de rejeição inline */}
        {profile.tipo === 'empresa' && showRejectForm && (
          <div className="space-y-3">
            <div>
              <label className="text-[13px] font-semibold text-qe-gray-700 block mb-1.5">
                Motivo da rejeição <span className="text-qe-error">*</span>
              </label>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Descreva o motivo da rejeição..."
                rows={3}
                className="w-full border-[1.5px] border-qe-gray-200 rounded-qe-sm px-3.5 py-2.5 text-[14px] font-sans text-qe-gray-900 placeholder:text-qe-gray-400 outline-none focus:border-qe-yellow focus:shadow-[0_0_0_3px_rgba(245,192,0,0.15)] resize-none transition-all"
              />
            </div>
            <div className="flex gap-2">
              <Button
                variant="danger"
                size="sm"
                loading={activeAction === 'rejeitar'}
                disabled={!rejectReason.trim()}
                onClick={handleRejectConfirm}
              >
                Confirmar Rejeição
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setShowRejectForm(false)
                  setRejectReason('')
                }}
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}

        {/* Freelancer: suspender / reativar */}
        {profile.tipo === 'freelancer' && (
          isBlocked ? (
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              loading={activeAction === 'reativar'}
              onClick={handleUnblock}
            >
              Reativar Usuário
            </Button>
          ) : (
            <Button
              variant="danger"
              size="sm"
              className="w-full"
              loading={activeAction === 'bloquear'}
              onClick={handleBlock}
            >
              Suspender Usuário
            </Button>
          )
        )}

      </div>
    </div>
  )
}

// ─── Usuarios Page ────────────────────────────────────────────────────────────

export default function AdminUsuarios() {
  const { showToast } = useToast()
  const [profiles, setProfiles] = React.useState<Profile[]>([])
  const [loading, setLoading] = React.useState(true)
  const [search, setSearch] = React.useState('')
  const [tipoFilter, setTipoFilter] = React.useState('todos')
  const [statusFilter, setStatusFilter] = React.useState('todos')
  const [page, setPage] = React.useState(1)
  const [selectedUser, setSelectedUser] = React.useState<Profile | null>(null)

  React.useEffect(() => {
    fetchProfiles()
  }, [])

  const fetchProfiles = async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('profiles')
      .select('*, companies(id, status, cnpj_cpf, area, documento_url, is_test_account), freelancers(id, habilidades)')
      .order('created_at', { ascending: false })

    if (!error && data) {
      setProfiles(data as Profile[])
    } else {
      showToast('Erro ao carregar usuários', 'error')
    }
    setLoading(false)
  }

  // ── Filtering ─────────────────────────────────────────────────────────────

  const filtered = React.useMemo(() => {
    const q = search.toLowerCase()
    return profiles.filter((p) => {
      const matchSearch =
        !q ||
        (p.nome?.toLowerCase().includes(q) ?? false) ||
        (p.email?.toLowerCase().includes(q) ?? false)
      const matchTipo = tipoFilter === 'todos' || p.tipo === tipoFilter
      const matchStatus = statusFilter === 'todos' || getDisplayStatus(p) === statusFilter
      return matchSearch && matchTipo && matchStatus
    })
  }, [profiles, search, tipoFilter, statusFilter])

  // ── Pagination ────────────────────────────────────────────────────────────

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  React.useEffect(() => { setPage(1) }, [search, tipoFilter, statusFilter])

  // ── Callbacks ─────────────────────────────────────────────────────────────

  const handleUpdate = (id: string, changes: Partial<Profile>) => {
    setProfiles((prev) => prev.map((p) => (p.id === id ? { ...p, ...changes } : p)))
    if (selectedUser?.id === id) {
      setSelectedUser((prev) => (prev ? { ...prev, ...changes } : null))
    }
  }

  const handleRemove = (id: string) => {
    setProfiles((prev) => prev.filter((p) => p.id !== id))
    setSelectedUser(null)
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="max-w-[1280px] mx-auto">

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div>
          <h1 className="text-[22px] font-bold text-qe-gray-900">Gestão de Usuários</h1>
          <p className="text-[14px] text-qe-gray-500 mt-0.5">
            Gerencie todos os usuários cadastrados na plataforma
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-col sm:flex-row flex-wrap gap-3 mb-5">
        <div className="w-full sm:flex-1 sm:min-w-[200px] sm:max-w-[340px]">
          <Input
            placeholder="Buscar por nome ou e-mail..."
            icon={<Search size={16} />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="w-full sm:w-[200px]">
          <Select
            options={TIPO_OPTIONS}
            value={tipoFilter}
            onChange={setTipoFilter}
            placeholder="Tipo de Usuário"
          />
        </div>
        <div className="w-full sm:w-[180px]">
          <Select
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={setStatusFilter}
            placeholder="Status"
          />
        </div>
      </div>

      {/* Tabela */}
      <div className="bg-qe-white rounded-qe-md border border-qe-gray-200 shadow-qe-sm overflow-hidden">
        {loading ? (
          <div className="divide-y divide-qe-gray-100">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-6 px-5 py-4">
                <div className="flex flex-col gap-1.5 flex-1 max-w-[200px]">
                  <div className="shimmer h-3.5 w-36 rounded-qe-xs" />
                  <div className="shimmer h-3 w-24 rounded-qe-xs" />
                </div>
                <div className="shimmer h-3.5 w-20 rounded-qe-xs" />
                <div className="shimmer h-3.5 w-44 rounded-qe-xs" />
                <div className="shimmer h-3.5 w-20 rounded-qe-xs ml-auto" />
                <div className="shimmer h-5 w-16 rounded-qe-pill" />
                <div className="shimmer h-8 w-24 rounded-qe-pill" />
              </div>
            ))}
          </div>
        ) : pageItems.length === 0 ? (
          <EmptyState
            icon={<Users size={40} />}
            title="Nenhum usuário encontrado"
            description="Tente ajustar os filtros de busca ou aguarde novos cadastros"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[680px]">
              <thead>
                <tr className="border-b border-qe-gray-200 bg-qe-gray-50">
                  <th className="px-5 py-3.5 text-[11px] font-bold text-qe-gray-400 uppercase tracking-wide whitespace-nowrap">
                    Nome / ID
                  </th>
                  <th className="px-5 py-3.5 text-[11px] font-bold text-qe-gray-400 uppercase tracking-wide whitespace-nowrap">
                    Tipo
                  </th>
                  <th className="px-5 py-3.5 text-[11px] font-bold text-qe-gray-400 uppercase tracking-wide whitespace-nowrap">
                    E-mail
                  </th>
                  <th className="px-5 py-3.5 text-[11px] font-bold text-qe-gray-400 uppercase tracking-wide whitespace-nowrap">
                    Cadastro
                  </th>
                  <th className="px-5 py-3.5 text-[11px] font-bold text-qe-gray-400 uppercase tracking-wide whitespace-nowrap">
                    Status
                  </th>
                  <th className="px-5 py-3.5" aria-hidden="true" />
                </tr>
              </thead>
              <tbody className="divide-y divide-qe-gray-100">
                {pageItems.map((profile) => {
                  const ds = getDisplayStatus(profile)
                  return (
                    <tr
                      key={profile.id}
                      onClick={() => setSelectedUser(profile)}
                      className="hover:bg-qe-gray-50 transition-colors cursor-pointer"
                    >
                      <td className="px-5 py-4">
                        <p className="text-[14px] font-semibold text-qe-gray-900 leading-tight">
                          {profile.nome ?? '—'}
                        </p>
                        <p className="text-[11px] text-qe-gray-400 font-mono mt-0.5 max-w-[160px] truncate">
                          {profile.id}
                        </p>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="text-[13px] text-qe-gray-700">
                          {tipoLabel(profile.tipo)}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className="text-[13px] text-qe-gray-700">
                          {profile.email ?? '—'}
                        </span>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="text-[13px] text-qe-gray-500">
                          {formatDate(profile.created_at)}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant={statusBadgeVariant(ds)}>
                            {statusLabel(ds)}
                          </Badge>
                          {profile.companies?.is_test_account && (
                            <Badge variant="category">Teste</Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setSelectedUser(profile)}
                        >
                          Ver detalhes
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Paginação */}
      {!loading && filtered.length > PAGE_SIZE && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-[13px] text-qe-gray-500">
            Mostrando{' '}
            <span className="font-semibold text-qe-gray-900">
              {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, filtered.length)}
            </span>{' '}
            de{' '}
            <span className="font-semibold text-qe-gray-900">{filtered.length}</span>{' '}
            usuário{filtered.length !== 1 ? 's' : ''}
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              aria-label="Página anterior"
              className="w-8 h-8 flex items-center justify-center rounded-qe-sm border border-qe-gray-200 text-qe-gray-500 hover:bg-qe-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPage(p)}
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
            ))}
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              aria-label="Próxima página"
              className="w-8 h-8 flex items-center justify-center rounded-qe-sm border border-qe-gray-200 text-qe-gray-500 hover:bg-qe-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Drawer lateral */}
      <AnimatePresence>
        {selectedUser && (
          <>
            <motion.div
              key="overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/40 z-[100]"
              onClick={() => setSelectedUser(null)}
              aria-hidden="true"
            />
            <motion.aside
              key="panel"
              role="dialog"
              aria-modal="true"
              aria-label="Detalhes do usuário"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="fixed right-0 top-0 h-full w-full sm:w-[480px] bg-qe-white z-[101] shadow-qe-lg"
            >
              <UserDetailPanel
                profile={selectedUser}
                onClose={() => setSelectedUser(null)}
                onUpdate={handleUpdate}
                onRemove={handleRemove}
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}

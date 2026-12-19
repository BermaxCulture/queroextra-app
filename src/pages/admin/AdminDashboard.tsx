import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  Users,
  Briefcase,
  DollarSign,
  UserCheck,
  Building2,
  UserPlus,
  CheckCircle,
  Star,
  ChevronRight,
} from 'lucide-react'
import { StatCard, Select } from '@/components/ui'
import { supabase } from '@/lib/supabase'

interface KPIs {
  novosUsuarios: number
  vagas: number
  vagasHoje: number
  volume: number
  contratacoes: number
}

interface ChartWeek {
  week: string
  extras: number
  contratacoes: number
}

interface ActivityEvent {
  id: string
  icon: ReactNode
  description: string
  timeAgo: string
  ts: number
}

const PERIOD_OPTIONS = [
  { label: 'Últimos 30 dias', value: '30' },
  { label: 'Últimos 7 dias', value: '7' },
  { label: 'Esta semana', value: 'week' },
]

function getPeriodStart(period: string): string {
  const now = new Date()
  if (period === 'week') {
    const day = now.getDay()
    const monday = new Date(now)
    monday.setDate(now.getDate() - ((day + 6) % 7))
    monday.setHours(0, 0, 0, 0)
    return monday.toISOString()
  }
  const days = parseInt(period, 10)
  const start = new Date(now)
  start.setDate(now.getDate() - days)
  return start.toISOString()
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'agora mesmo'
  if (mins < 60) return `${mins} min atrás`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h atrás`
  return `${Math.floor(hrs / 24)}d atrás`
}

function groupByWeek(rows: { created_at: string }[]): Record<string, number> {
  const counts: Record<string, number> = {}
  rows.forEach((r) => {
    const d = new Date(r.created_at)
    const weekStart = new Date(d)
    weekStart.setDate(d.getDate() - ((d.getDay() + 6) % 7))
    const key = weekStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
    counts[key] = (counts[key] ?? 0) + 1
  })
  return counts
}

function formatBRL(value: number): string {
  if (value >= 1000000) return `R$ ${(value / 1000000).toFixed(1)}M`
  if (value >= 1000) return `R$ ${(value / 1000).toFixed(1)}k`
  return `R$ ${value.toLocaleString('pt-BR')}`
}

export default function AdminDashboard() {
  const [period, setPeriod] = useState('30')
  const [kpis, setKpis] = useState<KPIs | null>(null)
  const [chartData, setChartData] = useState<ChartWeek[]>([])
  const [activity, setActivity] = useState<ActivityEvent[]>([])
  const [pendentes, setPendentes] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const run = async () => {
      setLoading(true)
      const since = getPeriodStart(period)
      await Promise.all([
        fetchKPIs(since, active),
        fetchChart(since, active),
        fetchActivity(active),
        fetchPendentes(active),
      ])
      if (active) setLoading(false)
    }
    run()
    return () => {
      active = false
    }
  }, [period])

  const fetchKPIs = async (since: string, active: boolean) => {
    const [usersRes, jobsRes, jobsTodayRes, txRes, hiresRes] = await Promise.all([
      supabase.from('profiles').select('*', { count: 'exact', head: true }).gte('created_at', since),
      supabase.from('jobs').select('*', { count: 'exact', head: true }).gte('created_at', since),
      supabase
        .from('jobs')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', new Date().toISOString().slice(0, 10)),
      supabase.from('transactions').select('valor_bruto').gte('created_at', since),
      supabase
        .from('applications')
        .select('created_at')
        .eq('status', 'aprovado')
        .gte('created_at', since),
    ])

    const volume = (txRes.data ?? []).reduce(
      (sum: number, r: { valor_bruto: number }) => sum + (Number(r.valor_bruto) || 0),
      0
    )

    if (!active) return
    setKpis({
      novosUsuarios: usersRes.count ?? 0,
      vagas: jobsRes.count ?? 0,
      vagasHoje: jobsTodayRes.count ?? 0,
      volume,
      contratacoes: hiresRes.count ?? 0,
    })
  }

  const fetchChart = async (since: string, active: boolean) => {
    const [profilesRes, hiresRes] = await Promise.all([
      supabase.from('profiles').select('created_at').eq('tipo', 'freelancer').gte('created_at', since),
      supabase
        .from('applications')
        .select('created_at')
        .eq('status', 'aprovado')
        .gte('created_at', since),
    ])

    const extrasByWeek = groupByWeek(profilesRes.data ?? [])
    const hiresByWeek = groupByWeek(hiresRes.data ?? [])
    const allWeeks = Array.from(
      new Set([...Object.keys(extrasByWeek), ...Object.keys(hiresByWeek)])
    ).sort()

    if (!active) return
    setChartData(
      allWeeks.map((w) => ({
        week: w,
        extras: extrasByWeek[w] ?? 0,
        contratacoes: hiresByWeek[w] ?? 0,
      }))
    )
  }

  const fetchPendentes = async (active: boolean) => {
    const { count } = await supabase
      .from('companies')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pendente')
    if (active) setPendentes(count ?? 0)
  }

  const fetchActivity = async (active: boolean) => {
    const [jobsRes, appsRes, profilesRes] = await Promise.all([
      supabase
        .from('jobs')
        .select('id, titulo, created_at, companies(profiles(nome))')
        .order('created_at', { ascending: false })
        .limit(4),
      supabase
        .from('applications')
        .select('id, status, created_at, freelancers(profiles(nome)), jobs(titulo)')
        .order('created_at', { ascending: false })
        .limit(3),
      supabase
        .from('profiles')
        .select('id, nome, tipo, created_at')
        .order('created_at', { ascending: false })
        .limit(3),
    ])

    type JobRow = {
      id: string
      titulo: string
      created_at: string
      companies: { profiles: { nome: string } } | null
    }
    type AppRow = {
      id: string
      status: string
      created_at: string
      freelancers: { profiles: { nome: string } } | null
      jobs: { titulo: string } | null
    }
    type ProfileRow = { id: string; nome: string; tipo: string; created_at: string }

    const events: ActivityEvent[] = [
      ...((jobsRes.data ?? []) as unknown as JobRow[]).map((j) => ({
        id: `job-${j.id}`,
        icon: <Briefcase size={16} className="text-qe-yellow" />,
        description: `${j.companies?.profiles?.nome ?? 'Empresa'} publicou "${j.titulo}"`,
        timeAgo: timeAgo(j.created_at),
        ts: new Date(j.created_at).getTime(),
      })),
      ...((appsRes.data ?? []) as unknown as AppRow[]).map((a) => ({
        id: `app-${a.id}`,
        icon:
          a.status === 'aprovado' ? (
            <CheckCircle size={16} className="text-qe-success" />
          ) : (
            <UserPlus size={16} className="text-[#1565C0]" />
          ),
        description:
          a.status === 'aprovado'
            ? `${a.freelancers?.profiles?.nome ?? 'Freelancer'} aprovado em "${a.jobs?.titulo ?? 'vaga'}"`
            : `Nova candidatura para "${a.jobs?.titulo ?? 'vaga'}"`,
        timeAgo: timeAgo(a.created_at),
        ts: new Date(a.created_at).getTime(),
      })),
      ...((profilesRes.data ?? []) as ProfileRow[]).map((p) => ({
        id: `profile-${p.id}`,
        icon:
          p.tipo === 'empresa' ? (
            <Building2 size={16} className="text-qe-warning" />
          ) : (
            <Star size={16} className="text-[#9C27B0]" />
          ),
        description: `${p.nome} se cadastrou como ${p.tipo}`,
        timeAgo: timeAgo(p.created_at),
        ts: new Date(p.created_at).getTime(),
      })),
    ]
      .sort((a, b) => b.ts - a.ts)
      .slice(0, 10)

    if (active) setActivity(events)
  }

  const maxVal = Math.max(1, ...chartData.flatMap((d) => [d.extras, d.contratacoes]))

  return (
    <div className="max-w-[1280px] mx-auto">
      <div className="flex items-center justify-between mb-6 gap-3 flex-wrap">
        <div>
          <h1 className="text-[22px] font-bold text-qe-gray-900">Painel</h1>
          <p className="text-[14px] text-qe-gray-500 mt-0.5">Visão geral da plataforma</p>
        </div>
        <div className="w-44">
          <Select options={PERIOD_OPTIONS} value={period} onChange={setPeriod} placeholder="Período" />
        </div>
      </div>

      {pendentes > 0 && (
        <Link
          to="/admin/empresas-pendentes"
          className="flex items-center justify-between p-4 mb-5 bg-qe-warning-bg rounded-qe-md border border-qe-warning/30 hover:border-qe-warning transition-colors"
        >
          <div className="flex items-center gap-3">
            <Building2 size={20} className="text-qe-warning" />
            <span className="text-[14px] font-semibold text-qe-gray-900">
              {pendentes} empresa{pendentes !== 1 ? 's' : ''} aguardando validação
            </span>
          </div>
          <ChevronRight size={18} className="text-qe-warning" />
        </Link>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="Novos usuários"
          value={loading ? '—' : (kpis?.novosUsuarios ?? 0).toLocaleString('pt-BR')}
          subtext={loading ? undefined : 'no período'}
          icon={<Users size={20} />}
        />
        <StatCard
          label="Vagas publicadas"
          value={loading ? '—' : (kpis?.vagas ?? 0).toLocaleString('pt-BR')}
          subtext={loading ? undefined : `+${kpis?.vagasHoje ?? 0} hoje`}
          icon={<Briefcase size={20} />}
        />
        <StatCard
          label="Volume de transações"
          value={loading ? '—' : formatBRL(kpis?.volume ?? 0)}
          subtext={loading ? undefined : 'no período'}
          icon={<DollarSign size={20} />}
        />
        <StatCard
          label="Contratações"
          value={loading ? '—' : (kpis?.contratacoes ?? 0).toLocaleString('pt-BR')}
          subtext={loading ? undefined : 'no período'}
          icon={<UserCheck size={20} />}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-4">
        <div className="bg-qe-white rounded-qe-md border border-qe-gray-200 shadow-qe-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[15px] font-bold text-qe-gray-900">Extras x Contratações</h2>
            <div className="flex items-center gap-4 text-[12px] text-qe-gray-500">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-qe-yellow" /> Extras
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-qe-gray-900" /> Contratações
              </span>
            </div>
          </div>
          {loading ? (
            <div className="h-64 flex items-center justify-center">
              <div className="shimmer h-48 w-full rounded-qe-sm" />
            </div>
          ) : chartData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-[14px] text-qe-gray-400">
              Sem dados para o período selecionado
            </div>
          ) : (
            <div className="flex items-end gap-3 h-56 pt-2">
              {chartData.map((d) => (
                <div key={d.week} className="flex-1 flex flex-col items-center gap-2 min-w-0">
                  <div className="flex items-end gap-1 h-44 w-full justify-center">
                    <div
                      className="w-4 bg-qe-yellow rounded-t-qe-xs"
                      style={{ height: `${Math.max(2, (d.extras / maxVal) * 100)}%` }}
                      title={`${d.extras} extras`}
                    />
                    <div
                      className="w-4 bg-qe-gray-900 rounded-t-qe-xs"
                      style={{ height: `${Math.max(2, (d.contratacoes / maxVal) * 100)}%` }}
                      title={`${d.contratacoes} contratações`}
                    />
                  </div>
                  <span className="text-[11px] text-qe-gray-400 truncate">{d.week}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-qe-white rounded-qe-md border border-qe-gray-200 shadow-qe-sm p-5">
          <h2 className="text-[15px] font-bold text-qe-gray-900 mb-4">Atividade recente</h2>
          {loading ? (
            <div className="flex flex-col gap-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex gap-3 items-start">
                  <div className="shimmer w-7 h-7 rounded-full shrink-0" />
                  <div className="flex-1 flex flex-col gap-1.5">
                    <div className="shimmer h-3 w-full rounded-qe-xs" />
                    <div className="shimmer h-3 w-16 rounded-qe-xs" />
                  </div>
                </div>
              ))}
            </div>
          ) : activity.length === 0 ? (
            <p className="text-[14px] text-qe-gray-400 text-center py-8">Nenhuma atividade recente</p>
          ) : (
            <ul className="flex flex-col divide-y divide-qe-gray-100">
              {activity.map((ev) => (
                <li key={ev.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="mt-0.5 w-7 h-7 rounded-full bg-qe-gray-100 flex items-center justify-center shrink-0">
                    {ev.icon}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] text-qe-gray-700 leading-snug line-clamp-2">
                      {ev.description}
                    </p>
                    <span className="text-[11px] text-qe-gray-400 mt-0.5 block">{ev.timeAgo}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

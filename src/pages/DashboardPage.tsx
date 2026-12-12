import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PageHero } from '@/components/flash/PageHero.tsx'
import { useQuery } from '@tanstack/react-query'
import { fetchAdAccounts, fetchMetaInsights } from '@/services/dataService.ts'
import { fetchPurchases } from '@/services/purchaseService.ts'
import { fetchRecuperacao } from '@/services/recuperacaoService.ts'
import { fraseDoPeriodo, periodoAnterior, variacao, vendasNoPeriodo } from '@/lib/inicio.js'
import { computeSummary, buildInsights, TONE_CLASSES } from '@/lib/analysis.js'
import { pushRecentAccount, sortAccountsByRecent } from '@/lib/recentAccounts.ts'
import { formatCurrency, formatNumber, formatPercent, formatDecimal } from '@/lib/format.ts'
import { defaultCustomRange, resolveExplicitRange } from '@/lib/period.ts'
import { aggregateDailySeries } from '@/lib/dailySeries.ts'
import { TrendCharts } from '@/components/charts/TrendCharts.tsx'
import { GoalCard } from '@/components/goals/GoalCard.tsx'
import { Sparkline } from '@/components/dashboard/KpiCard.tsx'
import { Reveal } from '@/components/mascot/Reveal.tsx'
import { CampaignDetail } from '@/components/campaign/CampaignDrawer.tsx'
import { CampaignSalesModal, type CampaignSalesRow } from '@/components/dashboard/CampaignSalesModal.tsx'
import { Typewriter } from '@/components/mascot/Typewriter.tsx'
import { exportCsv } from '@/lib/csv.ts'
import { getDisplayName, getGreeting } from '@/lib/userDisplay.ts'
import { leadsHint } from '@/lib/leadsHint.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { useAccountThemeStore } from '@/store/accountThemeStore.ts'
import { usePlatformStore } from '@/store/platformStore.ts'
import { PlatformSelect } from '@/components/layout/PlatformSelect.tsx'
import { PlatformComingSoon } from '@/components/layout/PlatformComingSoon.tsx'
import type { CampaignItem, EnrichedCampaignItem, InsightCard, Level, Period, Purchase } from '@/types'

function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
}

/** Melhor campanha para uma venda: match exato primeiro, senão o nome mais próximo em tamanho. */
function bestMatchCampaign(campaigns: CampaignItem[], purchaseCampanha: string): CampaignItem | null {
  const target = normalizeName(purchaseCampanha)
  if (!target) return null

  let best: CampaignItem | null = null
  let bestScore = -Infinity

  for (const campaign of campaigns) {
    const name = normalizeName(campaign.name)
    if (!name) continue
    if (name === target) return campaign

    if (name.includes(target) || target.includes(name)) {
      const score = -Math.abs(name.length - target.length)
      if (score > bestScore) {
        bestScore = score
        best = campaign
      }
    }
  }

  return best
}

function matchSalesToCampaigns(campaigns: CampaignItem[], purchases: Purchase[]): CampaignSalesRow[] {
  const rows = new Map<string, CampaignSalesRow>(
    campaigns.map((campaign) => [
      campaign.id,
      { campaignId: campaign.id, name: campaign.name, spend: campaign.spend, sales: 0, revenue: 0, revenueCount: 0 },
    ]),
  )

  for (const purchase of purchases) {
    const match = bestMatchCampaign(campaigns, String(purchase.campanha ?? ''))
    if (!match) continue

    const row = rows.get(match.id)
    if (!row) continue

    row.sales += 1
    if (typeof purchase.valor === 'number') {
      row.revenue += purchase.valor
      row.revenueCount += 1
    }
  }

  return [...rows.values()].filter((row) => row.sales > 0 || row.spend > 0).sort((a, b) => b.sales - a.sales)
}

const PERIOD_OPTIONS: { value: Period; label: string }[] = [
  { value: 'today', label: 'Hoje' },
  { value: 'yesterday', label: 'Ontem' },
  { value: 'last7', label: 'Últimos 7 dias' },
  { value: 'last30', label: 'Últimos 30 dias' },
  { value: 'this_month', label: 'Este mês' },
  { value: 'last_month', label: 'Mês passado' },
  { value: 'prev7', label: '7 dias anteriores' },
  { value: 'prev30', label: '30 dias anteriores' },
  { value: 'custom', label: 'Personalizado' },
]

/** Período usado como base de comparação nos KPIs. */
const PREVIOUS_PERIOD: Partial<Record<Period, Period>> = {
  today: 'yesterday',
  last7: 'prev7',
  last30: 'prev30',
  this_month: 'last_month',
}

const LEVEL_OPTIONS: { value: Level; label: string }[] = [
  { value: 'campaigns', label: 'Campanhas' },
  { value: 'adSets', label: 'Conjuntos' },
  { value: 'ads', label: 'Anúncios' },
]

const INSIGHT_TONE_CLASSES: Record<InsightCard['tone'], string> = {
  success: 'border-amber-500/25 bg-amber-500/[0.06]',
  danger: 'border-red-500/25 bg-red-500/[0.06]',
  info: 'border-zinc-700/60 bg-zinc-900/60',
  neutral: 'border-zinc-800/60 bg-zinc-900/40',
}

const INSIGHT_VALUE_CLASSES: Record<InsightCard['tone'], string> = {
  success: 'text-amber-200',
  danger: 'text-red-300',
  info: 'text-zinc-200',
  neutral: 'text-zinc-400',
}

function VerdictBadge({ item }: { item: EnrichedCampaignItem }) {
  const tag = item.analysis.primary
  const classes = TONE_CLASSES[tag.tone as keyof typeof TONE_CLASSES] ?? TONE_CLASSES.warning
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${classes}`}
    >
      {tag.emoji} {tag.label}
    </span>
  )
}

type SortKey = 'score' | 'name' | 'spend' | 'ctr' | 'leads' | 'cpl'
type RankFilter = 'all' | 'active' | 'attention'

const RANK_FILTERS: { value: RankFilter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'active', label: 'Ativas' },
  { value: 'attention', label: 'Precisam de ação' },
]

function SortHeader({
  label,
  field,
  sort,
  onSort,
  align = 'right',
}: {
  label: string
  field: SortKey
  sort: { key: SortKey; dir: 'asc' | 'desc' }
  onSort: (key: SortKey) => void
  align?: 'left' | 'right'
}) {
  const active = sort.key === field
  return (
    <th
      className={`font-medium ${align === 'right' ? 'num' : ''}`}
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button type="button" className={`th-sort ${active ? 'th-sort-active' : ''}`} onClick={() => onSort(field)}>
        {label}
        <i className={`fa-solid ${active ? (sort.dir === 'asc' ? 'fa-sort-up' : 'fa-sort-down') : 'fa-sort'}`} />
      </button>
    </th>
  )
}

/** Períodos que ficam à mão no controle segmentado; o resto fica em "Outro período". */
const MAIN_PERIODS: { value: Period; label: string }[] = [
  { value: 'today', label: 'Hoje' },
  { value: 'last7', label: '7 dias' },
  { value: 'last30', label: '30 dias' },
  { value: 'this_month', label: 'Este mês' },
]

/** Como o período aparece na frase do topo. */
const PERIOD_PHRASE: Partial<Record<Period, string>> = {
  today: 'Hoje',
  yesterday: 'Ontem',
  last7: 'Nos últimos 7 dias',
  last30: 'Nos últimos 30 dias',
  this_month: 'Neste mês',
  last_month: 'No mês passado',
  prev7: 'Nos 7 dias anteriores',
  prev30: 'Nos 30 dias anteriores',
  custom: 'No período escolhido',
}

const TOP_ROWS = 5

function DeltaLine({ value, higherIsBetter = true }: { value: number | null; higherIsBetter?: boolean | null }) {
  if (value == null) return <span className="ini-delta">sem comparação</span>
  const flat = Math.abs(value) < 0.5
  const good = higherIsBetter === null || flat ? null : higherIsBetter ? value > 0 : value < 0
  return (
    <span className={`ini-delta ${good === true ? 'ini-delta-good' : good === false ? 'ini-delta-bad' : ''}`}>
      <i className={`fa-solid ${flat ? 'fa-minus' : value > 0 ? 'fa-arrow-up' : 'fa-arrow-down'}`} aria-hidden />
      {flat ? 'igual' : `${Math.abs(value).toFixed(Math.abs(value) >= 100 ? 0 : 1)}%`}
      <span className="ini-delta-note"> vs. antes</span>
    </span>
  )
}

interface TileProps {
  label: string
  icon: string
  cor: string
  value: string
  sub?: string
  delta: number | null
  higherIsBetter?: boolean | null
  spark?: number[]
  to?: string
  loading?: boolean
  hint: string
}

/** Cartão grande do resumo: rótulo, número, variação e, quando dá, para onde ir ver mais. */
function ResumoTile({ label, icon, cor, value, sub, delta, higherIsBetter, spark, to, loading, hint }: TileProps) {
  const body = (
    <>
      <span className="ini-tile-head">
        <span className="ini-tile-ico" style={{ '--ico': cor } as CSSProperties} aria-hidden>
          <i className={`fa-solid ${icon}`} />
        </span>
        <span className="ini-tile-label">{label}</span>
        {to && <i className="fa-solid fa-chevron-right ini-tile-go" aria-hidden />}
      </span>
      {loading ? <span className="skeleton ini-tile-skel" /> : <span className="ini-tile-value">{value}</span>}
      <span className="ini-tile-foot">
        {!loading && <DeltaLine value={delta} higherIsBetter={higherIsBetter} />}
        {sub && <span className="ini-tile-sub">{sub}</span>}
      </span>
      {spark && spark.length > 1 && !loading && (
        <span className="ini-tile-spark">
          <Sparkline values={spark} stroke={cor} />
        </span>
      )}
    </>
  )
  return to ? (
    <Link to={to} className="ini-tile" title={hint} aria-label={`${label}: ${value}. ${hint}`}>
      {body}
    </Link>
  ) : (
    <div className="ini-tile" title={hint}>
      {body}
    </div>
  )
}

interface Pendencia {
  id: string
  icon: string
  cor: string
  title: string
  detail: string
  to?: string
  onClick?: () => void
}

/** Linha de lista no estilo dos Ajustes: ícone colorido, título, detalhe e a setinha. */
function ListaItem({ item }: { item: Pendencia }) {
  const inner = (
    <>
      <span className="ini-lista-ico" style={{ '--ico': item.cor } as CSSProperties} aria-hidden>
        <i className={`fa-solid ${item.icon}`} />
      </span>
      <span className="ini-lista-txt">
        <b>{item.title}</b>
        <small>{item.detail}</small>
      </span>
      <i className="fa-solid fa-chevron-right ini-lista-go" aria-hidden />
    </>
  )
  return item.to ? (
    <Link to={item.to} className="ini-lista-item">
      {inner}
    </Link>
  ) : (
    <button type="button" className="ini-lista-item" onClick={item.onClick}>
      {inner}
    </button>
  )
}

/** Seção que abre e fecha (leituras longas ficam guardadas até a pessoa pedir). */
function Gaveta({ id, icon, cor, title, detail, children }: { id: string; icon: string; cor: string; title: string; detail: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="surface-card ini-gaveta">
      <button type="button" className="ini-gaveta-btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span className="ini-lista-ico" style={{ '--ico': cor } as CSSProperties} aria-hidden>
          <i className={`fa-solid ${icon}`} />
        </span>
        <span className="ini-lista-txt">
          <b>{title}</b>
          <small>{detail}</small>
        </span>
        <i className={`fa-solid fa-chevron-down ini-lista-go ${open ? 'ini-girado' : ''}`} aria-hidden />
      </button>
      <div id={id} hidden={!open} className="ini-gaveta-corpo">
        {children}
      </div>
    </section>
  )
}

export default function DashboardPage() {
  const user = useAuthStore((state) => state.user)
  const [period, setPeriod] = useState<Period>('last7')
  const [level, setLevel] = useState<Level>('campaigns')
  const [accountId, setAccountId] = useState<string | null>(null)
  const [customRange, setCustomRange] = useState(defaultCustomRange())
  const platform = usePlatformStore((state) => state.platform)
  const isMeta = platform === 'meta'

  const accountsQuery = useQuery({ queryKey: ['ad-accounts'], queryFn: fetchAdAccounts, retry: false, enabled: isMeta })
  const accounts = useMemo(() => sortAccountsByRecent(accountsQuery.data?.accounts ?? []), [accountsQuery.data])
  const resolvedAccountId = accountId ?? accountsQuery.data?.defaultAccountId ?? accounts[0]?.id ?? null
  const selectedAccountName = accounts.find((account) => account.id === resolvedAccountId)?.name

  const setActiveAccountTheme = useAccountThemeStore((state) => state.setAccountName)
  useEffect(() => {
    if (selectedAccountName) setActiveAccountTheme(selectedAccountName)
  }, [selectedAccountName, setActiveAccountTheme])

  const rangeReady = period !== 'custom' || Boolean(customRange.since && customRange.until)

  const insightsQuery = useQuery({
    queryKey: ['meta-insights', resolvedAccountId, period, customRange.since, customRange.until],
    queryFn: () => fetchMetaInsights(period, resolvedAccountId, period === 'custom' ? customRange : {}),
    enabled: isMeta && Boolean(resolvedAccountId) && rangeReady,
    retry: false,
  })

  const items = useMemo(() => (insightsQuery.data?.[level] ?? []) as CampaignItem[], [insightsQuery.data, level])
  const summary = useMemo(
    () => computeSummary(items, { dailyByCampaign: insightsQuery.data?.dailyByCampaign }),
    [items, insightsQuery.data],
  )
  const insightCards = useMemo(
    () => buildInsights(items, { dailyByCampaign: insightsQuery.data?.dailyByCampaign }) as InsightCard[],
    [items, insightsQuery.data],
  )
  const allRanked = (summary.enriched ?? []) as EnrichedCampaignItem[]

  const [search, setSearch] = useState('')
  const [rankFilter, setRankFilter] = useState<RankFilter>('all')
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'score', dir: 'desc' })
  const [showAllRows, setShowAllRows] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [salesRow, setSalesRow] = useState<CampaignSalesRow | null>(null)
  const rankingRef = useRef<HTMLElement>(null)

  function handleSort(key: SortKey) {
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: key === 'name' || key === 'cpl' ? 'asc' : 'desc' },
    )
  }

  const ranked = useMemo(() => {
    const term = normalizeName(search)
    const list = allRanked.filter((item) => {
      if (term && !normalizeName(item.name).includes(term)) return false
      if (rankFilter === 'active') return item.status === 'Ativa'
      if (rankFilter === 'attention') return ['pause', 'fix'].includes(item.analysis.verdict)
      return true
    })
    const value = (item: EnrichedCampaignItem): number | string => {
      if (sort.key === 'score') return item.analysis.score
      if (sort.key === 'name') return item.name.toLowerCase()
      // CPL sem leads vai para o fim, qualquer que seja a direção.
      if (sort.key === 'cpl') return item.leads > 0 ? item.cpl : sort.dir === 'asc' ? Infinity : -Infinity
      return item[sort.key] as number
    }
    return [...list].sort((a, b) => {
      const va = value(a)
      const vb = value(b)
      if (va === vb) return 0
      const result = typeof va === 'string' ? va.localeCompare(vb as string) : (va as number) < (vb as number) ? -1 : 1
      return sort.dir === 'asc' ? result : -result
    })
  }, [allRanked, search, rankFilter, sort])

  const visibleRows = showAllRows ? ranked : ranked.slice(0, TOP_ROWS)
  const selectedItem = selectedId ? (allRanked.find((item) => item.id === selectedId) ?? null) : null
  const dailySeries = useMemo(() => aggregateDailySeries(insightsQuery.data?.dailyByCampaign), [insightsQuery.data])

  const previousPeriod = PREVIOUS_PERIOD[period]
  const previousQuery = useQuery({
    queryKey: ['meta-insights', resolvedAccountId, previousPeriod],
    queryFn: () => fetchMetaInsights(previousPeriod as Period, resolvedAccountId, {}),
    enabled: isMeta && Boolean(resolvedAccountId) && Boolean(previousPeriod),
    retry: false,
  })
  const previousTotals = useMemo(() => {
    const prevItems = (previousQuery.data?.[level] ?? []) as CampaignItem[]
    if (!previousQuery.data || !prevItems.length) return null
    return computeSummary(prevItems, { dailyByCampaign: previousQuery.data.dailyByCampaign }).totals
  }, [previousQuery.data, level])

  const purchasesQuery = useQuery({ queryKey: ['purchases'], queryFn: fetchPurchases, retry: false })
  const recuperacaoQuery = useQuery({ queryKey: ['recuperacao'], queryFn: () => fetchRecuperacao(), retry: false })

  // Vendas contadas pela data da venda, no período escolhido lá em cima e no período anterior de mesmo tamanho.
  const range = resolveExplicitRange(period, period === 'custom' ? customRange : {})
  const vendas = useMemo(() => {
    if (!range.ok || !range.since || !range.until || !purchasesQuery.data) return null
    const antes = periodoAnterior(range.since, range.until)
    return {
      atual: vendasNoPeriodo(purchasesQuery.data, range.since, range.until),
      anterior: vendasNoPeriodo(purchasesQuery.data, antes.since, antes.until),
    }
  }, [purchasesQuery.data, range.ok, range.since, range.until])

  const salesByCampaign = useMemo(() => {
    const campaigns = (insightsQuery.data?.campaigns ?? []) as CampaignItem[]
    return matchSalesToCampaigns(campaigns, purchasesQuery.data ?? [])
  }, [insightsQuery.data, purchasesQuery.data])

  function handleAccountChange(id: string) {
    setAccountId(id)
    pushRecentAccount(id)
  }

  const isLoading = accountsQuery.isLoading || (insightsQuery.isLoading && rangeReady)
  const loadError = accountsQuery.error ?? insightsQuery.error
  const metaReady = isMeta && !isLoading && !loadError && Boolean(insightsQuery.data)

  // O que pede ação agora: campanhas com veredito ruim e clientes parados na recuperação.
  const pendencias = useMemo(() => {
    const lista: Pendencia[] = []
    const problemas = allRanked.filter((item) => ['pause', 'fix'].includes(item.analysis.verdict))
    if (metaReady && problemas.length) {
      lista.push({
        id: 'campanhas',
        icon: 'fa-bullhorn',
        cor: '#d62828',
        title: `${problemas.length} ${problemas.length === 1 ? 'campanha pede' : 'campanhas pedem'} ajuste`,
        detail: problemas.slice(0, 2).map((item) => item.name).join(' · '),
        onClick: () => {
          setRankFilter('attention')
          setShowAllRows(true)
          rankingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        },
      })
    }
    const motivos = recuperacaoQuery.data?.resumo.porMotivo
    if (motivos?.pix_boleto.abertos) {
      lista.push({
        id: 'pix',
        icon: 'fa-qrcode',
        cor: '#2a9d8f',
        title: `${motivos.pix_boleto.abertos} Pix/boleto sem pagar`,
        detail: `${formatCurrency(motivos.pix_boleto.valorAberto)} esperando — um lembrete costuma resolver`,
        to: '/recuperacao?motivo=pix_boleto',
      })
    }
    if (motivos?.abandono.abertos) {
      lista.push({
        id: 'carrinho',
        icon: 'fa-cart-arrow-down',
        cor: '#ff9500',
        title: `${motivos.abandono.abertos} ${motivos.abandono.abertos === 1 ? 'carrinho abandonado' : 'carrinhos abandonados'}`,
        detail: `${formatCurrency(motivos.abandono.valorAberto)} em jogo`,
        to: '/recuperacao?motivo=abandono',
      })
    }
    const outros = (motivos?.cancelamento.abertos ?? 0) + (motivos?.reembolso.abertos ?? 0)
    if (outros) {
      lista.push({
        id: 'cancelamentos',
        icon: 'fa-rotate-left',
        cor: '#6c5ce7',
        title: `${outros} ${outros === 1 ? 'cancelamento ou reembolso' : 'cancelamentos ou reembolsos'}`,
        detail: 'Vale uma conversa antes de perder o aluno',
        to: '/recuperacao?motivo=cancelamento',
      })
    }
    return lista
  }, [allRanked, metaReady, recuperacaoQuery.data])

  const frase = fraseDoPeriodo({
    rotulo: PERIOD_PHRASE[period] ?? 'No período',
    vendas: vendas?.atual.quantidade ?? null,
    leads: metaReady ? summary.totals.leads : null,
    pendencias: pendencias.length,
  })

  const roas = metaReady && summary.totals.spend > 0 && vendas ? vendas.atual.receita / summary.totals.spend : null
  const roasAntes = previousTotals && previousTotals.spend > 0 && vendas ? vendas.anterior.receita / previousTotals.spend : null
  const isMainPeriod = MAIN_PERIODS.some((option) => option.value === period)

  return (
    <div className="space-y-6 sm:space-y-8 ini">
      <PageHero>
        <p className="section-label">
          {getGreeting()}, {getDisplayName(user)}
        </p>
        <Typewriter as="h2" className="section-title mt-1" text="Seu painel" />
        <p className="ini-frase" aria-live="polite">
          {frase || 'Carregando o resumo do período…'}
        </p>

        {isMeta && (
          <div className="ini-controles">
            <div className="seg" role="group" aria-label="Período">
              {MAIN_PERIODS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setPeriod(option.value)}
                  aria-pressed={period === option.value}
                  className={`seg-btn ${period === option.value ? 'seg-btn-active' : ''}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <select
              className={`filter-select ini-outro ${isMainPeriod ? '' : 'ini-outro-on'}`}
              aria-label="Outro período"
              value={isMainPeriod ? '' : period}
              onChange={(event) => event.target.value && setPeriod(event.target.value as Period)}
            >
              <option value="">Outro período…</option>
              {PERIOD_OPTIONS.filter((option) => !MAIN_PERIODS.some((main) => main.value === option.value)).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {period === 'custom' && (
              <div className="filter-dates">
                <input
                  type="date"
                  className="filter-select"
                  aria-label="De"
                  value={customRange.since}
                  max={customRange.until}
                  onChange={(event) => setCustomRange((prev) => ({ ...prev, since: event.target.value }))}
                />
                <span className="text-zinc-600">—</span>
                <input
                  type="date"
                  className="filter-select"
                  aria-label="Até"
                  value={customRange.until}
                  min={customRange.since}
                  onChange={(event) => setCustomRange((prev) => ({ ...prev, until: event.target.value }))}
                />
              </div>
            )}
          </div>
        )}

        <div className="ini-contexto">
          <PlatformSelect />
          {isMeta && accounts.length > 1 && (
            <select
              className="filter-select ini-conta"
              aria-label="Conta de anúncios"
              title={selectedAccountName ?? ''}
              value={resolvedAccountId ?? ''}
              onChange={(event) => handleAccountChange(event.target.value)}
            >
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          )}
          {isMeta && accounts.length === 1 && <span className="ini-conta-nome">{selectedAccountName}</span>}
          <Link to="/compare" className="ini-link">
            <i className="fa-solid fa-scale-balanced" aria-hidden /> Comparar períodos
          </Link>
        </div>
      </PageHero>

      {!isMeta && <PlatformComingSoon />}

      {isMeta && loadError && (
        <section className="surface-card ini-aviso" role="alert">
          <i className="fa-solid fa-triangle-exclamation" aria-hidden />
          {(loadError as Error).message === 'SESSION_EXPIRED'
            ? 'Sua sessão expirou. Faça login novamente.'
            : (loadError as Error).message || 'Não foi possível carregar os dados da Meta.'}
        </section>
      )}

      {/* 1. O essencial do período, em quatro números. */}
      <section
        className="ini-resumo"
        aria-label="Resumo do período"
        data-tour="Resumo"
        data-tour-text="Os quatro números que importam no período: receita, leads, investimento e retorno. Toque num cartão para ver os detalhes."
      >
        <ResumoTile
          label="Receita"
          icon="fa-sack-dollar"
          cor="#2ea44f"
          value={vendas ? formatCurrency(vendas.atual.receita) : '—'}
          sub={vendas ? `${formatNumber(vendas.atual.quantidade)} ${vendas.atual.quantidade === 1 ? 'venda' : 'vendas'}` : undefined}
          delta={vendas ? variacao(vendas.atual.receita, vendas.anterior.receita) : null}
          to="/purchases"
          loading={purchasesQuery.isLoading}
          hint="Vendas aprovadas no período, pela data da venda. Abre Compras."
        />
        <ResumoTile
          label="Leads"
          icon="fa-user-plus"
          cor="#2a7fff"
          value={metaReady ? formatNumber(summary.totals.leads) : '—'}
          sub={metaReady && summary.totals.leads > 0 ? `${formatCurrency(summary.totals.cpl)} por lead` : undefined}
          delta={metaReady ? variacao(summary.totals.leads, previousTotals?.leads ?? null) : null}
          spark={metaReady ? dailySeries.map((d) => d.leads) : undefined}
          to="/leads"
          loading={isMeta && isLoading}
          hint="Leads que os anúncios trouxeram no período. Abre Leads."
        />
        <ResumoTile
          label="Investimento"
          icon="fa-coins"
          cor="#ff9500"
          value={metaReady ? formatCurrency(summary.totals.spend) : '—'}
          sub={metaReady ? `CTR ${formatPercent(summary.totals.ctr)} · CPC ${formatCurrency(summary.totals.cpc)}` : undefined}
          delta={metaReady ? variacao(summary.totals.spend, previousTotals?.spend ?? null) : null}
          higherIsBetter={null}
          spark={metaReady ? dailySeries.map((d) => d.spend) : undefined}
          loading={isMeta && isLoading}
          hint="Quanto foi gasto em anúncios no período."
        />
        <ResumoTile
          label="Retorno"
          icon="fa-arrow-trend-up"
          cor="#9b5de5"
          value={roas != null ? `${formatDecimal(roas)}x` : '—'}
          sub={roas != null ? `Cada R$ 1 em anúncio voltou ${formatCurrency(roas)}` : 'Receita dividida pelo investimento'}
          delta={roas != null ? variacao(roas, roasAntes) : null}
          loading={(isMeta && isLoading) || purchasesQuery.isLoading}
          hint="Receita do período dividida pelo investimento do período."
        />
      </section>

      {/* 2. O que precisa de você agora, ao lado da meta do mês. */}
      <div className="ini-duas">
        <section className="surface-card ini-pend" aria-labelledby="ini-pend-titulo">
          <div className="ini-sec-head">
            <div>
              <p className="section-label">Agora</p>
              <h3 id="ini-pend-titulo" className="section-title">
                Precisa de você
              </h3>
            </div>
            {pendencias.length > 0 && <span className="ini-badge">{pendencias.length}</span>}
          </div>
          {recuperacaoQuery.isLoading && !pendencias.length ? (
            <div className="space-y-2" aria-busy="true">
              <div className="skeleton h-12 w-full" />
              <div className="skeleton h-12 w-full" />
            </div>
          ) : pendencias.length ? (
            <ul className="ini-lista">
              {pendencias.map((item) => (
                <li key={item.id}>
                  <ListaItem item={item} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="ini-vazio">
              <i className="fa-solid fa-circle-check" aria-hidden />
              <b>Tudo em dia</b>
              <small>Nenhuma campanha com problema e ninguém esperando na recuperação.</small>
            </div>
          )}
          <Link to="/acoes" className="ini-link ini-link-fim">
            Abrir a Central de Ações <i className="fa-solid fa-arrow-right" aria-hidden />
          </Link>
        </section>

        {isMeta && (
          <Reveal index={1} tour="Meta do mês" tourText="Quanto do orçamento e dos leads da meta já foi usado neste mês.">
            <GoalCard accountId={resolvedAccountId} />
          </Reveal>
        )}
      </div>

      {isMeta && isLoading && !loadError && (
        <div className="surface-card p-5" aria-busy="true" aria-label="Carregando dados da conta">
          <div className="skeleton mb-4 h-3 w-32" />
          <div className="skeleton h-40 w-full" />
        </div>
      )}

      {metaReady && (
        <>
          {/* 3. Como o período andou, dia a dia. */}
          <Reveal index={2} tour="Tendência diária" tourText="Investimento, leads e custo por lead dia a dia.">
            <TrendCharts data={dailySeries} />
          </Reveal>

          {/* 4. Campanhas: as 5 que mais importam; o resto a um toque. */}
          <Reveal
            as="section"
            index={3}
            className="surface-card overflow-hidden"
            tour="Campanhas"
            tourText="Cada campanha com nota, veredito e custo por lead. Toque numa linha para ver os detalhes."
          >
            <section ref={rankingRef} aria-labelledby="ini-rank-titulo" className="ini-rank">
              <div className="ini-sec-head p-4 pb-2">
                <div className="min-w-0">
                  <p className="section-label">Ranking por nota</p>
                  <h3 id="ini-rank-titulo" className="section-title">
                    {LEVEL_OPTIONS.find((option) => option.value === level)?.label}
                  </h3>
                </div>
                <div className="seg" role="group" aria-label="Nível">
                  {LEVEL_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setLevel(option.value)}
                      aria-pressed={level === option.value}
                      className={`seg-btn ${level === option.value ? 'seg-btn-active' : ''}`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              {showAllRows && (
                <div className="rank-toolbar">
                  <div className="rank-search">
                    <i className="fa-solid fa-magnifying-glass" />
                    <input
                      type="search"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Buscar pelo nome…"
                      aria-label="Buscar pelo nome"
                    />
                  </div>
                  <div className="seg" role="group" aria-label="Filtrar">
                    {RANK_FILTERS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className={`seg-btn ${rankFilter === option.value ? 'seg-btn-active' : ''}`}
                        onClick={() => setRankFilter(option.value)}
                        aria-pressed={rankFilter === option.value}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() =>
                      exportCsv(
                        `ranking-${level}-${period}.csv`,
                        ['Nome', 'Status', 'Veredito', 'Gasto', 'CTR', 'Leads', 'CPL', 'Nota'],
                        ranked.map((item) => [
                          item.name,
                          item.status,
                          item.analysis.primary.label,
                          item.spend,
                          item.ctr,
                          item.leads,
                          item.leads > 0 ? item.cpl : '',
                          item.analysis.score,
                        ]),
                      )
                    }
                  >
                    <i className="fa-solid fa-download mr-1.5" aria-hidden />
                    CSV
                  </button>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="data-table data-table-brief">
                  <thead>
                    <tr className="border-y border-zinc-800/60 text-xs text-zinc-500">
                      <th className="font-medium">#</th>
                      <SortHeader label="Nome" field="name" sort={sort} onSort={handleSort} align="left" />
                      <th className="font-medium">Status</th>
                      <th className="font-medium">Veredito</th>
                      <SortHeader label="Gasto" field="spend" sort={sort} onSort={handleSort} />
                      <SortHeader label="CTR" field="ctr" sort={sort} onSort={handleSort} />
                      <SortHeader label="Leads" field="leads" sort={sort} onSort={handleSort} />
                      <SortHeader label="CPL" field="cpl" sort={sort} onSort={handleSort} />
                      <SortHeader label="Nota" field="score" sort={sort} onSort={handleSort} />
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((item, index) => (
                      <tr
                        key={item.id}
                        className="row-click border-b border-zinc-900/80 last:border-0"
                        onClick={() => setSelectedId(item.id)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') setSelectedId(item.id)
                        }}
                        tabIndex={0}
                      >
                        <td className="cell-rank text-zinc-600">{index + 1}</td>
                        <td className="cell-name text-zinc-200" title={item.name}>
                          {item.name}
                        </td>
                        <td data-label="Status" className="cell-more">
                          <span className={`text-xs ${item.status === 'Ativa' ? 'text-emerald-400' : 'text-zinc-600'}`}>{item.status}</span>
                        </td>
                        <td className="cell-brief cell-nolabel cell-wide" data-label="Veredito">
                          <VerdictBadge item={item} />
                        </td>
                        <td className="cell-brief num text-zinc-300" data-label="Gasto">
                          {formatCurrency(item.spend)}
                        </td>
                        <td className="cell-more num text-zinc-300" data-label="CTR">
                          {formatDecimal(item.ctr)}%
                        </td>
                        <td className="cell-brief num text-zinc-300" data-label="Leads" title={leadsHint(item) ?? undefined}>
                          {formatNumber(item.leads)}
                          {leadsHint(item) && <span className="ml-1 text-[10px] text-zinc-500">●</span>}
                        </td>
                        <td className="cell-more num text-zinc-300" data-label="CPL">
                          {item.leads > 0 ? formatCurrency(item.cpl) : '—'}
                        </td>
                        <td className="cell-key num cell-score font-semibold text-zinc-200" data-label="Nota">
                          {item.analysis.score}
                        </td>
                      </tr>
                    ))}
                    {!visibleRows.length && (
                      <tr>
                        <td colSpan={9} className="cell-empty text-center text-zinc-600">
                          {allRanked.length ? 'Nenhum resultado para esse filtro.' : 'Nenhum dado para o período selecionado.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {(ranked.length > TOP_ROWS || showAllRows) && (
                <button
                  type="button"
                  className="ini-mais"
                  aria-expanded={showAllRows}
                  onClick={() => {
                    if (showAllRows) {
                      setSearch('')
                      setRankFilter('all')
                    }
                    setShowAllRows(!showAllRows)
                  }}
                >
                  {showAllRows ? 'Mostrar só as 5 primeiras' : `Ver todas as ${ranked.length} · buscar, filtrar e exportar`}
                  <i className={`fa-solid fa-chevron-down ${showAllRows ? 'ini-girado' : ''}`} aria-hidden />
                </button>
              )}
            </section>
          </Reveal>

          {/* 5. Leituras mais longas: fechadas até a pessoa pedir. */}
          <Gaveta
            id="ini-reco"
            icon="fa-wand-magic-sparkles"
            cor="#9b5de5"
            title="Recomendações automáticas"
            detail={`${insightCards.length} leituras sobre onde investir mais, corrigir ou pausar`}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {insightCards.map((card) => (
                <div
                  key={card.title}
                  className={`surface-card rounded-2xl border p-4 ${INSIGHT_TONE_CLASSES[card.tone]} ${card.fullWidth ? 'sm:col-span-2 xl:col-span-3' : ''}`}
                >
                  <p className="section-label">{card.title}</p>
                  <p className={`mt-1 text-sm font-semibold ${INSIGHT_VALUE_CLASSES[card.tone]}`}>{card.value}</p>
                  {card.detail && <p className="mt-1 text-xs text-zinc-500">{card.detail}</p>}
                </div>
              ))}
            </div>
          </Gaveta>

          <Gaveta
            id="ini-vendas"
            icon="fa-receipt"
            cor="#2ea44f"
            title="Vendas por campanha"
            detail="Vendas cruzadas com o gasto de cada campanha: custo por venda e retorno"
          >
            <p className="mb-2 text-xs text-zinc-600">O gasto é do período escolhido; as vendas são de todo o histórico da campanha.</p>
            <div className="overflow-x-auto">
              <table className="data-table data-table-brief">
                <thead>
                  <tr className="border-y border-zinc-800/60 text-xs text-zinc-500">
                    <th className="font-medium">Campanha</th>
                    <th className="num font-medium">Gasto (período)</th>
                    <th className="num font-medium">Vendas (total)</th>
                    <th className="num font-medium">Custo por venda</th>
                    <th className="num font-medium">Receita</th>
                    <th className="num font-medium">ROI</th>
                  </tr>
                </thead>
                <tbody>
                  {salesByCampaign.map((row) => {
                    const costPerSale = row.sales > 0 ? row.spend / row.sales : null
                    const roi = row.revenueCount > 0 && row.spend > 0 ? row.revenue / row.spend : null
                    return (
                      <tr
                        key={row.campaignId}
                        className="row-click border-b border-zinc-900/80 last:border-0"
                        onClick={() => setSalesRow(row)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') setSalesRow(row)
                        }}
                        tabIndex={0}
                      >
                        <td className="cell-name text-zinc-200" title={row.name}>
                          {row.name}
                        </td>
                        <td className="cell-brief num text-zinc-300" data-label="Gasto">
                          {formatCurrency(row.spend)}
                        </td>
                        <td className="cell-brief num text-zinc-300" data-label="Vendas">
                          {formatNumber(row.sales)}
                        </td>
                        <td className="cell-more num text-zinc-300" data-label="Custo por venda">
                          {costPerSale != null ? formatCurrency(costPerSale) : '—'}
                        </td>
                        <td className="cell-more num text-zinc-300" data-label="Receita">
                          {row.revenueCount > 0 ? formatCurrency(row.revenue) : '—'}
                        </td>
                        <td className="cell-key num font-semibold text-zinc-200" data-label="ROI">
                          {roi != null ? `${formatDecimal(roi)}x` : '—'}
                        </td>
                      </tr>
                    )
                  })}
                  {!salesByCampaign.length && (
                    <tr>
                      <td colSpan={6} className="cell-empty text-center text-zinc-600">
                        Nenhuma venda encontrada para as campanhas deste período.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Gaveta>
        </>
      )}

      {salesRow && <CampaignSalesModal row={salesRow} onClose={() => setSalesRow(null)} />}

      {selectedItem && insightsQuery.data && (
        <CampaignDetail
          item={selectedItem}
          level={level}
          data={insightsQuery.data}
          averages={summary.averages}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  )
}

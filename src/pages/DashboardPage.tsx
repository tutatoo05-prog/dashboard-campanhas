import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PageHero } from '@/components/flash/PageHero.tsx'
import { useQuery } from '@tanstack/react-query'
import { fetchAdAccounts, fetchMetaInsights } from '@/services/dataService.ts'
import { fetchPurchases } from '@/services/purchaseService.ts'
import { fetchRecuperacao } from '@/services/recuperacaoService.ts'
import { periodoAnterior, receitaPorDia, somarDias, variacao, vendasNoPeriodo } from '@/lib/inicio.js'
import { computeSummary, buildInsights, TONE_CLASSES } from '@/lib/analysis.js'
import { pushRecentAccount, sortAccountsByRecent } from '@/lib/recentAccounts.ts'
import { formatCurrency, formatNumber, formatDecimal } from '@/lib/format.ts'
import { defaultCustomRange, resolveExplicitRange } from '@/lib/period.ts'
import { aggregateDailySeries } from '@/lib/dailySeries.ts'
import { GraficoWidget } from '@/components/dashboard/GraficoWidget.tsx'
import { SeletorConta, SeletorPeriodo } from '@/components/dashboard/PainelControles.tsx'
import { GastoVolta, MiniBarras, ReceitaGrafico } from '@/components/dashboard/WidgetGraficos.tsx'
import { CampaignDetail } from '@/components/campaign/CampaignDrawer.tsx'
import { CampaignSalesModal, type CampaignSalesRow } from '@/components/dashboard/CampaignSalesModal.tsx'
import { Typewriter } from '@/components/mascot/Typewriter.tsx'
import { exportCsv } from '@/lib/csv.ts'
import { getDisplayName, getGreeting } from '@/lib/userDisplay.ts'
import { leadsHint } from '@/lib/leadsHint.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { useAccountThemeStore } from '@/store/accountThemeStore.ts'
import { usePlatformStore } from '@/store/platformStore.ts'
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

const TOP_ROWS = 5

function DeltaLine({ value, higherIsBetter = true }: { value: number | null; higherIsBetter?: boolean | null }) {
  if (value == null) return null
  const flat = Math.abs(value) < 0.5
  const good = higherIsBetter === null || flat ? null : higherIsBetter ? value > 0 : value < 0
  return (
    <span title="Comparado ao período anterior" className={`ini-delta ${good === true ? 'ini-delta-good' : good === false ? 'ini-delta-bad' : ''}`}>
      <i className={`fa-solid ${flat ? 'fa-minus' : value > 0 ? 'fa-arrow-up' : 'fa-arrow-down'}`} aria-hidden />
      {flat ? 'igual' : `${formatDecimal(Math.abs(value), Math.abs(value) >= 10 ? 0 : 1)}%`}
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
  /** Desenho no pé do cartão (barras do período). */
  grafico?: ReactNode
  className?: string
  to?: string
  loading?: boolean
  hint: string
}

/** Cartão grande do resumo: rótulo, número, variação e, quando dá, para onde ir ver mais. */
function ResumoTile({ label, icon, cor, value, sub, delta, higherIsBetter, grafico, className = '', to, loading, hint }: TileProps) {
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
      {!loading && grafico}
    </>
  )
  return to ? (
    <Link to={to} className={`ini-tile ${className}`} style={{ '--ico': cor } as CSSProperties} title={hint} aria-label={`${label}: ${value}. ${hint}`}>
      {body}
    </Link>
  ) : (
    <div className={`ini-tile ${className}`} style={{ '--ico': cor } as CSSProperties} title={hint}>
      {body}
    </div>
  )
}

interface Pendencia {
  id: string
  icon: string
  cor: string
  quantidade: number
  label: string
  to?: string
  onClick?: () => void
}

/** Uma parte do cartão "Precisa de você": ícone, número e nome. O toque leva para onde resolver. */
function PendenciaItem({ item }: { item: Pendencia }) {
  const inner = (
    <>
      <span className="ini-tile-ico pend-ico" style={{ '--ico': item.cor } as CSSProperties} aria-hidden>
        <i className={`fa-solid ${item.icon}`} />
      </span>
      <span className="pend-txt">
        <b>{formatNumber(item.quantidade)}</b>
        <span>{item.label}</span>
      </span>
      <i className="fa-solid fa-chevron-right ini-tile-go" aria-hidden />
    </>
  )
  return item.to ? (
    <Link to={item.to} className="pend-item">
      {inner}
    </Link>
  ) : (
    <button type="button" className="pend-item" onClick={item.onClick}>
      {inner}
    </button>
  )
}

/** Widget que abre e fecha: fechado ocupa meia linha, aberto ocupa a linha toda. */
function Gaveta({ id, icon, cor, title, children }: { id: string; icon: string; cor: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <section className={`wg-card ini-gaveta ${open ? 'wg-4' : 'wg-2'}`}>
      <button type="button" className="ini-gaveta-btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span className="ini-lista-ico" style={{ '--ico': cor } as CSSProperties} aria-hidden>
          <i className={`fa-solid ${icon}`} />
        </span>
        <span className="ini-lista-txt">
          <b>{title}</b>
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

  const topRows = allRanked.slice(0, TOP_ROWS)
  const maxLeads = Math.max(1, ...topRows.map((item) => item.leads))

  function fecharTabela() {
    setSearch('')
    setRankFilter('all')
    setShowAllRows(false)
  }

  function abrirTabela(filtro: RankFilter) {
    setRankFilter(filtro)
    setShowAllRows(true)
    // A tabela só existe depois de aberta: espera ela entrar na tela para rolar até lá.
    setTimeout(() => rankingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }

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

  // Um dia só não forma curva: aí o gráfico mostra os 7 dias que terminam nele.
  const receitaDiaria = useMemo(() => {
    if (!range.ok || !range.since || !range.until || !purchasesQuery.data) return []
    const desde = range.since === range.until ? somarDias(range.until, -6) : range.since
    return receitaPorDia(purchasesQuery.data, desde, range.until)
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
        quantidade: problemas.length,
        label: problemas.length === 1 ? 'Campanha com problema' : 'Campanhas com problema',
        onClick: () => abrirTabela('attention'),
      })
    }
    const motivos = recuperacaoQuery.data?.resumo.porMotivo
    if (motivos?.pix_boleto.abertos) {
      lista.push({
        id: 'pix',
        icon: 'fa-qrcode',
        cor: '#2a9d8f',
        quantidade: motivos.pix_boleto.abertos,
        label: 'Pix ou boleto sem pagar',
        to: '/recuperacao?motivo=pix_boleto',
      })
    }
    if (motivos?.abandono.abertos) {
      lista.push({
        id: 'carrinho',
        icon: 'fa-cart-arrow-down',
        cor: '#ff9500',
        quantidade: motivos.abandono.abertos,
        label: motivos.abandono.abertos === 1 ? 'Carrinho abandonado' : 'Carrinhos abandonados',
        to: '/recuperacao?motivo=abandono',
      })
    }
    const outros = (motivos?.cancelamento.abertos ?? 0) + (motivos?.reembolso.abertos ?? 0)
    if (outros) {
      lista.push({
        id: 'cancelamentos',
        icon: 'fa-rotate-left',
        cor: '#6c5ce7',
        quantidade: outros,
        label: outros === 1 ? 'Cancelamento ou reembolso' : 'Cancelamentos e reembolsos',
        to: '/recuperacao?motivo=cancelamento',
      })
    }
    return lista
  }, [allRanked, metaReady, recuperacaoQuery.data])

  const roas = metaReady && summary.totals.spend > 0 && vendas ? vendas.atual.receita / summary.totals.spend : null
  const roasAntes = previousTotals && previousTotals.spend > 0 && vendas ? vendas.anterior.receita / previousTotals.spend : null

  return (
    <div className="space-y-6 sm:space-y-8 ini">
      <PageHero>
        <p className="section-label">
          {getGreeting()}, {getDisplayName(user)}
        </p>
        <Typewriter as="h2" className="section-title mt-1" text="Seu painel" />

        <div className="ini-controles">
          {isMeta && (
            <SeletorPeriodo period={period} intervalo={customRange} onPeriod={setPeriod} onIntervalo={setCustomRange} />
          )}
          <SeletorConta contas={accounts} contaId={resolvedAccountId} onConta={handleAccountChange} />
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

      {/* 1. O essencial do período, em cinco widgets. */}
      <section
        className="ini-resumo"
        aria-label="Resumo do período"
        data-tour="Resumo"
        data-tour-text="Os números do período. Toque para ver mais."
      >
        <ResumoTile
          label="Receita"
          icon="fa-sack-dollar"
          cor="#2ea44f"
          value={vendas ? formatCurrency(vendas.atual.receita) : '—'}
          sub={vendas ? `${formatNumber(vendas.atual.quantidade)} ${vendas.atual.quantidade === 1 ? 'venda' : 'vendas'}` : undefined}
          delta={vendas ? variacao(vendas.atual.receita, vendas.anterior.receita) : null}
          className="ini-tile-g"
          grafico={receitaDiaria.length > 1 ? <ReceitaGrafico data={receitaDiaria} /> : undefined}
          to="/purchases"
          loading={purchasesQuery.isLoading}
          hint="Vendas aprovadas no período, pela data da venda. Abre Compras."
        />
        <ResumoTile
          label="Leads"
          icon="fa-user-plus"
          cor="#2a7fff"
          value={metaReady ? formatNumber(summary.totals.leads) : '—'}
          delta={metaReady ? variacao(summary.totals.leads, previousTotals?.leads ?? null) : null}
          grafico={metaReady ? <MiniBarras valores={dailySeries.map((d) => d.leads)} cor="#2a7fff" /> : undefined}
          to="/leads"
          loading={isMeta && isLoading}
          hint="Leads que os anúncios trouxeram no período. Abre Leads."
        />
        <ResumoTile
          label="Investimento"
          icon="fa-coins"
          cor="#ff9500"
          value={metaReady ? formatCurrency(summary.totals.spend) : '—'}
          delta={metaReady ? variacao(summary.totals.spend, previousTotals?.spend ?? null) : null}
          higherIsBetter={null}
          grafico={metaReady ? <MiniBarras valores={dailySeries.map((d) => d.spend)} cor="#ff9500" /> : undefined}
          loading={isMeta && isLoading}
          hint="Quanto foi gasto em anúncios no período."
        />
        <ResumoTile
          label="Custo por lead"
          icon="fa-tag"
          cor="#ff375f"
          value={metaReady && summary.totals.leads > 0 ? formatCurrency(summary.totals.cpl) : '—'}
          delta={metaReady && summary.totals.leads > 0 && previousTotals?.leads ? variacao(summary.totals.cpl, previousTotals.cpl) : null}
          higherIsBetter={false}
          grafico={metaReady ? <MiniBarras valores={dailySeries.map((d) => d.cpl ?? 0)} cor="#ff375f" /> : undefined}
          loading={isMeta && isLoading}
          hint="Quanto custou cada lead no período. Menor é melhor."
        />
        <ResumoTile
          label="Retorno"
          icon="fa-arrow-trend-up"
          cor="#9b5de5"
          value={roas != null ? `${formatDecimal(roas)}x` : '—'}
          delta={roas != null ? variacao(roas, roasAntes) : null}
          grafico={roas != null && vendas ? <GastoVolta gasto={summary.totals.spend} volta={vendas.atual.receita} /> : undefined}
          loading={(isMeta && isLoading) || purchasesQuery.isLoading}
          hint="Receita do período dividida pelo investimento do período."
        />
      </section>

      {/* 2. O que precisa de você agora: um cartão só, dividido em partes iguais. */}
      <section className="wg-card pend" aria-labelledby="ini-pend-titulo" data-tour="Precisa de você" data-tour-text="O que está parado esperando você. Toque para resolver.">
        <div className="wg-head">
          <h3 id="ini-pend-titulo" className="wg-titulo">
            Precisa de você
          </h3>
          <Link to="/acoes" className="ini-link">
            Ver ações
          </Link>
        </div>
        {pendencias.length ? (
          <div className="pend-grade">
            {pendencias.map((item) => (
              <PendenciaItem key={item.id} item={item} />
            ))}
          </div>
        ) : recuperacaoQuery.isLoading || (isMeta && isLoading) ? (
          <div className="skeleton pend-skel" aria-busy="true" />
        ) : recuperacaoQuery.error || (isMeta && loadError) ? (
          <p className="pend-aviso">Não consegui conferir as pendências agora.</p>
        ) : (
          <p className="pend-aviso pend-ok">
            <i className="fa-solid fa-circle-check" aria-hidden /> Tudo em dia
          </p>
        )}
      </section>

      {isMeta && isLoading && !loadError && (
        <div className="surface-card p-5" aria-busy="true" aria-label="Carregando dados da conta">
          <div className="skeleton mb-4 h-3 w-32" />
          <div className="skeleton h-40 w-full" />
        </div>
      )}

      {metaReady && (
        <div className="wg">
          {/* 3. Um gráfico e as 5 melhores campanhas. */}
          <GraficoWidget data={dailySeries} />

          <section
            className="wg-card wg-2 wg-lista-card"
            aria-labelledby="ini-top-titulo"
            data-tour="Campanhas"
            data-tour-text="As campanhas com a melhor nota. Toque numa para ver os detalhes."
          >
            <div className="wg-head">
              <h3 id="ini-top-titulo" className="wg-titulo">
                Melhores {LEVEL_OPTIONS.find((option) => option.value === level)?.label.toLowerCase()}
              </h3>
              {allRanked.length > 0 && (
                <button type="button" className="ini-link" aria-expanded={showAllRows} onClick={() => (showAllRows ? fecharTabela() : abrirTabela('all'))}>
                  {showAllRows ? 'Fechar tabela' : 'Ver todas'}
                </button>
              )}
            </div>
            {topRows.length ? (
              <ul className="wg-lista">
                {topRows.map((item) => (
                  <li key={item.id}>
                    <button type="button" onClick={() => setSelectedId(item.id)} title={`${item.name} · ${item.analysis.primary.label}`}>
                      <span aria-hidden>{item.analysis.primary.emoji}</span>
                      <span className="wg-nome">
                        {item.name}
                        <i className="wg-barra" data-sensivel style={{ width: `${(item.leads / maxLeads) * 100}%` }} aria-hidden />
                      </span>
                      <b title={leadsHint(item) ?? undefined}>
                        {formatNumber(item.leads)} <small>{item.leads === 1 ? 'lead' : 'leads'}</small>
                      </b>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="wg-vazio">Nenhuma campanha no período.</p>
            )}
          </section>

          {/* 4. Tabela completa: só quando a pessoa pede. */}
          {showAllRows && (
            <section ref={rankingRef} aria-labelledby="ini-rank-titulo" className="surface-card overflow-hidden ini-rank wg-4">
              <div className="ini-sec-head p-4 pb-2">
                <div className="min-w-0">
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
                    {ranked.map((item, index) => (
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
                    {!ranked.length && (
                      <tr>
                        <td colSpan={9} className="cell-empty text-center text-zinc-600">
                          {allRanked.length ? 'Nenhum resultado para esse filtro.' : 'Nenhum dado para o período selecionado.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

            </section>
          )}

          {/* 5. Leituras mais longas: fechadas até a pessoa pedir. */}
          <Gaveta
            id="ini-reco"
            icon="fa-wand-magic-sparkles"
            cor="#9b5de5"
            title="Recomendações"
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
        </div>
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

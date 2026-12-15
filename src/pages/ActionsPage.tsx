import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { PageHero } from '@/components/flash/PageHero.tsx'
import { Typewriter } from '@/components/mascot/Typewriter.tsx'
import { useQuery, useQueries, useQueryClient } from '@tanstack/react-query'
import { fetchAdAccounts, fetchMetaInsights } from '@/services/dataService.ts'
import { computeSummary } from '@/lib/analysis.js'
import {
  accountHealth,
  buildActions,
  periodDays,
  totalMoneyAtStake,
  type ActionItem,
  type ActionPriority,
  type Health,
  type Totals,
} from '@/lib/actions.ts'
import { aggregateDailySeries } from '@/lib/dailySeries.ts'
import {
  currentStreak,
  loadDone,
  loadSteps,
  recordUrgentOpen,
  saveDone,
  saveSteps,
} from '@/lib/actionsProgress.ts'
import { pushRecentAccount, sortAccountsByRecent } from '@/lib/recentAccounts.ts'
import { formatCurrency, formatDecimal, formatNumber } from '@/lib/format.ts'
import { getDisplayName, getGreeting } from '@/lib/userDisplay.ts'
import { CampaignDetail } from '@/components/campaign/CampaignDrawer.tsx'
import { Gaveta } from '@/components/ui/Gaveta.tsx'
import { Popover, PopoverItem } from '@/components/ui/Popover.tsx'
import { SeletorConta, SeletorPeriodo } from '@/components/dashboard/PainelControles.tsx'
import { MiniBarras } from '@/components/dashboard/WidgetGraficos.tsx'
import { AcaoLinha } from '@/components/actions/AcaoLinha.tsx'
import { useAuthStore } from '@/store/authStore.ts'
import { useAccountThemeStore } from '@/store/accountThemeStore.ts'
import { useMascotStore } from '@/store/mascotStore.ts'
import {
  ActionsApiError,
  assignAction,
  fetchActionsState,
  recordActionDone,
  snoozeAction,
  type ActionsState,
  type RuleAlert,
} from '@/services/actionsService.ts'
import { AssigneePicker } from '@/components/actions/AssigneePicker.tsx'
import { AutomationPanel } from '@/components/actions/AutomationPanel.tsx'
import { MetaActionDialog, type MetaActionKind } from '@/components/actions/MetaActionDialog.tsx'
import { ResultsSection } from '@/components/actions/ResultsSection.tsx'
import { cheapestCampaign, costliestCampaign, ruleAlertSteps, type StepContext } from '@/lib/actionGuides.ts'
import { SnoozeMenu, formatSnoozeDate } from '@/components/actions/SnoozeMenu.tsx'
import { computeResults } from '@/lib/actionResults.ts'
import { saveSnoozed } from '@/lib/actionsProgress.ts'
import type { CampaignItem, EnrichedCampaignItem, InsightsData, Period } from '@/types'

/** Período de comparação de cada atalho. */
const ANTERIOR: Partial<Record<Period, Period>> = { today: 'yesterday', last7: 'prev7', last30: 'prev30', this_month: 'last_month' }

const ALL_ACCOUNTS = 'all'

/** As quatro listas da página. "Crescer" são as campanhas boas; "Esperar", as que ainda precisam de dados. */
type Aba = 'fazer' | 'crescer' | 'esperar' | 'feitas'

const ABAS: { id: Aba; label: string; vazio: string }[] = [
  { id: 'fazer', label: 'Fazer', vazio: 'Tudo em dia. Nada para resolver agora.' },
  { id: 'crescer', label: 'Crescer', vazio: 'Nenhuma campanha pronta para receber mais verba.' },
  { id: 'esperar', label: 'Esperar', vazio: 'Nenhuma campanha juntando dados.' },
  { id: 'feitas', label: 'Feitas', vazio: 'Nada marcado como feito hoje.' },
]

/** Frase curta da saúde da conta, sem mandar resolver o que não existe. */
function fraseDaSaude(health: Health, pendentes: number): string {
  if (health.label === 'Sem dados' || health.tone === 'good') return health.summary
  if (pendentes > 0) return pendentes === 1 ? 'Resolva a ação da lista para melhorar.' : `Resolva as ${pendentes} ações da lista para melhorar.`
  return health.tone === 'warn' ? 'Resultado mediano, mas nada exige ação agora.' : health.summary
}

const DONOS: { id: 'all' | 'mine' | 'none'; label: string }[] = [
  { id: 'all', label: 'De todos' },
  { id: 'mine', label: 'Só as minhas' },
  { id: 'none', label: 'Sem responsável' },
]

interface PlanItem extends ActionItem {
  /** Id da ação + conta: único mesmo no modo "todas as contas". */
  key: string
  accountId: string
  accountName: string
}

interface Bundle {
  id: string
  name: string
  enriched: EnrichedCampaignItem[]
  totals: Totals
  previousTotals: Totals | null
  actions: ActionItem[]
  health: Health
  summary: ReturnType<typeof computeSummary>
}

const RANK: Record<ActionPriority, number> = { urgent: 0, today: 1, later: 2, good: 3 }

function comparePlan(a: PlanItem, b: PlanItem): number {
  if (RANK[a.priority] !== RANK[b.priority]) return RANK[a.priority] - RANK[b.priority]
  const money = (b.moneyAtStake ?? 0) - (a.moneyAtStake ?? 0)
  if (money !== 0) return money
  return (b.campaign?.spend ?? 0) - (a.campaign?.spend ?? 0)
}

/** Transforma um alerta de regra automática numa ação da lista. */
function alertToAction(alert: RuleAlert, enriched: EnrichedCampaignItem[], ctx: StepContext): ActionItem {
  const campaign = alert.campaignId ? enriched.find((item) => item.id === alert.campaignId) : undefined
  return {
    id: `rule:${alert.id}`,
    priority: alert.ruleType === 'budget_used' ? 'today' : 'urgent',
    kind: 'alert',
    icon: 'fa-bell',
    title: alert.title,
    why: alert.detail,
    steps: ruleAlertSteps(alert.ruleType, campaign, ctx),
    links: campaign ? [{ label: 'Abrir na Meta', href: `https://adsmanager.facebook.com/adsmanager/manage/campaigns?${new URLSearchParams({ act: ctx.accountId?.replace(/^act_/, '') ?? '', selected_campaign_ids: campaign.id })}`, external: true }] : undefined,
    moneyAtStake: alert.money ?? undefined,
    reasoning: `Regra automática disparada: ${alert.detail}`,
    campaign,
  }
}


/** Feito e passos marcados de cada ação, por conta, guardados no navegador (zeram todo dia). */
function useActionProgress(accountIds: string[], onDoneChange?: (accountId: string, id: string, value: boolean) => void) {
  const idsKey = accountIds.join(',')
  const [done, setDone] = useState<Record<string, Set<string>>>({})
  const [steps, setSteps] = useState<Record<string, Record<string, number[]>>>({})
  const doneRef = useRef(done)
  doneRef.current = done
  const onChangeRef = useRef(onDoneChange)
  onChangeRef.current = onDoneChange

  useEffect(() => {
    const nextDone: Record<string, Set<string>> = {}
    const nextSteps: Record<string, Record<string, number[]>> = {}
    for (const id of accountIds) {
      nextDone[id] = loadDone(id)
      nextSteps[id] = loadSteps(id)
    }
    setDone(nextDone)
    setSteps(nextSteps)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey])

  const isDone = useCallback((item: { accountId: string; id: string }) => done[item.accountId]?.has(item.id) ?? false, [done])

  const setDoneFlag = useCallback((accountId: string, id: string, value?: boolean) => {
    const next = value ?? !(doneRef.current[accountId]?.has(id) ?? false)
    setDone((current) => {
      const set = new Set(current[accountId] ?? [])
      if (next) set.add(id)
      else set.delete(id)
      saveDone(accountId, set)
      return { ...current, [accountId]: set }
    })
    onChangeRef.current?.(accountId, id, next)
  }, [])

  const stepsDone = useCallback(
    (item: { accountId: string; id: string }) => new Set(steps[item.accountId]?.[item.id] ?? []),
    [steps],
  )

  const toggleStep = useCallback(
    (item: { accountId: string; id: string }, index: number, total: number) => {
      const before = new Set(steps[item.accountId]?.[item.id] ?? [])
      const completes = !before.has(index) && before.size + 1 === total
      setSteps((current) => {
        const account = { ...(current[item.accountId] ?? {}) }
        const list = new Set(account[item.id] ?? [])
        if (list.has(index)) list.delete(index)
        else list.add(index)
        account[item.id] = [...list]
        saveSteps(item.accountId, account)
        return { ...current, [item.accountId]: account }
      })
      // terminou o último passo: a ação conta como feita
      if (completes) setDoneFlag(item.accountId, item.id, true)
    },
    [steps, setDoneFlag],
  )

  return { isDone, setDoneFlag, stepsDone, toggleStep }
}

function HealthRing({ score, tone }: { score: number; tone: 'good' | 'warn' | 'bad' }) {
  const radius = 44
  const circumference = 2 * Math.PI * radius
  return (
    <div className={`health-ring health-${tone}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={radius} className="health-track" />
        <circle
          cx="50"
          cy="50"
          r={radius}
          className="health-value"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - score / 100)}
        />
      </svg>
      <span className="health-score">{score}</span>
    </div>
  )
}

export default function ActionsPage() {
  const user = useAuthStore((state) => state.user)
  const [accountId, setAccountId] = useState<string | null>(null)
  const [period, setPeriod] = useState<Period>('last7')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [abaEscolhida, setAba] = useState<Aba | null>(null)
  /** Ação aberta: null = a primeira da lista; '' = nenhuma. */
  const [abertaKey, setAberta] = useState<string | null>(null)
  const [streak, setStreak] = useState(0)

  const accountsQuery = useQuery({ queryKey: ['ad-accounts'], queryFn: fetchAdAccounts, retry: false })
  const accounts = useMemo(() => sortAccountsByRecent(accountsQuery.data?.accounts ?? []), [accountsQuery.data])
  const allMode = accountId === ALL_ACCOUNTS && accounts.length > 1
  const singleId = accountId && accountId !== ALL_ACCOUNTS ? accountId : null
  const resolvedAccountId = singleId ?? accountsQuery.data?.defaultAccountId ?? accounts[0]?.id ?? null
  const accountName = accounts.find((account) => account.id === resolvedAccountId)?.name

  const setActiveAccountTheme = useAccountThemeStore((state) => state.setAccountName)
  useEffect(() => {
    if (accountName && !allMode) setActiveAccountTheme(accountName)
  }, [accountName, allMode, setActiveAccountTheme])

  const previousPeriod = ANTERIOR[period] ?? 'prev7'
  const targetIds = useMemo(
    () => (allMode ? accounts.map((account) => String(account.id)) : resolvedAccountId ? [String(resolvedAccountId)] : []),
    [allMode, accounts, resolvedAccountId],
  )

  const insightQueries = useQueries({
    queries: targetIds.map((id) => ({
      queryKey: ['meta-insights', id, period, undefined, undefined],
      queryFn: () => fetchMetaInsights(period, id, {}),
      retry: false,
    })),
  })
  const previousQueries = useQueries({
    queries: targetIds.map((id) => ({
      queryKey: ['meta-insights', id, previousPeriod],
      queryFn: () => fetchMetaInsights(previousPeriod, id, {}),
      retry: false,
    })),
  })

  // tendência de 30 dias só faz sentido numa conta
  const trendQuery = useQuery({
    queryKey: ['meta-insights', resolvedAccountId, 'last30', undefined, undefined],
    queryFn: () => fetchMetaInsights('last30', resolvedAccountId, {}),
    enabled: Boolean(resolvedAccountId) && !allMode,
    retry: false,
  })

  // estado do servidor: adiadas, responsáveis, histórico, regras e alertas (precisa da migração do banco)
  const queryClient = useQueryClient()
  const stateQuery = useQuery({
    queryKey: ['actions-state', allMode ? 'all' : resolvedAccountId],
    queryFn: () => fetchActionsState(allMode ? null : resolvedAccountId),
    enabled: allMode || Boolean(resolvedAccountId),
    retry: false,
    refetchInterval: 5 * 60_000,
  })
  const actionsState: ActionsState | undefined = stateQuery.data
  const needsMigration = stateQuery.error instanceof ActionsApiError && stateQuery.error.code === 'MIGRATION_NEEDED'
  const refreshState = useCallback(() => void queryClient.invalidateQueries({ queryKey: ['actions-state'] }), [queryClient])

  // para comparar o antes e o depois, sempre com os últimos 7 dias da conta
  const last7Query = useQuery({
    queryKey: ['meta-insights', resolvedAccountId, 'last7', undefined, undefined],
    queryFn: () => fetchMetaInsights('last7', resolvedAccountId, {}),
    enabled: Boolean(resolvedAccountId) && !allMode,
    retry: false,
  })

  const [metaDialog, setMetaDialog] = useState<{ item: PlanItem; kind: MetaActionKind } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const days = periodDays(period)
  const insightStamp = insightQueries.map((query) => query.dataUpdatedAt).join(',')
  const previousStamp = previousQueries.map((query) => query.dataUpdatedAt).join(',')

  const bundles = useMemo<Bundle[]>(() => {
    const result: Bundle[] = []
    targetIds.forEach((id, index) => {
      const data = insightQueries[index]?.data as InsightsData | undefined
      if (!data) return
      const campaigns = (data.campaigns ?? []) as CampaignItem[]
      const summary = computeSummary(campaigns, { dailyByCampaign: data.dailyByCampaign })
      const enriched = (summary.enriched ?? []) as EnrichedCampaignItem[]
      const totals = summary.totals as Totals
      const previousData = previousQueries[index]?.data as InsightsData | undefined
      const previousItems = (previousData?.campaigns ?? []) as CampaignItem[]
      const previousTotals =
        previousData && previousItems.length
          ? (computeSummary(previousItems, { dailyByCampaign: previousData.dailyByCampaign }).totals as Totals)
          : null
      const actions = buildActions(enriched, {
        totals,
        previousTotals,
        ads: (data.ads ?? []) as CampaignItem[],
        periodDays: days,
        accountId: id,
      })
      result.push({
        id,
        name: accounts.find((account) => String(account.id) === id)?.name ?? id,
        enriched,
        totals,
        previousTotals,
        actions,
        health: accountHealth(enriched, actions),
        summary,
      })
    })
    return result
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetIds.join(','), insightStamp, previousStamp, days, allMode, accounts])

  const bundle = !allMode ? bundles[0] : undefined
  const data = !allMode ? (insightQueries[0]?.data as InsightsData | undefined) : undefined
  const enriched = bundle?.enriched ?? []
  const totals = bundle?.totals
  const health = bundle?.health

  const allItems = useMemo<PlanItem[]>(
    () =>
      bundles
        .flatMap((b) => {
          // alerta de regra só entra se a campanha ainda não tem uma ação urgente (evita cartão repetido)
          const urgentCampaigns = new Set(b.actions.filter((a) => a.priority === 'urgent').map((a) => a.campaign?.id))
          const fromRules = (actionsState?.alerts ?? [])
            .filter((alert) => alert.accountId === b.id && !(alert.campaignId && urgentCampaigns.has(alert.campaignId)))
            .map((alert) =>
              alertToAction(alert, b.enriched, {
                accountId: b.id,
                days,
                averageCpl: b.totals.cpl,
                cheapest: cheapestCampaign(b.enriched, alert.campaignId ?? undefined),
                costliest: costliestCampaign(b.enriched),
              }),
            )
          return [...b.actions, ...fromRules].map((action) => ({
            ...action,
            key: `${b.id}::${action.id}`,
            accountId: b.id,
            accountName: b.name,
          }))
        })
        .sort(comparePlan),
    [bundles, actionsState?.alerts, days],
  )

  const itemIndex = useMemo(() => new Map(allItems.map((item) => [item.key, item])), [allItems])

  // marcar/desmarcar "feito" também grava o histórico (foto dos números) no servidor
  const handleDoneChange = useCallback(
    (accountId: string, actionId: string, value: boolean) => {
      const item = itemIndex.get(`${accountId}::${actionId}`)
      void recordActionDone({
        accountId,
        actionId,
        done: value,
        campaignId: item?.campaign?.id ?? null,
        title: item?.title,
        kind: item?.kind,
        snapshot: item?.campaign
          ? {
              spend: item.campaign.spend,
              leads: item.campaign.leads,
              cpl: item.campaign.cpl,
              ctr: item.campaign.ctr,
              periodDays: days,
              moneyAtStake: item.moneyAtStake,
            }
          : undefined,
      })
        .then(refreshState)
        .catch(() => undefined)
    },
    [itemIndex, days, refreshState],
  )

  const { isDone, setDoneFlag, stepsDone, toggleStep } = useActionProgress(targetIds, handleDoneChange)

  // adiadas e responsáveis (vêm do servidor)
  const snoozeMap = useMemo(
    () => new Map((actionsState?.snoozes ?? []).map((snooze) => [`${snooze.accountId}::${snooze.actionId}`, snooze.until])),
    [actionsState?.snoozes],
  )
  const assignMap = useMemo(
    () => new Map((actionsState?.assignments ?? []).map((a) => [`${a.accountId}::${a.actionId}`, a])),
    [actionsState?.assignments],
  )
  const items = useMemo(() => allItems.filter((item) => !snoozeMap.has(item.key)), [allItems, snoozeMap])
  const snoozedItems = useMemo(() => allItems.filter((item) => snoozeMap.has(item.key)), [allItems, snoozeMap])

  // o TaTuzinho lê isto pra não contar ação adiada como pendente
  useEffect(() => {
    if (!actionsState) return
    for (const id of targetIds) {
      saveSnoozed(id, actionsState.snoozes.filter((snooze) => snooze.accountId === id))
    }
  }, [actionsState, targetIds])

  const [ownerFilter, setOwnerFilter] = useState<'all' | 'mine' | 'none'>('all')
  const myEmail = String(user?.email ?? '').toLowerCase()

  const abas = useMemo(() => {
    const listas: Record<Aba, PlanItem[]> = { fazer: [], crescer: [], esperar: [], feitas: [] }
    for (const item of items) {
      const owner = assignMap.get(item.key)
      if (ownerFilter === 'mine' && owner?.userEmail?.toLowerCase() !== myEmail) continue
      if (ownerFilter === 'none' && owner) continue
      if (isDone(item)) listas.feitas.push(item)
      else if (item.priority === 'good') listas.crescer.push(item)
      else if (item.priority === 'later') listas.esperar.push(item)
      else listas.fazer.push(item)
    }
    return listas
  }, [items, isDone, assignMap, ownerFilter, myEmail])
  const aba = abaEscolhida ?? 'fazer'
  const lista = abas[aba]
  // a primeira pendente já vem aberta: é por ela que se começa
  const aberta = abertaKey === null ? (aba === 'fazer' ? lista[0]?.key : undefined) : abertaKey

  // progresso do dia
  const actionable = items.filter((item) => item.priority === 'urgent' || item.priority === 'today')
  const actionableDone = actionable.filter((item) => isDone(item)).length
  const abertas = actionable.length - actionableDone
  const progresso = actionable.length ? (actionableDone / actionable.length) * 100 : 100
  const urgentOpen = items.filter((item) => item.priority === 'urgent' && !isDone(item)).length
  const moneyOpen = totalMoneyAtStake(items.filter((item) => item.priority !== 'good' && !isDone(item)))

  const ready = bundles.length > 0 && bundles.length === targetIds.length
  const viewKey = `${targetIds.join(',')}|${period}`

  // registra as urgentes abertas hoje (alimenta a sequência) e relê a sequência
  useEffect(() => {
    if (!ready) return
    let min = Infinity
    for (const b of bundles) {
      const open = items.filter((item) => item.accountId === b.id && item.priority === 'urgent' && !isDone(item)).length
      recordUrgentOpen(b.id, open)
      min = Math.min(min, currentStreak(b.id))
    }
    setStreak(Number.isFinite(min) ? min : 0)
  }, [ready, bundles, items, isDone])

  // zerou as urgentes nesta sessão: o TaTuzinho comemora
  const prevUrgent = useRef<number | null>(null)
  useEffect(() => {
    prevUrgent.current = null
  }, [viewKey])
  useEffect(() => {
    if (!ready) return
    if (prevUrgent.current != null && prevUrgent.current > 0 && urgentOpen === 0) {
      const mascot = useMascotStore.getState()
      mascot.celebrate()
      mascot.say('Zerou as urgentes! Dia ganho. Que tal olhar o que fazer hoje?', { pose: 'cheer', afterPose: 'idle' })
    }
    prevUrgent.current = urgentOpen
  }, [ready, urgentOpen])

  // tendência do custo por lead (30 dias) e previsão de verba
  const cplSeries = useMemo(
    () =>
      aggregateDailySeries(trendQuery.data?.dailyByCampaign)
        .map((point) => point.cpl)
        .filter((value): value is number => value != null),
    [trendQuery.data],
  )
  const cplTrend = useMemo(() => {
    if (cplSeries.length < 10) return null
    const avg = (list: number[]) => list.reduce((sum, value) => sum + value, 0) / list.length
    const recent = avg(cplSeries.slice(-7))
    const before = avg(cplSeries.slice(-14, -7).length ? cplSeries.slice(-14, -7) : cplSeries.slice(0, -7))
    return before > 0 ? ((recent - before) / before) * 100 : null
  }, [cplSeries])

  const selected = selectedId ? enriched.find((item) => item.id === selectedId) ?? null : null

  const isLoading = accountsQuery.isLoading || insightQueries.some((query) => query.isLoading)
  const loadError = (accountsQuery.error ?? insightQueries.find((query) => query.error)?.error) as Error | null
  async function guarded(task: () => Promise<unknown>) {
    setNotice(null)
    try {
      await task()
      refreshState()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Não foi possível concluir.')
    }
  }

  const results = useMemo(
    () => computeResults(actionsState?.history ?? [], (last7Query.data?.campaigns ?? []) as CampaignItem[]),
    [actionsState?.history, last7Query.data],
  )

  /** Ações na Meta: só onde há campanha ativa de verdade (anúncio solto e alerta da conta ficam de fora). */
  function metaKindsFor(item: PlanItem): { kind: MetaActionKind; label: string; icon: string }[] {
    if (!item.campaign || item.campaign.status !== 'Ativa' || item.kind === 'creative' || item.kind === 'wait') return []
    if (item.kind === 'scale') return [{ kind: 'plus20', label: 'Aumentar 20%', icon: 'fa-arrow-up-right-dots' }]
    return [
      { kind: 'pause', label: 'Pausar na Meta', icon: 'fa-circle-pause' },
      { kind: 'half', label: 'Reduzir 50%', icon: 'fa-scale-unbalanced-flip' },
    ]
  }

  function renderTools(item: PlanItem): ReactNode {
    const metaButtons = metaKindsFor(item)
    return (
      <>
        {actionsState && (
          <SnoozeMenu
            onSnooze={(until) => void guarded(() => snoozeAction(item.accountId, item.id, until.toISOString()))}
          />
        )}
        {metaButtons.map((button) => (
          <button key={button.kind} type="button" className={`ca-btn ${button.kind === 'plus20' ? '' : 'ca-btn-meta'}`} onClick={() => setMetaDialog({ item, kind: button.kind })}>
            <i className={`fa-solid ${button.icon}`} aria-hidden /> {button.label}
          </button>
        ))}
      </>
    )
  }

  function renderAssignee(item: PlanItem): ReactNode {
    if (!actionsState) return null
    const owner = assignMap.get(item.key)
    return (
      <AssigneePicker
        users={actionsState.users}
        assignee={owner ? { userId: owner.userId, userName: owner.userName } : null}
        onAssign={(userId) => void guarded(() => assignAction(item.accountId, item.id, userId))}
      />
    )
  }

  function concluir(item: PlanItem) {
    setDoneFlag(item.accountId, item.id)
    if (item.key === aberta) setAberta(null) // a próxima da lista abre no lugar
  }

  function trocarConta(id: string) {
    setAccountId(id)
    setAba(null)
    setAberta(null)
    if (id !== ALL_ACCOUNTS) pushRecentAccount(id)
  }

  const contas = accounts.length > 1 ? [{ id: ALL_ACCOUNTS, name: 'Todas as contas' }, ...accounts] : accounts
  const ativas = enriched.filter((item) => item.status === 'Ativa')

  return (
    <div className="space-y-6">
      <PageHero>
        <p className="section-label">
          {getGreeting()}, {getDisplayName(user)}
        </p>
        <Typewriter as="h2" className="section-title mt-1" text="Central de Ações" />
        <div className="ini-controles">
          <SeletorPeriodo
            period={period}
            onPeriod={(novo) => {
              setPeriod(novo)
              setAberta(null)
            }}
          />
          <SeletorConta soMeta contas={contas} contaId={allMode ? ALL_ACCOUNTS : resolvedAccountId} onConta={trocarConta} />
        </div>
      </PageHero>

      {needsMigration && (
        <section className="surface-card migration-note" role="status">
          <i className="fa-solid fa-database" />
          <div>
            <b>Faltam os recursos novos do banco.</b> Para usar adiar, responsável, histórico e regras, rode o bloco
            "Central de Ações v2" de <code>db/schema.sql</code> no SQL Editor do Supabase. O resto da tela já funciona.
          </div>
        </section>
      )}

      {notice && (
        <section className="surface-card migration-note" role="alert">
          <i className="fa-solid fa-triangle-exclamation" />
          <div>{notice}</div>
          <button type="button" className="chip-btn" onClick={() => setNotice(null)}>
            Fechar
          </button>
        </section>
      )}

      {loadError && (
        <section className="wg-card ini-aviso" role="alert">
          {loadError.message === 'SESSION_EXPIRED'
            ? 'Sua sessão expirou. Faça login novamente.'
            : loadError.message || 'Não foi possível carregar os dados da Meta.'}
        </section>
      )}

      {isLoading && !loadError && (
        <div className="ca-grade" aria-busy="true" aria-label="Analisando a conta">
          <div className="skeleton ca-skel" />
          <div className="skeleton ca-skel" />
        </div>
      )}

      {ready && !loadError && (
        <>
          <div className="ca-grade">
            <div className="ca-col">
            {/* 1. O que fazer: o motivo da página existir, por isso vem primeiro. */}
            <section className="wg-card ca-plano" aria-labelledby="ca-titulo">
              <div className="wg-head">
                <div>
                  <h3 id="ca-titulo" className="wg-titulo">
                    O que fazer
                  </h3>
                  {moneyOpen > 0 && (
                    <p className="ca-jogo" data-sensivel>
                      ~{formatCurrency(moneyOpen).replace(/,\d\d$/, '')} por semana em jogo
                    </p>
                  )}
                </div>
                {actionsState && (
                  <Popover
                    rotulo="Filtrar por responsável"
                    largura={220}
                    className={`pc-cal ${ownerFilter !== 'all' ? 'pc-cal-on' : ''}`}
                    botao={<i className="fa-solid fa-user" aria-hidden />}
                  >
                    {(fechar) =>
                      DONOS.map((dono) => (
                        <PopoverItem
                          key={dono.id}
                          ativo={ownerFilter === dono.id}
                          onClick={() => {
                            setOwnerFilter(dono.id)
                            setAberta(null)
                            fechar()
                          }}
                        >
                          {dono.label}
                        </PopoverItem>
                      ))
                    }
                  </Popover>
                )}
              </div>

              <div className="pc-seg ca-abas" role="group" aria-label="Lista" style={{ '--i': ABAS.findIndex((item) => item.id === aba) } as CSSProperties}>
                <span className="pc-seg-thumb" aria-hidden />
                {ABAS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={item.id === aba}
                    onClick={() => {
                      setAba(item.id)
                      setAberta(null)
                    }}
                  >
                    {item.label}
                    {abas[item.id].length > 0 && <span className="ca-conta">{abas[item.id].length}</span>}
                  </button>
                ))}
              </div>

              {lista.length ? (
                <ul className="ca-lista">
                  {lista.map((item) => (
                    <AcaoLinha
                      key={item.key}
                      action={item}
                      feita={isDone(item)}
                      aberta={item.key === aberta}
                      passosFeitos={stepsDone(item)}
                      conta={allMode ? item.accountName : undefined}
                      onAbrir={() => setAberta(item.key === aberta ? '' : item.key)}
                      onFeita={() => concluir(item)}
                      onPasso={(index) => toggleStep(item, index, item.steps.length)}
                      onDetalhes={item.campaign && !allMode ? () => setSelectedId(item.campaign!.id) : undefined}
                      ferramentas={renderTools(item)}
                      responsavel={renderAssignee(item)}
                    />
                  ))}
                </ul>
              ) : (
                <div className="ca-vazio">
                  <i className={`fa-solid ${aba === 'fazer' ? 'fa-circle-check' : 'fa-inbox'}`} data-ok={aba === 'fazer'} aria-hidden />
                  <p>{ownerFilter === 'all' ? ABAS.find((item) => item.id === aba)?.vazio : 'Nenhuma ação com esse filtro.'}</p>
                  {aba === 'fazer' && abas.crescer.length > 0 && (
                    <button type="button" className="ca-btn" onClick={() => setAba('crescer')}>
                      {abas.crescer.length === 1 ? 'Ver 1 campanha para crescer' : `Ver ${abas.crescer.length} campanhas para crescer`}
                    </button>
                  )}
                </div>
              )}

              {snoozedItems.length > 0 && (
                <details className="ca-adiadas">
                  <summary>Adiadas ({snoozedItems.length})</summary>
                  <ul>
                    {snoozedItems.map((item) => (
                      <li key={item.key}>
                        <span>{item.title}</span>
                        <small>volta {formatSnoozeDate(snoozeMap.get(item.key) ?? '')}</small>
                        <button type="button" className="ca-btn" onClick={() => void guarded(() => snoozeAction(item.accountId, item.id, null))}>
                          Voltar agora
                        </button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>

            {/* 3. O que não é do dia a dia fica guardado. */}
              {!allMode && results.length > 0 && (
                <Gaveta id="ca-resultados" icon="fa-flag-checkered" cor="#30b457" title="O que mudou depois de agir">
                  <ResultsSection results={results} />
                </Gaveta>
              )}
              {!allMode && ativas.length > 0 && (
                <Gaveta id="ca-campanhas" icon="fa-bullhorn" cor="#2a7fff" title={`Campanhas ativas (${ativas.length})`}>
                  <ul className="wg-lista">
                    {ativas.map((item) => (
                      <li key={item.id}>
                        <button type="button" onClick={() => setSelectedId(item.id)}>
                          <span className="wg-nome" title={item.name}>
                            {item.name}
                            <small className="ca-conta-sub">{item.analysis.primary.label}</small>
                          </span>
                          <b data-sensivel>
                            {formatCurrency(item.spend)}{' '}
                            <small>
                              · {formatNumber(item.leads)} {item.leads === 1 ? 'lead' : 'leads'}
                            </small>
                          </b>
                        </button>
                      </li>
                    ))}
                  </ul>
                </Gaveta>
              )}
              {actionsState && (
                <Gaveta id="ca-regras" icon="fa-robot" cor="#af52de" title="Regras e avisos automáticos">
                  <AutomationPanel state={actionsState} onChanged={refreshState} />
                </Gaveta>
              )}
            </div>

            {/* 2. Apoio: como está a conta e como vai o dia. */}
            <aside className="ca-lado">
              {!allMode && health && (
                <section className="wg-card ca-saude" aria-label="Saúde da conta">
                  <HealthRing score={health.score} tone={health.tone} />
                  <div>
                    <p className="ini-tile-label">Saúde da conta</p>
                    <p className={`ca-saude-nome health-text-${health.tone}`}>{health.label}</p>
                    <p className="ini-tile-sub">{fraseDaSaude(health, abertas)}</p>
                  </div>
                </section>
              )}

              {allMode && (
                <section className="wg-card" aria-labelledby="ca-contas">
                  <h3 id="ca-contas" className="wg-titulo">
                    Contas
                  </h3>
                  <ul className="wg-lista">
                    {bundles.map((b) => {
                      const urgentes = items.filter((item) => item.accountId === b.id && item.priority === 'urgent' && !isDone(item)).length
                      return (
                        <li key={b.id}>
                          <button type="button" onClick={() => trocarConta(b.id)}>
                            <span className="wg-nome">
                              {b.name}
                              <small className="ca-conta-sub">{urgentes ? `${urgentes} ${urgentes === 1 ? 'urgente' : 'urgentes'}` : 'sem urgência'}</small>
                            </span>
                            <b className={`health-text-${b.health.tone}`}>{b.health.label === 'Sem dados' ? '—' : b.health.score}</b>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )}

              <section className="wg-card ca-dia" aria-label="Seu dia">
                <div className="ca-dia-topo">
                  <p className="ini-tile-label">Seu dia</p>
                  {streak > 0 && (
                    <span className="ca-fogo" title="Dias seguidos sem deixar urgência parada">
                      <i className="fa-solid fa-fire" aria-hidden /> {streak} {streak === 1 ? 'dia' : 'dias'}
                    </span>
                  )}
                </div>
                <p className="ca-dia-num">
                  {actionable.length ? (
                    <>
                      {actionableDone} <small>de {actionable.length} resolvidas</small>
                    </>
                  ) : (
                    'Tudo em dia'
                  )}
                </p>
                <div className="ca-barra" role="progressbar" aria-label="Progresso do dia" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progresso)}>
                  <i style={{ width: `${progresso}%` }} />
                </div>
              </section>

              {!allMode && totals && totals.leads > 0 && (
                <section className="wg-card ca-cpl" aria-label="Custo por lead">
                  <p className="ini-tile-label">Custo por lead</p>
                  <p className="ca-dia-num" data-sensivel>
                    {formatCurrency(totals.cpl)}
                  </p>
                  {cplTrend != null && Math.abs(cplTrend) >= 3 && (
                    <p className={`ini-delta ${cplTrend > 0 ? 'ini-delta-bad' : 'ini-delta-good'}`}>
                      <i className={`fa-solid ${cplTrend > 0 ? 'fa-arrow-up' : 'fa-arrow-down'}`} aria-hidden />
                      {formatDecimal(Math.abs(cplTrend), 0)}% {cplTrend > 0 ? 'mais caro' : 'mais barato'} na última semana
                    </p>
                  )}
                  <MiniBarras valores={cplSeries} cor="#ff2d55" />
                  <p className="ini-tile-sub">Por dia, nos últimos 30 dias</p>
                </section>
              )}
            </aside>
          </div>
        </>
      )}

      {metaDialog && (
        <MetaActionDialog
          kind={metaDialog.kind}
          campaign={{ id: metaDialog.item.campaign!.id, name: metaDialog.item.campaign!.name }}
          accountName={metaDialog.item.accountName}
          onClose={() => setMetaDialog(null)}
          onApplied={() => {
            // a alteração foi feita: conta como ação feita e os números são relidos
            setDoneFlag(metaDialog.item.accountId, metaDialog.item.id, true)
            void queryClient.invalidateQueries({ queryKey: ['meta-insights'] })
          }}
          onUndone={() => {
            setDoneFlag(metaDialog.item.accountId, metaDialog.item.id, false)
            void queryClient.invalidateQueries({ queryKey: ['meta-insights'] })
          }}
        />
      )}

      {selected && data && bundle && (
        <CampaignDetail
          item={selected}
          level="campaigns"
          data={data}
          averages={bundle.summary.averages}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  )
}

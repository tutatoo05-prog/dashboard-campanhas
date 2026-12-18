import { useMemo } from 'react'
import { resolveDailySeries } from '@/lib/trends.js'
import { evidenceGap, stepsFor } from '@/lib/actions.ts'
import { StepContent } from '@/components/actions/StepContent.tsx'
import { TipoCampanha } from '@/components/actions/TipoCampanha.tsx'
import { formatCurrency, formatDecimal, formatNumber } from '@/lib/format.ts'
import { leadsHint } from '@/lib/leadsHint.ts'
import { Janela, Secao } from '@/components/ui/Janela.tsx'
import { TrendCharts } from '@/components/charts/TrendCharts.tsx'
import type { DailyPoint } from '@/lib/dailySeries.ts'
import type { CampaignItem, EnrichedCampaignItem, InsightsData, Level } from '@/types'

interface Averages {
  ctr: number
  cpc: number
  cpl: number
  frequency: number
}

interface CampaignModalProps {
  item: EnrichedCampaignItem
  averages: Averages
  series: DailyPoint[]
  children: CampaignItem[]
  childrenLabel: string
  onClose: () => void
}

const VERDICT_TEXT: Record<string, string> = {
  scale: 'Esta campanha merece mais verba.',
  pause: 'Esta campanha está queimando dinheiro.',
  fix: 'Esta campanha tem um ponto fraco claro.',
  wait: 'Ainda é cedo para decidir.',
  monitor: 'Está na média: é só acompanhar.',
}

/** Cor do selo conforme o tom da análise. */
const TOM_DO_SELO: Record<string, string> = { success: 'aluno', warning: 'quente', danger: 'reembolso' }

function Compare({ value, avg, lowerIsBetter }: { value: number; avg: number; lowerIsBetter?: boolean }) {
  if (!avg || !value) return <span className="lm-vs">sem comparação</span>
  const diff = ((value - avg) / avg) * 100
  if (Math.abs(diff) < 3) return <span className="lm-vs">igual à média da conta</span>
  const better = lowerIsBetter ? diff < 0 : diff > 0
  return (
    <span className={`lm-vs ${better ? 'lm-bom' : 'lm-ruim'}`}>
      <i className={`fa-solid ${diff > 0 ? 'fa-arrow-up' : 'fa-arrow-down'}`} />
      {formatDecimal(Math.abs(diff), 0)}% {diff > 0 ? 'acima' : 'abaixo'} da média
    </span>
  )
}

function Stat({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div className="lm-numero">
      <span>{label}</span>
      <b>{value}</b>
      {children}
    </div>
  )
}

function FunnelStep({ label, value, rate, width }: { label: string; value: number; rate?: string; width: number }) {
  return (
    <div className="funnel-step">
      <div className="funnel-bar" style={{ width: `${Math.max(width, 4)}%` }} />
      <div className="funnel-text">
        <span>{label}</span>
        <strong>{formatNumber(value)}</strong>
        {rate && <em>{rate}</em>}
      </div>
    </div>
  )
}

export function CampaignModal({ item, averages, series, children, childrenLabel, onClose }: CampaignModalProps) {
  const analysis = item.analysis
  const steps = useMemo(() => stepsFor(item), [item])
  const gap = analysis.verdict === 'wait' ? evidenceGap(item) : null

  const rows = useMemo(() => {
    const withLeads = children.filter((c) => c.leads > 0 && c.cpl > 0)
    const best = withLeads.length > 1 ? Math.min(...withLeads.map((c) => c.cpl)) : null
    const worst = withLeads.length > 1 ? Math.max(...withLeads.map((c) => c.cpl)) : null
    return [...children]
      .sort((a, b) => b.spend - a.spend)
      .map((c) => ({
        ...c,
        flag: best != null && c.cpl === best ? 'best' : worst != null && c.cpl === worst && worst !== best ? 'worst' : '',
      }))
  }, [children])

  const clickRate = item.impressions > 0 ? (item.clicks / item.impressions) * 100 : 0
  const leadRate = item.clicks > 0 ? (item.leads / item.clicks) * 100 : 0
  const trend = analysis.trend as { available: boolean; summary?: string | null }

  return (
    <Janela
      titulo={item.name}
      largura="larga"
      onClose={onClose}
      sub={
        <>
          <span className={`lm-selo ${TOM_DO_SELO[analysis.primary.tone] ?? ''}`}>{analysis.primary.label}</span>
          {item.status === 'Ativa' || item.status === 'Concluída' ? item.status : 'Pausada'} · Nota {analysis.score} de 100
        </>
      }
    >
      <section className="lm-grupo lm-veredito">
        <b>{VERDICT_TEXT[analysis.verdict] ?? VERDICT_TEXT.monitor}</b>
        {analysis.notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
        {gap && <p>{gap}</p>}
        {trend.available && trend.summary && <p>{trend.summary}</p>}
        {item.tipo && <TipoCampanha item={item} />}
      </section>

      <Secao titulo="Números do período">
        <div className="lm-numeros">
          <Stat label="Investimento" value={formatCurrency(item.spend)} />
          <Stat label="Leads" value={formatNumber(item.leads)}>
            {leadsHint(item) && <span className="lm-vs">{leadsHint(item)}</span>}
          </Stat>
          <Stat label="Custo por lead" value={item.leads > 0 ? formatCurrency(item.cpl) : '—'}>
            <Compare value={item.cpl} avg={averages.cpl} lowerIsBetter />
          </Stat>
          <Stat label="CTR" value={`${formatDecimal(item.ctr)}%`}>
            <Compare value={item.ctr} avg={averages.ctr} />
          </Stat>
          <Stat label="CPC" value={formatCurrency(item.cpc)}>
            <Compare value={item.cpc} avg={averages.cpc} lowerIsBetter />
          </Stat>
          <Stat label="Frequência" value={formatDecimal(item.frequency, 1)}>
            <span className="lm-vs">
              {item.frequency >= 3 ? 'alta: público saturado' : item.frequency >= 2 ? 'moderada' : 'saudável'}
            </span>
          </Stat>
        </div>
      </Secao>

      <Secao titulo="Do anúncio ao lead">
        <div className="funnel">
          <FunnelStep label="Pessoas alcançadas" value={item.reach} width={100} />
          <FunnelStep label="Impressões" value={item.impressions} width={88} />
          <FunnelStep label="Cliques" value={item.clicks} rate={`${formatDecimal(clickRate)}% das impressões`} width={55} />
          <FunnelStep label="Leads" value={item.leads} rate={`${formatDecimal(leadRate)}% dos cliques`} width={30} />
        </div>
      </Secao>

      <Secao titulo="O que fazer agora">
        <ol className="lm-grupo lm-passos">
          {steps.map((step) => (
            <li key={step.text}>
              <StepContent step={step} />
            </li>
          ))}
        </ol>
      </Secao>

      {series.length >= 2 && (
        <Secao titulo="Dia a dia">
          <TrendCharts data={series} stacked />
        </Secao>
      )}

      {rows.length > 0 && (
        <Secao titulo={`${childrenLabel} (${rows.length})`}>
          <div className="lm-grupo lm-tabela">
            <table className="data-table data-table-brief">
              <thead>
                <tr className="border-b border-zinc-800/60 text-zinc-500">
                  <th className="font-medium">Nome</th>
                  <th className="num font-medium">Gasto</th>
                  <th className="num font-medium">Leads</th>
                  <th className="num font-medium">CPL</th>
                  <th className="num font-medium">CTR</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-zinc-900/80 last:border-0">
                    <td className="cell-name text-zinc-200" title={row.name} data-label="Nome">
                      {row.flag === 'best' && <span title="Menor custo por lead">🟢 </span>}
                      {row.flag === 'worst' && <span title="Maior custo por lead">🔴 </span>}
                      {row.name}
                    </td>
                    <td className="cell-key num text-zinc-300" data-label="Gasto">{formatCurrency(row.spend)}</td>
                    <td className="cell-brief num text-zinc-300" data-label="Leads">{formatNumber(row.leads)}</td>
                    <td className="cell-brief num text-zinc-300" data-label="CPL">{row.leads > 0 ? formatCurrency(row.cpl) : '—'}</td>
                    <td className="cell-more num text-zinc-300" data-label="CTR">{formatDecimal(row.ctr)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Secao>
      )}
    </Janela>
  )
}

interface CampaignDetailProps {
  item: EnrichedCampaignItem
  level: Level
  data: InsightsData
  averages: Averages
  onClose: () => void
}

/** Monta os dados da janela (série diária e itens filhos) a partir da resposta da Meta. */
export function CampaignDetail({ item, level, data, averages, onClose }: CampaignDetailProps) {
  const series = useMemo<DailyPoint[]>(() => {
    const raw = resolveDailySeries(item, data.dailyByCampaign) as Array<Record<string, unknown>> | null
    return (raw ?? []).map((point) => {
      const spend = Number(point.spend) || 0
      const leads = Number(point.leads) || 0
      return {
        date: String(point.date),
        spend,
        leads,
        cpl: leads > 0 ? Math.round((spend / leads) * 100) / 100 : null,
      }
    })
  }, [item, data.dailyByCampaign])

  const { children, label } = useMemo(() => {
    if (level === 'campaigns') {
      return { children: data.adSets.filter((c) => c.campaignId === item.id), label: 'Conjuntos de anúncios' }
    }
    if (level === 'adSets') {
      return { children: data.ads.filter((c) => c.adsetId === item.id), label: 'Anúncios' }
    }
    return { children: [] as CampaignItem[], label: '' }
  }, [level, data, item.id])

  return (
    <CampaignModal
      item={item}
      averages={averages}
      series={series}
      children={children}
      childrenLabel={label}
      onClose={onClose}
    />
  )
}

import { useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { formatCurrency, formatNumber } from '@/lib/format.ts'
import { formatDateBr } from '@/lib/period.ts'
import type { DailyPoint } from '@/lib/dailySeries.ts'

type Metrica = 'leads' | 'spend' | 'cpl'

const METRICAS: { id: Metrica; label: string; cor: string; formatar: (valor: number) => string }[] = [
  { id: 'leads', label: 'Leads', cor: '#2a7fff', formatar: formatNumber },
  { id: 'spend', label: 'Gasto', cor: '#ff9500', formatar: formatCurrency },
  { id: 'cpl', label: 'Custo por lead', cor: '#9b5de5', formatar: formatCurrency },
]

const TOOLTIP_STYLE = {
  background: 'var(--card)',
  border: '1px solid var(--line)',
  borderRadius: 10,
  color: 'var(--ink)',
  fontSize: 12,
}

/** Um gráfico só, trocando a medida pelos botões, em vez de três gráficos lado a lado. */
export function GraficoWidget({ data }: { data: DailyPoint[] }) {
  const [metrica, setMetrica] = useState<Metrica>('leads')
  const atual = METRICAS.find((item) => item.id === metrica) ?? METRICAS[0]

  return (
    <section className="wg-card wg-2" aria-label="Dia a dia" data-tour="Dia a dia" data-tour-text="Como o período andou. Troque a medida nos botões.">
      <div className="wg-head">
        <h3 className="wg-titulo">Dia a dia</h3>
        <div className="seg" role="group" aria-label="Medida do gráfico">
          {METRICAS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === metrica}
              className={`seg-btn ${item.id === metrica ? 'seg-btn-active' : ''}`}
              onClick={() => setMetrica(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      {data.length < 2 ? (
        <p className="wg-vazio">Escolha um período com mais de um dia.</p>
      ) : (
        <div className="wg-grafico">
          <ResponsiveContainer>
            <AreaChart data={data} margin={{ top: 8, right: 14, left: 14, bottom: 0 }}>
              <defs>
                <linearGradient id={`wg-${atual.id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={atual.cor} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={atual.cor} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={(dia: string) => formatDateBr(dia).slice(0, 5)}
                tick={{ fill: 'var(--muted)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                minTickGap={24}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                labelFormatter={(dia) => formatDateBr(String(dia))}
                formatter={(valor) => [valor == null ? '—' : atual.formatar(Number(valor)), atual.label]}
              />
              <Area type="monotone" dataKey={atual.id} stroke={atual.cor} strokeWidth={2.5} fill={`url(#wg-${atual.id})`} connectNulls />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}

import type { CSSProperties } from 'react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { formatCurrency } from '@/lib/format.ts'
import { formatDateBr } from '@/lib/period.ts'

/** Barrinhas por dia, só para dar a forma do período (o número grande já diz o total). */
export function MiniBarras({ valores, cor }: { valores: number[]; cor: string }) {
  if (valores.length < 2) return null
  const max = Math.max(...valores, 0) || 1
  return (
    <span className="mini-barras" style={{ '--cor': cor } as CSSProperties} data-sensivel aria-hidden>
      {valores.map((valor, i) => (
        <i key={i} style={{ height: `${Math.max(6, (valor / max) * 100)}%`, opacity: valor > 0 ? 1 : 0.25 }} />
      ))}
    </span>
  )
}

/** Duas barras para bater o olho: quanto foi gasto e quanto voltou. */
export function GastoVolta({ gasto, volta }: { gasto: number; volta: number }) {
  const max = Math.max(gasto, volta, 1)
  return (
    <span className="gasto-volta" data-sensivel aria-hidden>
      <span>
        <small>Gasto</small>
        <i style={{ width: `${(gasto / max) * 100}%`, background: '#ff9500' }} />
      </span>
      <span>
        <small>Voltou</small>
        <i style={{ width: `${(volta / max) * 100}%`, background: '#30b457' }} />
      </span>
    </span>
  )
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** Receita dentro do widget grande: dia a dia ou, com porMes, um ponto por mês (date = dia 1º). */
export function ReceitaGrafico({ data, porMes = false }: { data: { date: string; receita: number }[]; porMes?: boolean }) {
  const mes = (dia: string) => `${MESES[Number(dia.slice(5, 7)) - 1]}/${dia.slice(2, 4)}`
  return (
    <div className="rec-grafico">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="rec-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#30b457" stopOpacity={0.45} />
              <stop offset="100%" stopColor="#30b457" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="date"
            tickFormatter={(dia: string) => (porMes ? mes(dia) : formatDateBr(dia).slice(0, 5))}
            tick={{ fill: 'var(--muted)', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            minTickGap={28}
            padding={{ left: 18, right: 18 }}
          />
          <Tooltip
            contentStyle={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 10, color: 'var(--ink)', fontSize: 12 }}
            labelFormatter={(dia) => (porMes ? mes(String(dia)) : formatDateBr(String(dia)))}
            formatter={(valor) => [formatCurrency(Number(valor)), 'Receita']}
          />
          <Area type="monotone" dataKey="receita" stroke="#30b457" strokeWidth={2.5} fill="url(#rec-fill)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

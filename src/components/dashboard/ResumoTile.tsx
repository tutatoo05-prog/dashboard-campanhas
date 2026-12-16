import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AppIcon } from '@/components/layout/AppIcon.tsx'
import { Delta } from '@/components/ui/Delta.tsx'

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
  onClick?: () => void
  /** Quando o cartão é um filtro: ligado ou não. */
  ativo?: boolean
  loading?: boolean
  hint: string
}

/** Cartão grande do resumo: rótulo, número, variação e, quando dá, para onde ir ver mais. */
export function ResumoTile({ label, icon, cor, value, sub, delta, higherIsBetter, grafico, className = '', to, onClick, ativo, loading, hint }: TileProps) {
  const body = (
    <>
      <span className="ini-tile-head">
        <AppIcon name={icon} cor={cor} size="sm" />
        <span className="ini-tile-label">{label}</span>
        {to && <i className="fa-solid fa-chevron-right ini-tile-go" aria-hidden />}
      </span>
      {loading ? <span className="skeleton ini-tile-skel" /> : <span className="ini-tile-value">{value}</span>}
      <span className="ini-tile-foot">
        {!loading && <Delta value={delta} higherIsBetter={higherIsBetter} />}
        {sub && <span className="ini-tile-sub">{sub}</span>}
      </span>
      {!loading && grafico}
    </>
  )
  const estilo = { '--ico': cor } as CSSProperties
  if (onClick) {
    return (
      <button type="button" className={`ini-tile ini-tile-btn ${className}`} style={estilo} title={hint} aria-pressed={ativo} onClick={onClick}>
        {body}
      </button>
    )
  }
  return to ? (
    <Link to={to} className={`ini-tile ${className}`} style={estilo} title={hint} aria-label={`${label}: ${value}. ${hint}`}>
      {body}
    </Link>
  ) : (
    <div className={`ini-tile ${className}`} style={estilo} title={hint}>
      {body}
    </div>
  )
}

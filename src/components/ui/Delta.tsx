import { formatDecimal } from '@/lib/format.ts'

/** Variação contra o período anterior, com a cor dizendo se foi bom ou ruim. */
export function Delta({ value, higherIsBetter = true }: { value: number | null; higherIsBetter?: boolean | null }) {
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

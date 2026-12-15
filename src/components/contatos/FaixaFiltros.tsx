import type { CSSProperties } from 'react'
import { AppIcon } from '@/components/layout/AppIcon.tsx'
import { formatNumber } from '@/lib/format.ts'

export interface ItemFaixa<T extends string> {
  id: T
  label: string
  valor: number
  sub?: string
  /** O apoio é dinheiro: some no modo privado. */
  sensivel?: boolean
  icon: string
  cor: string
}

/** Os números do topo já são os filtros: tocar mostra só aquelas pessoas, tocar de novo desfaz. */
export function FaixaFiltros<T extends string>({ itens, ativo, onAtivo, rotulo }: { itens: ItemFaixa<T>[]; ativo: T | ''; onAtivo: (id: T | '') => void; rotulo: string }) {
  return (
    <section className="wg-card ct-faixa" role="group" aria-label={rotulo}>
      {itens.map((item) => (
        <button key={item.id} type="button" className="ct-faixa-item" aria-pressed={ativo === item.id} onClick={() => onAtivo(ativo === item.id ? '' : item.id)} style={{ '--ico': item.cor } as CSSProperties}>
          <AppIcon name={item.icon} cor={item.cor} size="lg" />
          <span className="ct-faixa-txt">
            <b>{formatNumber(item.valor)}</b>
            <span>{item.label}</span>
            {item.sub && <small data-sensivel={item.sensivel || undefined}>{item.sub}</small>}
          </span>
        </button>
      ))}
    </section>
  )
}

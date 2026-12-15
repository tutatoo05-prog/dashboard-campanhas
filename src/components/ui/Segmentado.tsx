import type { CSSProperties, ReactNode } from 'react'

/** Seletor deslizante (como no iOS): opções da mesma largura e a ativa numa pílula que corre até ela. */
export function Segmentado<T extends string>({ opcoes, valor, onChange, rotulo, className = '' }: { opcoes: { id: T; label: ReactNode }[]; valor: T; onChange: (valor: T) => void; rotulo: string; className?: string }) {
  return (
    <div className={`pc-seg pc-seg-n ${className}`} role="group" aria-label={rotulo} style={{ '--i': opcoes.findIndex((item) => item.id === valor), '--n': opcoes.length } as CSSProperties}>
      <span className="pc-seg-thumb" aria-hidden />
      {opcoes.map((item) => (
        <button key={item.id} type="button" aria-pressed={item.id === valor} onClick={() => onChange(item.id)}>
          {item.label}
        </button>
      ))}
    </div>
  )
}

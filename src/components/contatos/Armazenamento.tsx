import { useState, type CSSProperties } from 'react'
import type { GrupoProjetos } from '@/lib/contatos.ts'
import { formatNumber } from '@/lib/format.ts'

const CORES = ['#ff9500', '#2a7fff', '#30b457', '#af52de', '#5ac8fa', '#ff2d55']

interface ArmazenamentoProps {
  grupos: GrupoProjetos[]
  /** Pessoas que só existem nos eventos da Hotmart, sem cadastro em projeto nenhum. */
  soHotmart: number
  projeto: string
  onProjeto: (chave: string) => void
}

/** Pessoas por projeto, como o "Armazenamento" do iPhone: uma barra só e uma linha por tipo, que abre os projetos. */
export function Armazenamento({ grupos, soHotmart, projeto, onProjeto }: ArmazenamentoProps) {
  const [aberto, setAberto] = useState('')
  const partes = grupos.map((grupo, i) => ({ ...grupo, cor: CORES[i % CORES.length] }))
  const alternar = (chave: string) => onProjeto(chave === projeto ? '' : chave)
  if (!partes.length && !soHotmart) return <p className="wg-vazio">Ninguém neste período.</p>

  return (
    <>
      <div className="ct-barra" aria-hidden>
        {partes.map((parte) => (
          <i key={parte.tipo} style={{ flexGrow: parte.total, background: parte.cor }} />
        ))}
        {soHotmart > 0 && <i style={{ flexGrow: soHotmart, background: 'var(--muted)' }} />}
      </div>
      <ul className="ct-tipos">
        {partes.map((parte) => {
          const unico = parte.projetos.length === 1 ? parte.projetos[0] : null
          const expandido = !unico && aberto === parte.tipo
          const marcado = parte.projetos.some((item) => item.chave === projeto)
          return (
            <li key={parte.tipo} style={{ '--cor': parte.cor } as CSSProperties}>
              <button
                type="button"
                className="ct-tipo"
                aria-expanded={unico ? undefined : expandido}
                aria-pressed={marcado}
                onClick={() => (unico ? alternar(unico.chave) : setAberto(expandido ? '' : parte.tipo))}
              >
                <span className="ct-ponto" aria-hidden />
                <span className="ct-tipo-nome">{parte.tipo}</span>
                <b>{formatNumber(parte.total)}</b>
                <i className={`fa-solid ${unico ? (marcado ? 'fa-check' : '') : 'fa-chevron-down'} ini-lista-go ${expandido ? 'ini-girado' : ''}`} aria-hidden />
              </button>
              {expandido && (
                <ul className="ct-projetos">
                  {parte.projetos.map((item) => (
                    <li key={item.chave}>
                      <button type="button" className="ct-tipo" aria-pressed={item.chave === projeto} onClick={() => alternar(item.chave)}>
                        <span className="ct-tipo-nome">{item.nome}</span>
                        <b>{formatNumber(item.total)}</b>
                        <i className={`fa-solid ${item.chave === projeto ? 'fa-check' : ''} ini-lista-go`} aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
        {soHotmart > 0 && (
          <li style={{ '--cor': 'var(--muted)' } as CSSProperties}>
            <span className="ct-tipo">
              <span className="ct-ponto" aria-hidden />
              <span className="ct-tipo-nome">Direto na Hotmart, sem cadastro</span>
              <b>{formatNumber(soHotmart)}</b>
              <i className="ini-lista-go" aria-hidden />
            </span>
          </li>
        )}
      </ul>
    </>
  )
}

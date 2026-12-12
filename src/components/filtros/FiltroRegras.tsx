import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { formatNumber } from '@/lib/format.ts'
import type { RegistroAgrupado } from '@/lib/mergeRegistros.ts'
import {
  CAMPO_POR_ID,
  CAMPOS,
  descreverRegra,
  ehExclusao,
  OPERADORES,
  opcoesDe,
  regraCompleta,
  type Campo,
  type Regra,
} from '@/lib/filtros.ts'

const MAX_OPCOES = 300

interface Props {
  /** Pessoas de onde saem as opções (com a contagem de cada valor). */
  pessoas: RegistroAgrupado[]
  regras: Regra[]
  onChange: (regras: Regra[]) => void
  /** "coluna" para a barra lateral do Modo avançado; "linha" para cima de uma lista. */
  layout?: 'coluna' | 'linha'
}

/**
 * Filtro por regras: cada etiqueta é uma regra ("Campanha é Black Friday", "Origem não é Orgânico").
 * Laranja = deixa só quem tem; vermelho riscado = tira quem tem. Clicar na etiqueta edita, o X apaga.
 */
export function FiltroRegras({ pessoas, regras, onChange, layout = 'coluna' }: Props) {
  const [editando, setEditando] = useState<{ indice: number; ancora: HTMLElement } | null>(null)

  function salvar(regra: Regra) {
    if (!editando) return
    const nova = [...regras]
    if (editando.indice < 0) nova.push(regra)
    else nova[editando.indice] = regra
    onChange(nova.filter(regraCompleta))
    setEditando(null)
  }

  return (
    <div className={`fr fr-${layout}`}>
      {regras.map((regra, indice) => {
        const { campo, op, valor } = descreverRegra(regra)
        return (
          <span key={`${regra.campo}-${indice}`} className={`fr-chip ${ehExclusao(regra) ? 'fr-chip-fora' : ''}`}>
            <button
              type="button"
              className="fr-chip-texto"
              title="Editar este filtro"
              onClick={(event) => setEditando({ indice, ancora: event.currentTarget })}
            >
              <small>
                {campo} <b>{op}</b>
              </small>
              {valor && <span>{valor}</span>}
            </button>
            <button type="button" className="fr-chip-x" aria-label={`Tirar o filtro ${campo}`} onClick={() => onChange(regras.filter((_, i) => i !== indice))}>
              <i className="fa-solid fa-xmark" />
            </button>
          </span>
        )
      })}
      <button type="button" className="fr-add" onClick={(event) => setEditando({ indice: -1, ancora: event.currentTarget })}>
        <i className="fa-solid fa-plus" /> Adicionar filtro
      </button>
      {regras.length > 1 && (
        <button type="button" className="fr-limpar" onClick={() => onChange([])}>
          Limpar filtros
        </button>
      )}
      {editando && (
        <EditorRegra
          pessoas={pessoas}
          inicial={editando.indice >= 0 ? regras[editando.indice] : null}
          ancora={editando.ancora}
          onSalvar={salvar}
          onFechar={() => setEditando(null)}
        />
      )}
    </div>
  )
}

function regraVazia(campo: Campo): Regra {
  return { campo: campo.id, op: OPERADORES[campo.tipo][0].id, valores: [] }
}

function EditorRegra({
  pessoas,
  inicial,
  ancora,
  onSalvar,
  onFechar,
}: {
  pessoas: RegistroAgrupado[]
  inicial: Regra | null
  ancora: HTMLElement
  onSalvar: (regra: Regra) => void
  onFechar: () => void
}) {
  const [regra, setRegra] = useState<Regra | null>(inicial)
  const [busca, setBusca] = useState('')
  const caixa = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ top: 0, left: 0 })
  const campo = regra ? CAMPO_POR_ID.get(regra.campo) : undefined

  // Abre colado no botão, sem passar da tela.
  useLayoutEffect(() => {
    const r = ancora.getBoundingClientRect()
    const largura = Math.min(340, window.innerWidth - 16)
    const altura = caixa.current?.offsetHeight ?? 420
    const left = Math.max(8, Math.min(r.left, window.innerWidth - largura - 8))
    const abaixo = r.bottom + 6
    const top = abaixo + altura > window.innerHeight - 8 ? Math.max(8, r.top - altura - 6) : abaixo
    setPos({ top, left })
  }, [ancora, regra?.campo])

  useEffect(() => {
    const fora = (event: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(event.target as Node) && !ancora.contains(event.target as Node)) onFechar()
    }
    const tecla = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onFechar()
      }
    }
    document.addEventListener('mousedown', fora)
    window.addEventListener('keydown', tecla, true)
    return () => {
      document.removeEventListener('mousedown', fora)
      window.removeEventListener('keydown', tecla, true)
    }
  }, [ancora, onFechar])

  const opcoes = useMemo(() => (campo?.tipo === 'lista' ? opcoesDe(pessoas, campo.id) : []), [pessoas, campo])
  const termo = busca.trim().toLowerCase()
  const visiveis = useMemo(() => (termo ? opcoes.filter((o) => o.valor.toLowerCase().includes(termo)) : opcoes).slice(0, MAX_OPCOES), [opcoes, termo])
  const camposVisiveis = termo ? CAMPOS.filter((c) => c.rotulo.toLowerCase().includes(termo)) : CAMPOS

  function marcar(valor: string) {
    setRegra((atual) => {
      if (!atual) return atual
      const tem = atual.valores.includes(valor)
      return { ...atual, valores: tem ? atual.valores.filter((v) => v !== valor) : [...atual.valores, valor] }
    })
  }

  return createPortal(
    <div ref={caixa} className="fr-pop" style={{ top: pos.top, left: pos.left }} role="dialog" aria-label="Filtro">
      {!campo ? (
        <>
          <p className="fr-pop-titulo">Filtrar por</p>
          <input autoFocus className="fr-pop-busca" placeholder="Procurar campo..." value={busca} onChange={(event) => setBusca(event.target.value)} />
          <div className="fr-pop-lista">
            {(['Origem', 'Compra', 'Pessoa'] as const).map((grupo) => {
              const doGrupo = camposVisiveis.filter((c) => c.grupo === grupo)
              if (!doGrupo.length) return null
              return (
                <div key={grupo}>
                  <p className="fr-pop-grupo">{grupo}</p>
                  {doGrupo.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="fr-pop-campo"
                      onClick={() => {
                        setRegra(regraVazia(c))
                        setBusca('')
                      }}
                    >
                      {c.rotulo}
                      <i className="fa-solid fa-chevron-right" />
                    </button>
                  ))}
                </div>
              )
            })}
          </div>
        </>
      ) : (
        regra && (
          <>
            <div className="fr-pop-cabeca">
              {!inicial && (
                <button type="button" className="fr-pop-voltar" aria-label="Escolher outro campo" onClick={() => setRegra(null)}>
                  <i className="fa-solid fa-arrow-left" />
                </button>
              )}
              <p className="fr-pop-titulo">{campo.rotulo}</p>
            </div>

            <div className="fr-ops" role="radiogroup" aria-label="Como filtrar">
              {OPERADORES[campo.tipo].map((op) => (
                <button
                  key={op.id}
                  type="button"
                  role="radio"
                  aria-checked={regra.op === op.id}
                  className={`fr-op ${regra.op === op.id ? 'fr-op-ativo' : ''} ${op.id === 'fora' || op.id === 'nao_contem' ? 'fr-op-fora' : ''}`}
                  onClick={() => setRegra({ ...regra, op: op.id })}
                >
                  {op.rotulo}
                </button>
              ))}
            </div>

            {campo.tipo === 'lista' && (
              <>
                <input className="fr-pop-busca" placeholder="Procurar valor..." value={busca} onChange={(event) => setBusca(event.target.value)} />
                <div className="fr-pop-acoes-lista">
                  <span>{regra.valores.length ? `${regra.valores.length} marcado${regra.valores.length > 1 ? 's' : ''}` : 'Marque um ou mais'}</span>
                  <span>
                    <button type="button" onClick={() => setRegra({ ...regra, valores: [...new Set([...regra.valores, ...visiveis.map((o) => o.valor)])] })}>
                      Marcar {termo ? 'os achados' : 'todos'}
                    </button>
                    {regra.valores.length > 0 && (
                      <button type="button" onClick={() => setRegra({ ...regra, valores: [] })}>
                        Desmarcar
                      </button>
                    )}
                  </span>
                </div>
                <div className="fr-pop-lista">
                  {visiveis.map((opcao) => (
                    <label key={opcao.valor} className="fr-pop-opcao">
                      <input type="checkbox" checked={regra.valores.includes(opcao.valor)} onChange={() => marcar(opcao.valor)} />
                      <span className="fr-pop-opcao-nome" title={opcao.valor}>
                        {opcao.valor}
                      </span>
                      <span className="fr-pop-opcao-total">{formatNumber(opcao.total)}</span>
                    </label>
                  ))}
                  {!visiveis.length && <p className="fr-pop-vazio">Nada com esse nome.</p>}
                </div>
              </>
            )}

            {campo.tipo === 'texto' && (
              <label className="fr-pop-campo-texto">
                <input
                  autoFocus
                  className="fr-pop-busca"
                  placeholder="Digite o texto (vírgula separa vários)"
                  value={regra.valores.join(', ')}
                  onChange={(event) => setRegra({ ...regra, valores: event.target.value.split(',').map((v) => v.trimStart()) })}
                  onKeyDown={(event) => event.key === 'Enter' && regraCompleta(regra) && onSalvar(regra)}
                />
                <small>Não diferencia maiúsculas nem acentos.</small>
              </label>
            )}

            {campo.tipo === 'numero' && (
              <label className="fr-pop-campo-texto">
                <input
                  autoFocus
                  type="number"
                  min={0}
                  className="fr-pop-busca"
                  placeholder={campo.dinheiro ? 'Valor em R$' : 'Quantidade'}
                  value={regra.valores[0] ?? ''}
                  onChange={(event) => setRegra({ ...regra, valores: [event.target.value] })}
                  onKeyDown={(event) => event.key === 'Enter' && regraCompleta(regra) && onSalvar(regra)}
                />
              </label>
            )}

            <div className="fr-pop-rodape">
              <button type="button" className="fr-pop-cancelar" onClick={onFechar}>
                Cancelar
              </button>
              <button type="button" className="fr-pop-aplicar" disabled={!regraCompleta(regra)} onClick={() => onSalvar(regra)}>
                Aplicar
              </button>
            </div>
          </>
        )
      )}
    </div>,
    document.body,
  )
}

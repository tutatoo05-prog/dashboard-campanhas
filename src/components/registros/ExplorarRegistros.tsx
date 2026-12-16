import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatCurrency, formatNumber } from '@/lib/format.ts'
import { exportCsv } from '@/lib/csv.ts'
import { campanhaDe, STATUS_ROTULO, type RegistroAgrupado } from '@/lib/mergeRegistros.ts'
import {
  agrupar,
  DIMENSOES,
  METRICAS,
  PERIODOS,
  recortar,
  rotuloDoBalde,
  serie,
  somarTodos,
  variacao,
  valorDa,
  type Dimensao,
  type Granularidade,
  type Grupo,
  type Metrica,
  type Periodo,
} from '@/lib/explorador.ts'
import type { Regra } from '@/lib/filtros.ts'
import { FiltroRegras } from '@/components/filtros/FiltroRegras.tsx'
import { usePrivacyStore } from '@/store/privacyStore.ts'

/** Cores das linhas marcadas (a faixa da tabela usa a mesma). */
const CORES = ['#3b82f6', '#84cc16', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#ef4444', '#6366f1', '#eab308', '#06b6d4']
const MAX_MARCADOS = CORES.length
const PAGINA = 300

const TOOLTIP_STYLE = {
  background: 'var(--card)',
  border: '2px solid var(--line)',
  borderRadius: 10,
  boxShadow: '3px 3px 0 var(--shade)',
  color: 'var(--ink)',
  fontSize: 12,
}

function formatar(metrica: Metrica, valor: number): string {
  if (metrica === 'receita') return formatCurrency(valor)
  if (metrica === 'conversao') return `${(valor * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
  return formatNumber(valor)
}

function formatarEixo(metrica: Metrica, valor: number): string {
  if (metrica === 'conversao') return `${Math.round(valor * 100)}%`
  if (metrica === 'receita' && valor >= 1000) return `R$ ${(valor / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
  return formatNumber(valor)
}

function dataCurta(valor: string): string {
  const data = new Date(valor)
  if (!valor || Number.isNaN(data.getTime())) return '—'
  return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'America/Sao_Paulo' })
}

const RESUMO: Metrica[] = ['pessoas', 'compraram', 'conversao', 'receita']

/** Cada número conta pela data em que aconteceu (dica ao passar o mouse no cartão). */
const DICA_RESUMO: Partial<Record<Metrica, string>> = {
  pessoas: 'Cadastros novos no período (pela data em que a pessoa entrou).',
  compraram: 'Pessoas com compra aprovada no período (pela data da venda), mesmo que tenham se cadastrado antes.',
  conversao: 'Compras do período ÷ cadastros do período. Pode passar de 100% se muita gente antiga comprar.',
  receita: 'Soma das vendas aprovadas no período (pela data da venda).',
}

const semAnimacao = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Número que corre até o valor novo (400 ms), como os cartões do YouTube. */
function NumeroAnimado({ valor, formato }: { valor: number; formato: (v: number) => string }) {
  const [mostrado, setMostrado] = useState(valor)
  const anterior = useRef(valor)
  useEffect(() => {
    const de = anterior.current
    anterior.current = valor
    if (de === valor || semAnimacao()) {
      setMostrado(valor)
      return undefined
    }
    const inicio = performance.now()
    let quadro = 0
    const passo = (agora: number) => {
      const t = Math.min(1, (agora - inicio) / 400)
      const suave = 1 - Math.pow(1 - t, 3)
      setMostrado(de + (valor - de) * suave)
      if (t < 1) quadro = requestAnimationFrame(passo)
    }
    quadro = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(quadro)
  }, [valor])
  return <>{formato(mostrado)}</>
}

type Ordem = { coluna: Metrica | 'rotulo' | 'entrada'; desc: boolean }

/** Como a tela abre (ex.: clicou numa campanha da página: já abre filtrado nela, pessoa por pessoa). */
export interface InicioExplorar {
  dim?: Dimensao
  metrica?: Metrica
  periodo?: Periodo
  regras?: Regra[]
}

interface Props {
  pessoas: RegistroAgrupado[]
  onClose: () => void
  onOpenRecord: (pessoa: RegistroAgrupado) => void
  inicio?: InicioExplorar
  /** Exportar pessoas (com escolha de colunas): o mesmo CSV da lista da página. */
  onExportarPessoas: (pessoas: RegistroAgrupado[], nome: string) => void
}

/**
 * "Modo avançado" dos Registros, no espírito do YouTube Analytics: tela cheia, controles à esquerda,
 * gráfico das linhas marcadas em cima e a tabela inteira embaixo, com ordenação por coluna.
 */
export function ExplorarRegistros({ pessoas, onClose, onOpenRecord, inicio, onExportarPessoas }: Props) {
  const [periodo, setPeriodo] = useState<Periodo>(inicio?.periodo ?? '28')
  const [dim, setDim] = useState<Dimensao>(inicio?.dim ?? 'campanha')
  const [metricaGrafico, setMetricaGrafico] = useState<Metrica>(inicio?.metrica ?? 'pessoas')
  const [gran, setGran] = useState<Granularidade>('dia')
  const [mostrarGrafico, setMostrarGrafico] = useState(true)
  const [regras, setRegras] = useState<Regra[]>(inicio?.regras ?? [])
  const [busca, setBusca] = useState('')
  const [ordem, setOrdem] = useState<Ordem>({ coluna: inicio?.metrica ?? 'pessoas', desc: true })
  /** null = automático (as primeiras linhas da ordem atual). */
  const [marcadosManual, setMarcadosManual] = useState<string[] | null>(null)
  const [visiveis, setVisiveis] = useState(PAGINA)
  const [saindo, setSaindo] = useState(false)

  // Fecha com a tela descendo (170 ms); sem animação se o sistema pedir menos movimento.
  const fechar = useCallback(() => {
    if (semAnimacao()) return onClose()
    setSaindo(true)
    window.setTimeout(onClose, 170)
  }, [onClose])

  // Esc fecha; a página de trás não rola enquanto a tela cheia está aberta.
  useEffect(() => {
    const aoTeclar = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('.dialog-backdrop, .fr-pop')) fechar()
    }
    window.addEventListener('keydown', aoTeclar)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', aoTeclar)
      document.body.style.overflow = overflow
    }
  }, [fechar])

  // Período mais longo pede pontos maiores, senão o gráfico vira um borrão.
  useEffect(() => {
    setGran(periodo === '365' || periodo === 'tudo' ? 'semana' : 'dia')
  }, [periodo])

  // Lista de pessoas começa pelas mais recentes; nos grupos, por quem tem mais pessoas (a coluna precisa existir na tabela).
  useEffect(() => {
    setOrdem((atual) => {
      if (dim === 'pessoa') return atual.coluna === 'entrada' || atual.coluna === 'rotulo' || atual.coluna === 'receita' ? atual : { coluna: 'entrada', desc: true }
      return atual.coluna === 'entrada' ? { coluna: 'pessoas', desc: true } : atual
    })
  }, [dim])

  // Mudou o que está sendo olhado: volta para a seleção automática e para o topo da lista.
  useEffect(() => {
    setMarcadosManual(null)
    setVisiveis(PAGINA)
  }, [dim, periodo, regras, busca])

  const recorte = useMemo(() => recortar(pessoas, { periodo, regras, busca }), [pessoas, periodo, regras, busca])
  const { grupos, total } = useMemo(() => agrupar(recorte, dim), [recorte, dim])
  const totalAnterior = useMemo(() => (recorte.anteriores && recorte.janelaAnterior ? somarTodos(recorte.anteriores, recorte.janelaAnterior) : null), [recorte])

  const ordenados = useMemo(() => {
    const lista = [...grupos]
    const sinal = ordem.desc ? -1 : 1
    lista.sort((a, b) => {
      if (ordem.coluna === 'rotulo') return sinal * a.rotulo.localeCompare(b.rotulo, 'pt-BR')
      if (ordem.coluna === 'entrada') return sinal * (a.pessoa?.primeiraEm ?? '').localeCompare(b.pessoa?.primeiraEm ?? '')
      return sinal * (valorDa(ordem.coluna, a) - valorDa(ordem.coluna, b)) || a.rotulo.localeCompare(b.rotulo, 'pt-BR')
    })
    return lista
  }, [grupos, ordem])

  const porPessoa = dim === 'pessoa'
  const marcados = useMemo(() => {
    if (porPessoa) return []
    const existentes = new Set(grupos.map((g) => g.chave))
    if (marcadosManual) return marcadosManual.filter((chave) => existentes.has(chave))
    return ordenados.slice(0, 5).map((g) => g.chave)
  }, [porPessoa, grupos, ordenados, marcadosManual])
  const corDe = (chave: string) => {
    const i = marcados.indexOf(chave)
    return i >= 0 ? CORES[i % CORES.length] : undefined
  }

  const pontos = useMemo(() => serie(recorte, dim, marcados, metricaGrafico, gran), [recorte, dim, marcados, metricaGrafico, gran])

  function alternar(chave: string) {
    setMarcadosManual((atual) => {
      const base = atual ?? marcados
      if (base.includes(chave)) return base.filter((c) => c !== chave)
      if (base.length >= MAX_MARCADOS) return base
      return [...base, chave]
    })
  }

  function ordenarPor(coluna: Ordem['coluna']) {
    setOrdem((atual) => (atual.coluna === coluna ? { coluna, desc: !atual.desc } : { coluna, desc: coluna !== 'rotulo' }))
  }

  /** Clicar num grupo: entra nele (vira filtro) e mostra as pessoas de dentro. */
  function entrarNoGrupo(grupo: Grupo) {
    if (grupo.pessoa) {
      onOpenRecord(grupo.pessoa)
      return
    }
    setRegras((atual) => [...atual.filter((r) => !(r.campo === dim && r.op === 'em')), { campo: dim, op: 'em', valores: [grupo.chave] }])
    setDim('pessoa')
  }

  /** Tirar uma linha: vira (ou engorda) uma regra "não é" do mesmo campo. */
  function tirarGrupo(grupo: Grupo) {
    if (grupo.pessoa) {
      const contato = grupo.pessoa.email || grupo.pessoa.telefone
      if (!contato) return
      setRegras((atual) => [...atual, { campo: grupo.pessoa?.email ? 'email' : 'telefone', op: 'nao_contem', valores: [contato] }])
      return
    }
    setRegras((atual) => {
      const i = atual.findIndex((r) => r.campo === dim && r.op === 'fora')
      if (i < 0) return [...atual, { campo: dim, op: 'fora', valores: [grupo.chave] }]
      return atual.map((r, j) => (j === i ? { ...r, valores: [...new Set([...r.valores, grupo.chave])] } : r))
    })
  }

  function baixarCsv() {
    // Pessoa por pessoa: mesmo CSV da lista (com escolha de colunas). Agrupado: a tabela de números como está.
    if (porPessoa) return onExportarPessoas(ordenados.flatMap((g) => (g.pessoa ? [g.pessoa] : [])), 'registros-pessoas.csv')
    const cabecalho = [DIMENSOES.find((d) => d.id === dim)?.rotulo ?? 'Grupo', ...(porPessoa ? ['E-mail', 'Telefone', 'Origem', 'Campanha', 'Situação', 'Entrou em'] : []), ...METRICAS.map((m) => m.rotulo)]
    const linhas = ordenados.map((g) => [
      g.rotulo,
      ...(g.pessoa ? [g.pessoa.email, g.pessoa.telefone, g.pessoa.canal, g.pessoa.campanha, STATUS_ROTULO[g.pessoa.status], dataCurta(g.pessoa.primeiraEm)] : []),
      ...METRICAS.map((m) => (m.id === 'conversao' ? (valorDa(m.id, g) * 100).toFixed(1) : m.id === 'receita' ? g.receita.toFixed(2) : valorDa(m.id, g))),
    ])
    exportCsv(`registros-por-${dim}.csv`, cabecalho, linhas)
  }

  // Muda a chave quando o que está na tabela muda: as linhas entram de novo, em cascata.
  const animacaoLinhas = `${dim}|${periodo}|${JSON.stringify(regras)}|${busca}|${ordem.coluna}|${ordem.desc}`

  const rotuloDim = DIMENSOES.find((d) => d.id === dim)?.rotulo ?? ''
  const rotuloMetrica = METRICAS.find((m) => m.id === metricaGrafico)?.rotulo ?? ''
  const periodoTexto = `${dataCurta(new Date(recorte.inicio).toISOString())} – ${dataCurta(new Date(recorte.fim).toISOString())}`
  const colunasMetrica = porPessoa ? METRICAS.filter((m) => m.id === 'receita') : METRICAS

  const seta = (coluna: Ordem['coluna']) =>
    ordem.coluna === coluna ? <i className={`fa-solid ${ordem.desc ? 'fa-arrow-down' : 'fa-arrow-up'} xp-seta`} aria-hidden /> : null

  return createPortal(
    <div className={`xp ${saindo ? 'xp-saindo' : ''}`} role="dialog" aria-modal="true" aria-label="Modo avançado dos registros">
      <header className="xp-topo">
        <div className="xp-topo-titulo">
          <strong>Modo avançado</strong>
          <span className="xp-topo-sep" aria-hidden />
          <span className="xp-topo-dim">
            <span>Registros</span>
            <b>
              {formatNumber(total.pessoas)} {total.pessoas === 1 ? 'pessoa' : 'pessoas'} · {PERIODOS.find((p) => p.id === periodo)?.rotulo.toLowerCase()}
            </b>
          </span>
        </div>
        <button type="button" className="xp-fechar" onClick={fechar} title="Fechar (Esc)" aria-label="Fechar">
          <i className="fa-solid fa-xmark" />
        </button>
      </header>

      <div className="xp-corpo">
        <aside className="xp-lado">
          <p className="xp-lado-titulo">Controles</p>
          <label className="xp-campo">
            <span>{periodoTexto}</span>
            <select value={periodo} onChange={(event) => setPeriodo(event.target.value as Periodo)}>
              {PERIODOS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.rotulo}
                </option>
              ))}
            </select>
          </label>

          <p className="xp-lado-titulo">Detalhamento</p>
          <label className="xp-campo">
            <select value={dim} onChange={(event) => setDim(event.target.value as Dimensao)}>
              {DIMENSOES.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.rotulo}
                </option>
              ))}
            </select>
          </label>

          <p className="xp-lado-titulo">Métrica do gráfico</p>
          <label className="xp-campo">
            <select value={metricaGrafico} onChange={(event) => setMetricaGrafico(event.target.value as Metrica)}>
              {METRICAS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.rotulo}
                </option>
              ))}
            </select>
          </label>

          <p className="xp-lado-titulo">Filtrar</p>
          <input
            type="search"
            className="xp-busca"
            placeholder="Nome, e-mail, campanha..."
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
          />
          <div className="xp-regras">
            <FiltroRegras pessoas={pessoas} regras={regras} onChange={setRegras} />
          </div>
        </aside>

        <main className="xp-principal">
          <div className="xp-cabeca">
            <h2>
              {rotuloMetrica} por: {rotuloDim}
            </h2>
            <div className="xp-cabeca-acoes">
              <BotaoPrivacidade />
              <label className="xp-chave">
                <span>Mostrar gráfico</span>
                <input type="checkbox" checked={mostrarGrafico} onChange={(event) => setMostrarGrafico(event.target.checked)} />
                <i aria-hidden />
              </label>
              <button type="button" className="xp-icone" onClick={baixarCsv} title={porPessoa ? 'Baixar as pessoas (CSV, escolhendo as colunas)' : 'Baixar a tabela (CSV)'} aria-label="Baixar CSV">
                <i className="fa-solid fa-download" />
              </button>
            </div>
          </div>

          <section className="xp-resumo" aria-label="Resumo do período">
            {RESUMO.map((id, i) => {
              const m = METRICAS.find((item) => item.id === id)!
              const atual = valorDa(id, total)
              const delta = totalAnterior ? variacao(atual, valorDa(id, totalAnterior)) : null
              const ativo = metricaGrafico === id
              return (
                <button
                  key={id}
                  type="button"
                  className={`xp-resumo-card ${ativo ? 'xp-resumo-ativo' : ''}`}
                  style={{ '--i': i } as React.CSSProperties}
                  aria-pressed={ativo}
                  title={`Ver ${m.rotulo.toLowerCase()} no gráfico`}
                  onClick={() => {
                    setMetricaGrafico(id)
                    setMostrarGrafico(true)
                  }}
                >
                  <span className="xp-resumo-rotulo" title={DICA_RESUMO[id]}>
                    {m.rotulo}
                    <i className="fa-regular fa-circle-question" aria-hidden />
                  </span>
                  <span className="xp-resumo-valor">
                    <NumeroAnimado valor={atual} formato={(v) => formatar(id, id === 'pessoas' || id === 'compraram' ? Math.round(v) : v)} />
                  </span>
                  {delta === null ? (
                    <span className="xp-resumo-delta xp-delta-neutro">{totalAnterior ? 'sem base para comparar' : 'todo o período'}</span>
                  ) : (
                    <span className={`xp-resumo-delta ${delta > 0 ? 'xp-delta-sobe' : delta < 0 ? 'xp-delta-desce' : 'xp-delta-neutro'}`}>
                      <i className={`fa-solid ${delta > 0 ? 'fa-arrow-trend-up' : delta < 0 ? 'fa-arrow-trend-down' : 'fa-minus'}`} aria-hidden />
                      {delta > 0 ? '+' : ''}
                      {(delta * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% vs. período anterior
                    </span>
                  )}
                </button>
              )
            })}
          </section>

          {mostrarGrafico && (
            <section className="xp-grafico">
              <div className="xp-grafico-topo">
                <ul className="xp-legenda">
                  <li>
                    <span className="xp-legenda-cor xp-legenda-total" /> Total
                  </li>
                  {marcados.map((chave) => (
                    <li key={chave}>
                      <button type="button" className="xp-legenda-item" title="Tirar do gráfico" onClick={() => alternar(chave)}>
                        <span className="xp-legenda-cor" style={{ background: corDe(chave) }} />
                        {grupos.find((g) => g.chave === chave)?.rotulo ?? chave}
                        <i className="fa-solid fa-xmark" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
                <select className="xp-mini-select" value={gran} onChange={(event) => setGran(event.target.value as Granularidade)}>
                  <option value="dia">Diária</option>
                  <option value="semana">Semanal</option>
                  <option value="mes">Mensal</option>
                </select>
              </div>
              <div className="xp-grafico-area">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={pontos} margin={{ top: 8, right: 16, bottom: 0, left: 4 }}>
                    <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                    <XAxis
                      dataKey="balde"
                      tickFormatter={(balde: string) => rotuloDoBalde(balde, gran, true)}
                      tick={{ fill: 'var(--muted)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={32}
                    />
                    <YAxis
                      tickFormatter={(valor: number) => formatarEixo(metricaGrafico, valor)}
                      tick={{ fill: 'var(--muted)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={70}
                      allowDecimals={metricaGrafico === 'conversao' || metricaGrafico === 'receita'}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      itemSorter={(item) => -Number(item.value ?? 0)}
                      labelFormatter={(balde) => rotuloDoBalde(String(balde), gran)}
                      formatter={(valor, nome) => [
                        formatar(metricaGrafico, Number(valor)),
                        nome === '__total' ? 'Total' : (grupos.find((g) => g.chave === nome)?.rotulo ?? String(nome)),
                      ]}
                    />
                    <Line dataKey="__total" stroke="var(--muted)" strokeDasharray="5 4" strokeWidth={1.5} dot={false} animationDuration={700} animationEasing="ease-out" />
                    {marcados.map((chave) => (
                      <Line
                        key={chave}
                        dataKey={chave}
                        stroke={corDe(chave)}
                        strokeWidth={2.2}
                        dot={false}
                        activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--card)' }}
                        animationDuration={700}
                        animationEasing="ease-out"
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          <div className="xp-tabela-caixa">
            <table className="xp-tabela">
              <thead>
                <tr>
                  <th className="xp-col-check" aria-label="Mostrar no gráfico" />
                  <th className="xp-col-nome">
                    <button type="button" onClick={() => ordenarPor('rotulo')}>
                      {rotuloDim} {seta('rotulo')}
                    </button>
                  </th>
                  {porPessoa && (
                    <>
                      <th className="xp-col-texto">Contato</th>
                      <th className="xp-col-texto">Campanha</th>
                      <th className="xp-col-texto">Situação</th>
                      <th>
                        <button type="button" onClick={() => ordenarPor('entrada')}>
                          Entrou em {seta('entrada')}
                        </button>
                      </th>
                    </>
                  )}
                  {colunasMetrica.map((m) => (
                    <th key={m.id} className={ordem.coluna === m.id ? 'xp-col-ativa' : ''}>
                      <button type="button" onClick={() => ordenarPor(m.id)}>
                        {m.curto} {seta(m.id)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody key={animacaoLinhas}>
                <tr className="xp-total">
                  <td />
                  <td className="xp-col-nome">Total</td>
                  {porPessoa && <td colSpan={4} className="xp-col-texto">{formatNumber(total.pessoas)} pessoas</td>}
                  {colunasMetrica.map((m) => (
                    <td key={m.id}>{formatar(m.id, valorDa(m.id, total))}</td>
                  ))}
                </tr>
                {ordenados.slice(0, visiveis).map((grupo, indice) => {
                  const cor = corDe(grupo.chave)
                  const marcado = Boolean(cor)
                  const cheio = !marcado && marcados.length >= MAX_MARCADOS
                  return (
                    <tr key={grupo.chave} className={marcado ? 'xp-marcada' : ''} style={{ '--i': Math.min(indice, 14) } as React.CSSProperties}>
                      <td className="xp-col-check" style={cor ? { boxShadow: `inset 4px 0 0 ${cor}` } : undefined}>
                        {!porPessoa && (
                          <input
                            type="checkbox"
                            checked={marcado}
                            disabled={cheio}
                            title={cheio ? `Até ${MAX_MARCADOS} linhas no gráfico` : 'Mostrar no gráfico'}
                            onChange={() => alternar(grupo.chave)}
                            style={cor ? { accentColor: cor } : undefined}
                          />
                        )}
                      </td>
                      <td className="xp-col-nome">
                        <span className="xp-nome-linha">
                          <button type="button" className="xp-link" onClick={() => entrarNoGrupo(grupo)} title={porPessoa ? 'Abrir a pessoa' : `Ver as pessoas de ${grupo.rotulo}`}>
                            {grupo.rotulo}
                          </button>
                          <button type="button" className="xp-tirar" onClick={() => tirarGrupo(grupo)} title="Tirar do resultado (vira um filtro 'não é')" aria-label={`Tirar ${grupo.rotulo}`}>
                            <i className="fa-solid fa-eye-slash" />
                          </button>
                        </span>
                      </td>
                      {grupo.pessoa && (
                        <>
                          <td className="xp-col-texto" data-sensivel>{grupo.pessoa.email || grupo.pessoa.telefone || '—'}</td>
                          <td className="xp-col-texto">{grupo.pessoa.campanha ? campanhaDe(grupo.pessoa) : '—'}</td>
                          <td className="xp-col-texto">
                            <span className={`tl-status tl-status-${grupo.pessoa.status}`}>{STATUS_ROTULO[grupo.pessoa.status]}</span>
                          </td>
                          <td>{dataCurta(grupo.pessoa.primeiraEm)}</td>
                        </>
                      )}
                      {colunasMetrica.map((m) => {
                        const valor = valorDa(m.id, grupo)
                        const parte = !porPessoa && m.id !== 'conversao' && valorDa(m.id, total) > 0 ? valor / valorDa(m.id, total) : null
                        return (
                          <td key={m.id}>
                            {formatar(m.id, valor)}
                            {parte !== null && <span className="xp-parte">{(parte * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</span>}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
                {!ordenados.length && (
                  <tr>
                    <td colSpan={20} className="xp-vazio">
                      <i className="fa-solid fa-filter-circle-xmark" aria-hidden />
                      <strong>Ninguém entrou neste período com esses filtros.</strong>
                      <span>Aumente o período ou tire algum filtro.</span>
                      {(regras.length > 0 || busca) && (
                        <button
                          type="button"
                          className="xp-mais"
                          onClick={() => {
                            setRegras([])
                            setBusca('')
                          }}
                        >
                          Limpar filtros
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {ordenados.length > visiveis && (
              <button type="button" className="xp-mais" onClick={() => setVisiveis((v) => v + PAGINA)}>
                Mostrar mais ({formatNumber(ordenados.length - visiveis)} restantes)
              </button>
            )}
          </div>
        </main>
      </div>
    </div>,
    document.body,
  )
}

/** Mesmo liga/desliga do cabeçalho do dash: a tela cheia cobre o cabeçalho, então o botão vem junto. */
function BotaoPrivacidade() {
  const privado = usePrivacyStore((state) => state.ligado)
  const alternar = usePrivacyStore((state) => state.alternar)
  return (
    <button
      type="button"
      className={`xp-icone ${privado ? 'xp-icone-on' : ''}`}
      onClick={alternar}
      title={privado ? 'Mostrar valores, nomes, e-mails e telefones' : 'Esconder valores, nomes, e-mails e telefones'}
      aria-label={privado ? 'Desligar o modo privacidade' : 'Ligar o modo privacidade'}
      aria-pressed={privado}
    >
      <i className={privado ? 'fa-solid fa-eye-slash' : 'fa-regular fa-eye'} />
    </button>
  )
}

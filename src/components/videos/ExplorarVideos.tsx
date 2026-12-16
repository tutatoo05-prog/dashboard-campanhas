import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BotaoPrivacidade, CORES, NumeroAnimado, semAnimacao, TOOLTIP_STYLE } from '@/components/registros/pecasAvancado.tsx'
import { exportCsv } from '@/lib/csv.ts'
import { rotuloDoBalde, variacao, type Granularidade } from '@/lib/explorador.ts'
import {
  agruparVideo,
  DIMENSOES_VIDEO,
  FILTRAVEIS,
  filtrar,
  janelas,
  METRICAS_VIDEO,
  naJanela,
  nomeDoVideo,
  pessoasDa,
  posicao,
  serieVideo,
  somar,
  valorDaDim,
  valorVideo,
  VIDEO_PRINCIPAL,
  type DimVideo,
  type FiltroVideo,
  type GrupoVideo,
  type MetricaVideo,
  type PeriodoVideo,
  type ValoresVideo,
} from '@/lib/exploradorVideos.ts'
import { formatNumber } from '@/lib/format.ts'
import { fetchVideoDetalhes, type RegistroVideo } from '@/services/videoService.ts'

const PERIODOS: { id: PeriodoVideo; rotulo: string }[] = [
  { id: '1', rotulo: 'Hoje' },
  { id: '7', rotulo: 'Últimos 7 dias' },
  { id: '30', rotulo: 'Últimos 30 dias' },
  { id: '90', rotulo: 'Últimos 90 dias' },
  { id: '0', rotulo: 'Todo o período' },
]
const RESUMO: MetricaVideo[] = ['assistiram', 'play', 'p75', 'tempo']
const CONTAGENS: MetricaVideo[] = ['visitantes', 'assistiram', 'compraram']
/** Estas já são o próprio tempo: no gráfico só faz sentido o total. */
const DE_TEMPO: DimVideo[] = ['dia', 'semana', 'horario']

const rotuloDim = (dim: DimVideo) => DIMENSOES_VIDEO.find((d) => d.id === dim)!.rotulo
const metricaDe = (id: MetricaVideo) => METRICAS_VIDEO.find((m) => m.id === id)!
const dataBR = (dia: string) => dia.split('-').reverse().join('/')

function formatar(metrica: MetricaVideo, valor: number | null): string {
  if (valor === null) return '—'
  if (metrica === 'tempo') {
    const s = Math.round(valor)
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  }
  if (CONTAGENS.includes(metrica)) return formatNumber(Math.round(valor))
  return `${(valor * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}

/** As células de números de uma linha; ao lado da porcentagem, quantas pessoas ela representa. */
function Numeros({ valores }: { valores: ValoresVideo }) {
  return METRICAS_VIDEO.map((m) => {
    const pessoas = pessoasDa(m.id, valores)
    return (
      <td key={m.id}>
        {formatar(m.id, valorVideo(m.id, valores))}
        {pessoas !== null && <span className="xp-parte">{formatNumber(pessoas)}</span>}
      </td>
    )
  })
}

interface Props {
  /** A tela abre no mesmo recorte da página: os números de cima são os mesmos. */
  pagina: string
  periodo: PeriodoVideo
  onClose: () => void
}

/** Modo avançado dos Vídeos, na mesma moldura do de Contatos e Compras (explorador.css). */
export function ExplorarVideos({ pagina, periodo, onClose }: Props) {
  const { data, error } = useQuery({ queryKey: ['videos-detalhes'], queryFn: fetchVideoDetalhes, retry: false })
  const [saindo, setSaindo] = useState(false)

  const fechar = useCallback(() => {
    if (semAnimacao()) return onClose()
    setSaindo(true)
    window.setTimeout(onClose, 170)
  }, [onClose])

  useEffect(() => {
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') fechar()
    }
    window.addEventListener('keydown', aoTeclar)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', aoTeclar)
      document.body.style.overflow = overflow
    }
  }, [fechar])

  return createPortal(
    <div className={`xp ${saindo ? 'xp-saindo' : ''}`} role="dialog" aria-modal="true" aria-label="Modo avançado dos vídeos" aria-busy={!data && !error}>
      <header className="xp-topo">
        <div className="xp-topo-titulo">
          <strong>Modo avançado</strong>
          <span className="xp-topo-sep" aria-hidden />
          <span className="xp-topo-dim">
            <span>Conteúdos</span>
            <b>Vídeos</b>
          </span>
        </div>
        <button type="button" className="xp-fechar" onClick={fechar} title="Fechar (Esc)" aria-label="Fechar">
          <i className="fa-solid fa-xmark" aria-hidden />
        </button>
      </header>
      {data ? (
        <Corpo registros={data.registros} hoje={data.hoje} pagina={pagina} periodoInicial={periodo} />
      ) : (
        <p className="wg-vazio" role="status">
          {error ? (error.message === 'SESSION_EXPIRED' ? 'Sua sessão expirou. Faça login novamente.' : error.message) : 'Carregando os vídeos…'}
        </p>
      )}
    </div>,
    document.body,
  )
}

function Corpo({ registros, hoje, pagina, periodoInicial }: { registros: RegistroVideo[]; hoje: string; pagina: string; periodoInicial: PeriodoVideo }) {
  const [periodo, setPeriodo] = useState<PeriodoVideo>(periodoInicial)
  const [dim, setDim] = useState<DimVideo>('origem')
  const [video, setVideo] = useState(VIDEO_PRINCIPAL)
  const [metrica, setMetrica] = useState<MetricaVideo>('assistiram')
  const [gran, setGran] = useState<Granularidade>(periodoInicial === '90' || periodoInicial === '0' ? 'semana' : 'dia')
  const [mostrarGrafico, setMostrarGrafico] = useState(true)
  const [filtros, setFiltros] = useState<FiltroVideo[]>([{ campo: 'pagina', valor: pagina, fora: false }])
  const [ordem, setOrdem] = useState<{ coluna: MetricaVideo | 'rotulo'; desc: boolean }>({ coluna: 'assistiram', desc: true })
  /** null = automático (as primeiras linhas da ordem atual). */
  const [marcadosManual, setMarcadosManual] = useState<string[] | null>(null)

  const { atual, anterior } = useMemo(() => janelas(registros, periodo, hoje), [registros, periodo, hoje])
  const filtrados = useMemo(() => filtrar(registros, filtros), [registros, filtros])
  const recorte = useMemo(() => naJanela(filtrados, atual), [filtrados, atual])
  const total = useMemo(() => somar(recorte, video), [recorte, video])
  // Só compara se a medição já existia em toda a janela anterior; senão a "alta" seria só o começo da coleta.
  const totalAnterior = useMemo(
    () => (anterior && registros.some((r) => r.dia <= anterior.de) ? somar(naJanela(filtrados, anterior), video) : null),
    [registros, filtrados, anterior, video],
  )

  const grupos = useMemo(() => {
    const sinal = ordem.desc ? -1 : 1
    return agruparVideo(recorte, dim, video).sort((a, b) => {
      const nome = posicao(dim, a.chave).localeCompare(posicao(dim, b.chave), 'pt-BR')
      if (ordem.coluna === 'rotulo') return sinal * nome
      return sinal * ((valorVideo(ordem.coluna, a) ?? -1) - (valorVideo(ordem.coluna, b) ?? -1)) || nome
    })
  }, [recorte, dim, video, ordem])

  const deTempo = DE_TEMPO.includes(dim)
  const marcados = useMemo(() => {
    if (deTempo) return []
    const existentes = grupos.map((g) => g.chave)
    return marcadosManual ? marcadosManual.filter((c) => existentes.includes(c)) : existentes.slice(0, 5)
  }, [deTempo, grupos, marcadosManual])
  const corDe = (chave: string) => CORES[marcados.indexOf(chave)]
  const pontos = useMemo(() => serieVideo(recorte, atual, { dim, marcados, metrica, gran, video }), [recorte, atual, dim, marcados, metrica, gran, video])

  // Só oferece valores que existem no período, do que tem mais gente para o que tem menos.
  const opcoes = useMemo(() => {
    const doPeriodo = naJanela(registros, atual)
    return new Map(
      FILTRAVEIS.map((campo) => {
        const gente = new Map<string, Set<number>>()
        for (const r of doPeriodo) {
          const valor = valorDaDim(r, campo as FiltroVideo['campo'])
          if (!gente.has(valor)) gente.set(valor, new Set())
          gente.get(valor)!.add(r.v)
        }
        return [campo, [...gente].sort((a, b) => b[1].size - a[1].size).map(([valor]) => valor)]
      }),
    )
  }, [registros, atual])
  const videos = useMemo(() => [...new Set(registros.flatMap((r) => Object.keys(r.videos)))].sort(), [registros])

  function trocarDim(nova: DimVideo) {
    setDim(nova)
    setMarcadosManual(null)
    // Dia, hora e semana se leem em ordem; o resto, do maior para o menor.
    setOrdem(DE_TEMPO.includes(nova) ? { coluna: 'rotulo', desc: nova === 'dia' } : { coluna: 'assistiram', desc: true })
  }
  const escolhido = (campo: DimVideo) => filtros.find((f) => f.campo === campo && !f.fora)?.valor ?? ''
  function escolher(campo: DimVideo, valor: string) {
    setFiltros((f) => [...f.filter((x) => x.campo !== campo || x.fora), ...(valor ? [{ campo: campo as FiltroVideo['campo'], valor, fora: false }] : [])])
    setMarcadosManual(null)
  }
  /** Clicar numa linha entra nela e mostra a próxima divisão que ainda diz algo. */
  function entrar(grupo: GrupoVideo) {
    escolher(dim, grupo.chave)
    trocarDim((['origem', 'aparelho', 'sistema', 'abriu'] as DimVideo[]).find((d) => d !== dim && !escolhido(d)) ?? 'dia')
  }
  function alternar(chave: string) {
    if (marcados.includes(chave)) setMarcadosManual(marcados.filter((c) => c !== chave))
    else if (marcados.length < CORES.length) setMarcadosManual([...marcados, chave])
  }
  function ordenarPor(coluna: MetricaVideo | 'rotulo') {
    setOrdem((o) => (o.coluna === coluna ? { coluna, desc: !o.desc } : { coluna, desc: coluna !== 'rotulo' }))
  }
  const nomeGrupo = (g: GrupoVideo) => (dim === 'dia' ? dataBR(g.rotulo) : g.rotulo)

  function baixarCsv() {
    const numero = (m: MetricaVideo, g: GrupoVideo) => {
      const v = valorVideo(m, g)
      if (v === null) return ''
      if (m === 'tempo') return Math.round(v)
      return CONTAGENS.includes(m) ? v : (v * 100).toFixed(1)
    }
    const unidade = (m: MetricaVideo) => (m === 'tempo' ? ' (segundos)' : CONTAGENS.includes(m) ? '' : ' (%)')
    exportCsv(
      `videos-por-${dim}.csv`,
      [rotuloDim(dim), ...METRICAS_VIDEO.map((m) => `${m.rotulo}${unidade(m.id)}`)],
      grupos.map((g) => [nomeGrupo(g), ...METRICAS_VIDEO.map((m) => numero(m.id, g))]),
    )
  }

  const seta = (coluna: MetricaVideo | 'rotulo') =>
    ordem.coluna === coluna ? <i className={`fa-solid ${ordem.desc ? 'fa-arrow-down' : 'fa-arrow-up'} xp-seta`} aria-hidden /> : null
  const fora = filtros.filter((f) => f.fora)

  return (
    <div className="xp-corpo xp-rola">
      <aside className="xp-lado">
        <p className="xp-lado-titulo">Período</p>
        <label className="xp-campo">
          <span>{atual.de === atual.ate ? dataBR(atual.de) : `${dataBR(atual.de)} – ${dataBR(atual.ate)}`}</span>
          <select
            value={periodo}
            onChange={(e) => {
              const novo = e.target.value as PeriodoVideo
              setPeriodo(novo)
              setGran(novo === '90' || novo === '0' ? 'semana' : 'dia')
              setMarcadosManual(null)
            }}
          >
            {PERIODOS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.rotulo}
              </option>
            ))}
          </select>
        </label>

        <p className="xp-lado-titulo">Detalhamento</p>
        <label className="xp-campo">
          <span>Separar por</span>
          <select value={dim} onChange={(e) => trocarDim(e.target.value as DimVideo)}>
            {DIMENSOES_VIDEO.map((d) => (
              <option key={d.id} value={d.id}>
                {d.rotulo}
              </option>
            ))}
          </select>
        </label>

        <p className="xp-lado-titulo">Filtrar</p>
        <label className="xp-campo">
          <span>Vídeo</span>
          <select value={video} onChange={(e) => setVideo(e.target.value)}>
            <option value={VIDEO_PRINCIPAL}>Principal da página</option>
            {videos.map((id) => (
              <option key={id} value={id}>
                {nomeDoVideo(id)}
              </option>
            ))}
          </select>
        </label>
        {FILTRAVEIS.map((campo) => {
          const valor = escolhido(campo)
          return (
            <label key={campo} className="xp-campo">
              <span>{rotuloDim(campo)}</span>
              <select value={valor} onChange={(e) => escolher(campo, e.target.value)}>
                <option value="">Todos</option>
                {[...new Set([...(opcoes.get(campo) ?? []), ...(valor ? [valor] : [])])].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          )
        })}
        {fora.length > 0 && (
          <div className="xp-regras fr fr-coluna">
            {fora.map((f) => (
              <span key={`${f.campo}|${f.valor}`} className="fr-chip fr-chip-fora">
                <span className="fr-chip-texto" style={{ cursor: 'default' }}>
                  <small>
                    {rotuloDim(f.campo)} <b>não é</b>
                  </small>
                  <span>{f.valor}</span>
                </span>
                <button type="button" className="fr-chip-x" aria-label={`Trazer ${f.valor} de volta`} onClick={() => setFiltros(filtros.filter((x) => x !== f))}>
                  <i className="fa-solid fa-xmark" aria-hidden />
                </button>
              </span>
            ))}
          </div>
        )}
      </aside>

      <main className="xp-principal">
        <div className="xp-cabeca">
          <h2>
            {metricaDe(metrica).rotulo} por: {rotuloDim(dim)}
          </h2>
          <div className="xp-cabeca-acoes">
            <BotaoPrivacidade />
            <label className="xp-chave">
              <span>Mostrar gráfico</span>
              <input type="checkbox" checked={mostrarGrafico} onChange={(e) => setMostrarGrafico(e.target.checked)} />
              <i aria-hidden />
            </label>
            <button type="button" className="xp-icone" onClick={baixarCsv} title="Baixar a tabela (CSV)" aria-label="Baixar CSV">
              <i className="fa-solid fa-download" aria-hidden />
            </button>
          </div>
        </div>

        <section className="xp-resumo" aria-label="Resumo do período">
          {RESUMO.map((id, i) => {
            const valor = valorVideo(id, total)
            const antes = totalAnterior ? valorVideo(id, totalAnterior) : null
            const delta = valor !== null && antes !== null ? variacao(valor, antes) : null
            return (
              <button
                key={id}
                type="button"
                className={`xp-resumo-card ${metrica === id ? 'xp-resumo-ativo' : ''}`}
                style={{ '--i': i } as CSSProperties}
                aria-pressed={metrica === id}
                onClick={() => {
                  setMetrica(id)
                  setMostrarGrafico(true)
                }}
              >
                <span className="xp-resumo-rotulo" title={metricaDe(id).dica}>
                  {metricaDe(id).rotulo}
                  <i className="fa-regular fa-circle-question" aria-hidden />
                </span>
                <span className="xp-resumo-valor">{valor === null ? '—' : <NumeroAnimado valor={valor} formato={(v) => formatar(id, v)} />}</span>
                {delta === null ? (
                  <span className="xp-resumo-delta xp-delta-neutro">{periodo === '0' ? 'todo o período' : 'sem base para comparar'}</span>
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
                      {dim === 'video' ? nomeDoVideo(chave) : chave}
                      <i className="fa-solid fa-xmark" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
              <select className="xp-mini-select" aria-label="Agrupar o gráfico" value={gran} onChange={(e) => setGran(e.target.value as Granularidade)}>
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
                    tickFormatter={(valor: number) => formatar(metrica, valor)}
                    tick={{ fill: 'var(--muted)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={56}
                    allowDecimals={!CONTAGENS.includes(metrica)}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    itemSorter={(item) => -Number(item.value ?? 0)}
                    labelFormatter={(balde) => rotuloDoBalde(String(balde), gran)}
                    formatter={(valor, nome) => [formatar(metrica, Number(valor)), dim === 'video' && nome !== 'Total' ? nomeDoVideo(String(nome)) : String(nome)]}
                  />
                  <Line dataKey="__total" name="Total" stroke="var(--muted)" strokeDasharray="5 4" strokeWidth={1.5} dot={pontos.length === 1} connectNulls animationDuration={700} animationEasing="ease-out" />
                  {marcados.map((chave) => (
                    <Line
                      key={chave}
                      dataKey={chave}
                      name={chave}
                      stroke={corDe(chave)}
                      strokeWidth={2.2}
                      dot={pontos.length === 1}
                      connectNulls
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
          <table className="xp-tabela xp-densa">
            <thead>
              <tr>
                <th className="xp-col-check" aria-label="Mostrar no gráfico" />
                <th className="xp-col-nome">
                  <button type="button" onClick={() => ordenarPor('rotulo')}>
                    {rotuloDim(dim)} {seta('rotulo')}
                  </button>
                </th>
                {METRICAS_VIDEO.map((m) => (
                  <th key={m.id} className={ordem.coluna === m.id ? 'xp-col-ativa' : ''} title={m.dica}>
                    <button type="button" onClick={() => ordenarPor(m.id)}>
                      {m.rotulo} {seta(m.id)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody key={`${dim}|${periodo}|${video}|${JSON.stringify(filtros)}|${ordem.coluna}|${ordem.desc}`}>
              {/* Por vídeo não há total: cada linha é um vídeo diferente. */}
              {dim !== 'video' && grupos.length > 0 && (
                <tr className="xp-total">
                  <td />
                  <td className="xp-col-nome">Total</td>
                  <Numeros valores={total} />
                </tr>
              )}
              {grupos.map((grupo, indice) => {
                const marcado = marcados.includes(grupo.chave)
                return (
                  <tr key={grupo.chave} className={marcado ? 'xp-marcada' : ''} style={{ '--i': Math.min(indice, 14) } as CSSProperties}>
                    <td className="xp-col-check" style={marcado ? { boxShadow: `inset 4px 0 0 ${corDe(grupo.chave)}` } : undefined}>
                      {!deTempo && (
                        <input
                          type="checkbox"
                          checked={marcado}
                          disabled={!marcado && marcados.length >= CORES.length}
                          aria-label={`Mostrar ${grupo.rotulo} no gráfico`}
                          onChange={() => alternar(grupo.chave)}
                          style={marcado ? { accentColor: corDe(grupo.chave) } : undefined}
                        />
                      )}
                    </td>
                    <td className="xp-col-nome">
                      {FILTRAVEIS.includes(dim) ? (
                        <span className="xp-nome-linha">
                          <button type="button" className="xp-link" onClick={() => entrar(grupo)} title={`Ver só ${grupo.rotulo}`}>
                            {grupo.rotulo}
                          </button>
                          <button
                            type="button"
                            className="xp-tirar"
                            onClick={() => setFiltros([...filtros, { campo: dim as FiltroVideo['campo'], valor: grupo.chave, fora: true }])}
                            title="Tirar do resultado"
                            aria-label={`Tirar ${grupo.rotulo}`}
                          >
                            <i className="fa-solid fa-eye-slash" aria-hidden />
                          </button>
                        </span>
                      ) : (
                        nomeGrupo(grupo)
                      )}
                    </td>
                    <Numeros valores={grupo} />
                  </tr>
                )
              })}
              {!grupos.length && (
                <tr>
                  <td colSpan={METRICAS_VIDEO.length + 2} className="xp-vazio">
                    <i className="fa-solid fa-filter-circle-xmark" aria-hidden />
                    <strong>Ninguém neste período com esses filtros.</strong>
                    <span>Aumente o período ou tire algum filtro.</span>
                    {filtros.length > 0 && (
                      <button type="button" className="xp-mais" onClick={() => setFiltros([])}>
                        Limpar filtros
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="ct-rodape">O número menor é quantas pessoas formam a porcentagem: com poucas, a diferença pode ser acaso. Só conta quem aceitou os cookies.</p>
      </main>
    </div>
  )
}

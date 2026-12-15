import { useMemo, useState, type CSSProperties } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { Armazenamento } from '@/components/contatos/Armazenamento.tsx'
import { ImportarHistorico } from '@/components/contatos/ImportarHistorico.tsx'
import { PessoaDetalhe } from '@/components/contatos/PessoaDetalhe.tsx'
import { SeletorProjeto } from '@/components/contatos/SeletorProjeto.tsx'
import { textoDoErro, useContatos } from '@/components/contatos/useContatos.ts'
import { visaoDoEndereco } from '@/components/registros/AtalhoModoAvancado.tsx'
import { ExplorarRegistros, type InicioExplorar } from '@/components/registros/ExplorarRegistros.tsx'
import { ExportCsvModal } from '@/components/registros/ExportCsvModal.tsx'
import { Delta } from '@/components/ui/Delta.tsx'
import { Gaveta } from '@/components/ui/Gaveta.tsx'
import { Segmentado } from '@/components/ui/Segmentado.tsx'
import { porProjeto, rankear, type Contato, type DimensaoRanking } from '@/lib/contatos.ts'
import { formatDateTime, formatDecimal, formatNumber } from '@/lib/format.ts'
import { DIAS_SEMANA, FAIXAS_HORA, noPeriodo, perfil, periodoAnterior, serieDiaria, variacao, type LeadRico, type Periodo } from '@/lib/leadsAnalytics.ts'
import type { RegistroAgrupado } from '@/lib/mergeRegistros.ts'
import { fetchRegistros } from '@/services/registrosService.ts'

const PERIODOS: { id: Periodo; label: string }[] = [
  { id: '7d', label: '7 dias' },
  { id: '30d', label: '30 dias' },
  { id: '90d', label: '90 dias' },
  { id: 'tudo', label: 'Tudo' },
]
const DIAS: Partial<Record<Periodo, number>> = { '7d': 7, '30d': 30, '90d': 90 }

const DIMENSOES: { id: DimensaoRanking; label: string }[] = [
  { id: 'canal', label: 'Origem' },
  { id: 'campanha', label: 'Campanha' },
  { id: 'criativo', label: 'Anúncio' },
]
const NO_RANKING = 8

const PASSOS = [
  { rotulo: 'Entraram', cor: '#2a7fff' },
  { rotulo: 'Chegaram ao pagamento', cor: '#ff9500' },
  { rotulo: 'Compraram', cor: '#30b457' },
]
const contarPassos = (lista: Contato[]) => [lista.length, lista.filter((c) => c.checkout).length, lista.filter((c) => c.comprou).length]

const diaCurto = (ms: number) => new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

/** Contatos › Números: quantas pessoas entram, de onde vêm e quantas compram. */
export default function RegistrosPage() {
  const queryClient = useQueryClient()
  const { contatos, registros, carregando, erro, parcial } = useContatos()
  const [periodo, setPeriodo] = useState<Periodo>('30d')
  const [projeto, setProjeto] = useState('')
  const [dimensao, setDimensao] = useState<DimensaoRanking>('campanha')
  const [selecionada, setSelecionada] = useState<RegistroAgrupado | null>(null)
  const [exportar, setExportar] = useState<{ pessoas: RegistroAgrupado[]; nome: string } | null>(null)

  const atualizar = useMutation({ mutationFn: () => fetchRegistros(true), onSuccess: (dados) => queryClient.setQueryData(['registros'], dados) })

  const todosGrupos = useMemo(() => porProjeto(contatos), [contatos])
  const doPeriodo = useMemo(() => noPeriodo(contatos, periodo), [contatos, periodo])
  const gruposDoPeriodo = useMemo(() => porProjeto(doPeriodo), [doPeriodo])
  const soHotmart = useMemo(() => doPeriodo.filter((c) => !c.projetos.length).length, [doPeriodo])
  const doProjeto = useMemo(() => (projeto ? contatos.filter((c) => c.projetos.includes(projeto)) : contatos), [contatos, projeto])
  const pessoasDoProjeto = useMemo(() => doProjeto.map((c) => c.pessoa), [doProjeto])
  const atuais = useMemo(() => noPeriodo(doProjeto, periodo), [doProjeto, periodo])

  const passos = useMemo(() => {
    const anteriores = periodoAnterior(doProjeto, periodo)
    const agora = contarPassos(atuais)
    const antes = anteriores && contarPassos(anteriores)
    return PASSOS.map((passo, i) => ({
      ...passo,
      total: agora[i],
      pct: agora[0] ? (agora[i] / agora[0]) * 100 : 0,
      delta: antes ? variacao(agora[i], antes[i]) : null,
    }))
  }, [doProjeto, atuais, periodo])

  const dias = DIAS[periodo] ?? 90
  const serie = useMemo(() => serieDiaria(doProjeto, dias).map((dia) => ({ dia: dia.inicio, comprou: dia.comprou, resto: dia.total - dia.comprou })), [doProjeto, dias])
  const linhas = useMemo(() => rankear(atuais, dimensao), [atuais, dimensao])
  const retrato = useMemo(() => perfil(atuais.map((c) => c.rico).filter((rico): rico is LeadRico => rico !== null)), [atuais])

  // Modo avançado: tela cheia no endereço (?avancado=1), então o Voltar do navegador fecha.
  const [params, setParams] = useSearchParams()
  const [inicio, setInicio] = useState<InicioExplorar | undefined>(undefined)
  function abrirAvancado(novo?: InicioExplorar) {
    setInicio(novo)
    setParams({ avancado: '1' })
  }

  const falhas = registros.data?.tabs.filter((tab) => tab.error) ?? []

  return (
    <div className="ct-pagina">
      <div className="ini-controles ct-controles">
        <Segmentado rotulo="Período" opcoes={PERIODOS} valor={periodo} onChange={setPeriodo} />
        <SeletorProjeto grupos={todosGrupos} projeto={projeto} onProjeto={setProjeto} />
        <button type="button" className="pc-conta ct-avancado" onClick={() => abrirAvancado()}>
          <i className="fa-solid fa-chart-line" aria-hidden /> Modo avançado
        </button>
      </div>

      <ImportarHistorico />
      {erro && <p className="wg-card ini-aviso">{textoDoErro(erro)}</p>}
      {parcial && <p className="wg-card ini-aviso">Não consegui ler a base completa agora. Os números contam só quem se cadastrou pelo site.</p>}
      {falhas.length > 0 && <p className="wg-card ini-aviso">Não consegui ler: {falhas.map((tab) => `${tab.planilha} ${tab.aba} (${tab.error})`).join('; ')}</p>}
      {atualizar.isError && <p className="wg-card ini-aviso">Não consegui atualizar agora: {(atualizar.error as Error).message}</p>}

      {carregando && !erro && (
        <div className="ct-skel ct-skel-g" aria-hidden>
          <span className="skeleton" />
          <span className="skeleton" />
          <span className="skeleton" />
        </div>
      )}

      {!carregando && !erro && (
        <div className="wg">
          <section className="wg-card wg-4 ct-passos" aria-label="Do cadastro à compra">
            {passos.map((passo, i) => (
              <div key={passo.rotulo} className="ct-passo" style={{ '--cor': passo.cor } as CSSProperties}>
                <span className="ini-tile-label">{passo.rotulo}</span>
                <b className="ini-tile-value">{formatNumber(passo.total)}</b>
                <span className="ct-passo-pe">
                  {i > 0 && <span className="ini-tile-sub">{formatDecimal(passo.pct, passo.pct >= 10 ? 0 : 1)}% de quem entrou</span>}
                  <Delta value={passo.delta} />
                </span>
                <span className="ct-trilho" aria-hidden>
                  <i style={{ width: `${Math.max(passo.total ? 1.5 : 0, passo.pct)}%` }} />
                </span>
              </div>
            ))}
          </section>

          <section className="wg-card wg-2" aria-label="Por dia">
            <div className="wg-head">
              <h2 className="wg-titulo">{periodo === 'tudo' ? 'Últimos 90 dias' : 'Por dia'}</h2>
              <span className="ct-legenda">
                <i style={{ background: '#30b457' }} aria-hidden /> comprou
                <i style={{ background: '#2a7fff' }} aria-hidden /> só entrou
              </span>
            </div>
            <div className="wg-grafico">
              <ResponsiveContainer>
                <BarChart data={serie} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barCategoryGap="18%">
                  <XAxis dataKey="dia" tickFormatter={diaCurto} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={28} />
                  <Tooltip
                    cursor={{ fill: 'var(--fill)' }}
                    contentStyle={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 10, color: 'var(--ink)', fontSize: 12 }}
                    labelFormatter={(dia) => new Date(Number(dia)).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })}
                    formatter={(valor, nome) => [formatNumber(Number(valor)), nome === 'comprou' ? 'Compraram' : 'Só entraram']}
                  />
                  <Bar dataKey="comprou" stackId="a" fill="#30b457" />
                  <Bar dataKey="resto" stackId="a" fill="#2a7fff" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="wg-card wg-2" aria-label="Pessoas por projeto">
            <div className="wg-head">
              <h2 className="wg-titulo">Em cada projeto</h2>
              {projeto && (
                <button type="button" className="ini-link" onClick={() => setProjeto('')}>
                  Ver todos
                </button>
              )}
            </div>
            <Armazenamento grupos={gruposDoPeriodo} soHotmart={soHotmart} projeto={projeto} onProjeto={setProjeto} />
          </section>

          <section className="wg-card wg-4" aria-label="De onde vieram">
            <div className="wg-head">
              <h2 className="wg-titulo">De onde vieram</h2>
              <Segmentado rotulo="Ver por" opcoes={DIMENSOES} valor={dimensao} onChange={setDimensao} />
            </div>
            {linhas.length ? (
              <ul className="wg-lista ct-ranking">
                {linhas.slice(0, NO_RANKING).map((linha) => (
                  <li key={linha.rotulo}>
                    <button type="button" title={`Ver quem veio de ${linha.rotulo}`} onClick={() => abrirAvancado({ dim: 'pessoa', periodo: 'tudo', regras: [{ campo: dimensao, op: 'em', valores: [linha.rotulo] }] })}>
                      <span className="wg-nome">
                        {linha.rotulo}
                        <i className="wg-barra" style={{ width: `${(linha.total / linhas[0].total) * 100}%` }} aria-hidden />
                      </span>
                      <span className="ct-ranking-num">
                        <b>{formatNumber(linha.total)}</b>
                        <small>{linha.comprou ? `${formatNumber(linha.comprou)} ${linha.comprou === 1 ? 'comprou' : 'compraram'}` : 'sem compra'}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="wg-vazio">Nada neste período.</p>
            )}
            {linhas.length > NO_RANKING && (
              <button type="button" className="ct-mais" onClick={() => abrirAvancado({ dim: dimensao, metrica: 'pessoas', periodo: 'tudo' })}>
                Ver a lista completa
              </button>
            )}
          </section>

          <Gaveta id="ct-horarios" icon="relogio" cor="#af52de" title="Melhor dia e horário">
            {retrato.totalComData ? (
              <>
                <p className="ct-destaque">Mais gente se cadastra: {retrato.melhorMomento}</p>
                <div className="ct-calor">
                  <span />
                  {FAIXAS_HORA.map((hora) => (
                    <span key={hora}>{hora}</span>
                  ))}
                  {retrato.calor.map((linha, dia) => (
                    <div key={DIAS_SEMANA[dia]} className="ct-calor-linha">
                      <span>{DIAS_SEMANA[dia]}</span>
                      {linha.map((forca, faixa) => (
                        <b key={FAIXAS_HORA[faixa]} title={`${DIAS_SEMANA[dia]}, ${FAIXAS_HORA[faixa]}: ${formatNumber(retrato.contagem[dia][faixa])}`} style={{ opacity: 0.08 + forca * 0.92 }} />
                      ))}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="wg-vazio">Nada neste período.</p>
            )}
          </Gaveta>
          <Gaveta id="ct-estados" icon="alfinete" cor="#ff2d55" title="De quais estados são">
            {retrato.estados.length ? (
              <>
                <ul className="ct-estados">
                  {retrato.estados.slice(0, 8).map((estado) => (
                    <li key={estado.uf}>
                      <span>{estado.uf}</span>
                      <span className="ct-trilho" style={{ '--cor': '#ff2d55' } as CSSProperties} aria-hidden>
                        <i style={{ width: `${estado.pct}%` }} />
                      </span>
                      <b>{Math.round(estado.pct)}%</b>
                    </li>
                  ))}
                </ul>
                <p className="ini-tile-sub">Pelo DDD do telefone{retrato.idadeMedia !== null ? ` · idade média ${retrato.idadeMedia} anos` : ''}</p>
              </>
            ) : (
              <p className="wg-vazio">Nada neste período.</p>
            )}
          </Gaveta>
        </div>
      )}

      {registros.data?.fetchedAt && (
        <p className="ct-rodape">
          Cada pessoa conta uma vez, no dia em que entrou. Atualizado em {formatDateTime(registros.data.fetchedAt)}
          <button type="button" className="ini-link" disabled={atualizar.isPending} onClick={() => atualizar.mutate()}>
            {atualizar.isPending ? 'Atualizando…' : 'Atualizar'}
          </button>
        </p>
      )}

      {params.get('avancado') === '1' && !carregando && (
        <ExplorarRegistros
          pessoas={pessoasDoProjeto}
          inicio={visaoDoEndereco(params.get('ver')) ?? inicio}
          onClose={() => setParams({}, { replace: true })}
          onOpenRecord={setSelecionada}
          onExportarPessoas={(pessoas, nome) => setExportar({ pessoas, nome })}
        />
      )}
      {exportar && <ExportCsvModal filename={exportar.nome} records={exportar.pessoas} onClose={() => setExportar(null)} />}
      {selecionada && <PessoaDetalhe pessoa={selecionada} onClose={() => setSelecionada(null)} />}
    </div>
  )
}

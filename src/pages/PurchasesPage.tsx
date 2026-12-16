import { useDeferredValue, useMemo, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ContatoLinha } from '@/components/contatos/ContatoLinha.tsx'
import { ResumoTile } from '@/components/dashboard/ResumoTile.tsx'
import { MiniBarras, ReceitaGrafico } from '@/components/dashboard/WidgetGraficos.tsx'
import { PurchaseModal } from '@/components/purchases/PurchaseModal.tsx'
import { Popover, PopoverItem } from '@/components/ui/Popover.tsx'
import { Segmentado } from '@/components/ui/Segmentado.tsx'
import { exportCsv } from '@/lib/csv.ts'
import { formatCurrency, formatNumber } from '@/lib/format.ts'
import { diaDaVenda, periodoAnterior, somarDias, variacao, vendaValida } from '@/lib/inicio.js'
import { dataRelativa, whatsappDe } from '@/lib/leadsAnalytics.ts'
import { origemDaVenda } from '@/lib/leadOrigins.ts'
import { isAdmin } from '@/lib/roles.ts'
import { fetchLeads } from '@/services/leadService.ts'
import { fetchPurchases } from '@/services/purchaseService.ts'
import { fetchRecuperacao } from '@/services/recuperacaoService.ts'
import { useAuthStore } from '@/store/authStore.ts'
import type { Purchase } from '@/types'

const POR_VEZ = 30
const NO_RANKING = 5
const SEM_NOME = 'Sem identificação'

type Periodo = 'hoje' | '7d' | '30d' | 'tudo'
type Ordem = 'recentes' | 'valor' | 'nome'
type Campo = 'curso' | 'campanha'

const PERIODOS: { id: Periodo; label: string }[] = [
  { id: 'hoje', label: 'Hoje' },
  { id: '7d', label: '7 dias' },
  { id: '30d', label: '30 dias' },
  { id: 'tudo', label: 'Tudo' },
]
const DIAS: Record<Exclude<Periodo, 'tudo'>, number> = { hoje: 1, '7d': 7, '30d': 30 }

const ORDENS: { id: Ordem; rotulo: string }[] = [
  { id: 'recentes', rotulo: 'Mais recentes' },
  { id: 'valor', rotulo: 'Maior valor' },
  { id: 'nome', rotulo: 'Nome, de A a Z' },
]

/** A venda com o que a tela usa o tempo todo já calculado uma vez só. */
interface Venda {
  id: string
  compra: Purchase
  /** AAAA-MM-DD; '' quando a venda não tem data. */
  dia: string
  ts: number
  valor: number
  valida: boolean
  curso: string
  campanha: string
}

/** Dia da venda; as antigas, sem o momento exato, têm só a data digitada (dd/mm/aaaa). */
function diaDe(compra: Purchase): string {
  const digitada = compra.createdAt ? null : String(compra.data ?? '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  return digitada ? `${digitada[3]}-${digitada[2].padStart(2, '0')}-${digitada[1].padStart(2, '0')}` : diaDaVenda(compra)
}

function paraVenda(compra: Purchase, i: number): Venda {
  const dia = diaDe(compra)
  const ts = new Date(compra.createdAt ?? (dia ? `${dia}T12:00:00` : '')).getTime()
  return {
    id: compra.id || `${compra.email}-${i}`,
    compra,
    dia,
    ts: Number.isFinite(ts) ? ts : 0,
    valor: typeof compra.valor === 'number' ? compra.valor : 0,
    valida: vendaValida(compra),
    curso: String(compra.curso ?? '').trim() || SEM_NOME,
    campanha: origemDaVenda(compra.campanha),
  }
}

const somar = (vendas: Venda[]) => vendas.reduce((total, venda) => total + venda.valor, 0)

function hojeLocal(): string {
  return diaDaVenda({ createdAt: new Date().toISOString() })
}

/** Quem mais vende (cursos ou campanhas). Tocar numa linha filtra a tela por ela; tocar de novo desfaz. */
function Ranking({ titulo, vendas, campo, ativo, cor, onAtivo }: { titulo: string; vendas: Venda[]; campo: Campo; ativo: string; cor: string; onAtivo: (nome: string) => void }) {
  const [todas, setTodas] = useState(false)
  const linhas = useMemo(() => {
    const grupos = new Map<string, { nome: string; total: number; receita: number }>()
    for (const venda of vendas) {
      const linha = grupos.get(venda[campo]) ?? { nome: venda[campo], total: 0, receita: 0 }
      linha.total += 1
      linha.receita += venda.valor
      grupos.set(linha.nome, linha)
    }
    return [...grupos.values()].sort((a, b) => b.receita - a.receita || b.total - a.total)
  }, [vendas, campo])
  const maior = Math.max(1, ...linhas.map((linha) => linha.receita))

  return (
    <section className="wg-card wg-2" aria-label={titulo}>
      <div className="wg-head">
        <h3 className="wg-titulo">{titulo}</h3>
        {linhas.length > NO_RANKING && (
          <button type="button" className="ini-link" aria-expanded={todas} onClick={() => setTodas(!todas)}>
            {todas ? 'Ver menos' : 'Ver todas'}
          </button>
        )}
      </div>
      {linhas.length ? (
        <ul className="wg-lista cp-ranking" style={{ '--cor': cor } as CSSProperties}>
          {linhas.slice(0, todas ? undefined : NO_RANKING).map((linha) => (
            <li key={linha.nome}>
              <button type="button" aria-pressed={ativo === linha.nome} title={linha.nome} onClick={() => onAtivo(ativo === linha.nome ? '' : linha.nome)}>
                <span className="wg-nome">
                  {linha.nome}
                  <small>
                    {formatNumber(linha.total)} {linha.total === 1 ? 'venda' : 'vendas'}
                  </small>
                  <i className="wg-barra" data-sensivel style={{ width: `${(linha.receita / maior) * 100}%` }} aria-hidden />
                </span>
                <b data-sensivel>{linha.receita ? formatCurrency(linha.receita) : '—'}</b>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="wg-vazio">Nenhuma venda neste período.</p>
      )}
    </section>
  )
}

/** Compras: quanto entrou no período, o que vendeu e quem comprou. */
export default function PurchasesPage() {
  const navigate = useNavigate()
  const admin = isAdmin(useAuthStore((state) => state.user))
  const [periodo, setPeriodo] = useState<Periodo>('30d')
  const [curso, setCurso] = useState('')
  const [campanha, setCampanha] = useState('')
  const [soCanceladas, setSoCanceladas] = useState(false)
  const [busca, setBusca] = useState('')
  const termo = useDeferredValue(busca.trim().toLowerCase())
  const [ordem, setOrdem] = useState<Ordem>('recentes')
  const [visiveis, setVisiveis] = useState(POR_VEZ)
  const [aberta, setAberta] = useState<Purchase | null>(null)

  const comprasQuery = useQuery({ queryKey: ['purchases'], queryFn: fetchPurchases, retry: false })
  const recuperacaoQuery = useQuery({ queryKey: ['recuperacao'], queryFn: () => fetchRecuperacao(), retry: false })
  // Os cadastros do site só são buscados quando alguém abre uma venda (a janela mostra de onde a pessoa veio).
  const leadsQuery = useQuery({ queryKey: ['leads'], queryFn: fetchLeads, enabled: Boolean(aberta), retry: false })

  const carregando = comprasQuery.isLoading
  const erro = comprasQuery.error as Error | null
  const vendas = useMemo(() => (comprasQuery.data ?? []).map(paraVenda), [comprasQuery.data])

  const recorte = useMemo(() => {
    const hoje = hojeLocal()
    const desde = periodo === 'tudo' ? '' : somarDias(hoje, 1 - DIAS[periodo])
    const antes = desde ? periodoAnterior(desde, hoje) : null
    const doPeriodo = vendas.filter((v) => !desde || (v.dia >= desde && v.dia <= hoje))
    const passa = (v: Venda) => (!curso || v.curso === curso) && (!campanha || v.campanha === campanha)
    const escolhidas = doPeriodo.filter(passa)
    const validas = escolhidas.filter((v) => v.valida)

    // Um dia só não forma curva: aí o gráfico mostra os 7 dias que terminam nele. Em "Tudo", um ponto por mês.
    const pontos = new Map<string, { receita: number; vendas: number }>()
    const doGrafico = periodo === 'hoje' ? vendas.filter((v) => v.valida && passa(v)) : validas
    if (periodo === 'tudo') {
      const primeiro = doGrafico.reduce((menor, v) => (v.dia && v.dia < menor ? v.dia : menor), hoje)
      for (let mes = `${primeiro.slice(0, 7)}-01`; mes <= hoje; mes = `${somarDias(mes, 32).slice(0, 7)}-01`) pontos.set(mes, { receita: 0, vendas: 0 })
    } else {
      for (let dia = periodo === 'hoje' ? somarDias(hoje, -6) : desde; dia <= hoje; dia = somarDias(dia, 1)) pontos.set(dia, { receita: 0, vendas: 0 })
    }
    for (const v of doGrafico) {
      const ponto = pontos.get(periodo === 'tudo' ? `${v.dia.slice(0, 7)}-01` : v.dia)
      if (!ponto) continue
      ponto.receita += v.valor
      ponto.vendas += 1
    }

    const comValor = validas.filter((v) => v.valor > 0).length
    return {
      escolhidas,
      validas,
      anteriores: antes ? vendas.filter((v) => v.valida && passa(v) && v.dia >= antes.since && v.dia <= antes.until) : null,
      // Cada ranking ignora o próprio filtro, para dar para trocar de um nome para outro.
      porCurso: doPeriodo.filter((v) => v.valida && (!campanha || v.campanha === campanha)),
      porCampanha: doPeriodo.filter((v) => v.valida && (!curso || v.curso === curso)),
      receita: somar(validas),
      ticket: comValor ? somar(validas) / comValor : null,
      semValor: validas.length - comValor,
      canceladas: escolhidas.length - validas.length,
      serie: [...pontos].map(([date, ponto]) => ({ date, ...ponto })),
    }
  }, [vendas, periodo, curso, campanha])

  const lista = useMemo(() => {
    const digitos = termo.replace(/\D/g, '')
    const filtradas = recorte.escolhidas.filter(({ compra, valida, curso: c, campanha: origem }) => {
      if (soCanceladas && valida) return false
      if (!termo) return true
      if (digitos.length >= 4 && String(compra.telefone ?? '').replace(/\D/g, '').includes(digitos)) return true
      return [compra.nome, compra.email, c, origem, compra.campanha].some((valor) => valor?.toLowerCase().includes(termo))
    })
    const compara: Record<Ordem, (a: Venda, b: Venda) => number> = {
      recentes: (a, b) => b.ts - a.ts,
      valor: (a, b) => b.valor - a.valor || b.ts - a.ts,
      nome: (a, b) => (a.compra.nome || 'zzz').localeCompare(b.compra.nome || 'zzz', 'pt-BR'),
    }
    return filtradas.sort(compara[ordem])
  }, [recorte, soCanceladas, termo, ordem])

  const motivos = recuperacaoQuery.data?.resumo.porMotivo
  const quase = motivos ? motivos.pix_boleto.abertos + motivos.abandono.abertos : null
  const anterior = recorte.anteriores
  const receitaAntes = anterior ? somar(anterior) : null
  const comValorAntes = anterior?.filter((v) => v.valor > 0).length ?? 0
  const filtrando = Boolean(curso || campanha || soCanceladas || termo)

  // As canceladas aparecem na lista, mas não contam nos cartões: a frase diz quantas são, para os números baterem.
  const canceladasNaLista = lista.filter((v) => !v.valida).length
  const textoCanceladas = `${formatNumber(canceladasNaLista)} ${canceladasNaLista === 1 ? 'cancelada' : 'canceladas'}`
  const aprovadas = lista.length - canceladasNaLista
  const resumoDaLista = soCanceladas
    ? textoCanceladas
    : `${formatNumber(aprovadas)} ${aprovadas === 1 ? 'venda' : 'vendas'}${canceladasNaLista ? ` e ${textoCanceladas}` : ''}`

  /** Todo filtro volta a lista para o começo. */
  function filtrar(mudanca: () => void) {
    mudanca()
    setVisiveis(POR_VEZ)
  }

  function limpar() {
    filtrar(() => {
      setCurso('')
      setCampanha('')
      setSoCanceladas(false)
      setBusca('')
    })
  }

  function exportar() {
    exportCsv(
      'compras.csv',
      ['Nome', 'Email', 'Telefone', 'Curso', 'Origem', 'Data', 'Valor', 'Status'],
      lista.map(({ compra, valida, campanha: origem }) => [compra.nome, compra.email, compra.telefone, compra.curso, origem, compra.data, compra.valor ?? '', valida ? 'Ativo' : 'Cancelado']),
    )
  }

  return (
    <div className="ct-pagina">
      <div className="ini-controles ct-controles">
        <Segmentado rotulo="Período das vendas" opcoes={PERIODOS} valor={periodo} onChange={(valor) => filtrar(() => setPeriodo(valor))} />
        {(curso || campanha) && (
          <button type="button" className="pc-conta pc-cal-on" title="Tirar o filtro" onClick={() => filtrar(() => (setCurso(''), setCampanha('')))}>
            <span className="pc-conta-nome">{[curso, campanha].filter(Boolean).join(' · ')}</span>
            <i className="fa-solid fa-xmark" aria-hidden />
          </button>
        )}
      </div>

      {erro && <p className="wg-card ini-aviso">{erro.message === 'SESSION_EXPIRED' ? 'Sua sessão expirou. Faça login novamente.' : erro.message}</p>}

      {!erro && (
        <>
          <section className="ini-resumo" aria-label="Resumo das vendas">
            <ResumoTile
              label="Receita"
              icon="saco"
              cor="#2ea44f"
              className="ini-tile-g"
              value={formatCurrency(recorte.receita)}
              sub={periodo === 'tudo' ? 'desde o começo' : undefined}
              delta={variacao(recorte.receita, receitaAntes)}
              grafico={recorte.serie.length > 1 ? <ReceitaGrafico data={recorte.serie} porMes={periodo === 'tudo'} /> : undefined}
              loading={carregando}
              hint="Vendas aprovadas no período, sem as canceladas."
            />
            <ResumoTile
              label="Vendas"
              icon="cart"
              cor="#2a7fff"
              value={formatNumber(recorte.validas.length)}
              delta={variacao(recorte.validas.length, anterior ? anterior.length : null)}
              grafico={<MiniBarras valores={recorte.serie.map((ponto) => ponto.vendas)} cor="#2a7fff" />}
              loading={carregando}
              hint="Quantas vendas foram aprovadas no período."
            />
            <ResumoTile
              label="Ticket médio"
              icon="etiqueta"
              cor="#ff375f"
              value={recorte.ticket != null ? formatCurrency(recorte.ticket) : '—'}
              sub={recorte.semValor ? `${formatNumber(recorte.semValor)} sem valor` : undefined}
              delta={recorte.ticket != null && comValorAntes ? variacao(recorte.ticket, (receitaAntes ?? 0) / comValorAntes) : null}
              grafico={<MiniBarras valores={recorte.serie.map((ponto) => (ponto.vendas ? ponto.receita / ponto.vendas : 0))} cor="#ff375f" />}
              loading={carregando}
              hint="Quanto cada venda rende, em média."
            />
            <ResumoTile
              label="Canceladas"
              icon="cancelado"
              cor="#8e8e93"
              value={formatNumber(recorte.canceladas)}
              sub={soCanceladas ? 'mostrando só elas' : 'toque para ver quais'}
              delta={null}
              ativo={soCanceladas}
              onClick={() => filtrar(() => setSoCanceladas(!soCanceladas))}
              loading={carregando}
              hint="Vendas do período que foram canceladas ou reembolsadas."
            />
            <ResumoTile
              label="Quase compraram"
              icon="cartback"
              cor="#ff9500"
              value={quase != null ? formatNumber(quase) : '—'}
              sub="chamar em Recuperar"
              delta={null}
              to="/recuperacao"
              loading={recuperacaoQuery.isLoading}
              hint="Pix sem pagar e carrinhos abandonados em aberto, de qualquer período. Abre Recuperar."
            />
          </section>

          {!carregando && (
            <div className="wg">
              <Ranking titulo="Cursos" campo="curso" vendas={recorte.porCurso} ativo={curso} cor="linear-gradient(90deg, #ff9500, #ffc933)" onAtivo={(nome) => filtrar(() => setCurso(nome))} />
              <Ranking titulo="De onde vieram" campo="campanha" vendas={recorte.porCampanha} ativo={campanha} cor="linear-gradient(90deg, #2a7fff, #64d2ff)" onAtivo={(nome) => filtrar(() => setCampanha(nome))} />
            </div>
          )}

          <section className="wg-card ct-lista" aria-label="Lista de vendas">
            <div className="ct-topo">
              <label className="ct-busca">
                <i className="fa-solid fa-magnifying-glass" aria-hidden />
                <input type="search" value={busca} placeholder="Nome, e-mail, curso ou origem" aria-label="Buscar venda" onChange={(evento) => filtrar(() => setBusca(evento.target.value))} />
              </label>
              <Popover rotulo="Ordenar e baixar" className="pc-cal" botao={<i className="fa-solid fa-sliders" aria-hidden />}>
                {(fechar) => {
                  const fazer = (acao: () => void) => () => {
                    acao()
                    fechar()
                  }
                  return (
                    <>
                      <div className="pop-grupo">
                        {ORDENS.map((item) => (
                          <PopoverItem key={item.id} ativo={ordem === item.id} onClick={fazer(() => filtrar(() => setOrdem(item.id)))}>
                            {item.rotulo}
                          </PopoverItem>
                        ))}
                      </div>
                      <div className="pop-grupo">
                        {admin && (
                          <PopoverItem onClick={fazer(() => navigate('/registros?avancado=1&ver=compras'))}>
                            <i className="fa-solid fa-chart-line" aria-hidden /> Modo avançado
                          </PopoverItem>
                        )}
                        <PopoverItem disabled={!lista.length} onClick={fazer(exportar)}>
                          <i className="fa-solid fa-download" aria-hidden /> Baixar planilha
                        </PopoverItem>
                      </div>
                    </>
                  )
                }}
              </Popover>
            </div>

            <p className="ct-conta" aria-live="polite">
              {carregando ? 'Carregando…' : resumoDaLista}
              {filtrando && (
                <button type="button" className="ini-link" onClick={limpar}>
                  Limpar
                </button>
              )}
            </p>

            {carregando ? (
              <div className="ct-skel" aria-hidden>
                {Array.from({ length: 7 }, (_, i) => (
                  <span key={i} className="skeleton" />
                ))}
              </div>
            ) : (
              <ul className="ct-linhas">
                {lista.slice(0, visiveis).map(({ id, compra, valida, ts, curso: c, campanha: origem }) => {
                  const zap = whatsappDe(compra.telefone ?? '')
                  return (
                    <ContatoLinha
                      key={id}
                      nome={compra.nome ?? ''}
                      contato={compra.email || compra.telefone || ''}
                      selo={valida ? null : { texto: 'Cancelada', tom: 'ruim' }}
                      sub={[c, origem === SEM_NOME ? '' : origem].filter(Boolean).join(' · ')}
                      lado={<b data-sensivel>{typeof compra.valor === 'number' ? formatCurrency(compra.valor) : '—'}</b>}
                      ladoSub={ts ? dataRelativa(ts) : compra.data}
                      whatsapp={zap && `https://wa.me/${zap}`}
                      onAbrir={() => setAberta(compra)}
                    />
                  )
                })}
              </ul>
            )}
            {!carregando && !lista.length && <p className="wg-vazio">{filtrando ? 'Nenhuma venda com esses filtros.' : 'Nenhuma venda neste período.'}</p>}
            {lista.length > visiveis && (
              <button type="button" className="ct-mais" onClick={() => setVisiveis(visiveis + POR_VEZ)}>
                Mostrar mais
              </button>
            )}
          </section>
        </>
      )}

      {aberta && (
        <PurchaseModal
          purchase={aberta}
          purchases={comprasQuery.data ?? []}
          leads={leadsQuery.data}
          leadsError={leadsQuery.isError}
          onClose={() => setAberta(null)}
          onSelect={setAberta}
        />
      )}
    </div>
  )
}

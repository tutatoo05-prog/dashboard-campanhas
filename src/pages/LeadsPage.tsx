import { useDeferredValue, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ContatoLinha, type Selo } from '@/components/contatos/ContatoLinha.tsx'
import { FaixaFiltros, type ItemFaixa } from '@/components/contatos/FaixaFiltros.tsx'
import { PessoaDetalhe } from '@/components/contatos/PessoaDetalhe.tsx'
import { SeletorProjeto } from '@/components/contatos/SeletorProjeto.tsx'
import { textoDoErro, useContatos } from '@/components/contatos/useContatos.ts'
import { FiltroRegras } from '@/components/filtros/FiltroRegras.tsx'
import { LeadDrawer } from '@/components/leads/LeadDrawer.tsx'
import { CONTATO_ROTULO } from '@/components/leads/RecuperacaoDrawer.tsx'
import { ExportCsvModal } from '@/components/registros/ExportCsvModal.tsx'
import { Popover, PopoverItem } from '@/components/ui/Popover.tsx'
import { Segmentado } from '@/components/ui/Segmentado.tsx'
import { porProjeto, rotuloProjeto, type Contato, type SituacaoPessoa } from '@/lib/contatos.ts'
import { aplicarRegras, type Regra } from '@/lib/filtros.ts'
import { formatNumber } from '@/lib/format.ts'
import { dataRelativa, inicioDoPeriodo, notasPorChave, whatsappDe, type Periodo } from '@/lib/leadsAnalytics.ts'
import type { RegistroAgrupado } from '@/lib/mergeRegistros.ts'
import { isAdmin } from '@/lib/roles.ts'
import { fetchLeadNotas } from '@/services/leadService.ts'
import { useAuthStore } from '@/store/authStore.ts'

const POR_VEZ = 30

type Ordem = 'recentes' | 'interesse' | 'nome'

const ORDENS: { id: Ordem; rotulo: string }[] = [
  { id: 'recentes', rotulo: 'Mais recentes' },
  { id: 'interesse', rotulo: 'Mais interessados' },
  { id: 'nome', rotulo: 'Nome, de A a Z' },
]

const PERIODOS: { id: Periodo; label: string }[] = [
  { id: 'hoje', label: 'Hoje' },
  { id: '7d', label: '7 dias' },
  { id: '30d', label: '30 dias' },
  { id: 'tudo', label: 'Tudo' },
]

const SELOS: Record<SituacaoPessoa, Selo | null> = {
  aluno: { texto: 'Aluno', tom: 'bom' },
  quente: { texto: 'Quente', tom: 'quente' },
  novo: { texto: 'Novo', tom: 'novo' },
  cadastro: null,
}

/** "Essentials Live e mais 1 · Instagram" */
function deOndeVeio({ projetos, pessoa }: Contato): string {
  const projeto = projetos.length ? rotuloProjeto(projetos[0]) + (projetos.length > 1 ? ` e mais ${projetos.length - 1}` : '') : pessoa.produto || 'Hotmart'
  return [projeto, /sem rastre/i.test(pessoa.canal) ? '' : pessoa.canal].filter(Boolean).join(' · ')
}

/** Contatos › Pessoas: todo mundo que já passou por aqui, uma linha por pessoa. */
export default function LeadsPage() {
  const admin = isAdmin(useAuthStore((state) => state.user))
  const { contatos, registros, carregando, erro, parcial } = useContatos()
  const notasQuery = useQuery({ queryKey: ['lead-notas'], queryFn: fetchLeadNotas, retry: false })
  const notas = useMemo(() => notasPorChave(notasQuery.data ?? []), [notasQuery.data])

  const [periodo, setPeriodo] = useState<Periodo>('tudo')
  const [projeto, setProjeto] = useState('')
  const [situacao, setSituacao] = useState<SituacaoPessoa | ''>('')
  const [busca, setBusca] = useState('')
  const termo = useDeferredValue(busca.trim().toLowerCase())
  const [ordem, setOrdem] = useState<Ordem>('recentes')
  const [regras, setRegras] = useState<Regra[]>([])
  const [maisFiltros, setMaisFiltros] = useState(false)
  const [visiveis, setVisiveis] = useState(POR_VEZ)
  const [aberto, setAberto] = useState<Contato | null>(null)
  const [historico, setHistorico] = useState<RegistroAgrupado | null>(null)
  const [exportando, setExportando] = useState(false)

  const grupos = useMemo(() => porProjeto(contatos), [contatos])
  const recorte = useMemo(() => {
    const inicio = inicioDoPeriodo(periodo)
    return contatos.filter((c) => c.ultima >= inicio && (!projeto || c.projetos.includes(projeto)))
  }, [contatos, periodo, projeto])
  const pessoasDoRecorte = useMemo(() => recorte.map((c) => c.pessoa), [recorte])

  const faixa = useMemo<ItemFaixa<SituacaoPessoa>[]>(() => {
    const conta = (id: SituacaoPessoa) => recorte.filter((c) => c.situacao === id).length
    return [
      { id: 'quente', label: 'Quentes', sub: 'quase compraram', valor: conta('quente'), icon: 'chama', cor: '#ff9500' },
      { id: 'novo', label: 'Novos', sub: 'últimas 24 horas', valor: conta('novo'), icon: 'estrelas', cor: '#2a7fff' },
      { id: 'aluno', label: 'Alunos', sub: 'já compraram', valor: conta('aluno'), icon: 'formado', cor: '#30b457' },
      { id: 'cadastro', label: 'Só cadastro', sub: 'sem sinal de compra', valor: conta('cadastro'), icon: 'ficha', cor: '#8e8e93' },
    ]
  }, [recorte])

  const lista = useMemo(() => {
    const digitos = termo.replace(/\D/g, '')
    const passaRegras = regras.length ? new Set(aplicarRegras(pessoasDoRecorte, regras)) : null
    const filtrados = recorte.filter(({ situacao: s, pessoa }) => {
      if (situacao && s !== situacao) return false
      if (passaRegras && !passaRegras.has(pessoa)) return false
      if (!termo) return true
      if (digitos.length >= 4 && pessoa.telefone.replace(/\D/g, '').includes(digitos)) return true
      return [pessoa.nome, pessoa.email, pessoa.campanha, pessoa.criativo].some((valor) => valor?.toLowerCase().includes(termo))
    })
    const compara: Record<Ordem, (a: Contato, b: Contato) => number> = {
      recentes: (a, b) => b.ultima - a.ultima,
      interesse: (a, b) => (b.rico?.score ?? 0) - (a.rico?.score ?? 0) || b.ultima - a.ultima,
      nome: (a, b) => (a.pessoa.nome || 'zzz').localeCompare(b.pessoa.nome || 'zzz', 'pt-BR'),
    }
    return filtrados.sort(compara[ordem])
  }, [recorte, pessoasDoRecorte, situacao, termo, regras, ordem])

  const filtrando = Boolean(projeto || situacao || termo || regras.length || periodo !== 'tudo')

  /** Todo filtro volta a lista para o começo. */
  function filtrar(mudanca: () => void) {
    mudanca()
    setVisiveis(POR_VEZ)
  }

  function limpar() {
    filtrar(() => {
      setProjeto('')
      setSituacao('')
      setBusca('')
      setRegras([])
      setMaisFiltros(false)
      setPeriodo('tudo')
    })
  }

  const notaDe = (contato: Contato | undefined) => (contato?.rico?.lead.chave ? notas.get(contato.rico.lead.chave) : undefined)
  const notaDaPessoa = useMemo(
    () => new Map(exportando ? lista.map((c) => [c.pessoa, c.rico?.lead.chave ? notas.get(c.rico.lead.chave) : undefined]) : []),
    [exportando, lista, notas],
  )

  return (
    <div className="ct-pagina">
      <div className="ini-controles ct-controles">
        <Segmentado rotulo="Último contato" opcoes={PERIODOS} valor={periodo} onChange={(valor) => filtrar(() => setPeriodo(valor))} />
        <SeletorProjeto grupos={grupos} projeto={projeto} onProjeto={(valor) => filtrar(() => setProjeto(valor))} />
      </div>

      {erro && <p className="wg-card ini-aviso">{textoDoErro(erro)}</p>}
      {parcial && <p className="wg-card ini-aviso">Não consegui ler a base completa agora. Mostrando só quem se cadastrou pelo site.</p>}

      {!erro && (
        <>
          <FaixaFiltros rotulo="Filtrar por situação" itens={faixa} ativo={situacao} onAtivo={(id) => filtrar(() => setSituacao(id))} />

          <section className="wg-card ct-lista" aria-label="Lista de pessoas">
            <div className="ct-topo">
              <label className="ct-busca">
                <i className="fa-solid fa-magnifying-glass" aria-hidden />
                <input type="search" value={busca} placeholder="Nome, e-mail, telefone ou campanha" aria-label="Buscar pessoa" onChange={(evento) => filtrar(() => setBusca(evento.target.value))} />
              </label>
              <Popover rotulo="Ordenar, filtrar e baixar" className={`pc-cal ${regras.length ? 'pc-cal-on' : ''}`} botao={<i className="fa-solid fa-sliders" aria-hidden />}>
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
                        <PopoverItem onClick={fazer(() => setMaisFiltros(true))}>
                          <i className="fa-solid fa-filter" aria-hidden /> Mais filtros
                        </PopoverItem>
                        <PopoverItem disabled={!lista.length} onClick={fazer(() => setExportando(true))}>
                          <i className="fa-solid fa-download" aria-hidden /> Baixar planilha
                        </PopoverItem>
                      </div>
                    </>
                  )
                }}
              </Popover>
            </div>

            {(maisFiltros || regras.length > 0) && (
              <div className="ct-regras">
                <FiltroRegras layout="linha" pessoas={pessoasDoRecorte} regras={regras} onChange={(novas) => filtrar(() => setRegras(novas))} />
              </div>
            )}

            <p className="ct-conta" aria-live="polite">
              {carregando ? 'Carregando…' : `${formatNumber(lista.length)} ${lista.length === 1 ? 'pessoa' : 'pessoas'}`}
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
                {lista.slice(0, visiveis).map((contato) => {
                  const { pessoa } = contato
                  const nota = notaDe(contato)
                  const zap = whatsappDe(pessoa.telefone)
                  return (
                    <ContatoLinha
                      key={contato.id}
                      nome={pessoa.nome}
                      contato={pessoa.email || pessoa.telefone}
                      selo={SELOS[contato.situacao]}
                      sub={deOndeVeio(contato)}
                      lado={dataRelativa(contato.ultima)}
                      ladoSub={nota && nota.situacao !== 'novo' ? CONTATO_ROTULO[nota.situacao] : undefined}
                      whatsapp={zap && `https://wa.me/${zap}`}
                      onAbrir={() => (contato.rico ? setAberto(contato) : setHistorico(pessoa))}
                    />
                  )
                })}
              </ul>
            )}
            {!carregando && !lista.length && <p className="wg-vazio">{filtrando ? 'Ninguém com esses filtros.' : 'Ninguém se cadastrou ainda.'}</p>}
            {lista.length > visiveis && (
              <button type="button" className="ct-mais" onClick={() => setVisiveis(visiveis + POR_VEZ)}>
                Mostrar mais
              </button>
            )}
          </section>
        </>
      )}

      {aberto?.rico && (
        <LeadDrawer
          key={aberto.id}
          rico={aberto.rico}
          pessoa={aberto.pessoa}
          nota={notaDe(aberto)}
          podeEditar={admin}
          carregandoHistorico={registros.isLoading}
          onClose={() => setAberto(null)}
          onTimeline={() => {
            setHistorico(aberto.pessoa)
            setAberto(null)
          }}
        />
      )}
      {historico && <PessoaDetalhe pessoa={historico} onClose={() => setHistorico(null)} />}
      {exportando && <ExportCsvModal filename="pessoas.csv" records={lista.map((c) => c.pessoa)} notaDe={(pessoa) => notaDaPessoa.get(pessoa)} onClose={() => setExportando(false)} />}
    </div>
  )
}

import { useDeferredValue, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ContatoLinha, type Selo } from '@/components/contatos/ContatoLinha.tsx'
import { FaixaFiltros, type ItemFaixa } from '@/components/contatos/FaixaFiltros.tsx'
import { CONTATO_ROTULO, MOTIVO_ROTULO, RecuperacaoDrawer, mensagemDeRecuperacao } from '@/components/leads/RecuperacaoDrawer.tsx'
import { ModoAvancado } from '@/components/registros/ModoAvancado.tsx'
import { Popover, PopoverItem } from '@/components/ui/Popover.tsx'
import { Segmentado } from '@/components/ui/Segmentado.tsx'
import { exportCsv } from '@/lib/csv.ts'
import { formatCurrency, formatNumber } from '@/lib/format.ts'
import { dataRelativa, notasPorChave, whatsappDe } from '@/lib/leadsAnalytics.ts'
import { fetchLeadNotas, saveLeadNota } from '@/services/leadService.ts'
import { fetchRecuperacao, type CasoRecuperacao, type MotivoRecuperacao } from '@/services/recuperacaoService.ts'
import type { LeadNota, SituacaoContato } from '@/types'

const POR_VEZ = 30

type Etapa = 'chamar' | 'chamados' | 'recuperados'
type Ordem = 'recentes' | 'valor' | 'parados'

const MOTIVOS: { id: MotivoRecuperacao; label: string; icon: string; cor: string; tom: Selo['tom'] }[] = [
  { id: 'pix_boleto', label: 'Pix não pago', icon: 'pix', cor: '#2a7fff', tom: 'novo' },
  { id: 'abandono', label: 'Carrinho abandonado', icon: 'cartback', cor: '#ff9500', tom: 'quente' },
  { id: 'cancelamento', label: 'Cancelou ou atrasou', icon: 'cancelado', cor: '#8e8e93', tom: 'neutro' },
  { id: 'reembolso', label: 'Pediu reembolso', icon: 'devolver', cor: '#ff3b30', tom: 'ruim' },
]
const MOTIVO = new Map(MOTIVOS.map((item) => [item.id, item]))

const ORDENS: { id: Ordem; rotulo: string }[] = [
  { id: 'recentes', rotulo: 'Mais recentes' },
  { id: 'valor', rotulo: 'Maior valor' },
  { id: 'parados', rotulo: 'Esperando há mais tempo' },
]

const ETAPAS: { id: Etapa; label: string; vazio: string }[] = [
  { id: 'chamar', label: 'Para chamar', vazio: 'Ninguém esperando. Tudo chamado!' },
  { id: 'chamados', label: 'Já chamei', vazio: 'Quem você chamar no WhatsApp aparece aqui.' },
  { id: 'recuperados', label: 'Recuperados', vazio: 'Ninguém recuperado ainda.' },
]

/** Contatos › Recuperar: a fila de quem quase comprou (ou saiu), com a mensagem pronta. */
export default function RecuperacaoPage() {
  const queryClient = useQueryClient()
  const [params] = useSearchParams()
  const motivoDoEndereco = params.get('motivo') as MotivoRecuperacao | null
  const [etapa, setEtapa] = useState<Etapa>('chamar')
  const [motivo, setMotivo] = useState<MotivoRecuperacao | ''>(motivoDoEndereco && MOTIVO.has(motivoDoEndereco) ? motivoDoEndereco : '')
  const [pagina, setPagina] = useState('')
  const [ordem, setOrdem] = useState<Ordem>('recentes')
  const [busca, setBusca] = useState('')
  const termo = useDeferredValue(busca.trim().toLowerCase())
  const [visiveis, setVisiveis] = useState(POR_VEZ)
  const [abertoId, setAbertoId] = useState<string | null>(null)

  const dados = useQuery({ queryKey: ['recuperacao'], queryFn: () => fetchRecuperacao() })
  const atualizar = useMutation({ mutationFn: () => fetchRecuperacao(true), onSuccess: (novo) => queryClient.setQueryData(['recuperacao'], novo) })
  const notasQuery = useQuery({ queryKey: ['lead-notas'], queryFn: fetchLeadNotas })
  const notas = useMemo(() => notasPorChave(notasQuery.data ?? []), [notasQuery.data])
  const casos = useMemo(() => dados.data?.casos ?? [], [dados.data])
  const carregando = dados.isLoading || notasQuery.isLoading

  // Abrir a conversa já tira a pessoa da fila (a mesma regra da ficha); a equipe pode trocar depois.
  const marcar = useMutation({
    mutationFn: (chave: string) => {
      const nota = notas.get(chave)
      return saveLeadNota({ chave, nota: nota?.nota ?? '', situacao: 'chamado', tags: nota?.tags ?? [] })
    },
    onSuccess: (salva) => queryClient.setQueryData<LeadNota[]>(['lead-notas'], (atual = []) => [...atual.filter((n) => n.chave !== salva.chave), salva]),
  })

  const porEtapa = useMemo(() => {
    const grupos: Record<Etapa, CasoRecuperacao[]> = { chamar: [], chamados: [], recuperados: [] }
    for (const caso of casos) {
      if (caso.estadoCaso === 'recuperado') grupos.recuperados.push(caso)
      else grupos[(notas.get(caso.chave)?.situacao ?? 'novo') === 'novo' ? 'chamar' : 'chamados'].push(caso)
    }
    return grupos
  }, [casos, notas])

  // Páginas de venda (Essentials, Live, Membros...): o produto da Hotmart é o mesmo para várias.
  const paginas = useMemo(() => {
    const mapa = new Map<string, { rotulo: string; total: number }>()
    for (const caso of porEtapa[etapa]) {
      if (!caso.pagina) continue
      const item = mapa.get(caso.pagina) ?? { rotulo: caso.paginaRotulo || caso.produto, total: 0 }
      item.total += 1
      mapa.set(caso.pagina, item)
    }
    return [...mapa].sort((a, b) => b[1].total - a[1].total)
  }, [porEtapa, etapa])

  const recorte = useMemo(() => porEtapa[etapa].filter((caso) => !pagina || caso.pagina === pagina), [porEtapa, etapa, pagina])

  const faixa = useMemo<ItemFaixa<MotivoRecuperacao>[]>(
    () =>
      MOTIVOS.map(({ id, label, icon, cor }) => {
        const doMotivo = recorte.filter((caso) => caso.motivo === id)
        return { id, label, icon, cor, valor: doMotivo.length, sensivel: true, sub: formatCurrency(doMotivo.reduce((soma, caso) => soma + (caso.valor ?? 0), 0)) }
      }),
    [recorte],
  )

  const lista = useMemo(() => {
    const compara: Record<Ordem, (a: CasoRecuperacao, b: CasoRecuperacao) => number> = {
      recentes: (a, b) => b.data.localeCompare(a.data),
      valor: (a, b) => (b.valor ?? 0) - (a.valor ?? 0),
      parados: (a, b) => b.diasParado - a.diasParado,
    }
    return recorte
      .filter((caso) => {
        if (motivo && caso.motivo !== motivo) return false
        return !termo || [caso.nome, caso.email, caso.telefone, caso.produto, caso.paginaRotulo, caso.campanha, caso.lead?.campanha].some((valor) => String(valor ?? '').toLowerCase().includes(termo))
      })
      .sort(compara[ordem])
  }, [recorte, motivo, termo, ordem])

  const valorDaLista = lista.reduce((soma, caso) => soma + (caso.valor ?? 0), 0)
  const aberto = abertoId ? (casos.find((caso) => caso.id === abertoId) ?? null) : null
  const erro = dados.error as Error | null
  const filtrando = Boolean(motivo || pagina || termo)

  function filtrar(mudanca: () => void) {
    mudanca()
    setVisiveis(POR_VEZ)
  }

  function exportar() {
    exportCsv(
      'recuperacao.csv',
      ['Nome', 'Email', 'Telefone', 'Motivo', 'Situação', 'Página', 'Produto', 'Valor', 'Pagamento', 'Data', 'Dias parado', 'Já comprou', 'Campanha do lead', 'Contato', 'Etiquetas', 'Anotação'],
      lista.map((c) => {
        const n = notas.get(c.chave)
        const contato: SituacaoContato = n?.situacao ?? 'novo'
        return [
          c.nome,
          c.email,
          c.telefone,
          MOTIVO_ROTULO[c.motivo],
          c.rotulo,
          c.paginaRotulo,
          c.produto,
          c.valor ?? '',
          c.pagamento,
          new Date(c.data).toLocaleString('pt-BR'),
          c.diasParado,
          c.jaComprou.join(' | '),
          c.lead?.campanha ?? '',
          CONTATO_ROTULO[contato],
          n?.tags.join(' | ') ?? '',
          n?.nota ?? '',
        ]
      }),
    )
  }

  return (
    <div className="ct-pagina">
      <div className="ini-controles ct-controles">
        <Segmentado
          rotulo="Etapa"
          opcoes={ETAPAS.map(({ id, label }) => ({
            id,
            label: (
              <>
                {label} {!carregando && <small>{formatNumber(porEtapa[id].length)}</small>}
              </>
            ),
          }))}
          valor={etapa}
          onChange={(valor) =>
            filtrar(() => {
              setEtapa(valor)
              setPagina('')
            })
          }
        />
        <Popover
          rotulo="Escolher a página de venda"
          className={`pc-conta ${pagina ? 'pc-cal-on' : ''}`}
          botao={
            <>
              <span className="pc-conta-nome">{pagina ? (paginas.find(([id]) => id === pagina)?.[1].rotulo ?? 'Página') : 'Todas as páginas'}</span>
              <i className="fa-solid fa-chevron-down pc-seta" aria-hidden />
            </>
          }
        >
          {(fechar) => {
            const escolher = (id: string) => {
              filtrar(() => setPagina(id))
              fechar()
            }
            return (
              <div className="pop-rolar ct-pop">
                <PopoverItem ativo={!pagina} onClick={() => escolher('')}>
                  Todas as páginas
                </PopoverItem>
                {paginas.map(([id, item]) => (
                  <PopoverItem key={id} ativo={id === pagina} nota={formatNumber(item.total)} onClick={() => escolher(id)}>
                    {item.rotulo}
                  </PopoverItem>
                ))}
              </div>
            )
          }}
        </Popover>
        <ModoAvancado visao="recuperar" />
      </div>

      {erro && <p className="wg-card ini-aviso">{erro.message === 'SESSION_EXPIRED' ? 'Sua sessão expirou. Faça login novamente.' : erro.message}</p>}
      {marcar.isError && <p className="wg-card ini-aviso">A conversa abriu, mas não consegui marcar como chamado: {(marcar.error as Error).message}</p>}
      {atualizar.isError && <p className="wg-card ini-aviso">Não consegui atualizar agora: {(atualizar.error as Error).message}</p>}

      {!erro && (
        <>
          <FaixaFiltros rotulo="Filtrar por motivo" itens={faixa} ativo={motivo} onAtivo={(id) => filtrar(() => setMotivo(id))} />

          <section className="wg-card ct-lista" aria-label="Fila de recuperação">
            <div className="ct-topo">
              <label className="ct-busca">
                <i className="fa-solid fa-magnifying-glass" aria-hidden />
                <input type="search" value={busca} placeholder="Nome, e-mail, telefone ou produto" aria-label="Buscar na fila" onChange={(evento) => filtrar(() => setBusca(evento.target.value))} />
              </label>
              <Popover rotulo="Ordenar, atualizar e baixar" className="pc-cal" botao={<i className={`fa-solid ${atualizar.isPending ? 'fa-rotate fa-spin' : 'fa-sliders'}`} aria-hidden />}>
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
                        <PopoverItem disabled={atualizar.isPending} onClick={fazer(() => atualizar.mutate())}>
                          <i className="fa-solid fa-rotate" aria-hidden /> Atualizar agora
                        </PopoverItem>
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
              {carregando ? (
                'Carregando…'
              ) : (
                <span>
                  {formatNumber(lista.length)} {lista.length === 1 ? 'pessoa' : 'pessoas'}
                  {valorDaLista > 0 && (
                    <>
                      {' · '}
                      <b data-sensivel>{formatCurrency(valorDaLista)}</b> {etapa === 'recuperados' ? 'em casos resolvidos' : 'em jogo'}
                    </>
                  )}
                </span>
              )}
              {filtrando && (
                <button
                  type="button"
                  className="ini-link"
                  onClick={() =>
                    filtrar(() => {
                      setMotivo('')
                      setPagina('')
                      setBusca('')
                    })
                  }
                >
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
                {lista.slice(0, visiveis).map((caso) => {
                  const info = MOTIVO.get(caso.motivo)
                  const situacao = notas.get(caso.chave)?.situacao ?? 'novo'
                  const zap = whatsappDe(caso.telefone)
                  return (
                    <ContatoLinha
                      key={caso.id}
                      nome={caso.nome}
                      contato={caso.email || caso.telefone}
                      selo={etapa === 'recuperados' ? { texto: 'Comprou', tom: 'bom' } : { texto: info?.label ?? caso.rotulo, tom: info?.tom ?? 'neutro' }}
                      sub={[caso.paginaRotulo || caso.produto, etapa === 'chamados' ? CONTATO_ROTULO[situacao] : ''].filter(Boolean).join(' · ')}
                      lado={<span data-sensivel>{caso.valor != null ? formatCurrency(caso.valor) : '—'}</span>}
                      ladoSub={dataRelativa(new Date(caso.data).getTime())}
                      whatsapp={zap && `https://wa.me/${zap}?text=${encodeURIComponent(mensagemDeRecuperacao(caso))}`}
                      whatsappTitulo="Chamar no WhatsApp com a mensagem pronta"
                      onWhatsapp={etapa === 'chamar' && caso.chave ? () => marcar.mutate(caso.chave) : undefined}
                      onAbrir={() => setAbertoId(caso.id)}
                    />
                  )
                })}
              </ul>
            )}
            {!carregando && !lista.length && <p className="wg-vazio">{filtrando ? 'Ninguém com esses filtros.' : ETAPAS.find((item) => item.id === etapa)?.vazio}</p>}
            {lista.length > visiveis && (
              <button type="button" className="ct-mais" onClick={() => setVisiveis(visiveis + POR_VEZ)}>
                Mostrar mais
              </button>
            )}
          </section>
        </>
      )}

      {aberto && <RecuperacaoDrawer key={aberto.id} caso={aberto} nota={notas.get(aberto.chave)} onClose={() => setAbertoId(null)} />}
    </div>
  )
}

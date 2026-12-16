import { confirmar } from '@/components/ui/ConfirmDialog.tsx'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { AppIcon } from '@/components/layout/AppIcon.tsx'
import { PAGINAS_VIDEO, VSLS_PRONTAS, versaoDoArquivo, type PaginaVideo } from '@/components/videos/paginas.ts'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  fetchPaginas,
  fetchPlayerConfig,
  savePaginas,
  savePlayerConfig,
  type AnimacaoBotao,
  type FormaBotao,
  type PlayerConfig,
  type PlayerConfigState,
  type PosicaoBotao,
  type TamanhoBotao,
  type VerticalBotao,
} from '@/services/videoService.ts'

/** Onde o player fica publicado (dist-player/ do projeto produtos). É o que as páginas de venda embutem. */
const PLAYER_URL =
  (import.meta.env.DEV && new URLSearchParams(location.search).get('player')) || 'https://tuzinho.academy/produtos/player/'
const PLAYER_ORIGIN = new URL(PLAYER_URL, location.href).origin
const DURACAO_PADRAO = 900

/** Cores prontas: escolher uma muda a barra de progresso e o botão de uma vez (dá para ajustar cada uma depois). */
const PALETA = [
  { nome: 'Laranja', cor: '#ff8a1f' },
  { nome: 'Verde', cor: '#22c55e' },
  { nome: 'Azul', cor: '#2563eb' },
  { nome: 'Vermelho', cor: '#ef4444' },
  { nome: 'Roxo', cor: '#8b5cf6' },
  { nome: 'Branco', cor: '#ffffff' },
]

type Painel = 'video' | 'cta' | 'fim' | 'legenda' | 'estilo' | 'ritmo' | 'comportamento' | 'trava' | 'avancado'

/** Cada item vira um botão embaixo do vídeo; clicar abre as opções dele ao lado (o vídeo continua à vista). */
const ITENS: { id: Painel; icone: string; cor: string; nome: string; titulo: string }[] = [
  { id: 'video', icone: 'play', cor: '#e63946', nome: 'Vídeo', titulo: 'Qual vídeo toca' },
  { id: 'cta', icone: 'cart', cor: '#2ea44f', nome: 'Compra', titulo: 'Botão de compra' },
  { id: 'fim', icone: 'bandeira', cor: '#2a7fff', nome: 'Final', titulo: 'Tela final' },
  { id: 'estilo', icone: 'bottle', cor: '#9b5de5', nome: 'Cores', titulo: 'Cores e estilo' },
  { id: 'ritmo', icone: 'relogio', cor: '#ff9500', nome: 'Barra', titulo: 'Ritmo da barra de progresso' },
  { id: 'legenda', icone: 'scroll', cor: '#2a9d8f', nome: 'Legenda', titulo: 'Legendas (botão CC)' },
  { id: 'comportamento', icone: 'gear', cor: '#8e8e93', nome: 'Regras', titulo: 'O que a pessoa pode fazer' },
  { id: 'trava', icone: 'ampulheta', cor: '#e9b200', nome: 'Trava', titulo: 'Trava ao abrir a página' },
  { id: 'avancado', icone: 'tools', cor: '#8e8e93', nome: 'Avançado', titulo: 'Arquivos e código para colar' },
]

function textoTempo(segundos: number): string {
  if (segundos <= 0) return 'sem trava'
  if (segundos < 60) return `${segundos} s`
  const resto = segundos % 60
  return `${Math.floor(segundos / 60)} min${resto ? ` ${resto} s` : ''}`
}

function iframeCode(video: string, vertical = false): string {
  // padding-top em % conta sobre a largura do PAI: no vertical usamos aspect-ratio (com max-width no mesmo elemento)
  const caixa = vertical ? 'position:relative;max-width:340px;margin:0 auto;aspect-ratio:9/16;background:#000' : 'position:relative;padding-top:56.25%;background:#000'
  return [
    `<div style="${caixa}">`,
    `  <iframe src="${PLAYER_URL}?v=${video}"`,
    '    title="Vídeo" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen',
    '    style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe>',
    '</div>',
  ].join('\n')
}

function formatClock(segundos: number): string {
  const total = Math.max(0, Math.round(segundos))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** Texto escuro sobre cor clara, claro sobre cor escura. */
function textoSobre(cor: string): string {
  const n = parseInt(cor.slice(1), 16)
  const luz = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return luz > 0.6 ? '#15110d' : '#ffffff'
}

function Interruptor({ ligado, onChange, titulo, dica }: { ligado: boolean; onChange: (valor: boolean) => void; titulo: string; dica?: string }) {
  return (
    <div className="pc-row">
      <div className="min-w-0">
        <b className="block text-sm text-zinc-100">{titulo}</b>
        {dica && <span className="block text-xs text-zinc-500">{dica}</span>}
      </div>
      <button type="button" role="switch" aria-checked={ligado} aria-label={titulo} className="ac-sw" onClick={() => onChange(!ligado)} />
    </div>
  )
}

function Opcoes<T extends string>({ valor, opcoes, onChange, rotulo }: { valor: T; opcoes: { v: T; label: string }[]; onChange: (valor: T) => void; rotulo: string }) {
  return (
    <div role="group" aria-label={rotulo}>
      <span className="pc-label">{rotulo}</span>
      <div className="seg">
        {opcoes.map((opcao) => (
          <button key={opcao.v} type="button" className={`seg-btn ${valor === opcao.v ? 'seg-btn-active' : ''}`} aria-pressed={valor === opcao.v} onClick={() => onChange(opcao.v)}>
            {opcao.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function Cor({ rotulo, valor, onChange }: { rotulo: string; valor: string; onChange: (cor: string) => void }) {
  return (
    <label className="pc-cor">
      <input type="color" value={valor} onChange={(e) => onChange(e.target.value)} aria-label={rotulo} />
      <span>
        <b className="block text-sm text-zinc-100">{rotulo}</b>
        <span className="block text-xs uppercase text-zinc-500">{valor}</span>
      </span>
    </label>
  )
}

function Ajuste({ rotulo, unidade, min, max, passo, valor, onChange, dica }: { rotulo: string; unidade: string; min: number; max: number; passo: number; valor: number; onChange: (valor: number) => void; dica?: string }) {
  return (
    <label className="block">
      <span className="pc-label">
        {rotulo} <b className="text-zinc-100">{String(valor).replace('.', ',')}{unidade}</b>
      </span>
      <input type="range" className="pc-range" min={min} max={max} step={passo} value={Math.min(max, Math.max(min, valor))} aria-label={rotulo} onChange={(e) => onChange(Number(e.target.value))} />
      {dica && <span className="block text-xs text-zinc-500">{dica}</span>}
    </label>
  )
}

function Cartao({ id, titulo, destaque, visivel, children }: { id: string; titulo: string; destaque: boolean; visivel: boolean; children: ReactNode }) {
  return (
    <section id={id} className={`pc-card ${destaque ? 'pc-card-destaque' : ''}`} aria-label={titulo} hidden={!visivel}>
      {children}
    </section>
  )
}

interface Props {
  pagina: PaginaVideo
  onPagina: (pagina: PaginaVideo) => void
  /** Números de cada página (id → texto curto), mostrados nas capas do carrossel. */
  numeros: Record<string, string>
}

/** Carrossel com o vídeo de cada página: a do centro é o player de verdade, e o que se muda embaixo aparece nele ao vivo. */
export function PlayerControl({ pagina, onPagina, numeros }: Props) {
  const { video } = pagina
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['player-config', video], queryFn: () => fetchPlayerConfig(video), retry: false })
  const travas = useQuery({ queryKey: ['paginas-config'], queryFn: fetchPaginas, retry: false })
  const estado = query.data
  // O rascunho sabe de que vídeo (ou página) é: trocar de página nunca leva as opções de um vídeo para o outro.
  const [rascunho, setRascunho] = useState<{ video: string; config: PlayerConfig } | null>(null)
  const [rascunhoTrava, setRascunhoTrava] = useState<{ pagina: string; segundos: number } | null>(null)
  const form = rascunho?.video === video ? rascunho.config : (estado?.config ?? null)
  const travaSalva = travas.data?.paginas[pagina.id].config.travaSegundos ?? 0
  const trava = rascunhoTrava?.pagina === pagina.id ? rascunhoTrava.segundos : travaSalva
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'erro'; text: string } | null>(null)
  const [pronto, setPronto] = useState(false)
  const [playerAntigo, setPlayerAntigo] = useState(false)
  const [duracao, setDuracao] = useState(DURACAO_PADRAO)
  const [destaque, setDestaque] = useState<'cta' | 'fim' | null>(null)
  const [aberto, setAberto] = useState<Painel | null>(null)
  const [copied, setCopied] = useState(false)
  const [previaKey, setPreviaKey] = useState(0)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const cartaoRef = useRef<HTMLElement>(null)

  const enviar = useCallback((mensagem: unknown) => {
    iframeRef.current?.contentWindow?.postMessage(mensagem, PLAYER_ORIGIN)
  }, [])

  // a prévia mostra o formulário ao vivo (sem salvar): cada mudança vai para o player dentro do quadro
  useEffect(() => {
    if (pronto && form) enviar({ type: 'previa-config', config: form })
  }, [form, pronto, enviar])

  // o que o player conta de dentro da prévia: está pronto, o tamanho do vídeo e cliques no botão (abre aquele cartão)
  useEffect(() => {
    function aoReceber(evento: MessageEvent) {
      if (evento.origin !== PLAYER_ORIGIN || evento.source !== iframeRef.current?.contentWindow) return
      const msg = evento.data as { source?: string; event?: string; data?: { segundos?: number; alvo?: string; versao?: number } } | null
      if (!msg || msg.source !== 'tuzinho-player') return
      if (msg.event === 'ready') {
        // player publicado sem a prévia ao vivo: ele não entende as mensagens do painel
        const novo = (msg.data?.versao ?? 1) >= 2
        setPronto(novo)
        setPlayerAntigo(!novo)
      }
      if (msg.event === 'duracao' && msg.data?.segundos) setDuracao(msg.data.segundos)
      if (msg.event === 'editar' && (msg.data?.alvo === 'cta' || msg.data?.alvo === 'fim')) {
        const alvo = msg.data.alvo
        setAberto(alvo)
        setDestaque(alvo)
        window.setTimeout(() => setDestaque(null), 1600)
      }
    }
    window.addEventListener('message', aoReceber)
    return () => window.removeEventListener('message', aoReceber)
  }, [])

  const vslEscolhida = form && VSLS_PRONTAS.find((v) => v.hd === form.arquivos.hd && v.leve === form.arquivos.leve)
  const configMudou = Boolean(form && estado && JSON.stringify(form) !== JSON.stringify(estado.config))
  const travaMudou = trava !== travaSalva
  const alterado = configMudou || travaMudou
  const maxSegundo = Math.max(60, duracao)
  const outras = PAGINAS_VIDEO.filter((p) => p.video === video && p.id !== pagina.id)
  const indice = PAGINAS_VIDEO.findIndex((p) => p.id === pagina.id)
  const falha = (query.error ?? travas.error) as Error | null

  async function irPara(proxima: PaginaVideo) {
    if (proxima.id === pagina.id || saving) return
    if (alterado) {
      const ok = await confirmar({ titulo: `Sair de ${pagina.nome} sem salvar?`, texto: 'O que você mudou neste vídeo será perdido.', confirmar: 'Sair sem salvar', cancelar: 'Continuar aqui', perigo: true })
      if (!ok) return
    }
    setRascunho(null)
    setRascunhoTrava(null)
    setMessage(null)
    setPronto(false)
    onPagina(proxima)
  }
  const vizinha = (passo: number) => PAGINAS_VIDEO[(indice + passo + PAGINAS_VIDEO.length) % PAGINAS_VIDEO.length]

  function mudar(parcial: (atual: PlayerConfig) => PlayerConfig) {
    if (!form) return
    setRascunho((atual) => ({ video, config: parcial(structuredClone(atual?.video === video ? atual.config : form)) }))
    setMessage(null)
  }

  function escolherPaleta(cor: string) {
    mudar((c) => ({ ...c, aparencia: { ...c.aparencia, corDestaque: cor, corBotao: cor, corTextoBotao: textoSobre(cor) } }))
  }

  function mudarRitmo(parcial: Partial<PlayerConfig['barraFalsa']>) {
    mudar((c) => ({ ...c, barraFalsa: { ...c.barraFalsa, ...parcial } }))
  }

  function mudarCor(campo: 'corDestaque' | 'corBotao' | 'corTextoBotao', cor: string) {
    mudar((c) => ({ ...c, aparencia: { ...c.aparencia, [campo]: cor } }))
  }

  async function salvar() {
    if (!form) return
    setSaving(true)
    setMessage(null)
    try {
      if (configMudou) {
        const novo: PlayerConfigState = await savePlayerConfig(video, form)
        queryClient.setQueryData(['player-config', video], novo)
        setRascunho(null)
        setPreviaKey((k) => k + 1) // recarrega a prévia: só assim ela passa a tocar o arquivo salvo
      }
      if (travaMudou) {
        queryClient.setQueryData(['paginas-config'], await savePaginas({ [pagina.id]: trava }))
        setRascunhoTrava(null)
      }
      setMessage({ kind: 'ok', text: 'Salvo. Vale para quem abrir a página a partir de agora.' })
    } catch (erro) {
      setMessage({ kind: 'erro', text: (erro as Error).message })
    } finally {
      setSaving(false)
    }
  }

  function abrir(id: Painel) {
    setAberto(aberto === id ? null : id)
    // No celular as opções abrem embaixo do vídeo: sobe até ele para os dois ficarem à vista.
    if (aberto !== id && window.matchMedia('(max-width: 1099px)').matches) {
      requestAnimationFrame(() => cartaoRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
    }
  }

  function resumoDo(id: Painel): string {
    if (id === 'trava') return travas.data ? textoTempo(trava) : '…'
    if (!form) return '…'
    if (id === 'video') return versaoDoArquivo(form.arquivos.hd) || 'outro arquivo'
    if (id === 'cta') return form.cta.ativo ? `em ${formatClock(form.cta.segundo)}` : 'desligado'
    if (id === 'fim') return form.fim.ativo ? 'ligada' : 'desligada'
    if (id === 'legenda') return form.legenda.ativo ? 'ligada' : 'desligada'
    if (id === 'ritmo') return form.barraFalsa.ativo ? 'com ritmo' : 'normal'
    if (id === 'comportamento') return form.permitirAvancar ? 'pode pular' : 'não pula'
    if (id === 'estilo') return form.aparencia.corBotao.toUpperCase()
    return 'arquivos'
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(iframeCode(video, vslEscolhida?.vertical))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setMessage({ kind: 'erro', text: 'Não consegui copiar. Selecione o código e copie com Ctrl+C.' })
    }
  }

  return (
    <section ref={cartaoRef} className="wg-card vc" aria-roledescription="carrossel" aria-label="Vídeo de cada página" data-tour="Vídeo de cada página" data-tour-text="Passe para o lado para ver o vídeo de cada página. O que você mudar embaixo aparece no vídeo na hora e só vale depois de salvar.">
      <div className={`vc-corpo ${aberto ? 'vc-corpo-aberto' : ''}`}>
        <div className="vc-centro">
          <div className="vc-palco">
            {PAGINAS_VIDEO.map((p, i) => {
              const passo = (i - indice + PAGINAS_VIDEO.length) % PAGINAS_VIDEO.length
              const ativa = passo === 0
              return (
                <div key={p.id} className="vc-slide" data-pos={ativa ? 'centro' : passo === 1 ? 'depois' : 'antes'} style={{ backgroundImage: `url(${p.capa})` }}>
                  {ativa ? (
                    <iframe
                      key={previaKey}
                      ref={iframeRef}
                      src={`${PLAYER_URL}?v=${p.video}&manual=1`}
                      title={`Vídeo da página ${p.nome}`}
                      allow="autoplay; fullscreen; picture-in-picture"
                      onLoad={() => {
                        setPronto(false)
                        setPlayerAntigo(false)
                      }}
                    />
                  ) : (
                    <button type="button" className="vc-capa" onClick={() => void irPara(p)} aria-label={`Ver o vídeo da página ${p.nome}`}>
                      <b>{p.nome}</b>
                      {numeros[p.id] && <span>{numeros[p.id]}</span>}
                    </button>
                  )}
                </div>
              )
            })}
          </div>

          <div className="vc-legenda">
            <button type="button" className="pc-cal" onClick={() => void irPara(vizinha(-1))} aria-label={`Página anterior: ${vizinha(-1).nome}`}>
              <i className="fa-solid fa-chevron-left" aria-hidden />
            </button>
            <div className="vc-nome" aria-live="polite">
              <h2>{pagina.nome}</h2>
              <p>
                {vslEscolhida ? `${vslEscolhida.nome} · ${vslEscolhida.detalhe}` : (form?.arquivos.hd ?? 'Carregando…')}
              </p>
              <span className="vc-pontos" aria-hidden>
                {PAGINAS_VIDEO.map((p) => (
                  <i key={p.id} data-on={p.id === pagina.id} />
                ))}
              </span>
            </div>
            <button type="button" className="pc-cal" onClick={() => void irPara(vizinha(1))} aria-label={`Próxima página: ${vizinha(1).nome}`}>
              <i className="fa-solid fa-chevron-right" aria-hidden />
            </button>
          </div>

          {outras.length > 0 && (
            <p className="vc-nota">
              {pagina.nome} e {outras.map((p) => p.nome).join(' e ')} usam o mesmo vídeo: o que você mudar aqui vale nas duas. Só a trava é de cada página.
            </p>
          )}
          {falha && <p className="ini-aviso">{falha.message === 'SESSION_EXPIRED' ? 'Sua sessão expirou. Faça login novamente.' : falha.message}</p>}
          {(estado?.precisaMigracao || travas.data?.precisaMigracao) && (
            <p className="ini-aviso">Falta criar a tabela video_config no banco (bloco "Central de vídeos" de db/schema.sql). Até lá não dá para salvar.</p>
          )}
          {playerAntigo && <p className="ini-aviso">O player publicado é uma versão antiga: a prévia não acompanha as mudanças, mas salvar funciona.</p>}

          <nav className="vc-opcoes" aria-label="O que mudar no vídeo">
            {ITENS.map((item) => (
              <button key={item.id} type="button" className="vc-op" style={{ '--ico': item.cor } as CSSProperties} aria-pressed={aberto === item.id} title={item.titulo} disabled={!form} onClick={() => abrir(item.id)}>
                <AppIcon name={item.icone} cor={item.cor} size="sm" />
                <span>
                  <b>{item.nome}</b>
                  <small>{resumoDo(item.id)}</small>
                </span>
              </button>
            ))}
          </nav>
        </div>

        {aberto && form && estado && (
          <aside className="vc-painel" aria-label="Opções">
            <div className="wg-head">
              <h3 className="wg-titulo">{ITENS.find((item) => item.id === aberto)?.titulo}</h3>
              <button type="button" className="pc-cal" aria-label="Fechar opções" onClick={() => setAberto(null)}>
                <i className="fa-solid fa-xmark" aria-hidden />
              </button>
            </div>
            <div className="pc-cartoes">
              <Cartao id="pc-video" titulo="Qual vídeo toca" destaque={false} visivel={aberto === 'video'}>
                <ul className="wg-lista vc-vsls">
                  {VSLS_PRONTAS.map((v) => (
                    <li key={v.id}>
                      <button type="button" aria-pressed={vslEscolhida?.id === v.id} onClick={() => mudar((c) => ({ ...c, arquivos: { hd: v.hd, leve: v.leve } }))}>
                        <span className="ini-lista-txt">
                          <b>{v.nome}</b>
                          <small>{v.detalhe}</small>
                        </span>
                        {vslEscolhida?.id === v.id && <i className="fa-solid fa-check" aria-hidden />}
                      </button>
                    </li>
                  ))}
                </ul>
                {form.arquivos.hd !== estado.config.arquivos.hd && <p className="vc-dica">Salve para ver o vídeo novo na prévia. Até lá, ela e a página continuam com o anterior.</p>}
                {!vslEscolhida && <p className="vc-dica">Arquivo fora da lista: {form.arquivos.hd}. Edite em Avançado.</p>}
              </Cartao>

              <Cartao id="pc-trava" titulo="Trava ao abrir a página" destaque={false} visivel={aberto === 'trava'}>
                {travas.data && (
                  <>
                    <label className="block">
                      <span className="pc-label">
                        Página presa por <b className="text-zinc-100">{textoTempo(trava)}</b>
                      </span>
                      <input
                        type="range"
                        className="pc-range"
                        min={0}
                        max={travas.data.maximo}
                        step={5}
                        value={trava}
                        aria-label={`Tempo da trava da página ${pagina.nome}, em segundos`}
                        onChange={(e) => {
                          setRascunhoTrava({ pagina: pagina.id, segundos: Number(e.target.value) })
                          setMessage(null)
                        }}
                      />
                    </label>
                    <p className="vc-dica">Ao abrir {pagina.nome}, a pessoa não rola e não vê o menu por esse tempo, para prestar atenção no vídeo. Zero tira a trava. Vale só nesta página.</p>
                  </>
                )}
              </Cartao>

          <Cartao id="pc-cta" titulo="Botão de compra" destaque={destaque === 'cta'} visivel={aberto === 'cta'}>
            <Interruptor
              ligado={form.cta.ativo}
              onChange={(v) => {
                mudar((c) => ({ ...c, cta: { ...c.cta, ativo: v } }))
                if (v && pronto) window.setTimeout(() => enviar({ type: 'previa-cmd', cmd: 'ver-cta' }), 60)
              }}
              titulo="Botão de compra no vídeo"
              dica="Abre o mesmo fluxo de compra da página."
            />
            {form.cta.ativo && (
              <div className="pc-campos">
                <button type="button" className="pc-conta" disabled={!pronto} onClick={() => enviar({ type: 'previa-cmd', cmd: 'testar-cta' })}>
                  <i className="fa-solid fa-play" aria-hidden /> Testar no vídeo
                </button>
                <label className="block">
                  <span className="pc-label">Texto do botão</span>
                  <input className="filter-select w-full" maxLength={60} value={form.cta.texto} onChange={(e) => mudar((c) => ({ ...c, cta: { ...c.cta, texto: e.target.value } }))} />
                </label>
                <label className="block">
                  <span className="pc-label">
                    Aparece em <b className="text-zinc-100">{formatClock(form.cta.segundo)}</b>
                  </span>
                  <input
                    type="range"
                    className="pc-range"
                    min={0}
                    max={maxSegundo}
                    step={1}
                    value={Math.min(form.cta.segundo, maxSegundo)}
                    aria-label="Segundo em que o botão aparece"
                    onChange={(e) => mudar((c) => ({ ...c, cta: { ...c.cta, segundo: Number(e.target.value) } }))}
                  />
                </label>
                <Ajuste
                  rotulo="Fica na tela por"
                  unidade="s"
                  min={0}
                  max={300}
                  passo={5}
                  valor={form.cta.duracao}
                  onChange={(n) => mudar((c) => ({ ...c, cta: { ...c.cta, duracao: n } }))}
                  dica="0 = fica até o fim do vídeo. Acima de 0, o botão some depois desse tempo."
                />
                <Ajuste
                  rotulo="Volta a cada"
                  unidade="s"
                  min={0}
                  max={1800}
                  passo={30}
                  valor={form.cta.repetir}
                  onChange={(n) => mudar((c) => ({ ...c, cta: { ...c.cta, repetir: n } }))}
                  dica={
                    form.cta.repetir > 0
                      ? `Reaparece a cada ${formatClock(form.cta.repetir)} (começando em ${formatClock(form.cta.segundo)}).`
                      : '0 = não repete: aparece uma vez só.'
                  }
                />
                <Opcoes<PosicaoBotao>
                  rotulo="Posição"
                  valor={form.cta.posicao}
                  opcoes={[{ v: 'esquerda', label: 'Esquerda' }, { v: 'centro', label: 'Centro' }, { v: 'direita', label: 'Direita' }]}
                  onChange={(v) => mudar((c) => ({ ...c, cta: { ...c.cta, posicao: v } }))}
                />
                <Opcoes<VerticalBotao>
                  rotulo="Altura"
                  valor={form.cta.vertical}
                  opcoes={[{ v: 'topo', label: 'Em cima' }, { v: 'baixo', label: 'Embaixo' }]}
                  onChange={(v) => mudar((c) => ({ ...c, cta: { ...c.cta, vertical: v } }))}
                />
                <Opcoes<TamanhoBotao>
                  rotulo="Tamanho"
                  valor={form.cta.tamanho}
                  opcoes={[{ v: 'p', label: 'Pequeno' }, { v: 'm', label: 'Médio' }, { v: 'g', label: 'Grande' }]}
                  onChange={(v) => mudar((c) => ({ ...c, cta: { ...c.cta, tamanho: v } }))}
                />
                <Opcoes<AnimacaoBotao>
                  rotulo="Chamar atenção"
                  valor={form.cta.animacao}
                  opcoes={[{ v: 'nenhuma', label: 'Parado' }, { v: 'pulsar', label: 'Pulsar' }, { v: 'brilho', label: 'Brilho' }]}
                  onChange={(v) => mudar((c) => ({ ...c, cta: { ...c.cta, animacao: v } }))}
                />
              </div>
            )}
          </Cartao>

          <Cartao id="pc-fim" titulo="Tela final" destaque={destaque === 'fim'} visivel={aberto === 'fim'}>
            <Interruptor
              ligado={form.fim.ativo}
              onChange={(v) => {
                mudar((c) => ({ ...c, fim: { ...c.fim, ativo: v } }))
                if (v && pronto) window.setTimeout(() => enviar({ type: 'previa-cmd', cmd: 'ver-fim' }), 60)
              }}
              titulo="Tela quando o vídeo terminar"
              dica="Mensagem e botão de compra sobre o vídeo parado."
            />
            {form.fim.ativo && (
              <div className="pc-campos">
                <button type="button" className="pc-conta" disabled={!pronto} onClick={() => enviar({ type: 'previa-cmd', cmd: 'ver-fim' })}>
                  <i className="fa-solid fa-play" aria-hidden /> Ver no vídeo
                </button>
                <label className="block">
                  <span className="pc-label">Mensagem (opcional)</span>
                  <input className="filter-select w-full" maxLength={120} value={form.fim.titulo} onChange={(e) => mudar((c) => ({ ...c, fim: { ...c.fim, titulo: e.target.value } }))} />
                </label>
                <label className="block">
                  <span className="pc-label">Texto do botão</span>
                  <input className="filter-select w-full" maxLength={60} value={form.fim.texto} onChange={(e) => mudar((c) => ({ ...c, fim: { ...c.fim, texto: e.target.value } }))} />
                </label>
              </div>
            )}
          </Cartao>

          <Cartao id="pc-legenda" titulo="Legendas" destaque={false} visivel={aberto === 'legenda'}>
            <Interruptor
              ligado={form.legenda.ativo}
              onChange={(v) => mudar((c) => ({ ...c, legenda: { ...c.legenda, ativo: v } }))}
              titulo="Botão CC e legendas no vídeo"
              dica="Só aparece se o arquivo de legendas existir na pasta de vídeos do servidor."
            />
            {form.legenda.ativo && (
              <div className="pc-campos">
                <Interruptor
                  ligado={form.legenda.ligada}
                  onChange={(v) => mudar((c) => ({ ...c, legenda: { ...c.legenda, ligada: v } }))}
                  titulo="Já começar com a legenda ligada"
                  dica="Abre no idioma do navegador da pessoa (ou português). Quem desligar ou trocar no CC mantém a escolha neste aparelho."
                />
                <Opcoes<TamanhoBotao>
                  rotulo="Tamanho da letra"
                  valor={form.legenda.tamanho}
                  opcoes={[{ v: 'p', label: 'Pequena' }, { v: 'm', label: 'Média' }, { v: 'g', label: 'Grande' }]}
                  onChange={(v) => mudar((c) => ({ ...c, legenda: { ...c.legenda, tamanho: v } }))}
                />
                <Opcoes<VerticalBotao>
                  rotulo="Posição"
                  valor={form.legenda.posicao}
                  opcoes={[{ v: 'topo', label: 'Em cima' }, { v: 'baixo', label: 'Embaixo' }]}
                  onChange={(v) => mudar((c) => ({ ...c, legenda: { ...c.legenda, posicao: v } }))}
                />
                <p className="text-xs text-zinc-500">
                  O texto vem do arquivo <code>{form.arquivos.hd.replace(/-\d+\.mp4$/i, '')}.legendas.json</code> (um por vídeo, com todos os
                  idiomas dentro) na pasta <code>/produtos/media/vsl/</code>, junto com os MP4.
                </p>
              </div>
            )}
          </Cartao>

          <Cartao id="pc-estilo" titulo="Cores e estilo" destaque={false} visivel={aberto === 'estilo'}>
            <div className="pc-paleta" role="group" aria-label="Cores prontas">
              {PALETA.map((item) => (
                <button
                  key={item.cor}
                  type="button"
                  className={`pc-amostra ${form.aparencia.corDestaque === item.cor && form.aparencia.corBotao === item.cor ? 'pc-amostra-on' : ''}`}
                  style={{ background: item.cor }}
                  title={item.nome}
                  aria-label={`Usar ${item.nome}`}
                  onClick={() => escolherPaleta(item.cor)}
                />
              ))}
            </div>
            <div className="pc-cores">
              <Cor rotulo="Barra de progresso" valor={form.aparencia.corDestaque} onChange={(c) => mudarCor('corDestaque', c)} />
              <Cor rotulo="Botão de compra" valor={form.aparencia.corBotao} onChange={(c) => mudarCor('corBotao', c)} />
              <Cor rotulo="Texto do botão" valor={form.aparencia.corTextoBotao} onChange={(c) => mudarCor('corTextoBotao', c)} />
            </div>
            <div className="pc-campos">
              <Opcoes<FormaBotao>
                rotulo="Forma do botão"
                valor={form.aparencia.formaBotao}
                opcoes={[{ v: 'reto', label: 'Reto' }, { v: 'suave', label: 'Arredondado' }, { v: 'pilula', label: 'Pílula' }]}
                onChange={(v) => mudar((c) => ({ ...c, aparencia: { ...c.aparencia, formaBotao: v } }))}
              />
              <Interruptor ligado={form.controles.tempo} onChange={(v) => mudar((c) => ({ ...c, controles: { ...c.controles, tempo: v } }))} titulo="Mostrar o tempo na barra" />
              <Interruptor ligado={form.controles.volume} onChange={(v) => mudar((c) => ({ ...c, controles: { ...c.controles, volume: v } }))} titulo="Mostrar o botão de som" />
            </div>
          </Cartao>

          <Cartao id="pc-ritmo" titulo="Ritmo da barra de progresso" destaque={false} visivel={aberto === 'ritmo'}>
            <Interruptor
              ligado={form.barraFalsa.ativo}
              onChange={(v) => mudar((c) => ({ ...c, barraFalsa: { ...c.barraFalsa, ativo: v } }))}
              titulo="Barra de progresso com ritmo"
              dica="A barra anda mais rápido ou mais devagar que o vídeo, para ele parecer mais curto. Só muda o desenho da barra; o vídeo e as métricas continuam reais. O relógio some enquanto estiver ligada."
            />
            {form.barraFalsa.ativo && (
              <div className="pc-campos">
                <Ajuste rotulo="Arrancada: primeiros" unidade="s" min={0} max={60} passo={1} valor={form.barraFalsa.inicioSegundos} onChange={(n) => mudarRitmo({ inicioSegundos: n })} />
                <Ajuste rotulo="Velocidade da arrancada" unidade="x" min={1} max={30} passo={1} valor={form.barraFalsa.inicioVelocidade} onChange={(n) => mudarRitmo({ inicioVelocidade: n })} />
                <Ajuste rotulo="Cada trecho dura" unidade="s" min={0} max={120} passo={5} valor={form.barraFalsa.trechoSegundos} onChange={(n) => mudarRitmo({ trechoSegundos: n })} dica="0 = sem alternar (depois da arrancada anda normal)." />
                <Ajuste rotulo="Trechos lentos" unidade="x" min={0.2} max={3} passo={0.1} valor={form.barraFalsa.lento} onChange={(n) => mudarRitmo({ lento: n })} />
                <Ajuste rotulo="Trechos rápidos" unidade="x" min={1} max={10} passo={0.5} valor={form.barraFalsa.rapido} onChange={(n) => mudarRitmo({ rapido: n })} />
                <p className="text-xs text-zinc-500">
                  Depois da arrancada a barra alterna entre lento e rápido. Não importa o ritmo: ela sempre chega a 100% junto com o fim do
                  vídeo. Teste no vídeo ao lado.
                </p>
              </div>
            )}
          </Cartao>

          <Cartao id="pc-comportamento" titulo="Comportamento" destaque={false} visivel={aberto === 'comportamento'}>
            <Interruptor
              ligado={form.permitirAvancar}
              onChange={(v) => mudar((c) => ({ ...c, permitirAvancar: v }))}
              titulo="Permitir pular para a frente"
              dica="Desligado, a pessoa só volta ou continua de onde já assistiu."
            />
            <Interruptor
              ligado={form.lembrarPosicao}
              onChange={(v) => mudar((c) => ({ ...c, lembrarPosicao: v }))}
              titulo="Continuar de onde a pessoa parou"
              dica="Quem sai da página e volta retoma no mesmo ponto (guardado só no navegador dela). Se o vídeo terminou, recomeça do zero."
            />
            <Interruptor
              ligado={form.protegerVideo}
              onChange={(v) => mudar((c) => ({ ...c, protegerVideo: v }))}
              titulo="Esconder “Salvar vídeo” no botão direito"
              dica="Tira do menu do navegador salvar vídeo/frame e copiar o endereço. Impede o baixar casual, mas não é à prova de quem usa extensão de download."
            />
            <label className="mt-3 block">
              <span className="pc-label">Texto de “toque para assistir”</span>
              <input className="filter-select w-full" maxLength={40} value={form.textoToque} onChange={(e) => mudar((c) => ({ ...c, textoToque: e.target.value }))} />
            </label>
          </Cartao>

          <Cartao id="pc-avancado" titulo="Avançado" destaque={false} visivel={aberto === 'avancado'}>
            <div className="pc-campos">
              <label className="block">
                <span className="pc-label">Arquivo HD (computador)</span>
                <input className="filter-select w-full" value={form.arquivos.hd} onChange={(e) => mudar((c) => ({ ...c, arquivos: { ...c.arquivos, hd: e.target.value } }))} />
              </label>
              <label className="block">
                <span className="pc-label">Arquivo leve (celular e conexão fraca)</span>
                <input className="filter-select w-full" value={form.arquivos.leve} onChange={(e) => mudar((c) => ({ ...c, arquivos: { ...c.arquivos, leve: e.target.value } }))} />
              </label>
              <p className="text-xs text-zinc-500">Nome do .mp4 na pasta de vídeos do servidor.</p>
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="pc-label">Código para colar em uma página</span>
                  <button type="button" className="chip-btn" onClick={() => void copiar()}>
                    {copied ? 'Copiado!' : 'Copiar código'}
                  </button>
                </div>
                <textarea readOnly rows={5} className="filter-select w-full font-mono text-xs" value={iframeCode(video, vslEscolhida?.vertical)} onFocus={(e) => e.currentTarget.select()} />
                <p className="mt-1 text-xs text-zinc-500">
                  Essentials, Membros e Live já usam o player. Em uma página nova, esse código mostra o vídeo com as opções acima; para
                  também medir o vídeo e abrir o checkout, a página precisa da ponte <code>vsl-embed.js</code> do projeto produtos.
                </p>
              </div>
              <button
                type="button"
                className="pc-conta"
                onClick={async () => {
                  const ok = await confirmar({ titulo: 'Voltar todas as opções deste vídeo ao padrão?', texto: 'Só vale depois de salvar.', confirmar: 'Restaurar padrão' })
                  if (ok) mudar(() => structuredClone(estado.padrao))
                }}
              >
                Restaurar padrão
              </button>
            </div>
          </Cartao>
            </div>
          </aside>
        )}
      </div>

      {(alterado || message) && (
        <div className="vc-salvar" role="status">
          <p className={message?.kind === 'erro' ? 'vc-erro' : ''}>{message?.text ?? (configMudou && outras.length ? `Mudanças não salvas. Valem em ${[pagina, ...outras].map((p) => p.nome).join(' e ')}.` : 'Mudanças não salvas.')}</p>
          {alterado && (
            <>
              <button
                type="button"
                className="pc-conta"
                disabled={saving}
                onClick={() => {
                  setRascunho(null)
                  setRascunhoTrava(null)
                  setMessage(null)
                }}
              >
                Desfazer
              </button>
              <button type="button" className="btn-gold" disabled={saving || estado?.precisaMigracao} onClick={() => void salvar()}>
                {saving ? 'Salvando…' : 'Salvar'}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  )
}

export interface VideoFunnelStep {
  chave: string
  rotulo: string
  pessoas: number
  pct: number
}

export interface VideoDayPoint {
  dia: string
  espectadores: number
  assistiram75: number
}

export interface VideoPageRow {
  rotulo: string
  visitantes: number
  espectadores: number
  taxaPlay: number
  assistiram75: number
}

export interface VideoDeviceRow {
  aparelho: string
  espectadores: number
  assistiram75: number
}

export interface VideoConversionGroup {
  pessoas: number
  compraram: number
}

export interface VideoMetrics {
  success: boolean
  atualizadoEm: string
  video: string
  dias: number
  de: string
  ate: string
  videosDisponiveis: { nome: string; espectadores: number }[]
  resumo: {
    espectadores: number
    eventosDePlay: number
    visitantes: number
    taxaPlay: number
    assistiram75: number
    viramAteOFim: number
    mediaSegundos: number | null
    pessoasComTempo: number
  }
  funil: VideoFunnelStep[]
  porDia: VideoDayPoint[]
  porPagina: VideoPageRow[]
  porAparelho: VideoDeviceRow[]
  conversao: {
    identificados: number
    assistiram75: VideoConversionGroup
    outros: VideoConversionGroup
  }
}

/** `pagina` conta só quem viu o vídeo naquela página (Live e Membros usam o mesmo vídeo). */
export async function fetchVideoMetrics(video: string, dias: number, pagina: string): Promise<VideoMetrics> {
  const params = new URLSearchParams({ video, dias: String(dias), pagina })
  const response = await fetch(`/api/videos?${params}`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })

  if (response.status === 401) {
    throw new Error('SESSION_EXPIRED')
  }

  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(data.error ?? 'Não foi possível carregar as métricas dos vídeos.')
  }

  return data as VideoMetrics
}

/** Um visitante, numa página, num dia. Sem dado pessoal: `v` só serve para não contar a mesma pessoa duas vezes. */
export interface RegistroVideo {
  v: number
  pagina: string
  dia: string
  hora: number
  visitou: boolean
  origem: string
  aparelho: string
  sistema: string
  abriu: string
  videos: Record<string, { pct: number; segundos: number; fim: boolean; comprou: boolean }>
}

export async function fetchVideoDetalhes(): Promise<{ hoje: string; atualizadoEm: string; registros: RegistroVideo[] }> {
  const response = await fetch('/api/videos/detalhes', { credentials: 'include', headers: { Accept: 'application/json' } })
  return readJson(response, 'Não foi possível carregar o Modo avançado dos vídeos.')
}

export type FormaBotao = 'suave' | 'reto' | 'pilula'
export type PosicaoBotao = 'centro' | 'esquerda' | 'direita'
export type VerticalBotao = 'baixo' | 'topo'
export type TamanhoBotao = 'p' | 'm' | 'g'
export type AnimacaoBotao = 'nenhuma' | 'pulsar' | 'brilho'

export interface BarraFalsa {
  ativo: boolean
  inicioSegundos: number
  inicioVelocidade: number
  trechoSegundos: number
  rapido: number
  lento: number
}

export interface PlayerConfig {
  arquivos: { hd: string; leve: string }
  permitirAvancar: boolean
  textoToque: string
  aparencia: { corDestaque: string; corBotao: string; corTextoBotao: string; formaBotao: FormaBotao }
  controles: { tempo: boolean; volume: boolean }
  protegerVideo: boolean
  lembrarPosicao: boolean
  barraFalsa: BarraFalsa
  cta: { ativo: boolean; segundo: number; duracao: number; repetir: number; texto: string; posicao: PosicaoBotao; vertical: VerticalBotao; tamanho: TamanhoBotao; animacao: AnimacaoBotao }
  fim: { ativo: boolean; titulo: string; texto: string }
  legenda: { ativo: boolean; ligada: boolean; tamanho: TamanhoBotao; posicao: VerticalBotao }
}

export interface PlayerConfigState {
  success: boolean
  video: string
  padrao: PlayerConfig
  config: PlayerConfig
  /** false = ainda está usando o padrão (nada salvo). */
  salvo: boolean
  /** true = falta criar a tabela video_config no banco (db/schema.sql). */
  precisaMigracao: boolean
  atualizadoEm?: string
  atualizadoPor?: string | null
}

async function readConfigResponse(response: Response): Promise<PlayerConfigState> {
  if (response.status === 401) {
    throw new Error('SESSION_EXPIRED')
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error ?? 'Não foi possível acessar a configuração do player.')
  }
  return data as PlayerConfigState
}

export async function fetchPlayerConfig(video: string): Promise<PlayerConfigState> {
  const response = await fetch(`/api/videos/config?video=${encodeURIComponent(video)}`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })
  return readConfigResponse(response)
}

export async function savePlayerConfig(video: string, config: PlayerConfig): Promise<PlayerConfigState> {
  const response = await fetch(`/api/videos/config?video=${encodeURIComponent(video)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ config }),
  })
  return readConfigResponse(response)
}

// ── Páginas de venda: tempo da trava inicial (rolagem e menu bloqueados logo ao abrir) ──

export type PaginaId = 'essentials' | 'membros' | 'live'

export interface PaginasState {
  success: boolean
  padroes: Record<PaginaId, { travaSegundos: number }>
  maximo: number
  paginas: Record<PaginaId, { config: { travaSegundos: number }; salvo: boolean; atualizadoEm?: string; atualizadoPor?: string | null }>
  /** true = falta criar a tabela video_config no banco (db/schema.sql). */
  precisaMigracao: boolean
}

async function readPaginasResponse(response: Response): Promise<PaginasState> {
  if (response.status === 401) throw new Error('SESSION_EXPIRED')
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error ?? 'Não foi possível acessar a configuração das páginas.')
  return data as PaginasState
}

export async function fetchPaginas(): Promise<PaginasState> {
  return readPaginasResponse(await fetch('/api/videos/paginas', { credentials: 'include', headers: { Accept: 'application/json' } }))
}

// ── Retenção segundo a segundo (várias versões do mesmo vídeo) ──

export interface RetencaoPonto {
  s: number
  /** % da base ainda assistindo (cada pessoa conta uma vez: só cai). */
  unica: number
  /** % de visualizações sobre a base (passa de `unica` onde há replay: são os picos). */
  retencao: number
}

export interface RetencaoVersao {
  /** Id do vídeo (`vsl`, `vsl-mentoria`...): a mesma versão (`v1`) pode existir em vídeos diferentes. */
  video: string
  versao: string
  notas: string
  criadoEm: string | null
  curva: { base: number; duracao: number; pontos: RetencaoPonto[] }
}

export interface RetencaoState {
  success: boolean
  video: string
  versoes: RetencaoVersao[]
  /** true = faltam as tabelas video_retencao/video_versoes no banco (db/schema.sql). */
  precisaMigracao: boolean
}

async function readJson<T>(response: Response, mensagem: string): Promise<T> {
  if (response.status === 401) throw new Error('SESSION_EXPIRED')
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error((data as { error?: string }).error ?? mensagem)
  return data as T
}

/** Sem `video`, traz as versões de TODOS os vídeos juntas (é o que a tela usa para comparar v1 × v3 no mesmo gráfico). */
export async function fetchRetencao(video = 'todos'): Promise<RetencaoState> {
  const response = await fetch(`/api/videos/retencao?video=${encodeURIComponent(video)}`, { credentials: 'include', headers: { Accept: 'application/json' } })
  return readJson<RetencaoState>(response, 'Não foi possível carregar a retenção por segundo.')
}

export async function saveVersaoNotas(video: string, versao: string, notas: string): Promise<RetencaoState> {
  const response = await fetch('/api/videos/versoes?video=todos', {
    method: 'PUT',
    credentials: 'include',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ video, versao, notas }),
  })
  return readJson<RetencaoState>(response, 'Não foi possível salvar a anotação.')
}

export async function fetchRetencaoDiff(a: { video: string; versao: string }, b: { video: string; versao: string }): Promise<string> {
  const params = new URLSearchParams({ video: 'todos', a: `${a.video}:${a.versao}`, b: `${b.video}:${b.versao}` })
  const response = await fetch(`/api/videos/retencao/diff?${params}`, { credentials: 'include', headers: { Accept: 'application/json' } })
  return (await readJson<{ markdown: string }>(response, 'Não foi possível montar a comparação.')).markdown
}

export async function savePaginas(trava: Partial<Record<PaginaId, number>>): Promise<PaginasState> {
  const paginas = Object.fromEntries(Object.entries(trava).map(([pagina, travaSegundos]) => [pagina, { travaSegundos }]))
  return readPaginasResponse(
    await fetch('/api/videos/paginas', {
      method: 'PUT',
      credentials: 'include',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ paginas }),
    }),
  )
}

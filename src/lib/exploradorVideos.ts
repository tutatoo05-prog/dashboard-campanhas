/**
 * Cálculos do "Modo avançado" dos Vídeos: agrupa os visitantes por uma dimensão e soma as métricas de cada grupo.
 * Mesmas regras da tela de Vídeos (server/videosMetrics.js): conta gente, não evento, e os totais precisam bater.
 * Sem React: dá para testar com node --test.
 */
import { baldeDe, type Granularidade } from './explorador.ts'
import type { RegistroVideo } from '../services/videoService.ts'

export type DimVideo = 'pagina' | 'origem' | 'aparelho' | 'sistema' | 'abriu' | 'video' | 'horario' | 'semana' | 'dia'
export type MetricaVideo = 'visitantes' | 'assistiram' | 'play' | 'p25' | 'p50' | 'p75' | 'fim' | 'tempo' | 'compraram'
export type PeriodoVideo = '1' | '7' | '30' | '90' | '0'

export const DIMENSOES_VIDEO: { id: DimVideo; rotulo: string }[] = [
  { id: 'origem', rotulo: 'De onde vieram' },
  { id: 'pagina', rotulo: 'Página' },
  { id: 'aparelho', rotulo: 'Aparelho' },
  { id: 'sistema', rotulo: 'Sistema' },
  { id: 'abriu', rotulo: 'Onde abriu' },
  { id: 'video', rotulo: 'Vídeo' },
  { id: 'horario', rotulo: 'Horário' },
  { id: 'semana', rotulo: 'Dia da semana' },
  { id: 'dia', rotulo: 'Dia' },
]

/** Dimensões que também filtram (na barra lateral e ao clicar numa linha). */
export const FILTRAVEIS: DimVideo[] = ['pagina', 'origem', 'aparelho', 'sistema', 'abriu']

export const METRICAS_VIDEO: { id: MetricaVideo; rotulo: string; dica: string }[] = [
  { id: 'visitantes', rotulo: 'Visitantes', dica: 'Pessoas que abriram a página e aceitaram os cookies.' },
  { id: 'assistiram', rotulo: 'Assistiram', dica: 'Pessoas que deram play. Cada uma conta uma vez.' },
  { id: 'play', rotulo: 'Deram play', dica: 'Quem deu play dividido por quem abriu a página.' },
  { id: 'p25', rotulo: 'Até 25%', dica: 'Parte de quem deu play que chegou a 25% do vídeo.' },
  { id: 'p50', rotulo: 'Até 50%', dica: 'Parte de quem deu play que chegou à metade.' },
  { id: 'p75', rotulo: 'Viram quase tudo', dica: 'Parte de quem deu play que chegou a 75% do vídeo.' },
  { id: 'fim', rotulo: 'Até o fim', dica: 'Parte de quem deu play que viu o vídeo inteiro.' },
  { id: 'tempo', rotulo: 'Tempo médio', dica: 'Até onde as pessoas chegam, em média.' },
  { id: 'compraram', rotulo: 'Compraram', dica: 'Só dá para saber de quem assistiu e se identificou no formulário.' },
]

/** Vídeo principal de cada página; os outros são depoimentos. */
const PRINCIPAL: Record<string, string> = { Essentials: 'vsl', Live: 'vsl-mentoria', Membros: 'vsl-mentoria' }
export const VIDEO_PRINCIPAL = 'principal'

export function nomeDoVideo(id: string): string {
  if (id === 'vsl') return 'Vídeo do Essentials'
  if (id === 'vsl-mentoria') return 'Vídeo da Live e Membros'
  if (id === 'video') return 'Sem nome'
  const depo = /^depo-(.+)$/.exec(id)
  return depo ? `Depoimento ${depo[1].charAt(0).toUpperCase()}${depo[1].slice(1)}` : id
}

const APARELHOS: Record<string, string> = { mobile: 'Celular', desktop: 'Computador', tablet: 'Tablet', outro: 'Outro' }
const SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

export function valorDaDim(r: RegistroVideo, dim: Exclude<DimVideo, 'video'>): string {
  switch (dim) {
    case 'aparelho':
      return APARELHOS[r.aparelho] ?? r.aparelho
    case 'horario': {
      const de = Math.floor(r.hora / 3) * 3
      return `${String(de).padStart(2, '0')}h às ${String(de + 3).padStart(2, '0')}h`
    }
    case 'semana':
      return SEMANA[new Date(`${r.dia}T12:00:00Z`).getUTCDay()]
    default:
      return r[dim]
  }
}

/** Chave de ordem natural (dias da semana começando na segunda; o resto pelo próprio texto). */
export function posicao(dim: DimVideo, chave: string): string {
  return dim === 'semana' ? String((SEMANA.indexOf(chave) + 6) % 7) : chave
}

export interface FiltroVideo {
  campo: Exclude<DimVideo, 'video'>
  valor: string
  /** true = tira quem tem; false = deixa só quem tem. */
  fora: boolean
}

/** Vários "é" no mesmo campo somam (Instagram ou Facebook); campos diferentes valem juntos. */
export function filtrar(registros: RegistroVideo[], filtros: FiltroVideo[]): RegistroVideo[] {
  const porCampo = new Map<FiltroVideo['campo'], { dentro: Set<string>; fora: Set<string> }>()
  for (const f of filtros) {
    if (!porCampo.has(f.campo)) porCampo.set(f.campo, { dentro: new Set(), fora: new Set() })
    porCampo.get(f.campo)![f.fora ? 'fora' : 'dentro'].add(f.valor)
  }
  const regras = [...porCampo]
  return registros.filter((r) =>
    regras.every(([campo, { dentro, fora }]) => {
      const valor = valorDaDim(r, campo)
      return (!dentro.size || dentro.has(valor)) && !fora.has(valor)
    }),
  )
}

const DIA_MS = 86_400_000
const somarDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10)

export interface JanelaVideo {
  de: string
  ate: string
}

export function janelas(registros: RegistroVideo[], periodo: PeriodoVideo, hoje: string): { atual: JanelaVideo; anterior: JanelaVideo | null } {
  if (periodo === '0') {
    const de = registros.reduce((menor, r) => (r.dia < menor ? r.dia : menor), hoje)
    return { atual: { de, ate: hoje }, anterior: null }
  }
  const dias = Number(periodo)
  const de = somarDias(hoje, 1 - dias)
  return { atual: { de, ate: hoje }, anterior: { de: somarDias(de, -dias), ate: somarDias(de, -1) } }
}

export const naJanela = (registros: RegistroVideo[], { de, ate }: JanelaVideo) => registros.filter((r) => r.dia >= de && r.dia <= ate)

export interface ValoresVideo {
  visitantes: number
  assistiram: number
  n25: number
  n50: number
  n75: number
  fim: number
  somaSegundos: number
  comTempo: number
  compraram: number
}

/** Soma contando cada visitante uma vez (no ponto mais longe a que chegou). `video` = 'principal' ou o id de um vídeo. */
export function somar(registros: RegistroVideo[], video: string): ValoresVideo {
  const visitaram = new Set<number>()
  const pessoas = new Map<number, { pct: number; segundos: number; fim: boolean; comprou: boolean }>()
  for (const r of registros) {
    if (r.visitou) visitaram.add(r.v)
    const visto = r.videos[video === VIDEO_PRINCIPAL ? PRINCIPAL[r.pagina] : video]
    if (!visto) continue
    const p = pessoas.get(r.v)
    if (!p) pessoas.set(r.v, { pct: visto.pct, segundos: visto.segundos, fim: visto.fim, comprou: visto.comprou })
    else {
      p.pct = Math.max(p.pct, visto.pct)
      p.segundos = Math.max(p.segundos, visto.segundos)
      p.fim ||= visto.fim
      p.comprou ||= visto.comprou
    }
  }
  const total: ValoresVideo = { visitantes: visitaram.size, assistiram: pessoas.size, n25: 0, n50: 0, n75: 0, fim: 0, somaSegundos: 0, comTempo: 0, compraram: 0 }
  for (const p of pessoas.values()) {
    if (p.fim || p.pct >= 25) total.n25++
    if (p.fim || p.pct >= 50) total.n50++
    if (p.fim || p.pct >= 75) total.n75++
    if (p.fim) total.fim++
    if (p.comprou) total.compraram++
    if (p.segundos > 0) {
      total.comTempo++
      total.somaSegundos += p.segundos
    }
  }
  return total
}

const parte = (n: number, total: number) => (total > 0 ? n / total : null)

/** null = não dá para calcular (ninguém visitou, ninguém assistiu). */
export function valorVideo(metrica: MetricaVideo, v: ValoresVideo): number | null {
  switch (metrica) {
    case 'play': {
      // Quem visitou num dia e deu play em outro faria um dia sozinho passar de 100%.
      const taxa = parte(v.assistiram, v.visitantes)
      return taxa === null ? null : Math.min(1, taxa)
    }
    case 'p25':
      return parte(v.n25, v.assistiram)
    case 'p50':
      return parte(v.n50, v.assistiram)
    case 'p75':
      return parte(v.n75, v.assistiram)
    case 'fim':
      return parte(v.fim, v.assistiram)
    case 'tempo':
      return parte(v.somaSegundos, v.comTempo)
    default:
      return v[metrica]
  }
}

/** Quantas pessoas estão por trás da porcentagem (aparece ao lado dela). */
export function pessoasDa(metrica: MetricaVideo, v: ValoresVideo): number | null {
  if (metrica === 'p25') return v.n25
  if (metrica === 'p50') return v.n50
  if (metrica === 'p75') return v.n75
  if (metrica === 'fim') return v.fim
  return null
}

export interface GrupoVideo extends ValoresVideo {
  chave: string
  rotulo: string
}

/** Os registros de cada grupo. Por vídeo, entra quem visitou as páginas onde ele tocou (para a taxa de play fazer sentido). */
function separar(registros: RegistroVideo[], dim: DimVideo): Map<string, RegistroVideo[]> {
  const mapa = new Map<string, RegistroVideo[]>()
  if (dim === 'video') {
    const paginas = new Map<string, Set<string>>()
    for (const r of registros)
      for (const video of Object.keys(r.videos)) {
        if (!paginas.has(video)) paginas.set(video, new Set())
        paginas.get(video)!.add(r.pagina)
      }
    for (const [video, onde] of paginas) mapa.set(video, registros.filter((r) => onde.has(r.pagina)))
    return mapa
  }
  for (const r of registros) {
    const chave = valorDaDim(r, dim)
    const lista = mapa.get(chave)
    if (lista) lista.push(r)
    else mapa.set(chave, [r])
  }
  return mapa
}

export function agruparVideo(registros: RegistroVideo[], dim: DimVideo, video: string): GrupoVideo[] {
  return [...separar(registros, dim)].map(([chave, lista]) => ({
    chave,
    rotulo: dim === 'video' ? nomeDoVideo(chave) : chave,
    ...somar(lista, dim === 'video' ? chave : video),
  }))
}

export type PontoVideo = { balde: string } & Record<string, number | string | null>

/** Um ponto por dia, semana ou mês, mesmo sem ninguém, para o total e cada grupo marcado. */
export function serieVideo(
  registros: RegistroVideo[],
  janela: JanelaVideo,
  { dim, marcados, metrica, gran, video }: { dim: DimVideo; marcados: string[]; metrica: MetricaVideo; gran: Granularidade; video: string },
): PontoVideo[] {
  const baldes = new Map<string, Map<string, RegistroVideo[]>>()
  for (let dia = janela.de; dia <= janela.ate; dia = somarDias(dia, 1)) baldes.set(baldeDe(dia, gran), new Map())
  const grupos = separar(registros, dim)
  const linhas: { chave: string; lista: RegistroVideo[]; qual: string }[] = [
    { chave: '__total', lista: registros, qual: video },
    ...marcados.map((chave) => ({ chave, lista: grupos.get(chave) ?? [], qual: dim === 'video' ? chave : video })),
  ]
  for (const { chave, lista } of linhas)
    for (const r of lista) {
      const porLinha = baldes.get(baldeDe(r.dia, gran))
      if (!porLinha) continue
      const atual = porLinha.get(chave)
      if (atual) atual.push(r)
      else porLinha.set(chave, [r])
    }
  return [...baldes].map(([balde, porLinha]) => {
    const ponto: PontoVideo = { balde }
    for (const { chave, qual } of linhas) ponto[chave] = valorVideo(metrica, somar(porLinha.get(chave) ?? [], qual))
    return ponto
  })
}

/**
 * Cálculos do "Modo avançado" dos Registros (tela cheia no estilo do YouTube Analytics):
 * agrupa as pessoas por uma dimensão, soma as métricas de cada grupo e monta a série do gráfico.
 * Sem React: dá para testar com node --test.
 */
import { campanhaDe, STATUS_ROTULO, type RegistroAgrupado } from './mergeRegistros.ts'
import { aplicarRegras, projetoDe, receitaDe, type Regra } from './filtros.ts'

export { receitaDe }

export type Dimensao = 'campanha' | 'canal' | 'projeto' | 'situacao' | 'criativo' | 'pessoa'
export type Periodo = '7' | '28' | '90' | '365' | 'tudo'
export type Granularidade = 'dia' | 'semana' | 'mes'
export type Metrica = 'pessoas' | 'compraram' | 'pix' | 'abandonaram' | 'conversao' | 'receita'

export const DIMENSOES: { id: Dimensao; rotulo: string }[] = [
  { id: 'campanha', rotulo: 'Campanha' },
  { id: 'canal', rotulo: 'Origem' },
  { id: 'projeto', rotulo: 'Tipo · Projeto' },
  { id: 'criativo', rotulo: 'Criativo' },
  { id: 'situacao', rotulo: 'Situação' },
  { id: 'pessoa', rotulo: 'Pessoa' },
]

export const PERIODOS: { id: Periodo; rotulo: string }[] = [
  { id: '7', rotulo: 'Últimos 7 dias' },
  { id: '28', rotulo: 'Últimos 28 dias' },
  { id: '90', rotulo: 'Últimos 90 dias' },
  { id: '365', rotulo: 'Últimos 365 dias' },
  { id: 'tudo', rotulo: 'Todo o período' },
]

export const METRICAS: { id: Metrica; rotulo: string; curto: string }[] = [
  { id: 'pessoas', rotulo: 'Pessoas', curto: 'Pessoas' },
  { id: 'compraram', rotulo: 'Compraram', curto: 'Compraram' },
  { id: 'pix', rotulo: 'Geraram Pix/boleto', curto: 'Pix/boleto' },
  { id: 'abandonaram', rotulo: 'Abandonaram o carrinho', curto: 'Abandonos' },
  { id: 'conversao', rotulo: 'Taxa de compra', curto: 'Taxa de compra' },
  { id: 'receita', rotulo: 'Receita', curto: 'Receita' },
]

const TZ = 'America/Sao_Paulo'
const DIA_MS = 86_400_000

/** Dia (AAAA-MM-DD) no horário de Brasília. */
export function diaSP(ms: number): string {
  return new Date(ms).toLocaleDateString('en-CA', { timeZone: TZ })
}

/** Momento em que a pessoa entrou: a primeira passagem (cai para a última se não houver). */
export function entradaDe(pessoa: RegistroAgrupado): number {
  const valor = new Date(pessoa.primeiraEm || pessoa.data || '').getTime()
  return Number.isFinite(valor) ? valor : NaN
}

export function chaveDe(pessoa: RegistroAgrupado, dim: Dimensao): string {
  switch (dim) {
    case 'campanha':
      return campanhaDe(pessoa)
    case 'canal':
      return pessoa.canal || 'Sem rastreamento'
    case 'projeto':
      return projetoDe(pessoa)
    case 'criativo':
      return pessoa.criativo || 'Sem criativo'
    case 'situacao':
      return STATUS_ROTULO[pessoa.status]
    case 'pessoa':
      return (pessoa.email || pessoa.telefone || pessoa.nome || '?').toLowerCase()
  }
}

export interface Valores {
  pessoas: number
  compraram: number
  pix: number
  abandonaram: number
  receita: number
}

function vazio(): Valores {
  return { pessoas: 0, compraram: 0, pix: 0, abandonaram: 0, receita: 0 }
}

function somar(alvo: Valores, pessoa: RegistroAgrupado) {
  alvo.pessoas++
  if (pessoa.status === 'comprou') alvo.compraram++
  if (pessoa.status === 'pagamento_gerado') alvo.pix++
  if (pessoa.status === 'abandonou') alvo.abandonaram++
  alvo.receita += receitaDe(pessoa)
}

export function valorDa(metrica: Metrica, valores: Valores): number {
  if (metrica === 'conversao') return valores.pessoas ? valores.compraram / valores.pessoas : 0
  return valores[metrica]
}

export interface Grupo extends Valores {
  chave: string
  rotulo: string
  /** Só quando a dimensão é "pessoa". */
  pessoa?: RegistroAgrupado
}

export interface Recorte {
  inicio: number
  fim: number
  pessoas: RegistroAgrupado[]
}

/** Pessoas que entraram no período, passam nas regras de filtro e na busca. */
export function recortar(
  pessoas: RegistroAgrupado[],
  { periodo, regras = [], busca = '', agora = Date.now() }: { periodo: Periodo; regras?: Regra[]; busca?: string; agora?: number },
): Recorte {
  const termo = busca.trim().toLowerCase()
  const passaBusca = (pessoa: RegistroAgrupado) =>
    !termo ||
      [pessoa.nome, pessoa.email, pessoa.telefone, pessoa.campanha, pessoa.criativo, pessoa.canal, pessoa.aba].some((campo) =>
        campo?.toLowerCase().includes(termo),
      )

  let inicio: number
  if (periodo === 'tudo') {
    let menor = Infinity
    for (const pessoa of pessoas) {
      const quando = entradaDe(pessoa)
      if (quando < menor) menor = quando
    }
    inicio = Number.isFinite(menor) ? menor : agora - 28 * DIA_MS
  } else {
    // Começa à meia-noite (Brasília) do primeiro dia da janela, como o YouTube.
    const primeiroDia = diaSP(agora - (Number(periodo) - 1) * DIA_MS)
    inicio = new Date(`${primeiroDia}T00:00:00-03:00`).getTime()
  }

  const dentro = aplicarRegras(pessoas, regras).filter((pessoa) => {
    const quando = entradaDe(pessoa)
    return Number.isFinite(quando) && quando >= inicio && quando <= agora && passaBusca(pessoa)
  })
  return { inicio, fim: agora, pessoas: dentro }
}

export function agrupar(pessoas: RegistroAgrupado[], dim: Dimensao): { grupos: Grupo[]; total: Valores } {
  const mapa = new Map<string, Grupo>()
  const total = vazio()
  for (const pessoa of pessoas) {
    const chave = chaveDe(pessoa, dim)
    let grupo = mapa.get(chave)
    if (!grupo) {
      const rotulo = dim === 'pessoa' ? pessoa.nome || pessoa.email || pessoa.telefone || '—' : chave
      grupo = { chave, rotulo, ...vazio(), pessoa: dim === 'pessoa' ? pessoa : undefined }
      mapa.set(chave, grupo)
    }
    somar(grupo, pessoa)
    somar(total, pessoa)
  }
  return { grupos: [...mapa.values()], total }
}

/** Chave do balde (dia, semana começando na segunda, ou mês) de um dia AAAA-MM-DD. */
export function baldeDe(dia: string, gran: Granularidade): string {
  if (gran === 'dia') return dia
  if (gran === 'mes') return dia.slice(0, 7)
  const data = new Date(`${dia}T12:00:00Z`)
  const recuo = (data.getUTCDay() + 6) % 7
  return new Date(data.getTime() - recuo * DIA_MS).toISOString().slice(0, 10)
}

/** Todos os baldes do período, em ordem, mesmo os vazios (o gráfico não pode pular dias). */
export function baldesDoPeriodo(inicio: number, fim: number, gran: Granularidade): string[] {
  const baldes: string[] = []
  const vistos = new Set<string>()
  for (let ms = inicio; ms <= fim + DIA_MS / 2; ms += DIA_MS) {
    const balde = baldeDe(diaSP(Math.min(ms, fim)), gran)
    if (!vistos.has(balde)) {
      vistos.add(balde)
      baldes.push(balde)
    }
  }
  return baldes
}

export type Ponto = { balde: string } & Record<string, number | string>

/**
 * Série do gráfico: um ponto por balde, com o valor da métrica para cada grupo marcado
 * e para o "total" (todas as pessoas do recorte).
 */
export function serie(recorte: Recorte, dim: Dimensao, marcados: string[], metrica: Metrica, gran: Granularidade): Ponto[] {
  const baldes = baldesDoPeriodo(recorte.inicio, recorte.fim, gran)
  const acumulado = new Map<string, Map<string, Valores>>()
  for (const balde of baldes) acumulado.set(balde, new Map())
  const quer = new Set(marcados)

  for (const pessoa of recorte.pessoas) {
    const balde = baldeDe(diaSP(entradaDe(pessoa)), gran)
    const porGrupo = acumulado.get(balde)
    if (!porGrupo) continue
    const chaves = ['__total']
    const chave = chaveDe(pessoa, dim)
    if (quer.has(chave)) chaves.push(chave)
    for (const c of chaves) {
      let valores = porGrupo.get(c)
      if (!valores) porGrupo.set(c, (valores = vazio()))
      somar(valores, pessoa)
    }
  }

  return baldes.map((balde) => {
    const porGrupo = acumulado.get(balde)!
    const ponto: Ponto = { balde }
    for (const c of ['__total', ...marcados]) ponto[c] = valorDa(metrica, porGrupo.get(c) ?? vazio())
    return ponto
  })
}

export function rotuloDoBalde(balde: string, gran: Granularidade, curto = false): string {
  if (gran === 'mes') {
    const [ano, mes] = balde.split('-').map(Number)
    return new Date(Date.UTC(ano, mes - 1, 15)).toLocaleDateString('pt-BR', { month: 'short', year: curto ? '2-digit' : 'numeric', timeZone: 'UTC' })
  }
  const data = new Date(`${balde}T12:00:00Z`)
  const texto = data.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...(curto ? {} : { year: 'numeric' }), timeZone: 'UTC' })
  return gran === 'semana' && !curto ? `Semana de ${texto}` : texto
}

/**
 * Cálculos do "Modo avançado" dos Registros (tela cheia no estilo do YouTube Analytics):
 * agrupa as pessoas por uma dimensão, soma as métricas de cada grupo e monta a série do gráfico.
 * Sem React: dá para testar com node --test.
 */
import { paginaDaPessoa } from './contatos.ts'
import { campanhaDe, STATUS_ROTULO, type RegistroAgrupado } from './mergeRegistros.ts'
import { aplicarRegras, projetoDe, receitaDe, type Regra } from './filtros.ts'

export { receitaDe }

export type Dimensao = 'pagina' | 'campanha' | 'canal' | 'projeto' | 'situacao' | 'criativo' | 'pessoa'
export type Periodo = '7' | '28' | '90' | '365' | 'tudo'
export type Granularidade = 'dia' | 'semana' | 'mes'
export type Metrica = 'pessoas' | 'compraram' | 'pix' | 'abandonaram' | 'conversao' | 'receita'

export const DIMENSOES: { id: Dimensao; rotulo: string }[] = [
  { id: 'pagina', rotulo: 'Página' },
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
    case 'pagina':
      return paginaDaPessoa(pessoa)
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

type TipoFato = 'venda' | 'pix' | 'abandono'

/** O que aconteceu com a pessoa e quando: cada número conta pela data do próprio acontecimento. */
interface Fatos {
  entrada: number
  eventos: { tipo: TipoFato; quando: number; valor: number }[]
}

const TIPO_POR_CATEGORIA: Partial<Record<string, TipoFato>> = { venda: 'venda', pix_boleto: 'pix', abandono: 'abandono' }
const cacheFatos = new WeakMap<RegistroAgrupado, Fatos>()

export function fatosDe(pessoa: RegistroAgrupado): Fatos {
  const guardado = cacheFatos.get(pessoa)
  if (guardado) return guardado
  const eventos: Fatos['eventos'] = []
  const vendasVistas = new Set<string>()
  for (const passagem of pessoa.historico) {
    const tipo = passagem.categoria ? TIPO_POR_CATEGORIA[passagem.categoria] : undefined
    const quando = new Date(passagem.data || '').getTime()
    if (!tipo || !Number.isFinite(quando)) continue
    if (tipo === 'venda' && passagem.transacao) {
      // A mesma transação/parcela pode estar em duas planilhas: conta uma vez.
      const chave = `${passagem.transacao}:${passagem.recorrencia ?? 1}`
      if (vendasVistas.has(chave)) continue
      vendasVistas.add(chave)
    }
    eventos.push({ tipo, quando, valor: tipo === 'venda' && typeof passagem.valor === 'number' ? passagem.valor : 0 })
  }
  const fatos = { entrada: entradaDe(pessoa), eventos }
  cacheFatos.set(pessoa, fatos)
  return fatos
}

/** A pessoa fez alguma coisa na janela (entrou, comprou, gerou Pix ou abandonou)? */
function ativaEm(pessoa: RegistroAgrupado, inicio: number, fim: number): boolean {
  const { entrada, eventos } = fatosDe(pessoa)
  if (entrada >= inicio && entrada <= fim) return true
  return eventos.some((e) => e.quando >= inicio && e.quando <= fim)
}

/** Soma uma pessoa na janela: pessoas pela entrada; compras, Pix e abandonos pela data de cada um. */
function somar(alvo: Valores, pessoa: RegistroAgrupado, inicio: number, fim: number) {
  const { entrada, eventos } = fatosDe(pessoa)
  if (entrada >= inicio && entrada <= fim) alvo.pessoas++
  let comprou = false
  let gerou = false
  let abandonou = false
  for (const evento of eventos) {
    if (evento.quando < inicio || evento.quando > fim) continue
    if (evento.tipo === 'venda') {
      comprou = true
      alvo.receita += evento.valor
    } else if (evento.tipo === 'pix') gerou = true
    else abandonou = true
  }
  if (comprou) alvo.compraram++
  if (gerou) alvo.pix++
  if (abandonou) alvo.abandonaram++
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

export interface Janela {
  inicio: number
  fim: number
}

export interface Recorte extends Janela {
  /** Quem fez alguma coisa no período (entrou, comprou, gerou Pix ou abandonou) e passa nos filtros. */
  pessoas: RegistroAgrupado[]
  /** O mesmo na janela de mesmo tamanho logo antes (null em "Todo o período"). */
  anteriores: RegistroAgrupado[] | null
  janelaAnterior: Janela | null
}

/** Pessoas com alguma atividade no período que passam nas regras de filtro e na busca. */
export function recortar(
  pessoas: RegistroAgrupado[],
  { periodo, regras = [], busca = '', agora = Date.now() }: { periodo: Periodo; regras?: Regra[]; busca?: string; agora?: number },
): Recorte {
  const termo = busca.trim().toLowerCase()
  const passaBusca = (pessoa: RegistroAgrupado) =>
    !termo ||
    [pessoa.nome, pessoa.email, pessoa.telefone, pessoa.campanha, campanhaDe(pessoa), pessoa.criativo, pessoa.canal, pessoa.aba].some((campo) =>
      campo?.toLowerCase().includes(termo),
    )

  let inicio: number
  if (periodo === 'tudo') {
    let menor = Infinity
    for (const pessoa of pessoas) {
      const { entrada, eventos } = fatosDe(pessoa)
      for (const quando of [entrada, ...eventos.map((e) => e.quando)]) if (quando < menor) menor = quando
    }
    inicio = Number.isFinite(menor) ? menor : agora - 28 * DIA_MS
  } else {
    // Começa à meia-noite (Brasília) do primeiro dia da janela, como o YouTube.
    const primeiroDia = diaSP(agora - (Number(periodo) - 1) * DIA_MS)
    inicio = new Date(`${primeiroDia}T00:00:00-03:00`).getTime()
  }

  const base = aplicarRegras(pessoas, regras).filter(passaBusca)
  const janelaAnterior = periodo === 'tudo' ? null : { inicio: inicio - (agora - inicio), fim: inicio - 1 }
  return {
    inicio,
    fim: agora,
    pessoas: base.filter((pessoa) => ativaEm(pessoa, inicio, agora)),
    anteriores: janelaAnterior ? base.filter((pessoa) => ativaEm(pessoa, janelaAnterior.inicio, janelaAnterior.fim)) : null,
    janelaAnterior,
  }
}

/** Soma de todas as pessoas na janela (o "Total"). */
export function somarTodos(pessoas: RegistroAgrupado[], janela: Janela): Valores {
  const total = vazio()
  for (const pessoa of pessoas) somar(total, pessoa, janela.inicio, janela.fim)
  return total
}

/** Variação contra o período anterior (0,25 = +25%); null quando não dá para comparar. */
export function variacao(atual: number, anterior: number | undefined): number | null {
  if (anterior === undefined || !Number.isFinite(anterior)) return null
  if (anterior === 0) return atual === 0 ? 0 : null
  return (atual - anterior) / anterior
}

export function agrupar(recorte: Recorte, dim: Dimensao): { grupos: Grupo[]; total: Valores } {
  const mapa = new Map<string, Grupo>()
  const total = vazio()
  for (const pessoa of recorte.pessoas) {
    const chave = chaveDe(pessoa, dim)
    let grupo = mapa.get(chave)
    if (!grupo) {
      const rotulo = dim === 'pessoa' ? pessoa.nome || pessoa.email || pessoa.telefone || '—' : chave
      grupo = { chave, rotulo, ...vazio(), pessoa: dim === 'pessoa' ? pessoa : undefined }
      mapa.set(chave, grupo)
    }
    somar(grupo, pessoa, recorte.inicio, recorte.fim)
    somar(total, pessoa, recorte.inicio, recorte.fim)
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
 * Série do gráfico: um ponto por balde, com o valor da métrica para cada grupo marcado e para o "total".
 * Cada acontecimento cai no balde do próprio dia (a venda no dia da venda, o cadastro no dia do cadastro).
 */
export function serie(recorte: Recorte, dim: Dimensao, marcados: string[], metrica: Metrica, gran: Granularidade): Ponto[] {
  const baldes = baldesDoPeriodo(recorte.inicio, recorte.fim, gran)
  const acumulado = new Map<string, Map<string, Valores>>()
  for (const balde of baldes) acumulado.set(balde, new Map())
  const quer = new Set(marcados)
  const dentro = (quando: number) => quando >= recorte.inicio && quando <= recorte.fim

  for (const pessoa of recorte.pessoas) {
    const chave = chaveDe(pessoa, dim)
    const chaves = quer.has(chave) ? ['__total', chave] : ['__total']
    const { entrada, eventos } = fatosDe(pessoa)
    // Por balde: a pessoa conta uma vez em "compraram" mesmo com duas compras no mesmo dia.
    const porBalde = new Map<string, Valores>()
    const pegar = (quando: number) => {
      const balde = baldeDe(diaSP(quando), gran)
      let v = porBalde.get(balde)
      if (!v) porBalde.set(balde, (v = vazio()))
      return v
    }
    if (dentro(entrada)) pegar(entrada).pessoas = 1
    for (const evento of eventos) {
      if (!dentro(evento.quando)) continue
      const v = pegar(evento.quando)
      if (evento.tipo === 'venda') {
        v.compraram = 1
        v.receita += evento.valor
      } else if (evento.tipo === 'pix') v.pix = 1
      else v.abandonaram = 1
    }
    for (const [balde, v] of porBalde) {
      const porGrupo = acumulado.get(balde)
      if (!porGrupo) continue
      for (const c of chaves) {
        let alvo = porGrupo.get(c)
        if (!alvo) porGrupo.set(c, (alvo = vazio()))
        alvo.pessoas += v.pessoas
        alvo.compraram += v.compraram
        alvo.pix += v.pix
        alvo.abandonaram += v.abandonaram
        alvo.receita += v.receita
      }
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

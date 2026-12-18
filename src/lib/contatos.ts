import type { LeadRico } from './leadsAnalytics.ts'
import { acharPessoa, campanhaDe, type RegistroAgrupado } from './mergeRegistros.ts'
import { alunoPorNomeEProduto, anotarCompra, type CompradoresPorNome } from './contato.ts'

/**
 * Contas da página Contatos: uma linha por PESSOA, juntando o que veio dos registros (todos os projetos e a Hotmart)
 * com o que só o lead tem (respostas, interesse, estado). Serve às abas Pessoas e Números.
 */

export type SituacaoPessoa = 'aluno' | 'quente' | 'novo' | 'cadastro'

const DIA = 86_400_000

export interface Contato {
  id: string
  pessoa: RegistroAgrupado
  /** O cadastro mais recente da pessoa no site (null quando ela só existe nos eventos da Hotmart). */
  rico: LeadRico | null
  /** Primeiro contato e última passagem, em ms (0 sem data). */
  ts: number
  ultima: number
  situacao: SituacaoPessoa
  /** Chegou à página de pagamento (Pix, boleto, carrinho ou compra). */
  checkout: boolean
  comprou: boolean
  /** Projetos em que se cadastrou (chave "tipo||nome"), sem os eventos da Hotmart. */
  projetos: string[]
}

export function chaveProjeto(item: { planilha: string; aba: string }): string {
  return `${item.planilha}||${item.aba}`
}

/** "Essentials||Live" → "Essentials Live"; "Mentoria particular||Particular" → "Mentoria particular". */
export function rotuloProjeto(chave: string): string {
  const [tipo, nome = ''] = chave.split('||')
  if (!nome || tipo.toLowerCase().includes(nome.toLowerCase())) return tipo
  if (nome === 'Geral') return tipo
  return `${tipo === 'Workshops' ? 'Workshop' : tipo} ${nome}`
}

const PAGINA_DO_PROJETO: Record<string, string> = {
  'Essentials||Geral': 'Essentials (página principal)',
  'Mentoria particular||Particular': 'Mentoria Particular',
}

/**
 * Página por onde a pessoa veio: a da compra; sem ela, a do último checkout; sem ele, a do último cadastro.
 * Os nomes são os da tela Recuperar (PAGINAS em server/recuperacao.js).
 */
export function paginaDaPessoa(pessoa: Pick<RegistroAgrupado, 'historico'>): string {
  const { historico } = pessoa // já vem do mais recente para o mais antigo
  const evento = historico.find((p) => p.categoria === 'venda' && p.pagina) ?? historico.find((p) => p.pagina)
  if (evento?.pagina) return evento.pagina
  const cadastro = historico.find((p) => !p.categoria && p.planilha)
  if (cadastro) return PAGINA_DO_PROJETO[chaveProjeto(cadastro)] ?? rotuloProjeto(chaveProjeto(cadastro))
  const produto = historico.find((p) => p.produto)?.produto
  if (!produto) return 'Sem página'
  return produto === 'Essentials' ? 'Essentials (página não identificada)' : produto
}

/** Produtos dos checkouts da pessoa (Pix/boleto, carrinho, boleto vencido...), sem as compras. */
export function produtosDoCheckout(pessoa: Pick<RegistroAgrupado, 'historico'>): string[] {
  return pessoa.historico.filter((passagem) => passagem.categoria && passagem.categoria !== 'venda' && passagem.produto).map((passagem) => passagem.produto as string)
}

function ms(iso: string): number {
  const valor = iso ? new Date(iso).getTime() : NaN
  return Number.isFinite(valor) ? valor : 0
}

export function montarContatos(pessoas: RegistroAgrupado[], ricos: LeadRico[], agora = Date.now()): Contato[] {
  const ricoDaPessoa = new Map<RegistroAgrupado, LeadRico>()
  for (const rico of ricos) {
    const pessoa = acharPessoa(pessoas, { email: rico.email, telefone: rico.telefone })
    if (!pessoa) continue
    const atual = ricoDaPessoa.get(pessoa)
    if (!atual || rico.ts > atual.ts) ricoDaPessoa.set(pessoa, rico)
  }

  const comprouDe = (pessoa: RegistroAgrupado) => pessoa.status === 'comprou' || Boolean(ricoDaPessoa.get(pessoa)?.comprou)
  // Mesma pessoa com outro e-mail e outro telefone: nome completo igual ao de quem comprou E checkout do mesmo produto.
  const compradores: CompradoresPorNome = new Map()
  for (const pessoa of pessoas) {
    for (const passagem of pessoa.historico) if (passagem.categoria === 'venda') anotarCompra(compradores, pessoa.nome, passagem.produto)
  }

  return pessoas.map((pessoa, indice) => {
    const rico = ricoDaPessoa.get(pessoa) ?? null
    const ts = ms(pessoa.primeiraEm)
    const comprou = comprouDe(pessoa)
    const checkout = comprou || pessoa.status === 'pagamento_gerado' || pessoa.status === 'abandonou' || Boolean(rico?.checkout)
    const jaEAluno = comprou || (checkout && alunoPorNomeEProduto(compradores, pessoa.nome, produtosDoCheckout(pessoa)))
    let situacao: SituacaoPessoa = 'cadastro'
    if (jaEAluno) situacao = 'aluno'
    else if (checkout) situacao = 'quente'
    else if (ts && agora - ts < DIA) situacao = 'novo'
    const projetos = [...new Set(pessoa.historico.filter((passagem) => passagem.tipo !== 'evento').map(chaveProjeto))]
    return { id: pessoa.email || pessoa.telefone || `${pessoa.nome}-${indice}`, pessoa, rico, ts, ultima: ms(pessoa.ultimaEm), situacao, checkout, comprou, projetos }
  })
}

export interface LinhaProjeto {
  chave: string
  nome: string
  total: number
}

export interface GrupoProjetos {
  tipo: string
  total: number
  projetos: LinhaProjeto[]
}

/** Pessoas em cada projeto, agrupadas por tipo (Essentials, Workshops, Mentoria), do maior para o menor. */
export function porProjeto(contatos: Contato[]): GrupoProjetos[] {
  const grupos = new Map<string, { pessoas: number; projetos: Map<string, number> }>()
  for (const contato of contatos) {
    const tipos = new Set<string>()
    for (const chave of contato.projetos) {
      const tipo = chave.split('||')[0]
      const grupo = grupos.get(tipo) ?? { pessoas: 0, projetos: new Map<string, number>() }
      grupo.projetos.set(chave, (grupo.projetos.get(chave) ?? 0) + 1)
      // quem está em dois projetos do mesmo tipo conta uma vez só no tipo
      if (!tipos.has(tipo)) grupo.pessoas += 1
      tipos.add(tipo)
      grupos.set(tipo, grupo)
    }
  }
  return [...grupos.entries()]
    .map(([tipo, grupo]) => ({
      tipo,
      total: grupo.pessoas,
      projetos: [...grupo.projetos.entries()].map(([chave, total]) => ({ chave, nome: chave.split('||')[1] || tipo, total })).sort((a, b) => b.total - a.total),
    }))
    .sort((a, b) => b.total - a.total)
}

export type DimensaoRanking = 'canal' | 'campanha' | 'criativo'

export interface LinhaRanking {
  rotulo: string
  total: number
  comprou: number
}

/** Quantas pessoas cada origem, campanha ou anúncio trouxe, e quantas delas compraram. */
export function rankear(contatos: Contato[], dimensao: DimensaoRanking): LinhaRanking[] {
  const mapa = new Map<string, LinhaRanking>()
  for (const { pessoa, comprou } of contatos) {
    const rotulo = dimensao === 'canal' ? pessoa.canal || 'Sem rastreamento' : dimensao === 'campanha' ? campanhaDe(pessoa) : pessoa.criativo.trim()
    if (!rotulo) continue
    const linha = mapa.get(rotulo) ?? { rotulo, total: 0, comprou: 0 }
    linha.total += 1
    if (comprou) linha.comprou += 1
    mapa.set(rotulo, linha)
  }
  return [...mapa.values()].sort((a, b) => b.total - a.total)
}

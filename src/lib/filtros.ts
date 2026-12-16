/**
 * Filtros por regras para as listas de pessoas (Registros e o Modo avançado).
 * Cada regra escolhe um campo e diz se quer só quem TEM aqueles valores ("é") ou tirar quem tem ("não é").
 * Campos de texto aceitam "contém" / "não contém"; números, "pelo menos" / "no máximo"; sim/não, um dos dois.
 * Sem React: dá para testar com node --test.
 */
import { paginaDaPessoa } from './contatos.ts'
import { campanhaDe, STATUS_ROTULO, type CategoriaEvento, type RegistroAgrupado } from './mergeRegistros.ts'

export type TipoCampo = 'lista' | 'texto' | 'numero' | 'sim_nao'
export type Operador = 'em' | 'fora' | 'contem' | 'nao_contem' | 'min' | 'max' | 'sim' | 'nao'

export interface Regra {
  campo: string
  op: Operador
  /** Valores marcados (lista) ou o texto/número digitado (posição 0). */
  valores: string[]
}

export interface Campo {
  id: string
  rotulo: string
  grupo: 'Origem' | 'Pessoa' | 'Compra'
  tipo: TipoCampo
  /** Valores da pessoa neste campo (lista e texto podem ter vários: quem aparece em vários projetos, por exemplo). */
  valores: (pessoa: RegistroAgrupado) => string[]
  /** Só números. */
  numero?: (pessoa: RegistroAgrupado) => number
  /** Formato do número nos rótulos (R$ ou contagem). */
  dinheiro?: boolean
}

const ROTULO_CATEGORIA: Record<CategoriaEvento, string> = {
  venda: 'Compra aprovada',
  pix_boleto: 'Pix/boleto gerado',
  abandono: 'Carrinho abandonado',
  cancelamento: 'Cancelamento/atraso',
  reembolso: 'Reembolso/chargeback',
}

const unicos = (lista: (string | undefined | null)[]) => [...new Set(lista.filter((v): v is string => Boolean(v && v.trim())))]

export function projetoDe(pessoa: Pick<RegistroAgrupado, 'planilha' | 'aba'>): string {
  return pessoa.planilha ? `${pessoa.planilha} · ${pessoa.aba}` : pessoa.aba || 'Sem projeto'
}

/** Soma das vendas aprovadas da pessoa (cada transação/parcela conta uma vez). */
export function receitaDe(pessoa: RegistroAgrupado): number {
  const vistas = new Set<string>()
  let total = 0
  for (const passagem of pessoa.historico) {
    if (passagem.categoria !== 'venda' || typeof passagem.valor !== 'number') continue
    const chave = passagem.transacao ? `${passagem.transacao}:${passagem.recorrencia ?? 1}` : ''
    if (chave) {
      if (vistas.has(chave)) continue
      vistas.add(chave)
    }
    total += passagem.valor
  }
  return total
}

export const CAMPOS: Campo[] = [
  { id: 'pagina', rotulo: 'Página', grupo: 'Origem', tipo: 'lista', valores: (p) => [paginaDaPessoa(p)] },
  { id: 'campanha', rotulo: 'Campanha', grupo: 'Origem', tipo: 'lista', valores: (p) => [campanhaDe(p)] },
  { id: 'canal', rotulo: 'Origem', grupo: 'Origem', tipo: 'lista', valores: (p) => [p.canal || 'Sem rastreamento'] },
  { id: 'criativo', rotulo: 'Criativo', grupo: 'Origem', tipo: 'lista', valores: (p) => [p.criativo || 'Sem criativo'] },
  { id: 'projeto', rotulo: 'Tipo · Projeto (último)', grupo: 'Origem', tipo: 'lista', valores: (p) => [projetoDe(p)] },
  {
    id: 'aparece',
    rotulo: 'Aparece no projeto',
    grupo: 'Origem',
    tipo: 'lista',
    valores: (p) => unicos(p.aparece.map((item) => projetoDe(item))),
  },
  { id: 'situacao', rotulo: 'Situação', grupo: 'Compra', tipo: 'lista', valores: (p) => [STATUS_ROTULO[p.status]] },
  {
    id: 'passou',
    rotulo: 'Já teve o evento',
    grupo: 'Compra',
    tipo: 'lista',
    valores: (p) => unicos(p.historico.map((passagem) => (passagem.categoria ? ROTULO_CATEGORIA[passagem.categoria] : 'Cadastro (lead)'))),
  },
  { id: 'produto', rotulo: 'Produto', grupo: 'Compra', tipo: 'lista', valores: (p) => unicos(p.historico.map((passagem) => passagem.produto)) },
  { id: 'pagamento', rotulo: 'Forma de pagamento', grupo: 'Compra', tipo: 'lista', valores: (p) => unicos(p.historico.map((passagem) => passagem.pagamento)) },
  { id: 'receita', rotulo: 'Receita (R$)', grupo: 'Compra', tipo: 'numero', valores: () => [], numero: receitaDe, dinheiro: true },
  { id: 'nome', rotulo: 'Nome', grupo: 'Pessoa', tipo: 'texto', valores: (p) => unicos([p.nome, ...p.historico.map((x) => x.nome)]) },
  { id: 'email', rotulo: 'E-mail', grupo: 'Pessoa', tipo: 'texto', valores: (p) => unicos([p.email, ...p.historico.map((x) => x.email)]) },
  { id: 'telefone', rotulo: 'Telefone', grupo: 'Pessoa', tipo: 'texto', valores: (p) => unicos([p.telefone, ...p.historico.map((x) => x.telefone)]) },
  { id: 'tem_email', rotulo: 'Tem e-mail', grupo: 'Pessoa', tipo: 'sim_nao', valores: (p) => (p.email ? ['sim'] : []) },
  { id: 'tem_telefone', rotulo: 'Tem telefone', grupo: 'Pessoa', tipo: 'sim_nao', valores: (p) => (p.telefone.replace(/\D/g, '').length >= 10 ? ['sim'] : []) },
  { id: 'passagens', rotulo: 'Quantas passagens', grupo: 'Pessoa', tipo: 'numero', valores: () => [], numero: (p) => p.historico.length },
  { id: 'projetos', rotulo: 'Em quantos projetos', grupo: 'Pessoa', tipo: 'numero', valores: () => [], numero: (p) => p.aparece.length },
]

export const CAMPO_POR_ID = new Map(CAMPOS.map((campo) => [campo.id, campo]))

export const OPERADORES: Record<TipoCampo, { id: Operador; rotulo: string }[]> = {
  lista: [
    { id: 'em', rotulo: 'é' },
    { id: 'fora', rotulo: 'não é' },
  ],
  texto: [
    { id: 'contem', rotulo: 'contém' },
    { id: 'nao_contem', rotulo: 'não contém' },
  ],
  numero: [
    { id: 'min', rotulo: 'pelo menos' },
    { id: 'max', rotulo: 'no máximo' },
  ],
  sim_nao: [
    { id: 'sim', rotulo: 'sim' },
    { id: 'nao', rotulo: 'não' },
  ],
}

/** A regra tira gente (aparece em vermelho)? */
export function ehExclusao(regra: Regra): boolean {
  return regra.op === 'fora' || regra.op === 'nao_contem'
}

/** Regra pela metade (sem valor) não filtra nada. */
export function regraCompleta(regra: Regra): boolean {
  const campo = CAMPO_POR_ID.get(regra.campo)
  if (!campo) return false
  if (campo.tipo === 'sim_nao') return true
  if (campo.tipo === 'numero') return regra.valores[0] !== undefined && regra.valores[0] !== '' && Number.isFinite(Number(regra.valores[0]))
  return regra.valores.some((v) => v.trim() !== '')
}

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

export function passa(pessoa: RegistroAgrupado, regra: Regra): boolean {
  const campo = CAMPO_POR_ID.get(regra.campo)
  if (!campo || !regraCompleta(regra)) return true
  switch (regra.op) {
    case 'em':
    case 'fora': {
      const quer = new Set(regra.valores)
      const tem = campo.valores(pessoa).some((valor) => quer.has(valor))
      return regra.op === 'em' ? tem : !tem
    }
    case 'contem':
    case 'nao_contem': {
      const termos = regra.valores.map(normalizar).filter(Boolean)
      const textos = campo.valores(pessoa).map(normalizar)
      const tem = termos.some((termo) => textos.some((texto) => texto.includes(termo)))
      return regra.op === 'contem' ? tem : !tem
    }
    case 'min':
    case 'max': {
      const valor = campo.numero?.(pessoa) ?? 0
      const limite = Number(regra.valores[0])
      return regra.op === 'min' ? valor >= limite : valor <= limite
    }
    case 'sim':
    case 'nao': {
      const tem = campo.valores(pessoa).length > 0
      return regra.op === 'sim' ? tem : !tem
    }
  }
}

/** Todas as regras ao mesmo tempo (E). Duas regras no mesmo campo também valem juntas. */
export function aplicarRegras(pessoas: RegistroAgrupado[], regras: Regra[]): RegistroAgrupado[] {
  const ativas = regras.filter(regraCompleta)
  if (!ativas.length) return pessoas
  return pessoas.filter((pessoa) => ativas.every((regra) => passa(pessoa, regra)))
}

/** Valores que existem num campo de lista, com quantas pessoas têm cada um (do maior para o menor). */
export function opcoesDe(pessoas: RegistroAgrupado[], campoId: string): { valor: string; total: number }[] {
  const campo = CAMPO_POR_ID.get(campoId)
  if (!campo) return []
  const contagem = new Map<string, number>()
  for (const pessoa of pessoas) for (const valor of campo.valores(pessoa)) contagem.set(valor, (contagem.get(valor) ?? 0) + 1)
  return [...contagem.entries()].map(([valor, total]) => ({ valor, total })).sort((a, b) => b.total - a.total || a.valor.localeCompare(b.valor, 'pt-BR'))
}

/** Texto curto da regra para o chip: "Campanha não é Black Friday, Natal". */
export function descreverRegra(regra: Regra): { campo: string; op: string; valor: string } {
  const campo = CAMPO_POR_ID.get(regra.campo)
  const op = campo ? (OPERADORES[campo.tipo].find((o) => o.id === regra.op)?.rotulo ?? '') : ''
  let valor = ''
  if (campo?.tipo === 'numero') valor = campo.dinheiro ? `R$ ${Number(regra.valores[0]).toLocaleString('pt-BR')}` : String(regra.valores[0] ?? '')
  else if (campo?.tipo !== 'sim_nao') {
    const lista = regra.valores.filter(Boolean)
    valor = lista.length > 2 ? `${lista.slice(0, 2).join(', ')} +${lista.length - 2}` : lista.join(', ')
  }
  return { campo: campo?.rotulo ?? regra.campo, op, valor }
}

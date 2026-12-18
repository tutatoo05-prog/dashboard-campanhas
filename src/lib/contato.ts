/**
 * Como o sistema reconhece a mesma pessoa: e-mail sem maiúsculas/espaços ou os 10 últimos dígitos do telefone
 * (ignora o 55 e a formatação). O servidor faz a mesma conta em server/pessoas.js.
 */

export function chaveTelefone(valor: unknown): string {
  const digitos = String(valor ?? '').replace(/\D/g, '')
  return digitos.length >= 10 ? digitos.slice(-10) : ''
}

export function chaveEmail(valor: unknown): string {
  return String(valor ?? '').trim().toLowerCase()
}

/**
 * Nome completo para comparar ("Maria  Conceição Silva" → "maria conceicao silva"). Só vale com nome E sobrenome:
 * um primeiro nome sozinho bateria com gente demais. Não junta pessoas; junto com o produto (alunoPorNomeEProduto),
 * serve só para não chamar de "quente" quem já comprou com outro e-mail e outro telefone.
 */
export function chaveNome(valor: unknown): string {
  const nome = String(valor ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  return nome.length >= 2 ? nome.join(' ') : ''
}

export function chaveProduto(valor: unknown): string {
  return String(valor ?? '').trim().toLowerCase()
}

/** "nome completo" → produtos que alguém com esse nome comprou. */
export type CompradoresPorNome = Map<string, Set<string>>

export function anotarCompra(mapa: CompradoresPorNome, nome: unknown, produto: unknown): void {
  const chave = chaveNome(nome)
  const item = chaveProduto(produto)
  if (!chave || !item) return
  mapa.set(chave, (mapa.get(chave) ?? new Set()).add(item))
}

/**
 * A mesma pessoa que comprou com outro e-mail e outro telefone: o nome completo é igual E ela foi ao checkout
 * de um produto que esse nome já comprou. Sem as duas coisas, continua quente.
 */
export function alunoPorNomeEProduto(mapa: CompradoresPorNome, nome: unknown, produtosDoCheckout: Iterable<unknown>): boolean {
  const comprados = mapa.get(chaveNome(nome))
  if (!comprados) return false
  for (const produto of produtosDoCheckout) if (comprados.has(chaveProduto(produto))) return true
  return false
}

/** "maria SILVA" → "Maria" ("" quando não há nome). */
export function primeiroNome(nome: string | null | undefined): string {
  const primeiro = (nome ?? '').trim().split(/\s+/)[0] ?? ''
  return primeiro ? primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase() : ''
}

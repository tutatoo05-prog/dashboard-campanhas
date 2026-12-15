/**
 * Contas da tela Início: vendas de um período (pela data da venda), o período anterior de mesmo tamanho
 * e a variação entre os dois. Puro, sem React, para dar para testar.
 */

const COMPRA_INVALIDA = /cancel|reembols|chargeback|refund|estorn/i

/** Venda que conta: não cancelada/reembolsada e não é um evento (carrinho abandonado, Pix gerado...). */
export function vendaValida(compra) {
  if (!compra || compra.evento) return false
  return !COMPRA_INVALIDA.test(compra.status ?? '') && !compra.canceledAt
}

function diaLocal(valor) {
  const d = new Date(valor ?? '')
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Dia (AAAA-MM-DD, horário local) em que a venda aconteceu. */
export function diaDaVenda(compra) {
  return diaLocal(compra.createdAt ?? compra.data)
}

/** Quantidade e receita das vendas válidas entre since e until (inclusive, AAAA-MM-DD). */
export function vendasNoPeriodo(compras, since, until) {
  let quantidade = 0
  let receita = 0
  for (const compra of compras ?? []) {
    if (!vendaValida(compra)) continue
    const dia = diaDaVenda(compra)
    if (!dia || dia < since || dia > until) continue
    quantidade += 1
    if (typeof compra.valor === 'number') receita += compra.valor
  }
  return { quantidade, receita }
}

/** Receita das vendas válidas dia a dia, de since a until, com zero nos dias sem venda. */
export function receitaPorDia(compras, since, until) {
  const dias = new Map()
  for (let dia = since; dia <= until; dia = somarDias(dia, 1)) dias.set(dia, 0)
  for (const compra of compras ?? []) {
    if (!vendaValida(compra) || typeof compra.valor !== 'number') continue
    const dia = diaDaVenda(compra)
    if (dias.has(dia)) dias.set(dia, dias.get(dia) + compra.valor)
  }
  return [...dias].map(([date, receita]) => ({ date, receita }))
}

export function somarDias(dia, n) {
  const [a, m, d] = dia.split('-').map(Number)
  return diaLocal(new Date(a, m - 1, d + n))
}

/** Período anterior com o mesmo número de dias, logo antes de since. */
export function periodoAnterior(since, until) {
  const [a1, m1, d1] = since.split('-').map(Number)
  const [a2, m2, d2] = until.split('-').map(Number)
  const dias = Math.round((new Date(a2, m2 - 1, d2) - new Date(a1, m1 - 1, d1)) / 864e5) + 1
  return { since: somarDias(since, -dias), until: somarDias(since, -1), dias }
}

/** Variação percentual de anterior para atual (null quando não dá para comparar). */
export function variacao(atual, anterior) {
  if (anterior == null || !Number.isFinite(anterior)) return null
  if (anterior === 0) return atual > 0 ? 100 : null
  return ((atual - anterior) / anterior) * 100
}

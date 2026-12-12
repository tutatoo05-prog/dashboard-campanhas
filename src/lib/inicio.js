/**
 * Contas da tela Início: vendas de um período (pela data da venda), o período anterior de mesmo tamanho
 * e a frase-resumo do topo. Puro, sem React, para dar para testar.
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

function somarDias(dia, n) {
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

function plural(n, um, varios) {
  return `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`
}

/**
 * Frase curta do topo: o que aconteceu no período e o que pede atenção, em linguagem simples.
 * Ex.: "Nos últimos 7 dias: 3 vendas e 120 leads. 2 campanhas pedem ajuste."
 */
export function fraseDoPeriodo({ rotulo, vendas, leads, pendencias }) {
  const partes = []
  if (vendas != null) partes.push(plural(vendas, 'venda', 'vendas'))
  if (leads != null) partes.push(plural(leads, 'lead', 'leads'))
  let frase = partes.length ? `${rotulo}: ${partes.join(' e ')}.` : ''
  if (pendencias > 0) frase += ` ${plural(pendencias, 'coisa pede', 'coisas pedem')} sua atenção.`
  else if (partes.length) frase += ' Nada pendente por aqui.'
  return frase.trim()
}

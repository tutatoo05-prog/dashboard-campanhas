import { test } from 'node:test'
import assert from 'node:assert/strict'
import { vendaValida, vendasNoPeriodo, periodoAnterior, variacao, fraseDoPeriodo } from './inicio.js'

const local = (dia, hora = 12) => {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(a, m - 1, d, hora).toISOString()
}

test('venda válida ignora canceladas, reembolsos e eventos', () => {
  assert.equal(vendaValida({ status: 'aprovado' }), true)
  assert.equal(vendaValida({ status: 'cancelado' }), false)
  assert.equal(vendaValida({ status: 'REFUNDED' }), false)
  assert.equal(vendaValida({ status: 'aprovado', canceledAt: '2026-01-01' }), false)
  assert.equal(vendaValida({ evento: 'Carrinho abandonado' }), false)
})

test('vendas do período contam pela data da venda, inclusive nas pontas', () => {
  const compras = [
    { createdAt: local('2026-12-01'), valor: 100 },
    { createdAt: local('2026-12-07', 23), valor: 50 },
    { createdAt: local('2026-12-08'), valor: 999 },
    { data: local('2026-12-03'), valor: null },
    { createdAt: local('2026-12-04'), valor: 70, status: 'cancelado' },
  ]
  assert.deepEqual(vendasNoPeriodo(compras, '2026-12-01', '2026-12-07'), { quantidade: 3, receita: 150 })
})

test('período anterior tem o mesmo tamanho e termina na véspera', () => {
  assert.deepEqual(periodoAnterior('2026-12-06', '2026-12-12'), { since: '2026-11-29', until: '2026-12-05', dias: 7 })
  assert.deepEqual(periodoAnterior('2026-03-01', '2026-03-01'), { since: '2026-02-28', until: '2026-02-28', dias: 1 })
})

test('variação e frase do período', () => {
  assert.equal(variacao(150, 100), 50)
  assert.equal(variacao(5, 0), 100)
  assert.equal(variacao(0, 0), null)
  assert.equal(variacao(5, null), null)
  assert.equal(
    fraseDoPeriodo({ rotulo: 'Últimos 7 dias', vendas: 3, leads: 1, pendencias: 2 }),
    'Últimos 7 dias: 3 vendas e 1 lead. 2 coisas pedem sua atenção.',
  )
  assert.equal(fraseDoPeriodo({ rotulo: 'Hoje', vendas: 1, leads: null, pendencias: 0 }), 'Hoje: 1 venda. Nada pendente por aqui.')
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { agruparRegistros } from './mergeRegistros.ts'
import { aplicarRegras, descreverRegra, opcoesDe, regraCompleta } from './filtros.ts'

function linha(parcial) {
  return { planilha: 'Tracking', aba: 'Leads', tipo: 'lead', nome: '', email: '', telefone: '', data: '2026-12-01T10:00:00Z', canal: 'Meta Ads', campanha: '', criativo: '', ...parcial }
}

const pessoas = agruparRegistros([
  linha({ nome: 'Ana Júlia', email: 'ana@x.com', campanha: 'Black' }),
  linha({ aba: 'Vendas aprovadas', tipo: 'evento', email: 'ana@x.com', valor: 300, transacao: 'T1', produto: 'Essentials', pagamento: 'Pix', campanha: 'Black' }),
  linha({ nome: 'Bia', email: 'bia@x.com', telefone: '63992125838', campanha: 'Natal' }),
  linha({ planilha: 'Workshops', aba: 'Dezembro', nome: 'Bia', email: 'bia@x.com', campanha: 'Natal' }),
  linha({ nome: 'Caio', email: '', telefone: '', campanha: '', canal: '' }),
])
const nomes = (lista) => lista.map((p) => p.nome).sort()

test('"é" deixa só quem tem o valor e "não é" tira', () => {
  assert.deepEqual(nomes(aplicarRegras(pessoas, [{ campo: 'campanha', op: 'em', valores: ['Black', 'Natal'] }])), ['Ana Júlia', 'Bia'])
  assert.deepEqual(nomes(aplicarRegras(pessoas, [{ campo: 'campanha', op: 'fora', valores: ['Black'] }])), ['Bia', 'Caio'])
  assert.deepEqual(nomes(aplicarRegras(pessoas, [{ campo: 'canal', op: 'fora', valores: ['Sem rastreamento'] }])), ['Ana Júlia', 'Bia'])
})

test('campo com vários valores: aparece em qualquer projeto', () => {
  assert.deepEqual(nomes(aplicarRegras(pessoas, [{ campo: 'aparece', op: 'em', valores: ['Workshops · Dezembro'] }])), ['Bia'])
  assert.deepEqual(nomes(aplicarRegras(pessoas, [{ campo: 'passou', op: 'em', valores: ['Compra aprovada'] }])), ['Ana Júlia'])
})

test('texto sem acento, número, sim/não e regras juntas', () => {
  assert.deepEqual(nomes(aplicarRegras(pessoas, [{ campo: 'nome', op: 'contem', valores: ['julia'] }])), ['Ana Júlia'])
  assert.deepEqual(nomes(aplicarRegras(pessoas, [{ campo: 'receita', op: 'min', valores: ['100'] }])), ['Ana Júlia'])
  assert.deepEqual(nomes(aplicarRegras(pessoas, [{ campo: 'tem_email', op: 'nao', valores: [] }])), ['Caio'])
  assert.deepEqual(
    nomes(aplicarRegras(pessoas, [{ campo: 'tem_email', op: 'sim', valores: [] }, { campo: 'produto', op: 'fora', valores: ['Essentials'] }])),
    ['Bia'],
  )
})

test('regra pela metade não filtra; opções vêm com contagem; chip descreve a regra', () => {
  assert.equal(regraCompleta({ campo: 'campanha', op: 'em', valores: [] }), false)
  assert.equal(aplicarRegras(pessoas, [{ campo: 'receita', op: 'min', valores: [''] }]).length, 3)
  assert.deepEqual(opcoesDe(pessoas, 'campanha')[0], { valor: 'Black', total: 1 })
  assert.deepEqual(descreverRegra({ campo: 'campanha', op: 'fora', valores: ['A', 'B', 'C'] }), { campo: 'Campanha', op: 'não é', valor: 'A, B +1' })
})

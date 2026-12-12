import assert from 'node:assert/strict'
import { test } from 'node:test'
import { agruparRegistros } from './mergeRegistros.ts'
import { agrupar, baldeDe, baldesDoPeriodo, receitaDe, recortar, serie, somarTodos, variacao } from './explorador.ts'

function linha(parcial) {
  return {
    planilha: 'Tracking Essentials',
    aba: 'Leads',
    tipo: 'lead',
    nome: '',
    email: '',
    telefone: '',
    data: '',
    canal: 'Meta Ads',
    campanha: '',
    criativo: '',
    ...parcial,
  }
}

const AGORA = new Date('2026-12-12T15:00:00-03:00').getTime()

const pessoas = agruparRegistros([
  linha({ nome: 'Ana', email: 'ana@x.com', data: '2026-12-10T10:00:00-03:00', campanha: 'Black' }),
  linha({ aba: 'Vendas aprovadas', tipo: 'evento', nome: 'Ana', email: 'ana@x.com', data: '2026-12-11T10:00:00-03:00', valor: 100, transacao: 'T1', campanha: 'Black' }),
  linha({ nome: 'Bia', email: 'bia@x.com', data: '2026-12-12T09:00:00-03:00', campanha: 'Black' }),
  linha({ nome: 'Caio', email: 'caio@x.com', data: '2026-12-01T09:00:00-03:00', campanha: 'Natal', canal: '' }),
  linha({ nome: 'Velho', email: 'velho@x.com', data: '2026-10-01T09:00:00-03:00', campanha: 'Antiga' }),
])

test('recorte de 7 dias deixa de fora quem entrou antes da janela', () => {
  const recorte = recortar(pessoas, { periodo: '7', agora: AGORA })
  assert.deepEqual(recorte.pessoas.map((p) => p.nome).sort(), ['Ana', 'Bia'])
  assert.equal(new Date(recorte.inicio).toISOString(), '2026-12-06T03:00:00.000Z') // meia-noite de Brasília
})

test('agrupa por campanha somando pessoas, compras e receita', () => {
  const { grupos, total } = agrupar(recortar(pessoas, { periodo: '28', agora: AGORA }), 'campanha')
  const black = grupos.find((g) => g.chave === 'Black')
  assert.equal(black.pessoas, 2)
  assert.equal(black.compraram, 1)
  assert.equal(black.receita, 100)
  assert.equal(total.pessoas, 3)
})

test('filtro e busca restringem o recorte', () => {
  assert.equal(recortar(pessoas, { periodo: 'tudo', agora: AGORA, regras: [{ campo: 'canal', op: 'em', valores: ['Sem rastreamento'] }] }).pessoas.length, 1)
  assert.equal(recortar(pessoas, { periodo: 'tudo', agora: AGORA, busca: 'bia@' }).pessoas.length, 1)
})

test('série diária tem todos os dias, com total e grupos marcados', () => {
  const recorte = recortar(pessoas, { periodo: '7', agora: AGORA })
  const pontos = serie(recorte, 'campanha', ['Black'], 'pessoas', 'dia')
  assert.equal(pontos.length, 7)
  assert.equal(pontos.at(-1).balde, '2026-12-12')
  assert.equal(pontos.find((p) => p.balde === '2026-12-10').Black, 1)
  assert.equal(pontos.reduce((s, p) => s + p.__total, 0), 2)
})

test('semana começa na segunda e receita não conta a mesma transação duas vezes', () => {
  assert.equal(baldeDe('2026-12-12', 'semana'), '2026-12-07')
  assert.equal(baldeDe('2026-12-07', 'semana'), '2026-12-07')
  assert.equal(baldesDoPeriodo(AGORA - 40 * 86_400_000, AGORA, 'mes').join(), '2026-11,2026-12')
  const [ana] = agruparRegistros([
    linha({ aba: 'Vendas aprovadas', tipo: 'evento', email: 'a@x.com', data: '2026-12-11T10:00:00Z', valor: 50, transacao: 'T9' }),
    linha({ aba: 'Vendas aprovadas', tipo: 'evento', email: 'a@x.com', data: '2026-12-11T10:00:00Z', valor: 50, transacao: 'T9', planilha: 'Outra' }),
  ])
  assert.equal(receitaDe(ana), 50)
})

test('período anterior tem o mesmo tamanho e a variação compara os dois', () => {
  const recorte = recortar(pessoas, { periodo: '7', agora: AGORA })
  // Caio entrou em 01/12: fica na janela anterior (29/11 a 05/12), Velho (01/10) fica fora das duas.
  assert.deepEqual(recorte.anteriores.map((p) => p.nome), ['Caio'])
  assert.equal(somarTodos(recorte.pessoas, recorte).pessoas, 2)
  assert.equal(variacao(2, 1), 1)
  assert.equal(variacao(0, 0), 0)
  assert.equal(variacao(3, 0), null)
  assert.equal(recortar(pessoas, { periodo: 'tudo', agora: AGORA }).anteriores, null)
})

test('venda conta no dia da venda, mesmo de quem se cadastrou antes do período', () => {
  const [dora] = agruparRegistros([
    linha({ nome: 'Dora', email: 'dora@x.com', data: '2026-10-20T10:00:00-03:00', campanha: 'Velha' }),
    linha({ aba: 'Vendas aprovadas', tipo: 'evento', email: 'dora@x.com', data: '2026-12-11T15:00:00-03:00', valor: 500, transacao: 'D1', campanha: 'Velha' }),
    linha({ aba: 'Carrinho abandonado', tipo: 'evento', email: 'dora@x.com', data: '2026-11-01T15:00:00-03:00', campanha: 'Velha' }),
  ])
  const recorte = recortar([dora], { periodo: '7', agora: AGORA })
  assert.equal(recorte.pessoas.length, 1) // está no recorte por ter comprado na semana
  const { total } = agrupar(recorte, 'campanha')
  assert.deepEqual(total, { pessoas: 0, compraram: 1, pix: 0, abandonaram: 0, receita: 500 })
  const pontos = serie(recorte, 'campanha', ['Velha'], 'receita', 'dia')
  assert.equal(pontos.find((p) => p.balde === '2026-12-11').Velha, 500)
  assert.equal(pontos.reduce((s, p) => s + p.__total, 0), 500)
  // O abandono de novembro fica fora desta janela e também da anterior (29/11 a 05/12).
  assert.equal(recorte.anteriores.length, 0)
})

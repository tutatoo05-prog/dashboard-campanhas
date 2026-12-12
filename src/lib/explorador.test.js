import assert from 'node:assert/strict'
import { test } from 'node:test'
import { agruparRegistros } from './mergeRegistros.ts'
import { agrupar, baldeDe, baldesDoPeriodo, receitaDe, recortar, serie } from './explorador.ts'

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
  const { grupos, total } = agrupar(recortar(pessoas, { periodo: '28', agora: AGORA }).pessoas, 'campanha')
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

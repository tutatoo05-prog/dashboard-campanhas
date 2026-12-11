import { test } from 'node:test'
import assert from 'node:assert/strict'
import { corrigirEmail, ErroCorrecao } from './corrigirEmail.js'

const ENV = {}

function falsoBanco() {
  const chamadas = []
  const consultar = async (texto, params) => {
    chamadas.push({ texto, params })
    return { rows: [], rowCount: /update acessos/.test(texto) ? 1 : 0 }
  }
  return { chamadas, consultar }
}

function falsaPlataforma(alunos, { v2 = true } = {}) {
  const trocas = []
  return {
    trocas,
    v2Configurado: () => v2,
    buscarAlunoPorEmail: async (_env, { email }) => alunos[email] ?? null,
    trocarEmailAluno: async (_env, dados) => {
      trocas.push(dados)
      return { status: 200 }
    },
  }
}

test('troca o login na plataforma e o e-mail no dash, e guarda a correção', async () => {
  const banco = falsoBanco()
  const integ = falsaPlataforma({ 'errado@x.com': { id: 42, email: 'errado@x.com' } })
  const r = await corrigirEmail(ENV, { de: ' Errado@X.com ', para: 'Certo@x.com' }, { consultar: banco.consultar, integ })
  assert.equal(r.plataforma, 'trocado')
  assert.deepEqual(integ.trocas, [{ alunoId: 42, email: 'certo@x.com' }])
  assert.equal(r.atualizados.acessos, 1)
  const insert = banco.chamadas.find((c) => /insert into emails_corrigidos/.test(c.texto))
  assert.deepEqual(insert.params.slice(0, 2), ['errado@x.com', 'certo@x.com'])
})

test('dois cadastros na plataforma: recusa sem mexer no dash', async () => {
  const banco = falsoBanco()
  const integ = falsaPlataforma({ 'a@x.com': { id: 1 }, 'b@x.com': { id: 2 } })
  await assert.rejects(corrigirEmail(ENV, { de: 'a@x.com', para: 'b@x.com' }, { consultar: banco.consultar, integ }), (e) => e instanceof ErroCorrecao && e.status === 409)
  assert.equal(banco.chamadas.length, 0)
  assert.equal(integ.trocas.length, 0)
})

test('plataforma já com o e-mail certo: só corrige o dash', async () => {
  const banco = falsoBanco()
  const integ = falsaPlataforma({ 'b@x.com': { id: 2 } })
  const r = await corrigirEmail(ENV, { de: 'a@x.com', para: 'b@x.com' }, { consultar: banco.consultar, integ })
  assert.equal(r.plataforma, 'ja_estava')
  assert.equal(integ.trocas.length, 0)
})

test('sem API V2: corrige o dash e avisa para trocar na mão', async () => {
  const banco = falsoBanco()
  const r = await corrigirEmail(ENV, { de: 'a@x.com', para: 'b@x.com' }, { consultar: banco.consultar, integ: falsaPlataforma({}, { v2: false }) })
  assert.equal(r.plataforma, 'manual')
})

test('e-mail inválido ou igual: recusa', async () => {
  const opcoes = { consultar: falsoBanco().consultar, integ: falsaPlataforma({}) }
  await assert.rejects(corrigirEmail(ENV, { de: 'a@x.com', para: 'nao-e-email' }, opcoes), (e) => e.status === 400)
  await assert.rejects(corrigirEmail(ENV, { de: 'a@x.com', para: 'A@x.com' }, opcoes), (e) => e.status === 400)
})

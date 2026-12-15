import test from 'node:test'
import assert from 'node:assert/strict'
import { codigoDaCampanha, comNomeDaCampanha } from './nomesCampanhas.js'

const env = { META_ACCESS_TOKEN: 'teste' }
const erro = (code) => Object.assign(new Error('x'), { metaCode: code })

test('só reconhece código da Meta', () => {
  assert.equal(codigoDaCampanha('ID 120252783384070136'), '120252783384070136')
  assert.equal(codigoDaCampanha('120252783384070136'), '120252783384070136')
  assert.equal(codigoDaCampanha('Workshop 12/25'), null)
  assert.equal(codigoDaCampanha(undefined), null)
})

test('troca o código pelo nome, pergunta uma vez só e não mexe no resto', async () => {
  let pedidos = 0
  const buscar = async (_caminho, { fields }) => {
    pedidos += 1
    if (fields.includes('campaign')) throw erro(100)
    return { name: 'Inscrições' }
  }
  const lista = [{ campanha: 'ID 1111111111' }, { campanha: '1111111111' }, { campanha: 'live' }, { campanha: '' }]
  const nomes = (await comNomeDaCampanha(env, lista, { buscar })).map((item) => item.campanha)
  assert.deepEqual(nomes, ['Inscrições', 'Inscrições', 'live', ''])
  await comNomeDaCampanha(env, lista, { buscar })
  assert.equal(pedidos, 2)
  assert.equal(lista[0].campanha, 'ID 1111111111')
})

test('código de anúncio vira o nome da campanha dele', async () => {
  const buscar = async () => ({ name: 'Anúncio 3', campaign: { name: 'Essentials' } })
  assert.equal((await comNomeDaCampanha(env, [{ campanha: '2222222222' }], { buscar }))[0].campanha, 'Essentials')
})

test('Meta com erro, lenta ou sem token: mostra o código', async () => {
  const falha = async () => { throw erro(190) }
  assert.equal((await comNomeDaCampanha(env, [{ campanha: 'ID 3333333333' }], { buscar: falha }))[0].campanha, 'ID 3333333333')
  const lenta = () => new Promise(() => {})
  assert.equal((await comNomeDaCampanha(env, [{ campanha: 'ID 4444444444' }], { buscar: lenta, esperaMs: 10 }))[0].campanha, 'ID 4444444444')
  assert.equal((await comNomeDaCampanha({}, [{ campanha: 'ID 5555555555' }], { buscar: falha }))[0].campanha, 'ID 5555555555')
})

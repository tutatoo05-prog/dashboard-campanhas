import { test } from 'node:test'
import assert from 'node:assert/strict'
import { agruparRegistros } from './mergeRegistros.ts'
import { enriquecerLeads, veioDeAnuncio } from './leadsAnalytics.ts'

const agora = new Date('2026-12-15T12:00:00Z').getTime()
const cadastro = { nome: 'Ana', email: 'ana@x.com', telefone: '', origem: 'essentials', created_at: '2026-07-01T10:00:00Z' }
const evento = (aba, extra) => ({ planilha: 'Hotmart', aba, tipo: 'evento', nome: 'Ana', email: 'ana@x.com', telefone: '', data: '2026-12-15T09:00:00Z', canal: '', campanha: '', criativo: '', ...extra })
const nota = (eventos, lead = cadastro) => enriquecerLeads([lead], [], agruparRegistros(eventos), agora)[0].score

test('o tempo conta desde a última ação de interesse, não desde o cadastro', () => {
  assert.equal(nota([]), 5) // só o e-mail
  assert.equal(nota([evento('Carrinho abandonado')]), 65) // hoje 30 + checkout 30 + e-mail 5
  assert.equal(nota([evento('Boleto e Pix gerados', { data: '2026-12-10T12:00:00Z' })]), 47) // há 5 dias
})

test('parcela, atraso, reembolso e data futura não renovam o interesse', () => {
  assert.equal(nota([evento('Vendas aprovadas', { recorrencia: 3 })]), 35) // checkout 30 + e-mail 5
  assert.equal(nota([evento('Cancelamentos e atrasos')]), 5)
  assert.equal(nota([evento('Reembolsos e chargebacks')]), 5)
  assert.equal(nota([evento('Carrinho abandonado', { data: '2027-01-15T09:00:00Z' })]), 35)
})

test('só anúncio pago ganha os pontos de anúncio', () => {
  assert.equal(nota([], { ...cadastro, campanha: 'Orgânico', criativo: 'orgânico', veio_de: 'organico' }), 5)
  assert.equal(nota([], { ...cadastro, campanha: 'Essentials', veio_de: 'ig', midia: 'paid' }), 10)
  assert.equal(veioDeAnuncio({ campanha: 'Orgânico' }), false)
  assert.equal(veioDeAnuncio({ veio_de: 'ig', midia: 'link_in_bio', campanha: 'bio' }), false)
  assert.equal(veioDeAnuncio({ ad_id: '123', veio_de: 'ig' }), true)
  assert.equal(veioDeAnuncio({ campanha: 'Campanha antiga' }), true)
  assert.equal(veioDeAnuncio({}), false)
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { agruparRegistros, eventosComoRegistros } from './mergeRegistros.ts'
import { montarContatos, paginaDaPessoa, porProjeto, rankear, rotuloProjeto } from './contatos.ts'

const agora = new Date('2026-12-15T12:00:00Z').getTime()
const base = { tipo: 'lead', nome: 'X', email: '', telefone: '', data: '2026-12-01T10:00:00Z', canal: 'Instagram', campanha: '', criativo: '' }
const lead = (extra) => ({ ...base, planilha: 'Essentials', aba: 'Geral', ...extra })
const evento = (aba, extra) => ({ ...base, planilha: 'Hotmart', aba, tipo: 'evento', canal: '', ...extra })

test('a mesma pessoa em vários lugares vira um contato, com a situação certa', () => {
  const pessoas = agruparRegistros([
    lead({ email: 'ana@x.com' }),
    lead({ email: 'ana@x.com', planilha: 'Workshops', aba: 'Irezumi' }),
    evento('Vendas aprovadas', { email: 'ana@x.com', valor: 100 }),
    lead({ email: 'bia@x.com' }),
    evento('Carrinho abandonado', { email: 'bia@x.com' }),
    lead({ email: 'caio@x.com', data: '2026-12-15T09:00:00Z' }),
    lead({ email: 'duda@x.com' }),
  ])
  const contatos = montarContatos(pessoas, [], agora)
  const situacao = Object.fromEntries(contatos.map((c) => [c.pessoa.email, c.situacao]))
  assert.deepEqual(situacao, { 'ana@x.com': 'aluno', 'bia@x.com': 'quente', 'caio@x.com': 'novo', 'duda@x.com': 'cadastro' })
  assert.deepEqual(contatos.find((c) => c.pessoa.email === 'ana@x.com').projetos.sort(), ['Essentials||Geral', 'Workshops||Irezumi'])
})

test('projetos: eventos da Hotmart ficam de fora e o tipo não conta a pessoa duas vezes', () => {
  const contatos = montarContatos(
    agruparRegistros([
      lead({ email: 'ana@x.com' }),
      lead({ email: 'ana@x.com', aba: 'Live' }),
      lead({ email: 'bia@x.com' }),
      evento('Carrinho abandonado', { email: 'bia@x.com' }),
    ]),
    [],
    agora,
  )
  const grupos = porProjeto(contatos)
  assert.equal(grupos.length, 1)
  assert.equal(grupos[0].total, 2)
  assert.deepEqual(grupos[0].projetos.map((p) => [p.nome, p.total]), [['Geral', 2], ['Live', 1]])
})

test('ranking conta pessoas e compradores; anúncio vazio não entra', () => {
  const contatos = montarContatos(
    agruparRegistros([lead({ email: 'a@x.com', criativo: 'Vídeo 1' }), evento('Vendas aprovadas', { email: 'a@x.com' }), lead({ email: 'b@x.com' })]),
    [],
    agora,
  )
  assert.deepEqual(rankear(contatos, 'canal'), [{ rotulo: 'Instagram', total: 2, comprou: 1 }])
  assert.deepEqual(rankear(contatos, 'criativo'), [{ rotulo: 'Vídeo 1', total: 1, comprou: 1 }])
})

test('nome do projeto sem repetição', () => {
  assert.equal(rotuloProjeto('Essentials||Geral'), 'Essentials')
  assert.equal(rotuloProjeto('Essentials||Live'), 'Essentials Live')
  assert.equal(rotuloProjeto('Workshops||Irezumi'), 'Workshop Irezumi')
  assert.equal(rotuloProjeto('Mentoria particular||Particular'), 'Mentoria particular')
})

test('usuário sem acesso aos registros: os eventos da Hotmart dizem quem está quente e quem é aluno', () => {
  const lead = { planilha: 'Essentials', aba: '', tipo: 'lead', nome: 'A', email: 'a@x.com', telefone: '', data: '2026-01-01T12:00:00Z', canal: '', campanha: '', criativo: '' }
  const eventos = eventosComoRegistros([
    { categoria: 'abandono', email: 'a@x.com', nome: 'A', data: '2026-01-02T12:00:00Z' },
    { categoria: 'venda', email: 'b@x.com', nome: 'B', data: '2026-01-02T12:00:00Z' },
    { categoria: 'outro', email: 'c@x.com', nome: 'C', data: '2026-01-02T12:00:00Z' },
  ])
  const contatos = montarContatos(agruparRegistros([lead, ...eventos]), [])
  assert.deepEqual(Object.fromEntries(contatos.map((c) => [c.pessoa.email, c.situacao])), { 'a@x.com': 'quente', 'b@x.com': 'aluno' })
})

test('quem já comprou com outro e-mail e telefone não aparece como quente (nome completo + mesmo produto)', () => {
  const eventos = eventosComoRegistros([
    { categoria: 'venda', email: 'lia@hotmart.com', telefone: '11988887777', nome: 'Lia Moraes Prado', produto: 'Essentials', data: '2026-12-11T01:03:00Z' },
    { categoria: 'pix_boleto', email: 'lia@outro.com', telefone: '11977776666', nome: 'Lia Morães  Prado', produto: 'Essentials', data: '2026-12-11T00:43:00Z' },
    // Mesmo nome, mas o checkout foi de outro produto: continua quente.
    { categoria: 'venda', email: 'bia1@x.com', nome: 'Bia Souza', produto: 'Essentials', data: '2026-12-10T12:00:00Z' },
    { categoria: 'abandono', email: 'bia2@x.com', nome: 'Bia Souza', produto: 'Mentoria', data: '2026-12-14T12:00:00Z' },
    // Só o primeiro nome igual não basta.
    { categoria: 'abandono', email: 'ana1@x.com', nome: 'Ana', produto: 'Essentials', data: '2026-12-14T12:00:00Z' },
    { categoria: 'venda', email: 'ana2@x.com', nome: 'Ana', produto: 'Essentials', data: '2026-12-14T12:00:00Z' },
  ])
  const contatos = montarContatos(agruparRegistros(eventos), [], agora)
  assert.deepEqual(Object.fromEntries(contatos.map((c) => [c.pessoa.email, c.situacao])), {
    'lia@hotmart.com': 'aluno',
    'lia@outro.com': 'aluno',
    'bia1@x.com': 'aluno',
    'bia2@x.com': 'quente',
    'ana1@x.com': 'quente',
    'ana2@x.com': 'aluno',
  })
  // Não conta como compra nova: só o selo muda.
  assert.equal(contatos.find((c) => c.pessoa.email === 'lia@outro.com').comprou, false)
})

test('paginaDaPessoa: compra vale mais que checkout, que vale mais que cadastro', () => {
  const de = (...linhas) => paginaDaPessoa(agruparRegistros(linhas)[0])
  const p = { email: 'ana@x.com' }
  const compra = evento('Vendas aprovadas', { ...p, pagina: 'Essentials Live', data: '2026-12-02T10:00:00Z' })
  const carrinho = evento('Carrinho abandonado', { ...p, pagina: 'Essentials Membros', data: '2026-12-05T10:00:00Z' })
  assert.equal(de(lead(p), compra, carrinho), 'Essentials Live')
  assert.equal(de(lead(p), carrinho), 'Essentials Membros')
  assert.equal(de(lead(p), evento('Vendas aprovadas', p)), 'Essentials (página principal)')
  assert.equal(de(lead({ ...p, planilha: 'Workshops', aba: 'Irezumi' })), 'Workshop Irezumi')
  assert.equal(de(evento('Vendas aprovadas', { ...p, produto: 'Essentials' })), 'Essentials (página não identificada)')
  assert.equal(de(evento('Vendas aprovadas', { ...p, produto: 'Mentoria Essentials' })), 'Mentoria Essentials')
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { origemDaVenda } from './leadOrigins.ts'

test('origemDaVenda troca o código da página por um nome claro', () => {
  for (const codigo of ['live', 'essentials_live', 'essentials-live']) assert.equal(origemDaVenda(codigo), 'Essentials Live')
  for (const codigo of ['essentials', 'essentials_a', 'essentials_c', 'essentials_hero-v1_a']) {
    assert.equal(origemDaVenda(codigo), 'Essentials (página principal)')
  }
  assert.equal(origemDaVenda('membros'), 'Essentials Membros')
  assert.equal(origemDaVenda('mentoria-particular'), 'Mentoria Particular')
  assert.equal(origemDaVenda('workshop_irezumi_1'), 'Workshop Irezumi')
})

test('origemDaVenda não mexe em nome de campanha nem em código desconhecido', () => {
  assert.equal(origemDaVenda('Live de dezembro'), 'Live de dezembro')
  assert.equal(origemDaVenda('Inscrições Irezume'), 'Inscrições Irezume')
  assert.equal(origemDaVenda('codigo_novo'), 'codigo_novo')
  assert.equal(origemDaVenda('  '), 'Sem identificação')
  assert.equal(origemDaVenda(null), 'Sem identificação')
})

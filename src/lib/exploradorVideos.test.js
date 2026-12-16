import test from 'node:test'
import assert from 'node:assert/strict'
import { agruparVideo, filtrar, janelas, naJanela, serieVideo, somar, valorVideo } from './exploradorVideos.ts'
import { calcularMetricasVideo, detalharVideos, origemDaVisita } from '../../server/videosMetrics.js'

const HOJE = '2026-10-20'
const ev = (evento, visitor, extra = {}) => ({ data_hora: '2026-10-20 10:00:00', evento, visitor_id: visitor, pagina: '/produtos/essentials/', variante: 'hero-v1_a', dispositivo: 'mobile', video: evento === 'visita' ? '' : 'vsl', ...extra })
const live = { variante: 'live' }
const LINHAS = [
  ev('visita', 'a'),
  ev('video_play', 'a'),
  ev('video_progresso', 'a', { video_pct: '75', video_segundos: '600', email: 'A@x.com' }),
  ev('visita', 'a', { data_hora: '2026-10-19 23:00:00' }),
  ev('video_play', 'a', { data_hora: '2026-10-19 23:00:00' }),
  ev('visita', 'b', { gclid: 'g', referrer: 'https://www.google.com/' }),
  ev('video_play', 'b'),
  ev('video_progresso', 'b', { video_pct: '25', video_segundos: '100' }),
  ev('visita', 'c', { data_hora: '2026-10-10 08:00:00' }),
  ev('visita', 'd', live),
  ev('video_play', 'd', { ...live, video: 'vsl-mentoria' }),
  ev('video_fim', 'd', { ...live, video: 'vsl-mentoria' }),
  ev('video_play', 'd', { ...live, video: 'depo-karem' }),
]
const compradores = new Set(['a@x.com'])
const registros = detalharVideos(LINHAS, { compradores })

test('não manda dado pessoal para a tela', () => {
  const texto = JSON.stringify(detalharVideos([ev('video_play', 'id-secreto', { email: 'z@x.com', ip: '1.2.3.4', nome: 'Zé' })]))
  for (const proibido of ['id-secreto', 'z@x.com', '1.2.3.4', 'Zé']) assert.ok(!texto.includes(proibido))
})

test('os totais batem com os da tela de Vídeos, página a página e em todo período', () => {
  for (const [pagina, video] of [['Essentials', 'vsl'], ['Live', 'vsl-mentoria']])
    for (const periodo of ['1', '7', '30', '0']) {
      const tela = calcularMetricasVideo(LINHAS, { video, pagina, dias: Number(periodo), hoje: HOJE, compradores })
      const base = filtrar(registros, [{ campo: 'pagina', valor: pagina, fora: false }])
      const v = somar(naJanela(base, janelas(base, periodo, HOJE).atual), 'principal')
      assert.equal(v.visitantes, tela.resumo.visitantes)
      assert.equal(v.assistiram, tela.resumo.espectadores)
      assert.equal(v.n75, tela.resumo.assistiram75)
      assert.equal(v.fim, tela.resumo.viramAteOFim)
      assert.equal(valorVideo('tempo', v), tela.resumo.mediaSegundos)
      assert.equal(v.compraram, tela.conversao.assistiram75.compraram + tela.conversao.outros.compraram)
    }
})

test('origem: separa onde o anúncio do Google apareceu e troca "Direto" pela primeira origem conhecida', () => {
  const nome = (linha) => origemDaVisita(linha).nome
  assert.equal(nome({ gclid: 'x', referrer: 'https://www.google.com.br/' }), 'Google Ads · Pesquisa')
  assert.equal(nome({ gclid: 'x', referrer: 'https://m.youtube.com/' }), 'Google Ads · YouTube')
  assert.equal(nome({ gclid: 'x', referrer: 'https://jogos.exemplo.com/' }), 'Google Ads · Sites parceiros')
  assert.equal(nome({ utm_source: 'organico', referrer: 'https://l.instagram.com/' }), 'Instagram')
  assert.equal(nome({ utm_source: 'direto' }), 'Direto')
  const [r] = detalharVideos([ev('visita', 'z'), ev('video_play', 'z', { utm_source: 'ig' })])
  assert.equal(r.origem, 'Instagram')
})

test('filtros: "é" soma no mesmo campo, "não é" tira', () => {
  const f = (valor, fora = false) => ({ campo: 'pagina', valor, fora })
  assert.equal(filtrar(registros, [f('Live'), f('Essentials')]).length, registros.length)
  assert.equal(somar(filtrar(registros, [f('Live', true)]), 'principal').assistiram, 2)
})

test('por vídeo: a taxa de play usa só quem visitou as páginas onde ele toca', () => {
  const grupos = Object.fromEntries(agruparVideo(registros, 'video', 'principal').map((g) => [g.chave, g]))
  assert.equal(grupos['depo-karem'].visitantes, 1)
  assert.equal(grupos['depo-karem'].assistiram, 1)
  assert.equal(grupos.vsl.visitantes, 3)
})

test('série: um ponto por dia, sem buracos; porcentagem sem ninguém fica vazia', () => {
  const { atual } = janelas(registros, '7', HOJE)
  const pontos = serieVideo(naJanela(registros, atual), atual, { dim: 'pagina', marcados: ['Live'], metrica: 'play', gran: 'dia', video: 'principal' })
  assert.equal(pontos.length, 7)
  assert.equal(pontos[0].__total, null)
  assert.equal(pontos[6].Live, 1)
})

// Métricas dos vídeos (VSL) a partir dos eventos do site, gravados pelo n8n na planilha "tracking essentials".
//
// Medimos por VISITANTE (visitor_id; sem ele, a sessão), nunca por evento: um mesmo vídeo dispara vários "play"
// (pausa e retoma), e isso inflaria a taxa de play. Em 20/10/2026 uma única sessão gerou 814 plays do mesmo depoimento.
// Só entra quem aceitou os cookies, então os números mostram a tendência, não o total de visitantes do site.

export const ETAPAS = [
  { chave: 'play', rotulo: 'Deram play', pct: 0 },
  { chave: 'p25', rotulo: 'Chegaram a 25%', pct: 25 },
  { chave: 'p50', rotulo: 'Chegaram a 50%', pct: 50 },
  { chave: 'p75', rotulo: 'Chegaram a 75%', pct: 75 },
  { chave: 'p95', rotulo: 'Chegaram a 95%', pct: 95 },
  { chave: 'fim', rotulo: 'Viram até o fim', pct: 100 },
]

const DIA_MS = 86_400_000

const texto = (valor) => String(valor ?? '').trim()

function numero(valor) {
  const n = Number(String(valor ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** "2026-10-20 13:05:08" (Brasília) -> "2026-10-20". Vazio se a data não vier no formato esperado. */
export function chaveDia(dataHora) {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(texto(dataHora))
  return m ? m[1] : ''
}

export function somarDias(dia, quantidade) {
  return new Date(Date.parse(`${dia}T00:00:00Z`) + quantidade * DIA_MS).toISOString().slice(0, 10)
}

/** Dia de hoje em Brasília, como "AAAA-MM-DD". */
export function hojeEmBrasilia(agora = new Date()) {
  return agora.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}

/** Nomes que rotuloPagina devolve. */
export const PAGINAS_MEDIDAS = ['Essentials', 'Membros', 'Live']

/** Qual página de venda gerou o evento (a Live e a Membros são variantes da mesma página). */
export function rotuloPagina(linha) {
  const variante = texto(linha.variante).toLowerCase()
  const pagina = texto(linha.pagina).toLowerCase()
  if (variante.includes('live') || pagina.includes('/live')) return 'Live'
  if (variante.includes('membros') || pagina.includes('/membros')) return 'Membros'
  return 'Essentials'
}

function rotuloAparelho(linha) {
  const valor = texto(linha.dispositivo).toLowerCase()
  if (valor === 'mobile' || valor === 'desktop' || valor === 'tablet') return valor
  return 'outro'
}

function chaveVisitante(linha) {
  return texto(linha.visitor_id) || texto(linha.sessao_id)
}

const percentual = (parte, total) => (total > 0 ? (parte / total) * 100 : 0)

/**
 * @param {Array<Record<string, string>>} linhas eventos já com as colunas normalizadas (evento, data_hora, video...)
 * @param {{ video?: string, dias?: number, pagina?: string, hoje?: string, compradores?: Set<string> }} opcoes
 *   dias = 0 significa "todo o período"; pagina ('Essentials', 'Live', 'Membros') conta só os eventos daquela página.
 */
export function calcularMetricasVideo(linhas, { video = 'vsl', dias = 30, pagina = '', hoje = hojeEmBrasilia(), compradores = new Set() } = {}) {
  const corte = dias > 0 ? somarDias(hoje, -(dias - 1)) : ''
  const noPeriodo = (linha) => {
    const dia = chaveDia(linha.data_hora)
    return Boolean(dia) && dia <= hoje && (!corte || dia >= corte)
  }

  const visitasPorPagina = new Map() // rotulo -> Set de visitantes
  const eventosVideo = []
  for (const linha of linhas) {
    if (!noPeriodo(linha) || (pagina && rotuloPagina(linha) !== pagina)) continue
    const evento = texto(linha.evento)
    if (evento === 'visita') {
      const chave = chaveVisitante(linha)
      if (!chave) continue
      const rotulo = rotuloPagina(linha)
      if (!visitasPorPagina.has(rotulo)) visitasPorPagina.set(rotulo, new Set())
      visitasPorPagina.get(rotulo).add(chave)
    } else if (evento.startsWith('video_')) {
      eventosVideo.push(linha)
    }
  }

  // Quais vídeos têm dados no período (a tela deixa escolher; hoje só a VSL é medida de verdade).
  const espectadoresPorVideo = new Map()
  for (const linha of eventosVideo) {
    const nome = texto(linha.video) || 'video'
    const chave = chaveVisitante(linha)
    if (!chave) continue
    if (!espectadoresPorVideo.has(nome)) espectadoresPorVideo.set(nome, new Set())
    espectadoresPorVideo.get(nome).add(chave)
  }
  const videosDisponiveis = [...espectadoresPorVideo.entries()]
    .map(([nome, set]) => ({ nome, espectadores: set.size }))
    .sort((a, b) => b.espectadores - a.espectadores)

  // Um registro por visitante que mexeu neste vídeo.
  const espectadores = new Map()
  let eventosDePlay = 0
  for (const linha of eventosVideo) {
    if ((texto(linha.video) || 'video') !== video) continue
    const chave = chaveVisitante(linha)
    if (!chave) continue
    let pessoa = espectadores.get(chave)
    if (!pessoa) {
      pessoa = { rotulo: rotuloPagina(linha), aparelho: rotuloAparelho(linha), primeiroDia: chaveDia(linha.data_hora), maxPct: 0, fim: false, maxSegundos: 0, email: '' }
      espectadores.set(chave, pessoa)
    }
    const dia = chaveDia(linha.data_hora)
    if (dia && dia < pessoa.primeiroDia) pessoa.primeiroDia = dia
    const email = texto(linha.email).toLowerCase()
    if (email && !pessoa.email) pessoa.email = email

    const evento = texto(linha.evento)
    if (evento === 'video_play') eventosDePlay += 1
    if (evento === 'video_fim') pessoa.fim = true
    const pct = numero(linha.video_pct)
    if (pct !== null && pct > pessoa.maxPct) pessoa.maxPct = pct
    const segundos = numero(linha.video_segundos)
    if (segundos !== null && segundos > pessoa.maxSegundos) pessoa.maxSegundos = segundos
  }

  const lista = [...espectadores.values()]
  const total = lista.length
  const chegouA = (pessoa, etapa) => (etapa.chave === 'play' ? true : etapa.chave === 'fim' ? pessoa.fim : pessoa.maxPct >= etapa.pct || pessoa.fim)
  const assistiu75 = (pessoa) => pessoa.fim || pessoa.maxPct >= 75

  const funil = ETAPAS.map((etapa) => {
    const pessoas = lista.filter((pessoa) => chegouA(pessoa, etapa)).length
    return { chave: etapa.chave, rotulo: etapa.rotulo, pessoas, pct: percentual(pessoas, total) }
  })

  // Taxa de play: quem deu play ÷ quem abriu a página (só visitantes que aceitaram os cookies).
  const visitantesTotal = new Set()
  for (const set of visitasPorPagina.values()) for (const chave of set) visitantesTotal.add(chave)

  const porPagina = PAGINAS_MEDIDAS.map((rotulo) => {
    const daPagina = lista.filter((pessoa) => pessoa.rotulo === rotulo)
    const visitantes = visitasPorPagina.get(rotulo)?.size ?? 0
    return {
      rotulo,
      visitantes,
      espectadores: daPagina.length,
      taxaPlay: percentual(daPagina.length, visitantes),
      assistiram75: daPagina.filter(assistiu75).length,
    }
  }).filter((linha) => linha.visitantes > 0 || linha.espectadores > 0)

  const aparelhos = new Map()
  for (const pessoa of lista) {
    const atual = aparelhos.get(pessoa.aparelho) ?? { aparelho: pessoa.aparelho, espectadores: 0, assistiram75: 0 }
    atual.espectadores += 1
    if (assistiu75(pessoa)) atual.assistiram75 += 1
    aparelhos.set(pessoa.aparelho, atual)
  }
  const porAparelho = [...aparelhos.values()].sort((a, b) => b.espectadores - a.espectadores)

  // Série por dia, sem buracos entre o primeiro dia com dados (ou o corte) e hoje.
  const porDiaMapa = new Map()
  for (const pessoa of lista) {
    if (!pessoa.primeiroDia) continue
    const atual = porDiaMapa.get(pessoa.primeiroDia) ?? { dia: pessoa.primeiroDia, espectadores: 0, assistiram75: 0 }
    atual.espectadores += 1
    if (assistiu75(pessoa)) atual.assistiram75 += 1
    porDiaMapa.set(pessoa.primeiroDia, atual)
  }
  const primeiro = corte || [...porDiaMapa.keys()].sort()[0]
  const porDia = []
  if (primeiro) {
    for (let dia = primeiro; dia <= hoje; dia = somarDias(dia, 1)) {
      porDia.push(porDiaMapa.get(dia) ?? { dia, espectadores: 0, assistiram75: 0 })
    }
  }

  const comTempo = lista.filter((pessoa) => pessoa.maxSegundos > 0)
  const mediaSegundos = comTempo.length ? comTempo.reduce((soma, pessoa) => soma + pessoa.maxSegundos, 0) / comTempo.length : null

  // Quem assistiu mais comprou mais? Só dá para saber de quem já se identificou (preencheu o formulário).
  const identificados = lista.filter((pessoa) => pessoa.email)
  const grupo = (filtro) => {
    const pessoas = identificados.filter(filtro)
    return { pessoas: pessoas.length, compraram: pessoas.filter((pessoa) => compradores.has(pessoa.email)).length }
  }

  return {
    video,
    dias,
    de: corte || porDia[0]?.dia || '',
    ate: hoje,
    videosDisponiveis,
    resumo: {
      espectadores: total,
      eventosDePlay,
      visitantes: visitantesTotal.size,
      taxaPlay: percentual(total, visitantesTotal.size),
      assistiram75: lista.filter(assistiu75).length,
      viramAteOFim: lista.filter((pessoa) => pessoa.fim).length,
      mediaSegundos,
      pessoasComTempo: comTempo.length,
    },
    funil,
    porDia,
    porPagina,
    porAparelho,
    conversao: {
      identificados: identificados.length,
      assistiram75: grupo(assistiu75),
      outros: grupo((pessoa) => !assistiu75(pessoa)),
    },
  }
}

const hostDe = (endereco) => {
  try {
    return new URL(endereco).host.replace(/^(www|m|l|lm)\./, '')
  } catch {
    return ''
  }
}
const ehDe = (host, dominio) => host === dominio || host.endsWith(`.${dominio}`)
const ehGoogle = (host) => /^google\.[a-z.]+$/.test(host)

/** De onde a visita veio, em palavras. `forte` false = não diz nada de novo (direto ou navegando no próprio site). */
export function origemDaVisita(linha) {
  const utm = texto(linha.utm_source).toLowerCase()
  const referrer = texto(linha.referrer)
  const host = hostDe(referrer)
  const forte = (nome) => ({ nome, forte: true })
  if (utm.startsWith('teste')) return forte('Teste interno')
  if (texto(linha.gclid)) {
    // O mesmo anúncio aparece na busca, no YouTube e em sites de terceiros: o comportamento é bem diferente em cada um.
    if (ehDe(host, 'youtube.com')) return forte('Google Ads · YouTube')
    if (ehGoogle(host)) return forte('Google Ads · Pesquisa')
    if (!host || ehDe(host, 'tuzinho.academy')) return forte('Google Ads · Sem detalhe')
    return forte('Google Ads · Sites parceiros')
  }
  if (utm === 'ig' || utm === 'instagram' || ehDe(host, 'instagram.com')) return forte('Instagram')
  if (utm === 'facebook' || utm === 'fb' || ehDe(host, 'facebook.com') || texto(linha.fbclid)) return forte('Facebook')
  if (utm.startsWith('chatgpt') || ehDe(host, 'chatgpt.com')) return forte('ChatGPT')
  if (utm && utm !== 'direto' && utm !== 'organico') return forte(utm)
  if (ehDe(host, 'youtube.com')) return forte('YouTube')
  if (ehGoogle(host) || host === 'com.google.android.googlequicksearchbox') return forte('Google (busca)')
  if (ehDe(host, 'tuzinho.academy')) return referrer.includes('/bio') ? forte('Link da bio') : { nome: 'Site Tuzinho', forte: false }
  if (host) return forte('Outros sites')
  return { nome: 'Direto', forte: false }
}

function sistemaDe(linha) {
  const ua = texto(linha.user_agent)
  if (/iPhone|iPad|iPod/.test(ua)) return 'iPhone e iPad'
  if (/Android/.test(ua)) return 'Android'
  if (/Windows/.test(ua)) return 'Windows'
  if (/Macintosh|Mac OS/.test(ua)) return 'Mac'
  return 'Outro'
}

const ABRIU = { instagram: 'Dentro do Instagram', facebook: 'Dentro do Facebook' }

/**
 * Base do Modo avançado: uma linha por visitante, página e dia, para a tela agrupar e filtrar sozinha.
 * Vai sem identificação: `v` é só um número de ordem; e-mail, IP e o id do visitante ficam no servidor.
 */
export function detalharVideos(linhas, { compradores = new Set() } = {}) {
  const visitantes = new Map()
  const registros = new Map()
  const ordenadas = linhas
    .filter((linha) => chaveDia(linha.data_hora) && chaveVisitante(linha))
    .sort((a, b) => texto(a.data_hora).localeCompare(texto(b.data_hora)))

  for (const linha of ordenadas) {
    const evento = texto(linha.evento)
    const deVideo = evento.startsWith('video_')
    if (evento !== 'visita' && !deVideo) continue

    // Origem, aparelho e sistema são do visitante: vale a primeira origem que diz algo (não "Direto").
    const chave = chaveVisitante(linha)
    const origem = origemDaVisita(linha)
    let visitante = visitantes.get(chave)
    if (!visitante) {
      visitante = { v: visitantes.size, origem, aparelho: rotuloAparelho(linha), sistema: sistemaDe(linha), abriu: '' }
      visitantes.set(chave, visitante)
    } else if (!visitante.origem.forte && origem.forte) visitante.origem = origem
    visitante.abriu ||= ABRIU[texto(linha.navegador_interno).toLowerCase()] ?? ''

    const pagina = rotuloPagina(linha)
    const dia = chaveDia(linha.data_hora)
    const id = `${visitante.v}|${pagina}|${dia}`
    let registro = registros.get(id)
    if (!registro) {
      registro = { visitante, pagina, dia, hora: Number(texto(linha.data_hora).slice(11, 13)) || 0, visitou: false, videos: {} }
      registros.set(id, registro)
    }
    if (!deVideo) {
      registro.visitou = true
      continue
    }
    const visto = (registro.videos[texto(linha.video) || 'video'] ??= { pct: 0, segundos: 0, fim: false, comprou: false })
    if (evento === 'video_fim') visto.fim = true
    visto.pct = Math.max(visto.pct, numero(linha.video_pct) ?? 0)
    visto.segundos = Math.max(visto.segundos, numero(linha.video_segundos) ?? 0)
    const email = texto(linha.email).toLowerCase()
    if (email && compradores.has(email)) visto.comprou = true
  }

  return [...registros.values()].map(({ visitante, ...registro }) => ({
    ...registro,
    v: visitante.v,
    origem: visitante.origem.nome,
    aparelho: visitante.aparelho,
    sistema: visitante.sistema,
    abriu: visitante.abriu || 'Navegador',
  }))
}

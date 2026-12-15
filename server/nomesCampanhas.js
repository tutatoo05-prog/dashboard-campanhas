// Alguns anúncios mandam no link o código da Meta em vez do nome ("120252783384070136"). Aqui o código vira o nome
// da campanha na hora de mostrar. Nada muda no banco: se a campanha for renomeada, a tela acompanha.
import { graphGet } from './metaApi.js'

const CODIGO = /^(?:ID )?(\d{10,})$/
const ACHOU_MS = 6 * 3600 * 1000
const NAO_ACHOU_MS = 10 * 60 * 1000
/** A tela nunca espera mais do que isto pela Meta: o que não chegar a tempo aparece na próxima abertura. */
const ESPERA_MAXIMA_MS = 4000

/** @type {Map<string, { ate: number, nome: string, promise: Promise<void> | null }>} */
const guardados = new Map()

export const codigoDaCampanha = (texto) => CODIGO.exec(String(texto ?? '').trim())?.[1] ?? null

async function lerNome(codigo, token, buscar) {
  try {
    // O código pode ser de um anúncio ou conjunto: nesse caso, vale a campanha dele.
    const item = await buscar(`/${codigo}`, { fields: 'name,campaign{name}' }, token)
    return item?.campaign?.name || item?.name || ''
  } catch (erro) {
    // 100 = o código já é de uma campanha, que não tem o campo "campaign".
    if (erro?.metaCode !== 100) throw erro
    return (await buscar(`/${codigo}`, { fields: 'name' }, token))?.name ?? ''
  }
}

function procurar(codigo, token, buscar) {
  const atual = guardados.get(codigo)
  if (atual && (atual.promise || Date.now() < atual.ate)) return atual.promise
  const entrada = { ate: 0, nome: atual?.nome ?? '', promise: null }
  entrada.promise = lerNome(codigo, token, buscar)
    .then((nome) => {
      entrada.nome = String(nome).trim()
      entrada.ate = Date.now() + (entrada.nome ? ACHOU_MS : NAO_ACHOU_MS)
    })
    .catch(() => {
      entrada.ate = Date.now() + NAO_ACHOU_MS
    })
    .finally(() => {
      entrada.promise = null
    })
  guardados.set(codigo, entrada)
  return entrada.promise
}

/**
 * Recebe os textos de campanha que a tela vai mostrar e devolve uma função que troca código por nome.
 * Sem token, com a Meta fora do ar ou com código desconhecido, o texto volta como veio.
 */
export async function tradutorDeCampanhas(env, textos, { buscar = graphGet, esperaMs = ESPERA_MAXIMA_MS } = {}) {
  const token = env?.META_ACCESS_TOKEN
  const codigos = new Set(textos.map(codigoDaCampanha).filter(Boolean))
  if (token && codigos.size) {
    let relogio
    const limite = new Promise((resolve) => {
      relogio = setTimeout(resolve, esperaMs)
    })
    await Promise.race([Promise.all([...codigos].map((codigo) => procurar(codigo, token, buscar))), limite])
    clearTimeout(relogio)
  }
  return (texto) => guardados.get(codigoDaCampanha(texto))?.nome || texto
}

/** Troca o código pelo nome no campo `campanha` de cada item da lista. */
export async function comNomeDaCampanha(env, lista, opcoes) {
  const nome = await tradutorDeCampanhas(env, lista.map((item) => item.campanha), opcoes)
  return lista.map((item) => ({ ...item, campanha: nome(item.campanha) }))
}

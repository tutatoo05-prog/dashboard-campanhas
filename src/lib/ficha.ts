/** Textos das janelas de detalhes (lead, recuperação, pedido). */

/** "18 de dez., 14:59" (com o ano quando não é o atual). */
export function quandoLegivel(valor: number | string | null | undefined): string {
  if (!valor) return ''
  const data = new Date(valor)
  if (Number.isNaN(data.getTime())) return ''
  const ano = data.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'
  return data.toLocaleString('pt-BR', { day: 'numeric', month: 'short', year: ano, hour: '2-digit', minute: '2-digit' })
}

/** "5511988887777" → "(11) 98888-7777"; o que não parecer número do Brasil sai como veio. */
export function telefoneLegivel(valor: string): string {
  const digitos = valor.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  const partes = /^(\d{2})(\d{4,5})(\d{4})$/.exec(digitos)
  return partes ? `(${partes[1]}) ${partes[2]}-${partes[3]}` : valor
}

/** Página sem o "https://" e sem os parâmetros de rastreio. */
export function paginaLegivel(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/i, '').replace(/[?#].*$/, '').replace(/\/$/, '')
}

const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()

/** De onde veio, sem campo vazio nem a mesma palavra repetida (no orgânico, os três campos dizem "orgânico"). */
export function linhasDeOrigem(linhas: [string, string | undefined][]): [string, string][] {
  const vistos = new Set<string>()
  return linhas.flatMap(([rotulo, valor]): [string, string][] => {
    const chave = semAcento(valor ?? '')
    if (!chave || vistos.has(chave)) return []
    vistos.add(chave)
    return [[rotulo, chave === 'organico' ? 'Orgânico' : String(valor).trim()]]
  })
}

function humanizar(chave: string): string {
  const texto = chave.replace(/[_-]+/g, ' ').trim()
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

function formatarResposta(valor: unknown): string {
  if (Array.isArray(valor)) return valor.join(', ')
  if (valor && typeof valor === 'object') return JSON.stringify(valor)
  return String(valor ?? '')
}

/** Respostas do formulário preenchidas, com a pergunta legível. */
export function respostasLegiveis(respostas: Record<string, unknown> | null | undefined): [string, string][] {
  return Object.entries(respostas ?? {}).flatMap(([chave, valor]): [string, string][] => {
    const texto = formatarResposta(valor).trim()
    return texto ? [[humanizar(chave), texto]] : []
  })
}

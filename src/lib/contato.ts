/**
 * Como o sistema reconhece a mesma pessoa: e-mail sem maiúsculas/espaços ou os 10 últimos dígitos do telefone
 * (ignora o 55 e a formatação). O servidor faz a mesma conta em server/pessoas.js.
 */

export function chaveTelefone(valor: unknown): string {
  const digitos = String(valor ?? '').replace(/\D/g, '')
  return digitos.length >= 10 ? digitos.slice(-10) : ''
}

export function chaveEmail(valor: unknown): string {
  return String(valor ?? '').trim().toLowerCase()
}

/** "maria SILVA" → "Maria" ("" quando não há nome). */
export function primeiroNome(nome: string | null | undefined): string {
  const primeiro = (nome ?? '').trim().split(/\s+/)[0] ?? ''
  return primeiro ? primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase() : ''
}

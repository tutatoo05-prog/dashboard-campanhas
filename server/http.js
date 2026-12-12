/**
 * Respostas JSON da API num lugar só (antes cada handler tinha a própria cópia).
 */

/** Responde JSON. `cabecalhos` acrescenta cabeçalhos (ex.: Cache-Control do player). */
export function sendJson(res, status, payload, cabecalhos = {}) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  for (const [nome, valor] of Object.entries(cabecalhos)) res.setHeader(nome, valor)
  res.end(JSON.stringify(payload))
}

/** Igual a sendJson, mas proíbe o navegador e proxies de guardar a resposta (dados que mudam a todo momento). */
export function sendJsonSemCache(res, status, payload, cabecalhos = {}) {
  sendJson(res, status, payload, { 'Cache-Control': 'no-store', ...cabecalhos })
}

import { query } from './db.js'
import { createSession, criarSessaoDev, setSessionCookie } from './session.js'

/** Endereços do próprio computador. Usa o socket, nunca o X-Forwarded-For (que qualquer um pode inventar). */
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])

/** Usado quando o banco local não responde: dá para navegar pelas telas, só que sem dados. */
const ADMIN_OFFLINE = { id: 0, nome: 'Admin (dev)', email: 'dev@localhost', usuario: 'dev', ativo: true, cargo: 'admin', avatar: null }

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(payload))
}

function publico(row) {
  return { id: row.id, nome: row.nome, email: row.email, usuario: row.usuario, cargo: row.cargo, avatar: row.avatar ?? null }
}

/**
 * Login de desenvolvimento: entra como o primeiro admin ativo do banco local, sem senha.
 * Se o banco local não responder, entra como um admin de mentira guardado só na memória.
 * Só é ligado pelo servidor do Vite (npm run dev, opção devLogin) e só responde a pedidos do próprio computador.
 * O server/production.js nunca liga essa opção, então em produção a rota não existe.
 */
export async function handleDevLogin(req, res, env) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Use POST.' })
  if (!LOOPBACK.has(req.socket?.remoteAddress ?? '')) {
    return sendJson(res, 403, { error: 'Login de dev só funciona no próprio computador.' })
  }

  try {
    const result = await query(
      env,
      "select id, nome, email, usuario, cargo, avatar from users where cargo = 'admin' and ativo order by id limit 1",
    )
    const row = result.rows[0]
    if (row) {
      setSessionCookie(res, await createSession(env, row.id))
      return sendJson(res, 200, { user: publico(row), offline: false })
    }
  } catch (erro) {
    console.warn(`[dev-login] banco local indisponível, entrando sem dados: ${erro.message}`)
  }

  setSessionCookie(res, criarSessaoDev(ADMIN_OFFLINE))
  return sendJson(res, 200, { user: publico(ADMIN_OFFLINE), offline: true })
}

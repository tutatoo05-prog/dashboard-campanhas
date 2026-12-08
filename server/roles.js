// Cargos do dash:
// - admin: acesso a tudo, inclusive alterações (metas, Live, cargos).
// - usuario: usa todas as funcionalidades, mas não altera nada.
export const ROLES = ['admin', 'usuario']

export function isAdmin(user) {
  return user?.cargo === 'admin'
}

// Cargo "usuario" enxerga Leads, Recuperação e Compras (só leitura). A tela de Compras também mostra os
// eventos da Hotmart (reembolsos, cancelamentos), por isso a leitura deles fica liberada.
export function canAccessApi(user, method, url) {
  if (isAdmin(user)) return true
  if (url.startsWith('/api/leads')) return true
  const leitura = method === 'GET' || method === 'HEAD'
  if (url.startsWith('/api/recuperacao') && leitura) return true
  if (url.startsWith('/api/purchases') && leitura) return true
  if (url.startsWith('/api/eventos-hotmart') && leitura) return true
  return false
}

/**
 * Escritas que o cargo "usuario" pode fazer: só a anotação da pessoa (situação do contato, etiquetas, nota),
 * que é o trabalho do dia a dia de quem faz a recuperação. Nada de configuração, campanha ou cadastro.
 */
export function canWriteAsUser(method, url) {
  return method === 'PUT' && new URL(url, 'http://localhost').pathname === '/api/leads/notas'
}

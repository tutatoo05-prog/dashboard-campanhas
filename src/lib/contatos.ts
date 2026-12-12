/** As três telas de pessoas (Leads, Recuperação e Registros) viram abas de uma página só, "Contatos".
 * Cada aba mantém o próprio endereço (/leads, /recuperacao, /registros), então links antigos e a busca continuam valendo. */
export const CONTATOS_ABAS = [
  { to: '/leads', label: 'Leads', icon: 'fa-user-plus' },
  { to: '/recuperacao', label: 'Recuperação', icon: 'fa-life-ring' },
  { to: '/registros', label: 'Registros', icon: 'fa-table-list' },
] as const

export const CONTATOS_PATHS: string[] = CONTATOS_ABAS.map((aba) => aba.to)

/** Seções de Configurações (só admin). */
export const CONFIG_SECTIONS = [
  { id: 'operacao', label: 'Operação', sticker: 'pulse' },
  { id: 'seguranca', label: 'Segurança', sticker: 'shield' },
  { id: 'usuarios', label: 'Usuários e cargos', sticker: 'roles' },
  { id: 'integracoes', label: 'Integrações', sticker: 'key' },
  { id: 'geral', label: 'Geral', sticker: 'gear' },
] as const

export type ConfigSection = (typeof CONFIG_SECTIONS)[number]['id']

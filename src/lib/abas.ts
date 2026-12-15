export interface Aba {
  to: string
  label: string
  /** Desenho de components/flash (ver AppIcon). */
  icon: string
}

export interface GrupoAbas {
  titulo: string
  abas: Aba[]
}

/** Telas que viram abas de uma página só. Cada aba mantém o próprio endereço, então links antigos e a busca
 * continuam valendo; no menu lateral fica um item por grupo. */
export const CONTATOS: GrupoAbas = {
  titulo: 'Contatos',
  abas: [
    { to: '/leads', label: 'Pessoas', icon: 'group' },
    { to: '/recuperacao', label: 'Recuperar', icon: 'conversa' },
    { to: '/registros', label: 'Números', icon: 'chart' },
  ],
}

export const CONTEUDOS: GrupoAbas = {
  titulo: 'Conteúdos',
  abas: [
    { to: '/videos', label: 'Vídeos', icon: 'play' },
    { to: '/live', label: 'Live', icon: 'live' },
    { to: '/clube', label: 'Comunidade', icon: 'heart' },
  ],
}

export const GESTAO: GrupoAbas = {
  titulo: 'Gestão',
  abas: [
    { to: '/financas', label: 'Finanças', icon: 'cash' },
    { to: '/monitoramento', label: 'Monitoramento', icon: 'pulso' },
  ],
}

export const GRUPOS_ABAS = [CONTATOS, CONTEUDOS, GESTAO]

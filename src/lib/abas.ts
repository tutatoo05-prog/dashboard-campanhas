export interface Aba {
  to: string
  label: string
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
    { to: '/leads', label: 'Leads', icon: 'fa-user-plus' },
    { to: '/recuperacao', label: 'Recuperação', icon: 'fa-life-ring' },
    { to: '/registros', label: 'Registros', icon: 'fa-table-list' },
  ],
}

export const CONTEUDOS: GrupoAbas = {
  titulo: 'Conteúdos',
  abas: [
    { to: '/videos', label: 'Vídeos', icon: 'fa-circle-play' },
    { to: '/live', label: 'Live', icon: 'fa-tower-broadcast' },
    { to: '/clube', label: 'Comunidade', icon: 'fa-users' },
  ],
}

export const GESTAO: GrupoAbas = {
  titulo: 'Gestão',
  abas: [
    { to: '/financas', label: 'Finanças', icon: 'fa-sack-dollar' },
    { to: '/monitoramento', label: 'Monitoramento', icon: 'fa-heart-pulse' },
  ],
}

export const GRUPOS_ABAS = [CONTATOS, CONTEUDOS, GESTAO]

import { Link } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore.ts'
import { isAdmin } from '@/lib/roles.ts'
import type { InicioExplorar } from './ExplorarRegistros.tsx'

/**
 * Visões prontas do Modo avançado, abertas de outras telas (Leads, Recuperação, Compras):
 * em vez de cada tela ter o próprio gráfico por campanha, todas levam ao mesmo lugar já no recorte certo.
 */
export const VISOES_AVANCADAS = {
  leads: { dim: 'canal', metrica: 'pessoas', periodo: '28' },
  recuperacao: {
    dim: 'campanha',
    metrica: 'abandonaram',
    periodo: '28',
    regras: [{ campo: 'situacao', op: 'em', valores: ['Gerou Pix/boleto', 'Abandonou o carrinho', 'Cancelou/atrasou'] }],
  },
  compras: { dim: 'campanha', metrica: 'receita', periodo: '90' },
} satisfies Record<string, InicioExplorar>

export type VisaoAvancada = keyof typeof VISOES_AVANCADAS

export function visaoDoEndereco(valor: string | null): InicioExplorar | undefined {
  return valor && valor in VISOES_AVANCADAS ? VISOES_AVANCADAS[valor as VisaoAvancada] : undefined
}

const DICA: Record<VisaoAvancada, string> = {
  leads: 'Gráfico e tabela de cadastros por origem, com filtros e comparação com o período anterior',
  recuperacao: 'Quais campanhas mais geram Pix, abandono e cancelamento, com gráfico e filtros',
  compras: 'Receita por campanha no gráfico, com filtros e comparação com o período anterior',
}

/** Botão "Ver no Modo avançado" (só para admin, que é quem acessa os Registros). */
export function AtalhoModoAvancado({ visao }: { visao: VisaoAvancada }) {
  const admin = isAdmin(useAuthStore((state) => state.user))
  if (!admin) return null
  return (
    <Link to={`/registros?avancado=1&ver=${visao}`} className="lv-btn" title={DICA[visao]}>
      <i className="fa-solid fa-chart-line" aria-hidden="true" /> Ver no Modo avançado
    </Link>
  )
}

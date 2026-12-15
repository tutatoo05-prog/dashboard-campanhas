import { useLocation } from 'react-router-dom'
import { TopActions } from '@/components/layout/TopActions.tsx'
import { useUiStore } from '@/store/uiStore.ts'
import { GRUPOS_ABAS } from '@/lib/abas.ts'

const TITLES: Record<string, string> = {
  '/': 'Início',
  '/acoes': 'Central de Ações',
  '/compare': 'Comparar períodos',
  '/purchases': 'Compras',
  '/acessos': 'Acessos',
  '/usuarios': 'Usuários',
  '/seguranca': 'Segurança',
  '/perfil': 'Meu perfil',
  // Páginas com abas: o topo mostra o nome da página (Contatos, Conteúdos, Gestão).
  ...Object.fromEntries(GRUPOS_ABAS.flatMap((grupo) => grupo.abas.map((aba) => [aba.to, grupo.titulo]))),
}

/** Telas com subpáginas: o título vem do começo do endereço (ex.: /config/usuarios, /loja/pedidos). */
const PREFIXOS: [string, string][] = [
  ['/config', 'Configurações'],
  ['/loja', 'Loja'],
]

function tituloDe(pathname: string): string {
  return TITLES[pathname] ?? PREFIXOS.find(([prefixo]) => pathname.startsWith(prefixo))?.[1] ?? 'Academy Labs'
}

export default function TopBar() {
  const location = useLocation()
  const toggleSidebar = useUiStore((state) => state.toggleSidebar)
  const title = tituloDe(location.pathname)

  return (
    <header className="topbar flex h-16 shrink-0 items-center justify-between gap-3 px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          className="topbar-menu-btn inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-zinc-400 transition hover:border-white/20 hover:text-zinc-100 xl:hidden"
          aria-label="Abrir menu"
          onClick={toggleSidebar}
        >
          <i className="fa-solid fa-bars text-sm" />
        </button>
        <div className="min-w-0">
          <p className="section-label hidden sm:block">Academy Labs</p>
          <h1 className="topbar-title truncate">{title}</h1>
        </div>
      </div>

      {/* No celular estes botões ficam no MobileDock (botão flutuante), para não cobrir o nome da página. */}
      <div className="hidden items-center gap-2 md:flex">
        <TopActions />
      </div>
    </header>
  )
}

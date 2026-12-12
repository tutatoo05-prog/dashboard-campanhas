import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, useLocation } from 'react-router-dom'
import { getDisplayName } from '@/lib/userDisplay.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { useUiStore } from '@/store/uiStore.ts'
import { canAccessPath, isAdmin } from '@/lib/roles.ts'
import { Tatu } from '@/components/mascot/Tatu.tsx'
import { UserMenu } from '@/components/layout/UserMenu.tsx'
import { logout } from '@/services/authService.ts'
import { Avatar } from '@/components/layout/Avatar.tsx'
import { CONTATOS_PATHS } from '@/lib/contatos.ts'

interface NavItem {
  to: string
  label: string
  /** Ícone do Font Awesome (ex.: fa-chart-line). */
  icon: string
  end?: boolean
  adminOnly?: boolean
  /** Outros endereços que também deixam o item aceso (abas da mesma página). */
  also?: string[]
}

const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: '',
    items: [
      { to: '/', label: 'Início', icon: 'fa-chart-line', end: true, also: ['/compare'] },
      { to: '/acoes', label: 'Central de Ações', icon: 'fa-list-check' },
    ],
  },
  {
    title: 'Vendas',
    items: [
      { to: '/leads', label: 'Contatos', icon: 'fa-address-book', also: CONTATOS_PATHS },
      { to: '/purchases', label: 'Compras', icon: 'fa-cart-shopping' },
    ],
  },
  {
    title: 'Conteúdo',
    items: [
      { to: '/videos', label: 'Vídeos', icon: 'fa-circle-play', adminOnly: true },
      { to: '/live', label: 'Live', icon: 'fa-tower-broadcast' },
      { to: '/clube', label: 'Clube', icon: 'fa-users', adminOnly: true },
      { to: '/loja', label: 'Loja', icon: 'fa-bag-shopping', adminOnly: true },
    ],
  },
  {
    title: 'Gestão',
    items: [
      { to: '/financas', label: 'Finanças', icon: 'fa-wallet', adminOnly: true },
      { to: '/monitoramento', label: 'Monitoramento', icon: 'fa-heart-pulse', adminOnly: true },
    ],
  },
]

/** Fica no pé do menu, recolhido, e só aparece para admin. */
const ADMIN_ITEMS: NavItem[] = [
  { to: '/acessos', label: 'Acessos', icon: 'fa-key' },
  { to: '/config/usuarios', label: 'Usuários e cargos', icon: 'fa-users-gear' },
  { to: '/config/seguranca', label: 'Segurança e backup', icon: 'fa-shield-halved' },
  { to: '/config', label: 'Configurações', icon: 'fa-gear', end: true },
]

const ADMIN_ABERTO_KEY = 'sidebar-admin-aberto'

export default function Sidebar() {
  const user = useAuthStore((state) => state.user)
  const sidebarOpen = useUiStore((state) => state.sidebarOpen)
  const toggleSidebar = useUiStore((state) => state.toggleSidebar)
  const closeSidebarOnMobile = useUiStore((state) => state.closeSidebarOnMobile)
  const setUser = useAuthStore((state) => state.setUser)
  const { pathname } = useLocation()
  const [menuAberto, setMenuAberto] = useState(false)
  const [adminAberto, setAdminAberto] = useState(() => localStorage.getItem(ADMIN_ABERTO_KEY) === '1')
  const [pos, setPos] = useState({ left: 0, top: 0 })
  const blocoRef = useRef<HTMLDivElement>(null)
  const popRef = useRef<HTMLDivElement>(null)

  useEffect(() => setMenuAberto(false), [pathname])
  useEffect(() => {
    if (!menuAberto) return
    function fora(evento: MouseEvent) {
      const alvo = evento.target as Node
      if (!blocoRef.current?.contains(alvo) && !popRef.current?.contains(alvo)) setMenuAberto(false)
    }
    function esc(evento: KeyboardEvent) {
      if (evento.key === 'Escape') setMenuAberto(false)
    }
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', fora)
      document.removeEventListener('keydown', esc)
    }
  }, [menuAberto])

  function alternarMenu() {
    if (!menuAberto && blocoRef.current) {
      const r = blocoRef.current.getBoundingClientRect()
      const lateral = r.width < 120
      setPos({ left: lateral ? r.right + 10 : r.left, top: Math.min(r.bottom + 6, window.innerHeight - 440) })
    }
    setMenuAberto((v) => !v)
  }

  /** O cartão inteiro abre o menu da conta. O "Sair" tem ação própria, e o menu aberto (que é filho do cartão
   * no React, mesmo desenhado no <body>) não deve se fechar por cliques dentro dele. */
  function cliqueNoCartao(evento: ReactMouseEvent<HTMLDivElement>) {
    const alvo = evento.target as HTMLElement
    if (alvo.closest('.fx-out') || popRef.current?.contains(alvo)) return
    alternarMenu()
  }

  async function sair() {
    await logout()
    setUser(null)
  }
  const userLabel = getDisplayName(user)
  const admin = isAdmin(user)
  const naAreaAdmin = ADMIN_ITEMS.some((item) => pathname === item.to || pathname.startsWith(`${item.to}/`))

  function alternarAdmin() {
    setAdminAberto((aberto) => {
      localStorage.setItem(ADMIN_ABERTO_KEY, aberto ? '0' : '1')
      return !aberto
    })
  }

  const link = (item: NavItem) => (
    <NavLink
      key={item.to}
      to={item.to}
      end={item.end}
      title={item.label}
      onClick={closeSidebarOnMobile}
      className={({ isActive }) => `fx-mi ${isActive || item.also?.includes(pathname) ? 'fx-mi-active' : ''}`}
    >
      <i className={`fx-ic fa-solid ${item.icon}`} aria-hidden />
      <span className="fx-lb">{item.label}</span>
    </NavLink>
  )

  return (
    <aside
      id="sidebar"
      className={`sidebar fx-menu ${sidebarOpen ? 'sidebar-open' : 'sidebar-collapsed'} fixed inset-y-0 left-0 flex flex-col`}
    >
      <div className="fx-brand">
        <Tatu size={46} className="tatu-brand" />
        <div className="min-w-0">
          <b>Academy</b>
          <small>LABS</small>
        </div>
        <button type="button" className="fx-close" aria-label={sidebarOpen ? 'Recolher menu' : 'Expandir menu'} title={sidebarOpen ? 'Recolher menu' : 'Expandir menu'} onClick={toggleSidebar}>
          <i className={`fa-solid ${sidebarOpen ? 'fa-angles-left' : 'fa-angles-right'}`} />
        </button>
      </div>

      <div className="fx-user" ref={blocoRef} onClick={cliqueNoCartao}>
        <button type="button" className="fx-user-id" aria-label="Abrir menu da conta" title={userLabel}>
          <Avatar user={user} size={34} />
        </button>
        <div className="fx-user-txt">
          <b className="truncate" data-sensivel>{userLabel}</b>
          <button type="button" className="fx-out" onClick={() => void sair()}>
            Sair
          </button>
        </div>
        <button type="button" className="fx-plus" aria-haspopup="menu" aria-expanded={menuAberto} aria-label="Mais opções da conta" title="Mais opções">
          <i className="fa-solid fa-ellipsis" />
        </button>
        {menuAberto &&
          createPortal(
            <div ref={popRef} className="dd-wrap" style={{ left: pos.left, top: pos.top }}>
              <UserMenu onClose={() => setMenuAberto(false)} />
            </div>,
            document.body,
          )}
      </div>

      <nav className="fx-nav" aria-label="Menu principal">
        {NAV_SECTIONS.map((section) => {
          const items = section.items.filter((item) => (!item.adminOnly || admin) && canAccessPath(user, item.to))
          if (!items.length) return null
          return (
            <div key={section.title || 'topo'} className="fx-grp">
              {section.title && <p className="fx-sec">{section.title}</p>}
              {items.map(link)}
            </div>
          )
        })}

        {admin && (
          <div className="fx-grp fx-admin">
            <button
              type="button"
              className={`fx-mi fx-admin-btn ${naAreaAdmin && !adminAberto ? 'fx-mi-active' : ''}`}
              aria-expanded={adminAberto}
              title="Admin"
              onClick={alternarAdmin}
            >
              <i className="fx-ic fa-solid fa-screwdriver-wrench" aria-hidden />
              <span className="fx-lb">Admin</span>
              <i className={`fx-chev fa-solid ${adminAberto ? 'fa-chevron-up' : 'fa-chevron-down'}`} aria-hidden />
            </button>
            {adminAberto && <div className="fx-sub">{ADMIN_ITEMS.map(link)}</div>}
          </div>
        )}
      </nav>

    </aside>
  )
}

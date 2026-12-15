import { NavLink, Outlet } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore.ts'
import { canAccessPath } from '@/lib/roles.ts'
import type { GrupoAbas } from '@/lib/abas.ts'

/** Página com abas no topo (Contatos, Conteúdos, Gestão): mostra só as abas que a pessoa pode abrir. */
export default function AbasLayout({ grupo }: { grupo: GrupoAbas }) {
  const user = useAuthStore((state) => state.user)
  const abas = grupo.abas.filter((aba) => canAccessPath(user, aba.to))

  return (
    <>
      {abas.length > 1 && (
        <nav className="seg pagina-abas" role="tablist" aria-label={grupo.titulo}>
          {abas.map((aba) => (
            <NavLink
              key={aba.to}
              to={aba.to}
              role="tab"
              className={({ isActive }) => `seg-btn ${isActive ? 'seg-btn-active' : ''}`}
            >
              <i className={`fa-solid ${aba.icon} mr-1.5`} />
              {aba.label}
            </NavLink>
          ))}
        </nav>
      )}
      <Outlet />
    </>
  )
}

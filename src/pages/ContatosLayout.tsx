import { NavLink, Outlet } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore.ts'
import { canAccessPath } from '@/lib/roles.ts'
import { CONTATOS_ABAS } from '@/lib/contatos.ts'

export default function ContatosLayout() {
  const user = useAuthStore((state) => state.user)
  const abas = CONTATOS_ABAS.filter((aba) => canAccessPath(user, aba.to))

  return (
    <>
      {abas.length > 1 && (
        <nav className="seg contatos-abas" role="tablist" aria-label="Contatos">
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

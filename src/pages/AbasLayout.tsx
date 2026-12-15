import type { CSSProperties } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { AppIcon } from '@/components/layout/AppIcon.tsx'
import { useAuthStore } from '@/store/authStore.ts'
import { canAccessPath } from '@/lib/roles.ts'
import type { GrupoAbas } from '@/lib/abas.ts'

/** Página com abas no topo (Contatos, Conteúdos, Gestão): mostra só as abas que a pessoa pode abrir. */
export default function AbasLayout({ grupo }: { grupo: GrupoAbas }) {
  const { pathname } = useLocation()
  const user = useAuthStore((state) => state.user)
  const abas = grupo.abas.filter((aba) => canAccessPath(user, aba.to))
  const atual = abas.findIndex((aba) => pathname === aba.to || pathname.startsWith(`${aba.to}/`))

  return (
    <>
      {abas.length > 1 && (
        <nav className="pc-seg pc-seg-n pagina-abas" role="tablist" aria-label={grupo.titulo} style={{ '--i': Math.max(0, atual), '--n': abas.length } as CSSProperties}>
          <span className="pc-seg-thumb" data-oculto={atual < 0} aria-hidden />
          {abas.map((aba) => (
            <NavLink
              key={aba.to}
              to={aba.to}
              role="tab"
            >
              <AppIcon name={aba.icon} size="xs" />
              {aba.label}
            </NavLink>
          ))}
        </nav>
      )}
      <Outlet />
    </>
  )
}

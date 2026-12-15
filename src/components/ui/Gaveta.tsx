import { useState, type ReactNode } from 'react'
import { AppIcon } from '@/components/layout/AppIcon.tsx'

/** Widget que abre e fecha: só o título aparece até alguém precisar do conteúdo. */
export function Gaveta({ id, icon, cor, title, children }: { id: string; icon: string; cor: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <section className={`wg-card ini-gaveta ${open ? 'wg-4' : 'wg-2'}`}>
      <button type="button" className="ini-gaveta-btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <AppIcon name={icon} cor={cor} />
        <span className="ini-lista-txt">
          <b>{title}</b>
        </span>
        <i className={`fa-solid fa-chevron-down ini-lista-go ${open ? 'ini-girado' : ''}`} aria-hidden />
      </button>
      <div id={id} hidden={!open} className="ini-gaveta-corpo">
        {children}
      </div>
    </section>
  )
}

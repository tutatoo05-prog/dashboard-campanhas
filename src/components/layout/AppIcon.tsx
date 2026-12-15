import type { CSSProperties } from 'react'
import { Sticker } from '@/components/flash/Sticker.tsx'

/**
 * Ícone do painel: desenho de flash de tatuagem (contorno de tinta e cor chapada) sobre uma mancha de tinta
 * com a cor do assunto. Os desenhos ficam em components/flash/iconData.ts e iconesPainel.ts.
 */
const COR: Record<string, string> = {
  chart: '#2a7fff',
  tasks: '#6c5ce7',
  contacts: '#ff9500',
  cart: '#2ea44f',
  play: '#e63946',
  live: '#e63946',
  group: '#9b5de5',
  bag: '#ff9500',
  cash: '#2ea44f',
  pulse: '#e63946',
  key: '#e9b200',
  roles: '#2a9d8f',
  shield: '#2a7fff',
  gear: '#8e8e93',
  tools: '#8e8e93',
}

export function AppIcon({ name, cor, size = 'md' }: { name: string; /** Cor da mancha; sem ela, vale a da seção do menu. */ cor?: string; size?: 'xs' | 'sm' | 'md' | 'lg' }) {
  return (
    <span className={`app-ico app-ico-${size}`} style={{ '--ico': cor ?? COR[name] ?? '#8e8e93' } as CSSProperties} aria-hidden="true">
      <Sticker name={name} flat />
    </span>
  )
}

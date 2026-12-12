import type { CSSProperties } from 'react'
import { Sticker } from '@/components/flash/Sticker.tsx'

/**
 * Ícone de app com alma de flash de tatuagem: quadrado de cantos arredondados (como os Ajustes do iPhone),
 * fundo de papel de flash tingido com a cor da seção e, dentro, o desenho de tatuagem com contorno de tinta.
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

export function AppIcon({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={`app-ico app-ico-${size}`} style={{ '--ico': COR[name] ?? '#8e8e93' } as CSSProperties} aria-hidden="true">
      <Sticker name={name} flat />
    </span>
  )
}

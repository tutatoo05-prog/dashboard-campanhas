import { useEffect, useRef, useState } from 'react'
import { usePrivacyStore } from '@/store/privacyStore.ts'

// Peças das telas cheias do Modo avançado (Registros e Vídeos).

/** Cores das linhas marcadas (a faixa da tabela usa a mesma). */
export const CORES = ['#3b82f6', '#84cc16', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#ef4444', '#6366f1', '#eab308', '#06b6d4']

export const TOOLTIP_STYLE = {
  background: 'var(--card)',
  border: '2px solid var(--line)',
  borderRadius: 10,
  boxShadow: '3px 3px 0 var(--shade)',
  color: 'var(--ink)',
  fontSize: 12,
}

export const semAnimacao = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Número que corre até o valor novo (400 ms), como os cartões do YouTube. */
export function NumeroAnimado({ valor, formato }: { valor: number; formato: (v: number) => string }) {
  const [mostrado, setMostrado] = useState(valor)
  const anterior = useRef(valor)
  useEffect(() => {
    const de = anterior.current
    anterior.current = valor
    if (de === valor || semAnimacao()) {
      setMostrado(valor)
      return undefined
    }
    const inicio = performance.now()
    let quadro = 0
    const passo = (agora: number) => {
      const t = Math.min(1, (agora - inicio) / 400)
      const suave = 1 - Math.pow(1 - t, 3)
      setMostrado(de + (valor - de) * suave)
      if (t < 1) quadro = requestAnimationFrame(passo)
    }
    quadro = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(quadro)
  }, [valor])
  return <>{formato(mostrado)}</>
}

/** Mesmo liga/desliga do cabeçalho do dash: a tela cheia cobre o cabeçalho, então o botão vem junto. */
export function BotaoPrivacidade() {
  const privado = usePrivacyStore((state) => state.ligado)
  const alternar = usePrivacyStore((state) => state.alternar)
  return (
    <button
      type="button"
      className={`xp-icone ${privado ? 'xp-icone-on' : ''}`}
      onClick={alternar}
      title={privado ? 'Mostrar valores, nomes, e-mails e telefones' : 'Esconder valores, nomes, e-mails e telefones'}
      aria-label={privado ? 'Desligar o modo privacidade' : 'Ligar o modo privacidade'}
      aria-pressed={privado}
    >
      <i className={privado ? 'fa-solid fa-eye-slash' : 'fa-regular fa-eye'} />
    </button>
  )
}

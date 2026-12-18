import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface JanelaProps {
  titulo: ReactNode
  /** Linha abaixo do título: selo e um dado curto. */
  sub?: ReactNode
  /** Letra do círculo ao lado do nome (só nas fichas de pessoa). */
  inicial?: string
  /** O título é um dado pessoal: some no modo privado. */
  tituloSensivel?: boolean
  largura?: 'normal' | 'larga'
  rodape?: ReactNode
  /** Há algo escrito e não salvo: clicar fora não fecha. */
  naoSalvo?: boolean
  onClose: () => void
  children: ReactNode
}

/** Janela de detalhes no centro da tela (folha que sobe do rodapé no celular). Cabeçalho e rodapé fixos; só o miolo rola. */
export function Janela({ titulo, sub, inicial, tituloSensivel, largura = 'normal', rodape, naoSalvo, onClose, children }: JanelaProps) {
  const id = useId()
  const fecharRef = useRef<HTMLButtonElement>(null)
  const aoFechar = useRef(onClose)
  useEffect(() => {
    aoFechar.current = onClose
  }, [onClose])

  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    function aoTeclar(event: KeyboardEvent) {
      // Com uma confirmação aberta por cima, o Esc é dela.
      if (event.key === 'Escape' && !document.querySelector('[role="alertdialog"]')) aoFechar.current()
    }
    fecharRef.current?.focus({ preventScroll: true })
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', aoTeclar)
    return () => {
      window.removeEventListener('keydown', aoTeclar)
      document.body.style.overflow = overflow
      antes?.focus?.({ preventScroll: true })
    }
  }, [])

  // No body: dentro da página animada, o "fixed" ficaria preso ao conteúdo e não à tela.
  return createPortal(
    <div
      className="dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !naoSalvo) onClose()
      }}
    >
      <div className={`dialog lm ${largura === 'larga' ? 'lm-larga' : ''}`} role="dialog" aria-modal="true" aria-labelledby={id}>
        <header className="lm-topo">
          {inicial && (
            <span className="lm-av" aria-hidden>
              {inicial.charAt(0).toUpperCase()}
            </span>
          )}
          <div className="lm-quem">
            <h3 id={id} data-sensivel={tituloSensivel || undefined}>
              {titulo}
            </h3>
            {sub && <div className="lm-sub">{sub}</div>}
          </div>
          <button ref={fecharRef} type="button" className="lm-fechar" onClick={onClose} aria-label="Fechar">
            <i className="fa-solid fa-xmark" aria-hidden />
          </button>
        </header>
        <div className="lm-corpo">{children}</div>
        {rodape && <footer className="lm-pe">{rodape}</footer>}
      </div>
    </div>,
    document.body,
  )
}

/** Bloco com título do miolo da janela. */
export function Secao({ titulo, children }: { titulo: ReactNode; children: ReactNode }) {
  return (
    <section>
      <h4>{titulo}</h4>
      {children}
    </section>
  )
}

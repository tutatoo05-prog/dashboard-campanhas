import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface PopoverProps {
  /** Conteúdo do botão que abre o menu. */
  botao: ReactNode
  className?: string
  rotulo: string
  largura?: number
  children: (fechar: () => void) => ReactNode
}

/** Botão que abre um menu flutuante preso a ele. Fecha com Esc, clique fora, rolagem da página ou escolha. */
export function Popover({ botao, className = '', rotulo, largura = 260, children }: PopoverProps) {
  const [aberto, setAberto] = useState(false)
  const [pos, setPos] = useState({ left: 0, top: 0 })
  const botaoRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  function fechar() {
    setAberto(false)
    botaoRef.current?.focus({ preventScroll: true })
  }

  useLayoutEffect(() => {
    if (!aberto || !botaoRef.current) return
    const r = botaoRef.current.getBoundingClientRect()
    setPos({ left: Math.max(10, Math.min(r.left, window.innerWidth - largura - 10)), top: r.bottom + 8 })
  }, [aberto, largura])

  useEffect(() => {
    if (!aberto) return
    menuRef.current?.querySelector<HTMLElement>('button, a')?.focus({ preventScroll: true })
    function fora(evento: MouseEvent) {
      const alvo = evento.target as Node
      if (!botaoRef.current?.contains(alvo) && !menuRef.current?.contains(alvo)) setAberto(false)
    }
    function tecla(evento: KeyboardEvent) {
      if (evento.key === 'Escape') fechar()
    }
    function rolou(evento: Event) {
      if (!menuRef.current?.contains(evento.target as Node)) setAberto(false)
    }
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', tecla)
    window.addEventListener('scroll', rolou, true)
    return () => {
      document.removeEventListener('mousedown', fora)
      document.removeEventListener('keydown', tecla)
      window.removeEventListener('scroll', rolou, true)
    }
  }, [aberto])

  return (
    <>
      <button ref={botaoRef} type="button" className={className} aria-haspopup="dialog" aria-expanded={aberto} aria-label={rotulo} title={rotulo} onClick={() => setAberto((v) => !v)}>
        {botao}
      </button>
      {aberto &&
        createPortal(
          <div ref={menuRef} className="pop" role="dialog" aria-label={rotulo} style={{ left: pos.left, top: pos.top, width: largura }}>
            {children(fechar)}
          </div>,
          document.body,
        )}
    </>
  )
}

/** Linha do menu: texto à esquerda e o "certo" à direita quando é a opção atual. */
export function PopoverItem({ ativo, disabled, nota, onClick, children }: { ativo?: boolean; disabled?: boolean; nota?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="pop-item" aria-pressed={Boolean(ativo)} disabled={disabled} onClick={onClick}>
      <span className="pop-item-txt">{children}</span>
      {nota && <small>{nota}</small>}
      {ativo && <i className="fa-solid fa-check" aria-hidden />}
    </button>
  )
}

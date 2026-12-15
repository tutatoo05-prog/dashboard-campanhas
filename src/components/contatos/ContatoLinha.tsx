import type { ReactNode } from 'react'

export interface Selo {
  texto: string
  tom: 'bom' | 'quente' | 'novo' | 'ruim' | 'neutro'
}

interface ContatoLinhaProps {
  nome: string
  contato: string
  selo?: Selo | null
  /** Segunda linha: projeto, produto, origem. */
  sub: ReactNode
  /** Coluna da direita: em cima o principal, embaixo o apoio. */
  lado: ReactNode
  ladoSub?: ReactNode
  /** Link do WhatsApp ('' esconde o botão). */
  whatsapp: string
  whatsappTitulo?: string
  onWhatsapp?: () => void
  onAbrir: () => void
}

/** Uma pessoa na lista. O toque abre a ficha; o botão verde abre a conversa. */
export function ContatoLinha({ nome, contato, selo, sub, lado, ladoSub, whatsapp, whatsappTitulo = 'Chamar no WhatsApp', onWhatsapp, onAbrir }: ContatoLinhaProps) {
  return (
    <li className="ct">
      <button type="button" className="ct-abrir" onClick={onAbrir}>
        <span className="ct-av" aria-hidden>
          {(nome || contato || '?').charAt(0).toUpperCase()}
        </span>
        <span className="ct-txt">
          <span className="ct-nome">
            <b data-sensivel>{nome || contato || 'Sem nome'}</b>
            {selo && <span className={`ct-selo ct-selo-${selo.tom}`}>{selo.texto}</span>}
          </span>
          <span className="ct-sub">{sub}</span>
        </span>
        <span className="ct-lado">
          <span>{lado}</span>
          {ladoSub && <small>{ladoSub}</small>}
        </span>
      </button>
      {whatsapp ? (
        <a className="ct-zap" href={whatsapp} target="_blank" rel="noreferrer" title={whatsappTitulo} aria-label={`${whatsappTitulo}: ${nome || contato}`} onClick={onWhatsapp}>
          <i className="fa-brands fa-whatsapp" aria-hidden />
        </a>
      ) : (
        <span className="ct-zap ct-zap-sem" title="Sem telefone" aria-hidden>
          <i className="fa-brands fa-whatsapp" />
        </span>
      )}
    </li>
  )
}

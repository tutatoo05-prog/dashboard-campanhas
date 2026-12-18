import { useState, type ReactNode } from 'react'
import { quandoLegivel } from '@/lib/ficha.ts'

/** Peças do miolo da Janela: linha "rótulo · valor", e-mail, linha do tempo e respostas. */

/** E-mail comprido quebra antes do "@", não no meio do domínio. */
export function EmailQuebravel({ email }: { email: string }) {
  const arroba = email.lastIndexOf('@')
  if (arroba < 1) return email
  return (
    <>
      {email.slice(0, arroba)}
      <wbr />
      {email.slice(arroba)}
    </>
  )
}

interface LinhaProps {
  rotulo: string
  /** Texto menor abaixo do rótulo. */
  apoio?: string
  copiar?: string
  sensivel?: boolean
  children: ReactNode
}

export function Linha({ rotulo, apoio, copiar, sensivel, children }: LinhaProps) {
  const [copiado, setCopiado] = useState(false)
  return (
    <div className="lm-linha">
      <dt>
        {rotulo}
        {apoio && <small>{apoio}</small>}
      </dt>
      <dd data-sensivel={sensivel || undefined}>{children}</dd>
      {copiar && (
        <button
          type="button"
          className="lm-copiar"
          aria-label={copiado ? `${rotulo} copiado` : `Copiar ${rotulo}`}
          title={copiado ? 'Copiado' : 'Copiar'}
          onClick={() => {
            void navigator.clipboard?.writeText(copiar).then(() => {
              setCopiado(true)
              setTimeout(() => setCopiado(false), 1600)
            }, () => undefined)
          }}
        >
          <i className={copiado ? 'fa-solid fa-check' : 'fa-regular fa-copy'} aria-hidden />
        </button>
      )}
    </div>
  )
}

export interface ItemDoTempo {
  quando: number | string
  titulo: string
  detalhe?: string
  /** Cor do ponto: venda, abandono, pix_boleto, cancelamento, reembolso ou cadastro. */
  tom: string
}

export function LinhaDoTempo({ itens, carregando }: { itens: ItemDoTempo[]; carregando?: boolean }) {
  return (
    <ol className="lm-grupo lm-tl">
      {itens.map((item, i) => {
        const data = quandoLegivel(item.quando)
        return (
          <li key={`${item.quando}-${i}`} data-tom={item.tom}>
            <b>{item.titulo}</b>
            {item.detalhe && <span>{item.detalhe}</span>}
            {data && <time dateTime={new Date(item.quando).toISOString()}>{data}</time>}
          </li>
        )
      })}
      {carregando && <li className="lm-espera">Carregando o histórico completo...</li>}
      {!itens.length && !carregando && <li className="lm-espera">Nada registrado ainda.</li>}
    </ol>
  )
}

export function Respostas({ respostas }: { respostas: [string, string][] }) {
  return (
    <dl className="lm-grupo lm-respostas">
      {respostas.map(([pergunta, resposta]) => (
        <div key={pergunta}>
          <dt>{pergunta}</dt>
          <dd>{resposta}</dd>
        </div>
      ))}
    </dl>
  )
}

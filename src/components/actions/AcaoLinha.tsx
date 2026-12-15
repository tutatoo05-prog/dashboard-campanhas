import { useState, type CSSProperties, type ReactNode } from 'react'
import type { ActionItem, ActionStep } from '@/lib/actions.ts'
import { formatCurrency } from '@/lib/format.ts'
import { StepContent, StepLink } from './StepContent.tsx'
import { TipoPergunta } from './TipoCampanha.tsx'

const COR = { urgent: '#ff3b30', today: '#ff9500', later: '#8e8e93', good: '#30b457' } as const

/** "Pausar ou reduzir: Campanha X" vira o verbo em destaque e o nome da campanha embaixo. */
function separarTitulo(action: ActionItem): { titulo: string; sub: string } {
  const nome = action.campaign?.name
  if (nome && action.title.endsWith(`: ${nome}`)) return { titulo: action.title.slice(0, -nome.length - 2), sub: nome }
  const corte = action.title.indexOf(': ')
  if (corte > 0) return { titulo: action.title.slice(0, corte), sub: action.title.slice(corte + 2) }
  return { titulo: action.title, sub: action.why }
}

/** Só o passo da vez mostra a explicação; os outros ficam numa linha. */
function Passos({ steps, feitos, onToggle }: { steps: ActionStep[]; feitos: Set<number>; onToggle: (index: number) => void }) {
  const daVez = steps.findIndex((_, index) => !feitos.has(index))
  return (
    <ol className="step-list">
      {steps.map((step, index) => {
        const feito = feitos.has(index)
        return (
          <li key={step.text} className={feito ? 'step-done' : ''}>
            <button
              type="button"
              className="step-check"
              aria-pressed={feito}
              aria-label={feito ? `Desmarcar passo ${index + 1}` : `Marcar passo ${index + 1}`}
              onClick={() => onToggle(index)}
            >
              {feito ? <i className="fa-solid fa-check" aria-hidden /> : index + 1}
            </button>
            <StepContent step={index === daVez ? step : { text: step.text }} />
          </li>
        )
      })}
    </ol>
  )
}

interface AcaoLinhaProps {
  action: ActionItem
  feita: boolean
  aberta: boolean
  passosFeitos: Set<number>
  /** Nome da conta, só no modo "todas as contas". */
  conta?: string
  onAbrir: () => void
  onFeita: () => void
  onPasso: (index: number) => void
  onDetalhes?: () => void
  /** Adiar e ações na Meta. */
  ferramentas?: ReactNode
  responsavel?: ReactNode
}

/** Uma ação da lista: bolinha para concluir, o que fazer e onde. O toque abre o passo a passo. */
export function AcaoLinha({ action, feita, aberta, passosFeitos, conta, onAbrir, onFeita, onPasso, onDetalhes, ferramentas, responsavel }: AcaoLinhaProps) {
  const [extra, setExtra] = useState<'passos' | 'porque' | null>(null)
  const { titulo, sub } = separarTitulo(action)
  const corpoId = `acao-${action.id}`

  return (
    <li className={`ca ${aberta ? 'ca-aberta' : ''} ${feita ? 'ca-feita' : ''}`} style={{ '--ico': COR[action.priority] } as CSSProperties}>
      <div className="ca-linha">
        <button type="button" className="ca-check" onClick={onFeita} aria-pressed={feita} aria-label={feita ? `Desfazer: ${action.title}` : `Marcar como feito: ${action.title}`} title={feita ? 'Desfazer' : 'Marcar como feito'}>
          <i className="fa-solid fa-check" aria-hidden />
        </button>
        <button type="button" className="ca-abrir" onClick={onAbrir} aria-expanded={aberta} aria-controls={corpoId}>
          <span className="ini-tile-ico" aria-hidden>
            <i className={`fa-solid ${action.icon}`} />
          </span>
          <span className="ca-txt">
            <b>{titulo}</b>
            <span>{conta ? `${conta} · ${sub}` : sub}</span>
          </span>
          {Boolean(action.moneyAtStake) && (
            <span className="ca-dinheiro" title="Estimativa do que se perde por semana se nada for feito" data-sensivel>
              <b>~{formatCurrency(action.moneyAtStake).replace(/,\d\d$/, '')}</b>
              <small>por semana</small>
            </span>
          )}
          <i className={`fa-solid fa-chevron-down ini-lista-go ${aberta ? 'ini-girado' : ''}`} aria-hidden />
        </button>
        {responsavel}
      </div>

      {aberta && (
        <div className="ca-corpo" id={corpoId}>
          {sub !== action.why && action.why && <p className="ca-why">{action.why}</p>}
          {action.impact && <p className="ca-impacto">{action.impact}</p>}
          {action.pergunta && action.campaign && <TipoPergunta item={action.campaign} />}
          <div className="ca-botoes">
            <button type="button" className="ca-btn ca-btn-ok" onClick={onFeita}>
              <i className={`fa-solid ${feita ? 'fa-rotate-left' : 'fa-check'}`} aria-hidden /> {feita ? 'Desfazer' : 'Já fiz'}
            </button>
            {ferramentas}
          </div>
          <div className="ca-links">
            {action.steps.length > 0 && (
              <button type="button" onClick={() => setExtra(extra === 'passos' ? null : 'passos')} aria-expanded={extra === 'passos'}>
                Passo a passo{passosFeitos.size > 0 ? ` (${passosFeitos.size} de ${action.steps.length})` : ''}
              </button>
            )}
            {action.reasoning && (
              <button type="button" onClick={() => setExtra(extra === 'porque' ? null : 'porque')} aria-expanded={extra === 'porque'}>
                Por quê?
              </button>
            )}
            {onDetalhes && (
              <button type="button" onClick={onDetalhes}>
                Ver campanha
              </button>
            )}
            {action.links?.map((link) => (
              <StepLink key={link.href} link={link} className="" />
            ))}
          </div>
          {extra === 'passos' && <Passos steps={action.steps} feitos={passosFeitos} onToggle={onPasso} />}
          {extra === 'porque' && <p className="ca-porque">{action.reasoning}</p>}
        </div>
      )}
    </li>
  )
}

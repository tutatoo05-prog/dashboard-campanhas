import { useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { Popover, PopoverItem } from '@/components/ui/Popover.tsx'
import { daysInclusive, formatDateBr, MAX_CUSTOM_DAYS } from '@/lib/period.ts'
import { usePlatformStore } from '@/store/platformStore.ts'
import type { Period } from '@/types'

interface Intervalo {
  since: string
  until: string
}

const PRINCIPAIS: { value: Period; label: string }[] = [
  { value: 'today', label: 'Hoje' },
  { value: 'last7', label: '7 dias' },
  { value: 'last30', label: '30 dias' },
  { value: 'this_month', label: 'Mês' },
]

const OUTROS: { value: Period; label: string }[] = [
  { value: 'yesterday', label: 'Ontem' },
  { value: 'last_month', label: 'Mês passado' },
  { value: 'prev7', label: '7 dias anteriores' },
  { value: 'prev30', label: '30 dias anteriores' },
]

function Datas({ inicial, onAplicar }: { inicial: Intervalo; onAplicar: (intervalo: Intervalo) => void }) {
  const [datas, setDatas] = useState(inicial)
  const dias = daysInclusive(datas.since, datas.until)
  const valido = dias != null && dias >= 1 && dias <= MAX_CUSTOM_DAYS
  return (
    <form
      className="pop-datas"
      onSubmit={(evento) => {
        evento.preventDefault()
        if (valido) onAplicar(datas)
      }}
    >
      <label>
        De
        <input type="date" value={datas.since} max={datas.until} onChange={(evento) => setDatas({ ...datas, since: evento.target.value })} />
      </label>
      <label>
        Até
        <input type="date" value={datas.until} min={datas.since} onChange={(evento) => setDatas({ ...datas, until: evento.target.value })} />
      </label>
      {dias != null && dias > MAX_CUSTOM_DAYS && <small>Escolha até {MAX_CUSTOM_DAYS} dias.</small>}
      <button type="submit" className="pop-aplicar" disabled={!valido}>
        Ver estas datas
      </button>
    </form>
  )
}

interface SeletorPeriodoProps {
  period: Period
  onPeriod: (period: Period) => void
  /** Sem `onIntervalo`, o calendário não aparece: só os quatro atalhos. */
  intervalo?: Intervalo
  onIntervalo?: (intervalo: Intervalo) => void
}

/** Período: quatro atalhos num seletor deslizante e o calendário para o resto. */
export function SeletorPeriodo({ period, intervalo, onPeriod, onIntervalo }: SeletorPeriodoProps) {
  const indice = PRINCIPAIS.findIndex((item) => item.value === period)
  const outro =
    period === 'custom' && intervalo
      ? `${formatDateBr(intervalo.since).slice(0, 5)} – ${formatDateBr(intervalo.until).slice(0, 5)}`
      : OUTROS.find((item) => item.value === period)?.label

  return (
    <div className="pc-periodo">
      <div className="pc-seg" role="group" aria-label="Período" style={{ '--i': Math.max(0, indice) } as CSSProperties}>
        <span className="pc-seg-thumb" data-oculto={indice < 0} aria-hidden />
        {PRINCIPAIS.map((item) => (
          <button key={item.value} type="button" aria-pressed={item.value === period} onClick={() => onPeriod(item.value)}>
            {item.label}
          </button>
        ))}
      </div>
      {intervalo && onIntervalo && (
        <Popover
          rotulo="Escolher outro período"
          className={`pc-cal ${outro ? 'pc-cal-on' : ''}`}
          botao={
            <>
              <i className="fa-regular fa-calendar" aria-hidden />
              {outro && <span>{outro}</span>}
            </>
          }
        >
          {(fechar) => (
            <>
              {OUTROS.map((item) => (
                <PopoverItem
                  key={item.value}
                  ativo={item.value === period}
                  onClick={() => {
                    onPeriod(item.value)
                    fechar()
                  }}
                >
                  {item.label}
                </PopoverItem>
              ))}
              <Datas
                inicial={intervalo}
                onAplicar={(novo) => {
                  onIntervalo(novo)
                  onPeriod('custom')
                  fechar()
                }}
              />
            </>
          )}
        </Popover>
      )}
    </div>
  )
}

/** Conta e plataforma numa pílula só; o menu também leva para Comparar períodos. */
export function SeletorConta({ contas, contaId, onConta, soMeta }: { contas: { id: string; name: string }[]; contaId: string | null; onConta: (id: string) => void; /** Tela que só existe para a Meta: o menu mostra apenas as contas. */ soMeta?: boolean }) {
  const platform = usePlatformStore((state) => state.platform)
  const setPlatform = usePlatformStore((state) => state.setPlatform)
  const navigate = useNavigate()
  const isMeta = soMeta || platform === 'meta'
  const nome = isMeta ? (contas.find((conta) => conta.id === contaId)?.name ?? 'Meta Ads') : 'Google Ads'

  return (
    <Popover
      rotulo="Trocar a conta de anúncios"
      className="pc-conta"
      botao={
        <>
          <i className={`fa-brands ${isMeta ? 'fa-meta' : 'fa-google'}`} aria-hidden />
          <span className="pc-conta-nome">{nome}</span>
          <i className="fa-solid fa-chevron-down pc-seta" aria-hidden />
        </>
      }
    >
      {(fechar) => (
        <>
          {isMeta && contas.length > 0 && (
            <div className="pop-grupo pop-rolar">
              {contas.map((conta) => (
                <PopoverItem
                  key={conta.id}
                  ativo={conta.id === contaId}
                  onClick={() => {
                    onConta(conta.id)
                    fechar()
                  }}
                >
                  {conta.name}
                </PopoverItem>
              ))}
            </div>
          )}
          {!soMeta && (
            <>
              <div className="pop-grupo">
                <PopoverItem
                  ativo={isMeta}
                  onClick={() => {
                    setPlatform('meta')
                    fechar()
                  }}
                >
                  <i className="fa-brands fa-meta" aria-hidden /> Meta Ads
                </PopoverItem>
                <PopoverItem
                  ativo={!isMeta}
                  nota="em breve"
                  onClick={() => {
                    setPlatform('google')
                    fechar()
                  }}
                >
                  <i className="fa-brands fa-google" aria-hidden /> Google Ads
                </PopoverItem>
              </div>
              <div className="pop-grupo">
                <PopoverItem onClick={() => navigate('/compare')}>
                  <i className="fa-solid fa-scale-balanced" aria-hidden /> Comparar períodos
                </PopoverItem>
              </div>
            </>
          )}
        </>
      )}
    </Popover>
  )
}

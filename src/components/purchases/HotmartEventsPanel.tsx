import { useQuery } from '@tanstack/react-query'
import { fetchHotmartEvents } from '@/services/hotmartEventsService.ts'
import { formatCurrency, formatNumber } from '@/lib/format.ts'
import { Link } from 'react-router-dom'

interface CardProps {
  label: string
  value: number
  hint: string
  tone: 'amber' | 'red' | 'zinc'
  /** Abre a Recuperação já filtrada: lá cada pessoa tem a mensagem pronta e as anotações. */
  to: string
}

function Card({ label, value, hint, tone, to }: CardProps) {
  const color = tone === 'amber' ? 'text-amber-200' : tone === 'red' ? 'text-red-300' : 'text-zinc-50'
  return (
    <Link to={to} className="kpi-card cursor-pointer text-left transition-colors hover:border-amber-400/60" title="Abrir na Recuperação">
      <p className="section-label">{label}</p>
      <p className={`mt-0.5 text-lg font-semibold ${color}`}>{formatNumber(value)}</p>
      <p className="mt-0.5 text-[11px] text-zinc-500">{hint}</p>
      <p className="mt-1 text-[11px] font-semibold text-amber-200">
        Abrir na Recuperação <i className="fa-solid fa-arrow-right" aria-hidden="true" />
      </p>
    </Link>
  )
}

/** Pendências vindas dos eventos da Hotmart: quem gerou Pix/boleto e não pagou, carrinhos abandonados... */
export function HotmartEventsPanel() {
  const query = useQuery({
    queryKey: ['hotmart-events'],
    queryFn: () => fetchHotmartEvents(),
    retry: false,
    staleTime: 60_000,
  })

  if (query.isLoading) return null

  if (query.isError || !query.data?.resumo) {
    return (
      <p className="text-xs text-zinc-600">
        <i className="fa-solid fa-circle-info mr-1.5" />
        Não consegui ler os eventos da Hotmart (planilha de tracking) agora.
      </p>
    )
  }

  const { resumo } = query.data

  return (
    <section className="space-y-2">
      <div>
        <p className="section-label">Hotmart · pendências</p>
        <h3 className="section-title mt-1">Quem ainda pode virar venda</h3>
        <p className="mt-1 text-xs text-zinc-600">
          Eventos da Hotmart registrados na planilha de tracking. Clique para abrir na Recuperação, com a mensagem pronta para chamar no WhatsApp.
        </p>
      </div>
      <div className="kpi-scroll kpi-grid-4">
        <Card
          label="Pix e boletos pendentes"
          value={resumo.pixBoleto.pendentes}
          tone="amber"
          hint={
            resumo.pixBoleto.pendentes > 0
              ? `${formatCurrency(resumo.pixBoleto.valorPendente)} a receber${resumo.pixBoleto.vencidos ? ` · ${resumo.pixBoleto.vencidos} vencido(s)?` : ''}`
              : resumo.pixBoleto.vencidos
                ? `${resumo.pixBoleto.vencidos} vencido(s)?`
                : 'nenhum em aberto'
          }
          to="/recuperacao?motivo=pix_boleto"
        />
        <Card
          label="Carrinhos abandonados"
          value={resumo.abandono.emAberto}
          tone="zinc"
          hint={`${formatNumber(resumo.abandono.recuperadas)} já compraram (saem da lista)`}
          to="/recuperacao?motivo=abandono"
        />
        <Card
          label="Cancelamentos e atrasos"
          value={resumo.cancelamentos.total}
          tone="zinc"
          hint={[
            resumo.cancelamentos.canceladas ? `${resumo.cancelamentos.canceladas} cancelada(s)` : '',
            resumo.cancelamentos.atrasadas ? `${resumo.cancelamentos.atrasadas} atrasada(s)` : '',
            resumo.cancelamentos.expiradas ? `${resumo.cancelamentos.expiradas} expirada(s)` : '',
          ]
            .filter(Boolean)
            .join(' · ') || 'nenhum'}
          to="/recuperacao?motivo=cancelamento"
        />
        <Card
          label="Reembolsos e chargebacks"
          value={resumo.reembolsos.total}
          tone={resumo.reembolsos.total > 0 ? 'red' : 'zinc'}
          hint={resumo.reembolsos.total > 0 ? 'atenção' : 'nenhum'}
          to="/recuperacao?motivo=reembolso"
        />
      </div>
    </section>
  )
}

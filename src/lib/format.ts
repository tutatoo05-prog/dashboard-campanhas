export function formatCurrency(value?: number | null): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value ?? 0)
}

export function formatNumber(value?: number | null): string {
  return new Intl.NumberFormat('pt-BR').format(value ?? 0)
}

export function formatPercent(value?: number | null): string {
  return `${(value ?? 0).toFixed(2).replace('.', ',')}%`
}

export function formatDecimal(value?: number | null, digits = 2): string {
  return (value ?? 0).toFixed(digits).replace('.', ',')
}

const TZ_SP = 'America/Sao_Paulo'

function dataValida(value: string | null | undefined): Date | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** "12/12/2026, 14:30" no horário de Brasília ("—" quando não há data). */
export function formatDateTime(value: string | null | undefined): string {
  const date = dataValida(value)
  if (!date) return '—'
  return date.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TZ_SP })
}

/** "12/12/2026" no horário de Brasília ("—" quando não há data). */
export function formatDateOnly(value: string | null | undefined): string {
  const date = dataValida(value)
  if (!date) return '—'
  return date.toLocaleDateString('pt-BR', { timeZone: TZ_SP })
}

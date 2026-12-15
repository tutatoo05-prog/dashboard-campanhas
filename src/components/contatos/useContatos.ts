import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { montarContatos } from '@/lib/contatos.ts'
import { originLabel } from '@/lib/leadOrigins.ts'
import { enriquecerLeads } from '@/lib/leadsAnalytics.ts'
import { agruparRegistros, eventosComoRegistros, pessoasDeRegistros } from '@/lib/mergeRegistros.ts'
import { isAdmin } from '@/lib/roles.ts'
import { fetchHotmartEvents } from '@/services/hotmartEventsService.ts'
import { fetchLeads } from '@/services/leadService.ts'
import { fetchPurchases } from '@/services/purchaseService.ts'
import { fetchRegistros } from '@/services/registrosService.ts'
import { useAuthStore } from '@/store/authStore.ts'
import type { Lead, Registro } from '@/types'

function leadComoRegistro(lead: Lead): Registro {
  return {
    planilha: originLabel(lead.origem),
    aba: '',
    tipo: 'lead',
    nome: lead.nome ?? '',
    email: lead.email ?? '',
    telefone: lead.telefone ?? '',
    data: lead.created_at ?? '',
    canal: lead.veio_de ?? '',
    campanha: lead.campanha ?? '',
    criativo: lead.criativo ?? '',
  }
}

/** Todas as pessoas (uma vez cada), para as abas Pessoas e Números. Se os registros falharem, segue só com os leads. */
export function useContatos() {
  // O cargo "usuario" não tem acesso aos registros: para ele a lista junta os leads e os eventos da Hotmart
  // (os mesmos da tela de Compras). Sem os eventos, ninguém apareceria como quente.
  const admin = isAdmin(useAuthStore((state) => state.user))
  const registros = useQuery({ queryKey: ['registros'], queryFn: () => fetchRegistros(), retry: false, enabled: admin })
  const leads = useQuery({ queryKey: ['leads'], queryFn: fetchLeads, retry: false })
  const eventos = useQuery({ queryKey: ['hotmart-events'], queryFn: () => fetchHotmartEvents(), retry: false, enabled: !admin || registros.isError })
  const compras = useQuery({ queryKey: ['purchases'], queryFn: fetchPurchases, retry: false })

  const pessoas = useMemo(() => {
    if (registros.data) return pessoasDeRegistros(registros.data.records)
    return (!admin || registros.isError) && leads.data ? agruparRegistros([...leads.data.map(leadComoRegistro), ...eventosComoRegistros(eventos.data?.events ?? [])]) : []
  }, [registros.data, registros.isError, leads.data, eventos.data, admin])
  const ricos = useMemo(() => enriquecerLeads(leads.data ?? [], compras.data ?? [], pessoas), [leads.data, compras.data, pessoas])
  const contatos = useMemo(() => montarContatos(pessoas, ricos), [pessoas, ricos])

  return {
    registros,
    contatos,
    carregando: registros.isLoading || leads.isLoading || eventos.isLoading || compras.isLoading,
    /** Só é erro quando nenhuma das duas fontes respondeu. */
    erro: leads.isError && !registros.data && !registros.isLoading ? (leads.error as Error) : null,
    /** Os eventos da Hotmart falharam: faltam as pessoas que só existem na Hotmart. */
    parcial: (registros.isError || !admin) && eventos.isError && !leads.isError,
  }
}

export function textoDoErro(erro: Error): string {
  return erro.message === 'SESSION_EXPIRED' ? 'Sua sessão expirou. Faça login novamente.' : erro.message || 'Não foi possível carregar os contatos.'
}

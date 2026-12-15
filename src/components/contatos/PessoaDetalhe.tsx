import { useQuery, useQueryClient } from '@tanstack/react-query'
import { RegistroModal } from '@/components/registros/RegistroModal.tsx'
import { confirmar } from '@/components/ui/ConfirmDialog.tsx'
import { isAdmin } from '@/lib/roles.ts'
import type { RegistroAgrupado } from '@/lib/mergeRegistros.ts'
import { fetchPurchases } from '@/services/purchaseService.ts'
import { apagarRegistro } from '@/services/registrosService.ts'
import { useAuthStore } from '@/store/authStore.ts'

/** Histórico completo de uma pessoa, com o "Apagar" para administradores. */
export function PessoaDetalhe({ pessoa, onClose, onApagada }: { pessoa: RegistroAgrupado; onClose: () => void; onApagada?: () => void }) {
  const queryClient = useQueryClient()
  const admin = isAdmin(useAuthStore((state) => state.user))
  const compras = useQuery({ queryKey: ['purchases'], queryFn: fetchPurchases, retry: false })

  async function apagar() {
    const ok = await confirmar({
      titulo: `Apagar ${pessoa.nome || 'esta pessoa'}?`,
      texto:
        'A pessoa some de toda a página Contatos. Os cadastros que entraram direto no dash são apagados do banco. O que veio do site só fica escondido, e as vendas da Hotmart dela também somem daqui. Se a pessoa se cadastrar de novo depois, o novo cadastro aparece.',
      confirmar: 'Apagar',
      perigo: true,
    })
    if (!ok) return
    try {
      await apagarRegistro([pessoa, ...pessoa.historico].map((item) => ({ email: item.email, telefone: item.telefone })))
      ;(onApagada ?? onClose)()
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['registros'] }), queryClient.invalidateQueries({ queryKey: ['leads'] })])
    } catch (erro) {
      await confirmar({ titulo: 'Não consegui apagar', texto: erro instanceof Error ? erro.message : 'Tente de novo.', confirmar: 'Ok', cancelar: 'Fechar' })
    }
  }

  return <RegistroModal record={pessoa} purchases={compras.isError ? [] : compras.data} onClose={onClose} onApagar={admin ? () => void apagar() : undefined} />
}

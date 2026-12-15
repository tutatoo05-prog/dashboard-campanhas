import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { confirmar } from '@/components/ui/ConfirmDialog.tsx'
import { formatNumber } from '@/lib/format.ts'
import { executarImportacao, fetchImportacao } from '@/services/registrosService.ts'

/** Importação única do histórico das planilhas do Google para o banco. Some depois de feita. */
export function ImportarHistorico() {
  const queryClient = useQueryClient()
  const consulta = useQuery({ queryKey: ['registros-importacao'], queryFn: fetchImportacao, retry: false })
  const importar = useMutation({
    mutationFn: executarImportacao,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['registros-importacao'] })
      await queryClient.invalidateQueries({ queryKey: ['registros'] })
    },
  })
  const dados = consulta.data
  if (!dados || dados.feita || dados.semCopia || !(dados.pendentes > 0)) return null

  async function aoImportar() {
    const ok = await confirmar({
      titulo: 'Importar o histórico das planilhas?',
      texto: `Vão entrar ${formatNumber(dados?.pendentes ?? 0)} cadastros no banco, sem repetir quem já está. Isso só acrescenta, não apaga nada.`,
      confirmar: 'Importar',
    })
    if (ok) importar.mutate()
  }

  return (
    <section className="wg-card ct-importar">
      <div>
        <b>{formatNumber(dados.pendentes)} cadastros ainda só estão nas planilhas do Google</b>
        <p title={(dados.detalhe ?? []).map((item) => `${item.grupo} ${item.nome}: ${formatNumber(item.total)}`).join('\n')}>Importe uma vez e tudo passa a vir do banco. Ninguém entra repetido.</p>
        {importar.isError && <p className="lv-error">{(importar.error as Error).message}</p>}
      </div>
      <button type="button" className="pc-cal pc-cal-on" disabled={importar.isPending} onClick={() => void aoImportar()}>
        {importar.isPending ? 'Importando…' : 'Importar'}
      </button>
    </section>
  )
}

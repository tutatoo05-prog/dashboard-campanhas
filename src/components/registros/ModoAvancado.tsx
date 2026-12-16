import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { PessoaDetalhe } from '@/components/contatos/PessoaDetalhe.tsx'
import { textoDoErro, useContatos } from '@/components/contatos/useContatos.ts'
import { ExplorarRegistros, type InicioExplorar } from '@/components/registros/ExplorarRegistros.tsx'
import { ExportCsvModal } from '@/components/registros/ExportCsvModal.tsx'
import type { RegistroAgrupado } from '@/lib/mergeRegistros.ts'
import { isAdmin } from '@/lib/roles.ts'
import { useAuthStore } from '@/store/authStore.ts'

type DadosContatos = ReturnType<typeof useContatos>

/** Como o Modo avançado abre em cada tela: já no recorte dela. */
const VISOES = {
  pessoas: { dim: 'canal', metrica: 'pessoas', periodo: '28' },
  recuperar: {
    dim: 'campanha',
    metrica: 'abandonaram',
    periodo: '28',
    regras: [{ campo: 'situacao', op: 'em', valores: ['Gerou Pix/boleto', 'Abandonou o carrinho', 'Cancelou/atrasou'] }],
  },
  compras: { dim: 'campanha', metrica: 'receita', periodo: '90' },
} satisfies Record<string, InicioExplorar>

/** Aberto ou fechado fica no endereço (?avancado=1): o Voltar do navegador fecha e os outros parâmetros continuam. */
export function useAvancado() {
  const [params, setParams] = useSearchParams()
  const abrir = useCallback(
    () =>
      setParams((atual) => {
        const novo = new URLSearchParams(atual)
        novo.set('avancado', '1')
        return novo
      }),
    [setParams],
  )
  const fechar = useCallback(
    () =>
      setParams(
        (atual) => {
          const novo = new URLSearchParams(atual)
          novo.delete('avancado')
          return novo
        },
        { replace: true },
      ),
    [setParams],
  )
  return { aberto: params.get('avancado') === '1', abrir, fechar }
}

/** Enquanto as pessoas carregam (ou se a leitura falhar), a tela cheia já aparece e dá para fechar. */
function Espera({ erro, onClose }: { erro: Error | null; onClose: () => void }) {
  useEffect(() => {
    const aoTeclar = (evento: KeyboardEvent) => evento.key === 'Escape' && onClose()
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [onClose])
  return createPortal(
    <div className="xp" role="dialog" aria-modal="true" aria-label="Modo avançado" aria-busy={!erro}>
      <header className="xp-topo">
        <div className="xp-topo-titulo">
          <strong>Modo avançado</strong>
        </div>
        <button type="button" className="xp-fechar" onClick={onClose} title="Fechar (Esc)" aria-label="Fechar">
          <i className="fa-solid fa-xmark" aria-hidden />
        </button>
      </header>
      <p className="wg-vazio" role="status">
        {erro ? textoDoErro(erro) : 'Carregando as pessoas…'}
      </p>
    </div>,
    document.body,
  )
}

interface TelaProps {
  dados: DadosContatos
  inicio?: InicioExplorar
  /** Só as pessoas deste projeto (chave "tipo||nome"). */
  projeto?: string
  onClose: () => void
}

/** A tela cheia, com a ficha da pessoa e a planilha que abrem de dentro dela. */
export function TelaAvancada({ dados, inicio, projeto = '', onClose }: TelaProps) {
  const [selecionada, setSelecionada] = useState<RegistroAgrupado | null>(null)
  const [exportar, setExportar] = useState<{ pessoas: RegistroAgrupado[]; nome: string } | null>(null)
  const { contatos, carregando, erro } = dados
  const pessoas = useMemo(() => contatos.filter((c) => !projeto || c.projetos.includes(projeto)).map((c) => c.pessoa), [contatos, projeto])
  if (carregando || erro) return <Espera erro={erro} onClose={onClose} />
  return (
    <>
      <ExplorarRegistros pessoas={pessoas} inicio={inicio} onClose={onClose} onOpenRecord={setSelecionada} onExportarPessoas={(lista, nome) => setExportar({ pessoas: lista, nome })} />
      {exportar && <ExportCsvModal filename={exportar.nome} records={exportar.pessoas} onClose={() => setExportar(null)} />}
      {selecionada && <PessoaDetalhe pessoa={selecionada} onClose={() => setSelecionada(null)} />}
    </>
  )
}

/** Para telas que não usam a lista de contatos: só busca as pessoas quando o Modo avançado abre. */
function TelaQueBusca(props: Omit<TelaProps, 'dados'>) {
  return <TelaAvancada {...props} dados={useContatos()} />
}

export function BotaoAvancado({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="pc-conta ct-avancado" onClick={onClick}>
      <i className="fa-solid fa-chart-line" aria-hidden /> Modo avançado
    </button>
  )
}

/** Botão + tela cheia, abertos por cima da página. Só para admin, que é quem lê a base completa. */
export function ModoAvancado({ visao, dados, projeto }: { visao: keyof typeof VISOES; dados?: DadosContatos; projeto?: string }) {
  const admin = isAdmin(useAuthStore((state) => state.user))
  const { aberto, abrir, fechar } = useAvancado()
  if (!admin) return null
  const tela = { inicio: VISOES[visao], projeto, onClose: fechar }
  return (
    <>
      <BotaoAvancado onClick={abrir} />
      {aberto && (dados ? <TelaAvancada {...tela} dados={dados} /> : <TelaQueBusca {...tela} />)}
    </>
  )
}

import { useMemo } from 'react'
import { AnotacaoCampos, AnotacaoRodape, useAnotacao } from '@/components/leads/Anotacao.tsx'
import { EmailQuebravel, Linha, LinhaDoTempo, Respostas } from '@/components/ui/Ficha.tsx'
import { Janela, Secao } from '@/components/ui/Janela.tsx'
import { linhasDeOrigem, paginaLegivel, quandoLegivel, respostasLegiveis, telefoneLegivel } from '@/lib/ficha.ts'
import { formatCurrency } from '@/lib/format.ts'
import { categoriaDe, type RegistroAgrupado } from '@/lib/mergeRegistros.ts'
import { SITUACAO_ROTULO, whatsappDe, type LeadRico } from '@/lib/leadsAnalytics.ts'
import type { LeadNota } from '@/types'

const CATEGORIA_TITULO: Record<string, string> = {
  venda: 'Compra aprovada',
  pix_boleto: 'Gerou Pix/boleto',
  abandono: 'Abandonou o carrinho',
  cancelamento: 'Cancelamento ou atraso',
  reembolso: 'Reembolso',
}

interface LeadModalProps {
  rico: LeadRico
  pessoa: RegistroAgrupado | null
  nota: LeadNota | undefined
  carregandoHistorico: boolean
  onClose: () => void
  onTimeline: () => void
}

/** Janela com tudo sobre um lead: contato, origem, respostas, linha do tempo e a anotação interna da equipe. */
export function LeadModal({ rico, pessoa, nota, carregandoHistorico, onClose, onTimeline }: LeadModalProps) {
  const { lead } = rico
  const anotacao = useAnotacao(lead.chave ?? '', nota)

  const linhaDoTempo = useMemo(() => {
    const itens = (pessoa?.historico ?? []).map((p) => {
      const categoria = categoriaDe(p)
      const ts = p.data ? new Date(p.data).getTime() : 0
      const parcelaSeguinte = categoria === 'venda' && Number(p.recorrencia) > 1 && p.evento
      const titulo = parcelaSeguinte || (categoria ? CATEGORIA_TITULO[categoria] : p.tipo === 'lead' ? `Cadastrou (${p.aba || p.planilha})` : p.aba || 'Registro')
      const detalhe = [p.produto, p.valor != null ? formatCurrency(p.valor) : '', p.campanha].filter(Boolean).join(' · ')
      return { quando: Number.isFinite(ts) ? ts : 0, titulo, detalhe, lead: p.tipo === 'lead', tom: categoria ?? 'cadastro' }
    })
    if (rico.ts && !itens.some((i) => i.lead && Math.abs(i.quando - rico.ts) < 86_400_000)) {
      itens.push({ quando: rico.ts, titulo: `Cadastrou em ${rico.projeto}`, detalhe: lead.campanha ?? '', lead: true, tom: 'cadastro' })
    }
    return itens.sort((a, b) => b.quando - a.quando).slice(0, 12)
  }, [pessoa, rico, lead.campanha])

  const respostas = respostasLegiveis(lead.respostas)
  const zap = whatsappDe(rico.telefone)
  const origem = linhasDeOrigem([
    ['Veio de', [lead.veio_de, lead.midia].filter(Boolean).join(' / ')],
    ['Campanha', lead.campanha],
    ['Criativo', lead.criativo || lead.ad_id],
    ['Página', paginaLegivel(lead.landing_url ?? '')],
  ])

  return (
    <Janela
      titulo={rico.nome || 'Sem nome'}
      tituloSensivel
      inicial={rico.nome || rico.email || '?'}
      sub={
        <>
          <span className={`lm-selo ${rico.situacao}`}>{SITUACAO_ROTULO[rico.situacao]}</span>
          Interesse {rico.score} de 100
        </>
      }
      naoSalvo={anotacao.alterado}
      rodape={<AnotacaoRodape anotacao={anotacao} />}
      onClose={onClose}
    >
      <div className="lm-acoes">
        {zap && (
          <a className="lm-acao zap" href={`https://wa.me/${zap}`} target="_blank" rel="noreferrer">
            <i className="fa-brands fa-whatsapp" aria-hidden /> WhatsApp
          </a>
        )}
        {rico.email && (
          <a className="lm-acao" href={`mailto:${rico.email}`}>
            <i className="fa-regular fa-envelope" aria-hidden /> E-mail
          </a>
        )}
        <button type="button" className="lm-acao" onClick={onTimeline}>
          <i className="fa-solid fa-clock-rotate-left" aria-hidden /> Histórico
        </button>
      </div>

      <div className="lm-colunas">
        <div className="lm-coluna">
          <Secao titulo="Contato">
            <dl className="lm-grupo">
              <Linha rotulo="WhatsApp" copiar={rico.telefone || undefined} sensivel>
                {rico.telefone ? telefoneLegivel(rico.telefone) : 'Não informado'}
              </Linha>
              <Linha rotulo="E-mail" copiar={rico.email || undefined} sensivel>
                {rico.email ? <EmailQuebravel email={rico.email} /> : 'Não informado'}
              </Linha>
              {rico.uf && <Linha rotulo="Estado">{rico.uf}</Linha>}
            </dl>
          </Secao>

          <Secao titulo="Cadastro">
            <dl className="lm-grupo">
              <Linha rotulo="Projeto">
                {rico.projeto}
                {rico.inscritoEm > 1 && ` e mais ${rico.inscritoEm - 1}`}
              </Linha>
              {rico.ts > 0 && <Linha rotulo="Data">{quandoLegivel(rico.ts)}</Linha>}
              {origem.map(([rotulo, valor]) => (
                <Linha key={rotulo} rotulo={rotulo}>
                  {valor}
                </Linha>
              ))}
              {rico.comprou && (
                <Linha rotulo="Compra">
                  {formatCurrency(rico.valor)}
                  {rico.produto && ` · ${rico.produto}`}
                </Linha>
              )}
            </dl>
          </Secao>
        </div>

        <Secao titulo="Linha do tempo">
          <LinhaDoTempo itens={linhaDoTempo} carregando={!pessoa && carregandoHistorico} />
        </Secao>
      </div>

      {respostas.length > 0 && (
        <Secao titulo="Respostas do formulário">
          <Respostas respostas={respostas} />
        </Secao>
      )}

      <Secao titulo="Anotação interna">
        <AnotacaoCampos anotacao={anotacao} placeholder="Ex.: pediu desconto, retornar amanhã de manhã" />
      </Secao>
    </Janela>
  )
}

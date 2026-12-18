import { useState } from 'react'
import { AnotacaoCampos, AnotacaoRodape, useAnotacao } from '@/components/leads/Anotacao.tsx'
import { EmailQuebravel, Linha, LinhaDoTempo, Respostas } from '@/components/ui/Ficha.tsx'
import { Janela, Secao } from '@/components/ui/Janela.tsx'
import { primeiroNome } from '@/lib/contato.ts'
import { linhasDeOrigem, paginaLegivel, quandoLegivel, respostasLegiveis, telefoneLegivel } from '@/lib/ficha.ts'
import { formatCurrency } from '@/lib/format.ts'
import { dataRelativa, whatsappDe } from '@/lib/leadsAnalytics.ts'
import type { CasoRecuperacao, MotivoRecuperacao } from '@/services/recuperacaoService.ts'
import type { LeadNota, SituacaoContato } from '@/types'

export const MOTIVO_ROTULO: Record<MotivoRecuperacao, string> = {
  abandono: 'Carrinho abandonado',
  pix_boleto: 'Pix/boleto não pago',
  cancelamento: 'Cancelou / atrasou',
  reembolso: 'Reembolso / chargeback',
}

export const CONTATO_ROTULO: Record<SituacaoContato, string> = {
  novo: 'Ainda não contatado',
  chamado: 'Chamado',
  respondeu: 'Respondeu',
  sem_interesse: 'Sem interesse',
}

/** Mensagem pronta para abrir a conversa no WhatsApp, de acordo com o motivo. */
export function mensagemDeRecuperacao(caso: CasoRecuperacao): string {
  const oi = primeiroNome(caso.nome) ? `Oi, ${primeiroNome(caso.nome)}! Tudo bem?` : 'Oi! Tudo bem?'
  const produto = caso.produto || 'o curso'
  switch (caso.motivo) {
    case 'abandono':
      return `${oi} Aqui é da equipe da Tuzinho Academy. Vi que você começou a inscrição no ${produto} e não chegou a finalizar. Ficou alguma dúvida ou aconteceu algum problema no pagamento? Posso te ajudar por aqui.`
    case 'pix_boleto':
      return `${oi} Aqui é da equipe da Tuzinho Academy. Vi que você gerou o ${caso.pagamento?.toLowerCase().includes('pix') ? 'Pix' : 'pagamento'} do ${produto}, mas ele ainda não foi confirmado. Quer que eu te mande um novo link pra garantir sua vaga?`
    case 'cancelamento':
      return `${oi} Aqui é da equipe da Tuzinho Academy. Vi que teve um problema com o seu acesso ao ${produto} (cancelamento/pagamento em atraso). Aconteceu alguma coisa? Quero entender e ver como posso te ajudar a continuar.`
    case 'reembolso':
      return `${oi} Aqui é da equipe da Tuzinho Academy. Vi que você pediu o reembolso do ${produto}. Pode me contar o que te fez desistir? Sua resposta ajuda muito a gente a melhorar, e se tiver algo que eu possa resolver, resolvo.`
  }
}

function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`
}

interface Props {
  caso: CasoRecuperacao
  nota: LeadNota | undefined
  onClose: () => void
}

/** Janela da pessoa na Recuperação: a mensagem pronta, o caso, o contexto (cadastro, compras), a linha do tempo e a anotação. */
export function RecuperacaoModal({ caso, nota, onClose }: Props) {
  const anotacao = useAnotacao(caso.chave, nota)
  const [mensagem, setMensagem] = useState(() => mensagemDeRecuperacao(caso))

  const zap = whatsappDe(caso.telefone)
  const respostas = respostasLegiveis(caso.lead?.respostas)
  const local = [caso.cidade, caso.estado].filter(Boolean).join(', ')
  const { carrinhos, pixBoletos } = caso.tentativas
  const tentativas = [carrinhos ? plural(carrinhos, 'carrinho', 'carrinhos') : '', pixBoletos ? `${pixBoletos} Pix/boleto` : ''].filter(Boolean).join(' · ')
  const origemDaCompra = [caso.canal, caso.campanha].filter(Boolean).join(' · ')
  const origemDoLead = linhasDeOrigem([
    ['Veio de', caso.lead?.veioDe],
    ['Campanha', caso.lead?.campanha],
    ['Criativo', caso.lead?.criativo],
    ['Página', paginaLegivel(caso.lead?.pagina ?? '')],
  ])

  function abrirWhatsApp() {
    window.open(`https://wa.me/${zap}?text=${encodeURIComponent(mensagem)}`, '_blank', 'noopener')
    // Abriu a conversa: marca como "chamado" se ainda estava sem contato (a equipe pode trocar depois).
    if (caso.chave && anotacao.situacao === 'novo') anotacao.salvar.mutate('chamado')
  }

  return (
    <Janela
      titulo={caso.nome || 'Sem nome'}
      tituloSensivel
      inicial={caso.nome || caso.email || '?'}
      sub={
        <>
          <span className={`lm-selo ${caso.estadoCaso === 'recuperado' ? 'aluno' : caso.motivo}`}>{caso.rotulo}</span>
          {dataRelativa(new Date(caso.data).getTime())}
        </>
      }
      naoSalvo={anotacao.alterado}
      rodape={<AnotacaoRodape anotacao={anotacao} />}
      onClose={onClose}
    >
      {(zap || caso.email) && (
        <div className="lm-pilha">
          {zap && (
            <div className="lm-grupo lm-nota">
              <textarea value={mensagem} maxLength={1000} rows={3} aria-label="Mensagem para o WhatsApp" onChange={(e) => setMensagem(e.target.value)} />
            </div>
          )}
          <div className="lm-acoes">
            {zap && (
              <button type="button" className="lm-acao zap" onClick={abrirWhatsApp}>
                <i className="fa-brands fa-whatsapp" aria-hidden /> Abrir no WhatsApp
              </button>
            )}
            {caso.email && (
              <a className="lm-acao" href={`mailto:${caso.email}`}>
                <i className="fa-regular fa-envelope" aria-hidden /> E-mail
              </a>
            )}
          </div>
        </div>
      )}

      <div className="lm-colunas">
        <div className="lm-coluna">
          <Secao titulo="Compra">
            <dl className="lm-grupo">
              <Linha rotulo="Produto">
                {caso.produto || 'Não informado'}
                {caso.oferta && ` · oferta ${caso.oferta}`}
              </Linha>
              {caso.valor != null && (
                <Linha rotulo="Valor">
                  {formatCurrency(caso.valor)}
                  {caso.parcelas && caso.parcelas > 1 ? ` em ${caso.parcelas}x` : ''}
                </Linha>
              )}
              {caso.pagamento && <Linha rotulo="Pagamento">{caso.pagamento}</Linha>}
              <Linha rotulo="Data">{quandoLegivel(caso.data)}</Linha>
              {origemDaCompra && <Linha rotulo="Origem">{origemDaCompra}</Linha>}
              {tentativas && <Linha rotulo="Tentativas">{tentativas}</Linha>}
              <Linha rotulo="Já comprou">{caso.jaComprou.length ? `${caso.jaComprou.join(', ')} (${formatCurrency(caso.totalPago)})` : 'Nada ainda'}</Linha>
            </dl>
          </Secao>

          <Secao titulo="Contato">
            <dl className="lm-grupo">
              <Linha rotulo="WhatsApp" copiar={caso.telefone || undefined} sensivel>
                {caso.telefone ? telefoneLegivel(caso.telefone) : 'Não informado'}
              </Linha>
              <Linha rotulo="E-mail" copiar={caso.email || undefined} sensivel>
                {caso.email ? <EmailQuebravel email={caso.email} /> : 'Não informado'}
              </Linha>
              {local && <Linha rotulo="Local">{local}</Linha>}
            </dl>
          </Secao>
        </div>

        <div className="lm-coluna">
          <Secao titulo="Linha do tempo na Hotmart">
            <LinhaDoTempo
              itens={caso.linhaDoTempo.map((item) => ({
                quando: item.data,
                titulo: item.titulo,
                detalhe: [item.produto, item.valor != null ? formatCurrency(item.valor) : '', item.pagamento].filter(Boolean).join(' · '),
                tom: item.categoria,
              }))}
            />
          </Secao>

          {caso.outrosAbertos.length > 0 && (
            <Secao titulo="Outras pendências">
              <LinhaDoTempo itens={caso.outrosAbertos.map((outro) => ({ quando: outro.data, titulo: outro.rotulo, detalhe: outro.produto, tom: outro.motivo }))} />
            </Secao>
          )}

          {caso.lead && (
            <Secao titulo="Cadastro no site">
              <dl className="lm-grupo">
                {caso.lead.projeto && (
                  <Linha rotulo="Projeto">
                    {caso.lead.projeto}
                    {caso.lead.cadastros > 1 && ` e mais ${caso.lead.cadastros - 1}`}
                  </Linha>
                )}
                <Linha rotulo="Data">{quandoLegivel(caso.lead.data)}</Linha>
                {origemDoLead.map(([rotulo, valor]) => (
                  <Linha key={rotulo} rotulo={rotulo}>
                    {valor}
                  </Linha>
                ))}
              </dl>
            </Secao>
          )}
        </div>
      </div>

      {respostas.length > 0 && (
        <Secao titulo="Respostas do formulário">
          <Respostas respostas={respostas} />
        </Secao>
      )}

      <Secao titulo="Acompanhamento">
        <AnotacaoCampos anotacao={anotacao} placeholder="Ex.: vai pagar sexta, pediu parcelamento, motivo do reembolso" />
      </Secao>
    </Janela>
  )
}

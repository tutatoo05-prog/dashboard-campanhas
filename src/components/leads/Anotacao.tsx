import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Segmentado } from '@/components/ui/Segmentado.tsx'
import { dataRelativa } from '@/lib/leadsAnalytics.ts'
import { saveLeadNota } from '@/services/leadService.ts'
import type { LeadNota, SituacaoContato } from '@/types'

const SITUACOES_CONTATO: { id: SituacaoContato; label: string }[] = [
  { id: 'novo', label: 'Não chamado' },
  { id: 'chamado', label: 'Chamado' },
  { id: 'respondeu', label: 'Respondeu' },
  { id: 'sem_interesse', label: 'Sem interesse' },
]

/** Anotação interna da equipe sobre uma pessoa: rascunho, o que mudou e o salvar. */
export function useAnotacao(chave: string, nota: LeadNota | undefined) {
  const queryClient = useQueryClient()
  const [texto, setTexto] = useState(nota?.nota ?? '')
  const [situacao, setSituacao] = useState<SituacaoContato>(nota?.situacao ?? 'novo')
  const [tags, setTags] = useState<string[]>(nota?.tags ?? [])

  const salvar = useMutation({
    mutationFn: (nova: SituacaoContato) => saveLeadNota({ chave, nota: texto, situacao: nova, tags }),
    onSuccess: (salva) => {
      setSituacao(salva.situacao)
      queryClient.setQueryData<LeadNota[]>(['lead-notas'], (atual = []) => [...atual.filter((n) => n.chave !== salva.chave), salva])
    },
  })
  const alterado = texto !== (nota?.nota ?? '') || situacao !== (nota?.situacao ?? 'novo') || tags.join('|') !== (nota?.tags ?? []).join('|')

  return { chave, nota, texto, setTexto, situacao, setSituacao, tags, setTags, salvar, alterado }
}

type Anotacao = ReturnType<typeof useAnotacao>

export function AnotacaoCampos({ anotacao, placeholder }: { anotacao: Anotacao; placeholder: string }) {
  const { texto, setTexto, situacao, setSituacao, tags, setTags } = anotacao
  const [novaTag, setNovaTag] = useState('')

  function adicionarTag() {
    const t = novaTag.trim().toLowerCase()
    if (t && !tags.includes(t) && tags.length < 12) setTags([...tags, t])
    setNovaTag('')
  }

  return (
    <>
      <Segmentado opcoes={SITUACOES_CONTATO} valor={situacao} onChange={setSituacao} rotulo="Situação do contato" className="lm-seg" />
      <div className="lm-grupo lm-nota">
        <textarea value={texto} maxLength={2000} rows={2} aria-label="Anotação" placeholder={placeholder} onChange={(e) => setTexto(e.target.value)} />
        <div className="lm-tags">
          {tags.map((t) => (
            <button key={t} type="button" className="lm-tag" aria-label={`Remover etiqueta ${t}`} onClick={() => setTags(tags.filter((x) => x !== t))}>
              {t} <i className="fa-solid fa-xmark" aria-hidden />
            </button>
          ))}
          <input
            value={novaTag}
            aria-label="Nova etiqueta"
            placeholder="Adicionar etiqueta"
            maxLength={30}
            onChange={(e) => setNovaTag(e.target.value)}
            onBlur={adicionarTag}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                adicionarTag()
              }
            }}
          />
        </div>
      </div>
    </>
  )
}

/** Rodapé da janela: quem atualizou por último (ou o erro) e o botão de salvar. */
export function AnotacaoRodape({ anotacao }: { anotacao: Anotacao }) {
  const { chave, nota, situacao, salvar, alterado } = anotacao
  const erro = !chave ? 'Sem e-mail nem telefone: não dá para guardar anotação.' : salvar.isError ? (salvar.error as Error).message : ''
  return (
    <>
      {erro ? (
        <p className="lm-erro" role="alert">
          {erro}
        </p>
      ) : (
        <p>{nota?.atualizadoEm && `Atualizado ${dataRelativa(new Date(nota.atualizadoEm).getTime())}${nota.atualizadoPor ? ` por ${nota.atualizadoPor}` : ''}`}</p>
      )}
      <button type="button" className="lm-salvar" disabled={!chave || !alterado || salvar.isPending} onClick={() => salvar.mutate(situacao)}>
        {salvar.isPending ? 'Salvando...' : salvar.isSuccess && !alterado ? 'Salvo' : 'Salvar anotação'}
      </button>
    </>
  )
}

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { corrigirEmail, type CorrecaoEmail } from '@/services/acessosService.ts'

interface CorrigirEmailDialogProps {
  /** E-mail que está hoje no cadastro (o errado). */
  emailAtual: string
  nome: string
  onClose: () => void
}

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const PLATAFORMA: Record<CorrecaoEmail['plataforma'], { ok: boolean; texto: string }> = {
  trocado: { ok: true, texto: 'Login trocado na plataforma' },
  ja_estava: { ok: true, texto: 'A plataforma já estava com o e-mail certo' },
  sem_cadastro: { ok: false, texto: 'Ainda sem cadastro na plataforma (nada a trocar lá)' },
  manual: { ok: false, texto: 'API da plataforma desligada: troque o e-mail lá na mão' },
}

/** Aluno que comprou com o e-mail errado: troca o login na plataforma, o e-mail no dash e manda o acesso para o certo. */
export function CorrigirEmailDialog({ emailAtual, nome, onClose }: CorrigirEmailDialogProps) {
  const queryClient = useQueryClient()
  const inputRef = useRef<HTMLInputElement>(null)
  const [para, setPara] = useState('')
  const [revisando, setRevisando] = useState(false)
  const corrigir = useMutation({
    mutationFn: () => corrigirEmail(emailAtual, para.trim().toLowerCase()),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['registros'] })
      void queryClient.invalidateQueries({ queryKey: ['purchases'] })
      void queryClient.invalidateQueries({ queryKey: ['acessos'] })
    },
  })

  const novo = para.trim().toLowerCase()
  const invalido = novo !== '' && !EMAIL_VALIDO.test(novo)
  const igual = novo !== '' && novo === emailAtual.trim().toLowerCase()
  const podeSeguir = novo !== '' && !invalido && !igual

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !corrigir.isPending) {
        event.stopImmediatePropagation()
        onClose()
      }
    }
    // captura: chega antes do Esc da janela do registro, que fecharia as duas
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose, corrigir.isPending])

  const fecharSePuder = () => {
    if (!corrigir.isPending) onClose()
  }

  // portal próprio: dentro da janela do registro, o position: fixed ficaria preso a ela
  return createPortal(
    <div
      className="dialog-backdrop"
      style={{ zIndex: 80 }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) fecharSePuder()
      }}
    >
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="corrigir-email-title">
        {corrigir.isSuccess ? (
          <>
            <p className="section-label">Feito</p>
            <h3 className="dialog-title" id="corrigir-email-title">
              E-mail corrigido
            </h3>
            <ul className="dialog-changes">
              <li>
                <span>E-mail</span>
                <b>{corrigir.data.para}</b>
              </li>
              <li>
                <span>Plataforma</span>
                <b style={PLATAFORMA[corrigir.data.plataforma].ok ? undefined : { color: '#fca5a5' }}>{PLATAFORMA[corrigir.data.plataforma].texto}</b>
              </li>
              <li>
                <span>Dash</span>
                <b>
                  {Object.values(corrigir.data.atualizados).reduce((soma, n) => soma + n, 0)} registros atualizados
                </b>
              </li>
              <li>
                <span>Link de acesso</span>
                <b style={corrigir.data.envio.ok ? undefined : { color: '#fca5a5' }}>{corrigir.data.envio.ok ? 'Enviado ✅' : 'Não enviado'}</b>
              </li>
            </ul>
            {!corrigir.data.envio.ok && corrigir.data.envio.erro && (
              <p className="dialog-error mt-3" role="alert">
                {corrigir.data.envio.erro}
              </p>
            )}
            <p className="dialog-meta">As próximas cobranças da Hotmart deste aluno também vão para o e-mail novo.</p>
            <div className="dialog-actions">
              <button type="button" className="btn-gold" onClick={onClose}>
                Fechar
              </button>
            </div>
          </>
        ) : revisando ? (
          <>
            <p className="section-label">Confira antes de trocar</p>
            <h3 className="dialog-title" id="corrigir-email-title">
              Trocar o e-mail?
            </h3>
            <ul className="dialog-changes">
              <li>
                <span>De</span>
                <b style={{ textDecoration: 'line-through', opacity: 0.7 }}>{emailAtual}</b>
              </li>
              <li>
                <span>Para</span>
                <b>{novo}</b>
              </li>
            </ul>
            <p className="dialog-text mt-3">O que vai acontecer:</p>
            <ul className="dialog-text" style={{ margin: '0.3rem 0 0', paddingLeft: '1.1rem', listStyle: 'disc', fontWeight: 500 }}>
              <li>o login na plataforma passa a ser o e-mail novo;</li>
              <li>o dash troca o e-mail no acesso, nas compras e nos eventos;</li>
              <li>sai um link para criar a senha no e-mail novo.</li>
            </ul>
            {corrigir.isError && (
              <p className="dialog-error mt-3" role="alert">
                {(corrigir.error as Error).message}
              </p>
            )}
            <div className="dialog-actions">
              <button type="button" className="chip-btn" onClick={() => setRevisando(false)} disabled={corrigir.isPending}>
                Voltar
              </button>
              <button type="button" className="btn-gold" onClick={() => corrigir.mutate()} disabled={corrigir.isPending}>
                {corrigir.isPending ? 'Trocando e enviando…' : 'Trocar e enviar acesso'}
              </button>
            </div>
          </>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (podeSeguir) setRevisando(true)
            }}
          >
            <p className="section-label">Comprou com o e-mail errado</p>
            <h3 className="dialog-title" id="corrigir-email-title">
              Corrigir e-mail
            </h3>
            <p className="dialog-text">{nome ? `${nome} está` : 'Está'} cadastrado como:</p>
            <p className="dialog-meta" style={{ marginTop: '0.3rem', fontSize: '0.9rem' }}>
              {emailAtual}
            </p>
            <label className="ac-field" style={{ marginTop: '1rem' }}>
              <span>E-mail certo</span>
              <input
                ref={inputRef}
                type="email"
                className="filter-select"
                style={{ width: '100%' }}
                placeholder="nome@exemplo.com"
                value={para}
                onChange={(event) => setPara(event.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            </label>
            {invalido && <p className="dialog-meta" style={{ color: '#fca5a5' }}>Esse e-mail não parece válido.</p>}
            {igual && <p className="dialog-meta" style={{ color: '#fca5a5' }}>É o mesmo e-mail de agora.</p>}
            <div className="dialog-actions">
              <button type="button" className="chip-btn" onClick={onClose}>
                Cancelar
              </button>
              <button type="submit" className="btn-gold" disabled={!podeSeguir}>
                Continuar
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body,
  )
}

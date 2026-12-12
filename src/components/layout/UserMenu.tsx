import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AvatarPicker } from '@/components/layout/AvatarPicker.tsx'
import { updateProfile } from '@/services/profileService.ts'
import { getDisplayName } from '@/lib/userDisplay.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { useMascotStore } from '@/store/mascotStore.ts'
import { usePrivacyStore } from '@/store/privacyStore.ts'
import { useThemeStore, type ThemeMode } from '@/store/themeStore.ts'
import { useTourStore } from '@/store/tourStore.ts'

const MODOS: { id: ThemeMode; rotulo: string }[] = [
  { id: 'light', rotulo: 'Claro' },
  { id: 'dark', rotulo: 'Escuro' },
  { id: 'auto', rotulo: 'Auto' },
]

/** Menu pequeno (dropdown) do botão "mais" do usuário: só a conta e as preferências. As páginas ficam na sidebar. */
export function UserMenu({ onClose }: { onClose: () => void }) {
  const user = useAuthStore((state) => state.user)
  const setUser = useAuthStore((state) => state.setUser)
  const mode = useThemeStore((state) => state.mode)
  const privado = usePrivacyStore((state) => state.ligado)
  const alternarPrivacidade = usePrivacyStore((state) => state.alternar)
  const setMode = useThemeStore((state) => state.setMode)
  const mascotEnabled = useMascotStore((state) => state.enabled)
  const setMascotEnabled = useMascotStore((state) => state.setEnabled)
  const startTour = useTourStore((state) => state.start)
  const navigate = useNavigate()

  const [editando, setEditando] = useState(false)
  const [nome, setNome] = useState(getDisplayName(user))
  const [avatar, setAvatar] = useState(user?.avatar ?? '')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  const mudou = nome.trim() !== getDisplayName(user) || avatar !== (user?.avatar ?? '')

  async function salvar() {
    setSalvando(true)
    setErro('')
    try {
      const novo = await updateProfile({ nome: nome.trim(), avatar })
      setUser({ ...(user ?? {}), ...novo })
      onClose()
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setSalvando(false)
    }
  }

  function ir(destino: string) {
    onClose()
    navigate(destino)
  }

  function tour() {
    onClose()
    if (!mascotEnabled) setMascotEnabled(true)
    window.setTimeout(startTour, mascotEnabled ? 0 : 400)
  }

  if (editando) {
    return (
      <div className="dd" role="dialog" aria-label="Editar perfil">
        <button type="button" className="dd-back" onClick={() => setEditando(false)}>
          <i className="fa-solid fa-arrow-left" /> Editar perfil
        </button>
        <input className="ac-in dd-in" value={nome} maxLength={80} onChange={(evento) => setNome(evento.target.value)} aria-label="Nome" placeholder="Seu nome" />
        <AvatarPicker value={avatar} inicial={nome} onChange={setAvatar} />
        {erro && <p className="dd-err">{erro}</p>}
        <div className="dd-actions">
          <button type="button" className="ac-btn" onClick={() => ir('/perfil')}>
            Senha e mais
          </button>
          <button type="button" className="ac-btn ac-prim" disabled={salvando || !mudou || nome.trim().length < 2} onClick={() => void salvar()}>
            {salvando ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="dd" role="menu">
      <button type="button" role="menuitem" className="dd-row" onClick={() => setEditando(true)}>
        <i className="fa-solid fa-user-pen" />
        Editar perfil
      </button>
      <p className="dd-sec">Preferências</p>
      <div className="dd-row dd-pref">
        <i className="fa-solid fa-circle-half-stroke" />
        Tema
        <span className="tn-seg">
          {MODOS.map((item) => (
            <button key={item.id} type="button" className={mode === item.id ? 'tn-sel' : ''} onClick={() => setMode(item.id)}>
              {item.rotulo}
            </button>
          ))}
        </span>
      </div>
      <div className="dd-row dd-pref">
        <i className={privado ? 'fa-solid fa-eye-slash' : 'fa-regular fa-eye'} />
        Privacidade
        <button type="button" role="switch" aria-checked={privado} aria-label="Modo privacidade (borra nomes, e-mails, telefones e valores)" className="ac-sw dd-sw" onClick={alternarPrivacidade} />
      </div>
      <div className="dd-row dd-pref">
        <i className="fa-solid fa-paw" />
        Mascote
        <button type="button" role="switch" aria-checked={mascotEnabled} aria-label="Mascote TaTuzinho" className="ac-sw dd-sw" onClick={() => setMascotEnabled(!mascotEnabled)} />
      </div>
      <button type="button" role="menuitem" className="dd-row" onClick={tour}>
        <i className="fa-solid fa-wand-magic-sparkles" />
        Tour do TaTuzinho
      </button>
    </div>
  )
}

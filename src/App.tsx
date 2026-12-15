import { lazy, Suspense, useEffect, useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { fetchSession } from '@/services/authService.ts'
import { useAuthStore } from '@/store/authStore.ts'
import LoginPage from '@/pages/LoginPage.tsx'
import ForgotPasswordPage from '@/pages/ForgotPasswordPage.tsx'
import ResetPasswordPage from '@/pages/ResetPasswordPage.tsx'
import AppShell from '@/components/layout/AppShell.tsx'
import { isAdmin } from '@/lib/roles.ts'
import { CONTATOS, CONTEUDOS, GESTAO } from '@/lib/abas.ts'
import { ConfirmHost } from '@/components/ui/ConfirmDialog.tsx'
import { Tatu } from '@/components/mascot/Tatu.tsx'

// Cada tela é baixada só quando é aberta (Login e recuperação de senha ficam no pacote inicial).
const NovoLinkPage = lazy(() => import('@/pages/NovoLinkPage.tsx'))
const CriarSenhaPage = lazy(() => import('@/pages/CriarSenhaPage.tsx'))
const DashboardPage = lazy(() => import('@/pages/DashboardPage.tsx'))
const ActionsPage = lazy(() => import('@/pages/ActionsPage.tsx'))
const ComparePage = lazy(() => import('@/pages/ComparePage.tsx'))
const PurchasesPage = lazy(() => import('@/pages/PurchasesPage.tsx'))
const AcessosPage = lazy(() => import('@/pages/AcessosPage.tsx'))
const LeadsPage = lazy(() => import('@/pages/LeadsPage.tsx'))
const RecuperacaoPage = lazy(() => import('@/pages/RecuperacaoPage.tsx'))
const RegistrosPage = lazy(() => import('@/pages/RegistrosPage.tsx'))
const AbasLayout = lazy(() => import('@/pages/AbasLayout.tsx'))
const LivePage = lazy(() => import('@/pages/LivePage.tsx'))
const VideosPage = lazy(() => import('@/pages/VideosPage.tsx'))
const FinancasPage = lazy(() => import('@/pages/FinancasPage.tsx'))
const AccountPage = lazy(() => import('@/pages/AccountPage.tsx'))
const SettingsPage = lazy(() => import('@/pages/SettingsPage.tsx'))
const MonitorPage = lazy(() => import('@/pages/MonitorPage.tsx'))
const LojaPage = lazy(() => import('@/pages/LojaPage.tsx'))
const ClubePage = lazy(() => import('@/pages/ClubePage.tsx'))
const DiscordPage = lazy(() => import('@/pages/DiscordPage.tsx'))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
      // Trocar de tela não refaz a leitura de quem acabou de carregar (o servidor também guarda por alguns minutos).
      staleTime: 60_000,
    },
  },
})

function AppLoading() {
  return (
    <div className="app-loading">
      <div>
        <Tatu size={56} mood="spin" className="tatu-loading mx-auto" />
        <p className="app-loading-text">Carregando...</p>
      </div>
    </div>
  )
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const status = useAuthStore((state) => state.status)

  if (status === 'loading') return <AppLoading />
  if (status === 'unauthenticated') return <Navigate to="/login" replace />

  return <>{children}</>
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((state) => state.user)

  if (!isAdmin(user)) return <Navigate to="/" replace />

  return <>{children}</>
}

function RedirectIfAuthed({ children }: { children: React.ReactNode }) {
  const status = useAuthStore((state) => state.status)

  if (status === 'loading') return <AppLoading />
  if (status === 'authenticated') return <Navigate to="/" replace />

  return <>{children}</>
}

function AppRoutes() {
  const status = useAuthStore((state) => state.status)
  const setUser = useAuthStore((state) => state.setUser)
  const setStatus = useAuthStore((state) => state.setStatus)

  const [rodada, setRodada] = useState(0)

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined

    // Só vai para o login quando o servidor RESPONDE "não está logado". Servidor lento, fora do ar ou com erro
    // não é logout: tenta de novo algumas vezes e, se continuar, mostra o aviso com o botão "Tentar de novo".
    const tentar = (numero: number) => {
      fetchSession()
        .then((session) => {
          if (cancelled) return
          if (session.authenticated && session.user) {
            setUser(session.user)
          } else {
            setStatus('unauthenticated')
          }
        })
        .catch(() => {
          if (cancelled) return
          if (numero >= 4) {
            setStatus('offline')
            return
          }
          timer = setTimeout(() => tentar(numero + 1), 1500 * numero)
        })
    }
    tentar(1)

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rodada])

  if (status === 'loading') return <AppLoading />
  if (status === 'offline') {
    return (
      <div className="app-loading">
        <div>
          <Tatu size={56} mood="spin" className="mx-auto" />
          <p className="app-loading-text">O servidor demorou para responder. Você continua logado.</p>
          <button
            type="button"
            className="btn-gold mt-4"
            onClick={() => {
              setStatus('loading')
              setRodada((valor) => valor + 1)
            }}
          >
            Tentar de novo
          </button>
        </div>
      </div>
    )
  }

  return (
    <Suspense fallback={<AppLoading />}>
    <Routes>
      <Route
        path="/login"
        element={
          <RedirectIfAuthed>
            <LoginPage />
          </RedirectIfAuthed>
        }
      />
      <Route
        path="/forgot-password"
        element={
          <RedirectIfAuthed>
            <ForgotPasswordPage />
          </RedirectIfAuthed>
        }
      />
      {/* Pública: botão "Receber outro link" do e-mail de boas-vindas do aluno (não exige login e não redireciona quem está logado) */}
      <Route path="/novo-link" element={<NovoLinkPage />} />
      <Route path="/criar-senha" element={<CriarSenhaPage />} />
      {/* Pública: membros do clube entram no Discord e ganham o cargo (não exige login) */}
      <Route path="/discord" element={<DiscordPage />} />
      <Route
        path="/reset-password"
        element={
          <RedirectIfAuthed>
            <ResetPasswordPage />
          </RedirectIfAuthed>
        }
      />
      <Route
        path="/"
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="acoes" element={<ActionsPage />} />
        <Route path="compare" element={<ComparePage />} />
        <Route path="purchases" element={<PurchasesPage />} />
        <Route
          path="acessos"
          element={
            <RequireAdmin>
              <AcessosPage />
            </RequireAdmin>
          }
        />
        <Route element={<AbasLayout grupo={CONTATOS} />}>
          <Route path="leads" element={<LeadsPage />} />
          <Route path="recuperacao" element={<RecuperacaoPage />} />
          <Route path="registros" element={<RegistrosPage />} />
        </Route>
        <Route element={<AbasLayout grupo={CONTEUDOS} />}>
          <Route
            path="videos"
            element={
              <RequireAdmin>
                <VideosPage />
              </RequireAdmin>
            }
          />
          <Route path="live" element={<LivePage />} />
          <Route
            path="clube"
            element={
              <RequireAdmin>
                <ClubePage />
              </RequireAdmin>
            }
          />
        </Route>
        <Route element={<AbasLayout grupo={GESTAO} />}>
          <Route
            path="financas"
            element={
              <RequireAdmin>
                <FinancasPage />
              </RequireAdmin>
            }
          />
          <Route
            path="monitoramento"
            element={
              <RequireAdmin>
                <MonitorPage />
              </RequireAdmin>
            }
          />
        </Route>
        <Route
          path="loja/:view?"
          element={
            <RequireAdmin>
              <LojaPage />
            </RequireAdmin>
          }
        />
        <Route path="perfil" element={<AccountPage />} />
        <Route
          path="config/:secao?"
          element={
            <RequireAdmin>
              <SettingsPage />
            </RequireAdmin>
          }
        />
        <Route path="usuarios" element={<Navigate to="/config/usuarios" replace />} />
        <Route path="seguranca" element={<Navigate to="/config/seguranca" replace />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppRoutes />
        <ConfirmHost />
      </BrowserRouter>
    </QueryClientProvider>
  )
}

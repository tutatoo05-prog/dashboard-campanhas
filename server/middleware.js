import { handleAuthRequest } from './authHandler.js'
import { handleDevLogin } from './devLogin.js'
import { handleTelegramWebhook } from './aprovacaoTelegram.js'
import { handleMetaRequest } from './metaHandler.js'
import { handleReportRequest } from './reportHandler.js'
import { handleDigestRequest } from './digestHandler.js'
import { handleHotmartWebhookRequest } from './hotmartWebhookHandler.js'
import { handlePurchasesRequest } from './purchasesHandler.js'
import { handleLeadsRequest } from './leadsHandler.js'
import { handleGoalsRequest } from './goalsHandler.js'
import { handleRegistrosRequest } from './registrosHandler.js'
import { handleHotmartEventsRequest } from './hotmartEvents.js'
import { handleLiveRequest } from './liveHandler.js'
import { handleVideosRequest } from './videosHandler.js'
import { handlePaginaConfigRequest, handlePlayerConfigRequest } from './playerConfig.js'
import { handleVideoTrackRequest } from './videosRetencao.js'
import { handleResgateRequest } from './clube/resgate.js'
import { handleClubeRequest } from './clube/handler.js'
import { handleCapturaRequest } from './capturaHandler.js'
import { handleMonitorRequest } from './monitor/handler.js'
import { handleUsersRequest } from './usersHandler.js'
import { handleActionsRequest } from './actionsHandler.js'
import { handleMetaWriteRequest } from './metaWrite.js'
import { handleAcessosRequest } from './acesso/handler.js'
import { handleCriarSenhaRequest, handleNovoLinkRequest } from './acesso/novoLink.js'
import { handleWhatsappRespostaRequest } from './acesso/verificacaoAcesso.js'
import { handleSegurancaRequest } from './segurancaHandler.js'
import { handleFichasRequest } from './fichas.js'
import { handleSaudeRequest } from './saude.js'
import { handleDeployRequest } from './deploy.js'
import { handleFinancasRequest } from './financas/handler.js'
import { handleLojaRequest } from './loja/handler.js'
import { requireAuth } from './authHandler.js'
import { canAccessApi, canWriteAsUser, isAdmin } from './roles.js'
import { handleRecuperacaoRequest } from './recuperacao.js'
import { applySecurityHeaders } from './security.js'

export function createApiMiddleware(env, opcoes = {}) {
  const tratar = criarTratador(env, opcoes)
  // Erro não tratado numa rota (ex.: banco fora do ar) vira 500 em vez de derrubar o servidor do Vite.
  return async (req, res, next) => {
    try {
      await tratar(req, res, next)
    } catch (erro) {
      console.error(`[api] ${req.method} ${req.url?.split('?')[0]}: ${erro?.message ?? erro}`)
      if (!res.headersSent) {
        res.statusCode = 500
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: 'Erro interno.', code: 'INTERNAL' }))
      } else if (!res.writableEnded) {
        res.end()
      }
    }
  }
}

function criarTratador(env, { isProduction = false, devLogin = false } = {}) {
  return async (req, res, next) => {
    if (!req.url?.startsWith('/api/')) {
      // Página/assets: o Vite (dev) ou o server estático (produção) cuidam
      // dos headers de segurança — aqui aplicá-los quebraria o preamble
      // inline do React Fast Refresh no dev server.
      next()
      return
    }

    applySecurityHeaders(res, { isProduction })

    if (req.url.startsWith('/api/saude')) {
      await handleSaudeRequest(req, res, env)
      return
    }

    // Configuração do player da VSL: pública de propósito (o player roda nas páginas de venda, sem login) e só
    // devolve opções de exibição. Fica antes da autenticação.
    if (req.url.startsWith('/api/player-config')) {
      await handlePlayerConfigRequest(req, res, env)
      return
    }

    // Segundos assistidos da VSL (retenção por segundo): público de propósito (o player roda nas páginas de venda,
    // sem login). Só grava contagem anônima por sessão; ver server/videosRetencao.js.
    if (req.url.startsWith('/api/video-track')) {
      await handleVideoTrackRequest(req, res, env)
      return
    }

    // Resgate do Discord do clube (membros YouTube e Essentials): público de propósito, a pessoa ainda não tem login. Protegido por
    // links assinados de validade curta, "state" nos logins do Google/Discord e limite de pedidos (ver server/clube/resgate.js).
    if (req.url.startsWith('/api/clube/resgate')) {
      await handleResgateRequest(req, res, env)
      return
    }

    // Botão "Receber outro link" do e-mail de boas-vindas: público (o aluno ainda não tem senha). Protegido por código
    // assinado e limite de pedidos, e o link novo só sai por e-mail (ver server/acesso/novoLink.js).
    if (req.url.startsWith('/api/novo-link')) {
      await handleNovoLinkRequest(req, res, env)
      return
    }
    // Botão "Criar minha senha" do mesmo e-mail: decide por horário se manda para a criação da senha ou avisa que venceu.
    if (req.url.startsWith('/api/criar-senha')) {
      handleCriarSenhaRequest(req, res, env)
      return
    }

    // Resposta do aluno no WhatsApp (webhook da Evolution): autenticada por segredo na URL/cabeçalho, não por sessão.
    if (req.url.startsWith('/api/whatsapp-resposta')) {
      await handleWhatsappRespostaRequest(req, res, env)
      return
    }

    // Tempo da trava inicial das páginas de venda (Essentials/Membros/Live): público pelo mesmo motivo do player.
    if (req.url.startsWith('/api/pagina-config')) {
      await handlePaginaConfigRequest(req, res, env)
      return
    }

    // Cadastro dos formulários do site: público de propósito (as páginas de captura não têm login).
    if (req.url.startsWith('/api/captura')) {
      await handleCapturaRequest(req, res, env)
      return
    }

    // Cliques nos botões Aprovar/Recusar do bot: autenticado pelo segredo do webhook, não por sessão.
    if (req.url.startsWith('/api/telegram')) {
      await handleTelegramWebhook(req, res, env)
      return
    }

    // Chamado pelo Plesk depois de puxar o código (protegido por DEPLOY_TOKEN, ver server/deploy.js).
    if (req.url.startsWith('/api/deploy')) {
      await handleDeployRequest(req, res, env)
      return
    }

    if (devLogin && req.url.split('?')[0] === '/api/auth/dev-login') {
      await handleDevLogin(req, res, env)
      return
    }

    if (req.url.startsWith('/api/auth')) {
      await handleAuthRequest(req, res, env)
      return
    }

    if (req.url.startsWith('/api/digest')) {
      await handleDigestRequest(req, res, env)
      return
    }

    if (req.url.startsWith('/api/hotmart')) {
      await handleHotmartWebhookRequest(req, res, env)
      return
    }

    if (
      req.url.startsWith('/api/meta') ||
      req.url.startsWith('/api/report') ||
      req.url.startsWith('/api/purchases') ||
      req.url.startsWith('/api/leads') ||
      req.url.startsWith('/api/goals') ||
      req.url.startsWith('/api/registros') ||
      req.url.startsWith('/api/eventos-hotmart') ||
      req.url.startsWith('/api/recuperacao') ||
      req.url.startsWith('/api/acessos') ||
      req.url.startsWith('/api/seguranca') ||
      req.url.startsWith('/api/fichas') ||
      req.url.startsWith('/api/live') ||
      req.url.startsWith('/api/monitor') ||
      req.url.startsWith('/api/videos') ||
      req.url.startsWith('/api/financas') ||
      req.url.startsWith('/api/loja') ||
      req.url.startsWith('/api/clube') ||
      req.url.startsWith('/api/actions') ||
      req.url.startsWith('/api/users')
    ) {
      const user = await requireAuth(req, res, env)
      if (!user) return

      // Cargos: "usuario" só acessa Leads (ver canAccessApi); admin acessa tudo.
      // Gerar relatório (POST) não altera dados, então não conta como escrita.
      if (!canAccessApi(user, req.method, req.url)) {
        res.statusCode = 403
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: 'Seu cargo não tem acesso a este recurso.', code: 'FORBIDDEN' }))
        return
      }

      const isWrite = req.method !== 'GET' && req.method !== 'HEAD'
      if (
        (req.url.startsWith('/api/users') ||
          req.url.startsWith('/api/seguranca') ||
          (isWrite && !req.url.startsWith('/api/report') && !canWriteAsUser(req.method, req.url))) &&
        !isAdmin(user)
      ) {
        res.statusCode = 403
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: 'Apenas administradores podem fazer isso.', code: 'FORBIDDEN' }))
        return
      }

      if (req.url.startsWith('/api/meta/campaigns/')) {
        await handleMetaWriteRequest(req, res, env, user)
        return
      }

      if (req.url.startsWith('/api/monitor')) {
        if (!isAdmin(user)) {
          res.statusCode = 403
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: 'Apenas administradores podem fazer isso.', code: 'FORBIDDEN' }))
          return
        }
        await handleMonitorRequest(req, res, env)
        return
      }

      if (req.url.startsWith('/api/clube')) {
        if (!isAdmin(user)) {
          res.statusCode = 403
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: 'Apenas administradores podem fazer isso.', code: 'FORBIDDEN' }))
          return
        }
        await handleClubeRequest(req, res, env)
        return
      }

      if (req.url.startsWith('/api/actions')) {
        await handleActionsRequest(req, res, env, user)
        return
      }

      if (req.url.startsWith('/api/users')) {
        await handleUsersRequest(req, res, env, user)
        return
      }

      if (req.url.startsWith('/api/report')) {
        await handleReportRequest(req, res, env)
        return
      }

      if (req.url.startsWith('/api/purchases')) {
        await handlePurchasesRequest(req, res, env)
        return
      }

      if (req.url.startsWith('/api/leads')) {
        await handleLeadsRequest(req, res, env, user)
        return
      }

      if (req.url.startsWith('/api/goals')) {
        await handleGoalsRequest(req, res, env)
        return
      }

      if (req.url.startsWith('/api/registros')) {
        await handleRegistrosRequest(req, res, env)
        return
      }

      if (req.url.startsWith('/api/eventos-hotmart')) {
        await handleHotmartEventsRequest(req, res, env)
        return
      }

      if (req.url.startsWith('/api/recuperacao')) {
        await handleRecuperacaoRequest(req, res, env)
        return
      }

      if (req.url.startsWith('/api/fichas')) {
        await handleFichasRequest(req, res, env, user)
        return
      }

      if (req.url.startsWith('/api/seguranca')) {
        await handleSegurancaRequest(req, res, env, user)
        return
      }

      if (req.url.startsWith('/api/acessos')) {
        await handleAcessosRequest(req, res, env, user)
        return
      }

      if (req.url.startsWith('/api/live')) {
        await handleLiveRequest(req, res, env, user)
        return
      }

      if (req.url.startsWith('/api/videos')) {
        await handleVideosRequest(req, res, env, user)
        return
      }

      if (req.url.startsWith('/api/financas')) {
        await handleFinancasRequest(req, res, env)
        return
      }

      if (req.url.startsWith('/api/loja')) {
        // Só administrador (canAccessApi já barra o cargo "usuario"; aqui é a segunda trava).
        if (!isAdmin(user)) {
          res.statusCode = 403
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: 'Apenas administradores podem fazer isso.', code: 'FORBIDDEN' }))
          return
        }
        await handleLojaRequest(req, res, env, user)
        return
      }

      await handleMetaRequest(req, res, env)
      return
    }

    next()
  }
}

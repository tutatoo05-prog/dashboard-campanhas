/**
 * Aluno que comprou com o e-mail errado: troca o login na plataforma (API V2) e o e-mail em tudo do dash,
 * e guarda a troca em emails_corrigidos para as próximas cobranças da Hotmart (que continuam vindo com o
 * e-mail errado) já caírem no e-mail certo, sem criar um segundo aluno na plataforma.
 */
import { query } from '../db.js'
import * as integracoesPadrao from './integracoes.js'

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const normalizarEmail = (valor) => String(valor ?? '').trim().toLowerCase()

let tabelaPronta = false
async function garantirTabela(consultar) {
  if (tabelaPronta) return
  await consultar(`create table if not exists emails_corrigidos (
    de text primary key,
    para text not null,
    por text,
    em timestamptz not null default now()
  )`)
  // resultado do envio do link para o e-mail certo (a Brevo não deixa rastro no dash)
  await consultar('alter table emails_corrigidos add column if not exists envio_ok boolean')
  await consultar('alter table emails_corrigidos add column if not exists envio_erro text')
  await consultar('alter table emails_corrigidos add column if not exists envio_em timestamptz')
  tabelaPronta = true
}

/** E-mail certo para um e-mail que foi corrigido, ou null. */
export async function emailCorrigido(email, consultar) {
  const de = normalizarEmail(email)
  if (!de) return null
  await garantirTabela(consultar)
  const { rows } = await consultar('select para from emails_corrigidos where de = $1', [de])
  return rows[0]?.para ?? null
}

/** Guarda se o e-mail de acesso saiu para o e-mail certo depois da correção. */
export async function registrarEnvio(env, { de, ok, erro = null }, consultar = (texto, params) => query(env, texto, params)) {
  await garantirTabela(consultar)
  await consultar('update emails_corrigidos set envio_ok = $2, envio_erro = $3, envio_em = now() where de = $1', [normalizarEmail(de), ok, erro])
}

export class ErroCorrecao extends Error {
  constructor(status, mensagem) {
    super(mensagem)
    this.status = status
  }
}

/**
 * Faz a troca. Devolve { plataforma, atualizados } onde plataforma é:
 *   'trocado' (o login mudou agora) · 'ja_estava' (a plataforma já tinha o e-mail certo) ·
 *   'sem_cadastro' (nenhum dos dois e-mails existe lá) · 'manual' (sem API V2: trocar na mão).
 */
export async function corrigirEmail(env, { de: deBruto, para: paraBruto, por = null }, { consultar = (texto, params) => query(env, texto, params), integ = integracoesPadrao } = {}) {
  const de = normalizarEmail(deBruto)
  const para = normalizarEmail(paraBruto)
  if (!EMAIL_VALIDO.test(de)) throw new ErroCorrecao(400, 'E-mail atual inválido.')
  if (!EMAIL_VALIDO.test(para)) throw new ErroCorrecao(400, 'O e-mail novo não parece válido.')
  if (de === para) throw new ErroCorrecao(400, 'O e-mail novo é igual ao atual.')

  // 1) Plataforma primeiro: se ela recusar, o dash não muda nada.
  let plataforma = 'manual'
  if (integ.v2Configurado(env)) {
    const [alunoDe, alunoPara] = await Promise.all([integ.buscarAlunoPorEmail(env, { email: de }), integ.buscarAlunoPorEmail(env, { email: para })])
    if (alunoDe && alunoPara) {
      throw new ErroCorrecao(409, `Já existe outro aluno na plataforma com ${para}. Resolva lá (são dois cadastros) antes de corrigir aqui.`)
    }
    if (alunoDe) {
      await integ.trocarEmailAluno(env, { alunoId: alunoDe.id, email: para })
      plataforma = 'trocado'
    } else {
      plataforma = alunoPara ? 'ja_estava' : 'sem_cadastro'
    }
  }

  // 2) Dash.
  await garantirTabela(consultar)
  const atualizados = {}
  const contar = async (nome, texto) => {
    try {
      const r = await consultar(texto, [de, para])
      atualizados[nome] = r.rowCount ?? r.rows?.length ?? 0
    } catch (erro) {
      // tabela que ainda não existe neste banco (ex.: fila de e-mails nunca usada) não impede o resto
      if (!/does not exist/i.test(erro.message)) throw erro
      atualizados[nome] = 0
    }
  }
  // acessos tem unique (email, curso): se o e-mail certo já tem a linha do mesmo curso, mantém a dele
  await contar('acessos', `update acessos a set email = $2, atualizado_em = now()
    where lower(a.email) = $1 and not exists (select 1 from acessos b where lower(b.email) = $2 and b.curso = a.curso)`)
  await contar('compras', 'update purchases set email = $2 where lower(email) = $1')
  await contar('eventos', 'update hotmart_eventos set email = $2 where lower(email) = $1')
  await contar('leads', 'update leads set email = $2 where lower(email) = $1')
  await contar('emailsPendentes', `update emails_fila set email = $2 where lower(email) = $1 and estado = 'pendente'`)

  // quem já apontava para o e-mail errado passa a apontar para o certo; e o certo nunca aponta para si
  await consultar('update emails_corrigidos set para = $2 where para = $1', [de, para])
  await consultar('delete from emails_corrigidos where de = $1', [para])
  await consultar(
    `insert into emails_corrigidos (de, para, por) values ($1, $2, $3)
     on conflict (de) do update set para = excluded.para, por = excluded.por, em = now(), envio_ok = null, envio_erro = null, envio_em = null`,
    [de, para, por],
  )
  return { de, para, plataforma, atualizados }
}

/** Nome amigável de cada origem de lead (produto/formulário do site). */
const ORIGIN_LABELS: Record<string, string> = {
  anuncio: 'Anúncio (formulário)',
  work_cobertura: 'Work Cobertura',
  essentials: 'Essentials',
  essentials_live: 'Essentials Live',
  essentials_membros: 'Essentials Membros',
  cobertura_cicatrizacao_09_09: 'Workshop Cobertura',
  prompt: 'Prompt',
  workshop_gratuito: 'Workshop gratuito',
  workshop_gratuito_leao: 'Workshop Leão',
  workshop_irezumi_1: 'Workshop Irezumi',
  workshop_leao_2: 'Workshop Leão 2',
  lancamento_interessados: 'Lançamento (interessados)',
  mentoria_particular: 'Mentoria Particular',
}

export function originLabel(origem?: string): string {
  if (!origem) return 'Sem origem'
  return ORIGIN_LABELS[origem] ?? origem
}

/**
 * De onde veio uma venda, em palavras. O checkout grava um código da página (live, essentials_live,
 * essentials_hero-v1_a...); os nomes são os mesmos da tela Recuperar (PAGINAS em server/recuperacao.js).
 * Nome de campanha de verdade ("Live de dezembro") passa como está: só código, sem espaço nem maiúscula, é trocado.
 */
export function origemDaVenda(campanha?: string | null): string {
  const texto = String(campanha ?? '').trim()
  if (!texto) return 'Sem identificação'
  if (!/^[a-z0-9_-]+$/.test(texto)) return texto
  if (/^(essentials[_-])?live$/.test(texto)) return 'Essentials Live'
  if (/^(essentials[_-])?membros$/.test(texto)) return 'Essentials Membros'
  if (/^mentoria[_-]particular$/.test(texto)) return 'Mentoria Particular'
  // O resto do essentials_* são versões da mesma página (testes A/B).
  if (/^essentials([_-]|$)/.test(texto)) return 'Essentials (página principal)'
  return ORIGIN_LABELS[texto] ?? texto
}

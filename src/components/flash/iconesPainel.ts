/**
 * Ícones do painel (dez/2026), desenhados à mão no traço flash de tatuagem da Academy: contorno de tinta e cor chapada.
 * viewBox 100×100 e as mesmas classes de cor de iconData.ts: o laranja, r vermelho, t verde-água, y amarelo, w papel,
 * k tinta, n só traço, hl brilho.
 */
const branco = 'style="stroke:var(--white)"'
const alvoBranco = (espessura: number) => `style="stroke:var(--white);stroke-width:${espessura}"`

export const ICONES_PAINEL: Record<string, string> = {
  // Dinheiro
  saco: `<path class="o" d="M36 30 C14 44 6 66 14 82 C20 96 80 96 86 82 C94 66 86 44 64 30Z"/><path class="y" d="M34 8 L42 14 L50 7 L58 14 L66 8 L62 28 H38Z"/><rect class="r" x="31" y="26" width="38" height="9" rx="4.5"/><text x="50" y="78" text-anchor="middle" font-size="40">$</text><path class="hl" d="M22 70 C21 60 25 53 31 47"/>`,
  moedas: `<path class="o" d="M8 60 V78 C8 92 60 92 60 78 V60Z"/><path class="n" d="M8 70 C8 83 60 83 60 70"/><ellipse class="y" cx="34" cy="60" rx="26" ry="11"/><circle class="y" cx="66" cy="32" r="25"/><circle class="o" cx="66" cy="32" r="15"/><path class="n" d="M66 24 V40"/><path class="hl" d="M48 26 C50 19 55 14 62 12"/>`,
  etiqueta: `<path class="r" d="M8 12 H48 L92 56 C95 59 95 62 92 65 L65 92 C62 95 59 95 56 92 L8 48Z"/><circle class="w" cx="29" cy="32" r="8"/><path class="n" d="M27 30 C18 22 14 12 20 4"/><path class="n" d="M50 54 L62 66 M62 44 L72 54" ${branco}/>`,
  retorno: `<circle class="y" cx="38" cy="62" r="30"/><text x="38" y="76" text-anchor="middle" font-size="40">$</text><path class="t" d="M50 48 L70 28 L60 18 L94 8 L86 42 L76 34 L58 54Z"/>`,
  recibo: `<path class="w" d="M20 6 H80 V92 L70 84 L60 92 L50 84 L40 92 L30 84 L20 92Z"/><path class="n" d="M32 24 H68 M32 38 H58"/><rect class="t" x="32" y="52" width="36" height="16" rx="3"/>`,

  // Pessoas
  chama: `<path class="r" d="M50 4 C56 22 84 34 84 62 C84 82 69 95 50 95 C31 95 16 82 16 62 C16 48 24 40 28 28 C34 34 37 38 38 44 C46 34 50 20 50 4Z"/><path class="o" d="M52 36 C56 48 70 54 70 70 C70 82 61 90 50 90 C39 90 30 82 30 71 C30 63 35 58 38 52 C42 56 44 58 45 62 C50 56 52 46 52 36Z"/><path class="y" d="M51 62 C53 69 60 72 60 80 C60 86 56 90 50 90 C44 90 40 86 40 80 C40 73 48 70 51 62Z"/>`,
  formado: `<path class="t" d="M26 46 V68 C26 84 74 84 74 68 V46Z"/><path class="k" d="M50 16 L96 38 L50 60 L4 38Z"/><path class="n" d="M50 38 L84 48 V70" style="stroke:var(--o);stroke-width:5"/><path class="o" d="M79 70 H89 L92 88 H76Z"/><circle class="y" cx="50" cy="38" r="5"/>`,
  estrelas: `<path class="y" d="M40 10 L50 36 L78 38 L56 55 L64 82 L40 67 L16 82 L24 55 L2 38 L30 36Z"/><path class="o" d="M80 6 L84 18 L96 22 L84 26 L80 38 L76 26 L64 22 L76 18Z"/><path class="r" d="M84 64 L87 74 L97 77 L87 80 L84 90 L81 80 L71 77 L81 74Z"/>`,
  ficha: `<rect class="w" x="6" y="18" width="88" height="66" rx="8"/><path class="r" d="M6 32 V26 C6 21 9 18 14 18 H86 C91 18 94 21 94 26 V32Z"/><circle class="y" cx="31" cy="50" r="10"/><path class="t" d="M15 76 C15 64 22 60 31 60 C40 60 47 64 47 76Z"/><path class="n" d="M58 48 H82 M58 60 H82 M58 72 H72"/>`,
  conversa: `<path class="t" d="M50 8 C78 8 94 24 94 45 C94 66 77 81 50 81 C43 81 37 80 31 78 L11 92 L15 69 C9 62 6 54 6 45 C6 24 23 8 50 8Z"/><circle class="y" cx="50" cy="45" r="21"/><text x="50" y="56" text-anchor="middle" font-size="31">$</text>`,

  // Pagamentos parados
  pix: `<rect class="k" x="20" y="4" width="60" height="92" rx="11"/><rect class="w" x="28" y="15" width="44" height="66" rx="3"/><path class="t" d="M35 23 H47 V35 H35Z M53 23 H65 V35 H53Z M35 41 H47 V53 H35Z"/><path class="r" d="M53 41 H65 V53 H53Z"/><rect class="y" x="35" y="62" width="30" height="11" rx="5"/>`,
  cancelado: `<rect class="w" x="10" y="16" width="80" height="76" rx="8"/><path class="r" d="M10 40 V24 C10 19 13 16 18 16 H82 C87 16 90 19 90 24 V40Z"/><path class="n" d="M31 8 V24 M69 8 V24"/><path class="n" d="M37 54 L63 80 M63 54 L37 80" style="stroke:var(--r);stroke-width:9"/>`,
  devolver: `<path class="r" d="M34 4 V17 C70 10 96 34 92 66 C90 82 78 92 62 95 C76 84 80 70 74 56 C68 42 52 35 34 38 V52 L6 28Z"/><circle class="y" cx="40" cy="70" r="23"/><text x="40" y="82" text-anchor="middle" font-size="33">$</text>`,

  // Campanhas e ações
  megafone: `<path class="y" d="M22 60 H42 L48 90 H30Z"/><path class="o" d="M34 36 L80 10 V84 L34 62Z"/><rect class="r" x="8" y="34" width="28" height="30" rx="8"/><ellipse class="w" cx="80" cy="47" rx="9" ry="37"/><ellipse class="k" cx="80" cy="47" rx="3" ry="11"/>`,
  pausa: `<path class="r" d="M32 5 H68 L95 32 V68 L68 95 H32 L5 68 V32Z"/><rect class="w" x="31" y="28" width="14" height="44" rx="4"/><rect class="w" x="55" y="28" width="14" height="44" rx="4"/>`,
  foguete: `<path class="y" d="M38 74 C34 84 40 92 50 98 C60 92 66 84 62 74Z"/><path class="r" d="M32 46 L12 68 L14 84 L34 74Z M68 46 L88 68 L86 84 L66 74Z"/><path class="w" d="M50 2 C70 18 74 46 66 76 H34 C26 46 30 18 50 2Z"/><path class="o" d="M50 2 C58 9 64 17 67 26 H33 C36 17 42 9 50 2Z"/><circle class="t" cx="50" cy="45" r="10"/>`,
  ampulheta: `<path class="w" d="M24 14 H76 C76 36 58 42 58 50 C58 58 76 64 76 86 H24 C24 64 42 58 42 50 C42 42 24 36 24 14Z"/><path class="o" d="M32 28 H68 C63 38 54 42 50 47 C46 42 37 38 32 28Z"/><path class="o" d="M28 84 C32 72 44 68 50 64 C56 68 68 72 72 84Z"/><rect class="r" x="14" y="5" width="72" height="12" rx="5"/><rect class="r" x="14" y="83" width="72" height="12" rx="5"/>`,
  duvida: `<path class="y" d="M50 6 C78 6 94 22 94 44 C94 66 76 80 50 80 C44 80 39 79 34 78 L14 92 L17 69 C10 62 6 54 6 44 C6 22 22 6 50 6Z"/><path class="n" d="M38 34 C38 18 63 19 62 35 C61 44 50 44 50 55" style="stroke-width:8"/><circle class="k" cx="50" cy="66" r="2.5"/>`,
  alerta: `<path class="y" d="M50 6 C54 6 56 8 58 11 L95 78 C98 85 95 91 88 91 H12 C5 91 2 85 5 78 L42 11 C44 8 46 6 50 6Z"/><path class="k" d="M44 34 H56 L53 62 H47Z"/><circle class="k" cx="50" cy="75" r="4"/>`,
  quadro: `<rect class="o" x="5" y="14" width="90" height="74" rx="6"/><rect class="w" x="15" y="24" width="70" height="54" rx="2"/><circle class="y" cx="66" cy="39" r="8"/><path class="t" d="M15 78 V66 L36 42 L54 64 L64 54 L85 74 V78Z"/>`,
  subiu: `<path class="n" d="M8 92 H92"/><path class="t" d="M50 4 L88 44 H66 V80 H34 V44 H12Z"/><path class="hl" d="M42 70 V38"/>`,
  caiu: `<path class="n" d="M8 8 H92"/><path class="r" d="M50 96 L88 56 H66 V20 H34 V56 H12Z"/><path class="hl" d="M42 30 V58"/>`,
  repetir: `<path class="o" d="M12 46 C14 22 36 8 60 14 L64 3 L88 25 L58 40 L61 29 C46 25 32 33 28 48Z"/><path class="t" d="M88 54 C86 78 64 92 40 86 L36 97 L12 75 L42 60 L39 71 C54 75 68 67 72 52Z"/>`,
  sino: `<circle class="r" cx="50" cy="84" r="11"/><path class="y" d="M50 10 C72 10 78 28 78 48 C78 62 82 68 92 78 H8 C18 68 22 62 22 48 C22 28 28 10 50 10Z"/><circle class="o" cx="50" cy="10" r="6"/><path class="n" d="M14 66 H86"/><path class="hl" d="M33 48 C33 34 37 26 44 22"/>`,
  bandeira: `<path class="k" d="M14 6 H22 V96 H14Z"/><path class="w" d="M22 12 C40 2 56 22 92 12 V60 C56 70 40 50 22 60Z"/><path class="k" d="M22 12 C31 7 39 9 46 12 V35 C39 33 31 31 22 36Z M46 35 C58 39 72 41 92 36 V60 C72 65 58 62 46 58Z" style="stroke-width:2"/>`,
  robo: `<path class="n" d="M50 22 V10"/><circle class="r" cx="50" cy="9" r="6"/><rect class="o" x="3" y="42" width="13" height="26" rx="5"/><rect class="o" x="84" y="42" width="13" height="26" rx="5"/><rect class="t" x="13" y="22" width="74" height="66" rx="14"/><circle class="y" cx="35" cy="48" r="10"/><circle class="y" cx="65" cy="48" r="10"/><circle class="k" cx="35" cy="48" r="2.5"/><circle class="k" cx="65" cy="48" r="2.5"/><path class="w" d="M32 68 H68 V78 H32Z"/><path class="n" d="M44 68 V78 M56 68 V78"/>`,
  bola: `<path class="o" d="M26 74 H74 L84 94 H16Z"/><circle class="t" cx="50" cy="42" r="37"/><path class="y" d="M52 20 L57 36 L73 41 L57 46 L52 62 L47 46 L31 41 L47 36Z"/><path class="hl" d="M22 40 C23 28 29 20 38 15"/><rect class="r" x="22" y="72" width="56" height="10" rx="5"/>`,

  // Quando e onde
  relogio: `<path class="r" d="M22 80 L12 94 M78 80 L88 94" style="stroke-width:8"/><circle class="o" cx="24" cy="18" r="13"/><circle class="o" cx="76" cy="18" r="13"/><circle class="r" cx="50" cy="54" r="39"/><circle class="w" cx="50" cy="54" r="27"/><path class="n" d="M50 38 V54 L62 62" style="stroke-width:6"/>`,
  alfinete: `<ellipse class="t" cx="50" cy="86" rx="36" ry="10"/><path class="r" d="M50 88 C40 70 18 56 18 35 C18 16 32 4 50 4 C68 4 82 16 82 35 C82 56 60 70 50 88Z"/><circle class="w" cx="50" cy="35" r="13"/><path class="hl" d="M28 34 C29 25 33 19 39 15"/>`,

  // Abas
  pulso: `<path class="r" d="M50 90 C10 62 6 32 26 20 C39 13 48 22 50 31 C52 22 61 13 74 20 C94 32 90 62 50 90Z"/><path class="n" d="M14 52 H34 L42 36 L53 66 L60 50 H86" ${alvoBranco(7)}/>`,
}

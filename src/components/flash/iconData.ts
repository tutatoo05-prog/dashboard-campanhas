import { ICONES_PAINEL } from './iconesPainel.ts'

/* Adesivos de tatuagem (viewBox 100×100), portados do mockup flash sheet. */
function starPath(cx: number, cy: number, n: number, R: number, r: number, rot = -90): string {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const a = (rot + i * 180 / n) * Math.PI / 180, rad = i % 2 ? r : R;
    d += (i ? 'L' : 'M') + (cx + rad * Math.cos(a)).toFixed(1) + ' ' + (cy + rad * Math.sin(a)).toFixed(1);
  }
  return d + 'Z';
}
/** Engrenagem: n dentes trapezoidais entre o raio interno r e o externo R. */
function gearPath(cx: number, cy: number, n: number, R: number, r: number): string {
  const p = (ang: number, rad: number) => (cx + rad * Math.cos(ang * Math.PI / 180)).toFixed(1) + ' ' + (cy + rad * Math.sin(ang * Math.PI / 180)).toFixed(1);
  const passo = 360 / n;
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = i * passo - 90;
    d += (i ? 'L' : 'M') + p(a - passo * 0.3, r) + 'L' + p(a - passo * 0.17, R) + 'L' + p(a + passo * 0.17, R) + 'L' + p(a + passo * 0.3, r);
  }
  return d + 'Z';
}

export const ICONS: Record<string, string> = {
  ...ICONES_PAINEL,
  rose: `<path class="t" d="M48 66 C28 62 14 72 10 90 C30 92 44 84 48 66Z"/><path class="t" d="M52 66 C72 62 86 72 90 90 C70 92 56 84 52 66Z"/><path class="n" d="M50 64 V96"/>
    <circle class="r" cx="50" cy="38" r="30"/><path class="n" d="M50 38 m-5 0 a5 5 0 1 1 5 5 a10 10 0 1 1 -10 -10 a15 15 0 1 1 15 15 a20 20 0 1 1 -20 -20"/><path class="hl" d="M30 26 C34 18 40 14 47 13"/>`,
  dagger: `<path class="w" d="M50 4 L59 54 L50 61 L41 54Z"/><path class="n" d="M50 12 V54"/><path class="y" d="M26 60 Q50 50 74 60 Q50 70 26 60Z"/><path class="k" d="M45 64 H55 L54 82 H46Z"/><circle class="y" cx="50" cy="89" r="7"/><circle class="r" cx="50" cy="89" r="2.5" style="stroke:none"/>`,
  anchor: `<circle class="o" cx="50" cy="16" r="9"/><path class="n" d="M32 32 H68"/><path class="n" d="M50 25 V84"/><path class="n" d="M16 56 C18 78 36 88 50 88 C64 88 82 78 84 56"/><path class="n" d="M16 56 L8 66 M16 56 L26 64 M84 56 L74 64 M84 56 L92 66"/>`,
  heart: `<path class="r" d="M50 88 C12 62 10 32 28 22 C40 16 49 24 50 32 C51 24 60 16 72 22 C90 32 88 62 50 88Z"/><path class="hl" d="M24 38 C26 30 32 27 38 28"/><path class="w" d="M20 54 L80 54 L74 68 L26 68Z" style="display:none"/>`,
  star: `<path class="y" d="${starPath(50, 50, 4, 46, 10)}"/><path class="o" d="${starPath(50, 50, 4, 26, 8, -45)}"/><circle class="k" cx="50" cy="50" r="5"/>`,
  moon: `<path class="y" d="M64 8 C34 10 16 34 22 60 C28 86 58 96 82 82 C58 82 44 62 50 40 C53 28 59 17 64 8Z"/><path class="w" d="${starPath(76, 30, 4, 10, 3)}"/>`,
  coin: `<circle class="y" cx="50" cy="50" r="38"/><circle class="n" cx="50" cy="50" r="27"/><text x="50" y="65" text-anchor="middle" font-size="40">$</text>`,
  bolt: `<path class="y" d="M58 4 L20 56 H44 L36 96 L80 40 H54Z"/><path class="hl" d="M52 14 L32 44"/>`,
  eye: `<path class="w" d="M4 52 C22 24 78 24 96 52 C78 80 22 80 4 52Z"/><circle class="t" cx="50" cy="52" r="17"/><circle class="k" cx="50" cy="52" r="7"/><path class="n" d="M50 8 V18 M22 16 L28 24 M78 16 L72 24 M6 32 L15 36 M94 32 L85 36"/>`,
  machine: `<path class="n" d="M18 36 C6 30 6 14 20 10"/><rect class="t" x="22" y="32" width="46" height="18" rx="4"/><ellipse class="o" cx="35" cy="26" rx="9" ry="7"/><ellipse class="o" cx="56" cy="26" rx="9" ry="7"/><path class="k" d="M30 50 V60 H44 V50Z"/><path class="w" d="M66 38 L92 62 L85 69 L60 45Z"/><path class="n" d="M88 66 L97 80"/>`,
  bottle: `<rect class="k" x="38" y="6" width="24" height="14" rx="3"/><path class="w" d="M40 20 V30 C22 34 20 48 20 60 V80 Q20 92 32 92 H68 Q80 92 80 80 V60 C80 48 78 34 60 30 V20Z"/><path class="k" d="M22 62 H78 V80 Q78 90 68 90 H32 Q22 90 22 80Z"/><rect class="y" x="33" y="42" width="34" height="20" rx="3"/><path class="r" d="M50 46 C45 53 44 57 50 59 C56 57 55 53 50 46Z" style="stroke-width:2"/>`,
  scales: `<path class="n" d="M50 12 V86 M30 88 H70 M14 28 H86"/><circle class="y" cx="50" cy="12" r="6"/><path class="o" d="M14 28 L3 56 H35Z"/><path class="t" d="M86 28 L65 56 H97Z"/>`,
  dice: `<rect class="w" x="12" y="22" width="56" height="56" rx="9" transform="rotate(-12 40 50)"/><g class="k" transform="rotate(-12 40 50)"><circle cx="28" cy="38" r="5"/><circle cx="52" cy="38" r="5"/><circle cx="40" cy="50" r="5"/><circle cx="28" cy="62" r="5"/><circle cx="52" cy="62" r="5"/></g><rect class="r" x="56" y="50" width="34" height="34" rx="7" transform="rotate(14 73 67)"/><g class="w" transform="rotate(14 73 67)"><circle cx="66" cy="60" r="3.4" style="stroke:none"/><circle cx="80" cy="74" r="3.4" style="stroke:none"/></g>`,
  wave: `<path class="t" d="M4 52 Q16 34 28 52 T52 52 T76 52 T100 52 V88 H4Z"/><path class="n" d="M4 70 Q16 54 28 70 T52 70 T76 70 T100 70" style="stroke:var(--white)"/><path class="n" d="M4 36 Q16 20 28 36 T52 36 T76 36 T100 36" opacity=".6"/>`,
  lighthouse: `<path class="y" d="M50 4 L61 16 H39Z"/><rect class="k" x="41" y="16" width="18" height="14"/><path class="w" d="M36 92 L43 30 H57 L64 92Z"/><path class="r" d="M40 62 H60 L62 76 H38Z"/><path class="y" d="M41 22 L8 12 V34Z" style="opacity:.9"/><path class="y" d="M59 22 L92 12 V34Z" style="opacity:.9"/>`,
  scroll: `<path class="w" d="M20 22 H80 V76 H20Z"/><ellipse class="y" cx="20" cy="49" rx="9" ry="27"/><ellipse class="y" cx="80" cy="49" rx="9" ry="27"/><path class="n" d="M32 36 H68 M32 48 H68 M32 60 H56"/>`,
  crown: `<path class="y" d="M12 76 L8 28 L32 50 L50 18 L68 50 L92 28 L88 76Z"/><path class="n" d="M12 76 H88"/><circle class="r" cx="50" cy="60" r="6"/><circle class="t" cx="28" cy="62" r="4"/><circle class="t" cx="72" cy="62" r="4"/>`,
  bag: `<path class="n" d="M34 34 C34 8 66 8 66 34" style="fill:none;stroke-width:5"/><path class="y" d="M16 34 H84 L90 90 H10Z"/><path class="n" d="M16 34 H84"/><circle class="k" cx="34" cy="38" r="3.5"/><circle class="k" cx="66" cy="38" r="3.5"/><path class="r" d="M50 58 C44 50 36 56 42 64 L50 72 L58 64 C64 56 56 50 50 58Z"/>`,
  skull: `<path class="w" d="M20 50 C16 24 34 8 50 8 C66 8 84 24 80 50 C80 60 72 64 68 66 V80 H32 V66 C28 64 20 60 20 50Z"/><circle class="k" cx="36" cy="48" r="9"/><circle class="k" cx="64" cy="48" r="9"/><path class="k" d="M50 56 L44 68 H56Z"/><path class="n" d="M40 80 V70 M50 80 V70 M60 80 V70"/><path class="n" d="M30 20 L38 28" opacity=".5"/>`,
  swallow: `<path class="k" d="M6 38 C26 26 40 40 50 48 C60 36 78 22 96 26 C86 38 72 48 62 56 C70 66 82 76 94 82 C74 84 62 76 52 64 C44 72 32 76 18 70 C26 62 32 56 36 52 C24 50 14 46 6 38Z"/><circle class="w" cx="22" cy="40" r="2.6" style="stroke:none"/><path class="r" d="M40 54 C44 60 48 62 52 62" style="stroke-width:5"/>`,
  // Ícones do MENU (11/2026): desenhos literais (gráfico, prancheta, pessoa, carrinho com seta de volta, caderno, carrinho, monitor, dinheiro, grupo) para
  // cada item ser entendido sem ler o nome. Mesmas classes de cor dos demais (o/r/t/y/w/k/n).
  chart: `<path class="n" d="M8 90 H94"/><rect class="t" x="12" y="58" width="19" height="32" rx="2"/><rect class="y" x="40" y="40" width="19" height="50" rx="2"/><rect class="o" x="68" y="22" width="19" height="68" rx="2"/><path class="n" d="M12 46 L36 28 L50 36 L80 10" style="stroke:var(--r);stroke-width:5"/><path class="r" d="M68 6 L90 4 L86 26Z"/>`,
  tasks: `<rect class="w" x="16" y="14" width="68" height="80" rx="8"/><rect class="k" x="35" y="6" width="30" height="15" rx="5"/><path class="n" d="M26 42 L33 50 L45 35" style="stroke:var(--t);stroke-width:6"/><path class="n" d="M54 42 H74"/><path class="n" d="M26 66 L33 74 L45 59" style="stroke:var(--t);stroke-width:6"/><path class="n" d="M54 66 H74"/>`,
  person: `<circle class="y" cx="46" cy="32" r="18"/><path class="t" d="M10 94 C10 66 26 54 46 54 C66 54 82 66 82 94Z"/><circle class="r" cx="78" cy="24" r="15"/><path class="n" d="M78 16 V32 M70 24 H86" style="stroke:var(--white);stroke-width:5"/>`,
  cartback: `<path class="n" d="M17 69 A38 38 0 1 1 33 84" style="stroke:var(--r);stroke-width:8"/><path class="r" d="M19 78 L40 72 L30 94Z"/><path class="y" d="M32 38 H72 L66 58 H38Z"/><path class="n" d="M27 31 H35 L41 64 H67"/><circle class="k" cx="45" cy="73" r="4.6"/><circle class="k" cx="62" cy="73" r="4.6"/>`,
  notebook: `<rect class="w" x="24" y="10" width="62" height="82" rx="7"/><path class="n" d="M40 34 H74 M40 48 H74 M40 62 H74 M40 76 H60"/><rect class="k" x="14" y="20" width="20" height="8" rx="4"/><rect class="k" x="14" y="38" width="20" height="8" rx="4"/><rect class="k" x="14" y="56" width="20" height="8" rx="4"/><rect class="k" x="14" y="74" width="20" height="8" rx="4"/><path class="r" d="M68 10 V32 L76 25 L84 32 V10Z"/>`,
  cart: `<path class="y" d="M22 24 H92 L80 60 H32Z"/><path class="n" d="M6 10 H20 L33 66 H80"/><path class="n" d="M42 32 L45 52 M57 32 V52 M72 32 L69 52" style="stroke-width:3"/><circle class="k" cx="42" cy="80" r="8"/><circle class="k" cx="72" cy="80" r="8"/>`,
  pulse: `<rect class="k" x="6" y="12" width="88" height="60" rx="9"/><path class="n" d="M14 44 H32 L40 24 L52 62 L60 38 H86" style="stroke:var(--t);stroke-width:5"/><path class="y" d="M36 72 H64 L68 88 H32Z"/><path class="n" d="M24 90 H76"/>`,
  cash: `<rect class="o" x="8" y="14" width="86" height="50" rx="6" transform="rotate(-7 50 40)"/><rect class="t" x="6" y="34" width="88" height="52" rx="7"/><circle class="y" cx="50" cy="60" r="17"/><text x="50" y="69" text-anchor="middle" font-size="26">$</text><circle class="w" cx="20" cy="60" r="4.5"/><circle class="w" cx="80" cy="60" r="4.5"/>`,
  group: `<circle class="o" cx="19" cy="40" r="12"/><path class="o" d="M1 84 C1 62 9 56 19 56 C29 56 37 62 37 84Z"/><circle class="t" cx="81" cy="40" r="12"/><path class="t" d="M63 84 C63 62 71 56 81 56 C91 56 99 62 99 84Z"/><circle class="y" cx="50" cy="32" r="16"/><path class="r" d="M20 94 C20 66 33 54 50 54 C67 54 80 66 80 94Z"/>`,
  // Menu lateral (dez/2026): itens que não tinham adesivo.
  contacts: `<rect class="o" x="14" y="8" width="70" height="84" rx="8"/><rect class="k" x="82" y="20" width="10" height="16" rx="3"/><rect class="k" x="82" y="44" width="10" height="16" rx="3"/><rect class="k" x="82" y="68" width="10" height="12" rx="3"/><circle class="y" cx="49" cy="38" r="13"/><path class="w" d="M27 76 C27 60 37 54 49 54 C61 54 71 60 71 76Z"/>`,
  play: `<rect class="t" x="6" y="14" width="88" height="62" rx="12"/><circle class="y" cx="50" cy="45" r="20"/><path class="r" d="M44 34 L62 45 L44 56Z"/><path class="n" d="M50 76 V88 M30 90 H70"/>`,
  live: `<path class="n" d="M24 20 C11 35 11 59 24 74 M76 20 C89 35 89 59 76 74" style="stroke:var(--t);stroke-width:7"/><path class="n" d="M35 31 C28 40 28 54 35 63 M65 31 C72 40 72 54 65 63" style="stroke:var(--o);stroke-width:7"/><path class="y" d="M41 95 L50 52 L59 95Z"/><circle class="r" cx="50" cy="47" r="10"/>`,
  key: `<path class="o" d="M48 43 H93 V57 H85 V70 H73 V57 H48Z"/><circle class="y" cx="30" cy="50" r="23"/><circle class="w" cx="24" cy="50" r="8"/>`,
  roles: `<circle class="y" cx="38" cy="28" r="17"/><path class="t" d="M4 90 C4 62 20 50 38 50 C56 50 72 62 72 90Z"/><path class="o" d="${gearPath(74, 72, 7, 24, 17)}"/><circle class="w" cx="74" cy="72" r="7.5"/>`,
  shield: `<path class="t" d="M50 5 L89 19 C89 56 75 80 50 95 C25 80 11 56 11 19Z"/><path class="n" d="M50 5 V95" style="stroke-width:2;opacity:.25"/><path class="n" d="M33 50 L46 63 L69 37" style="stroke:var(--white);stroke-width:9"/>`,
  gear: `<path class="o" d="${gearPath(50, 50, 8, 45, 34)}"/><circle class="y" cx="50" cy="50" r="22"/><circle class="w" cx="50" cy="50" r="10"/>`,
  tools: `<g transform="rotate(-45 50 50)"><rect class="r" x="41" y="58" width="18" height="36" rx="6"/><path class="w" d="M45 58 V16 L50 7 L55 16 V58Z"/></g><g transform="rotate(45 50 50)"><rect class="y" x="42" y="32" width="16" height="62" rx="7"/><path class="o" d="M28 6 V24 C28 40 72 40 72 24 V6 H60 V20 H40 V6Z"/></g>`,
};

export type IconName = keyof typeof ICONS

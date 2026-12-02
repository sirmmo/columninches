// The achievement icons: rubber stamps inked on newsprint, each with a small woodcut-like emblem,
// in Column Inches' palette (style.css) and fonts (fonts/). Each icon is an SVG of 256 × 256;
// tools/render-art.mjs writes them to art/achievements/<slug>.svg and renders them to
// icons/achievements/<slug>.png.

export const INK = '#1c1a17';
export const PAPER = '#f1ead9';
export const PAPER_3 = '#d9ceb3';
export const RED = '#b0281f';
export const GREEN = '#2f5d43';
export const OCHRE = '#9a6b12';

// Strokes in ink, round-ended, as cut from a block.
const S = (w = 6, c = INK) => `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
const F = (c = INK) => `fill="${c}"`;
const box = (c = INK, w = 6, fill = PAPER) => `fill="${fill}" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"`;

/** A laurel branch along an arc: pairs of leaves from angle a0 to a1 (degrees) on radius r. */
function leaves(cx, cy, r, a0, a1, n, side, colour) {
  let out = '';
  for (let i = 0; i < n; i++) {
    const t = ((a0 + ((a1 - a0) * i) / (n - 1)) * Math.PI) / 180;
    const tangent = (t * 180) / Math.PI + 90 * Math.sign(a1 - a0);
    for (const k of [-1, 1]) {
      const rr = r + k * 8;
      const x = cx + rr * Math.cos(t);
      const y = cy + rr * Math.sin(t);
      const deg = tangent + k * 35;
      out += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="10" ry="4.5" transform="rotate(${deg.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" ${F(colour)}/>`;
    }
  }
  return out;
}

/** Lines of type, as in a column: n lines from y, x0 to x1, the last one short. */
function lines(x0, x1, y, n, gap = 9, w = 3.5, c = INK) {
  let out = '';
  for (let i = 0; i < n; i++) {
    const end = i === n - 1 ? x0 + (x1 - x0) * 0.6 : x1;
    out += `<line x1="${x0}" y1="${y + i * gap}" x2="${end}" y2="${y + i * gap}" ${S(w, c)}/>`;
  }
  return out;
}

function star(cx, cy, r, c = INK, inner = 0.42) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * inner : r;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(' ')}" ${F(c)}/>`;
}

// Each emblem is drawn in a 256 box, centred on 128, 128, within a radius of about 88.
export const ICONS = [
  {
    id: 'HOT_OFF_THE_PRESS', slug: 'hot-off-the-press', accent: INK,
    emblem: () => `
      <path d="M96 92 q-8 -12 0 -24 q8 -12 0 -24" ${S(6)}/>
      <path d="M128 92 q-8 -12 0 -24 q8 -12 0 -24" ${S(6)}/>
      <path d="M160 92 q-8 -12 0 -24 q8 -12 0 -24" ${S(6)}/>
      <g transform="rotate(-6 128 140)">
        <rect x="66" y="102" width="124" height="86" ${box()}/>
        <rect x="74" y="110" width="108" height="14" ${F()}/>
        <rect x="74" y="132" width="50" height="30" fill="url(#hatch)" stroke="${INK}" stroke-width="3"/>
        ${lines(132, 182, 135, 3, 9)}
        ${lines(74, 182, 172, 2, 8)}
      </g>`,
  },
  {
    id: 'THIRTY_MORNINGS', slug: 'thirty-mornings', accent: INK,
    emblem: () => `
      <rect x="70" y="70" width="116" height="118" rx="6" ${box()}/>
      <rect x="70" y="70" width="116" height="30" rx="4" ${F(RED)}/>
      <rect x="70" y="96" width="116" height="5" ${F()}/>
      <rect x="92" y="58" width="10" height="26" rx="4" ${F()}/>
      <rect x="154" y="58" width="10" height="26" rx="4" ${F()}/>
      <text x="128" y="174" text-anchor="middle" font-family="Newsreader" font-weight="800" font-size="76" ${F()}>30</text>`,
  },
  {
    id: 'JUST_THE_FACTS', slug: 'just-the-facts', accent: GREEN,
    emblem: () => `
      <rect x="72" y="62" width="104" height="132" ${box()}/>
      <rect x="80" y="70" width="88" height="12" ${F()}/>
      <rect x="80" y="90" width="88" height="34" fill="url(#hatch)" stroke="${INK}" stroke-width="3"/>
      <rect x="80" y="130" width="41" height="26" fill="url(#hatch)" stroke="${INK}" stroke-width="3"/>
      <rect x="127" y="130" width="41" height="26" fill="url(#hatch)" stroke="${INK}" stroke-width="3"/>
      <rect x="80" y="162" width="18" height="24" ${F()}/><rect x="103" y="162" width="18" height="24" ${F()}/>
      <rect x="127" y="162" width="18" height="24" ${F()}/><rect x="150" y="162" width="18" height="24" ${F()}/>
      <path d="M140 160 l18 20 l36 -50" fill="none" stroke="${PAPER}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M140 160 l18 20 l36 -50" ${S(12, GREEN)}/>`,
  },
  {
    id: 'ELECTION_EVE', slug: 'election-eve', accent: GREEN,
    emblem: () => `
      <path d="M86 70 a24 24 0 1 0 26 30 a19 19 0 1 1 -26 -30 z" ${F()}/>
      ${star(150, 66, 7)}${star(170, 84, 5)}
      <rect x="120" y="70" width="44" height="54" transform="rotate(8 142 97)" ${box(INK, 5)}/>
      <path d="M131 85 l20 22 M151 85 l-20 22" transform="rotate(8 142 97)" ${S(6, RED)}/>
      <rect x="74" y="118" width="108" height="72" ${box()}/>
      <rect x="74" y="118" width="108" height="16" ${F()}/>
      <rect x="104" y="123" width="48" height="6" rx="3" ${F(PAPER)}/>
      <rect x="84" y="146" width="88" height="34" fill="url(#hatch)" stroke="${INK}" stroke-width="3"/>`,
  },
  {
    id: 'PAPER_OF_RECORD', slug: 'paper-of-record', accent: GREEN,
    emblem: () => `
      <path d="M112 186 A64 64 0 0 1 70 96" ${S(4)}/>
      <path d="M144 186 A64 64 0 0 0 186 96" ${S(4)}/>
      ${leaves(128, 124, 64, 104, 206, 7, -1, INK)}
      ${leaves(128, 124, 64, 76, -26, 7, 1, INK)}
      <path d="M128 60 L156 104 L150 150 L128 174 L106 150 L100 104 Z" ${F()}/>
      <path d="M128 120 L128 172" ${S(4, PAPER)}/>
      <circle cx="128" cy="118" r="8" ${F(PAPER)}/>
      <path d="M110 102 Q128 92 146 102" ${S(4, PAPER)}/>
      <path d="M128 174 L128 188" ${S(5)}/>`,
  },
  {
    id: 'EVERY_BREAKFAST_TABLE', slug: 'every-breakfast-table', accent: OCHRE,
    emblem: () => `
      <g transform="rotate(10 150 110)">
        <rect x="118" y="58" width="66" height="96" ${box()}/>
        <rect x="124" y="64" width="54" height="10" ${F()}/>
        ${lines(124, 178, 84, 6, 10)}
      </g>
      <path d="M88 96 q-6 -10 0 -20 q6 -10 0 -20" ${S(5)}/>
      <path d="M108 96 q-6 -10 0 -20 q6 -10 0 -20" ${S(5)}/>
      <ellipse cx="104" cy="186" rx="52" ry="9" ${F()}/>
      <path d="M66 108 h76 v38 a38 36 0 0 1 -76 0 z" ${box()}/>
      <path d="M142 118 a16 16 0 0 1 0 32" ${S(7)}/>
      <path d="M74 124 h60" ${S(4, OCHRE)}/>
      <path d="M76 140 a30 28 0 0 0 58 0" fill="url(#hatch)" stroke="none"/>`,
  },
  {
    id: 'PASSED_BY_THE_CENSOR', slug: 'passed-by-the-censor', accent: GREEN,
    emblem: () => `
      <rect x="74" y="58" width="108" height="138" ${box()}/>
      ${lines(86, 170, 74, 2, 10)}
      <rect x="86" y="96" width="70" height="10" ${F()}/>
      ${lines(86, 170, 118, 1)}
      <rect x="100" y="128" width="70" height="10" ${F()}/>
      ${lines(86, 170, 150, 1)}
      <rect x="86" y="160" width="52" height="10" ${F()}/>
      ${lines(86, 170, 182, 1)}
      <g transform="rotate(-16 128 128)">
        <rect x="64" y="106" width="128" height="40" rx="4" fill="${PAPER}" fill-opacity=".8" stroke="${RED}" stroke-width="6"/>
        <text x="128" y="137" text-anchor="middle" font-family="Courier Prime" font-weight="700" font-size="30" letter-spacing="1" ${F(RED)}>PASSED</text>
      </g>`,
  },
  {
    id: 'THE_PAPER_ENDORSES', slug: 'the-paper-endorses', accent: OCHRE,
    emblem: () => {
      let scallop = '';
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI * 2) / 16;
        scallop += `<circle cx="${(128 + 44 * Math.cos(a)).toFixed(1)}" cy="${(110 + 44 * Math.sin(a)).toFixed(1)}" r="11" ${F(OCHRE)}/>`;
      }
      return `
      <path d="M104 140 L84 196 L100 188 L110 202 L126 148 Z" ${F()}/>
      <path d="M152 140 L172 196 L156 188 L146 202 L130 148 Z" ${F()}/>
      ${scallop}
      <circle cx="128" cy="110" r="44" ${F(OCHRE)}/>
      <circle cx="128" cy="110" r="34" ${F(INK)}/>
      <circle cx="128" cy="110" r="28" fill="none" stroke="${PAPER}" stroke-width="2" stroke-dasharray="3 4"/>
      ${star(128, 112, 20, PAPER)}`;
    },
  },
  {
    id: 'KINGMAKER', slug: 'kingmaker', accent: RED,
    emblem: () => `
      <path d="M66 166 L58 90 L94 124 L128 72 L162 124 L198 90 L190 166 Z" ${F()}/>
      <circle cx="58" cy="86" r="9" ${F()}/><circle cx="128" cy="66" r="10" ${F()}/><circle cx="198" cy="86" r="9" ${F()}/>
      <rect x="62" y="166" width="132" height="22" rx="3" ${F()}/>
      <circle cx="96" cy="177" r="5" ${F(PAPER)}/><circle cx="128" cy="177" r="6" ${F(RED)}/><circle cx="160" cy="177" r="5" ${F(PAPER)}/>
      <path d="M128 104 L140 128 L128 152 L116 128 Z" ${F(RED)}/>
      <path d="M80 152 L176 152" ${S(3, PAPER)}/>`,
  },
  {
    id: 'UNDER_NEW_MANAGEMENT', slug: 'under-new-management', accent: OCHRE,
    emblem: () => `
      <path d="M92 62 h72 l-6 98 h-60 z" ${F()}/>
      <rect x="96" y="134" width="64" height="16" ${F(OCHRE)}/>
      <ellipse cx="128" cy="162" rx="66" ry="14" ${F()}/>
      <path d="M100 74 q4 30 2 52" ${S(3, PAPER)}/>
      <path d="M170 150 q30 6 34 26" ${S(3)}/>
      <g transform="rotate(18 196 182)">
        <path d="M180 170 h34 v28 h-34 l-10 -14 z" ${box(INK, 4)}/>
        <circle cx="181" cy="184" r="3.5" ${F()}/>
        <path d="M190 178 h18 M190 186 h12" ${S(3)}/>
      </g>`,
  },
  {
    id: 'POACHED', slug: 'poached', accent: OCHRE,
    emblem: () => `
      <ellipse cx="128" cy="150" rx="82" ry="34" ${box(INK, 6)}/>
      <ellipse cx="128" cy="146" rx="60" ry="22" fill="none" stroke="${INK}" stroke-width="2.5"/>
      <path d="M84 132 C70 104 98 72 128 82 C156 66 196 92 176 124 C190 142 158 162 128 154 C100 166 72 152 84 132 Z" ${box(INK, 6)}/>
      <circle cx="132" cy="118" r="24" ${F(OCHRE)} stroke="${INK}" stroke-width="5"/>
      <path d="M122 108 a12 12 0 0 1 12 -6" ${S(4, PAPER)}/>`,
  },
  {
    id: 'STOP_THE_PRESSES', slug: 'stop-the-presses', accent: RED,
    emblem: () => {
      let teeth = '';
      for (let i = 0; i < 10; i++) teeth += `<rect x="118" y="44" width="20" height="24" rx="3" transform="rotate(${i * 36} 128 112)" ${F()}/>`;
      return `
      ${teeth}
      <circle cx="128" cy="112" r="56" ${F()}/>
      <circle cx="128" cy="112" r="18" ${F(PAPER)}/>
      <path d="M116 156 v-22 a12 12 0 0 1 24 0 v22" ${S(9, PAPER)}/>
      <path d="M116 156 v-22 a12 12 0 0 1 24 0 v22" ${S(6, RED)}/>
      <rect x="96" y="150" width="64" height="48" rx="6" ${F(RED)} stroke="${PAPER}" stroke-width="4"/>
      <circle cx="128" cy="170" r="6" ${F(PAPER)}/><rect x="125" y="172" width="6" height="14" ${F(PAPER)}/>`;
    },
  },
  {
    id: 'LIVE_WIRE', slug: 'live-wire', accent: INK,
    emblem: () => {
      let holes = '';
      for (let i = 0; i < 9; i++) holes += `<circle cx="${70 + i * 15}" cy="${0}" r="3.5" ${F()}/>`;
      return `
      <path d="M52 150 C90 120 120 190 160 160 S210 120 214 136" fill="none" stroke="${INK}" stroke-width="30" stroke-linecap="butt"/>
      <path d="M52 150 C90 120 120 190 160 160 S210 120 214 136" fill="none" stroke="${PAPER}" stroke-width="22" stroke-linecap="butt"/>
      <path d="M52 150 C90 120 120 190 160 160 S210 120 214 136" fill="none" stroke="${INK}" stroke-width="5" stroke-dasharray="2 10" stroke-linecap="round"/>
      <path d="M142 46 L96 124 L126 124 L104 196 L170 102 L136 102 L160 46 Z" ${F()} stroke="${PAPER}" stroke-width="5" stroke-linejoin="round"/>
      <path d="M142 46 L96 124 L126 124 L104 196 L170 102 L136 102 L160 46 Z" fill="none" stroke="${INK}" stroke-width="2"/>`;
    },
  },
  {
    id: 'THE_DIRECTORATE', slug: 'the-directorate', accent: RED,
    emblem: () => `
      <path d="M46 98 C46 70 210 70 210 98 C210 108 196 112 180 128 L76 128 C60 112 46 108 46 98 Z" ${F()}/>
      <path d="M60 96 C96 84 160 84 196 96" ${S(3, PAPER)}/>
      <rect x="76" y="126" width="104" height="24" ${F(RED)} stroke="${INK}" stroke-width="5"/>
      <path d="M86 138 h84" ${S(2, INK)}/>
      <path d="M70 148 h116 C178 176 150 186 128 186 C106 186 78 176 70 148 Z" ${F()}/>
      <path d="M86 156 C104 168 152 168 170 156" ${S(3, PAPER)}/>
      ${star(128, 102, 20, PAPER)}${star(128, 102, 11, RED)}
      <path d="M100 128 l-10 -10 M156 128 l10 -10" ${S(3, PAPER)}/>`,
  },
  {
    id: 'CLEAR_YOUR_DESK', slug: 'clear-your-desk', accent: RED,
    emblem: () => `
      <path d="M150 100 C146 70 160 56 176 52 C172 70 166 86 150 100 Z" ${F(GREEN)}/>
      <path d="M150 100 C140 76 120 68 106 70 C116 84 132 96 150 100 Z" ${F(GREEN)}/>
      <path d="M150 112 L150 96" ${S(5, GREEN)}/>
      <path d="M136 110 h28 l-4 18 h-20 z" ${F()}/>
      <g transform="rotate(-14 100 88)">
        <rect x="78" y="56" width="46" height="60" ${box(INK, 6)}/>
        <rect x="86" y="64" width="30" height="40" fill="url(#hatch)"/>
        <circle cx="101" cy="78" r="7" ${F()}/><path d="M89 104 q12 -18 24 0 z" ${F()}/>
      </g>
      <path d="M62 112 L84 96 L104 116 Z" ${box(INK, 5)}/>
      <path d="M194 112 L172 96 L152 116 Z" ${box(INK, 5)}/>
      <rect x="66" y="114" width="124" height="80" ${F()}/>
      <rect x="74" y="122" width="108" height="64" fill="url(#hatch)"/>
      <rect x="104" y="140" width="48" height="22" ${F(PAPER)}/>
      <path d="M110 146 h36 M110 154 h24" ${S(3)}/>`,
  },
];

const FILTERS = (p, seed) => `
  <pattern id="${p}hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="6" height="6" fill="${PAPER}"/><line x1="0" y1="0" x2="0" y2="6" stroke="${INK}" stroke-width="2.6"/>
  </pattern>
  <radialGradient id="${p}vignette" cx="50%" cy="45%" r="70%">
    <stop offset="60%" stop-color="${PAPER}" stop-opacity="0"/><stop offset="100%" stop-color="#b9a780" stop-opacity=".55"/>
  </radialGradient>
  <filter id="${p}grain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="11"/>
    <feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.27  0 0 0 0 0.12  0 0 0 0.22 0"/>
  </filter>
  <filter id="${p}ink" x="-5%" y="-5%" width="110%" height="110%">
    <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="${seed}" result="warp"/>
    <feDisplacementMap in="SourceGraphic" in2="warp" scale="3.5" xChannelSelector="R" yChannelSelector="G" result="rough"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="1" seed="${seed + 5}" result="noise"/>
    <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -9 0 0 0 6.6" result="holes"/>
    <feComposite in="rough" in2="holes" operator="in"/>
  </filter>`;

// The stamp: two rings in the icon's colour around its emblem, a little askew, inked roughly.
function stamp(icon, p) {
  const tilt = ((icon.slug.length * 37) % 9) - 4;   // each stamp a little askew, always the same
  return `<g filter="url(#${p}ink)" transform="rotate(${tilt} 128 128)">
  <circle cx="128" cy="128" r="113" fill="none" stroke="${icon.accent}" stroke-width="9"/>
  <circle cx="128" cy="128" r="101" fill="none" stroke="${icon.accent}" stroke-width="2.5"/>
  ${icon.emblem().trim().replaceAll('url(#hatch)', `url(#${p}hatch)`)}
</g>`;
}

/** One icon as a standalone SVG, a square of newsprint. `fonts` is the URL of the fonts/ folder. */
export function iconSvg(icon, fonts = '../../fonts/') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
<title>${icon.id}</title>
<defs>
  <style>
    @font-face { font-family: 'Newsreader'; src: url(${fonts}newsreader.woff2) format('woff2'); font-weight: 400 800; }
    @font-face { font-family: 'Courier Prime'; src: url(${fonts}courier-prime-700.woff2) format('woff2'); font-weight: 700; }
  </style>${FILTERS('', icon.slug.length)}
</defs>
<rect width="256" height="256" fill="${PAPER}"/>
<rect width="256" height="256" filter="url(#grain)"/>
<rect width="256" height="256" fill="url(#vignette)"/>
${stamp(icon, '')}
</svg>
`;
}

/**
 * The same stamp as a Badge Collector badge: a round of newsprint, 128 × 128, self-contained
 * (no fonts to fetch: its two words fall back to the reader's serif and monospace), with ids
 * prefixed by the badge's id so that badges can sit inline on one page.
 */
export function badgeSvg(icon, title) {
  const p = `columninches-${icon.slug}-`;
  const body = stamp(icon, p)
    .replaceAll('font-family="Newsreader"', 'font-family="Newsreader, Georgia, \'Times New Roman\', serif"')
    .replaceAll('font-family="Courier Prime"', 'font-family="\'Courier Prime\', \'Courier New\', monospace"');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="128" height="128">
<title>${title}</title>
<defs>
  <clipPath id="${p}disc"><circle cx="128" cy="128" r="126"/></clipPath>${FILTERS(p, icon.slug.length)}
</defs>
<g clip-path="url(#${p}disc)">
  <rect width="256" height="256" fill="${PAPER}"/>
  <rect width="256" height="256" filter="url(#${p}grain)"/>
  <rect width="256" height="256" fill="url(#${p}vignette)"/>
</g>
${body}
</svg>
`;
}

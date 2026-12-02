// The store art's scene: the front page coming off the press, the opinion map on the desk, ink.
// The only words are the game's title, in the masthead (store pages allow no other text): every
// other line of type is drawn as a bar. art/store/cover.html and itch-cover.html compose it at
// their sizes; tools/render-art.mjs renders them to store/.
/* eslint-env browser */
const INK = '#1c1a17';
const PAPER = '#f1ead9';
const PAPER_2 = '#e7dec8';
const PAPER_3 = '#d9ceb3';
const RED = '#b0281f';
const GREEN = '#2f5d43';
const OCHRE = '#9a6b12';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };

/** Lines of type as bars, with word gaps: a column at x, y, width w, n lines. */
function typeLines(r, x, y, w, n, { gap = 13, h = 5.5, colour = '#4a443b', indentEvery = 7 } = {}) {
  let out = '';
  for (let i = 0; i < n; i++) {
    let cx = x + (i % indentEvery === 0 ? 14 : 0);
    const end = i % indentEvery === indentEvery - 1 ? x + w * (0.35 + r() * 0.4) : x + w;
    while (cx < end - 8) {
      const word = Math.min(end - cx, 12 + r() * 46);
      out += `<rect x="${cx.toFixed(1)}" y="${(y + i * gap).toFixed(1)}" width="${word.toFixed(1)}" height="${h}" fill="${colour}" opacity="${(0.55 + r() * 0.3).toFixed(2)}"/>`;
      cx += word + 5 + r() * 3;
    }
  }
  return out;
}

/** A headline as heavy bars: lines of word-blocks. */
function headline(r, x, y, w, lines, size) {
  let out = '';
  for (let i = 0; i < lines; i++) {
    let cx = x;
    const end = i === lines - 1 ? x + w * (0.5 + r() * 0.3) : x + w;
    while (cx < end - size) {
      const word = Math.min(end - cx, size * (1.2 + r() * 3.2));
      out += `<rect x="${cx.toFixed(1)}" y="${(y + i * size * 1.35).toFixed(1)}" width="${word.toFixed(1)}" height="${size}" rx="2" fill="${INK}"/>`;
      cx += word + size * 0.45;
    }
  }
  return out;
}

/** A halftone photograph: the parliament's dome against a pale sky, in dots. */
function halftone(x, y, w, h, step = 9) {
  let out = '';
  const cx = x + w * 0.5;
  for (let j = 0; j <= h / step; j++) {
    for (let i = 0; i <= w / step; i++) {
      const px = x + i * step + (j % 2 ? step / 2 : 0);
      const py = y + j * step;
      if (px > x + w) continue;
      const u = (px - cx) / w;
      const v = (py - y) / h;
      let d = 0.12 + v * 0.18;                                   // the sky, darker toward the ground
      const domeR = 0.2;
      if ((u * u) / (domeR * domeR) + ((v - 0.52) * (v - 0.52)) / 0.06 < 1 && v < 0.52) d = 0.85;   // dome
      if (Math.abs(u) < 0.03 && v > 0.2 && v < 0.32) d = 0.9;    // lantern on top
      if (v > 0.5 && v < 0.82 && Math.abs(u) < 0.42) {          // the front, with its columns
        d = 0.7;
        if (v > 0.56 && Math.abs((u * 18) % 2) < 0.9) d = 0.3;
      }
      if (v > 0.82) d = 0.55 + 0.3 * Math.sin(px * 0.05) * Math.sin(py * 0.07);   // the crowd
      const rad = Math.max(0, Math.min(step * 0.62, (step / 2) * Math.sqrt(d) * 1.2));
      if (rad > 0.4) out += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${rad.toFixed(2)}"/>`;
    }
  }
  return `<g fill="${INK}" opacity=".92">${out}</g>`;
}

/** The front page: masthead (the title), rules, the lead with its photograph, columns, briefs. */
export function frontPage({ width, seed = 7, title = 'Column Inches', marks = true }) {
  const r = rng(seed);
  const W = 1000;
  const H = 1290;
  const body = `
  <svg class="page-body" viewBox="0 ${300} ${W} ${H - 300}" preserveAspectRatio="xMidYMin slice">
    <rect x="40" y="300" width="920" height="4" fill="${INK}"/>
    <rect x="40" y="309" width="920" height="1.5" fill="${INK}"/>
    <rect x="40" y="318" width="120" height="6" fill="#4a443b" opacity=".7"/><rect x="440" y="318" width="120" height="6" fill="#4a443b" opacity=".7"/><rect x="840" y="318" width="120" height="6" fill="#4a443b" opacity=".7"/>
    <rect x="40" y="334" width="920" height="1.5" fill="${INK}"/>
    ${headline(r, 40, 362, 920, 2, 40)}
    ${typeLines(r, 40, 478, 920, 2, { gap: 15, h: 7, colour: INK })}
    <rect x="40" y="520" width="560" height="360" fill="${PAPER_2}"/>
    ${halftone(40, 520, 560, 360, 8)}
    <rect x="40" y="520" width="560" height="360" fill="none" stroke="${INK}" stroke-width="2"/>
    ${typeLines(r, 40, 894, 560, 1, { h: 4 })}
    ${typeLines(r, 624, 524, 336, 27, {})}
    <rect x="612" y="520" width="1" height="430" fill="${INK}" opacity=".5"/>
    <rect x="40" y="942" width="920" height="2" fill="${INK}"/>
    ${headline(r, 40, 962, 440, 2, 22)}
    ${typeLines(r, 40, 1028, 440, 16, {})}
    <rect x="500" y="958" width="1" height="290" fill="${INK}" opacity=".5"/>
    ${headline(r, 520, 962, 440, 2, 22)}
    ${typeLines(r, 520, 1028, 440, 16, {})}
    ${marks ? `
    <ellipse cx="300" cy="402" rx="290" ry="70" fill="none" stroke="${RED}" stroke-width="7" stroke-linecap="round" opacity=".88" transform="rotate(-2 300 402)" stroke-dasharray="1500 60"/>
    <path d="M520 1100 L940 1092" stroke="${RED}" stroke-width="8" stroke-linecap="round" opacity=".85"/>
    <path d="M520 1126 L900 1121" stroke="${RED}" stroke-width="8" stroke-linecap="round" opacity=".85"/>
    <path d="M884 470 l22 22 l40 -54" fill="none" stroke="${RED}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>` : ''}
  </svg>`;
  const node = el(`<div class="page" style="width:${width}px;height:${(width * H) / W}px;--u:${width / W}px">
    <div class="ears"><i></i><i></i></div>
    ${title ? `<h1 class="masthead">${title}</h1>` : '<div class="masthead-blank"></div>'}
    ${body}
  </div>`);
  return node;
}

/** The opinion map: the two axes, the reader groups as inked pies with their paths, the owner's line, the government. */
export function opinionMap({ size, seed = 3 }) {
  const r = rng(seed);
  const groups = [[-0.5, 0.05], [-0.45, -0.55], [0.5, 0], [0.15, 0.55], [0.05, 0.35], [0.3, 0.3], [0.65, -0.35], [-0.4, -0.2]];
  const P = (x, y) => [200 + x * 170, 200 - y * 170];
  let g = '';
  for (const [x, y] of groups) {
    let px = x; let py = y;
    const path = [P(px, py)];
    for (let k = 0; k < 6; k++) { px += (r() - 0.35) * 0.09; py += (r() - 0.25) * 0.08; path.push(P(px, py)); }
    g += `<polyline points="${path.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="2 4" opacity=".55"/>`;
    const [cx, cy] = path[path.length - 1];
    const share = 0.25 + r() * 0.55;
    const a = share * Math.PI * 2;
    const ex = cx + 14 * Math.sin(a); const ey = cy - 14 * Math.cos(a);
    const mood = r() > 0.45 ? GREEN : RED;
    g += `<circle cx="${cx}" cy="${cy}" r="18" fill="none" stroke="${mood}" stroke-width="3" opacity=".8"/>
      <circle cx="${cx}" cy="${cy}" r="14" fill="${PAPER}" stroke="${INK}" stroke-width="2"/>
      <path d="M${cx} ${cy} L${cx} ${cy - 14} A14 14 0 ${share > 0.5 ? 1 : 0} 1 ${ex.toFixed(1)} ${ey.toFixed(1)} Z" fill="${INK}"/>`;
  }
  const [ox, oy] = P(0.42, 0.18); const [gx, gy] = P(-0.08, -0.12); const [lx, ly] = P(0.12, 0.05);
  return el(`<svg class="map" viewBox="0 0 400 400" width="${size}" height="${size}">
    <rect width="400" height="400" fill="${PAPER}"/>
    <rect x="24" y="24" width="352" height="352" fill="none" stroke="${INK}" stroke-width="3"/>
    ${[1, 2, 3, 5, 6, 7].map((i) => `<line x1="${24 + i * 44}" y1="24" x2="${24 + i * 44}" y2="376" stroke="${PAPER_3}" stroke-width="1.5"/><line x1="24" y1="${24 + i * 44}" x2="376" y2="${24 + i * 44}" stroke="${PAPER_3}" stroke-width="1.5"/>`).join('')}
    <line x1="200" y1="24" x2="200" y2="376" stroke="${INK}" stroke-width="2" stroke-dasharray="6 5" opacity=".6"/>
    <line x1="24" y1="200" x2="376" y2="200" stroke="${INK}" stroke-width="2" stroke-dasharray="6 5" opacity=".6"/>
    ${g}
    <path d="M${ox} ${oy - 15} l15 15 l-15 15 l-15 -15 z" fill="${GREEN}" stroke="${INK}" stroke-width="2"/>
    <rect x="${gx - 13}" y="${gy - 13}" width="26" height="26" fill="${RED}" stroke="${INK}" stroke-width="2"/>
    <circle cx="${lx}" cy="${ly}" r="10" fill="none" stroke="${OCHRE}" stroke-width="4"/>
    <path d="M${lx - 90} ${ly + 70} Q${lx - 40} ${ly + 40} ${lx - 12} ${ly + 8}" fill="none" stroke="${OCHRE}" stroke-width="3" stroke-dasharray="3 5"/>
  </svg>`);
}

/** The press: two great rollers across the top, the web of paper running between them. */
export function press({ width, height, y = 0 }) {
  const R = height * 0.5;
  return el(`<svg class="press" viewBox="0 0 ${width} ${height + 40}" width="${width}" height="${height + 40}" style="top:${y}px">
    <defs>
      <linearGradient id="steel" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0b0a09"/><stop offset=".28" stop-color="#3a352f"/><stop offset=".42" stop-color="#8a8173"/>
        <stop offset=".5" stop-color="#3a352f"/><stop offset=".8" stop-color="#14120f"/><stop offset="1" stop-color="#050404"/>
      </linearGradient>
      <linearGradient id="inked" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#050404"/><stop offset=".35" stop-color="#1c1a17"/><stop offset=".47" stop-color="#5b544b"/>
        <stop offset=".55" stop-color="#1c1a17"/><stop offset="1" stop-color="#050404"/>
      </linearGradient>
      <pattern id="knurl" width="14" height="${height}" patternUnits="userSpaceOnUse"><rect width="14" height="${height}" fill="none"/><line x1="7" y1="0" x2="7" y2="${height}" stroke="#000" stroke-width="1.2" opacity=".35"/></pattern>
    </defs>
    <rect x="0" y="${R * 0.15}" width="${width}" height="${R * 1.7}" fill="url(#inked)"/>
    <rect x="0" y="${R * 0.15}" width="${width}" height="${R * 1.7}" fill="url(#knurl)"/>
    <rect x="0" y="${R * 1.78}" width="${width}" height="${R * 0.55}" fill="url(#steel)"/>
    <rect x="0" y="${R * 1.74}" width="${width}" height="6" fill="#000" opacity=".6"/>
    <rect x="0" y="${height + 2}" width="${width}" height="38" fill="#000" opacity=".35" filter="blur(8px)"/>
  </svg>`);
}

/** Ink: a splash of drops, seeded. */
export function splash({ size, seed = 5, colour = INK }) {
  const r = rng(seed);
  let out = `<circle cx="100" cy="100" r="${30 + r() * 12}"/>`;
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2; const d = 36 + r() * 62; const rad = 1.5 + r() * (d < 60 ? 12 : 6);
    out += `<circle cx="${(100 + d * Math.cos(a)).toFixed(1)}" cy="${(100 + d * Math.sin(a)).toFixed(1)}" r="${rad.toFixed(1)}"/>`;
    if (r() > 0.6) {
      const d2 = d * 0.6;
      out += `<path d="M${(100 + 30 * Math.cos(a)).toFixed(1)} ${(100 + 30 * Math.sin(a)).toFixed(1)} L${(100 + d2 * Math.cos(a)).toFixed(1)} ${(100 + d2 * Math.sin(a)).toFixed(1)}" stroke="${colour}" stroke-width="${(3 + r() * 6).toFixed(1)}" stroke-linecap="round"/>`;
    }
  }
  return el(`<svg class="splash" viewBox="0 0 200 200" width="${size}" height="${size}"><g fill="${colour}">${out}</g></svg>`);
}

/** A red editing pencil. */
export function pencil({ length }) {
  return el(`<svg class="pencil" viewBox="0 0 400 40" width="${length}" height="${length / 10}">
    <path d="M0 20 L40 8 L40 32 Z" fill="#e3c9a0"/><path d="M0 20 L14 16 L14 24 Z" fill="${RED}"/>
    <rect x="40" y="8" width="320" height="24" fill="${RED}"/><rect x="40" y="8" width="320" height="8" fill="#c8453a"/>
    <rect x="360" y="7" width="22" height="26" fill="#b9b0a0"/><rect x="382" y="8" width="18" height="24" rx="4" fill="#d98c86"/>
  </svg>`);
}

/** A stack of folded papers, seen from the side: edges of newsprint. */
export function stack({ width, sheets = 14 }) {
  let out = '';
  for (let i = 0; i < sheets; i++) {
    const y = 10 + i * 9;
    out += `<path d="M${6 + (i % 3) * 3} ${y} h${width - 20} q8 4 0 8 h-${width - 20} z" fill="${i % 2 ? PAPER : PAPER_2}" stroke="#8d8270" stroke-width="1"/>`;
  }
  return el(`<svg class="stack" viewBox="0 0 ${width} ${20 + sheets * 9}" width="${width}" height="${20 + sheets * 9}">${out}</svg>`);
}

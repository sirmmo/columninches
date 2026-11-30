// The opinion map: an engraved chart of the world's two axes with the reader groups (and where
// they have been), the parties, the owner's line, the government's line and the page being laid
// out. It draws an outlet's view (engine.view) of the world (engine.world).

const NS = 'http://www.w3.org/2000/svg';
const S = 300;          // the chart's size in SVG units
const M = 22;           // margin for the axis labels

const X = (e) => M + ((e + 1) / 2) * (S - 2 * M);
const Y = (s) => M + ((1 - s) / 2) * (S - 2 * M);   // the second axis's high end at the top

function el(name, attrs = {}, text) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
}

/**
 * Draws the map into an <svg>: `st` an outlet's view of the game (engine.view), `world` the
 * engine's world, `opts.lean` the page's current lean (or null), `opts.trails` how many past days
 * of each group's path to show.
 */
export function drawMap(svg, st, world, opts = {}) {
  const trails = opts.trails ?? 6;
  const [ax, ay] = world.axes;
  const ex = ax.id; const sy = ay.id;
  const GROUPS = world.groups; const GROUP_IDS = world.groupIds; const PARTIES = world.parties; const PARTY_IDS = world.partyIds;
  svg.setAttribute('viewBox', `0 0 ${S} ${S}`);
  svg.replaceChildren();
  svg.append(el('rect', { x: 0, y: 0, width: S, height: S, class: 'map-bg' }));
  // The grid, like a surveyor's chart.
  for (let i = -1; i <= 1.0001; i += 0.25) {
    const cls = Math.abs(i) < 0.01 ? 'map-axis' : 'map-grid';
    svg.append(el('line', { x1: X(i), y1: Y(-1), x2: X(i), y2: Y(1), class: cls }));
    svg.append(el('line', { x1: X(-1), y1: Y(i), x2: X(1), y2: Y(i), class: cls }));
  }
  svg.append(el('rect', { x: X(-1), y: Y(1), width: X(1) - X(-1), height: Y(-1) - Y(1), class: 'map-frame' }));
  svg.append(el('text', { x: X(-1), y: S / 2 - 4, class: 'map-label', 'text-anchor': 'start' }, ''));
  const short = (end) => end.short || end.label.toUpperCase();
  svg.append(el('text', { x: 4, y: S / 2 + 4, class: 'map-label vert', transform: `rotate(-90 9 ${S / 2})`, 'text-anchor': 'middle' }, short(ax.low)));
  svg.append(el('text', { x: S - 9, y: S / 2, class: 'map-label', transform: `rotate(90 ${S - 9} ${S / 2})`, 'text-anchor': 'middle' }, short(ax.high)));
  svg.append(el('text', { x: S / 2, y: 14, class: 'map-label', 'text-anchor': 'middle' }, short(ay.high)));
  svg.append(el('text', { x: S / 2, y: S - 6, class: 'map-label', 'text-anchor': 'middle' }, short(ay.low)));

  // Parties: small lettered seals in their corners.
  for (const p of PARTY_IDS) {
    const { pos, name, colour } = PARTIES[p];
    const inGov = st.gov.kind !== 'junta' && st.gov.parties.includes(p);
    const g = el('g', { class: `map-party${inGov ? ' in-gov' : ''}`, transform: `translate(${X(pos[ex])} ${Y(pos[sy])})` });
    g.append(el('title', {}, `${name}${inGov ? ' (in government)' : ''}`));
    g.append(el('rect', { x: -8, y: -8, width: 16, height: 16, rx: 2, fill: colour }));
    g.append(el('text', { x: 0, y: 4, 'text-anchor': 'middle' }, name[0]));
    svg.append(g);
  }

  // The government's line (a pillar) and the owner's (a diamond), under the groups.
  const gv = st.gov.line;
  const gov = el('g', { class: 'map-gov', transform: `translate(${X(gv[ex])} ${Y(gv[sy])})` });
  gov.append(el('title', {}, "The government's line"));
  gov.append(el('path', { d: 'M-8 7 H8 M-6 7 V-4 M-2 7 V-4 M2 7 V-4 M6 7 V-4 M-8 -4 L0 -10 L8 -4 Z' }));
  gov.append(el('text', { y: -13, 'text-anchor': 'middle' }, 'GOVT'));
  svg.append(gov);
  const ol = st.owner.line;
  const own = el('g', { class: 'map-owner', transform: `translate(${X(ol[ex])} ${Y(ol[sy])})` });
  own.append(el('title', {}, "The owner's line"));
  own.append(el('path', { d: 'M0 -8 L7 0 L0 8 L-7 0 Z' }));
  own.append(el('text', { y: 19, 'text-anchor': 'middle' }, 'OWNER'));
  svg.append(own);

  // Each group's path over the last days, then the group itself.
  const hist = st.history || [];
  for (const id of GROUP_IDS) {
    const pts = hist.slice(-trails - 1).map((h) => h.groups[id]).filter(Boolean);
    pts.push(st.groups[id].pos);
    if (pts.length > 1) {
      svg.append(el('polyline', { points: pts.map((p) => `${X(p[ex]).toFixed(1)},${Y(p[sy]).toFixed(1)}`).join(' '), class: 'map-trail' }));
    }
  }
  GROUP_IDS.forEach((id, i) => {
    const g = st.groups[id];
    const r = 5 + Math.sqrt(GROUPS[id].size) * 1.6;
    // A label goes above its dot when an earlier group sits just below it.
    const crowded = GROUP_IDS.slice(0, i).some((o) => {
      const p = st.groups[o].pos;
      return Math.abs(X(p[ex]) - X(g.pos[ex])) < 26 && Y(p[sy]) - Y(g.pos[sy]) > -4 && Y(p[sy]) - Y(g.pos[sy]) < 26;
    });
    const mood = g.mood;
    const grp = el('g', { class: 'map-group', transform: `translate(${X(g.pos[ex]).toFixed(1)} ${Y(g.pos[sy]).toFixed(1)})` });
    grp.append(el('title', {}, `${GROUPS[id].name}: ${Math.round(g.reach * 100)}% read the paper; ${mood > 0.15 ? 'warm to' : mood < -0.15 ? 'angry with' : 'unmoved by'} the government`));
    grp.append(el('circle', { r, class: `map-dot${mood > 0.15 ? ' warm' : mood < -0.15 ? ' cold' : ''}` }));
    // The share of the group that reads the paper, as an inked wedge.
    const a = Math.min(0.999, g.reach) * Math.PI * 2;
    const x2 = Math.sin(a) * r; const y2 = -Math.cos(a) * r;
    grp.append(el('path', { d: `M0 0 L0 ${-r} A${r} ${r} 0 ${a > Math.PI ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`, class: 'map-reach' }));
    grp.append(el('text', { y: crowded ? -r - 3 : r + 9, 'text-anchor': 'middle', class: 'map-gname' }, GROUPS[id].short));
    svg.append(grp);
  });

  // Where today's page sits, as you lay it out.
  if (opts.lean) {
    const p = el('g', { class: 'map-page', transform: `translate(${X(opts.lean[ex])} ${Y(opts.lean[sy])})` });
    p.append(el('title', {}, "Where today's page sits"));
    p.append(el('circle', { r: 6 }));
    p.append(el('path', { d: 'M-10 0 H10 M0 -10 V10' }));
    p.append(el('text', { x: 10, y: -8 }, 'PAGE'));
    svg.append(p);
  }
}

/** A tiny compass for a slant: where it sits, against the owner's and the government's lines. */
export function miniCompass(lean, st, world) {
  const [ex, sy] = world.axisIds;
  const svg = el('svg', { viewBox: '0 0 40 40', class: 'mini', 'aria-hidden': 'true' });
  const x = (e) => 20 + e * 17;
  const y = (s) => 20 - s * 17;
  svg.append(el('rect', { x: 2, y: 2, width: 36, height: 36, class: 'mini-bg' }));
  svg.append(el('path', { d: 'M20 3 V37 M3 20 H37', class: 'mini-axis' }));
  svg.append(el('path', { d: `M${x(st.owner.line[ex])} ${y(st.owner.line[sy]) - 3.5} l3.5 3.5 l-3.5 3.5 l-3.5 -3.5 Z`, class: 'mini-owner' }));
  svg.append(el('rect', { x: x(st.gov.line[ex]) - 3, y: y(st.gov.line[sy]) - 3, width: 6, height: 6, class: 'mini-gov' }));
  svg.append(el('circle', { cx: x(lean[ex]), cy: y(lean[sy]), r: 3.6, class: 'mini-slant' }));
  return svg;
}

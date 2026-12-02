// The map of Ardesca: the country's regions (their outlines and towns from game.toml), drawn
// like an engraved survey map on newsprint, with what the paper knows of each region (current,
// greyed with its age, or never seen), where its reporter went today, unrest, and the papers'
// home towns. A region is a button: it opens its page. Also: the region's page itself.

const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs = {}, text) => {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
};
/** An outline as an SVG path: [x, y] points, an SVG path already, or a GeoJSON Polygon. */
const path = (o) => {
  if (typeof o === 'string') return o;
  const pts = Array.isArray(o) ? o : o && o.coordinates ? o.coordinates[0] : [];
  return `M${pts.map(([x, y]) => `${x} ${y}`).join(' L')} Z`;
};

/** The papers' looks: their colour and a short mark for the map and the curtains. */
export const LOOKS = {
  lantern: { colour: '#1c1a17', mark: 'L' },
  clarion: { colour: '#a3261c', mark: 'C' },
  courier: { colour: '#1f4f7a', mark: 'Co' },
  ledger: { colour: '#2f6b4f', mark: 'Le' },
  tidings: { colour: '#5a3d73', mark: 'T' },
};
export const looks = (id) => LOOKS[id] || { colour: '#1c1a17', mark: id.slice(0, 2) };

/**
 * Draws the country into an <svg>. opts: knowledge (engine.knowledge for the viewer), paper (its
 * id), homes ([{ paper, region }] of the papers in play), sold (regions its paper sells in),
 * selected (a region id), onPick(regionId), compact (smaller labels).
 */
export function drawCountry(svg, W, opts = {}) {
  const k = opts.knowledge || {};
  svg.setAttribute('viewBox', '-6 -8 112 106');
  svg.replaceChildren();
  const defs = el('defs');
  const sea = el('pattern', { id: 'sea-lines', width: 4, height: 3, patternUnits: 'userSpaceOnUse' });
  sea.append(el('path', { d: 'M0 1.5 Q1 0.6 2 1.5 T4 1.5', class: 'sea-wave' }));
  const stale = el('pattern', { id: 'stale-hatch', width: 2.2, height: 2.2, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
  stale.append(el('line', { x1: 0, y1: 0, x2: 0, y2: 2.2, class: 'stale-line' }));
  defs.append(sea, stale);
  svg.append(defs);
  svg.append(el('rect', { x: -6, y: -8, width: 112, height: 106, class: 'sea' }));
  svg.append(el('rect', { x: -6, y: -8, width: 112, height: 106, fill: 'url(#sea-lines)' }));
  // The Merrow Isles, off the south-west coast, and the neighbours beyond the map's edge.
  for (const [cx, cy, rx, ry] of [[6, 84, 3.2, 1.8], [11, 88, 2, 1.2], [3, 90, 1.4, 0.9]]) svg.append(el('ellipse', { cx, cy, rx, ry, class: 'isle' }));
  svg.append(el('text', { x: 8, y: 94.5, class: 'sea-label', 'text-anchor': 'middle' }, 'MERROW ISLES'));
  const nb = W.country.neighbours || [];
  if (nb[0]) svg.append(el('text', { x: 50, y: -3, class: 'sea-label', 'text-anchor': 'middle' }, `▲ ${nb[0].toUpperCase()}`));
  if (nb[1]) svg.append(el('text', { x: 103, y: 30, class: 'sea-label', transform: 'rotate(90 103 30)', 'text-anchor': 'middle' }, `${nb[1].toUpperCase()} ▶`));
  svg.append(el('text', { x: 22, y: 84, class: 'sea-name' }, 'Selden Sound'));
  // The coast: the country's own outline ([country] coast) if it has one, else every region's
  // outline drawn thick first, so only the outer edge shows. The regions are clipped to it.
  const regions = W.regions.filter((r) => r.outline);
  const shore = Array.isArray(W.country.coast) && W.country.coast.length > 2 ? W.country.coast : null;
  const coast = el('g', { class: 'coast' });
  if (shore) {
    const clip = el('clipPath', { id: 'land-clip' });
    clip.append(el('path', { d: path(shore) }));
    defs.append(clip);
    coast.append(el('path', { d: path(shore) }));
  } else for (const r of regions) coast.append(el('path', { d: path(r.outline) }));
  svg.append(coast);
  const land = el('g', { class: 'land', 'clip-path': shore ? 'url(#land-clip)' : null });
  for (const r of regions) {
    const kn = k[r.id] || {};
    const state = kn.home ? 'home' : kn.current ? 'current' : kn.age !== null && kn.age !== undefined ? 'stale' : 'unknown';
    const g = el('g', {
      class: `region ${state}${opts.selected === r.id ? ' selected' : ''}${(opts.sold || []).includes(r.id) ? ' sold' : ''}${kn.sent ? ' sent' : ''}`,
      role: 'button', tabindex: '0', 'data-region': r.id,
      'aria-label': `${r.name}: ${state === 'home' ? 'your home region' : state === 'current' ? 'seen today' : state === 'stale' ? `seen ${kn.age} days ago` : 'not seen yet'}${kn.sent ? ', your reporter is there' : ''}`,
    });
    g.append(el('path', { d: path(r.outline), class: 'region-fill' }));
    if (state === 'stale' || state === 'unknown') g.append(el('path', { d: path(r.outline), fill: 'url(#stale-hatch)', class: 'region-hatch' }));
    g.append(el('path', { d: path(r.outline), class: 'region-edge' }));
    if (opts.onPick) {
      g.addEventListener('click', () => opts.onPick(r.id));
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); opts.onPick(r.id); } });
    }
    land.append(g);
  }
  svg.append(land);
  // Towns, names and what is known.
  const labels = el('g', { class: 'labels' });
  for (const r of regions) {
    const kn = k[r.id] || {};
    const [x, y] = r.at;
    const g = el('g', { transform: `translate(${x} ${y})`, class: 'town' });
    g.append(el('circle', { r: r.id === W.regionIds[0] ? 1.5 : 1.05, class: 'town-dot' }));
    g.append(el('text', { y: -2.6, 'text-anchor': 'middle', class: 'town-name' }, r.name.replace(/^the /, 'The ')));
    const note = kn.home ? 'home' : kn.sent ? 'reporter here' : kn.current ? 'seen today' : kn.age !== null && kn.age !== undefined ? `seen ${kn.age} d ago` : 'unseen';
    g.append(el('text', { y: 3.9, 'text-anchor': 'middle', class: `town-note ${kn.home ? 'home' : kn.current ? 'now' : 'old'}` }, note));
    if (kn.unrest !== null && kn.unrest !== undefined && kn.unrest > 2) {
      g.append(el('text', { x: 4.6, y: 0.9, class: 'unrest', 'aria-label': 'unrest' }, kn.unrest > 5 ? '✸✸' : '✸'));
    }
    if (kn.sent) {
      // The reporter: a notebook and pencil.
      const rep = el('g', { transform: 'translate(-5.8 1.4)', class: 'reporter-mark' });
      rep.append(el('rect', { x: -1.6, y: -2, width: 3.2, height: 4, rx: 0.3 }));
      rep.append(el('path', { d: 'M-1 -1 H1 M-1 0 H1 M-1 1 H0.4' }));
      rep.append(el('path', { d: 'M1.2 2.6 L3.4 -1.8', class: 'pencil' }));
      g.append(rep);
    }
    labels.append(g);
  }
  // The papers' home towns: a small seal in each paper's colour.
  const homes = el('g', { class: 'homes' });
  const at = {};
  for (const h of opts.homes || []) {
    const r = W.regions.find((x) => x.id === h.region);
    if (!r) continue;
    const n = (at[r.id] = (at[r.id] || 0) + 1) - 1;
    const L = looks(h.paper);
    const g = el('g', { transform: `translate(${r.at[0] + 3.2 + n * 4.2} ${r.at[1] + 6.4})`, class: `seal${h.paper === opts.paper ? ' mine' : ''}` });
    g.append(el('title', {}, `${W.papers[h.paper].name} is printed here`));
    g.append(el('rect', { x: -1.9, y: -1.6, width: 3.8, height: 3.2, rx: 0.4, fill: L.colour }));
    g.append(el('text', { y: 0.9, 'text-anchor': 'middle' }, L.mark));
    homes.append(g);
  }
  svg.append(labels, homes);
  // A compass rose and the cartouche.
  const rose = el('g', { transform: 'translate(97 88)', class: 'rose' });
  rose.append(el('path', { d: 'M0 -5 L1.2 0 L0 5 L-1.2 0 Z M-5 0 L0 1.2 L5 0 L0 -1.2 Z' }));
  rose.append(el('text', { y: -6, 'text-anchor': 'middle' }, 'N'));
  svg.append(rose);
  const cart = el('g', { transform: 'translate(75 95)', class: 'cartouche' });
  cart.append(el('text', { 'text-anchor': 'middle' }, W.country.name.toUpperCase()));
  svg.append(cart);
}

/** Words for a group's position, by the world's axes ("state, order"). */
export function leans(W, pos) {
  const out = [];
  for (const a of W.axes) {
    const v = pos[a.id];
    if (v <= -0.15) out.push(a.low.label.replace(/^the /, ''));
    else if (v >= 0.15) out.push(a.high.label.replace(/^the /, ''));
  }
  return out.length ? out.join(', ') : 'the middle';
}
export const moodWord = (m) => (m > 0.15 ? ['warm to the government', 'warm'] : m < -0.15 ? ['angry with it', 'cold'] : ['unmoved', 'cool']);

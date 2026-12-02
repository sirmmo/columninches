import { copyFileSync, rmSync, mkdirSync } from 'node:fs';
// Records the preview: the title, a night's page dragged together, a slant chosen, the edition
// printed on election night, the morning after, and the opinion map the next day.
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const WORK = process.env.WORK || '/tmp/columninches-store';
const BASE = process.env.BASE || 'http://127.0.0.1:8840/';

const OUT = process.argv[2] || 'store/preview.webm';
const b = await chromium.launch();
mkdirSync(`${WORK}/vid`, { recursive: true });
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, storageState: `${WORK}/state.json`, recordVideo: { dir: `${WORK}/vid`, size: { width: 1280, height: 720 } } });
// A visible pointer (recordings have none).
await ctx.addInitScript(() => {
  // No flash of the fallback fonts: the page fades in once its own have loaded.
  const hide = document.createElement('style');
  hide.textContent = 'html{background:#231f1a} body{opacity:0;transition:opacity .35s}';
  document.documentElement.append(hide);
  addEventListener('load', () => document.fonts.ready.then(() => setTimeout(() => { document.body.style.opacity = '1'; }, 50)));
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div');
    c.innerHTML = '<svg width="30" height="30" viewBox="0 0 30 30"><path d="M3 2 L3 24 L9 18 L13 27 L17 25 L13 16 L21 16 Z" fill="#fff" stroke="#111" stroke-width="2" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: 'fixed', left: '-40px', top: '-40px', zIndex: 2147483647, pointerEvents: 'none', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.5))' });
    document.body.append(c);
    const at = (e) => { if (e.clientX || e.clientY) { c.style.left = `${e.clientX - 3}px`; c.style.top = `${e.clientY - 2}px`; } };
    for (const t of ['mousemove', 'pointermove', 'dragover', 'drag']) addEventListener(t, at, true);
  });
});
const page = await ctx.newPage();
const t0 = Date.now();
const mark = (what) => console.log(((Date.now() - t0) / 1000).toFixed(1), what);
const center = async (sel) => { const r = await page.locator(sel).first().boundingBox(); return [r.x + r.width / 2, r.y + Math.min(r.height / 2, 60)]; };
const glide = async (sel, steps = 14) => { const [x, y] = await center(sel); await page.mouse.move(x, y, { steps }); };
const drag = async (from, to) => {
  await glide(from, 10);
  await page.mouse.down();
  const [x, y] = await center(to);
  await page.mouse.move(x, y, { steps: 22 });
  await page.mouse.up();
  await page.waitForTimeout(220);
};
await page.goto(`${BASE}?relay=off`);
await page.waitForFunction(() => window.__columninches?.engine && window.openachievements);
await page.evaluate(() => window.openachievements.ready);
await page.mouse.move(640, 600);
mark('title');
await page.waitForTimeout(700);
await glide('#btn-continue', 16);
await page.waitForTimeout(250);
await page.click('#btn-continue');
await page.waitForSelector('#app:not([hidden])');
mark('newsroom');
await page.waitForTimeout(500);
const order = await page.evaluate(() => [...document.querySelectorAll('#wire-list li')].map((li) => li.dataset.story));
await drag(`#wire-list li[data-story="${order[0]}"]`, '.slot[data-slot="lead"]');
await drag(`#wire-list li[data-story="${order[1]}"]`, '.slot[data-slot="col1"]');
await drag(`#wire-list li[data-story="${order[2]}"]`, '.slot[data-slot="col2"]');
mark('three dragged');
// The briefs, quickly: tap a story, tap a slot.
for (const [i, slot] of [[3, 'b1'], [4, 'b2'], [5, 'b3'], [6, 'b4']]) {
  await glide(`#wire-list li[data-story="${order[i]}"]`, 6);
  await page.click(`#wire-list li[data-story="${order[i]}"]`);
  await glide(`.slot[data-slot="${slot}"]`, 6);
  await page.click(`.slot[data-slot="${slot}"]`);
}
mark('page full');
// The lead's slant: look at the choices, keep it straight on election night.
await glide('.slot[data-slot="lead"] .slant-btn', 10);
await page.click('.slot[data-slot="lead"] .slant-btn');
await page.waitForSelector('#picker:not([hidden])');
const picks = await page.locator('#picker-list .slant-pick').count();
for (let i = picks - 1; i >= 1; i--) { await glide(`#picker-list li:nth-child(${i + 1}) .slant-pick`, 6); await page.waitForTimeout(260); }
await glide('#picker-list li:nth-child(1) .slant-pick', 6);
await page.waitForTimeout(250);
await page.click('#picker-list li:nth-child(1) .slant-pick');
mark('slant chosen');
await page.waitForTimeout(400);
await glide('#btn-print', 14);
await page.waitForTimeout(200);
await page.click('#btn-print');
await page.waitForSelector('#report:not([hidden])');
mark('printed');
await page.mouse.move(1000, 690, { steps: 10 });
await page.waitForTimeout(3800);
await glide('#btn-next', 14);
await page.click('#btn-next');
await page.waitForSelector('#report', { state: 'hidden' });
mark('next day');
await glide('#map', 18);
await page.waitForTimeout(2200);
await glide('#btn-menu', 14);
await page.click('#btn-menu');
await page.waitForTimeout(500);
await glide('#m-ach', 10);
await page.click('#m-ach');
await page.waitForSelector('.oa-panel');
await page.mouse.move(640, 500, { steps: 10 });
await page.waitForTimeout(1200);
await page.mouse.wheel(0, 380);
await page.waitForTimeout(2000);
mark('end');
const video = page.video();
await ctx.close();
copyFileSync(await video.path(), OUT);
rmSync(await video.path());
console.log(OUT);
await b.close();

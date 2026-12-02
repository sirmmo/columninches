const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const WORK = process.env.WORK || '/tmp/columninches-store';
const BASE = process.env.BASE || 'http://127.0.0.1:8840/';
const OUT = process.argv[2] || 'store';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5, storageState: `${WORK}/state.json` });
const page = await ctx.newPage();
await page.goto(`${BASE}?relay=off`);
await page.waitForFunction(() => window.__columninches?.engine && window.openachievements);
await page.evaluate(() => document.fonts.ready);
await page.click('#btn-continue');
await page.waitForSelector('#app:not([hidden])');
// A page with some colour: the lead straight, the rest with a mix of slants.
await page.evaluate(() => {
  const g = window.__columninches;
  const wire = [...g.view.wire].sort((a, b) => b.importance - a.importance);
  g.engine.world.slots.forEach((slot, i) => {
    const s = wire[i]; if (!s) return;
    const ok = s.slants.filter((x) => !g.engine.blocked(g.state, x));
    const k = i === 0 ? ok[0] : ok[Math.min(ok.length - 1, i % 3)];
    g.place(slot.id, s.id, k.id);
  });
});
await page.evaluate(() => { scrollTo(0, 0); document.querySelectorAll('#page-col, #desk, #wire').forEach((e) => { e.scrollTop = 0; }); });
await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/screenshot-1-newsroom.png` });
await page.click('.slot[data-slot="col1"] .slant-btn');
await page.waitForSelector('#picker:not([hidden])');
await page.hover('#picker-list li:nth-child(2) .slant-pick');
await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/screenshot-2-slant.png` });
await page.keyboard.press('Escape');
await page.click('#btn-print');
await page.waitForSelector('#report:not([hidden])');
await page.waitForTimeout(5200);   // the toasts go
await page.screenshot({ path: `${OUT}/screenshot-3-election.png` });
// To the end of the month, briskly.
await page.click('#btn-next');
await page.waitForSelector('#report', { state: 'hidden' });
for (let day = 11; day <= 30; day++) {
  await page.evaluate(() => {
    const g = window.__columninches;
    const wire = [...g.view.wire].sort((a, b) => b.importance - a.importance);
    g.engine.world.slots.forEach((slot, i) => {
      const s = wire[i]; if (!s) return;
      const ok = s.slants.filter((x) => !g.engine.blocked(g.state, x) && x.spin <= 0.35);
      const k = ok.reduce((a, b) => (g.engine.leanOf(g.state, b).econ > g.engine.leanOf(g.state, a).econ ? b : a), ok[0]);
      if (k) g.place(slot.id, s.id, k.id);
    });
  });
  page.once('dialog', (d) => d.accept());
  await page.click('#btn-print');
  await page.waitForSelector('#report:not([hidden])');
  await page.click('#btn-next');
  if (await page.evaluate(() => !document.querySelector('#end').hidden)) break;
  await page.waitForSelector('#report', { state: 'hidden' });
}
await page.waitForSelector('#end:not([hidden])');
await page.waitForTimeout(5500);
await page.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0); document.querySelector('#end').scrollTop = 0; });
await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/screenshot-4-ending.png` });
console.log(await page.evaluate(() => window.openachievements.view().filter((a) => a.unlocked).map((a) => a.id).join(' ')));
await b.close();

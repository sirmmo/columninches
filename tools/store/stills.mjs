// The store's screenshots, step 3 of 3 (after tools/store/prep.mjs): from the morning of election
// day, a reporter's trip with the map of Ardesca, the region's page, a slant chosen, the morning
// after the election and the final edition; then a game together on one device for the other
// papers' front pages. 1280 × 720 at 1.5×, into store/ (or the folder given).
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const WORK = process.env.WORK || '/tmp/columninches-store';
const BASE = process.env.BASE || 'http://127.0.0.1:8840/';
const OUT = process.argv[2] || 'store';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5, storageState: `${WORK}/state.json` });
const page = await ctx.newPage();
const settle = async (ms = 450) => {
  await page.evaluate(() => { document.activeElement?.blur(); });
  await page.waitForTimeout(ms);
};
await page.goto(`${BASE}?relay=off`);
await page.waitForFunction(() => window.__columninches?.engine && window.__columninches?.together && window.openachievements);
await page.evaluate(() => document.fonts.ready);
await page.click('#btn-continue');
await page.waitForSelector('#app:not([hidden])');
// The reporter goes to Kessick; the trip's exclusive leads the page, the map of Ardesca beside it.
await page.evaluate(() => window.__columninches.send('kessick'));
await page.waitForFunction(() => window.__columninches.view.sent.length === 1);
await page.waitForTimeout(700);
if (await page.isVisible('#leak')) await page.click('#leak .choices .btn:last-child');
await page.evaluate(() => {
  const g = window.__columninches;
  const v = g.view;
  const wire = [...v.wire].sort((a, b) => (v.scoops[b.id] ? 1 : 0) - (v.scoops[a.id] ? 1 : 0) || b.importance - a.importance);
  g.engine.world.slots.forEach((slot, i) => {
    const s = wire[i]; if (!s) return;
    const ok = s.slants.filter((x) => !g.engine.blocked(g.state, x));
    const k = i === 0 ? ok[0] : ok[Math.min(ok.length - 1, i % 3)];
    g.place(slot.id, s.id, k.id);
  });
});
await page.click('.side-tabs button[data-view=country]');
await page.evaluate(() => { scrollTo(0, 0); document.querySelectorAll('#page-col, #desk, #wire, #wire-list').forEach((e) => { e.scrollTop = 0; }); });
await page.waitForTimeout(5600);   // the toasts go
await settle();
await page.screenshot({ path: `${OUT}/screenshot-1-newsroom.png` });
await page.click('#country [data-region=kessick]');
await page.waitForSelector('#region:not([hidden])');
await settle();
await page.screenshot({ path: `${OUT}/screenshot-2-region.png` });
await page.click('#region .close');
await page.click('.slot[data-slot="col1"] .slant-btn');
await page.waitForSelector('#picker:not([hidden])');
await page.hover('#picker-list li:nth-child(2) .slant-pick');
await settle(300);
await page.screenshot({ path: `${OUT}/screenshot-3-slant.png` });
await page.keyboard.press('Escape');
await page.click('#btn-print');
await page.waitForSelector('#report:not([hidden])');
await page.waitForTimeout(5200);   // the toasts go
await page.screenshot({ path: `${OUT}/screenshot-4-election.png` });
// To the end of the month, briskly, a reporter out every morning.
await page.click('#btn-next');
await page.waitForSelector('#report', { state: 'hidden' });
const regions = ['lisle', 'saltreach', 'fennick', 'oldwater', 'hallow-vale', 'the-marrows', 'port-selden', 'kessick'];
for (let day = 11; day <= 30; day++) {
  await page.evaluate((r) => window.__columninches.send(r), regions[day % regions.length]);
  await page.waitForTimeout(600);
  if (await page.isVisible('#leak')) await page.click('#leak .choices .btn:last-child');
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
await page.screenshot({ path: `${OUT}/screenshot-6-ending.png` });
console.log(await page.evaluate(() => window.openachievements.view().filter((a) => a.unlocked).map((a) => a.id).join(' ')));

// Playing together on this device: three papers, two days, then the Lantern's morning.
await page.click('#btn-again');
await page.click('#btn-together');
await page.waitForSelector('#together:not([hidden])');
await page.selectOption('[data-paper=courier] select', 'computer');
await page.fill('#t-seed', 'store-together');
await page.click('#t-local');
for (let turn = 0; turn < 4; turn++) {
  await page.waitForSelector('#curtain:not([hidden])');
  await page.click('#curtain-go');
  await page.waitForSelector('#app:not([hidden])');
  if (await page.isVisible('#report')) await page.click('#btn-next');
  const seat = await page.evaluate(() => window.__columninches.mode.seat);
  await page.evaluate((r) => window.__columninches.send(r), seat === 'lantern' ? 'kessick' : turn < 2 ? 'kessick' : 'saltreach');
  await page.waitForTimeout(700);
  if (await page.isVisible('#leak')) await page.click('#leak .choices .btn:first-child');
  await page.evaluate((spun) => {
    const g = window.__columninches;
    const v = g.view;
    const wire = [...v.wire].sort((a, b) => (v.scoops[b.id] ? 1 : 0) - (v.scoops[a.id] ? 1 : 0) || b.importance - a.importance);
    g.engine.world.slots.forEach((slot, i) => {
      const s = wire[i]; if (!s) return;
      const ok = s.slants.filter((x) => !g.engine.blocked(g.state, x, v.seat));
      const k = spun ? ok.reduce((a, b) => (Math.abs(b.gov) > Math.abs(a.gov) ? b : a)) : ok[0];
      g.place(slot.id, s.id, k.id);
    });
  }, seat === 'clarion');
  await page.click('#btn-print');
}
await page.waitForSelector('#curtain:not([hidden])');
await page.click('#curtain-go');
await page.waitForSelector('#report:not([hidden])');
await page.click('#btn-rivals');
await page.waitForSelector('#papers:not([hidden])');
await page.waitForTimeout(5600);
await settle();
await page.screenshot({ path: `${OUT}/screenshot-5-rivals.png` });
await b.close();

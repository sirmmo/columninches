import { mkdirSync } from 'node:fs';
// The store's preview video and screenshots, step 1 of 3: plays Column Inches to the morning of
// day 10 (election day) and keeps the browser's state (the save, the achievements) in $WORK.
// Then tools/store/video.mjs records store/preview.webm and tools/store/stills.mjs takes the
// screenshots, both from that state. With the game served at $BASE (http://127.0.0.1:8840/):
//   docker run --rm --network host -v $PWD:/w -w /w mcr.microsoft.com/playwright:v1.49.1-noble sh -c \
//     'npm i --no-save playwright@1.49.1 >/dev/null && node tools/store/prep.mjs && node tools/store/video.mjs && node tools/store/stills.mjs'
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const WORK = process.env.WORK || '/tmp/columninches-store';
const BASE = process.env.BASE || 'http://127.0.0.1:8840/';
const b = await chromium.launch();
mkdirSync(WORK, { recursive: true });
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
await page.goto(`${BASE}?relay=off&seed=${process.argv[2] || 'galley-4471'}`);
await page.waitForFunction(() => window.__columninches?.engine && window.openachievements);
await page.click('#btn-new');
await page.waitForSelector('#app:not([hidden])');
for (let day = 1; day < 10; day++) {
  await page.evaluate(() => {
    const g = window.__columninches;
    const W = g.engine.world;
    const d = (a, b) => Math.hypot(...W.axisIds.map((x) => a[x] - b[x]));
    const wire = [...g.view.wire].sort((a, b) => b.importance - a.importance);
    W.slots.forEach((slot, i) => {
      const s = wire[i]; if (!s) return;
      const ok = s.slants.filter((x) => !g.engine.blocked(g.state, x) && x.spin <= 0.4);
      // Lean toward the market and liberty: the map should travel.
      const k = ok.reduce((a, b) => (g.engine.leanOf(g.state, b).econ - g.engine.leanOf(g.state, b).soc * 0.5 - b.spin > g.engine.leanOf(g.state, a).econ - g.engine.leanOf(g.state, a).soc * 0.5 - a.spin ? b : a));
      g.place(slot.id, s.id, k.id);
    });
  });
  await page.click('#btn-print');
  await page.waitForSelector('#report:not([hidden])');
  if (await page.evaluate(() => window.__columninches.state.phase === 'over')) throw new Error('over');
  await page.click('#btn-next');
  await page.waitForSelector('#report', { state: 'hidden' });
}
const v = await page.evaluate(() => ({ day: window.__columninches.state.day, cred: window.__columninches.view.cred, favour: window.__columninches.view.owner.favor, next: window.__columninches.view.nextElection }));
console.log(JSON.stringify(v));
await page.click('#btn-menu'); await page.click('#m-title');
await ctx.storageState({ path: `${WORK}/state.json` });
await b.close();

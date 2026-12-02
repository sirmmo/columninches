// Renders Column Inches' art with Playwright (Chromium): the achievement icons
// (art/achievements/icons.mjs → art/achievements/<slug>.svg and icons/achievements/<slug>.png,
// 256 × 256) and the store art (art/store/*.html → store/cover.png 1920 × 1080,
// store/itch-cover.png 630 × 500), and the same stamps as Badge Collector badges
// (art/badges/columninches-<slug>.svg, copied to Badge Collector's static/img/badges/). It needs
// the game served over HTTP (for the fonts):
//
//   python3 -m http.server 8840 --bind 127.0.0.1 &
//   docker run --rm --network host -v $PWD:/w -w /w mcr.microsoft.com/playwright:v1.49.1-noble \
//     sh -c 'npm i --no-save playwright@1.49.1 >/dev/null && node tools/render-art.mjs http://127.0.0.1:8840/ [icons|store]'
//
// PLAYWRIGHT=<path to playwright's index.mjs> uses a copy installed elsewhere.
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { ICONS, iconSvg, badgeSvg } from '../art/achievements/icons.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const base = process.argv[2] || 'http://127.0.0.1:8840/';
const what = process.argv[3] || 'all';
const browser = await chromium.launch();

if (what === 'all' || what === 'icons') {
  mkdirSync('icons/achievements', { recursive: true });
  const page = await browser.newPage({ viewport: { width: 256, height: 256 } });
  for (const icon of ICONS) {
    writeFileSync(`art/achievements/${icon.slug}.svg`, iconSvg(icon));
    await page.goto(new URL(`art/achievements/${icon.slug}.svg`, base).href);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(100);
    await page.screenshot({ path: `icons/achievements/${icon.slug}.png`, clip: { x: 0, y: 0, width: 256, height: 256 } });
    console.log(`icons/achievements/${icon.slug}.png`);
  }
  await page.close();
  // The same stamps as Badge Collector badges (art/badges/<badge id>.svg, for static/img/badges/).
  mkdirSync('art/badges', { recursive: true });
  const titles = Object.fromEntries(JSON.parse(readFileSync('achievements.json', 'utf8')).achievements.map((a) => [a.id, a.title]));
  for (const icon of ICONS) writeFileSync(`art/badges/columninches-${icon.slug}.svg`, badgeSvg(icon, titles[icon.id]));
}

if (what === 'all' || what === 'store') {
  mkdirSync('store', { recursive: true });
  for (const [src, out, width, height] of [['art/store/cover.html', 'store/cover.png', 1920, 1080], ['art/store/itch-cover.html', 'store/itch-cover.png', 630, 500]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(new URL(src, base).href);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => window.ready !== false);
    await page.waitForTimeout(300);
    await page.screenshot({ path: out, clip: { x: 0, y: 0, width, height } });
    console.log(out);
    await page.close();
  }
}

await browser.close();

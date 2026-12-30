/**
 * Render A/B/C/D hit-reaction frame strips at 3× zoom for v0.2.26.
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUT = path.join('artifacts', 'v0226');
const W = 1280;
const H = 720;

async function captureStrip(page, snapshot, name, frames = 14) {
  const tiles = [];
  for (let f = 0; f < frames; f++) {
    await page.goto(
      `http://127.0.0.1:4173/?snapshot=${snapshot}&frame=${f}`,
      { waitUntil: 'networkidle' },
    );
    const buf = await page.screenshot({ type: 'png' });
    tiles.push(buf);
  }
  await writeFile(path.join(OUT, `${name}-meta.json`), JSON.stringify({ snapshot, frames }, null, 2));
  await writeFile(path.join(OUT, `${name}.raw.png`), tiles[0]);
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await captureStrip(page, 'v026-light-hit', 'v026-light-hit');
  await captureStrip(page, 'v026-knockback', 'v026-knockback', 18);
  await captureStrip(page, 'v026-death', 'v026-death', 26);
  await captureStrip(page, 'v026-hero-hurt', 'v026-hero-hurt', 20);
  await browser.close();
  console.log('wrote strips under', OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
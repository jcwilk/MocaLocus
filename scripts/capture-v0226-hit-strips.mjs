/**
 * v0.2.26 hit-reaction frame strips (3× zoom viewport).
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUT = path.join('artifacts', 'v0226');
const W = 1280;
const H = 720;

const STRIPS = [
  { snapshot: 'v026-imp-weak', name: 'imp-weak', frames: 14 },
  { snapshot: 'v026-imp-full', name: 'imp-full', frames: 18 },
  { snapshot: 'v026-imp-death', name: 'imp-death', frames: 26 },
  { snapshot: 'v026-hero-slam', name: 'hero-slam', frames: 20 },
  { snapshot: 'v026-boss-hit', name: 'boss-hit', frames: 14 },
  { snapshot: 'v026-companion-slam', name: 'companion-slam', frames: 20 },
];

async function captureStrip(page, snapshot, name, frames) {
  for (let f = 0; f < frames; f++) {
    await page.goto(
      `http://127.0.0.1:4173/?snapshot=${snapshot}&frame=${f}`,
      { waitUntil: 'networkidle' },
    );
    const buf = await page.screenshot({ type: 'png' });
    await writeFile(path.join(OUT, `${name}-f${String(f).padStart(2, '0')}.png`), buf);
  }
  await writeFile(
    path.join(OUT, `${name}-meta.json`),
    JSON.stringify({ snapshot, frames }, null, 2),
  );
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  for (const s of STRIPS) {
    await captureStrip(page, s.snapshot, s.name, s.frames);
  }
  await browser.close();
  console.log('wrote strips under', OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
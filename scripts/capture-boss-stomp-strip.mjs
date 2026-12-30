import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const BASE = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';
const OUT = '/opt/cursor/artifacts/boss-stomp-strip-v0225';

const FRAMES = [
  { label: 'crouch', state: 'stompWindup', t: 0.12 },
  { label: 'rise', state: 'stompWindup', t: 0.45 },
  { label: 'hold+ring', state: 'stompWindup', t: 0.92 },
  { label: 'land', state: 'stompStrike', t: 0.98 },
  { label: 'recover', state: 'stompRecover', t: 0.35 },
];

async function waitPreview(page, tries = 30) {
  for (let i = 0; i < tries; i++) {
    try {
      await page.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle', timeout: 5000 });
      await page.waitForFunction(() => window.__RWU__, null, { timeout: 3000 });
      return;
    } catch {
      await page.waitForTimeout(500);
    }
  }
  throw new Error('preview not ready');
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 720, height: 640 },
  deviceScaleFactor: 2,
});
await waitPreview(page);
await page.evaluate(() => {
  window.__RWU__.restart();
  const s = window.__RWU__.state;
  s.phase = 'playing';
  s.paused = false;
  for (const imp of s.imps) {
    imp.alive = false;
    imp.hp = 0;
  }
  s.boss.alive = true;
  s.boss.x = 480;
  s.boss.y = 380;
  s.hero.alive = true;
  s.hero.x = 540;
  s.hero.y = 380;
  s.nextWindupAt = 1e6;
  s.nextQuickSweepAt = 1e6;
});
await page.waitForTimeout(400);

const cells = [];
const labels = [];
for (const frame of FRAMES) {
  await page.evaluate((f) => {
    const s = window.__RWU__.state;
    const b = s.boss;
    s.hero.x = b.x + 48;
    s.hero.y = b.y;
    b.state = f.state;
    b.stompPhaseT = f.t;
    b.stompPhaseTotal = 0.6;
    b.stompTimer = 0.6 * (1 - f.t);
  }, frame);
  await page.waitForTimeout(280);
  const clip = await page.evaluate(() => {
    const L = window.__RWU__.layout.arena;
    return {
      x: Math.round(L.x + L.w * 0.34),
      y: Math.round(L.y + L.h * 0.4),
      width: Math.round(L.w * 0.32),
      height: Math.round(L.h * 0.24),
    };
  });
  const tmp = path.join(OUT, `_cell_${frame.label}.png`);
  await page.screenshot({ path: tmp, type: 'png', clip });
  cells.push(tmp);
  labels.push(frame.label);
}

const imgs = cells.map((p) => `data:image/png;base64,${readFileSync(p).toString('base64')}`);
const html = `<!DOCTYPE html><html><head><style>
  body{margin:0;background:#111;color:#eee;font:13px sans-serif}
  h1{font-size:15px;padding:10px;margin:0}
  .row{display:flex;gap:6px;padding:8px;overflow-x:auto}
  .cell{flex:0 0 auto;text-align:center;background:#1c1c24;padding:6px;border-radius:4px}
  img{height:min(36vh,360px);width:auto;image-rendering:pixelated;display:block;margin:0 auto}
  </style></head><body><h1>Boss close stomp (pose keyframes, 3× zoom)</h1><div class="row">${imgs
    .map((src, i) => `<div class="cell"><div>${labels[i]}</div><img src="${src}"/></div>`)
    .join('')}</div></body></html>`;
const htmlPath = '/tmp/boss-stomp-strip.html';
writeFileSync(htmlPath, html);
await page.goto(`file://${htmlPath}`, { waitUntil: 'load' });
await page.waitForTimeout(200);
await page.screenshot({
  path: path.join(OUT, 'boss-close-stomp-strip-3x.png'),
  type: 'png',
  fullPage: true,
});
await browser.close();
console.log('wrote', path.join(OUT, 'boss-close-stomp-strip-3x.png'));
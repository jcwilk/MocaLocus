import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const BASE = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';
const OUT = '/opt/cursor/artifacts/mocalocus-v0212';

const SCENES = ['midfight'];

const PROFILES = [
  { tag: 'desktop_1280x720', width: 1280, height: 720, dpr: 1 },
  { tag: 'android_412x915_dpr2_625', width: 412, height: 915, dpr: 2.625 },
  { tag: 'android_915x412_dpr2_625_landscape', width: 915, height: 412, dpr: 2.625 },
];

const FACINGS = ['right', 'left', 'up', 'down'];
const WHO = ['hero', 'companion', 'imp'];
const MODES = ['idle', 'walk0', 'walk1', 'chop0', 'chop1', 'chop2'];

async function shot(page, file, snapshot) {
  await page.goto(`${BASE}/?snapshot=${snapshot}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__RWU__?.paused === false, null, { timeout: 8000 });
  await page.waitForTimeout(450);
  await page.screenshot({ path: file, type: 'png' });
  console.log('wrote', file);
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();

for (const profile of PROFILES) {
  const context = await browser.newContext({
    viewport: { width: profile.width, height: profile.height },
    deviceScaleFactor: profile.dpr,
  });
  const page = await context.newPage();
  for (const scene of SCENES) {
    await shot(page, path.join(OUT, `${profile.tag}_${scene}.png`), scene);
  }
  await context.close();
}

const portrait = await browser.newContext({
  viewport: { width: 412, height: 915 },
  deviceScaleFactor: 2.625,
});
const posePage = await portrait.newPage();
const facing = 'up';
const cells = [];
const labels = [];
for (const who of WHO) {
  for (const mode of MODES) {
    const snap = `pose-${who}-${mode}-${facing}`;
    const tmp = path.join(OUT, `_cell_${snap}.png`);
    await posePage.goto(`${BASE}/?snapshot=${snap}`, { waitUntil: 'networkidle' });
    await posePage.waitForFunction(() => window.__RWU__?.paused === false, null, { timeout: 8000 });
    await posePage.waitForTimeout(350);
    const layout = await posePage.evaluate(() => window.__RWU__?.layout?.arena ?? { x: 0, y: 100, w: 412, h: 700 });
    const clip = {
      x: Math.round(layout.x + layout.w * 0.28),
      y: Math.round(layout.y + layout.h * 0.38),
      width: Math.round(layout.w * 0.44),
      height: Math.round(Math.max(220, layout.h * 0.22)),
    };
    await posePage.screenshot({ path: tmp, type: 'png', clip });
    cells.push(tmp);
    labels.push(`${who} ${mode}`);
  }
}
const imgs = cells.map((p) => `data:image/png;base64,${readFileSync(p).toString('base64')}`);
const html = `<!DOCTYPE html><html><head><style>
  body{margin:0;background:#1a1a22;color:#ddd;font:12px sans-serif}
  h1{font-size:16px;padding:8px;margin:0}
  .grid{display:grid;grid-template-columns:repeat(6,1fr);grid-template-rows:repeat(3,1fr);gap:4px;height:calc(100vh - 36px);padding:6px;box-sizing:border-box}
  .cell{display:flex;flex-direction:column;align-items:center;justify-content:center;background:#252530}
  img{height:min(32vh,300px);width:auto;object-fit:contain;image-rendering:pixelated}
  .lbl{padding:2px 0}
  </style></head><body><h1>portrait zoom — facing ${facing}</h1><div class="grid">${imgs
    .map((src, i) => `<div class="cell"><div class="lbl">${labels[i]}</div><img src="${src}"/></div>`)
    .join('')}</div></body></html>`;
const htmlPath = '/tmp/pose-sheet-portrait-up.html';
writeFileSync(htmlPath, html);
await posePage.setViewportSize({ width: 412, height: 915 });
await posePage.goto(`file://${htmlPath}`, { waitUntil: 'load' });
await posePage.waitForTimeout(200);
await posePage.screenshot({
  path: path.join(OUT, 'portrait_zoom_pose_sheet_facing_up_3x6.png'),
  type: 'png',
  fullPage: true,
});
console.log('wrote', path.join(OUT, 'portrait_zoom_pose_sheet_facing_up_3x6.png'));

await portrait.close();
await browser.close();
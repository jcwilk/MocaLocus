import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const BASE = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';
const OUT = '/opt/cursor/artifacts/mocalocus-v0211';

const SCENES = ['midfight', 'spread-midfight'];

const PROFILES = [
  { tag: 'desktop_1280x720', width: 1280, height: 720, dpr: 1 },
  { tag: 'android_412x915_dpr2_625', width: 412, height: 915, dpr: 2.625 },
];

const FACINGS = ['right', 'left', 'up', 'down'];
const WHO = ['hero', 'companion', 'imp'];
const MODES = ['idle', 'walk0', 'walk1', 'chop0', 'chop1', 'chop2'];

async function shot(page, file, snapshot, clip) {
  await page.goto(`${BASE}/?snapshot=${snapshot}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__RWU__?.paused === false, null, { timeout: 8000 });
  await page.waitForTimeout(450);
  await page.screenshot({ path: file, type: 'png', ...(clip ? { clip } : {}) });
  console.log('wrote', file);
}

async function poseClip(page) {
  return page.evaluate(() => {
    const rwu = window.__RWU__;
    const canvas = document.querySelector('canvas');
    if (!rwu || !canvas) return { x: 560, y: 190, width: 160, height: 240 };
    const st = rwu.state;
    let wx = st.hero.x;
    let wy = st.hero.y;
    const c = st.companions.find((x) => x.alive && !x.ko);
    const imp = st.imps.find((i) => i.alive);
    if (c) {
      wx = c.x;
      wy = c.y;
    } else if (imp) {
      wx = imp.x;
      wy = imp.y;
    }
    const arena = rwu.layout.arena;
    const sx = arena.x + arena.w * 0.5;
    const sy = arena.y + arena.h * 0.56;
    const w = 150;
    const h = 240;
    return {
      x: Math.max(0, Math.round(sx - w / 2)),
      y: Math.max(0, Math.round(sy - h * 0.72)),
      width: w,
      height: h,
    };
  });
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

const sheetContext = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 2,
});
const sheetPage = await sheetContext.newPage();

for (const facing of FACINGS) {
  const cells = [];
  const labels = [];
  for (const who of WHO) {
    for (const mode of MODES) {
      const snap = `pose-${who}-${mode}-${facing}`;
      const tmp = path.join(OUT, `_cell_${snap}.png`);
      await sheetPage.goto(`${BASE}/?snapshot=${snap}`, { waitUntil: 'networkidle' });
      await sheetPage.waitForFunction(() => window.__RWU__?.paused === false, null, { timeout: 8000 });
      await sheetPage.waitForTimeout(350);
      const clip = await poseClip(sheetPage);
      await sheetPage.screenshot({ path: tmp, type: 'png', clip });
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
    img{height:min(32vh,280px);width:auto;object-fit:contain;image-rendering:pixelated}
    .lbl{padding:2px 0}
    </style></head><body><h1>facing ${facing}</h1><div class="grid">${imgs
      .map(
        (src, i) =>
          `<div class="cell"><motion class="lbl">${labels[i]}</motion><img src="${src}"/></div>`,
      )
      .join('')}</div></body></html>`;
  const htmlPath = `/tmp/pose-sheet-${facing}.html`;
  writeFileSync(htmlPath, html.replaceAll('<motion ', '<div ').replaceAll('</motion>', '</div>'));
  await sheetPage.setViewportSize({ width: 1600, height: 1000 });
  await sheetPage.goto(`file://${htmlPath}`, { waitUntil: 'load' });
  await sheetPage.waitForTimeout(200);
  const outSheet = path.join(OUT, `zoomed_pose_sheet_facing_${facing}_3x6.png`);
  await sheetPage.screenshot({ path: outSheet, type: 'png' });
  console.log('wrote', outSheet);
}

await sheetContext.close();
await browser.close();
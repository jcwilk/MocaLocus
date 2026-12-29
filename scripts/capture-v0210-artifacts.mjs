import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const BASE = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';
const OUT = '/opt/cursor/artifacts/mocalocus-v0210';

const SCENES = ['midfight', 'spread-midfight', 'spread-front'];

const PROFILES = [
  { tag: 'desktop_1280x720', width: 1280, height: 720, dpr: 1 },
  { tag: 'android_412x915_dpr2_625', width: 412, height: 915, dpr: 2.625 },
];

const FACINGS = ['right', 'left', 'up', 'down'];
const STEPS = [0, 1, 2];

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
  if (profile.tag.startsWith('desktop')) {
    const cells = [];
    for (const facing of FACINGS) {
      for (const step of STEPS) {
        const snap = `chop-step${step}-${facing}`;
        const tmp = path.join(OUT, `_pose_${snap}.png`);
        await shot(page, tmp, snap);
        cells.push(tmp);
      }
    }
    const imgs = cells.map(
      (p) => `data:image/png;base64,${readFileSync(p).toString('base64')}`,
    );
    const labels = FACINGS.flatMap((f) => STEPS.map((s) => `${f} step${s}`));
    const html = `<!DOCTYPE html><html><head><style>
      body{margin:0;background:#111;color:#eee;font:14px sans-serif}
      .grid{display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(3,1fr);gap:6px;height:100vh;padding:8px;box-sizing:border-box}
      .cell{display:flex;flex-direction:column;align-items:center;background:#1b1b1b}
      img{max-width:100%;max-height:calc(100% - 20px);object-fit:contain}
      </style></head><body><div class="grid">${imgs
        .map(
          (src, i) =>
            `<div class="cell"><div>${labels[i]}</div><img src="${src}"/></div>`,
        )
        .join('')}</div></body></html>`;
    const htmlPath = '/tmp/chop-pose-grid.html';
    await writeFileSync(htmlPath, html);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(`file://${htmlPath}`, { waitUntil: 'load' });
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(OUT, 'desktop_1920x1080_chop_pose_sheet_3x4.png'),
      type: 'png',
    });
    console.log('wrote', path.join(OUT, 'desktop_1920x1080_chop_pose_sheet_3x4.png'));
  }
  await context.close();
}

await browser.close();
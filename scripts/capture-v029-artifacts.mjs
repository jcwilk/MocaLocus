import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const BASE = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';
const OUT = '/opt/cursor/artifacts/mocalocus-v029';

const SCENES = [
  { id: 'midfight', hitboxes: false },
  { id: 'spread-midfight', hitboxes: false },
  { id: 'hurt-imp', hitboxes: false },
  { id: 'hurt-boss', hitboxes: false },
  { id: 'swing-weak', hitboxes: false },
  { id: 'swing-full', hitboxes: false },
  { id: 'stance-bunched', hitboxes: false },
];

const CHOP_HITBOX_FACINGS = ['chop-right', 'chop-left', 'chop-up', 'chop-down'];

const PROFILES = [
  { tag: 'desktop_1280x720', width: 1280, height: 720, dpr: 1 },
  { tag: 'android_412x915_dpr2_625', width: 412, height: 915, dpr: 2.625 },
];

async function shot(page, name, snapshot, hitboxes) {
  const qs = new URLSearchParams({ snapshot });
  if (hitboxes) qs.set('hitboxes', '1');
  await page.goto(`${BASE}/?${qs}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__RWU__?.paused === false, null, {
    timeout: 8000,
  });
  await page.waitForTimeout(450);
  const file = path.join(OUT, name);
  await page.screenshot({ path: file, type: 'png' });
  console.log('wrote', file);
  return file;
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
    await shot(
      page,
      `${profile.tag}_${scene.id}.png`,
      scene.id,
      scene.hitboxes,
    );
  }
  if (profile.tag.startsWith('desktop')) {
    for (const chop of CHOP_HITBOX_FACINGS) {
      await shot(page, `${profile.tag}_${chop}_hitboxes.png`, chop, true);
    }
    const tiles = [];
    for (const chop of CHOP_HITBOX_FACINGS) {
      tiles.push(await shot(page, `_tmp_${chop}.png`, chop, true));
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.setContent(`
      <body style="margin:0;background:#111;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:4px;height:100vh;">
        ${tiles
          .map(
            (src, i) =>
              `<img src="file://${src}" style="width:100%;height:100%;object-fit:contain;" alt="panel-${i}"/>`,
          )
          .join('')}
      </body>`);
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(OUT, `${profile.tag}_chop_4way_hitbox_sheet.png`),
      type: 'png',
    });
    console.log('wrote', path.join(OUT, `${profile.tag}_chop_4way_hitbox_sheet.png`));
  }
  await context.close();
}

await browser.close();
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const BASE = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';
const OUT = '/opt/cursor/artifacts/mocalocus-v028';

const SCENES = [
  'spread-midfight',
  'hurt-imp',
  'hurt-boss',
  'swing-weak',
  'swing-full',
  'stance-bunched',
];

const PROFILES = [
  { tag: 'desktop_1280x720', width: 1280, height: 720, dpr: 1 },
  { tag: 'android_412x915_dpr2_625', width: 412, height: 915, dpr: 2.625 },
];

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();

for (const profile of PROFILES) {
  const context = await browser.newContext({
    viewport: { width: profile.width, height: profile.height },
    deviceScaleFactor: profile.dpr,
  });
  const page = await context.newPage();
  for (const scene of SCENES) {
    const url = `${BASE}/?snapshot=${scene}`;
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__RWU__?.paused === false, null, {
      timeout: 8000,
    });
    await page.waitForTimeout(400);
    const file = path.join(OUT, `${profile.tag}_${scene}.png`);
    await page.screenshot({ path: file, type: 'png' });
    console.log('wrote', file);
  }
  await context.close();
}

await browser.close();
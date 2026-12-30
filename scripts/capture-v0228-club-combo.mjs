import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const BASE = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';
const OUT = '/opt/cursor/artifacts/v0228-club-combo';

const CLUB_SEQUENCE = [
  { state: 'clubWindup1', t: 0.25 },
  { state: 'clubWindup1', t: 0.85 },
  { state: 'clubStrike1', t: 0.45 },
  { state: 'clubStrike1', t: 0.98 },
  { state: 'clubBetween', t: 0.5 },
  { state: 'clubStrike2', t: 0.55 },
  { state: 'clubStrike2', t: 0.85 },
  { state: 'clubRecover', t: 0.4 },
];

const FACING_VEC = {
  right: [1, 0],
  left: [-1, 0],
  up: [0, -1],
  down: [0, 1],
};

async function waitPreview(page) {
  for (let i = 0; i < 30; i++) {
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

async function captureBossPose(page, label, mutator) {
  await page.evaluate((fnBody) => {
    const s = window.__RWU__.state;
    s.phase = 'playing';
    s.paused = true;
    for (const imp of s.imps) {
      imp.alive = false;
    }
    s.boss.alive = true;
    s.boss.state = 'chase';
    s.hero.alive = true;
    s.nextWindupAt = 1e9;
    s.nextQuickSweepAt = 1e9;
    s.boss.nextClubComboAt = 1e9;
    // eslint-disable-next-line no-eval
    eval(fnBody);
  }, mutator.toString());
  await page.waitForTimeout(80);
  const file = path.join(OUT, `${label}.png`);
  await page.screenshot({ path: file, clip: { x: 180, y: 80, width: 420, height: 420 } });
  return file;
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 800, height: 700 }, deviceScaleFactor: 2 });
await waitPreview(page);

const BOSS_X = 480;
const BOSS_Y = 360;
const HERO_DIST = 34;

for (const facing of ['right', 'left', 'up', 'down']) {
  const [fvx, fvy] = FACING_VEC[facing];
  const hx = BOSS_X + fvx * HERO_DIST;
  const hy = BOSS_Y + fvy * HERO_DIST;
  let i = 0;
  for (const frame of CLUB_SEQUENCE) {
    const tick = i * 3;
    i++;
    await captureBossPose(
      page,
      `club-${facing}-${frame.state}-t${Math.round(frame.t * 100)}-tick${tick}`,
      `const s = window.__RWU__.state;
        s.boss.x = ${BOSS_X}; s.boss.y = ${BOSS_Y};
        s.hero.x = ${hx}; s.hero.y = ${hy};
        s.boss.state = '${frame.state}';
        s.boss.clubComboFacing = '${facing}';
        s.boss.clubComboSweepAnglePrev = 80;
        s.boss.clubComboPhaseT = ${frame.t};
        s.boss.clubComboPhaseTotal = 0.5;
        s.boss.clubComboTimer = 0.5 * (1 - ${frame.t});`,
    );
  }
}

await captureBossPose(
  page,
  'sweep-strike-right',
  `const s = window.__RWU__.state;
    s.boss.x = ${BOSS_X}; s.boss.y = ${BOSS_Y};
    s.hero.x = ${BOSS_X + 34}; s.hero.y = ${BOSS_Y};
    s.boss.state = 'sweepStrike';
    s.boss.quickSweepDir = 'right';
    s.boss.quickSweepPhaseT = 0.65;
    s.boss.quickSweepPhaseTotal = 0.2;
    s.boss.quickSweepTimer = 0.07;`,
);

await captureBossPose(
  page,
  'slam-windup',
  `const s = window.__RWU__.state;
    s.boss.x = ${BOSS_X}; s.boss.y = ${BOSS_Y};
    s.hero.x = ${BOSS_X + 34}; s.hero.y = ${BOSS_Y + 40};
    s.boss.state = 'windup';
    s.boss.ringProgress = 0.72;
    s.boss.windupTimer = 0.4;
    s.boss.windupTotal = 1;`,
);

await browser.close();
console.log('wrote strips to', OUT);
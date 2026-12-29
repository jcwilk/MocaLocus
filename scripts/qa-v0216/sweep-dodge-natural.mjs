import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS, open } from './lib.mjs';

const MIN_THREATS = 27;

async function runMode(mode) {
  const { page, sleep, G, close, errors } = await open(mode, '?autoplay=1');
  try {
    await page.evaluate(() => {
      const q = window.__RWU__.layout.splashPlay;
      const cx = q.x + q.w / 2;
      const cy = q.y + q.h / 2;
      return { cx, cy };
    });
    const startBtn = await page.evaluate(() => window.__RWU__.layout.splashPlay);
    if (mode === 'desktop') {
      await page.mouse.click(startBtn.x + startBtn.w / 2, startBtn.y + startBtn.h / 2);
    } else {
      await page.touchscreen.tap(startBtn.x + startBtn.w / 2, startBtn.y + startBtn.h / 2);
    }
    await page.waitForFunction(() => ['playing', 'intro'].includes(window.__RWU__.phase));
    await sleep(900);
    await page.evaluate(() => {
      const s = window.__RWU__.state;
      s.phase = 'playing';
      s.elapsed = 4;
      s.nextQuickSweepAt = 3;
      s.nextWindupAt = 120;
      for (const imp of s.imps) imp.alive = false;
      s.boss.state = 'chase';
      s.boss.x = 480;
      s.boss.y = 250;
      s.hero.vx = 0;
      s.hero.vy = 0;
      s.stats.spreadSweepThreats = 0;
      s.stats.spreadSweepAvoided = 0;
      s.stats.spreadSweepCompHits = 0;
      s.stats.spreadSweepFailLog = [];
      for (const c of s.companions) {
        c.stance = 'spread';
        c.queuedStance = null;
        c.hp = c.maxHp;
        c.ko = false;
      }
    });
    const t0 = Date.now();
    while (Date.now() - t0 < 65_000) {
      const g = await G();
      if (g.stats.spreadSweepThreats >= MIN_THREATS) break;
      await sleep(100);
    }
    const end = await G();
    const rate =
      end.stats.spreadSweepThreats > 0
        ? end.stats.spreadSweepAvoided / end.stats.spreadSweepThreats
        : 0;
    const failReasons = {};
    for (const e of end.stats.spreadSweepFailLog ?? []) {
      failReasons[e.reason] = (failReasons[e.reason] ?? 0) + 1;
    }
    return {
      mode,
      spreadThreats: end.stats.spreadSweepThreats,
      spreadAvoided: end.stats.spreadSweepAvoided,
      dodgeRate: +rate.toFixed(3),
      failReasons,
      consoleErrors: errors,
    };
  } finally {
    await close();
  }
}

const modes = process.argv[2] ? [process.argv[2]] : ['desktop', 'portrait', 'landscape'];
const out = { at: new Date().toISOString(), natural: [] };
for (const mode of modes) {
  out.natural.push(await runMode(mode));
}
const reportPath = path.join(ARTIFACTS, 'sweep-dodge-natural-report.json');
fs.mkdirSync(ARTIFACTS, { recursive: true });
fs.writeFileSync(reportPath, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS, open } from './lib.mjs';

const MIN_THREATS = 30;

async function runMode(mode) {
  const { page, sleep, G, close, holdDir, attack, start, errors } = await open(mode, '?autoplay=1');
  const failReasons = {};
  try {
    await start();
    await page.evaluate(() => {
      window.__RWU__.restart();
      const s = window.__RWU__.state;
      s.phase = 'playing';
      s.elapsed = 4;
      s.nextQuickSweepAt = 3;
      s.nextWindupAt = 120;
      for (const imp of s.imps) imp.alive = false;
      s.boss.state = 'chase';
      s.boss.x = 560;
      s.boss.y = 360;
      s.hero.x = 610;
      s.hero.y = 360;
      s.stats.spreadSweepThreats = 0;
      s.stats.spreadSweepAvoided = 0;
      s.stats.spreadSweepCompHits = 0;
      s.stats.spreadSweepFailLog = [];
      s.quickSweepLog = [];
      for (const c of s.companions) {
        c.stance = 'spread';
        c.queuedStance = null;
        c.hp = c.maxHp;
        c.ko = false;
      }
    });
    await sleep(400);
    const t0 = Date.now();
    while (Date.now() - t0 < 180_000) {
      const g = await G();
      if (g.stats.spreadSweepThreats >= MIN_THREATS && Date.now() - t0 > 45_000) break;
      const dx = g.boss.x - g.hero.x;
      const dy = g.boss.y - g.hero.y;
      const dirs = [];
      if (Math.abs(dx) > 18) dirs.push(dx > 0 ? 'left' : 'right');
      if (Math.abs(dy) > 12) dirs.push(dy > 0 ? 'up' : 'down');
      await holdDir(dirs.length ? dirs : ['left']);
      await attack();
      await sleep(80);
    }
    const end = await G();
    const rate =
      end.stats.spreadSweepThreats > 0
        ? end.stats.spreadSweepAvoided / end.stats.spreadSweepThreats
        : 0;
    for (const e of end.stats.spreadSweepFailLog ?? []) {
      failReasons[e.reason] = (failReasons[e.reason] ?? 0) + 1;
    }
    return {
      mode,
      spreadThreats: end.stats.spreadSweepThreats,
      spreadAvoided: end.stats.spreadSweepAvoided,
      spreadCompHits: end.stats.spreadSweepCompHits,
      dodgeRate: +rate.toFixed(3),
      quickSweeps: end.stats.quickSweeps,
      failReasons,
      consoleErrors: errors,
    };
  } finally {
    await close();
  }
}

async function damageCompare(mode) {
  const { page, sleep, G, close, holdDir, attack, start } = await open(mode, '?autoplay=1');
  try {
    await start();
    async function run20(stance) {
      await page.evaluate((st) => {
        window.__RWU__.restart();
        const s = window.__RWU__.state;
        s.phase = 'playing';
        s.elapsed = 4;
        s.nextQuickSweepAt = 3;
        s.nextWindupAt = 120;
        for (const imp of s.imps) imp.alive = false;
        s.boss.x = 560;
        s.boss.y = 360;
        s.hero.x = 610;
        s.hero.y = 360;
        s.boss.hp = s.boss.maxHp;
        for (const c of s.companions) {
          c.stance = st;
          c.queuedStance = null;
          c.hp = c.maxHp;
        }
      }, stance);
      await sleep(300);
      const hp0 = (await G()).boss.hp;
      const t0 = Date.now();
      while (Date.now() - t0 < 14_000) {
        const g = await G();
        const dx = g.boss.x - g.hero.x;
        await holdDir([dx > 0 ? 'left' : 'right']);
        await attack();
        await sleep(80);
      }
      const hp1 = (await G()).boss.hp;
      return hp0 - hp1;
    }
    const defaultDmg = await run20('aggressive');
    const spreadDmg = await run20('spread');
    return {
      defaultBossDamage14s: defaultDmg,
      spreadBossDamage14s: spreadDmg,
      spreadPctOfDefault: +(spreadDmg / defaultDmg).toFixed(3),
    };
  } finally {
    await close();
  }
}

const out = { at: new Date().toISOString(), viewports: [], damage: {} };
const modes = process.argv[2] ? [process.argv[2]] : ['desktop', 'portrait', 'landscape'];
for (const mode of modes) {
  out.viewports.push(await runMode(mode));
  out.damage[mode] = await damageCompare(mode);
}
const reportPath = path.join(ARTIFACTS, 'sweep-dodge-report.json');
fs.mkdirSync(ARTIFACTS, { recursive: true });
fs.writeFileSync(reportPath, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS, open } from './lib.mjs';

const mode = process.argv[2] || 'desktop';
fs.mkdirSync(ARTIFACTS, { recursive: true });

const h = await open(mode);
const { page, sleep, G, holdDir, releaseAll, attack, start, close, errors } = h;
const report = { mode, version: null, consoleErrors: errors, fights20s: [], fullRuns: [], shots: [] };

await start();
report.version = (await G()).version;

async function prepBossOnly(stance) {
  await page.evaluate((st) => {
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
    s.hero.hp = s.hero.maxHp;
    for (const c of s.companions) {
      c.x = s.hero.x + (c.role === 'front' ? 24 : c.role === 'flank' ? -22 : 0);
      c.y = s.hero.y + (c.role === 'back' ? 28 : -12);
      c.hp = c.maxHp;
      c.ko = false;
    }
    s.quickSweepLog = [];
    s.stats.quickSweeps = 0;
    s.stats.quickSweepPartyHits = 0;
    s.stats.damageTaken = 0;
    for (const c of s.companions) {
      c.stance = st;
      c.queuedStance = null;
    }
  }, stance);
  await sleep(400);
}

async function run20s(stance, label) {
  await prepBossOnly(stance);
  const log0 = (await G()).log.length;
  const t0 = Date.now();
  let shotWindup = false;
  let shotDirs = new Set();
  while (Date.now() - t0 < 20000) {
    const g = await G();
    const dx = g.boss.x - g.hero.x;
    const dy = g.boss.y - g.hero.y;
    const dirs = [];
    if (Math.abs(dx) > 18) dirs.push(dx > 0 ? 'left' : 'right');
    if (Math.abs(dy) > 12) dirs.push(dy > 0 ? 'up' : 'down');
    await holdDir(dirs.length ? dirs : ['left']);
  await attack();
    if (
      !shotWindup &&
      (g.boss.state === 'sweepWindup' || g.boss.state === 'sweepStrike') &&
      g.boss.qT > 0.35
    ) {
      const fn = `${mode}-${label}-windup-${shotDirs.size}.png`;
      await page.screenshot({ path: path.join(ARTIFACTS, fn) });
      report.shots.push(fn);
      shotWindup = true;
    }
    if (g.boss.state === 'sweepStrike' && g.boss.qDir) {
      const key = g.boss.qDir;
      if (!shotDirs.has(key) && shotDirs.size < 3) {
        const fn = `${mode}-sweep-${key}-${label}.png`;
        await page.screenshot({ path: path.join(ARTIFACTS, fn) });
        report.shots.push(fn);
        shotDirs.add(key);
      }
    }
    await sleep(80);
  }
  await releaseAll();
  const end = await G();
  const dodgeRate =
    end.stats.spreadSweepThreats > 0
      ? +(end.stats.spreadSweepAvoided / end.stats.spreadSweepThreats).toFixed(3)
      : null;
  const entries = end.log.slice(log0);
  const sweeps = entries.length;
  const hitsPer = sweeps ? entries.map((e) => e.partyHits) : [];
  const avgHits = sweeps ? hitsPer.reduce((a, b) => a + b, 0) / sweeps : 0;
  const sweepDamage = entries.reduce((a, e) => a + e.damage, 0);
  const compDmg = end.comps.reduce((a, c) => a + (c.maxHp ?? 60) - c.hp, 0);
  report.fights20s.push({
    stance,
    label,
    sweeps,
    hitsPerSweep: hitsPer,
    avgHitsPerSweep: +avgHits.toFixed(2),
    sweepDamage,
    heroHp: end.hero.hp,
    companionHpLost: compDmg,
    partyDamageTaken: end.stats.damageTaken,
    spreadThreats: end.stats.spreadSweepThreats,
    spreadAvoided: end.stats.spreadSweepAvoided,
    spreadCompHits: end.stats.spreadSweepCompHits,
    spreadDodgeRate: dodgeRate,
  });
}

let defaultSweepDmg = 0;
let spreadSweepDmg = 0;
let spreadCompanionLoss = 0;
let defaultCompanionLoss = 0;
for (let i = 0; i < 3; i++) {
  await run20s('aggressive', `default-${i + 1}`);
  const row = report.fights20s[report.fights20s.length - 1];
  defaultSweepDmg += row.sweepDamage;
  defaultCompanionLoss += row.companionHpLost;
}
for (let i = 0; i < 3; i++) {
  await run20s('spread', `spread-${i + 1}`);
  const row = report.fights20s[report.fights20s.length - 1];
  spreadSweepDmg += row.sweepDamage;
  spreadCompanionLoss += row.companionHpLost;
}
report.summary20s = {
  defaultAvgSweepDamage: +(defaultSweepDmg / 3).toFixed(1),
  spreadAvgSweepDamage: +(spreadSweepDmg / 3).toFixed(1),
  spreadLessCompanionSweepLoss: spreadCompanionLoss < defaultCompanionLoss,
  spreadDodgeRates: report.fights20s
    .filter((f) => f.stance === 'spread')
    .map((f) => f.spreadDodgeRate),
};

async function fullRun(runIdx) {
  await page.evaluate(() => {
    window.__RWU__.restart();
    const s = window.__RWU__.state;
    s.phase = 'playing';
    s.quickSweepLog = [];
  });
  await sleep(600);
  const t0 = Date.now();
  while (Date.now() - t0 < 95000) {
    const g = await G();
    if (g.phase === 'victory' || g.phase === 'defeat') break;
    const dx = (g.boss?.x ?? 500) - g.hero.x;
    const dy = (g.boss?.y ?? 360) - g.hero.y;
    const dirs = [];
    if (Math.abs(dx) > 22) dirs.push(dx > 0 ? 'right' : 'left');
    if (Math.abs(dy) > 16) dirs.push(dy > 0 ? 'down' : 'up');
    await holdDir(dirs.length ? dirs : ['right']);
    await attack();
    await sleep(100);
  }
  await releaseAll();
  const end = await G();
  report.fullRuns.push({
    runIdx,
    phase: end.phase,
    heroHp: end.hero.hp,
    kos: end.comps.filter((c) => c.ko).length,
    quickSweeps: end.stats.quickSweeps,
    damageTaken: end.stats.damageTaken,
    bossHp: end.boss.hp,
  });
}

for (let r = 0; r < 2; r++) await fullRun(r + 1);

if (mode === 'portrait' && !report.shots.some((s) => s.includes('portrait'))) {
  await prepBossOnly('spread');
  for (let i = 0; i < 120; i++) {
    const g = await G();
    if (g.boss.state === 'sweepWindup') {
      await page.screenshot({ path: path.join(ARTIFACTS, 'portrait-sweep-windup.png') });
      report.shots.push('portrait-sweep-windup.png');
      break;
    }
    await holdDir(['left']);
    await sleep(100);
  }
}

await close();
const outPath = path.join(ARTIFACTS, `report-${mode}.json`);
fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
import fs from 'node:fs';
import path from 'node:path';
import { open } from '../qa-v0216/lib.mjs';

const OUT_DIR = process.env.QA_OUT || '/opt/cursor/artifacts/mocalocus-v0218';
const ATTEMPTS = Number(process.env.CHASE_ATTEMPTS || 12);
const TAG = process.env.METRICS_TAG || 'after';

async function chaseAttempt(h, attempt) {
  const { page, sleep, holdDir, releaseAll, attack, G } = h;
  const startDmg = await page.evaluate(() => window.__RWU__.state.stats.damageTaken);
  await page.evaluate((n) => {
    window.__CHASE_START_DMG = window.__RWU__.state.stats.damageTaken;
    const s = window.__RWU__.state;
    s.phase = 'playing';
    s.paused = false;
    s.boss.alive = true;
    s.boss.hp = 800;
    s.boss.x = 40;
    s.boss.y = 40;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    for (const c of s.companions) c.ko = true;
    for (const imp of s.imps) imp.alive = imp.id === 'imp0';
    const imp = s.imps[0];
    s.hero.x = 400;
    s.hero.y = 280 + (n % 5) * 6;
    imp.x = s.hero.x + 32 + (n % 3) * 4;
    imp.y = s.hero.y + (n % 2 === 0 ? 8 : -8);
    imp.hp = 220;
    imp.aiPhase = 'approach';
    s.hero.recharge = s.hero.rechargeMax;
    s.hero.postChopSlowTimeLeft = 0;
    s.hero.swingActive = false;
  }, attempt);

  let escaped = false;
  let sawRetreat = false;
  let distAtRetreat = 0;
  let impDamageEvents = 0;
  const speedSamples = [];
  const t0 = Date.now();

  while (Date.now() - t0 < 12000) {
    const snap = await page.evaluate(() => {
      const s = window.__RWU__.state;
      const h = s.hero;
      const imp = s.imps[0];
      const d = Math.hypot(imp.x - h.x, imp.y - h.y);
      const slowDur = 0.5;
      const slowMin = 0.7;
      const mult =
        h.postChopSlowTimeLeft > 0
          ? slowMin + (1 - slowMin) * (1 - h.postChopSlowTimeLeft / slowDur)
          : 1;
      return {
        d,
        phase: imp.aiPhase,
        swing: h.swingActive,
        slowLeft: h.postChopSlowTimeLeft,
        mult,
        rcx: h.recharge,
        rcm: h.rechargeMax,
        hp: imp.hp,
        heroHp: h.hp,
        hx: h.x,
        hy: h.y,
        ix: imp.x,
        iy: imp.y,
      };
    });

    if (snap.hp <= 0) break;

    if (snap.phase === 'retreat' || snap.phase === 'recharge') {
      if (!sawRetreat) {
        sawRetreat = true;
        distAtRetreat = snap.d;
      } else if (snap.d >= distAtRetreat + 11) {
        escaped = true;
        break;
      }
    }

    if (snap.swing && snap.slowLeft > 0.01) {
      speedSamples.push({ mult: +snap.mult.toFixed(3), slowLeft: +snap.slowLeft.toFixed(3) });
    }

    const dirs = [];
    if (snap.d > 22) {
      if (Math.abs(snap.ix - snap.hx) > 4) dirs.push(snap.ix > snap.hx ? 'right' : 'left');
      if (Math.abs(snap.iy - snap.hy) > 4) dirs.push(snap.iy > snap.hy ? 'down' : 'up');
    }
    await holdDir(dirs);

    if (
      snap.d < 34 &&
      snap.rcx >= snap.rcm * 0.96 &&
      !snap.swing
    ) {
      await attack();
      await sleep(40);
    } else {
      await sleep(35);
    }

  }

  const dmgDelta = await page.evaluate(() => {
    return window.__RWU__.state.stats.damageTaken - (window.__CHASE_START_DMG ?? 0);
  });
  await releaseAll();
  const mults = speedSamples.map((s) => s.mult);
  const avgSlowMult =
    mults.length > 0 ? mults.reduce((a, b) => a + b, 0) / mults.length : null;
  return {
    escaped,
    impDamageEvents: dmgDelta,
    speedSamples,
    avgSlowMult: avgSlowMult == null ? null : +avgSlowMult.toFixed(3),
  };
}

async function runMode(mode) {
  const h = await open(mode, '');
  const attempts = [];
  try {
    await h.start();
      for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const r = await chaseAttempt(h, attempt);
      attempts.push(r);
    }
    const escapes = attempts.filter((a) => a.escaped).length;
    const impHits = attempts.map((a) => a.impDamageEvents);
    const avgImpHits = impHits.reduce((a, b) => a + b, 0) / Math.max(1, impHits.length);
    const allMult = attempts.flatMap((a) => a.speedSamples.map((s) => s.mult));
    const avgSlowMult =
      allMult.length > 0 ? allMult.reduce((a, b) => a + b, 0) / allMult.length : null;
    return {
      mode,
      chaseRounds: ATTEMPTS,
      escapes,
      escapeRate: +(escapes / ATTEMPTS).toFixed(3),
      avgImpDamageEvents: +avgImpHits.toFixed(2),
      chopSpeedSamples: allMult.length,
      avgSlowMult: avgSlowMult == null ? null : +avgSlowMult.toFixed(3),
      consoleErrors: h.errors,
    };
  } finally {
    await h.close();
  }
}

async function runFullRuns(mode, runs = 3) {
  const { spawn } = await import('node:child_process');
  const script = path.join(path.dirname(new URL(import.meta.url).pathname), '../qa-v0216/fullrun216b.mjs');
  const results = [];
  for (let r = 1; r <= runs; r++) {
    const tag = `${TAG}-${mode}-r${r}`;
    const env = { ...process.env, TAG: tag, QA_OUT: OUT_DIR };
    const out = await new Promise((resolve, reject) => {
      const p = spawn('node', [script, mode], { env });
      let buf = '';
      p.stdout.on('data', (d) => (buf += d));
      p.stderr.on('data', (d) => (buf += d));
      p.on('close', () => {
        const m = buf.match(/RESULT (.+)$/m);
        if (m) {
          try {
            resolve(JSON.parse(m[1]));
          } catch (e) {
            reject(e);
          }
        } else reject(new Error('no RESULT'));
      });
    });
    results.push({
      run: r,
      phase: out.end?.phase,
      secs: out.end?.secs,
      heroHp: out.end?.heroHp,
      damageTaken: out.stats?.damageTaken,
    });
  }
  return results;
}

const modes = process.argv[2] ? [process.argv[2]] : ['desktop', 'portrait', 'landscape'];
const skipFull = process.env.SKIP_FULLRUN === '1';
const report = { at: new Date().toISOString(), tag: TAG, chase: [], fullRuns: {} };

for (const mode of modes) {
  report.chase.push(await runMode(mode));
  if (!skipFull) report.fullRuns[mode] = await runFullRuns(mode, 3);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const outPath = path.join(OUT_DIR, `chase-chop-metrics-${TAG}.json`);
fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
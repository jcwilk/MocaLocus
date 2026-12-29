/**
 * Sim fast/full chase until imp death (55 HP) — compare lunges and time to kill vs live baseline commit.
 * Run: node scripts/qa-v0218/chase-vs-live-metrics.mjs
 */
import { createInitialState, emptyInput, stepSimulation } from '../../src/sim.ts';

const TRIALS = Number(process.env.CHASE_TRIALS || 10);
const chopMode = process.argv[2] === 'full' ? 'full' : 'fast';

function runTrial(seed) {
  const s = createInitialState();
  s.phase = 'playing';
  s.boss.alive = true;
  s.boss.hp = 800;
  s.boss.x = 40;
  s.boss.y = 40;
  s.nextWindupAt = 1e6;
  s.nextQuickSweepAt = 1e6;
  for (const c of s.companions) c.ko = true;
  for (const imp of s.imps) imp.alive = imp.id === 'imp0';
  const imp = s.imps[0];
  s.hero.x = 400 + (seed % 5) * 6;
  s.hero.y = 280 + ((seed >> 1) % 4) * 10;
  imp.x = s.hero.x + 28 + (seed % 3) * 4;
  imp.y = s.hero.y + (seed % 2 === 0 ? 8 : -10);
  imp.hp = 55;
  imp.maxHp = 55;
  imp.aiPhase = 'approach';
  s.hero.recharge = s.hero.rechargeMax;

  let lunges = 0;
  let prev = imp.aiPhase;
  let frames = 0;
  let impDamage = 0;
  const hp0 = imp.hp;

  for (; frames < 60 * 30; frames++) {
    if (!imp.alive) break;
    const dx = imp.x - s.hero.x;
    const dy = imp.y - s.hero.y;
    const d = Math.hypot(dx, dy);
    const input = emptyInput();
    input.moveAxis = {
      x: Math.abs(dx) > 2 ? (dx > 0 ? 1 : -1) : 0,
      y: Math.abs(dy) > 2 ? (dy > 0 ? 1 : -1) : 0,
    };
    const ready =
      chopMode === 'full'
        ? s.hero.recharge >= s.hero.rechargeMax * 0.98
        : s.hero.recharge >= s.hero.rechargeMax * 0.95;
    if (d < 36 && !s.hero.swingActive && ready && s.hero.state !== 'dodge') {
      input.attack = true;
    }
    const hpBefore = imp.hp;
    stepSimulation(s, 1 / 60, input);
    impDamage += Math.max(0, hpBefore - imp.hp);
    if (imp.aiPhase === 'lunge' && prev !== 'lunge') lunges += 1;
    prev = imp.aiPhase;
  }

  return {
    frames,
    killed: !imp.alive,
    lunges,
    impDamageDealt: hp0 - imp.hp,
    secs: frames / 60,
  };
}

const results = [];
for (let i = 0; i < TRIALS; i++) results.push(runTrial(i * 17 + 3));

const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
const out = {
  at: new Date().toISOString(),
  chopMode,
  trials: TRIALS,
  avgSecsToEnd: avg(results.map((r) => r.secs)),
  avgLunges: avg(results.map((r) => r.lunges)),
  totalLunges: results.reduce((a, r) => a + r.lunges, 0),
  kills: results.filter((r) => r.killed).length,
};
console.log(JSON.stringify(out, null, 2));
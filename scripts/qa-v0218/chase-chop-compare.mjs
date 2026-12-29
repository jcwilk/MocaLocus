/**
 * Hero chases one imp, chopping often — compares imp slow on vs off (v0.2.16-like imp movement).
 * Run: node scripts/qa-v0218/chase-chop-compare.mjs
 */
import { createInitialState, emptyInput, stepSimulation } from '../../src/sim.ts';
import {
  __testSetImpPostAttackSlowOverride,
  heroWalkSpeedMultiplier,
} from '../../src/heroPostChopSlow.ts';
import { WALK_SPEED } from '../../src/combat.ts';

const ROUNDS = Number(process.env.CHASE_ROUNDS || 24);
const seeds = Array.from({ length: ROUNDS }, (_, i) => (i + 1) * 13);

function runRound(n, impSlowOn) {
  __testSetImpPostAttackSlowOverride(impSlowOn ? null : false);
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
  s.hero.x = 400;
  s.hero.y = 280 + (n % 5) * 8;
  imp.x = s.hero.x + 30 + (n % 4) * 3;
  imp.y = s.hero.y + ((n >> 1) % 2 === 0 ? 10 : -8);
  imp.hp = 240;
  imp.aiPhase = 'approach';
  s.hero.recharge = s.hero.rechargeMax;
  s.hero.postChopSlowTimeLeft = 0;
  s.hero.swingActive = false;

  const t0Frames = 0;
  let lunges = 0;
  let prevPhase = imp.aiPhase;
  let escaped = false;
  let distAtRetreat = 0;
  let sawRetreat = false;
  const distSamplesAfterChop = [];
  let framesUntilSample = -1;
  let distAtChopEnd = 0;
  let chops = 0;
  let heroCatchAfterImpLunge = [];
  let pendingImpLungeEnd = -1;

  let frame = 0;
  for (; frame < 60 * 22; frame++) {
    if (!imp.alive) break;
    const d = Math.hypot(imp.x - s.hero.x, imp.y - s.hero.y);
    const input = emptyInput();
    const dx = imp.x - s.hero.x;
    const dy = imp.y - s.hero.y;
    input.moveAxis = {
      x: Math.abs(dx) > 3 ? (dx > 0 ? 1 : -1) : 0,
      y: Math.abs(dy) > 3 ? (dy > 0 ? 1 : -1) : 0,
    };
    const wasSwing = s.hero.swingActive;
  const impWasLunge = prevPhase === 'lunge';
    if (
      d < 36 &&
      !s.hero.swingActive &&
      s.hero.recharge >= s.hero.rechargeMax * 0.95 &&
      s.hero.state !== 'dodge' &&
      s.hero.state !== 'interrupt'
    ) {
      input.attack = true;
    }
    stepSimulation(s, 1 / 60, input);
    if (imp.aiPhase === 'lunge' && prevPhase !== 'lunge') lunges += 1;
    if (prevPhase === 'lunge' && imp.aiPhase === 'retreat') {
      pendingImpLungeEnd = frame;
    }
    if (pendingImpLungeEnd >= 0 && frame - pendingImpLungeEnd === 8) {
      const gap = Math.hypot(imp.x - s.hero.x, imp.y - s.hero.y);
      heroCatchAfterImpLunge.push(gap);
      pendingImpLungeEnd = -1;
    }
    prevPhase = imp.aiPhase;
    if (!wasSwing && s.hero.swingActive) chops += 1;
    if (wasSwing && !s.hero.swingActive) {
      framesUntilSample = 24;
      distAtChopEnd = d;
    }
    if (framesUntilSample >= 0) {
      framesUntilSample -= 1;
      if (framesUntilSample === 0) {
        distSamplesAfterChop.push(
          Math.hypot(imp.x - s.hero.x, imp.y - s.hero.y) - distAtChopEnd,
        );
      }
    }
    if (imp.aiPhase === 'retreat' || imp.aiPhase === 'recharge') {
      if (!sawRetreat) {
        sawRetreat = true;
        distAtRetreat = d;
      } else if (Math.hypot(imp.x - s.hero.x, imp.y - s.hero.y) >= distAtRetreat + 12) {
        escaped = true;
        break;
      }
    }
  }

  const secs = (frame + 1) / 60;
  return {
    escaped,
    secs,
    lunges,
    chops,
    killed: !imp.alive,
    avgDistGain24f:
      distSamplesAfterChop.length > 0
        ? distSamplesAfterChop.reduce((a, b) => a + b, 0) / distSamplesAfterChop.length
        : null,
    avgHeroMultAtChopEnd: chops > 0 ? heroWalkSpeedMultiplier(s.hero) : null,
    avgGap8fAfterImpLunge:
      heroCatchAfterImpLunge.length > 0
        ? heroCatchAfterImpLunge.reduce((a, b) => a + b, 0) / heroCatchAfterImpLunge.length
        : null,
  };
}

function summarize(label, impSlowOn) {
  const rows = seeds.map((n) => runRound(n, impSlowOn));
  const escapes = rows.filter((r) => r.escaped).length;
  const kills = rows.filter((r) => r.killed).length;
  const avg = (key) => {
    const v = rows.map((r) => r[key]).filter((x) => x != null);
    return v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2) : null;
  };
  return {
    label,
    rounds: ROUNDS,
    escapeRate: +(escapes / ROUNDS).toFixed(3),
    killRate: +(kills / ROUNDS).toFixed(3),
    avgTimeSec: avg('secs'),
    avgLunges: avg('lunges'),
    avgDistGain24fAfterChop: avg('avgDistGain24f'),
    avgGap8fAfterImpLunge: avg('avgGap8fAfterImpLunge'),
  };
}

__testSetImpPostAttackSlowOverride(null);
const report = {
  at: new Date().toISOString(),
  impSlowOn: summarize('impSlowOn', true),
  impSlowOff_v0216Like: summarize('impSlowOff', false),
};
console.log(JSON.stringify(report, null, 2));
import { createInitialState, emptyInput, stepSimulation } from '../../src/sim.ts';
import { heroWalkSpeedMultiplier } from '../../src/heroPostChopSlow.ts';
import { WALK_SPEED } from '../../src/combat.ts';

const ROUNDS = Number(process.env.CHASE_ROUNDS || 24);
const seeds = Array.from({ length: ROUNDS }, (_, i) => (i + 1) * 17);

function setupState(s, n) {
  s.phase = 'playing';
  s.boss.alive = true;
  s.boss.hp = 800;
  s.boss.x = 40;
  s.boss.y = 40;
  s.boss.state = 'chase';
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
  imp.rechargeTimer = 0;
  s.hero.recharge = s.hero.rechargeMax;
  s.hero.postChopSlowTimeLeft = 0;
  s.hero.swingActive = false;
}

function runRound(n) {
  const s = createInitialState();
  setupState(s, n);
  const imp = s.imps[0];
  let escaped = false;
  let impDamageEvents = 0;
  let lastHeroHp = s.hero.hp;
  let distAtRetreat = 0;
  let sawRetreat = false;
  const speedAtChopEnd = [];
  let chops = 0;
  let framesUntilSample = -1;
  let distAtChopEnd = 0;
  const distSamplesAfterChop = [];

  for (let frame = 0; frame < 60 * 18; frame++) {
    if (!imp.alive) break;
    const dx = imp.x - s.hero.x;
    const dy = imp.y - s.hero.y;
    const d = Math.hypot(dx, dy);
    const input = emptyInput();
    const ax = Math.abs(dx) > 3 ? (dx > 0 ? 1 : -1) : 0;
    const ay = Math.abs(dy) > 3 ? (dy > 0 ? 1 : -1) : 0;
    input.moveAxis = { x: ax, y: ay };
    const wasSwing = s.hero.swingActive;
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
    if (!wasSwing && s.hero.swingActive) chops += 1;
    if (wasSwing && !s.hero.swingActive) {
      speedAtChopEnd.push({
        mult: +heroWalkSpeedMultiplier(s.hero).toFixed(3),
        vx: +s.hero.vx.toFixed(3),
        walk: +WALK_SPEED.toFixed(3),
      });
      framesUntilSample = 24;
      distAtChopEnd = Math.hypot(imp.x - s.hero.x, imp.y - s.hero.y);
    }
    if (framesUntilSample >= 0) {
      framesUntilSample -= 1;
      if (framesUntilSample === 0) {
        distSamplesAfterChop.push(
          Math.hypot(imp.x - s.hero.x, imp.y - s.hero.y) - distAtChopEnd,
        );
      }
    }
    if (s.hero.hp < lastHeroHp) {
      impDamageEvents += 1;
      lastHeroHp = s.hero.hp;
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

  const avgDistGain24f =
    distSamplesAfterChop.length > 0
      ? distSamplesAfterChop.reduce((a, b) => a + b, 0) / distSamplesAfterChop.length
      : null;
  return { escaped, impDamageEvents, chops, speedAtChopEnd, avgDistGain24f };
}

const results = seeds.map((n) => runRound(n));
const escapes = results.filter((r) => r.escaped).length;
const impHits = results.map((r) => r.impDamageEvents);
const avgImpHits =
  impHits.reduce((a, b) => a + b, 0) / Math.max(1, impHits.length);
const allSpeed = results.flatMap((r) => r.speedAtChopEnd);
const avgMult =
  allSpeed.length > 0
    ? allSpeed.reduce((a, b) => a + b.mult, 0) / allSpeed.length
    : null;

const distGains = results.map((r) => r.avgDistGain24f).filter((x) => x != null);
const avgDistGain24f =
  distGains.length > 0 ? distGains.reduce((a, b) => a + b, 0) / distGains.length : null;

const report = {
  at: new Date().toISOString(),
  tag: process.env.METRICS_TAG || 'sim',
  rounds: ROUNDS,
  escapes,
  escapeRate: +(escapes / ROUNDS).toFixed(3),
  avgImpDamageEvents: +avgImpHits.toFixed(2),
  chopEndSamples: allSpeed.length,
  avgMultAtChopEnd: avgMult == null ? null : +avgMult.toFixed(3),
  avgDistGain24fAfterChop: avgDistGain24f == null ? null : +avgDistGain24f.toFixed(2),
};
console.log(JSON.stringify(report, null, 2));
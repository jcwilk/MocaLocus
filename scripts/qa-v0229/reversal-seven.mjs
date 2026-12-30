/**
 * Seven 20s movement scenarios — counts direction reversals (≥0.3 move, >120° within 3 ticks).
 * Run: node scripts/qa-v0229/reversal-seven.mjs
 */
import { createInitialState, emptyInput, stepSimulation } from '../../src/sim.ts';
import { requestCompanionStance } from '../../src/companions.ts';

const FRAMES = 20 * 60;
// Measured by running this same script on v0.2.28 movement code.
const BASELINE = {
  normal: { companions: 492, imps: 143 },
  spread: { companions: 1287, imps: 218 },
  hold: { companions: 0, imps: 320 },
  passive: { companions: 1937, imps: 37 },
  crowd: { companions: 0, imps: 47 },
  obstacle: { companions: 1034, imps: 531 },
  touch: { companions: 1511, imps: 147 },
};
const BASELINE_TOTAL = { companions: 6261, imps: 1443 };

function reversalTracker() {
  /** @type {{ux:number,uy:number,t:number}[]} */
  const hist = [];
  let count = 0;
  return {
    note(dx, dy, tick) {
      const mag = Math.hypot(dx, dy);
      if (mag < 0.3) return;
      const ux = dx / mag;
      const uy = dy / mag;
      for (const p of hist) {
        if (tick - p.t > 3) continue;
        const dot = p.ux * ux + p.uy * uy;
        if (dot < -0.5) {
          count += 1;
          break;
        }
      }
      hist.push({ ux, uy, t: tick });
      while (hist.length > 8) hist.shift();
    },
    total: () => count,
  };
}

function configure(s, name) {
  s.phase = 'playing';
  s.paused = false;
  s.introTimer = 0;
  s.boss.alive = true;
  s.boss.state = 'stagger';
  s.boss.staggerTimer = 60;
  s.boss.vulnerable = true;
  s.boss.hp = s.boss.maxHp;
  s.boss.x = 520;
  s.boss.y = 300;
  s.nextWindupAt = 1e6;
  s.nextQuickSweepAt = name === 'spread' ? 3 : 1e6;
  for (const imp of s.imps) {
    imp.alive = true;
    imp.hp = imp.maxHp;
    imp.lungeCooldown = 0;
  }
  s.hero.x = 400;
  s.hero.y = 360;
  s.hero.alive = true;
  for (const c of s.companions) {
    c.ko = false;
    c.alive = true;
    c.hp = c.maxHp;
    c.swingActive = false;
  }
  if (name === 'normal') {
    requestCompanionStance(s.companions[0], 'aggressive');
    requestCompanionStance(s.companions[1], 'aggressive');
    requestCompanionStance(s.companions[2], 'aggressive');
    s.companions.forEach((c, i) => {
      c.stance = 'aggressive';
      c.x = 320 + i * 40;
      c.y = 340;
    });
    s.imps.forEach((imp, i) => {
      imp.alive = true;
      imp.x = 520 + (i % 2) * 30;
      imp.y = 330 + Math.floor(i / 2) * 25;
    });
  } else if (name === 'spread') {
    s.companions.forEach((c) => {
      c.stance = 'spread';
      requestCompanionStance(c, 'spread');
    });
    s.boss.x = 400;
    s.boss.y = 260;
  } else if (name === 'hold') {
    s.companions.forEach((c, i) => {
      c.stance = 'hold';
      c.holdAnchorX = 280 + i * 50;
      c.holdAnchorY = 320;
      c.x = c.holdAnchorX;
      c.y = c.holdAnchorY;
    });
  } else if (name === 'passive') {
    s.companions.forEach((c) => {
      c.stance = 'hold';
      c.holdAnchorX = c.x;
      c.holdAnchorY = c.y;
    });
    s.imps.forEach((imp) => {
      imp.aiPhase = 'recharge';
      imp.rechargeTimer = 5;
    });
  } else if (name === 'crowd') {
    s.companions.forEach((c, i) => {
      c.stance = 'aggressive';
      c.x = 380 + (i % 3) * 12;
      c.y = 350 + Math.floor(i / 3) * 10;
    });
    s.imps.forEach((imp, i) => {
      imp.x = 385 + (i % 4) * 14;
      imp.y = 355 + Math.floor(i / 4) * 12;
    });
  } else if (name === 'obstacle') {
    s.hero.x = 145;
    s.hero.y = 322;
    s.companions.forEach((c, i) => {
      c.stance = 'aggressive';
      c.x = 90 + i * 50;
      c.y = 160;
    });
  } else if (name === 'touch') {
    s.hero.x = 400;
    s.hero.y = 250;
    s.companions.forEach((c, i) => {
      c.stance = 'aggressive';
      c.x = 400 + (i - 1) * 8;
      c.y = 280;
    });
    s.boss.x = 900;
    s.boss.y = 200;
  }
}

function runScenario(name) {
  const s = createInitialState();
  configure(s, name);
  const compRev = s.companions.map(() => ({ prevX: 0, prevY: 0, track: reversalTracker() }));
  const impRev = s.imps.map(() => ({ prevX: 0, prevY: 0, track: reversalTracker() }));
  for (let t = 0; t < FRAMES; t++) {
    for (const c of s.companions) {
      const slot = compRev.find((_, i) => s.companions[i] === c);
      if (!slot) continue;
      const px = slot.prevX;
      const py = slot.prevY;
      slot.prevX = c.x;
      slot.prevY = c.y;
      if (t > 0) slot.track.note(c.x - px, c.y - py, t);
    }
    for (const imp of s.imps) {
      if (!imp.alive) continue;
      const idx = s.imps.indexOf(imp);
      const slot = impRev[idx];
      const px = slot.prevX;
      const py = slot.prevY;
      slot.prevX = imp.x;
      slot.prevY = imp.y;
      if (t > 0) slot.track.note(imp.x - px, imp.y - py, t);
    }
    stepSimulation(s, 1 / 60, emptyInput());
  }
  const companions = compRev.reduce((a, x) => a + x.track.total(), 0);
  const imps = impRev.reduce((a, x) => a + x.track.total(), 0);
  return { companions, imps };
}

const names = Object.keys(BASELINE);
const results = {};
let sumC = 0;
let sumI = 0;
for (const name of names) {
  const r = runScenario(name);
  results[name] = r;
  sumC += r.companions;
  sumI += r.imps;
}
console.log(JSON.stringify({ perScenario: results, totals: { companions: sumC, imps: sumI }, baseline: BASELINE_TOTAL }, null, 2));
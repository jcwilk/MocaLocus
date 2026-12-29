/** Headless 14s companion boss damage (desktop sim, matches QA near/far layout). */
import {
  createInitialState,
  emptyInput,
  setPartyCompanionStance,
  stepSimulation,
} from '../../src/sim.ts';

function run(stance, scenario, seed) {
  const s = createInitialState();
  s.phase = 'playing';
  s.boss.alive = true;
  s.boss.state = 'stagger';
  s.boss.staggerTimer = 60;
  for (const imp of s.imps) imp.alive = false;
  s.hero.x = 420 + (seed % 5) * 4;
  s.hero.y = 360;
  if (scenario === 'near') {
    s.boss.x = s.hero.x + 98;
    s.boss.y = s.hero.y;
  } else {
    s.boss.x = s.hero.x + 170;
    s.boss.y = s.hero.y + 6;
  }
  s.paused = true;
  setPartyCompanionStance(s, stance);
  s.paused = false;
  const hp0 = s.boss.hp;
  for (let i = 0; i < 14 * 60; i++) stepSimulation(s, 1 / 60, emptyInput());
  return +(hp0 - s.boss.hp).toFixed(1);
}

const rows = [];
for (const scenario of ['near', 'far']) {
  for (const stance of ['spread', 'aggressive']) {
    const runs =
      stance === 'spread'
        ? [run(stance, scenario, 1), run(stance, scenario, 2)]
        : [run(stance, scenario, 3)];
    const avg = runs.reduce((a, b) => a + b, 0) / runs.length;
    rows.push({ scenario, stance, runs, avg: +avg.toFixed(1) });
  }
}
console.log(JSON.stringify({ sim: 'desktop-14s', rows }, null, 2));
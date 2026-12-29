import { createInitialState, emptyInput, setPartyCompanionStance, stepSimulation } from '../src/sim.ts';

function jitter(seed) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function scriptedInput(s, t) {
  const base = emptyInput();
  const h = s.hero;
  const b = s.boss;
  if (!b.alive) return base;
  const dx = b.x - h.x;
  const dy = b.y - h.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d > 50) base.moveAxis = { x: dx / d, y: dy / d };
  base.attack = d < 58 && !h.swingActive && t % 90 > 40;
  return base;
}

function runFight(seed, label) {
  const s = createInitialState();
  s.phase = 'playing';
  s.paused = true;
  setPartyCompanionStance(s, 'spread');
  s.paused = false;
  s.statsSeed = 5000 + seed;
  s.hero.x = 400 + jitter(seed) * 30;
  s.hero.y = 360;
  s.boss.alive = true;
  s.boss.state = 'chase';
  s.boss.staggerTimer = 0;
  s.boss.hp = s.boss.maxHp;
  for (const imp of s.imps) imp.alive = false;

  const heroHp0 = s.hero.hp;
  const compHp0 = s.companions.map((c) => c.hp);
  const bossHp0 = s.boss.hp;
  let companionDamage = 0;

  const maxSteps = 75 * 60;
  for (let i = 0; i < maxSteps; i++) {
    const hpB = s.boss.hp;
    stepSimulation(s, 1 / 60, scriptedInput(s, i));
    if (s.boss.hp < hpB) companionDamage += hpB - s.boss.hp;
    if (s.phase === 'victory' || s.phase === 'defeat') {
      return {
        label,
        seed,
        outcome: s.phase,
        seconds: i / 60,
        heroDamage: heroHp0 - s.hero.hp,
        companionDamage,
        bossDamage: bossHp0 - s.boss.hp,
        companionsAlive: s.companions.filter((c) => c.alive).length,
      };
    }
  }
  return {
    label,
    seed,
    outcome: 'timeout',
    seconds: maxSteps / 60,
    heroDamage: heroHp0 - s.hero.hp,
    companionDamage,
    bossDamage: bossHp0 - s.boss.hp,
    companionsAlive: s.companions.filter((c) => c.alive).length,
  };
}

const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const rows = seeds.map((seed) => runFight(seed, 'v0.2.13'));
const wins = rows.filter((r) => r.outcome === 'victory').length;
const avgTime =
  rows.filter((r) => r.outcome === 'victory').reduce((a, r) => a + r.seconds, 0) /
  Math.max(1, wins);

console.log(
  JSON.stringify(
    {
      label: 'v0.2.13 (current branch)',
      fights: rows.length,
      wins,
      winRate: wins / rows.length,
      avgVictorySeconds: avgTime,
      avgHeroDamageTaken:
        rows.reduce((a, r) => a + r.heroDamage, 0) / rows.length,
      avgCompanionDamage:
        rows.reduce((a, r) => a + r.companionDamage, 0) / rows.length,
      avgCompanionsAlive:
        rows.reduce((a, r) => a + r.companionsAlive, 0) / rows.length,
      rows,
    },
    null,
    2,
  ),
);
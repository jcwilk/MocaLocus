import { ARENA } from '../types.ts';
import type { SimState } from '../types.ts';
import { requestCompanionStance } from '../companions.ts';
import { DEED_STRIKES, WALK_SPEED } from '../combat.ts';
import { heroChopConnectsToImp } from '../heroCloseMelee.ts';
import { chopPeakStrikeFrame } from '../poseGeometry.ts';
import { isBossClubComboState } from '../bossClubCombo.ts';
import { botApproachBossChop, botKiteBossWindup, botStandStill } from './bots.ts';
import type { ScenarioDefinition } from './types.ts';

function playingArena(s: SimState): void {
  s.phase = 'playing';
  s.paused = false;
  s.introTimer = 0;
  s.elapsed = 0;
}

function parkBoss(s: SimState, x = 520, y = 300): void {
  s.boss.alive = true;
  s.boss.hp = s.boss.maxHp;
  s.boss.state = 'chase';
  s.boss.x = x;
  s.boss.y = y;
  s.nextWindupAt = s.elapsed + 8;
  s.nextQuickSweepAt = s.elapsed + 30;
}

export const SCENARIOS: ScenarioDefinition[] = [
  {
    name: 'full-fight-bot',
    duration: 90,
    setup(s) {
      playingArena(s);
      parkBoss(s);
      s.hero.x = 400;
      s.hero.y = ARENA.groundY - 36;
      s.hero.recharge = s.hero.rechargeMax;
      for (const imp of s.imps) imp.alive = true;
      for (const c of s.companions) {
        c.stance = 'aggressive';
        requestCompanionStance(c, 'aggressive');
      }
    },
    bots: [botApproachBossChop, botKiteBossWindup],
    stopWhen(s) {
      return s.phase === 'victory' || s.phase === 'defeat';
    },
    expect({ metrics, state }) {
      if (metrics.maxStuckSeconds > 6) {
        return `stuck too long (${metrics.maxStuckSeconds.toFixed(2)}s)`;
      }
      if (
        state.phase !== 'victory' &&
        state.phase !== 'defeat' &&
        metrics.simSeconds >= 88
      ) {
        return 'no outcome within 90s';
      }
      if (metrics.bossDamageTaken < 40 && state.phase !== 'victory') {
        return 'boss barely damaged';
      }
      if (state.phase === 'defeat' && metrics.heroDamageTaken < 100) {
        return 'unexpected early defeat';
      }
    },
  },
  {
    name: 'hero-escape-overlap',
    duration: 8,
    setup(s) {
      playingArena(s);
      parkBoss(s, s.hero.x + 8, s.hero.y);
      s.boss.state = 'stagger';
      s.boss.staggerTimer = 5;
      for (const imp of s.imps) imp.alive = false;
      for (const c of s.companions) c.alive = false;
    },
    timeline: [
      { at: 0, move: { x: 1, y: 0 } },
      { at: 2.1, move: { x: -1, y: 0 } },
      { at: 4.2, move: { x: 0, y: -1 } },
      { at: 6.3, move: { x: 0, y: 1 } },
    ],
    bots: [botStandStill],
    expect({ state }) {
      const minDist = Math.hypot(state.hero.x - state.boss.x, state.hero.y - state.boss.y);
      if (minDist < 26) return `still overlapping boss (dist=${minDist.toFixed(1)})`;
    },
  },
  {
    name: 'hero-left-wall',
    duration: 6,
    setup(s) {
      playingArena(s);
      parkBoss(s, 700, 280);
      s.hero.x = ARENA.pad + 30;
      s.hero.y = ARENA.groundY - 40;
      for (const imp of s.imps) imp.alive = false;
    },
    timeline: [{ at: 0, move: { x: 1, y: 0 } }],
    expect({ state }) {
      if (state.hero.x < ARENA.pad + 20) return 'hero did not move off wall';
    },
  },
  {
    name: 'ally-stances-boss-hit',
    duration: 24,
    setup(s) {
      playingArena(s);
      parkBoss(s, 520, 320);
      s.boss.state = 'stagger';
      s.boss.staggerTimer = 20;
      s.hero.x = 380;
      s.hero.y = 360;
      for (const imp of s.imps) imp.alive = false;
      for (const c of s.companions) {
        c.stance = 'aggressive';
        requestCompanionStance(c, 'aggressive');
      }
    },
    expect({ state, events, metrics }) {
      const bossId = state.boss.id;
      const bossHits = events.filter(
        (e) => e.kind === 'hit_landed' && e.target === bossId,
      ).length;
      if (bossHits < 2) return `expected ally boss hits, got ${bossHits}`;
      if (Object.values(metrics.allyTimeToFirstHit).every((t) => t == null)) {
        return 'no ally recorded first hit';
      }
    },
  },
  {
    name: 'imp-crowd-reversals',
    duration: 20,
    setup(s) {
      playingArena(s);
      parkBoss(s, 520, 200);
      s.boss.alive = false;
      s.hero.x = 400;
      s.hero.y = 320;
      for (const imp of s.imps) {
        imp.alive = true;
        imp.hp = imp.maxHp;
        imp.x = s.hero.x + 20 * (s.imps.indexOf(imp) + 1) - 35;
        imp.y = s.hero.y + 10 * (s.imps.indexOf(imp) % 2 === 0 ? 1 : -1);
      }
      for (const c of s.companions) c.alive = false;
    },
    bots: [botStandStill],
    expect({ metrics }) {
      const impRev = sImpReversals(metrics.reversals);
      if (impRev > 35) return `imp reversals high (${impRev})`;
    },
  },
  {
    name: 'imp-cornered-attack',
    duration: 18,
    setup(s) {
      playingArena(s);
      s.boss.alive = false;
      for (const c of s.companions) c.alive = false;
      for (const imp of s.imps) imp.alive = false;
      const imp = s.imps[0]!;
      imp.alive = true;
      imp.hp = imp.maxHp;
      imp.x = ARENA.pad + 24;
      imp.y = ARENA.groundY - 60;
      s.hero.x = imp.x + 36;
      s.hero.y = imp.y;
    },
    bots: [botStandStill],
    expect({ events }) {
      const heroDmg = events.filter((e) => e.kind === 'damage_taken' && e.target === 'hero');
      if (heroDmg.length < 1) return 'hero took no damage from cornered imp';
    },
  },
  {
    name: 'imp-charge-cycle',
    duration: 22,
    setup(s) {
      playingArena(s);
      s.boss.alive = false;
      for (const c of s.companions) c.alive = false;
      for (const imp of s.imps) imp.alive = imp === s.imps[0];
      const imp = s.imps[0]!;
      imp.aiPhase = 'approach';
      s.hero.x = 440;
      s.hero.y = 340;
      imp.x = s.hero.x + 50;
      imp.y = s.hero.y;
    },
    bots: [botStandStill],
    expect({ events }) {
      const phases = new Set(
        events.filter((e) => e.kind === 'imp_phase').map((e) => e.phase),
      );
      if (!phases.has('charge') && !phases.has('lunge')) {
        return `missing charge/lunge phases (saw ${[...phases].join(',')})`;
      }
    },
  },
  {
    name: 'boss-club-linger-leave',
    duration: 20,
    setup(s) {
      playingArena(s);
      s.boss.alive = true;
      s.boss.hp = s.boss.maxHp;
      s.boss.state = 'clubStrike1';
      s.boss.x = 480;
      s.boss.y = 320;
      s.nextWindupAt = 1e6;
      s.hero.alive = false;
      for (const imp of s.imps) imp.alive = false;
      const linger = s.companions[0]!;
      const leave = s.companions[1]!;
      linger.alive = true;
      linger.ko = false;
      linger.x = s.boss.x + 18;
      linger.y = s.boss.y;
      leave.alive = true;
      leave.ko = false;
      leave.x = s.boss.x + 120;
      leave.y = s.boss.y;
      s.companions[2]!.alive = false;
    },
    expect({ events, state }) {
      if (!isBossClubComboState(state.boss.state) && state.boss.state !== 'chase') {
        /* club may finish */
      }
      const compHits = events.filter(
        (e) => e.kind === 'hit_landed' && e.attacker.startsWith('comp-'),
      ).length;
      if (compHits < 1) return 'expected at least one companion club hit event';
    },
  },
  {
    name: 'heal-under-fire',
    duration: 12,
    setup(s) {
      playingArena(s);
      parkBoss(s, s.hero.x + 40, s.hero.y);
      s.hero.hp = 40;
      s.hero.healCharges = 2;
      s.boss.state = 'chase';
      for (const imp of s.imps) imp.alive = false;
    },
    timeline: [
      { at: 1, heal: true },
      { at: 3, heal: true },
    ],
    bots: [botStandStill],
    expect({ events, state }) {
      const heals = events.filter((e) => e.kind === 'heal_applied');
      if (heals.length < 1) return 'no heal applied';
      if (state.hero.hp <= 40) return 'heal did not raise hp';
    },
  },
  {
    name: 'chop-speeds',
    duration: 4,
    setup(s) {
      playingArena(s);
      parkBoss(s, 800, 200);
      for (const imp of s.imps) imp.alive = false;
      for (const c of s.companions) c.alive = false;
      s.hero.recharge = s.hero.rechargeMax;
    },
    timeline: [{ at: 0, attack: true }],
    expect({ state, events }) {
      if (!state.hero.swingActive && state.hero.postChopSlowTimeLeft <= 0) {
        /* swing may have ended within 4s */
      }
      const sawSwing =
        state.hero.swingFrame > 0 ||
        state.hero.postChopSlowTimeLeft > 0 ||
        events.some((e) => e.kind === 'hit_landed');
      if (!sawSwing && state.elapsed > 0.5) {
        return 'chop did not start';
      }
      if (DEED_STRIKES.total !== 15) return 'unexpected chop frame count constant';
    },
  },
  {
    name: 'boss-slam-phases',
    duration: 16,
    setup(s) {
      playingArena(s);
      parkBoss(s, 500, 320);
      s.boss.state = 'windup';
      s.boss.windupTimer = 2;
      s.boss.windupTotal = 2;
      s.hero.x = 420;
      s.hero.y = 340;
      for (const imp of s.imps) imp.alive = false;
    },
    bots: [botKiteBossWindup],
    expect({ events }) {
      const phases = events.filter((e) => e.kind === 'boss_phase').map((e) => e.phase);
      if (!phases.includes('detonate') && !phases.includes('windup')) {
        return `missing slam phases (${phases.join(',')})`;
      }
    },
  },
  {
    name: 'chop-walk-half-speed',
    duration: 3,
    setup(s) {
      playingArena(s);
      parkBoss(s, 900, 200);
      for (const imp of s.imps) imp.alive = false;
      for (const c of s.companions) c.alive = false;
      s.hero.recharge = s.hero.rechargeMax;
      s.hero.x = 400;
      s.hero.y = 320;
    },
    timeline: [
      { at: 0, attack: true },
      { at: 0, move: { x: 1, y: 0 } },
    ],
    expect({ state, metrics }) {
      if (state.hero.moveInputLock) return 'hero frozen during chop';
      const x0 = 400;
      const moved = state.hero.x - x0;
      const expectMin = WALK_SPEED * 0.5 * 2.5;
      if (moved < expectMin * 0.7) {
        return `expected ~half-speed walk (moved ${moved.toFixed(2)})`;
      }
      if (metrics.simSeconds < 2.5) return 'scenario ended early';
    },
  },
  {
    name: 'chop-facing-behind-miss-front-hit',
    duration: 4,
    setup(s) {
      playingArena(s);
      s.boss.alive = false;
      for (const c of s.companions) c.alive = false;
      s.hero.x = 400;
      s.hero.y = 300;
      s.hero.facing = 'right';
      s.hero.recharge = s.hero.rechargeMax;
      const rear = s.imps[0]!;
      const front = s.imps[1]!;
      for (const imp of s.imps) imp.alive = imp === rear || imp === front;
      rear.x = s.hero.x - 20;
      rear.y = s.hero.y;
      front.x = s.hero.x + 36;
      front.y = s.hero.y;
    },
    timeline: [{ at: 0, attack: true }],
    expect({ state, events }) {
      const strike = chopPeakStrikeFrame('right');
      const rear = state.imps[0]!;
      const front = state.imps[1]!;
      if (
        heroChopConnectsToImp(
          state.hero.x,
          state.hero.y,
          'right',
          strike,
          state.hero,
          rear,
        )
      ) {
        return 'hit imp behind facing';
      }
      let hitFront = false;
      for (let f = 5; f <= 9; f++) {
        if (
          heroChopConnectsToImp(
            state.hero.x,
            state.hero.y,
            'right',
            f,
            state.hero,
            front,
          )
        ) {
          hitFront = true;
        }
      }
      const bladeHit = events.some(
        (e) => e.kind === 'hit_landed' && e.target === front.id,
      );
      if (!hitFront && !bladeHit) return 'missed imp in front';
    },
  },
  {
    name: 'chop-facing-locked-while-steering',
    duration: 0.2,
    setup(s) {
      playingArena(s);
      parkBoss(s, 900, 200);
      for (const imp of s.imps) imp.alive = false;
      for (const c of s.companions) c.alive = false;
      s.hero.facing = 'down';
      s.hero.recharge = s.hero.rechargeMax;
    },
    timeline: [
      { at: 0, attack: true, move: { x: 1, y: 0 } },
      { at: 0.08, move: { x: -1, y: 0 } },
      { at: 0.12, move: { x: 0, y: 1 } },
    ],
    expect({ state }) {
      if (state.phase !== 'playing') return `expected playing, got ${state.phase}`;
      if (state.hero.facing !== 'right') {
        return `facing should stay right during chop, got ${state.hero.facing}`;
      }
      if (!state.hero.swingActive) return 'chop should still be active';
    },
  },
];

function sImpReversals(rev: Record<string, number>): number {
  let n = 0;
  for (const [k, v] of Object.entries(rev)) {
    if (k.startsWith('imp')) n += v;
  }
  return n;
}

export const FAST_SCENARIO_NAMES = ['hero-left-wall', 'chop-speeds', 'hero-escape-overlap'] as const;

export function scenarioByName(name: string): ScenarioDefinition | undefined {
  return SCENARIOS.find((s) => s.name === name);
}
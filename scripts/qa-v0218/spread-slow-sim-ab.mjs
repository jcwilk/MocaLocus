/** Sim A/B: spread natural dodge + 14s boss damage with companion post-chop slow on vs off. */
import {
  __testSetCompanionPostChopSlowOverride,
} from '../../src/heroPostChopSlow.ts';
import { createInitialState, emptyInput, stepSimulation } from '../../src/sim.ts';

function naturalDodgeRate(slowOn, runs = 2) {
  __testSetCompanionPostChopSlowOverride(slowOn ? null : false);
  let threats = 0;
  let avoided = 0;
  for (let run = 0; run < runs; run++) {
    const s = createInitialState();
    s.phase = 'playing';
    s.elapsed = 4;
    s.nextQuickSweepAt = 3;
    s.nextWindupAt = 120;
    for (const imp of s.imps) imp.alive = false;
    s.boss.state = 'chase';
    s.boss.x = 480;
    s.boss.y = 250;
    s.hero.x = 480;
    s.hero.y = 364;
    s.stats.spreadSweepThreats = 0;
    s.stats.spreadSweepAvoided = 0;
    for (const c of s.companions) {
      c.stance = 'spread';
      c.ko = false;
      c.hp = c.maxHp;
    }
    for (let i = 0; i < 55 * 60 && s.stats.spreadSweepThreats < 24; i++) {
      stepSimulation(s, 1 / 60, emptyInput());
    }
    threats += s.stats.spreadSweepThreats;
    avoided += s.stats.spreadSweepAvoided;
  }
  return threats > 0 ? avoided / threats : 0;
}

function spreadBossDamage14s(slowOn) {
  __testSetCompanionPostChopSlowOverride(slowOn ? null : false);
  const s = createInitialState();
  s.phase = 'playing';
  s.elapsed = 2;
  s.nextWindupAt = 1e6;
  s.nextQuickSweepAt = 1e6;
  for (const imp of s.imps) imp.alive = false;
  s.boss.alive = true;
  s.boss.hp = 431;
  s.boss.x = 520;
  s.boss.y = 280;
  s.hero.x = 420;
  s.hero.y = 320;
  for (const c of s.companions) {
    c.stance = 'spread';
    c.ko = false;
    c.hp = c.maxHp;
  }
  const hp0 = s.boss.hp;
  for (let i = 0; i < 14 * 60; i++) stepSimulation(s, 1 / 60, emptyInput());
  return hp0 - s.boss.hp;
}

function defaultPartyBossDamage14s(slowOn) {
  __testSetCompanionPostChopSlowOverride(slowOn ? null : false);
  const s = createInitialState();
  s.phase = 'playing';
  s.elapsed = 2;
  s.nextWindupAt = 1e6;
  s.nextQuickSweepAt = 1e6;
  for (const imp of s.imps) imp.alive = false;
  s.boss.alive = true;
  s.boss.hp = 431;
  const hp0 = s.boss.hp;
  for (let i = 0; i < 14 * 60; i++) stepSimulation(s, 1 / 60, emptyInput());
  return hp0 - s.boss.hp;
}

const R = {
  companionSlowOn: {
    spreadDodgeRate: +naturalDodgeRate(true).toFixed(3),
    spreadBossDamage14s: spreadBossDamage14s(true),
    defaultBossDamage14s: defaultPartyBossDamage14s(true),
  },
  companionSlowOff: {
    spreadDodgeRate: +naturalDodgeRate(false).toFixed(3),
    spreadBossDamage14s: spreadBossDamage14s(false),
    defaultBossDamage14s: defaultPartyBossDamage14s(false),
  },
};
console.log('RESULT ' + JSON.stringify(R));
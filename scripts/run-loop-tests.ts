import assert from 'node:assert/strict';
import {
  generateWildsMap,
  mapSignature,
  objectiveKindForRun,
  nextWildsSeed,
} from '../src/scenes/wildsScene.ts';
import {
  applyGhostResurrectionMutations,
  ghostDimensionLoss,
  goldFromRunLoot,
  partyWiped,
  xpEarnedSinceRunStart,
} from '../src/game/runLoop.ts';
import type { Character } from '../src/game/types.ts';

function testSeededLayoutsDiffer(): void {
  const a = generateWildsMap(42, 1);
  const b = generateWildsMap(99, 1);
  const c = generateWildsMap(42, 2);
  assert.notEqual(mapSignature(a), mapSignature(b), 'different seeds should differ');
  assert.notEqual(mapSignature(a), mapSignature(c), 'same seed different runNumber should differ');
}

function testObjectiveRotation(): void {
  const kinds = new Set<string>();
  for (let run = 1; run <= 9; run++) {
    kinds.add(objectiveKindForRun(run, 42));
  }
  assert.equal(kinds.size, 3, 'objective rotation should hit all three kinds');
}

function testGhostKeepsXpClearsLoot(): void {
  const player = {
    xp: 120,
    mutationIds: ['fire_touched', 'extra_arm'],
  } as Character;
  const runStartXp = 100;
  assert.equal(xpEarnedSinceRunStart(player, runStartXp), 20);
  const loss = ghostDimensionLoss(8, player.mutationIds, ['fire_touched']);
  assert.equal(loss.goldLostValue, goldFromRunLoot(8));
  assert.deepEqual(loss.chaosMutationsLost, ['extra_arm']);
  const after = applyGhostResurrectionMutations(player.mutationIds, ['fire_touched']);
  assert.deepEqual(after, ['fire_touched']);
}

function testReturnBanking(): void {
  let gold = 50;
  const runLoot = 10;
  gold += goldFromRunLoot(runLoot);
  assert.equal(gold, 100);
  const nextSeed = nextWildsSeed(42);
  assert.notEqual(nextSeed, 42);
}

function testPartyWipe(): void {
  assert.equal(partyWiped([0, 0, 0]), true);
  assert.equal(partyWiped([0, 5]), false);
}

testSeededLayoutsDiffer();
testObjectiveRotation();
testGhostKeepsXpClearsLoot();
testReturnBanking();
testPartyWipe();

console.log('run-loop unit tests passed');
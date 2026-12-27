import assert from 'node:assert/strict';
import {
  generateWildsMap,
  mapSignature,
  objectiveKindForRun,
  OBJECTIVE_KINDS,
  nextWildsSeed,
} from '../src/scenes/wildsScene.ts';
import {
  advanceRunForNextPortal,
  applyGhostResurrectionMutations,
  ghostDimensionLoss,
  goldFromRunLoot,
  partyWiped,
  xpEarnedSinceRunStart,
} from '../src/game/runLoop.ts';
import type { Character } from '../src/game/types.ts';
import { EXPEDITION_REGIONS } from '../src/game/regions.ts';
import {
  characterToEntity,
  enemiesInMeleeRange,
  findEnemyAtPointer,
  meleeAttack,
  spawnEnemy,
} from '../src/game/combat.ts';
import { wildsLayoutForViewport, worldToPainted } from '../src/render/sceneSpace.ts';
import { createPlayer } from '../src/game/character.ts';

function testSeededLayoutsDiffer(): void {
  const a = generateWildsMap(42, 1);
  const b = generateWildsMap(99, 1);
  const c = generateWildsMap(42, 2);
  assert.notEqual(mapSignature(a), mapSignature(b), 'different seeds should differ');
  assert.notEqual(mapSignature(a), mapSignature(c), 'same seed different runNumber should differ');
}

function testObjectiveRotation(): void {
  assert.equal(objectiveKindForRun(1), OBJECTIVE_KINDS[0]);
  assert.equal(objectiveKindForRun(2), OBJECTIVE_KINDS[1]);
  assert.equal(objectiveKindForRun(3), OBJECTIVE_KINDS[2]);
  assert.equal(objectiveKindForRun(4), OBJECTIVE_KINDS[0]);
  for (let run = 1; run <= 9; run++) {
    assert.equal(objectiveKindForRun(run), OBJECTIVE_KINDS[(run - 1) % 3]);
  }
}

function testSequentialRunNumbers(): void {
  let runNumber = 1;
  let wildsSeed = 42;

  assert.equal(objectiveKindForRun(runNumber), 'beacon');
  // Enter wilds — counters unchanged
  assert.equal(runNumber, 1);

  ({ runNumber, wildsSeed } = advanceRunForNextPortal(runNumber, wildsSeed));
  assert.equal(runNumber, 2);
  assert.equal(objectiveKindForRun(runNumber), 'relic');
  // Enter wilds again — still 2
  assert.equal(runNumber, 2);

  ({ runNumber, wildsSeed } = advanceRunForNextPortal(runNumber, wildsSeed));
  assert.equal(runNumber, 3);
  assert.equal(objectiveKindForRun(runNumber), 'guardian');

  ({ runNumber, wildsSeed } = advanceRunForNextPortal(runNumber, wildsSeed));
  assert.equal(runNumber, 4);
}

function testGhostKeepsSemiPermanentMutations(): void {
  const player = {
    xp: 100,
    mutationIds: ['fire_touched', 'storm_sight'],
    mutationBindings: { storm_sight: 'semi' as const },
  } as Character;
  const loss = ghostDimensionLoss(5, player.mutationIds, ['fire_touched'], player.mutationBindings);
  assert.deepEqual(loss.chaosMutationsLost, []);
  const after = applyGhostResurrectionMutations(
    player.mutationIds,
    ['fire_touched'],
    player.mutationBindings,
  );
  assert.deepEqual(after, ['fire_touched', 'storm_sight']);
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

function testMeleeHitsAdjacentEnemyEvenWhenAimFar(): void {
  const p = createPlayer('QA', 'rainbow_goblin', 0, {});
  const hero = characterToEntity(p, { x: 10, y: 10 });
  const foe = spawnEnemy('foe', 'Sprite', { x: 11.1, y: 10 }, false);
  const ents = [hero, foe];
  const startHp = foe.hp;
  const farAim = { x: 40, y: 8 };
  const dmg = meleeAttack(ents, hero, p, farAim);
  assert.ok(dmg > 0, 'melee should deal damage');
  assert.ok(foe.hp < startHp, 'enemy HP should drop');
  assert.equal(enemiesInMeleeRange(ents, hero.pos).length, 1);
}

function testDirectEnemyTapHitsTorsoRadius(): void {
  const p = createPlayer('QA', 'rainbow_goblin', 0, {});
  const hero = characterToEntity(p, { x: 10, y: 10 });
  const foe = spawnEnemy('foe_tap', 'Sprite', { x: 11.05, y: 10.15 }, false);
  const ents = [hero, foe];
  const layout = wildsLayoutForViewport(412, 915);
  const foot = worldToPainted(foe.pos, layout);
  const hit = findEnemyAtPointer(ents, layout, foot.x, foot.y - 36, true);
  assert.equal(hit?.id, foe.id, 'touch tap near torso should select exact enemy');
  const startHp = foe.hp;
  if (hit) {
    meleeAttack(ents, hero, p, hit.pos);
  }
  assert.ok(foe.hp < startHp, 'tapped enemy should take melee damage');
}

function testSixWalledRegions(): void {
  assert.equal(EXPEDITION_REGIONS.length, 6);
  const ids = EXPEDITION_REGIONS.map((r) => r.id);
  assert.ok(ids.includes('sapphire_paragon'));
  assert.ok(ids.includes('sovereign_tide'));
}

testSeededLayoutsDiffer();
testObjectiveRotation();
testSequentialRunNumbers();
testGhostKeepsSemiPermanentMutations();
testGhostKeepsXpClearsLoot();
testReturnBanking();
testPartyWipe();
testMeleeHitsAdjacentEnemyEvenWhenAimFar();
testDirectEnemyTapHitsTorsoRadius();
testSixWalledRegions();

console.log('run-loop unit tests passed');
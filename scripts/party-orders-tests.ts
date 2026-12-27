import assert from 'node:assert/strict';
import { createNpcCompanion, createPlayer, maxHpFromStats } from '../src/game/character.ts';
import {
  canAddCompanion,
  companionIdFromPartyAction,
  canSwitchToPartyIndex,
  clampPartySwitchIndex,
  dismissCompanion,
  MAX_PARTY_COMPANIONS,
  recruitCompanion,
  scaleCompanionToPlayerLevel,
  setCompanionStance,
  shouldEnterGhostDimension,
  syncEntitiesFullHp,
} from '../src/game/party.ts';
import { characterToEntity } from '../src/game/combat.ts';
import type { Companion, Entity } from '../src/game/types.ts';

function testRecruitCapAndLevel(): void {
  const player = createPlayer('Hero', 'rainbow_goblin', 0, { health: 4 });
  player.level = 7;
  const companions: Companion[] = ['a', 'b', 'c', 'd'].map((id, i) =>
    createNpcCompanion(`npc_${id}`, `Npc ${id}`, 'hibi', 1),
  );
  let partyIds: string[] = [];
  for (let i = 0; i < MAX_PARTY_COMPANIONS; i++) {
    partyIds = recruitCompanion(companions[i]!, partyIds, player.level);
  }
  assert.equal(partyIds.length, MAX_PARTY_COMPANIONS);
  assert.equal(canAddCompanion(partyIds), false);
  partyIds = recruitCompanion(companions[3]!, partyIds, player.level);
  assert.equal(partyIds.length, MAX_PARTY_COMPANIONS);
  for (const id of partyIds) {
    const c = companions.find((x) => x.id === id)!;
    assert.equal(c.level, 7);
    assert.equal(c.recruited, true);
  }
}

function testLevelScalingOnJoin(): void {
  const c = createNpcCompanion('npc_x', 'X', 'goli', 2);
  scaleCompanionToPlayerLevel(c, 11);
  assert.equal(c.level, 11);
  assert.ok(maxHpFromStats(c) > maxHpFromStats(createNpcCompanion('npc_y', 'Y', 'goli', 2)));
}

function testSwitchKoRefusal(): void {
  const player = createPlayer('Hero', 'rainbow_goblin', 0, {});
  const comp = createNpcCompanion('npc_k', 'K', 'elemental_elf', 3);
  comp.recruited = true;
  const party = [player, comp];
  const entities: Entity[] = [
    characterToEntity(player, { x: 0, y: 0 }),
    characterToEntity(comp, { x: 1, y: 0 }),
  ];
  entities[1]!.hp = 0;
  assert.equal(canSwitchToPartyIndex(1, party, entities), false);
  assert.equal(clampPartySwitchIndex(1, party, entities, 0), 0);
  entities[1]!.hp = 5;
  assert.equal(canSwitchToPartyIndex(1, party, entities), true);
}

function testStanceOrders(): void {
  const companions = [
    createNpcCompanion('npc_a', 'A', 'hibi', 1),
    createNpcCompanion('npc_b', 'B', 'goli', 1),
  ];
  const partyIds = ['npc_a', 'npc_b'];
  setCompanionStance(companions, partyIds, 'defend');
  assert.equal(companions[0]!.stance, 'defend');
  assert.equal(companions[1]!.stance, 'defend');
  setCompanionStance(companions, partyIds, 'heal', 'npc_b');
  assert.equal(companions[0]!.stance, 'defend');
  assert.equal(companions[1]!.stance, 'heal');
}

function testGhostWipeVsKo(): void {
  const player = createPlayer('H', 'rainbow_goblin', 0, {});
  const comp = createNpcCompanion('npc_c', 'C', 'hibi', 1);
  const ents: Entity[] = [characterToEntity(player, { x: 0, y: 0 }), characterToEntity(comp, { x: 1, y: 0 })];
  ents[1]!.hp = 0;
  assert.equal(shouldEnterGhostDimension(ents), false);
  ents[0]!.hp = 0;
  assert.equal(shouldEnterGhostDimension(ents), true);
}

function testInnRestorePersistence(): void {
  const player = createPlayer('H', 'rainbow_goblin', 0, { health: 6 });
  const comp = createNpcCompanion('npc_r', 'R', 'material_gnome', 4);
  comp.stance = 'attack';
  comp.recruited = true;
  const partyIds = ['npc_r'];
  const ents = [characterToEntity(player, { x: 0, y: 0 }), characterToEntity(comp, { x: 1, y: 0 })];
  ents[1]!.hp = 0;
  syncEntitiesFullHp([player, comp], ents);
  assert.equal(ents[1]!.hp, ents[1]!.maxHp);
  const dismissed = dismissCompanion(comp, partyIds);
  assert.deepEqual(dismissed, []);
  assert.equal(comp.recruited, false);
}

function testPartyActionIds(): void {
  assert.equal(companionIdFromPartyAction('roster_recruit_npc_ember'), 'npc_ember');
  assert.equal(companionIdFromPartyAction('roster_dismiss_npc_boulder'), 'npc_boulder');
  assert.equal(companionIdFromPartyAction('inspect_recruit_npc_fenn'), 'npc_fenn');
  assert.equal(companionIdFromPartyAction('inspect_dismiss_npc_prism'), 'npc_prism');
  assert.equal(companionIdFromPartyAction('stance_attack'), null);
}

function testRosterUiRecruitDismiss(): void {
  const player = createPlayer('Hero', 'rainbow_goblin', 0, {});
  const companions = [
    createNpcCompanion('npc_ember', 'Ember', 'elemental_elf', 1),
    createNpcCompanion('npc_boulder', 'Boulder', 'material_gnome', 1),
  ];
  let partyIds: string[] = [];
  const recruitId = 'roster_recruit_npc_ember';
  const cid = companionIdFromPartyAction(recruitId);
  assert.equal(cid, 'npc_ember');
  const target = companions.find((c) => c.id === cid);
  assert.ok(target);
  partyIds = recruitCompanion(target!, partyIds, player.level);
  assert.ok(partyIds.includes('npc_ember'));
  const dismissId = 'roster_dismiss_npc_ember';
  const did = companionIdFromPartyAction(dismissId);
  const dtarget = companions.find((c) => c.id === did);
  partyIds = dismissCompanion(dtarget!, partyIds);
  assert.deepEqual(partyIds, []);
}

testPartyActionIds();
testRosterUiRecruitDismiss();
testRecruitCapAndLevel();
testLevelScalingOnJoin();
testSwitchKoRefusal();
testStanceOrders();
testGhostWipeVsKo();
testInnRestorePersistence();

console.log('party-orders unit tests passed');
import { Input } from './input.ts';
import {
  createNpcCompanion,
  createPlayer,
  INN_NPCS,
  STAT_POINTS_AT_CREATE,
} from './character.ts';
import { autosave, loadAutosave, saveToSlot } from './save.ts';
import { SPECIES, SPECIES_CHANGE_COST } from './species.ts';
import type {
  Character,
  Companion,
  GameSnapshot,
  Quest,
  SpeciesId,
  Stance,
  MagicItem,
  StatKey,
  Vec2,
} from './types.ts';
import {
  applyCanonicalWeaponTraits,
  attackCooldownForItem,
  BOUTIQUE_CHAOS_OFFERS,
  BOUTIQUE_PART_OFFERS,
  cloneMagicItem,
  GEM_POOL,
  meleeReachForItem,
  PART_POOL,
  resolveGroundLoot,
  rollChestGroundLoot,
  rollEnemyGroundLoot,
} from './items.ts';
import {
  clampInnPos,
  INN_AMBIENT_NPCS,
  INN_HALL,
  INN_INTERACTABLES,
  INN_MILL_WAYPOINTS,
  INN_NPC_HOME,
  innInteractableAt,
  innNpcAt,
  innPropTapHit,
  innStationTapHit,
  isOnDanceFloor,
} from '../scenes/innScene.ts';
import {
  clampMallCamera,
  clampMallPos,
  mallInteractableAt,
  MALL_HALL,
  MALL_INTERACTABLES,
  MALL_NPC_SPOTS,
  mallPropTapHit,
  mallStationTapHit,
  moveMallWithSlide,
} from '../scenes/mallScene.ts';
import {
  spawnWildsLoreSites,
  wildsLoreTapHit,
  type WildsLoreSite,
} from '../scenes/wildsLoreSites.ts';
import {
  canAccessRegion,
  DEFAULT_REGION_ID,
  questsForRegion,
  regionById,
  regionEnemyHpScale,
} from './regions.ts';
import {
  generateInnCast,
  innCastTapHit,
  innMascotTapHit,
  mascotDef,
  mascotHomeOffset,
  randomCastLine,
  type InnAdventurer,
  unlockedMascotIds,
} from './innCast.ts';
import { CODEX_ENTRIES, RUMOR_CODEX_UNLOCK } from './codex.ts';
import {
  cleanseMutation,
  lockInMutation,
  markMutationSemi,
  MUTATION_CLEANSE_FEE,
  MUTATION_LOCK_IN_FEE,
} from './mutationBindings.ts';
import { mallWorldHallBounds } from '../render/mallProcedural.ts';
import {
  addSocialProgress,
  canAccessPortalMall,
  PORTAL_MALL_PASS_COST,
} from './socialClass.ts';
import {
  BOBA_BUFF_LABELS,
  INN_PEACE_QUIPS,
  INN_PROP_LORE,
  INNKEEPER_RUMORS,
} from './innContent.ts';
import {
  drawHubCharacterWorld,
  drawHubSpeechBubbleScreen,
  drawMascotSparkleBurstScreen,
} from '../render/hubAvatars.ts';
import { moveInnWithSlide } from '../scenes/innCollision.ts';
import {
  pushAwayFromArrival,
  spawnWildsPatrols,
  SPAWN_MIN_FROM_ARRIVAL,
  type EnemyPatrol,
  WILDS_SAFE_ARRIVAL_RADIUS,
} from '../scenes/wildsPatrols.ts';
import { drawClickableButton, pointInRegion, type UiRegion } from './uiRegions.ts';
import {
  generateWildsMap,
  mulberry32,
  objectiveLabel,
  type WildsMap,
} from '../scenes/wildsScene.ts';
import { MUTATIONS } from './mutations.ts';
import {
  advanceRunForNextPortal,
  applyGhostResurrectionMutations,
  ghostDimensionLoss,
  goldFromRunLoot,
  xpEarnedSinceRunStart,
} from './runLoop.ts';
import { getGameAssets, loadGameAssets, type GameAssets } from '../render/assets.ts';
import {
  drawCodexOverlay,
  drawCompanionInspectCard,
  drawConflictOverlay,
  drawCharacterPanel,
  drawCombatHud,
  drawGameMenuOverlay,
  drawGhostDimensionOverlay,
  hubPartyBarTop,
  drawInnHud,
  drawInnkeeperOverlay,
  drawMallBoutiqueOverlay,
  drawPartyRosterOverlay,
  drawPortalTravelOverlay,
  drawParchmentPanel,
  drawQuestBoardTimber,
  drawRunSummaryOverlay,
  drawPickupToast,
  drawSocketSwapper,
  type HudContext,
} from '../render/hud.ts';
import {
  applyInnCameraTransform,
  clampInnCamera,
  innHubBackgroundWorldBounds,
  innHubPixelsPerUnit,
  innHubScreenDeltaForWorldPoint,
  innLayoutForView,
  innWorldHallBounds,
  paintedDepthKey,
  paintedToWorld,
  wildsLayoutForViewport,
  worldToPainted,
} from '../render/sceneSpace.ts';
import { applyCanvasViewport, GAME_VERSION } from './viewport.ts';
import {
  drawFullBleedEnv,
  drawInnViewportVignette,
  drawInnStationLabelScreen,
  drawInnHubBackgroundWorld,
  drawMallHubBackgroundWorld,
  drawPauseCanvasFx,
  drawPickups,
  drawPortalParticles,
  drawProjectiles,
  drawChaosBeacon,
  drawChaosShrineProp,
  drawLoreMonolith,
  drawRelicPedestal,
  drawReturnPortalRing,
  drawSlashArcs,
  drawSpriteEntity,
  drawTapRipples,
  drawSpriteEntityWorld,
  drawWalkDestinationMarker,
  drawWalkDestinationMarkerWorld,
  drawWildsAmbience,
  drawWindupTelegraph,
  drawWildsSafeArrivalPad,
  drawPatrolAggroRing,
  drawDamageFloats,
  drawInnFocusHighlight,
  type TapRippleFx,
  type FxProjectile,
  type FxSlash,
  type PickupOrb,
} from '../render/painter.ts';
import {
  characterToEntity,
  enemiesInMeleeRange,
  findEnemyAtPointer,
  meleeAttack,
  pickupMana,
  spawnEnemy,
  updateCombat,
} from './combat.ts';
import {
  canSwitchToPartyIndex,
  clampPartySwitchIndex,
  dismissCompanion,
  companionIdFromPartyAction,
  recruitCompanion,
  setCompanionStance,
  shouldEnterGhostDimension,
  syncEntitiesFullHp,
  buildFormationTargetMap,
  cycleFormationSlot,
  trailingFormationTargets,
} from './party.ts';

const RANDOM_HERO_NAMES = [
  'Pip',
  'Kora',
  'Bramble',
  'Vesper',
  'Tamsin',
  'Zeph',
  'Milo',
  'Sable',
  'Nyx',
  'Rowan',
];

function truncateCreateDesc(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) s = s.slice(0, -1);
  return `${s}…`;
}

type Scene = 'create' | 'inn' | 'wilds' | 'mall';
type Overlay =
  | null
  | 'quest_board'
  | 'merchant_gear'
  | 'merchant_parts'
  | 'recruit'
  | 'party_roster'
  | 'companion_inspect'
  | 'species'
  | 'conflict'
  | 'socket_swapper'
  | 'ghost_dimension'
  | 'run_summary'
  | 'menu'
  | 'portal_travel'
  | 'innkeeper'
  | 'mall_boutique'
  | 'codex';

export class Game {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  input: Input;
  scene: Scene = 'create';
  overlay: Overlay = null;
  player!: Character;
  companions: Companion[] = [];
  partyIds: string[] = [];
  quests: Quest[] = [];
  inventoryParts = [...PART_POOL];
  inventoryGems = [...GEM_POOL];
  inventoryWeapons: MagicItem[] = [];
  runLoot = 0;
  wildsChestClaimed = new Set<string>();
  wildsSeed = 42;
  runNumber = 1;
  completedRuns = 0;
  wildsMap!: WildsMap;
  explorationDone = false;
  objectiveComplete = false;
  relicCollected = false;
  runStartXp = 0;
  runStartMutations: string[] = [];
  ghostLossSnapshot: ReturnType<typeof ghostDimensionLoss> | null = null;
  runSummaryXp = 0;

  innPlayerPos = { x: 20.5, y: 13.4 };
  innCam = { x: 21, y: 10.5 };
  uiRegions: UiRegion[] = [];
  socketSelectedPart: number | null = null;
  socketSelectedGem: number | null = null;
  pendingSwapPartId: string | null = null;
  pendingSwapGemId: string | null = null;
  workshopTab: 'sockets' | 'stash' = 'sockets';
  workshopStashPage = 0;
  wildsPlayerPos = { x: 8, y: 8 };
  entities: ReturnType<typeof characterToEntity>[] = [];
  activePartyIndex = 0;
  paused = false;
  runTimer = 0;
  showCharacter = false;
  chaosHue = 0;

  // Character creation state
  createName = '';
  createSpecies: SpeciesId = 'rainbow_goblin';
  createPalette = 0;
  createAlloc: Partial<Record<StatKey, number>> = {};
  createPointsLeft = STAT_POINTS_AT_CREATE;
  createNameRandomIdx = 0;

  // Dialogue conflict
  conflictStep = 0;

  cam = { x: 0, y: 0 };
  time = 0;
  hint = 'WASD Move | [E] Interact | [C] Character';
  assets: GameAssets | null = null;
  assetsReady = false;
  pickups: PickupOrb[] = [];
  projectiles: FxProjectile[] = [];
  slashes: FxSlash[] = [];
  attackLunge = 0;
  queuedAim: { x: number; y: number } | null = null;
  queuedAttack = false;
  viewW = 1280;
  viewH = 720;
  walkTarget: Vec2 | null = null;
  walkOnArrive: (() => void) | null = null;
  tapRipples: TapRippleFx[] = [];
  saveToastTimer = 0;
  innCompanionPos: Record<string, Vec2> = {};
  stanceFocusCompanionId: string | null = null;
  recruitInspectId: string | null = null;
  innFocusKey: string | null = null;
  wildsPatrols: EnemyPatrol[] = [];
  pendingAttackEnemyId: string | null = null;
  queuedPauseAction: 'attack' | 'heal' | 'potion' | 'skill' | 'shield' | null = null;
  damageFloats: { x: number; y: number; text: string; life: number }[] = [];
  combatShieldPulse = false;
  dashBurstTimer = 0;
  dashCooldown = 0;
  innMillPos: Record<string, Vec2> = {};
  innMillWp: Record<string, number> = {};
  danceCelebrateTimer = 0;
  hubEmoteSpin = 0;
  innSipTimer = 0;
  rumorIndex = 0;
  mallPlayerPos = { x: MALL_HALL.center.x, y: MALL_HALL.center.y + 1.5 };
  mallCam = { ...MALL_HALL.center };
  mallFocusKey: string | null = null;
  wildsRunMode: 'standard' | 'mall_expedition' = 'standard';
  mallExpeditionsStarted = 0;
  mallAmbushTelegraph = 0;
  mallAmbushSpawned = false;
  mallAmbushActive = false;
  wildsLoreSites: WildsLoreSite[] = [];
  wildsFocusKey: string | null = null;
  codexToastTimer = 0;
  codexToastText = '';
  pickupToastTimer = 0;
  pickupToastText = '';
  innkeeperTab: 'boba' | 'healer' = 'boba';
  regionsCleared: string[] = [];
  hubSpeechBubbles: { key: string; text: string; timer: number; wx: number; wy: number }[] = [];
  mascotSparkleTimer = 0;
  mascotSparkleId: string | null = null;
  innCastCache: InnAdventurer[] | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No canvas context');
    this.ctx = ctx;
    this.input = new Input();
    this.input.attach(canvas, () => ({ width: this.viewW, height: this.viewH }));
    const auto = loadAutosave();
    if (auto?.player) {
      this.loadSnapshot(auto);
      this.scene = auto.scene === 'wilds' ? 'inn' : auto.scene === 'mall' ? 'inn' : auto.scene;
    } else {
      this.initCreate();
    }
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('scroll', () => this.resize());
    void loadGameAssets().then((a) => {
      this.assets = a;
      this.assetsReady = true;
    });
  }

  resize(): void {
    const m = applyCanvasViewport(this.canvas, this.ctx);
    this.viewW = m.width;
    this.viewH = m.height;
    this.cam.x = m.width / 2;
    this.cam.y = m.height / 2;
  }

  wildsLayout() {
    return wildsLayoutForViewport(this.viewW, this.viewH);
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    if (this.scene === 'wilds') {
      return paintedToWorld(sx, sy, this.wildsLayout());
    }
    const cam = this.scene === 'mall' ? this.mallCam : this.innCam;
    return paintedToWorld(sx, sy, innLayoutForView(cam, this.viewW, this.viewH));
  }

  addTapRipple(sx: number, sy: number): void {
    this.tapRipples.push({ x: sx, y: sy, life: 0.55, maxLife: 0.55 });
  }

  queueWalkTo(target: Vec2, onArrive?: () => void): void {
    this.walkTarget = { ...target };
    this.walkOnArrive = onArrive ?? null;
  }

  handleScenePointerTap(mx: number, my: number): void {
    if (this.overlay) return;
    if (this.showCharacter) return;

    if (this.scene === 'inn') {
      const world = this.screenToWorld(mx, my);
      this.addTapRipple(mx, my);
      const npcMap = new Map(INN_NPCS.map((n) => [n.id, this.innNpcWorldPos(n.id)]));
      const castMap = new Map(
        this.getInnCast().map((c) => [
          c.id,
          this.innMillPos[c.id] ?? { x: 19.5 + c.id.length * 0.1, y: 12.8 },
        ]),
      );
      const mascots = this.getInnMascotPositions();
      const mascotId = innMascotTapHit(world, mascots, 1.05);
      const prop = mascotId ? undefined : innPropTapHit(world);
      const station =
        prop || mascotId ? undefined : innStationTapHit(world) ?? innInteractableAt(world, 0.35);
      const castId = station || prop || mascotId ? null : innCastTapHit(world, castMap);
      const npcId =
        station || prop || castId || mascotId ? null : innNpcAt(world, npcMap, 0.55);
      const focusKey = station
        ? `zone:${station.zone}`
        : prop
          ? `prop:${prop.id}`
          : npcId
            ? `npc:${npcId}`
            : null;
      const mouseClick = this.input.lastPointerType === 'mouse';
      if (
        focusKey &&
        this.innFocusKey !== focusKey &&
        !(prop && mouseClick)
      ) {
        this.innFocusKey = focusKey;
        const label = npcId
          ? (this.companions.find((c) => c.id === npcId)?.name ?? 'Companion')
          : prop
            ? `${prop.label} — sit or inspect`
            : (station?.action ?? station?.label ?? '');
        this.hint = mouseClick && prop ? `${label}` : `${label} — tap again to go`;
        if (!(mouseClick && prop)) return;
      }
      if (mascotId) {
        this.innFocusKey = null;
        const mpos = mascots.find((m) => m.id === mascotId)!.pos;
        const dist = Math.hypot(mpos.x - this.innPlayerPos.x, mpos.y - this.innPlayerPos.y);
        if (dist < 1.2) this.interactInnMascot(mascotId);
        else this.queueWalkTo(clampInnPos({ x: mpos.x, y: mpos.y + 0.35 }), () => this.interactInnMascot(mascotId));
        return;
      }
      if (castId) {
        this.innFocusKey = null;
        const cpos = castMap.get(castId)!;
        const dist = Math.hypot(cpos.x - this.innPlayerPos.x, cpos.y - this.innPlayerPos.y);
        if (dist < 1.0) this.interactInnCast(castId);
        else this.queueWalkTo(clampInnPos(cpos), () => this.interactInnCast(castId));
        return;
      }
      if (npcId && !prop) {
        this.innFocusKey = null;
        this.queueWalkTo(this.innNpcWorldPos(npcId), () => {
          this.recruitInspectId = npcId;
          this.overlay = 'companion_inspect';
        });
        return;
      }
      if (prop) {
        this.innFocusKey = null;
        const dist = Math.hypot(
          prop.standPoint.x - this.innPlayerPos.x,
          prop.standPoint.y - this.innPlayerPos.y,
        );
        if (dist < prop.radius + 0.15) {
          this.interactInnProp(prop.id, prop.label);
        } else {
          this.queueWalkTo(prop.standPoint, () => this.interactInnProp(prop.id, prop.label));
        }
        return;
      }
      if (station) {
        this.innFocusKey = null;
        const dist = Math.hypot(
          station.standPoint.x - this.innPlayerPos.x,
          station.standPoint.y - this.innPlayerPos.y,
        );
        if (dist < station.radius + 0.2) {
          this.handleInnZone(station.zone);
        } else {
          this.queueWalkTo(station.standPoint, () => this.handleInnZone(station.zone));
        }
        return;
      }
      this.innFocusKey = null;
      this.queueWalkTo(clampInnPos(world));
      return;
    }

    if (this.scene === 'mall') {
      const world = this.screenToWorld(mx, my);
      this.addTapRipple(mx, my);
      const prop = mallPropTapHit(world);
      const station = prop ? undefined : mallStationTapHit(world) ?? mallInteractableAt(world, 0.35);
      if (prop) {
        const dist = Math.hypot(
          prop.standPoint.x - this.mallPlayerPos.x,
          prop.standPoint.y - this.mallPlayerPos.y,
        );
        if (dist < prop.radius + 0.15) this.inspectWorldRelic(prop.id, prop.label);
        else this.queueWalkTo(prop.standPoint, () => this.inspectWorldRelic(prop.id, prop.label));
        return;
      }
      if (station) {
        const dist = Math.hypot(
          station.standPoint.x - this.mallPlayerPos.x,
          station.standPoint.y - this.mallPlayerPos.y,
        );
        if (dist < station.radius + 0.2) this.handleMallZone(station.zone);
        else this.queueWalkTo(station.standPoint, () => this.handleMallZone(station.zone));
        return;
      }
      this.queueWalkTo(clampMallPos(world));
      return;
    }

    if (this.scene === 'wilds') {
      const layout = this.wildsLayout();
      const world = paintedToWorld(mx, my, layout);
      const lore = wildsLoreTapHit(this.wildsLoreSites, world);
      const focusKey = lore ? `lore:${lore.id}` : null;
      if (focusKey && this.wildsFocusKey !== focusKey) {
        this.wildsFocusKey = focusKey;
        this.hint = `${lore!.label} — tap again to inspect`;
        return;
      }
      if (lore) {
        this.wildsFocusKey = null;
        const party = this.getPartyCharacters();
        const activeChar = party[this.activePartyIndex] ?? this.player;
        const activeEnt = this.entities.find((e) => e.id === activeChar.id);
        const pos = activeEnt?.pos ?? this.wildsPlayerPos;
        const dist = Math.hypot(lore.standPoint.x - pos.x, lore.standPoint.y - pos.y);
        if (dist < lore.radius + 0.2) this.inspectWildsLoreSite(lore);
        else this.queueWalkTo(lore.standPoint, () => this.inspectWildsLoreSite(lore));
        return;
      }
      this.wildsFocusKey = null;
      const touch = this.input.prefersPointer || this.input.lastPointerType !== 'mouse';
      const enemyHit = findEnemyAtPointer(this.entities, layout, mx, my, touch);
      const pickupHit = this.pickupAtScreen(mx, my, layout);
      if (pickupHit) {
        this.collectPickupOrb(pickupHit);
        return;
      }
      this.addTapRipple(mx, my);
      if (this.explorationDone) {
        const arrival = this.wildsArrivalPos();
        const ap = worldToPainted(arrival, layout);
        if (Math.hypot(ap.x - mx, ap.y - my) < 52) {
          this.openRunSummary();
          return;
        }
      }
      if (this.paused) {
        if (enemyHit) {
          this.queuedAim = { ...enemyHit.pos };
          this.queuedAttack = true;
          this.queuedPauseAction = 'attack';
        } else {
          this.queuedAim = world;
        }
        return;
      }
      if (enemyHit) {
        this.beginManualAttack(enemyHit.id);
        return;
      }
      this.queueWalkTo(world);
    }
  }

  beginManualAttack(enemyId: string): void {
    const enemy = this.entities.find((e) => e.id === enemyId && e.isEnemy && e.hp > 0);
    if (!enemy) return;
    const party = this.getPartyCharacters();
    const active = party[this.activePartyIndex] ?? this.player;
    const activeEnt = this.entities.find((e) => e.id === active.id);
    if (!activeEnt) return;
    const reachBonus = meleeReachForItem(active.magicItem) - 2.55;
    const inRange = enemiesInMeleeRange(this.entities, activeEnt.pos, 2.55, reachBonus).some(
      (e) => e.id === enemyId,
    );
    if (inRange && activeEnt.attackCooldown <= 0) {
      this.performBasicAttack(activeEnt, active, enemy.pos);
    } else {
      this.pendingAttackEnemyId = enemyId;
      this.queueWalkTo(enemy.pos, () => {
        const ent = this.entities.find((e) => e.id === active.id);
        const tgt = this.entities.find((e) => e.id === enemyId && e.hp > 0);
        if (ent && tgt) this.performBasicAttack(ent, active, tgt.pos);
        this.pendingAttackEnemyId = null;
      });
    }
  }

  performBasicAttack(activeEnt: ReturnType<typeof characterToEntity>, char: Character, aim: Vec2): void {
    activeEnt.facing = Math.atan2(aim.y - activeEnt.pos.y, aim.x - activeEnt.pos.x);
    const dmg = meleeAttack(this.entities, activeEnt, char, aim);
    activeEnt.attackCooldown = attackCooldownForItem(char.magicItem);
    this.attackLunge = 1;
    this.slashes.push({
      pos: { ...activeEnt.pos },
      angle: activeEnt.facing,
      life: 0.25,
      color: '#e4c068',
    });
    if (dmg > 0) {
      this.damageFloats.push({
        x: aim.x,
        y: aim.y,
        text: `-${Math.round(dmg)}`,
        life: 0.9,
      });
    }
  }

  acceptQuest(index: number): void {
    const q = this.quests[index];
    if (!q || q.active) return;
    q.active = true;
    this.overlay = null;
    const promoted = addSocialProgress(this.player, 14);
    this.hint = promoted
      ? `Promoted to ${promoted}! Quest accepted: ${q.title}`
      : `Quest accepted: ${q.title}`;
  }

  performSocketSwapIn(): void {
    const item = this.player.magicItem;
    if (this.socketSelectedPart !== null && this.pendingSwapPartId) {
      const idx = this.socketSelectedPart;
      const next = this.inventoryParts.find((p) => p.id === this.pendingSwapPartId);
      if (next) {
        const prev = item.partSlots[idx] ?? null;
        const slots = [...item.partSlots];
        slots[idx] = next;
        item.partSlots = slots;
        this.inventoryParts = this.inventoryParts.filter((p) => p.id !== next.id);
        if (prev) this.inventoryParts.push(prev);
        this.hint = `Swapped in ${next.name}`;
      }
      this.pendingSwapPartId = null;
    }
    if (this.socketSelectedGem !== null && this.pendingSwapGemId) {
      const idx = this.socketSelectedGem;
      const next = this.inventoryGems.find((g) => g.id === this.pendingSwapGemId);
      if (next) {
        const prev = item.gemSlots[idx] ?? null;
        const slots = [...item.gemSlots];
        slots[idx] = next;
        item.gemSlots = slots;
        this.inventoryGems = this.inventoryGems.filter((g) => g.id !== next.id);
        if (prev) this.inventoryGems.push(prev);
        this.hint = `Socketed ${next.name}`;
      }
      this.pendingSwapGemId = null;
    }
  }

  showPickupToast(text: string): void {
    this.pickupToastText = text;
    this.pickupToastTimer = 2.4;
    this.hint = text;
  }

  unsocketPart(slot: number): void {
    const item = this.player.magicItem;
    const prev = item.partSlots[slot];
    if (!prev) return;
    const slots = [...item.partSlots];
    slots[slot] = null;
    item.partSlots = slots;
    this.inventoryParts.push(prev);
    this.showPickupToast(`Unsocketed ${prev.name}`);
  }

  unsocketGem(slot: number): void {
    const item = this.player.magicItem;
    const prev = item.gemSlots[slot];
    if (!prev) return;
    const slots = [...item.gemSlots];
    slots[slot] = null;
    item.gemSlots = slots;
    this.inventoryGems.push(prev);
    this.showPickupToast(`Removed ${prev.name}`);
  }

  equipWeaponFromInventory(weaponInstanceId: string): void {
    const idx = this.inventoryWeapons.findIndex((w) => w.id === weaponInstanceId);
    if (idx < 0) return;
    const next = this.inventoryWeapons[idx]!;
    this.inventoryWeapons.splice(idx, 1);
    this.inventoryWeapons.push(cloneMagicItem(this.player.magicItem));
    this.player.magicItem = applyCanonicalWeaponTraits(cloneMagicItem(next));
    this.pendingSwapPartId = null;
    this.pendingSwapGemId = null;
    this.showPickupToast(`Equipped ${this.player.magicItem.name}`);
  }

  spawnLootOrbsAt(pos: Vec2, rolls: ReturnType<typeof rollEnemyGroundLoot>, scatterSeed: number): void {
    const rng = mulberry32(scatterSeed);
    rolls.forEach((roll, i) => {
      const resolved = resolveGroundLoot(roll);
      const angle = rng() * Math.PI * 2;
      const dist = 0.35 + rng() * 0.55 + i * 0.08;
      const orbPos = {
        x: pos.x + Math.cos(angle) * dist,
        y: pos.y + Math.sin(angle) * dist * 0.65,
      };
      if (resolved.part) {
        const part = resolved.part;
        this.pickups.push({
          pos: orbPos,
          kind: 'part',
          t: rng() * 6,
          amount: 1,
          label: part.name,
          payloadPart: part,
        });
      } else if (resolved.gem) {
        const gem = resolved.gem;
        this.pickups.push({
          pos: orbPos,
          kind: 'gem',
          t: rng() * 6,
          amount: 1,
          label: gem.name,
          payloadGem: gem,
        });
      } else if (resolved.weapon) {
        const weapon = resolved.weapon;
        weapon.id = `${weapon.id}_loot_${Math.floor(rng() * 1e9)}`;
        this.pickups.push({
          pos: orbPos,
          kind: 'weapon',
          t: rng() * 6,
          amount: 1,
          label: weapon.name,
          payloadWeapon: weapon,
        });
      } else {
        this.pickups.push({
          pos: orbPos,
          kind: resolved.kind === 'stamina' ? 'stamina' : 'mana',
          t: rng() * 6,
          amount: resolved.amount ?? 8,
          label: resolved.label,
        });
      }
    });
  }

  pickupAtScreen(mx: number, my: number, layout: ReturnType<typeof this.wildsLayout>): PickupOrb | null {
    const touch = this.input.prefersPointer || this.input.lastPointerType !== 'mouse';
    const radius = touch ? 52 : 36;
    let best: (typeof this.pickups)[0] | null = null;
    let bestD = Infinity;
    for (const o of this.pickups) {
      const p = worldToPainted(o.pos, layout);
      const d = Math.hypot(p.x - mx, p.y - my);
      if (d < radius && d < bestD) {
        best = o;
        bestD = d;
      }
    }
    return best;
  }

  collectPickupOrb(orb: PickupOrb, silent = false): void {
    if (orb.kind === 'part' && orb.payloadPart) {
      this.inventoryParts.push(orb.payloadPart);
      if (!silent) this.showPickupToast(`Picked up ${orb.payloadPart.name}`);
    } else if (orb.kind === 'gem' && orb.payloadGem) {
      this.inventoryGems.push(orb.payloadGem);
      if (!silent) this.showPickupToast(`Picked up ${orb.payloadGem.name}`);
    } else if (orb.kind === 'weapon' && orb.payloadWeapon) {
      this.inventoryWeapons.push(orb.payloadWeapon);
      if (!silent) this.showPickupToast(`Found ${orb.payloadWeapon.name}`);
    } else if (orb.kind === 'loot') {
      this.runLoot += Math.max(1, Math.round(orb.amount / 4));
      if (!silent) this.showPickupToast('Loot sparkle collected');
    } else {
      const party = this.getPartyCharacters();
      const active = this.entities.find(
        (e) => e.id === (party[this.activePartyIndex]?.id ?? 'player'),
      );
      if (active) {
        const manaMul = this.player.bobaBuff === 'matcha_flow' ? 1.3 : 1;
        if (orb.kind === 'mana')
          active.mana = Math.min(active.maxMana, active.mana + orb.amount * manaMul);
        else active.mana = Math.min(active.maxMana, active.mana + orb.amount * 0.5 * manaMul);
      }
      if (!silent) this.showPickupToast(orb.label ?? 'Orb collected');
    }
    this.pickups = this.pickups.filter((p) => p !== orb);
  }

  collectAllGroundLoot(autoToast = true): void {
    if (!this.pickups.length) return;
    const copy = [...this.pickups];
    this.pickups = [];
    for (const orb of copy) this.collectPickupOrb(orb, true);
    if (autoToast && copy.length) this.showPickupToast(`Auto-collected ${copy.length} ground items`);
  }

  clearingHostileAlive(clearingId: string): boolean {
    for (const patrol of this.wildsPatrols) {
      if (patrol.clearingId !== clearingId) continue;
      for (const mid of patrol.memberIds) {
        const e = this.entities.find((x) => x.id === mid);
        if (e && e.hp > 0) return true;
      }
    }
    const boss = this.entities.find((e) => e.id === `e_${clearingId}_boss`);
    return !!(boss && boss.hp > 0);
  }

  checkClearingChestLoot(): void {
    if (!this.wildsMap) return;
    const rng = mulberry32(this.wildsSeed ^ this.runTimer ^ 0xc41e);
    for (const cl of this.wildsMap.clearings) {
      if (cl.role === 'arrival' || this.wildsChestClaimed.has(cl.id)) continue;
      if (this.clearingHostileAlive(cl.id)) continue;
      const hadThreat =
        this.wildsPatrols.some((p) => p.clearingId === cl.id) || cl.hasMiniboss;
      if (!hadThreat && cl.loot < 2) continue;
      this.wildsChestClaimed.add(cl.id);
      const rolls = rollChestGroundLoot(rng, Math.max(1, Math.min(cl.loot, 4)));
      this.spawnLootOrbsAt(cl.center, rolls, this.wildsSeed ^ cl.id.charCodeAt(0));
      this.showPickupToast('Chest cleared — loot sparkles!');
    }
  }

  computeQueuedLabel(): string {
    if (!this.queuedAttack) {
      const touch = this.input.prefersPointer || this.viewW < 720;
      return touch ? 'Tap to queue your next action' : 'Click to queue your next action';
    }
    if (this.queuedPauseAction === 'heal') return 'Queued: Heal spell';
    if (this.queuedPauseAction === 'potion') return 'Queued: Healing potion';
    if (this.queuedPauseAction === 'shield') return 'Queued: Shield / Interrupt';
    if (!this.queuedAim) return 'Queued: Basic attack';
    let best: { name: string; d: number } | null = null;
    for (const e of this.entities.filter((en) => en.isEnemy && en.hp > 0)) {
      const d = Math.hypot(e.pos.x - this.queuedAim.x, e.pos.y - this.queuedAim.y);
      if (!best || d < best.d) best = { name: e.name, d };
    }
    return best ? `Queued: Arc Bolt → ${best.name}` : 'Queued: Basic attack';
  }

  handleUiAction(id: string): void {
    if (id === 'open_menu') {
      this.overlay = 'menu';
      return;
    }
    if (id === 'menu_resume' || id === 'menu_close') {
      this.overlay = null;
      return;
    }
    if (id === 'menu_backdrop') {
      this.overlay = null;
      return;
    }
    if (id === 'menu_character') {
      this.overlay = null;
      this.showCharacter = true;
      return;
    }
    if (id === 'menu_save') {
      saveToSlot(0, this.snapshot());
      this.saveToastTimer = 2.2;
      this.hint = 'Saved to Slot 1';
      return;
    }
    if (id === 'menu_new_hero') {
      localStorage.removeItem('mocalocus_autosave_v1');
      this.overlay = null;
      this.showCharacter = false;
      this.initCreate();
      return;
    }
    if (id === 'character_close') {
      this.showCharacter = false;
      return;
    }
    if (id === 'overlay_close' || id === 'socket_close') {
      this.overlay = null;
      return;
    }
    if (id === 'open_socket_swapper') {
      this.overlay = 'socket_swapper';
      this.socketSelectedPart = 0;
      this.workshopTab = 'sockets';
      this.workshopStashPage = 0;
      return;
    }
    if (id === 'workshop_tab_sockets') {
      this.workshopTab = 'sockets';
      return;
    }
    if (id === 'workshop_tab_stash') {
      this.workshopTab = 'stash';
      return;
    }
    if (id === 'workshop_stash_prev') {
      this.workshopStashPage = Math.max(0, this.workshopStashPage - 1);
      return;
    }
    if (id === 'workshop_stash_next') {
      const max = this.workshopStashMaxPages();
      this.workshopStashPage = Math.min(this.workshopStashPage + 1, max - 1);
      return;
    }
    if (id.startsWith('quest_accept_')) {
      this.acceptQuest(Number(id.split('_').pop()));
      return;
    }
    if (id === 'conflict_fight') this.resolveConflict('fight');
    if (id === 'conflict_talk') this.resolveConflict('talk');
    if (id === 'conflict_mutation') this.resolveConflict('mutation');
    if (id === 'conflict_bribe') this.resolveConflict('bribe');
    if (id === 'conflict_friend') this.resolveConflict('friend');
    if (id === 'combat_pause_toggle') {
      if (this.paused && this.queuedAttack) this.fireQueuedAttack();
      this.paused = !this.paused;
      if (!this.paused) this.queuedPauseAction = null;
      return;
    }
    if (id === 'combat_queue_action') {
      this.queuedAttack = true;
      this.queuedPauseAction = this.queuedPauseAction ?? 'attack';
      return;
    }
    if (id === 'combat_basic') {
      if (this.paused) {
        this.queuedAttack = true;
        this.queuedPauseAction = 'attack';
      } else {
        const party = this.getPartyCharacters();
        const active = party[this.activePartyIndex] ?? this.player;
        const activeEnt = this.entities.find((e) => e.id === active.id);
        const pos = activeEnt?.pos ?? this.wildsPlayerPos;
        const target =
          this.nearestEnemyInMeleeRange(pos) ?? this.nearestEnemyTo(pos);
        if (target) this.beginManualAttack(target.id);
      }
      return;
    }
    if (id === 'combat_skill') {
      if (this.paused) {
        this.queuedPauseAction = 'skill';
        this.queuedAttack = true;
      }
      return;
    }
    if (id === 'combat_shield') {
      if (this.paused) {
        this.queuedPauseAction = 'shield';
        this.queuedAttack = true;
      } else {
        this.combatShieldPulse = true;
      }
      return;
    }
    if (id === 'combat_heal') {
      this.triggerCombatHeal();
      return;
    }
    if (id === 'combat_potion') {
      this.triggerCombatPotion();
      return;
    }
    if (id === 'combat_dash') {
      if (!this.paused && this.dashCooldown <= 0) {
        this.dashBurstTimer = 0.22;
        this.dashCooldown = 0.55;
      }
      return;
    }
    if (id.startsWith('roster_slot_')) {
      const cid = id.replace('roster_slot_', '');
      const c = this.companions.find((x) => x.id === cid);
      if (c) c.formationSlot = cycleFormationSlot(c.formationSlot);
      return;
    }
    if (id === 'ghost_resurrect') {
      this.resurrectFromGhostDimension();
      return;
    }
    if (id === 'run_summary_return') {
      this.finalizeReturnToInn();
      return;
    }
    if (id === 'open_party_roster') {
      this.overlay = 'party_roster';
      return;
    }
    if (id.startsWith('stance_')) {
      const stance = id.replace('stance_', '') as Stance;
      if (stance === 'attack' || stance === 'defend' || stance === 'heal') {
        setCompanionStance(
          this.companions,
          this.partyIds,
          stance,
          this.stanceFocusCompanionId,
        );
      }
      return;
    }
    if (id.startsWith('roster_recruit_') || id.startsWith('inspect_recruit_')) {
      const cid = companionIdFromPartyAction(id);
      const c = cid ? this.companions.find((x) => x.id === cid) : undefined;
      if (c) this.applyRecruit(c);
      return;
    }
    if (id.startsWith('roster_dismiss_') || id.startsWith('inspect_dismiss_')) {
      const cid = companionIdFromPartyAction(id);
      const c = cid ? this.companions.find((x) => x.id === cid) : undefined;
      if (c) this.applyDismiss(c);
      return;
    }
    if (id.startsWith('party_member_')) {
      const memberId = id.replace('party_member_', '');
      if (this.scene === 'wilds') {
        const party = this.getPartyCharacters();
        const idx = party.findIndex((c) => c.id === memberId);
        if (idx >= 0) {
          this.activePartyIndex = clampPartySwitchIndex(
            idx,
            party,
            this.entities,
            this.activePartyIndex,
          );
        }
        if (memberId !== 'player') this.stanceFocusCompanionId = memberId;
      }
      return;
    }
    if (id === 'socket_swap_in') {
      this.performSocketSwapIn();
      return;
    }
    if (id.startsWith('select_part_slot_')) {
      this.socketSelectedPart = Number(id.split('_').pop());
      this.socketSelectedGem = null;
      return;
    }
    if (id.startsWith('select_gem_slot_')) {
      this.socketSelectedGem = Number(id.split('_').pop());
      this.socketSelectedPart = null;
      return;
    }
    if (id.startsWith('inv_part_')) {
      this.pendingSwapPartId = id.replace('inv_part_', '');
      return;
    }
    if (id.startsWith('inv_gem_')) {
      this.pendingSwapGemId = id.replace('inv_gem_', '');
      return;
    }
    if (id.startsWith('unsocket_part_')) {
      this.unsocketPart(Number(id.split('_').pop()));
      return;
    }
    if (id.startsWith('unsocket_gem_')) {
      this.unsocketGem(Number(id.split('_').pop()));
      return;
    }
    if (id.startsWith('equip_weapon_')) {
      this.equipWeaponFromInventory(id.replace('equip_weapon_', ''));
      return;
    }
    if (id === 'hub_emote_sip') this.handleHubEmote('sip');
    if (id === 'hub_emote_dance') this.handleHubEmote('dance');
    if (id === 'hub_emote_wave') this.handleHubEmote('wave');
    if (id === 'hub_emote_peace') this.handleHubEmote('peace');
    if (id === 'portal_travel_wilds') {
      this.overlay = null;
      if (this.quests.some((q) => q.active)) this.startWilds('standard');
      else this.hint = 'Accept a quest at the Quest Board first';
    }
    if (id === 'portal_travel_mall') {
      this.overlay = null;
      if (canAccessPortalMall(this.player)) this.enterMall();
      else this.hint = 'Reach Apprentice rank or buy a Portal Mall Pass at the bar';
    }
    if (id === 'boba_taro') this.pickBobaBuff('taro_shield');
    if (id === 'boba_matcha') this.pickBobaBuff('matcha_flow');
    if (id === 'boba_mango') this.pickBobaBuff('mango_dash');
    if (id === 'innkeeper_rumor') {
      const prev = this.rumorIndex;
      this.rumorIndex = (this.rumorIndex + 1) % INNKEEPER_RUMORS.length;
      const codexId = RUMOR_CODEX_UNLOCK[prev] ?? RUMOR_CODEX_UNLOCK[this.rumorIndex] ?? null;
      if (codexId) this.unlockCodexEntry(codexId);
    }
    if (id === 'open_codex' || id === 'menu_codex') {
      this.overlay = 'codex';
      return;
    }
    if (id.startsWith('region_select_')) {
      const regionId = id.replace('region_select_', '');
      if (canAccessRegion(this.player, regionId)) {
        this.player.activeRegionId = regionId;
        if (!this.quests.some((q) => q.active)) {
          this.quests = questsForRegion(regionId);
        }
        this.hint = `Expedition region set: ${regionById(regionId)?.name ?? regionId}`;
      }
      return;
    }
    if (id === 'innkeeper_tab_boba') {
      this.innkeeperTab = 'boba';
      return;
    }
    if (id === 'innkeeper_tab_healer') {
      this.innkeeperTab = 'healer';
      return;
    }
    if (id.startsWith('mutation_cleanse_')) {
      const mid = id.replace('mutation_cleanse_', '');
      if (cleanseMutation(this.player, mid)) {
        this.hint = `Cleansed ${MUTATIONS[mid]?.name ?? mid} for ${MUTATION_CLEANSE_FEE}g`;
      } else {
        this.hint = `Cannot cleanse — need ${MUTATION_CLEANSE_FEE}g and a semi-permanent trait`;
      }
      return;
    }
    if (id.startsWith('mutation_lock_')) {
      const mid = id.replace('mutation_lock_', '');
      if (lockInMutation(this.player, mid)) {
        this.hint = `Locked in ${MUTATIONS[mid]?.name ?? mid} forever!`;
      } else {
        this.hint = `Cannot lock — need ${MUTATION_LOCK_IN_FEE}g and a semi-permanent trait`;
      }
      return;
    }
    if (id === 'buy_mall_pass' && this.player.gold >= PORTAL_MALL_PASS_COST) {
      this.player.gold -= PORTAL_MALL_PASS_COST;
      this.player.portalMallPass = true;
      this.hint = 'Permanent Portal Mall access unlocked (DR-171) — your pass never expires!';
    }
    if (id === 'mall_return_inn') {
      this.scene = 'inn';
      this.overlay = null;
      this.hint = 'Back in the sunlit Inn — boba steam hugs you hello';
    }
    if (id === 'mall_start_expedition') {
      this.overlay = null;
      if (this.quests.some((q) => q.active)) this.startWilds('mall_expedition');
      else this.hint = 'Grab a quest slip before riding the Mall gate';
    }
    if (id.startsWith('buy_boutique_part_')) {
      const partId = id.replace('buy_boutique_part_', '');
      const offer = BOUTIQUE_PART_OFFERS.find((o) => o.part.id === partId);
      if (!offer) return;
      if (this.player.gold < offer.gold) {
        this.hint = `Need ${offer.gold} gold for ${offer.part.name}`;
        return;
      }
      this.player.gold -= offer.gold;
      this.inventoryParts.push({ ...offer.part });
      this.hint = `Purchased ${offer.part.name} — find it in socket inventory`;
    }
    if (id.startsWith('buy_boutique_chaos_')) {
      const chaosId = id.replace('buy_boutique_chaos_', '');
      const offer = BOUTIQUE_CHAOS_OFFERS.find((o) => o.id === chaosId);
      if (!offer) return;
      if (this.player.gold < offer.gold) {
        this.hint = `Need ${offer.gold} gold for chaos gear`;
        return;
      }
      if (this.player.mutationIds.includes(offer.mutationId)) {
        this.hint = 'You already carry that chaos mutation!';
        return;
      }
      this.player.gold -= offer.gold;
      this.player.mutationIds = [...this.player.mutationIds, offer.mutationId].slice(0, 6);
      markMutationSemi(this.player, offer.mutationId);
      this.hint = `Acquired ${offer.label} — semi-permanent chaos trait`;
    }
  }

  handleOverlayInput(): void {
    if (this.overlay === 'quest_board') {
      if (this.input.consumePress('1')) this.acceptQuest(0);
      if (this.input.consumePress('2')) this.acceptQuest(1);
      if (this.input.consumePress('3')) this.acceptQuest(2);
    }
    if (this.overlay === 'conflict') {
      if (this.input.consumePress('1')) this.resolveConflict('fight');
      if (this.input.consumePress('2')) this.resolveConflict('talk');
      if (this.input.consumePress('3')) this.resolveConflict('mutation');
      if (this.input.consumePress('4')) this.resolveConflict('bribe');
      if (this.input.consumePress('5')) this.resolveConflict('friend');
    }
    if (this.overlay === 'recruit') {
      this.companions.forEach((c, i) => {
        if (this.input.consumePress(String(i + 1))) this.toggleRecruit(c);
      });
    }
    if (this.overlay === 'species' && this.player.gold >= SPECIES_CHANGE_COST) {
      const ids: SpeciesId[] = [
        'rainbow_goblin',
        'elemental_elf',
        'material_gnome',
        'hibi',
        'goli',
      ];
      ids.forEach((sid, i) => {
        if (this.input.consumePress(String(i + 1))) {
          this.player.gold -= SPECIES_CHANGE_COST;
          this.player.species = sid;
          this.overlay = null;
        }
      });
    }
    if (this.overlay === 'merchant_gear' && this.input.consumePress('e')) {
      this.buyConsumable();
    }
    if (this.overlay === 'ghost_dimension' || this.overlay === 'run_summary') {
      if (this.input.consumePress('enter') || this.input.consumePress(' ')) {
        if (this.overlay === 'ghost_dimension') this.resurrectFromGhostDimension();
        else this.finalizeReturnToInn();
      }
    }
    if (this.input.consumeClick()) {
      const mx = this.input.mouseX;
      const my = this.input.mouseY;
      const priority = [
        'ghost_resurrect',
        'run_summary_return',
        'open_menu',
        'open_party_roster',
        'menu_close',
        'menu_resume',
        'menu_character',
        'menu_save',
        'menu_new_hero',
        'combat_pause_toggle',
        'combat_queue_action',
        'combat_dash',
        'combat_basic',
        'combat_skill',
        'combat_shield',
        'combat_heal',
        'combat_potion',
        'stance_attack',
        'stance_defend',
        'stance_heal',
        'overlay_close',
        'character_close',
        'socket_close',
        'socket_swap_in',
      ];
      let consumed = false;
      for (const pid of priority) {
        if (!this.uiRegionAllowedDuringOverlay(pid)) continue;
        const pr = this.uiRegions.find((r) => r.id === pid && pointInRegion(mx, my, r));
        if (pr) {
          this.handleUiAction(pr.id);
          consumed = true;
          break;
        }
      }
      if (!consumed) {
        const interactive = this.uiRegions.filter((r) => {
          if (!this.uiRegionAllowedDuringOverlay(r.id)) return false;
          if (r.id === 'menu_backdrop') return false;
          return true;
        });
        for (const r of interactive) {
          if (pointInRegion(mx, my, r)) {
            this.handleUiAction(r.id);
            consumed = true;
            break;
          }
        }
      }
      if (!consumed) {
        const backdrop = this.uiRegions.find(
          (r) => r.id === 'menu_backdrop' && pointInRegion(mx, my, r),
        );
        if (backdrop) {
          this.handleUiAction('menu_backdrop');
          consumed = true;
        }
      }
      if (!consumed && !this.overlay) this.handleScenePointerTap(mx, my);
    }
  }

  handleCreateUiAction(id: string): void {
    const speciesList: SpeciesId[] = [
      'rainbow_goblin',
      'elemental_elf',
      'material_gnome',
      'hibi',
      'goli',
    ];
    const stats: StatKey[] = ['health', 'mana', 'strength', 'magic', 'charm', 'agility'];
    if (id === 'create_species_prev') {
      const i = speciesList.indexOf(this.createSpecies);
      this.createSpecies = speciesList[(i - 1 + speciesList.length) % speciesList.length]!;
    } else if (id === 'create_species_next') {
      const i = speciesList.indexOf(this.createSpecies);
      this.createSpecies = speciesList[(i + 1) % speciesList.length]!;
    } else if (id === 'create_palette_up') {
      this.createPalette = (this.createPalette + 1) % 6;
    } else if (id === 'create_palette_down') {
      this.createPalette = (this.createPalette + 5) % 6;
    } else if (id === 'create_name_edit') {
      const next = window.prompt('Hero name', this.createName || 'Wanderer');
      if (next !== null && next.trim()) this.createName = next.trim().slice(0, 24);
    } else if (id === 'create_name_random') {
      this.createNameRandomIdx = (this.createNameRandomIdx + 1) % RANDOM_HERO_NAMES.length;
      this.createName = RANDOM_HERO_NAMES[this.createNameRandomIdx]!;
    } else if (id === 'create_begin') {
      this.finishCharacterCreation();
    } else if (id.startsWith('create_stat_')) {
      const parts = id.split('_');
      const dir = parts[parts.length - 1];
      const st = parts.slice(2, -1).join('_') as StatKey;
      if (!stats.includes(st)) return;
      if (dir === 'plus' && this.createPointsLeft > 0) {
        this.createAlloc[st] = (this.createAlloc[st] ?? 0) + 1;
        this.createPointsLeft--;
      } else if (dir === 'minus' && (this.createAlloc[st] ?? 0) > 0) {
        this.createAlloc[st] = (this.createAlloc[st] ?? 0) - 1;
        this.createPointsLeft++;
      }
    }
  }

  finishCharacterCreation(): void {
    this.player = createPlayer(
      this.createName,
      this.createSpecies,
      this.createPalette,
      this.createAlloc,
    );
    this.companions = INN_NPCS.map((n) =>
      createNpcCompanion(n.id, n.name, n.species, this.player.level),
    );
    this.player.activeRegionId = DEFAULT_REGION_ID;
    this.quests = questsForRegion(DEFAULT_REGION_ID);
    this.scene = 'inn';
    this.partyIds = [];
    this.innCompanionPos = {};
    this.player.innCastSeed = Math.floor(Math.random() * 1_000_000_000);
    this.regionsCleared = [];
    this.innCastCache = null;
    this.hint = 'Welcome to Abobatheosis Inn — tap adventurers to recruit';
  }

  initCreate(): void {
    this.scene = 'create';
    this.createName = 'Wanderer';
    this.createSpecies = 'rainbow_goblin';
    this.createPointsLeft = STAT_POINTS_AT_CREATE;
    this.createAlloc = {};
    this.createNameRandomIdx = 0;
  }

  loadSnapshot(s: GameSnapshot): void {
    this.player = s.player;
    if (this.player.healingPotions === undefined) this.player.healingPotions = 5;
    this.companions =
      s.companions?.length > 0
        ? s.companions
        : INN_NPCS.map((n) => createNpcCompanion(n.id, n.name, n.species, this.player.level));
    this.partyIds = s.partyIds ?? [];
    for (const id of this.partyIds) {
      const c = this.companions.find((x) => x.id === id);
      if (c) c.recruited = true;
    }
    this.innCompanionPos = {};
    for (const id of this.partyIds) this.ensureInnCompanionPos(id);
    this.quests = s.quests;
    this.inventoryParts = s.inventoryParts;
    this.inventoryGems = s.inventoryGems;
    this.inventoryWeapons = s.inventoryWeapons ?? [];
    this.runLoot = s.runLoot;
    this.wildsSeed = s.wildsSeed;
    this.runNumber = Math.max(1, s.runNumber ?? 1);
    this.completedRuns = s.completedRuns ?? 0;
    this.regionsCleared = s.regionsCleared ?? [];
    if (s.innCastSeed != null) this.player.innCastSeed = s.innCastSeed;
    this.explorationDone = s.explorationDone;
    this.scene = s.scene === 'wilds' || s.scene === 'mall' ? 'inn' : s.scene;
    this.wildsRunMode = s.wildsRunMode ?? 'standard';
    this.rumorIndex = s.rumorIndex ?? 0;
    if (s.activeRegionId) this.player.activeRegionId = s.activeRegionId;
    if (s.codexUnlocked?.length) this.player.codexUnlocked = [...s.codexUnlocked];
    if (this.player.portalMallPass === undefined) this.player.portalMallPass = false;
    if (this.player.bobaBuff === undefined) this.player.bobaBuff = null;
    if (!this.player.codexUnlocked) this.player.codexUnlocked = [];
    if (!this.player.mutationBindings) this.player.mutationBindings = {};
    if (!this.player.activeRegionId) this.player.activeRegionId = DEFAULT_REGION_ID;
    if (this.player.innCastSeed == null) this.player.innCastSeed = Math.floor(Math.random() * 1_000_000_000);
    this.innCastCache = null;
    if (this.player.codexUnlocked.length === 0 && !this.quests.some((q) => q.id.includes('_outskirts_'))) {
      const region = this.player.activeRegionId;
      if (!this.quests.some((q) => q.id.startsWith(`q_${region}_`))) {
        this.quests = questsForRegion(region);
      }
    }
  }

  unlockCodexEntry(entryId: string, toastLabel?: string): boolean {
    if (!CODEX_ENTRIES[entryId]) return false;
    if (!this.player.codexUnlocked) this.player.codexUnlocked = [];
    if (this.player.codexUnlocked.includes(entryId)) return false;
    this.player.codexUnlocked.push(entryId);
    const title = CODEX_ENTRIES[entryId]!.title;
    this.codexToastText = toastLabel ?? `Codex: ${title}`;
    this.codexToastTimer = 3.2;
    this.hint = this.codexToastText;
    addSocialProgress(this.player, 3);
    return true;
  }

  inspectWorldRelic(propId: string, label: string): void {
    const codexMap: Record<string, string> = {
      relic_war_banner: 'relic_war_banner',
      relic_trade_seal: 'relic_trade_seal',
    };
    const lines = INN_PROP_LORE[propId] ?? [`${label} hums with storybook static.`];
    const line = lines[Math.floor(Math.random() * lines.length)]!;
    this.unlockCodexEntry(codexMap[propId] ?? propId, `Codex updated — ${label}`);
    this.hint = line;
  }

  inspectWildsLoreSite(site: WildsLoreSite): void {
    this.unlockCodexEntry(site.codexId, `Codex: ${site.label}`);
    if (site.kind === 'chaos_shrine') {
      const pool = Object.keys(MUTATIONS).filter((id) => !this.player.mutationIds.includes(id));
      if (pool.length) {
        const rng = mulberry32(this.wildsSeed ^ this.runTimer ^ 0x5e11e1);
        const pick = pool[Math.floor(rng() * pool.length)]!;
        this.player.mutationIds = [...this.player.mutationIds, pick].slice(0, 6);
        markMutationSemi(this.player, pick);
        this.hint = `Shrine surge! Semi-permanent ${MUTATIONS[pick]?.name ?? pick}`;
      } else {
        this.hint = 'Shrine flickers — you already overflow with chaos.';
      }
    } else {
      this.hint = 'Monolith runes etch into memory — check your Codex.';
    }
  }

  snapshot(): GameSnapshot {
    return {
      version: 6,
      player: this.player,
      companions: this.companions,
      partyIds: this.partyIds,
      quests: this.quests,
      inventoryParts: this.inventoryParts,
      inventoryGems: this.inventoryGems,
      inventoryWeapons: this.inventoryWeapons,
      runLoot: this.runLoot,
      wildsSeed: this.wildsSeed,
      runNumber: this.runNumber,
      completedRuns: this.completedRuns,
      scene: this.scene === 'mall' ? 'inn' : this.scene,
      explorationDone: this.explorationDone,
      wildsRunMode: this.wildsRunMode,
      rumorIndex: this.rumorIndex,
      activeRegionId: this.player.activeRegionId,
      codexUnlocked: this.player.codexUnlocked,
      innCastSeed: this.player.innCastSeed,
      regionsCleared: this.regionsCleared,
    };
  }

  getInnCast(): InnAdventurer[] {
    if (!this.innCastCache) {
      const seed = this.player.innCastSeed ?? 42;
      this.innCastCache = generateInnCast(seed, 9);
    }
    return this.innCastCache;
  }

  pushHubBubble(key: string, text: string, world: Vec2, duration = 2.8): void {
    this.hubSpeechBubbles = this.hubSpeechBubbles.filter((b) => b.key !== key);
    this.hubSpeechBubbles.push({ key, text, timer: duration, wx: world.x, wy: world.y });
  }

  triggerInnDanceCheer(): void {
    const dc = INN_HALL.danceCenter;
    let cheers = 0;
    const cheerCap = 2;
    for (const adv of this.getInnCast()) {
      if (cheers >= cheerCap) break;
      const pos = this.innMillPos[adv.id] ?? { x: dc.x, y: dc.y };
      const dist = Math.hypot(pos.x - dc.x, pos.y - dc.y);
      if (adv.behavior === 'dance' || dist < 5.5) {
        const line =
          adv.behavior === 'dance'
            ? randomCastLine('dance')
            : '👏 The floor approves!';
        const anchor = {
          x: dc.x + (cheers - 0.5) * 1.1,
          y: dc.y + 0.35 + cheers * 0.25,
        };
        this.pushHubBubble(adv.id, line, anchor);
        cheers++;
      }
    }
  }

  getInnMascotPositions(): { id: string; pos: Vec2 }[] {
    const ids = unlockedMascotIds(this.completedRuns, this.regionsCleared);
    const base = INN_HALL.hearthCenter;
    return ids.map((id, i) => {
      const off = mascotHomeOffset(i);
      return { id, pos: { x: base.x + off.x, y: base.y + off.y } };
    });
  }

  interactInnCast(castId: string): void {
    const adv = this.getInnCast().find((c) => c.id === castId);
    if (!adv) return;
    const pos = this.innMillPos[castId] ?? { x: 20, y: 13 };
    const line = randomCastLine(adv.behavior);
    this.pushHubBubble(castId, `${adv.name}: ${line}`, pos);
    this.hint = adv.name;
    if (adv.behavior === 'dance') {
      this.danceCelebrateTimer = Math.max(this.danceCelebrateTimer, 1.5);
    }
  }

  interactInnMascot(mascotId: string): void {
    const def = mascotDef(mascotId);
    const pos =
      this.getInnMascotPositions().find((m) => m.id === mascotId)?.pos ?? INN_HALL.hearthCenter;
    const line = def?.flavor[Math.floor(Math.random() * (def?.flavor.length ?? 1))] ?? '*sparkle*';
    this.pushHubBubble(mascotId, line, pos, 3.2);
    this.mascotSparkleId = mascotId;
    this.mascotSparkleTimer = 1.4;
    this.hint = def?.name ?? 'Mascot';
    addSocialProgress(this.player, 2);
  }

  tick(dt: number): void {
    this.time += dt;
    if (this.saveToastTimer > 0) this.saveToastTimer = Math.max(0, this.saveToastTimer - dt);
    if (this.codexToastTimer > 0) this.codexToastTimer = Math.max(0, this.codexToastTimer - dt);
    if (this.pickupToastTimer > 0) this.pickupToastTimer = Math.max(0, this.pickupToastTimer - dt);
    if (this.mascotSparkleTimer > 0) this.mascotSparkleTimer = Math.max(0, this.mascotSparkleTimer - dt);
    this.hubSpeechBubbles = this.hubSpeechBubbles
      .map((b) => ({ ...b, timer: b.timer - dt }))
      .filter((b) => b.timer > 0);
    if (this.input.consumePress('f5')) {
      saveToSlot(0, this.snapshot());
      this.hint = 'Saved to Slot 1';
    }
    if (this.input.consumePress('escape')) {
      if (this.overlay === 'ghost_dimension' || this.overlay === 'run_summary') {
        /* must confirm via resurrect / return buttons */
      } else if (this.overlay === 'socket_swapper') this.overlay = null;
      else if (this.overlay) this.overlay = null;
      else if (this.showCharacter) this.showCharacter = false;
      else this.overlay = this.overlay === 'menu' ? null : 'menu';
    }
    if (this.input.consumePress('c')) this.showCharacter = !this.showCharacter;

    if (this.scene === 'create') {
      this.updateCreate();
    } else if (this.scene === 'inn') {
      this.updateInn(dt);
    } else if (this.scene === 'mall') {
      this.updateMall(dt);
    } else if (this.scene === 'wilds') {
      this.updateWilds(dt);
    }
    if (this.scene !== 'create') this.handleOverlayInput();
    this.input.endFrame();
    if (this.player && this.scene !== 'create') {
      autosave(this.snapshot());
    }
  }

  updateCreate(): void {
    const speciesList: SpeciesId[] = [
      'rainbow_goblin',
      'elemental_elf',
      'material_gnome',
      'hibi',
      'goli',
    ];
    if (this.input.consumePress('arrowleft') || this.input.consumePress('a')) {
      const i = speciesList.indexOf(this.createSpecies);
      this.createSpecies = speciesList[(i - 1 + speciesList.length) % speciesList.length]!;
    }
    if (this.input.consumePress('arrowright') || this.input.consumePress('d')) {
      const i = speciesList.indexOf(this.createSpecies);
      this.createSpecies = speciesList[(i + 1) % speciesList.length]!;
    }
    if (this.input.consumePress('arrowup')) this.createPalette = (this.createPalette + 1) % 6;
    if (this.input.consumePress('arrowdown')) this.createPalette = (this.createPalette + 5) % 6;
    const stats: StatKey[] = ['health', 'mana', 'strength', 'magic', 'charm', 'agility'];
    stats.forEach((st, idx) => {
      if (this.input.consumePress(String((idx % 6) + 1)) && this.createPointsLeft > 0) {
        this.createAlloc[st] = (this.createAlloc[st] ?? 0) + 1;
        this.createPointsLeft--;
      }
    });
    if (this.input.consumePress('enter')) this.finishCharacterCreation();

    if (this.input.consumeClick()) {
      const mx = this.input.mouseX;
      const my = this.input.mouseY;
      for (const r of this.uiRegions) {
        if (pointInRegion(mx, my, r)) {
          this.handleCreateUiAction(r.id);
          break;
        }
      }
    }
  }

  updateInn(dt: number): void {
    let move = this.input.movement;
    if (this.walkTarget && !(move.x || move.y)) {
      const dx = this.walkTarget.x - this.innPlayerPos.x;
      const dy = this.walkTarget.y - this.innPlayerPos.y;
      const d = Math.hypot(dx, dy);
      const destZone = INN_INTERACTABLES.find(
        (z) =>
          Math.hypot(z.standPoint.x - this.walkTarget!.x, z.standPoint.y - this.walkTarget!.y) <
          0.08,
      );
      const withinDestZone =
        destZone &&
        Math.hypot(
          destZone.standPoint.x - this.innPlayerPos.x,
          destZone.standPoint.y - this.innPlayerPos.y,
        ) < destZone.radius;
      if (d < 0.35 || (this.walkOnArrive && withinDestZone)) {
        const done = this.walkOnArrive;
        this.walkTarget = null;
        this.walkOnArrive = null;
        done?.();
      } else {
        move = { x: dx / d, y: dy / d };
      }
    } else if (move.x || move.y) {
      this.walkTarget = null;
      this.walkOnArrive = null;
    }
    const innSpeed = 5.4;
    const dx = move.x * innSpeed * dt;
    const dy = move.y * innSpeed * dt;
  this.innPlayerPos = moveInnWithSlide(this.innPlayerPos, dx, dy);
    const camLerp = Math.min(1, dt * 5);
    this.innCam.x += (this.innPlayerPos.x - this.innCam.x) * camLerp;
    this.innCam.y += (this.innPlayerPos.y - this.innCam.y) * camLerp;
    this.innCam = clampInnCamera(this.innCam, this.viewW, this.viewH);

    const recruits = this.partyIds
      .map((id) => this.companions.find((c) => c.id === id))
      .filter((c): c is Companion => !!c);
    const formMap = buildFormationTargetMap(this.innPlayerPos, this.partyIds, this.companions);
    recruits.forEach((c) => {
      this.ensureInnCompanionPos(c.id);
      const pos = this.innCompanionPos[c.id]!;
      const target = formMap.get(c.id) ?? this.innPlayerPos;
      const follow = Math.min(1, dt * 4.5);
      pos.x += (target.x - pos.x) * follow;
      pos.y += (target.y - pos.y) * follow;
      const clamped = clampInnPos(pos);
      this.innCompanionPos[c.id] = clamped;
    });

    for (const n of INN_NPC_HOME) {
      const focused = this.innFocusKey === `npc:${n.id}`;
      if (!this.innMillPos[n.id]) this.innMillPos[n.id] = { ...n.pos };
      if (focused) continue;
      const wpIdx = this.innMillWp[n.id] ?? Math.floor(Math.random() * INN_MILL_WAYPOINTS.length);
      const wp = INN_MILL_WAYPOINTS[wpIdx % INN_MILL_WAYPOINTS.length]!;
      const cur = this.innMillPos[n.id]!;
      const mdx = wp.x - cur.x;
      const mdy = wp.y - cur.y;
      const md = Math.hypot(mdx, mdy);
      if (md < 0.35) {
        this.innMillWp[n.id] = (wpIdx + 1) % INN_MILL_WAYPOINTS.length;
      } else {
        const step = Math.min(1, dt * 0.55);
        cur.x += (mdx / md) * step;
        cur.y += (mdy / md) * step;
        this.innMillPos[n.id] = clampInnPos(cur);
      }
    }

    if (!this.overlay && this.input.consumePress('e')) {
      const hit = INN_INTERACTABLES.find(
        (z) =>
          Math.hypot(z.standPoint.x - this.innPlayerPos.x, z.standPoint.y - this.innPlayerPos.y) <
          z.radius,
      );
      if (hit) this.handleInnZone(hit.zone);
    }
    if (
      this.input.lastPointerType === 'mouse' &&
      !this.overlay &&
      !this.walkTarget
    ) {
      const world = this.screenToWorld(this.input.mouseX, this.input.mouseY);
      const npcMap = new Map(INN_NPCS.map((n) => [n.id, this.innNpcWorldPos(n.id)]));
      const hoverProp = innPropTapHit(world);
      const hoverZone = hoverProp
        ? null
        : innStationTapHit(world) ?? innInteractableAt(world, 0.45);
      const hoverNpc = hoverProp || hoverZone ? null : innNpcAt(world, npcMap, 0.65);
      if (hoverProp || hoverZone || hoverNpc) {
        const key = hoverProp
          ? `prop:${hoverProp.id}`
          : hoverZone
            ? `zone:${hoverZone.zone}`
            : `npc:${hoverNpc}`;
        if (this.innFocusKey !== key) this.innFocusKey = key;
      } else if (!this.input.mouseDown) {
        this.innFocusKey = null;
      }
      const near = innInteractableAt(this.innPlayerPos, 0.15);
      if (near) this.hint = `${near.label} — [E] or tap twice`;
      else if (this.innFocusKey?.startsWith('npc:')) {
        const id = this.innFocusKey.slice(4);
        const c = this.companions.find((x) => x.id === id);
        if (c) this.hint = `${c.name} — tap again to visit`;
      } else if (hoverZone) this.hint = `${hoverZone.label} — tap again to go`;
    }
    if (this.danceCelebrateTimer > 0) this.danceCelebrateTimer -= dt;
    if (this.hubEmoteSpin > 0) this.hubEmoteSpin -= dt;
    if (this.innSipTimer > 0) this.innSipTimer -= dt;
    if (isOnDanceFloor(this.innPlayerPos) && !this.walkTarget) {
      this.danceCelebrateTimer = Math.max(this.danceCelebrateTimer, 0.15);
    }
    const dc = INN_HALL.danceCenter;
    const castList = this.getInnCast();
    castList.forEach((adv, idx) => {
      if (!this.innMillPos[adv.id]) {
        this.innMillPos[adv.id] = clampInnPos({
          x: 14.5 + (idx % 5) * 2.15 + adv.waypointBias * 0.12,
          y: 10.8 + Math.floor(idx / 5) * 1.35 + (adv.palette % 3) * 0.22,
        });
      }
      const pos = this.innMillPos[adv.id]!;
      let target: Vec2;
      let speed = 0.45;
      if (adv.behavior === 'dance' || (this.danceCelebrateTimer > 0 && adv.behavior === 'chat')) {
        const orbit = this.danceCelebrateTimer > 0 ? 1.8 : 2.4;
        const a = this.time * 1.6 + adv.waypointBias;
        target = { x: dc.x + Math.cos(a) * orbit, y: dc.y + Math.sin(a) * orbit * 0.55 };
        speed = 1.1;
      } else if (adv.behavior === 'relax') {
        target = {
          x: 19.2 + (adv.waypointBias % 4) * 1.35,
          y: 13.15 + (idx % 3) * 0.45,
        };
        speed = 0.25;
      } else {
        const wpIdx =
          this.innMillWp[adv.id] ??
          (adv.waypointBias + adv.behavior.length) % INN_MILL_WAYPOINTS.length;
        const wp = INN_MILL_WAYPOINTS[wpIdx % INN_MILL_WAYPOINTS.length]!;
        const md = Math.hypot(wp.x - pos.x, wp.y - pos.y);
        if (md < 0.3) {
          this.innMillWp[adv.id] = (wpIdx + 1) % INN_MILL_WAYPOINTS.length;
        }
        target = wp;
        speed = adv.behavior === 'chat' ? 0.35 : 0.55;
      }
      const step = Math.min(1, dt * speed);
      pos.x += (target.x - pos.x) * step;
      pos.y += (target.y - pos.y) * step;
      this.innMillPos[adv.id] = clampInnPos(pos);
    });
    const minSep = 1.2;
    const castIds = castList.map((a) => a.id);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < castIds.length; i++) {
        for (let j = i + 1; j < castIds.length; j++) {
          const pi = this.innMillPos[castIds[i]!];
          const pj = this.innMillPos[castIds[j]!];
          if (!pi || !pj) continue;
          const dx = pj.x - pi.x;
          const dy = pj.y - pi.y;
          const d = Math.hypot(dx, dy);
          if (d < minSep && d > 0.02) {
            const push = (minSep - d) * 0.5;
            pi.x -= (dx / d) * push;
            pi.y -= (dy / d) * push;
            pj.x += (dx / d) * push;
            pj.y += (dy / d) * push;
            this.innMillPos[castIds[i]!] = clampInnPos(pi);
            this.innMillPos[castIds[j]!] = clampInnPos(pj);
          }
        }
      }
    }
    this.updateTapRipples(dt);
  }

  updateMall(dt: number): void {
    let move = this.input.movement;
    if (this.walkTarget && !(move.x || move.y)) {
      const dx = this.walkTarget.x - this.mallPlayerPos.x;
      const dy = this.walkTarget.y - this.mallPlayerPos.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.35) {
        const done = this.walkOnArrive;
        this.walkTarget = null;
        this.walkOnArrive = null;
        done?.();
      } else {
        move = { x: dx / d, y: dy / d };
      }
    } else if (move.x || move.y) {
      this.walkTarget = null;
      this.walkOnArrive = null;
    }
    const speed = 5.2;
    this.mallPlayerPos = moveMallWithSlide(
      this.mallPlayerPos,
      move.x * speed * dt,
      move.y * speed * dt,
    );
    const camLerp = 1 - Math.exp(-dt * 7);
    this.mallCam.x += (this.mallPlayerPos.x - this.mallCam.x) * camLerp;
    this.mallCam.y += (this.mallPlayerPos.y - this.mallCam.y) * camLerp;
    this.mallCam = clampMallCamera(this.mallCam, this.viewW, this.viewH);
    if (!this.overlay && this.input.consumePress('e')) {
      const hit = MALL_INTERACTABLES.find(
        (z) =>
          Math.hypot(z.standPoint.x - this.mallPlayerPos.x, z.standPoint.y - this.mallPlayerPos.y) <
          z.radius,
      );
      if (hit) this.handleMallZone(hit.zone);
    }
    this.updateTapRipples(dt);
  }

  handleMallZone(zone: string): void {
    switch (zone) {
      case 'return_inn':
        this.scene = 'inn';
        this.hint = 'Sunlit Inn warmth washes off the marble';
        break;
      case 'boutique':
        this.overlay = 'mall_boutique';
        break;
      case 'mall_expedition':
        if (this.quests.some((q) => q.active)) this.startWilds('mall_expedition');
        else this.hint = 'Need an active quest contract for Mall expeditions';
        break;
      case 'lounge':
        addSocialProgress(this.player, 2);
        this.hint = 'Tourists nod approvingly at your socket fashion.';
        break;
      default:
        break;
    }
  }

  /** DR-173: raiders visible outside the arrival pad before the telegraph ends. */
  setupMallAmbushIfRolled(spawn: Vec2): void {
    const rng = mulberry32(this.wildsSeed ^ this.runNumber ^ 0x4d414c4c);
    const forceFirst = this.mallExpeditionsStarted <= 1;
    if (!forceFirst && rng() > 0.48) return;
    this.mallAmbushActive = true;
    this.mallAmbushSpawned = true;
    this.mallAmbushTelegraph = 3.2;
    const dist = 2.15;
    const angles = [-0.75, 0.35, 1.15];
    for (let i = 0; i < 3; i++) {
      const a = angles[i] ?? i * 0.9;
      const ent = spawnEnemy(
        `ambush_${i}`,
        'Mall Raider',
        {
          x: spawn.x + Math.sin(a) * dist * 1.1,
          y: spawn.y - Math.cos(a) * dist,
        },
        false,
      );
      ent.aggro = false;
      ent.attackCooldown = 8;
      this.entities.push(ent);
    }
    this.hint = 'Mall expedition — raiders wait beyond the pad. Telegraph flicker incoming…';
  }

  armMallAmbush(): void {
    if (!this.mallAmbushActive) return;
    for (const e of this.entities) {
      if (!e.isEnemy || !e.id.startsWith('ambush_')) continue;
      e.aggro = true;
      e.attackCooldown = 0.6 + Math.random() * 0.8;
    }
    this.hint = 'Ambush live! Raiders you spotted outside the pad are closing in.';
  }

  updateTapRipples(dt: number): void {
    this.tapRipples = this.tapRipples
      .map((r) => ({ ...r, life: r.life - dt }))
      .filter((r) => r.life > 0);
  }

  interactInnProp(propId: string, label: string): void {
    if (propId === 'relic_war_banner') {
      this.inspectWorldRelic(propId, label);
      return;
    }
    const lines = INN_PROP_LORE[propId] ?? [`${label} hums with cozy tavern energy.`];
    const line = lines[Math.floor(Math.random() * lines.length)]!;
    if (propId.startsWith('table') || propId === 'chair_w') {
      this.innSipTimer = 2.4;
      this.hubEmoteSpin = 0;
      addSocialProgress(this.player, +3);
      this.hint = `You sit, sip warm boba, and rest. ${line}`;
    } else if (propId === 'hearth_log') {
      syncEntitiesFullHp(this.getPartyCharacters(), this.entities);
      this.hint = `Hearth warmth: ${line}`;
    } else {
      this.hint = line;
    }
  }

  pickBobaBuff(kind: 'taro_shield' | 'matcha_flow' | 'mango_dash'): void {
    if (this.player.gold < 12) {
      this.hint = 'Need 12 gold for a boba buff — arena tips help!';
      return;
    }
    this.player.gold -= 12;
    this.player.bobaBuff = kind;
    const promoted = addSocialProgress(this.player, 4);
    this.overlay = null;
    this.hint = promoted
      ? `Promoted to ${promoted}! Boba: ${BOBA_BUFF_LABELS[kind] ?? kind}`
      : `Boba ready: ${BOBA_BUFF_LABELS[kind] ?? kind} (next expedition)`;
  }

  handleHubEmote(kind: 'sip' | 'dance' | 'wave' | 'peace'): void {
    switch (kind) {
      case 'sip':
        this.innSipTimer = 2;
        addSocialProgress(this.player, 2);
        this.hint = 'You sip imaginary taro boba. Cozy. +social vibes.';
        break;
      case 'dance':
        this.danceCelebrateTimer = 2.6;
        this.hubEmoteSpin = 2.6;
        addSocialProgress(this.player, 3);
        this.triggerInnDanceCheer();
        if (isOnDanceFloor(this.innPlayerPos)) {
          this.hint = 'Dance floor sparkles swirl with you!';
        } else {
          this.hint = 'You twirl anyway — the Inn approves.';
        }
        break;
      case 'wave':
        addSocialProgress(this.player, 1);
        this.hint = 'You wave at patrons. Someone waves back with a spoon.';
        break;
      case 'peace':
        this.hint = INN_PEACE_QUIPS[Math.floor(Math.random() * INN_PEACE_QUIPS.length)]!;
        break;
    }
  }

  enterMall(): void {
    this.scene = 'mall';
    this.overlay = null;
    this.mallPlayerPos = { x: MALL_HALL.center.x, y: MALL_HALL.center.y + 1.8 };
    this.mallCam = clampMallCamera({ ...MALL_HALL.center }, this.viewW, this.viewH);
    this.hint = 'Portal Mall — marble hush, epic sockets, risky gates';
  }

  handleInnZone(zone: string): void {
    switch (zone) {
      case 'portal':
        this.overlay = 'portal_travel';
        break;
      case 'quest_board':
        this.overlay = 'quest_board';
        break;
      case 'magic_bench':
        this.overlay = 'socket_swapper';
        this.socketSelectedPart = 0;
        this.socketSelectedGem = null;
        this.workshopTab = 'sockets';
        this.workshopStashPage = 0;
        break;
      case 'party_camp':
        this.overlay = 'party_roster';
        break;
      case 'merchant_gear':
        this.overlay = 'socket_swapper';
        this.socketSelectedPart = 0;
        this.socketSelectedGem = null;
        this.workshopTab = 'sockets';
        this.workshopStashPage = 0;
        break;
      case 'merchant_parts':
        this.overlay = 'socket_swapper';
        break;
      case 'species_machine':
        this.overlay = 'species';
        break;
      case 'arena': {
        const arena = INN_INTERACTABLES.find((z) => z.zone === 'arena');
        const nearArena =
          arena &&
          Math.hypot(arena.standPoint.x - this.innPlayerPos.x, arena.standPoint.y - this.innPlayerPos.y) <
            arena.radius + 0.2;
        if (!nearArena) {
          this.hint = INN_PEACE_QUIPS[0]!;
          break;
        }
        const promoted = addSocialProgress(this.player, 12);
        this.player.skillPoints += 1;
        this.player.relationships['arena_master'] = (this.player.relationships['arena_master'] ?? 0) + 5;
        this.hint = promoted
          ? `Promoted to ${promoted}! Friendly duel won (+skill point)`
          : 'Friendly duel won! +Social progress, +1 skill point';
        break;
      }
      case 'recruit':
        this.overlay = 'party_roster';
        break;
      case 'rest':
        syncEntitiesFullHp(this.getPartyCharacters(), this.entities);
        this.hint = 'Hearth rest — party HP & MP restored';
        break;
      case 'bar':
        this.innkeeperTab = 'boba';
        this.overlay = 'innkeeper';
        break;
      case 'dance':
        addSocialProgress(this.player, 4);
        this.danceCelebrateTimer = 2.8;
        this.hubEmoteSpin = 2.8;
        this.triggerInnDanceCheer();
        this.hint = isOnDanceFloor(this.innPlayerPos)
          ? 'Dance floor joy! Sparkle lights orbit your boots.'
          : 'You hear the beat from the east stage — step closer to shine.';
        break;
      default:
        break;
    }
  }

  buyConsumable(): void {
    if (this.player.gold >= 25) {
      this.player.gold -= 25;
      this.player.healingPotions = (this.player.healingPotions ?? 0) + 3;
      this.hint = 'Bought Healing Draught pack (+3 potions) & Mana Tonic';
    }
  }

  useHealingPotion(ent: ReturnType<typeof characterToEntity>): boolean {
    const n = this.player.healingPotions ?? 0;
    if (n <= 0) return false;
    this.player.healingPotions = n - 1;
    ent.hp = Math.min(ent.maxHp, ent.hp + 40);
    return true;
  }

  triggerCombatHeal(): void {
    const party = this.getPartyCharacters();
    const active = party[this.activePartyIndex] ?? this.player;
    const ent = this.entities.find((e) => e.id === active.id);
    if (!ent) return;
    if (this.paused) {
      this.queuedPauseAction = 'heal';
      this.queuedAttack = true;
      return;
    }
    if ((ent.healCooldown ?? 0) > 0 || ent.mana < 5) return;
    ent.mana -= 5;
    ent.healCooldown = 2.2;
    ent.hp = Math.min(ent.maxHp, ent.hp + 22);
    this.damageFloats.push({ x: ent.pos.x, y: ent.pos.y, text: '+22', life: 0.8 });
  }

  triggerCombatPotion(): void {
    const party = this.getPartyCharacters();
    const active = party[this.activePartyIndex] ?? this.player;
    const ent = this.entities.find((e) => e.id === active.id);
    if (!ent) return;
    if (this.paused) {
      this.queuedPauseAction = 'potion';
      this.queuedAttack = true;
      return;
    }
    if (this.useHealingPotion(ent)) {
      this.damageFloats.push({ x: ent.pos.x, y: ent.pos.y, text: '+40', life: 0.8 });
    } else {
      this.hint = 'No potions — restock at the Bar or Merchant';
    }
  }

  applyRecruit(c: Companion): void {
    this.partyIds = recruitCompanion(c, this.partyIds, this.player.level);
    this.ensureInnCompanionPos(c.id);
    this.overlay = null;
    this.recruitInspectId = null;
    this.hint = `${c.name} joined the party`;
  }

  applyDismiss(c: Companion): void {
    this.partyIds = dismissCompanion(c, this.partyIds);
    if (this.stanceFocusCompanionId === c.id) this.stanceFocusCompanionId = null;
    this.overlay = null;
    this.recruitInspectId = null;
    this.hint = `${c.name} left the party`;
  }

  toggleRecruit(c: Companion): void {
    if (this.partyIds.includes(c.id)) this.applyDismiss(c);
    else this.applyRecruit(c);
  }

  ensureInnCompanionPos(id: string): void {
    if (!this.innCompanionPos[id]) {
      const home = INN_NPC_HOME.find((n) => n.id === id);
      this.innCompanionPos[id] = home ? { ...home.pos } : { ...this.innPlayerPos };
    }
  }

  restorePartyAtInn(): void {
    const party = this.getPartyCharacters();
    syncEntitiesFullHp(party, this.entities);
    if (this.activePartyIndex >= party.length) this.activePartyIndex = 0;
  }

  innNpcWorldPos(id: string): Vec2 {
    if (this.partyIds.includes(id)) {
      this.ensureInnCompanionPos(id);
      return this.innCompanionPos[id] ?? this.innPlayerPos;
    }
    return this.innMillPos[id] ?? INN_NPC_HOME.find((n) => n.id === id)?.pos ?? this.innPlayerPos;
  }

  wildsArrivalPos(): Vec2 {
    const arrival = this.wildsMap?.clearings.find((c) => c.id === this.wildsMap.arrivalId);
    return arrival ? { ...arrival.center } : { x: 8, y: 8 };
  }

  wildsObjectivePos(): Vec2 {
    const obj = this.wildsMap?.clearings.find((c) => c.id === this.wildsMap.objectiveId);
    return obj ? { ...obj.center } : { x: 22, y: 16 };
  }

  prepareNextRunAfterFinish(): void {
    const next = advanceRunForNextPortal(this.runNumber, this.wildsSeed);
    this.runNumber = next.runNumber;
    this.wildsSeed = next.wildsSeed;
  }

  startWilds(mode: 'standard' | 'mall_expedition' = 'standard'): void {
    this.scene = 'wilds';
    this.overlay = null;
    this.wildsRunMode = mode;
    this.mallAmbushSpawned = false;
    this.mallAmbushActive = false;
    this.mallAmbushTelegraph = 0;
    const runBoost = mode === 'mall_expedition' ? 2 : 1;
    this.wildsMap = generateWildsMap(this.wildsSeed, this.runNumber * runBoost);
    this.runTimer = 0;
    this.runLoot = mode === 'mall_expedition' ? 4 : 0;
    this.explorationDone = false;
    this.objectiveComplete = false;
    this.relicCollected = false;
    this.wildsChestClaimed.clear();
    this.pickups = [];
    this.runStartXp = this.player.xp;
    this.runStartMutations = [...this.player.mutationIds];
    const spawn = this.wildsArrivalPos();
    this.wildsPlayerPos = { ...spawn };
    this.entities = [];
    const party = this.getPartyCharacters();
    party.forEach((c, i) => {
      const ent = characterToEntity(c, {
        x: spawn.x + i * 0.5,
        y: spawn.y + i * 0.3,
      });
      this.entities.push(ent);
    });
    syncEntitiesFullHp(party, this.entities);
    this.wildsPatrols = spawnWildsPatrols(
      this.wildsMap,
      this.wildsSeed,
      this.runNumber,
      spawn,
    );
    this.wildsLoreSites = spawnWildsLoreSites(this.wildsMap, this.wildsSeed, spawn);
    this.wildsFocusKey = null;
    const enemyHp = regionEnemyHpScale(this.player.activeRegionId ?? DEFAULT_REGION_ID);
    for (const patrol of this.wildsPatrols) {
      const isObjective =
        patrol.clearingId === this.wildsMap.objectiveId &&
        this.wildsMap.objectiveKind === 'guardian';
      patrol.memberIds.forEach((mid, i) => {
        const wp = patrol.waypoints[i % patrol.waypoints.length] ?? patrol.center;
        const miniboss = isObjective && i === 0;
        const safeWp = pushAwayFromArrival({ ...wp }, spawn, SPAWN_MIN_FROM_ARRIVAL);
        const ent = spawnEnemy(
          mid,
          miniboss ? 'Clearing Guardian' : 'Chaos Sprite',
          safeWp,
          miniboss,
          enemyHp,
        );
        ent.patrolId = patrol.id;
        ent.patrolWp = i % patrol.waypoints.length;
        ent.aggro = false;
        this.entities.push(ent);
      });
    }
    for (const cl of this.wildsMap.clearings) {
      if (cl.id === this.wildsMap.arrivalId) continue;
      if (this.wildsPatrols.some((p) => p.clearingId === cl.id)) continue;
      const isObjectiveGuardian =
        cl.id === this.wildsMap.objectiveId && this.wildsMap.objectiveKind === 'guardian';
      if (cl.hasMiniboss || isObjectiveGuardian) {
        const bossPos = pushAwayFromArrival(
          { x: cl.center.x, y: cl.center.y },
          spawn,
          SPAWN_MIN_FROM_ARRIVAL,
        );
        const ent = spawnEnemy(`e_${cl.id}_boss`, 'Clearing Guardian', bossPos, true, enemyHp);
        ent.aggro = false;
        this.entities.push(ent);
      }
    }
    if (mode === 'mall_expedition') {
      this.mallExpeditionsStarted += 1;
      this.setupMallAmbushIfRolled(spawn);
    }

    this.activePartyIndex = 0;
    this.paused = false;
    this.queuedPauseAction = null;
    this.pendingAttackEnemyId = null;
    this.hint =
      this.mallAmbushActive
        ? this.hint
        : objectiveLabel(this.wildsMap.objectiveKind);
  }

  maybeGrantRunChaosMutation(): void {
    const pool = Object.keys(MUTATIONS).filter((id) => !this.player.mutationIds.includes(id));
    if (!pool.length) return;
    const rng = mulberry32(this.wildsSeed ^ this.runLoot ^ this.runTimer);
    const pick = pool[Math.floor(rng() * pool.length)]!;
    this.player.mutationIds = [...this.player.mutationIds, pick];
    markMutationSemi(this.player, pick);
    this.hint = `Chaos mutation awakened: ${MUTATIONS[pick]?.name ?? pick} (semi-permanent)`;
  }

  checkObjectiveProgress(): void {
    if (this.objectiveComplete || !this.wildsMap) return;
    const objPos = this.wildsObjectivePos();
    const kind = this.wildsMap.objectiveKind;
    if (kind === 'beacon') {
      if (Math.hypot(this.wildsPlayerPos.x - objPos.x, this.wildsPlayerPos.y - objPos.y) < 3.2) {
        this.completeWildsObjective();
      }
    } else if (kind === 'relic') {
      if (
        !this.relicCollected &&
        Math.hypot(this.wildsPlayerPos.x - objPos.x, this.wildsPlayerPos.y - objPos.y) < 2.2
      ) {
        this.relicCollected = true;
        this.maybeGrantRunChaosMutation();
        this.completeWildsObjective();
      }
    } else if (kind === 'guardian') {
      const objCl = this.wildsMap.objectiveId;
      const guardianAlive = this.entities.some(
        (e) => e.isEnemy && e.hp > 0 && e.id.startsWith(`e_${objCl}_`) && e.maxHp > 100,
      );
      if (!guardianAlive) this.completeWildsObjective();
    }
  }

  completeWildsObjective(): void {
    this.objectiveComplete = true;
    this.explorationDone = true;
    const eq = this.quests.find((q) => q.kind === 'exploration' && q.active);
    if (eq) eq.completed = true;
    this.hint =
      this.wildsRunMode === 'mall_expedition'
        ? 'Mall expedition objective clear — richer loot sealed for return'
        : 'Objective complete — Return Portal open at arrival clearing';
  }

  enterGhostDimension(): void {
    if (this.overlay === 'ghost_dimension') return;
    this.ghostLossSnapshot = ghostDimensionLoss(
      this.runLoot,
      this.player.mutationIds,
      this.runStartMutations,
      this.player.mutationBindings,
    );
    this.player.mutationIds = applyGhostResurrectionMutations(
      this.player.mutationIds,
      this.runStartMutations,
      this.player.mutationBindings,
    );
    this.runLoot = 0;
    this.paused = true;
    this.overlay = 'ghost_dimension';
    this.hint = '';
  }

  resetInnPresenceAfterWilds(): void {
    this.innPlayerPos = clampInnPos({
      x: INN_HALL.hearthCenter.x,
      y: INN_HALL.hearthCenter.y + 1.6,
    });
    this.walkTarget = null;
    this.walkOnArrive = null;
    this.innCam = clampInnCamera(
      { x: this.innPlayerPos.x, y: this.innPlayerPos.y },
      this.viewW,
      this.viewH,
    );
    const recruits = this.partyIds
      .map((id) => this.companions.find((c) => c.id === id))
      .filter((c): c is Companion => !!c);
    const trail = trailingFormationTargets(this.innPlayerPos, recruits.length);
    recruits.forEach((c, i) => {
      const pos = trail[i] ?? { ...this.innPlayerPos };
      this.innCompanionPos[c.id] = clampInnPos(pos);
    });
  }

  resurrectFromGhostDimension(): void {
    this.prepareNextRunAfterFinish();
    this.scene = 'inn';
    this.overlay = null;
    this.explorationDone = false;
    this.objectiveComplete = false;
    this.ghostLossSnapshot = null;
    this.entities = [];
    this.restorePartyAtInn();
    this.resetInnPresenceAfterWilds();
    this.hint = 'Resurrected at Abobatheosis Inn — HP and mana restored';
    this.quests.forEach((q) => {
      if (q.completed) q.active = false;
    });
  }

  openRunSummary(): void {
    this.collectAllGroundLoot();
    this.runSummaryXp = xpEarnedSinceRunStart(this.player, this.runStartXp);
    this.paused = true;
    this.overlay = 'run_summary';
  }

  finalizeReturnToInn(): void {
    const region = regionById(this.player.activeRegionId ?? DEFAULT_REGION_ID);
    const lootMul = region?.rewardMultiplier ?? 1;
    const goldKept = Math.round(goldFromRunLoot(this.runLoot) * lootMul);
    this.player.gold += goldKept;
    this.completedRuns += 1;
    const regionId = this.player.activeRegionId ?? DEFAULT_REGION_ID;
    if (!this.regionsCleared.includes(regionId)) {
      this.regionsCleared.push(regionId);
      if (regionId === 'sapphire_paragon') this.unlockCodexEntry('region_sapphire_paragon');
      if (regionId === 'sovereign_tide') this.unlockCodexEntry('region_sovereign_tide');
    }
    if (this.completedRuns === 1) this.unlockCodexEntry('rumor_crystal_fox');
    const socialBase = this.wildsRunMode === 'mall_expedition' ? 18 : 10;
    addSocialProgress(this.player, Math.round(socialBase * lootMul));
    this.player.bobaBuff = null;
    this.wildsRunMode = 'standard';
    this.mallAmbushTelegraph = 0;
    this.mallAmbushActive = false;
    this.prepareNextRunAfterFinish();
    this.scene = 'inn';
    this.overlay = null;
    this.explorationDone = false;
    this.objectiveComplete = false;
    this.runLoot = 0;
    this.entities = [];
    this.restorePartyAtInn();
    this.resetInnPresenceAfterWilds();
    this.hint = 'Back at Abobatheosis Inn — loot banked, companions healed';
    this.quests.forEach((q) => {
      if (q.completed) q.active = false;
    });
  }

  getPartyCharacters(): Character[] {
    const chars: Character[] = [this.player];
    for (const id of this.partyIds.slice(0, 3)) {
      const c = this.companions.find((x) => x.id === id);
      if (c) chars.push(c);
    }
    return chars;
  }

  updateWilds(dt: number): void {
    if (this.overlay === 'ghost_dimension' || this.overlay === 'run_summary') return;
    if (this.input.consumePress(' ')) {
      if (this.paused && this.queuedAttack) {
        this.fireQueuedAttack();
      }
      this.paused = !this.paused;
    }
    if (this.paused) {
      const aim = this.screenToWorld(this.input.mouseX, this.input.mouseY);
      this.queuedAim = aim;
      if (this.input.mouseDown || this.input.consumePress('q')) {
        this.queuedAttack = true;
      }
    }
    for (let i = 1; i <= 4; i++) {
      if (this.input.consumePress(String(i))) {
        this.activePartyIndex = clampPartySwitchIndex(
          i - 1,
          this.getPartyCharacters(),
          this.entities,
          this.activePartyIndex,
        );
      }
    }
    if (!this.paused) this.runTimer += dt;
    if (this.mallAmbushTelegraph > 0 && !this.paused) {
      this.mallAmbushTelegraph -= dt;
      if (this.mallAmbushTelegraph <= 0 && this.mallAmbushActive) this.armMallAmbush();
    }

    const party = this.getPartyCharacters();
    const activeChar = party[this.activePartyIndex] ?? this.player;
    const activeEnt = this.entities.find((e) => e.id === activeChar.id);
    if (activeEnt) {
      this.wildsPlayerPos = { ...activeEnt.pos };
    }
    const aim = this.screenToWorld(this.input.mouseX, this.input.mouseY);
    let move = this.input.movement;
    if (this.paused) {
      this.walkTarget = null;
      this.walkOnArrive = null;
      move = { x: 0, y: 0 };
    } else if (this.walkTarget && !(move.x || move.y)) {
      const party = this.getPartyCharacters();
      const activeChar = party[this.activePartyIndex] ?? this.player;
      const activeEnt = this.entities.find((e) => e.id === activeChar.id);
      const pos = activeEnt?.pos ?? this.wildsPlayerPos;
      const dx = this.walkTarget.x - pos.x;
      const dy = this.walkTarget.y - pos.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.28) {
        const done = this.walkOnArrive;
        this.walkTarget = null;
        this.walkOnArrive = null;
        done?.();
      } else {
        move = { x: dx / d, y: dy / d };
      }
    } else if (move.x || move.y) {
      this.walkTarget = null;
      this.walkOnArrive = null;
    }
    const leader = activeEnt?.pos ?? this.wildsPlayerPos;
    const formMap = buildFormationTargetMap(leader, this.partyIds, this.companions);
    if (this.dashCooldown > 0) this.dashCooldown -= dt;
    if (this.dashBurstTimer > 0) {
      this.dashBurstTimer -= dt;
      if (activeEnt) {
        let dx = move.x;
        let dy = move.y;
        if (!dx && !dy) {
          dx = Math.cos(activeEnt.facing);
          dy = Math.sin(activeEnt.facing);
        }
        const len = Math.hypot(dx, dy) || 1;
        activeEnt.pos.x += (dx / len) * 14 * dt;
        activeEnt.pos.y += (dy / len) * 14 * dt;
        activeEnt.invuln = Math.max(activeEnt.invuln, 0.12);
      }
    }
    updateCombat(
      this.entities,
      activeChar.id,
      this.companions.filter((c) => this.partyIds.includes(c.id)),
      this.player,
      dt,
      move,
      aim,
      false,
      false,
      this.input.consumePress('q'),
      this.combatShieldPulse || this.input.consumePress('e'),
      this.input.consumePress('r'),
      this.paused,
      {
        patrols: this.wildsPatrols,
        safeArrival: this.wildsArrivalPos(),
        formationTargets: formMap,
        runNumber: this.runNumber,
      },
    );
    this.combatShieldPulse = false;

    // Pickups
    const deadEnemies = this.entities.filter((x) => x.isEnemy && x.hp <= 0);
    for (const d of deadEnemies) {
      this.runLoot += 1;
      let seed = 0;
      for (let i = 0; i < d.id.length; i++) seed = (seed * 31 + d.id.charCodeAt(i)) | 0;
      const rolls = rollEnemyGroundLoot(mulberry32(seed ^ this.wildsSeed), d.maxHp > 100);
      this.spawnLootOrbsAt(d.pos, rolls, seed);
    }
    this.entities = this.entities.filter((e) => !e.isEnemy || e.hp > 0);
    this.updatePickups(dt);
    this.checkClearingChestLoot();
    this.updateFx(dt);
    this.clampWildsMovement();
    this.checkObjectiveProgress();

    const livingParty = this.getPartyCharacters();
    if (!canSwitchToPartyIndex(this.activePartyIndex, livingParty, this.entities)) {
      const next = livingParty.findIndex((_, idx) =>
        canSwitchToPartyIndex(idx, livingParty, this.entities),
      );
      if (next >= 0) this.activePartyIndex = next;
    }

    const arrival = this.wildsArrivalPos();
    if (this.explorationDone && Math.hypot(this.wildsPlayerPos.x - arrival.x, this.wildsPlayerPos.y - arrival.y) < 2.4) {
      if (this.input.consumePress('e')) this.openRunSummary();
    }

    const allies = this.entities.filter((e) => !e.isEnemy);
    if (shouldEnterGhostDimension(allies)) this.enterGhostDimension();

    const cq = this.quests.find((q) => q.kind === 'personal_conflict' && q.active && !q.completed);
    if (cq && Math.hypot(this.wildsPlayerPos.x - 14, this.wildsPlayerPos.y - 10) < 2.5) {
      this.overlay = 'conflict';
    }

    if (this.entities.filter((e) => e.isEnemy).length === 0 && this.runLoot > 5) {
      pickupMana(this.entities[0]!, 20);
    }
    this.updateTapRipples(dt);
  }

  resolveConflict(choice: string): void {
    const q = this.quests.find((x) => x.id === 'q_conflict');
    if (!q) return;
    if (choice === 'fight') {
      this.hint = 'Fight! Enemies spawned nearby';
      this.entities.push(spawnEnemy('rival', 'Recipe Thief', { x: this.wildsPlayerPos.x + 2, y: this.wildsPlayerPos.y }, false));
    } else if (choice === 'bribe' && this.player.gold >= 50) {
      this.player.gold -= 50;
      q.completed = true;
    } else if (choice === 'talk' && this.player.stats.charm >= 12) {
      q.completed = true;
    } else if (choice === 'mutation' && this.player.mutationIds.includes('fire_touched')) {
      q.completed = true;
    } else if (choice === 'friend' && (this.player.relationships['npc_ember'] ?? 0) > 3) {
      q.completed = true;
    } else {
      this.hint = 'Talk failed — fight or pay more';
      this.entities.push(spawnEnemy('rival', 'Angry Chef', { x: this.wildsPlayerPos.x + 1, y: this.wildsPlayerPos.y }, true));
    }
    if (q.completed) this.overlay = null;
  }

  render(): void {
    const ctx = this.ctx;
    const regions: UiRegion[] = [];
    ctx.fillStyle = this.scene === 'inn' ? '#2c1d14' : '#120818';
    ctx.fillRect(0, 0, this.viewW, this.viewH);
    if (this.scene === 'create') {
      this.renderCreate(regions);
      this.uiRegions = regions;
      return;
    }
    if (this.scene === 'inn') this.renderInn(regions);
    else if (this.scene === 'mall') this.renderMall(regions);
    else if (this.scene === 'wilds') this.renderWilds(regions);
    this.renderOverlays(regions);
    if (this.scene === 'wilds' && this.overlay === 'ghost_dimension') {
      drawGhostDimensionOverlay(ctx, this.hudBase(), regions);
    }
    if (this.scene === 'wilds' && this.overlay === 'run_summary') {
      drawRunSummaryOverlay(ctx, this.hudBase(), regions);
    }
    if (this.showCharacter && this.player && this.overlay !== 'socket_swapper') {
      drawCharacterPanel(ctx, this.hudBase(), regions);
    }
    if (this.overlay === 'socket_swapper') {
      drawSocketSwapper(ctx, this.hudBase(), regions);
    }
    if (this.pickupToastTimer > 0 && this.pickupToastText) {
      drawPickupToast(ctx, this.viewW, this.viewH, this.pickupToastText, this.pickupToastTimer);
    }
    this.uiRegions = regions;
  }

  hudBase(): HudContext {
    return {
      width: this.viewW,
      height: this.viewH,
      player: this.player,
      party: this.getPartyCharacters() as Companion[],
      activeIndex: this.activePartyIndex,
      entities: this.entities,
      quests: this.quests,
      runTimer: this.runTimer,
      runLoot: this.runLoot,
      paused: this.paused,
      showCharacter: this.showCharacter,
      mouseX: this.input.mouseX,
      mouseY: this.input.mouseY,
      assets: this.assets ?? getGameAssets(),
      queuedAttack: this.queuedAttack,
      queuedAim: this.queuedAim,
      queuedLabel: this.computeQueuedLabel(),
      socketSwapperOpen: this.overlay === 'socket_swapper',
      socketSelectedPart: this.socketSelectedPart,
      socketSelectedGem: this.socketSelectedGem,
      inventoryParts: this.inventoryParts,
      inventoryGems: this.inventoryGems,
      inventoryWeapons: this.inventoryWeapons,
      pendingSwapPartId: this.pendingSwapPartId,
      pendingSwapGemId: this.pendingSwapGemId,
      conflictOverlayOpen: this.overlay === 'conflict',
      wildsRunNumber: this.scene === 'wilds' ? this.runNumber : undefined,
      wildsSeed: this.scene === 'wilds' ? this.wildsSeed : undefined,
      wildsObjectiveKind: this.scene === 'wilds' ? this.wildsMap?.objectiveKind : undefined,
      wildsObjectiveDone: this.objectiveComplete,
      hideCombatChrome:
        this.overlay === 'ghost_dimension' || this.overlay === 'run_summary',
      ghostLoss: this.ghostLossSnapshot,
      runSummary:
        this.overlay === 'run_summary'
          ? {
              runNumber: this.runNumber,
              objectiveLabel: this.wildsMap
                ? objectiveLabel(this.wildsMap.objectiveKind)
                : '—',
              objectiveCompleted: this.objectiveComplete,
              goldKept: goldFromRunLoot(this.runLoot),
              xpEarned: this.runSummaryXp,
              lootCount: this.runLoot,
            }
          : null,
      prefersTouch: this.input.prefersPointer || this.viewW < 720,
      wildsPartyChrome: this.scene === 'wilds',
      healingPotions: this.player.healingPotions ?? 0,
      bobaBuff: this.player.bobaBuff ?? null,
      innkeeperTab: this.innkeeperTab,
      healCooldown:
        this.entities.find(
          (e) => e.id === (this.getPartyCharacters()[this.activePartyIndex]?.id ?? 'player'),
        )?.healCooldown ?? 0,
      stanceFocusCompanionId: this.stanceFocusCompanionId,
      modalOpen: this.overlay !== null,
      workshopTab: this.workshopTab,
      workshopStashPage: this.workshopStashPage,
      hideTopHudChrome:
        this.showCharacter ||
        this.overlay === 'socket_swapper' ||
        this.overlay === 'quest_board' ||
        this.overlay === 'conflict' ||
        this.overlay === 'menu' ||
        this.overlay === 'portal_travel' ||
        this.overlay === 'innkeeper' ||
        this.overlay === 'mall_boutique' ||
        this.overlay === 'merchant_gear' ||
        this.overlay === 'recruit' ||
        this.overlay === 'party_roster' ||
        this.overlay === 'companion_inspect' ||
        this.overlay === 'species' ||
        this.overlay === 'ghost_dimension' ||
        this.overlay === 'run_summary' ||
        this.overlay === 'codex',
      dialogueAnchor:
        this.overlay === 'conflict' && this.scene === 'wilds'
          ? worldToPainted({ x: 14, y: 10 }, this.wildsLayout())
          : null,
    };
  }

  private isHubChromeRegion(id: string): boolean {
    return (
      id === 'open_menu' ||
      id === 'open_party_roster' ||
      id === 'open_codex' ||
      id === 'mall_return_inn' ||
      id.startsWith('hub_emote_') ||
      id.startsWith('party_member_') ||
      id.startsWith('stance_') ||
      id.startsWith('combat_')
    );
  }

  private workshopStashMaxPages(): number {
    const landscape = this.viewH < 500;
    const compact = !landscape && this.viewW < 700;
    const partsPerPage = 4;
    const gemsPerPage = landscape ? 5 : compact ? 4 : 6;
    return Math.max(
      1,
      Math.ceil(this.inventoryParts.length / partsPerPage),
      Math.ceil(this.inventoryGems.length / gemsPerPage),
    );
  }

  private uiRegionAllowedDuringOverlay(id: string): boolean {
    if (!this.overlay) return true;
    if (this.isHubChromeRegion(id)) return false;
    if (id === 'menu_backdrop' || id === 'overlay_close') return true;
    if (this.overlay === 'socket_swapper') {
      return (
        id.startsWith('socket_') ||
        id.startsWith('select_') ||
        id.startsWith('inv_') ||
        id.startsWith('unsocket_') ||
        id.startsWith('equip_weapon_') ||
        id.startsWith('workshop_')
      );
    }
    if (this.overlay === 'menu') {
      return id.startsWith('menu_');
    }
    if (this.overlay === 'party_roster' || this.overlay === 'companion_inspect') {
      return id.startsWith('party_') || id.startsWith('roster_') || id.startsWith('companion_');
    }
    if (this.overlay === 'codex') {
      return true;
    }
    if (this.overlay === 'portal_travel') {
      return id.startsWith('portal_') || id === 'buy_mall_pass';
    }
    if (this.overlay === 'innkeeper') {
      return id.startsWith('innkeeper_') || id.startsWith('boba_');
    }
    if (this.overlay === 'merchant_gear' || this.overlay === 'mall_boutique') {
      return (
        id.startsWith('boutique_') ||
        id.startsWith('buy_') ||
        id === 'open_socket_swapper' ||
        id.startsWith('gear_')
      );
    }
    if (this.overlay === 'quest_board') {
      return id.startsWith('quest_');
    }
    if (this.overlay === 'recruit' || this.overlay === 'species') {
      return id.startsWith('recruit_') || id.startsWith('species_');
    }
    if (this.overlay === 'conflict') {
      return id.startsWith('conflict_');
    }
    if (this.overlay === 'run_summary') {
      return id === 'run_summary_return';
    }
    if (this.overlay === 'ghost_dimension') {
      return id.startsWith('ghost_');
    }
    return false;
  }

  nearestEnemyTo(aim: Vec2): ReturnType<typeof characterToEntity> | undefined {
    let best: (typeof this.entities)[0] | undefined;
    let bestD = 999;
    for (const e of this.entities) {
      if (!e.isEnemy || e.hp <= 0) continue;
      const d = Math.hypot(e.pos.x - aim.x, e.pos.y - aim.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  nearestEnemyInMeleeRange(from: Vec2): ReturnType<typeof characterToEntity> | undefined {
    const party = this.getPartyCharacters();
    const active = party[this.activePartyIndex] ?? this.player;
    const reachBonus = meleeReachForItem(active.magicItem) - 2.55;
    let best: (typeof this.entities)[0] | undefined;
    let bestD = 999;
    for (const e of enemiesInMeleeRange(this.entities, from, 2.55, reachBonus)) {
      const d = Math.hypot(e.pos.x - from.x, e.pos.y - from.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  fireQueuedAttack(): void {
    const party = this.getPartyCharacters();
    const active = party[this.activePartyIndex] ?? this.player;
    const activeEnt = this.entities.find((e) => e.id === active.id);
    const action = this.queuedPauseAction ?? 'attack';
    if (activeEnt) {
      if (action === 'heal' && activeEnt.mana >= 5) {
        activeEnt.mana -= 5;
        activeEnt.healCooldown = 2.2;
        activeEnt.hp = Math.min(activeEnt.maxHp, activeEnt.hp + 22);
      } else if (action === 'potion') {
        this.useHealingPotion(activeEnt);
      } else if (action === 'shield' && activeEnt.mana >= 12) {
        activeEnt.mana -= 12;
        activeEnt.shieldBubble = 0.6;
      } else {
        const tgt =
          this.nearestEnemyInMeleeRange(activeEnt.pos) ??
          (this.queuedAim ? this.nearestEnemyTo(this.queuedAim) : this.nearestEnemyTo(activeEnt.pos));
        if (tgt) this.performBasicAttack(activeEnt, active, tgt.pos);
        else if (this.queuedAim) this.performBasicAttack(activeEnt, active, this.queuedAim);
      }
    }
    this.queuedAttack = false;
    this.queuedPauseAction = null;
  }

  updatePickups(dt: number): void {
    const party = this.getPartyCharacters();
    const active = this.entities.find((e) => e.id === (party[this.activePartyIndex]?.id ?? 'player'));
    if (!active) return;
    const toCollect: PickupOrb[] = [];
    this.pickups = this.pickups.filter((o) => {
      if (Math.hypot(o.pos.x - active.pos.x, o.pos.y - active.pos.y) < 1.3) {
        toCollect.push(o);
        return false;
      }
      o.t += dt;
      return true;
    });
    for (const orb of toCollect) this.collectPickupOrb(orb);
  }

  updateFx(dt: number): void {
    this.projectiles = this.projectiles.filter((p) => {
      p.pos.x += p.vel.x * dt;
      p.pos.y += p.vel.y * dt;
      p.life -= dt;
      return p.life > 0;
    });
    this.slashes = this.slashes.filter((s) => {
      s.life -= dt;
      return s.life > 0;
    });
    this.damageFloats = this.damageFloats
      .map((d) => ({ ...d, life: d.life - dt }))
      .filter((d) => d.life > 0);
    if (this.attackLunge > 0) this.attackLunge = Math.max(0, this.attackLunge - dt * 3.5);
  }

  clampWildsMovement(): void {
    const hub = this.wildsArrivalPos();
    const limit = 14;
    for (const e of this.entities.filter((en) => !en.isEnemy)) {
      const dx = e.pos.x - hub.x;
      const dy = e.pos.y - hub.y;
      const d = Math.hypot(dx, dy);
      if (d > limit) {
        e.pos.x = hub.x + (dx / d) * limit;
        e.pos.y = hub.y + (dy / d) * limit;
      }
    }
  }

  drawCreatePreviewSprite(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    _vw: number,
    _vh: number,
    scale = 1,
    feetAnchor = false,
  ): void {
    const assets = this.assets ?? getGameAssets();
    if (!assets) return;
    const fake = characterToEntity(
      createPlayer('Preview', this.createSpecies, this.createPalette, this.createAlloc),
      { x: 9, y: 9 },
    );
    const ppu = feetAnchor
      ? 14 + 18 * Math.max(0.35, Math.min(0.65, scale))
      : 22 + 10 * Math.max(0.45, Math.min(1, scale));
    const previewLayout = {
      anchorWorld: { x: 9, y: 9 },
      anchorScreen: { x: cx, y: cy },
      pixelsPerUnit: ppu,
      depthSkew: 0.32,
    };
    ctx.save();
    const fullBody = scale >= 0.85 && !feetAnchor;
    if (!fullBody && !feetAnchor) {
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(40, ppu * 1.85), 0, Math.PI * 2);
      ctx.clip();
    }
    drawSpriteEntity(ctx, fake, assets, previewLayout, [], this.time);
    ctx.restore();
  }

  drawCreateNameButtons(
    ctx: CanvasRenderingContext2D,
    regions: UiRegion[],
    x: number,
    y: number,
    w: number,
    btnH: number,
  ): number {
    const randW = Math.max(44, Math.min(56, w * 0.22));
    const nameW = w - randW - 8;
    const label = truncateCreateDesc(ctx, this.createName || 'Wanderer', nameW - 48);
    drawClickableButton(ctx, x, y, nameW, btnH, `Name: ${label}`, 'create_name_edit', 'gold', regions);
    drawClickableButton(ctx, x + nameW + 8, y, randW, btnH, '🎲', 'create_name_random', 'dark', regions);
    return y + btnH;
  }

  renderCreate(regions: UiRegion[]): void {
    const ctx = this.ctx;
    const vw = this.viewW;
    const vh = this.viewH;
    const pad = 12;
    const btnH = 44;
    const sp = SPECIES[this.createSpecies];
    const landscape = vh < 500;
    const px = pad;
    const py = pad;
    const pw = vw - pad * 2;
    const ph = vh - pad * 2;
    drawParchmentPanel(ctx, px, py, pw, ph);
    ctx.fillStyle = '#5a3d28';
    ctx.font = '10px Cinzel, Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText(GAME_VERSION, px + pw - 8, py + 16);

    const innerBottom = py + ph - 12;

    if (landscape) {
      const inset = 20;
      const leftX = px + inset;
      const splitX = px + Math.floor(pw * 0.5);
      const leftColW = splitX - leftX - 6;
      const rightX = splitX + 6;
      const rightW = px + pw - inset - rightX;
      let yL = py + 14;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#2c1d14';
      ctx.font = 'bold 18px Cinzel, Georgia, serif';
      ctx.fillText('Character Creation', leftX, yL + 16);
      const titleBottom = yL + 22;
      yL = titleBottom + 10;
      const previewSlotH = 76;
      const previewTop = yL;
      const previewFeetY = previewTop + previewSlotH - 6;
      ctx.save();
      ctx.beginPath();
      ctx.rect(leftX, previewTop, leftColW, previewSlotH);
      ctx.clip();
      this.drawCreatePreviewSprite(
        ctx,
        leftX + leftColW / 2,
        previewFeetY,
        vw,
        vh,
        0.5,
        true,
      );
      ctx.restore();
      yL = previewTop + previewSlotH + 6;
      const specH = 40;
      const arrowPad = 44;
      drawClickableButton(ctx, leftX, yL, 40, specH, '◀', 'create_species_prev', 'dark', regions);
      drawClickableButton(
        ctx,
        leftX + leftColW - 40,
        yL,
        40,
        specH,
        '▶',
        'create_species_next',
        'dark',
        regions,
      );
      ctx.fillStyle = '#2c1d14';
      ctx.font = '600 12px Cinzel, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(sp.label, leftX + leftColW / 2, yL + 16);
      yL += specH + 4;
      ctx.font = '10px "Source Serif 4", Georgia, serif';
      ctx.fillStyle = '#5a3d28';
      ctx.textAlign = 'left';
      const descMax = leftColW - arrowPad * 2;
      ctx.fillText(
        truncateCreateDesc(ctx, sp.desc, descMax),
        leftX + arrowPad,
        yL + 12,
      );
      yL += 22;
      yL = this.drawCreateNameButtons(ctx, regions, leftX, yL, leftColW, 40);
      yL += 6;
      drawClickableButton(ctx, leftX, yL, 40, 40, '−', 'create_palette_down', 'dark', regions);
      ctx.fillStyle = '#2c1d14';
      ctx.font = '12px "Source Serif 4", Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillText(`Palette ${this.createPalette}`, leftX + 48, yL + 26);
      drawClickableButton(ctx, leftX + leftColW - 40, yL, 40, 40, '+', 'create_palette_up', 'dark', regions);

      let yR = py + 14;
      ctx.fillStyle = '#2c1d14';
      ctx.font = '600 13px Cinzel, Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillText(`POINTS LEFT: ${this.createPointsLeft}`, rightX, yR + 16);
      yR += 28;
      this.drawCreateStatRows(ctx, regions, rightX, yR, rightW, true, 36, 38);
      drawClickableButton(
        ctx,
        rightX,
        innerBottom - btnH,
        rightW,
        btnH,
        'BEGIN ADVENTURE',
        'create_begin',
        'bright',
        regions,
      );
    } else if (vw >= 700) {
      const inset = 28;
      const contentLeft = px + inset;
      const splitX = px + Math.floor(pw * 0.52);
      const leftColW = splitX - contentLeft - 10;
      const rightLeft = splitX + 10;
      const rightColW = px + pw - inset - rightLeft;
      const previewTop = py + 20;
      const previewBottom = innerBottom - 12;
      const previewCx = rightLeft + rightColW / 2;
      const previewCy = (previewTop + previewBottom) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(rightLeft, previewTop, rightColW, previewBottom - previewTop);
      ctx.clip();
      this.drawCreatePreviewSprite(ctx, previewCx, previewCy, vw, vh, 0.92);
      ctx.restore();

      const leftColCx = contentLeft + leftColW / 2;
      let y = py + 24;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#2c1d14';
      ctx.font = 'bold 26px Cinzel, Georgia, serif';
      ctx.fillText('Character Creation', contentLeft, y + 20);
      y += 40;
      drawClickableButton(ctx, contentLeft, y, 44, btnH, '◀', 'create_species_prev', 'dark', regions);
      drawClickableButton(
        ctx,
        contentLeft + leftColW - 44,
        y,
        44,
        btnH,
        '▶',
        'create_species_next',
        'dark',
        regions,
      );
      ctx.fillStyle = '#2c1a0e';
      ctx.font = '600 15px Cinzel, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(sp.label, leftColCx, y + 26);
      y += btnH + 6;
      ctx.font = '12px "Source Serif 4", Georgia, serif';
      ctx.fillStyle = '#5a3d28';
      ctx.fillText(truncateCreateDesc(ctx, sp.desc, leftColW - 16), leftColCx, y + 12);
      y += 28;
      y = this.drawCreateNameButtons(ctx, regions, contentLeft, y, leftColW, btnH);
      y += 10;
      drawClickableButton(ctx, contentLeft, y, btnH, btnH, '−', 'create_palette_down', 'dark', regions);
      drawClickableButton(
        ctx,
        contentLeft + leftColW - btnH,
        y,
        btnH,
        btnH,
        '+',
        'create_palette_up',
        'dark',
        regions,
      );
      ctx.fillStyle = '#2c1a0e';
      ctx.font = '13px "Source Serif 4", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Palette ${this.createPalette}`, leftColCx, y + 28);
      y += btnH + 10;
      this.drawCreateStatRows(ctx, regions, contentLeft, y, leftColW, false, 40, 44);
      const beginY = innerBottom - btnH;
      ctx.fillStyle = '#2c1a0e';
      ctx.font = '600 12px Cinzel, Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillText(`Points left: ${this.createPointsLeft}`, contentLeft, beginY - 10);
      drawClickableButton(
        ctx,
        contentLeft,
        beginY,
        leftColW,
        btnH,
        'BEGIN ADVENTURE',
        'create_begin',
        'bright',
        regions,
      );
    } else {
      const titleH = 34;
      let y = py + 12;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#2c1d14';
      ctx.font = vw < 420 ? 'bold 20px Cinzel, Georgia, serif' : 'bold 24px Cinzel, Georgia, serif';
      ctx.fillText('Character Creation', vw / 2, y + 20);
      y += titleH + 8;
      drawClickableButton(ctx, px + 12, y, 52, btnH, '◀', 'create_species_prev', 'dark', regions);
      drawClickableButton(ctx, px + pw - 64, y, 52, btnH, '▶', 'create_species_next', 'dark', regions);
      ctx.fillStyle = '#2c1d14';
      ctx.font = '600 14px Cinzel, Georgia, serif';
      ctx.fillText(sp.label, vw / 2, y + 18);
      y += btnH + 2;
      ctx.font = '11px "Source Serif 4", Georgia, serif';
      ctx.fillStyle = '#5a3d28';
      ctx.fillText(truncateCreateDesc(ctx, sp.desc, pw - 32), vw / 2, y + 12);
      y += 24;
      y = this.drawCreateNameButtons(ctx, regions, px + 12, y, pw - 24, btnH);
      y += 8;
      drawClickableButton(ctx, px + 12, y, btnH, btnH, '−', 'create_palette_down', 'dark', regions);
      drawClickableButton(ctx, px + pw - 12 - btnH, y, btnH, btnH, '+', 'create_palette_up', 'dark', regions);
      ctx.fillStyle = '#2c1d14';
      ctx.font = '13px "Source Serif 4", Georgia, serif';
      ctx.fillText(`Look palette ${this.createPalette}`, vw / 2, y + btnH / 2);
      y += btnH + 8;
      this.drawCreateStatRows(ctx, regions, px + 12, y, pw - 24, true, 40, 44);
      y += 6 * 50 + 4;
      const previewSlotH = vw < 400 ? 120 : 136;
      const previewTop = y;
      const previewFeetY = previewTop + previewSlotH - 10;
      const previewCx = vw / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(px + 12, previewTop, pw - 24, previewSlotH);
      ctx.clip();
      this.drawCreatePreviewSprite(ctx, previewCx, previewFeetY, vw, vh, 0.52, true);
      ctx.restore();
      y = previewTop + previewSlotH + 6;
      const beginY = innerBottom - btnH;
      ctx.fillStyle = '#2c1d14';
      ctx.font = '600 12px Cinzel, Georgia, serif';
      ctx.fillText(`Points left: ${this.createPointsLeft}`, vw / 2, beginY - 8);
      drawClickableButton(
        ctx,
        px + 16,
        beginY,
        pw - 32,
        btnH,
        'BEGIN ADVENTURE',
        'create_begin',
        'bright',
        regions,
      );
    }
    ctx.textAlign = 'left';
  }

  drawCreateStatRows(
    ctx: CanvasRenderingContext2D,
    regions: UiRegion[],
    panelX: number,
    startY: number,
    panelInnerW: number,
    stacked: boolean,
    btnSize = 44,
    rowH = 50,
  ): void {
    const stats: { key: StatKey; label: string }[] = [
      { key: 'health', label: 'Health' },
      { key: 'mana', label: 'Mana' },
      { key: 'strength', label: 'Strength' },
      { key: 'magic', label: 'Magic' },
      { key: 'charm', label: 'Charm' },
      { key: 'agility', label: 'Agility' },
    ];
    const btn = Math.max(40, btnSize);
    const cols = stacked ? 1 : 2;
    const colW = panelInnerW / cols;
    stats.forEach((st, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = panelX + col * colW;
      const y = startY + row * rowH;
      const val = this.createAlloc[st.key] ?? 0;
      ctx.fillStyle = '#2c1d14';
      ctx.font = rowH < 42 ? '10px "Source Serif 4", Georgia, serif' : '12px "Source Serif 4", Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillText(st.label, x + btn * 2 + 6, y + btn / 2 + 4);
      ctx.textAlign = 'right';
      ctx.fillText(String(val), x + colW - 8, y + btn / 2 + 4);
      drawClickableButton(ctx, x, y, btn, btn, '−', `create_stat_${st.key}_minus`, 'dark', regions);
      drawClickableButton(
        ctx,
        x + btn + 4,
        y,
        btn,
        btn,
        '+',
        `create_stat_${st.key}_plus`,
        'dark',
        regions,
      );
    });
  }

  renderInn(regions: UiRegion[]): void {
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    this.innCam = clampInnCamera(this.innCam, w, h);
    const assets = this.assets ?? getGameAssets();
    if (!assets) {
      ctx.fillStyle = '#2c1d14';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f3e6cb';
      ctx.font = '18px Cinzel, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('Loading painterly art…', w / 2, h / 2);
      return;
    }
    const hall = innWorldHallBounds();
    const layout = innLayoutForView(this.innCam, w, h);
    drawInnHubBackgroundWorld(ctx, layout, hall, this.time);
    ctx.save();
    applyInnCameraTransform(ctx, this.innCam, w, h);
    const ppu = layout.pixelsPerUnit;
    const playerEnt = characterToEntity(this.player, this.innPlayerPos);
    if (this.hubEmoteSpin > 0) playerEnt.facing = this.time * 8;
    drawSpriteEntityWorld(ctx, playerEnt, assets, ppu, this.player.mutationIds, this.time);
    for (const n of INN_NPCS) {
      const comp = this.companions.find((c) => c.id === n.id);
      if (!comp) continue;
      const npos = this.innNpcWorldPos(n.id);
      drawHubCharacterWorld(ctx, npos.x, npos.y, ppu, this.time, assets, {
        id: n.id,
        species: comp.species,
        role: this.partyIds.includes(n.id) ? 'patron' : 'wanderer',
      });
    }
    for (const amb of INN_AMBIENT_NPCS) {
      drawHubCharacterWorld(ctx, amb.pos.x, amb.pos.y, ppu, this.time + amb.pos.x, assets, {
        id: amb.id,
        species: amb.species,
        role: amb.role,
        dancing: amb.role === 'dancer',
        facing: amb.role === 'innkeeper' ? 1 : -1,
      });
    }
    for (const adv of this.getInnCast()) {
      const pos = this.innMillPos[adv.id] ?? { x: 20, y: 13 };
      drawHubCharacterWorld(ctx, pos.x, pos.y, ppu, this.time + pos.x, assets, {
        id: adv.id,
        species: adv.species,
        role: adv.behavior === 'dance' ? 'dancer' : 'wanderer',
        dancing: adv.behavior === 'dance' || this.danceCelebrateTimer > 0,
        palette: adv.palette,
      });
    }
    for (const mascot of this.getInnMascotPositions()) {
      drawHubCharacterWorld(ctx, mascot.pos.x, mascot.pos.y, ppu, this.time, assets, {
        id: mascot.id,
        species: 'hibi',
        role: 'mascot',
      });
    }
    if (this.walkTarget) {
      drawWalkDestinationMarkerWorld(ctx, this.walkTarget, ppu, this.time);
    }
    if (this.innFocusKey?.startsWith('zone:')) {
      const zone = this.innFocusKey.slice(5) as (typeof INN_INTERACTABLES)[0]['zone'];
      const z = INN_INTERACTABLES.find((s) => s.zone === zone);
      if (z) drawInnFocusHighlight(ctx, z.pos, ppu, this.time);
    }
    if (this.innFocusKey?.startsWith('npc:')) {
      drawInnFocusHighlight(ctx, this.innNpcWorldPos(this.innFocusKey.slice(4)), ppu, this.time);
    }
    ctx.restore();

    if (this.danceCelebrateTimer > 0) {
      const dc = worldToPainted(INN_HALL.danceCenter, layout);
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.danceCelebrateTimer);
      ctx.fillStyle = '#ffd87a';
      for (let i = 0; i < 12; i++) {
        const a = this.time * 4 + i * 0.52;
        const r = 28 + Math.sin(a * 1.7) * 12;
        ctx.beginPath();
        ctx.arc(dc.x + Math.cos(a) * r, dc.y + Math.sin(a) * r * 0.55, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.font = 'bold 13px Cinzel, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff1c8';
      ctx.fillText('Celebration!', dc.x, dc.y - 42);
      ctx.restore();
    }
    const innPartyTop = hubPartyBarTop({ width: w, height: h }, this.partyIds.length + 1);
    for (const bubble of this.hubSpeechBubbles) {
      const sp = worldToPainted({ x: bubble.wx, y: bubble.wy - 0.95 }, layout);
      drawHubSpeechBubbleScreen(
        ctx,
        sp.x,
        sp.y,
        bubble.text,
        Math.min(200, w - 32),
        w,
        h,
        innPartyTop,
      );
    }
    if (this.innSipTimer > 0) {
      const sp = worldToPainted(this.innPlayerPos, layout);
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.innSipTimer);
      ctx.font = '12px "Source Serif 4", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#98e4c8';
      ctx.fillText('☕ cozy sip…', sp.x, sp.y - 1.1 * layout.pixelsPerUnit);
      ctx.restore();
    }
    for (const mascot of this.getInnMascotPositions()) {
      if (this.mascotSparkleId === mascot.id && this.mascotSparkleTimer > 0) {
        const sp = worldToPainted(mascot.pos, layout);
        drawMascotSparkleBurstScreen(
          ctx,
          sp.x,
          sp.y - 0.5 * layout.pixelsPerUnit,
          this.time,
          this.mascotSparkleTimer / 1.4,
        );
      }
    }
    const portal = INN_INTERACTABLES.find((z) => z.zone === 'portal');
    if (portal) {
      drawPortalParticles(ctx, worldToPainted(portal.pos, layout), this.time);
    }
    if (this.innFocusKey?.startsWith('zone:')) {
      const zone = this.innFocusKey.slice(5) as (typeof INN_INTERACTABLES)[0]['zone'];
      const z = INN_INTERACTABLES.find((s) => s.zone === zone);
      if (z) {
        drawInnStationLabelScreen(
          ctx,
          z.pos,
          layout,
          `${z.label}${z.action ? ` — ${z.action}` : ''}`,
          w,
        );
      }
    }
    if (this.innFocusKey?.startsWith('npc:')) {
      const nid = this.innFocusKey.slice(4);
      const comp = this.companions.find((c) => c.id === nid);
      if (comp) {
        const npos = this.innNpcWorldPos(nid);
        const recruited = this.partyIds.includes(nid);
        const sp = worldToPainted({ x: npos.x, y: npos.y - 0.9 }, layout);
        ctx.save();
        ctx.font = '600 11px Cinzel, Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(22, 18, 14, 0.82)';
        const label = comp.name.split(' ')[0] ?? comp.name;
        const tw = ctx.measureText(label).width + 16;
        ctx.fillRect(sp.x - tw / 2, sp.y - 12, tw, 22);
        ctx.strokeStyle = recruited ? '#c89b3c' : '#5a9a62';
        ctx.lineWidth = recruited ? 2 : 1.5;
        ctx.stroke();
        ctx.fillStyle = '#f4e8ce';
        ctx.fillText(label, sp.x, sp.y + 2);
        ctx.restore();
      }
    }
    drawTapRipples(ctx, this.tapRipples);
    drawInnViewportVignette(ctx, w, h);
    const partyForBar = this.getPartyCharacters().slice(1) as Companion[];
    drawInnHud(ctx, { ...this.hudBase(), party: partyForBar, hint: this.hint, hubScene: 'inn' }, regions);
  }

  renderMall(regions: UiRegion[]): void {
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    this.mallCam = clampMallCamera(this.mallCam, w, h);
    const assets = this.assets ?? getGameAssets();
    const hall = mallWorldHallBounds();
    const layout = innLayoutForView(this.mallCam, w, h);
    drawMallHubBackgroundWorld(ctx, layout, hall, this.time);
    ctx.save();
    applyInnCameraTransform(ctx, this.mallCam, w, h);
    const ppu = layout.pixelsPerUnit;
    const playerEnt = characterToEntity(this.player, this.mallPlayerPos);
    if (assets) {
      drawSpriteEntityWorld(ctx, playerEnt, assets, ppu, this.player.mutationIds, this.time);
    }
    for (const spot of MALL_NPC_SPOTS) {
      drawHubCharacterWorld(ctx, spot.pos.x, spot.pos.y, ppu, this.time, assets, {
        id: spot.id,
        species: spot.species,
        role: spot.role === 'guard' ? 'guard' : spot.role === 'merchant' ? 'merchant' : 'tourist',
      });
    }
    if (this.walkTarget) drawWalkDestinationMarkerWorld(ctx, this.walkTarget, ppu, this.time);
    ctx.restore();
    drawInnViewportVignette(ctx, w, h);
    const partyForBar = this.getPartyCharacters().slice(1) as Companion[];
    drawInnHud(ctx, { ...this.hudBase(), party: partyForBar, hint: this.hint, hubScene: 'mall' }, regions);
  }

  renderWilds(regions: UiRegion[]): void {
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    const wildsLayout = this.wildsLayout();
    const assets = this.assets ?? getGameAssets();
    if (!assets) {
      ctx.fillStyle = '#1a2838';
      ctx.fillRect(0, 0, w, h);
      return;
    }
    drawFullBleedEnv(ctx, assets.envWildsClearing, w, h, 0);
    const region = regionById(this.player.activeRegionId ?? DEFAULT_REGION_ID);
    drawWildsAmbience(ctx, w, h, this.time, {
      hue: region?.wildsHue,
      strength: region?.wildsTintStrength,
    });
    drawWildsSafeArrivalPad(
      ctx,
      this.wildsArrivalPos(),
      wildsLayout,
      this.time,
      WILDS_SAFE_ARRIVAL_RADIUS,
    );
    if (this.mallAmbushTelegraph > 0) {
      const ap = worldToPainted(this.wildsArrivalPos(), wildsLayout);
      const flick = Math.sin(this.time * 28) > 0 ? 0.85 : 0.25;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 60, 120, ${flick})`;
      ctx.lineWidth = 4;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(ap.x, ap.y, 36, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(255, 80, 140, ${flick * 0.35})`;
      ctx.font = 'bold 12px Cinzel, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('Ambush telegraph!', ap.x, ap.y - 44);
      ctx.restore();
    }
    for (const patrol of this.wildsPatrols) {
      drawPatrolAggroRing(ctx, patrol.center, wildsLayout, patrol.aggroRadius, this.time);
    }
    const objPos = this.wildsObjectivePos();
    if (this.wildsMap?.objectiveKind === 'beacon' && !this.objectiveComplete) {
      drawChaosBeacon(ctx, objPos, wildsLayout, this.time, false);
    }
    if (this.wildsMap?.objectiveKind === 'relic' && !this.relicCollected) {
      drawRelicPedestal(ctx, objPos, wildsLayout, this.time, false);
    }
    for (const site of this.wildsLoreSites) {
      if (site.kind === 'monolith') drawLoreMonolith(ctx, site.pos, wildsLayout, this.time);
      else drawChaosShrineProp(ctx, site.pos, wildsLayout, this.time);
    }
    if (this.explorationDone) {
      drawReturnPortalRing(ctx, this.wildsArrivalPos(), wildsLayout, this.time);
    }
    drawPickups(ctx, this.pickups, wildsLayout, this.time);
    drawProjectiles(ctx, this.projectiles, wildsLayout);
    drawSlashArcs(ctx, this.slashes, wildsLayout);

    const sorted = [...this.entities].sort(
      (a, b) => paintedDepthKey(a.pos) - paintedDepthKey(b.pos),
    );
    for (const e of sorted) {
      const muts =
        e.id === 'player'
          ? this.player.mutationIds
          : (this.companions.find((c) => c.id === e.id)?.mutationIds ?? []);
      const lunge = e.id === this.getPartyCharacters()[this.activePartyIndex]?.id ? this.attackLunge : 0;
      drawSpriteEntity(ctx, e, assets, wildsLayout, muts, this.time, lunge);
    }
    for (const e of this.entities) {
      if (e.windup) {
        drawWindupTelegraph(ctx, e, wildsLayout, this.time, this.paused);
      }
    }
    if (this.walkTarget) {
      drawWalkDestinationMarker(ctx, this.walkTarget, wildsLayout, this.time);
    }
    drawDamageFloats(ctx, this.damageFloats, wildsLayout);
    drawTapRipples(ctx, this.tapRipples);

    if (this.paused) {
      const party = this.getPartyCharacters();
      const active = party[this.activePartyIndex] ?? this.player;
      const activeEnt = this.entities.find((en) => en.id === active.id);
      const from = activeEnt
        ? worldToPainted(activeEnt.pos, wildsLayout)
        : { x: w / 2, y: h / 2 };
      drawPauseCanvasFx(
        ctx,
        from.x,
        from.y - 50,
        this.input.mouseX,
        this.input.mouseY,
        this.queuedAim,
        wildsLayout,
        this.queuedAttack,
      );
    }

    drawCombatHud(ctx, this.hudBase(), regions);
  }

  renderOverlays(regions: UiRegion[]): void {
    if (!this.overlay) return;
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    if (this.overlay === 'quest_board') {
      drawQuestBoardTimber(ctx, this.hudBase(), regions);
    }
    if (this.overlay === 'party_roster') {
      drawPartyRosterOverlay(
        ctx,
        { ...this.hudBase(), partyIds: this.partyIds, companions: this.companions },
        regions,
      );
    }
    if (this.overlay === 'companion_inspect' && this.recruitInspectId) {
      const c = this.companions.find((x) => x.id === this.recruitInspectId);
      if (c) {
        ctx.fillStyle = 'rgba(12, 8, 16, 0.35)';
        ctx.fillRect(0, 0, w, h);
        drawCompanionInspectCard(
          ctx,
          c,
          this.partyIds.includes(c.id),
          this.player.level,
          w,
          h,
          regions,
        );
      }
    }
    if (this.overlay === 'recruit') {
      const pw = Math.min(560, w - 24);
      const ph = Math.min(360, h - 48);
      const px = (w - pw) / 2;
      const py = (h - ph) / 2;
      drawParchmentPanel(ctx, px, py, pw, ph);
      ctx.fillStyle = '#f4d58d';
      ctx.font = 'bold 22px Cinzel';
      ctx.textAlign = 'center';
      ctx.fillText('Recruit Companions (max 3)', w / 2, py + 40);
      this.companions.forEach((c, i) => {
        ctx.fillStyle = '#ddd';
        ctx.font = '14px "Source Serif 4"';
        ctx.fillText(`${i + 1}. ${c.name} — ${c.species}`, w / 2, py + 80 + i * 28);
      });
      drawClickableButton(ctx, px + pw - 100, py + 12, 88, 44, 'Close', 'overlay_close', 'dark', regions);
    }
    if (this.overlay === 'species' && this.player.gold >= SPECIES_CHANGE_COST) {
      const pw = Math.min(400, w - 24);
      const ph = Math.min(200, h - 48);
      const px = (w - pw) / 2;
      const py = (h - ph) / 2;
      drawParchmentPanel(ctx, px, py, pw, ph);
      ctx.fillStyle = '#f4e4bc';
      ctx.font = '16px "Source Serif 4"';
      ctx.textAlign = 'center';
      ctx.fillText(`Species-Change Machine (${SPECIES_CHANGE_COST} gold)`, w / 2, py + 40);
      ctx.fillText('Tap a species row or press 1-5', w / 2, py + 70);
      drawClickableButton(ctx, px + pw - 100, py + 12, 88, 44, 'Close', 'overlay_close', 'dark', regions);
    }
    if (this.overlay === 'conflict') {
      drawConflictOverlay(ctx, this.hudBase(), regions);
    }
    if (this.overlay === 'merchant_gear') {
      const pw = Math.min(440, w - 24);
      const ph = Math.min(200, h - 48);
      const px = (w - pw) / 2;
      const py = (h - ph) / 2;
      drawParchmentPanel(ctx, px, py, pw, ph);
      ctx.fillStyle = '#f4e4bc';
      ctx.textAlign = 'center';
      ctx.font = '16px Cinzel';
      ctx.fillText('Merchant — Consumables (25 gold)', w / 2, py + 40);
      drawClickableButton(ctx, px + pw - 100, py + 12, 88, 44, 'Close', 'overlay_close', 'dark', regions);
    }
    if (this.overlay === 'menu') {
      drawGameMenuOverlay(ctx, this.hudBase(), regions, this.saveToastTimer > 0);
    }
    if (this.overlay === 'portal_travel') {
      drawPortalTravelOverlay(ctx, this.hudBase(), regions, {
        mallUnlocked: canAccessPortalMall(this.player),
      });
    }
    if (this.overlay === 'innkeeper') {
      const rumor = INNKEEPER_RUMORS[this.rumorIndex % INNKEEPER_RUMORS.length]!;
      drawInnkeeperOverlay(ctx, this.hudBase(), regions, rumor);
    }
    if (this.overlay === 'codex') {
      drawCodexOverlay(ctx, this.hudBase(), regions);
    }
    if (this.overlay === 'mall_boutique') {
      drawMallBoutiqueOverlay(ctx, this.hudBase(), regions);
    }
  }

  /** Used by scripts/capture-screenshots.mjs */
  bootstrapDemoSave(): void {
    this.player = createPlayer('Rainbow Goblin', 'rainbow_goblin', 0, {
      health: 8,
      mana: 6,
      strength: 6,
      magic: 8,
      charm: 5,
    });
    this.player.name = 'Rainbow Goblin';
    this.player.mutationIds = [
      'partially_chocolate',
      'fire_touched',
      'extra_arm',
      'crystal_arm',
      'rabbit_legs',
    ];
    this.player.stats.charm = 11;
    this.companions = INN_NPCS.map((n) =>
      createNpcCompanion(n.id, n.name, n.species, this.player.level),
    );
    this.partyIds = ['npc_ember', 'npc_boulder', 'npc_fenn'];
    this.quests = [
      {
        id: 'q_explore',
        kind: 'exploration',
        title: 'Explore the Wilds',
        description: 'Reach the far landmark clearing beyond the portal mist.',
        objective: 'Reach landmark',
        completed: false,
        active: true,
      },
      {
        id: 'q_conflict',
        kind: 'personal_conflict',
        title: 'The Stolen Recipe',
        description: 'Settle a dispute between Ember and Boulder before knives fly.',
        objective: '',
        completed: false,
        active: true,
      },
      {
        id: 'q_scout',
        kind: 'exploration',
        title: 'Scout the Mistwood',
        description: 'Map the shimmering groves for the Inn ledger.',
        objective: '',
        completed: false,
        active: false,
      },
    ];
    this.scene = 'inn';
    this.innPlayerPos = { x: 20.5, y: 13.4 };
    this.innCam = { x: 21, y: 10.5 };
    this.walkTarget = null;
    this.walkOnArrive = null;
    this.overlay = null;
    this.showCharacter = false;
    this.hint = '';
  }

  screenshotWildsCombat(): void {
    this.bootstrapDemoSave();
    this.startWilds();
    this.runTimer = 8 * 60 + 42;
    this.runLoot = 12;
    this.wildsPlayerPos = { x: 9, y: 9 };
    for (const e of this.entities) {
      if (e.id === 'player') {
        e.pos = { x: 8.5, y: 9 };
        e.hp = 132;
        e.maxHp = 150;
        e.mana = 54;
        e.maxMana = 80;
      }
      if (e.id === 'npc_ember') {
        e.pos = { x: 7.8, y: 9.4 };
        e.hp = 98;
        e.maxHp = 120;
        e.mana = 40;
        e.maxMana = 60;
      }
      if (e.id === 'npc_boulder') {
        e.pos = { x: 8.2, y: 10.2 };
        e.hp = 110;
        e.maxHp = 140;
        e.mana = 30;
        e.maxMana = 50;
      }
    }
    let i = 0;
    for (const e of this.entities.filter((en) => en.isEnemy)) {
      e.pos = { x: 10.5 + i * 0.6, y: 8.5 + (i % 2) * 0.8 };
      i++;
    }
    const boss = this.entities.find((e) => e.name === 'Wild Beholder');
    if (boss) {
      boss.pos = { x: 11.2, y: 7.8 };
      boss.windup = { timer: 0.85, max: 1.4, radius: 2.5 };
    }
    this.paused = true;
    this.queuedAttack = true;
    this.queuedAim = { x: 11, y: 8 };
    this.input.mouseX = 720;
    this.input.mouseY = 380;
  }

  screenshotCharacterPanel(): void {
    this.bootstrapDemoSave();
    this.scene = 'inn';
    this.showCharacter = true;
  }

  screenshotConflict(): void {
    this.bootstrapDemoSave();
    this.screenshotWildsCombat();
    this.overlay = 'conflict';
  }

  screenshotQuestBoard(): void {
    this.bootstrapDemoSave();
    this.scene = 'inn';
    this.overlay = 'quest_board';
    this.quests.forEach((q) => {
      q.active = false;
    });
    this.innPlayerPos = { x: 14, y: 8.2 };
    this.innCam = { ...this.innPlayerPos };
  }

  screenshotSocketSwapper(): void {
    this.bootstrapDemoSave();
    this.scene = 'inn';
    this.overlay = 'socket_swapper';
    this.socketSelectedGem = 1;
    this.pendingSwapGemId = 'topaz';
  }

  screenshotInnHall(): void {
    this.bootstrapDemoSave();
    this.scene = 'inn';
    this.overlay = null;
    this.innPlayerPos = { x: 22, y: 14 };
    this.innCam = { x: 22, y: 12 };
  }

  /**
   * Max screen-space drift (px) between dance floor and quest-board ring across two camera poses.
   * Must be 0 when background and rings share one world transform.
   */
  hubMarkerRelativeDriftPx(camA: Vec2, camB: Vec2): number {
    const rel = (cam: Vec2) => {
      const layout = innLayoutForView(cam, this.viewW, this.viewH);
      const dc = worldToPainted(INN_HALL.danceCenter, layout);
      const quest = INN_INTERACTABLES.find((z) => z.zone === 'quest_board');
      const qp = quest ? worldToPainted(quest.pos, layout) : dc;
      return { x: dc.x - qp.x, y: dc.y - qp.y };
    };
    const a = rel(camA);
    const b = rel(camB);
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  /** Screen delta for a world anchor when the camera moves (for parallax lock tests). */
  hubWorldScreenDelta(world: Vec2, camA: Vec2, camB: Vec2): Vec2 {
    return innHubScreenDeltaForWorldPoint(world, camA, camB, this.viewW, this.viewH);
  }

  /** Playwright: painted portal anchor in current inn view (tap-to-walk target). */
  portalScreenCenter(): Vec2 {
    const portal = INN_INTERACTABLES.find((z) => z.zone === 'portal');
    if (!portal) return { x: this.viewW / 2, y: this.viewH / 2 };
    return worldToPainted(portal.pos, innLayoutForView(this.innCam, this.viewW, this.viewH));
  }

  /** Extreme clamped hall camera poses for screenshot regression tests. */
  hubInnCameraExtents(): { west: Vec2; east: Vec2; center: Vec2 } {
    const ppu = innHubPixelsPerUnit(this.viewW, this.viewH);
    const bg = innHubBackgroundWorldBounds(ppu);
    const halfW = this.viewW / (2 * ppu);
    const halfH = this.viewH / (2 * ppu);
    const y = INN_HALL.danceCenter.y;
    const west: Vec2 = {
      x: bg.maxX - bg.minX <= halfW * 2 ? (bg.minX + bg.maxX) / 2 : bg.minX + halfW,
      y: bg.maxY - bg.minY <= halfH * 2 ? (bg.minY + bg.maxY) / 2 : y,
    };
    const east: Vec2 = {
      x: bg.maxX - bg.minX <= halfW * 2 ? (bg.minX + bg.maxX) / 2 : bg.maxX - halfW,
      y: west.y,
    };
    const center: Vec2 = { x: (bg.minX + bg.maxX) / 2, y: (bg.minY + bg.maxY) / 2 };
    return { west, east, center };
  }

  /** Samples at mid-height — counts pixels matching the hub backdrop fill (#2c1d14) outside the JPEG. */
  /** Playwright / debug: party roster, stances, and entity vitals. */
  debugPartyState(): {
    partyIds: string[];
    activePartyIndex: number;
    stances: Record<string, Stance>;
    entityHp: Record<string, number>;
  } {
    const stances: Record<string, Stance> = {};
    for (const c of this.companions) stances[c.id] = c.stance;
    const entityHp: Record<string, number> = {};
    for (const e of this.entities) entityHp[e.id] = e.hp;
    return {
      partyIds: [...this.partyIds],
      activePartyIndex: this.activePartyIndex,
      stances,
      entityHp,
    };
  }

  debugRecruitCompanion(id: string): boolean {
    const c = this.companions.find((x) => x.id === id);
    if (!c) return false;
    this.applyRecruit(c);
    return true;
  }

  debugDismissCompanion(id: string): boolean {
    const c = this.companions.find((x) => x.id === id);
    if (!c) return false;
    this.applyDismiss(c);
    return true;
  }

  debugSetCompanionStance(id: string, stance: Stance): boolean {
    if (stance !== 'attack' && stance !== 'defend' && stance !== 'heal') return false;
    setCompanionStance(this.companions, this.partyIds, stance, id);
    return true;
  }

  debugKoCompanion(id: string): boolean {
    const ent = this.entities.find((e) => e.id === id);
    if (!ent || ent.isEnemy) return false;
    ent.hp = 0;
    return true;
  }

  hubVoidEdgePixelCount(): number {
    const w = this.viewW;
    const h = this.viewH;
    const ctx = this.ctx;
    const dpr = this.canvas.width / w;
    const sample = (sx: number, sy: number): [number, number, number] => {
      const d = ctx.getImageData(Math.floor(sx * dpr), Math.floor(sy * dpr), 1, 1).data;
      return [d[0], d[1], d[2]];
    };
    const isBackdropFill = (rgb: [number, number, number]) => {
      const old = Math.abs(rgb[0] - 44) < 6 && Math.abs(rgb[1] - 29) < 6 && Math.abs(rgb[2] - 20) < 6;
      const dark = Math.abs(rgb[0] - 26) < 8 && Math.abs(rgb[1] - 18) < 8 && Math.abs(rgb[2] - 12) < 8;
      const sunlit = Math.abs(rgb[0] - 248) < 12 && Math.abs(rgb[1] - 240) < 12 && Math.abs(rgb[2] - 224) < 12;
      return old || dark || sunlit;
    };
    const midY = Math.floor(h * 0.46);
    let count = 0;
    for (let x = 0; x < 16; x++) {
      if (isBackdropFill(sample(x, midY))) count++;
      if (isBackdropFill(sample(w - 1 - x, midY))) count++;
    }
    return count;
  }
}
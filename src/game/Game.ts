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
  StatKey,
} from './types.ts';
import { GEM_POOL, PART_POOL } from './items.ts';
import { INN_INTERACTABLES } from '../scenes/innScene.ts';
import { generateWildsMap, type WildsMap } from '../scenes/wildsScene.ts';
import { getGameAssets, loadGameAssets, type GameAssets } from '../render/assets.ts';
import {
  drawConflictOverlay,
  drawCharacterPanel,
  drawCombatHud,
  drawInnHud,
  drawParchmentPanel,
  type HudContext,
} from '../render/hud.ts';
import {
  INN_PAINTED_LAYOUT,
  paintedDepthKey,
  paintedToWorld,
  WILDS_PAINTED_LAYOUT,
  worldToPainted,
} from '../render/sceneSpace.ts';
import {
  drawFullBleedEnv,
  drawInnFloorRing,
  drawPauseCanvasFx,
  drawPickups,
  drawPortalParticles,
  drawProjectiles,
  drawReturnPortalRing,
  drawSlashArcs,
  drawSpriteEntity,
  drawWildsAmbience,
  drawWindupTelegraph,
  type FxProjectile,
  type FxSlash,
  type PickupOrb,
} from '../render/painter.ts';
import {
  characterToEntity,
  pickupMana,
  spawnEnemy,
  updateCombat,
} from './combat.ts';

type Scene = 'create' | 'inn' | 'wilds';
type Overlay =
  | null
  | 'quest_board'
  | 'merchant_gear'
  | 'merchant_parts'
  | 'recruit'
  | 'species'
  | 'conflict'
  | 'menu';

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
  runLoot = 0;
  wildsSeed = 42;
  wildsMap!: WildsMap;
  explorationDone = false;

  innPlayerPos = { x: 9, y: 9 };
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

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No canvas context');
    this.ctx = ctx;
    this.input = new Input();
    this.input.attach(canvas);
    const auto = loadAutosave();
    if (auto?.player) {
      this.loadSnapshot(auto);
      this.scene = auto.scene === 'wilds' ? 'inn' : auto.scene;
    } else {
      this.initCreate();
    }
    this.resize();
    window.addEventListener('resize', () => this.resize());
    void loadGameAssets().then((a) => {
      this.assets = a;
      this.assetsReady = true;
    });
  }

  resize(): void {
    const w = 1280;
    const h = 720;
    this.canvas.width = w;
    this.canvas.height = h;
    this.cam.x = w / 2;
    this.cam.y = h / 2;
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const layout = this.scene === 'wilds' ? WILDS_PAINTED_LAYOUT : INN_PAINTED_LAYOUT;
    return paintedToWorld(sx, sy, layout);
  }

  initCreate(): void {
    this.scene = 'create';
    this.createName = 'Wanderer';
    this.createSpecies = 'rainbow_goblin';
    this.createPointsLeft = STAT_POINTS_AT_CREATE;
    this.createAlloc = {};
  }

  loadSnapshot(s: GameSnapshot): void {
    this.player = s.player;
    this.companions = s.companions;
    this.partyIds = s.partyIds;
    this.quests = s.quests;
    this.inventoryParts = s.inventoryParts;
    this.inventoryGems = s.inventoryGems;
    this.runLoot = s.runLoot;
    this.wildsSeed = s.wildsSeed;
    this.explorationDone = s.explorationDone;
    this.scene = s.scene === 'wilds' ? 'inn' : s.scene;
  }

  snapshot(): GameSnapshot {
    return {
      version: 1,
      player: this.player,
      companions: this.companions,
      partyIds: this.partyIds,
      quests: this.quests,
      inventoryParts: this.inventoryParts,
      inventoryGems: this.inventoryGems,
      runLoot: this.runLoot,
      wildsSeed: this.wildsSeed,
      scene: this.scene,
      explorationDone: this.explorationDone,
    };
  }

  tick(dt: number): void {
    this.time += dt;
    if (this.input.consumePress('f5')) {
      saveToSlot(0, this.snapshot());
      this.hint = 'Saved to Slot 1';
    }
    if (this.input.consumePress('escape')) {
      if (this.overlay) this.overlay = null;
      else if (this.showCharacter) this.showCharacter = false;
      else this.overlay = this.overlay === 'menu' ? null : 'menu';
    }
    if (this.input.consumePress('c')) this.showCharacter = !this.showCharacter;

    if (this.scene === 'create') {
      this.updateCreate();
    } else if (this.scene === 'inn') {
      this.updateInn(dt);
    } else if (this.scene === 'wilds') {
      this.updateWilds(dt);
    }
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
    if (this.input.consumePress('enter')) {
      this.player = createPlayer(
        this.createName,
        this.createSpecies,
        this.createPalette,
        this.createAlloc,
      );
      this.companions = INN_NPCS.map((n) =>
        createNpcCompanion(n.id, n.name, n.species, this.player.level),
      );
      this.quests = [
        {
          id: 'q_explore',
          kind: 'exploration',
          title: 'Explore the Wilds',
          description: 'Reach the far landmark clearing.',
          objective: 'Reach the marked place',
          completed: false,
          active: false,
        },
        {
          id: 'q_conflict',
          kind: 'personal_conflict',
          title: 'The Stolen Recipe',
          description: 'Settle a dispute between Ember and Boulder.',
          objective: 'Resolve peacefully or fight',
          completed: false,
          active: false,
        },
      ];
      this.scene = 'inn';
      this.hint = 'Welcome to Abobatheosis Inn';
    }
  }

  updateInn(dt: number): void {
    const move = this.input.movement;
    this.innPlayerPos.x += move.x * 3.5 * dt;
    this.innPlayerPos.y += move.y * 3.5 * dt;
    this.innPlayerPos.x = Math.max(2.5, Math.min(17.5, this.innPlayerPos.x));
    this.innPlayerPos.y = Math.max(4, Math.min(13.5, this.innPlayerPos.y));

    if (this.input.consumePress('e')) {
      const hit = INN_INTERACTABLES.find(
        (z) =>
          Math.hypot(z.pos.x - this.innPlayerPos.x, z.pos.y - this.innPlayerPos.y) < z.radius,
      );
      if (hit) this.handleInnZone(hit.zone);
    }
    if (this.overlay === 'conflict' && this.input.consumePress('1')) this.resolveConflict('fight');
    if (this.overlay === 'conflict' && this.input.consumePress('2')) this.resolveConflict('talk');
    if (this.overlay === 'conflict' && this.input.consumePress('3')) this.resolveConflict('mutation');
    if (this.overlay === 'conflict' && this.input.consumePress('4')) this.resolveConflict('bribe');
    if (this.overlay === 'conflict' && this.input.consumePress('5')) this.resolveConflict('friend');
  }

  handleInnZone(zone: string): void {
    switch (zone) {
      case 'portal':
        if (this.quests.some((q) => q.active)) this.startWilds();
        else this.hint = 'Accept a quest at the Quest Board first';
        break;
      case 'quest_board':
        this.overlay = 'quest_board';
        break;
      case 'merchant_gear':
        this.overlay = 'merchant_gear';
        if (this.input.consumePress('e')) this.buyConsumable();
        break;
      case 'merchant_parts':
        this.overlay = 'merchant_parts';
        break;
      case 'species_machine':
        this.overlay = 'species';
        break;
      case 'arena':
        this.player.socialProgress += 8;
        this.player.skillPoints += 1;
        this.player.relationships['arena_master'] = (this.player.relationships['arena_master'] ?? 0) + 5;
        this.hint = 'Friendly duel won! +Social progress, +1 skill point';
        break;
      case 'recruit':
        this.overlay = 'recruit';
        break;
      case 'rest':
        this.hint = 'Rested and healed (cosmetic)';
        break;
      default:
        break;
    }
  }

  buyConsumable(): void {
    if (this.player.gold >= 25) {
      this.player.gold -= 25;
      this.hint = 'Bought Healing Draught & Mana Tonic';
    }
  }

  startWilds(): void {
    this.scene = 'wilds';
    this.wildsMap = generateWildsMap(this.wildsSeed);
    this.runTimer = 0;
    this.runLoot = 0;
    this.explorationDone = false;
    this.wildsPlayerPos = { x: 8, y: 8 };
    this.entities = [];
    const party = this.getPartyCharacters();
    party.forEach((c, i) => {
      const ent = characterToEntity(c, {
        x: this.wildsPlayerPos.x + i * 0.5,
        y: this.wildsPlayerPos.y + i * 0.3,
      });
      this.entities.push(ent);
    });
    for (const cl of this.wildsMap.clearings) {
      if (cl.id === 'c0') continue;
      const n = cl.hasMiniboss ? 2 : 3;
      for (let i = 0; i < n; i++) {
        this.entities.push(
          spawnEnemy(
            `e_${cl.id}_${i}`,
            cl.hasMiniboss && i === 0 ? 'Wild Beholder' : 'Chaos Sprite',
            {
              x: cl.center.x + (Math.random() - 0.5) * 2,
              y: cl.center.y + (Math.random() - 0.5) * 2,
            },
            cl.hasMiniboss && i === 0,
          ),
        );
      }
    }
    this.activePartyIndex = 0;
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
      if (this.input.consumePress(String(i))) this.activePartyIndex = Math.min(i - 1, this.getPartyCharacters().length - 1);
    }
    if (!this.paused) this.runTimer += dt;

    const party = this.getPartyCharacters();
    const activeChar = party[this.activePartyIndex] ?? this.player;
    const activeEnt = this.entities.find((e) => e.id === activeChar.id);
    if (activeEnt) {
      this.wildsPlayerPos = { ...activeEnt.pos };
    }
    const aim = this.screenToWorld(this.input.mouseX, this.input.mouseY);
    const move = this.input.movement;
    updateCombat(
      this.entities,
      activeChar.id,
      this.companions.filter((c) => this.partyIds.includes(c.id)),
      this.player,
      this.paused ? 0 : dt,
      move,
      aim,
      this.input.keys.has('shift'),
      this.input.mouseDown,
      this.input.consumePress('q'),
      this.input.consumePress('e'),
      this.input.consumePress('r'),
      this.paused,
    );

    // Pickups
    const deadEnemies = this.entities.filter((x) => x.isEnemy && x.hp <= 0);
    for (const d of deadEnemies) {
      this.runLoot += 1;
      this.pickups.push({
        pos: { ...d.pos },
        kind: d.maxHp > 100 ? 'loot' : Math.random() > 0.5 ? 'mana' : 'stamina',
        t: Math.random() * 10,
        amount: 8,
      });
    }
    this.entities = this.entities.filter((e) => !e.isEnemy || e.hp > 0);
    this.updatePickups(dt);
    this.updateFx(dt);
    this.clampWildsMovement();

    const far = this.wildsMap.clearings.find((c) => c.id === 'c2');
    if (far && Math.hypot(this.wildsPlayerPos.x - far.center.x, this.wildsPlayerPos.y - far.center.y) < 3) {
      const eq = this.quests.find((q) => q.kind === 'exploration' && q.active);
      if (eq && !eq.completed) {
        eq.completed = true;
        this.explorationDone = true;
        this.hint = 'Exploration complete! Return portal open — press [E] at spawn';
      }
    }
    if (this.explorationDone && Math.hypot(this.wildsPlayerPos.x - 8, this.wildsPlayerPos.y - 8) < 2) {
      if (this.input.consumePress('e')) this.returnToInn();
    }

    const cq = this.quests.find((q) => q.kind === 'personal_conflict' && q.active && !q.completed);
    if (cq && Math.hypot(this.wildsPlayerPos.x - 14, this.wildsPlayerPos.y - 10) < 2.5) {
      this.overlay = 'conflict';
    }

    if (this.entities.filter((e) => e.isEnemy).length === 0 && this.runLoot > 5) {
      pickupMana(this.entities[0]!, 20);
    }
  }

  returnToInn(): void {
    this.player.gold += this.runLoot * 5;
    this.scene = 'inn';
    this.overlay = null;
    this.hint = 'Back at Abobatheosis Inn';
    this.quests.forEach((q) => {
      if (q.completed) q.active = false;
    });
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
    ctx.fillStyle = '#120818';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.scene === 'create') {
      this.renderCreate();
      return;
    }
    if (this.scene === 'inn') this.renderInn();
    else this.renderWilds();
    this.renderOverlays();
    if (this.showCharacter && this.player) {
      drawCharacterPanel(ctx, this.hudBase());
    }
  }

  hudBase(): HudContext {
    return {
      width: this.canvas.width,
      height: this.canvas.height,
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
      dialogueAnchor:
        this.overlay === 'conflict' && this.scene === 'wilds'
          ? worldToPainted({ x: 14, y: 10 }, WILDS_PAINTED_LAYOUT)
          : null,
    };
  }

  fireQueuedAttack(): void {
    const party = this.getPartyCharacters();
    const active = party[this.activePartyIndex] ?? this.player;
    const activeEnt = this.entities.find((e) => e.id === active.id);
    if (activeEnt && this.queuedAim) {
      activeEnt.facing = Math.atan2(
        this.queuedAim.y - activeEnt.pos.y,
        this.queuedAim.x - activeEnt.pos.x,
      );
      this.attackLunge = 1;
      this.slashes.push({
        pos: { ...activeEnt.pos },
        angle: activeEnt.facing,
        life: 0.25,
        color: '#e4c068',
      });
    }
    this.queuedAttack = false;
  }

  updatePickups(dt: number): void {
    const party = this.getPartyCharacters();
    const active = this.entities.find((e) => e.id === (party[this.activePartyIndex]?.id ?? 'player'));
    if (!active) return;
    this.pickups = this.pickups.filter((o) => {
      if (Math.hypot(o.pos.x - active.pos.x, o.pos.y - active.pos.y) < 1.3) {
        if (o.kind === 'mana') active.mana = Math.min(active.maxMana, active.mana + o.amount);
        else if (o.kind === 'stamina') active.mana = Math.min(active.maxMana, active.mana + o.amount * 0.5);
        return false;
      }
      o.t += dt;
      return true;
    });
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
    if (this.attackLunge > 0) this.attackLunge = Math.max(0, this.attackLunge - dt * 3.5);
  }

  clampWildsMovement(): void {
    const hub = { x: 9, y: 9 };
    for (const e of this.entities.filter((en) => !en.isEnemy)) {
      const dx = e.pos.x - hub.x;
      const dy = e.pos.y - hub.y;
      const d = Math.hypot(dx, dy);
      if (d > 5.8) {
        e.pos.x = hub.x + (dx / d) * 5.8;
        e.pos.y = hub.y + (dy / d) * 5.8;
      }
    }
  }

  renderCreate(): void {
    const ctx = this.ctx;
    const sp = SPECIES[this.createSpecies];
    drawParchmentPanel(ctx, 140, 80, 1000, 560);
    ctx.fillStyle = '#f4d58d';
    ctx.font = 'bold 36px Cinzel';
    ctx.textAlign = 'center';
    ctx.fillText('Character Creation', 640, 130);
    ctx.font = '18px "Source Serif 4"';
    ctx.fillStyle = '#f4e4bc';
    ctx.fillText(`Name: ${this.createName} (edit in code / default Wanderer)`, 640, 170);
    ctx.fillText(`Species: ${sp.label}  ←/→ to change`, 640, 210);
    ctx.font = '14px "Source Serif 4"';
    ctx.fillText(sp.desc, 640, 236);
    ctx.fillText(`Look palette: ${this.createPalette}  ↑/↓`, 640, 270);
    ctx.fillText(`Points left: ${this.createPointsLeft} — press 1-6 to add to stats`, 640, 310);
    ctx.fillText('Enter to begin at Abobatheosis Inn', 640, 580);
    // Preview sprite
    const assets = this.assets ?? getGameAssets();
    if (assets) {
      const fake = characterToEntity(
        createPlayer('Preview', this.createSpecies, this.createPalette, this.createAlloc),
        { x: 9, y: 9 },
      );
      drawSpriteEntity(ctx, fake, assets, INN_PAINTED_LAYOUT, [], this.time);
    }
  }

  renderInn(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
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
    drawFullBleedEnv(ctx, assets.envInnHub, w, h, this.time);
    drawPortalParticles(ctx, worldToPainted(INN_INTERACTABLES[0]!.pos, INN_PAINTED_LAYOUT), this.time);
    for (const z of INN_INTERACTABLES) {
      const near =
        Math.hypot(z.pos.x - this.innPlayerPos.x, z.pos.y - this.innPlayerPos.y) <
        z.radius + 0.6;
      const highlight = [
        'portal',
        'species_machine',
        'merchant_gear',
        'recruit',
        'arena',
        'quest_board',
      ].includes(z.zone);
      if (highlight || near) {
        drawInnFloorRing(ctx, z.pos, INN_PAINTED_LAYOUT, this.time, near ? z.label : undefined);
      }
    }
    const fakePlayer = characterToEntity(this.player, this.innPlayerPos);
    drawSpriteEntity(
      ctx,
      fakePlayer,
      assets,
      INN_PAINTED_LAYOUT,
      this.player.mutationIds,
      this.time,
    );
    drawInnHud(ctx, { ...this.hudBase(), party: this.companions, hint: this.hint });
  }

  renderWilds(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const assets = this.assets ?? getGameAssets();
    if (!assets) {
      ctx.fillStyle = '#1a2838';
      ctx.fillRect(0, 0, w, h);
      return;
    }
    drawFullBleedEnv(ctx, assets.envWildsClearing, w, h, 0);
    drawWildsAmbience(ctx, w, h, this.time);
    if (this.explorationDone) {
      drawReturnPortalRing(ctx, { x: 8, y: 8 }, WILDS_PAINTED_LAYOUT, this.time);
    }
    drawPickups(ctx, this.pickups, WILDS_PAINTED_LAYOUT, this.time);
    drawProjectiles(ctx, this.projectiles, WILDS_PAINTED_LAYOUT);
    drawSlashArcs(ctx, this.slashes, WILDS_PAINTED_LAYOUT);

    const sorted = [...this.entities].sort(
      (a, b) => paintedDepthKey(a.pos) - paintedDepthKey(b.pos),
    );
    for (const e of sorted) {
      const muts =
        e.id === 'player'
          ? this.player.mutationIds
          : (this.companions.find((c) => c.id === e.id)?.mutationIds ?? []);
      const lunge = e.id === this.getPartyCharacters()[this.activePartyIndex]?.id ? this.attackLunge : 0;
      drawSpriteEntity(ctx, e, assets, WILDS_PAINTED_LAYOUT, muts, this.time, lunge);
    }
    for (const e of this.entities) {
      if (e.windup) {
        drawWindupTelegraph(ctx, e, WILDS_PAINTED_LAYOUT, this.time, this.paused);
      }
    }

    if (this.paused) {
      const party = this.getPartyCharacters();
      const active = party[this.activePartyIndex] ?? this.player;
      const activeEnt = this.entities.find((en) => en.id === active.id);
      const from = activeEnt
        ? worldToPainted(activeEnt.pos, WILDS_PAINTED_LAYOUT)
        : { x: w / 2, y: h / 2 };
      drawPauseCanvasFx(
        ctx,
        from.x,
        from.y - 50,
        this.input.mouseX,
        this.input.mouseY,
        this.queuedAim,
        WILDS_PAINTED_LAYOUT,
        this.queuedAttack,
      );
    }

    drawCombatHud(ctx, this.hudBase());
  }

  renderOverlays(): void {
    if (!this.overlay) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (this.overlay === 'quest_board') {
      drawParchmentPanel(ctx, w / 2 - 260, h / 2 - 160, 520, 320);
      ctx.fillStyle = '#f4d58d';
      ctx.font = 'bold 22px Cinzel';
      ctx.textAlign = 'center';
      ctx.fillText('Quest Board', w / 2, h / 2 - 120);
      ctx.font = '15px "Source Serif 4"';
      ctx.fillStyle = '#eee';
      ctx.fillText('[1] Exploration — Explore the Wilds', w / 2, h / 2 - 70);
      ctx.fillText('[2] Personal Conflict — The Stolen Recipe', w / 2, h / 2 - 40);
      if (this.input.consumePress('1')) {
        this.quests[0]!.active = true;
        this.overlay = null;
      }
      if (this.input.consumePress('2')) {
        this.quests[1]!.active = true;
        this.overlay = null;
      }
    }
    if (this.overlay === 'recruit') {
      drawParchmentPanel(ctx, w / 2 - 280, h / 2 - 180, 560, 360);
      ctx.fillStyle = '#f4d58d';
      ctx.font = 'bold 22px Cinzel';
      ctx.textAlign = 'center';
      ctx.fillText('Recruit Companions (max 3)', w / 2, h / 2 - 140);
      this.companions.forEach((c, i) => {
        ctx.fillStyle = '#ddd';
        ctx.font = '14px "Source Serif 4"';
        ctx.fillText(`${i + 1}. ${c.name} — ${c.species}`, w / 2, h / 2 - 100 + i * 28);
        if (this.input.consumePress(String(i + 1))) {
          if (this.partyIds.includes(c.id)) {
            this.partyIds = this.partyIds.filter((id) => id !== c.id);
          } else if (this.partyIds.length < 3) {
            this.partyIds.push(c.id);
            c.recruited = true;
            c.level = this.player.level;
          }
          this.overlay = null;
        }
      });
    }
    if (this.overlay === 'species' && this.player.gold >= SPECIES_CHANGE_COST) {
      drawParchmentPanel(ctx, w / 2 - 200, h / 2 - 100, 400, 200);
      ctx.fillStyle = '#f4e4bc';
      ctx.font = '16px "Source Serif 4"';
      ctx.textAlign = 'center';
      ctx.fillText(`Species-Change Machine (${SPECIES_CHANGE_COST} gold)`, w / 2, h / 2 - 60);
      ctx.fillText('Press 1-5 to pick species', w / 2, h / 2 - 30);
      const ids: SpeciesId[] = ['rainbow_goblin', 'elemental_elf', 'material_gnome', 'hibi', 'goli'];
      ids.forEach((sid, i) => {
        if (this.input.consumePress(String(i + 1))) {
          this.player.gold -= SPECIES_CHANGE_COST;
          this.player.species = sid;
          this.overlay = null;
        }
      });
    }
    if (this.overlay === 'conflict') {
      drawConflictOverlay(ctx, this.hudBase());
    }
    if (this.overlay === 'merchant_gear') {
      drawParchmentPanel(ctx, w / 2 - 220, h / 2 - 120, 440, 200);
      ctx.fillStyle = '#f4e4bc';
      ctx.textAlign = 'center';
      ctx.font = '16px Cinzel';
      ctx.fillText('Merchant — Consumables (25 gold)', w / 2, h / 2 - 80);
      if (this.input.consumePress('e')) this.buyConsumable();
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
        description: '',
        objective: 'Reach landmark',
        completed: false,
        active: true,
      },
      {
        id: 'q_conflict',
        kind: 'personal_conflict',
        title: 'The Stolen Recipe',
        description: '',
        objective: '',
        completed: false,
        active: true,
      },
    ];
    this.scene = 'inn';
    this.innPlayerPos = { x: 9, y: 9 };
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
      if (e.id === 'player') e.pos = { x: 8.5, y: 9 };
      if (e.id === 'npc_ember') e.pos = { x: 7.8, y: 9.4 };
      if (e.id === 'npc_boulder') e.pos = { x: 8.2, y: 10.2 };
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
}
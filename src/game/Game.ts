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
import { INN_INTERACTABLES, innTileColor } from '../scenes/innScene.ts';
import { generateWildsMap, wildsGroundColor, type WildsMap } from '../scenes/wildsScene.ts';
import { drawIsoTile, screenToWorld, worldToScreen } from '../render/iso.ts';
import { drawGlowingPortal, drawPainterlyCharacter } from '../render/painter.ts';
import {
  drawCharacterPanel,
  drawCombatHud,
  drawInnHud,
  drawParchmentPanel,
  type HudContext,
} from '../render/hud.ts';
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

const ZOOM = 0.95;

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
  }

  resize(): void {
    const w = 1280;
    const h = 720;
    this.canvas.width = w;
    this.canvas.height = h;
    this.cam.x = w / 2;
    this.cam.y = h / 3;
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
    this.innPlayerPos.x = Math.max(1, Math.min(18, this.innPlayerPos.x));
    this.innPlayerPos.y = Math.max(1, Math.min(16, this.innPlayerPos.y));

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
    if (this.input.consumePress(' ')) this.paused = !this.paused;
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
    const aim = screenToWorld(this.input.mouseX, this.input.mouseY, this.cam, ZOOM);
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
    const dead = this.entities.filter((x) => x.isEnemy && x.hp <= 0).length;
    if (dead > 0) this.runLoot += dead;
    this.entities = this.entities.filter((e) => !e.isEnemy || e.hp > 0);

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
      party: this.companions.filter((c) => this.partyIds.includes(c.id)),
      activeIndex: this.activePartyIndex,
      entities: this.entities,
      quests: this.quests,
      runTimer: this.runTimer,
      runLoot: this.runLoot,
      paused: this.paused,
      showCharacter: this.showCharacter,
      mouseX: this.input.mouseX,
      mouseY: this.input.mouseY,
    };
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
    const fake = characterToEntity(
      createPlayer('Preview', this.createSpecies, this.createPalette, this.createAlloc),
      { x: 0, y: 0 },
    );
    drawPainterlyCharacter(ctx, fake, { x: 640, y: 420 }, 1.5, this.createPalette, []);
  }

  renderInn(): void {
    const ctx = this.ctx;
    this.chaosHue += 0.002;
    for (let gy = 0; gy < 18; gy++) {
      for (let gx = 0; gx < 20; gx++) {
        const { fill } = innTileColor(gx, gy);
        drawIsoTile(ctx, gx, gy, this.cam, ZOOM, fill, '#2a1810');
      }
    }
    drawGlowingPortal(ctx, INN_INTERACTABLES[0]!.pos, this.cam, ZOOM, this.time);
    for (const z of INN_INTERACTABLES) {
      const p = worldToScreen(z.pos, this.cam, ZOOM);
      if (z.zone === 'dance') {
        ctx.fillStyle = 'rgba(150,80,200,0.35)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, 40, 20, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const fakePlayer = characterToEntity(this.player, this.innPlayerPos);
    fakePlayer.name = this.player.name;
    drawPainterlyCharacter(ctx, fakePlayer, this.cam, ZOOM, this.player.palette, this.player.mutationIds);
    drawInnHud(ctx, { ...this.hudBase(), party: this.companions, hint: this.hint });
  }

  renderWilds(): void {
    const ctx = this.ctx;
    for (let gy = 0; gy < 24; gy++) {
      for (let gx = 0; gx < 28; gx++) {
        const fill = wildsGroundColor(gx, gy, this.time);
        drawIsoTile(ctx, gx, gy, this.cam, ZOOM, fill, '#1a2838');
      }
    }
    // Mushrooms
    for (let i = 0; i < 12; i++) {
      const mx = 5 + (i % 4) * 5;
      const my = 4 + Math.floor(i / 4) * 6;
      const p = worldToScreen({ x: mx, y: my }, this.cam, ZOOM);
      ctx.fillStyle = i % 2 ? '#7b5cff' : '#3dd6ff';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - 20, 18, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8d4f8';
      ctx.fillRect(p.x - 4, p.y - 12, 8, 16);
    }
    if (this.explorationDone) {
      drawGlowingPortal(ctx, { x: 8, y: 8 }, this.cam, ZOOM, this.time);
    }
    const sorted = [...this.entities].sort((a, b) => a.pos.x + a.pos.y - (b.pos.x + b.pos.y));
    for (const e of sorted) {
      const pal = e.id === 'player' ? this.player.palette : 1;
      const muts =
        e.id === 'player'
          ? this.player.mutationIds
          : this.companions.find((c) => c.id === e.id)?.mutationIds ?? [];
      drawPainterlyCharacter(ctx, e, this.cam, ZOOM, pal, muts);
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
      drawParchmentPanel(ctx, w / 2 - 320, h - 220, 640, 200);
      ctx.fillStyle = '#f4d58d';
      ctx.font = 'bold 18px Cinzel';
      ctx.textAlign = 'center';
      ctx.fillText('Personal Conflict: The Stolen Recipe', w / 2, h - 190);
      ctx.font = '14px "Source Serif 4"';
      ctx.fillStyle = '#eee';
      ctx.fillText('How do you want to settle this?', w / 2, h - 165);
      const opts = [
        '1. Fight',
        '2. Talk [Persuasion 12]',
        '3. Talk [Mutation: Fire-Touched]',
        '4. Bribe [50 Gold]',
        '5. Talk [Relationship: Friend]',
      ];
      opts.forEach((o, i) => ctx.fillText(o, w / 2, h - 140 + i * 22));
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
    this.player = createPlayer('Prism Jinx', 'rainbow_goblin', 0, {
      health: 4,
      mana: 3,
      magic: 5,
      charm: 4,
    });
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
  }

  screenshotWildsCombat(): void {
    this.bootstrapDemoSave();
    this.startWilds();
    this.runTimer = 8 * 60 + 42;
    this.runLoot = 12;
    this.paused = false;
    const boss = this.entities.find((e) => e.name === 'Wild Beholder');
    if (boss) boss.windup = { timer: 0.8, max: 1.4, radius: 2.5 };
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
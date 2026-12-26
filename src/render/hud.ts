import type { Character, Companion, Entity, Quest } from '../game/types.ts';
import { MUTATIONS } from '../game/mutations.ts';
import { damageFromItem } from '../game/items.ts';
import { maxHpFromStats, maxManaFromStats } from '../game/character.ts';
import type { GameAssets } from './assets.ts';
import { drawSmallPauseMark } from './painter.ts';

export interface HudContext {
  width: number;
  height: number;
  player: Character;
  party: (Companion | Character)[];
  activeIndex: number;
  entities: Entity[];
  quests: Quest[];
  runTimer: number;
  runLoot: number;
  paused: boolean;
  showCharacter: boolean;
  mouseX: number;
  mouseY: number;
  assets: GameAssets | null;
  queuedAttack?: boolean;
  queuedAim?: { x: number; y: number } | null;
}

const WOOD = '#2c1d14';
const WOOD_EDGE = '#3e281b';
const PARCHMENT = '#f3e6cb';
const PARCHMENT_DARK = '#e8d5b0';
const GOLD = '#c89b3c';
const GOLD_HI = '#e4c068';

export function drawWoodGoldFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r = 6,
): void {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, WOOD_EDGE);
  g.addColorStop(0.5, WOOD);
  g.addColorStop(1, '#1a1008');
  ctx.fillStyle = g;
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(228, 192, 104, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
}

export function drawParchmentInset(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, PARCHMENT);
  g.addColorStop(1, PARCHMENT_DARK);
  ctx.fillStyle = g;
  roundRectPath(ctx, x + 5, y + 5, w - 10, h - 10, 4);
  ctx.fill();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPortraitCircle(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cx: number,
  cy: number,
  r: number,
  fallback: string,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#1a1008';
  ctx.fill();
  ctx.clip();
  if (img) ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
  else {
    ctx.fillStyle = '#5a4030';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = PARCHMENT;
    ctx.font = `bold ${r}px Cinzel, Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fallback, cx, cy);
  }
  ctx.restore();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
}

function drawStatBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  t: number,
  fill: string,
  label: string,
): void {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRectPath(ctx, x, y, w, h, 2);
  ctx.fill();
  const pct = Math.max(0, Math.min(1, t));
  ctx.fillStyle = fill;
  roundRectPath(ctx, x, y, w * pct, h, 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(228, 192, 104, 0.5)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, x, y, w, h, 2);
  ctx.stroke();
  if (label) {
    ctx.fillStyle = PARCHMENT;
    ctx.font = '9px Georgia, Palatino, serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 2, y - 2);
  }
}

export function drawParchmentPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  drawWoodGoldFrame(ctx, x, y, w, h);
  drawParchmentInset(ctx, x, y, w, h);
}

export function drawInnHud(ctx: CanvasRenderingContext2D, h: HudContext & { hint: string }): void {
  drawWoodGoldFrame(ctx, 12, 12, 248, 78);
  drawParchmentInset(ctx, 12, 12, 248, 78);
  const a = h.assets;
  drawPortraitCircle(ctx, a?.portraitHero ?? null, 52, 50, 28, 'R');
  ctx.fillStyle = GOLD_HI;
  ctx.font = '600 13px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Gold: ${h.player.gold.toLocaleString()}`, 88, 42);
  ctx.fillStyle = PARCHMENT;
  ctx.font = '12px Georgia, Palatino, serif';
  ctx.fillText(`Social Class: ${h.player.socialClass}`, 88, 62);

  drawWoodGoldFrame(ctx, h.width - 168, 12, 152, 42);
  drawParchmentInset(ctx, h.width - 168, 12, 152, 42);
  ctx.fillStyle = PARCHMENT;
  ctx.font = '12px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Save [F5]', h.width - 120, 30);
  ctx.fillText('Menu [Esc]', h.width - 56, 30);

  if (h.hint) {
    drawWoodGoldFrame(ctx, h.width / 2 - 200, h.height - 46, 400, 34);
    drawParchmentInset(ctx, h.width / 2 - 200, h.height - 46, 400, 34);
    ctx.fillStyle = PARCHMENT;
    ctx.font = '13px Georgia, Palatino, serif';
    ctx.textAlign = 'center';
    ctx.fillText(h.hint, h.width / 2, h.height - 24);
  }
  ctx.fillStyle = 'rgba(243, 230, 203, 0.75)';
  ctx.font = '11px Georgia, Palatino, serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD Move | [E] Interact | [C] Character', h.width / 2, h.height - 6);
}

export function drawCombatHud(ctx: CanvasRenderingContext2D, h: HudContext): void {
  if (h.paused) drawCombatHudPaused(ctx, h);
  else drawCombatHudMinimal(ctx, h);

  const ribbonW = 180;
  const rx = h.width - ribbonW - 12;
  drawWoodGoldFrame(ctx, rx, 10, ribbonW, h.paused ? 72 : 56);
  drawParchmentInset(ctx, rx, 10, ribbonW, h.paused ? 72 : 56);
  const q = h.quests.find((qu) => qu.active);
  ctx.fillStyle = GOLD_HI;
  ctx.font = '11px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(q ? `Quest: ${q.title}` : 'Quest: —', rx + 12, 30);
  const mins = Math.floor(h.runTimer / 60);
  const secs = Math.floor(h.runTimer % 60)
    .toString()
    .padStart(2, '0');
  ctx.fillStyle = PARCHMENT;
  ctx.font = '11px Georgia, Palatino, serif';
  ctx.fillText(`${mins}:${secs}`, rx + 12, 46);
  ctx.fillText(`Loot: ${h.runLoot}`, rx + 12, 60);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(rx + ribbonW - 28, h.paused ? 38 : 32, 18, 0, Math.PI * 2);
  ctx.stroke();

  const barW = h.paused ? 420 : 300;
  const barH = h.paused ? 58 : 46;
  const bx = h.width / 2 - barW / 2;
  const by = h.height - (h.paused ? 78 : 56);
  drawWoodGoldFrame(ctx, bx, by, barW, barH);
  drawParchmentInset(ctx, bx, by, barW, barH);
  drawSkillBar(ctx, bx, by, barW, barH, h.paused);
  if (h.paused) drawSmallPauseMark(ctx, bx + barW - 22, by + barH / 2);

  if (!h.paused) {
    ctx.fillStyle = 'rgba(243,230,203,0.65)';
    ctx.font = '9px Georgia, Palatino, serif';
    ctx.textAlign = 'center';
    ctx.fillText('WASD | Mouse Aim | Space Pause', h.width / 2, h.height - 4);
  }
}

function drawCombatHudMinimal(ctx: CanvasRenderingContext2D, h: HudContext): void {
  const a = h.assets;
  const pad = 10;
  const active = h.party[h.activeIndex] ?? h.party[0];
  if (!active) return;

  drawWoodGoldFrame(ctx, pad, pad, 168, 52);
  drawParchmentInset(ctx, pad, pad, 168, 52);
  const img =
    active.id === 'player' || active.species === 'rainbow_goblin'
      ? (a?.portraitHero ?? null)
      : (a?.portraitCompanion ?? null);
  drawPortraitCircle(ctx, img, pad + 28, pad + 28, 22, '•');
  const ent = h.entities.find((e) => e.id === active.id);
  const hp = ent?.hp ?? maxHpFromStats(active);
  const mhp = ent?.maxHp ?? maxHpFromStats(active);
  const mana = ent?.mana ?? maxManaFromStats(active);
  const mmana = ent?.maxMana ?? maxManaFromStats(active);
  drawStatBar(ctx, pad + 58, pad + 14, 96, 6, hp / mhp, '#c0392b', 'HP');
  drawStatBar(ctx, pad + 58, pad + 26, 96, 5, mana / mmana, '#2a9d8f', 'Mn');
  ctx.fillStyle = GOLD_HI;
  ctx.font = '10px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(active.name.split(' ')[0] ?? 'Hero', pad + 58, pad + 44);
}

function drawCombatHudPaused(ctx: CanvasRenderingContext2D, h: HudContext): void {
  const a = h.assets;
  const pad = 10;
  drawWoodGoldFrame(ctx, pad, pad, 200, 218);
  drawParchmentInset(ctx, pad, pad, 200, 218);
  ctx.fillStyle = GOLD_HI;
  ctx.font = '11px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('Party — stance [1-3]', pad + 12, pad + 22);

  h.party.slice(0, 3).forEach((c, i) => {
    const py = pad + 38 + i * 58;
    const img =
      c.id === 'player' || c.species === 'rainbow_goblin'
        ? (a?.portraitHero ?? null)
        : (a?.portraitCompanion ?? null);
    drawPortraitCircle(ctx, img, pad + 28, py, 20, String(i + 1));
    const ent = h.entities.find((e) => e.id === c.id);
    const hp = ent?.hp ?? maxHpFromStats(c);
    const mhp = ent?.maxHp ?? maxHpFromStats(c);
    drawStatBar(ctx, pad + 52, py - 6, 130, 5, hp / mhp, '#c0392b', '');
    const stance = 'stance' in c ? c.stance : 'attack';
    ctx.fillStyle = PARCHMENT;
    ctx.font = '11px Georgia, Palatino, serif';
    ctx.fillText(`${c.name.split(' ')[0]} — ${stance}`, pad + 52, py + 14);
    ctx.fillStyle = i === h.activeIndex ? GOLD_HI : 'rgba(243,230,203,0.6)';
    ctx.font = '9px Cinzel, Georgia, serif';
    ctx.fillText(i === h.activeIndex ? 'CONTROLLING' : `Press ${i + 1}`, pad + 52, py + 26);
  });

  const ex = h.width - 200;
  drawWoodGoldFrame(ctx, ex, 88, 188, 140);
  drawParchmentInset(ctx, ex, 88, 188, 140);
  ctx.fillStyle = GOLD_HI;
  ctx.font = '11px Cinzel, Georgia, serif';
  ctx.fillText('Enemies & status', ex + 10, 108);
  h.entities
    .filter((e) => e.isEnemy && e.hp > 0)
    .slice(0, 4)
    .forEach((e, i) => {
      ctx.fillStyle = PARCHMENT;
      ctx.font = '11px Georgia, Palatino, serif';
      const tag = e.windup ? ' ⚠ WIND-UP' : '';
      ctx.fillText(`${e.name}: ${Math.ceil(e.hp)}/${e.maxHp}${tag}`, ex + 10, 128 + i * 22);
    });

  const qbx = h.width / 2 - 200;
  const qby = h.height - 148;
  drawWoodGoldFrame(ctx, qbx, qby, 400, 56);
  drawParchmentInset(ctx, qbx, qby, 400, 56);
  ctx.fillStyle = GOLD_HI;
  ctx.font = '12px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  const qLabel = h.queuedAttack
    ? 'Queued: attack/skill at aim — Space to resume'
    : 'Aim — LMB to queue next action — Space to resume';
  ctx.fillText(qLabel, h.width / 2, qby + 22);
  ctx.fillStyle = PARCHMENT;
  ctx.font = '10px Georgia, Palatino, serif';
  ctx.fillText('Shift Dash · Q Regen · E Burst · R Crystal Slam', h.width / 2, qby + 40);
}

function drawSkillBar(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  barW: number,
  barH: number,
  expanded: boolean,
): void {
  const skills = [
    { key: 'LMB', label: 'Swing' },
    { key: 'RMB', label: 'Aim' },
    { key: 'Q', label: 'Regen' },
    { key: 'E', label: 'Burst' },
    { key: 'R', label: 'Slam' },
  ];
  const slotW = expanded ? 52 : 42;
  const slotH = expanded ? 32 : 28;
  const startX = bx + (barW - skills.length * slotW) / 2;
  const sy = by + (barH - slotH) / 2 + (expanded ? 4 : 2);
  skills.forEach((sk, i) => {
    const sx = startX + i * slotW;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sx, sy, slotW - 4, slotH);
    ctx.fillStyle = PARCHMENT;
    ctx.font = '8px Cinzel, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(sk.key, sx + (slotW - 4) / 2, sy + (expanded ? 14 : 17));
    if (expanded) {
      ctx.font = '8px Georgia, Palatino, serif';
      ctx.fillText(sk.label, sx + (slotW - 4) / 2, sy + 28);
    }
  });
}

export function drawCharacterPanel(ctx: CanvasRenderingContext2D, h: HudContext): void {
  const w = Math.min(920, h.width - 40);
  const ht = Math.min(540, h.height - 40);
  const x = (h.width - w) / 2;
  const y = (h.height - ht) / 2;
  const a = h.assets;

  drawWoodGoldFrame(ctx, x, y, w, ht, 10);
  drawParchmentInset(ctx, x, y, w, ht);

  ctx.fillStyle = GOLD_HI;
  ctx.font = 'bold 26px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Character', h.width / 2, y + 34);

  const leftW = w * 0.48;
  const lx = x + 20;
  const ly = y + 52;
  drawPortraitCircle(ctx, a?.portraitHero ?? null, lx + 48, ly + 48, 44, 'H');
  if (a?.spriteHero) ctx.drawImage(a.spriteHero, lx + 110, ly, 80, 80);

  const p = h.player;
  ctx.textAlign = 'left';
  ctx.fillStyle = PARCHMENT;
  ctx.font = '16px Georgia, Palatino, serif';
  ctx.fillText(p.name || 'Rainbow Goblin', lx, ly + 108);
  ctx.fillStyle = GOLD;
  ctx.font = '12px Cinzel, Georgia, serif';
  ctx.fillText(`Social Class: ${p.socialClass}`, lx, ly + 126);

  const statLines: [string, number][] = [
    ['Health', maxHpFromStats(p)],
    ['Mana', maxManaFromStats(p)],
    ['Strength', p.stats.strength],
    ['Magic', p.stats.magic],
    ['Charm', p.stats.charm],
  ];
  statLines.forEach(([label, val], i) => {
    ctx.fillStyle = PARCHMENT;
    ctx.font = '13px Georgia, Palatino, serif';
    ctx.fillText(`${label}:`, lx, ly + 154 + i * 18);
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(val)), lx + leftW - 40, ly + 154 + i * 18);
    ctx.textAlign = 'left';
  });

  ctx.fillStyle = GOLD_HI;
  ctx.font = 'bold 14px Cinzel, Georgia, serif';
  ctx.fillText(`Mutations (${p.mutationIds.length})  No limit`, lx, ly + 260);
  ctx.strokeStyle = GOLD;
  ctx.strokeRect(lx, ly + 270, leftW - 30, 160);
  p.mutationIds.forEach((mid, i) => {
    const m = MUTATIONS[mid];
    if (!m) return;
    const iconCol =
      mid.includes('fire') ? '#e76f51' : mid.includes('crystal') ? '#7b5cff' : '#6bbf59';
    ctx.fillStyle = iconCol;
    ctx.beginPath();
    ctx.arc(lx + 12, ly + 284 + i * 22, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PARCHMENT;
    ctx.font = '12px Georgia, Palatino, serif';
    ctx.fillText(
      `${m.name}: Active ${m.activeName} / Passive ${m.passiveName}`,
      lx + 22,
      ly + 288 + i * 22,
    );
  });

  const rx = x + leftW + 8;
  const ry = y + 52;
  ctx.fillStyle = GOLD_HI;
  ctx.font = 'bold 17px Cinzel, Georgia, serif';
  ctx.fillText('Magic Item', rx, ry);
  ctx.fillStyle = PARCHMENT;
  ctx.font = '15px Georgia, Palatino, serif';
  ctx.fillText(p.magicItem.name, rx, ry + 24);
  ctx.strokeStyle = '#457b9d';
  ctx.strokeRect(rx, ry + 30, 52, 16);
  ctx.fillStyle = '#a8dadc';
  ctx.font = '10px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(p.magicItem.rarity.toUpperCase(), rx + 26, ry + 42);
  ctx.textAlign = 'left';

  const slotY = ry + 160;
  ctx.fillStyle = GOLD;
  ctx.font = '12px Cinzel, Georgia, serif';
  ctx.fillText('Part Slots', rx, slotY);
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(rx + i * 52, slotY + 8, 44, 44);
    if (p.magicItem.partSlots[i]) {
      ctx.fillStyle = '#b366ff';
      ctx.fillRect(rx + i * 52 + 8, slotY + 16, 28, 28);
    }
  }
  ctx.fillText('Gem Slots', rx + 180, slotY);
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = GOLD;
    ctx.strokeRect(rx + 180 + i * 40, slotY + 8, 34, 44);
    const gem = p.magicItem.gemSlots[i];
    if (gem) {
      ctx.fillStyle = gem.color;
      ctx.beginPath();
      ctx.moveTo(rx + 180 + i * 40 + 17, slotY + 14);
      ctx.lineTo(rx + 180 + i * 40 + 28, slotY + 30);
      ctx.lineTo(rx + 180 + i * 40 + 17, slotY + 46);
      ctx.lineTo(rx + 180 + i * 40 + 6, slotY + 30);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.fillStyle = PARCHMENT;
  ctx.font = '12px Georgia, Palatino, serif';
  ctx.fillText('Parts & Gems (Drag to swap)', rx, slotY + 68);
  ctx.fillText('Freely swappable anytime', rx, slotY + 84);
  ctx.fillText(`Damage: ${damageFromItem(p.magicItem).toFixed(0)}`, rx, slotY + 100);

  drawWoodGoldFrame(ctx, x + w - 130, y + ht - 38, 118, 28);
  ctx.fillStyle = PARCHMENT;
  ctx.font = '12px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Close [Esc]', x + w - 71, y + ht - 20);
}

/** DR-89: parchment dialogue only — no portraits; world stays visible behind. */
export function drawConflictOverlay(ctx: CanvasRenderingContext2D, h: HudContext): void {
  const w = h.width;
  const ht = h.height;
  const panelW = 700;
  const panelH = 200;
  const px = (w - panelW) / 2;
  const py = ht - panelH - 20;
  drawWoodGoldFrame(ctx, px, py, panelW, panelH, 8);
  drawParchmentInset(ctx, px, py, panelW, panelH);

  ctx.fillStyle = GOLD_HI;
  ctx.font = 'bold 20px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Personal Conflict: The Stolen Recipe', w / 2, py + 32);
  ctx.fillStyle = PARCHMENT;
  ctx.font = '14px Georgia, Palatino, serif';
  ctx.fillText('"You stole my recipe!" — "Prove it!"  How do you settle this?', w / 2, py + 54);

  const fightY = py + 70;
  const talkY = py + 112;
  const halfW = 310;
  const left = px + 28;
  const right = px + panelW / 2 + 10;

  ctx.fillStyle = 'rgba(120,30,30,0.4)';
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 2;
  roundRectPath(ctx, left, fightY, halfW, 36, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PARCHMENT;
  ctx.font = 'bold 15px Georgia, Palatino, serif';
  ctx.fillText('1. Fight', left + halfW / 2, fightY + 23);

  const talkOpts = [
    '2. Talk [Persuasion 12]',
    '3. Talk [Mutation: Fire-Touched]',
  ];
  talkOpts.forEach((text, i) => {
    ctx.fillStyle = 'rgba(44,29,20,0.28)';
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, left, talkY + i * 34, halfW, 28, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PARCHMENT;
    ctx.font = '13px Georgia, Palatino, serif';
    ctx.fillText(text, left + 12, talkY + 18 + i * 34);
  });

  const talkOpts2 = ['4. Bribe [50 Gold]', '5. Talk [Relationship: Friend]'];
  talkOpts2.forEach((text, i) => {
    ctx.fillStyle = 'rgba(44,29,20,0.28)';
    ctx.strokeStyle = GOLD;
    roundRectPath(ctx, right, fightY + i * 34, halfW - 20, 28, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PARCHMENT;
    ctx.font = '13px Georgia, Palatino, serif';
    ctx.fillText(text, right + 12, fightY + 18 + i * 34);
  });

  ctx.fillStyle = 'rgba(43,30,18,0.55)';
  ctx.font = '11px Georgia, Palatino, serif';
  ctx.fillText('Press 1–5 to choose', w / 2, py + panelH - 10);
}
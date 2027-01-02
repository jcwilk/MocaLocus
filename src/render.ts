import { allyLabelAlpha } from './allyLabels.ts';
import { ALLY_COLORS } from './allyColors.ts';
import { drawSmallEnemy, smallEnemyPose } from './smallEnemyVisual.ts';
import { drawSoldier } from './soldierVisual.ts';
import { drawLivingWand, drawWandProjectile, livingWandPose } from './livingWandVisual.ts';
import { chargerPose, drawCharger, drawChargerSlash } from './chargerVisual.ts';
import { archerPose, drawArcher, drawArcherArrow } from './archerVisual.ts';
import { followButtonVisible, holdButtonVisible, isHolding } from './companionOrders.ts';
import {
  isArenaObstaclePillar,
  BODY_HURTBOXES,
  BOSS_ENCOUNTER,
  MAGMA_SLAM_RADIUS,
  type Facing4,
  type Rect,
  type SimState,
} from './types.ts';
import {
  HUMANOID_DRAW,
  humanoidElbowLocal,
  humanoidJointLocals,
  humanoidLocalToWorld,
  weaponDrawnBehindHead,
  humanoidWeaponChainLocal,
  limbEndFromDeg,
} from './poseGeometry.ts';
import {
  bossInterruptWindowOpen,
  bodyHurtboxRect,
  damageNumberOffset,
  heroHurtboxForPose,
  heroWeaponRectForPose,
  isChopActiveFrame,
} from './combat.ts';
import {
  bossClawPose,
  calmStandingPose,
  heroChopPose,
  heroIdlePose,
  orientRestPose,
  heroWalkPose,
  mergeChopWithWalkLegs,
  type MinimalLimbPose,
} from './animation.ts';
import { artifactPoseActive, artifactPoseHides } from './artifactPose.ts';
import {
  bossQuickSweepClawPose,
  bossQuickSweepHitRect,
  isBossQuickSweepState,
} from './bossQuickSweep.ts';
import {
  bossClubComboClawOverlay,
  bossClubComboPose,
  isBossClubComboState,
} from './bossClubCombo.ts';
import {
  BOSS_CLUB_BAR_THICK,
  clubComboArmSegmentWorld,
  clubComboFacingVector,
  clubComboDrawLayer,
  clubComboWeaponSegmentWorld,
} from './bossClubComboGeometry.ts';
import {
  clubComboModelFrame,
} from './bossClubComboModel.ts';
import {
  applyVictimDrawToPose,
  heroHurtDrawMods,
  impActorLayerVisible,
  impCorpseDrawActive,
  victimDrawMods,
} from './victimHitVisual.ts';
import {
  PLAY_FIELD_FILL_COLOR,
  PLAY_FIELD_GREEN_RECT,
  PLAY_FIELD_WALK_BOUNDS,
} from './playField.ts';
import { activeLevel, floorRects, setActiveLevelForState, CORRIDOR_CELL } from './levels.ts';
import {
  PAUSED_ACTION_IDS,
  PAUSED_ACTION_LABELS,
  PAUSED_COMPANION_SELECT_IDS,
  PAUSED_COMPANION_SELECT_LABELS,
  PAUSED_STANCE_IDS,
  PAUSED_STANCE_LABELS,
  companionChipHighlight,
  partyStanceHighlight,
  resolveTacticalBannerRect,
  type HudLayout,
} from './ui.ts';
import type { CompanionStance } from './types.ts';
import {
  computeArenaViewport,
  worldToScreen,
  type ArenaCamera,
  type ArenaViewport,
} from './viewport.ts';
import {
  maxSplashSubtitleLineWidth,
  splashControlHintLines,
  readTouchUiSignals,
  estimateSplashLineWidthPx,
  type TouchControlsLayout,
} from './touchControls.ts';

export type RenderMetrics = ArenaViewport;

export function computeRenderMetrics(layout: HudLayout, camera: ArenaCamera): RenderMetrics {
  return computeArenaViewport(layout, camera);
}

export { worldToScreen };

function s(m: RenderMetrics, v: number): number {
  return v * m.scale;
}

function drawOvalShadow(
  ctx: CanvasRenderingContext2D,
  m: RenderMetrics,
  wx: number,
  wy: number,
  rx: number,
  offsetY = 6,
): void {
  const p = worldToScreen(wx, wy + offsetY, m);
  ctx.save();
  ctx.fillStyle = 'rgba(20, 30, 12, 0.35)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, s(m, rx), s(m, rx * 0.42), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMeadow(
  ctx: CanvasRenderingContext2D,
  layout: HudLayout,
  m: RenderMetrics,
): void {
  const arena = layout.arena;
  ctx.fillStyle = '#000000';
  ctx.fillRect(arena.x, arena.y, arena.w, arena.h);

  const tl = worldToScreen(PLAY_FIELD_GREEN_RECT.minX, PLAY_FIELD_GREEN_RECT.minY, m);
  const br = worldToScreen(PLAY_FIELD_GREEN_RECT.maxX, PLAY_FIELD_GREEN_RECT.maxY, m);
  const gx = Math.min(tl.x, br.x);
  const gy = Math.min(tl.y, br.y);
  const gw = Math.abs(br.x - tl.x);
  const gh = Math.abs(br.y - tl.y);
  ctx.fillStyle = PLAY_FIELD_FILL_COLOR;
  ctx.fillRect(gx, gy, gw, gh);
}

function drawEntityDamage(
  ctx: CanvasRenderingContext2D,
  m: RenderMetrics,
  wx: number,
  wy: number,
  dn: SimState['hero']['damageNumber'],
): void {
  if (!dn) return;
  const offY = damageNumberOffset(dn.frame);
  const p = worldToScreen(wx, wy + offY - 40, m);
  const alpha =
    dn.phase === 'rest' ? Math.max(0, 1 - (dn.frame - 62) / 36) : 1;
  ctx.save();
  ctx.font = `bold ${Math.round(15 + (dn.isCrit ? 5 : 0))}px "Source Serif 4", serif`;
  ctx.textAlign = 'center';
  const baseColor = dn.armorBreakTint
    ? `rgba(255, 225, 40, ${alpha})`
    : dn.isCrit
      ? `rgba(255, 210, 80, ${alpha})`
      : `rgba(255, 248, 230, ${alpha})`;
  ctx.fillStyle = baseColor;
  ctx.strokeStyle = `rgba(40, 20, 10, ${alpha * 0.85})`;
  ctx.lineWidth = 3;
  ctx.strokeText(dn.text, p.x, p.y);
  ctx.fillText(dn.text, p.x, p.y);
  ctx.restore();
}

function drawAllFloatingText(ctx: CanvasRenderingContext2D, m: RenderMetrics, state: SimState): void {
  const list: { x: number; y: number; dn: NonNullable<SimState['hero']['damageNumber']> }[] = [];
  if (state.hero.damageNumber) list.push({ x: state.hero.x, y: state.hero.y, dn: state.hero.damageNumber });
  if (state.boss.damageNumber) list.push({ x: state.boss.x, y: state.boss.y, dn: state.boss.damageNumber });
  for (const imp of state.imps) {
    if (imp.damageNumber) list.push({ x: imp.x, y: imp.y, dn: imp.damageNumber });
  }
  for (const c of state.companions) {
    if (c.damageNumber) list.push({ x: c.x, y: c.y, dn: c.damageNumber });
  }
  list.sort((a, b) => a.y - b.y);
  for (const item of list) drawEntityDamage(ctx, m, item.x, item.y, item.dn);
}

function facingEyeOffset(facing: Facing4, m: RenderMetrics): { ex: number; ey: number } {
  const step = s(m, 3);
  switch (facing) {
    case 'left':
      return { ex: -step, ey: 0 };
    case 'right':
      return { ex: step, ey: 0 };
    case 'up':
      return { ex: 0, ey: -step };
    case 'down':
      return { ex: 0, ey: step };
  }
}

function limbEnd(cx: number, cy: number, deg: number, len: number): { x: number; y: number } {
  return limbEndFromDeg(cx, cy, deg, len);
}

function hurtTintStyle(frames: number): string | null {
  if (frames <= 0) return null;
  return frames % 2 === 1 ? 'rgba(255, 248, 248, 0.72)' : 'rgba(255, 72, 72, 0.55)';
}

function clipObstacleToPlaySurface(ob: Rect): Rect | null {
  const b = activeLevel().id === 'arena' ? PLAY_FIELD_WALK_BOUNDS : activeLevel().walkBounds;
  const x = Math.max(ob.x, b.minX);
  const y = Math.max(ob.y, b.minY);
  const x2 = Math.min(ob.x + ob.w, b.maxX);
  const y2 = Math.min(ob.y + ob.h, b.maxY);
  if (x2 <= x || y2 <= y) return null;
  if (x === ob.x && y === ob.y && x2 === ob.x + ob.w && y2 === ob.y + ob.h) {
    return ob;
  }
  return { x, y, w: x2 - x, h: y2 - y };
}

const OBSTACLE_WALL_BASE = '#6e6e78';
const OBSTACLE_WALL_TOP = '#8c8c98';

function obstacleRectsOverlapX(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x;
}

/** Another segment in the group sits on or across this rect's top edge (L joint, etc.). */
function obstacleTopEdgeCovered(r: Rect, group: Rect[]): boolean {
  const top = r.y;
  for (const o of group) {
    if (o === r) continue;
    if (!obstacleRectsOverlapX(o, r)) continue;
    if (o.y <= top && o.y + o.h >= top) return true;
  }
  return false;
}

function drawObstacleWallGroup(ctx: CanvasRenderingContext2D, m: RenderMetrics, rects: Rect[]): void {
  for (const r of rects) {
    const clipped = clipObstacleToPlaySurface(r);
    if (!clipped) continue;
    const tl = worldToScreen(clipped.x, clipped.y, m);
    const sw = s(m, clipped.w);
    const sh = s(m, clipped.h);
    ctx.fillStyle = OBSTACLE_WALL_BASE;
    ctx.fillRect(tl.x, tl.y, sw, sh);
  }
  for (const r of rects) {
    if (obstacleTopEdgeCovered(r, rects)) continue;
    const clipped = clipObstacleToPlaySurface(r);
    if (!clipped) continue;
    const tl = worldToScreen(clipped.x, clipped.y, m);
    const sw = s(m, clipped.w);
    const sh = s(m, clipped.h);
    const band = Math.min(sh * 0.22, s(m, 6));
    ctx.fillStyle = OBSTACLE_WALL_TOP;
    ctx.fillRect(tl.x, tl.y, sw, band);
  }
}

export const BREAKABLE_FILL = {
  crate: '#d9a95b',
  barrier: '#e8dcc0',
  divider: '#e8dcc0',
} as const;
export const BREAKABLE_RUBBLE_FILL = '#a58b66';

function drawCorridorBreakable(ctx: CanvasRenderingContext2D, m: RenderMetrics, r: Rect): void {
  if (!r.breakable) return;
  const clipped = clipObstacleToPlaySurface(r);
  if (!clipped) return;
  const tl = worldToScreen(clipped.x, clipped.y, m);
  const w = s(m, clipped.w);
  const h = s(m, clipped.h);
  ctx.save();
  ctx.fillStyle = BREAKABLE_FILL[r.breakable];
  ctx.fillRect(tl.x, tl.y, w, h);
  ctx.beginPath();
  ctx.rect(tl.x, tl.y, w, h);
  ctx.clip();
  ctx.strokeStyle = '#6f5538';
  ctx.lineWidth = Math.max(1, s(m, 2));
  ctx.strokeRect(tl.x + 1, tl.y + 1, Math.max(0, w - 2), Math.max(0, h - 2));
  ctx.beginPath();
  if (r.breakable === 'crate') {
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tl.x + w, tl.y + h);
    ctx.moveTo(tl.x + w, tl.y);
    ctx.lineTo(tl.x, tl.y + h);
  } else {
    const horizontal = w >= h;
    for (const f of [0.28, 0.72]) {
      const pts = horizontal
        ? [[f, 0], [f - 0.06, 0.3], [f + 0.04, 0.55], [f - 0.03, 1]]
        : [[0, f], [0.3, f - 0.06], [0.55, f + 0.04], [1, f - 0.03]];
      pts.forEach((p, i) => {
        const x = tl.x + p[0]! * w;
        const y = tl.y + p[1]! * h;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
    }
  }
  ctx.stroke();
  ctx.restore();
}

const RUBBLE_FILL = '#686870';

function rubbleChunkLayout(r: Rect): Rect[] {
  const short = Math.min(r.w, r.h);
  const chunkH = short * 0.32;
  if (r.h >= r.w) {
    const span = r.h * 0.48;
    const y0 = r.y + r.h - span;
    return [
      { x: r.x + r.w * 0.12, y: y0, w: r.w * 0.76, h: chunkH },
      { x: r.x + r.w * 0.08, y: y0 + span * 0.38, w: r.w * 0.84, h: chunkH * 0.9 },
      { x: r.x + r.w * 0.18, y: y0 + span * 0.72, w: r.w * 0.64, h: chunkH },
    ];
  }
  const yBase = r.y + r.h - chunkH * 1.05;
  return [
    { x: r.x + r.w * 0.06, y: yBase, w: r.w * 0.3, h: chunkH },
    { x: r.x + r.w * 0.36, y: yBase + chunkH * 0.12, w: r.w * 0.28, h: chunkH * 0.88 },
    { x: r.x + r.w * 0.64, y: yBase, w: r.w * 0.3, h: chunkH },
  ];
}

function drawRubblePile(ctx: CanvasRenderingContext2D, m: RenderMetrics, r: Rect): void {
  for (const chunk of rubbleChunkLayout(r)) {
    const clipped = clipObstacleToPlaySurface(chunk);
    if (!clipped) continue;
    const tl = worldToScreen(clipped.x, clipped.y, m);
    ctx.fillStyle = activeLevel().id === 'corridors' && r.breakable ? BREAKABLE_RUBBLE_FILL : RUBBLE_FILL;
    ctx.fillRect(tl.x, tl.y, s(m, clipped.w), s(m, clipped.h));
  }
}

function drawObstaclePillar(ctx: CanvasRenderingContext2D, m: RenderMetrics, r: Rect): void {
  const clipped = clipObstacleToPlaySurface(r);
  if (!clipped) return;
  const rad = clipped.w / 2;
  const cx = clipped.x + rad;
  const cy = clipped.y + rad;
  const p = worldToScreen(cx, cy, m);
  const sr = s(m, rad);
  ctx.fillStyle = OBSTACLE_WALL_BASE;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, sr, sr * 0.95, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = OBSTACLE_WALL_TOP;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - sr * 0.22, sr * 0.88, sr * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawLimbBar(
  ctx: CanvasRenderingContext2D,
  m: RenderMetrics,
  ox: number,
  oy: number,
  deg: number,
  len: number,
  color: string,
): void {
  const end = limbEnd(ox, oy, deg, s(m, len));
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.5, s(m, 3.5));
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ox, oy);
  ctx.lineTo(end.x, end.y);
  ctx.stroke();
}

function drawHumanoidPose(
  ctx: CanvasRenderingContext2D,
  m: RenderMetrics,
  facing: Facing4,
  bodyColor: string,
  accent: string,
  pose: MinimalLimbPose,
  opts: {
    weapon?: boolean;
    squash?: number;
    tremble?: number;
    hurtTintFrames?: number;
    offArmAttachY?: number;
    offArmDeg?: number;
    scaleX?: number;
    scaleY?: number;
    bodyRotDeg?: number;
    feetAnchorLift?: number;
    weaponBright?: boolean;
    alpha?: number;
  },
): void {
  const shake = opts.tremble ? s(m, opts.tremble) : 0;
  if (opts.alpha != null && opts.alpha < 1) ctx.globalAlpha *= opts.alpha;
  const footPivot = s(m, opts.feetAnchorLift ?? HUMANOID_DRAW.feetToTorso);
  const rot = opts.bodyRotDeg ?? 0;
  const sx = opts.scaleX ?? 1;
  const sy = opts.scaleY ?? 1;
  if (rot || sx !== 1 || sy !== 1) {
    ctx.translate(0, footPivot);
    if (rot) ctx.rotate((rot * Math.PI) / 180);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    ctx.translate(0, -footPivot);
  }
  ctx.translate(s(m, pose.torsoOx + pose.torsoLeanX + shake), s(m, pose.torsoOy));
  const bw = s(m, 12);
  const bh = s(m, 16 - (opts.squash ?? 0));
  const headR = s(m, 6);
  const tint = hurtTintStyle(opts.hurtTintFrames ?? 0);

  const behindHead = weaponDrawnBehindHead(pose, facing);
  const joints = humanoidJointLocals(pose, facing, opts.offArmAttachY ?? 9);
  const drawWeaponArm = () => {
    const elbow = humanoidElbowLocal(joints.weaponShoulder, joints.hand, facing);
    const armColor = tint ?? accent;
    ctx.strokeStyle = armColor;
    ctx.lineWidth = Math.max(2.5, s(m, 3.5));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s(m, joints.weaponShoulder.x), s(m, joints.weaponShoulder.y));
    ctx.lineTo(s(m, elbow.x), s(m, elbow.y));
    ctx.lineTo(s(m, joints.hand.x), s(m, joints.hand.y));
    ctx.stroke();
    ctx.fillStyle = armColor;
    ctx.beginPath();
    ctx.arc(s(m, joints.hand.x), s(m, joints.hand.y), Math.max(1.6, s(m, 1.8)), 0, Math.PI * 2);
    ctx.fill();
    if (opts.weapon) {
      const chain = humanoidWeaponChainLocal(pose, facing);
      const hand = { x: s(m, chain.hand.x), y: s(m, chain.hand.y) };
      const tip = { x: s(m, chain.tip.x), y: s(m, chain.tip.y) };
      ctx.strokeStyle = opts.weaponBright ? '#fff6b0' : '#d8c880';
      ctx.lineWidth = Math.max(2.5, s(m, opts.weaponBright ? 3.6 : 3));
      ctx.beginPath();
      ctx.moveTo(hand.x, hand.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
      ctx.fillStyle = '#b0b0b8';
      ctx.fillRect(tip.x - s(m, 1.5), tip.y - s(m, 1.5), s(m, 3), s(m, 3));
    }
  };

  ctx.fillStyle = tint ?? bodyColor;
  ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
  if (behindHead) drawWeaponArm();
  ctx.save();
  ctx.translate(0, -bh / 2 - headR + 2);
  ctx.rotate((pose.headTiltDeg * Math.PI) / 180);
  ctx.fillStyle = tint ?? '#e8c8a0';
  ctx.beginPath();
  ctx.arc(0, 0, headR, 0, Math.PI * 2);
  ctx.fill();
  const eye = facingEyeOffset(facing, m);
  ctx.fillStyle = '#1a1820';
  ctx.beginPath();
  ctx.arc(eye.ex - s(m, 2), eye.ey, s(m, 1.4), 0, Math.PI * 2);
  ctx.arc(eye.ex + s(m, 2), eye.ey, s(m, 1.4), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const hipY = s(m, joints.hipL.y);
  const legLenW =
    HUMANOID_DRAW.feetToTorso - HUMANOID_DRAW.bodyH / 2 + HUMANOID_DRAW.hipInset;
  drawLimbBar(ctx, m, s(m, joints.hipL.x), hipY, pose.legDegL, legLenW, tint ?? accent);
  drawLimbBar(ctx, m, s(m, joints.hipR.x), hipY, pose.legDegR, legLenW, tint ?? accent);
  const offArmDeg = opts.offArmDeg ?? pose.offArmDeg;
  drawLimbBar(
    ctx,
    m,
    s(m, joints.offShoulder.x),
    s(m, joints.offShoulder.y),
    offArmDeg,
    HUMANOID_DRAW.offArmLen,
    tint ?? accent,
  );
  if (!behindHead) drawWeaponArm();
}

function drawEntityShadows(ctx: CanvasRenderingContext2D, m: RenderMetrics, state: SimState): void {
  drawOvalShadow(ctx, m, state.hero.x, state.hero.y, 16, 0);
  for (const c of state.companions) {
    if (!c.alive || c.ko) continue;
    drawOvalShadow(ctx, m, c.x, c.y, 10, 0);
  }
  for (const imp of state.imps) {
    if (!impActorLayerVisible(imp)) continue;
    drawOvalShadow(ctx, m, imp.x, imp.y, 11, 2);
  }
  if (state.boss.alive || impCorpseDrawActive(state.boss)) {
    drawOvalShadow(ctx, m, state.boss.x, state.boss.y, 28);
  }
}

function drawHero(
  ctx: CanvasRenderingContext2D,
  m: RenderMetrics,
  state: SimState,
  _t: number,
): void {
  if (artifactPoseHides('hero')) return;
  const h = state.hero;
  const p = worldToScreen(h.x, h.y - 14, m);
  let pose = h.swingActive
    ? heroChopPose(h.facing, h.swingFrame, { fullFollowThrough: h.swingChopFull })
    : h.state === 'move'
      ? heroWalkPose(h.facing, h.walkCycleFrame)
      : orientRestPose(heroIdlePose(), h.facing);
  if (h.swingActive && (h.vx !== 0 || h.vy !== 0)) {
    pose = mergeChopWithWalkLegs(pose, heroWalkPose(h.facing, h.walkCycleFrame));
  }
  const hurtMods =
    h.heroHurtFrame > 0 || h.hurtTintFrames > 0
      ? heroHurtDrawMods(h)
      : victimDrawMods(h);
  pose = applyVictimDrawToPose(pose, hurtMods);
  ctx.save();
  ctx.translate(p.x, p.y);
  if (h.swingActive && h.swingFrame >= 5 && h.swingFrame < 11) {
    const fade = 1 - (h.swingFrame - 5) / 6;
    const windPose = heroChopPose(h.facing, 4, { fullFollowThrough: h.swingChopFull });
    const windChain = humanoidWeaponChainLocal(windPose, h.facing);
    const curChain = humanoidWeaponChainLocal(pose, h.facing);
    const trailRot = hurtMods.bodyRotDeg ?? 0;
    const toDraw = (src: MinimalLimbPose, pt: { x: number; y: number }) => {
      const w = humanoidLocalToWorld(0, 0, 14, src, pt, (src.bodyRotDeg ?? 0) + trailRot);
      return { x: w.x, y: w.y + 14 };
    };
    const windHand = toDraw(windPose, windChain.hand);
    const windTip = toDraw(windPose, windChain.tip);
    const curTip = toDraw(pose, curChain.tip);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 230, 140, ${0.5 * fade})`;
    ctx.lineWidth = Math.max(1.5, s(m, 1.8));
    ctx.beginPath();
    ctx.moveTo(s(m, windHand.x), s(m, windHand.y));
    ctx.lineTo(s(m, windTip.x), s(m, windTip.y));
    ctx.lineTo(s(m, curTip.x), s(m, curTip.y));
    ctx.stroke();
    ctx.restore();
  }
  drawHumanoidPose(ctx, m, h.facing, '#3d6bb5', '#2d5088', pose, {
    weapon: true,
    hurtTintFrames: h.iFrames > 0 ? h.hurtTintFrames || 1 : h.hurtTintFrames,
    scaleX: hurtMods.scaleX,
    scaleY: hurtMods.scaleY,
    bodyRotDeg: (pose.bodyRotDeg ?? 0) + (hurtMods.bodyRotDeg ?? 0),
    feetAnchorLift: 14,
    weaponBright: h.weaponReadyFlash > 0,
    alpha: hurtMods.alpha,
  });
  if (h.shieldActive > 0) {
    ctx.strokeStyle = 'rgba(120, 200, 255, 0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, s(m, 22), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawImp(ctx: CanvasRenderingContext2D, m: RenderMetrics, imp: SimState['imps'][0], t: number): void {
  if (artifactPoseHides('imp')) return;
  if (!impActorLayerVisible(imp)) return;
  void t;
  const feet = worldToScreen(imp.x, imp.y, m);
  ctx.save();
  if (imp.armorBreakFlash > 0) {
    ctx.strokeStyle = 'rgba(255, 240, 120, ' + imp.armorBreakFlash * 2.2 + ')';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(feet.x, feet.y - s(m, 12), s(m, 18), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.translate(feet.x, feet.y);
  if (imp.groupRole === 'archer') {
    drawArcher(ctx, m.scale, imp, archerPose(imp), hurtTintStyle(imp.hurtTintFrames), victimDrawMods(imp));
  } else if (imp.groupRole === 'charger') {
    drawCharger(ctx, m.scale, imp, chargerPose(imp), hurtTintStyle(imp.hurtTintFrames), victimDrawMods(imp));
  } else if (imp.groupRole === 'wand') {
    drawLivingWand(ctx, m.scale, imp, livingWandPose(imp), hurtTintStyle(imp.hurtTintFrames), victimDrawMods(imp));
  } else if (imp.groupRole === 'leader' || imp.groupRole === 'follower') {
    // DR-292: pack leaders and followers are humanoid soldiers.
    drawSoldier(ctx, m.scale, imp, smallEnemyPose(imp), hurtTintStyle(imp.hurtTintFrames), victimDrawMods(imp));
  } else {
    drawSmallEnemy(ctx, m.scale, imp, smallEnemyPose(imp), hurtTintStyle(imp.hurtTintFrames), victimDrawMods(imp));
  }
  ctx.restore();
}

function drawBoss(ctx: CanvasRenderingContext2D, m: RenderMetrics, state: SimState, t: number): void {
  const b = state.boss;
  const bossCorpse = !b.alive && impCorpseDrawActive(b);
  if (!b.alive && !bossCorpse) return;
  if (bossCorpse) {
    const feetP = worldToScreen(b.x, b.y, m);
    const mods = victimDrawMods(b, { bossHalf: true });
    ctx.save();
    ctx.globalAlpha = mods.alpha;
    ctx.translate(feetP.x, feetP.y);
    ctx.rotate((mods.bodyRotDeg * Math.PI) / 180);
    ctx.fillStyle = '#5a5a62';
    ctx.fillRect(-s(m, 22), -s(m, 34), s(m, 44), s(m, 24));
    ctx.restore();
    return;
  }
  const feetBase = worldToScreen(b.x, b.y, m);
  const torsoBase = worldToScreen(b.x, b.y - 22, m);
  const inQuickSweep = isBossQuickSweepState(b.state);
  const inClubCombo = isBossClubComboState(b.state);
  const pulse = b.state === 'windup' ? 0.06 * Math.sin(t * 14) : 0;
  const hitMods = victimDrawMods(b, {
    bossHalf: b.hitReaction === 'flinch' && !b.victimHitStrong,
  });
  const bossTint = hurtTintStyle(b.hurtTintFrames);

  const drawClubTrail = () => {
    if (b.state !== 'clubStrike1' && b.state !== 'clubStrike2') return;
    const tipAt = (tt: number) => {
      const seg = clubComboWeaponSegmentWorld(b.x, b.y, b.clubComboFacing, b.state, tt);
      return worldToScreen(seg.x2, seg.y2, m);
    };
    ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgb(255, 214, 180)';
    let from = tipAt(b.clubComboPhaseT);
    for (let i = 1; i <= 8; i++) {
      const tt = b.clubComboPhaseT - i * 0.05;
      if (tt < 0) break;
      const to = tipAt(tt);
      ctx.globalAlpha = 0.6 * (1 - i / 9);
      ctx.lineWidth = Math.max(1, s(m, 9 * (1 - i / 10)));
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      from = to;
    }
    ctx.globalAlpha = 1;
  };

  const drawClubWorld = () => {
    const facing = b.clubComboFacing;
    const arm = clubComboArmSegmentWorld(b.x, b.y, facing, b.state, b.clubComboPhaseT);
    const seg = clubComboWeaponSegmentWorld(
      b.x,
      b.y,
      facing,
      b.state,
      b.clubComboPhaseT,
    );
    const sh = worldToScreen(arm.x1, arm.y1, m);
    const h = worldToScreen(arm.x2, arm.y2, m);
    const tip = worldToScreen(seg.x2, seg.y2, m);
    drawClubTrail();
    ctx.strokeStyle = bossTint ?? '#3a3a42';
    ctx.lineWidth = Math.max(3, s(m, 5));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sh.x, sh.y);
    ctx.lineTo(h.x, h.y);
    ctx.stroke();
    ctx.strokeStyle = '#6a2828';
    ctx.lineWidth = Math.max(4, s(m, BOSS_CLUB_BAR_THICK * 0.85));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(h.x, h.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    ctx.lineWidth = Math.max(2, s(m, 4));
    ctx.strokeStyle = '#a84838';
    ctx.stroke();
  };

  if (inClubCombo) {
    const facing = b.clubComboFacing;
    const modelFrame = clubComboModelFrame(b.state, b.clubComboPhaseT, facing);
    const clubShape = bossClubComboPose(b.state, b.clubComboPhaseT, facing);
    const claw = bossClubComboClawOverlay(
      b.state,
      b.clubComboPhaseT,
      facing,
    )!;
    const fv = clubComboFacingVector(facing);
    const leanDeg =
      modelFrame.body.leanDeg * (facing === 'left' ? -1 : 1) + (hitMods.bodyRotDeg ?? 0);
    const stepX = fv.x * modelFrame.body.shiftF * 0.55;
    const stepY = fv.y * modelFrame.body.shiftF * 0.55;
    const layer = clubComboDrawLayer(b.x, b.y, facing, b.state, b.clubComboPhaseT);
    if (layer === 'behind') drawClubWorld();
    ctx.save();
    ctx.translate(feetBase.x, feetBase.y);
    ctx.translate(s(m, stepX), s(m, stepY));
    ctx.rotate((leanDeg * Math.PI) / 180);
    ctx.translate(s(m, hitMods.torsoOx), s(m, hitMods.torsoOy));
    const sx = clubShape.scaleX * hitMods.scaleX;
    const sy = clubShape.scaleY * hitMods.scaleY;
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    const bw = s(m, 44 + pulse * 12);
    const bh = s(m, 50 + pulse * 10);
    const torsoLift = s(m, 22);
    ctx.translate(0, -torsoLift);
    ctx.fillStyle = bossTint ?? '#5a5a62';
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -bh * 0.35, bw, bh * 0.75, s(m, 6));
    ctx.fill();
    const headCx = 0;
    const headCy = -bh * 0.55;
    ctx.save();
    ctx.translate(headCx, headCy);
    ctx.rotate((clubShape.headTiltDeg * Math.PI) / 180);
    ctx.translate(-headCx, -headCy);
    ctx.fillStyle = bossTint ?? '#7a3530';
    ctx.beginPath();
    ctx.arc(headCx, headCy, s(m, 16), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = bossTint ?? '#e8c0a0';
    ctx.fillRect(-s(m, 5), headCy - s(m, 7), s(m, 10), s(m, 4));
    const eye = facingEyeOffset(facing, m);
    ctx.fillStyle = '#ff4040';
    ctx.beginPath();
    ctx.arc(eye.ex - s(m, 3), headCy + eye.ey, s(m, 3), 0, Math.PI * 2);
    ctx.arc(eye.ex + s(m, 3), headCy + eye.ey, s(m, 3), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = bossTint ?? '#4a4a52';
    ctx.fillRect(-bw / 2 - s(m, 8), -s(m, 4), s(m, 10), s(m, 22));
    const shoulderY = -bh * 0.35 + s(m, 4);
    const strikeOnLeft = facing === 'left' || facing === 'up';
    const offSx = strikeOnLeft ? bw / 2 - s(m, 2) : -bw / 2 - s(m, 4);
    drawLimbBar(
      ctx,
      m,
      offSx,
      shoulderY,
      claw.offArmDeg,
      14,
      bossTint ?? '#3a3a42',
    );
    ctx.restore();
    if (layer === 'front') drawClubWorld();
  } else {
  ctx.save();
  const claw = inQuickSweep
    ? bossQuickSweepClawPose(b.quickSweepDir, b.state, b.quickSweepPhaseT)
    : b.state === 'windup'
      ? bossClawPose(b.ringProgress)
      : bossClawPose(0);
  ctx.translate(torsoBase.x + s(m, claw.torsoLeanX), torsoBase.y + s(m, claw.torsoOy));
  const footPivotY = feetBase.y - (torsoBase.y + s(m, claw.torsoOy));
  ctx.translate(s(m, hitMods.torsoOx), s(m, hitMods.torsoOy));
  ctx.translate(0, footPivotY);
  ctx.rotate((hitMods.bodyRotDeg * Math.PI) / 180);
  const sx = hitMods.scaleX;
  const sy = hitMods.scaleY;
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
  ctx.translate(0, -footPivotY);
  const bw = s(m, 44 + pulse * 12);
  const bh = s(m, 50 + pulse * 10);
  ctx.fillStyle = bossTint ?? '#5a5a62';
  ctx.beginPath();
  ctx.roundRect(-bw / 2, -bh * 0.35, bw, bh * 0.75, s(m, 6));
  ctx.fill();
  ctx.fillStyle = bossTint ?? '#7a3530';
  ctx.beginPath();
  ctx.arc(0, -bh * 0.55, s(m, 16), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = bossTint ?? '#e8c0a0';
  ctx.fillRect(-s(m, 5), -bh * 0.62, s(m, 10), s(m, 4));
  const eye = facingEyeOffset(b.facing, m);
  ctx.fillStyle = '#ff4040';
  ctx.beginPath();
  ctx.arc(eye.ex - s(m, 3), -bh * 0.58 + eye.ey, s(m, 3), 0, Math.PI * 2);
  ctx.arc(eye.ex + s(m, 3), -bh * 0.58 + eye.ey, s(m, 3), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = bossTint ?? '#4a4a52';
  ctx.fillRect(-bw / 2 - s(m, 8), -s(m, 4), s(m, 10), s(m, 22));
  const shoulderY = -bh * 0.35 + s(m, 4);
  drawLimbBar(ctx, m, -bw / 2 - s(m, 4), shoulderY, claw.armDeg, 16, bossTint ?? '#3a3a42');
  drawLimbBar(ctx, m, bw / 2 - s(m, 2), shoulderY, claw.offArmDeg, 14, bossTint ?? '#3a3a42');
  const clawHand = limbEnd(-bw / 2 - s(m, 4), shoulderY, claw.armDeg, s(m, 16));
  const clawTip = limbEnd(clawHand.x, clawHand.y, claw.weaponDeg, s(m, claw.weaponOx < -20 ? 18 : 12));
  ctx.strokeStyle = '#8a3030';
  ctx.lineWidth = Math.max(3, s(m, 4));
  ctx.beginPath();
  ctx.moveTo(clawHand.x, clawHand.y);
  ctx.lineTo(clawTip.x, clawTip.y);
  ctx.stroke();
  ctx.restore();
  }
  if (b.armorBreakFlash > 0) {
    ctx.strokeStyle = `rgba(255, 235, 100, ${b.armorBreakFlash * 2})`;
    ctx.lineWidth = 5;
    ctx.strokeRect(torsoBase.x - s(m, 38), torsoBase.y - s(m, 34), s(m, 76), s(m, 62));
  }
  if (inQuickSweep) {
    const hub = worldToScreen(b.x, b.y + 14, m);
    const rect = bossQuickSweepHitRect(b.x, b.y, b.quickSweepDir);
    const tl = worldToScreen(rect.x, rect.y, m);
    const br = worldToScreen(rect.x + rect.w, rect.y + rect.h, m);
    const alpha =
      b.state === 'sweepWindup'
        ? 0.22 + b.quickSweepPhaseT * 0.25
        : b.state === 'sweepStrike'
          ? 0.55
          : 0.15;
    ctx.strokeStyle = `rgba(140, 210, 255, ${alpha})`;
    ctx.lineWidth = b.state === 'sweepStrike' ? 4 : 2;
    ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    if (b.state === 'sweepStrike') {
      ctx.strokeStyle = `rgba(200, 235, 255, ${0.35 + 0.4 * b.quickSweepPhaseT})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      const midX = (tl.x + br.x) / 2;
      const midY = (tl.y + br.y) / 2;
      ctx.moveTo(hub.x, hub.y);
      if (b.quickSweepDir === 'left' || b.quickSweepDir === 'right') {
        ctx.lineTo(midX, midY);
      } else {
        ctx.lineTo(midX, b.quickSweepDir === 'up' ? tl.y : br.y);
      }
      ctx.stroke();
    }
  }
  if (b.state === 'windup') {
    const ringP = worldToScreen(b.x, b.y + 20, m);
    const rad = s(m, MAGMA_SLAM_RADIUS * (0.35 + b.ringProgress * 0.65));
    ctx.strokeStyle = `rgba(255, 90, 30, ${0.35 + b.ringProgress * 0.5})`;
    ctx.lineWidth = 3 + b.ringProgress * 4;
    ctx.beginPath();
    ctx.ellipse(ringP.x, ringP.y, rad, rad * 0.55, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(255, 60, 20, ${0.08 + b.ringProgress * 0.15})`;
    ctx.beginPath();
    ctx.ellipse(ringP.x, ringP.y, rad, rad * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (b.vulnerable) {
    const vp = worldToScreen(b.x, b.y - 30, m);
    ctx.strokeStyle = 'rgba(255, 220, 100, 0.7)';
    ctx.strokeRect(vp.x - s(m, 28), vp.y - s(m, 30), s(m, 56), s(m, 54));
  }
}

const STANCE_ICON: Record<CompanionStance, string> = {
  aggressive: '⚔',
  spread: '↔',
  hold: '🛡',
};

function drawHoldMarker(ctx: CanvasRenderingContext2D, m: RenderMetrics, c: SimState['companions'][0]): void {
  const p = worldToScreen(c.x, c.y, m);
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 214, 92, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 2, 13, 6, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 214, 92, 0.95)';
  ctx.fillRect(p.x + 11, p.y - 20, 2, 20);
  ctx.beginPath();
  ctx.moveTo(p.x + 13, p.y - 20);
  ctx.lineTo(p.x + 22, p.y - 16);
  ctx.lineTo(p.x + 13, p.y - 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCompanion(
  ctx: CanvasRenderingContext2D,
  m: RenderMetrics,
  c: SimState['companions'][0],
): void {
  if (artifactPoseHides('companion')) return;
  const p = worldToScreen(c.x, c.y - 14, m);
  if (c.ko) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    drawOvalShadow(ctx, m, c.x, c.y, 8, 0);
    ctx.fillStyle = '#3a3a3a';
    ctx.fillRect(p.x - s(m, 11), p.y - s(m, 4), s(m, 22), s(m, 10));
    ctx.fillStyle = '#888';
    ctx.font = `bold ${Math.max(8, s(m, 9))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('KO', p.x, p.y);
    ctx.restore();
    return;
  }
  if (!c.alive) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  const calm =
    !c.swingActive &&
    c.lastMoveDist < 0.08 &&
    c.meleePhase !== 'recover' &&
    c.sweepDodgePhase !== 'moving';
  const pose0 = c.swingActive
    ? heroChopPose(c.facing, c.swingFrame, { fullFollowThrough: c.swingChopFull })
    : calm
      ? orientRestPose(calmStandingPose(c.calmBreathPhase), c.facing)
      : c.animPhase < 0.01
        ? orientRestPose(heroIdlePose(), c.facing)
        : heroWalkPose(c.facing, Math.floor(c.animPhase * 20));
  const cMods = victimDrawMods(c);
  const pose = applyVictimDrawToPose(pose0, cMods);
  // v0.2.50 / DR-284: brief cast pose. Small anticipation pulls the weapon arm back,
  // then the release pushes it forward with a short follow-through.
  let casting = false;
  if (c.allyCast === 'cast') {
    const t = Math.max(0, Math.min(1, 1 - (c.allyTimer ?? 0) / 0.22));
    pose.armDeg -= 38 * t;
    pose.offArmDeg -= 18 * t;
    pose.bodyRotDeg -= 6 * t;
    pose.torsoLeanX -= 2 * t;
    casting = true;
  } else if ((c.allyFollow ?? 0) > 0) {
    const t = Math.max(0, Math.min(1, 1 - (c.allyFollow ?? 0) / 0.16));
    const push = t < 0.4 ? t / 0.4 : 1 - (t - 0.4) / 0.6;
    pose.armDeg += 46 * push - 38 * (1 - Math.min(1, t / 0.4));
    pose.bodyRotDeg += 8 * push;
    casting = t < 0.5;
  }
  drawHumanoidPose(ctx, m, c.facing, ALLY_COLORS[c.role].body, ALLY_COLORS[c.role].accent, pose, {
    weapon: true,
    weaponBright: casting,
    hurtTintFrames: c.hurtTintFrames,
    scaleX: cMods.scaleX,
    scaleY: cMods.scaleY,
    bodyRotDeg: (pose.bodyRotDeg ?? 0) + (cMods.bodyRotDeg ?? 0),
    feetAnchorLift: 14,
    alpha: cMods.alpha,
  });
  ctx.restore();
  if (c.swingActive && !artifactPoseActive()) {
    ctx.strokeStyle = 'rgba(255, 240, 180, 0.75)';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x - s(m, 11), p.y - s(m, 14), s(m, 22), s(m, 26));
  }
}

const frameAllyMarkers: { x: number; y: number; w: number; h: number }[] = [];

function drawAllyLabels(
  ctx: CanvasRenderingContext2D,
  m: RenderMetrics,
  state: SimState,
  layout: HudLayout,
): void {
  const alpha = allyLabelAlpha(state);
  if (alpha <= 0 || artifactPoseActive()) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const fontSize = Math.round(Math.max(12, Math.min(14, s(m, 10))));
  ctx.font = 'bold ' + fontSize + 'px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = Math.ceil(ctx.measureText('Ally').width) + 10;
  const h = fontSize + 6;
  const bounds = layout.arena;

  const blocked = [
    ...frameAllyMarkers,
    layout.heroHp,
    layout.rechargeGauge,
    layout.bossHp,
    layout.windupBar,
    ...layout.companionPips,
  ];
  for (const c of state.companions) {
    if (c.alive && !c.ko && isHolding(c)) {
      const p = worldToScreen(c.x, c.y, m);
      blocked.push({ x: p.x - 14, y: p.y - 21, w: 37, h: 28 });
    }
  }

  const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
    a.x < b.x + b.w + 2 && a.x + a.w + 2 > b.x && a.y < b.y + b.h + 2 && a.y + a.h + 2 > b.y;

  const live = state.companions.filter((c) => c.alive && !c.ko).sort((a, b) => b.y - a.y);
  for (const c of live) {
    const feet = worldToScreen(c.x, c.y, m);
    if (
      feet.x < bounds.x || feet.x > bounds.x + bounds.w ||
      feet.y < bounds.y || feet.y > bounds.y + bounds.h + s(m, 36)
    ) continue;
    const rect = {
      x: Math.max(bounds.x + 2, Math.min(bounds.x + bounds.w - w - 2, feet.x - w / 2)),
      y: feet.y - s(m, 36) - 3 - h,
      w,
      h,
    };
    for (let tries = 0; tries < 12; tries++) {
      const hit = blocked.find((b) => overlaps(rect, b));
      if (!hit) break;
      rect.y = hit.y - rect.h - 3;
    }
    if (rect.y < bounds.y + 2) rect.y = Math.max(rect.y, bounds.y + 2);
    if (rect.y + rect.h > bounds.y + bounds.h || blocked.some((b) => overlaps(rect, b))) continue;

    ctx.fillStyle = 'rgba(12, 22, 40, 0.88)';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 4);
    ctx.fill();
    ctx.strokeStyle = ALLY_COLORS[c.role].body;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Ally', rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5);
    blocked.push(rect);
  }
  ctx.restore();
}

function drawCompanionStanceOverlays(
  ctx: CanvasRenderingContext2D,
  m: RenderMetrics,
  _layout: HudLayout,
  state: SimState,
  t: number,
): void {
  const live = state.companions.filter((c) => !c.ko && c.alive);
  const roleDx = { front: 10, flank: -10, back: 4 } as const;
  frameAllyMarkers.length = 0;
  const anchors = live.map((c) => {
    const feet = worldToScreen(c.x, c.y, m);
    return { c, x: feet.x + roleDx[c.role], y: feet.y - 5 };
  });

  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i]!;
    let ix = a.x;
    let iy = a.y;
    const iconR = Math.max(5, s(m, 5.5));
    for (let j = 0; j < i; j++) {
      const o = anchors[j]!;
      const d = Math.hypot(ix - o.x, iy - o.y);
      if (d < iconR * 2 + 4 && d > 0.01) {
        ix = o.x + (ix > o.x ? iconR * 2 + 4 : -(iconR * 2 + 4));
      }
    }
    const c = a.c;
    const iconY = iy;
    frameAllyMarkers.push({ x: ix - iconR - 3, y: iconY - iconR - 3, w: (iconR + 3) * 2, h: (iconR + 3) * 2 });
    if (c.queuedStance) {
      const qp = Math.max(8, s(m, 8));
      frameAllyMarkers.push({ x: ix + iconR + 5 - qp - 3, y: iconY - iconR + 2 - qp - 3, w: (qp + 3) * 2 + 14, h: (qp + 3) * 2 });
    }
    const activeStance = c.stance;
    const queued = c.queuedStance;
    const glyph = STANCE_ICON[activeStance];

    ctx.save();
    ctx.font = `bold ${Math.max(8, s(m, 8))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = 'rgba(6, 4, 2, 0.92)';
    ctx.beginPath();
    ctx.arc(ix, iconY, iconR + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 248, 220, 0.75)';
    ctx.lineWidth = Math.max(1.5, s(m, 1.8));
    ctx.stroke();

    ctx.fillStyle = '#fff4d8';
    ctx.fillText(glyph, ix, iconY + 1);

    if (queued) {
      const pulse = 0.72 + 0.28 * Math.sin(t * 10);
      ctx.strokeStyle = `rgba(255, 196, 48, ${pulse})`;
      ctx.lineWidth = Math.max(2.5, s(m, 3));
      ctx.beginPath();
      ctx.arc(ix, iconY, iconR + 4, 0, Math.PI * 2);
      ctx.stroke();

      const pipX = ix + iconR + 5;
      const pipY = iconY - iconR + 2;
      const pipR = Math.max(8, s(m, 8));
      ctx.fillStyle = 'rgba(20, 12, 4, 0.95)';
      ctx.beginPath();
      ctx.arc(pipX, pipY, pipR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 210, 60, ${pulse})`;
      ctx.lineWidth = Math.max(2, s(m, 2.2));
      ctx.stroke();
      const queuedGlyph = STANCE_ICON[queued];
      ctx.fillStyle = '#ffe8a0';
      ctx.font = `bold ${Math.max(9, s(m, 9))}px sans-serif`;
      ctx.fillText(queuedGlyph, pipX, pipY + 1);
      ctx.font = `bold ${Math.max(8, s(m, 8))}px sans-serif`;
      ctx.fillStyle = '#ffc840';
      ctx.fillText('…', pipX + pipR + 4, pipY);
    }
    ctx.restore();
  }
}

function drawHud(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  layout: HudLayout,
  t: number,
  touchStickVisual: { dx: number; dy: number } | null,
): void {
  const { w: cw } = layout.canvas;

  const hp = state.hero.hp / state.hero.maxHp;
  ctx.fillStyle = '#2a1810';
  ctx.fillRect(layout.heroHp.x, layout.heroHp.y, layout.heroHp.w, layout.heroHp.h);
  ctx.fillStyle = hp > 0.35 ? '#58a848' : '#c84838';
  ctx.fillRect(layout.heroHp.x, layout.heroHp.y, layout.heroHp.w * hp, layout.heroHp.h);

  const rg = state.hero.recharge / state.hero.rechargeMax;
  ctx.fillStyle = '#1a1420';
  ctx.fillRect(layout.rechargeGauge.x, layout.rechargeGauge.y, layout.rechargeGauge.w, layout.rechargeGauge.h);
  ctx.fillStyle = rg >= 1 ? '#e8d060' : '#6a8ac8';
  ctx.fillRect(layout.rechargeGauge.x, layout.rechargeGauge.y, layout.rechargeGauge.w * rg, layout.rechargeGauge.h);
  if (rg >= 1 && Math.floor(t * 12) % 2 === 0) {
    ctx.strokeStyle = '#fff8c0';
    ctx.strokeRect(layout.rechargeGauge.x, layout.rechargeGauge.y, layout.rechargeGauge.w, layout.rechargeGauge.h);
  }

  if (state.boss.alive) {
    const bh = state.boss.hp / state.boss.maxHp;
    ctx.fillStyle = '#2a1010';
    ctx.fillRect(layout.bossHp.x, layout.bossHp.y, layout.bossHp.w, layout.bossHp.h);
    ctx.fillStyle = '#aa4028';
    ctx.fillRect(layout.bossHp.x, layout.bossHp.y, layout.bossHp.w * bh, layout.bossHp.h);
    if (state.boss.state === 'windup') {
      const wb = layout.windupBar;
      ctx.fillStyle = '#3a2018';
      ctx.fillRect(wb.x, wb.y, wb.w, wb.h);
      const interruptStart = 1 - BOSS_ENCOUNTER.interruptWindowFrac;
      const ix = wb.x + wb.w * interruptStart;
      const iw = wb.w * BOSS_ENCOUNTER.interruptWindowFrac;
      ctx.fillStyle = 'rgba(120, 255, 180, 0.35)';
      ctx.fillRect(ix, wb.y, iw, wb.h);
      ctx.fillStyle = `hsl(18, 95%, ${45 + state.boss.ringProgress * 20}%)`;
      ctx.fillRect(wb.x, wb.y, wb.w * state.boss.ringProgress, wb.h);
      if (bossInterruptWindowOpen(state.boss.ringProgress)) {
        ctx.strokeStyle = 'rgba(160, 255, 200, 0.85)';
        ctx.lineWidth = 2;
        ctx.strokeRect(ix, wb.y, iw, wb.h);
      }
    }
  }

  drawBtn(ctx, layout.pauseBtn, state.paused ? 'Resume' : 'Pause');
  drawBtn(ctx, layout.muteBtn, '♪');

  if (layout.showPausedActions) {
    for (const id of PAUSED_COMPANION_SELECT_IDS) {
      const rect = layout.pausedCompanionSelect.find((r) => r.id === `comp-sel-${id}`);
      if (!rect) continue;
      drawCompanionChip(
        ctx,
        rect,
        PAUSED_COMPANION_SELECT_LABELS[id],
        companionChipHighlight(id, state.tacticalCompanionSelection),
      );
    }
    for (const id of PAUSED_STANCE_IDS) {
      const rect = layout.pausedStances.find((r) => r.id === `stance-${id}`);
      if (!rect) continue;
      const hl = partyStanceHighlight(
        state.companions,
        id,
        state.tacticalCompanionSelection,
      );
      drawStanceBtn(ctx, rect, PAUSED_STANCE_LABELS[id], hl);
    }
    for (const id of PAUSED_ACTION_IDS) {
      const rect = layout.pausedActions.find((r) => r.id === `action-${id}`);
      if (rect) drawBtn(ctx, rect, PAUSED_ACTION_LABELS[id]);
    }
    const tb = resolveTacticalBannerRect(layout.tacticalBanner, cw);
    ctx.fillStyle = 'rgba(40, 18, 8, 0.88)';
    roundRect(ctx, tb.x, tb.y, tb.w, tb.h, 8);
    ctx.fill();
    ctx.fillStyle = '#ffd8a8';
    ctx.font = '600 11px "Source Serif 4", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Tactical Pause — queue 1 action', tb.x + tb.w / 2, tb.y + tb.h / 2);
  }

  const vr = layout.versionLabel;
  ctx.font = '10px "Source Serif 4", serif';
  ctx.fillStyle = 'rgba(200,180,160,0.65)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(state.version, vr.x + vr.w - 2, vr.y + 10);
  if ((state.levelId ?? 'arena') === 'corridors' && state.treasures) {
    ctx.font = '600 12px "Source Serif 4", serif';
    ctx.fillStyle = '#f2c23a';
    ctx.textAlign = 'right';
    ctx.fillText(
      'Treasure ' + (state.treasuresFound ?? 0) + '/' + state.treasures.length + '  ' + (state.treasurePoints ?? 0) + ' pts',
      vr.x + vr.w - 2 - ctx.measureText(state.version).width - 14,
      vr.y + 10,
    );
  }

  if (layout.touchControls.visible && state.phase === 'playing') {
    drawTouchControls(ctx, layout.touchControls, touchStickVisual);
  }
  if (state.phase === 'playing' && !state.paused) {
    drawOrderButtons(ctx, layout.touchControls, state);
  }

  for (let i = 0; i < state.companions.length; i++) {
    const comp = state.companions[i]!;
    const pip = layout.companionPips[i];
    if (!pip) continue;
    ctx.fillStyle = '#2a1810';
    ctx.fillRect(pip.x, pip.y, pip.w, pip.h);
    if (comp.ko) {
      ctx.fillStyle = '#333';
      ctx.fillRect(pip.x, pip.y, pip.w, pip.h);
      ctx.fillStyle = '#c44';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('KO', pip.x + pip.w / 2, pip.y + pip.h / 2);
    } else {
      const ratio = comp.hp / comp.maxHp;
      ctx.fillStyle = ratio > 0.35 ? '#58a848' : '#c84838';
      ctx.fillRect(pip.x, pip.y, pip.w * ratio, pip.h);
    }
  }
}

function drawOrderButtons(
  ctx: CanvasRenderingContext2D,
  tc: TouchControlsLayout,
  state: SimState,
): void {
  const desktop = !tc.touchVisible;
  ctx.save();
  ctx.globalAlpha = 0.9;
  if (holdButtonVisible(state)) drawBtn(ctx, tc.holdBtn, desktop ? 'Hold H' : 'Hold');
  if (followButtonVisible(state)) drawBtn(ctx, tc.followBtn, desktop ? 'Follow F' : 'Follow');
  ctx.restore();
}

function drawTouchControls(
  ctx: CanvasRenderingContext2D,
  tc: TouchControlsLayout,
  stickVisual: { dx: number; dy: number } | null,
): void {
  const { stickCenterX: cx, stickCenterY: cy, stickOuterRadius: or, stickKnobRadius: kr } = tc;
  ctx.save();
  ctx.globalAlpha = 0.88;
  ctx.fillStyle = 'rgba(16, 22, 34, 0.42)';
  ctx.beginPath();
  ctx.arc(cx, cy, or, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160, 190, 235, 0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const maxKnob = or - kr * 0.4;
  let nx = stickVisual?.dx ?? 0;
  let ny = stickVisual?.dy ?? 0;
  const len = Math.hypot(nx, ny);
  if (len > maxKnob && len > 0) {
    nx = (nx / len) * maxKnob;
    ny = (ny / len) * maxKnob;
  }
  ctx.fillStyle = 'rgba(230, 238, 255, 0.62)';
  ctx.beginPath();
  ctx.arc(cx + nx, cy + ny, kr, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const ab = tc.attackBtn;
  drawBtn(ctx, ab, 'Attack');
  ctx.restore();
}

function roundRect(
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

function drawBtn(ctx: CanvasRenderingContext2D, rect: { x: number; y: number; w: number; h: number }, label: string): void {
  ctx.fillStyle = 'rgba(50, 38, 28, 0.92)';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(200, 170, 120, 0.45)';
  ctx.stroke();
  ctx.fillStyle = '#f0e4d0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fs = label === 'Arena' || label === 'Corridors' ? 18 : label.length > 6 ? 9 : 11;
  ctx.font = `600 ${fs}px "Cinzel", serif`;
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2);
}

function drawCompanionChip(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; w: number; h: number },
  label: string,
  selected: boolean,
): void {
  ctx.fillStyle = selected ? 'rgba(72, 110, 150, 0.95)' : 'rgba(50, 38, 28, 0.92)';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
  ctx.fill();
  ctx.strokeStyle = selected ? 'rgba(180, 230, 255, 0.9)' : 'rgba(200, 170, 120, 0.45)';
  ctx.lineWidth = selected ? 2.5 : 1;
  ctx.stroke();
  ctx.fillStyle = '#f0e4d0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 10px "Cinzel", serif';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2);
}

function drawHurtboxRect(
  ctx: CanvasRenderingContext2D,
  m: RenderMetrics,
  box: { x: number; y: number; w: number; h: number },
  color: string,
): void {
  const tl = worldToScreen(box.x, box.y, m);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(tl.x, tl.y, s(m, box.w), s(m, box.h));
}

function drawHitboxDebug(ctx: CanvasRenderingContext2D, m: RenderMetrics, state: SimState): void {
  const h = state.hero;
  drawHurtboxRect(ctx, m, bodyHurtboxRect(h.x, h.y, BODY_HURTBOXES.hero), 'rgba(80, 220, 120, 0.9)');
  for (const c of state.companions) {
    if (!c.alive || c.ko) continue;
    drawHurtboxRect(
      ctx,
      m,
      bodyHurtboxRect(c.x, c.y, BODY_HURTBOXES.companion),
      'rgba(120, 200, 255, 0.85)',
    );
  }
  for (const imp of state.imps) {
    if (!imp.alive) continue;
    drawHurtboxRect(
      ctx,
      m,
      bodyHurtboxRect(imp.x, imp.y, BODY_HURTBOXES.imp),
      'rgba(220, 120, 255, 0.85)',
    );
  }
  if (state.boss.alive) {
    drawHurtboxRect(
      ctx,
      m,
      bodyHurtboxRect(state.boss.x, state.boss.y, BODY_HURTBOXES.boss),
      'rgba(255, 180, 80, 0.9)',
    );
  }
  if (h.swingActive && isChopActiveFrame(h.swingFrame)) {
    const pose = heroChopPose(h.facing, h.swingFrame, {
      fullFollowThrough: h.swingChopFull,
    });
    drawHurtboxRect(
      ctx,
      m,
      heroWeaponRectForPose(h.x, h.y, h.facing, pose),
      'rgba(255, 255, 80, 0.95)',
    );
    drawHurtboxRect(
      ctx,
      m,
      heroHurtboxForPose(h.x, h.y, pose),
      'rgba(80, 220, 120, 0.55)',
    );
  }
}

function drawStanceBtn(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; w: number; h: number },
  label: string,
  highlight: 'active' | 'queued' | null,
): void {
  ctx.fillStyle =
    highlight === 'active'
      ? 'rgba(58, 88, 120, 0.95)'
      : highlight === 'queued'
        ? 'rgba(42, 62, 78, 0.92)'
        : 'rgba(50, 38, 28, 0.92)';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
  ctx.fill();
  ctx.strokeStyle =
    highlight === 'active'
      ? 'rgba(160, 220, 255, 0.85)'
      : highlight === 'queued'
        ? 'rgba(120, 200, 255, 0.65)'
        : 'rgba(200, 170, 120, 0.45)';
  ctx.lineWidth = highlight ? 2.5 : 1;
  ctx.stroke();
  ctx.fillStyle = '#f0e4d0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 10px "Cinzel", serif';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2);
  if (highlight === 'queued') {
    ctx.fillStyle = 'rgba(180, 235, 255, 0.9)';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText('›', rect.x + rect.w - 10, rect.y + 10);
  }
}

function drawSubtitleLines(
  ctx: CanvasRenderingContext2D,
  w: number,
  y: number,
  lines: string[],
): void {
  ctx.font = '600 15px "Source Serif 4", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lineH = 20;
  const maxW = maxSplashSubtitleLineWidth(w);
  const startY = y - ((lines.length - 1) * lineH) / 2;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const meas = ctx.measureText(line).width || estimateSplashLineWidthPx(line);
    const fs =
      meas > maxW ? Math.max(11, Math.floor(15 * (maxW / Math.max(meas, 1)))) : 15;
    if (fs !== 15) ctx.font = `600 ${fs}px "Source Serif 4", serif`;
    const ly = startY + i * lineH;
    ctx.strokeStyle = 'rgba(8, 4, 2, 0.92)';
    ctx.lineWidth = 4;
    ctx.strokeText(line, w / 2, ly);
    ctx.fillStyle = '#f8efe0';
    ctx.fillText(line, w / 2, ly);
    if (fs !== 15) ctx.font = '600 15px "Source Serif 4", serif';
  }
}

function endSubtitle(state: SimState): string {
  const base = 'Press R or tap Play Again';
  if ((state.levelId ?? 'arena') !== 'corridors' || !state.treasures) return base;
  return (
    'Treasures found ' + (state.treasuresFound ?? 0) + '/' + state.treasures.length +
    '  (' + (state.treasurePoints ?? 0) + ' pts)\n' + base
  );
}

function drawOverlay(
  ctx: CanvasRenderingContext2D,
  layout: HudLayout,
  title: string,
  subtitle: string,
  btn: { x: number; y: number; w: number; h: number } | null,
  btnLabel: string,
): void {
  const { w, h } = layout.canvas;
  ctx.fillStyle = 'rgba(8, 6, 4, 0.76)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#f4e8d4';
  ctx.font = '700 28px "Cinzel", serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, w / 2, h * 0.3);
  const lines = subtitle.includes('\n') ? subtitle.split('\n') : [subtitle];
  drawSubtitleLines(ctx, w, h * 0.39, lines);
  if (btn) drawBtn(ctx, btn, btnLabel);
}

/** Actor layer ties used in renderFrame (tests verify corpse imps reach drawImp). */
export function listActorLayerTiesForTest(state: SimState): string[] {
  const ties: string[] = ['a-hero'];
  if (state.boss.alive || impCorpseDrawActive(state.boss)) ties.push('b-boss');
  for (const imp of state.imps) {
    if (impActorLayerVisible(imp)) ties.push(`c-${imp.id}`);
  }
  for (const c of state.companions) {
    if (!c.alive && !c.ko) continue;
    ties.push(`d-${c.id}`);
  }
  return ties;
}

/** Corridor treasures: small gold diamonds; collected ones are not drawn. */
/** Glowing aura under each living support leader (Corridors roaming groups). */
function drawLeaderAuras(ctx: CanvasRenderingContext2D, m: RenderMetrics, state: SimState): void {
  for (const imp of state.imps) {
    if (imp.groupRole !== 'leader' || !imp.alive) continue;
    const c = worldToScreen(imp.x, imp.y, m);
    const r = s(m, 120);
    const g = ctx.createRadialGradient(c.x, c.y, r * 0.2, c.x, c.y, r);
    g.addColorStop(0, 'rgba(120, 220, 255, 0.22)');
    g.addColorStop(1, 'rgba(120, 220, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, r, r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(140, 230, 255, 0.45)';
    ctx.lineWidth = Math.max(1, s(m, 1.5));
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, r, r * 0.7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** Leader marker (tall staff, violet robe) and follower buff / heal glows. */
function drawGroupOverlay(ctx: CanvasRenderingContext2D, m: RenderMetrics, imp: SimState['imps'][0], state: SimState): void {
  void state;
  if (!imp.alive || !imp.groupRole) return;
  const p = worldToScreen(imp.x, imp.y, m);
  if (imp.groupRole === 'leader') {
    ctx.strokeStyle = '#d8c08a';
    ctx.lineWidth = Math.max(1.5, s(m, 2));
    ctx.beginPath();
    ctx.moveTo(p.x + s(m, 12), p.y - s(m, 2));
    ctx.lineTo(p.x + s(m, 12), p.y - s(m, 50));
    ctx.stroke();
    ctx.fillStyle = '#8ef0ff';
    ctx.beginPath();
    ctx.arc(p.x + s(m, 12), p.y - s(m, 53), s(m, 4), 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (imp.auraBuffed) {
    ctx.strokeStyle = 'rgba(140, 230, 255, 0.8)';
    ctx.lineWidth = Math.max(1, s(m, 1.5));
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + s(m, 2), s(m, 13), s(m, 6), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if ((imp.healFlash ?? 0) > 0) {
    const a = Math.min(1, (imp.healFlash ?? 0) / 0.8);
    ctx.strokeStyle = 'rgba(120, 255, 150, ' + a.toFixed(2) + ')';
    ctx.lineWidth = Math.max(1.5, s(m, 2.5));
    ctx.beginPath();
    ctx.arc(p.x, p.y - s(m, 14), s(m, 18), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(160, 255, 180, ' + a.toFixed(2) + ')';
    ctx.fillRect(p.x - s(m, 1.5), p.y - s(m, 44), s(m, 3), s(m, 10));
    ctx.fillRect(p.x - s(m, 5), p.y - s(m, 40.5), s(m, 10), s(m, 3));
  }
}

function drawTreasures(ctx: CanvasRenderingContext2D, m: RenderMetrics, state: SimState): void {
  if (!state.treasures) return;
  for (const tr of state.treasures) {
    if (tr.collected) continue;
    const c = worldToScreen(tr.x, tr.y - 6, m);
    const r = s(m, 8);
    ctx.fillStyle = 'rgba(20, 16, 8, 0.35)';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + r + s(m, 4), r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c23a';
    ctx.strokeStyle = '#8a6410';
    ctx.lineWidth = Math.max(1, s(m, 1.5));
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - r);
    ctx.lineTo(c.x + r * 0.8, c.y);
    ctx.lineTo(c.x, c.y + r);
    ctx.lineTo(c.x - r * 0.8, c.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawCorridorFloor(
  ctx: CanvasRenderingContext2D,
  layout: HudLayout,
  m: RenderMetrics,
): void {
  const arena = layout.arena;
  ctx.fillStyle = activeLevel().wallColor;
  ctx.fillRect(arena.x, arena.y, arena.w, arena.h);
  ctx.fillStyle = activeLevel().floorColor;
  for (const f of floorRects()) {
    const tl = worldToScreen(f.x, f.y, m);
    ctx.fillRect(tl.x, tl.y, s(m, f.w) + 0.5, s(m, f.h) + 0.5);
  }
}

/** Debug view (?hitboxes): planned boss room (purple ring) and treasure spots (gold diamonds). Not gameplay. */
function drawCorridorDebugMarkers(ctx: CanvasRenderingContext2D, m: RenderMetrics): void {
  const gen = activeLevel().generated;
  if (!gen) return;
  const cell = CORRIDOR_CELL;
  const boss = gen.rooms[gen.bossRoom];
  if (boss) {
    const c = worldToScreen((boss.cx + 0.5) * cell, (boss.cy + 0.5) * cell, m);
    ctx.strokeStyle = '#b060e0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c.x, c.y, s(m, 16), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#f0c040';
  for (const t of gen.treasureSpots) {
    const c = worldToScreen((t.x + 0.5) * cell, (t.y + 0.5) * cell, m);
    const r = s(m, 7);
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - r);
    ctx.lineTo(c.x + r, c.y);
    ctx.lineTo(c.x, c.y + r);
    ctx.lineTo(c.x - r, c.y);
    ctx.closePath();
    ctx.fill();
  }
}

export function renderFrame(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  layout: HudLayout,
  camera: ArenaCamera,
  t: number,
  touchStickVisual: { dx: number; dy: number } | null = null,
): void {
  const { w: cw, h: ch } = layout.canvas;
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, cw, ch);
  setActiveLevelForState(state);
  const m = computeRenderMetrics(layout, camera);

  ctx.save();
  if (state.screenShake > 0) {
    const sh = state.screenShake * 8;
    ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
  }

  ctx.save();
  const arenaClip = layout.arena;
  ctx.beginPath();
  ctx.rect(arenaClip.x, arenaClip.y, arenaClip.w, arenaClip.h);
  ctx.clip();

  if (activeLevel().id === 'arena') drawMeadow(ctx, layout, m);
  else drawCorridorFloor(ctx, layout, m);

  drawTreasures(ctx, m, state);
  drawLeaderAuras(ctx, m, state);

  const standingWalls: Rect[] = [];
  const breakables: Rect[] = [];
  for (const r of state.obstacles) {
    if (activeLevel().id === 'corridors' && r.breakable) breakables.push(r);
    else if (isArenaObstaclePillar(r)) drawObstaclePillar(ctx, m, r);
    else standingWalls.push(r);
  }
  if (standingWalls.length > 0) drawObstacleWallGroup(ctx, m, standingWalls);
  for (const b of breakables) drawCorridorBreakable(ctx, m, b);
  for (const pile of state.rubble) {
    drawRubblePile(ctx, m, pile);
  }

  drawEntityShadows(ctx, m, state);
  drawCompanionStanceOverlays(ctx, m, layout, state, t);

  type ActorLayer = { sortY: number; tie: string; draw: () => void };
  const layers: ActorLayer[] = [
    { sortY: state.hero.y, tie: 'a-hero', draw: () => drawHero(ctx, m, state, t) },
  ];
  if (state.boss.alive || impCorpseDrawActive(state.boss)) {
    layers.push({
      sortY: state.boss.y,
      tie: 'b-boss',
      draw: () => drawBoss(ctx, m, state, t),
    });
  }
  for (const imp of state.imps) {
    if (!impActorLayerVisible(imp)) continue;
    layers.push({
      sortY: imp.y,
      tie: `c-${imp.id}`,
      draw: () => {
        drawImp(ctx, m, imp, t);
        drawGroupOverlay(ctx, m, imp, state);
      },
    });
  }
  for (const c of state.companions) {
    if (!c.alive && !c.ko) continue;
    layers.push({
      sortY: c.y,
      tie: `d-${c.id}`,
      draw: () => {
        if (c.alive && !c.ko && isHolding(c)) drawHoldMarker(ctx, m, c);
        drawCompanion(ctx, m, c);
      },
    });
  }
  layers.sort((a, b) => a.sortY - b.sortY || a.tie.localeCompare(b.tie));
  for (const layer of layers) layer.draw();

  for (const b of state.allyBolts ?? []) {
    const pt = worldToScreen(b.x, b.y, m);
    const sp = Math.hypot(b.vx, b.vy) || 1;
    const tailX = pt.x - (b.vx / sp) * s(m, 12);
    const tailY = pt.y - (b.vy / sp) * s(m, 12);
    ctx.save();
    ctx.strokeStyle = 'rgba(120, 190, 255, 0.75)';
    ctx.lineWidth = Math.max(1.5, s(m, 3));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.fillStyle = '#dff1ff';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, s(m, 3.2), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const sl of state.chargerSlashes ?? []) {
    drawChargerSlash(ctx, sl, (x, y) => worldToScreen(x, y, m), m.scale);
  }
  for (const a of state.archerArrows ?? []) {
    drawArcherArrow(ctx, a, (x, y) => worldToScreen(x, y, m), m.scale);
  }
  for (const p of state.wandProjectiles ?? []) {
    drawWandProjectile(ctx, p, (x, y) => worldToScreen(x, y, m), m.scale);
  }

  for (const p of state.particles) {
    const pt = worldToScreen(p.x, p.y, m);
    ctx.fillStyle = `hsla(${p.hue}, 80%, 60%, ${p.life / p.maxLife})`;
    ctx.fillRect(pt.x, pt.y, p.size, p.size);
  }

  drawAllFloatingText(ctx, m, state);
  drawAllyLabels(ctx, m, state, layout);
  if (state.debugHitboxes) drawHitboxDebug(ctx, m, state);
  if (state.debugHitboxes && activeLevel().generated) drawCorridorDebugMarkers(ctx, m);

  ctx.restore();
  ctx.restore();
  drawHud(ctx, state, layout, t, touchStickVisual);

  if (state.phase === 'splash') {
    const splashLines = splashControlHintLines(
      layout.canvas.w,
      layout.canvas.h,
      readTouchUiSignals(),
    );
    drawOverlay(
      ctx,
      layout,
      'Read the Wind-Up',
      splashLines.join('\n'),
      layout.splashPlay,
      'Arena',
    );
    if (layout.splashCorridors) drawBtn(ctx, layout.splashCorridors, 'Corridors');
  } else if (state.phase === 'victory') {
    drawOverlay(ctx, layout, 'Victory', endSubtitle(state), layout.summaryPlayAgain, 'Play Again');
  } else if (state.phase === 'defeat') {
    drawOverlay(ctx, layout, 'Defeated', endSubtitle(state), layout.summaryPlayAgain, 'Play Again');
  }
}
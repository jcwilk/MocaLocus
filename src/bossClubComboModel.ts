import type { Boss, Facing4 } from './types.ts';

export type ClubSwing = 1 | 2;

export type Fsz = { f: number; s: number; z: number };

export const BOSS_CLUB_BAR_THICK = 16;
export const CLUB_HIT_HALF_WIDTH = 8;
export const FEET_HIT_RADIUS = 8;

export const BACKHAND_START_DEG = 80;
export const BACKHAND_END_DEG = -70;
export const BACKHAND_OVERSHOOT_DEG = -80;

export function clubComboFacingVector(facing: Facing4): { x: number; y: number } {
  switch (facing) {
    case 'left':
      return { x: -1, y: 0 };
    case 'right':
      return { x: 1, y: 0 };
    case 'up':
      return { x: 0, y: -1 };
    case 'down':
      return { x: 0, y: 1 };
  }
}

export function clubComboSideVector(facing: Facing4): { x: number; y: number } {
  switch (facing) {
    case 'right':
      return { x: 0, y: 1 };
    case 'left':
      return { x: 0, y: 1 };
    case 'down':
      return { x: -1, y: 0 };
    case 'up':
      return { x: 1, y: 0 };
  }
}

export function fszToWorld(
  bossX: number,
  bossY: number,
  facing: Facing4,
  pt: Fsz,
): { x: number; y: number } {
  const fv = clubComboFacingVector(facing);
  const sv = clubComboSideVector(facing);
  return {
    x: bossX + pt.f * fv.x + pt.s * sv.x,
    y: bossY + pt.f * fv.y + pt.s * sv.y - pt.z,
  };
}

function chopSideOffset(facing: Facing4): number {
  return facing === 'up' || facing === 'down' ? 14 : 0;
}

function offsetChopS(facing: Facing4, pt: Fsz, towardContact = 0): Fsz {
  const off = chopSideOffset(facing) * (1 - towardContact);
  return { f: pt.f, s: pt.s + off, z: pt.z };
}

function lerpF(a: Fsz, b: Fsz, k: number): Fsz {
  return {
    f: a.f + (b.f - a.f) * k,
    s: a.s + (b.s - a.s) * k,
    z: a.z + (b.z - a.z) * k,
  };
}

function easeOutQuad(u: number): number {
  return 1 - (1 - u) ** 2;
}

function easeInQuad(u: number): number {
  return u * u;
}

const DEG = Math.PI / 180;

export function backhandFsz(angleDeg: number): { hand: Fsz; tip: Fsz } {
  const a = angleDeg * DEG;
  const c = Math.cos(a);
  const sn = Math.sin(a);
  return {
    hand: { f: 20 * c, s: 20 * sn, z: 20 },
    tip: { f: 56 * c, s: 56 * sn, z: 8 },
  };
}

const CHOP_REST: Fsz = { f: -6, s: 0, z: 44 };
const CHOP_WINDUP_HAND: Fsz = { f: -12, s: 0, z: 62 };
const CHOP_WINDUP_TIP: Fsz = { f: -42, s: 0, z: 88 };
const CHOP_TOP_HAND: Fsz = { f: 10, s: 0, z: 70 };
const CHOP_TOP_TIP: Fsz = { f: 38, s: 0, z: 98 };
const CHOP_CONTACT_HAND: Fsz = { f: 24, s: 0, z: 16 };
const CHOP_CONTACT_TIP: Fsz = { f: 62, s: 0, z: 4 };

/** Where the club hangs at the end of recovery, near the normal walking pose. */
const RECOVER_REST_HAND: Fsz = { f: 8, s: 16, z: 26 };
const RECOVER_REST_TIP: Fsz = { f: 14, s: 24, z: 6 };

export interface ClubComboBodyStyle {
  leanDeg: number;
  shiftF: number;
  scaleX: number;
  scaleY: number;
  headTiltDeg: number;
  torsoOy: number;
  torsoLeanX: number;
}

export interface ClubComboModelFrame {
  shoulder: Fsz;
  hand: Fsz;
  tip: Fsz;
  tipZ: number;
  backhandAngleDeg: number | null;
  body: ClubComboBodyStyle;
  swing: ClubSwing;
}

function bodyStyleForChop(
  facing: Facing4,
  phase: 'windup' | 'strike',
  t: number,
): ClubComboBodyStyle {
  const u = Math.max(0, Math.min(1, t));
  const windupLean = -8;
  const contactLean = 12;
  if (facing === 'left' || facing === 'right') {
    const leanDeg =
      phase === 'windup'
        ? windupLean * easeOutQuad(u)
        : windupLean + (contactLean - windupLean) * easeInQuad(u);
    return {
      leanDeg,
      shiftF: 0,
      scaleX: 1,
      scaleY: 1,
      headTiltDeg: phase === 'windup' ? -10 * easeOutQuad(u) : 8 * easeInQuad(u),
      torsoOy: phase === 'strike' ? 6 * easeInQuad(u) : -4 * easeOutQuad(u),
      torsoLeanX: leanDeg * 1.4 * (facing === 'left' ? -1 : 1),
    };
  }
  const squash =
    phase === 'windup' ? 1.06 - 0.04 * easeOutQuad(u) : 0.92 + 0.06 * easeInQuad(u);
  const stretch =
    phase === 'windup' ? 0.96 + 0.06 * easeOutQuad(u) : 1.08 - 0.1 * easeInQuad(u);
  const shift = phase === 'windup' ? -5 * easeOutQuad(u) : 7 * easeInQuad(u);
  return {
    leanDeg: 0,
    shiftF: shift,
    scaleX: facing === 'down' ? stretch : squash,
    scaleY: facing === 'down' ? squash : stretch,
    headTiltDeg: facing === 'down' ? 6 * easeInQuad(u) : -6 * easeInQuad(u),
    torsoOy: shift * 0.55,
    torsoLeanX: shift * 0.35,
  };
}

function bodyStyleBetween(t: number): ClubComboBodyStyle {
  return {
    leanDeg: 0,
    shiftF: 2 * (1 - t),
    scaleX: 1.02,
    scaleY: 0.94,
    headTiltDeg: -6 * (1 - t),
    torsoOy: 4,
    torsoLeanX: -4,
  };
}

function bodyStyleBackhand(t: number): ClubComboBodyStyle {
  return {
    leanDeg: -4,
    shiftF: 0,
    scaleX: 1.06,
    scaleY: 0.9,
    headTiltDeg: 6 * t,
    torsoOy: 3,
    torsoLeanX: -8,
  };
}

function bodyStyleRecover(t: number): ClubComboBodyStyle {
  if (t < 0.66) {
    return {
      leanDeg: 2,
      shiftF: 0,
      scaleX: 1.02,
      scaleY: 0.95,
      headTiltDeg: -4,
      torsoOy: 5,
      torsoLeanX: 2,
    };
  }
  const k = (t - 0.66) / 0.34;
  return {
    leanDeg: 2 * (1 - k),
    shiftF: 0,
    scaleX: 1 + 0.02 * (1 - k),
    scaleY: 1,
    headTiltDeg: -4 * (1 - k),
    torsoOy: 5 * (1 - k),
    torsoLeanX: 2 * (1 - k),
  };
}

function shoulderFsz(body: ClubComboBodyStyle): Fsz {
  return { f: body.shiftF, s: 14, z: 36 };
}

function chopPose(
  facing: Facing4,
  phase: 'windup' | 'strike',
  t: number,
): { hand: Fsz; tip: Fsz; body: ClubComboBodyStyle } {
  const body = bodyStyleForChop(facing, phase, t);
  const u = Math.max(0, Math.min(1, t));
  if (phase === 'windup') {
    const k = easeOutQuad(u);
    const hand = lerpF(CHOP_REST, CHOP_WINDUP_HAND, k);
    const tip = lerpF({ f: -28, s: 0, z: 68 }, CHOP_WINDUP_TIP, k);
    return {
      hand: offsetChopS(facing, hand),
      tip: offsetChopS(facing, tip),
      body,
    };
  }
  const topAt = 0.42;
  let hand: Fsz;
  let tip: Fsz;
  if (u < topAt) {
    const k = easeInQuad(u / topAt);
    hand = offsetChopS(facing, lerpF(CHOP_WINDUP_HAND, CHOP_TOP_HAND, k));
    tip = offsetChopS(facing, lerpF(CHOP_WINDUP_TIP, CHOP_TOP_TIP, k));
  } else {
    const k = easeInQuad((u - topAt) / (1 - topAt));
    hand = offsetChopS(facing, lerpF(CHOP_TOP_HAND, CHOP_CONTACT_HAND, k), k);
    tip = offsetChopS(facing, lerpF(CHOP_TOP_TIP, CHOP_CONTACT_TIP, k), k);
  }
  return { hand, tip, body };
}

export function clubComboModelFrame(
  state: Boss['state'],
  t: number,
  facing: Facing4,
): ClubComboModelFrame {
  const u = Math.max(0, Math.min(1, t));

  if (state === 'clubWindup1') {
    const { hand, tip, body } = chopPose(facing, 'windup', u);
    return {
      shoulder: shoulderFsz(body),
      hand,
      tip,
      tipZ: tip.z,
      backhandAngleDeg: null,
      body,
      swing: 1,
    };
  }
  if (state === 'clubStrike1') {
    const { hand, tip, body } = chopPose(facing, 'strike', u);
    return {
      shoulder: shoulderFsz(body),
      hand,
      tip,
      tipZ: tip.z,
      backhandAngleDeg: null,
      body,
      swing: 1,
    };
  }
  if (state === 'clubBetween') {
    const k = easeInQuad(u);
    const fromHand = offsetChopS(facing, CHOP_CONTACT_HAND, 1);
    const fromTip = offsetChopS(facing, CHOP_CONTACT_TIP, 1);
    const bh = backhandFsz(BACKHAND_START_DEG);
    const hand = lerpF(fromHand, bh.hand, k);
    const tip = lerpF(fromTip, bh.tip, k);
    const body = bodyStyleBetween(u);
    return {
      shoulder: shoulderFsz(body),
      hand,
      tip,
      tipZ: tip.z,
      backhandAngleDeg: BACKHAND_START_DEG,
      body,
      swing: 2,
    };
  }
  if (state === 'clubStrike2') {
    const ang = BACKHAND_START_DEG + (BACKHAND_END_DEG - BACKHAND_START_DEG) * easeInQuad(u);
    const bh = backhandFsz(ang);
    const body = bodyStyleBackhand(u);
    return {
      shoulder: shoulderFsz(body),
      hand: bh.hand,
      tip: bh.tip,
      tipZ: bh.tip.z,
      backhandAngleDeg: ang,
      body,
      swing: 2,
    };
  }
  if (state === 'clubRecover') {
    let ang: number;
    if (u < 0.45) {
      const k = easeInQuad(u / 0.45);
      ang = BACKHAND_END_DEG + (BACKHAND_OVERSHOOT_DEG - BACKHAND_END_DEG) * k;
    } else if (u < 0.66) {
      ang = BACKHAND_OVERSHOOT_DEG;
    } else {
      ang = BACKHAND_OVERSHOOT_DEG;
    }
    const bh = backhandFsz(ang);
    const settle = u < 0.66 ? 0 : easeOutQuad((u - 0.66) / 0.34);
    const hand = lerpF(bh.hand, RECOVER_REST_HAND, settle);
    const tip = lerpF(bh.tip, RECOVER_REST_TIP, settle);
    const body = bodyStyleRecover(u);
    return {
      shoulder: shoulderFsz(body),
      hand,
      tip,
      tipZ: tip.z,
      backhandAngleDeg: ang,
      body,
      swing: 2,
    };
  }
  const bh = backhandFsz(0);
  const body = bodyStyleRecover(1);
  return {
    shoulder: shoulderFsz(body),
    hand: bh.hand,
    tip: bh.tip,
    tipZ: bh.tip.z,
    backhandAngleDeg: 0,
    body,
    swing: 1,
  };
}

function applyBodyLeanFsz(pt: Fsz, leanDeg: number): Fsz {
  const r = leanDeg * DEG;
  const c = Math.cos(r);
  const sn = Math.sin(r);
  return {
    f: pt.f * c + pt.z * sn,
    s: pt.s,
    z: pt.z * c - pt.f * sn,
  };
}

export function clubComboWorldPoints(
  bossX: number,
  bossY: number,
  facing: Facing4,
  frame: ClubComboModelFrame,
): {
  shoulder: { x: number; y: number };
  hand: { x: number; y: number };
  tip: { x: number; y: number };
  tipGround: { x: number; y: number };
} {
  const lean = frame.body.leanDeg;
  const map = (pt: Fsz) => {
    const p =
      facing === 'left' || facing === 'right' ? applyBodyLeanFsz(pt, lean) : pt;
    return fszToWorld(bossX, bossY, facing, p);
  };
  return {
    shoulder: map(frame.shoulder),
    // Hand and club follow the shared path; only the shoulder leans with the body.
    hand: fszToWorld(bossX, bossY, facing, frame.hand),
    tip: fszToWorld(bossX, bossY, facing, frame.tip),
    tipGround: fszToWorld(bossX, bossY, facing, {
      f: frame.tip.f,
      s: frame.tip.s,
      z: 0,
    }),
  };
}

export function clubComboContactPhaseT(swing: ClubSwing): number {
  return swing === 1 ? 1 : 0.92;
}

export function clubComboSwingActive(
  state: Boss['state'],
  frame: ClubComboModelFrame,
  swing: ClubSwing,
): boolean {
  if (swing === 1) return state === 'clubStrike1' && frame.tipZ < 20;
  return state === 'clubStrike2';
}

export function feetBehindBoss(
  bossX: number,
  bossY: number,
  facing: Facing4,
  feetX: number,
  feetY: number,
): boolean {
  const f = clubComboFacingVector(facing);
  const dx = feetX - bossX;
  const dy = feetY - bossY;
  return dx * f.x + dy * f.y < -6;
}

export function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-6) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const qx = x1 + t * dx;
  const qy = y1 + t * dy;
  return Math.hypot(px - qx, py - qy);
}

export function clubGroundHitLine(
  bossX: number,
  bossY: number,
  tipGroundX: number,
  tipGroundY: number,
): { x1: number; y1: number; x2: number; y2: number } {
  return { x1: bossX, y1: bossY, x2: tipGroundX, y2: tipGroundY };
}

export function feetHitByGroundLine(
  bossX: number,
  bossY: number,
  facing: Facing4,
  tipGroundX: number,
  tipGroundY: number,
  feetX: number,
  feetY: number,
  bodyR: number,
): boolean {
  if (feetBehindBoss(bossX, bossY, facing, feetX, feetY)) return false;
  const stacked = Math.hypot(feetX - bossX, feetY - bossY) <= bodyR + 10;
  if (stacked && !feetBehindBoss(bossX, bossY, facing, feetX, feetY)) return true;
  const dist = pointToSegmentDist(feetX, feetY, bossX, bossY, tipGroundX, tipGroundY);
  return dist <= CLUB_HIT_HALF_WIDTH + bodyR * 0.55;
}

export function sampleAnglesBetween(a0: number, a1: number, stepDeg = 4): number[] {
  const out: number[] = [];
  const lo = Math.min(a0, a1);
  const hi = Math.max(a0, a1);
  for (let a = lo; a <= hi + 0.01; a += stepDeg) {
    out.push(a);
  }
  if (!out.includes(a1)) out.push(a1);
  return out;
}

export function farthestForwardHitAlongFacing(
  bossX: number,
  bossY: number,
  facing: Facing4,
  swing: ClubSwing,
  t: number,
): number {
  const fv = clubComboFacingVector(facing);
  const state = swing === 1 ? 'clubStrike1' : 'clubStrike2';
  const frame = clubComboModelFrame(state, t, facing);
  let maxD = 0;
  const angles =
    swing === 2
      ? sampleAnglesBetween(BACKHAND_START_DEG, BACKHAND_END_DEG, 3)
      : [0];

  const testFrame = (fr: ClubComboModelFrame): void => {
    const pts = clubComboWorldPoints(bossX, bossY, facing, fr);
    for (let d = 8; d <= 120; d += 1) {
      const fx = bossX + fv.x * d;
      const fy = bossY + fv.y * d;
      if (
        feetHitByGroundLine(
          bossX,
          bossY,
          facing,
          pts.tipGround.x,
          pts.tipGround.y,
          fx,
          fy,
          8,
        )
      ) {
        maxD = Math.max(maxD, d);
      }
    }
  };

  if (swing === 1) {
    if (frame.tipZ >= 20) return 0;
    testFrame(frame);
    return maxD;
  }
  for (const ang of angles) {
    const bh = backhandFsz(ang);
    const fr: ClubComboModelFrame = {
      ...frame,
      hand: bh.hand,
      tip: bh.tip,
      tipZ: bh.tip.z,
      backhandAngleDeg: ang,
    };
    testFrame(fr);
  }
  return maxD;
}
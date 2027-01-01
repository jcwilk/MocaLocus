import { describe, expect, it } from 'vitest';
import {
  heroChopPose,
  heroIdlePose,
  orientRestPose,
  heroWalkPose,
  mergeChopWithWalkLegs,
  type MinimalLimbPose,
} from '../src/animation.ts';
import { humanoidJointLocals, humanoidJointsWorld, heroWeaponChainWorld, weaponDrawnBehindHead, bladeOverlapsHeadLocal, HUMANOID_DRAW } from '../src/poseGeometry.ts';
import type { Facing4 } from '../src/types.ts';

const FACINGS: Facing4[] = ['right', 'left', 'up', 'down'];

function posesFor(facing: Facing4): { label: string; pose: MinimalLimbPose }[] {
  const out = [
    { label: 'idle', pose: heroIdlePose() },
    { label: 'walkA', pose: heroWalkPose(facing, 0) },
    { label: 'walkB', pose: heroWalkPose(facing, 10) },
  ];
  for (const frame of [0, 2, 4, 5, 7, 9, 10, 12, 14]) {
    out.push({ label: `chop${frame}full`, pose: heroChopPose(facing, frame, { fullFollowThrough: true }) });
    out.push({ label: `chop${frame}partial`, pose: heroChopPose(facing, frame, { fullFollowThrough: false }) });
  }
  out.push({
    label: 'walkChop',
    pose: mergeChopWithWalkLegs(heroChopPose(facing, 7, { fullFollowThrough: true }), heroWalkPose(facing, 10)),
  });
  const flinch = { ...heroIdlePose(), bodyRotDeg: 12, torsoLeanX: 3, headTiltDeg: -10 };
  out.push({ label: 'flinch', pose: flinch });
  return out;
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

describe('humanoid joints stay attached after body tilt', () => {
  for (const facing of FACINGS) {
    for (const c of posesFor(facing)) {
      it(`${c.label} facing ${facing}`, () => {
        const local = humanoidJointLocals(c.pose, facing);
        const world = humanoidJointsWorld(0, 0, 14, c.pose, facing);
        // Arm starts at the shoulder: the hand is one arm length from the shoulder.
        expect(dist(local.hand, local.weaponShoulder)).toBeCloseTo(7, 5);
        expect(dist(world.hand, world.weaponShoulder)).toBeCloseTo(7, 5);
        // Weapon starts in the hand.
        expect(dist(local.tip, local.hand)).toBeCloseTo(13, 5);
        expect(dist(world.tip, world.hand)).toBeCloseTo(13, 5);
        const chain = heroWeaponChainWorld(0, 0, c.pose, facing);
        expect(dist(chain.shoulder, world.weaponShoulder)).toBeLessThan(1);
        expect(dist(chain.hand, world.hand)).toBeLessThan(1);
        expect(dist(chain.tip, world.tip)).toBeLessThan(1);
        // Head sits on the neck: head center is headR-2 above the neck, and tilt keeps that distance.
        expect(dist(world.head, world.neck)).toBeCloseTo(4, 5);
        // Legs start at the hips: feet are one leg length from the hips.
        const legLen = 14 - 8 + 2;
        expect(dist(world.footL, world.hipL)).toBeCloseTo(legLen, 5);
        expect(dist(world.footR, world.hipR)).toBeCloseTo(legLen, 5);
        // Off arm starts at its shoulder.
        expect(dist(world.offHand, world.offShoulder)).toBeCloseTo(HUMANOID_DRAW.offArmLen, 5);
      });
    }
  }
});

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const u = len2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + u * dx), py - (ay + u * dy));
}

describe('shoulders, resting arms and blade over the face', () => {
  for (const facing of FACINGS) {
    for (const c of posesFor(facing)) {
      it('shoulders at top corners: ' + c.label + ' facing ' + facing, () => {
        const j = humanoidJointLocals(c.pose, facing);
        const top = -HUMANOID_DRAW.bodyH / 2 + 1;
        const corner = HUMANOID_DRAW.bodyW / 2 - 1;
        expect(j.weaponShoulder.y).toBeCloseTo(top, 5);
        expect(j.offShoulder.y).toBeCloseTo(top, 5);
        expect(Math.abs(j.weaponShoulder.x)).toBeCloseTo(corner, 5);
        expect(Math.abs(j.offShoulder.x)).toBeCloseTo(corner, 5);
        expect(Math.sign(j.offShoulder.x)).toBe(-Math.sign(j.weaponShoulder.x));
      });
    }

    it('rest and walk hang the off arm and keep the blade off the head facing ' + facing, () => {
      const rests = [
        orientRestPose(heroIdlePose(), facing),
        heroWalkPose(facing, 0),
        heroWalkPose(facing, 10),
      ];
      for (const pose of rests) {
        const j = humanoidJointLocals(pose, facing);
        expect(j.offHand.y).toBeGreaterThan(j.offShoulder.y);
        expect(j.hand.y).toBeGreaterThan(j.weaponShoulder.y);
        const headTop = j.head.y - HUMANOID_DRAW.headR;
        expect(j.tip.y).toBeGreaterThan(headTop);
        expect(segDist(j.head.x, j.head.y, j.hand.x, j.hand.y, j.tip.x, j.tip.y)).toBeGreaterThan(HUMANOID_DRAW.headR);
        expect(weaponDrawnBehindHead(pose, facing)).toBe(false);
      }
    });

    it('chop blade over the face is drawn behind the head facing ' + facing, () => {
      for (let fr = 0; fr < 15; fr++) {
        for (const full of [true, false]) {
          const pose = heroChopPose(facing, fr, { fullFollowThrough: full });
          const j = humanoidJointLocals(pose, facing);
          if (bladeOverlapsHeadLocal(j)) expect(weaponDrawnBehindHead(pose, facing)).toBe(true);
        }
      }
    });
  }
});

import { describe, expect, it } from 'vitest';
import {
  heroChopPose,
  heroChopStep,
  heroIdlePose,
  heroWalkPose,
  HERO_CHOP,
  POSE_STEP_FRAMES,
} from '../src/animation.ts';
import {
  feetOnGroundLocal,
  feetOnGroundWorld,
  humanoidLimbsLocal,
  HUMANOID_FACINGS,
  offArmClearsHead,
  uprightLegs,
} from '../src/humanoidPoseRules.ts';

const FEET_Y = 360;
const HERO_LIFT = 14;
const IMP_LIFT = 12;

type PoseCase = { label: string; pose: ReturnType<typeof heroIdlePose>; facing: (typeof HUMANOID_FACINGS)[number] };

function collectHeroCases(): PoseCase[] {
  const out: PoseCase[] = [];
  for (const facing of HUMANOID_FACINGS) {
    out.push({ label: 'idle', pose: heroIdlePose(), facing });
    out.push({ label: 'walkA', pose: heroWalkPose(facing, 0), facing });
    out.push({ label: 'walkB', pose: heroWalkPose(facing, 15), facing });
    for (let step = 0; step < 3; step++) {
      const frame = step * POSE_STEP_FRAMES + 2;
      out.push({
        label: `chop${step}`,
        pose: heroChopPose(facing, frame),
        facing,
      });
    }
  }
  return out;
}

function auditPose(
  pose: ReturnType<typeof heroIdlePose>,
  lift: number,
): void {
  expect(uprightLegs(pose)).toBe(true);
  expect(offArmClearsHead(pose)).toBe(true);
  expect(feetOnGroundLocal(humanoidLimbsLocal(pose))).toBe(true);
  expect(feetOnGroundWorld(FEET_Y, lift, pose, 3)).toBe(true);
}

describe('humanoid pose audit', () => {
  for (const c of collectHeroCases()) {
    it(`hero ${c.label} facing ${c.facing}`, () => {
      auditPose(c.pose, HERO_LIFT);
    });
  }

  for (const facing of HUMANOID_FACINGS) {
    it(`companion idle/walk/chop facing ${facing}`, () => {
      auditPose(heroIdlePose(), HERO_LIFT);
      auditPose(heroWalkPose(facing, 8), HERO_LIFT);
      auditPose(heroChopPose(facing, 7), HERO_LIFT);
    });
  }

  for (const facing of HUMANOID_FACINGS) {
    it(`imp walk/chop facing ${facing}`, () => {
      auditPose(heroWalkPose(facing, 10), IMP_LIFT);
      auditPose(heroChopPose(facing, 7), HERO_LIFT);
    });
  }

  it('chop steps stay within 15 frames', () => {
    for (const facing of HUMANOID_FACINGS) {
      for (let f = 0; f < HERO_CHOP.totalFrames; f++) {
        expect(heroChopStep(f)).toBeLessThan(3);
        auditPose(heroChopPose(facing, f), HERO_LIFT);
      }
    }
  });
});
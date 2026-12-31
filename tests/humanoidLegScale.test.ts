import { describe, expect, it } from 'vitest';
import { heroChopPose, heroIdlePose, heroWalkPose } from '../src/animation.ts';
import { humanoidNormalizedFootGeometry } from '../src/humanoidRenderGeometry.ts';
import { HUMANOID_DRAW } from '../src/poseGeometry.ts';

const SCALES = [0.45, 0.85, 1.2, 1.85, 2.75, 3.25];

describe('humanoid leg scale invariance', () => {
  const poses = [
    heroIdlePose(),
    heroWalkPose('right', 0),
    heroChopPose('right', 7),
    heroChopPose('left', 7),
  ];

  it('normalized foot geometry is zoom-invariant across poses', () => {
    for (const pose of poses) {
      const samples = SCALES.map((scale) => humanoidNormalizedFootGeometry(pose, scale));
      const ref = samples[0]!;
      for (const s of samples) {
        expect(s.groundY).toBeCloseTo(HUMANOID_DRAW.feetToTorso, 5);
        expect(s.footLy).toBeCloseTo(ref.footLy, 5);
        expect(s.footRy).toBeCloseTo(ref.footRy, 5);
      }
      if (Math.abs(pose.bodyRotDeg) < 1) {
        expect(ref.footLy).toBeCloseTo(HUMANOID_DRAW.feetToTorso, 0.15);
        expect(ref.footRy).toBeCloseTo(HUMANOID_DRAW.feetToTorso, 0.15);
      }
    }
  });
});
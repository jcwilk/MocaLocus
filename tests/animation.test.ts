import { describe, expect, it } from 'vitest';
import {
  BOSS_CLAW,
  HERO_CHOP,
  HERO_WALK,
  heroChopStep,
  heroChopTimingTable,
  heroWalkStep,
  heroWalkTimingTable,
  POSE_STEP_FRAMES,
  rechargeDurationFrames,
} from '../src/animation.ts';

describe('SoM pose timing tables', () => {
  it('chops use 3 steps of 5 frames (15 total)', () => {
    expect(HERO_CHOP.totalFrames).toBe(15);
    expect(heroChopTimingTable()).toHaveLength(3);
    expect(heroChopTimingTable().every((row) => row.frameEnd - row.frameStart === 4)).toBe(true);
    expect(heroChopStep(0)).toBe(0);
    expect(heroChopStep(4)).toBe(0);
    expect(heroChopStep(5)).toBe(1);
    expect(heroChopStep(14)).toBe(2);
  });

  it('walk cycle uses 6 steps of 5 frames (30 total)', () => {
    expect(HERO_WALK.totalFrames).toBe(30);
    const table = heroWalkTimingTable();
    expect(table).toHaveLength(6);
    expect(table.filter((r) => r.contact)).toEqual([
      expect.objectContaining({ step: 0 }),
      expect.objectContaining({ step: 3 }),
    ]);
    expect(heroWalkStep(0)).toBe(0);
    expect(heroWalkStep(29)).toBe(5);
  });

  it('uses SoM recharge formula 50 + (100 - agility) / 2', () => {
    expect(rechargeDurationFrames(50)).toBe(75);
    expect(rechargeDurationFrames(100)).toBe(50);
    expect(POSE_STEP_FRAMES).toBe(5);
  });

  it('boss claw wind-up and strike are 16 video frames each', () => {
    expect(BOSS_CLAW.windupVideoFrames).toBe(16);
    expect(BOSS_CLAW.strikeVideoFrames).toBe(16);
  });
});
import { setArtifactPoseSubject } from './artifactPose.ts';
import { POSE_STEP_FRAMES } from './animation.ts';
import { CHOP_STRIKE_FRAME } from './combat.ts';
import { clampBossFeetForVisual } from './bossVisual.ts';
import { HURT_TINT_FRAMES } from './hitFeel.ts';
import { setPartyCompanionStance, stepSimulation, emptyInput } from './sim.ts';
import type { SimState } from './types.ts';
import {
  beginDeathAnim,
  beginHeroHurt,
  beginVictimKnockback,
  beginVictimLightHit,
  beginVictimStrongHit,
  DEATH_ANIM_FRAMES,
  HERO_HURT_FRAMES,
  KNOCKBACK_POSE_FRAMES,
  LIGHT_HIT_FRAMES,
} from './victimHitVisual.ts';

export function freezeArtifactVisualFrame(state: SimState, sceneId: string, frame: number): void {
  const f = Math.max(0, Math.floor(frame));
  const hero = state.hero;
  switch (sceneId) {
    case 'v026-imp-weak': {
      const imp = state.imps[0]!;
      imp.victimVisualFrame = Math.min(LIGHT_HIT_FRAMES - 1, f);
      break;
    }
    case 'v026-imp-full': {
      const imp = state.imps[0]!;
      imp.victimVisualFrame = Math.min(KNOCKBACK_POSE_FRAMES - 1, f);
      imp.knockbackTravelFrame = Math.min(11, f);
      break;
    }
    case 'v026-imp-death': {
      const imp = state.imps[0]!;
      imp.deathAnimFrame = Math.min(DEATH_ANIM_FRAMES - 1, f);
      break;
    }
    case 'v026-hero-slam':
      hero.heroHurtFrame = Math.min(HERO_HURT_FRAMES - 1, f);
      break;
    case 'v026-boss-hit': {
      const b = state.boss;
      b.victimVisualFrame = Math.min(LIGHT_HIT_FRAMES - 1, f);
      break;
    }
    case 'v026-companion-slam': {
      const c = state.companions[0]!;
      c.victimVisualFrame = Math.min(HERO_HURT_FRAMES - 1, f);
      break;
    }
    default:
      break;
  }
}

/** Live artifact scenes (`?snapshot=`). Sim unpaused; `main.ts` freezes stepping while frozen. */
export function applyArtifactScene(state: SimState, id: string): void {
  setArtifactPoseSubject(null);
  state.phase = 'playing';
  state.paused = false;
  const hero = state.hero;
  hero.x = 480;
  hero.y = 360;
  state.screenShake = 0;
  for (const imp of state.imps) imp.alive = false;

  const chopPoseScene = (facing: 'right' | 'left' | 'up' | 'down', step: 0 | 1 | 2) => {
    state.boss.alive = false;
    for (const c of state.companions) c.alive = false;
    hero.facing = facing;
    hero.swingActive = true;
    hero.swingFrame = step * POSE_STEP_FRAMES + 2;
    hero.recharge = hero.rechargeMax;
    hero.state = 'idle';
    hero.x = 480;
    hero.y = 360;
  };

  switch (id) {
    case 'chop-step0-right':
      chopPoseScene('right', 0);
      break;
    case 'chop-step1-right':
      chopPoseScene('right', 1);
      break;
    case 'chop-step2-right':
      chopPoseScene('right', 2);
      break;
    case 'chop-step0-left':
      chopPoseScene('left', 0);
      break;
    case 'chop-step1-left':
      chopPoseScene('left', 1);
      break;
    case 'chop-step2-left':
      chopPoseScene('left', 2);
      break;
    case 'chop-step0-up':
      chopPoseScene('up', 0);
      break;
    case 'chop-step1-up':
      chopPoseScene('up', 1);
      break;
    case 'chop-step2-up':
      chopPoseScene('up', 2);
      break;
    case 'chop-step0-down':
      chopPoseScene('down', 0);
      break;
    case 'chop-step1-down':
      chopPoseScene('down', 1);
      break;
    case 'chop-step2-down':
      chopPoseScene('down', 2);
      break;
    case 'chop-right':
      hero.facing = 'right';
      hero.swingActive = true;
      hero.swingFrame = CHOP_STRIKE_FRAME;
      hero.recharge = hero.rechargeMax;
      hero.state = 'idle';
      break;
    case 'chop-left':
      hero.facing = 'left';
      hero.swingActive = true;
      hero.swingFrame = CHOP_STRIKE_FRAME;
      hero.recharge = hero.rechargeMax;
      hero.state = 'idle';
      break;
    case 'chop-up':
      hero.facing = 'up';
      hero.swingActive = true;
      hero.swingFrame = CHOP_STRIKE_FRAME;
      hero.recharge = hero.rechargeMax;
      hero.state = 'idle';
      break;
    case 'chop-down':
      hero.facing = 'down';
      hero.swingActive = true;
      hero.swingFrame = CHOP_STRIKE_FRAME;
      hero.recharge = hero.rechargeMax;
      hero.state = 'idle';
      break;
    case 'walk':
      hero.swingActive = false;
      hero.state = 'move';
      hero.facing = 'right';
      hero.walkCycleFrame = 16;
      hero.vx = 2;
      hero.vy = 0;
      break;
    case 'boss-claw':
      state.boss.alive = true;
      state.boss.x = hero.x + 40;
      state.boss.y = 318;
      state.boss.state = 'windup';
      state.boss.windupTimer = 0.62;
      state.boss.windupTotal = 1.1;
      state.boss.ringProgress = 0.48;
      state.boss.sweepVisible = false;
      clampBossFeetForVisual(state.boss);
      break;
    case 'spread':
      state.paused = true;
      setPartyCompanionStance(state, 'spread');
      state.boss.x = 860;
      state.boss.state = 'stagger';
      state.boss.staggerTimer = 8;
      for (const c of state.companions) {
        c.x = hero.x + 4;
        c.y = hero.y + 4;
        c.stance = 'spread';
        c.queuedStance = null;
      }
      state.paused = false;
      for (let i = 0; i < 420; i++) stepSimulation(state, 1 / 60, emptyInput());
      break;
    case 'midfight': {
      state.boss.alive = true;
      state.boss.x = hero.x + 120;
      state.boss.y = hero.y - 8;
      state.boss.state = 'chase';
      const imp = state.imps[0]!;
      imp.alive = true;
      imp.x = hero.x + 55;
      imp.y = hero.y + 12;
      hero.facing = 'right';
      hero.state = 'move';
      break;
    }
    case 'spread-front': {
      state.paused = true;
      setPartyCompanionStance(state, 'spread');
      state.paused = false;
      state.boss.alive = true;
      state.boss.x = 520;
      state.boss.y = 318;
      state.boss.state = 'stagger';
      state.boss.staggerTimer = 18;
      hero.x = 400;
      hero.y = 360;
      hero.swingActive = false;
      hero.state = 'idle';
      const front = state.companions.find((c) => c.role === 'front')!;
      front.x = state.boss.x + 6;
      front.y = state.boss.y + 42;
      front.facing = 'up';
      for (const c of state.companions) {
        if (c.id === front.id) continue;
        c.x = hero.x + (c.role === 'flank' ? -88 : 72);
        c.y = hero.y + (c.role === 'back' ? 64 : 28);
      }
      break;
    }
    case 'spread-midfight': {
      state.paused = true;
      setPartyCompanionStance(state, 'spread');
      state.paused = false;
      state.boss.alive = true;
      state.boss.x = hero.x + 95;
      state.boss.y = hero.y;
      state.boss.state = 'stagger';
      state.boss.staggerTimer = 10;
      for (const c of state.companions) {
        c.x = hero.x + 5;
        c.y = hero.y + 5;
      }
      for (let i = 0; i < 360; i++) stepSimulation(state, 1 / 60, emptyInput());
      break;
    }
    case 'v026-imp-weak':
    case 'v026-imp-full':
    case 'v026-imp-death':
    case 'v026-hero-slam':
    case 'v026-boss-hit':
    case 'v026-companion-slam': {
      state.boss.alive = false;
      for (const c of state.companions) {
        c.alive = false;
        c.ko = false;
      }
      if (id === 'v026-imp-weak') {
        for (const imp of state.imps) imp.alive = false;
        const imp = state.imps[0]!;
        imp.alive = true;
        imp.x = hero.x + 36;
        imp.y = hero.y;
        beginVictimLightHit(imp, 'right');
        imp.hurtTintFrames = 2;
      } else if (id === 'v026-imp-full') {
        for (const imp of state.imps) imp.alive = false;
        const imp = state.imps[0]!;
        imp.alive = true;
        imp.x = hero.x + 36;
        imp.y = hero.y;
        beginVictimKnockback(imp, 'right', 18);
        imp.hurtTintFrames = 2;
      } else if (id === 'v026-imp-death') {
        for (const imp of state.imps) imp.alive = false;
        const imp = state.imps[0]!;
        imp.alive = false;
        imp.x = hero.x + 36;
        imp.y = hero.y;
        imp.hitFromFacing = 'right';
        beginDeathAnim(imp);
      } else if (id === 'v026-hero-slam') {
        hero.swingActive = false;
        beginHeroHurt(hero, 'up', true);
      } else if (id === 'v026-boss-hit') {
        state.boss.alive = true;
        state.boss.x = hero.x + 56;
        state.boss.y = hero.y;
        state.boss.state = 'chase';
        beginVictimLightHit(state.boss, 'left');
        state.boss.hurtTintFrames = 2;
        clampBossFeetForVisual(state.boss);
      } else if (id === 'v026-companion-slam') {
        state.boss.alive = true;
        const c = state.companions[0]!;
        c.alive = true;
        c.x = hero.x + 24;
        c.y = hero.y + 8;
        state.boss.x = c.x;
        state.boss.y = c.y - 40;
        beginVictimStrongHit(c, 'up');
        c.hurtTintFrames = 2;
      }
      break;
    }
    case 'hurt-imp': {
      const imp = state.imps[0]!;
      imp.alive = true;
      imp.x = hero.x + 20;
      imp.y = hero.y;
      imp.hurtTintFrames = HURT_TINT_FRAMES;
      imp.hitReaction = 'flinch';
      imp.hitReactionTimer = 0.12;
      imp.damageNumber = { text: '8', frame: 4, phase: 'bounce', isCrit: false, armorBreakTint: false };
      break;
    }
    case 'hurt-boss': {
      state.boss.alive = true;
      state.boss.x = hero.x + 50;
      state.boss.y = hero.y - 20;
      state.boss.state = 'windup';
      state.boss.ringProgress = 0.3;
      state.boss.hurtTintFrames = HURT_TINT_FRAMES;
      state.boss.damageNumber = { text: '6', frame: 2, phase: 'bounce', isCrit: false, armorBreakTint: false };
      clampBossFeetForVisual(state.boss);
      break;
    }
    case 'swing-weak': {
      hero.facing = 'right';
      hero.swingActive = false;
      hero.recharge = 12;
      const imp = state.imps[0]!;
      imp.alive = true;
      imp.x = hero.x + 20;
      imp.y = hero.y;
      imp.damageNumber = { text: '8', frame: 6, phase: 'bounce', isCrit: false, armorBreakTint: false };
      break;
    }
    case 'swing-full': {
      hero.facing = 'right';
      hero.recharge = hero.rechargeMax;
      hero.swingActive = false;
      const imp = state.imps[0]!;
      imp.alive = true;
      imp.x = hero.x + 20;
      imp.y = hero.y;
      imp.damageNumber = { text: '32', frame: 6, phase: 'bounce', isCrit: false, armorBreakTint: false };
      break;
    }
    case 'stance-bunched':
      state.paused = true;
      setPartyCompanionStance(state, 'spread');
      state.paused = false;
      for (const [i, c] of state.companions.entries()) {
        c.x = hero.x + 6 + i * 3;
        c.y = hero.y + 8 + i * 2;
        c.stance = 'spread';
      }
      break;
    default: {
      const poseMatch = id.match(
        /^pose-(hero|companion|imp)-(idle|walk0|walk1|chop0|chop1|chop2)-(right|left|up|down)$/,
      );
      if (!poseMatch) break;
      const who = poseMatch[1] as 'hero' | 'companion' | 'imp';
      const mode = poseMatch[2] as 'idle' | 'walk0' | 'walk1' | 'chop0' | 'chop1' | 'chop2';
      const facing = poseMatch[3] as import('./types.ts').Facing4;
      setArtifactPoseSubject(who);
      state.boss.alive = false;
      state.hero.x = 480;
      state.hero.y = 360;
      state.hero.swingActive = false;
      state.hero.state = 'idle';
      state.hero.vx = 0;
      state.hero.vy = 0;
      for (const imp of state.imps) imp.alive = false;
      for (const c of state.companions) {
        c.alive = false;
        c.ko = false;
        c.swingActive = false;
        c.animPhase = 0;
      }
      const cx = 480;
      const cy = 360;
      const applyChop = (swingFrame: number) => {
        hero.swingActive = true;
        hero.swingFrame = swingFrame;
        hero.facing = facing;
        hero.state = 'idle';
        hero.x = cx;
        hero.y = cy;
      };
      const applyWalk = (walkFrame: number) => {
        hero.swingActive = false;
        hero.facing = facing;
        hero.state = 'move';
        hero.walkCycleFrame = walkFrame;
        hero.vx = 2;
        hero.vy = 0;
        hero.x = cx;
        hero.y = cy;
      };
      if (who === 'hero') {
        hero.facing = facing;
        hero.vx = 0;
        hero.vy = 0;
        if (mode === 'idle') {
          hero.swingActive = false;
          hero.state = 'idle';
        } else if (mode === 'walk0') applyWalk(0);
        else if (mode === 'walk1') applyWalk(15);
        else applyChop(Number(mode.replace('chop', '')) * POSE_STEP_FRAMES + 2);
      } else if (who === 'companion') {
        const comp = state.companions.find((c) => c.role === 'front')!;
        comp.alive = true;
        comp.x = cx;
        comp.y = cy;
        comp.facing = facing;
        if (mode === 'idle') {
          comp.swingActive = false;
          comp.animPhase = 0;
        } else if (mode === 'walk0') {
          comp.swingActive = false;
          comp.animPhase = 0;
        } else if (mode === 'walk1') {
          comp.swingActive = false;
          comp.animPhase = 0.78;
        } else {
          comp.swingActive = true;
          comp.swingFrame = Number(mode.replace('chop', '')) * POSE_STEP_FRAMES + 2;
        }
      } else {
        const imp = state.imps[0]!;
        imp.alive = true;
        imp.x = cx;
        imp.y = cy;
        imp.facing = facing;
        imp.charging = false;
        if (mode === 'idle') {
          imp.hopPhase = 0;
        } else if (mode === 'walk0') {
          imp.hopPhase = 0;
        } else if (mode === 'walk1') {
          imp.hopPhase = 1.55;
        } else {
          imp.hopPhase = Number(mode.replace('chop', '')) * 0.45 + 0.2;
        }
      }
      break;
    }
  }
}
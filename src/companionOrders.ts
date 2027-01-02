import { feetOverlapObstacle } from './combat.ts';
import { activeLevel } from './levels.ts';
import type { Companion, Facing4, SimState } from './types.ts';

/** DR-266: hold spot a short way ahead of the hero in the facing direction. */
export const HOLD_AHEAD = 46;
/** DR-267: holders stand side by side across the facing direction. */
export const HOLD_SIDE_SPACING = 26;

const orderClock = new WeakMap<SimState, number>();

function nextStamp(state: SimState): number {
  const n = (orderClock.get(state) ?? state.companions.length) + 1;
  orderClock.set(state, n);
  return n;
}

function live(state: SimState): Companion[] {
  return state.companions.filter((c) => c.alive && !c.ko);
}

export function isHolding(c: Companion): boolean {
  return c.stance === 'hold' || c.queuedStance === 'hold';
}

function stampOf(state: SimState, c: Companion): number {
  if (c.orderStamp === undefined) c.orderStamp = Math.max(0, state.companions.indexOf(c));
  return c.orderStamp;
}

/** Hold button shows unless every living companion is holding. */
export function holdButtonVisible(state: SimState): boolean {
  const cs = live(state);
  return cs.length > 0 && cs.some((c) => !isHolding(c));
}

/** Follow button shows unless every living companion is following. */
export function followButtonVisible(state: SimState): boolean {
  return live(state).some((c) => isHolding(c));
}

export function facingVector(f: Facing4): { x: number; y: number } {
  if (f === 'left') return { x: -1, y: 0 };
  if (f === 'right') return { x: 1, y: 0 };
  if (f === 'up') return { x: 0, y: -1 };
  return { x: 0, y: 1 };
}

function spotFree(state: SimState, x: number, y: number, r: number): boolean {
  const b = activeLevel().walkBounds;
  if (b && (x < b.minX + r || x > b.maxX - r || y < b.minY + r || y > b.maxY - r)) return false;
  return !feetOverlapObstacle(x, y, r + 2, state.obstacles);
}

/** Recompute hold spots for all holders: side by side across the hero's facing, ahead of the hero. */
export function assignHoldSpots(state: SimState): void {
  // v0.2.50 / DR-287: a holding ranged ally stays exactly where it was when ordered.
  for (const c of live(state)) {
    if (!isHolding(c) || c.holdLocked) continue;
    c.holdAnchorX = c.x;
    c.holdAnchorY = c.y;
    c.holdFacing = state.hero.facing;
    c.holdLocked = true;
  }
  for (const c of state.companions) if (!isHolding(c)) c.holdLocked = false;
  return;

  const holders = live(state)
    .filter((c) => isHolding(c))
    .sort((a, b) => stampOf(state, a) - stampOf(state, b));
  if (holders.length === 0) return;
  const f = facingVector(state.hero.facing);
  const px = -f.y;
  const py = f.x;
  const n = holders.length;
  holders.forEach((c, k) => {
    const side = (k - (n - 1) / 2) * HOLD_SIDE_SPACING;
    let chosen: { x: number; y: number } | null = null;
    for (const ahead of [HOLD_AHEAD, HOLD_AHEAD - 14, HOLD_AHEAD + 16, 20]) {
      const x = state.hero.x + f.x * ahead + px * side;
      const y = state.hero.y + f.y * ahead + py * side;
      if (spotFree(state, x, y, c.bodyR)) {
        chosen = { x, y };
        break;
      }
    }
    if (!chosen && side !== 0) {
      // Narrow passage: tuck this holder in beside the centre line, or just behind it.
      for (const shrink of [0.6, 0.3, 0]) {
        for (const ahead of [HOLD_AHEAD, HOLD_AHEAD - 14, HOLD_AHEAD + 18, HOLD_AHEAD + 40]) {
          const x = state.hero.x + f.x * ahead + px * side * shrink;
          const y = state.hero.y + f.y * ahead + py * side * shrink;
          if (spotFree(state, x, y, c.bodyR) && !holders.some((o) => o !== c && Math.hypot(o.holdAnchorX - x, o.holdAnchorY - y) < 20 && holders.indexOf(o) < k)) {
            chosen = { x, y };
            break;
          }
        }
        if (chosen) break;
      }
    }
    if (!chosen) {
      // Fall back to a spot just beside the hero toward the facing direction.
      for (const [dx, dy] of [[f.x, f.y], [px, py], [-px, -py], [-f.x, -f.y]] as [number, number][]) {
        const x = state.hero.x + dx * 30 + px * side * 0.5;
        const y = state.hero.y + dy * 30 + py * side * 0.5;
        if (spotFree(state, x, y, c.bodyR)) {
          chosen = { x, y };
          break;
        }
      }
    }
    const spot = chosen ?? { x: state.hero.x, y: state.hero.y };
    c.holdAnchorX = spot.x;
    c.holdAnchorY = spot.y;
    c.holdFacing = state.hero.facing;
  });
}

function setHold(state: SimState, c: Companion): void {
  c.queuedStance = null;
  c.stance = 'hold';
  c.orderStamp = nextStamp(state);
  c.meleePhase = 'seek';
  c.swingActive = false;
}

/** H / Hold button. Returns true if an order was issued. */
export function orderHold(state: SimState): boolean {
  const cs = live(state);
  if (cs.length === 0) return false;
  const followers = cs.filter((c) => !isHolding(c));
  let pick: Companion;
  if (followers.length > 0) {
    // The follower that least recently started following.
    pick = followers.reduce((a, b) => (stampOf(state, b) < stampOf(state, a) ? b : a));
  } else {
    // No followers: the holder least recently ordered to hold comes over and holds in front.
    pick = cs.reduce((a, b) => (stampOf(state, b) < stampOf(state, a) ? b : a));
  }
  setHold(state, pick);
  assignHoldSpots(state);
  return true;
}

/** F / Follow button. Returns true if an order was issued. */
export function orderFollow(state: SimState): boolean {
  if (!followButtonVisible(state)) return false;
  const holders = live(state).filter((c) => isHolding(c));
  // The holder least recently ordered to hold starts following.
  const pick = holders.reduce((a, b) => (stampOf(state, b) < stampOf(state, a) ? b : a));
  pick.queuedStance = null;
  pick.stance = pick.followStance ?? 'aggressive';
  pick.orderStamp = nextStamp(state);
  pick.meleePhase = 'seek';
  assignHoldSpots(state);
  return true;
}

/** Pause-menu stance buttons map onto the same hold/follow state. */
export function notePauseStance(state: SimState, comp: Companion, stance: string): void {
  if (stance === 'hold') {
    if (!isHolding(comp)) comp.followStance = comp.stance === 'hold' ? 'aggressive' : comp.stance;
    comp.orderStamp = nextStamp(state);
  } else {
    comp.followStance = stance as Companion['followStance'];
    comp.orderStamp = nextStamp(state);
  }
}

export function finishPauseStance(state: SimState): void {
  for (const c of state.companions) {
    if (c.stance === 'hold') c.queuedStance = null;
  }
  assignHoldSpots(state);
}

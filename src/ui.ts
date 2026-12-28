import {
  computeTouchControlsLayout,
  readTouchUiSignals,
  type TouchControlsLayout,
  type TouchUiSignals,
} from './touchControls.ts';
import { VERSION } from './types.ts';

export interface Rect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HudLayout {
  canvas: { w: number; h: number };
  touchControls: TouchControlsLayout;
  heroHp: Rect;
  rechargeGauge: Rect;
  companionPips: Rect[];
  bossHp: Rect;
  windupBar: Rect;
  tacticalBanner: Rect;
  pauseBtn: Rect;
  muteBtn: Rect;
  versionLabel: Rect;
  topHudBottom: number;
  dock: Rect;
  pausedActions: Rect[];
  pausedStances: Rect[];
  arena: Rect;
  splashPlay: Rect | null;
  summaryPlayAgain: Rect | null;
  allInteractive: Rect[];
  showPausedActions: boolean;
}

export const PAUSED_ACTION_IDS = ['interrupt', 'shield', 'dodge', 'heal'] as const;
export const PAUSED_ACTION_LABELS: Record<(typeof PAUSED_ACTION_IDS)[number], string> = {
  interrupt: 'Break',
  shield: 'Shield',
  dodge: 'Dodge',
  heal: 'Heal',
};

export const PAUSED_STANCE_IDS = ['aggressive', 'spread', 'hold'] as const;
export const PAUSED_STANCE_LABELS: Record<(typeof PAUSED_STANCE_IDS)[number], string> = {
  aggressive: 'Aggro',
  spread: 'Spread',
  hold: 'Hold',
};

function r(id: string, x: number, y: number, w: number, h: number): Rect {
  return { id, x, y, w, h };
}

function overlaps(a: Rect, b: Rect, gap = 0): boolean {
  if (a.id === b.id) return false;
  return (
    a.x < b.x + b.w + gap &&
    a.x + a.w + gap > b.x &&
    a.y < b.y + b.h + gap &&
    a.y + a.h + gap > b.y
  );
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return overlaps(a, b);
}

export const TACTICAL_PAUSE_TEXT =
  'MAGMA SLAM WIND-UP — BREAK · SHIELD · DODGE · HEAL';

export function estimateTacticalTextWidth(text: string, _canvasW: number): number {
  return text.length * 6.8;
}

/** Conservative width for 10px HUD version string (right-aligned in `versionLabel`). */
export function estimateVersionLabelWidth(version: string = VERSION): number {
  return Math.ceil(version.length * 5.6 + 10);
}

export function resolveVersionLabelRect(
  canvasW: number,
  pad: number,
  y: number,
  version: string = VERSION,
): Rect {
  const w = Math.min(canvasW - pad * 2, estimateVersionLabelWidth(version));
  return r('version', canvasW - pad - w, y, w, 12);
}

export function resolveTacticalBannerRect(base: Rect, canvasW: number, measuredTextW?: number): Rect {
  const textW = measuredTextW ?? estimateTacticalTextWidth(TACTICAL_PAUSE_TEXT, canvasW);
  const w = Math.min(canvasW - 20, Math.max(base.w, textW + 20));
  const x = (canvasW - w) / 2;
  return { ...base, x, w };
}

export function computeHudLayout(
  width: number,
  height: number,
  showPausedActions = false,
  touchSignals: TouchUiSignals = readTouchUiSignals(),
): HudLayout {
  const pad = Math.max(8, Math.min(width, height) * 0.018);
  const gap = 10;
  const isPortrait = height > width;
  const btnSize = Math.max(44, Math.min(56, (width - pad * 2) / 5.2));
  const stanceBtnW = Math.max(64, Math.min(88, (width - pad * 2 - gap * 2) / 3.25));
  const stanceBtnH = Math.max(40, Math.min(46, btnSize * 0.86));
  const pausedDockH =
    stanceBtnH + gap + btnSize + Math.max(12, pad * 0.6);
  const dockH = showPausedActions
    ? Math.max(pausedDockH, Math.min(128, height * (isPortrait ? 0.15 : 0.17)))
    : Math.max(48, Math.min(68, height * (isPortrait ? 0.085 : 0.1)));
  const dockY = height - dockH - pad;
  const pauseW = Math.max(72, Math.min(110, width * 0.18));
  const muteSize = Math.max(44, isPortrait ? 44 : 48);
  const row1H = Math.max(40, isPortrait ? 42 : 44);

  let heroHp: Rect;
  let rechargeGauge: Rect;
  let companionPips: Rect[];
  let bossHp: Rect;
  let windupBar: Rect;
  let tacticalBanner: Rect;
  let pauseBtn: Rect;
  let muteBtn: Rect;
  let versionLabel: Rect;
  let topHudBottom: number;

  if (isPortrait) {
    const y1 = pad;
    muteBtn = r('mute', pad, y1 + (row1H - muteSize) / 2, muteSize, muteSize);
    pauseBtn = r('pause', width - pad - pauseW, y1, pauseW, row1H);
    const innerLeft = muteBtn.x + muteBtn.w + gap;
    const innerRight = pauseBtn.x - gap;
    const barW = Math.max(72, innerRight - innerLeft - 58);
    heroHp = r('hero-hp', innerLeft, y1 + 6, barW * 0.52, 14);
    rechargeGauge = r('recharge-gauge', heroHp.x + heroHp.w + 6, y1 + 8, barW * 0.42, 10);
    const pipW = 16;
    companionPips = [0, 1, 2].map((i) =>
      r(`comp-pip-${i}`, innerLeft + barW + 6 + i * (pipW + 4), y1 + 9, pipW, 12),
    );
    const y2 = y1 + row1H + gap;
    bossHp = r('boss-hp', pad, y2, width - pad * 2, 12);
    windupBar = r('windup-bar', pad, y2 + 14, width - pad * 2, 8);
    tacticalBanner = resolveTacticalBannerRect(
      r('tactical-banner', pad, windupBar.y + windupBar.h + 4, width - pad * 2, 28),
      width,
    );
    versionLabel = resolveVersionLabelRect(
      width,
      pad,
      tacticalBanner.y + tacticalBanner.h + 2,
    );
    topHudBottom = versionLabel.y + versionLabel.h + pad;
  } else {
    const yTop = pad;
    muteBtn = r('mute', pad, yTop + (row1H - muteSize) / 2, muteSize, muteSize);
    pauseBtn = r('pause', width - pad - pauseW, yTop, pauseW, row1H);
    const centerW = width * (width >= 1000 ? 0.34 : 0.32);
    const bossX = (width - centerW) / 2;
    const leftMax = bossX - gap;
    const heroLeft = muteBtn.x + muteBtn.w + gap;
    const budget = Math.max(90, leftMax - heroLeft - 52);
    heroHp = r('hero-hp', heroLeft, yTop + 8, Math.min(budget * 0.5, 120), 14);
    rechargeGauge = r('recharge-gauge', heroHp.x + heroHp.w + 6, yTop + 10, Math.min(90, budget * 0.38), 10);
    companionPips = [0, 1, 2].map((i) =>
      r(`comp-pip-${i}`, rechargeGauge.x + rechargeGauge.w + 6 + i * 20, yTop + 9, 16, 12),
    );
    bossHp = r('boss-hp', bossX, yTop + 4, centerW, 12);
    windupBar = r('windup-bar', bossX, bossHp.y + bossHp.h + 3, centerW, 8);
    tacticalBanner = resolveTacticalBannerRect(
      r('tactical-banner', bossX, windupBar.y + windupBar.h + 3, centerW, 26),
      width,
    );
    topHudBottom = Math.max(pauseBtn.y + pauseBtn.h, tacticalBanner.y + tacticalBanner.h) + pad;
    versionLabel = resolveVersionLabelRect(width, pad, yTop + row1H + 2);
  }

  const arena = r('arena', pad, topHudBottom, width - pad * 2, dockY - topHudBottom - pad);
  const dock = r('dock', pad, dockY, width - pad * 2, dockH);

  const pausedActions: Rect[] = [];
  const pausedStances: Rect[] = [];
  if (showPausedActions) {
    const stanceTotalW = stanceBtnW * 3 + gap * 0.55 * 2;
    let sx = (width - stanceTotalW) / 2;
    const stanceY = dockY + Math.max(6, (dockH - (stanceBtnH + gap + btnSize)) / 2);
    for (const id of PAUSED_STANCE_IDS) {
      pausedStances.push(r(`stance-${id}`, sx, stanceY, stanceBtnW, stanceBtnH));
      sx += stanceBtnW + gap * 0.55;
    }
    const totalW = btnSize * 4 + gap * 0.6 * 3;
    let bx = (width - totalW) / 2;
    const actionY = stanceY + stanceBtnH + gap;
    for (const id of PAUSED_ACTION_IDS) {
      pausedActions.push(r(`action-${id}`, bx, actionY, btnSize, btnSize));
      bx += btnSize + gap * 0.6;
    }
  }

  const splashPlay = r(
    'splash-play',
    width * 0.2,
    isPortrait ? height * 0.5 : height * 0.44,
    width * 0.6,
    Math.max(50, height * 0.075),
  );
  const summaryPlayAgain = r(
    'play-again',
    width * 0.28,
    height * 0.6,
    width * 0.44,
    Math.max(46, height * 0.065),
  );

  const touchControls = computeTouchControlsLayout(arena, width, height, touchSignals);

  const allInteractive = [
    pauseBtn,
    muteBtn,
    ...pausedActions,
    ...pausedStances,
    splashPlay,
    summaryPlayAgain,
    ...(touchControls.visible ? [touchControls.attackBtn] : []),
  ];

  return {
    canvas: { w: width, h: height },
    touchControls,
    heroHp,
    rechargeGauge,
    companionPips,
    bossHp,
    windupBar,
    tacticalBanner,
    pauseBtn,
    muteBtn,
    versionLabel,
    topHudBottom,
    dock,
    pausedActions,
    pausedStances,
    arena,
    splashPlay,
    summaryPlayAgain,
    allInteractive,
    showPausedActions,
  };
}

export function playingInteractiveRegions(layout: HudLayout): Rect[] {
  const base = [layout.pauseBtn, layout.muteBtn];
  if (layout.showPausedActions) {
    return [...base, ...layout.pausedStances, ...layout.pausedActions];
  }
  return base;
}

export function hudBarRegions(layout: HudLayout): Rect[] {
  return [
    layout.heroHp,
    layout.rechargeGauge,
    ...layout.companionPips,
    layout.bossHp,
    layout.windupBar,
    layout.tacticalBanner,
    layout.pauseBtn,
    layout.muteBtn,
  ];
}

export function layoutHasOverlaps(layout: HudLayout): { ok: boolean; pairs: [string, string][] } {
  const regions = playingInteractiveRegions(layout);
  const bad: [string, string][] = [];
  for (let i = 0; i < regions.length; i++) {
    for (let j = i + 1; j < regions.length; j++) {
      const a = regions[i]!;
      const b = regions[j]!;
      if (overlaps(a, b)) bad.push([a.id, b.id]);
    }
  }
  return { ok: bad.length === 0, pairs: bad };
}

export function hudBarsHaveOverlaps(layout: HudLayout): { ok: boolean; pairs: [string, string][] } {
  const regions = hudBarRegions(layout);
  const bad: [string, string][] = [];
  for (let i = 0; i < regions.length; i++) {
    for (let j = i + 1; j < regions.length; j++) {
      const a = regions[i]!;
      const b = regions[j]!;
      if (overlaps(a, b)) bad.push([a.id, b.id]);
    }
  }
  return { ok: bad.length === 0, pairs: bad };
}

export function hitTest(
  layout: HudLayout,
  px: number,
  py: number,
  paused: boolean,
): string | null {
  const interactive = paused
    ? layout.allInteractive
  : layout.allInteractive.filter(
        (rect) => !rect.id.startsWith('action-'),
      );
  for (const rect of interactive) {
    if (!rect) continue;
    if (px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h) {
      return rect.id;
    }
  }
  return null;
}

export function actionIdFromHit(hit: string | null): string | null {
  if (!hit?.startsWith('action-')) return null;
  return hit.slice('action-'.length);
}

export function stanceIdFromHit(hit: string | null): (typeof PAUSED_STANCE_IDS)[number] | null {
  if (!hit?.startsWith('stance-')) return null;
  const id = hit.slice('stance-'.length);
  if ((PAUSED_STANCE_IDS as readonly string[]).includes(id)) {
    return id as (typeof PAUSED_STANCE_IDS)[number];
  }
  return null;
}

/** Highlight when every living companion uses this stance (or queued). */
export function partyStanceHighlight(
  companions: { stance: string; queuedStance: string | null; ko: boolean }[],
  stance: (typeof PAUSED_STANCE_IDS)[number],
): 'active' | 'queued' | null {
  const live = companions.filter((c) => !c.ko);
  if (live.length === 0) return null;
  const allActive = live.every((c) => c.stance === stance);
  if (allActive) return 'active';
  const anyQueued = live.some((c) => c.queuedStance === stance);
  if (anyQueued) return 'queued';
  return null;
}
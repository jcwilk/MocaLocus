export interface Rect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HudLayout {
  canvas: { w: number; h: number };
  heroHp: Rect;
  companionPips: Rect[];
  bossHp: Rect;
  windupBar: Rect;
  pauseBtn: Rect;
  muteBtn: Rect;
  versionLabel: Rect;
  dock: Rect;
  actions: Rect[];
  arena: Rect;
  splashPlay: Rect | null;
  summaryPlayAgain: Rect | null;
  allInteractive: Rect[];
}

const ACTION_IDS = ['attack', 'dodge', 'interrupt', 'shield', 'heal'] as const;

function r(id: string, x: number, y: number, w: number, h: number): Rect {
  return { id, x, y, w, h };
}

function overlaps(a: Rect, b: Rect): boolean {
  if (a.id === b.id) return false;
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return overlaps(a, b);
}

/** Map logical layout to pixel rects with safe areas for mobile portrait / landscape. */
export function computeHudLayout(width: number, height: number): HudLayout {
  const pad = Math.max(8, Math.min(width, height) * 0.02);
  const isPortrait = height > width;
  const dockH = Math.max(48, Math.min(72, height * (isPortrait ? 0.11 : 0.14)));
  const topH = Math.max(48, height * 0.075);
  const btnSize = Math.max(48, Math.min(64, (width - pad * 2) / 5.6));

  const dockY = height - dockH - pad;
  const arena = r('arena', pad, topH + pad, width - pad * 2, dockY - topH - pad * 2);

  const gap = Math.min(8, width * 0.012);
  const totalBtnW = btnSize * 5 + gap * 4;
  let btnX = (width - totalBtnW) / 2;
  const actions: Rect[] = ACTION_IDS.map((id) => {
    const rect = r(`action-${id}`, btnX, dockY + (dockH - btnSize) / 2, btnSize, btnSize);
    btnX += btnSize + gap;
    return rect;
  });
  const dock = r('dock', pad, dockY, width - pad * 2, dockH);

  const pauseW = Math.max(88, width * 0.18);
  const pauseBtn = r('pause', width - pad - pauseW, pad, pauseW, topH);
  const muteSize = Math.max(32, topH * 0.85);
  const muteBtn = r('mute', pad, pad, muteSize, muteSize);

  const heroW = Math.min(180, width * 0.38);
  const heroHp = r('hero-hp', muteBtn.x + muteBtn.w + gap, pad + 2, heroW, topH - 4);

  const pipW = 22;
  const companionPips = [0, 1, 2].map((i) =>
    r(`comp-pip-${i}`, heroHp.x + heroHp.w + gap + i * (pipW + 4), pad + 6, pipW, topH - 12),
  );

  const bossW = Math.min(220, width * 0.42);
  const bossHp = r(
    'boss-hp',
    (width - bossW) / 2,
    pad + topH * 0.15,
    bossW,
    Math.max(10, topH * 0.35),
  );
  const windupBar = r('windup-bar', bossHp.x, bossHp.y + bossHp.h + 3, bossW, Math.max(8, topH * 0.28));

  const versionLabel = r('version', width - pad - 90, pad + topH + 2, 90, 14);

  const splashPlay = r('splash-play', width * 0.25, height * 0.42, width * 0.5, Math.max(52, height * 0.08));
  const summaryPlayAgain = r(
    'play-again',
    width * 0.28,
    height * 0.62,
    width * 0.44,
    Math.max(48, height * 0.07),
  );

  const allInteractive = [
    pauseBtn,
    muteBtn,
    ...actions,
    splashPlay,
    summaryPlayAgain,
  ];

  return {
    canvas: { w: width, h: height },
    heroHp,
    companionPips,
    bossHp,
    windupBar,
    pauseBtn,
    muteBtn,
    versionLabel,
    dock,
    actions,
    arena,
    splashPlay,
    summaryPlayAgain,
    allInteractive,
  };
}

/** Interactive regions shown during live combat (excludes splash / summary overlays). */
export function playingInteractiveRegions(layout: HudLayout): Rect[] {
  return [layout.pauseBtn, layout.muteBtn, ...layout.actions];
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

export function hitTest(layout: HudLayout, px: number, py: number): string | null {
  for (const rect of layout.allInteractive) {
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
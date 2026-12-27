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
  tacticalBanner: Rect;
  pauseBtn: Rect;
  muteBtn: Rect;
  versionLabel: Rect;
  topHudBottom: number;
  dock: Rect;
  actions: Rect[];
  arena: Rect;
  splashPlay: Rect | null;
  summaryPlayAgain: Rect | null;
  allInteractive: Rect[];
}

export const ACTION_IDS = ['attack', 'dodge', 'interrupt', 'shield', 'heal'] as const;
export const ACTION_LABELS: Record<(typeof ACTION_IDS)[number], string> = {
  attack: 'Attack',
  dodge: 'Dodge',
  interrupt: 'Break',
  shield: 'Shield',
  heal: 'Heal',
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

export const TACTICAL_PAUSE_TEXT = 'MAGMA SLAM · 1.7s — INTERRUPT, SHIELD, OR DODGE';

/** Conservative width for layout (bold ~13px Source Serif 4). */
export function estimateTacticalTextWidth(text: string, _canvasW: number): number {
  return text.length * 7.55;
}

export function resolveTacticalBannerRect(base: Rect, canvasW: number, measuredTextW?: number): Rect {
  const textW = measuredTextW ?? estimateTacticalTextWidth(TACTICAL_PAUSE_TEXT, canvasW);
  const w = Math.min(canvasW - 24, Math.max(base.w, textW + 24));
  const x = (canvasW - w) / 2;
  return { ...base, x, w };
}

export function computeHudLayout(width: number, height: number): HudLayout {
  const pad = Math.max(10, Math.min(width, height) * 0.022);
  const gap = 12;
  const isPortrait = height > width;
  const dockH = Math.max(52, Math.min(76, height * (isPortrait ? 0.105 : 0.13)));
  const dockY = height - dockH - pad;
  const btnSize = Math.max(48, Math.min(62, (width - pad * 2) / 5.4));

  const muteSize = Math.max(44, isPortrait ? 44 : 48);
  const row1H = Math.max(44, isPortrait ? 46 : 48);
  const bossBarH = 14;
  const windupH = 9;
  const tacticalH = isPortrait ? 34 : 30;

  let heroHp: Rect;
  let companionPips: Rect[];
  let bossHp: Rect;
  let windupBar: Rect;
  let tacticalBanner: Rect;
  let pauseBtn: Rect;
  let muteBtn: Rect;
  let versionLabel: Rect;
  let topHudBottom: number;

  const pauseW = Math.max(92, Math.min(130, width * 0.22));

  if (isPortrait) {
    const y1 = pad;
    muteBtn = r('mute', pad, y1 + (row1H - muteSize) / 2, muteSize, muteSize);
    pauseBtn = r('pause', width - pad - pauseW, y1, pauseW, row1H);

    const heroLeft = muteBtn.x + muteBtn.w + gap;
    const heroRight = pauseBtn.x - gap;
    const heroW = Math.max(80, heroRight - heroLeft - 3 * 20 - gap * 2);
    heroHp = r('hero-hp', heroLeft, y1 + 10, heroW, 18);

    const pipW = 18;
    companionPips = [0, 1, 2].map((i) =>
      r(
        `comp-pip-${i}`,
        heroHp.x + heroHp.w + gap + i * (pipW + 6),
        y1 + 12,
        pipW,
        14,
      ),
    );

    const y2 = y1 + row1H + gap;
    bossHp = r('boss-hp', pad, y2, width - pad * 2, bossBarH);
    windupBar = r('windup-bar', pad, y2 + bossBarH + 4, width - pad * 2, windupH);
    tacticalBanner = resolveTacticalBannerRect(
      r('tactical-banner', pad, windupBar.y + windupBar.h + 6, width - pad * 2, tacticalH),
      width,
    );
    versionLabel = r('version', pad, tacticalBanner.y + tacticalBanner.h + 4, 96, 11);
    topHudBottom = versionLabel.y + versionLabel.h + pad;
  } else {
    const yTop = pad;
    const topH = row1H;
    muteBtn = r('mute', pad, yTop + (topH - muteSize) / 2, muteSize, muteSize);

    const centerW = width * (width >= 1000 ? 0.36 : 0.34);
    const bossX = (width - centerW) / 2;
    const leftMaxX = bossX - gap;
    const heroLeft = muteBtn.x + muteBtn.w + gap;
    const heroBudget = Math.max(100, leftMaxX - heroLeft - 3 * 20 - gap * 2);
    heroHp = r('hero-hp', heroLeft, yTop + 12, Math.min(heroBudget * 0.58, 148), 16);

    const pipW = 18;
    companionPips = [0, 1, 2].map((i) =>
      r(
        `comp-pip-${i}`,
        heroHp.x + heroHp.w + gap + i * (pipW + 5),
        yTop + 13,
        pipW,
        14,
      ),
    );
    bossHp = r('boss-hp', bossX, yTop + 4, centerW, bossBarH);
    windupBar = r('windup-bar', bossX, bossHp.y + bossHp.h + 3, centerW, windupH);

    pauseBtn = r('pause', width - pad - pauseW, yTop, pauseW, topH);

    tacticalBanner = resolveTacticalBannerRect(
      r('tactical-banner', bossX, windupBar.y + windupBar.h + 4, centerW, tacticalH),
      width,
    );
    topHudBottom = Math.max(pauseBtn.y + pauseBtn.h, tacticalBanner.y + tacticalBanner.h) + pad;
    versionLabel = r('version', width - pad - 96, yTop + topH + 4, 96, 12);
  }

  const arena = r('arena', pad, topHudBottom, width - pad * 2, dockY - topHudBottom - pad);

  const totalBtnW = btnSize * 5 + gap * 0.65 * 4;
  let btnX = (width - totalBtnW) / 2;
  const actions: Rect[] = ACTION_IDS.map((id) => {
    const rect = r(`action-${id}`, btnX, dockY + (dockH - btnSize) / 2, btnSize, btnSize);
    btnX += btnSize + gap * 0.65;
    return rect;
  });
  const dock = r('dock', pad, dockY, width - pad * 2, dockH);

  const splashPlay = r('splash-play', width * 0.22, height * 0.4, width * 0.56, Math.max(52, height * 0.08));
  const summaryPlayAgain = r(
    'play-again',
    width * 0.28,
    height * 0.62,
    width * 0.44,
    Math.max(48, height * 0.07),
  );

  const allInteractive = [pauseBtn, muteBtn, ...actions, splashPlay, summaryPlayAgain];

  return {
    canvas: { w: width, h: height },
    heroHp,
    companionPips,
    bossHp,
    windupBar,
    tacticalBanner,
    pauseBtn,
    muteBtn,
    versionLabel,
    topHudBottom,
    dock,
    actions,
    arena,
    splashPlay,
    summaryPlayAgain,
    allInteractive,
  };
}

export function playingInteractiveRegions(layout: HudLayout): Rect[] {
  return [layout.pauseBtn, layout.muteBtn, ...layout.actions];
}

/** HUD bars and banners that must not overlap on any viewport (excludes version tag). */
export function hudBarRegions(layout: HudLayout): Rect[] {
  return [
    layout.heroHp,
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
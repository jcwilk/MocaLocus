import { INN_HALL, INN_INTERACTABLES } from '../scenes/innScene.ts';
import type { InnWorldPaint, PaintedLayout } from './sceneSpace.ts';
import { worldToPainted } from './sceneSpace.ts';
import {
  drawFloorInlayEllipse,
  drawScreenIsoBox,
  drawSoftLightShaftScreen,
  drawWarmPlankFloorScreen,
  fillWorldQuad as fillWorldRect,
  hubContactShadowScreen,
} from './hubDrawIso.ts';

const TIMBER = '#7a5238';
const TIMBER_DARK = '#5c3d28';
const CREAM = '#f6efe2';
const NORTH_PLASTER = '#f4e8d1';
const WAINSCOT = '#dcc9a8';
const OAK_WAINSCOT = '#7a5238';
/** Floor planks begin below north wall base (world y). */
const INN_FLOOR_TOP_Y = 8.02;

/** Painterly sunlit Abobatheosis Inn — DR-170 / DR-171 visual bar. */
export function drawProceduralInnHub(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  hall: Pick<InnWorldPaint, 'minX' | 'minY' | 'width' | 'height'>,
  t: number,
): void {
  const pad = 6;
  const outer = [
    { x: hall.minX - pad, y: hall.minY - pad },
    { x: hall.minX + hall.width + pad, y: hall.minY - pad },
    { x: hall.minX + hall.width + pad, y: hall.minY + hall.height + pad },
    { x: hall.minX - pad, y: hall.minY + hall.height + pad },
  ].map((p) => worldToPainted(p, layout));
  ctx.fillStyle = '#d4c4a8';
  ctx.beginPath();
  ctx.moveTo(outer[0]!.x, outer[0]!.y);
  for (let i = 1; i < outer.length; i++) ctx.lineTo(outer[i]!.x, outer[i]!.y);
  ctx.closePath();
  ctx.fill();

  const wx = hall.minX + 0.45;
  const wy = hall.minY + 0.45;
  const ww = hall.width - 0.9;
  const wh = hall.height - 0.9;

  drawNorthPerimeterWall(ctx, layout, wx, wy, ww, t);
  drawCornerWalls(ctx, layout, wx, wy, ww, wh, t);
  drawSideWalls(ctx, layout, wx, wy, ww, wh);
  const floorBottomY = wy + wh - 0.1;
  const floorH = Math.max(1.2, floorBottomY - INN_FLOOR_TOP_Y);
  drawWarmPlankFloorScreen(ctx, layout, wx + 0.35, INN_FLOOR_TOP_Y, ww - 0.7, floorH);

  drawSoftLightShaftScreen(
    ctx,
    layout,
    wx + 4.5,
    wy + 1.2,
    wx + 9,
    wy + wh - 0.5,
    0.22 + Math.sin(t) * 0.04,
  );
  drawSoftLightShaftScreen(
    ctx,
    layout,
    wx + ww - 4.5,
    wy + 1.2,
    wx + ww - 9,
    wy + wh - 0.5,
    0.2 + Math.sin(t + 1) * 0.04,
  );
  drawSoftLightShaftScreen(ctx, layout, wx + ww * 0.52, wy + 1.0, wx + ww * 0.58, wy + wh - 0.3, 0.18);

  drawBobaBanners(ctx, layout, t);
  drawPottedGreenery(ctx, layout);

  drawNorthPortalArch(ctx, layout, t);
  drawWestBobaBar(ctx, layout, t);
  drawEastDancePlatform(ctx, layout, t);
  drawCenterHearth(ctx, layout, t);
  drawSouthArenaStalls(ctx, layout, t);
  drawTavernTables(ctx, layout, t);
  drawWarBannerPlaque(ctx, layout);
}

function drawWarBannerPlaque(ctx: CanvasRenderingContext2D, layout: PaintedLayout): void {
  const x = 13.2;
  const y = 9.55;
  hubContactShadowScreen(ctx, layout, x, y + 0.15, 0.55, 0.12, 0.22);
  fillWorldRect(ctx, layout, x - 0.42, y - 0.35, 0.84, 0.55, '#8a3038');
  fillWorldRect(ctx, layout, x - 0.35, y - 0.28, 0.7, 0.38, '#c89b3c');
  fillWorldRect(ctx, layout, x - 0.05, y - 0.55, 0.1, 0.22, TIMBER_DARK);
}

/** Tall sunlit north wall behind the portal — visible in default spawn framing (DR-170). */
function drawNorthPerimeterWall(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  wx: number,
  wy: number,
  ww: number,
  t: number,
): void {
  const wallTop = wy - 0.55;
  const wallH = INN_FLOOR_TOP_Y - wallTop;
  fillWorldRect(ctx, layout, wx - 0.2, wallTop, ww + 0.4, wallH, NORTH_PLASTER);
  fillWorldRect(ctx, layout, wx, INN_FLOOR_TOP_Y - 0.48, ww, 0.44, OAK_WAINSCOT);
  fillWorldRect(ctx, layout, wx, INN_FLOOR_TOP_Y - 0.1, ww, 0.12, TIMBER_DARK);

  const postXs = [wx + 2.2, wx + ww * 0.5, wx + ww - 2.4];
  for (const px of postXs) {
    fillWorldRect(ctx, layout, px - 0.12, wallTop + 0.05, 0.24, wallH - 0.15, TIMBER_DARK);
  }

  const windowCenters = [INN_HALL.portalCenter.x - 4.5, INN_HALL.portalCenter.x, INN_HALL.portalCenter.x + 4.5];
  for (let wi = 0; wi < windowCenters.length; wi++) {
    const cx = windowCenters[wi]!;
    const winW = 2.1;
    const winBase = INN_FLOOR_TOP_Y - 2.35;
    const winH = 2.15;
    fillWorldRect(ctx, layout, cx - winW / 2, winBase, winW, winH, 'rgba(150, 205, 245, 0.72)');
    const glow = 0.52 + Math.sin(t * 2.3 + wi) * 0.14;
    fillWorldRect(
      ctx,
      layout,
      cx - winW / 2 + 0.12,
      winBase + 0.1,
      winW - 0.24,
      winH - 0.2,
      `rgba(255, 228, 150, ${glow})`,
    );
    const archC = worldToPainted({ x: cx, y: winBase + 0.05 }, layout);
    ctx.strokeStyle = TIMBER_DARK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(archC.x, archC.y, (winW * 0.48) * layout.pixelsPerUnit, Math.PI, 0);
    ctx.stroke();
    drawSoftLightShaftScreen(
      ctx,
      layout,
      cx - 0.35,
      winBase + 0.2,
      cx + 1.1,
      INN_FLOOR_TOP_Y + 2.4,
      0.2 + Math.sin(t + wi) * 0.05,
    );
  }
}

function drawCornerWalls(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  wx: number,
  wy: number,
  ww: number,
  wh: number,
  t: number,
): void {
  const segH = Math.min(wh * 0.62, 7.2);
  for (const seg of [
    { x: wx + 0.35, w: 2.35 },
    { x: wx + ww - 2.7, w: 2.35 },
  ]) {
    fillWorldRect(ctx, layout, seg.x, wy + 0.15, seg.w, segH, CREAM);
    fillWorldRect(ctx, layout, seg.x, wy + segH - 0.48, seg.w, 0.42, WAINSCOT);
    fillWorldRect(ctx, layout, seg.x + 0.18, wy + 0.1, 0.2, segH + 0.25, TIMBER_DARK);
    fillWorldRect(ctx, layout, seg.x + seg.w - 0.38, wy + 0.1, 0.2, segH + 0.25, TIMBER_DARK);
    const winX = seg.x + seg.w * 0.32;
    fillWorldRect(ctx, layout, winX, wy + 0.55, 1.15, 2.35, 'rgba(170, 215, 255, 0.62)');
    const glow = 0.48 + Math.sin(t * 2.1 + seg.x) * 0.12;
    fillWorldRect(ctx, layout, winX + 0.08, wy + 0.62, 0.98, 2.15, `rgba(255, 225, 150, ${glow})`);
    drawSoftLightShaftScreen(
      ctx,
      layout,
      winX + 0.55,
      wy + 0.65,
      winX + 1.4,
      wy + segH - 0.2,
      0.16 + Math.sin(t + seg.x) * 0.04,
    );
  }
  fillWorldRect(ctx, layout, wx - 0.15, wy + 0.35, 0.85, wh - 0.5, 'rgba(210, 192, 162, 0.75)');
  fillWorldRect(ctx, layout, wx + ww - 0.7, wy + 0.35, 0.85, wh - 0.5, 'rgba(210, 192, 162, 0.75)');
  for (let i = 0; i < 4; i++) {
    fillWorldRect(ctx, layout, wx + 0.05, wy + 1.4 + i * 2.9, 0.16, 1.55, TIMBER_DARK);
    fillWorldRect(ctx, layout, wx + ww - 0.58, wy + 1.4 + i * 2.9, 0.16, 1.55, TIMBER_DARK);
  }
}

function drawSideWalls(
  ctx: CanvasRenderingContext2D,
  layout: PaintedLayout,
  wx: number,
  wy: number,
  ww: number,
  wh: number,
): void {
  const leftA = worldToPainted({ x: wx - 0.5, y: wy }, layout);
  const leftB = worldToPainted({ x: wx + 1.0, y: wy + wh }, layout);
  const gradL = ctx.createLinearGradient(leftA.x, leftA.y, leftB.x, leftB.y);
  gradL.addColorStop(0, '#c9b896');
  gradL.addColorStop(1, 'rgba(201, 184, 150, 0)');
  fillWorldRect(ctx, layout, wx - 0.5, wy, 1.5, wh, gradL);
  const gradR = ctx.createLinearGradient(
    worldToPainted({ x: wx + ww, y: wy }, layout).x,
    worldToPainted({ x: wx + ww, y: wy }, layout).y,
    worldToPainted({ x: wx + ww - 1.2, y: wy + wh }, layout).x,
    worldToPainted({ x: wx + ww - 1.2, y: wy + wh }, layout).y,
  );
  gradR.addColorStop(0, '#c9b896');
  gradR.addColorStop(1, 'rgba(201, 184, 150, 0)');
  fillWorldRect(ctx, layout, wx + ww - 0.5, wy, 1.5, wh, gradR);
  fillWorldRect(ctx, layout, wx, wy + wh - 0.28, ww, 0.22, TIMBER);
}

function drawBobaBanners(ctx: CanvasRenderingContext2D, layout: PaintedLayout, t: number): void {
  const colors = ['#f4a8c8', '#98e4c8', '#ffd87a', '#c8b0ff', '#ffb0a0'];
  const spots = [
    { x: 17.8, y: 7.1 },
    { x: 22, y: 6.85 },
    { x: 26.2, y: 7.1 },
  ];
  spots.forEach((b, i) => {
    const sway = Math.sin(t * 2.2 + i) * 0.06;
    const p1 = worldToPainted({ x: b.x - 0.3, y: b.y }, layout);
    const p2 = worldToPainted({ x: b.x + 0.3, y: b.y }, layout);
    const p3 = worldToPainted({ x: b.x + 0.22 + sway, y: b.y + 1.05 }, layout);
    const p4 = worldToPainted({ x: b.x - 0.22 + sway, y: b.y + 1.1 }, layout);
    ctx.fillStyle = colors[i % colors.length]!;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    ctx.fill();
    const pc = worldToPainted({ x: b.x, y: b.y + 0.42 }, layout);
    ctx.fillStyle = '#fff8ec';
    ctx.beginPath();
    ctx.arc(pc.x, pc.y, 0.16 * layout.pixelsPerUnit, 0, Math.PI * 2);
    ctx.fill();
    fillWorldRect(ctx, layout, b.x - 0.02, b.y - 0.35, 0.04, 0.4, 'rgba(90, 60, 40, 0.5)');
  });
}

function drawPottedGreenery(ctx: CanvasRenderingContext2D, layout: PaintedLayout): void {
  const pots = [
    { x: 9.2, y: 8.8 },
    { x: 34.8, y: 8.9 },
    { x: 17.2, y: 16.4 },
    { x: 26.8, y: 16.5 },
  ];
  for (const p of pots) {
    hubContactShadowScreen(ctx, layout, p.x, p.y, 0.32, 0.1, 0.25);
    drawScreenIsoBox(ctx, layout, p.x, p.y, 0.38, 0.28, 0.22, {
      top: '#8b5a3c',
      left: '#6b4428',
      right: '#5a3820',
    });
    const ppu = layout.pixelsPerUnit;
    const cen = worldToPainted({ x: p.x, y: p.y - 0.35 }, layout);
    ctx.fillStyle = '#5a9a55';
    ctx.beginPath();
    ctx.arc(cen.x, cen.y, 0.26 * ppu, 0, Math.PI * 2);
    ctx.fill();
    const leaf = worldToPainted({ x: p.x - 0.12, y: p.y - 0.42 }, layout);
    ctx.fillStyle = '#78c070';
    ctx.beginPath();
    ctx.arc(leaf.x, leaf.y, 0.14 * ppu, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawNorthPortalArch(ctx: CanvasRenderingContext2D, layout: PaintedLayout, t: number): void {
  const px = INN_HALL.portalCenter.x;
  const py = INN_HALL.portalCenter.y;
  hubContactShadowScreen(ctx, layout, px, py + 1.2, 1.5, 0.35, 0.28);

  drawScreenIsoBox(ctx, layout, px - 1.1, py + 1.0, 0.35, 0.5, 1.1, {
    top: '#b8a898',
    left: '#8a7868',
    right: '#6a5a4a',
  });
  drawScreenIsoBox(ctx, layout, px + 1.1, py + 1.0, 0.35, 0.5, 1.1, {
    top: '#b8a898',
    left: '#8a7868',
    right: '#6a5a4a',
  });

  const archC = worldToPainted({ x: px, y: py + 0.35 }, layout);
  ctx.strokeStyle = '#d4a84b';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(archC.x, archC.y, 1.55 * layout.pixelsPerUnit, Math.PI, 0);
  ctx.stroke();

  const pulse = 0.55 + Math.sin(t * 4) * 0.2;
  const portalC = worldToPainted({ x: px, y: py + 0.9 }, layout);
  const portalG = ctx.createRadialGradient(portalC.x, portalC.y, 6, portalC.x, portalC.y, 1.2 * layout.pixelsPerUnit);
  portalG.addColorStop(0, `rgba(180, 255, 230, ${pulse})`);
  portalG.addColorStop(0.45, `rgba(140, 100, 255, ${pulse * 0.7})`);
  portalG.addColorStop(1, 'rgba(80, 40, 120, 0)');
  ctx.fillStyle = portalG;
  fillWorldRect(ctx, layout, px - 1.1, py + 0.2, 2.2, 2.0, portalG);

  for (let i = 0; i < 5; i++) {
    const a = t * 3 + i * 1.25;
    const sp = worldToPainted(
      { x: px + Math.cos(a) * 0.5, y: py + 0.7 + Math.sin(a) * 0.4 },
      layout,
    );
    ctx.fillStyle = `rgba(255, 255, 255, ${0.35 + Math.sin(a) * 0.15})`;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 0.08 * layout.pixelsPerUnit, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWestBobaBar(ctx: CanvasRenderingContext2D, layout: PaintedLayout, t: number): void {
  const bx = 9.5;
  const by = 10.2;
  hubContactShadowScreen(ctx, layout, bx + 1.5, by + 0.5, 2.2, 0.45, 0.3);

  fillWorldRect(ctx, layout, bx - 0.35, by - 1.15, 3.6, 0.42, '#f4e8ce');
  ctx.fillStyle = '#2c1d14';
  const sign = worldToPainted({ x: bx + 1.4, y: by - 0.95 }, layout);
  ctx.font = `${Math.max(8, layout.pixelsPerUnit * 0.1)}px Cinzel, Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText('BOBA BAR', sign.x, sign.y);

  drawScreenIsoBox(ctx, layout, bx, by, 2.8, 1.1, 0.55, {
    top: '#c49a6c',
    left: '#8b5a3c',
    right: '#6b4428',
  });
  fillWorldRect(ctx, layout, bx - 0.05, by - 0.05, 2.9, 0.07, '#2c1d14');
  fillWorldRect(ctx, layout, bx - 0.05, by - 0.05, 0.07, 1.15, '#2c1d14');
  for (let j = 0; j < 4; j++) {
    const jar = 0.35 + Math.sin(t * 4 + j) * 0.08;
    fillWorldRect(
      ctx,
      layout,
      bx + 0.55 + j * 0.5,
      by - 0.48,
      0.22,
      0.38,
      `hsla(${120 + j * 40}, 70%, ${55 + jar * 15}%, 0.95)`,
    );
  }
  drawScreenIsoBox(ctx, layout, bx + 2.4, by + 0.15, 1.4, 0.85, 0.48, {
    top: '#d4aa78',
    left: '#9a6a48',
    right: '#7a5238',
  });

  for (let i = 0; i < 3; i++) {
    const cupColors = ['#f4a8c8', '#98e4c8', '#ffe8a0'];
    fillWorldRect(ctx, layout, bx + 0.4 + i * 0.55, by - 0.35, 0.28, 0.32, cupColors[i]!);
    fillWorldRect(ctx, layout, bx + 0.48 + i * 0.55, by - 0.42, 0.12, 0.08, 'rgba(40,30,20,0.25)');
  }

  const steam = 0.35 + Math.sin(t * 6) * 0.15;
  for (let i = 0; i < 4; i++) {
    const st = worldToPainted(
      { x: bx + 1 + i * 0.45, y: by - 0.55 - Math.sin(t * 5 + i) * 0.08 },
      layout,
    );
    ctx.fillStyle = `rgba(255, 250, 245, ${steam})`;
    ctx.beginPath();
    ctx.arc(st.x, st.y, 0.12 * layout.pixelsPerUnit, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let s = 0; s < 2; s++) {
    drawScreenIsoBox(ctx, layout, bx + 0.5 + s * 1.3, by + 0.85, 0.35, 0.32, 0.28, {
      top: TIMBER,
      left: TIMBER_DARK,
      right: '#4a3020',
    });
  }
}

function drawEastDancePlatform(ctx: CanvasRenderingContext2D, layout: PaintedLayout, t: number): void {
  const dc = INN_HALL.danceCenter;
  const dcP = worldToPainted({ x: dc.x, y: dc.y + 0.15 }, layout);
  const ppu = layout.pixelsPerUnit;
  const inlay = ctx.createRadialGradient(dcP.x, dcP.y, 4, dcP.x, dcP.y, 1.85 * ppu);
  inlay.addColorStop(0, '#f4d890');
  inlay.addColorStop(0.7, '#d4a858');
  inlay.addColorStop(1, '#b88840');
  drawFloorInlayEllipse(ctx, layout, dc.x, dc.y + 0.15, 1.85, 1.05, inlay, 'rgba(160, 110, 50, 0.55)');

  const lights = 8;
  for (let i = 0; i < lights; i++) {
    const lx = dc.x - 1.55 + (i * 3.1) / (lights - 1);
    const flick = 0.55 + Math.sin(t * 6 + i * 0.9) * 0.35;
    drawScreenIsoBox(ctx, layout, lx, dc.y - 0.05, 0.12, 0.12, 0.42, {
      top: TIMBER,
      left: TIMBER_DARK,
      right: '#4a3020',
    });
    const l0 = worldToPainted({ x: lx, y: dc.y - 0.55 }, layout);
    const l1 = worldToPainted({ x: lx + 0.05, y: dc.y - 0.55 }, layout);
    const l2 = worldToPainted({ x: lx, y: dc.y - 0.25 }, layout);
    ctx.strokeStyle = `rgba(255, 200, 120, ${flick})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(l0.x, l0.y);
    ctx.quadraticCurveTo(l1.x, l1.y, l2.x, l2.y);
    ctx.stroke();
    const bulb = worldToPainted({ x: lx, y: dc.y - 1.15 }, layout);
    ctx.fillStyle = `rgba(255, 230, 160, ${flick})`;
    ctx.beginPath();
    ctx.arc(bulb.x, bulb.y, 0.07 * layout.pixelsPerUnit, 0, Math.PI * 2);
    ctx.fill();
  }

  drawScreenIsoBox(ctx, layout, dc.x + 1.4, dc.y - 0.5, 1.8, 0.55, 0.65, {
    top: '#9a7040',
    left: '#7a5830',
    right: '#5a4020',
  });
}

function drawCenterHearth(ctx: CanvasRenderingContext2D, layout: PaintedLayout, t: number): void {
  const hx = INN_HALL.hearthCenter.x;
  const hy = INN_HALL.hearthCenter.y;
  hubContactShadowScreen(ctx, layout, hx, hy + 0.35, 1.6, 0.4, 0.28);

  drawScreenIsoBox(ctx, layout, hx - 0.15, hy + 0.12, 3.0, 1.75, 0.52, {
    top: '#b0a090',
    left: '#807870',
    right: '#605850',
  });
  drawScreenIsoBox(ctx, layout, hx - 0.95, hy + 0.55, 0.35, 0.32, 0.38, {
    top: TIMBER,
    left: TIMBER_DARK,
    right: '#4a3020',
  });
  drawScreenIsoBox(ctx, layout, hx + 0.95, hy + 0.55, 0.35, 0.32, 0.38, {
    top: TIMBER,
    left: TIMBER_DARK,
    right: '#4a3020',
  });

  const fire = 0.72 + Math.sin(t * 9) * 0.2;
  const fireC = worldToPainted({ x: hx, y: hy - 0.05 }, layout);
  const fg = ctx.createRadialGradient(fireC.x, fireC.y, 4, fireC.x, fireC.y, 0.85 * layout.pixelsPerUnit);
  fg.addColorStop(0, `rgba(255, 220, 120, ${fire})`);
  fg.addColorStop(0.5, `rgba(255, 140, 60, ${fire * 0.85})`);
  fg.addColorStop(1, 'rgba(200, 60, 20, 0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(fireC.x, fireC.y, 0.75 * layout.pixelsPerUnit, 0, Math.PI * 2);
  ctx.fill();

  drawFloorInlayEllipse(
    ctx,
    layout,
    hx,
    hy + 0.45,
    1.25,
    0.48,
    'rgba(154, 92, 62, 0.38)',
    'rgba(120, 70, 45, 0.25)',
  );
}

function drawSouthArenaStalls(ctx: CanvasRenderingContext2D, layout: PaintedLayout, _t: number): void {
  const arena = INN_INTERACTABLES.find((z) => z.zone === 'arena');
  const ax = arena?.pos.x ?? 12;
  const ay = arena?.pos.y ?? 15.9;
  hubContactShadowScreen(ctx, layout, ax, ay, 1.7, 0.5, 0.22);

  for (const angle of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
    const px = ax + Math.cos(angle) * 1.45;
    const py = ay + Math.sin(angle) * 0.85;
    drawScreenIsoBox(ctx, layout, px, py, 0.18, 0.18, 0.55, {
      top: TIMBER,
      left: TIMBER_DARK,
      right: '#4a3020',
    });
  }
  const stalls = [
    { x: 15.4, y: 15.5, w: 2.6 },
    { x: 22, y: 15.35, w: 2.4 },
    { x: 28.6, y: 15.5, w: 2.6 },
  ];
  const canopyColors = ['#c85a78', '#5a9a78', '#c89b3c'];
  stalls.forEach((s, si) => {
    hubContactShadowScreen(ctx, layout, s.x, s.y + 0.35, s.w * 0.45, 0.2, 0.22);
    for (const post of [-s.w / 2 + 0.2, s.w / 2 - 0.2]) {
      drawScreenIsoBox(ctx, layout, s.x + post, s.y - 0.15, 0.14, 0.14, 0.72, {
        top: TIMBER,
        left: TIMBER_DARK,
        right: '#4a3020',
      });
    }
    fillWorldRect(ctx, layout, s.x - s.w / 2 + 0.1, s.y - 0.92, s.w - 0.2, 0.55, canopyColors[si % 3]!);
    fillWorldRect(ctx, layout, s.x - s.w / 2 + 0.18, s.y - 0.86, s.w - 0.36, 0.08, '#f4e8ce');
    drawScreenIsoBox(ctx, layout, s.x, s.y, s.w, 0.75, 0.62, {
      top: '#d4a878',
      left: '#9a6a48',
      right: '#7a5238',
    });
    fillWorldRect(ctx, layout, s.x - s.w / 2 + 0.12, s.y + 0.62, s.w - 0.24, 0.1, TIMBER_DARK);
    if (s.x < 17) {
      fillWorldRect(ctx, layout, s.x - 0.4, s.y - 0.35, 0.8, 0.45, '#f4e8ce');
      ctx.fillStyle = '#5a3d28';
      const ppu = layout.pixelsPerUnit;
      const note = worldToPainted({ x: s.x, y: s.y - 0.12 }, layout);
      ctx.font = `${Math.max(8, ppu * 0.09)}px Cinzel, Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.fillText('QUESTS', note.x, note.y);
    }
  });
}

function drawTavernTables(ctx: CanvasRenderingContext2D, layout: PaintedLayout, t: number): void {
  const spots = [
    { x: 20.2, y: 13.2 },
    { x: 23.8, y: 13.4 },
    { x: 19.1, y: 12.5 },
  ];
  const ppu = layout.pixelsPerUnit;
  for (const s of spots) {
    hubContactShadowScreen(ctx, layout, s.x, s.y + 0.2, 0.5, 0.16, 0.26);
    for (const leg of [
      { dx: -0.34, dy: 0.22 },
      { dx: 0.34, dy: 0.22 },
      { dx: -0.34, dy: -0.18 },
      { dx: 0.34, dy: -0.18 },
    ]) {
      drawScreenIsoBox(ctx, layout, s.x + leg.dx, s.y + leg.dy, 0.16, 0.16, 0.32, {
        top: TIMBER,
        left: TIMBER_DARK,
        right: '#4a3020',
      });
    }
    drawScreenIsoBox(ctx, layout, s.x, s.y, 1.05, 0.72, 0.44, {
      top: '#d4a878',
      left: '#9a6a48',
      right: '#7a5238',
    });
    fillWorldRect(ctx, layout, s.x - 0.54, s.y - 0.36, 1.08, 0.06, '#2c1d14');
    fillWorldRect(ctx, layout, s.x - 0.54, s.y - 0.36, 0.06, 0.74, '#2c1d14');
    const mug = worldToPainted({ x: s.x - 0.18, y: s.y - 0.28 }, layout);
    ctx.fillStyle = '#f4a8c8';
    ctx.beginPath();
    ctx.arc(mug.x, mug.y, 0.1 * ppu, 0, Math.PI * 2);
    ctx.fill();
  }
  const candleOn = Math.sin(t * 2.2) > -0.2;
  if (candleOn) {
    const c = worldToPainted({ x: 20.2 + 0.22, y: 13.2 - 0.26 }, layout);
    ctx.fillStyle = '#fff2d0';
    ctx.beginPath();
    ctx.arc(c.x, c.y, 0.06 * ppu, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 180, 90, 0.45)';
    ctx.beginPath();
    ctx.arc(c.x, c.y - 0.08 * ppu, 0.12 * ppu, 0, Math.PI * 2);
    ctx.fill();
  }
}
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ARTIFACTS = process.env.QA_OUT || '/opt/cursor/artifacts/mocalocus-v0216';
export const BASE = process.env.BASE || 'http://127.0.0.1:4173/MocaLocus/';

const UA =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

export function vpFor(mode) {
  if (mode === 'desktop') return { viewport: { width: 1280, height: 720 } };
  if (mode === 'portrait') {
    return {
      viewport: { width: 412, height: 915 },
      deviceScaleFactor: 2.625,
      isMobile: true,
      hasTouch: true,
      userAgent: UA,
    };
  }
  return {
    viewport: { width: 915, height: 412 },
    deviceScaleFactor: 2.625,
    isMobile: true,
    hasTouch: true,
    userAgent: UA,
  };
}

export async function open(mode, query = '') {
  const touch = mode !== 'desktop';
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...vpFor(mode), serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e}`));
  const url = BASE + query + (query ? '&' : '?') + 'cb=' + Date.now();
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__RWU__);
  await page.waitForTimeout(500);
  const sleep = (ms) => page.waitForTimeout(ms);
  const G = () =>
    page.evaluate(() => {
      const g = window.__RWU__;
      const s = g.state;
      return {
        phase: g.phase,
        version: s.version,
        hero: { x: g.hero.x, y: g.hero.y, hp: g.hero.hp, maxHp: g.hero.maxHp },
        boss: {
          state: s.boss.state,
          x: s.boss.x,
          y: s.boss.y,
          hp: s.boss.hp,
          maxHp: s.boss.maxHp,
          qDir: s.boss.quickSweepDir,
          qT: s.boss.quickSweepPhaseT,
        },
        stats: { ...s.stats },
        spreadSweepFailLog: s.stats.spreadSweepFailLog?.map((e) => ({ ...e })) ?? [],
        spreadDodgeRate:
          s.stats.spreadSweepThreats > 0
            ? s.stats.spreadSweepAvoided / s.stats.spreadSweepThreats
            : null,
        log: s.quickSweepLog.map((e) => ({ ...e })),
        comps: g.companions.map((c) => ({ id: c.id, hp: c.hp, ko: c.ko })),
        elapsed: s.elapsed,
      };
    });
  const tap = async (x, y) => {
    if (!touch) await page.mouse.click(x, y);
    else await page.touchscreen.tap(x, y);
  };
  const ctr = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
  let cdp = null;
  let stickDown = false;
  const held = new Set();
  const KEY = { left: 'a', right: 'd', up: 'w', down: 's' };
  const VEC = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  async function stick(dx, dy) {
    const q = await page.evaluate(() => window.__RWU__.layout.touchControls);
    if (!cdp) cdp = await ctx.newCDPSession(page);
    if (!stickDown) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: q.stickCenterX, y: q.stickCenterY, id: 1 }],
      });
      stickDown = true;
    }
    const r = q.stickOuterRadius * 0.9;
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: q.stickCenterX + dx * r, y: q.stickCenterY + dy * r, id: 1 }],
    });
  }
  async function stickOff() {
    if (stickDown && cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      stickDown = false;
    }
  }
  async function holdDir(dirs) {
    let dx = 0;
    let dy = 0;
    for (const d of dirs) {
      dx += VEC[d][0];
      dy += VEC[d][1];
    }
    if (touch) {
      if (dx || dy) {
        const n = Math.hypot(dx, dy);
        await stick(dx / n, dy / n);
      } else await stickOff();
    } else {
      for (const d of Object.keys(KEY)) {
        const want = dirs.includes(d);
        if (want && !held.has(d)) {
          await page.keyboard.down(KEY[d]);
          held.add(d);
        }
        if (!want && held.has(d)) {
          await page.keyboard.up(KEY[d]);
          held.delete(d);
        }
      }
    }
  }
  async function releaseAll() {
    await holdDir([]);
  }
  async function attack() {
    if (!touch) await page.keyboard.press('j');
    else {
      const q = await page.evaluate(() => window.__RWU__.layout.touchControls.attackBtn);
      await page.touchscreen.tap(q.x + q.w / 2, q.y + q.h / 2);
    }
  }
  async function start() {
    const q = await page.evaluate(() => window.__RWU__.layout.splashPlay);
    await tap(q.x + q.w / 2, q.y + q.h / 2);
    await page.waitForFunction(() => ['playing', 'intro'].includes(window.__RWU__.phase), null, {
      timeout: 8000,
    });
    await sleep(900);
  }
  async function close() {
    await releaseAll();
    await ctx.close();
    await browser.close();
  }
  return { browser, ctx, page, errors, touch, mode, sleep, G, tap, holdDir, releaseAll, attack, start, close, ARTIFACTS };
}
/** 20s imp cycle count at pinned QA positions. */
import { open } from '../qa-v0216/lib.mjs';

const mode = process.argv[2] || 'desktop';
const scenario = process.argv[3] || 'livecorner';

const SETUPS = {
  livecorner: {
    hero: { x: 54, y: 378.3 },
    imps: [[49, 391]],
    bossOff: true,
  },
  blcorner: {
    hero: { x: 154, y: 348 },
    imps: [[198, 348]],
    boss: { x: 500, y: 200 },
  },
  topleft: {
    hero: { x: 54, y: 114 },
    companions: [
      [400, 380],
      [440, 380],
      [480, 380],
    ],
    imps: null,
    boss: { x: 500, y: 200 },
  },
};

const sc = SETUPS[scenario];
if (!sc) throw new Error('unknown scenario ' + scenario);

const h = await open(mode, '?autoplay=1');
const { page, sleep, close, errors } = h;
try {
  const startBtn = await page.evaluate(() => window.__RWU__.layout.splashPlay);
  if (mode === 'desktop') {
    await page.mouse.click(startBtn.x + startBtn.w / 2, startBtn.y + startBtn.h / 2);
  } else {
    await page.touchscreen.tap(startBtn.x + startBtn.w / 2, startBtn.y + startBtn.h / 2);
  }
  await page.waitForFunction(() => ['playing', 'intro'].includes(window.__RWU__.phase));
  await sleep(400);
  await page.evaluate(
    ({ sc, scenarioName }) => {
      const s = window.__RWU__.state;
      s.phase = 'playing';
      s.paused = false;
      s.introTimer = 0;
      s.boss.alive = !sc.bossOff;
      s.boss.state = 'chase';
      if (sc.boss) {
        s.boss.x = sc.boss.x;
        s.boss.y = sc.boss.y;
      } else {
        s.boss.hp = 0;
      }
      s.nextWindupAt = sc.boss ? 1e6 : 1e6;
      s.nextQuickSweepAt = 1e6;
      s.hero.x = sc.hero.x;
      s.hero.y = sc.hero.y;
      s.hero.vx = 0;
      s.hero.vy = 0;
      for (const c of s.companions) {
        c.ko = true;
        c.hp = 0;
        c.stance = 'hold';
        c.queuedStance = null;
      }
      if (sc.companions) {
        s.companions.forEach((c, i) => {
          const p = sc.companions[i];
          if (!p) return;
          c.ko = false;
          c.alive = true;
          c.hp = c.maxHp;
          c.stance = 'hold';
          c.x = p[0];
          c.y = p[1];
          c.holdAnchorX = p[0];
          c.holdAnchorY = p[1];
        });
      }
      if (sc.imps) {
        const pin = sc.imps[0];
        s.imps.forEach((imp, i) => {
          if (i > 0) {
            imp.alive = false;
            imp.hp = 0;
            return;
          }
          imp.alive = true;
          imp.hp = imp.maxHp;
          imp.x = pin[0];
          imp.y = pin[1];
          imp.aiPhase = 'approach';
          imp.approachStuckFrames = 0;
        });
      } else {
        s.imps.forEach((imp) => {
          imp.alive = true;
          imp.hp = imp.maxHp;
          imp.aiPhase = 'approach';
          imp.approachStuckFrames = 0;
        });
      }
      window.__C0 = s.imps.map((i) => i.aiPhase);
      window.__CC = s.imps.map(() => 0);
      window.__REV = s.imps.map(() => 0);
      window.__TAG = scenarioName;
    },
    { sc, scenarioName: scenario },
  );

  const t0 = Date.now();
  while (Date.now() - t0 < 20_000) {
    await page.evaluate(() => {
      const s = window.__RWU__.state;
      s.imps.forEach((imp, k) => {
        const prev = window.__C0[k];
        if (imp.aiPhase === 'lunge' && prev !== 'lunge') window.__CC[k]++;
        if (imp.aiPhase !== prev) window.__REV[k]++;
        window.__C0[k] = imp.aiPhase;
      });
    });
    await sleep(50);
  }

  const R = await page.evaluate(() => {
    const s = window.__RWU__.state;
    return {
      tag: window.__TAG,
      cycles: window.__CC,
      reversals: window.__REV,
      imps: s.imps.map((i) => ({
        x: +i.x.toFixed(1),
        y: +i.y.toFixed(1),
        phase: i.aiPhase,
        hp: i.hp,
      })),
      hero: { x: +s.hero.x.toFixed(1), y: +s.hero.y.toFixed(1) },
      version: s.version,
    };
  });
  R.mode = mode;
  R.scenario = scenario;
  R.errors = errors;
  console.log('RESULT ' + JSON.stringify(R));
} finally {
  await close();
}
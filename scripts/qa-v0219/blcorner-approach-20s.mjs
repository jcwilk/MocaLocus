/** Full 3-imp bottom-left corner: cycles + longest approach segment per imp (browser). */
import { open } from '../qa-v0216/lib.mjs';

const mode = process.argv[2] || 'landscape';

const h = await open(mode, '?autoplay=1');
const { page, sleep, close, errors } = h;
try {
  const startBtn = await page.evaluate(() => window.__RWU__.layout.splashPlay);
  const cx = startBtn.x + startBtn.w / 2;
  const cy = startBtn.y + startBtn.h / 2;
  if (mode === 'desktop') await page.mouse.click(cx, cy);
  else await page.touchscreen.tap(cx, cy);
  await page.waitForFunction(() => ['playing', 'intro'].includes(window.__RWU__.phase));
  await sleep(300);

  await page.evaluate(() => {
    const s = window.__RWU__.state;
    s.phase = 'playing';
    s.paused = false;
    s.introTimer = 0;
    s.boss.alive = true;
    s.boss.state = 'chase';
    s.boss.x = 500;
    s.boss.y = 200;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    s.hero.x = 154;
    s.hero.y = 348;
    s.hero.vx = 0;
    s.hero.vy = 0;
    for (const c of s.companions) {
      c.ko = true;
      c.hp = 0;
    }
    s.imps.forEach((imp) => {
      imp.alive = true;
      imp.hp = imp.maxHp;
      imp.aiPhase = 'approach';
      imp.approachStuckFrames = 0;
    });
    window.__C0 = s.imps.map((i) => i.aiPhase);
    window.__CC = s.imps.map(() => 0);
    window.__AP = s.imps.map(() => ({ in: false, start: 0, max: 0, skipFirst: true }));
  });

  const t0 = Date.now();
  while (Date.now() - t0 < 20_000) {
    await page.evaluate(() => {
      const s = window.__RWU__.state;
      const t = s.elapsed;
      s.imps.forEach((imp, k) => {
        const prev = window.__C0[k];
        if (imp.aiPhase === 'lunge' && prev !== 'lunge') window.__CC[k]++;
        const ap = window.__AP[k];
        const nowAp = imp.aiPhase === 'approach';
        if (nowAp && !ap.in) {
          ap.in = true;
          ap.start = t;
        }
        if (!nowAp && ap.in) {
          const seg = t - ap.start;
          if (!ap.skipFirst && seg > ap.max) ap.max = seg;
          if (ap.skipFirst) ap.skipFirst = false;
          ap.in = false;
        }
        window.__C0[k] = imp.aiPhase;
      });
    });
    await sleep(50);
  }

  const R = await page.evaluate(() => {
    const s = window.__RWU__.state;
    window.__AP.forEach((ap, k) => {
      if (ap.in && !ap.skipFirst) {
        const seg = s.elapsed - ap.start;
        if (seg > ap.max) ap.max = seg;
      }
    });
    return {
      cycles: window.__CC,
      maxLaterApproach: window.__AP.map((a) => +a.max.toFixed(2)),
      imps: s.imps.map((i) => ({ x: +i.x.toFixed(1), y: +i.y.toFixed(1), phase: i.aiPhase })),
      version: s.version,
    };
  });
  console.log(
    'RESULT ' +
      JSON.stringify({ ...R, mode, errors }),
  );
} finally {
  await close();
}
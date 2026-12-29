/** QA report219 boss stall: landscape hero behind obstacle with imps. */
import { open } from '../qa-v0216/lib.mjs';

const mode = process.argv[2] || 'landscape';
const runs = Number(process.argv[3] || 3);

const h = await open(mode, '?autoplay=1');
const { page, sleep, close, errors } = h;
const results = [];
try {
  const startBtn = await page.evaluate(() => window.__RWU__.layout.splashPlay);
  const cx = startBtn.x + startBtn.w / 2;
  const cy = startBtn.y + startBtn.h / 2;
  if (mode === 'desktop') await page.mouse.click(cx, cy);
  else await page.touchscreen.tap(cx, cy);
  await page.waitForFunction(() => ['playing', 'intro'].includes(window.__RWU__.phase));
  await sleep(400);

  for (let r = 0; r < runs; r++) {
    await page.evaluate(() => {
      const s = window.__RWU__.state;
      s.phase = 'playing';
      s.paused = false;
      s.introTimer = 0;
      s.boss.alive = true;
      s.boss.state = 'chase';
      s.boss.hp = 800;
      s.boss.x = 220;
      s.boss.y = 366;
      s.nextWindupAt = 1e6;
      s.nextQuickSweepAt = 1e6;
      s.hero.x = 96;
      s.hero.y = 386;
      s.hero.vx = 0;
      s.hero.vy = 0;
      for (const c of s.companions) {
        c.ko = true;
        c.hp = 0;
      }
      s.imps.forEach((imp, i) => {
        imp.alive = true;
        imp.hp = imp.maxHp;
        imp.x = 150 + i * 40;
        imp.y = 360 - i * 8;
      });
    });

    let maxStill = 0;
    let stillSince = -1;
    const t0 = Date.now();
  const samples = [];
    while (Date.now() - t0 < 12_000) {
      const snap = await page.evaluate(() => {
        const s = window.__RWU__.state;
        const b = s.boss;
        const h = s.hero;
        const slamR = 118;
        const outOfSlam =
          Math.hypot(b.x - h.x, b.y + 28 - h.y) > slamR + 4;
        let overlap = false;
        for (const o of s.obstacles) {
          const dx = Math.max(o.x - (b.x + b.bodyR), 0, b.x - b.bodyR - (o.x + o.w));
          const dy = Math.max(o.y - (b.y + b.bodyR), 0, b.y - b.bodyR - (o.y + o.h));
          if (dx < 1e-6 && dy < 1e-6) overlap = true;
        }
        return {
          bx: +b.x.toFixed(1),
          by: +b.y.toFixed(1),
          overlap,
          outOfSlam,
          elapsed: +s.elapsed.toFixed(2),
        };
      });
      samples.push(snap);
      await sleep(50);
    }
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1];
      const b = samples[i];
      const moved = Math.hypot(b.bx - a.bx, b.by - a.by);
      const t = b.elapsed;
      if (moved < 0.25 && b.outOfSlam) {
        if (stillSince < 0) stillSince = t;
        maxStill = Math.max(maxStill, t - stillSince);
      } else {
        stillSince = -1;
      }
    }
    results.push({ run: r + 1, maxStill: +maxStill.toFixed(2), last: samples.at(-1) });
  }
  console.log(JSON.stringify({ mode, runs, results, version: await page.evaluate(() => window.__RWU__.state.version), errors }, null, 2));
} finally {
  await close();
}
/** Boss at QA stuck-in-obstacle position: nudge free + damage after full chops. */
import { open } from '../qa-v0216/lib.mjs';

const mode = process.argv[2] || 'desktop';
const runs = Number(process.argv[3] || 1);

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
  await sleep(300);

  for (let r = 0; r < runs; r++) {
    await page.evaluate(() => {
      const s = window.__RWU__.state;
      s.phase = 'playing';
      s.paused = false;
      s.introTimer = 0;
      s.boss.alive = true;
      s.boss.state = 'chase';
      s.boss.hp = 400;
      s.boss.x = 597;
      s.boss.y = 325;
      s.nextWindupAt = 1e6;
      s.nextQuickSweepAt = 1e6;
      for (const c of s.companions) {
        c.ko = true;
        c.hp = 0;
      }
      for (const imp of s.imps) {
        imp.alive = false;
        imp.hp = 0;
      }
      s.hero.x = 520;
      s.hero.y = 325;
      s.hero.facing = 'left';
      s.hero.recharge = s.hero.rechargeMax;
      window.__BOSS_OVERLAP = null;
      for (const o of s.obstacles) {
        const dx = Math.max(o.x - (s.boss.x + s.boss.bodyR), 0, s.boss.x - s.boss.bodyR - (o.x + o.w));
        const dy = Math.max(o.y - (s.boss.y + s.boss.bodyR), 0, s.boss.y - s.boss.bodyR - (o.y + o.h));
        if (dx < 1e-6 && dy < 1e-6) window.__BOSS_OVERLAP = true;
      }
    });
    const setup = await page.evaluate(() => ({
      overlap: window.__BOSS_OVERLAP,
      hp: window.__RWU__.state.boss.hp,
      bx: window.__RWU__.state.boss.x,
      by: window.__RWU__.state.boss.y,
    }));
    let hits = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < 12_000 && hits < 3) {
      const keys = mode === 'desktop' ? ['KeyJ'] : null;
      if (keys) {
        await page.keyboard.down('KeyJ');
        await sleep(80);
        await page.keyboard.up('KeyJ');
      } else {
        const atk = await page.evaluate(() => window.__RWU__.layout.attackBtn);
        await page.touchscreen.tap(atk.x + atk.w / 2, atk.y + atk.h / 2);
      }
      await sleep(1200);
      const snap = await page.evaluate(() => ({
        hp: window.__RWU__.state.boss.hp,
        overlap: (() => {
          const s = window.__RWU__.state;
          const b = s.boss;
          for (const o of s.obstacles) {
            const dx = Math.max(o.x - (b.x + b.bodyR), 0, b.x - b.bodyR - (o.x + o.w));
            const dy = Math.max(o.y - (b.y + b.bodyR), 0, b.y - b.bodyR - (o.y + o.h));
            if (dx < 1e-6 && dy < 1e-6) return true;
          }
          return false;
        })(),
      }));
      if (snap.hp < 400) hits += 1;
      if (snap.overlap && Date.now() - t0 > 3000) break;
    }
    const end = await page.evaluate(() => {
      const s = window.__RWU__.state;
      const b = s.boss;
      let overlap = false;
      for (const o of s.obstacles) {
        const dx = Math.max(o.x - (b.x + b.bodyR), 0, b.x - b.bodyR - (o.x + o.w));
        const dy = Math.max(o.y - (b.y + b.bodyR), 0, b.y - b.bodyR - (o.y + o.h));
        if (dx < 1e-6 && dy < 1e-6) overlap = true;
      }
      return { hp: b.hp, overlap, x: b.x, y: b.y, hitsOk: b.hp < 400 };
    });
    results.push({ run: r + 1, setup, end, hits });
    await sleep(200);
  }
  console.log(JSON.stringify({ mode, runs, results, errors }, null, 2));
} finally {
  await close();
}
import path from 'node:path';
import { ARTIFACTS, open } from './lib.mjs';

const OUT = path.join(ARTIFACTS, '216b');
const mode = process.argv[2] || 'desktop';
const h = await open(mode, '');
const { page, sleep } = h;
const R = { mode, contact: null };
try {
  await h.start();
  await page.evaluate(() => {
    const s = window.__RWU__.state;
    s.companions.forEach((c) => {
      c.ko = true;
      c.hp = 0;
    });
    s.boss.x = 900;
    s.boss.y = 110;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    const M = (window.__C = { lunges: [], cur: {}, hits: [], minD: {} });
    function hook(o, k, fn) {
      let v = o[k];
      Object.defineProperty(o, k, {
        configurable: true,
        enumerable: true,
        get() {
          return v;
        },
        set(n) {
          const a = v;
          v = n;
          fn(a, n);
        },
      });
    }
    for (const im of s.imps) {
      M.cur[im.id] = null;
      hook(im, 'aiPhase', (a, n) => {
        if (n === 'lunge') {
          M.cur[im.id] = {
            id: im.id,
            t: +s.elapsed.toFixed(2),
            minD: 999,
            hit: false,
            target: im.targetId,
          };
        }
        if (a === 'lunge' && M.cur[im.id]) {
          M.lunges.push(M.cur[im.id]);
          M.cur[im.id] = null;
        }
      });
    }
    hook(s.hero, 'hp', (a, n) => {
      if (n < a) {
        M.hits.push({ t: +s.elapsed.toFixed(2), dmg: a - n });
        for (const k in M.cur) if (M.cur[k]) M.cur[k].hit = true;
      }
    });
    const f = () => {
      for (const im of s.imps) {
        const c = M.cur[im.id];
        if (c && im.aiPhase === 'lunge') {
          c.minD = Math.min(c.minD, Math.hypot(im.x - s.hero.x, im.y - s.hero.y));
        }
      }
      s.boss.x = 900;
      s.boss.y = 110;
      if (s.hero.hp < 60) s.hero.hp = 160;
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  await sleep(20_000);
  R.contact = await page.evaluate(() => {
    const M = window.__C;
    return {
      lunges: M.lunges.map((l) => ({ ...l, minD: +l.minD.toFixed(1) })),
      hits: M.hits,
      heroHp: window.__RWU__.state.hero.hp,
      contactHits: M.lunges.filter((l) => l.minD < 25).length,
      lungesWithHit: M.lunges.filter((l) => l.hit).length,
    };
  });
  R.errors = h.errors;
  console.log('RESULT ' + JSON.stringify(R));
} finally {
  await h.close();
}
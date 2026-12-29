/** Browser: 12 swings at live portrait corner; expect imp damage. */
import { open } from '../qa-v0216/lib216b.mjs';

const mode = process.argv[2] || 'portrait';
const h = await open(mode, '');
const { page, sleep, attack, releaseAll } = h;
try {
  await h.start();
  await page.evaluate(() => {
    const s = window.__RWU__.state;
    s.phase = 'playing';
    s.boss.alive = false;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    for (const imp of s.imps) imp.alive = imp.id === 'imp0';
    const imp = s.imps[0];
    s.hero.x = 54;
    s.hero.y = 378.3;
    imp.x = 49;
    imp.y = 391;
    imp.hp = 55;
    imp.aiPhase = 'approach';
    s.hero.recharge = s.hero.rechargeMax;
    s.hero.swingActive = false;
    s.hero.facing = 'left';
    window.__CHOP0 = imp.hp;
    window.__HITS = 0;
  });

  let swings = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 18_000 && swings < 12) {
    const snap = await page.evaluate(() => {
      const s = window.__RWU__.state;
      const imp = s.imps[0];
      return { hp: imp.hp, swing: s.hero.swingActive, rc: s.hero.recharge, rcm: s.hero.rechargeMax };
    });
    if (snap.hp < 55 && snap.hp > 0) {
      await page.evaluate(() => {
        window.__HITS = (window.__HITS || 0) + 1;
      });
    }
    if (!snap.swing && snap.rc >= snap.rcm * 0.98) {
      await attack();
      swings++;
      await sleep(320);
    } else {
      await releaseAll();
      await sleep(40);
    }
  }

  const R = await page.evaluate(() => {
    const imp = window.__RWU__.state.imps[0];
    return {
      hp0: window.__CHOP0,
      hp: imp.hp,
      damage: window.__CHOP0 - imp.hp,
      hits: window.__HITS,
      version: window.__RWU__.state.version,
    };
  });
  R.mode = mode;
  R.swings = swings;
  R.errors = h.errors;
  console.log('RESULT ' + JSON.stringify(R));
} finally {
  await h.close();
}
import { open } from '../qa-v0216/lib.mjs';

const mode = process.argv[2] || 'portrait';
const h = await open(mode, '');
const { page, sleep } = h;
try {
  await h.start();
  await page.evaluate(() => {
    const s = window.__RWU__.state;
    s.phase = 'playing';
    s.boss.alive = false;
    s.nextWindupAt = 1e6;
    s.nextQuickSweepAt = 1e6;
    for (const imp of s.imps) {
      imp.alive = imp.id === 'imp0';
    }
    const imp = s.imps[0];
    s.hero.x = 400;
    s.hero.y = 300;
    imp.x = s.hero.x + s.hero.bodyR + imp.bodyR - 2;
    imp.y = s.hero.y;
    imp.hp = 40;
    imp.aiPhase = 'recharge';
    s.hero.recharge = s.hero.rechargeMax;
    window.__CHOP = { hp0: imp.hp };
  });
  if (mode !== 'desktop') await page.keyboard.press('j').catch(() => {});
  else await page.keyboard.press('j');
  await sleep(800);
  const R = await page.evaluate(() => {
    const imp = window.__RWU__.state.imps[0];
    return { hp: imp.hp, hp0: window.__CHOP.hp0, hit: imp.hp < window.__CHOP.hp0 };
  });
  R.mode = mode;
  R.errors = h.errors;
  console.log('RESULT ' + JSON.stringify(R));
} finally {
  await h.close();
}
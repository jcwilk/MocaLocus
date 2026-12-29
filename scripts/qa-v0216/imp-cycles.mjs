import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS, BASE, open } from './lib.mjs';

const HOLD_MS = 20_000;

const SCENARIOS = [
  { name: 'natural', hero: null },
  { name: 'top-left', hero: { x: 80, y: 140 } },
  { name: 'bottom-right', hero: { x: 880, y: 380 } },
  { name: 'obstacle', hero: { x: 145, y: 322 }, boss: { x: 900, y: 110 }, companions: [[90, 160], [140, 160], [190, 160]] },
];

async function runViewport(mode) {
  const rows = [];
  const errors = [];
  for (const sc of SCENARIOS) {
    const { page, browser, sleep, close } = await open(mode, '?autoplay=1');
    try {
      await page.evaluate(
        ({ boss, hero, scName, companionPos }) => {
          const s = window.__RWU__.state;
          s.phase = 'playing';
          s.paused = false;
          s.introTimer = 0;
          s.boss.alive = true;
          s.boss.state = 'chase';
          s.boss.x = boss.x;
          s.boss.y = boss.y;
          s.nextWindupAt = scName === 'obstacle' ? 1e6 : 500;
          s.nextQuickSweepAt = scName === 'obstacle' ? 1e6 : 500;
          for (const c of s.companions) {
            c.stance = 'hold';
            c.queuedStance = null;
          }
          s.hero.vx = 0;
          s.hero.vy = 0;
          if (hero) {
            s.hero.x = hero.x;
            s.hero.y = hero.y;
          }
          if (companionPos) {
            s.companions.forEach((c, i) => {
              const p = companionPos[i];
              if (!p) return;
              c.x = p[0];
              c.y = p[1];
              c.holdAnchorX = p[0];
              c.holdAnchorY = p[1];
            });
          }
          const W = 960;
          const GY = 400;
          s.imps.forEach((imp, i) => {
            imp.alive = true;
            imp.hp = imp.maxHp;
            imp.x = W * 0.28 + (i % 2) * W * 0.44;
            imp.y = GY - 70 - Math.floor(i / 2) * 36;
            imp.aiPhase = 'approach';
            imp.charging = false;
            imp.chargeTimer = 0;
            imp.animFrame = 0;
            imp.animKind = 'idle';
            imp.lungeCooldown = 0.8 + i * 0.2;
            imp.rechargeTimer = 0.2 + (i % 3) * 0.15;
            imp.retreatTimeLeft = 0;
            imp.approachStuckFrames = 0;
            imp.lungeDirLocked = false;
          });
          window.__impCyclePrev = s.imps.map((i) => i.aiPhase);
          window.__impCycleCounts = s.imps.map(() => 0);
          window.__impCycleTag = scName;
        },
        {
          boss: sc.boss ?? { x: 160, y: 220 },
          hero: sc.hero,
          scName: sc.name,
          companionPos: sc.companions ?? null,
        },
      );

      const t0 = Date.now();
      while (Date.now() - t0 < HOLD_MS) {
        await page.evaluate(() => {
          const s = window.__RWU__.state;
          const prev = window.__impCyclePrev;
          const counts = window.__impCycleCounts;
          for (let i = 0; i < s.imps.length; i++) {
            const imp = s.imps[i];
            if (prev[i] === 'retreat' && imp.aiPhase === 'recharge') counts[i] += 1;
            prev[i] = imp.aiPhase;
          }
        });
        await sleep(50);
      }

      const snap = await page.evaluate(() => {
        const s = window.__RWU__.state;
        const hero = { x: s.hero.x, y: s.hero.y };
        return {
          counts: window.__impCycleCounts,
          imps: s.imps.map((i) => ({
            id: i.id,
            phase: i.aiPhase,
            x: i.x,
            y: i.y,
            dHero: Math.hypot(i.x - hero.x, i.y - hero.y),
          })),
        };
      });
      rows.push({ scenario: sc.name, ...snap });
    } finally {
      await close();
    }
  }
  return { mode, rows, errors };
}

async function main() {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  const out = [];
  for (const mode of ['desktop', 'portrait', 'landscape']) {
    out.push(await runViewport(mode));
  }
  const report = { base: BASE, at: new Date().toISOString(), viewports: out };
  fs.writeFileSync(path.join(ARTIFACTS, 'imp-cycles-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
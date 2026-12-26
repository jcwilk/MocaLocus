import { chromium } from 'playwright';
import { preview } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const outDir = path.join(root, 'screenshots');

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const previewServer = await preview({
    root,
    base: '/MocaLocus/',
    configFile: path.join(root, 'vite.config.ts'),
    preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  });
  const origin = previewServer.resolvedUrls?.local[0]?.replace(/\/$/, '') ?? 'http://127.0.0.1:4173';
  const baseUrl = `${origin}/MocaLocus/`;

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const consoleErrors = [];
  const failedAssets = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('requestfailed', (req) => failedAssets.push(req.url()));

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__MOCALOCUS__);
  await page.waitForFunction(() => window.__MOCALOCUS__.assetsReady === true, { timeout: 30000 });
  await page.waitForTimeout(400);

  const shots = [
    {
      file: 'v03-01-inn-scrolling-hall.png',
      setup: async () => {
        await page.evaluate(() => {
          localStorage.clear();
          window.__MOCALOCUS__.screenshotInnHall();
          window.__MOCALOCUS__.render();
        });
        await page.waitForTimeout(600);
      },
    },
    {
      file: 'v03-02-quest-board.png',
      setup: async () => {
        await page.evaluate(() => {
          window.__MOCALOCUS__.screenshotQuestBoard();
          window.__MOCALOCUS__.render();
        });
        await page.waitForTimeout(600);
      },
    },
    {
      file: 'v03-03-quest-accept-keyboard.png',
      setup: async () => {
        await page.evaluate(() => {
          window.__MOCALOCUS__.screenshotQuestBoard();
          window.__MOCALOCUS__.render();
        });
        await page.keyboard.press('2');
        await page.evaluate(() => window.__MOCALOCUS__.tick(0.016));
        await page.evaluate(() => window.__MOCALOCUS__.render());
        await page.waitForTimeout(400);
      },
    },
    {
      file: 'v03-04-combat-paused-hud.png',
      setup: async () => {
        await page.evaluate(() => {
          window.__MOCALOCUS__.screenshotWildsCombat();
          window.__MOCALOCUS__.render();
        });
        await page.waitForTimeout(600);
      },
    },
    {
      file: 'v03-05-personal-conflict-dialogue.png',
      setup: async () => {
        await page.evaluate(() => {
          window.__MOCALOCUS__.screenshotConflict();
          window.__MOCALOCUS__.render();
        });
        await page.waitForTimeout(600);
      },
    },
    {
      file: 'v03-06-character-sheet.png',
      setup: async () => {
        await page.evaluate(() => {
          window.__MOCALOCUS__.screenshotCharacterPanel();
          window.__MOCALOCUS__.render();
        });
        await page.waitForTimeout(600);
      },
    },
    {
      file: 'v03-07-socket-swapper.png',
      setup: async () => {
        await page.evaluate(() => {
          window.__MOCALOCUS__.screenshotSocketSwapper();
          window.__MOCALOCUS__.render();
        });
        await page.waitForTimeout(600);
      },
    },
  ];

  const artifactsDir = '/opt/cursor/artifacts';
  fs.mkdirSync(artifactsDir, { recursive: true });

  for (const shot of shots) {
    await shot.setup();
    const repoPath = path.join(outDir, shot.file);
    const artPath = path.join(artifactsDir, shot.file);
    await page.screenshot({ path: repoPath, type: 'png' });
    fs.copyFileSync(repoPath, artPath);
    console.log('Wrote', shot.file);
  }

  await page.evaluate(() => {
    window.__MOCALOCUS__.screenshotQuestBoard();
    window.__MOCALOCUS__.render();
  });
  const acceptBtn = await page.evaluate(() => {
    const game = window.__MOCALOCUS__;
    const btn = game.uiRegions.find((r) => r.id === 'quest_accept_1');
    return btn ? { x: btn.x + btn.w / 2, y: btn.y + btn.h / 2 } : null;
  });
  await page.evaluate(() => {
    window.__MOCALOCUS__.screenshotSocketSwapper();
    window.__MOCALOCUS__.render();
  });
  const dmgBefore = await page.evaluate(() =>
    window.__MOCALOCUS__.player.magicItem.gemSlots[1]?.id ?? 'empty',
  );
  await page.evaluate(() => {
    const g = window.__MOCALOCUS__;
    g.pendingSwapGemId = 'topaz';
    g.socketSelectedGem = 1;
    g.performSocketSwapIn();
  });
  const gemAfter = await page.evaluate(
    () => window.__MOCALOCUS__.player.magicItem.gemSlots[1]?.id,
  );
  if (gemAfter !== 'topaz') {
    console.error('Socket swap failed', { dmgBefore, gemAfter });
    process.exitCode = 1;
  }

  if (acceptBtn) {
    await page.mouse.click(acceptBtn.x, acceptBtn.y);
    await page.evaluate(() => {
      window.__MOCALOCUS__.tick(0.016);
      window.__MOCALOCUS__.render();
    });
    const accepted = await page.evaluate(
      () => window.__MOCALOCUS__.quests.find((q) => q.id === 'q_conflict')?.active === true,
    );
    if (!accepted) {
      console.error('Quest accept click failed');
      process.exitCode = 1;
    }
    await page.screenshot({
      path: path.join(artifactsDir, 'v03-08-quest-accept-click.png'),
      type: 'png',
    });
    console.log('Wrote v03-08-quest-accept-click.png');
  }

  if (consoleErrors.length) {
    console.error('Console errors:', consoleErrors);
    process.exitCode = 1;
  }
  if (failedAssets.length) {
    console.error('Failed requests:', failedAssets);
    process.exitCode = 1;
  }

  await browser.close();
  await previewServer.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
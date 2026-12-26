import { chromium, devices } from 'playwright';
import { preview } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const artifactsDir = '/opt/cursor/artifacts';
fs.mkdirSync(artifactsDir, { recursive: true });

async function bootPage(browser, viewport, touch) {
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    isMobile: touch,
    userAgent: touch
      ? devices['Pixel 5'].userAgent
      : 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
  });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  return { context, page, consoleErrors, pageErrors };
}

async function startPreview() {
  const previewServer = await preview({
    root,
    base: '/MocaLocus/',
    configFile: path.join(root, 'vite.config.ts'),
    preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  });
  const origin = previewServer.resolvedUrls?.local[0]?.replace(/\/$/, '') ?? 'http://127.0.0.1:4173';
  return { baseUrl: `${origin}/MocaLocus/`, close: () => previewServer.close() };
}

async function main() {
  const { baseUrl, close } = await startPreview();
  const browser = await chromium.launch();
  let failed = false;

  const assertClean = (label, consoleErrors, pageErrors) => {
    if (consoleErrors.length || pageErrors.length) {
      console.error(`${label} errors:`, { consoleErrors, pageErrors });
      failed = true;
    }
  };

  // 1) Desktop 1280x720
  {
    const { context, page, consoleErrors, pageErrors } = await bootPage(
      browser,
      { width: 1280, height: 720 },
      false,
    );
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__MOCALOCUS__);
    await page.waitForFunction(() => window.__MOCALOCUS__.assetsReady === true, { timeout: 30000 });
    await page.evaluate(() => {
      localStorage.clear();
      window.__MOCALOCUS__.bootstrapDemoSave();
      window.__MOCALOCUS__.render();
    });
    await page.keyboard.down('d');
    await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      g.tick(0.2);
      g.render();
    });
    const xBefore = await page.evaluate(() => window.__MOCALOCUS__.innPlayerPos.x);
    await page.keyboard.up('d');
    const xAfter = await page.evaluate(() => window.__MOCALOCUS__.innPlayerPos.x);
    if (xAfter <= xBefore) {
      console.error('Desktop keyboard move did not change player position', { xBefore, xAfter });
      failed = true;
    }
    await page.screenshot({
      path: path.join(artifactsDir, 'v033-test-desktop-1280x720.png'),
      type: 'png',
    });

    await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      g.bootstrapDemoSave();
      g.scene = 'inn';
      g.overlay = null;
    });
    const hubCams = [
      { x: 22, y: 12, file: 'v033-hub-start-1280x720.png' },
      { x: 14, y: 12, file: 'v033-hub-walked-west-1280x720.png' },
      { x: 32, y: 12, file: 'v033-hub-walked-east-1280x720.png' },
    ];
    for (const cam of hubCams) {
      await page.evaluate((c) => {
        const g = window.__MOCALOCUS__;
        g.innCam = { x: c.x, y: c.y };
        g.innPlayerPos = { x: c.x, y: 12 };
        g.render();
      }, cam);
      await page.screenshot({ path: path.join(artifactsDir, cam.file), type: 'png' });
    }
    const hubLock = await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      const west = { x: 14, y: 12 };
      const east = { x: 32, y: 12 };
      const start = { x: 22, y: 12 };
      const driftWE = g.hubMarkerRelativeDriftPx(west, east);
      const driftStartEast = g.hubMarkerRelativeDriftPx(start, east);
      const dcDelta = g.hubWorldScreenDelta({ x: 22, y: 12 }, west, east);
      const expectedDx = -(east.x - west.x) * 44;
      return { driftWE, driftStartEast, dcDelta, expectedDx };
    });
    if (hubLock.driftWE > 0.001 || hubLock.driftStartEast > 0.001) {
      console.error('Inn hub ring/background relative drift detected (px)', hubLock);
      failed = true;
    }
    if (Math.abs(hubLock.dcDelta.x - hubLock.expectedDx) > 0.01) {
      console.error('Dance-floor screen delta does not match scaled world offset', hubLock);
      failed = true;
    }

    assertClean('desktop', consoleErrors, pageErrors);
    await context.close();
  }

  // Helper for mobile scenarios
  async function mobileScenario(name, viewport, shotFile, run) {
    const { context, page, consoleErrors, pageErrors } = await bootPage(browser, viewport, true);
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__MOCALOCUS__);
    await page.waitForFunction(() => window.__MOCALOCUS__.assetsReady === true, { timeout: 30000 });
    await page.evaluate(() => localStorage.clear());
    await run(page);
    await page.screenshot({ path: path.join(artifactsDir, shotFile), type: 'png' });
    assertClean(name, consoleErrors, pageErrors);
    await context.close();
  }

  // 2) Android portrait tap-to-walk, quest board, combat pause
  await mobileScenario('android-portrait', { width: 412, height: 915 }, 'v033-test-android-portrait-412x915.png', async (page) => {
    await page.evaluate(() => {
      window.__MOCALOCUS__.bootstrapDemoSave();
      window.__MOCALOCUS__.render();
    });
    const start = await page.evaluate(() => ({ ...window.__MOCALOCUS__.innPlayerPos }));
    const walk = await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      const before = { ...g.innPlayerPos };
      g.handleScenePointerTap(g.viewW * 0.72, g.viewH * 0.55);
      for (let i = 0; i < 120; i++) g.tick(0.05);
      const moved = Math.hypot(g.innPlayerPos.x - before.x, g.innPlayerPos.y - before.y);
      return moved;
    });
    if (walk < 0.4) {
      console.error('Portrait tap-to-walk did not move player enough', { start, walk });
      failed = true;
    }

    await page.evaluate(() => {
      window.__MOCALOCUS__.screenshotQuestBoard();
      window.__MOCALOCUS__.render();
    });
    const boardBtn = await page.evaluate(() =>
      window.__MOCALOCUS__.uiRegions.find((r) => r.id === 'quest_accept_0'),
    );
    if (!boardBtn) {
      console.error('Quest accept button region missing on portrait');
      failed = true;
    } else {
      await page.touchscreen.tap(boardBtn.x + boardBtn.w / 2, boardBtn.y + boardBtn.h / 2);
      await page.evaluate(() => {
        window.__MOCALOCUS__.tick(0.016);
        window.__MOCALOCUS__.render();
      });
      const accepted = await page.evaluate(
        () => window.__MOCALOCUS__.quests.find((q) => q.id === 'q_explore')?.active === true,
      );
      if (!accepted) {
        console.error('Portrait quest accept tap failed');
        failed = true;
      }
    }

    await page.evaluate(() => {
      window.__MOCALOCUS__.screenshotWildsCombat();
      window.__MOCALOCUS__.render();
    });
    const pauseBtn = await page.evaluate(() =>
      window.__MOCALOCUS__.uiRegions.find((r) => r.id === 'combat_pause_toggle'),
    );
    if (!pauseBtn) {
      console.error('Combat pause control missing on portrait');
      failed = true;
    } else {
      await page.touchscreen.tap(pauseBtn.x + pauseBtn.w / 2, pauseBtn.y + pauseBtn.h / 2);
      await page.evaluate(() => {
        window.__MOCALOCUS__.tick(0.016);
        window.__MOCALOCUS__.render();
      });
      const pausedAfter = await page.evaluate(() => window.__MOCALOCUS__.paused);
      if (pausedAfter) {
        console.error('Portrait pause toggle expected resume when already paused');
        failed = true;
      }
    }

    const clip = await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      const bad = g.uiRegions.filter((r) => r.x < 0 || r.y < 0 || r.x + r.w > g.viewW || r.y + r.h > g.viewH);
      return bad.length;
    });
    if (clip > 0) {
      console.error('Portrait UI regions clip viewport', clip);
      failed = true;
    }
  });

  // 3) Android landscape readability
  await mobileScenario('android-landscape', { width: 915, height: 412 }, 'v033-test-android-landscape-915x412.png', async (page) => {
    await page.evaluate(() => {
      window.__MOCALOCUS__.screenshotWildsCombat();
      window.__MOCALOCUS__.render();
    });
    const versionOk = await page.evaluate(() => document.querySelector('canvas') != null);
    if (!versionOk) {
      console.error('Landscape canvas missing');
      failed = true;
    }
    const clip = await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      return g.uiRegions.filter((r) => r.x + r.w > g.viewW + 2 || r.y + r.h > g.viewH + 2).length;
    });
    if (clip > 0) {
      console.error('Landscape HUD clipping', clip);
      failed = true;
    }
  });

  await browser.close();
  await close();
  if (failed) process.exit(1);
  console.log('mobile-compat-tests passed');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
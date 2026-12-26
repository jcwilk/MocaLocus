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

    await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      g.bootstrapDemoSave();
      g.scene = 'inn';
      g.overlay = null;
    });
    const hubCams = await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      const ext = g.hubInnCameraExtents();
      return [
        { ...ext.center, file: 'v034-hub-start-1280x720.png' },
        { ...ext.west, file: 'v034-hub-walked-west-1280x720.png' },
        { ...ext.east, file: 'v034-hub-walked-east-1280x720.png' },
      ];
    });
    for (const cam of hubCams) {
      await page.evaluate((c) => {
        const g = window.__MOCALOCUS__;
        g.innCam = { x: c.x, y: c.y };
        g.innPlayerPos = { x: c.x, y: 12 };
        g.render();
      }, cam);
      const voidPx = await page.evaluate(() => window.__MOCALOCUS__.hubVoidEdgePixelCount());
      if (voidPx > 2) {
        console.error('Hub edge void pixels visible', { cam: cam.file, voidPx });
        failed = true;
      }
      await page.screenshot({ path: path.join(artifactsDir, cam.file), type: 'png' });
    }

    const hubLock = await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      const { west, east, center: start } = g.hubInnCameraExtents();
      const driftWE = g.hubMarkerRelativeDriftPx(west, east);
      const driftStartEast = g.hubMarkerRelativeDriftPx(start, east);
      const dcDelta = g.hubWorldScreenDelta({ x: 22, y: 12 }, west, east);
      const ppu = 44;
      const expectedDx = -(east.x - west.x) * ppu;
      return { driftWE, driftStartEast, dcDelta, expectedDx };
    });
    if (hubLock.driftWE > 0.001 || hubLock.driftStartEast > 0.001) {
      console.error('Inn hub ring/background relative drift detected (px)', hubLock);
      failed = true;
    }
    if (Math.abs(hubLock.dcDelta.x - hubLock.expectedDx) > 0.5) {
      console.error('Dance-floor screen delta does not match scaled world offset', hubLock);
      failed = true;
    }

    await page.evaluate(() => {
      window.__MOCALOCUS__.screenshotWildsCombat();
      window.__MOCALOCUS__.render();
    });
    await page.screenshot({
      path: path.join(artifactsDir, 'v034-combat-paused-1280x720.png'),
      type: 'png',
    });
    const pauseLayout = await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      const pause = g.uiRegions.find((r) => r.id === 'combat_pause_toggle');
      const versionY = 12 + 44;
      return { pause, versionY, paused: g.paused };
    });
    if (!pauseLayout.pause || pauseLayout.pause.x < 12) {
      console.error('Desktop combat pause control misplaced', pauseLayout);
      failed = true;
    }

    await page.screenshot({
      path: path.join(artifactsDir, 'v034-test-desktop-1280x720.png'),
      type: 'png',
    });

    assertClean('desktop', consoleErrors, pageErrors);
    await context.close();
  }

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

  await mobileScenario('android-portrait', { width: 412, height: 915 }, 'v034-test-android-portrait-412x915.png', async (page) => {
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

    const hubHud = await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      const party = g.uiRegions.filter((r) => r.id.startsWith('party_member_'));
      const hintStrip = g.uiRegions.filter((r) => r.id.includes('hint'));
      let overlap = 0;
      for (let i = 0; i < party.length; i++) {
        for (let j = i + 1; j < party.length; j++) {
          const a = party[i];
          const b = party[j];
          const hit =
            a.x < b.x + b.w &&
            a.x + a.w > b.x &&
            a.y < b.y + b.h &&
            a.y + a.h > b.y;
          if (hit) overlap++;
        }
      }
      return { partyCount: party.length, overlap, hintStrip: hintStrip.length };
    });
    if (hubHud.partyCount < 4 || hubHud.overlap > 0) {
      console.error('Portrait hub party strip overlap or missing slots', hubHud);
      failed = true;
    }
    await page.screenshot({ path: path.join(artifactsDir, 'v034-hub-portrait-412x915.png'), type: 'png' });

    await page.evaluate(() => {
      window.__MOCALOCUS__.screenshotWildsCombat();
      window.__MOCALOCUS__.render();
    });
    await page.screenshot({ path: path.join(artifactsDir, 'v034-combat-paused-412x915.png'), type: 'png' });
    const pauseBtn = await page.evaluate(() =>
      window.__MOCALOCUS__.uiRegions.find((r) => r.id === 'combat_pause_toggle'),
    );
    if (!pauseBtn || pauseBtn.x < 12) {
      console.error('Combat pause control missing on portrait', pauseBtn);
      failed = true;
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

  await mobileScenario(
    'android-landscape-running',
    { width: 915, height: 412 },
    'v034-combat-running-915x412.png',
    async (page) => {
      await page.evaluate(() => {
        window.__MOCALOCUS__.screenshotWildsCombat();
        window.__MOCALOCUS__.paused = false;
        window.__MOCALOCUS__.render();
      });
      const pauseBtn = await page.evaluate(() =>
        window.__MOCALOCUS__.uiRegions.find((r) => r.id === 'combat_pause_toggle'),
      );
      if (!pauseBtn || pauseBtn.x < 12) {
        console.error('Landscape running pause control missing or clipped', pauseBtn);
        failed = true;
      }
    },
  );

  await mobileScenario(
    'android-landscape-paused',
    { width: 915, height: 412 },
    'v034-combat-paused-915x412.png',
    async (page) => {
      await page.evaluate(() => {
        window.__MOCALOCUS__.screenshotWildsCombat();
        window.__MOCALOCUS__.paused = true;
        window.__MOCALOCUS__.render();
      });
      const pauseBtn = await page.evaluate(() =>
        window.__MOCALOCUS__.uiRegions.find((r) => r.id === 'combat_pause_toggle'),
      );
      if (!pauseBtn || pauseBtn.x < 12) {
        console.error('Landscape paused control missing or clipped', pauseBtn);
        failed = true;
      }
      const clip = await page.evaluate(() => {
        const g = window.__MOCALOCUS__;
        return g.uiRegions.filter((r) => r.x + r.w > g.viewW + 2 || r.y + r.h > g.viewH + 2).length;
      });
      if (clip > 0) {
        console.error('Landscape paused HUD clipping', clip);
        failed = true;
      }
    },
  );

  await browser.close();
  await close();
  if (failed) process.exit(1);
  console.log('mobile-compat-tests passed');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
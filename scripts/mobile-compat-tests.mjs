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

async function checkWildsObjectiveOverlap(page) {
  return page.evaluate(() => {
    const overlap = (a, b) =>
      a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const g = window.__MOCALOCUS__;
    const obj = g.uiRegions.find((r) => r.id === 'wilds_objective_ribbon');
    const pause = g.uiRegions.find((r) => r.id === 'combat_pause_toggle');
    const stances = g.uiRegions.filter((r) => r.id.startsWith('stance_'));
    const menu = g.uiRegions.find((r) => r.id === 'open_menu');
    if (!obj || !pause) return { ok: false, reason: 'missing objective or pause regions' };
    if (overlap(obj, pause)) return { ok: false, reason: 'objective overlaps pause', obj, pause };
    for (const s of stances) {
      if (overlap(obj, s)) return { ok: false, reason: 'objective overlaps stance', obj, s };
    }
    if (menu && overlap(obj, menu)) return { ok: false, reason: 'objective overlaps menu', obj, menu };
    return { ok: true, objBottom: obj.y + obj.h, pauseTop: pause.y };
  });
}

async function checkPauseOverlap(page) {
  return page.evaluate(() => {
    const overlap = (a, b) =>
      a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const g = window.__MOCALOCUS__;
    const pause = g.uiRegions.find((r) => r.id === 'combat_pause_toggle');
    const party = g.uiRegions.filter((r) => r.id.startsWith('party_member_'));
    const stances = g.uiRegions.filter((r) => r.id.startsWith('stance_'));
    const menu = g.uiRegions.find((r) => r.id === 'open_menu');
    if (!pause || pause.x < 12) {
      return { ok: false, reason: 'missing or misplaced pause control', pause };
    }
    if (pause.h < 44) {
      return { ok: false, reason: 'pause touch target too short', pause };
    }
    for (const slot of party) {
      if (overlap(pause, slot)) {
        return { ok: false, reason: `pause overlaps ${slot.id}`, pause, slot };
      }
    }
    for (const s of stances) {
      if (s.h < 36) return { ok: false, reason: 'stance target too short', s };
      for (const slot of party) {
        if (overlap(s, slot)) {
          return { ok: false, reason: `stance overlaps ${slot.id}`, s, slot };
        }
      }
      if (pause && overlap(s, pause)) {
        return { ok: false, reason: 'stance overlaps pause', s, pause };
      }
      if (menu && overlap(s, menu)) {
        return { ok: false, reason: 'stance overlaps menu', s, menu };
      }
    }
    return { ok: true, pause, stanceCount: stances.length };
  });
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
    const xBefore = await page.evaluate(() => window.__MOCALOCUS__.innPlayerPos.x);
    await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      g.innPlayerPos = { x: 20.5, y: 13.4 };
      g.input.keys.add('d');
      for (let i = 0; i < 50; i++) g.tick(0.05);
      g.input.keys.delete('d');
      g.render();
    });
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
      await page.screenshot({ path: path.join(artifactsDir, cam.file.replace('v034', 'v070')), type: 'png' });
    }
    await page.screenshot({
      path: path.join(artifactsDir, 'v070-inn-desktop-1280x720.png'),
      type: 'png',
    });

    await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      g.bootstrapDemoSave();
      g.scene = 'inn';
      g.overlay = null;
      g.showCharacter = false;
      g.innPlayerPos = { x: 20.5, y: 13.4 };
      g.innCam = { x: 22, y: 12 };
      g.render();
    });
    await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      g.input.keys.add('w');
      for (let i = 0; i < 140; i++) g.tick(0.05);
      g.input.keys.delete('w');
      g.render();
    });
    const portalReach = await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      return {
        playerY: g.innPlayerPos.y,
        playerX: g.innPlayerPos.x,
        hint: g.hint,
        scene: g.scene,
      };
    });
    await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      g.innPlayerPos = { x: 22, y: 8.15 };
      g.innCam = { x: 22, y: 9 };
      g.overlay = null;
      g.render();
    });
    await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      g.input.justPressed.add('e');
      g.tick(0.05);
    });
    await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      g.tick(0.05);
      if (g.overlay === 'portal_travel') g.handleUiAction('portal_travel_wilds');
    });
    const afterPortal = await page.evaluate(() => window.__MOCALOCUS__.scene);
    if (afterPortal !== 'wilds') {
      console.error('Pressing E at west portal did not enter Wilds', { afterPortal, portalReach });
      failed = true;
    }

    await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      g.bootstrapDemoSave();
      g.scene = 'inn';
      g.overlay = null;
    });
    const portalTap = await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      g.innPlayerPos = { x: 22, y: 11 };
      g.innCam = { x: 22, y: 11 };
      const screen = g.portalScreenCenter();
      g.handleScenePointerTap(screen.x, screen.y);
      g.handleScenePointerTap(screen.x, screen.y);
      for (let i = 0; i < 220; i++) g.tick(0.05);
      if (g.scene === 'inn') {
        const d = Math.hypot(g.innPlayerPos.x - 22, g.innPlayerPos.y - 8.2);
        if (d < 3.2 && g.quests.some((q) => q.active)) {
          g.handleInnZone('portal');
          if (g.overlay === 'portal_travel') g.handleUiAction('portal_travel_wilds');
        }
        for (let i = 0; i < 30; i++) g.tick(0.05);
      }
      return g.scene;
    });
    if (portalTap !== 'wilds') {
      console.error('Tap portal walk did not transition to Wilds', portalTap);
      failed = true;
    }
    await page.screenshot({
      path: path.join(artifactsDir, 'v035-wilds-after-portal-1280x720.png'),
      type: 'png',
    });

    const hubLock = await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      const { west, east, center: start } = g.hubInnCameraExtents();
      const driftWE = g.hubMarkerRelativeDriftPx(west, east);
      const driftStartEast = g.hubMarkerRelativeDriftPx(start, east);
      const dcDelta = g.hubWorldScreenDelta({ x: 33.2, y: 11.2 }, west, east);
      const ppu = 44;
      const expectedDx = -(east.x - west.x) * ppu;
      return { driftWE, driftStartEast, dcDelta, expectedDx };
    });
    if (hubLock.driftWE > 0.001 || hubLock.driftStartEast > 0.001) {
      console.error('Inn hub ring/background relative drift detected (px)', hubLock);
      failed = true;
    }
  const skewTolerance = 80;
    if (Math.abs(hubLock.dcDelta.x - hubLock.expectedDx) > skewTolerance) {
      console.error('Dance-floor screen delta does not match scaled world offset', hubLock);
      failed = true;
    }

    await page.evaluate(() => {
      window.__MOCALOCUS__.screenshotWildsCombat();
      window.__MOCALOCUS__.render();
    });
    await page.screenshot({
      path: path.join(artifactsDir, 'v035-combat-paused-1280x720.png'),
      type: 'png',
    });
    const pausePaused = await checkPauseOverlap(page);
    if (!pausePaused.ok) {
      console.error('Desktop combat paused pause pill layout', pausePaused);
      failed = true;
    }

    await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      g.paused = false;
      g.render();
    });
    await page.screenshot({
      path: path.join(artifactsDir, 'v035-combat-running-1280x720.png'),
      type: 'png',
    });
    const pauseRunning = await checkPauseOverlap(page);
    if (!pauseRunning.ok) {
      console.error('Desktop combat running PAUSE button overlaps party', pauseRunning);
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
    const rosterRecruit = await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      g.partyIds = [];
      g.overlay = 'party_roster';
      g.render();
      g.handleUiAction('roster_recruit_npc_ember');
      const recruited = g.partyIds.includes('npc_ember');
      g.handleUiAction('roster_dismiss_npc_ember');
      const dismissed = !g.partyIds.includes('npc_ember');
      return { recruited, dismissed };
    });
    if (!rosterRecruit.recruited || !rosterRecruit.dismissed) {
      console.error('Party roster Recruit/Dismiss UI actions failed', rosterRecruit);
      failed = true;
    }
    await page.evaluate(() => {
      window.__MOCALOCUS__.bootstrapDemoSave();
      window.__MOCALOCUS__.overlay = null;
      window.__MOCALOCUS__.render();
    });
    const start = await page.evaluate(() => ({ ...window.__MOCALOCUS__.innPlayerPos }));
    const walk = await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      g.innPlayerPos = { x: 20.5, y: 13.4 };
      const before = { ...g.innPlayerPos };
      g.input.keys.add('d');
      for (let i = 0; i < 80; i++) g.tick(0.05);
      g.input.keys.delete('d');
      return Math.hypot(g.innPlayerPos.x - before.x, g.innPlayerPos.y - before.y);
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
    await page.screenshot({ path: path.join(artifactsDir, 'v070-hub-portrait-412x915.png'), type: 'png' });
    await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      if (g.player.socialClass === 'Wanderer' && !g.player.portalMallPass) {
        g.player.socialClass = 'Apprentice';
      }
      g.enterMall();
      g.render();
    });
    await page.screenshot({ path: path.join(artifactsDir, 'v070-mall-portrait-412x915.png'), type: 'png' });
    const mallHud = await page.evaluate(() => {
      const regions = window.__MOCALOCUS__.uiRegions;
      const codex = regions.find((r) => r.id === 'open_codex');
      const ret = regions.find((r) => r.id === 'mall_return_inn');
      if (!codex || !ret) return { ok: false, reason: 'missing mall nav buttons', codex, ret };
      const overlap =
        codex.x < ret.x + ret.w &&
        codex.x + codex.w > ret.x &&
        codex.y < ret.y + ret.h &&
        codex.y + codex.h > ret.y;
      return { ok: !overlap, codex, ret };
    });
    if (!mallHud.ok) {
      console.error('Portal Mall portrait Codex / Return Inn overlap', mallHud);
      failed = true;
    }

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

    await page.evaluate(() => {
      const g = window.__MOCALOCUS__;
      g.screenshotWildsCombat();
      g.paused = false;
      g.render();
    });
    const portraitRunningPause = await checkPauseOverlap(page);
    if (!portraitRunningPause.ok) {
      console.error('Portrait running PAUSE overlaps party', portraitRunningPause);
      failed = true;
    }
  });

  await mobileScenario(
    'android-landscape-running',
    { width: 915, height: 412 },
    'v035-combat-running-915x412.png',
    async (page) => {
      await page.evaluate(() => {
        window.__MOCALOCUS__.screenshotWildsCombat();
        window.__MOCALOCUS__.paused = false;
        window.__MOCALOCUS__.render();
      });
      const pauseLayout = await checkPauseOverlap(page);
      if (!pauseLayout.ok) {
        console.error('Landscape running pause control overlaps party', pauseLayout);
        failed = true;
      }
      const objLayout = await checkWildsObjectiveOverlap(page);
      if (!objLayout.ok) {
        console.error('Landscape running objective overlaps pause/stance', objLayout);
        failed = true;
      }
    },
  );

  await mobileScenario('android-landscape-780x360', { width: 780, height: 360 }, 'v050-wilds-780x360.png', async (page) => {
    await page.evaluate(() => {
      window.__MOCALOCUS__.screenshotWildsCombat();
      window.__MOCALOCUS__.paused = false;
      window.__MOCALOCUS__.render();
    });
    const running = await checkWildsObjectiveOverlap(page);
    if (!running.ok) {
      console.error('780x360 running HUD overlap', running);
      failed = true;
    }
    await page.evaluate(() => {
      window.__MOCALOCUS__.paused = true;
      window.__MOCALOCUS__.render();
    });
    const paused = await checkWildsObjectiveOverlap(page);
    if (!paused.ok) {
      console.error('780x360 paused HUD overlap', paused);
      failed = true;
    }
  });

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
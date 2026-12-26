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
      file: 'v02-01-abobatheosis-inn.png',
      setup: async () => {
        await page.evaluate(() => {
          localStorage.clear();
          window.__MOCALOCUS__.bootstrapDemoSave();
          window.__MOCALOCUS__.render();
        });
        await page.waitForTimeout(600);
      },
    },
    {
      file: 'v02-02-portal-combat-hud.png',
      setup: async () => {
        await page.evaluate(() => {
          window.__MOCALOCUS__.screenshotWildsCombat();
          window.__MOCALOCUS__.render();
        });
        await page.waitForTimeout(600);
      },
    },
    {
      file: 'v02-03-character-mutations-items.png',
      setup: async () => {
        await page.evaluate(() => {
          window.__MOCALOCUS__.screenshotCharacterPanel();
          window.__MOCALOCUS__.render();
        });
        await page.waitForTimeout(600);
      },
    },
    {
      file: 'v02-04-personal-conflict-dialogue.png',
      setup: async () => {
        await page.evaluate(() => {
          window.__MOCALOCUS__.screenshotConflict();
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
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
  previewServer.printUrls();
  const origin = previewServer.resolvedUrls?.local[0]?.replace(/\/$/, '') ?? 'http://127.0.0.1:4173';
  const baseUrl = `${origin}/MocaLocus/`;

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__MOCALOCUS__);
  await page.waitForTimeout(800);

  const shots = [
    {
      file: 'draft-01-abobatheosis-inn.png',
      setup: async () => {
        await page.evaluate(() => {
          localStorage.clear();
          window.__MOCALOCUS__.bootstrapDemoSave();
          window.__MOCALOCUS__.render();
        });
        await page.waitForTimeout(500);
      },
    },
    {
      file: 'draft-02-portal-combat-hud.png',
      setup: async () => {
        await page.evaluate(() => {
          window.__MOCALOCUS__.screenshotWildsCombat();
          window.__MOCALOCUS__.render();
        });
        await page.waitForTimeout(500);
      },
    },
    {
      file: 'draft-03-character-mutations-items.png',
      setup: async () => {
        await page.evaluate(() => {
          window.__MOCALOCUS__.screenshotCharacterPanel();
          window.__MOCALOCUS__.render();
        });
        await page.waitForTimeout(500);
      },
    },
    {
      file: 'draft-04-personal-conflict-dialogue.png',
      setup: async () => {
        await page.evaluate(() => {
          window.__MOCALOCUS__.screenshotConflict();
          window.__MOCALOCUS__.render();
        });
        await page.waitForTimeout(500);
      },
    },
  ];

  for (const shot of shots) {
    await shot.setup();
    await page.screenshot({ path: path.join(outDir, shot.file), type: 'png' });
    console.log('Wrote', shot.file);
  }

  await browser.close();
  await previewServer.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
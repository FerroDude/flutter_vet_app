// Captures the real app UI (via apps/web-react/landing-shots.html) as WebP
// screenshots for sites/landing. Deps are NOT repo dependencies — the script
// installs pinned playwright+sharp into a temp dir on first run.
//
//   node scripts/landing-shots.mjs
//
// Re-runs overwrite sites/landing/shots/{pt,en}/<scene>.webp.

import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_DIR = path.join(ROOT, 'apps', 'web-react');
const OUT_DIR = path.join(ROOT, 'sites', 'landing', 'shots');
const VITE_PORT = 5199;
const BASE_URL = `http://localhost:${VITE_PORT}/landing-shots.html`;
/** Frozen instant: 2026-12-11 15:30 Europe/Lisbon (UTC+0 in December). */
const FIXED_NOW = Date.parse('2026-12-11T15:30:00Z');

const PLAYWRIGHT_VERSION = '1.49.1';
const SHARP_VERSION = '0.33.5';
const DEPS_DIR = path.join(os.tmpdir(), 'vettempo-landing-shots-deps');

const SCENES = [
  // hero: full-viewport shot of the phone-sized app.
  { name: 'hero', viewport: { width: 390, height: 780 }, mode: 'viewport' },
  // others: element shot of #shot, unioned with any sonner toast.
  { name: 'dose', viewport: { width: 400, height: 640 } },
  { name: 'symptom', viewport: { width: 400, height: 480 } },
  { name: 'chat', viewport: { width: 400, height: 480 } },
  { name: 'confirmed', viewport: { width: 400, height: 240 } },
  { name: 'note', viewport: { width: 400, height: 480 } },
  { name: 'tag', viewport: { width: 400, height: 640 } },
];

/* ------------------------------ deps bootstrap ----------------------------- */

function ensureDeps() {
  const req = createRequire(path.join(DEPS_DIR, 'package.json'));
  try {
    req.resolve('playwright');
    req.resolve('sharp');
    return req;
  } catch {
    mkdirSync(DEPS_DIR, { recursive: true });
    console.log(
      `[landing-shots] installing playwright@${PLAYWRIGHT_VERSION} + sharp@${SHARP_VERSION} into ${DEPS_DIR}`,
    );
    const r = spawnSync(
      'npm',
      [
        'install',
        '--no-save',
        '--no-audit',
        '--no-fund',
        `playwright@${PLAYWRIGHT_VERSION}`,
        `sharp@${SHARP_VERSION}`,
      ],
      { cwd: DEPS_DIR, stdio: 'inherit', shell: true },
    );
    if (r.status !== 0) throw new Error('npm install of landing-shots deps failed');
    return createRequire(path.join(DEPS_DIR, 'package.json'));
  }
}

/* --------------------------------- helpers --------------------------------- */

async function waitForServer(url, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { method: 'HEAD' });
      if (res.ok) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

/** Union of #shot's box and any visible sonner toast (both CSS px), padded
 *  10px so toast shadows and the overlapping close button aren't clipped. */
async function shotClip(page) {
  const shot = page.locator('#shot');
  await shot.waitFor({ state: 'attached', timeout: 10_000 });
  const a = await shot.boundingBox();
  if (!a) throw new Error('#shot has no bounding box');
  const toast = page.locator('[data-sonner-toast]').first();
  let box = a;
  if (await toast.isVisible().catch(() => false)) {
    const b = await toast.boundingBox();
    if (b) {
      const x = Math.min(a.x, b.x);
      const y = Math.min(a.y, b.y);
      box = {
        x,
        y,
        width: Math.max(a.x + a.width, b.x + b.width) - x,
        height: Math.max(a.y + a.height, b.y + b.height) - y,
      };
    }
  }
  const pad = 10;
  const vw = page.viewportSize()?.width ?? 1000;
  const vh = page.viewportSize()?.height ?? 1000;
  const x = Math.max(0, box.x - pad);
  const y = Math.max(0, box.y - pad);
  return {
    x,
    y,
    width: Math.min(vw, box.x + box.width + pad) - x,
    height: Math.min(vh, box.y + box.height + pad) - y,
  };
}

/* ---------------------------------- main ----------------------------------- */

const req = ensureDeps();
const { chromium } = req('playwright');
const sharp = req('sharp');

// Reuse a dev server if one is already on the port; otherwise spawn vite.
let vite = null;
if (!(await waitForServer(BASE_URL, 2_000))) {
  vite = spawn('npx', ['vite', '--port', String(VITE_PORT), '--strictPort'], {
    cwd: APP_DIR,
    stdio: 'ignore',
    shell: true,
  });
  if (!(await waitForServer(BASE_URL, 60_000))) {
    throw new Error('vite dev server did not come up on :' + VITE_PORT);
  }
}

// Download Chromium for this playwright version if it isn't cached yet.
if (!existsSync(chromium.executablePath())) {
  const r = spawnSync('npx', ['-y', `playwright@${PLAYWRIGHT_VERSION}`, 'install', 'chromium'], {
    stdio: 'inherit',
    shell: true,
  });
  if (r.status !== 0) throw new Error('playwright install chromium failed');
}

try {
  const browser = await chromium.launch();
  for (const lang of ['pt', 'en']) {
    const outLang = path.join(OUT_DIR, lang);
    mkdirSync(outLang, { recursive: true });
    for (const scene of SCENES) {
      const context = await browser.newContext({
        viewport: scene.viewport,
        deviceScaleFactor: 2,
        timezoneId: 'Europe/Lisbon',
      });
      const page = await context.newPage();
      await page.clock.install();
      await page.clock.setFixedTime(FIXED_NOW);
      await page.addInitScript((l) => {
        try {
          localStorage.setItem('yoshi.lang', l);
        } catch {}
      }, lang);
      await page.goto(`${BASE_URL}#${scene.name}`, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(600);

      const png =
        scene.mode === 'viewport'
          ? await page.screenshot()
          : await page.screenshot({ clip: await shotClip(page) });
      const out = path.join(outLang, `${scene.name}.webp`);
      await sharp(png).webp({ quality: 85 }).toFile(out);
      const meta = await sharp(out).metadata();
      console.log(`${lang}/${scene.name}.webp  ${meta.width}x${meta.height}  ${statSync(out).size} B`);
      await context.close();
    }
  }
  await browser.close();
} finally {
  if (vite) vite.kill();
}

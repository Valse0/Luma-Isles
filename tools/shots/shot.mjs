// Takes screenshots of the built game in headless Chrome (software WebGL).
//   npm run build && npm run shot
// Options (environment variables):
//   LEVELS="1,3,10"                   levels to capture (default 3)
//   SIZES="portrait,landscape,desktop" viewports to capture (default portrait)
//   CHROME_PATH=/path/to/chrome        browser binary (default: google-chrome)
// Output: artifacts/shots/level-<n>-<size>.png
import { mkdirSync } from 'node:fs';
import { preview } from 'vite';
import { chromium } from 'playwright-core';

const SIZES = {
  portrait: { width: 390, height: 844, deviceScaleFactor: 2 },
  landscape: { width: 844, height: 390, deviceScaleFactor: 1 },
  desktop: { width: 1280, height: 800, deviceScaleFactor: 1 },
};

const levels = (process.env.LEVELS ?? '3').split(',').map((s) => s.trim());
const sizes = (process.env.SIZES ?? 'portrait').split(',').map((s) => s.trim());
const outDir = 'artifacts/shots';
mkdirSync(outDir, { recursive: true });

const server = await preview({ preview: { host: '127.0.0.1', port: 4173 }, logLevel: 'error' });
const base = server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:4173/';

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? 'google-chrome',
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

let failed = false;
try {
  for (const size of sizes) {
    const viewport = SIZES[size];
    if (!viewport) throw new Error(`Unknown size "${size}"`);
    const ctx = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: viewport.deviceScaleFactor, hasTouch: size !== 'desktop' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    for (const level of levels) {
      await page.goto(level === 'menu' ? `${base}?${(process.env.QUERY ?? '').replace(/^&/, '')}` : `${base}?level=${level}${process.env.QUERY ?? ''}`);
      await page.waitForFunction(() => window.__lumaReady === true, null, { timeout: 30000 });
      const file = `${outDir}/${process.env.PREFIX ?? 'level'}-${level}-${size}.png`;
      await page.screenshot({ path: file });
      console.log(file);
    }
    if (errors.length) {
      failed = true;
      console.error(`Browser errors (${size}):\n` + errors.join('\n'));
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);

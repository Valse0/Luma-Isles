// End-to-end check in headless Chrome: plays the real UI with touch taps.
//   npm run build && npm run e2e
// Starts from the menu on a fresh profile, builds every level's reference solution by tapping the
// hotbar and the island, runs the night, checks the result and moves on with "next island".
// Env: CHROME_PATH, SHOTS=1 (save screenshots to artifacts/e2e), LEVELS=1,2 (only the first N via menu order)
import { mkdirSync, readFileSync } from 'node:fs';
import { preview } from 'vite';
import { chromium } from 'playwright-core';

const shots = process.env.SHOTS === '1';
const outDir = 'artifacts/e2e';
if (shots) mkdirSync(outDir, { recursive: true });
const count = Number(process.env.COUNT ?? 10);
const levels = Array.from({ length: 10 }, (_, i) =>
  JSON.parse(readFileSync(`src/data/levels/level-${String(i + 1).padStart(2, '0')}.json`, 'utf8')),
);

const server = await preview({ preview: { host: '127.0.0.1', port: 4174 }, logLevel: 'error' });
const base = server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:4174/';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? 'google-chrome',
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

const state = () => page.evaluate(() => window.__luma.state());
const shot = async (name) => shots && (await page.screenshot({ path: `${outDir}/${name}.png` }));
const check = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
const waitPhase = (phase, timeout = 120000) =>
  page.waitForFunction((p) => window.__luma.state().phase === p, phase, { timeout });

async function tapCell(x, y) {
  const p = await page.evaluate(([cx, cy]) => window.__luma.cellToScreen(cx, cy), [x, y]);
  await page.touchscreen.tap(p.x, p.y);
}

async function build(level) {
  for (const p of level.solution) {
    let s = await page.evaluate(() => ({ sel: window.__luma.session().selected, rot: window.__luma.session().rot }));
    if (s.sel !== p.type) await page.click(`.slot[data-type="${p.type}"]`);
    for (let i = 0; i < 4; i++) {
      s = await page.evaluate(() => ({ sel: window.__luma.session().selected, rot: window.__luma.session().rot }));
      if (s.rot === p.rot) break;
      await page.locator('.actions .tool').first().click();
    }
    const before = (await state()).pieces;
    await tapCell(p.x, p.y);
    await page.waitForFunction((n) => window.__luma.state().pieces === n, before + 1, { timeout: 5000 }).catch(() => {
      throw new Error(`level ${level.id}: tapping ${p.type} at ${p.x},${p.y} did not place a piece`);
    });
  }
}

try {
  await page.goto(`${base}?quality=low&lang=en`);
  await page.waitForFunction(() => window.__lumaReady === true, null, { timeout: 30000 });
  check((await state()).phase === 'menu', 'starts in the menu');
  await shot('00-menu');
  check((await page.locator('.lv:not([disabled])').count()) === 1, 'only level 1 is unlocked on a fresh profile');

  // 1. an empty board fails and explains why
  await page.click('.menu .primary');
  await waitPhase('day');
  check((await state()).level === 1, 'play starts level 1');
  await page.click('.actions .primary');
  await waitPhase('night');
  await page.click('.nightbar .secondary');
  await waitPhase('result');
  let s = await state();
  check(s.success === false && s.stars === 0, 'empty board must fail');
  const failText = await page.textContent('.sheet p');
  check(/not connected/i.test(failText ?? ''), `failure explains disconnection, got: ${failText}`);
  await shot('01-fail');
  await page.click('.sheet .primary'); // keep building
  await waitPhase('day');
  check((await state()).pieces === 0, 'board is kept after returning to building');

  // 2. every level through the UI
  for (let i = 0; i < count; i++) {
    const level = levels[i];
    s = await state();
    check(s.level === level.id && s.phase === 'day', `expected to be building level ${level.id}, got ${JSON.stringify(s)}`);
    await build(level);
    await shot(`level-${String(level.id).padStart(2, '0')}-built`);
    await page.click('.actions .primary');
    await waitPhase('night');
    if (level.id === 6 || level.id === 8) {
      await page.waitForTimeout(3500); // look at a normal-speed night
      await shot(`level-${String(level.id).padStart(2, '0')}-night`);
    }
    await page.click('.nightbar .secondary'); // skip speeds the night up
    await waitPhase('result');
    s = await state();
    check(s.success === true, `level ${level.id} should be won with its reference solution`);
    check(s.stars === 3, `level ${level.id} should earn 3 stars, got ${s.stars}`);
    await page.waitForTimeout(1200);
    await shot(`level-${String(level.id).padStart(2, '0')}-result`);
    console.log(`level ${level.id}: won, ${s.stars} stars, ${s.pieces} pieces`);
    if (i < count - 1) {
      await page.click('.sheet .primary'); // next island
      await waitPhase('day');
    }
  }

  // 3. progress is shown in the menu
  const unlockedBefore = count;
  await page.click(count >= 10 ? '.sheet .primary' : '.sheet .row .secondary:last-child'); // islands (last level: primary button)
  await waitPhase('menu');
  const open = await page.locator('.lv:not([disabled])').count();
  check(open === Math.min(10, unlockedBefore + 1) || (unlockedBefore === 10 && open === 10), `menu unlocks levels in order, ${open} open`);
  await shot('99-menu-after');
  console.log('e2e passed');
} catch (e) {
  console.error('E2E FAILED:', e.message);
  await page.screenshot({ path: 'artifacts/e2e-failure.png' }).catch(() => {});
  process.exitCode = 1;
} finally {
  if (errors.length) {
    console.error('Browser errors:\n' + errors.join('\n'));
    process.exitCode = 1;
  }
  await browser.close();
  await server.close();
}

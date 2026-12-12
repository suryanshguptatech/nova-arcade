/*
 * Sizes — opens every game at several viewports (portrait phones, landscape
 * phone, desktop), starts it and asserts it neither errors nor ends by itself.
 *   LD_LIBRARY_PATH=... node scripts/sizes.mjs
 */
import { chromium } from 'playwright';

const BASE = 'http://localhost:5173';
const GAMES = [
  'neon-dash', 'merge-blocks', 'orbit-jump', 'neon-breaker', 'comet-launch',
  'fruit-slash', 'neon-snake', 'bubble-pop', 'water-sort', 'star-siege',
  'air-hockey', 'cricket-smash',
];
const SIZES = [
  [320, 568, 'small phone'],
  [390, 844, 'phone'],
  [430, 932, 'large phone'],
  [844, 390, 'landscape phone'],
  [1280, 720, 'desktop'],
];
// games that legitimately end on their own within the probe window when ignored
const MAY_SELF_END = new Set(['neon-dash', 'cricket-smash']);

const browser = await chromium.launch();
let failures = 0;
for (const [w, h, label] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: w < 900 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 160));
  });
  for (const id of GAMES) {
    const before = errors.length;
    await page.goto(`${BASE}/#/play/${id}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    const box = await page.locator('canvas').first().boundingBox();
    if (!box) {
      console.log(`✗ ${label} ${id}: no canvas`);
      failures++;
      continue;
    }
    await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.4);
    await page.waitForTimeout(1600);
    const state = await page.evaluate(() => {
      const g = window.__novaGame;
      return g ? { alive: g.alive, running: g.isRunning(), started: !g.ready } : null;
    });
    const selfEnd = state && !state.alive && !MAY_SELF_END.has(id);
    const bad = !state || !state.started || !state.running || selfEnd || errors.length > before;
    if (bad) failures++;
    console.log(`${bad ? '✗' : '✓'} ${label.padEnd(16)} ${id.padEnd(13)} ${JSON.stringify(state)}${errors.length > before ? '  ' + errors.slice(before).join(' | ') : ''}`);
  }
  await ctx.close();
}
await browser.close();
console.log(failures ? `\n${failures} problem(s)` : `\nAll ${GAMES.length} games OK at ${SIZES.length} screen sizes.`);
process.exit(failures ? 1 : 0);

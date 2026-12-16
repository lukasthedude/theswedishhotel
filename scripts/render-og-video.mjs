// Renders the intro animation to public/og-video.mp4 (1280x720 H.264, yuv420p),
// ending on the final flag frame. Steps the real intro animation frame by frame in
// Chrome, so the video always matches the site.
//
// Needs playwright-core and an ffmpeg with libx264 (neither is a project dependency);
// set CHROME to a Chromium binary to use it instead of installed Google Chrome:
//   npm run build && npx vite preview --port 4173 &
//   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core FFMPEG=/path/to/ffmpeg \
//     node scripts/render-og-video.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? 'playwright-core');
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const URL_ = process.env.SITE_URL ?? 'http://localhost:4173/';
const OUT = fileURLToPath(new URL('../public/og-video.mp4', import.meta.url));

const W = 1280;
const H = 720;
const FPS = 30;
const LEAD = 0.5; // seconds of black before the intro (plus the intro's own 0.3s pause)
const HOLD = 3.0; // seconds holding the finished flag before the loop restarts
// px per flag unit, about og-image.png's proportion (the flag is about 238x158).
// Each size is rounded to whole pixels once and laid out cumulatively, so the
// video stays crisp and both cross bars are exactly the same thickness.
const UNIT = 2.125;
// The page's flag in flag units (src/flag.ts: fields 34 and 64 wide, 30 tall, 14-unit bars).
const [left, bar, right, field] = [34, 14, 64, 30].map((u) => Math.round(u * UNIT));
const [a, b] = [left + bar, field + bar];
const FIELDS = [
  [0, 0, left, field],
  [a, 0, right, field],
  [0, b, left, field],
  [a, b, right, field],
];
// Prefixed with html so they outrank the site's own rules, which load later.
const snapped =
  `html .flag { --u: ${UNIT}px; width: ${a + right}px; height: ${b + field}px; }` +
  FIELDS.map(
    ([x, y, w, h], i) => `html .flag-field:nth-child(${i + 1}) { left: ${x}px; top: ${y}px; width: ${w}px; height: ${h}px; }`,
  ).join('');

const browser = await chromium.launch(
  process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' },
);
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, colorScheme: 'dark' });
// Add the snapped sizes before the page's script runs, so the flag is laid out
// at its final size before the intro starts.
await page.addInitScript((css) => {
  const add = () => {
    if (!document.head) return false;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.append(style);
    return true;
  };
  if (!add()) {
    const watch = new MutationObserver(() => add() && watch.disconnect());
    watch.observe(document, { childList: true, subtree: true });
  }
}, snapped);
// Pause the intro the moment it is created, so it can be stepped frame by frame
// from its first frame however long the page takes to settle.
await page.addInitScript(() => {
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (...args) {
    const anim = animate.apply(this, args);
    anim.pause();
    return anim;
  };
});
await page.goto(URL_);
await page.waitForSelector('.flag-field');
await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

const total = await page.evaluate(() => {
  const anims = document.getAnimations();
  if (!anims.length) throw new Error('no intro animations found');
  return Math.max(...anims.map((a) => a.effect.getComputedTiming().endTime)) / 1000;
});
console.log(`intro lasts ${total}s`);

const ff = spawn(FFMPEG, [
  '-y', '-loglevel', 'error',
  '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-tune', 'animation',
  '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an',
  OUT,
], { stdio: ['pipe', 'inherit', 'inherit'] });

const frames = Math.round((LEAD + total + HOLD) * FPS);
for (let f = 0; f <= frames; f++) {
  const t = Math.min(Math.max(f / FPS - LEAD, 0), total) * 1000;
  await page.evaluate((ms) => document.getAnimations().forEach((a) => (a.currentTime = ms)), t);
  ff.stdin.write(await page.screenshot({ type: 'png' }));
}
ff.stdin.end();
await new Promise((res, rej) => ff.on('close', (c) => (c ? rej(new Error(`ffmpeg ${c}`)) : res())));
await browser.close();
console.log(`wrote ${OUT} (${frames + 1} frames)`);

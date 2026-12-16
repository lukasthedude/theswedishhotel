// Renders the intro animation to public/og-video.mp4 (1280x720 H.264, yuv420p),
// ending on the final flag frame. Steps the real CSS animation frame by frame in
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
const LEAD = 0.2; // seconds of black before the intro
const HOLD = 1.2; // seconds holding the final flag
// px per flag unit, about og-image.png's proportion (the flag is about 242x153).
// Every field edge is rounded to a whole pixel below, so the video stays crisp.
const UNIT = 2.125;
// The page's flag geometry in flag units (src/flag.ts: FLAG_FIELDS, 114x72).
const FIELDS = [
  [0, 0, 34, 30],
  [50, 0, 64, 30],
  [0, 42, 34, 30],
  [50, 42, 64, 30],
];
const px = (units) => Math.round(units * UNIT);
const snapped =
  `.flag { --u: ${UNIT}px; width: ${px(114)}px; height: ${px(72)}px; }` +
  FIELDS.map(
    ([x, y, w, h], i) =>
      `.flag-field:nth-child(${i + 1}) { left: ${px(x)}px; top: ${px(y)}px; ` +
      `width: ${px(x + w) - px(x)}px; height: ${px(y + h) - px(y)}px; }`,
  ).join('');

const browser = await chromium.launch(
  process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' },
);
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, colorScheme: 'dark' });
await page.goto(URL_);
await page.waitForSelector('.flag-field');
await page.addStyleTag({ content: snapped });
// Let the ResizeObserver in main.ts re-centre the resized flag on whole pixels.
await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

const total = await page.evaluate(() => {
  const anims = document.getAnimations();
  anims.forEach((a) => a.pause());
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

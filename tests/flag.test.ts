// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { createFlag, FLAG_FIELDS, FLAG_VIEWBOX } from '../src/flag';

describe('flag', () => {
  it('renders four white fields in the flag viewBox', () => {
    const svg = createFlag();
    expect(svg.getAttribute('viewBox')).toBe(FLAG_VIEWBOX);
    expect(svg.querySelectorAll('rect')).toHaveLength(FLAG_FIELDS.length);
  });

  it('staggers the fields in order for the intro animation', () => {
    const rects = [...createFlag().querySelectorAll('rect')];
    expect(rects.map((r) => r.getAttribute('class'))).toEqual(FLAG_FIELDS.map(() => 'flag-field'));
    expect(rects.map((r) => r.style.getPropertyValue('--i'))).toEqual(['0', '1', '2', '3']);
  });

  it('drifts each field in from its own outer corner', () => {
    const rects = [...createFlag().querySelectorAll('rect')];
    expect(rects.map((r) => [r.style.getPropertyValue('--dx'), r.style.getPropertyValue('--dy')])).toEqual([
      ['-1', '-1'],
      ['1', '-1'],
      ['-1', '1'],
      ['1', '1'],
    ]);
  });

  it('waits on black, then runs a soft, overlapping intro of about two seconds', () => {
    const css = readFileSync('src/style.css', 'utf8');
    const rule = css.match(/\.flag-field\s*{([^}]*)}/)![1];
    const durations = [...rule.matchAll(/field-\w+ ([\d.]+)s/g)].map((m) => Number(m[1]));
    const stagger = Number(rule.match(/--stagger: ([\d.]+)s/)![1]);
    const [, base] = rule.match(/animation-delay: calc\(([\d.]+)s \+ var\(--i, 0\) \* var\(--stagger\)\)/)!.map(Number);
    // About half a second of pure black before the first field starts.
    expect(base).toBeGreaterThanOrEqual(0.5);
    expect(base).toBeLessThanOrEqual(0.7);
    const motion = (FLAG_FIELDS.length - 1) * stagger + Math.max(...durations);
    expect(motion).toBeGreaterThanOrEqual(1.8);
    expect(motion).toBeLessThanOrEqual(2.2);
    // Each field is still fading in when the next one starts.
    expect(stagger).toBeLessThan(Math.min(...durations) / 2);
    expect(css).toMatch(/filter: blur\([\d.]+px\)/);
  });

  it('turns the intro off for reduced motion', () => {
    const css = readFileSync('src/style.css', 'utf8');
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.flag-field\s*{\s*animation: none;/);
  });

  it('lifts the flag 4 to 5 percent of the viewport above center', () => {
    const css = readFileSync('src/style.css', 'utf8');
    const rule = css.match(/\.flag\s*{([^}]*)}/)![1];
    const lift = Number(rule.match(/transform: translateY\(-([\d.]+)vh\)/)![1]);
    expect(lift).toBeGreaterThanOrEqual(4);
    expect(lift).toBeLessThanOrEqual(5);
  });

  it('matches the static flag and favicon artwork', () => {
    const flagSvg = readFileSync('public/flag.svg', 'utf8');
    const favicon = readFileSync('public/favicon.svg', 'utf8');
    for (const [x, y, w, h] of FLAG_FIELDS) {
      const attrs = [x ? `x="${x}"` : '', y ? `y="${y}"` : '', `width="${w}"`, `height="${h}"`]
        .filter(Boolean)
        .join(' ');
      expect(flagSvg).toContain(`<rect ${attrs}/>`);
      expect(favicon).toContain(`<rect ${attrs}/>`);
    }
  });
});

describe('page', () => {
  const html = readFileSync('index.html', 'utf8');

  it('has the right title and favicon, and no visible brand text', () => {
    expect(html).toContain('<title>The Swedish Hotel</title>');
    expect(html).toContain('href="/favicon.svg"');
    const body = html.slice(html.indexOf('<body>'));
    expect(body).not.toMatch(/Swedish Hotel/);
  });

  it('has link-preview metadata with absolute https URLs', () => {
    const meta = (key: string) =>
      html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`))?.[1];
    expect(meta('og:title')).toBe('The Swedish Hotel');
    expect(meta('og:url')).toBe('https://theswedishhotel.com');
    expect(meta('og:image')).toBe('https://theswedishhotel.com/og-image.png');
    expect([meta('og:image:width'), meta('og:image:height')]).toEqual(['1200', '630']);
    expect(meta('twitter:card')).toBe('summary_large_image');
    expect(meta('og:video')).toBe('https://theswedishhotel.com/og-video.mp4');
    expect(meta('og:video:secure_url')).toBe('https://theswedishhotel.com/og-video.mp4');
    expect(meta('og:video:type')).toBe('video/mp4');
    expect([meta('og:video:width'), meta('og:video:height')]).toEqual(['1280', '720']);
  });

  it('ships the preview image and video those tags point at', () => {
    const png = readFileSync('public/og-image.png');
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    // The flag sits 4 to 5 percent of the height above center, like the page.
    const [W, H] = [1200, 630];
    const idat: Buffer[] = [];
    for (let at = 8; at < png.length; ) {
      const len = png.readUInt32BE(at);
      if (png.subarray(at + 4, at + 8).toString() === 'IDAT') idat.push(png.subarray(at + 8, at + 8 + len));
      at += len + 12;
    }
    const raw = inflateSync(Buffer.concat(idat));
    const rows = [...Array(H).keys()].filter((y) => raw.subarray(y * (W + 1) + 1, (y + 1) * (W + 1)).includes(255));
    const lift = (H - 1 - rows.at(-1)! - rows[0]) / 2 / H;
    expect(lift).toBeGreaterThanOrEqual(0.04);
    expect(lift).toBeLessThanOrEqual(0.05);
    // ...and is drawn at about 0.8x the old 342px width, with more black around it.
    const cols = [...Array(W).keys()].filter((x) => rows.some((y) => raw[y * (W + 1) + 1 + x] === 255));
    expect(cols.at(-1)! - cols[0] + 1).toBeGreaterThanOrEqual(270);
    expect(cols.at(-1)! - cols[0] + 1).toBeLessThanOrEqual(278);
    const mp4 = readFileSync('public/og-video.mp4');
    expect(mp4.subarray(4, 8).toString()).toBe('ftyp');
    expect(mp4.includes('avc1')).toBe(true);
  });

  it('ships a CNAME for the custom domain', () => {
    expect(readFileSync('public/CNAME', 'utf8').trim()).toBe('theswedishhotel.com');
  });
});

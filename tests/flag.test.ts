// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { createFlag, FLAG_FIELDS, FLAG_LIFT, FLAG_VIEWBOX, placeFlag } from '../src/flag';
import { followColorScheme, LIGHT_QUERY, syncIcons } from '../src/scheme';

describe('flag', () => {
  const fields = () => [...createFlag().querySelectorAll<HTMLElement>('.flag-field')];
  const vars = (el: HTMLElement, ...names: string[]) => names.map((n) => el.style.getPropertyValue(n));

  it('renders four solid HTML fields (GPU-composited, unlike SVG children)', () => {
    const flag = createFlag();
    expect(flag.tagName).toBe('DIV');
    expect(flag.getAttribute('role')).toBe('img');
    expect(flag.querySelectorAll('svg, rect')).toHaveLength(0);
    expect(fields().map((f) => vars(f, '--x', '--y', '--w', '--h').map(Number))).toEqual(FLAG_FIELDS);
  });

  it('puts every field edge on a whole pixel', () => {
    const css = readFileSync('src/style.css', 'utf8');
    const unit = Number(css.match(/\.flag\s*{[^}]*--u: ([\d.]+)px;/)![1]);
    const [, , vw, vh] = FLAG_VIEWBOX.split(' ').map(Number);
    for (const [x, y, w, h] of [...FLAG_FIELDS, [0, 0, vw, vh]]) {
      for (const edge of [x, y, x + w, y + h]) expect(Number.isInteger(edge * unit)).toBe(true);
    }
  });

  it('staggers the fields in order for the intro animation', () => {
    expect(fields().map((f) => f.className)).toEqual(FLAG_FIELDS.map(() => 'flag-field'));
    expect(fields().map((f) => vars(f, '--i')[0])).toEqual(['0', '1', '2', '3']);
  });

  it('drifts each field in from its own outer corner', () => {
    expect(fields().map((f) => vars(f, '--dx', '--dy'))).toEqual([
      ['-1', '-1'],
      ['1', '-1'],
      ['-1', '1'],
      ['1', '1'],
    ]);
  });

  it('waits on black, then runs a soft, overlapping intro of about two seconds', () => {
    const css = readFileSync('src/style.css', 'utf8');
    const rule = [...css.matchAll(/\.flag-field\s*{([^}]*)}/g)].map((m) => m[1]).find((r) => r.includes('animation'))!;
    const durations = [...rule.matchAll(/field-\w+ ([\d.]+)s/g)].map((m) => Number(m[1]));
    const stagger = Number(rule.match(/--stagger: ([\d.]+)s/)![1]);
    const [, base] = rule.match(/animation-delay: calc\(([\d.]+)s \+ var\(--i, 0\) \* var\(--stagger\)\)/)!.map(Number);
    // A short beat (about 0.3s) of pure black before the first field starts.
    expect(base).toBeGreaterThanOrEqual(0.25);
    expect(base).toBeLessThanOrEqual(0.35);
    const motion = (FLAG_FIELDS.length - 1) * stagger + Math.max(...durations);
    expect(motion).toBeGreaterThanOrEqual(1.8);
    expect(motion).toBeLessThanOrEqual(2.2);
    // Each field is still fading in when the next one starts.
    expect(stagger).toBeLessThan(Math.min(...durations) / 2);
  });

  it('animates only opacity and transform on GPU layers, and leaves nothing applied at rest', () => {
    const css = readFileSync('src/style.css', 'utf8');
    expect(css).not.toMatch(/filter/);
    expect(css).toMatch(/will-change: transform, opacity;/);
    const fills = [...css.matchAll(/field-\w+ [\d.]+s cubic-bezier\([^)]*\) (\w+)/g)].map((m) => m[1]);
    expect(fills).toEqual(['backwards', 'backwards']);
    // The end keyframes equal the resting style, so nothing jumps when the animation ends.
    expect(css).toMatch(/to {\s*opacity: 1;\s*}/);
    expect(css).toMatch(/to {\s*transform: translate3d\(0, 0, 0\) scale\(1\);\s*}/);
  });

  it('turns the intro off for reduced motion', () => {
    const css = readFileSync('src/style.css', 'utf8');
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.flag-field\s*{\s*animation: none;/);
  });

  it('places the flag on whole pixels, 4 to 5 percent of the viewport above center', () => {
    expect(FLAG_LIFT).toBeGreaterThanOrEqual(0.04);
    expect(FLAG_LIFT).toBeLessThanOrEqual(0.05);
    const flag = createFlag();
    Object.defineProperty(flag, 'offsetWidth', { value: 57 });
    Object.defineProperty(flag, 'offsetHeight', { value: 36 });
    for (const [vw, vh] of [[390, 844], [1440, 900], [1281, 719], [375, 667.5]]) {
      placeFlag(flag, vw, vh);
      const [left, top] = [parseFloat(flag.style.left), parseFloat(flag.style.top)];
      expect(Number.isInteger(left) && Number.isInteger(top)).toBe(true);
      expect(Math.abs(left - (vw - 57) / 2)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(top - ((vh - 36) / 2 - vh * FLAG_LIFT))).toBeLessThanOrEqual(0.5);
    }
  });

  it('matches the static flag artwork', () => {
    const flagSvg = readFileSync('public/flag.svg', 'utf8');
    for (const [x, y, w, h] of FLAG_FIELDS) {
      const attrs = [x ? `x="${x}"` : '', y ? `y="${y}"` : '', `width="${w}"`, `height="${h}"`]
        .filter(Boolean)
        .join(' ');
      expect(flagSvg).toContain(`<rect ${attrs}/>`);
    }
  });
});

describe('page', () => {
  const html = readFileSync('index.html', 'utf8');

  it('has the right title and favicon, and no visible brand text', () => {
    expect(html).toContain('<title>The Swedish Hotel</title>');
    for (const icon of [
      'favicon.ico',
      'favicon.svg',
      'favicon-32.png',
      'favicon-16.png',
      'apple-touch-icon.png',
      'favicon-light.ico',
      'favicon-light-32.png',
      'favicon-light-16.png',
      'apple-touch-icon-light.png',
    ]) {
      expect(html).toMatch(new RegExp(`href="/${icon.replace('.', '\\.')}\\?v=\\d+"`));
    }
    const body = html.slice(html.indexOf('<body>'));
    expect(body).not.toMatch(/Swedish Hotel/);
  });

  it('follows the device appearance: theme colours and icons for dark and light', () => {
    expect(html).toContain('<meta name="color-scheme" content="dark light" />');
    expect(html).toContain('<meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)" />');
    expect(html).toContain('<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />');
    const links = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*>/g)].map(([l]) => l);
    for (const link of links) {
      if (link.includes('favicon.svg')) expect(link).not.toContain('media=');
      else if (link.includes('-light')) expect(link).toContain('media="(prefers-color-scheme: light)"');
      else expect(link).toContain('media="(prefers-color-scheme: dark)"');
    }
    expect(links).toHaveLength(9);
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
    // ...and is drawn at about 0.85x the previous 274px width, with more black around it.
    const cols = [...Array(W).keys()].filter((x) => rows.some((y) => raw[y * (W + 1) + 1 + x] === 255));
    expect(cols.at(-1)! - cols[0] + 1).toBeGreaterThanOrEqual(228);
    expect(cols.at(-1)! - cols[0] + 1).toBeLessThanOrEqual(238);
    const mp4 = readFileSync('public/og-video.mp4');
    expect(mp4.subarray(4, 8).toString()).toBe('ftyp');
    expect(mp4.includes('avc1')).toBe(true);
  });

  it('ships a CNAME for the custom domain', () => {
    expect(readFileSync('public/CNAME', 'utf8').trim()).toBe('theswedishhotel.com');
  });
});

// Decodes the RGBA PNGs written by scripts/make-favicons.mjs (filter type 0 rows).
const decodeIcon = (png: Buffer) => {
  const size = png.readUInt32BE(16);
  expect(png.readUInt32BE(20)).toBe(size);
  const idat: Buffer[] = [];
  for (let at = 8; at < png.length; ) {
    const len = png.readUInt32BE(at);
    if (png.subarray(at + 4, at + 8).toString() === 'IDAT') idat.push(png.subarray(at + 8, at + 8 + len));
    at += len + 12;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const px = (x: number, y: number) => [...raw.subarray(y * (size * 4 + 1) + 1 + x * 4, y * (size * 4 + 1) + 5 + x * 4)];
  return { size, px };
};

describe('favicons', () => {
  const icons: Record<string, Buffer> = {
    16: readFileSync('public/favicon-16.png'),
    32: readFileSync('public/favicon-32.png'),
    180: readFileSync('public/apple-touch-icon.png'),
  };
  const ico = readFileSync('public/favicon.ico');
  const sizes = [...Array(ico.readUInt16LE(4)).keys()].map((i) => ico[6 + 16 * i]);
  sizes.forEach((size, i) => {
    const off = ico.readUInt32LE(6 + 16 * i + 12);
    icons[`ico ${size}`] = ico.subarray(off, off + ico.readUInt32LE(6 + 16 * i + 8));
  });

  it('bundles 16, 32 and 48 px images in favicon.ico', () => {
    expect([ico.readUInt16LE(0), ico.readUInt16LE(2)]).toEqual([0, 1]);
    expect(sizes).toEqual([16, 32, 48]);
  });

  for (const [name, png] of Object.entries(icons)) {
    it(`${name}: crisp white flag with a generous black margin and a clear cross`, () => {
      const { size, px } = decodeIcon(png);
      const white: [number, number][] = [];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const [r, g, b, a] = px(x, y);
          expect(a).toBe(255); // square, opaque tile: no rounded corners
          expect(r === g && g === b && (r === 0 || r === 255)).toBe(true); // crisp, no grey edges
          if (r === 255) white.push([x, y]);
        }
      }
      const xs = white.map(([x]) => x);
      const ys = white.map(([, y]) => y);
      const [minX, maxX, minY, maxY] = [Math.min(...new Set(xs)), Math.max(...new Set(xs)), Math.min(...new Set(ys)), Math.max(...new Set(ys))];
      const [left, right] = [minX, size - 1 - maxX];
      const [top, bottom] = [minY, size - 1 - maxY];
      for (const margin of [left, right]) {
        expect(margin / size).toBeGreaterThanOrEqual(0.25);
        expect(margin / size).toBeLessThanOrEqual(0.3);
      }
      expect(Math.min(top, bottom) / size).toBeGreaterThanOrEqual(0.3);
      // Four separate fields: one black column and one black row cross the flag.
      const [whiteCols, whiteRows] = [new Set(xs), new Set(ys)];
      const crossCol = [...Array(size).keys()].filter(
        (x) => x > Math.min(...whiteCols) && x < Math.max(...whiteCols) && !whiteCols.has(x),
      );
      const crossRow = [...Array(size).keys()].filter(
        (y) => y > Math.min(...whiteRows) && y < Math.max(...whiteRows) && !whiteRows.has(y),
      );
      expect(crossCol.length).toBeGreaterThanOrEqual(1);
      expect(crossRow.length).toBeGreaterThanOrEqual(1);
      // Thinner bars than the page flag (16/114 and 12/72 of the flag).
      expect(crossCol.length / (maxX - minX + 1)).toBeLessThan(16 / 114);
    });
  }

  const light: Record<string, Buffer> = {
    16: readFileSync('public/favicon-light-16.png'),
    32: readFileSync('public/favicon-light-32.png'),
    180: readFileSync('public/apple-touch-icon-light.png'),
  };
  const lightIco = readFileSync('public/favicon-light.ico');
  sizes.forEach((size, i) => {
    const off = lightIco.readUInt32LE(6 + 16 * i + 12);
    light[`ico ${size}`] = lightIco.subarray(off, off + lightIco.readUInt32LE(6 + 16 * i + 8));
  });

  for (const name of Object.keys(icons)) {
    it(`${name} light: the exact inverse, a black flag on a white tile`, () => {
      const dark = decodeIcon(icons[name]);
      const inv = decodeIcon(light[name]);
      expect(inv.size).toBe(dark.size);
      for (let y = 0; y < dark.size; y++) {
        for (let x = 0; x < dark.size; x++) {
          const [r, g, b, a] = dark.px(x, y);
          expect(inv.px(x, y)).toEqual([255 - r, 255 - g, 255 - b, a]);
        }
      }
    });
  }

  it('switches the SVG icon to black on white in light mode', () => {
    const svg = readFileSync('public/favicon.svg', 'utf8');
    expect(svg).toContain('@media (prefers-color-scheme: light){.t{fill:#fff}.f{fill:#000}}');
    expect(svg).toContain('<rect class="t" width="32" height="32"');
    expect(svg).toContain('<g class="f"');
  });

  it('draws the SVG icon on the same crisp black square', () => {
    const svg = readFileSync('public/favicon.svg', 'utf8');
    expect(svg).toContain('viewBox="0 0 32 32"');
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).toContain('width="32" height="32" fill="#000"/>');
    expect(svg).not.toContain('rx=');
    expect(svg.match(/<rect x=/g)).toHaveLength(4);
  });
});

describe('light mode', () => {
  const css = readFileSync('src/style.css', 'utf8');

  it('inverts only the two colours, keeping the flag and its animation as they are', () => {
    expect(css).toMatch(/:root\s*{[^}]*--bg: #000;[^}]*--fg: #fff;/);
    expect(css).toMatch(/@media \(prefers-color-scheme: light\)\s*{\s*:root\s*{\s*--bg: #fff;\s*--fg: #000;\s*}\s*}/);
    expect(css).toMatch(/body\s*{[^}]*background: var\(--bg\);/);
    expect(css).toMatch(/\.flag-field\s*{[^}]*background: var\(--fg\);/);
    const light = css.slice(css.indexOf('@media (prefers-color-scheme: light)'));
    expect(light.slice(0, light.indexOf('}\n}') + 3)).not.toMatch(/animation|transform|opacity|filter/);
  });

  const head = () => {
    document.head.innerHTML = `
      <link rel="icon" href="/favicon.ico?v=3" media="(prefers-color-scheme: dark)">
      <link rel="icon" href="/favicon-light.ico?v=3" media="(prefers-color-scheme: light)">
      <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=3">
      <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=3" media="(prefers-color-scheme: dark)">
      <link rel="apple-touch-icon" href="/apple-touch-icon-light.png?v=3" media="(prefers-color-scheme: light)">`;
    return [...document.head.querySelectorAll<HTMLLinkElement>('link')];
  };
  const hrefs = () => [...document.head.querySelectorAll('link')].map((l) => l.getAttribute('href'));

  it('keeps only the icons for the current appearance', () => {
    const icons = head();
    syncIcons(document, true, icons);
    expect(hrefs()).toEqual(['/favicon-light.ico?v=3', '/favicon.svg?v=3&scheme=light', '/apple-touch-icon-light.png?v=3']);
    syncIcons(document, false, icons);
    expect(hrefs()).toEqual(['/favicon.ico?v=3', '/favicon.svg?v=3&scheme=dark', '/apple-touch-icon.png?v=3']);
  });

  it('swaps the icons live when the device setting changes', () => {
    head();
    let listener = () => {};
    const query = { matches: false, addEventListener: (_: string, fn: () => void) => (listener = fn) };
    const win = { document, matchMedia: (q: string) => (expect(q).toBe(LIGHT_QUERY), query) };
    followColorScheme(win as unknown as Window);
    expect(hrefs()[0]).toBe('/favicon.ico?v=3');
    query.matches = true;
    listener();
    expect(hrefs()).toEqual(['/favicon-light.ico?v=3', '/favicon.svg?v=3&scheme=light', '/apple-touch-icon-light.png?v=3']);
  });
});

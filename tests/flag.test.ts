// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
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

  it('turns the intro off for reduced motion', () => {
    const css = readFileSync('src/style.css', 'utf8');
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.flag-field\s*{\s*animation: none;/);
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

  it('ships a CNAME for the custom domain', () => {
    expect(readFileSync('public/CNAME', 'utf8').trim()).toBe('theswedishhotel.com');
  });
});

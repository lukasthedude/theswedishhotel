// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SWEDEN_PATHS, SWEDEN_VIEWBOX } from '../src/sweden-outline';
import { attachSwedenMap, createSwedenMap, MAP_SIZE, MAP_STROKE, MAP_TIMING, placeMap, playSwedenMap } from '../src/sweden';
import { createFlag } from '../src/flag';

const points = (d: string) => d.slice(1, -1).split('L').map((p) => p.split(' ').map(Number));

describe('Sweden outline', () => {
  const [, , w, h] = SWEDEN_VIEWBOX.split(' ').map(Number);

  it('is a tall, narrow country: about 0.42 as wide as it is tall', () => {
    expect(h).toBe(1000);
    expect(w / h).toBeGreaterThan(0.38);
    expect(w / h).toBeLessThan(0.46);
  });

  it('has the mainland plus Gotland and Öland, each a closed path inside the view box', () => {
    expect(Object.keys(SWEDEN_PATHS)).toEqual(['mainland', 'gotland', 'oland']);
    for (const d of Object.values(SWEDEN_PATHS)) {
      expect(d).toMatch(/^M[\d. L]+Z$/);
      for (const [x, y] of points(d)) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(w);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(h);
      }
    }
    // Detailed enough to read as Sweden, light enough to stay a few kilobytes.
    const mainland = points(SWEDEN_PATHS.mainland);
    expect(mainland.length).toBeGreaterThan(300);
    expect(Object.values(SWEDEN_PATHS).join('').length).toBeLessThan(8000);
  });

  it('starts the mainland at Skåne, its southern tip, and spans the full height', () => {
    const mainland = points(SWEDEN_PATHS.mainland);
    expect(mainland[0][1]).toBe(1000);
    expect(Math.min(...mainland.map(([, y]) => y))).toBe(0);
  });

  it('puts the islands off the south-east coast, Gotland the larger', () => {
    const box = (d: string) => {
      const p = points(d);
      const xs = p.map(([x]) => x);
      const ys = p.map(([, y]) => y);
      return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    };
    const [gotland, oland] = [box(SWEDEN_PATHS.gotland), box(SWEDEN_PATHS.oland)];
    for (const island of [gotland, oland]) {
      expect(island.y).toBeGreaterThan(h * 0.75);
      expect(island.x).toBeGreaterThan(w * 0.3);
    }
    expect(gotland.x).toBeGreaterThan(oland.x);
    expect(gotland.w * gotland.h).toBeGreaterThan(oland.w * oland.h);
  });
});

describe('Sweden map', () => {
  it('builds a hidden, decorative SVG: one plain line, no fill, gradient or heavy assets', () => {
    const map = createSwedenMap();
    expect(map.getAttribute('viewBox')).toBe(SWEDEN_VIEWBOX);
    expect(map.hasAttribute('hidden')).toBe(true);
    expect(map.getAttribute('aria-hidden')).toBe('true');
    const line = map.querySelector('.sweden-line')!;
    expect(line.getAttribute('fill')).toBe('none');
    expect(map.querySelectorAll('path')).toHaveLength(3);
    expect(line.querySelectorAll('path')).toHaveLength(3);
    expect(map.querySelectorAll('defs, linearGradient, filter, image, foreignObject, video')).toHaveLength(0);
  });

  it('centres the map on the flag on whole pixels, with a 1px line at any size', () => {
    const flag = createFlag();
    Object.defineProperty(flag, 'offsetWidth', { value: 56 });
    Object.defineProperty(flag, 'offsetHeight', { value: 37 });
    const map = createSwedenMap();
    for (const [left, top, vh] of [[167, 391, 844], [692, 418, 900], [400, 160, 390], [612, 600, 1400]]) {
      flag.style.left = `${left}px`;
      flag.style.top = `${top}px`;
      placeMap(map, flag, vh);
      const [mw, mh, ml, mt] = ['width', 'height', 'left', 'top'].map((k) => parseFloat(map.style.getPropertyValue(k)));
      for (const n of [mw, mh, ml, mt]) expect(Number.isInteger(n)).toBe(true);
      expect(mh).toBe(Math.round(Math.min(vh * MAP_SIZE.vh, MAP_SIZE.max)));
      expect(Math.abs(ml + mw / 2 - (left + 28))).toBeLessThanOrEqual(0.5);
      expect(Math.abs(mt + mh / 2 - (top + 18.5))).toBeLessThanOrEqual(0.5);
      expect(parseFloat(map.style.getPropertyValue('--stroke')) * (mh / 1000)).toBeCloseTo(MAP_STROKE, 2);
    }
  });

  type Call = { target: Element; frames: Keyframe[]; opts: KeyframeAnimationOptions };
  const record = (map: SVGSVGElement) => {
    const calls: Call[] = [];
    for (const target of [map, ...map.querySelectorAll('g, path')]) {
      (target as Element).animate = ((frames: Keyframe[], opts: KeyframeAnimationOptions) => {
        calls.push({ target, frames, opts });
        return { finished: Promise.resolve(), cancel() {} };
      }) as never;
    }
    return calls;
  };
  const win = (reduce: boolean) =>
    ({ matchMedia: (q: string) => ({ matches: reduce && q === '(prefers-reduced-motion: reduce)' }) }) as unknown as Window;
  const animated = (calls: Call[]) => new Set(calls.flatMap((c) => c.frames.flatMap((f) => Object.keys(f))));

  it('draws on, holds, then retracts and fades, animating only dash offset, opacity and transform', async () => {
    const map = createSwedenMap();
    const calls = record(map);
    await playSwedenMap(map, win(false));
    expect([...animated(calls)].sort()).toEqual(['opacity', 'strokeDashoffset', 'transform']);
    const { draw, hold, retract } = MAP_TIMING;
    const ends = calls.map((c) => (c.opts.delay ?? 0) + (c.opts.duration as number));
    expect(Math.max(...ends)).toBe(draw + hold + retract);
    // Every line draws on from nothing, and is fully drawn by the end of the draw.
    const lines = calls.filter((c) => c.target.tagName === 'path' && c.frames[1].strokeDashoffset === 0);
    expect(lines).toHaveLength(3);
    for (const c of lines) expect((c.opts.delay ?? 0) + (c.opts.duration as number)).toBe(draw);
    // The retract starts only after the hold.
    const retracts = calls.filter((c) => c.target.tagName === 'path' && c.frames[0].strokeDashoffset === 0);
    for (const c of retracts) expect(c.opts.delay).toBe(draw + hold);
    expect(map.hasAttribute('hidden')).toBe(true);
  });

  it('rests completely still between the draw and the retract: no shimmer or afterglow', async () => {
    const map = createSwedenMap();
    const calls = record(map);
    let frames = 0;
    const clock = { ...win(false), performance, requestAnimationFrame: () => ++frames } as unknown as Window;
    await playSwedenMap(map, clock);
    const { draw, hold } = MAP_TIMING;
    for (const { opts } of calls) {
      const start = opts.delay ?? 0;
      const end = start + (opts.duration as number);
      expect(end <= draw || start >= draw + hold).toBe(true);
    }
    expect(frames).toBe(0);
    expect(map.querySelectorAll('animate, animateTransform, set')).toHaveLength(0);
  });

  it('is a simple fade for reduced motion', async () => {
    const map = createSwedenMap();
    const calls = record(map);
    await playSwedenMap(map, win(true));
    expect([...animated(calls)]).toEqual(['opacity']);
    expect(calls.every((c) => c.target === map)).toBe(true);
  });

  it('plays on a flag click and ignores clicks while it plays', async () => {
    const flag = createFlag();
    const map = createSwedenMap();
    let finish = () => {};
    const done = new Promise<void>((resolve) => (finish = resolve));
    map.animate = (() => ({ finished: done, cancel() {} })) as never;
    map.querySelectorAll('g, path').forEach((el) => ((el as Element).animate = map.animate));
    const click = attachSwedenMap(flag, map, win(false));
    flag.click();
    expect(map.hasAttribute('hidden')).toBe(false);
    expect(click()).toBe(false);
    finish();
    await done;
    await new Promise((r) => setTimeout(r));
    expect(map.hasAttribute('hidden')).toBe(true);
    expect(click()).toBe(true);
  });

  it('keeps the effect out of the at-rest stylesheet and follows light mode', () => {
    const css = readFileSync('src/sweden.css', 'utf8');
    expect(css).toMatch(/\.sweden\[hidden\]\s*{\s*display: none;/);
    expect(css).toMatch(/pointer-events: none/);
    expect(css).toMatch(/@media \(prefers-color-scheme: light\)/);
    expect(readFileSync('src/main.ts', 'utf8')).toMatch(/append\(map, flag\)/);
  });

  it('is just a plain line in both modes: no glow, shadow, fill or gradient', () => {
    const css = readFileSync('src/sweden.css', 'utf8');
    expect(css).not.toMatch(/filter:|shadow\(|gradient|stop-color|--map-(glow|shine|fill)|animation:|@keyframes/);
    expect(css).toMatch(/\.sweden-line\s*{\s*stroke: var\(--map-line\);/);
    expect(css.match(/--map-line: rgba\(/g)).toHaveLength(2);
  });
});

// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { attachPress, createFlag } from '../src/flag';

const css = readFileSync('src/flag-press.css', 'utf8');
const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
const block = (selector: string, source = rules) => {
  const at = source.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return source.slice(at, source.indexOf('}', at));
};

describe('flag hover and press', () => {
  it('lifts to 1.02 with a glow on hover, only where a real pointer can hover', () => {
    const hover = rules.slice(rules.indexOf('@media (hover: hover) and (pointer: fine)'));
    expect(block('.flag:hover', hover)).toMatch(/transform: scale\(1\.02\)/);
    expect(block('.flag:hover::after', hover)).toMatch(/opacity: 1/);
    expect(rules.indexOf('.flag:hover')).toBeGreaterThan(rules.indexOf('@media (hover: hover)'));
  });

  it('presses in to 0.97 quickly and springs back with an overshoot', () => {
    expect(block('.flag.is-pressed')).toMatch(/transform: scale\(0\.97\)/);
    expect(block('.flag.is-pressed')).toMatch(/transition-duration: 110ms/);
    const spring = block('.flag').match(/cubic-bezier\(([^)]+)\)/)![1].split(',').map(Number);
    expect(spring[1]).toBeGreaterThan(1);
  });

  it('animates only transform and opacity, and keeps the glow behind the fields', () => {
    for (const [, props] of rules.matchAll(/transition(?:-property)?:\s*([^;]+);/g)) {
      for (const part of props.split(/,(?![^(]*\))/)) expect(part.trim().split(' ')[0]).toMatch(/^(transform|opacity)$/);
    }
    expect(rules).not.toMatch(/filter|width|height:|left:|top:/);
    expect(block('.flag::after')).toMatch(/z-index: -1/);
    expect(block('.flag::after')).toMatch(/opacity: 0/);
  });

  it('drops the scaling for reduced motion', () => {
    const reduced = rules.slice(rules.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toMatch(/\.flag,\s*\.flag:hover,\s*\.flag\.is-pressed\s*{\s*transform: none;/);
  });

  it('is a pointer with no tap flash, and has a glow for light mode too', () => {
    expect(block('.flag')).toMatch(/cursor: pointer/);
    expect(block('.flag')).toMatch(/-webkit-tap-highlight-color: transparent/);
    expect(rules).toMatch(/@media \(prefers-color-scheme: light\)\s*{\s*:root\s*{\s*--flag-glow:/);
  });

  it('marks the flag pressed while a mouse button or finger is down, for any release', () => {
    const flag = createFlag();
    const detach = attachPress(flag);
    const fire = (type: string, init: PointerEventInit = {}) => flag.dispatchEvent(new PointerEvent(type, init));
    for (const release of ['pointerup', 'pointercancel', 'pointerleave']) {
      fire('pointerdown', { button: 0 });
      expect(flag.classList.contains('is-pressed')).toBe(true);
      fire(release);
      expect(flag.classList.contains('is-pressed')).toBe(false);
    }
    fire('pointerdown', { button: 2 });
    expect(flag.classList.contains('is-pressed')).toBe(false);
    detach();
    fire('pointerdown', { button: 0 });
    expect(flag.classList.contains('is-pressed')).toBe(false);
  });
});

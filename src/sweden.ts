// Click the flag: an outline of Sweden traces itself behind it in a thin,
// shimmering soft grey, holds for a moment, then retracts and fades away.
import { SWEDEN_PATHS, SWEDEN_VIEWBOX } from './sweden-outline';

const SVG = 'http://www.w3.org/2000/svg';
const [, , MAP_W, MAP_H] = SWEDEN_VIEWBOX.split(' ').map(Number);

/** The map is this fraction of the viewport height tall, at most MAX px, centred on the flag. */
export const MAP_SIZE = { vh: 0.6, max: 600 } as const;

/** The outline is this many CSS pixels thick, at any size. */
export const MAP_STROKE = 1;

/**
 * Timeline in ms. The mainland draws on from Skåne, the islands join near its
 * end, everything holds, then the line retracts along itself (its start
 * chasing its end) while it fades. Apple's ease-in-out for every move.
 */
export const MAP_TIMING = {
  draw: 2400,
  islandsAt: 0.55,
  hold: 2600,
  retract: 1500,
  easing: 'cubic-bezier(0.42, 0, 0.58, 1)',
  /** prefers-reduced-motion: the whole outline simply fades in, holds and fades out. */
  fade: 600,
} as const;

/** Builds the (hidden) map: one SVG with a faint fill, the outline and its moving light. */
export function createSwedenMap(doc: Document = document): SVGSVGElement {
  const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) => {
    const node = doc.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  };

  const svg = el('svg', { class: 'sweden', viewBox: SWEDEN_VIEWBOX, 'aria-hidden': 'true', focusable: 'false' });
  svg.setAttribute('hidden', '');

  // A soft light band sweeping diagonally across the line, top-left to bottom-right.
  const shine = el('linearGradient', {
    id: 'sweden-shine',
    gradientUnits: 'userSpaceOnUse',
    x1: 0,
    y1: 0,
    x2: MAP_W,
    y2: MAP_H,
  });
  [0, 0.4, 0.5, 0.6, 1].forEach((offset) => {
    shine.appendChild(el('stop', { offset, class: offset === 0.5 ? 'sweden-shine' : 'sweden-base' }));
  });
  const defs = el('defs');
  defs.appendChild(shine);
  svg.appendChild(defs);

  const fill = el('g', { class: 'sweden-fill' });
  const line = el('g', { class: 'sweden-line', fill: 'none', stroke: 'url(#sweden-shine)' });
  for (const [name, d] of Object.entries(SWEDEN_PATHS)) {
    fill.appendChild(el('path', { d }));
    line.appendChild(el('path', { d, 'data-shape': name, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  }
  svg.append(fill, line);
  return svg;
}

/** Where the light band sits at progress t (0 = above the top-left, 1 = past the bottom-right). */
export function sweepTransform(t: number): string {
  const k = (t - 0.5) * 1.4;
  return `translate(${(k * MAP_W).toFixed(1)} ${(k * MAP_H).toFixed(1)})`;
}

/**
 * Moves the light band across the outline exactly once, timed so it leaves the
 * map as the hold ends: no second pass ever overlaps the fade. Driven by
 * requestAnimationFrame rather than SVG animation so every browser plays it alike.
 */
function sweepOnce(shine: Element, duration: number, win: Window): () => void {
  let frame = 0;
  const start = win.performance.now();
  const step = (now: number) => {
    const t = Math.min((now - start) / duration, 1);
    shine.setAttribute('gradientTransform', sweepTransform((1 - Math.cos(Math.PI * t)) / 2));
    if (t < 1) frame = win.requestAnimationFrame(step);
  };
  step(start);
  return () => win.cancelAnimationFrame(frame);
}

/** Sizes the map and centres it on the flag, on whole CSS pixels, with a constant 1px line. */
export function placeMap(map: SVGSVGElement, flag: HTMLElement, viewHeight: number): void {
  const height = Math.round(Math.min(viewHeight * MAP_SIZE.vh, MAP_SIZE.max));
  const width = Math.round((height * MAP_W) / MAP_H);
  const cx = parseFloat(flag.style.left || '0') + flag.offsetWidth / 2;
  const cy = parseFloat(flag.style.top || '0') + flag.offsetHeight / 2;
  map.style.width = `${width}px`;
  map.style.height = `${height}px`;
  map.style.left = `${Math.round(cx - width / 2)}px`;
  map.style.top = `${Math.round(cy - height / 2)}px`;
  map.style.setProperty('--stroke', `${((MAP_STROKE * MAP_H) / height).toFixed(3)}px`);
}

const reducedMotion = (win: Window) => !!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Plays the whole effect once and resolves when the map is hidden again.
 * Animates only stroke-dashoffset on the line, and opacity and transform on
 * whole layers.
 */
export async function playSwedenMap(map: SVGSVGElement, win: Window = window): Promise<void> {
  const { draw, islandsAt, hold, retract, easing, fade } = MAP_TIMING;
  const line = map.querySelector<SVGGElement>('.sweden-line')!;
  const fill = map.querySelector<SVGGElement>('.sweden-fill')!;
  const paths = [...line.querySelectorAll<SVGPathElement>('path')];
  const shine = map.querySelector('#sweden-shine');
  let stopSweep = () => {};
  map.removeAttribute('hidden');

  const animations: Animation[] = [];
  const run = (target: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) => {
    const anim = target.animate(frames, { easing, fill: 'both', ...opts });
    animations.push(anim);
  };

  if (reducedMotion(win)) {
    run(map, [{ opacity: 0 }, { opacity: 1 }], { duration: fade });
    run(map, [{ opacity: 1 }, { opacity: 0 }], { duration: fade, delay: fade + hold, fill: 'forwards' });
  } else {
    const end = draw + hold;
    run(map, [{ opacity: 0, transform: 'scale(0.985)' }, { opacity: 1, transform: 'scale(1)' }], {
      duration: draw * 0.5,
      easing: 'cubic-bezier(0, 0, 0.58, 1)',
    });
    for (const path of paths) {
      // Real lengths rather than pathLength, which some Safari versions dash wrongly.
      const length = path.getTotalLength?.() || 1;
      path.style.strokeDasharray = `${length} ${length}`;
      const island = path.dataset.shape !== 'mainland';
      const start = island ? draw * islandsAt : 0;
      run(path, [{ strokeDashoffset: length }, { strokeDashoffset: 0 }], {
        duration: draw - start,
        delay: start,
      });
      run(path, [{ strokeDashoffset: 0 }, { strokeDashoffset: -length }], {
        duration: retract,
        delay: end,
        fill: 'forwards',
      });
    }
    run(fill, [{ opacity: 0 }, { opacity: 1 }], { duration: draw * 0.4, delay: draw * 0.7 });
    run(map, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.99)' }], {
      duration: retract,
      delay: end,
      fill: 'forwards',
    });
    if (shine && 'requestAnimationFrame' in win) stopSweep = sweepOnce(shine, end, win);
  }

  await Promise.all(animations.map((a) => a.finished.catch(() => undefined)));
  stopSweep();
  map.setAttribute('hidden', '');
  for (const anim of animations) anim.cancel();
}

/** Plays the map when the flag is clicked or tapped; clicks while it plays are ignored. */
export function attachSwedenMap(flag: HTMLElement, map: SVGSVGElement, win: Window = window): () => boolean {
  let playing = false;
  const onClick = () => {
    if (playing) return false;
    playing = true;
    playSwedenMap(map, win).finally(() => (playing = false));
    return true;
  };
  flag.addEventListener('click', onClick);
  return onClick;
}

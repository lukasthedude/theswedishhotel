// White Nordic-cross flag: four white fields separated by a cross whose two bars
// are exactly the same thickness (14 units). Geometry is in flag units; every edge
// is an even number of units, so at the page's 0.5px per unit (see .flag in
// style.css) each edge lands on a whole pixel and both bars are 7px.
export const FLAG_VIEWBOX = '0 0 112 74';
export const FLAG_FIELDS: ReadonlyArray<readonly [x: number, y: number, w: number, h: number]> = [
  [0, 0, 34, 30],
  [48, 0, 64, 30],
  [0, 44, 34, 30],
  [48, 44, 64, 30],
];

/** Optical centering: the flag sits this fraction of the viewport height above the middle. */
export const FLAG_LIFT = 0.045;

/**
 * Intro timing, in milliseconds. The page holds its plain background for DELAY,
 * then each field is revealed over DURATION, the next one STAGGER later.
 */
export const INTRO = { delay: 300, stagger: 160, duration: 1100 } as const;

/** Ease-out (cubic): quick at first, settling softly. */
export const introEase = (p: number): number => 1 - (1 - p) ** 3;

/**
 * The flag is plain HTML blocks rather than SVG: browsers composite transformed
 * and fading HTML elements on the GPU, while SVG children are repainted every
 * frame with sub-pixel anti-aliasing, which shimmers.
 */
export function createFlag(doc: Document = document): HTMLElement {
  const flag = doc.createElement('div');
  flag.className = 'flag';
  flag.setAttribute('role', 'img');
  flag.setAttribute('aria-label', 'The Swedish Hotel');
  FLAG_FIELDS.forEach(([x, y, w, h], i) => {
    const field = doc.createElement('span');
    field.className = 'flag-field';
    const vars = {
      '--x': x,
      '--y': y,
      '--w': w,
      '--h': h,
      // Stagger index and the direction away from the cross (see playIntro).
      '--i': i,
      '--dx': x === 0 ? -1 : 1,
      '--dy': y === 0 ? -1 : 1,
    };
    for (const [name, value] of Object.entries(vars)) field.style.setProperty(name, String(value));
    flag.appendChild(field);
  });
  return flag;
}

/**
 * Keyframes that reveal a w x h CSS px field from its corner at the cross outward
 * (dx/dy point away from the cross). The field is always drawn at full colour:
 * only a clip grows, never opacity or a transform, so there are no grey in-between
 * states. Every clip edge sits on a whole device pixel and holds until the next
 * one (step-end), so edges never anti-alias into grey either.
 */
export function revealKeyframes(w: number, h: number, dx: number, dy: number, dpr = 1, samples = 600): Keyframe[] {
  const [W, H] = [Math.round(w * dpr), Math.round(h * dpr)];
  const clip = (hx: number, hy: number) => {
    const [x, y] = [`${hx / dpr}px`, `${hy / dpr}px`];
    // inset(top right bottom left): hide the side away from the cross.
    return `inset(${dy < 0 ? y : '0px'} ${dx > 0 ? x : '0px'} ${dy > 0 ? y : '0px'} ${dx < 0 ? x : '0px'})`;
  };
  const frames: Keyframe[] = [];
  let last = '';
  for (let s = 0; s <= samples; s++) {
    const p = s / samples;
    const e = introEase(p);
    const value = clip(W - Math.round(W * e), H - Math.round(H * e));
    if (value !== last) frames.push({ offset: p, clipPath: value, easing: 'step-end' });
    last = value;
  }
  frames[frames.length - 1] = { offset: 1, clipPath: clip(0, 0) };
  return frames;
}

/**
 * Plays the intro: after a short beat of plain background, the four fields open
 * from the cross outward, one after another. Fill mode is backwards only: a field
 * is hidden while it waits, and once revealed no animation applies, so at rest it
 * is a plain, solid block. Skipped for reduced motion.
 */
export function playIntro(flag: HTMLElement, win: Window = window): Animation[] {
  if (win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return [];
  const dpr = win.devicePixelRatio || 1;
  return [...flag.querySelectorAll<HTMLElement>('.flag-field')].map((field, i) => {
    const [dx, dy] = ['--dx', '--dy'].map((n) => Number(field.style.getPropertyValue(n)));
    return field.animate(revealKeyframes(field.offsetWidth, field.offsetHeight, dx, dy, dpr), {
      duration: INTRO.duration,
      delay: INTRO.delay + i * INTRO.stagger,
      fill: 'backwards',
    });
  });
}

/**
 * Centres the flag (lifted by FLAG_LIFT) on whole CSS pixels. Flex centering and a
 * vh-based transform both leave fractional offsets that blur and shimmer the edges,
 * especially while a mobile browser's toolbar resizes the viewport.
 */
export function placeFlag(flag: HTMLElement, viewWidth: number, viewHeight: number): void {
  const left = Math.round((viewWidth - flag.offsetWidth) / 2);
  const top = Math.round((viewHeight - flag.offsetHeight) / 2 - viewHeight * FLAG_LIFT);
  flag.style.left = `${left}px`;
  flag.style.top = `${top}px`;
}

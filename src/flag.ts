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
export const FLAG_LIFT = 0.015;

/**
 * Intro timing: the page holds its plain background for DELAY ms, then the whole
 * flag fades in over DURATION ms with Apple's standard ease-in-out curve.
 */
export const INTRO = { delay: 300, duration: 1500, easing: 'cubic-bezier(0.42, 0, 0.58, 1)' } as const;

/** The intro's only keyframes: the whole flag's opacity, nothing else. */
export const FADE_KEYFRAMES: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }];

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
  FLAG_FIELDS.forEach(([x, y, w, h]) => {
    const field = doc.createElement('span');
    field.className = 'flag-field';
    const vars = { '--x': x, '--y': y, '--w': w, '--h': h };
    for (const [name, value] of Object.entries(vars)) field.style.setProperty(name, String(value));
    flag.appendChild(field);
  });
  return flag;
}

/**
 * Plays the intro: after a short beat of plain background, the whole flag simply
 * fades in, drawn in its one solid colour (pure white or black) the whole time.
 * Only the flag element's opacity animates, as one layer: no transform, scale,
 * movement, blur or stagger. Fill mode is backwards only: the flag is hidden while
 * it waits, and once in no animation applies, so at rest it is four plain, solid
 * blocks. Skipped for reduced motion.
 */
export function playIntro(flag: HTMLElement, win: Window = window): Animation[] {
  if (win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return [];
  const { delay, duration, easing } = INTRO;
  return [flag.animate(FADE_KEYFRAMES, { duration, delay, easing, fill: 'backwards' })];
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

/**
 * Press feedback for the flag (see src/flag-press.css): it gets `is-pressed` while
 * a mouse button or finger is down on it, and springs back on release. A class
 * rather than :active, which iOS Safari doesn't apply reliably on touch.
 * Returns a function that detaches the listeners.
 */
export function attachPress(flag: HTMLElement): () => void {
  const down = (event: PointerEvent) => {
    if (event.button === 0) flag.classList.add('is-pressed');
  };
  const up = () => flag.classList.remove('is-pressed');
  const ups = ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'] as const;
  flag.addEventListener('pointerdown', down);
  ups.forEach((type) => flag.addEventListener(type, up));
  return () => {
    flag.removeEventListener('pointerdown', down);
    ups.forEach((type) => flag.removeEventListener(type, up));
  };
}

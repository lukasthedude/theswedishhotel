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
 * Intro timing, in milliseconds: the page holds its plain background for DELAY,
 * then the whole flag is revealed at once over DURATION.
 */
export const INTRO = { delay: 300, duration: 900 } as const;

/** Gentle ease-out (cubic): opens quickly, then settles softly. */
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
 * Keyframes that reveal a w x h CSS px flag from its centre outward, all of it at
 * once. The flag is always drawn at full colour: only a clip grows, never opacity
 * or a transform, so there are no grey or blurred in-between states and nothing
 * moves. Every clip edge sits on a whole device pixel and holds until the next one
 * (step-end), so edges never anti-alias into grey either.
 */
export function revealKeyframes(w: number, h: number, dpr = 1, samples = 600): Keyframe[] {
  const [W, H] = [Math.round(w * dpr), Math.round(h * dpr)];
  const px = (v: number) => `${v / dpr}px`;
  const clip = (hiddenX: number, hiddenY: number) => {
    const [l, t] = [Math.floor(hiddenX / 2), Math.floor(hiddenY / 2)];
    // inset(top right bottom left), split evenly around the centre.
    return `inset(${px(t)} ${px(hiddenX - l)} ${px(hiddenY - t)} ${px(l)})`;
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
 * Plays the intro: after a short beat of plain background, the whole flag opens
 * from its centre in one calm reveal. Fill mode is backwards only: the flag is
 * hidden while it waits, and once revealed no animation applies, so at rest it is
 * four plain, solid blocks. Skipped for reduced motion.
 */
export function playIntro(flag: HTMLElement, win: Window = window): Animation[] {
  if (win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return [];
  const frames = revealKeyframes(flag.offsetWidth, flag.offsetHeight, win.devicePixelRatio || 1);
  return [flag.animate(frames, { duration: INTRO.duration, delay: INTRO.delay, fill: 'backwards' })];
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

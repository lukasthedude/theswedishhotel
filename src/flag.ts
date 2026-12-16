// White Nordic-cross flag: four white fields separated by an off-centre cross.
// Geometry is in flag units; every edge is an even number of units, so at the
// page's 0.5px per unit (see .flag in style.css) each edge lands on a whole pixel.
export const FLAG_VIEWBOX = '0 0 114 72';
export const FLAG_FIELDS: ReadonlyArray<readonly [x: number, y: number, w: number, h: number]> = [
  [0, 0, 34, 30],
  [50, 0, 64, 30],
  [0, 42, 34, 30],
  [50, 42, 64, 30],
];

/** Optical centering: the flag sits this fraction of the viewport height above the middle. */
export const FLAG_LIFT = 0.045;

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
      // Stagger index and outward drift direction for the intro animation (see style.css).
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

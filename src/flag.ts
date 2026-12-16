const SVG_NS = 'http://www.w3.org/2000/svg';

// White Nordic-cross flag: four white fields separated by an off-centre cross.
export const FLAG_VIEWBOX = '0 0 114 72';
export const FLAG_FIELDS: ReadonlyArray<readonly [x: number, y: number, w: number, h: number]> = [
  [0, 0, 34, 30],
  [50, 0, 64, 30],
  [0, 42, 34, 30],
  [50, 42, 64, 30],
];

export function createFlag(doc: Document = document): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', FLAG_VIEWBOX);
  svg.setAttribute('class', 'flag');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'The Swedish Hotel');
  FLAG_FIELDS.forEach(([x, y, w, h], i) => {
    const rect = doc.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('class', 'flag-field');
    // Stagger index and outward drift direction for the intro animation (see style.css).
    rect.style.setProperty('--i', String(i));
    rect.style.setProperty('--dx', x === 0 ? '-1' : '1');
    rect.style.setProperty('--dy', y === 0 ? '-1' : '1');
    rect.setAttribute('x', String(x));
    rect.setAttribute('y', String(y));
    rect.setAttribute('width', String(w));
    rect.setAttribute('height', String(h));
    svg.appendChild(rect);
  });
  return svg;
}

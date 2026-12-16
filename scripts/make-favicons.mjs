// Writes the favicon set, all from one vector design:
//   favicon.svg                      primary icon, vector, switches itself between
//                                    dark and light with a prefers-color-scheme query
//   favicon.ico                      16, 32 and 48 px
//   favicon-{32,48,96,192,512}.png   sharp PNGs (192 and 512 also feed site.webmanifest)
//   apple-touch-icon.png             180 px
// plus a -light twin of each raster icon for light mode (the exact inverse: black
// flag on a white tile).
//   node scripts/make-favicons.mjs
//
// Every size is the same vector shapes as favicon.svg, rasterised straight onto
// that size's own pixel grid instead of scaling one bitmap: each edge lands on a
// whole pixel, so there is no smoothing, no grey fringe and no blur at any size.
// The tile is a pure square (no rounded corners) that the flag fills edge to edge:
// the four flag fields reach all four sides, so the tile colour shows only as the
// cross. Both bars are exactly the same thickness, 1/8 of the tile like the page
// flag's bars are 1/8 of its width (14/112), snapped to an even number of pixels
// so the horizontal bar sits exactly in the middle. The vertical bar keeps the
// flag's offset toward the hoist (left : right field = 34 : 64).
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

export const PNG_SIZES = [32, 48, 96, 192, 512];
export const ICO_SIZES = [16, 32, 48];
export const APPLE_SIZE = 180;

// The flag's columns [left, crossStart, crossEnd, right] and rows
// [top, crossStart, crossEnd, bottom] on a size x size pixel grid.
export const grid = (size) => {
  const bar = 2 * Math.round(size / 16);
  const left = Math.round(((size - bar) * 34) / 98);
  const top = (size - bar) / 2;
  return { x: [0, left, left + bar, size], y: [0, top, top + bar, size] };
};

const fields = ({ x: [x0, a, b, x1], y: [y0, c, d, y1] }) => [
  [x0, y0, a - x0, c - y0],
  [b, y0, x1 - b, c - y0],
  [x0, d, a - x0, y1 - d],
  [b, d, x1 - b, y1 - d],
];

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

// 8-bit RGBA, fully opaque: black tile with white flag fields, or inverted.
const png = (size, light = false) => {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) raw[py * stride + 1 + px * 4 + 3] = 255;
  }
  for (const [x, y, w, h] of fields(grid(size))) {
    for (let py = y; py < y + h; py++) raw.fill(255, py * stride + 1 + x * 4, py * stride + 1 + (x + w) * 4);
  }
  if (light) {
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const at = py * stride + 1 + px * 4;
        for (let c = 0; c < 3; c++) raw[at + c] = 255 - raw[at + c];
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

// ICO with PNG-compressed entries (supported by every current browser and OS).
const ico = (sizes, light = false) => {
  const images = sizes.map((size) => png(size, light));
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // icon
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((size, i) => {
    const e = 6 + 16 * i;
    header[e] = size % 256;
    header[e + 1] = size % 256;
    header.writeUInt16LE(1, e + 4); // colour planes
    header.writeUInt16LE(32, e + 6); // bits per pixel
    header.writeUInt32LE(images[i].length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += images[i].length;
  });
  return Buffer.concat([header, ...images]);
};

// The SVG uses the 32px grid, so browsers draw it pixel-exact in tabs.
const svg = () => {
  const rects = fields(grid(32))
    .map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`)
    .join('');
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges">' +
    '<style>.t{fill:#000}.f{fill:#fff}@media (prefers-color-scheme: light){.t{fill:#fff}.f{fill:#000}}</style>' +
    `<rect class="t" width="32" height="32" fill="#000"/><g class="f" fill="#fff">${rects}</g></svg>\n`
  );
};

const out = (name) => new URL(`../public/${name}`, import.meta.url);
writeFileSync(out('favicon.svg'), svg());
for (const [suffix, light] of [['', false], ['-light', true]]) {
  writeFileSync(out(`favicon${suffix}.ico`), ico(ICO_SIZES, light));
  for (const size of PNG_SIZES) writeFileSync(out(`favicon${suffix}-${size}.png`), png(size, light));
  writeFileSync(out(`apple-touch-icon${suffix}.png`), png(APPLE_SIZE, light));
}

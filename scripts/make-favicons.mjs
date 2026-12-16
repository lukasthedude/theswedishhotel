// Writes the favicon set: favicon.svg, favicon.ico (16/32/48), favicon-16.png,
// favicon-32.png and apple-touch-icon.png (180), plus a -light twin of each
// raster icon for light mode (the exact inverse: black flag on a white tile).
// favicon.svg switches itself with a prefers-color-scheme media query.
//   node scripts/make-favicons.mjs
//
// Each size is drawn on its own pixel grid as a pure square tile (no rounded
// corners) that the flag fills edge to edge: the four flag fields reach all four
// sides, so the tile colour shows only as the cross. Both bars are exactly the
// same thickness, 1/8 of the tile like the page flag's bars are 1/8 of its width
// (14/112), snapped to whole pixels. The vertical bar keeps the flag's offset
// toward the hoist (left : right field = 34 : 64) and the horizontal bar sits in
// the middle, so the edges stay crisp and the cross reads clearly even at 16px.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

// For each tile size: the flag's columns [left, crossStart, crossEnd, right]
// and rows [top, crossStart, crossEnd, bottom], in whole pixels.
export const ICONS = {
  16: { x: [0, 5, 7, 16], y: [0, 7, 9, 16] }, // 2px bars
  32: { x: [0, 10, 14, 32], y: [0, 14, 18, 32] }, // 4px bars
  48: { x: [0, 15, 21, 48], y: [0, 21, 27, 48] }, // 6px bars
  180: { x: [0, 55, 77, 180], y: [0, 79, 101, 180] }, // 22px bars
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
  for (const [x, y, w, h] of fields(ICONS[size])) {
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
  const rects = fields(ICONS[32])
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
writeFileSync(out('favicon.ico'), ico([16, 32, 48]));
writeFileSync(out('favicon-16.png'), png(16));
writeFileSync(out('favicon-32.png'), png(32));
writeFileSync(out('apple-touch-icon.png'), png(180));
writeFileSync(out('favicon-light.ico'), ico([16, 32, 48], true));
writeFileSync(out('favicon-light-16.png'), png(16, true));
writeFileSync(out('favicon-light-32.png'), png(32, true));
writeFileSync(out('apple-touch-icon-light.png'), png(180, true));

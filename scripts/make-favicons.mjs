// Writes the favicon set: a plain, solid square tile with nothing drawn inside.
//   favicon.svg                      primary icon, vector; a prefers-color-scheme
//                                    query makes it pitch black (#000) in light
//                                    appearance and plain white (#fff) in dark, so
//                                    it always stands out against the tab bar
//   favicon.ico                      16, 32 and 48 px, solid black
//   favicon-{32,48,96,192,512}.png   solid black (192 and 512 also feed site.webmanifest)
//   apple-touch-icon.png             180 px, solid black
//   node scripts/make-favicons.mjs
//
// The tile keeps the earlier flag icon's outline exactly: a pure square (no
// rounded corners) filling the whole canvas at every size, fully opaque.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

export const PNG_SIZES = [32, 48, 96, 192, 512];
export const ICO_SIZES = [16, 32, 48];
export const APPLE_SIZE = 180;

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

// 8-bit RGBA, fully opaque solid black.
const png = (size) => {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) raw[py * stride + 1 + px * 4 + 3] = 255;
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
const ico = (sizes) => {
  const images = sizes.map((size) => png(size));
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

// Solid square on the 32px grid: black unless the device is in dark appearance.
// Browsers that ignore the query get the black version.
const svg = () =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges">' +
  '<style>rect{fill:#000}@media (prefers-color-scheme: dark){rect{fill:#fff}}</style>' +
  '<rect width="32" height="32" fill="#000"/></svg>\n';

const out = (name) => new URL(`../public/${name}`, import.meta.url);
writeFileSync(out('favicon.svg'), svg());
writeFileSync(out('favicon.ico'), ico(ICO_SIZES));
for (const size of PNG_SIZES) writeFileSync(out(`favicon-${size}.png`), png(size));
writeFileSync(out('apple-touch-icon.png'), png(APPLE_SIZE));

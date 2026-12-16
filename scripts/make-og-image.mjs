// Writes public/og-image.png: the white flag centred on pitch black, 1200x630.
// Pure Node (no dependencies) so the artwork is pixel-exact and reproducible:
//   node scripts/make-og-image.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const W = 1200;
const H = 630;
// px per flag unit: the 114x72 flag becomes about 233x147, leaving generous black around it
const UNIT = 2.04;
const FIELDS = [
  [0, 0, 34, 30],
  [50, 0, 64, 30],
  [0, 42, 34, 30],
  [50, 42, 64, 30],
];
const ox = (W - 114 * UNIT) / 2;
// Same optical lift as the page: 4.5% of the height above true center.
const oy = (H - 72 * UNIT) / 2 - H * 0.045;

// Greyscale, 8-bit, one filter byte per row.
const raw = Buffer.alloc((W + 1) * H);
for (const [x, y, w, h] of FIELDS) {
  // Round each edge so the fields stay crisp at a fractional scale.
  const [x0, x1] = [Math.round(ox + x * UNIT), Math.round(ox + (x + w) * UNIT)];
  const [y0, y1] = [Math.round(oy + y * UNIT), Math.round(oy + (y + h) * UNIT)];
  for (let py = y0; py < y1; py++) {
    const row = py * (W + 1) + 1;
    raw.fill(255, row + x0, row + x1);
  }
}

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

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 0; // greyscale

writeFileSync(
  new URL('../public/og-image.png', import.meta.url),
  Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]),
);

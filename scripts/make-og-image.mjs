// Writes public/og-image.png: the white flag centred on pitch black, 1200x630.
// Pure Node (no dependencies) so the artwork is pixel-exact and reproducible:
//   node scripts/make-og-image.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const W = 1200;
const H = 630;
// px per flag unit: the 112x74 flag becomes 192x128, leaving generous black around it.
// 1.72 also makes both leftover margins even, so the flag can sit exactly centred.
const UNIT = 1.72;
// The page's flag (src/flag.ts) in flag units: fields 34 and 64 wide, 30 tall,
// with both cross bars 14 units. Each size is rounded once and laid out
// cumulatively, so the two bars come out exactly the same thickness in pixels.
const [left, bar, right, field] = [34, 14, 64, 30].map((u) => Math.round(u * UNIT));
const [fw, fh] = [left + bar + right, field + bar + field];
// Exactly centred both ways: no optical lift, and no half-pixel rounding.
if ((W - fw) % 2 || (H - fh) % 2) throw new Error(`flag ${fw}x${fh} cannot be centred exactly`);
const ox = (W - fw) / 2;
const oy = (H - fh) / 2;
const FIELDS = [
  [ox, oy, left, field],
  [ox + left + bar, oy, right, field],
  [ox, oy + field + bar, left, field],
  [ox + left + bar, oy + field + bar, right, field],
];

// Greyscale, 8-bit, one filter byte per row.
const raw = Buffer.alloc((W + 1) * H);
for (const [x, y, w, h] of FIELDS) {
  for (let py = y; py < y + h; py++) {
    const row = py * (W + 1) + 1;
    raw.fill(255, row + x, row + x + w);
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

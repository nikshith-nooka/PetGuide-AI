// Draws the PNG app icons from the same shapes as public/icon.svg (a cream paw on the brand plum), with no
// dependencies: shapes are filled with 4x4 supersampling and written as PNG with node:zlib.
// `node scripts/make_icons.ts` writes public/icons/{icon-192,icon-512,maskable-512,apple-touch-icon}.png.
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const BG = [0x63, 0x3c, 0x70], FG = [0xff, 0xf7, 0xf0]; // #633C70, #FFF7F0 (icon.svg)
// Paw pads in the 512 x 512 space of icon.svg: [cx, cy, rx, ry]
const PADS = [[256, 318, 92, 78], [152, 222, 38, 48], [360, 222, 38, 48], [208, 148, 36, 46], [304, 148, 36, 46]];

/** Icon pixels. `rounded`: the SVG's rounded corners with a transparent outside; otherwise full-bleed (maskable and
 *  Apple touch icons, which the system crops itself). All paw pads lie within 165 px of the centre, inside the 205 px
 *  safe circle a maskable icon needs, so one drawing serves both. */
function draw(size: number, rounded: boolean): Buffer {
  const S = 4, k = 512 / size, px = Buffer.alloc(size * size * 4);
  const inRect = (x: number, y: number) => {
    if (!rounded) return true;
    const r = 112, cx = Math.min(Math.max(x, r), 512 - r), cy = Math.min(Math.max(y, r), 512 - r);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  };
  const inPaw = (x: number, y: number) => PADS.some(([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let cover = 0, paw = 0;
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const x = (i + (sx + 0.5) / S) * k, y = (j + (sy + 0.5) / S) * k;
      if (inRect(x, y)) { cover++; if (inPaw(x, y)) paw++; }
    }
    const o = (j * size + i) * 4, t = cover ? paw / cover : 0;
    for (let c = 0; c < 3; c++) px[o + c] = Math.round(BG[c] + (FG[c] - BG[c]) * t);
    px[o + 3] = Math.round((255 * cover) / (S * S));
  }
  return px;
}

function png(size: number, rgba: Buffer): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); // filter 0 per row
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const out = new URL('../public/icons/', import.meta.url);
mkdirSync(out, { recursive: true });
for (const [name, size, rounded] of [['icon-192', 192, true], ['icon-512', 512, true], ['maskable-512', 512, false], ['apple-touch-icon', 180, false]] as const) {
  writeFileSync(new URL(`${name}.png`, out), png(size, draw(size, rounded)));
  console.log(`public/icons/${name}.png ${size}x${size}`);
}

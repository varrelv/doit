// Rasterizes the doit mark to PNG (no dependencies) for apple-touch-icon. Usage: node scripts/make-icon.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
const N = 180, SS = 4, S = N / 64; // icon drawn on a 64-unit grid; iOS applies its own corner mask
const bg = [31, 77, 58], ink = [246, 243, 236], gold = [216, 192, 138];
function shade(x, y) { // x,y in 64-unit space
  const d = Math.hypot(x - 28, y - 36);
  if (Math.abs(d - 12) <= 2.5) return ink;
  const cx = Math.min(Math.max(y, 14), 46); if (Math.hypot(x - 40, y - cx) <= 2.5) return ink;
  if (Math.hypot(x - 49, y - 18) <= 3.5) return gold;
  return bg;
}
const raw = Buffer.alloc((N * 3 + 1) * N);
for (let py = 0; py < N; py++) {
  raw[py * (N * 3 + 1)] = 0;
  for (let px = 0; px < N; px++) {
    const acc = [0, 0, 0];
    for (let i = 0; i < SS; i++) for (let j = 0; j < SS; j++) { const c = shade((px + (i + 0.5) / SS) / S, (py + (j + 0.5) / SS) / S); acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; }
    const o = py * (N * 3 + 1) + 1 + px * 3;
    for (let k = 0; k < 3; k++) raw[o + k] = Math.round(acc[k] / (SS * SS));
  }
}
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(N, 0); ihdr.writeUInt32BE(N, 4); ihdr[8] = 8; ihdr[9] = 2;
writeFileSync('public/apple-touch-icon.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log('wrote public/apple-touch-icon.png');

/**
 * Dynamic OpenGraph image generator — zero dependencies.
 * Renders 1200×630 PNGs (gradient + pixel-font wordmark) with a hand-rolled
 * PNG encoder. Extend `renderGameOg(gameId)` for per-game dynamic images
 * (call it from a Vite dev middleware or a serverless /api/og endpoint).
 *
 * Run: node scripts/generate-og.mjs
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const W = 1200;
const H = 630;

// --- tiny 5×7 pixel font (uppercase + digits + a few symbols) ----------------
const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '5': ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
};

function drawText(buf, text, x, y, scale, [r, g, b]) {
  let cx = x;
  for (const ch of text.toUpperCase()) {
    const glyph = FONT[ch];
    if (!glyph) {
      cx += 6 * scale;
      continue;
    }
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row][col] !== '1') continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const px = cx + col * scale + sx;
            const py = y + row * scale + sy;
            if (px < 0 || px >= W || py < 0 || py >= H) continue;
            const i = (py * W + px) * 3;
            buf[i] = r;
            buf[i + 1] = g;
            buf[i + 2] = b;
          }
        }
      }
    }
    cx += 6 * scale;
  }
  return cx;
}

const crcTable = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc32 = (bytes) => {
  let c = -1;
  for (const b of bytes) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};

function encodePng(buf) {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0; // filter: none
    buf.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Render the arcade wordmark card. */
function renderHome() {
  const buf = Buffer.alloc(W * H * 3);
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const top = [7, 7, 15];
  const mid = [16, 8, 38];
  const bot = [7, 7, 15];
  for (let y = 0; y < H; y++) {
    const c = y < H / 2 ? mix(top, mid, y / (H / 2)) : mix(mid, bot, (y - H / 2) / (H / 2));
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      // diagonal neon sweep
      const sweep = Math.max(0, 1 - Math.abs(x - y * 1.4 - 200) / 260) * 0.12;
      buf[i] = Math.min(255, c[0] + sweep * 0);
      buf[i + 1] = Math.min(255, c[1] + 255 * sweep);
      buf[i + 2] = Math.min(255, c[2] + 255 * sweep);
    }
  }
  // glowing orbs
  const orbs = [
    [980, 150, 90, [0, 229, 255]],
    [1100, 420, 60, [255, 45, 149]],
    [860, 500, 40, [163, 255, 18]],
  ];
  for (const [ox, oy, or, [r, g, b]] of orbs) {
    for (let y = Math.max(0, oy - or); y < Math.min(H, oy + or); y++) {
      for (let x = Math.max(0, ox - or); x < Math.min(W, ox + or); x++) {
        const d = Math.hypot(x - ox, y - oy) / or;
        if (d > 1) continue;
        const a = Math.pow(1 - d, 2);
        const i = (y * W + x) * 3;
        buf[i] = Math.min(255, buf[i] + r * a);
        buf[i + 1] = Math.min(255, buf[i + 1] + g * a);
        buf[i + 2] = Math.min(255, buf[i + 2] + b * a);
      }
    }
  }
  drawText(buf, 'NOVA', 80, 220, 24, [255, 255, 255]);
  drawText(buf, 'ARCADE', 80, 400, 24, [0, 229, 255]);
  drawText(buf, 'INSTANT GAMES - ZERO LOADING - 5 TITLES', 84, 578, 4, [255, 255, 255]);
  return encodePng(buf);
}

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'og');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'home.png'), renderHome());
console.log('wrote public/og/home.png');

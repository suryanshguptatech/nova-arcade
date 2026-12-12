/*
 * Renders public/favicon.svg into every icon the site needs:
 *   favicon-16x16.png / favicon-32x32.png   browser tabs (transparent corners)
 *   favicon.ico                             classic fallback (16 + 32 + 48)
 *   apple-touch-icon.png (180)              iOS home screen (opaque, iOS masks it)
 *   icon-192.png / icon-512.png             Android home screen + web manifest
 *   scripts/icon-preview.png                contact sheet for eyeballing small sizes
 *
 * Run: LD_LIBRARY_PATH=... node scripts/generate-icons.mjs
 */
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const svg = readFileSync('public/favicon.svg', 'utf8');
const browser = await chromium.launch();

async function render(size, opaque) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(
    `<html><head><style>html,body{margin:0;width:100%;height:100%;background:${opaque ? '#070b16' : 'transparent'}}svg{display:block;width:100%;height:100%}</style></head><body>${svg}</body></html>`,
  );
  const buf = await page.screenshot({ omitBackground: !opaque, clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
  return buf;
}

const png16 = await render(16, false);
const png32 = await render(32, false);
const png48 = await render(48, false);
const apple = await render(180, true);
const png192 = await render(192, true);
const png512 = await render(512, true);

writeFileSync('public/favicon-16x16.png', png16);
writeFileSync('public/favicon-32x32.png', png32);
writeFileSync('public/apple-touch-icon.png', apple);
writeFileSync('public/icon-192.png', png192);
writeFileSync('public/icon-512.png', png512);

// PNG-compressed ICO (supported by every current browser)
const entries = [
  { size: 16, buf: png16 },
  { size: 32, buf: png32 },
  { size: 48, buf: png48 },
];
const header = Buffer.alloc(6);
header.writeUInt16LE(1, 2); // icon type
header.writeUInt16LE(entries.length, 4);
const dir = Buffer.alloc(16 * entries.length);
let offset = 6 + dir.length;
entries.forEach(({ size, buf }, i) => {
  const o = i * 16;
  dir[o] = size;
  dir[o + 1] = size;
  dir.writeUInt16LE(1, o + 4);
  dir.writeUInt16LE(32, o + 6);
  dir.writeUInt32LE(buf.length, o + 8);
  dir.writeUInt32LE(offset, o + 12);
  offset += buf.length;
});
writeFileSync('public/favicon.ico', Buffer.concat([header, dir, ...entries.map((e) => e.buf)]));

// contact sheet: the icon at real sizes on light and dark strips
const sheet = await browser.newPage({ viewport: { width: 760, height: 300 }, deviceScaleFactor: 2 });
const tile = (size) => `<img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" width="${size}" height="${size}" style="image-rendering:auto;margin:0 ${Math.max(10, 28 - size / 3)}px">`;
await sheet.setContent(
  `<html><body style="margin:0;font:12px/1 sans-serif -apple-system,Segoe UI,Roboto,Arial;color:#555">
    <div style="height:150px;background:#f3f4f6;display:flex;align-items:center;justify-content:center">${tile(16)}${tile(24)}${tile(32)}${tile(48)}${tile(64)}<span style="margin-left:16px">light tab bar: 16 / 24 / 32 / 48 / 64 px</span></div>
    <div style="height:150px;background:#1c1c24;display:flex;align-items:center;justify-content:center;color:#9ca3af">${tile(16)}${tile(24)}${tile(32)}${tile(48)}${tile(64)}<span style="margin-left:16px">dark tab bar</span></div>
  </body></html>`,
);
mkdirSync('scripts', { recursive: true });
await sheet.screenshot({ path: 'scripts/icon-preview.png' });
await browser.close();
console.log('icons written: favicon.ico, favicon-16/32.png, apple-touch-icon.png, icon-192/512.png, scripts/icon-preview.png');

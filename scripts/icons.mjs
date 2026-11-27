// Renders app/icon.svg (a stamp-red bookmark ribbon on paper) to the PNG
// and ICO files the platforms need. The outputs are committed, so building
// the app doesn't need this script; run it again after editing the SVG:
//   node scripts/icons.mjs
// Uses the installed Chrome through Playwright (no browser download).

import { readFile, writeFile } from "node:fs/promises";
import { crc32, deflateSync } from "node:zlib";

import { chromium } from "@playwright/test";

const svg = await readFile(new URL("../app/icon.svg", import.meta.url), "utf8");
const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();

async function render(size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>*{margin:0}img{display:block}</style><img src="${src}" width="${size}" height="${size}">`,
  );
  await page.locator("img").evaluate((img) => img.decode());
  return page.screenshot({ clip: { x: 0, y: 0, width: size, height: size } });
}

// The same drawing as an RGBA PNG. Chrome's screenshots of an opaque image
// are RGB, and ICO decoders (Next's included) only take RGBA PNGs.
async function renderRgba(size, source = src) {
  const pixels = await page.evaluate(
    async ({ src, size }) => {
      const img = new Image(size, size);
      img.src = src;
      await img.decode();
      const ctx = Object.assign(document.createElement("canvas"), { width: size, height: size }).getContext("2d");
      ctx.drawImage(img, 0, 0, size, size);
      return Array.from(ctx.getImageData(0, 0, size, size).data);
    },
    { src: source, size },
  );
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    // Each row starts with filter type 0 (none).
    Buffer.from(pixels.slice(y * size * 4, (y + 1) * size * 4)).copy(raw, y * (size * 4 + 1) + 1);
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
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.writeUInt8(8, 8); // bit depth
  ihdr.writeUInt8(6, 9); // colour type: RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const out = (path) => new URL(`../${path}`, import.meta.url);

// The artwork fills the square and keeps the ribbon's notch inside the
// maskable safe zone (the centred 80% circle), so one drawing serves both
// purposes; the files are separate because the manifest lists them apart.
for (const size of [192, 512]) {
  const png = await render(size);
  await writeFile(out(`public/icons/icon-${size}.png`), png);
  await writeFile(out(`public/icons/maskable-${size}.png`), png);
}
// iOS: 180×180, opaque (the paper background fills it).
await writeFile(out("app/apple-icon.png"), await render(180));

// favicon.ico with RGBA PNG entries at 16, 32 and 48.
const entries = [];
for (const size of [16, 32, 48]) entries.push({ size, png: await renderRgba(size) });
const header = Buffer.alloc(6 + 16 * entries.length);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(entries.length, 4);
let offset = header.length;
entries.forEach(({ size, png }, i) => {
  const at = 6 + 16 * i;
  header.writeUInt8(size, at); // width
  header.writeUInt8(size, at + 1); // height
  header.writeUInt8(0, at + 2); // palette
  header.writeUInt8(0, at + 3); // reserved
  header.writeUInt16LE(1, at + 4); // colour planes
  header.writeUInt16LE(32, at + 6); // bits per pixel
  header.writeUInt32LE(png.length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += png.length;
});
await writeFile(out("app/favicon.ico"), Buffer.concat([header, ...entries.map((e) => e.png)]));

// The notification badge (Android's status bar): only the shape counts,
// drawn in white on transparent, the ribbon centred with some air. The
// full-colour icon there would show as a white square.
const badgeSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="M184 54H328V458L256 398L184 458Z" fill="#fff"/></svg>`;
const badgeSrc = `data:image/svg+xml;base64,${Buffer.from(badgeSvg).toString("base64")}`;
await writeFile(out("public/icons/badge-96.png"), await renderRgba(96, badgeSrc));

await browser.close();
console.log("Icons written.");

// Draws the KontoMate logo (src/components/Logo.tsx, public/favicon.svg) as PNG app icons
// and favicon.ico — no dependencies. Usage: node scripts/generate-icons.mjs
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const pub = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public");
const YELLOW = [0xfc, 0xd5, 0x35];
const INK = [0x18, 0x1a, 0x20];

// The mark in a 64×64 box (same coordinates as the SVG).
const SHAPES = [
  [[17, 13], [27, 13], [27, 51], [17, 51]], // stem
  [[27, 33], [47.5, 51], [35.5, 51], [27, 43.5]], // lower leg
  [[22.3, 35.6], [37.1, 18.9], [33.8, 16.1], [47, 13], [45.8, 26.5], [42.5, 23.7], [27.7, 40.4]], // rising-arrow arm
];

const inPoly = (x, y, poly) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

const inRoundRect = (x, y, size, r) => {
  if (r === 0) return x >= 0 && y >= 0 && x <= size && y <= size;
  const cx = Math.min(Math.max(x, r), size - r), cy = Math.min(Math.max(y, r), size - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};

/** size px; maskable = full-bleed square with the mark shrunk into the safe zone. */
function draw(size, { maskable = false } = {}) {
  const radius = maskable ? 0 : size * (14 / 64);
  const scale = maskable ? 0.72 : 1; // safe zone: central 80% circle
  const offset = (64 - 64 * scale) / 2;
  const px = Buffer.alloc(size * size * 4);
  const S = 4; // 4×4 supersampling
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let bg = 0, ink = 0;
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const fx = x + (sx + 0.5) / S, fy = y + (sy + 0.5) / S;
      if (!inRoundRect(fx, fy, size, radius)) continue;
      bg++;
      const u = ((fx / size) * 64 - offset) / scale, v = ((fy / size) * 64 - offset) / scale;
      if (SHAPES.some((p) => inPoly(u, v, p))) ink++;
    }
    const i = (y * size + x) * 4;
    const t = bg ? ink / bg : 0;
    for (let c = 0; c < 3; c++) px[i + c] = Math.round(YELLOW[c] + (INK[c] - YELLOW[c]) * t);
    px[i + 3] = Math.round((bg / (S * S)) * 255);
  }
  return px;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (const b of buf) { let c = (crc ^ b) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, opts) {
  const px = draw(size, opts);
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
/** ICO with PNG-compressed entries (supported by every current browser). */
function ico(sizes) {
  const images = sizes.map((s) => png(s));
  const header = Buffer.alloc(6); header.writeUInt16LE(1, 2); header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const dir = images.map((img, i) => {
    const e = Buffer.alloc(16); const s = sizes[i];
    e[0] = s >= 256 ? 0 : s; e[1] = s >= 256 ? 0 : s; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
    e.writeUInt32LE(img.length, 8); e.writeUInt32LE(offset, 12); offset += img.length;
    return e;
  });
  return Buffer.concat([header, ...dir, ...images]);
}

const write = (name, buf) => { fs.writeFileSync(path.join(pub, name), buf); console.log(name, buf.length, "bytes"); };
write("favicon.ico", ico([16, 32, 48]));
write("icons/icon-192.png", png(192));
write("icons/icon-512.png", png(512));
write("icons/icon-maskable-512.png", png(512, { maskable: true }));
// The desktop installers (electron-builder makes .ico and .icns from it; macOS wants 1024).
write("../build-resources/icon.png", png(1024));
write("icons/apple-touch-icon.png", png(180, { maskable: true })); // iOS rounds the corners itself

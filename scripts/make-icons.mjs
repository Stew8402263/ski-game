// Draws the placeholder Home Screen icon in code and saves it as PNG files
// in icons/. Uses only Node's built-in zlib, no libraries. Run once with
// `node scripts/make-icons.mjs`; the PNGs are committed, so the game itself
// never needs this script.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const SIZES = [180, 192, 512];
const SUPERSAMPLE = 4; // smooth edges

/** Colour of the icon at (u, v), both 0..1 from the top-left. */
function colourAt(u, v) {
  // Sky: lighter towards the horizon.
  let c = mix([62, 140, 220], [170, 220, 250], v);
  // Back mountain, blue-grey.
  if (v > ridge(u, 0.18, 0.62, 0.42)) c = [190, 210, 230];
  // Front mountain, snow white with a shaded right side.
  const peakX = 0.42;
  const front = ridge(u, peakX, 0.3, 0.6);
  if (v > front) c = u > peakX + (v - 0.3) * 0.15 ? [218, 230, 242] : [250, 252, 255];
  // Snowy ground.
  if (v > 0.8) c = [245, 249, 253];
  // Ski track: a gentle S curve down the front slope.
  const trackX = peakX + 0.06 + Math.sin((v - 0.35) * 9) * 0.07 * (v - 0.3) * 2.2;
  if (v > 0.38 && Math.abs(u - trackX) < 0.012 + (v - 0.38) * 0.02) c = [40, 110, 190];
  return c;
}

/** Height of a triangular peak at x (0 = top of icon). */
function ridge(x, peakX, peakY, halfWidth) {
  return peakY + (Math.abs(x - peakX) / halfWidth) * (1 - peakY);
}

function mix(a, b, t) {
  return a.map((x, i) => Math.round(x + (b[i] - x) * t));
}

function drawIcon(size) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0; // PNG row filter: none
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      for (let sy = 0; sy < SUPERSAMPLE; sy++) {
        for (let sx = 0; sx < SUPERSAMPLE; sx++) {
          const c = colourAt((x + (sx + 0.5) / SUPERSAMPLE) / size, (y + (sy + 0.5) / SUPERSAMPLE) / size);
          sum[0] += c[0]; sum[1] += c[1]; sum[2] += c[2];
        }
      }
      const n = SUPERSAMPLE * SUPERSAMPLE;
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = Math.round(sum[0] / n);
      raw[o + 1] = Math.round(sum[1] / n);
      raw[o + 2] = Math.round(sum[2] / n);
    }
  }
  return encodePng(size, size, raw);
}

function encodePng(width, height, raw) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB, no transparency (iPhone icons must be opaque)
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

for (const size of SIZES) {
  writeFileSync(new URL(`../icons/icon-${size}.png`, import.meta.url), drawIcon(size));
  console.log(`icons/icon-${size}.png`);
}

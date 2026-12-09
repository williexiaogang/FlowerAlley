/**
 * preview-bellflower.mjs — 把风铃草点云投影成 PNG，用来对照参考图检查花形。
 *
 * 仅读取 src/generators.js 的几何体，不依赖浏览器与 WebGL。上排是盛放状态
 * （着色器 uBloom=1 时即为 position），下排是半开状态（按着色器同样的
 * smoothstep 在 aBud 与 position 之间插值）。输出写入 preview-shots/。
 *
 *   node scripts/preview-bellflower.mjs [文件名]
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createBellflowerGeometry, FLOWER_PRESETS } from '../src/generators.js';

const OUT = join(process.cwd(), 'preview-shots');
mkdirSync(OUT, { recursive: true });

const geometry = createBellflowerGeometry({ ...FLOWER_PRESETS.bellflower, hero: true });
const attr = (name) => geometry.getAttribute(name).array;
const position = attr('position');
const bud = attr('aBud');
const color = attr('aColor');
const alpha = attr('aAlpha');
const part = attr('aPart');
const total = position.length / 3;

const PANEL = 760;
const WORLD = { xMin: -1.25, xMax: 1.25, yMin: -0.75, yMax: 1.75 };
const VIEWS = [
  { name: 'side', tilt: 0.38 },
  { name: 'mouth', tilt: 1.05 },
  { name: 'top', tilt: 1.5708 },
];
const ROWS = [1, 0.45].map((bloom) => {
  const t = Math.min(1, Math.max(0, (bloom - 0.20) / 0.68));
  return { bloom, mix: t * t * (3 - 2 * t) };
});
const W = PANEL * VIEWS.length;
const H = PANEL * ROWS.length;
const buffer = new Float32Array(W * H * 3);

function splat(px, py, r, g, b, intensity) {
  const rad = 2;
  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      const x = Math.round(px) + dx;
      const y = Math.round(py) + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const w = Math.exp(-((x - px) ** 2 + (y - py) ** 2) * 1.1) * intensity;
      const i = (y * W + x) * 3;
      buffer[i] += r * w;
      buffer[i + 1] += g * w;
      buffer[i + 2] += b * w;
    }
  }
}

ROWS.forEach((row, rowIndex) => {
  VIEWS.forEach((view, panelIndex) => {
    const cos = Math.cos(view.tilt);
    const sin = Math.sin(view.tilt);
    const x0 = panelIndex * PANEL;
    const y0 = rowIndex * PANEL;
    for (let i = 0; i < total; i++) {
      const x = bud[i * 3] + (position[i * 3] - bud[i * 3]) * row.mix;
      const y = bud[i * 3 + 1] + (position[i * 3 + 1] - bud[i * 3 + 1]) * row.mix;
      const z = bud[i * 3 + 2] + (position[i * 3 + 2] - bud[i * 3 + 2]) * row.mix;
      const ry = y * cos - z * sin;
      const rz = y * sin + z * cos;
      const sx = x0 + (x - WORLD.xMin) / (WORLD.xMax - WORLD.xMin) * PANEL;
      const sy = y0 + (WORLD.yMax - ry) / (WORLD.yMax - WORLD.yMin) * PANEL;
      const depth = 0.42 + 0.58 * Math.min(1, Math.max(0, (rz + 0.9) / 1.8));
      const gain = alpha[i] * depth * (part[i] > 6.5 ? 0.20 : 0.34);
      splat(sx, sy, color[i * 3], color[i * 3 + 1], color[i * 3 + 2], gain);
    }
  });
});

// —— 轮廓数值：钟腹、裂缺、瓣尖的半径与高度，用来量化“像不像钟形花冠” ——
function rimStats() {
  const lobes = FLOWER_PRESETS.bellflower.petalCount;
  let tip = { radius: 0, y: 0 };
  let sinus = { radius: 0, y: 0 };
  for (let i = 0; i < total; i++) {
    if (part[i] < 6.5 || part[i] > 7.5) continue;
    const radius = Math.hypot(position[i * 3], position[i * 3 + 2]);
    const y = position[i * 3 + 1];
    const lobe = 0.5 + 0.5 * Math.cos(Math.atan2(position[i * 3 + 2], position[i * 3]) * lobes);
    if (lobe > 0.99 && radius > tip.radius) tip = { radius, y };
    if (lobe < 0.03 && y > sinus.y) sinus = { radius, y };
  }
  const round = (v) => ({ radius: +v.radius.toFixed(3), y: +v.y.toFixed(3) });
  return { tip: round(tip), sinus: round(sinus), flare: +(tip.radius / sinus.radius).toFixed(3) };
}
console.log(JSON.stringify({ points: total, rim: rimStats() }, null, 2));

// —— 最小 PNG 编码（RGB8） ——
const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (const byte of bytes) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}
const raw = Buffer.alloc((W * 3 + 1) * H);
for (let y = 0; y < H; y++) {
  raw[y * (W * 3 + 1)] = 0;
  for (let x = 0; x < W * 3; x++) {
    const v = buffer[y * W * 3 + x];
    raw[y * (W * 3 + 1) + 1 + x] = Math.round(255 * Math.pow(Math.min(1, v), 1 / 2.2));
  }
}
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', Buffer.from([(W >> 24) & 255, (W >> 16) & 255, (W >> 8) & 255, W & 255,
    (H >> 24) & 255, (H >> 16) & 255, (H >> 8) & 255, H & 255, 8, 2, 0, 0, 0])),
  chunk('IDAT', deflateSync(raw, { level: 6 })),
  chunk('IEND', Buffer.alloc(0)),
]);
const file = join(OUT, process.argv[2] || 'bellflower.png');
writeFileSync(file, png);
console.log(file);

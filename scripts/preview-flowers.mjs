/**
 * preview-flowers.mjs — 把所有花种的点云投影成对照图，用来在不开浏览器的情况下检查花形。
 *
 * 只读取 src/ 里的几何体，不依赖 WebGL。每个花种占 2×2 格：上排盛放、下排半开，
 * 左列正面、右列斜视。半开状态按着色器同样的 smoothstep 在 aBud 与 position 之间插值。
 *
 *   node scripts/preview-flowers.mjs                 # 全部花种，每 4 种一张图
 *   node scripts/preview-flowers.mjs sunflower tulip # 只画指定花种
 *   node scripts/preview-flowers.mjs --field         # 改画远景花的点数
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import {
  createFlowerGeometry, createDaffodilGeometry, createBellflowerGeometry, createCypressVineGeometry,
  FLOWER_PRESETS,
} from '../src/generators.js';
import * as extra from '../src/generators-extra.js';

const GENERATORS = {
  camellia: createFlowerGeometry,
  narcissus: createDaffodilGeometry,
  bellflower: createBellflowerGeometry,
  cypress: createCypressVineGeometry,
  sunflower: extra.createSunflowerGeometry,
  cherry: extra.createCherryGeometry,
  tulip: extra.createTulipGeometry,
  hydrangea: extra.createHydrangeaGeometry,
  lotus: extra.createLotusGeometry,
  lily: extra.createLilyGeometry,
  dandelion: extra.createDandelionGeometry,
  orchid: extra.createOrchidGeometry,
  spiderlily: extra.createSpiderLilyGeometry,
};

const args = process.argv.slice(2);
const field = args.includes('--field');
const types = args.filter((arg) => !arg.startsWith('--'));
// 還沒實作的花種會是 undefined，直接跳過。
const list = (types.length ? types : Object.keys(GENERATORS)).filter((type) => GENERATORS[type]);
const OUT = join(process.cwd(), 'preview-shots');
mkdirSync(OUT, { recursive: true });

const PANEL = 340;
const BLOOMS = [1, 0.45];
const TILTS = [0, 0.85];
const smooth = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// 与着色器一致的半开插值：part 9/10 用各自的延迟，其余用整体进度近似。
function samplePoint(geometry, i, bloom, phase) {
  const position = geometry.getAttribute('position').array;
  const bud = geometry.getAttribute('aBud').array;
  const part = geometry.getAttribute('aPart').array[i];
  const meta = geometry.getAttribute('aMeta').array;
  let mix = smooth(bloom, 0.20, 0.88);
  let alpha = 1;
  let swell = 0;
  if (part > 8.5 && part < 9.5) {
    const local = smooth(bloom, meta[i * 4], Math.min(1, meta[i * 4] + 0.62));
    mix = local;
    alpha = meta[i * 4 + 1] + (1 - meta[i * 4 + 1]) * local;
    swell = Math.sin(local * Math.PI) * 0.08;
  } else if (part > 9.5) {
    if (meta[i * 4 + 1] > 0.5) {
      const open = smooth(bloom, meta[i * 4], Math.min(1, meta[i * 4] + 0.55));
      mix = open;
      alpha = (0.14 + 0.86 * open) * (1 - smooth(phase, 4.25, 5.45));
      swell = Math.sin(open * Math.PI) * 0.10;
    } else {
      const grow = smooth(bloom, 0.30, 0.64);
      mix = grow;
      alpha = grow * 0.92;
    }
  }
  return {
    x: bud[i * 3] + (position[i * 3] - bud[i * 3]) * mix,
    y: bud[i * 3 + 1] + (position[i * 3 + 1] - bud[i * 3 + 1]) * mix,
    z: bud[i * 3 + 2] + (position[i * 3 + 2] - bud[i * 3 + 2]) * mix,
    swell,
    alpha,
  };
}

function renderSheet(sheetTypes, sheetIndex) {
  const W = PANEL * TILTS.length * sheetTypes.length;
  const H = PANEL * BLOOMS.length;
  const buffer = new Float32Array(W * H * 3);
  const report = [];

  function splat(px, py, r, g, b, intensity) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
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

  sheetTypes.forEach((type, typeIndex) => {
    const geometry = GENERATORS[type]({ ...FLOWER_PRESETS[type], hero: !field });
    const position = geometry.getAttribute('position').array;
    const color = geometry.getAttribute('aColor').array;
    const alpha = geometry.getAttribute('aAlpha').array;
    const part = geometry.getAttribute('aPart').array;
    const total = position.length / 3;
    // 取景：盛放状态的上半部分（花冠与花茎上段），四格共用同一视窗。
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < total; i++) {
      if (position[i * 3 + 1] < -1.1) continue;
      minX = Math.min(minX, position[i * 3]);
      maxX = Math.max(maxX, position[i * 3]);
      minY = Math.min(minY, position[i * 3 + 1]);
      maxY = Math.max(maxY, position[i * 3 + 1]);
    }
    const span = Math.max(maxX - minX, maxY - minY) * 1.08;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    report.push({ type, points: total, span: +span.toFixed(2) });

    BLOOMS.forEach((bloom, rowIndex) => {
      TILTS.forEach((tilt, colIndex) => {
        const cos = Math.cos(tilt);
        const sin = Math.sin(tilt);
        const x0 = (typeIndex * TILTS.length + colIndex) * PANEL;
        const y0 = rowIndex * PANEL;
        const phase = bloom >= 1 ? 3.6 : 2.4;
        for (let i = 0; i < total; i++) {
          const p = samplePoint(geometry, i, bloom, phase);
          const ry = p.y * cos - p.z * sin;
          const rz = p.y * sin + p.z * cos;
          const sx = x0 + (p.x * (1 + p.swell) - cx) / span * PANEL + PANEL / 2;
          const sy = y0 + (cy - ry) / span * PANEL + PANEL / 2;
          if (sx < x0 || sx >= x0 + PANEL || sy < y0 || sy >= y0 + PANEL) continue;
          const depth = 0.45 + 0.55 * Math.min(1, Math.max(0, (rz + 1.0) / 2.0));
          const gain = alpha[i] * p.alpha * depth * (part[i] > 6.5 && part[i] < 7.5 ? 0.20 : 0.30);
          splat(sx, sy, color[i * 3], color[i * 3 + 1], color[i * 3 + 2], gain);
        }
      });
    });
  });

  // —— 最小 PNG 编码（RGB8） ——
  const crcTable = new Uint32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc32 = (bytes) => {
    let c = 0xffffffff;
    for (const byte of bytes) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, crc]);
  };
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
  const file = join(OUT, `flowers-${sheetIndex}.png`);
  writeFileSync(file, png);
  console.log(file, JSON.stringify(report));
}

for (let i = 0; i < list.length; i += 4) renderSheet(list.slice(i, i + 4), i / 4 + 1);

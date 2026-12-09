/**
 * bench-generators.mjs — 量一下首屏要生成多少粒子、花多少毫秒。
 *
 * scene.js 会在启动时把四种花（主花 + 8 朵远景）全部生成一遍，
 * 这里按同样的种子与数量复现，用于判断是否值得改成按需生成。
 *
 *   node scripts/bench-generators.mjs
 */
import {
  createFlowerGeometry, createDaffodilGeometry, createBellflowerGeometry,
  createCypressVineGeometry, FLOWER_PRESETS,
} from '../src/generators.js';

const generators = {
  camellia: createFlowerGeometry,
  narcissus: createDaffodilGeometry,
  bellflower: createBellflowerGeometry,
  cypress: createCypressVineGeometry,
};

const report = {};
let totalMs = 0;
let totalPoints = 0;
for (const [type, generator] of Object.entries(generators)) {
  const started = performance.now();
  let points = 0;
  points += generator({ ...FLOWER_PRESETS[type], seed: 71, hero: true }).userData.fullCount;
  for (let i = 0; i < 8; i++) {
    points += generator({ ...FLOWER_PRESETS[type], seed: 71 + 129 + i * 17 }).userData.fullCount;
  }
  const ms = performance.now() - started;
  report[type] = { ms: Math.round(ms), points };
  totalMs += ms;
  totalPoints += points;
}
console.log(JSON.stringify({ ...report, total: { ms: Math.round(totalMs), points: totalPoints } }, null, 2));

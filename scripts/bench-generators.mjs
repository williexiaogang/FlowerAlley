// 单独测量每种花首次切换时的生成工作量（主花和 8 朵远景）。
import { GENERATORS } from './flower-generators.mjs';
import { FLOWER_PRESETS } from '../src/generators.js';

const report = {};
for (const [type, generator] of Object.entries(GENERATORS)) {
  const preset = FLOWER_PRESETS[type];
  const samples = [];
  let points;
  for (let run = 0; run < 3; run++) {
    const started = performance.now();
    points = generator({ ...preset, hero: true }).userData.fullCount;
    for (let i = 0; i < 8; i++) {
      points += generator({ ...preset, seed: preset.seed + 129 + i * 17 }).userData.fullCount;
    }
    samples.push(performance.now() - started);
  }
  report[type] = { meanMs: Math.round(samples.reduce((a, b) => a + b) / samples.length), points };
}
console.table(report);

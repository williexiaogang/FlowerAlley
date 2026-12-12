import test from 'node:test';
import assert from 'node:assert/strict';
import { GENERATORS } from './flower-generators.mjs';
import { FLOWER_PRESETS } from '../src/generators.js';
import { PETAL_RANGES } from '../src/generators-extra.js';
import { shots } from '../src/camera.js';

test('页面预设、预览生成器与运镜覆盖相同花种', () => {
  const types = Object.keys(FLOWER_PRESETS).sort();
  assert.deepEqual(Object.keys(GENERATORS).sort(), types);
  assert.deepEqual(Object.keys(shots).sort(), types);
});

for (const [type, generate] of Object.entries(GENERATORS)) {
  test(type + ' · 固定种子与参数边界', () => {
    const preset = FLOWER_PRESETS[type];
    const range = PETAL_RANGES[type] ?? { min: 3, max: 12 };
    const hero = generate({ ...preset, hero: true });
    const copy = generate({ ...preset, hero: true });
    assert.deepEqual(hero.attributes.position.array, copy.attributes.position.array);
    copy.dispose();
    for (const geometry of [
      hero,
      generate({ ...preset, petalCount: range.min, layerCount: 1, density: 0.4, leafCount: 0 }),
      generate({ ...preset, petalCount: range.max, layerCount: 5, density: 1.5, leafCount: 8 }),
    ]) {
      assert.ok(geometry.userData.fullCount > 0);
      for (const [name, attribute] of Object.entries(geometry.attributes)) {
        assert.equal(attribute.count, geometry.userData.fullCount, name);
        assert.ok(attribute.array.every(Number.isFinite), name);
      }
      geometry.dispose();
    }
  });
}

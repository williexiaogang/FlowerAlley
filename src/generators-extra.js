import * as THREE from 'three';
import { FLOWER_PRESETS, flowerSettings, mulberry32, shufflePoints } from './generators.js';

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const smoothstep = THREE.MathUtils.smoothstep;

// —— 各花种「花瓣 / 裂片」滑杆的范围与标签：切换花种时面板跟着调整 ——
// 「层数」沿用 1–5，语义由各花种自行定义（轮数、小花环数、绒球大小等）。
export const PETAL_RANGES = {
  sunflower: { min: 8, max: 34, label: '舌状花', unit: ' 枚' },
  cherry: { min: 3, max: 8, label: '花瓣', unit: ' 枚' },
  tulip: { min: 3, max: 8, label: '花被片', unit: ' 枚' },
  hydrangea: { min: 3, max: 6, label: '小花花瓣', unit: ' 瓣' },
  lotus: { min: 5, max: 12, label: '花瓣', unit: ' 枚' },
  lily: { min: 3, max: 8, label: '花被片', unit: ' 枚' },
  dandelion: { min: 16, max: 72, label: '种子数量', unit: ' 颗' },
  orchid: { min: 1, max: 5, label: '花朵数量', unit: ' 朵' },
  spiderlily: { min: 3, max: 9, label: '小花数量', unit: ' 朵' },
};

// 新花的生成器没有读取的参数：面板切到这些花种时把对应滑杆收起来，避免出现「拉了没反应」的控件。
export const UNUSED_PARAMS = {
  sunflower: ['tubeRatio'],
  cherry: ['tubeRatio'],
  tulip: ['tubeRatio', 'curl', 'layerCount'],
  hydrangea: ['tubeRatio', 'centerSize'],
  lotus: ['tubeRatio'],
  lily: ['tubeRatio', 'layerCount'],
  dandelion: ['tubeRatio'],
  orchid: ['tubeRatio'],
  spiderlily: ['tubeRatio', 'centerSize'],
};

export const EXTRA_PRESETS = {
  sunflower: {
    color: '#f4c534', petalCount: 21, corollaLength: 1.25, corollaWidth: 1,
    opening: 0.75, curl: 0.20, layerCount: 1, tubeRatio: 0, centerSize: 1,
    stemHeight: 3.0, leafCount: 3, leafWidth: 1.2, density: 1, seed: 71,
  },
  cherry: {
    color: '#f7d9e3', petalCount: 5, corollaLength: 0.95, corollaWidth: 1.1,
    opening: 0.90, curl: 0.15, layerCount: 1, tubeRatio: 0.10, centerSize: 1,
    stemHeight: 2.4, leafCount: 2, leafWidth: 0.7, density: 1, seed: 71,
  },
  tulip: {
    color: '#9c55c4', petalCount: 6, corollaLength: 1.45, corollaWidth: 1,
    opening: 0.75, curl: 0.20, layerCount: 1, tubeRatio: 0.50, centerSize: 1,
    stemHeight: 1.6, leafCount: 3, leafWidth: 1, density: 1, seed: 71,
  },
  hydrangea: {
    color: '#8eb2ea', petalCount: 4, corollaLength: 1.0, corollaWidth: 1.25,
    opening: 0.80, curl: 0.10, layerCount: 3, tubeRatio: 0, centerSize: 1,
    stemHeight: 2.2, leafCount: 2, leafWidth: 1.3, density: 1, seed: 71,
  },
  lotus: {
    color: '#f5b3c8', petalCount: 9, corollaLength: 1.30, corollaWidth: 0.95,
    opening: 0.80, curl: 0.20, layerCount: 3, tubeRatio: 0.10, centerSize: 1,
    stemHeight: 3.0, leafCount: 2, leafWidth: 1.2, density: 1, seed: 71,
  },
  lily: {
    color: '#f7e6ec', petalCount: 3, corollaLength: 1.35, corollaWidth: 1.0,
    opening: 0.90, curl: 0.75, layerCount: 1, tubeRatio: 0.25, centerSize: 1,
    stemHeight: 3.0, leafCount: 4, leafWidth: 0.5, density: 1, seed: 71,
  },
  dandelion: {
    color: '#f2f5fb', petalCount: 48, corollaLength: 1.15, corollaWidth: 1,
    opening: 0.90, curl: 0.10, layerCount: 2, tubeRatio: 0, centerSize: 1,
    stemHeight: 2.6, leafCount: 2, leafWidth: 1, density: 1, seed: 71,
  },
  orchid: {
    color: '#f6ecf4', petalCount: 3, corollaLength: 1.0, corollaWidth: 1.1,
    opening: 0.85, curl: 0.30, layerCount: 1, tubeRatio: 0, centerSize: 1,
    stemHeight: 3.0, leafCount: 3, leafWidth: 1.1, density: 1, seed: 71,
  },
  spiderlily: {
    color: '#e2333f', petalCount: 6, corollaLength: 1.15, corollaWidth: 1,
    opening: 0.90, curl: 0.80, layerCount: 1, tubeRatio: 0, centerSize: 1,
    stemHeight: 3.0, leafCount: 0, leafWidth: 0.6, density: 1, seed: 71,
  },
};

Object.assign(FLOWER_PRESETS, EXTRA_PRESETS);

// —— 点云容器：与 generators.js 的四个生成器同一套属性与洗牌逻辑 ——
// 新花一律用 part 9（通用花部）与 part 10（蒲公英），形状由几何体决定。
export function createCloud(type, options) {
  const settings = flowerSettings(type, options);
  const range = PETAL_RANGES[type];
  // flowerSettings 把花瓣数限制在山茶的 3–12，新花按自己的范围重新取值（没传就用预设值）。
  if (range) settings.petalCount = Math.round(clamp(options.petalCount ?? FLOWER_PRESETS[type].petalCount, range.min, range.max));
  const hero = settings.hero === true;
  const rand = mulberry32(settings.seed);
  const data = { position: [], bud: [], color: [], size: [], seed: [], alpha: [], part: [], petal: [], meta: [] };
  const count = (heroCount, fieldCount) => Math.max(1, Math.round((hero ? heroCount : fieldCount) * settings.density));

  function point(x, y, z, color, size, alpha = 1, part = 9, petalData = null, metaData = null, budData = null) {
    data.position.push(x, y, z);
    data.bud.push(...(budData || [x, y, z]));
    data.color.push(color.r, color.g, color.b);
    data.size.push(size);
    data.seed.push(rand());
    data.alpha.push(alpha);
    data.part.push(part);
    data.petal.push(...(petalData || [0, 0, 0, 0]));
    data.meta.push(...(metaData || [0, 0, 0, 0]));
  }

  function finish() {
    const shuffled = shufflePoints(data, rand);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(shuffled.position, 3));
    geometry.setAttribute('aBud', new THREE.BufferAttribute(shuffled.bud, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(shuffled.color, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(shuffled.size, 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(shuffled.seed, 1));
    geometry.setAttribute('aAlpha', new THREE.BufferAttribute(shuffled.alpha, 1));
    geometry.setAttribute('aPart', new THREE.BufferAttribute(shuffled.part, 1));
    geometry.setAttribute('aPetal', new THREE.BufferAttribute(shuffled.petal, 4));
    geometry.setAttribute('aMeta', new THREE.BufferAttribute(shuffled.meta, 4));
    geometry.computeBoundingSphere();
    geometry.userData.fullCount = shuffled.size.length;
    geometry.userData.flowerParams = { ...settings };
    return geometry;
  }

  return { type, settings, hero, rand, count, point, finish };
}

// 花轴朝 +z（花面朝向镜头）与花轴朝 +y（花口向上）两种摆位。
const placeZ = (angle, radial, side, axial) => [
  Math.cos(angle) * radial - Math.sin(angle) * side,
  Math.sin(angle) * radial + Math.cos(angle) * side,
  axial,
];
const placeY = (angle, radial, side, axial) => [
  Math.cos(angle) * radial - Math.sin(angle) * side,
  axial,
  Math.sin(angle) * radial + Math.cos(angle) * side,
];

// —— 中脉走向：仰角随 s 变化（0 = 贴花轴，π/2 = 平展，大于 π/2 = 向后反卷），沿弧长积分成折线 ——
function buildSpine(length, angleAt, steps = 20, radial0 = 0, axial0 = 0) {
  const spine = [[radial0, axial0]];
  for (let i = 1; i <= steps; i++) {
    const angle = angleAt((i - 0.5) / steps);
    const [radial, axial] = spine[i - 1];
    spine.push([radial + Math.sin(angle) * length / steps, axial + Math.cos(angle) * length / steps]);
  }
  return spine;
}

function spineAt(spine, s) {
  const steps = spine.length - 1;
  const f = clamp(s, 0, 1) * steps;
  const i = Math.min(steps - 1, Math.floor(f));
  const t = f - i;
  return [spine[i][0] + (spine[i + 1][0] - spine[i][0]) * t, spine[i][1] + (spine[i + 1][1] - spine[i][1]) * t];
}

// —— 花苞表面：沿花轴的卵形，u 是沿轴位置，angle 是周向，v 决定横向偏移 ——
function budSurface(place, { radius, height, base = 0, power = 0.65, squash = 0.3 }) {
  return (u, v, angle) => {
    const r = 0.02 + radius * Math.pow(Math.sin(Math.PI * clamp(u, 0.02, 0.98)), power);
    return place(angle, r, v * radius * squash, base + height * u);
  };
}

// —— 通用花瓣：轮廓 / 脉纹 / 填充三类采样，瓣尖提亮、根部压暗，和山茶同一套亮度逻辑 ——
// profile(u) 返回半宽系数；notch 控制瓣尖中央的凹陷深度。
function addPetal(cloud, {
  angle, width, profile, spine, colorAt, budAt, place = placeZ,
  delay = 0, budAlpha = 0.14, light = 1, samples = 100, size = 0.016,
  cup = 0, twist = 0, rimShare = 0.40, veinShare = 0.35,
  rimBoost = 1.7, veinBoost = 1.0, fillBoost = 0.5, notch = 0, part = 9, meta = null,
}) {
  const { rand, point } = cloud;
  const rimPairs = Math.floor(samples * rimShare / 2);
  const veinSegments = 4 + Math.floor(rand() * 3);
  for (let i = 0; i < samples; i++) {
    // 两侧边缘各自等距取样，避免纯随机分布留下断口。
    const onRim = i < rimPairs * 2;
    let u = onRim ? (Math.floor(i / 2) + rand() * 0.5) / rimPairs : rand();
    const onVein = !onRim && rand() * (1 - rimShare) < veinShare;
    let v = rand() * 2 - 1;
    if (onRim) v = (i % 2 ? -1 : 1) * (0.97 + rand() * 0.03);
    else if (onVein) v = Math.round(v * veinSegments) / veinSegments + (rand() - 0.5) * 0.03;
    // 将顶缘沿中线向内折，保留从两侧到缺刻的连续轮廓。
    if (notch) {
      if (onRim && u > 0.79) {
        v *= (1 - u) / 0.21;
        u = 1;
      } else if (onRim) u /= 0.79;
      u *= 1 - notch * Math.pow(1 - Math.abs(v), 3);
    }
    const half = width * profile(u);
    const [radial, axial] = spineAt(spine, u);
    const side = v * half;
    const [x, y, z] = place(angle, radial, side, axial - cup * v * v * half + side * twist * u + (rand() - 0.5) * 0.014);
    const rim = smoothstep(u, 0.25, 0.92);
    const boost = onRim ? rimBoost * (0.56 + 0.78 * rim) : (onVein ? veinBoost * (0.5 + 0.5 * rim) : fillBoost);
    point(x, y, z, colorAt(u, v).multiplyScalar(0.86 + rand() * 0.24), size * (onRim ? 1.77 : 1.28 + rand() * 0.85),
      boost * (0.58 + rand() * 0.42), part, [u, v, angle, 0], meta || [delay, budAlpha, light, 0], budAt(u, v, angle));
  }
}

// —— 花茎与叶片：broad 是山茶那种侧生平展叶，blade 是郁金香、兰花那种从基部直立的带状叶 ——
export function addStem(cloud, {
  leafBase, top = -0.14, bend = 0.14, offsetZ = -0.10,
  leafStyle = 'broad', leafRoot = 'along', leafLength = 0.72, leafLift = 0.34, leafHalf = 0.14,
  stemAlpha = 0.39, stemCount = [850, 260], leafCount = [350, 90], stem = true, leaves = true, leafTotal = null,
  leafBaseStart = 0.82, leafBaseSpread = 0.14, stemX = null,
}) {
  const { settings, rand, count, point, type } = cloud;
  const height = settings.stemHeight;
  const woody = type === 'cherry';
  const stemColor = woody ? new THREE.Color(0x96674e) : leafBase;
  const radius = type === 'sunflower' ? 0.041 : woody ? 0.029 : 0.018;
  const axisX = (t) => Math.sin(t * 2.2) * bend + (woody ? 0.66 * t + 0.08 * Math.sin(t * 8) : 0);
  const stemSamples = stem ? count(...stemCount) : 0;
  for (let i = 0; i < stemSamples; i++) {
    const t = (i + rand()) / stemSamples;
    const a = i * GOLDEN;
    const r = radius * (0.70 + 0.45 * t);
    const fade = type === 'sunflower' ? smoothstep(t * height, 0.25, 1.52) : 1;
    const color = stemColor.clone().multiplyScalar(1.24 + Math.cos(a) * 0.37);
    point(axisX(t) + r * Math.cos(a), top - t * height, offsetZ + r * Math.sin(a),
      color, 0.019 + rand() * 0.012, (stemAlpha + rand() * 0.34) * fade, 2);
  }

  const samples = leaves ? count(...leafCount) : 0;
  const firstLeaf = Math.min(height * 0.74,
    ({ sunflower: 1.87, cherry: 1.35, hydrangea: 0.95, lily: 1.28 })[type] ?? 0.55);
  const total = leaves ? (leafTotal ?? settings.leafCount) : 0;
  for (let leaf = 0; leaf < total; leaf++) {
    const direction = leaf % 2 === 0 ? -1 : 1;
    const paired = type === 'hydrangea';
    const spread = paired ? Math.floor(leaf / 2) / Math.max(1, Math.ceil(total / 2) - 1) : leaf / Math.max(1, total - 1);
    const depth = leafRoot === 'base' ? height * (leafBaseStart + spread * leafBaseSpread)
      : lerp(firstLeaf, height * 0.93, spread);
    const rootX = stemX ? stemX(top - depth) : axisX(depth / height);
    const rootY = top - depth;
    const length = leafLength * (0.88 + rand() * 0.24);
    const half = leafHalf * settings.leafWidth;
    const stalk = woody ? 0.50 : leafStyle === 'pad' ? 0.74 : 0;
    const startX = rootX + direction * stalk;
    const startY = rootY + stalk * (woody ? 0.46 : 0.67);
    if (stalk) {
      const n = count(144, 38);
      for (let i = 0; i < n; i++) {
        const t = (i + rand()) / n;
        point(lerp(rootX, startX, t), lerp(rootY, startY, t) - 0.12 * Math.sin(t * Math.PI),
          offsetZ, stemColor, 0.022, 0.81, 2);
      }
    }
    // 先描叶缘与主脉，再分配侧脉和叶肉。所有叶片从实际茎轴出发。
    for (let i = 0; i < samples; i++) {
      const band = i / samples;
      const edge = band < 0.34;
      const mid = !edge && band < 0.53;
      const vein = !edge && !mid && band < 0.71 && leafStyle === 'broad';
      let u = edge ? band / 0.34 : rand();
      let v = edge ? (i % 2 ? 1 : -1) : mid ? 0 : rand() * 2 - 1;
      if (vein) u = (1 + Math.floor(rand() * 5)) / 7 + 0.20 * Math.abs(v);
      const color = leafBase.clone().multiplyScalar((edge ? 1.9 : mid ? 2.4 : vein ? 1.7 : 1) * (0.86 + rand() * 0.28));
      const emit = (x, y, z) => point(x, y, z, color, (edge || mid ? 0.026 : 0.018) + rand() * 0.008,
        edge || mid ? 0.84 : vein ? 0.69 : 0.41, 3, [leafStyle === 'pad' ? 0 : u, leaf, 0, 0]);
      if (leafStyle === 'blade') {
        const width = half * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.6);
        emit(rootX + direction * (0.16 * u + (0.31 + 0.18 * spread) * u * u) + v * width * 0.63,
          rootY + u * length * 1.25 - 0.22 * u * u * spread, offsetZ + v * width * 0.74);
      } else if (leafStyle === 'pad') {
        const theta = mid ? (i % 12) * TAU / 12 : u * TAU;
        const r = half * (edge ? 1 : Math.sqrt(rand())) * (1 + 0.04 * Math.sin(7 * theta));
        emit(startX + Math.cos(theta) * r, startY + r * (0.21 + 0.12 * Math.sin(theta + leaf)),
          offsetZ + Math.sin(theta) * r);
      } else if (leafStyle === 'rosette') {
        const az = leaf / total * TAU + 0.5;
        const width = half * Math.sqrt(Math.sin(Math.PI * u)) * (1 - 0.39 * Math.sin(u * 25));
        emit(rootX + Math.cos(az) * u * length - Math.sin(az) * v * width,
          rootY + length * (0.55 * u - 0.42 * u * u) + v * width * 0.25,
          offsetZ + Math.sin(az) * u * length + Math.cos(az) * v * width);
      } else if (leafStyle === 'arch') {
        const width = half * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.55);
        emit(rootX + direction * u * length * (0.62 + spread * 0.19),
          rootY + length * (1.12 * u - 0.82 * u * u) + v * width * 0.65,
          offsetZ + v * width * 0.85 - u * 0.10);
      } else {
        const broad = paired || type === 'sunflower';
        const serration = broad ? 1 - 0.07 * Math.abs(Math.sin(15 * Math.PI * u)) : 1;
        const width = half * Math.pow(Math.sin(Math.PI * Math.pow(u, broad ? 0.74 : 1)), 0.65) * serration;
        emit(startX + direction * u * length, startY + u * leafLift + v * width + 0.10 * Math.sin(u * Math.PI),
          offsetZ + Math.sin(Math.PI * u) * 0.09 + v * width * 0.40 + u * 0.17 * Math.sin(leaf * 1.6));
      }
    }
  }
}

// —— 向日葵：两轮舌状花 + 黄金角花盘 + 总苞片 ——
// 花盘与远景的叶序螺旋是同一套数学：背景是螺旋的远景，花盘是螺旋的近景。
export function createSunflowerGeometry(options = {}) {
  const cloud = createCloud('sunflower', options);
  const { settings, rand, count, point } = cloud;
  const { petalCount, corollaLength, corollaWidth, opening, curl, layerCount, centerSize } = settings;
  const petalBase = new THREE.Color(settings.color);
  const petalTip = petalBase.clone().lerp(new THREE.Color(0xfff0a8), 0.45);
  const petalRoot = petalBase.clone().lerp(new THREE.Color(0xd98a1c), 0.55);
  const discDark = new THREE.Color(0x4a2f17);
  const discGold = new THREE.Color(0xe2a52a);
  const bractBase = new THREE.Color(0x5f8a52);
  const leafBase = new THREE.Color(0x4b7a55);
  const discRadius = 0.55 * centerSize * (0.75 + corollaWidth * 0.25);
  const budAt = budSurface(placeZ, { radius: 0.20, height: 0.55 });

  for (let whorl = 0; whorl < layerCount; whorl++) {
    const samples = count(300, 66);
    for (let i = 0; i < petalCount; i++) {
      const angle = (i + whorl * 0.5) / petalCount * TAU + (rand() - 0.5) * 0.06;
      const length = corollaLength * (0.86 + opening * 0.20) * (1 - whorl * 0.10) * (0.94 + rand() * 0.12);
      const elevation = 1.36 - whorl * 0.10 + (rand() - 0.5) * 0.08;
      const droop = 0.25 + curl * 0.6;
      const spine = buildSpine(length, (s) => elevation - droop * s * s, 16, discRadius * 0.92, 0.02 + whorl * 0.03);
      addPetal(cloud, {
        angle, width: 0.23 * corollaWidth * (0.92 + rand() * 0.16), spine, samples, budAt,
        profile: (u) => Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), 0.50) * (1 - 0.30 * u),
        fillBoost: 1.25, veinBoost: 1.40,
        colorAt: (u) => petalRoot.clone().lerp(petalBase, smoothstep(u, 0.0, 0.45)).lerp(petalTip, smoothstep(u, 0.6, 1.0)),
        delay: whorl * 0.10 + rand() * 0.08, budAlpha: 0.10, cup: 0.10, light: 1.12,
      });
    }
  }

  // 花盘：外圈是已开放的小花（偏金），内圈还没开（深褐）。
  const discCount = count(2600, 520);
  for (let i = 0; i < discCount; i++) {
    const ratio = (i + 0.5) / discCount;
    const r = discRadius * Math.sqrt(ratio);
    const theta = i * GOLDEN;
    const ring = smoothstep(ratio, 0.72, 0.98);
    const z = 0.03 + 0.12 * centerSize * (1 - ratio * ratio) + ring * 0.03 + (rand() - 0.5) * 0.015;
    const color = discDark.clone().lerp(discGold, ring * 0.85 + (1 - ratio) * 0.15).multiplyScalar(1.05 + rand() * 0.95);
    const x = Math.cos(theta) * r;
    const y = Math.sin(theta) * r;
    point(x, y, z, color, 0.014 + rand() * 0.014 + ring * 0.004, 0.55 + rand() * 0.40 + ring * 0.25, 9,
      null, [0.22 + ratio * 0.22, 0.0, 1.0, 0], [x * 0.35, y * 0.35, 0.02 + z * 0.3]);
  }

  const bracts = 14;
  for (let whorl = 0; whorl < 2; whorl++) {
    const samples = count(90, 26);
    for (let i = 0; i < bracts; i++) {
      const angle = (i + whorl * 0.5) / bracts * TAU;
      const length = discRadius * (1.05 + whorl * 0.28);
      const spine = buildSpine(length, (s) => 1.30 + s * 0.55 - whorl * 0.12, 10, discRadius * 0.55, -0.06 - whorl * 0.05);
      addPetal(cloud, {
        angle, width: 0.10 * corollaWidth, spine, samples, budAt, size: 0.014,
        profile: (u) => Math.pow(Math.sin(Math.PI * u), 0.6) * (1 - 0.5 * u),
        colorAt: () => bractBase, delay: 0.05, budAlpha: 0.75, cup: 0.05,
        rimBoost: 1.1, veinBoost: 0.8, fillBoost: 0.5,
      });
    }
  }

  addStem(cloud, { leafBase, leafLength: 1.23, leafLift: 0.12, leafHalf: 0.29, stemCount: [1300, 330], leafCount: [660, 130] });
  return cloud.finish();
}

// —— 樱花：单层五瓣、瓣尖缺刻、基部深粉、放射状雄蕊 ——
export function createCherryGeometry(options = {}) {
  const cloud = createCloud('cherry', options);
  const { settings, rand, count, point } = cloud;
  const { petalCount, corollaLength, corollaWidth, opening, curl, layerCount, centerSize } = settings;
  const petalBase = new THREE.Color(settings.color);
  const petalDeep = petalBase.clone().lerp(new THREE.Color(0xe58aa8), 0.65);
  const petalPale = petalBase.clone().lerp(new THREE.Color(0xffffff), 0.55);
  const filamentBase = new THREE.Color(0xf7e9ee);
  const antherBase = new THREE.Color(0xe9b949);
  const calyxBase = new THREE.Color(0x8a5a63);
  const leafBase = new THREE.Color(0x5c8464);
  const budAt = budSurface(placeZ, { radius: 0.13, height: 0.42 });

  for (let whorl = 0; whorl < layerCount; whorl++) {
    const samples = count(1050, 230);
    for (let i = 0; i < petalCount; i++) {
      const angle = (i + whorl * 0.5) / petalCount * TAU + (rand() - 0.5) * 0.08;
      const length = corollaLength * (0.80 + opening * 0.22) * (1 - whorl * 0.10) * (0.95 + rand() * 0.10);
      const elevation = 1.42 - (1 - opening) * 0.5 + (rand() - 0.5) * 0.08;
      const spine = buildSpine(length, (s) => elevation - (0.18 + curl * 0.5) * s * s, 14, 0.05, whorl * 0.02);
      addPetal(cloud, {
        angle, width: 0.31 * corollaWidth * (0.94 + rand() * 0.12), spine, samples, budAt, rimShare: 0.48, fillBoost: 0.62,
        // 倒卵形：最宽处靠近瓣尖，瓣尖仍然宽，再从中央挖出 V 形缺刻。
        profile: (u) => (u < 0.68 ? Math.pow(Math.sin(Math.PI * 0.5 * Math.pow(u / 0.68, 1.25)), 0.5) : 1 - 0.35 * Math.pow((u - 0.68) / 0.32, 2)),
        notch: 0.14,
        colorAt: (u) => petalDeep.clone().lerp(petalBase, smoothstep(u, 0.0, 0.40)).lerp(petalPale, smoothstep(u, 0.45, 1.0)),
        delay: whorl * 0.08 + rand() * 0.10, budAlpha: 0.16, cup: 0.22, light: 1.12,
      });
    }
  }

  const stamenCount = Math.round(18 * centerSize);
  for (let stamen = 0; stamen < stamenCount; stamen++) {
    const theta = stamen * GOLDEN;
    const reach = (0.26 + rand() * 0.20) * centerSize;
    const tilt = 0.35 + rand() * 0.75;
    const samples = count(16, 5);
    for (let i = 0; i < samples; i++) {
      const u = rand();
      const anther = u > 0.82;
      const t = anther ? 1 + (u - 0.91) * 0.40 : u / 0.82;
      const radial = Math.sin(tilt) * reach * t;
      const z = 0.04 + Math.cos(tilt) * reach * t;
      point(Math.cos(theta) * radial, Math.sin(theta) * radial, z,
        (anther ? antherBase : filamentBase).clone().multiplyScalar(0.80 + rand() * 0.30),
        anther ? 0.020 + rand() * 0.010 : 0.009 + rand() * 0.008, anther ? 0.85 : 0.50 + rand() * 0.30, 9,
        null, [0.30 + rand() * 0.25, 0.0, 1.0, 0], [Math.cos(theta) * 0.02, Math.sin(theta) * 0.02, 0.05 + t * 0.08]);
    }
  }

  // 萼筒在花苞后方，花苞阶段形成红褐色的外包轮廓。
  const calyxCount = count(420, 110);
  for (let i = 0; i < calyxCount; i++) {
    const u = rand();
    const theta = rand() * TAU;
    const r = 0.05 + 0.05 * Math.sin(Math.PI * u) + (u > 0.8 ? (u - 0.8) * 0.6 : 0);
    point(Math.cos(theta) * r, Math.sin(theta) * r, -0.34 + u * 0.34,
      calyxBase.clone().multiplyScalar(0.75 + rand() * 0.40), 0.013 + rand() * 0.012, 0.45 + rand() * 0.35, 2);
  }

  addStem(cloud, { leafBase, top: -0.30, leafLength: 0.60, leafLift: 0.30, leafHalf: 0.11, stemCount: [520, 160], leafCount: [260, 70] });
  return cloud.finish();
}

// —— 郁金香：直立杯形，六片花被分内外两轮，瓣尖收窄并略微外翻 ——
export function createTulipGeometry(options = {}) {
  const cloud = createCloud('tulip', options);
  const { settings, rand, count, point } = cloud;
  const { petalCount, corollaLength, corollaWidth, opening, centerSize } = settings;
  const petalBase = new THREE.Color(settings.color);
  const petalPale = petalBase.clone().lerp(new THREE.Color(0xf3e2f7), 0.50);
  const petalDeep = petalBase.clone().lerp(new THREE.Color(0x3d1b52), 0.45);
  const leafBase = new THREE.Color(0x5f8f6a);
  const antherBase = new THREE.Color(0x3a2a1c);
  const baseY = -0.35;
  const belly = 0.53 * corollaWidth;
  const neck = 0.07;
  const close = 0.34 * (1 - opening * 0.62);
  const budAt = budSurface(placeY, { radius: 0.22 * corollaWidth, height: corollaLength * 0.94, base: baseY + 0.02 });
  const cupRadius = (v) => neck + (belly - neck) * Math.sin(Math.PI * 0.5 * Math.pow(v, 0.62)) * (1 - close * v * v * v);
  for (let whorl = 0; whorl < 2; whorl++) {
    const inner = whorl === 1;
    const petals = inner ? Math.floor(petalCount / 2) : Math.ceil(petalCount / 2);
    const step = TAU / petals;
    const samples = count(1550, 310);
    for (let i = 0; i < petals; i++) {
      const center = (i + (inner ? 0.5 : 0)) * step + (rand() - 0.5) * 0.05;
      for (let s = 0; s < samples; s++) {
        const distribution = rand();
        const v = rand();
        const half = step * 0.56 * (1 - 0.93 * Math.pow(smoothstep(v, 0.73, 1.0), 2));
        let w = rand() * 2 - 1;
        const onRim = distribution < 0.34;
        const onRib = !onRim && distribution < 0.62;
        if (onRim) w = (w < 0 ? -1 : 1) * (0.90 + rand() * 0.10);
        else if (onRib) w = (rand() - 0.5) * 0.10;
        const theta = center + w * half;
        const radius = cupRadius(v) * (inner ? 0.90 : 1.0) * (1 + 0.03 * Math.cos(w * Math.PI));
        const [x, y, z] = placeY(theta, radius, 0, baseY + corollaLength * (inner ? 0.95 : 1.0) * v);
        const color = petalDeep.clone().lerp(petalBase, smoothstep(v, 0.0, 0.35))
          .lerp(petalPale, smoothstep(v, 0.55, 1.0) * 0.55).multiplyScalar(0.82 + rand() * 0.30);
        const boost = onRim ? 1.55 : (onRib ? 1.05 : 0.62);
        point(x, y, z, color, 0.015 + rand() * 0.016, boost * (0.60 + rand() * 0.40), 9,
          [v, w, theta, 0], [0.05 + v * 0.30 + (inner ? 0.06 : 0), 0.16, inner ? 1.06 : 0.92, 0], budAt(v, w, theta));
      }
    }
  }

  // 雄蕊与柱头藏在杯里：花苞阶段完全收在基部。
  for (let stamen = 0; stamen < 6; stamen++) {
    const theta = stamen / 6 * TAU;
    const samples = count(70, 22);
    for (let i = 0; i < samples; i++) {
      const u = rand();
      const anther = u > 0.45;
      const t = anther ? (u - 0.45) / 0.55 : u / 0.45;
      const radial = 0.10 * centerSize;
      const axial = anther ? baseY + corollaLength * (0.42 + (t - 0.5) * 0.16) : baseY + 0.05 + t * corollaLength * 0.42;
      point(Math.cos(theta) * radial, axial, Math.sin(theta) * radial,
        (anther ? antherBase : petalPale).clone().multiplyScalar(0.80 + rand() * 0.30),
        anther ? 0.018 + rand() * 0.010 : 0.010 + rand() * 0.008, 0.45 + rand() * 0.35, 9,
        null, [0.35, 0.0, 1.0, 0], [Math.cos(theta) * 0.03, baseY + 0.10, Math.sin(theta) * 0.03]);
    }
  }

  addStem(cloud, {
    leafBase, top: baseY - 0.05, bend: 0.06, leafStyle: 'blade', leafRoot: 'base',
    leafLength: 1.15, leafHalf: 0.16, stemCount: [600, 190], leafCount: [420, 130],
  });
  return cloud.finish();
}
// —— 局部坐标系：给定花心与朝向，返回 place(angle, radial, side, axial) ——
// angle = 0 指向 hint 方向，绕朝向轴递增；axial 沿朝向（花面法线）。小花、聚花都靠它摆位。
function framePlace(center, normal, hint = [1, 0, 0]) {
  const n = new THREE.Vector3(...normal).normalize();
  const h = new THREE.Vector3(...hint);
  const t = h.addScaledVector(n, -n.dot(h));
  if (t.lengthSq() < 1e-6) t.set(0, 1, 0).addScaledVector(n, -n.y);
  t.normalize();
  const b = new THREE.Vector3().crossVectors(n, t);
  return (angle, radial, side, axial) => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [
      center[0] + (t.x * c + b.x * s) * radial + (b.x * c - t.x * s) * side + n.x * axial,
      center[1] + (t.y * c + b.y * s) * radial + (b.y * c - t.y * s) * side + n.y * axial,
      center[2] + (t.z * c + b.z * s) * radial + (b.z * c - t.z * s) * side + n.z * axial,
    ];
  };
}

// —— 绣球：几十朵四瓣小花按黄金角铺成半球形花序，外圈先开、中心最后开 ——
// 「层数」在这里是花序的饱满程度：越大，小花越多、花球越大。
export function createHydrangeaGeometry(options = {}) {
  const cloud = createCloud('hydrangea', options);
  const { settings, rand, count, point } = cloud;
  const { petalCount, corollaLength, corollaWidth, opening, curl, layerCount } = settings;
  const petalBase = new THREE.Color(settings.color);
  const petalPale = petalBase.clone().lerp(new THREE.Color(0xf6f8ff), 0.55);
  const petalDeep = petalBase.clone().lerp(new THREE.Color(0x6c66cc), 0.45);
  const eyeBase = new THREE.Color(0xf7f3c4);
  const leafBase = new THREE.Color(0x4f7f5c);
  const headRadius = (0.60 + 0.10 * layerCount) * (0.70 + corollaLength * 0.30);
  const florets = count(11 + 4 * layerCount, 6 + 2 * layerCount);
  const samples = count(100, 23);

  for (let f = 0; f < florets; f++) {
    const ratio = (f + 0.5) / florets;
    // 黄金角铺满半球：极角从花序顶端铺到赤道附近，中心留得密、外圈留得疏。
    const polar = Math.acos(1 - ratio * 0.82);
    const theta = f * GOLDEN;
    const normal = [Math.sin(polar) * Math.cos(theta), Math.sin(polar) * Math.sin(theta), Math.cos(polar)];
    const hint = [-Math.sin(theta), Math.cos(theta), 0];
    const place = framePlace(normal.map((v) => v * headRadius), normal, hint);
    // 花苞期整球收紧成小一号的花球。
    const budPlace = framePlace(normal.map((v) => v * headRadius * 0.40), normal, hint);
    const budAt = (u, v, angle) => budPlace(angle, 0.05 * u, 0.02 * v, 0.01);
    const tint = rand();
    const length = 0.195 * corollaWidth * (0.80 + opening * 0.25) * (0.88 + rand() * 0.24);
    const delay = 0.03 + (1 - ratio) * 0.30 + rand() * 0.05;
    const droop = 0.16 + curl * 0.40;
    const colorAt = (u) => petalDeep.clone().lerp(petalBase, smoothstep(u, 0.0, 0.45))
      .lerp(petalPale, smoothstep(u, 0.30, 1.0) * (0.30 + tint * 0.55));
    for (let i = 0; i < petalCount; i++) {
      const angle = (i + f * 0.37) / petalCount * TAU;
      const spine = buildSpine(length, (s) => 1.30 + droop * s, 8, 0.012, 0.0);
      addPetal(cloud, {
        angle, width: 0.096 * corollaWidth * (0.9 + rand() * 0.2), spine, samples, budAt, place,
        profile: (u) => Math.pow(Math.sin(Math.PI * Math.pow(u, 0.80)), 0.55),
        rimShare: 0.44, veinShare: 0.20, rimBoost: 1.7, veinBoost: 0.95, fillBoost: 0.75,
        colorAt, delay, budAlpha: 0.22, cup: 0.25, light: 1.18,
      });
    }
    const eyes = count(9, 3);
    for (let e = 0; e < eyes; e++) {
      const [x, y, z] = place(e * GOLDEN, 0.022, 0, 0.025);
      point(x, y, z, eyeBase.clone().multiplyScalar(0.85 + rand() * 0.30), 0.016 + rand() * 0.008, 0.9, 9,
        null, [delay + 0.08, 0.0, 1.15, 0], budPlace(0, 0, 0, 0.01));
    }
  }

  addStem(cloud, {
    leafBase, top: -headRadius * 0.70, bend: 0.10, leafLength: 1.14, leafLift: 0.22, leafHalf: 0.29,
    stemCount: [700, 200], leafCount: [380, 110],
  });
  return cloud.finish();
}

// —— 荷花：花轴朝上，多轮花瓣由外到内逐渐抱合，中央是莲蓬与一圈雄蕊 ——
// 「层数」= 花瓣轮数：外轮近乎平展，内轮向上抱合。
export function createLotusGeometry(options = {}) {
  const cloud = createCloud('lotus', options);
  const { settings, rand, count, point } = cloud;
  const { petalCount, corollaLength, corollaWidth, opening, curl, layerCount, centerSize } = settings;
  const petalBase = new THREE.Color(settings.color);
  const petalTip = petalBase.clone().lerp(new THREE.Color(0xe04f8c), 0.55);
  const petalRoot = petalBase.clone().lerp(new THREE.Color(0xfff7de), 0.72);
  const podSide = new THREE.Color(0xc9b83e);
  const podTop = new THREE.Color(0xa7b54c);
  const stamenBase = new THREE.Color(0xf7d54c);
  const leafBase = new THREE.Color(0x4a7d60);
  const budAt = budSurface(placeY, { radius: 0.28 * corollaWidth, height: corollaLength * 0.96, base: 0.02, power: 0.55 });
  const whorls = layerCount;

  for (let whorl = 0; whorl < whorls; whorl++) {
    const t = whorls === 1 ? 0 : whorl / (whorls - 1);
    const samples = count(280, 64);
    for (let i = 0; i < petalCount; i++) {
      const angle = (i + whorl * 0.5) / petalCount * TAU + (rand() - 0.5) * 0.06;
      const length = corollaLength * (1.0 - t * 0.28) * (0.94 + rand() * 0.12);
      const elevation = (1.30 - t * 0.80) * (0.50 + opening * 0.50);
      const bend = (0.16 + curl * 0.34) * (t < 0.5 ? 1 : -0.8);
      const spine = buildSpine(length, (s) => elevation + bend * s, 14, 0.07 + 0.05 * (1 - t), t * 0.05);
      addPetal(cloud, {
        angle, width: 0.27 * corollaWidth * (1 - 0.16 * t) * (0.94 + rand() * 0.12), spine, samples, budAt, place: placeY,
        profile: (u) => Math.pow(Math.sin(Math.PI * Math.pow(u, 0.88)), 0.62) * (1 - 0.16 * u),
        rimShare: 0.42, veinShare: 0.30, rimBoost: 1.6, veinBoost: 1.0, fillBoost: 0.60,
        colorAt: (u) => petalRoot.clone().lerp(petalBase, smoothstep(u, 0.05, 0.50)).lerp(petalTip, smoothstep(u, 0.55, 1.0)),
        delay: t * 0.30 + rand() * 0.06, budAlpha: 0.14, cup: 0.34,
      });
    }
  }

  // 莲蓬：倒圆锥的侧面加一个平顶，顶面按黄金角排布。
  const podHeight = 0.20 * centerSize;
  const podTopRadius = 0.17 * centerSize;
  const podCount = count(620, 150);
  for (let i = 0; i < podCount; i++) {
    const ratio = (i + 0.5) / podCount;
    const theta = i * GOLDEN;
    const onTop = ratio > 0.45;
    const wall = 0.06 * centerSize + (podTopRadius - 0.06 * centerSize) * (ratio / 0.45);
    const r = onTop ? podTopRadius * Math.sqrt((ratio - 0.45) / 0.55) : wall;
    const y = 0.05 + podHeight * (onTop ? 1 : ratio / 0.45);
    const color = (onTop ? podTop : podSide).clone().multiplyScalar(0.75 + rand() * 0.45);
    point(Math.cos(theta) * r, y, Math.sin(theta) * r, color, 0.013 + rand() * 0.012, onTop ? 0.75 : 0.55, 9,
      null, [0.28 + ratio * 0.08, 0.0, 1.0, 0], [Math.cos(theta) * r * 0.3, 0.06, Math.sin(theta) * r * 0.3]);
  }

  const stamens = Math.round(26 * centerSize);
  for (let s = 0; s < stamens; s++) {
    const theta = s / stamens * TAU + rand() * 0.1;
    const lean = 0.25 + rand() * 0.35;
    const reach = (0.16 + rand() * 0.08) * centerSize;
    const samples = count(9, 3);
    for (let i = 0; i < samples; i++) {
      const u = rand();
      const anther = u > 0.55;
      const t = anther ? 1 + (u - 0.775) * 0.40 : u / 0.55;
      const radial = 0.09 * centerSize + Math.sin(lean) * reach * t;
      const y = 0.05 + Math.cos(lean) * reach * t;
      point(Math.cos(theta) * radial, y, Math.sin(theta) * radial,
        (anther ? stamenBase : podSide).clone().multiplyScalar(0.80 + rand() * 0.40),
        anther ? 0.017 + rand() * 0.008 : 0.009 + rand() * 0.006, anther ? 0.9 : 0.5, 9,
        null, [0.30 + rand() * 0.08, 0.0, 1.0, 0], [Math.cos(theta) * 0.04, 0.06, Math.sin(theta) * 0.04]);
    }
  }

  addStem(cloud, {
    leafBase, top: -0.02, bend: 0.08, leafStyle: 'pad', leafRoot: 'base', leafBaseStart: 0.80, leafBaseSpread: 0.10,
    leafHalf: 0.48, stemCount: [700, 200], leafCount: [700, 170],
  });
  return cloud.finish();
}

// —— 百合：花被分内外两轮向后反卷成喇叭，基部带斑点，雄蕊与柱头伸出花外 ——
export function createLilyGeometry(options = {}) {
  const cloud = createCloud('lily', options);
  const { settings, rand, count, point } = cloud;
  const { petalCount, corollaLength, corollaWidth, opening, curl, centerSize } = settings;
  const petalBase = new THREE.Color(settings.color);
  const petalPale = petalBase.clone().lerp(new THREE.Color(0xffffff), 0.50);
  const petalDeep = petalBase.clone().lerp(new THREE.Color(0xd24a80), 0.55);
  const spotBase = new THREE.Color(0x7a1f45);
  const filamentBase = new THREE.Color(0xeaf0c6);
  const antherBase = new THREE.Color(0xb4551f);
  const stigmaBase = new THREE.Color(0x9dbb6c);
  const leafBase = new THREE.Color(0x4f7d58);
  const budAt = budSurface(placeZ, { radius: 0.16, height: corollaLength * 0.82 });
  const funnel = 0.30 + opening * 0.30;
  const recurve = 0.45 + curl * 1.50;
  const step = TAU / petalCount;

  for (let whorl = 0; whorl < 2; whorl++) {
    const inner = whorl === 1;
    const samples = count(560, 120);
    for (let i = 0; i < petalCount; i++) {
      const angle = (i + (inner ? 0.5 : 0)) * step + (rand() - 0.5) * 0.05;
      const length = corollaLength * (inner ? 1.0 : 0.93) * (0.95 + rand() * 0.10);
      const spine = buildSpine(length, (s) => funnel + recurve * Math.pow(s, 1.35), 18, 0.035, inner ? 0.015 : 0.0);
      addPetal(cloud, {
        angle, width: 0.30 * corollaWidth * (inner ? 1.14 : 0.92) * (0.94 + rand() * 0.12), spine, samples, budAt,
        profile: (u) => Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.70) * (1 - 0.22 * u),
        rimShare: 0.32, veinShare: 0.30, rimBoost: 1.6, veinBoost: 1.05, fillBoost: 0.92,
        colorAt: (u, v) => {
          const color = petalBase.clone().lerp(petalDeep, smoothstep(u, 0.0, 0.25) * 0.55)
            .lerp(petalPale, smoothstep(u, 0.30, 1.0));
          // 中脉颜色更深；基部一半散布深色斑点。
          color.lerp(petalDeep, (1 - smoothstep(Math.abs(v), 0.04, 0.22)) * 0.35 * (1 - u * 0.5));
          const speckle = Math.sin(u * 173.3 + v * 91.7 + i * 12.9 + whorl * 5.3) * 43758.5453;
          if (u < 0.62 && speckle - Math.floor(speckle) < 0.10) color.lerp(spotBase, 0.75);
          return color;
        },
        delay: (inner ? 0.10 : 0.02) + rand() * 0.08, budAlpha: 0.14, cup: 0.20, light: 1.20,
      });
    }
  }

  // 六根雄蕊：花丝细长，花药是接在顶端的一小段粗体。
  const stamenReach = corollaLength * 0.78 * (0.70 + centerSize * 0.30);
  for (let s = 0; s < 6; s++) {
    const theta = (s + 0.5) / 6 * TAU + 0.3;
    const lean = 0.42 + (s % 2) * 0.10;
    const samples = count(70, 14);
    for (let i = 0; i < samples; i++) {
      const u = (i + rand()) / samples;
      const anther = u > 0.80;
      const t = anther ? (u - 0.80) / 0.20 : u / 0.80;
      const reach = anther ? stamenReach + t * 0.16 : stamenReach * t;
      const radial = Math.sin(lean) * reach;
      const z = 0.04 + Math.cos(lean) * reach;
      point(Math.cos(theta) * radial, Math.sin(theta) * radial, z,
        (anther ? antherBase : filamentBase).clone().multiplyScalar(0.80 + rand() * 0.35),
        anther ? 0.043 + rand() * 0.010 : 0.018 + rand() * 0.006, anther ? 1.0 : 0.70 + rand() * 0.25, 9,
        null, [0.26 + rand() * 0.10, 0.0, 1.0, 0], [Math.cos(theta) * 0.03, Math.sin(theta) * 0.03, 0.06]);
    }
  }
  // 花柱比雄蕊更长，顶端是三裂的柱头。
  const styleSamples = count(46, 14);
  for (let i = 0; i < styleSamples; i++) {
    const u = rand();
    const stigma = u > 0.84;
    const t = stigma ? 1 : u / 0.84;
    const reach = stigma ? stamenReach * 1.15 : stamenReach * 1.15 * t;
    const lobe = stigma ? (u - 0.84) / 0.16 : 0;
    const lobeAngle = lobe * TAU;
    const radial = Math.sin(0.18) * reach + (stigma ? Math.cos(lobeAngle) * 0.035 : 0);
    const z = 0.04 + Math.cos(0.18) * reach;
    point(Math.cos(0.9) * radial + (stigma ? Math.cos(lobeAngle + 1.1) * 0.012 : 0), Math.sin(0.9) * radial + (stigma ? Math.sin(lobeAngle + 1.1) * 0.012 : 0), z,
      (stigma ? stigmaBase : filamentBase).clone().multiplyScalar(0.80 + rand() * 0.35),
      stigma ? 0.020 + rand() * 0.010 : 0.011 + rand() * 0.006, stigma ? 0.95 : 0.60 + rand() * 0.25, 9,
      null, [0.30 + rand() * 0.08, 0.0, 1.0, 0], [0.02, 0.02, 0.06]);
  }

  addStem(cloud, {
    leafBase, top: -0.08, bend: 0.10, leafLength: 0.76, leafLift: 0.34, leafHalf: 0.11,
    leafTotal: settings.leafCount * 3, stemCount: [700, 200], leafCount: [150, 40],
  });
  return cloud.finish();
}

// —— 蒲公英：只画绒球。种子从花托长出、长成冠毛球，再随风散去 ——
// 「花瓣」滑杆 = 种子数量；「层数」= 每颗种子冠毛的轮数；「开口展开」= 冠毛的张开角度；花冠颜色 = 冠毛的颜色。
// part 10 的 aMeta = (起飞顺序, 生长延迟, 亮度倍率, 每颗种子各自的随机数)。
export function createDandelionGeometry(options = {}) {
  const cloud = createCloud('dandelion', options);
  const { settings, hero, rand, count, point } = cloud;
  const { petalCount, corollaLength, corollaWidth, opening, curl, layerCount, centerSize } = settings;
  const tint = new THREE.Color(settings.color);
  const pappusBase = tint.clone().lerp(new THREE.Color(0xffffff), 0.25);
  const hubBase = tint.clone().lerp(new THREE.Color(0xfff4d0), 0.50);
  const acheneDark = new THREE.Color(0x6b5326);
  const acheneLight = new THREE.Color(0xb39455);
  const beakBase = new THREE.Color(0xd6c69c);
  const beakPale = new THREE.Color(0xf1e9cf);
  const receptacleBase = new THREE.Color(0x8f9a70);
  const bractBase = new THREE.Color(0x4d7345);
  const leafBase = new THREE.Color(0x9ad677);
  const headRadius = 0.17 * centerSize;
  const clockRadius = corollaLength * 0.80 * (0.80 + centerSize * 0.20);
  const hubRadius = clockRadius * 0.78;
  const bristleLength = clockRadius * 0.33 * (0.60 + corollaWidth * 0.40);
  const elevation = 0.92 + opening * 0.49;
  const upturn = 0.05 + curl * 0.30;
  const rings = Math.max(1, layerCount);
  const seeds = Math.max(6, Math.round(petalCount * (hero ? 1 : 0.4) * settings.density));

  for (let s = 0; s < seeds; s++) {
    const ratio = (s + 0.5) / seeds;
    // 以花茎为轴铺满球面，茎那一头留出缺口。
    const up = 1 - 1.78 * ratio;
    const ring = Math.sqrt(Math.max(0, 1 - up * up));
    const theta = s * GOLDEN;
    const dir = new THREE.Vector3(ring * Math.cos(theta), up, ring * Math.sin(theta));
    const helper = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const e1 = new THREE.Vector3().crossVectors(dir, helper).normalize();
    const e2 = new THREE.Vector3().crossVectors(dir, e1);
    // 越靠上的种子越早长出、也越早被风吹走；同一颗种子的点共用这些数值，飞散时整颗一起走。
    const delay = 0.02 + 0.09 * (1 - up) + rand() * 0.05;
    const order = clamp(0.03 + 0.30 * (1 - up) + rand() * 0.45, 0, 0.95);
    // 先放飞右上方两颗，负值标记它们各自的提前量。
    const launch = s === 5 ? -1 : s === 13 ? -0.72 : order;
    const flight = rand();
    const bud = [dir.x * headRadius * 0.6, dir.y * headRadius * 0.6, dir.z * headRadius * 0.6];
    const emit = (along, side1, side2, color, size, alpha, light = 1) => {
      point(dir.x * along + e1.x * side1 + e2.x * side2, dir.y * along + e1.y * side1 + e2.y * side2,
        dir.z * along + e1.z * side1 + e2.z * side2, color, size, alpha, 10, [smoothstep(along, headRadius, hubRadius), 0, 0, 0], [launch, delay, light, flight], bud);
    };

    // 瘦果：纺锤形，中段最粗，上段带倒刺。
    const acheneStart = headRadius * 0.95;
    const acheneLength = 0.15 * (0.85 + rand() * 0.30);
    const acheneSamples = count(16, 5);
    for (let i = 0; i < acheneSamples; i++) {
      const t = (i + rand()) / acheneSamples;
      const a = rand() * TAU;
      const radius = 0.022 * Math.pow(Math.sin(Math.PI * t), 0.6);
      emit(acheneStart + t * acheneLength, Math.cos(a) * radius, Math.sin(a) * radius,
        acheneDark.clone().lerp(acheneLight, t).multiplyScalar(0.85 + rand() * 0.40), 0.014 + rand() * 0.007, 0.90, 1.5);
    }
    const barbs = count(6, 1);
    for (let i = 0; i < barbs; i++) {
      const t = 0.55 + rand() * 0.35;
      const a = i / barbs * TAU + rand() * 0.6;
      const radius = 0.022 * Math.pow(Math.sin(Math.PI * t), 0.6) + 0.014;
      emit(acheneStart + t * acheneLength + 0.008, Math.cos(a) * radius, Math.sin(a) * radius,
        acheneLight, 0.010 + rand() * 0.004, 0.80, 1.3);
    }

    // 喙：从瘦果顶端一路撑到冠毛的着生点，沿线均匀取点，拉近看是一条连续的细线。
    const beakStart = acheneStart + acheneLength;
    const beakSamples = count(20, 5);
    for (let i = 0; i < beakSamples; i++) {
      const t = (i + rand()) / beakSamples;
      emit(beakStart + (hubRadius - beakStart) * t, (rand() - 0.5) * 0.006, (rand() - 0.5) * 0.006,
        beakBase.clone().lerp(beakPale, t).multiplyScalar(0.85 + rand() * 0.30), 0.010 + rand() * 0.004, 0.60 + t * 0.30, 1.2);
    }
    const hubs = count(3, 1);
    for (let i = 0; i < hubs; i++) {
      emit(hubRadius + (rand() - 0.5) * 0.012, (rand() - 0.5) * 0.008, (rand() - 0.5) * 0.008,
        hubBase, 0.018 + rand() * 0.006, 1.0, 1.3);
    }

    // 冠毛：一圈圈细丝从喙顶向外撑开成伞，末梢略向外翘，每根丝上带细刺。
    const bristles = count(13, 8);
    const segments = hero ? 12 : 3;
    for (let b = 0; b < bristles; b++) {
      const whorl = b % rings;
      const whorlT = rings === 1 ? 0.5 : whorl / (rings - 1);
      const a = (b + rand() * 0.5) / bristles * TAU;
      // 内轮更短、更贴近喙；外轮更平展。
      const tilt = elevation - whorlT * 0.42;
      const length = bristleLength * (1 - whorlT * 0.28) * (0.90 + rand() * 0.20);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const lateral = Math.sin(tilt) * length;
      const axial = Math.cos(tilt) * length;
      for (let k = 0; k < segments; k++) {
        const t = (k + 1 - rand() * 0.5) / segments;
        emit(hubRadius + axial * t + upturn * length * t * t, ca * lateral * t, sa * lateral * t,
          pappusBase.clone().multiplyScalar(0.85 + rand() * 0.30), 0.016 + rand() * 0.006, t > 0.9 ? 1.0 : 0.70, 1.15);
      }
      if (hero) {
        for (let k = 0; k < 2; k++) {
          const t = 0.45 + k * 0.30 + rand() * 0.10;
          const side = (k === 0 ? 1 : -1) * 0.030 * (0.6 + rand() * 0.8);
          emit(hubRadius + axial * t + upturn * length * t * t, ca * lateral * t - sa * side, sa * lateral * t + ca * side,
            pappusBase, 0.008 + rand() * 0.004, 0.55);
        }
      }
    }
  }

  // 花托：一颗小球，种子都着生在它表面。
  const receptacle = count(160, 50);
  for (let i = 0; i < receptacle; i++) {
    const ratio = (i + 0.5) / receptacle;
    const up = 1 - 2 * ratio;
    const ring = Math.sqrt(1 - up * up);
    const theta = i * GOLDEN;
    const r = headRadius * (0.80 + rand() * 0.18);
    point(ring * Math.cos(theta) * r, up * r, ring * Math.sin(theta) * r,
      receptacleBase.clone().multiplyScalar(0.80 + rand() * 0.35), 0.013 + rand() * 0.010, 0.28 + rand() * 0.26, 2);
  }

  // 总苞：一圈向下反折的绿色苞片。
  const bractCount = count(14, 8);
  for (let b = 0; b < bractCount; b++) {
    const theta = (b + 0.5) / bractCount * TAU;
    const samples = count(14, 4);
    for (let i = 0; i < samples; i++) {
      const u = rand();
      const v = (rand() - 0.5) * 0.05 * (1 - u * 0.6);
      const r = headRadius * (0.80 + 0.75 * u);
      point(Math.cos(theta) * r - Math.sin(theta) * v, 0.02 - u * 0.26, Math.sin(theta) * r + Math.cos(theta) * v,
        bractBase.clone().multiplyScalar(0.75 + rand() * 0.40), 0.013 + rand() * 0.012, 0.30 + rand() * 0.28, 2);
    }
  }

  addStem(cloud, {
    leafBase, top: -0.10, bend: 0.10, offsetZ: -0.06, leafStyle: 'rosette', leafRoot: 'base',
    leafBaseStart: 0.97, leafBaseSpread: 0.02, leafLength: 1.0, leafHalf: 0.15,
    stemAlpha: 0.62, stemCount: [1000, 180], leafCount: [320, 90],
  });
  return cloud.finish();
}
// —— 兰花（蝴蝶兰）：数朵花沿花序左右互生，每朵五片花被片加一枚三裂唇瓣与合蕊柱 ——
// 「花瓣」滑杆 = 花朵数量；「层数」= 花朵沿花序的分布范围（越大越往下铺开）。
export function createOrchidGeometry(options = {}) {
  const cloud = createCloud('orchid', options);
  const { settings, rand, count, point } = cloud;
  const { petalCount, corollaLength, corollaWidth, opening, curl, layerCount, centerSize } = settings;
  const petalBase = new THREE.Color(settings.color);
  const petalPale = petalBase.clone().lerp(new THREE.Color(0xffffff), 0.40);
  const petalBlush = petalBase.clone().lerp(new THREE.Color(0xe78cb9), 0.55);
  const lipBase = petalBase.clone().lerp(new THREE.Color(0xc42f7c), 0.84);
  const lipSpot = new THREE.Color(0x7a1550);
  const columnBase = new THREE.Color(0xfcf5d6);
  const leafBase = new THREE.Color(0x3f6f52);
  const spikeTop = 0.66;
  const spikeHeight = settings.stemHeight + spikeTop;
  const spikeX = (y) => 0.25 * Math.sin((spikeTop - y) / spikeHeight * Math.PI * 1.35);
  const spread = 0.72 + 0.16 * layerCount;
  const flat = 1.22 - (1 - opening) * 0.55 + curl * 0.30;
  const flowers = petalCount;

  for (let f = 0; f < flowers; f++) {
    const t = flowers === 1 ? 0 : f / (flowers - 1);
    const side = f % 2 === 0 ? -1 : 1;
    const size = corollaLength * (1.0 - t * 0.18) * (0.94 + rand() * 0.12);
    const reach = flowers === 1 ? 0 : (0.49 + 0.10 * t) * (0.75 + corollaWidth * 0.25);
    const center = [side * reach, 0.48 - t * spread, 0.10 - t * 0.04];
    const normal = [flowers === 1 ? 0 : side * 0.22, 0.08, 1];
    const place = framePlace(center, normal, [1, 0, 0]);
    const budAt = budSurface(place, { radius: 0.11 * size, height: 0.36 * size });
    const delay = 0.03 + t * 0.26;
    const blush = rand();
    const colorAt = (u) => petalBlush.clone().lerp(petalBase, smoothstep(u, 0.0, 0.35))
      .lerp(petalPale, smoothstep(u, 0.30, 1.0) * (0.45 + blush * 0.45));
    const round = (u) => Math.pow(Math.sin(Math.PI * Math.pow(u, 0.86)), 0.55);
    const oval = (u) => Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.62) * (1 - 0.22 * u);
    const tepal = (angle, length, width, profile, samples) => {
      const spine = buildSpine(length, (s) => flat + 0.10 * s, 10, 0.02, 0.0);
      addPetal(cloud, {
        angle, width, spine, samples, budAt, place, profile, colorAt,
        delay, budAlpha: 0.16, cup: 0.18, rimShare: 0.44, veinShare: 0.24, fillBoost: 0.62,
      });
    };
    // 侧瓣最大最圆；背萼直立，两枚侧萼斜向下。
    tepal(0.14, 0.56 * size, 0.36 * size, round, count(360, 80));
    tepal(Math.PI - 0.14, 0.56 * size, 0.36 * size, round, count(360, 80));
    tepal(Math.PI / 2, 0.52 * size, 0.21 * size, oval, count(240, 54));
    tepal(Math.PI / 2 + 2.15, 0.50 * size, 0.19 * size, oval, count(240, 54));
    tepal(Math.PI / 2 - 2.15, 0.50 * size, 0.19 * size, oval, count(240, 54));

    // 唇瓣：中裂片向前下方伸出，两枚侧裂片向上卷。
    const lip = (angle, length, width, lift, samples) => {
      const spine = buildSpine(length, (s) => lift - 0.35 * s, 10, 0.02, 0.02);
      addPetal(cloud, {
        angle, width, spine, samples, budAt, place,
        profile: (u) => Math.pow(Math.sin(Math.PI * Math.pow(u, 0.80)), 0.50) * (1 - 0.10 * u),
        colorAt: (u, v) => {
          const color = lipBase.clone().lerp(petalPale, smoothstep(u, 0.55, 1.0) * 0.45);
          const speckle = Math.sin(u * 151.7 + v * 83.3 + f * 7.1) * 43758.5453;
          if (u < 0.55 && speckle - Math.floor(speckle) < 0.22) color.lerp(lipSpot, 0.70);
          return color;
        },
        delay: delay + 0.08, budAlpha: 0.10, cup: 0.30, rimShare: 0.46, veinShare: 0.20, fillBoost: 0.75, light: 1.1,
      });
    };
    lip(-Math.PI / 2, 0.38 * size * centerSize, 0.17 * size * centerSize, 1.05, count(190, 44));
    lip(-Math.PI / 2 + 1.05, 0.24 * size * centerSize, 0.13 * size * centerSize, 0.80, count(120, 28));
    lip(-Math.PI / 2 - 1.05, 0.24 * size * centerSize, 0.13 * size * centerSize, 0.80, count(120, 28));

    const columnCount = count(46, 12);
    for (let i = 0; i < columnCount; i++) {
      const u = rand();
      const theta = rand() * TAU;
      const r = 0.035 * size * centerSize * Math.sin(Math.PI * u);
      const [x, y, z] = place(theta, r, 0, 0.03 + u * 0.09 * size);
      point(x, y, z, columnBase.clone().multiplyScalar(0.85 + rand() * 0.30), 0.014 + rand() * 0.010, 0.85, 9,
        null, [delay + 0.12, 0.0, 1.1, 0], budAt(0.30, 0, 0));
    }

    // 花梗：把花序轴接到花心。
    const pedicel = count(85, 14);
    for (let i = 0; i < pedicel; i++) {
      const u = rand();
      point(lerp(spikeX(center[1] + 0.16), center[0], u), center[1] + 0.16 * (1 - u) - 0.08 * Math.sin(u * Math.PI),
        -0.12 + (center[2] + 0.10) * u,
        leafBase.clone().multiplyScalar(0.80 + rand() * 0.40), 0.021 + rand() * 0.010, 0.56 + rand() * 0.30, 2);
    }
  }

  // 花序轴：从基部一路升到最上面那朵花的上方。
  const spike = count(560, 170);
  for (let i = 0; i < spike; i++) {
    const progress = (i + rand()) / spike;
    const y = spikeTop - progress * spikeHeight;
    point(spikeX(y) + (rand() - 0.5) * 0.03, y, -0.12 + (rand() - 0.5) * 0.03,
      leafBase.clone().multiplyScalar(0.80 + rand() * 0.40), 0.020 + rand() * 0.014, 0.52 + rand() * 0.32, 2);
  }

  addStem(cloud, {
    leafBase, top: 0, offsetZ: -0.12, stemX: spikeX, stem: false, leafStyle: 'arch', leafRoot: 'base', leafBaseStart: 0.82, leafBaseSpread: 0.10,
    leafLength: 1.5, leafHalf: 0.26, leafCount: [420, 120],
  });
  return cloud.finish();
}

// —— 彼岸花：伞形花序，每朵小花六片花被强烈反卷，雄蕊与花柱远长于花被并向上弯 ——
// 「花瓣」滑杆 = 小花数量；「层数」= 小花轮数（外轮先开、内轮后开）。
export function createSpiderLilyGeometry(options = {}) {
  const cloud = createCloud('spiderlily', options);
  const { settings, rand, count, point } = cloud;
  const { petalCount, corollaLength, corollaWidth, opening, curl, layerCount } = settings;
  const tepalBase = new THREE.Color(settings.color);
  const tepalPale = tepalBase.clone().lerp(new THREE.Color(0xff8f7c), 0.35);
  const tepalDeep = tepalBase.clone().lerp(new THREE.Color(0x68081a), 0.50);
  const antherBase = new THREE.Color(0xffaf62);
  const scapeBase = new THREE.Color(0x5a7f55);
  const florets = petalCount;
  const rings = Math.min(layerCount, Math.max(1, Math.floor(florets / 2)));
  const inRing = new Array(rings).fill(0);
  for (let f = 0; f < florets; f++) inRing[f % rings]++;
  const used = new Array(rings).fill(0);
  const jointCenter = [0, 0, 0.06];

  for (let f = 0; f < florets; f++) {
    const ring = f % rings;
    const order = used[ring]++;
    const theta = (order + ring * 0.5) / inRing[ring] * TAU + 0.35;
    const polar = rings === 1 ? (florets === 1 ? 0.28 : 1.12) : lerp(1.22, 0.40, ring / (rings - 1));
    const outward = [Math.cos(theta), Math.sin(theta), 0];
    const normal = [Math.sin(polar) * outward[0], Math.sin(polar) * outward[1], Math.cos(polar)];
    // 每朵小花先沿独立花梗离开共同的伞形花序基部。
    const base = [outward[0] * 0.44, 0.30 + outward[1] * 0.25, 0.06 + Math.sin(theta) * 0.35];
    const stalk = count(62, 14);
    for (let i = 0; i < stalk; i++) {
      const t = (i + rand()) / stalk;
      point(base[0]*t, base[1]*t, lerp(jointCenter[2],base[2],t), scapeBase, 0.018, 0.75, 2);
    }
    const place = framePlace(base, normal, outward);
    const budAt = budSurface(place, { radius: 0.085 * corollaWidth, height: 0.56 * corollaLength });
    const delay = 0.03 + ring * 0.14 + rand() * 0.08;
    const length = 0.71 * corollaLength * (0.92 + rand() * 0.16);
    const fan = 0.70;
    const recurve = (0.75 + curl * 1.10) * (0.60 + opening * 0.40);
    const samples = count(170, 40);

    for (let j = 0; j < 6; j++) {
      const angle = (j + rand() * 0.20) / 6 * TAU;
      const spine = buildSpine(length, (s) => fan + recurve * Math.pow(s, 1.15), 16, 0.02, 0.0);
      addPetal(cloud, {
        angle, width: 0.10 * corollaWidth * (0.90 + rand() * 0.20), spine, samples, budAt, place,
        profile: (u) => Math.pow(Math.sin(Math.PI * Math.pow(u, 0.68)), 0.50) * (1 - 0.30 * u),
        rimShare: 0.46, veinShare: 0.24, rimBoost: 1.6, veinBoost: 1.0, fillBoost: 0.70,
        colorAt: (u) => tepalDeep.clone().lerp(tepalBase, smoothstep(u, 0.0, 0.35)).lerp(tepalPale, smoothstep(u, 0.60, 1.0) * 0.60),
        delay, budAlpha: 0.14, cup: 0.30, twist: 0.25, light: 1.5,
      });
    }

    // 雄蕊：先沿花轴伸出，再一致向上弯，花药在末端。
    const stamenLength = length * 1.50;
    const stamenSamples = count(82, 17);
    for (let j = 0; j < 6; j++) {
      const [px, py, pz] = place((j + 0.5) / 6 * TAU, 1, 0, 0);
      const ox = px - base[0];
      const oy = py - base[1];
      const oz = pz - base[2];
      for (let i = 0; i < stamenSamples; i++) {
        const u = (i + rand()) / stamenSamples;
        const anther = u > 0.88;
        const t = anther ? 1 : u / 0.88;
        const along = stamenLength * 0.62 * t;
        const lift = stamenLength * 0.55 * t * t;
        const out = stamenLength * 0.34 * t;
        point(base[0] + normal[0] * along + ox * out + (rand() - 0.5) * 0.012,
          base[1] + normal[1] * along + oy * out + lift + (rand() - 0.5) * 0.012,
          base[2] + normal[2] * along + oz * out,
          (anther ? antherBase : tepalPale).clone().multiplyScalar(0.80 + rand() * 0.35),
          anther ? 0.026 + rand() * 0.008 : 0.016 + rand() * 0.005, anther ? 1.0 : 0.85 + rand() * 0.15, 9,
          null, [delay + 0.10, 0.0, 1.5, 0], [base[0] + normal[0] * 0.10, base[1] + normal[1] * 0.10, base[2] + normal[2] * 0.10]);
      }
    }
    // 花柱：比雄蕊更长，弯得更厉害。
    const styleSamples = count(34, 10);
    for (let i = 0; i < styleSamples; i++) {
      const u = rand();
      const tip = u > 0.86;
      const t = tip ? 1 : u / 0.86;
      const along = stamenLength * 0.60 * t;
      const lift = stamenLength * 0.62 * t * t;
      point(base[0] + normal[0] * along + (rand() - 0.5) * 0.010, base[1] + normal[1] * along + lift + (rand() - 0.5) * 0.010,
        base[2] + normal[2] * along,
        (tip ? tepalPale : tepalBase).clone().multiplyScalar(0.80 + rand() * 0.35),
        tip ? 0.024 + rand() * 0.008 : 0.015 + rand() * 0.005, tip ? 1.0 : 0.80 + rand() * 0.20, 9,
        null, [delay + 0.12, 0.0, 1.5, 0], [base[0] + normal[0] * 0.10, base[1] + normal[1] * 0.10, base[2] + normal[2] * 0.10]);
    }
  }

  // 伞形花序的基部：小花都从这里分出去。
  const joint = count(180, 50);
  for (let i = 0; i < joint; i++) {
    const theta = rand() * TAU;
    const u = rand();
    const r = 0.075 * Math.sin(Math.PI * u);
    point(Math.cos(theta) * r, Math.sin(theta) * r, jointCenter[2] - 0.10 + u * 0.12,
      scapeBase.clone().multiplyScalar(0.80 + rand() * 0.40), 0.012 + rand() * 0.012, 0.35 + rand() * 0.30, 2);
  }

  addStem(cloud, {
    leafBase: scapeBase, top: -0.02, bend: 0.08, offsetZ: -0.02, leafStyle: 'blade', leafRoot: 'base',
    leafBaseStart: 0.90, leafBaseSpread: 0.06, leafLength: 1.10, leafHalf: 0.10,
    stemCount: [760, 220], leafCount: [380, 110],
  });
  return cloud.finish();
}


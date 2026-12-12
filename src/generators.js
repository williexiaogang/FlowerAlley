import * as THREE from 'three';

// —— 固定随机种子：同一时刻、同一画质始终能得到相同画面 ——
export function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shufflePoints(data, rand) {
  const order = Uint32Array.from({ length: data.position.length / 3 }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const result = {};
  for (const [key, source] of Object.entries(data)) {
    const stride = source.length / order.length;
    const target = new Float32Array(source.length);
    let offset = 0;
    for (let i = 0; i < order.length; i++) {
      const start = order[i] * stride;
      for (let k = 0; k < stride; k++) target[offset++] = source[start + k];
    }
    result[key] = target;
  }
  return result;
}

export const FLOWER_PRESETS = {
  camellia: {
    color: '#e8f0eb', petalCount: 10, corollaLength: 1.10, corollaWidth: 1,
    opening: 0.75, curl: 0.25, layerCount: 3, tubeRatio: 0.12, centerSize: 1,
    stemHeight: 2.7, leafCount: 2, leafWidth: 1, density: 1, seed: 71,
  },
  narcissus: {
    color: '#f0f1e6', petalCount: 6, corollaLength: 1.12, corollaWidth: 1,
    opening: 0.75, curl: 0.20, layerCount: 1, tubeRatio: 0.50, centerSize: 1,
    stemHeight: 2.7, leafCount: 2, leafWidth: 0.55, density: 1, seed: 71,
  },
  bellflower: {
    color: '#df86ad', petalCount: 5, corollaLength: 1.55, corollaWidth: 1,
    opening: 0.80, curl: 0.30, layerCount: 1, tubeRatio: 0.45, centerSize: 1,
    stemHeight: 2.7, leafCount: 4, leafWidth: 1, density: 1, seed: 71,
  },
  cypress: {
    color: '#e64338', petalCount: 5, corollaLength: 1.75, corollaWidth: 1.05,
    opening: 0.95, curl: 0.25, layerCount: 1, tubeRatio: 0.62, centerSize: 0.85,
    stemHeight: 3.2, leafCount: 5, leafWidth: 0.85, density: 1, seed: 71,
  },
};

export function flowerSettings(type, options) {
  const settings = { ...FLOWER_PRESETS[type], ...options };
  const clamp = THREE.MathUtils.clamp;
  return {
    ...settings,
    petalCount: Math.round(clamp(settings.petalCount, 3, 12)),
    corollaLength: clamp(settings.corollaLength, 0.65, 2.4),
    corollaWidth: clamp(settings.corollaWidth, 0.45, 1.7),
    opening: clamp(settings.opening, 0.1, 1.4),
    curl: clamp(settings.curl, 0, 1),
    layerCount: Math.round(clamp(settings.layerCount, 1, 5)),
    tubeRatio: clamp(settings.tubeRatio, 0, 0.8),
    centerSize: clamp(settings.centerSize, 0.4, 1.8),
    stemHeight: clamp(settings.stemHeight, 1.5, 4.2),
    leafCount: Math.round(clamp(settings.leafCount, 0, 8)),
    leafWidth: clamp(settings.leafWidth, 0.35, 1.8),
    density: clamp(settings.density, 0.4, 1.5),
  };
}

// —— 参数化山茶：花瓣曲面、黄金角花心、细茎与叶片统一采样成点云 ——
export function createFlowerGeometry(options = {}) {
  const settings = flowerSettings('camellia', options);
  const hero = settings.hero === true;
  const rand = mulberry32(settings.seed);
  const data = { position: [], bud: [], color: [], size: [], seed: [], alpha: [], part: [], petal: [], meta: [] };
  const petalBase = new THREE.Color(settings.color);
  const centerBase = new THREE.Color(0xe6c75f);
  const leafBase = new THREE.Color(0x427562);
  const sepalBase = new THREE.Color(0x7d985a);
  const count = (heroCount, fieldCount) => Math.round((hero ? heroCount : fieldCount) * settings.density);

  function point(x, y, z, color, size, alpha = 1, part = 0, petalData = null, metaData = null, budData = null) {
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

  // 层次靠“越往内越短、越窄、越高”分开：外层平展、内层向上收成杯形，
  // 每层轮廓落在外层的暗区里，层层叠叠才分得开，不会糊成一团。
  const layers = Array.from({ length: settings.layerCount }, (_, layerIndex) => ({
    count: Math.max(3, settings.petalCount - layerIndex * 2),
    length: settings.corollaLength * (1 - layerIndex * 0.20) * (0.82 + settings.opening * 0.24),
    width: 0.40 * settings.corollaWidth * (1 - layerIndex * 0.18),
    samples: count(480 * (1 - layerIndex * 0.14), 140 * (1 - layerIndex * 0.14)),
    z: -0.22 + layerIndex * 0.22,
    rise: (0.12 + layerIndex * 0.10) * (0.72 + settings.opening * 0.35),
    root: 0.20 - layerIndex * 0.022,
  }));

  for (const [layerIndex, layer] of layers.entries()) {
    for (let petal = 0; petal < layer.count; petal++) {
      // 层与层之间错开一个黄金角，内层花瓣正好落在外层花瓣的缝隙里。
      const angle = (petal / layer.count) * Math.PI * 2 + layerIndex * 2.3999632 + (rand() - 0.5) * 0.20;
      // 长度抖动收窄：同层花瓣的瓣尖半径接近，轮廓才是清晰的一圈，而不是参差的毛边。
      const length = layer.length * (0.93 + rand() * 0.14);
      const width = layer.width * (0.92 + rand() * 0.16);
      const edgeCurl = (0.025 + rand() * 0.045) * (0.45 + settings.curl * 1.8);
      const petalSeed = rand();
      const delay = layerIndex * 0.14 + petalSeed * 0.10 + (petal / layer.count) * 0.05;
      const tipCurl = (petalSeed - 0.5) * (0.28 - Math.min(layerIndex, 5) * 0.035) * (0.40 + settings.curl * 1.6);
      const twist = (petalSeed - 0.5) * 0.38;
      // 每片花瓣都有轻微侧弯、左右宽度差与不同的纵向纹理数量。
      const sideBend = (rand() - 0.5) * 0.16;
      const asymmetry = (rand() - 0.5) * 0.22;
      const veinSegments = 5 + Math.floor(rand() * 3);
      const edgeWaveStrength = 0.045 + rand() * 0.05;
      const petalColor = petalBase.clone().multiplyScalar(0.78 + rand() * 0.30);

      for (let i = 0; i < layer.samples; i++) {
        const u = rand();
        let v = rand() * 2 - 1;
        const distribution = rand();
        // 45% 描外轮廓、45% 组成纵向纹理，其余少量粒子保留花瓣体积。
        if (distribution < 0.40) v = (v < 0 ? -1 : 1) * (0.975 + rand() * 0.025);
        else if (distribution < 0.75) v = Math.round(v * veinSegments) / veinSegments + (rand() - 0.5) * 0.025;

        const edgeWave = 1 + Math.sin(u * Math.PI * 3 + petalSeed * Math.PI * 2) * edgeWaveStrength;
        // 较圆的瓣缘与较宽的花瓣，避免继续像放射状雏菊。
        const petalWidth = width * Math.pow(Math.sin(Math.PI * u), 0.48) * (0.76 + u * 0.24) * edgeWave;
        const radial = layer.root + u * length;
        const centerBend = sideBend * Math.sin(Math.PI * u) * Math.pow(u, 0.70);
        const side = v * petalWidth * (1 + v * asymmetry) + centerBend;
        const lift = layer.z + layer.rise * Math.sin(Math.PI * u * 0.74) + edgeCurl * u * u
          + settings.tubeRatio * 0.32 * (1 - u) + v * v * 0.035 * Math.sin(Math.PI * u);
        const x = Math.cos(angle) * radial - Math.sin(angle) * side;
        const y = Math.sin(angle) * radial + Math.cos(angle) * side;
        const z = lift + tipCurl * Math.pow(u, 3) + side * twist * u + (rand() - 0.5) * 0.018;

        // 闭合时是中间鼓、顶端收尖的卵形，而不是等半径圆柱。
        const budProfile = Math.pow(Math.sin(Math.PI * u), 0.62);
        const budRadius = 0.045 + (0.32 - layerIndex * 0.025) * budProfile;
        const budSide = v * petalWidth * 0.28;
        const budAngle = angle + (petalSeed - 0.5) * u * 0.30;
        const budX = Math.cos(budAngle) * budRadius - Math.sin(budAngle) * budSide;
        const budY = Math.sin(budAngle) * budRadius + Math.cos(budAngle) * budSide;
        const budZ = -0.03 + u * (1.18 + layerIndex * 0.035) + Math.sin(Math.PI * u) * 0.025;
        // 轮廓只在瓣尖附近提亮，根部与中段压暗：外层花瓣变成“暗底亮边”，
        // 内层的轮廓线落进外层的暗区，前后层次才读得出来。
        const rim = THREE.MathUtils.smoothstep(u, 0.28, 0.92);
        const onVein = distribution >= 0.40 && distribution < 0.75;
        const edgeBoost = Math.abs(v) > 0.88 ? 0.7 + rim * 2.2 : (onVein ? 0.55 + rim * 0.95 : 0.55 + rim * 0.45);
        point(
          x, y, z, petalColor, 0.016 + rand() * 0.016, edgeBoost * (0.55 + rand() * 0.45), 0,
          [u, v, angle, petalSeed], [length, width, layerIndex, delay], [budX, budY, budZ],
        );
      }
    }
  }

  // 花心改为隆起圆顶，与最内层花瓣形成前后包覆关系。
  const centerCount = count(1400, 300);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < centerCount; i++) {
    const ratio = (i + 0.5) / centerCount;
    const r = 0.25 * settings.centerSize * Math.sqrt(ratio);
    const theta = i * goldenAngle;
    const z = 0.30 + Math.sqrt(Math.max(0, 1 - ratio)) * 0.27 * settings.centerSize + (rand() - 0.5) * 0.025;
    const color = centerBase.clone().multiplyScalar(0.65 + rand() * 0.55);
    point(Math.cos(theta) * r, Math.sin(theta) * r, z, color, 0.015 + rand() * 0.018, 0.75 + rand() * 0.25, 1);
  }

  // 绿色花托补出背部体积，萼片在花苞阶段包住下半部，盛开后向后折。
  const receptacleCount = count(400, 160);
  for (let i = 0; i < receptacleCount; i++) {
    const ratio = (i + 0.5) / receptacleCount;
    const r = 0.34 * Math.sqrt(ratio);
    const theta = i * goldenAngle;
    const z = -0.18 - Math.sqrt(Math.max(0, 1 - ratio)) * 0.24 + (rand() - 0.5) * 0.02;
    point(Math.cos(theta) * r, Math.sin(theta) * r, z, leafBase, 0.015 + rand() * 0.014, 0.35 + rand() * 0.35, 2);
  }

  const sepalCount = hero ? 9 : 5;
  const sepalSamples = count(140, 60);
  for (let sepal = 0; sepal < sepalCount; sepal++) {
    const angle = (sepal / sepalCount) * Math.PI * 2 + 0.18;
    const sepalSeed = rand();
    for (let i = 0; i < sepalSamples; i++) {
      const u = rand();
      const v = rand() * 2 - 1;
      const width = 0.15 * Math.pow(Math.sin(Math.PI * u), 0.60);
      const radial = 0.12 + u * 0.58;
      const side = v * width;
      const x = Math.cos(angle) * radial - Math.sin(angle) * side;
      const y = Math.sin(angle) * radial + Math.cos(angle) * side;
      const z = -0.20 - Math.sin(Math.PI * u * 0.75) * 0.16 - u * 0.08;
      // 萼片位于白瓣外侧，包覆花苞下部约三分之二，顶端仍露出白色瓣尖。
      const budRadius = 0.07 + 0.34 * Math.pow(Math.sin(Math.PI * u), 0.55);
      const budSide = v * width * 0.48;
      const budX = Math.cos(angle) * budRadius - Math.sin(angle) * budSide;
      const budY = Math.sin(angle) * budRadius + Math.cos(angle) * budSide;
      const budZ = -0.08 + u * 0.88;
      point(x, y, z, sepalBase, 0.020 + rand() * 0.018, 0.65 + rand() * 0.35, 4,
        [u, v, angle, sepalSeed], [0.58, 0.15, 0.02, 0], [budX, budY, budZ]);
    }
  }

  // 花茎和叶片只保留少量暗绿粒子，避免抢走花瓣的高光。
  const twig = new THREE.Color(0x957552);
  const stemCount = count(850, 260);
  for (let i = 0; i < stemCount; i++) {
    const progress = rand();
    const y = -0.15 - progress * settings.stemHeight;
    const x = Math.sin(progress * 2.2) * 0.17 + (rand() - 0.5) * 0.035;
    const z = -0.11 + (rand() - 0.5) * 0.04;
    point(x, y, z, twig, 0.021 + rand() * 0.016, (0.53 + rand() * 0.34) * THREE.MathUtils.smoothstep(progress * settings.stemHeight, 0.2, 1.08), 2);
  }

  const leafSamples = count(540, 110);
  for (let leaf = 0; leaf < settings.leafCount; leaf++) {
    const direction = leaf % 2 === 0 ? -1 : 1;
    const depth = THREE.MathUtils.lerp(Math.min(1.38, settings.stemHeight * 0.75), settings.stemHeight * 0.86,
      leaf / Math.max(1, settings.leafCount - 1));
    const rootY = -0.15 - depth;
    for (let i = 0; i < leafSamples; i++) {
      const u = rand();
      const v = i % 4 === 0 ? 0 : i % 4 === 1 ? -1 : i % 4 === 2 ? 1 : rand() * 2 - 1;
      const x = Math.sin((-0.15 - rootY) / settings.stemHeight * 2.2) * 0.17 + direction * u * (0.92 + (leaf % 2) * 0.12);
      const y = rootY + u * 0.24 + v * 0.20 * settings.leafWidth * Math.sin(Math.PI * u);
      const z = -0.11 + Math.sin(Math.PI * u) * 0.11 + v * 0.07 * Math.sin(Math.PI * u);
      point(x, y, z, leafBase, 0.023 + rand() * 0.010, i % 4 === 3 ? 0.38 : 0.9, 3, [u, leaf, 0, 0]);
    }
  }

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

// —— 水仙花：参数化花被、中空喇叭副冠、波浪杯口与尖长花苞 ——
export function createDaffodilGeometry(options = {}) {
  const settings = flowerSettings('narcissus', options);
  const hero = settings.hero === true;
  const rand = mulberry32(settings.seed);
  const TAU = Math.PI * 2;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const data = { position: [], bud: [], color: [], size: [], seed: [], alpha: [], part: [], petal: [], meta: [] };
  const petalBase = new THREE.Color(settings.color);
  const coronaBase = new THREE.Color(0xd9ad3c);
  const coronaRim = new THREE.Color(0xf4d574);
  const leafBase = new THREE.Color(0x427562);
  const sepalBase = new THREE.Color(0x718b55);
  const count = (heroCount, fieldCount) => Math.round((hero ? heroCount : fieldCount) * settings.density);
  const coronaHeight = settings.corollaLength * (0.25 + settings.tubeRatio * 0.55);
  const coronaRadius = 0.22 * settings.corollaWidth * settings.centerSize;

  function point(x, y, z, color, size, alpha = 1, part = 0, petalData = null, metaData = null, budData = null) {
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

  const petalSamples = count(700 / settings.layerCount, 140 / settings.layerCount);
  for (let layerIndex = 0; layerIndex < settings.layerCount; layerIndex++) {
    for (let petal = 0; petal < settings.petalCount; petal++) {
      const whorl = (petal + layerIndex) % 2;
      const angle = petal / settings.petalCount * TAU + layerIndex * 0.43 + (rand() - 0.5) * 0.14;
      const layerScale = 1 - layerIndex * 0.12;
      const length = settings.corollaLength * layerScale * (0.72 + settings.opening * 0.37) * (0.90 + rand() * 0.20);
      const width = 0.36 * settings.corollaWidth * layerScale * (0.86 + rand() * 0.28);
    const petalSeed = rand();
    const delay = petalSeed * 0.10 + petal * 0.018;
    const tipCurl = (petalSeed - 0.5) * 0.16 * (0.40 + settings.curl * 1.8);
    const archScale = 0.85 + rand() * 0.30;
    const twist = (rand() - 0.5) * 0.12;
    // 六瓣仍清楚可读，但每片的侧弯、左右比例、拱起和纹理都略有差异。
    const sideBend = (rand() - 0.5) * 0.12;
    const asymmetry = (rand() - 0.5) * 0.20;
    const veinSegments = 5 + Math.floor(rand() * 3);
    const edgeWaveStrength = 0.025 + rand() * 0.035;
    const petalColor = petalBase.clone().multiplyScalar(0.88 + rand() * 0.18);

    for (let i = 0; i < petalSamples; i++) {
      const u = rand();
      let v = rand() * 2 - 1;
      const distribution = rand();
      if (distribution < 0.38) v = (v < 0 ? -1 : 1) * (0.975 + rand() * 0.025);
      else if (distribution < 0.92) v = Math.round(v * veinSegments) / veinSegments + (rand() - 0.5) * 0.022;

      const edgeWave = 1 + Math.sin(u * Math.PI * 3 + petalSeed * Math.PI * 2) * edgeWaveStrength;
      const petalWidth = width * Math.pow(Math.sin(Math.PI * u), 0.62) * (0.72 + u * 0.28) * edgeWave;
      const radial = 0.13 + u * length;
      const centerBend = sideBend * Math.sin(Math.PI * u) * Math.pow(u, 0.70);
      const side = v * petalWidth * (1 + v * asymmetry) + centerBend;
      const lift = -0.10 - layerIndex * 0.08 + whorl * 0.025 + 0.12 * archScale * Math.sin(Math.PI * u * 0.82)
        - 0.08 * (0.5 + settings.curl) * u * u + v * v * 0.025 * Math.sin(Math.PI * u);
      const x = Math.cos(angle) * radial - Math.sin(angle) * side;
      const y = Math.sin(angle) * radial + Math.cos(angle) * side;
      const z = lift + tipCurl * Math.pow(u, 3) + side * twist * u + (rand() - 0.5) * 0.014;

      const budProfile = Math.pow(Math.sin(Math.PI * u), 0.65);
      const budRadius = 0.030 + 0.19 * budProfile;
      const budSide = v * petalWidth * 0.18;
      const budAngle = angle + (petalSeed - 0.5) * u * 0.18;
      const budX = Math.cos(budAngle) * budRadius - Math.sin(budAngle) * budSide;
      const budY = Math.sin(budAngle) * budRadius + Math.cos(budAngle) * budSide;
      const budZ = -0.05 + u * 1.40;
      const onVein = distribution >= 0.38 && distribution < 0.92;
      const edgeBoost = Math.abs(v) > 0.88 ? 2.35 : (onVein ? 1.20 : 0.52);
      point(x, y, z, petalColor, 0.014 + rand() * 0.015, edgeBoost * (0.62 + rand() * 0.38), 0,
        [u, v, angle, petalSeed], [length, width, 2.0 + whorl * 0.15, delay], [budX, budY, budZ]);
    }
    }
  }

  // 副冠是有真实长度的展开锥面；纵向肋纹与杯口波浪共同说明中空结构。
  const coronaCount = count(2000, 400);
  const ribCount = settings.petalCount * 2;
  for (let i = 0; i < coronaCount; i++) {
    const distribution = rand();
    let theta = rand() * TAU;
    if (distribution < 0.62) theta = Math.round(theta / TAU * 28) / 28 * TAU + (rand() - 0.5) * 0.012;
    const u = distribution > 0.86 ? 0.90 + rand() * 0.10 : rand();
    const rim = Math.pow(u, 6);
    const wave = Math.sin(theta * ribCount + 0.4) * rim;
    const radius = 0.095 + coronaRadius * Math.pow(u, 0.78) + wave * 0.025 * settings.curl * 2;
    const z = 0.02 + coronaHeight * u + Math.cos(theta * ribCount) * 0.028 * settings.curl * 2 * rim + (rand() - 0.5) * 0.010;
    const budRadius = 0.025 + 0.045 * Math.sin(Math.PI * u);
    const color = coronaBase.clone().lerp(coronaRim, u * 0.65 + rim * 0.35).multiplyScalar(0.65 + rand() * 0.45);
    point(Math.cos(theta) * radius, Math.sin(theta) * radius, z, color,
      0.013 + rand() * 0.015 + rim * 0.005, (0.36 + rand() * 0.50) * (1 + rim * 0.35), 5,
      [u, 0, theta, rand()], null, [Math.cos(theta) * budRadius, Math.sin(theta) * budRadius, 0.15 + u * 0.85]);
  }

  // 杯口单独补一圈较亮粒子，让正面看见波浪边缘，侧面看见翻卷厚度。
  const rimCount = count(380, 100);
  for (let i = 0; i < rimCount; i++) {
    const theta = i / rimCount * TAU + (rand() - 0.5) * 0.018;
    const radius = 0.095 + coronaRadius + Math.sin(theta * ribCount + 0.4) * 0.025 * settings.curl * 2;
    const z = 0.02 + coronaHeight + Math.cos(theta * ribCount) * 0.028 * settings.curl * 2 + (rand() - 0.5) * 0.010;
    const color = coronaRim.clone().multiplyScalar(0.80 + rand() * 0.35);
    point(Math.cos(theta) * radius, Math.sin(theta) * radius, z, color,
      0.016 + rand() * 0.014, 0.62 + rand() * 0.38, 5,
      [1, 0, theta, rand()], null, [Math.cos(theta) * 0.04, Math.sin(theta) * 0.04, 1.0]);
  }

  // 少量雄蕊留在副冠内部，侧视时由着色器隐藏，避免穿出一个实心黄球。
  const stamenCount = count(180, 60);
  for (let i = 0; i < stamenCount; i++) {
    const theta = i * goldenAngle;
    const r = 0.055 * settings.centerSize * Math.sqrt((i + 0.5) / stamenCount);
    const z = 0.18 + rand() * coronaHeight * 0.50;
    const color = coronaRim.clone().multiplyScalar(0.65 + rand() * 0.40);
    point(Math.cos(theta) * r, Math.sin(theta) * r, z, color, 0.012 + rand() * 0.012, 0.45 + rand() * 0.35, 1);
  }

  // 花托与三片窄萼片保留背部结构，花苞阶段形成尖长外包轮廓。
  const receptacleCount = count(250, 80);
  for (let i = 0; i < receptacleCount; i++) {
    const ratio = (i + 0.5) / receptacleCount;
    const r = 0.20 * Math.sqrt(ratio);
    const theta = i * goldenAngle;
    const z = -0.14 - Math.sqrt(Math.max(0, 1 - ratio)) * 0.18;
    point(Math.cos(theta) * r, Math.sin(theta) * r, z, leafBase, 0.013 + rand() * 0.013, 0.30 + rand() * 0.32, 2);
  }

  for (let sepal = 0; sepal < 3; sepal++) {
    const angle = sepal / 3 * TAU + 0.25;
    const sepalSeed = rand();
    const samples = count(90, 35);
    for (let i = 0; i < samples; i++) {
      const u = rand();
      const v = rand() * 2 - 1;
      const width = 0.10 * Math.pow(Math.sin(Math.PI * u), 0.62);
      const radial = 0.10 + u * 0.48;
      const side = v * width;
      const x = Math.cos(angle) * radial - Math.sin(angle) * side;
      const y = Math.sin(angle) * radial + Math.cos(angle) * side;
      const z = -0.16 - Math.sin(Math.PI * u * 0.75) * 0.12 - u * 0.06;
      const budRadius = 0.04 + 0.20 * Math.pow(Math.sin(Math.PI * u), 0.60);
      const budSide = v * width * 0.40;
      const budX = Math.cos(angle) * budRadius - Math.sin(angle) * budSide;
      const budY = Math.sin(angle) * budRadius + Math.cos(angle) * budSide;
      const budZ = -0.05 + u * 0.92;
      point(x, y, z, sepalBase, 0.016 + rand() * 0.014, 0.48 + rand() * 0.35, 4,
        [u, v, angle, sepalSeed], [0.48, 0.10, 0.02, 0], [budX, budY, budZ]);
    }
  }

  // 水仙使用较窄的带状叶，视觉上与山茶的宽叶区分。
  const stemCount = count(600, 180);
  for (let i = 0; i < stemCount; i++) {
    const progress = rand();
    const y = -0.12 - progress * settings.stemHeight;
    const x = Math.sin(progress * 2.0) * 0.10 + (rand() - 0.5) * 0.025;
    const z = -0.10 + (rand() - 0.5) * 0.035;
    point(x, y, z, leafBase, 0.019 + rand() * 0.014, 0.51 + rand() * 0.32, 2);
  }
  const leafSamples = count(380, 90);
  for (let leaf = 0; leaf < settings.leafCount; leaf++) {
    const direction = leaf % 2 === 0 ? -1 : 1;
    const rootY = -0.12 - settings.stemHeight * (0.96 - 0.04 * (leaf % 3));
    for (let i = 0; i < leafSamples; i++) {
      const u = rand();
      const v = rand() * 2 - 1;
      const width = 0.072 * settings.leafWidth * Math.sin(Math.PI * u);
      const x = 0.095 + direction * u * (0.28 + leaf * 0.10 + 0.25 * u) + v * width;
      const y = rootY + u * settings.stemHeight * (0.55 + 0.16 * (leaf % 2));
      point(x, y, -0.1 + v * width, leafBase, 0.024, Math.abs(v) > 0.74 ? 0.98 : 0.56, 3, [u, leaf, 0, 0]);
    }
  }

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

export const BELLFLOWER_DEFAULTS = FLOWER_PRESETS.bellflower;

// —— 风铃草：钟形合瓣花筒 + 宽圆裂片外翻后卷，萼片自子房外展，三裂柱头伸出花口 ——
export function createBellflowerGeometry(options = {}) {
  const settings = flowerSettings('bellflower', options);
  const hero = settings.hero === true;
  const rand = mulberry32(settings.seed);
  const TAU = Math.PI * 2;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const { petalCount, corollaLength, opening, curl, stemHeight, leafCount, density } = settings;
  const bellWidth = settings.corollaWidth;
  const data = { position: [], bud: [], color: [], size: [], seed: [], alpha: [], part: [], petal: [], meta: [] };
  const petalBase = new THREE.Color(settings.color);
  const petalRim = petalBase.clone().lerp(new THREE.Color(0xffe8ee), 0.58);
  const leafBase = new THREE.Color(0x6f9965);
  const sepalBase = new THREE.Color(0x789557);
  const filamentBase = new THREE.Color(0xe9e2ae);
  const antherBase = new THREE.Color(0xd99a35);
  const pistilBase = new THREE.Color(0xc4d58a);
  const count = (heroCount, fieldCount) => Math.round((hero ? heroCount : fieldCount) * density);

  function point(x, y, z, color, size, alpha = 1, part = 0, petalData = null, metaData = null, budData = null) {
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

  // 花冠沿中脉分成两段：下部花筒鼓成钟腹，上部裂片外翻后卷。
  const layers = Math.max(1, settings.layerCount);
  const tubeShare = 0.58 + 0.20 * settings.tubeRatio;
  const tubeLength = corollaLength * tubeShare;
  const lobeLength = corollaLength * (1 - tubeShare);
  const lobeArc = lobeLength * (0.82 + 0.22 * opening);
  const bellyRadius = 0.60 * bellWidth;
  const neckRadius = 0.16 * bellWidth;
  const baseY = -0.04;
  const lobeStep = TAU / petalCount;
  const lobeSeeds = Array.from({ length: petalCount }, () => rand());

  function tubeSurface(v, theta, layerIndex = 0) {
    const layerScale = 1 - layerIndex * 0.10;
    // 钟形：底部圆钝，随后一路向上放宽到花口，不收束，再由裂片接过去外翻。
    const swell = 1 - Math.pow(1 - v, 1.9);
    const rib = Math.pow(0.5 + 0.5 * Math.cos(theta * petalCount), 24);
    const radius = (neckRadius + (bellyRadius - neckRadius) * swell) * layerScale * (1 - 0.018 * rib);
    const axial = baseY + tubeLength * (1 - layerIndex * 0.06) * v;
    const twist = theta + 0.02 * Math.sin(v * Math.PI) + layerIndex * 0.20;
    return [Math.cos(twist) * radius, axial, Math.sin(twist) * radius];
  }

  function rimPoint(layerIndex = 0) {
    return [bellyRadius * (1 - layerIndex * 0.10), baseY + tubeLength * (1 - layerIndex * 0.06)];
  }

  // 裂片中脉的走向：从花口沿花筒切线出发，越翻越平，瓣尖再向后卷。
  const SPINE_STEPS = 32;
  const flareAngle = 0.95 + opening * 0.88;
  const recurve = curl * 0.55;
  const spine = [[0, 0]];
  for (let i = 1; i <= SPINE_STEPS; i++) {
    const s = (i - 0.5) / SPINE_STEPS;
    const alpha = 0.20 + (flareAngle - 0.20) * Math.pow(s, 0.85) + recurve * Math.pow(s, 3.2);
    const [r, y] = spine[i - 1];
    spine.push([r + Math.sin(alpha) * lobeArc / SPINE_STEPS, y + Math.cos(alpha) * lobeArc / SPINE_STEPS]);
  }

  function spineAt(s) {
    const f = THREE.MathUtils.clamp(s, 0, 1) * SPINE_STEPS;
    const i = Math.min(SPINE_STEPS - 1, Math.floor(f));
    const t = f - i;
    return [spine[i][0] + (spine[i + 1][0] - spine[i][0]) * t, spine[i][1] + (spine[i + 1][1] - spine[i][1]) * t];
  }

  // 裂片在花口处彼此相连，向上逐渐收成宽圆的瓣尖，裂缺因此是窄 V 形。
  function lobeHalfWidth(s) {
    return lobeStep * 0.51 * Math.pow(Math.max(0, 1 - Math.pow(s, 1.6)), 0.75);
  }

  function lobeSurface(lobeIndex, s, w, layerIndex = 0) {
    const seed = lobeSeeds[lobeIndex % petalCount];
    const [rimRadius, rimY] = rimPoint(layerIndex);
    const [dr, dy] = spineAt(s);
    const theta = lobeIndex * lobeStep + layerIndex * 0.20 + w * lobeHalfWidth(s);
    const rib = Math.exp(-Math.pow(w / 0.16, 2)) * (1 - s * 0.6);
    const cup = 0.40 * w * w * Math.pow(s, 0.8) * lobeArc;
    const sway = (seed - 0.5) * 0.16 * s * lobeArc;
    const radius = (rimRadius + dr - 0.05 * Math.abs(w) * lobeArc * s) * (1 - 0.018 * rib);
    const axial = rimY + dy - cup + sway;
    return [Math.cos(theta) * radius, axial, Math.sin(theta) * radius, seed];
  }

  function budSurface(u, theta) {
    const radius = 0.03 + 0.20 * bellWidth * Math.pow(Math.sin(Math.PI * u), 0.68);
    return [Math.cos(theta) * radius, baseY + 0.02 + corollaLength * 0.92 * u, Math.sin(theta) * radius];
  }

  const tubeCount = count(4000, 900);
  for (let i = 0; i < tubeCount; i++) {
    const layerIndex = i % layers;
    const v = rand();
    let theta = rand() * TAU;
    // 中脉略密，暗示五条主脉，但不做成硬棱。
    if (rand() < 0.10) theta = Math.round(theta / lobeStep) * lobeStep + (rand() - 0.5) * 0.09;
    const [x, y, z] = tubeSurface(v, theta, layerIndex);
    const u = v * tubeShare;
    const bud = budSurface(u, theta);
    const color = petalBase.clone().lerp(petalRim, 0.05 + v * 0.14).multiplyScalar(0.80 + rand() * 0.34);
    point(x, y, z, color, 0.016 + rand() * 0.017, 0.72 + rand() * 0.28, 7, [u, 0, theta, rand()], null, bud);
  }

  const lobeCount = count(4400, 960);
  for (let i = 0; i < lobeCount; i++) {
    const layerIndex = i % layers;
    const lobeIndex = Math.floor(rand() * petalCount);
    let s = rand();
    while (rand() > lobeHalfWidth(s) / (lobeStep * 0.51)) s = rand();
    const w = rand() * 2 - 1;
    const [x, y, z, seed] = lobeSurface(lobeIndex, s, w, layerIndex);
    const theta = lobeIndex * lobeStep + w * lobeHalfWidth(s);
    const u = tubeShare + s * (1 - tubeShare);
    const bud = budSurface(u, theta);
    const edge = Math.pow(Math.abs(w), 3);
    const color = petalBase.clone().lerp(petalRim, 0.16 + s * 0.22 + edge * 0.30)
      .multiplyScalar(0.80 + rand() * 0.34);
    point(x, y, z, color, 0.016 + rand() * 0.016, 0.74 + rand() * 0.26, 7, [u, 0, theta, seed], null, bud);
  }

  // 裂片边缘补一圈，让外翻的瓣形在粒子云里保持清晰轮廓。
  const marginCount = count(900, 200);
  for (let i = 0; i < marginCount; i++) {
    const layerIndex = i % layers;
    const lobeIndex = Math.floor(rand() * petalCount);
    const s = Math.pow(rand(), 0.75);
    const side = rand() < 0.5 ? -1 : 1;
    const w = side * (1 - rand() * 0.07);
    const [x, y, z, seed] = lobeSurface(lobeIndex, s, w, layerIndex);
    const theta = lobeIndex * lobeStep + w * lobeHalfWidth(s);
    const u = tubeShare + s * (1 - tubeShare);
    const bud = budSurface(u, theta);
    const color = petalRim.clone().multiplyScalar(0.76 + rand() * 0.32);
    point(x, y, z, color, 0.016 + rand() * 0.013, 0.66 + rand() * 0.32, 7, [u, 0, theta, seed], null, bud);
  }

  const stamenReach = tubeLength * 0.56;
  for (let stamen = 0; stamen < 5; stamen++) {
    const theta = stamen / 5 * TAU + 0.32;
    const samples = count(80, 28);
    for (let i = 0; i < samples; i++) {
      const u = rand();
      const anther = u > 0.72;
      const t = anther ? (u - 0.72) / 0.28 : u / 0.72;
      const radial = (anther ? 0.16 + Math.sin(t * Math.PI) * 0.03 : 0.05 + t * 0.11) * settings.centerSize;
      const axial = anther ? stamenReach + (t - 0.5) * 0.16 : 0.03 + t * stamenReach;
      const side = anther ? (rand() - 0.5) * 0.06 : (rand() - 0.5) * 0.012;
      const x = Math.cos(theta) * radial - Math.sin(theta) * side;
      const z = Math.sin(theta) * radial + Math.cos(theta) * side;
      const color = (anther ? antherBase : filamentBase).clone().multiplyScalar(0.72 + rand() * 0.38);
      point(x, baseY + axial, z, color, anther ? 0.022 + rand() * 0.012 : 0.010 + rand() * 0.010,
        0.52 + rand() * 0.42, 1);
    }
  }

  // 花柱粗而直，柱头三裂，每裂向外上方卷起。
  const styleTop = tubeLength * 0.97;
  const pistilCount = count(260, 80);
  for (let i = 0; i < pistilCount; i++) {
    const u = rand();
    const theta = rand() * TAU;
    const radius = (0.030 + 0.012 * Math.sin(Math.PI * u)) * settings.centerSize;
    const axial = 0.02 + u * styleTop;
    const color = pistilBase.clone().multiplyScalar(0.72 + rand() * 0.38);
    point(Math.cos(theta) * radius, baseY + axial, Math.sin(theta) * radius, color,
      0.016 + rand() * 0.012, 0.55 + rand() * 0.40, 1);
  }
  for (let lobe = 0; lobe < 3; lobe++) {
    const theta = lobe / 3 * TAU + 0.4;
    const samples = count(90, 26);
    for (let i = 0; i < samples; i++) {
      const u = rand();
      const spread = (rand() - 0.5) * 0.05;
      const radial = (0.03 + 0.17 * Math.pow(u, 0.8)) * settings.centerSize;
      const axial = styleTop + 0.13 * Math.sin(u * Math.PI * 0.82) - 0.06 * u * u;
      const x = Math.cos(theta) * radial - Math.sin(theta) * spread;
      const z = Math.sin(theta) * radial + Math.cos(theta) * spread;
      const color = pistilBase.clone().lerp(new THREE.Color(0xf0e9b6), u * 0.5).multiplyScalar(0.78 + rand() * 0.30);
      point(x, baseY + axial, z, color, 0.018 + rand() * 0.012, 0.62 + rand() * 0.36, 1);
    }
  }

  const ovaryCount = count(320, 95);
  for (let i = 0; i < ovaryCount; i++) {
    const ratio = (i + 0.5) / ovaryCount;
    const theta = i * goldenAngle;
    const radius = 0.17 * Math.sqrt(ratio);
    const y = baseY - 0.02 - Math.sqrt(Math.max(0, 1 - ratio)) * 0.26;
    point(Math.cos(theta) * radius, y, Math.sin(theta) * radius, sepalBase,
      0.014 + rand() * 0.014, 0.34 + rand() * 0.36, 2);
  }

  // 萼片与裂片互生，自子房顶部向四周平展并略微下垂。
  for (let sepal = 0; sepal < 5; sepal++) {
    const angle = sepal / 5 * TAU + lobeStep * 0.5;
    const sepalSeed = rand();
    const sepalLength = 0.44;
    const samples = count(150, 48);
    for (let i = 0; i < samples; i++) {
      const u = rand();
      let v = rand() * 2 - 1;
      if (rand() < 0.25) v = (rand() - 0.5) * 0.12;
      const width = 0.115 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.7);
      const radial = 0.13 + sepalLength * u * 0.94;
      const y = baseY - 0.05 + sepalLength * (0.30 * u - 0.62 * u * u);
      const side = v * width;
      const x = Math.cos(angle) * radial - Math.sin(angle) * side;
      const z = Math.sin(angle) * radial + Math.cos(angle) * side;
      const budRadius = 0.05 + 0.19 * bellWidth * Math.pow(Math.sin(Math.PI * u), 0.62);
      const bud = [
        Math.cos(angle) * budRadius - Math.sin(angle) * side * 0.42,
        baseY + 0.02 + u * corollaLength * 0.78,
        Math.sin(angle) * budRadius + Math.cos(angle) * side * 0.42,
      ];
      point(x, y, z, sepalBase, 0.017 + rand() * 0.014, 0.52 + rand() * 0.38, 4,
        [u, v, angle, sepalSeed], [0.54, 0.13, 0.02, 0], bud);
    }
  }

  const stemTop = baseY - 0.24;
  const stemCount = count(760, 240);
  for (let i = 0; i < stemCount; i++) {
    const progress = rand();
    const y = stemTop - progress * stemHeight;
    const x = -0.48 * (1 - Math.cos(progress * Math.PI * 0.5)) + (rand() - 0.5) * 0.034;
    const z = -0.06 + Math.sin(progress * Math.PI) * 0.08 + (rand() - 0.5) * 0.038;
    point(x, y, z, leafBase, 0.014 + rand() * 0.016, 0.42 + rand() * 0.36, 2);
  }

  for (let leaf = 0; leaf < leafCount; leaf++) {
    const direction = leaf % 2 === 0 ? -1 : 1;
    const progress = (leaf + 0.65) / Math.max(1, leafCount + 0.5);
    const rootY = stemTop - progress * (stemHeight - 0.35);
    const stemProgress = (stemTop - rootY) / stemHeight;
    const stemX = -0.48 * (1 - Math.cos(stemProgress * Math.PI * 0.5));
    const length = 0.68 + rand() * 0.34;
    const lift = 0.25 + rand() * 0.28;
    const leafSeed = rand();
    const samples = count(260, 80);
    for (let i = 0; i < samples; i++) {
      const u = rand();
      let v = rand() * 2 - 1;
      if (rand() < 0.30) v = (rand() - 0.5) * 0.08;
      const width = 0.23 * settings.leafWidth * Math.pow(Math.sin(Math.PI * u), 0.72) * (0.90 + leafSeed * 0.20);
      const x = stemX + direction * u * length;
      const y = rootY + u * lift + v * width;
      const z = -0.06 + Math.sin(Math.PI * u) * 0.075 + v * v * 0.025;
      const color = leafBase.clone().lerp(sepalBase, Math.max(0, 1 - Math.abs(v) * 4) * 0.28)
        .multiplyScalar(0.68 + rand() * 0.38);
      point(x, y, z, color, 0.019 + rand() * 0.016, 0.46 + rand() * 0.38, 3, [u, leaf, 0, 0]);
    }
  }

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

// —— 羽叶茑萝：长花冠筒、五角星花冠、浅色喉部、缠绕茎与羽状细裂叶 ——
export function createCypressVineGeometry(options = {}) {
  const settings = flowerSettings('cypress', options);
  const hero = settings.hero === true;
  const rand = mulberry32(settings.seed);
  const TAU = Math.PI * 2;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const data = { position: [], bud: [], color: [], size: [], seed: [], alpha: [], part: [], petal: [], meta: [] };
  const petalBase = new THREE.Color(settings.color);
  const throatBase = new THREE.Color(0xffe7db);
  const leafBase = new THREE.Color(0x719064);
  const sepalBase = new THREE.Color(0x8da36a);
  const filamentBase = new THREE.Color(0xf2ead5);
  const count = (heroCount, fieldCount) => Math.round((hero ? heroCount : fieldCount) * settings.density);
  const tubeEnd = 0.25 + settings.tubeRatio * 0.55;

  function point(x, y, z, color, size, alpha = 1, part = 0, petalData = null, metaData = null, budData = null) {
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

  function corollaSurface(u, theta, layerIndex = 0) {
    const lobe = Math.cos(theta * settings.petalCount);
    const layerScale = 1 - layerIndex * 0.13;
    let radius;
    let throat = 0;
    if (u <= tubeEnd) {
      const t = u / tubeEnd;
      radius = 0.040 + 0.060 * Math.pow(t, 1.5);
      throat = Math.pow(t, 5) * 0.32;
    } else {
      const t = (u - tubeEnd) / (1 - tubeEnd);
      const star = 1 + lobe * 0.22 * Math.pow(t, 2.4);
      radius = (0.10 + 0.62 * settings.corollaWidth * Math.pow(t, 0.72)
        * (0.72 + settings.opening * 0.28)) * star;
      throat = Math.pow(1 - t, 2) * 0.82;
    }
    const rim = Math.pow(u, 7);
    radius = (radius + settings.curl * 0.065 * rim * lobe) * layerScale;
    const z = -0.12 - layerIndex * 0.06 + settings.corollaLength * (1 - layerIndex * 0.07) * u
      + settings.corollaLength * 0.035 * rim * lobe + settings.curl * 0.16 * rim * (lobe - 0.20);
    const twist = theta + layerIndex * 0.20;
    return [Math.cos(twist) * radius, Math.sin(twist) * radius, z, throat, lobe];
  }

  function budSurface(u, theta) {
    const radius = 0.020 + 0.075 * settings.corollaWidth * Math.pow(Math.sin(Math.PI * u), 0.65);
    return [Math.cos(theta) * radius, Math.sin(theta) * radius, -0.10 + settings.corollaLength * 0.96 * u];
  }

  const corollaCount = count(7000, 1600);
  const lobeStep = TAU / settings.petalCount;
  for (let i = 0; i < corollaCount; i++) {
    const distribution = rand();
    let u = rand();
    let theta = rand() * TAU;
    // 花口补一圈亮边；中脉只留少量略宽的粒子，不再压成硬棱。
    const onRim = distribution < 0.16;
    const onRib = !onRim && distribution < 0.26;
    if (onRim) u = 0.92 + rand() * 0.08;
    else if (onRib) theta = Math.round(theta / lobeStep) * lobeStep + (rand() - 0.5) * 0.09;
    const [x, y, z, throat, lobe] = corollaSurface(u, theta, i % settings.layerCount);
    const bud = budSurface(u, theta);
    const rim = Math.pow(u, 7);
    const color = petalBase.clone().lerp(throatBase, throat * 0.76 + rim * Math.max(0, lobe) * 0.08)
      .multiplyScalar(0.76 + rand() * 0.36);
    const edgeBoost = onRim ? 1.42 : (onRib ? 1.08 : 0.92);
    point(x, y, z, color, 0.015 + rand() * 0.017 + rim * 0.003,
      edgeBoost * (0.70 + rand() * 0.30), 6, [u, 0, theta, rand()], null, bud);
  }

  const rimCount = count(680, 160);
  for (let i = 0; i < rimCount; i++) {
    const theta = i / rimCount * TAU + (rand() - 0.5) * 0.010;
    const [x, y, z, , lobe] = corollaSurface(1, theta, i % settings.layerCount);
    const color = petalBase.clone().lerp(throatBase, 0.14 + Math.max(0, lobe) * 0.10)
      .multiplyScalar(0.82 + rand() * 0.30);
    point(x, y, z, color, 0.017 + rand() * 0.013, 0.68 + rand() * 0.30, 6,
      [1, 0, theta, rand()], null, budSurface(1, theta));
  }

  for (let stamen = 0; stamen < 5; stamen++) {
    const theta = stamen / 5 * TAU + 0.30;
    const samples = count(90, 30);
    for (let i = 0; i < samples; i++) {
      const u = rand();
      const anther = u > 0.80;
      const t = anther ? (u - 0.80) / 0.20 : u / 0.80;
      const radial = (0.045 + t * 0.12) * settings.centerSize;
      const side = anther ? (rand() - 0.5) * 0.045 : (rand() - 0.5) * 0.010;
      const z = anther ? settings.corollaLength * 0.96 + (t - 0.5) * 0.13 : 0.12 + t * settings.corollaLength * 0.96;
      const x = Math.cos(theta) * radial - Math.sin(theta) * side;
      const y = Math.sin(theta) * radial + Math.cos(theta) * side;
      const color = filamentBase.clone().multiplyScalar(0.78 + rand() * 0.30);
      point(x, y, z, color, anther ? 0.023 + rand() * 0.012 : 0.010 + rand() * 0.010,
        0.58 + rand() * 0.38, 1);
    }
  }

  const pistilCount = count(200, 65);
  for (let i = 0; i < pistilCount; i++) {
    const u = rand();
    const theta = rand() * TAU;
    const radius = (0.014 + 0.018 * Math.sin(Math.PI * u)) * settings.centerSize;
    const color = filamentBase.clone().multiplyScalar(0.72 + rand() * 0.34);
    point(Math.cos(theta) * radius, Math.sin(theta) * radius, u * settings.corollaLength * 1.06,
      color, 0.012 + rand() * 0.011, 0.50 + rand() * 0.38, 1);
  }
  for (let lobe = 0; lobe < 3; lobe++) {
    const theta = lobe / 3 * TAU;
    const samples = count(48, 16);
    for (let i = 0; i < samples; i++) {
      const u = rand();
      const radial = (0.018 + u * 0.065) * settings.centerSize;
      const z = settings.corollaLength * 1.04 + Math.sin(u * Math.PI * 0.7) * 0.08;
      point(Math.cos(theta) * radial, Math.sin(theta) * radial, z, filamentBase,
        0.016 + rand() * 0.012, 0.62 + rand() * 0.34, 1);
    }
  }

  const ovaryCount = count(300, 90);
  for (let i = 0; i < ovaryCount; i++) {
    const ratio = (i + 0.5) / ovaryCount;
    const theta = i * goldenAngle;
    const radius = 0.17 * settings.centerSize * Math.sqrt(ratio);
    const z = -0.17 - Math.sqrt(Math.max(0, 1 - ratio)) * 0.23;
    point(Math.cos(theta) * radius, Math.sin(theta) * radius, z, sepalBase,
      0.014 + rand() * 0.014, 0.36 + rand() * 0.36, 2);
  }

  for (let sepal = 0; sepal < 5; sepal++) {
    const angle = sepal / 5 * TAU + 0.18;
    const sepalSeed = rand();
    const samples = count(120, 42);
    for (let i = 0; i < samples; i++) {
      const u = rand();
      const v = rand() * 2 - 1;
      const width = 0.085 * Math.pow(Math.sin(Math.PI * u), 0.62);
      const radial = 0.08 + u * 0.46;
      const side = v * width;
      const x = Math.cos(angle) * radial - Math.sin(angle) * side;
      const y = Math.sin(angle) * radial + Math.cos(angle) * side;
      const z = -0.19 - Math.sin(Math.PI * u * 0.75) * 0.15 - u * 0.08;
      const budRadius = 0.04 + 0.13 * Math.pow(Math.sin(Math.PI * u), 0.62);
      const bud = [
        Math.cos(angle) * budRadius - Math.sin(angle) * side * 0.40,
        Math.sin(angle) * budRadius + Math.cos(angle) * side * 0.40,
        -0.08 + u * settings.corollaLength * 0.55,
      ];
      point(x, y, z, sepalBase, 0.015 + rand() * 0.014, 0.50 + rand() * 0.36, 4,
        [u, v, angle, sepalSeed], [0.46, 0.085, 0.02, 0], bud);
    }
  }

  const stemCount = count(820, 260);
  for (let i = 0; i < stemCount; i++) {
    const progress = rand();
    const angle = progress * TAU * 1.35;
    const y = -0.15 - progress * settings.stemHeight;
    const x = Math.sin(angle) * 0.18 * (0.35 + progress) + (rand() - 0.5) * 0.028;
    const z = -0.12 + Math.cos(angle) * 0.075 + (rand() - 0.5) * 0.028;
    point(x, y, z, leafBase, 0.012 + rand() * 0.015, 0.32 + rand() * 0.36, 2);
  }

  for (let vine = 0; vine < 2; vine++) {
    const samples = count(180, 60);
    const direction = vine === 0 ? -1 : 1;
    for (let i = 0; i < samples; i++) {
      const u = rand();
      const angle = u * TAU * 1.55 + vine * Math.PI;
      const radius = 0.035 + u * 0.13;
      const x = direction * 0.12 + Math.sin(angle) * radius;
      const y = -0.65 - vine * 0.80 - u * 0.72;
      const z = -0.10 + Math.cos(angle) * radius;
      point(x, y, z, leafBase, 0.010 + rand() * 0.012, 0.26 + rand() * 0.34, 2);
    }
  }

  for (let leaf = 0; leaf < settings.leafCount; leaf++) {
    const direction = leaf % 2 === 0 ? -1 : 1;
    const rootY = -0.55 - (leaf / Math.max(1, settings.leafCount - 1)) * (settings.stemHeight - 0.80);
    const stemT = (-0.15 - rootY) / settings.stemHeight;
    const angle = stemT * TAU * 1.35;
    const rootX = Math.sin(angle) * 0.18 * (0.35 + stemT);
    const length = 0.65 + rand() * 0.28;
    const samples = count(480, 150);
    for (let i = 0; i < samples; i++) {
      const u = rand();
      const rachis = rand() < 0.18;
      const side = rand() < 0.5 ? -1 : 1;
      const q = rand();
      const leafletLength = (0.07 + 0.21 * Math.pow(Math.sin(Math.PI * u), 0.60)) * settings.leafWidth;
      const x = rootX + direction * (u * length + (rachis ? 0 : q * leafletLength * 0.45));
      const y = rootY + u * 0.34 + (rachis ? (rand() - 0.5) * 0.012 : side * q * leafletLength);
      const z = -0.12 + Math.cos(angle) * 0.075 + Math.sin(Math.PI * u) * 0.05 + (rachis ? 0 : side * q * 0.025);
      const color = leafBase.clone().lerp(sepalBase, rachis ? 0.30 : 0.08).multiplyScalar(0.72 + rand() * 0.36);
      point(x, y, z, color, 0.016 + rand() * 0.013, 0.42 + rand() * 0.36, 3, [u, leaf, 0, 0]);
    }
  }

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

// —— 远景微粒：提供空间纵深，不依赖昂贵的体积雾 ——
export function createAtmosphereGeometry(count = 5200, seed = 913) {
  const rand = mulberry32(seed);
  const positions = [], colors = [], sizes = [], seeds = [], alphas = [], parts = [];
  const near = new THREE.Color(0x47796b);
  const far = new THREE.Color(0x738b72);
  for (let i = 0; i < count; i++) {
    const z = 4 - rand() * 28;
    const spread = 5 + Math.max(0, -z) * 0.26;
    positions.push((rand() - 0.5) * spread * 2, (rand() - 0.5) * 13, z);
    const color = near.clone().lerp(far, rand()).multiplyScalar(0.3 + rand() * 0.55);
    colors.push(color.r, color.g, color.b);
    sizes.push(0.018 + Math.pow(rand(), 4) * 0.12);
    seeds.push(rand());
    alphas.push(0.12 + rand() * 0.35);
    parts.push(2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  geometry.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1));
  geometry.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 1));
  geometry.setAttribute('aBud', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('aPetal', new THREE.Float32BufferAttribute(new Float32Array(count * 4), 4));
  geometry.setAttribute('aMeta', new THREE.Float32BufferAttribute(new Float32Array(count * 4), 4));
  geometry.userData.fullCount = count;
  return geometry;
}

// —— 叶脉网：几片大叶子的主脉、侧脉与细脉，用光点沿脉铺成，不画叶缘 ——
// 越靠叶缘越淡，读起来是半抽象的叶；aMeta = (沿脉位置, 脉的层级, 亮度倍率, 叶片相位)，
// 着色器用沿脉位置做一道从叶基流向叶尖的亮斑。
const VEIN_LEAVES = [
  { base: [-2.2, -4.9, -4.4], angle: 2.23, length: 8.8, width: 2.5, roll: 0.22, bow: 0.05, bend: 0.50, pairs: 11 },
  { base: [2.4, -5.0, -5.0], angle: 0.94, length: 8.6, width: 2.4, roll: -0.20, bow: -0.05, bend: 0.45, pairs: 11 },
  { base: [-2.8, 3.9, -6.4], angle: 2.95, length: 6.4, width: 1.8, roll: 0.30, bow: 0.04, bend: -0.30, pairs: 9 },
  { base: [3.0, 3.6, -6.0], angle: 0.35, length: 6.0, width: 1.7, roll: -0.28, bow: -0.04, bend: -0.30, pairs: 9 },
  { base: [-0.6, -5.4, -3.6], angle: 2.50, length: 4.6, width: 1.4, roll: 0.35, bow: 0.06, bend: 0.35, pairs: 7 },
  { base: [1.0, -5.6, -3.9], angle: 0.55, length: 4.8, width: 1.45, roll: -0.32, bow: -0.05, bend: 0.30, pairs: 7 },
];

export function createVeinGeometry({ leaves = VEIN_LEAVES, seed = 5207 } = {}) {
  const rand = mulberry32(seed);
  const data = { position: [], bud: [], color: [], size: [], seed: [], alpha: [], part: [], petal: [], meta: [] };
  const palette = [
    new THREE.Color(0x9ad2b2), // 主脉与叶柄
    new THREE.Color(0x62a189), // 侧脉
    new THREE.Color(0x3d7a66), // 细脉
    new THREE.Color(0x245c4b), // 叶肉雾点
  ];

  function emit(x, y, z, level, size, alpha, flow, light, phase) {
    const color = palette[level];
    data.position.push(x, y, z);
    data.bud.push(x, y, z);
    data.color.push(color.r, color.g, color.b);
    data.size.push(size);
    data.seed.push(rand());
    data.alpha.push(alpha);
    data.part.push(11);
    data.petal.push(0, 0, 0, 0);
    data.meta.push(flow, level, light, phase);
  }

  for (const leaf of leaves) {
    const { base, angle, length, width, pairs } = leaf;
    const roll = leaf.roll ?? 0;
    const bow = leaf.bow ?? 0;
    const bend = leaf.bend ?? 0;
    const fold = leaf.fold ?? 0.16;
    const dirX = Math.cos(angle), dirY = Math.sin(angle);
    const latX = -dirY, latY = dirX;
    const cosRoll = Math.cos(roll), sinRoll = Math.sin(roll);
    const phase = rand();
    const halfWidth = (s) => {
      const t = THREE.MathUtils.clamp(s, 0, 1);
      return width * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.75);
    };
    // 叶面坐标（a 沿主脉、b 横向、lift 离面）→ 世界坐标；叶面沿主脉对折、沿长度微弯。
    function place(a, b, lift = 0) {
      const s = a / length;
      const lateral = b + bow * length * 2 * s * (1 - s);
      const out = lift + fold * Math.abs(b) * (0.4 + 0.6 * THREE.MathUtils.clamp(s, 0, 1)) + bend * s * s;
      return [
        base[0] + dirX * a + latX * (cosRoll * lateral - sinRoll * out),
        base[1] + dirY * a + latY * (cosRoll * lateral - sinRoll * out),
        base[2] + sinRoll * lateral + cosRoll * out,
      ];
    }
    // 越靠叶缘越淡：叶缘只靠脉的末端暗示，不画轮廓线。
    function edgeFade(a, b) {
      const reach = halfWidth(a / length);
      if (reach < 0.05) return 1;
      return 1 - 0.55 * THREE.MathUtils.smoothstep(Math.abs(b) / reach, 0.55, 1.0);
    }
    const flowAt = (a, b) => THREE.MathUtils.clamp((a + 0.35 * Math.abs(b)) / (length * 1.05), 0, 1.3);
    // 沿一条参数曲线铺点：点径与亮度从起点线性过渡到终点，位置带一点横向抖动。
    function trace(path, pathLength, level, density, sizeFrom, sizeTo, alphaFrom, alphaTo, light, jitter) {
      const samples = Math.max(2, Math.round(pathLength * density));
      for (let i = 0; i < samples; i++) {
        const t = (i + rand()) / samples;
        const [a, b] = path(t);
        const p = place(a, b + (rand() - 0.5) * jitter * 2);
        const size = (sizeFrom + (sizeTo - sizeFrom) * t) * (0.85 + rand() * 0.3);
        const alpha = (alphaFrom + (alphaTo - alphaFrom) * t) * (0.8 + rand() * 0.4) * edgeFade(a, b);
        emit(p[0], p[1], p[2], level, size, alpha, flowAt(a, b), light, phase + rand() * 0.05);
      }
    }

    // 叶柄：从叶片基部向后伸出一小段，让叶子有落点。
    const petiole = length * 0.14;
    trace((t) => [-petiole * (1 - t), -bow * length * 0.5 * (1 - t) * (1 - t)], petiole, 0, 30, 0.100, 0.092, 0.80, 0.78, 1.0, 0.016);
    // 主脉
    trace((t) => [t * length, 0], length, 0, 30, 0.100, 0.058, 0.80, 0.46, 1.0, 0.016);

    for (const side of [-1, 1]) {
      for (let i = 0; i < pairs; i++) {
        const s = 0.07 + 0.80 * ((i + rand() * 0.5) / pairs);
        const a0 = s * length;
        const reach = halfWidth(s);
        const a1 = Math.min(length * 0.985, a0 + length * (0.13 + 0.15 * rand()));
        const ctrl = [a0 + length * 0.05, side * reach * 0.72];
        const end = [a1, side * reach * 0.94];
        // 弓形侧脉：先斜着离开主脉，再向叶尖收拢，末段贴近叶缘。
        const bezier = (t) => {
          const u = 1 - t;
          return [u * u * a0 + 2 * u * t * ctrl[0] + t * t * end[0], 2 * u * t * ctrl[1] + t * t * end[1]];
        };
        const veinLength = Math.hypot(end[0] - a0, end[1]) * 1.08;
        trace(bezier, veinLength, 1, 34, 0.072, 0.036, 0.75, 0.28, 0.9, 0.012);

        // 细脉：从侧脉向两侧分出短枝，越靠近叶缘越短；末端伸到叶缘外的直接不要。
        const twigs = Math.max(2, Math.round(veinLength * 3.2));
        for (let k = 0; k < twigs; k++) {
          const t = 0.12 + 0.80 * ((k + rand()) / twigs);
          const [qa, qb] = bezier(t);
          const [na, nb] = bezier(Math.min(1, t + 0.02));
          const tangent = Math.atan2(nb - qb, na - qa);
          const turn = (rand() < 0.5 ? -1 : 1) * (0.9 + rand() * 0.6);
          const twigLength = (0.10 + 0.20 * rand()) * (1 - 0.45 * t) * (width / 2.2);
          const twig = (u) => [
            qa + Math.cos(tangent + turn) * twigLength * u + Math.cos(tangent) * twigLength * 0.25 * u * u,
            qb + Math.sin(tangent + turn) * twigLength * u + Math.sin(tangent) * twigLength * 0.25 * u * u,
          ];
          const [ea, eb] = twig(1);
          if (ea > length * 0.99 || Math.abs(eb) > halfWidth(ea / length) * 0.98) continue;
          trace(twig, twigLength, 2, 30, 0.042, 0.024, 0.50, 0.18, 0.8, 0.010);
        }

        // 侧脉之间从主脉分出的短脉，避免主脉两侧排成一把等距的梳子。
        if (i < pairs - 1) {
          const a = a0 + length * (0.40 / pairs);
          const shortReach = halfWidth(a / length) * (0.22 + 0.14 * rand());
          const shortLength = shortReach * 1.1;
          trace((t) => [a + shortLength * 0.55 * t, side * shortReach * t], shortLength, 2, 30, 0.042, 0.024, 0.46, 0.20, 0.8, 0.010);
        }
      }
    }

    // 叶肉雾点：极淡的一层，让叶脉有底可依，但不至于连成一片实心叶。
    const haze = Math.round(length * width * 20);
    for (let i = 0; i < haze; i++) {
      const s = 0.03 + 0.95 * rand();
      const a = s * length;
      const b = (rand() * 2 - 1) * halfWidth(s) * 0.97;
      const p = place(a, b);
      emit(p[0], p[1], p[2], 3, 0.035 + rand() * 0.05, (0.14 + rand() * 0.12) * edgeFade(a, b), flowAt(a, b), 0.7, phase);
    }
  }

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
  return geometry;
}

// —— 叶序螺旋：与花瓣同源的黄金角点阵，留在远景当“另一尺度的生成痕迹” ——
// 花朵正好落在螺旋中心的空眼里；斐波那契序号的点用金色提亮，留下可读的生成指纹。
export function createPhyllotaxisGeometry({ count = 12000, innerRadius = 2.8, outerRadius = 8.8, seed = 1373 } = {}) {
  const rand = mulberry32(seed);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const fibonacci = new Set([1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597, 2584, 4181]);
  const sage = new THREE.Color(0x6f9c88);
  const deep = new THREE.Color(0x2c5648);
  const gold = new THREE.Color(0xe0bd62);
  const positions = [], colors = [], sizes = [], seeds = [], alphas = [], parts = [], metas = [];
  const span = outerRadius * outerRadius - innerRadius * innerRadius;
  for (let i = 0; i < count; i++) {
    const ratio = (i + 0.5) / count;
    // 环带上等面积密度（r² 线性增长），螺旋臂才不会被内圈挤扁。
    const radius = Math.sqrt(innerRadius * innerRadius + span * ratio);
    const theta = i * goldenAngle;
    const x = Math.cos(theta) * radius + (rand() - 0.5) * 0.05;
    const y = Math.sin(theta) * radius + (rand() - 0.5) * 0.05;
    const z = (rand() - 0.5) * 0.18;
    const inner = THREE.MathUtils.smoothstep(radius, innerRadius, innerRadius + 1.6);
    const outer = 1 - THREE.MathUtils.smoothstep(radius, outerRadius - 2.6, outerRadius);
    const node = fibonacci.has(i);
    const color = node ? gold : deep.clone().lerp(sage, rand()).multiplyScalar(0.55 + rand() * 0.45);
    positions.push(x, y, z);
    colors.push(color.r, color.g, color.b);
    sizes.push(node ? 0.240 : 0.065 + Math.pow(rand(), 3) * 0.150);
    seeds.push(rand());
    alphas.push((node ? 0.95 : 0.40 + rand() * 0.46) * inner * outer);
    parts.push(8);
    metas.push(radius, theta, 0, 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aBud', new THREE.Float32BufferAttribute(positions.slice(), 3));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  geometry.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1));
  geometry.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 1));
  geometry.setAttribute('aPetal', new THREE.Float32BufferAttribute(new Float32Array(count * 4), 4));
  geometry.setAttribute('aMeta', new THREE.Float32BufferAttribute(metas, 4));
  geometry.userData.fullCount = count;
  return geometry;
}

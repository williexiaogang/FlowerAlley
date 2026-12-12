import * as THREE from 'three';
import { FLOWER_PRESETS } from './generators.js';
import { createCloud, addStem, PETAL_RANGES, UNUSED_PARAMS } from './generators-extra.js';

const { sin, cos, PI, pow } = Math;
const tau = PI * 2;
const color = (hex) => new THREE.Color(hex);
const violet = color('#7230ae');
const cream = color('#fff2cf'),
  gold = color('#ffd763'),
  jade = color('#69a569');
const base = [0, 0, 0];
const radial = (a, r, v, z) => [r * cos(a) - v * sin(a), r * sin(a) + v * cos(a), z];
const oval = (t) => pow(Math.max(0, sin(PI * t)), 0.63);

// 花形、参数和镜头在同一处登记，预览与网页使用同一个生成器。
export const specialFlowers = {};
function register(type, label, latin, model, preset, range, labels, view) {
  FLOWER_PRESETS[type] = {
    corollaLength: 1,
    corollaWidth: 1,
    opening: 0.85,
    curl: 0.4,
    layerCount: 1,
    tubeRatio: 0.42,
    centerSize: 1,
    stemHeight: 2.6,
    leafCount: 3,
    leafWidth: 1,
    density: 1,
    seed: 71,
    ...preset,
  };
  const [min, max, name, unit] = range;
  PETAL_RANGES[type] = { min, max, label: name, unit: ' ' + unit };
  UNUSED_PARAMS[type] = ['layerCount', 'tubeRatio', 'centerSize'].filter((key) => !labels[key]);
  specialFlowers[type] = {
    label,
    latin,
    labels,
    download: null,
    tilt: 0,
    yaw: 0,
    budTilt: 0.19,
    scale: 1,
    ...view,
    generator(options = {}) {
      const cloud = createCloud(type, options);
      model(tools(cloud), cloud.settings);
      return cloud.finish();
    },
  };
}

// 参数曲面使用双侧等距描边和内部散点。aPetal.yzw 保存局部变形轴的原点。
function tools(cloud) {
  const { point, count, rand, settings } = cloud;
  const main = color(settings.color);
  const light = main.clone().lerp(cream, 0.36);
  const stem = (top, options = {}) => addStem(cloud, { leafBase: jade, top, offsetZ: 0, ...options });
  function branch(n, path, tint = jade) {
    const total = count(n, Math.ceil(n / 4));
    for (let i = 0; i < total; i++) {
      const [x, y, z] = path((i + rand()) / total);
      point(x + (rand() - 0.5) * 0.016, y + (rand() - 0.5) * 0.016, z, tint, 0.023, 0.76, 2);
    }
  }
  function sample(
    n,
    shape,
    paint,
    {
      origin = base,
      delay = 0,
      bud,
      thin = false,
      size = 0.028,
      lightness = 1,
      tip = true,
      progress = (t) => t,
    } = {},
  ) {
    const total = count(n, Math.ceil(n * 0.21));
    const pairs = thin ? 0 : Math.floor(total * 0.22);
    for (let i = 0; i < total; i++) {
      const rim = i < pairs * 2;
      const t = rim ? (Math.floor(i / 2) + rand() * 0.42) / pairs : (i - pairs * 2 + rand()) / (total - pairs * 2);
      const v = rim ? (i % 2 ? 1 : -1) : rand() * 2 - 1;
      const pos = shape(t, v);
      const closed = bud ? bud(t, v) : pos.map((p, k) => origin[k] + (p - origin[k]) * 0.14);
      const tint = typeof paint === 'function' ? paint(t, v) : paint;
      const gain = (rim ? 1.55 : thin ? 1.18 : 0.72) * lightness;
      point(
        ...pos,
        tint,
        size * (0.86 + rand() * 0.35),
        gain,
        9,
        [tip ? progress(t) : 0, ...origin],
        [delay, 0.16, 0.8 + rand() * 0.4, 0],
        closed,
      );
    }
  }
  const thread = (n, path, tint, options) => sample(n, path, tint, { thin: true, size: 0.024, ...options });
  return { sample, thread, main, light, stem, branch, rand };
}

function passion({ sample, thread, main, light, stem, rand }, s) {
  const R = 1.12 * s.corollaLength,
    core = 0.18 * s.centerSize;
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10;
    sample(
      545,
      (t, v) =>
        radial(
          a,
          0.05 + R * t * (0.62 + 0.45 * s.opening),
          v * 0.29 * s.corollaWidth * oval(t),
          -0.1 * t + 0.13 * sin(PI * t) - s.curl * 0.24 * t * t + 0.045 * (i % 2),
        ),
      (t) => light.clone().lerp(cream, 0.48 * t),
      { delay: 0.045 * (i % 2), bud: (t, v) => radial(a, 0.12 * oval(t), v * 0.05, 0.45 * t) },
    );
  }
  for (let layer = 0; layer < s.layerCount; layer++)
    for (let j = 0; j < s.petalCount; j++) {
      const a = (tau * (j + 0.5 * layer)) / s.petalCount;
      const reach = R * (0.71 + rand() * 0.08) * pow(0.79, layer);
      thread(
        46,
        (t) =>
          radial(
            a,
            core + reach * t,
            0.028 * sin(t * 15) * t,
            0.17 + 0.035 * layer + 0.06 * sin(PI * t) + s.curl * 0.085 * sin(t * 19 + a * 3) * t,
          ),
        (t) => (t < 0.27 ? violet : t < 0.55 ? cream : main),
        { delay: 0.13 + 0.035 * layer, size: 0.025 },
      );
    }
  thread(140, (t, v) => [0.035 * v, 0, 0.55 * t], jade, { size: 0.04, tip: false });
  for (let k = 0; k < 8; k++) {
    const high = k >= 5,
      a = (tau * k) / (high ? 3 : 5),
      z = high ? 0.62 : 0.39;
    thread(110, (t, v) => radial(a, core * 1.65 * t, v * 0.016, z - 0.12 * (1 - t)), jade, {
      delay: 0.24,
      tip: false,
    });
    sample(
      110,
      (t, v) => radial(a, core * 1.65 + v * 0.038 * oval(t), 0.16 * (t - 0.5), z + 0.01 * v),
      high ? light : gold,
      { delay: 0.29, tip: false, size: 0.035 },
    );
  }
  stem(-0.06, { bend: 0.22, leafHalf: 0.22 });
}

function bird({ sample, main, light, stem }, s) {
  const origin = [0, -0.4, 0];
  // 舟形苞片横卧在花茎顶端，花朵逐朵从苞片中伸出。
  sample(
    2150,
    (t, v) => [
      -0.63 + t * 1.98,
      -0.32 + 0.21 * t * t - 0.14 * oval(t) + v * 0.17 * oval(t),
      0.17 * oval(t) * (1 - v * v),
    ],
    (t, v) => (v > 0.75 ? main : jade.clone().lerp(color('#335496'), t)),
    { origin, tip: false },
  );
  for (let i = 0; i < s.petalCount; i++) {
    const f = i / Math.max(1, s.petalCount - 1);
    const root = [-0.33 + 0.57 * f, -0.37 + 0.04 * f, 0];
    const angle = (f - 0.65) * 1.41 * s.opening - 0.19;
    const length = (1.44 - 0.45 * f + 0.22 * sin(PI * f * 2)) * s.corollaLength;
    sample(
      1120,
      (t, v) => {
        const width = v * oval(t) * 0.155 * s.corollaWidth * (1.2 - t * 0.55);
        return [
          root[0] + length * t * sin(angle) - s.curl * 0.28 * t * t + width * cos(angle),
          root[1] + length * t * cos(angle) - width * sin(angle),
          0.15 * t * sin(PI * t + i) + width * 0.39,
        ];
      },
      (t) => main.clone().lerp(light, t * 0.55),
      { origin: root, delay: 0.03 + 0.31 * f, bud: (t) => [root[0] + 0.5 * t, root[1], 0] },
    );
  }
  for (const side of [-1, 1])
    sample(
      860,
      (t, v) => [1.45 * t, -0.29 + t * (0.36 + s.tubeRatio * 0.67) + v * 0.11 * oval(t), side * 0.12 * oval(t)],
      color('#566bff'),
      { origin, delay: 0.23 },
    );
  stem(-0.4, { leafStyle: 'blade', leafRoot: 'base', leafLength: 1.35, leafHalf: 0.29, bend: -0.2 });
}

function hearts({ sample, main, light, stem, branch }, s) {
  const arch = (t) => [-1.24 + 2.48 * t, 0.1 + s.opening * 0.88 * sin(t * 2.67), 0.19 * sin(t * PI)];
  branch(680, arch);
  // 主茎向左弯到花序基部。
  branch(370, (t) => [-1.24 * pow(sin((t * PI) / 2), 2), -0.82 + 0.92 * t, 0]);
  stem(-0.82, { leafLength: 0.89, leafHalf: 0.21 });
  for (let i = 0; i < s.petalCount; i++) {
    const f = (i + 0.5) / s.petalCount;
    const [x, y, z] = arch(0.12 + 0.88 * f);
    const drop = 0.12 + s.tubeRatio * (0.46 + 0.12 * sin(i * 2));
    const origin = [x, y - drop, z];
    branch(72, (t) => [x, y - drop * t, z]);
    const size = (0.254 - 0.056 * f) * Math.min(1, 5 / s.petalCount);
    const w = size * s.corollaWidth,
      h = size * s.corollaLength;
    // 在两片外瓣之间补一层较暗的内壁，正面有体积，侧面可见鼓起的轮廓。
    sample(
      420,
      (t, v) => [x + 0.71 * w * v * oval(t), y - drop - 1.32 * h * t, z - 0.33 * w * oval(t) * (1 - v * v)],
      main,
      { origin, delay: f * 0.31, thin: true, lightness: 0.56 },
    );
    for (const side of [-1, 1]) {
      sample(
        760,
        (t, v) => {
          const a = PI * t;
          const r = 0.98 * pow(sin(a), 3);
          const outline = (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a) - 5) / 16;
          return [
            x + side * w * (r * (0.72 + 0.28 * v) + s.curl * 0.18 * pow(t, 7)),
            y - drop + h * (outline - 0.13 * (1 - v) * sin(a)),
            z + 0.36 * w * (1 - v * v) * sin(a),
          ];
        },
        (t) => main.clone().lerp(light, t * 0.65),
        { origin, delay: f * 0.31 },
      );
    }
    sample(
      210,
      (t, v) => [x + v * w * 0.15 * oval(t), y - drop - h * (1.04 + t * 0.68 * s.centerSize), z + 0.035],
      cream,
      { origin, delay: 0.19 + f * 0.19, tip: false },
    );
  }
}

function crest({ sample, main, light, stem }, s) {
  const origin = [0, -0.72, 0];
  for (let j = 0; j < s.layerCount; j++) {
    const layer = j - (s.layerCount - 1) / 2;
    // 从窄花梗向外扩成波状扇面，顶缘沿同一曲面加密，避免轮廓与花体分开。
    function surface(t, v) {
      const a = v * (0.57 + 0.65 * s.opening);
      const phase = PI * s.petalCount * v + layer * 0.86 + 3 * t;
      const folds = sin(phase) + s.curl * 0.56 * sin(phase * 2.5);
      const width = pow(t, 1.32) * s.corollaWidth;
      const ridges = t ** 3 * (0.13 * cos(phase) + 0.078 * s.curl * cos(phase * 2.5));
      return [
        sin(a) * width * (1.37 + 0.12 * folds) + 0.045 * t * sin(2 * phase),
        origin[1] + s.corollaLength * (1.62 * t * cos(0.59 * a) + ridges + 0.1 * t * sin(4 * a)),
        0.24 * layer * t + (0.15 + 0.19 * s.curl) * folds * t * t,
      ];
    }
    const bud = (t, v) => [v * 0.12 * t, origin[1] + 0.39 * t, 0.035 * layer * t];
    const opts = { origin, delay: j * 0.055, thin: true, bud };
    sample(5650, surface, (t) => main.clone().lerp(light, 0.2 * t ** 3), { ...opts, size: 0.03 });
    sample(1740, (u, v) => surface(1 - 0.015 * Math.abs(v), 2 * u - 1), main.clone().lerp(light, 0.58), {
      ...opts,
      size: 0.031,
      progress: () => 1,
      bud: (u) => bud(1, 2 * u - 1),
    });
  }
  stem(origin[1], { leafHalf: 0.16, leafLength: 0.94 });
}

function columbine({ sample, thread, main, light, stem }, s) {
  for (let i = 0; i < s.petalCount; i++) {
    const a = (tau * i) / s.petalCount + PI / 2;
    const b = a + PI / s.petalCount;
    sample(
      850,
      (t, v) =>
        radial(
          a,
          1.21 * s.corollaLength * t * (0.64 + s.opening * 0.43),
          0.265 * s.corollaWidth * oval(t) * v,
          -0.14 * t + 0.19 * sin(PI * t) - 0.12 * v * v * oval(t),
        ),
      (t) => main.clone().lerp(light, 0.52 * t),
      { delay: 0.04 },
    );
    // 花瓣前端为浅杯，背后延伸为向内弯的细距。
    sample(
      720,
      (t, v) =>
        radial(b, 0.13 + 0.43 * t, 0.245 * v * s.corollaWidth * oval(t), 0.09 + 0.49 * t - 0.18 * v * v * oval(t)),
      (t) => light.clone().lerp(cream, t),
      { delay: 0.15 },
    );
    sample(
      560,
      (t, v) =>
        radial(
          b,
          0.2 + (0.44 + 0.85 * s.tubeRatio) * sin(1.57 * t) + 0.13 * v * (1 - t),
          0.27 * s.curl * t * t,
          -(0.51 + s.tubeRatio) * t + 0.3 * s.curl * t ** 5,
        ),
      main,
      { delay: 0.06 },
    );
  }
  for (let i = 0; i < 24; i++) {
    const a = i * 2.4;
    thread(
      24,
      (t) => radial(a, 0.16 * t * s.centerSize, 0, 0.12 + 0.6 * t),
      (t) => (t > 0.8 ? gold : cream),
      { delay: 0.27, tip: false },
    );
  }
  stem(-0.07, { bend: 0.22, leafHalf: 0.19 });
}

function fuchsia({ sample, thread, main, light, stem, branch }, s) {
  const origin = [0, 0.64, 0];
  // 弯垂花梗，长花筒，反折的萼片与分层裙瓣。
  stem(-0.18, { bend: 0.25, leafLength: 0.78, leafHalf: 0.17, offsetZ: -0.45 });
  branch(560, (t) => [-1.12 * sin(PI * t), -0.18 + 1.56 * t + 0.18 * sin(t * PI * 2 + PI), -0.45 * (1 - t)]);
  branch(135, (t) => [0, 1.38 - 0.13 * t, 0]);
  sample(
    840,
    (t, v) => [0.105 * cos(PI * v) * (1 + 0.43 * t), 1.25 - 0.61 * t, 0.105 * sin(PI * v) * (1 + 0.43 * t)],
    main,
    { origin, tip: false, bud: (t) => [0, 1.25 - 0.61 * t, 0] },
  );
  for (let i = 0; i < s.petalCount; i++) {
    const a = (tau * i) / s.petalCount + 0.35;
    sample(
      940,
      (t, v) => {
        const r = 0.11 + 0.93 * t * s.opening;
        const w = 0.2 * oval(t) * v * s.corollaWidth;
        return [r * cos(a) - w * sin(a), 0.64 - 0.69 * t + (s.curl + 0.15) * t * t, r * sin(a) + w * cos(a)];
      },
      (t) => main.clone().lerp(light, 0.42 * t),
      { origin, delay: 0.035 },
    );
    for (let j = 0; j < s.layerCount; j++) {
      const angle = a + (PI * (1 + j * 0.7)) / s.petalCount;
      sample(
        560,
        (t, v) => {
          const b = angle + ((v * PI) / s.petalCount) * (1 + 0.08 * sin(PI * t));
          const r = 0.08 + (0.39 - 0.045 * j) * s.corollaWidth * sin(t * 1.77);
          return [cos(b) * r, 0.63 - t * s.corollaLength * (0.81 + 0.085 * j) + 0.1 * t * v * v, sin(b) * r];
        },
        (t) => color('#6221bc').lerp(main, 0.18 + 0.44 * t),
        { origin, delay: 0.12 + 0.045 * j },
      );
    }
  }
  for (let i = 0; i < 9; i++) {
    const a = (tau * i) / 8;
    thread(
      100,
      (t) => [cos(a) * 0.25 * t, 0.52 - t * (1.15 + 0.48 * s.centerSize + (i === 8 ? 0.2 : 0)), sin(a) * 0.25 * t],
      (t) => (t > 0.95 ? gold : light),
      { origin, delay: 0.32, tip: false },
    );
  }
}

function calla({ sample, thread, main, light, stem }, s) {
  const origin = [0, -0.8, 0];
  function spathe(t, v) {
    const angle = v * PI * (1.27 - s.opening * 0.38 * t) + s.curl * 1.15 * (1 - t);
    const r = (0.09 + s.corollaWidth * (0.57 * t + 0.2 * t ** 4)) * (1 + 0.16 * v);
    const tip = pow(1 - Math.abs(v), 3);
    return [
      sin(angle) * r - 0.39 * tip * t * t,
      -0.8 + s.corollaLength * t * (1.16 + 0.92 * tip - 0.15 * cos(angle)) + 0.13 * v * t,
      -cos(angle) * r - 0.34 * s.curl * t ** 4,
    ];
  }
  sample(9200, spathe, (t, v) => main.clone().lerp(light, 0.38 * t + 0.2 * Math.abs(v)), {
    origin,
    bud: (t, v) => [0.13 * sin(v * PI), -0.8 + t * 1.28, -0.13 * cos(v * PI)],
  });
  thread(1300, (u, v) => spathe(1 - 0.012 * Math.abs(v), 2 * u - 1), light, {
    origin,
    size: 0.027,
    progress: () => 1,
    bud: (t) => [0.13 * sin((2 * t - 1) * PI), 0.48, -0.13 * cos((2 * t - 1) * PI)],
  });
  sample(
    1150,
    (t, v) => {
      const radius = 0.075 * s.centerSize * (1 - 0.25 * t);
      return [radius * cos(PI * v), -0.42 + 1.1 * t, 0.12 + radius * sin(PI * v)];
    },
    gold,
    { origin, delay: 0.16, tip: false, size: 0.032 },
  );
  stem(-0.8, { leafStyle: 'blade', leafRoot: 'base', leafLength: 1.52, leafHalf: 0.32 });
}

register(
  'passion',
  '西番莲',
  'Passiflora caerulea',
  passion,
  { color: '#6078fc', petalCount: 68, layerCount: 2 },
  [24, 100, '每轮花丝', '根'],
  { layerCount: '花丝轮数', curl: '花丝波幅', centerSize: '花柱宽度' },
  { scale: 1.16, tilt: -0.08 },
);
register(
  'bird',
  '天堂鸟',
  'Strelitzia reginae',
  bird,
  { color: '#ff8125', petalCount: 5 },
  [3, 10, '萼片数量', '片'],
  { opening: '展翼角度', tubeRatio: '蓝瓣仰角', curl: '萼片弯曲' },
  { scale: 1.05, tilt: 0.05 },
);
register(
  'hearts',
  '荷包牡丹',
  'Lamprocapnos spectabilis',
  hearts,
  { color: '#ff518c', petalCount: 5, leafCount: 2 },
  [2, 9, '垂花数量', '朵'],
  { tubeRatio: '悬垂长度', opening: '枝条拱度', centerSize: '内瓣长度', curl: '心尖外翻' },
  { scale: 1.1, tilt: -0.05 },
);
register(
  'crest',
  '鸡冠花',
  'Celosia argentea var. cristata',
  crest,
  { color: '#f52d62', petalCount: 9, layerCount: 2, curl: 0.66 },
  [3, 18, '褶皱数量', '道'],
  { layerCount: '扇面层数', opening: '扇面张角', curl: '次级褶皱' },
  { scale: 1.02, tilt: 0.14 },
);
register(
  'columbine',
  '耧斗菜',
  'Aquilegia vulgaris',
  columbine,
  { color: '#9968f0', petalCount: 5, tubeRatio: 0.66 },
  [3, 10, '花距数量', '枚'],
  { tubeRatio: '花距长度', curl: '花距弯曲', centerSize: '花蕊宽度' },
  { scale: 1.12, tilt: 0.18 },
);
register(
  'fuchsia',
  '倒挂金钟',
  'Fuchsia × hybrida',
  fuchsia,
  { color: '#ff3470', petalCount: 4, layerCount: 2, curl: 0.81 },
  [3, 8, '萼片数量', '枚'],
  { layerCount: '裙瓣层数', opening: '花萼展开', curl: '花萼反折', centerSize: '花蕊长度' },
  { scale: 1.04, tilt: -0.06 },
);
register(
  'calla',
  '马蹄莲',
  'Zantedeschia aethiopica',
  calla,
  { color: '#fff4d6', petalCount: 1, opening: 1.15 },
  [1, 1, '佛焰苞', '片'],
  { centerSize: '肉穗粗细', curl: '苞片卷曲', opening: '苞片开口' },
  { scale: 1.22, tilt: 0.1 },
);
UNUSED_PARAMS.calla.push('petalCount');

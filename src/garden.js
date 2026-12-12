import * as THREE from 'three';
import { mulberry32 } from './generators.js';

// 天空、地平线、环境光和随风运动的粒子。所有动作共用花期的 12 秒相位。
const themes = {
  passion: ['#090e2e', '#342975', '#b6ccff', '星轨花园', 'star'],
  bird: ['#03242b', '#2a795c', '#ffd18a', '热带晨光', 'pollen'],
  hearts: ['#30172b', '#85586d', '#ffd0d4', '蔷薇色花廊', 'mist'],
  crest: ['#200a26', '#80204e', '#ff8866', '绯色绸谷', 'ember'],
  columbine: ['#141633', '#435785', '#b0bfff', '高山流星', 'star'],
  fuchsia: ['#1a0d32', '#562852', '#ffc3d9', '灯影藤廊', 'firefly'],
  calla: ['#081b22', '#326562', '#e4ffde', '雾汀白鹭', 'mist'],
  camellia: ['#071718', '#28524a', '#c6f7de', '雪中茶园', 'snow'],
  narcissus: ['#081e31', '#376566', '#f6e7a1', '晨溪芦岸', 'mist'],
  bellflower: ['#120f29', '#453466', '#ffc4ff', '暮林流萤', 'firefly'],
  cypress: ['#031c22', '#20564f', '#9bffbb', '藤蔓花架', 'firefly'],
  sunflower: ['#231526', '#9a502b', '#ffc16a', '金色丘陵', 'pollen'],
  cherry: ['#201529', '#69405a', '#ffb6cc', '春山落樱', 'petal'],
  tulip: ['#151637', '#6e5377', '#ffc8bb', '风车花田', 'pollen'],
  hydrangea: ['#081429', '#235677', '#8acbff', '雨中庭院', 'rain'],
  lotus: ['#071328', '#204656', '#b7edec', '月下荷塘', 'mist'],
  lily: ['#0b1b35', '#446286', '#d4eaff', '雪峰星夜', 'star'],
  dandelion: ['#0a2426', '#53703c', '#efffc1', '风过草甸', 'wind'],
  orchid: ['#051721', '#195154', '#c9f1c8', '雾谷幽兰', 'mist'],
  spiderlily: ['#190b1b', '#652030', '#ff694a', '赤月河畔', 'ember'],
};
const tau = Math.PI * 2;

// 以屏幕高度为单位绘制远景，避免月亮、叶片随纵横比变形。
function paint(canvas, type, aspect) {
  const [sky, horizon, light] = themes[type];
  const random = mulberry32(218 + type.length);
  const w = 900 * aspect;
  canvas.width = Math.min(2400, Math.round(w));
  canvas.height = 900;
  const c = canvas.getContext('2d');
  c.scale(canvas.width / w, 1);
  c.lineCap = 'round';
  function gradient(x, y, radius, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    c.fillStyle = g;
    c.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  }
  function oval(x, y, a, b, color, angle = 0) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, a, b, angle, 0, tau);
    c.fill();
  }
  function line(x, y, X, Y, color, width = 1) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.stroke();
  }
  function leaf(x, y, len, angle, color) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(len * 0.2, -len * 0.27, len * 0.6, -len * 0.25, len, 0);
    c.bezierCurveTo(len * 0.6, len * 0.21, len * 0.22, len * 0.29, 0, 0);
    c.fill();
    line(0, 0, len * 0.87, 0, light + '26');
    c.restore();
  }
  const skyFill = c.createLinearGradient(0, 0, 0, 900);
  for (const [t, color] of [
    [0, sky],
    [0.68, horizon],
    [1, sky],
  ])
    skyFill.addColorStop(t, color);
  c.fillStyle = skyFill;
  c.fillRect(0, 0, w, 900);
  const dark = '#040c16';
  const sunX = w * (['sunflower', 'narcissus', 'orchid'].includes(type) ? 0.2 : 0.81);
  const sunY = {
    bird: 260,
    calla: 330,
    columbine: 145,
    sunflower: 490,
    narcissus: 425,
    lotus: 182,
    spiderlily: 200,
    cherry: 225,
    tulip: 477,
  }[type];
  if (sunY) {
    const r = Math.min(w * 0.092, type === 'spiderlily' ? 85 : 52);
    gradient(sunX, sunY, r * 4, light + '65');
    oval(sunX, sunY, r, r, light + 'ca');
    for (let i = 0; i < 26; i++) {
      const y = sunY + random() * r * 1.8;
      oval(sunX + (random() - 0.5) * r * 4, y, random() * r * 2, random() * 3, sky + '29');
    }
  }
  function hills(height, amplitude, color, rugged = false) {
    c.beginPath();
    c.moveTo(0, 900);
    for (let x = 0; x < w + 5; x += 4) {
      const y =
        height +
        amplitude *
          (Math.sin(x * 0.006 + height) * 0.6 +
            Math.cos(x * 0.014) * 0.25 +
            (rugged ? Math.asin(Math.sin(x * 0.026)) * 0.38 + random() * 0.05 : 0));
      c.lineTo(x, y);
    }
    c.lineTo(w, 900);
    c.fillStyle = color;
    c.fill();
  }
  const alpine = type === 'columbine' || type === 'lily' || type === 'orchid';
  if (
    alpine ||
    [
      'bird',
      'hearts',
      'calla',
      'tulip',
      'sunflower',
      'dandelion',
      'cherry',
      'spiderlily',
      'lotus',
      'narcissus',
    ].includes(type)
  ) {
    hills(alpine ? 405 : 555, alpine ? 165 : 60, type === 'lily' ? '#a2bbd299' : sky + '65', alpine);
    hills(alpine ? 445 : 602, alpine ? 168 : 75, sky + 'bb', alpine);
    hills(664, 83, sky + 'e0');
  }
  if (['calla', 'lotus', 'narcissus', 'spiderlily'].includes(type)) {
    const water = c.createLinearGradient(0, 645, 0, 900);
    water.addColorStop(0, horizon);
    water.addColorStop(1, dark);
    c.fillStyle = water;
    c.fillRect(0, 645, w, 255);
    for (let i = 0; i < 740; i++) {
      const x = random() * w,
        y = 646 + random() * 250;
      const reflection = Math.abs(x - sunX) < random() * 95;
      oval(x, y, random() * 27, 0.3 + random() * 0.9, light + (reflection ? '66' : '14'));
    }
    if (type === 'lotus')
      for (let i = 0; i < 34; i++) {
        const x = random() * w,
          y = 681 + random() * 225,
          r = (y - 620) * (0.16 + random() * 0.35);
        oval(x, y, r, r * 0.21, '#5c9e8b');
        oval(x, y + 2, r, r * 0.21, '#092626');
        for (let j = -3; j <= 3; j++) line(x, y, x + r * Math.sin(j), y + r * 0.18 * Math.cos(j), '#92dcca38');
      }
  }
  if (type === 'tulip') {
    const x = w * 0.18,
      y = 500;
    c.fillStyle = sky;
    c.beginPath();
    c.moveTo(x - 13, y);
    c.lineTo(x + 13, y);
    c.lineTo(x + 26, y + 124);
    c.lineTo(x - 26, y + 124);
    c.fill();
    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate(x, y);
      c.rotate(0.52 + (i * tau) / 4);
      line(0, 0, 90, 0, sky, 4);
      c.fillRect(25, 0, 65, 13);
      c.restore();
    }
    for (let i = -14; i <= 14; i++)
      for (let j = 0; j < 150; j++) {
        const t = random();
        oval(
          w * 0.5 + (i + random() * 0.69) * (15 + t * 94),
          625 + t * 280,
          1 + t * 4,
          1 + t * 6,
          ['#bc579596', '#ffb67076', '#886bdd9a'][Math.abs(i) % 3],
        );
      }
  }
  function grasses(height, count, grain) {
    for (let i = 0; i < count; i++) {
      const x = random() * w,
        y = 880 + random() * 110;
      const h = (0.28 + 0.72 * random()) * height * (0.45 + Math.abs(x / w - 0.5) * 1.3);
      const dx = h * (type === 'dandelion' ? 0.18 + random() * 0.32 : random() * 0.48 - 0.24);
      c.strokeStyle = i % 3 ? dark + 'cd' : light + '55';
      c.lineWidth = 1 + random() * 2;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x, y - h * 0.68, x + dx, y - h);
      c.stroke();
      if (grain && i % 3 === 0) oval(x + dx, y - h, 2 + random() * 3, h * 0.09, light + '86', dx / h);
    }
  }
  if (type === 'passion') {
    for (let i = 0; i < 14; i++) {
      const r = 265 + i * 23;
      for (let j = 0; j < 340; j++) {
        const a = random() * tau;
        const x = r * Math.cos(a),
          y = r * 0.52 * Math.sin(a);
        oval(w / 2 + x * 0.88 + y * 0.48, 425 - x * 0.48 + y * 0.88, random() * 1.8, 1, light + '66');
      }
    }
  }
  if (type === 'bird') {
    for (const side of [-1, 1])
      for (let j = 0; j < 15; j++) {
        const x = side === 1 ? 0 : w;
        const angle = (side === 1 ? 0 : Math.PI) - side * (0.26 + random() * 1.08);
        leaf(
          x,
          600 + random() * 390,
          (0.22 + random() * 0.31) * Math.min(w, 1050),
          angle,
          j % 2 ? '#072d29' : '#125346',
        );
      }
  }
  if (type === 'hearts') {
    for (let j = 0; j < 5; j++) {
      const r = w * (0.32 + 0.055 * j);
      c.strokeStyle = sky + '90';
      c.lineWidth = 8;
      c.beginPath();
      c.ellipse(w / 2, 530, r, 300 + j * 48, 0, Math.PI, tau);
      c.stroke();
      for (const side of [-1, 1]) line(w / 2 + r * side, 530, w / 2 + r * side, 900, sky + '99', 8);
    }
    for (let i = 0; i < 130; i++) {
      const x = random() * w,
        y = 110 + random() * 700;
      if (Math.abs(x - w / 2) > w * 0.28) gradient(x, y, random() * 26 + 4, light + '59');
    }
  }
  if (type === 'crest') {
    for (let i = 0; i < 72; i++) {
      c.beginPath();
      c.moveTo(0, 310 + i * 6);
      c.bezierCurveTo(w * 0.35, 1000 - i * 5, w * 0.58, 85 + i * 13, w, 550 - i * 5);
      c.strokeStyle = light + '38';
      c.lineWidth = 1;
      c.stroke();
    }
  }
  if (type === 'fuchsia') {
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const x = w * (0.5 + side * (0.29 + 0.049 * i)),
          y = 130 + random() * 330;
        line(x, 0, x, y, sky, 2);
        gradient(x, y, 78, '#ff866e9e');
        oval(x, y, 12, 20, light + '9c');
      }
  }
  if (type === 'calla') grasses(420, 135, false);
  if (type === 'columbine') grasses(230, 190, true);
  if (type === 'sunflower') grasses(310, 420, true);
  if (type === 'narcissus') grasses(470, 180, true);
  if (type === 'dandelion') grasses(360, 660, false);
  if (type === 'spiderlily') grasses(245, 320, false);
  if (type === 'bellflower') {
    for (let i = 0; i < 52; i++) {
      const x = random() * w,
        width = 5 + random() * 48;
      line(x, 920, x + random() * 160 - 80, -30, sky + '68', width);
      for (let j = 0; j < 10; j++)
        oval(x + random() * 140 - 70, random() * 225, random() * 125, random() * 90, sky + '6f');
    }
    hills(735, 62, sky + 'd8');
    grasses(210, 310, false);
  }
  if (type === 'hydrangea' || type === 'cypress') {
    const fence = type === 'hydrangea';
    for (let x = -900; x < w + 900; x += fence ? 64 : 118) {
      if (fence) line(x, 568, x, 910, dark + 'a8', 41);
      else for (const side of [-1, 1]) line(x, 0, x + side * 760, 900, sky + 'aa', 9);
    }
    if (fence) {
      line(0, 640, w, 640, sky, 24);
      line(0, 645, w, 645, light + '3d', 2);
    }
  }
  if (['fuchsia', 'orchid', 'cypress', 'hydrangea', 'camellia'].includes(type)) {
    for (const side of [-1, 1])
      for (let i = 0; i < 10; i++) {
        let x = (side === 1 ? 0 : w) + side * w * 0.26 * random();
        let y = type === 'hydrangea' ? 920 : -20;
        const dy = type === 'hydrangea' ? -22 : 22;
        const n = type === 'cypress' ? 42 : 4 + random() * (type === 'orchid' ? 25 : 12);
        for (let j = 0; j < n; j++) {
          const X = x + Math.sin(i + j * 0.33) * 11;
          line(x, y, X, y + dy, sky + 'db', 2);
          x = X;
          y += dy;
          if (type === 'orchid' && random() < 0.53) continue;
          const len = type === 'hydrangea' ? 60 : 24;
          leaf(
            x,
            y,
            len + random() * len,
            (j % 2 ? Math.PI : 0) + Math.sin(j) * 0.86,
            random() > 0.4 ? sky + 'df' : '#286357bd',
          );
        }
      }
  }
  if (['cherry', 'camellia', 'spiderlily'].includes(type)) {
    function branch(x, y, angle, len, depth) {
      const X = x + Math.cos(angle) * len,
        Y = y + Math.sin(angle) * len;
      line(x, y, X, Y, dark, depth * depth * 0.7);
      if (depth > 1) {
        branch(X, Y, angle + random() * 0.5 - 0.25, len * 0.83, depth - 1);
        branch(X, Y, angle + (random() > 0.5 ? 0.8 : -0.8), len * 0.63, depth - 1);
      }
      if (depth <= 3 && type === 'cherry')
        for (let i = 0; i < 8; i++) {
          const a = X + random() * 46 - 23,
            b = Y + random() * 36 - 18;
          for (let k = 0; k < 5; k++)
            oval(
              a + Math.cos((k * tau) / 5) * 5,
              b + Math.sin((k * tau) / 5) * 5,
              4,
              3,
              light + '68',
              (k * tau) / 5,
            );
        }
      if (depth <= 3 && type === 'camellia') leaf(X, Y, 40 + random() * 50, angle + 1, '#123c31');
    }
    branch(-12, 320, -0.6, Math.min(170, w * 0.135), 6);
    branch(w + 12, 58, 2.6, Math.min(118, w * 0.1), 5);
  }
  // 压低花冠后方的对比度，给光点留出暗部。
  c.save();
  c.translate(w * 0.5, 420);
  c.scale(Math.min(1, w / 960), 1);
  gradient(0, 0, 600, '#030813ff');
  gradient(0, 0, 430, '#020815e6');
  c.restore();
  const shade = c.createLinearGradient(0, 0, 0, 900);
  for (const [t, color] of [
    [0, '#02050c88'],
    [0.28, '#02050c00'],
    [0.66, '#02050c00'],
    [1, '#02050cb3'],
  ])
    shade.addColorStop(t, color);
  c.fillStyle = shade;
  c.fillRect(0, 0, w, 900);
}

// 屏幕空间的天气层只占一次绘制，取模运动跨循环首尾连续。
const weather = {
  snow: [280, 0, -1, 7],
  mist: [85, 0, 0, 18],
  firefly: [100, 0, 0, 11],
  pollen: [175, 0, 1, 6],
  petal: [92, 1, -1, 13],
  rain: [650, 0, -4, 29],
  star: [400, 0, 0, 4],
  wind: [105, 1, 0, 10],
  ember: [160, 0, 1, 7],
};

export function createGarden(scene, shared) {
  const canvas = document.createElement('canvas');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  scene.background = texture;
  const random = mulberry32(742);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: 650 * 3 }, random), 3));
  const uniforms = {
    phase: shared.phase,
    scale: shared.pointScale,
    flow: { value: new THREE.Vector2() },
    tint: { value: new THREE.Color() },
    size: { value: 1 },
    shape: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float phase, scale, size, shape;
      uniform vec2 flow;
      varying float brightness, angle;
      void main(){
        float seed = position.z * 6.2831853;
        float t = phase / 6.2831853;
        vec2 p = position.xy + flow * t;
        if(shape == 1.) p.x += .13 * fract(p.y);
        else if(shape != 3.) p += vec2(.034*sin(phase+seed),.028*cos(phase*2.+seed));
        p = fract(p) * 2.1 - 1.05;
        angle = phase*2.+seed;
        brightness = (.44+.30*cos(phase*3.+seed)) * smoothstep(.22,.74,length(p));
        if(shape == 3.) brightness *= smoothstep(.0,.5,p.y);
        gl_Position = vec4(p, .99, 1.);
        gl_PointSize = clamp(size * scale / 1000. * (.48+position.z), 1., 65.);
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float shape;
      varying float brightness, angle;
      void main(){
        vec2 p = gl_PointCoord - .5;
        if(shape == 1.) p.x = 12.*(p.x + p.y*.13);
        if(shape == 2. || shape == 4.) {
          float a = shape == 2. ? angle : 1.28;
          p = mat2(cos(a),sin(a),-sin(a),cos(a))*p;
          p.x *= shape == 2. ? 1.9 : 4.;
        }
        float a = shape == 2. ? 1.-smoothstep(.3,.48,length(p)) : exp(-16.*dot(p,p));
        gl_FragColor = vec4(tint, brightness*a);
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = -1;
  scene.add(points);
  let lastKey;
  return function update(type, aspect) {
    const key = type + aspect;
    const [, , tint, name, kind] = themes[type];
    if (lastKey !== key) {
      if (canvas.width !== Math.min(2400, Math.round(900 * aspect))) texture.dispose();
      paint(canvas, type, aspect);
      texture.needsUpdate = true;
      const [count, x, y, size] = weather[kind];
      geometry.setDrawRange(0, count);
      uniforms.tint.value.set(tint);
      uniforms.flow.value.set(x, y);
      uniforms.size.value = size;
      uniforms.shape.value = { rain: 1, petal: 2, star: 3, wind: 4 }[kind] || 0;
      lastKey = key;
    }
    return { name, count: geometry.drawRange.count };
  };
}

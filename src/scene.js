import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import './style.css';
import { createFlowerGeometry, createDaffodilGeometry, createBellflowerGeometry, createCypressVineGeometry, FLOWER_PRESETS, createAtmosphereGeometry, createRibbonGeometry, createCodeSprite, mulberry32 } from './generators.js';
import { createParticleMaterial, createRibbonMaterial } from './materials.js';

// —— 总体预算：单场景、单时钟，移动端自动降低粒子数量，无模型与贴图下载 ——
const DURATION = 12;
const TAU = Math.PI * 2;
const params = new URLSearchParams(location.search);
const captureMode = params.get('capture') === '1';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mount = document.getElementById('scene');
const playButton = document.getElementById('play');
const qualityButton = document.getElementById('quality');
const viewButton = document.getElementById('view-mode');
const recordButton = document.getElementById('record');
const downloadButton = document.querySelector('.download-button');
const speciesSelect = document.getElementById('flower-species');
const seedShuffleButton = document.getElementById('flower-shuffle');
const parametersToggle = document.getElementById('parameters-toggle');
const parametersClose = document.getElementById('parameters-close');
const parameterPanel = document.getElementById('parameter-panel');
const parameterForm = document.getElementById('flower-form');
const parameterInputs = [...parameterForm.querySelectorAll('[data-flower-param]')];
const status = document.getElementById('status');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
} catch (error) {
  status.textContent = '当前浏览器无法启动 WebGL，请使用下载成片观看。';
  document.getElementById('loading').hidden = true;
  throw error;
}

renderer.setPixelRatio(captureMode ? 1 : Math.min(devicePixelRatio, innerWidth < 700 ? 1.35 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.setAttribute('role', 'img');
renderer.domElement.setAttribute('aria-label', '由光点组成的山茶花、金色飘带与绿色粒子花境');
mount.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(44, innerWidth / innerHeight, 0.1, 100);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enabled = false;
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.enablePan = false;
controls.rotateSpeed = 0.58;
controls.zoomSpeed = 0.75;
controls.minDistance = 3.2;
controls.maxDistance = 24;
controls.target.set(0, -0.1, 0);
const shared = { phase: { value: 0 }, pointScale: { value: 1000 } };

// —— 背景：一张程序生成的径向渐变，兼作 WebGL 加载前的静态海报 ——
function makeBackground() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(225, 215, 8, 256, 256, 355);
  gradient.addColorStop(0, '#17362c');
  gradient.addColorStop(0.38, '#0d1d18');
  gradient.addColorStop(0.76, '#07100e');
  gradient.addColorStop(1, '#040907');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 512, 512);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
scene.background = makeBackground();

// —— 粒子花群：统一参数协议，各花种保留独立生成器、预设和取景 ——
const flowerDefinitions = {
  camellia: { label: '山茶', download: '数字花境.mp4', generator: createFlowerGeometry, tilt: 0, yaw: 0, scale: 1 },
  narcissus: { label: '水仙', download: '水仙花境.mp4', generator: createDaffodilGeometry, tilt: 0, yaw: 0, scale: 1 },
  bellflower: { label: '风铃草', download: null, generator: createBellflowerGeometry, tilt: -0.32, budTilt: 0.12, yaw: 0.08, scale: 1.12 },
  cypress: { label: '茑萝', download: null, generator: createCypressVineGeometry, tilt: 0.30, yaw: 0.12, scale: 1.10 },
};
const requestedFlower = params.get('flower');
let flowerType = Object.hasOwn(flowerDefinitions, requestedFlower) ? requestedFlower : 'camellia';
const flowerParams = Object.fromEntries(Object.entries(FLOWER_PRESETS).map(([type, preset]) => [type, { ...preset }]));
function createGeometry(type, seed, hero = false) {
  return flowerDefinitions[type].generator({ ...flowerParams[type], seed, hero });
}
const rand = mulberry32(20261208);
const flowers = [];
const heroGeometries = Object.fromEntries(Object.keys(flowerDefinitions).map((type) => [
  type, createGeometry(type, flowerParams[type].seed, true),
]));
const heroMaterial = createParticleMaterial(shared, { opacity: 1.12, drift: 0.012 });
const hero = new THREE.Points(heroGeometries[flowerType], heroMaterial);
hero.renderOrder = 4;
scene.add(hero);
flowers.push({ points: hero, geometries: heroGeometries, material: heroMaterial, base: new THREE.Vector3(), scale: 1, rotation: -0.15, opacity: 1.12, hero: true });

for (let i = 0; i < 8; i++) {
  const angle = (i / 8) * TAU + 0.28;
  const geometries = Object.fromEntries(Object.keys(flowerDefinitions).map((type) => [
    type, createGeometry(type, flowerParams[type].seed + 129 + i * 17),
  ]));
  const opacity = 0.48 + rand() * 0.28;
  const material = createParticleMaterial(shared, { opacity, drift: 0.026 });
  const points = new THREE.Points(geometries[flowerType], material);
  const base = new THREE.Vector3(
    Math.cos(angle) * (2.0 + rand() * 1.2),
    Math.sin(angle) * (2.5 + rand() * 1.25),
    -1.8 - rand() * 6.5,
  );
  const scale = 0.46 + rand() * 0.48;
  const rotation = (rand() - 0.5) * 1.3;
  points.position.copy(base);
  points.scale.setScalar(scale);
  points.rotation.set((rand() - 0.5) * 0.45, (rand() - 0.5) * 0.6, rotation);
  points.renderOrder = 3;
  scene.add(points);
  flowers.push({ points, geometries, material, base, scale, rotation, opacity, phase: rand() * TAU, hero: false });
}

const atmosphereMaterial = createParticleMaterial(shared, { opacity: 0.74, drift: 0.065 });
const atmosphere = new THREE.Points(createAtmosphereGeometry(), atmosphereMaterial);
atmosphere.renderOrder = 1;
scene.add(atmosphere);

const ribbonMaterial = createRibbonMaterial(shared);
const ribbons = new THREE.LineSegments(createRibbonGeometry(), ribbonMaterial);
ribbons.rotation.z = 0.22;
ribbons.position.y = 0.25;
ribbons.frustumCulled = false;
ribbons.renderOrder = 2;
scene.add(ribbons);

const codeSprite = createCodeSprite();
codeSprite.position.set(-3.4, 0.2, -7.5);
codeSprite.renderOrder = 0;
scene.add(codeSprite);

// —— 响应式取景与画质：减少粒子数量和像素比，不降低花朵结构完整性 ——
const bufferSize = new THREE.Vector2();
let quality = captureMode ? 'high' : (innerWidth < 700 ? 'balanced' : 'high');
let degraded = false;
const qualitySettings = {
  eco: { label: '流畅', ratio: 0.43, dpr: 1 },
  balanced: { label: '均衡', ratio: 0.70, dpr: 1.25 },
  high: { label: '精细', ratio: 1, dpr: 1.5 },
};

function updatePointScale() {
  renderer.getDrawingBufferSize(bufferSize);
  shared.pointScale.value = bufferSize.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)));
}

function applyQuality(next, automatic = false) {
  quality = next;
  const settings = qualitySettings[next];
  for (const flower of flowers) {
    const geometry = flower.points.geometry;
    const count = Math.floor(geometry.userData.fullCount * settings.ratio);
    geometry.setDrawRange(0, count);
  }
  atmosphere.geometry.setDrawRange(0, Math.floor(atmosphere.geometry.userData.fullCount * settings.ratio));
  if (!captureMode) renderer.setPixelRatio(Math.min(devicePixelRatio, settings.dpr));
  renderer.setSize(innerWidth, innerHeight);
  updatePointScale();
  qualityButton.textContent = automatic ? '流畅 · 自动' : settings.label;
  qualityButton.setAttribute('aria-label', `当前${qualityButton.textContent}画质，点击切换`);
}

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 0.72 ? 46 : 42;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  updatePointScale();
  if (paused) draw();
}

// —— 纯时间函数：镜头、花朵、飘带共用相位，12 秒首尾无缝 ——
const pointer = new THREE.Vector2();
const pointerTarget = new THREE.Vector2();
const lookTarget = new THREE.Vector3();
let simT = 0;
let paused = reducedMotion;
let recording = false;
let recordReturnToFreeView = false;
let freeView = false;

function flowerLife(time) {
  // 0–6 秒生长，6–9 秒盛放；9–10.8 秒淡出，隐藏时重置，再淡入小花苞。
  const resetting = time >= 10.8;
  const bloom = resetting ? 0 : THREE.MathUtils.smootherstep(time, 0.8, 5.8);
  const growth = resetting ? 0 : THREE.MathUtils.smoothstep(time, 0.1, 2.0);
  let visibility = 1;
  if (time >= 9 && time < 10.8) visibility = 1 - THREE.MathUtils.smootherstep(time, 9, 10.8);
  else if (time >= 10.8 && time < 11.2) visibility = 0;
  else if (time >= 11.2) visibility = THREE.MathUtils.smootherstep(time, 11.2, DURATION);
  return { bloom, growth, visibility };
}

function sample(t) {
  const wrapped = ((t % DURATION) + DURATION) % DURATION;
  const phase = (wrapped / DURATION) * TAU;
  const travel = 0.5 - 0.5 * Math.cos(phase);
  const eased = travel * travel * (3 - 2 * travel);
  shared.phase.value = phase;

  const portrait = camera.aspect < 0.72;
  const wideZ = portrait ? 14.2 : 11.5;
  const closeZ = portrait ? 9.0 : 6.2;
  if (!freeView) {
    pointer.lerp(pointerTarget, 0.06);
    camera.position.set(
      Math.sin(phase) * 0.32 + pointer.x * 0.22,
      0.22 + Math.sin(phase * 2) * 0.16 + pointer.y * 0.16,
      wideZ - (wideZ - closeZ) * eased,
    );
    lookTarget.set(pointer.x * 0.08, -0.08 - eased * 0.08, 0);
    camera.lookAt(lookTarget);
  }

  const life = flowerLife(wrapped);
  const bloom = life.bloom;
  const budGrowth = life.growth;
  heroMaterial.uniforms.uBloom.value = bloom;
  // 花苞阶段先露出卵形侧面，展瓣过程中再逐渐转向镜头。
  const flowerView = flowerDefinitions[flowerType];
  hero.rotation.set(
    0.10 + flowerView.tilt + Math.sin(phase) * 0.08 + (1 - bloom) * (flowerView.budTilt ?? 0.65),
    -0.16 + Math.cos(phase) * 0.12 - flowerView.yaw - (1 - bloom) * 0.35,
    -0.15 + Math.sin(phase) * 0.08,
  );
  hero.scale.setScalar(flowerView.scale * (0.55 + budGrowth * 0.45) * (0.97 + Math.sin(phase * 2) * 0.025));

  for (let i = 1; i < flowers.length; i++) {
    const f = flowers[i];
    f.points.position.copy(f.base);
    f.points.position.y += Math.sin(phase + f.phase) * 0.15;
    f.points.position.x += Math.cos(phase * 2 + f.phase) * 0.07;
    f.points.rotation.z = f.rotation + Math.sin(phase + f.phase) * 0.07;
    f.points.scale.setScalar(f.scale * (0.96 + Math.sin(phase * 2 + f.phase) * 0.04));
    f.material.uniforms.uOpacity.value = f.opacity * (1 - eased * 0.74) * life.visibility;
    f.material.uniforms.uBloom.value = 0.30 + bloom * 0.70;
  }
  heroMaterial.uniforms.uOpacity.value = 1.12 * life.visibility;
  ribbonMaterial.uniforms.uOpacity.value = 0.46 * (1 - eased * 0.58);
  atmosphereMaterial.uniforms.uOpacity.value = 0.74 - eased * 0.16;
  codeSprite.material.opacity = 0.18 * (1 - eased * 0.65);
}

// —— 花种切换：共用镜头与生命周期，保留当前开花进度 ——
function updateFlowerUI() {
  const definition = flowerDefinitions[flowerType];
  speciesSelect.value = flowerType;
  document.getElementById('parameter-flower').textContent = definition.label;
  downloadButton.hidden = !definition.download;
  if (definition.download) {
    downloadButton.href = `./${definition.download}`;
    downloadButton.setAttribute('download', definition.download);
    downloadButton.setAttribute('aria-label', `下载已渲染的${definition.label}花 MP4 成片`);
  }
  renderer.domElement.setAttribute('aria-label', `由光点组成的${definition.label}花、金色飘带与绿色粒子花境`);
  syncParameterForm();
}

function setFlower(next, announce = true) {
  if (!flowerDefinitions[next] || recording) return;
  if (parameterRebuildTimer) flushParameterRebuild();
  flowerType = next;
  for (const flower of flowers) flower.points.geometry = flower.geometries[flowerType];
  applyQuality(quality);
  sample(simT);
  updateFlowerUI();
  draw();
  if (announce) status.textContent = `已切换为${flowerDefinitions[flowerType].label}花，开花进度保持不变`;
}

// —— 通用花形参数：每种花保存独立数值，同一面板重建当前花种 ——
let parameterRebuildTimer = 0;
let parameterRebuildType = null;

function setParameterPanel(open) {
  const visible = open && !recording;
  parameterPanel.hidden = !visible;
  parametersToggle.setAttribute('aria-expanded', String(visible));
  parametersToggle.setAttribute('aria-label', visible ? '关闭花形参数面板' : '打开花形参数面板');
}

function updateParameterOutputs() {
  for (const input of parameterInputs) {
    const output = document.getElementById(`${input.id}-value`);
    if (!output) continue;
    if (input.type === 'color') output.value = input.value.toUpperCase();
    else if (input.dataset.flowerParam === 'density') output.value = `${Math.round(Number(input.value) * 100)}%`;
    else output.value = `${Number(input.value).toFixed(input.step === '1' ? 0 : 2)}${input.dataset.unit || ''}`;
  }
}

function syncParameterForm() {
  const current = flowerParams[flowerType];
  for (const input of parameterInputs) input.value = current[input.dataset.flowerParam];
  updateParameterOutputs();
}

function rebuildFlower(type, announce = true) {
  if (recording || !flowerDefinitions[type]) return;
  const current = flowerParams[type];
  const previousHero = heroGeometries[type];
  heroGeometries[type] = createGeometry(type, current.seed, true);
  if (flowerType === type) hero.geometry = heroGeometries[type];
  previousHero.dispose();
  for (let i = 1; i < flowers.length; i++) {
    const flower = flowers[i];
    const previous = flower.geometries[type];
    flower.geometries[type] = createGeometry(type, current.seed + 129 + (i - 1) * 17);
    if (flowerType === type) flower.points.geometry = flower.geometries[type];
    previous.dispose();
  }
  applyQuality(quality);
  sample(simT);
  draw();
  if (announce) status.textContent = `已生成 ${current.petalCount} 瓣${flowerDefinitions[type].label} · 种子 ${current.seed}`;
}

function flushParameterRebuild() {
  if (!parameterRebuildTimer) return;
  clearTimeout(parameterRebuildTimer);
  parameterRebuildTimer = 0;
  const type = parameterRebuildType;
  parameterRebuildType = null;
  if (type) rebuildFlower(type, false);
}

function queueFlowerRebuild() {
  clearTimeout(parameterRebuildTimer);
  parameterRebuildType = flowerType;
  status.textContent = `参数已修改，正在重建${flowerDefinitions[flowerType].label}…`;
  parameterRebuildTimer = setTimeout(() => flushParameterRebuild(), 90);
}

parameterForm.addEventListener('submit', (event) => event.preventDefault());
parameterForm.addEventListener('input', (event) => {
  const input = event.target.closest('[data-flower-param]');
  if (!input || recording) return;
  const key = input.dataset.flowerParam;
  if (input.type !== 'color' && input.value === '') return;
  const value = input.type === 'color' ? input.value : Number(input.value);
  flowerParams[flowerType][key] = key === 'seed' ? Math.max(1, Math.round(value)) : value;
  updateParameterOutputs();
  queueFlowerRebuild();
});

parametersToggle.addEventListener('click', () => {
  if (recording) return;
  const open = parameterPanel.hidden;
  setParameterPanel(open);
  if (open) status.textContent = `${flowerDefinitions[flowerType].label}参数面板已打开，四种花共用同一套控制`;
});
parametersClose.addEventListener('click', () => {
  setParameterPanel(false);
  parametersToggle.focus();
});
document.getElementById('flower-reset').addEventListener('click', () => {
  flowerParams[flowerType] = { ...FLOWER_PRESETS[flowerType] };
  syncParameterForm();
  queueFlowerRebuild();
});
seedShuffleButton.addEventListener('click', () => {
  if (recording) return;
  const randomValue = new Uint32Array(1);
  crypto.getRandomValues(randomValue);
  const currentSeed = flowerParams[flowerType].seed;
  let seed = randomValue[0] % 99999 + 1;
  if (seed === currentSeed) seed = seed % 99999 + 1;
  flowerParams[flowerType].seed = seed;
  syncParameterForm();
  queueFlowerRebuild();
  status.textContent = `已换用种子 ${seed}，花形参数保持不变`;
});
document.getElementById('flower-random').addEventListener('click', () => {
  const current = flowerParams[flowerType];
  const seed = current.seed % 99999 + 1;
  const random = mulberry32(seed * 7919);
  const color = new THREE.Color().setHSL(random(), 0.42 + random() * 0.38, 0.56 + random() * 0.20);
  flowerParams[flowerType] = {
    ...current,
    color: `#${color.getHexString()}`,
    petalCount: 3 + Math.floor(random() * 10),
    corollaLength: 0.70 + random() * 1.55,
    corollaWidth: 0.50 + random() * 1.10,
    opening: 0.20 + random() * 1.10,
    curl: random() * 0.90,
    layerCount: 1 + Math.floor(random() * 4),
    tubeRatio: random() * 0.80,
    centerSize: 0.50 + random() * 1.10,
    stemHeight: 1.8 + random() * 2.0,
    leafCount: 2 + Math.floor(random() * 6),
    leafWidth: 0.40 + random() * 1.20,
    seed,
  };
  syncParameterForm();
  queueFlowerRebuild();
});
addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !parameterPanel.hidden) {
    setParameterPanel(false);
    parametersToggle.focus();
  }
});

// —— 性能读数：用于验证，也在慢速设备上自动降一次画质 ——
let frameCount = 0;
let fps = 60;
let metricStart = performance.now();
function updateMetrics() {
  frameCount++;
  const now = performance.now();
  const elapsed = now - metricStart;
  if (elapsed > 800) {
    fps = Math.round((frameCount * 1000) / elapsed);
    frameCount = 0;
    metricStart = now;
    window.__METRICS__ = {
      fps,
      drawCalls: renderer.info.render.calls,
      particles: flowers.reduce((sum, f) => sum + f.points.geometry.drawRange.count, 0) + atmosphere.geometry.drawRange.count,
      pixelRatio: renderer.getPixelRatio(),
    };
    if (!captureMode && !degraded && !recording && quality === 'balanced' && simT > 4 && fps < 26) {
      degraded = true;
      applyQuality('eco', true);
      status.textContent = '已自动切换为流畅画质';
    }
  }
}

function draw() {
  if (freeView) controls.update();
  renderer.render(scene, camera);
  document.getElementById('hud').textContent = `${fps} FPS · ${Math.round((window.__METRICS__?.particles || 0) / 1000)}K 粒子`;
}

function updatePlayButton() {
  playButton.querySelector('.icon-play').hidden = !paused;
  playButton.querySelector('.icon-pause').hidden = paused;
  playButton.querySelector('span').textContent = paused ? '播放' : '暂停';
  playButton.setAttribute('aria-label', paused ? '播放动画' : '暂停动画');
}

function drawLoadingRemoval() {
  document.getElementById('loading').hidden = true;
  document.body.classList.add('is-ready');
}

const clock = new THREE.Clock();
let accumulator = 0;
const STEP = 1 / 60;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (!paused) {
    accumulator += dt;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      simT = (simT + STEP) % DURATION;
    }
    sample(simT);
    draw();
    updateMetrics();
  } else if (freeView) {
    // 暂停开花时间也能旋转；阻尼由 OrbitControls 自己收尾。
    draw();
  }
});

// —— 播放、画质、自由视角、触摸视差与键盘操作 ——
function setFreeView(next) {
  freeView = next;
  controls.enabled = next;
  pointerTarget.set(0, 0);
  if (next) {
    controls.target.set(0, -0.1, 0);
    controls.update();
  } else {
    sample(simT);
  }
  viewButton.querySelector('span').textContent = next ? '自动' : '旋转';
  viewButton.setAttribute('aria-pressed', String(next));
  viewButton.setAttribute('aria-label', next ? '切换回预设自动运镜' : '切换到自由旋转视角');
  document.getElementById('gesture-hint').textContent = next
    ? '单指旋转 · 双指缩放 · 双击复位'
    : '点「旋转」自由观看 · 空格键暂停';
  status.textContent = next ? '自由视角已开启，开花动画可照常播放' : '已恢复预设自动运镜';
  draw();
}

function resetFreeCamera() {
  if (!freeView) return;
  camera.position.set(0, 0.35, camera.aspect < 0.72 ? 11.2 : 10);
  controls.target.set(0, -0.1, 0);
  controls.update();
  draw();
  status.textContent = '自由视角已复位';
}

function togglePlay() {
  if (recording) return;
  if (paused) window.__play();
  else window.__seek(simT);
  updatePlayButton();
}
playButton.addEventListener('click', togglePlay);
viewButton.addEventListener('click', () => {
  if (!recording) setFreeView(!freeView);
});
renderer.domElement.addEventListener('dblclick', resetFreeCamera);
qualityButton.addEventListener('click', () => {
  if (recording) return;
  const order = ['eco', 'balanced', 'high'];
  applyQuality(order[(order.indexOf(quality) + 1) % order.length]);
  status.textContent = `已切换为${qualitySettings[quality].label}画质`;
  if (paused) draw();
});
speciesSelect.addEventListener('change', () => setFlower(speciesSelect.value));

renderer.domElement.addEventListener('pointermove', (event) => {
  if (freeView) return;
  pointerTarget.set((event.clientX / innerWidth - 0.5) * 2, -(event.clientY / innerHeight - 0.5) * 2);
});
renderer.domElement.addEventListener('pointerleave', () => pointerTarget.set(0, 0));
addEventListener('keydown', (event) => {
  if (event.code === 'Space' && (event.target === document.body || event.target === renderer.domElement)) {
    event.preventDefault();
    togglePlay();
  }
});
addEventListener('resize', resize);

// —— 浏览器内录制：优先 MP4，其他浏览器自动使用 WebM；只录画布，不录 UI ——
function selectMimeType() {
  const candidates = ['video/mp4;codecs="avc1.42E01E"', 'video/webm;codecs="vp9"', 'video/webm;codecs="vp8"', 'video/webm'];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
}

async function startRecording() {
  if (recording) return;
  if (!renderer.domElement.captureStream || !window.MediaRecorder) {
    status.textContent = '当前浏览器不支持画布录制，请直接下载 MP4 成片。';
    return;
  }
  flushParameterRebuild();
  recording = true;
  setParameterPanel(false);
  recordReturnToFreeView = freeView;
  if (freeView) setFreeView(false);
  recordButton.disabled = true;
  playButton.disabled = true;
  qualityButton.disabled = true;
  viewButton.disabled = true;
  parametersToggle.disabled = true;
  speciesSelect.disabled = true;
  seedShuffleButton.disabled = true;
  window.__seek(0);
  window.__play();
  const stream = renderer.domElement.captureStream(30);
  const mimeType = selectMimeType();
  const chunks = [];
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 });
  recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
  recorder.onstop = () => {
    const type = mimeType || 'video/webm';
    const blob = new Blob(chunks, { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${flowerDefinitions[flowerType].label}花境-实时录制.${type.includes('mp4') ? 'mp4' : 'webm'}`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    stream.getTracks().forEach((track) => track.stop());
    recording = false;
    recordButton.disabled = false;
    playButton.disabled = false;
    qualityButton.disabled = false;
    viewButton.disabled = false;
    parametersToggle.disabled = false;
    speciesSelect.disabled = false;
    seedShuffleButton.disabled = false;
    recordButton.querySelector('span').textContent = '录制 12 秒';
    if (recordReturnToFreeView) setFreeView(true);
    status.textContent = '录制完成，视频已开始下载';
  };
  recorder.start(250);
  const started = performance.now();
  const timer = setInterval(() => {
    const elapsed = (performance.now() - started) / 1000;
    recordButton.querySelector('span').textContent = `录制中 ${Math.min(DURATION, Math.floor(elapsed))}/${DURATION}s`;
    if (elapsed >= DURATION) {
      clearInterval(timer);
      recorder.stop();
    }
  }, 200);
  status.textContent = '正在按预设运镜录制 12 秒，请保持页面在前台';
}
recordButton.addEventListener('click', startRecording);

// —— 可复现的截图／离线渲染接口 ——
window.__seek = (value) => {
  const next = Number(value);
  paused = true;
  accumulator = 0;
  simT = Number.isFinite(next) && next > 0 ? next : 0;
  pointer.set(0, 0);
  pointerTarget.set(0, 0);
  sample(simT);
  draw();
  updatePlayButton();
};
window.__play = () => {
  paused = false;
  accumulator = 0;
  clock.getDelta();
  updatePlayButton();
};
window.__setQuality = applyQuality;
window.__setView = setFreeView;
window.__setFlower = setFlower;
window.__setFlowerParams = (next = {}) => {
  for (const key of Object.keys(FLOWER_PRESETS[flowerType])) {
    if (Object.hasOwn(next, key)) flowerParams[flowerType][key] = next[key];
  }
  syncParameterForm();
  rebuildFlower(flowerType, false);
  return { ...flowerParams[flowerType] };
};
window.__record = startRecording;
window.__getState = () => ({
  paused, quality, recording, freeView, flowerType, simT,
  bloom: heroMaterial.uniforms.uBloom.value,
  currentFlowerParams: { ...flowerParams[flowerType] },
  flowerParams: Object.fromEntries(Object.entries(flowerParams).map(([type, values]) => [type, { ...values }])),
  camera: camera.position.toArray(), metrics: window.__METRICS__,
});

applyQuality(quality);
resize();
sample(reducedMotion ? 2 : 0);
// 普通浏览默认从适中的距离自由拖动；离线成片仍从预设运镜开始。
if (!captureMode) camera.position.set(0, 0.35, camera.aspect < 0.72 ? 11.2 : 10);
setFreeView(!captureMode);
updateFlowerUI();
syncParameterForm();
updatePlayButton();
drawLoadingRemoval();
if (captureMode) document.body.classList.add('capture-mode');
if (params.has('t')) window.__seek(params.get('t'));
window.__SCENE_READY__ = true;

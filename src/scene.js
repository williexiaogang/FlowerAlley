import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import './style.css';
import { specialFlowers } from './generators-special.js';
import { createPalette } from './palette.js';
import { shots, anotherShot, frameFlower } from './camera.js';
import { createGarden } from './garden.js';
import { createFlowerGeometry, createDaffodilGeometry, createBellflowerGeometry, createCypressVineGeometry, FLOWER_PRESETS, createVeinGeometry, createPhyllotaxisGeometry, mulberry32 } from './generators.js';
import {
  createSunflowerGeometry, createCherryGeometry, createTulipGeometry, createHydrangeaGeometry,
  createLotusGeometry, createLilyGeometry, createDandelionGeometry, createOrchidGeometry,
  createSpiderLilyGeometry, PETAL_RANGES, UNUSED_PARAMS,
} from './generators-extra.js';
import { createParticleMaterial } from './materials.js';

// —— 总体预算：单场景、单时钟，移动端自动降低粒子数量，无模型与贴图下载 ——
const DURATION = 12;
const TAU = Math.PI * 2;
// 叶脉的基准亮度：开花推进时退到主体之后，背景不与主花抢视线。
const VEIN_OPACITY = 1.6;
const params = new URLSearchParams(location.search);
const captureMode = params.get('capture') === '1';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mount = document.getElementById('scene');
const playButton = document.getElementById('play');
const qualityButton = document.getElementById('quality');
const viewSelect = document.getElementById('view-mode');
const recordButton = document.getElementById('record');
const downloadButton = document.querySelector('.download-button');
const speciesSelect = document.getElementById('flower-species');
const seedShuffleButton = document.getElementById('flower-shuffle');
const parametersToggle = document.getElementById('parameters-toggle');
const freezeBloom = document.getElementById('freeze-bloom');
const parametersClose = document.getElementById('parameters-close');
const parameterPanel = document.getElementById('parameter-panel');
const parameterForm = document.getElementById('flower-form');
const palette = createPalette(parameterForm);
const parameterInputs = [...parameterForm.querySelectorAll('[data-flower-param]')];
const status = document.getElementById('status');
const hud = document.getElementById('hud');

let renderer;
try {
  // captureStream 录屏不需要 preserveDrawingBuffer，去掉它可以省下每帧一次缓冲拷贝。
  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
} catch (error) {
  status.textContent = '当前浏览器无法启动 WebGL，请使用下载成片观看。';
  document.getElementById('loading').hidden = true;
  throw error;
}

renderer.setPixelRatio(captureMode ? 1 : Math.min(devicePixelRatio, innerWidth < 700 ? 1.35 : 1.5));
renderer.setSize(mount.clientWidth, mount.clientHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.setAttribute('role', 'img');
renderer.domElement.setAttribute('aria-label', '由光点组成的山茶花、叶脉与绿色粒子花境');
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

const updateGarden = createGarden(scene, shared);

// —— 粒子花群：统一参数协议，各花种保留独立生成器、预设和取景 ——
const flowerDefinitions = {
  // public/ 里还没有成片：把 MP4 放进去后，把 download 改回文件名即可恢复「成片」按钮。
  camellia: { label: '山茶', latin: 'Camellia japonica', download: null, generator: createFlowerGeometry, tilt: 0, yaw: 0, scale: 1 },
  narcissus: { label: '水仙', latin: 'Narcissus pseudonarcissus', download: null, generator: createDaffodilGeometry, tilt: 0.18, yaw: 0.10, scale: 1.07 },
  bellflower: { label: '风铃草', latin: 'Campanula medium', download: null, generator: createBellflowerGeometry, tilt: 0.38, budTilt: 0.12, yaw: 0.10, scale: 1.12 },
  cypress: { label: '茑萝', latin: 'Ipomoea quamoclit', download: null, generator: createCypressVineGeometry, tilt: 0.18, yaw: 0.03, scale: 1.10 },
  // 新花种：tilt 是花轴朝镜头倾的角度；花轴朝上的（郁金香、荷花）靠 tilt 把花口转向镜头。
  sunflower: { label: '向日葵', latin: 'Helianthus annuus', download: null, generator: createSunflowerGeometry, tilt: 0, yaw: 0, scale: 0.92 },
  cherry: { label: '樱花', latin: 'Prunus serrulata', download: null, generator: createCherryGeometry, tilt: 0.05, yaw: 0, scale: 1.24 },
  tulip: { label: '郁金香', latin: 'Tulipa gesneriana', download: null, generator: createTulipGeometry, tilt: 0.42, budTilt: 0.12, yaw: 0.05, scale: 1.14 },
  hydrangea: { label: '绣球', latin: 'Hydrangea macrophylla', download: null, generator: createHydrangeaGeometry, tilt: 0.12, yaw: 0, scale: 1.22 },
  lotus: { label: '荷花', latin: 'Nelumbo nucifera', download: null, generator: createLotusGeometry, tilt: 0.55, budTilt: 0.10, yaw: 0.05, scale: 1.09 },
  lily: { label: '百合', latin: 'Lilium auratum', download: null, generator: createLilyGeometry, tilt: 0.22, yaw: 0, scale: 1.12 },
  dandelion: { label: '蒲公英', latin: 'Taraxacum officinale', download: null, generator: createDandelionGeometry, tilt: 0.30, yaw: 0, scale: 1.15 },
  orchid: { label: '兰花', latin: 'Phalaenopsis aphrodite', download: null, generator: createOrchidGeometry, tilt: 0.12, yaw: 0, scale: 1.23 },
  spiderlily: { label: '彼岸花', latin: 'Lycoris radiata', download: null, generator: createSpiderLilyGeometry, tilt: 0.29, yaw: 0, scale: 0.93 },
  ...specialFlowers,
};
const speciesList = document.getElementById('species-list');
const compactIcon = document.querySelector('.compact-species .species-icon');
const icons = Object.keys(flowerDefinitions).sort();
document.getElementById('species-count').textContent = icons.length;
const speciesInputs = new Map();
for (const [key, flower] of Object.entries(flowerDefinitions)) {
  speciesSelect.add(new Option(flower.label, key));
  const item = document.createElement('label');
  item.className = 'species-item';
  item.title = flower.latin;
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'species';
  input.value = key;
  input.addEventListener('change', () => setFlower(key));
  const icon = document.createElement('span');
  icon.className = 'species-icon';
  const offset = icons.indexOf(key) / (icons.length - 1) * 100 + '%';
  icon.style.setProperty('--offset', offset);
  item.append(input, icon, flower.label);
  speciesList.append(item);
  speciesInputs.set(key, { input, offset });
}

const fitFrame = document.getElementById('fit-frame');
const phoneFrame = document.getElementById('phone-frame');
let phonePreview = false;
function setFrame(phone) {
  if (recording || phonePreview === phone) return;
  phonePreview = phone;
  document.body.classList.toggle('phone-preview', phone);
  fitFrame.setAttribute('aria-pressed', String(!phone));
  phoneFrame.setAttribute('aria-pressed', String(phone));
  pointer.set(0, 0);
  pointerTarget.set(0, 0);
  resize(false);
  status.textContent = phone ? '9:16 手机预览 · 录制将使用竖屏画幅' : '画面已自适应窗口';
}
fitFrame.addEventListener('click', () => setFrame(false));
phoneFrame.addEventListener('click', () => setFrame(true));
const requestedFlower = params.get('flower');
let flowerType = Object.hasOwn(flowerDefinitions, requestedFlower) ? requestedFlower : 'camellia';
const shapeDefaults = { twist: 0, wave: 0, lobes: 5 };
const effects = { ...shapeDefaults, tipColor: '#fff08b', gradient: 0 };
function defaults(type) {
  return { ...FLOWER_PRESETS[type], ...effects };
}
const flowerParams = Object.fromEntries(Object.keys(FLOWER_PRESETS).map(type => [type, defaults(type)]));
function createGeometry(type, seed, hero = false) {
  return flowerDefinitions[type].generator({ ...flowerParams[type], seed, hero });
}
const rand = mulberry32(20261208);
const flowers = [];
const recentFlowers = new Set([flowerType]);
function rememberFlower(type) {
  recentFlowers.delete(type);
  recentFlowers.add(type);
  if (recentFlowers.size <= 4) return;
  const oldest = recentFlowers.values().next().value;
  recentFlowers.delete(oldest);
  for (const flower of flowers) {
    flower.geometries[oldest]?.dispose();
    delete flower.geometries[oldest];
  }
}
// 几何体按需生成：启动只建当前花种，切换时再补；参数改动时只重建已经建过的花种。
function ensureGeometry(flower, type) {
  if (!flower.geometries[type]) {
    flower.geometries[type] = createGeometry(type, flowerParams[type].seed + flower.seedOffset, flower.hero);
  }
  return flower.geometries[type];
}
const heroMaterial = createParticleMaterial(shared, { opacity: 1.12, drift: 0.005 });
const hero = new THREE.Points(new THREE.BufferGeometry(), heroMaterial);
hero.renderOrder = 4;
scene.add(hero);
const heroFlower = { points: hero, geometries: {}, material: heroMaterial, base: new THREE.Vector3(), scale: 1, rotation: -0.15, opacity: 1.12, hero: true, seedOffset: 0 };
hero.geometry = ensureGeometry(heroFlower, flowerType);
flowers.push(heroFlower);

for (let i = 0; i < 8; i++) {
  const angle = (i / 8) * TAU + 0.28;
  const opacity = 0.48 + rand() * 0.28;
  const material = createParticleMaterial(shared, { opacity, drift: 0.026 });
  const base = new THREE.Vector3(
    Math.cos(angle) * (2.0 + rand() * 1.2),
    Math.sin(angle) * (2.5 + rand() * 1.25),
    -1.8 - rand() * 6.5,
  );
  const scale = 0.46 + rand() * 0.48;
  const rotation = (rand() - 0.5) * 1.3;
  const flower = { points: null, geometries: {}, material, base, scale, rotation, opacity, phase: 0, hero: false, seedOffset: 129 + i * 17 };
  flower.points = new THREE.Points(ensureGeometry(flower, flowerType), material);
  flower.points.position.copy(base);
  flower.points.scale.setScalar(scale);
  flower.points.rotation.set((rand() - 0.5) * 0.45, (rand() - 0.5) * 0.6, rotation);
  flower.points.renderOrder = 3;
  scene.add(flower.points);
  flower.phase = rand() * TAU;
  flowers.push(flower);
}

let garden = updateGarden(flowerType, camera.aspect);

// 中景的叶脉：几片大叶子的主脉、侧脉与细脉，用光点沿脉铺成，替掉了原来的金色飘带。
const veinMaterial = createParticleMaterial(shared, { opacity: VEIN_OPACITY, drift: 0.008 });
const veins = new THREE.Points(createVeinGeometry(), veinMaterial);
veins.renderOrder = 2;
scene.add(veins);

// 远景的叶序螺旋：与花瓣同源的黄金角点阵，花朵落在它中心的空眼里。
const phyllotaxisMaterial = createParticleMaterial(shared, { opacity: 1, drift: 0.02 });
const phyllotaxis = new THREE.Points(createPhyllotaxisGeometry(), phyllotaxisMaterial);
phyllotaxis.position.set(0, 0.15, -8.2);
phyllotaxis.rotation.set(-0.20, 0.12, 0.20);
phyllotaxis.renderOrder = 0;
scene.add(phyllotaxis);

// —— 响应式取景与画质：减少粒子数量和像素比，不降低花朵结构完整性 ——
const bufferSize = new THREE.Vector2();
let quality = captureMode ? 'high' : (innerWidth < 700 ? 'balanced' : 'high');
let qualityManual = false;
let particleTotal = 0;
const qualitySettings = {
  eco: { label: '流畅', ratio: 0.43, dpr: 1 },
  balanced: { label: '均衡', ratio: 0.70, dpr: 1.25 },
  high: { label: '精细', ratio: 1, dpr: 1.5 },
};

function updatePointScale() {
  renderer.getDrawingBufferSize(bufferSize);
  shared.pointScale.value = bufferSize.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)));
}

function updateDrawRanges() {
  const settings = qualitySettings[quality];
  particleTotal = 0;
  for (const flower of flowers) {
    let geometry = flower.points.geometry;
    let count = Math.floor(geometry.userData.fullCount * settings.ratio);
    // 流畅模式只保留远景实际绘制的随机样本。恢复画质时按原种子重新生成。
    if (!flower.hero && count > geometry.attributes.position.count) {
      replaceGeometry(flower);
      geometry = flower.points.geometry;
      count = Math.floor(geometry.userData.fullCount * settings.ratio);
    } else if (!flower.hero && quality === 'eco' && count < geometry.attributes.position.count) {
      geometry.dispose();
      for (const [name, attribute] of Object.entries(geometry.attributes)) {
        const data = attribute.array.slice(0, count * attribute.itemSize);
        geometry.setAttribute(name, new THREE.BufferAttribute(data, attribute.itemSize));
      }
    }
    geometry.setDrawRange(0, count);
    particleTotal += count;
  }
  garden = updateGarden(flowerType, camera.aspect);
  particleTotal += garden.count;
  veins.visible = flowerType === 'camellia' || flowerType === 'orchid';
  phyllotaxis.visible = flowerType === 'sunflower';
  const phyllotaxisCount = Math.floor(phyllotaxis.geometry.userData.fullCount * settings.ratio);
  phyllotaxis.geometry.setDrawRange(0, phyllotaxisCount);
  if (phyllotaxis.visible) particleTotal += phyllotaxisCount;
  const veinCount = Math.floor(veins.geometry.userData.fullCount * settings.ratio);
  veins.geometry.setDrawRange(0, veinCount);
  if (veins.visible) particleTotal += veinCount;
}

function sizeRenderer() {
  const ratio = captureMode ? 1 : Math.min(devicePixelRatio, qualitySettings[quality].dpr);
  if (phonePreview) {
    // 画布按 9×16 的偶数倍分配像素，避免小数 DPR 导致录制比例偏差。
    const unit = Math.max(recording ? 80 : 2, Math.round(mount.clientHeight * ratio / 32) * 2);
    renderer.setDrawingBufferSize(9 * unit, 16 * unit, 1);
  } else {
    renderer.setDrawingBufferSize(mount.clientWidth, mount.clientHeight, ratio);
  }
  updatePointScale();
}

function applyQuality(next, automatic = false) {
  quality = next;
  const settings = qualitySettings[next];
  updateDrawRanges();
  sizeRenderer();
  qualityButton.textContent = automatic ? `${settings.label} · 自动` : settings.label;
  qualityButton.setAttribute('aria-label', `当前${qualityButton.textContent}画质，点击切换`);
}

function resize(adjustQuality = true) {
  camera.aspect = phonePreview ? 9 / 16 : mount.clientWidth / mount.clientHeight;
  garden = updateGarden(flowerType, camera.aspect);
  camera.fov = camera.aspect < 0.72 ? 46 : 42;
  camera.updateProjectionMatrix();
  // 视口宽度决定起始画质；用户没有手动选过画质时，窗口变宽或变窄都跟着调整。
  if (adjustQuality && !qualityManual && !captureMode) {
    const auto = innerWidth < 700 ? 'balanced' : 'high';
    if (auto !== quality) applyQuality(auto);
  }
  sizeRenderer();
  if (paused) {
    sample(simT);
    draw();
  }
}

// —— 纯时间函数：镜头、花朵、叶脉共用相位，12 秒首尾无缝 ——
const pointer = new THREE.Vector2();
const pointerTarget = new THREE.Vector2();
const lookTarget = new THREE.Vector3();
let simT = 0;
let frameDt = 1 / 60;
let phyllotaxisBase = 1;
let paused = reducedMotion;
let recording = false;
let recordReturnToFreeView = false;
let viewMode = 'auto';
let shot = shots[flowerType][0];
let freeView = false;
const savedPosition = new THREE.Vector3();
const savedTarget = new THREE.Vector3();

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
  if (!freeView) {
    pointer.lerp(pointerTarget, 1 - Math.pow(0.94, frameDt * 60));
    frameFlower(camera, lookTarget, pointer, flowerType, shot, phase, eased);
  }

  const life = flowerLife(wrapped);
  const bloom = life.bloom;
  const budGrowth = life.growth;
  heroMaterial.uniforms.uBloom.value = bloom;
  heroMaterial.uniforms.uStemHeight.value = flowerParams[flowerType].stemHeight;
  heroMaterial.uniforms.uPadFade.value = flowerType === 'lotus' ? 1 : 0;
  // 花苞阶段先露出卵形侧面，展瓣过程中再逐渐转向镜头。
  const flowerView = flowerDefinitions[flowerType];
  hero.rotation.set(
    0.10 + flowerView.tilt + Math.sin(phase) * 0.08 + (1 - bloom) * (flowerView.budTilt ?? 0.65),
    -0.16 + Math.cos(phase) * 0.12 - flowerView.yaw - (1 - bloom) * 0.35,
    -0.15 + Math.sin(phase) * 0.08,
  );
  // 竖屏在起飞前逐渐给右侧留出空间，淡出后再回到画面中心。
  const flight = portrait && flowerType === 'dandelion'
    ? THREE.MathUtils.smootherstep(wrapped, 5.8, 8) * (1 - THREE.MathUtils.smootherstep(wrapped, 10.8, 11.2))
    : 0;
  hero.position.x = -0.52 * flight;
  const framing = 1 - flight * (1 - Math.min(1, camera.aspect / 0.70));
  hero.scale.setScalar(flowerView.scale * framing * (0.55 + budGrowth * 0.45) * (0.97 + Math.sin(phase * 2) * 0.025));

  for (let i = 1; i < flowers.length; i++) {
    const f = flowers[i];
    f.points.position.copy(f.base);
    f.points.position.y += Math.sin(phase + f.phase) * 0.15;
    f.points.position.x += Math.cos(phase * 2 + f.phase) * 0.07;
    f.points.rotation.z = f.rotation + Math.sin(phase + f.phase) * 0.07;
    f.points.scale.setScalar(f.scale * (0.96 + Math.sin(phase * 2 + f.phase) * 0.04));
    f.material.uniforms.uOpacity.value = f.opacity * (0.48 - eased * 0.32) * life.visibility;
    f.material.uniforms.uBloom.value = 0.30 + bloom * 0.70;
  }
  heroMaterial.uniforms.uOpacity.value = 1.12 * life.visibility;
  veinMaterial.uniforms.uOpacity.value = VEIN_OPACITY * (1 - eased * 0.30);
  phyllotaxisBase = 2.6 * (1 - eased * 0.30);
}

// —— 花种切换：共用镜头与生命周期，保留当前开花进度 ——
function updateFlowerUI() {
  const definition = flowerDefinitions[flowerType];
  speciesSelect.value = flowerType;
  const { input, offset } = speciesInputs.get(flowerType);
  input.checked = true;
  compactIcon.style.setProperty('--offset', offset);
  input.closest('label').scrollIntoView({ block: 'nearest' });
  document.getElementById('parameter-flower').textContent = definition.label;
  document.getElementById('specimen-name').textContent = definition.latin;
  hudText = ''; // 花种换了，种子读数要跟着刷新
  downloadButton.hidden = !definition.download;
  if (definition.download) {
    downloadButton.href = `./${definition.download}`;
    downloadButton.setAttribute('download', definition.download);
    downloadButton.setAttribute('aria-label', `下载已渲染的${definition.label}花 MP4 成片`);
  }
  renderer.domElement.setAttribute('aria-label', `${garden.name}中的粒子${definition.label}`);
  syncParameterForm();
}

function setFlower(next, announce = true) {
  if (!flowerDefinitions[next] || recording) return;
  flushParameterRebuild();
  flowerType = next;
  palette.resetTarget();
  shot = viewMode === 'random' ? anotherShot(next, shots[next][0]) : shots[next][0];
  rememberFlower(next);
  for (const flower of flowers) flower.points.geometry = ensureGeometry(flower, flowerType);
  applyQuality(quality);
  sample(simT);
  updateFlowerUI();
  draw();
  if (announce) status.textContent = `已切换为${flowerDefinitions[flowerType].label}花，开花进度保持不变`;
}

// —— 通用花形参数：每种花保存独立数值，同一面板重建当前花种 ——
let parameterRebuildTimer = 0;
let previewTimer = 0;
let heroPreviewed = false;

function setParameterPanel(open) {
  const visible = open && !recording;
  if (visible === !parameterPanel.hidden) return;
  parameterPanel.hidden = !visible;
  document.body.classList.toggle('editing', visible);
  resize(false);
  parametersToggle.setAttribute('aria-expanded', String(visible));
  parametersToggle.setAttribute('aria-label', visible ? '关闭花形参数面板' : '打开花形参数面板');
}

function updateEffects() {
  const current = flowerParams[flowerType];
  for (const flower of flowers) {
    const u = flower.material.uniforms;
    u.uTipColor.value.set(current.tipColor);
    u.uGradient.value = current.gradient / 100;
    u.uTwist.value = THREE.MathUtils.degToRad(current.twist);
    u.uWave.value = current.wave / 100;
    u.uLobes.value = current.lobes;
    u.uLocalOrigin.value = Object.hasOwn(specialFlowers, flowerType);
    u.uUpright.value = ['tulip', 'lotus', 'bellflower', 'dandelion', 'calla', 'fuchsia'].includes(flowerType);
  }
}

function updateParameterOutputs() {
  palette.sync();
  for (const input of parameterInputs) {
    const output = document.getElementById(`${input.id}-value`);
    if (!output) continue;
    if (input.type === 'range') {
      // 已填充的轨道比例交给 CSS 画出来，滑块才有“刻度尺”的手感。
      const span = Number(input.max) - Number(input.min);
      input.style.setProperty('--p', `${span > 0 ? ((Number(input.value) - Number(input.min)) / span) * 100 : 0}%`);
    }
    if (input.type === 'color') output.value = input.value.toUpperCase();
    else if (input.dataset.flowerParam === 'density') output.value = `${Math.round(Number(input.value) * 100)}%`;
    else output.value = `${Number(input.value).toFixed(input.step === '1' ? 0 : 2)}${input.dataset.unit || ''}`;
  }
}

// 「花瓣 / 裂片」滑杆的范围与标签跟着花种走：聚花型的「花瓣」其实是小花数量。
const structureLabels = parameterInputs.flatMap(input => {
  const label = input.closest('.parameter-row')?.querySelector('span');
  return label && input.dataset.flowerParam !== 'petalCount'
    ? [{ label, key: input.dataset.flowerParam, original: label.textContent }] : [];
});
const petalInput = document.getElementById('flower-petals');
const petalLabel = document.getElementById('flower-petals-label');
const DEFAULT_PETAL_RANGE = { min: 3, max: 12, label: '花瓣 / 裂片', unit: ' 枚' };
function petalRange(type = flowerType) {
  return PETAL_RANGES[type] || DEFAULT_PETAL_RANGE;
}

function syncParameterForm() {
  const current = flowerParams[flowerType];
  const range = petalRange();
  petalInput.min = range.min;
  petalInput.max = range.max;
  petalInput.dataset.unit = range.unit;
  petalLabel.textContent = range.label;
  for (const { label, key, original } of structureLabels) {
    label.textContent = flowerDefinitions[flowerType].labels?.[key] ?? original;
  }
  // 当前花种读不到的参数把整行收起。
  const unused = UNUSED_PARAMS[flowerType] || [];
  for (const input of parameterInputs) {
    const row = input.closest('.parameter-row');
    if (row) row.hidden = unused.includes(input.dataset.flowerParam);
    input.value = current[input.dataset.flowerParam];
  }
  updateParameterOutputs();
  updateEffects();
}

function replaceGeometry(flower) {
  const previous = flower.points.geometry;
  const geometry = createGeometry(flowerType, flowerParams[flowerType].seed + flower.seedOffset, flower.hero);
  flower.geometries[flowerType] = geometry;
  flower.points.geometry = geometry;
  previous.dispose();
}

function flushParameterRebuild() {
  if (!parameterRebuildTimer) return;
  clearTimeout(parameterRebuildTimer);
  clearTimeout(previewTimer);
  parameterRebuildTimer = previewTimer = 0;
  for (const flower of flowers) {
    if (!flower.hero || !heroPreviewed) replaceGeometry(flower);
  }
  heroPreviewed = false;
  updateDrawRanges();
  sample(simT);
  draw();
  status.textContent = `已生成${flowerDefinitions[flowerType].label} · 种子 ${flowerParams[flowerType].seed}`;
}

function queueFlowerRebuild(preview = false) {
  clearTimeout(parameterRebuildTimer);
  clearTimeout(previewTimer);
  heroPreviewed = false;
  status.textContent = `参数已修改，正在重建${flowerDefinitions[flowerType].label}…`;
  if (preview) {
    previewTimer = setTimeout(() => {
      replaceGeometry(heroFlower);
      heroPreviewed = true;
      updateDrawRanges();
      sample(simT);
      draw();
    }, 70);
  }
  parameterRebuildTimer = setTimeout(flushParameterRebuild, preview ? 350 : 90);
}

parameterForm.addEventListener('change', flushParameterRebuild);
parameterForm.addEventListener('submit', (event) => event.preventDefault());
parameterForm.addEventListener('input', (event) => {
  const input = event.target.closest('[data-flower-param]');
  if (!input || recording) return;
  const key = input.dataset.flowerParam;
  if (input.type !== 'color' && input.value === '') return;
  const value = input.type === 'color' ? input.value : Number(input.value);
  flowerParams[flowerType][key] = key === 'seed' ? Math.max(1, Math.round(value)) : value;
  if (Object.hasOwn(effects, key)) {
    const current = flowerParams[flowerType];
    if (key === 'tipColor' && !current.gradient) current.gradient = 85;
    if (key === 'lobes' && !current.wave) current.wave = 45;
    syncParameterForm();
    draw();
    return;
  }
  updateParameterOutputs();
  queueFlowerRebuild(input.type === 'range' || input.type === 'color');
});

parametersToggle.addEventListener('click', () => {
  if (recording) return;
  const open = parameterPanel.hidden;
  setParameterPanel(open);
  if (open) status.textContent = `${flowerDefinitions[flowerType].label}参数面板已打开，所有花种共用同一套控制`;
});
freezeBloom.addEventListener('click', () => {
  if (recording) return;
  if (paused && simT === DURATION / 2) window.__play();
  else window.__seek(DURATION / 2);
});
parametersClose.addEventListener('click', () => {
  setParameterPanel(false);
  parametersToggle.focus();
});
document.getElementById('flower-reset').addEventListener('click', () => {
  flowerParams[flowerType] = defaults(flowerType);
  palette.resetTarget();
  syncParameterForm();
  queueFlowerRebuild();
});
// 变形只改着色器参数，颜色、花种、种子和原始结构均保留。
function changeShape(shape) {
  Object.assign(flowerParams[flowerType], shape);
  syncParameterForm();
  draw();
}
document.getElementById('flower-mutate').addEventListener('click', () => {
  changeShape({
    twist: Math.round(Math.random() * 300) - 150,
    wave: 30 + Math.floor(Math.random() * 71),
    lobes: 2 + Math.floor(Math.random() * 15),
  });
});
document.getElementById('flower-straight').addEventListener('click', () => changeShape(shapeDefaults));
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
  const range = petalRange();
  const seed = current.seed % 99999 + 1;
  const random = mulberry32(seed * 7919);
  const color = new THREE.Color().setHSL(random(), 0.42 + random() * 0.38, 0.56 + random() * 0.20);
  flowerParams[flowerType] = {
    ...current,
    color: `#${color.getHexString()}`,
    petalCount: range.min + Math.floor(random() * (range.max - range.min + 1)),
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
// —— 性能读数：用于验证，也在慢速设备上自动降档 ——
let frameCount = 0;
let fps = 60;
let metricStart = performance.now();
let lowFpsWindows = 0;
let degradedSteps = 0;
function updateMetrics() {
  frameCount++;
  const now = performance.now();
  const elapsed = now - metricStart;
  if (elapsed > 800) {
    fps = Math.round((frameCount * 1000) / elapsed);
    frameCount = 0;
    metricStart = now;
    lowFpsWindows = fps < 26 ? lowFpsWindows + 1 : 0;
    window.__METRICS__ = {
      fps,
      drawCalls: renderer.info.render.calls,
      particles: particleTotal,
      pixelRatio: renderer.getPixelRatio(),
    };
    // 连续两个统计窗口都低于 26 FPS 才降一档，最多自动降两档。
    const order = ['high', 'balanced', 'eco'];
    const index = order.indexOf(quality);
    if (!captureMode && !recording && lowFpsWindows >= 2 && degradedSteps < 2 && index < order.length - 1 && simT > 4) {
      degradedSteps += 1;
      lowFpsWindows = 0;
      applyQuality(order[index + 1], true);
      status.textContent = `帧率偏低，已自动切换为${qualitySettings[quality].label}画质`;
    }
  }
}

// 读数只留作品自己的信息：种子与光点数。帧率放进 title，性能数据仍在 window.__METRICS__。
let hudText = '';
let hudUpdatedAt = 0;
function updateHud() {
  const now = performance.now();
  // hudText 被清空代表花种刚换过：即使还在节流窗口内也要立刻刷新，否则暂停时读数会停在上一朵花。
  if (hudText !== '' && now - hudUpdatedAt < 500) return;
  hudUpdatedAt = now;
  const next = `种子 ${flowerParams[flowerType].seed} · ${Math.round(particleTotal / 1000)}K 光点`;
  const title = `${fps} FPS`;
  if (next === hudText) return;
  hudText = next;
  hud.textContent = next;
  hud.title = title;
}

// 12 格花期刻度：一格一秒，对应 12 秒循环。
const phaseTicks = [...document.querySelectorAll('#phase-meter i')];
let phaseTick = -1;
function updatePhaseMeter() {
  const next = Math.min(phaseTicks.length - 1, Math.floor(((simT % DURATION) + DURATION) % DURATION));
  if (next === phaseTick) return;
  phaseTick = next;
  for (const [index, tick] of phaseTicks.entries()) tick.classList.toggle('on', index <= next);
}

function draw() {
  if (freeView) controls.update();
  // 螺旋离镜头太近会铺满画面，按距离淡出。
  const spiralDistance = camera.position.distanceTo(phyllotaxis.position);
  phyllotaxisMaterial.uniforms.uOpacity.value = phyllotaxisBase * THREE.MathUtils.smoothstep(spiralDistance, 6, 13);
  renderer.render(scene, camera);
  updatePhaseMeter();
  updateHud();
}

function updatePlayButton() {
  const frozen = paused && simT === DURATION / 2;
  freezeBloom.textContent = frozen ? '继续播放' : '定格盛开';
  freezeBloom.setAttribute('aria-pressed', String(frozen));
  // SVG 元素没有 hidden 这个 IDL 属性，只能切换属性，否则图标不会变。
  playButton.querySelector('.icon-play').toggleAttribute('hidden', !paused);
  playButton.querySelector('.icon-pause').toggleAttribute('hidden', paused);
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
  frameDt = dt;
  if (!paused) {
    accumulator += dt;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const previous = simT;
      simT = (simT + STEP) % DURATION;
      if (simT < previous && viewMode === 'random' && !recording) shot = anotherShot(flowerType, shot);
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
function setViewMode(mode) {
  if (recording) return;
  viewMode = mode;
  viewSelect.value = mode;
  freeView = mode === 'free';
  controls.enabled = freeView;
  pointer.set(0, 0);
  pointerTarget.set(0, 0);
  if (freeView) {
    controls.target.copy(lookTarget);
    controls.update();
  } else {
    shot = mode === 'random' ? anotherShot(flowerType, shot) : shots[flowerType][0];
    sample(simT);
  }
  document.getElementById('gesture-hint').textContent = freeView
    ? '拖动旋转 · 双指缩放 · 双击复位'
    : mode === 'random' ? '每轮更换运镜 · 录制时锁定当前镜头' : '运镜随花种变化 · 选择自由旋转可拖动';
  status.textContent = viewSelect.selectedOptions[0].textContent + '已开启';
  draw();
}

function resetFreeCamera() {
  if (!freeView) return;
  camera.position.set(0, 0.35, camera.aspect < 0.72 ? 10.8 : 7.9);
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
viewSelect.addEventListener('change', () => setViewMode(viewSelect.value));
renderer.domElement.addEventListener('dblclick', resetFreeCamera);
qualityButton.addEventListener('click', () => {
  if (recording) return;
  degradedSteps = 2; // 手动选过画质后不再自动降档
  qualityManual = true;
  const order = ['eco', 'balanced', 'high'];
  applyQuality(order[(order.indexOf(quality) + 1) % order.length]);
  status.textContent = `已切换为${qualitySettings[quality].label}画质`;
  if (paused) draw();
});
speciesSelect.addEventListener('change', () => setFlower(speciesSelect.value));

renderer.domElement.addEventListener('pointermove', (event) => {
  if (freeView || recording || captureMode) return;
  const rect = mount.getBoundingClientRect();
  pointerTarget.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
});
renderer.domElement.addEventListener('pointerleave', () => pointerTarget.set(0, 0));
addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !parameterPanel.hidden) {
    setParameterPanel(false);
    parametersToggle.focus();
  } else if (event.code === 'Space' && (event.target === document.body || event.target === renderer.domElement)) {
    event.preventDefault();
    togglePlay();
  }
});
addEventListener('resize', () => { if (!recording) resize(); });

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
  if (phonePreview) sizeRenderer();
  recordReturnToFreeView = freeView;
  if (freeView) {
    savedPosition.copy(camera.position);
    savedTarget.copy(controls.target);
    controls.enabled = freeView = false;
    shot = shots[flowerType][0];
  }
  recordButton.disabled = true;
  playButton.disabled = true;
  qualityButton.disabled = true;
  viewSelect.disabled = true;
  parametersToggle.disabled = true;
  fitFrame.disabled = phoneFrame.disabled = speciesSelect.disabled = true;
  for (const { input } of speciesInputs.values()) input.disabled = true;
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
    resize(false);
    recordButton.disabled = false;
    playButton.disabled = false;
    qualityButton.disabled = false;
    viewSelect.disabled = false;
    parametersToggle.disabled = false;
    fitFrame.disabled = phoneFrame.disabled = speciesSelect.disabled = false;
    for (const { input } of speciesInputs.values()) input.disabled = false;
    seedShuffleButton.disabled = false;
    recordButton.querySelector('span').textContent = '录制 12 秒';
    if (recordReturnToFreeView) {
      controls.enabled = freeView = true;
      controls.target.copy(savedTarget);
      camera.position.copy(savedPosition);
      draw();
    }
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
  status.textContent = '正在按当前自动运镜录制 12 秒，请保持页面在前台';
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
window.__setView = (free) => setViewMode(free ? 'free' : 'auto');
window.__setFlower = setFlower;
window.__setFlowerParams = (next = {}) => {
  for (const key of Object.keys(flowerParams[flowerType])) {
    if (Object.hasOwn(next, key)) flowerParams[flowerType][key] = next[key];
  }
  syncParameterForm();
  queueFlowerRebuild();
  flushParameterRebuild();
  return { ...flowerParams[flowerType] };
};
window.__record = startRecording;
window.__getState = () => ({
  paused, quality, recording, freeView, viewMode, phonePreview, shot, flowerType, simT,
  bloom: heroMaterial.uniforms.uBloom.value,
  currentFlowerParams: { ...flowerParams[flowerType] },
  flowerParams: Object.fromEntries(Object.entries(flowerParams).map(([type, values]) => [type, { ...values }])),
  camera: camera.position.toArray(), metrics: window.__METRICS__,
});

applyQuality(quality);
resize();
sample(reducedMotion ? 2 : 0);
setViewMode(reducedMotion && !captureMode ? 'free' : 'auto');
updateFlowerUI();
syncParameterForm();
updatePlayButton();
drawLoadingRemoval();
if (captureMode) document.body.classList.add('capture-mode');
if (params.has('t')) window.__seek(params.get('t'));
window.__SCENE_READY__ = true;

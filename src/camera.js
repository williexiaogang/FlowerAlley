import { MathUtils } from 'three';

// 第一项为专属运镜，其余仅在随机模式使用。避免正面花盘被侧拍压扁，或飞絮被裁切。
export const shots = {
  camellia: ['portrait', 'glide', 'rise'],
  narcissus: ['threeQuarter', 'portrait', 'glide'],
  bellflower: ['rise', 'orbit', 'threeQuarter'],
  cypress: ['glide', 'portrait', 'threeQuarter'],
  sunflower: ['sun', 'portrait', 'rise'],
  cherry: ['branch', 'glide', 'portrait'],
  tulip: ['cup', 'rise', 'orbit'],
  hydrangea: ['orbit', 'cup', 'glide'],
  lotus: ['overhead', 'cup', 'orbit'],
  lily: ['stamen', 'threeQuarter', 'glide'],
  dandelion: ['follow', 'breeze'],
  orchid: ['spike', 'branch', 'rise'],
  spiderlily: ['fan', 'orbit', 'rise'],
  passion: ['halo', 'portrait', 'glide'],
  bird: ['wing', 'branch', 'rise'],
  hearts: ['garland', 'branch', 'glide'],
  crest: ['fold', 'orbit', 'rise'],
  columbine: ['spur', 'threeQuarter', 'orbit'],
  fuchsia: ['pendant', 'rise', 'orbit'],
  calla: ['scroll', 'cup', 'threeQuarter'],
};

export function anotherShot(type, current, random = Math.random) {
  const choices = shots[type].filter((shot) => shot !== current);
  return choices[Math.floor(random() * choices.length)];
}

// 所有路径在循环边界共用远景和零速度，换镜只发生在整轮结束时。
export function frameFlower(camera, target, pointer, type, shot, phase, eased) {
  const wave = Math.sin(phase);
  const portrait = camera.aspect < 0.72;
  let yaw = 0, pitch = 0, x = 0, y = -0.15, zoom = 0;
  switch (shot) {
    case 'halo': yaw = 0.43 * wave; pitch = 0.09 * wave; zoom = 0.38; break;
    case 'wing': x = 0.18 - wave * 0.44; pitch = -0.14 * wave; yaw = -0.29 * wave; break;
    case 'garland': x = -wave * 0.64; y = 0.02 + wave * 0.16; yaw = -0.15 * wave; zoom = 0.42; break;
    case 'fold': yaw = 0.57 * wave; pitch = 0.45 + 0.15 * wave; break;
    case 'spur': yaw = -0.13 + 1.21 * wave; pitch = -0.13; break;
    case 'pendant': pitch = -0.25 + wave * 0.26; y = 0.12 + wave * 0.56; yaw = 0.33 * wave; break;
    case 'scroll': yaw = 0.31 + wave * 0.53; pitch = 0.25 - wave * 0.20; zoom = 0.32; break;
    case 'portrait': yaw = -0.17 + wave * 0.13; pitch = -0.06; zoom = 0.38; break;
    case 'threeQuarter': yaw = 0.29 + wave * 0.20; pitch = 0.08; break;
    case 'rise': pitch = 0.10 - wave * 0.35; y = -0.12 - wave * 0.46; break;
    case 'glide': yaw = -wave * 0.46; x = wave * 0.28; break;
    case 'sun': pitch = -0.13 - wave * 0.14; y = -0.24 - wave * 0.26; break;
    case 'branch': yaw = 0.26 * wave; x = -0.42 * wave; pitch = -0.08; break;
    case 'cup': yaw = -0.38 * wave; pitch = 0.30 - wave * 0.22; y = 0.09; zoom = 0.45; break;
    case 'orbit': yaw = -0.22 + wave * 0.84; pitch = 0.16 + 0.12 * Math.cos(phase * 2); break;
    case 'overhead': pitch = 0.64 - wave * 0.20; yaw = 0.46 * wave; break;
    case 'stamen': yaw = -0.39 - wave * 0.27; pitch = -0.15; zoom = 0.55; break;
    case 'follow':
    case 'breeze': {
      const drift = MathUtils.smootherstep(phase, Math.PI, 4.55);
      x = drift * (portrait ? 0.20 : 0.82);
      y = -0.17 + drift * 0.48;
      yaw = shot === 'follow' ? 0.12 * wave : -0.34 - wave * 0.31;
      pitch = shot === 'follow' ? 0.02 : 0.19;
      zoom = 0.34 - drift * 0.72;
      break;
    }
    case 'spike': x = wave * 0.42; y = -0.10 - wave * 0.58; yaw = -0.23 * wave; zoom = 0.42; break;
    case 'fan': yaw = -0.30 - wave * 0.53; pitch = 0.12 - wave * 0.24; y = 0.30; break;
  }
  if (type === 'sunflower') {
    zoom -= 0.88;
    y -= 0.31;
  }
  const wide = portrait ? 14.2 : 11.5;
  const close = (portrait ? 9 : 6.2) - zoom;
  const fit = Math.max(1, (portrait ? 0.49 : 0.77) / camera.aspect);
  const radius = MathUtils.lerp(wide, close, eased) * fit;
  target.set(x * eased + pointer.x * 0.08, MathUtils.lerp(-0.44, y, eased) + pointer.y * 0.08, 0);
  camera.position.setFromSphericalCoords(radius, Math.PI / 2 - pitch * eased, yaw * eased).add(target);
  camera.position.x += pointer.x * 0.16;
  camera.position.y += pointer.y * 0.12;
  camera.lookAt(target);
}

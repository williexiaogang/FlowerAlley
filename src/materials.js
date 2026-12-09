import * as THREE from 'three';

// —— 粒子着色器：位置扰动在 GPU 完成，片元用高斯衰减形成柔软边缘 ——
const particleVertex = /* glsl */ `
  attribute float aSize;
  attribute float aSeed;
  attribute float aAlpha;
  attribute float aPart;
  attribute vec3 aBud;
  attribute vec4 aPetal;
  attribute vec4 aMeta;
  attribute vec3 aColor;
  uniform float uPhase;
  uniform float uPointScale;
  uniform float uDrift;
  uniform float uBloom;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vDepth;

  void main() {
    vec3 p = position;
    float bloom = smoothstep(0.0, 1.0, uBloom);
    float sizeBloom = bloom;
    float partAlpha = 1.0;
    float petalLight = 1.0;

    // 每片花瓣繞根部沿圓弧展開：外瓣先開、內瓣跟上，尖端最後反卷。
    if (aPart < 0.5) {
      float u = aPetal.x;
      float v = aPetal.y;
      float angle = aPetal.z;
      float petalSeed = aPetal.w;
      float length = aMeta.x;
      float width = aMeta.y;
      float delay = aMeta.w;
      float localBloom = smoothstep(delay, min(1.0, delay + 0.68), bloom);
      sizeBloom = localBloom;
      // 花苞下半部由绿萼主导，只让收尖的白色瓣顶保持明亮。
      float budPetalAlpha = mix(0.12, 0.95, smoothstep(0.68, 0.98, u));
      partAlpha = mix(budPetalAlpha, 1.0, localBloom);
      // 外瓣稍暗、內瓣稍亮，讓交疊的花瓣仍能分出前後層。
      float layerIndex = clamp(aMeta.z, 0.0, 4.0);
      petalLight = (0.68 + layerIndex * 0.15) * (0.92 + petalSeed * 0.16);
      partAlpha *= 0.78 + layerIndex * 0.07;

      float theta = mix(0.055, 1.50, localBloom);
      float thetaU = theta * u;
      float radial = 0.15 + length * (1.0 - cos(thetaU)) / theta;
      float forward = length * sin(thetaU) / theta;
      float edgeWave = 1.0 + sin(u * 9.424778 + petalSeed * 6.2831853) * 0.07;
      float petalWidth = width * pow(max(0.0, sin(u * 3.1415926)), 0.48) * (0.76 + u * 0.24) * edgeWave;
      float side = v * petalWidth * mix(0.45, 1.0, localBloom);
      angle += (1.0 - localBloom) * (petalSeed - 0.5) * 0.50;

      vec3 arc;
      arc.x = cos(angle) * radial - sin(angle) * side;
      arc.y = sin(angle) * radial + cos(angle) * side;
      arc.z = forward + sin(u * 3.1415926) * 0.08 * localBloom + side * (petalSeed - 0.5) * 0.28 * u + position.z * localBloom * 0.45;
      float release = smoothstep(0.0, 0.38, localBloom);
      vec3 opening = mix(aBud, arc, release);
      float settle = smoothstep(0.55, 1.0, localBloom);
      p = mix(opening, position, settle);

      // 根部固定、尖端微顫，讓整片花瓣一起動，而不是只有粒子隨機抖動。
      float tipMotion = u * u * localBloom;
      p.z += sin(uPhase * 2.0 + petalSeed * 6.2831853) * 0.045 * tipMotion;
      p.x += cos(uPhase + petalSeed * 6.2831853) * 0.018 * tipMotion;
    } else if (aPart < 1.5) {
      p.xy *= mix(0.50, 1.0, bloom);
      p.z += (1.0 - bloom) * 0.12;
      partAlpha = smoothstep(0.35, 0.85, bloom);
    } else if (aPart > 3.5 && aPart < 4.5) {
      // 萼片独立展开：先包住卵形花苞，再向外后方翻折。
      float u = aPetal.x;
      float sepalBloom = smoothstep(0.0, 0.78, bloom);
      p = mix(aBud, position, sepalBloom);
      p.xy *= 1.0 + sin(sepalBloom * 3.1415926) * 0.16;
      p.z += sin(sepalBloom * 3.1415926) * 0.10 * u;
      sizeBloom = sepalBloom;
    } else if (aPart > 7.5) {
      // 叶序螺旋：沿半径向外扩散的呼吸波，12 秒整周期，首尾无缝。
      float wave = sin(uPhase - aMeta.x * 0.85 + aSeed * 0.6);
      partAlpha = 0.72 + 0.28 * wave;
      sizeBloom = 0.80 + 0.20 * wave;
    } else if (aPart > 9.5) {
      // 蒲公英：aMeta.y = 1 是舌状花（先开后谢），否则是种子（长成绒球后随风散去）。
      if (aMeta.y > 0.5) {
        float open = smoothstep(aMeta.x, min(1.0, aMeta.x + 0.55), bloom);
        p = mix(aBud, position, open);
        p.xy *= 1.0 + sin(open * 3.1415926) * 0.10;
        partAlpha = mix(0.14, 1.0, open) * (1.0 - smoothstep(4.25, 5.45, uPhase));
        sizeBloom = open;
      } else {
        float grow = smoothstep(0.30, 0.64, bloom);
        // 每颗种子的起飞时间不同：aMeta.x 越大越晚走。
        float release = smoothstep(3.95, 5.80, uPhase - aMeta.x * 0.42);
        float lift = release * release;
        vec3 dir = normalize(position);
        p = mix(aBud, position, grow) + dir * lift * (1.3 + aSeed * 1.9)
          + vec3(sin(aSeed * 40.0) * 0.45, 0.95, cos(aSeed * 31.0) * 0.35) * lift;
        partAlpha = grow * (1.0 - smoothstep(0.62, 1.0, release)) * 0.92;
        sizeBloom = grow;
      }
    } else if (aPart > 8.5) {
      // 通用花部：形状完全由几何体决定，从花苞位置按各自的延迟展开。
      // aMeta = (展开延迟, 花苞期可见度, 亮度倍率, 保留)
      float localBloom = smoothstep(aMeta.x, min(1.0, aMeta.x + 0.62), bloom);
      p = mix(aBud, position, localBloom);
      // 展开途中略微外鼓，避免直线插值的生硬感。
      p.xy *= 1.0 + sin(localBloom * 3.1415926) * 0.08;
      partAlpha = mix(aMeta.y, 1.0, localBloom);
      petalLight = aMeta.z > 0.0 ? aMeta.z : 1.0;
      sizeBloom = localBloom;
    } else if (aPart > 4.5) {
      // 合瓣花冠由收拢芽芯展开；风铃草使用独立的 part 7，保留饱满钟腹的侧背轮廓。
      float u = aPetal.x;
      float theta = aPetal.z;
      float coronaBloom = smoothstep(0.20, 0.88, bloom);
      p = mix(aBud, position, coronaBloom);
      p.z += sin(coronaBloom * 3.1415926) * 0.08;
      p.z += sin(uPhase * 2.0 + theta * 6.0) * 0.008 * coronaBloom * pow(u, 5.0);
      partAlpha = aPart > 5.5 ? mix(0.52, 1.0, smoothstep(0.20, 0.46, bloom)) : smoothstep(0.20, 0.46, bloom);
      sizeBloom = coronaBloom;
    }

    float seed = aSeed * 6.2831853;
    p.x += sin(uPhase * 2.0 + seed + p.y * 1.7) * uDrift;
    p.y += cos(uPhase * 3.0 + seed * 1.7 + p.x) * uDrift * 0.65;
    p.z += sin(uPhase + seed * 2.3 + p.x * 1.4) * uDrift * 0.8;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    if (aPart > 0.5 && aPart < 1.5) {
      // 花心从背面看被花瓣挡住一部分：只压暗、不隐藏，否则转到背面会出现空洞。
      vec3 flowerNormal = normalize(mat3(modelViewMatrix) * vec3(0.0, 0.0, 1.0));
      float facing = dot(flowerNormal, normalize(-mv.xyz));
      partAlpha *= mix(0.50, 1.0, smoothstep(-0.20, 0.60, facing));
    }
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uPointScale * mix(0.72, 1.0, sizeBloom) / max(0.2, -mv.z), 0.7, 22.0);
    vColor = aColor * petalLight;
    vAlpha = aAlpha * partAlpha;
    vDepth = -mv.z;
  }
`;

const particleFragment = /* glsl */ `
  precision mediump float;
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vDepth;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;
    float gaussian = exp(-4.2 * d * d);
    float edge = 1.0 - smoothstep(0.72, 1.0, d);
    float fog = exp(-0.0038 * vDepth * vDepth);
    float alpha = gaussian * edge * vAlpha * uOpacity * fog;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

export function createParticleMaterial(shared, { opacity = 1, drift = 0.018, bloom = 1 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPhase: shared.phase,
      uPointScale: shared.pointScale,
      uOpacity: { value: opacity },
      uDrift: { value: drift },
      uBloom: { value: bloom },
    },
    vertexShader: particleVertex,
    fragmentShader: particleFragment,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
}

// —— 金色飘带：全部曲线由顶点着色器计算，避免逐帧更新几何体 ——
const ribbonVertex = /* glsl */ `
  attribute float aT;
  attribute float aSide;
  attribute float aBand;
  attribute float aSeed;
  uniform float uPhase;
  varying float vAlpha;
  varying float vSeed;

  void main() {
    float bandPhase = aBand * 2.0943951;
    float angle = aT * 6.2831853 + bandPhase;
    vec3 p;
    p.x = (aT - 0.5) * 14.5;
    p.y = sin(angle) * 1.18 + (aT - 0.5) * 1.5 + (aBand - 1.0) * 1.15;
    p.z = cos(angle * 0.72 + bandPhase) * 1.2 - 3.0 - aBand * 1.6;

    float twist = aT * 5.2 + bandPhase + sin(uPhase) * 0.22;
    float width = 1.05 * (0.4 + 0.6 * sin(aT * 3.1415926));
    p.y += aSide * width * cos(twist);
    p.z += aSide * width * sin(twist);
    p.y += sin(uPhase * 2.0 + aT * 6.2831853 + bandPhase) * 0.09;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    float ends = pow(max(0.0, sin(aT * 3.1415926)), 0.45);
    vAlpha = ends * (0.22 + 0.36 * aSeed);
    vSeed = aSeed;
  }
`;

const ribbonFragment = /* glsl */ `
  precision mediump float;
  uniform float uOpacity;
  varying float vAlpha;
  varying float vSeed;

  void main() {
    vec3 gold = mix(vec3(0.34, 0.25, 0.10), vec3(0.78, 0.67, 0.35), vSeed);
    gl_FragColor = vec4(gold, vAlpha * uOpacity);
  }
`;

export function createRibbonMaterial(shared) {
  return new THREE.ShaderMaterial({
    uniforms: { uPhase: shared.phase, uOpacity: { value: 0.46 } },
    vertexShader: ribbonVertex,
    fragmentShader: ribbonFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

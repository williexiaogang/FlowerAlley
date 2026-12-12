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
  uniform float uStemHeight;
  uniform float uPadFade;
  uniform vec3 uTipColor;
  uniform float uGradient;
  uniform float uTwist;
  uniform float uWave;
  uniform float uLobes;
  uniform bool uUpright;
  uniform bool uLocalOrigin;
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
    } else if (aPart > 7.5 && aPart < 8.5) {
      // 叶序螺旋（part 8）：沿半径向外扩散的呼吸波，12 秒整周期，首尾无缝。
      float wave = sin(uPhase - aMeta.x * 0.85 + aSeed * 0.6);
      partAlpha = 0.72 + 0.28 * wave;
      sizeBloom = 0.80 + 0.20 * wave;
    } else if (aPart > 10.5 && aPart < 11.5) {
      // 叶脉（part 11）：aMeta = (沿脉位置, 脉的层级, 亮度倍率, 叶片相位)。
      // 养分流：亮斑从叶基沿脉推向叶尖，12 秒整周期，首尾无缝。
      float flow = sin(uPhase - aMeta.x * 4.2 + aMeta.w * 6.2831853);
      partAlpha = 0.72 + 0.28 * flow;
      sizeBloom = 0.88 + 0.12 * flow;
      petalLight = aMeta.z > 0.0 ? aMeta.z : 1.0;
    } else if (aPart > 9.5) {
      // 蒲公英绒球：aMeta = (起飞顺序, 生长延迟, 亮度倍率, 每颗种子各自的随机数)。
      // 同一颗种子的所有点共用这组数值，所以长出来是一整颗、飞散时也整颗一起走。
      float grow = smoothstep(aMeta.y, aMeta.y + 0.50, bloom);
      // 以整颗种子的轴向为基准。提前起飞的两颗在近景停留更久。
      bool early = aMeta.x < 0.0;
      float start = early ? 4.19 + aMeta.x * 1.05 : 4.19 + aMeta.x * 0.65;
      float release = smoothstep(start, start + (early ? 1.80 : 0.98), uPhase);
      vec3 dir = normalize(aBud);
      float wave = sin(uPhase * 4.0 + aMeta.w * 6.2831853);
      float angle = release * (0.5 + wave * 0.28);
      float c = cos(angle), s = sin(angle);
      p = mix(aBud, position, grow);
      vec3 pivot = dir * length(aBud) * 4.0;
      p.xy = pivot.xy + mat2(c, s, -s, c) * (p.xy - pivot.xy);
      p += release * (dir * 0.46 + vec3(0.85 + aMeta.w, 0.42 + wave * 0.12, 0.3 * wave));
      partAlpha = grow * (1.0 - smoothstep(0.74, 1.0, release));
      petalLight = aMeta.z > 0.0 ? aMeta.z : 1.0;
      // 飞散的种子离群后点会显得稀，略微放大让每一颗都读得出来。
      sizeBloom = grow * (1.0 + 0.9 * release);
    } else if (aPart > 8.5) {
      // 通用花部：形状完全由几何体决定，从花苞位置按各自的延迟展开。
      // aMeta = (展开延迟, 花苞期可见度, 亮度倍率, 保留)
      float localBloom = smoothstep(aMeta.x, min(1.0, aMeta.x + 0.62), bloom);
      p = mix(aBud, position, localBloom);
      // 展开途中略微外鼓，避免直线插值的生硬感。
      vec2 pivot = uLocalOrigin ? aPetal.yz : vec2(0.0);
      p.xy += (p.xy - pivot) * sin(localBloom * 3.1415926) * 0.08;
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

    // aPetal.x 表示从花根到瓣尖的进度。沿花轴旋转，茎、萼和叶片保持原位。
    bool crown = aPart == 0.0 || (aPart >= 5.0 && aPart <= 7.0) || aPart == 9.0 || aPart == 10.0;
    float tip = crown ? clamp(aPetal.x, 0.0, 1.0) : 0.0;
    if (crown && (uTwist != 0.0 || uWave != 0.0)) {
      vec3 origin = uLocalOrigin ? aPetal.yzw : vec3(0.0);
      vec3 q = p - origin;
      if (uUpright) q = q.xzy;
      vec2 radial = q.xy;
      float weight = tip * tip * sizeBloom;
      // 蒲公英以整颗种子为单位变形，起飞后保持小伞完整。
      if (aPart == 10.0) {
        radial = aBud.xz;
        weight = bloom * (0.5 + 0.5 * normalize(aBud).y);
      }
      float azimuth = atan(radial.y, radial.x + 0.00001);
      float wave = sin(uLobes * azimuth) * uWave * weight;
      float angle = uTwist * weight;
      float c = cos(angle), s = sin(angle);
      q.xy = mat2(c, s, -s, c) * q.xy;
      if (aPart == 10.0) q.z += wave * 0.55;
      else {
        q.xy *= 1.0 + 0.28 * wave;
        q.z += 0.38 * wave;
      }
      p = origin + (uUpright ? q.xzy : q);
    }

    float seed = aSeed * 6.2831853;
    if (aPart > 9.5 && aPart < 10.5) {
      // 同一把小伞共享扰动，保持冠毛和瘦果之间的距离。
      seed = aMeta.w * 6.2831853;
      p += vec3(sin(uPhase * 2.0 + seed), cos(uPhase * 3.0 + seed) * 0.65, sin(uPhase + seed) * 0.8) * uDrift;
    } else {
      p.x += sin(uPhase * 2.0 + seed + p.y * 1.7) * uDrift;
      p.y += cos(uPhase * 3.0 + seed * 1.7 + p.x) * uDrift * 0.65;
      p.z += sin(uPhase + seed * 2.3 + p.x * 1.4) * uDrift * 0.8;
    }

    // 同一高度共享风偏移，根部固定，叶尖额外轻摆。
    if (uStemHeight > 0.0) {
      float flex = smoothstep(-uStemHeight, 0.0, p.y);
      p.x += flex * (0.055 * sin(uPhase) + 0.022 * sin(3.0 * uPhase));
      if (aPart == 3.0) p.y += 0.035 * aPetal.x * sin(2.0 * uPhase + aPetal.y);
    }
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    if (aPart > 0.5 && aPart < 1.5) {
      // 花心从背面看被花瓣挡住一部分：只压暗、不隐藏，否则转到背面会出现空洞。
      vec3 flowerNormal = normalize(mat3(modelViewMatrix) * vec3(0.0, 0.0, 1.0));
      float facing = dot(flowerNormal, normalize(-mv.xyz));
      partAlpha *= mix(0.50, 1.0, smoothstep(-0.20, 0.60, facing));
    }
    // 细茎和枝梗在暗色远景前仍需保持连续。
    if (aPart == 2.0) petalLight *= 1.85;
    if (aPart == 3.0) petalLight *= 2.0;
    // 从上方看荷花时，花瓣下的叶片会透过点云，随视线接近花轴逐渐压暗。
    if (uPadFade > 0.0 && (aPart == 2.0 || aPart == 3.0)) {
      vec3 axis = normalize(modelViewMatrix[1].xyz);
      float overhead = dot(axis, normalize(-modelViewMatrix[3].xyz));
      partAlpha *= 1.0 - 0.94 * smoothstep(0.60, 0.93, overhead);
    }
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uPointScale * mix(0.72, 1.0, sizeBloom) / max(0.2, -mv.z), 0.7, 22.0);
    vColor = mix(aColor, uTipColor, uGradient * smoothstep(0.22, 1.0, tip)) * petalLight;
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
      uStemHeight: { value: 0 },
      uPadFade: { value: 0 },
      uTipColor: { value: new THREE.Color() },
      uGradient: { value: 0 },
      uTwist: { value: 0 },
      uWave: { value: 0 },
      uLobes: { value: 5 },
      uUpright: { value: false },
      uLocalOrigin: { value: false },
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

import * as THREE from 'three';
import { PAPER_PALETTE } from './palette';

export interface PaperShockwaveShaderOptions {
  readonly primaryColor?: string;
  readonly coreColor?: string;
  readonly inkColor?: string;
  readonly seed?: number;
  readonly rippleCount?: number;
  readonly additive?: boolean;
}

export interface PaperAirburstShaderOptions {
  readonly coreColor?: string;
  readonly midColor?: string;
  readonly outerColor?: string;
  readonly smokeColor?: string;
  readonly seed?: number;
  readonly displacement?: number;
}

export interface PaperBeamShaderOptions {
  readonly coreColor?: string;
  readonly outerColor?: string;
  readonly seed?: number;
  readonly flowSpeed?: number;
  readonly additive?: boolean;
}

export interface PaperPowerPillarShaderOptions {
  readonly primaryColor?: string;
  readonly accentColor?: string;
  readonly coreColor?: string;
  readonly seed?: number;
}

const SHOCKWAVE_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/**
 * 借鉴 00GameDevs-VFX-Library 冲击波环思路，纸艺化改写：
 * - 零外部贴图，纯 GLSL 径向双波纹 + 手绘墨线不规则轮廓 + 纸纹微噪
 * - 严格使用暖墨棕与象牙纸心色阶，杜绝纯黑 #000000
 */
const SHOCKWAVE_FRAGMENT = /* glsl */ `
uniform float uProgress;
uniform float uOpacity;
uniform float uSeed;
uniform float uRippleCount;
uniform vec3 uPrimaryColor;
uniform vec3 uCoreColor;
uniform vec3 uInkColor;
varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float ang = atan(p.y, p.x);
  // 手绘纸印波纹微抖动
  float wobble = sin(ang * 7.0 + uSeed * 6.2831) * 0.028
               + cos(ang * 13.0 - uSeed * 9.42) * 0.014;
  float radius = r + wobble * (0.45 + 0.55 * uProgress);

  float ease = 1.0 - pow(1.0 - clamp(uProgress, 0.0, 1.0), 2.4);
  float front = mix(0.14, 0.90, ease);
  float bandWidth = mix(0.22, 0.09, uProgress);

  // 主冲击波环 + 内侧回声细波纹
  float ringA = smoothstep(bandWidth, 0.0, abs(radius - front));
  float innerFront = max(0.06, front - 0.17 * (0.5 + 0.5 * uProgress));
  float ringB = smoothstep(bandWidth * 0.62, 0.0, abs(radius - innerFront)) * (uRippleCount > 1.5 ? 0.72 : 0.0);

  // 纸面手绘墨边（仅在外缘轻微勾勒，增强立体书版画层次）
  float inkRim = smoothstep(0.055, 0.0, abs(radius - (front + bandWidth * 0.52))) * 0.55;

  // 纸纹微粒破损感
  float tooth = 0.84 + 0.16 * hash21(floor(vUv * 42.0 + uSeed * 17.0));
  float energy = clamp(ringA + ringB, 0.0, 1.0);
  float coreMask = smoothstep(0.52, 0.95, ringA);

  vec3 col = mix(uPrimaryColor, uCoreColor * 1.28, coreMask);
  col = mix(col, uInkColor, clamp(inkRim * (1.0 - coreMask), 0.0, 0.65));

  float fade = (1.0 - smoothstep(0.42, 1.0, uProgress)) * smoothstep(0.0, 0.08, uProgress);
  float alpha = clamp((energy + inkRim * 0.6) * tooth * fade * uOpacity, 0.0, 1.0);
  if (alpha < 0.01) discard;

  gl_FragColor = vec4(col, alpha);
}
`;

const AIRBURST_VERTEX = /* glsl */ `
uniform float uProgress;
uniform float uSeed;
uniform float uDisplacement;
varying vec3 vNormalDir;
varying vec3 vViewDir;
varying float vNoise;

float trigNoise3(vec3 p) {
  float n = sin(p.x * 2.7 + uSeed * 5.1) * cos(p.y * 2.9 - uSeed * 3.7) * sin(p.z * 2.6 + uSeed * 4.3);
  float n2 = sin(p.x * 5.8 - p.z * 4.4 + uProgress * 6.0) * cos(p.y * 5.2 + uSeed * 7.0);
  return 0.5 + 0.34 * n + 0.16 * n2;
}

void main() {
  float n = trigNoise3(position * 2.4 + vec3(uProgress * 1.8));
  vNoise = n;
  float swell = sin(clamp(uProgress, 0.0, 1.0) * 3.14159265);
  float disp = (n - 0.38) * uDisplacement * (0.45 + 0.75 * swell);
  vec3 displaced = position + normal * disp;

  vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
  vNormalDir = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

/**
 * 借鉴 00GameDevs-VFX-Library 球形噪声火球爆裂思路，纸艺化改写：
 * - 顶点 3D 噪声鼓胀出折纸棉团层次
 * - 片元按 4 档手绘色阶映射（热白纸心 → 暖琥珀 → 朱红印泥 → 暖煤烟），随进度撕纸式溶解消散
 */
const AIRBURST_FRAGMENT = /* glsl */ `
uniform float uProgress;
uniform float uOpacity;
uniform vec3 uCoreColor;
uniform vec3 uMidColor;
uniform vec3 uOuterColor;
uniform vec3 uSmokeColor;
varying vec3 vNormalDir;
varying vec3 vViewDir;
varying float vNoise;

void main() {
  float fresnel = pow(1.0 - max(dot(normalize(vNormalDir), normalize(vViewDir)), 0.0), 1.65);
  float heat = clamp((1.0 - uProgress * 0.92) + (vNoise - 0.45) * 0.65 - fresnel * 0.32, 0.0, 1.0);

  // 撕纸式阈值溶解：后期由外向内剥落
  float dissolveThreshold = smoothstep(0.28, 0.98, uProgress);
  float coverage = vNoise * 0.72 + (1.0 - fresnel) * 0.28;
  if (coverage < dissolveThreshold) discard;

  // 4 档明快版画色阶（热心值 > 1.0 触发选择性光学暖微光）
  vec3 col = uSmokeColor;
  if (heat > 0.72) {
    col = uCoreColor * 1.32;
  } else if (heat > 0.46) {
    col = mix(uMidColor, uCoreColor * 1.15, smoothstep(0.46, 0.72, heat));
  } else if (heat > 0.22) {
    col = mix(uOuterColor, uMidColor, smoothstep(0.22, 0.46, heat));
  } else {
    col = mix(uSmokeColor, uOuterColor, smoothstep(0.05, 0.22, heat));
  }

  float edgeSoft = smoothstep(dissolveThreshold, dissolveThreshold + 0.14, coverage);
  float fade = (1.0 - smoothstep(0.68, 1.0, uProgress)) * smoothstep(0.0, 0.06, uProgress);
  float alpha = clamp(edgeSoft * fade * uOpacity, 0.0, 1.0);
  if (alpha < 0.02) discard;

  gl_FragColor = vec4(col, alpha);
}
`;

const BEAM_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/**
 * 借鉴 00GameDevs-VFX-Library 流动光束/高能弹道思路，纸艺化改写：
 * - 沿弹道轴向高速滚动双层脉冲条纹 + 亮纸芯 + 柔收两端
 */
const BEAM_FRAGMENT = /* glsl */ `
uniform float uProgress;
uniform float uOpacity;
uniform float uSeed;
uniform float uFlowSpeed;
uniform vec3 uCoreColor;
uniform vec3 uOuterColor;
varying vec2 vUv;

void main() {
  float across = abs(vUv.x - 0.5) * 2.0;
  float along = vUv.y;

  // 两端锥形收束，呈现高速笔触感
  float endTaper = smoothstep(0.0, 0.18, along) * smoothstep(1.0, 0.76, along);
  float streak = 0.68 + 0.32 * sin((along * 12.0 - uProgress * uFlowSpeed * 6.2831) + uSeed * 9.0);
  float streak2 = 0.75 + 0.25 * cos((along * 22.0 - uProgress * uFlowSpeed * 10.0) - uSeed * 5.0);

  float outerMask = smoothstep(1.0, 0.12, across) * endTaper;
  float coreMask = smoothstep(0.42, 0.0, across) * endTaper * streak;

  vec3 col = mix(uOuterColor, uCoreColor * 1.38, clamp(coreMask * 1.15, 0.0, 1.0));
  float alpha = clamp(outerMask * streak * streak2 * uOpacity, 0.0, 1.0);
  if (alpha < 0.02) discard;

  gl_FragColor = vec4(col, alpha);
}
`;

const POWER_PILLAR_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/**
 * CO 必杀 / Tag 共振 3D 棋盘立体升腾光柱着色器：
 * - 螺旋上升的折纸和风缎带条纹 + 顶部柔和消散 + 零纯黑暖高光
 */
const POWER_PILLAR_FRAGMENT = /* glsl */ `
uniform float uProgress;
uniform float uOpacity;
uniform float uSeed;
uniform vec3 uPrimaryColor;
uniform vec3 uAccentColor;
uniform vec3 uCoreColor;
varying vec2 vUv;

void main() {
  float spiralA = sin((vUv.x * 6.0 + vUv.y * 2.2 - uProgress * 4.8) * 6.2831 + uSeed * 6.0);
  float spiralB = cos((vUv.x * 10.0 - vUv.y * 3.1 - uProgress * 6.2) * 6.2831 - uSeed * 4.0);
  float ribbon = smoothstep(0.15, 0.88, spiralA * 0.65 + spiralB * 0.35 + 0.35);

  float vFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
  float lifeFade = smoothstep(0.0, 0.12, uProgress) * (1.0 - smoothstep(0.62, 1.0, uProgress));
  float riseClip = smoothstep(vUv.y - 0.18, vUv.y + 0.05, min(1.15, uProgress * 2.4));

  vec3 col = mix(uPrimaryColor, uAccentColor, smoothstep(0.2, 0.78, vUv.y));
  col = mix(col, uCoreColor * 1.35, smoothstep(0.72, 1.0, ribbon) * (1.0 - vUv.y * 0.45));

  float alpha = clamp((0.28 + ribbon * 0.72) * vFade * lifeFade * riseClip * uOpacity, 0.0, 1.0);
  if (alpha < 0.015) discard;

  gl_FragColor = vec4(col, alpha);
}
`;

export function createPaperShockwaveMaterial(
  options: PaperShockwaveShaderOptions = {}
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uOpacity: { value: 0.96 },
      uSeed: { value: options.seed ?? 0.37 },
      uRippleCount: { value: options.rippleCount ?? 2.0 },
      uPrimaryColor: { value: new THREE.Color(options.primaryColor ?? PAPER_PALETTE.stampRed) },
      uCoreColor: { value: new THREE.Color(options.coreColor ?? PAPER_PALETTE.stickyYellow) },
      uInkColor: { value: new THREE.Color(options.inkColor ?? PAPER_PALETTE.ink) }
    },
    vertexShader: SHOCKWAVE_VERTEX,
    fragmentShader: SHOCKWAVE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: options.additive ? THREE.AdditiveBlending : THREE.NormalBlending
  });
}

export function createPaperAirburstMaterial(
  options: PaperAirburstShaderOptions = {}
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uOpacity: { value: 0.96 },
      uSeed: { value: options.seed ?? 0.61 },
      uDisplacement: { value: options.displacement ?? 0.24 },
      uCoreColor: { value: new THREE.Color(options.coreColor ?? PAPER_PALETTE.ivory) },
      uMidColor: { value: new THREE.Color(options.midColor ?? PAPER_PALETTE.stickyYellow) },
      uOuterColor: { value: new THREE.Color(options.outerColor ?? PAPER_PALETTE.stampRed) },
      uSmokeColor: { value: new THREE.Color(options.smokeColor ?? PAPER_PALETTE.inkSoft) }
    },
    vertexShader: AIRBURST_VERTEX,
    fragmentShader: AIRBURST_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}

export function createPaperBeamMaterial(
  options: PaperBeamShaderOptions = {}
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uOpacity: { value: 0.98 },
      uSeed: { value: options.seed ?? 0.23 },
      uFlowSpeed: { value: options.flowSpeed ?? 2.4 },
      uCoreColor: { value: new THREE.Color(options.coreColor ?? PAPER_PALETTE.ivory) },
      uOuterColor: { value: new THREE.Color(options.outerColor ?? PAPER_PALETTE.stickyYellow) }
    },
    vertexShader: BEAM_VERTEX,
    fragmentShader: BEAM_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: options.additive ? THREE.AdditiveBlending : THREE.NormalBlending
  });
}

export function createPaperPowerPillarMaterial(
  options: PaperPowerPillarShaderOptions = {}
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uOpacity: { value: 0.92 },
      uSeed: { value: options.seed ?? 0.52 },
      uPrimaryColor: { value: new THREE.Color(options.primaryColor ?? PAPER_PALETTE.stampRed) },
      uAccentColor: { value: new THREE.Color(options.accentColor ?? PAPER_PALETTE.stickyYellow) },
      uCoreColor: { value: new THREE.Color(options.coreColor ?? PAPER_PALETTE.ivory) }
    },
    vertexShader: POWER_PILLAR_VERTEX,
    fragmentShader: POWER_PILLAR_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending
  });
}

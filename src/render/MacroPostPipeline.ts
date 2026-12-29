import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { computeMacroApertureParams } from './attractTour';
import { PAPER_PALETTE } from './palette';

export function isIntegratedOrLowPowerGpu(glRendererName: string): boolean {
  return /intel\(r\)\s*(uhd|hd|iris)|intel\s*(uhd|hd|iris)|radeon\(tm\)\s*graphics|vega\s*[3-9]\b|mali-g|adreno\s*\(tm\)\s*[456]\d\d|powervr/i.test(
    glRendererName
  );
}

export function detectRecommendedQualityPreset(
  glRendererName: string,
  isNarrow = false
): 'extra' | 'standard' | 'eco' {
  if (/swiftshader|llvmpipe|software/i.test(glRendererName)) {
    return 'eco';
  }
  if (isNarrow || isIntegratedOrLowPowerGpu(glRendererName)) {
    return 'standard';
  }
  return 'extra';
}

export function computeSafeMsaaSamples(
  maxSamples: number,
  isNarrowViewport: boolean,
  isSoftwareRenderer = false,
  pixelCount = 0
): number {
  if (isNarrowViewport || isSoftwareRenderer || maxSamples <= 0) {
    return 0;
  }
  if (pixelCount > 1_400_000) {
    return Math.min(2, maxSamples);
  }
  return Math.min(4, maxSamples);
}

/**
 * 依据视口物理像素预算（默认 2.35M px）裁剪实际 DPR：
 * 保留 720p / 移动端的高清锐度（最高 2.0×），同时避免 FHD/2K 在 OS 1.25×~2× 缩放下触发 4K 全屏后处理卡顿。
 */
export function computeEffectivePixelRatio(
  width: number,
  height: number,
  devicePixelRatio: number,
  maxPixelBudget = 2_350_000
): number {
  const clampedDpr = Math.max(1, Math.min(devicePixelRatio || 1, 2));
  const pixels = Math.max(1, width * height);
  const budgetRatio = Math.sqrt(maxPixelBudget / pixels);
  return Math.max(1, Math.min(clampedDpr, Math.round(budgetRatio * 100) / 100));
}

/**
 * 计算竖向微距移轴散景混合权重：屏幕中央 [0.30..0.72] 主战区保持 0 模糊（100% 锐利），
 * 仅对书页远近边缘与桌面静物施加柔和散景。
 */
export function computeTiltShiftBlurWeight(
  uvY: number,
  focusY = 0.51,
  focusHalfBand = 0.30
): number {
  const dist = Math.abs(uvY - focusY);
  if (dist <= focusHalfBand + 1e-6) {
    return 0;
  }
  const t = Math.min(1, (dist - focusHalfBand) / 0.24);
  return t * t * (3 - 2 * t);
}

/**
 * 依据摄影机线性深度计算真实光学弥散圆（CoC DoF）权重：焦点前后 focusRange 范围内 100% 清晰。
 */
export function computeDepthOfFieldWeight(
  linearDepth: number,
  focalDistance = 14.0,
  focusRange = 5.0,
  cocRamp = 6.2
): number {
  const dist = Math.abs(linearDepth - focalDistance);
  if (dist <= focusRange + 1e-6) {
    return 0;
  }
  const t = Math.min(1, (dist - focusRange) / Math.max(0.001, cocRamp));
  return t * t * (3 - 2 * t);
}

export const MACRO_TABLETOP_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tGtao: { value: null as THREE.Texture | null },
    tNormal: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    resolution: { value: new THREE.Vector2(1280, 720) },
    cameraNear: { value: 0.5 },
    cameraFar: { value: 160.0 },
    focalDistance: { value: 19.8 },
    focusDepthRange: { value: 1.68 },
    cocRamp: { value: 1.75 },
    focusY: { value: 0.51 },
    focusHalfBand: { value: 0.30 },
    maxBlurPx: { value: 6.8 },
    sharpenStrength: { value: 0.46 },
    outlineStrength: { value: 0.52 },
    vignetteStrength: { value: 0.06 },
    goboStrength: { value: 0.0 },
    goboTint: { value: 0.03 },
    aoTintColor: { value: new THREE.Color(PAPER_PALETTE.ink) },
    paperCoreColor: { value: new THREE.Color(PAPER_PALETTE.ivory) },
    aoStrength: { value: 0.38 },
    tiltShiftEnabled: { value: 1.0 },
    extraDetail: { value: 1.0 }
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,
  fragmentShader: /* glsl */ `
#include <packing>
uniform sampler2D tDiffuse;
uniform sampler2D tGtao;
uniform sampler2D tNormal;
uniform highp sampler2D tDepth;
uniform vec2 resolution;
uniform float cameraNear;
uniform float cameraFar;
uniform float focalDistance;
uniform float focusDepthRange;
uniform float cocRamp;
uniform float focusY;
uniform float focusHalfBand;
uniform float maxBlurPx;
uniform float sharpenStrength;
uniform float outlineStrength;
uniform float vignetteStrength;
uniform float goboStrength;
uniform float goboTint;
uniform vec3 aoTintColor;
uniform vec3 paperCoreColor;
uniform float aoStrength;
uniform float tiltShiftEnabled;
uniform float extraDetail;
varying vec2 vUv;

float readLinearDepth( vec2 uv ) {
  float fragCoordZ = texture2D( tDepth, uv ).x;
  return max( cameraNear, -perspectiveDepthToViewZ( fragCoordZ, cameraNear, cameraFar ) );
}

vec3 readViewNormal( vec2 uv ) {
  return normalize( texture2D( tNormal, uv ).rgb * 2.0 - 1.0 );
}

void accumBokehTap( vec2 uv, vec2 offset, mat2 rot, vec2 radius, float centerDepth, float safeRamp, inout vec4 acc, inout float wSum ) {
  vec2 u = clamp( uv + ( rot * offset ) * radius, vec2( 0.001 ), vec2( 0.999 ) );
  float d = readLinearDepth( u );
  float tapCoc = tiltShiftEnabled * smoothstep( focusDepthRange, focusDepthRange + safeRamp, abs( d - focalDistance ) );
  float w = ( d >= centerDepth - 0.12 ) ? 1.0 : clamp( tapCoc * 1.6, 0.08, 1.0 );
  acc += texture2D( tDiffuse, u ) * w;
  wSum += w;
}

void main() {
  vec2 texel = 1.0 / max( resolution, vec2( 1.0 ) );
  float centerDepth = readLinearDepth( vUv );
  float safeRamp = max( cocRamp, 0.001 );
  float coc = tiltShiftEnabled * smoothstep( focusDepthRange, focusDepthRange + safeRamp, abs( centerDepth - focalDistance ) );

  // 1) In-Focus 5-Tap Cross Unsharp Sharpen + 6-Tap Rotated Vogel Disc CoC Bokeh
  vec4 col = texture2D( tDiffuse, vUv );
  if ( coc < 0.25 ) {
    vec3 cN = texture2D( tDiffuse, vUv + vec2( 0.0, texel.y ) ).rgb;
    vec3 cS = texture2D( tDiffuse, vUv - vec2( 0.0, texel.y ) ).rgb;
    vec3 cE = texture2D( tDiffuse, vUv + vec2( texel.x, 0.0 ) ).rgb;
    vec3 cW = texture2D( tDiffuse, vUv - vec2( texel.x, 0.0 ) ).rgb;
    vec3 avgNeighbors = ( cN + cS + cE + cW ) * 0.25;
    vec3 detail = clamp( ( col.rgb - avgNeighbors ) * sharpenStrength * ( 1.0 - smoothstep( 0.0, 0.22, coc ) ), vec3( -0.09 ), vec3( 0.09 ) );
    col.rgb = max( vec3( 0.0 ), col.rgb + detail );
  }
  if ( coc > 0.02 ) {
    vec2 radius = ( coc * maxBlurPx ) * texel;
    vec4 acc = col * 1.35;
    float wSum = 1.35;
    float phi = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853;
    float bc = cos( phi );
    float bs = sin( phi );
    mat2 bRot = mat2( bc, -bs, bs, bc );
    accumBokehTap( vUv, vec2(  0.288675,  0.000000 ), bRot, radius, centerDepth, safeRamp, acc, wSum );
    accumBokehTap( vUv, vec2( -0.368684,  0.337758 ), bRot, radius, centerDepth, safeRamp, acc, wSum );
    accumBokehTap( vUv, vec2(  0.056458, -0.643023 ), bRot, radius, centerDepth, safeRamp, acc, wSum );
    accumBokehTap( vUv, vec2(  0.464652,  0.606163 ), bRot, radius, centerDepth, safeRamp, acc, wSum );
    accumBokehTap( vUv, vec2( -0.852874, -0.150353 ), bRot, radius, centerDepth, safeRamp, acc, wSum );
    accumBokehTap( vUv, vec2(  0.605903, -0.713142 ), bRot, radius, centerDepth, safeRamp, acc, wSum );
    if ( extraDetail > 0.5 ) {
      accumBokehTap( vUv, vec2( -0.184221,  0.945112 ), bRot, radius, centerDepth, safeRamp, acc, wSum );
      accumBokehTap( vUv, vec2( -0.681904, -0.692115 ), bRot, radius, centerDepth, safeRamp, acc, wSum );
    }
    vec4 bokehCol = acc / max( wSum, 0.0001 );
    col = mix( col, bokehCol, smoothstep( 0.02, 0.22, coc ) );
  }

  // 3) 干净暖羊皮纸 GTAO 接触阴影
  float ao = texture2D( tGtao, vUv ).r;
  float aoFactor = clamp( mix( 1.0, ao, aoStrength ), 0.0, 1.0 );
  vec3 warmCrevice = clamp( aoTintColor + vec3( 0.38, 0.28, 0.20 ), vec3( 0.0 ), vec3( 1.0 ) );
  col.rgb *= mix( warmCrevice, vec3( 1.0 ), aoFactor );

  // 4) Illustrated Field-Journal Linework + Convex Paper-Core Edge
  // Extra 档启用对称 4-邻域中心差分（N/S/E/W），消除单向偏移并增加折纸纸芯柔晕与冷压纸纤维微浮雕
  float focusMask = 1.0 - smoothstep( 0.10, 0.80, coc );
  if ( outlineStrength > 0.01 && focusMask > 0.02 && centerDepth < cameraFar * 0.85 ) {
    vec2 stepUv = texel * ( extraDetail > 0.5 ? 1.05 : 1.12 );
    vec3 nC = readViewNormal( vUv );
    vec3 nN = readViewNormal( vUv + vec2( 0.0, stepUv.y ) );
    vec3 nE = readViewNormal( vUv + vec2( stepUv.x, 0.0 ) );

    float dN = readLinearDepth( vUv + vec2( 0.0, stepUv.y ) );
    float dE = readLinearDepth( vUv + vec2( stepUv.x, 0.0 ) );

    float maxDepthDiff = max( abs( dN - centerDepth ), abs( dE - centerDepth ) );
    float normJump = max( 1.0 - dot( nC, nN ), 1.0 - dot( nC, nE ) );
    float curvature = ( ( nE.x - nC.x ) + ( nN.y - nC.y ) ) * 2.0;

    if ( extraDetail > 0.5 ) {
      vec3 nS = readViewNormal( vUv - vec2( 0.0, stepUv.y ) );
      vec3 nW = readViewNormal( vUv - vec2( stepUv.x, 0.0 ) );
      float dS = readLinearDepth( vUv - vec2( 0.0, stepUv.y ) );
      float dW = readLinearDepth( vUv - vec2( stepUv.x, 0.0 ) );
      maxDepthDiff = max( maxDepthDiff, max( abs( dS - centerDepth ), abs( dW - centerDepth ) ) );
      normJump = max( normJump, max( 1.0 - dot( nC, nS ), 1.0 - dot( nC, nW ) ) );
      curvature = ( ( nE.x - nW.x ) + ( nN.y - nS.y ) ) * 1.15;
    }

    float graze = clamp( abs( nC.z ), 0.24, 1.0 );
    float relDepth = maxDepthDiff / max( centerDepth * 0.018 / graze, 0.035 );
    float silLine = smoothstep( 0.65, 1.45, relDepth );

    float creaseMask = smoothstep( 0.18, 0.52, normJump ) * ( 1.0 - silLine );

    if ( curvature > 0.04 ) {
      float coreWeight = extraDetail > 0.5 ? 0.26 : 0.22;
      col.rgb = mix( col.rgb, paperCoreColor, clamp( creaseMask * coreWeight * outlineStrength * focusMask, 0.0, 0.26 ) );
    }
    float tooth = 0.80 + 0.20 * fract( sin( dot( floor( vUv * resolution * 0.85 ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
    float inkWeight = silLine * 0.44 + creaseMask * ( curvature <= 0.04 ? 0.24 : 0.0 );
    float inkAlpha = clamp( inkWeight * outlineStrength * tooth * focusMask, 0.0, 0.76 );
    vec3 penInkColor = clamp( aoTintColor + vec3( 0.032, 0.020, 0.014 ), 0.0, 1.0 );
    col.rgb = mix( col.rgb, col.rgb * 0.22 + penInkColor * 0.78, inkAlpha );

    // Extra 专属：冷压水彩纸双尺度交织纤维微浮雕（焦内克制增质感，非噪点）
    if ( extraDetail > 0.5 ) {
      vec2 paperCoord = vUv * resolution * 0.34;
      float weaveA = sin( paperCoord.x * 1.25 + paperCoord.y * 0.42 );
      float weaveB = sin( paperCoord.y * 1.18 - paperCoord.x * 0.36 );
      float toothRelief = ( weaveA * weaveB ) * 0.011 * focusMask * smoothstep( 0.22, 0.85, aoFactor );
      col.rgb = max( vec3( 0.0 ), col.rgb + vec3( toothRelief * 1.06, toothRelief * 0.98, toothRelief * 0.86 ) );
    }
  }

  // 5) Studio Gobo Vignetted Pool + Lettier Subtle Warm LUT Vibrance + Oak Vignette
  vec2 goboDelta = ( vUv - vec2( 0.44, 0.54 ) ) * vec2( 1.0, 0.88 );
  float goboEdge = smoothstep( 0.16, 0.72, length( goboDelta ) );
  float goboDir = clamp( ( vUv.x - 0.44 ) * 1.35 - ( vUv.y - 0.54 ) * 0.55, -1.0, 1.0 );
  float effectiveGobo = goboStrength + ( extraDetail > 0.5 ? 0.045 : 0.0 );
  col.rgb *= ( 1.0 - effectiveGobo * goboEdge ) * vec3( 1.0 - goboTint * 0.45 * goboDir, 1.0, 1.0 + goboTint * 0.75 * goboDir );

  float luma = dot( col.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
  col.rgb = max( vec3( 0.0 ), mix( vec3( luma ), col.rgb, 1.09 ) );

  vec2 centered = vUv - 0.5;
  float vig = clamp( dot( centered, centered ) * 1.45, 0.0, 1.0 ) * vignetteStrength;
  vec3 vigTone = mix( vec3( 1.0 ), clamp( aoTintColor + vec3( 0.28, 0.20, 0.14 ), 0.0, 1.0 ), vig );
  col.rgb *= vigTone;

  float grain = fract( sin( dot( vUv * resolution, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
  col.rgb += ( grain - 0.5 ) * 0.004;

  gl_FragColor = col;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
};

class SkipDecalGtaoPass extends GTAOPass {
  declare normalRenderTarget: THREE.WebGLRenderTarget;
  private readonly hiddenDecals: THREE.Object3D[] = [];
  public gBufferScale = 0.75;
  public aoScale = 0.4;

  override setSize(width: number, height: number): void {
    const fullW = Math.max(1, Math.floor(width));
    const fullH = Math.max(1, Math.floor(height));
    const gScale = Math.max(0.4, Math.min(1, this.gBufferScale));
    const aScale = Math.max(0.3, Math.min(0.75, this.aoScale));
    const gW = Math.max(1, Math.floor(fullW * gScale));
    const gH = Math.max(1, Math.floor(fullH * gScale));
    const aoW = Math.max(1, Math.floor(fullW * aScale));
    const aoH = Math.max(1, Math.floor(fullH * aScale));

    this.width = fullW;
    this.height = fullH;
    this.normalRenderTarget.setSize(gW, gH);
    this.gtaoRenderTarget.setSize(aoW, aoH);
    this.pdRenderTarget.setSize(aoW, aoH);

    this.gtaoMaterial.uniforms.resolution!.value.set(aoW, aoH);
    this.gtaoMaterial.uniforms.cameraProjectionMatrix!.value.copy(this.camera.projectionMatrix);
    this.gtaoMaterial.uniforms.cameraProjectionMatrixInverse!.value.copy(this.camera.projectionMatrixInverse);

    this.pdMaterial.uniforms.resolution!.value.set(aoW, aoH);
    this.pdMaterial.uniforms.cameraProjectionMatrixInverse!.value.copy(this.camera.projectionMatrixInverse);
  }

  private hideSkipGtaoSubtrees(obj: THREE.Object3D): void {
    if (!obj.visible) {
      return;
    }
    if (obj.userData?.skipGtao === true) {
      this.hiddenDecals.push(obj);
      obj.visible = false;
      return;
    }
    const children = obj.children;
    for (let i = 0; i < children.length; i++) {
      this.hideSkipGtaoSubtrees(children[i]!);
    }
  }

  override overrideVisibility(): void {
    super.overrideVisibility();
    this.hiddenDecals.length = 0;
    this.hideSkipGtaoSubtrees(this.scene);
  }

  override restoreVisibility(): void {
    super.restoreVisibility();
    for (const obj of this.hiddenDecals) {
      obj.visible = true;
    }
    this.hiddenDecals.length = 0;
  }
}

export class MacroPostPipeline {
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly gtaoPass: SkipDecalGtaoPass;
  private readonly macroPass: ShaderPass;
  private gtaoDirty = true;
  private gtaoThrottleFrames = 0;
  private gtaoSkipCounter = 0;
  private enabled: boolean;
  private width: number;
  private height: number;
  private isNarrow: boolean;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    initialEnabled = true
  ) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.isNarrow = this.width < 960;
    this.enabled = initialEnabled;

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const glRendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareRenderer = /swiftshader|llvmpipe|software/i.test(glRendererName);
    const isIntegratedGpu = isIntegratedOrLowPowerGpu(glRendererName);

    const dpr = renderer.getPixelRatio();
    const fullW = Math.max(1, Math.floor(this.width * dpr));
    const fullH = Math.max(1, Math.floor(this.height * dpr));
    const maxSamples = renderer.capabilities.isWebGL2 ? renderer.capabilities.maxSamples : 0;
    const rawSamples = computeSafeMsaaSamples(
      maxSamples,
      this.isNarrow,
      isSoftwareRenderer,
      fullW * fullH
    );
    const samples = isIntegratedGpu ? Math.min(rawSamples, 2) : rawSamples;

    // 使用 CSS 尺寸构建初始 target，再通过 setPixelRatio + setSize 统一缩放，防止 EffectComposer 二次倍率乘算
    const initialTarget = new THREE.WebGLRenderTarget(this.width, this.height, {
      samples,
      type: THREE.HalfFloatType
    });
    this.composer = new EffectComposer(renderer, initialTarget);
    this.composer.setPixelRatio(dpr);

    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.gtaoPass = new SkipDecalGtaoPass(scene, camera, fullW, fullH);
    this.gtaoPass.output = GTAOPass.OUTPUT.Off;
    this.gtaoPass.needsSwap = false;
    this.gtaoPass.blendIntensity = 0;
    this.gtaoPass.updateGtaoMaterial({
      radius: 0.28,
      distanceExponent: 1.8,
      thickness: 0.72,
      scale: 1.0,
      samples: isSoftwareRenderer ? 3 : 4
    });
    this.gtaoPass.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 5,
      rings: 1,
      samples: isSoftwareRenderer ? 3 : 4
    });
    this.composer.addPass(this.gtaoPass);

    this.macroPass = new ShaderPass(MACRO_TABLETOP_SHADER);
    this.macroPass.uniforms.tGtao!.value = this.gtaoPass.gtaoMap;
    this.macroPass.uniforms.tNormal!.value = this.gtaoPass.normalTexture;
    this.macroPass.uniforms.tDepth!.value = this.gtaoPass.depthTexture;
    this.macroPass.uniforms.cameraNear!.value = camera.near;
    this.macroPass.uniforms.cameraFar!.value = camera.far;
    this.macroPass.uniforms.tiltShiftEnabled!.value = this.isNarrow || !initialEnabled ? 0.0 : 1.0;
    this.composer.addPass(this.macroPass);

    this.setSize(this.width, this.height, this.isNarrow);
  }

  public markGtaoDirty(): void {
    this.gtaoDirty = true;
  }

  public isGtaoDirty(): boolean {
    return this.gtaoDirty;
  }

  /**
   * 相机缓慢巡礼/平移期间可将 GTAO G-Buffer 重算节流为隔帧更新（stride=2），停止时自动补满精确帧。
   */
  public setGtaoMotionStride(stride: number): void {
    const clamped = Math.max(0, Math.min(6, Math.floor(stride)));
    if (clamped === 0 && this.gtaoThrottleFrames > 0) {
      this.gtaoDirty = true;
      this.gtaoSkipCounter = 0;
    }
    this.gtaoThrottleFrames = clamped;
  }

  public setGBufferScale(scale: number, aoScale?: number): void {
    const clamped = Math.max(0.4, Math.min(1, scale));
    const clampedAo = aoScale !== undefined ? Math.max(0.3, Math.min(0.75, aoScale)) : this.gtaoPass.aoScale;
    if (
      Math.abs(this.gtaoPass.gBufferScale - clamped) > 0.01 ||
      Math.abs(this.gtaoPass.aoScale - clampedAo) > 0.01
    ) {
      this.gtaoPass.gBufferScale = clamped;
      this.gtaoPass.aoScale = clampedAo;
      this.setSize(this.width, this.height, this.isNarrow);
    }
  }

  public setExtraDetail(isExtra: boolean): void {
    const nextVal = isExtra ? 1.0 : 0.0;
    if (this.macroPass.uniforms.extraDetail!.value !== nextVal) {
      this.macroPass.uniforms.extraDetail!.value = nextVal;
    }
    this.gtaoPass.updateGtaoMaterial({
      samples: isExtra ? 8 : 4
    });
    this.gtaoPass.updatePdMaterial({
      rings: isExtra ? 2 : 1,
      samples: isExtra ? 6 : 4
    });
    this.gtaoDirty = true;
  }

  public updateFocus(
    focalDistance: number,
    zoom: number,
    cameraNear: number,
    cameraFar: number,
    attractWeight = 0
  ): void {
    const { focusDepthRange, cocRamp, maxBlurPx } = computeMacroApertureParams(zoom, attractWeight);
    // 焦距与散景参数仅作用于 macroPass 后处理，不改变 G-Buffer 法线/深度，绝不应触发昂贵的 GTAO 重绘
    this.macroPass.uniforms.focalDistance!.value = focalDistance;
    this.macroPass.uniforms.focusDepthRange!.value = focusDepthRange;
    this.macroPass.uniforms.cocRamp!.value = cocRamp;
    this.macroPass.uniforms.maxBlurPx!.value = maxBlurPx;
    this.macroPass.uniforms.cameraNear!.value = cameraNear;
    this.macroPass.uniforms.cameraFar!.value = cameraFar;
  }

  public setEnabled(enabled: boolean): void {
    if (enabled && !this.enabled) {
      this.gtaoDirty = true;
    }
    this.enabled = enabled;
    this.macroPass.uniforms.tiltShiftEnabled!.value = enabled && !this.isNarrow ? 1.0 : 0.0;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setSize(width: number, height: number, isNarrowViewport = width < 960): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.isNarrow = isNarrowViewport;
    this.gtaoDirty = true;
    const dpr = this.renderer.getPixelRatio();
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(this.width, this.height);
    this.macroPass.uniforms.resolution!.value.set(this.width * dpr, this.height * dpr);
    this.macroPass.uniforms.tiltShiftEnabled!.value = this.enabled && !this.isNarrow ? 1.0 : 0.0;
  }

  public render(dt?: number): void {
    if (!this.enabled) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    let runGtao = this.gtaoDirty;
    if (runGtao && this.gtaoThrottleFrames > 1) {
      if (this.gtaoSkipCounter > 0) {
        runGtao = false;
        this.gtaoSkipCounter -= 1;
      } else {
        this.gtaoSkipCounter = this.gtaoThrottleFrames - 1;
      }
    }
    this.gtaoPass.enabled = runGtao;
    if (runGtao) {
      this.gtaoPass.gtaoMaterial.uniforms.cameraProjectionMatrix!.value.copy(this.camera.projectionMatrix);
      this.gtaoPass.gtaoMaterial.uniforms.cameraProjectionMatrixInverse!.value.copy(
        this.camera.projectionMatrixInverse
      );
      this.gtaoPass.pdMaterial.uniforms.cameraProjectionMatrixInverse!.value.copy(
        this.camera.projectionMatrixInverse
      );
      this.gtaoDirty = false;
    }
    this.composer.render(dt);
  }

  public dispose(): void {
    this.composer.dispose();
    this.gtaoPass.dispose();
    this.gtaoPass.gtaoMaterial.dispose();
    this.gtaoPass.blendMaterial.dispose();
    this.macroPass.dispose();
  }
}

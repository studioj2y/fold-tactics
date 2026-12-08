import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { computeMacroApertureParams } from './attractTour';
import { PAPER_PALETTE } from './palette';

export function computeSafeMsaaSamples(
  maxSamples: number,
  isNarrowViewport: boolean,
  isSoftwareRenderer = false
): number {
  if (isNarrowViewport || isSoftwareRenderer || maxSamples <= 0) {
    return 0;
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
    tiltShiftEnabled: { value: 1.0 }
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
varying vec2 vUv;

float readLinearDepth( vec2 uv ) {
  float fragCoordZ = texture2D( tDepth, uv ).x;
  return max( cameraNear, -perspectiveDepthToViewZ( fragCoordZ, cameraNear, cameraFar ) );
}

vec3 readViewNormal( vec2 uv ) {
  return normalize( texture2D( tNormal, uv ).rgb * 2.0 - 1.0 );
}

void main() {
  vec2 texel = 1.0 / max( resolution, vec2( 1.0 ) );
  float centerDepth = readLinearDepth( vUv );
  float safeRamp = max( cocRamp, 0.001 );
  float coc = tiltShiftEnabled * smoothstep( focusDepthRange, focusDepthRange + safeRamp, abs( centerDepth - focalDistance ) );

  // 1) Lettier In-Focus 9-Tap Unsharp Sharpen + 12-Tap 2-Ring Hexagonal CoC Bokeh (smooth blend over coc in [0.014, 0.22])
  vec4 col = texture2D( tDiffuse, vUv );
  if ( coc < 0.25 ) {
    vec3 cN = texture2D( tDiffuse, vUv + vec2( 0.0, texel.y ) ).rgb;
    vec3 cS = texture2D( tDiffuse, vUv - vec2( 0.0, texel.y ) ).rgb;
    vec3 cE = texture2D( tDiffuse, vUv + vec2( texel.x, 0.0 ) ).rgb;
    vec3 cW = texture2D( tDiffuse, vUv - vec2( texel.x, 0.0 ) ).rgb;
    vec3 cNE = texture2D( tDiffuse, vUv + vec2( texel.x, texel.y ) ).rgb;
    vec3 cNW = texture2D( tDiffuse, vUv + vec2( -texel.x, texel.y ) ).rgb;
    vec3 cSE = texture2D( tDiffuse, vUv + vec2( texel.x, -texel.y ) ).rgb;
    vec3 cSW = texture2D( tDiffuse, vUv + vec2( -texel.x, -texel.y ) ).rgb;
    vec3 avgNeighbors = ( cN + cS + cE + cW ) * 0.18 + ( cNE + cNW + cSE + cSW ) * 0.07;
    vec3 detail = clamp( ( col.rgb - avgNeighbors ) * sharpenStrength * ( 1.0 - smoothstep( 0.0, 0.22, coc ) ), vec3( -0.09 ), vec3( 0.09 ) );
    col.rgb = max( vec3( 0.0 ), col.rgb + detail );
  }
  if ( coc > 0.014 ) {
    vec2 radius = ( coc * maxBlurPx ) * texel;
    vec4 acc = col * 1.4;
    float wSum = 1.4;
    for ( int i = 0; i < 6; i++ ) {
      float a1 = float( i ) * 1.04719755;
      float a2 = a1 + 0.52359878;
      vec2 u1 = clamp( vUv + vec2( cos( a1 ), sin( a1 ) ) * ( radius * 0.52 ), vec2( 0.001 ), vec2( 0.999 ) );
      vec2 u2 = clamp( vUv + vec2( cos( a2 ), sin( a2 ) ) * radius, vec2( 0.001 ), vec2( 0.999 ) );

      float d1 = readLinearDepth( u1 );
      float coc1 = tiltShiftEnabled * smoothstep( focusDepthRange, focusDepthRange + safeRamp, abs( d1 - focalDistance ) );
      float w1 = ( d1 >= centerDepth - 0.12 ) ? 1.0 : clamp( coc1 * 1.6, 0.08, 1.0 );
      acc += texture2D( tDiffuse, u1 ) * w1;
      wSum += w1;

      float d2 = readLinearDepth( u2 );
      float coc2 = tiltShiftEnabled * smoothstep( focusDepthRange, focusDepthRange + safeRamp, abs( d2 - focalDistance ) );
      float w2 = ( d2 >= centerDepth - 0.12 ) ? 1.0 : clamp( coc2 * 1.6, 0.08, 1.0 );
      acc += texture2D( tDiffuse, u2 ) * w2;
      wSum += w2;
    }
    vec4 bokehCol = acc / max( wSum, 0.0001 );
    col = mix( col, bokehCol, smoothstep( 0.014, 0.22, coc ) );
  }

  // 3) 干净暖羊皮纸 GTAO 接触阴影
  float ao = texture2D( tGtao, vUv ).r;
  float aoFactor = clamp( mix( 1.0, ao, aoStrength ), 0.0, 1.0 );
  vec3 warmCrevice = clamp( aoTintColor + vec3( 0.38, 0.28, 0.20 ), vec3( 0.0 ), vec3( 1.0 ) );
  col.rgb *= mix( warmCrevice, vec3( 1.0 ), aoFactor );

  // 4) Option B Illustrated Field-Journal Linework + Convex Paper-Core Edge (Lettier G-Buffer)
  if ( outlineStrength > 0.01 && centerDepth < cameraFar * 0.85 ) {
    vec2 stepUv = texel * 1.05;
    vec3 nC = readViewNormal( vUv );
    vec3 nN = readViewNormal( vUv + vec2( 0.0, stepUv.y ) );
    vec3 nS = readViewNormal( vUv - vec2( 0.0, stepUv.y ) );
    vec3 nE = readViewNormal( vUv + vec2( stepUv.x, 0.0 ) );
    vec3 nW = readViewNormal( vUv - vec2( stepUv.x, 0.0 ) );

    float dN = readLinearDepth( vUv + vec2( 0.0, stepUv.y ) );
    float dS = readLinearDepth( vUv - vec2( 0.0, stepUv.y ) );
    float dE = readLinearDepth( vUv + vec2( stepUv.x, 0.0 ) );
    float dW = readLinearDepth( vUv - vec2( stepUv.x, 0.0 ) );

    float maxDepthDiff = max( max( abs( dN - centerDepth ), abs( dS - centerDepth ) ), max( abs( dE - centerDepth ), abs( dW - centerDepth ) ) );
    float graze = clamp( abs( nC.z ), 0.24, 1.0 );
    float relDepth = maxDepthDiff / max( centerDepth * 0.018 / graze, 0.035 );
    float silLine = smoothstep( 0.65, 1.45, relDepth );

    float normJump = max( max( 1.0 - dot( nC, nN ), 1.0 - dot( nC, nS ) ), max( 1.0 - dot( nC, nE ), 1.0 - dot( nC, nW ) ) );
    float creaseMask = smoothstep( 0.18, 0.52, normJump ) * ( 1.0 - silLine );
    float curvature = ( nE.x - nW.x ) + ( nN.y - nS.y );

    float focusMask = 1.0 - coc * 0.72;
    if ( curvature > 0.04 ) {
      col.rgb = mix( col.rgb, paperCoreColor, clamp( creaseMask * 0.22 * outlineStrength * focusMask, 0.0, 0.22 ) );
    }
    float tooth = 0.80 + 0.20 * fract( sin( dot( floor( vUv * resolution * 0.85 ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
    float inkWeight = silLine * 0.44 + creaseMask * ( curvature <= 0.04 ? 0.24 : 0.0 );
    float inkAlpha = clamp( inkWeight * outlineStrength * tooth * focusMask, 0.0, 0.76 );
    vec3 penInkColor = clamp( aoTintColor + vec3( 0.032, 0.020, 0.014 ), 0.0, 1.0 );
    col.rgb = mix( col.rgb, col.rgb * 0.22 + penInkColor * 0.78, inkAlpha );
  }

  // 5) Studio Gobo Vignetted Pool + Lettier Subtle Warm LUT Vibrance + Oak Vignette
  vec2 goboDelta = ( vUv - vec2( 0.44, 0.54 ) ) * vec2( 1.0, 0.88 );
  float goboEdge = smoothstep( 0.16, 0.72, length( goboDelta ) );
  float goboDir = clamp( ( vUv.x - 0.44 ) * 1.35 - ( vUv.y - 0.54 ) * 0.55, -1.0, 1.0 );
  col.rgb *= ( 1.0 - goboStrength * goboEdge ) * vec3( 1.0 - goboTint * 0.45 * goboDir, 1.0, 1.0 + goboTint * 0.75 * goboDir );

  float luma = dot( col.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
  col.rgb = max( vec3( 0.0 ), mix( vec3( luma ), col.rgb, 1.09 ) );

  vec2 centered = vUv - 0.5;
  float vig = clamp( dot( centered, centered ) * 1.45, 0.0, 1.0 ) * vignetteStrength;
  vec3 vigTone = mix( vec3( 1.0 ), clamp( aoTintColor + vec3( 0.28, 0.20, 0.14 ), 0.0, 1.0 ), vig );
  col.rgb *= vigTone;

  float grain = fract( sin( dot( vUv * resolution, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
  col.rgb += ( grain - 0.5 ) * 0.004;

  gl_FragColor = col;
}`
};

class SkipDecalGtaoPass extends GTAOPass {
  declare normalRenderTarget: THREE.WebGLRenderTarget;
  private readonly hiddenDecals: THREE.Object3D[] = [];

  override setSize(width: number, height: number): void {
    const fullW = Math.max(1, Math.floor(width));
    const fullH = Math.max(1, Math.floor(height));
    const aoW = Math.max(1, Math.floor(fullW * 0.5));
    const aoH = Math.max(1, Math.floor(fullH * 0.5));

    this.width = fullW;
    this.height = fullH;
    this.normalRenderTarget.setSize(fullW, fullH);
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
  private readonly outputPass: OutputPass;
  private readonly envRenderTarget: THREE.WebGLRenderTarget;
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

    // 暖棚 RoomEnvironment IBL：为纸折背光面提供柔暖纸面漫反射 bounce
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmrem.dispose();
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.25;

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const glRendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareRenderer = /swiftshader|llvmpipe|software/i.test(glRendererName);

    const maxSamples = renderer.capabilities.isWebGL2 ? renderer.capabilities.maxSamples : 0;
    const samples = computeSafeMsaaSamples(maxSamples, this.isNarrow, isSoftwareRenderer);
    const dpr = renderer.getPixelRatio();

    // 使用 CSS 尺寸构建初始 target，再通过 setPixelRatio + setSize 统一缩放，防止 EffectComposer 二次倍率乘算
    const initialTarget = new THREE.WebGLRenderTarget(this.width, this.height, {
      samples,
      type: THREE.HalfFloatType
    });
    this.composer = new EffectComposer(renderer, initialTarget);
    this.composer.setPixelRatio(dpr);

    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    const fullW = Math.max(1, Math.floor(this.width * dpr));
    const fullH = Math.max(1, Math.floor(this.height * dpr));
    this.gtaoPass = new SkipDecalGtaoPass(scene, camera, fullW, fullH);
    this.gtaoPass.output = GTAOPass.OUTPUT.Off;
    this.gtaoPass.needsSwap = false;
    this.gtaoPass.blendIntensity = 0;
    this.gtaoPass.updateGtaoMaterial({
      radius: 0.28,
      distanceExponent: 1.8,
      thickness: 0.72,
      scale: 1.0,
      samples: isSoftwareRenderer ? 6 : 8
    });
    this.gtaoPass.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 5,
      rings: 2,
      samples: isSoftwareRenderer ? 6 : 8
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

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.setSize(this.width, this.height, this.isNarrow);
  }

  public updateFocus(
    focalDistance: number,
    zoom: number,
    cameraNear: number,
    cameraFar: number,
    attractWeight = 0
  ): void {
    const { focusDepthRange, cocRamp, maxBlurPx } = computeMacroApertureParams(zoom, attractWeight);
    this.macroPass.uniforms.focalDistance!.value = focalDistance;
    this.macroPass.uniforms.focusDepthRange!.value = focusDepthRange;
    this.macroPass.uniforms.cocRamp!.value = cocRamp;
    this.macroPass.uniforms.maxBlurPx!.value = maxBlurPx;
    this.macroPass.uniforms.cameraNear!.value = cameraNear;
    this.macroPass.uniforms.cameraFar!.value = cameraFar;
  }

  public setEnabled(enabled: boolean): void {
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
    this.composer.render(dt);
  }

  public dispose(): void {
    this.composer.dispose();
    this.gtaoPass.dispose();
    this.gtaoPass.gtaoMaterial.dispose();
    this.gtaoPass.blendMaterial.dispose();
    this.macroPass.dispose();
    this.outputPass.dispose();
    this.envRenderTarget.dispose();
    if (this.scene.environment === this.envRenderTarget.texture) {
      this.scene.environment = null;
      this.scene.environmentIntensity = 1.0;
    }
  }
}

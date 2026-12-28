import * as THREE from 'three';
import type { Coord, WeatherType } from '../core/types';
import { hashTile } from './BoardPaperComposer';
import { getBoardWorldBounds } from './hexGeometry';
import {
  PaperPrintAtlas,
  type PaperPrintMotif,
  type PaperPrintRepeatOptions
} from './PaperPrintAtlas';
import { PAPER_PALETTE } from './palette';

export interface CardstockDisposableBucket {
  readonly geometries: THREE.BufferGeometry[];
  readonly materials: THREE.Material[];
  readonly textures: THREE.Texture[];
}

export interface PaperMaterialOptions {
  readonly flat?: boolean;
  readonly roughness?: number;
  readonly side?: THREE.Side;
  readonly edgeStrength?: number;
  readonly grainScale?: number;
  readonly metalness?: number;
  readonly rimStrength?: number;
  readonly fogImmune?: boolean;
  readonly readyPulse?: boolean;
  readonly map?: THREE.Texture | null;
  readonly motif?: PaperPrintMotif;
  readonly repeatX?: number;
  readonly repeatY?: number;
  readonly translucency?: number;
  readonly toneJitter?: number;
}

export interface VertexCreviceAoOptions {
  readonly bottomY?: number;
  readonly topY?: number;
  readonly minAo?: number;
  readonly concaveBias?: number;
  readonly toneJitter?: number;
}

/**
 * 生成确定性双频冷压棉浆纤维纹理（纯 DataTexture，零 DOM / Math.random 依赖，供 Node 单测与三平面着色复用）。
 */
export function createCoarsePaperGrainTexture(
  bucket: CardstockDisposableBucket,
  size = 128
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);

  const sampleSmooth = (fx: number, fy: number, seed: number): number => {
    const ix0 = Math.floor(fx);
    const iy0 = Math.floor(fy);
    const tx = fx - ix0;
    const ty = fy - iy0;
    const u = tx * tx * (3 - 2 * tx);
    const v = ty * ty * (3 - 2 * ty);
    const x0 = ((ix0 % size) + size) % size;
    const x1 = (ix0 + 1 + size * 8) % size;
    const y0 = ((iy0 % size) + size) % size;
    const y1 = (iy0 + 1 + size * 8) % size;
    const n00 = hashTile(x0, y0, seed);
    const n10 = hashTile(x1, y0, seed);
    const n01 = hashTile(x0, y1, seed);
    const n11 = hashTile(x1, y1, seed);
    const nx0 = n00 + (n10 - n00) * u;
    const nx1 = n01 + (n11 - n01) * u;
    return nx0 + (nx1 - nx0) * v;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // 平滑双频冷压棉浆肌理（柔化逐像素白噪，避免远景杂点感）
      const coarseDimple = sampleSmooth(x * 0.18, y * 0.18, 131);
      const midFiber = sampleSmooth(x * 0.42, y * 0.34, 173);
      const fineSpeckle = sampleSmooth(x * 0.85, y * 0.85, 211);
      const fiberCross =
        Math.sin(((x + y * 0.5) / size) * Math.PI * 8 + coarseDimple * 2.1) * 0.5 + 0.5;

      const r = Math.max(0, Math.min(255, Math.round((midFiber * 0.68 + fineSpeckle * 0.32) * 255)));
      const g = Math.max(0, Math.min(255, Math.round((coarseDimple * 0.74 + fiberCross * 0.26) * 255)));
      const b = Math.max(0, Math.min(255, Math.round((fineSpeckle * 0.50 + coarseDimple * 0.50) * 255)));
      const idx = (y * size + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  bucket.textures.push(tex);
  return tex;
}

/**
 * 预计算编织棉浆微浮雕真法线贴图（3×3 Sobel 卷积，零 DOM / Math.random，含可重复网纹线与冷压凹坑）。
 */
export function createWovenCardstockNormalTexture(
  bucket: CardstockDisposableBucket,
  size = 256
): THREE.DataTexture {
  const height = new Float32Array(size * size);

  const sampleSmooth = (fx: number, fy: number, seed: number): number => {
    const ix0 = Math.floor(fx);
    const iy0 = Math.floor(fy);
    const tx = fx - ix0;
    const ty = fy - iy0;
    const u = tx * tx * (3 - 2 * tx);
    const v = ty * ty * (3 - 2 * ty);
    const x0 = ((ix0 % size) + size) % size;
    const x1 = (x0 + 1) % size;
    const y0 = ((iy0 % size) + size) % size;
    const y1 = (y0 + 1) % size;
    const n00 = hashTile(x0, y0, seed);
    const n10 = hashTile(x1, y0, seed);
    const n01 = hashTile(x0, y1, seed);
    const n11 = hashTile(x1, y1, seed);
    const nx0 = n00 + (n10 - n00) * u;
    const nx1 = n01 + (n11 - n01) * u;
    return nx0 + (nx1 - nx0) * v;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const coarseDimple = sampleSmooth(x * 0.20, y * 0.20, 131);
      const midFiber = sampleSmooth(x * 0.52, y * 0.36, 173);
      const weave =
        0.16 *
        (Math.sin((x / size) * Math.PI * 36 + coarseDimple * 1.5) +
          Math.sin((y / size) * Math.PI * 36 + midFiber * 1.5));
      height[y * size + x] = 0.52 * coarseDimple + 0.32 * midFiber + weave;
    }
  }

  const at = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx]!;
  };

  const data = new Uint8Array(size * size * 4);
  const strength = 0.60;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const tc = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const ml = at(x - 1, y);
      const mr = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const bc = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const gx = tr + 2 * mr + br - (tl + 2 * ml + bl);
      const gy = bl + 2 * bc + br - (tl + 2 * tc + tr);
      const nx = -gx * strength;
      const ny = -gy * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round((nx * invLen * 0.5 + 0.5) * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * invLen * 0.5 + 0.5) * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * invLen * 0.5 + 0.5) * 255)));
      data[idx + 3] = Math.max(0, Math.min(255, Math.round(Math.max(0, Math.min(1, height[y * size + x]!)) * 255)));
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  bucket.textures.push(tex);
  return tex;
}

/**
 * 为几何体写入预烘焙暖棕 (#3A2A1E 偏向) 顶点折痕环境光遮蔽权重，绝不使用纯黑。
 */
export function applyVertexCreviceAO<T extends THREE.BufferGeometry>(
  geo: T,
  opts: VertexCreviceAoOptions = {}
): T {
  const pos = geo.getAttribute('position');
  if (!pos) return geo;

  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  const normalAttr = geo.getAttribute('normal');

  if (!geo.boundingBox) {
    geo.computeBoundingBox();
  }
  const bottomY = opts.bottomY ?? geo.boundingBox?.min.y ?? 0;
  const topY = opts.topY ?? geo.boundingBox?.max.y ?? bottomY + 1;
  const spanY = Math.max(0.001, topY - bottomY);
  const minAo = Math.max(0.55, Math.min(0.98, opts.minAo ?? 0.76));
  const concaveBias = opts.concaveBias ?? 0.08;
  const rawJitter = opts.toneJitter ?? 0;
  const hasJitter = Math.abs(rawJitter) > 1e-4;
  const clampedJitter = Math.max(-0.15, Math.min(0.15, rawJitter));
  const k = 1 + clampedJitter;
  const tintR = hasJitter ? k * (1 + (k - 1) * 0.35) : 1;
  const tintG = hasJitter ? k : 1;
  const tintB = hasJitter ? k * (1 - (k - 1) * 0.5) : 1;

  const count = pos.count;
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const y = pos.getY(i);
    const hRatio = Math.max(0, Math.min(1, (y - bottomY) / spanY));
    const smoothH = hRatio * hRatio * (3 - 2 * hRatio);
    const ny = normalAttr ? normalAttr.getY(i) : 0;
    const slopePenalty = ny < 0 ? Math.min(1, -ny) * concaveBias : ny > 0.75 ? -0.025 : 0;
    const t = Math.max(0, Math.min(1, smoothH - slopePenalty));

    // 底部折角偏向暖墨棕 (#3A2A1E -> 红高于绿高于蓝)，绝无纯黑/冷灰
    const rLow = Math.min(0.99, minAo + 0.035);
    const gLow = minAo;
    const bLow = Math.max(0.45, minAo - 0.045);

    let r = rLow + (1 - rLow) * t;
    let g = gLow + (1 - gLow) * t;
    let b = bLow + (1 - bLow) * t;
    if (hasJitter) {
      r = Math.max(0.01, Math.min(1, r * tintR));
      g = Math.max(0.01, Math.min(1, g * tintG));
      b = Math.max(0.01, Math.min(1, b * tintB));
    }

    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

export function ensurePaperGeometryAO<T extends THREE.BufferGeometry>(geo: T): T {
  if (!geo.getAttribute('color')) {
    applyVertexCreviceAO(geo);
  }
  return geo;
}

function createContactAoDataTexture(bucket: CardstockDisposableBucket, size = 64): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) * 0.5;
  // #3A2A1E -> (58, 42, 30)
  const inkR = 58;
  const inkG = 42;
  const inkB = 30;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const dist = Math.min(1, Math.hypot(dx, dy));
      // 双阶暖墨棕接触软影：内核心紧实咬边 (<= 0.48) + 外圈柔和弥散 (38% 权重)
      const inner = Math.max(0, 1 - dist / 0.52);
      const outer = Math.max(0, 1 - dist);
      const alpha = Math.min(1, inner * inner * 0.52 + outer * outer * 0.36);
      const idx = (y * size + x) * 4;
      data[idx] = inkR;
      data[idx + 1] = inkG;
      data[idx + 2] = inkB;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  bucket.textures.push(tex);
  return tex;
}

interface PaperWeatherLightPreset {
  readonly wrap: number;
  readonly leakHex: string;
  readonly trans: number;
  readonly transTintHex: string;
  readonly shadowTintHex: string;
  readonly highlightTintHex: string;
  readonly hueShift: number;
}

const PAPER_WEATHER_LIGHT_PRESETS: Record<WeatherType, PaperWeatherLightPreset> = {
  clear: {
    wrap: 0.28,
    leakHex: '#cf9e6e',
    trans: 1.25,
    transTintHex: '#ffd49e',
    shadowTintHex: '#e4eff5',
    highlightTintHex: '#fff4dc',
    hueShift: 0.24
  },
  sandstorm: {
    wrap: 0.32,
    leakHex: '#9c622b',
    trans: 0.95,
    transTintHex: '#ffc27a',
    shadowTintHex: '#dfd8e3',
    highlightTintHex: '#ffe8bd',
    hueShift: 0.26
  },
  acid_rain: {
    wrap: 0.34,
    leakHex: '#6a7d72',
    trans: 0.72,
    transTintHex: '#c4dfd4',
    shadowTintHex: '#d2eae4',
    highlightTintHex: '#f4f7dc',
    hueShift: 0.30
  },
  thunderstorm: {
    wrap: 0.38,
    leakHex: '#5a6c8c',
    trans: 0.58,
    transTintHex: '#9eb9df',
    shadowTintHex: '#cbdcf2',
    highlightTintHex: '#eef0ff',
    hueShift: 0.34
  },
  smog: {
    wrap: 0.35,
    leakHex: '#7a6674',
    trans: 0.68,
    transTintHex: '#d4b0a2',
    shadowTintHex: '#dad2e6',
    highlightTintHex: '#fce4cc',
    hueShift: 0.28
  },
  blizzard: {
    wrap: 0.36,
    leakHex: '#7f8eab',
    trans: 0.78,
    transTintHex: '#d8e6fa',
    shadowTintHex: '#d6e7fa',
    highlightTintHex: '#fff9ed',
    hueShift: 0.30
  }
};

export class CardstockMaterialLibrary {
  private readonly cache = new Map<string, THREE.MeshLambertMaterial>();
  private metalWireMat: THREE.MeshStandardMaterial | null = null;
  private printAtlas: PaperPrintAtlas | null = null;
  private readonly grainTex: THREE.DataTexture;
  private readonly normalTex: THREE.DataTexture;
  private readonly contactAoTex: THREE.DataTexture;
  private readonly sharedCameraPosUniform = { value: new THREE.Vector3(0, 10, 10) };
  private readonly sharedCoreColorUniform = { value: new THREE.Color(PAPER_PALETTE.ivory) };
  private readonly sharedKeyDirUniform = { value: new THREE.Vector3(-10.5, 11.2, 6.2).normalize() };
  private readonly sharedPaperWrap = { value: 0.28 };
  private readonly sharedPaperLeak = { value: new THREE.Color('#cf9e6e') };
  private readonly sharedPaperTrans = { value: 1.25 };
  private readonly sharedPaperTransTint = { value: new THREE.Color('#ffd49e') };
  private readonly sharedPaperShadowTint = { value: new THREE.Color('#e4eff5') };
  private readonly sharedPaperHighlightTint = { value: new THREE.Color('#fff4dc') };
  private readonly sharedPaperHueShift = { value: 0.24 };
  private readonly sharedLanternPos = {
    value: [
      new THREE.Vector4(0, -10, 0, 0),
      new THREE.Vector4(0, -10, 0, 0),
      new THREE.Vector4(0, -10, 0, 0)
    ]
  };
  private readonly sharedLanternColor = { value: new THREE.Color(PAPER_PALETTE.lanternWarm) };
  private readonly sharedLanternIntensity = { value: 0.0 };
  private readonly moodScratchColor = new THREE.Color();
  private defaultFogImmune = false;
  private defaultReadyPulse = false;
  private readonly sharedReadyPulseUniform = { value: 0 };
  private readonly sharedFogActiveUniform = { value: 0 };
  private readonly sharedFogGridUniform = { value: new THREE.Vector4(1, 1, 0, 0) };
  private fogTexCols = 1;
  private fogTexRows = 1;
  private fogMaskTex: THREE.DataTexture;
  private readonly sharedFogMaskTexUniform: { value: THREE.DataTexture };
  private readonly sharedFogKraftDark = { value: new THREE.Color(PAPER_PALETTE.kraftDeep) };
  private readonly sharedFogKraftMid = { value: new THREE.Color(PAPER_PALETTE.deskWood) };
  private readonly sharedFogKraftLight = { value: new THREE.Color(PAPER_PALETTE.ivory) };
  private readonly sharedFogInkColor = { value: new THREE.Color(PAPER_PALETTE.ink) };

  constructor(private readonly bucket: CardstockDisposableBucket) {
    this.grainTex = createCoarsePaperGrainTexture(bucket, 128);
    this.normalTex = createWovenCardstockNormalTexture(bucket, 256);
    this.contactAoTex = createContactAoDataTexture(bucket, 64);
    this.fogMaskTex = this.allocateFogMaskTexture(1, 1);
    this.sharedFogMaskTexUniform = { value: this.fogMaskTex };
  }

  private allocateFogMaskTexture(cols: number, rows: number): THREE.DataTexture {
    const data = new Uint8Array(cols * rows * 4);
    const tex = new THREE.DataTexture(data, cols, rows, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.flipY = false;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.bucket.textures.push(tex);
    return tex;
  }

  public setDefaultFogImmune(immune: boolean): void {
    this.defaultFogImmune = immune;
  }

  public setDefaultReadyPulse(pulse: boolean): void {
    this.defaultReadyPulse = pulse;
  }

  public updateReadyPulse(pulse01: number): void {
    this.sharedReadyPulseUniform.value = Math.max(0, Math.min(1, pulse01));
  }

  /**
   * 同步更新世界空间迷雾六角格遮罩纹理，使地砖与山林建筑 3D 模型共同响应战情手稿排线着色。
   */
  public updateFogMask(cols: number, rows: number, fogCoords: ReadonlyArray<Coord>): void {
    if (cols <= 0 || rows <= 0 || fogCoords.length === 0) {
      this.sharedFogActiveUniform.value = 0;
      return;
    }
    if (cols !== this.fogTexCols || rows !== this.fogTexRows) {
      this.fogTexCols = cols;
      this.fogTexRows = rows;
      this.fogMaskTex = this.allocateFogMaskTexture(cols, rows);
      this.sharedFogMaskTexUniform.value = this.fogMaskTex;
    }
    const data = this.fogMaskTex.image.data as Uint8Array;
    data.fill(0);
    for (const c of fogCoords) {
      if (c.x < 0 || c.x >= cols || c.y < 0 || c.y >= rows) continue;
      const idx = (c.y * cols + c.x) * 4;
      data[idx] = 255;
      data[idx + 3] = 255;
    }
    this.fogMaskTex.needsUpdate = true;
    const { xOffset, zOffset } = getBoardWorldBounds(cols, rows);
    this.sharedFogGridUniform.value.set(cols, rows, xOffset, zOffset);
    this.sharedFogActiveUniform.value = 1;
  }

  public updateCameraPos(worldPos: THREE.Vector3): void {
    this.sharedCameraPosUniform.value.copy(worldPos);
  }

  public updateKeyDirection(dir: THREE.Vector3): void {
    if (dir.lengthSq() > 1e-6) {
      this.sharedKeyDirUniform.value.copy(dir).normalize();
    }
  }

  public updateLanternAnchors(
    anchors: ReadonlyArray<{ readonly x: number; readonly y: number; readonly z: number }>
  ): void {
    const slots = this.sharedLanternPos.value;
    for (let i = 0; i < slots.length; i++) {
      const a = anchors[i];
      if (a) {
        slots[i]!.set(a.x, a.y, a.z, 1);
      } else {
        slots[i]!.set(0, -10, 0, 0);
      }
    }
  }

  public updateLanternIntensity(intensity: number): void {
    this.sharedLanternIntensity.value = Math.max(0, intensity);
  }

  public updateWeatherMood(weather: WeatherType, alpha = 1): void {
    const preset = PAPER_WEATHER_LIGHT_PRESETS[weather];
    const t = Math.max(0, Math.min(1, alpha));
    if (t >= 0.999) {
      this.sharedPaperWrap.value = preset.wrap;
      this.sharedPaperLeak.value.set(preset.leakHex);
      this.sharedPaperTrans.value = preset.trans;
      this.sharedPaperTransTint.value.set(preset.transTintHex);
      this.sharedPaperShadowTint.value.set(preset.shadowTintHex);
      this.sharedPaperHighlightTint.value.set(preset.highlightTintHex);
      this.sharedPaperHueShift.value = preset.hueShift;
      return;
    }
    this.sharedPaperWrap.value += (preset.wrap - this.sharedPaperWrap.value) * t;
    this.moodScratchColor.set(preset.leakHex);
    this.sharedPaperLeak.value.lerp(this.moodScratchColor, t);
    this.sharedPaperTrans.value += (preset.trans - this.sharedPaperTrans.value) * t;
    this.moodScratchColor.set(preset.transTintHex);
    this.sharedPaperTransTint.value.lerp(this.moodScratchColor, t);
    this.moodScratchColor.set(preset.shadowTintHex);
    this.sharedPaperShadowTint.value.lerp(this.moodScratchColor, t);
    this.moodScratchColor.set(preset.highlightTintHex);
    this.sharedPaperHighlightTint.value.lerp(this.moodScratchColor, t);
    this.sharedPaperHueShift.value += (preset.hueShift - this.sharedPaperHueShift.value) * t;
  }

  public printTexture(
    motif: PaperPrintMotif,
    repeat?: PaperPrintRepeatOptions
  ): THREE.DataTexture {
    if (!this.printAtlas) {
      this.printAtlas = new PaperPrintAtlas({ bucket: this.bucket });
    }
    return this.printAtlas.get(motif, repeat);
  }

  public dispose(): void {
    this.printAtlas?.dispose();
    this.printAtlas = null;
    this.cache.clear();
    this.metalWireMat = null;
  }

  public paper(
    colorHex: string,
    opts: PaperMaterialOptions = {}
  ): THREE.MeshLambertMaterial {
    const flat = Boolean(opts.flat);
    const side = opts.side ?? THREE.FrontSide;
    const edgeStrength = opts.edgeStrength ?? 0.78;
    const grainScale = opts.grainScale ?? 1.45;
    const fogImmune = opts.fogImmune ?? this.defaultFogImmune;
    const readyPulse = opts.readyPulse ?? this.defaultReadyPulse;
    const map =
      opts.map ??
      (opts.motif
        ? this.printTexture(
            opts.motif,
            opts.repeatX !== undefined || opts.repeatY !== undefined
              ? { repeatX: opts.repeatX, repeatY: opts.repeatY }
              : undefined
          )
        : null);
    const translucency = Math.max(0, opts.translucency ?? 0);
    const rawToneJitter = Math.max(-0.15, Math.min(0.15, opts.toneJitter ?? 0));
    const jitterStep = rawToneJitter === 0 ? 0 : Math.round(rawToneJitter * 80);
    const toneJitter = jitterStep / 80;

    const key = `${colorHex}:${flat ? 1 : 0}:${side}:${edgeStrength.toFixed(2)}:${grainScale.toFixed(2)}:${fogImmune ? 1 : 0}:${readyPulse ? 1 : 0}:${map ? map.uuid : 'nomap'}:${translucency.toFixed(2)}:j${jitterStep}`;
    const hit = this.cache.get(key);
    if (hit) return hit;

    const baseColor = new THREE.Color(colorHex);
    if (toneJitter !== 0) {
      const k = 1 + toneJitter;
      baseColor.r = Math.min(1, Math.max(0.01, baseColor.r * k * (1 + (k - 1) * 0.35)));
      baseColor.g = Math.min(1, Math.max(0.01, baseColor.g * k));
      baseColor.b = Math.min(1, Math.max(0.01, baseColor.b * k * (1 - (k - 1) * 0.5)));
    }

    const mat = new THREE.MeshLambertMaterial({
      color: baseColor,
      ...(map ? { map } : {}),
      flatShading: flat,
      side,
      vertexColors: true
    });

    const qEdge = Math.round(edgeStrength * 5) / 5;
    const qGrain = Math.round(grainScale * 2) / 2;
    const qTrans = Math.round(translucency * 4) / 4;
    const paperBatchKey = `${flat ? 1 : 0}:${side}:${qEdge.toFixed(1)}:${qGrain.toFixed(1)}:${fogImmune ? 1 : 0}:${readyPulse ? 1 : 0}:${map ? map.uuid : 'nomap'}:${qTrans.toFixed(2)}`;
    mat.userData.paperBatchKey = paperBatchKey;
    mat.userData.getWhitePaperMat =
      colorHex === '#FFFFFF' && toneJitter === 0 && edgeStrength === qEdge && grainScale === qGrain && translucency === qTrans
        ? () => mat
        : () =>
            this.paper('#FFFFFF', {
              flat,
              side,
              edgeStrength: qEdge,
              grainScale: qGrain,
              fogImmune,
              readyPulse,
              map: map ?? undefined,
              translucency: qTrans,
              toneJitter: 0
            });

    mat.customProgramCacheKey = () =>
      `ironstack-cardstock-v5-${fogImmune ? 'imm' : 'fog'}${readyPulse ? '-rdy' : ''}${map ? '-map' : ''}`;

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uCardGrainTex = { value: this.grainTex };
      shader.uniforms.uCardNormalTex = { value: this.normalTex };
      shader.uniforms.uCardCameraPos = this.sharedCameraPosUniform;
      shader.uniforms.uCardCoreColor = this.sharedCoreColorUniform;
      shader.uniforms.uCardKeyDir = this.sharedKeyDirUniform;
      shader.uniforms.uCardEdgeStrength = { value: edgeStrength };
      shader.uniforms.uCardGrainScale = { value: grainScale };
      shader.uniforms.uCardTransScale = { value: translucency };
      shader.uniforms.uPaperWrap = this.sharedPaperWrap;
      shader.uniforms.uPaperLeak = this.sharedPaperLeak;
      shader.uniforms.uPaperTrans = this.sharedPaperTrans;
      shader.uniforms.uPaperTransTint = this.sharedPaperTransTint;
      shader.uniforms.uPaperShadowTint = this.sharedPaperShadowTint;
      shader.uniforms.uPaperHighlightTint = this.sharedPaperHighlightTint;
      shader.uniforms.uPaperHueShift = this.sharedPaperHueShift;
      shader.uniforms.uLanternPos = this.sharedLanternPos;
      shader.uniforms.uLanternColor = this.sharedLanternColor;
      shader.uniforms.uLanternIntensity = this.sharedLanternIntensity;
      if (readyPulse) {
        shader.uniforms.uCardReadyPulse = this.sharedReadyPulseUniform;
      }
      if (!fogImmune) {
        shader.uniforms.uFogActive = this.sharedFogActiveUniform;
        shader.uniforms.uFogGrid = this.sharedFogGridUniform;
        shader.uniforms.uFogMaskTex = this.sharedFogMaskTexUniform;
        shader.uniforms.uFogKraftDark = this.sharedFogKraftDark;
        shader.uniforms.uFogKraftMid = this.sharedFogKraftMid;
        shader.uniforms.uFogKraftLight = this.sharedFogKraftLight;
        shader.uniforms.uFogInkColor = this.sharedFogInkColor;
      }

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vCardWorldPos;
varying vec3 vCardWorldNormal;`
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
#ifdef USE_INSTANCING
vec4 cardInstPos = instanceMatrix * vec4( transformed, 1.0 );
vec3 cardInstNorm = mat3( instanceMatrix ) * objectNormal;
#else
vec4 cardInstPos = vec4( transformed, 1.0 );
vec3 cardInstNorm = objectNormal;
#endif
vec4 cardWorldPos4 = modelMatrix * cardInstPos;
vCardWorldPos = cardWorldPos4.xyz;
vCardWorldNormal = normalize( mat3( modelMatrix ) * cardInstNorm );`
        );

      const fogUniformDecls = fogImmune
        ? ''
        : `
uniform float uFogActive;
uniform vec4 uFogGrid;
uniform sampler2D uFogMaskTex;
uniform vec3 uFogKraftDark;
uniform vec3 uFogKraftMid;
uniform vec3 uFogKraftLight;
uniform vec3 uFogInkColor;`;
      const readyUniformDecl = readyPulse ? `\nuniform float uCardReadyPulse;` : '';
      const readyLightBoost = readyPulse
        ? `\nreflectedLight.directDiffuse += mix( diffuseColor.rgb, uCardCoreColor, 0.44 ) * ( uCardReadyPulse * 0.26 );`
        : '';
      const lanternLightBlock = `
if ( uLanternIntensity > 0.005 ) {
  vec3 lanternAccum = vec3( 0.0 );
  for ( int li = 0; li < 3; li++ ) {
    vec4 lSlot = uLanternPos[ li ];
    if ( lSlot.w > 0.5 ) {
      vec3 lVec = lSlot.xyz - vCardWorldPos;
      float lDistSq = dot( lVec, lVec );
      if ( lDistSq < 7.84 ) {
        float lFalloff = 1.0 - lDistSq * 0.12755102;
        float lAtt = lFalloff * lFalloff;
        vec3 lDir = lVec * inversesqrt( max( lDistSq, 0.0001 ) );
        float lWrap = clamp( ( dot( cardWNormC, lDir ) + 0.45 ) / 1.45, 0.0, 1.0 );
        lanternAccum += uLanternColor * ( lAtt * lWrap * uLanternIntensity );
      }
    }
  }
  reflectedLight.directDiffuse += lanternAccum * diffuseColor.rgb * 0.55;
}`;

      const fogColorBlock = fogImmune
        ? ''
        : `
if ( uFogActive > 0.5 ) {
  float fogUz = vCardWorldPos.z + uFogGrid.w;
  float fogUx = vCardWorldPos.x + uFogGrid.z;
  float fogFr = fogUz / 0.86602540378;
  float fogFq = fogUx - 0.5 * fogFr;
  float fogFs = -fogFq - fogFr;
  float fogRq = floor( fogFq + 0.5 );
  float fogRr = floor( fogFr + 0.5 );
  float fogRs = floor( fogFs + 0.5 );
  float fogQd = abs( fogRq - fogFq );
  float fogRd = abs( fogRr - fogFr );
  float fogSd = abs( fogRs - fogFs );
  if ( fogQd > fogRd && fogQd > fogSd ) {
    fogRq = -fogRr - fogRs;
  } else if ( fogRd > fogSd ) {
    fogRr = -fogRq - fogRs;
  }
  float fogGx = fogRq + floor( fogRr * 0.5 );
  float fogGy = fogRr;
  if ( fogGx >= -0.25 && fogGx < uFogGrid.x - 0.25 && fogGy >= -0.25 && fogGy < uFogGrid.y - 0.25 ) {
    vec2 fogUv = vec2( ( fogGx + 0.5 ) / uFogGrid.x, ( fogGy + 0.5 ) / uFogGrid.y );
    float cardFogFlag = step( 0.5, texture2D( uFogMaskTex, fogUv ).r );
    if ( cardFogFlag > 0.5 ) {
      float fogLum = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
      float fogTone = clamp( pow( max( fogLum, 0.001 ), 0.44 ), 0.0, 1.0 );
      vec3 fogDraftBase = fogTone < 0.52
        ? mix( uFogKraftDark, uFogKraftMid, fogTone / 0.52 )
        : mix( uFogKraftMid, uFogKraftLight, ( fogTone - 0.52 ) / 0.48 );
      vec3 fogPaperRgb = mix( diffuseColor.rgb, fogDraftBase, 0.90 );
      float hatchP1 = ( vCardWorldPos.x + vCardWorldPos.z + vCardWorldPos.y * 0.42 ) * 11.0;
      float hatchW1 = max( fwidth( hatchP1 ), 0.001 );
      float hatchD1 = abs( fract( hatchP1 ) - 0.5 );
      float hatchLine1 = 1.0 - smoothstep( 0.10, 0.10 + hatchW1 * 1.15, hatchD1 );
      float hatchP2 = ( vCardWorldPos.x - vCardWorldPos.z - vCardWorldPos.y * 0.36 ) * 11.0;
      float hatchW2 = max( fwidth( hatchP2 ), 0.001 );
      float hatchD2 = abs( fract( hatchP2 ) - 0.5 );
      float crossWeight = clamp( ( 0.90 - cardWNormC.y ) * 2.2 + ( 0.50 - fogTone ) * 1.4, 0.0, 1.0 );
      float hatchLine2 = ( 1.0 - smoothstep( 0.08, 0.08 + hatchW2 * 1.15, hatchD2 ) ) * crossWeight;
      float hatchLod = 1.0 - 0.60 * smoothstep( 13.0, 27.0, cardCamDist );
      float hatchInk = clamp( max( hatchLine1 * 0.58, hatchLine2 * 0.44 ) * hatchLod, 0.0, 0.65 );
      diffuseColor.rgb = mix( fogPaperRgb, uFogInkColor, hatchInk );
    }
  }
}`;

      const lambertPaperPars = `
#define LAMBERT_PAPER
varying vec3 vViewPosition;
uniform float uPaperWrap;
uniform vec3 uPaperLeak;
uniform float uPaperTrans;
uniform vec3 uPaperTransTint;
uniform vec3 uPaperShadowTint;
uniform vec3 uPaperHighlightTint;
uniform float uPaperHueShift;
uniform vec4 uLanternPos[3];
uniform vec3 uLanternColor;
uniform float uLanternIntensity;
float gPaperShadow = 1.0;
float gPaperShadowT = 1.0;
struct LambertMaterial {
  vec3 diffuseColor;
  float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  float nl = dot( geometryNormal, directLight.direction );
  float front = saturate( ( nl + uPaperWrap ) / ( 1.0 + uPaperWrap ) );
  float paperLightT = saturate( ( 0.5 * nl + 0.5 ) * mix( 0.40, 1.0, gPaperShadow ) );
  vec3 paperHueTint = paperLightT < 0.5
    ? mix( uPaperShadowTint, vec3( 1.0 ), paperLightT * 2.0 )
    : mix( vec3( 1.0 ), uPaperHighlightTint, ( paperLightT - 0.5 ) * 2.0 );
  vec3 paperHueShift = mix( vec3( 1.0 ), paperHueTint, uPaperHueShift );
  vec3 irradiance = front * directLight.color * mix( uPaperLeak, vec3( 1.0 ), gPaperShadow ) * paperHueShift;
  float back = saturate( ( - nl + 0.1 ) / 1.1 );
  irradiance += back * ( uPaperTrans * uCardTransScale ) * uPaperTransTint * directLight.color * gPaperShadowT;
  reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
  gPaperShadow = 1.0;
  gPaperShadowT = 1.0;
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  float keyBackSide = smoothstep( 0.25, -0.55, dot( normalize( vCardWorldNormal ), uCardKeyDir ) );
  vec3 indirectHueShift = mix( vec3( 1.0 ), uPaperShadowTint, keyBackSide * uPaperHueShift * 0.85 );
  reflectedLight.indirectDiffuse += irradiance * indirectHueShift * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct RE_Direct_Lambert
#define RE_IndirectDiffuse RE_IndirectDiffuse_Lambert`;

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vCardWorldPos;
varying vec3 vCardWorldNormal;
uniform sampler2D uCardGrainTex;
uniform sampler2D uCardNormalTex;
uniform vec3 uCardCameraPos;
uniform vec3 uCardCoreColor;
uniform vec3 uCardKeyDir;
uniform float uCardEdgeStrength;
uniform float uCardGrainScale;
uniform float uCardTransScale;${fogUniformDecls}${readyUniformDecl}`
        )
        .replace('#include <lights_lambert_pars_fragment>', lambertPaperPars)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
vec3 cardWNormC = normalize( vCardWorldNormal );
vec3 cardAbsN = abs( cardWNormC );
vec2 cardPlaneUv = cardAbsN.y >= cardAbsN.x && cardAbsN.y >= cardAbsN.z
  ? vCardWorldPos.xz
  : ( cardAbsN.z >= cardAbsN.x ? vCardWorldPos.xy : vCardWorldPos.zy );
vec3 cardGrainSample = texture2D( uCardGrainTex, cardPlaneUv * uCardGrainScale ).rgb;
// 柔和冷压棉纸颗粒调制度 + 仅主光受光面触发的纸芯切边微亮（上限 0.22）与背光折痕暖棕加深
float cardEdgeGrad = length( fwidth( cardWNormC ) );
float cardCamDist = distance( uCardCameraPos, vCardWorldPos );
float cardGrainFade = 1.0 - 0.45 * smoothstep( 8.0, 20.0, cardCamDist );
diffuseColor.rgb *= mix( 1.0, mix( 0.965, 1.03, cardGrainSample.b ) * mix( 0.98, 1.02, cardGrainSample.g ), cardGrainFade );
float cardNearFade = 1.0 - smoothstep( 5.5, 16.5, cardCamDist );
float cardKeyFace = dot( cardWNormC, uCardKeyDir );
float cardLitGate = smoothstep( 0.08, 0.35, cardKeyFace );
float cardCoreMask = smoothstep( 0.08, 0.42, cardEdgeGrad ) * uCardEdgeStrength * cardNearFade;
diffuseColor.rgb = mix( diffuseColor.rgb, uCardCoreColor, clamp( cardCoreMask * mix( 0.10, 0.38, cardLitGate ), 0.0, 0.38 ) );${fogColorBlock}`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
// Dominant-axis 2-tap Sobel Normal Mapping (top: xz -> X/Z, front: xy -> X/Y, side: zy -> Z/Y)
vec3 cardN1 = texture2D( uCardNormalTex, cardPlaneUv * uCardGrainScale ).xyz * 2.0 - 1.0;
vec3 cardPlanePerturb = cardAbsN.y >= cardAbsN.x && cardAbsN.y >= cardAbsN.z
  ? vec3( cardN1.x, 0.0, cardN1.y )
  : ( cardAbsN.z >= cardAbsN.x ? vec3( cardN1.x, cardN1.y, 0.0 ) : vec3( 0.0, cardN1.y, cardN1.x ) );
vec3 cardPerturbW = normalize( cardWNormC + cardPlanePerturb * 0.34 );
float cardFaceSign = gl_FrontFacing ? 1.0 : -1.0;
vec3 cardPerturbV = normalize( ( viewMatrix * vec4( cardPerturbW * cardFaceSign, 0.0 ) ).xyz );
normal = normalize( mix( normal, cardPerturbV, 0.48 ) );`
        )
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${lanternLightBlock}${readyLightBoost}`);
    };

    this.cache.set(key, mat);
    this.bucket.materials.push(mat);
    return mat;
  }

  public metalWire(): THREE.MeshStandardMaterial {
    if (this.metalWireMat) return this.metalWireMat;

    const mat = new THREE.MeshStandardMaterial({
      color: PAPER_PALETTE.clipSilver,
      roughness: 0.36,
      metalness: 0.72,
      vertexColors: false
    });
    this.metalWireMat = mat;
    this.bucket.materials.push(mat);
    return mat;
  }

  public createContactAoDecal(
    radiusX: number,
    radiusZ: number,
    opacity = 0.85,
    targetBucket: CardstockDisposableBucket = this.bucket
  ): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
    const mat = new THREE.MeshBasicMaterial({
      map: this.contactAoTex,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 2;
    mesh.userData.skipGtao = true;
    mesh.userData.batchContactDecal = true;
    mesh.userData.contactDecalOpacity = (Math.round(Math.max(0, Math.min(1, opacity)) * 20) / 20).toFixed(2);
    targetBucket.geometries.push(geo);
    targetBucket.materials.push(mat);
    return mesh;
  }
}

/**
 * 构建无内部 X 光穿透重影的 Dual-South 52% 半透明窥视克隆：
 * 1) depthPrePass 仅写入自身最近表面深度（colorWrite=false, depthWrite=true）；
 * 2) colorPass 以 THREE.EqualDepth 统一混合输出单层均匀透明度，并禁用 castShadow。
 */
export function createDualPassPeekClone(
  sourceGroup: THREE.Group,
  bucket: CardstockDisposableBucket,
  opacity = 0.52
): THREE.Group {
  const root = new THREE.Group();
  root.position.copy(sourceGroup.position);
  root.rotation.copy(sourceGroup.rotation);
  root.scale.copy(sourceGroup.scale);
  root.userData.skipGtao = true;

  // transparent: true 确保 depthPrePass 与 colorMesh 同属 transparentObjects 桶并严格遵循 renderOrder (410 -> 411)，不会提前遮挡地上 20~28 的和纸/ZOC 提示层
  const depthPreMat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    transparent: true
  });
  bucket.materials.push(depthPreMat);

  const cloneNode = (src: THREE.Object3D, dstParent: THREE.Object3D): void => {
    for (const child of src.children) {
      const asMesh = child as THREE.Mesh;
      if (asMesh.isMesh) {
        const srcMat = Array.isArray(asMesh.material) ? asMesh.material[0] : asMesh.material;
        // 透明贴花/接触影/旋转盘等跳过不透明 depth pre-pass，避免产生实体方片遮挡
        if (asMesh.userData?.skipGtao === true && srcMat?.transparent) {
          continue;
        }
        const srcPaper = srcMat as THREE.MeshLambertMaterial | THREE.MeshStandardMaterial | undefined;

        const preMesh = new THREE.Mesh(asMesh.geometry, depthPreMat);
        preMesh.position.copy(child.position);
        preMesh.rotation.copy(child.rotation);
        preMesh.scale.copy(child.scale);
        preMesh.castShadow = false;
        preMesh.receiveShadow = false;
        preMesh.renderOrder = 410;
        preMesh.userData.skipGtao = true;
        dstParent.add(preMesh);

        const peekMat = srcPaper
          ? srcPaper.clone()
          : new THREE.MeshLambertMaterial({ color: PAPER_PALETTE.cream });
        if (srcPaper) {
          peekMat.onBeforeCompile = srcPaper.onBeforeCompile;
          peekMat.customProgramCacheKey = srcPaper.customProgramCacheKey;
        }
        peekMat.transparent = true;
        peekMat.opacity = opacity;
        peekMat.depthWrite = false;
        peekMat.depthFunc = THREE.EqualDepth;
        bucket.materials.push(peekMat);

        const colorMesh = new THREE.Mesh(asMesh.geometry, peekMat);
        colorMesh.position.copy(child.position);
        colorMesh.rotation.copy(child.rotation);
        colorMesh.scale.copy(child.scale);
        colorMesh.castShadow = false;
        colorMesh.receiveShadow = true;
        colorMesh.renderOrder = 411;
        colorMesh.userData.skipGtao = true;
        dstParent.add(colorMesh);
      } else {
        const group = new THREE.Group();
        group.position.copy(child.position);
        group.rotation.copy(child.rotation);
        group.scale.copy(child.scale);
        group.userData.skipGtao = true;
        dstParent.add(group);
        cloneNode(child, group);
      }
    }
  };

  cloneNode(sourceGroup, root);
  return root;
}

import * as THREE from 'three';
import type { CardstockDisposableBucket } from './CardstockMaterial';

export const PAPER_PRINT_SIZE = 128;
export const PAPER_PRINT_MIN_CHANNEL = 18;

export const PAPER_PRINT_MOTIFS = [
  'plain_meadow',
  'forest_boughs',
  'mountain_strata',
  'roof_shingles',
  'wall_facade',
  'factory_plate',
  'armor_plate',
  'infantry_card',
  'road_cobble',
  'mud_marsh'
] as const;

export type PaperPrintMotif = (typeof PAPER_PRINT_MOTIFS)[number];

export interface PaperPrintRepeatOptions {
  readonly repeatX?: number;
  readonly repeatY?: number;
}

export interface PaperPrintAtlasOptions {
  readonly size?: number;
  readonly seed?: number;
  readonly bucket?: CardstockDisposableBucket;
}

interface MotifPalette {
  readonly base: readonly [number, number, number];
  readonly fillLight: readonly [number, number, number];
  readonly fillDark: readonly [number, number, number];
  readonly shadow: readonly [number, number, number];
  readonly lip: readonly [number, number, number];
  readonly ink: readonly [number, number, number];
}

const MOTIF_SEEDS: Record<PaperPrintMotif, number> = {
  plain_meadow: 1013,
  forest_boughs: 2027,
  mountain_strata: 3041,
  roof_shingles: 4057,
  wall_facade: 5077,
  factory_plate: 6089,
  armor_plate: 7103,
  infantry_card: 8117,
  road_cobble: 9133,
  mud_marsh: 10151
};

const DEFAULT_PALETTE: MotifPalette = {
  // Warm ivory base (~242, 238, 229 sRGB) so multiplying with material.color keeps faction/terrain hues pure
  base: [0.948, 0.933, 0.898],
  fillLight: [0.895, 0.878, 0.842],
  fillDark: [0.765, 0.742, 0.698],
  // Warm umber under-shadow (~155, 137, 118 sRGB)
  shadow: [0.608, 0.538, 0.464],
  // Lit upper cut lip (~252, 249, 242 sRGB)
  lip: [0.988, 0.978, 0.949],
  // Printed dark warm espresso ink mark (~130, 114, 98 sRGB)
  ink: [0.510, 0.448, 0.386]
};

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashInt2D(ix: number, iy: number, seed: number): number {
  let n =
    Math.imul(ix + 374761, 668265263) ^
    Math.imul(iy + 92131, 2246822519) ^
    Math.imul(seed + 17, 3266489917);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function wrapInt(v: number, period: number): number {
  const m = v % period;
  return m < 0 ? m + period : m;
}

function wrapDelta(a: number, b: number, size: number): number {
  let d = a - b;
  const half = size * 0.5;
  if (d > half) d -= size;
  else if (d < -half) d += size;
  return d;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const span = edge1 - edge0;
  if (Math.abs(span) < 1e-6) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / span);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function periodicNoise(
  x: number,
  y: number,
  size: number,
  cellsX: number,
  seed: number,
  cellsY: number = cellsX
): number {
  const gx = (x / size) * cellsX;
  const gy = (y / size) * cellsY;
  const ix0 = Math.floor(gx);
  const iy0 = Math.floor(gy);
  const fx = gx - ix0;
  const fy = gy - iy0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);

  const x0 = wrapInt(ix0, cellsX);
  const x1 = wrapInt(ix0 + 1, cellsX);
  const y0 = wrapInt(iy0, cellsY);
  const y1 = wrapInt(iy0 + 1, cellsY);

  const n00 = hashInt2D(x0, y0, seed);
  const n10 = hashInt2D(x1, y0, seed);
  const n01 = hashInt2D(x0, y1, seed);
  const n11 = hashInt2D(x1, y1, seed);

  return lerp(lerp(n00, n10, u), lerp(n01, n11, u), v);
}

function sdCircle(dx: number, dy: number, r: number): number {
  return Math.hypot(dx, dy) - r;
}

function sdRoundedBox(dx: number, dy: number, hx: number, hy: number, r: number): number {
  const qx = Math.abs(dx) - hx + r;
  const qy = Math.abs(dy) - hy + r;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { dist: number; t: number } {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const denom = bax * bax + bay * bay;
  const h = denom > 1e-6 ? clamp01((pax * bax + pay * bay) / denom) : 0;
  return {
    dist: Math.hypot(pax - bax * h, pay - bay * h),
    t: h
  };
}

class PaperCanvas {
  public readonly r: Float32Array;
  public readonly g: Float32Array;
  public readonly b: Float32Array;

  constructor(public readonly size: number, base: readonly [number, number, number]) {
    const count = size * size;
    this.r = new Float32Array(count);
    this.g = new Float32Array(count);
    this.b = new Float32Array(count);
    this.r.fill(base[0]);
    this.g.fill(base[1]);
    this.b.fill(base[2]);
  }

  public mixAt(
    idx: number,
    color: readonly [number, number, number],
    alpha: number
  ): void {
    const a = clamp01(alpha);
    if (a <= 0) return;
    this.r[idx] = lerp(this.r[idx]!, color[0], a);
    this.g[idx] = lerp(this.g[idx]!, color[1], a);
    this.b[idx] = lerp(this.b[idx]!, color[2], a);
  }

  public mulAt(idx: number, mr: number, mg: number, mb: number): void {
    this.r[idx] = this.r[idx]! * mr;
    this.g[idx] = this.g[idx]! * mg;
    this.b[idx] = this.b[idx]! * mb;
  }

  public addAt(idx: number, dr: number, dg: number, db: number): void {
    this.r[idx] = this.r[idx]! + dr;
    this.g[idx] = this.g[idx]! + dg;
    this.b[idx] = this.b[idx]! + db;
  }
}

function sampleFieldBilinear(
  field: Float32Array,
  fx: number,
  fy: number,
  size: number
): number {
  const ix0 = Math.floor(fx);
  const iy0 = Math.floor(fy);
  const tx = fx - ix0;
  const ty = fy - iy0;
  const x0 = wrapInt(ix0, size);
  const x1 = wrapInt(ix0 + 1, size);
  const y0 = wrapInt(iy0, size);
  const y1 = wrapInt(iy0 + 1, size);

  const v00 = field[y0 * size + x0]!;
  const v10 = field[y0 * size + x1]!;
  const v01 = field[y1 * size + x0]!;
  const v11 = field[y1 * size + x1]!;
  return lerp(lerp(v00, v10, tx), lerp(v01, v11, tx), ty);
}

interface EmbossOptions {
  readonly fillLight: readonly [number, number, number];
  readonly fillDark: readonly [number, number, number];
  readonly shadow: readonly [number, number, number];
  readonly lip: readonly [number, number, number];
  readonly ink?: readonly [number, number, number];
  readonly fillAlpha?: number;
  readonly shadowAlpha?: number;
  readonly shadowRadius?: number;
  readonly lipAlpha?: number;
  readonly inkAlpha?: number;
  readonly toneField?: Float32Array;
}

/**
 * Composites a signed-distance paper cutout field onto the canvas with a warm umber
 * under-shadow, two-tone gouache fill, optional cut-edge ink line, and lit upper-left lip.
 */
function compositeEmbossedSdf(
  canvas: PaperCanvas,
  distField: Float32Array,
  opts: EmbossOptions
): void {
  const size = canvas.size;
  const shadowDx = 1.55;
  const shadowDy = 1.95;
  const lipDx = 1.15;
  const lipDy = 1.35;
  const shadowRadius = opts.shadowRadius ?? 2.3;
  const shadowAlpha = opts.shadowAlpha ?? 0.62;
  const fillAlpha = opts.fillAlpha ?? 0.90;
  const lipAlpha = opts.lipAlpha ?? 0.88;
  const inkAlpha = opts.inkAlpha ?? 0.0;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const d = distField[idx]!;
      const fill = smoothstep(0.85, -0.85, d);

      const dShadow = sampleFieldBilinear(distField, x - shadowDx, y - shadowDy, size);
      const shadowMask = smoothstep(shadowRadius, -0.35, dShadow) * (1 - fill * 0.86);
      if (shadowMask > 0.001) {
        canvas.mixAt(idx, opts.shadow, shadowMask * shadowAlpha);
      }

      if (fill > 0.001) {
        const toneT = opts.toneField ? clamp01(opts.toneField[idx]!) : 0.5;
        const fr = lerp(opts.fillDark[0], opts.fillLight[0], toneT);
        const fg = lerp(opts.fillDark[1], opts.fillLight[1], toneT);
        const fb = lerp(opts.fillDark[2], opts.fillLight[2], toneT);
        canvas.mixAt(idx, [fr, fg, fb], fill * fillAlpha);

        const dLit = sampleFieldBilinear(distField, x + lipDx, y + lipDy, size);
        const lipMask = fill * smoothstep(-0.2, 1.3, dLit);
        if (lipMask > 0.001) {
          canvas.mixAt(idx, opts.lip, lipMask * lipAlpha);
        }
      }

      if (opts.ink && inkAlpha > 0.001) {
        const edgeBand = Math.exp(-Math.abs(d) * 1.65) * inkAlpha;
        if (edgeBand > 0.002) {
          canvas.mixAt(idx, opts.ink, edgeBand);
        }
      }
    }
  }
}

/**
 * Stamps wrapped tapered fibrous pulp strands and subtle speckles into the paper sheet.
 */
function applyPaperFibers(canvas: PaperCanvas, seed: number, strength = 1.0): void {
  const size = canvas.size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const cloud = periodicNoise(x, y, size, 4, seed + 11);
      const tooth = periodicNoise(x, y, size, 16, seed + 37);
      const micro = periodicNoise(x, y, size, 32, seed + 73);
      const mod =
        1.0 +
        ((cloud - 0.5) * 0.036 + (tooth - 0.5) * 0.038 + (micro - 0.5) * 0.022) * strength;
      canvas.mulAt(idx, mod, mod * (1 - 0.002 * strength), mod * (1 - 0.006 * strength));
    }
  }

  const rng = mulberry32(seed + 509);
  const strandCount = Math.round(34 * strength);
  for (let i = 0; i < strandCount; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const angle = rng() * Math.PI * 2;
    const len = 5 + rng() * 11;
    const radius = 0.55 + rng() * 0.55;
    const isDark = rng() < 0.34;
    const dx = Math.cos(angle) * len * 0.5;
    const dy = Math.sin(angle) * len * 0.5;
    const bound = Math.ceil(len * 0.5 + radius + 2);

    for (let oy = -bound; oy <= bound; oy++) {
      for (let ox = -bound; ox <= bound; ox++) {
        const px = wrapInt(Math.round(cx) + ox, size);
        const py = wrapInt(Math.round(cy) + oy, size);
        const rx = wrapDelta(px, cx, size);
        const ry = wrapDelta(py, cy, size);
        const seg = sdSegment(rx, ry, -dx, -dy, dx, dy);
        const taper = 1 - Math.abs(seg.t - 0.5) * 1.75;
        if (taper <= 0) continue;
        const w = smoothstep(radius, 0, seg.dist) * taper;
        if (w <= 0.01) continue;
        const idx = py * size + px;
        if (isDark) {
          canvas.mixAt(idx, [0.64, 0.56, 0.47], w * 0.24);
        } else {
          canvas.mixAt(idx, [0.992, 0.986, 0.968], w * 0.28);
        }
      }
    }
  }

  // Subtle pulp shive flecks
  const speckCount = Math.round(48 * strength);
  for (let i = 0; i < speckCount; i++) {
    const px = Math.floor(rng() * size);
    const py = Math.floor(rng() * size);
    const idx = py * size + px;
    const dark = rng() < 0.58;
    if (dark) {
      canvas.mixAt(idx, [0.62, 0.54, 0.45], 0.22 + rng() * 0.16);
    } else {
      canvas.mixAt(idx, [0.992, 0.986, 0.968], 0.30);
    }
  }
}

function rasterizePlainMeadow(canvas: PaperCanvas, seed: number): void {
  const size = canvas.size;
  const distField = new Float32Array(size * size);
  const toneField = new Float32Array(size * size);
  distField.fill(64);
  toneField.fill(0.5);

  // Soft meadow patch mounds (low-contrast paper collage patches)
  const rng = mulberry32(seed + 17);
  const patches = 5;
  for (let p = 0; p < patches; p++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const rx = 18 + rng() * 14;
    const ry = 14 + rng() * 10;
    const pTone = 0.55 + rng() * 0.4;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = wrapDelta(x, cx, size) / rx;
        const dy = wrapDelta(y, cy, size) / ry;
        const d = (Math.hypot(dx, dy) - 1) * Math.min(rx, ry);
        const idx = y * size + x;
        if (d < distField[idx]!) {
          distField[idx] = d;
          toneField[idx] = pTone;
        }
      }
    }
  }
  compositeEmbossedSdf(canvas, distField, {
    fillLight: [0.938, 0.928, 0.888],
    fillDark: [0.892, 0.884, 0.842],
    shadow: [0.765, 0.728, 0.668],
    lip: [0.988, 0.980, 0.952],
    fillAlpha: 0.65,
    shadowAlpha: 0.32,
    lipAlpha: 0.55,
    toneField
  });

  // Organic watercolor paper wash & scattered botanical micro-flecks (no repetitive stamped grid)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const washA = periodicNoise(x, y, size, 3, seed + 101);
      const washB = periodicNoise(x, y, size, 6, seed + 211);
      const washC = periodicNoise(x, y, size, 12, seed + 307);
      const mottling = washA * 0.52 + washB * 0.32 + washC * 0.16;
      const idx = y * size + x;
      if (mottling > 0.52) {
        canvas.mixAt(idx, [0.978, 0.968, 0.922], (mottling - 0.52) * 0.45);
      } else {
        canvas.mixAt(idx, [0.768, 0.754, 0.692], (0.52 - mottling) * 0.46);
      }
    }
  }

  // Scattered random-orientation botanical wisps & tiny gouache flecks (embossed SDF with subtle lip)
  distField.fill(64);
  toneField.fill(0.5);
  const dotField = new Float32Array(size * size);
  dotField.fill(64);

  for (let i = 0; i < 34; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const angle = rng() * Math.PI * 2;
    const len = 3.2 + rng() * 3.4;
    const dx = Math.cos(angle) * len * 0.5;
    const dy = Math.sin(angle) * len * 0.5;
    const wTone = 0.25 + rng() * 0.65;
    const bound = Math.ceil(len + 4);
    for (let oy = -bound; oy <= bound; oy++) {
      for (let ox = -bound; ox <= bound; ox++) {
        const px = wrapInt(Math.round(cx) + ox, size);
        const py = wrapInt(Math.round(cy) + oy, size);
        const rx = wrapDelta(px, cx, size);
        const ry = wrapDelta(py, cy, size);
        const seg = sdSegment(rx, ry, -dx, -dy, dx, dy);
        const d = seg.dist - (0.95 + (1 - Math.abs(seg.t - 0.5) * 1.4) * 0.55);
        const idx = py * size + px;
        if (d < distField[idx]!) {
          distField[idx] = d;
          toneField[idx] = wTone;
        }
      }
    }
  }

  compositeEmbossedSdf(canvas, distField, {
    fillLight: [0.875, 0.865, 0.812],
    fillDark: [0.742, 0.728, 0.672],
    shadow: [0.625, 0.562, 0.488],
    lip: [0.990, 0.982, 0.955],
    ink: DEFAULT_PALETTE.ink,
    fillAlpha: 0.76,
    shadowAlpha: 0.48,
    lipAlpha: 0.72,
    inkAlpha: 0.12,
    toneField
  });

  for (let i = 0; i < 32; i++) {
    const dx = rng() * size;
    const dy = rng() * size;
    const r = 1.15 + rng() * 1.05;
    const bound = Math.ceil(r + 3);
    for (let oy = -bound; oy <= bound; oy++) {
      for (let ox = -bound; ox <= bound; ox++) {
        const px = wrapInt(Math.round(dx) + ox, size);
        const py = wrapInt(Math.round(dy) + oy, size);
        const d = sdCircle(wrapDelta(px, dx, size), wrapDelta(py, dy, size), r);
        const idx = py * size + px;
        if (d < dotField[idx]!) dotField[idx] = d;
      }
    }
  }
  compositeEmbossedSdf(canvas, dotField, {
    fillLight: [0.982, 0.970, 0.925],
    fillDark: [0.935, 0.916, 0.868],
    shadow: [0.64, 0.58, 0.51],
    lip: [0.994, 0.988, 0.968],
    fillAlpha: 0.84,
    shadowAlpha: 0.45,
    lipAlpha: 0.68
  });
}

function rasterizeForestBoughs(canvas: PaperCanvas, seed: number): void {
  const size = canvas.size;
  const rows = 4;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;

  // Render staggered scalloped bough tiers from top to bottom so lower tiers overlap naturally
  for (let row = 0; row < rows; row++) {
    const distField = new Float32Array(size * size);
    const toneField = new Float32Array(size * size);
    distField.fill(64);
    toneField.fill(0.5);

    const stagger = (row % 2) * (colW * 0.5);
    const tierBaseY = (row + 0.58) * rowH;

    for (let col = 0; col < cols; col++) {
      const jitterX = (hashInt2D(col, row, seed + 19) - 0.5) * 6;
      const jitterY = (hashInt2D(col, row, seed + 43) - 0.5) * 4;
      const cx = col * colW + stagger + colW * 0.5 + jitterX;
      const cy = tierBaseY + jitterY;
      const boughTone = 0.25 + hashInt2D(col, row, seed + 83) * 0.65;

      // Chunky chevron bough fan (3 overlapping rounded lobes forming a pine bough crown)
      const lobes = [
        { ox: 0, oy: -6.5, r: 11.2 },
        { ox: -7.5, oy: 1.5, r: 9.6 },
        { ox: 7.5, oy: 1.5, r: 9.6 },
        { ox: 0, oy: 3.5, r: 10.2 }
      ];

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const rx = wrapDelta(x, cx, size);
          const ry = wrapDelta(y, cy, size);
          if (Math.abs(rx) > 22 || Math.abs(ry) > 20) continue;

          let d = 64;
          for (const lobe of lobes) {
            d = Math.min(d, sdCircle(rx - lobe.ox, ry - lobe.oy, lobe.r));
          }
          // Subtle scalloped pine needle chevron indentation along top
          const needleV = Math.sin(Math.atan2(ry + 10, rx) * 7) * 0.9;
          d += needleV * 0.45;

          const idx = y * size + x;
          if (d < distField[idx]!) {
            distField[idx] = d;
            toneField[idx] = boughTone;
          }
        }
      }
    }

    compositeEmbossedSdf(canvas, distField, {
      fillLight: [0.892, 0.884, 0.836],
      fillDark: [0.735, 0.728, 0.672],
      shadow: [0.585, 0.520, 0.448],
      lip: [0.988, 0.980, 0.952],
      ink: DEFAULT_PALETTE.ink,
      fillAlpha: 0.90,
      shadowAlpha: 0.64,
      lipAlpha: 0.90,
      inkAlpha: 0.16,
      toneField
    });
  }

  // Printed radial needle chevron strokes inside canopies
  const rng = mulberry32(seed + 131);
  for (let i = 0; i < 28; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const angle = -Math.PI * 0.5 + (rng() - 0.5) * 1.4;
    const len = 5 + rng() * 5;
    const dx = Math.cos(angle) * len;
    const dy = Math.sin(angle) * len;
    const bound = Math.ceil(len + 3);
    for (let oy = -bound; oy <= bound; oy++) {
      for (let ox = -bound; ox <= bound; ox++) {
        const px = wrapInt(Math.round(cx) + ox, size);
        const py = wrapInt(Math.round(cy) + oy, size);
        const seg = sdSegment(wrapDelta(px, cx, size), wrapDelta(py, cy, size), 0, 0, dx, dy);
        const w = smoothstep(1.1, 0.1, seg.dist);
        if (w > 0.02) {
          canvas.mixAt(py * size + px, [0.985, 0.976, 0.945], w * 0.36);
        }
      }
    }
  }
}

function rasterizeMountainStrata(canvas: PaperCanvas, seed: number): void {
  const size = canvas.size;
  const bands = 4;
  const bandH = size / bands;

  for (let b = 0; b < bands; b++) {
    const distField = new Float32Array(size * size);
    const toneField = new Float32Array(size * size);
    const baseLine = (b + 0.35) * bandH;
    const phase = hashInt2D(b, 3, seed + 23) * Math.PI * 2;
    const amp = 7.5 + hashInt2D(b, 7, seed + 41) * 4.5;
    const bandTone = 0.22 + (b / (bands - 1)) * 0.65;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const theta = (x / size) * Math.PI * 2;
        const ridgeY =
          baseLine +
          Math.sin(theta * 2 + phase) * amp +
          Math.cos(theta * 3 - phase * 0.7) * (amp * 0.45);
        // Chiseled triangular facet wave
        const tri = (Math.abs(((x * 3) % size) / size - 0.5) - 0.25) * 8;
        const crest = ridgeY + tri;
        const dy = wrapDelta(y, crest, size);
        // Positive above the ridge crest, negative on the terrace body below (26px thick band)
        const dTop = -dy;
        const dBot = dy - bandH * 1.15;
        const d = Math.max(dTop, dBot);

        const idx = y * size + x;
        distField[idx] = d;
        const facetNoise = periodicNoise(x, y, size, 8, seed + b * 19);
        toneField[idx] = clamp01(bandTone + (facetNoise - 0.5) * 0.35);
      }
    }

    compositeEmbossedSdf(canvas, distField, {
      fillLight: [0.922, 0.908, 0.875],
      fillDark: [0.768, 0.742, 0.702],
      shadow: [0.590, 0.522, 0.454],
      lip: [0.990, 0.982, 0.955],
      ink: DEFAULT_PALETTE.ink,
      fillAlpha: 0.86,
      shadowAlpha: 0.62,
      lipAlpha: 0.92,
      inkAlpha: 0.14,
      toneField
    });
  }

  // Chiseled slate fracture ticks & mineral flecks
  const rng = mulberry32(seed + 229);
  for (let i = 0; i < 24; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const len = 6 + rng() * 9;
    const angle = (rng() < 0.5 ? 0.38 : -0.42) + (rng() - 0.5) * 0.25;
    const dx = Math.cos(angle) * len;
    const dy = Math.sin(angle) * len;
    const bound = Math.ceil(len + 3);
    for (let oy = -bound; oy <= bound; oy++) {
      for (let ox = -bound; ox <= bound; ox++) {
        const px = wrapInt(Math.round(cx) + ox, size);
        const py = wrapInt(Math.round(cy) + oy, size);
        const seg = sdSegment(wrapDelta(px, cx, size), wrapDelta(py, cy, size), -dx * 0.5, -dy * 0.5, dx * 0.5, dy * 0.5);
        const w = smoothstep(1.15, 0.1, seg.dist);
        if (w > 0.02) {
          canvas.mixAt(py * size + px, [0.58, 0.52, 0.46], w * 0.42);
        }
      }
    }
  }
}

function rasterizeRoofShingles(canvas: PaperCanvas, seed: number): void {
  const size = canvas.size;
  const rows = 6;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;

  for (let row = 0; row < rows; row++) {
    const distField = new Float32Array(size * size);
    const toneField = new Float32Array(size * size);
    distField.fill(64);
    toneField.fill(0.5);

    const stagger = (row % 2) * (colW * 0.5);
    const centerY = (row + 0.5) * rowH;

    for (let col = 0; col < cols; col++) {
      const cx = col * colW + stagger + colW * 0.5;
      const shingleTone = 0.18 + hashInt2D(col, row, seed + 37) * 0.72;
      const hx = colW * 0.47;
      const hy = rowH * 0.52;

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const rx = wrapDelta(x, cx, size);
          const ry = wrapDelta(y, centerY, size);
          if (Math.abs(rx) > hx + 4 || Math.abs(ry) > hy + 4) continue;
          // Scalloped craft shingle: flat top + rounded bottom tab
          const dBox = sdRoundedBox(rx, ry - 1.5, hx, hy, 5.5);
          const dTab = sdCircle(rx, ry - hy * 0.15, hx * 0.92);
          const d = ry > 0 ? Math.min(dBox, dTab) : dBox;
          const idx = y * size + x;
          if (d < distField[idx]!) {
            distField[idx] = d;
            toneField[idx] = shingleTone;
          }
        }
      }
    }

    compositeEmbossedSdf(canvas, distField, {
      fillLight: [0.928, 0.912, 0.875],
      fillDark: [0.762, 0.735, 0.692],
      shadow: [0.565, 0.495, 0.428],
      lip: [0.992, 0.984, 0.958],
      ink: DEFAULT_PALETTE.ink,
      fillAlpha: 0.92,
      shadowAlpha: 0.72,
      lipAlpha: 0.92,
      inkAlpha: 0.18,
      toneField
    });
  }
}

function rasterizeWallFacade(canvas: PaperCanvas, seed: number): void {
  const size = canvas.size;
  const rows = 6;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;

  // Warm recessed mortar wash
  for (let i = 0; i < size * size; i++) {
    canvas.mixAt(i, [0.73, 0.68, 0.61], 0.55);
  }

  const distField = new Float32Array(size * size);
  const toneField = new Float32Array(size * size);
  distField.fill(64);
  toneField.fill(0.5);

  for (let row = 0; row < rows; row++) {
    const stagger = (row % 2) * (colW * 0.5);
    const cy = (row + 0.5) * rowH;

    for (let col = 0; col < cols; col++) {
      const cx = col * colW + stagger + colW * 0.5;
      const hx = colW * 0.455;
      const hy = rowH * 0.42;
      const brickTone = 0.20 + hashInt2D(col, row, seed + 61) * 0.74;

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const rx = wrapDelta(x, cx, size);
          const ry = wrapDelta(y, cy, size);
          if (Math.abs(rx) > hx + 3 || Math.abs(ry) > hy + 3) continue;
          const d = sdRoundedBox(rx, ry, hx, hy, 3.2);
          const idx = y * size + x;
          if (d < distField[idx]!) {
            distField[idx] = d;
            toneField[idx] = brickTone;
          }
        }
      }
    }
  }

  compositeEmbossedSdf(canvas, distField, {
    fillLight: [0.955, 0.942, 0.908],
    fillDark: [0.835, 0.812, 0.770],
    shadow: [0.600, 0.535, 0.468],
    lip: [0.992, 0.985, 0.960],
    ink: DEFAULT_PALETTE.ink,
    fillAlpha: 0.94,
    shadowAlpha: 0.65,
    lipAlpha: 0.92,
    inkAlpha: 0.14,
    toneField
  });

  // Subtle chisel ticks & plaster flecks
  const rng = mulberry32(seed + 313);
  for (let i = 0; i < 18; i++) {
    const px = Math.floor(rng() * size);
    const py = Math.floor(rng() * size);
    const len = 3 + Math.floor(rng() * 5);
    for (let k = 0; k < len; k++) {
      const idx = wrapInt(py, size) * size + wrapInt(px + k, size);
      canvas.mixAt(idx, [0.64, 0.58, 0.51], 0.34);
    }
  }
}

function rasterizeFactoryPlate(canvas: PaperCanvas, seed: number): void {
  const size = canvas.size;
  const rows = 2;
  const cols = 2;
  const rowH = size / rows;
  const colW = size / cols;

  // Dark seam base
  for (let i = 0; i < size * size; i++) {
    canvas.mixAt(i, [0.64, 0.58, 0.51], 0.62);
  }

  const distField = new Float32Array(size * size);
  const toneField = new Float32Array(size * size);
  distField.fill(64);
  toneField.fill(0.5);

  const rivetCenters: Array<{ x: number; y: number }> = [];

  for (let row = 0; row < rows; row++) {
    const stagger = (row % 2) * (colW * 0.5);
    const cy = (row + 0.5) * rowH;

    for (let col = 0; col < cols; col++) {
      const cx = col * colW + stagger + colW * 0.5;
      const hx = colW * 0.465;
      const hy = rowH * 0.455;
      const plateTone = 0.25 + hashInt2D(col, row, seed + 71) * 0.68;

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const rx = wrapDelta(x, cx, size);
          const ry = wrapDelta(y, cy, size);
          if (Math.abs(rx) > hx + 3 || Math.abs(ry) > hy + 3) continue;
          const d = sdRoundedBox(rx, ry, hx, hy, 4.5);
          const idx = y * size + x;
          if (d < distField[idx]!) {
            distField[idx] = d;
            // Subtle corrugated rib modulation across plate
            const rib = Math.sin((rx * 0.28 + ry * 0.14)) * 0.12;
            toneField[idx] = clamp01(plateTone + rib);
          }
        }
      }

      // Rivet row along top & bottom plate edges
      const insetX = hx - 5.5;
      const insetY = hy - 5.5;
      for (let k = -2; k <= 2; k++) {
        const rx = (k / 2) * insetX;
        rivetCenters.push({ x: cx + rx, y: cy - insetY });
        rivetCenters.push({ x: cx + rx, y: cy + insetY });
      }
    }
  }

  compositeEmbossedSdf(canvas, distField, {
    fillLight: [0.945, 0.935, 0.908],
    fillDark: [0.815, 0.802, 0.772],
    shadow: [0.580, 0.515, 0.450],
    lip: [0.992, 0.985, 0.962],
    ink: DEFAULT_PALETTE.ink,
    fillAlpha: 0.92,
    shadowAlpha: 0.68,
    lipAlpha: 0.90,
    inkAlpha: 0.18,
    toneField
  });

  // Domed rivets with lit top highlight and umber shadow
  const rivetField = new Float32Array(size * size);
  rivetField.fill(64);
  for (const rv of rivetCenters) {
    for (let oy = -5; oy <= 5; oy++) {
      for (let ox = -5; ox <= 5; ox++) {
        const px = wrapInt(Math.round(rv.x) + ox, size);
        const py = wrapInt(Math.round(rv.y) + oy, size);
        const d = sdCircle(wrapDelta(px, rv.x, size), wrapDelta(py, rv.y, size), 2.15);
        const idx = py * size + px;
        if (d < rivetField[idx]!) rivetField[idx] = d;
      }
    }
  }
  compositeEmbossedSdf(canvas, rivetField, {
    fillLight: [0.955, 0.945, 0.920],
    fillDark: [0.835, 0.822, 0.790],
    shadow: [0.545, 0.480, 0.415],
    lip: [0.994, 0.988, 0.968],
    fillAlpha: 0.94,
    shadowAlpha: 0.78,
    shadowRadius: 1.9,
    lipAlpha: 0.95
  });
}

function rasterizeArmorPlate(canvas: PaperCanvas, seed: number): void {
  const size = canvas.size;

  // Rolled-armor subtle brushed streaks (integer anisotropic cell wrap for seamless edges)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const brush = periodicNoise(x, y, size, 5, seed + 19, 19);
      canvas.mulAt(y * size + x, 0.96 + brush * 0.05, 0.96 + brush * 0.05, 0.95 + brush * 0.05);
    }
  }

  // Interlocking beveled turret/hull armor panels
  const panels = [
    { cx: 32, cy: 32, hx: 29, hy: 29, tone: 0.85 },
    { cx: 96, cy: 32, hx: 29, hy: 29, tone: 0.62 },
    { cx: 64, cy: 94, hx: 60, hy: 28, tone: 0.72 },
    { cx: 0, cy: 94, hx: 22, hy: 22, tone: 0.55 }
  ];

  const distField = new Float32Array(size * size);
  const toneField = new Float32Array(size * size);
  distField.fill(64);
  toneField.fill(0.5);

  for (const p of panels) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const rx = wrapDelta(x, p.cx, size);
        const ry = wrapDelta(y, p.cy, size);
        const d = sdRoundedBox(rx, ry, p.hx, p.hy, 5.0);
        const idx = y * size + x;
        if (d < distField[idx]!) {
          distField[idx] = d;
          toneField[idx] = p.tone;
        }
      }
    }
  }

  compositeEmbossedSdf(canvas, distField, {
    fillLight: [0.958, 0.948, 0.924],
    fillDark: [0.850, 0.836, 0.808],
    shadow: [0.605, 0.542, 0.478],
    lip: [0.992, 0.986, 0.965],
    ink: DEFAULT_PALETTE.ink,
    fillAlpha: 0.88,
    shadowAlpha: 0.62,
    lipAlpha: 0.90,
    inkAlpha: 0.14,
    toneField
  });

  // Stencil micro-rivets at panel corners + diagonal hatch accent
  const rivetField = new Float32Array(size * size);
  rivetField.fill(64);
  const rivetPts = [
    [10, 10], [54, 10], [10, 54], [54, 54],
    [74, 10], [118, 10], [74, 54], [118, 54],
    [14, 72], [114, 72], [14, 116], [114, 116],
    [64, 72], [64, 116]
  ];
  for (const [rx, ry] of rivetPts) {
    for (let oy = -4; oy <= 4; oy++) {
      for (let ox = -4; ox <= 4; ox++) {
        const px = wrapInt(rx! + ox, size);
        const py = wrapInt(ry! + oy, size);
        const d = sdCircle(wrapDelta(px, rx!, size), wrapDelta(py, ry!, size), 1.85);
        const idx = py * size + px;
        if (d < rivetField[idx]!) rivetField[idx] = d;
      }
    }
  }
  compositeEmbossedSdf(canvas, rivetField, {
    fillLight: [0.965, 0.955, 0.930],
    fillDark: [0.840, 0.825, 0.795],
    shadow: [0.560, 0.495, 0.430],
    lip: [0.994, 0.988, 0.968],
    fillAlpha: 0.92,
    shadowAlpha: 0.72,
    lipAlpha: 0.92
  });
}

function rasterizeInfantryCard(canvas: PaperCanvas, seed: number): void {
  const size = canvas.size;

  // Fine woven uniform cloth twill weave
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const warp = Math.sin(((x + y) / size) * Math.PI * 32) * 0.5 + 0.5;
      const weft = Math.sin(((x - y) / size) * Math.PI * 32) * 0.5 + 0.5;
      const twill = warp * 0.55 + weft * 0.45;
      const idx = y * size + x;
      const k = 0.935 + twill * 0.065;
      canvas.mulAt(idx, k, k, k * 0.996);
    }
  }

  // Layered uniform pocket flaps & collar chevron trim
  const distField = new Float32Array(size * size);
  const toneField = new Float32Array(size * size);
  distField.fill(64);
  toneField.fill(0.5);

  const panels = [
    { cx: 32, cy: 36, hx: 22, hy: 20, tone: 0.72 },
    { cx: 96, cy: 36, hx: 22, hy: 20, tone: 0.85 },
    { cx: 64, cy: 96, hx: 52, hy: 19, tone: 0.65 }
  ];
  for (const p of panels) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = sdRoundedBox(wrapDelta(x, p.cx, size), wrapDelta(y, p.cy, size), p.hx, p.hy, 4.5);
        const idx = y * size + x;
        if (d < distField[idx]!) {
          distField[idx] = d;
          toneField[idx] = p.tone;
        }
      }
    }
  }

  compositeEmbossedSdf(canvas, distField, {
    fillLight: [0.952, 0.942, 0.912],
    fillDark: [0.852, 0.836, 0.802],
    shadow: [0.618, 0.556, 0.492],
    lip: [0.992, 0.985, 0.960],
    fillAlpha: 0.84,
    shadowAlpha: 0.55,
    lipAlpha: 0.88,
    toneField
  });

  // Stitched thread dashes along borders + cloth buttons
  const stitchField = new Float32Array(size * size);
  stitchField.fill(64);
  for (let i = 0; i < 16; i++) {
    const sx = i * 8 + 2;
    for (const sy of [12, 66, 120]) {
      for (let oy = -2; oy <= 2; oy++) {
        for (let ox = -3; ox <= 3; ox++) {
          const px = wrapInt(sx + ox, size);
          const py = wrapInt(sy + oy, size);
          const d = sdRoundedBox(wrapDelta(px, sx, size), wrapDelta(py, sy, size), 2.1, 0.85, 0.6);
          const idx = py * size + px;
          if (d < stitchField[idx]!) stitchField[idx] = d;
        }
      }
    }
  }
  compositeEmbossedSdf(canvas, stitchField, {
    fillLight: [0.988, 0.978, 0.948],
    fillDark: [0.945, 0.930, 0.892],
    shadow: [0.60, 0.535, 0.47],
    lip: [0.995, 0.990, 0.972],
    fillAlpha: 0.90,
    shadowAlpha: 0.52,
    lipAlpha: 0.72
  });

  // Two uniform button discs
  const btnField = new Float32Array(size * size);
  btnField.fill(64);
  for (const [bx, by] of [[32, 30], [96, 30], [64, 96]]) {
    for (let oy = -6; oy <= 6; oy++) {
      for (let ox = -6; ox <= 6; ox++) {
        const px = wrapInt(bx! + ox, size);
        const py = wrapInt(by! + oy, size);
        const d = sdCircle(wrapDelta(px, bx!, size), wrapDelta(py, by!, size), 3.4);
        const idx = py * size + px;
        if (d < btnField[idx]!) btnField[idx] = d;
      }
    }
  }
  compositeEmbossedSdf(canvas, btnField, {
    fillLight: [0.915, 0.895, 0.845],
    fillDark: [0.775, 0.748, 0.695],
    shadow: [0.555, 0.490, 0.425],
    lip: [0.992, 0.985, 0.960],
    fillAlpha: 0.92,
    shadowAlpha: 0.70,
    lipAlpha: 0.92
  });

  // Keep seed deterministically consumed for any future variations
  void hashInt2D(1, 1, seed);
}

function rasterizeRoadCobble(canvas: PaperCanvas, seed: number): void {
  const size = canvas.size;

  // Warm packed dirt mortar under cobbles
  for (let i = 0; i < size * size; i++) {
    canvas.mixAt(i, [0.735, 0.680, 0.608], 0.52);
  }

  // Periodic jittered Voronoi cobblestones
  const cells = 5;
  const cellSize = size / cells;
  const sitesX = new Float32Array(cells * cells);
  const sitesY = new Float32Array(cells * cells);
  const sitesTone = new Float32Array(cells * cells);
  const sitesScale = new Float32Array(cells * cells);

  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      const idx = cy * cells + cx;
      sitesX[idx] = (cx + 0.22 + hashInt2D(cx, cy, seed + 13) * 0.56) * cellSize;
      sitesY[idx] = (cy + 0.22 + hashInt2D(cx, cy, seed + 29) * 0.56) * cellSize;
      sitesTone[idx] = 0.20 + hashInt2D(cx, cy, seed + 47) * 0.72;
      sitesScale[idx] = 0.85 + hashInt2D(cx, cy, seed + 71) * 0.24;
    }
  }

  const distField = new Float32Array(size * size);
  const toneField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const gy = Math.floor((y / size) * cells);
    for (let x = 0; x < size; x++) {
      const gx = Math.floor((x / size) * cells);
      let d1 = 1e9;
      let d2 = 1e9;
      let bestTone = 0.5;

      for (let oy = -1; oy <= 1; oy++) {
        const ny = wrapInt(gy + oy, cells);
        for (let ox = -1; ox <= 1; ox++) {
          const nx = wrapInt(gx + ox, cells);
          const sIdx = ny * cells + nx;
          const dist = Math.hypot(
            wrapDelta(x, sitesX[sIdx]!, size),
            wrapDelta(y, sitesY[sIdx]!, size)
          ) / sitesScale[sIdx]!;
          if (dist < d1) {
            d2 = d1;
            d1 = dist;
            bestTone = sitesTone[sIdx]!;
          } else if (dist < d2) {
            d2 = dist;
          }
        }
      }

      // Distance from Voronoi cell border -> inset by 2.2 px mortar gap
      const borderDist = (d2 - d1) * 0.5;
      const idx = y * size + x;
      distField[idx] = 2.1 - borderDist;
      toneField[idx] = bestTone;
    }
  }

  compositeEmbossedSdf(canvas, distField, {
    fillLight: [0.945, 0.930, 0.892],
    fillDark: [0.800, 0.775, 0.728],
    shadow: [0.585, 0.518, 0.450],
    lip: [0.992, 0.984, 0.958],
    ink: DEFAULT_PALETTE.ink,
    fillAlpha: 0.92,
    shadowAlpha: 0.66,
    lipAlpha: 0.92,
    inkAlpha: 0.14,
    toneField
  });

  // Subtle dual wheel-rut wear bands
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const rut1 = Math.exp(-Math.pow(wrapDelta(x, size * 0.28, size) / 7.5, 2));
      const rut2 = Math.exp(-Math.pow(wrapDelta(x, size * 0.72, size) / 7.5, 2));
      const rut = Math.max(rut1, rut2);
      if (rut > 0.05) {
        canvas.mixAt(y * size + x, [0.76, 0.70, 0.62], rut * 0.16);
      }
    }
  }
}

function rasterizeMudMarsh(canvas: PaperCanvas, seed: number): void {
  const size = canvas.size;

  // Organic damp peat puddles (recessed cutout pools with shoreline rings)
  const rng = mulberry32(seed + 41);
  const distField = new Float32Array(size * size);
  const toneField = new Float32Array(size * size);
  distField.fill(64);
  toneField.fill(0.5);

  const pools = 6;
  for (let p = 0; p < pools; p++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const rx = 14 + rng() * 14;
    const ry = 10 + rng() * 10;
    const pTone = 0.25 + rng() * 0.60;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const wobble = periodicNoise(x, y, size, 8, seed + p * 13) * 0.22 - 0.11;
        const dx = wrapDelta(x, cx, size) / rx;
        const dy = wrapDelta(y, cy, size) / ry;
        const d = (Math.hypot(dx, dy) + wobble - 1) * Math.min(rx, ry);
        const idx = y * size + x;
        if (d < distField[idx]!) {
          distField[idx] = d;
          toneField[idx] = pTone;
        }
      }
    }
  }

  compositeEmbossedSdf(canvas, distField, {
    fillLight: [0.875, 0.852, 0.808],
    fillDark: [0.742, 0.712, 0.658],
    shadow: [0.585, 0.518, 0.448],
    lip: [0.985, 0.974, 0.942],
    ink: DEFAULT_PALETTE.ink,
    fillAlpha: 0.88,
    shadowAlpha: 0.58,
    lipAlpha: 0.82,
    inkAlpha: 0.16,
    toneField
  });

  // Crisp stippled bog reeds in 3x3 jittered clusters
  const reedField = new Float32Array(size * size);
  reedField.fill(64);
  const reedTone = new Float32Array(size * size);
  reedTone.fill(0.5);

  const clusters = 3;
  const cell = size / clusters;
  for (let cy = 0; cy < clusters; cy++) {
    for (let cx = 0; cx < clusters; cx++) {
      const rx0 = (cx + 0.25 + hashInt2D(cx, cy, seed + 101) * 0.5) * cell;
      const ry0 = (cy + 0.35 + hashInt2D(cx, cy, seed + 103) * 0.4) * cell;
      const stalks = [
        { ox: -4.5, oy: -11.0 },
        { ox: 0.0, oy: -13.5 },
        { ox: 4.5, oy: -10.5 }
      ];
      for (let oy = -16; oy <= 5; oy++) {
        for (let ox = -9; ox <= 9; ox++) {
          const px = wrapInt(Math.round(rx0) + ox, size);
          const py = wrapInt(Math.round(ry0) + oy, size);
          const lx = wrapDelta(px, rx0, size);
          const ly = wrapDelta(py, ry0, size);
          let d = 64;
          for (const st of stalks) {
            const seg = sdSegment(lx, ly, st.ox * 0.25, 2, st.ox, st.oy);
            d = Math.min(d, seg.dist - 1.2 * (1 - seg.t * 0.55));
          }
          const idx = py * size + px;
          if (d < reedField[idx]!) {
            reedField[idx] = d;
            reedTone[idx] = 0.35;
          }
        }
      }
    }
  }

  compositeEmbossedSdf(canvas, reedField, {
    fillLight: [0.825, 0.805, 0.745],
    fillDark: [0.680, 0.652, 0.590],
    shadow: [0.545, 0.482, 0.415],
    lip: [0.988, 0.980, 0.952],
    fillAlpha: 0.92,
    shadowAlpha: 0.64,
    lipAlpha: 0.86,
    toneField: reedTone
  });
}

function rasterizeMotif(canvas: PaperCanvas, motif: PaperPrintMotif, seed: number): void {
  switch (motif) {
    case 'plain_meadow':
      rasterizePlainMeadow(canvas, seed);
      break;
    case 'forest_boughs':
      rasterizeForestBoughs(canvas, seed);
      break;
    case 'mountain_strata':
      rasterizeMountainStrata(canvas, seed);
      break;
    case 'roof_shingles':
      rasterizeRoofShingles(canvas, seed);
      break;
    case 'wall_facade':
      rasterizeWallFacade(canvas, seed);
      break;
    case 'factory_plate':
      rasterizeFactoryPlate(canvas, seed);
      break;
    case 'armor_plate':
      rasterizeArmorPlate(canvas, seed);
      break;
    case 'infantry_card':
      rasterizeInfantryCard(canvas, seed);
      break;
    case 'road_cobble':
      rasterizeRoadCobble(canvas, seed);
      break;
    case 'mud_marsh':
      rasterizeMudMarsh(canvas, seed);
      break;
  }
}

function encodeCanvasToRgba(canvas: PaperCanvas): Uint8Array {
  const count = canvas.size * canvas.size;
  const data = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    const rByte = Math.max(
      PAPER_PRINT_MIN_CHANNEL,
      Math.min(255, Math.round(clamp01(canvas.r[i]!) * 255))
    );
    const gByte = Math.max(
      PAPER_PRINT_MIN_CHANNEL,
      Math.min(255, Math.round(clamp01(canvas.g[i]!) * 255))
    );
    const bByte = Math.max(
      PAPER_PRINT_MIN_CHANNEL,
      Math.min(255, Math.round(clamp01(canvas.b[i]!) * 255))
    );
    const offset = i * 4;
    data[offset] = rByte;
    data[offset + 1] = gByte;
    data[offset + 2] = bByte;
    data[offset + 3] = 255;
  }
  return data;
}

function configurePrintDataTexture(
  data: Uint8Array,
  size: number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a deterministic, zero-DOM 128x128 RGBA `THREE.DataTexture` for a papercraft motif.
 * Safe for Node/Vitest execution with zero `document`, `HTMLCanvasElement`, or `Math.random` usage.
 */
export function createPaperPrintTexture(
  motif: PaperPrintMotif,
  seed = MOTIF_SEEDS[motif],
  size = PAPER_PRINT_SIZE
): THREE.DataTexture {
  const canvas = new PaperCanvas(size, DEFAULT_PALETTE.base);
  rasterizeMotif(canvas, motif, seed);
  applyPaperFibers(canvas, seed + 997, 1.0);
  const rgba = encodeCanvasToRgba(canvas);
  return configurePrintDataTexture(rgba, size, 1, 1);
}

/**
 * Cached atlas manager for procedural papercraft print textures.
 * Supports non-mutating tiled texture variants sharing the underlying pixel buffer.
 */
export class PaperPrintAtlas {
  private readonly size: number;
  private readonly baseSeed: number;
  private readonly bucket: CardstockDisposableBucket | undefined;
  private readonly baseCache = new Map<PaperPrintMotif, THREE.DataTexture>();
  private readonly tiledCache = new Map<string, THREE.DataTexture>();
  private readonly allocated: THREE.DataTexture[] = [];

  constructor(options: PaperPrintAtlasOptions = {}) {
    this.size = options.size ?? PAPER_PRINT_SIZE;
    this.baseSeed = options.seed ?? 0;
    this.bucket = options.bucket;
  }

  public getAllMotifs(): readonly PaperPrintMotif[] {
    return PAPER_PRINT_MOTIFS;
  }

  public get(motif: PaperPrintMotif, repeat?: PaperPrintRepeatOptions): THREE.DataTexture {
    const base = this.getOrCreateBase(motif);
    const rx = repeat?.repeatX ?? 1;
    const ry = repeat?.repeatY ?? 1;
    if (rx === 1 && ry === 1) {
      return base;
    }

    const tileKey = `${motif}:${rx.toFixed(4)}:${ry.toFixed(4)}`;
    const cachedClone = this.tiledCache.get(tileKey);
    if (cachedClone) {
      return cachedClone;
    }

    const clone = configurePrintDataTexture(base.image.data as Uint8Array, this.size, rx, ry);
    this.tiledCache.set(tileKey, clone);
    this.trackTexture(clone);
    return clone;
  }

  public dispose(): void {
    for (const tex of this.allocated) {
      tex.dispose();
    }
    this.allocated.length = 0;
    this.baseCache.clear();
    this.tiledCache.clear();
  }

  private getOrCreateBase(motif: PaperPrintMotif): THREE.DataTexture {
    const existing = this.baseCache.get(motif);
    if (existing) {
      return existing;
    }
    const tex = createPaperPrintTexture(motif, MOTIF_SEEDS[motif] + this.baseSeed, this.size);
    this.baseCache.set(motif, tex);
    this.trackTexture(tex);
    return tex;
  }

  private trackTexture(tex: THREE.DataTexture): void {
    this.allocated.push(tex);
    if (this.bucket) {
      this.bucket.textures.push(tex);
    }
  }
}

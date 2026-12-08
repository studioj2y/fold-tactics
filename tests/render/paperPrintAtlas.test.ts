import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  PAPER_PRINT_MIN_CHANNEL,
  PAPER_PRINT_MOTIFS,
  PAPER_PRINT_SIZE,
  PaperPrintAtlas,
  createPaperPrintTexture,
  type PaperPrintMotif
} from '../../src/render/PaperPrintAtlas';
import type { CardstockDisposableBucket } from '../../src/render/CardstockMaterial';

function computeTextureMetrics(data: Uint8Array, size: number): {
  minChannel: number;
  maxChannel: number;
  minAlpha: number;
  maxAlpha: number;
  lumaMean: number;
  lumaStdDev: number;
  meanNeighborDelta: number;
  p95NeighborDelta: number;
  wrapMeanX: number;
  wrapMeanY: number;
  maxInteriorColDelta: number;
  maxInteriorRowDelta: number;
} {
  const pixelCount = size * size;
  const lumas = new Float64Array(pixelCount);

  let minChannel = 255;
  let maxChannel = 0;
  let minAlpha = 255;
  let maxAlpha = 0;
  let lumaSum = 0;

  for (let i = 0; i < pixelCount; i++) {
    const off = i * 4;
    const r = data[off]!;
    const g = data[off + 1]!;
    const b = data[off + 2]!;
    const a = data[off + 3]!;

    minChannel = Math.min(minChannel, r, g, b);
    maxChannel = Math.max(maxChannel, r, g, b);
    minAlpha = Math.min(minAlpha, a);
    maxAlpha = Math.max(maxAlpha, a);

    const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    lumas[i] = luma;
    lumaSum += luma;
  }

  const lumaMean = lumaSum / pixelCount;
  let varSum = 0;
  for (let i = 0; i < pixelCount; i++) {
    const d = lumas[i]! - lumaMean;
    varSum += d * d;
  }
  const lumaStdDev = Math.sqrt(varSum / pixelCount);

  const deltas: number[] = [];
  let deltaSum = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l0 = lumas[y * size + x]!;
      const lx = lumas[y * size + ((x + 1) % size)]!;
      const ly = lumas[((y + 1) % size) * size + x]!;
      const edgeDelta = Math.abs(l0 - lx) + Math.abs(l0 - ly);
      deltas.push(edgeDelta);
      deltaSum += edgeDelta;
    }
  }
  deltas.sort((a, b) => a - b);
  const p95NeighborDelta = deltas[Math.floor(deltas.length * 0.95)]!;

  let wrapMeanX = 0;
  let wrapMeanY = 0;
  for (let y = 0; y < size; y++) {
    wrapMeanX += Math.abs(lumas[y * size + (size - 1)]! - lumas[y * size]!);
  }
  for (let x = 0; x < size; x++) {
    wrapMeanY += Math.abs(lumas[(size - 1) * size + x]! - lumas[x]!);
  }
  wrapMeanX /= size;
  wrapMeanY /= size;

  let maxInteriorColDelta = 0;
  for (let x = 0; x < size - 1; x++) {
    let colSum = 0;
    for (let y = 0; y < size; y++) {
      colSum += Math.abs(lumas[y * size + x]! - lumas[y * size + (x + 1)]!);
    }
    maxInteriorColDelta = Math.max(maxInteriorColDelta, colSum / size);
  }
  let maxInteriorRowDelta = 0;
  for (let y = 0; y < size - 1; y++) {
    let rowSum = 0;
    for (let x = 0; x < size; x++) {
      rowSum += Math.abs(lumas[y * size + x]! - lumas[(y + 1) * size + x]!);
    }
    maxInteriorRowDelta = Math.max(maxInteriorRowDelta, rowSum / size);
  }

  return {
    minChannel,
    maxChannel,
    minAlpha,
    maxAlpha,
    lumaMean,
    lumaStdDev,
    meanNeighborDelta: deltaSum / pixelCount,
    p95NeighborDelta,
    wrapMeanX,
    wrapMeanY,
    maxInteriorColDelta,
    maxInteriorRowDelta
  };
}

describe('PaperPrintAtlas', () => {
  it('generates valid 128x128 DataTextures for all 10 motifs in Node with zero DOM globals', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');
    expect(typeof HTMLCanvasElement).toBe('undefined');
    expect(PAPER_PRINT_MOTIFS).toHaveLength(10);

    const expectedMotifs: readonly PaperPrintMotif[] = [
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
    ];
    expect(Array.from(PAPER_PRINT_MOTIFS)).toEqual(expectedMotifs);

    for (const motif of PAPER_PRINT_MOTIFS) {
      const tex = createPaperPrintTexture(motif);
      expect(tex).toBeInstanceOf(THREE.DataTexture);
      expect(tex.image.width).toBe(PAPER_PRINT_SIZE);
      expect(tex.image.height).toBe(PAPER_PRINT_SIZE);
      expect(tex.format).toBe(THREE.RGBAFormat);
      expect(tex.type).toBe(THREE.UnsignedByteType);
      expect(tex.wrapS).toBe(THREE.RepeatWrapping);
      expect(tex.wrapT).toBe(THREE.RepeatWrapping);
      expect(tex.minFilter).toBe(THREE.LinearMipmapLinearFilter);
      expect(tex.magFilter).toBe(THREE.LinearFilter);
      expect(tex.generateMipmaps).toBe(true);
      expect(tex.colorSpace).toBe(THREE.SRGBColorSpace);
      expect(tex.version).toBeGreaterThan(0);
      expect((tex.image.data as Uint8Array).byteLength).toBe(PAPER_PRINT_SIZE * PAPER_PRINT_SIZE * 4);
      tex.dispose();
    }
  });

  it('produces byte-for-byte deterministic textures across invocations', () => {
    for (const motif of PAPER_PRINT_MOTIFS) {
      const texA = createPaperPrintTexture(motif);
      const texB = createPaperPrintTexture(motif);
      const bytesA = texA.image.data as Uint8Array;
      const bytesB = texB.image.data as Uint8Array;
      expect(Buffer.compare(Buffer.from(bytesA), Buffer.from(bytesB))).toBe(0);
      texA.dispose();
      texB.dispose();
    }
  });

  it('enforces zero crushed-black pixels (>= 18), opaque alpha === 255, and rich print detail on every motif', () => {
    for (const motif of PAPER_PRINT_MOTIFS) {
      const tex = createPaperPrintTexture(motif);
      const bytes = tex.image.data as Uint8Array;
      const stats = computeTextureMetrics(bytes, PAPER_PRINT_SIZE);

      expect(stats.minChannel, `${motif} minChannel`).toBeGreaterThanOrEqual(PAPER_PRINT_MIN_CHANNEL);
      expect(stats.minAlpha, `${motif} minAlpha`).toBe(255);
      expect(stats.maxAlpha, `${motif} maxAlpha`).toBe(255);

      // Keep base sheet high-key cotton ivory so multiplying against faction/terrain colors keeps hues luminous
      expect(stats.lumaMean, `${motif} lumaMean`).toBeGreaterThanOrEqual(0.88);
      expect(stats.lumaMean, `${motif} lumaMean`).toBeLessThanOrEqual(0.99);

      // Clean high-key embossed relief detail: luma std-dev >= 0.012 + crisp edge detail
      expect(stats.lumaStdDev, `${motif} lumaStdDev`).toBeGreaterThanOrEqual(0.012);
      expect(stats.meanNeighborDelta, `${motif} meanNeighborDelta`).toBeGreaterThanOrEqual(0.005);
      expect(stats.p95NeighborDelta, `${motif} p95NeighborDelta`).toBeGreaterThanOrEqual(0.020);

      // Seamless periodic tile wrap: boundary col/row deltas must never exceed interior sharp edges
      expect(stats.wrapMeanX, `${motif} wrapMeanX`).toBeLessThanOrEqual(
        Math.max(0.015, stats.maxInteriorColDelta * 1.05)
      );
      expect(stats.wrapMeanY, `${motif} wrapMeanY`).toBeLessThanOrEqual(
        Math.max(0.015, stats.maxInteriorRowDelta * 1.05)
      );

      tex.dispose();
    }
  });

  it('caches textures, isolates custom repeat clones without mutating base textures, and disposes cleanly', () => {
    const bucket: CardstockDisposableBucket = {
      geometries: [],
      materials: [],
      textures: []
    };
    const atlas = new PaperPrintAtlas({ bucket });

    expect(atlas.getAllMotifs()).toEqual(PAPER_PRINT_MOTIFS);

    const baseA = atlas.get('roof_shingles');
    const baseB = atlas.get('roof_shingles');
    expect(baseA).toBe(baseB);
    expect(baseA.repeat.x).toBe(1);
    expect(baseA.repeat.y).toBe(1);

    const tiled2x = atlas.get('roof_shingles', { repeatX: 2, repeatY: 3 });
    const tiled2xAgain = atlas.get('roof_shingles', { repeatX: 2, repeatY: 3 });
    expect(tiled2x).not.toBe(baseA);
    expect(tiled2x).toBe(tiled2xAgain);
    expect(tiled2x.repeat.x).toBe(2);
    expect(tiled2x.repeat.y).toBe(3);
    // Shared pixel buffer without mutating base texture repeat
    expect(tiled2x.image.data).toBe(baseA.image.data);
    expect(baseA.repeat.x).toBe(1);
    expect(baseA.repeat.y).toBe(1);

    expect(bucket.textures).toContain(baseA);
    expect(bucket.textures).toContain(tiled2x);

    const baseDisposeSpy = vi.spyOn(baseA, 'dispose');
    const tiledDisposeSpy = vi.spyOn(tiled2x, 'dispose');

    atlas.dispose();

    expect(baseDisposeSpy).toHaveBeenCalledTimes(1);
    expect(tiledDisposeSpy).toHaveBeenCalledTimes(1);

    // After dispose(), requesting again allocates a fresh texture
    const baseAfter = atlas.get('roof_shingles');
    expect(baseAfter).not.toBe(baseA);
    atlas.dispose();
  });
});

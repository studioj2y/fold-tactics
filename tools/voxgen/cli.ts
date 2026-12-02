import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { buildAllTerrainModels } from './models/terrains';
import { buildAllUnitModels } from './models/units';
import { encodeVox, decodeVox } from './voxFormat';
import type { VoxelGrid } from './voxel';

interface PackedLayer {
  readonly partId: string;
  readonly y: number;
  readonly sizeX: number;
  readonly sizeZ: number;
  readonly dstX: number;
  readonly dstY: number;
}

interface ManifestLayer {
  readonly y: number;
  readonly u0: number;
  readonly v0: number;
  readonly uScale: number;
  readonly vScale: number;
}

interface ManifestPart {
  readonly sizeX: number;
  readonly sizeY: number;
  readonly sizeZ: number;
  readonly layers: readonly ManifestLayer[];
}

const ATLAS_WIDTH = 1024;
const GUTTER = 2;

function computeVoxelNormal(
  grid: VoxelGrid,
  x: number,
  y: number,
  z: number
): readonly [number, number, number] {
  let nx = 0;
  let ny = 0;
  let nz = 0;

  if (grid.get(x - 1, y, z) === null) nx -= 1;
  if (grid.get(x + 1, y, z) === null) nx += 1;
  if (grid.get(x, y, z - 1) === null) nz -= 1;
  if (grid.get(x, y, z + 1) === null) nz += 1;

  if (grid.get(x, y + 1, z) === null) {
    ny += 1.6;
  } else if (nx !== 0 || nz !== 0) {
    ny += 0.18;
  }

  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-5) {
    return [0, 1, 0];
  }
  return [nx / len, ny / len, nz / len];
}

function nextPowerOfTwo(n: number): number {
  let p = 1;
  while (p < n) {
    p *= 2;
  }
  return p;
}

function main(): void {
  const root = process.cwd();
  const voxGenDir = path.join(root, 'assets', 'vox_generated');
  const voxOverrideDir = path.join(root, 'assets', 'vox');
  const outSpritesDir = path.join(root, 'public', 'assets', 'sprites');
  const outManifestPath = path.join(root, 'src', 'generated', 'atlasManifest.ts');

  fs.mkdirSync(voxGenDir, { recursive: true });
  fs.mkdirSync(outSpritesDir, { recursive: true });
  fs.mkdirSync(path.dirname(outManifestPath), { recursive: true });

  const proceduralModels: Record<string, VoxelGrid> = {
    ...buildAllTerrainModels(),
    ...buildAllUnitModels()
  };

  const finalModels = new Map<string, VoxelGrid>();
  const sliceJobs: Array<{ partId: string; y: number; grid: VoxelGrid }> = [];

  for (const [partId, procGrid] of Object.entries(proceduralModels)) {
    const generatedPath = path.join(voxGenDir, `${partId}.vox`);
    fs.writeFileSync(generatedPath, encodeVox(procGrid));

    const overridePath = path.join(voxOverrideDir, `${partId}.vox`);
    const activeGrid = fs.existsSync(overridePath)
      ? decodeVox(fs.readFileSync(overridePath))
      : procGrid;

    finalModels.set(partId, activeGrid);

    for (let y = 0; y < activeGrid.sizeY; y++) {
      if (!activeGrid.isLayerEmpty(y)) {
        sliceJobs.push({ partId, y, grid: activeGrid });
      }
    }
  }

  // 按高度降序排列以提升 Shelf 打包紧凑度
  sliceJobs.sort((a, b) => b.grid.sizeZ - a.grid.sizeZ || b.grid.sizeX - a.grid.sizeX);

  let cursorX = GUTTER;
  let cursorY = GUTTER;
  let shelfHeight = 0;
  const packedLayers: PackedLayer[] = [];

  for (const job of sliceJobs) {
    const w = job.grid.sizeX;
    const h = job.grid.sizeZ;
    if (cursorX + w + GUTTER > ATLAS_WIDTH) {
      cursorX = GUTTER;
      cursorY += shelfHeight + GUTTER;
      shelfHeight = 0;
    }
    packedLayers.push({
      partId: job.partId,
      y: job.y,
      sizeX: w,
      sizeZ: h,
      dstX: cursorX,
      dstY: cursorY
    });
    cursorX += w + GUTTER;
    shelfHeight = Math.max(shelfHeight, h);
  }

  const requiredHeight = cursorY + shelfHeight + GUTTER;
  const atlasHeight = Math.max(256, nextPowerOfTwo(requiredHeight));
  if (atlasHeight > 2048) {
    throw new Error(`Atlas height ${atlasHeight} exceeds 2048px limit`);
  }

  const colorPng = new PNG({ width: ATLAS_WIDTH, height: atlasHeight });
  const normalPng = new PNG({ width: ATLAS_WIDTH, height: atlasHeight });

  // 初始化法线底色为 (128, 255, 128) 且透明，避免边界采样零向量
  for (let i = 0; i < normalPng.data.length; i += 4) {
    normalPng.data[i] = 128;
    normalPng.data[i + 1] = 255;
    normalPng.data[i + 2] = 128;
    normalPng.data[i + 3] = 0;
  }

  const manifestParts: Record<
    string,
    { sizeX: number; sizeY: number; sizeZ: number; layers: ManifestLayer[] }
  > = {};

  for (const [partId, grid] of finalModels.entries()) {
    manifestParts[partId] = {
      sizeX: grid.sizeX,
      sizeY: grid.sizeY,
      sizeZ: grid.sizeZ,
      layers: []
    };
  }

  for (const layer of packedLayers) {
    const grid = finalModels.get(layer.partId);
    const partEntry = manifestParts[layer.partId];
    if (!grid || !partEntry) {
      continue;
    }

    for (let z = 0; z < layer.sizeZ; z++) {
      for (let x = 0; x < layer.sizeX; x++) {
        const col = grid.get(x, layer.y, z);
        if (col === null) {
          continue;
        }
        const px = layer.dstX + x;
        const py = layer.dstY + z;
        const idx = (py * ATLAS_WIDTH + px) * 4;

        colorPng.data[idx] = (col >> 16) & 0xff;
        colorPng.data[idx + 1] = (col >> 8) & 0xff;
        colorPng.data[idx + 2] = col & 0xff;
        colorPng.data[idx + 3] = 255;

        const [nx, ny, nz] = computeVoxelNormal(grid, x, layer.y, z);
        normalPng.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
        normalPng.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        normalPng.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        normalPng.data[idx + 3] = 255;
      }
    }

    partEntry.layers.push({
      y: layer.y,
      u0: layer.dstX / ATLAS_WIDTH,
      v0: layer.dstY / atlasHeight,
      uScale: layer.sizeX / ATLAS_WIDTH,
      vScale: layer.sizeZ / atlasHeight
    });
  }

  // 各部件内部图层按 y 升序排列
  for (const part of Object.values(manifestParts)) {
    part.layers.sort((a, b) => a.y - b.y);
  }

  fs.writeFileSync(path.join(outSpritesDir, 'atlas.png'), PNG.sync.write(colorPng));
  fs.writeFileSync(path.join(outSpritesDir, 'atlas_normal.png'), PNG.sync.write(normalPng));

  const manifestPayload: {
    atlasWidth: number;
    atlasHeight: number;
    parts: Record<string, ManifestPart>;
  } = {
    atlasWidth: ATLAS_WIDTH,
    atlasHeight,
    parts: manifestParts
  };

  const tsContent = `// Auto-generated by tools/voxgen/cli.ts — do not edit manually.
export interface AtlasLayerInfo {
  readonly y: number;
  readonly u0: number;
  readonly v0: number;
  readonly uScale: number;
  readonly vScale: number;
}

export interface AtlasPartInfo {
  readonly sizeX: number;
  readonly sizeY: number;
  readonly sizeZ: number;
  readonly layers: readonly AtlasLayerInfo[];
}

export interface AtlasManifest {
  readonly atlasWidth: number;
  readonly atlasHeight: number;
  readonly parts: Readonly<Record<string, AtlasPartInfo>>;
}

export const ATLAS_MANIFEST: AtlasManifest = ${JSON.stringify(manifestPayload, null, 2)};
`;

  fs.writeFileSync(outManifestPath, tsContent, 'utf8');
  console.log(
    `[voxgen] Generated ${Object.keys(manifestParts).length} parts (${packedLayers.length} non-empty slices) -> ${ATLAS_WIDTH}x${atlasHeight} atlas`
  );
}

main();

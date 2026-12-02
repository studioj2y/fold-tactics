import { describe, expect, it } from 'vitest';
import { TERRAIN_DEFS } from '../../src/data/terrain';
import { ATLAS_MANIFEST } from '../../src/generated/atlasManifest';
import { VOX_TOKENS } from '../../tools/voxgen/paletteTokens';
import { VoxelGrid } from '../../tools/voxgen/voxel';
import { decodeVox, encodeVox } from '../../tools/voxgen/voxFormat';

describe('voxgen VoxelGrid & .vox round-trip', () => {
  it('encodes and decodes VoxelGrid losslessly via MagicaVoxel .vox format', () => {
    const grid = new VoxelGrid(16, 8, 16);
    grid.fillBox(2, 0, 3, 5, 2, 6, VOX_TOKENS.METAL_1);
    grid.fillCylinderY(11.5, 11.5, 1, 5, 2.2, VOX_TOKENS.FACTION_2);
    grid.set(7, 7, 9, VOX_TOKENS.GLOW_AMBER);
    grid.carveBox(3, 1, 4, 4, 1, 5);

    const bytes = encodeVox(grid);
    const decoded = decodeVox(bytes);

    expect(decoded.sizeX).toBe(grid.sizeX);
    expect(decoded.sizeY).toBe(grid.sizeY);
    expect(decoded.sizeZ).toBe(grid.sizeZ);

    for (let y = 0; y < grid.sizeY; y++) {
      for (let z = 0; z < grid.sizeZ; z++) {
        for (let x = 0; x < grid.sizeX; x++) {
          expect(decoded.get(x, y, z)).toBe(grid.get(x, y, z));
        }
      }
    }
  });
});

describe('ATLAS_MANIFEST completeness', () => {
  it('includes all 14 GDD terrains and all 12 units parts with valid UV bounds', () => {
    for (const terrainId of Object.keys(TERRAIN_DEFS)) {
      const part = ATLAS_MANIFEST.parts[`terrain_${terrainId}`];
      expect(part, `Missing terrain_${terrainId}`).toBeDefined();
      expect(part?.layers.length).toBeGreaterThan(0);
    }

    const expectedUnitParts = [
      'unit_INF_soldier',
      'unit_EXO_body',
      'unit_SCT_hull',
      'unit_SCT_turret',
      'unit_SUP_hull',
      'unit_SUP_turret',
      'unit_LT_hull',
      'unit_LT_turret',
      'unit_HOV_hull',
      'unit_HOV_turret',
      'unit_WLK_hull',
      'unit_WLK_turret',
      'unit_LEV_hull',
      'unit_LEV_turret',
      'unit_HOW_hull',
      'unit_HOW_turret',
      'unit_KAT_hull',
      'unit_KAT_turret',
      'unit_FLK_hull',
      'unit_FLK_turret',
      'unit_GUN_hull',
      'unit_GUN_rotor'
    ];

    const expectedExtraProps = ['prop_factory_smoke', 'prop_airport_radar'];
    for (const partId of [...expectedUnitParts, ...expectedExtraProps]) {
      const part = ATLAS_MANIFEST.parts[partId];
      expect(part, `Missing ${partId}`).toBeDefined();
      expect(part?.layers.length).toBeGreaterThan(0);
    }

    for (const part of Object.values(ATLAS_MANIFEST.parts)) {
      for (const layer of part.layers) {
        expect(layer.u0).toBeGreaterThanOrEqual(0);
        expect(layer.v0).toBeGreaterThanOrEqual(0);
        expect(layer.u0 + layer.uScale).toBeLessThanOrEqual(1);
        expect(layer.v0 + layer.vScale).toBeLessThanOrEqual(1);
      }
    }
  });
});

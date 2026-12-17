import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CardstockMaterialLibrary, type CardstockDisposableBucket } from '../../src/render/CardstockMaterial';
import { buildCardstockTerrainProp } from '../../src/render/CardstockModels';
import { buildHexPopUpBookBoard, createAshDeskDataTexture } from '../../src/render/HexBoardMeshBuilder';
import {
  BIOME_DESK_WASHES,
  resolveBiomeDeskId,
  type BiomeDeskId
} from '../../src/render/palette';
import {
  computePaperLifeWindMultiplier,
  isAlwaysActiveAmbientKind,
  resolveAmbientMotionDisabled,
  resolveTerrainPartAnimKind,
  stepPaperLifeItem
} from '../../src/render/paperLife';

function makeBucket(): CardstockDisposableBucket {
  return { geometries: [], materials: [], textures: [] };
}

describe('P3.3 BIOME_DESK_WASHES & watercolor table mats', () => {
  it('maps campaign regionIds to biome desk ids and forbids pure black #000000', () => {
    expect(resolveBiomeDeskId('verdant_woods')).toBe('verdant');
    expect(resolveBiomeDeskId('azure_skies')).toBe('azure');
    expect(resolveBiomeDeskId('amber_marsh')).toBe('amber');
    expect(resolveBiomeDeskId('crimson_basin')).toBe('crimson');
    expect(resolveBiomeDeskId('soot_rail')).toBe('soot');
    expect(resolveBiomeDeskId(undefined)).toBe('default');
    expect(resolveBiomeDeskId('unknown_region')).toBe('default');

    for (const wash of Object.values(BIOME_DESK_WASHES)) {
      for (const hex of [
        wash.deskLight,
        wash.deskBase,
        wash.deskDeep,
        wash.deskGrain,
        wash.crevice,
        wash.cover
      ]) {
        expect(hex.toLowerCase()).not.toBe('#000000');
        expect(hex).toMatch(/^#[0-9A-Fa-f]{6}$/);
      }
    }
  });

  it('generates distinct deterministic zero-pure-black DataTextures across all 6 biomes', () => {
    const bucket = makeBucket();
    const biomes: BiomeDeskId[] = ['default', 'verdant', 'azure', 'amber', 'crimson', 'soot'];
    const meanSignatures = new Map<BiomeDeskId, string>();

    for (const biome of biomes) {
      const tex = createAshDeskDataTexture(bucket, 64, biome);
      const data = tex.image.data as Uint8Array;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let minChannel = 255;
      const pixels = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]!;
        const g = data[i + 1]!;
        const b = data[i + 2]!;
        sumR += r;
        sumG += g;
        sumB += b;
        if (r < minChannel) minChannel = r;
        if (g < minChannel) minChannel = g;
        if (b < minChannel) minChannel = b;
      }
      expect(minChannel).toBeGreaterThanOrEqual(14);
      meanSignatures.set(
        biome,
        `${Math.round(sumR / pixels)},${Math.round(sumG / pixels)},${Math.round(sumB / pixels)}`
      );
    }

    // All 6 biomes produce distinct mean RGB signatures
    expect(new Set(meanSignatures.values()).size).toBe(6);
  });

  it('applies biome crevice and cover colors in buildHexPopUpBookBoard', () => {
    const bucket = makeBucket();
    const mats = new CardstockMaterialLibrary(bucket);
    const tiles = [
      { gx: 0, gy: 0, terrain: 'plain' as const },
      { gx: 1, gy: 0, terrain: 'forest' as const },
      { gx: 0, gy: 1, terrain: 'plain' as const },
      { gx: 1, gy: 1, terrain: 'plain' as const }
    ];

    const res = buildHexPopUpBookBoard({
      cols: 2,
      rows: 2,
      tiles,
      overlay: { reachableCoords: [], attackableCoords: [], zocCoords: [], pathCoords: [] },
      mats,
      bucket,
      includeDeskProps: false,
      biomeId: 'soot'
    });

    const expectedCreviceHex = new THREE.Color(BIOME_DESK_WASHES.soot.crevice).getHex();
    const expectedCoverHex = new THREE.Color(BIOME_DESK_WASHES.soot.cover).getHex();
    let deskBiome: unknown = null;
    let foundCrevice = false;
    let foundCover = false;
    res.boardGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (m.userData.hexKind === 'desk') deskBiome = m.userData.biomeId;
      const mat = m.material as THREE.MeshLambertMaterial;
      if (mat.color?.getHex() === expectedCreviceHex) foundCrevice = true;
      if (mat.color?.getHex() === expectedCoverHex) foundCover = true;
    });

    expect(deskBiome).toBe('soot');
    expect(foundCrevice).toBe(true);
    expect(foundCover).toBe(true);
  });
});

describe('P3.4 paper-life ambient motion & model pivots', () => {
  it('scales wind multiplier by weather and honors deterministic / reduced-motion gating', () => {
    expect(computePaperLifeWindMultiplier('clear')).toBe(1.0);
    expect(computePaperLifeWindMultiplier('smog')).toBeLessThan(1.0);
    expect(computePaperLifeWindMultiplier('thunderstorm')).toBeGreaterThan(1.5);
    expect(computePaperLifeWindMultiplier('blizzard')).toBeGreaterThan(1.5);

    expect(resolveAmbientMotionDisabled({ search: '' })).toBe(false);
    expect(resolveAmbientMotionDisabled({ search: '?staticMotion=1' })).toBe(true);
    expect(resolveAmbientMotionDisabled({ search: '?static_motion=1' })).toBe(true);
    expect(resolveAmbientMotionDisabled({ reducedMotion: true })).toBe(true);
    expect(resolveAmbientMotionDisabled({ deterministicGlobal: true })).toBe(true);
  });

  it('animates bough_sway, radar_sweep, pennant_flutter, and air_hover and resets cleanly when frozen', () => {
    const basePos = new THREE.Vector3(0.1, 0.2, 0.3);

    for (const kind of ['bough_sway', 'radar_sweep', 'pennant_flutter', 'air_hover'] as const) {
      const group = new THREE.Group();
      group.position.copy(basePos);
      const item = { group, kind, phase: 0.7, basePos: basePos.clone(), baseRotY: 0.25 };

      stepPaperLifeItem(item, 1.35, 1.8, false);
      const moved =
        group.position.distanceTo(basePos) > 1e-4 ||
        Math.abs(group.rotation.x) > 1e-4 ||
        Math.abs(group.rotation.y - 0.25) > 1e-4 ||
        Math.abs(group.rotation.z) > 1e-4;
      expect(moved).toBe(true);

      stepPaperLifeItem(item, 1.35, 1.8, true);
      expect(group.position.distanceTo(basePos)).toBeCloseTo(0, 6);
      expect(group.rotation.x).toBeCloseTo(0, 6);
      expect(group.rotation.y).toBeCloseTo(0.25, 6);
      expect(group.rotation.z).toBeCloseTo(0, 6);
    }
  });

  it('tags forest bough_sway (with merged children), airport/com_tower radar_sweep, and hq pennant_flutter', () => {
    const bucket = makeBucket();
    const mats = new CardstockMaterialLibrary(bucket);

    const forest = buildCardstockTerrainProp('forest_a', 'neutral', mats, bucket);
    expect(forest.animatedParts.length).toBeGreaterThanOrEqual(1);
    const canopyPivot = forest.animatedParts[0]!;
    expect(resolveTerrainPartAnimKind(canopyPivot)).toBe('bough_sway');
    expect(isAlwaysActiveAmbientKind('bough_sway')).toBe(true);
    // Children inside canopyPivot are merged by material (no draw-call explosion per tree)
    let mergedMeshCount = 0;
    canopyPivot.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) mergedMeshCount += 1;
    });
    expect(mergedMeshCount).toBeGreaterThanOrEqual(1);
    expect(mergedMeshCount).toBeLessThanOrEqual(4);

    const airport = buildCardstockTerrainProp('airport', 'amber', mats, bucket);
    expect(airport.animatedParts.some((p) => resolveTerrainPartAnimKind(p) === 'radar_sweep')).toBe(true);

    const comTower = buildCardstockTerrainProp('com_tower', 'verdant', mats, bucket);
    expect(comTower.animatedParts.some((p) => resolveTerrainPartAnimKind(p) === 'radar_sweep')).toBe(true);

    const hq = buildCardstockTerrainProp('hq', 'azure', mats, bucket);
    expect(hq.animatedParts.some((p) => resolveTerrainPartAnimKind(p) === 'pennant_flutter')).toBe(true);

    const factory = buildCardstockTerrainProp('factory', 'crimson', mats, bucket);
    expect(factory.animatedParts.every((p) => resolveTerrainPartAnimKind(p) === 'smoke_drift')).toBe(true);
    expect(isAlwaysActiveAmbientKind('smoke_drift')).toBe(false);
  });
});

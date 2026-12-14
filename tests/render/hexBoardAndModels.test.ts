import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CardstockMaterialLibrary,
  createDualPassPeekClone,
  type CardstockDisposableBucket
} from '../../src/render/CardstockMaterial';
import {
  HEX_RADIUS,
  HEX_RIVER_DROP,
  HEX_ROAD_RISE,
  HEX_SLAB_HEIGHT,
  getBoardWorldBounds,
  hexToWorld,
  sampleMildBookArchY,
  worldToHex
} from '../../src/render/hexGeometry';
import { pickPaperGrid } from '../../src/render/PaperPicking';
import { listActionableTargets } from '../../src/render/tacticalFocus';
import { createInitialStateFromMap } from '../../src/core/engine';
import { getBuiltinMap } from '../../src/data/maps';
import { handleInteraction } from '../../src/ui/interaction';
import { getFactionReadyAccentHex } from '../../src/render/SceneRenderer';
import { PAPER_PALETTE } from '../../src/render/palette';
import {
  BOARD_LANTERN_POOL_SIZE,
  HEX_BRIDGE_ARCH_CROWN,
  buildBeveledHexTileGeometry,
  buildHexPopUpBookBoard,
  buildHexTacticalOverlay,
  isHexBridgeTile,
  selectBoardLanternAnchors,
  updateRiverAnimItems
} from '../../src/render/HexBoardMeshBuilder';
import { buildCardstockBossCarModel } from '../../src/render/CardstockModels';

function makeBucket(): CardstockDisposableBucket {
  return { geometries: [], materials: [], textures: [] };
}

describe('HexBoardMeshBuilder (Stage A)', () => {
  it('builds 3mm beveled Pointy-Top hex geometry and non-DOM hex pop-up book board with sunken rivers, bridges & tactile overlays', () => {
    const geo = buildBeveledHexTileGeometry();
    geo.computeBoundingBox();
    expect(geo.boundingBox!.max.y - geo.boundingBox!.min.y).toBeCloseTo(HEX_SLAB_HEIGHT + 0.018, 2);
    expect(geo.boundingBox!.max.z).toBeGreaterThanOrEqual(0.974 * HEX_RADIUS);
    expect(geo.boundingBox!.max.x).toBeLessThanOrEqual(0.499);
    expect(geo.getAttribute('color')).toBeDefined();
    expect(geo.getAttribute('uv')).toBeDefined();

    const bucket = makeBucket();
    const mats = new CardstockMaterialLibrary(bucket);
    const cols = 7;
    const rows = 4;
    const tiles = [];
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        tiles.push({
          gx,
          gy,
          terrain: (gx === 3 && gy !== 2 ? 'river' : gx === 3 && gy === 2 ? 'drawbridge' : gy === 2 ? 'road' : 'plain') as
            | 'river'
            | 'drawbridge'
            | 'road'
            | 'plain'
        });
      }
    }

    const res = buildHexPopUpBookBoard({
      cols,
      rows,
      tiles,
      overlay: {
        reachableCoords: [{ x: 1, y: 2 }, { x: 2, y: 2 }],
        attackableCoords: [{ x: 4, y: 2 }],
        zocCoords: [{ x: 4, y: 1 }, { x: 4, y: 2 }],
        pathCoords: [{ x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 2 }]
      },
      mats,
      bucket,
      includeDeskProps: true
    });

    expect(res.riverSurfaceY).toBeLessThan(0);
    expect(res.riverSurfaceY).toBeGreaterThanOrEqual(HEX_RIVER_DROP - 0.06);

    const tileMeshes: THREE.InstancedMesh[] = [];
    const bridgeMeshes: THREE.Mesh[] = [];
    const roadMeshes: THREE.Mesh[] = [];
    const shoreFoamMeshes: THREE.Mesh[] = [];
    res.boardGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        if (o.userData.hexKind === 'tile' && (o as THREE.InstancedMesh).isInstancedMesh) {
          tileMeshes.push(o as THREE.InstancedMesh);
        }
        if (o.userData.hexKind === 'bridge') bridgeMeshes.push(o as THREE.Mesh);
        if (o.userData.hexKind === 'road') roadMeshes.push(o as THREE.Mesh);
        if (o.userData.hexKind === 'shoreFoam') shoreFoamMeshes.push(o as THREE.Mesh);
      }
    });
    // col 3 has 3 river + 1 drawbridge over open river bed -> 28 - 4 = 24 solid land slabs collapsed by motif (<= 6 InstancedMeshes)
    expect(tileMeshes.length).toBeGreaterThan(0);
    expect(tileMeshes.length).toBeLessThanOrEqual(6);
    expect(tileMeshes.reduce((sum, im) => sum + im.count, 0)).toBe(24);
    expect(bridgeMeshes.length).toBeGreaterThan(0);
    for (const bm of bridgeMeshes) {
      const uv = bm.geometry.getAttribute('uv');
      if (!uv) continue;
      let minU = Infinity;
      let maxU = -Infinity;
      let minV = Infinity;
      let maxV = -Infinity;
      for (let i = 0; i < uv.count; i++) {
        minU = Math.min(minU, uv.getX(i));
        maxU = Math.max(maxU, uv.getX(i));
        minV = Math.min(minV, uv.getY(i));
        maxV = Math.max(maxV, uv.getY(i));
      }
      expect(maxU - minU).toBeGreaterThan(0.25);
      expect(maxV - minV).toBeGreaterThan(0.25);
    }
    expect(roadMeshes.length).toBeGreaterThan(0);
    expect(shoreFoamMeshes.length).toBeGreaterThan(0);
    const slabOrientations = new Set<number>();
    const instMat = new THREE.Matrix4();
    const instPos = new THREE.Vector3();
    const instQuat = new THREE.Quaternion();
    const instScale = new THREE.Vector3();
    const instEuler = new THREE.Euler();
    for (const tm of tileMeshes) {
      expect(tm.geometry.getAttribute('uv')).toBeDefined();
      const mat = tm.material as THREE.MeshLambertMaterial;
      expect(mat.map).toBeInstanceOf(THREE.DataTexture);
      for (let idx = 0; idx < tm.count; idx++) {
        tm.getMatrixAt(idx, instMat);
        instMat.decompose(instPos, instQuat, instScale);
        instEuler.setFromQuaternion(instQuat, 'YXZ');
        const step = Math.round(instEuler.y / (Math.PI / 3));
        expect(instEuler.y).toBeCloseTo(step * (Math.PI / 3), 5);
        slabOrientations.add(((step % 6) + 6) % 6);
      }
    }
    expect(slabOrientations.size).toBeGreaterThanOrEqual(3);
    const roadWithPrintMap = roadMeshes.filter(
      (rm) => (rm.material as THREE.MeshLambertMaterial).map instanceof THREE.DataTexture
    );
    expect(roadWithPrintMap.length).toBeGreaterThan(0);
    // Straight horizontal road (row 2, col 1..2) spans >= 2 * 0.525 across X and dead-end road spans 0.528 + 0.146 = 0.674
    let maxRoadSpanX = 0;
    for (const rm of roadWithPrintMap) {
      rm.geometry.computeBoundingBox();
      maxRoadSpanX = Math.max(maxRoadSpanX, rm.geometry.boundingBox!.max.x - rm.geometry.boundingBox!.min.x);
    }
    expect(maxRoadSpanX).toBeGreaterThanOrEqual(1.05);
    roadWithPrintMap[0]!.geometry.computeBoundingBox();
    expect(roadWithPrintMap[0]!.geometry.boundingBox!.max.x - roadWithPrintMap[0]!.geometry.boundingBox!.min.x).toBeGreaterThan(0.66);
    // Road ends near book spine must never dip below rigid flat hex slab top under each hex
    const spineBounds = getBoardWorldBounds(cols, rows);
    const spineHalfW = spineBounds.width * 0.5 + 0.48;
    for (const rm of roadMeshes) {
      const posAttr = rm.geometry.getAttribute('position');
      for (let vi = 0; vi < posAttr.count; vi++) {
        const vx = posAttr.getX(vi) + rm.position.x;
        const vz = posAttr.getZ(vi) + rm.position.z;
        const vy = posAttr.getY(vi) + rm.position.y;
        const hexCoord = worldToHex(vx, vz, cols, rows);
        if (!hexCoord) continue;
        const center = hexToWorld(hexCoord.x, hexCoord.y, cols, rows);
        if (Math.hypot(vx - center.wx, vz - center.wz) > 0.45) continue;
        const slabArch = sampleMildBookArchY(center.wx, spineHalfW);
        expect(vy).toBeGreaterThanOrEqual(slabArch + HEX_SLAB_HEIGHT + 0.018 - 0.003);
      }
    }
    // Backing crevice uses warm kraft (#6D5944), never pure black
    const kraftCreaseHex = new THREE.Color(PAPER_PALETTE.kraftCrease).getHex();
    let foundWarmBacking = false;
    res.boardGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && (m.material as THREE.MeshLambertMaterial).color?.getHex() === kraftCreaseHex) {
        foundWarmBacking = true;
      }
    });
    expect(foundWarmBacking).toBe(true);
    for (const fm of shoreFoamMeshes) {
      expect(fm.userData.skipGtao).toBe(true);
    }

    const ripples = res.riverAnimItems.filter((item) => item.kind === 'ripple_glide');
    const shores = res.riverAnimItems.filter((item) => item.kind === 'shore_lap');
    expect(ripples.length).toBeGreaterThan(0);
    expect(shores.length).toBeGreaterThan(0);
    for (const r of ripples) {
      expect(r.group.userData.skipGtao).toBe(true);
      r.group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          expect(child.userData.skipGtao).toBe(true);
        }
      });
    }

    const sampleRipple = ripples[0]!;
    const sampleShore = shores[0]!;
    const rPos0 = sampleRipple.group.position.clone();
    const sPos0 = sampleShore.mesh.position.clone();
    updateRiverAnimItems(res.riverAnimItems, 0.75);
    expect(sampleRipple.group.position.distanceTo(rPos0)).toBeGreaterThan(0.01);
    expect(sampleShore.mesh.position.distanceTo(sPos0)).toBeGreaterThan(0.0005);

    // Bridge endpoints align with raised bank road surface (archY + SLAB + HEX_ROAD_RISE), not river hex archY
    const eastBankX = hexToWorld(4, 2, cols, rows).wx;
    const expectedRoadSurfaceY = sampleMildBookArchY(eastBankX, 7 * 0.5 + 0.48) + HEX_SLAB_HEIGHT + 0.018 + HEX_ROAD_RISE;
    const bridgeBox = new THREE.Box3();
    for (const bm of bridgeMeshes) {
      bridgeBox.expandByObject(bm);
    }
    expect(bridgeBox.min.y).toBeGreaterThanOrEqual(expectedRoadSurfaceY - 0.025);

    // Desk DataTexture stays subtle straight natural warm oak in sRGB (never over-wavy or dark/flat)
    let deskMesh: THREE.Mesh | null = null;
    res.boardGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.userData.hexKind === 'desk') deskMesh = m;
    });
    expect(deskMesh).not.toBeNull();
    const deskTex = (deskMesh!.material as THREE.MeshStandardMaterial).map as THREE.DataTexture;
    expect(deskTex.wrapS).toBe(THREE.RepeatWrapping);
    expect(deskTex.wrapT).toBe(THREE.RepeatWrapping);
    expect(deskTex.repeat.x).toBeGreaterThanOrEqual(3);
    const deskData = deskTex.image.data as Uint8Array;
    const texSize = (deskTex.image as { width: number }).width;
    const midIdx = (Math.floor(texSize / 2) * texSize + Math.floor(texSize / 2)) * 4;
    const midR = deskData[midIdx]!;
    const midG = deskData[midIdx + 1]!;
    const midB = deskData[midIdx + 2]!;
    expect(midR).toBeGreaterThanOrEqual(125);
    expect(midR).toBeLessThanOrEqual(195);
    expect(midR).toBeGreaterThan(midG);
    expect(midG).toBeGreaterThan(midB);

    let minR = 255;
    let maxR = 0;
    for (let i = 0; i < deskData.length; i += 4) {
      const r = deskData[i]!;
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
    }
    expect(maxR - minR).toBeGreaterThanOrEqual(16);
    expect(maxR - minR).toBeLessThanOrEqual(62);
    expect(minR).toBeGreaterThanOrEqual(65);

    const zocMeshes: THREE.Mesh[] = [];
    const pathMeshes: THREE.Mesh[] = [];
    const auraMeshes: THREE.Mesh[] = [];
    const moveBorderMeshes: THREE.Mesh[] = [];
    res.overlayGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        expect(o.userData.skipGtao).toBe(true);
        if (o.userData.overlayKind === 'zoc') zocMeshes.push(o as THREE.Mesh);
        if (o.userData.overlayKind === 'path') pathMeshes.push(o as THREE.Mesh);
        if (o.userData.overlayKind === 'aura') auraMeshes.push(o as THREE.Mesh);
        if (o.userData.overlayKind === 'move_border') moveBorderMeshes.push(o as THREE.Mesh);
      }
    });
    expect(zocMeshes.length).toBe(12);
    expect(pathMeshes.length).toBeGreaterThanOrEqual(2);
    expect(auraMeshes.length).toBe(0);
    expect(moveBorderMeshes.length).toBeGreaterThanOrEqual(8);

    const auraBoard = buildHexPopUpBookBoard({
      cols,
      rows,
      tiles,
      overlay: {
        reachableCoords: [],
        attackableCoords: [],
        zocCoords: [],
        pathCoords: [],
        auraHexes: [{ coord: { x: 2, y: 2 }, colorHex: '#689D9D' }]
      },
      mats,
      bucket,
      includeDeskProps: false
    });
    let builtAuraCount = 0;
    auraBoard.overlayGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.userData.overlayKind === 'aura') {
        expect(o.userData.skipGtao).toBe(true);
        builtAuraCount += 1;
      }
    });
    expect(builtAuraCount).toBe(6);
    const c = hexToWorld(2, 2, cols, rows);
    expect(Math.hypot(c.wx, c.wz)).toBeLessThan(HEX_RADIUS * 6);

    const fogBoard = buildHexPopUpBookBoard({
      cols,
      rows,
      tiles,
      overlay: {
        reachableCoords: [],
        attackableCoords: [],
        zocCoords: [],
        pathCoords: [],
        fogCoords: [
          { x: 4, y: 2 },
          { x: 5, y: 2 }
        ],
        visionRingCoords: [
          { x: 2, y: 2 },
          { x: 3, y: 2 }
        ],
        visionPreviewFogCoords: [{ x: 4, y: 2 }]
      },
      mats,
      bucket,
      includeDeskProps: false
    });
    let fogBorderCount = 0;
    let visionRingCount = 0;
    let visionPreviewCount = 0;
    fogBoard.overlayGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        expect(o.userData.skipGtao).toBe(true);
        if (o.userData.overlayKind === 'fog_border') fogBorderCount += 1;
        if (o.userData.overlayKind === 'vision_ring') visionRingCount += 1;
        if (o.userData.overlayKind === 'vision_preview') visionPreviewCount += 1;
      }
    });
    expect(fogBorderCount).toBeGreaterThanOrEqual(8);
    expect(visionRingCount).toBeGreaterThanOrEqual(10);
    expect(visionPreviewCount).toBe(2);
  });
});

import { CO_DEFS } from '../../src/data/cos';
import type { CoId, TerrainId } from '../../src/core/types';
import {
  buildCardstockTerrainProp,
  buildCardstockUnitModel,
  type CardstockTerrainModelKind,
  type CardstockUnitModelKind
} from '../../src/render/CardstockModels';
import { buildCardstockDioramaShowcase } from '../../src/render/CardstockDioramaBuilder';
import {
  buildWelcomeBookShowcase,
  getWelcomeBookTiles
} from '../../src/render/WelcomeDioramaBuilder';

describe('CardstockModels & Full 26-Model Hex Diorama (Stage B)', () => {
  it('builds all 12 terrain props and all 12 unit models across 5 factions + acted tint, preserving hex bounds and bridging', () => {
    const bucket = makeBucket();
    const mats = new CardstockMaterialLibrary(bucket);
    const buildings: CardstockTerrainModelKind[] = ['factory', 'hq', 'com_tower', 'city', 'airport'];
    const naturals: CardstockTerrainModelKind[] = ['mountain_a', 'mountain_b', 'forest_a', 'forest_b'];
    const props: CardstockTerrainModelKind[] = ['pipe_wall', 'pipe_seam', 'mud'];

    const measureMaxGroundR = (root: THREE.Group, skipDecal: THREE.Mesh): number => {
      root.updateMatrixWorld(true);
      let maxGroundR = 0;
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || mesh === skipDecal) return;
        const m = mesh.material as THREE.MeshStandardMaterial;
        if (m.vertexColors) {
          expect(mesh.geometry.getAttribute('color')).toBeDefined();
        }
        const pos = mesh.geometry.getAttribute('position');
        const v = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          if (v.y <= 0.16) {
            maxGroundR = Math.max(maxGroundR, Math.hypot(v.x, v.z));
          }
        }
      });
      return maxGroundR;
    };

    for (const kind of buildings) {
      const built = buildCardstockTerrainProp(kind, 'crimson', mats, bucket);
      const maxGroundR = measureMaxGroundR(built.root, built.contactDecal);
      expect(built.contactDecal.userData.skipGtao).toBe(true);
      expect(maxGroundR).toBeLessThanOrEqual(0.72 * HEX_RADIUS);
      let printedMeshCount = 0;
      built.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m !== built.contactDecal && (m.material as THREE.MeshLambertMaterial).map instanceof THREE.DataTexture) {
          printedMeshCount++;
        }
      });
      expect(printedMeshCount).toBeGreaterThan(0);
    }

    for (const kind of props) {
      const built = buildCardstockTerrainProp(kind, 'neutral', mats, bucket);
      expect(built.contactDecal.userData.skipGtao).toBe(true);
      expect(measureMaxGroundR(built.root, built.contactDecal)).toBeLessThanOrEqual(0.75 * HEX_RADIUS);
      let printedMeshCount = 0;
      built.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m !== built.contactDecal && (m.material as THREE.MeshLambertMaterial).map instanceof THREE.DataTexture) {
          printedMeshCount++;
        }
      });
      expect(printedMeshCount).toBeGreaterThan(0);
    }

    for (const kind of naturals) {
      const built = buildCardstockTerrainProp(kind, 'crimson', mats, bucket);
      const maxGroundR = measureMaxGroundR(built.root, built.contactDecal);
      expect(built.contactDecal.userData.skipGtao).toBe(true);
      expect(maxGroundR).toBeGreaterThan(0.68 * HEX_RADIUS);
      expect(maxGroundR).toBeLessThanOrEqual(0.82 * HEX_RADIUS);
      let printedMeshCount = 0;
      built.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m !== built.contactDecal && (m.material as THREE.MeshLambertMaterial).map instanceof THREE.DataTexture) {
          printedMeshCount++;
        }
      });
      expect(printedMeshCount).toBeGreaterThan(0);
    }

    // Same-terrain adjacency bridging extends across shared border (maxR > 0.46)
    const bridgedMtn = buildCardstockTerrainProp('mountain_a', 'neutral', mats, bucket, {
      sameTerrainDirs: [0]
    });
    expect(measureMaxGroundR(bridgedMtn.root, bridgedMtn.contactDecal)).toBeGreaterThan(0.46);
    const bridgedForest = buildCardstockTerrainProp('forest_a', 'neutral', mats, bucket, {
      sameTerrainDirs: [0]
    });
    expect(measureMaxGroundR(bridgedForest.root, bridgedForest.contactDecal)).toBeGreaterThan(0.46);

    // Occupied-terrain presentation returns elevated/cleared mount offsets for perched units
    const occMtn = buildCardstockTerrainProp('mountain_a', 'neutral', mats, bucket, { occupied: true });
    expect(occMtn.unitMountOffset.y).toBeGreaterThanOrEqual(0.20);
    const occForest = buildCardstockTerrainProp('forest_a', 'neutral', mats, bucket, { occupied: true });
    expect(occForest.unitMountOffset.scale).toBeLessThan(1);
    const occCity = buildCardstockTerrainProp('city', 'amber', mats, bucket, { occupied: true });
    expect(occCity.unitMountOffset.z).toBeGreaterThanOrEqual(0.08);
    expect(measureMaxGroundR(occCity.root, occCity.contactDecal)).toBeLessThanOrEqual(0.72 * HEX_RADIUS);

    const turreted: CardstockUnitModelKind[] = ['LT', 'LEV', 'HOW', 'FLK', 'SCT', 'HOV', 'KAT'];
    for (const kind of turreted) {
      const unit = buildCardstockUnitModel(kind, 'azure', mats, bucket);
      expect(unit.turretPivot).not.toBeNull();
      expect(unit.turretPivot).not.toBe(unit.hullPivot);
      let printedCount = 0;
      unit.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m !== unit.contactDecal && (m.material as THREE.MeshLambertMaterial).map instanceof THREE.DataTexture) {
          printedCount++;
        }
      });
      expect(printedCount).toBeGreaterThan(0);
    }
    const nonTurreted: CardstockUnitModelKind[] = ['INF', 'EXO', 'SUP', 'WLK', 'GUN'];
    for (const kind of nonTurreted) {
      const unit = buildCardstockUnitModel(kind, 'verdant', mats, bucket);
      expect(unit.turretPivot).toBeNull();
      let printedCount = 0;
      unit.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m !== unit.contactDecal && (m.material as THREE.MeshLambertMaterial).map instanceof THREE.DataTexture) {
          printedCount++;
        }
      });
      expect(printedCount).toBeGreaterThan(0);
    }

    // INF and EXO scale squad silhouettes (1 / 2 / 3) cleanly & acted mutes colors
    const exo3 = buildCardstockUnitModel('EXO', 'soot', mats, bucket, { countOverride: 3, acted: false });
    const exo1Acted = buildCardstockUnitModel('EXO', 'soot', mats, bucket, { countOverride: 1, acted: true });
    expect(exo3.hullPivot.children.length).toBeGreaterThan(exo1Acted.hullPivot.children.length);

    // All 11 Option-C CO signature vehicles build with plinth/pennant/prop extras and stay within bounds
    const allCos = Object.keys(CO_DEFS) as CoId[];
    for (const coId of allCos) {
      const def = CO_DEFS[coId];
      const base = buildCardstockUnitModel(def.vehicleBenchmark, def.faction, mats, bucket);
      const coModel = buildCardstockUnitModel(def.vehicleBenchmark, def.faction, mats, bucket, {
        coId,
        isPrimaryCo: true
      });
      expect(coModel.hullPivot.children.length).toBeGreaterThan(base.hullPivot.children.length);
      expect(coModel.hullPivot.scale.x).toBeGreaterThan(base.hullPivot.scale.x);
    }

    // # Fixed road bridge detection connects non-adjacent river neighbors
    const bridgeGrid = [
      ['plain', 'river', 'plain'],
      ['road', 'road', 'road'],
      ['plain', 'river', 'plain']
    ] as const;
    expect(
      isHexBridgeTile(1, 1, 3, 3, (x, y) => bridgeGrid[y]?.[x])
    ).toBe(true);
    expect(
      isHexBridgeTile(0, 1, 3, 3, (x, y) => bridgeGrid[y]?.[x])
    ).toBe(false);
    // Contact AO decals pushed to caller bucket (zero decal leak in library bucket across rebuilds) + Peek depthPreMat keeps transparent=true
    const decalLibBucket = makeBucket();
    const callerBucket = makeBucket();
    const isolatedMats = new CardstockMaterialLibrary(decalLibBucket);
    const builtProp = buildCardstockTerrainProp('city', 'crimson', isolatedMats, callerBucket);
    const libMatCountAfterFirst = decalLibBucket.materials.length;
    const callerMatCountAfterFirst = callerBucket.materials.length;
    const callerGeoCountAfterFirst = callerBucket.geometries.length;

    // Rebuilding with cached palette colors adds 0 materials and 0 geometries to library bucket
    buildCardstockTerrainProp('city', 'crimson', isolatedMats, callerBucket);
    expect(decalLibBucket.materials.length).toBe(libMatCountAfterFirst);
    expect(decalLibBucket.geometries.length).toBe(0);
    expect(callerBucket.materials.length).toBe(callerMatCountAfterFirst + 1); // only new Contact AO decal material
    expect(callerBucket.geometries.length).toBeGreaterThan(callerGeoCountAfterFirst);

    const peekClone = createDualPassPeekClone(builtProp.root, callerBucket, 0.52);
    let foundPreMat = false;
    peekClone.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (m && m.colorWrite === false && m.depthWrite === true) {
        foundPreMat = true;
        expect(m.transparent).toBe(true);
      }
    });
    expect(foundPreMat).toBe(true);
  });

  it('builds 11x8 Stage A Pointy-Top Hex Diorama with 0 DOM dependencies and vertex AO everywhere', () => {
    const bucket = makeBucket();
    const stageGroup = new THREE.Group();
    const terrainGroup = new THREE.Group();
    const overlayGroup = new THREE.Group();
    const unitsGroup = new THREE.Group();
    const mats = new CardstockMaterialLibrary(bucket);

    const res = buildCardstockDioramaShowcase(
      stageGroup,
      terrainGroup,
      overlayGroup,
      unitsGroup,
      mats,
      bucket
    );
    expect(res.cols).toBe(11);
    expect(res.rows).toBe(8);
    expect(res.animatedItems.length).toBeGreaterThanOrEqual(4);
    expect(unitsGroup.children.length).toBeGreaterThanOrEqual(9);
    const dioramaKeyLight = stageGroup.children.find(
      (c) => (c as THREE.DirectionalLight).isDirectionalLight && (c as THREE.DirectionalLight).castShadow
    ) as THREE.DirectionalLight | undefined;
    expect(dioramaKeyLight?.position.toArray()).toEqual([-10.5, 11.2, 6.2]);

    for (const grp of [stageGroup, terrainGroup, overlayGroup, unitsGroup]) {
      grp.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const m = mesh.material as THREE.MeshStandardMaterial;
        if (m.vertexColors) {
          expect(mesh.geometry.getAttribute('color')).toBeDefined();
        }
      });
    }
  });

  it('builds 12x8 all-terrain WelcomeDioramaShowcase covering all 14 TerrainIds with empty overlayGroup', () => {
    const bucket = makeBucket();
    const stageGroup = new THREE.Group();
    const terrainGroup = new THREE.Group();
    const overlayGroup = new THREE.Group();
    const unitsGroup = new THREE.Group();
    const mats = new CardstockMaterialLibrary(bucket);

    const res = buildWelcomeBookShowcase(
      stageGroup,
      terrainGroup,
      overlayGroup,
      unitsGroup,
      mats,
      bucket
    );
    expect(res.cols).toBe(12);
    expect(res.rows).toBe(8);
    expect(overlayGroup.children.length).toBe(0);
    expect(unitsGroup.children.length).toBeGreaterThanOrEqual(11);
    const welcomeKeyLight = stageGroup.children.find(
      (c) => (c as THREE.DirectionalLight).isDirectionalLight && (c as THREE.DirectionalLight).castShadow
    ) as THREE.DirectionalLight | undefined;
    expect(welcomeKeyLight?.position.toArray()).toEqual([-10.5, 11.2, 6.2]);
    // Quantized toneJitter & motif InstancedMesh reuse: 96 tiles collapse into <= 80 board draw calls
    const reuseBucket = makeBucket();
    const reuseMats = new CardstockMaterialLibrary(reuseBucket);
    const reuseBoard = buildHexPopUpBookBoard({
      cols: 12,
      rows: 8,
      tiles: getWelcomeBookTiles(),
      overlay: { reachableCoords: [], attackableCoords: [], zocCoords: [], pathCoords: [] },
      mats: reuseMats,
      bucket: reuseBucket,
      includeDeskProps: true
    });
    expect(reuseBucket.materials.length).toBeLessThan(65);
    let boardDrawCalls = 0;
    reuseBoard.boardGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh || (o as THREE.InstancedMesh).isInstancedMesh) {
        boardDrawCalls += 1;
      }
    });
    expect(boardDrawCalls).toBeLessThanOrEqual(80);
    expect(res.riverAnimItems.length).toBeGreaterThan(0);
    expect(res.animatedItems.some((a) => a.kind === 'smoke_drift')).toBe(true);
    expect(res.animatedItems.some((a) => a.kind === 'air_hover')).toBe(true);

    const tiles = getWelcomeBookTiles();
    expect(tiles.length).toBe(12 * 8);
    const presentTerrains = new Set(tiles.map((t) => t.terrain));
    const expectedAllTerrains: readonly TerrainId[] = [
      'plain',
      'road',
      'river',
      'mud',
      'drawbridge',
      'mountain',
      'forest',
      'city',
      'factory',
      'airport',
      'com_tower',
      'hq',
      'pipe_wall',
      'pipe_seam'
    ];
    for (const t of expectedAllTerrains) {
      expect(presentTerrains.has(t)).toBe(true);
    }
  });

  it('culls distant 3D unit meshes via worldCenter broad-phase and lists actionable units/buildings & QuickFireConfirm cleanly', () => {
    const farBox = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshBasicMaterial());
    farBox.position.set(10, 0.2, 10);
    farBox.updateMatrixWorld(true);
    const hitGeo = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshBasicMaterial());
    hitGeo.position.set(0, 0.2, 0);
    hitGeo.updateMatrixWorld(true);

    const ray = new THREE.Ray(new THREE.Vector3(0, 5, 0), new THREE.Vector3(0, -1, 0));
    const picked = pickPaperGrid(ray, {
      cols: 6,
      rows: 6,
      modeHint: 'idle',
      unitTargets3D: [
        {
          coord: { x: 5, y: 5 },
          object: farBox,
          isAirborne: false,
          worldCenter: new THREE.Vector3(10, 0.2, 10),
          boundingRadius: 0.62
        },
        {
          coord: { x: 2, y: 2 },
          object: hitGeo,
          isAirborne: false,
          worldCenter: new THREE.Vector3(0, 0.2, 0),
          boundingRadius: 0.62
        }
      ]
    });
    expect(picked).toEqual({ x: 2, y: 2 });

    const state = createInitialStateFromMap(getBuiltinMap('campaign_2_3'), 42);
    const targets = listActionableTargets(state, 0);
    expect(targets.some((t) => t.kind === 'building')).toBe(true);
    expect(targets.filter((t) => t.kind === 'unit').length).toBeGreaterThanOrEqual(1);
    expect(targets[0]!.kind).toBe('unit');

    const res = handleInteraction(
      state,
      {
        mode: 'quick_aim_confirm',
        unitId: 'u_test',
        path: [{ x: 1, y: 1 }],
        dest: { x: 1, y: 1 },
        reachable: new Map(),
        target: { x: 2, y: 1 },
        forecast: { minDmg: 5, maxDmg: 6, minCounter: 1, maxCounter: 2, defenderHp: 10, isSeam: false }
      },
      'quick',
      { type: 'QuickFireConfirm' }
    );
    expect(res.uiState.mode).toBe('idle');
    expect(res.commandToDispatch).toEqual({
      type: 'Attack',
      unitId: 'u_test',
      path: [{ x: 1, y: 1 }],
      target: { x: 2, y: 1 }
    });

    expect(getFactionReadyAccentHex('crimson')).toBe(PAPER_PALETTE.factions.crimson[1]);
    expect(getFactionReadyAccentHex('azure')).toBe(PAPER_PALETTE.factions.azure[1]);
    expect(getFactionReadyAccentHex('soot')).toBe(PAPER_PALETTE.factions.soot[1]);
    expect(getFactionReadyAccentHex('neutral')).toBe(PAPER_PALETTE.factions.amber[1]);
  });

  it('builds railway tracks, buffer station, skipGtao 7-hex telegraph reticles, and 3D cardstock Boss cars in Node', () => {
    const bucket = makeBucket();
    const mats = new CardstockMaterialLibrary(bucket);
    const tiles = [];
    for (let gy = 0; gy < 6; gy++) {
      for (let gx = 0; gx < 10; gx++) {
        tiles.push({ gx, gy, terrain: (gy === 3 ? 'road' : 'plain') as 'road' | 'plain' });
      }
    }
    const boardRes = buildHexPopUpBookBoard({
      cols: 10,
      rows: 6,
      tiles,
      overlay: {
        reachableCoords: [],
        attackableCoords: [],
        zocCoords: [],
        pathCoords: []
      },
      railSpec: { railRow: 3, stationX: 1, endX: 9 },
      mats,
      bucket,
      includeDeskProps: false
    });
    const railMeshes: THREE.Mesh[] = [];
    boardRes.boardGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.userData.hexKind === 'rail_track') {
        railMeshes.push(o as THREE.Mesh);
      }
    });
    expect(railMeshes.length).toBeGreaterThan(4);
    for (const rm of railMeshes) {
      expect(rm.userData.skipGtao).toBe(true);
      expect(rm.geometry.getAttribute('color')).toBeDefined();
    }

    const overlayGroup = buildHexTacticalOverlay({
      cols: 10,
      rows: 6,
      tiles,
      overlay: {
        reachableCoords: [],
        attackableCoords: [],
        zocCoords: [],
        pathCoords: [],
        telegraphCoords: [{ x: 4, y: 3 }, { x: 3, y: 3 }, { x: 5, y: 3 }]
      },
      mats,
      bucket
    });
    const telegraphMeshes: THREE.Mesh[] = [];
    overlayGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.userData.overlayKind === 'boss_telegraph') {
        telegraphMeshes.push(o as THREE.Mesh);
      }
    });
    expect(telegraphMeshes.length).toBeGreaterThanOrEqual(3);
    for (const tm of telegraphMeshes) {
      expect(tm.userData.skipGtao).toBe(true);
    }

    const engineBuilt = buildCardstockBossCarModel('engine', false, mats, bucket);
    const boilerBuilt = buildCardstockBossCarModel('boiler', false, mats, bucket);
    const turretBuilt = buildCardstockBossCarModel('turret', false, mats, bucket);
    const turretWreck = buildCardstockBossCarModel('turret', true, mats, bucket);
    expect(engineBuilt.root.children.length).toBeGreaterThan(1);
    expect(boilerBuilt.root.children.length).toBeGreaterThan(1);
    expect(turretBuilt.turretPivot).not.toBeNull();
    expect(turretWreck.turretPivot).toBeNull();
    expect(engineBuilt.contactDecal.userData.skipGtao).toBe(true);
    for (const bossBuilt of [engineBuilt, boilerBuilt, turretBuilt]) {
      let bossPrintedCount = 0;
      bossBuilt.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m !== bossBuilt.contactDecal && (m.material as THREE.MeshLambertMaterial).map instanceof THREE.DataTexture) {
          bossPrintedCount++;
        }
      });
      expect(bossPrintedCount).toBeGreaterThan(0);
    }

    // Path arrows never cast shadows so hover arrows cannot leave ghost shadows; move overlays include crisp rim/borders
    const navOverlay = buildHexTacticalOverlay({
      cols: 10,
      rows: 6,
      tiles,
      overlay: {
        reachableCoords: [
          { x: 1, y: 1 },
          { x: 2, y: 1 }
        ],
        attackableCoords: [],
        zocCoords: [],
        pathCoords: [
          { x: 1, y: 1 },
          { x: 2, y: 1 }
        ]
      },
      mats,
      bucket
    });
    const pathMeshes: THREE.Mesh[] = [];
    const moveBorderMeshes: THREE.Mesh[] = [];
    navOverlay.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        if (o.userData.overlayKind === 'path') {
          pathMeshes.push(o as THREE.Mesh);
        } else if (o.userData.overlayKind === 'move_border') {
          moveBorderMeshes.push(o as THREE.Mesh);
        }
      }
    });
    expect(pathMeshes.length).toBeGreaterThanOrEqual(2);
    for (const pm of pathMeshes) {
      expect(pm.castShadow).toBe(false);
    }
    expect(moveBorderMeshes.length).toBeGreaterThan(4);
  });

  it('batches low-saturation cardstock wildflowers into 1 InstancedMesh on hex fringes and pre-allocates a fixed 3-lantern PointLight pool', () => {
    const bucket = makeBucket();
    const mats = new CardstockMaterialLibrary(bucket);
    const cols = 8;
    const rows = 5;
    const tiles = [];
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        let terrain: 'plain' | 'forest' | 'hq' | 'city' | 'factory' = 'plain';
        if (gx === 1 && gy === 1) terrain = 'hq';
        else if (gx === 6 && gy === 3) terrain = 'hq';
        else if (gx === 4 && gy === 2) terrain = 'city';
        else if (gx === 2 && gy === 4) terrain = 'factory';
        else if ((gx + gy) % 5 === 0) terrain = 'forest';
        tiles.push({ gx, gy, terrain });
      }
    }

    const res = buildHexPopUpBookBoard({
      cols,
      rows,
      tiles,
      overlay: { reachableCoords: [], attackableCoords: [], zocCoords: [], pathCoords: [] },
      mats,
      bucket,
      includeDeskProps: false
    });

    const flowerMeshes: THREE.InstancedMesh[] = [];
    res.boardGroup.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh && o.userData.hexKind === 'wildflower') {
        flowerMeshes.push(o as THREE.InstancedMesh);
      }
    });
    expect(flowerMeshes).toHaveLength(1);
    const flowerInst = flowerMeshes[0]!;
    expect(flowerInst.count).toBeGreaterThan(4);
    expect(flowerInst.castShadow).toBe(false);
    expect(flowerInst.userData.skipGtao).toBe(true);

    // Every wildflower sits near the outer fringe (radius >= 0.28 from hex center), leaving unit footprint clear
    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    for (let i = 0; i < flowerInst.count; i++) {
      flowerInst.getMatrixAt(i, m);
      pos.setFromMatrixPosition(m);
      const coord = worldToHex(pos.x, pos.z, cols, rows);
      if (!coord) continue;
      const center = hexToWorld(coord.x, coord.y, cols, rows);
      expect(Math.hypot(pos.x - center.wx, pos.z - center.wz)).toBeGreaterThanOrEqual(0.26);
    }

    // Lantern anchor selection prioritizes HQ -> City -> Factory and caps at pool size 3
    const anchors = selectBoardLanternAnchors(cols, rows, tiles);
    expect(anchors).toHaveLength(BOARD_LANTERN_POOL_SIZE);
    expect(anchors.filter((a) => a.priority === 3)).toHaveLength(2);
    expect(anchors.some((a) => a.priority === 2)).toBe(true);

    // Zero-PointLight shader lantern pool binds up to 3 slots cleanly without allocating THREE.PointLight
    mats.updateLanternAnchors(anchors.slice(0, 1));
    mats.updateLanternIntensity(0.72);
    const mockShader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: THREE.ShaderLib.lambert.vertexShader,
      fragmentShader: THREE.ShaderLib.lambert.fragmentShader
    } as unknown as THREE.WebGLProgramParametersWithUniforms;
    mats.paper(PAPER_PALETTE.cream).onBeforeCompile(mockShader, {} as THREE.WebGLRenderer);
    expect(mockShader.fragmentShader).toContain('uLanternPos');
    expect(mockShader.fragmentShader).toContain('uLanternIntensity');
    expect(mockShader.uniforms.uLanternIntensity?.value).toBeCloseTo(0.72, 4);
    const slots = mockShader.uniforms.uLanternPos?.value as THREE.Vector4[];
    expect(slots).toHaveLength(BOARD_LANTERN_POOL_SIZE);
    expect(slots[0]!.w).toBe(1);
    expect(slots[1]!.w).toBe(0);
    expect(slots[2]!.w).toBe(0);
  });
});

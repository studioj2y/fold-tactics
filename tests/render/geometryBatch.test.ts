import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CardstockMaterialLibrary,
  applyVertexCreviceAO,
  type CardstockDisposableBucket
} from '../../src/render/CardstockMaterial';
import {
  buildCardstockBossCarModel,
  buildCardstockTerrainProp,
  buildCardstockUnitModel
} from '../../src/render/CardstockModels';
import {
  buildNonDestructiveStaticBatches,
  mergeStaticMeshesInGroup,
  mergeTransparentOverlayMeshes
} from '../../src/render/geometryBatch';
import { PAPER_PALETTE } from '../../src/render/palette';

function makeBucket(): CardstockDisposableBucket {
  return { geometries: [], materials: [], textures: [] };
}

function countMeshes(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) count += 1;
  });
  return count;
}

describe('geometryBatch & CardstockModels draw-call collapse', () => {
  it('normalizes mixed attributes (indexed/non-indexed, missing normal/uv/color) and bakes nested transforms', () => {
    const bucket = makeBucket();
    const root = new THREE.Group();
    root.position.set(10, 2, -5);
    root.rotation.y = Math.PI * 0.25;

    const mat = new THREE.MeshLambertMaterial({ color: PAPER_PALETTE.cream, vertexColors: true });

    // Indexed BoxGeometry with normal & uv, NO color
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    boxGeo.deleteAttribute('color');
    const childGroup = new THREE.Group();
    childGroup.position.set(2, 0, 0);
    childGroup.rotation.y = Math.PI * 0.5;
    const m1 = new THREE.Mesh(boxGeo, mat);
    m1.position.set(0, 1, 0);
    m1.castShadow = true;
    m1.receiveShadow = true;
    m1.userData.hexKind = 'tile';
    childGroup.add(m1);
    root.add(childGroup);

    // Non-indexed single triangle with ONLY position (no normal, no uv, no color)
    const rawGeo = new THREE.BufferGeometry();
    rawGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3)
    );
    const m2 = new THREE.Mesh(rawGeo, mat);
    m2.position.set(-3, 0.5, 1);
    m2.castShadow = true;
    m2.receiveShadow = true;
    m2.userData.hexKind = 'tile';
    root.add(m2);

    mergeStaticMeshesInGroup(root, bucket);

    // Empty childGroup pruned; 2 meshes merged into 1
    expect(root.children).toHaveLength(1);
    expect(bucket.geometries).toHaveLength(1);

    const merged = root.children[0] as THREE.Mesh;
    expect(merged.isMesh).toBe(true);
    expect(merged.userData.hexKind).toBe('tile');
    expect(merged.castShadow).toBe(true);
    expect(merged.receiveShadow).toBe(true);

    const pos = merged.geometry.getAttribute('position');
    const norm = merged.geometry.getAttribute('normal');
    const uv = merged.geometry.getAttribute('uv');
    const color = merged.geometry.getAttribute('color');
    expect(pos.count).toBe(36 + 3);
    expect(norm.count).toBe(39);
    expect(uv.count).toBe(39);
    expect(color.count).toBe(39);

    // m2 vertex 0 was at (-3, 0.5, 1) relative to root (root transform is NOT baked into vertices)
    const lastTriStart = 36;
    expect(pos.getX(lastTriStart)).toBeCloseTo(-3, 4);
    expect(pos.getY(lastTriStart)).toBeCloseTo(0.5, 4);
    expect(pos.getZ(lastTriStart)).toBeCloseTo(1, 4);

    // m2 defaulted vertex color to (1, 1, 1) and uv to (0, 0)
    expect(color.getX(lastTriStart)).toBeCloseTo(1, 5);
    expect(color.getY(lastTriStart)).toBeCloseTo(1, 5);
    expect(color.getZ(lastTriStart)).toBeCloseTo(1, 5);
    expect(uv.getX(lastTriStart)).toBeCloseTo(0, 5);
    expect(uv.getY(lastTriStart)).toBeCloseTo(0, 5);

    // m1 vertex positions were baked via childGroup transform (2,0,0) + local (0,1,0)
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i < 36; i++) {
      minX = Math.min(minX, pos.getX(i));
      maxX = Math.max(maxX, pos.getX(i));
    }
    expect(minX).toBeCloseTo(1.5, 4);
    expect(maxX).toBeCloseTo(2.5, 4);
  });

  it('preserves skipSet, skipGtao, animated, noMerge, transparent, and InstancedMesh nodes', () => {
    const bucket = makeBucket();
    const root = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: PAPER_PALETTE.kraft });
    const transMat = new THREE.MeshLambertMaterial({
      color: PAPER_PALETTE.ivory,
      transparent: true,
      opacity: 0.5
    });

    const a = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), mat);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), mat);
    const skipNode = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), mat);
    const gtaoNode = new THREE.Group();
    gtaoNode.userData.skipGtao = true;
    gtaoNode.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), mat));
    const animNode = new THREE.Group();
    animNode.userData.animated = true;
    animNode.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), mat));
    const noMergeNode = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), mat);
    noMergeNode.userData.noMerge = true;
    const transNode = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), transMat);
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), mat, 2);

    root.add(a, b, skipNode, gtaoNode, animNode, noMergeNode, transNode, inst);

    mergeStaticMeshesInGroup(root, bucket, new Set([skipNode]));

    expect(root.children).toContain(skipNode);
    expect(root.children).toContain(gtaoNode);
    expect(root.children).toContain(animNode);
    expect(root.children).toContain(noMergeNode);
    expect(root.children).toContain(transNode);
    expect(root.children).toContain(inst);
    expect(root.children).not.toContain(a);
    expect(root.children).not.toContain(b);
    // 1 merged mesh + 6 preserved children
    expect(root.children).toHaveLength(7);
  });

  it('bakes deterministic warm/cool toneJitter into vertex colors while keeping material count collapsed', () => {
    const warm = new THREE.BoxGeometry(0.4, 0.4, 0.4);
    const cool = new THREE.BoxGeometry(0.4, 0.4, 0.4);
    const base = new THREE.BoxGeometry(0.4, 0.4, 0.4);

    applyVertexCreviceAO(base, { minAo: 0.78 });
    applyVertexCreviceAO(warm, { minAo: 0.78, toneJitter: 0.04 });
    applyVertexCreviceAO(cool, { minAo: 0.78, toneJitter: -0.04 });

    const pos = base.getAttribute('position');
    let bottomIdx = -1;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < 0) {
        bottomIdx = i;
        break;
      }
    }
    expect(bottomIdx).toBeGreaterThanOrEqual(0);

    const cBase = base.getAttribute('color');
    const cWarm = warm.getAttribute('color');
    const cCool = cool.getAttribute('color');

    // Warm shifts red up more than blue; cool shifts luminance down & relatively cooler
    expect(cWarm.getX(bottomIdx)).toBeGreaterThan(cBase.getX(bottomIdx));
    expect(cCool.getX(bottomIdx)).toBeLessThan(cBase.getX(bottomIdx));
    expect(cWarm.getX(bottomIdx) / cWarm.getZ(bottomIdx)).toBeGreaterThan(
      cCool.getX(bottomIdx) / cCool.getZ(bottomIdx)
    );
    expect(cWarm.getZ(bottomIdx)).toBeLessThanOrEqual(1);
    for (let i = 0; i < cWarm.count; i++) {
      expect(cWarm.getX(i)).toBeGreaterThanOrEqual(0.01);
      expect(cWarm.getX(i)).toBeLessThanOrEqual(1);
      expect(cCool.getZ(i)).toBeGreaterThanOrEqual(0.01);
      expect(cCool.getZ(i)).toBeLessThanOrEqual(1);
    }

    // Repeated material lookups across all unit types share palette/motif materials (no per-part material bloat)
    const libBucket = makeBucket();
    const callerBucket = makeBucket();
    const mats = new CardstockMaterialLibrary(libBucket);
    const allUnits = ['LT', 'LEV', 'WLK', 'INF', 'HOW', 'FLK', 'EXO', 'SCT', 'SUP', 'HOV', 'KAT', 'GUN'] as const;
    for (const kind of allUnits) {
      buildCardstockUnitModel(kind, 'crimson', mats, callerBucket);
    }
    // 12 unit kinds of the same faction share <= 18 library materials total (previously ~56 with per-part toneJitter)
    expect(libBucket.materials.length).toBeLessThanOrEqual(18);
  });

  it('collapses draw calls across terrain props, units (including CO kits), and boss cars while keeping pivots/animatedParts independent', () => {
    const bucket = makeBucket();
    const mats = new CardstockMaterialLibrary(bucket);

    const factory = buildCardstockTerrainProp('factory', 'crimson', mats, bucket);
    const hq = buildCardstockTerrainProp('hq', 'azure', mats, bucket);
    const forest = buildCardstockTerrainProp('forest_a', 'neutral', mats, bucket);

    // Pre-batch factory had ~21 meshes; hq ~25; forest_a ~17. Now each collapses to <= 12 meshes (incl. contactDecal + animatedParts)
    expect(countMeshes(factory.root)).toBeLessThanOrEqual(14);
    expect(countMeshes(hq.root)).toBeLessThanOrEqual(8);
    expect(countMeshes(forest.root)).toBeLessThanOrEqual(7);
    expect(factory.animatedParts.length).toBe(2);
    expect(factory.contactDecal.parent).toBe(factory.root);

    const levCo = buildCardstockUnitModel('LEV', 'azure', mats, bucket, {
      coId: 'ariel',
      isPrimaryCo: true
    });
    const wlkCo = buildCardstockUnitModel('WLK', 'crimson', mats, bucket, {
      coId: 'blaze',
      isPrimaryCo: true
    });
    const gunCo = buildCardstockUnitModel('GUN', 'azure', mats, bucket, {
      coId: 'celine',
      isPrimaryCo: true
    });

    // LEV + ariel CO kit pre-batch had ~38 meshes -> collapses to <= 16
    expect(countMeshes(levCo.root)).toBeLessThanOrEqual(16);
    // WLK + blaze CO kit pre-batch had ~37 meshes -> collapses to <= 11
    expect(countMeshes(wlkCo.root)).toBeLessThanOrEqual(11);
    expect(levCo.turretPivot).not.toBeNull();
    levCo.turretPivot!.rotation.y = 0.85;
    expect(levCo.turretPivot!.rotation.y).toBeCloseTo(0.85, 5);
    expect(gunCo.animatedParts.length).toBe(1);
    expect(gunCo.contactDecal.parent).toBe(gunCo.root);

    const engineBoss = buildCardstockBossCarModel('engine', false, mats, bucket);
    const turretBoss = buildCardstockBossCarModel('turret', false, mats, bucket);

    // Engine boss had 17 meshes (incl. 8 wheels + 2 bumpers + 2 puffs) -> collapses to <= 10
    expect(countMeshes(engineBoss.root)).toBeLessThanOrEqual(10);
    // Turret boss had 18 meshes -> collapses to <= 12
    expect(countMeshes(turretBoss.root)).toBeLessThanOrEqual(12);
    expect(turretBoss.turretPivot).not.toBeNull();
    turretBoss.turretPivot!.rotation.y = -0.6;
    expect(turretBoss.turretPivot!.rotation.y).toBeCloseTo(-0.6, 5);
    expect(engineBoss.animatedParts.length).toBe(2);
    expect(engineBoss.contactDecal.parent).toBe(engineBoss.root);
    expect(engineBoss.bodyPivot.children.length).toBeGreaterThan(2);
  });

  it('batches multi-color cardstock meshes and contact decals non-destructively and collapses transparent overlays', () => {
    const libBucket = makeBucket();
    const mats = new CardstockMaterialLibrary(libBucket);
    const srcRoot = new THREE.Group();
    const targetGroup = new THREE.Group();
    const batchBucket = makeBucket();

    const m1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mats.paper('#C85652'));
    const m2 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mats.paper('#5882A6'));
    m2.position.set(2, 0, 0);
    const animSkip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mats.paper('#D9A441'));
    const d1 = mats.createContactAoDecal(0.3, 0.3, 0.85, batchBucket);
    const d2 = mats.createContactAoDecal(0.3, 0.3, 0.85, batchBucket);
    d2.position.set(2, 0, 0);
    srcRoot.add(m1, m2, animSkip, d1, d2);

    const hidden = buildNonDestructiveStaticBatches(
      srcRoot,
      targetGroup,
      batchBucket,
      new Set([animSkip]),
      { bakePaperColor: true, includeContactDecals: true }
    );
    expect(hidden).toHaveLength(4);
    expect(m1.visible).toBe(false);
    expect(m2.visible).toBe(false);
    expect(d1.visible).toBe(false);
    expect(d2.visible).toBe(false);
    expect(animSkip.visible).toBe(true);
    // 2 opaque meshes (different colors) -> 1 baked paper mesh; 2 decals -> 1 decal mesh
    expect(countMeshes(targetGroup)).toBe(2);

    // Overlay merge collapses repeated transparent border/wafer meshes by material + overlayKind
    const overlayRoot = new THREE.Group();
    const overlayMat = new THREE.MeshBasicMaterial({ color: '#3F9AD2', transparent: true, opacity: 0.4 });
    const o1 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), overlayMat);
    const o2 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), overlayMat);
    const o3 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), overlayMat);
    o1.userData.overlayKind = 'washi';
    o2.userData.overlayKind = 'washi';
    o3.userData.overlayKind = 'washi';
    overlayRoot.add(o1, o2, o3);
    mergeTransparentOverlayMeshes(overlayRoot, batchBucket);
    expect(countMeshes(overlayRoot)).toBe(1);
    const mergedOverlay = overlayRoot.children[0] as THREE.Mesh;
    expect(mergedOverlay.userData.skipGtao).toBe(true);
    expect(mergedOverlay.userData.overlayKind).toBe('washi');
  });
});

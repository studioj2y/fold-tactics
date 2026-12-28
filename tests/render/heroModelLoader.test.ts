import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CardstockMaterialLibrary, type CardstockDisposableBucket } from '../../src/render/CardstockMaterial';
import {
  HERO_ASSET_URLS,
  HeroModelLibrary,
  bossPartToHeroKey,
  isHeroUnitKind,
  resolveHeroPaperMaterial,
  unitKindToHeroKey
} from '../../src/render/HeroModelLoader';
import { buildCardstockTerrainProp, buildCardstockUnitModel } from '../../src/render/CardstockModels';

function makeBucket(): CardstockDisposableBucket {
  return { geometries: [], materials: [], textures: [] };
}

function makeFakeGlbTemplate(includeChildName?: string): THREE.Group {
  const root = new THREE.Group();
  const hullGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
  const mat = new THREE.MeshStandardMaterial({ name: 'MAT_FactionMain' });
  const hull = new THREE.Mesh(hullGeo, mat);
  hull.name = 'Hull';
  root.add(hull);
  if (includeChildName) {
    const childMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.04, 0.4),
      new THREE.MeshStandardMaterial({ name: 'MAT_Brass' })
    );
    childMesh.name = includeChildName;
    childMesh.position.set(0, 0.34, 0);
    root.add(childMesh);
  }
  return root;
}

describe('R2.2 & R2.3 HeroModelLoader + Visual Damage / Capture States', () => {
  it('maps Batch 1 hero unit & boss keys and resolves paper materials without pure black', () => {
    expect(Object.keys(HERO_ASSET_URLS)).toHaveLength(7);
    expect(isHeroUnitKind('INF')).toBe(true);
    expect(isHeroUnitKind('EXO')).toBe(true);
    expect(isHeroUnitKind('WLK')).toBe(true);
    expect(isHeroUnitKind('GUN')).toBe(true);
    expect(isHeroUnitKind('LT')).toBe(false);
    expect(unitKindToHeroKey('WLK')).toBe('unit_WLK');
    expect(unitKindToHeroKey('LT')).toBeNull();
    expect(bossPartToHeroKey('turret')).toBe('boss_turret');

    const bucket = makeBucket();
    const mats = new CardstockMaterialLibrary(bucket);
    for (const slot of ['MAT_FactionMain', 'MAT_FactionLight', 'MAT_FactionDark', 'MAT_Ivory', 'MAT_Kraft', 'MAT_Brass', 'MAT_EmissiveAmber', 'MAT_Steel']) {
      const m = resolveHeroPaperMaterial(slot, 'azure', false, mats) as THREE.MeshLambertMaterial;
      expect(m.color.getHex()).not.toBe(0x000000);
    }
  });

  it('instantiates squad formations for INF/EXO, spinning rotor for GUN, and turretPivot for boss_turret', () => {
    const lib = new HeroModelLibrary();
    const bucket = makeBucket();
    const mats = new CardstockMaterialLibrary(bucket);

    lib.registerTemplate('unit_INF', makeFakeGlbTemplate());
    lib.registerTemplate('unit_GUN', makeFakeGlbTemplate('Rotor'));
    lib.registerTemplate('boss_turret', makeFakeGlbTemplate('Turret'));

    const inf3 = lib.instantiateHeroUnit('INF', 'crimson', mats, bucket, { countOverride: 3 });
    const inf1 = lib.instantiateHeroUnit('INF', 'crimson', mats, bucket, { countOverride: 1 });
    expect(inf3).not.toBeNull();
    expect(inf1).not.toBeNull();
    expect(inf3!.hullPivot.children).toHaveLength(3);
    expect(inf1!.hullPivot.children).toHaveLength(1);

    const gun = lib.instantiateHeroUnit('GUN', 'azure', mats, bucket);
    expect(gun).not.toBeNull();
    expect(gun!.animatedParts.some((p) => p.userData.animKind === 'rotor_spin')).toBe(true);

    const turret = lib.instantiateHeroBossCar('turret', false, mats, bucket);
    expect(turret).not.toBeNull();
    expect(turret!.turretPivot).not.toBeNull();
    expect(lib.instantiateHeroBossCar('turret', true, mats, bucket)).toBeNull();
  });

  it('attaches damaged cotton-paper smoke puffs on HP <= 50 units and capture contention tags / flags on buildings', () => {
    const bucket = makeBucket();
    const mats = new CardstockMaterialLibrary(bucket);

    const healthy = buildCardstockUnitModel('LT', 'crimson', mats, bucket, { damaged: false });
    const damaged = buildCardstockUnitModel('LT', 'crimson', mats, bucket, { damaged: true });
    expect(healthy.animatedParts.some((p) => p.userData.damageSmoke === true)).toBe(false);
    expect(damaged.animatedParts.some((p) => p.userData.damageSmoke === true)).toBe(true);

    const contested = buildCardstockTerrainProp('city', 'neutral', mats, bucket, {
      captureProgress: 10,
      capturingFaction: 'crimson'
    });
    let foundTag = false;
    contested.root.traverse((o) => {
      if (o.userData.captureTag === true) foundTag = true;
    });
    expect(foundTag).toBe(true);

    const captured = buildCardstockTerrainProp('city', 'crimson', mats, bucket, {
      animateCaptureFlag: true
    });
    expect(captured.captureFlag).not.toBeNull();
    expect(captured.animatedParts).toContain(captured.captureFlag);
  });
});

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { BossPartId, CoId, FactionId, UnitTypeId } from '../core/types';
import {
  type CardstockDisposableBucket,
  type CardstockMaterialLibrary
} from './CardstockMaterial';
import type { BuiltCardstockBossCar, BuiltCardstockUnit } from './CardstockModels';
import { PAPER_ACTED_TINT_HEX, PAPER_PALETTE } from './palette';

export type HeroUnitKind = UnitTypeId;
export type HeroAssetKey =
  | 'unit_INF'
  | 'unit_EXO'
  | 'unit_SCT'
  | 'unit_SUP'
  | 'unit_LT'
  | 'unit_HOV'
  | 'unit_WLK'
  | 'unit_LEV'
  | 'unit_HOW'
  | 'unit_KAT'
  | 'unit_FLK'
  | 'unit_GUN'
  | 'boss_engine'
  | 'boss_boiler'
  | 'boss_turret';

export const HERO_ASSET_URLS: Readonly<Record<HeroAssetKey, string>> = {
  unit_INF: '/assets/models/unit_INF.glb',
  unit_EXO: '/assets/models/unit_EXO.glb',
  unit_SCT: '/assets/models/unit_SCT.glb',
  unit_SUP: '/assets/models/unit_SUP.glb',
  unit_LT: '/assets/models/unit_LT.glb',
  unit_HOV: '/assets/models/unit_HOV.glb',
  unit_WLK: '/assets/models/unit_WLK.glb',
  unit_LEV: '/assets/models/unit_LEV.glb',
  unit_HOW: '/assets/models/unit_HOW.glb',
  unit_KAT: '/assets/models/unit_KAT.glb',
  unit_FLK: '/assets/models/unit_FLK.glb',
  unit_GUN: '/assets/models/unit_GUN.glb',
  boss_engine: '/assets/models/boss_engine.glb',
  boss_boiler: '/assets/models/boss_boiler.glb',
  boss_turret: '/assets/models/boss_turret.glb'
};

const HERO_UNIT_SCALE: Readonly<Record<UnitTypeId, number>> = {
  INF: 0.94,
  EXO: 0.92,
  SCT: 0.90,
  SUP: 0.90,
  LT: 0.92,
  HOV: 0.92,
  WLK: 0.92,
  LEV: 0.98,
  HOW: 0.92,
  KAT: 0.92,
  FLK: 0.92,
  GUN: 0.95
};

const HERO_UNIT_DECAL_RADIUS: Readonly<Record<UnitTypeId, number>> = {
  INF: 0.32,
  EXO: 0.32,
  SCT: 0.32,
  SUP: 0.34,
  LT: 0.36,
  HOV: 0.38,
  WLK: 0.34,
  LEV: 0.46,
  HOW: 0.36,
  KAT: 0.36,
  FLK: 0.35,
  GUN: 0.30
};

export function isHeroUnitKind(kind: UnitTypeId): kind is HeroUnitKind {
  return `unit_${kind}` in HERO_ASSET_URLS;
}

export function unitKindToHeroKey(kind: UnitTypeId): HeroAssetKey | null {
  if (!isHeroUnitKind(kind)) return null;
  return `unit_${kind}` as HeroAssetKey;
}

export function bossPartToHeroKey(part: BossPartId): HeroAssetKey {
  return `boss_${part}` as HeroAssetKey;
}

const ACTED_MUTE_COLOR = new THREE.Color(PAPER_ACTED_TINT_HEX);

function muteHex(hex: string, acted: boolean): string {
  if (!acted) return hex;
  return `#${new THREE.Color(hex).lerp(ACTED_MUTE_COLOR, 0.66).getHexString()}`;
}

/**
 * 将 Blender Hero GLB 中的语义材质槽映射到 CardstockMaterialLibrary 缓存纸艺材质，
 * 保证与程序化立体书棋盘拥有一致的零纯黑暖色、哑光粗糙度与顶点缝隙 AO。
 */
export function resolveHeroPaperMaterial(
  matName: string,
  faction: FactionId,
  acted: boolean,
  mats: CardstockMaterialLibrary
): THREE.Material {
  const ramp = PAPER_PALETTE.factions[faction] ?? PAPER_PALETTE.factions.crimson;
  if (matName.startsWith('MAT_FactionMain')) {
    return mats.paper(muteHex(ramp[1], acted), { roughness: 0.91, edgeStrength: 0.18, motif: 'armor_plate' });
  }
  if (matName.startsWith('MAT_FactionLight')) {
    return mats.paper(muteHex(ramp[2], acted), { roughness: 0.90, edgeStrength: 0.18, motif: 'armor_plate' });
  }
  if (matName.startsWith('MAT_FactionDark')) {
    return mats.paper(muteHex(ramp[0], acted), { roughness: 0.93, edgeStrength: 0.16, motif: 'armor_plate' });
  }
  if (matName.startsWith('MAT_Ivory')) {
    return mats.paper(muteHex(PAPER_PALETTE.ivory, acted), { roughness: 0.92, edgeStrength: 0.16 });
  }
  if (matName.startsWith('MAT_Kraft')) {
    return mats.paper(muteHex(PAPER_PALETTE.kraft, acted), { roughness: 0.94, edgeStrength: 0.18 });
  }
  if (matName.startsWith('MAT_Brass')) {
    return mats.paper(muteHex(PAPER_PALETTE.factions.amber[1], acted), { roughness: 0.80, edgeStrength: 0.22 });
  }
  if (matName.startsWith('MAT_EmissiveAmber')) {
    return mats.paper(PAPER_PALETTE.thunderPaper, { roughness: 0.72, edgeStrength: 0.24, translucency: 0.45 });
  }
  return mats.paper(muteHex(PAPER_PALETTE.slateDark, acted), { roughness: 0.88, edgeStrength: 0.16, motif: 'armor_plate' });
}

const SQUAD_OFFSETS: Readonly<Record<1 | 2 | 3, readonly (readonly [number, number, number])[]>> = {
  1: [[0, 0, 0]],
  2: [
    [-0.125, 0, -0.055],
    [0.125, 0, 0.065]
  ],
  3: [
    [0, 0, -0.115],
    [-0.135, 0, 0.095],
    [0.135, 0, 0.095]
  ]
};

/**
 * 异步预载并缓存 Batch 1 Blender Hero GLB 模板；在 Node / 离线或资源未就绪时静默回退至程序化积木模型。
 */
export class HeroModelLibrary {
  private readonly templates = new Map<HeroAssetKey, THREE.Group>();
  private loadingStarted = false;
  private readonly listeners = new Set<() => void>();

  public hasTemplate(key: HeroAssetKey): boolean {
    return this.templates.has(key);
  }

  public getLoadedCount(): number {
    return this.templates.size;
  }

  public registerTemplate(key: HeroAssetKey, scene: THREE.Group): void {
    this.templates.set(key, scene);
  }

  public onLoaded(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  public preloadInBrowser(): void {
    if (this.loadingStarted || typeof window === 'undefined' || typeof fetch !== 'function') {
      return;
    }
    this.loadingStarted = true;
    const loader = new GLTFLoader();
    const entries = Object.entries(HERO_ASSET_URLS) as [HeroAssetKey, string][];
    let remaining = entries.length;
    let loadedAny = false;

    const finishOne = () => {
      remaining -= 1;
      if (remaining === 0 && loadedAny) {
        for (const cb of this.listeners) {
          cb();
        }
      }
    };

    for (const [key, url] of entries) {
      loader.load(
        url,
        (gltf) => {
          this.templates.set(key, gltf.scene);
          loadedAny = true;
          finishOne();
        },
        undefined,
        () => {
          // 离线或缺失时静默降级至程序化模型
          finishOne();
        }
      );
    }
  }

  private cloneWithPaperMaterials(
    template: THREE.Group,
    faction: FactionId,
    acted: boolean,
    mats: CardstockMaterialLibrary
  ): THREE.Group {
    const clone = template.clone(true);
    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const srcMat = mesh.material;
      if (Array.isArray(srcMat)) {
        mesh.material = srcMat.map((m) =>
          resolveHeroPaperMaterial(m.name || '', faction, acted, mats)
        );
      } else if (srcMat) {
        mesh.material = resolveHeroPaperMaterial(srcMat.name || '', faction, acted, mats);
      }
    });
    return clone;
  }

  public instantiateHeroUnit(
    kind: HeroUnitKind,
    faction: FactionId,
    mats: CardstockMaterialLibrary,
    bucket: CardstockDisposableBucket,
    opts?: {
      readonly countOverride?: 1 | 2 | 3;
      readonly acted?: boolean;
      readonly coId?: CoId;
    }
  ): BuiltCardstockUnit | null {
    const key = unitKindToHeroKey(kind);
    if (!key) return null;
    const template = this.templates.get(key);
    if (!template) return null;

    const acted = Boolean(opts?.acted);
    const count: 1 | 2 | 3 = opts?.countOverride ?? 3;
    const root = new THREE.Group();
    const hullPivot = new THREE.Group();
    root.add(hullPivot);

    const isAir = kind === 'GUN';
    const decalR = HERO_UNIT_DECAL_RADIUS[kind] ?? 0.34;
    const contactDecal = mats.createContactAoDecal(decalR, decalR * 0.88, isAir ? 0.42 : 0.78, bucket);
    contactDecal.position.set(0.015, 0.002, 0.015);
    root.add(contactDecal);

    const animatedParts: THREE.Group[] = [];

    if (kind === 'INF' || kind === 'EXO') {
      const offsets = SQUAD_OFFSETS[count];
      const scale = HERO_UNIT_SCALE[kind];
      for (const [ox, oy, oz] of offsets) {
        const fig = this.cloneWithPaperMaterials(template, faction, acted, mats);
        fig.position.set(ox, oy, oz);
        fig.scale.setScalar(scale);
        hullPivot.add(fig);
      }
    } else {
      const model = this.cloneWithPaperMaterials(template, faction, acted, mats);
      model.scale.setScalar(HERO_UNIT_SCALE[kind] ?? 0.92);
      if (kind === 'GUN') {
        const rotorObj = model.getObjectByName('Rotor');
        if (rotorObj) {
          const rotorGroup = new THREE.Group();
          rotorGroup.position.copy(rotorObj.position);
          rotorObj.position.set(0, 0, 0);
          rotorObj.parent?.add(rotorGroup);
          rotorGroup.add(rotorObj);
          rotorGroup.userData.animKind = 'rotor_spin';
          animatedParts.push(rotorGroup);
        }
      }
      hullPivot.add(model);
    }

    if (opts?.coId) {
      hullPivot.scale.multiplyScalar(1.08);
    }

    return {
      root,
      hullPivot,
      turretPivot: null,
      contactDecal,
      animatedParts
    };
  }

  public instantiateHeroBossCar(
    partId: BossPartId,
    destroyed: boolean,
    mats: CardstockMaterialLibrary,
    bucket: CardstockDisposableBucket
  ): BuiltCardstockBossCar | null {
    if (destroyed) {
      return null;
    }
    const key = bossPartToHeroKey(partId);
    const template = this.templates.get(key);
    if (!template) return null;

    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const contactDecal = mats.createContactAoDecal(0.86, 0.34, 0.78, bucket);
    contactDecal.position.set(0, 0.002, 0.015);
    root.add(contactDecal);

    const cloned = this.cloneWithPaperMaterials(template, 'soot', false, mats);
    bodyPivot.add(cloned);

    let turretPivot: THREE.Group | null = null;
    if (partId === 'turret') {
      const turretObj = cloned.getObjectByName('Turret');
      if (turretObj) {
        turretPivot = new THREE.Group();
        turretPivot.position.copy(turretObj.position);
        turretObj.position.set(0, 0, 0);
        turretObj.parent?.add(turretPivot);
        turretPivot.add(turretObj);
      }
    }

    return {
      root,
      bodyPivot,
      turretPivot,
      contactDecal,
      animatedParts: []
    };
  }
}

export const sharedHeroModelLibrary = new HeroModelLibrary();

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  applyVertexCreviceAO,
  ensurePaperGeometryAO,
  type CardstockDisposableBucket,
  type CardstockMaterialLibrary
} from './CardstockMaterial';
import { mergeStaticMeshesInGroup } from './geometryBatch';
import type { PaperPrintMotif } from './PaperPrintAtlas';
import { HEX_DIR_ANGLES_RAD, HEX_PROP_MAX_RADIUS } from './hexGeometry';
import { isHeroUnitKind, sharedHeroModelLibrary } from './HeroModelLoader';
import type { BossPartId, CoId, FactionId, UnitTypeId } from '../core/types';
import { PAPER_ACTED_TINT_HEX, PAPER_PALETTE } from './palette';

export type CardstockTerrainModelKind =
  | 'mountain_a'
  | 'mountain_b'
  | 'forest_a'
  | 'forest_b'
  | 'factory'
  | 'hq'
  | 'com_tower'
  | 'city'
  | 'airport'
  | 'pipe_wall'
  | 'pipe_seam'
  | 'mud';

export type StageATerrainModelKind = CardstockTerrainModelKind;

export type CardstockUnitModelKind = UnitTypeId;
export type StageAUnitModelKind = CardstockUnitModelKind;

export interface CardstockUnitBuildOptions {
  readonly countOverride?: 1 | 2 | 3;
  readonly acted?: boolean;
  readonly damaged?: boolean;
  readonly coId?: CoId;
  readonly isPrimaryCo?: boolean;
}

const ACTED_MUTE_COLOR = new THREE.Color(PAPER_ACTED_TINT_HEX);

function muteActedHex(colorHex: string, acted: boolean): string {
  if (!acted) return colorHex;
  return `#${new THREE.Color(colorHex).lerp(ACTED_MUTE_COLOR, 0.66).getHexString()}`;
}

export interface CardstockTerrainBuildOptions {
  readonly occupied?: boolean;
  readonly sameTerrainDirs?: readonly number[];
  readonly skipContactDecal?: boolean;
  readonly captureProgress?: number;
  readonly capturingFaction?: FactionId;
  readonly animateCaptureFlag?: boolean;
}

export interface CardstockUnitMountOffset {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
}

export interface BuiltCardstockTerrain {
  readonly root: THREE.Group;
  readonly contactDecal: THREE.Mesh;
  readonly animatedParts: readonly THREE.Group[];
  readonly unitMountOffset: CardstockUnitMountOffset;
  readonly captureFlag?: THREE.Group | null;
}

export interface BuiltCardstockUnit {
  readonly root: THREE.Group;
  readonly hullPivot: THREE.Group;
  readonly turretPivot: THREE.Group | null;
  readonly contactDecal: THREE.Mesh;
  readonly animatedParts: readonly THREE.Group[];
}

function partToneJitter(seedKey: number, amplitude = 0.036): number {
  const s = Math.sin(seedKey * 12.9898 + 78.233) * 43758.5453;
  const frac = s - Math.floor(s);
  return (frac - 0.5) * 2 * amplitude;
}

function applyBoxPrintUVs<T extends THREE.BufferGeometry>(geo: T, scale = 1.85): T {
  const pos = geo.getAttribute('position');
  if (!pos) return geo;
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  const norm = geo.getAttribute('normal');
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = norm ? Math.abs(norm.getX(i)) : 0;
    const ny = norm ? Math.abs(norm.getY(i)) : 1;
    const nz = norm ? Math.abs(norm.getZ(i)) : 0;
    if (ny >= nx && ny >= nz) {
      uvs[i * 2] = x * scale + 0.5;
      uvs[i * 2 + 1] = z * scale + 0.5;
    } else if (nx >= nz) {
      uvs[i * 2] = z * scale + 0.5;
      uvs[i * 2 + 1] = y * scale + 0.5;
    } else {
      uvs[i * 2] = x * scale + 0.5;
      uvs[i * 2 + 1] = y * scale + 0.5;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

function addPart<T extends THREE.BufferGeometry>(
  parent: THREE.Object3D,
  geo: T,
  mat: THREE.Material,
  bucket: CardstockDisposableBucket,
  opts?: {
    readonly minAo?: number;
    readonly concaveBias?: number;
    readonly toneJitter?: number;
    readonly cast?: boolean;
    readonly receive?: boolean;
  }
): THREE.Mesh {
  if (geo instanceof THREE.ExtrudeGeometry) {
    applyBoxPrintUVs(geo, 1.85);
  }
  applyVertexCreviceAO(geo, {
    minAo: opts?.minAo ?? 0.78,
    concaveBias: opts?.concaveBias ?? 0.08,
    toneJitter: opts?.toneJitter
  });
  ensurePaperGeometryAO(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = opts?.cast ?? true;
  mesh.receiveShadow = opts?.receive ?? true;
  parent.add(mesh);
  bucket.geometries.push(geo);
  return mesh;
}

const DEFAULT_MOUNT_OFFSET: CardstockUnitMountOffset = { x: 0, y: 0, z: 0, scale: 1 };

function addSnowCappedPeak(
  parent: THREE.Object3D,
  x: number,
  z: number,
  r: number,
  h: number,
  rot: number,
  segs: number,
  rockMat: THREE.Material,
  snowMat: THREE.Material,
  bucket: CardstockDisposableBucket,
  rockJitter = 0,
  snowJitter = 0
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  parent.add(g);

  const bodyGeo = new THREE.ConeGeometry(r, h, segs, 1, false);
  bodyGeo.translate(0, h * 0.5, 0);
  addPart(g, bodyGeo, rockMat, bucket, { minAo: 0.72, toneJitter: rockJitter });

  if (h >= 0.52) {
    const snowH = h * 0.36;
    const snowGeo = new THREE.ConeGeometry(r * 0.39, snowH, segs, 1, false);
    snowGeo.translate(0, h - snowH * 0.46, 0);
    addPart(g, snowGeo, snowMat, bucket, { minAo: 0.92, toneJitter: snowJitter });
  }
  if (h >= 0.9) {
    const collarGeo = new THREE.CylinderGeometry(r * 0.35, r * 0.42, 0.045, segs);
    collarGeo.translate(0, h * 0.65, 0);
    addPart(g, collarGeo, snowMat, bucket, { minAo: 0.9, toneJitter: snowJitter });
  }
}

export function buildCardstockTerrainProp(
  kind: CardstockTerrainModelKind,
  faction: FactionId | 'neutral',
  mats: CardstockMaterialLibrary,
  bucket: CardstockDisposableBucket,
  opts: CardstockTerrainBuildOptions = {}
): BuiltCardstockTerrain {
  const occupied = Boolean(opts.occupied);
  const sameTerrainDirs = opts.sameTerrainDirs ?? [];
  const captureProgress = Math.max(0, Math.min(20, opts.captureProgress ?? 0));
  const capturingFaction = opts.capturingFaction;
  const root = new THREE.Group();
  const animatedParts: THREE.Group[] = [];
  let captureFlagGroup: THREE.Group | null = null;
  const isNatural =
    kind === 'mountain_a' || kind === 'mountain_b' || kind === 'forest_a' || kind === 'forest_b';
  const isCapturableBuilding =
    kind === 'city' || kind === 'factory' || kind === 'hq' || kind === 'airport' || kind === 'com_tower';
  const safeDecalR = isNatural ? 0.45 : Math.min(0.41, HEX_PROP_MAX_RADIUS * 1.02);
  const contactDecal = mats.createContactAoDecal(
    safeDecalR,
    safeDecalR * 0.9,
    opts.skipContactDecal ? 0 : kind === 'mud' ? 0.55 : 0.88,
    bucket
  );
  contactDecal.position.set(0.015, 0.002, 0.015);
  if (!opts.skipContactDecal) {
    root.add(contactDecal);
  }

  const attachCaptureVisuals = (): void => {
    if (!isCapturableBuilding) {
      return;
    }
    // 已占领建筑顶部增加阵营立体纸旗：稳态合入建筑静态批零额外 Draw Call，占领瞬间启用独立铰链弹簧弹起
    if (faction !== 'neutral' && !captureFlagGroup) {
      const fRamp = PAPER_PALETTE.factions[faction];
      const flagY =
        kind === 'hq'
          ? 0.58
          : kind === 'factory'
            ? 0.50
            : kind === 'airport'
              ? 0.44
              : kind === 'com_tower'
                ? 0.72
                : 0.46;
      const flagPivot = new THREE.Group();
      flagPivot.position.set(-0.14, flagY, -0.10);
      flagPivot.userData.captureFlag = true;
      root.add(flagPivot);
      if (opts.animateCaptureFlag) {
        flagPivot.userData.animKind = 'pennant_flutter';
        flagPivot.userData.mergeChildren = true;
        animatedParts.push(flagPivot);
        captureFlagGroup = flagPivot;
      }

      let poleMat: THREE.Material | null = null;
      let pennantMat: THREE.Material | null = null;
      if (!opts.animateCaptureFlag) {
        // 稳态直接复用建筑已有材质与 castShadow=true，合并后零额外 Draw Call
        root.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || m === contactDecal || !m.castShadow || Array.isArray(m.material)) return;
          if (!poleMat) poleMat = m.material;
          else if (!pennantMat && m.material !== poleMat) pennantMat = m.material;
        });
      }
      const resolvedPoleMat =
        poleMat ??
        mats.paper(PAPER_PALETTE.kraftDeep, {
          roughness: 0.92,
          edgeStrength: 0.16
        });
      const resolvedPennantMat =
        pennantMat ??
        mats.paper(fRamp[1], {
          roughness: 0.9,
          edgeStrength: 0.18
        });
      const pole = addPart(
        flagPivot,
        new THREE.CylinderGeometry(0.009, 0.011, 0.22, 6),
        resolvedPoleMat,
        bucket,
        { minAo: 0.84, cast: true }
      );
      pole.position.set(0, 0.11, 0);

      const pennantShape = new THREE.Shape();
      pennantShape.moveTo(0, 0.044);
      pennantShape.lineTo(0.14, 0.014);
      pennantShape.lineTo(0.11, -0.01);
      pennantShape.lineTo(0.14, -0.036);
      pennantShape.lineTo(0, -0.044);
      pennantShape.closePath();
      const pennantGeo = new THREE.ExtrudeGeometry(pennantShape, { depth: 0.008, bevelEnabled: false });
      pennantGeo.translate(0, 0, -0.004);
      const pennant = addPart(
        flagPivot,
        pennantGeo,
        resolvedPennantMat,
        bucket,
        { minAo: 0.92, cast: true }
      );
      pennant.position.set(0.008, 0.18, 0);
    }

    // 占领进行中（captureProgress > 0）：在建筑顶部斜贴和纸争夺签，按进度拉伸阵营色条
    if (captureProgress > 0) {
      const tagY =
        kind === 'hq'
          ? 0.66
          : kind === 'com_tower'
            ? 0.82
            : kind === 'factory'
              ? 0.56
              : 0.50;
      const tagGroup = new THREE.Group();
      tagGroup.position.set(0.13, tagY, 0.08);
      tagGroup.rotation.set(0.12, -0.28, -0.22);
      tagGroup.userData.captureTag = true;
      tagGroup.userData.skipGtao = true;
      root.add(tagGroup);

      const washiMat = mats.paper(PAPER_PALETTE.washiPath, {
        roughness: 0.92,
        edgeStrength: 0.18,
        translucency: 0.34
      });
      const strip = addPart(
        tagGroup,
        new THREE.BoxGeometry(0.22, 0.11, 0.012),
        washiMat,
        bucket,
        { minAo: 0.94, cast: false, receive: false }
      );
      strip.userData.skipGtao = true;

      const capHex = capturingFaction
        ? PAPER_PALETTE.factions[capturingFaction][1]
        : PAPER_PALETTE.stampRed;
      const fillRatio = Math.max(0.15, Math.min(1, captureProgress / 20));
      const fillW = 0.18 * fillRatio;
      const fillBar = addPart(
        tagGroup,
        new THREE.BoxGeometry(fillW, 0.044, 0.016),
        mats.paper(capHex, { roughness: 0.9, edgeStrength: 0.16 }),
        bucket,
        { minAo: 0.96, cast: false, receive: false }
      );
      fillBar.position.set(-0.09 + fillW * 0.5, -0.014, 0.004);
      fillBar.userData.skipGtao = true;
    }
  };

  const finalizeTerrain = (unitMountOffset: CardstockUnitMountOffset): BuiltCardstockTerrain => {
    attachCaptureVisuals();
    const excludeSet = new Set<THREE.Object3D>([contactDecal, ...animatedParts]);
    if (captureFlagGroup) {
      excludeSet.add(captureFlagGroup);
    }
    mergeStaticMeshesInGroup(root, bucket, excludeSet);
    for (const part of animatedParts) {
      if (part.userData.mergeChildren === true) {
        mergeStaticMeshesInGroup(part, bucket);
      }
    }
    return {
      root,
      contactDecal,
      animatedParts,
      unitMountOffset,
      captureFlag: captureFlagGroup
    };
  };

  if (kind === 'mud') {
    const mudDark = mats.paper(PAPER_PALETTE.woodPaper, {
      roughness: 0.95,
      edgeStrength: 0.16,
      motif: 'mud_marsh'
    });
    const mudTop = mats.paper(PAPER_PALETTE.mud, {
      roughness: 0.92,
      edgeStrength: 0.18,
      motif: 'mud_marsh'
    });
    const reedMat = mats.paper(PAPER_PALETTE.sageDark, {
      roughness: 0.94,
      edgeStrength: 0.16,
      motif: 'forest_boughs',
      translucency: 0.30
    });
    const kraftReed = mats.paper(PAPER_PALETTE.kraft, {
      roughness: 0.93,
      edgeStrength: 0.16,
      motif: 'plain_meadow',
      translucency: 0.28
    });

    const mainPool = addPart(
      root,
      new THREE.CylinderGeometry(0.32, 0.35, 0.008, 12),
      mudDark,
      bucket,
      { minAo: 0.88, toneJitter: partToneJitter(101, 0.03) }
    );
    mainPool.position.set(-0.02, 0.004, 0.01);
    mainPool.scale.set(1.06, 1, 0.88);

    const innerSilt = addPart(
      root,
      new THREE.CylinderGeometry(0.22, 0.24, 0.010, 10),
      mudTop,
      bucket,
      { minAo: 0.9, toneJitter: partToneJitter(102, 0.03) }
    );
    innerSilt.position.set(0.03, 0.006, -0.02);

    const sidePuddle = addPart(
      root,
      new THREE.CylinderGeometry(0.11, 0.125, 0.009, 9),
      mudTop,
      bucket,
      { minAo: 0.9, toneJitter: partToneJitter(102, 0.03) }
    );
    sidePuddle.position.set(-0.22, 0.005, -0.14);

    if (!occupied) {
      for (const [rx, rz, rot] of [
        [-0.26, 0.14, 0.2],
        [0.25, -0.16, -0.4],
        [0.24, 0.18, 0.7]
      ] as const) {
        const bladeA = addPart(root, new THREE.BoxGeometry(0.018, 0.12, 0.012), reedMat, bucket, {
          minAo: 0.86,
          toneJitter: partToneJitter(103, 0.035)
        });
        bladeA.position.set(rx, 0.06, rz);
        bladeA.rotation.set(0.15, rot, 0.18);
        const bladeB = addPart(root, new THREE.BoxGeometry(0.016, 0.095, 0.012), kraftReed, bucket, {
          minAo: 0.86,
          toneJitter: partToneJitter(104, 0.035)
        });
        bladeB.position.set(rx + 0.024, 0.048, rz + 0.012);
        bladeB.rotation.set(-0.1, rot + 0.5, -0.2);
      }
    }

    return finalizeTerrain(occupied ? { x: 0, y: 0.012, z: 0, scale: 0.96 } : DEFAULT_MOUNT_OFFSET);
  }

  if (kind === 'pipe_wall' || kind === 'pipe_seam') {
    const pipeSteel = mats.paper(PAPER_PALETTE.slateDark, {
      flat: true,
      roughness: 0.91,
      edgeStrength: 0.18,
      motif: 'factory_plate'
    });
    const pipeLight = mats.paper(PAPER_PALETTE.slateLight, {
      flat: true,
      roughness: 0.9,
      edgeStrength: 0.18,
      motif: 'factory_plate'
    });
    const pierKraft = mats.paper(PAPER_PALETTE.kraftDeep, {
      roughness: 0.93,
      edgeStrength: 0.18,
      motif: 'wall_facade'
    });
    const flangeIvory = mats.paper(PAPER_PALETTE.ivory, {
      roughness: 0.9,
      edgeStrength: 0.16,
      motif: 'factory_plate'
    });
    const seamBrass = mats.paper(PAPER_PALETTE.kraft, {
      roughness: 0.91,
      edgeStrength: 0.20,
      motif: 'factory_plate'
    });
    const seamHazard = mats.paper(PAPER_PALETTE.stampRed, {
      roughness: 0.92,
      edgeStrength: 0.18,
      motif: 'armor_plate'
    });
    const steamLight = mats.paper(PAPER_PALETTE.ivory, {
      roughness: 0.92,
      edgeStrength: 0.14,
      translucency: 0.38
    });

    const baseRot =
      sameTerrainDirs.length > 0 ? HEX_DIR_ANGLES_RAD[sameTerrainDirs[0]!] ?? Math.PI * 0.5 : Math.PI * 0.5;

    const coreGroup = new THREE.Group();
    coreGroup.rotation.y = baseRot;
    root.add(coreGroup);

    const mainPipeGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.56, 12);
    mainPipeGeo.rotateX(Math.PI * 0.5);
    const mainPipe = addPart(
      coreGroup,
      mainPipeGeo,
      kind === 'pipe_seam' ? seamBrass : pipeSteel,
      bucket,
      {
        minAo: 0.78,
        toneJitter: kind === 'pipe_seam' ? partToneJitter(205, 0.025) : partToneJitter(201, 0.025)
      }
    );
    mainPipe.position.set(0, 0.21, 0);

    // 支撑马鞍墩
    for (const pz of [-0.17, 0.17]) {
      const pier = addPart(
        coreGroup,
        new RoundedBoxGeometry(0.28, 0.18, 0.085, 1, 0.01),
        pierKraft,
        bucket,
        { minAo: 0.76, toneJitter: partToneJitter(203, 0.03) }
      );
      pier.position.set(0, 0.09, pz);
    }

    // 两端象牙白铆钉法兰箍
    for (const fz of [-0.25, 0.25]) {
      const flangeGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.036, 12);
      flangeGeo.rotateX(Math.PI * 0.5);
      const flange = addPart(coreGroup, flangeGeo, flangeIvory, bucket, {
        minAo: 0.88,
        toneJitter: partToneJitter(204, 0.02)
      });
      flange.position.set(0, 0.21, fz);
    }

    if (kind === 'pipe_seam') {
      const valveBox = addPart(
        coreGroup,
        new RoundedBoxGeometry(0.26, 0.28, 0.22, 2, 0.018),
        seamBrass,
        bucket,
        { minAo: 0.8, toneJitter: partToneJitter(205, 0.025) }
      );
      valveBox.position.set(0, 0.22, 0);

      const stripe = addPart(
        coreGroup,
        new THREE.BoxGeometry(0.275, 0.045, 0.14),
        seamHazard,
        bucket,
        { minAo: 0.86, toneJitter: partToneJitter(206, 0.025) }
      );
      stripe.position.set(0, 0.25, 0);

      const dialGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.03, 12);
      dialGeo.rotateX(Math.PI * 0.5);
      const dial = addPart(coreGroup, dialGeo, flangeIvory, bucket, {
        minAo: 0.9,
        toneJitter: partToneJitter(204, 0.02)
      });
      dial.position.set(0, 0.30, 0.11);

      const ventStack = addPart(
        coreGroup,
        new THREE.CylinderGeometry(0.036, 0.046, 0.16, 10),
        pipeLight,
        bucket,
        { minAo: 0.84, toneJitter: partToneJitter(202, 0.025) }
      );
      ventStack.position.set(0, 0.42, -0.02);

      const steamGroup = new THREE.Group();
      steamGroup.position.set(0, 0.57, -0.02);
      steamGroup.userData.animKind = 'smoke_drift';
      steamGroup.userData.skipGtao = true;
      coreGroup.add(steamGroup);
      animatedParts.push(steamGroup);
      for (const [sx, sy, sz, sr] of [
        [0, 0, -0.008, 0.052],
        [0.05, 0.07, 0.008, 0.066],
        [-0.04, 0.13, -0.006, 0.048]
      ] as const) {
        const puff = addPart(steamGroup, new THREE.SphereGeometry(sr, 8, 6), steamLight, bucket, {
          minAo: 0.9,
          cast: false,
          receive: false,
          toneJitter: partToneJitter(207, 0.02)
        });
        puff.position.set(sx, sy, sz);
      }
    }

    // 相邻管线墙自动延展对接管节
    for (const dir of sameTerrainDirs) {
      const angle = HEX_DIR_ANGLES_RAD[dir] ?? 0;
      const armGroup = new THREE.Group();
      armGroup.rotation.y = angle;
      root.add(armGroup);

      const extGeo = new THREE.CylinderGeometry(0.135, 0.135, 0.36, 12);
      extGeo.rotateX(Math.PI * 0.5);
      const ext = addPart(armGroup, extGeo, pipeLight, bucket, {
        minAo: 0.8,
        toneJitter: partToneJitter(202, 0.025)
      });
      ext.position.set(0, 0.21, 0.34);
    }

    return finalizeTerrain(DEFAULT_MOUNT_OFFSET);
  }

  if (kind === 'mountain_a' || kind === 'mountain_b') {
    const slateDark = mats.paper(PAPER_PALETTE.slateDark, {
      flat: true,
      roughness: 0.94,
      edgeStrength: 0.16,
      motif: 'mountain_strata'
    });
    const slateBase = mats.paper(PAPER_PALETTE.slateBase, {
      flat: true,
      roughness: 0.94,
      edgeStrength: 0.18,
      motif: 'mountain_strata'
    });
    const slateLight = mats.paper(PAPER_PALETTE.slateLight, {
      flat: true,
      roughness: 0.93,
      edgeStrength: 0.20,
      motif: 'mountain_strata'
    });
    const slateFoot = mats.paper(PAPER_PALETTE.slateFoot, {
      flat: true,
      roughness: 0.94,
      edgeStrength: 0.16,
      motif: 'mountain_strata'
    });
    const kraftDeckMat = mats.paper(PAPER_PALETTE.kraft, {
      roughness: 0.92,
      edgeStrength: 0.18,
      motif: 'wall_facade'
    });
    const snowMat = mats.paper(PAPER_PALETTE.ivory, {
      flat: true,
      roughness: 0.9,
      edgeStrength: 0.18,
      motif: 'mountain_strata',
      translucency: 0.22
    });
    const jitterDark = partToneJitter(301, 0.035);
    const jitterBase = partToneJitter(302, 0.035);
    const jitterLight = partToneJitter(303, 0.035);
    const jitterFoot = partToneJitter(304, 0.03);
    const jitterDeck = partToneJitter(305, 0.03);
    const jitterSnow = partToneJitter(306, 0.02);

    const plinthR = occupied ? 0.43 : 0.44;
    const baseContour = addPart(
      root,
      new THREE.CylinderGeometry(plinthR - 0.03, plinthR, 0.028, 7),
      slateFoot,
      bucket,
      { minAo: 0.84, toneJitter: jitterFoot }
    );
    baseContour.position.y = 0.014;

    if (occupied) {
      // 后移双雪峰 + 两侧护肩石笋，前中段筑出平顶板岩崖台供山地步兵居高驻守
      addSnowCappedPeak(root, -0.11, -0.20, 0.21, 1.16, 0.22, 5, slateBase, snowMat, bucket, jitterBase, jitterSnow);
      addSnowCappedPeak(root, 0.13, -0.18, 0.19, 0.88, -0.42, 5, slateLight, snowMat, bucket, jitterLight, jitterSnow);
      addSnowCappedPeak(root, -0.23, 0.0, 0.15, 0.44, 0.75, 5, slateDark, snowMat, bucket, jitterDark, jitterSnow);
      addSnowCappedPeak(root, 0.23, 0.01, 0.15, 0.42, -0.65, 5, slateDark, snowMat, bucket, jitterDark, jitterSnow);

      const cliff = addPart(
        root,
        new THREE.CylinderGeometry(0.23, 0.25, 0.22, 6),
        slateBase,
        bucket,
        { minAo: 0.8, toneJitter: jitterBase }
      );
      cliff.position.set(0, 0.11, 0.13);
      const lookoutDeck = addPart(
        root,
        new THREE.CylinderGeometry(0.22, 0.225, 0.016, 6),
        kraftDeckMat,
        bucket,
        { minAo: 0.88, toneJitter: jitterDeck }
      );
      lookoutDeck.position.set(0, 0.22, 0.13);
    } else {
      const peaks =
        kind === 'mountain_a'
          ? [
              { x: -0.04, z: -0.05, r: 0.30, h: 1.26, rot: 0.25, segs: 6, mat: slateBase, jit: jitterBase },
              { x: 0.15, z: 0.03, r: 0.25, h: 0.96, rot: 0.85, segs: 5, mat: slateLight, jit: jitterLight },
              { x: -0.18, z: 0.06, r: 0.22, h: 0.74, rot: -0.45, segs: 5, mat: slateDark, jit: jitterDark },
              { x: 0.14, z: 0.17, r: 0.19, h: 0.46, rot: 0.15, segs: 5, mat: slateBase, jit: jitterBase },
              { x: -0.17, z: -0.15, r: 0.17, h: 0.38, rot: -0.8, segs: 5, mat: slateDark, jit: jitterDark }
            ]
          : [
              { x: 0.04, z: -0.05, r: 0.29, h: 1.20, rot: -0.3, segs: 6, mat: slateLight, jit: jitterLight },
              { x: -0.15, z: 0.04, r: 0.25, h: 0.92, rot: 0.55, segs: 5, mat: slateBase, jit: jitterBase },
              { x: 0.17, z: 0.08, r: 0.21, h: 0.68, rot: 1.1, segs: 5, mat: slateDark, jit: jitterDark },
              { x: -0.14, z: 0.16, r: 0.18, h: 0.44, rot: -0.25, segs: 5, mat: slateBase, jit: jitterBase },
              { x: 0.16, z: -0.15, r: 0.17, h: 0.40, rot: 0.9, segs: 5, mat: slateDark, jit: jitterDark }
            ];

      for (const pk of peaks) {
        addSnowCappedPeak(root, pk.x, pk.z, pk.r, pk.h, pk.rot, pk.segs, pk.mat, snowMat, bucket, pk.jit, jitterSnow);
      }
    }

    // 同地形相邻时跨边生成鞍部岩脊与碎岩峰，呈现「群山连绵」效果
    for (const dir of sameTerrainDirs) {
      const angle = HEX_DIR_ANGLES_RAD[dir] ?? 0;
      const fx = Math.sin(angle);
      const fz = Math.cos(angle);
      const sx = fz;
      const sz = -fx;
      addSnowCappedPeak(
        root,
        fx * 0.34 + sx * 0.04,
        fz * 0.34 + sz * 0.04,
        0.19,
        0.64,
        angle + 0.3,
        5,
        slateBase,
        snowMat,
        bucket,
        jitterBase,
        jitterSnow
      );
      addSnowCappedPeak(
        root,
        fx * 0.46 - sx * 0.03,
        fz * 0.46 - sz * 0.03,
        0.16,
        0.46,
        angle - 0.5,
        5,
        slateDark,
        snowMat,
        bucket,
        jitterDark,
        jitterSnow
      );
    }

    return finalizeTerrain(occupied ? { x: 0, y: 0.228, z: 0.13, scale: 0.82 } : DEFAULT_MOUNT_OFFSET);
  }

  if (kind === 'forest_a' || kind === 'forest_b') {
    const kraftDisc = mats.paper(PAPER_PALETTE.kraft, {
      roughness: 0.92,
      edgeStrength: 0.16,
      motif: 'plain_meadow'
    });
    const mossDiscMat = mats.paper(PAPER_PALETTE.mossPad, {
      roughness: 0.94,
      edgeStrength: 0.16,
      motif: 'plain_meadow'
    });
    const kraftGeo = new THREE.CylinderGeometry(0.42, 0.43, 0.012, 16);
    kraftGeo.translate(0, 0.006, 0);
    addPart(root, kraftGeo, kraftDisc, bucket, { minAo: 0.86, toneJitter: partToneJitter(401, 0.03) });

    const mossGeo = new THREE.CylinderGeometry(0.38, 0.39, 0.016, 16);
    mossGeo.translate(0, 0.010, 0);
    addPart(root, mossGeo, mossDiscMat, bucket, { minAo: 0.86, toneJitter: partToneJitter(402, 0.035) });

    const matDeep = mats.paper(PAPER_PALETTE.forestDeep, {
      roughness: 0.93,
      edgeStrength: 0.16,
      motif: 'forest_boughs',
      translucency: 0.28
    });
    const matDark = mats.paper(PAPER_PALETTE.sageDark, {
      roughness: 0.93,
      edgeStrength: 0.18,
      motif: 'forest_boughs',
      translucency: 0.32
    });
    const matBase = mats.paper(PAPER_PALETTE.sageBase, {
      roughness: 0.93,
      edgeStrength: 0.18,
      motif: 'forest_boughs',
      translucency: 0.34
    });
    const matLight = mats.paper(PAPER_PALETTE.sageLight, {
      roughness: 0.92,
      edgeStrength: 0.20,
      motif: 'forest_boughs',
      translucency: 0.36
    });
    const forestToneJitters = new Map<THREE.Material, number>([
      [matDeep, partToneJitter(403, 0.04)],
      [matDark, partToneJitter(404, 0.04)],
      [matBase, partToneJitter(405, 0.04)],
      [matLight, partToneJitter(406, 0.04)]
    ]);

    const makeTreeGeo = (isPine: boolean): THREE.BufferGeometry => {
      const s = new THREE.Shape();
      if (isPine) {
        s.moveTo(0, 0.72);
        s.lineTo(-0.14, 0.44);
        s.lineTo(-0.06, 0.45);
        s.lineTo(-0.20, 0.24);
        s.lineTo(-0.08, 0.25);
        s.lineTo(-0.23, 0.08);
        s.lineTo(-0.032, 0.08);
        s.lineTo(-0.032, 0);
        s.lineTo(0.032, 0);
        s.lineTo(0.032, 0.08);
        s.lineTo(0.23, 0.08);
        s.lineTo(0.08, 0.25);
        s.lineTo(0.20, 0.24);
        s.lineTo(0.06, 0.45);
        s.lineTo(0.14, 0.44);
      } else {
        s.moveTo(-0.028, 0);
        s.lineTo(0.028, 0);
        s.lineTo(0.028, 0.18);
        s.lineTo(0.15, 0.24);
        s.quadraticCurveTo(0.20, 0.42, 0.10, 0.56);
        s.quadraticCurveTo(0, 0.68, -0.10, 0.56);
        s.quadraticCurveTo(-0.20, 0.42, -0.15, 0.24);
        s.lineTo(-0.028, 0.18);
      }
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.002,
        bevelSize: 0.002,
        bevelSegments: 1
      });
      geo.translate(0, 0, -0.008);
      applyBoxPrintUVs(geo, 2.0);
      applyVertexCreviceAO(geo, { minAo: 0.78 });
      bucket.geometries.push(geo);
      return geo;
    };

    const pineBladeGeo = makeTreeGeo(true);
    const broadBladeGeo = makeTreeGeo(false);
    const shrubGeo = new THREE.ConeGeometry(0.085, 0.14, 6);
    shrubGeo.translate(0, 0.07, 0);
    applyVertexCreviceAO(shrubGeo, { minAo: 0.8 });
    bucket.geometries.push(shrubGeo);

    const canopyPivot = new THREE.Group();
    canopyPivot.position.set(0, 0.016, 0);
    canopyPivot.userData.animKind = 'bough_sway';
    canopyPivot.userData.mergeChildren = true;
    root.add(canopyPivot);
    animatedParts.push(canopyPivot);

    const placeTree = (x: number, z: number, s: number, rot: number, pine: boolean, tone: THREE.Material): void => {
      const tg = new THREE.Group();
      tg.position.set(x, 0, z);
      tg.scale.setScalar(s);
      tg.rotation.y = rot;
      canopyPivot.add(tg);
      const geo = (pine ? pineBladeGeo : broadBladeGeo).clone();
      applyVertexCreviceAO(geo, { minAo: 0.78, toneJitter: forestToneJitters.get(tone) ?? 0 });
      bucket.geometries.push(geo);
      const b1 = new THREE.Mesh(geo, tone);
      b1.castShadow = true;
      b1.receiveShadow = true;
      const b2 = new THREE.Mesh(geo, tone);
      b2.rotation.y = Math.PI * 0.5;
      b2.castShadow = true;
      b2.receiveShadow = true;
      tg.add(b1, b2);
    };

    const placeShrub = (x: number, z: number, tone: THREE.Material): void => {
      const g = shrubGeo.clone();
      applyVertexCreviceAO(g, { minAo: 0.8, toneJitter: forestToneJitters.get(tone) ?? 0 });
      bucket.geometries.push(g);
      const sm = new THREE.Mesh(g, tone);
      sm.position.set(x, 0, z);
      sm.castShadow = true;
      sm.receiveShadow = true;
      canopyPivot.add(sm);
    };

    const primaryPine = kind === 'forest_a';
    if (occupied) {
      // 中央留出 r = 0.24 苔藓空地，后环 5 棵围林 + 前沿 2 丛低矮灌木供装甲与步兵隐蔽进驻
      const ringTrees = [
        { x: -0.23, z: -0.14, s: 0.90, rot: 0.25, pine: primaryPine, tone: matDeep },
        { x: 0.0, z: -0.25, s: 0.94, rot: 0.85, pine: !primaryPine, tone: matDark },
        { x: 0.23, z: -0.13, s: 0.88, rot: 1.4, pine: primaryPine, tone: matBase },
        { x: -0.26, z: 0.07, s: 0.80, rot: 0.55, pine: primaryPine, tone: matBase },
        { x: 0.26, z: 0.07, s: 0.78, rot: 1.15, pine: !primaryPine, tone: matLight }
      ];
      for (const tr of ringTrees) {
        placeTree(tr.x, tr.z, tr.s, tr.rot, tr.pine, tr.tone);
      }
      placeShrub(-0.17, 0.22, matDark);
      placeShrub(0.18, 0.22, matLight);
    } else {
      const trees = primaryPine
        ? [
            { x: -0.06, z: -0.14, s: 1.08, rot: 0.2, pine: true, tone: matDeep },
            { x: 0.16, z: -0.10, s: 0.92, rot: 0.85, pine: true, tone: matDark },
            { x: -0.20, z: 0.03, s: 0.88, rot: 1.35, pine: false, tone: matBase },
            { x: 0.03, z: 0.02, s: 0.96, rot: 0.5, pine: true, tone: matBase },
            { x: 0.18, z: 0.13, s: 0.84, rot: 1.05, pine: true, tone: matDark },
            { x: -0.09, z: 0.19, s: 0.80, rot: 0.15, pine: false, tone: matLight }
          ]
        : [
            { x: 0.06, z: -0.14, s: 1.02, rot: 0.4, pine: false, tone: matBase },
            { x: -0.16, z: -0.09, s: 0.92, rot: 1.1, pine: false, tone: matLight },
            { x: 0.20, z: 0.03, s: 0.88, rot: 0.15, pine: true, tone: matDeep },
            { x: -0.02, z: 0.04, s: 0.95, rot: 0.75, pine: false, tone: matDark },
            { x: -0.18, z: 0.14, s: 0.80, rot: 1.3, pine: true, tone: matDark },
            { x: 0.09, z: 0.19, s: 0.82, rot: 0.35, pine: false, tone: matLight }
          ];
      for (const tr of trees) {
        placeTree(tr.x, tr.z, tr.s, tr.rot, tr.pine, tr.tone);
      }
      placeShrub(-0.27, -0.12, matDark);
      placeShrub(0.28, -0.07, matBase);
      placeShrub(0.02, -0.28, matLight);
    }

    // 同地形相邻时跨边铺设苔藓桥接垫与交错树冠，形成「大型森林」林带
    for (const dir of sameTerrainDirs) {
      const angle = HEX_DIR_ANGLES_RAD[dir] ?? 0;
      const fx = Math.sin(angle);
      const fz = Math.cos(angle);
      const sx = fz;
      const sz = -fx;

      const bridgePad = addPart(root, new THREE.CylinderGeometry(0.15, 0.155, 0.015, 10), mossDiscMat, bucket, {
        minAo: 0.86,
        toneJitter: partToneJitter(402, 0.035)
      });
      bridgePad.position.set(fx * 0.40, 0.008, fz * 0.40);

      placeTree(fx * 0.40 + sx * 0.09, fz * 0.40 + sz * 0.09, 0.78, angle + 0.4, primaryPine, matDark);
      placeTree(fx * 0.45 - sx * 0.08, fz * 0.45 - sz * 0.08, 0.68, angle - 0.5, !primaryPine, matBase);
      placeShrub(fx * 0.36 - sx * 0.02, fz * 0.36 - sz * 0.02, matLight);
    }

    return finalizeTerrain(occupied ? { x: 0, y: 0.018, z: 0.04, scale: 0.92 } : DEFAULT_MOUNT_OFFSET);
  }

  const ramp =
    faction === 'neutral'
      ? ([PAPER_PALETTE.kraftDeep, PAPER_PALETTE.kraft, PAPER_PALETTE.cream] as const)
      : PAPER_PALETTE.factions[faction] ?? PAPER_PALETTE.factions.crimson;

  const bldgBody = new THREE.Group();
  root.add(bldgBody);

  const buildOccupiedForecourt = (): void => {
    bldgBody.scale.setScalar(0.72);
    bldgBody.position.set(0, 0, -0.14);
    const ivoryTrim = mats.paper(PAPER_PALETTE.ivory, {
      roughness: 0.9,
      edgeStrength: 0.18,
      motif: 'wall_facade'
    });
    const kraftPad = mats.paper(PAPER_PALETTE.kraft, {
      roughness: 0.92,
      edgeStrength: 0.18,
      motif: 'road_cobble'
    });
    const courtRim = addPart(
      root,
      new RoundedBoxGeometry(0.38, 0.012, 0.20, 1, 0.004),
      ivoryTrim,
      bucket,
      { minAo: 0.86 }
    );
    courtRim.position.set(0, 0.006, 0.16);
    const courtTop = addPart(
      root,
      new RoundedBoxGeometry(0.34, 0.014, 0.16, 1, 0.003),
      kraftPad,
      bucket,
      { minAo: 0.88 }
    );
    courtTop.position.set(0, 0.008, 0.16);
  };

  if (kind === 'city') {
    const wallMain = mats.paper(ramp[2], {
      flat: true,
      roughness: 0.93,
      edgeStrength: 0.18,
      motif: 'wall_facade'
    });
    const wallShade = mats.paper(ramp[1], {
      flat: true,
      roughness: 0.94,
      edgeStrength: 0.16,
      motif: 'wall_facade'
    });
    const roofKraft = mats.paper(PAPER_PALETTE.kraft, {
      roughness: 0.92,
      edgeStrength: 0.20,
      motif: 'roof_shingles',
      translucency: 0.24
    });
    const awningMat = mats.paper(PAPER_PALETTE.kraft, {
      roughness: 0.92,
      edgeStrength: 0.20,
      motif: 'roof_shingles',
      translucency: 0.34
    });
    const trimIvory = mats.paper(PAPER_PALETTE.ivory, {
      roughness: 0.9,
      edgeStrength: 0.18,
      motif: 'wall_facade'
    });
    const darkWin = mats.paper(PAPER_PALETTE.windowShadow, { roughness: 0.96, edgeStrength: 0.14 });

    // 主钟楼公寓（底盘角距严格 <= 0.39 <= 0.72 * R）
    const tallBlock = addPart(
      bldgBody,
      new RoundedBoxGeometry(0.24, 0.44, 0.22, 2, 0.014),
      wallMain,
      bucket,
      { minAo: 0.78, toneJitter: partToneJitter(501, 0.03) }
    );
    tallBlock.position.set(-0.08, 0.22, -0.05);

    const roofShape = new THREE.Shape();
    roofShape.moveTo(-0.135, 0);
    roofShape.lineTo(0.135, 0);
    roofShape.lineTo(0, 0.13);
    roofShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(roofShape, {
      depth: 0.23,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 1
    });
    gableGeo.translate(0, 0, -0.115);
    const tallRoof = addPart(bldgBody, gableGeo, roofKraft, bucket, {
      minAo: 0.86,
      toneJitter: partToneJitter(503, 0.03)
    });
    tallRoof.position.set(-0.08, 0.435, -0.05);

    // 侧翼商铺 + 天台水箱
    const sideHouse = addPart(
      bldgBody,
      new RoundedBoxGeometry(0.22, 0.28, 0.20, 2, 0.012),
      wallShade,
      bucket,
      { minAo: 0.78, toneJitter: partToneJitter(502, 0.03) }
    );
    sideHouse.position.set(0.13, 0.14, 0.08);
    const sideCap = addPart(
      bldgBody,
      new RoundedBoxGeometry(0.245, 0.032, 0.225, 1, 0.006),
      trimIvory,
      bucket,
      { minAo: 0.88 }
    );
    sideCap.position.set(0.13, 0.29, 0.08);

    const frontShop = addPart(
      bldgBody,
      new RoundedBoxGeometry(0.18, 0.20, 0.16, 2, 0.012),
      wallMain,
      bucket,
      { minAo: 0.8, toneJitter: partToneJitter(501, 0.03) }
    );
    frontShop.position.set(-0.11, 0.10, 0.13);
    const awning = addPart(
      bldgBody,
      new RoundedBoxGeometry(0.16, 0.02, 0.07, 1, 0.004),
      awningMat,
      bucket,
      { minAo: 0.88, toneJitter: partToneJitter(504, 0.03) }
    );
    awning.position.set(-0.11, 0.13, 0.23);
    awning.rotation.x = 0.28;

    for (const [wx, wy, wz] of [
      [-0.08, 0.34, 0.062],
      [-0.08, 0.22, 0.062],
      [0.13, 0.18, 0.182],
      [-0.11, 0.08, 0.212]
    ] as const) {
      const frame = addPart(bldgBody, new THREE.BoxGeometry(0.066, 0.076, 0.014), trimIvory, bucket, {
        minAo: 0.88
      });
      frame.position.set(wx, wy, wz);
      const pane = addPart(bldgBody, new THREE.BoxGeometry(0.044, 0.054, 0.020), darkWin, bucket, {
        minAo: 0.9,
        cast: false
      });
      pane.position.set(wx, wy, wz + 0.004);
    }

    if (occupied) buildOccupiedForecourt();
    return finalizeTerrain(occupied ? { x: 0, y: 0.015, z: 0.15, scale: 0.78 } : DEFAULT_MOUNT_OFFSET);
  }

  if (kind === 'airport') {
    const hangarMain = mats.paper(ramp[2], {
      flat: true,
      roughness: 0.93,
      edgeStrength: 0.18,
      motif: 'factory_plate',
      translucency: 0.22
    });
    const hangarTrim = mats.paper(ramp[1], {
      flat: true,
      roughness: 0.94,
      edgeStrength: 0.18,
      motif: 'wall_facade'
    });
    const roofKraft = mats.paper(PAPER_PALETTE.kraft, {
      roughness: 0.92,
      edgeStrength: 0.20,
      motif: 'roof_shingles',
      translucency: 0.24
    });
    const ivoryTrim = mats.paper(PAPER_PALETTE.ivory, {
      roughness: 0.9,
      edgeStrength: 0.18,
      motif: 'factory_plate'
    });
    const darkBay = mats.paper(PAPER_PALETTE.windowShadow, { roughness: 0.96, edgeStrength: 0.14 });

    // 折纸弧顶机库 + 塔台与旋转雷达
    const archShape = new THREE.Shape();
    archShape.moveTo(-0.22, 0);
    archShape.lineTo(0.22, 0);
    archShape.lineTo(0.22, 0.18);
    archShape.absarc(0, 0.18, 0.22, 0, Math.PI, false);
    archShape.closePath();
    const hangarGeo = new THREE.ExtrudeGeometry(archShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.007,
      bevelSegments: 1
    });
    hangarGeo.translate(0, 0, -0.17);
    const hangar = addPart(bldgBody, hangarGeo, hangarMain, bucket, {
      minAo: 0.78,
      toneJitter: partToneJitter(601, 0.03)
    });
    hangar.position.set(-0.07, 0, -0.02);

    const bayDoor = addPart(bldgBody, new THREE.BoxGeometry(0.24, 0.21, 0.025), darkBay, bucket, {
      minAo: 0.9,
      cast: false
    });
    bayDoor.position.set(-0.07, 0.105, 0.155);

    const stripe = addPart(bldgBody, new THREE.BoxGeometry(0.32, 0.010, 0.12), roofKraft, bucket, {
      minAo: 0.88,
      toneJitter: partToneJitter(603, 0.03)
    });
    stripe.position.set(-0.06, 0.005, 0.22);
    const centerLine = addPart(bldgBody, new THREE.BoxGeometry(0.18, 0.012, 0.022), ivoryTrim, bucket, {
      minAo: 0.9
    });
    centerLine.position.set(-0.06, 0.006, 0.22);

    const tower = addPart(
      bldgBody,
      new RoundedBoxGeometry(0.15, 0.56, 0.15, 2, 0.012),
      hangarTrim,
      bucket,
      { minAo: 0.8, toneJitter: partToneJitter(602, 0.03) }
    );
    tower.position.set(0.19, 0.28, -0.10);
    const cabGlass = addPart(bldgBody, new THREE.BoxGeometry(0.17, 0.08, 0.17), darkBay, bucket, {
      minAo: 0.9
    });
    cabGlass.position.set(0.19, 0.50, -0.10);
    const towerCap = addPart(
      bldgBody,
      new RoundedBoxGeometry(0.19, 0.03, 0.19, 1, 0.006),
      roofKraft,
      bucket,
      { minAo: 0.88, toneJitter: partToneJitter(603, 0.03) }
    );
    towerCap.position.set(0.19, 0.56, -0.10);

    const radarGroup = new THREE.Group();
    radarGroup.position.set(0.19, 0.62, -0.10);
    radarGroup.userData.animKind = 'radar_sweep';
    bldgBody.add(radarGroup);
    animatedParts.push(radarGroup);
    const dish = addPart(
      radarGroup,
      new THREE.CylinderGeometry(0.095, 0.03, 0.04, 10),
      ivoryTrim,
      bucket,
      { minAo: 0.9 }
    );
    dish.rotation.x = Math.PI * 0.35;

    if (occupied) buildOccupiedForecourt();
    return finalizeTerrain(occupied ? { x: 0, y: 0.015, z: 0.15, scale: 0.78 } : DEFAULT_MOUNT_OFFSET);
  }

  if (kind === 'factory') {
    const wallMain = mats.paper(ramp[2], {
      flat: true,
      roughness: 0.93,
      edgeStrength: 0.18,
      motif: 'factory_plate'
    });
    const wallShade = mats.paper(ramp[1], {
      flat: true,
      roughness: 0.94,
      edgeStrength: 0.16,
      motif: 'wall_facade'
    });
    const stackKraft = mats.paper(PAPER_PALETTE.kraft, {
      roughness: 0.92,
      edgeStrength: 0.18,
      motif: 'factory_plate'
    });
    const darkWin = mats.paper(PAPER_PALETTE.windowShadow, { roughness: 0.96, edgeStrength: 0.14 });
    const smokeDark = mats.paper(PAPER_PALETTE.kraft, {
      roughness: 0.94,
      edgeStrength: 0.14,
      translucency: 0.36
    });
    const smokeLight = mats.paper(PAPER_PALETTE.creamAlt, {
      roughness: 0.94,
      edgeStrength: 0.14,
      translucency: 0.38
    });

    // 锯齿工厂主楼（底面占地严格 <= 0.37 <= 0.72 * R，拔高体量至 ~1.0）
    const hallShape = new THREE.Shape();
    hallShape.moveTo(-0.27, 0);
    hallShape.lineTo(0.27, 0);
    hallShape.lineTo(0.27, 0.38);
    hallShape.lineTo(0.11, 0.54);
    hallShape.lineTo(0.11, 0.41);
    hallShape.lineTo(-0.07, 0.56);
    hallShape.lineTo(-0.07, 0.41);
    hallShape.lineTo(-0.27, 0.56);
    hallShape.closePath();

    const hallGeo = new THREE.ExtrudeGeometry(hallShape, {
      depth: 0.44,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 1
    });
    hallGeo.translate(0, 0, -0.22);
    addPart(bldgBody, hallGeo, wallMain, bucket, { minAo: 0.76, toneJitter: partToneJitter(701, 0.03) });

    const annex = addPart(bldgBody, new RoundedBoxGeometry(0.18, 0.25, 0.20, 2, 0.014), wallShade, bucket, {
      minAo: 0.78,
      toneJitter: partToneJitter(702, 0.03)
    });
    annex.position.set(-0.20, 0.125, 0.14);

    const ivoryTrim = mats.paper(PAPER_PALETTE.ivory, {
      roughness: 0.9,
      edgeStrength: 0.18,
      motif: 'wall_facade'
    });
    const kraftCollar = mats.paper(PAPER_PALETTE.kraftDeep, {
      roughness: 0.92,
      edgeStrength: 0.18,
      motif: 'factory_plate'
    });
    const awningRoofMat = mats.paper(PAPER_PALETTE.kraft, {
      roughness: 0.92,
      edgeStrength: 0.20,
      motif: 'roof_shingles',
      translucency: 0.32
    });

    // 凸出象牙白窗框 + 大门牛皮纸斜雨棚 + 锯齿屋脊盖条 + 烟囱顶箍
    for (const wx of [-0.03, 0.08, 0.19]) {
      const frame = addPart(bldgBody, new THREE.BoxGeometry(0.082, 0.114, 0.016), ivoryTrim, bucket, {
        minAo: 0.88
      });
      frame.position.set(wx, 0.20, 0.220);
      const win = addPart(bldgBody, new THREE.BoxGeometry(0.056, 0.088, 0.024), darkWin, bucket, {
        minAo: 0.9,
        cast: false
      });
      win.position.set(wx, 0.20, 0.224);
    }
    const door = addPart(bldgBody, new THREE.BoxGeometry(0.10, 0.15, 0.022), darkWin, bucket, {
      minAo: 0.88,
      cast: false
    });
    door.position.set(-0.20, 0.075, 0.245);
    const awning = addPart(bldgBody, new RoundedBoxGeometry(0.13, 0.022, 0.06, 1, 0.004), awningRoofMat, bucket, {
      minAo: 0.88,
      toneJitter: partToneJitter(706, 0.03)
    });
    awning.position.set(-0.20, 0.165, 0.258);
    awning.rotation.x = 0.25;

    for (const rx of [-0.27, -0.07, 0.11]) {
      const ridge = addPart(bldgBody, new THREE.BoxGeometry(0.03, 0.02, 0.46), wallShade, bucket, {
        minAo: 0.88,
        toneJitter: partToneJitter(702, 0.03)
      });
      ridge.position.set(rx, 0.56, 0);
    }

    for (const [cx, cz, ch] of [[-0.12, -0.09, 0.42], [0.05, -0.11, 0.36]] as const) {
      const stack = addPart(
        bldgBody,
        new THREE.CylinderGeometry(0.04, 0.052, ch, 10),
        stackKraft,
        bucket,
        { minAo: 0.8, toneJitter: partToneJitter(703, 0.03) }
      );
      stack.position.set(cx, 0.48 + ch * 0.5, cz);
      const ring = addPart(
        bldgBody,
        new THREE.CylinderGeometry(0.050, 0.050, 0.035, 10),
        kraftCollar,
        bucket,
        { minAo: 0.86 }
      );
      ring.position.set(cx, 0.48 + ch - 0.015, cz);

      const cloudGroup = new THREE.Group();
      cloudGroup.position.set(cx + 0.08, 0.60 + ch, cz);
      cloudGroup.userData.animKind = 'smoke_drift';
      cloudGroup.userData.skipGtao = true;
      bldgBody.add(cloudGroup);
      animatedParts.push(cloudGroup);

      // 剪纸叠层烟团严格错开 Z 平面（层厚 0.016、层间距 0.024）且关闭阴影投射/接收与 GTAO，彻底根除共面 Z-fighting 与阴影闪烁
      for (const [px, py, pz, pr, alt] of [
        [0, 0, -0.016, 0.068, 0],
        [0.09, 0.07, 0.008, 0.088, 1],
        [0.18, 0.14, -0.016, 0.072, 0]
      ] as const) {
        const puffGeo = new THREE.CylinderGeometry(pr, pr, 0.016, 10);
        puffGeo.rotateX(Math.PI * 0.5);
        const puff = addPart(cloudGroup, puffGeo, alt ? smokeLight : smokeDark, bucket, {
          minAo: 0.9,
          cast: false,
          receive: false,
          toneJitter: alt ? partToneJitter(705, 0.02) : partToneJitter(704, 0.025)
        });
        puff.position.set(px, py, pz);
      }
    }
    if (occupied) buildOccupiedForecourt();
    return finalizeTerrain(occupied ? { x: 0, y: 0.015, z: 0.15, scale: 0.78 } : DEFAULT_MOUNT_OFFSET);
  }

  // hq / com_tower 阶梯纸塔（底座 0.46 × 0.46 -> 角距 0.325 <= 0.415）
  const bodyMat = mats.paper(kind === 'hq' ? PAPER_PALETTE.kraft : ramp[1], {
    flat: true,
    roughness: 0.92,
    edgeStrength: 0.18,
    motif: 'wall_facade'
  });
  const capMat = mats.paper(kind === 'hq' ? PAPER_PALETTE.kraftDeep : ramp[0], {
    flat: true,
    roughness: 0.93,
    edgeStrength: 0.20,
    motif: 'roof_shingles',
    translucency: 0.24
  });
  const slitMat = mats.paper(PAPER_PALETTE.windowShadow, { roughness: 0.96, edgeStrength: 0.14 });

  const tiers: ReadonlyArray<readonly [number, number, number]> = [
    [0.50, 0.32, 0.16],
    [0.37, 0.26, 0.45],
    [0.25, 0.22, 0.69]
  ];
  const factionBandMat = mats.paper(ramp[1], {
    flat: true,
    roughness: 0.92,
    edgeStrength: 0.20,
    motif: 'armor_plate'
  });
  const ivorySillMat = mats.paper(PAPER_PALETTE.ivory, {
    roughness: 0.9,
    edgeStrength: 0.18,
    motif: 'wall_facade'
  });

  for (const [w, h, cy] of tiers) {
    const tier = addPart(bldgBody, new RoundedBoxGeometry(w, h, w, 2, 0.014), bodyMat, bucket, {
      minAo: 0.78,
      toneJitter: partToneJitter(801, 0.03)
    });
    tier.position.y = cy;
    const band = addPart(bldgBody, new THREE.BoxGeometry(w + 0.018, 0.028, w + 0.018), factionBandMat, bucket, {
      minAo: 0.86,
      toneJitter: partToneJitter(803, 0.025)
    });
    band.position.y = cy + h * 0.5 - 0.022;
    const cap = addPart(
      bldgBody,
      new RoundedBoxGeometry(w + 0.044, 0.03, w + 0.044, 2, 0.008),
      capMat,
      bucket,
      { minAo: 0.88, toneJitter: partToneJitter(802, 0.03) }
    );
    cap.position.y = cy + h * 0.5;
    for (let k = -1; k <= 1; k++) {
      if (w < 0.30 && k !== 0) continue;
      const sill = addPart(bldgBody, new THREE.BoxGeometry(0.054, 0.014, 0.024), ivorySillMat, bucket, {
        minAo: 0.9,
        cast: false
      });
      sill.position.set(k * 0.105, cy - 0.045, w * 0.5 + 0.006);
      const win = addPart(bldgBody, new THREE.BoxGeometry(0.044, 0.09, 0.018), slitMat, bucket, {
        minAo: 0.9,
        cast: false
      });
      win.position.set(k * 0.105, cy, w * 0.5 + 0.004);
    }
  }
  // 高塔底座前入口台阶（角距 0.327 <= 0.4157）
  const step = addPart(bldgBody, new THREE.BoxGeometry(0.18, 0.028, 0.075), ivorySillMat, bucket, {
    minAo: 0.84
  });
  step.position.set(0, 0.014, 0.27);
  const spire = addPart(bldgBody, new THREE.BoxGeometry(0.05, 0.20, 0.05), factionBandMat, bucket, {
    minAo: 0.88,
    toneJitter: partToneJitter(803, 0.025)
  });
  spire.position.y = 0.90;
  const crossPin = addPart(bldgBody, new THREE.BoxGeometry(0.14, 0.016, 0.016), ivorySillMat, bucket, {
    minAo: 0.92
  });
  crossPin.position.y = 0.96;

  if (kind === 'com_tower') {
    const dishGroup = new THREE.Group();
    dishGroup.position.set(0, 0.92, 0);
    dishGroup.userData.animKind = 'radar_sweep';
    bldgBody.add(dishGroup);
    animatedParts.push(dishGroup);
    const dish = addPart(
      dishGroup,
      new THREE.CylinderGeometry(0.11, 0.04, 0.05, 10),
      mats.paper(PAPER_PALETTE.ivory, {
        roughness: 0.9,
        edgeStrength: 0.20,
        motif: 'factory_plate',
        translucency: 0.26
      }),
      bucket,
      { minAo: 0.88 }
    );
    dish.position.set(0.05, 0, 0.04);
    dish.rotation.x = Math.PI * 0.32;
  } else {
    const pennantGroup = new THREE.Group();
    pennantGroup.position.set(0.024, 0.96, 0);
    pennantGroup.userData.animKind = 'pennant_flutter';
    pennantGroup.userData.captureFlag = true;
    bldgBody.add(pennantGroup);
    animatedParts.push(pennantGroup);
    captureFlagGroup = pennantGroup;
    const flagShape = new THREE.Shape();
    flagShape.moveTo(0, 0.048);
    flagShape.lineTo(0.16, 0.012);
    flagShape.lineTo(0.125, -0.014);
    flagShape.lineTo(0.16, -0.042);
    flagShape.lineTo(0, -0.048);
    flagShape.closePath();
    const flagGeo = new THREE.ExtrudeGeometry(flagShape, { depth: 0.010, bevelEnabled: false });
    flagGeo.translate(0, 0, -0.005);
    addPart(
      pennantGroup,
      flagGeo,
      mats.paper(ramp[2], {
        roughness: 0.9,
        edgeStrength: 0.20,
        translucency: 0.36
      }),
      bucket,
      { minAo: 0.92 }
    );
  }

  if (occupied) buildOccupiedForecourt();
  return finalizeTerrain(occupied ? { x: 0, y: 0.015, z: 0.15, scale: 0.78 } : DEFAULT_MOUNT_OFFSET);
}

function attachCoVehicleSignatureKit(
  built: BuiltCardstockUnit,
  coId: CoId,
  isPrimaryCo: boolean,
  acted: boolean,
  faction: FactionId,
  mats: CardstockMaterialLibrary,
  bucket: CardstockDisposableBucket
): void {
  const { hullPivot, turretPivot } = built;
  const isAir = coId === 'celine' || coId === 'noah';
  hullPivot.scale.setScalar(1.14 * 1.08);

  const ramp = PAPER_PALETTE.factions[faction] ?? PAPER_PALETTE.factions.crimson;
  const goldMat = mats.paper(muteActedHex(PAPER_PALETTE.factions.amber[1], acted), {
    roughness: 0.88,
    edgeStrength: acted ? 0.14 : 0.22,
    motif: 'armor_plate'
  });
  const ivoryMat = mats.paper(muteActedHex(PAPER_PALETTE.ivory, acted), {
    roughness: 0.9,
    edgeStrength: 0.18,
    motif: 'wall_facade',
    translucency: 0.24
  });
  const accentMat = mats.paper(muteActedHex(ramp[2], acted), {
    flat: true,
    roughness: 0.9,
    edgeStrength: acted ? 0.14 : 0.20,
    motif: 'armor_plate',
    translucency: 0.32
  });
  const darkMat = mats.paper(muteActedHex(ramp[0], acted), {
    flat: true,
    roughness: 0.94,
    edgeStrength: 0.16,
    motif: 'armor_plate'
  });
  const kraftMat = mats.paper(muteActedHex(PAPER_PALETTE.kraft, acted), {
    roughness: 0.92,
    edgeStrength: 0.18,
    motif: 'factory_plate'
  });
  const redMat = mats.paper(muteActedHex(PAPER_PALETTE.stampRed, acted), {
    roughness: 0.9,
    edgeStrength: 0.20,
    motif: 'armor_plate'
  });
  const greenMat = mats.paper(muteActedHex(PAPER_PALETTE.factions.verdant[2], acted), {
    roughness: 0.9,
    edgeStrength: 0.20,
    motif: 'armor_plate'
  });
  const azureMat = mats.paper(muteActedHex(PAPER_PALETTE.factions.azure[2], acted), {
    roughness: 0.9,
    edgeStrength: 0.20,
    motif: 'armor_plate',
    translucency: coId === 'noah' ? 0.34 : 0.24
  });
  const sootMat = mats.paper(muteActedHex(PAPER_PALETTE.trackCharcoal, acted), {
    roughness: 0.95,
    edgeStrength: 0.16,
    motif: 'factory_plate'
  });

  const coMatJitters = new Map<THREE.Material, number>([
    [goldMat, partToneJitter(901, 0.025)],
    [accentMat, partToneJitter(902, 0.03)],
    [darkMat, partToneJitter(903, 0.03)],
    [kraftMat, partToneJitter(904, 0.03)]
  ]);
  const addCoPart = <T extends THREE.BufferGeometry>(
    parent: THREE.Object3D,
    geo: T,
    mat: THREE.Material,
    partBucket: CardstockDisposableBucket,
    opts?: { readonly minAo?: number; readonly cast?: boolean; readonly receive?: boolean }
  ): THREE.Mesh =>
    addPart(parent, geo, mat, partBucket, {
      ...opts,
      toneJitter: coMatJitters.get(mat)
    });

  // 1. 双层六角指挥官勋章底座（地面单位）或金边指挥翼标（空中 GUN）
  if (!isAir) {
    const outerMedal = addCoPart(
      hullPivot,
      new THREE.CylinderGeometry(0.365, 0.39, 0.014, 6),
      goldMat,
      bucket,
      { minAo: 0.88 }
    );
    outerMedal.position.y = 0.006;
    const innerMedal = addCoPart(
      hullPivot,
      new THREE.CylinderGeometry(0.325, 0.34, 0.016, 6),
      ivoryMat,
      bucket,
      { minAo: 0.92 }
    );
    innerMedal.position.y = 0.009;
    const crownBand = addCoPart(
      hullPivot,
      new THREE.CylinderGeometry(0.285, 0.30, 0.018, 6),
      isPrimaryCo ? redMat : accentMat,
      bucket,
      { minAo: 0.92 }
    );
    crownBand.position.y = 0.011;
  } else {
    for (const sx of [-0.21, 0.21]) {
      const tip = addCoPart(hullPivot, new THREE.BoxGeometry(0.068, 0.028, 0.16), goldMat, bucket, {
        minAo: 0.9
      });
      tip.position.set(sx, 0.48, 0.02);
    }
    const halo = addCoPart(
      hullPivot,
      new THREE.TorusGeometry(0.22, 0.013, 6, 12),
      goldMat,
      bucket,
      { minAo: 0.92 }
    );
    halo.rotation.x = Math.PI * 0.5;
    halo.position.set(0, 0.43, 0.01);
  }

  // 2. 加高折纸燕尾指挥旗（主席加双层金边 + 更大金晶顶尖）
  const flagAnchor = new THREE.Group();
  flagAnchor.position.set(isAir ? 0 : -0.14, isAir ? 0.57 : 0.22, isAir ? -0.22 : -0.20);
  hullPivot.add(flagAnchor);

  const mast = addCoPart(flagAnchor, new THREE.CylinderGeometry(0.011, 0.014, 0.36, 6), goldMat, bucket, {
    minAo: 0.92
  });
  mast.position.y = 0.18;

  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0);
  flagShape.lineTo(0.22, -0.028);
  flagShape.lineTo(0.16, -0.065);
  flagShape.lineTo(0.22, -0.102);
  flagShape.lineTo(0, -0.13);
  flagShape.closePath();
  const flagGeo = new THREE.ExtrudeGeometry(flagShape, { depth: 0.010, bevelEnabled: false });
  flagGeo.rotateY(Math.PI * 0.5);
  const flag = addCoPart(flagAnchor, flagGeo, accentMat, bucket, { minAo: 0.9 });
  flag.position.set(0, 0.345, 0);
  if (isPrimaryCo) {
    const trimPlate = addCoPart(flagAnchor, new THREE.BoxGeometry(0.014, 0.032, 0.19), goldMat, bucket, {
      minAo: 0.94
    });
    trimPlate.position.set(0.004, 0.328, -0.095);
    const crownBead = addCoPart(flagAnchor, new THREE.OctahedronGeometry(0.032, 0), goldMat, bucket, {
      minAo: 0.94
    });
    crownBead.position.y = 0.378;
  }

  // 3. 11 位 CO 专属折纸标志配件
  switch (coId) {
    case 'blaze': {
      const shoulder = addCoPart(hullPivot, new THREE.BoxGeometry(0.09, 0.07, 0.09), goldMat, bucket, {
        minAo: 0.86
      });
      shoulder.position.set(0.175, 0.31, 0.06);
      const pistonArm = addCoPart(
        hullPivot,
        new RoundedBoxGeometry(0.13, 0.13, 0.22, 2, 0.018),
        redMat,
        bucket,
        { minAo: 0.85 }
      );
      pistonArm.position.set(0.215, 0.27, 0.16);
      for (const kx of [-0.032, 0, 0.032]) {
        const stud = addCoPart(hullPivot, new THREE.CylinderGeometry(0.014, 0.014, 0.028, 6), goldMat, bucket, {
          minAo: 0.92
        });
        stud.rotation.x = Math.PI * 0.5;
        stud.position.set(0.215 + kx, 0.275, 0.275);
      }
      break;
    }
    case 'dolly': {
      const mount = turretPivot ?? hullPivot;
      const drillGroup = new THREE.Group();
      drillGroup.position.set(0, turretPivot ? 0.045 : 0.15, 0.30);
      mount.add(drillGroup);
      const coneGeo = new THREE.ConeGeometry(0.085, 0.26, 8);
      coneGeo.rotateX(Math.PI * 0.5);
      const cone = addCoPart(drillGroup, coneGeo, goldMat, bucket, { minAo: 0.88 });
      cone.position.z = 0.08;
      for (const rz of [0.02, 0.08, 0.14]) {
        const ring = addCoPart(
          drillGroup,
          new THREE.CylinderGeometry(0.092 - rz * 0.35, 0.092 - rz * 0.35, 0.018, 8),
          darkMat,
          bucket,
          { minAo: 0.9 }
        );
        ring.rotation.x = Math.PI * 0.5;
        ring.position.z = rz;
      }
      break;
    }
    case 'celine': {
      for (const sx of [-1, 1] as const) {
        const canard = addCoPart(hullPivot, new THREE.BoxGeometry(0.14, 0.016, 0.075), azureMat, bucket, {
          minAo: 0.9
        });
        canard.position.set(sx * 0.12, 0.49, 0.17);
        canard.rotation.y = sx * -0.35;
      }
      const scarf = addCoPart(hullPivot, new THREE.BoxGeometry(0.042, 0.012, 0.22), accentMat, bucket, {
        minAo: 0.92
      });
      scarf.position.set(-0.02, 0.54, -0.33);
      scarf.rotation.x = -0.14;
      break;
    }
    case 'noah': {
      const umbrellaGroup = new THREE.Group();
      umbrellaGroup.position.set(0, 0.66, 0.02);
      hullPivot.add(umbrellaGroup);
      const stem = addCoPart(umbrellaGroup, new THREE.CylinderGeometry(0.01, 0.01, 0.14, 6), kraftMat, bucket, {
        minAo: 0.9
      });
      stem.position.y = -0.02;
      const canopy = addCoPart(
        umbrellaGroup,
        new THREE.ConeGeometry(0.16, 0.065, 8),
        azureMat,
        bucket,
        { minAo: 0.9 }
      );
      canopy.position.y = 0.055;
      for (const [cx, cy, cz, cr] of [
        [-0.08, 0.08, -0.06, 0.052],
        [0.06, 0.09, -0.05, 0.046],
        [0, 0.11, -0.08, 0.055]
      ] as const) {
        const puff = addCoPart(umbrellaGroup, new THREE.IcosahedronGeometry(cr, 1), ivoryMat, bucket, {
          minAo: 0.94
        });
        puff.position.set(cx, cy, cz);
      }
      break;
    }
    case 'claudia': {
      const stack = addCoPart(
        hullPivot,
        new THREE.CylinderGeometry(0.052, 0.032, 0.15, 10),
        goldMat,
        bucket,
        { minAo: 0.88 }
      );
      stack.position.set(0.075, 0.25, -0.08);
      const chest = addCoPart(
        hullPivot,
        new RoundedBoxGeometry(0.16, 0.09, 0.11, 1, 0.012),
        kraftMat,
        bucket,
        { minAo: 0.88 }
      );
      chest.position.set(-0.04, 0.21, -0.19);
      const clasp = addCoPart(hullPivot, new THREE.BoxGeometry(0.168, 0.024, 0.035), goldMat, bucket, {
        minAo: 0.94
      });
      clasp.position.set(-0.04, 0.24, -0.19);
      break;
    }
    case 'seven': {
      const mount = turretPivot ?? hullPivot;
      const box = addCoPart(mount, new RoundedBoxGeometry(0.18, 0.11, 0.11, 1, 0.012), goldMat, bucket, {
        minAo: 0.88
      });
      box.position.set(0, 0.145, -0.02);
      for (let i = -1; i <= 1; i++) {
        const reel = addCoPart(mount, new THREE.CylinderGeometry(0.028, 0.028, 0.034, 10), ivoryMat, bucket, {
          minAo: 0.92
        });
        reel.rotation.z = Math.PI * 0.5;
        reel.position.set(i * 0.046, 0.145, 0.015);
      }
      const arm = addCoPart(mount, new THREE.BoxGeometry(0.018, 0.11, 0.018), kraftMat, bucket, {
        minAo: 0.9
      });
      arm.position.set(0.11, 0.175, -0.02);
      arm.rotation.z = -0.35;
      const knob = addCoPart(mount, new THREE.IcosahedronGeometry(0.026, 1), redMat, bucket, {
        minAo: 0.92
      });
      knob.position.set(0.135, 0.225, -0.02);
      break;
    }
    case 'hilda': {
      const mount = turretPivot ?? hullPivot;
      for (const sx of [-0.105, 0.105]) {
        const stem = addCoPart(mount, new THREE.CylinderGeometry(0.016, 0.02, 0.09, 8), kraftMat, bucket, {
          minAo: 0.88
        });
        stem.position.set(sx, 0.15, 0.02);
        const hornGeo = new THREE.ConeGeometry(0.068, 0.12, 10, 1, true);
        hornGeo.rotateX(Math.PI * 0.5);
        const horn = addCoPart(mount, hornGeo, goldMat, bucket, { minAo: 0.9 });
        horn.position.set(sx, 0.19, 0.06);
        horn.rotation.x = -0.25;
      }
      break;
    }
    case 'robin': {
      const mount = turretPivot ?? hullPivot;
      for (const sx of [-0.078, 0.078]) {
        const ear = addCoPart(mount, new THREE.ConeGeometry(0.044, 0.12, 4), accentMat, bucket, {
          minAo: 0.88
        });
        ear.position.set(sx, 0.15, -0.02);
        ear.rotation.z = sx * -1.4;
      }
      const sprig = addCoPart(hullPivot, new THREE.ConeGeometry(0.075, 0.11, 5), greenMat, bucket, {
        minAo: 0.88
      });
      sprig.rotation.x = Math.PI * 0.42;
      sprig.position.set(0.04, 0.19, 0.18);
      break;
    }
    case 'cinder': {
      const brim = addCoPart(hullPivot, new THREE.CylinderGeometry(0.13, 0.13, 0.018, 12), sootMat, bucket, {
        minAo: 0.85
      });
      brim.position.set(0, 0.43, 0);
      const hat = addCoPart(hullPivot, new THREE.CylinderGeometry(0.075, 0.085, 0.16, 12), sootMat, bucket, {
        minAo: 0.85
      });
      hat.position.set(0, 0.51, 0);
      const ribbon = addCoPart(hullPivot, new THREE.CylinderGeometry(0.084, 0.084, 0.028, 12), accentMat, bucket, {
        minAo: 0.9
      });
      ribbon.position.set(0, 0.46, 0);
      break;
    }
    case 'cog': {
      for (const sx of [-0.14, 0.14]) {
        const pillar = addCoPart(hullPivot, new THREE.BoxGeometry(0.026, 0.22, 0.026), goldMat, bucket, {
          minAo: 0.88
        });
        pillar.position.set(sx, 0.24, -0.05);
        const arm = addCoPart(hullPivot, new THREE.BoxGeometry(0.08, 0.022, 0.024), goldMat, bucket, {
          minAo: 0.9
        });
        arm.position.set(sx * 0.72, 0.34, -0.05);
        const gear = addCoPart(hullPivot, new THREE.CylinderGeometry(0.052, 0.052, 0.018, 6), kraftMat, bucket, {
          minAo: 0.9
        });
        gear.rotation.z = Math.PI * 0.5;
        gear.position.set(sx * 1.15, 0.28, -0.05);
      }
      break;
    }
    case 'zero': {
      const spire = addCoPart(hullPivot, new RoundedBoxGeometry(0.14, 0.22, 0.12, 1, 0.014), ivoryMat, bucket, {
        minAo: 0.9
      });
      spire.position.set(0, 0.52, -0.02);
      const chip = addCoPart(hullPivot, new THREE.BoxGeometry(0.075, 0.075, 0.018), greenMat, bucket, {
        minAo: 0.95
      });
      chip.position.set(0, 0.53, 0.046);
      break;
    }
    case 'ariel': {
      const mount = turretPivot ?? hullPivot;
      // 车体后部牛皮战情夹板 + 纸页 + 朱砂火漆章
      const board = addCoPart(
        hullPivot,
        new RoundedBoxGeometry(0.15, 0.022, 0.12, 1, 0.008),
        kraftMat,
        bucket,
        { minAo: 0.88 }
      );
      board.position.set(-0.04, 0.205, -0.18);
      board.rotation.x = -0.22;
      const sheet = addCoPart(hullPivot, new THREE.BoxGeometry(0.12, 0.012, 0.095), ivoryMat, bucket, {
        minAo: 0.94
      });
      sheet.position.set(-0.04, 0.217, -0.178);
      sheet.rotation.x = -0.22;
      const seal = addCoPart(
        hullPivot,
        new THREE.CylinderGeometry(0.022, 0.022, 0.014, 10),
        redMat,
        bucket,
        { minAo: 0.92 }
      );
      seal.position.set(-0.005, 0.226, -0.155);
      seal.rotation.x = -0.22;

      // 炮塔右侧黄铜白羽传令杆
      const quillShaft = addCoPart(
        mount,
        new THREE.CylinderGeometry(0.011, 0.015, 0.14, 8),
        goldMat,
        bucket,
        { minAo: 0.9 }
      );
      quillShaft.position.set(0.095, 0.165, -0.055);
      quillShaft.rotation.z = -0.26;
      const feather = addCoPart(mount, new THREE.ConeGeometry(0.04, 0.13, 4), ivoryMat, bucket, {
        minAo: 0.95
      });
      feather.scale.set(0.45, 1, 1.15);
      feather.position.set(0.122, 0.25, -0.065);
      feather.rotation.z = -0.32;
      break;
    }
  }
}
function attachDamagedPaperState(
  built: BuiltCardstockUnit,
  kind: CardstockUnitModelKind,
  mats: CardstockMaterialLibrary,
  bucket: CardstockDisposableBucket
): void {
  const isAir = kind === 'GUN';
  const smokeBaseY = isAir ? 0.58 : kind === 'WLK' || kind === 'LEV' ? 0.36 : 0.25;

  // 1) 卡纸折角焦痕贴片：体现半血单位纸边微卷受创质感（共享缓存材质，零额外材质膨胀）
  const creasePatch = addPart(
    built.hullPivot,
    new THREE.BoxGeometry(0.11, 0.014, 0.085),
    mats.paper(PAPER_PALETTE.kraftCrease, { roughness: 0.95, edgeStrength: 0.2 }),
    bucket,
    { minAo: 0.78, cast: false, receive: false }
  );
  creasePatch.position.set(0.06, smokeBaseY - 0.07, -0.04);
  creasePatch.rotation.set(0.28, 0.35, -0.32);
  creasePatch.userData.damagePatch = true;
  creasePatch.userData.skipGtao = true;

  // 2) 微缩棉纸慢飘烟团（放入 animatedParts，自动绕过静态合批并在 30Hz 节奏中缓升）
  const smokeGroup = new THREE.Group();
  smokeGroup.position.set(-0.03, smokeBaseY, -0.05);
  smokeGroup.userData.animKind = 'smoke_drift';
  smokeGroup.userData.damageSmoke = true;
  built.hullPivot.add(smokeGroup);
  (built.animatedParts as THREE.Group[]).push(smokeGroup);

  const puffDark = addPart(
    smokeGroup,
    new THREE.OctahedronGeometry(0.042, 0),
    mats.paper(PAPER_PALETTE.slateFoot, { roughness: 0.96, edgeStrength: 0.14 }),
    bucket,
    { minAo: 0.92, cast: false, receive: false }
  );
  puffDark.position.set(0, 0.04, 0);
  puffDark.userData.skipGtao = true;

  const puffLight = addPart(
    smokeGroup,
    new THREE.OctahedronGeometry(0.031, 0),
    mats.paper(PAPER_PALETTE.ivory, { roughness: 0.95, edgeStrength: 0.12 }),
    bucket,
    { minAo: 0.95, cast: false, receive: false }
  );
  puffLight.position.set(0.036, 0.105, -0.02);
  puffLight.userData.skipGtao = true;
}

export function buildCardstockUnitModel(
  kind: CardstockUnitModelKind,
  faction: FactionId,
  mats: CardstockMaterialLibrary,
  bucket: CardstockDisposableBucket,
  countOrOpts: 1 | 2 | 3 | CardstockUnitBuildOptions = 3
): BuiltCardstockUnit {
  const countOverride: 1 | 2 | 3 =
    typeof countOrOpts === 'number' ? countOrOpts : countOrOpts.countOverride ?? 3;
  const acted = Boolean(typeof countOrOpts === 'object' ? countOrOpts.acted : false);
  const coId = typeof countOrOpts === 'object' ? countOrOpts.coId : undefined;
  const heroBuilt = isHeroUnitKind(kind)
    ? sharedHeroModelLibrary.instantiateHeroUnit(kind, faction, mats, bucket, {
        countOverride,
        acted,
        coId
      })
    : null;
  const built = heroBuilt ?? buildBaseCardstockUnitModel(kind, faction, mats, bucket, countOrOpts);
  if (coId) {
    const isPrimaryCo = typeof countOrOpts === 'object' ? countOrOpts.isPrimaryCo !== false : true;
    attachCoVehicleSignatureKit(built, coId, isPrimaryCo, acted, faction, mats, bucket);
  }
  const damaged = Boolean(typeof countOrOpts === 'object' ? countOrOpts.damaged : false);
  if (damaged) {
    attachDamagedPaperState(built, kind, mats, bucket);
  }
  if (!heroBuilt) {
    const { hullPivot, turretPivot, contactDecal, animatedParts } = built;
    mergeStaticMeshesInGroup(
      hullPivot,
      bucket,
      new Set<THREE.Object3D>([contactDecal, ...animatedParts, ...(turretPivot ? [turretPivot] : [])])
    );
    if (turretPivot !== null) {
      mergeStaticMeshesInGroup(turretPivot, bucket, new Set<THREE.Object3D>(animatedParts));
    }
  }
  return built;
}

function addTankTreads(
  hullPivot: THREE.Group,
  mats: CardstockMaterialLibrary,
  bucket: CardstockDisposableBucket,
  hullMat: THREE.Material,
  opts: {
    readonly trackOffsetX: number;
    readonly trackWidth: number;
    readonly trackHeight: number;
    readonly trackLength: number;
    readonly wheelCount: number;
    readonly trackJitter?: number;
    readonly wheelJitter?: number;
  }
): void {
  const trackMat = mats.paper(PAPER_PALETTE.trackCharcoal, {
    roughness: 0.96,
    edgeStrength: 0.16,
    motif: 'armor_plate'
  });
  const { trackOffsetX, trackWidth, trackHeight, trackLength, wheelCount } = opts;
  for (const sx of [-trackOffsetX, trackOffsetX]) {
    const track = addPart(
      hullPivot,
      new RoundedBoxGeometry(trackWidth, trackHeight, trackLength, 2, 0.028),
      trackMat,
      bucket,
      { minAo: 0.72, toneJitter: opts.trackJitter }
    );
    track.position.set(sx, trackHeight * 0.5, 0);

    for (let i = 0; i < wheelCount; i++) {
      const z = ((i + 0.5) / wheelCount - 0.5) * (trackLength * 0.68);
      const wheelGeo = new THREE.CylinderGeometry(trackHeight * 0.32, trackHeight * 0.32, 0.024, 10);
      wheelGeo.rotateZ(Math.PI * 0.5);
      const wheel = addPart(hullPivot, wheelGeo, hullMat, bucket, {
        minAo: 0.82,
        toneJitter: opts.wheelJitter
      });
      wheel.position.set(sx + Math.sign(sx) * (trackWidth * 0.5 + 0.004), trackHeight * 0.45, z);
    }
  }
}

function buildBaseCardstockUnitModel(
  kind: CardstockUnitModelKind,
  faction: FactionId,
  mats: CardstockMaterialLibrary,
  bucket: CardstockDisposableBucket,
  countOrOpts: 1 | 2 | 3 | CardstockUnitBuildOptions = 3
): BuiltCardstockUnit {
  const countOverride = typeof countOrOpts === 'number' ? countOrOpts : countOrOpts.countOverride ?? 3;
  const acted = typeof countOrOpts === 'number' ? false : Boolean(countOrOpts.acted);
  const ramp = PAPER_PALETTE.factions[faction] ?? PAPER_PALETTE.factions.crimson;
  const isInfantry = kind === 'INF' || kind === 'EXO';
  const isIndustrial = kind === 'HOW' || kind === 'KAT' || kind === 'SUP';
  const kindSeed = kind.charCodeAt(0) * 31 + kind.charCodeAt(1) * 7;
  const unitMotif: PaperPrintMotif = isInfantry
    ? 'infantry_card'
    : isIndustrial
      ? 'factory_plate'
      : 'armor_plate';
  const edgeBase = acted ? 0.14 : 0.20;
  const matOpts = acted
    ? { flat: true, roughness: 0.96, edgeStrength: edgeBase, motif: unitMotif }
    : { flat: true, roughness: 0.93, edgeStrength: edgeBase, motif: unitMotif };
  const armorLight = mats.paper(muteActedHex(ramp[2], acted), {
    ...matOpts,
    roughness: acted ? 0.96 : 0.92,
    translucency: isInfantry ? 0.22 : 0
  });
  const armorBase = mats.paper(muteActedHex(ramp[1], acted), {
    ...matOpts,
    translucency: isInfantry ? 0.22 : 0
  });
  const armorDark = mats.paper(muteActedHex(ramp[0], acted), {
    ...matOpts,
    roughness: acted ? 0.97 : 0.94
  });
  const kraftBarrel = mats.paper(muteActedHex(PAPER_PALETTE.kraft, acted), {
    roughness: acted ? 0.95 : 0.92,
    edgeStrength: acted ? 0.14 : 0.18,
    motif: isInfantry ? 'plain_meadow' : 'factory_plate'
  });
  const trackMat = mats.paper(PAPER_PALETTE.trackCharcoal, {
    roughness: 0.96,
    edgeStrength: 0.16,
    motif: 'armor_plate'
  });
  const ivoryMat = mats.paper(muteActedHex(PAPER_PALETTE.ivory, acted), {
    roughness: 0.9,
    edgeStrength: 0.18,
    motif: 'wall_facade'
  });
  const rocketTipMat = mats.paper(muteActedHex(PAPER_PALETTE.stampRed, acted), {
    roughness: 0.92,
    edgeStrength: 0.20,
    motif: 'armor_plate'
  });

  const jitterLight = partToneJitter(kindSeed + 1, 0.03);
  const jitterBase = partToneJitter(kindSeed + 2, 0.03);
  const jitterDark = partToneJitter(kindSeed + 3, 0.03);
  const jitterKraft = partToneJitter(kindSeed + 4, 0.025);
  const jitterTrack = partToneJitter(kindSeed + 5, 0.02);
  const unitMatJitters = new Map<THREE.Material, number>([
    [armorLight, jitterLight],
    [armorBase, jitterBase],
    [armorDark, jitterDark],
    [kraftBarrel, jitterKraft],
    [trackMat, jitterTrack]
  ]);
  const addUnitPart = <T extends THREE.BufferGeometry>(
    parent: THREE.Object3D,
    geo: T,
    mat: THREE.Material,
    partBucket: CardstockDisposableBucket,
    opts?: { readonly minAo?: number; readonly cast?: boolean; readonly receive?: boolean }
  ): THREE.Mesh =>
    addPart(parent, geo, mat, partBucket, {
      ...opts,
      toneJitter: unitMatJitters.get(mat)
    });

  const root = new THREE.Group();
  const hullPivot = new THREE.Group();
  hullPivot.scale.setScalar(1.14);
  root.add(hullPivot);
  let turretPivot: THREE.Group | null = null;
  const animatedParts: THREE.Group[] = [];

  const isAir = kind === 'GUN';
  const contactDecal = mats.createContactAoDecal(
    kind === 'LEV' ? 0.38 : isAir ? 0.28 : 0.33,
    kind === 'LEV' ? 0.34 : isAir ? 0.24 : 0.30,
    isAir ? 0.62 : 0.88,
    bucket
  );
  contactDecal.position.set(0.02, 0.002, 0.02);
  root.add(contactDecal);

  if (kind === 'LT' || kind === 'LEV') {
    const heavy = kind === 'LEV';
    addTankTreads(hullPivot, mats, bucket, armorDark, {
      trackOffsetX: heavy ? 0.22 : 0.165,
      trackWidth: heavy ? 0.125 : 0.09,
      trackHeight: heavy ? 0.135 : 0.115,
      trackLength: heavy ? 0.68 : 0.54,
      wheelCount: heavy ? 4 : 3,
      trackJitter: jitterTrack,
      wheelJitter: jitterDark
    });

    const hull = addUnitPart(
      hullPivot,
      new RoundedBoxGeometry(heavy ? 0.35 : 0.28, heavy ? 0.15 : 0.125, heavy ? 0.60 : 0.48, 2, 0.022),
      armorLight,
      bucket,
      { minAo: 0.78 }
    );
    hull.position.set(0, heavy ? 0.12 : 0.10, 0);

    const glareShield = addUnitPart(
      hullPivot,
      new THREE.BoxGeometry(heavy ? 0.33 : 0.26, 0.06, 0.16),
      armorBase,
      bucket,
      { minAo: 0.84 }
    );
    glareShield.position.set(0, heavy ? 0.16 : 0.135, heavy ? 0.24 : 0.19);
    glareShield.rotation.x = 0.32;

    // 2 层纸艺叠片微结构：外悬挡泥板 + 车尾散热百叶 + 炮塔尾舱箱 + 炮口双层卷箍
    for (const sx of [-1, 1] as const) {
      const fender = addUnitPart(
        hullPivot,
        new THREE.BoxGeometry(heavy ? 0.13 : 0.095, 0.022, heavy ? 0.70 : 0.56),
        armorDark,
        bucket,
        { minAo: 0.84 }
      );
      fender.position.set(sx * (heavy ? 0.22 : 0.165), heavy ? 0.145 : 0.125, 0);
    }
    const vent = addUnitPart(
      hullPivot,
      new THREE.BoxGeometry(heavy ? 0.22 : 0.18, 0.025, 0.12),
      trackMat,
      bucket,
      { minAo: 0.82 }
    );
    vent.position.set(0, heavy ? 0.19 : 0.16, heavy ? -0.22 : -0.18);

    if (heavy) {
      const eliteGoldMat = mats.paper(muteActedHex(PAPER_PALETTE.factions.amber[1], acted), {
        roughness: 0.88,
        edgeStrength: acted ? 0.14 : 0.22,
        motif: 'armor_plate'
      });
      const blade = addUnitPart(
        hullPivot,
        new RoundedBoxGeometry(0.52, 0.09, 0.045, 2, 0.01),
        kraftBarrel,
        bucket,
        { minAo: 0.8 }
      );
      blade.position.set(0, 0.055, 0.355);
      blade.rotation.x = -0.22;
      for (const cx of [-0.15, 0.15]) {
        const chevron = addUnitPart(
          hullPivot,
          new THREE.BoxGeometry(0.11, 0.032, 0.022),
          eliteGoldMat,
          bucket,
          { minAo: 0.9 }
        );
        chevron.position.set(cx, 0.068, 0.376);
        chevron.rotation.x = -0.22;
        chevron.rotation.z = cx < 0 ? 0.24 : -0.24;
      }
    }

    turretPivot = new THREE.Group();
    turretPivot.position.set(0, heavy ? 0.22 : 0.18, heavy ? -0.04 : -0.02);
    hullPivot.add(turretPivot);

    const turret = addUnitPart(
      turretPivot,
      new RoundedBoxGeometry(heavy ? 0.31 : 0.22, heavy ? 0.125 : 0.10, heavy ? 0.33 : 0.25, 2, 0.022),
      armorBase,
      bucket,
      { minAo: 0.82 }
    );
    turret.position.y = heavy ? 0.055 : 0.045;

    const bustle = addUnitPart(
      turretPivot,
      new RoundedBoxGeometry(heavy ? 0.24 : 0.18, 0.075, 0.08, 1, 0.01),
      armorDark,
      bucket,
      { minAo: 0.84 }
    );
    bustle.position.set(0, heavy ? 0.065 : 0.055, heavy ? -0.18 : -0.14);

    const cupola = addUnitPart(
      turretPivot,
      new THREE.CylinderGeometry(0.055, 0.062, 0.038, 10),
      armorDark,
      bucket,
      { minAo: 0.88 }
    );
    cupola.position.set(-0.045, heavy ? 0.128 : 0.108, -0.03);
    if (heavy) {
      const topStripe = addUnitPart(
        turretPivot,
        new THREE.BoxGeometry(0.068, 0.014, 0.24),
        mats.paper(muteActedHex(PAPER_PALETTE.factions.amber[1], acted), {
          roughness: 0.88,
          edgeStrength: acted ? 0.14 : 0.22,
          motif: 'armor_plate'
        }),
        bucket,
        { minAo: 0.9 }
      );
      topStripe.position.set(0.055, 0.122, 0.02);
    }

    // 局部牛皮纸卷筒炮管 + 炮口制退器箍环（+Z 为正前）
    const barrelOffsets = heavy ? ([-0.065, 0.065] as const) : ([0] as const);
    for (const bx of barrelOffsets) {
      const len = heavy ? 0.36 : 0.28;
      const barrelGeo = new THREE.CylinderGeometry(0.022, 0.028, len, 10);
      barrelGeo.rotateX(Math.PI * 0.5);
      const barrel = addUnitPart(turretPivot, barrelGeo, kraftBarrel, bucket, { minAo: 0.86 });
      const bZ = (heavy ? 0.16 : 0.12) + len * 0.45;
      barrel.position.set(bx, heavy ? 0.058 : 0.048, bZ);

      const muzzleGeo = new THREE.CylinderGeometry(0.031, 0.031, 0.045, 10);
      muzzleGeo.rotateX(Math.PI * 0.5);
      const muzzle = addUnitPart(turretPivot, muzzleGeo, armorDark, bucket, { minAo: 0.88 });
      muzzle.position.set(bx, heavy ? 0.058 : 0.048, bZ + len * 0.48);
    }
    return { root, hullPivot, turretPivot, contactDecal, animatedParts };
  }

  if (kind === 'WLK') {
    const cab = addUnitPart(
      hullPivot,
      new RoundedBoxGeometry(0.28, 0.22, 0.32, 2, 0.028),
      armorLight,
      bucket,
      { minAo: 0.8 }
    );
    cab.position.set(0, 0.31, 0);

    const visor = addUnitPart(hullPivot, new THREE.BoxGeometry(0.18, 0.075, 0.04), trackMat, bucket, {
      minAo: 0.9
    });
    visor.position.set(0, 0.34, 0.155);

    const gunGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.24, 8);
    gunGeo.rotateX(Math.PI * 0.5);
    for (const gx of [-0.165, 0.165]) {
      const pod = addUnitPart(hullPivot, new RoundedBoxGeometry(0.07, 0.08, 0.16, 2, 0.012), armorBase, bucket, {
        minAo: 0.82
      });
      pod.position.set(gx, 0.31, 0.03);
      const barrel = addUnitPart(hullPivot, gunGeo.clone(), kraftBarrel, bucket, { minAo: 0.86 });
      barrel.position.set(gx, 0.31, 0.16);
    }
    bucket.geometries.push(gunGeo);

    // 4 条三段式反关节纸腿
    for (const [lx, lz] of [
      [-0.17, 0.12],
      [0.17, 0.12],
      [-0.17, -0.13],
      [0.17, -0.13]
    ] as const) {
      const sideSign = Math.sign(lx);
      const hip = addUnitPart(hullPivot, new THREE.BoxGeometry(0.07, 0.055, 0.06), armorDark, bucket, {
        minAo: 0.78
      });
      hip.position.set(lx * 0.85, 0.24, lz);
      const thigh = addUnitPart(hullPivot, new THREE.BoxGeometry(0.055, 0.16, 0.065), armorBase, bucket, {
        minAo: 0.78
      });
      thigh.position.set(lx + sideSign * 0.035, 0.16, lz * 1.15);
      thigh.rotation.z = -sideSign * 0.32;
      const shin = addUnitPart(hullPivot, new THREE.BoxGeometry(0.048, 0.15, 0.055), armorLight, bucket, {
        minAo: 0.75
      });
      shin.position.set(lx + sideSign * 0.05, 0.065, lz * 1.15);
      const foot = addUnitPart(hullPivot, new THREE.BoxGeometry(0.08, 0.025, 0.11), kraftBarrel, bucket, {
        minAo: 0.76
      });
      foot.position.set(lx + sideSign * 0.055, 0.012, lz * 1.15 + 0.01);
    }
    return { root, hullPivot, turretPivot: null, contactDecal, animatedParts };
  }

  if (kind === 'INF') {
    const trayShape = new THREE.Shape();
    trayShape.absarc(0, 0, 0.27, 0, Math.PI * 2, false);
    const trayGeo = new THREE.ExtrudeGeometry(trayShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.004,
      bevelSegments: 1
    });
    trayGeo.rotateX(-Math.PI * 0.5);
    addUnitPart(hullPivot, trayGeo, kraftBarrel, bucket, { minAo: 0.85 });

    const pullTab = addUnitPart(
      hullPivot,
      new RoundedBoxGeometry(0.11, 0.022, 0.16, 2, 0.004),
      armorBase,
      bucket,
      { minAo: 0.86 }
    );
    pullTab.position.set(0, 0.011, -0.25);

    // 激光模切厚卡纸人形剪影（旋转至枪口面朝 +Z 与整车朝向一致）
    const figShape = new THREE.Shape();
    figShape.moveTo(-0.045, 0);
    figShape.lineTo(-0.048, 0.14);
    figShape.lineTo(-0.065, 0.25);
    figShape.lineTo(-0.036, 0.27);
    figShape.quadraticCurveTo(0, 0.34, 0.036, 0.27);
    figShape.lineTo(0.065, 0.24);
    figShape.lineTo(0.105, 0.23);
    figShape.lineTo(0.105, 0.205);
    figShape.lineTo(0.055, 0.20);
    figShape.lineTo(0.046, 0.13);
    figShape.lineTo(0.044, 0);
    figShape.closePath();

    const figGeo = new THREE.ExtrudeGeometry(figShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 1
    });
    figGeo.translate(0, 0, -0.012);
    figGeo.rotateY(-Math.PI * 0.5); // 使枪口指向 +Z 前方
    applyBoxPrintUVs(figGeo, 2.2);
    applyVertexCreviceAO(figGeo, { minAo: 0.78, toneJitter: jitterBase });
    bucket.geometries.push(figGeo);

    const slots: ReadonlyArray<readonly [number, number, number]> =
      countOverride === 3
        ? [
            [-0.12, -0.06, -0.15],
            [0.01, 0.08, 0.05],
            [0.12, -0.04, 0.18]
          ]
        : countOverride === 2
          ? [
              [-0.09, 0.02, -0.1],
              [0.10, -0.02, 0.12]
            ]
          : [[0, 0.02, 0]];

    slots.forEach(([sx, sz, ry], idx) => {
      const m = new THREE.Mesh(figGeo, idx === 1 ? armorLight : armorBase);
      m.position.set(sx, 0.016, sz);
      m.rotation.y = ry;
      m.castShadow = true;
      m.receiveShadow = true;
      hullPivot.add(m);
    });
    return { root, hullPivot, turretPivot: null, contactDecal, animatedParts };
  }

  if (kind === 'HOW') {
    addTankTreads(hullPivot, mats, bucket, armorDark, {
      trackOffsetX: 0.165,
      trackWidth: 0.09,
      trackHeight: 0.11,
      trackLength: 0.56,
      wheelCount: 3,
      trackJitter: jitterTrack,
      wheelJitter: jitterDark
    });

    const chassis = addUnitPart(
      hullPivot,
      new RoundedBoxGeometry(0.28, 0.12, 0.48, 2, 0.02),
      armorLight,
      bucket,
      { minAo: 0.78 }
    );
    chassis.position.set(0, 0.10, 0.02);

    // 驻锄后撑架
    const spade = addUnitPart(hullPivot, new THREE.BoxGeometry(0.24, 0.07, 0.07), kraftBarrel, bucket, {
      minAo: 0.76
    });
    spade.position.set(0, 0.04, -0.27);
    spade.rotation.x = 0.4;

    turretPivot = new THREE.Group();
    turretPivot.position.set(0, 0.18, -0.04);
    hullPivot.add(turretPivot);

    const shield = addUnitPart(
      turretPivot,
      new RoundedBoxGeometry(0.25, 0.14, 0.04, 2, 0.008),
      armorBase,
      bucket,
      { minAo: 0.84 }
    );
    shield.position.set(0, 0.07, 0.08);
    shield.rotation.x = -0.24;

    const longBarrel = new THREE.CylinderGeometry(0.022, 0.032, 0.42, 10);
    longBarrel.rotateX(Math.PI * 0.5);
    const barrelMesh = addUnitPart(turretPivot, longBarrel, kraftBarrel, bucket, { minAo: 0.88 });
    barrelMesh.position.set(0, 0.13, 0.21);
    barrelMesh.rotation.x = -0.56; // 约 32°~38° 高仰角榴弹炮管
    return { root, hullPivot, turretPivot, contactDecal, animatedParts };
  }

  if (kind === 'FLK') {
    addTankTreads(hullPivot, mats, bucket, armorDark, {
      trackOffsetX: 0.16,
      trackWidth: 0.085,
      trackHeight: 0.105,
      trackLength: 0.52,
      wheelCount: 3,
      trackJitter: jitterTrack,
      wheelJitter: jitterDark
    });

    const hull = addUnitPart(
      hullPivot,
      new RoundedBoxGeometry(0.27, 0.135, 0.46, 2, 0.02),
      armorLight,
      bucket,
      { minAo: 0.78 }
    );
    hull.position.set(0, 0.10, 0);

    turretPivot = new THREE.Group();
    turretPivot.position.set(0, 0.185, 0);
    hullPivot.add(turretPivot);

    const mount = addUnitPart(
      turretPivot,
      new RoundedBoxGeometry(0.22, 0.11, 0.24, 2, 0.018),
      armorBase,
      bucket,
      { minAo: 0.82 }
    );
    mount.position.y = 0.05;

    for (const bx of [-0.045, 0.045]) {
      const aaBarrel = new THREE.CylinderGeometry(0.015, 0.02, 0.30, 8);
      aaBarrel.rotateX(Math.PI * 0.5);
      const m = addUnitPart(turretPivot, aaBarrel, kraftBarrel, bucket, { minAo: 0.86 });
      m.position.set(bx, 0.095, 0.17);
      m.rotation.x = -0.45;
    }
    const dish = addUnitPart(turretPivot, new THREE.CylinderGeometry(0.085, 0.03, 0.035, 10), kraftBarrel, bucket, {
      minAo: 0.88
    });
    dish.position.set(0, 0.155, -0.09);
    dish.rotation.x = 0.55;
    return { root, hullPivot, turretPivot, contactDecal, animatedParts };
  }

  if (kind === 'EXO') {
    const trayShape = new THREE.Shape();
    trayShape.absarc(0, 0, 0.28, 0, Math.PI * 2, false);
    const trayGeo = new THREE.ExtrudeGeometry(trayShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.004,
      bevelSegments: 1
    });
    trayGeo.rotateX(-Math.PI * 0.5);
    addUnitPart(hullPivot, trayGeo, kraftBarrel, bucket, { minAo: 0.85 });

    const slots: ReadonlyArray<readonly [number, number, number]> =
      countOverride === 3
        ? [
            [-0.125, -0.05, -0.14],
            [0.01, 0.09, 0.04],
            [0.125, -0.04, 0.16]
          ]
        : countOverride === 2
          ? [
              [-0.095, 0.02, -0.1],
              [0.105, -0.02, 0.12]
            ]
          : [[0, 0.02, 0]];

    for (let idx = 0; idx < slots.length; idx++) {
      const [sx, sz, ry] = slots[idx]!;
      const fig = new THREE.Group();
      fig.position.set(sx, 0.018, sz);
      fig.rotation.y = ry;
      hullPivot.add(fig);

      const legs = addUnitPart(fig, new THREE.BoxGeometry(0.095, 0.12, 0.075), armorDark, bucket, { minAo: 0.78 });
      legs.position.y = 0.06;
      const torso = addUnitPart(
        fig,
        new RoundedBoxGeometry(0.135, 0.14, 0.105, 1, 0.016),
        idx === 1 ? armorLight : armorBase,
        bucket,
        { minAo: 0.82 }
      );
      torso.position.y = 0.18;
      const visor = addUnitPart(fig, new THREE.BoxGeometry(0.08, 0.036, 0.025), trackMat, bucket, { minAo: 0.9 });
      visor.position.set(0, 0.26, 0.045);
      const helm = addUnitPart(fig, new RoundedBoxGeometry(0.095, 0.075, 0.095, 1, 0.015), armorLight, bucket, {
        minAo: 0.88
      });
      helm.position.set(0, 0.27, 0);
      const pack = addUnitPart(fig, new THREE.CylinderGeometry(0.032, 0.034, 0.12, 8), kraftBarrel, bucket, {
        minAo: 0.82
      });
      pack.position.set(0, 0.19, -0.065);
      const bazookaGeo = new THREE.CylinderGeometry(0.020, 0.024, 0.24, 8);
      bazookaGeo.rotateX(Math.PI * 0.5);
      const bazooka = addUnitPart(fig, bazookaGeo, kraftBarrel, bucket, { minAo: 0.88 });
      bazooka.position.set(0.075, 0.23, 0.04);
    }
    return { root, hullPivot, turretPivot: null, contactDecal, animatedParts };
  }

  if (kind === 'SCT') {
    const hull = addUnitPart(
      hullPivot,
      new RoundedBoxGeometry(0.24, 0.105, 0.46, 2, 0.022),
      armorLight,
      bucket,
      { minAo: 0.78 }
    );
    hull.position.set(0, 0.115, 0);

    const nose = addUnitPart(hullPivot, new THREE.BoxGeometry(0.22, 0.065, 0.15), armorBase, bucket, {
      minAo: 0.84
    });
    nose.position.set(0, 0.125, 0.19);
    nose.rotation.x = 0.35;

    const wheelGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.046, 12);
    wheelGeo.rotateZ(Math.PI * 0.5);
    const hubGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.052, 10);
    hubGeo.rotateZ(Math.PI * 0.5);
    bucket.geometries.push(wheelGeo, hubGeo);

    for (const sx of [-0.145, 0.145]) {
      for (const wz of [-0.15, 0.0, 0.15]) {
        const tire = addUnitPart(hullPivot, wheelGeo.clone(), trackMat, bucket, { minAo: 0.74 });
        tire.position.set(sx, 0.058, wz);
        const hub = addUnitPart(hullPivot, hubGeo.clone(), armorDark, bucket, { minAo: 0.84 });
        hub.position.set(sx, 0.058, wz);
      }
      const fender = addUnitPart(hullPivot, new THREE.BoxGeometry(0.068, 0.018, 0.44), armorDark, bucket, {
        minAo: 0.84
      });
      fender.position.set(sx, 0.125, 0);
    }

    turretPivot = new THREE.Group();
    turretPivot.position.set(0, 0.17, -0.02);
    hullPivot.add(turretPivot);

    const turret = addUnitPart(
      turretPivot,
      new RoundedBoxGeometry(0.17, 0.08, 0.19, 2, 0.018),
      armorBase,
      bucket,
      { minAo: 0.84 }
    );
    turret.position.y = 0.04;
    for (const bx of [-0.032, 0.032]) {
      const mgGeo = new THREE.CylinderGeometry(0.012, 0.016, 0.22, 8);
      mgGeo.rotateX(Math.PI * 0.5);
      const mg = addUnitPart(turretPivot, mgGeo, kraftBarrel, bucket, { minAo: 0.88 });
      mg.position.set(bx, 0.048, 0.14);
    }
    const lamp = addUnitPart(turretPivot, new THREE.CylinderGeometry(0.024, 0.024, 0.028, 8), ivoryMat, bucket, {
      minAo: 0.92
    });
    lamp.rotation.x = Math.PI * 0.5;
    lamp.position.set(-0.055, 0.085, 0.05);
    return { root, hullPivot, turretPivot, contactDecal, animatedParts };
  }

  if (kind === 'SUP') {
    addTankTreads(hullPivot, mats, bucket, armorDark, {
      trackOffsetX: 0.155,
      trackWidth: 0.085,
      trackHeight: 0.105,
      trackLength: 0.54,
      wheelCount: 3,
      trackJitter: jitterTrack,
      wheelJitter: jitterDark
    });

    const bed = addUnitPart(
      hullPivot,
      new RoundedBoxGeometry(0.28, 0.085, 0.50, 2, 0.016),
      armorBase,
      bucket,
      { minAo: 0.78 }
    );
    bed.position.set(0, 0.10, 0);

    const cab = addUnitPart(
      hullPivot,
      new RoundedBoxGeometry(0.26, 0.135, 0.18, 2, 0.02),
      armorLight,
      bucket,
      { minAo: 0.82 }
    );
    cab.position.set(0, 0.18, 0.14);
    const visor = addUnitPart(hullPivot, new THREE.BoxGeometry(0.20, 0.042, 0.025), trackMat, bucket, {
      minAo: 0.9
    });
    visor.position.set(0, 0.20, 0.225);

    const crate = addUnitPart(
      hullPivot,
      new RoundedBoxGeometry(0.21, 0.11, 0.19, 1, 0.012),
      kraftBarrel,
      bucket,
      { minAo: 0.84 }
    );
    crate.position.set(0, 0.19, -0.11);
    const strap = addUnitPart(hullPivot, new THREE.BoxGeometry(0.22, 0.018, 0.04), ivoryMat, bucket, {
      minAo: 0.9
    });
    strap.position.set(0, 0.248, -0.11);

    const drumGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.14, 10);
    drumGeo.rotateZ(Math.PI * 0.5);
    const drum = addUnitPart(hullPivot, drumGeo, armorDark, bucket, { minAo: 0.85 });
    drum.position.set(0, 0.18, 0.01);

    const craneArm = addUnitPart(hullPivot, new THREE.BoxGeometry(0.032, 0.14, 0.032), kraftBarrel, bucket, {
      minAo: 0.86
    });
    craneArm.position.set(0.11, 0.25, -0.06);
    craneArm.rotation.x = 0.45;
    return { root, hullPivot, turretPivot: null, contactDecal, animatedParts };
  }

  if (kind === 'HOV') {
    const skirt = addUnitPart(
      hullPivot,
      new THREE.CylinderGeometry(0.27, 0.30, 0.085, 8),
      trackMat,
      bucket,
      { minAo: 0.72 }
    );
    skirt.scale.set(0.95, 1, 1.15);
    skirt.position.set(0, 0.055, 0);

    const trimRing = addUnitPart(
      hullPivot,
      new THREE.CylinderGeometry(0.285, 0.295, 0.022, 8),
      ivoryMat,
      bucket,
      { minAo: 0.86 }
    );
    trimRing.scale.set(0.95, 1, 1.15);
    trimRing.position.set(0, 0.085, 0);

    const hull = addUnitPart(
      hullPivot,
      new RoundedBoxGeometry(0.30, 0.105, 0.48, 2, 0.022),
      armorLight,
      bucket,
      { minAo: 0.8 }
    );
    hull.position.set(0, 0.14, 0.01);

    for (const sx of [-0.115, 0.115]) {
      const cowlGeo = new THREE.CylinderGeometry(0.065, 0.072, 0.10, 10);
      cowlGeo.rotateX(Math.PI * 0.5);
      const cowl = addUnitPart(hullPivot, cowlGeo, armorDark, bucket, { minAo: 0.8 });
      cowl.position.set(sx, 0.185, -0.22);
      const fanGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.02, 8);
      fanGeo.rotateX(Math.PI * 0.5);
      addUnitPart(hullPivot, fanGeo, kraftBarrel, bucket, { minAo: 0.88 }).position.set(sx, 0.185, -0.26);
    }

    turretPivot = new THREE.Group();
    turretPivot.position.set(0, 0.20, 0.01);
    hullPivot.add(turretPivot);

    const turret = addUnitPart(
      turretPivot,
      new RoundedBoxGeometry(0.22, 0.095, 0.24, 2, 0.022),
      armorBase,
      bucket,
      { minAo: 0.84 }
    );
    turret.position.y = 0.045;

    const railGeo = new THREE.CylinderGeometry(0.020, 0.026, 0.30, 10);
    railGeo.rotateX(Math.PI * 0.5);
    const barrel = addUnitPart(turretPivot, railGeo, kraftBarrel, bucket, { minAo: 0.88 });
    barrel.position.set(0, 0.052, 0.21);
    return { root, hullPivot, turretPivot, contactDecal, animatedParts };
  }

  if (kind === 'KAT') {
    const chassis = addUnitPart(
      hullPivot,
      new RoundedBoxGeometry(0.25, 0.085, 0.56, 2, 0.016),
      armorBase,
      bucket,
      { minAo: 0.78 }
    );
    chassis.position.set(0, 0.105, 0);

    const cab = addUnitPart(
      hullPivot,
      new RoundedBoxGeometry(0.23, 0.13, 0.16, 2, 0.018),
      armorLight,
      bucket,
      { minAo: 0.82 }
    );
    cab.position.set(0, 0.185, 0.17);
    const slit = addUnitPart(hullPivot, new THREE.BoxGeometry(0.18, 0.038, 0.024), trackMat, bucket, {
      minAo: 0.9
    });
    slit.position.set(0, 0.205, 0.245);

    const wheelGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.048, 12);
    wheelGeo.rotateZ(Math.PI * 0.5);
    for (const sx of [-0.145, 0.145]) {
      for (const wz of [-0.19, -0.02, 0.17]) {
        const w = addUnitPart(hullPivot, wheelGeo.clone(), trackMat, bucket, { minAo: 0.74 });
        w.position.set(sx, 0.056, wz);
      }
      const stack = addUnitPart(hullPivot, new THREE.CylinderGeometry(0.018, 0.022, 0.16, 8), kraftBarrel, bucket, {
        minAo: 0.86
      });
      stack.position.set(sx * 0.72, 0.23, 0.06);
    }
    bucket.geometries.push(wheelGeo);

    turretPivot = new THREE.Group();
    turretPivot.position.set(0, 0.17, -0.10);
    hullPivot.add(turretPivot);

    const podTilt = new THREE.Group();
    podTilt.rotation.x = -0.58;
    turretPivot.add(podTilt);

    const podBox = addUnitPart(
      podTilt,
      new RoundedBoxGeometry(0.22, 0.14, 0.24, 2, 0.014),
      armorDark,
      bucket,
      { minAo: 0.82 }
    );
    podBox.position.set(0, 0.06, 0);

    for (const rx of [-0.06, 0, 0.06]) {
      for (const ry of [0.035, 0.095]) {
        const tubeGeo = new THREE.CylinderGeometry(0.020, 0.020, 0.26, 8);
        tubeGeo.rotateX(Math.PI * 0.5);
        addUnitPart(podTilt, tubeGeo, kraftBarrel, bucket, { minAo: 0.86 }).position.set(rx, ry, 0.02);
        const coneGeo = new THREE.ConeGeometry(0.018, 0.04, 8);
        coneGeo.rotateX(Math.PI * 0.5);
        addUnitPart(podTilt, coneGeo, rocketTipMat, bucket, { minAo: 0.9 }).position.set(rx, ry, 0.16);
      }
    }
    return { root, hullPivot, turretPivot, contactDecal, animatedParts };
  }

  // GUN 双旋翼卡纸武装直升机（悬空姿态，顶部旋转盘 skipGtao）
  const gunGroup = new THREE.Group();
  gunGroup.position.y = 0.48;
  hullPivot.add(gunGroup);
  animatedParts.push(gunGroup);

  const fuselage = addUnitPart(
    gunGroup,
    new RoundedBoxGeometry(0.16, 0.125, 0.50, 2, 0.03),
    armorLight,
    bucket,
    { minAo: 0.84 }
  );
  const canopyMat = mats.paper(PAPER_PALETTE.trackCharcoal, {
    roughness: 0.96,
    edgeStrength: 0.16,
    motif: 'armor_plate',
    translucency: 0.24
  });
  const wingMat = mats.paper(muteActedHex(ramp[1], acted), {
    ...matOpts,
    translucency: 0.28
  });
  const rotorMat = mats.paper(muteActedHex(PAPER_PALETTE.kraft, acted), {
    roughness: acted ? 0.95 : 0.92,
    edgeStrength: acted ? 0.14 : 0.18,
    motif: 'factory_plate',
    translucency: 0.34
  });
  unitMatJitters.set(wingMat, partToneJitter(kindSeed + 6, 0.03));
  unitMatJitters.set(rotorMat, partToneJitter(kindSeed + 7, 0.025));

  const canopy = addUnitPart(gunGroup, new THREE.BoxGeometry(0.12, 0.08, 0.18), canopyMat, bucket, {
    minAo: 0.9
  });
  canopy.position.set(0, 0.035, 0.14);
  canopy.rotation.x = 0.25;

  // 起落橇支架 + 机鼻瞄准球
  for (const sx of [-0.10, 0.10]) {
    const skid = addUnitPart(gunGroup, new THREE.BoxGeometry(0.018, 0.018, 0.32), kraftBarrel, bucket, {
      minAo: 0.84
    });
    skid.position.set(sx, -0.105, 0.04);
    for (const sz of [-0.06, 0.12]) {
      const strut = addUnitPart(gunGroup, new THREE.BoxGeometry(0.014, 0.05, 0.018), armorDark, bucket, {
        minAo: 0.82
      });
      strut.position.set(sx * 0.85, -0.08, sz);
    }
  }
  const chinPod = addUnitPart(gunGroup, new THREE.CylinderGeometry(0.026, 0.026, 0.032, 8), kraftBarrel, bucket, {
    minAo: 0.9
  });
  chinPod.position.set(0, -0.055, 0.22);

  const wing = addUnitPart(gunGroup, new RoundedBoxGeometry(0.42, 0.028, 0.11, 2, 0.008), wingMat, bucket, {
    minAo: 0.86
  });
  wing.position.set(0, 0.0, 0.02);

  for (const sx of [-0.14, 0.14]) {
    const pod = addUnitPart(gunGroup, new THREE.CylinderGeometry(0.028, 0.028, 0.16, 8), kraftBarrel, bucket, {
      minAo: 0.86
    });
    pod.rotation.x = Math.PI * 0.5;
    pod.position.set(sx, -0.028, 0.04);
  }
  const tailFin = addUnitPart(gunGroup, new THREE.BoxGeometry(0.025, 0.11, 0.09), armorDark, bucket, {
    minAo: 0.85
  });
  tailFin.position.set(0, 0.06, -0.23);

  const hub = addUnitPart(gunGroup, new THREE.CylinderGeometry(0.035, 0.035, 0.05, 8), kraftBarrel, bucket, {
    minAo: 0.9
  });
  hub.position.set(0, 0.08, 0.02);

  const bladeA = addUnitPart(gunGroup, new THREE.BoxGeometry(0.56, 0.01, 0.042), rotorMat, bucket, {
    minAo: 0.92
  });
  bladeA.position.set(0, 0.105, 0.02);
  const bladeB = addUnitPart(gunGroup, new THREE.BoxGeometry(0.042, 0.01, 0.56), rotorMat, bucket, {
    minAo: 0.92
  });
  bladeB.position.set(0, 0.105, 0.02);

  const discGeo = new THREE.CircleGeometry(0.28, 24);
  discGeo.rotateX(-Math.PI * 0.5);
  const discMat = new THREE.MeshBasicMaterial({
    color: PAPER_PALETTE.ivory,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const discMesh = new THREE.Mesh(discGeo, discMat);
  discMesh.position.set(0, 0.104, 0.02);
  discMesh.userData.skipGtao = true;
  gunGroup.add(discMesh);
  bucket.geometries.push(discGeo);
  bucket.materials.push(discMat);

  void fuselage;
  return { root, hullPivot, turretPivot: null, contactDecal, animatedParts };
}

export interface BuiltCardstockBossCar {
  readonly root: THREE.Group;
  readonly bodyPivot: THREE.Group;
  readonly turretPivot: THREE.Group | null;
  readonly contactDecal: THREE.Mesh;
  readonly animatedParts: readonly THREE.Group[];
}

/**
 * 构建 1×2 节“雷鸣号”列车炮车厢（车头 engine / 锅炉 boiler / 主炮塔 turret / 损毁残骸）。
 */
export function buildCardstockBossCarModel(
  partId: BossPartId,
  destroyed: boolean,
  mats: CardstockMaterialLibrary,
  bucket: CardstockDisposableBucket
): BuiltCardstockBossCar {
  if (!destroyed) {
    const heroBoss = sharedHeroModelLibrary.instantiateHeroBossCar(partId, false, mats, bucket);
    if (heroBoss) {
      return heroBoss;
    }
  }
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);
  const animatedParts: THREE.Group[] = [];

  const contactDecal = mats.createContactAoDecal(0.88, 0.42, 0.85, bucket);
  contactDecal.position.set(0, 0.002, 0);
  root.add(contactDecal);

  const chassisMat = mats.paper(PAPER_PALETTE.slateDark, {
    roughness: 0.82,
    edgeStrength: 0.18,
    motif: 'factory_plate'
  });
  const sootBaseMat = mats.paper(PAPER_PALETTE.factions.soot[0], {
    roughness: 0.86,
    edgeStrength: 0.18,
    motif: 'armor_plate'
  });
  const sootMidMat = mats.paper(PAPER_PALETTE.factions.soot[1], {
    roughness: 0.85,
    edgeStrength: 0.18,
    motif: 'armor_plate'
  });
  const crimsonMat = mats.paper(PAPER_PALETTE.factions.crimson[1], {
    roughness: 0.84,
    edgeStrength: 0.20,
    motif: 'armor_plate'
  });
  const roofMat = mats.paper(PAPER_PALETTE.factions.crimson[1], {
    roughness: 0.84,
    edgeStrength: 0.20,
    motif: 'roof_shingles',
    translucency: 0.22
  });
  const brassMat = mats.paper(PAPER_PALETTE.factions.amber[1], {
    roughness: 0.76,
    edgeStrength: 0.20,
    motif: 'factory_plate'
  });
  const kraftMat = mats.paper(PAPER_PALETTE.kraftDeep, {
    roughness: 0.90,
    edgeStrength: 0.18,
    motif: 'factory_plate'
  });
  const wreckMat = mats.paper(PAPER_PALETTE.sootAsh, {
    roughness: 0.94,
    edgeStrength: 0.16,
    motif: 'factory_plate'
  });
  const smokePuffMat = mats.paper(PAPER_PALETTE.sootAsh, {
    roughness: 0.94,
    edgeStrength: 0.14,
    translucency: 0.36
  });
  const scorchMat = mats.paper(PAPER_PALETTE.inkSoft, {
    roughness: 0.92,
    edgeStrength: 0.16,
    motif: 'factory_plate'
  });

  const bossMatJitters = new Map<THREE.Material, number>([
    [chassisMat, partToneJitter(1001, 0.025)],
    [sootBaseMat, partToneJitter(1002, 0.025)],
    [sootMidMat, partToneJitter(1003, 0.025)],
    [crimsonMat, partToneJitter(1004, 0.025)],
    [roofMat, partToneJitter(1005, 0.025)],
    [brassMat, partToneJitter(1006, 0.02)],
    [kraftMat, partToneJitter(1007, 0.025)],
    [wreckMat, partToneJitter(1008, 0.025)],
    [smokePuffMat, partToneJitter(1009, 0.025)]
  ]);
  const addBossPart = <T extends THREE.BufferGeometry>(
    parent: THREE.Object3D,
    geo: T,
    mat: THREE.Material,
    partBucket: CardstockDisposableBucket,
    opts?: { readonly minAo?: number; readonly cast?: boolean; readonly receive?: boolean }
  ): THREE.Mesh =>
    addPart(parent, geo, mat, partBucket, {
      ...opts,
      toneJitter: bossMatJitters.get(mat)
    });

  const finalizeBoss = (turretPivot: THREE.Group | null): BuiltCardstockBossCar => {
    mergeStaticMeshesInGroup(
      bodyPivot,
      bucket,
      new Set<THREE.Object3D>([
        contactDecal,
        ...(turretPivot ? [turretPivot] : []),
        ...animatedParts
      ])
    );
    if (turretPivot !== null) {
      mergeStaticMeshesInGroup(turretPivot, bucket, new Set<THREE.Object3D>(animatedParts));
    }
    return { root, bodyPivot, turretPivot, contactDecal, animatedParts };
  };

  // 共享双轴铁道底盘 + 4 对车轮
  const chassis = addBossPart(bodyPivot, new THREE.BoxGeometry(1.78, 0.09, 0.54), chassisMat, bucket, {
    minAo: 0.82
  });
  chassis.position.set(0, 0.095, 0);

  for (const wx of [-0.66, -0.26, 0.26, 0.66]) {
    for (const wz of [-0.21, 0.21]) {
      const wheel = addBossPart(bodyPivot, new THREE.CylinderGeometry(0.068, 0.068, 0.045, 12), scorchMat, bucket, {
        minAo: 0.84
      });
      wheel.rotation.x = Math.PI * 0.5;
      wheel.position.set(wx, 0.068, wz);
    }
  }

  for (const bx of [-0.92, 0.92]) {
    const bumper = addBossPart(bodyPivot, new THREE.BoxGeometry(0.08, 0.07, 0.36), scorchMat, bucket, {
      minAo: 0.84
    });
    bumper.position.set(bx, 0.095, 0);
  }

  if (destroyed) {
    const hullWreck = addBossPart(bodyPivot, new THREE.BoxGeometry(1.48, 0.20, 0.46), wreckMat, bucket, {
      minAo: 0.84
    });
    hullWreck.position.set(0, 0.22, 0);
    hullWreck.rotation.set(0.04, 0.02, -0.05);

    const scorchPlate = addBossPart(bodyPivot, new THREE.BoxGeometry(0.82, 0.14, 0.34), scorchMat, bucket, {
      minAo: 0.85
    });
    scorchPlate.position.set(-0.18, 0.29, 0.02);
    scorchPlate.rotation.z = 0.09;

    const bentBeam = addBossPart(bodyPivot, new THREE.CylinderGeometry(0.04, 0.05, 0.48, 8), chassisMat, bucket, {
      minAo: 0.86
    });
    bentBeam.position.set(0.28, 0.34, -0.04);
    bentBeam.rotation.set(0.22, 0, -0.65);

    return finalizeBoss(null);
  }

  if (partId === 'engine') {
    const body = addBossPart(bodyPivot, new THREE.BoxGeometry(1.36, 0.32, 0.50), sootBaseMat, bucket, {
      minAo: 0.84
    });
    body.position.set(0.10, 0.29, 0);

    const roof = addBossPart(bodyPivot, new THREE.BoxGeometry(0.76, 0.14, 0.52), roofMat, bucket, {
      minAo: 0.88
    });
    roof.position.set(0.40, 0.50, 0);

    // 西向楔形破障排障铲
    const prow = addBossPart(bodyPivot, new THREE.ConeGeometry(0.26, 0.42, 4), crimsonMat, bucket, {
      minAo: 0.84
    });
    prow.rotation.z = Math.PI * 0.5;
    prow.rotation.x = Math.PI * 0.25;
    prow.position.set(-0.78, 0.19, 0);

    // 黄铜前照灯
    for (const lz of [-0.15, 0.15]) {
      const lamp = addBossPart(bodyPivot, new THREE.CylinderGeometry(0.04, 0.04, 0.06, 8), brassMat, bucket, {
        minAo: 0.90
      });
      lamp.rotation.z = Math.PI * 0.5;
      lamp.position.set(-0.62, 0.32, lz);
    }

    // 排气管烟囱 + 蒸汽扑动画组
    const stack = addBossPart(bodyPivot, new THREE.CylinderGeometry(0.09, 0.065, 0.28, 10), scorchMat, bucket, {
      minAo: 0.85
    });
    stack.position.set(-0.34, 0.54, 0);

    for (const pIdx of [0, 1]) {
      const puffGroup = new THREE.Group();
      puffGroup.userData.bossAnimKind = 'smoke_puff';
      puffGroup.userData.skipGtao = true;
      puffGroup.userData.phase = pIdx * 0.5;
      puffGroup.position.set(-0.34, 0.78 + pIdx * 0.12, 0);
      addBossPart(
        puffGroup,
        new THREE.DodecahedronGeometry(0.076 - pIdx * 0.014, 0),
        smokePuffMat,
        bucket,
        { minAo: 0.90, cast: false, receive: false }
      );
      bodyPivot.add(puffGroup);
      animatedParts.push(puffGroup);
    }

    return finalizeBoss(null);
  }

  if (partId === 'boiler') {
    const tankDrum = addBossPart(bodyPivot, new THREE.CylinderGeometry(0.23, 0.23, 1.44, 14), sootMidMat, bucket, {
      minAo: 0.84
    });
    tankDrum.rotation.z = Math.PI * 0.5;
    tankDrum.position.set(0, 0.31, 0);

    for (const bx of [-0.46, 0, 0.46]) {
      const band = addBossPart(bodyPivot, new THREE.CylinderGeometry(0.245, 0.245, 0.06, 14), brassMat, bucket, {
        minAo: 0.88
      });
      band.rotation.z = Math.PI * 0.5;
      band.position.set(bx, 0.31, 0);
    }

    const ammoRack = addBossPart(bodyPivot, new THREE.BoxGeometry(0.54, 0.14, 0.46), kraftMat, bucket, {
      minAo: 0.88
    });
    ammoRack.position.set(0.22, 0.20, 0);

    const valveGroup = new THREE.Group();
    valveGroup.userData.bossAnimKind = 'valve_pulse';
    valveGroup.position.set(-0.24, 0.54, 0);
    addBossPart(valveGroup, new THREE.CylinderGeometry(0.065, 0.08, 0.11, 10), crimsonMat, bucket, {
      minAo: 0.90
    });
    bodyPivot.add(valveGroup);
    animatedParts.push(valveGroup);

    return finalizeBoss(null);
  }

  // 'turret': 列车巨炮主炮塔（带独立 turretPivot 供瞄准旋转与后坐）
  const deck = addBossPart(bodyPivot, new THREE.BoxGeometry(1.58, 0.14, 0.52), sootBaseMat, bucket, {
    minAo: 0.84
  });
  deck.position.set(0, 0.21, 0);

  const barbette = addBossPart(bodyPivot, new THREE.CylinderGeometry(0.32, 0.35, 0.12, 8), kraftMat, bucket, {
    minAo: 0.86
  });
  barbette.position.set(0, 0.32, 0);

  const turretPivot = new THREE.Group();
  turretPivot.position.set(0, 0.42, 0);
  bodyPivot.add(turretPivot);

  const turretBody = addBossPart(turretPivot, new THREE.BoxGeometry(0.56, 0.22, 0.62), sootMidMat, bucket, {
    minAo: 0.86
  });
  turretBody.position.set(0, 0.08, 0);

  const armorCheek = addBossPart(turretPivot, new THREE.BoxGeometry(0.60, 0.14, 0.36), crimsonMat, bucket, {
    minAo: 0.88
  });
  armorCheek.position.set(0, 0.16, -0.06);

  // 巨型列车主炮管（沿局部 +Z 朝向，配合 Math.atan2(dx, dz)）
  const mantlet = addBossPart(turretPivot, new THREE.BoxGeometry(0.24, 0.14, 0.18), brassMat, bucket, {
    minAo: 0.88
  });
  mantlet.position.set(0, 0.12, 0.34);

  const barrel = addBossPart(turretPivot, new THREE.CylinderGeometry(0.068, 0.082, 0.92, 12), chassisMat, bucket, {
    minAo: 0.86
  });
  barrel.rotation.x = Math.PI * 0.5;
  barrel.rotation.x -= 0.16;
  barrel.position.set(0, 0.21, 0.72);

  const muzzleBrake = addBossPart(turretPivot, new THREE.CylinderGeometry(0.095, 0.095, 0.14, 10), crimsonMat, bucket, {
    minAo: 0.88
  });
  muzzleBrake.rotation.x = Math.PI * 0.5 - 0.16;
  muzzleBrake.position.set(0, 0.285, 1.15);

  return finalizeBoss(turretPivot);
}

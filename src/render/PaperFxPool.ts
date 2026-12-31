import * as THREE from 'three';
import type { Coord, FactionId, UnitTypeId, WeatherType } from '../core/types';
import { HEX_SLAB_HEIGHT, getBoardWorldBounds, hexToWorld, sampleMildBookArchY } from './hexGeometry';
import { PAPER_PALETTE } from './palette';
import {
  createPaperAirburstMaterial,
  createPaperBeamMaterial,
  createPaperPowerPillarMaterial,
  createPaperShockwaveMaterial
} from './PaperVfxShaders';

export type WeaponFxProfile =
  | 'mg_burst'
  | 'heavy_cannon'
  | 'artillery_arc'
  | 'rocket_salvo'
  | 'air_dive'
  | 'hover_skirmish'
  | 'boss_cannon';

/**
 * 将兵种与弹药状态映射到 3D 差异化武器演出家族（纯函数）。
 */
export function resolveWeaponFxProfile(
  unitType: UnitTypeId | null | undefined,
  ammoBefore: number | null | undefined = null,
  isIndirect = false
): WeaponFxProfile {
  if (!unitType) {
    return isIndirect ? 'artillery_arc' : 'boss_cannon';
  }
  if (unitType === 'KAT') {
    return 'rocket_salvo';
  }
  if (unitType === 'HOW') {
    return 'artillery_arc';
  }
  if (unitType === 'GUN') {
    return 'air_dive';
  }
  if (unitType === 'HOV') {
    return 'hover_skirmish';
  }
  if (
    unitType === 'INF' ||
    unitType === 'SCT' ||
    unitType === 'FLK' ||
    (ammoBefore !== null && ammoBefore !== undefined && ammoBefore <= 0)
  ) {
    return 'mg_burst';
  }
  if (isIndirect) {
    return 'artillery_arc';
  }
  return 'heavy_cannon';
}

interface PuffParticle {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshBasicMaterial;
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  delay: number;
  age: number;
  readonly life: number;
  readonly baseScale?: number;
  readonly growScale?: number;
  readonly maxOpacity?: number;
}

interface ConfettiShard {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshBasicMaterial;
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  readonly spinX: number;
  readonly spinY: number;
  readonly spinZ: number;
  delay: number;
  age: number;
  readonly life: number;
}

interface TracerBeam {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshBasicMaterial;
  readonly startX: number;
  readonly startY: number;
  readonly startZ: number;
  readonly endX: number;
  readonly endY: number;
  readonly endZ: number;
  readonly arcHeight: number;
  readonly widthScale: number;
  readonly lengthScale: number;
  delay: number;
  age: number;
  readonly life: number;
}

interface ImpactRing {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshBasicMaterial;
  readonly startScale: number;
  readonly maxScale: number;
  readonly peakOpacity: number;
  delay: number;
  age: number;
  readonly life: number;
}

interface ImpactBurst {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshBasicMaterial;
  readonly peakScale: number;
  delay: number;
  age: number;
  readonly life: number;
}

interface AimGuideItem {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshBasicMaterial;
  readonly peakOpacity: number;
  delay: number;
  age: number;
  readonly life: number;
}

interface ScorchDecalItem {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshBasicMaterial;
  readonly peakOpacity: number;
  delay: number;
  age: number;
  readonly life: number;
}

interface ShaderFxItem {
  readonly kind: 'shockwave' | 'airburst' | 'beam' | 'power_pillar';
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  readonly startScale: number;
  readonly endScale: number;
  readonly peakOpacity: number;
  readonly startX?: number;
  readonly startY?: number;
  readonly startZ?: number;
  readonly endX?: number;
  readonly endY?: number;
  readonly endZ?: number;
  readonly widthScale?: number;
  readonly lengthScale?: number;
  readonly spinY?: number;
  delay: number;
  age: number;
  readonly life: number;
}

export const MOVE_HOP_STEP_SEC = 0.1;
export const MOVE_ARRIVAL_SETTLE_SEC = 0.16;

export function computeMoveHopDurationSec(pathLength: number): number {
  return pathLength >= 2 ? (pathLength - 1) * MOVE_HOP_STEP_SEC : 0;
}

export function computeAttackStartDelaySec(pathLength: number): number {
  return pathLength >= 2 ? computeMoveHopDurationSec(pathLength) + MOVE_ARRIVAL_SETTLE_SEC : 0;
}

export interface MoveHopState {
  readonly path: readonly Coord[];
  elapsed: number;
  readonly stepDuration: number;
}

export interface AttackImpactOptions {
  readonly defenderUnitId?: string | null;
  readonly targetSurfaceY?: number;
  readonly damage?: number;
  readonly delaySec?: number;
  readonly impactDelayOffsetSec?: number;
  /** 武器家族差异化演出；缺省时保持经典精简 13-mesh 默认演出 */
  readonly weaponProfile?: WeaponFxProfile;
  /** 开火前的瞄准线/落地预警持续秒数（俯冲入场阶段展示） */
  readonly aimLeadSec?: number;
}

function defaultHexSurfaceY(wx: number, cols: number, rows: number): number {
  const spreadHalfW = getBoardWorldBounds(cols, rows).width * 0.5 + 0.48;
  return sampleMildBookArchY(wx, spreadHalfW) + HEX_SLAB_HEIGHT + 0.018;
}

/**
 * 3D 纸物理演出效果池（不触碰核心状态）：
 * - 单位沿六角格路径逐格跳步迈进弧线与接触影微缩
 * - 开火后坐力 + 分层奶油卡纸炮口烟团 + 弹道曳光 + 命中星芒与冲击波纹 + 受击顿挫震颤
 * - 命中溅射火星与击毁散落飞舞的彩色卡纸三角/碎纸片
 */
export class PaperFxPool {
  public readonly group = new THREE.Group();
  private readonly puffs: PuffParticle[] = [];
  private readonly confetti: ConfettiShard[] = [];
  private readonly tracers: TracerBeam[] = [];
  private readonly rings: ImpactRing[] = [];
  private readonly bursts: ImpactBurst[] = [];
  private readonly aimGuides: AimGuideItem[] = [];
  private readonly scorchDecals: ScorchDecalItem[] = [];
  private readonly shaderFx: ShaderFxItem[] = [];
  private readonly hops = new Map<string, MoveHopState>();
  private readonly recoils = new Map<
    string,
    {
      elapsed: number;
      delay: number;
      dirX: number;
      dirZ: number;
      strength: number;
      duration: number;
      pitchKick: number;
      airDive: boolean;
    }
  >();
  private readonly hitJolts = new Map<
    string,
    { elapsed: number; delay: number; dirX: number; dirZ: number; strength: number; rapid: boolean }
  >();

  private readonly puffGeo = new THREE.CircleGeometry(0.18, 12);
  private readonly shardGeo = new THREE.PlaneGeometry(0.14, 0.10);
  private readonly tracerGeo = new THREE.PlaneGeometry(0.085, 0.58);
  private readonly ringGeo = new THREE.RingGeometry(0.18, 0.32, 20);
  private readonly burstGeo = new THREE.CircleGeometry(0.28, 4);
  private readonly aimLineGeo = new THREE.PlaneGeometry(0.06, 1.0);
  private readonly scorchGeo = new THREE.CircleGeometry(0.42, 8);
  private readonly rainGeo = new THREE.PlaneGeometry(0.032, 0.42);
  private readonly fleckGeo = new THREE.CircleGeometry(0.075, 6);
  private readonly shockwavePlaneGeo = new THREE.PlaneGeometry(1.0, 1.0);
  private readonly airburstSphereGeo = new THREE.IcosahedronGeometry(0.32, 2);
  private readonly powerPillarGeo = new THREE.CylinderGeometry(0.52, 0.76, 2.9, 24, 1, true);
  private fxSeedCounter = 0;

  private weatherMesh: THREE.InstancedMesh | null = null;
  private weatherMat: THREE.MeshBasicMaterial | null = null;
  private weatherKind: WeatherType = 'clear';
  private weatherTime = 0;
  private readonly weatherObj = new THREE.Object3D();
  private sunMotesMesh: THREE.InstancedMesh | null = null;
  private sunMotesMat: THREE.MeshBasicMaterial | null = null;
  private sunMotesEnabled = false;
  private sunMotesSpanX = 12;
  private sunMotesSpanZ = 9;
  private sunMotesTime = 0;

  public triggerMoveHop(
    unitId: string,
    path: readonly Coord[],
    stepDuration = MOVE_HOP_STEP_SEC
  ): void {
    if (path.length < 2) {
      return;
    }
    this.hops.set(unitId, {
      path,
      elapsed: 0,
      stepDuration: Math.max(0.035, stepDuration)
    });
  }

  public sampleUnitTransform(
    unitId: string,
    cols: number,
    rows: number
  ): {
    hasHop: boolean;
    hopYaw: number | null;
    x: number;
    yLift: number;
    z: number;
    shadowScale: number;
    recoilX: number;
    recoilZ: number;
    hitTiltX: number;
    hitTiltZ: number;
    hitFlashAlpha: number;
  } | null {
    const hop = this.hops.get(unitId);
    let x = 0;
    let yLift = 0;
    let z = 0;
    let shadowScale = 1;
    let hasHop = false;
    let hopYaw: number | null = null;

    if (hop && hop.path.length >= 2) {
      const maxSteps = hop.path.length - 1;
      const totalPos = hop.elapsed / hop.stepDuration;
      if (totalPos < maxSteps) {
        hasHop = true;
        const idx = Math.min(maxSteps - 1, Math.floor(totalPos));
        const localT = totalPos - idx;
        const a = hop.path[idx]!;
        const b = hop.path[idx + 1]!;
        const aw = hexToWorld(a.x, a.y, cols, rows);
        const bw = hexToWorld(b.x, b.y, cols, rows);
        const sdx = bw.wx - aw.wx;
        const sdz = bw.wz - aw.wz;
        if (Math.hypot(sdx, sdz) > 1e-4) {
          hopYaw = Math.atan2(sdx, sdz);
        }
        x = aw.wx + (bw.wx - aw.wx) * localT;
        z = aw.wz + (bw.wz - aw.wz) * localT;
        const arc = Math.sin(localT * Math.PI);
        yLift = arc * 0.22;
        shadowScale = 1.0 - arc * 0.28;
      } else {
        this.hops.delete(unitId);
      }
    }

    const recoil = this.recoils.get(unitId);
    let recoilX = 0;
    let recoilZ = 0;
    let hitTiltX = 0;
    let hitTiltZ = 0;
    if (recoil) {
      if (recoil.elapsed >= recoil.delay) {
        const t = (recoil.elapsed - recoil.delay) / recoil.duration;
        if (t < 1) {
          if (recoil.airDive) {
            // 空中单位俯冲掠袭前冲 -> 压低机身 -> 拉升回位
            const lunge = Math.sin(t * Math.PI);
            recoilX = recoil.dirX * lunge * 0.34;
            recoilZ = recoil.dirZ * lunge * 0.34;
            yLift += -Math.sin(t * Math.PI) * 0.14 + Math.sin(t * Math.PI * 2) * 0.04;
            const divePitch = Math.sin(t * Math.PI) * (1 - t * 0.45) * 0.28;
            hitTiltX += recoil.dirZ * divePitch;
            hitTiltZ += -recoil.dirX * divePitch;
          } else {
            const kick = Math.sin(t * Math.PI) * (1 - t) * 0.16 * recoil.strength;
            recoilX = -recoil.dirX * kick;
            recoilZ = -recoil.dirZ * kick;
            if (recoil.pitchKick > 0) {
              const lift = Math.sin(t * Math.PI) * (1 - t) * recoil.pitchKick;
              yLift += lift * 0.14;
              hitTiltX += -recoil.dirZ * lift * 0.65;
              hitTiltZ += recoil.dirX * lift * 0.65;
            }
          }
        } else {
          this.recoils.delete(unitId);
        }
      }
    }

    const jolt = this.hitJolts.get(unitId);
    let hitFlashAlpha = 0;
    if (jolt && jolt.elapsed >= jolt.delay) {
      const dur = jolt.rapid ? 0.28 : 0.24;
      const t = (jolt.elapsed - jolt.delay) / dur;
      if (t < 1) {
        const freq = jolt.rapid ? 4.5 : 2.5;
        const knock = Math.sin(t * Math.PI) * (1 - t) * 0.22 * jolt.strength;
        recoilX += jolt.dirX * knock;
        recoilZ += jolt.dirZ * knock;
        yLift += Math.sin(t * Math.PI) * 0.075 * jolt.strength;
        const wobble = Math.sin(t * Math.PI * freq) * (1 - t) * 0.24 * jolt.strength;
        hitTiltX += jolt.dirZ * wobble;
        hitTiltZ += -jolt.dirX * wobble;
        // 受击瞬间暖白纸面闪光（前 0.11s 快速闪烁消退）
        if (t < 0.45) {
          hitFlashAlpha = Math.sin((t / 0.45) * Math.PI);
        }
      } else {
        this.hitJolts.delete(unitId);
      }
    }

    if (
      !hasHop &&
      recoilX === 0 &&
      recoilZ === 0 &&
      hitTiltX === 0 &&
      hitTiltZ === 0 &&
      hitFlashAlpha === 0
    ) {
      return null;
    }
    return {
      hasHop,
      hopYaw,
      x,
      yLift,
      z,
      shadowScale,
      recoilX,
      recoilZ,
      hitTiltX,
      hitTiltZ,
      hitFlashAlpha
    };
  }

  public triggerAttack(
    unitId: string | null,
    attackerCoord: Coord,
    targetCoord: Coord,
    cols: number,
    rows: number,
    attackerSurfaceY?: number,
    impactOptions?: AttackImpactOptions
  ): void {
    const atkW = hexToWorld(attackerCoord.x, attackerCoord.y, cols, rows);
    const tgtW = hexToWorld(targetCoord.x, targetCoord.y, cols, rows);
    const dx = tgtW.wx - atkW.wx;
    const dz = tgtW.wz - atkW.wz;
    const len = Math.max(0.001, Math.hypot(dx, dz));
    const nx = dx / len;
    const nz = dz / len;
    const delaySec = Math.max(0, impactOptions?.delaySec ?? 0);
    const damage = Math.max(0, impactOptions?.damage ?? 35);
    const profile = impactOptions?.weaponProfile;

    if (unitId) {
      const isHeavyRecoil = profile === 'heavy_cannon' || profile === 'boss_cannon' || profile === 'artillery_arc';
      this.recoils.set(unitId, {
        elapsed: 0,
        delay: delaySec,
        dirX: nx,
        dirZ: nz,
        strength: isHeavyRecoil ? 1.45 : profile === 'mg_burst' ? 0.68 : 1.0,
        duration: profile === 'air_dive' ? 0.34 : isHeavyRecoil ? 0.24 : 0.18,
        pitchKick: profile === 'heavy_cannon' || profile === 'boss_cannon' ? 0.34 : profile === 'artillery_arc' ? 0.42 : 0,
        airDive: profile === 'air_dive'
      });
    }

    const baseY = attackerSurfaceY ?? defaultHexSurfaceY(atkW.wx, cols, rows);
    const targetY = impactOptions?.targetSurfaceY ?? defaultHexSurfaceY(tgtW.wx, cols, rows);
    const impactOffset = Math.max(0.075, impactOptions?.impactDelayOffsetSec ?? 0.075);
    const impactDelay = delaySec + impactOffset;
    const strength = Math.max(0.65, Math.min(1.45, damage / 45));

    // 当显式指定 weaponProfile 时启用全套兵种差异化 3D 武器演出
    if (profile) {
      this.spawnProfiledAttackFx(
        profile,
        atkW.wx,
        baseY,
        atkW.wz,
        tgtW.wx,
        targetY,
        tgtW.wz,
        dx,
        dz,
        nx,
        nz,
        len,
        delaySec,
        impactOffset,
        impactDelay,
        damage,
        strength,
        impactOptions?.aimLeadSec ?? 0
      );
      if (impactOptions?.defenderUnitId) {
        this.hitJolts.set(impactOptions.defenderUnitId, {
          elapsed: 0,
          delay: impactDelay,
          dirX: nx,
          dirZ: nz,
          strength: profile === 'heavy_cannon' || profile === 'artillery_arc' || profile === 'boss_cannon' ? strength * 1.18 : strength,
          rapid: profile === 'mg_burst' || profile === 'rocket_salvo'
        });
      }
      return;
    }

    const wx = atkW.wx + nx * 0.34;
    const wz = atkW.wz + nz * 0.34;

    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? PAPER_PALETTE.ivory : PAPER_PALETTE.cream,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(this.puffGeo, mat);
      mesh.position.set(wx + nx * (i * 0.08), baseY + 0.28 + i * 0.06, wz + nz * (i * 0.08));
      mesh.rotation.x = -0.35;
      mesh.visible = delaySec <= 0;
      mesh.renderOrder = 900;
      mesh.userData.skipGtao = true;
      this.group.add(mesh);
      this.puffs.push({
        mesh,
        material: mat,
        vx: nx * (0.45 + i * 0.25),
        vy: 0.42 + i * 0.16,
        vz: nz * (0.45 + i * 0.22),
        delay: delaySec,
        age: 0,
        life: 0.36 + i * 0.07
      });
    }

    // 弹道曳光条纹
    if (Math.hypot(dx, dz) > 0.1) {
      const tracerMat = new THREE.MeshBasicMaterial({
        color: PAPER_PALETTE.stickyYellow,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const tracerMesh = new THREE.Mesh(this.tracerGeo, tracerMat);
      const startX = atkW.wx + nx * 0.28;
      const startY = baseY + 0.34;
      const startZ = atkW.wz + nz * 0.28;
      const endX = tgtW.wx - nx * 0.12;
      const endY = targetY + 0.30;
      const endZ = tgtW.wz - nz * 0.12;
      tracerMesh.position.set(startX, startY, startZ);
      tracerMesh.rotation.order = 'YXZ';
      tracerMesh.rotation.y = Math.atan2(dx, dz);
      tracerMesh.rotation.x = -Math.PI * 0.5;
      tracerMesh.visible = delaySec <= 0;
      tracerMesh.renderOrder = 915;
      tracerMesh.userData.skipGtao = true;
      this.group.add(tracerMesh);
      this.tracers.push({
        mesh: tracerMesh,
        material: tracerMat,
        startX,
        startY,
        startZ,
        endX,
        endY,
        endZ,
        arcHeight: 0,
        widthScale: 1,
        lengthScale: 1,
        delay: delaySec,
        age: 0,
        life: Math.max(0.085, impactOffset * 0.92)
      });
    }

    // 朱红印章冲击波纹圈
    const ringMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.stampRed,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const ringMesh = new THREE.Mesh(this.ringGeo, ringMat);
    ringMesh.position.set(tgtW.wx, targetY + 0.06, tgtW.wz);
    ringMesh.rotation.x = -Math.PI * 0.5;
    ringMesh.scale.set(0.38, 0.38, 1);
    ringMesh.visible = false;
    ringMesh.renderOrder = 905;
    ringMesh.userData.skipGtao = true;
    this.group.add(ringMesh);
    this.rings.push({
      mesh: ringMesh,
      material: ringMat,
      startScale: 0.38,
      maxScale: 1.55 + Math.min(0.7, damage / 100),
      peakOpacity: 0.94,
      delay: impactDelay,
      age: 0,
      life: 0.26
    });

    // 命中爆闪星芒（双层交叉菱形卡纸片）
    const burstDelay = Math.max(delaySec, impactDelay - 0.01);
    for (let bIdx = 0; bIdx < 2; bIdx++) {
      const burstMat = new THREE.MeshBasicMaterial({
        color: bIdx === 0 ? PAPER_PALETTE.stampRed : PAPER_PALETTE.stickyYellow,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const burstMesh = new THREE.Mesh(this.burstGeo, burstMat);
      burstMesh.position.set(tgtW.wx, targetY + 0.3 + bIdx * 0.03, tgtW.wz);
      burstMesh.rotation.x = -0.35;
      burstMesh.rotation.z = bIdx * (Math.PI * 0.25);
      burstMesh.scale.set(0.2, 0.2, 1);
      burstMesh.visible = false;
      burstMesh.renderOrder = 920 + bIdx;
      burstMesh.userData.skipGtao = true;
      this.group.add(burstMesh);
      this.bursts.push({
        mesh: burstMesh,
        material: burstMat,
        peakScale: (bIdx === 0 ? 1.35 : 0.92) * (0.88 + strength * 0.2),
        delay: burstDelay,
        age: 0,
        life: 0.19
      });
    }

    // 每次命中触发 6 片纸火星飞溅
    const sparkPalette = [
      PAPER_PALETTE.stampRed,
      PAPER_PALETTE.washiPath,
      PAPER_PALETTE.stickyYellow,
      PAPER_PALETTE.ink
    ];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.32;
      const spd = 0.72 + (i % 3) * 0.28;
      const sparkMat = new THREE.MeshBasicMaterial({
        color: sparkPalette[i % sparkPalette.length]!,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const sparkMesh = new THREE.Mesh(this.shardGeo, sparkMat);
      sparkMesh.position.set(tgtW.wx, targetY + 0.24, tgtW.wz);
      sparkMesh.rotation.set(i * 0.5, i * 0.8, i * 0.35);
      sparkMesh.scale.set(0.7, 0.7, 1);
      sparkMesh.visible = false;
      sparkMesh.renderOrder = 912;
      sparkMesh.userData.skipGtao = true;
      this.group.add(sparkMesh);
      this.confetti.push({
        mesh: sparkMesh,
        material: sparkMat,
        vx: Math.cos(ang) * spd,
        vy: 1.05 + (i % 3) * 0.25,
        vz: Math.sin(ang) * spd,
        spinX: 5.0 + (i % 2) * 2.4,
        spinY: 4.6 + (i % 3) * 1.8,
        spinZ: 4.2 + (i % 2) * 2.0,
        delay: impactDelay,
        age: 0,
        life: 0.34
      });
    }

    // 受击单位顿挫震颤（微后退 + 纸片摇摆倾角）
    if (impactOptions?.defenderUnitId) {
      this.hitJolts.set(impactOptions.defenderUnitId, {
        elapsed: 0,
        delay: impactDelay,
        dirX: nx,
        dirZ: nz,
        strength,
        rapid: false
      });
    }
  }

  private spawnProfiledAttackFx(
    profile: WeaponFxProfile,
    atkX: number,
    baseY: number,
    atkZ: number,
    tgtX: number,
    targetY: number,
    tgtZ: number,
    dx: number,
    dz: number,
    nx: number,
    nz: number,
    len: number,
    delaySec: number,
    impactOffset: number,
    impactDelay: number,
    damage: number,
    strength: number,
    aimLeadSec: number
  ): void {
    const sideX = -nz;
    const sideZ = nx;

    // 1) 开火前地面瞄准折纸引导线 + 目标红环预警
    if (aimLeadSec > 0.04 && len > 0.15) {
      const aimStart = Math.max(0, delaySec - aimLeadSec);
      const aimDur = Math.max(0.08, delaySec - aimStart + 0.04);
      const guideMat = new THREE.MeshBasicMaterial({
        color: profile === 'artillery_arc' || profile === 'rocket_salvo' ? PAPER_PALETTE.stampRed : PAPER_PALETTE.washiPath,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const guideMesh = new THREE.Mesh(this.aimLineGeo, guideMat);
      guideMesh.position.set((atkX + tgtX) * 0.5, Math.max(baseY, targetY) + 0.055, (atkZ + tgtZ) * 0.5);
      guideMesh.rotation.order = 'YXZ';
      guideMesh.rotation.y = Math.atan2(dx, dz);
      guideMesh.rotation.x = -Math.PI * 0.5;
      guideMesh.scale.set(1, Math.max(0.3, len - 0.35), 1);
      guideMesh.visible = aimStart <= 0;
      guideMesh.renderOrder = 892;
      guideMesh.userData.skipGtao = true;
      this.group.add(guideMesh);
      this.aimGuides.push({
        mesh: guideMesh,
        material: guideMat,
        peakOpacity: 0.52,
        delay: aimStart,
        age: 0,
        life: aimDur
      });

      const warnMat = new THREE.MeshBasicMaterial({
        color: PAPER_PALETTE.stampRed,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const warnMesh = new THREE.Mesh(this.ringGeo, warnMat);
      warnMesh.position.set(tgtX, targetY + 0.055, tgtZ);
      warnMesh.rotation.x = -Math.PI * 0.5;
      warnMesh.scale.set(1.15, 1.15, 1);
      warnMesh.visible = aimStart <= 0;
      warnMesh.renderOrder = 894;
      warnMesh.userData.skipGtao = true;
      this.group.add(warnMesh);
      this.rings.push({
        mesh: warnMesh,
        material: warnMat,
        startScale: 1.28,
        maxScale: 0.72,
        peakOpacity: 0.72,
        delay: aimStart,
        age: 0,
        life: aimDur + (profile === 'artillery_arc' || profile === 'rocket_salvo' ? impactOffset * 0.8 : 0)
      });
    }

    const addPuff = (
      px: number,
      py: number,
      pz: number,
      vx: number,
      vy: number,
      vz: number,
      color: string,
      delay: number,
      life: number,
      baseScale = 0.65,
      growScale = 1.15,
      maxOpacity = 0.92
    ): void => {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: maxOpacity,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(this.puffGeo, mat);
      mesh.position.set(px, py, pz);
      mesh.rotation.x = -0.35;
      mesh.visible = delay <= 0;
      mesh.renderOrder = 900;
      mesh.userData.skipGtao = true;
      this.group.add(mesh);
      this.puffs.push({ mesh, material: mat, vx, vy, vz, delay, age: 0, life, baseScale, growScale, maxOpacity });
    };

    const addTracer = (
      sx: number,
      sy: number,
      sz: number,
      ex: number,
      ey: number,
      ez: number,
      color: string,
      delay: number,
      life: number,
      arcHeight: number,
      widthScale: number,
      lengthScale: number
    ): void => {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(this.tracerGeo, mat);
      mesh.position.set(sx, sy, sz);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.y = Math.atan2(ex - sx, ez - sz);
      mesh.rotation.x = -Math.PI * 0.5;
      mesh.scale.set(widthScale, lengthScale, 1);
      mesh.visible = delay <= 0;
      mesh.renderOrder = 915;
      mesh.userData.skipGtao = true;
      this.group.add(mesh);
      this.tracers.push({
        mesh,
        material: mat,
        startX: sx,
        startY: sy,
        startZ: sz,
        endX: ex,
        endY: ey,
        endZ: ez,
        arcHeight,
        widthScale,
        lengthScale,
        delay,
        age: 0,
        life: Math.max(0.06, life)
      });
    };

    const addRing = (
      rx: number,
      ry: number,
      rz: number,
      color: string,
      delay: number,
      life: number,
      startScale: number,
      maxScale: number,
      peakOpacity = 0.94
    ): void => {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: peakOpacity,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.position.set(rx, ry, rz);
      mesh.rotation.x = -Math.PI * 0.5;
      mesh.scale.set(startScale, startScale, 1);
      mesh.visible = delay <= 0;
      mesh.renderOrder = 905;
      mesh.userData.skipGtao = true;
      this.group.add(mesh);
      this.rings.push({ mesh, material: mat, startScale, maxScale, peakOpacity, delay, age: 0, life });
    };

    const addBurst = (
      bx: number,
      by: number,
      bz: number,
      color: string,
      delay: number,
      life: number,
      peakScale: number,
      rotZ: number,
      orderOffset = 0
    ): void => {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(this.burstGeo, mat);
      mesh.position.set(bx, by, bz);
      mesh.rotation.x = -0.35;
      mesh.rotation.z = rotZ;
      mesh.scale.set(0.2, 0.2, 1);
      mesh.visible = delay <= 0;
      mesh.renderOrder = 920 + orderOffset;
      mesh.userData.skipGtao = true;
      this.group.add(mesh);
      this.bursts.push({ mesh, material: mat, peakScale, delay, age: 0, life });
    };

    const addSparks = (
      sx: number,
      sy: number,
      sz: number,
      count: number,
      palette: readonly string[],
      delay: number,
      speedScale = 1,
      liftBias = 1.05,
      scale = 0.72
    ): void => {
      for (let i = 0; i < count; i++) {
        const ang = (i / Math.max(1, count)) * Math.PI * 2 + 0.32;
        const spd = (0.72 + (i % 3) * 0.28) * speedScale;
        const sparkMat = new THREE.MeshBasicMaterial({
          color: palette[i % palette.length]!,
          transparent: true,
          opacity: 1,
          depthWrite: false,
          side: THREE.DoubleSide
        });
        const sparkMesh = new THREE.Mesh(this.shardGeo, sparkMat);
        sparkMesh.position.set(sx, sy, sz);
        sparkMesh.rotation.set(i * 0.5, i * 0.8, i * 0.35);
        sparkMesh.scale.set(scale, scale, 1);
        sparkMesh.visible = false;
        sparkMesh.renderOrder = 912;
        sparkMesh.userData.skipGtao = true;
        this.group.add(sparkMesh);
        this.confetti.push({
          mesh: sparkMesh,
          material: sparkMat,
          vx: Math.cos(ang) * spd,
          vy: liftBias + (i % 3) * 0.26,
          vz: Math.sin(ang) * spd,
          spinX: 5.0 + (i % 2) * 2.4,
          spinY: 4.6 + (i % 3) * 1.8,
          spinZ: 4.2 + (i % 2) * 2.0,
          delay,
          age: 0,
          life: 0.34 + (i % 2) * 0.08
        });
      }
    };

    const muzzleX = atkX + nx * 0.36;
    const muzzleZ = atkZ + nz * 0.36;
    const sparkWarm = [PAPER_PALETTE.stampRed, PAPER_PALETTE.washiPath, PAPER_PALETTE.stickyYellow, PAPER_PALETTE.ink];

    if (profile === 'mg_burst') {
      // 轻武器/防空机炮：4 发错峰高速短曳光 + 侧向跳出纸弹壳 + 连点小爆闪
      for (let shot = 0; shot < 4; shot++) {
        const shotDelay = delaySec + shot * 0.036;
        const lat = (shot % 2 === 0 ? 1 : -1) * 0.09;
        addTracer(
          muzzleX + sideX * lat,
          baseY + 0.30,
          muzzleZ + sideZ * lat,
          tgtX + sideX * (lat * 1.2) - nx * 0.10,
          targetY + 0.26 + (shot % 2) * 0.05,
          tgtZ + sideZ * (lat * 1.2) - nz * 0.10,
          shot % 2 === 0 ? PAPER_PALETTE.stickyYellow : PAPER_PALETTE.ivory,
          shotDelay,
          Math.max(0.065, impactOffset * 0.72),
          0,
          0.55,
          0.72
        );
        // 弹壳纸屑向右侧弹出
        const shellMat = new THREE.MeshBasicMaterial({
          color: PAPER_PALETTE.stickyYellow,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
          side: THREE.DoubleSide
        });
        const shellMesh = new THREE.Mesh(this.shardGeo, shellMat);
        shellMesh.position.set(atkX + sideX * 0.12, baseY + 0.28, atkZ + sideZ * 0.12);
        shellMesh.scale.set(0.36, 0.26, 1);
        shellMesh.visible = false;
        shellMesh.renderOrder = 911;
        shellMesh.userData.skipGtao = true;
        this.group.add(shellMesh);
        this.confetti.push({
          mesh: shellMesh,
          material: shellMat,
          vx: sideX * (0.55 + shot * 0.1) - nx * 0.22,
          vy: 0.95 + (shot % 2) * 0.22,
          vz: sideZ * (0.55 + shot * 0.1) - nz * 0.22,
          spinX: 9,
          spinY: 7,
          spinZ: 8,
          delay: shotDelay,
          age: 0,
          life: 0.28
        });
      }
      addPuff(muzzleX, baseY + 0.28, muzzleZ, nx * 0.45, 0.36, nz * 0.45, PAPER_PALETTE.ivory, delaySec, 0.28, 0.45, 0.8);
      addPuff(muzzleX + nx * 0.08, baseY + 0.32, muzzleZ + nz * 0.08, nx * 0.55, 0.44, nz * 0.55, PAPER_PALETTE.cream, delaySec + 0.06, 0.30, 0.48, 0.85);
      addRing(tgtX, targetY + 0.06, tgtZ, PAPER_PALETTE.stampRed, impactDelay, 0.24, 0.34, 1.32);
      for (let b = 0; b < 3; b++) {
        const bx = tgtX + sideX * ((b - 1) * 0.14);
        const bz = tgtZ + sideZ * ((b - 1) * 0.14);
        addBurst(bx, targetY + 0.28 + b * 0.03, bz, b % 2 === 0 ? PAPER_PALETTE.stickyYellow : PAPER_PALETTE.stampRed, impactDelay + b * 0.04, 0.14, 0.88 * strength, b * 0.7, b);
      }
      addSparks(tgtX, targetY + 0.24, tgtZ, 6, sparkWarm, impactDelay, 0.92, 0.98, 0.62);
      return;
    }

    if (profile === 'artillery_arc') {
      // 高抛曲射榴弹炮：高贝塞尔抛物线 + 途经白烟纸卷 + 落地双环重爆
      const arcH = Math.max(1.35, Math.min(2.35, 1.15 + len * 0.36));
      for (let i = 0; i < 4; i++) {
        addPuff(
          muzzleX + nx * (i * 0.09),
          baseY + 0.34 + i * 0.09,
          muzzleZ + nz * (i * 0.09),
          nx * (0.35 + i * 0.2),
          0.62 + i * 0.2,
          nz * (0.35 + i * 0.2),
          i === 0 ? PAPER_PALETTE.stickyYellow : PAPER_PALETTE.ivory,
          delaySec,
          0.44 + i * 0.08,
          0.72,
          1.35
        );
      }
      addBurst(muzzleX, baseY + 0.38, muzzleZ, PAPER_PALETTE.stickyYellow, delaySec, 0.15, 0.95, 0.4, 0);
      addTracer(
        muzzleX,
        baseY + 0.38,
        muzzleZ,
        tgtX,
        targetY + 0.22,
        tgtZ,
        PAPER_PALETTE.stampRed,
        delaySec,
        Math.max(0.16, impactOffset * 0.96),
        arcH,
        1.55,
        1.25
      );
      // 抛物线中段 3 朵高空纸卷烟
      for (let k = 1; k <= 3; k++) {
        const u = k * 0.24;
        const px = muzzleX + (tgtX - muzzleX) * u;
        const pz = muzzleZ + (tgtZ - muzzleZ) * u;
        const py = baseY + (targetY - baseY) * u + 4 * arcH * u * (1 - u) + 0.32;
        addPuff(px, py, pz, 0, 0.24, 0, PAPER_PALETTE.cream, delaySec + impactOffset * u, 0.46, 0.42, 0.95, 0.72);
      }
      addRing(tgtX, targetY + 0.06, tgtZ, PAPER_PALETTE.stampRed, impactDelay, 0.34, 0.36, 2.05 + Math.min(0.6, damage / 110));
      addRing(tgtX, targetY + 0.08, tgtZ, PAPER_PALETTE.stickyYellow, impactDelay + 0.04, 0.28, 0.28, 1.48, 0.86);
      this.spawnShaderShockwave(tgtX, targetY + 0.075, tgtZ, PAPER_PALETTE.stampRed, PAPER_PALETTE.stickyYellow, impactDelay, 0.44, 0.55, 2.45 + Math.min(0.65, damage / 100), 2);
      this.spawnShaderAirburst(tgtX, targetY + 0.32, tgtZ, impactDelay, 0.46, 0.52, (1.42 + strength * 0.28));
      addBurst(tgtX, targetY + 0.34, tgtZ, PAPER_PALETTE.stampRed, impactDelay, 0.24, 1.72 * strength, 0, 0);
      addBurst(tgtX, targetY + 0.38, tgtZ, PAPER_PALETTE.stickyYellow, impactDelay + 0.02, 0.20, 1.24 * strength, Math.PI * 0.25, 1);
      addSparks(tgtX, targetY + 0.28, tgtZ, 10, sparkWarm, impactDelay, 1.22, 1.38, 0.82);
      return;
    }

    if (profile === 'rocket_salvo') {
      // 喀秋莎多联装火箭：4 发错峰高弧线齐射 + 连环轰炸
      const arcH = Math.max(1.05, Math.min(1.95, 0.92 + len * 0.28));
      for (let r = 0; r < 4; r++) {
        const rDelay = delaySec + r * 0.045;
        const rHit = impactDelay + r * 0.045;
        const lat = (r - 1.5) * 0.12;
        const spreadX = sideX * lat * 1.4 + nx * ((r % 2 === 0 ? -1 : 1) * 0.08);
        const spreadZ = sideZ * lat * 1.4 + nz * ((r % 2 === 0 ? -1 : 1) * 0.08);
        addPuff(
          atkX - nx * 0.18 + sideX * lat,
          baseY + 0.32,
          atkZ - nz * 0.18 + sideZ * lat,
          -nx * 0.55,
          0.48,
          -nz * 0.55,
          PAPER_PALETTE.cream,
          rDelay,
          0.38,
          0.55,
          1.1
        );
        addTracer(
          muzzleX + sideX * lat,
          baseY + 0.36,
          muzzleZ + sideZ * lat,
          tgtX + spreadX,
          targetY + 0.22,
          tgtZ + spreadZ,
          r % 2 === 0 ? PAPER_PALETTE.stickyYellow : PAPER_PALETTE.stampRed,
          rDelay,
          Math.max(0.14, impactOffset * 0.94),
          arcH + (r % 2) * 0.22,
          1.15,
          1.18
        );
        addBurst(
          tgtX + spreadX,
          targetY + 0.30,
          tgtZ + spreadZ,
          r % 2 === 0 ? PAPER_PALETTE.stampRed : PAPER_PALETTE.stickyYellow,
          rHit,
          0.18,
          1.18 * strength,
          r * 0.6,
          r % 2
        );
        if (r === 0 || r === 2) {
          addRing(tgtX + spreadX * 0.5, targetY + 0.06, tgtZ + spreadZ * 0.5, PAPER_PALETTE.stampRed, rHit, 0.28, 0.32, 1.75);
          this.spawnShaderAirburst(tgtX + spreadX, targetY + 0.26, tgtZ + spreadZ, rHit, 0.36, 0.38, 1.05 * strength);
        }
      }
      this.spawnShaderShockwave(tgtX, targetY + 0.075, tgtZ, PAPER_PALETTE.stampRed, PAPER_PALETTE.stickyYellow, impactDelay + 0.03, 0.42, 0.5, 2.25, 2);
      addSparks(tgtX, targetY + 0.26, tgtZ, 10, sparkWarm, impactDelay + 0.03, 1.15, 1.28, 0.76);
      return;
    }

    if (profile === 'air_dive') {
      // 武装直升机/空中掠袭：高位俯冲双联装齐射火线 + 地面爆炸
      for (let side = -1; side <= 1; side += 2) {
        const sx = atkX + nx * 0.26 + sideX * (side * 0.16);
        const sz = atkZ + nz * 0.26 + sideZ * (side * 0.16);
        const ex = tgtX + sideX * (side * 0.12);
        const ez = tgtZ + sideZ * (side * 0.12);
        this.spawnShaderBeam(
          sx,
          baseY + 0.62,
          sz,
          ex,
          targetY + 0.22,
          ez,
          PAPER_PALETTE.ivory,
          side < 0 ? PAPER_PALETTE.stickyYellow : PAPER_PALETTE.stampRed,
          delaySec + (side > 0 ? 0.035 : 0),
          Math.max(0.11, impactOffset * 0.92),
          0.16,
          0.78
        );
      }
      addPuff(atkX + nx * 0.2, baseY + 0.58, atkZ + nz * 0.2, nx * 0.3, 0.2, nz * 0.3, PAPER_PALETTE.ivory, delaySec, 0.32, 0.55, 1.0);
      addRing(tgtX, targetY + 0.06, tgtZ, PAPER_PALETTE.stampRed, impactDelay, 0.28, 0.38, 1.72);
      this.spawnShaderShockwave(tgtX, targetY + 0.075, tgtZ, PAPER_PALETTE.stampRed, PAPER_PALETTE.stickyYellow, impactDelay, 0.36, 0.45, 2.05, 2);
      this.spawnShaderAirburst(tgtX, targetY + 0.30, tgtZ, impactDelay, 0.38, 0.42, 1.22 * strength);
      addBurst(tgtX, targetY + 0.32, tgtZ, PAPER_PALETTE.stampRed, impactDelay, 0.21, 1.42 * strength, 0.2, 0);
      addBurst(tgtX, targetY + 0.35, tgtZ, PAPER_PALETTE.stickyYellow, impactDelay + 0.03, 0.18, 1.02 * strength, 0.9, 1);
      addSparks(tgtX, targetY + 0.26, tgtZ, 8, sparkWarm, impactDelay, 1.08, 1.2, 0.74);
      return;
    }

    if (profile === 'hover_skirmish') {
      // 气垫突击艇：贴地高速曳光 + 青白浪花/气浪冲击环与水花纸片
      const sprayPalette = ['#EAF6FA', '#8AC7DD', PAPER_PALETTE.ivory, PAPER_PALETTE.stickyYellow];
      addPuff(muzzleX, baseY + 0.24, muzzleZ, nx * 0.5, 0.32, nz * 0.5, '#EAF6FA', delaySec, 0.34, 0.6, 1.1);
      this.spawnShaderBeam(
        muzzleX,
        baseY + 0.26,
        muzzleZ,
        tgtX - nx * 0.1,
        targetY + 0.24,
        tgtZ - nz * 0.1,
        '#FFFFFF',
        '#6CC4E0',
        delaySec,
        Math.max(0.11, impactOffset * 0.92),
        0.18,
        0.82
      );
      addRing(tgtX, targetY + 0.06, tgtZ, '#5CA9C9', impactDelay, 0.30, 0.4, 1.82);
      this.spawnShaderShockwave(tgtX, targetY + 0.075, tgtZ, '#5CA9C9', '#EAF6FA', impactDelay, 0.38, 0.45, 2.15, 2);
      addBurst(tgtX, targetY + 0.30, tgtZ, '#EAF6FA', impactDelay, 0.19, 1.32 * strength, 0.3, 0);
      addBurst(tgtX, targetY + 0.33, tgtZ, PAPER_PALETTE.stickyYellow, impactDelay + 0.015, 0.17, 0.96 * strength, 1.05, 1);
      addSparks(tgtX, targetY + 0.24, tgtZ, 8, sprayPalette, impactDelay, 1.05, 1.35, 0.78);
      return;
    }

    // heavy_cannon / boss_cannon：重型直瞄主炮（炮口大火球 + 浓烟 + 流动高能光束炮弹 + 3D 纸爆火球 + 双层冲击波）
    const isBoss = profile === 'boss_cannon';
    const scaleBoost = isBoss ? 1.32 : 1.05;
    addBurst(muzzleX, baseY + 0.34, muzzleZ, PAPER_PALETTE.stickyYellow, delaySec, 0.14, 1.08 * scaleBoost, 0.35, 0);
    addBurst(muzzleX + nx * 0.06, baseY + 0.34, muzzleZ + nz * 0.06, PAPER_PALETTE.stampRed, delaySec + 0.01, 0.12, 0.76 * scaleBoost, 1.1, 1);
    for (let i = 0; i < 4; i++) {
      addPuff(
        muzzleX + nx * (i * 0.09),
        baseY + 0.28 + i * 0.065,
        muzzleZ + nz * (i * 0.09),
        nx * (0.48 + i * 0.26),
        0.44 + i * 0.18,
        nz * (0.48 + i * 0.24),
        i === 0 ? PAPER_PALETTE.ivory : PAPER_PALETTE.cream,
        delaySec,
        0.40 + i * 0.08,
        0.70 * scaleBoost,
        1.25
      );
    }
    if (len > 0.1) {
      this.spawnShaderBeam(
        muzzleX,
        baseY + 0.34,
        muzzleZ,
        tgtX - nx * 0.10,
        targetY + 0.28,
        tgtZ - nz * 0.10,
        PAPER_PALETTE.ivory,
        isBoss ? PAPER_PALETTE.stampRed : PAPER_PALETTE.stickyYellow,
        delaySec,
        Math.max(0.11, impactOffset * 0.94),
        0.21 * scaleBoost,
        0.88
      );
    }
    addRing(tgtX, targetY + 0.06, tgtZ, PAPER_PALETTE.stampRed, impactDelay, 0.30, 0.38, (1.72 + Math.min(0.65, damage / 100)) * scaleBoost);
    this.spawnShaderShockwave(
      tgtX,
      targetY + 0.075,
      tgtZ,
      PAPER_PALETTE.stampRed,
      PAPER_PALETTE.stickyYellow,
      impactDelay,
      0.40,
      0.48,
      (2.15 + Math.min(0.65, damage / 100)) * scaleBoost,
      2
    );
    this.spawnShaderAirburst(
      tgtX,
      targetY + 0.31,
      tgtZ,
      impactDelay,
      isBoss ? 0.50 : 0.40,
      0.46 * scaleBoost,
      (1.26 + strength * 0.24) * scaleBoost
    );
    addBurst(tgtX, targetY + 0.32, tgtZ, PAPER_PALETTE.stampRed, impactDelay, 0.22, 1.52 * strength * scaleBoost, 0, 0);
    addBurst(tgtX, targetY + 0.36, tgtZ, PAPER_PALETTE.stickyYellow, impactDelay + 0.015, 0.18, 1.08 * strength * scaleBoost, Math.PI * 0.25, 1);
    addSparks(tgtX, targetY + 0.26, tgtZ, isBoss ? 12 : 8, sparkWarm, impactDelay, 1.15, 1.25, 0.78);
  }

  private nextFxSeed(): number {
    this.fxSeedCounter = (this.fxSeedCounter + 1) % 997;
    return (this.fxSeedCounter * 0.61803398875) % 1;
  }

  private spawnShaderShockwave(
    wx: number,
    wy: number,
    wz: number,
    primaryColor: string,
    coreColor: string,
    delay: number,
    life: number,
    startScale: number,
    endScale: number,
    rippleCount = 2,
    additive = false
  ): void {
    const mat = createPaperShockwaveMaterial({
      primaryColor,
      coreColor,
      inkColor: PAPER_PALETTE.ink,
      seed: this.nextFxSeed(),
      rippleCount,
      additive
    });
    const mesh = new THREE.Mesh(this.shockwavePlaneGeo, mat);
    mesh.position.set(wx, wy, wz);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.scale.set(startScale, startScale, 1);
    mesh.visible = delay <= 0;
    mesh.renderOrder = 908;
    mesh.userData.skipGtao = true;
    this.group.add(mesh);
    this.shaderFx.push({
      kind: 'shockwave',
      mesh,
      material: mat,
      startScale,
      endScale,
      peakOpacity: 0.96,
      delay,
      age: 0,
      life
    });
  }

  private spawnShaderAirburst(
    wx: number,
    wy: number,
    wz: number,
    delay: number,
    life: number,
    startScale: number,
    endScale: number
  ): void {
    const mat = createPaperAirburstMaterial({
      coreColor: PAPER_PALETTE.ivory,
      midColor: PAPER_PALETTE.stickyYellow,
      outerColor: PAPER_PALETTE.stampRed,
      smokeColor: PAPER_PALETTE.inkSoft,
      seed: this.nextFxSeed(),
      displacement: 0.25
    });
    const mesh = new THREE.Mesh(this.airburstSphereGeo, mat);
    mesh.position.set(wx, wy, wz);
    mesh.scale.setScalar(startScale);
    mesh.visible = delay <= 0;
    mesh.renderOrder = 918;
    mesh.userData.skipGtao = true;
    this.group.add(mesh);
    this.shaderFx.push({
      kind: 'airburst',
      mesh,
      material: mat,
      startScale,
      endScale,
      peakOpacity: 0.95,
      spinY: 2.2,
      delay,
      age: 0,
      life
    });
  }

  private spawnShaderBeam(
    sx: number,
    sy: number,
    sz: number,
    ex: number,
    ey: number,
    ez: number,
    coreColor: string,
    outerColor: string,
    delay: number,
    life: number,
    widthScale: number,
    lengthScale: number
  ): void {
    const mat = createPaperBeamMaterial({
      coreColor,
      outerColor,
      seed: this.nextFxSeed(),
      flowSpeed: 2.8,
      additive: true
    });
    const mesh = new THREE.Mesh(this.shockwavePlaneGeo, mat);
    mesh.position.set(sx, sy, sz);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = Math.atan2(ex - sx, ez - sz);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.scale.set(widthScale, lengthScale, 1);
    mesh.visible = delay <= 0;
    mesh.renderOrder = 917;
    mesh.userData.skipGtao = true;
    this.group.add(mesh);
    this.shaderFx.push({
      kind: 'beam',
      mesh,
      material: mat,
      startScale: 1,
      endScale: 1,
      peakOpacity: 0.98,
      startX: sx,
      startY: sy,
      startZ: sz,
      endX: ex,
      endY: ey,
      endZ: ez,
      widthScale,
      lengthScale,
      delay,
      age: 0,
      life: Math.max(0.06, life)
    });
  }

  /**
   * CO 必杀 / 超必杀 / Tag 共振 3D 棋盘演出：
   * 螺旋升腾折纸能量柱 + 阵营双波纹冲击环 + 14 片升腾彩色纸屑（全 skipGtao）。
   */
  public triggerCoPowerBurst(
    coord: Coord,
    faction: FactionId,
    kind: 'cop' | 'scop' | 'tag' | 'tag_relay',
    cols: number,
    rows: number,
    surfaceY?: number
  ): void {
    const w = hexToWorld(coord.x, coord.y, cols, rows);
    const baseY = surfaceY ?? defaultHexSurfaceY(w.wx, cols, rows);
    const ramp = PAPER_PALETTE.factions[faction];
    const isSuper = kind === 'scop' || kind === 'tag' || kind === 'tag_relay';
    const scaleBoost = kind === 'tag' ? 1.35 : isSuper ? 1.18 : 1.0;

    // 1) 螺旋折纸能量柱
    const pillarMat = createPaperPowerPillarMaterial({
      primaryColor: ramp[1],
      accentColor: isSuper ? PAPER_PALETTE.stickyYellow : ramp[2],
      coreColor: PAPER_PALETTE.ivory,
      seed: this.nextFxSeed()
    });
    const pillarMesh = new THREE.Mesh(this.powerPillarGeo, pillarMat);
    pillarMesh.position.set(w.wx, baseY + 1.42 * scaleBoost, w.wz);
    pillarMesh.scale.set(0.65 * scaleBoost, 0.85 * scaleBoost, 0.65 * scaleBoost);
    pillarMesh.renderOrder = 919;
    pillarMesh.userData.skipGtao = true;
    this.group.add(pillarMesh);
    this.shaderFx.push({
      kind: 'power_pillar',
      mesh: pillarMesh,
      material: pillarMat,
      startScale: 0.72 * scaleBoost,
      endScale: 1.24 * scaleBoost,
      peakOpacity: 0.94,
      spinY: 2.6,
      delay: 0,
      age: 0,
      life: isSuper ? 1.18 : 0.92
    });

    // 2) 地面双层扩散纸艺冲击波
    this.spawnShaderShockwave(
      w.wx,
      baseY + 0.08,
      w.wz,
      ramp[1],
      PAPER_PALETTE.stickyYellow,
      0.03,
      isSuper ? 0.88 : 0.68,
      0.7,
      3.8 * scaleBoost,
      2,
      true
    );
    if (isSuper) {
      this.spawnShaderShockwave(
        w.wx,
        baseY + 0.11,
        w.wz,
        PAPER_PALETTE.stickyYellow,
        PAPER_PALETTE.ivory,
        0.16,
        0.82,
        0.65,
        4.6 * scaleBoost,
        2,
        true
      );
    }

    // 3) 升腾阵营彩纸碎片
    const palette = [ramp[1], ramp[2], PAPER_PALETTE.stickyYellow, PAPER_PALETTE.ivory];
    const shardCount = isSuper ? 16 : 12;
    for (let i = 0; i < shardCount; i++) {
      const ang = (i / shardCount) * Math.PI * 2;
      const spd = 0.65 + (i % 4) * 0.28;
      const mat = new THREE.MeshBasicMaterial({
        color: palette[i % palette.length]!,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(this.shardGeo, mat);
      mesh.position.set(
        w.wx + Math.cos(ang) * 0.32,
        baseY + 0.22 + (i % 3) * 0.18,
        w.wz + Math.sin(ang) * 0.32
      );
      mesh.rotation.set(i * 0.5, i * 0.8, i * 0.35);
      mesh.scale.set(0.85, 0.85, 1);
      mesh.renderOrder = 914;
      mesh.userData.skipGtao = true;
      this.group.add(mesh);
      this.confetti.push({
        mesh,
        material: mat,
        vx: Math.cos(ang) * spd,
        vy: 2.05 + (i % 3) * 0.42,
        vz: Math.sin(ang) * spd,
        spinX: 5.5 + (i % 3) * 2.1,
        spinY: 6.0 + (i % 2) * 2.4,
        spinZ: 4.5 + (i % 4) * 1.4,
        delay: (i % 3) * 0.04,
        age: 0,
        life: 0.78
      });
    }
  }

  /**
   * 单位被击毁后的战损余韵：在地面留下暖灰折纸焦痕 + 3 朵缓缓升腾的袅袅纸烟（全 skipGtao）。
   */
  public triggerScorchRemnant(
    coord: Coord,
    cols: number,
    rows: number,
    surfaceY?: number,
    delaySec = 0
  ): void {
    const pos = hexToWorld(coord.x, coord.y, cols, rows);
    const y = surfaceY ?? defaultHexSurfaceY(pos.wx, cols, rows);
    const scorchMat = new THREE.MeshBasicMaterial({
      color: '#4E433B',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const scorchMesh = new THREE.Mesh(this.scorchGeo, scorchMat);
    scorchMesh.position.set(pos.wx, y + 0.025, pos.wz);
    scorchMesh.rotation.x = -Math.PI * 0.5;
    scorchMesh.rotation.z = ((coord.x * 3 + coord.y * 5) % 8) * 0.4;
    scorchMesh.visible = delaySec <= 0;
    scorchMesh.renderOrder = 885;
    scorchMesh.userData.skipGtao = true;
    this.group.add(scorchMesh);
    this.scorchDecals.push({
      mesh: scorchMesh,
      material: scorchMat,
      peakOpacity: 0.46,
      delay: Math.max(0, delaySec),
      age: 0,
      life: 2.8
    });

    for (let i = 0; i < 3; i++) {
      const smokeDelay = Math.max(0, delaySec) + 0.14 + i * 0.34;
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? '#8E8378' : '#B9AFA3',
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(this.puffGeo, mat);
      mesh.position.set(
        pos.wx + (i - 1) * 0.08,
        y + 0.16,
        pos.wz + (i % 2 === 0 ? 0.06 : -0.05)
      );
      mesh.rotation.x = -0.35;
      mesh.visible = false;
      mesh.renderOrder = 898;
      mesh.userData.skipGtao = true;
      this.group.add(mesh);
      this.puffs.push({
        mesh,
        material: mat,
        vx: (i - 1) * 0.12,
        vy: 0.52 + i * 0.06,
        vz: (i % 2 === 0 ? 0.08 : -0.08),
        delay: smokeDelay,
        age: 0,
        life: 0.95,
        baseScale: 0.55,
        growScale: 1.45,
        maxOpacity: 0.58
      });
    }
  }

  public triggerDestroyConfetti(
    coord: Coord,
    faction: FactionId,
    cols: number,
    rows: number,
    surfaceY?: number,
    delaySec = 0
  ): void {
    const w = hexToWorld(coord.x, coord.y, cols, rows);
    const baseY = surfaceY ?? defaultHexSurfaceY(w.wx, cols, rows);
    const ramp = PAPER_PALETTE.factions[faction];
    const palette = [ramp[1], ramp[2], PAPER_PALETTE.cream, PAPER_PALETTE.kraft];
    const safeDelay = Math.max(0, delaySec);

    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const spd = 0.8 + (i % 3) * 0.35;
      const mat = new THREE.MeshBasicMaterial({
        color: palette[i % palette.length]!,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(this.shardGeo, mat);
      mesh.position.set(w.wx, baseY + 0.26 + (i % 2) * 0.12, w.wz);
      mesh.rotation.set(i * 0.6, i * 0.9, i * 0.4);
      mesh.visible = safeDelay <= 0;
      mesh.renderOrder = 910;
      mesh.userData.skipGtao = true;
      this.group.add(mesh);
      this.confetti.push({
        mesh,
        material: mat,
        vx: Math.cos(ang) * spd,
        vy: 1.45 + (i % 4) * 0.28,
        vz: Math.sin(ang) * spd,
        spinX: 4.5 + (i % 3) * 2.2,
        spinY: 5.5 + (i % 2) * 2.0,
        spinZ: 3.8 + (i % 4) * 1.6,
        delay: safeDelay,
        age: 0,
        life: 0.56
      });
    }
  }

  public updateWeather(weather: WeatherType, cols: number, rows: number, dt: number): void {
    this.weatherTime += dt;
    if (weather === 'clear') {
      if (this.weatherMesh) {
        this.weatherMesh.visible = false;
        this.weatherMesh.count = 0;
      }
      this.weatherKind = 'clear';
      return;
    }

    const isSmogOrAsh = weather === 'smog' || weather === 'sandstorm';
    const isBlizzard = weather === 'blizzard';
    const colorHex =
      weather === 'thunderstorm'
        ? PAPER_PALETTE.rainPaperLight
        : weather === 'acid_rain'
          ? PAPER_PALETTE.rainPaper
          : isBlizzard
            ? PAPER_PALETTE.ivory
            : weather === 'sandstorm'
              ? PAPER_PALETTE.kraft
              : PAPER_PALETTE.sootAsh;

    if (!this.weatherMesh || !this.weatherMat || this.weatherKind !== weather) {
      if (this.weatherMesh) {
        this.group.remove(this.weatherMesh);
        this.weatherMesh.dispose();
        this.weatherMesh = null;
      }
      if (this.weatherMat) {
        this.weatherMat.dispose();
        this.weatherMat = null;
      }
      const count = 42;
      this.weatherMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: isSmogOrAsh ? 0.56 : 0.72,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const geo = isSmogOrAsh || isBlizzard ? this.fleckGeo : this.rainGeo;
      this.weatherMesh = new THREE.InstancedMesh(geo, this.weatherMat, count);
      this.weatherMesh.frustumCulled = false;
      this.weatherMesh.renderOrder = 890;
      this.weatherMesh.userData.skipGtao = true;
      this.group.add(this.weatherMesh);
      this.weatherKind = weather;
    }

    const bounds = getBoardWorldBounds(cols, rows);
    const spanW = Math.max(8, bounds.width + 2.4);
    const spanD = Math.max(6, bounds.depth + 2.0);
    const count = 42;
    this.weatherMesh.visible = true;
    this.weatherMesh.count = count;

    for (let i = 0; i < count; i++) {
      // 确定性黄金分割伪随机分布（禁止 Math.random）
      const hx = ((i * 0.61803398875) % 1) - 0.5;
      const hz = ((i * 0.38196601125 + 0.17) % 1) - 0.5;
      const phase = (i * 0.273) % 1;
      if (isSmogOrAsh) {
        const driftX = ((this.weatherTime * 0.45 + phase * 6) % spanW) - spanW * 0.5;
        const x = ((hx * spanW + driftX + spanW * 1.5) % spanW) - spanW * 0.5;
        const z = hz * spanD + Math.sin(this.weatherTime * 0.9 + i) * 0.22;
        const y = 0.55 + (i % 7) * 0.22 + Math.sin(this.weatherTime * 1.4 + i * 0.7) * 0.12;
        this.weatherObj.position.set(x, y, z);
        this.weatherObj.rotation.set(-0.6, this.weatherTime * 0.6 + i, i * 0.4);
        const s = 0.75 + (i % 3) * 0.32;
        this.weatherObj.scale.set(s, s, 1);
      } else {
        const speed = weather === 'thunderstorm' ? 4.4 : isBlizzard ? 1.4 : 3.2;
        const fallH = 3.6;
        const u = (this.weatherTime * (speed / fallH) + phase) % 1;
        const y = fallH * (1 - u) + 0.12;
        const x = hx * spanW - u * (weather === 'thunderstorm' ? 0.95 : 0.42);
        const z = hz * spanD + u * 0.25;
        this.weatherObj.position.set(x, y, z);
        this.weatherObj.rotation.set(-0.32, 0, isBlizzard ? this.weatherTime * 1.8 + i : -0.22);
        const s = isBlizzard ? 0.85 : 0.9 + (i % 3) * 0.14;
        this.weatherObj.scale.set(s, s, 1);
      }
      this.weatherObj.updateMatrix();
      this.weatherMesh.setMatrixAt(i, this.weatherObj.matrix);
    }
    this.weatherMesh.instanceMatrix.needsUpdate = true;
  }

  public hasActiveEffects(): boolean {
    return (
      this.puffs.length > 0 ||
      this.confetti.length > 0 ||
      this.tracers.length > 0 ||
      this.rings.length > 0 ||
      this.bursts.length > 0 ||
      this.aimGuides.length > 0 ||
      this.scorchDecals.length > 0 ||
      this.shaderFx.length > 0 ||
      this.hops.size > 0 ||
      this.recoils.size > 0 ||
      this.hitJolts.size > 0
    );
  }

  public update(dt: number): void {
    for (const hop of this.hops.values()) {
      hop.elapsed += dt;
    }
    for (const r of this.recoils.values()) {
      r.elapsed += dt;
    }
    for (const j of this.hitJolts.values()) {
      j.elapsed += dt;
    }

    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]!;
      let stepDt = dt;
      if (p.delay > 0) {
        if (dt <= p.delay) {
          p.delay -= dt;
          p.mesh.visible = false;
          continue;
        }
        stepDt = dt - p.delay;
        p.delay = 0;
      }
      p.mesh.visible = true;
      p.age += stepDt;
      const t = p.age / p.life;
      if (t >= 1) {
        this.group.remove(p.mesh);
        p.material.dispose();
        this.puffs.splice(i, 1);
        continue;
      }
      p.mesh.position.x += p.vx * stepDt;
      p.mesh.position.y += p.vy * stepDt;
      p.mesh.position.z += p.vz * stepDt;
      const sc = (p.baseScale ?? 0.65) + t * (p.growScale ?? 1.15);
      p.mesh.scale.set(sc, sc, 1);
      p.material.opacity = Math.max(0, (p.maxOpacity ?? 0.92) * (1 - t));
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i]!;
      let stepDt = dt;
      if (tr.delay > 0) {
        if (dt <= tr.delay) {
          tr.delay -= dt;
          tr.mesh.visible = false;
          continue;
        }
        stepDt = dt - tr.delay;
        tr.delay = 0;
      }
      tr.mesh.visible = true;
      tr.age += stepDt;
      const t = tr.age / tr.life;
      if (t >= 1) {
        this.group.remove(tr.mesh);
        tr.material.dispose();
        this.tracers.splice(i, 1);
        continue;
      }
      const arcLift = tr.arcHeight > 0 ? 4 * tr.arcHeight * t * (1 - t) : 0;
      tr.mesh.position.set(
        tr.startX + (tr.endX - tr.startX) * t,
        tr.startY + (tr.endY - tr.startY) * t + arcLift,
        tr.startZ + (tr.endZ - tr.startZ) * t
      );
      if (tr.arcHeight > 0) {
        const horizDist = Math.max(0.05, Math.hypot(tr.endX - tr.startX, tr.endZ - tr.startZ));
        const dyDt = tr.endY - tr.startY + 4 * tr.arcHeight * (1 - 2 * t);
        const slopePitch = Math.atan2(dyDt, horizDist);
        tr.mesh.rotation.x = -Math.PI * 0.5 - slopePitch;
      }
      const lenScale = Math.max(0.35, 1.15 - t * 0.75) * tr.lengthScale;
      tr.mesh.scale.set(tr.widthScale, lenScale, 1);
      tr.material.opacity = Math.max(0, 0.95 * (1 - t * 0.45));
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const rg = this.rings[i]!;
      let stepDt = dt;
      if (rg.delay > 0) {
        if (dt <= rg.delay) {
          rg.delay -= dt;
          rg.mesh.visible = false;
          continue;
        }
        stepDt = dt - rg.delay;
        rg.delay = 0;
      }
      rg.mesh.visible = true;
      rg.age += stepDt;
      const t = rg.age / rg.life;
      if (t >= 1) {
        this.group.remove(rg.mesh);
        rg.material.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const easeOut = 1 - (1 - t) * (1 - t);
      const sc = rg.startScale + (rg.maxScale - rg.startScale) * easeOut;
      rg.mesh.scale.set(sc, sc, 1);
      rg.material.opacity = Math.max(0, rg.peakOpacity * (1 - t));
    }

    for (let i = this.aimGuides.length - 1; i >= 0; i--) {
      const ag = this.aimGuides[i]!;
      let stepDt = dt;
      if (ag.delay > 0) {
        if (dt <= ag.delay) {
          ag.delay -= dt;
          ag.mesh.visible = false;
          continue;
        }
        stepDt = dt - ag.delay;
        ag.delay = 0;
      }
      ag.mesh.visible = true;
      ag.age += stepDt;
      const t = ag.age / ag.life;
      if (t >= 1) {
        this.group.remove(ag.mesh);
        ag.material.dispose();
        this.aimGuides.splice(i, 1);
        continue;
      }
      const fade = t < 0.2 ? t / 0.2 : t > 0.78 ? (1 - t) / 0.22 : 1;
      ag.material.opacity = Math.max(0, ag.peakOpacity * fade);
    }

    for (let i = this.scorchDecals.length - 1; i >= 0; i--) {
      const sc = this.scorchDecals[i]!;
      let stepDt = dt;
      if (sc.delay > 0) {
        if (dt <= sc.delay) {
          sc.delay -= dt;
          sc.mesh.visible = false;
          continue;
        }
        stepDt = dt - sc.delay;
        sc.delay = 0;
      }
      sc.mesh.visible = true;
      sc.age += stepDt;
      const t = sc.age / sc.life;
      if (t >= 1) {
        this.group.remove(sc.mesh);
        sc.material.dispose();
        this.scorchDecals.splice(i, 1);
        continue;
      }
      sc.material.opacity = t > 0.55 ? Math.max(0, sc.peakOpacity * (1 - (t - 0.55) / 0.45)) : sc.peakOpacity;
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const bs = this.bursts[i]!;
      let stepDt = dt;
      if (bs.delay > 0) {
        if (dt <= bs.delay) {
          bs.delay -= dt;
          bs.mesh.visible = false;
          continue;
        }
        stepDt = dt - bs.delay;
        bs.delay = 0;
      }
      bs.mesh.visible = true;
      bs.age += stepDt;
      const t = bs.age / bs.life;
      if (t >= 1) {
        this.group.remove(bs.mesh);
        bs.material.dispose();
        this.bursts.splice(i, 1);
        continue;
      }
      const pop = t < 0.35 ? t / 0.35 : Math.max(0.15, 1 - (t - 0.35) / 0.65);
      const sc = Math.max(0.18, bs.peakScale * pop);
      bs.mesh.scale.set(sc, sc, 1);
      bs.material.opacity = t > 0.45 ? Math.max(0, 0.96 * (1 - (t - 0.45) / 0.55)) : 0.96;
    }

    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const s = this.confetti[i]!;
      let stepDt = dt;
      if (s.delay > 0) {
        if (dt <= s.delay) {
          s.delay -= dt;
          s.mesh.visible = false;
          continue;
        }
        stepDt = dt - s.delay;
        s.delay = 0;
      }
      s.mesh.visible = true;
      s.age += stepDt;
      const t = s.age / s.life;
      if (t >= 1) {
        this.group.remove(s.mesh);
        s.material.dispose();
        this.confetti.splice(i, 1);
        continue;
      }
      s.mesh.position.x += s.vx * stepDt;
      s.mesh.position.y = Math.max(0.02, s.mesh.position.y + (s.vy - 3.6 * s.age) * stepDt);
      s.mesh.position.z += s.vz * stepDt;
      s.mesh.rotation.x += s.spinX * stepDt;
      s.mesh.rotation.y += s.spinY * stepDt;
      s.mesh.rotation.z += s.spinZ * stepDt;
      s.material.opacity = t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.35) : 1;
    }

    for (let i = this.shaderFx.length - 1; i >= 0; i--) {
      const fx = this.shaderFx[i]!;
      let stepDt = dt;
      if (fx.delay > 0) {
        if (dt <= fx.delay) {
          fx.delay -= dt;
          fx.mesh.visible = false;
          continue;
        }
        stepDt = dt - fx.delay;
        fx.delay = 0;
      }
      fx.mesh.visible = true;
      fx.age += stepDt;
      const t = fx.age / fx.life;
      if (t >= 1) {
        this.group.remove(fx.mesh);
        fx.material.dispose();
        this.shaderFx.splice(i, 1);
        continue;
      }
      fx.material.uniforms.uProgress!.value = t;
      fx.material.uniforms.uOpacity!.value = fx.peakOpacity;
      if (fx.kind === 'shockwave') {
        const easeOut = 1 - (1 - t) * (1 - t);
        const sc = fx.startScale + (fx.endScale - fx.startScale) * easeOut;
        fx.mesh.scale.set(sc, sc, 1);
      } else if (fx.kind === 'airburst') {
        const swell = 1 - Math.pow(1 - t, 2.2);
        const sc = fx.startScale + (fx.endScale - fx.startScale) * swell;
        fx.mesh.scale.setScalar(sc);
        fx.mesh.rotation.y += (fx.spinY ?? 1.8) * stepDt;
      } else if (fx.kind === 'power_pillar') {
        const easeOut = 1 - Math.pow(1 - t, 2.0);
        const sc = fx.startScale + (fx.endScale - fx.startScale) * easeOut;
        fx.mesh.scale.set(sc, 0.85 + easeOut * 0.45, sc);
        fx.mesh.rotation.y += (fx.spinY ?? 2.4) * stepDt;
      } else if (
        fx.kind === 'beam' &&
        fx.startX !== undefined &&
        fx.startY !== undefined &&
        fx.startZ !== undefined &&
        fx.endX !== undefined &&
        fx.endY !== undefined &&
        fx.endZ !== undefined
      ) {
        fx.mesh.position.set(
          fx.startX + (fx.endX - fx.startX) * t,
          fx.startY + (fx.endY - fx.startY) * t,
          fx.startZ + (fx.endZ - fx.startZ) * t
        );
        const lenScale = Math.max(0.32, 1.15 - t * 0.65) * (fx.lengthScale ?? 0.85);
        fx.mesh.scale.set(fx.widthScale ?? 0.18, lenScale, 1);
      }
    }
  }

  public reset(): void {
    for (const p of this.puffs) {
      this.group.remove(p.mesh);
      p.material.dispose();
    }
    for (const s of this.confetti) {
      this.group.remove(s.mesh);
      s.material.dispose();
    }
    for (const tr of this.tracers) {
      this.group.remove(tr.mesh);
      tr.material.dispose();
    }
    for (const rg of this.rings) {
      this.group.remove(rg.mesh);
      rg.material.dispose();
    }
    for (const bs of this.bursts) {
      this.group.remove(bs.mesh);
      bs.material.dispose();
    }
    for (const ag of this.aimGuides) {
      this.group.remove(ag.mesh);
      ag.material.dispose();
    }
    for (const sc of this.scorchDecals) {
      this.group.remove(sc.mesh);
      sc.material.dispose();
    }
    for (const fx of this.shaderFx) {
      this.group.remove(fx.mesh);
      fx.material.dispose();
    }
    this.puffs.length = 0;
    this.confetti.length = 0;
    this.tracers.length = 0;
    this.rings.length = 0;
    this.bursts.length = 0;
    this.aimGuides.length = 0;
    this.scorchDecals.length = 0;
    this.shaderFx.length = 0;
    this.hops.clear();
    this.recoils.clear();
    this.hitJolts.clear();
    if (this.weatherMesh) {
      this.weatherMesh.visible = false;
      this.weatherMesh.count = 0;
    }
    if (this.sunMotesMesh) {
      this.sunMotesMesh.visible = false;
    }
    this.weatherKind = 'clear';
  }

  public setExtraSunMotesEnabled(enabled: boolean, cols = 12, rows = 9): void {
    this.sunMotesEnabled = enabled;
    const bounds = getBoardWorldBounds(cols, rows);
    this.sunMotesSpanX = Math.max(8, bounds.width + 2.2);
    this.sunMotesSpanZ = Math.max(6, bounds.depth + 2.0);
    if (!enabled) {
      if (this.sunMotesMesh) {
        this.sunMotesMesh.visible = false;
      }
      return;
    }
    if (!this.sunMotesMesh) {
      this.sunMotesMat = new THREE.MeshBasicMaterial({
        color: '#FFF6DE',
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      this.sunMotesMesh = new THREE.InstancedMesh(this.fleckGeo, this.sunMotesMat, 28);
      this.sunMotesMesh.castShadow = false;
      this.sunMotesMesh.receiveShadow = false;
      this.sunMotesMesh.frustumCulled = false;
      this.sunMotesMesh.userData.skipGtao = true;
      this.group.add(this.sunMotesMesh);
    }
    this.sunMotesMesh.visible = this.weatherKind === 'clear';
  }

  public updateSunMotes(dt: number): void {
    if (!this.sunMotesMesh || !this.sunMotesEnabled) {
      return;
    }
    const shouldShow = this.weatherKind === 'clear';
    this.sunMotesMesh.visible = shouldShow;
    if (!shouldShow) {
      return;
    }
    this.sunMotesTime += dt;
    const count = 28;
    for (let i = 0; i < count; i++) {
      const seedA = (i * 1.6180339) % 1;
      const seedB = (i * 2.7182818) % 1;
      const seedC = (i * 0.7320508) % 1;
      const phase = this.sunMotesTime * (0.22 + seedC * 0.16) + i * 1.37;
      const wx = ((seedA - 0.5) * this.sunMotesSpanX) + Math.sin(phase * 0.7) * 0.42;
      const wz = ((seedB - 0.5) * this.sunMotesSpanZ) + Math.cos(phase * 0.55) * 0.35;
      const wy = 0.75 + ((seedC * 2.4 + this.sunMotesTime * 0.08) % 2.4) + Math.sin(phase) * 0.12;
      const sc = 0.24 + 0.16 * (0.5 + 0.5 * Math.sin(phase * 1.6));
      this.weatherObj.position.set(wx, wy, wz);
      this.weatherObj.rotation.set(phase * 0.5, phase * 0.8, phase * 0.3);
      this.weatherObj.scale.setScalar(sc);
      this.weatherObj.updateMatrix();
      this.sunMotesMesh.setMatrixAt(i, this.weatherObj.matrix);
    }
    this.sunMotesMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.reset();
    if (this.weatherMesh) {
      this.group.remove(this.weatherMesh);
      this.weatherMesh.dispose();
      this.weatherMesh = null;
    }
    if (this.weatherMat) {
      this.weatherMat.dispose();
      this.weatherMat = null;
    }
    if (this.sunMotesMesh) {
      this.group.remove(this.sunMotesMesh);
      this.sunMotesMesh.dispose();
      this.sunMotesMesh = null;
    }
    if (this.sunMotesMat) {
      this.sunMotesMat.dispose();
      this.sunMotesMat = null;
    }
    this.puffGeo.dispose();
    this.shardGeo.dispose();
    this.tracerGeo.dispose();
    this.ringGeo.dispose();
    this.burstGeo.dispose();
    this.aimLineGeo.dispose();
    this.scorchGeo.dispose();
    this.rainGeo.dispose();
    this.fleckGeo.dispose();
    this.shockwavePlaneGeo.dispose();
    this.airburstSphereGeo.dispose();
    this.powerPillarGeo.dispose();
  }
}

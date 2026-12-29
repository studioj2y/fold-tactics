import * as THREE from 'three';
import type { Coord, FactionId, WeatherType } from '../core/types';
import { HEX_SLAB_HEIGHT, getBoardWorldBounds, hexToWorld, sampleMildBookArchY } from './hexGeometry';
import { PAPER_PALETTE } from './palette';

interface PuffParticle {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshBasicMaterial;
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  delay: number;
  age: number;
  readonly life: number;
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
  delay: number;
  age: number;
  readonly life: number;
}

interface ImpactRing {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshBasicMaterial;
  readonly maxScale: number;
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
  private readonly hops = new Map<string, MoveHopState>();
  private readonly recoils = new Map<string, { elapsed: number; delay: number; dirX: number; dirZ: number }>();
  private readonly hitJolts = new Map<
    string,
    { elapsed: number; delay: number; dirX: number; dirZ: number; strength: number }
  >();

  private readonly puffGeo = new THREE.CircleGeometry(0.18, 12);
  private readonly shardGeo = new THREE.PlaneGeometry(0.14, 0.10);
  private readonly tracerGeo = new THREE.PlaneGeometry(0.085, 0.58);
  private readonly ringGeo = new THREE.RingGeometry(0.18, 0.32, 20);
  private readonly burstGeo = new THREE.CircleGeometry(0.28, 4);
  private readonly rainGeo = new THREE.PlaneGeometry(0.032, 0.42);
  private readonly fleckGeo = new THREE.CircleGeometry(0.075, 6);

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
    if (recoil) {
      if (recoil.elapsed >= recoil.delay) {
        const t = (recoil.elapsed - recoil.delay) / 0.18;
        if (t < 1) {
          const kick = Math.sin(t * Math.PI) * (1 - t) * 0.16;
          recoilX = -recoil.dirX * kick;
          recoilZ = -recoil.dirZ * kick;
        } else {
          this.recoils.delete(unitId);
        }
      }
    }

    const jolt = this.hitJolts.get(unitId);
    let hitTiltX = 0;
    let hitTiltZ = 0;
    if (jolt && jolt.elapsed >= jolt.delay) {
      const t = (jolt.elapsed - jolt.delay) / 0.24;
      if (t < 1) {
        const knock = Math.sin(t * Math.PI) * (1 - t) * 0.22 * jolt.strength;
        recoilX += jolt.dirX * knock;
        recoilZ += jolt.dirZ * knock;
        yLift += Math.sin(t * Math.PI) * 0.075 * jolt.strength;
        const wobble = Math.sin(t * Math.PI * 2.5) * (1 - t) * 0.24 * jolt.strength;
        hitTiltX = jolt.dirZ * wobble;
        hitTiltZ = -jolt.dirX * wobble;
      } else {
        this.hitJolts.delete(unitId);
      }
    }

    if (!hasHop && recoilX === 0 && recoilZ === 0 && hitTiltX === 0 && hitTiltZ === 0) {
      return null;
    }
    return { hasHop, hopYaw, x, yLift, z, shadowScale, recoilX, recoilZ, hitTiltX, hitTiltZ };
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

    if (unitId) {
      this.recoils.set(unitId, { elapsed: 0, delay: delaySec, dirX: nx, dirZ: nz });
    }

    const baseY = attackerSurfaceY ?? defaultHexSurfaceY(atkW.wx, cols, rows);
    const targetY = impactOptions?.targetSurfaceY ?? defaultHexSurfaceY(tgtW.wx, cols, rows);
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

    const impactOffset = Math.max(0.075, impactOptions?.impactDelayOffsetSec ?? 0.075);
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
        delay: delaySec,
        age: 0,
        life: Math.max(0.085, impactOffset * 0.92)
      });
    }

    const impactDelay = delaySec + impactOffset;
    const strength = Math.max(0.65, Math.min(1.45, damage / 45));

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
      maxScale: 1.55 + Math.min(0.7, damage / 100),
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
        strength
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
      const sc = 0.65 + t * 1.15;
      p.mesh.scale.set(sc, sc, 1);
      p.material.opacity = Math.max(0, 0.92 * (1 - t));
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
      tr.mesh.position.set(
        tr.startX + (tr.endX - tr.startX) * t,
        tr.startY + (tr.endY - tr.startY) * t,
        tr.startZ + (tr.endZ - tr.startZ) * t
      );
      const lenScale = Math.max(0.35, 1.15 - t * 0.75);
      tr.mesh.scale.set(1, lenScale, 1);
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
      const sc = 0.38 + (rg.maxScale - 0.38) * easeOut;
      rg.mesh.scale.set(sc, sc, 1);
      rg.material.opacity = Math.max(0, 0.94 * (1 - t));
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
    this.puffs.length = 0;
    this.confetti.length = 0;
    this.tracers.length = 0;
    this.rings.length = 0;
    this.bursts.length = 0;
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
    this.rainGeo.dispose();
    this.fleckGeo.dispose();
  }
}

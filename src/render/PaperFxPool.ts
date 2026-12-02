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
  age: number;
  readonly life: number;
}

export interface MoveHopState {
  readonly path: readonly Coord[];
  elapsed: number;
  readonly stepDuration: number;
}

function defaultHexSurfaceY(wx: number, cols: number, rows: number): number {
  const spreadHalfW = getBoardWorldBounds(cols, rows).width * 0.5 + 0.48;
  return sampleMildBookArchY(wx, spreadHalfW) + HEX_SLAB_HEIGHT + 0.018;
}

/**
 * 3D 纸物理演出效果池（不触碰核心状态）：
 * - 单位沿六角格路径逐格跳步迈进弧线与接触影微缩
 * - 开火后坐力 + 分层奶油卡纸炮口烟团
 * - 击毁时散落飞舞的彩色卡纸三角/碎纸片
 */
export class PaperFxPool {
  public readonly group = new THREE.Group();
  private readonly puffs: PuffParticle[] = [];
  private readonly confetti: ConfettiShard[] = [];
  private readonly hops = new Map<string, MoveHopState>();
  private readonly recoils = new Map<string, { elapsed: number; dirX: number; dirZ: number }>();

  private readonly puffGeo = new THREE.CircleGeometry(0.18, 12);
  private readonly shardGeo = new THREE.PlaneGeometry(0.14, 0.10);
  private readonly rainGeo = new THREE.PlaneGeometry(0.032, 0.42);
  private readonly fleckGeo = new THREE.CircleGeometry(0.075, 6);

  private weatherMesh: THREE.InstancedMesh | null = null;
  private weatherMat: THREE.MeshBasicMaterial | null = null;
  private weatherKind: WeatherType = 'clear';
  private weatherTime = 0;
  private readonly weatherObj = new THREE.Object3D();

  public triggerMoveHop(unitId: string, path: readonly Coord[]): void {
    if (path.length < 2) {
      return;
    }
    this.hops.set(unitId, { path, elapsed: 0, stepDuration: 0.085 });
  }

  public sampleUnitTransform(
    unitId: string,
    cols: number,
    rows: number
  ): {
    hasHop: boolean;
    x: number;
    yLift: number;
    z: number;
    shadowScale: number;
    recoilX: number;
    recoilZ: number;
  } | null {
    const hop = this.hops.get(unitId);
    let x = 0;
    let yLift = 0;
    let z = 0;
    let shadowScale = 1;
    let hasHop = false;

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
      const t = recoil.elapsed / 0.18;
      if (t < 1) {
        const kick = Math.sin(t * Math.PI) * (1 - t) * 0.16;
        recoilX = -recoil.dirX * kick;
        recoilZ = -recoil.dirZ * kick;
      } else {
        this.recoils.delete(unitId);
      }
    }

    if (!hasHop && recoilX === 0 && recoilZ === 0) {
      return null;
    }
    return { hasHop, x, yLift, z, shadowScale, recoilX, recoilZ };
  }

  public triggerAttack(
    unitId: string | null,
    attackerCoord: Coord,
    targetCoord: Coord,
    cols: number,
    rows: number,
    attackerSurfaceY?: number
  ): void {
    const atkW = hexToWorld(attackerCoord.x, attackerCoord.y, cols, rows);
    const tgtW = hexToWorld(targetCoord.x, targetCoord.y, cols, rows);
    const dx = tgtW.wx - atkW.wx;
    const dz = tgtW.wz - atkW.wz;
    const len = Math.max(0.001, Math.hypot(dx, dz));
    const nx = dx / len;
    const nz = dz / len;
    if (unitId) {
      this.recoils.set(unitId, { elapsed: 0, dirX: nx, dirZ: nz });
    }

    const baseY = attackerSurfaceY ?? defaultHexSurfaceY(atkW.wx, cols, rows);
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
      mesh.renderOrder = 900;
      mesh.userData.skipGtao = true;
      this.group.add(mesh);
      this.puffs.push({
        mesh,
        material: mat,
        vx: nx * (0.45 + i * 0.25),
        vy: 0.42 + i * 0.16,
        vz: nz * (0.45 + i * 0.22),
        age: 0,
        life: 0.36 + i * 0.07
      });
    }
  }

  public triggerDestroyConfetti(
    coord: Coord,
    faction: FactionId,
    cols: number,
    rows: number,
    surfaceY?: number
  ): void {
    const w = hexToWorld(coord.x, coord.y, cols, rows);
    const baseY = surfaceY ?? defaultHexSurfaceY(w.wx, cols, rows);
    const ramp = PAPER_PALETTE.factions[faction];
    const palette = [ramp[1], ramp[2], PAPER_PALETTE.cream, PAPER_PALETTE.kraft];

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
      const hz = (((i * 0.38196601125 + 0.17) % 1)) - 0.5;
      const phase = (i * 0.273) % 1;
      if (isSmogOrAsh) {
        const driftX = ((this.weatherTime * 0.45 + phase * 6) % spanW) - spanW * 0.5;
        const x = ((hx * spanW + driftX + spanW * 1.5) % spanW) - spanW * 0.5;
        const z = hz * spanD + Math.sin(this.weatherTime * 0.9 + i) * 0.22;
        const y = 0.55 + ((i % 7) * 0.22) + Math.sin(this.weatherTime * 1.4 + i * 0.7) * 0.12;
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

  public update(dt: number): void {
    for (const hop of this.hops.values()) {
      hop.elapsed += dt;
    }
    for (const r of this.recoils.values()) {
      r.elapsed += dt;
    }

    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]!;
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        this.group.remove(p.mesh);
        p.material.dispose();
        this.puffs.splice(i, 1);
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const sc = 0.65 + t * 1.15;
      p.mesh.scale.set(sc, sc, 1);
      p.material.opacity = Math.max(0, 0.92 * (1 - t));
    }

    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const s = this.confetti[i]!;
      s.age += dt;
      const t = s.age / s.life;
      if (t >= 1) {
        this.group.remove(s.mesh);
        s.material.dispose();
        this.confetti.splice(i, 1);
        continue;
      }
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y = Math.max(0.02, s.mesh.position.y + (s.vy - 3.6 * s.age) * dt);
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += s.spinX * dt;
      s.mesh.rotation.y += s.spinY * dt;
      s.mesh.rotation.z += s.spinZ * dt;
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
    this.puffs.length = 0;
    this.confetti.length = 0;
    this.hops.clear();
    this.recoils.clear();
    if (this.weatherMesh) {
      this.weatherMesh.visible = false;
      this.weatherMesh.count = 0;
    }
    this.weatherKind = 'clear';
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
    this.puffGeo.dispose();
    this.shardGeo.dispose();
    this.rainGeo.dispose();
    this.fleckGeo.dispose();
  }
}

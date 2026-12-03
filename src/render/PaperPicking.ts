import * as THREE from 'three';
import { getBossPartCoords, getHexNeighbors } from '../core/pathfinding';
import type { Coord, GameState, TerrainId } from '../core/types';
import type { UiSelectionState } from '../ui/interaction';
import {
  HEX_SLAB_HEIGHT,
  getBoardWorldBounds,
  hexToWorld,
  sampleMildBookArchY,
  worldToHex
} from './hexGeometry';

export type PickModeHint = UiSelectionState['mode'];

export interface UnitPickQuad {
  readonly coord: Coord;
  readonly center: THREE.Vector3;
  readonly right: THREE.Vector3;
  readonly up: THREE.Vector3;
  readonly halfWidth: number;
  readonly height: number;
  readonly maskHex: string;
  readonly isAirborne: boolean;
}

export interface UnitPickTarget3D {
  readonly coord: Coord;
  readonly object: THREE.Object3D;
  readonly isAirborne: boolean;
  readonly isTallTarget?: boolean;
  readonly worldCenter?: THREE.Vector3;
  readonly boundingRadius?: number;
}

export interface PaperPickContext {
  readonly cols: number;
  readonly rows: number;
  readonly modeHint: PickModeHint;
  readonly validTargetKeys?: ReadonlySet<string>;
  readonly unitQuads?: readonly UnitPickQuad[];
  readonly unitTargets3D?: readonly UnitPickTarget3D[];
}

const SLAB_TOP_Y = HEX_SLAB_HEIGHT + 0.018;
const BASE_GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), -SLAB_TOP_Y);
const pickRaycaster = new THREE.Raycaster();
const scratchGroundHit = new THREE.Vector3();
const scratchRefinedHit = new THREE.Vector3();
const scratchPlaneNormal = new THREE.Vector3(0, 1, 0);
const scratchArchedPlane = new THREE.Plane(scratchPlaneNormal, -SLAB_TOP_Y);

/**
 * 采样 Python 管线导出的 64×64 二值透明位图（行优先，y=0 在图片顶部）。
 */
export function sampleAlphaMask64(maskHex: string, u: number, v: number): boolean {
  if (u < 0 || u > 1 || v < 0 || v > 1 || maskHex.length < 1024) {
    return false;
  }
  const px = Math.min(63, Math.max(0, Math.floor(u * 64)));
  const py = Math.min(63, Math.max(0, Math.floor(v * 64)));
  const bitIdx = py * 64 + px;
  const char = maskHex[bitIdx >> 2];
  if (!char) {
    return false;
  }
  const nibble = parseInt(char, 16);
  if (Number.isNaN(nibble)) {
    return false;
  }
  const shift = 3 - (bitIdx & 3);
  return ((nibble >> shift) & 1) === 1;
}

export function isTallOccluderTerrain(terrain: TerrainId): boolean {
  return (
    terrain === 'mountain' ||
    terrain === 'forest' ||
    terrain === 'city' ||
    terrain === 'factory' ||
    terrain === 'airport' ||
    terrain === 'hq' ||
    terrain === 'com_tower' ||
    terrain === 'pipe_wall' ||
    terrain === 'pipe_seam'
  );
}

/**
 * Dual-South Cardstock Peek：检测任意未搭载单位正南侧 SW / SE（ny === unit.pos.y + 1）的高大地形并触发 52% 无重影半透窥视。
 */
export function computePeekBuildingCoords(
  state: GameState,
  pendingOverride?: { readonly unitId: string; readonly pos: Coord } | null
): ReadonlySet<string> {
  const peek = new Set<string>();
  for (const unit of state.units) {
    if (unit.loadedInId) {
      continue;
    }
    const pos =
      pendingOverride && pendingOverride.unitId === unit.id ? pendingOverride.pos : unit.pos;
    for (const n of getHexNeighbors(pos, state.width, state.height)) {
      if (n.y !== pos.y + 1) {
        continue;
      }
      const frontTile = state.tiles[n.y]?.[n.x];
      if (frontTile && isTallOccluderTerrain(frontTile.terrain)) {
        peek.add(`${n.x},${n.y}`);
      }
    }
  }
  if (state.boss) {
    for (const part of state.boss.parts) {
      if (part.hp <= 0) continue;
      for (const pc of getBossPartCoords(state.boss.railRow, part)) {
        for (const n of getHexNeighbors(pc, state.width, state.height)) {
          if (n.y !== pc.y + 1) continue;
          const frontTile = state.tiles[n.y]?.[n.x];
          if (frontTile && isTallOccluderTerrain(frontTile.terrain)) {
            peek.add(`${n.x},${n.y}`);
          }
        }
      }
    }
  }
  return peek;
}

interface UnitPickHit {
  readonly coord: Coord;
  readonly isAirborne: boolean;
  readonly distSq: number;
  readonly v?: number;
}

function intersectUnitQuadAlpha(ray: THREE.Ray, q: UnitPickQuad): UnitPickHit | null {
  const normal = new THREE.Vector3().crossVectors(q.right, q.up);
  if (normal.lengthSq() < 1e-8) {
    return null;
  }
  normal.normalize();
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, q.center);
  const hit = new THREE.Vector3();
  if (!ray.intersectPlane(plane, hit)) {
    plane.negate();
    if (!ray.intersectPlane(plane, hit)) {
      return null;
    }
  }
  const delta = hit.clone().sub(q.center);
  const localX = delta.dot(q.right);
  const localY = delta.dot(q.up);
  if (Math.abs(localX) > q.halfWidth || localY < 0 || localY > q.height) {
    return null;
  }
  const u = localX / (2 * q.halfWidth) + 0.5;
  const v = 1 - localY / q.height;
  if (!sampleAlphaMask64(q.maskHex, u, v)) {
    return null;
  }
  return {
    coord: q.coord,
    isAirborne: q.isAirborne,
    distSq: ray.origin.distanceToSquared(hit),
    v
  };
}

function intersectUnit3DMesh(ray: THREE.Ray, target: UnitPickTarget3D): UnitPickHit | null {
  if (target.worldCenter) {
    const r = target.boundingRadius ?? (target.isAirborne ? 0.75 : 0.62);
    if (ray.distanceSqToPoint(target.worldCenter) > r * r) {
      return null;
    }
  }
  pickRaycaster.set(ray.origin, ray.direction);
  const hits = pickRaycaster.intersectObject(target.object, true);
  if (hits.length === 0) {
    return null;
  }
  const first = hits[0]!;
  return {
    coord: target.coord,
    isAirborne: target.isAirborne,
    distSq: first.distance * first.distance
  };
}

function isCommandMode(mode: PickModeHint): boolean {
  return (
    mode === 'unit_selected' ||
    mode === 'action_menu' ||
    mode === 'aiming' ||
    mode === 'quick_aim_confirm' ||
    mode === 'drop_select'
  );
}

/**
 * 三层防遮挡尖顶六角精确拾取：
 * Layer A（指令执行态）：锁定书拱六角地面交点反算 `worldToHex`，仅当命中悬空可攻 `GUN` 且地面非合法候选格时例外；
 * Layer B（待命态）：建筑不设高位碰撞盒，直接对 3D 单位网格（及 Alpha 兜底）射线拾取，叠加后排核心足迹保护（localDist <= 0.34）。
 */
export function pickPaperGrid(ray: THREE.Ray, ctx: PaperPickContext): Coord | null {
  const groundHit = scratchGroundHit;
  let hasGround = ray.intersectPlane(BASE_GROUND_PLANE, groundHit) !== null;
  if (hasGround) {
    const bounds = getBoardWorldBounds(ctx.cols, ctx.rows);
    const spreadHalfW = bounds.width * 0.5 + 0.48;
    const archY = sampleMildBookArchY(groundHit.x, spreadHalfW) + SLAB_TOP_Y;
    scratchArchedPlane.constant = -archY;
    if (ray.intersectPlane(scratchArchedPlane, scratchRefinedHit)) {
      groundHit.copy(scratchRefinedHit);
    }
  }

  const groundCoord = hasGround ? worldToHex(groundHit.x, groundHit.z, ctx.cols, ctx.rows) : null;
  const targets3D = ctx.unitTargets3D ?? [];
  const quads = ctx.unitQuads ?? [];

  if (isCommandMode(ctx.modeHint)) {
    if (groundCoord && ctx.validTargetKeys?.has(`${groundCoord.x},${groundCoord.y}`)) {
      return groundCoord;
    }
    let bestGun: UnitPickHit | null = null;
    for (const t of targets3D) {
      if (!t.isAirborne && !t.isTallTarget) continue;
      if (!ctx.validTargetKeys?.has(`${t.coord.x},${t.coord.y}`)) continue;
      const hit = intersectUnit3DMesh(ray, t);
      if (hit && (!bestGun || hit.distSq < bestGun.distSq)) {
        bestGun = hit;
      }
    }
    for (const q of quads) {
      if (!q.isAirborne) continue;
      if (!ctx.validTargetKeys?.has(`${q.coord.x},${q.coord.y}`)) continue;
      const hit = intersectUnitQuadAlpha(ray, q);
      if (hit && (!bestGun || hit.distSq < bestGun.distSq)) {
        bestGun = hit;
      }
    }
    if (bestGun) {
      return bestGun.coord;
    }
    return groundCoord;
  }

  // Layer B: 待命态真实 3D 单位网格拾取 + 后排六角核心足迹保护（localDist <= 0.34）
  const hits: UnitPickHit[] = [];
  for (const t of targets3D) {
    const hit = intersectUnit3DMesh(ray, t);
    if (hit) hits.push(hit);
  }
  for (const q of quads) {
    const hit = intersectUnitQuadAlpha(ray, q);
    if (hit) hits.push(hit);
  }
  hits.sort((a, b) => a.distSq - b.distSq);
  const nearest = hits[0] ?? null;

  if (groundCoord && hasGround) {
    const centerWorld = hexToWorld(groundCoord.x, groundCoord.y, ctx.cols, ctx.rows);
    const localDist = Math.hypot(groundHit.x - centerWorld.wx, groundHit.z - centerWorld.wz);
    if (localDist <= 0.34) {
      const hasGroundUnit =
        targets3D.some(
          (t) => !t.isAirborne && t.coord.x === groundCoord.x && t.coord.y === groundCoord.y
        ) ||
        quads.some(
          (q) => !q.isAirborne && q.coord.x === groundCoord.x && q.coord.y === groundCoord.y
        );
      if (hasGroundUnit) {
        if (!nearest) {
          return groundCoord;
        }
        if (nearest.coord.x === groundCoord.x && nearest.coord.y === groundCoord.y) {
          return groundCoord;
        }
        if (nearest.coord.y > groundCoord.y && (nearest.v === undefined || nearest.v < 0.28)) {
          return groundCoord;
        }
      }
    }
  }

  return nearest ? nearest.coord : groundCoord;
}

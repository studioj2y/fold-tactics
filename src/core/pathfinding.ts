import { CO_DEFS } from '../data/cos';
import { getBaseDamage } from '../data/damage';
import { TERRAIN_DEFS } from '../data/terrain';
import { UNIT_DEFS } from '../data/units';
import {
  doesCoGrantZocImmunity,
  getEffectiveTerrainMoveCost,
  getEffectiveUnitMove,
  getEffectiveUnitRange
} from './coRules';
import type {
  CoId,
  Coord,
  GameState,
  RailBossPartState,
  RailBossState,
  UnitState
} from './types';

const EVEN_ROW_HEX_DELTAS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [0, -1],
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, 1]
];

const ODD_ROW_HEX_DELTAS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [0, 1],
  [1, 1]
];

export type ReachableStopKind = 'empty' | 'self' | 'join' | 'load';

export interface ReachableTile {
  readonly pos: Coord;
  readonly cost: number;
  readonly steps: number;
  readonly path: readonly Coord[];
  readonly stopKind: ReachableStopKind;
}

export function coordKey(c: Coord): string {
  return `${c.x},${c.y}`;
}

export function sameCoord(a: Coord, b: Coord): boolean {
  return a.x === b.x && a.y === b.y;
}

/**
 * Odd-R（奇行向东错开半格）偏移坐标转尖顶六角轴向坐标 (q, r)。
 */
export function offsetToAxial(c: Coord): { readonly q: number; readonly r: number } {
  const q = c.x - ((c.y - (c.y & 1)) >> 1);
  return { q: q === 0 ? 0 : q, r: c.y === 0 ? 0 : c.y };
}

/**
 * 尖顶六角轴向坐标 (q, r) 转 Odd-R 偏移坐标。
 */
export function axialToOffset(q: number, r: number): Coord {
  const x = q + ((r - (r & 1)) >> 1);
  return { x: x === 0 ? 0 : x, y: r === 0 ? 0 : r };
}

/**
 * 尖顶六角格标准立方/轴向最短步距。
 */
export function hexDistance(a: Coord, b: Coord): number {
  const ax = offsetToAxial(a);
  const bx = offsetToAxial(b);
  const dq = ax.q - bx.q;
  const dr = ax.r - bx.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/**
 * 返回按 [E, NE, NW, W, SW, SE] 顺序排列的越界过滤后六角邻格列表。
 */
export function getHexNeighbors(c: Coord, width: number, height: number): Coord[] {
  if (c.x < 0 || c.x >= width || c.y < 0 || c.y >= height) {
    return [];
  }
  const deltas = (c.y & 1) !== 0 ? ODD_ROW_HEX_DELTAS : EVEN_ROW_HEX_DELTAS;
  const neighbors: Coord[] = [];
  for (const [dx, dy] of deltas) {
    const nx = c.x + dx;
    const ny = c.y + dy;
    if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
      neighbors.push({ x: nx, y: ny });
    }
  }
  return neighbors;
}

export function inBounds(state: GameState, c: Coord): boolean {
  return c.x >= 0 && c.x < state.width && c.y >= 0 && c.y < state.height;
}

/** 查询站在棋盘表面（未搭载在补给车内）的单位 */
export function getUnitAt(state: GameState, c: Coord): UnitState | undefined {
  return state.units.find(
    (u) => !u.loadedInId && u.pos.x === c.x && u.pos.y === c.y
  );
}

/** 返回铁道 Boss 单节双格车厢占据的 [西格, 东格] 坐标 */
export function getBossPartCoords(
  railRow: number,
  part: Pick<RailBossPartState, 'headX'>
): readonly [Coord, Coord] {
  return [
    { x: part.headX, y: railRow },
    { x: part.headX + 1, y: railRow }
  ];
}

/** 返回当前铁道 Boss 全部占据的六角格键集合（含已击毁残骸车厢） */
export function getBossOccupiedKeys(boss: RailBossState | null): Set<string> {
  const keys = new Set<string>();
  if (!boss) {
    return keys;
  }
  for (const part of boss.parts) {
    for (const c of getBossPartCoords(boss.railRow, part)) {
      keys.add(coordKey(c));
    }
  }
  return keys;
}

/** 查询指定坐标是否属于铁道 Boss 车厢（不限存活状态） */
export function getBossPartAt(
  state: Pick<GameState, 'boss'>,
  c: Coord
): RailBossPartState | null {
  const boss = state.boss;
  if (!boss || c.y !== boss.railRow) {
    return null;
  }
  for (const part of boss.parts) {
    if (c.x === part.headX || c.x === part.headX + 1) {
      return part;
    }
  }
  return null;
}

/** 列出当前已锁定的 7 格梅花阵轰炸预警坐标（越界自动裁剪） */
export function getBossTelegraphCoords(
  state: Pick<GameState, 'boss' | 'width' | 'height'>
): Coord[] {
  const center = state.boss?.telegraphCenter;
  if (!center) {
    return [];
  }
  const coords: Coord[] = [];
  if (center.x >= 0 && center.x < state.width && center.y >= 0 && center.y < state.height) {
    coords.push(center);
  }
  for (const n of getHexNeighbors(center, state.width, state.height)) {
    coords.push(n);
  }
  return coords;
}

/**
 * 判断单位是否对其相邻 6 个六角格产生硬控制区（纯兵种固定规则，与 HP 无关）。
 */
export function unitExertsZoc(unit: Pick<UnitState, 'type' | 'isCoVehicle'>): boolean {
  if (unit.isCoVehicle) {
    const bench = CO_DEFS[unit.isCoVehicle].vehicleBenchmark;
    return UNIT_DEFS[bench].exertsZoc;
  }
  return UNIT_DEFS[unit.type].exertsZoc;
}

/**
 * 判定单位移动时是否无视敌方 ZOC（AIR 单位、罗宾主席全军、赛琳主席时的 HOVER 或显式豁免）。
 */
export function doesUnitIgnoreZoc(
  state: GameState,
  unit: UnitState,
  ignoreZocOverride = false
): boolean {
  if (ignoreZocOverride) {
    return true;
  }
  const effectiveType = unit.isCoVehicle ? CO_DEFS[unit.isCoVehicle].vehicleBenchmark : unit.type;
  const moveType = UNIT_DEFS[effectiveType].moveType;
  if (moveType === 'AIR') {
    return true;
  }
  return doesCoGrantZocImmunity(state, unit);
}

/**
 * 计算对 movingOwner 生效的敌方 ZOC 六角格集合（友军站位不抵消敌方 ZOC）。
 */
export function computeEnemyZocKeys(state: GameState, movingOwner: number): Set<string> {
  const keys = new Set<string>();
  for (const u of state.units) {
    if (u.loadedInId || u.owner === movingOwner || !unitExertsZoc(u)) {
      continue;
    }
    for (const n of getHexNeighbors(u.pos, state.width, state.height)) {
      keys.add(coordKey(n));
    }
  }
  return keys;
}

function classifyStop(unit: UnitState, occupant: UnitState | undefined): ReachableStopKind | null {
  if (!occupant) {
    return 'empty';
  }
  if (occupant.id === unit.id) {
    return 'self';
  }
  if (occupant.owner !== unit.owner) {
    return null;
  }

  // 同型合流：双方至少一方不满血、均非座驾、均无搭载
  if (
    occupant.type === unit.type &&
    (occupant.hp < 100 || unit.hp < 100) &&
    !occupant.isCoVehicle &&
    !unit.isCoVehicle &&
    occupant.cargoIds.length === 0 &&
    unit.cargoIds.length === 0
  ) {
    return 'join';
  }

  // 搭载进入补给车
  const occDef = UNIT_DEFS[occupant.type];
  if (
    !unit.isCoVehicle &&
    occDef.carryCapacity > occupant.cargoIds.length &&
    occDef.carryMoveTypes.includes(UNIT_DEFS[unit.type].moveType)
  ) {
    return 'load';
  }

  return null;
}

/**
 * 基于六角 Dijkstra 计算单位所有合法停靠格及最省移动力路径（含踏入敌方 ZOC 即停步规则）。
 */
export function getReachableTiles(
  state: GameState,
  unitId: string,
  ignoreZocOverride = false
): ReadonlyMap<string, ReachableTile> {
  const unit = state.units.find((u) => u.id === unitId && !u.loadedInId);
  if (!unit) {
    return new Map();
  }

  const def = UNIT_DEFS[unit.type];
  const maxMove = getEffectiveUnitMove(state, unit);
  const maxFuel = unit.fuel;
  const ignoresZoc = doesUnitIgnoreZoc(state, unit, ignoreZocOverride);
  const enemyZocSet = ignoresZoc ? null : computeEnemyZocKeys(state, unit.owner);
  const bossOccupied = getBossOccupiedKeys(state.boss);

  const total = state.width * state.height;
  const bestCost = new Array<number>(total).fill(Infinity);
  const bestSteps = new Array<number>(total).fill(Infinity);
  const prevIdx = new Array<number>(total).fill(-1);
  const queue: number[] = [];

  const startIdx = unit.pos.y * state.width + unit.pos.x;
  bestCost[startIdx] = 0;
  bestSteps[startIdx] = 0;
  queue.push(startIdx);

  while (queue.length > 0) {
    let pick = 0;
    let pickCost = bestCost[queue[0]!] ?? Infinity;
    for (let i = 1; i < queue.length; i++) {
      const candidateIdx = queue[i]!;
      const cCost = bestCost[candidateIdx] ?? Infinity;
      if (cCost < pickCost) {
        pickCost = cCost;
        pick = i;
      }
    }

    const curIdx = queue.splice(pick, 1)[0]!;
    const cx = curIdx % state.width;
    const cy = Math.floor(curIdx / state.width);
    const curCost = bestCost[curIdx] ?? Infinity;
    const curSteps = bestSteps[curIdx] ?? Infinity;

    for (const neighbor of getHexNeighbors({ x: cx, y: cy }, state.width, state.height)) {
      const nx = neighbor.x;
      const ny = neighbor.y;
      const tile = state.tiles[ny]?.[nx];
      if (!tile) {
        continue;
      }
      if (def.noDrawbridge && tile.terrain === 'drawbridge') {
        continue;
      }

      const moveCost = getEffectiveTerrainMoveCost(state, unit, tile.terrain);
      if (moveCost === null) {
        continue;
      }

      const occupant = getUnitAt(state, neighbor);
      if (occupant && occupant.owner !== unit.owner) {
        continue;
      }
      if (bossOccupied.has(coordKey(neighbor)) && def.moveType !== 'AIR') {
        continue;
      }

      const nextCost = curCost + moveCost;
      const nextSteps = curSteps + 1;
      if (nextCost > maxMove || nextSteps > maxFuel) {
        continue;
      }

      const nextIdx = ny * state.width + nx;
      const oldCost = bestCost[nextIdx] ?? Infinity;
      const oldSteps = bestSteps[nextIdx] ?? Infinity;
      if (nextCost < oldCost || (nextCost === oldCost && nextSteps < oldSteps)) {
        bestCost[nextIdx] = nextCost;
        bestSteps[nextIdx] = nextSteps;
        prevIdx[nextIdx] = curIdx;
        // 踏入敌方 ZOC 格允许停靠（攻击/占领/合流/搭载），但禁止继续向外扩展
        if (!enemyZocSet || !enemyZocSet.has(coordKey(neighbor))) {
          queue.push(nextIdx);
        }
      }
    }
  }

  const out = new Map<string, ReachableTile>();
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const idx = y * state.width + x;
      const cost = bestCost[idx] ?? Infinity;
      const steps = bestSteps[idx] ?? Infinity;
      if (!Number.isFinite(cost)) {
        continue;
      }

      const pos: Coord = { x, y };
      if (bossOccupied.has(coordKey(pos))) {
        continue;
      }
      const occupant = getUnitAt(state, pos);
      const stopKind = classifyStop(unit, occupant);
      if (!stopKind) {
        continue;
      }

      const path: Coord[] = [];
      let cursor = idx;
      while (cursor !== -1) {
        path.push({ x: cursor % state.width, y: Math.floor(cursor / state.width) });
        cursor = prevIdx[cursor] ?? -1;
      }
      path.reverse();

      out.set(coordKey(pos), {
        pos,
        cost,
        steps,
        path,
        stopKind
      });
    }
  }

  return out;
}

/**
 * 列出单位处于 fromPos 时可攻击的敌方单位与可摧毁管线接缝坐标（六角距离）。
 */
export function getAttackableTargets(
  state: GameState,
  unitId: string,
  fromPos: Coord,
  moved: boolean
): readonly Coord[] {
  const unit = state.units.find((u) => u.id === unitId && !u.loadedInId);
  if (!unit) {
    return [];
  }

  const def = UNIT_DEFS[unit.type];
  if (def.maxRange <= 0 || (def.isIndirect && moved)) {
    return [];
  }

  const { minRange, maxRange } = getEffectiveUnitRange(state, unit, fromPos);
  const hasPrimaryAmmo = def.maxAmmo === null || (unit.ammo ?? 0) > 0;
  const targets: Coord[] = [];

  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const c: Coord = { x, y };
      const dist = hexDistance(fromPos, c);
      if (dist < minRange || dist > maxRange) {
        continue;
      }

      const occupant = getUnitAt(state, c);
      if (occupant && occupant.owner !== unit.owner) {
        if (getBaseDamage(unit.type, occupant.type, hasPrimaryAmmo) !== null) {
          targets.push(c);
        }
        continue;
      }

      const tile = state.tiles[y]?.[x];
      if (tile?.terrain === 'pipe_seam' && (tile.seamHp ?? 0) > 0) {
        // 管线接缝按巨像（LEV）护甲列检索基础伤害（GDD §7.4）
        if (getBaseDamage(unit.type, 'LEV', hasPrimaryAmmo) !== null) {
          targets.push(c);
        }
        continue;
      }

      const bossPart = getBossPartAt(state, c);
      if (bossPart && bossPart.hp > 0 && state.boss && state.boss.owner !== unit.owner) {
        if (getBaseDamage(unit.type, 'LEV', hasPrimaryAmmo) !== null) {
          targets.push(c);
        }
      }
    }
  }

  return targets;
}

/**
 * 列出棋盘上存活诺亚（3 格风暴）与灰烬男爵（2 格煤烟）座驾的光环边界六角格，供渲染虚线圆环提示。
 */
export function getBoardAuraHexes(
  state: GameState
): ReadonlyArray<{ readonly coord: Coord; readonly coId: CoId; readonly owner: number }> {
  const out: Array<{ readonly coord: Coord; readonly coId: CoId; readonly owner: number }> = [];
  for (const u of state.units) {
    if (u.loadedInId) {
      continue;
    }
    const radius = u.isCoVehicle === 'noah' ? 3 : u.isCoVehicle === 'cinder' ? 2 : 0;
    if (radius <= 0 || !u.isCoVehicle) {
      continue;
    }
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const c: Coord = { x, y };
        if (hexDistance(u.pos, c) === radius) {
          out.push({ coord: c, coId: u.isCoVehicle, owner: u.owner });
        }
      }
    }
  }
  return out;
}

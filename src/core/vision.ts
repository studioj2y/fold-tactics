import { TERRAIN_DEFS } from '../data/terrain';
import { UNIT_DEFS } from '../data/units';
import {
  getActiveD2dCo,
  getActivePowerState,
  isCinderSmogProtected,
  isNoahStormProtected
} from './coRules';
import { coordKey, hexDistance } from './pathfinding';
import type { Coord, GameState, UnitState } from './types';

export interface VisionSnapshot {
  readonly fogActive: boolean;
  readonly visibleTileKeys: ReadonlySet<string>;
  readonly visibleUnitIds: ReadonlySet<string>;
}

/**
 * 战争迷雾开启判定：规则显式启用，或酸雨/煤烟天气强制伴随迷雾（GDD §3.5~3.6）。
 */
export function isEffectiveFogActive(state: Pick<GameState, 'fogEnabled' | 'weather'>): boolean {
  return state.fogEnabled || state.weather === 'acid_rain' || state.weather === 'smog';
}

/**
 * 计算单位在当前站位、地形高程、CO 与天气下的有效视野半径（六角距离，下限 1）。
 */
export function getEffectiveUnitVision(
  state: GameState,
  unit: Pick<UnitState, 'type' | 'owner' | 'pos' | 'isCoVehicle'>
): number {
  const def = UNIT_DEFS[unit.type];
  let vision = def.vision;
  const tile = state.tiles[unit.pos.y]?.[unit.pos.x];

  // 步兵与外骨骼登高山地视野 +2
  if (
    tile &&
    TERRAIN_DEFS[tile.terrain].infantryVisionBonus &&
    (def.moveType === 'INF' || def.moveType === 'EXO')
  ) {
    vision += TERRAIN_DEFS[tile.terrain].infantryVisionBonus!;
  }

  // 罗宾林中狐侦察强化：座驾天生视野 +1，日常站立森林视野 +1，SCOP 全军视野 +1
  if (unit.isCoVehicle === 'robin') {
    vision += 1;
  } else if (getActiveD2dCo(state, unit.owner) === 'robin' && tile?.terrain === 'forest') {
    vision += 1;
  }

  const pwr = getActivePowerState(state, unit.owner);
  if (pwr?.coId === 'robin' && pwr.level === 'scop') {
    vision += 1;
  }

  // 煤烟天气全场视野 -1（灰烬男爵与诺亚免疫）
  if (state.weather === 'smog' && !isCinderSmogProtected(state, unit) && !isNoahStormProtected(state, unit)) {
    vision -= 1;
  }

  return Math.max(1, vision);
}

function collectDiscCoords(
  center: Coord,
  radius: number,
  width: number,
  height: number
): Coord[] {
  const out: Coord[] = [];
  const minX = Math.max(0, center.x - radius - 1);
  const maxX = Math.min(width - 1, center.x + radius + 1);
  const minY = Math.max(0, center.y - radius - 1);
  const maxY = Math.min(height - 1, center.y + radius + 1);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const c: Coord = { x, y };
      if (hexDistance(center, c) <= radius) {
        out.push(c);
      }
    }
  }
  return out;
}

function addDiscToSet(
  target: Set<string>,
  center: Coord,
  radius: number,
  width: number,
  height: number
): void {
  for (const c of collectDiscCoords(center, radius, width, height)) {
    target.add(coordKey(c));
  }
}

/**
 * 纯函数返回单位在指定位置（或当前格）下的有效视野六角格列表（含登高/森林等地形加成）。
 */
export function computeUnitVisionCoords(
  state: GameState,
  unit: Pick<UnitState, 'type' | 'owner' | 'pos' | 'isCoVehicle'>,
  posOverride?: Coord
): Coord[] {
  const effectiveUnit = posOverride ? { ...unit, pos: posOverride } : unit;
  const radius = getEffectiveUnitVision(state, effectiveUnit);
  return collectDiscCoords(effectiveUnit.pos, radius, state.width, state.height);
}

/**
 * 纯函数返回己方建筑（电塔半径 3、常规建筑半径 1）所提供的视野六角格列表。
 */
export function computeBuildingVisionCoords(state: GameState, coord: Coord): Coord[] {
  const tile = state.tiles[coord.y]?.[coord.x];
  const radius =
    tile?.terrain === 'com_tower'
      ? TERRAIN_DEFS.com_tower.comTowerVision ?? 3
      : 1;
  return collectDiscCoords(coord, radius, state.width, state.height);
}

/**
 * 差分计算目标视野格中尚处于当前迷雾暗区的六角格（供探路新开视野预标）。
 */
export function computeNewlyRevealedFogCoords(
  visionCoordsAtDest: ReadonlyArray<Coord>,
  visibleTileKeys: ReadonlySet<string>
): Coord[] {
  return visionCoordsAtDest.filter((c) => !visibleTileKeys.has(coordKey(c)));
}

/**
 * 纯函数计算指定视角的战争迷雾可见六角格与可见单位集合（GDD §3.5）。
 */
export function computeVisionState(
  state: GameState,
  viewerOwner = state.activePlayer
): VisionSnapshot {
  const visibleTileKeys = new Set<string>();
  const visibleUnitIds = new Set<string>();

  if (!isEffectiveFogActive(state)) {
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        visibleTileKeys.add(`${x},${y}`);
      }
    }
    for (const u of state.units) {
      if (!u.loadedInId) {
        visibleUnitIds.add(u.id);
      }
    }
    return { fogActive: false, visibleTileKeys, visibleUnitIds };
  }

  // 1. 己方建筑点亮：常规建筑周围 1 格，增幅电塔周围 3 格
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const tile = state.tiles[y]?.[x];
      if (!tile || tile.owner !== viewerOwner) continue;
      const radius =
        tile.terrain === 'com_tower'
          ? TERRAIN_DEFS.com_tower.comTowerVision ?? 3
          : 1;
      addDiscToSet(visibleTileKeys, { x, y }, radius, state.width, state.height);
    }
  }

  // 2. 己方地面与空中单位点亮各自视野圆盘
  const viewerSurfaceUnits = state.units.filter(
    (u) => u.owner === viewerOwner && !u.loadedInId
  );
  for (const u of viewerSurfaceUnits) {
    const r = getEffectiveUnitVision(state, u);
    addDiscToSet(visibleTileKeys, u.pos, r, state.width, state.height);
  }

  // 3. 罗宾 SCOP「百狐夜行」当回合直接点亮并透视全图森林中的敌军伏兵
  const pwr = getActivePowerState(state, viewerOwner);
  const pierceForest = pwr?.coId === 'robin' && pwr.level === 'scop';

  // 4. 筛选可见单位（己方全员可见；敌方需落于亮格且非森林未贴邻隐蔽）
  for (const u of state.units) {
    if (u.owner === viewerOwner) {
      visibleUnitIds.add(u.id);
      continue;
    }
    if (u.loadedInId) {
      continue;
    }
    const tile = state.tiles[u.pos.y]?.[u.pos.x];
    const inForest = Boolean(tile && TERRAIN_DEFS[tile.terrain].forestConcealment);
    const isGround = UNIT_DEFS[u.type].moveType !== 'AIR';

    if (pierceForest && inForest) {
      visibleTileKeys.add(coordKey(u.pos));
      visibleUnitIds.add(u.id);
      continue;
    }

    if (!visibleTileKeys.has(coordKey(u.pos))) {
      continue;
    }

    if (inForest && isGround) {
      const adjacentAlly = viewerSurfaceUnits.some((ally) => hexDistance(ally.pos, u.pos) === 1);
      if (!adjacentAlly) {
        continue;
      }
    }

    visibleUnitIds.add(u.id);
  }

  return {
    fogActive: true,
    visibleTileKeys,
    visibleUnitIds
  };
}

/**
 * 按指定视角对 GameState 执行零泄漏迷雾脱敏（隐藏不可见敌军与敌运输车乘员明细）。
 */
export function maskStateForViewer(
  state: GameState,
  viewerOwner = state.activePlayer
): GameState {
  if (!isEffectiveFogActive(state)) {
    return state;
  }
  const snap = computeVisionState(state, viewerOwner);
  const maskedUnits = state.units
    .filter((u) => u.owner === viewerOwner || (!u.loadedInId && snap.visibleUnitIds.has(u.id)))
    .map((u) =>
      u.owner !== viewerOwner && u.cargoIds.length > 0 ? { ...u, cargoIds: [] } : u
    );

  return {
    ...state,
    units: maskedUnits
  };
}

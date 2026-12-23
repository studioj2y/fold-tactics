import { PRIMARY_DAMAGE_TABLE, SECONDARY_DAMAGE_TABLE } from '../data/damage';
import { getEffectiveUnitRange } from './coRules';
import { coordKey, getReachableTiles, hexDistance } from './pathfinding';
import type { Coord, GameState, UnitState, UnitTypeId } from './types';
import { maskStateForViewer } from './vision';

export interface DangerZoneResult {
  readonly allCoords: readonly Coord[];
  readonly keySet: ReadonlySet<string>;
  readonly unitCount: number;
}

function unitHasAnyWeapon(unit: Pick<UnitState, 'type' | 'ammo'>): boolean {
  const primary = PRIMARY_DAMAGE_TABLE[unit.type];
  if (unit.ammo === null || unit.ammo > 0) {
    for (const val of Object.values(primary)) {
      if (val !== null && val > 0) return true;
    }
  }
  const secondary = SECONDARY_DAMAGE_TABLE[unit.type as UnitTypeId];
  if (secondary) {
    for (const val of Object.values(secondary)) {
      if (val !== null && val > 0) return true;
    }
  }
  return false;
}

/**
 * 纯函数计算指定视角下可见敌军的威胁攻击范围（Danger Zone）。
 * - 严格先经 `maskStateForViewer` 过滤，绝不泄露战争迷雾中隐藏的敌军；
 * - 直射单位（minRange <= 1）按“先移动至合法停靠格再攻击”计算并集；
 * - 曲射远程单位（minRange > 1）遵循不可移动后开火规则，仅从当前站位计算射程环。
 */
export function computeEnemyDangerZone(
  state: GameState,
  viewerPlayer: number,
  focusUnitId: string | null = null
): DangerZoneResult {
  const masked = maskStateForViewer(state, viewerPlayer);
  const keySet = new Set<string>();
  const allCoords: Coord[] = [];
  let unitCount = 0;

  for (const unit of masked.units) {
    if (unit.loadedInId || unit.owner === viewerPlayer) {
      continue;
    }
    if (focusUnitId && unit.id !== focusUnitId) {
      continue;
    }
    if (!unitHasAnyWeapon(unit)) {
      continue;
    }

    const baseRange = getEffectiveUnitRange(masked, unit, unit.pos);
    if (baseRange.maxRange <= 0) {
      continue;
    }

    unitCount += 1;
    const origins: Coord[] = [];
    if (baseRange.minRange > 1) {
      origins.push(unit.pos);
    } else {
      const reachable = getReachableTiles(masked, unit.id);
      for (const tile of reachable.values()) {
        if (tile.stopKind === 'empty' || tile.stopKind === 'self') {
          origins.push(tile.pos);
        }
      }
      if (origins.length === 0) {
        origins.push(unit.pos);
      }
    }

    for (const origin of origins) {
      const range = getEffectiveUnitRange(masked, unit, origin);
      if (range.maxRange <= 0) continue;
      const minX = Math.max(0, origin.x - range.maxRange - 1);
      const maxX = Math.min(masked.width - 1, origin.x + range.maxRange + 1);
      const minY = Math.max(0, origin.y - range.maxRange - 1);
      const maxY = Math.min(masked.height - 1, origin.y + range.maxRange + 1);
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const target: Coord = { x, y };
          const d = hexDistance(origin, target);
          if (d >= range.minRange && d <= range.maxRange) {
            const k = coordKey(target);
            if (!keySet.has(k)) {
              keySet.add(k);
              allCoords.push(target);
            }
          }
        }
      }
    }
  }

  return { allCoords, keySet, unitCount };
}

import {
  canActivatePowerNow,
  computeEnemyZocKeys,
  coordKey,
  getActionableBuildingCoords,
  getAvailableUnitActions,
  getBossOccupiedKeys,
  getBossPartCoords,
  getBossTelegraphCoords,
  getEffectiveTerrainMoveCost,
  getEffectiveTileBuildMoveTypes,
  getEffectiveUnitBuildCost,
  getEffectiveUnitRange,
  getHexNeighbors,
  getPlayerCoHangarStatuses,
  getPowerAvailability,
  getReachableTiles,
  getUnitAt,
  hexDistance,
  isEffectiveFogActive,
  maskStateForViewer,
  previewCombatForecast,
  sameCoord,
  unitExertsZoc,
  visualHp
} from '../core';
import type {
  Command,
  Coord,
  DifficultyId,
  GameState,
  MoveType,
  TileState,
  UnitState,
  UnitTypeId
} from '../core/types';
import { TERRAIN_DEFS } from '../data/terrain';
import { UNIT_DEFS } from '../data/units';

export interface AiCommandOptions {
  readonly difficulty?: DifficultyId;
}

interface ScoredCommand {
  readonly command: Command;
  readonly score: number;
}

interface ThreatCell {
  readonly directThreat: number;
  readonly indirectThreat: number;
  readonly threatCount: number;
}

interface AiProfile {
  readonly difficulty: DifficultyId;
  readonly useThreatHeatmap: boolean;
  readonly threatAvoidWeight: number;
  readonly zocWallBonus: number;
  readonly coAssassinationBonus: number;
  readonly coSelfPreservationMult: number;
  readonly counterProduction: boolean;
  readonly retreatHpThreshold: number;
  readonly tradeLossTolerance: number;
}

function getAiProfile(difficulty: DifficultyId): AiProfile {
  if (difficulty === 'story') {
    return {
      difficulty,
      useThreatHeatmap: false,
      threatAvoidWeight: 0,
      zocWallBonus: 0,
      coAssassinationBonus: 1800,
      coSelfPreservationMult: 1.0,
      counterProduction: false,
      retreatHpThreshold: 25,
      tradeLossTolerance: -1400
    };
  }
  if (difficulty === 'commander') {
    return {
      difficulty,
      useThreatHeatmap: true,
      threatAvoidWeight: 1.25,
      zocWallBonus: 680,
      coAssassinationBonus: 6200,
      coSelfPreservationMult: 1.45,
      counterProduction: true,
      retreatHpThreshold: 45,
      tradeLossTolerance: -650
    };
  }
  return {
    difficulty: 'standard',
    useThreatHeatmap: true,
    threatAvoidWeight: 0.85,
    zocWallBonus: 380,
    coAssassinationBonus: 4200,
    coSelfPreservationMult: 1.25,
    counterProduction: true,
    retreatHpThreshold: 38,
    tradeLossTolerance: -900
  };
}

function getFacilityStrategicValue(tile: TileState | undefined): number {
  if (!tile) {
    return 0;
  }
  switch (tile.terrain) {
    case 'hq':
      return 25000;
    case 'factory':
    case 'airport':
      return 9500;
    case 'com_tower':
      return 7800;
    case 'city':
      return 5500;
    default:
      return 0;
  }
}

function getUnitStrategicValue(unit: UnitState): number {
  const base = unit.isCoVehicle ? 18500 : UNIT_DEFS[unit.type].cost;
  return Math.max(1000, base);
}

/**
 * 轻量确定性威胁热力图：估算敌方下回合可直接/间接覆盖各格的火力压力，供炮兵、残血单位与 CO 座驾避险。
 */
function computeThreatHeatmap(
  state: GameState,
  enemyUnits: readonly UnitState[]
): ReadonlyMap<string, ThreatCell> {
  const direct = new Map<string, number>();
  const indirect = new Map<string, number>();
  const counts = new Map<string, number>();

  for (const enemy of enemyUnits) {
    const def = UNIT_DEFS[enemy.type];
    if (def.maxAmmo === 0 && !def.hasSecondary) {
      continue;
    }
    const powerWeight = Math.max(1, Math.round((getUnitStrategicValue(enemy) / 3000) * (visualHp(enemy.hp) / 10)));
    if (def.isIndirect) {
      const range = getEffectiveUnitRange(state, enemy, enemy.pos);
      for (let y = 0; y < state.height; y++) {
        for (let x = 0; x < state.width; x++) {
          const d = hexDistance(enemy.pos, { x, y });
          if (d >= range.minRange && d <= range.maxRange) {
            const k = `${x},${y}`;
            indirect.set(k, (indirect.get(k) ?? 0) + powerWeight);
            counts.set(k, (counts.get(k) ?? 0) + 1);
          }
        }
      }
      continue;
    }

    // 直接火力单位：以移动力 + 1 为近似威胁半径（按地形高程粗过滤明显不可及距离，保持 O(E * R^2) 毫秒级）
    const approxReach = Math.min(8, def.move + 1);
    const minY = Math.max(0, enemy.pos.y - approxReach);
    const maxY = Math.min(state.height - 1, enemy.pos.y + approxReach);
    const minX = Math.max(0, enemy.pos.x - approxReach);
    const maxX = Math.min(state.width - 1, enemy.pos.x + approxReach);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const d = hexDistance(enemy.pos, { x, y });
        if (d <= approxReach) {
          const k = `${x},${y}`;
          const falloff = d <= 2 ? 1.2 : d <= 4 ? 1.0 : 0.7;
          direct.set(k, (direct.get(k) ?? 0) + powerWeight * falloff);
          counts.set(k, (counts.get(k) ?? 0) + 1);
        }
      }
    }
  }

  const out = new Map<string, ThreatCell>();
  for (const [k, cnt] of counts) {
    out.set(k, {
      directThreat: direct.get(k) ?? 0,
      indirectThreat: indirect.get(k) ?? 0,
      threatCount: cnt
    });
  }
  return out;
}

/**
 * 逆向多源六角 Dijkstra：计算棋盘每格走到 goals 最近目标的地形移动开销，确保陆军走公路过桥而非隔河空望。
 */
function computeTerrainDistMap(
  state: GameState,
  goals: readonly Coord[],
  moveType: MoveType,
  noDrawbridge: boolean,
  unit?: UnitState,
  allowSeamBreach = false
): ReadonlyMap<string, number> {
  const dist = new Map<string, number>();
  if (goals.length === 0) {
    return dist;
  }

  const bossOccupied =
    moveType === 'AIR' ? null : getBossOccupiedKeys(state.boss);

  const getStepCost = (tile: TileState): number | null => {
    if (allowSeamBreach && tile.terrain === 'pipe_seam' && (tile.seamHp ?? 0) > 0) {
      return 6;
    }
    return unit
      ? getEffectiveTerrainMoveCost(state, unit, tile.terrain)
      : TERRAIN_DEFS[tile.terrain].moveCost[moveType];
  };

  const queue: Array<{ readonly pos: Coord; readonly cost: number }> = [];
  for (const g of goals) {
    const k = coordKey(g);
    if (bossOccupied?.has(k)) {
      continue;
    }
    if (!dist.has(k)) {
      dist.set(k, 0);
      queue.push({ pos: g, cost: 0 });
    }
  }

  while (queue.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < queue.length; i++) {
      if (queue[i]!.cost < queue[bestIdx]!.cost) {
        bestIdx = i;
      }
    }
    const cur = queue[bestIdx]!;
    queue[bestIdx] = queue[queue.length - 1]!;
    queue.pop();

    const curKey = coordKey(cur.pos);
    if (cur.cost > (dist.get(curKey) ?? Infinity)) {
      continue;
    }

    const curTile = state.tiles[cur.pos.y]?.[cur.pos.x];
    if (!curTile) {
      continue;
    }
    if (noDrawbridge && curTile.terrain === 'drawbridge') {
      continue;
    }
    const enterCurCost = getStepCost(curTile);
    if (enterCurCost === null) {
      continue;
    }
    const stepOutCost = enterCurCost + (getUnitAt(state, cur.pos) ? 1.5 : 0);

    for (const nb of getHexNeighbors(cur.pos, state.width, state.height)) {
      const nbKey = coordKey(nb);
      if (bossOccupied?.has(nbKey)) {
        continue;
      }
      const nbTile = state.tiles[nb.y]?.[nb.x];
      if (!nbTile) {
        continue;
      }
      if (noDrawbridge && nbTile.terrain === 'drawbridge') {
        continue;
      }
      const enterNbCost = getStepCost(nbTile);
      if (enterNbCost === null) {
        continue;
      }
      const nextCost = cur.cost + stepOutCost;
      if (nextCost < (dist.get(nbKey) ?? Infinity)) {
        dist.set(nbKey, nextCost);
        queue.push({ pos: nb, cost: nextCost });
      }
    }
  }

  return dist;
}

function findOwnHqCoord(state: GameState, playerIndex: number): Coord | null {
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const tile = state.tiles[y]?.[x];
      if (tile?.terrain === 'hq' && tile.owner === playerIndex) {
        return { x, y };
      }
    }
  }
  return null;
}

function findRepairGoals(state: GameState, playerIndex: number, moveType: MoveType): Coord[] {
  const out: Coord[] = [];
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const tile = state.tiles[y]?.[x];
      if (!tile || tile.owner !== playerIndex) continue;
      if (tile.terrain === 'factory' || tile.terrain === 'airport') continue;
      if (!TERRAIN_DEFS[tile.terrain].repairMoveTypes.includes(moveType)) continue;
      const occ = getUnitAt(state, { x, y });
      if (occ && occ.owner === playerIndex) continue;
      out.push({ x, y });
    }
  }
  return out;
}

function scoreProductionPenalty(state: GameState, playerIndex: number, pos: Coord, unitHp: number): number {
  const tile = state.tiles[pos.y]?.[pos.x];
  if (!tile || tile.owner !== playerIndex) {
    return 0;
  }
  if (tile.terrain === 'factory' || tile.terrain === 'airport') {
    return unitHp <= 25 ? -900 : -3200;
  }
  if (tile.terrain === 'hq' && unitHp > 35 && state.day >= 2) {
    const p = state.players[playerIndex];
    if (p && p.freeSortiesUsed < 2) {
      return -2400;
    }
  }
  return 0;
}

function evaluateThreatExposurePenalty(
  unit: UnitState,
  dest: Coord,
  stars: number,
  threatMap: ReadonlyMap<string, ThreatCell>,
  profile: AiProfile
): number {
  if (!profile.useThreatHeatmap) {
    return 0;
  }
  const cell = threatMap.get(coordKey(dest));
  if (!cell) {
    return 0;
  }
  const def = UNIT_DEFS[unit.type];
  const totalThreat = cell.directThreat + cell.indirectThreat * 1.15;
  const coverRelief = Math.max(0.55, 1 - stars * 0.12);

  if (unit.isCoVehicle) {
    return -Math.round(totalThreat * 260 * coverRelief * profile.threatAvoidWeight * profile.coSelfPreservationMult);
  }
  if (def.isIndirect || unit.type === 'SUP') {
    return -Math.round((cell.directThreat * 380 + cell.indirectThreat * 180) * coverRelief * profile.threatAvoidWeight);
  }
  if (unit.hp <= profile.retreatHpThreshold) {
    return -Math.round(totalThreat * 290 * coverRelief * profile.threatAvoidWeight);
  }
  if (def.cost >= 12000 && cell.threatCount >= 3) {
    return -Math.round(totalThreat * 110 * coverRelief * profile.threatAvoidWeight);
  }
  return 0;
}

/**
 * 评估近战 ZOC 单位是否与另一友军 ZOC 形成「间隔 2 格编墙」，并在友方炮兵前方构筑防穿插屏障。
 */
function evaluateZocWallBonus(
  unit: UnitState,
  dest: Coord,
  friendlyZocHolders: readonly UnitState[],
  friendlyIndirects: readonly UnitState[],
  enemyUnits: readonly UnitState[],
  profile: AiProfile
): number {
  if (profile.zocWallBonus <= 0 || !unitExertsZoc(unit) || enemyUnits.length === 0) {
    return 0;
  }
  let bonus = 0;

  // 1. 与其他友军 ZOC 单位保持恰好 2 格的经典六角编墙间距（两座 ZOC 中间无通道）
  const formsTwoHexWall = friendlyZocHolders.some(
    (ally) => ally.id !== unit.id && hexDistance(dest, ally.pos) === 2
  );
  if (formsTwoHexWall) {
    bonus += profile.zocWallBonus;
  }

  // 2. 挡在己方火炮（HOW/KAT）与敌方主力之间（距火炮 1~2 格，且比火炮更靠近最近敌军）
  if (friendlyIndirects.length > 0) {
    let nearestEnemy = enemyUnits[0]!;
    let bestD = Infinity;
    for (const e of enemyUnits) {
      const d = hexDistance(dest, e.pos);
      if (d < bestD) {
        bestD = d;
        nearestEnemy = e;
      }
    }
    const screensArtillery = friendlyIndirects.some((art) => {
      const distToArt = hexDistance(dest, art.pos);
      if (distToArt < 1 || distToArt > 2) {
        return false;
      }
      return hexDistance(dest, nearestEnemy.pos) < hexDistance(art.pos, nearestEnemy.pos);
    });
    if (screensArtillery) {
      bonus += Math.round(profile.zocWallBonus * 0.9);
    }
  }

  return bonus;
}

function evaluateUnitBestCommand(
  state: GameState,
  unit: UnitState,
  playerIndex: number,
  ownHq: Coord | null,
  captureGoals: readonly Coord[],
  combatGoals: readonly Coord[],
  enemyUnits: readonly UnitState[],
  friendlyUnits: readonly UnitState[],
  friendlyZocHolders: readonly UnitState[],
  friendlyIndirects: readonly UnitState[],
  claimedCaptureKeys: ReadonlySet<string>,
  hazardKeys: ReadonlySet<string>,
  threatMap: ReadonlyMap<string, ThreatCell>,
  enemyZocKeys: ReadonlySet<string>,
  profile: AiProfile,
  sharedDistCache: Map<string, ReadonlyMap<string, number>>
): ScoredCommand | null {
  const def = UNIT_DEFS[unit.type];
  const reachable = getReachableTiles(state, unit.id);
  if (reachable.size === 0) {
    return null;
  }

  const allowSeamBreach = !def.canCapture && (def.maxAmmo === null || def.maxAmmo > 0);
  const getDist = (kind: 'capture' | 'combat' | 'repair', goals: readonly Coord[]): ReadonlyMap<string, number> => {
    const cacheable =
      !unit.isCoVehicle &&
      (kind === 'combat' || (kind === 'capture' && goals === captureGoals));
    const key = cacheable
      ? `${kind}:${def.moveType}:${def.noDrawbridge ? 1 : 0}:${allowSeamBreach ? 1 : 0}`
      : '';
    if (cacheable) {
      const hit = sharedDistCache.get(key);
      if (hit) {
        return hit;
      }
    }
    const built = computeTerrainDistMap(
      state,
      goals,
      def.moveType,
      def.noDrawbridge,
      unit,
      kind === 'combat' && allowSeamBreach
    );
    if (cacheable) {
      sharedDistCache.set(key, built);
    }
    return built;
  };

  const needsRetreat =
    (unit.hp <= profile.retreatHpThreshold && (getUnitStrategicValue(unit) >= 7000 || Boolean(unit.isCoVehicle))) ||
    unit.hp <= 28;
  const repairGoals = needsRetreat ? findRepairGoals(state, playerIndex, def.moveType) : [];

  let best: ScoredCommand | null = null;
  const offer = (command: Command, score: number): void => {
    if (!best || score > best.score) {
      best = { command, score };
    }
  };

  const startInHazard = hazardKeys.has(coordKey(unit.pos));

  for (const reach of reachable.values()) {
    const dest = reach.pos;
    const destKey = coordKey(dest);
    const actions = getAvailableUnitActions(state, unit.id, reach.path);
    const destTile = state.tiles[dest.y]?.[dest.x];
    const stars = def.moveType === 'AIR' ? 0 : TERRAIN_DEFS[destTile?.terrain ?? 'plain'].stars;
    const prodPenalty = scoreProductionPenalty(state, playerIndex, dest, unit.hp);
    const hazardPenalty = hazardKeys.has(destKey)
      ? -25000
      : startInHazard
        ? 5000
        : 0;
    const threatPenalty = evaluateThreatExposurePenalty(unit, dest, stars, threatMap, profile);

    // 1. 续占与发起占领
    if (actions.canCapture && destTile) {
      const alreadyContinuing = sameCoord(dest, unit.pos) && destTile.captureProgress > 0;
      const finProgress = destTile.captureProgress + visualHp(unit.hp);
      if (alreadyContinuing) {
        const finishBonus = finProgress >= 20 ? 30000 : 0;
        offer(
          { type: 'Capture', unitId: unit.id, path: reach.path },
          40000 + finishBonus + getFacilityStrategicValue(destTile) + destTile.captureProgress * 300 + hazardPenalty
        );
      } else {
        const oneTurnFinishBonus = finProgress >= 20 ? 12000 : 0;
        offer(
          { type: 'Capture', unitId: unit.id, path: reach.path },
          22000 + oneTurnFinishBonus + getFacilityStrategicValue(destTile) - reach.cost * 20 + hazardPenalty
        );
      }
    }

    // 2. 期望价值换血攻击（含 CO 座驾斩首与自保博弈）
    for (const target of actions.attackTargets) {
      const forecast = previewCombatForecast(state, unit.id, dest, target);
      if (!forecast) {
        continue;
      }
      const avgDmg = (forecast.minDmg + forecast.maxDmg) * 0.5;
      const avgCounter = (forecast.minCounter + forecast.maxCounter) * 0.5;

      if (forecast.isSeam) {
        offer(
          { type: 'Attack', unitId: unit.id, path: reach.path, target },
          16000 + avgDmg * 80 + prodPenalty + hazardPenalty
        );
        continue;
      }

      if (forecast.isBossPart) {
        const partWeight =
          forecast.bossPartId === 'turret'
            ? 1.65
            : forecast.bossPartId === 'engine'
              ? 1.35
              : 1.15;
        const valueDealt = (Math.min(forecast.defenderHp, avgDmg) / 100) * 25000 * partWeight;
        const killBonus = forecast.minDmg >= forecast.defenderHp ? 6800 : 0;
        offer(
          { type: 'Attack', unitId: unit.id, path: reach.path, target },
          20000 + valueDealt + killBonus + stars * 120 + prodPenalty + hazardPenalty - reach.cost * 12
        );
        continue;
      }

      const defender = getUnitAt(state, target);
      if (!defender) {
        continue;
      }
      const valueDealt = (Math.min(defender.hp, avgDmg) / 100) * getUnitStrategicValue(defender);
      const rawValueTaken = (Math.min(unit.hp, avgCounter) / 100) * getUnitStrategicValue(unit);
      const valueTaken = unit.isCoVehicle
        ? rawValueTaken * profile.coSelfPreservationMult
        : rawValueTaken;
      const defTile = state.tiles[target.y]?.[target.x];

      let tacticalBonus = stars * 180 + prodPenalty + hazardPenalty + Math.round(threatPenalty * 0.45);
      if (forecast.minDmg >= defender.hp) {
        tacticalBonus += 3400;
      } else if (avgDmg >= defender.hp) {
        tacticalBonus += 1900;
      }
      if (defender.isCoVehicle) {
        tacticalBonus += profile.coAssassinationBonus;
        if (forecast.minDmg >= defender.hp) {
          tacticalBonus += profile.coAssassinationBonus;
        }
      }
      if (defTile && defTile.captureProgress > 0) {
        tacticalBonus += defTile.terrain === 'hq' && defTile.owner === playerIndex ? 19000 : 4000;
      }
      if (ownHq && hexDistance(target, ownHq) <= 3) {
        tacticalBonus += 4200;
      }
      if (UNIT_DEFS[defender.type].isIndirect) {
        tacticalBonus += 1500;
      }
      if (UNIT_DEFS[defender.type].canCapture) {
        tacticalBonus += 650;
      }
      if (unit.isCoVehicle && avgCounter >= unit.hp * 0.85) {
        tacticalBonus -= 7500;
      }

      const netValue = valueDealt - valueTaken * 0.92;
      const isEmergencyHqDefense =
        ownHq !== null &&
        ((defTile?.terrain === 'hq' && defTile.owner === playerIndex && defTile.captureProgress > 0) ||
          hexDistance(target, ownHq) <= 2);

      if (netValue < profile.tradeLossTolerance && forecast.minDmg < defender.hp && !isEmergencyHqDefense) {
        continue;
      }

      offer(
        { type: 'Attack', unitId: unit.id, path: reach.path, target },
        18000 + netValue * 2.2 + tacticalBonus - reach.cost * 12
      );
    }

    // 3. 卸载 / 补给 / 合流
    if (actions.dropTargets.length > 0 && captureGoals.length > 0) {
      let bestDrop = actions.dropTargets[0]!;
      let bestDist = Infinity;
      for (const dt of actions.dropTargets) {
        for (const g of captureGoals) {
          const d = hexDistance(dt.dropPos, g);
          if (d < bestDist) {
            bestDist = d;
            bestDrop = dt;
          }
        }
      }
      offer(
        {
          type: 'Drop',
          unitId: unit.id,
          path: reach.path,
          cargoUnitId: bestDrop.cargoId,
          dropPos: bestDrop.dropPos
        },
        19500 - bestDist * 250 + prodPenalty + hazardPenalty
      );
    }

    if (unit.type === 'SUP' && actions.canSupply) {
      const needsSupply = friendlyUnits.some((ally) => {
        if (ally.id === unit.id) {
          return false;
        }
        if (hexDistance(dest, ally.pos) !== 1) {
          return false;
        }
        const aDef = UNIT_DEFS[ally.type];
        const lowFuel = ally.fuel < aDef.maxFuel * 0.55;
        const lowAmmo = aDef.maxAmmo !== null && (ally.ammo ?? 0) <= Math.ceil(aDef.maxAmmo * 0.45);
        return lowFuel || lowAmmo;
      });
      if (needsSupply) {
        offer(
          { type: 'Supply', unitId: unit.id, path: reach.path },
          16800 + prodPenalty + hazardPenalty + Math.round(threatPenalty * 0.5)
        );
      }
    }

    if (actions.joinTargetId) {
      const partner = friendlyUnits.find((u) => u.id === actions.joinTargetId);
      if (partner && !unit.isCoVehicle && !partner.isCoVehicle && unit.hp <= 55 && partner.hp <= 75 && unit.hp + partner.hp <= 135) {
        offer(
          { type: 'Join', unitId: unit.id, path: reach.path, targetUnitId: actions.joinTargetId },
          14800 - (unit.hp + partner.hp) * 10 + hazardPenalty + Math.round(threatPenalty * 0.4)
        );
      }
    }

    // 4. 阵位推进、残血撤退维修、ZOC 编墙护炮（Wait）
    if (actions.canWait) {
      let moveScore = 2000 + prodPenalty + hazardPenalty + stars * 80 + (reach.path.length > 1 ? 40 : 0);

      const isSafeRepairTile =
        destTile &&
        destTile.owner === playerIndex &&
        destTile.terrain !== 'factory' &&
        destTile.terrain !== 'airport' &&
        TERRAIN_DEFS[destTile.terrain].repairMoveTypes.includes(def.moveType);

      if (needsRetreat && isSafeRepairTile) {
        moveScore = Math.max(moveScore, 14600 + stars * 140 + hazardPenalty + threatPenalty);
      } else if (needsRetreat && repairGoals.length > 0) {
        const repairDist = getDist('repair', repairGoals);
        const dRep = repairDist.get(destKey) ?? 60;
        moveScore = Math.max(moveScore, 12600 - dRep * 360 + stars * 120 + hazardPenalty + threatPenalty);
      } else if (def.canCapture && captureGoals.length > 0) {
        const hasClaimed = claimedCaptureKeys.size > 0;
        const filteredGoals = hasClaimed
          ? captureGoals.filter((g) => {
              const k = coordKey(g);
              const t = state.tiles[g.y]?.[g.x];
              if (t?.terrain === 'hq') return true;
              return !claimedCaptureKeys.has(k) || sameCoord(g, unit.pos);
            })
          : captureGoals;
        const distMap = getDist(
          'capture',
          filteredGoals.length > 0 && filteredGoals.length < captureGoals.length
            ? filteredGoals
            : captureGoals
        );
        const d = distMap.get(destKey) ?? 60;
        moveScore = 10500 - d * 320 + stars * 90 + prodPenalty + hazardPenalty + Math.round(threatPenalty * 0.4);
      } else if (def.isIndirect && enemyUnits.length > 0) {
        let bestEnemyDist = Infinity;
        for (const e of enemyUnits) {
          const d = hexDistance(dest, e.pos);
          if (d < bestEnemyDist) {
            bestEnemyDist = d;
          }
        }
        const effRange = getEffectiveUnitRange(state, unit, dest);
        const combatMap = getDist('combat', combatGoals);
        const dFront = combatMap.get(destKey) ?? 60;
        const inFireBand = bestEnemyDist >= effRange.minRange && bestEnemyDist <= effRange.maxRange;
        const nextToEnemyPenalty = bestEnemyDist <= 1 ? -3600 : 0;
        const screenedBonus = friendlyZocHolders.some((z) => hexDistance(dest, z.pos) <= 2) ? 620 : 0;
        moveScore =
          9600 +
          (inFireBand ? 1450 : -dFront * 240) +
          nextToEnemyPenalty +
          screenedBonus +
          stars * 115 +
          prodPenalty +
          hazardPenalty +
          threatPenalty;
        if (inFireBand && sameCoord(dest, unit.pos)) {
          moveScore += 220;
        }
      } else if (combatGoals.length > 0) {
        const distMap = getDist('combat', combatGoals);
        const d = distMap.get(destKey) ?? 60;
        let zocBonus = 0;
        if (unitExertsZoc(unit)) {
          const pinsEnemy = enemyUnits.some((e) => hexDistance(dest, e.pos) === 1);
          const screensChoke =
            destTile?.terrain === 'road' || destTile?.terrain === 'drawbridge' ? 140 : 0;
          const wallBonus = evaluateZocWallBonus(
            unit,
            dest,
            friendlyZocHolders,
            friendlyIndirects,
            enemyUnits,
            profile
          );
          zocBonus = (pinsEnemy ? 440 : 0) + screensChoke + wallBonus;
        }
        const zocTrapPenalty =
          !unitExertsZoc(unit) && enemyZocKeys.has(destKey) ? -450 : 0;
        moveScore =
          11000 -
          d * 290 +
          stars * 110 +
          zocBonus +
          zocTrapPenalty +
          prodPenalty +
          hazardPenalty +
          threatPenalty;
      }

      offer({ type: 'Wait', unitId: unit.id, path: reach.path }, moveScore);
    }
  }

  return best;
}

function chooseFactoryUnitType(
  state: GameState,
  playerIndex: number,
  funds: number,
  ownHq: Coord | null,
  actionableCount: number,
  profile: AiProfile
): UnitTypeId | null {
  const banned = new Set(state.rules?.bannedUnits ?? []);
  const canBuild = (u: UnitTypeId): boolean =>
    !banned.has(u) && funds >= getEffectiveUnitBuildCost(state, playerIndex, u);

  const myUnits = state.units.filter((u) => u.owner === playerIndex && !u.loadedInId);
  const enemyUnits = state.units.filter((u) => u.owner !== playerIndex && !u.loadedInId);

  const myCapturers = myUnits.filter((u) => UNIT_DEFS[u.type].canCapture).length;
  const myCombatUnits = myUnits.filter((u) => !UNIT_DEFS[u.type].canCapture).length;
  const myDirectTanks = myUnits.filter(
    (u) => u.type === 'LT' || u.type === 'HOV' || u.type === 'WLK' || u.type === 'LEV' || u.type === 'SCT'
  ).length;
  const myIndirects = myUnits.filter((u) => UNIT_DEFS[u.type].isIndirect).length;
  const myFlkUnits = myUnits.filter((u) => u.type === 'FLK').length;
  const mySups = myUnits.filter((u) => u.type === 'SUP').length;
  const myHeavySupplyConsumers = myUnits.filter(
    (u) => u.type === 'LEV' || u.type === 'KAT' || u.type === 'GUN' || u.type === 'HOV'
  ).length;

  const enemyAirUnits = enemyUnits.filter((u) => UNIT_DEFS[u.type].moveType === 'AIR').length;
  const enemyHeavyArmor = enemyUnits.filter((u) => u.type === 'WLK' || u.type === 'LEV').length;
  const enemyIndirects = enemyUnits.filter((u) => UNIT_DEFS[u.type].isIndirect).length;

  let unownedCapturables = 0;
  let waterOrMudTiles = 0;
  let totalTiles = 0;
  for (const row of state.tiles) {
    for (const t of row) {
      totalTiles += 1;
      if (TERRAIN_DEFS[t.terrain].capturable && t.owner !== playerIndex) {
        unownedCapturables += 1;
      }
      if (t.terrain === 'river' || t.terrain === 'mud') {
        waterOrMudTiles += 1;
      }
    }
  }
  const hasWaterOrMud = waterOrMudTiles > 0;
  const highWaterMap = totalTiles > 0 && waterOrMudTiles / totalTiles >= 0.12;

  const unitCost = (u: UnitTypeId): number => getEffectiveUnitBuildCost(state, playerIndex, u);
  const hqThreatened =
    ownHq !== null && enemyUnits.some((e) => hexDistance(e.pos, ownHq) <= 4);
  const desiredCapturers = Math.min(4, Math.max(2, Math.ceil(unownedCapturables * 0.4)));

  if (
    myCapturers < desiredCapturers &&
    (myCapturers === 0 || funds < unitCost('LT') || myCombatUnits >= myCapturers)
  ) {
    if (canBuild('EXO') && myCapturers >= 2 && funds < unitCost('LT')) {
      return 'EXO';
    }
    if (canBuild('INF')) {
      return 'INF';
    }
  }

  // 反制配兵经济（dionysus_v2）
  if (profile.counterProduction) {
    if (enemyAirUnits > myFlkUnits && canBuild('FLK')) {
      return 'FLK';
    }
    if (enemyHeavyArmor >= 2 && myIndirects < 2 && myDirectTanks >= 2) {
      if (canBuild('KAT')) return 'KAT';
      if (canBuild('HOW')) return 'HOW';
    }
    if (enemyIndirects >= 2 && myDirectTanks >= 1) {
      if (highWaterMap && canBuild('HOV')) return 'HOV';
      if (canBuild('LT')) return 'LT';
    }
    if (myHeavySupplyConsumers >= 2 && mySups === 0 && myCombatUnits >= 4 && canBuild('SUP')) {
      return 'SUP';
    }
  } else if (enemyAirUnits > myFlkUnits && canBuild('FLK')) {
    return 'FLK';
  }

  // 有基础步兵抓城且无战线危机时，攒一回合钱出轻坦比无脑爆弱兵强
  if (
    myCapturers >= 2 &&
    myCombatUnits === 0 &&
    funds < unitCost('LT') &&
    !hqThreatened &&
    actionableCount === 1
  ) {
    return null;
  }

  if (canBuild('LEV') && myCombatUnits >= 3) {
    return 'LEV';
  }
  if (canBuild('KAT') && myDirectTanks >= 2 && myIndirects === 0) {
    return 'KAT';
  }
  const myHovs = myUnits.filter((u) => u.type === 'HOV').length;
  if (canBuild('HOV') && highWaterMap && myDirectTanks >= 1 && myHovs < 2) {
    return 'HOV';
  }
  if (canBuild('WLK') && myDirectTanks >= 1) {
    return 'WLK';
  }
  if (canBuild('HOV') && hasWaterOrMud && myDirectTanks >= 1 && myHovs < 2) {
    return 'HOV';
  }
  if (canBuild('LT')) {
    if (myDirectTanks >= 2 && myIndirects === 0 && canBuild('HOW')) {
      return 'HOW';
    }
    return 'LT';
  }
  if (canBuild('SCT') && isEffectiveFogActive(state)) {
    const hasScout = state.units.some((u) => u.owner === playerIndex && u.type === 'SCT');
    if (!hasScout && myCapturers >= 1) {
      return 'SCT';
    }
  }
  if (canBuild('HOW') && myDirectTanks >= 1 && myIndirects === 0) {
    return 'HOW';
  }
  if (canBuild('SCT') && myCombatUnits === 0 && state.day <= 2) {
    return 'SCT';
  }
  if (canBuild('INF') && (myCapturers < 3 || hqThreatened || actionableCount > 1)) {
    return 'INF';
  }

  return null;
}

/**
 * 确定性单步战术 AI（dionysus_v2）：
 * - 零随机源、零 DOM 依赖，支持主线程同步调用与 Web Worker 异步执行；
 * - 支持三档难度（story / standard / commander），覆盖威胁热力图、2格 ZOC 编墙护炮、
 *   残血撤退维修/合流、反制配兵经济与 CO 座驾安全/斩首评估。
 */
export function pickNextAiCommand(
  rawState: GameState,
  playerIndex = rawState.activePlayer,
  options?: AiCommandOptions
): Command {
  if (rawState.winner !== null || rawState.activePlayer !== playerIndex) {
    return { type: 'EndTurn' };
  }
  const difficulty: DifficultyId = options?.difficulty ?? rawState.difficulty ?? 'standard';
  const profile = getAiProfile(difficulty);
  const state = maskStateForViewer(rawState, playerIndex);

  const ownHq = findOwnHqCoord(state, playerIndex);
  const enemyUnits = state.units.filter((u) => u.owner !== playerIndex && !u.loadedInId);
  const friendlyUnits = state.units.filter((u) => u.owner === playerIndex && !u.loadedInId);
  const friendlyZocHolders = friendlyUnits.filter((u) => unitExertsZoc(u));
  const friendlyIndirects = friendlyUnits.filter((u) => UNIT_DEFS[u.type].isIndirect);

  const threatMap = profile.useThreatHeatmap
    ? computeThreatHeatmap(state, enemyUnits)
    : new Map<string, ThreatCell>();
  const enemyZocKeys = computeEnemyZocKeys(state, playerIndex);

  const captureGoals: Coord[] = [];
  const enemyHqGoals: Coord[] = [];
  const intactSeams: Coord[] = [];
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const t = state.tiles[y]?.[x];
      if (!t) {
        continue;
      }
      if (t.terrain === 'pipe_seam' && (t.seamHp ?? 0) > 0) {
        intactSeams.push({ x, y });
        continue;
      }
      if (!TERRAIN_DEFS[t.terrain].capturable || t.owner === playerIndex) {
        continue;
      }
      const pos = { x, y };
      captureGoals.push(pos);
      if (t.terrain === 'hq') {
        enemyHqGoals.push(pos);
      }
    }
  }

  const hazardKeys = new Set(getBossTelegraphCoords(state).map(coordKey));
  if (state.boss && state.boss.parts[0].hp > 0) {
    const headX = state.boss.parts[0].headX;
    const rRow = state.boss.railRow;
    if (rRow >= 0 && rRow < state.height) {
      for (const step of [1, 2] as const) {
        const rx = headX - step;
        if (rx >= state.boss.targetStationX && rx >= 0 && rx < state.width) {
          hazardKeys.add(coordKey({ x: rx, y: rRow }));
        }
      }
    }
  }
  const bossGoals: Coord[] = [];
  if (state.boss && state.boss.owner !== playerIndex) {
    for (const part of state.boss.parts) {
      if (part.hp > 0) {
        for (const pc of getBossPartCoords(state.boss.railRow, part)) {
          for (const nb of getHexNeighbors(pc, state.width, state.height)) {
            if (!getBossOccupiedKeys(state.boss).has(coordKey(nb))) {
              bossGoals.push(nb);
            }
          }
        }
      }
    }
  } else if (state.boss && state.boss.owner === playerIndex) {
    const escortTargets = [state.boss.parts[0], state.boss.parts[2]].filter((p) => p.hp > 0);
    for (const p of escortTargets) {
      for (const pc of getBossPartCoords(state.boss.railRow, p)) {
        for (const nb of getHexNeighbors(pc, state.width, state.height)) {
          if (!getBossOccupiedKeys(state.boss).has(coordKey(nb)) && !hazardKeys.has(coordKey(nb))) {
            bossGoals.push(nb);
          }
        }
      }
    }
  }

  const threatenedNearHq =
    ownHq !== null ? enemyUnits.filter((e) => hexDistance(e.pos, ownHq) <= 4).map((e) => e.pos) : [];
  const combatGoals: Coord[] =
    threatenedNearHq.length > 0
      ? threatenedNearHq
      : enemyUnits.length > 0
        ? [...enemyUnits.map((e) => e.pos), ...bossGoals]
        : bossGoals.length > 0
          ? bossGoals
          : intactSeams.length > 0
            ? [...enemyHqGoals, ...intactSeams]
            : enemyHqGoals;

  const claimedCaptureKeys = new Set<string>();
  for (const ally of friendlyUnits) {
    const t = state.tiles[ally.pos.y]?.[ally.pos.x];
    if (UNIT_DEFS[ally.type].canCapture && t && TERRAIN_DEFS[t.terrain].capturable && t.owner !== playerIndex) {
      claimedCaptureKeys.add(coordKey(ally.pos));
    }
  }

  // 0. 战局开火或推进前优先考虑发动 Tag / SCOP / COP（接近蓄满 Tag/SCOP 时克制小招以触发双重轰鸣）
  const priCoForFog = state.players[playerIndex]?.primaryCo;
  const fogReconPowerReady =
    isEffectiveFogActive(state) &&
    (priCoForFog === 'robin' || priCoForFog === 'noah' || priCoForFog === 'cinder');
  if (friendlyUnits.length > 0 && (enemyUnits.length > 0 || fogReconPowerReady || (state.boss !== null && state.boss.owner !== playerIndex))) {
    const pwrAvail = getPowerAvailability(state, playerIndex);
    if (canActivatePowerNow(state, 'tag', playerIndex)) {
      return { type: 'ActivatePower', kind: 'tag' };
    }
    const closeToTag =
      state.tagEnabled &&
      pwrAvail.secVehicleAlive &&
      pwrAvail.secScopRequired > 0 &&
      pwrAvail.secondaryEnergy >= pwrAvail.secScopRequired * 0.72;
    if (canActivatePowerNow(state, 'scop', playerIndex) && !closeToTag) {
      return { type: 'ActivatePower', kind: 'scop' };
    }
    const priCo = state.players[playerIndex]?.primaryCo;
    const readyUnits = friendlyUnits.filter((u) => !u.acted).length;
    const minDist =
      enemyUnits.length > 0
        ? Math.min(
            ...friendlyUnits.flatMap((u) => enemyUnits.map((e) => hexDistance(u.pos, e.pos)))
          )
        : Infinity;
    const closeToScop =
      pwrAvail.scopRequired > 0 && pwrAvail.primaryEnergy >= pwrAvail.scopRequired - 1.25;
    if (
      canActivatePowerNow(state, 'cop', playerIndex) &&
      !closeToTag &&
      !closeToScop &&
      (minDist <= 4 || readyUnits >= 3 || priCo === 'noah' || priCo === 'cinder' || priCo === 'claudia' || priCo === 'ariel')
    ) {
      return { type: 'ActivatePower', kind: 'cop' };
    }
  }

  let bestUnitCmd: ScoredCommand | null = null;
  const sharedDistCache = new Map<string, ReadonlyMap<string, number>>();
  for (const u of friendlyUnits) {
    if (u.acted) {
      continue;
    }
    const candidate = evaluateUnitBestCommand(
      state,
      u,
      playerIndex,
      ownHq,
      captureGoals,
      combatGoals,
      enemyUnits,
      friendlyUnits,
      friendlyZocHolders,
      friendlyIndirects,
      claimedCaptureKeys,
      hazardKeys,
      threatMap,
      enemyZocKeys,
      profile,
      sharedDistCache
    );
    if (candidate && (!bestUnitCmd || candidate.score > bestUnitCmd.score)) {
      bestUnitCmd = candidate;
    }
  }

  if (bestUnitCmd) {
    return bestUnitCmd.command;
  }

  const coStatuses = getPlayerCoHangarStatuses(state, playerIndex);
  const readyFreeCo = coStatuses.find((s) => s.canDeploy && s.cost === 0);
  if (readyFreeCo) {
    return { type: 'DeployCo', coId: readyFreeCo.coId };
  }

  const actionableCoords = getActionableBuildingCoords(state, playerIndex);
  if (actionableCoords.length > 0) {
    const funds = state.players[playerIndex]?.funds ?? 0;
    const readyPaidCo = coStatuses.find((s) => s.canDeploy && s.cost > 0 && funds >= s.cost + 1000);
    if (readyPaidCo) {
      return { type: 'DeployCo', coId: readyPaidCo.coId };
    }

    const factoryAndAirports = actionableCoords.filter((pos) => {
      const tile = state.tiles[pos.y]?.[pos.x];
      return getEffectiveTileBuildMoveTypes(state, tile, playerIndex).length > 0;
    });

    const sortedBuildings = [...factoryAndAirports].sort((a, b) => {
      const distA = combatGoals[0] ? hexDistance(a, combatGoals[0]) : 0;
      const distB = combatGoals[0] ? hexDistance(b, combatGoals[0]) : 0;
      return distA - distB;
    });

    const banned = new Set(state.rules?.bannedUnits ?? []);
    for (const pos of sortedBuildings) {
      const tile = state.tiles[pos.y]?.[pos.x];
      if (!tile) continue;
      if (tile.terrain === 'airport') {
        if (!banned.has('GUN')) {
          const gunCost = getEffectiveUnitBuildCost(state, playerIndex, 'GUN');
          if (funds >= gunCost) {
            return { type: 'Build', pos, unitType: 'GUN' };
          }
        }
        continue;
      }
      const unitType = chooseFactoryUnitType(
        state,
        playerIndex,
        funds,
        ownHq,
        sortedBuildings.length,
        profile
      );
      if (unitType && funds >= getEffectiveUnitBuildCost(state, playerIndex, unitType)) {
        return { type: 'Build', pos, unitType };
      }
    }
  }

  return { type: 'EndTurn' };
}

export { AiWorkerClient, type AiWorkerResult } from './aiClient';

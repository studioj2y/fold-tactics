import { CO_DEFS } from '../data/cos';
import { getBaseDamage } from '../data/damage';
import { TERRAIN_DEFS } from '../data/terrain';
import { UNIT_DEFS } from '../data/units';
import { calculateDamage, visualHp } from './combat';
import {
  CLOSING_FRONTLINE_EROSION_HP,
  CLOSING_FRONTLINE_MIN_HP,
  computeClosingFrontline,
  computeUnderdogResolve,
  evaluateRiskRewardBounty,
  resolveTacticalChainReward,
  type TacticalChainReason
} from './gameMechanics';
import {
  addCombatEnergyForPlayer,
  addFlatEnergyStars,
  applyDestroyedUnitCoEffects,
  canActivatePowerNow,
  canBlazePushTargetTo,
  canDeployAnyCoAtHqNow,
  canSwapCoNow,
  computeStrikeModifiers,
  findOwnedHqPos,
  getActiveD2dCo,
  getActivePowerState,
  getCounterDamageScale,
  getCounterEffectiveHp,
  getEffectiveCaptureDelta,
  getEffectiveDailyFuelCost,
  getEffectiveDefenseStars,
  getEffectiveTerrainMoveCost,
  getEffectiveTileBuildMoveTypes,
  getEffectiveUnitBuildCost,
  getEffectiveUnitMove,
  getEffectiveUnitRange,
  getFactoryRepairSteps,
  getPlayerCoHangarStatuses,
  getRequiredPowerStars,
  getTagSynergyInfo,
  getUnitStrategicBaseValue,
  isCoVehicleAlive,
  resolveBlazeKnockbackOrSlam,
  resolvePowerImmediateEffects
} from './coRules';
import { parseAsciiTerrain } from './mapParser';
import { computeVisionState, isEffectiveFogActive, maskStateForViewer } from './vision';
import {
  axialToOffset,
  computeEnemyZocKeys,
  coordKey,
  doesUnitIgnoreZoc,
  getAttackableTargets,
  getBossOccupiedKeys,
  getBossPartAt,
  getBossPartCoords,
  getBossTelegraphCoords,
  getHexNeighbors,
  getReachableTiles,
  getUnitAt,
  hexDistance,
  inBounds,
  offsetToAxial,
  sameCoord,
  unitExertsZoc
} from './pathfinding';
import { createRng } from './rng';
import type {
  BossPartId,
  CoId,
  Command,
  Coord,
  DifficultyId,
  DomainEvent,
  GameState,
  MapSpec,
  MatchRulesConfig,
  NormalizedMatchRules,
  PlayerMatchStats,
  PlayerState,
  RailBossPartState,
  RailBossState,
  TerrainId,
  TileState,
  UnitState,
  UnitTypeId,
  WeatherType,
  WinReason
} from './types';

export interface CombatForecast {
  readonly minDmg: number;
  readonly maxDmg: number;
  readonly minCounter: number;
  readonly maxCounter: number;
  readonly defenderHp: number;
  readonly isSeam: boolean;
  readonly isBossPart?: boolean;
  readonly bossPartId?: BossPartId;
}

export interface AvailableUnitActions {
  readonly stopKind: 'empty' | 'self' | 'join' | 'load' | null;
  readonly canWait: boolean;
  readonly attackTargets: readonly Coord[];
  readonly canCapture: boolean;
  readonly joinTargetId: string | null;
  readonly loadTransportId: string | null;
  readonly dropTargets: readonly { readonly cargoId: string; readonly dropPos: Coord }[];
  readonly canSupply: boolean;
}

export const STATIONARY_FIELD_HEAL_HP = 10;
export const STATIONARY_BUILDING_HEAL_HP = 20;

export function isOwnedGarrisonForUnit(tile: TileState | undefined, unit: UnitState): boolean {
  if (!tile || tile.owner !== unit.owner || !TERRAIN_DEFS[tile.terrain].capturable) {
    return false;
  }
  const moveType = UNIT_DEFS[unit.type].moveType;
  return moveType !== 'AIR' || TERRAIN_DEFS[tile.terrain].repairMoveTypes.includes('AIR');
}

export function getStationaryRestHeal(
  state: GameState,
  unit: UnitState,
  pos: Coord = unit.pos
): number {
  if (unit.hp >= 100) {
    return 0;
  }
  const tile = state.tiles[pos.y]?.[pos.x];
  const raw = isOwnedGarrisonForUnit(tile, unit)
    ? STATIONARY_BUILDING_HEAL_HP
    : STATIONARY_FIELD_HEAL_HP;
  return Math.min(100 - unit.hp, raw);
}

function emptyCoRecord(): Record<CoId, number> {
  return {
    blaze: 0,
    dolly: 0,
    celine: 0,
    noah: 0,
    claudia: 0,
    seven: 0,
    hilda: 0,
    robin: 0,
    ariel: 0,
    cinder: 0,
    cog: 0,
    zero: 0
  };
}

function emptyCoBoolRecord(): Record<CoId, boolean> {
  return {
    blaze: false,
    dolly: false,
    celine: false,
    noah: false,
    claudia: false,
    seven: false,
    hilda: false,
    robin: false,
    ariel: false,
    cinder: false,
    cog: false,
    zero: false
  };
}

function markPlayerActed(
  players: readonly PlayerState[],
  playerIndex: number
): readonly PlayerState[] {
  return players.map((p, idx) =>
    idx === playerIndex && !p.hasActedThisTurn ? { ...p, hasActedThisTurn: true } : p
  );
}

function advanceTacticalChain(
  state: GameState,
  players: readonly PlayerState[],
  playerIdx: number,
  reason: TacticalChainReason,
  pos: Coord,
  events: DomainEvent[]
): readonly PlayerState[] {
  const isPuzzle = state.mode === 'puzzle';
  const powersOff = Boolean(state.rules?.coPowersDisabled);
  return players.map((p, idx) => {
    if (idx !== playerIdx) return p;
    const nextCount = (p.turnChainCount ?? 0) + 1;
    const reward = resolveTacticalChainReward(nextCount, isPuzzle || powersOff);
    let updated: PlayerState = { ...p, turnChainCount: nextCount };
    if (reward.energyStars > 0) {
      updated = addFlatEnergyStars(updated, reward.energyStars);
    }
    if (nextCount >= 2) {
      events.push({
        type: 'TacticalChainTriggered',
        playerIndex: playerIdx,
        chainCount: nextCount,
        reason,
        energyBonus: reward.energyStars,
        pos
      });
    }
    return updated;
  });
}

function withUpdatedTile(
  tiles: readonly (readonly TileState[])[],
  pos: Coord,
  updater: (tile: TileState) => TileState
): readonly (readonly TileState[])[] {
  return tiles.map((row, y) =>
    y === pos.y ? row.map((tile, x) => (x === pos.x ? updater(tile) : tile)) : row
  );
}

function resetCaptureOnLeave(
  tiles: readonly (readonly TileState[])[],
  pos: Coord
): readonly (readonly TileState[])[] {
  const current = tiles[pos.y]?.[pos.x];
  if (!current || current.captureProgress === 0) {
    return tiles;
  }
  return withUpdatedTile(tiles, pos, (t) => ({ ...t, captureProgress: 0 }));
}

function countPlayerUnits(units: readonly UnitState[], playerIndex: number): number {
  return units.filter((u) => u.owner === playerIndex).length;
}

function emptyPlayerStats(): PlayerMatchStats {
  return {
    attacksMade: 0,
    damageDealtHp: 0,
    kills: 0,
    enemyValueDestroyed: 0,
    unitsLost: 0,
    ownValueLost: 0,
    coVehiclesLost: 0,
    seamsBreached: 0,
    tagPowersActivated: 0
  };
}

function addPlayerStats(
  statsList: readonly PlayerMatchStats[],
  playerIndex: number,
  delta: Partial<PlayerMatchStats>
): readonly PlayerMatchStats[] {
  return statsList.map((s, idx) =>
    idx === playerIndex
      ? {
          attacksMade: s.attacksMade + (delta.attacksMade ?? 0),
          damageDealtHp: s.damageDealtHp + (delta.damageDealtHp ?? 0),
          kills: s.kills + (delta.kills ?? 0),
          enemyValueDestroyed: s.enemyValueDestroyed + (delta.enemyValueDestroyed ?? 0),
          unitsLost: s.unitsLost + (delta.unitsLost ?? 0),
          ownValueLost: s.ownValueLost + (delta.ownValueLost ?? 0),
          coVehiclesLost: (s.coVehiclesLost ?? 0) + (delta.coVehiclesLost ?? 0),
          seamsBreached: (s.seamsBreached ?? 0) + (delta.seamsBreached ?? 0),
          tagPowersActivated: (s.tagPowersActivated ?? 0) + (delta.tagPowersActivated ?? 0)
        }
      : s
  );
}

function computePlayerAssetScore(state: GameState, playerIndex: number): number {
  let score = state.players[playerIndex]?.funds ?? 0;
  for (const u of state.units) {
    if (u.owner === playerIndex) {
      score += Math.round((u.hp / 100) * getUnitStrategicBaseValue(u));
    }
  }
  for (const row of state.tiles) {
    for (const tile of row) {
      if (tile.owner === playerIndex) {
        score += TERRAIN_DEFS[tile.terrain].income * 2;
      }
    }
  }
  score += Math.round((state.stats[playerIndex]?.enemyValueDestroyed ?? 0) * 0.25);
  return score;
}

function checkCampaignDayTransition(
  stateAfterTurn: GameState,
  nextPlayer: number,
  nextDay: number,
  events: DomainEvent[]
): GameState | null {
  if (nextPlayer !== 0) {
    return null;
  }
  if (stateAfterTurn.puzzle && nextDay > stateAfterTurn.puzzle.turnLimit) {
    events.push({
      type: 'MatchEnded',
      winner: 1,
      reason: 'turn_limit'
    });
    return {
      ...stateAfterTurn,
      winner: 1,
      winReason: 'turn_limit'
    };
  }
  if (stateAfterTurn.campaign) {
    const { surviveDays, turnLimitDays } = stateAfterTurn.campaign;
    if (surviveDays !== undefined && stateAfterTurn.day >= surviveDays) {
      if (countPlayerUnits(stateAfterTurn.units, 0) > 0 && findOwnedHqPos(stateAfterTurn, 0) !== null) {
        events.push({
          type: 'MatchEnded',
          winner: 0,
          reason: 'survive_days'
        });
        return {
          ...stateAfterTurn,
          winner: 0,
          winReason: 'survive_days'
        };
      }
    }
    const effectiveLimit = stateAfterTurn.rules?.maxDays ?? turnLimitDays;
    if (effectiveLimit !== undefined && effectiveLimit !== null && nextDay > effectiveLimit) {
      events.push({
        type: 'MatchEnded',
        winner: 1,
        reason: 'turn_limit'
      });
      return {
        ...stateAfterTurn,
        winner: 1,
        winReason: 'turn_limit'
      };
    }
  } else if (stateAfterTurn.rules?.maxDays && nextDay > stateAfterTurn.rules.maxDays) {
    const p0Score = computePlayerAssetScore(stateAfterTurn, 0);
    const p1Score = computePlayerAssetScore(stateAfterTurn, 1);
    const winner = p0Score >= p1Score ? 0 : 1;
    events.push({
      type: 'MatchEnded',
      winner,
      reason: 'turn_limit'
    });
    return {
      ...stateAfterTurn,
      winner,
      winReason: 'turn_limit'
    };
  }
  return null;
}

function resolveRoutWinner(state: GameState): {
  winner: number | null;
  winReason: WinReason | null;
} {
  if (state.winner !== null || (state.mode !== 'campaign' && state.mode !== 'puzzle' && state.day < 2)) {
    return { winner: state.winner, winReason: state.winReason };
  }

  const bossTurretAlive =
    state.boss !== null && state.boss.parts.some((p) => p.id === 'turret' && p.hp > 0);

  for (const player of state.players) {
    if (bossTurretAlive && player.index === state.boss!.owner) {
      continue;
    }
    if (player.hasDeployedUnit && countPlayerUnits(state.units, player.index) === 0) {
      const survivor = state.players.find((p) => p.index !== player.index);
      if (survivor) {
        return { winner: survivor.index, winReason: 'rout' };
      }
    }
  }
  return { winner: null, winReason: null };
}

const BOSS_PART_STRATEGIC_VALUE = 25000;

function findOffRailEscapeCoord(
  state: GameState,
  frontCoord: Coord,
  blocker: UnitState,
  units: readonly UnitState[],
  blockedKeys: ReadonlySet<string>
): Coord | null {
  const axial = offsetToAxial(frontCoord);
  // 固定按 [NW, SW, NE, SE] 顺序寻找脱离铁轨的侧翼逃生格
  const candidates: Coord[] = [
    axialToOffset(axial.q, axial.r - 1),
    axialToOffset(axial.q - 1, axial.r + 1),
    axialToOffset(axial.q + 1, axial.r - 1),
    axialToOffset(axial.q, axial.r + 1)
  ];
  const blockerDef = UNIT_DEFS[blocker.type];
  for (const c of candidates) {
    if (!inBounds(state, c) || blockedKeys.has(coordKey(c))) {
      continue;
    }
    if (units.some((u) => !u.loadedInId && u.pos.x === c.x && u.pos.y === c.y)) {
      continue;
    }
    const tile = state.tiles[c.y]?.[c.x];
    if (!tile) {
      continue;
    }
    if (blockerDef.noDrawbridge && tile.terrain === 'drawbridge') {
      continue;
    }
    if (getEffectiveTerrainMoveCost(state, blocker, tile.terrain) !== null) {
      return c;
    }
  }
  return null;
}

function selectBossTelegraphCenter(
  state: GameState,
  boss: RailBossState,
  units: readonly UnitState[]
): Coord {
  const bossKeys = getBossOccupiedKeys(boss);
  const fogActive = isEffectiveFogActive(state);
  const vision = fogActive ? computeVisionState({ ...state, units }, boss.owner) : null;
  const visibleEnemies = units.filter(
    (u) =>
      !u.loadedInId &&
      u.owner !== boss.owner &&
      (!vision || vision.visibleUnitIds.has(u.id))
  );
  const ownSurfaceUnits = units.filter((u) => !u.loadedInId && u.owner === boss.owner);

  let bestCenter: Coord | null = null;
  let bestScore = -Infinity;
  let bestEnemyValue = 0;

  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const c: Coord = { x, y };
      if (bossKeys.has(coordKey(c))) {
        continue;
      }
      const discKeys = new Set<string>([
        coordKey(c),
        ...getHexNeighbors(c, state.width, state.height).map(coordKey)
      ]);
      let enemyScore = 0;
      for (const e of visibleEnemies) {
        if (discKeys.has(coordKey(e.pos))) {
          enemyScore += getUnitStrategicBaseValue(e) * (e.hp / 100);
        }
      }
      if (enemyScore <= 0) {
        continue;
      }
      let friendlyPenalty = 0;
      for (const ally of ownSurfaceUnits) {
        if (discKeys.has(coordKey(ally.pos))) {
          friendlyPenalty += getUnitStrategicBaseValue(ally) * 0.35;
        }
      }
      const score = enemyScore - friendlyPenalty;
      const betterTie =
        score === bestScore &&
        bestCenter !== null &&
        (c.x < bestCenter.x ||
          (c.x === bestCenter.x &&
            (Math.abs(c.y - boss.railRow) < Math.abs(bestCenter.y - boss.railRow) ||
              (Math.abs(c.y - boss.railRow) === Math.abs(bestCenter.y - boss.railRow) &&
                c.y < bestCenter.y))));
      if (score > bestScore || betterTie) {
        bestScore = score;
        bestEnemyValue = enemyScore;
        bestCenter = c;
      }
    }
  }

  if (bestCenter && bestEnemyValue > 0) {
    return bestCenter;
  }
  const enemyOwner = state.players.find((p) => p.index !== boss.owner)?.index ?? 0;
  const hqPos = findOwnedHqPos(state, enemyOwner);
  if (hqPos && !bossKeys.has(coordKey(hqPos))) {
    return hqPos;
  }
  return { x: Math.max(0, boss.targetStationX), y: boss.railRow };
}

function runRailBossTurnStart(state: GameState, events: DomainEvent[]): GameState {
  const boss = state.boss;
  if (!boss || state.activePlayer !== boss.owner || state.winner !== null) {
    return state;
  }

  let nextTiles = state.tiles;
  let nextUnits = [...state.units];
  let nextPlayers = [...state.players];
  let nextStats = state.stats;
  let parts: readonly [RailBossPartState, RailBossPartState, RailBossPartState] = boss.parts;
  let turretCooldown = boss.turretCooldown;
  let telegraphCenter = boss.telegraphCenter;
  let firedThisTurn = false;

  const boilerAlive = (): boolean => parts[1].hp > 0;
  const turretAlive = (): boolean => parts[2].hp > 0;

  // 1. 巨炮轰炸落弹（50 内部 HP，非致死保底 1 HP）
  if (turretAlive() && telegraphCenter !== null) {
    const affectedKeys = new Set(
      getBossTelegraphCoords({
        boss: { ...boss, parts, telegraphCenter },
        width: state.width,
        height: state.height
      }).map(coordKey)
    );
    const hitUnitIds: string[] = [];
    nextUnits = nextUnits.map((u) => {
      if (!u.loadedInId && affectedKeys.has(coordKey(u.pos))) {
        const nextHp = Math.max(1, u.hp - 50);
        if (nextHp < u.hp) {
          hitUnitIds.push(u.id);
        }
        return { ...u, hp: nextHp };
      }
      return u;
    });
    events.push({
      type: 'BossBombarded',
      bossId: boss.id,
      center: telegraphCenter,
      hitUnitIds,
      damage: 50
    });
    telegraphCenter = null;
    firedThisTurn = true;
    turretCooldown = boilerAlive() ? 1 : 2;
  }

  // 2. 车头牵引西进（Day 1 蒸汽升压不移动；Day >= 2 每回合最多西进 2 格，撞退/碾毁挡路者）
  if (parts[0].hp > 0 && state.day >= 2) {
    const startHeadX = parts[0].headX;
    let stepsMoved = 0;
    let escaped = false;

    for (let step = 0; step < 2; step++) {
      const curHeadX = parts[0].headX;
      if (curHeadX <= boss.targetStationX) {
        escaped = true;
        break;
      }
      const frontCoord: Coord = { x: curHeadX - 1, y: boss.railRow };
      const shiftedParts: readonly [RailBossPartState, RailBossPartState, RailBossPartState] = [
        { ...parts[0], headX: parts[0].headX - 1 },
        { ...parts[1], headX: parts[1].headX - 1 },
        { ...parts[2], headX: parts[2].headX - 1 }
      ];
      const nextBossKeys = getBossOccupiedKeys({ ...boss, parts: shiftedParts });

      const blocker = nextUnits.find(
        (u) => !u.loadedInId && u.pos.x === frontCoord.x && u.pos.y === frontCoord.y
      );
      if (blocker) {
        nextTiles = resetCaptureOnLeave(nextTiles, frontCoord);
        const simState: GameState = { ...state, tiles: nextTiles, units: nextUnits };
        const escapePos = findOffRailEscapeCoord(
          simState,
          frontCoord,
          blocker,
          nextUnits,
          nextBossKeys
        );
        const claudiaActive = getActiveD2dCo(simState, blocker.owner) === 'claudia';

        if (escapePos && blocker.hp > 40) {
          const nextHp = blocker.hp - 40;
          nextUnits = nextUnits.map((u) => {
            if (u.id === blocker.id || u.loadedInId === blocker.id) {
              return u.id === blocker.id ? { ...u, pos: escapePos, hp: nextHp } : { ...u, pos: escapePos };
            }
            return u;
          });
          events.push({
            type: 'BossUnitRammed',
            unitId: blocker.id,
            unitType: blocker.type,
            owner: blocker.owner,
            from: frontCoord,
            to: escapePos,
            damage: 40,
            destroyed: false
          });
        } else {
          const cargoUnits = blocker.cargoIds
            .map((cid) => nextUnits.find((u) => u.id === cid))
            .filter((u): u is UnitState => Boolean(u));
          const removedIds = new Set<string>([blocker.id, ...cargoUnits.map((c) => c.id)]);
          nextUnits = nextUnits.filter((u) => !removedIds.has(u.id));

          events.push({
            type: 'BossUnitRammed',
            unitId: blocker.id,
            unitType: blocker.type,
            owner: blocker.owner,
            from: frontCoord,
            to: escapePos ?? null,
            damage: blocker.hp,
            destroyed: true
          });
          events.push({
            type: 'UnitDestroyed',
            unitId: blocker.id,
            unitType: blocker.type,
            owner: blocker.owner,
            pos: frontCoord,
            reason: 'combat'
          });
          nextPlayers = nextPlayers.map((p) =>
            p.index === blocker.owner
              ? applyDestroyedUnitCoEffects(p, blocker, state.day, claudiaActive, events)
              : p
          );
          let lostValue = getUnitStrategicBaseValue(blocker);
          let lostCount = 1;
          for (const c of cargoUnits) {
            lostValue += getUnitStrategicBaseValue(c);
            lostCount += 1;
            events.push({
              type: 'UnitDestroyed',
              unitId: c.id,
              unitType: c.type,
              owner: c.owner,
              pos: frontCoord,
              reason: 'cargo_loss'
            });
            nextPlayers = nextPlayers.map((p) =>
              p.index === c.owner
                ? applyDestroyedUnitCoEffects(p, c, state.day, claudiaActive, events)
                : p
            );
          }
          nextStats = addPlayerStats(nextStats, blocker.owner, {
            unitsLost: lostCount,
            ownValueLost: lostValue
          });
        }
      }

      parts = shiftedParts;
      stepsMoved += 1;
      if (parts[0].headX <= boss.targetStationX) {
        escaped = true;
        break;
      }
    }

    if (stepsMoved > 0) {
      events.push({
        type: 'BossMoved',
        bossId: boss.id,
        fromHeadX: startHeadX,
        toHeadX: parts[0].headX,
        steps: stepsMoved
      });
    }

    if (escaped) {
      const nextBoss: RailBossState = {
        ...boss,
        parts,
        turretCooldown,
        telegraphCenter
      };
      events.push({
        type: 'MatchEnded',
        winner: boss.owner,
        reason: 'boss_escaped'
      });
      return {
        ...state,
        tiles: nextTiles,
        units: nextUnits,
        players: nextPlayers,
        stats: nextStats,
        boss: nextBoss,
        winner: boss.owner,
        winReason: 'boss_escaped'
      };
    }
  }

  // 3. 锅炉邻格抢修（相邻 6 格己方单位 +10 HP）
  if (boilerAlive()) {
    const boilerCoords = getBossPartCoords(boss.railRow, parts[1]);
    const healedIds: string[] = [];
    nextUnits = nextUnits.map((u) => {
      if (
        u.owner === boss.owner &&
        !u.loadedInId &&
        u.hp < 100 &&
        boilerCoords.some((bc) => hexDistance(bc, u.pos) <= 1)
      ) {
        healedIds.push(u.id);
        return { ...u, hp: Math.min(100, u.hp + 10) };
      }
      return u;
    });
    if (healedIds.length > 0) {
      events.push({
        type: 'BossBoilerHealed',
        bossId: boss.id,
        unitIds: healedIds
      });
    }
  }

  // 4. 炮塔索敌与下轮红圈锁定
  const interimBoss: RailBossState = { ...boss, parts, turretCooldown, telegraphCenter };
  if (turretAlive() && !firedThisTurn) {
    if (turretCooldown <= 1) {
      const center = selectBossTelegraphCenter(
        { ...state, tiles: nextTiles, units: nextUnits, boss: interimBoss },
        interimBoss,
        nextUnits
      );
      telegraphCenter = center;
      turretCooldown = 0;
      const affectedCoords = getBossTelegraphCoords({
        boss: { ...interimBoss, telegraphCenter: center },
        width: state.width,
        height: state.height
      });
      events.push({
        type: 'BossTelegraphed',
        bossId: boss.id,
        center,
        affectedCoords
      });
    } else {
      turretCooldown -= 1;
    }
  }

  const nextState: GameState = {
    ...state,
    tiles: nextTiles,
    units: nextUnits,
    players: nextPlayers,
    stats: nextStats,
    boss: {
      ...boss,
      parts,
      turretCooldown,
      telegraphCenter
    }
  };

  const routAfterBoss = resolveRoutWinner(nextState);
  if (routAfterBoss.winner !== null && routAfterBoss.winReason !== null) {
    events.push({
      type: 'MatchEnded',
      winner: routAfterBoss.winner,
      reason: routAfterBoss.winReason
    });
    return {
      ...nextState,
      winner: routAfterBoss.winner,
      winReason: routAfterBoss.winReason
    };
  }

  return nextState;
}

function runTurnStartSettlement(
  initialState: GameState,
  events: DomainEvent[]
): GameState {
  const playerIdx = initialState.activePlayer;
  const tiles = initialState.tiles;
  let units = [...initialState.units];
  let player: PlayerState = {
    ...initialState.players[playerIdx]!,
    activePower: 'none',
    tagPhase: 'none',
    tagQueuedCo: null,
    tagPartnerCo: null,
    sevenRoll: null,
    swappedThisTurn: false,
    hasActedThisTurn: false,
    turnChainCount: 0
  };
  const settledInput: GameState = {
    ...initialState,
    players: initialState.players.map((p, idx) => (idx === playerIdx ? player : p))
  };
  const claudiaD2dActive = getActiveD2dCo(settledInput, playerIdx) === 'claudia';

  // 1. 建筑产金（含自定义税率倍率与难度规则注入）
  let baseIncome = 0;
  for (const row of tiles) {
    for (const tile of row) {
      if (tile.owner === playerIdx) {
        baseIncome += TERRAIN_DEFS[tile.terrain].income;
      }
    }
  }
  const rulesIncomeMult = initialState.rules?.incomeMultiplier ?? 1;
  const difficulty: DifficultyId = initialState.difficulty ?? 'standard';
  const diffMult =
    initialState.mode === 'puzzle'
      ? 1
      : difficulty === 'story' && playerIdx === 0 && !player.ai
        ? 1.25
        : difficulty === 'commander' && (playerIdx !== 0 || Boolean(player.ai))
          ? 1.15
          : 1;
  const income = Math.round((baseIncome * rulesIncomeMult * diffMult) / 50) * 50;
  let funds = player.funds + income;

  events.push({
    type: 'TurnStarted',
    day: initialState.day,
    playerIndex: playerIdx,
    income
  });

  // 2. 刷新行动标记 + 建筑自动维修（常规至多 2 可视 HP，齿轮夫人铸造厂 3 HP）与免费油弹补满
  units = units.map((u) => {
    if (u.owner !== playerIdx) {
      return u;
    }
    const baseUnit: UnitState = { ...u, acted: false, relentlessUsed: false };
    if (baseUnit.loadedInId) {
      return baseUnit;
    }

    const tile = tiles[baseUnit.pos.y]?.[baseUnit.pos.x];
    const unitDef = UNIT_DEFS[baseUnit.type];
    if (!tile || tile.owner !== playerIdx) {
      return baseUnit;
    }
    const terrainDef = TERRAIN_DEFS[tile.terrain];
    if (!terrainDef.repairMoveTypes.includes(unitDef.moveType)) {
      return baseUnit;
    }

    let nextHp = baseUnit.hp;
    const repairSteps = getFactoryRepairSteps(settledInput, playerIdx, tile.terrain);
    const costPerVisualHp = Math.floor(getUnitStrategicBaseValue(baseUnit) / 10);
    for (let step = 0; step < repairSteps && nextHp < 100; step++) {
      if (funds >= costPerVisualHp) {
        funds -= costPerVisualHp;
        nextHp = Math.min(100, nextHp + 10);
      }
    }

    return {
      ...baseUnit,
      hp: nextHp,
      fuel: unitDef.maxFuel,
      ammo: unitDef.maxAmmo
    };
  });

  // 3. 补给车六角 6 邻格自动补满友军油弹 + 克劳迪娅/齿轮夫人座驾随行抢修
  const sups = units.filter((u) => u.owner === playerIdx && u.type === 'SUP' && !u.loadedInId);
  for (const sup of sups) {
    units = units.map((u) => {
      if (
        u.owner === playerIdx &&
        !u.loadedInId &&
        u.id !== sup.id &&
        hexDistance(sup.pos, u.pos) === 1
      ) {
        const def = UNIT_DEFS[u.type];
        events.push({
          type: 'UnitSupplied',
          unitId: u.id,
          sourceUnitId: sup.id,
          pos: u.pos
        });
        return { ...u, fuel: def.maxFuel, ammo: def.maxAmmo };
      }
      return u;
    });
  }

  const hasClaudiaCo = isCoVehicleAlive(initialState, playerIdx, 'claudia');
  const hasCogCo = isCoVehicleAlive(initialState, playerIdx, 'cog');
  if (hasClaudiaCo || hasCogCo) {
    const healers = units.filter(
      (u) =>
        u.owner === playerIdx &&
        !u.loadedInId &&
        (u.isCoVehicle === 'claudia' || u.isCoVehicle === 'cog')
    );
    for (const healer of healers) {
      const isClaudia = healer.isCoVehicle === 'claudia';
      units = units.map((u) => {
        if (
          u.owner === playerIdx &&
          !u.loadedInId &&
          u.id !== healer.id &&
          hexDistance(healer.pos, u.pos) === 1
        ) {
          const def = UNIT_DEFS[u.type];
          const nextHp = Math.min(100, u.hp + 10);
          if (isClaudia) {
            events.push({
              type: 'UnitSupplied',
              unitId: u.id,
              sourceUnitId: healer.id,
              pos: u.pos
            });
            return { ...u, hp: nextHp, fuel: def.maxFuel, ammo: def.maxAmmo };
          }
          return { ...u, hp: nextHp };
        }
        return u;
      });
    }
  }

  const hasArielCo = isCoVehicleAlive(initialState, playerIdx, 'ariel');
  if (hasArielCo) {
    const arielUnits = units.filter(
      (u) => u.owner === playerIdx && !u.loadedInId && u.isCoVehicle === 'ariel'
    );
    for (const arielVeh of arielUnits) {
      units = units.map((u) => {
        if (
          u.owner === playerIdx &&
          !u.loadedInId &&
          u.id !== arielVeh.id &&
          hexDistance(arielVeh.pos, u.pos) === 1
        ) {
          const def = UNIT_DEFS[u.type];
          events.push({
            type: 'UnitSupplied',
            unitId: u.id,
            sourceUnitId: arielVeh.id,
            pos: u.pos
          });
          return { ...u, fuel: def.maxFuel, ammo: def.maxAmmo };
        }
        return u;
      });
    }
  }

  // 4. 空军每日待机油耗，燃料归零坠毁（含赛琳/座驾免油耗与战损联动）
  const survivingUnits: UnitState[] = [];
  let nextTiles = tiles;
  let nextStats = initialState.stats;
  player = { ...player, funds };
  for (const u of units) {
    if (u.owner !== playerIdx || u.loadedInId) {
      survivingUnits.push(u);
      continue;
    }
    const fuelCost = getEffectiveDailyFuelCost(settledInput, u);
    if (fuelCost <= 0) {
      survivingUnits.push(u);
      continue;
    }
    const remainingFuel = u.fuel - fuelCost;
    if (remainingFuel <= 0) {
      nextTiles = resetCaptureOnLeave(nextTiles, u.pos);
      events.push({
        type: 'UnitDestroyed',
        unitId: u.id,
        unitType: u.type,
        owner: u.owner,
        pos: u.pos,
        reason: 'fuel'
      });
      nextStats = addPlayerStats(nextStats, u.owner, {
        unitsLost: 1,
        ownValueLost: getUnitStrategicBaseValue(u)
      });
      player = applyDestroyedUnitCoEffects(player, u, initialState.day, claudiaD2dActive, events);
    } else {
      survivingUnits.push({ ...u, fuel: remainingFuel });
    }
  }

  const closing = computeClosingFrontline(initialState);
  let finalSurvivingUnits = survivingUnits;
  if (closing.enabled && closing.activeKeySet.size > 0) {
    const erodedIds: string[] = [];
    finalSurvivingUnits = survivingUnits.map((u) => {
      if (u.owner !== playerIdx || u.loadedInId) return u;
      if (!closing.activeKeySet.has(coordKey(u.pos))) return u;
      const nextHp = Math.max(CLOSING_FRONTLINE_MIN_HP, u.hp - CLOSING_FRONTLINE_EROSION_HP);
      if (nextHp < u.hp) {
        erodedIds.push(u.id);
        return { ...u, hp: nextHp };
      }
      return u;
    });
    if (erodedIds.length > 0) {
      events.push({
        type: 'ClosingFrontlineEroded',
        playerIndex: playerIdx,
        ringDepth: closing.activeRingDepth,
        affectedUnitIds: erodedIds,
        damage: CLOSING_FRONTLINE_EROSION_HP
      });
    }
  }

  const players = initialState.players.map((p, idx) => (idx === playerIdx ? player : p));
  const settledState: GameState = {
    ...initialState,
    tiles: nextTiles,
    units: finalSurvivingUnits,
    players,
    stats: nextStats
  };

  const settledWithBoss =
    settledState.boss && settledState.activePlayer === settledState.boss.owner
      ? runRailBossTurnStart(settledState, events)
      : settledState;
  if (settledWithBoss.winner !== null) {
    return settledWithBoss;
  }

  const rout = resolveRoutWinner(settledWithBoss);
  if (rout.winner !== null && rout.winReason !== null) {
    events.push({
      type: 'MatchEnded',
      winner: rout.winner,
      reason: rout.winReason
    });
    return {
      ...settledWithBoss,
      winner: rout.winner,
      winReason: rout.winReason
    };
  }

  return settledWithBoss;
}

/**
 * 从地图配置初始化对局状态，并立即执行 Day 1 Player 0 回合开始结算。
 */
export function createInitialStateFromMap(
  spec: MapSpec,
  seed = 20261124,
  rulesConfig?: MatchRulesConfig
): GameState {
  const [width, height] = spec.size;
  const parsed = parseAsciiTerrain(spec.size, spec.rows);

  const tiles: TileState[][] = parsed.map((row) =>
    row.map((cell) => ({
      terrain: cell.terrain,
      owner: cell.owner,
      captureProgress: 0,
      ...(cell.terrain === 'pipe_seam' ? { seamHp: 99 } : {})
    }))
  );

  let nextUnitSeq = 1;
  const units: UnitState[] = (spec.units ?? []).map((u) => {
    const def = UNIT_DEFS[u.type];
    return {
      id: `u_${nextUnitSeq++}`,
      type: u.type,
      owner: u.owner,
      pos: { x: u.pos[0], y: u.pos[1] },
      hp: u.hp ?? 100,
      fuel: u.fuel ?? def.maxFuel,
      ammo: u.ammo !== undefined ? u.ammo : def.maxAmmo,
      acted: false,
      ...(u.isCoVehicle ? { isCoVehicle: u.isCoVehicle } : {}),
      cargoIds: [],
      loadedInId: null
    };
  });

  const difficulty: DifficultyId = rulesConfig?.difficulty ?? 'standard';
  const normalizedRules: NormalizedMatchRules = {
    incomeMultiplier:
      rulesConfig?.incomeMultiplier !== undefined && Number.isFinite(rulesConfig.incomeMultiplier)
        ? Math.max(0, Math.min(4, rulesConfig.incomeMultiplier))
        : 1,
    maxDays: rulesConfig?.maxDays ?? null,
    coPowersDisabled: Boolean(rulesConfig?.coPowersDisabled),
    fixedZeroLuck: Boolean(rulesConfig?.fixedZeroLuck || spec.mode === 'puzzle'),
    closingFrontline: Boolean(rulesConfig?.closingFrontline && spec.mode !== 'puzzle'),
    bannedUnits: [...new Set(rulesConfig?.bannedUnits ?? [])]
  };

  const players: PlayerState[] = spec.players.map((p, idx) => {
    const coOverride = rulesConfig?.playerCosOverride?.[idx];
    const primaryCo = coOverride?.[0] ?? ((p.cos[0] as CoId | undefined) ?? 'blaze');
    const secondaryCo =
      coOverride !== undefined
        ? coOverride[1]
        : ((p.cos[1] as CoId | undefined) ?? null);
    const funds =
      rulesConfig?.startingFunds !== undefined && Number.isFinite(rulesConfig.startingFunds)
        ? Math.max(0, Math.round(rulesConfig.startingFunds))
        : p.funds;
    return {
      index: idx,
      faction: p.faction,
      primaryCo,
      secondaryCo,
      funds,
      energy: emptyCoRecord(),
      powerUses: emptyCoRecord(),
      activePower: 'none',
      tagPhase: 'none',
      tagQueuedCo: null,
      tagPartnerCo: null,
      sevenRoll: null,
      movePenaltyTurns: 0,
      hasDeployedUnit: units.some((u) => u.owner === idx),
      freeSortiesUsed: 0,
      coDeployedOnce: emptyCoBoolRecord(),
      coRebuilds: emptyCoRecord(),
      coCooldownUntilDay: emptyCoRecord(),
      swappedThisTurn: false,
      hasActedThisTurn: false,
      ai: p.ai ?? null
    };
  });

  const initialWeather: WeatherType = rulesConfig?.weatherOverride ?? spec.weather ?? 'clear';
  const fogEnabled =
    rulesConfig?.fogOverride !== undefined && rulesConfig.fogOverride !== null
      ? rulesConfig.fogOverride
      : Boolean(spec.fogEnabled);
  const tagEnabled =
    rulesConfig?.tagOverride !== undefined && rulesConfig.tagOverride !== null
      ? rulesConfig.tagOverride
      : spec.tagEnabled ?? true;
  const partMaxHp = spec.boss?.partMaxHp ?? 99;
  const initialBoss: RailBossState | null = spec.boss
    ? {
        id: spec.boss.id,
        name: spec.boss.name,
        owner: spec.boss.owner ?? 1,
        railRow: spec.boss.railRow,
        targetStationX: spec.boss.targetStationX,
        parts: [
          {
            id: 'engine',
            name: '装甲车头',
            headX: spec.boss.startX,
            hp: partMaxHp,
            maxHp: partMaxHp
          },
          {
            id: 'boiler',
            name: '蒸汽锅炉车',
            headX: spec.boss.startX + 2,
            hp: partMaxHp,
            maxHp: partMaxHp
          },
          {
            id: 'turret',
            name: '巨炮炮塔车',
            headX: spec.boss.startX + 4,
            hp: partMaxHp,
            maxHp: partMaxHp
          }
        ],
        turretCooldown: 1,
        telegraphCenter: null
      }
    : null;

  const rawState: GameState = {
    mapId: spec.id,
    mode: spec.mode ?? 'skirmish',
    campaign: spec.campaign ?? null,
    puzzle: spec.puzzle ?? null,
    difficulty,
    rules: normalizedRules,
    day: 1,
    activePlayer: 0,
    width,
    height,
    fogEnabled,
    baseWeather: initialWeather,
    weather: initialWeather,
    weatherTurns: 0,
    tagEnabled,
    rngState: seed >>> 0,
    tiles,
    units,
    players,
    stats: spec.players.map(() => emptyPlayerStats()),
    winner: null,
    winReason: null,
    nextUnitSeq,
    boss: initialBoss
  };

  return runTurnStartSettlement(rawState, []);
}

/**
 * 在不消耗 RNG 的前提下计算单次攻防的最小/最大伤害预估（含 CO 被动、光环与幸运区间）。
 */
export function previewCombatForecast(
  state: GameState,
  unitId: string,
  fromPos: Coord,
  target: Coord
): CombatForecast | null {
  const attacker = state.units.find((u) => u.id === unitId && !u.loadedInId);
  if (!attacker || !inBounds(state, target)) {
    return null;
  }

  const moved = !sameCoord(attacker.pos, fromPos);
  const atkDef = UNIT_DEFS[attacker.type];
  if (atkDef.maxRange <= 0 || (atkDef.isIndirect && moved)) {
    return null;
  }

  const simAttacker: UnitState = moved ? { ...attacker, pos: fromPos } : attacker;
  const simState: GameState = moved
    ? {
        ...state,
        units: state.units.map((u) => (u.id === attacker.id ? simAttacker : u))
      }
    : state;

  const { minRange: atkMinRange, maxRange: atkMaxRange } = getEffectiveUnitRange(
    simState,
    simAttacker,
    fromPos
  );
  const dist = hexDistance(fromPos, target);
  if (dist < atkMinRange || dist > atkMaxRange) {
    return null;
  }

  const targetTile = simState.tiles[target.y]?.[target.x];
  const defender = getUnitAt(simState, target);

  if (defender && defender.owner !== attacker.owner) {
    const mods = computeStrikeModifiers(simState, simAttacker, fromPos, defender, target, false);
    if (!mods) {
      return null;
    }

    const defTile = simState.tiles[target.y]?.[target.x];
    const defStars = getEffectiveDefenseStars(simState, simAttacker, defTile);
    const defDef = UNIT_DEFS[defender.type];

    const minAtkPct = mods.atkPct + (mods.luckMin >= 7 ? mods.sevenCritBonusPct : 0);
    const maxAtkPct = mods.atkPct + (mods.luckMax >= 7 ? mods.sevenCritBonusPct : 0);

    let minDmg = calculateDamage({
      baseDamage: mods.baseDamage,
      atkPct: minAtkPct,
      luck: mods.luckMin,
      attackerHp: attacker.hp,
      defenderHp: defender.hp,
      defPct: mods.defPct,
      terrainStars: defStars,
      defenderMoveType: defDef.moveType
    });
    let maxDmg = calculateDamage({
      baseDamage: mods.baseDamage,
      atkPct: maxAtkPct,
      luck: mods.luckMax,
      attackerHp: attacker.hp,
      defenderHp: defender.hp,
      defPct: mods.defPct,
      terrainStars: defStars,
      defenderMoveType: defDef.moveType
    });

    if (
      attacker.isCoVehicle === 'blaze' &&
      dist === 1 &&
      !canBlazePushTargetTo(simState, fromPos, defender, target)
    ) {
      if (minDmg < defender.hp) {
        minDmg = Math.min(defender.hp, minDmg + 15);
      }
      if (maxDmg < defender.hp) {
        maxDmg = Math.min(defender.hp, maxDmg + 15);
      }
    }

    const defRange = getEffectiveUnitRange(simState, defender, target);
    let minCounter = 0;
    let maxCounter = 0;
    if (
      (!defDef.isIndirect || defender.isCoVehicle === 'hilda') &&
      dist >= defRange.minRange &&
      dist <= defRange.maxRange
    ) {
      const counterMods = computeStrikeModifiers(
        simState,
        defender,
        target,
        simAttacker,
        fromPos,
        false
      );
      if (counterMods) {
        const atkTile = simState.tiles[fromPos.y]?.[fromPos.x];
        const atkStars = getEffectiveDefenseStars(simState, defender, atkTile);
        const counterScale = getCounterDamageScale(simState, simAttacker, fromPos);
        const hpAfterMax = getCounterEffectiveHp(simState, defender, Math.max(0, defender.hp - maxDmg));
        const hpAfterMin = getCounterEffectiveHp(simState, defender, Math.max(0, defender.hp - minDmg));

        const minCounterAtkPct =
          counterMods.atkPct + (counterMods.luckMin >= 7 ? counterMods.sevenCritBonusPct : 0);
        const maxCounterAtkPct =
          counterMods.atkPct + (counterMods.luckMax >= 7 ? counterMods.sevenCritBonusPct : 0);

        minCounter =
          hpAfterMax > 0
            ? Math.floor(
                calculateDamage({
                  baseDamage: counterMods.baseDamage,
                  atkPct: minCounterAtkPct,
                  luck: counterMods.luckMin,
                  attackerHp: hpAfterMax,
                  defenderHp: attacker.hp,
                  defPct: counterMods.defPct,
                  terrainStars: atkStars,
                  defenderMoveType: atkDef.moveType
                }) * counterScale
              )
            : 0;
        maxCounter =
          hpAfterMin > 0
            ? Math.floor(
                calculateDamage({
                  baseDamage: counterMods.baseDamage,
                  atkPct: maxCounterAtkPct,
                  luck: counterMods.luckMax,
                  attackerHp: hpAfterMin,
                  defenderHp: attacker.hp,
                  defPct: counterMods.defPct,
                  terrainStars: atkStars,
                  defenderMoveType: atkDef.moveType
                }) * counterScale
              )
            : 0;
      }
    }

    return {
      minDmg,
      maxDmg,
      minCounter,
      maxCounter,
      defenderHp: defender.hp,
      isSeam: false
    };
  }

  if (targetTile?.terrain === 'pipe_seam' && (targetTile.seamHp ?? 0) > 0) {
    const seamMods = computeStrikeModifiers(simState, simAttacker, fromPos, null, target, true);
    if (!seamMods) {
      return null;
    }
    const seamHp = targetTile.seamHp ?? 99;
    const minAtkPct = seamMods.atkPct + (seamMods.luckMin >= 7 ? seamMods.sevenCritBonusPct : 0);
    const maxAtkPct = seamMods.atkPct + (seamMods.luckMax >= 7 ? seamMods.sevenCritBonusPct : 0);
    const minDmg = calculateDamage({
      baseDamage: seamMods.baseDamage,
      atkPct: minAtkPct,
      luck: seamMods.luckMin,
      attackerHp: attacker.hp,
      defenderHp: seamHp,
      defPct: 100,
      terrainStars: 0,
      defenderMoveType: UNIT_DEFS.LEV.moveType
    });
    const maxDmg = calculateDamage({
      baseDamage: seamMods.baseDamage,
      atkPct: maxAtkPct,
      luck: seamMods.luckMax,
      attackerHp: attacker.hp,
      defenderHp: seamHp,
      defPct: 100,
      terrainStars: 0,
      defenderMoveType: UNIT_DEFS.LEV.moveType
    });

    return {
      minDmg,
      maxDmg,
      minCounter: 0,
      maxCounter: 0,
      defenderHp: seamHp,
      isSeam: true
    };
  }

  const bossPart = getBossPartAt(simState, target);
  if (
    bossPart &&
    bossPart.hp > 0 &&
    simState.boss &&
    simState.boss.owner !== attacker.owner &&
    !defender
  ) {
    const bossMods = computeStrikeModifiers(
      simState,
      simAttacker,
      fromPos,
      null,
      target,
      false,
      true
    );
    if (!bossMods) {
      return null;
    }
    const minAtkPct = bossMods.atkPct + (bossMods.luckMin >= 7 ? bossMods.sevenCritBonusPct : 0);
    const maxAtkPct = bossMods.atkPct + (bossMods.luckMax >= 7 ? bossMods.sevenCritBonusPct : 0);
    const minDmg = calculateDamage({
      baseDamage: bossMods.baseDamage,
      atkPct: minAtkPct,
      luck: bossMods.luckMin,
      attackerHp: attacker.hp,
      defenderHp: bossPart.hp,
      defPct: 100,
      terrainStars: 0,
      defenderMoveType: UNIT_DEFS.LEV.moveType
    });
    const maxDmg = calculateDamage({
      baseDamage: bossMods.baseDamage,
      atkPct: maxAtkPct,
      luck: bossMods.luckMax,
      attackerHp: attacker.hp,
      defenderHp: bossPart.hp,
      defPct: 100,
      terrainStars: 0,
      defenderMoveType: UNIT_DEFS.LEV.moveType
    });
    return {
      minDmg,
      maxDmg,
      minCounter: 0,
      maxCounter: 0,
      defenderHp: bossPart.hp,
      isSeam: false,
      isBossPart: true,
      bossPartId: bossPart.id
    };
  }

  return null;
}

function getAttackableTargetsRange(
  state: GameState,
  unit: UnitState,
  fromPos: Coord
): { readonly minRange: number; readonly maxRange: number } {
  return getEffectiveUnitRange(state, unit, fromPos);
}

/**
 * 列出指定单位沿着合法 path 抵达终点后可执行的全部收尾指令。
 */
export function getAvailableUnitActions(
  state: GameState,
  unitId: string,
  path: readonly Coord[]
): AvailableUnitActions {
  const unit = state.units.find((u) => u.id === unitId && !u.loadedInId);
  if (!unit || unit.owner !== state.activePlayer || unit.acted || path.length === 0) {
    return {
      stopKind: null,
      canWait: false,
      attackTargets: [],
      canCapture: false,
      joinTargetId: null,
      loadTransportId: null,
      dropTargets: [],
      canSupply: false
    };
  }

  const dest = path[path.length - 1]!;
  const reachable = getReachableTiles(state, unitId);
  const reach = reachable.get(`${dest.x},${dest.y}`);
  if (!reach) {
    return {
      stopKind: null,
      canWait: false,
      attackTargets: [],
      canCapture: false,
      joinTargetId: null,
      loadTransportId: null,
      dropTargets: [],
      canSupply: false
    };
  }

  const moved = path.length > 1 || !sameCoord(unit.pos, dest);
  const occupant = getUnitAt(state, dest);

  if (reach.stopKind === 'join' && occupant) {
    return {
      stopKind: 'join',
      canWait: false,
      attackTargets: [],
      canCapture: false,
      joinTargetId: occupant.id,
      loadTransportId: null,
      dropTargets: [],
      canSupply: false
    };
  }

  if (reach.stopKind === 'load' && occupant) {
    return {
      stopKind: 'load',
      canWait: false,
      attackTargets: [],
      canCapture: false,
      joinTargetId: null,
      loadTransportId: occupant.id,
      dropTargets: [],
      canSupply: false
    };
  }

  const def = UNIT_DEFS[unit.type];
  const attackTargets = getAttackableTargets(state, unitId, dest, moved);
  const destTile = state.tiles[dest.y]?.[dest.x];
  const canCapture = Boolean(
    def.canCapture &&
      !unit.isCoVehicle &&
      destTile &&
      TERRAIN_DEFS[destTile.terrain].capturable &&
      destTile.owner !== unit.owner
  );

  const bossOccupied = getBossOccupiedKeys(state.boss);
  const dropTargets: { cargoId: string; dropPos: Coord }[] = [];
  if (unit.cargoIds.length > 0) {
    for (const cargoId of unit.cargoIds) {
      const cargo = state.units.find((u) => u.id === cargoId);
      if (!cargo) continue;
      const cargoDef = UNIT_DEFS[cargo.type];
      for (const dp of getHexNeighbors(dest, state.width, state.height)) {
        if (bossOccupied.has(coordKey(dp))) continue;
        const occ = getUnitAt(state, dp);
        if (occ && occ.id !== unit.id) continue;
        const tile = state.tiles[dp.y]?.[dp.x];
        if (!tile) continue;
        if (TERRAIN_DEFS[tile.terrain].moveCost[cargoDef.moveType] !== null) {
          dropTargets.push({ cargoId, dropPos: dp });
        }
      }
    }
  }

  let canSupply = false;
  if (unit.type === 'SUP') {
    canSupply = state.units.some(
      (u) =>
        u.owner === unit.owner &&
        !u.loadedInId &&
        u.id !== unit.id &&
        hexDistance(dest, u.pos) === 1
    );
  }

  return {
    stopKind: reach.stopKind,
    canWait: true,
    attackTargets,
    canCapture,
    joinTargetId: null,
    loadTransportId: null,
    dropTargets,
    canSupply
  };
}

function validateAndComputeMove(
  state: GameState,
  unitId: string,
  path: readonly Coord[]
): {
  unit: UnitState;
  fromPos: Coord;
  dest: Coord;
  steps: number;
  actualPath: readonly Coord[];
  trappedBy: UnitState | null;
} {
  const unit = state.units.find((u) => u.id === unitId && !u.loadedInId);
  if (!unit) {
    throw new Error(`Unit not found on board: ${unitId}`);
  }
  if (unit.owner !== state.activePlayer) {
    throw new Error(`Unit ${unitId} does not belong to activePlayer ${state.activePlayer}`);
  }
  if (unit.acted) {
    throw new Error(`Unit ${unitId} has already acted this turn`);
  }
  if (path.length === 0 || !sameCoord(path[0]!, unit.pos)) {
    throw new Error(`Invalid path start for unit ${unitId}`);
  }

  const fogActive = isEffectiveFogActive(state);
  const initialVision = fogActive ? computeVisionState(state, state.activePlayer) : null;
  const planningState = fogActive ? maskStateForViewer(state, state.activePlayer) : state;

  const def = UNIT_DEFS[unit.type];
  const ignoresZoc = doesUnitIgnoreZoc(planningState, unit);
  const enemyZocSet = ignoresZoc ? null : computeEnemyZocKeys(planningState, unit.owner);
  const bossOccupied = getBossOccupiedKeys(planningState.boss);
  let cost = 0;
  for (let i = 1; i < path.length; i++) {
    const prev = path[i - 1]!;
    const cur = path[i]!;
    if (!inBounds(planningState, cur) || hexDistance(prev, cur) !== 1) {
      throw new Error(`Non-adjacent path step at index ${i}`);
    }
    if (bossOccupied.has(coordKey(cur)) && def.moveType !== 'AIR') {
      throw new Error(`Cannot enter Boss carriage tile (${cur.x},${cur.y})`);
    }
    const tile = planningState.tiles[cur.y]?.[cur.x];
    if (!tile) {
      throw new Error(`Missing tile at (${cur.x},${cur.y})`);
    }
    if (def.noDrawbridge && tile.terrain === 'drawbridge') {
      throw new Error(`Unit ${unit.type} cannot enter drawbridge`);
    }
    const stepCost = getEffectiveTerrainMoveCost(planningState, unit, tile.terrain);
    if (stepCost === null) {
      throw new Error(`Impassable terrain ${tile.terrain} for ${unit.type}`);
    }
    const occ = getUnitAt(planningState, cur);
    if (occ && occ.owner !== unit.owner) {
      throw new Error(`Cannot pass through enemy unit at (${cur.x},${cur.y})`);
    }
    if (i < path.length - 1 && enemyZocSet?.has(coordKey(cur))) {
      throw new Error(`Cannot pass through enemy ZOC at (${cur.x},${cur.y})`);
    }
    cost += stepCost;
  }

  const maxMove = getEffectiveUnitMove(planningState, unit);
  const steps = path.length - 1;
  if (cost > maxMove || steps > unit.fuel) {
    throw new Error(`Move exceeds allowance (${cost}/${maxMove}) or fuel (${steps}/${unit.fuel})`);
  }

  const dest = path[path.length - 1]!;
  const reachable = getReachableTiles(planningState, unitId);
  if (!reachable.has(`${dest.x},${dest.y}`)) {
    throw new Error(`Destination (${dest.x},${dest.y}) is not a legal stop for ${unitId}`);
  }

  // 迷雾行军遭遇伏击检测：按真实状态依次走步，撞上不可见敌军或踏入隐蔽敌军控制区时就近安全刹停
  if (fogActive && initialVision) {
    const findSafeStopIdx = (startIdx: number): number => {
      let idx = startIdx;
      while (idx > 0) {
        const occ = getUnitAt(state, path[idx]!);
        if (!occ || occ.id === unit.id) {
          return idx;
        }
        idx -= 1;
      }
      return 0;
    };

    for (let i = 1; i < path.length; i++) {
      const cur = path[i]!;
      const realOcc = getUnitAt(state, cur);
      if (realOcc && realOcc.owner !== unit.owner && !initialVision.visibleUnitIds.has(realOcc.id)) {
        const stopIdx = findSafeStopIdx(i - 1);
        return {
          unit,
          fromPos: unit.pos,
          dest: path[stopIdx]!,
          steps: stopIdx,
          actualPath: path.slice(0, stopIdx + 1),
          trappedBy: realOcc
        };
      }
      if (!realOcc && i < path.length - 1 && !ignoresZoc) {
        const hiddenZocEnemy = state.units.find(
          (e) =>
            !e.loadedInId &&
            e.owner !== unit.owner &&
            !initialVision.visibleUnitIds.has(e.id) &&
            unitExertsZoc(e) &&
            hexDistance(cur, e.pos) === 1
        );
        if (hiddenZocEnemy) {
          const stopIdx = findSafeStopIdx(i);
          return {
            unit,
            fromPos: unit.pos,
            dest: path[stopIdx]!,
            steps: stopIdx,
            actualPath: path.slice(0, stopIdx + 1),
            trappedBy: hiddenZocEnemy
          };
        }
      }
    }
  }

  return { unit, fromPos: unit.pos, dest, steps, actualPath: path, trappedBy: null };
}

function moveCargoWithTransport(
  units: readonly UnitState[],
  transportId: string,
  dest: Coord
): UnitState[] {
  return units.map((u) =>
    u.loadedInId === transportId ? { ...u, pos: dest } : u
  );
}

/**
 * 纯函数确定性状态推进：解析单条行动指令并返回新状态与只读领域事件列表。
 */
export function applyCommand(
  state: GameState,
  cmd: Command
): { readonly state: GameState; readonly events: readonly DomainEvent[] } {
  if (state.winner !== null) {
    throw new Error(`Match already ended (winner=${state.winner})`);
  }

  const events: DomainEvent[] = [];

  if (cmd.type === 'EndTurn') {
    const curPlayer = state.players[state.activePlayer]!;

    // Tag Power 第一回合结束 -> 跳过敌方回合、不计天数/收入/维修/空军油耗，副将自动接力 SCOP 并刷新全军行动
    if (curPlayer.tagPhase === 'turn1') {
      const queuedCo = curPlayer.tagQueuedCo;
      if (queuedCo && isCoVehicleAlive(state, state.activePlayer, queuedCo)) {
        const nextPrimary = queuedCo;
        const nextSecondary =
          curPlayer.primaryCo === nextPrimary ? curPlayer.secondaryCo : curPlayer.primaryCo;
        const swappedPlayers = state.players.map((p, idx) =>
          idx === state.activePlayer
            ? {
                ...p,
                primaryCo: nextPrimary,
                secondaryCo: nextSecondary,
                activePower: 'scop' as const,
                tagPhase: 'turn2' as const,
                tagQueuedCo: null,
                tagPartnerCo: nextSecondary,
                sevenRoll: null,
                swappedThisTurn: true,
                hasActedThisTurn: false
              }
            : p
        );
        const refreshedUnits = state.units.map((u) =>
          u.owner === state.activePlayer ? { ...u, acted: false, relentlessUsed: false } : u
        );
        const tagPreState: GameState = {
          ...state,
          players: swappedPlayers,
          units: refreshedUnits
        };
        const tagRng = createRng(tagPreState.rngState);
        const immediate = resolvePowerImmediateEffects(
          tagPreState,
          state.activePlayer,
          nextPrimary,
          'scop',
          tagRng
        );
        const coDef = CO_DEFS[nextPrimary];
        events.push({
          type: 'TagTurnStarted',
          day: state.day,
          playerIndex: state.activePlayer,
          primaryCo: nextPrimary,
          partnerCo: nextSecondary,
          powerName: coDef.scopName,
          tagline: coDef.tagline,
          ...(immediate.sevenRoll !== undefined ? { sevenRoll: immediate.sevenRoll } : {}),
          ...(immediate.drilledCoords.length > 0 ? { drilledCoords: immediate.drilledCoords } : {}),
          ...(immediate.spawnedUnitIds.length > 0 ? { spawnedUnitIds: immediate.spawnedUnitIds } : {})
        });
        return { state: immediate.state, events };
      }

      // 若副将座驾已在 Tag 第一回合阵亡，清除 Tag 态并走常规换回合
      const clearedState: GameState = {
        ...state,
        players: state.players.map((p, idx) =>
          idx === state.activePlayer
            ? {
                ...p,
                tagPhase: 'none',
                tagQueuedCo: null,
                tagPartnerCo: null,
                activePower: 'none',
                sevenRoll: null
              }
            : p
        )
      };
      const nextPlayer = (clearedState.activePlayer + 1) % clearedState.players.length;
      const nextDay = nextPlayer === 0 ? clearedState.day + 1 : clearedState.day;
      const campaignEnded = checkCampaignDayTransition(clearedState, nextPlayer, nextDay, events);
      if (campaignEnded) {
        return { state: campaignEnded, events };
      }
      let nextWeather = clearedState.weather;
      let nextWeatherTurns = clearedState.weatherTurns;
      if (nextPlayer === 0 && nextWeatherTurns > 0) {
        nextWeatherTurns -= 1;
        if (nextWeatherTurns <= 0) {
          nextWeather = clearedState.baseWeather ?? 'clear';
          nextWeatherTurns = 0;
        }
      }
      const rotatedState: GameState = {
        ...clearedState,
        day: nextDay,
        activePlayer: nextPlayer,
        weather: nextWeather,
        weatherTurns: nextWeatherTurns,
        players: clearedState.players.map((p, idx) =>
          idx === clearedState.activePlayer
            ? { ...p, movePenaltyTurns: Math.max(0, p.movePenaltyTurns - 1) }
            : p
        )
      };
      return { state: runTurnStartSettlement(rotatedState, events), events };
    }

    const nextPlayer = (state.activePlayer + 1) % state.players.length;
    const nextDay = nextPlayer === 0 ? state.day + 1 : state.day;
    const campaignEnded = checkCampaignDayTransition(state, nextPlayer, nextDay, events);
    if (campaignEnded) {
      return { state: campaignEnded, events };
    }
    let nextWeather = state.weather;
    let nextWeatherTurns = state.weatherTurns;
    if (nextPlayer === 0 && nextWeatherTurns > 0) {
      nextWeatherTurns -= 1;
      if (nextWeatherTurns <= 0) {
        nextWeather = state.baseWeather ?? 'clear';
        nextWeatherTurns = 0;
      }
    }
    const rotatedState: GameState = {
      ...state,
      day: nextDay,
      activePlayer: nextPlayer,
      weather: nextWeather,
      weatherTurns: nextWeatherTurns,
      players: state.players.map((p, idx) =>
        idx === state.activePlayer
          ? { ...p, movePenaltyTurns: Math.max(0, p.movePenaltyTurns - 1) }
          : p
      )
    };
    const settled = runTurnStartSettlement(rotatedState, events);
    return { state: settled, events };
  }

  if (cmd.type === 'SwapCo') {
    if (!canSwapCoNow(state, state.activePlayer)) {
      throw new Error(`SwapCo is only allowed once per turn before any action`);
    }
    const activeP = state.players[state.activePlayer]!;
    const nextPrimary = activeP.secondaryCo!;
    const nextSecondary = activeP.primaryCo;
    events.push({
      type: 'CoSwapped',
      playerIndex: state.activePlayer,
      primaryCo: nextPrimary,
      secondaryCo: nextSecondary,
      reason: 'manual'
    });
    return {
      state: {
        ...state,
        players: state.players.map((p, idx) =>
          idx === state.activePlayer
            ? {
                ...p,
                primaryCo: nextPrimary,
                secondaryCo: nextSecondary,
                swappedThisTurn: true
              }
            : p
        )
      },
      events
    };
  }

  if (cmd.type === 'DeployCo') {
    const hqPos = findOwnedHqPos(state, state.activePlayer);
    if (!hqPos) {
      throw new Error(`Player ${state.activePlayer} does not control an HQ`);
    }
    if (getBossOccupiedKeys(state.boss).has(coordKey(hqPos))) {
      throw new Error(`HQ (${hqPos.x},${hqPos.y}) is occupied by Boss`);
    }
    const statuses = getPlayerCoHangarStatuses(state, state.activePlayer);
    const slot = statuses.find((s) => s.coId === cmd.coId);
    if (!slot || !slot.canDeploy) {
      throw new Error(`CO ${cmd.coId} cannot be deployed at HQ right now`);
    }
    const coDef = CO_DEFS[cmd.coId];
    const benchDef = UNIT_DEFS[coDef.vehicleBenchmark];
    const activeP = state.players[state.activePlayer]!;
    const isFirstDeploy = !activeP.coDeployedOnce[cmd.coId];

    const newUnit: UnitState = {
      id: `u_${state.nextUnitSeq}`,
      type: coDef.vehicleBenchmark,
      owner: state.activePlayer,
      pos: hqPos,
      hp: 100,
      fuel: benchDef.maxFuel,
      ammo: benchDef.maxAmmo,
      acted: true,
      isCoVehicle: cmd.coId,
      cargoIds: [],
      loadedInId: null
    };

    events.push({
      type: 'CoDeployed',
      unitId: newUnit.id,
      coId: cmd.coId,
      owner: state.activePlayer,
      pos: hqPos,
      cost: slot.cost
    });

    return {
      state: {
        ...state,
        nextUnitSeq: state.nextUnitSeq + 1,
        units: [...state.units, newUnit],
        players: state.players.map((p, idx) =>
          idx === state.activePlayer
            ? {
                ...p,
                funds: p.funds - slot.cost,
                hasDeployedUnit: true,
                hasActedThisTurn: true,
                freeSortiesUsed: isFirstDeploy ? p.freeSortiesUsed + 1 : p.freeSortiesUsed,
                coDeployedOnce: { ...p.coDeployedOnce, [cmd.coId]: true }
              }
            : p
        )
      },
      events
    };
  }

  if (cmd.type === 'Build') {
    const tile = inBounds(state, cmd.pos) ? state.tiles[cmd.pos.y]?.[cmd.pos.x] : undefined;
    if (!tile || tile.owner !== state.activePlayer) {
      throw new Error(`Cannot build at unowned tile (${cmd.pos.x},${cmd.pos.y})`);
    }
    if (getUnitAt(state, cmd.pos) || getBossOccupiedKeys(state.boss).has(coordKey(cmd.pos))) {
      throw new Error(`Build tile (${cmd.pos.x},${cmd.pos.y}) is occupied`);
    }
    const allowedMoveTypes = getEffectiveTileBuildMoveTypes(state, tile, state.activePlayer);
    const unitDef = UNIT_DEFS[cmd.unitType];
    if (state.rules?.bannedUnits?.includes(cmd.unitType)) {
      throw new Error(`Unit ${cmd.unitType} is banned by match rules`);
    }
    if (!allowedMoveTypes.includes(unitDef.moveType)) {
      throw new Error(`${tile.terrain} cannot build ${cmd.unitType}`);
    }
    const buildCost = getEffectiveUnitBuildCost(state, state.activePlayer, cmd.unitType);
    const activeP = state.players[state.activePlayer]!;
    if (activeP.funds < buildCost) {
      throw new Error(`Insufficient funds (${activeP.funds} < ${buildCost}) to build ${cmd.unitType}`);
    }

    const activePwr = getActivePowerState(state, state.activePlayer);
    const readyOnSpawn = activePwr?.coId === 'cog' && activePwr.level === 'cop';

    const newUnit: UnitState = {
      id: `u_${state.nextUnitSeq}`,
      type: cmd.unitType,
      owner: state.activePlayer,
      pos: { x: cmd.pos.x, y: cmd.pos.y },
      hp: 100,
      fuel: unitDef.maxFuel,
      ammo: unitDef.maxAmmo,
      acted: !readyOnSpawn,
      cargoIds: [],
      loadedInId: null
    };

    events.push({
      type: 'UnitBuilt',
      unitId: newUnit.id,
      unitType: newUnit.type,
      owner: newUnit.owner,
      pos: newUnit.pos,
      cost: buildCost
    });

    return {
      state: {
        ...state,
        nextUnitSeq: state.nextUnitSeq + 1,
        units: [...state.units, newUnit],
        players: state.players.map((p, idx) =>
          idx === state.activePlayer
            ? {
                ...p,
                funds: p.funds - buildCost,
                hasDeployedUnit: true,
                hasActedThisTurn: true
              }
            : p
        )
      },
      events
    };
  }

  if (cmd.type === 'ActivatePower') {
    if (!canActivatePowerNow(state, cmd.kind, state.activePlayer)) {
      throw new Error(`Cannot activate ${cmd.kind} power right now`);
    }
    const activeP = state.players[state.activePlayer]!;
    const pri = activeP.primaryCo;
    const sec = activeP.secondaryCo;
    const level: 'cop' | 'scop' = cmd.kind === 'cop' ? 'cop' : 'scop';
    const isTag = cmd.kind === 'tag';

    const nextEnergy = { ...activeP.energy };
    if (cmd.kind === 'cop') {
      const req = getRequiredPowerStars(activeP, pri, 'cop');
      nextEnergy[pri] = Math.max(0, Math.round(((nextEnergy[pri] ?? 0) - req) * 10000) / 10000);
    } else if (cmd.kind === 'scop') {
      nextEnergy[pri] = 0;
    } else {
      nextEnergy[pri] = 0;
      if (sec) {
        nextEnergy[sec] = 0;
      }
    }

    const nextPowerUses = {
      ...activeP.powerUses,
      [pri]: (activeP.powerUses[pri] ?? 0) + 1,
      ...(isTag && sec ? { [sec]: (activeP.powerUses[sec] ?? 0) + 1 } : {})
    };

    const preEffectState: GameState = {
      ...state,
      stats: isTag
        ? addPlayerStats(state.stats, state.activePlayer, { tagPowersActivated: 1 })
        : state.stats,
      players: state.players.map((p, idx) =>
        idx === state.activePlayer
          ? {
              ...p,
              energy: nextEnergy,
              powerUses: nextPowerUses,
              activePower: level,
              tagPhase: isTag ? ('turn1' as const) : ('none' as const),
              tagQueuedCo: isTag ? sec : null,
              tagPartnerCo: isTag ? sec : null,
              sevenRoll: null,
              hasActedThisTurn: true
            }
          : p
      )
    };

    const pwrRng = createRng(preEffectState.rngState);
    const outcome = resolvePowerImmediateEffects(
      preEffectState,
      state.activePlayer,
      pri,
      level,
      pwrRng
    );
    const coDef = CO_DEFS[pri];
    const synergy = isTag ? getTagSynergyInfo(pri, sec) : null;
    events.push({
      type: 'PowerActivated',
      playerIndex: state.activePlayer,
      coId: pri,
      ...(isTag && sec ? { secondaryCoId: sec } : {}),
      kind: cmd.kind,
      powerName: level === 'cop' ? coDef.copName : coDef.scopName,
      tagline: coDef.tagline,
      ...(synergy ? { tagSynergyName: synergy.name, tagSynergyBonusPct: synergy.bonusPct } : {}),
      ...(outcome.sevenRoll !== undefined ? { sevenRoll: outcome.sevenRoll } : {}),
      ...(outcome.raisedCoords.length > 0 ? { raisedCoords: outcome.raisedCoords } : {}),
      ...(outcome.drilledCoords.length > 0 ? { drilledCoords: outcome.drilledCoords } : {}),
      ...(outcome.spawnedUnitIds.length > 0 ? { spawnedUnitIds: outcome.spawnedUnitIds } : {})
    });

    return { state: outcome.state, events };
  }

  // 所有基于单位行动的指令
  const { unit, fromPos, dest, steps, actualPath, trappedBy } = validateAndComputeMove(
    state,
    cmd.unitId,
    cmd.path
  );
  const moved = steps > 0;
  let nextTiles = moved ? resetCaptureOnLeave(state.tiles, fromPos) : state.tiles;
  if (moved) {
    events.push({ type: 'UnitMoved', unitId: unit.id, path: actualPath });
  }

  if (trappedBy) {
    events.push({
      type: 'UnitTrapped',
      unitId: unit.id,
      owner: unit.owner,
      stopPos: dest,
      blockerPos: trappedBy.pos,
      blockerUnitId: trappedBy.id
    });
    let nextUnits = state.units.map((u) =>
      u.id === unit.id ? { ...u, pos: dest, fuel: u.fuel - steps, acted: true } : u
    );
    nextUnits = moveCargoWithTransport(nextUnits, unit.id, dest);
    return {
      state: {
        ...state,
        tiles: nextTiles,
        units: nextUnits,
        players: markPlayerActed(state.players, state.activePlayer)
      },
      events
    };
  }

  if (cmd.type === 'Move' || cmd.type === 'Wait') {
    if (getUnitAt(state, dest) && !sameCoord(fromPos, dest)) {
      throw new Error(`Wait destination (${dest.x},${dest.y}) is occupied`);
    }
    const restHeal = cmd.type === 'Wait' && !moved ? getStationaryRestHeal(state, unit, dest) : 0;
    const nextHp = Math.min(100, unit.hp + restHeal);
    if (restHeal > 0) {
      events.push({
        type: 'UnitRestHealed',
        unitId: unit.id,
        owner: unit.owner,
        pos: dest,
        amount: restHeal,
        newHp: nextHp,
        inOwnedBuilding: isOwnedGarrisonForUnit(nextTiles[dest.y]?.[dest.x], unit)
      });
    }
    let nextUnits = state.units.map((u) =>
      u.id === unit.id
        ? { ...u, pos: dest, hp: nextHp, fuel: u.fuel - steps, acted: true }
        : u
    );
    nextUnits = moveCargoWithTransport(nextUnits, unit.id, dest);
    return {
      state: {
        ...state,
        tiles: nextTiles,
        units: nextUnits,
        players: markPlayerActed(state.players, state.activePlayer)
      },
      events
    };
  }

  if (cmd.type === 'Capture') {
    const tile = nextTiles[dest.y]?.[dest.x];
    const unitDef = UNIT_DEFS[unit.type];
    if (!unitDef.canCapture || unit.isCoVehicle || !tile || !TERRAIN_DEFS[tile.terrain].capturable) {
      throw new Error(`Unit ${unit.id} cannot capture at (${dest.x},${dest.y})`);
    }
    if (tile.owner === unit.owner) {
      throw new Error(`Tile (${dest.x},${dest.y}) already owned by player ${unit.owner}`);
    }
    if (getUnitAt(state, dest) && !sameCoord(fromPos, dest)) {
      throw new Error(`Capture destination (${dest.x},${dest.y}) is occupied`);
    }

    const nextUnits = state.units.map((u) =>
      u.id === unit.id ? { ...u, pos: dest, fuel: u.fuel - steps, acted: true } : u
    );

    let nextPlayersAfterCap = markPlayerActed(state.players, state.activePlayer);
    const newProgress = tile.captureProgress + getEffectiveCaptureDelta(state, unit);
    if (newProgress >= 20) {
      const wasHq = tile.terrain === 'hq';
      const prevOwner = tile.owner;
      nextTiles = withUpdatedTile(nextTiles, dest, () => ({
        terrain: wasHq ? 'city' : tile.terrain,
        owner: unit.owner,
        captureProgress: 0
      }));
      events.push({
        type: 'TileCaptured',
        pos: dest,
        previousOwner: prevOwner,
        newOwner: unit.owner,
        wasHq
      });

      const riskCap = evaluateRiskRewardBounty(state, unit.owner, dest, 'bold_capture');
      if (riskCap.triggered) {
        nextPlayersAfterCap = nextPlayersAfterCap.map((p) =>
          p.index === unit.owner ? { ...p, funds: p.funds + riskCap.bonusFunds } : p
        );
        events.push({
          type: 'RiskRewardBounty',
          playerIndex: unit.owner,
          kind: 'bold_capture',
          bonusFunds: riskCap.bonusFunds,
          pos: dest
        });
      }
      nextPlayersAfterCap = advanceTacticalChain(
        state,
        nextPlayersAfterCap,
        unit.owner,
        'capture',
        dest,
        events
      );

      const bossTurretAlive =
        state.boss !== null && state.boss.parts.some((p) => p.id === 'turret' && p.hp > 0);
      if (wasHq && !bossTurretAlive) {
        events.push({
          type: 'MatchEnded',
          winner: unit.owner,
          reason: 'hq_captured'
        });
        return {
          state: {
            ...state,
            tiles: nextTiles,
            units: nextUnits,
            players: nextPlayersAfterCap,
            winner: unit.owner,
            winReason: 'hq_captured'
          },
          events
        };
      }
    } else {
      nextTiles = withUpdatedTile(nextTiles, dest, (t) => ({
        ...t,
        captureProgress: newProgress
      }));
      events.push({
        type: 'TileCaptureProgress',
        pos: dest,
        owner: unit.owner,
        progress: newProgress
      });
    }

    return {
      state: {
        ...state,
        tiles: nextTiles,
        units: nextUnits,
        players: nextPlayersAfterCap
      },
      events
    };
  }

  if (cmd.type === 'Join') {
    const target = state.units.find((u) => u.id === cmd.targetUnitId && !u.loadedInId);
    if (!target || !sameCoord(target.pos, dest) || target.owner !== unit.owner || target.id === unit.id) {
      throw new Error(`Invalid Join target ${cmd.targetUnitId} at (${dest.x},${dest.y})`);
    }
    if (
      target.type !== unit.type ||
      (target.hp >= 100 && unit.hp >= 100) ||
      target.isCoVehicle ||
      unit.isCoVehicle
    ) {
      throw new Error(`Units ${unit.id} and ${target.id} cannot join`);
    }

    const unitDef = UNIT_DEFS[unit.type];
    const visualSum = visualHp(unit.hp) + visualHp(target.hp);
    const excessVisual = Math.max(0, visualSum - 10);
    const refund = Math.floor((excessVisual / 10) * unitDef.cost);
    const combinedHp = Math.min(100, unit.hp + target.hp);
    const remainingFuel = Math.max(target.fuel, unit.fuel - steps);
    const combinedAmmo =
      unitDef.maxAmmo === null ? null : Math.max(target.ammo ?? 0, unit.ammo ?? 0);

    const nextUnits = state.units
      .filter((u) => u.id !== unit.id)
      .map((u) =>
        u.id === target.id
          ? { ...u, hp: combinedHp, fuel: remainingFuel, ammo: combinedAmmo, acted: true }
          : u
      );
    const nextPlayers = state.players.map((p, idx) =>
      idx === unit.owner ? { ...p, funds: p.funds + refund } : p
    );

    events.push({
      type: 'UnitJoined',
      absorbedUnitId: unit.id,
      survivorUnitId: target.id,
      pos: dest,
      newHp: combinedHp,
      refundFunds: refund
    });

    return {
      state: {
        ...state,
        tiles: nextTiles,
        units: nextUnits,
        players: markPlayerActed(nextPlayers, state.activePlayer)
      },
      events
    };
  }

  if (cmd.type === 'Load') {
    const transport = state.units.find((u) => u.id === cmd.transportUnitId && !u.loadedInId);
    if (!transport || !sameCoord(transport.pos, dest) || transport.owner !== unit.owner) {
      throw new Error(`Invalid Load transport ${cmd.transportUnitId} at (${dest.x},${dest.y})`);
    }
    const transDef = UNIT_DEFS[transport.type];
    if (
      unit.isCoVehicle ||
      transport.cargoIds.length >= transDef.carryCapacity ||
      !transDef.carryMoveTypes.includes(UNIT_DEFS[unit.type].moveType)
    ) {
      throw new Error(`Transport ${transport.id} cannot load ${unit.id}`);
    }

    const nextUnits = state.units.map((u) => {
      if (u.id === unit.id) {
        return { ...u, pos: dest, fuel: u.fuel - steps, acted: true, loadedInId: transport.id };
      }
      if (u.id === transport.id) {
        return { ...u, cargoIds: [...u.cargoIds, unit.id] };
      }
      return u;
    });

    events.push({
      type: 'UnitLoaded',
      unitId: unit.id,
      transportUnitId: transport.id,
      pos: dest
    });

    return {
      state: {
        ...state,
        tiles: nextTiles,
        units: nextUnits,
        players: markPlayerActed(state.players, state.activePlayer)
      },
      events
    };
  }

  if (cmd.type === 'Drop') {
    if (getUnitAt(state, dest) && !sameCoord(fromPos, dest)) {
      throw new Error(`Drop move destination (${dest.x},${dest.y}) is occupied`);
    }
    if (!unit.cargoIds.includes(cmd.cargoUnitId)) {
      throw new Error(`Transport ${unit.id} is not carrying ${cmd.cargoUnitId}`);
    }
    const cargo = state.units.find((u) => u.id === cmd.cargoUnitId);
    if (!cargo || !inBounds(state, cmd.dropPos) || hexDistance(dest, cmd.dropPos) !== 1) {
      throw new Error(`Invalid Drop position (${cmd.dropPos.x},${cmd.dropPos.y})`);
    }
    const occAtDrop = getUnitAt(state, cmd.dropPos);
    if ((occAtDrop && occAtDrop.id !== unit.id) || getBossOccupiedKeys(state.boss).has(coordKey(cmd.dropPos))) {
      throw new Error(`Drop target (${cmd.dropPos.x},${cmd.dropPos.y}) is occupied`);
    }
    const dropTile = nextTiles[cmd.dropPos.y]?.[cmd.dropPos.x];
    if (!dropTile || getEffectiveTerrainMoveCost(state, cargo, dropTile.terrain) === null) {
      throw new Error(`Cargo ${cargo.type} cannot drop onto ${dropTile?.terrain ?? 'oob'}`);
    }

    let nextUnits = state.units.map((u) => {
      if (u.id === unit.id) {
        return {
          ...u,
          pos: dest,
          fuel: u.fuel - steps,
          acted: true,
          cargoIds: u.cargoIds.filter((id) => id !== cargo.id)
        };
      }
      if (u.id === cargo.id) {
        return { ...u, pos: cmd.dropPos, loadedInId: null, acted: true };
      }
      return u;
    });
    nextUnits = moveCargoWithTransport(nextUnits, unit.id, dest);

    events.push({
      type: 'UnitDropped',
      transportUnitId: unit.id,
      unitId: cargo.id,
      dropPos: cmd.dropPos
    });

    return {
      state: {
        ...state,
        tiles: nextTiles,
        units: nextUnits,
        players: markPlayerActed(state.players, state.activePlayer)
      },
      events
    };
  }

  if (cmd.type === 'Supply') {
    if (unit.type !== 'SUP' || (getUnitAt(state, dest) && !sameCoord(fromPos, dest))) {
      throw new Error(`Invalid Supply command for ${unit.id}`);
    }
    let nextUnits = state.units.map((u) =>
      u.id === unit.id ? { ...u, pos: dest, fuel: u.fuel - steps, acted: true } : u
    );
    nextUnits = moveCargoWithTransport(nextUnits, unit.id, dest);

    nextUnits = nextUnits.map((u) => {
      if (u.owner === unit.owner && !u.loadedInId && u.id !== unit.id && hexDistance(dest, u.pos) === 1) {
        const def = UNIT_DEFS[u.type];
        events.push({
          type: 'UnitSupplied',
          unitId: u.id,
          sourceUnitId: unit.id,
          pos: u.pos
        });
        return { ...u, fuel: def.maxFuel, ammo: def.maxAmmo };
      }
      return u;
    });

    return {
      state: {
        ...state,
        tiles: nextTiles,
        units: nextUnits,
        players: markPlayerActed(state.players, state.activePlayer)
      },
      events
    };
  }

  // Attack（支持敌军与 pipe_seam）
  if (getUnitAt(state, dest) && !sameCoord(fromPos, dest)) {
    throw new Error(`Attack firing position (${dest.x},${dest.y}) is occupied`);
  }

  const simAttacker: UnitState = moved ? { ...unit, pos: dest } : unit;
  const simState: GameState = moved
    ? {
        ...state,
        tiles: nextTiles,
        units: state.units.map((u) => (u.id === unit.id ? simAttacker : u))
      }
    : { ...state, tiles: nextTiles };

  const atkDef = UNIT_DEFS[unit.type];
  const { minRange: atkMinRange, maxRange: atkMaxRange } = getAttackableTargetsRange(
    simState,
    simAttacker,
    dest
  );
  if (atkDef.maxRange <= 0 || (atkDef.isIndirect && moved)) {
    throw new Error(`Unit ${unit.id} cannot attack from (${dest.x},${dest.y}) after move=${moved}`);
  }
  const dist = hexDistance(dest, cmd.target);
  if (dist < atkMinRange || dist > atkMaxRange) {
    throw new Error(`Target (${cmd.target.x},${cmd.target.y}) out of range ${atkMinRange}..${atkMaxRange}`);
  }

  const rng = createRng(state.rngState);
  const targetTile = nextTiles[cmd.target.y]?.[cmd.target.x];
  const defender = getUnitAt(state, cmd.target);

  if (targetTile?.terrain === 'pipe_seam' && (targetTile.seamHp ?? 0) > 0 && !defender) {
    const seamMods = computeStrikeModifiers(simState, simAttacker, dest, null, cmd.target, true);
    if (!seamMods) {
      throw new Error(`Unit ${unit.type} has no weapon able to damage pipe_seam`);
    }
    const seamHp = targetTile.seamHp ?? 99;
    const luck =
      seamMods.luckMin === seamMods.luckMax
        ? seamMods.luckMin
        : rng.nextInt(seamMods.luckMin, seamMods.luckMax);
    const atkPct = seamMods.atkPct + (luck >= 7 ? seamMods.sevenCritBonusPct : 0);
    const dmg = calculateDamage({
      baseDamage: seamMods.baseDamage,
      atkPct,
      luck,
      attackerHp: unit.hp,
      defenderHp: seamHp,
      defPct: 100,
      terrainStars: 0,
      defenderMoveType: UNIT_DEFS.LEV.moveType
    });

    const newSeamHp = Math.max(0, seamHp - dmg);
    const nextAmmo =
      seamMods.usesAmmo && unit.ammo !== null ? Math.max(0, unit.ammo - 1) : unit.ammo;
    let nextUnits = state.units.map((u) =>
      u.id === unit.id
        ? { ...u, pos: dest, fuel: u.fuel - steps, ammo: nextAmmo, acted: true }
        : u
    );
    nextUnits = moveCargoWithTransport(nextUnits, unit.id, dest);

    if (newSeamHp <= 0) {
      nextTiles = withUpdatedTile(nextTiles, cmd.target, () => ({
        terrain: 'plain',
        owner: null,
        captureProgress: 0
      }));
      events.push({
        type: 'PipeSeamDamaged',
        attackerId: unit.id,
        pos: cmd.target,
        damage: dmg,
        remainingHp: 0
      });
      events.push({ type: 'PipeSeamDestroyed', pos: cmd.target });
    } else {
      nextTiles = withUpdatedTile(nextTiles, cmd.target, (t) => ({
        ...t,
        seamHp: newSeamHp
      }));
      events.push({
        type: 'PipeSeamDamaged',
        attackerId: unit.id,
        pos: cmd.target,
        damage: dmg,
        remainingHp: newSeamHp
      });
    }

    const nextStats =
      newSeamHp <= 0
        ? addPlayerStats(state.stats, state.activePlayer, { seamsBreached: 1 })
        : state.stats;

    return {
      state: {
        ...state,
        rngState: rng.getState(),
        tiles: nextTiles,
        units: nextUnits,
        players: markPlayerActed(state.players, state.activePlayer),
        stats: nextStats
      },
      events
    };
  }

  const bossPart = getBossPartAt(simState, cmd.target);
  if (
    bossPart &&
    bossPart.hp > 0 &&
    state.boss &&
    state.boss.owner !== unit.owner &&
    !defender
  ) {
    const bossMods = computeStrikeModifiers(
      simState,
      simAttacker,
      dest,
      null,
      cmd.target,
      false,
      true
    );
    if (!bossMods) {
      throw new Error(`Unit ${unit.type} has no weapon able to damage boss part ${bossPart.id}`);
    }
    const luck =
      bossMods.luckMin === bossMods.luckMax
        ? bossMods.luckMin
        : rng.nextInt(bossMods.luckMin, bossMods.luckMax);
    const atkPct = bossMods.atkPct + (luck >= 7 ? bossMods.sevenCritBonusPct : 0);
    const dmg = calculateDamage({
      baseDamage: bossMods.baseDamage,
      atkPct,
      luck,
      attackerHp: unit.hp,
      defenderHp: bossPart.hp,
      defPct: 100,
      terrainStars: 0,
      defenderMoveType: UNIT_DEFS.LEV.moveType
    });

    const newPartHp = Math.max(0, bossPart.hp - dmg);
    const nextAmmo =
      bossMods.usesAmmo && unit.ammo !== null ? Math.max(0, unit.ammo - 1) : unit.ammo;
    let nextUnits = state.units.map((u) =>
      u.id === unit.id
        ? { ...u, pos: dest, fuel: u.fuel - steps, ammo: nextAmmo, acted: true }
        : u
    );
    nextUnits = moveCargoWithTransport(nextUnits, unit.id, dest);

    const updatedParts = state.boss.parts.map((p) =>
      p.id === bossPart.id ? { ...p, hp: newPartHp } : p
    ) as unknown as readonly [RailBossPartState, RailBossPartState, RailBossPartState];

    let nextCooldown = state.boss.turretCooldown;
    if (
      bossPart.id === 'boiler' &&
      newPartHp <= 0 &&
      state.boss.telegraphCenter === null &&
      nextCooldown === 1
    ) {
      nextCooldown = 2;
    }

    const nextBoss: RailBossState = {
      ...state.boss,
      parts: updatedParts,
      turretCooldown: nextCooldown
    };

    events.push({
      type: 'BossDamaged',
      bossId: state.boss.id,
      partId: bossPart.id,
      attackerId: unit.id,
      pos: cmd.target,
      damage: dmg,
      remainingHp: newPartHp
    });
    if (newPartHp <= 0) {
      events.push({
        type: 'BossPartDestroyed',
        bossId: state.boss.id,
        partId: bossPart.id,
        coords: getBossPartCoords(state.boss.railRow, bossPart)
      });
    }

    // 仅攻方获取 CO 充能（25,000G 对标 LEV），boss.owner 不因车厢挨打白嫖充能
    const nextPlayers = state.players.map((p) =>
      p.index === unit.owner
        ? addCombatEnergyForPlayer(p, 0, unit, dmg, { type: 'LEV', isCoVehicle: undefined })
        : p
    );
    let nextStats = addPlayerStats(state.stats, unit.owner, {
      attacksMade: 1,
      damageDealtHp: dmg
    });
    if (newPartHp <= 0) {
      nextStats = addPlayerStats(nextStats, unit.owner, {
        kills: 1,
        enemyValueDestroyed: BOSS_PART_STRATEGIC_VALUE
      });
    }

    const wonBoss = bossPart.id === 'turret' && newPartHp <= 0;
    if (wonBoss) {
      events.push({
        type: 'MatchEnded',
        winner: unit.owner,
        reason: 'boss_destroyed'
      });
    }

    return {
      state: {
        ...state,
        rngState: rng.getState(),
        tiles: nextTiles,
        units: nextUnits,
        players: markPlayerActed(nextPlayers, state.activePlayer),
        stats: nextStats,
        boss: nextBoss,
        ...(wonBoss ? { winner: unit.owner, winReason: 'boss_destroyed' as const } : {})
      },
      events
    };
  }

  if (!defender || defender.owner === unit.owner) {
    throw new Error(`No valid enemy target at (${cmd.target.x},${cmd.target.y})`);
  }

  const atkMods = computeStrikeModifiers(simState, simAttacker, dest, defender, cmd.target, false);
  if (!atkMods) {
    throw new Error(`Unit ${unit.type} cannot damage ${defender.type}`);
  }

  const atkClaudiaActive = getActiveD2dCo(simState, unit.owner) === 'claudia';
  const defClaudiaActive = getActiveD2dCo(simState, defender.owner) === 'claudia';
  const atkPwrBeforeStrike = getActivePowerState(simState, unit.owner);

  const defDef = UNIT_DEFS[defender.type];
  const defStars = getEffectiveDefenseStars(simState, simAttacker, targetTile);
  const atkLuck =
    atkMods.luckMin === atkMods.luckMax
      ? atkMods.luckMin
      : rng.nextInt(atkMods.luckMin, atkMods.luckMax);
  const atkPctWithCrit = atkMods.atkPct + (atkLuck >= 7 ? atkMods.sevenCritBonusPct : 0);
  const dmg1 = calculateDamage({
    baseDamage: atkMods.baseDamage,
    atkPct: atkPctWithCrit,
    luck: atkLuck,
    attackerHp: unit.hp,
    defenderHp: defender.hp,
    defPct: atkMods.defPct,
    terrainStars: defStars,
    defenderMoveType: defDef.moveType
  });

  const nextAtkAmmo =
    atkMods.usesAmmo && unit.ammo !== null ? Math.max(0, unit.ammo - 1) : unit.ammo;
  let defRemainingHp = Math.max(0, defender.hp - dmg1);

  // 布雷兹座驾近战攻击：击退 1 格，或被挡住改为 +15 HP 撞墙伤
  let knockedUnits = [...state.units];
  let finalDefenderPos = defender.pos;
  if (defRemainingHp > 0 && unit.isCoVehicle === 'blaze' && dist === 1) {
    const kb = resolveBlazeKnockbackOrSlam(
      simState,
      nextTiles,
      knockedUnits,
      unit,
      dest,
      defender,
      defender.pos,
      defRemainingHp,
      events
    );
    nextTiles = kb.tiles;
    knockedUnits = kb.units;
    defRemainingHp = kb.defRemainingHp;
    finalDefenderPos = kb.finalDefenderPos;
  }
  const actualDamageToDefender = defender.hp - defRemainingHp;

  let counterDmg = 0;
  let nextDefAmmo = defender.ammo;
  const defRange = getAttackableTargetsRange(simState, defender, cmd.target);
  if (
    defRemainingHp > 0 &&
    sameCoord(finalDefenderPos, cmd.target) &&
    (!defDef.isIndirect || defender.isCoVehicle === 'hilda') &&
    dist >= defRange.minRange &&
    dist <= defRange.maxRange
  ) {
    const counterMods = computeStrikeModifiers(
      simState,
      defender,
      cmd.target,
      simAttacker,
      dest,
      false
    );
    if (counterMods) {
      const atkTile = nextTiles[dest.y]?.[dest.x];
      const atkStars = getEffectiveDefenseStars(simState, defender, atkTile);
      const counterLuck =
        counterMods.luckMin === counterMods.luckMax
          ? counterMods.luckMin
          : rng.nextInt(counterMods.luckMin, counterMods.luckMax);
      const counterAtkPct =
        counterMods.atkPct + (counterLuck >= 7 ? counterMods.sevenCritBonusPct : 0);
      const effectiveCounterHp = getCounterEffectiveHp(simState, defender, defRemainingHp);
      const counterScale = getCounterDamageScale(simState, simAttacker, dest);
      counterDmg = Math.floor(
        calculateDamage({
          baseDamage: counterMods.baseDamage,
          atkPct: counterAtkPct,
          luck: counterLuck,
          attackerHp: effectiveCounterHp,
          defenderHp: unit.hp,
          defPct: counterMods.defPct,
          terrainStars: atkStars,
          defenderMoveType: atkDef.moveType
        }) * counterScale
      );
      if (counterMods.usesAmmo && defender.ammo !== null) {
        nextDefAmmo = Math.max(0, defender.ammo - 1);
      }
    }
  }

  const atkRemainingHp = Math.max(0, unit.hp - counterDmg);

  events.push({
    type: 'UnitAttacked',
    attackerId: unit.id,
    defenderId: defender.id,
    attackerPos: dest,
    defenderPos: finalDefenderPos,
    damage: actualDamageToDefender,
    counterDamage: counterDmg
  });

  // 能量结算（1★ = 9,000G 原价战损，受击 100%/50%，造伤 50%/25%，含透明逆风振奋补正）
  const atkUnderdog = computeUnderdogResolve(state, unit.owner);
  const defUnderdog = computeUnderdogResolve(state, defender.owner);
  let nextPlayers = state.players.map((p) => {
    if (p.index === unit.owner) {
      return addCombatEnergyForPlayer(
        p,
        counterDmg,
        unit,
        actualDamageToDefender,
        defender,
        atkUnderdog.multiplier
      );
    }
    if (p.index === defender.owner) {
      return addCombatEnergyForPlayer(
        p,
        actualDamageToDefender,
        defender,
        counterDmg,
        unit,
        defUnderdog.multiplier
      );
    }
    return p;
  });

  const destroyedIds = new Set<string>();
  if (defRemainingHp <= 0) {
    destroyedIds.add(defender.id);
    nextTiles = resetCaptureOnLeave(nextTiles, finalDefenderPos);
    events.push({
      type: 'UnitDestroyed',
      unitId: defender.id,
      unitType: defender.type,
      owner: defender.owner,
      pos: finalDefenderPos,
      reason: 'combat'
    });
    nextPlayers = nextPlayers.map((p) =>
      p.index === defender.owner
        ? applyDestroyedUnitCoEffects(p, defender, state.day, defClaudiaActive, events)
        : p
    );
    for (const cargoId of defender.cargoIds) {
      const c = knockedUnits.find((u) => u.id === cargoId);
      if (c) {
        destroyedIds.add(c.id);
        events.push({
          type: 'UnitDestroyed',
          unitId: c.id,
          unitType: c.type,
          owner: c.owner,
          pos: finalDefenderPos,
          reason: 'cargo_loss'
        });
        nextPlayers = nextPlayers.map((p) =>
          p.index === c.owner
            ? applyDestroyedUnitCoEffects(p, c, state.day, defClaudiaActive, events)
            : p
        );
      }
    }
  }

  if (atkRemainingHp <= 0) {
    destroyedIds.add(unit.id);
    nextTiles = resetCaptureOnLeave(nextTiles, dest);
    events.push({
      type: 'UnitDestroyed',
      unitId: unit.id,
      unitType: unit.type,
      owner: unit.owner,
      pos: dest,
      reason: 'combat'
    });
    nextPlayers = nextPlayers.map((p) =>
      p.index === unit.owner
        ? applyDestroyedUnitCoEffects(p, unit, state.day, atkClaudiaActive, events)
        : p
    );
    for (const cargoId of unit.cargoIds) {
      const c = knockedUnits.find((u) => u.id === cargoId);
      if (c) {
        destroyedIds.add(c.id);
        events.push({
          type: 'UnitDestroyed',
          unitId: c.id,
          unitType: c.type,
          owner: c.owner,
          pos: dest,
          reason: 'cargo_loss'
        });
        nextPlayers = nextPlayers.map((p) =>
          p.index === c.owner
            ? applyDestroyedUnitCoEffects(p, c, state.day, atkClaudiaActive, events)
            : p
        );
      }
    }
  }

  const canRelentlessRefresh =
    atkPwrBeforeStrike?.coId === 'blaze' &&
    atkPwrBeforeStrike.level === 'scop' &&
    !atkDef.isIndirect &&
    atkDef.maxRange === 1 &&
    defRemainingHp <= 0 &&
    !destroyedIds.has(unit.id) &&
    !unit.relentlessUsed;

  const celineSplash =
    atkPwrBeforeStrike?.coId === 'celine' && atkPwrBeforeStrike.level === 'scop';
  const splashNeighborKeys = celineSplash
    ? new Set(getHexNeighbors(cmd.target, state.width, state.height).map(coordKey))
    : null;

  let totalSplashDmg = 0;
  let nextUnits = knockedUnits
    .filter((u) => !destroyedIds.has(u.id))
    .map((u) => {
      if (u.id === unit.id) {
        if (canRelentlessRefresh) {
          events.push({ type: 'RelentlessRefreshed', unitId: unit.id, pos: dest });
        }
        return {
          ...u,
          pos: dest,
          hp: atkRemainingHp,
          fuel: u.fuel - steps,
          ammo: nextAtkAmmo,
          acted: canRelentlessRefresh ? false : true,
          relentlessUsed: canRelentlessRefresh ? true : u.relentlessUsed
        };
      }
      if (u.id === defender.id) {
        return {
          ...u,
          hp: defRemainingHp,
          ammo: nextDefAmmo
        };
      }
      if (
        splashNeighborKeys &&
        !u.loadedInId &&
        u.owner !== unit.owner &&
        splashNeighborKeys.has(coordKey(u.pos))
      ) {
        const nextHp = Math.max(1, u.hp - 10);
        const splashDmg = u.hp - nextHp;
        totalSplashDmg += splashDmg;
        if (splashDmg > 0) {
          events.push({
            type: 'SplashDamaged',
            attackerId: unit.id,
            unitId: u.id,
            pos: u.pos,
            damage: splashDmg
          });
        }
        return { ...u, hp: nextHp };
      }
      return u;
    });
  if (!destroyedIds.has(unit.id)) {
    nextUnits = moveCargoWithTransport(nextUnits, unit.id, dest);
  }

  let nextStats = addPlayerStats(state.stats, unit.owner, {
    attacksMade: 1,
    damageDealtHp: actualDamageToDefender + totalSplashDmg
  });
  const actualCounterToAttacker = unit.hp - atkRemainingHp;
  if (actualCounterToAttacker > 0) {
    nextStats = addPlayerStats(nextStats, defender.owner, {
      damageDealtHp: actualCounterToAttacker
    });
  }
  if (defRemainingHp <= 0) {
    let defVal = getUnitStrategicBaseValue(defender);
    let defCount = 1;
    for (const cid of defender.cargoIds) {
      const c = knockedUnits.find((u) => u.id === cid);
      if (c) {
        defVal += getUnitStrategicBaseValue(c);
        defCount += 1;
      }
    }
    nextStats = addPlayerStats(nextStats, unit.owner, {
      kills: defCount,
      enemyValueDestroyed: defVal
    });
    nextStats = addPlayerStats(nextStats, defender.owner, {
      unitsLost: defCount,
      ownValueLost: defVal,
      coVehiclesLost: defender.isCoVehicle ? 1 : 0
    });
  }
  if (atkRemainingHp <= 0) {
    let atkVal = getUnitStrategicBaseValue(unit);
    let atkCount = 1;
    for (const cid of unit.cargoIds) {
      const c = knockedUnits.find((u) => u.id === cid);
      if (c) {
        atkVal += getUnitStrategicBaseValue(c);
        atkCount += 1;
      }
    }
    nextStats = addPlayerStats(nextStats, defender.owner, {
      kills: atkCount,
      enemyValueDestroyed: atkVal
    });
    nextStats = addPlayerStats(nextStats, unit.owner, {
      unitsLost: atkCount,
      ownValueLost: atkVal,
      coVehiclesLost: unit.isCoVehicle ? 1 : 0
    });
  }

  if (defRemainingHp <= 0) {
    const riskKill = evaluateRiskRewardBounty(state, unit.owner, dest, 'bold_kill', defender);
    if (riskKill.triggered) {
      nextPlayers = nextPlayers.map((p) =>
        p.index === unit.owner ? { ...p, funds: p.funds + riskKill.bonusFunds } : p
      );
      events.push({
        type: 'RiskRewardBounty',
        playerIndex: unit.owner,
        kind: 'bold_kill',
        bonusFunds: riskKill.bonusFunds,
        pos: dest
      });
    }
    nextPlayers = [...advanceTacticalChain(
      state,
      nextPlayers,
      unit.owner,
      'destroy',
      finalDefenderPos,
      events
    )];
  } else if (actualDamageToDefender >= 50) {
    nextPlayers = [...advanceTacticalChain(
      state,
      nextPlayers,
      unit.owner,
      'heavy_strike',
      finalDefenderPos,
      events
    )];
  }

  const postCombatState: GameState = {
    ...state,
    rngState: rng.getState(),
    tiles: nextTiles,
    units: nextUnits,
    players: markPlayerActed(nextPlayers, state.activePlayer),
    stats: nextStats
  };

  const rout = resolveRoutWinner(postCombatState);
  if (rout.winner !== null && rout.winReason !== null) {
    events.push({
      type: 'MatchEnded',
      winner: rout.winner,
      reason: rout.winReason
    });
    return {
      state: { ...postCombatState, winner: rout.winner, winReason: rout.winReason },
      events
    };
  }

  return { state: postCombatState, events };
}

/**
 * 获取生产建筑可造兵种中的最低资金门槛；非生产建筑返回 null。
 */
export function getMinBuildableCost(
  terrain: TerrainId,
  state?: GameState,
  playerIndex = state?.activePlayer ?? 0
): number | null {
  const buildMoveTypes = TERRAIN_DEFS[terrain].buildMoveTypes;
  if (!buildMoveTypes || buildMoveTypes.length === 0) {
    return null;
  }
  let minCost = Infinity;
  for (const def of Object.values(UNIT_DEFS)) {
    if (buildMoveTypes.includes(def.moveType)) {
      const c = state ? getEffectiveUnitBuildCost(state, playerIndex, def.id) : def.cost;
      if (c < minCost) {
        minCost = c;
      }
    }
  }
  return Number.isFinite(minCost) ? minCost : null;
}

/**
 * 判断指定格是否在当前行动方名下、空置、且可出击 CO 座驾（HQ）或资金足以生产该建筑最便宜的兵种。
 */
export function canTileBuildNow(
  state: GameState,
  pos: Coord,
  playerIndex = state.activePlayer
): boolean {
  if (state.winner !== null || !inBounds(state, pos)) {
    return false;
  }
  const tile = state.tiles[pos.y]?.[pos.x];
  if (!tile || tile.owner !== playerIndex) {
    return false;
  }
  if (getUnitAt(state, pos) || getBossOccupiedKeys(state.boss).has(coordKey(pos))) {
    return false;
  }
  if (tile.terrain === 'hq') {
    return canDeployAnyCoAtHqNow(state, playerIndex);
  }
  const buildMoveTypes = getEffectiveTileBuildMoveTypes(state, tile, playerIndex);
  if (buildMoveTypes.length === 0) {
    return false;
  }
  let minCost = Infinity;
  const banned = state.rules?.bannedUnits ?? [];
  for (const def of Object.values(UNIT_DEFS)) {
    if (banned.includes(def.id)) {
      continue;
    }
    if (buildMoveTypes.includes(def.moveType)) {
      const c = getEffectiveUnitBuildCost(state, playerIndex, def.id);
      if (c < minCost) {
        minCost = c;
      }
    }
  }
  return Number.isFinite(minCost) && (state.players[playerIndex]?.funds ?? 0) >= minCost;
}

/**
 * 列出指定玩家名下当前仍可造兵的生产建筑坐标（空置且买得起）。
 */
export function getActionableBuildingCoords(
  state: GameState,
  playerIndex = state.activePlayer
): Coord[] {
  const result: Coord[] = [];
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const pos: Coord = { x, y };
      if (canTileBuildNow(state, pos, playerIndex)) {
        result.push(pos);
      }
    }
  }
  return result;
}

/**
 * 判断当前行动方是否还存在尚未行动的在场单位或可造兵/可出击 CO 的建筑（与 HUD 待命/可造指示严格一致）。
 */
export function hasRemainingPlayerActions(
  state: GameState,
  playerIndex = state.activePlayer
): boolean {
  if (state.winner !== null) {
    return false;
  }
  if (state.units.some((u) => u.owner === playerIndex && !u.acted && !u.loadedInId)) {
    return true;
  }
  return getActionableBuildingCoords(state, playerIndex).length > 0;
}

/**
 * 确定性指令回放：用于 Vitest 校验与对局复现。
 */
export function replayCommands(
  spec: MapSpec,
  seed: number,
  commands: readonly Command[]
): GameState {
  let state = createInitialStateFromMap(spec, seed);
  for (const cmd of commands) {
    state = applyCommand(state, cmd).state;
  }
  return state;
}

import { CO_DEFS } from '../data/cos';
import { getBaseDamage } from '../data/damage';
import { TERRAIN_DEFS } from '../data/terrain';
import { UNIT_DEFS } from '../data/units';
import { visualHp } from './combat';
import { axialToOffset, getHexNeighbors, getUnitAt, hexDistance, inBounds, offsetToAxial } from './pathfinding';
import type { SeededRng } from './rng';
import type {
  CoId,
  Coord,
  DomainEvent,
  GameState,
  MoveType,
  PlayerState,
  TerrainId,
  TileState,
  UnitState,
  UnitTypeId
} from './types';

export const CO_VEHICLE_VALUE = 13000;
export const ENERGY_STAR_VALUE = 9000;
export const CO_ELITE_BONUS_PCT = 10;

const CO_VEHICLE_MOVE_OVERRIDES: Partial<Record<CoId, number>> = {
  blaze: 5,
  dolly: 5,
  celine: 7,
  noah: 5,
  claudia: 5,
  seven: 6,
  hilda: 4,
  robin: 6,
  ariel: 6,
  cinder: 5,
  cog: 6,
  zero: 5
};

const AXIAL_DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1]
];

export interface CoHangarSlotStatus {
  readonly coId: CoId;
  readonly role: 'primary' | 'secondary';
  readonly status: 'alive' | 'locked' | 'cooldown' | 'ready' | 'no_funds' | 'hq_occupied' | 'no_hq';
  readonly unlockDay: number;
  readonly cost: number;
  readonly canDeploy: boolean;
}

export interface StrikeModifiers {
  readonly baseDamage: number;
  readonly usesAmmo: boolean;
  readonly atkPct: number;
  readonly defPct: number;
  readonly luckMin: number;
  readonly luckMax: number;
  readonly sevenCritBonusPct: number;
}

export interface TagSynergyInfo {
  readonly name: string;
  readonly stars: number;
  readonly bonusPct: number;
}

export interface PowerAvailability {
  readonly copReady: boolean;
  readonly scopReady: boolean;
  readonly tagReady: boolean;
  readonly copRequired: number;
  readonly scopRequired: number;
  readonly secScopRequired: number;
  readonly primaryEnergy: number;
  readonly secondaryEnergy: number;
  readonly vehicleAlive: boolean;
  readonly secVehicleAlive: boolean;
}

export interface ActivePowerState {
  readonly coId: CoId;
  readonly level: 'cop' | 'scop';
  readonly tagBonusPct: number;
  readonly sevenRoll: number | null;
}

export interface ImmediatePowerOutcome {
  readonly state: GameState;
  readonly raisedCoords: readonly Coord[];
  readonly drilledCoords: readonly Coord[];
  readonly spawnedUnitIds: readonly string[];
  readonly sevenRoll?: number;
}

function roundEnergy(val: number): number {
  return Math.round(val * 10000) / 10000;
}

export function findCoVehicleUnit(
  state: GameState,
  playerIndex: number,
  coId: CoId
): UnitState | undefined {
  return state.units.find((u) => !u.loadedInId && u.owner === playerIndex && u.isCoVehicle === coId);
}

export function isCoVehicleAlive(state: GameState, playerIndex: number, coId: CoId): boolean {
  return findCoVehicleUnit(state, playerIndex, coId) !== undefined;
}

/**
 * 军团日常被动（D2D）仅在当前主席 CO 的座驾存活于棋盘上时激活。
 */
export function getActiveD2dCo(state: GameState, playerIndex: number): CoId | null {
  if (state.rules?.coPowersDisabled) {
    return null;
  }
  const player = state.players[playerIndex];
  if (!player) {
    return null;
  }
  return isCoVehicleAlive(state, playerIndex, player.primaryCo) ? player.primaryCo : null;
}

export function getPowerCostMultiplier(player: PlayerState, coId: CoId): number {
  return 1 + Math.min(5, player.powerUses[coId] ?? 0) * 0.2;
}

export function getRequiredPowerStars(
  player: PlayerState,
  coId: CoId,
  level: 'cop' | 'scop'
): number {
  const base = level === 'cop' ? CO_DEFS[coId].copStars : CO_DEFS[coId].scopStars;
  return roundEnergy(base * getPowerCostMultiplier(player, coId));
}

export function getMaxCoEnergy(player: PlayerState, coId: CoId): number {
  return getRequiredPowerStars(player, coId, 'scop');
}

export function getTagSynergyInfo(coA: CoId, coB: CoId | null): TagSynergyInfo {
  if (!coB || coA === coB) {
    return { name: '协同', stars: 0, bonusPct: 0 };
  }
  const pair = [coA, coB].sort().join('+');
  switch (pair) {
    // ★★★★★ +30%（辛迪加反派专属）
    case 'cinder+cog':
      return { name: '黑烟帝国', stars: 5, bonusPct: 30 };
    case 'cinder+zero':
      return { name: '终局黑幕', stars: 5, bonusPct: 30 };
    case 'cog+zero':
      return { name: '机械神谕', stars: 5, bonusPct: 30 };

    // ★★★★ +20%（王牌与宿命组合）
    case 'ariel+blaze':
      return { name: '白羽炽拳', stars: 4, bonusPct: 20 };
    case 'ariel+zero':
      return { name: '命运对弈', stars: 4, bonusPct: 20 };
    case 'blaze+dolly':
      return { name: '热血钻头', stars: 4, bonusPct: 20 };
    case 'blaze+hilda':
      return { name: '炮火与铁骑', stars: 4, bonusPct: 20 };
    case 'hilda+robin':
      return { name: '森林之声', stars: 4, bonusPct: 20 };

    // ★★★ +15%（同盟与跨国战术组合）
    case 'ariel+celine':
      return { name: '白羽苍穹', stars: 3, bonusPct: 15 };
    case 'ariel+claudia':
      return { name: '金章密令', stars: 3, bonusPct: 15 };
    case 'ariel+hilda':
      return { name: '精密弹道', stars: 3, bonusPct: 15 };
    case 'blaze+seven':
      return { name: '豪赌铁拳', stars: 3, bonusPct: 15 };
    case 'celine+hilda':
      return { name: '鹰眼炮幕', stars: 3, bonusPct: 15 };
    case 'celine+noah':
      return { name: '风暴之翼', stars: 3, bonusPct: 15 };
    case 'celine+robin':
      return { name: '疾风迅雷', stars: 3, bonusPct: 15 };
    case 'claudia+dolly':
      return { name: '重工契约', stars: 3, bonusPct: 15 };
    case 'claudia+seven':
      return { name: '庄家通吃', stars: 3, bonusPct: 15 };
    case 'dolly+noah':
      return { name: '天崩地裂', stars: 3, bonusPct: 15 };
    case 'hilda+noah':
      return { name: '雷鸣炮火', stars: 3, bonusPct: 15 };
    case 'robin+seven':
      return { name: '奇袭轮盘', stars: 3, bonusPct: 15 };

    default:
      return { name: '双重联携', stars: 2, bonusPct: 10 };
  }
}

export function getActivePowerState(
  state: GameState,
  playerIndex: number
): ActivePowerState | null {
  const player = state.players[playerIndex];
  if (!player || player.activePower === 'none') {
    return null;
  }
  if (!isCoVehicleAlive(state, playerIndex, player.primaryCo)) {
    return null;
  }
  const tagBonusPct =
    player.tagPhase !== 'none' && player.tagPartnerCo
      ? getTagSynergyInfo(player.primaryCo, player.tagPartnerCo).bonusPct
      : 0;
  return {
    coId: player.primaryCo,
    level: player.activePower,
    tagBonusPct,
    sevenRoll: player.sevenRoll
  };
}

export function getPowerAvailability(
  state: GameState,
  playerIndex = state.activePlayer
): PowerAvailability {
  const player = state.players[playerIndex];
  if (!player) {
    return {
      copReady: false,
      scopReady: false,
      tagReady: false,
      copRequired: 3,
      scopRequired: 6,
      secScopRequired: 6,
      primaryEnergy: 0,
      secondaryEnergy: 0,
      vehicleAlive: false,
      secVehicleAlive: false
    };
  }
  const copRequired = getRequiredPowerStars(player, player.primaryCo, 'cop');
  const scopRequired = getRequiredPowerStars(player, player.primaryCo, 'scop');
  const secCo = player.secondaryCo;
  const secScopRequired = secCo ? getRequiredPowerStars(player, secCo, 'scop') : 0;
  const primaryEnergy = player.energy[player.primaryCo] ?? 0;
  const secondaryEnergy = secCo ? player.energy[secCo] ?? 0 : 0;
  const vehicleAlive = isCoVehicleAlive(state, playerIndex, player.primaryCo);
  const secVehicleAlive = secCo ? isCoVehicleAlive(state, playerIndex, secCo) : false;

  const canActTurn =
    state.winner === null &&
    state.activePlayer === playerIndex &&
    player.activePower === 'none' &&
    player.tagPhase === 'none' &&
    vehicleAlive;

  const eps = 1e-4;
  const copReady = canActTurn && primaryEnergy + eps >= copRequired;
  const scopReady = canActTurn && primaryEnergy + eps >= scopRequired;
  const tagReady =
    canActTurn &&
    state.tagEnabled &&
    secCo !== null &&
    secCo !== player.primaryCo &&
    secVehicleAlive &&
    primaryEnergy + eps >= scopRequired &&
    secondaryEnergy + eps >= secScopRequired;

  return {
    copReady,
    scopReady,
    tagReady,
    copRequired,
    scopRequired,
    secScopRequired,
    primaryEnergy,
    secondaryEnergy,
    vehicleAlive,
    secVehicleAlive
  };
}

export function canActivatePowerNow(
  state: GameState,
  kind: 'cop' | 'scop' | 'tag',
  playerIndex = state.activePlayer
): boolean {
  if (state.rules?.coPowersDisabled) {
    return false;
  }
  const avail = getPowerAvailability(state, playerIndex);
  if (kind === 'cop') return avail.copReady;
  if (kind === 'scop') return avail.scopReady;
  return avail.tagReady;
}

export function findOwnedHqPos(state: GameState, playerIndex: number): Coord | null {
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

export function getCoRebuildCost(player: PlayerState, coId: CoId): number {
  if (!player.coDeployedOnce[coId]) {
    return 0;
  }
  const deaths = player.coRebuilds[coId] ?? 0;
  return Math.min(16000, 8000 + Math.max(0, deaths - 1) * 4000);
}

export function getPlayerCoHangarStatuses(
  state: GameState,
  playerIndex: number
): readonly CoHangarSlotStatus[] {
  if (state.rules?.coPowersDisabled) {
    return [];
  }
  const player = state.players[playerIndex];
  if (!player) {
    return [];
  }
  const hqPos = findOwnedHqPos(state, playerIndex);
  const hqOccupant = hqPos ? getUnitAt(state, hqPos) : undefined;
  const slots: Array<{ coId: CoId; role: 'primary' | 'secondary' }> = [
    { coId: player.primaryCo, role: 'primary' }
  ];
  if (player.secondaryCo && player.secondaryCo !== player.primaryCo) {
    slots.push({ coId: player.secondaryCo, role: 'secondary' });
  }

  return slots.map(({ coId, role }) => {
    if (isCoVehicleAlive(state, playerIndex, coId)) {
      return {
        coId,
        role,
        status: 'alive',
        unlockDay: 1,
        cost: 0,
        canDeploy: false
      };
    }

    const deployedBefore = Boolean(player.coDeployedOnce[coId]);
    if (!deployedBefore) {
      const unlockDay = player.freeSortiesUsed === 0 ? 3 : 5;
      if (state.day < unlockDay) {
        return { coId, role, status: 'locked', unlockDay, cost: 0, canDeploy: false };
      }
      if (!hqPos) {
        return { coId, role, status: 'no_hq', unlockDay, cost: 0, canDeploy: false };
      }
      if (hqOccupant) {
        return { coId, role, status: 'hq_occupied', unlockDay, cost: 0, canDeploy: false };
      }
      return { coId, role, status: 'ready', unlockDay, cost: 0, canDeploy: true };
    }

    const unlockDay = player.coCooldownUntilDay[coId] ?? 1;
    const cost = getCoRebuildCost(player, coId);
    if (state.day < unlockDay) {
      return { coId, role, status: 'cooldown', unlockDay, cost, canDeploy: false };
    }
    if (!hqPos) {
      return { coId, role, status: 'no_hq', unlockDay, cost, canDeploy: false };
    }
    if (hqOccupant) {
      return { coId, role, status: 'hq_occupied', unlockDay, cost, canDeploy: false };
    }
    if (player.funds < cost) {
      return { coId, role, status: 'no_funds', unlockDay, cost, canDeploy: false };
    }
    return { coId, role, status: 'ready', unlockDay, cost, canDeploy: true };
  });
}

export function canDeployAnyCoAtHqNow(state: GameState, playerIndex: number): boolean {
  if (state.winner !== null) {
    return false;
  }
  return getPlayerCoHangarStatuses(state, playerIndex).some((s) => s.canDeploy);
}

export function canSwapCoNow(state: GameState, playerIndex = state.activePlayer): boolean {
  if (state.winner !== null || state.activePlayer !== playerIndex) {
    return false;
  }
  const player = state.players[playerIndex];
  if (!player || !player.secondaryCo || player.activePower !== 'none' || player.tagPhase !== 'none') {
    return false;
  }
  return !player.swappedThisTurn && !player.hasActedThisTurn;
}

export function getUnitStrategicBaseValue(unit: Pick<UnitState, 'type' | 'isCoVehicle'>): number {
  return unit.isCoVehicle ? CO_VEHICLE_VALUE : UNIT_DEFS[unit.type].cost;
}

export function isNoahStormProtected(
  state: GameState,
  unit: Pick<UnitState, 'owner' | 'isCoVehicle'>
): boolean {
  return unit.isCoVehicle === 'noah' || getActiveD2dCo(state, unit.owner) === 'noah';
}

export function isCinderSmogProtected(
  state: GameState,
  unit: Pick<UnitState, 'owner' | 'isCoVehicle'>
): boolean {
  return unit.isCoVehicle === 'cinder' || getActiveD2dCo(state, unit.owner) === 'cinder';
}

export function getEffectiveUnitMove(
  state: GameState,
  unit: Pick<UnitState, 'type' | 'owner' | 'isCoVehicle'>
): number {
  const baseDef = UNIT_DEFS[unit.type];
  let move =
    unit.isCoVehicle && CO_VEHICLE_MOVE_OVERRIDES[unit.isCoVehicle] !== undefined
      ? CO_VEHICLE_MOVE_OVERRIDES[unit.isCoVehicle]!
      : baseDef.move;

  const ownerPlayer = state.players[unit.owner];
  if (ownerPlayer && ownerPlayer.movePenaltyTurns > 0) {
    move -= 2;
  }

  if (state.weather === 'thunderstorm' && baseDef.moveType === 'AIR' && !isNoahStormProtected(state, unit)) {
    move -= 2;
  }

  const pwr = getActivePowerState(state, unit.owner);
  if (pwr) {
    if (pwr.coId === 'blaze' && !baseDef.isIndirect) {
      move += pwr.level === 'scop' ? 2 : 1;
    } else if (pwr.coId === 'celine' && (baseDef.moveType === 'HOVER' || baseDef.moveType === 'AIR')) {
      move += pwr.level === 'scop' ? 2 : 1;
    } else if (pwr.coId === 'robin' && pwr.level === 'scop') {
      move += 1;
    } else if (pwr.coId === 'ariel' && pwr.level === 'scop') {
      move += 1;
    } else if (pwr.coId === 'seven') {
      if (pwr.level === 'cop' && (pwr.sevenRoll === 2 || pwr.sevenRoll === 3 || pwr.sevenRoll === 6)) {
        move += 1;
      } else if (pwr.level === 'scop' && pwr.sevenRoll === 2) {
        move += 2;
      }
    }
  }

  return Math.max(1, move);
}

export function getEffectiveTerrainMoveCost(
  state: GameState,
  unit: Pick<UnitState, 'type' | 'owner' | 'isCoVehicle'>,
  terrain: TerrainId
): number | null {
  const moveType = UNIT_DEFS[unit.type].moveType;
  const baseCost = TERRAIN_DEFS[terrain].moveCost[moveType];

  if (unit.isCoVehicle === 'robin' && terrain === 'forest') {
    return 1;
  }

  const d2d = getActiveD2dCo(state, unit.owner);
  if (d2d === 'dolly') {
    if (terrain === 'mountain' && (moveType === 'TREAD' || moveType === 'WALK')) {
      return 2;
    }
    if (terrain === 'mud' && moveType !== 'AIR' && baseCost !== null) {
      return 1;
    }
  }

  if (
    state.weather === 'acid_rain' &&
    !isNoahStormProtected(state, unit) &&
    (terrain === 'plain' || terrain === 'forest') &&
    (moveType === 'TREAD' || moveType === 'WHEEL') &&
    baseCost !== null
  ) {
    return baseCost + 1;
  }

  return baseCost;
}

export function doesCoGrantZocImmunity(
  state: GameState,
  unit: Pick<UnitState, 'type' | 'owner' | 'isCoVehicle'>
): boolean {
  const effectiveType = unit.isCoVehicle ? CO_DEFS[unit.isCoVehicle].vehicleBenchmark : unit.type;
  const moveType = UNIT_DEFS[effectiveType].moveType;
  const d2d = getActiveD2dCo(state, unit.owner);
  if (d2d === 'robin') {
    return true;
  }
  if (d2d === 'celine' && moveType === 'HOVER') {
    return true;
  }
  return false;
}

export function getEffectiveUnitRange(
  state: GameState,
  unit: Pick<UnitState, 'type' | 'owner' | 'isCoVehicle'>,
  fromPos: Coord
): { readonly minRange: number; readonly maxRange: number } {
  const def = UNIT_DEFS[unit.type];
  if (def.maxRange <= 0) {
    return { minRange: 0, maxRange: 0 };
  }

  let minRange = unit.isCoVehicle === 'hilda' ? 1 : def.minRange;
  let maxRange = def.maxRange;

  if (def.isIndirect) {
    const d2d = getActiveD2dCo(state, unit.owner);
    if (d2d === 'hilda') {
      maxRange += 1;
    } else if (d2d === 'blaze') {
      maxRange = Math.max(minRange, maxRange - 1);
    }

    const pwr = getActivePowerState(state, unit.owner);
    if (pwr && pwr.coId === 'hilda') {
      maxRange += pwr.level === 'scop' ? 2 : 1;
    }

    if (state.weather === 'smog' && !isCinderSmogProtected(state, unit)) {
      maxRange = Math.max(minRange, maxRange - 1);
    }

    // 敌方诺亚 3 格风暴光环压制间接单位射程 -1
    for (const u of state.units) {
      if (!u.loadedInId && u.owner !== unit.owner && u.isCoVehicle === 'noah') {
        if (hexDistance(fromPos, u.pos) <= 3) {
          maxRange = Math.max(minRange, maxRange - 1);
        }
      }
    }
  }

  return { minRange, maxRange };
}

export function getEffectiveDailyFuelCost(
  state: GameState,
  unit: Pick<UnitState, 'type' | 'owner' | 'isCoVehicle'>
): number {
  if (unit.isCoVehicle === 'celine') {
    return 0;
  }
  const d2d = getActiveD2dCo(state, unit.owner);
  if (d2d === 'celine' && UNIT_DEFS[unit.type].moveType === 'AIR') {
    return 0;
  }
  return UNIT_DEFS[unit.type].dailyFuelCost;
}

export function getEffectiveTileBuildMoveTypes(
  state: GameState,
  tile: TileState | undefined,
  playerIndex: number
): readonly MoveType[] {
  if (!tile || tile.owner !== playerIndex) {
    return [];
  }
  const pwr = getActivePowerState(state, playerIndex);
  if (tile.terrain === 'city' && pwr?.coId === 'claudia' && pwr.level === 'cop') {
    return TERRAIN_DEFS.factory.buildMoveTypes ?? [];
  }
  return TERRAIN_DEFS[tile.terrain].buildMoveTypes ?? [];
}

export function getEffectiveUnitBuildCost(
  state: GameState,
  playerIndex: number,
  unitType: UnitTypeId
): number {
  const base = UNIT_DEFS[unitType].cost;
  const d2d = getActiveD2dCo(state, playerIndex);
  if (d2d === 'claudia') {
    return Math.floor(base * 0.85);
  }
  if (d2d === 'cog') {
    return Math.floor(base * 1.1);
  }
  return base;
}

export function getFactoryRepairSteps(
  state: GameState,
  playerIndex: number,
  terrain: TerrainId
): number {
  if (terrain === 'factory' && getActiveD2dCo(state, playerIndex) === 'cog') {
    return 3;
  }
  return 2;
}

export function getEffectiveDefenseStars(
  state: GameState,
  attacker: Pick<UnitState, 'type' | 'owner' | 'isCoVehicle'>,
  defTile: TileState | undefined
): number {
  const baseStars = defTile ? TERRAIN_DEFS[defTile.terrain].stars : 0;
  if (UNIT_DEFS[attacker.type].isIndirect) {
    const pwr = getActivePowerState(state, attacker.owner);
    if (pwr?.coId === 'hilda' && pwr.level === 'scop') {
      return Math.floor(baseStars / 2);
    }
  }
  return baseStars;
}

function hasFriendlyNoahAuraAt(state: GameState, owner: number, pos: Coord): boolean {
  return state.units.some(
    (u) => !u.loadedInId && u.owner === owner && u.isCoVehicle === 'noah' && hexDistance(pos, u.pos) <= 3
  );
}

function hasEnemyCinderAuraAt(state: GameState, owner: number, pos: Coord): boolean {
  return state.units.some(
    (u) => !u.loadedInId && u.owner !== owner && u.isCoVehicle === 'cinder' && hexDistance(pos, u.pos) <= 2
  );
}

export function hasFriendlyArielVehicleNear(
  state: GameState,
  owner: number,
  pos: Coord
): boolean {
  return state.units.some(
    (u) => !u.loadedInId && u.owner === owner && u.isCoVehicle === 'ariel' && hexDistance(pos, u.pos) <= 1
  );
}

export function getEffectiveCaptureDelta(
  state: GameState,
  unit: Pick<UnitState, 'owner' | 'hp'>
): number {
  const base = visualHp(unit.hp);
  return getActiveD2dCo(state, unit.owner) === 'ariel' ? Math.floor(base * 1.2) : base;
}

function countOwnedComTowers(state: GameState, playerIndex: number): number {
  let count = 0;
  for (const row of state.tiles) {
    for (const tile of row) {
      if (tile.terrain === 'com_tower' && tile.owner === playerIndex) {
        count += 1;
      }
    }
  }
  return count;
}

export function computeStrikeModifiers(
  state: GameState,
  attacker: UnitState,
  atkPos: Coord,
  defender: UnitState | null,
  defPos: Coord,
  isSeam: boolean,
  isBossPart = false
): StrikeModifiers | null {
  const atkDef = UNIT_DEFS[attacker.type];
  const atkHasAmmo = atkDef.maxAmmo === null || (attacker.ammo ?? 0) > 0;
  const targetType: UnitTypeId | null =
    isSeam || isBossPart ? 'LEV' : defender?.type ?? null;
  if (!targetType) {
    return null;
  }

  const dmgLookup = getBaseDamage(attacker.type, targetType, atkHasAmmo);
  if (!dmgLookup) {
    return null;
  }

  let baseDamage = dmgLookup.base;
  if (isSeam && !isBossPart && attacker.isCoVehicle === 'dolly') {
    baseDamage *= 2;
  } else if (!isSeam && !isBossPart && attacker.type === 'FLK' && defender?.isCoVehicle === 'noah') {
    baseDamage = Math.min(baseDamage, 60);
  }

  // 攻方修正
  let atkPct = 100 + countOwnedComTowers(state, attacker.owner) * 10;
  if (attacker.isCoVehicle) {
    atkPct += CO_ELITE_BONUS_PCT;
  }
  if (hasFriendlyNoahAuraAt(state, attacker.owner, atkPos)) {
    atkPct += 10;
  }
  if (hasEnemyCinderAuraAt(state, attacker.owner, atkPos)) {
    atkPct -= 10;
  }

  const atkD2d = getActiveD2dCo(state, attacker.owner);
  const atkTerrain = state.tiles[atkPos.y]?.[atkPos.x]?.terrain ?? 'plain';
  const atkMove = atkDef.moveType;

  if (atkD2d === 'blaze') {
    atkPct += atkDef.isIndirect ? -10 : 10;
  } else if (atkD2d === 'dolly') {
    if (atkTerrain === 'mountain' || atkTerrain === 'mud') {
      atkPct += 15;
    }
  } else if (atkD2d === 'celine') {
    if (atkMove === 'HOVER' || atkMove === 'AIR') {
      atkPct += 15;
    } else if (atkMove === 'TREAD' || atkMove === 'WALK') {
      atkPct -= 10;
    }
  } else if (atkD2d === 'noah') {
    if (state.weather !== 'clear') {
      atkPct += 7;
    }
  } else if (atkD2d === 'claudia') {
    atkPct -= 5;
  } else if (atkD2d === 'seven') {
    atkPct += 12;
  } else if (atkD2d === 'hilda') {
    atkPct += atkDef.isIndirect ? 20 : 0;
  } else if (atkD2d === 'robin') {
    if (atkTerrain === 'forest') {
      atkPct += 20;
    } else {
      atkPct += 5;
    }
  } else if (atkD2d === 'cinder') {
    if (state.fogEnabled || state.weather === 'smog' || state.weather === 'acid_rain') {
      atkPct += 7;
    }
  } else if (atkD2d === 'cog') {
    atkPct += 12;
  } else if (atkD2d === 'zero') {
    atkPct -= 10;
  }

  // 天气攻方减益（诺亚己方免疫）
  if (!isNoahStormProtected(state, attacker)) {
    if (state.weather === 'acid_rain') {
      atkPct -= 10;
    } else if (state.weather === 'thunderstorm' && atkMove === 'AIR') {
      atkPct -= 15;
    }
  }

  // 主动必杀攻方修正（通用 +10% + Tag 羁绊 + CO 专属）
  const atkPwr = getActivePowerState(state, attacker.owner);
  if (atkPwr) {
    atkPct += 10 + atkPwr.tagBonusPct;
    if (atkPwr.coId === 'blaze' && !atkDef.isIndirect) {
      atkPct += atkPwr.level === 'scop' ? 30 : 10;
    } else if (atkPwr.coId === 'celine' && (atkMove === 'HOVER' || atkMove === 'AIR')) {
      atkPct += atkPwr.level === 'scop' ? 25 : 10;
    } else if (atkPwr.coId === 'claudia' && atkPwr.level === 'scop') {
      const funds = state.players[attacker.owner]?.funds ?? 0;
      atkPct += Math.min(40, Math.floor(funds / 2000) * 5);
    } else if (atkPwr.coId === 'seven') {
      if (atkPwr.level === 'cop') {
        if (atkPwr.sevenRoll === 1) atkPct += 20;
        else if (atkPwr.sevenRoll === 4 || atkPwr.sevenRoll === 5) atkPct += 15;
        else if (atkPwr.sevenRoll === 6) atkPct += 25;
      } else {
        if (atkPwr.sevenRoll === 2) atkPct += 30;
        else if (atkPwr.sevenRoll === 3) atkPct += 45;
      }
    } else if (atkPwr.coId === 'hilda' && atkDef.isIndirect) {
      atkPct += atkPwr.level === 'scop' ? 20 : 10;
    } else if (atkPwr.coId === 'robin') {
      if (atkPwr.level === 'cop' && atkTerrain === 'forest') {
        atkPct += 30;
      } else if (atkPwr.level === 'scop') {
        atkPct += 20;
      }
    } else if (atkPwr.coId === 'zero' && atkPwr.level === 'scop') {
      atkPct += 25;
    }
  }

  // 守方修正
  let defPct = 100;
  if (!isSeam && defender) {
    if (defender.isCoVehicle) {
      defPct += CO_ELITE_BONUS_PCT;
      if (defender.isCoVehicle === 'claudia') {
        defPct += 10;
      }
    }
    if (hasFriendlyNoahAuraAt(state, defender.owner, defPos)) {
      defPct += 10;
    }
    if (hasEnemyCinderAuraAt(state, defender.owner, defPos)) {
      defPct -= 10;
    }
    const defD2d = getActiveD2dCo(state, defender.owner);
    const defTerrain = state.tiles[defPos.y]?.[defPos.x]?.terrain ?? 'plain';
    if (defD2d === 'dolly') {
      if (defTerrain === 'mountain' || defTerrain === 'mud') {
        defPct += 15;
      } else {
        defPct += 12;
      }
    } else if (defD2d === 'robin') {
      if (defTerrain === 'forest') {
        defPct += 20;
      } else {
        defPct += 5;
      }
    } else if (defD2d === 'seven') {
      defPct += 12;
    } else if (defD2d === 'hilda') {
      defPct += 8;
    } else if (defD2d === 'cog') {
      defPct += 15;
    } else if (defD2d === 'ariel') {
      defPct -= 5;
    } else if (defD2d === 'zero') {
      defPct -= 12;
    }

    const defPwr = getActivePowerState(state, defender.owner);
    if (defPwr) {
      defPct += 10 + defPwr.tagBonusPct;
      if (defPwr.coId === 'robin' && defPwr.level === 'cop' && defTerrain === 'forest') {
        defPct += 20;
      }
    }
  }

  // 幸运值区间：常态与 D2D/光环先结算，随后受 zero D2D 压制；主动必杀幸运覆写高于守方 D2D 被动
  let luckMin = 0;
  let luckMax = 9;
  if (atkD2d === 'seven') {
    luckMin = -8;
    luckMax = 18;
  } else if (atkD2d === 'zero') {
    luckMin = 9;
    luckMax = 9;
  } else if (atkD2d === 'ariel') {
    luckMin = 0;
    luckMax = 19;
  }
  if (hasFriendlyArielVehicleNear(state, attacker.owner, atkPos)) {
    luckMin = Math.max(luckMin, 5);
    luckMax = Math.max(luckMax, luckMin);
  }
  const defD2d = defender && !isSeam ? getActiveD2dCo(state, defender.owner) : null;
  if (defD2d === 'zero') {
    luckMin = 0;
    luckMax = 0;
  }
  if (atkPwr?.coId === 'seven' && atkPwr.level === 'scop' && atkPwr.sevenRoll === 3) {
    luckMin = 18;
    luckMax = 18;
  } else if (atkPwr?.coId === 'ariel') {
    if (atkPwr.level === 'cop') {
      luckMin = 10;
      luckMax = 29;
    } else {
      luckMin = 20;
      luckMax = 49;
    }
  }

  const sevenCritBonusPct = attacker.isCoVehicle === 'seven' ? 25 : 0;

  if (state.rules?.fixedZeroLuck) {
    luckMin = 0;
    luckMax = 0;
  }

  return {
    baseDamage,
    usesAmmo: dmgLookup.usesAmmo,
    atkPct: Math.max(10, atkPct),
    defPct: Math.max(10, defPct),
    luckMin,
    luckMax,
    sevenCritBonusPct
  };
}

export function getCounterEffectiveHp(
  state: GameState,
  defender: UnitState,
  remainingHp: number
): number {
  if (remainingHp <= 0) {
    return 0;
  }
  const defDef = UNIT_DEFS[defender.type];
  if (!defDef.isIndirect && getActiveD2dCo(state, defender.owner) === 'blaze') {
    return Math.max(remainingHp, 80);
  }
  return remainingHp;
}

export function getCounterDamageScale(
  state: GameState,
  originalAttacker: UnitState,
  atkPos: Coord
): number {
  const atkPwr = getActivePowerState(state, originalAttacker.owner);
  const atkTerrain = state.tiles[atkPos.y]?.[atkPos.x]?.terrain ?? 'plain';

  if (atkPwr?.coId === 'zero' && atkPwr.level === 'cop') {
    return 0;
  }
  if (atkPwr?.coId === 'robin' && atkPwr.level === 'cop' && atkTerrain === 'forest') {
    return 0;
  }

  let scale = 1;
  const atkD2d = getActiveD2dCo(state, originalAttacker.owner);
  if (atkD2d === 'robin' && atkTerrain === 'forest') {
    scale *= 0.7;
  }
  if (atkPwr?.coId === 'robin' && atkPwr.level === 'scop') {
    scale *= 0.5;
  }
  return scale;
}

export function canBlazePushTargetTo(
  state: GameState,
  atkPos: Coord,
  defender: UnitState,
  defPos: Coord
): Coord | null {
  if (hexDistance(atkPos, defPos) !== 1) {
    return null;
  }
  const ax = offsetToAxial(atkPos);
  const bx = offsetToAxial(defPos);
  const pushPos = axialToOffset(bx.q + (bx.q - ax.q), bx.r + (bx.r - ax.r));
  if (!inBounds(state, pushPos)) {
    return null;
  }
  if (getUnitAt(state, pushPos)) {
    return null;
  }
  const pushTile = state.tiles[pushPos.y]?.[pushPos.x];
  if (!pushTile) {
    return null;
  }
  if (UNIT_DEFS[defender.type].noDrawbridge && pushTile.terrain === 'drawbridge') {
    return null;
  }
  if (getEffectiveTerrainMoveCost(state, defender, pushTile.terrain) === null) {
    return null;
  }
  return pushPos;
}

export function resolveBlazeKnockbackOrSlam(
  state: GameState,
  tiles: readonly (readonly TileState[])[],
  units: UnitState[],
  attacker: UnitState,
  atkPos: Coord,
  defender: UnitState,
  defPos: Coord,
  defRemainingHp: number,
  events: DomainEvent[]
): {
  readonly tiles: readonly (readonly TileState[])[];
  readonly units: UnitState[];
  readonly defRemainingHp: number;
  readonly finalDefenderPos: Coord;
} {
  if (attacker.isCoVehicle !== 'blaze' || hexDistance(atkPos, defPos) !== 1 || defRemainingHp <= 0) {
    return { tiles, units, defRemainingHp, finalDefenderPos: defPos };
  }

  const pushPos = canBlazePushTargetTo({ ...state, units }, atkPos, defender, defPos);
  if (pushPos) {
    const prevTile = tiles[defPos.y]?.[defPos.x];
    const nextTiles =
      prevTile && prevTile.captureProgress !== 0
        ? tiles.map((row, y) =>
            y === defPos.y
              ? row.map((t, x) => (x === defPos.x ? { ...t, captureProgress: 0 } : t))
              : row
          )
        : tiles;
    const nextUnits = units.map((u) => {
      if (u.id === defender.id || u.loadedInId === defender.id) {
        return { ...u, pos: pushPos };
      }
      return u;
    });
    events.push({ type: 'UnitPushed', unitId: defender.id, from: defPos, to: pushPos });
    return {
      tiles: nextTiles,
      units: nextUnits,
      defRemainingHp,
      finalDefenderPos: pushPos
    };
  }

  const bonusDamage = Math.min(defRemainingHp, 15);
  const nextHp = Math.max(0, defRemainingHp - bonusDamage);
  events.push({
    type: 'CoKnockbackSlam',
    attackerId: attacker.id,
    defenderId: defender.id,
    bonusDamage
  });
  return {
    tiles,
    units,
    defRemainingHp: nextHp,
    finalDefenderPos: defPos
  };
}

const EVEN_DELTAS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [0, -1],
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, 1]
];

const ODD_DELTAS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [0, 1],
  [1, 1]
];

function isBridgeRoadTile(state: GameState, pos: Coord): boolean {
  const t = state.tiles[pos.y]?.[pos.x];
  if (!t || t.terrain !== 'road') {
    return false;
  }
  const isOdd = (pos.y & 1) !== 0;
  const deltas = isOdd ? ODD_DELTAS : EVEN_DELTAS;
  const getT = (x: number, y: number): TerrainId | undefined => state.tiles[y]?.[x]?.terrain;
  const riverDirs: number[] = [];
  for (let dir = 0; dir < deltas.length; dir++) {
    const [dx, dy] = deltas[dir]!;
    if (getT(pos.x + dx, pos.y + dy) === 'river') {
      riverDirs.push(dir);
    }
  }
  if (riverDirs.length < 2) {
    return false;
  }
  for (let i = 0; i < riverDirs.length; i++) {
    for (let j = i + 1; j < riverDirs.length; j++) {
      const a = riverDirs[i]!;
      const b = riverDirs[j]!;
      const diff = Math.abs(a - b);
      const minDiff = Math.min(diff, 6 - diff);
      if (minDiff === 3) {
        return true;
      }
      if (minDiff === 2) {
        const midDir = diff === 2 ? (a + b) / 2 : (Math.max(a, b) + 1) % 6;
        const oppDir = (midDir + 3) % 6;
        const [mdx, mdy] = deltas[midDir]!;
        const [odx, ody] = deltas[oppDir]!;
        if (getT(pos.x + mdx, pos.y + mdy) === 'road' && getT(pos.x + odx, pos.y + ody) === 'road') {
          if (isOdd && midDir === 3) return true;
          if (!isOdd && midDir === 0) return true;
        }
      }
    }
  }
  return false;
}

/**
 * 方案 A 一键必杀瞬时结算（地形隆起/掘进、全军回血/扣血/减油、天气召唤、赛文摇奖、齿轮夫人动员造兵）。
 */
export function resolvePowerImmediateEffects(
  state: GameState,
  playerIndex: number,
  coId: CoId,
  level: 'cop' | 'scop',
  rng: SeededRng
): ImmediatePowerOutcome {
  let tiles = state.tiles;
  let units = [...state.units];
  let players = [...state.players];
  let weather = state.weather;
  let weatherTurns = state.weatherTurns;
  let nextUnitSeq = state.nextUnitSeq;

  const raisedCoords: Coord[] = [];
  const drilledCoords: Coord[] = [];
  const spawnedUnitIds: string[] = [];
  let sevenRoll: number | undefined;

  const setTileAt = (pos: Coord, nextTile: TileState): void => {
    tiles = tiles.map((row, y) =>
      y === pos.y ? row.map((t, x) => (x === pos.x ? nextTile : t)) : row
    );
  };

  if (coId === 'dolly') {
    const dollyUnit = findCoVehicleUnit({ ...state, units }, playerIndex, 'dolly');
    if (dollyUnit) {
      const enemies = units.filter((u) => !u.loadedInId && u.owner !== playerIndex);
      if (level === 'cop') {
        const candidates: Array<{ pos: Coord; score: number }> = [];
        for (let y = 0; y < state.height; y++) {
          for (let x = 0; x < state.width; x++) {
            const c: Coord = { x, y };
            const d = hexDistance(dollyUnit.pos, c);
            if (d < 1 || d > 2) continue;
            const tile = tiles[y]?.[x];
            if (!tile) continue;
            if (state.boss && y === state.boss.railRow) continue;
            if (tile.terrain !== 'plain' && (tile.terrain !== 'road' || isBridgeRoadTile(state, c))) {
              continue;
            }
            if (getUnitAt({ ...state, units }, c)) continue;
            const minEnemyDist =
              enemies.length > 0
                ? Math.min(...enemies.map((e) => hexDistance(c, e.pos)))
                : d;
            const plainPref = tile.terrain === 'plain' ? 50 : 0;
            candidates.push({
              pos: c,
              score: plainPref - minEnemyDist * 10 - d * 2 - (y * state.width + x) * 0.001
            });
          }
        }
        candidates.sort((a, b) => b.score - a.score);
        for (const pick of candidates.slice(0, 3)) {
          setTileAt(pick.pos, { terrain: 'mountain', owner: null, captureProgress: 0 });
          raisedCoords.push(pick.pos);
        }
      } else {
        // SCOP: 选择敌方价值最高的六角主轴射线直线掘进 -> 泥沼 + 路径敌军 -40 HP（保底 1 HP）
        const startAxial = offsetToAxial(dollyUnit.pos);
        const enemyHqCoords: Coord[] = [];
        for (let y = 0; y < state.height; y++) {
          for (let x = 0; x < state.width; x++) {
            const t = tiles[y]?.[x];
            if (t?.terrain === 'hq' && t.owner !== null && t.owner !== playerIndex) {
              enemyHqCoords.push({ x, y });
            }
          }
        }
        let bestRay: Coord[] = [];
        let bestScore = -Infinity;
        for (const [dq, dr] of AXIAL_DIRECTIONS) {
          const ray: Coord[] = [];
          let rayScore = 0;
          for (let step = 1; step <= Math.max(state.width, state.height) + 2; step++) {
            const p = axialToOffset(startAxial.q + dq * step, startAxial.r + dr * step);
            if (!inBounds(state, p)) break;
            ray.push(p);
            const occ = getUnitAt({ ...state, units }, p);
            if (occ && occ.owner !== playerIndex) {
              rayScore += getUnitStrategicBaseValue(occ) + 2000;
            } else if (occ && occ.owner === playerIndex) {
              rayScore -= 200;
            }
            const t = tiles[p.y]?.[p.x];
            if (t?.terrain === 'hq' && t.owner !== playerIndex) {
              rayScore += 9000;
            }
            if (enemies.length > 0) {
              const nearest = Math.min(...enemies.map((e) => hexDistance(p, e.pos)));
              rayScore += Math.max(0, 6 - nearest) * 45;
            } else if (enemyHqCoords.length > 0) {
              const nearestHq = Math.min(...enemyHqCoords.map((hq) => hexDistance(p, hq)));
              rayScore += Math.max(0, 8 - nearestHq) * 40;
            }
          }
          if (ray.length > 0 && rayScore > bestScore) {
            bestScore = rayScore;
            bestRay = ray;
          }
        }
        const hitKeys = new Set<string>();
        for (const c of bestRay) {
          hitKeys.add(`${c.x},${c.y}`);
          const tile = tiles[c.y]?.[c.x];
          if (
            tile &&
            !(state.boss && c.y === state.boss.railRow) &&
            (tile.terrain === 'plain' ||
              tile.terrain === 'forest' ||
              tile.terrain === 'mountain' ||
              (tile.terrain === 'road' && !isBridgeRoadTile(state, c)))
          ) {
            setTileAt(c, { terrain: 'mud', owner: null, captureProgress: 0 });
            drilledCoords.push(c);
          }
        }
        units = units.map((u) =>
          !u.loadedInId && u.owner !== playerIndex && hitKeys.has(`${u.pos.x},${u.pos.y}`)
            ? { ...u, hp: Math.max(1, u.hp - 40) }
            : u
        );
      }
    }
  } else if (coId === 'noah') {
    weather = level === 'cop' ? 'acid_rain' : 'thunderstorm';
    weatherTurns = 2;
    if (level === 'scop') {
      units = units.map((u) =>
        !u.loadedInId && u.owner !== playerIndex ? { ...u, hp: Math.max(1, u.hp - 20) } : u
      );
    }
  } else if (coId === 'claudia' && level === 'scop') {
    units = units.map((u) =>
      !u.loadedInId && u.owner === playerIndex ? { ...u, hp: Math.min(100, u.hp + 20) } : u
    );
  } else if (coId === 'ariel' && level === 'cop') {
    players = players.map((p, idx) =>
      idx === playerIndex ? { ...p, funds: p.funds + 2000 } : p
    );
  } else if (coId === 'seven') {
    if (level === 'cop') {
      sevenRoll = rng.nextInt(1, 6);
      if (sevenRoll === 1) {
        units = units.map((u) =>
          !u.loadedInId && u.owner === playerIndex ? { ...u, hp: Math.max(1, u.hp - 5) } : u
        );
      } else if (sevenRoll === 4 || sevenRoll === 5) {
        players = players.map((p, idx) =>
          idx === playerIndex ? { ...p, funds: p.funds + 3000 } : p
        );
      } else if (sevenRoll === 6) {
        units = units.map((u) =>
          !u.loadedInId && u.owner === playerIndex ? { ...u, hp: Math.min(100, u.hp + 10) } : u
        );
      }
    } else {
      sevenRoll = rng.nextInt(1, 3);
      if (sevenRoll === 1) {
        players = players.map((p, idx) =>
          idx === playerIndex ? { ...p, funds: p.funds + 6000 } : p
        );
        units = units.map((u) =>
          !u.loadedInId && u.owner === playerIndex ? { ...u, hp: Math.min(100, u.hp + 20) } : u
        );
      } else if (sevenRoll === 3) {
        units = units.map((u) =>
          !u.loadedInId && u.owner !== playerIndex ? { ...u, hp: Math.max(1, u.hp - 15) } : u
        );
      }
    }
    players = players.map((p, idx) =>
      idx === playerIndex ? { ...p, sevenRoll: sevenRoll ?? null } : p
    );
  } else if (coId === 'cinder') {
    weather = 'smog';
    weatherTurns = 2;
    if (level === 'scop') {
      units = units.map((u) =>
        !u.loadedInId && u.owner !== playerIndex
          ? {
              ...u,
              hp: Math.max(1, u.hp - 10),
              fuel: Math.max(1, Math.floor(u.fuel * 0.5))
            }
          : u
      );
    }
  } else if (coId === 'cog' && level === 'scop') {
    const ltDef = UNIT_DEFS.LT;
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const tile = tiles[y]?.[x];
        if (tile?.terrain === 'factory' && tile.owner === playerIndex && !getUnitAt({ ...state, units }, { x, y })) {
          const newId = `u_${nextUnitSeq++}`;
          units.push({
            id: newId,
            type: 'LT',
            owner: playerIndex,
            pos: { x, y },
            hp: 70,
            fuel: ltDef.maxFuel,
            ammo: ltDef.maxAmmo,
            acted: false,
            cargoIds: [],
            loadedInId: null
          });
          spawnedUnitIds.push(newId);
        }
      }
    }
    if (spawnedUnitIds.length > 0) {
      players = players.map((p, idx) =>
        idx === playerIndex ? { ...p, hasDeployedUnit: true } : p
      );
    }
  } else if (coId === 'zero' && level === 'scop') {
    players = players.map((p, idx) =>
      idx !== playerIndex ? { ...p, movePenaltyTurns: 1 } : p
    );
  }

  return {
    state: {
      ...state,
      weather,
      weatherTurns,
      tiles,
      units,
      players,
      nextUnitSeq,
      rngState: rng.getState()
    },
    raisedCoords,
    drilledCoords,
    spawnedUnitIds,
    sevenRoll
  };
}

export function addCombatEnergyForPlayer(
  player: PlayerState,
  hpLostByOwnUnit: number,
  ownUnit: Pick<UnitState, 'type' | 'isCoVehicle'>,
  hpDealtToEnemyUnit: number,
  enemyUnit: Pick<UnitState, 'type' | 'isCoVehicle'>,
  chargeMultiplier = 1
): PlayerState {
  // Tag Power 双回合期间双将均停止充能；单人必杀激活期间主席暂停充能
  if (player.tagPhase !== 'none') {
    return player;
  }

  const safeMult = Number.isFinite(chargeMultiplier) && chargeMultiplier > 0 ? chargeMultiplier : 1;
  const takenStars =
    hpLostByOwnUnit > 0
      ? (hpLostByOwnUnit / 100) * (getUnitStrategicBaseValue(ownUnit) / ENERGY_STAR_VALUE) * safeMult
      : 0;
  const dealtStars =
    hpDealtToEnemyUnit > 0
      ? (hpDealtToEnemyUnit / 100) * (getUnitStrategicBaseValue(enemyUnit) / ENERGY_STAR_VALUE) * safeMult
      : 0;

  if (takenStars <= 0 && dealtStars <= 0) {
    return player;
  }

  const nextEnergy = { ...player.energy };
  const primaryDelta = player.activePower !== 'none' ? 0 : takenStars * 1.0 + dealtStars * 0.5;
  if (primaryDelta > 0) {
    nextEnergy[player.primaryCo] = Math.min(
      getMaxCoEnergy(player, player.primaryCo),
      roundEnergy((nextEnergy[player.primaryCo] ?? 0) + primaryDelta)
    );
  }
  if (player.secondaryCo) {
    const sec = player.secondaryCo;
    const secDelta = takenStars * 0.5 + dealtStars * 0.25;
    if (secDelta > 0) {
      nextEnergy[sec] = Math.min(
        getMaxCoEnergy(player, sec),
        roundEnergy((nextEnergy[sec] ?? 0) + secDelta)
      );
    }
  }

  return { ...player, energy: nextEnergy };
}

export function addFlatEnergyStars(player: PlayerState, stars: number): PlayerState {
  if (stars <= 0 || player.tagPhase !== 'none' || player.activePower !== 'none') {
    return player;
  }
  const nextEnergy = { ...player.energy };
  nextEnergy[player.primaryCo] = Math.min(
    getMaxCoEnergy(player, player.primaryCo),
    roundEnergy((nextEnergy[player.primaryCo] ?? 0) + stars)
  );
  return { ...player, energy: nextEnergy };
}

export function applyDestroyedUnitCoEffects(
  player: PlayerState,
  destroyedUnit: UnitState,
  currentDay: number,
  claudiaD2dWasActive: boolean,
  events: DomainEvent[]
): PlayerState {
  if (destroyedUnit.isCoVehicle) {
    const coId = destroyedUnit.isCoVehicle;
    const halvedEnergy = Math.floor(((player.energy[coId] ?? 0) * 0.5) * 10000) / 10000;
    const nextEnergy = { ...player.energy, [coId]: halvedEnergy };
    const nextRebuilds = {
      ...player.coRebuilds,
      [coId]: (player.coRebuilds[coId] ?? 0) + 1
    };
    const nextCooldowns = {
      ...player.coCooldownUntilDay,
      [coId]: currentDay + 2
    };

    const primaryDied = player.primaryCo === coId;
    let primaryCo = player.primaryCo;
    let secondaryCo = player.secondaryCo;
    if (primaryDied && secondaryCo !== null) {
      const oldPrimary = primaryCo;
      primaryCo = secondaryCo;
      secondaryCo = oldPrimary;
      events.push({
        type: 'CoSwapped',
        playerIndex: player.index,
        primaryCo,
        secondaryCo,
        reason: 'primary_destroyed'
      });
    }

    return {
      ...player,
      primaryCo,
      secondaryCo,
      activePower: primaryDied ? 'none' : player.activePower,
      sevenRoll: primaryDied ? null : player.sevenRoll,
      energy: nextEnergy,
      coRebuilds: nextRebuilds,
      coCooldownUntilDay: nextCooldowns
    };
  }

  if (claudiaD2dWasActive) {
    const refund = Math.floor(UNIT_DEFS[destroyedUnit.type].cost * 0.2);
    if (refund > 0) {
      events.push({
        type: 'InsuranceRefunded',
        playerIndex: player.index,
        unitId: destroyedUnit.id,
        amount: refund
      });
      return {
        ...player,
        funds: player.funds + refund
      };
    }
  }

  return player;
}

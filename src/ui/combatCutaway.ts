import type { CoId, Coord, DomainEvent, FactionId, GameState, TerrainId, UnitTypeId, WeatherType } from '../core/types';
import { TERRAIN_DEFS } from '../data/terrain';
import { UNIT_DEFS } from '../data/units';
import { resolveWeaponFxProfile, type WeaponFxProfile } from '../render/PaperFxPool';

export type CombatCutawayTargetKind = 'unit' | 'boss_part' | 'pipe_seam';

export interface CombatCutawaySide {
  readonly kind: CombatCutawayTargetKind;
  readonly unitType: UnitTypeId | null;
  readonly labelZh: string;
  readonly labelEn: string;
  readonly faction: FactionId;
  readonly coId: CoId | null;
  readonly terrainId: TerrainId;
  readonly terrainOwnerFaction: FactionId | 'neutral';
  readonly defenseStars: number;
  readonly hpBefore: number; // 0..100 (or boss hp)
  readonly hpAfter: number;
  readonly maxHp: number;
  readonly damagedPct: number;
  readonly destroyed: boolean;
  readonly stickerUrl: string | null;
  readonly weaponProfile: WeaponFxProfile;
}

export interface CombatCutawayEvent {
  readonly id: number;
  readonly attacker: CombatCutawaySide;
  readonly defender: CombatCutawaySide;
  readonly weather: WeatherType;
  readonly damageDealt: number;
  readonly counterDamage: number;
  readonly stampTag: 'KO!' | 'CRIT!' | 'BOOM!' | 'BANG!';
  readonly isIndirect: boolean;
  readonly diveActive: boolean;
  readonly theaterActive: boolean;
  readonly showCoCutIn: boolean;
  readonly attackerPowerActive: boolean;
  readonly delayMs: number;
  readonly theaterDelayMs: number;
  readonly fireAtMs: number;
  readonly impactAtMs?: number;
  readonly counterFireAtMs?: number | null;
  readonly counterAtMs?: number | null;
  readonly durationMs: number;
}

export interface SquadDisplayCounts {
  readonly maxSlots: number;
  readonly beforeCount: number;
  readonly afterCount: number;
  readonly lostCount: number;
}

/**
 * 计算立体书大剧场中单侧展示的编队单位数量（《高级战争》多编队减员视觉映射，纯函数）：
 * - 常规班组/轻甲（INF/EXO/SCT/LT/FLK/HOV）：满编 5 机；
 * - 重炮/火箭/步行机甲/武装直升机（HOW/KAT/WLK/GUN）：满编 3 机；
 * - 巨型利维坦/Boss 车厢/管线接缝（LEV/boss_part/pipe_seam）：1 机巨无霸主景。
 */
export function computeSquadDisplayCounts(
  kind: CombatCutawayTargetKind,
  unitType: UnitTypeId | null,
  hpBefore: number,
  hpAfter: number,
  maxHp: number
): SquadDisplayCounts {
  const maxSlots =
    kind !== 'unit' || unitType === 'LEV' || unitType === null
      ? 1
      : unitType === 'HOW' || unitType === 'KAT' || unitType === 'WLK' || unitType === 'GUN'
        ? 3
        : 5;
  const denom = Math.max(1, maxHp);
  const toCount = (hp: number): number => {
    if (hp <= 0) return 0;
    return Math.max(1, Math.min(maxSlots, Math.ceil((hp / denom) * maxSlots)));
  };
  const beforeCount = toCount(hpBefore);
  let afterCount = toCount(hpAfter);
  // 若造成重创且单位仍存活、且满编 >= 3，至少在画面上打飞 1 机增强视觉反馈（当掉血 >= 22%）
  if (hpAfter > 0 && beforeCount >= 2 && afterCount === beforeCount && (hpBefore - hpAfter) / denom >= 0.22) {
    afterCount = Math.max(1, beforeCount - 1);
  }
  return {
    maxSlots,
    beforeCount,
    afterCount,
    lostCount: Math.max(0, beforeCount - afterCount)
  };
}

/**
 * 按地形与所属阵营解析立体书剧场中景纸艺立牌素材路径（纯函数，全采用仓库既有素材）。
 */
export function resolveTheaterTerrainProps(
  terrainId: TerrainId,
  ownerFaction: FactionId | 'neutral'
): readonly string[] {
  switch (terrainId) {
    case 'forest':
      return [
        './assets/paper/terrain/forest_a.png',
        './assets/paper/terrain/forest_b.png',
        './assets/paper/terrain/forest_a.png'
      ];
    case 'mountain':
      return [
        './assets/paper/terrain/mountain_b.png',
        './assets/paper/terrain/mountain_a.png'
      ];
    case 'city':
      return [
        `./assets/paper/terrain/city_${ownerFaction}.png`,
        `./assets/paper/terrain/city_${ownerFaction}.png`
      ];
    case 'factory':
      return [`./assets/paper/terrain/factory_${ownerFaction}.png`];
    case 'airport':
      return [`./assets/paper/terrain/airport_${ownerFaction}.png`];
    case 'com_tower':
      return [
        `./assets/paper/terrain/com_tower_${ownerFaction}.png`,
        './assets/paper/terrain/prop_radar_dish.png'
      ];
    case 'hq':
      return [`./assets/paper/terrain/hq_${ownerFaction}.png`];
    case 'drawbridge':
      return ['./assets/paper/terrain/drawbridge_arch.png'];
    case 'road':
      return [
        './assets/paper/terrain/drawbridge_arch.png',
        './assets/paper/terrain/forest_a.png'
      ];
    case 'plain':
      return [
        './assets/paper/terrain/forest_a.png',
        './assets/paper/terrain/forest_b.png'
      ];
    case 'river':
    case 'mud':
      return ['./assets/paper/terrain/forest_b.png'];
    case 'pipe_wall':
      return ['./assets/paper/terrain/pipe_wall.png'];
    case 'pipe_seam':
      return ['./assets/paper/terrain/pipe_seam.png'];
    default:
      return [];
  }
}

export function resolveUnitStickerUrl(
  unitType: UnitTypeId,
  faction: FactionId,
  facing: 'left' | 'right'
): string {
  return `./assets/paper/units/${unitType}_${faction}_${facing}.png`;
}

function resolveStampTag(damage: number, destroyed: boolean): 'KO!' | 'CRIT!' | 'BOOM!' | 'BANG!' {
  if (destroyed) {
    return 'KO!';
  }
  if (damage >= 70) {
    return 'CRIT!';
  }
  if (damage >= 40) {
    return 'BOOM!';
  }
  return 'BANG!';
}

function getActiveCoForPlayer(state: GameState, playerIndex: number): CoId | null {
  const player = state.players[playerIndex];
  if (!player) return null;
  return player.primaryCo ?? null;
}

const BOSS_PART_LABELS: Readonly<Record<string, readonly [string, string]>> = {
  engine: ['牵引车头', 'Locomotive'],
  boiler: ['高压锅炉', 'Boiler Car'],
  turret: ['巨炮主塔', 'Main Turret']
};

/**
 * 从攻防前后的确定性状态与领域事件中提取战地手账交战特写数据（纯函数、零 DOM）。
 */
export function buildCombatCutawayEvent(
  prevState: GameState,
  nextState: GameState,
  unitId: string,
  path: readonly Coord[],
  target: Coord,
  events: readonly DomainEvent[],
  seqId: number,
  options?: {
    readonly fastAi?: boolean;
    readonly diveActive?: boolean;
    readonly theaterActive?: boolean;
    readonly theaterDelayMs?: number;
    readonly moveDelayMs?: number;
    readonly fireAtMs?: number;
    readonly impactAtMs?: number;
    readonly counterFireAtMs?: number | null;
    readonly counterAtMs?: number | null;
    readonly totalDurationMs?: number;
  }
): CombatCutawayEvent | null {
  const prevAtk = prevState.units.find((u) => u.id === unitId);
  if (!prevAtk) {
    return null;
  }
  const atkEv = events.find((e) => e.type === 'UnitAttacked');
  const bossEv = events.find((e) => e.type === 'BossDamaged');
  const seamEv = events.find((e) => e.type === 'PipeSeamDamaged');

  if (!atkEv && !bossEv && !seamEv) {
    return null;
  }

  const nextAtk = nextState.units.find((u) => u.id === unitId);
  const attackerPos = path[path.length - 1] ?? prevAtk.pos;
  const attackerTile = prevState.tiles[attackerPos.y]?.[attackerPos.x];
  const attackerTerrain: TerrainId = attackerTile?.terrain ?? 'plain';
  const attackerTerrainOwnerFaction: FactionId | 'neutral' =
    attackerTile && attackerTile.owner !== null
      ? prevState.players[attackerTile.owner]?.faction ?? 'neutral'
      : 'neutral';
  const attackerFaction: FactionId = prevState.players[prevAtk.owner]?.faction ?? 'crimson';
  const atkDef = UNIT_DEFS[prevAtk.type];
  const dist = Math.abs(attackerPos.x - target.x) + Math.abs(attackerPos.y - target.y);
  const isIndirect = dist > 1 || atkDef.isIndirect;

  const damageDealt =
    atkEv?.type === 'UnitAttacked'
      ? atkEv.damage
      : bossEv?.type === 'BossDamaged'
        ? bossEv.damage
        : seamEv?.type === 'PipeSeamDamaged'
          ? seamEv.damage
          : 0;
  const counterDamage = atkEv?.type === 'UnitAttacked' ? atkEv.counterDamage : 0;

  const attackerHpBefore = prevAtk.hp;
  const attackerHpAfter = nextAtk ? nextAtk.hp : 0;
  const attackerDestroyed = !nextAtk;

  const attackerSide: CombatCutawaySide = {
    kind: 'unit',
    unitType: prevAtk.type,
    labelZh: atkDef.name,
    labelEn: prevAtk.type,
    faction: attackerFaction,
    coId: getActiveCoForPlayer(prevState, prevAtk.owner),
    terrainId: attackerTerrain,
    terrainOwnerFaction: attackerTerrainOwnerFaction,
    defenseStars: TERRAIN_DEFS[attackerTerrain]?.stars ?? 0,
    hpBefore: attackerHpBefore,
    hpAfter: attackerHpAfter,
    maxHp: 100,
    damagedPct: counterDamage,
    destroyed: attackerDestroyed,
    stickerUrl: resolveUnitStickerUrl(prevAtk.type, attackerFaction, 'right'),
    weaponProfile: resolveWeaponFxProfile(prevAtk.type, prevAtk.ammo, isIndirect)
  };

  const targetTile = prevState.tiles[target.y]?.[target.x];
  const targetTerrain: TerrainId = targetTile?.terrain ?? 'plain';
  const targetTerrainOwnerFaction: FactionId | 'neutral' =
    targetTile && targetTile.owner !== null
      ? prevState.players[targetTile.owner]?.faction ?? 'neutral'
      : 'neutral';
  let defenderSide: CombatCutawaySide | null = null;

  if (atkEv?.type === 'UnitAttacked') {
    const prevDef = prevState.units.find(
      (u) => u.pos.x === target.x && u.pos.y === target.y
    );
    if (!prevDef) {
      return null;
    }
    const nextDef = nextState.units.find((u) => u.id === prevDef.id);
    const defFaction: FactionId = prevState.players[prevDef.owner]?.faction ?? 'soot';
    const defUnit = UNIT_DEFS[prevDef.type];
    defenderSide = {
      kind: 'unit',
      unitType: prevDef.type,
      labelZh: defUnit.name,
      labelEn: prevDef.type,
      faction: defFaction,
      coId: getActiveCoForPlayer(prevState, prevDef.owner),
      terrainId: targetTerrain,
      terrainOwnerFaction: targetTerrainOwnerFaction,
      defenseStars: TERRAIN_DEFS[targetTerrain]?.stars ?? 0,
      hpBefore: prevDef.hp,
      hpAfter: nextDef ? nextDef.hp : 0,
      maxHp: 100,
      damagedPct: damageDealt,
      destroyed: !nextDef,
      stickerUrl: resolveUnitStickerUrl(prevDef.type, defFaction, 'left'),
      weaponProfile: resolveWeaponFxProfile(prevDef.type, prevDef.ammo, false)
    };
  } else if (bossEv?.type === 'BossDamaged') {
    const prevPart = prevState.boss?.parts.find((p) => p.id === bossEv.partId);
    const labels = BOSS_PART_LABELS[bossEv.partId] ?? ['铁道炮台', 'Rail Boss'];
    const maxHp = prevPart?.maxHp ?? 100;
    const hpBefore = prevPart?.hp ?? Math.min(maxHp, bossEv.remainingHp + bossEv.damage);
    defenderSide = {
      kind: 'boss_part',
      unitType: null,
      labelZh: labels[0],
      labelEn: labels[1],
      faction: 'soot',
      coId: 'zero',
      terrainId: targetTerrain,
      terrainOwnerFaction: 'soot',
      defenseStars: TERRAIN_DEFS[targetTerrain]?.stars ?? 0,
      hpBefore,
      hpAfter: Math.max(0, bossEv.remainingHp),
      maxHp,
      damagedPct: damageDealt,
      destroyed: bossEv.remainingHp <= 0,
      stickerUrl: './assets/paper/terrain/pipe_wall.png',
      weaponProfile: 'boss_cannon'
    };
  } else if (seamEv?.type === 'PipeSeamDamaged') {
    const prevTile = prevState.tiles[target.y]?.[target.x];
    const hpBefore = prevTile?.seamHp ?? Math.min(100, seamEv.remainingHp + seamEv.damage);
    defenderSide = {
      kind: 'pipe_seam',
      unitType: null,
      labelZh: '管线接缝',
      labelEn: 'Pipe Seam',
      faction: 'soot',
      coId: null,
      terrainId: 'pipe_seam',
      terrainOwnerFaction: 'soot',
      defenseStars: 0,
      hpBefore,
      hpAfter: Math.max(0, seamEv.remainingHp),
      maxHp: 100,
      damagedPct: damageDealt,
      destroyed: seamEv.remainingHp <= 0,
      stickerUrl: './assets/paper/terrain/pipe_seam.png',
      weaponProfile: 'boss_cannon'
    };
  }

  if (!defenderSide) {
    return null;
  }

  const fastAi = Boolean(options?.fastAi);
  const theaterActive = Boolean(options?.theaterActive && !fastAi);
  const diveActive = !theaterActive && Boolean(options?.diveActive && !fastAi);
  const atkPlayer = prevState.players[prevAtk.owner];
  const attackerPowerActive = Boolean(atkPlayer && atkPlayer.activePower !== 'none');
  const showCoCutIn = Boolean(
    (diveActive || theaterActive) &&
      attackerSide.coId &&
      (defenderSide.destroyed || damageDealt >= 65 || attackerPowerActive)
  );
  const theaterDelayMs = Math.max(0, Math.round(options?.theaterDelayMs ?? 0));
  const delayMs = Math.max(0, Math.min(700, Math.round(options?.moveDelayMs ?? 0)));
  const fireAtMs = Math.max(
    80,
    Math.round(options?.fireAtMs ?? (theaterActive ? 340 : Math.max(90, delayMs)))
  );
  const durationMs =
    options?.totalDurationMs !== undefined
      ? Math.max(700, Math.round(options.totalDurationMs))
      : fastAi
        ? 950
        : counterDamage > 0
          ? 2400
          : 2100;

  return {
    id: seqId,
    attacker: attackerSide,
    defender: defenderSide,
    weather: prevState.weather,
    damageDealt,
    counterDamage,
    stampTag: resolveStampTag(damageDealt, defenderSide.destroyed),
    isIndirect,
    diveActive,
    theaterActive,
    showCoCutIn,
    attackerPowerActive,
    delayMs,
    theaterDelayMs,
    fireAtMs,
    impactAtMs: options?.impactAtMs,
    counterFireAtMs: options?.counterFireAtMs,
    counterAtMs: options?.counterAtMs,
    durationMs
  };
}

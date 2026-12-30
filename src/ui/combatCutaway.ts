import type { CoId, Coord, DomainEvent, FactionId, GameState, TerrainId, UnitTypeId } from '../core/types';
import { TERRAIN_DEFS } from '../data/terrain';
import { UNIT_DEFS } from '../data/units';

export type CombatCutawayTargetKind = 'unit' | 'boss_part' | 'pipe_seam';

export interface CombatCutawaySide {
  readonly kind: CombatCutawayTargetKind;
  readonly unitType: UnitTypeId | null;
  readonly labelZh: string;
  readonly labelEn: string;
  readonly faction: FactionId;
  readonly coId: CoId | null;
  readonly terrainId: TerrainId;
  readonly defenseStars: number;
  readonly hpBefore: number; // 0..100 (or boss hp)
  readonly hpAfter: number;
  readonly maxHp: number;
  readonly damagedPct: number;
  readonly destroyed: boolean;
  readonly stickerUrl: string | null;
}

export interface CombatCutawayEvent {
  readonly id: number;
  readonly attacker: CombatCutawaySide;
  readonly defender: CombatCutawaySide;
  readonly damageDealt: number;
  readonly counterDamage: number;
  readonly stampTag: 'KO!' | 'CRIT!' | 'BOOM!' | 'BANG!';
  readonly isIndirect: boolean;
  readonly diveActive: boolean;
  readonly showCoCutIn: boolean;
  readonly attackerPowerActive: boolean;
  readonly delayMs: number;
  readonly impactAtMs?: number;
  readonly counterAtMs?: number | null;
  readonly durationMs: number;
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
    readonly moveDelayMs?: number;
    readonly impactAtMs?: number;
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
  const attackerTerrain: TerrainId = prevState.tiles[attackerPos.y]?.[attackerPos.x]?.terrain ?? 'plain';
  const attackerFaction: FactionId = prevState.players[prevAtk.owner]?.faction ?? 'crimson';
  const atkDef = UNIT_DEFS[prevAtk.type];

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
    defenseStars: TERRAIN_DEFS[attackerTerrain]?.stars ?? 0,
    hpBefore: attackerHpBefore,
    hpAfter: attackerHpAfter,
    maxHp: 100,
    damagedPct: counterDamage,
    destroyed: attackerDestroyed,
    stickerUrl: resolveUnitStickerUrl(prevAtk.type, attackerFaction, 'right')
  };

  const targetTerrain: TerrainId = prevState.tiles[target.y]?.[target.x]?.terrain ?? 'plain';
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
      defenseStars: TERRAIN_DEFS[targetTerrain]?.stars ?? 0,
      hpBefore: prevDef.hp,
      hpAfter: nextDef ? nextDef.hp : 0,
      maxHp: 100,
      damagedPct: damageDealt,
      destroyed: !nextDef,
      stickerUrl: resolveUnitStickerUrl(prevDef.type, defFaction, 'left')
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
      defenseStars: TERRAIN_DEFS[targetTerrain]?.stars ?? 0,
      hpBefore,
      hpAfter: Math.max(0, bossEv.remainingHp),
      maxHp,
      damagedPct: damageDealt,
      destroyed: bossEv.remainingHp <= 0,
      stickerUrl: './assets/paper/terrain/pipe_wall.png'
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
      defenseStars: 0,
      hpBefore,
      hpAfter: Math.max(0, seamEv.remainingHp),
      maxHp: 100,
      damagedPct: damageDealt,
      destroyed: seamEv.remainingHp <= 0,
      stickerUrl: './assets/paper/terrain/pipe_seam.png'
    };
  }

  if (!defenderSide) {
    return null;
  }

  const dist = Math.abs(attackerPos.x - target.x) + Math.abs(attackerPos.y - target.y);
  const fastAi = Boolean(options?.fastAi);
  const diveActive = Boolean(options?.diveActive && !fastAi);
  const atkPlayer = prevState.players[prevAtk.owner];
  const attackerPowerActive = Boolean(atkPlayer && atkPlayer.activePower !== 'none');
  const showCoCutIn = Boolean(
    diveActive &&
      attackerSide.coId &&
      (defenderSide.destroyed || damageDealt >= 65 || attackerPowerActive)
  );
  const delayMs = Math.max(0, Math.min(700, Math.round(options?.moveDelayMs ?? 0)));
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
    damageDealt,
    counterDamage,
    stampTag: resolveStampTag(damageDealt, defenderSide.destroyed),
    isIndirect: dist > 1,
    diveActive,
    showCoCutIn,
    attackerPowerActive,
    delayMs,
    impactAtMs: options?.impactAtMs,
    counterAtMs: options?.counterAtMs,
    durationMs
  };
}

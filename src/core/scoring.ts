import type {
  BonusStampSpec,
  DifficultyId,
  GameState,
  PlayerMatchStats
} from './types';

export type ScoreRank = 'S' | 'A' | 'B' | 'C';

export interface BonusStampEvaluation {
  readonly spec: BonusStampSpec;
  readonly achieved: boolean;
  readonly statusText: string;
}

export interface MatchScoreSummary {
  readonly speedScore: number;
  readonly powerScore: number;
  readonly techniqueScore: number;
  readonly totalScore: number;
  readonly rank: ScoreRank;
  readonly parDays: number;
  readonly daysTaken: number;
  readonly difficulty: DifficultyId;
  readonly bonusStamp?: BonusStampEvaluation;
}

const ZERO_STATS: PlayerMatchStats = {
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

export function getDifficultyAdjustedParDays(baseParDays: number, difficulty: DifficultyId = 'standard'): number {
  if (difficulty === 'story') {
    return baseParDays + 2;
  }
  if (difficulty === 'commander') {
    return Math.max(3, baseParDays - 1);
  }
  return baseParDays;
}

/**
 * 评估关卡「战地荣誉挑战章（Bonus Stamp）」是否达成（纯确定性，仅依据 GameState）。
 */
export function evaluateBonusStamp(
  state: GameState,
  playerIndex = 0
): BonusStampEvaluation | null {
  const spec = state.campaign?.bonusStamp;
  if (!spec) {
    return null;
  }
  const isWinner = state.winner === playerIndex;
  const pStats = state.stats[playerIndex] ?? ZERO_STATS;
  const targetVal = spec.value ?? 1;

  let conditionMet = false;
  let statusText = '';

  switch (spec.kind) {
    case 'max_units_lost': {
      conditionMet = pStats.unitsLost <= targetVal;
      statusText = `战损 ${pStats.unitsLost} / ≤${targetVal}`;
      break;
    }
    case 'max_days': {
      conditionMet = state.day <= targetVal;
      statusText = `第 ${state.day} 天 / ≤${targetVal} 天`;
      break;
    }
    case 'min_kills': {
      conditionMet = pStats.kills >= targetVal;
      statusText = `歼敌 ${pStats.kills} / ${targetVal}`;
      break;
    }
    case 'no_co_lost': {
      const coLost = pStats.coVehiclesLost ?? 0;
      conditionMet = coLost === 0;
      statusText = coLost === 0 ? 'CO 座驾零击沉' : `CO 座驾损失 ${coLost}`;
      break;
    }
    case 'capture_hq': {
      conditionMet = state.winReason === 'hq_captured';
      statusText = state.winReason === 'hq_captured' ? '占领敌方 HQ 制胜' : '需占领 HQ 获胜';
      break;
    }
    case 'hold_buildings_kind': {
      let ownedCount = 0;
      const terrain = spec.terrain ?? 'city';
      for (const row of state.tiles) {
        for (const t of row) {
          if (t.owner === playerIndex && t.terrain === terrain) {
            ownedCount += 1;
          }
        }
      }
      conditionMet = ownedCount >= targetVal;
      statusText = `据点 ${ownedCount} / ${targetVal}`;
      break;
    }
    case 'seam_breached': {
      const breached = pStats.seamsBreached ?? 0;
      conditionMet = breached >= targetVal;
      statusText = `破墙 ${breached} / ${targetVal}`;
      break;
    }
    case 'boss_parts_all_down': {
      const parts = state.boss?.parts ?? [];
      const destroyed = parts.filter((p) => p.hp <= 0).length;
      conditionMet = parts.length > 0 && destroyed === parts.length;
      statusText = `车厢击毁 ${destroyed} / ${parts.length || 3}`;
      break;
    }
    case 'tag_activated': {
      const count = pStats.tagPowersActivated ?? 0;
      conditionMet = count >= targetVal;
      statusText = `双重必杀 ${count} / ${targetVal}`;
      break;
    }
  }

  return {
    spec,
    achieved: isWinner && conditionMet,
    statusText
  };
}

/**
 * 依据 GDD §7.8 结算 300 分制战绩总分（速度 + 战力 + 技术）、S/A/B/C 评级与荣誉挑战章。
 */
export function evaluateMatchScore(state: GameState, playerIndex = 0): MatchScoreSummary {
  const difficulty: DifficultyId = state.difficulty ?? 'standard';
  const rawParDays = state.campaign?.parDays ?? (state.width >= 14 ? 12 : 9);
  const parDays = getDifficultyAdjustedParDays(rawParDays, difficulty);
  const daysTaken = state.day;
  const daysOver = Math.max(0, daysTaken - parDays);
  const isWinner = state.winner === playerIndex;

  const speedScore = isWinner
    ? Math.max(20, 100 - daysOver * 5)
    : Math.max(10, 60 - daysOver * 5);

  const pStats = state.stats[playerIndex] ?? ZERO_STATS;

  let powerScore: number;
  if (pStats.enemyValueDestroyed <= 0) {
    if (
      isWinner &&
      (state.winReason === 'survive_days' ||
        state.winReason === 'hq_captured' ||
        state.winReason === 'boss_destroyed') &&
      pStats.ownValueLost <= 3000
    ) {
      powerScore = 92;
    } else if (pStats.ownValueLost === 0) {
      powerScore = 80;
    } else {
      powerScore = 45;
    }
  } else {
    const ratio = pStats.enemyValueDestroyed / Math.max(1000, pStats.ownValueLost);
    let rawPower: number;
    if (ratio >= 2.0) {
      rawPower = 100;
    } else if (ratio >= 1.0) {
      rawPower = Math.round(75 + (ratio - 1.0) * 25);
    } else {
      rawPower = Math.max(20, Math.round(20 + ratio * 55));
    }
    powerScore =
      isWinner && state.winReason === 'survive_days' && pStats.ownValueLost <= 3000
        ? Math.max(92, rawPower)
        : rawPower;
  }

  let techniqueScore: number;
  if (pStats.attacksMade === 0) {
    techniqueScore = isWinner && pStats.unitsLost === 0 ? 95 : 60;
  } else {
    const avgDmg = pStats.damageDealtHp / pStats.attacksMade;
    const killRate = pStats.kills / pStats.attacksMade;
    techniqueScore = Math.max(
      20,
      Math.min(
        100,
        Math.round(52 + Math.min(30, avgDmg * 0.6) + Math.min(24, killRate * 48) - pStats.unitsLost * 4)
      )
    );
  }

  const totalScore = speedScore + powerScore + techniqueScore;
  const rank: ScoreRank =
    state.winner !== null && !isWinner
      ? 'C'
      : totalScore >= 280
        ? 'S'
        : totalScore >= 250
          ? 'A'
          : totalScore >= 200
            ? 'B'
            : 'C';

  const bonusStamp = evaluateBonusStamp(state, playerIndex) ?? undefined;

  return {
    speedScore,
    powerScore,
    techniqueScore,
    totalScore,
    rank,
    parDays,
    daysTaken,
    difficulty,
    ...(bonusStamp ? { bonusStamp } : {})
  };
}

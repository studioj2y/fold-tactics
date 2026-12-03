import type { GameState, PlayerMatchStats } from './types';

export type ScoreRank = 'S' | 'A' | 'B' | 'C';

export interface MatchScoreSummary {
  readonly speedScore: number;
  readonly powerScore: number;
  readonly techniqueScore: number;
  readonly totalScore: number;
  readonly rank: ScoreRank;
  readonly parDays: number;
  readonly daysTaken: number;
}

const ZERO_STATS: PlayerMatchStats = {
  attacksMade: 0,
  damageDealtHp: 0,
  kills: 0,
  enemyValueDestroyed: 0,
  unitsLost: 0,
  ownValueLost: 0
};

/**
 * 依据 GDD §7.8 结算 300 分制战绩总分（速度 + 战力 + 技术）与 S/A/B/C 评级。
 */
export function evaluateMatchScore(state: GameState, playerIndex = 0): MatchScoreSummary {
  const parDays = state.campaign?.parDays ?? (state.width >= 14 ? 12 : 9);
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

  return {
    speedScore,
    powerScore,
    techniqueScore,
    totalScore,
    rank,
    parDays,
    daysTaken
  };
}

import { pickNextAiCommand } from '../../src/ai';
import { applyCommand, createInitialStateFromMap } from '../../src/core';
import type { CoId, DifficultyId, MapSpec, UnitTypeId } from '../../src/core/types';
import { ALL_SELECTABLE_CO_IDS } from '../../src/data/cos';
import { SKIRMISH_MAPS } from '../../src/data/maps';

export interface SimMatchConfig {
  readonly map: MapSpec;
  readonly p0Cos: readonly [CoId, CoId | null];
  readonly p1Cos: readonly [CoId, CoId | null];
  readonly seed: number;
  readonly maxDays: number;
  readonly difficulty?: DifficultyId;
  readonly tagEnabled?: boolean;
}

export interface SimMatchResult {
  readonly mapId: string;
  readonly p0Co: CoId;
  readonly p1Co: CoId;
  readonly winner: number;
  readonly days: number;
  readonly winReason: string;
  readonly unitsBuilt: Readonly<Partial<Record<UnitTypeId, number>>>;
  readonly copCount: number;
  readonly scopCount: number;
  readonly tagCount: number;
}

export interface CoBalanceRow {
  readonly coId: CoId;
  readonly games: number;
  readonly wins: number;
  readonly winRate: number;
  readonly p0WinRate: number;
  readonly p1WinRate: number;
}

export interface BalanceSummaryReport {
  readonly totalMatches: number;
  readonly avgDays: number;
  readonly avgTagsPerMatch: number;
  readonly avgPowersPerMatch: number;
  readonly p0WinRate: number;
  readonly coRows: readonly CoBalanceRow[];
  readonly unitBuildCounts: Readonly<Record<UnitTypeId, number>>;
  readonly outliers: readonly CoBalanceRow[];
}

/**
 * 运行单场确定性 AI-vs-AI 对局，返回胜负、天数、建造统计与必杀发动次数。
 */
export function runSingleBalanceMatch(cfg: SimMatchConfig): SimMatchResult {
  let state = createInitialStateFromMap(cfg.map, cfg.seed, {
    difficulty: cfg.difficulty ?? 'standard',
    maxDays: cfg.maxDays,
    tagOverride: cfg.tagEnabled ?? true,
    weatherOverride: 'clear',
    playerCosOverride: {
      0: cfg.p0Cos,
      1: cfg.p1Cos
    }
  });

  const built: Partial<Record<UnitTypeId, number>> = {};
  let copCount = 0;
  let scopCount = 0;
  let tagCount = 0;

  const maxSteps = cfg.maxDays * 96;
  for (let step = 0; step < maxSteps && state.winner === null; step++) {
    const cmd = pickNextAiCommand(state, state.activePlayer, {
      difficulty: cfg.difficulty ?? 'standard'
    });
    if (cmd.type === 'Build') {
      built[cmd.unitType] = (built[cmd.unitType] ?? 0) + 1;
    } else if (cmd.type === 'ActivatePower') {
      if (cmd.kind === 'cop') copCount += 1;
      else if (cmd.kind === 'scop') scopCount += 1;
      else tagCount += 1;
    }
    try {
      state = applyCommand(state, cmd).state;
    } catch {
      state = applyCommand(state, { type: 'EndTurn' }).state;
    }
  }

  return {
    mapId: cfg.map.id,
    p0Co: cfg.p0Cos[0],
    p1Co: cfg.p1Cos[0],
    winner: state.winner ?? 0,
    days: state.day,
    winReason: state.winReason ?? 'turn_limit',
    unitsBuilt: built,
    copCount,
    scopCount,
    tagCount
  };
}

/**
 * 生成镜像配对的确定性赛程（每组 CO 对决互换 P0/P1 先后手，消除先手偏差）。
 */
export function buildBalanceSchedule(
  totalMatches: number,
  maps: readonly MapSpec[] = SKIRMISH_MAPS,
  cos: readonly CoId[] = ALL_SELECTABLE_CO_IDS,
  maxDays = 18
): readonly SimMatchConfig[] {
  const schedule: SimMatchConfig[] = [];
  const pairList: Array<readonly [CoId, CoId]> = [];
  for (let i = 0; i < cos.length; i++) {
    for (let j = i + 1; j < cos.length; j++) {
      pairList.push([cos[i]!, cos[j]!]);
    }
  }

  let pairIdx = 0;
  let mapIdx = 0;
  let seedBase = 20261124;

  while (schedule.length < totalMatches) {
    const [coA, coB] = pairList[pairIdx % pairList.length]!;
    const partnerA = cos[(cos.indexOf(coA) + 1) % cos.length]!;
    const partnerB = cos[(cos.indexOf(coB) + 1) % cos.length]!;
    const map = maps[mapIdx % maps.length]!;
    const seed = seedBase++;

    schedule.push({
      map,
      p0Cos: [coA, partnerA],
      p1Cos: [coB, partnerB],
      seed,
      maxDays
    });
    if (schedule.length < totalMatches) {
      schedule.push({
        map,
        p0Cos: [coB, partnerB],
        p1Cos: [coA, partnerA],
        seed,
        maxDays
      });
    }
    pairIdx += 1;
    mapIdx += 1;
  }

  return schedule;
}

export function summarizeBalanceResults(
  results: readonly SimMatchResult[],
  cos: readonly CoId[] = ALL_SELECTABLE_CO_IDS
): BalanceSummaryReport {
  const coStats = new Map<
    CoId,
    { games: number; wins: number; p0Games: number; p0Wins: number; p1Games: number; p1Wins: number }
  >();
  for (const co of cos) {
    coStats.set(co, { games: 0, wins: 0, p0Games: 0, p0Wins: 0, p1Games: 0, p1Wins: 0 });
  }

  const unitBuildCounts: Record<UnitTypeId, number> = {
    INF: 0,
    EXO: 0,
    SCT: 0,
    SUP: 0,
    LT: 0,
    HOV: 0,
    WLK: 0,
    LEV: 0,
    HOW: 0,
    KAT: 0,
    FLK: 0,
    GUN: 0
  };

  let totalDays = 0;
  let totalTags = 0;
  let totalPowers = 0;
  let p0Wins = 0;

  for (const r of results) {
    totalDays += r.days;
    totalTags += r.tagCount;
    totalPowers += r.copCount + r.scopCount + r.tagCount;
    if (r.winner === 0) p0Wins += 1;

    const s0 = coStats.get(r.p0Co);
    if (s0) {
      s0.games += 1;
      s0.p0Games += 1;
      if (r.winner === 0) {
        s0.wins += 1;
        s0.p0Wins += 1;
      }
    }
    const s1 = coStats.get(r.p1Co);
    if (s1) {
      s1.games += 1;
      s1.p1Games += 1;
      if (r.winner === 1) {
        s1.wins += 1;
        s1.p1Wins += 1;
      }
    }

    for (const [ut, cnt] of Object.entries(r.unitsBuilt) as Array<[UnitTypeId, number]>) {
      unitBuildCounts[ut] = (unitBuildCounts[ut] ?? 0) + cnt;
    }
  }

  const n = Math.max(1, results.length);
  const coRows: CoBalanceRow[] = [...coStats.entries()]
    .map(([coId, s]) => ({
      coId,
      games: s.games,
      wins: s.wins,
      winRate: s.games > 0 ? Number(((s.wins / s.games) * 100).toFixed(2)) : 0,
      p0WinRate: s.p0Games > 0 ? Number(((s.p0Wins / s.p0Games) * 100).toFixed(2)) : 0,
      p1WinRate: s.p1Games > 0 ? Number(((s.p1Wins / s.p1Games) * 100).toFixed(2)) : 0
    }))
    .sort((a, b) => b.winRate - a.winRate);

  const outliers = coRows.filter((r) => r.games > 0 && (r.winRate < 46 || r.winRate > 54));

  return {
    totalMatches: results.length,
    avgDays: Number((totalDays / n).toFixed(2)),
    avgTagsPerMatch: Number((totalTags / n).toFixed(2)),
    avgPowersPerMatch: Number((totalPowers / n).toFixed(2)),
    p0WinRate: Number(((p0Wins / n) * 100).toFixed(2)),
    coRows,
    unitBuildCounts,
    outliers
  };
}

import type { CoId, DifficultyId, MatchScoreSummary, ScoreRank } from '../core';
import { CO_DEFS } from '../data/cos';

const CAMPAIGN_STORAGE_KEY = 'ironstack_campaign_v1';

const RANK_ORDER: Readonly<Record<ScoreRank, number>> = {
  C: 1,
  B: 2,
  A: 3,
  S: 4
};

export interface MissionBestRecord {
  readonly bestScore: number;
  readonly bestRank: ScoreRank;
  readonly bestDays: number;
  readonly bonusStampEarned?: boolean;
  readonly bestRankByDifficulty?: Readonly<Partial<Record<DifficultyId, ScoreRank>>>;
}

export type CampaignProgressMap = Readonly<Record<string, MissionBestRecord>>;

function isScoreRank(v: unknown): v is ScoreRank {
  return v === 'S' || v === 'A' || v === 'B' || v === 'C';
}

/**
 * 从浏览器 localStorage 安全读取序章/战役关卡历史最高评级存档。
 */
export function loadCampaignProgress(): CampaignProgressMap {
  try {
    const raw = window.localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, MissionBestRecord> = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
      const rec = val as Partial<MissionBestRecord>;
      if (
        typeof rec.bestScore === 'number' &&
        Number.isFinite(rec.bestScore) &&
        isScoreRank(rec.bestRank) &&
        typeof rec.bestDays === 'number' &&
        Number.isFinite(rec.bestDays)
      ) {
        const diffMap: Partial<Record<DifficultyId, ScoreRank>> = {};
        if (rec.bestRankByDifficulty && typeof rec.bestRankByDifficulty === 'object') {
          for (const d of ['story', 'standard', 'commander'] as const) {
            const rv = (rec.bestRankByDifficulty as Record<string, unknown>)[d];
            if (isScoreRank(rv)) {
              diffMap[d] = rv;
            }
          }
        }
        out[key] = {
          bestScore: rec.bestScore,
          bestRank: rec.bestRank,
          bestDays: rec.bestDays,
          ...(rec.bonusStampEarned ? { bonusStampEarned: true } : {}),
          ...(Object.keys(diffMap).length > 0 ? { bestRankByDifficulty: diffMap } : {})
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * 写入指定战役关卡通关后的最佳成绩、荣誉挑战章与分难度火漆评级，并返回更新后的只读记录表。
 */
export function recordMissionVictory(
  mapId: string,
  summary: MatchScoreSummary
): CampaignProgressMap {
  const prevMap = loadCampaignProgress();
  const prev = prevMap[mapId];
  const bonusEarned = Boolean(prev?.bonusStampEarned || summary.bonusStamp?.achieved);
  const diff: DifficultyId = summary.difficulty ?? 'standard';
  const prevDiffMap = prev?.bestRankByDifficulty ?? {};
  const prevDiffRank = prevDiffMap[diff];
  const nextDiffRank =
    prevDiffRank && RANK_ORDER[prevDiffRank] >= RANK_ORDER[summary.rank]
      ? prevDiffRank
      : summary.rank;
  const bestRankByDifficulty: Readonly<Partial<Record<DifficultyId, ScoreRank>>> = {
    ...prevDiffMap,
    [diff]: nextDiffRank
  };
  const baseRecord =
    prev && prev.bestScore > summary.totalScore
      ? prev
      : {
          bestScore: summary.totalScore,
          bestRank: summary.rank,
          bestDays: summary.daysTaken
        };
  const nextRecord: MissionBestRecord = {
    bestScore: baseRecord.bestScore,
    bestRank: baseRecord.bestRank,
    bestDays: baseRecord.bestDays,
    ...(bonusEarned ? { bonusStampEarned: true } : {}),
    bestRankByDifficulty
  };
  const nextMap: CampaignProgressMap = { ...prevMap, [mapId]: nextRecord };
  try {
    window.localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(nextMap));
  } catch {
    // 忽略无痕模式或存储受限环境异常
  }
  return nextMap;
}

/**
 * 判断指定指挥官在当前战役存档进度下是否已解锁可供遭遇战编组。
 */
export function isCoUnlocked(
  coId: CoId,
  progress: CampaignProgressMap,
  forceUnlockAll = false
): boolean {
  const def = CO_DEFS[coId];
  if (!def.isPlayable) {
    return false;
  }
  if (!def.unlockAfterMapId) {
    return true;
  }
  return forceUnlockAll || Boolean(progress[def.unlockAfterMapId]);
}

export function hasForceUnlockParam(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('unlock_all') === '1';
  } catch {
    return false;
  }
}

function findHighestClearedIndex(
  progress: CampaignProgressMap,
  orderedMapIds: readonly string[]
): number {
  let highest = -1;
  for (let i = 0; i < orderedMapIds.length; i++) {
    const id = orderedMapIds[i];
    if (id && progress[id]) {
      highest = i;
    }
  }
  return highest;
}

/**
 * 判断指定战役关卡是否已解锁：首关默认开放，后续按序推进至最高已通关的下一关（兼容旧版跳关存档）。
 */
export function isCampaignMapUnlocked(
  mapId: string,
  progress: CampaignProgressMap,
  orderedMapIds: readonly string[],
  forceUnlockAll = false
): boolean {
  const index = orderedMapIds.indexOf(mapId);
  if (index === -1) {
    return false;
  }
  if (forceUnlockAll || index === 0) {
    return true;
  }
  const highestCleared = findHighestClearedIndex(progress, orderedMapIds);
  return index <= highestCleared + 1;
}

/**
 * 返回当前可推进的最前线战役关卡 ID；全部通关时返回最后一关 ID。
 */
export function getNextCampaignFrontierId(
  progress: CampaignProgressMap,
  orderedMapIds: readonly string[]
): string {
  if (orderedMapIds.length === 0) {
    return '';
  }
  const highestCleared = findHighestClearedIndex(progress, orderedMapIds);
  const nextIndex = Math.min(highestCleared + 1, orderedMapIds.length - 1);
  return orderedMapIds[nextIndex] ?? orderedMapIds[0]!;
}

/**
 * 判断爱芮尔前线真实身份是否已在 2-3 通关或全解锁模式下揭晓。
 */
export function isArielIdentityRevealed(
  progress: CampaignProgressMap,
  forceUnlockAll = false
): boolean {
  return Boolean(forceUnlockAll || progress['campaign_2_3']);
}

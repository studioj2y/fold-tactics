import type { CoId, MatchScoreSummary, ScoreRank } from '../core';
import { CO_DEFS } from '../data/cos';

const CAMPAIGN_STORAGE_KEY = 'ironstack_campaign_v1';

export interface MissionBestRecord {
  readonly bestScore: number;
  readonly bestRank: ScoreRank;
  readonly bestDays: number;
}

export type CampaignProgressMap = Readonly<Record<string, MissionBestRecord>>;

/**
 * 从浏览器 localStorage 安全读取序章/战役关卡历史最高评级存档。
 */
export function loadCampaignProgress(): CampaignProgressMap {
  try {
    const raw = window.localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, MissionBestRecord> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (!val || typeof val !== 'object') continue;
      const rec = val as Partial<MissionBestRecord>;
      if (
        typeof rec.bestScore === 'number' &&
        (rec.bestRank === 'S' || rec.bestRank === 'A' || rec.bestRank === 'B' || rec.bestRank === 'C') &&
        typeof rec.bestDays === 'number'
      ) {
        out[key] = {
          bestScore: rec.bestScore,
          bestRank: rec.bestRank,
          bestDays: rec.bestDays
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * 写入指定战役关卡通关后的最佳成绩，并返回更新后的只读记录表。
 */
export function recordMissionVictory(
  mapId: string,
  summary: MatchScoreSummary
): CampaignProgressMap {
  const prevMap = loadCampaignProgress();
  const prev = prevMap[mapId];
  const nextRecord: MissionBestRecord =
    prev && prev.bestScore > summary.totalScore
      ? prev
      : {
          bestScore: summary.totalScore,
          bestRank: summary.rank,
          bestDays: summary.daysTaken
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

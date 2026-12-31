const BEST_PROGRESS_STORAGE_KEY = 'foldout_tactics_best_attempt_progress_v1';

export type BestAttemptProgressMap = Readonly<Record<string, number>>;

export function loadBestAttemptProgress(): BestAttemptProgressMap {
  if (typeof window === 'undefined' || !window.localStorage) {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(BEST_PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        out[k] = Math.max(0, Math.min(100, Math.round(v)));
      }
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * 记录本关历史最佳尝试进度（So Close + Race Your Best 标尺）。
 * 返回更新前/后的个人最佳百分比以及是否刷新纪录。
 */
export function recordBestAttemptProgress(
  mapId: string,
  currentPercent: number
): { readonly previousBest: number; readonly bestPercent: number; readonly isNewBest: boolean } {
  const clamped = Math.max(0, Math.min(100, Math.round(currentPercent)));
  const existing = loadBestAttemptProgress();
  const previousBest = existing[mapId] ?? 0;
  const bestPercent = Math.max(previousBest, clamped);
  const isNewBest = clamped > previousBest && clamped > 0;
  if (isNewBest && typeof window !== 'undefined' && window.localStorage) {
    try {
      const next = { ...existing, [mapId]: bestPercent };
      window.localStorage.setItem(BEST_PROGRESS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // 忽略私密模式或存储配额限制
    }
  }
  return { previousBest, bestPercent, isNewBest };
}

export const PUZZLE_PROGRESS_KEY = 'fold-tactics.puzzles.v1';

export type PuzzleProgressMap = Readonly<Record<string, { readonly solvedAt: number; readonly days: number }>>;

function defaultStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadPuzzleProgress(storage: Storage | null = defaultStorage()): PuzzleProgressMap {
  if (!storage) return {};
  try {
    const raw = storage.getItem(PUZZLE_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, { readonly solvedAt: number; readonly days: number }> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (v && typeof v === 'object' && typeof (v as { days?: unknown }).days === 'number') {
        out[k] = {
          solvedAt:
            typeof (v as { solvedAt?: unknown }).solvedAt === 'number'
              ? (v as { solvedAt: number }).solvedAt
              : 0,
          days: (v as { days: number }).days
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function recordPuzzleSolved(
  puzzleId: string,
  days: number,
  storage: Storage | null = defaultStorage(),
  nowMs = Date.now()
): PuzzleProgressMap {
  const prev = loadPuzzleProgress(storage);
  const next: PuzzleProgressMap = {
    ...prev,
    [puzzleId]: { solvedAt: nowMs, days }
  };
  if (storage) {
    try {
      storage.setItem(PUZZLE_PROGRESS_KEY, JSON.stringify(next));
    } catch {
      // 忽略受限存储
    }
  }
  return next;
}

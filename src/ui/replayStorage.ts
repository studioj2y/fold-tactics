import {
  applyCommand,
  createInitialStateFromMap,
  type CoId,
  type Command,
  type GameState,
  type MapSpec,
  type MatchRulesConfig,
  type ScoreRank,
  type WinReason
} from '../core';

export const REPLAY_STORAGE_KEY = 'fold-tactics.replays.v1';
export const MAX_SAVED_REPLAYS = 20;

export interface SavedReplayRecord {
  readonly id: string;
  readonly version: 1;
  readonly savedAt: number;
  readonly mapId: string;
  readonly mapName: string;
  readonly mode: 'campaign' | 'skirmish' | 'puzzle';
  readonly seed: number;
  readonly rules?: MatchRulesConfig;
  readonly selectedCos: readonly [CoId, CoId];
  readonly winner: number;
  readonly winReason: WinReason | null;
  readonly days: number;
  readonly rank: ScoreRank;
  readonly totalScore: number;
  readonly commands: readonly Command[];
}

export interface ReplayTimeline {
  readonly states: readonly GameState[];
  readonly turnStartIndices: ReadonlyMap<number, number>;
}

function defaultStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadSavedReplays(
  storage: Storage | null = defaultStorage()
): readonly SavedReplayRecord[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(REPLAY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedReplayRecord =>
        Boolean(item) &&
        typeof item === 'object' &&
        (item as SavedReplayRecord).version === 1 &&
        typeof (item as SavedReplayRecord).id === 'string' &&
        typeof (item as SavedReplayRecord).mapId === 'string' &&
        Array.isArray((item as SavedReplayRecord).commands)
    );
  } catch {
    return [];
  }
}

export function saveReplayRecord(
  record: Omit<SavedReplayRecord, 'id' | 'version' | 'savedAt'>,
  storage: Storage | null = defaultStorage(),
  nowMs = Date.now()
): readonly SavedReplayRecord[] {
  const prev = loadSavedReplays(storage);
  const entry: SavedReplayRecord = {
    ...record,
    id: `rep_${nowMs}_${Math.abs(record.seed) % 10000}`,
    version: 1,
    savedAt: nowMs
  };
  const next = [entry, ...prev].slice(0, MAX_SAVED_REPLAYS);
  if (storage) {
    try {
      storage.setItem(REPLAY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // 若空间不足尝试缩减至最近 8 条
      try {
        storage.setItem(REPLAY_STORAGE_KEY, JSON.stringify(next.slice(0, 8)));
      } catch {
        // 忽略受限存储环境
      }
    }
  }
  return next;
}

export function deleteReplayRecord(
  replayId: string,
  storage: Storage | null = defaultStorage()
): readonly SavedReplayRecord[] {
  const next = loadSavedReplays(storage).filter((r) => r.id !== replayId);
  if (storage) {
    try {
      storage.setItem(REPLAY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // 忽略受限存储环境
    }
  }
  return next;
}

/**
 * 将确定性录像指令流展开为完整状态时间轴，并索引每个回合首帧用于瞬间跳回合。
 */
export function buildReplayTimeline(
  spec: MapSpec,
  record: Pick<SavedReplayRecord, 'seed' | 'rules' | 'commands'>
): ReplayTimeline {
  const initial = createInitialStateFromMap(spec, record.seed, record.rules);
  const states: GameState[] = [initial];
  const turnStartIndices = new Map<number, number>([[1, 0]]);
  let cur = initial;

  for (const cmd of record.commands) {
    if (cur.winner !== null) {
      break;
    }
    try {
      cur = applyCommand(cur, cmd).state;
      const idx = states.length;
      states.push(cur);
      if (cur.activePlayer === 0 && !turnStartIndices.has(cur.day)) {
        turnStartIndices.set(cur.day, idx);
      }
    } catch {
      break;
    }
  }

  return { states, turnStartIndices };
}

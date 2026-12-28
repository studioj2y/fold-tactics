import type { CoId, GameState } from '../core/types';

export const MATCH_SESSION_STORAGE_KEY = 'fold-tactics.match-session.v1';

export interface SavedMatchSession {
  readonly version: 1;
  readonly savedAt: number;
  readonly mapId: string;
  readonly mapName: string;
  readonly missionCode?: string;
  readonly mode: 'campaign' | 'skirmish' | 'puzzle';
  readonly opponentMode: 'ai' | 'hotseat';
  readonly selectedCos: readonly [CoId, CoId];
  readonly day: number;
  readonly activePlayer: number;
  readonly state: GameState;
}

export interface SaveMatchSessionInput {
  readonly mapId: string;
  readonly mapName: string;
  readonly missionCode?: string;
  readonly mode: 'campaign' | 'skirmish' | 'puzzle';
  readonly opponentMode: 'ai' | 'hotseat';
  readonly selectedCos: readonly [CoId, CoId];
  readonly state: GameState;
}

function isValidGameStateSnapshot(raw: unknown): raw is GameState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const s = raw as Partial<GameState>;
  if (
    typeof s.mapId !== 'string' ||
    typeof s.width !== 'number' ||
    typeof s.height !== 'number' ||
    s.width <= 0 ||
    s.height <= 0 ||
    typeof s.day !== 'number' ||
    s.day < 1 ||
    typeof s.activePlayer !== 'number' ||
    s.winner !== null
  ) {
    return false;
  }
  if (!Array.isArray(s.tiles) || s.tiles.length !== s.height) return false;
  if (!Array.isArray(s.players) || s.players.length < 2) return false;
  if (!Array.isArray(s.units)) return false;
  return true;
}

export function clearMatchSession(storage: Storage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(MATCH_SESSION_STORAGE_KEY);
  } catch {
    // 忽略无痕模式或存储受限环境异常
  }
}

function defaultStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * 将进行中的战局自动序列化写入本地存储；若战局已分胜负则自动清除旧存档。
 */
export function saveMatchSession(
  input: SaveMatchSessionInput,
  storage: Storage | null = defaultStorage(),
  nowMs = Date.now()
): SavedMatchSession | null {
  if (input.state.winner !== null) {
    clearMatchSession(storage);
    return null;
  }
  const payload: SavedMatchSession = {
    version: 1,
    savedAt: nowMs,
    mapId: input.mapId,
    mapName: input.mapName,
    missionCode: input.missionCode,
    mode: input.mode,
    opponentMode: input.opponentMode,
    selectedCos: [input.selectedCos[0], input.selectedCos[1]],
    day: input.state.day,
    activePlayer: input.state.activePlayer,
    state: input.state
  };
  if (storage) {
    try {
      storage.setItem(MATCH_SESSION_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      return null;
    }
  }
  return payload;
}

/**
 * 安全读取最近一次未完结的中局存档；遇损坏数据自动清理并返回 null。
 */
export function loadMatchSession(storage: Storage | null = defaultStorage()): SavedMatchSession | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(MATCH_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedMatchSession> | null;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.version !== 1 ||
      typeof parsed.mapId !== 'string' ||
      typeof parsed.mapName !== 'string' ||
      (parsed.mode !== 'campaign' && parsed.mode !== 'skirmish' && parsed.mode !== 'puzzle') ||
      (parsed.opponentMode !== 'ai' && parsed.opponentMode !== 'hotseat') ||
      !Array.isArray(parsed.selectedCos) ||
      parsed.selectedCos.length !== 2 ||
      !isValidGameStateSnapshot(parsed.state)
    ) {
      clearMatchSession(storage);
      return null;
    }
    return {
      version: 1,
      savedAt: typeof parsed.savedAt === 'number' && Number.isFinite(parsed.savedAt) ? parsed.savedAt : 0,
      mapId: parsed.mapId,
      mapName: parsed.mapName,
      missionCode: typeof parsed.missionCode === 'string' ? parsed.missionCode : undefined,
      mode: parsed.mode,
      opponentMode: parsed.opponentMode,
      selectedCos: [parsed.selectedCos[0] as CoId, parsed.selectedCos[1] as CoId],
      day: parsed.state.day,
      activePlayer: parsed.state.activePlayer,
      state: parsed.state
    };
  } catch {
    clearMatchSession(storage);
    return null;
  }
}

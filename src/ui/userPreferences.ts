import type { DifficultyId } from '../core/types';

export const USER_PREFS_STORAGE_KEY = 'fold-tactics.prefs.v1';

export type QualityPreset = 'extra' | 'standard' | 'eco';

export type BattleCameraMode = 'player_dive' | 'dramatic_only' | 'off';

export interface UserPreferences {
  readonly bgmVolume: number; // 0..1
  readonly sfxVolume: number; // 0..1
  readonly audioMuted: boolean;
  readonly qualityPreset: QualityPreset;
  readonly combatCutaway: boolean;
  readonly battleCameraMode: BattleCameraMode;
  readonly difficulty?: DifficultyId;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  bgmVolume: 0.72,
  sfxVolume: 0.80,
  audioMuted: false,
  qualityPreset: 'extra',
  combatCutaway: true,
  battleCameraMode: 'player_dive'
};

export function hasSavedQualityPreset(storage: Storage | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(USER_PREFS_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<{ qualityPreset: string }> | null;
    return Boolean(
      parsed &&
        (parsed.qualityPreset === 'extra' ||
          parsed.qualityPreset === 'high' ||
          parsed.qualityPreset === 'standard' ||
          parsed.qualityPreset === 'eco')
    );
  } catch {
    return false;
  }
}

function clamp01(val: number): number {
  if (!Number.isFinite(val)) return 0.75;
  return Math.max(0, Math.min(1, val));
}

function defaultStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadUserPreferences(storage: Storage | null = defaultStorage()): UserPreferences {
  if (!storage) return DEFAULT_USER_PREFERENCES;
  try {
    const raw = storage.getItem(USER_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_USER_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences> | null;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_USER_PREFERENCES;
    const rawPreset = (parsed as { qualityPreset?: string }).qualityPreset;
    const qualityPreset: QualityPreset =
      rawPreset === 'extra' || rawPreset === 'high'
        ? 'extra'
        : rawPreset === 'standard' || rawPreset === 'eco'
          ? rawPreset
          : DEFAULT_USER_PREFERENCES.qualityPreset;
    const difficulty: DifficultyId | undefined =
      parsed.difficulty === 'story' ||
      parsed.difficulty === 'standard' ||
      parsed.difficulty === 'commander'
        ? parsed.difficulty
        : undefined;
    const rawBattleCam = (parsed as { battleCameraMode?: string }).battleCameraMode;
    const battleCameraMode: BattleCameraMode =
      rawBattleCam === 'player_dive' || rawBattleCam === 'dramatic_only' || rawBattleCam === 'off'
        ? rawBattleCam
        : DEFAULT_USER_PREFERENCES.battleCameraMode;
    return {
      bgmVolume:
        typeof parsed.bgmVolume === 'number'
          ? clamp01(parsed.bgmVolume)
          : DEFAULT_USER_PREFERENCES.bgmVolume,
      sfxVolume:
        typeof parsed.sfxVolume === 'number'
          ? clamp01(parsed.sfxVolume)
          : DEFAULT_USER_PREFERENCES.sfxVolume,
      audioMuted:
        typeof parsed.audioMuted === 'boolean'
          ? parsed.audioMuted
          : DEFAULT_USER_PREFERENCES.audioMuted,
      qualityPreset,
      combatCutaway:
        typeof parsed.combatCutaway === 'boolean'
          ? parsed.combatCutaway
          : DEFAULT_USER_PREFERENCES.combatCutaway,
      battleCameraMode,
      ...(difficulty ? { difficulty } : {})
    };
  } catch {
    return DEFAULT_USER_PREFERENCES;
  }
}

export function saveUserPreferences(
  prefs: UserPreferences,
  storage: Storage | null = defaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(USER_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // 忽略无痕模式或存储受限环境异常
  }
}

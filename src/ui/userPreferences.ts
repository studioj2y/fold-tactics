import type { DifficultyId } from '../core/types';

export const USER_PREFS_STORAGE_KEY = 'fold-tactics.prefs.v1';

export type QualityPreset = 'high' | 'standard' | 'eco';

export interface UserPreferences {
  readonly bgmVolume: number; // 0..1
  readonly sfxVolume: number; // 0..1
  readonly audioMuted: boolean;
  readonly qualityPreset: QualityPreset;
  readonly combatCutaway: boolean;
  readonly difficulty?: DifficultyId;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  bgmVolume: 0.72,
  sfxVolume: 0.80,
  audioMuted: false,
  qualityPreset: 'high',
  combatCutaway: true
};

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
    const qualityPreset: QualityPreset =
      parsed.qualityPreset === 'high' ||
      parsed.qualityPreset === 'standard' ||
      parsed.qualityPreset === 'eco'
        ? parsed.qualityPreset
        : DEFAULT_USER_PREFERENCES.qualityPreset;
    const difficulty: DifficultyId | undefined =
      parsed.difficulty === 'story' ||
      parsed.difficulty === 'standard' ||
      parsed.difficulty === 'commander'
        ? parsed.difficulty
        : undefined;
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

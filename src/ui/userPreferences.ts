import type { DifficultyId } from '../core/types';

export const USER_PREFS_STORAGE_KEY = 'fold-tactics.prefs.v1';

export type QualityPreset = 'extra' | 'standard' | 'eco';

export type BattleCameraMode = 'player_dive' | 'dramatic_only' | 'off';

/**
 * 战斗画面演出模式：
 * - player_only（默认）：玩家主动交战展开华丽大画面立体书剧场，AI 回合走地图快速演出；
 * - all：玩家与视野内 AI 交战均展开大画面立体书剧场（AI 2.5× 极速时自动退回地图快演）；
 * - off：关闭大画面剧场，使用地图内常规演出（3D 沙盘轻俯冲 + 差异弹道 + 精简底边战报条）。
 */
export type BattleAnimationMode = 'player_only' | 'all' | 'off';

export interface UserPreferences {
  readonly bgmVolume: number; // 0..1
  readonly sfxVolume: number; // 0..1
  readonly audioMuted: boolean;
  readonly qualityPreset: QualityPreset;
  readonly combatCutaway: boolean;
  readonly battleCameraMode: BattleCameraMode;
  readonly battleAnimationMode?: BattleAnimationMode;
  readonly difficulty?: DifficultyId;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  bgmVolume: 0.72,
  sfxVolume: 0.80,
  audioMuted: false,
  qualityPreset: 'extra',
  combatCutaway: true,
  battleCameraMode: 'player_dive',
  battleAnimationMode: 'player_only'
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
    const rawBattleAnim = (parsed as { battleAnimationMode?: string }).battleAnimationMode;
    const battleAnimationMode: BattleAnimationMode =
      rawBattleAnim === 'player_only' || rawBattleAnim === 'all' || rawBattleAnim === 'off'
        ? rawBattleAnim
        : DEFAULT_USER_PREFERENCES.battleAnimationMode!;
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
      battleAnimationMode,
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

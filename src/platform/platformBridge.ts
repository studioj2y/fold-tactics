import type { AchievementId } from '../core/achievements';
import type { CampaignProgressMap } from '../ui/campaignProgress';
import type { PuzzleProgressMap } from '../ui/puzzleProgress';
import {
  INTERLUDE_CHOICES_STORAGE_KEY,
  INTERLUDE_SEEN_STORAGE_KEY
} from '../ui/interludeProgress';
import { PUZZLE_PROGRESS_KEY } from '../ui/puzzleProgress';
import { resolveBuildTarget, type BuildTarget } from './buildTarget';

export type SaveSlotId = 'slot_1' | 'slot_2' | 'slot_3';

export const SAVE_SLOT_IDS: readonly SaveSlotId[] = ['slot_1', 'slot_2', 'slot_3'];

const CAMPAIGN_STORAGE_KEY = 'ironstack_campaign_v1';
const ACTIVE_SLOT_STORAGE_KEY = 'fold-tactics.active_slot.v1';
const SLOT_KEY_PREFIX = 'fold-tactics.profile_slot.v1.';

export interface ProfileSlotData {
  readonly slotId: SaveSlotId;
  readonly label: string;
  readonly updatedAt: number;
  readonly campaignProgress: CampaignProgressMap;
  readonly puzzleProgress: PuzzleProgressMap;
  readonly seenInterludes: readonly string[];
  readonly interludeChoices: Readonly<Record<string, string>>;
  readonly achievements: readonly AchievementId[];
  readonly skirmishWonMapIds: readonly string[];
  readonly customRulesWonCount: number;
  readonly archiveOpened: boolean;
  readonly replayWatched: boolean;
  readonly polaroidExported: boolean;
}

export interface FoldSaveBundle {
  readonly format: 'foldout-tactics-save';
  readonly version: 1;
  readonly exportedAt: number;
  readonly sourceBuild: BuildTarget;
  readonly checksum: string;
  readonly payload: Omit<ProfileSlotData, 'slotId'>;
}

export interface FoldSaveParseResult {
  readonly ok: boolean;
  readonly bundle?: FoldSaveBundle;
  readonly error?: string;
}

interface TauriInternalsLike {
  invoke?: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

/**
 * 检测当前是否运行在 Tauri v2 独立原生桌面客户端内。
 */
export function isTauriRuntime(): boolean {
  try {
    return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  } catch {
    return false;
  }
}

async function invokeTauri<T = unknown>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T | null> {
  if (!isTauriRuntime()) return null;
  try {
    const internals = (window as unknown as { __TAURI_INTERNALS__?: TauriInternalsLike })
      .__TAURI_INTERNALS__;
    if (typeof internals?.invoke === 'function') {
      return await internals.invoke<T>(cmd, args);
    }
  } catch {
    // 降级静默处理
  }
  return null;
}

/**
 * 确定性 FNV-1a 32-bit 十六进制校验和，用于验证 `.foldsave` 便携存档完整性。
 */
export function computeFoldSaveChecksum(payloadJson: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < payloadJson.length; i++) {
    hash ^= payloadJson.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function createEmptySlotData(slotId: SaveSlotId, label?: string): ProfileSlotData {
  const num = slotId === 'slot_1' ? 1 : slotId === 'slot_2' ? 2 : 3;
  return {
    slotId,
    label: label ?? `Campaign ${num}`,
    updatedAt: 0,
    campaignProgress: {},
    puzzleProgress: {},
    seenInterludes: [],
    interludeChoices: {},
    achievements: [],
    skirmishWonMapIds: [],
    customRulesWonCount: 0,
    archiveOpened: false,
    replayWatched: false,
    polaroidExported: false
  };
}

function defaultStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function safeReadJson<T>(storage: Storage | null, key: string, fallback: T): T {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(storage: Storage | null, key: string, val: unknown): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(val));
  } catch {
    // 忽略配额或无痕模式限制
  }
}

export function getActiveSaveSlotId(storage: Storage | null = defaultStorage()): SaveSlotId {
  const raw = storage?.getItem(ACTIVE_SLOT_STORAGE_KEY);
  if (raw === 'slot_1' || raw === 'slot_2' || raw === 'slot_3') {
    return raw;
  }
  return 'slot_1';
}

function sanitizeSlotData(slotId: SaveSlotId, raw: unknown): ProfileSlotData {
  const base = createEmptySlotData(slotId);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return base;
  }
  const obj = raw as Partial<ProfileSlotData>;
  return {
    slotId,
    label: typeof obj.label === 'string' && obj.label.trim().length > 0 ? obj.label.trim() : base.label,
    updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : 0,
    campaignProgress:
      obj.campaignProgress && typeof obj.campaignProgress === 'object' && !Array.isArray(obj.campaignProgress)
        ? obj.campaignProgress
        : {},
    puzzleProgress:
      obj.puzzleProgress && typeof obj.puzzleProgress === 'object' && !Array.isArray(obj.puzzleProgress)
        ? obj.puzzleProgress
        : {},
    seenInterludes: Array.isArray(obj.seenInterludes)
      ? obj.seenInterludes.filter((x): x is string => typeof x === 'string')
      : [],
    interludeChoices:
      obj.interludeChoices && typeof obj.interludeChoices === 'object' && !Array.isArray(obj.interludeChoices)
        ? obj.interludeChoices
        : {},
    achievements: Array.isArray(obj.achievements)
      ? (obj.achievements.filter((x): x is AchievementId => typeof x === 'string') as AchievementId[])
      : [],
    skirmishWonMapIds: Array.isArray(obj.skirmishWonMapIds)
      ? obj.skirmishWonMapIds.filter((x): x is string => typeof x === 'string')
      : [],
    customRulesWonCount:
      typeof obj.customRulesWonCount === 'number' && Number.isFinite(obj.customRulesWonCount)
        ? obj.customRulesWonCount
        : 0,
    archiveOpened: Boolean(obj.archiveOpened),
    replayWatched: Boolean(obj.replayWatched),
    polaroidExported: Boolean(obj.polaroidExported)
  };
}

/**
 * 读取指定槽位档案；若是首次启动且 slot_1 尚未初始化，自动无损迁移旧单槽 localStorage 数据。
 */
export function loadSaveSlot(
  slotId: SaveSlotId,
  storage: Storage | null = defaultStorage()
): ProfileSlotData {
  const key = `${SLOT_KEY_PREFIX}${slotId}`;
  const raw = storage?.getItem(key);
  if (raw) {
    try {
      return sanitizeSlotData(slotId, JSON.parse(raw));
    } catch {
      return createEmptySlotData(slotId);
    }
  }
  if (slotId === 'slot_1' && storage) {
    const legacyCampaign = safeReadJson<CampaignProgressMap>(storage, CAMPAIGN_STORAGE_KEY, {});
    const legacyPuzzles = safeReadJson<PuzzleProgressMap>(storage, PUZZLE_PROGRESS_KEY, {});
    const legacySeen = safeReadJson<string[]>(storage, INTERLUDE_SEEN_STORAGE_KEY, []);
    const legacyChoices = safeReadJson<Record<string, string>>(storage, INTERLUDE_CHOICES_STORAGE_KEY, {});
    const hasLegacy =
      Object.keys(legacyCampaign).length > 0 ||
      Object.keys(legacyPuzzles).length > 0 ||
      legacySeen.length > 0;
    if (hasLegacy) {
      const migrated: ProfileSlotData = {
        ...createEmptySlotData('slot_1'),
        updatedAt: Date.now(),
        campaignProgress: legacyCampaign,
        puzzleProgress: legacyPuzzles,
        seenInterludes: legacySeen,
        interludeChoices: legacyChoices
      };
      safeWriteJson(storage, key, migrated);
      return migrated;
    }
  }
  return createEmptySlotData(slotId);
}

export function loadAllSaveSlots(
  storage: Storage | null = defaultStorage()
): readonly ProfileSlotData[] {
  return SAVE_SLOT_IDS.map((id) => loadSaveSlot(id, storage));
}

/**
 * 将指定槽位档案原子写入本地存储，并在 Tauri 独立端同步至原生磁盘/云存档接口。
 */
export function saveSlotData(
  slot: ProfileSlotData,
  storage: Storage | null = defaultStorage(),
  syncLegacyKeys = true
): ProfileSlotData {
  const stamped: ProfileSlotData = { ...slot, updatedAt: Date.now() };
  safeWriteJson(storage, `${SLOT_KEY_PREFIX}${slot.slotId}`, stamped);
  if (syncLegacyKeys && getActiveSaveSlotId(storage) === slot.slotId) {
    safeWriteJson(storage, CAMPAIGN_STORAGE_KEY, stamped.campaignProgress);
    safeWriteJson(storage, PUZZLE_PROGRESS_KEY, stamped.puzzleProgress);
    safeWriteJson(storage, INTERLUDE_SEEN_STORAGE_KEY, stamped.seenInterludes);
    safeWriteJson(storage, INTERLUDE_CHOICES_STORAGE_KEY, stamped.interludeChoices);
  }
  if (isTauriRuntime()) {
    void invokeTauri('platform_save_slot', {
      slotId: stamped.slotId,
      payloadJson: JSON.stringify(stamped)
    });
  }
  return stamped;
}

/**
 * 切换当前激活存档槽位，并将目标槽位的战役/谜题/幕间进度镜像到运行时主存储键。
 */
export function switchActiveSaveSlot(
  nextSlotId: SaveSlotId,
  storage: Storage | null = defaultStorage()
): ProfileSlotData {
  if (storage) {
    try {
      storage.setItem(ACTIVE_SLOT_STORAGE_KEY, nextSlotId);
    } catch {
      // ignore
    }
  }
  const slot = loadSaveSlot(nextSlotId, storage);
  safeWriteJson(storage, CAMPAIGN_STORAGE_KEY, slot.campaignProgress);
  safeWriteJson(storage, PUZZLE_PROGRESS_KEY, slot.puzzleProgress);
  safeWriteJson(storage, INTERLUDE_SEEN_STORAGE_KEY, slot.seenInterludes);
  safeWriteJson(storage, INTERLUDE_CHOICES_STORAGE_KEY, slot.interludeChoices);
  return slot;
}

export function resetSaveSlot(
  slotId: SaveSlotId,
  storage: Storage | null = defaultStorage()
): ProfileSlotData {
  const empty = createEmptySlotData(slotId);
  return saveSlotData(empty, storage, true);
}

/**
 * 序列化 `.foldsave` 便携跨端存档文件（带版本号与 FNV-1a 校验和，支持 Web Demo → 独立正式版无损继承）。
 */
export function serializeFoldSave(
  slot: ProfileSlotData,
  opts?: { readonly sourceBuild?: BuildTarget; readonly nowMs?: number }
): string {
  const { slotId: _omit, ...payload } = slot;
  const payloadJson = JSON.stringify(payload);
  const bundle: FoldSaveBundle = {
    format: 'foldout-tactics-save',
    version: 1,
    exportedAt: opts?.nowMs ?? Date.now(),
    sourceBuild: opts?.sourceBuild ?? resolveBuildTarget(),
    checksum: computeFoldSaveChecksum(payloadJson),
    payload
  };
  return JSON.stringify(bundle, null, 2);
}

/**
 * 解析并校验 `.foldsave` JSON 文本；损坏、篡改或未知版本将安全拒绝。
 */
export function parseFoldSave(rawJson: string): FoldSaveParseResult {
  try {
    const parsed = JSON.parse(rawJson) as Partial<FoldSaveBundle>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Invalid JSON object' };
    }
    if (parsed.format !== 'foldout-tactics-save') {
      return { ok: false, error: 'Unrecognized .foldsave format' };
    }
    if (parsed.version !== 1) {
      return { ok: false, error: `Unsupported save version: ${String(parsed.version)}` };
    }
    if (!parsed.payload || typeof parsed.payload !== 'object' || Array.isArray(parsed.payload)) {
      return { ok: false, error: 'Missing save payload' };
    }
    const expected = computeFoldSaveChecksum(JSON.stringify(parsed.payload));
    if (typeof parsed.checksum !== 'string' || parsed.checksum !== expected) {
      return { ok: false, error: 'Checksum mismatch — file may be corrupted' };
    }
    return {
      ok: true,
      bundle: {
        format: 'foldout-tactics-save',
        version: 1,
        exportedAt: typeof parsed.exportedAt === 'number' ? parsed.exportedAt : Date.now(),
        sourceBuild: parsed.sourceBuild === 'web-demo' ? 'web-demo' : 'full',
        checksum: parsed.checksum,
        payload: parsed.payload
      }
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to parse JSON' };
  }
}

/**
 * 将解析校验通过的 `.foldsave` 存档导入指定槽位（默认保留目标槽位 ID 并合并写入）。
 */
export function importFoldSaveIntoSlot(
  rawJson: string,
  targetSlotId: SaveSlotId,
  storage: Storage | null = defaultStorage()
): { readonly ok: boolean; readonly slot?: ProfileSlotData; readonly error?: string } {
  const res = parseFoldSave(rawJson);
  if (!res.ok || !res.bundle) {
    return { ok: false, error: res.error ?? 'Invalid save file' };
  }
  const clean = sanitizeSlotData(targetSlotId, { ...res.bundle.payload, slotId: targetSlotId });
  const saved = saveSlotData(clean, storage, true);
  return { ok: true, slot: saved };
}

/**
 * 触发 `.foldsave` 文件导出：Tauri 独立端写入原生本地路径，Web 端触发浏览器下载。
 */
export async function exportFoldSaveFile(slot: ProfileSlotData): Promise<boolean> {
  const json = serializeFoldSave(slot);
  const fileName = `foldout-tactics-${slot.slotId}-${new Date().toISOString().slice(0, 10)}.foldsave`;
  if (isTauriRuntime()) {
    const savedPath = await invokeTauri<string | null>('save_foldsave_file', {
      defaultFileName: fileName,
      content: json
    });
    if (savedPath) return true;
  }
  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    return false;
  }
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/**
 * 通知原生平台层（Tauri / Steamworks）解锁对应成就；Web 端静默忽略。
 */
export function notifyPlatformAchievementUnlocked(achievementId: AchievementId): void {
  if (isTauriRuntime()) {
    void invokeTauri('platform_unlock_achievement', { achievementId });
  }
}

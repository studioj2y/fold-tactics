import type { InterludeBackdropId, InterludeSpec } from '../data/interludes';
import { isCampaignMapUnlocked, type CampaignProgressMap } from './campaignProgress';

export const INTERLUDE_SEEN_STORAGE_KEY = 'fold-tactics.interludes.seen';
export const INTERLUDE_CHOICES_STORAGE_KEY = 'fold-tactics.interludes.choices';

export const INTERLUDE_BACKDROP_IDS: readonly InterludeBackdropId[] = [
  'command_tent',
  'crimson_hangar',
  'trench_dawn',
  'troop_train',
  'forest_campfire',
  'azure_tower',
  'amber_teahouse'
];

export function resolveInterludeBackdropUrl(backdrop: InterludeBackdropId): string {
  return `./assets/interludes/${backdrop}.webp`;
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) {
    return storage;
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function hasSkipInterludeParam(search?: string): boolean {
  try {
    const rawSearch =
      search !== undefined
        ? search
        : typeof window !== 'undefined'
          ? window.location.search
          : '';
    return new URLSearchParams(rawSearch).get('skip_interlude') === '1';
  } catch {
    return false;
  }
}

export function loadSeenInterludes(storage?: StorageLike | null): readonly string[] {
  const target = resolveStorage(storage);
  if (!target) {
    return [];
  }
  try {
    const raw = target.getItem(INTERLUDE_SEEN_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item === 'string' && item.trim().length > 0 && !seen.has(item)) {
        seen.add(item);
        out.push(item);
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function markInterludeSeen(
  interludeId: string,
  storage?: StorageLike | null
): readonly string[] {
  const target = resolveStorage(storage);
  const existing = loadSeenInterludes(target);
  const trimmed = interludeId.trim();
  if (trimmed.length === 0 || existing.includes(trimmed)) {
    return existing;
  }
  const next = [...existing, trimmed];
  if (target) {
    try {
      target.setItem(INTERLUDE_SEEN_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // 忽略无痕模式或存储受限环境异常
    }
  }
  return next;
}

export function loadInterludeChoices(
  storage?: StorageLike | null
): Readonly<Record<string, string>> {
  const target = resolveStorage(storage);
  if (!target) {
    return {};
  }
  try {
    const raw = target.getItem(INTERLUDE_CHOICES_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (key.trim().length > 0 && typeof value === 'string' && value.trim().length > 0) {
        out[key] = value;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function recordInterludeChoice(
  interludeId: string,
  optionId: string,
  storage?: StorageLike | null
): Readonly<Record<string, string>> {
  const target = resolveStorage(storage);
  const existing = loadInterludeChoices(target);
  const cleanId = interludeId.trim();
  const cleanOption = optionId.trim();
  if (cleanId.length === 0 || cleanOption.length === 0) {
    return existing;
  }
  const next: Record<string, string> = { ...existing, [cleanId]: cleanOption };
  if (target) {
    try {
      target.setItem(INTERLUDE_CHOICES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // 忽略无痕模式或存储受限环境异常
    }
  }
  return next;
}

export function shouldAutoPlayInterlude(
  interludeId: string,
  seenIds: readonly string[] | ReadonlySet<string>,
  skipParam: boolean
): boolean {
  if (skipParam || interludeId.trim().length === 0) {
    return false;
  }
  if (Array.isArray(seenIds)) {
    return !seenIds.includes(interludeId);
  }
  return !(seenIds as ReadonlySet<string>).has(interludeId);
}

/**
 * 判断某篇幕间手记在世界地图书签与战情档案馆中是否已解锁可手动重温。
 */
export function isInterludeUnlocked(
  spec: InterludeSpec,
  campaignProgress: CampaignProgressMap,
  seenIds: readonly string[],
  orderedCampaignMapIds: readonly string[],
  forceUnlockAll = false
): boolean {
  if (forceUnlockAll || seenIds.includes(spec.id)) {
    return true;
  }
  if (spec.afterMapId) {
    return Boolean(campaignProgress[spec.afterMapId]);
  }
  if (spec.beforeMapId === 'prologue_0_1') {
    return true;
  }
  if (spec.beforeMapId.trim().length > 0) {
    return isCampaignMapUnlocked(
      spec.beforeMapId,
      campaignProgress,
      orderedCampaignMapIds,
      forceUnlockAll
    );
  }
  return false;
}

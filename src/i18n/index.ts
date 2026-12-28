import { useEffect, useState } from 'preact/hooks';
import { EN_US_MESSAGES } from './en-US';
import { preloadNarrativePack } from './narrative';
import type { LocaleId, MessageParams } from './types';
import { ZH_CN_MESSAGES, type UiMessageKey, type UiMessageMap } from './zh-CN';

export * from './types';
export * from './dataLocale';
export * from './narrative';
export type { UiMessageKey, UiMessageMap } from './zh-CN';

export const LOCALE_STORAGE_KEY = 'fold-tactics.locale.v1';

const DICTIONARIES: Readonly<Record<LocaleId, UiMessageMap>> = {
  'zh-CN': ZH_CN_MESSAGES,
  'en-US': EN_US_MESSAGES
};

export function normalizeLocale(raw?: string | null): LocaleId | null {
  if (!raw) return null;
  const low = raw.trim().toLowerCase();
  if (low === 'en' || low === 'en-us' || low === 'en-gb' || low.startsWith('en-')) {
    return 'en-US';
  }
  if (low === 'zh' || low === 'zh-cn' || low === 'zh-hans' || low.startsWith('zh-')) {
    return 'zh-CN';
  }
  return null;
}

function defaultStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function resolveInitialLocale(opts?: {
  readonly search?: string;
  readonly storage?: Storage | null;
}): LocaleId {
  const search = opts?.search ?? (typeof window !== 'undefined' ? window.location?.search ?? '' : '');
  if (search) {
    try {
      const params = new URLSearchParams(search);
      const fromUrl = normalizeLocale(params.get('lang') ?? params.get('locale'));
      if (fromUrl) return fromUrl;
    } catch {
      // ignore invalid query string
    }
  }
  const storage = opts?.storage !== undefined ? opts.storage : defaultStorage();
  if (storage) {
    try {
      const fromStore = normalizeLocale(storage.getItem(LOCALE_STORAGE_KEY));
      if (fromStore) return fromStore;
    } catch {
      // ignore private mode
    }
  }
  return 'zh-CN';
}

let activeLocale: LocaleId = resolveInitialLocale();
if (activeLocale !== 'zh-CN') {
  void preloadNarrativePack(activeLocale);
}
const listeners = new Set<(next: LocaleId) => void>();

export function getLocale(): LocaleId {
  return activeLocale;
}

export function setLocale(next: LocaleId, storage: Storage | null = defaultStorage()): LocaleId {
  if (next !== 'zh-CN') {
    void preloadNarrativePack(next);
  }
  if (activeLocale !== next) {
    activeLocale = next;
    for (const fn of listeners) {
      fn(next);
    }
  }
  if (storage) {
    try {
      storage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // ignore storage quota/private mode
    }
  }
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = next;
  }
  return activeLocale;
}

export function toggleLocale(storage: Storage | null = defaultStorage()): LocaleId {
  return setLocale(activeLocale === 'zh-CN' ? 'en-US' : 'zh-CN', storage);
}

export function subscribeLocale(listener: (next: LocaleId) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 轻量 Preact 语言订阅 Hook：切换语言时触发组件无刷新即时重绘。
 */
export function useLocale(): LocaleId {
  const [loc, setLoc] = useState<LocaleId>(() => getLocale());
  useEffect(() => {
    setLoc(getLocale());
    return subscribeLocale(setLoc);
  }, []);
  return loc;
}

/**
 * 类型安全文案查找与插值函数：支持 {param} 替换并自动回退至 zh-CN。
 */
export function t(
  key: UiMessageKey,
  params?: MessageParams,
  locale: LocaleId = activeLocale
): string {
  const dict = DICTIONARIES[locale] ?? ZH_CN_MESSAGES;
  let text = dict[key] ?? ZH_CN_MESSAGES[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}

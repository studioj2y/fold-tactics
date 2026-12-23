export type LocaleId = 'zh-CN' | 'en-US';

/** 预留日文扩展槽位（Post-EA 1.0 本地化接入） */
export type FutureLocaleId = LocaleId | 'ja-JP';

export const SUPPORTED_LOCALES: readonly LocaleId[] = ['zh-CN', 'en-US'];

export const LOCALE_LABELS: Readonly<Record<LocaleId, string>> = {
  'zh-CN': '简体中文',
  'en-US': 'English'
};

export const LOCALE_SHORT_LABELS: Readonly<Record<LocaleId, string>> = {
  'zh-CN': '中文',
  'en-US': 'EN'
};

export type MessageParams = Readonly<Record<string, string | number>>;

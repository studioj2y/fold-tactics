import type { CoId, CoPortraitVariant } from '../core/types';
import { AVAILABLE_CO_PORTRAIT_VARIANTS, AVAILABLE_CO_PORTRAITS } from '../generated/paperManifest';

const ORDERED_VARIANTS: readonly CoPortraitVariant[] = [
  'default',
  'happy',
  'serious',
  'shocked',
  'power'
];

/**
 * 解析指定指挥官与立绘状态的运行时 WebP URL；若该变体缺失则回退至基础半身像，完全缺失时返回 null。
 */
export function resolveCoPortraitUrl(
  coId: CoId,
  variant: CoPortraitVariant,
  manifestVariants: Readonly<Record<string, readonly CoPortraitVariant[]>> = AVAILABLE_CO_PORTRAIT_VARIANTS,
  basePortraits: readonly string[] = AVAILABLE_CO_PORTRAITS
): string | null {
  const variants = manifestVariants[coId];
  const hasDefault = Boolean(variants?.includes('default') || basePortraits.includes(coId));

  if (variant === 'default') {
    return hasDefault ? `/assets/portraits/${coId}.webp` : null;
  }

  if (variants?.includes(variant)) {
    return `/assets/portraits/${coId}_${variant}.webp`;
  }

  return hasDefault ? `/assets/portraits/${coId}.webp` : null;
}

/**
 * 解析透明剪纸立牌版 WebP URL（去除了牛皮纸方底，保留模切白边）；
 * 若缺失则可由组件 onError 自动回退至 resolveCoPortraitUrl。
 */
export function resolveCoCutoutPortraitUrl(
  coId: CoId,
  variant: CoPortraitVariant,
  manifestVariants: Readonly<Record<string, readonly CoPortraitVariant[]>> = AVAILABLE_CO_PORTRAIT_VARIANTS,
  basePortraits: readonly string[] = AVAILABLE_CO_PORTRAITS
): string | null {
  const raw = resolveCoPortraitUrl(coId, variant, manifestVariants, basePortraits);
  if (!raw) {
    return null;
  }
  return raw.replace('/assets/portraits/', '/assets/portraits_cutout/');
}

/**
 * 返回指定指挥官在当前清单中实际可用的立绘状态列表（按规范顺序排列）。
 */
export function getAvailableVariantsForCo(
  coId: CoId,
  manifestVariants: Readonly<Record<string, readonly CoPortraitVariant[]>> = AVAILABLE_CO_PORTRAIT_VARIANTS,
  basePortraits: readonly string[] = AVAILABLE_CO_PORTRAITS
): readonly CoPortraitVariant[] {
  const variants = manifestVariants[coId] ?? [];
  const hasDefault = variants.includes('default') || basePortraits.includes(coId);
  return ORDERED_VARIANTS.filter((variant) =>
    variant === 'default' ? hasDefault : variants.includes(variant)
  );
}

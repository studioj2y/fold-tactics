export type BuildTarget = 'full' | 'web-demo';

export const DEMO_ALLOWED_CAMPAIGN_IDS: readonly string[] = [
  'prologue_0_1',
  'prologue_0_2',
  'prologue_0_3'
];

export const DEMO_ALLOWED_INTERLUDE_IDS: readonly string[] = [
  'interlude_0',
  'interlude_1',
  'interlude_2'
];

export const DEMO_ALLOWED_SKIRMISH_IDS: readonly string[] = [
  'rivet_outpost',
  'twin_crossings'
];

export const DEMO_ALLOWED_PUZZLE_IDS: readonly string[] = [
  'puzzle_01',
  'puzzle_02',
  'puzzle_03'
];

export const DEMO_FINALE_MAP_ID = 'prologue_0_3';

/**
 * 解析当前构建目标：
 * - 编译期通过 `VITE_BUILD_TARGET=web-demo` 锁定为免费 Web 试玩 Demo；
 * - 支持 URL 查询参数 `?demo=1` 在开发/E2E 环境中即时预览 Demo 切片边界。
 */
export function resolveBuildTarget(opts?: {
  readonly envTarget?: string;
  readonly search?: string;
}): BuildTarget {
  const envRaw =
    opts?.envTarget ??
    (typeof import.meta !== 'undefined' &&
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_BUILD_TARGET
      ? (import.meta as { env: Record<string, string | undefined> }).env.VITE_BUILD_TARGET
      : undefined);

  if (envRaw === 'web-demo') {
    return 'web-demo';
  }

  const search =
    opts?.search ?? (typeof window !== 'undefined' ? window.location?.search ?? '' : '');
  if (search) {
    try {
      const p = new URLSearchParams(search).get('demo');
      if (p === '1' || p === 'true') {
        return 'web-demo';
      }
    } catch {
      // ignore invalid query string
    }
  }
  return 'full';
}

export function isWebDemoBuild(opts?: {
  readonly envTarget?: string;
  readonly search?: string;
}): boolean {
  return resolveBuildTarget(opts) === 'web-demo';
}

export function isCampaignMapAllowedInBuild(mapId: string, demo = isWebDemoBuild()): boolean {
  if (!demo) return true;
  return DEMO_ALLOWED_CAMPAIGN_IDS.includes(mapId);
}

export function isSkirmishMapAllowedInBuild(mapId: string, demo = isWebDemoBuild()): boolean {
  if (!demo) return true;
  return DEMO_ALLOWED_SKIRMISH_IDS.includes(mapId);
}

export function isPuzzleAllowedInBuild(puzzleId: string, demo = isWebDemoBuild()): boolean {
  if (!demo) return true;
  return DEMO_ALLOWED_PUZZLE_IDS.includes(puzzleId);
}

export function isInterludeAllowedInBuild(interludeId: string, demo = isWebDemoBuild()): boolean {
  if (!demo) return true;
  return DEMO_ALLOWED_INTERLUDE_IDS.includes(interludeId);
}

export function shouldShowDemoCompletionModal(
  clearedMapId: string,
  winner: number | null,
  demo = isWebDemoBuild()
): boolean {
  return demo && winner === 0 && clearedMapId === DEMO_FINALE_MAP_ID;
}

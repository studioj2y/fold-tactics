import type * as THREE from 'three';
import type { WeatherType } from '../core/types';

export type PaperLifeAnimKind =
  | 'smoke_drift'
  | 'unit_idle'
  | 'air_hover'
  | 'bough_sway'
  | 'radar_sweep'
  | 'rotor_spin'
  | 'pennant_flutter';

export interface PaperLifeAnimatedItem {
  readonly group: THREE.Group;
  readonly kind: PaperLifeAnimKind;
  readonly phase: number;
  readonly basePos: THREE.Vector3;
  readonly baseRotY?: number;
}

const WIND_MULTIPLIERS: Record<WeatherType, number> = {
  clear: 1.0,
  smog: 0.75,
  acid_rain: 1.35,
  sandstorm: 1.65,
  thunderstorm: 1.95,
  blizzard: 2.05
};

/**
 * 天气对桌面纸艺微动效（树冠摆动、旗帜飘动）的微风倍率。
 */
export function computePaperLifeWindMultiplier(weather: WeatherType): number {
  return WIND_MULTIPLIERS[weather] ?? 1.0;
}

/**
 * 判断是否应冻结所有桌面微动效（无障碍降动效或 E2E / 巡检表静态锁帧模式）。
 */
export function resolveAmbientMotionDisabled(opts?: {
  readonly search?: string;
  readonly reducedMotion?: boolean;
  readonly deterministicGlobal?: boolean;
}): boolean {
  if (opts?.deterministicGlobal === true) return true;
  if (opts?.reducedMotion === true) return true;
  const search = opts?.search ?? '';
  if (search) {
    const params = new URLSearchParams(search);
    if (params.get('staticMotion') === '1' || params.get('static_motion') === '1') {
      return true;
    }
  }
  return false;
}

/**
 * 读取浏览器运行时静态动效开关（安全降级支持无 window 环境）。
 */
export function isRuntimeAmbientMotionDisabled(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as Window & { __FOLD_DETERMINISTIC__?: boolean };
  let reducedMotion = false;
  try {
    reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    reducedMotion = false;
  }
  return resolveAmbientMotionDisabled({
    search: window.location?.search ?? '',
    reducedMotion,
    deterministicGlobal: win.__FOLD_DETERMINISTIC__ === true
  });
}

export function resolveTerrainPartAnimKind(part: THREE.Object3D): PaperLifeAnimKind {
  const raw = part.userData?.animKind;
  if (
    raw === 'bough_sway' ||
    raw === 'radar_sweep' ||
    raw === 'rotor_spin' ||
    raw === 'pennant_flutter' ||
    raw === 'smoke_drift' ||
    raw === 'air_hover' ||
    raw === 'unit_idle'
  ) {
    return raw;
  }
  return 'smoke_drift';
}

/**
 * 树冠微摆、雷达慢扫、旗帜轻飘属于全天候环境生命力；工厂烟云维持仅在可行动/蒸汽阀开启。
 */
export function isAlwaysActiveAmbientKind(kind: PaperLifeAnimKind): boolean {
  return (
    kind === 'bough_sway' ||
    kind === 'radar_sweep' ||
    kind === 'rotor_spin' ||
    kind === 'pennant_flutter'
  );
}

/**
 * 零每帧内存分配地更新单个纸艺微动效部件；frozen 为 true 时立即复位到静帧基准姿态。
 */
export function stepPaperLifeItem(
  item: PaperLifeAnimatedItem,
  timeSec: number,
  windMult = 1.0,
  frozen = false
): void {
  const baseRotY = item.baseRotY ?? 0;
  if (frozen) {
    item.group.position.copy(item.basePos);
    item.group.rotation.set(0, baseRotY, 0);
    return;
  }

  switch (item.kind) {
    case 'bough_sway': {
      const swayZ = Math.sin(timeSec * 1.15 + item.phase) * 0.025 * windMult;
      const swayX = Math.cos(timeSec * 0.88 + item.phase * 1.31) * 0.014 * windMult;
      item.group.rotation.set(swayX, baseRotY, swayZ);
      break;
    }
    case 'radar_sweep': {
      item.group.rotation.y = (baseRotY + timeSec * 0.22 + item.phase) % (Math.PI * 2);
      break;
    }
    case 'rotor_spin': {
      item.group.rotation.y = (baseRotY + timeSec * 12.5 + item.phase) % (Math.PI * 2);
      break;
    }
    case 'pennant_flutter': {
      const yawFlutter = Math.sin(timeSec * 2.4 + item.phase) * 0.085 * windMult;
      const rollFlutter = Math.cos(timeSec * 3.1 + item.phase * 0.7) * 0.032 * windMult;
      item.group.rotation.set(0, baseRotY + yawFlutter, rollFlutter);
      break;
    }
    case 'smoke_drift': {
      const s = Math.sin(timeSec * 1.8 + item.phase);
      item.group.position.set(
        item.basePos.x + s * 0.03,
        item.basePos.y + Math.abs(s) * 0.05,
        item.basePos.z
      );
      break;
    }
    case 'air_hover': {
      item.group.position.y = item.basePos.y + Math.sin(timeSec * 3.2 + item.phase) * 0.028;
      item.group.rotation.z = Math.cos(timeSec * 2.4 + item.phase) * 0.024;
      item.group.rotation.x = Math.sin(timeSec * 2.1 + item.phase * 1.4) * 0.014 * Math.min(1.5, windMult);
      break;
    }
    case 'unit_idle':
    default: {
      item.group.position.y =
        item.basePos.y + Math.max(0, Math.sin(timeSec * 3.6 + item.phase)) * 0.012;
      break;
    }
  }
}

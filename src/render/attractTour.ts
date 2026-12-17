export const ATTRACT_TOUR_PERIOD_SEC = 24;
export const MATCH_CAMERA_FOV_DEG = 26;
export const SHOWCASE_CAMERA_FOV_DEG = 29;

export interface AttractCameraPose {
  readonly panX: number;
  readonly panZ: number;
  readonly zoomFactor: number;
  readonly pitchDeg: number;
  readonly yawDeg: number;
}

export interface MacroApertureParams {
  readonly focusDepthRange: number;
  readonly cocRamp: number;
  readonly maxBlurPx: number;
}

const ATTRACT_WAYPOINTS: readonly AttractCameraPose[] = [
  { panX: -3.10, panZ: -0.95, zoomFactor: 2.76, pitchDeg: 36.8, yawDeg: -5.5 },
  { panX: -0.20, panZ: -0.25, zoomFactor: 2.84, pitchDeg: 37.5, yawDeg: 2.5 },
  { panX: -0.35, panZ: 1.25, zoomFactor: 2.72, pitchDeg: 38.4, yawDeg: -3.8 },
  { panX: 2.75, panZ: 1.15, zoomFactor: 2.86, pitchDeg: 36.6, yawDeg: 5.8 },
  { panX: 2.95, panZ: -0.20, zoomFactor: 2.70, pitchDeg: 38.0, yawDeg: 3.2 },
  { panX: 1.55, panZ: -1.15, zoomFactor: 2.78, pitchDeg: 37.2, yawDeg: -4.2 }
];

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/**
 * 纯函数闭环 Catmull-Rom 巡礼轨迹采样：保障 t=0 与 t=24 无跳变衔接。
 */
export function sampleAttractCameraPose(elapsedSec: number): AttractCameraPose {
  const safeTime = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  const wrapped = ((safeTime % ATTRACT_TOUR_PERIOD_SEC) + ATTRACT_TOUR_PERIOD_SEC) % ATTRACT_TOUR_PERIOD_SEC;
  const n = ATTRACT_WAYPOINTS.length;
  const scaled = (wrapped / ATTRACT_TOUR_PERIOD_SEC) * n;
  const seg = Math.floor(scaled) % n;
  const u = scaled - Math.floor(scaled);

  const p0 = ATTRACT_WAYPOINTS[(seg - 1 + n) % n]!;
  const p1 = ATTRACT_WAYPOINTS[seg]!;
  const p2 = ATTRACT_WAYPOINTS[(seg + 1) % n]!;
  const p3 = ATTRACT_WAYPOINTS[(seg + 2) % n]!;

  return {
    panX: catmullRom(p0.panX, p1.panX, p2.panX, p3.panX, u),
    panZ: catmullRom(p0.panZ, p1.panZ, p2.panZ, p3.panZ, u),
    zoomFactor: catmullRom(p0.zoomFactor, p1.zoomFactor, p2.zoomFactor, p3.zoomFactor, u),
    pitchDeg: catmullRom(p0.pitchDeg, p1.pitchDeg, p2.pitchDeg, p3.pitchDeg, u),
    yawDeg: catmullRom(p0.yawDeg, p1.yawDeg, p2.yawDeg, p3.yawDeg, u)
  };
}

/**
 * 根据当前缩放与首页巡礼权重（attractWeight ∈ [0, 1]）计算微距光学景深参数。
 */
export function computeMacroApertureParams(zoom: number, attractWeight = 0): MacroApertureParams {
  const z = Math.max(1, Math.min(3, Number.isFinite(zoom) ? zoom : 1));
  const w = Math.max(0, Math.min(1, Number.isFinite(attractWeight) ? attractWeight : 0));

  const baseDepthRange =
    z <= 2 ? 1.68 + (1.95 - 1.68) * (z - 1) : 1.95 + (0.60 - 1.95) * (z - 2);
  const baseRamp =
    z <= 2 ? 1.75 + (1.85 - 1.75) * (z - 1) : 1.85 + (0.88 - 1.85) * (z - 2);
  const baseMaxBlur = 6.8;

  return {
    focusDepthRange: baseDepthRange + (1.25 - baseDepthRange) * w,
    cocRamp: baseRamp + (1.55 - baseRamp) * w,
    maxBlurPx: baseMaxBlur + (7.2 - baseMaxBlur) * w
  };
}

/**
 * 计算当前视图模式对应的垂直 FOV：对战/沙盘保持 26° 战术读盘焦段，首页微缩展示采用 29° 精致展示焦段。
 */
export function computeEffectiveCameraFov(
  viewMode: 'match' | 'diorama' | 'catalog' | 'welcome_book' | 'turntable',
  attractWeight = 0
): number {
  const w = Math.max(0, Math.min(1, Number.isFinite(attractWeight) ? attractWeight : 0));
  if (viewMode === 'welcome_book' || viewMode === 'turntable') {
    return SHOWCASE_CAMERA_FOV_DEG;
  }
  return MATCH_CAMERA_FOV_DEG + (SHOWCASE_CAMERA_FOV_DEG - MATCH_CAMERA_FOV_DEG) * w;
}

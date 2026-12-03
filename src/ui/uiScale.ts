export interface LogicalViewportSize {
  width: number;
  height: number;
  isPortrait: boolean;
}

export function isPortraitViewport(width: number, height: number): boolean {
  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0 && height > width;
}

/**
 * 将物理视口尺寸规整为逻辑横屏尺寸：竖屏（height > width）时自动交换宽高以匹配 90° 横屏壳体。
 */
export function getLogicalLandscapeSize(width: number, height: number): LogicalViewportSize {
  const safeW = Number.isFinite(width) && width > 0 ? width : 1280;
  const safeH = Number.isFinite(height) && height > 0 ? height : 720;
  if (isPortraitViewport(safeW, safeH)) {
    return { width: safeH, height: safeW, isPortrait: true };
  }
  return { width: safeW, height: safeH, isPortrait: false };
}

/**
 * 将浏览器视口坐标映射到顺时针旋转 90°（top/left 50%, translate(-50%, -50%) rotate(90deg)）后的逻辑横屏坐标。
 */
export function mapClientToLogicalPoint(
  clientX: number,
  clientY: number,
  viewportWidth: number,
  viewportHeight: number
): { x: number; y: number } {
  if (!isPortraitViewport(viewportWidth, viewportHeight)) {
    return { x: clientX, y: clientY };
  }
  return {
    x: clientY,
    y: viewportWidth - clientX
  };
}

/**
 * 计算 FHD（1920×1080）及以上高分屏的连续 UI 缩放系数（基准 1280×720 为 1.0，上限 1.65）。
 * 保持与 3D 棋盘 1:1 屏幕空间投影坐标兼容，仅通过 CSS `--ui-scale` 放大控件、文字与角色立绘。
 */
export function computeUiScale(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || height <= 500 || width < 960) {
    return 1;
  }
  const raw = Math.min(width / 1320, height / 660);
  const clamped = Math.max(1, Math.min(1.65, raw));
  return Math.round(clamped * 1000) / 1000;
}

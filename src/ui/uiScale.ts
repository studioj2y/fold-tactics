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

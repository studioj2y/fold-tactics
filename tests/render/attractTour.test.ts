import { describe, expect, it } from 'vitest';
import {
  ATTRACT_TOUR_PERIOD_SEC,
  MATCH_CAMERA_FOV_DEG,
  SHOWCASE_CAMERA_FOV_DEG,
  computeEffectiveCameraFov,
  computeMacroApertureParams,
  sampleAttractCameraPose
} from '../../src/render/attractTour';

describe('attractTour closed-loop spline & shallow DoF aperture', () => {
  it('wraps cleanly across t = 0 and t = ATTRACT_TOUR_PERIOD_SEC with C0/C1 continuity', () => {
    expect(ATTRACT_TOUR_PERIOD_SEC).toBe(24);
    const pStart = sampleAttractCameraPose(0);
    const pEnd = sampleAttractCameraPose(ATTRACT_TOUR_PERIOD_SEC);

    expect(Math.abs(pStart.panX - pEnd.panX)).toBeLessThan(1e-4);
    expect(Math.abs(pStart.panZ - pEnd.panZ)).toBeLessThan(1e-4);
    expect(Math.abs(pStart.zoomFactor - pEnd.zoomFactor)).toBeLessThan(1e-4);
    expect(Math.abs(pStart.pitchDeg - pEnd.pitchDeg)).toBeLessThan(1e-4);
    expect(Math.abs(pStart.yawDeg - pEnd.yawDeg)).toBeLessThan(1e-4);

    // Check smooth velocity across the wrap seam t=0
    const eps = 0.02;
    const before = sampleAttractCameraPose(ATTRACT_TOUR_PERIOD_SEC - eps);
    const after = sampleAttractCameraPose(eps);
    const vInX = (pEnd.panX - before.panX) / eps;
    const vOutX = (after.panX - pStart.panX) / eps;
    expect(Math.abs(vInX - vOutX)).toBeLessThan(0.08);
  });

  it('guards non-finite and negative times and stays within macro tour bounds', () => {
    const pNan = sampleAttractCameraPose(Number.NaN);
    const pZero = sampleAttractCameraPose(0);
    expect(pNan).toEqual(pZero);

    const pNeg = sampleAttractCameraPose(-6);
    const pWrap = sampleAttractCameraPose(18);
    expect(Math.abs(pNeg.panX - pWrap.panX)).toBeLessThan(1e-4);
    expect(Math.abs(pNeg.panZ - pWrap.panZ)).toBeLessThan(1e-4);

    let minPanX = Infinity;
    let maxPanX = -Infinity;
    for (let i = 0; i < 240; i++) {
      const t = (i / 240) * ATTRACT_TOUR_PERIOD_SEC;
      const pose = sampleAttractCameraPose(t);
      minPanX = Math.min(minPanX, pose.panX);
      maxPanX = Math.max(maxPanX, pose.panX);
      expect(pose.panX).toBeGreaterThanOrEqual(-4.5);
      expect(pose.panX).toBeLessThanOrEqual(4.5);
      expect(pose.panZ).toBeGreaterThanOrEqual(-2.5);
      expect(pose.panZ).toBeLessThanOrEqual(2.5);
      expect(pose.zoomFactor).toBeGreaterThanOrEqual(2.55);
      expect(pose.zoomFactor).toBeLessThanOrEqual(3.0);
      expect(pose.pitchDeg).toBeGreaterThanOrEqual(35);
      expect(pose.pitchDeg).toBeLessThanOrEqual(40);
      expect(pose.yawDeg).toBeGreaterThanOrEqual(-8);
      expect(pose.yawDeg).toBeLessThanOrEqual(8);
    }
    expect(maxPanX - minPanX).toBeGreaterThan(4.5);
  });

  it('interpolates macro DoF aperture cleanly between gameplay/menu and attract shallow-DoF', () => {
    const normal1 = computeMacroApertureParams(1, 0);
    expect(normal1.focusDepthRange).toBeCloseTo(1.68, 4);
    expect(normal1.cocRamp).toBeCloseTo(1.75, 4);
    expect(normal1.maxBlurPx).toBeCloseTo(6.8, 4);

    const normal2 = computeMacroApertureParams(2, 0);
    expect(normal2.focusDepthRange).toBeCloseTo(1.95, 4);
    expect(normal2.cocRamp).toBeCloseTo(1.85, 4);

    const attract = computeMacroApertureParams(2.8, 1);
    expect(attract.focusDepthRange).toBeCloseTo(1.25, 4);
    expect(attract.cocRamp).toBeCloseTo(1.55, 4);
    expect(attract.maxBlurPx).toBeCloseTo(7.2, 4);

    const mid = computeMacroApertureParams(2, 0.5);
    expect(mid.focusDepthRange).toBeCloseTo((1.95 + 1.25) * 0.5, 4);
    expect(mid.maxBlurPx).toBeCloseTo((6.8 + 7.2) * 0.5, 4);
  });

  it('uses 29-degree showcase FOV on welcome_book and preserves 26-degree tactical FOV on match/diorama', () => {
    expect(MATCH_CAMERA_FOV_DEG).toBe(26);
    expect(SHOWCASE_CAMERA_FOV_DEG).toBe(29);
    expect(computeEffectiveCameraFov('welcome_book', 0)).toBe(29);
    expect(computeEffectiveCameraFov('welcome_book', 1)).toBe(29);
    expect(computeEffectiveCameraFov('match', 0)).toBe(26);
    expect(computeEffectiveCameraFov('diorama', 0)).toBe(26);
    expect(computeEffectiveCameraFov('catalog', 0)).toBe(26);
    expect(computeEffectiveCameraFov('match', 0.5)).toBeCloseTo(27.5, 4);
  });
});

import { describe, expect, it } from 'vitest';
import {
  computeUiScale,
  getLogicalLandscapeSize,
  isPortraitViewport,
  mapClientToLogicalPoint
} from '../../src/ui/uiScale';

describe('computeUiScale responsive FHD/desktop scaling', () => {
  it('keeps scale at 1 for compact mobile landscape and standard 1280x720 desktop', () => {
    expect(computeUiScale(844, 390)).toBe(1);
    expect(computeUiScale(959, 600)).toBe(1);
    expect(computeUiScale(1280, 500)).toBe(1);
    expect(computeUiScale(1280, 720)).toBe(1);
  });

  it('scales up smoothly for 1536x750 DPI browsers, 1920x930, FHD 1920x1080, and caps at 1.65 for 2K+', () => {
    const dpi125 = computeUiScale(1536, 750);
    expect(dpi125).toBeGreaterThan(1.12);
    expect(dpi125).toBeLessThan(1.2);

    const browserFhd = computeUiScale(1920, 930);
    expect(browserFhd).toBeGreaterThan(1.38);
    expect(browserFhd).toBeLessThan(1.45);

    const fhd = computeUiScale(1920, 1080);
    expect(fhd).toBeCloseTo(1.455, 3);

    expect(computeUiScale(2560, 1440)).toBe(1.65);
    expect(computeUiScale(3840, 2160)).toBe(1.65);
  });

  it('guards non-finite or non-positive viewport dimensions safely', () => {
    expect(computeUiScale(Number.NaN, 1080)).toBe(1);
    expect(computeUiScale(1920, Number.POSITIVE_INFINITY)).toBe(1);
    expect(computeUiScale(0, 0)).toBe(1);
    expect(computeUiScale(-1920, 1080)).toBe(1);
  });

  it('normalizes portrait viewports to landscape size and maps rotated pointer coordinates accurately', () => {
    expect(isPortraitViewport(390, 844)).toBe(true);
    expect(isPortraitViewport(844, 390)).toBe(false);
    expect(isPortraitViewport(720, 720)).toBe(false);

    expect(getLogicalLandscapeSize(390, 844)).toEqual({
      width: 844,
      height: 390,
      isPortrait: true
    });
    expect(getLogicalLandscapeSize(844, 390)).toEqual({
      width: 844,
      height: 390,
      isPortrait: false
    });

    expect(mapClientToLogicalPoint(120, 300, 844, 390)).toEqual({ x: 120, y: 300 });
    expect(mapClientToLogicalPoint(390, 0, 390, 844)).toEqual({ x: 0, y: 0 });
    expect(mapClientToLogicalPoint(390, 844, 390, 844)).toEqual({ x: 844, y: 0 });
    expect(mapClientToLogicalPoint(0, 0, 390, 844)).toEqual({ x: 0, y: 390 });
    expect(mapClientToLogicalPoint(195, 422, 390, 844)).toEqual({ x: 422, y: 195 });
  });
});

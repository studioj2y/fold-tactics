import { describe, expect, it } from 'vitest';
import {
  MACRO_TABLETOP_SHADER,
  computeDepthOfFieldWeight,
  computeEffectivePixelRatio,
  computeSafeMsaaSamples,
  computeTiltShiftBlurWeight
} from '../../src/render/MacroPostPipeline';
import { PAPER_PALETTE } from '../../src/render/palette';

describe('MacroPostPipeline pure helpers & shader spec', () => {
  it('clamps MSAA samples safely for capability-0 and narrow viewports', () => {
    expect(computeSafeMsaaSamples(0, false)).toBe(0);
    expect(computeSafeMsaaSamples(8, false)).toBe(4);
    expect(computeSafeMsaaSamples(2, false)).toBe(2);
    expect(computeSafeMsaaSamples(4, true)).toBe(0);
    expect(computeSafeMsaaSamples(4, false, true)).toBe(0);
  });

  it('caps effective pixel ratio to avoid 4K post-process oversampling on FHD while preserving crisp mobile/720p rendering', () => {
    expect(computeEffectivePixelRatio(844, 390, 2)).toBe(2);
    expect(computeEffectivePixelRatio(1280, 720, 1.5)).toBe(1.5);
    const fhdRatio = computeEffectivePixelRatio(1920, 1080, 2);
    expect(fhdRatio).toBeGreaterThanOrEqual(1);
    expect(fhdRatio).toBeLessThanOrEqual(1.15);
    expect(computeEffectivePixelRatio(1920, 1080, 1)).toBe(1);
  });

  it('keeps at least 60% center [0.21..0.81] combat band at zero tilt-shift blur and blurs outer book/desk margins smoothly', () => {
    for (let y = 0.21; y <= 0.81; y += 0.04) {
      expect(computeTiltShiftBlurWeight(y)).toBe(0);
    }
    expect(computeTiltShiftBlurWeight(0.03)).toBeGreaterThan(0.5);
    expect(computeTiltShiftBlurWeight(0.97)).toBeGreaterThan(0.5);
    expect(computeTiltShiftBlurWeight(0.14)).toBeGreaterThan(0);
    expect(computeTiltShiftBlurWeight(0.14)).toBeLessThan(computeTiltShiftBlurWeight(0.03));
  });

  it('computes real camera-depth CoC blur weights keeping the tactical focal band 100% sharp', () => {
    for (let d = 9; d <= 19; d += 1) {
      expect(computeDepthOfFieldWeight(d, 14.0, 5.0)).toBe(0);
    }
    expect(computeDepthOfFieldWeight(26.0, 14.0, 5.0)).toBeGreaterThan(0.4);
    expect(computeDepthOfFieldWeight(5.0, 14.0, 5.0)).toBeGreaterThan(0.4);

    // 1x panoramic calibrated band: central board & peaks clear, outer book/desk blurred
    expect(computeDepthOfFieldWeight(19.8, 19.8, 1.68, 1.75)).toBe(0);
    expect(computeDepthOfFieldWeight(19.8 - 1.65, 19.8, 1.68, 1.75)).toBe(0);
    expect(computeDepthOfFieldWeight(19.8 + 1.65, 19.8, 1.68, 1.75)).toBe(0);
    expect(computeDepthOfFieldWeight(23.2, 19.8, 1.68, 1.75)).toBeGreaterThan(0.65);
    expect(computeDepthOfFieldWeight(16.7, 19.8, 1.68, 1.75)).toBeGreaterThan(0.65);

    // 3x macro calibrated band: center tanks/bridge clear, foreground/background blurred
    expect(computeDepthOfFieldWeight(9.2, 9.2, 0.60, 0.88)).toBe(0);
    expect(computeDepthOfFieldWeight(9.2 + 0.58, 9.2, 0.60, 0.88)).toBe(0);
    expect(computeDepthOfFieldWeight(10.65, 9.2, 0.60, 0.88)).toBeGreaterThan(0.65);
    expect(computeDepthOfFieldWeight(7.85, 9.2, 0.60, 0.88)).toBeGreaterThan(0.65);
  });

  it('configures warm espresso #3A2A1E AO tint, Option B pen/pencil uniforms, and calibrated depth DoF uniforms', () => {
    const tint = MACRO_TABLETOP_SHADER.uniforms.aoTintColor.value;
    const expected = parseInt(PAPER_PALETTE.ink.slice(1), 16);
    expect(tint.getHex()).toBe(expected);
    expect(MACRO_TABLETOP_SHADER.uniforms.outlineStrength.value).toBeGreaterThan(0.5);
    expect(MACRO_TABLETOP_SHADER.uniforms.sharpenStrength.value).toBeGreaterThanOrEqual(0.45);
    expect(MACRO_TABLETOP_SHADER.uniforms.maxBlurPx.value).toBeGreaterThanOrEqual(6.0);
    expect(MACRO_TABLETOP_SHADER.uniforms.cocRamp).toBeDefined();
    expect(MACRO_TABLETOP_SHADER.uniforms.tNormal).toBeDefined();
    expect(MACRO_TABLETOP_SHADER.uniforms.tDepth).toBeDefined();
    expect(MACRO_TABLETOP_SHADER.uniforms.focalDistance).toBeDefined();
    expect(MACRO_TABLETOP_SHADER.uniforms.focusDepthRange).toBeDefined();
    expect(MACRO_TABLETOP_SHADER.uniforms.paperCoreColor).toBeDefined();
    expect(MACRO_TABLETOP_SHADER.uniforms.goboStrength.value).toBeCloseTo(0.13, 4);
    expect(MACRO_TABLETOP_SHADER.uniforms.goboTint.value).toBeCloseTo(0.06, 4);
    expect(MACRO_TABLETOP_SHADER.uniforms.aoStrength.value).toBeCloseTo(0.64, 4);
    expect(MACRO_TABLETOP_SHADER.fragmentShader).not.toContain('curvature > 0.04');
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('goboStrength');
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('tGtao');
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('tNormal');
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('tDepth');
  });
});

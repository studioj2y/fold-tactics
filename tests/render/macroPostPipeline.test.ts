import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  MACRO_TABLETOP_SHADER,
  MacroPostPipeline,
  computeDepthOfFieldWeight,
  computeEffectivePixelRatio,
  computeSafeMsaaSamples,
  computeTiltShiftBlurWeight,
  detectRecommendedQualityPreset,
  isIntegratedOrLowPowerGpu
} from '../../src/render/MacroPostPipeline';
import { PAPER_PALETTE } from '../../src/render/palette';

describe('MacroPostPipeline pure helpers & shader spec', () => {
  it('clamps MSAA samples safely for capability-0, narrow viewports, and high pixel counts', () => {
    expect(computeSafeMsaaSamples(0, false)).toBe(0);
    expect(computeSafeMsaaSamples(8, false)).toBe(4);
    expect(computeSafeMsaaSamples(2, false)).toBe(2);
    expect(computeSafeMsaaSamples(4, true)).toBe(0);
    expect(computeSafeMsaaSamples(4, false, true)).toBe(0);
    expect(computeSafeMsaaSamples(8, false, false, 1920 * 1080)).toBe(2);
    expect(computeSafeMsaaSamples(1, false, false, 1920 * 1080)).toBe(1);
    expect(computeSafeMsaaSamples(8, false, false, 1280 * 720)).toBe(4);
    expect(isIntegratedOrLowPowerGpu('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)')).toBe(true);
    expect(isIntegratedOrLowPowerGpu('ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)')).toBe(false);
    expect(detectRecommendedQualityPreset('SwiftShader Device', false)).toBe('eco');
    expect(detectRecommendedQualityPreset('ANGLE (Intel, Intel(R) UHD Graphics 620)', false)).toBe('standard');
    expect(detectRecommendedQualityPreset('ANGLE (NVIDIA, RTX 4070)', false)).toBe('extra');
    expect(detectRecommendedQualityPreset('ANGLE (NVIDIA, RTX 4070)', true)).toBe('standard');
    expect(isIntegratedOrLowPowerGpu('ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)')).toBe(true);
    expect(detectRecommendedQualityPreset('ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)', false)).toBe('standard');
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
    expect(MACRO_TABLETOP_SHADER.uniforms.goboStrength.value).toBeCloseTo(0.0, 4);
    expect(MACRO_TABLETOP_SHADER.uniforms.goboTint.value).toBeCloseTo(0.03, 4);
    expect(MACRO_TABLETOP_SHADER.uniforms.aoStrength.value).toBeCloseTo(0.38, 4);
    expect(MACRO_TABLETOP_SHADER.uniforms.extraDetail.value).toBe(1.0);
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('curvature > 0.04');
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('goboStrength');
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('tGtao');
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('tNormal');
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('tDepth');
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('#include <tonemapping_fragment>');
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('#include <colorspace_fragment>');
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('accumBokehTap');
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('coc > 0.02');
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('tBloom');
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('bloomStrength');
    expect(MACRO_TABLETOP_SHADER.uniforms.tBloom).toBeDefined();
    expect(MACRO_TABLETOP_SHADER.uniforms.bloomTintColor).toBeDefined();
    expect(MACRO_TABLETOP_SHADER.uniforms.bloomStrength.value).toBeGreaterThan(0.05);
    expect(MACRO_TABLETOP_SHADER.fragmentShader).not.toContain('cNE');
  });

  it('runs GTAO on-demand via markGtaoDirty and skips redundant passes on static frames', () => {
    const mockRenderer = {
      getContext: () => ({ getExtension: () => null }),
      capabilities: { isWebGL2: true, maxSamples: 8 },
      getPixelRatio: () => 1,
      render: vi.fn()
    } as unknown as THREE.WebGLRenderer;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.5, 160);

    const pipeline = new MacroPostPipeline(mockRenderer, scene, camera, 1920, 1080, true);
    const internal = pipeline as unknown as {
      composer: { render: (dt?: number) => void; passes: unknown[]; renderTarget1: THREE.WebGLRenderTarget };
      gtaoPass: { enabled: boolean };
    };
    expect(internal.composer.passes).toHaveLength(3);
    expect(internal.composer.renderTarget1.samples).toBe(2);

    const observedGtaoEnabled: boolean[] = [];
    internal.composer.render = vi.fn(() => {
      observedGtaoEnabled.push(internal.gtaoPass.enabled);
    });

    // Initial frame runs GTAO, then clears dirty flag so static second frame skips GTAO
    pipeline.render(0.016);
    pipeline.render(0.016);
    expect(observedGtaoEnabled).toEqual([true, false]);

    // markGtaoDirty re-enables GTAO for the next frame only
    pipeline.markGtaoDirty();
    pipeline.render(0.016);
    pipeline.render(0.016);
    expect(observedGtaoEnabled).toEqual([true, false, true, false]);

    // setSize, setEnabled(true), and updateFocus(>0.005) mark GTAO dirty
    pipeline.setSize(1280, 720, false);
    pipeline.render(0.016);
    expect(observedGtaoEnabled[4]).toBe(true);

    pipeline.setEnabled(false);
    pipeline.render(0.016);
    pipeline.setEnabled(true);
    pipeline.render(0.016);
    expect(observedGtaoEnabled[5]).toBe(true);

    // updateFocus only changes macroPass DoF uniforms and must NOT re-trigger costly GTAO pass
    pipeline.updateFocus(12.0, 2, 0.5, 160, 0);
    pipeline.render(0.016);
    pipeline.updateFocus(18.5, 2, 0.5, 160, 0);
    pipeline.render(0.016);
    expect(observedGtaoEnabled[6]).toBe(false);
    expect(observedGtaoEnabled[7]).toBe(false);

    // Motion stride=2 throttles GTAO to every other frame during camera cruise, then flushes on stop
    pipeline.setGtaoMotionStride(2);
    pipeline.markGtaoDirty();
    pipeline.render(0.016);
    pipeline.markGtaoDirty();
    pipeline.render(0.016);
    pipeline.markGtaoDirty();
    pipeline.render(0.016);
    pipeline.setGtaoMotionStride(0);
    pipeline.render(0.016);
    expect(observedGtaoEnabled.slice(8)).toEqual([true, false, true, true]);

    // Selective paper-warm optical bloom scales with Extra/Standard preset and decays pulses smoothly
    const macroUniforms = (pipeline as unknown as { macroPass: { uniforms: Record<string, { value: number }> } })
      .macroPass.uniforms;
    pipeline.setExtraDetail(true);
    expect(pipeline.isExtraDetail()).toBe(true);
    expect(macroUniforms.bloomStrength!.value).toBeCloseTo(0.14, 4);

    pipeline.triggerBloomPulse(0.28, 0.4, '#FFE4B8');
    expect(pipeline.hasActiveBloomPulse()).toBe(true);
    expect(macroUniforms.bloomStrength!.value).toBeCloseTo(0.42, 4);

    pipeline.render(0.2);
    expect(pipeline.hasActiveBloomPulse()).toBe(true);
    expect(macroUniforms.bloomStrength!.value).toBeGreaterThan(0.14);
    expect(macroUniforms.bloomStrength!.value).toBeLessThan(0.42);

    pipeline.render(0.25);
    expect(pipeline.hasActiveBloomPulse()).toBe(false);
    expect(macroUniforms.bloomStrength!.value).toBeCloseTo(0.14, 4);

    pipeline.setExtraDetail(false);
    expect(macroUniforms.bloomStrength!.value).toBeCloseTo(0.07, 4);

    pipeline.dispose();
  });
});

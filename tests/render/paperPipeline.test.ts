import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AVAILABLE_CO_PORTRAIT_VARIANTS,
  AVAILABLE_CO_PORTRAITS
} from '../../src/generated/paperManifest';

const ROOT = path.resolve(process.cwd());
const VARIANT_ORDER = ['default', 'happy', 'serious', 'shocked', 'power'] as const;

function resolvePythonExecutable(): string {
  for (const candidate of ['python', 'python3']) {
    const probe = spawnSync(candidate, ['--version'], { stdio: 'ignore' });
    if (probe.status === 0) {
      return candidate;
    }
  }
  return 'python';
}

describe('Paper cutout pipeline', () => {
  it('passes pipeline self-test for chroma key, mirror-before-bevel lighting, 64x64 alpha bitmask, and 5-state _power RGBA chroma-key', () => {
    const script = path.join(ROOT, 'tools', 'paper_pipeline', 'process_cutouts.py');
    expect(fs.existsSync(script)).toBe(true);
    const pythonBin = resolvePythonExecutable();
    const stdout = execFileSync(pythonBin, [script, '--self-test'], { cwd: ROOT, encoding: 'utf8' });
    const report = JSON.parse(stdout) as {
      ok: boolean;
      mirrorLeftTopHighlightBrighterThanRight: boolean;
      buildingSingleLayerCount: number;
      maskHexLength: number;
      powerRgbaChromaClean: boolean;
      powerWidth: number;
      powerHeight: number;
      powerCornerAlphas: number[];
      powerCenterAlpha: number;
      powerPureBlackOpaqueCount: number;
      manifestPreservesBasePortraits: boolean;
      portraitVariants: Record<string, string[]>;
    };
    expect(report.ok).toBe(true);
    expect(report.mirrorLeftTopHighlightBrighterThanRight).toBe(true);
    expect(report.buildingSingleLayerCount).toBe(6);
    expect(report.maskHexLength).toBe(1024);
    expect(report.powerRgbaChromaClean).toBe(true);
    expect(report.powerWidth).toBe(768);
    expect(report.powerHeight).toBe(576);
    expect(report.powerCornerAlphas).toEqual([0, 0, 0, 0]);
    expect(report.powerCenterAlpha).toBe(255);
    expect(report.powerPureBlackOpaqueCount).toBe(0);
    expect(report.manifestPreservesBasePortraits).toBe(true);
    expect(report.portraitVariants.blaze).toEqual(['default', 'happy', 'power']);
  }, 15000);

  it('preserves AVAILABLE_CO_PORTRAITS and emits AVAILABLE_CO_PORTRAIT_VARIANTS matching files on disk', () => {
    const portraitsDir = path.join(ROOT, 'public', 'assets', 'portraits');
    expect(AVAILABLE_CO_PORTRAITS.length).toBeGreaterThanOrEqual(12);
    for (const coId of AVAILABLE_CO_PORTRAITS) {
      expect(coId).not.toMatch(/_(happy|serious|shocked|power)$/);
      expect(fs.existsSync(path.join(portraitsDir, `${coId}.webp`))).toBe(true);
    }

    for (const [coId, variants] of Object.entries(AVAILABLE_CO_PORTRAIT_VARIANTS)) {
      expect(variants.length).toBeGreaterThan(0);
      for (const variant of variants) {
        const filename = variant === 'default' ? `${coId}.webp` : `${coId}_${variant}.webp`;
        expect(fs.existsSync(path.join(portraitsDir, filename))).toBe(true);
      }
      const expected = VARIANT_ORDER.filter((variant) => {
        const filename = variant === 'default' ? `${coId}.webp` : `${coId}_${variant}.webp`;
        return fs.existsSync(path.join(portraitsDir, filename));
      });
      expect(variants).toEqual(expected);
    }
  });
});

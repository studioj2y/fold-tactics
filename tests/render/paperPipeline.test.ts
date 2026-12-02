import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(process.cwd());

describe('Paper cutout pipeline', () => {
  it('passes pipeline self-test for chroma key, mirror-before-bevel lighting, and 64x64 alpha bitmask', () => {
    const script = path.join(ROOT, 'tools', 'paper_pipeline', 'process_cutouts.py');
    expect(fs.existsSync(script)).toBe(true);
    const stdout = execFileSync('python', [script, '--self-test'], { cwd: ROOT, encoding: 'utf8' });
    const report = JSON.parse(stdout) as {
      ok: boolean;
      mirrorLeftTopHighlightBrighterThanRight: boolean;
      buildingSingleLayerCount: number;
      maskHexLength: number;
    };
    expect(report.ok).toBe(true);
    expect(report.mirrorLeftTopHighlightBrighterThanRight).toBe(true);
    expect(report.buildingSingleLayerCount).toBe(6);
    expect(report.maskHexLength).toBe(1024);
  });
});

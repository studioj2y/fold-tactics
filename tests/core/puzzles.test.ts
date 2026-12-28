import { describe, expect, it } from 'vitest';
import { createInitialStateFromMap, replayCommands } from '../../src/core';
import { PUZZLE_ENTRIES } from '../../src/data/puzzles';

describe('R1.4 Tactical Puzzles (20 deterministic 0-luck puzzles)', () => {
  it('provides exactly 20 curated puzzles covering basic, advanced, and master tiers', () => {
    expect(PUZZLE_ENTRIES).toHaveLength(20);
    const ids = new Set(PUZZLE_ENTRIES.map((p) => p.spec.id));
    expect(ids.size).toBe(20);
    expect(PUZZLE_ENTRIES.filter((p) => p.spec.puzzle?.tier === 'basic').length).toBe(7);
    expect(PUZZLE_ENTRIES.filter((p) => p.spec.puzzle?.tier === 'advanced').length).toBe(7);
    expect(PUZZLE_ENTRIES.filter((p) => p.spec.puzzle?.tier === 'master').length).toBe(6);
  });

  for (const entry of PUZZLE_ENTRIES) {
    it(`solves ${entry.spec.puzzle?.code} ${entry.spec.name} deterministically within ${entry.spec.puzzle?.turnLimit} turn(s)`, () => {
      const initial = createInitialStateFromMap(entry.spec, 20261124);
      expect(initial.mode).toBe('puzzle');
      expect(initial.rules?.fixedZeroLuck).toBe(true);

      const finalState = replayCommands(entry.spec, 20261124, entry.solution);
      expect(finalState.winner).toBe(0);
      expect(finalState.day).toBeLessThanOrEqual(entry.spec.puzzle!.turnLimit);
    });
  }
});

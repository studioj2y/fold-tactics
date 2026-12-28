import { describe, expect, it } from 'vitest';
import {
  applyCommand,
  canActivatePowerNow,
  createInitialStateFromMap,
  evaluateBonusStamp,
  getActiveD2dCo,
  previewCombatForecast
} from '../../src/core';
import { getBuiltinMap, SKIRMISH_MAPS } from '../../src/data/maps';
import { PUZZLE_ENTRIES } from '../../src/data/puzzles';
import { loadPuzzleProgress, recordPuzzleSolved } from '../../src/ui/puzzleProgress';
import {
  buildReplayTimeline,
  deleteReplayRecord,
  loadSavedReplays,
  MAX_SAVED_REPLAYS,
  saveReplayRecord
} from '../../src/ui/replayStorage';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    }
  };
}

describe('R1.4 War Room 16 Maps, Custom Rules, Puzzles & Replay Theater', () => {
  it('exposes 16 War Room skirmish maps and applies custom rules cleanly', () => {
    expect(SKIRMISH_MAPS).toHaveLength(16);
    const spec = getBuiltinMap('amber_canal');
    const state = createInitialStateFromMap(spec, 99, {
      startingFunds: 15000,
      incomeMultiplier: 2,
      maxDays: 12,
      weatherOverride: 'sandstorm',
      fogOverride: true,
      tagOverride: false,
      coPowersDisabled: true,
      fixedZeroLuck: true,
      bannedUnits: ['LEV', 'KAT']
    });

    expect(state.fogEnabled).toBe(true);
    expect(state.weather).toBe('sandstorm');
    expect(state.tagEnabled).toBe(false);
    expect(state.rules?.coPowersDisabled).toBe(true);
    expect(state.rules?.fixedZeroLuck).toBe(true);
    expect(state.rules?.bannedUnits).toEqual(['LEV', 'KAT']);
    expect(state.players[0]!.funds).toBeGreaterThan(15000);
    expect(getActiveD2dCo(state, 0)).toBeNull();
    expect(canActivatePowerNow(state, 'cop', 0)).toBe(false);

    // 禁用兵种不允许建造
    expect(() =>
      applyCommand(state, { type: 'Build', pos: { x: 2, y: 1 }, unitType: 'LEV' })
    ).toThrow(/banned/i);
  });

  it('enforces fixedZeroLuck so minDmg equals maxDmg in combat forecasts', () => {
    const p1 = PUZZLE_ENTRIES[0]!;
    const st = createInitialStateFromMap(p1.spec, 1);
    const fc = previewCombatForecast(st, 'u_1', { x: 2, y: 1 }, { x: 3, y: 1 });
    expect(fc).not.toBeNull();
    expect(fc!.minDmg).toBe(fc!.maxDmg);
  });

  it('persists puzzle progress and caps replay theater archive at 20 deterministic matches', () => {
    const storage = createMemoryStorage();
    expect(loadPuzzleProgress(storage)).toEqual({});
    const nextP = recordPuzzleSolved('puzzle_01', 1, storage, 1000);
    expect(nextP['puzzle_01']).toEqual({ solvedAt: 1000, days: 1 });
    expect(loadPuzzleProgress(storage)['puzzle_01']?.days).toBe(1);

    const p08 = PUZZLE_ENTRIES[7]!; // 3-turn puzzle
    for (let i = 0; i < MAX_SAVED_REPLAYS + 4; i++) {
      saveReplayRecord(
        {
          mapId: p08.spec.id,
          mapName: p08.spec.name,
          mode: 'puzzle',
          seed: 20261124 + i,
          selectedCos: ['blaze', 'dolly'],
          winner: 0,
          winReason: 'hq_captured',
          days: 3,
          rank: 'S',
          totalScore: 295,
          commands: p08.solution
        },
        storage,
        2000 + i
      );
    }

    const loaded = loadSavedReplays(storage);
    expect(loaded).toHaveLength(MAX_SAVED_REPLAYS);

    const first = loaded[0]!;
    const timeline = buildReplayTimeline(p08.spec, first);
    expect(timeline.states.length).toBe(p08.solution.length + 1);
    expect(timeline.states[timeline.states.length - 1]!.winner).toBe(0);
    expect(timeline.turnStartIndices.has(1)).toBe(true);
    expect(timeline.turnStartIndices.has(2)).toBe(true);
    expect(timeline.turnStartIndices.has(3)).toBe(true);

    const afterDel = deleteReplayRecord(first.id, storage);
    expect(afterDel).toHaveLength(MAX_SAVED_REPLAYS - 1);
  });

  it('evaluates Vol.1 bonus stamp progress accurately', () => {
    const spec = getBuiltinMap('prologue_0_1');
    const st = createInitialStateFromMap(spec, 1);
    const bsActive = evaluateBonusStamp(st, 0);
    expect(bsActive?.spec.id).toBe('bs_0_1');
    expect(bsActive?.achieved).toBe(false); // not yet won

    const wonClean = { ...st, winner: 0 as const, winReason: 'rout' as const };
    expect(evaluateBonusStamp(wonClean, 0)?.achieved).toBe(true);
  });
});

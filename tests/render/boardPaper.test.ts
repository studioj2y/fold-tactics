import { describe, expect, it } from 'vitest';
import { createInitialStateFromMap } from '../../src/core/engine';
import { FACTION_PALETTE, PAPER_PALETTE } from '../../src/render/palette';
import {
  DIR_E,
  DIR_N,
  DIR_S,
  DIR_W,
  buildPathRibbon,
  composeBoardCanvas,
  computeRiverMask,
  computeRoadMask,
  hashTile,
  isBridgeOverRiverTile
} from '../../src/render/BoardPaperComposer';

describe('PAPER_PALETTE & BoardPaperComposer', () => {
  it('exposes locked paper colors while preserving non-grayscale legacy ramps', () => {
    expect(PAPER_PALETTE.cream).toBe('#F4EBDD');
    expect(PAPER_PALETTE.ink).toBe('#3A2A1E');
    expect(PAPER_PALETTE.factions.crimson[1]).toBe('#C85652');
    for (const ramp of Object.values(FACTION_PALETTE)) {
      for (const hex of ramp) {
        const r = (hex >> 16) & 0xff;
        const g = (hex >> 8) & 0xff;
        const b = hex & 0xff;
        expect(r === g && g === b).toBe(false);
      }
    }
  });

  it('connects drawbridge (D) and river-spanning fixed bridge (#) on both road and river axes', () => {
    const parsed = createInitialStateFromMap(
      {
        id: 'bridge_test',
        name: 'bridge_test',
        mode: 'skirmish',
        size: [5, 3],
        rows: ['. ~ . ~ .', '= D C # =', '. ~ . ~ .'],
        players: [
          { faction: 'crimson', cos: ['blaze', 'dolly'], funds: 0, ai: null },
          { faction: 'azure', cos: ['noah', 'celine'], funds: 0, ai: null }
        ],
        units: []
      },
      123
    );
    expect(isBridgeOverRiverTile(parsed.tiles, 1, 1)).toBe(true);
    expect(computeRoadMask(parsed.tiles, 1, 1)).toBe(DIR_W | DIR_E);
    expect(computeRiverMask(parsed.tiles, 1, 1)).toBe(DIR_N | DIR_S);

    expect(isBridgeOverRiverTile(parsed.tiles, 3, 1)).toBe(true);
    expect(computeRoadMask(parsed.tiles, 3, 1)).toBe(DIR_W | DIR_E);
    expect(computeRiverMask(parsed.tiles, 3, 1)).toBe(DIR_N | DIR_S);

    expect(hashTile(1, 1, 7)).toBe(hashTile(1, 1, 7));
  });

  it('builds deterministic path ribbon segments and invokes Canvas drawing deterministically', () => {
    const ribbon = buildPathRibbon([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 }
    ]);
    expect(ribbon).toHaveLength(2);
    expect(ribbon[0]?.isHead).toBe(false);
    expect(ribbon[1]?.isHead).toBe(true);

    const parsed = createInitialStateFromMap(
      {
        id: 'draw_test',
        name: 'd',
        mode: 'skirmish',
        size: [2, 2],
        rows: ['H =', '~ h'],
        players: [
          { faction: 'crimson', cos: ['blaze', 'dolly'], funds: 0, ai: null },
          { faction: 'azure', cos: ['noah', 'celine'], funds: 0, ai: null }
        ],
        units: []
      },
      123
    );
    const ops: string[] = [];
    const mockCtx = new Proxy(
      {},
      {
        get: (_t, prop) =>
          typeof prop === 'string' && prop === 'createLinearGradient'
            ? () => ({ addColorStop: () => {} })
            : (..._a: unknown[]) => {
                ops.push(String(prop));
              }
      }
    ) as unknown as CanvasRenderingContext2D;
    composeBoardCanvas(
      parsed.tiles,
      128,
      (w, h) => ({ width: w, height: h, getContext: () => mockCtx }) as unknown as HTMLCanvasElement
    );
    expect(ops.length).toBeGreaterThan(10);
  });

  it('fills center corner junction across 2x2 river clusters without leaving cream island holes', () => {
    const parsed = createInitialStateFromMap(
      {
        id: 'river_2x2_test',
        name: 'r',
        mode: 'skirmish',
        size: [2, 2],
        rows: ['~ ~', '~ ~'],
        players: [
          { faction: 'crimson', cos: ['blaze', 'dolly'], funds: 0, ai: null },
          { faction: 'azure', cos: ['noah', 'celine'], funds: 0, ai: null }
        ],
        units: []
      },
      123
    );

    const tilePx = 128;
    const riverRectsCoverCenter: boolean[] = [];
    let currentFill = '';
    const baseCtx: Record<string, unknown> = {
      set fillStyle(val: unknown) {
        currentFill = String(val);
      },
      get fillStyle() {
        return currentFill;
      },
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      createLinearGradient: () => ({ addColorStop: () => {} }),
      fillRect: (x: number, y: number, w: number, h: number) => {
        if (currentFill === PAPER_PALETTE.river) {
          const coversCenter = x <= tilePx && x + w >= tilePx && y <= tilePx && y + h >= tilePx;
          riverRectsCoverCenter.push(coversCenter);
        }
      }
    };
    const mockCtx = new Proxy(baseCtx, {
      get(target, prop) {
        if (prop in target) return target[prop as string];
        return () => {};
      },
      set(target, prop, value) {
        target[prop as string] = value;
        return true;
      }
    }) as unknown as CanvasRenderingContext2D;

    composeBoardCanvas(
      parsed.tiles,
      tilePx,
      (w, h) => ({ width: w, height: h, getContext: () => mockCtx }) as unknown as HTMLCanvasElement
    );
    expect(riverRectsCoverCenter.some(Boolean)).toBe(true);
  });
});

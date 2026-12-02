import { describe, expect, it } from 'vitest';
import {
  HEX_COL_SPACING,
  HEX_DIR_ANGLES_RAD,
  HEX_PROP_MAX_RADIUS,
  HEX_RADIUS,
  HEX_RIVER_DROP,
  HEX_ROAD_RISE,
  HEX_ROW_SPACING,
  HEX_SLAB_HEIGHT,
  getBoardWorldBounds,
  getHexNeighborCoords,
  getPointyHexVertices2D,
  hexAxialToOffset,
  hexGridDistance,
  hexOffsetToAxial,
  hexToWorld,
  sampleMildBookArchY,
  worldToHex
} from '../../src/render/hexGeometry';
import { PAPER_PALETTE, PAPER_RGBA } from '../../src/render/palette';

describe('hexGeometry', () => {
  it('exposes exact Pointy-Top metrics, palette crevice/ZOC tokens, and 6 neighbor angles', () => {
    expect(HEX_COL_SPACING).toBe(1);
    expect(HEX_RADIUS).toBeCloseTo(1 / Math.sqrt(3), 6);
    expect(HEX_ROW_SPACING).toBeCloseTo(Math.sqrt(3) / 2, 6);
    expect(HEX_SLAB_HEIGHT).toBe(0.036);
    expect(HEX_RIVER_DROP).toBe(-0.068);
    expect(HEX_ROAD_RISE).toBe(0.012);
    expect(HEX_PROP_MAX_RADIUS).toBeCloseTo(0.72 * HEX_RADIUS, 6);
    expect(HEX_DIR_ANGLES_RAD).toHaveLength(6);
    expect(PAPER_PALETTE.tileCrevice).toBe('#4A3728');
    expect(PAPER_RGBA.zocStroke).toContain('184, 52, 42');
  });

  it('round-trips every cell of an 11x8 Odd-R board between hexToWorld and worldToHex including jittered edges', () => {
    const cols = 11;
    const rows = 8;
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const { wx, wz } = hexToWorld(gx, gy, cols, rows);
        expect(worldToHex(wx, wz, cols, rows)).toEqual({ x: gx, y: gy });
        expect(worldToHex(wx + 0.18, wz - 0.14, cols, rows)).toEqual({ x: gx, y: gy });
      }
    }
    expect(worldToHex(-99, -99, cols, rows)).toBeNull();
    const oddZero = hexToWorld(0, 1, cols, rows);
    const evenZero = hexToWorld(0, 0, cols, rows);
    expect(oddZero.wx - evenZero.wx).toBeCloseTo(0.5, 6);
    expect(oddZero.wz - evenZero.wz).toBeCloseTo(HEX_ROW_SPACING, 6);
  });

  it('computes Odd-R axial conversions, symmetric distance, and bounded mild book arch in [-0.055, +0.045]', () => {
    expect(hexOffsetToAxial(2, 1)).toEqual({ q: 2, r: 1 });
    expect(hexAxialToOffset(2, 1)).toEqual({ x: 2, y: 1 });
    expect(hexGridDistance(2, 0, 2, 1)).toBe(1);
    expect(hexGridDistance(3, 0, 2, 1)).toBe(1);
    expect(hexGridDistance(1, 0, 2, 1)).toBe(2);
    expect(getHexNeighborCoords(2, 1, 6, 4).map((n) => [n.x, n.y])).toEqual([
      [3, 1],
      [3, 0],
      [2, 0],
      [1, 1],
      [2, 2],
      [3, 2]
    ]);
    const bounds = getBoardWorldBounds(11, 8);
    expect(bounds.width).toBeCloseTo(11.5, 5);
    const verts = getPointyHexVertices2D(HEX_RADIUS);
    expect(verts[0]![0]).toBeCloseTo(0, 6);
    expect(Math.abs(verts[0]![1])).toBeCloseTo(HEX_RADIUS, 6);

    for (let x = -6; x <= 6; x += 0.5) {
      const y = sampleMildBookArchY(x, 6);
      expect(y).toBeGreaterThanOrEqual(-0.0551);
      expect(y).toBeLessThanOrEqual(0.0451);
    }
    expect(sampleMildBookArchY(0, 6)).toBeCloseTo(-0.055, 3);
  });
});

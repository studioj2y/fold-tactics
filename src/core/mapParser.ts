import type { TerrainId } from './types';

export interface ParsedMapTile {
  readonly x: number;
  readonly y: number;
  readonly token: string;
  readonly terrain: TerrainId;
  readonly owner: number | null;
  readonly isBridge: boolean;
}

interface TokenMapping {
  readonly terrain: TerrainId;
  readonly owner: number | null;
  readonly isBridge?: boolean;
}

const TOKEN_MAP: Readonly<Record<string, TokenMapping>> = {
  '.': { terrain: 'plain', owner: null },
  '=': { terrain: 'road', owner: null },
  '#': { terrain: 'road', owner: null, isBridge: true },
  D: { terrain: 'drawbridge', owner: null, isBridge: true },
  '~': { terrain: 'river', owner: null },
  '%': { terrain: 'mud', owner: null },
  T: { terrain: 'forest', owner: null },
  '^': { terrain: 'mountain', owner: null },
  W: { terrain: 'pipe_wall', owner: null },
  S: { terrain: 'pipe_seam', owner: null },
  '@': { terrain: 'city', owner: null },
  '&': { terrain: 'factory', owner: null },
  A: { terrain: 'airport', owner: null },
  R: { terrain: 'com_tower', owner: null },
  H: { terrain: 'hq', owner: 0 },
  F: { terrain: 'factory', owner: 0 },
  C: { terrain: 'city', owner: 0 },
  P: { terrain: 'airport', owner: 0 },
  h: { terrain: 'hq', owner: 1 },
  f: { terrain: 'factory', owner: 1 },
  c: { terrain: 'city', owner: 1 },
  p: { terrain: 'airport', owner: 1 }
};

function tokenizeRow(row: string, expectedWidth: number): string[] {
  const trimmed = row.trim();
  const whitespaceTokens = trimmed.length > 0 ? trimmed.split(/\s+/) : [];
  if (whitespaceTokens.length === expectedWidth) {
    return whitespaceTokens;
  }
  if (whitespaceTokens.length === 1 && whitespaceTokens[0]!.length === expectedWidth) {
    return [...whitespaceTokens[0]!];
  }
  return whitespaceTokens;
}

/**
 * 解析地图 ASCII 网格为标准化地形与初始占领归属矩阵。
 */
export function parseAsciiTerrain(
  size: readonly [number, number],
  rows: readonly string[]
): ParsedMapTile[][] {
  const [width, height] = size;
  if (rows.length !== height) {
    throw new Error(`Expected ${height} rows for size [${width}, ${height}], got ${rows.length}`);
  }

  const grid: ParsedMapTile[][] = [];
  for (let y = 0; y < height; y++) {
    const rawRow = rows[y];
    if (rawRow === undefined) {
      throw new Error(`Missing row at y=${y}`);
    }
    const tokens = tokenizeRow(rawRow, width);
    if (tokens.length !== width) {
      throw new Error(
        `Row ${y} expected ${width} tokens, got ${tokens.length}: "${rawRow}"`
      );
    }

    const rowTiles: ParsedMapTile[] = [];
    for (let x = 0; x < width; x++) {
      const token = tokens[x]!;
      const mapping = TOKEN_MAP[token];
      if (!mapping) {
        throw new Error(`Unknown terrain token "${token}" at (${x}, ${y})`);
      }
      rowTiles.push({
        x,
        y,
        token,
        terrain: mapping.terrain,
        owner: mapping.owner,
        isBridge: Boolean(mapping.isBridge)
      });
    }
    grid.push(rowTiles);
  }
  return grid;
}

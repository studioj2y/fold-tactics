/**
 * 尖顶六角格（Pointy-Top, Odd-R 奇行右错半格）共享世界空间几何与温和立体书拱弧度量。
 * 纯数学模块，零 DOM / Three.js 依赖，供材质、棋盘、单位、拾取与审图工具共用。
 */

export const HEX_COL_SPACING = 1.0;
export const HEX_RADIUS = 1 / Math.sqrt(3);
export const HEX_ROW_SPACING = Math.sqrt(3) / 2;

export const HEX_SLAB_HEIGHT = 0.036;
export const HEX_RIVER_DROP = -0.068;
export const HEX_ROAD_RISE = 0.012;
export const HEX_PROP_MAX_RADIUS = 0.72 * HEX_RADIUS;

export type HexDirectionIndex = 0 | 1 | 2 | 3 | 4 | 5;

const EVEN_ROW_DELTAS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [0, -1],
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, 1]
];

const ODD_ROW_DELTAS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [0, 1],
  [1, 1]
];

/**
 * 对应 [E, NE, NW, W, SW, SE] 六向朝向角（atan2(dx, dz)，本地 +Z 为模型车头/炮口正前方）。
 */
export const HEX_DIR_ANGLES_RAD: readonly [number, number, number, number, number, number] = [
  Math.atan2(1, 0),
  Math.atan2(0.5, -HEX_ROW_SPACING),
  Math.atan2(-0.5, -HEX_ROW_SPACING),
  Math.atan2(-1, 0),
  Math.atan2(-0.5, HEX_ROW_SPACING),
  Math.atan2(0.5, HEX_ROW_SPACING)
];

export function hexOffsetToAxial(gx: number, gy: number): { readonly q: number; readonly r: number } {
  const q = gx - ((gy - (gy & 1)) >> 1);
  return { q, r: gy };
}

export function hexAxialToOffset(q: number, r: number): { readonly x: number; readonly y: number } {
  const rx = q + ((r - (r & 1)) >> 1);
  return { x: rx === 0 ? 0 : rx, y: r === 0 ? 0 : r };
}

export function hexGridDistance(ax: number, ay: number, bx: number, by: number): number {
  const a = hexOffsetToAxial(ax, ay);
  const b = hexOffsetToAxial(bx, by);
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  const ds = -a.q - a.r - (-b.q - b.r);
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(ds)) * 0.5;
}

export function getHexNeighborCoords(
  gx: number,
  gy: number,
  cols: number,
  rows: number
): Array<{ readonly x: number; readonly y: number; readonly dir: HexDirectionIndex }> {
  const deltas = (gy & 1) !== 0 ? ODD_ROW_DELTAS : EVEN_ROW_DELTAS;
  const out: Array<{ readonly x: number; readonly y: number; readonly dir: HexDirectionIndex }> = [];
  for (let dir = 0; dir < 6; dir++) {
    const [dx, dy] = deltas[dir]!;
    const nx = gx + dx;
    const ny = gy + dy;
    if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
      out.push({ x: nx, y: ny, dir: dir as HexDirectionIndex });
    }
  }
  return out;
}

export function getBoardWorldBounds(
  cols: number,
  rows: number
): { readonly width: number; readonly depth: number; readonly xOffset: number; readonly zOffset: number } {
  const xOffset = (cols - 1) * 0.5 + (rows > 1 ? 0.25 : 0);
  const zOffset = (rows - 1) * 0.5 * HEX_ROW_SPACING;
  const width = cols * HEX_COL_SPACING + (rows > 1 ? 0.5 : 0);
  const depth = (rows - 1) * HEX_ROW_SPACING + 2 * HEX_RADIUS;
  return { width, depth, xOffset, zOffset };
}

export function hexToWorld(
  gx: number,
  gy: number,
  cols: number,
  rows: number
): { readonly wx: number; readonly wz: number } {
  const { xOffset, zOffset } = getBoardWorldBounds(cols, rows);
  const wx = gx + ((gy & 1) !== 0 ? 0.5 : 0) - xOffset;
  const wz = gy * HEX_ROW_SPACING - zOffset;
  return { wx, wz };
}

export function worldToHex(
  wx: number,
  wz: number,
  cols: number,
  rows: number
): { readonly x: number; readonly y: number } | null {
  const { xOffset, zOffset } = getBoardWorldBounds(cols, rows);
  const uz = wz + zOffset;
  const ux = wx + xOffset;
  const fr = uz / HEX_ROW_SPACING;
  const fq = ux - 0.5 * fr;
  const fs = -fq - fr;

  let rq = Math.round(fq);
  let rr = Math.round(fr);
  const rs = Math.round(fs);

  const qDiff = Math.abs(rq - fq);
  const rDiff = Math.abs(rr - fr);
  const sDiff = Math.abs(rs - fs);

  if (qDiff > rDiff && qDiff > sDiff) {
    rq = -rr - rs;
  } else if (rDiff > sDiff) {
    rr = -rq - rs;
  }

  const offset = hexAxialToOffset(rq, rr);
  if (offset.x < 0 || offset.x >= cols || offset.y < 0 || offset.y >= rows) {
    return null;
  }
  return offset;
}

export function getPointyHexVertices2D(radius: number): ReadonlyArray<readonly [number, number]> {
  const verts: Array<readonly [number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const angle = -Math.PI * 0.5 + (i * Math.PI) / 3;
    verts.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
  }
  return verts;
}

/**
 * 温和双页立体书书拱曲线：中心书脊 -0.055，两侧平缓隆起不超过 +0.045。
 */
export function sampleMildBookArchY(wx: number, spreadHalfWidth: number): number {
  const u = Math.min(1, Math.abs(wx) / Math.max(0.001, spreadHalfWidth));
  const spineDip = -0.055 * Math.exp(-u * 13.5);
  const arch = 0.045 * Math.sin(u * Math.PI * 0.94);
  return spineDip + arch;
}

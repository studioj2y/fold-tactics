import type { Coord, TerrainId, TileState } from '../core/types';
import { PAPER_PALETTE, PAPER_RGBA } from './palette';

export const DIR_N = 1;
export const DIR_E = 2;
export const DIR_S = 4;
export const DIR_W = 8;

export interface BoardOverlayInput {
  readonly reachableCoords: readonly Coord[];
  readonly attackableCoords: readonly Coord[];
  readonly pathCoords: readonly Coord[];
  readonly cursorCoord: Coord | null;
}

export interface PathSegment {
  readonly from: Coord;
  readonly to: Coord;
  readonly isHead: boolean;
  readonly angleRad: number;
}

export type CanvasFactory = (width: number, height: number) => HTMLCanvasElement;

const DEFAULT_CANVAS_FACTORY: CanvasFactory = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

/**
 * 纯整数确定性坐标哈希（0..1），确保多层棉纸纹理与撕边零随机抖动。
 */
export function hashTile(gx: number, gy: number, salt = 0): number {
  let n = Math.imul(gx + 374761, 668265263) ^ Math.imul(gy + 92131, 2246822519) ^ Math.imul(salt + 17, 3266489917);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function isRoadLinkTerrain(terrain: TerrainId | undefined): boolean {
  return (
    terrain === 'road' ||
    terrain === 'drawbridge' ||
    terrain === 'city' ||
    terrain === 'factory' ||
    terrain === 'airport' ||
    terrain === 'hq'
  );
}

export function isRiverLinkTerrain(terrain: TerrainId | undefined): boolean {
  return terrain === 'river' || terrain === 'drawbridge';
}

/**
 * 识别实际跨河桥梁格（包含 `D` 可降吊桥 与 被南北/东西河道夹住的 `#` 固定公路桥）。
 */
export function isBridgeOverRiverTile(
  tiles: readonly (readonly TileState[])[],
  gx: number,
  gy: number
): boolean {
  const terrain = tiles[gy]?.[gx]?.terrain;
  if (terrain === 'drawbridge') {
    return true;
  }
  if (terrain !== 'road') {
    return false;
  }
  const nRiver = isRiverLinkTerrain(tiles[gy - 1]?.[gx]?.terrain);
  const sRiver = isRiverLinkTerrain(tiles[gy + 1]?.[gx]?.terrain);
  const wRiver = isRiverLinkTerrain(tiles[gy]?.[gx - 1]?.terrain);
  const eRiver = isRiverLinkTerrain(tiles[gy]?.[gx + 1]?.terrain);
  return (nRiver && sRiver) || (wRiver && eRiver);
}

export function isRiverLinkAt(
  tiles: readonly (readonly TileState[])[],
  gx: number,
  gy: number
): boolean {
  const terrain = tiles[gy]?.[gx]?.terrain;
  return terrain === 'river' || isBridgeOverRiverTile(tiles, gx, gy);
}

export function computeRoadMask(
  tiles: readonly (readonly TileState[])[],
  gx: number,
  gy: number
): number {
  const center = tiles[gy]?.[gx]?.terrain;
  if (!isRoadLinkTerrain(center)) {
    return 0;
  }
  let mask = 0;
  if (isRoadLinkTerrain(tiles[gy - 1]?.[gx]?.terrain)) mask |= DIR_N;
  if (isRoadLinkTerrain(tiles[gy]?.[gx + 1]?.terrain)) mask |= DIR_E;
  if (isRoadLinkTerrain(tiles[gy + 1]?.[gx]?.terrain)) mask |= DIR_S;
  if (isRoadLinkTerrain(tiles[gy]?.[gx - 1]?.terrain)) mask |= DIR_W;
  return mask;
}

export function computeRiverMask(
  tiles: readonly (readonly TileState[])[],
  gx: number,
  gy: number
): number {
  if (!isRiverLinkAt(tiles, gx, gy)) {
    return 0;
  }
  let mask = 0;
  if (isRiverLinkAt(tiles, gx, gy - 1)) mask |= DIR_N;
  if (isRiverLinkAt(tiles, gx + 1, gy)) mask |= DIR_E;
  if (isRiverLinkAt(tiles, gx, gy + 1)) mask |= DIR_S;
  if (isRiverLinkAt(tiles, gx - 1, gy)) mask |= DIR_W;
  return mask;
}

export function buildPathRibbon(path: readonly Coord[]): readonly PathSegment[] {
  if (path.length < 2) {
    return [];
  }
  const segments: PathSegment[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const from = path[i]!;
    const to = path[i + 1]!;
    segments.push({
      from,
      to,
      isHead: i === path.length - 2,
      angleRad: Math.atan2(to.y - from.y, to.x - from.x)
    });
  }
  return segments;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawPaperChannelPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tilePx: number,
  width: number,
  mask: number
): void {
  const half = tilePx * 0.5;
  const r = width * 0.5;
  drawRoundedRectPath(ctx, cx - r, cy - r, width, width, r * 0.72);
  ctx.fill();

  if (mask & DIR_N) {
    ctx.fillRect(cx - r, cy - half - 1, width, half + 2);
  }
  if (mask & DIR_S) {
    ctx.fillRect(cx - r, cy - 1, width, half + 2);
  }
  if (mask & DIR_W) {
    ctx.fillRect(cx - half - 1, cy - r, half + 2, width);
  }
  if (mask & DIR_E) {
    ctx.fillRect(cx - 1, cy - r, half + 2, width);
  }
}

/**
 * 将全地图地面烘焙为连续 128px/格的冷压棉纸 + 凹陷河道 + 无接缝牛皮公路底图。
 */
export function composeBoardCanvas(
  tiles: readonly (readonly TileState[])[],
  tilePx = 128,
  createCanvas: CanvasFactory = DEFAULT_CANVAS_FACTORY
): HTMLCanvasElement {
  const rows = tiles.length;
  const cols = tiles[0]?.length ?? 0;
  const width = Math.max(1, cols * tilePx);
  const height = Math.max(1, rows * tilePx);
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return canvas;
  }

  // 1. 奶油道林纸基底 + 交替棋盘格微差 + 冷压棉纸纤维点斑
  ctx.fillStyle = PAPER_PALETTE.cream;
  ctx.fillRect(0, 0, width, height);

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const px = gx * tilePx;
      const py = gy * tilePx;
      ctx.fillStyle = (gx + gy) % 2 === 0 ? PAPER_PALETTE.cream : PAPER_PALETTE.creamAlt;
      ctx.fillRect(px, py, tilePx, tilePx);

      // 微弱纤维斑点（确定性）
      for (let k = 0; k < 5; k++) {
        const fx = px + hashTile(gx, gy, k * 3 + 1) * (tilePx - 8) + 4;
        const fy = py + hashTile(gx, gy, k * 3 + 2) * (tilePx - 8) + 4;
        const fw = 3 + hashTile(gx, gy, k * 3 + 3) * 6;
        ctx.fillStyle = k % 2 === 0 ? PAPER_RGBA.fleckLight : PAPER_RGBA.fleckKraft;
        ctx.fillRect(fx, fy, fw, 1.5);
      }
    }
  }

  // 书页中缝温柔折影（按偶数/中心横轴）
  const spineX = width * 0.5;
  const spineGrad = ctx.createLinearGradient(spineX - tilePx * 0.28, 0, spineX + tilePx * 0.28, 0);
  spineGrad.addColorStop(0, PAPER_RGBA.shadowClear);
  spineGrad.addColorStop(0.5, PAPER_RGBA.creaseSoft);
  spineGrad.addColorStop(1, PAPER_RGBA.shadowClear);
  ctx.fillStyle = spineGrad;
  ctx.fillRect(spineX - tilePx * 0.28, 0, tilePx * 0.56, height);

  // 2. 凹陷水彩浅青河道（4 邻接连通，含 drawbridge、跨河固定公路桥及 2×2 水域中心无缝填充）
  const riverW = Math.round(tilePx * 0.64);
  const rimW = riverW + Math.max(4, Math.round(tilePx * 0.07));
  const fillRiverClusters = (fillW: number, ox = 0, oy = 0): void => {
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        if (!isRiverLinkAt(tiles, gx, gy)) continue;
        const mask = computeRiverMask(tiles, gx, gy);
        drawPaperChannelPath(
          ctx,
          (gx + 0.5) * tilePx + ox,
          (gy + 0.5) * tilePx + oy,
          tilePx,
          fillW,
          mask
        );
        // 消除 2×2 相邻河道块交叉点留下的奶油色方孔
        if (
          gx + 1 < cols &&
          gy + 1 < rows &&
          isRiverLinkAt(tiles, gx + 1, gy) &&
          isRiverLinkAt(tiles, gx, gy + 1) &&
          isRiverLinkAt(tiles, gx + 1, gy + 1)
        ) {
          const jx = (gx + 1) * tilePx + ox - fillW * 0.5;
          const jy = (gy + 1) * tilePx + oy - fillW * 0.5;
          ctx.fillRect(jx, jy, fillW, fillW);
        }
      }
    }
  };

  ctx.fillStyle = PAPER_PALETTE.ivory;
  fillRiverClusters(rimW);
  ctx.fillStyle = PAPER_RGBA.riverShadow;
  fillRiverClusters(riverW + 2, tilePx * 0.02, tilePx * 0.025);
  ctx.fillStyle = PAPER_PALETTE.river;
  fillRiverClusters(riverW);
  // 河面手绘纸波纹
  ctx.strokeStyle = PAPER_PALETTE.riverLine;
  ctx.lineWidth = Math.max(1.5, tilePx * 0.018);
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const tile = tiles[gy]?.[gx];
      if (!tile || tile.terrain !== 'river') continue;
      const cx = (gx + 0.5) * tilePx;
      const cy = (gy + 0.5) * tilePx;
      ctx.beginPath();
      ctx.moveTo(cx - tilePx * 0.16, cy - tilePx * 0.08);
      ctx.quadraticCurveTo(cx, cy - tilePx * 0.13, cx + tilePx * 0.16, cy - tilePx * 0.08);
      ctx.moveTo(cx - tilePx * 0.14, cy + tilePx * 0.10);
      ctx.quadraticCurveTo(cx, cy + tilePx * 0.05, cx + tilePx * 0.14, cy + tilePx * 0.10);
      ctx.stroke();
    }
  }

  // 3. 确定性撕纸泥沼 & 管线基槽 & 建筑脚底暖棕接触软影
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const tile = tiles[gy]?.[gx];
      if (!tile) continue;
      const cx = (gx + 0.5) * tilePx;
      const cy = (gy + 0.5) * tilePx;
      if (tile.terrain === 'mud') {
        const pts = 10;
        ctx.fillStyle = PAPER_PALETTE.ivory;
        ctx.beginPath();
        for (let i = 0; i < pts; i++) {
          const ang = (i / pts) * Math.PI * 2;
          const rad = tilePx * (0.31 + hashTile(gx, gy, i + 40) * 0.11);
          const x = cx + Math.cos(ang) * rad;
          const y = cy + Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = PAPER_PALETTE.mud;
        ctx.beginPath();
        for (let i = 0; i < pts; i++) {
          const ang = (i / pts) * Math.PI * 2;
          const rad = tilePx * (0.28 + hashTile(gx, gy, i + 40) * 0.10);
          const x = cx + Math.cos(ang) * rad;
          const y = cy + Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
      } else if (tile.terrain === 'pipe_wall' || tile.terrain === 'pipe_seam') {
        ctx.fillStyle = PAPER_RGBA.pipeBaseShadow;
        drawRoundedRectPath(
          ctx,
          gx * tilePx + tilePx * 0.06,
          gy * tilePx + tilePx * 0.30,
          tilePx * 0.88,
          tilePx * 0.44,
          6
        );
        ctx.fill();
      }
    }
  }

  // 4. 连续牛皮卡纸公路网络（road / drawbridge / city / factory / airport / hq）
  const roadW = Math.round(tilePx * 0.44);
  const roadRimW = roadW + Math.max(4, Math.round(tilePx * 0.055));

  // 右下贴纸投射暖棕软影
  ctx.fillStyle = PAPER_RGBA.roadShadow;
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const tile = tiles[gy]?.[gx];
      if (!tile || !isRoadLinkTerrain(tile.terrain)) continue;
      const mask = computeRoadMask(tiles, gx, gy);
      drawPaperChannelPath(
        ctx,
        (gx + 0.5) * tilePx + tilePx * 0.025,
        (gy + 0.5) * tilePx + tilePx * 0.03,
        tilePx,
        roadRimW,
        mask
      );
    }
  }
  // 2–3mm 浅象牙纸切白芯边
  ctx.fillStyle = PAPER_PALETTE.ivory;
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const tile = tiles[gy]?.[gx];
      if (!tile || !isRoadLinkTerrain(tile.terrain)) continue;
      const mask = computeRoadMask(tiles, gx, gy);
      drawPaperChannelPath(ctx, (gx + 0.5) * tilePx, (gy + 0.5) * tilePx, tilePx, roadRimW, mask);
    }
  }
  // 牛皮纸路面主体
  ctx.fillStyle = PAPER_PALETTE.kraft;
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const tile = tiles[gy]?.[gx];
      if (!tile || !isRoadLinkTerrain(tile.terrain)) continue;
      const mask = computeRoadMask(tiles, gx, gy);
      drawPaperChannelPath(ctx, (gx + 0.5) * tilePx, (gy + 0.5) * tilePx, tilePx, roadW, mask);
    }
  }
  // 印刷墨棕虚线中线
  ctx.strokeStyle = PAPER_PALETTE.inkSoft;
  ctx.lineWidth = Math.max(1.5, tilePx * 0.02);
  ctx.setLineDash([tilePx * 0.08, tilePx * 0.07]);
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const tile = tiles[gy]?.[gx];
      if (!tile || !isRoadLinkTerrain(tile.terrain)) continue;
      const cx = (gx + 0.5) * tilePx;
      const cy = (gy + 0.5) * tilePx;
      const mask = computeRoadMask(tiles, gx, gy);
      if (mask & DIR_N) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx, gy * tilePx);
        ctx.stroke();
      }
      if (mask & DIR_S) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx, (gy + 1) * tilePx);
        ctx.stroke();
      }
      if (mask & DIR_W) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(gx * tilePx, cy);
        ctx.stroke();
      }
      if (mask & DIR_E) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo((gx + 1) * tilePx, cy);
        ctx.stroke();
      }
    }
  }
  ctx.setLineDash([]);

  // 5. 印刷棋盘细格线与角标十字刻度
  ctx.strokeStyle = PAPER_RGBA.gridLine;
  ctx.lineWidth = 1.25;
  for (let x = 0; x <= cols; x++) {
    ctx.beginPath();
    ctx.moveTo(x * tilePx, 0);
    ctx.lineTo(x * tilePx, height);
    ctx.stroke();
  }
  for (let y = 0; y <= rows; y++) {
    ctx.beginPath();
    ctx.moveTo(0, y * tilePx);
    ctx.lineTo(width, y * tilePx);
    ctx.stroke();
  }

  return canvas;
}

/**
 * 动态绘制透明叠加层：和纸胶带范围格、折纸路径带与选中虚线框。
 */
export function composeOverlayCanvas(
  cols: number,
  rows: number,
  overlay: BoardOverlayInput,
  tilePx = 96,
  createCanvas: CanvasFactory = DEFAULT_CANVAS_FACTORY
): HTMLCanvasElement {
  const width = Math.max(1, cols * tilePx);
  const height = Math.max(1, rows * tilePx);
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return canvas;
  }

  const drawWashiTile = (coord: Coord, fill: string, stroke: string): void => {
    const px = coord.x * tilePx + tilePx * 0.06;
    const py = coord.y * tilePx + tilePx * 0.06;
    const sz = tilePx * 0.88;
    ctx.fillStyle = fill;
    drawRoundedRectPath(ctx, px, py, sz, sz, 5);
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = Math.max(1.5, tilePx * 0.025);
    ctx.stroke();
  };

  for (const c of overlay.reachableCoords) {
    drawWashiTile(c, PAPER_RGBA.washiReachFill, PAPER_RGBA.washiReachStroke);
  }
  for (const c of overlay.attackableCoords) {
    drawWashiTile(c, PAPER_RGBA.washiAttackFill, PAPER_RGBA.washiAttackStroke);
  }

  // 折纸移动路径箭头带
  const segments = buildPathRibbon(overlay.pathCoords);
  if (segments.length > 0) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const tracePath = (dx: number, dy: number): void => {
      ctx.beginPath();
      const first = overlay.pathCoords[0]!;
      ctx.moveTo((first.x + 0.5) * tilePx + dx, (first.y + 0.5) * tilePx + dy);
      for (let i = 1; i < overlay.pathCoords.length; i++) {
        const pt = overlay.pathCoords[i]!;
        ctx.lineTo((pt.x + 0.5) * tilePx + dx, (pt.y + 0.5) * tilePx + dy);
      }
      ctx.stroke();
    };
    ctx.strokeStyle = PAPER_RGBA.pathShadow;
    ctx.lineWidth = tilePx * 0.24;
    tracePath(3, 4);
    ctx.strokeStyle = PAPER_PALETTE.ivory;
    ctx.lineWidth = tilePx * 0.24;
    tracePath(0, 0);
    ctx.strokeStyle = PAPER_PALETTE.washiPath;
    ctx.lineWidth = tilePx * 0.16;
    tracePath(0, 0);

    const last = segments[segments.length - 1]!;
    const hx = (last.to.x + 0.5) * tilePx;
    const hy = (last.to.y + 0.5) * tilePx;
    const headLen = tilePx * 0.24;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(last.angleRad);
    ctx.beginPath();
    ctx.moveTo(headLen * 0.55, 0);
    ctx.lineTo(-headLen * 0.55, -headLen * 0.6);
    ctx.lineTo(-headLen * 0.55, headLen * 0.6);
    ctx.closePath();
    ctx.fillStyle = PAPER_PALETTE.washiPath;
    ctx.fill();
    ctx.strokeStyle = PAPER_PALETTE.ink;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  if (overlay.cursorCoord) {
    const px = overlay.cursorCoord.x * tilePx + tilePx * 0.04;
    const py = overlay.cursorCoord.y * tilePx + tilePx * 0.04;
    const sz = tilePx * 0.92;
    ctx.save();
    ctx.setLineDash([tilePx * 0.12, tilePx * 0.07]);
    ctx.strokeStyle = PAPER_PALETTE.ink;
    ctx.lineWidth = Math.max(2, tilePx * 0.032);
    drawRoundedRectPath(ctx, px, py, sz, sz, 6);
    ctx.stroke();
    ctx.restore();
  }

  return canvas;
}

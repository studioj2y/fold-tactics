import { VoxelGrid } from './voxel';

const VOX_MAGIC = 'VOX ';
const VOX_VERSION = 150;

function writeTag(buf: Uint8Array, offset: number, tag: string): void {
  for (let i = 0; i < 4; i++) {
    buf[offset + i] = tag.charCodeAt(i);
  }
}

function readTag(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );
}

/**
 * 将 VoxelGrid 编码为标准 MagicaVoxel .vox (v150) 二进制数据。
 * 坐标映射：VoxelGrid (vx, vy_up, vz_fwd) -> MagicaVoxel (x=vx, y=vz, z_up=vy)。
 */
export function encodeVox(grid: VoxelGrid): Uint8Array {
  const palette: number[] = [];
  const colorToIndex = new Map<number, number>();
  const entries: Array<{ x: number; y: number; z: number; idx: number }> = [];

  grid.forEachVoxel((vx, vy, vz, color) => {
    let idx = colorToIndex.get(color);
    if (idx === undefined) {
      if (palette.length >= 255) {
        throw new Error('VoxelGrid exceeds 255 unique colors supported by .vox palette');
      }
      palette.push(color);
      idx = palette.length; // 1..255
      colorToIndex.set(color, idx);
    }
    entries.push({ x: vx, y: vz, z: vy, idx });
  });

  const sizeChunkBytes = 12 + 12;
  const xyziContentBytes = 4 + entries.length * 4;
  const xyziChunkBytes = 12 + xyziContentBytes;
  const rgbaContentBytes = 256 * 4;
  const rgbaChunkBytes = 12 + rgbaContentBytes;
  const mainChildrenBytes = sizeChunkBytes + xyziChunkBytes + rgbaChunkBytes;
  const totalBytes = 8 + 12 + mainChildrenBytes;

  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);

  // Header
  writeTag(out, 0, VOX_MAGIC);
  view.setInt32(4, VOX_VERSION, true);

  // MAIN chunk
  let off = 8;
  writeTag(out, off, 'MAIN');
  view.setInt32(off + 4, 0, true);
  view.setInt32(off + 8, mainChildrenBytes, true);
  off += 12;

  // SIZE chunk (x = sizeX, y = sizeZ, z = sizeY)
  writeTag(out, off, 'SIZE');
  view.setInt32(off + 4, 12, true);
  view.setInt32(off + 8, 0, true);
  view.setInt32(off + 12, grid.sizeX, true);
  view.setInt32(off + 16, grid.sizeZ, true);
  view.setInt32(off + 20, grid.sizeY, true);
  off += sizeChunkBytes;

  // XYZI chunk
  writeTag(out, off, 'XYZI');
  view.setInt32(off + 4, xyziContentBytes, true);
  view.setInt32(off + 8, 0, true);
  view.setInt32(off + 12, entries.length, true);
  let vOff = off + 16;
  for (const v of entries) {
    out[vOff] = v.x;
    out[vOff + 1] = v.y;
    out[vOff + 2] = v.z;
    out[vOff + 3] = v.idx;
    vOff += 4;
  }
  off += xyziChunkBytes;

  // RGBA chunk
  writeTag(out, off, 'RGBA');
  view.setInt32(off + 4, rgbaContentBytes, true);
  view.setInt32(off + 8, 0, true);
  const pOff = off + 12;
  for (let i = 0; i < 255; i++) {
    const col = palette[i];
    if (col !== undefined) {
      out[pOff + i * 4] = (col >> 16) & 0xff;
      out[pOff + i * 4 + 1] = (col >> 8) & 0xff;
      out[pOff + i * 4 + 2] = col & 0xff;
      out[pOff + i * 4 + 3] = 255;
    }
  }

  return out;
}

/**
 * 解析标准 MagicaVoxel .vox (v150) 文件为 VoxelGrid。
 * 支持存在扩展块（PACK / MATL / 节点树等）的正式 .vox 覆盖文件。
 */
export function decodeVox(bytes: Uint8Array): VoxelGrid {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (readTag(view, 0) !== VOX_MAGIC) {
    throw new Error('Invalid .vox file header');
  }

  let off = 8;
  const mainTag = readTag(view, off);
  if (mainTag !== 'MAIN') {
    throw new Error(`Expected MAIN chunk, got ${mainTag}`);
  }
  const mainContent = view.getInt32(off + 4, true);
  const mainChildren = view.getInt32(off + 8, true);
  off += 12 + mainContent;
  const endOff = Math.min(bytes.byteLength, off + mainChildren);

  let sizeX = 0;
  let sizeY = 0;
  let sizeZ = 0;
  const rawVoxels: Array<{ x: number; y: number; z: number; idx: number }> = [];
  const rgba = new Uint32Array(256);

  while (off + 12 <= endOff) {
    const id = readTag(view, off);
    const contentBytes = view.getInt32(off + 4, true);
    const childrenBytes = view.getInt32(off + 8, true);
    const contentStart = off + 12;

    if (id === 'SIZE' && contentBytes >= 12) {
      const mvX = view.getInt32(contentStart, true);
      const mvY = view.getInt32(contentStart + 4, true);
      const mvZ = view.getInt32(contentStart + 8, true);
      sizeX = mvX;
      sizeY = mvZ; // MagicaVoxel Z-up -> grid Y-up
      sizeZ = mvY;
    } else if (id === 'XYZI' && contentBytes >= 4) {
      const count = view.getInt32(contentStart, true);
      for (let i = 0; i < count; i++) {
        const p = contentStart + 4 + i * 4;
        if (p + 3 >= bytes.byteLength) {
          break;
        }
        rawVoxels.push({
          x: bytes[p] ?? 0,
          y: bytes[p + 1] ?? 0,
          z: bytes[p + 2] ?? 0,
          idx: bytes[p + 3] ?? 0
        });
      }
    } else if (id === 'RGBA' && contentBytes >= 1024) {
      for (let i = 0; i < 256; i++) {
        const p = contentStart + i * 4;
        const r = bytes[p] ?? 0;
        const g = bytes[p + 1] ?? 0;
        const b = bytes[p + 2] ?? 0;
        rgba[i] = (r << 16) | (g << 8) | b;
      }
    }

    off = contentStart + contentBytes + childrenBytes;
  }

  if (sizeX <= 0 || sizeY <= 0 || sizeZ <= 0) {
    throw new Error('Missing or invalid SIZE chunk in .vox file');
  }

  const grid = new VoxelGrid(sizeX, sizeY, sizeZ);
  for (const v of rawVoxels) {
    if (v.idx === 0) {
      continue;
    }
    const color = rgba[v.idx - 1] ?? 0x808080;
    grid.set(v.x, v.z, v.y, color);
  }

  return grid;
}

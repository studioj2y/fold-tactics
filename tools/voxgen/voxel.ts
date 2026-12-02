const OCCUPIED_BIT = 0x01000000;

/**
 * 3D 体素网格。
 * 坐标约定：
 * - x ∈ [0, sizeX - 1]（左→右）
 * - y ∈ [0, sizeY - 1]（底→顶，每层对应 Sprite Stack 一层）
 * - z ∈ [0, sizeZ - 1]（后→前，+Z 为单位正面朝向）
 */
export class VoxelGrid {
  public readonly sizeX: number;
  public readonly sizeY: number;
  public readonly sizeZ: number;
  private readonly voxels: Uint32Array;

  constructor(sizeX: number, sizeY: number, sizeZ: number) {
    if (sizeX <= 0 || sizeY <= 0 || sizeZ <= 0) {
      throw new RangeError(`Invalid VoxelGrid dimensions: ${sizeX}x${sizeY}x${sizeZ}`);
    }
    this.sizeX = sizeX;
    this.sizeY = sizeY;
    this.sizeZ = sizeZ;
    this.voxels = new Uint32Array(sizeX * sizeY * sizeZ);
  }

  private index(x: number, y: number, z: number): number {
    return (y * this.sizeZ + z) * this.sizeX + x;
  }

  public inBounds(x: number, y: number, z: number): boolean {
    return (
      x >= 0 &&
      x < this.sizeX &&
      y >= 0 &&
      y < this.sizeY &&
      z >= 0 &&
      z < this.sizeZ
    );
  }

  public set(x: number, y: number, z: number, color: number | null): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    if (!this.inBounds(ix, iy, iz)) {
      return;
    }
    this.voxels[this.index(ix, iy, iz)] =
      color === null ? 0 : OCCUPIED_BIT | (color & 0xffffff);
  }

  public get(x: number, y: number, z: number): number | null {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    if (!this.inBounds(ix, iy, iz)) {
      return null;
    }
    const raw = this.voxels[this.index(ix, iy, iz)] ?? 0;
    return (raw & OCCUPIED_BIT) !== 0 ? raw & 0xffffff : null;
  }

  public fillBox(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    color: number
  ): void {
    const minX = Math.max(0, Math.ceil(Math.min(x0, x1)));
    const maxX = Math.min(this.sizeX - 1, Math.floor(Math.max(x0, x1)));
    const minY = Math.max(0, Math.ceil(Math.min(y0, y1)));
    const maxY = Math.min(this.sizeY - 1, Math.floor(Math.max(y0, y1)));
    const minZ = Math.max(0, Math.ceil(Math.min(z0, z1)));
    const maxZ = Math.min(this.sizeZ - 1, Math.floor(Math.max(z0, z1)));

    const val = OCCUPIED_BIT | (color & 0xffffff);
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          this.voxels[this.index(x, y, z)] = val;
        }
      }
    }
  }

  public carveBox(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number
  ): void {
    const minX = Math.max(0, Math.ceil(Math.min(x0, x1)));
    const maxX = Math.min(this.sizeX - 1, Math.floor(Math.max(x0, x1)));
    const minY = Math.max(0, Math.ceil(Math.min(y0, y1)));
    const maxY = Math.min(this.sizeY - 1, Math.floor(Math.max(y0, y1)));
    const minZ = Math.max(0, Math.ceil(Math.min(z0, z1)));
    const maxZ = Math.min(this.sizeZ - 1, Math.floor(Math.max(z0, z1)));

    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          this.voxels[this.index(x, y, z)] = 0;
        }
      }
    }
  }

  public fillCylinderY(
    cx: number,
    cz: number,
    y0: number,
    y1: number,
    radius: number,
    color: number
  ): void {
    const minY = Math.max(0, Math.ceil(Math.min(y0, y1)));
    const maxY = Math.min(this.sizeY - 1, Math.floor(Math.max(y0, y1)));
    const r2 = radius * radius;
    const minX = Math.max(0, Math.floor(cx - radius));
    const maxX = Math.min(this.sizeX - 1, Math.ceil(cx + radius));
    const minZ = Math.max(0, Math.floor(cz - radius));
    const maxZ = Math.min(this.sizeZ - 1, Math.ceil(cz + radius));

    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          const dx = x - cx;
          const dz = z - cz;
          if (dx * dx + dz * dz <= r2 + 0.01) {
            this.set(x, y, z, color);
          }
        }
      }
    }
  }

  public fillCylinderZ(
    cx: number,
    cy: number,
    z0: number,
    z1: number,
    radius: number,
    color: number
  ): void {
    const minZ = Math.max(0, Math.ceil(Math.min(z0, z1)));
    const maxZ = Math.min(this.sizeZ - 1, Math.floor(Math.max(z0, z1)));
    const r2 = radius * radius;
    const minX = Math.max(0, Math.floor(cx - radius));
    const maxX = Math.min(this.sizeX - 1, Math.ceil(cx + radius));
    const minY = Math.max(0, Math.floor(cy - radius));
    const maxY = Math.min(this.sizeY - 1, Math.ceil(cy + radius));

    for (let z = minZ; z <= maxZ; z++) {
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const dx = x - cx;
          const dy = y - cy;
          if (dx * dx + dy * dy <= r2 + 0.01) {
            this.set(x, y, z, color);
          }
        }
      }
    }
  }

  public fillConeY(
    cx: number,
    cz: number,
    y0: number,
    y1: number,
    rBottom: number,
    rTop: number,
    color: number
  ): void {
    const low = Math.max(0, Math.ceil(Math.min(y0, y1)));
    const high = Math.min(this.sizeY - 1, Math.floor(Math.max(y0, y1)));
    const span = Math.max(1, high - low);

    for (let y = low; y <= high; y++) {
      const t = (y - low) / span;
      const r = rBottom + (rTop - rBottom) * t;
      this.fillCylinderY(cx, cz, y, y, r, color);
    }
  }

  public fillEllipsoid(
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    color: number
  ): void {
    if (rx <= 0 || ry <= 0 || rz <= 0) {
      return;
    }
    const minX = Math.max(0, Math.floor(cx - rx));
    const maxX = Math.min(this.sizeX - 1, Math.ceil(cx + rx));
    const minY = Math.max(0, Math.floor(cy - ry));
    const maxY = Math.min(this.sizeY - 1, Math.ceil(cy + ry));
    const minZ = Math.max(0, Math.floor(cz - rz));
    const maxZ = Math.min(this.sizeZ - 1, Math.ceil(cz + rz));

    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          const nx = (x - cx) / rx;
          const ny = (y - cy) / ry;
          const nz = (z - cz) / rz;
          if (nx * nx + ny * ny + nz * nz <= 1.02) {
            this.set(x, y, z, color);
          }
        }
      }
    }
  }

  /** 按 X 轴中线双向对称补全 */
  public mirrorX(): void {
    const half = Math.floor(this.sizeX / 2);
    for (let y = 0; y < this.sizeY; y++) {
      for (let z = 0; z < this.sizeZ; z++) {
        for (let x = 0; x < half; x++) {
          const rx = this.sizeX - 1 - x;
          const left = this.get(x, y, z);
          const right = this.get(rx, y, z);
          if (left !== null && right === null) {
            this.set(rx, y, z, left);
          } else if (right !== null && left === null) {
            this.set(x, y, z, right);
          }
        }
      }
    }
  }

  public isLayerEmpty(y: number): boolean {
    if (y < 0 || y >= this.sizeY) {
      return true;
    }
    for (let z = 0; z < this.sizeZ; z++) {
      for (let x = 0; x < this.sizeX; x++) {
        if ((this.voxels[this.index(x, y, z)] ?? 0) !== 0) {
          return false;
        }
      }
    }
    return true;
  }

  public forEachVoxel(cb: (x: number, y: number, z: number, color: number) => void): void {
    for (let y = 0; y < this.sizeY; y++) {
      for (let z = 0; z < this.sizeZ; z++) {
        for (let x = 0; x < this.sizeX; x++) {
          const raw = this.voxels[this.index(x, y, z)] ?? 0;
          if ((raw & OCCUPIED_BIT) !== 0) {
            cb(x, y, z, raw & 0xffffff);
          }
        }
      }
    }
  }
}

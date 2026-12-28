import * as THREE from 'three';
import { hashTile } from './BoardPaperComposer';
import {
  applyVertexCreviceAO,
  ensurePaperGeometryAO,
  type CardstockDisposableBucket,
  type CardstockMaterialLibrary
} from './CardstockMaterial';
import { mergeStaticMeshesInGroup } from './geometryBatch';
import type { PaperPrintMotif } from './PaperPrintAtlas';
import {
  HEX_DIR_ANGLES_RAD,
  HEX_RADIUS,
  HEX_RIVER_DROP,
  HEX_ROAD_RISE,
  HEX_ROW_SPACING,
  HEX_SLAB_HEIGHT,
  getBoardWorldBounds,
  getHexNeighborCoords,
  getPointyHexVertices2D,
  hexToWorld,
  sampleMildBookArchY
} from './hexGeometry';
import { BIOME_DESK_WASHES, PAPER_PALETTE, type BiomeDeskId } from './palette';
import type { Coord, FactionId, TerrainId } from '../core/types';

export interface HexBoardTileInput {
  readonly gx: number;
  readonly gy: number;
  readonly terrain: TerrainId;
  readonly ownerFaction?: FactionId | 'neutral' | null;
}

export interface HexAuraInput {
  readonly coord: Coord;
  readonly colorHex: string;
}

export interface RailTrackVisualSpec {
  readonly railRow: number;
  readonly stationX: number;
  readonly endX: number;
}

export interface HexBoardOverlayInput {
  readonly reachableCoords: ReadonlyArray<Coord>;
  readonly attackableCoords: ReadonlyArray<Coord>;
  readonly zocCoords: ReadonlyArray<Coord>;
  readonly pathCoords: ReadonlyArray<Coord>;
  readonly auraHexes?: ReadonlyArray<HexAuraInput>;
  readonly fogCoords?: ReadonlyArray<Coord>;
  readonly visionRingCoords?: ReadonlyArray<Coord>;
  readonly visionPreviewFogCoords?: ReadonlyArray<Coord>;
  readonly telegraphCoords?: ReadonlyArray<Coord>;
  readonly dangerCoords?: ReadonlyArray<Coord>;
}

export interface RiverRippleAnimItem {
  readonly kind: 'ripple_glide';
  readonly group: THREE.Group;
  readonly anchorX: number;
  readonly anchorZ: number;
  readonly spreadHalfW: number;
  readonly flowDirX: number;
  readonly flowDirZ: number;
  readonly travelSpan: number;
  readonly speedHz: number;
  readonly phaseOffset: number;
  readonly instIndex?: number;
  readonly ripInst?: THREE.InstancedMesh;
  readonly crestInst?: THREE.InstancedMesh;
}

export interface RiverShoreLapAnimItem {
  readonly kind: 'shore_lap';
  readonly mesh: THREE.Mesh;
  readonly baseX: number;
  readonly baseY: number;
  readonly baseZ: number;
  readonly normalX: number;
  readonly normalZ: number;
  readonly amplitude: number;
  readonly speedRad: number;
  readonly phase: number;
  readonly breatheScaleZ: number;
  readonly instIndex?: number;
  readonly instMesh?: THREE.InstancedMesh;
}

export type RiverAnimatedItem = RiverRippleAnimItem | RiverShoreLapAnimItem;

export interface HexBoardBuildResult {
  readonly boardGroup: THREE.Group;
  readonly overlayGroup: THREE.Group;
  readonly riverSurfaceY: number;
  readonly riverAnimItems: readonly RiverAnimatedItem[];
}

const _sharedDirtyRiverInsts = new Set<THREE.InstancedMesh>();

/**
 * 驱动水彩河道双 V 波纹顺流滑移与扇贝白沫/深水线微幅呼吸（零每帧几何与集合分配，保持纸艺干净边界）。
 */
export function updateRiverAnimItems(
  items: readonly RiverAnimatedItem[],
  timeSec: number
): void {
  if (items.length === 0) {
    return;
  }
  _sharedDirtyRiverInsts.clear();
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    if (item.kind === 'ripple_glide') {
      const t = (((timeSec * item.speedHz + item.phaseOffset) % 1) + 1) % 1;
      const dist = (t - 0.5) * item.travelSpan;
      const wx = item.anchorX + item.flowDirX * dist;
      const wz = item.anchorZ + item.flowDirZ * dist;
      const wy = sampleMildBookArchY(wx, item.spreadHalfW) + HEX_RIVER_DROP;
      const env = Math.sin(t * Math.PI);
      const scaleXZ = 0.34 + 0.66 * env;
      item.group.position.set(wx, wy, wz);
      item.group.scale.set(scaleXZ, 1, scaleXZ);
      if (item.instIndex !== undefined && (item.ripInst || item.crestInst)) {
        item.group.updateMatrix();
        if (item.ripInst) {
          item.ripInst.setMatrixAt(item.instIndex, item.group.matrix);
          _sharedDirtyRiverInsts.add(item.ripInst);
        }
        if (item.crestInst) {
          item.crestInst.setMatrixAt(item.instIndex, item.group.matrix);
          _sharedDirtyRiverInsts.add(item.crestInst);
        }
      }
    } else {
      const wave = Math.sin(timeSec * item.speedRad + item.phase);
      const shift = wave * item.amplitude;
      item.mesh.position.set(
        item.baseX - item.normalX * shift,
        item.baseY,
        item.baseZ - item.normalZ * shift
      );
      item.mesh.scale.set(1, 1, 1 + wave * item.breatheScaleZ);
      if (item.instMesh && item.instIndex !== undefined) {
        item.mesh.updateMatrix();
        item.instMesh.setMatrixAt(item.instIndex, item.mesh.matrix);
        _sharedDirtyRiverInsts.add(item.instMesh);
      }
    }
  }
  for (const inst of _sharedDirtyRiverInsts) {
    inst.instanceMatrix.needsUpdate = true;
  }
  _sharedDirtyRiverInsts.clear();
}

export const HEX_BRIDGE_ARCH_CROWN = 0.21;
const SLAB_TOP_BEVEL_OFFSET = 0.018;
const SLAB_TOTAL_H = HEX_SLAB_HEIGHT + SLAB_TOP_BEVEL_OFFSET;

/**
 * 识别六角棋盘上的跨河桥梁（含 drawbridge `D` 与被非邻边河道夹住的固定公路桥 `#`）。
 */
export function isHexBridgeTile(
  gx: number,
  gy: number,
  cols: number,
  rows: number,
  getTerrain: (x: number, y: number) => TerrainId | undefined
): boolean {
  const terrain = getTerrain(gx, gy);
  if (terrain === 'drawbridge') {
    return true;
  }
  if (terrain !== 'road') {
    return false;
  }
  const neighbors = getHexNeighborCoords(gx, gy, cols, rows);
  const riverDirs = neighbors
    .filter((n) => getTerrain(n.x, n.y) === 'river')
    .map((n) => n.dir);
  if (riverDirs.length < 2) {
    return false;
  }
  const isOdd = (gy & 1) !== 0;
  for (let i = 0; i < riverDirs.length; i++) {
    for (let j = i + 1; j < riverDirs.length; j++) {
      const a = riverDirs[i]!;
      const b = riverDirs[j]!;
      const diff = Math.abs(a - b);
      const minDiff = Math.min(diff, 6 - diff);
      if (minDiff === 3) {
        return true;
      }
      if (minDiff === 2) {
        const midDir = diff === 2 ? (a + b) / 2 : (((Math.max(a, b) + 1) % 6));
        const oppDir = (midDir + 3) % 6;
        const midN = neighbors.find((n) => n.dir === midDir);
        const oppN = neighbors.find((n) => n.dir === oppDir);
        const midIsRoad = Boolean(midN && getTerrain(midN.x, midN.y) === 'road');
        const oppIsRoad = Boolean(oppN && getTerrain(oppN.x, oppN.y) === 'road');
        // 垂直河道双侧锯齿交界（如 NW+SW 夹 W，或 NE+SE 夹 E）时，只将居河轴正位一侧标为固定桥，避免河岸引路重复变桥
        if (midIsRoad && oppIsRoad) {
          if (isOdd && midDir === 3) return true;
          if (!isOdd && midDir === 0) return true;
        }
      }
    }
  }
  return false;
}

function applyPlanarTileUVs<T extends THREE.BufferGeometry>(geo: T, scale = 0.58): T {
  const pos = geo.getAttribute('position');
  if (!pos) return geo;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvs[i * 2] = pos.getX(i) * scale + 0.5;
    uvs[i * 2 + 1] = pos.getZ(i) * scale + 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

function applyBoxTileUVs<T extends THREE.BufferGeometry>(geo: T, scale = 1.15): T {
  const pos = geo.getAttribute('position');
  if (!pos) return geo;
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  const norm = geo.getAttribute('normal');
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = norm ? Math.abs(norm.getX(i)) : 1;
    const ny = norm ? Math.abs(norm.getY(i)) : 0;
    const nz = norm ? Math.abs(norm.getZ(i)) : 0;
    if (ny >= nx && ny >= nz) {
      uvs[i * 2] = x * scale + 0.5;
      uvs[i * 2 + 1] = z * scale + 0.5;
    } else if (nx >= nz) {
      uvs[i * 2] = z * scale + 0.5;
      uvs[i * 2 + 1] = y * scale + 0.5;
    } else {
      uvs[i * 2] = x * scale + 0.5;
      uvs[i * 2 + 1] = y * scale + 0.5;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

export function buildBeveledHexTileGeometry(
  outerRadius = 0.974 * HEX_RADIUS,
  height = HEX_SLAB_HEIGHT
): THREE.ExtrudeGeometry {
  const verts = getPointyHexVertices2D(outerRadius);
  const shape = new THREE.Shape();
  verts.forEach(([vx, vz], idx) => {
    if (idx === 0) shape.moveTo(vx, -vz);
    else shape.lineTo(vx, -vz);
  });
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.011,
    bevelSegments: 2,
    curveSegments: 1
  });
  geo.rotateX(-Math.PI * 0.5);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  geo.computeVertexNormals();
  applyPlanarTileUVs(geo, 0.58);
  return applyVertexCreviceAO(geo, {
    bottomY: 0,
    topY: height + 0.018,
    minAo: 0.78,
    concaveBias: 0.07
  });
}

export function createAshDeskDataTexture(
  bucket: CardstockDisposableBucket,
  size = 512,
  biomeId: BiomeDeskId = 'default'
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const wash = BIOME_DESK_WASHES[biomeId] ?? BIOME_DESK_WASHES.default;
  const cLight = new THREE.Color(wash.deskLight);
  const cBase = new THREE.Color(wash.deskBase);
  const cDeep = new THREE.Color(wash.deskDeep);
  const cGrain = new THREE.Color(wash.deskGrain);
  const tmp = new THREE.Color();

  if (wash.washStyle === 'watercolor_mat') {
    // 手绘水彩卡纸/亚麻桌垫：多层低频水彩晕染 + 细亚麻十字织纹 + 暖色纸浆微粒（全确定性、零纯黑）
    const biomeSeed =
      biomeId === 'verdant'
        ? 11
        : biomeId === 'azure'
          ? 23
          : biomeId === 'amber'
            ? 37
            : biomeId === 'crimson'
              ? 53
              : 71;
    for (let y = 0; y < size; y++) {
      const v = (y / size) * Math.PI * 2;
      const weft = Math.sin((y / size) * Math.PI * 64) * 0.018;
      for (let x = 0; x < size; x++) {
        const u = (x / size) * Math.PI * 2;
        const warp = Math.sin((x / size) * Math.PI * 64) * 0.016;
        // 无缝周期水彩晕染云团
        const wash1 = 0.5 + 0.5 * Math.sin(u + Math.cos(v + biomeSeed * 0.13) * 0.9);
        const wash2 = 0.5 + 0.5 * Math.cos(v * 2 - u + biomeSeed * 0.27);
        const bloom = 0.5 + 0.5 * Math.sin(u * 2 + v * 3 + Math.sin(u - v) * 0.7);
        // 水彩干边微晕环（低对比度柔和层次）
        const edgeBand = Math.abs(wash1 - 0.52) < 0.08 ? (1 - Math.abs(wash1 - 0.52) / 0.08) * 0.10 : 0;

        const toneT = Math.max(
          0,
          Math.min(1, 0.28 + wash1 * 0.34 + wash2 * 0.18 + bloom * 0.14 + warp + weft)
        );
        if (toneT < 0.5) {
          tmp.copy(cLight).lerp(cBase, toneT * 2);
        } else {
          tmp.copy(cBase).lerp(cDeep, (toneT - 0.5) * 2);
        }
        if (edgeBand > 0) {
          tmp.lerp(cDeep, edgeBand);
        }
        const fleck = hashTile(Math.floor(x / 3) % 128, Math.floor(y / 3) % 128, biomeSeed + 41);
        if (fleck < 0.08) {
          tmp.lerp(cGrain, (0.08 - fleck) * 2.1);
        } else if (fleck > 0.95) {
          tmp.lerp(cLight, (fleck - 0.95) * 2.2);
        }
        tmp.convertLinearToSRGB();

        const fine = (hashTile(x, y, biomeSeed + 59) - 0.5) * 0.016;
        const idx = (y * size + x) * 4;
        data[idx] = Math.max(18, Math.min(255, Math.round((tmp.r + fine) * 255)));
        data[idx + 1] = Math.max(16, Math.min(255, Math.round((tmp.g + fine) * 255)));
        data[idx + 2] = Math.max(14, Math.min(255, Math.round((tmp.b + fine) * 255)));
        data[idx + 3] = 255;
      }
    }
  } else {
    // 细直低调暖烤橡木 6 拼板桌面：#B4916B -> #9F7C57 -> #8B6947 + 细微 #725437 木导管与板缝
    const plankCount = 6;
    const plankH = size / plankCount;

    for (let y = 0; y < size; y++) {
      const plankIdx = Math.min(plankCount - 1, Math.floor(y / plankH));
      const localY = (y % plankH) / plankH;
      const pPhase = hashTile(plankIdx, 7, 19) * Math.PI * 2;
      const pTone = (hashTile(plankIdx, 13, 29) - 0.5) * 0.11;
      const edgeDist = Math.min(localY, 1 - localY) * plankH;
      const seamBlend = edgeDist < 1.2 ? (1 - edgeDist / 1.2) * 0.18 : 0;

      for (let x = 0; x < size; x++) {
        const u = (x / size) * Math.PI * 2;
        const archWarp = Math.sin(u + pPhase) * 0.42 + Math.sin(u * 2 - pPhase * 0.6) * 0.16;
        const ringCoord = (localY - 0.5) * 68.0 + archWarp;
        const ringRaw = 0.5 + 0.5 * Math.sin(ringCoord);
        const ring = Math.pow(ringRaw, 1.8);
        const secondaryBand = 0.5 + 0.5 * Math.sin(ringCoord * 0.35 + u);

        const toneT = Math.max(0, Math.min(1, 0.42 + ring * 0.18 + secondaryBand * 0.08 + pTone));
        if (toneT < 0.5) {
          tmp.copy(cLight).lerp(cBase, toneT * 2);
        } else {
          tmp.copy(cBase).lerp(cDeep, (toneT - 0.5) * 2);
        }
        if (seamBlend > 0) {
          tmp.lerp(cGrain, seamBlend);
        }
        const pore = (hashTile(Math.floor(x / 10) % 64, y, 83) - 0.5) * 0.09;
        if (pore < -0.015) {
          tmp.lerp(cGrain, Math.min(0.16, -pore * 1.4));
        }
        tmp.convertLinearToSRGB();

        const fine = (hashTile(x, y, 59) - 0.5) * 0.012;
        const idx = (y * size + x) * 4;
        data[idx] = Math.max(0, Math.min(255, Math.round((tmp.r + fine) * 255)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round((tmp.g + fine) * 255)));
        data[idx + 2] = Math.max(0, Math.min(255, Math.round((tmp.b + fine) * 255)));
        data[idx + 3] = 255;
      }
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  bucket.textures.push(tex);
  return tex;
}

function addPaperMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  bucket: CardstockDisposableBucket,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  ensurePaperGeometryAO(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  bucket.geometries.push(geo);
  return mesh;
}

function tileSurfaceColor(terrain: TerrainId, gx: number, gy: number): string {
  const n = hashTile(gx, gy, 43);
  switch (terrain) {
    case 'mud':
      return PAPER_PALETTE.mud;
    case 'mountain':
      return PAPER_PALETTE.slateTile;
    case 'forest':
      return PAPER_PALETTE.forestTile;
    case 'city':
    case 'factory':
    case 'airport':
    case 'hq':
    case 'com_tower':
      return PAPER_PALETTE.ivory;
    default:
      return n > 0.65 ? PAPER_PALETTE.ivory : n < 0.25 ? PAPER_PALETTE.creamAlt : PAPER_PALETTE.cream;
  }
}

function tileSurfaceMotif(terrain: TerrainId): PaperPrintMotif {
  switch (terrain) {
    case 'forest':
      return 'forest_boughs';
    case 'mountain':
      return 'mountain_strata';
    case 'mud':
      return 'mud_marsh';
    case 'factory':
    case 'airport':
    case 'pipe_wall':
    case 'pipe_seam':
      return 'factory_plate';
    case 'city':
    case 'hq':
    case 'com_tower':
      return 'wall_facade';
    default:
      return 'plain_meadow';
  }
}

function isBuildingRoadTarget(terrain: TerrainId): boolean {
  return (
    terrain === 'factory' ||
    terrain === 'hq' ||
    terrain === 'city' ||
    terrain === 'airport' ||
    terrain === 'com_tower'
  );
}

function isPrimaryBuildingRoadNeighbor(
  roadGx: number,
  roadGy: number,
  bldgGx: number,
  bldgGy: number,
  cols: number,
  rows: number,
  tileMap: ReadonlyMap<string, HexBoardTileInput>
): boolean {
  const bNeighbors = getHexNeighborCoords(bldgGx, bldgGy, cols, rows);
  const bxW = bldgGx + ((bldgGy & 1) !== 0 ? 0.5 : 0);
  let bestKey = '';
  let bestScore = Infinity;
  for (const bn of bNeighbors) {
    const bt = tileMap.get(`${bn.x},${bn.y}`);
    if (!bt || bt.terrain !== 'road') continue;
    const rwx = bn.x + ((bn.y & 1) !== 0 ? 0.5 : 0);
    const score = Math.abs(rwx - bxW) * 10 + bn.y;
    if (score < bestScore) {
      bestScore = score;
      bestKey = `${bn.x},${bn.y}`;
    }
  }
  return bestKey === `${roadGx},${roadGy}`;
}

function getConnectedRoadAngles(
  gx: number,
  gy: number,
  cols: number,
  rows: number,
  tileMap: ReadonlyMap<string, HexBoardTileInput>
): number[] {
  const neighbors = getHexNeighborCoords(gx, gy, cols, rows);
  const angles: number[] = [];
  for (const n of neighbors) {
    const nt = tileMap.get(`${n.x},${n.y}`);
    if (!nt) continue;
    if (nt.terrain === 'road' || nt.terrain === 'drawbridge') {
      angles.push(HEX_DIR_ANGLES_RAD[n.dir]!);
    } else if (
      isBuildingRoadTarget(nt.terrain) &&
      isPrimaryBuildingRoadNeighbor(gx, gy, n.x, n.y, cols, rows, tileMap)
    ) {
      angles.push(HEX_DIR_ANGLES_RAD[n.dir]!);
    }
  }
  return angles;
}

function conformGeometryToBookArch(
  geo: THREE.BufferGeometry,
  centerWx: number,
  baseArchY: number,
  spreadHalfW: number,
  localOffsetX = 0,
  rotY = 0,
  minDy = -Infinity
): void {
  const pos = geo.getAttribute('position');
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const worldX = centerWx + localOffsetX + lx * cosR + lz * sinR;
    const dy = Math.max(minDy, sampleMildBookArchY(worldX, spreadHalfW) - baseArchY);
    pos.setY(i, pos.getY(i) + dy);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

export const BOARD_LANTERN_POOL_SIZE = 3;
export const BOARD_LANTERN_DISTANCE = 2.8;
export const BOARD_LANTERN_DECAY = 1.6;

export interface BoardLanternAnchor {
  readonly gx: number;
  readonly gy: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly priority: number;
}

function lanternBuildingPriority(terrain: TerrainId): number {
  switch (terrain) {
    case 'hq':
      return 3;
    case 'city':
      return 2;
    case 'factory':
    case 'airport':
    case 'com_tower':
      return 1;
    default:
      return 0;
  }
}

/**
 * 确定性挑选最多 3 处棋盘暖灯锚点（优先 HQ -> 城市 -> 工厂/空港，兼顾空间分散覆盖）。
 * 供 CardstockMaterialLibrary.updateLanternAnchors 零 PointLight 着色器短程暖灯池使用。
 */
export function selectBoardLanternAnchors(
  cols: number,
  rows: number,
  tiles: ReadonlyArray<HexBoardTileInput>,
  maxCount = BOARD_LANTERN_POOL_SIZE
): readonly BoardLanternAnchor[] {
  const spreadHalfW = getBoardWorldBounds(cols, rows).width * 0.5 + 0.48;
  const candidates: BoardLanternAnchor[] = [];

  for (const t of tiles) {
    const priority = lanternBuildingPriority(t.terrain);
    if (priority <= 0) continue;
    const { wx, wz } = hexToWorld(t.gx, t.gy, cols, rows);
    const archY = sampleMildBookArchY(wx, spreadHalfW);
    candidates.push({
      gx: t.gx,
      gy: t.gy,
      x: wx,
      y: archY + HEX_SLAB_HEIGHT + 0.018 + 0.42,
      z: wz + 0.18,
      priority
    });
  }

  candidates.sort((a, b) => b.priority - a.priority || a.gy - b.gy || a.gx - b.gx);
  if (candidates.length <= maxCount) {
    return candidates;
  }

  const chosen: BoardLanternAnchor[] = [];
  const remaining = [...candidates];
  chosen.push(remaining.shift()!);

  while (chosen.length < maxCount && remaining.length > 0) {
    let bestIdx = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const c = remaining[i]!;
      let minDist = Infinity;
      for (const prev of chosen) {
        const d = Math.hypot(c.x - prev.x, c.z - prev.z);
        if (d < minDist) minDist = d;
      }
      const score = c.priority * 4.0 + Math.min(8.0, minDist);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    chosen.push(remaining.splice(bestIdx, 1)[0]!);
  }

  return chosen;
}

function buildCardstockFlowerGeometry(bucket: CardstockDisposableBucket): THREE.BufferGeometry {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial();
  const petalA = new THREE.BoxGeometry(0.056, 0.011, 0.022);
  const petalB = new THREE.BoxGeometry(0.022, 0.011, 0.056);
  const crown = new THREE.BoxGeometry(0.026, 0.016, 0.026);

  const m1 = new THREE.Mesh(petalA, mat);
  m1.position.set(0, 0.014, 0);
  m1.rotation.z = 0.14;
  const m2 = new THREE.Mesh(petalB, mat);
  m2.position.set(0, 0.016, 0);
  m2.rotation.x = -0.14;
  const m3 = new THREE.Mesh(crown, mat);
  m3.position.set(0, 0.021, 0);
  m3.rotation.y = Math.PI * 0.25;
  g.add(m1, m2, m3);

  const tmpBucket: CardstockDisposableBucket = { geometries: [], materials: [], textures: [] };
  mergeStaticMeshesInGroup(g, tmpBucket);
  petalA.dispose();
  petalB.dispose();
  crown.dispose();
  mat.dispose();

  const merged = (g.children[0] as THREE.Mesh).geometry;
  applyVertexCreviceAO(merged, { bottomY: 0, topY: 0.032, minAo: 0.80, concaveBias: 0.04 });
  bucket.geometries.push(merged);
  return merged;
}

function buildRippleChevronGeometry(
  w: number,
  h: number,
  d: number,
  offsetX: number,
  offsetY: number,
  offsetZ: number,
  bucket: CardstockDisposableBucket,
  withPaperAo: boolean
): THREE.BufferGeometry {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial();
  const baseGeo = new THREE.BoxGeometry(w, h, d);
  if (withPaperAo) {
    ensurePaperGeometryAO(baseGeo);
  }
  for (const armSign of [-1, 1] as const) {
    const m = new THREE.Mesh(baseGeo, mat);
    m.position.set(armSign * offsetX, offsetY, offsetZ);
    m.rotation.y = armSign * 0.48;
    g.add(m);
  }
  const tmpBucket: CardstockDisposableBucket = { geometries: [], materials: [], textures: [] };
  mergeStaticMeshesInGroup(g, tmpBucket);
  baseGeo.dispose();
  mat.dispose();
  const merged = (g.children[0] as THREE.Mesh).geometry;
  if (withPaperAo) {
    ensurePaperGeometryAO(merged);
  }
  bucket.geometries.push(merged);
  return merged;
}

function buildScallopedFoamStripGeometry(
  width = 0.57,
  baseDepth = 0.044,
  thickness = 0.003
): THREE.BufferGeometry {
  const halfW = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, -0.022);
  shape.lineTo(halfW, -0.022);
  const segs = 20;
  for (let i = segs; i >= 0; i--) {
    const t = i / segs;
    const x = -halfW + t * width;
    const scallop = 0.013 * (1 - Math.cos(t * Math.PI * 8));
    shape.lineTo(x, baseDepth - 0.028 + scallop);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 4 });
  geo.rotateX(-Math.PI * 0.5);
  return geo;
}

function buildSmoothHexRoadRibbon(
  anglesRad: readonly number[],
  halfWidth: number,
  height: number,
  stopDist = 0
): THREE.BufferGeometry {
  const L = 0.528;
  const shape = new THREE.Shape();

  if (anglesRad.length === 0) {
    shape.absarc(0, 0, halfWidth, 0, Math.PI * 2, false);
  } else if (anglesRad.length === 1) {
    const phi = anglesRad[0]! - Math.PI * 0.5;
    const fx = Math.cos(phi);
    const fy = Math.sin(phi);
    const lx = -fy;
    const ly = fx;
    const rx = fy;
    const ry = -fx;
    shape.moveTo(fx * L + rx * halfWidth, fy * L + ry * halfWidth);
    shape.lineTo(fx * L + lx * halfWidth, fy * L + ly * halfWidth);
    shape.lineTo(fx * stopDist + lx * halfWidth, fy * stopDist + ly * halfWidth);
    shape.absarc(fx * stopDist, fy * stopDist, halfWidth, phi + Math.PI * 0.5, phi + Math.PI * 1.5, false);
    shape.lineTo(fx * L + rx * halfWidth, fy * L + ry * halfWidth);
    shape.closePath();
  } else if (anglesRad.length === 2) {
    const phi0 = anglesRad[0]! - Math.PI * 0.5;
    const phi1 = anglesRad[1]! - Math.PI * 0.5;
    let dPhi = Math.abs(phi1 - phi0);
    if (dPhi > Math.PI) dPhi = Math.PI * 2 - dPhi;

    if (dPhi >= (110 * Math.PI) / 180) {
      const p0x = Math.cos(phi0) * L;
      const p0y = Math.sin(phi0) * L;
      const p2x = Math.cos(phi1) * L;
      const p2y = Math.sin(phi1) * L;
      const steps = 20;
      const leftPts: Array<[number, number]> = [];
      const rightPts: Array<[number, number]> = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const mt = 1 - t;
        const cx = mt * mt * p0x + t * t * p2x;
        const cy = mt * mt * p0y + t * t * p2y;
        const tx = 2 * mt * -p0x + 2 * t * p2x;
        const ty = 2 * mt * -p0y + 2 * t * p2y;
        const len = Math.max(1e-5, Math.hypot(tx, ty));
        const nx = -ty / len;
        const ny = tx / len;
        leftPts.push([cx + nx * halfWidth, cy + ny * halfWidth]);
        rightPts.push([cx - nx * halfWidth, cy - ny * halfWidth]);
      }
      shape.moveTo(leftPts[0]![0], leftPts[0]![1]);
      for (let i = 1; i <= steps; i++) {
        shape.lineTo(leftPts[i]![0], leftPts[i]![1]);
      }
      for (let i = steps; i >= 0; i--) {
        shape.lineTo(rightPts[i]![0], rightPts[i]![1]);
      }
      shape.closePath();
    } else {
      return buildMultiSpokeRoadRibbon(anglesRad, halfWidth, height);
    }
  } else {
    return buildMultiSpokeRoadRibbon(anglesRad, halfWidth, height);
  }

  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 16 });
  geo.rotateX(-Math.PI * 0.5);
  geo.computeVertexNormals();
  applyPlanarTileUVs(geo, 0.72);
  return applyVertexCreviceAO(geo, { bottomY: 0, topY: height, minAo: 0.88, concaveBias: 0.04 });
}

function buildMultiSpokeRoadRibbon(
  anglesRad: readonly number[],
  halfWidth: number,
  height: number
): THREE.BufferGeometry {
  const L = 0.528;
  const spokes = [...anglesRad]
    .map((a) => {
      let phi = a - Math.PI * 0.5;
      while (phi <= -Math.PI) phi += Math.PI * 2;
      while (phi > Math.PI) phi -= Math.PI * 2;
      const fx = Math.cos(phi);
      const fy = Math.sin(phi);
      return { phi, fx, fy, lx: -fy, ly: fx, rx: fy, ry: -fx };
    })
    .sort((a, b) => a.phi - b.phi);

  const shape = new THREE.Shape();
  const s0 = spokes[0]!;
  shape.moveTo(s0.fx * L + s0.rx * halfWidth, s0.fy * L + s0.ry * halfWidth);

  for (let i = 0; i < spokes.length; i++) {
    const cur = spokes[i]!;
    const nxt = spokes[(i + 1) % spokes.length]!;
    let dPhi = nxt.phi - cur.phi;
    if (dPhi <= 0) dPhi += Math.PI * 2;

    shape.lineTo(cur.fx * L + cur.lx * halfWidth, cur.fy * L + cur.ly * halfWidth);

    if (Math.abs(dPhi - Math.PI) < 0.08) {
      shape.lineTo(nxt.fx * L + nxt.rx * halfWidth, nxt.fy * L + nxt.ry * halfWidth);
    } else if (dPhi > Math.PI + 0.08) {
      const startArc = cur.phi + Math.PI * 0.5;
      const endArc = startArc + (dPhi - Math.PI);
      shape.lineTo(cur.lx * halfWidth, cur.ly * halfWidth);
      shape.absarc(0, 0, halfWidth, startArc, endArc, false);
      shape.lineTo(nxt.fx * L + nxt.rx * halfWidth, nxt.fy * L + nxt.ry * halfWidth);
    } else {
      const sInt = halfWidth / Math.tan(dPhi * 0.5);
      const ix = cur.fx * sInt + cur.lx * halfWidth;
      const iy = cur.fy * sInt + cur.ly * halfWidth;
      const filletLen = Math.min(0.25, Math.max(0.05, 0.46 - sInt));
      const sTan = Math.min(L - 0.01, sInt + filletLen);
      shape.lineTo(cur.fx * sTan + cur.lx * halfWidth, cur.fy * sTan + cur.ly * halfWidth);
      shape.quadraticCurveTo(
        ix,
        iy,
        nxt.fx * sTan + nxt.rx * halfWidth,
        nxt.fy * sTan + nxt.ry * halfWidth
      );
      shape.lineTo(nxt.fx * L + nxt.rx * halfWidth, nxt.fy * L + nxt.ry * halfWidth);
    }
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 16 });
  geo.rotateX(-Math.PI * 0.5);
  geo.computeVertexNormals();
  applyPlanarTileUVs(geo, 0.72);
  return applyVertexCreviceAO(geo, { bottomY: 0, topY: height, minAo: 0.88, concaveBias: 0.04 });
}

function buildFlatHexGeometry(radius: number): THREE.BufferGeometry {
  const verts = getPointyHexVertices2D(radius);
  const pos: number[] = [];
  const idx: number[] = [];
  pos.push(0, 0, 0);
  for (const [vx, vz] of verts) {
    pos.push(vx, 0, vz);
  }
  for (let i = 0; i < 6; i++) {
    const next = (i + 1) % 6;
    idx.push(0, 1 + next, 1 + i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  applyPlanarTileUVs(geo, 0.58);
  return applyVertexCreviceAO(geo, { bottomY: 0, topY: 0.01, minAo: 0.96 });
}

function buildHexArchBridge(
  parent: THREE.Object3D,
  wx: number,
  wy: number,
  wz: number,
  rotY: number,
  isFixedIronBridge: boolean,
  mats: CardstockMaterialLibrary,
  bucket: CardstockDisposableBucket
): void {
  const g = new THREE.Group();
  g.position.set(wx, wy, wz);
  g.rotation.y = rotY;
  parent.add(g);

  const railMat = mats.paper(isFixedIronBridge ? PAPER_PALETTE.slateLight : PAPER_PALETTE.ivory, {
    roughness: 0.9,
    motif: isFixedIronBridge ? 'factory_plate' : 'wall_facade',
    edgeStrength: 0.20,
    translucency: isFixedIronBridge ? 0 : 0.20
  });
  const kraftMat = mats.paper(isFixedIronBridge ? PAPER_PALETTE.slateBase : PAPER_PALETTE.kraft, {
    roughness: 0.92,
    motif: isFixedIronBridge ? 'factory_plate' : 'road_cobble',
    edgeStrength: 0.20
  });
  const span = 1.18;
  const steps = 14;

  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps - 0.5;
    const tNext = (i + 1.5) / steps - 0.5;
    const z0 = t * span;
    const y0 = Math.cos(t * Math.PI) * HEX_BRIDGE_ARCH_CROWN;
    const slope = Math.atan2(Math.cos(tNext * Math.PI) * HEX_BRIDGE_ARCH_CROWN - y0, span / steps);
    const plank = addPaperMesh(
      g,
      new THREE.BoxGeometry(0.40, 0.028, span / steps + 0.02),
      kraftMat,
      bucket,
      true,
      true
    );
    plank.position.set(0, y0, z0);
    plank.rotation.x = -slope;
    plank.userData.hexKind = 'bridge';
  }

  const railShape = new THREE.Shape();
  railShape.moveTo(-span * 0.5, 0.01);
  railShape.quadraticCurveTo(0, 0.39, span * 0.5, 0.01);
  railShape.lineTo(span * 0.5, 0.16);
  railShape.quadraticCurveTo(0, 0.53, -span * 0.5, 0.16);
  railShape.closePath();

  const railGeo = applyVertexCreviceAO(
    new THREE.ExtrudeGeometry(railShape, { depth: 0.028, bevelEnabled: false, curveSegments: 14 }),
    { minAo: 0.84 }
  );
  railGeo.rotateY(Math.PI * 0.5);
  railGeo.computeVertexNormals();
  applyBoxTileUVs(railGeo, 1.15);
  bucket.geometries.push(railGeo);

  for (const rx of [-0.21, 0.182]) {
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.castShadow = true;
    rail.receiveShadow = true;
    rail.position.set(rx, -0.01, 0);
    rail.userData.hexKind = 'bridge';
    g.add(rail);
  }

  for (let p = -2; p <= 2; p++) {
    const pz = p * 0.2;
    const py = Math.cos((pz / span) * Math.PI) * HEX_BRIDGE_ARCH_CROWN + 0.11;
    for (const rx of [-0.196, 0.196]) {
      const post = addPaperMesh(g, new THREE.BoxGeometry(0.032, 0.15, 0.032), railMat, bucket);
      post.position.set(rx, py, pz);
      post.userData.hexKind = 'bridge';
    }
  }
}

function build3dStationeryProps(
  stageGroup: THREE.Group,
  spreadHalfW: number,
  spreadHalfD: number,
  mats: CardstockMaterialLibrary,
  bucket: CardstockDisposableBucket
): void {
  const kraft = mats.paper(PAPER_PALETTE.kraft, { roughness: 0.92 });
  const cream = mats.paper(PAPER_PALETTE.cream, { roughness: 0.93 });
  const ivory = mats.paper(PAPER_PALETTE.ivory, { roughness: 0.9 });
  const gridLine = mats.paper(PAPER_PALETTE.inkSoft, { roughness: 0.95 });
  const wire = mats.metalWire();

  const addHangTag = (x: number, z: number, rotY: number): void => {
    const g = new THREE.Group();
    g.position.set(x, -0.228, z);
    g.rotation.y = rotY;
    stageGroup.add(g);

    const shape = new THREE.Shape();
    shape.moveTo(-0.46, -0.34);
    shape.lineTo(0.28, -0.34);
    shape.lineTo(0.46, -0.18);
    shape.lineTo(0.46, 0.18);
    shape.lineTo(0.28, 0.34);
    shape.lineTo(-0.46, 0.34);
    shape.closePath();

    const tagGeo = applyVertexCreviceAO(
      new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: false }),
      { minAo: 0.85 }
    );
    tagGeo.rotateX(-Math.PI * 0.5);
    addPaperMesh(g, tagGeo, kraft, bucket, true, true);

    const ringGeo = new THREE.TorusGeometry(0.11, 0.012, 8, 18, Math.PI * 1.45);
    const ring = new THREE.Mesh(ringGeo, wire);
    ring.rotation.x = -Math.PI * 0.5;
    ring.rotation.z = 0.5;
    ring.position.set(0.39, 0.015, 0);
    ring.castShadow = true;
    g.add(ring);
    bucket.geometries.push(ringGeo);
  };

  addHangTag(-(spreadHalfW + 0.98), -(spreadHalfD - 0.55), -0.42);
  addHangTag(-(spreadHalfW + 1.52), -(spreadHalfD - 1.45), -0.38);

  // 左下白色拍立得空相框 + 金属回形针
  const polaroid = new THREE.Group();
  polaroid.position.set(-(spreadHalfW + 1.08), -0.224, spreadHalfD - 0.82);
  polaroid.rotation.y = 0.18;
  stageGroup.add(polaroid);

  addPaperMesh(polaroid, new THREE.BoxGeometry(1.18, 0.022, 1.42), ivory, bucket);
  const innerWindow = addPaperMesh(
    polaroid,
    new THREE.BoxGeometry(0.96, 0.008, 0.96),
    mats.paper(PAPER_PALETTE.kraft, { roughness: 0.94 }),
    bucket,
    false,
    true
  );
  innerWindow.position.set(0, 0.014, -0.12);

  const clipGeo = new THREE.TorusGeometry(0.095, 0.011, 8, 16);
  const clip = new THREE.Mesh(clipGeo, wire);
  clip.rotation.x = -Math.PI * 0.5;
  clip.scale.set(0.55, 1.5, 1);
  clip.position.set(-0.34, 0.018, -0.62);
  polaroid.add(clip);
  bucket.geometries.push(clipGeo);

  // 右上方锯齿网格和纸胶带条（浅牛皮纸格网线，避免深黑刻度条）
  const washi = new THREE.Group();
  washi.position.set(spreadHalfW - 0.25, -0.23, -(spreadHalfD + 0.55));
  washi.rotation.y = -0.12;
  stageGroup.add(washi);
  addPaperMesh(washi, new THREE.BoxGeometry(2.15, 0.014, 0.48), cream, bucket);
  for (let gx = -0.95; gx <= 0.95; gx += 0.22) {
    const line = addPaperMesh(washi, new THREE.BoxGeometry(0.008, 0.003, 0.44), kraft, bucket, false, false);
    line.position.set(gx, 0.008, 0);
  }
  for (const gz of [-0.14, 0, 0.14]) {
    const hline = addPaperMesh(washi, new THREE.BoxGeometry(2.08, 0.003, 0.008), kraft, bucket, false, false);
    hline.position.set(0, 0.008, gz);
  }
  void gridLine;
}

function buildRailTrackAndStationGroup(opts: {
  readonly railSpec: RailTrackVisualSpec;
  readonly cols: number;
  readonly rows: number;
  readonly tileMap: ReadonlyMap<string, HexBoardTileInput>;
  readonly spreadHalfW: number;
  readonly mats: CardstockMaterialLibrary;
  readonly bucket: CardstockDisposableBucket;
}): THREE.Group {
  const { railSpec, cols, rows, tileMap, spreadHalfW, mats, bucket } = opts;
  const railGroup = new THREE.Group();
  const railRow = Math.max(0, Math.min(rows - 1, railSpec.railRow));
  const minX = Math.max(0, Math.min(railSpec.stationX, railSpec.endX));
  const maxX = Math.min(cols - 1, Math.max(railSpec.stationX, railSpec.endX));
  const getTerrain = (x: number, y: number): TerrainId | undefined => tileMap.get(`${x},${y}`)?.terrain;

  const getTileRailY = (gx: number): number => {
    const clampedX = Math.max(0, Math.min(cols - 1, Math.round(gx)));
    const { wx } = hexToWorld(clampedX, railRow, cols, rows);
    const archY = sampleMildBookArchY(wx, spreadHalfW);
    const bridgeLift = isHexBridgeTile(clampedX, railRow, cols, rows, getTerrain)
      ? HEX_ROAD_RISE + HEX_BRIDGE_ARCH_CROWN + 0.012
      : HEX_ROAD_RISE + 0.005;
    return archY + SLAB_TOTAL_H + bridgeLift;
  };

  const sampleRailWorld = (fx: number): { readonly wx: number; readonly wy: number; readonly wz: number } => {
    const x0 = Math.max(0, Math.min(cols - 1, Math.floor(fx)));
    const x1 = Math.max(0, Math.min(cols - 1, Math.ceil(fx)));
    const t = fx - Math.floor(fx);
    const w0 = hexToWorld(x0, railRow, cols, rows);
    const w1 = hexToWorld(x1, railRow, cols, rows);
    const wx = w0.wx + (w1.wx - w0.wx) * t;
    const wz = w0.wz;
    const y0 = getTileRailY(x0);
    const y1 = getTileRailY(x1);
    const wy = y0 + (y1 - y0) * t;
    return { wx, wy, wz };
  };

  const sleeperMat = mats.paper(PAPER_PALETTE.bookCover, {
    roughness: 0.92,
    edgeStrength: 0.20,
    motif: 'wall_facade'
  });
  const ballastMat = mats.paper(PAPER_PALETTE.kraft, {
    roughness: 0.95,
    edgeStrength: 0.18,
    motif: 'road_cobble'
  });
  const steelMat = mats.paper(PAPER_PALETTE.slateBase, {
    roughness: 0.74,
    edgeStrength: 0.22,
    motif: 'factory_plate'
  });
  const bumperRedMat = mats.paper(PAPER_PALETTE.stampRed, {
    roughness: 0.85,
    edgeStrength: 0.20,
    motif: 'armor_plate'
  });
  const amberMat = mats.paper(PAPER_PALETTE.factions.amber[1], {
    roughness: 0.82,
    edgeStrength: 0.20,
    motif: 'factory_plate'
  });

  const markRailMesh = (mesh: THREE.Mesh, shadow = false): void => {
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    mesh.userData.hexKind = 'rail_track';
    mesh.userData.skipGtao = true;
    railGroup.add(mesh);
  };

  // 1. 碎石路基 + 枕木（合批为 2 个 InstancedMesh，避免长铁轨产生上百个独立 Draw Call）
  const ballastGeo = applyVertexCreviceAO(new THREE.BoxGeometry(0.92, 0.012, 0.42), { minAo: 0.90 });
  bucket.geometries.push(ballastGeo);
  const sleeperGeo = applyVertexCreviceAO(new THREE.BoxGeometry(0.072, 0.018, 0.38), { minAo: 0.86 });
  bucket.geometries.push(sleeperGeo);

  const trackTilesCount = Math.max(1, maxX - minX + 1);
  const ballastInst = new THREE.InstancedMesh(ballastGeo, ballastMat, trackTilesCount);
  const sleeperInst = new THREE.InstancedMesh(sleeperGeo, sleeperMat, trackTilesCount * 2);
  const dummy = new THREE.Object3D();
  let bIdx = 0;
  let sIdx = 0;
  for (let gx = minX; gx <= maxX; gx++) {
    const p = sampleRailWorld(gx);
    dummy.position.set(p.wx, p.wy + 0.004, p.wz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ballastInst.setMatrixAt(bIdx++, dummy.matrix);

    for (const sub of [-0.26, 0.26]) {
      const sp = sampleRailWorld(Math.max(minX, Math.min(maxX, gx + sub)));
      dummy.position.set(p.wx + sub, sp.wy + 0.013, p.wz);
      dummy.updateMatrix();
      sleeperInst.setMatrixAt(sIdx++, dummy.matrix);
    }
  }
  ballastInst.instanceMatrix.needsUpdate = true;
  sleeperInst.instanceMatrix.needsUpdate = true;
  markRailMesh(ballastInst, false);
  markRailMesh(sleeperInst, false);

  // 2. 双轨钢梁（合批为 1 个单位长度 InstancedMesh，按每段斜率与长度缩放，大幅缩减 Draw Call）
  const stepCount = Math.max(1, maxX - minX);
  const unitRailGeo = applyVertexCreviceAO(new THREE.BoxGeometry(1.0, 0.018, 0.036), { minAo: 0.88 });
  bucket.geometries.push(unitRailGeo);
  const railInst = new THREE.InstancedMesh(unitRailGeo, steelMat, stepCount * 2);
  let rIdx = 0;
  for (let i = 0; i < stepCount; i++) {
    const f0 = minX + i;
    const f1 = minX + i + 1;
    const p0 = sampleRailWorld(f0);
    const p1 = sampleRailWorld(f1);
    const dx = p1.wx - p0.wx;
    const dy = p1.wy - p0.wy;
    const segLen = Math.hypot(dx, dy) + 0.014;
    const slope = Math.atan2(dy, dx);
    const midX = (p0.wx + p1.wx) * 0.5;
    const midY = (p0.wy + p1.wy) * 0.5 + 0.028;

    for (const zOff of [-0.14, 0.14]) {
      dummy.position.set(midX, midY, p0.wz + zOff);
      dummy.rotation.set(0, 0, slope);
      dummy.scale.set(segLen, 1, 1);
      dummy.updateMatrix();
      railInst.setMatrixAt(rIdx++, dummy.matrix);
    }
  }
  railInst.instanceMatrix.needsUpdate = true;
  markRailMesh(railInst, false);

  // 3. 西端终点车档（targetStationX）
  const st = sampleRailWorld(Math.max(minX, Math.min(cols - 1, railSpec.stationX)));
  const stPostGeo = applyVertexCreviceAO(new THREE.BoxGeometry(0.06, 0.14, 0.06), { minAo: 0.86 });
  const stBarGeo = applyVertexCreviceAO(new THREE.BoxGeometry(0.055, 0.06, 0.44), { minAo: 0.88 });
  const stSignGeo = applyVertexCreviceAO(new THREE.BoxGeometry(0.025, 0.11, 0.14), { minAo: 0.90 });
  bucket.geometries.push(stPostGeo, stBarGeo, stSignGeo);
  for (const zOff of [-0.15, 0.15]) {
    const post = new THREE.Mesh(stPostGeo, sleeperMat);
    post.position.set(st.wx - 0.36, st.wy + 0.075, st.wz + zOff);
    markRailMesh(post, true);
  }
  const crossBar = new THREE.Mesh(stBarGeo, bumperRedMat);
  crossBar.position.set(st.wx - 0.34, st.wy + 0.11, st.wz);
  markRailMesh(crossBar, true);
  const stopSign = new THREE.Mesh(stSignGeo, amberMat);
  stopSign.position.set(st.wx - 0.34, st.wy + 0.19, st.wz);
  markRailMesh(stopSign, true);

  return railGroup;
}

export function buildHexPopUpBookBoard(opts: {
  readonly cols: number;
  readonly rows: number;
  readonly tiles: ReadonlyArray<HexBoardTileInput>;
  readonly overlay: HexBoardOverlayInput;
  readonly mats: CardstockMaterialLibrary;
  readonly bucket: CardstockDisposableBucket;
  readonly includeDeskProps?: boolean;
  readonly railSpec?: RailTrackVisualSpec | null;
  readonly biomeId?: BiomeDeskId;
}): HexBoardBuildResult {
  const {
    cols,
    rows,
    tiles,
    overlay,
    mats,
    bucket,
    includeDeskProps = true,
    biomeId = 'default'
  } = opts;
  const biomeWash = BIOME_DESK_WASHES[biomeId] ?? BIOME_DESK_WASHES.default;
  const boardGroup = new THREE.Group();

  const bounds = getBoardWorldBounds(cols, rows);
  const spreadHalfW = bounds.width * 0.5 + 0.48;
  const spreadHalfD = bounds.depth * 0.5 + 0.42;

  // 1. 分区水彩/烤橡木桌面（Pure DataTexture）
  const deskTex = createAshDeskDataTexture(bucket, 256, biomeWash.id);
  const deskMat = new THREE.MeshStandardMaterial({
    map: deskTex,
    roughness: 0.94,
    metalness: 0.0
  });
  bucket.materials.push(deskMat);
  const deskGeo = new THREE.PlaneGeometry(bounds.width + 26, bounds.depth + 22, 8, 8);
  const desk = new THREE.Mesh(deskGeo, deskMat);
  desk.rotation.x = -Math.PI * 0.5;
  desk.position.y = -0.26;
  desk.receiveShadow = true;
  desk.castShadow = false;
  desk.userData.hexKind = 'desk';
  desk.userData.biomeId = biomeWash.id;
  boardGroup.add(desk);
  bucket.geometries.push(deskGeo);

  // 2. 双页精装牛皮硬壳封面与书页叠层切边 + 书脊两端（绝不穿出中央水彩河道，且免受棋盘迷雾着色）
  mats.setDefaultFogImmune(true);
  try {
    const coverMat = mats.paper(biomeWash.cover, { roughness: 0.9, edgeStrength: 0.22 });
    const spineDarkMat = mats.paper(PAPER_PALETTE.bookSpineDark, { roughness: 0.92, edgeStrength: 0.20 });
    const pageEdgeMat = mats.paper(PAPER_PALETTE.pageEdgeShade, { roughness: 0.94, edgeStrength: 0.18 });
    const pageSideMat = mats.paper(PAPER_PALETTE.creamAlt, { roughness: 0.93, edgeStrength: 0.18 });

    const leftCover = addPaperMesh(
      boardGroup,
      new THREE.BoxGeometry(spreadHalfW + 0.34, 0.044, spreadHalfD * 2 + 0.36),
      coverMat,
      bucket
    );
    leftCover.position.set(-(spreadHalfW * 0.5 + 0.14), -0.225, 0);
    leftCover.rotation.z = -0.008;

    const rightCover = addPaperMesh(
      boardGroup,
      new THREE.BoxGeometry(spreadHalfW + 0.34, 0.044, spreadHalfD * 2 + 0.36),
      coverMat,
      bucket
    );
    rightCover.position.set(spreadHalfW * 0.5 + 0.14, -0.225, 0);
    rightCover.rotation.z = 0.008;

    for (const sz of [spreadHalfD + 0.08, -(spreadHalfD + 0.08)]) {
      const cap = addPaperMesh(
        boardGroup,
        new THREE.CylinderGeometry(0.068, 0.068, 0.26, 12, 1, false, Math.PI * 0.5, Math.PI),
        spineDarkMat,
        bucket
      );
      cap.rotation.x = Math.PI * 0.5;
      cap.position.set(0, -0.265, sz);
    }

    for (const sideSign of [-1, 1] as const) {
      for (let layer = 1; layer <= 3; layer++) {
        const ext = layer * 0.055;
        const stepW = spreadHalfW - 0.04 + ext;
        const stepD = spreadHalfD * 2 + layer * 0.065;
        const stepMesh = addPaperMesh(
          boardGroup,
          new THREE.BoxGeometry(stepW, 0.032, stepD),
          layer === 1 ? pageSideMat : pageEdgeMat,
          bucket
        );
        stepMesh.position.set(
          sideSign * (spreadHalfW * 0.5 + ext * 0.34 + 0.06),
          -0.065 - layer * 0.038,
          0
        );
        stepMesh.rotation.z = sideSign * 0.01;
      }
      // 左右书页外廓浅米白底页（齐平置于拱弧与砖缝衬底下方，避免斜插交错产生边缘细条）
      const sheetW = spreadHalfW - 0.56;
      const topSheet = addPaperMesh(
        boardGroup,
        new THREE.BoxGeometry(sheetW, 0.022, spreadHalfD * 2 - 0.04),
        mats.paper(PAPER_PALETTE.cream, { roughness: 0.94 }),
        bucket,
        true,
        true
      );
      topSheet.position.set(sideSign * (0.56 + sheetW * 0.5), -0.036, 0);
    }

    if (includeDeskProps) {
      build3dStationeryProps(boardGroup, spreadHalfW, spreadHalfD, mats, bucket);
    }
  } finally {
    mats.setDefaultFogImmune(false);
  }

  // 建立格子查询表
  const tileMap = new Map<string, HexBoardTileInput>();
  for (const t of tiles) {
    tileMap.set(`${t.gx},${t.gy}`, t);
  }

  // 3. 共享几何体：3mm 倒角厚卡纸六角拼块 + 暖牛皮纸缝隙衬底 + 连续水彩河床片 + 扇贝波浪岸线白沫
  const slabGeo = buildBeveledHexTileGeometry(0.974 * HEX_RADIUS, HEX_SLAB_HEIGHT);
  const backingGeo = buildBeveledHexTileGeometry(0.984 * HEX_RADIUS, 0.020);
  const riverHexGeo = buildFlatHexGeometry(1.06 * HEX_RADIUS);
  const shoreFoamBaseGeo = buildScallopedFoamStripGeometry(0.57, 0.044, 0.003);
  bucket.geometries.push(slabGeo, backingGeo, riverHexGeo, shoreFoamBaseGeo);

  const creviceMat = mats.paper(biomeWash.crevice, { roughness: 0.96, edgeStrength: 0.16 });
  const riverMat = mats.paper(PAPER_PALETTE.river, { roughness: 0.88, edgeStrength: 0.15 });
  const riverShoalMat = mats.paper(PAPER_PALETTE.riverShoal, { roughness: 0.90, edgeStrength: 0.08 });
  const riverRippleMat = mats.paper(PAPER_PALETTE.riverDeep, { roughness: 0.9, edgeStrength: 0.12 });
  const riverPoolMat = mats.paper(PAPER_PALETTE.riverLine, { roughness: 0.88, edgeStrength: 0.12 });
  const foamMat = new THREE.MeshBasicMaterial({
    color: PAPER_PALETTE.riverFoam,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  bucket.materials.push(foamMat);
  const bankWallMat = mats.paper(PAPER_PALETTE.creamAlt, {
    roughness: 0.92,
    side: THREE.DoubleSide,
    edgeStrength: 0.18
  });
  const roadKraftMat = mats.paper(PAPER_PALETTE.kraft, {
    roughness: 0.92,
    motif: 'road_cobble',
    repeatX: 1.5,
    repeatY: 1.5,
    edgeStrength: 0.20
  });
  const roadCoreMat = mats.paper(PAPER_PALETTE.creamAlt, { roughness: 0.9, edgeStrength: 0.22 });
  const roadInkMat = mats.paper(PAPER_PALETTE.inkSoft, { roughness: 0.95, edgeStrength: 0.14 });

  let riverYAccumulator = 0;
  let riverCount = 0;
  const riverAnimItems: RiverAnimatedItem[] = [];
  const boardSkipSet = new Set<THREE.Object3D>();

  interface LandTilePlacement {
    readonly gx: number;
    readonly gy: number;
    readonly wx: number;
    readonly archY: number;
    readonly wz: number;
    readonly terrain: TerrainId;
  }
  interface RoadDashPlacement {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly yawY: number;
    readonly isMainRoad: boolean;
  }
  interface RippleAnimDraft {
    readonly group: THREE.Group;
    readonly anchorX: number;
    readonly anchorZ: number;
    readonly flowDirX: number;
    readonly flowDirZ: number;
    readonly speedHz: number;
    readonly phaseOffset: number;
  }
  interface ShoreLapDraft {
    readonly mesh: THREE.Mesh;
    readonly baseX: number;
    readonly baseY: number;
    readonly baseZ: number;
    readonly normalX: number;
    readonly normalZ: number;
    readonly amplitude: number;
    readonly speedRad: number;
    readonly phase: number;
    readonly breatheScaleZ: number;
  }

  const landTiles: LandTilePlacement[] = [];
  const roadDashes: RoadDashPlacement[] = [];
  const rippleDrafts: RippleAnimDraft[] = [];
  const tideDrafts: ShoreLapDraft[] = [];
  const foamDrafts: ShoreLapDraft[] = [];

  const computeDownstreamFlow = (
    gx: number,
    gy: number,
    wx: number,
    wz: number
  ): { readonly dx: number; readonly dz: number } => {
    const waterNeighbors = getHexNeighborCoords(gx, gy, cols, rows).filter((n) => {
      const nt = tileMap.get(`${n.x},${n.y}`);
      const nBridge = isHexBridgeTile(n.x, n.y, cols, rows, (x, y) => tileMap.get(`${x},${y}`)?.terrain);
      return Boolean(nt && (nt.terrain === 'river' || nBridge));
    });
    let sumX = 0;
    let sumZ = 0;
    for (const n of waterNeighbors) {
      const nw = hexToWorld(n.x, n.y, cols, rows);
      let vx = nw.wx - wx;
      let vz = nw.wz - wz;
      const len = Math.hypot(vx, vz);
      if (len < 1e-4) continue;
      vx /= len;
      vz /= len;
      // 统一按自北向南（+Z）或自西向东（+X）方向确立顺流基准
      if (vz < -0.05 || (Math.abs(vz) <= 0.05 && vx < 0)) {
        vx = -vx;
        vz = -vz;
      }
      sumX += vx;
      sumZ += vz;
    }
    const mag = Math.hypot(sumX, sumZ);
    if (mag < 1e-4) {
      return { dx: 0, dz: 1 };
    }
    return { dx: sumX / mag, dz: sumZ / mag };
  };

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const tile = tileMap.get(`${gx},${gy}`) ?? { gx, gy, terrain: 'plain' as TerrainId };
      const { wx, wz } = hexToWorld(gx, gy, cols, rows);
      const archY = sampleMildBookArchY(wx, spreadHalfW);
      const isBridgeSlot = isHexBridgeTile(gx, gy, cols, rows, (x, y) => tileMap.get(`${x},${y}`)?.terrain);
      const isWaterSlot = tile.terrain === 'river' || isBridgeSlot;

      if (isWaterSlot) {
        const riverY = archY + HEX_RIVER_DROP;
        riverYAccumulator += riverY;
        riverCount++;

        const tileRiverGeo = riverHexGeo.clone();
        conformGeometryToBookArch(tileRiverGeo, wx, archY, spreadHalfW);
        bucket.geometries.push(tileRiverGeo);
        const rMesh = new THREE.Mesh(tileRiverGeo, riverMat);
        rMesh.position.set(wx, riverY, wz);
        rMesh.castShadow = false;
        rMesh.receiveShadow = true;
        rMesh.userData.hexKind = 'river';
        boardGroup.add(rMesh);

        // 剪纸双相位双 V 水流折痕波纹（含深青底条 + 象牙白沫高光，顺流滑移且 skipGtao 保持水彩干净）
        const flow = computeDownstreamFlow(gx, gy, wx, wz);
        const perpX = -flow.dz;
        const perpZ = flow.dx;
        const flowBaseYaw = Math.atan2(flow.dx, flow.dz);
        const basePhase = hashTile(gx, gy, 17);
        const slotSpeedHz = 0.24 + hashTile(gx, gy, 23) * 0.06;

        for (let slot = 0; slot < 2; slot++) {
          const lateral = (hashTile(gx, gy, 29 + slot * 7) - 0.5) * 0.18;
          const anchorX = wx + perpX * lateral;
          const anchorZ = wz + perpZ * lateral;
          const rippleGroup = new THREE.Group();
          rippleGroup.rotation.y =
            flowBaseYaw + (hashTile(gx, gy, 31 + slot * 5) - 0.5) * 0.14;
          rippleGroup.userData.skipGtao = true;

          rippleDrafts.push({
            group: rippleGroup,
            anchorX,
            anchorZ,
            flowDirX: flow.dx,
            flowDirZ: flow.dz,
            speedHz: slotSpeedHz,
            phaseOffset: (basePhase + slot * 0.5) % 1
          });
        }

        // 在河道边缘与陆地交界处修建垂直纸芯河岸立壁 + 三层 Lettier Watercolor/Foam 岸线
        const neighbors = getHexNeighborCoords(gx, gy, cols, rows);
        const riverBottomY = archY + HEX_RIVER_DROP;
        for (const n of neighbors) {
          const nBridge = isHexBridgeTile(n.x, n.y, cols, rows, (x, y) => tileMap.get(`${x},${y}`)?.terrain);
          const nTile = tileMap.get(`${n.x},${n.y}`);
          if (nTile && (nTile.terrain === 'river' || nBridge)) continue;
          const neighborX = hexToWorld(n.x, n.y, cols, rows).wx;
          const neighborArchY = sampleMildBookArchY(neighborX, spreadHalfW);
          const wallTopY = Math.max(archY, neighborArchY) + SLAB_TOTAL_H;
          const dropHeight = Math.max(0.02, wallTopY - riverBottomY);
          const angle = HEX_DIR_ANGLES_RAD[n.dir]!;
          const normalX = Math.sin(angle);
          const normalZ = Math.cos(angle);
          const edgeMidDist = 0.49;
          const wall = addPaperMesh(
            boardGroup,
            new THREE.BoxGeometry(0.58, dropHeight, 0.022),
            bankWallMat,
            bucket,
            true,
            true
          );
          wall.position.set(
            wx + normalX * edgeMidDist,
            wallTopY - dropHeight * 0.5,
            wz + normalZ * edgeMidDist
          );
          wall.rotation.y = angle;

          // Layer 1: 浅青水彩浅滩带（#C4E5E1）— 先标注 hexKind='river_shoal' 以便批合并后统一恢复 skipGtao
          const shoalDist = 0.415;
          const shoalGeo = new THREE.BoxGeometry(0.57, 0.002, 0.145);
          conformGeometryToBookArch(shoalGeo, wx, archY, spreadHalfW, normalX * shoalDist, angle);
          const shoal = addPaperMesh(boardGroup, shoalGeo, riverShoalMat, bucket, false, true);
          shoal.position.set(wx + normalX * shoalDist, riverY + 0.0016, wz + normalZ * shoalDist);
          shoal.rotation.y = angle;
          shoal.userData.hexKind = 'river_shoal';

          const cosA = Math.cos(angle);

          // Layer 2: Lettier 颜料沉边细深青水线（#689D9D，置于浅滩内沿避开阴影覆盖）
          const tideDist = 0.345;
          const tideX = wx + normalX * tideDist;
          const tideZ = wz + normalZ * tideDist;
          const halfTideSpan = 0.28;
          const tLeftY = sampleMildBookArchY(tideX - cosA * halfTideSpan, spreadHalfW);
          const tRightY = sampleMildBookArchY(tideX + cosA * halfTideSpan, spreadHalfW);
          const tCenterY = sampleMildBookArchY(tideX, spreadHalfW);
          const tideSlopeZ = Math.atan2(tRightY - tLeftY, halfTideSpan * 2);
          const tideY = Math.max(tCenterY, (tLeftY + tRightY) * 0.5) + HEX_RIVER_DROP + 0.0028;
          const tideProxy = new THREE.Mesh();
          tideProxy.rotation.set(0, angle, tideSlopeZ, 'YXZ');

          const edgePhase = gx * 0.7 + gy * 0.9 + n.dir * 0.8;
          tideDrafts.push({
            mesh: tideProxy,
            baseX: tideX,
            baseY: tideY,
            baseZ: tideZ,
            normalX,
            normalZ,
            amplitude: 0.007,
            speedRad: 1.9,
            phase: edgePhase + 1.2,
            breatheScaleZ: 0.08
          });

          // Layer 3: 扇贝波浪剪纸白沫丝带（#FFFDF8）
          const foamDist = 0.452;
          const foamX = wx + normalX * foamDist;
          const foamZ = wz + normalZ * foamDist;
          const halfFoamSpan = 0.285;
          const fLeftY = sampleMildBookArchY(foamX - cosA * halfFoamSpan, spreadHalfW);
          const fRightY = sampleMildBookArchY(foamX + cosA * halfFoamSpan, spreadHalfW);
          const fCenterY = sampleMildBookArchY(foamX, spreadHalfW);
          const foamSlopeZ = Math.atan2(fRightY - fLeftY, halfFoamSpan * 2);
          const foamY = Math.max(fCenterY, (fLeftY + fRightY) * 0.5) + HEX_RIVER_DROP + 0.0042;
          const foamProxy = new THREE.Mesh();
          foamProxy.rotation.set(0, angle, foamSlopeZ, 'YXZ');

          foamDrafts.push({
            mesh: foamProxy,
            baseX: foamX,
            baseY: foamY,
            baseZ: foamZ,
            normalX,
            normalZ,
            amplitude: 0.010,
            speedRad: 2.1,
            phase: edgePhase,
            breatheScaleZ: 0.14
          });
        }

        if (isBridgeSlot) {
          const connectedDirs = neighbors.filter((n) => {
            const nt = tileMap.get(`${n.x},${n.y}`);
            return nt ? nt.terrain === 'road' || isBuildingRoadTarget(nt.terrain) : false;
          });
          // 优先选用成对共线道路方向 (dir 與 (dir+3)%6) 决定拱桥跨河朝向
          const collinearDir = connectedDirs.find((c) =>
            connectedDirs.some((o) => o.dir === ((c.dir + 3) % 6))
          );
          const firstDir = collinearDir?.dir ?? connectedDirs[0]?.dir ?? 0;
          const bridgeRotY = HEX_DIR_ANGLES_RAD[firstDir]!;
          const endAx = wx + Math.sin(bridgeRotY) * 0.59;
          const endBx = wx - Math.sin(bridgeRotY) * 0.59;
          const bankArchY = Math.max(
            archY,
            sampleMildBookArchY(endAx, spreadHalfW),
            sampleMildBookArchY(endBx, spreadHalfW)
          );
          buildHexArchBridge(
            boardGroup,
            wx,
            bankArchY + SLAB_TOTAL_H + HEX_ROAD_RISE,
            wz,
            bridgeRotY,
            tile.terrain !== 'drawbridge',
            mats,
            bucket
          );
        }
        continue;
      }

      // 非河道格：收集砖缝衬底与厚卡纸六角拼块（循环后按 motif InstancedMesh 批渲染）
      landTiles.push({
        gx,
        gy,
        wx,
        archY,
        wz,
        terrain: tile.terrain
      });

      const topSurfaceY = archY + SLAB_TOTAL_H;
      const roadZBias = ((gx + gy) & 1) * 0.0005;

      // 光滑 Bezier 曲线与凹角内倒角一体挤出 #C9A87C 牛皮纸公路（+ 建筑唯一主入口引桥）
      if (tile.terrain === 'road') {
        const angles = getConnectedRoadAngles(gx, gy, cols, rows, tileMap);
        const rimGeo = buildSmoothHexRoadRibbon(angles, 0.182, HEX_ROAD_RISE * 0.74);
        conformGeometryToBookArch(rimGeo, wx, archY, spreadHalfW, 0, 0, -0.002);
        const rimMesh = addPaperMesh(boardGroup, rimGeo, roadCoreMat, bucket, true, true);
        rimMesh.position.set(wx, topSurfaceY + roadZBias, wz);
        rimMesh.userData.hexKind = 'road';

        const kraftGeo = buildSmoothHexRoadRibbon(angles, 0.146, HEX_ROAD_RISE);
        conformGeometryToBookArch(kraftGeo, wx, archY, spreadHalfW, 0, 0, -0.002);
        const kraftMesh = addPaperMesh(boardGroup, kraftGeo, roadKraftMat, bucket, true, true);
        kraftMesh.position.set(wx, topSurfaceY + roadZBias, wz);
        kraftMesh.userData.hexKind = 'road';

        let useBezierDashes = false;
        if (angles.length === 2) {
          const phi0 = angles[0]! - Math.PI * 0.5;
          const phi1 = angles[1]! - Math.PI * 0.5;
          let dPhi = Math.abs(phi1 - phi0);
          if (dPhi > Math.PI) dPhi = Math.PI * 2 - dPhi;
          if (dPhi >= (110 * Math.PI) / 180) {
            useBezierDashes = true;
            const p0x = Math.cos(phi0) * 0.528;
            const p0y = Math.sin(phi0) * 0.528;
            const p2x = Math.cos(phi1) * 0.528;
            const p2y = Math.sin(phi1) * 0.528;
            for (const t of [0.18, 0.50, 0.82]) {
              const mt = 1 - t;
              const cx = mt * mt * p0x + t * t * p2x;
              const cy = mt * mt * p0y + t * t * p2y;
              const tx = 2 * mt * -p0x + 2 * t * p2x;
              const ty = 2 * mt * -p0y + 2 * t * p2y;
              const dz = -cy;
              const tz = -ty;
              const dashYaw = Math.atan2(tx, tz);
              const dashArchY = Math.max(archY - 0.002, sampleMildBookArchY(wx + cx, spreadHalfW));
              roadDashes.push({
                x: wx + cx,
                y: dashArchY + SLAB_TOTAL_H + HEX_ROAD_RISE + 0.002,
                z: wz + dz,
                yawY: dashYaw,
                isMainRoad: true
              });
            }
          }
        }
        if (!useBezierDashes) {
          for (const angle of angles) {
            for (const dDist of [0.25, 0.41]) {
              const dx = Math.sin(angle) * dDist;
              const dz = Math.cos(angle) * dDist;
              const dashArchY = Math.max(archY - 0.002, sampleMildBookArchY(wx + dx, spreadHalfW));
              roadDashes.push({
                x: wx + dx,
                y: dashArchY + SLAB_TOTAL_H + HEX_ROAD_RISE + 0.002,
                z: wz + dz,
                yawY: angle,
                isMainRoad: false
              });
            }
          }
        }
      } else if (isBuildingRoadTarget(tile.terrain)) {
        const bNeighbors = getHexNeighborCoords(gx, gy, cols, rows);
        const primaryRoad = bNeighbors.find((n) => {
          const nt = tileMap.get(`${n.x},${n.y}`);
          return (
            nt?.terrain === 'road' &&
            isPrimaryBuildingRoadNeighbor(n.x, n.y, gx, gy, cols, rows, tileMap)
          );
        });
        if (primaryRoad) {
          const apronAngles = [HEX_DIR_ANGLES_RAD[primaryRoad.dir]!];
          const rimGeo = buildSmoothHexRoadRibbon(apronAngles, 0.182, HEX_ROAD_RISE * 0.74, 0.24);
          conformGeometryToBookArch(rimGeo, wx, archY, spreadHalfW, 0, 0, -0.002);
          const rimMesh = addPaperMesh(boardGroup, rimGeo, roadCoreMat, bucket, true, true);
          rimMesh.position.set(wx, topSurfaceY + roadZBias, wz);
          rimMesh.userData.hexKind = 'road';

          const kraftGeo = buildSmoothHexRoadRibbon(apronAngles, 0.146, HEX_ROAD_RISE, 0.24);
          conformGeometryToBookArch(kraftGeo, wx, archY, spreadHalfW, 0, 0, -0.002);
          const kraftMesh = addPaperMesh(boardGroup, kraftGeo, roadKraftMat, bucket, true, true);
          kraftMesh.position.set(wx, topSurfaceY + roadZBias, wz);
          kraftMesh.userData.hexKind = 'road';
        }
      }
    }
  }

  const instDummy = new THREE.Object3D();

  // 3a. 砖缝衬底 InstancedMesh (276 -> 1 draw call)
  if (landTiles.length > 0) {
    const backingInst = new THREE.InstancedMesh(backingGeo, creviceMat, landTiles.length);
    backingInst.castShadow = false;
    backingInst.receiveShadow = true;
    for (let i = 0; i < landTiles.length; i++) {
      const lt = landTiles[i]!;
      instDummy.position.set(lt.wx, lt.archY - 0.020, lt.wz);
      instDummy.rotation.set(0, 0, 0);
      instDummy.scale.set(1, 1, 1);
      instDummy.updateMatrix();
      backingInst.setMatrixAt(i, instDummy.matrix);
    }
    backingInst.instanceMatrix.needsUpdate = true;
    backingInst.computeBoundingSphere();
    boardGroup.add(backingInst);
    boardSkipSet.add(backingInst);

    // 3b. 地形卡纸六角拼块按 motif 分组 InstancedMesh (276 -> <= 6 draw calls)
    const motifGroups = new Map<PaperPrintMotif, LandTilePlacement[]>();
    for (const lt of landTiles) {
      const motif = tileSurfaceMotif(lt.terrain);
      let list = motifGroups.get(motif);
      if (!list) {
        list = [];
        motifGroups.set(motif, list);
      }
      list.push(lt);
    }

    const slabColor = new THREE.Color();
    for (const [motif, motifTiles] of motifGroups) {
      const sharedMotifMat = mats.paper('#FFFFFF', {
        roughness: 0.94,
        edgeStrength: 0.22,
        motif
      });
      const slabInst = new THREE.InstancedMesh(slabGeo, sharedMotifMat, motifTiles.length);
      slabInst.castShadow = true;
      slabInst.receiveShadow = true;
      slabInst.userData.hexKind = 'tile';

      for (let i = 0; i < motifTiles.length; i++) {
        const lt = motifTiles[i]!;
        const rotY = !isBuildingRoadTarget(lt.terrain)
          ? Math.floor(hashTile(lt.gx, lt.gy, 131) * 6) * (Math.PI / 3)
          : 0;
        instDummy.position.set(lt.wx, lt.archY, lt.wz);
        instDummy.rotation.set(0, rotY, 0);
        instDummy.scale.set(1, 1, 1);
        instDummy.updateMatrix();
        slabInst.setMatrixAt(i, instDummy.matrix);

        slabColor.set(tileSurfaceColor(lt.terrain, lt.gx, lt.gy));
        const toneJitter = (hashTile(lt.gx, lt.gy, 97) - 0.5) * 0.09;
        const k = 1 + toneJitter;
        slabColor.r = Math.min(1, Math.max(0.01, slabColor.r * k * (1 + (k - 1) * 0.35)));
        slabColor.g = Math.min(1, Math.max(0.01, slabColor.g * k));
        slabColor.b = Math.min(1, Math.max(0.01, slabColor.b * k * (1 - (k - 1) * 0.5)));
        slabInst.setColorAt(i, slabColor);
      }
      slabInst.instanceMatrix.needsUpdate = true;
      if (slabInst.instanceColor) {
        slabInst.instanceColor.needsUpdate = true;
      }
      slabInst.computeBoundingSphere();
      boardGroup.add(slabInst);
      boardSkipSet.add(slabInst);
    }
    // 3b-2. 低饱和奶油白/浅金卡纸小花点缀 InstancedMesh（1 draw call，仅生长于平原/林缘外围，绝不遮挡中心棋子）
    interface WildflowerPlacement {
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly rotY: number;
      readonly scale: number;
      readonly isGold: boolean;
      readonly tintShift: number;
    }
    const wildflowers: WildflowerPlacement[] = [];
    for (const lt of landTiles) {
      if (lt.terrain !== 'plain' && lt.terrain !== 'forest') continue;
      const clusterRoll = hashTile(lt.gx, lt.gy, lt.terrain === 'plain' ? 307 : 311);
      const threshold = lt.terrain === 'plain' ? 0.54 : 0.62;
      if (clusterRoll <= threshold) continue;
      const count = lt.terrain === 'plain' ? (clusterRoll > 0.80 ? 3 : 2) : (clusterRoll > 0.84 ? 2 : 1);
      const baseAngle = hashTile(lt.gx, lt.gy, 317) * Math.PI * 2;
      for (let f = 0; f < count; f++) {
        const ang = baseAngle + f * 2.18 + (hashTile(lt.gx, lt.gy, 331 + f * 7) - 0.5) * 0.65;
        const rad = 0.30 + hashTile(lt.gx, lt.gy, 353 + f * 11) * 0.11;
        const fx = lt.wx + Math.cos(ang) * rad;
        const fz = lt.wz + Math.sin(ang) * rad;
        const fArchY = sampleMildBookArchY(fx, spreadHalfW);
        const scale = 0.86 + hashTile(lt.gx, lt.gy, 367 + f * 13) * 0.34;
        const isGold = hashTile(lt.gx, lt.gy, 379 + f * 17) > 0.64;
        const tintShift = (hashTile(lt.gx, lt.gy, 389 + f * 19) - 0.5) * 0.06;
        wildflowers.push({
          x: fx,
          y: Math.max(lt.archY, fArchY) + SLAB_TOTAL_H + 0.002,
          z: fz,
          rotY: hashTile(lt.gx, lt.gy, 401 + f * 23) * Math.PI * 2,
          scale,
          isGold,
          tintShift
        });
      }
    }

    if (wildflowers.length > 0) {
      const flowerGeo = buildCardstockFlowerGeometry(bucket);
      const flowerMat = mats.paper('#FFFFFF', {
        flat: true,
        edgeStrength: 0.16,
        translucency: 0.28
      });
      const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, wildflowers.length);
      flowerInst.castShadow = false;
      flowerInst.receiveShadow = true;
      flowerInst.userData.hexKind = 'wildflower';
      flowerInst.userData.skipGtao = true;

      const flowerColor = new THREE.Color();
      for (let i = 0; i < wildflowers.length; i++) {
        const wf = wildflowers[i]!;
        instDummy.position.set(wf.x, wf.y, wf.z);
        instDummy.rotation.set(0, wf.rotY, 0);
        instDummy.scale.setScalar(wf.scale);
        instDummy.updateMatrix();
        flowerInst.setMatrixAt(i, instDummy.matrix);

        flowerColor.set(wf.isGold ? PAPER_PALETTE.flowerGold : PAPER_PALETTE.flowerCream);
        const k = 1 + wf.tintShift;
        flowerColor.r = Math.min(1, Math.max(0.05, flowerColor.r * k));
        flowerColor.g = Math.min(1, Math.max(0.05, flowerColor.g * k));
        flowerColor.b = Math.min(1, Math.max(0.05, flowerColor.b * (k - wf.tintShift * 0.35)));
        flowerInst.setColorAt(i, flowerColor);
      }
      flowerInst.instanceMatrix.needsUpdate = true;
      if (flowerInst.instanceColor) {
        flowerInst.instanceColor.needsUpdate = true;
      }
      flowerInst.computeBoundingSphere();
      boardGroup.add(flowerInst);
      boardSkipSet.add(flowerInst);
    }
  }

  // 3c. 公路中线墨条 InstancedMesh (~250 -> 1 draw call)
  if (roadDashes.length > 0) {
    const dashGeo = ensurePaperGeometryAO(new THREE.BoxGeometry(0.025, 0.004, 0.095));
    bucket.geometries.push(dashGeo);
    const dashInst = new THREE.InstancedMesh(dashGeo, roadInkMat, roadDashes.length);
    dashInst.castShadow = false;
    dashInst.receiveShadow = true;
    for (let i = 0; i < roadDashes.length; i++) {
      const d = roadDashes[i]!;
      instDummy.position.set(d.x, d.y, d.z);
      instDummy.rotation.set(0, d.yawY, 0);
      instDummy.scale.set(1, 1, 1);
      instDummy.updateMatrix();
      dashInst.setMatrixAt(i, instDummy.matrix);
    }
    dashInst.instanceMatrix.needsUpdate = true;
    dashInst.computeBoundingSphere();
    boardGroup.add(dashInst);
    boardSkipSet.add(dashInst);
  }

  // 3d. 水流波纹与岸线 InstancedMesh（保持动画零创建并大幅降低 river draw call）
  if (rippleDrafts.length > 0) {
    const sharedRipVGeo = buildRippleChevronGeometry(0.115, 0.002, 0.018, 0.044, 0.0022, 0, bucket, true);
    const sharedCrestVGeo = buildRippleChevronGeometry(0.105, 0.002, 0.010, 0.044, 0.0036, 0.010, bucket, false);
    const ripInst = new THREE.InstancedMesh(sharedRipVGeo, riverRippleMat, rippleDrafts.length);
    ripInst.castShadow = false;
    ripInst.receiveShadow = true;
    ripInst.userData.skipGtao = true;
    ripInst.frustumCulled = false;

    const crestInst = new THREE.InstancedMesh(sharedCrestVGeo, foamMat, rippleDrafts.length);
    crestInst.castShadow = false;
    crestInst.receiveShadow = false;
    crestInst.userData.skipGtao = true;
    crestInst.frustumCulled = false;

    boardGroup.add(ripInst, crestInst);
    boardSkipSet.add(ripInst);
    boardSkipSet.add(crestInst);

    for (let i = 0; i < rippleDrafts.length; i++) {
      const rd = rippleDrafts[i]!;
      riverAnimItems.push({
        kind: 'ripple_glide',
        group: rd.group,
        anchorX: rd.anchorX,
        anchorZ: rd.anchorZ,
        spreadHalfW,
        flowDirX: rd.flowDirX,
        flowDirZ: rd.flowDirZ,
        travelSpan: 0.42,
        speedHz: rd.speedHz,
        phaseOffset: rd.phaseOffset,
        instIndex: i,
        ripInst,
        crestInst
      });
    }
  }

  if (tideDrafts.length > 0) {
    const tideGeo = ensurePaperGeometryAO(new THREE.BoxGeometry(0.56, 0.0025, 0.022));
    bucket.geometries.push(tideGeo);
    const tideInst = new THREE.InstancedMesh(tideGeo, riverPoolMat, tideDrafts.length);
    tideInst.castShadow = false;
    tideInst.receiveShadow = true;
    tideInst.userData.skipGtao = true;
    tideInst.frustumCulled = false;
    boardGroup.add(tideInst);
    boardSkipSet.add(tideInst);

    for (let i = 0; i < tideDrafts.length; i++) {
      const td = tideDrafts[i]!;
      riverAnimItems.push({
        kind: 'shore_lap',
        mesh: td.mesh,
        baseX: td.baseX,
        baseY: td.baseY,
        baseZ: td.baseZ,
        normalX: td.normalX,
        normalZ: td.normalZ,
        amplitude: td.amplitude,
        speedRad: td.speedRad,
        phase: td.phase,
        breatheScaleZ: td.breatheScaleZ,
        instIndex: i,
        instMesh: tideInst
      });
    }
  }

  if (foamDrafts.length > 0) {
    const foamInst = new THREE.InstancedMesh(shoreFoamBaseGeo, foamMat, foamDrafts.length);
    foamInst.castShadow = false;
    foamInst.receiveShadow = false;
    foamInst.userData.hexKind = 'shoreFoam';
    foamInst.userData.skipGtao = true;
    foamInst.frustumCulled = false;
    boardGroup.add(foamInst);
    boardSkipSet.add(foamInst);

    for (let i = 0; i < foamDrafts.length; i++) {
      const fd = foamDrafts[i]!;
      riverAnimItems.push({
        kind: 'shore_lap',
        mesh: fd.mesh,
        baseX: fd.baseX,
        baseY: fd.baseY,
        baseZ: fd.baseZ,
        normalX: fd.normalX,
        normalZ: fd.normalZ,
        amplitude: fd.amplitude,
        speedRad: fd.speedRad,
        phase: fd.phase,
        breatheScaleZ: fd.breatheScaleZ,
        instIndex: i,
        instMesh: foamInst
      });
    }
  }

  if (opts.railSpec) {
    boardGroup.add(
      buildRailTrackAndStationGroup({
        railSpec: opts.railSpec,
        cols,
        rows,
        tileMap,
        spreadHalfW: getBoardWorldBounds(cols, rows).width * 0.5,
        mats,
        bucket
      })
    );
  }

  // 3e. 合并静态棋盘子网格（封面/书页/文具/河床/河岸壁/浅滩/公路/拱桥等按材质+阴影+hexKind合并）
  mergeStaticMeshesInGroup(boardGroup, bucket, boardSkipSet);
  boardGroup.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj.userData?.hexKind === 'river_shoal') {
      obj.userData.skipGtao = true;
    }
  });

  // 4. 实体桌游配件态战术提示（支持独立局部更新）
  const overlayGroup = buildHexTacticalOverlay({
    cols,
    rows,
    tiles,
    overlay,
    mats,
    bucket
  });

  updateRiverAnimItems(riverAnimItems, 0);
  const riverSurfaceY = riverCount > 0 ? riverYAccumulator / riverCount : HEX_RIVER_DROP;
  return { boardGroup, overlayGroup, riverSurfaceY, riverAnimItems };
}

const DIR_TO_HEX_EDGE: readonly [number, number, number, number, number, number] = [1, 0, 5, 4, 3, 2];

function appendQuadSegmentXZ(
  pos: number[],
  indices: number[],
  p0x: number,
  p0z: number,
  p1x: number,
  p1z: number,
  nx: number,
  nz: number,
  halfThick: number
): void {
  const base = pos.length / 3;
  pos.push(
    p0x - nx * halfThick,
    0,
    p0z - nz * halfThick,
    p0x + nx * halfThick,
    0,
    p0z + nz * halfThick,
    p1x - nx * halfThick,
    0,
    p1z - nz * halfThick,
    p1x + nx * halfThick,
    0,
    p1z + nz * halfThick
  );
  indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
}

function appendHexDotXZ(pos: number[], indices: number[], cx: number, cz: number, r: number): void {
  const centerIdx = pos.length / 3;
  pos.push(cx, 0, cz);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    pos.push(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r);
  }
  for (let i = 0; i < 6; i++) {
    indices.push(centerIdx, centerIdx + 1 + ((i + 1) % 6), centerIdx + 1 + i);
  }
}

export function buildHexTacticalOverlay(opts: {
  readonly cols: number;
  readonly rows: number;
  readonly tiles: ReadonlyArray<HexBoardTileInput>;
  readonly overlay: HexBoardOverlayInput & { readonly cursorCoord?: Coord | null };
  readonly mats: CardstockMaterialLibrary;
  readonly bucket: CardstockDisposableBucket;
}): THREE.Group {
  const { cols, rows, tiles, overlay, mats, bucket } = opts;
  const overlayGroup = new THREE.Group();
  const bounds = getBoardWorldBounds(cols, rows);
  const spreadHalfW = bounds.width * 0.5 + 0.48;

  const tileMap = new Map<string, HexBoardTileInput>();
  for (const t of tiles) {
    tileMap.set(`${t.gx},${t.gy}`, t);
  }
  const getTerrain = (x: number, y: number): TerrainId | undefined => tileMap.get(`${x},${y}`)?.terrain;

  const getOverlaySurfaceY = (coord: Coord): number => {
    const { wx } = hexToWorld(coord.x, coord.y, cols, rows);
    const tile = tileMap.get(`${coord.x},${coord.y}`);
    const archY = sampleMildBookArchY(wx, spreadHalfW);
    if (isHexBridgeTile(coord.x, coord.y, cols, rows, getTerrain)) {
      return archY + SLAB_TOTAL_H + HEX_ROAD_RISE + HEX_BRIDGE_ARCH_CROWN + 0.016;
    }
    if (tile?.terrain === 'river') {
      return archY + HEX_RIVER_DROP + 0.006;
    }
    return archY + SLAB_TOTAL_H + (tile?.terrain === 'road' ? HEX_ROAD_RISE : 0) + 0.004;
  };

  // 方案 C：战情手稿轻透暖米衬底 + 象牙底带 + 暖墨棕钢笔双实线视野边界（含转角刻度点）
  if (overlay.fogCoords && overlay.fogCoords.length > 0) {
    const fogCapGeo = buildFlatHexGeometry(0.96 * HEX_RADIUS);
    const fogMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.creamAlt,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    bucket.geometries.push(fogCapGeo);
    bucket.materials.push(fogMat);

    const fogInst = new THREE.InstancedMesh(fogCapGeo, fogMat, overlay.fogCoords.length);
    const fogDummy = new THREE.Object3D();
    const fogSet = new Set<string>();
    overlay.fogCoords.forEach((c, idx) => {
      fogSet.add(`${c.x},${c.y}`);
      const { wx, wz } = hexToWorld(c.x, c.y, cols, rows);
      fogDummy.position.set(wx, getOverlaySurfaceY(c) + 0.0015, wz);
      fogDummy.rotation.set(0, 0, 0);
      fogDummy.scale.set(1, 1, 1);
      fogDummy.updateMatrix();
      fogInst.setMatrixAt(idx, fogDummy.matrix);
    });
    fogInst.instanceMatrix.needsUpdate = true;
    fogInst.frustumCulled = false;
    fogInst.renderOrder = 18;
    fogInst.userData.overlayKind = 'fog';
    fogInst.userData.skipGtao = true;
    overlayGroup.add(fogInst);

    const seamVerts = getPointyHexVertices2D(HEX_RADIUS);
    const ivoryBackingMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.ivory,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const doublePenMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.ink,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });
    bucket.materials.push(ivoryBackingMat, doublePenMat);

    const edgeBackingGeos: THREE.BufferGeometry[] = [];
    const edgePenGeos: THREE.BufferGeometry[] = [];
    for (let edge = 0; edge < 6; edge++) {
      const a = seamVerts[edge]!;
      const b = seamVerts[(edge + 1) % 6]!;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      // Pointy-top 顺时针边界：nx,nz 指向当前格中心（即向迷雾侧）
      const nx = -dz / len;
      const nz = dx / len;
      const tx = dx / len;
      const tz = dz / len;

      const backPos: number[] = [];
      const backIdx: number[] = [];
      appendQuadSegmentXZ(
        backPos,
        backIdx,
        a[0] - dx * 0.04,
        a[1] - dz * 0.04,
        b[0] + dx * 0.04,
        b[1] + dz * 0.04,
        nx,
        nz,
        0.036
      );
      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.Float32BufferAttribute(backPos, 3));
      bGeo.setIndex(backIdx);
      bGeo.computeVertexNormals();
      bucket.geometries.push(bGeo);
      edgeBackingGeos.push(bGeo);

      const penPos: number[] = [];
      const penIdx: number[] = [];
      for (const offset of [-0.015, 0.015] as const) {
        appendQuadSegmentXZ(
          penPos,
          penIdx,
          a[0] - dx * 0.02 + nx * offset,
          a[1] - dz * 0.02 + nz * offset,
          b[0] + dx * 0.02 + nx * offset,
          b[1] + dz * 0.02 + nz * offset,
          nx,
          nz,
          0.0068
        );
      }
      for (const t of [0.22, 0.78] as const) {
        const px = a[0] + dx * t + nx * 0.015;
        const pz = a[1] + dz * t + nz * 0.015;
        appendQuadSegmentXZ(
          penPos,
          penIdx,
          px,
          pz,
          px + nx * 0.042,
          pz + nz * 0.042,
          tx,
          tz,
          0.0055
        );
      }
      appendHexDotXZ(penPos, penIdx, a[0], a[1], 0.018);
      appendHexDotXZ(penPos, penIdx, b[0], b[1], 0.018);

      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.Float32BufferAttribute(penPos, 3));
      pGeo.setIndex(penIdx);
      pGeo.computeVertexNormals();
      bucket.geometries.push(pGeo);
      edgePenGeos.push(pGeo);
    }

    for (const c of overlay.fogCoords) {
      const { wx, wz } = hexToWorld(c.x, c.y, cols, rows);
      const cSurfY = getOverlaySurfaceY(c);
      for (const nb of getHexNeighborCoords(c.x, c.y, cols, rows)) {
        if (fogSet.has(`${nb.x},${nb.y}`)) continue;
        const edgeIdx = DIR_TO_HEX_EDGE[nb.dir]!;
        const seamY = Math.max(cSurfY, getOverlaySurfaceY(nb)) + 0.0055;

        const backMesh = new THREE.Mesh(edgeBackingGeos[edgeIdx]!, ivoryBackingMat);
        backMesh.position.set(wx, seamY, wz);
        backMesh.renderOrder = 22;
        backMesh.userData.overlayKind = 'fog_border';
        backMesh.userData.skipGtao = true;
        overlayGroup.add(backMesh);

        const penMesh = new THREE.Mesh(edgePenGeos[edgeIdx]!, doublePenMat);
        penMesh.position.set(wx, seamY + 0.0012, wz);
        penMesh.renderOrder = 23;
        penMesh.userData.overlayKind = 'fog_border';
        penMesh.userData.skipGtao = true;
        overlayGroup.add(penMesh);
      }
    }
  }

  // M5.3：敌方威胁范围一键高亮层（低饱和朱红半透底片 + 虚线外框，位于可移动/可攻击层之下，不遮挡操作反馈）
  if (overlay.dangerCoords && overlay.dangerCoords.length > 0) {
    const dangerHexGeo = buildFlatHexGeometry(0.89 * HEX_RADIUS);
    const dangerFillMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.washiAttack,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    const dVerts = getPointyHexVertices2D(0.88 * HEX_RADIUS);
    const dPos: number[] = [];
    const dIdx: number[] = [];
    for (let edge = 0; edge < 6; edge++) {
      const a = dVerts[edge]!;
      const b = dVerts[(edge + 1) % 6]!;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      const nx = -dz / len;
      const nz = dx / len;
      for (const [t0, t1] of [
        [0.08, 0.42],
        [0.58, 0.92]
      ] as const) {
        appendQuadSegmentXZ(
          dPos,
          dIdx,
          a[0] + dx * t0,
          a[1] + dz * t0,
          a[0] + dx * t1,
          a[1] + dz * t1,
          nx,
          nz,
          0.015
        );
      }
    }
    const dangerBorderGeo = new THREE.BufferGeometry();
    dangerBorderGeo.setAttribute('position', new THREE.Float32BufferAttribute(dPos, 3));
    dangerBorderGeo.setIndex(dIdx);
    dangerBorderGeo.computeVertexNormals();
    const dangerBorderMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.stampRed,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    bucket.geometries.push(dangerHexGeo, dangerBorderGeo);
    bucket.materials.push(dangerFillMat, dangerBorderMat);

    const dangerFillInst = new THREE.InstancedMesh(dangerHexGeo, dangerFillMat, overlay.dangerCoords.length);
    const dangerBorderInst = new THREE.InstancedMesh(dangerBorderGeo, dangerBorderMat, overlay.dangerCoords.length);
    const dangerDummy = new THREE.Object3D();
    overlay.dangerCoords.forEach((c, idx) => {
      const { wx, wz } = hexToWorld(c.x, c.y, cols, rows);
      const y = getOverlaySurfaceY(c) + 0.0022;
      dangerDummy.position.set(wx, y, wz);
      dangerDummy.rotation.set(0, 0, 0);
      dangerDummy.scale.set(1, 1, 1);
      dangerDummy.updateMatrix();
      dangerFillInst.setMatrixAt(idx, dangerDummy.matrix);
      dangerDummy.position.set(wx, y + 0.0008, wz);
      dangerDummy.updateMatrix();
      dangerBorderInst.setMatrixAt(idx, dangerDummy.matrix);
    });
    dangerFillInst.instanceMatrix.needsUpdate = true;
    dangerBorderInst.instanceMatrix.needsUpdate = true;
    dangerFillInst.frustumCulled = false;
    dangerBorderInst.frustumCulled = false;
    dangerFillInst.renderOrder = 16;
    dangerBorderInst.renderOrder = 17;
    dangerFillInst.userData.overlayKind = 'danger_zone';
    dangerBorderInst.userData.overlayKind = 'danger_zone';
    dangerFillInst.userData.skipGtao = true;
    dangerBorderInst.userData.skipGtao = true;
    overlayGroup.add(dangerFillInst, dangerBorderInst);
  }

  // 插件 1（A）：移动预览新开迷雾格高亮内框（提示走出这一步后可新增点亮的格子）
  if (overlay.visionPreviewFogCoords && overlay.visionPreviewFogCoords.length > 0) {
    const previewWaferGeo = buildFlatHexGeometry(0.84 * HEX_RADIUS);
    const previewWaferMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.ivory,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const frameMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.washiPath,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });

    const fVerts = getPointyHexVertices2D(0.86 * HEX_RADIUS);
    const fPos: number[] = [];
    const fIdx: number[] = [];
    for (let edge = 0; edge < 6; edge++) {
      const a = fVerts[edge]!;
      const b = fVerts[(edge + 1) % 6]!;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      const nx = -dz / len;
      const nz = dx / len;
      for (const [t0, t1] of [
        [0.08, 0.40],
        [0.60, 0.92]
      ] as const) {
        appendQuadSegmentXZ(
          fPos,
          fIdx,
          a[0] + dx * t0,
          a[1] + dz * t0,
          a[0] + dx * t1,
          a[1] + dz * t1,
          nx,
          nz,
          0.013
        );
      }
    }
    const frameGeo = new THREE.BufferGeometry();
    frameGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
    frameGeo.setIndex(fIdx);
    frameGeo.computeVertexNormals();
    bucket.geometries.push(previewWaferGeo, frameGeo);
    bucket.materials.push(previewWaferMat, frameMat);

    for (const c of overlay.visionPreviewFogCoords) {
      const { wx, wz } = hexToWorld(c.x, c.y, cols, rows);
      const y = getOverlaySurfaceY(c) + 0.0065;
      const wafer = new THREE.Mesh(previewWaferGeo, previewWaferMat);
      wafer.position.set(wx, y, wz);
      wafer.renderOrder = 24;
      wafer.userData.overlayKind = 'vision_preview';
      wafer.userData.skipGtao = true;
      overlayGroup.add(wafer);

      const frame = new THREE.Mesh(frameGeo, frameMat);
      frame.position.set(wx, y + 0.001, wz);
      frame.renderOrder = 25;
      frame.userData.overlayKind = 'vision_preview';
      frame.userData.skipGtao = true;
      overlayGroup.add(frame);
    }
  }

  // 插件 1（B）：选中/悬停单位或电塔「个体视野范围圈」（粉笔象牙底衬 + 青绿点划线外沿）
  if (overlay.visionRingCoords && overlay.visionRingCoords.length > 0) {
    const ringSet = new Set(overlay.visionRingCoords.map((c) => `${c.x},${c.y}`));
    const ringVerts = getPointyHexVertices2D(0.915 * HEX_RADIUS);
    const ringBackMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.ivory,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });
    const ringTealMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.riverLine,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4
    });
    bucket.materials.push(ringBackMat, ringTealMat);

    const buildRingEdgeDashGeo = (halfThick: number): THREE.BufferGeometry[] => {
      const geos: THREE.BufferGeometry[] = [];
      for (let edge = 0; edge < 6; edge++) {
        const a = ringVerts[edge]!;
        const b = ringVerts[(edge + 1) % 6]!;
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const len = Math.hypot(dx, dz);
        const nx = -dz / len;
        const nz = dx / len;
        const pos: number[] = [];
        const idx: number[] = [];
        for (const [t0, t1] of [
          [0.05, 0.27],
          [0.39, 0.61],
          [0.73, 0.95]
        ] as const) {
          appendQuadSegmentXZ(
            pos,
            idx,
            a[0] + dx * t0,
            a[1] + dz * t0,
            a[0] + dx * t1,
            a[1] + dz * t1,
            nx,
            nz,
            halfThick
          );
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        bucket.geometries.push(g);
        geos.push(g);
      }
      return geos;
    };

    const ringBackGeos = buildRingEdgeDashGeo(0.019);
    const ringTealGeos = buildRingEdgeDashGeo(0.009);

    for (const c of overlay.visionRingCoords) {
      const { wx, wz } = hexToWorld(c.x, c.y, cols, rows);
      const cSurfY = getOverlaySurfaceY(c);
      const neighbors = getHexNeighborCoords(c.x, c.y, cols, rows);
      for (let dir = 0; dir < 6; dir++) {
        const nb = neighbors.find((n) => n.dir === dir);
        if (nb && ringSet.has(`${nb.x},${nb.y}`)) continue;
        const edgeIdx = DIR_TO_HEX_EDGE[dir]!;
        const ringY = Math.max(cSurfY, nb ? getOverlaySurfaceY(nb) : cSurfY) + 0.0085;

        const backMesh = new THREE.Mesh(ringBackGeos[edgeIdx]!, ringBackMat);
        backMesh.position.set(wx, ringY, wz);
        backMesh.renderOrder = 25;
        backMesh.userData.overlayKind = 'vision_ring';
        backMesh.userData.skipGtao = true;
        overlayGroup.add(backMesh);

        const tealMesh = new THREE.Mesh(ringTealGeos[edgeIdx]!, ringTealMat);
        tealMesh.position.set(wx, ringY + 0.0008, wz);
        tealMesh.renderOrder = 26;
        tealMesh.userData.overlayKind = 'vision_ring';
        tealMesh.userData.skipGtao = true;
        overlayGroup.add(tealMesh);
      }
    }
  }

  // 实体桌游配件态战术提示（全数标 skipGtao = true，防止压出黑框）
  const washiGeo = buildFlatHexGeometry(0.89 * HEX_RADIUS);
  bucket.geometries.push(washiGeo);

  const addWashiWafer = (coord: Coord, colorHex: string, opacity: number): void => {
    const { wx, wz } = hexToWorld(coord.x, coord.y, cols, rows);
    const topY = getOverlaySurfaceY(coord);

    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    const mesh = new THREE.Mesh(washiGeo, mat);
    mesh.position.set(wx, topY, wz);
    mesh.renderOrder = 20;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.overlayKind = 'washi';
    mesh.userData.skipGtao = true;
    overlayGroup.add(mesh);
    bucket.materials.push(mat);
  };

  if (overlay.reachableCoords.length > 0) {
    const reachWaferGeo = buildFlatHexGeometry(0.93 * HEX_RADIUS);
    const reachCellRimVerts = getPointyHexVertices2D(0.905 * HEX_RADIUS);
    const cellRimPos: number[] = [];
    const cellRimIdx: number[] = [];
    for (let edge = 0; edge < 6; edge++) {
      const a = reachCellRimVerts[edge]!;
      const b = reachCellRimVerts[(edge + 1) % 6]!;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      appendQuadSegmentXZ(cellRimPos, cellRimIdx, a[0], a[1], b[0], b[1], -dz / len, dx / len, 0.015);
    }
    const cellRimGeo = new THREE.BufferGeometry();
    cellRimGeo.setAttribute('position', new THREE.Float32BufferAttribute(cellRimPos, 3));
    cellRimGeo.setIndex(cellRimIdx);
    cellRimGeo.computeVertexNormals();

    const moveMatA = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.washiMove,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    const moveMatB = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.washiMoveAlt,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    const cellRimMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.washiMoveBorder,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const moveBorderBackMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.ivory,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const moveBorderInkMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.washiMoveBorder,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });

    bucket.geometries.push(reachWaferGeo, cellRimGeo);
    bucket.materials.push(moveMatA, moveMatB, cellRimMat, moveBorderBackMat, moveBorderInkMat);

    const reachSet = new Set<string>();
    overlay.reachableCoords.forEach((c, i) => {
      reachSet.add(`${c.x},${c.y}`);
      const { wx, wz } = hexToWorld(c.x, c.y, cols, rows);
      const topY = getOverlaySurfaceY(c);

      const mesh = new THREE.Mesh(reachWaferGeo, i % 2 === 0 ? moveMatA : moveMatB);
      mesh.position.set(wx, topY, wz);
      mesh.renderOrder = 20;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.userData.overlayKind = 'washi';
      mesh.userData.skipGtao = true;
      overlayGroup.add(mesh);

      const rim = new THREE.Mesh(cellRimGeo, cellRimMat);
      rim.position.set(wx, topY + 0.0012, wz);
      rim.renderOrder = 20;
      rim.userData.overlayKind = 'washi';
      rim.userData.skipGtao = true;
      overlayGroup.add(rim);
    });

    const borderVerts = getPointyHexVertices2D(0.955 * HEX_RADIUS);
    const buildMoveEdgeGeos = (halfThick: number, ext: number): THREE.BufferGeometry[] => {
      const geos: THREE.BufferGeometry[] = [];
      for (let edge = 0; edge < 6; edge++) {
        const a = borderVerts[edge]!;
        const b = borderVerts[(edge + 1) % 6]!;
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const len = Math.hypot(dx, dz);
        const pos: number[] = [];
        const idx: number[] = [];
        appendQuadSegmentXZ(
          pos,
          idx,
          a[0] - dx * ext,
          a[1] - dz * ext,
          b[0] + dx * ext,
          b[1] + dz * ext,
          -dz / len,
          dx / len,
          halfThick
        );
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        bucket.geometries.push(g);
        geos.push(g);
      }
      return geos;
    };
    const moveBackGeos = buildMoveEdgeGeos(0.032, 0.035);
    const moveInkGeos = buildMoveEdgeGeos(0.020, 0.024);

    for (const c of overlay.reachableCoords) {
      const { wx, wz } = hexToWorld(c.x, c.y, cols, rows);
      const cSurfY = getOverlaySurfaceY(c);
      const neighbors = getHexNeighborCoords(c.x, c.y, cols, rows);
      for (let dir = 0; dir < 6; dir++) {
        const nb = neighbors.find((n) => n.dir === dir);
        if (nb && reachSet.has(`${nb.x},${nb.y}`)) continue;
        const edgeIdx = DIR_TO_HEX_EDGE[dir]!;
        const seamY = Math.max(cSurfY, nb ? getOverlaySurfaceY(nb) : cSurfY) + 0.0045;

        const backMesh = new THREE.Mesh(moveBackGeos[edgeIdx]!, moveBorderBackMat);
        backMesh.position.set(wx, seamY, wz);
        backMesh.renderOrder = 21;
        backMesh.userData.overlayKind = 'move_border';
        backMesh.userData.skipGtao = true;
        overlayGroup.add(backMesh);

        const inkMesh = new THREE.Mesh(moveInkGeos[edgeIdx]!, moveBorderInkMat);
        inkMesh.position.set(wx, seamY + 0.0008, wz);
        inkMesh.renderOrder = 22;
        inkMesh.userData.overlayKind = 'move_border';
        inkMesh.userData.skipGtao = true;
        overlayGroup.add(inkMesh);
      }
    }
  }

  if (overlay.attackableCoords.length > 0) {
    const atkFrameVerts = getPointyHexVertices2D(0.88 * HEX_RADIUS);
    const atkPos: number[] = [];
    const atkIdx: number[] = [];
    for (let edge = 0; edge < 6; edge++) {
      const a = atkFrameVerts[edge]!;
      const b = atkFrameVerts[(edge + 1) % 6]!;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      appendQuadSegmentXZ(atkPos, atkIdx, a[0], a[1], b[0], b[1], -dz / len, dx / len, 0.012);
    }
    const atkFrameGeo = new THREE.BufferGeometry();
    atkFrameGeo.setAttribute('position', new THREE.Float32BufferAttribute(atkPos, 3));
    atkFrameGeo.setIndex(atkIdx);
    atkFrameGeo.computeVertexNormals();
    const atkFrameMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.stampRed,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    bucket.geometries.push(atkFrameGeo);
    bucket.materials.push(atkFrameMat);

    for (const c of overlay.attackableCoords) {
      addWashiWafer(c, PAPER_PALETTE.washiAttack, 0.50);
      const { wx, wz } = hexToWorld(c.x, c.y, cols, rows);
      const frame = new THREE.Mesh(atkFrameGeo, atkFrameMat);
      frame.position.set(wx, getOverlaySurfaceY(c) + 0.0022, wz);
      frame.renderOrder = 21;
      frame.userData.overlayKind = 'washi';
      frame.userData.skipGtao = true;
      overlayGroup.add(frame);
    }
  }

  // 指挥官座驾光环虚线边界（诺亚 3 格风暴 / 灰烬男爵 2 格煤烟）
  if (overlay.auraHexes && overlay.auraHexes.length > 0) {
    const auraVerts = getPointyHexVertices2D(0.81 * HEX_RADIUS);
    const auraGeos: THREE.BufferGeometry[] = [];
    for (let edge = 0; edge < 6; edge++) {
      const a = auraVerts[edge]!;
      const b = auraVerts[(edge + 1) % 6]!;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      const nx = -dz / len;
      const nz = dx / len;
      const halfThick = 0.017;
      const pos: number[] = [];
      const indices: number[] = [];
      for (const [t0, t1] of [[0.14, 0.42], [0.58, 0.86]] as const) {
        const p0x = a[0] + dx * t0;
        const p0z = a[1] + dz * t0;
        const p1x = a[0] + dx * t1;
        const p1z = a[1] + dz * t1;
        const base = pos.length / 3;
        pos.push(
          p0x - nx * halfThick,
          0,
          p0z - nz * halfThick,
          p0x + nx * halfThick,
          0,
          p0z + nz * halfThick,
          p1x - nx * halfThick,
          0,
          p1z - nz * halfThick,
          p1x + nx * halfThick,
          0,
          p1z + nz * halfThick
        );
        indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(indices);
      g.computeVertexNormals();
      bucket.geometries.push(g);
      auraGeos.push(g);
    }

    const auraMatByColor = new Map<string, THREE.MeshBasicMaterial>();
    for (const aura of overlay.auraHexes) {
      let mat = auraMatByColor.get(aura.colorHex);
      if (!mat) {
        mat = new THREE.MeshBasicMaterial({
          color: aura.colorHex,
          transparent: true,
          opacity: 0.68,
          depthWrite: false,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1
        });
        bucket.materials.push(mat);
        auraMatByColor.set(aura.colorHex, mat);
      }
      const { wx, wz } = hexToWorld(aura.coord.x, aura.coord.y, cols, rows);
      const topY = getOverlaySurfaceY(aura.coord) + 0.0015;
      for (const dashGeo of auraGeos) {
        const m = new THREE.Mesh(dashGeo, mat);
        m.position.set(wx, topY, wz);
        m.renderOrder = 22;
        m.castShadow = false;
        m.receiveShadow = false;
        m.userData.overlayKind = 'aura';
        m.userData.skipGtao = true;
        overlayGroup.add(m);
      }
    }
  }

  // 朱砂红 #B8342A 橡胶印章虚线 ZOC 六角内圈（每条边由两段实心印条组成，朝 +Y 向上法线，置于 0.87*R 外环安全区）
  if (overlay.zocCoords.length > 0) {
    const zocMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.stampRed,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    bucket.materials.push(zocMat);

    const verts = getPointyHexVertices2D(0.87 * HEX_RADIUS);
    const edgeDashGeos: THREE.BufferGeometry[] = [];
    for (let edge = 0; edge < 6; edge++) {
      const a = verts[edge]!;
      const b = verts[(edge + 1) % 6]!;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      const nx = -dz / len;
      const nz = dx / len;
      const halfThick = 0.024;
      const pos: number[] = [];
      const indices: number[] = [];
      for (const [t0, t1] of [[0.10, 0.43], [0.57, 0.90]] as const) {
        const p0x = a[0] + dx * t0;
        const p0z = a[1] + dz * t0;
        const p1x = a[0] + dx * t1;
        const p1z = a[1] + dz * t1;
        const base = pos.length / 3;
        pos.push(
          p0x - nx * halfThick,
          0,
          p0z - nz * halfThick,
          p0x + nx * halfThick,
          0,
          p0z + nz * halfThick,
          p1x - nx * halfThick,
          0,
          p1z - nz * halfThick,
          p1x + nx * halfThick,
          0,
          p1z + nz * halfThick
        );
        indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(indices);
      g.computeVertexNormals();
      bucket.geometries.push(g);
      edgeDashGeos.push(g);
    }

    for (const c of overlay.zocCoords) {
      const { wx, wz } = hexToWorld(c.x, c.y, cols, rows);
      const topY = getOverlaySurfaceY(c) + 0.002;

      for (const dashGeo of edgeDashGeos) {
        const m = new THREE.Mesh(dashGeo, zocMat);
        m.position.set(wx, topY, wz);
        m.renderOrder = 25;
        m.castShadow = false;
        m.receiveShadow = false;
        m.userData.overlayKind = 'zoc';
        m.userData.skipGtao = true;
        overlayGroup.add(m);
      }
    }
  }

  // 光标悬停薄纸外框
  if (overlay.cursorCoord) {
    const cursorMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.ink,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });
    bucket.materials.push(cursorMat);
    const verts = getPointyHexVertices2D(0.915 * HEX_RADIUS);
    const pos: number[] = [];
    const indices: number[] = [];
    const halfThick = 0.015;
    for (let edge = 0; edge < 6; edge++) {
      const a = verts[edge]!;
      const b = verts[(edge + 1) % 6]!;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      const nx = -dz / len;
      const nz = dx / len;
      const base = pos.length / 3;
      pos.push(
        a[0] - nx * halfThick,
        0,
        a[1] - nz * halfThick,
        a[0] + nx * halfThick,
        0,
        a[1] + nz * halfThick,
        b[0] - nx * halfThick,
        0,
        b[1] - nz * halfThick,
        b[0] + nx * halfThick,
        0,
        b[1] + nz * halfThick
      );
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    const cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    cGeo.setIndex(indices);
    cGeo.computeVertexNormals();
    bucket.geometries.push(cGeo);
    const { wx, wz } = hexToWorld(overlay.cursorCoord.x, overlay.cursorCoord.y, cols, rows);
    const cursorMesh = new THREE.Mesh(cGeo, cursorMat);
    cursorMesh.position.set(wx, getOverlaySurfaceY(overlay.cursorCoord) + 0.004, wz);
    cursorMesh.renderOrder = 28;
    cursorMesh.userData.overlayKind = 'cursor';
    cursorMesh.userData.skipGtao = true;
    overlayGroup.add(cursorMesh);
  }

  // 2.5mm（0.028）实体挤出卡纸折线路径带与立体箭头（保持高亮明快、不受迷雾褪色）
  if (overlay.pathCoords.length >= 2) {
    const arrowMat = mats.paper(PAPER_PALETTE.washiPath, { flat: true, roughness: 0.9, fogImmune: true });
    const arrowRimMat = mats.paper(PAPER_PALETTE.ivory, { flat: true, roughness: 0.9, fogImmune: true });
    const ribbonThick = 0.028;

    const getTopY = (c: Coord): number => getOverlaySurfaceY(c) + 0.004;

    for (let i = 0; i < overlay.pathCoords.length - 1; i++) {
      const c0 = overlay.pathCoords[i]!;
      const c1 = overlay.pathCoords[i + 1]!;
      const p0 = hexToWorld(c0.x, c0.y, cols, rows);
      const p1 = hexToWorld(c1.x, c1.y, cols, rows);
      const dx = p1.wx - p0.wx;
      const dz = p1.wz - p0.wz;
      const dist = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);
      const yMid = Math.max(getTopY(c0), getTopY(c1)) + ribbonThick * 0.5;
      const isLast = i === overlay.pathCoords.length - 2;
      const shaftLen = isLast ? Math.max(0.2, dist - 0.16) : dist + 0.06;
      const shaftOffset = isLast ? -0.08 : 0;

      const shaft = addPaperMesh(
        overlayGroup,
        new THREE.BoxGeometry(0.145, ribbonThick, shaftLen),
        arrowMat,
        bucket,
        false,
        true
      );
      shaft.position.set(
        (p0.wx + p1.wx) * 0.5 + Math.sin(angle) * shaftOffset,
        yMid,
        (p0.wz + p1.wz) * 0.5 + Math.cos(angle) * shaftOffset
      );
      shaft.rotation.y = angle;
      shaft.userData.overlayKind = 'path';
      shaft.userData.skipGtao = true;

      if (isLast) {
        const headShape = new THREE.Shape();
        headShape.moveTo(0, 0.24);
        headShape.lineTo(-0.22, -0.08);
        headShape.lineTo(0.22, -0.08);
        headShape.closePath();

        const headGeo = applyVertexCreviceAO(
          new THREE.ExtrudeGeometry(headShape, {
            depth: ribbonThick,
            bevelEnabled: true,
            bevelThickness: 0.004,
            bevelSize: 0.005,
            bevelSegments: 1
          }),
          { minAo: 0.86 }
        );
        headGeo.rotateX(Math.PI * 0.5);
        const head = addPaperMesh(overlayGroup, headGeo, arrowMat, bucket, false, true);
        head.position.set(
          p1.wx - Math.sin(angle) * 0.04,
          yMid + ribbonThick * 0.52,
          p1.wz - Math.cos(angle) * 0.04
        );
        head.rotation.y = angle;
        head.userData.overlayKind = 'path';
        head.userData.skipGtao = true;

        const baseNode = addPaperMesh(
          overlayGroup,
          new THREE.BoxGeometry(0.18, ribbonThick * 0.6, 0.18),
          arrowRimMat,
          bucket,
          false,
          true
        );
        const startPt = hexToWorld(overlay.pathCoords[0]!.x, overlay.pathCoords[0]!.y, cols, rows);
        baseNode.position.set(startPt.wx, getTopY(overlay.pathCoords[0]!) + 0.008, startPt.wz);
        baseNode.userData.overlayKind = 'path';
        baseNode.userData.skipGtao = true;
      }
    }
  }

  // 7. 铁轨 Boss 炮击警戒环（红印虚框 + 危险薄纱底衬）
  if (overlay.telegraphCoords && overlay.telegraphCoords.length > 0) {
    const warnFillMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.stampRed,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    const warnRingMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.stampRed,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    bucket.materials.push(warnFillMat, warnRingMat);

    const fillPts = getPointyHexVertices2D(0.76 * HEX_RADIUS);
    const fillPos: number[] = [0, 0, 0];
    const fillIndices: number[] = [];
    for (const [vx, vz] of fillPts) {
      fillPos.push(vx, 0, vz);
    }
    for (let i = 0; i < 6; i++) {
      fillIndices.push(0, 1 + ((i + 1) % 6), 1 + i);
    }
    const fillGeo = new THREE.BufferGeometry();
    fillGeo.setAttribute('position', new THREE.Float32BufferAttribute(fillPos, 3));
    fillGeo.setIndex(fillIndices);
    fillGeo.computeVertexNormals();
    bucket.geometries.push(fillGeo);

    const ringOuter = getPointyHexVertices2D(0.86 * HEX_RADIUS);
    const ringInner = getPointyHexVertices2D(0.72 * HEX_RADIUS);
    const ringPos: number[] = [];
    const ringIndices: number[] = [];
    for (let i = 0; i < 6; i++) {
      const o0 = ringOuter[i]!;
      const o1 = ringOuter[(i + 1) % 6]!;
      const in0 = ringInner[i]!;
      const in1 = ringInner[(i + 1) % 6]!;
      const base = ringPos.length / 3;
      ringPos.push(
        in0[0], 0, in0[1],
        o0[0], 0, o0[1],
        in1[0], 0, in1[1],
        o1[0], 0, o1[1]
      );
      ringIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    const ringGeo = new THREE.BufferGeometry();
    ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(ringPos, 3));
    ringGeo.setIndex(ringIndices);
    ringGeo.computeVertexNormals();
    bucket.geometries.push(ringGeo);

    for (const tc of overlay.telegraphCoords) {
      const { wx, wz } = hexToWorld(tc.x, tc.y, cols, rows);
      const topY = getOverlaySurfaceY(tc) + 0.004;
      const fillMesh = new THREE.Mesh(fillGeo, warnFillMat);
      fillMesh.position.set(wx, topY, wz);
      fillMesh.renderOrder = 24;
      fillMesh.castShadow = false;
      fillMesh.receiveShadow = false;
      fillMesh.userData.overlayKind = 'boss_telegraph';
      fillMesh.userData.skipGtao = true;
      overlayGroup.add(fillMesh);

      const ringMesh = new THREE.Mesh(ringGeo, warnRingMat);
      ringMesh.position.set(wx, topY + 0.001, wz);
      ringMesh.renderOrder = 24;
      ringMesh.castShadow = false;
      ringMesh.receiveShadow = false;
      ringMesh.userData.overlayKind = 'boss_telegraph';
      ringMesh.userData.skipGtao = true;
      overlayGroup.add(ringMesh);
    }
  }

  return overlayGroup;
}

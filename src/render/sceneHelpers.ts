import * as THREE from 'three';
import type {
  BossPartId,
  Coord,
  FactionId,
  TerrainId,
  UnitState,
  UnitTypeId
} from '../core/types';
import { hashTile } from './BoardPaperComposer';
import type { CardstockAnimatedItem } from './CardstockDioramaBuilder';
import type { CardstockDisposableBucket } from './CardstockMaterial';
import type { CardstockTerrainModelKind, CardstockUnitMountOffset } from './CardstockModels';
import { MATCH_CAMERA_FOV_DEG } from './attractTour';
import type { FlapSpring } from './flapSpring';
import { getBoardWorldBounds } from './hexGeometry';
import { PAPER_PALETTE, type BiomeDeskId } from './palette';
import { zoomFactorToDistanceDivisor } from './tacticalFocus';

export type TurntableAngle = 'front' | 'top' | 'macro';

export interface TurntableShotSpec {
  readonly category: 'terrain' | 'unit' | 'boss';
  readonly id: string;
  readonly faction?: FactionId;
  readonly angle?: TurntableAngle;
  readonly biome?: BiomeDeskId;
  readonly yawDeg?: number;
}

export const TURNTABLE_MODEL_INVENTORY: {
  readonly terrain: readonly CardstockTerrainModelKind[];
  readonly unit: readonly UnitTypeId[];
  readonly boss: readonly BossPartId[];
} = {
  terrain: [
    'mountain_a',
    'mountain_b',
    'forest_a',
    'forest_b',
    'factory',
    'hq',
    'com_tower',
    'city',
    'airport',
    'pipe_wall',
    'pipe_seam',
    'mud'
  ],
  unit: ['INF', 'EXO', 'SCT', 'SUP', 'LT', 'HOV', 'WLK', 'LEV', 'HOW', 'KAT', 'FLK', 'GUN'],
  boss: ['engine', 'boiler', 'turret']
};

export type SceneViewMode = 'match' | 'diorama' | 'catalog' | 'welcome_book' | 'turntable';
export type IntegerZoom = 1 | 2 | 3;
export type CameraPitch = 46 | 58;

export interface MatchRenderOverlay {
  readonly reachableCoords: readonly Coord[];
  readonly attackableCoords: readonly Coord[];
  readonly zocCoords: readonly Coord[];
  readonly pathCoords: readonly Coord[];
  readonly auraHexes?: ReadonlyArray<{ readonly coord: Coord; readonly colorHex: string }>;
  readonly fogCoords?: ReadonlyArray<Coord>;
  readonly visionRingCoords?: ReadonlyArray<Coord>;
  readonly visionPreviewFogCoords?: ReadonlyArray<Coord>;
  readonly telegraphCoords?: ReadonlyArray<Coord>;
  readonly dangerCoords?: ReadonlyArray<Coord>;
  readonly cursorCoord: Coord | null;
  readonly pendingUnitOverride?: {
    readonly unitId: string;
    readonly pos: Coord;
    readonly hullYaw?: number;
    readonly turretYaw?: number;
  } | null;
}

export const DEFAULT_PITCH_DEG: CameraPitch = 46;
export const DEFAULT_YAW_DEG = 0;
export const CAMERA_FOV_DEG = MATCH_CAMERA_FOV_DEG;
export const LAYER_TO_WORLD_Y = 0.022;

export function getTerrainSurfaceLayers(terrain: TerrainId): number {
  switch (terrain) {
    case 'river':
    case 'mud':
      return 1;
    case 'road':
    case 'drawbridge':
      return 4;
    case 'mountain':
      return 10;
    case 'forest':
    case 'city':
    case 'factory':
    case 'airport':
    case 'hq':
    case 'com_tower':
      return 4;
    default:
      return 2;
  }
}

export function getUnitBadgeTopLayers(unitType: UnitTypeId, terrain: TerrainId): number {
  const base = getTerrainSurfaceLayers(terrain);
  if (unitType === 'GUN') return base + 36;
  if (unitType === 'LEV' || unitType === 'WLK') return base + 26;
  return base + 20;
}

export function computeCameraDistance(
  cols: number,
  rows: number,
  aspect: number,
  pitchDeg: number,
  zoomFactor: number,
  useHexBounds = true,
  fovDeg = CAMERA_FOV_DEG
): number {
  const safeAspect = Math.max(0.6, aspect);
  const tanHalfFov = Math.tan(((fovDeg * 0.5) * Math.PI) / 180);
  const sinPitch = Math.sin((pitchDeg * Math.PI) / 180);
  const effectiveW = useHexBounds ? getBoardWorldBounds(cols, rows).width + 1.4 : cols + 2.2;
  const effectiveH = useHexBounds ? getBoardWorldBounds(cols, rows).depth + 1.0 : rows + 1.8;
  const dW = effectiveW / 0.86 / (2 * tanHalfFov * safeAspect);
  const dH = (effectiveH * sinPitch + 1.4) / 0.80 / (2 * tanHalfFov);
  const d1x = Math.max(12, dW, dH);
  return d1x / zoomFactorToDistanceDivisor(zoomFactor);
}

export interface UnitAnimBinding {
  readonly unitId: string;
  readonly root: THREE.Group;
  readonly hullPivot: THREE.Group;
  readonly turretPivot: THREE.Group | null;
  readonly contactDecal: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  baseScale: number;
  hasYawOverride: boolean;
  mode: 'static' | 'idle_rock' | 'hover';
  readonly phase: number;
  readonly damageRollZ?: number;
}

export interface MutableUnitPickTarget3D {
  coord: Coord;
  readonly object: THREE.Object3D;
  readonly isAirborne: boolean;
  readonly isTallTarget?: boolean;
  readonly worldCenter: THREE.Vector3;
  readonly boundingRadius: number;
}

export interface TileTerrainCacheEntry {
  readonly sig: string;
  readonly objects: readonly THREE.Object3D[];
  readonly anims: readonly CardstockAnimatedItem[];
  readonly beacons: readonly THREE.Mesh[];
  readonly bucket: CardstockDisposableBucket;
  readonly ownerFaction?: FactionId | 'neutral';
  readonly captureFlag?: THREE.Group | null;
}

export interface BuiltUnitRecord {
  readonly unit: UnitState;
  readonly isReadyActive: boolean;
  readonly root: THREE.Group;
  readonly hullPivot: THREE.Group;
  readonly turretPivot: THREE.Group | null;
  readonly readyRings: readonly THREE.Mesh[];
  readonly pickTarget: MutableUnitPickTarget3D;
  readonly animBinding: UnitAnimBinding;
}

export interface TerrainSurfaceEntry {
  readonly baseY: number;
  readonly mountOffset: CardstockUnitMountOffset;
}

export interface FogPeelAnimItem {
  readonly anchor: THREE.Group;
  readonly hinge: THREE.Group;
  readonly baseY: number;
  readonly paperMat: THREE.MeshBasicMaterial;
  readonly inkMat: THREE.MeshBasicMaterial;
  readonly geometries: THREE.BufferGeometry[];
  readonly spring: FlapSpring;
  ageSec: number;
}

export interface DyingUnitStandIn {
  readonly unitId: string;
  readonly root: THREE.Group;
  readonly hullPivot: THREE.Group;
  readonly contactDecal: THREE.Mesh;
  readonly baseX: number;
  readonly baseY: number;
  readonly baseZ: number;
  remainingSec: number;
  readonly bucket: CardstockDisposableBucket;
}

export function createDisposableBucket(): CardstockDisposableBucket {
  return { geometries: [], materials: [], textures: [] };
}

export function disposeBucket(bucket: CardstockDisposableBucket): void {
  for (const m of bucket.materials) m.dispose();
  for (const g of bucket.geometries) g.dispose();
  for (const t of bucket.textures) t.dispose();
  bucket.materials.length = 0;
  bucket.geometries.length = 0;
  bucket.textures.length = 0;
}

export function clearObject3DGroup(group: THREE.Group): void {
  while (group.children.length > 0) {
    const child = group.children[group.children.length - 1];
    if (!child) break;
    group.remove(child);
  }
}

export function mapTerrainToModelKind(
  terrain: TerrainId,
  gx: number,
  gy: number
): CardstockTerrainModelKind | null {
  switch (terrain) {
    case 'mountain':
      return hashTile(gx, gy, 5) > 0.5 ? 'mountain_b' : 'mountain_a';
    case 'forest':
      return hashTile(gx, gy, 9) > 0.5 ? 'forest_b' : 'forest_a';
    case 'factory':
    case 'hq':
    case 'com_tower':
    case 'city':
    case 'airport':
    case 'pipe_wall':
    case 'pipe_seam':
    case 'mud':
      return terrain;
    default:
      return null;
  }
}

export function getFactionReadyAccentHex(faction: FactionId | 'neutral'): string {
  return faction === 'neutral'
    ? PAPER_PALETTE.factions.amber[1]
    : PAPER_PALETTE.factions[faction][1];
}

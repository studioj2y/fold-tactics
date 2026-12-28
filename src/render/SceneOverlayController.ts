import * as THREE from 'three';
import type { Coord, FactionId, GameState, TileState } from '../core/types';
import type { CardstockMaterialLibrary } from './CardstockMaterial';
import { buildHexTacticalOverlay, type HexBoardTileInput } from './HexBoardMeshBuilder';
import { FlapSpring } from './flapSpring';
import { mergeTransparentOverlayMeshes } from './geometryBatch';
import { HEX_RADIUS, HEX_SLAB_HEIGHT, getPointyHexVertices2D, hexToWorld } from './hexGeometry';
import { PAPER_PALETTE } from './palette';
import {
  clearObject3DGroup,
  createDisposableBucket,
  disposeBucket,
  type FogPeelAnimItem,
  type MatchRenderOverlay,
  type TerrainSurfaceEntry
} from './sceneHelpers';

export interface SceneOverlayHost {
  ensureCardstockLibrary(): CardstockMaterialLibrary;
  toBoardTileInputs(
    tiles: readonly (readonly TileState[])[],
    players: readonly { readonly faction: FactionId }[]
  ): HexBoardTileInput[];
  getTerrainSurface(key: string): TerrainSurfaceEntry | undefined;
}

/**
 * 战术覆盖层、光标框与揭雾翻纸动画专职控制器：
 * 负责静/动态覆盖层的缓存签名 diff、合批透明网格（零多余 Draw Call）及按需揭雾翻页弹簧。
 */
export class SceneOverlayController {
  public readonly overlayGroup = new THREE.Group();
  public readonly staticOverlayGroup = new THREE.Group();
  public readonly dynamicOverlayGroup = new THREE.Group();
  public readonly showcaseOverlayGroup = new THREE.Group();
  public readonly cursorGroup = new THREE.Group();
  public readonly fogPeelGroup = new THREE.Group();

  private readonly staticOverlayDisposables = createDisposableBucket();
  private readonly dynamicOverlayDisposables = createDisposableBucket();
  private readonly cursorDisposables = createDisposableBucket();

  private cursorMesh: THREE.Mesh | null = null;
  private fogPeelItems: FogPeelAnimItem[] = [];
  private lastFogMaskKey = '';
  private lastStaticOverlayKey = '';
  private lastDynamicOverlayKey = '';
  private lastFogTrackOwner: number | null = null;
  private lastFogKeySet = new Set<string>();
  private lastWasFullBoardCurtain = false;

  constructor(private readonly host: SceneOverlayHost) {
    this.overlayGroup.userData.skipGtao = true;
    this.staticOverlayGroup.userData.skipGtao = true;
    this.dynamicOverlayGroup.userData.skipGtao = true;
    this.showcaseOverlayGroup.userData.skipGtao = true;
    this.cursorGroup.userData.skipGtao = true;
    this.fogPeelGroup.userData.skipGtao = true;

    this.overlayGroup.add(this.staticOverlayGroup);
    this.overlayGroup.add(this.dynamicOverlayGroup);
    this.overlayGroup.add(this.showcaseOverlayGroup);
  }

  public hasActiveFogPeels(): boolean {
    return this.fogPeelItems.length > 0;
  }

  public clearFogPeelItems(): void {
    for (const item of this.fogPeelItems) {
      this.fogPeelGroup.remove(item.anchor);
      item.paperMat.dispose();
      item.inkMat.dispose();
      for (const g of item.geometries) {
        g.dispose();
      }
    }
    this.fogPeelItems = [];
  }

  public resetCacheKeys(): void {
    this.lastFogMaskKey = '';
    this.lastStaticOverlayKey = '';
    this.lastDynamicOverlayKey = '';
  }

  public clearAll(): void {
    clearObject3DGroup(this.staticOverlayGroup);
    clearObject3DGroup(this.dynamicOverlayGroup);
    clearObject3DGroup(this.showcaseOverlayGroup);
    clearObject3DGroup(this.cursorGroup);
    this.cursorMesh = null;
    this.clearFogPeelItems();
    this.lastFogTrackOwner = null;
    this.lastFogKeySet.clear();
    this.lastWasFullBoardCurtain = false;
    this.lastFogMaskKey = '';
    this.lastStaticOverlayKey = '';
    this.lastDynamicOverlayKey = '';
    disposeBucket(this.staticOverlayDisposables);
    disposeBucket(this.dynamicOverlayDisposables);
    disposeBucket(this.cursorDisposables);
  }

  public updateCursorMesh(state: GameState, cursorCoord: Coord | null): void {
    if (!cursorCoord) {
      if (this.cursorMesh) {
        this.cursorMesh.visible = false;
      }
      return;
    }
    if (!this.cursorMesh) {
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
      this.cursorDisposables.geometries.push(cGeo);
      this.cursorDisposables.materials.push(cursorMat);
      const mesh = new THREE.Mesh(cGeo, cursorMat);
      mesh.renderOrder = 28;
      mesh.userData.overlayKind = 'cursor';
      mesh.userData.skipGtao = true;
      this.cursorGroup.add(mesh);
      this.cursorMesh = mesh;
    }
    const { wx, wz } = hexToWorld(cursorCoord.x, cursorCoord.y, state.width, state.height);
    const surfY =
      this.host.getTerrainSurface(`${cursorCoord.x},${cursorCoord.y}`)?.baseY ??
      HEX_SLAB_HEIGHT + 0.018;
    this.cursorMesh.position.set(wx, surfY + 0.004, wz);
    this.cursorMesh.visible = true;
  }

  public rebuildMatchOverlays(state: GameState, overlay: MatchRenderOverlay): Coord | null {
    const focalOverrideCoord =
      overlay.pendingUnitOverride?.pos ??
      (overlay.pathCoords.length > 0
        ? overlay.pathCoords[overlay.pathCoords.length - 1]!
        : overlay.cursorCoord);

    this.updateCursorMesh(state, overlay.cursorCoord);

    const auraHexes = overlay.auraHexes ?? [];
    const fogCoords = overlay.fogCoords ?? [];
    const visionRingCoords = overlay.visionRingCoords ?? [];
    const visionPreviewFogCoords = overlay.visionPreviewFogCoords ?? [];
    const telegraphCoords = overlay.telegraphCoords ?? [];
    const dangerCoords = overlay.dangerCoords ?? [];

    const fogKey = fogCoords.map((c) => `${c.x},${c.y}`).join(';');
    if (fogKey !== this.lastFogMaskKey) {
      this.lastFogMaskKey = fogKey;
      const mats = this.host.ensureCardstockLibrary();
      mats.updateFogMask(state.width, state.height, fogCoords);
    }

    const staticKey = [
      overlay.reachableCoords.map((c) => `${c.x},${c.y}`).join(';'),
      auraHexes.map((a) => `${a.coord.x},${a.coord.y}:${a.colorHex}`).join(';'),
      fogKey
    ].join('|');

    if (staticKey !== this.lastStaticOverlayKey) {
      this.lastStaticOverlayKey = staticKey;
      clearObject3DGroup(this.staticOverlayGroup);
      disposeBucket(this.staticOverlayDisposables);
      const hasStatic =
        overlay.reachableCoords.length > 0 || auraHexes.length > 0 || fogCoords.length > 0;
      if (hasStatic) {
        const mats = this.host.ensureCardstockLibrary();
        const builtStatic = buildHexTacticalOverlay({
          cols: state.width,
          rows: state.height,
          tiles: this.host.toBoardTileInputs(state.tiles, state.players),
          overlay: {
            reachableCoords: overlay.reachableCoords,
            attackableCoords: [],
            zocCoords: [],
            pathCoords: [],
            auraHexes,
            fogCoords,
            visionRingCoords: [],
            visionPreviewFogCoords: []
          },
          mats,
          bucket: this.staticOverlayDisposables
        });
        mergeTransparentOverlayMeshes(builtStatic, this.staticOverlayDisposables);
        this.staticOverlayGroup.add(builtStatic);
      }
    }

    const dynamicKey = [
      overlay.attackableCoords.map((c) => `${c.x},${c.y}`).join(';'),
      overlay.zocCoords.map((c) => `${c.x},${c.y}`).join(';'),
      overlay.pathCoords.map((c) => `${c.x},${c.y}`).join(';'),
      visionRingCoords.map((c) => `${c.x},${c.y}`).join(';'),
      visionPreviewFogCoords.map((c) => `${c.x},${c.y}`).join(';'),
      telegraphCoords.map((c) => `${c.x},${c.y}`).join(';'),
      dangerCoords.map((c) => `${c.x},${c.y}`).join(';')
    ].join('|');

    if (dynamicKey !== this.lastDynamicOverlayKey) {
      this.lastDynamicOverlayKey = dynamicKey;
      clearObject3DGroup(this.dynamicOverlayGroup);
      disposeBucket(this.dynamicOverlayDisposables);
      const hasDynamic =
        overlay.attackableCoords.length > 0 ||
        overlay.zocCoords.length > 0 ||
        overlay.pathCoords.length > 0 ||
        visionRingCoords.length > 0 ||
        visionPreviewFogCoords.length > 0 ||
        telegraphCoords.length > 0 ||
        dangerCoords.length > 0;
      if (hasDynamic) {
        const mats = this.host.ensureCardstockLibrary();
        const builtDynamic = buildHexTacticalOverlay({
          cols: state.width,
          rows: state.height,
          tiles: this.host.toBoardTileInputs(state.tiles, state.players),
          overlay: {
            reachableCoords: [],
            attackableCoords: overlay.attackableCoords,
            zocCoords: overlay.zocCoords,
            pathCoords: overlay.pathCoords,
            auraHexes: [],
            fogCoords: [],
            visionRingCoords,
            visionPreviewFogCoords,
            telegraphCoords,
            dangerCoords
          },
          mats,
          bucket: this.dynamicOverlayDisposables
        });
        mergeTransparentOverlayMeshes(builtDynamic, this.dynamicOverlayDisposables);
        this.dynamicOverlayGroup.add(builtDynamic);
      }
    }

    return focalOverrideCoord;
  }

  private createFogPeelFlapItem(
    coord: Coord,
    cols: number,
    rows: number,
    centroidX: number,
    centroidZ: number,
    delaySec: number,
    jitter: number
  ): FogPeelAnimItem {
    const { wx, wz } = hexToWorld(coord.x, coord.y, cols, rows);
    const baseY =
      (this.host.getTerrainSurface(`${coord.x},${coord.y}`)?.baseY ?? HEX_SLAB_HEIGHT + 0.018) +
      0.008;
    const dx = wx - centroidX;
    const dz = wz - centroidZ;
    const yaw = Math.hypot(dx, dz) > 1e-4 ? Math.atan2(dx, dz) : 0;

    const anchor = new THREE.Group();
    anchor.position.set(wx, baseY, wz);
    anchor.rotation.y = yaw;
    anchor.userData.skipGtao = true;

    const hingeOffset = 0.46 * HEX_RADIUS;
    const hinge = new THREE.Group();
    hinge.position.set(0, 0, hingeOffset);
    hinge.userData.skipGtao = true;
    anchor.add(hinge);

    const verts = getPointyHexVertices2D(0.92 * HEX_RADIUS);
    const pos: number[] = [0, 0, 0];
    const idx: number[] = [];
    for (const [vx, vz] of verts) {
      pos.push(vx, 0, vz);
    }
    for (let i = 0; i < 6; i++) {
      idx.push(0, 1 + ((i + 1) % 6), 1 + i);
    }
    const hexGeo = new THREE.BufferGeometry();
    hexGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    hexGeo.setIndex(idx);
    hexGeo.computeVertexNormals();

    const stripGeo = new THREE.BoxGeometry(HEX_RADIUS * 1.12, 0.002, 0.012);

    const paperMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.deskWood,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const inkMat = new THREE.MeshBasicMaterial({
      color: PAPER_PALETTE.ink,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    const flapMesh = new THREE.Mesh(hexGeo, paperMat);
    flapMesh.position.set(0, 0, -hingeOffset);
    flapMesh.rotation.y = -yaw;
    flapMesh.renderOrder = 29;
    flapMesh.userData.skipGtao = true;

    for (const offset of [-0.12, 0.12] as const) {
      const strip = new THREE.Mesh(stripGeo, inkMat);
      strip.position.set(offset, 0.0015, offset * 0.5);
      strip.rotation.y = Math.PI * 0.25;
      strip.renderOrder = 30;
      strip.userData.skipGtao = true;
      flapMesh.add(strip);
    }

    hinge.add(flapMesh);
    this.fogPeelGroup.add(anchor);

    const spring = new FlapSpring({ p: 0, size: 0.30, jitter, delaySec });
    spring.set(1);

    return {
      anchor,
      hinge,
      baseY,
      paperMat,
      inkMat,
      geometries: [hexGeo, stripGeo],
      spring,
      ageSec: 0
    };
  }

  public updateFogPeelTransitions(
    state: GameState,
    fogCoords: ReadonlyArray<Coord>,
    allowSpawn: boolean
  ): void {
    const totalTiles = state.width * state.height;
    const isFullBoardCurtain = totalTiles > 0 && fogCoords.length >= totalTiles;
    const nextFogSet = new Set(fogCoords.map((c) => `${c.x},${c.y}`));

    if (
      allowSpawn &&
      this.lastFogTrackOwner === state.activePlayer &&
      !this.lastWasFullBoardCurtain &&
      !isFullBoardCurtain &&
      this.lastFogKeySet.size > 0
    ) {
      const revealed: Coord[] = [];
      for (const k of this.lastFogKeySet) {
        if (!nextFogSet.has(k)) {
          const [xs, ys] = k.split(',');
          revealed.push({ x: Number(xs), y: Number(ys) });
        }
      }
      if (revealed.length >= 1 && revealed.length <= 64) {
        let sumX = 0;
        let sumZ = 0;
        const pts = revealed.map((c) => {
          const w = hexToWorld(c.x, c.y, state.width, state.height);
          sumX += w.wx;
          sumZ += w.wz;
          return { c, wx: w.wx, wz: w.wz };
        });
        const cx = sumX / pts.length;
        const cz = sumZ / pts.length;
        pts.sort((a, b) => Math.hypot(a.wx - cx, a.wz - cz) - Math.hypot(b.wx - cx, b.wz - cz));
        const capped = pts.slice(0, 28);
        capped.forEach((entry, idx) => {
          const item = this.createFogPeelFlapItem(
            entry.c,
            state.width,
            state.height,
            cx,
            cz,
            Math.min(0.14, idx * 0.012),
            (idx % 3) - 1
          );
          this.fogPeelItems.push(item);
        });
      }
    }

    this.lastFogTrackOwner = state.activePlayer;
    this.lastFogKeySet = nextFogSet;
    this.lastWasFullBoardCurtain = isFullBoardCurtain;
  }

  public stepFogPeels(dt: number): void {
    for (let i = this.fogPeelItems.length - 1; i >= 0; i--) {
      const item = this.fogPeelItems[i]!;
      item.ageSec += dt;
      const p = item.spring.step(dt);
      const clampedP = Math.max(0, Math.min(1.25, p));
      item.hinge.rotation.x = clampedP * 1.82;
      item.anchor.position.y = item.baseY + clampedP * 0.14;
      const fade = 1 - Math.max(0, Math.min(1, (clampedP - 0.42) / 0.56));
      item.paperMat.opacity = 0.9 * fade;
      item.inkMat.opacity = 0.65 * fade;
      if (item.ageSec > 0.55 || (item.spring.atRest && item.spring.p >= 0.96)) {
        this.fogPeelGroup.remove(item.anchor);
        item.paperMat.dispose();
        item.inkMat.dispose();
        for (const g of item.geometries) {
          g.dispose();
        }
        this.fogPeelItems.splice(i, 1);
      }
    }
  }
}

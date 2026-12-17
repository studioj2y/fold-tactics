import * as THREE from 'three';
import {
  CardstockMaterialLibrary,
  type CardstockDisposableBucket
} from './CardstockMaterial';
import {
  buildCardstockTerrainProp,
  buildCardstockUnitModel,
  type CardstockUnitMountOffset,
  type StageATerrainModelKind,
  type StageAUnitModelKind
} from './CardstockModels';
import {
  buildHexPopUpBookBoard,
  selectBoardLanternAnchors,
  type HexBoardTileInput,
  type RiverAnimatedItem
} from './HexBoardMeshBuilder';
import {
  HEX_DIR_ANGLES_RAD,
  HEX_ROAD_RISE,
  HEX_SLAB_HEIGHT,
  getBoardWorldBounds,
  getHexNeighborCoords,
  hexToWorld,
  sampleMildBookArchY
} from './hexGeometry';
import { PAPER_LIGHTING, PAPER_WEATHER_MOODS, type BiomeDeskId } from './palette';
import { resolveTerrainPartAnimKind, type PaperLifeAnimatedItem } from './paperLife';
import type { Coord, FactionId, TerrainId } from '../core/types';

export type CardstockAnimatedItem = PaperLifeAnimatedItem;

export interface CardstockDioramaResult {
  readonly cols: number;
  readonly rows: number;
  readonly animatedItems: readonly CardstockAnimatedItem[];
  readonly riverAnimItems: readonly RiverAnimatedItem[];
}

export function buildCardstockDioramaShowcase(
  stageGroup: THREE.Group,
  terrainGroup: THREE.Group,
  overlayGroup: THREE.Group,
  unitsGroup: THREE.Group,
  mats: CardstockMaterialLibrary,
  bucket: CardstockDisposableBucket,
  biomeId: BiomeDeskId = 'default'
): CardstockDioramaResult {
  const cols = 11;
  const rows = 8;
  const bounds = getBoardWorldBounds(cols, rows);
  const spreadHalfW = bounds.width * 0.5 + 0.48;
  const animatedItems: CardstockAnimatedItem[] = [];

  // 摄影棚 3200K 暖棚多灯布光（适度压低直射/环境光防米白纸砖过曝发白）
  const hemi = new THREE.HemisphereLight(
    PAPER_LIGHTING.hemiSkyHex,
    PAPER_LIGHTING.hemiGroundHex,
    0.62
  );
  stageGroup.add(hemi);

  const keyLight = new THREE.DirectionalLight(PAPER_LIGHTING.keyHex, 2.35);
  keyLight.position.set(-10.5, 11.2, 6.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -9.5;
  keyLight.shadow.camera.right = 9.5;
  keyLight.shadow.camera.top = 7.5;
  keyLight.shadow.camera.bottom = -7.5;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 28;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.012;
  stageGroup.add(keyLight);
  mats.updateKeyDirection(keyLight.position);

  const fillLight = new THREE.DirectionalLight(PAPER_LIGHTING.fillHex, 0.58);
  fillLight.position.set(7.5, 5.5, 8.2);
  stageGroup.add(fillLight);

  // 11×8 尖顶六角沙盘剧本（复刻并升级 G0 构图：连续下沉水彩河 + 3D 拱桥 + 山林工厂高塔 + 红蓝对峙与 ZOC）
  const terrainMap = new Map<string, { terrain: TerrainId; owner: FactionId | 'neutral' }>();
  const setTile = (gx: number, gy: number, terrain: TerrainId, owner: FactionId | 'neutral' = 'neutral') => {
    terrainMap.set(`${gx},${gy}`, { terrain, owner });
  };

  // 中央连续 1 步相邻水彩河道（gx = 5，gy = 0..7）+ 跨河 3D 象牙拱桥 (5,3)
  for (let ry = 0; ry < rows; ry++) {
    setTile(5, ry, ry === 3 ? 'drawbridge' : 'river');
  }

  // 6 向严格 1 步相邻牛皮纸公路环线（贯通西岸弯道+Y型岔口+工厂 <-> 拱桥 <-> 东岸Y型岔口+高塔+弯道）
  for (const [rx, ry] of [
    [1, 4],
    [2, 4],
    [2, 3],
    [3, 3],
    [4, 3],
    [6, 3],
    [7, 3],
    [8, 4],
    [9, 4]
  ] as const) {
    setTile(rx, ry, 'road');
  }

  // 山峰与森林连片外廓（「群山连绵」+「大型森林」+ 单位进驻伏击林/占领高塔/山地侦察）
  for (const [mx, my] of [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
    [8, 0],
    [9, 0],
    [10, 0],
    [9, 1],
    [10, 1]
  ] as const) {
    setTile(mx, my, 'mountain');
  }
  for (const [fx, fy] of [
    [3, 0],
    [4, 0],
    [3, 1],
    [4, 1],
    [6, 0],
    [7, 0],
    [6, 1],
    [0, 2],
    [3, 4],
    [4, 7],
    [9, 5],
    [10, 5]
  ] as const) {
    setTile(fx, fy, 'forest');
  }

  // 建筑：绯红工厂 & 蔚蓝高塔司令部
  setTile(2, 2, 'factory', 'crimson');
  setTile(8, 2, 'hq', 'azure');

  const tiles: HexBoardTileInput[] = [];
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const hit = terrainMap.get(`${gx},${gy}`);
      tiles.push({
        gx,
        gy,
        terrain: hit?.terrain ?? 'plain',
        ownerFaction: hit?.owner ?? 'neutral'
      });
    }
  }

  // 实体桌游配件：绿色和纸移动片 + 红印章 ZOC 虚线环 + 2.5mm 立体黄色路径带
  const reachableCoords: Coord[] = [
    { x: 1, y: 5 },
    { x: 2, y: 6 },
    { x: 3, y: 6 },
    { x: 3, y: 5 },
    { x: 4, y: 5 }
  ];
  const attackableCoords: Coord[] = [{ x: 6, y: 5 }];
  const zocCoords: Coord[] = [
    { x: 6, y: 4 },
    { x: 6, y: 6 },
    { x: 7, y: 5 }
  ];
  const pathCoords: Coord[] = [
    { x: 2, y: 5 },
    { x: 3, y: 5 },
    { x: 4, y: 5 }
  ];

  const board = buildHexPopUpBookBoard({
    cols,
    rows,
    tiles,
    overlay: {
      reachableCoords,
      attackableCoords,
      zocCoords,
      pathCoords
    },
    mats,
    bucket,
    includeDeskProps: true,
    biomeId
  });
  stageGroup.add(board.boardGroup);
  overlayGroup.add(board.overlayGroup);

  const lanternAnchors = selectBoardLanternAnchors(cols, rows, tiles);
  mats.updateLanternAnchors(lanternAnchors);
  mats.updateLanternIntensity(PAPER_WEATHER_MOODS.clear.lanternIntensity);

  const surfaceYAt = (gx: number, gy: number): number => {
    const { wx } = hexToWorld(gx, gy, cols, rows);
    const t = terrainMap.get(`${gx},${gy}`)?.terrain ?? 'plain';
    const roadLift = t === 'road' || t === 'drawbridge' ? HEX_ROAD_RISE : 0;
    return sampleMildBookArchY(wx, spreadHalfW) + HEX_SLAB_HEIGHT + 0.018 + roadLift;
  };

  // Layer 2: 精工折纸地形与建筑（同地形相邻自动桥接连绵群山/大型森林，有单位进驻自动让位）
  const unitPlacements: ReadonlyArray<{
    readonly type: StageAUnitModelKind;
    readonly gx: number;
    readonly gy: number;
    readonly faction: FactionId;
    readonly hullYaw: number;
    readonly turretYaw?: number;
  }> = [
    // 绯红阵营（西岸：含山地侦察步兵(1,1)、进驻林中伏击轻坦(3,4)与正面推进装甲）
    {
      type: 'LEV',
      gx: 2,
      gy: 5,
      faction: 'crimson',
      hullYaw: HEX_DIR_ANGLES_RAD[0],
      turretYaw: HEX_DIR_ANGLES_RAD[0] - 0.14
    },
    {
      type: 'LT',
      gx: 1,
      gy: 4,
      faction: 'crimson',
      hullYaw: HEX_DIR_ANGLES_RAD[0],
      turretYaw: HEX_DIR_ANGLES_RAD[5]
    },
    {
      type: 'LT',
      gx: 3,
      gy: 4,
      faction: 'crimson',
      hullYaw: HEX_DIR_ANGLES_RAD[5],
      turretYaw: HEX_DIR_ANGLES_RAD[0]
    },
    {
      type: 'WLK',
      gx: 1,
      gy: 6,
      faction: 'crimson',
      hullYaw: HEX_DIR_ANGLES_RAD[1]
    },
    {
      type: 'INF',
      gx: 2,
      gy: 7,
      faction: 'crimson',
      hullYaw: HEX_DIR_ANGLES_RAD[1]
    },
    {
      type: 'INF',
      gx: 1,
      gy: 1,
      faction: 'crimson',
      hullYaw: HEX_DIR_ANGLES_RAD[5]
    },
    // 蔚蓝阵营（东岸：含高塔驻守步兵(8,2)与跨桥防线）
    {
      type: 'INF',
      gx: 8,
      gy: 2,
      faction: 'azure',
      hullYaw: HEX_DIR_ANGLES_RAD[4]
    },
    {
      type: 'LT',
      gx: 6,
      gy: 5,
      faction: 'azure',
      hullYaw: HEX_DIR_ANGLES_RAD[2],
      turretYaw: HEX_DIR_ANGLES_RAD[3]
    },
    {
      type: 'HOW',
      gx: 7,
      gy: 4,
      faction: 'azure',
      hullYaw: HEX_DIR_ANGLES_RAD[3],
      turretYaw: HEX_DIR_ANGLES_RAD[2] + 0.12
    },
    {
      type: 'FLK',
      gx: 8,
      gy: 5,
      faction: 'azure',
      hullYaw: HEX_DIR_ANGLES_RAD[3],
      turretYaw: HEX_DIR_ANGLES_RAD[2]
    },
    {
      type: 'GUN',
      gx: 8,
      gy: 4,
      faction: 'azure',
      hullYaw: HEX_DIR_ANGLES_RAD[4]
    },
    {
      type: 'INF',
      gx: 7,
      gy: 6,
      faction: 'azure',
      hullYaw: HEX_DIR_ANGLES_RAD[2]
    }
  ];

  const occupiedCoords = new Set(unitPlacements.map((u) => `${u.gx},${u.gy}`));
  const mountOffsets = new Map<string, CardstockUnitMountOffset>();

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const entry = terrainMap.get(`${gx},${gy}`);
      if (!entry) continue;
      let modelKind: StageATerrainModelKind | null = null;
      if (entry.terrain === 'mountain') {
        modelKind = (gx + gy) % 2 === 0 ? 'mountain_a' : 'mountain_b';
      } else if (entry.terrain === 'forest') {
        modelKind = (gx + gy) % 2 === 0 ? 'forest_a' : 'forest_b';
      } else if (entry.terrain === 'factory' || entry.terrain === 'hq' || entry.terrain === 'com_tower') {
        modelKind = entry.terrain;
      }
      if (!modelKind) continue;

      const key = `${gx},${gy}`;
      const isOccupied = occupiedCoords.has(key);
      const sameTerrainDirs =
        entry.terrain === 'mountain' || entry.terrain === 'forest'
          ? getHexNeighborCoords(gx, gy, cols, rows)
              .filter((n) => terrainMap.get(`${n.x},${n.y}`)?.terrain === entry.terrain)
              .map((n) => n.dir)
          : [];

      const { wx, wz } = hexToWorld(gx, gy, cols, rows);
      const built = buildCardstockTerrainProp(modelKind, entry.owner, mats, bucket, {
        occupied: isOccupied,
        sameTerrainDirs
      });
      built.root.position.set(wx, surfaceYAt(gx, gy), wz);
      if (modelKind === 'factory' && !isOccupied) built.root.rotation.y = 0.22;
      if (modelKind === 'hq' && !isOccupied) built.root.rotation.y = -0.22;
      terrainGroup.add(built.root);
      mountOffsets.set(key, built.unitMountOffset);

      built.animatedParts.forEach((part, idx) => {
        animatedItems.push({
          group: part,
          kind: resolveTerrainPartAnimKind(part),
          phase: gx * 0.9 + gy * 0.5 + idx * 1.4,
          basePos: part.position.clone(),
          baseRotY: part.rotation.y
        });
      });
    }
  }

  // Layer 3: 多部件 6 朝向可转向精工单位（含车身 hullPivot 与炮塔 turretPivot 分离转向，进驻地形自动贴合落点）
  unitPlacements.forEach((u, idx) => {
    const { wx, wz } = hexToWorld(u.gx, u.gy, cols, rows);
    const off = mountOffsets.get(`${u.gx},${u.gy}`) ?? { x: 0, y: 0, z: 0, scale: 1 };
    const built = buildCardstockUnitModel(u.type, u.faction, mats, bucket, 3);
    built.root.position.set(wx + off.x, surfaceYAt(u.gx, u.gy) + off.y, wz + off.z);
    built.root.scale.setScalar(off.scale);
    built.hullPivot.rotation.y = u.hullYaw;
    if (built.turretPivot && u.turretYaw !== undefined) {
      built.turretPivot.rotation.y = u.turretYaw - u.hullYaw;
    }
    unitsGroup.add(built.root);

    animatedItems.push({
      group: built.hullPivot,
      kind: 'unit_idle',
      phase: idx * 0.9,
      basePos: built.hullPivot.position.clone()
    });
    built.animatedParts.forEach((part, pIdx) => {
      animatedItems.push({
        group: part,
        kind: 'unit_idle',
        phase: idx * 0.9 + pIdx + 1.2,
        basePos: part.position.clone()
      });
    });
  });

  return { cols, rows, animatedItems, riverAnimItems: board.riverAnimItems };
}

import * as THREE from 'three';
import {
  CardstockMaterialLibrary,
  type CardstockDisposableBucket
} from './CardstockMaterial';
import { mergeStaticMeshesInGroup } from './geometryBatch';
import {
  buildCardstockTerrainProp,
  buildCardstockUnitModel,
  type CardstockTerrainModelKind,
  type CardstockUnitMountOffset,
  type CardstockUnitModelKind
} from './CardstockModels';
import type {
  CardstockAnimatedItem,
  CardstockDioramaResult
} from './CardstockDioramaBuilder';
import {
  HEX_BRIDGE_ARCH_CROWN,
  buildHexPopUpBookBoard,
  isHexBridgeTile,
  selectBoardLanternAnchors,
  type HexBoardTileInput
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
import { resolveTerrainPartAnimKind } from './paperLife';
import type { FactionId, TerrainId } from '../core/types';

const WELCOME_COLS = 12;
const WELCOME_ROWS = 8;

interface WelcomeTerrainEntry {
  readonly terrain: TerrainId;
  readonly owner: FactionId | 'neutral';
}

function createWelcomeTerrainMap(): Map<string, WelcomeTerrainEntry> {
  const terrainMap = new Map<string, WelcomeTerrainEntry>();
  const setTile = (gx: number, gy: number, terrain: TerrainId, owner: FactionId | 'neutral' = 'neutral') => {
    terrainMap.set(`${gx},${gy}`, { terrain, owner });
  };

  // 1. 中央水彩河道 (gx = 5, gy = 0..6) + 跨河 3D 象牙拱桥 (5,3) + 南湾泥沼渡口
  for (let ry = 0; ry <= 6; ry++) {
    setTile(5, ry, ry === 3 ? 'drawbridge' : 'river');
  }
  for (const [mx, my] of [
    [4, 6],
    [5, 7],
    [6, 6]
  ] as const) {
    setTile(mx, my, 'mud');
  }

  // 2. 牛皮纸公路环线：串联西岸工厂/城市 <-> 拱桥 <-> 东岸城市/总部/空港
  for (const [rx, ry] of [
    [2, 3],
    [3, 4],
    [4, 3],
    [6, 3],
    [7, 4],
    [8, 3],
    [9, 4]
  ] as const) {
    setTile(rx, ry, 'road');
  }

  // 3. 西北工业群山带与东北部雪峰 + 黄铜管廊防线 (pipe_wall + pipe_seam)
  for (const [mx, my] of [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
    [10, 0],
    [11, 0],
    [11, 1]
  ] as const) {
    setTile(mx, my, 'mountain');
  }
  setTile(1, 2, 'pipe_wall');
  setTile(1, 3, 'pipe_wall');
  setTile(2, 4, 'pipe_seam');

  // 4. 东北林海 + 西/南林带
  for (const [fx, fy] of [
    [6, 0],
    [7, 0],
    [8, 0],
    [7, 1],
    [8, 1],
    [9, 1],
    [0, 4],
    [3, 6],
    [11, 4],
    [10, 6]
  ] as const) {
    setTile(fx, fy, 'forest');
  }

  // 5. 全建筑陈列：绯红工厂、两岸城市、碧翠通讯塔、琥珀云端空港、蔚蓝总部要塞
  setTile(2, 2, 'factory', 'crimson');
  setTile(3, 3, 'city', 'crimson');
  setTile(7, 3, 'city', 'azure');
  setTile(8, 2, 'com_tower', 'verdant');
  setTile(9, 5, 'airport', 'amber');
  setTile(9, 3, 'hq', 'azure');

  return terrainMap;
}

/**
 * 导出 12×8 全地形浓缩立体书的所有地块定义（覆盖全游 14 类 TerrainId）。
 */
export function getWelcomeBookTiles(): readonly HexBoardTileInput[] {
  const terrainMap = createWelcomeTerrainMap();
  const tiles: HexBoardTileInput[] = [];
  for (let gy = 0; gy < WELCOME_ROWS; gy++) {
    for (let gx = 0; gx < WELCOME_COLS; gx++) {
      const hit = terrainMap.get(`${gx},${gy}`);
      tiles.push({
        gx,
        gy,
        terrain: hit?.terrain ?? 'plain',
        ownerFaction: hit?.owner ?? 'neutral'
      });
    }
  }
  return tiles;
}

function mapWelcomeTerrainKind(terrain: TerrainId, gx: number, gy: number): CardstockTerrainModelKind | null {
  switch (terrain) {
    case 'mountain':
      return (gx + gy) % 2 === 0 ? 'mountain_a' : 'mountain_b';
    case 'forest':
      return (gx + gy) % 2 === 0 ? 'forest_a' : 'forest_b';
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

/**
 * 构建首页专用 12×8 全地形浓缩立体书（零地面战术色块叠加，服务浅景深环线巡礼与一镜拉远）。
 */
export function buildWelcomeBookShowcase(
  stageGroup: THREE.Group,
  terrainGroup: THREE.Group,
  _overlayGroup: THREE.Group,
  unitsGroup: THREE.Group,
  mats: CardstockMaterialLibrary,
  bucket: CardstockDisposableBucket,
  biomeId: BiomeDeskId = 'default'
): CardstockDioramaResult {
  const cols = WELCOME_COLS;
  const rows = WELCOME_ROWS;
  const bounds = getBoardWorldBounds(cols, rows);
  const spreadHalfW = bounds.width * 0.5 + 0.48;
  const terrainMap = createWelcomeTerrainMap();
  const tiles = getWelcomeBookTiles();
  const animatedItems: CardstockAnimatedItem[] = [];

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
  keyLight.shadow.camera.left = -10.2;
  keyLight.shadow.camera.right = 10.2;
  keyLight.shadow.camera.top = 7.8;
  keyLight.shadow.camera.bottom = -7.8;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 30;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.012;
  stageGroup.add(keyLight);
  mats.updateKeyDirection(keyLight.position);

  const fillLight = new THREE.DirectionalLight(PAPER_LIGHTING.fillHex, 0.58);
  fillLight.position.set(7.5, 5.5, 8.2);
  stageGroup.add(fillLight);

  const lanternAnchors = selectBoardLanternAnchors(cols, rows, tiles);
  mats.updateLanternAnchors(lanternAnchors);
  mats.updateLanternIntensity(PAPER_WEATHER_MOODS.clear.lanternIntensity);

  // 空战术覆盖层，保留纯粹的纸艺地形与木桌道具
  const board = buildHexPopUpBookBoard({
    cols,
    rows,
    tiles,
    overlay: {
      reachableCoords: [],
      attackableCoords: [],
      zocCoords: [],
      pathCoords: []
    },
    mats,
    bucket,
    includeDeskProps: true,
    biomeId
  });
  stageGroup.add(board.boardGroup);

  const surfaceYAt = (gx: number, gy: number): number => {
    const { wx } = hexToWorld(gx, gy, cols, rows);
    const archY = sampleMildBookArchY(wx, spreadHalfW);
    const t = terrainMap.get(`${gx},${gy}`)?.terrain ?? 'plain';
    const isBridge = isHexBridgeTile(gx, gy, cols, rows, (x, y) => terrainMap.get(`${x},${y}`)?.terrain ?? 'plain');
    if (isBridge) {
      return archY + HEX_SLAB_HEIGHT + 0.018 + HEX_ROAD_RISE + HEX_BRIDGE_ARCH_CROWN;
    }
    const roadLift = t === 'road' ? HEX_ROAD_RISE : 0;
    return archY + HEX_SLAB_HEIGHT + 0.018 + roadLift;
  };

  // 代表性四大生态区单位陈列
  const unitPlacements: ReadonlyArray<{
    readonly type: CardstockUnitModelKind;
    readonly gx: number;
    readonly gy: number;
    readonly faction: FactionId;
    readonly hullYaw: number;
    readonly turretYaw?: number;
  }> = [
    // 西北工业区（巨头巨像 + 步行机甲 + 侦察）
    {
      type: 'LEV',
      gx: 3,
      gy: 2,
      faction: 'crimson',
      hullYaw: HEX_DIR_ANGLES_RAD[0],
      turretYaw: HEX_DIR_ANGLES_RAD[5]
    },
    {
      type: 'WLK',
      gx: 1,
      gy: 4,
      faction: 'crimson',
      hullYaw: HEX_DIR_ANGLES_RAD[0]
    },
    {
      type: 'INF',
      gx: 1,
      gy: 1,
      faction: 'crimson',
      hullYaw: HEX_DIR_ANGLES_RAD[5]
    },
    // 中央河谷与南湾泥沼渡口（涉沼气垫坦 + 轻坦前锋）
    {
      type: 'HOV',
      gx: 4,
      gy: 6,
      faction: 'crimson',
      hullYaw: HEX_DIR_ANGLES_RAD[0],
      turretYaw: HEX_DIR_ANGLES_RAD[1]
    },
    {
      type: 'LT',
      gx: 4,
      gy: 3,
      faction: 'crimson',
      hullYaw: HEX_DIR_ANGLES_RAD[0],
      turretYaw: HEX_DIR_ANGLES_RAD[0]
    },
    // 东北林海与通讯高塔（碧翠护林与曲射支援）
    {
      type: 'INF',
      gx: 8,
      gy: 2,
      faction: 'verdant',
      hullYaw: HEX_DIR_ANGLES_RAD[4]
    },
    {
      type: 'HOW',
      gx: 7,
      gy: 4,
      faction: 'azure',
      hullYaw: HEX_DIR_ANGLES_RAD[3],
      turretYaw: HEX_DIR_ANGLES_RAD[3]
    },
    {
      type: 'KAT',
      gx: 6,
      gy: 2,
      faction: 'verdant',
      hullYaw: HEX_DIR_ANGLES_RAD[3],
      turretYaw: HEX_DIR_ANGLES_RAD[3]
    },
    // 东南云端空港与总部（悬停武装炮艇 + 防空 + 外骨骼 + 补给车）
    {
      type: 'GUN',
      gx: 9,
      gy: 5,
      faction: 'amber',
      hullYaw: HEX_DIR_ANGLES_RAD[2]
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
      type: 'EXO',
      gx: 8,
      gy: 3,
      faction: 'azure',
      hullYaw: HEX_DIR_ANGLES_RAD[3]
    },
    {
      type: 'SUP',
      gx: 9,
      gy: 4,
      faction: 'amber',
      hullYaw: HEX_DIR_ANGLES_RAD[2]
    }
  ];

  const occupiedCoords = new Set(unitPlacements.map((u) => `${u.gx},${u.gy}`));
  const mountOffsets = new Map<string, CardstockUnitMountOffset>();

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const entry = terrainMap.get(`${gx},${gy}`);
      if (!entry) continue;
      const modelKind = mapWelcomeTerrainKind(entry.terrain, gx, gy);
      if (!modelKind) continue;

      const key = `${gx},${gy}`;
      const isOccupied = occupiedCoords.has(key);
      const sameTerrainDirs =
        entry.terrain === 'mountain' || entry.terrain === 'forest'
          ? getHexNeighborCoords(gx, gy, cols, rows)
              .filter((n) => terrainMap.get(`${n.x},${n.y}`)?.terrain === entry.terrain)
              .map((n) => n.dir)
          : entry.terrain === 'pipe_wall' || entry.terrain === 'pipe_seam'
            ? getHexNeighborCoords(gx, gy, cols, rows)
                .filter((n) => {
                  const nt = terrainMap.get(`${n.x},${n.y}`)?.terrain;
                  return nt === 'pipe_wall' || nt === 'pipe_seam';
                })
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
          phase: gx * 0.9 + gy * 0.4 + idx * 1.4,
          basePos: part.position.clone(),
          baseRotY: part.rotation.y
        });
      });
    }
  }

  const terrainAnimSkip = new Set<THREE.Object3D>(animatedItems.map((item) => item.group));
  mergeStaticMeshesInGroup(terrainGroup, bucket, terrainAnimSkip, {
    bakePaperColor: true,
    includeContactDecals: true
  });

  unitPlacements.forEach((u, idx) => {
    const { wx, wz } = hexToWorld(u.gx, u.gy, cols, rows);
    const off = mountOffsets.get(`${u.gx},${u.gy}`) ?? { x: 0, y: 0, z: 0, scale: 1 };
    const built = buildCardstockUnitModel(u.type, u.faction, mats, bucket, { countOverride: 3 });
    built.root.position.set(wx + off.x, surfaceYAt(u.gx, u.gy) + off.y, wz + off.z);
    built.root.scale.setScalar(off.scale);
    built.hullPivot.rotation.y = u.hullYaw;
    if (built.turretPivot && u.turretYaw !== undefined) {
      built.turretPivot.rotation.y = u.turretYaw - u.hullYaw;
    }
    unitsGroup.add(built.root);

    animatedItems.push({
      group: built.hullPivot,
      kind: u.type === 'GUN' ? 'air_hover' : 'unit_idle',
      phase: idx * 0.9,
      basePos: built.hullPivot.position.clone()
    });
    if (u.type !== 'GUN') {
      built.animatedParts.forEach((part, pIdx) => {
        animatedItems.push({
          group: part,
          kind: 'unit_idle',
          phase: idx * 0.9 + pIdx + 1.2,
          basePos: part.position.clone()
        });
      });
    }
  });

  return { cols, rows, animatedItems, riverAnimItems: board.riverAnimItems };
}

import { VOX_TOKENS as T } from '../paletteTokens';
import { VoxelGrid } from '../voxel';

function buildPlain(): VoxelGrid {
  const g = new VoxelGrid(24, 3, 24);
  g.fillBox(0, 0, 0, 23, 1, 23, T.PLAIN_1);
  // 1px 边缘微收暗框线，顶面保持 100% 干净低噪点平地
  g.fillBox(0, 0, 0, 23, 1, 0, T.PLAIN_0);
  g.fillBox(0, 0, 23, 23, 1, 23, T.PLAIN_0);
  g.fillBox(0, 0, 0, 0, 1, 23, T.PLAIN_0);
  g.fillBox(23, 0, 0, 23, 1, 23, T.PLAIN_0);
  g.fillBox(0, 2, 0, 23, 2, 23, T.PLAIN_2);
  return g;
}

function buildRoad(): VoxelGrid {
  const g = new VoxelGrid(24, 4, 24);
  // 两侧平地草肩
  g.fillBox(0, 0, 0, 23, 1, 23, T.PLAIN_1);
  g.fillBox(0, 2, 0, 3, 2, 23, T.PLAIN_2);
  g.fillBox(20, 2, 0, 23, 2, 23, T.PLAIN_2);
  // 顺 Z 轴（yaw=0 时南北向）路面，computeRoadYaw 会在东西向旋转 90°
  g.fillBox(4, 0, 0, 19, 1, 23, T.ROAD_0);
  g.fillBox(4, 2, 0, 19, 3, 23, T.ROAD_2);
  // 清晰石砌路缘石
  g.fillBox(4, 3, 0, 4, 3, 23, T.ROAD_1);
  g.fillBox(19, 3, 0, 19, 3, 23, T.ROAD_1);
  // 干净整齐的中央车道虚线
  for (const z0 of [2, 10, 18]) {
    g.fillBox(11, 3, z0, 12, 3, z0 + 3, T.ROAD_3);
  }
  return g;
}

function buildRiver(): VoxelGrid {
  const g = new VoxelGrid(24, 2, 24);
  g.fillBox(0, 0, 0, 23, 0, 23, T.RIVER_0);
  g.fillBox(0, 1, 0, 23, 1, 23, T.RIVER_1);
  // 浅滩河岸与三条平缓水波线，无杂乱噪点
  g.fillBox(0, 1, 0, 23, 1, 2, T.RIVER_2);
  g.fillBox(0, 1, 21, 23, 1, 23, T.RIVER_2);
  g.fillBox(4, 1, 6, 10, 1, 6, T.RIVER_3);
  g.fillBox(12, 1, 12, 19, 1, 12, T.RIVER_3);
  g.fillBox(5, 1, 17, 11, 1, 17, T.RIVER_3);
  return g;
}

function buildMud(): VoxelGrid {
  const g = new VoxelGrid(24, 2, 24);
  g.fillBox(0, 0, 0, 23, 0, 23, T.MUD_0);
  g.fillBox(0, 1, 0, 23, 1, 23, T.MUD_1);
  // 两处平整深泥洼池 + 内嵌油水反光
  g.fillBox(4, 1, 5, 11, 1, 11, T.MUD_2);
  g.fillBox(6, 1, 7, 9, 1, 9, T.RIVER_1);
  g.fillBox(13, 1, 13, 20, 1, 19, T.MUD_2);
  g.fillBox(15, 1, 15, 18, 1, 17, T.RIVER_1);
  return g;
}

function buildDrawbridge(): VoxelGrid {
  const g = new VoxelGrid(24, 5, 24);
  // 下层水面
  g.fillBox(0, 0, 0, 23, 0, 23, T.RIVER_0);
  g.fillBox(0, 1, 0, 23, 1, 23, T.RIVER_1);
  // 顺 Z 轴钢铁/路基桥面
  g.fillBox(3, 2, 0, 20, 2, 23, T.METAL_1);
  g.fillBox(4, 3, 0, 19, 3, 23, T.ROAD_2);
  // 桥叶伸缩接缝
  g.fillBox(4, 3, 7, 19, 3, 7, T.ROAD_1);
  g.fillBox(4, 3, 16, 19, 3, 16, T.ROAD_1);
  // 两侧钢铁护栏 + 四角黄铜铆钉柱
  g.fillBox(3, 4, 0, 3, 4, 23, T.METAL_2);
  g.fillBox(20, 4, 0, 20, 4, 23, T.METAL_2);
  for (const [bx, bz] of [
    [3, 1],
    [20, 1],
    [3, 22],
    [20, 22]
  ] as const) {
    g.fillBox(bx, 3, bz, bx, 4, bz, T.BRASS_2);
  }
  return g;
}

function addPineTree(
  g: VoxelGrid,
  cx: number,
  cz: number,
  topY: number
): void {
  const trunkTop = Math.max(4, topY - 7);
  g.fillBox(cx, 3, cz, cx, trunkTop, cz, T.MUD_0);

  const layers = topY - 5;
  for (let i = 0; i <= layers; i++) {
    const y = 5 + i;
    const progress = i / Math.max(1, layers);
    const radius =
      progress < 0.35 ? 3.2 : progress < 0.65 ? 2.4 : progress < 0.88 ? 1.5 : 0.7;
    const col = i % 3 === 0 ? T.FOREST_1 : i % 3 === 1 ? T.FOREST_2 : T.FOREST_3;
    g.fillCylinderY(cx, cz, y, y, radius, col);
  }
}

function buildForest(): VoxelGrid {
  const g = new VoxelGrid(24, 18, 24);
  g.fillBox(0, 0, 0, 23, 1, 23, T.PLAIN_1);
  g.fillBox(0, 2, 0, 23, 2, 23, T.PLAIN_2);
  g.fillCylinderY(11.5, 11.5, 2, 2, 9.2, T.FOREST_0);
  // 三株松树呈三角环绕，保持中央与右前 (x=7..17, z=7..19) 开阔驻防留白
  addPineTree(g, 5, 5, 17);
  addPineTree(g, 18, 5, 16);
  addPineTree(g, 5, 18, 14);
  return g;
}

function buildMountain(): VoxelGrid {
  const g = new VoxelGrid(24, 27, 24);
  g.fillBox(0, 0, 0, 23, 1, 23, T.PLAIN_1);
  g.fillBox(0, 2, 0, 23, 2, 23, T.PLAIN_2);

  // 阶梯状岩石山体台地（y=3..15，顶层保持平坦 surface=16 供步兵/外骨骼驻扎）
  for (let y = 3; y <= 15; y++) {
    const t = (y - 3) / 12;
    const rockColor = y >= 12 ? T.MOUNTAIN_2 : y >= 7 ? T.MOUNTAIN_1 : T.MOUNTAIN_0;
    const pad = Math.round(t * 2);
    g.fillBox(2 + pad, y, 2 + pad, 21 - pad, y, 21 - pad, rockColor);
    if (y >= 11) {
      g.fillBox(6, y, 9, 19, y, 19, rockColor);
    }
  }

  // 西北角险峻雪顶主峰（y=16..26），保留右前台地 (x=6..19, z=9..19) 通透
  for (let y = 16; y <= 26; y++) {
    const t = (y - 16) / 10;
    const rSpire = Math.max(0.8, 4.6 * (1 - t * 0.82));
    const spireColor = y >= 22 ? T.MOUNTAIN_3 : T.MOUNTAIN_2;
    g.fillCylinderY(8.5, 7.5, y, y, rSpire, spireColor);
  }
  return g;
}

function buildPipeWall(): VoxelGrid {
  const g = new VoxelGrid(24, 21, 24);
  g.fillBox(0, 0, 0, 23, 1, 23, T.STONE_0);
  g.fillBox(0, 2, 0, 23, 2, 23, T.STONE_1);
  g.fillBox(2, 2, 4, 21, 3, 19, T.METAL_0);

  // 横向巨型圆柱铁管（沿 X 轴，z=5..18）
  for (let x = 0; x < 24; x++) {
    for (let y = 3; y <= 19; y++) {
      for (let z = 5; z <= 18; z++) {
        const dy = y - 11;
        const dz = z - 11.5;
        const d2 = dy * dy + dz * dz;
        const isFlange = x === 3 || x === 4 || x === 19 || x === 20;
        const limit = isFlange ? 54 : 42;
        if (d2 <= limit) {
          const col = isFlange
            ? y >= 14
              ? T.BRASS_2
              : T.METAL_2
            : y >= 16
              ? T.METAL_3
              : y >= 11
                ? T.METAL_2
                : y <= 5
                  ? T.METAL_0
                  : T.METAL_1;
          g.set(x, y, z, col);
        }
      }
    }
  }
  return g;
}

function buildPipeSeam(): VoxelGrid {
  const g = buildPipeWall();
  // 中央破裂接缝 + 发光琥珀核心 + 黄铜紧固夹具
  g.carveBox(10, 3, 4, 13, 20, 19);
  g.fillCylinderY(11.5, 11.5, 3, 18, 3.2, T.METAL_0);
  g.fillCylinderY(11.5, 11.5, 7, 15, 2.6, T.GLOW_AMBER);
  g.fillBox(9, 4, 6, 9, 17, 17, T.BRASS_2);
  g.fillBox(14, 4, 6, 14, 17, 17, T.BRASS_2);
  return g;
}

function addFactionPennant(
  g: VoxelGrid,
  mastX: number,
  baseY: number,
  mastZ: number,
  mastHeight: number
): void {
  const topY = baseY + mastHeight - 1;
  g.fillBox(mastX, baseY, mastZ, mastX, topY, mastZ, T.METAL_3);
  g.fillBox(mastX + 1, topY - 2, mastZ, mastX + 4, topY, mastZ, T.FACTION_2);
  g.fillBox(mastX + 1, topY - 1, mastZ, mastX + 3, topY, mastZ, T.FACTION_3);
}

function buildCity(): VoxelGrid {
  const g = new VoxelGrid(24, 27, 24);
  g.fillBox(0, 0, 0, 23, 1, 23, T.STONE_0);
  g.fillBox(0, 2, 0, 23, 2, 23, T.STONE_1);
  // 前排洁净石板广场 (z=10..22)，彻底留给驻防部队且不遮挡
  g.fillBox(2, 2, 10, 21, 2, 22, T.ROAD_2);

  // 后排主楼（中性石铁墙面）
  g.fillBox(2, 3, 2, 12, 21, 9, T.STONE_2);
  g.fillBox(2, 20, 2, 12, 21, 9, T.METAL_1);
  g.fillBox(3, 22, 3, 11, 23, 8, T.METAL_2);
  // 门楣与屋檐阵营点缀
  g.fillBox(5, 7, 9, 9, 7, 9, T.FACTION_2);
  g.fillBox(6, 3, 9, 8, 6, 9, T.METAL_0);

  // 后排右附楼
  g.fillBox(13, 3, 2, 21, 15, 9, T.STONE_1);
  g.fillBox(13, 15, 2, 21, 16, 9, T.METAL_2);

  // 发光窗格
  for (const y of [10, 14, 17]) {
    g.fillBox(4, y, 9, 5, y + 1, 9, T.GLOW_AMBER);
    g.fillBox(9, y, 9, 10, y + 1, 9, T.GLOW_AMBER);
  }
  for (const y of [6, 10]) {
    g.fillBox(15, y, 9, 16, y + 1, 9, T.GLOW_AMBER);
    g.fillBox(18, y, 9, 19, y + 1, 9, T.GLOW_AMBER);
  }

  addFactionPennant(g, 6, 24, 5, 3);
  return g;
}

function buildFactory(): VoxelGrid {
  const g = new VoxelGrid(24, 27, 24);
  g.fillBox(0, 0, 0, 23, 1, 23, T.STONE_0);
  g.fillBox(0, 2, 0, 23, 2, 23, T.STONE_1);
  // 前坪黄铜引导线
  g.fillBox(5, 2, 19, 6, 2, 22, T.BRASS_2);
  g.fillBox(17, 2, 19, 18, 2, 22, T.BRASS_2);

  // 主铸造厂房（中性石材 + 锯齿铁皮屋顶）
  g.fillBox(2, 3, 2, 21, 15, 17, T.STONE_1);
  g.fillBox(2, 14, 2, 21, 15, 17, T.METAL_1);
  g.fillBox(3, 16, 4, 10, 17, 15, T.METAL_2);
  g.fillBox(13, 16, 4, 20, 17, 15, T.METAL_2);

  // 正面暗黑卷帘大门 + 阵营门楣横条
  g.carveBox(7, 3, 16, 16, 10, 17);
  g.fillBox(7, 3, 15, 16, 9, 15, T.METAL_0);
  g.fillBox(6, 11, 17, 17, 12, 17, T.FACTION_2);
  g.fillBox(9, 13, 17, 14, 13, 17, T.GLOW_AMBER);

  // 后排双高烟囱 + 黄铜环箍 + 阵营色环
  for (const cx of [6, 17]) {
    g.fillCylinderY(cx, 5, 16, 26, 2.0, T.METAL_1);
    g.fillCylinderY(cx, 5, 20, 21, 2.2, T.FACTION_2);
    g.fillCylinderY(cx, 5, 25, 26, 2.2, T.BRASS_2);
  }
  return g;
}

function buildAirport(): VoxelGrid {
  const g = new VoxelGrid(24, 26, 24);
  g.fillBox(0, 0, 0, 23, 1, 23, T.METAL_0);
  g.fillBox(0, 2, 0, 23, 2, 23, T.METAL_1);

  // 停机坪高对比奶白 H 标志
  g.fillBox(10, 2, 10, 11, 2, 20, T.STONE_3);
  g.fillBox(18, 2, 10, 19, 2, 20, T.STONE_3);
  g.fillBox(12, 2, 14, 17, 2, 15, T.STONE_3);

  // 西北角塔台（中性灰石塔身 + 阵营饰环 + 琥珀瞭望窗；顶部雷达由动态部件 prop_airport_radar 叠加）
  g.fillBox(2, 3, 2, 9, 17, 9, T.STONE_1);
  g.fillBox(2, 18, 2, 9, 19, 9, T.FACTION_2);
  g.fillBox(1, 20, 1, 10, 22, 10, T.GLOW_AMBER);
  g.fillBox(1, 23, 1, 10, 25, 10, T.METAL_2);
  return g;
}

function buildFactorySmoke(): VoxelGrid {
  const g = new VoxelGrid(8, 4, 8);
  g.fillCylinderY(3.5, 3.5, 0, 0, 2.0, T.STONE_2);
  g.fillCylinderY(3.5, 3.5, 1, 2, 2.8, T.CREAM);
  g.fillCylinderY(3.5, 3.5, 3, 3, 1.8, T.CREAM);
  return g;
}

function buildAirportRadar(): VoxelGrid {
  const g = new VoxelGrid(10, 4, 10);
  g.fillBox(4, 0, 4, 5, 0, 5, T.BRASS_2);
  g.fillBox(1, 1, 4, 8, 2, 5, T.CREAM);
  g.fillBox(1, 1, 4, 1, 2, 5, T.FACTION_2);
  g.fillBox(8, 1, 4, 8, 2, 5, T.FACTION_2);
  g.fillBox(4, 3, 4, 5, 3, 5, T.GLOW_AMBER);
  return g;
}

function buildComTower(): VoxelGrid {
  const g = new VoxelGrid(24, 33, 24);
  g.fillBox(0, 0, 0, 23, 1, 23, T.STONE_0);
  g.fillBox(0, 2, 0, 23, 2, 23, T.STONE_1);

  // 下层中性碉堡底座 + 阵营饰条
  g.fillBox(4, 3, 4, 19, 9, 19, T.STONE_2);
  g.fillBox(4, 10, 4, 19, 10, 19, T.FACTION_2);
  g.fillBox(5, 11, 5, 18, 11, 18, T.METAL_2);

  // 桁架铁塔立柱 (y=12..26)
  for (let y = 12; y <= 26; y++) {
    const off = y >= 21 ? 9 : y >= 16 ? 7 : 6;
    const max = 23 - off;
    g.fillBox(off, y, off, off + 1, y, off + 1, T.METAL_2);
    g.fillBox(max - 1, y, off, max, y, off + 1, T.METAL_2);
    g.fillBox(off, y, max - 1, off + 1, y, max, T.METAL_2);
    g.fillBox(max - 1, y, max - 1, max, y, max, T.METAL_2);
    if (y % 4 === 0) {
      g.fillBox(off, y, off, max, y, max, T.METAL_1);
    }
  }

  // 顶部雷达碟盘、阵营旗与真空发信尖顶
  g.fillCylinderZ(11.5, 23, 13, 16, 3.4, T.STONE_3);
  g.fillBox(11, 22, 16, 12, 23, 17, T.BRASS_2);
  g.fillBox(11, 27, 11, 12, 32, 12, T.GLOW_AMBER);
  addFactionPennant(g, 13, 26, 12, 5);
  return g;
}

function buildHq(): VoxelGrid {
  const g = new VoxelGrid(24, 39, 24);
  g.fillBox(0, 0, 0, 23, 1, 23, T.STONE_0);
  g.fillBox(0, 2, 0, 23, 2, 23, T.STONE_2);

  // 一层堡垒底座（中性石材 + 四角扶壁 + 阵营正面挂旗）
  g.fillBox(2, 3, 2, 21, 14, 19, T.STONE_1);
  g.fillBox(2, 14, 2, 21, 15, 19, T.METAL_2);
  g.fillBox(7, 5, 19, 8, 12, 19, T.FACTION_2);
  g.fillBox(15, 5, 19, 16, 12, 19, T.FACTION_2);
  g.fillBox(10, 9, 19, 13, 10, 19, T.GLOW_AMBER);

  // 二层司令塔
  g.fillBox(5, 16, 4, 18, 26, 16, T.STONE_2);
  g.fillBox(5, 25, 4, 18, 25, 16, T.FACTION_2);
  g.fillBox(5, 26, 4, 18, 27, 16, T.BRASS_2);

  // 顶层核心尖塔与醒目大战旗
  g.fillBox(8, 28, 6, 15, 33, 13, T.METAL_2);
  g.fillBox(10, 31, 13, 13, 32, 13, T.GLOW_AMBER);
  g.fillBox(8, 34, 9, 8, 38, 9, T.METAL_3);
  g.fillBox(9, 34, 9, 16, 38, 9, T.FACTION_2);
  g.fillBox(9, 35, 9, 14, 38, 9, T.FACTION_3);
  return g;
}

export function buildAllTerrainModels(): Record<string, VoxelGrid> {
  return {
    terrain_plain: buildPlain(),
    terrain_road: buildRoad(),
    terrain_river: buildRiver(),
    terrain_mud: buildMud(),
    terrain_drawbridge: buildDrawbridge(),
    terrain_forest: buildForest(),
    terrain_mountain: buildMountain(),
    terrain_pipe_wall: buildPipeWall(),
    terrain_pipe_seam: buildPipeSeam(),
    terrain_city: buildCity(),
    terrain_factory: buildFactory(),
    terrain_airport: buildAirport(),
    terrain_com_tower: buildComTower(),
    terrain_hq: buildHq(),
    prop_factory_smoke: buildFactorySmoke(),
    prop_airport_radar: buildAirportRadar()
  };
}

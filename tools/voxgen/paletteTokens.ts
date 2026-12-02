import {
  FACTION_PALETTE,
  METAL_PALETTE,
  STONE_PALETTE,
  TERRAIN_PALETTE
} from '../../src/render/palette';

/**
 * 4 阶灰度索引色（R === G === B），运行时着色器会按阵营替换。
 * 固定色板均不含 R === G === B 颜色，确保两者零冲突。
 */
export const VOX_TOKENS = {
  // 阵营可染色灰度阶 [暗部, 基色, 亮部, 高光]
  FACTION_0: 0x404040,
  FACTION_1: 0x707070,
  FACTION_2: 0xa8a8a8,
  FACTION_3: 0xe0e0e0,

  // 金属（履带、装甲骨架、银亮炮管）
  METAL_0: METAL_PALETTE[0],
  METAL_1: METAL_PALETTE[1],
  METAL_2: METAL_PALETTE[2],
  METAL_3: METAL_PALETTE[3],

  // 中性石材与奶白帆布/雷达/弹头点缀
  STONE_0: STONE_PALETTE[0],
  STONE_1: STONE_PALETTE[1],
  STONE_2: STONE_PALETTE[2],
  STONE_3: STONE_PALETTE[3],
  CREAM: STONE_PALETTE[3],

  // 黄铜与机械铆钉 / 蒸汽罐 / 弹壳装饰（固定用 amber 色阶）
  BRASS_0: FACTION_PALETTE.amber[0],
  BRASS_1: FACTION_PALETTE.amber[1],
  BRASS_2: FACTION_PALETTE.amber[2],
  BRASS_3: FACTION_PALETTE.amber[3],

  // 辉光点缀
  GLOW_AMBER: FACTION_PALETTE.amber[3],
  GLOW_SOOT: FACTION_PALETTE.soot[3],

  // 地形固定色阶
  PLAIN_0: TERRAIN_PALETTE.plain[0],
  PLAIN_1: TERRAIN_PALETTE.plain[1],
  PLAIN_2: TERRAIN_PALETTE.plain[2],
  PLAIN_3: TERRAIN_PALETTE.plain[3],

  FOREST_0: TERRAIN_PALETTE.forest[0],
  FOREST_1: TERRAIN_PALETTE.forest[1],
  FOREST_2: TERRAIN_PALETTE.forest[2],
  FOREST_3: TERRAIN_PALETTE.forest[3],

  MOUNTAIN_0: TERRAIN_PALETTE.mountain[0],
  MOUNTAIN_1: TERRAIN_PALETTE.mountain[1],
  MOUNTAIN_2: TERRAIN_PALETTE.mountain[2],
  MOUNTAIN_3: TERRAIN_PALETTE.mountain[3],

  RIVER_0: TERRAIN_PALETTE.river[0],
  RIVER_1: TERRAIN_PALETTE.river[1],
  RIVER_2: TERRAIN_PALETTE.river[2],
  RIVER_3: TERRAIN_PALETTE.river[3],

  ROAD_0: TERRAIN_PALETTE.road[0],
  ROAD_1: TERRAIN_PALETTE.road[1],
  ROAD_2: TERRAIN_PALETTE.road[2],
  ROAD_3: TERRAIN_PALETTE.road[3],

  MUD_0: TERRAIN_PALETTE.mud[0],
  MUD_1: TERRAIN_PALETTE.mud[1],
  MUD_2: TERRAIN_PALETTE.mud[2],
  MUD_3: TERRAIN_PALETTE.mud[3]
} as const;

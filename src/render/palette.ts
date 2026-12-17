import type { WeatherType } from '../core/types';

/**
 * Project IronStack 官方调色板 v0.2（高对比昼光赛璐璐 × 色相分离规范，见 docs/ART_STYLE.md）
 * 每组色阶严格按 [暗部 Shadow, 基色 Base, 亮部 Light, 高光 Highlight] 排列。
 */
export type ColorRamp = readonly [number, number, number, number];

export const BACKGROUND_HEX = 0x252b36;
export const BACKGROUND_CSS = '#252b36';
export const INK_OUTLINE_HEX = 0x111015;

/**
 * Project IronStack 纸艺立体书与战情手账官方调色板 v1.0
 * 严格禁止纯黑 #000000 与冷灰阴影，所有接触影统一采用暖墨棕 #3A2A1E 半透明。
 */
export const PAPER_BACKGROUND_HEX = 0xe8dac3;
export const PAPER_BACKGROUND_CSS = '#E8DAC3';
export const PAPER_ACTED_TINT_HEX = 0xb4a28c;
export const PAPER_READY_TINT_HEX = 0xffffff;
export const PAPER_ACTED_BASE_HEX = 0x9c8260;

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const n = parseInt(clean, 16);
  return `rgba(${(n >> 16) & 0xff}, ${(n >> 8) & 0xff}, ${n & 0xff}, ${alpha})`;
}

export type PaperFactionRamp = readonly [dark: string, base: string, light: string];

export const PAPER_PALETTE = {
  deskWood: '#E8DAC3',
  deskWoodDeep: '#D7C3A5',
  deskOakLight: '#B4916B',
  deskOakBase: '#9F7C57',
  deskOakDeep: '#8B6947',
  deskOakGrain: '#725437',
  cream: '#F4EBDD',
  creamAlt: '#EFE4D2',
  ivory: '#FBF7F0',
  kraft: '#C9A87C',
  kraftDeep: '#A9845A',
  woodPaper: '#B08560',
  mud: '#BA9E7A',
  river: '#99C7C5',
  riverLine: '#689D9D',
  riverShoal: '#C4E5E1',
  riverFoam: '#FFFDF8',
  ink: '#3A2A1E',
  inkSoft: '#6B5444',
  stampRed: '#B8342A',
  washiReach: '#6E8B4E',
  washiMove: '#3F9AD2',
  washiMoveAlt: '#5EB2E2',
  washiMoveBorder: '#1A4F78',
  washiAttack: '#D4646A',
  washiPath: '#E8C14A',
  stickyYellow: '#F6EBB5',
  bookCover: '#8E6B48',
  bookSpineDark: '#6E5034',
  pageEdgeShade: '#DFD1BC',
  sageLight: '#8FA36F',
  sageBase: '#728656',
  sageDark: '#55683E',
  forestDeep: '#445930',
  mossPad: '#7C905B',
  forestTile: '#E5E8D6',
  slateLight: '#8498A9',
  slateBase: '#637789',
  slateDark: '#485968',
  slateFoot: '#9AA6AF',
  slateTile: '#E3E5E4',
  trackCharcoal: '#3B2E26',
  washiLime: '#DCE4B8',
  washiLemon: '#EFE4A6',
  clipSilver: '#9A9389',
  tileCrevice: '#4A3728',
  kraftCrease: '#6D5944',
  riverDeep: '#7FB3B2',
  windowShadow: '#2E221B',
  rainPaper: '#7EAEC2',
  rainPaperLight: '#D8EAF0',
  thunderPaper: '#F3D878',
  sootFleck: '#685978',
  sootAsh: '#B7A79B',
  flowerCream: '#EFEAD0',
  flowerGold: '#DFC97B',
  flowerStem: '#6D8856',
  lanternWarm: '#F6E29D',
  factions: {
    crimson: ['#9B3B37', '#C85652', '#E07E78'],
    azure: ['#3B5F7E', '#5882A6', '#86ACC9'],
    amber: ['#AD7C22', '#D9A441', '#ECC46B'],
    verdant: ['#325D3C', '#4C8258', '#78AD82'],
    soot: ['#54446A', '#7A6892', '#A291B8']
  } as const satisfies Record<string, PaperFactionRamp>
} as const;

export const PAPER_RGBA = {
  woodLine: hexToRgba(PAPER_PALETTE.kraftDeep, 0.10),
  shadowStrong: hexToRgba(PAPER_PALETTE.ink, 0.34),
  shadowSoft: hexToRgba(PAPER_PALETTE.ink, 0.18),
  shadowClear: hexToRgba(PAPER_PALETTE.ink, 0),
  creaseSoft: hexToRgba(PAPER_PALETTE.ink, 0.10),
  riverShadow: hexToRgba(PAPER_PALETTE.ink, 0.16),
  pipeBaseShadow: hexToRgba(PAPER_PALETTE.ink, 0.24),
  roadShadow: hexToRgba(PAPER_PALETTE.ink, 0.22),
  gridLine: hexToRgba(PAPER_PALETTE.ink, 0.16),
  fleckLight: hexToRgba(PAPER_PALETTE.ivory, 0.35),
  fleckKraft: hexToRgba(PAPER_PALETTE.kraftDeep, 0.08),
  washiReachFill: hexToRgba(PAPER_PALETTE.washiReach, 0.34),
  washiReachStroke: hexToRgba(PAPER_PALETTE.washiReach, 0.78),
  washiAttackFill: hexToRgba(PAPER_PALETTE.washiAttack, 0.42),
  washiAttackStroke: hexToRgba(PAPER_PALETTE.stampRed, 0.88),
  zocFill: hexToRgba(PAPER_PALETTE.stampRed, 0.14),
  zocStroke: hexToRgba(PAPER_PALETTE.stampRed, 0.86),
  pathShadow: hexToRgba(PAPER_PALETTE.ink, 0.24)
} as const;

export type BiomeDeskId = 'default' | 'verdant' | 'azure' | 'amber' | 'crimson' | 'soot';

export interface BiomeDeskWash {
  readonly id: BiomeDeskId;
  readonly label: string;
  readonly deskLight: string;
  readonly deskBase: string;
  readonly deskDeep: string;
  readonly deskGrain: string;
  readonly crevice: string;
  readonly cover: string;
  readonly washStyle: 'oak_planks' | 'watercolor_mat';
}

/**
 * Phase 3.3 分区手绘水彩/牛皮纸桌面底垫（BIOME_DESK_WASHES）
 * default 保留经典暖烤橡木六拼桌面，战役各幕按 regionId 切换专属水彩卡纸桌垫与棋盘缝隙色。
 * 全色板严禁纯黑 #000000，确保暖影与纸艺明度落在工作室安全区间。
 */
export const BIOME_DESK_WASHES: Record<BiomeDeskId, BiomeDeskWash> = {
  default: {
    id: 'default',
    label: '经典暖烤橡木桌',
    deskLight: PAPER_PALETTE.deskOakLight,
    deskBase: PAPER_PALETTE.deskOakBase,
    deskDeep: PAPER_PALETTE.deskOakDeep,
    deskGrain: PAPER_PALETTE.deskOakGrain,
    crevice: PAPER_PALETTE.kraftCrease,
    cover: PAPER_PALETTE.bookCover,
    washStyle: 'oak_planks'
  },
  verdant: {
    id: 'verdant',
    label: '苍翠亚麻水彩垫',
    deskLight: '#E4D8C4',
    deskBase: '#D4C7AE',
    deskDeep: '#B9AC91',
    deskGrain: '#8B8168',
    crevice: '#6E5D47',
    cover: '#6B7756',
    washStyle: 'watercolor_mat'
  },
  azure: {
    id: 'azure',
    label: '蔚蓝漂白石板垫',
    deskLight: '#D9DCD8',
    deskBase: '#C4C9C7',
    deskDeep: '#A3AEB1',
    deskGrain: '#7B888D',
    crevice: '#5A6266',
    cover: '#586E7F',
    washStyle: 'watercolor_mat'
  },
  amber: {
    id: 'amber',
    label: '琥珀暖砂岩垫',
    deskLight: '#E8CFAF',
    deskBase: '#DBC09C',
    deskDeep: '#BA9971',
    deskGrain: '#8D6E4C',
    crevice: '#73573A',
    cover: '#9B7545',
    washStyle: 'watercolor_mat'
  },
  crimson: {
    id: 'crimson',
    label: '绯红赤陶工艺垫',
    deskLight: '#DEC5AE',
    deskBase: '#CCA98E',
    deskDeep: '#AE896E',
    deskGrain: '#7D5C47',
    crevice: '#6A4E3C',
    cover: '#8A4F44',
    washStyle: 'watercolor_mat'
  },
  soot: {
    id: 'soot',
    label: '煤烟焦灰羊皮垫',
    deskLight: '#D0C6BD',
    deskBase: '#BCB1A8',
    deskDeep: '#998C83',
    deskGrain: '#6B6058',
    crevice: '#4F453E',
    cover: '#645958',
    washStyle: 'watercolor_mat'
  }
};

export function resolveBiomeDeskId(regionId?: string | null): BiomeDeskId {
  if (!regionId) return 'default';
  const normalized = regionId.trim().toLowerCase();
  if (normalized === 'verdant' || normalized === 'verdant_woods') return 'verdant';
  if (normalized === 'azure' || normalized === 'azure_skies') return 'azure';
  if (normalized === 'amber' || normalized === 'amber_marsh') return 'amber';
  if (normalized === 'crimson' || normalized === 'crimson_basin') return 'crimson';
  if (normalized === 'soot' || normalized === 'soot_rail') return 'soot';
  return 'default';
}

export const PAPER_LIGHTING = {
  keyHex: 0xfff5e4,
  hemiSkyHex: 0xfffaf0,
  hemiGroundHex: 0xdcc7a8,
  fillHex: 0xf6ecdc,
  lanternHex: 0xf6e29d
} as const;

export interface PaperWeatherMood {
  readonly keyHex: number;
  readonly keyIntensity: number;
  readonly fillHex: number;
  readonly fillIntensity: number;
  readonly hemiSkyHex: number;
  readonly hemiGroundHex: number;
  readonly hemiIntensity: number;
  readonly lanternIntensity: number;
}

/**
 * 源自 xikhar/papercraft 去滤镜天气与三光插值配方：禁止全屏脏色滤镜，通过主/补/天光色温与短程暖灯塑造氛围。
 */
export const PAPER_WEATHER_MOODS: Record<WeatherType, PaperWeatherMood> = {
  clear: {
    keyHex: 0xfff5e4,
    keyIntensity: 2.35,
    fillHex: 0xf6ecdc,
    fillIntensity: 0.58,
    hemiSkyHex: 0xfffaf0,
    hemiGroundHex: 0xdcc7a8,
    hemiIntensity: 0.62,
    lanternIntensity: 0.0
  },
  acid_rain: {
    keyHex: 0xd9e8e2,
    keyIntensity: 1.78,
    fillHex: 0x89afa9,
    fillIntensity: 0.52,
    hemiSkyHex: 0xe6f4ef,
    hemiGroundHex: 0x9db7b2,
    hemiIntensity: 0.72,
    lanternIntensity: 0.78
  },
  thunderstorm: {
    keyHex: 0xc8daf4,
    keyIntensity: 1.62,
    fillHex: 0x7692bc,
    fillIntensity: 0.58,
    hemiSkyHex: 0xb6ccf0,
    hemiGroundHex: 0x7c8fa9,
    hemiIntensity: 0.74,
    lanternIntensity: 0.92
  },
  smog: {
    keyHex: 0xf2dcc8,
    keyIntensity: 1.72,
    fillHex: 0x9b8aa9,
    fillIntensity: 0.54,
    hemiSkyHex: 0xe2d2c6,
    hemiGroundHex: 0xa08e9a,
    hemiIntensity: 0.70,
    lanternIntensity: 0.85
  },
  blizzard: {
    keyHex: 0xfaf5eb,
    keyIntensity: 1.88,
    fillHex: 0xb4cae8,
    fillIntensity: 0.52,
    hemiSkyHex: 0xf0f6ff,
    hemiGroundHex: 0xbdc8d8,
    hemiIntensity: 0.74,
    lanternIntensity: 0.82
  },
  sandstorm: {
    keyHex: 0xffe0b5,
    keyIntensity: 1.92,
    fillHex: 0xd5b38a,
    fillIntensity: 0.52,
    hemiSkyHex: 0xfbe9cd,
    hemiGroundHex: 0xc5a57d,
    hemiIntensity: 0.70,
    lanternIntensity: 0.62
  }
};

export const FACTION_PALETTE = {
  crimson: [0x6e1418, 0xb8252a, 0xec3e38, 0xff8570],
  azure: [0x142c6e, 0x2052c4, 0x3878ff, 0x8cb8ff],
  amber: [0x6e4208, 0xbf7a10, 0xf5b822, 0xffea78],
  verdant: [0x0b4a3a, 0x128565, 0x1ec995, 0x75f7cb],
  soot: [0x1a1326, 0x452473, 0x8844e6, 0xcc94ff]
} as const satisfies Record<string, ColorRamp>;

export const METAL_PALETTE: ColorRamp = [0x2b2930, 0x52505c, 0x8c929e, 0xdce3eb];
export const STONE_PALETTE: ColorRamp = [0x5c564e, 0x877f74, 0xb5ada0, 0xf2efe9];

export const TERRAIN_PALETTE = {
  plain: [0x5e7036, 0x788f46, 0x8aa352, 0xa8bf69],
  forest: [0x264728, 0x386636, 0x4d8244, 0x6ea35c],
  mountain: [0x4f4b48, 0x78726c, 0xa39b92, 0xe6edf2],
  river: [0x24697d, 0x348ba1, 0x56b2c7, 0xbdf0f7],
  road: [0x5e5750, 0x80776d, 0xa3998d, 0xc7bdb0],
  mud: [0x473929, 0x63503a, 0x80694d, 0x9c8364]
} as const satisfies Record<string, ColorRamp>;

export const PALETTE = {
  ...FACTION_PALETTE,
  metal: METAL_PALETTE,
  stone: STONE_PALETTE
} as const;

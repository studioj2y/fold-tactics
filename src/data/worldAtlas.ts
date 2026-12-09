import type { CoId, FactionId } from '../core/types';

export type WorldRegionId =
  | 'crimson_basin'
  | 'verdant_woods'
  | 'azure_skies'
  | 'amber_marsh'
  | 'soot_rail';

export interface WorldMapRegionSpec {
  readonly id: WorldRegionId;
  readonly name: string;
  readonly faction: FactionId;
  readonly summary: string;
  readonly svgPath: string;
  readonly labelPos: readonly [number, number];
  /** 为后期方案 C（Three.js 3D 立体书大地图）预留的盘面三维归一化坐标 */
  readonly pos3dHint?: readonly [number, number, number];
}

export interface WorldMapNodeSpec {
  readonly mapId: string;
  readonly code: string;
  readonly title: string;
  readonly actLabel?: string;
  readonly regionId: WorldRegionId;
  readonly coord2d: readonly [number, number];
  /** 为后期方案 C（Three.js 3D 立体书大地图）预留的三维节点锚点 */
  readonly pos3dHint?: readonly [number, number, number];
  readonly featuredCos: readonly CoId[];
  readonly regionBlurb: string;
}

export const WORLD_ATLAS_VIEWBOX = '0 0 960 520';

export const WORLD_ATLAS_DECOR = {
  foldCreases: [
    'M 336 28 L 320 492',
    'M 618 28 L 626 492',
    'M 38 248 L 922 254'
  ],
  rivers: [
    'M 294 64 C 318 148, 368 188, 344 268 C 326 334, 376 392, 356 462',
    'M 578 58 C 562 152, 588 214, 574 294 C 564 358, 594 416, 560 468'
  ],
  railLines: [
    'M 622 198 L 674 198 L 760 242 L 892 232',
    'M 758 104 L 760 242 L 774 396'
  ],
  compassPos: [92, 92] as const
} as const;

export const WORLD_ATLAS_REGIONS: readonly WorldMapRegionSpec[] = [
  {
    id: 'crimson_basin',
    name: '绯红盆地',
    faction: 'crimson',
    summary: '熔岩台地与重型铸造锅炉的故乡，连空气里都飘着热麦饼和松香焊油味；讲究拳头硬、铁皮厚。',
    svgPath: 'M 64 242 L 222 222 L 318 258 L 302 446 L 98 462 L 56 362 Z',
    labelPos: [158, 424],
    pos3dHint: [-0.66, 0.05, 0.38]
  },
  {
    id: 'verdant_woods',
    name: '苍翠雾林',
    faction: 'verdant',
    summary: '终年雾锁的深松峭壁，树冠上有俏皮斥候踩影奔跑，林隙深处藏着只靠听风定标的远射重炮。',
    svgPath: 'M 78 72 L 266 54 L 352 104 L 336 232 L 222 214 L 74 228 Z',
    labelPos: [182, 96],
    pos3dHint: [-0.56, 0.1, -0.52]
  },
  {
    id: 'azure_skies',
    name: '蔚蓝空港',
    faction: 'azure',
    summary: '银蓝河网与悬崖滑翔停机坪相连，限速牌常年被当成装饰，谁抓准风向谁就握紧制空权。',
    svgPath: 'M 358 58 L 574 52 L 622 146 L 598 254 L 354 226 L 368 104 Z',
    labelPos: [484, 86],
    pos3dHint: [0.02, 0.12, -0.5]
  },
  {
    id: 'amber_marsh',
    name: '琥珀湿地',
    faction: 'amber',
    summary: '金黄运河、镀金算盘与冒泡泥沼挤在一块儿，欠条与赔率齐飞，补给车却跑得比谁都勤快。',
    svgPath: 'M 316 266 L 594 268 L 614 398 L 522 464 L 326 446 Z',
    labelPos: [458, 434],
    pos3dHint: [-0.04, 0.02, 0.44]
  },
  {
    id: 'soot_rail',
    name: '东境铁道带',
    faction: 'soot',
    summary: '黑铁烟道与煤灰铁轨纵横东境，增幅电塔日夜低鸣，把失落旧硅的余温与野心一道锁进浓烟。',
    svgPath: 'M 618 78 L 876 88 L 908 242 L 874 426 L 632 414 L 614 266 L 636 148 Z',
    labelPos: [782, 122],
    pos3dHint: [0.64, 0.07, 0.02]
  }
];

export const WORLD_ATLAS_NODES: readonly WorldMapNodeSpec[] = [
  {
    mapId: 'prologue_0_1',
    code: '0-1',
    title: '铆钉新兵',
    actLabel: '序章 · 边界来信',
    regionId: 'crimson_basin',
    coord2d: [112, 352],
    pos3dHint: [-0.77, 0.05, 0.35],
    featuredCos: ['blaze', 'cinder'],
    regionBlurb: '绯红东境铁桥：新任战地参谋刚端起红茶还没坐稳，不明黑烟先遣队便砸上了桥头。'
  },
  {
    mapId: 'prologue_0_2',
    code: '0-2',
    title: '铁壁防线',
    regionId: 'crimson_basin',
    coord2d: [190, 294],
    pos3dHint: [-0.6, 0.06, 0.13],
    featuredCos: ['dolly', 'blaze', 'cog'],
    regionBlurb: '赤岩窄谷：工兵多莉嘴里叼着半块焦糖布丁，愣是拿黄铜钻头把死谷守成了铜墙铁壁。'
  },
  {
    mapId: 'prologue_0_3',
    code: '0-3',
    title: '步坦穿插',
    regionId: 'crimson_basin',
    coord2d: [274, 248],
    pos3dHint: [-0.43, 0.06, -0.05],
    featuredCos: ['blaze', 'robin', 'cinder'],
    regionBlurb: '前哨桥镇：狐耳游击官罗宾借着松枝掩护翻墙绕后，把黑烟阵脚搅乱后顺势牵起红林防线。'
  },
  {
    mapId: 'campaign_1_1',
    code: '1-1',
    title: '迷雾哨站',
    actLabel: '第一幕 · 四国巡访',
    regionId: 'verdant_woods',
    coord2d: [292, 152],
    pos3dHint: [-0.39, 0.1, -0.42],
    featuredCos: ['robin', 'hilda', 'cinder'],
    regionBlurb: '苍翠边界雾林：浓雾遮天，盲眼炮长希尔达却只凭铜喇叭传来的半声风偏就把炮弹送进靶心。'
  },
  {
    mapId: 'campaign_1_2',
    code: '1-2',
    title: '空中旋翼',
    regionId: 'azure_skies',
    coord2d: [448, 142],
    pos3dHint: [-0.07, 0.13, -0.45],
    featuredCos: ['celine', 'noah', 'cog'],
    regionBlurb: '蔚蓝酸雨空港：飞官赛琳咬开柑橘苏打拉满节流阀，老雨师诺亚撑起油纸伞在风暴里护航夺港。'
  },
  {
    mapId: 'campaign_1_3',
    code: '1-3',
    title: '烟囱管廊',
    regionId: 'amber_marsh',
    coord2d: [416, 322],
    pos3dHint: [-0.13, 0.04, 0.24],
    featuredCos: ['blaze', 'claudia', 'cinder'],
    regionBlurb: '琥珀黄铜城墙：克劳迪娅折扇一合签下拆墙加急账单，联军迎着管线火力砸开南境锁喉关。'
  },
  {
    mapId: 'campaign_1_4',
    code: '1-4',
    title: '泥沼赌局',
    regionId: 'amber_marsh',
    coord2d: [528, 368],
    pos3dHint: [0.1, 0.02, 0.42],
    featuredCos: ['seven', 'claudia', 'cog'],
    regionBlurb: '琥珀工业湿地：气垫坦踩着泡沫泥沼一路豪赌突进，恰逢紫毛线围巾配黄铜焊枪的工坊总管拦路。'
  },
  {
    mapId: 'campaign_2_1',
    code: '2-1',
    title: '电塔争锋',
    actLabel: '第二幕 · 煤烟与白羽',
    regionId: 'azure_skies',
    coord2d: [562, 208],
    pos3dHint: [0.17, 0.08, -0.2],
    featuredCos: ['hilda', 'celine', 'zero'],
    regionBlurb: '千折中线河谷：三座旧硅电塔同时鸣响，零号总裁冷漠的合成音第一次切进了联军公频。'
  },
  {
    mapId: 'campaign_2_2',
    code: '2-2',
    title: '双重轰鸣',
    regionId: 'soot_rail',
    coord2d: [674, 198],
    pos3dHint: [0.4, 0.09, -0.24],
    featuredCos: ['blaze', 'dolly', 'cinder'],
    regionBlurb: '东境要塞防线：布雷兹与多莉的钢铁钻头刚撬开外墙，后方枢纽却突然亮起告急红灯。'
  },
  {
    mapId: 'campaign_2_3',
    code: '2-3',
    title: '白羽出击',
    regionId: 'soot_rail',
    coord2d: [760, 292],
    pos3dHint: [0.58, 0.07, 0.12],
    featuredCos: ['ariel', 'blaze', 'zero'],
    regionBlurb: '联合前线大道：当演算曲线把胜率判进冰点，一直端茶守在沙盘后的白羽身影合上活页夹独自升空。'
  },
  {
    mapId: 'campaign_2_4',
    code: '2-4',
    title: '铁轨上的巨兽',
    regionId: 'soot_rail',
    coord2d: [858, 236],
    pos3dHint: [0.79, 0.08, -0.09],
    featuredCos: ['blaze', 'ariel', 'cinder', 'cog'],
    regionBlurb: '东境铁道终点站：四国王牌全员并肩堵上铁道口，正面迎战辛迪加三节巨型铁道炮「雷鸣号」。'
  }
];

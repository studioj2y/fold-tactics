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
    summary: '火山岩台地与重型铸造锅炉的故乡，崇尚正面突破与厚重装甲。',
    svgPath: 'M 64 242 L 222 222 L 318 258 L 302 446 L 98 462 L 56 362 Z',
    labelPos: [158, 424],
    pos3dHint: [-0.66, 0.05, 0.38]
  },
  {
    id: 'verdant_woods',
    name: '苍翠雾林',
    faction: 'verdant',
    summary: '终年云雾缭绕的深松峭壁，长于林间穿插侦察与超视距听音炮阵。',
    svgPath: 'M 78 72 L 266 54 L 352 104 L 336 232 L 222 214 L 74 228 Z',
    labelPos: [182, 96],
    pos3dHint: [-0.56, 0.1, -0.52]
  },
  {
    id: 'azure_skies',
    name: '蔚蓝空港',
    faction: 'azure',
    summary: '交错河网与悬崖滑翔停机坪相连，风向与制空权决定每场较量。',
    svgPath: 'M 358 58 L 574 52 L 622 146 L 598 254 L 354 226 L 368 104 Z',
    labelPos: [484, 86],
    pos3dHint: [0.02, 0.12, -0.5]
  },
  {
    id: 'amber_marsh',
    name: '琥珀湿地',
    faction: 'amber',
    summary: '金黄运河、齿轮贸易所与工业泥沼并存，算盘与赔率即是战力。',
    svgPath: 'M 316 266 L 594 268 L 614 398 L 522 464 L 326 446 Z',
    labelPos: [458, 434],
    pos3dHint: [-0.04, 0.02, 0.44]
  },
  {
    id: 'soot_rail',
    name: '东境铁道带',
    faction: 'soot',
    summary: '黑铁烟道与煤灰铁轨纵横，煤烟辛迪加的旧硅电塔与巨炮阵列盘踞于此。',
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
    regionBlurb: '绯红东境铁桥：新任战地参谋报到首日便遭遇不明黑烟前哨突袭。'
  },
  {
    mapId: 'prologue_0_2',
    code: '0-2',
    title: '铁壁防线',
    regionId: 'crimson_basin',
    coord2d: [190, 294],
    pos3dHint: [-0.6, 0.06, 0.13],
    featuredCos: ['dolly', 'blaze', 'cog'],
    regionBlurb: '赤岩窄谷：工兵天才多莉临时掘壕筑垒，以一夫当关之势死守六日。'
  },
  {
    mapId: 'prologue_0_3',
    code: '0-3',
    title: '步坦穿插',
    regionId: 'crimson_basin',
    coord2d: [274, 248],
    pos3dHint: [-0.43, 0.06, -0.05],
    featuredCos: ['blaze', 'robin', 'cinder'],
    regionBlurb: '前哨桥镇：苍翠狐耳游击官罗宾越墙驰援，引领红林两军合流。'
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
    regionBlurb: '苍翠边界雾林：盲眼炮神希尔达凭听音铜喇叭穿过浓雾定标远射。'
  },
  {
    mapId: 'campaign_1_2',
    code: '1-2',
    title: '空中旋翼',
    regionId: 'azure_skies',
    coord2d: [448, 142],
    pos3dHint: [-0.07, 0.13, -0.45],
    featuredCos: ['celine', 'noah', 'cog'],
    regionBlurb: '蔚蓝酸雨空港：王牌飞官赛琳与老雨师诺亚顶着酸雨风暴夺回海空门户。'
  },
  {
    mapId: 'campaign_1_3',
    code: '1-3',
    title: '烟囱管廊',
    regionId: 'amber_marsh',
    coord2d: [416, 322],
    pos3dHint: [-0.13, 0.04, 0.24],
    featuredCos: ['blaze', 'claudia', 'cinder'],
    regionBlurb: '琥珀黄铜城墙：克劳迪娅签下拆墙加急账单，联军砸开管线锁喉关口。'
  },
  {
    mapId: 'campaign_1_4',
    code: '1-4',
    title: '泥沼赌局',
    regionId: 'amber_marsh',
    coord2d: [528, 368],
    pos3dHint: [0.1, 0.02, 0.42],
    featuredCos: ['seven', 'claudia', 'cog'],
    regionBlurb: '琥珀工业湿地：气垫坦在紫雾泥沼中穿行，财团豪赌与慈母焊枪首次正面交锋。'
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
    regionBlurb: '千折中线河谷：三座旧硅增幅电塔鸣响，零号总裁的声音首次切入联军频道。'
  },
  {
    mapId: 'campaign_2_2',
    code: '2-2',
    title: '双重轰鸣',
    regionId: 'soot_rail',
    coord2d: [674, 198],
    pos3dHint: [0.4, 0.09, -0.24],
    featuredCos: ['blaze', 'dolly', 'cinder'],
    regionBlurb: '东境要塞防线：布雷兹与多莉的钢铁钻头破壁突入，却接获后方枢纽告急电。'
  },
  {
    mapId: 'campaign_2_3',
    code: '2-3',
    title: '白羽出击',
    regionId: 'soot_rail',
    coord2d: [760, 292],
    pos3dHint: [0.58, 0.07, 0.12],
    featuredCos: ['ariel', 'blaze', 'zero'],
    regionBlurb: '联合前线大道：当胜率被算定不足百分之一，一直守在沙盘后的身影独自升空迎战。'
  },
  {
    mapId: 'campaign_2_4',
    code: '2-4',
    title: '铁轨上的巨兽',
    regionId: 'soot_rail',
    coord2d: [858, 236],
    pos3dHint: [0.79, 0.08, -0.09],
    featuredCos: ['blaze', 'ariel', 'cinder', 'cog'],
    regionBlurb: '东境铁道终点站：四国全员集结铁道口，迎战辛迪加三节巨型铁道炮「雷鸣号」。'
  }
];

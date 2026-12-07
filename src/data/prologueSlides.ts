import type { CoId, CoPortraitVariant, FactionId } from '../core/types';
import type { WorldRegionId } from './worldAtlas';
import { PAPER_PALETTE } from '../render/palette';

export const PROLOGUE_IDLE_TRIGGER_MS = 8000;

export type PrologueEraGroup = 'era_world' | 'era_factions' | 'era_finale';

export interface PrologueCoCard {
  readonly coId: CoId;
  readonly name: string;
  readonly role: string;
  readonly variant?: CoPortraitVariant;
  readonly classified?: boolean;
}

export interface PrologueWorldSlide {
  readonly kind: 'world';
  readonly eraGroup: 'era_world';
  readonly id: string;
  readonly eraLabel: string;
  readonly title: string;
  readonly lines: readonly string[];
  readonly imageUrl: string;
  readonly durationMs: number;
  readonly accentColor: string;
  readonly panPreset: 'zoom-in' | 'pan-right' | 'pan-left';
}

export interface PrologueFactionSlide {
  readonly kind: 'faction';
  readonly eraGroup: 'era_factions';
  readonly id: string;
  readonly faction: FactionId;
  readonly regionId: WorldRegionId;
  readonly factionIndex: number;
  readonly name: string;
  readonly tagline: string;
  readonly geography: string;
  readonly summary: string;
  readonly motto: string;
  readonly tacticalTraits: readonly string[];
  readonly panoramaAsset: string;
  readonly watermarkCo: CoId;
  readonly durationMs: number;
  readonly buildingAssetUrl: string;
  readonly unitAssetUrl: string;
  readonly featuredCos: readonly PrologueCoCard[];
}

export interface PrologueFinaleSlide {
  readonly kind: 'finale';
  readonly eraGroup: 'era_finale';
  readonly id: string;
  readonly eyebrow: string;
  readonly subtitle: string;
  readonly finaleAsset: string;
  readonly deployMapId: string;
  readonly durationMs: number;
}

export type PrologueSlideSpec =
  | PrologueWorldSlide
  | PrologueFactionSlide
  | PrologueFinaleSlide;

export const PROLOGUE_SLIDES: readonly PrologueSlideSpec[] = [
  {
    kind: 'world',
    eraGroup: 'era_world',
    id: 'static_calamity',
    eraLabel: '纪元前 30 年',
    title: '静电浩劫 · 裂作五折的大陆',
    lines: [
      '三十年前，席卷千折大陆的高空电磁风暴在一夜之间烧毁了旧时代的精密硅基算力。',
      '浮空塔群同时熄火，曾经相连的疆域沿折痕断成五块各自为政的折叠拼图。'
    ],
    imageUrl: '/assets/prologue/static_calamity.webp',
    durationMs: 6500,
    accentColor: PAPER_PALETTE.factions.azure[1],
    panPreset: 'zoom-in'
  },
  {
    kind: 'world',
    eraGroup: 'era_world',
    id: 'kerosene_age',
    eraLabel: '新历元年 — 至今',
    title: '煤油纪元 · 齿轮与纸艺军工',
    lines: [
      '没有芯片的岁月里，工匠们用黄铜连杆、蒸汽锅炉与高强度叠压卡纸重建了秩序。',
      '重坦在折痕间轰鸣驶过，气象风标借纸伞手绘云图，四大邦联迎来生机勃勃的和平岁月。'
    ],
    imageUrl: '/assets/prologue/kerosene_age.webp',
    durationMs: 6500,
    accentColor: PAPER_PALETTE.factions.amber[1],
    panPreset: 'pan-right'
  },
  {
    kind: 'world',
    eraGroup: 'era_world',
    id: 'old_silicon_mystery',
    eraLabel: '暗流涌动',
    title: '旧硅余烬 · 东境铁道来风',
    lines: [
      '极少数深埋火山岩与古塔基座下的「旧硅碎片」躲过了浩劫，仍在暗处搏动微光。',
      '东境黑烟越烧越浓，随着桥头打响第一炮，五大势力先后卷入这场信念与真相的棋局。'
    ],
    imageUrl: '/assets/prologue/old_silicon_mystery.webp',
    durationMs: 6500,
    accentColor: PAPER_PALETTE.factions.crimson[1],
    panPreset: 'pan-left'
  },
  {
    kind: 'faction',
    eraGroup: 'era_factions',
    id: 'faction_crimson',
    faction: 'crimson',
    regionId: 'crimson_basin',
    factionIndex: 1,
    name: '绯红联邦',
    tagline: '铁血重工',
    geography: '西境炽红火山岩台地与巨型铸造锅炉群',
    summary:
      '大陆西境最讲义气的重工邦联。行军宗旨向来简单直接——装甲够厚、拳头够硬，遇到打不开的门就直接掘出一条新路。',
    motto: '装甲够厚，拳头够硬；无路可走时，便亲手掘出一条新路。',
    tacticalTraits: ['重甲强突', '高伤压制', '正面破壁'],
    panoramaAsset: '/assets/prologue/faction_crimson_panorama.webp',
    watermarkCo: 'blaze',
    durationMs: 5500,
    buildingAssetUrl: '/assets/paper/terrain/factory_crimson.png',
    unitAssetUrl: '/assets/paper/units/LT_crimson_right.png',
    featuredCos: [
      { coId: 'blaze', name: '布雷兹', role: '重装先遣' },
      { coId: 'dolly', name: '多莉', role: '爆破工兵' }
    ]
  },
  {
    kind: 'faction',
    eraGroup: 'era_factions',
    id: 'faction_verdant',
    faction: 'verdant',
    regionId: 'verdant_woods',
    factionIndex: 2,
    name: '苍翠议会',
    tagline: '翠林守望',
    geography: '西北雾锁松林与千丈峭壁苔原炮台',
    summary:
      '守望西北雾林的古老联邦。狐耳游击斥候贴着树冠奔跑，重炮隐匿在密林深处听风定标，永远比外人更早听见风吹草动。',
    motto: '雾林遮眼不遮耳，一叶动而全局明。',
    tacticalTraits: ['林地隐蔽', '超距炮幕', '视野反制'],
    panoramaAsset: '/assets/prologue/faction_verdant_panorama.webp',
    watermarkCo: 'robin',
    durationMs: 5500,
    buildingAssetUrl: '/assets/paper/terrain/com_tower_verdant.png',
    unitAssetUrl: '/assets/paper/units/HOW_verdant_right.png',
    featuredCos: [
      { coId: 'robin', name: '罗宾', role: '雾林斥候' },
      { coId: 'hilda', name: '希尔达', role: '听音炮神' }
    ]
  },
  {
    kind: 'faction',
    eraGroup: 'era_factions',
    id: 'faction_azure',
    faction: 'azure',
    regionId: 'azure_skies',
    factionIndex: 3,
    name: '蔚蓝同盟',
    tagline: '河谷空港',
    geography: '北境银蓝河网与悬崖滑翔停机坪',
    summary:
      '横跨北境峡湾的自由空港联合体。只要给他们跑道和风向标，即使面对酸雨风暴也敢拉满节流阀争夺制空权。',
    motto: '只要还有一道跑道与一阵来风，航线就不会断绝。',
    tacticalTraits: ['制空机动', '气象适应', '空港突袭'],
    panoramaAsset: '/assets/prologue/faction_azure_panorama.webp',
    watermarkCo: 'celine',
    durationMs: 5500,
    buildingAssetUrl: '/assets/paper/terrain/airport_azure.png',
    unitAssetUrl: '/assets/paper/units/GUN_azure_right.png',
    featuredCos: [
      { coId: 'celine', name: '赛琳', role: '王牌飞官' },
      { coId: 'noah', name: '诺亚', role: '气象老将' }
    ]
  },
  {
    kind: 'faction',
    eraGroup: 'era_factions',
    id: 'faction_amber',
    faction: 'amber',
    regionId: 'amber_marsh',
    factionIndex: 4,
    name: '琥珀共和',
    tagline: '商贸湿地',
    geography: '南境金黄运河码头与工业气泡泥沼',
    summary:
      '把成本、赔率与补给效率写进宪章的商贸强邦。战前先拨算盘，真遇盟友前线告急，金库与补给车开得比谁都爽快。',
    motto: '赔率、油料与补给线算得越准，前线冲得就越稳。',
    tacticalTraits: ['泥沼气垫', '高额军费', '持续续航'],
    panoramaAsset: '/assets/prologue/faction_amber_panorama.webp',
    watermarkCo: 'claudia',
    durationMs: 5500,
    buildingAssetUrl: '/assets/paper/terrain/city_amber.png',
    unitAssetUrl: '/assets/paper/units/HOV_amber_right.png',
    featuredCos: [
      { coId: 'claudia', name: '克劳迪娅', role: '军需财阀' },
      { coId: 'seven', name: '赛文', role: '豪赌奇兵' }
    ]
  },
  {
    kind: 'faction',
    eraGroup: 'era_factions',
    id: 'faction_soot',
    faction: 'soot',
    regionId: 'soot_rail',
    factionIndex: 5,
    name: '煤烟辛迪加',
    tagline: '旧硅财团',
    geography: '东境黑铁烟道、煤灰铁道网与增幅电塔群',
    summary:
      '盘踞东境铁道带的神秘重工财团。以黑烟帷幕遮蔽天际、沿四国边境铺设管线与信号塔，秘密回收失落的旧硅信标。',
    motto: '黑烟之后是铁轨，铁轨尽头是失落旧硅的微光。',
    tacticalTraits: ['铁道巨炮', '电塔增幅', '重甲机阵'],
    panoramaAsset: '/assets/prologue/faction_soot_panorama.webp',
    watermarkCo: 'cinder',
    durationMs: 5500,
    buildingAssetUrl: '/assets/paper/terrain/hq_soot.png',
    unitAssetUrl: '/assets/paper/units/EXO_soot_left.png',
    featuredCos: [
      { coId: 'cinder', name: '灰烬男爵', role: '黑烟前锋' },
      { coId: 'cog', name: '齿轮夫人', role: '铁道工坊' },
      { coId: 'zero', name: '代号·零', role: '绝密 · 幕后中枢', classified: true }
    ]
  },
  {
    kind: 'finale',
    eraGroup: 'era_finale',
    id: 'volume_one_finale',
    eyebrow: '第一卷 · 煤烟与白羽',
    subtitle: '翻开折页，执掌五邦棋局',
    finaleAsset: '/assets/prologue/finale_foldland_curtain.webp',
    deployMapId: 'prologue_0_1',
    durationMs: 4500
  }
];

export function getNextPrologueIndex(
  current: number,
  total: number = PROLOGUE_SLIDES.length
): number | null {
  if (total <= 0 || current < 0) {
    return null;
  }
  const next = current + 1;
  return next < total ? next : null;
}

export function getPrevPrologueIndex(current: number): number {
  if (current <= 0) {
    return 0;
  }
  return current - 1;
}

export function parsePrologueIdleMs(search: string): number {
  try {
    const raw = new URLSearchParams(search).get('prologue_idle_ms');
    if (raw === null || raw.trim() === '') {
      return PROLOGUE_IDLE_TRIGGER_MS;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return PROLOGUE_IDLE_TRIGGER_MS;
    }
    if (parsed === 0) {
      return 0;
    }
    return Math.floor(parsed);
  } catch {
    return PROLOGUE_IDLE_TRIGGER_MS;
  }
}

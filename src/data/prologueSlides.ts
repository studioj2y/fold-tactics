import type { CoId, CoPortraitVariant, FactionId } from '../core/types';
import type { WorldRegionId } from './worldAtlas';
import { PAPER_PALETTE } from '../render/palette';
import { PROLOGUE_IDLE_TRIGGER_MS, parsePrologueIdleMs } from './prologueConfig';

export { PROLOGUE_IDLE_TRIGGER_MS, parsePrologueIdleMs };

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
      '三十年前那场席卷千折大陆的高空电磁风暴，一夜之间烧熔了旧时代的精密硅基回路。',
      '浮空塔群接连熄火，曾经相连的疆域顺着折痕裂成五块各守炉火的折叠拼图。'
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
      '没有芯片的日子里，工匠们靠黄铜连杆、蒸汽锅炉和厚实叠压卡纸重新拧紧了世界。',
      '履带在折痕间轰鸣爬坡，油纸伞与手绘风标测出云图，四国在滚烫机油味里拼出了新秩序。'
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
      '深埋火山岩层与古塔基座下的「旧硅碎片」侥幸躲过浩劫，仍在煤灰底下暗自搏动微光。',
      '东境铁道上的黑烟越烧越浓，随着桥头响起第一声炮轰，五方人马先后被拉上同一张棋盘。'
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
    geography: '西境炽红火山岩台地与终年冒热气的重型铸造锅炉群',
    summary:
      '大陆西境最讲义气的重工邦联，空气里飘着松香焊油和烤麦饼香。他们的信条向来直白——装甲够厚、拳头够硬，前面没路就现钻一条。',
    motto: '装甲够厚，拳头够硬；遇到死路，那就掏出钻头现开一条！',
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
    geography: '西北雾锁松林、千丈峭壁与听风定标的苔原炮台',
    summary:
      '守望西北雾林的古老议会。俏皮斥候踩着树冠松影捉弄铁罐头，盲眼炮长在深林里靠铜喇叭听风定标，总比外人早一步听见山雨欲来。',
    motto: '浓雾遮眼不遮耳，一片松针落地便知全局风向。',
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
    geography: '北境银蓝河网、峡湾海风与悬崖滑翔停机坪',
    summary:
      '横跨北境峡湾的自由空港联合体。年轻王牌嫌低空限速牌碍眼，气象老宗师撑着油纸伞边喝老茶边替小辈挡风，酸雨天照样满油门起飞。',
    motto: '只要跑道还在、风向未绝，天空就永远属于敢拉满油门的人。',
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
    geography: '南境金黄运河码头、镀金算盘交易所与冒泡泥沼',
    summary:
      '把毛利、赔率与补给线写进日常的商贸强邦。大小姐嘴上催着账单折旧，金库补给车却总在盟友断粮前抢先杀进泥沼，连同某个赌徒的油箱一并加满。',
    motto: '账本拨得越精明，前线的油箱与胆气就越敢往满里加。',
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
    geography: '东境黑铁烟道、煤灰铁道网与日夜低鸣的增幅电塔群',
    summary:
      '盘踞东境铁道带的神秘财团。礼帽绅士铺开黑烟舞台，慈眉工匠在炉火边赶工修甲，而高墙深处的冷峻算力，正悄悄把整座大陆的旧硅碎片收进同一套模型。',
    motto: '丝绒黑烟之后是冰冷铁轨，铁轨尽头藏着旧硅演算的倒计时。',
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
    subtitle: '揭开折页，在茶香与硝烟里执掌五邦棋局',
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

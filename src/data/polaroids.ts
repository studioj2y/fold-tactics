import type { CoId, FactionId } from '../core/types';
import type { LocaleId } from '../i18n';
import type { CampaignProgressMap } from '../ui/campaignProgress';

export interface MissionPolaroidSpec {
  readonly id: string;
  readonly mapId: string;
  readonly code: string;
  readonly actZh: string;
  readonly actEn: string;
  readonly titleZh: string;
  readonly titleEn: string;
  readonly locationZh: string;
  readonly locationEn: string;
  readonly captionZh: string;
  readonly captionEn: string;
  readonly featuredCos: readonly CoId[];
  readonly faction: FactionId;
  readonly artUrl: string;
}

export const CAMPAIGN_POLAROIDS: readonly MissionPolaroidSpec[] = [
  {
    id: 'polaroid_prologue_0_1',
    mapId: 'prologue_0_1',
    code: '0-1',
    actZh: '序章 · 边界来信',
    actEn: 'Prologue · Border Dispatch',
    titleZh: '铆钉新兵',
    titleEn: 'Rivet Recruits',
    locationZh: '绯红盆地 · 东境铁桥',
    locationEn: 'Crimson Basin · East Iron Bridge',
    captionZh: '「第一杯红茶还没凉，布雷兹已经把桥头的黑烟侦察队掀翻在河对岸了。」',
    captionEn: '"Before the first cup of tea cooled, Blaze had already flipped the soot scouts off the east bridge."' ,
    featuredCos: ['blaze'],
    faction: 'crimson',
    artUrl: './assets/polaroids/prologue_0_1.webp'
  },
  {
    id: 'polaroid_prologue_0_2',
    mapId: 'prologue_0_2',
    code: '0-2',
    actZh: '序章 · 边界来信',
    actEn: 'Prologue · Border Dispatch',
    titleZh: '铁壁防线',
    titleEn: 'Iron Bastion',
    locationZh: '绯红盆地 · 赤岩窄谷',
    locationEn: 'Crimson Basin · Redrock Gorge',
    captionZh: '「半块焦糖布丁配一把黄铜钻头——多莉在赤岩峡口替联军钉下了第一道铁壁。」',
    captionEn: '"Half a caramel pudding and one brass drill—Dolly bolted down the Coalition’s first unbreakable gorge."',
    featuredCos: ['dolly', 'blaze'],
    faction: 'crimson',
    artUrl: './assets/polaroids/prologue_0_2.webp'
  },
  {
    id: 'polaroid_prologue_0_3',
    mapId: 'prologue_0_3',
    code: '0-3',
    actZh: '序章 · 边界来信',
    actEn: 'Prologue · Border Dispatch',
    titleZh: '步坦穿插',
    titleEn: 'Combined Breakthrough',
    locationZh: '绯红与苍翠交界 · 前哨桥镇',
    locationEn: 'Border Crossing · Outpost Bridge Town',
    captionZh: '「日落石桥上，红林两面折纸旗第一次并肩迎风，游击队与装甲营彻底打通。」',
    captionEn: '"On the sunset stone bridge, Crimson and Verdant banners flew together as scouts linked up with armor."',
    featuredCos: ['blaze', 'robin'],
    faction: 'verdant',
    artUrl: './assets/polaroids/prologue_0_3.webp'
  },
  {
    id: 'polaroid_campaign_1_1',
    mapId: 'campaign_1_1',
    code: '1-1',
    actZh: '第一幕 · 四国巡访',
    actEn: 'Act I · Four-Nation Tour',
    titleZh: '迷雾哨站',
    titleEn: 'Mist Outpost',
    locationZh: '苍翠雾林 · 深松峭壁',
    locationEn: 'Verdant Woods · Pine Cliff Pass',
    captionZh: '「浓雾遮得住视野，却遮不住希尔达听风校炮的铜喇叭与罗宾点亮的哨灯。」',
    captionEn: '"Fog hid the pines, yet never fooled Hilda’s brass ear-horn or Robin’s steady scout lantern."',
    featuredCos: ['robin', 'hilda'],
    faction: 'verdant',
    artUrl: './assets/polaroids/campaign_1_1.webp'
  },
  {
    id: 'polaroid_campaign_1_2',
    mapId: 'campaign_1_2',
    code: '1-2',
    actZh: '第一幕 · 四国巡访',
    actEn: 'Act I · Four-Nation Tour',
    titleZh: '空中旋翼',
    titleEn: 'Sky Rotors',
    locationZh: '蔚蓝空港 · 悬崖停机坪',
    locationEn: 'Azure Skies · Cliffside Airbase',
    captionZh: '「酸雨初歇，赛琳拧开柑橘苏打，诺亚收起油纸伞——制空权正式回到联军手中。」',
    captionEn: '"As the rain broke, Celine popped a citrus soda and Noah lowered his umbrella—the skies were ours."',
    featuredCos: ['celine', 'noah'],
    faction: 'azure',
    artUrl: './assets/polaroids/campaign_1_2.webp'
  },
  {
    id: 'polaroid_campaign_1_3',
    mapId: 'campaign_1_3',
    code: '1-3',
    actZh: '第一幕 · 四国巡访',
    actEn: 'Act I · Four-Nation Tour',
    titleZh: '烟囱管廊',
    titleEn: 'Smokestack Corridor',
    locationZh: '琥珀湿地 · 黄铜管线墙',
    locationEn: 'Amber Marsh · Brass Pipe Wall',
    captionZh: '「克劳迪娅合上折扇签完拆墙账单，布雷兹已经顺着蒸腾的白汽把坦克开进了缺口。」',
    captionEn: '"Claudia snapped her fan shut on the demolition ledger while Blaze rolled straight through the steam."',
    featuredCos: ['claudia', 'blaze'],
    faction: 'amber',
    artUrl: './assets/polaroids/campaign_1_3.webp'
  },
  {
    id: 'polaroid_campaign_1_4',
    mapId: 'campaign_1_4',
    code: '1-4',
    actZh: '第一幕 · 四国巡访',
    actEn: 'Act I · Four-Nation Tour',
    titleZh: '泥沼赌局',
    titleEn: 'Marsh Gamble',
    locationZh: '琥珀湿地 · 工业运河沼泽',
    locationEn: 'Amber Marsh · Industrial Canals',
    captionZh: '「两枚黄铜骰子在芦苇丛上空翻出满点，赛文踩着气垫坦把泥沼变成了主场牌桌。」',
    captionEn: '"Two brass dice caught the sun over the reeds as Seven turned the marsh into his winning table."',
    featuredCos: ['seven', 'claudia'],
    faction: 'amber',
    artUrl: './assets/polaroids/campaign_1_4.webp'
  },
  {
    id: 'polaroid_campaign_2_1',
    mapId: 'campaign_2_1',
    code: '2-1',
    actZh: '第二幕 · 煤烟与白羽',
    actEn: 'Act II · Soot & White Feather',
    titleZh: '电塔争锋',
    titleEn: 'Pylon Clash',
    locationZh: '千折中线 · 旧硅增幅河谷',
    locationEn: 'Midland Ridge · Relay Pylon Valley',
    captionZh: '「暮色里三座旧硅电塔的电流渐渐平息，赛琳与希尔达一起守住了中线空域。」',
    captionEn: '"Beneath twilight clouds, the three Old Silicon pylons quieted under Celine and Hilda’s crossfire."',
    featuredCos: ['celine', 'hilda'],
    faction: 'azure',
    artUrl: './assets/polaroids/campaign_2_1.webp'
  },
  {
    id: 'polaroid_campaign_2_2',
    mapId: 'campaign_2_2',
    code: '2-2',
    actZh: '第二幕 · 煤烟与白羽',
    actEn: 'Act II · Soot & White Feather',
    titleZh: '双重轰鸣',
    titleEn: 'Dual Thunder',
    locationZh: '东境铁道带 · 要塞外墙',
    locationEn: 'Soot Rail Belt · Fortress Rampart',
    captionZh: '「绯红铁拳碰上琥珀钻头——要塞外墙在欢呼与烟尘里轰然洞开，远方信号弹已升起。」',
    captionEn: '"Crimson gauntlet met Amber drill—the outer rampart cracked wide open beneath rising eastern flares."',
    featuredCos: ['blaze', 'dolly'],
    faction: 'crimson',
    artUrl: './assets/polaroids/campaign_2_2.webp'
  },
  {
    id: 'polaroid_campaign_2_3',
    mapId: 'campaign_2_3',
    code: '2-3',
    actZh: '第二幕 · 煤烟与白羽',
    actEn: 'Act II · Soot & White Feather',
    titleZh: '白羽出击',
    titleEn: 'White Feather Sortie',
    locationZh: '东境铁道带 · 联合前线大道',
    locationEn: 'Soot Rail Belt · Grand Coalition Avenue',
    captionZh: '「当演算曲线宣判绝境，白羽合上活页夹亲临前线——漫天象牙纸羽撕碎了零号的冰冷阵列。」',
    captionEn: '"When cold odds declared defeat, White Feather closed her binder and shattered Zero’s grid at dawn."',
    featuredCos: ['ariel', 'blaze'],
    faction: 'azure',
    artUrl: './assets/polaroids/campaign_2_3.webp'
  },
  {
    id: 'polaroid_campaign_2_4',
    mapId: 'campaign_2_4',
    code: '2-4',
    actZh: '第二幕 · 煤烟与白羽',
    actEn: 'Act II · Soot & White Feather',
    titleZh: '铁轨上的巨兽',
    titleEn: 'Iron Behemoth on Rails',
    locationZh: '东境铁道带 · 终点站台',
    locationEn: 'Soot Rail Belt · Grand Terminus',
    captionZh: '「朝阳照亮终点站台，四国王牌旗帜在彩纸雨中并立——巨炮『雷鸣号』终于彻底熄火。」',
    captionEn: '"Sunrise lit the terminus through falling paper confetti—all four banners stood tall as Thunderbolt fell silent."',
    featuredCos: ['blaze', 'ariel'],
    faction: 'crimson',
    artUrl: './assets/polaroids/campaign_2_4.webp'
  }
];

export function getMissionPolaroidSpec(mapId: string): MissionPolaroidSpec | null {
  return CAMPAIGN_POLAROIDS.find((p) => p.mapId === mapId) ?? null;
}

export function isMissionPolaroidUnlocked(
  mapId: string,
  campaignProgress: CampaignProgressMap,
  forceUnlockAll = false
): boolean {
  if (forceUnlockAll) {
    return true;
  }
  return Boolean(campaignProgress[mapId]);
}

export function localizeMissionPolaroid(
  spec: MissionPolaroidSpec,
  locale: LocaleId
): {
  readonly act: string;
  readonly title: string;
  readonly location: string;
  readonly caption: string;
} {
  if (locale === 'en-US') {
    return {
      act: spec.actEn,
      title: spec.titleEn,
      location: spec.locationEn,
      caption: spec.captionEn
    };
  }
  return {
    act: spec.actZh,
    title: spec.titleZh,
    location: spec.locationZh,
    caption: spec.captionZh
  };
}

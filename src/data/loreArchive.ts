import { getTagSynergyInfo } from '../core/coRules';
import type { CoId, FactionId, StoryDialogueLine } from '../core/types';
import { CO_DEFS } from './cos';
import { CAMPAIGN_MAPS } from './maps';
import {
  type CampaignProgressMap,
  isArielIdentityRevealed,
  isCoUnlocked
} from '../ui/campaignProgress';

export interface WorldChronicleChapter {
  readonly id: string;
  readonly eraLabel: string;
  readonly title: string;
  readonly summary: string;
}

export type LoreRevealStage = 'secretary' | 'initial' | 'revealed';

export interface FactionLoreEntry {
  readonly faction: FactionId;
  readonly name: string;
  readonly tagline: string;
  readonly geography: string;
  readonly unlockAfterMapId?: string;
  readonly fullRevealAfterMapId?: string;
  readonly initialOverview: string;
  readonly fullOverview: string;
}

export interface VisibleFactionLore {
  readonly faction: FactionId;
  readonly name: string;
  readonly tagline: string;
  readonly geography: string;
  readonly stage: Exclude<LoreRevealStage, 'secretary'>;
  readonly overview: string;
}

export interface CoDossierProfile {
  readonly roleLabel: string;
  readonly likes: string;
  readonly dislikes: string;
  readonly bio: string;
  readonly vehicleNote?: string;
  readonly quote: string;
}

export interface CoArchiveDossierEntry {
  readonly coId: CoId;
  readonly unlockAfterMapId?: string;
  readonly fullRevealAfterMapId?: string;
  readonly secretaryProfile?: CoDossierProfile;
  readonly initialProfile?: CoDossierProfile;
  readonly revealedProfile: CoDossierProfile;
}

export interface VisibleCoDossier {
  readonly coId: CoId;
  readonly name: string;
  readonly title: string;
  readonly faction: FactionId;
  readonly stage: LoreRevealStage;
  readonly isPlayableUnlocked: boolean;
  readonly roleLabel: string;
  readonly likes: string;
  readonly dislikes: string;
  readonly bio: string;
  readonly vehicleNote?: string;
  readonly quote: string;
}

export interface SupportSkitChoiceEcho {
  readonly interludeId: string;
  readonly optionId: string;
  readonly insertAfterIndex: number;
  readonly lines: readonly StoryDialogueLine[];
}

export interface SupportSkitSpec {
  readonly id: string;
  readonly rank: 'C' | 'B' | 'A';
  readonly requiredBonds: number;
  readonly title?: string;
  readonly lines: readonly StoryDialogueLine[];
  readonly choiceEchoes?: readonly SupportSkitChoiceEcho[];
}

/**
 * 按玩家在幕间手记中留下的抉择记录（fold-tactics.interludes.choices）拼装支援小剧场台词（纯函数、零 DOM）。
 */
export function resolveSupportSkitLines(
  skit: SupportSkitSpec,
  interludeChoices: Readonly<Record<string, string>> = {}
): {
  readonly lines: readonly StoryDialogueLine[];
  readonly matchedEchoIds: readonly string[];
} {
  if (!skit.choiceEchoes || skit.choiceEchoes.length === 0) {
    return { lines: skit.lines, matchedEchoIds: [] };
  }
  const matched = skit.choiceEchoes.filter(
    (echo) => interludeChoices[echo.interludeId] === echo.optionId
  );
  if (matched.length === 0) {
    return { lines: skit.lines, matchedEchoIds: [] };
  }
  const out: StoryDialogueLine[] = [];
  const matchedEchoIds = matched.map((m) => `${m.interludeId}:${m.optionId}`);
  for (let i = 0; i < skit.lines.length; i++) {
    const line = skit.lines[i];
    if (line) {
      out.push(line);
    }
    for (const echo of matched) {
      if (echo.insertAfterIndex === i) {
        out.push(...echo.lines);
      }
    }
  }
  for (const echo of matched) {
    if (echo.insertAfterIndex >= skit.lines.length || echo.insertAfterIndex < 0) {
      out.push(...echo.lines);
    }
  }
  return { lines: out, matchedEchoIds };
}

export interface TagBondLoreEntry {
  readonly pair: readonly [CoId, CoId];
  readonly stars: 2 | 3 | 4 | 5;
  readonly bonusPct: number;
  readonly title: string;
  readonly teaser: string;
  /** 为后期方案 C 共同出战好感度与支援小剧场预留 */
  readonly bondPointsThreshold?: number;
  readonly supportSkits?: readonly SupportSkitSpec[];
}

const ORDERED_CAMPAIGN_MAP_IDS = CAMPAIGN_MAPS.map((m) => m.id);

function findHighestClearedMapIndex(progress: CampaignProgressMap): number {
  let highest = -1;
  for (let i = 0; i < ORDERED_CAMPAIGN_MAP_IDS.length; i++) {
    const mapId = ORDERED_CAMPAIGN_MAP_IDS[i];
    if (mapId && progress[mapId]) {
      highest = i;
    }
  }
  return highest;
}

function isMapReachedInArchive(
  mapId: string | undefined,
  progress: CampaignProgressMap,
  forceUnlockAll: boolean
): boolean {
  if (!mapId || forceUnlockAll) {
    return true;
  }
  if (progress[mapId]) {
    return true;
  }
  const targetIndex = ORDERED_CAMPAIGN_MAP_IDS.indexOf(mapId);
  if (targetIndex === -1) {
    return false;
  }
  return findHighestClearedMapIndex(progress) >= targetIndex;
}

export const WORLD_CHRONICLE_CHAPTERS: readonly WorldChronicleChapter[] = [
  {
    id: 'static_calamity',
    eraLabel: '纪元前 30 年',
    title: '静电浩劫 · 失落的算力时代',
    summary:
      '三十年前那场席卷千折大陆的高空电磁风暴「静电浩劫」，一夜之间烧熔了几乎所有精密硅基回路。曾经串联全大陆浮空船与自动工厂的中枢塔群同时熄火，旧时代版图自此沿折痕裂成五块各守炉火的折叠拼图。'
  },
  {
    id: 'kerosene_age',
    eraLabel: '新历元年 — 至今',
    title: '煤油纪元 · 齿轮、蒸汽与折纸军工',
    summary:
      '没有芯片的日子里，工匠们用黄铜连杆、液压阀门、柴油锅炉和厚实叠压卡纸重新拧紧了秩序。重坦靠实心履带与拉杆瞄准仪轰鸣爬坡，气象站举着油纸伞和手绘风标测云图，四国在滚烫机油味里养出了热气腾腾的脾气。'
  },
  {
    id: 'old_silicon_mystery',
    eraLabel: '暗流涌动',
    title: '旧硅之谜 · 未燃尽的余烬碎片',
    summary:
      '极少数深埋火山岩层与古电塔基座下的「旧硅碎片」躲过了浩劫，仍在煤灰底下暗自搏动微光。它们能驱动远超当世水准的自动制导与全局演算——近半年来，边境屡屡传出黑衣车队趁夜盗掘旧硅信标的线报，东境烟囱也越冒越浓。'
  },
  {
    id: 'volume_one_prelude',
    eraLabel: '第一卷 · 煤烟与白羽',
    title: '序引 · 跨大陆联合急行军',
    summary:
      '东境桥头刚响起第一记闷雷似的炮声，刚赴任的战地参谋便端着半杯没喝完的红茶被卷进了战局。一路从炽热熔岩谷走到煤灰飞舞的东境铁道，脾气南辕北辙的四国王牌在斗嘴与互助里逐渐摸清彼此底牌，也触碰到了旧硅时代的残响。'
  }
];

export const FACTION_LORE_ENTRIES: readonly FactionLoreEntry[] = [
  {
    faction: 'crimson',
    name: '绯红联邦',
    tagline: '铁血重工',
    geography: '炽红火山岩台地与轰鸣不歇的铸造锅炉群，风里总混着松香焊油和刚出炉的烤麦饼香气。',
    initialOverview:
      '大陆西境最护短的重工邦联。学徒十四岁就能闭眼拧紧六角铆钉，对五页以上的纸面条例深恶痛绝——行军信条向来是“铆钉要牢、铁皮要厚、弟兄一个不能少”。',
    fullOverview:
      '西境最讲义气的硬汉邦联。从拎着液压铁拳砸门的重坦大哥，到拎把黄铜钻头逢山开路的工兵妹妹，绯红工坊信奉钢铁与人一样直来直往：遇上打不开的关口，要么加厚撞角撞碎，要么干脆钻出条新路。'
  },
  {
    faction: 'verdant',
    name: '苍翠议会',
    tagline: '翠林守望',
    geography: '雾锁松林、千丈峭壁与苔原炮台，风吹松针的沙沙声就是天然报警铃。',
    unlockAfterMapId: 'prologue_0_3',
    initialOverview:
      '守望西北雾林的古老议会。习惯把重炮藏进浓雾深林、让游击斥候踩着树冠松影溜进敌背。他们话不多、也不爱敲锣打鼓，却比谁都早一步听见东境飘来的异响。',
    fullOverview:
      '“翠林守望”既是地名也是铁律——前面有狐耳斥候揣着松果甜饼戏耍铁罐头，后面有盲眼炮长单靠铜喇叭听风定标。外人总觉得这片松林慢悠悠的，真踩进去才发觉每片树影底下都藏着伏笔。'
  },
  {
    faction: 'azure',
    name: '蔚蓝同盟',
    tagline: '河谷空港',
    geography: '银蓝河网与悬崖滑翔停机坪相连，海风常年带着咸味和冰镇柑橘苏打的爽气。',
    unlockAfterMapId: 'campaign_1_1',
    initialOverview:
      '横跨北境峡湾的自由空港联合体。只要给足跑道、风向标和一把顺手扳手，这群连“低空限速牌”都当摆设的飞官，敢顶着酸雨风暴把节流阀推到底。',
    fullOverview:
      '蔚蓝同盟既有嫌地面坦克太磨蹭的年轻流星飞官，也有一边煮老茶、一边撑着油纸伞替小辈遮高射炮火的气象老宗师。只要风向站在同盟这边，防线就永远慢他们半个节拍。'
  },
  {
    faction: 'amber',
    name: '琥珀共和',
    tagline: '商贸湿地',
    geography: '金黄运河码头、镀金算盘交易所与咕嘟冒泡的工业泥沼。',
    unlockAfterMapId: 'campaign_1_2',
    initialOverview:
      '把毛利、折旧和补给周期刻进章程的商贸强邦。战前先摇着折扇算清账面，真到盟友前线断油断粮，金库补给车却跑得比谁都勤快。',
    fullOverview:
      '在琥珀共和眼里，没有油弹兜底的奇袭都是赊账——当然，要是某位把战场当牌桌的赌徒老板又在泥沼里全押翻倍，军需大小姐也会边拿扇骨敲他头、边悄悄把他的油箱加满。'
  },
  {
    faction: 'soot',
    name: '煤烟辛迪加',
    tagline: '旧硅财团',
    geography: '东境黑铁烟道、煤灰铁道网与日夜嗡鸣的增幅电塔群。',
    unlockAfterMapId: 'campaign_1_1',
    fullRevealAfterMapId: 'campaign_2_4',
    initialOverview:
      '盘踞东境铁道线的神秘财团。他们用煤灰黑幕遮住视野、沿着四国边界铺管线立电塔，像在按某张冷冰冰的时间表满世界收集「旧硅碎片」。',
    fullOverview:
      '由绝对理性的演算中枢坐镇、手下却聚着讲排场的戏剧绅士与给士兵织围巾的慈眉老总管——这支矛盾重重的财团试图用「雷鸣号」与增幅电塔锁定全大陆战局，最终在四国并肩反击下于东境铁道受挫，退回仍在冒烟的烟囱塔。'
  }
];

export const CO_ARCHIVE_DOSSIERS: readonly CoArchiveDossierEntry[] = [
  {
    coId: 'blaze',
    revealedProfile: {
      roleLabel: '绯红联邦 · 重装先遣队长',
      likes: '刚出炉的烤麦饼、严丝合缝的重型六角铆钉',
      dislikes: '超过五页的书面条例（念到第三行准打呼噜）',
      bio: '嗓门比自家炮管还响亮的护短大哥，永远冲在第一排替弟兄挡下头一波炮火。右臂那具黄铜液压义肢是早年边境抢险换来的勋章，闲下来时他常单手拿它替新兵敲正卡壳弹链，或者顺手敲碎核桃分着吃。',
      vehicleNote:
        '「赤铁男爵」外挂了加压冲击铁拳，冲锋撞人能直接把敌军推退一格；要是对手背后恰好顶着山壁，那声闷响能震落半坡松果。',
      quote: '“五页简报？给我念标题就行，剩下的我拿铁拳读！”'
    }
  },
  {
    coId: 'dolly',
    revealedProfile: {
      roleLabel: '绯红联邦 · 爆破工兵首席',
      likes: '吱吱冒火星的黄铜钻头、双倍焦糖布丁、一切待打通的岩壁',
      dislikes: '“前方死路”警示牌和绕十八道弯的盘山路',
      bio: '说话像连珠炮一样噼里啪啦停不住的改造狂工兵，开口闭口都是“咚咚咚”和“咔哒咔哒”。她对山岩走势和管线接缝有着野兽般的直觉，唯一让亲哥布雷兹头疼的是她兴奋过头时，常把自家刚修好的柏油路也翻成泥坑。',
      vehicleNote:
        '「天元螺旋号」前身是矿区重型掘进机，被她偷偷套上气垫裙摆与双联黄铜钻头，水陆泥沼全速通行，连密封管线接缝都能两下钻穿。',
      quote: '“咚咚咚——听见没？那堵铁墙自己都在求我拿钻头给它开个窗呢！”'
    }
  },
  {
    coId: 'ariel',
    secretaryProfile: {
      roleLabel: '联合司令部 · 首席战情秘书',
      likes: '按年份编号的活页夹、微烫的热红茶、准时签字的报销单',
      dislikes: '超过五页被揉成团的简报、把油料票据当垫桌纸',
      bio: '联合司令部最让人省心——也最让人不敢偷懒的文书管家。每天端着热红茶巡视沙盘桌，顺手把布雷兹塞在手套箱里发霉的简报捞出来归档，再把赛文夹在账本里的白条一一贴上催款标签。哪怕前线炮火连天，她也只会轻推平光镜，用最礼貌的语气递出一份精准到小数点的核查表。',
      quote: '“顺带一提，布雷兹队长——您上周那份简报，正在副驾手套箱里发霉。”'
    },
    revealedProfile: {
      roleLabel: '联合司令部 · 「折页参谋 · 白羽」',
      likes: '合得严丝合缝的活页夹、微烫热红茶、把崩盘战线硬掰回正轨',
      dislikes: '把活生生的士兵当作可舍弃的概率误差',
      bio: '曾与零号同窗研习全局推演的前代传奇战术官。三年前她拒绝了“抹杀人为变量”的极端方案，亲手封存甲板退居文职；直到联军在东境大道被逼到悬崖边，她终于合上活页夹、摘下遮掩锋芒的平光镜，用行动证明公式算不尽的恰恰是人心。',
      vehicleNote:
        '「白羽传令号」停在联邦机库深处蒙尘三年，车体洁白轻灵，自带前线实时补油弹与幸运校正系统——只要它开上主干道，全军士气就绝不会掉线。',
      quote: '“别把这群人的勇气，算进你的平均偏差里。”'
    }
  },
  {
    coId: 'robin',
    unlockAfterMapId: 'prologue_0_2',
    revealedProfile: {
      roleLabel: '苍翠议会 · 树冠游击官',
      likes: '脆烤松果甜饼、在树影里看重型坦克原地打转、给人起外号',
      dislikes: '笔直整齐、毫无掩体可钻的规矩林荫道',
      bio: '戴着狐耳兜帽的林间捣蛋鬼，喊布雷兹永远只叫“大铁罐头”，句尾习惯挂着轻快的“啰”。他能顺着树冠阴影与浅滩芦苇悄无声息摸到敌方炮兵背后，打完一发就溜，气得重甲部队首尾难顾。',
      vehicleNote:
        '「疾风狐」车顶一年四季插满新鲜松枝充当伪装——听说有回伪装得太像真灌木，差点被联合军炊事班连枝拔走烧火熬汤。',
      quote: '“大铁罐头转身那么慢，小心背脊被贴纸条啰！”'
    }
  },
  {
    coId: 'hilda',
    unlockAfterMapId: 'campaign_1_1',
    revealedProfile: {
      roleLabel: '苍翠议会 · 超视距炮术总长',
      likes: '林间风声、安静独处的茶点时光、金属管身微小的共振',
      dislikes: '无意义的大喊大叫（布雷兹的嗓门姑且算友军声呐）',
      bio: '极简寡言的苍翠炮长，偶尔冒出一句冷静到让人接不住的冷幽默。眼伤之后她完全靠风声、回音与心跳节奏来丈量战场；只要罗宾在树梢报上半句方位，她甚至不用睁眼就能把炮弹精准塞进敌军营盘。',
      vehicleNote:
        '「天穹之耳」加装了双侧黄铜听音喇叭与近距平射连杆——要是谁以为贴到这门重炮脸前就能白嫖，多半会当场收获一发零距离问候。',
      quote: '“……你的心跳，比你的嘴诚实。”'
    }
  },
  {
    coId: 'celine',
    unlockAfterMapId: 'campaign_1_2',
    revealedProfile: {
      roleLabel: '蔚蓝同盟 · 第一空艇王牌',
      likes: '顺风起飞的清晨、冰镇柑橘苏打、迎风猎猎响的蓝围巾',
      dislikes: '停机坪上晃眼的“低空限速”警示牌',
      bio: '性格爽朗得像高空晴风的王牌飞官，左眼角短疤是早年冒雨抢修旋翼留下的纪念。嘴上总毒舌嫌地面坦克爬得像铁乌龟，真看到布雷兹替大家硬吃火力，第一个压低高度俯冲清场的也是她。',
      vehicleNote:
        '「苍隼」旋翼炮艇被她把减重和省油调到了变态水准，飞过半张地图几乎不掉待机油料，尾翼上那条亮蓝长围巾就是她的活体风向标。',
      quote: '“限速牌？那是给地面上那些铁乌龟看的。”'
    }
  },
  {
    coId: 'noah',
    unlockAfterMapId: 'campaign_1_2',
    revealedProfile: {
      roleLabel: '蔚蓝同盟 · 气象学会老宗师',
      likes: '慢火煮老茶、手绘泛黄海图、关键时刻替小辈撑伞兜底',
      dislikes: '晴空万里连半朵云都没有的枯燥大晴天',
      bio: '嘴上永远挂着“现在的年轻人毛毛躁躁”，手里却稳稳端着油纸伞和紫砂壶的顽童老爷子。平日里最爱跟赛琳拌嘴，真遇上敌方防空网齐射时，第一个撑伞替小丫头挡住高射炮火的永远是他。',
      vehicleNote:
        '「云顶王座」伞盖底下藏着台手动造雾锅炉，能随时拉起酸雨或雷暴护住周边友军——老爷子坚持声称当初只是为了下雨好泡茶。',
      quote: '“云都不赶路，你们急个什么劲。”'
    }
  },
  {
    coId: 'claudia',
    unlockAfterMapId: 'campaign_1_3',
    revealedProfile: {
      roleLabel: '琥珀共和 · 军工财团掌门',
      likes: '严丝合缝的红字账本、加双份棉花糖的热可可、摇折扇听算盘响',
      dislikes: '呆账坏账、超支报销，以及某位赌徒签在餐巾纸上的白条',
      bio: '摇着镀金折扇笑眯眯谈生意的大小姐，表面连打一发炮弹都要折算毛利和折旧，实则是联军最靠谱的金库靠山。嘴上天天威胁要断掉赛文的油料配额，背地里每次出发前却总记得先把他的油箱悄悄加满。',
      vehicleNote:
        '「金融号」轻坦装了防弹后勤金库舱，行军路上顺便给邻格友军免费补油弹——侧面排气管平时还能顺手温一壶棉花糖可可。',
      quote: '“这一炮四百二十 G，麻烦打准一点，谢谢。”'
    }
  },
  {
    coId: 'seven',
    unlockAfterMapId: 'campaign_1_4',
    revealedProfile: {
      roleLabel: '琥珀共和 · 运河游乐场东家',
      likes: '骨质骰子撞桌沿的脆响、把五五开变成全押的刺激感',
      dislikes: '按部就班算小账、毫无波澜的闷平局',
      bio: '永远西装笔挺、笑容张扬的街头派雅痞赌徒。局面越险他口哨吹得越欢，整天用欠条气得克劳迪娅拿折扇敲他；可每当联军卡在泥沼死局里，也只有他敢吹着口哨把气垫队直接推上最危险的底池。',
      vehicleNote:
        '「豪赌号」炮塔顶焊着一台亮闪闪的三格拉杆轮盘——据说原型车最初还是他从克劳迪娅名下车行“凭本事赢”来的。',
      quote: '“输？那只是庄家还没翻牌而已。”'
    }
  },
  {
    coId: 'cinder',
    unlockAfterMapId: 'campaign_1_1',
    fullRevealAfterMapId: 'campaign_2_4',
    initialProfile: {
      roleLabel: '煤烟辛迪加 · 礼帽特使',
      likes: '黄铜怀表、讲究的开场独白与丝绒谢幕礼',
      dislikes: '把绒面大衣淋成落汤鸡的讨厌细雨',
      bio: '频频现身四国边境的黑烟指挥官。哪怕机甲正朝对面喷着呛人煤雾，他也不忘先摘下高顶礼帽优雅鞠躬。更像是来试探联军成色的剧场总监，每次退场都要把披风甩出舞台谢幕的弧度。',
      vehicleNote: '「黑烟城」肩头烟囱能喷出浓密黑幕，靠得太近的部队连瞄准镜都会发沉。',
      quote: '“容我摘帽致意——第一幕的追光，总得留给体面的反派。”'
    },
    revealedProfile: {
      roleLabel: '煤烟辛迪加 · 「黑烟城主」',
      likes: '三幕式戏剧台本、精密怀表齿轮、棋逢对手的老牌宿将',
      dislikes: '雨水打湿礼服衬里、毫无美感的粗暴混战',
      bio: '把战火当成复古舞台剧来演出的反派绅士。他与希尔达、诺亚这等老练将领颇有些惺惺相惜，明知零号的绝对演算未必尽善尽美，仍秉持契约精神押运「雷鸣号」西进，直到东境铁道败退也像拉上丝绒帷幕般体面离场。',
      vehicleNote:
        '「黑烟城」内置双层煤灰加压炉，既是移动剧场追光台，也能用压迫性黑烟帷幕牢牢锁住周边敌军的火力与节奏。',
      quote: '“精彩得值得加演的谢幕——下一幕在烟囱塔下，诸位请务必准时入座。”'
    }
  },
  {
    coId: 'cog',
    unlockAfterMapId: 'campaign_1_4',
    fullRevealAfterMapId: 'campaign_2_4',
    initialProfile: {
      roleLabel: '煤烟辛迪加 · 工坊老主顾',
      likes: '织毛线围巾、烤面包配热铁皮、把每个铜齿轮擦得锃亮',
      dislikes: '糟蹋好钢材、让前线兵娃子饿着肚子出操',
      bio: '架着圆框眼镜、笑得像邻家大婶一样热心肠的敌方总工。在琥珀湿地交手时，她一边给自家兵娃子发紫毛线围巾，一边像管家婆似的指挥活体流水线，撤退前还忍不住夸多莉的钻头手艺真俊。',
      vehicleNote: '「慈母工坊」背后的黄铜机械臂仿佛长了眼睛，随手一焊就能把残血友军修个七七八八。',
      quote: '“哎呀，红发小家伙的钻头手艺真俊——下回可不许乱蹭泥巴啰！”'
    },
    revealedProfile: {
      roleLabel: '煤烟辛迪加 · 首席兵工总管',
      likes: '毛线编织、炉灶热面点、有灵气又肯吃苦的年轻工兵',
      dislikes: '偷工减料和把珍贵铁皮白白丢进沼泽',
      bio: '一手包办辛迪加半数重工与「雷鸣号」巨炮装配的传奇巧匠。她真心把前线小兵当自家孩子照看，连跟联军打仗也像在考校别家学徒；听说她背地里一直盘算着等仗打完，就拿双倍焦糖布丁把多莉拐来当关门徒弟。',
      vehicleNote:
        '「慈母工坊」四条多功能黄铜机械臂能同时拧紧六分螺栓与织毛线收针，连战地铸造厂都能在她的调度下连夜翻倍出货。',
      quote: '“哎呀，炉火刚好，孩子们别空着肚子上阵呀——对面的小家伙也是。”'
    }
  },
  {
    coId: 'zero',
    unlockAfterMapId: 'campaign_2_1',
    fullRevealAfterMapId: 'campaign_2_4',
    initialProfile: {
      roleLabel: '煤烟辛迪加 · 远端演算中枢',
      likes: '绝对无尘的纯白秩序、零误差收敛曲线',
      dislikes: '脱离概率模型的噪声与情绪波动',
      bio: '在中线电塔群首次通过合成频道发声的冷峻首脑。他全无多余寒暄，把四国此前每场交锋都视作校准「旧硅网络」的对照样本——唯有频道另一端响起某位秘书官熟悉的调度韵律时，那道平直的电子音才罕见地停滞了半秒。',
      quote: '“你们的战术期望为负值。停止无效消耗。”'
    },
    revealedProfile: {
      roleLabel: '煤烟辛迪加 · 最高执行总裁',
      likes: '绝对零偏差模型、安静无尘的纯白演算室',
      dislikes: '不可控的情感变量与脱离公式的侥幸翻盘',
      bio: '曾与爱芮尔同窗的旧时代理想主义者，因目睹「静电浩劫」后的失序而走入极端——试图用旧硅算力替整座大陆锁死“零失误”的和平。直到在「白羽出击」与东境铁道接连败给四国那股算不准的信任与傻劲，他额前绿菱晶片才终于裂开一丝名为动摇的缝隙。',
      vehicleNote:
        '「巴别塔」重装指挥机甲搭载整套旧硅实时校验矩阵，交火瞬间便能提前封死反击向量——唯独对爱芮尔的旧调度格式，还留着一行一直没舍得删掉的注释。',
      quote: '“……这组超出阈值的误差，看来必须重新写进下一轮模型。”'
    }
  }
];

export const TAG_BOND_LORE_ENTRIES: readonly TagBondLoreEntry[] = [
  // ★★★★★ (+30%)
  {
    pair: ['cinder', 'cog'],
    stars: 5,
    bonusPct: 30,
    title: '黑烟帝国',
    teaser:
      '“男爵，大衣纽扣快崩了，站稳让我缝两针。”“劳驾夫人——记得给袖口留出摘帽致意的余量，第一幕不能卡壳。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['cinder', 'zero'],
    stars: 5,
    bonusPct: 30,
    title: '终局黑幕',
    teaser:
      '“总裁大人，这幕压轴戏容我先铺三层黑烟丝绒？”“准许。只需将敌军射界压缩至预设区间。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['cog', 'zero'],
    stars: 5,
    bonusPct: 30,
    title: '机械神谕',
    teaser:
      '“小零呀，算力再高也别忘往锅炉里加勺机油、吃块热面包。”“收到，总管。产线效率已按您的方案上调百分之三十。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },

  // ★★★★ (+20%)
  {
    pair: ['ariel', 'blaze'],
    stars: 4,
    bonusPct: 20,
    title: '白羽炽拳',
    teaser:
      '“参谋只管点红圈，我抡铁拳硬撞过去！”“收到，布雷兹队长——左翼缺口已标出，顺带一提，别把五页简报又塞进工具箱。”',
    bondPointsThreshold: 0,
    supportSkits: [
      {
        id: 'skit_ariel_blaze_c',
        rank: 'C',
        requiredBonds: 0,
        title: '红茶与热胶简报',
        lines: [
          {
            speakerCo: 'blaze',
            side: 'left',
            expression: 'happy',
            mood: 'excited',
            text: '哈哈！说起来，新参谋刚进帐篷报到那天，我还真以为会被你那摞厚条例直接劝退呢！'
          },
          {
            speakerCo: 'ariel',
            side: 'right',
            expression: 'happy',
            mood: 'calm',
            text: '那是您低估了参谋的定力。不过那天早上的第一课，我确实悄悄在桌面上放了一道小考题。'
          },
          {
            speakerCo: 'blaze',
            side: 'left',
            expression: 'default',
            mood: 'smug',
            text: '行行行，反正现在咱仨一个画红圈、一个抡铁拳、一个定大局，比当年任何一份手册都管用！'
          }
        ],
        choiceEchoes: [
          {
            interludeId: 'interlude_0',
            optionId: 'tea',
            insertAfterIndex: 1,
            lines: [
              {
                speakerCo: 'ariel',
                side: 'right',
                expression: 'happy',
                mood: 'smug',
                text: '参谋当时二话不说先捧起了大吉岭热红茶，一眼就发现了杯底那张铅笔摘要——懂得挑重点的人，才镇得住东境战局。'
              }
            ]
          },
          {
            interludeId: 'interlude_0',
            optionId: 'briefing',
            insertAfterIndex: 1,
            lines: [
              {
                speakerCo: 'ariel',
                side: 'right',
                expression: 'default',
                mood: 'calm',
                text: '参谋当时竟规规矩矩先抓起了五页签收表和钢笔，连热红茶都等我温着——比某位拿手册拍蚊子的队长可省心多了。'
              }
            ]
          }
        ]
      }
    ]
  },
  {
    pair: ['ariel', 'zero'],
    stars: 4,
    bonusPct: 20,
    title: '命运对弈',
    teaser:
      '“当年桌上没分完的那局残棋，没想到会用真炮弹摆开。”“旧公式算漏了人心，零号。这一局的偏差，由我们亲自填满。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['blaze', 'dolly'],
    stars: 4,
    bonusPct: 20,
    title: '热血钻头',
    teaser:
      '“多莉！开路别把我的重坦也埋进泥里！”“咚咚咚——安啦哥！我刚把你前方的死胡同钻成了双车道，踩油门冲！”',
    bondPointsThreshold: 0,
    supportSkits: [
      {
        id: 'skit_blaze_dolly_c',
        rank: 'C',
        requiredBonds: 0,
        title: '扳手、布丁与新参谋',
        lines: [
          {
            speakerCo: 'dolly',
            side: 'right',
            expression: 'happy',
            mood: 'excited',
            text: '咔哒咔哒！哥，你上次说新来的参谋特别合拍，第一天在帐篷里到底是啥脾气呀？'
          },
          {
            speakerCo: 'blaze',
            side: 'left',
            expression: 'happy',
            mood: 'smug',
            text: '嘿，可别小看人家！比我会看沙盘、比你还会管补给，连厚简报都不带眨眼的！'
          },
          {
            speakerCo: 'dolly',
            side: 'right',
            expression: 'serious',
            mood: 'angry',
            text: '哼，那也不许再把我的黄铜扳手塞进炮塔里！下次修车可要拿两杯焦糖布丁来换！'
          }
        ],
        choiceEchoes: [
          {
            interludeId: 'interlude_0',
            optionId: 'tea',
            insertAfterIndex: 1,
            lines: [
              {
                speakerCo: 'blaze',
                side: 'left',
                expression: 'happy',
                mood: 'excited',
                text: '听说进门连大吉岭热茶都先干了再看简报——跟咱绯红工坊先吃热烤麦饼再干活一个路子，痛快！'
              }
            ]
          },
          {
            interludeId: 'interlude_0',
            optionId: 'briefing',
            insertAfterIndex: 1,
            lines: [
              {
                speakerCo: 'blaze',
                side: 'left',
                expression: 'shocked',
                mood: 'smug',
                text: '人家报到那天先埋头签了五页条例，红茶摆手边都没顾上喝——要换成我，早拿手册垫桌脚咯！'
              }
            ]
          }
        ]
      }
    ]
  },
  {
    pair: ['blaze', 'hilda'],
    stars: 4,
    bonusPct: 20,
    title: '炮火与铁骑',
    teaser:
      '“希尔达妹子，听见我喊‘砸’就往下丢炮弹哈！”“……不必喊那么大声。你在三公里外嚼烤麦饼我都听得见。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['hilda', 'robin'],
    stars: 4,
    bonusPct: 20,
    title: '森林之声',
    teaser:
      '“树梢风动，正北三格，两门大铁罐头啰。”“……收到。半息之后请低头，记得护好你的松果甜饼。”',
    bondPointsThreshold: 0,
    supportSkits: [
      {
        id: 'skit_hilda_robin_c',
        rank: 'C',
        requiredBonds: 0,
        title: '松针与铜喇叭',
        lines: [
          {
            speakerCo: 'robin',
            side: 'left',
            expression: 'happy',
            mood: 'smug',
            text: '希尔达姐，我刚烤的松果甜饼才掰开一半，你怎么隔着三棵冷杉就听见啦？'
          },
          {
            speakerCo: 'hilda',
            side: 'right',
            expression: 'happy',
            mood: 'calm',
            text: '……酥皮落进油纸袋的脆响，比履带碾过碎石好认得多。分我半块，别让布雷兹听见。'
          },
          {
            speakerCo: 'robin',
            side: 'left',
            expression: 'happy',
            mood: 'excited',
            text: '遵命啰！顺带报个风信——东边草丛里蹲着两台蠢铁罐头，等吃完甜饼咱们再给它们点礼花！'
          }
        ]
      }
    ]
  },

  // ★★★ (+15%)
  {
    pair: ['ariel', 'celine'],
    stars: 3,
    bonusPct: 15,
    title: '白羽苍穹',
    teaser:
      '“参谋终于下场啦？高空清障全包在我身上！”“多谢赛琳——顺风航道已在图上标净，冰箱里也替你留了柑橘苏打。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['ariel', 'claudia'],
    stars: 3,
    bonusPct: 15,
    title: '金章密令',
    teaser:
      '“折扇一合，这批加急支票不收利息哦！”“多谢克劳迪娅小姐体谅——顺带一提，您扣住赛文油料的那张罚单我也一并归档了。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['ariel', 'hilda'],
    stars: 3,
    bonusPct: 15,
    title: '精密弹道',
    teaser:
      '“风偏和十年前旧历册上的批注分毫不差呢。”“……你果然不是只翻过档案的文官吧，爱芮尔——下次红茶我替你温。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['blaze', 'seven'],
    stars: 3,
    bonusPct: 15,
    title: '豪赌铁拳',
    teaser:
      '“哈哈！老兄这把骰子摇得比我锤子还响！”“必须的嘛，一个靠拳头砸、一个靠筹码压，今晚底池归咱俩！”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['celine', 'hilda'],
    stars: 3,
    bonusPct: 15,
    title: '鹰眼炮幕',
    teaser:
      '“云层上面视野通透，坐标甩给你啦！”“……已锁定。蓝色流星尽管开节流阀，炮弹会绕开你的尾流。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['celine', 'noah'],
    stars: 3,
    bonusPct: 15,
    title: '风暴之翼',
    teaser:
      '“老爷子！别突然把我的顺风变成酸雨呀！”“急个什么劲，老朽正用乌云把对面高射炮的眼睛全糊住呢！”',
    bondPointsThreshold: 0,
    supportSkits: [
      {
        id: 'skit_celine_noah_c',
        rank: 'C',
        requiredBonds: 0,
        title: '低空限速与老茶炉',
        lines: [
          {
            speakerCo: 'celine',
            side: 'right',
            expression: 'serious',
            mood: 'angry',
            text: '老爷子！塔台跑道边那块“低空限速”木牌，是不是您趁我加燃料时又偷偷往高处钉了两寸？！'
          },
          {
            speakerCo: 'noah',
            side: 'left',
            expression: 'happy',
            mood: 'smug',
            text: '哼，谁叫你昨天掠过塔顶时把老朽茶炉里的火星子全卷上天了？少喝两瓶柑橘苏打，飞稳当些！'
          },
          {
            speakerCo: 'celine',
            side: 'right',
            expression: 'happy',
            mood: 'excited',
            text: '好啦好啦！下回替您把跑道尽头那排高射炮扫干净，顺带空投一罐冰镇橘子汽水赔罪！'
          }
        ]
      }
    ]
  },
  {
    pair: ['celine', 'robin'],
    stars: 3,
    bonusPct: 15,
    title: '疾风迅雷',
    teaser:
      '“比比看谁先摸进对面后排拆仓库？”“输的人请客十盒松果甜饼加两箱柑橘苏打——限速牌不算数啰！”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['claudia', 'dolly'],
    stars: 3,
    bonusPct: 15,
    title: '重工契约',
    teaser:
      '“多莉小姐，钻头损耗算公费，但请绕开我刚收复的市集。”“咔哒——保证只钻敌人地基，顺便给你留条修路通道！”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['claudia', 'seven'],
    stars: 3,
    bonusPct: 15,
    title: '庄家通吃',
    teaser:
      '“赛文！你敢全押军费我就把你丢进账房抵债！”“大小姐息怒嘛——赢下的城市全归你记毛利，我只要口哨声！”',
    bondPointsThreshold: 0,
    supportSkits: [
      {
        id: 'skit_claudia_seven_c',
        rank: 'C',
        requiredBonds: 0,
        title: '运河茶寮的十七张白条',
        lines: [
          {
            speakerCo: 'claudia',
            side: 'left',
            expression: 'serious',
            mood: 'calm',
            text: '赛文先生，请停下你手里那对骨骰。运河船坞上月预支的那批机油，至今还挂在应收折旧栏里。'
          },
          {
            speakerCo: 'seven',
            side: 'right',
            expression: 'happy',
            mood: 'smug',
            text: '哎呀大小姐，账面冷冰冰的哪有牌桌热乎？真算起来，前几天在茶寮里咱们可还请新参谋做过公证呢！'
          },
          {
            speakerCo: 'claudia',
            side: 'left',
            expression: 'default',
            mood: 'smug',
            text: '少拿参谋当挡箭牌。今日战果若低于七成毛利，你就去财务室替我把整箱红票据按日期排齐。'
          }
        ],
        choiceEchoes: [
          {
            interludeId: 'interlude_6',
            optionId: 'audit',
            insertAfterIndex: 1,
            lines: [
              {
                speakerCo: 'claudia',
                side: 'left',
                expression: 'happy',
                mood: 'smug',
                text: '多亏参谋那天当机立断接过红钢笔帮我对清了底账——扣下你那箱加急弹药后，军费报表整整漂亮了三个百分点。'
              },
              {
                speakerCo: 'seven',
                side: 'right',
                expression: 'shocked',
                mood: 'angry',
                text: '呜哇，参谋您怎么连大小姐的复利算盘都学会了呀！下次可得给我留枚幸运筹码！'
              }
            ]
          },
          {
            interludeId: 'interlude_6',
            optionId: 'dice',
            insertAfterIndex: 1,
            lines: [
              {
                speakerCo: 'seven',
                side: 'right',
                expression: 'happy',
                mood: 'excited',
                text: '瞧见没，连参谋那天都陪我猜了一把大小！手气正旺的时候就该顺风加注嘛！'
              },
              {
                speakerCo: 'claudia',
                side: 'left',
                expression: 'serious',
                mood: 'angry',
                text: '所以那天记下的双倍利息，已经由我的折扇亲自敲定生效了——赛文先生，请签收罚单。'
              }
            ]
          }
        ]
      }
    ]
  },
  {
    pair: ['dolly', 'noah'],
    stars: 3,
    bonusPct: 15,
    title: '天崩地裂',
    teaser:
      '“这毛躁丫头一钻地，把老朽蓄半天的雨云都震散啰——”“嘿嘿，老爷子再多降点泥水嘛，泥巴越多我钻得越欢实！”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['hilda', 'noah'],
    stars: 3,
    bonusPct: 15,
    title: '雷鸣炮火',
    teaser:
      '“……雨点砸在炮管上的节拍，比人说话好听。”“难得遇上懂听雨的年轻后生——来，老朽起风，你来收尾。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['robin', 'seven'],
    stars: 3,
    bonusPct: 15,
    title: '奇袭轮盘',
    teaser:
      '“我踩树影摸背脊，你坐气垫从泥水里押大？”“妙极啰——一个贴纸条、一个翻底牌，庄家今天通吃！”',
    bondPointsThreshold: 0,
    supportSkits: []
  }
];

// Sanity check against CO_DEFS & getTagSynergyInfo in dev/tests via pure selectors
export function getVisibleFactionLore(
  progress: CampaignProgressMap,
  forceUnlockAll = false
): readonly VisibleFactionLore[] {
  const result: VisibleFactionLore[] = [];
  for (const entry of FACTION_LORE_ENTRIES) {
    if (!isMapReachedInArchive(entry.unlockAfterMapId, progress, forceUnlockAll)) {
      continue;
    }
    const isFull = isMapReachedInArchive(
      entry.fullRevealAfterMapId,
      progress,
      forceUnlockAll
    );
    const stage: 'initial' | 'revealed' =
      entry.fullRevealAfterMapId && !isFull ? 'initial' : 'revealed';
    result.push({
      faction: entry.faction,
      name: entry.name,
      tagline: entry.tagline,
      geography: entry.geography,
      stage,
      overview: stage === 'initial' ? entry.initialOverview : entry.fullOverview
    });
  }
  return result;
}

export function getVisibleCoDossiers(
  progress: CampaignProgressMap,
  forceUnlockAll = false
): readonly VisibleCoDossier[] {
  const arielRevealed = isArielIdentityRevealed(progress, forceUnlockAll);
  const result: VisibleCoDossier[] = [];

  for (const entry of CO_ARCHIVE_DOSSIERS) {
    const def = CO_DEFS[entry.coId];

    if (entry.coId === 'ariel') {
      const stage: LoreRevealStage = arielRevealed ? 'revealed' : 'secretary';
      const profile = arielRevealed
        ? entry.revealedProfile
        : (entry.secretaryProfile ?? entry.revealedProfile);
      result.push({
        coId: entry.coId,
        name: def.name,
        title: arielRevealed ? def.title : '首席战情秘书',
        faction: def.faction,
        stage,
        isPlayableUnlocked: arielRevealed,
        roleLabel: profile.roleLabel,
        likes: profile.likes,
        dislikes: profile.dislikes,
        bio: profile.bio,
        vehicleNote: arielRevealed ? profile.vehicleNote : undefined,
        quote: profile.quote
      });
      continue;
    }

    if (!isMapReachedInArchive(entry.unlockAfterMapId, progress, forceUnlockAll)) {
      continue;
    }

    const playableUnlocked = isCoUnlocked(entry.coId, progress, forceUnlockAll);
    const isFull = entry.fullRevealAfterMapId
      ? playableUnlocked ||
        isMapReachedInArchive(entry.fullRevealAfterMapId, progress, forceUnlockAll)
      : true;
    const stage: LoreRevealStage = isFull ? 'revealed' : 'initial';
    const profile =
      stage === 'initial' && entry.initialProfile
        ? entry.initialProfile
        : entry.revealedProfile;

    result.push({
      coId: entry.coId,
      name: def.name,
      title: def.title,
      faction: def.faction,
      stage,
      isPlayableUnlocked: playableUnlocked,
      roleLabel: profile.roleLabel,
      likes: profile.likes,
      dislikes: profile.dislikes,
      bio: profile.bio,
      vehicleNote: profile.vehicleNote,
      quote: profile.quote
    });
  }

  return result;
}

export function getVisibleTagBonds(
  progress: CampaignProgressMap,
  forceUnlockAll = false
): readonly TagBondLoreEntry[] {
  const dossiers = getVisibleCoDossiers(progress, forceUnlockAll);
  const readyCoSet = new Set<CoId>();
  for (const dossier of dossiers) {
    if (dossier.stage !== 'secretary') {
      readyCoSet.add(dossier.coId);
    }
  }

  return TAG_BOND_LORE_ENTRIES.filter((entry) => {
    const [a, b] = entry.pair;
    if (!readyCoSet.has(a) || !readyCoSet.has(b)) {
      return false;
    }
    // 防剧透双保险：未揭晓爱芮尔时严禁暴露任何含爱芮尔的羁绊
    if (
      (a === 'ariel' || b === 'ariel') &&
      !isArielIdentityRevealed(progress, forceUnlockAll)
    ) {
      return false;
    }
    // 校验核心规则表命名一致性（保持与 coRules 纯表联动）
    const synergy = getTagSynergyInfo(a, b);
    return synergy.stars === entry.stars;
  });
}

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

export interface SupportSkitSpec {
  readonly id: string;
  readonly rank: 'C' | 'B' | 'A';
  readonly requiredBonds: number;
  readonly lines: readonly StoryDialogueLine[];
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
      '三十年前那场席卷千折大陆的高空电磁风暴「静电浩劫」在一夜之间烧毁了几乎所有精密硅基回路。曾经串联起全大陆浮空船与自动工厂的中枢塔群同时熄火，旧时代地图也自此裂成五块各自为政的折叠拼图。'
  },
  {
    id: 'kerosene_age',
    eraLabel: '新历元年 — 至今',
    title: '煤油纪元 · 齿轮、蒸汽与折纸军工',
    summary:
      '没有芯片的岁月里，工匠们用黄铜管道、液压连杆、柴油机组与高强度叠压卡纸重建了文明。重坦靠实心履带与拉杆瞄准仪轰鸣前行，气象站借纸伞与风标手绘云图，四国在轰隆作响的机械冒险气息里重拾热忱与秩序。'
  },
  {
    id: 'old_silicon_mystery',
    eraLabel: '暗流涌动',
    title: '旧硅之谜 · 未燃尽的余烬碎片',
    summary:
      '极少数深埋在火山岩层与古电塔基座下的「旧硅碎片」躲过了当年浩劫。它们能驱动远超当世标准的自动制导与全局推演。近半年来，大陆边境频频传出不明武装趁夜挖掘旧硅信标的目击报告，东境的煤烟也越烧越浓。'
  },
  {
    id: 'volume_one_prelude',
    eraLabel: '第一卷 · 煤烟与白羽',
    title: '序引 · 跨大陆联合急行军',
    summary:
      '随着绯红东境前哨桥头打响第一炮，刚赴任的联合司令部战地参谋与四国性格迥异的王牌指挥官们先后卷入战局。从炙热铸造谷一路穿行到漫天飞烟的东境铁道，一场关乎信念、默契与旧年真相的旅程就此展开。'
  }
];

export const FACTION_LORE_ENTRIES: readonly FactionLoreEntry[] = [
  {
    faction: 'crimson',
    name: '绯红联邦',
    tagline: '铁血重工',
    geography: '炽红火山岩台地与巨型铸造锅炉群，处处飘散松香焊油与热麦饼香气。',
    initialOverview:
      '大陆西境最讲义气的重工邦联。街头学徒十四岁就会拧六角铆钉，行军宗旨向来是“装甲够厚、拳头够硬、弟兄一个不落”。',
    fullOverview:
      '大陆西境最讲义气的重工邦联。从前线大铁罐头到会打洞的矿山螺旋钻，绯红工坊信奉机械与人的血性一样直来直往——遇到打不开的门，不是加厚撞角，就是直接掘出新路。'
  },
  {
    faction: 'verdant',
    name: '苍翠议会',
    tagline: '翠林守望',
    geography: '雾锁松林、千丈峭壁与隐秘苔原炮台，风声和树影就是天然哨站。',
    unlockAfterMapId: 'prologue_0_3',
    initialOverview:
      '守望西北雾林的古老联邦，习惯把重炮掩藏在密林深处、让游击斥候贴着树冠奔跑。他们很少大张旗鼓，却比谁都早听见东境传来的风吹草动。',
    fullOverview:
      '“翠林守望”既是地名也是信条——林间潜行的狐耳哨兵与盲听风偏定标的超视距炮阵组成了令敌军头疼的双保险，外人看似慢半拍的松林，实则步步皆是伏笔。'
  },
  {
    faction: 'azure',
    name: '蔚蓝同盟',
    tagline: '河谷空港',
    geography: '纵横交错的银蓝河网与悬崖滑翔停机坪，海风与柑橘汽水终年不断。',
    unlockAfterMapId: 'campaign_1_1',
    initialOverview:
      '横跨千折北境峡湾的自由空港联合体。只要给他们跑道、风向标和一把顺手的修理扳手，连酸雨台风天都敢拉满节流阀冲上云端。',
    fullOverview:
      '蔚蓝同盟既有追求极限尾流的年轻王牌，也坐镇着能看穿云层脾气的老派气象学家。空天机动与气象借势在这里被练成了日常艺术，只要风向站在同盟这边，防线就永远慢他们半拍。'
  },
  {
    faction: 'amber',
    name: '琥珀共和',
    tagline: '商贸湿地',
    geography: '金黄运河码头、镀金齿轮交易所与冒着气泡的工业泥沼。',
    unlockAfterMapId: 'campaign_1_2',
    initialOverview:
      '把“成本、赔率与后勤效率”刻进共和国宪章的商贸强邦。战前要算折旧率，战中要算补给线，不过真遇上同盟兄弟断粮，金库大门开得比谁都爽快。',
    fullOverview:
      '在琥珀共和眼里，再华丽的奇袭没有油弹支撑也只是纸上谈兵——当然，如果某位爱掷骰子的气垫车老板顺手把底池翻倍，军需大小姐也会边叹气边把补给车塞进泥沼前线。'
  },
  {
    faction: 'soot',
    name: '煤烟辛迪加',
    tagline: '旧硅财团',
    geography: '东境黑铁烟道、高耸煤灰铁道网与隐秘增幅电塔群。',
    unlockAfterMapId: 'campaign_1_1',
    fullRevealAfterMapId: 'campaign_2_4',
    initialOverview:
      '盘踞东境铁道线的神秘重工财团。他们以煤灰帷幕遮蔽视野、沿四国边境修筑管线和信号塔，似乎正在按某种精密日程收集「旧硅碎片」。',
    fullOverview:
      '由冷酷中枢主导、却聚拢了戏剧绅士与慈眉老工匠的矛盾财团。辛迪加企图用「雷鸣号」与增幅电塔拼出覆盖大陆的绝对演算网络以“根除战乱变量”，最终在四国并肩反击下于东境铁道受挫退回烟囱塔。'
  }
];

export const CO_ARCHIVE_DOSSIERS: readonly CoArchiveDossierEntry[] = [
  {
    coId: 'blaze',
    revealedProfile: {
      roleLabel: '绯红联邦 · 重装先遣队长',
      likes: '刚出炉的烤麦饼、精准咬合的重型铆钉',
      dislikes: '超过五页的书面报告（看三行准打瞌睡）',
      bio: '嗓门比自家炮管还响亮的豪爽大哥，永远冲在战线最前排帮队友顶住第一波火力。右臂那具厚重的黄铜液压义肢是旧年边境抢险留下的勋章，闲下来时常用它徒手帮新手敲正卡壳的弹链。',
      vehicleNote:
        '座驾「赤铁男爵」加装了外置冲击铁拳，冲锋时能直接把挡路敌军撞退一格；要是后面正好顶着墙，那声“咚”能震落半坡松果。',
      quote: '“报表放桌上，前线交给我——铁皮厚就是最大的道理！”'
    }
  },
  {
    coId: 'dolly',
    revealedProfile: {
      roleLabel: '绯红联邦 · 爆破工兵首席',
      likes: '闪亮的黄铜螺旋钻、焦糖布丁、一切能挖穿的岩壁',
      dislikes: '一动不动的“死胡同”和绕远路的指示牌',
      bio: '眼里时刻闪着小星星的改造狂热工兵，坚信“世上本没有路，钻过去就是高速路”。她对管线接缝和山岩走势有着惊人的直觉，唯一让长辈头疼的是兴奋过头时常把己方刚修好的路也翻成泥坑。',
      vehicleNote:
        '「天元螺旋号」原本是矿区重型掘进机，被她私自套上气垫裙摆与双联钻头，水陆泥沼通吃，连密封管线接缝都能两回合咬穿。',
      quote: '“挡路？等我把转速拉满，五分钟后这里就是新开的高架口！”'
    }
  },
  {
    coId: 'ariel',
    secretaryProfile: {
      roleLabel: '联合司令部 · 首席战情秘书',
      likes: '整齐归档的活页夹、温热红茶、准时送达的补给单',
      dislikes: '战报逾期未交、不看简报就闷头冲锋',
      bio: '联合司令部首席战情秘书，常年抱着朱砂火漆战情夹板随前线指挥组协调调度。从弹药基数、气象简报到各邦军费结算，她总能赶在司令官开口前把数据整整齐齐码上桌面；面对布雷兹的热血或赛文的临场起意，她也只会轻推眼镜递上一张冷静得无可挑剔的核查表。',
      quote: '“简报第三页的补给线标注已经核对完毕——出发前请先签收。”'
    },
    revealedProfile: {
      roleLabel: '联合司令部 · 「折页参谋 · 白羽」',
      likes: '工整活页夹、热红茶、把不可能的战线掰回正轨',
      dislikes: '把士兵的勇气与性命简化成冰冷百分比',
      bio: '曾与零号同窗研习全局推演的前代传奇战术官。三年前她拒绝了“抹杀人为变量”的极端方案，亲手封存甲板调入文职；直到联军在东境大道陷入绝境，她才摘下遮掩锋芒的平光镜，用行动证明算不进公式的恰恰是人心。',
      vehicleNote:
        '「白羽传令号」停在联邦机库深处蒙尘三年，车体洁白轻灵且搭载全套前线补给与幸运校正系统——一旦出库，便是全军士气最高的信号灯。',
      quote: '“推演从来不是为了替人认输。沙盘收好，这一次我亲自去前排。”'
    }
  },
  {
    coId: 'robin',
    unlockAfterMapId: 'prologue_0_2',
    revealedProfile: {
      roleLabel: '苍翠议会 · 树冠游击官',
      likes: '脆烤松果甜饼、看笨重坦克在树林里原地打转',
      dislikes: '修剪得笔直整齐、毫无掩体可钻的林荫大道',
      bio: '戴着狐耳兜帽的林间斥候，说话结尾总带半句捉弄人的打趣。他最擅长顺着林荫影子和河岸浅滩悄无声息摸到敌方炮兵背后，把原本气势汹汹的重甲部队逗得首尾不能相顾。',
      vehicleNote:
        '「疾风狐」车顶常年插满新鲜松枝充当伪装，据说有一次伪装得太像真灌木，差点被联合军炊事班拔走当晚饭柴火。',
      quote: '“哈哈，大铁罐头转身好慢呀——这发侧面点名就当交学费啰！”'
    }
  },
  {
    coId: 'hilda',
    unlockAfterMapId: 'campaign_1_1',
    revealedProfile: {
      roleLabel: '苍翠议会 · 超视距炮术总长',
      likes: '林间风声、安静独处的下午、精准无声的弦律',
      dislikes: '毫无意义的大喊大叫（布雷兹的嗓门姑且算预警信号）',
      bio: '二十八岁便凭单耳听风测算封神的苍翠炮长。眼伤之后她更加专注于呼吸、风偏与炮口回声的微妙共振，说话轻声细语却句句切中要害；只要罗宾在前方放哨，她甚至不用看图就能把炮弹落进敌军怀里。',
      vehicleNote:
        '「天穹之耳」加装了标志性的双侧黄铜听音喇叭与近距平射连杆，谁要是以为摸到这门重炮脸前就安全了，多半会立刻收到贴脸一炮。',
      quote: '“风偏零点三，回声两秒四……好了，请替我转告对面别乱动。”'
    }
  },
  {
    coId: 'celine',
    unlockAfterMapId: 'campaign_1_2',
    revealedProfile: {
      roleLabel: '蔚蓝同盟 · 第一空艇王牌',
      likes: '顺风起飞的清晨、冰镇柑橘苏打、亮蓝长围巾',
      dislikes: '港口上晃眼的“低空限速”警示牌',
      bio: '性格爽朗得像高空晴风一样的王牌飞官，左眼角那道短疤是早年冒雨抢修坠机时留下的纪念。她嫌地面部队赶路太磨蹭，但每次看到布雷兹替大家硬扛炮火，还是会笑着拉低高度替他清场。',
      vehicleNote:
        '「苍隼」旋翼炮艇被她把减重与节油调校到极致，航程惊人且待机几乎不耗油，水粉蓝长围巾挂在尾翼上就是最好的风向标。',
      quote: '“地上堵车了吧？别急，我从云层上面绕过去替你们开门！”'
    }
  },
  {
    coId: 'noah',
    unlockAfterMapId: 'campaign_1_2',
    revealedProfile: {
      roleLabel: '蔚蓝同盟 · 气象学会老宗师',
      likes: '煮壶老茶观云、手绘旧版海图、给小辈兜底护航',
      dislikes: '晴空万里连半朵云彩都没有的枯燥天气',
      bio: '嘴上总念叨“现在的年轻人毛毛躁躁”，手里却稳稳端着油纸伞与小茶壶的顽童老爷子。表面爱跟赛琳拌嘴，真遇上强敌伏击时，第一个撑伞替小丫头挡高射炮火的永远是他。',
      vehicleNote:
        '「云顶王座」伞盖底下藏着一台老派手动造雾机，能随时降下酸雨或雷云保护周边友军——据说是老爷子为了边打仗边泡茶特意改的。',
      quote: '“急什么？先看看天色——今儿个老朽决定下点雨，对面可带伞了？”'
    }
  },
  {
    coId: 'claudia',
    unlockAfterMapId: 'campaign_1_3',
    revealedProfile: {
      roleLabel: '琥珀共和 · 军工财团掌门',
      likes: '严丝合缝的红字账本、加双份棉花糖的热可可',
      dislikes: '烂账、超支报表，以及某位赌徒签下的欠条',
      bio: '摇着镀金折扇笑眯眯谈生意的大小姐，表面每发炮弹都要算毛利率，实则是联合军最可靠的金库大管家。嘴上天天扬言要冻结赛文的油料配额，但每回前线缺油缺弹，她的补给车总能卡着点准时现身。',
      vehicleNote:
        '「金融号」轻坦不仅装甲厚实还自带流动金库后勤舱，据说侧面小烟囱平时真能拿来温一壶可可茶。',
      quote: '“拆墙的账单我都记好了——打赢之后连本带利找辛迪加报销就行。”'
    }
  },
  {
    coId: 'seven',
    unlockAfterMapId: 'campaign_1_4',
    revealedProfile: {
      roleLabel: '琥珀共和 · 运河游乐场东家',
      likes: '清脆的骨质骰子声、绝境翻盘时的心跳感',
      dislikes: '不痛不痒五五开的闷平局',
      bio: '永远西装笔挺、把“All in”挂在嘴边的街头派豪杰。越是兵临城下越能笑得灿烂，常把克劳迪娅气得直敲扇骨；可每次联军急需撬动僵局，也只有他敢带着气垫队直接冲进最难走的泥沼赌命。',
      vehicleNote:
        '「豪赌号」炮塔顶上装了台亮闪闪的三格拉杆轮盘——据说那原型机最初还是他从克劳迪娅名下产业“光明正大赢”来的。',
      quote: '“别算什么安全线啦大小姐——把筹码推上去，今晚绝对开大！”'
    }
  },
  {
    coId: 'cinder',
    unlockAfterMapId: 'campaign_1_1',
    fullRevealAfterMapId: 'campaign_2_4',
    initialProfile: {
      roleLabel: '煤烟辛迪加 · 礼帽特使',
      likes: '复古怀表、优雅的开场白与谢幕礼',
      dislikes: '淋湿绒面大衣的讨厌细雨',
      bio: '频频现身四国边境的黑烟指挥官。哪怕指挥机甲释放窒息煤雾，也不忘先摘下高顶礼帽行个剧场礼。似乎只是执行着“测试联军成色”的任务，每次受挫后都会颇有风度地鸣金收兵。',
      vehicleNote: '「黑烟城」肩头的烟囱能喷出浓密紫烟，靠近它的部队总觉得准星发沉。',
      quote: '“容我致意——还请各位笑纳这场开幕式的小小黑雾。”'
    },
    revealedProfile: {
      roleLabel: '煤烟辛迪加 · 「黑烟城主」',
      likes: '戏剧独白、精密怀表齿轮、值得尊敬的老兵对手',
      dislikes: '雨水浸湿绒面礼服、毫无美感的蛮力互殴',
      bio: '把战火当成古典舞台剧来演出的反派绅士。他与希尔达、诺亚这等老练将领素有惺惺相惜之情，明知“绝对演算”未必尽善尽美，仍忠实履行契约押运「雷鸣号」西进，直到东境铁道一战痛快败退后也礼貌拱手道别。',
      vehicleNote:
        '「黑烟城」步行机甲内置双层煤灰加压炉，既是移动剧场舞台，也能用浓烟帷幕压制周边全部敌军射界与斗志。',
      quote: '“多么精彩的群像谢幕——下一幕在烟囱塔下，我们还会再见的。”'
    }
  },
  {
    coId: 'cog',
    unlockAfterMapId: 'campaign_1_4',
    fullRevealAfterMapId: 'campaign_2_4',
    initialProfile: {
      roleLabel: '煤烟辛迪加 · 工坊老主顾',
      likes: '打起毛线围巾、把每个铜齿轮擦得锃亮',
      dislikes: '浪费好钢材与半途报废的半成品',
      bio: '戴着圆框眼镜、笑起来像邻家大婶般和蔼的敌方总工。在琥珀湿地交锋时，她一边给辛迪加士兵派发亲手织的紫毛线围巾，一边指挥着宛如活体流水线的工厂群稳步推进，临撤退还不忘夸多莉的钻头手艺漂亮。',
      vehicleNote: '「慈母工坊」背后的几只黄铜机械臂仿佛长了眼睛，随手就能把受损友军焊回原样。',
      quote: '“哟，红发小姑娘的钻头真俊呀——下回可得把手艺再擦亮些！”'
    },
    revealedProfile: {
      roleLabel: '煤烟辛迪加 · 首席兵工总管',
      likes: '毛线编织、高效率流水线、有灵气的新生代工兵',
      dislikes: '偷工减料与把珍贵铁皮白白扔进泥坑',
      bio: '包办了辛迪加半数重工与「雷鸣号」铁道巨炮装配的首席大师。她真心把前线的小伙子们当自家孩子照料，哪怕面对联军也像在考校别家学徒；眼下正琢磨着哪天战争消停了，一定要把多莉拐来当关门助手。',
      vehicleNote:
        '「慈母工坊」四条多功能黄铜机械臂能同时拧紧六分螺栓与收尾毛线针，连战地铸造厂都能在她的调度下连夜翻倍出货。',
      quote: '“炉火正旺、新铁皮刚出炉——孩子们快上车，今天管饱！”'
    }
  },
  {
    coId: 'zero',
    unlockAfterMapId: 'campaign_2_1',
    fullRevealAfterMapId: 'campaign_2_4',
    initialProfile: {
      roleLabel: '煤烟辛迪加 · 远端演算中枢',
      likes: '纯白秩序、零误差收束的推演曲线',
      dislikes: '脱离模型的杂音与偶然波动',
      bio: '在中线电塔群首次通过合成频道现声的神秘首脑。他从不流露多余情绪，将四国前期每场搏杀都视作校正“旧硅网络”的实验样本——然而当频道另一端传来某位秘书官的声音时，他似乎短暂地停顿了半拍。',
      quote: '“数据采集结束。你们的胜率，恰好停在统计噪音以下。”'
    },
    revealedProfile: {
      roleLabel: '煤烟辛迪加 · 最高执行总裁',
      likes: '绝对零偏差模型、安静无尘的纯白演算室',
      dislikes: '不可控的情感变量与侥幸翻盘',
      bio: '曾与爱芮尔同窗的理想主义者，却因目睹「静电浩劫」后的失序而倒向极端——试图用旧硅算力替整座大陆锁死“零失误”的和平。直到在「白羽出击」与东境铁道接连败给四国那股算不准的傻劲与信任，他额前绿菱晶片才第一次闪过动摇。',
      vehicleNote:
        '「巴别塔」重装指挥机甲搭载整套旧硅实时校验矩阵，能在交火瞬间提前锁死对手一切反击破绽——唯独对爱芮尔的调度还留着一行未删除的旧注释。',
      quote: '“……又是一次超出模型阈值的奇迹？有意思，让我重写下一轮公式。”'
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
      '“男爵，大衣纽扣快崩了，站稳让我缝两针。”“劳驾夫人——不过记得留出我摘帽行礼的袖口余量。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['cinder', 'zero'],
    stars: 5,
    bonusPct: 30,
    title: '终局黑幕',
    teaser:
      '“总裁大人，这幕压轴戏容我先铺三层黑雾？”“准许。只需把敌军射界压缩到既定区间。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['cog', 'zero'],
    stars: 5,
    bonusPct: 30,
    title: '机械神谕',
    teaser:
      '“小零呀，算力再厉害也记得给锅炉加机油。”“明白，总管。产线效率已按您的方案上调百分之三十。”',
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
      '“前排抗压看我的，参谋只管报坐标！”“收到，布雷兹队长——左翼缺口已经给你标红了，请别冲过头。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['ariel', 'zero'],
    stars: 4,
    bonusPct: 20,
    title: '命运对弈',
    teaser:
      '“当年推演桌上未分完的那局残棋，没想到会换这种方式摆开。”“旧公式的漏洞，就由现在的联军来填满吧。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['blaze', 'dolly'],
    stars: 4,
    bonusPct: 20,
    title: '热血钻头',
    teaser:
      '“多莉！开路别把我的重坦也埋进土里！”“安啦大哥，你跟在我履带印后面闭眼踩油门就行！”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['blaze', 'hilda'],
    stars: 4,
    bonusPct: 20,
    title: '炮火与铁骑',
    teaser:
      '“希尔达妹子，听见我大喊一声‘上’就往下砸炮弹哈！”“……不必喊那么大声，你在三公里外喘气我都听得见。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['hilda', 'robin'],
    stars: 4,
    bonusPct: 20,
    title: '森林之声',
    teaser:
      '“树梢风动，正北三格，两门轻坦。”“收到。半息之后请低头。”——苍翠林海里最省话也最致命的二重奏。',
    bondPointsThreshold: 0,
    supportSkits: []
  },

  // ★★★ (+15%)
  {
    pair: ['ariel', 'celine'],
    stars: 3,
    bonusPct: 15,
    title: '白羽苍穹',
    teaser:
      '“爱芮尔参谋亲自上阵啦？那空域警戒就全交给我！”“多谢赛琳，顺风航线我已提前在图上替你清出来。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['ariel', 'claudia'],
    stars: 3,
    bonusPct: 15,
    title: '金章密令',
    teaser:
      '“军费批条写好了，这波加急调拨不收加急费哦。”“感谢克劳迪娅小姐的账面支持——战后我会亲手把收据补齐。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['ariel', 'hilda'],
    stars: 3,
    bonusPct: 15,
    title: '精密弹道',
    teaser:
      '“风偏修正值跟我十年前在旧档案里看到的一模一样呢。”“……你果然不只是翻过年鉴的文官吧，爱芮尔。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['blaze', 'seven'],
    stars: 3,
    bonusPct: 15,
    title: '豪赌铁拳',
    teaser:
      '“哈！老兄这一掷看着比我的铁拳还刺激！”“那必须的，咱俩一个凭胆色一个凭运气，正好把对面掀翻！”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['celine', 'hilda'],
    stars: 3,
    bonusPct: 15,
    title: '鹰眼炮幕',
    teaser:
      '“云层上方视野干净，坐标同步过去啦！”“已校准，蓝色流星尽管穿行，炮弹不会擦到你的尾翼。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['celine', 'noah'],
    stars: 3,
    bonusPct: 15,
    title: '风暴之翼',
    teaser:
      '“老爷子！别突然把我的顺风改成酸雨呀！”“吵什么，老朽正用雷云替你把对面高射炮全遮住了呢！”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['celine', 'robin'],
    stars: 3,
    bonusPct: 15,
    title: '疾风迅雷',
    teaser:
      '“比比看谁先摸进对面后排拆补给站？”“输的人请吃整盒松果饼干加两打柑橘苏打，成交！”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['claudia', 'dolly'],
    stars: 3,
    bonusPct: 15,
    title: '重工契约',
    teaser:
      '“多莉小姐，钻头损耗算公费，但请尽量别钻穿我刚收复的城市。”“知道啦大小姐，这次只钻敌人的防线！”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['claudia', 'seven'],
    stars: 3,
    bonusPct: 15,
    title: '庄家通吃',
    teaser:
      '“赛文！你敢把军费全押上我就扣光你下月油料！”“放心大小姐，这把赢下来的城市归你记账，风头归我！”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['dolly', 'noah'],
    stars: 3,
    bonusPct: 15,
    title: '天崩地裂',
    teaser:
      '“丫头一挖地就把我雨云全震散啦——”“嘿嘿，老爷子再多放点泥水嘛，泥巴越多我钻得越溜！”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['hilda', 'noah'],
    stars: 3,
    bonusPct: 15,
    title: '雷鸣炮火',
    teaser:
      '“雨点打在炮管上的节奏……挺好听的。”“难得有年轻人欣赏老朽的风雨交响乐，来，再来一齐射。”',
    bondPointsThreshold: 0,
    supportSkits: []
  },
  {
    pair: ['robin', 'seven'],
    stars: 3,
    bonusPct: 15,
    title: '奇袭轮盘',
    teaser:
      '“我从树影摸过去，你从水洼正面押上——”“完美！一个出千一个起手，对面防线猜得出才怪！”',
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

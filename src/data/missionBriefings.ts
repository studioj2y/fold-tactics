export type BriefingHotspotKind = 'ally' | 'objective' | 'hazard' | 'facility' | 'boss';

export interface BriefingHotspotSpec {
  readonly coord: readonly [number, number];
  readonly label: string;
  readonly detail: string;
  readonly kind: BriefingHotspotKind;
}

export interface BriefingCgBannerSpec {
  readonly imageUrl: string;
  readonly title: string;
  readonly caption: string;
}

export interface MissionBriefingSpec {
  readonly mapId: string;
  readonly title: string;
  readonly subtitle: string;
  readonly commandNote: string;
  readonly tacticalTips: readonly string[];
  readonly hotspots: readonly BriefingHotspotSpec[];
  readonly cgBanner?: BriefingCgBannerSpec;
}

/**
 * 第一卷 11 关（序章 0-1~0-3、第一幕 1-1~1-4、第二幕 2-1~2-4）的战前简报数据。
 * 所有坐标均对应 assets/maps/*.json 实盘格点；剧透 CG 仅在对应关卡挂载。
 */
export const MISSION_BRIEFINGS: Readonly<Record<string, MissionBriefingSpec>> = {
  prologue_0_1: {
    mapId: 'prologue_0_1',
    title: '序章 0-1 · 铆钉新兵',
    subtitle: '绯红东境铁桥 · 前哨遭遇战',
    commandNote:
      '辛迪加先锋已越过东岸铁桥。建议优先抢占桥西林地掩体接敌，再以重坦与步兵协同渡桥直取敌方 HQ [9, 1]。顺带一提，布雷兹队长的五页简报至今还折在手套箱里。',
    tacticalTips: [
      '轻型巡洋坦停驻森林或城市可获得地形减伤，切忌在开阔公路吃满先手集火。',
      '敌军没有生产基地，全歼桥头三支前哨或派步兵占领 [9, 1] 即可速胜。'
    ],
    hotspots: [
      {
        coord: [0, 1],
        label: '己方 HQ 机库',
        detail: '绯红前哨指挥所，可为驻防或相邻地面单位提供每回合维修补给。',
        kind: 'ally'
      },
      {
        coord: [6, 1],
        label: '东岸桥头要道',
        detail: '敌先锋轻坦扼守的渡桥公路口，踏过浮桥便进入短兵相接射程。',
        kind: 'hazard'
      },
      {
        coord: [9, 1],
        label: '敌方 HQ',
        detail: '辛迪加前哨指挥部，只要步兵成功占领即可提前拉下本战帷幕。',
        kind: 'objective'
      }
    ]
  },

  prologue_0_2: {
    mapId: 'prologue_0_2',
    title: '序章 0-2 · 铁壁防线',
    subtitle: '赤岩窄谷 · 六日死守战',
    commandNote:
      '敌方掌握铸造厂产能且侦察车机动极高。切勿脱离谷口孤军追击，请依托山脊与管墙卡死窄口，配合榴弹炮消耗敌锋。顺带一提，多莉小姐请勿再往茶杯边放黄铜钻头。',
    tacticalTips: [
      '将轻坦横置在谷口公路与林缘护住后排榴弹炮，敌方侦察车强冲只会白白折损。',
      '只需守住己方 HQ [0, 1] 至第 6 天结束即可自动获胜，不必冒进追击。'
    ],
    hotspots: [
      {
        coord: [0, 1],
        label: '天元螺旋机库',
        detail: '己方司令部与工兵后勤枢纽，一旦失守则整条赤岩防线立即崩盘。',
        kind: 'ally'
      },
      {
        coord: [3, 3],
        label: '谷口防线',
        detail: '南北管墙夹出的天然咽喉，最适合重甲轮换卡位并掩护炮火输出。',
        kind: 'hazard'
      },
      {
        coord: [9, 1],
        label: '敌方右翼 HQ',
        detail: '齿轮夫人督战的东岸总部，西侧铸造厂会源源不断吐出增援部队。',
        kind: 'objective'
      }
    ]
  },

  prologue_0_3: {
    mapId: 'prologue_0_3',
    title: '序章 0-3 · 步坦穿插',
    subtitle: '前哨桥镇 · 双 CO 协同破炮阵',
    commandNote:
      '敌军炮群缩在步兵人墙后方封锁渡口。建议派高机动侦察车绕开 ZOC 切入炮阵盲区，步兵同步抢桥并在 10 天内夺占敌 HQ [10, 2]。顺带一提，互相起外号不计入战功。',
    tacticalTips: [
      '轻骑侦察车绕道侧翼即可贴脸点名敌方榴弹炮，瞬间瓦解对岸的远程封锁。',
      '本关开启 10 天时限与双 CO 换席，灵活用罗宾穿插、布雷兹正面强攻最省力。'
    ],
    hotspots: [
      {
        coord: [4, 4],
        label: '步坦穿插中路',
        detail: '苍翠侦察分队集结的枢纽高地，可随时切向南北两座过河铁桥。',
        kind: 'ally'
      },
      {
        coord: [6, 4],
        label: '敌前排桥头',
        detail: '敌步兵与炮台交织的东岸桥头，切忌在窄桥面上和敌军硬碰耗血。',
        kind: 'hazard'
      },
      {
        coord: [10, 2],
        label: '敌方 HQ',
        detail: '藏在炮阵身后的辛迪加司令部，必须在 10 天期限内完成拔除。',
        kind: 'objective'
      }
    ]
  },

  campaign_1_1: {
    mapId: 'campaign_1_1',
    title: '第一幕 1-1 · 迷雾哨站',
    subtitle: '苍翠雾林 · 浓雾侦察与听音炮击',
    commandNote:
      '浓雾下林区可隐匿未侦察敌军。请先派步兵登高或抢占北岸增幅电塔 [1, 1] 撑开视野，再以榴弹炮安全点杀林中伏兵。顺带一提，雾气不会替任何人遮住失误率。',
    tacticalTips: [
      '步兵登上山地 [3, 5] 可获额外高地视距，是撕开雾林盲区最便宜的哨眼。',
      '北岸 [1, 1] 与南岸 [10, 5] 的增幅电塔可同时拉高全军火力与战场视野。'
    ],
    hotspots: [
      {
        coord: [1, 1],
        label: '北岸电塔',
        detail: '贴近北翼起点的增幅电塔，抢先占领即可立刻抬升全军攻击与视野。',
        kind: 'facility'
      },
      {
        coord: [3, 5],
        label: '侦察高地',
        detail: '俯瞰整条河谷的山地高哨，步兵登顶便能一眼看清对岸松林动向。',
        kind: 'ally'
      },
      {
        coord: [10, 2],
        label: '雾林敌 HQ',
        detail: '缩在东北松林深处的敌军 HQ，必须在第 12 天结束前抢占拿下。',
        kind: 'objective'
      }
    ],
    cgBanner: {
      imageUrl: '/assets/briefing/cg_act1_mist_outpost.webp',
      title: '迷雾哨站 · 林梢听风',
      caption: '微缩松林渗出灰蓝晨雾，手折纸灯般的侦察光束交错扫过林梢，听音铜喇叭正把风声折算成精准坐标。'
    }
  },

  campaign_1_2: {
    mapId: 'campaign_1_2',
    title: '第一幕 1-2 · 空中旋翼',
    subtitle: '蔚蓝酸雨空港 · 制空争夺战',
    commandNote:
      '酸雨天气将额外消耗单位燃料。开局请速抢西侧前线空港 [3, 2] 建立空中补给线，配合防空履带车压制敌炮艇，气垫坦可走泥沼捷径 [4, 4] 侧袭。顺带一提，限速牌不包含本备忘录的送达时间。',
    tacticalTips: [
      '空港仅为空中单位提供维修与补油，务必看护好高机动的武直炮艇别被防空偷袭。',
      '酸雨天切诺亚可减缓恶劣气象对航程的拖累，换回赛琳再一口气强袭空港。'
    ],
    hotspots: [
      {
        coord: [3, 2],
        label: '前线空港',
        detail: '北岸唯一前线空港，夺下后既能补产空中编队又能抢修残血炮艇。',
        kind: 'facility'
      },
      {
        coord: [4, 4],
        label: '泥沼捷径',
        detail: '轮式与履带都会陷脚的浅泥沼侧道，唯独气垫坦能贴着水面高速切入。',
        kind: 'hazard'
      },
      {
        coord: [12, 2],
        label: '敌方 HQ',
        detail: '蔚蓝海湾东岸的敌军司令部，外围蹲着防空履带车与铸造厂增援线。',
        kind: 'objective'
      }
    ]
  },

  campaign_1_3: {
    mapId: 'campaign_1_3',
    title: '第一幕 1-3 · 烟囱管廊',
    subtitle: '琥珀黄铜城墙 · 接缝爆破突破',
    commandNote:
      '黑烟削减视野且黄铜管墙完全阻断通行。请集中火箭炮与重坦优先击碎南北两处 99HP 铜铁接缝打开缺口，再依托琥珀军费稳步扩编。顺带一提，拆墙的发票请直接寄给辛迪加。',
    tacticalTips: [
      '让火箭炮在安全后排轰击接缝，前排坦克就能保住满血状态随时冲进缺口。',
      '砸开任意一道接缝后别急着闷头冲，先用侦察车探清烟幕背后的敌方火箭炮射界。'
    ],
    hotspots: [
      {
        coord: [8, 3],
        label: '北段铜铁接缝 (99HP)',
        detail: '黄铜城墙北翼 99HP 接缝，敲碎后直通敌方铸造厂前的公路走廊。',
        kind: 'hazard'
      },
      {
        coord: [8, 7],
        label: '南段铜铁接缝 (99HP)',
        detail: '南翼 99HP 铜铁接缝，破壁后正方便外骨骼与步兵顺手摘下电塔与空港。',
        kind: 'hazard'
      },
      {
        coord: [14, 4],
        label: '敌方 HQ',
        detail: '管墙深处的辛迪加区域枢纽，15 天内砸穿城墙即可合围夺占。',
        kind: 'objective'
      }
    ]
  },

  campaign_1_4: {
    mapId: 'campaign_1_4',
    title: '第一幕 1-4 · 泥沼赌局',
    subtitle: '琥珀工业湿地 · 气垫机动作战',
    commandNote:
      '紫色工业泥沼会严重拖慢履带部队。建议放手让气垫坦走泥沼侧翼切入，补给车紧随其后维持续航，抢先夺取东岸敌 HQ [13, 2]。顺带一提，赛文先生的白条已单独装订成册。',
    tacticalTips: [
      '气垫坦在泥沼与河道仅耗 1 点移动力，是绕开中路桥头重甲的绝对王牌。',
      '齿轮夫人机械自愈极强，尽量集火点杀残血目标，别留残甲回后方修补。'
    ],
    hotspots: [
      {
        coord: [1, 1],
        label: '豪赌号机库',
        detail: '赛文的指挥起跑点与筹码库，同时辐射北翼轻坦的桥头支援通道。',
        kind: 'ally'
      },
      {
        coord: [3, 4],
        label: '泥沼气垫通道',
        detail: '气垫编队贴水洼直插东岸的捷径，可完美绕过中桥的步行机甲阵。',
        kind: 'hazard'
      },
      {
        coord: [13, 2],
        label: '敌方 HQ',
        detail: '工业湿地东北角的敌军 HQ，12 天内从东北侧包抄效率最高。',
        kind: 'objective'
      }
    ]
  },

  campaign_2_1: {
    mapId: 'campaign_2_1',
    title: '第二幕 2-1 · 电塔争锋',
    subtitle: '千折中线河谷 · 三塔信号争夺',
    commandNote:
      '中线河谷并列三座增幅电塔 [7, 2]/[7, 5]/[7, 8]，每座可显著拉高全军火力。请用炮艇与气垫快速抢塔，再以远程炮群覆盖对岸直取 HQ [15, 2]。顺带一提，把苏打罐放进驾驶舱不叫防震加固。',
    tacticalTips: [
      '每座电塔提供 +10% 攻击加成与 +3 视野，稳住两座以上就能压制对岸射界。',
      '交火由希尔达负责远程校准齐射，需要撕防空与抢塔时再切赛琳抢攻。'
    ],
    hotspots: [
      {
        coord: [7, 2],
        label: '北电塔',
        detail: '北岸公路拐角的增幅电塔，距离双方北翼行军线最近、最易先手争夺。',
        kind: 'facility'
      },
      {
        coord: [7, 5],
        label: '中央电塔',
        detail: '横跨中央主桥东侧的中枢电塔，是正面拉锯战中最关键的火力放大器。',
        kind: 'facility'
      },
      {
        coord: [7, 8],
        label: '南电塔',
        detail: '紧邻南翼空港的增幅电塔，拿下后可顺势一并接管南侧前线机场。',
        kind: 'facility'
      },
      {
        coord: [15, 2],
        label: '敌方 HQ',
        detail: '远处异常电波监控下的东岸 HQ，必须在 14 天内拔除破局。',
        kind: 'objective'
      }
    ]
  },

  campaign_2_2: {
    mapId: 'campaign_2_2',
    title: '第二幕 2-2 · 双重轰鸣',
    subtitle: '东境要塞防线 · 双座驾铁壁强袭',
    commandNote:
      '三处黄铜接缝封锁整条正面阵线。建议部署布雷兹与多莉的双将座驾联动破壁，击穿中央接缝 [7, 5] 后顺势切入双 CO 接力强攻，12 天内夺占 HQ [15, 2]。顺带一提，本次焦糖布丁已按标准配给入账。',
    tacticalTips: [
      '主副双座驾均在场且攒满能量时，可一口气打出连续两回合的爆发总攻。',
      '优先敲开中路接缝 [7, 5] 与北路缺口，注意避开后排敌火箭炮交叉覆盖区。'
    ],
    hotspots: [
      {
        coord: [1, 1],
        label: '双重座驾机库',
        detail: '绯红兄妹的总攻出发机库，充沛军费足以支撑多线重装持续补产。',
        kind: 'ally'
      },
      {
        coord: [7, 5],
        label: '中央接缝要塞',
        detail: '直通要塞腹地的正中 99HP 接缝，砸穿它就能斜插敌军炮群侧翼。',
        kind: 'hazard'
      },
      {
        coord: [15, 2],
        label: '敌方 HQ',
        detail: '三重管墙最深处的指挥核心，须在 12 天时限内强攻拿下。',
        kind: 'objective'
      }
    ]
  },

  campaign_2_3: {
    mapId: 'campaign_2_3',
    title: '第二幕 2-3 · 白羽出击',
    subtitle: '联合前线大道 · 折页参谋的真身',
    commandNote:
      '零号与 25,000G「末日巨像」正沿大道压境。速抢西北空港 [4, 2] 维系空军出击，我方将由「白羽传令号」亲率全军正面破除演算压制并直取 HQ [17, 2]。顺带一提，这次活页夹我不带了。',
    tacticalTips: [
      '末日巨像正面厚甲难啃，先用火箭炮远程削甲，再以空陆编队合围收割。',
      '守住补给车与前线航空中队，务必在第 15 天结束前压制零号 HQ [17, 2]。'
    ],
    hotspots: [
      {
        coord: [4, 2],
        label: '西北空港',
        detail: '紧邻主航道的前线空港，决定我方空中编队能否持续升空补给与增援。',
        kind: 'facility'
      },
      {
        coord: [12, 5],
        label: '末日巨像防区',
        detail: '零号亲驾决战巨像坐镇的十字路口，零散部队逐个上去只会白送经验。',
        kind: 'boss'
      },
      {
        coord: [17, 2],
        label: '零号 HQ',
        detail: '辛迪加中枢阵地最东端 HQ，夺占此处或全歼敌军即可通往终局铁道。',
        kind: 'objective'
      }
    ],
    cgBanner: {
      imageUrl: '/assets/briefing/cg_act2_white_feather.webp',
      title: '折页参谋 · 白羽现身',
      caption: '纸页翻合间尘埃落定，封存三年的雪白涂装坦克悄然驶出机库，迎向笼罩在黑铁巨像阴影下的微缩大道。'
    }
  },

  campaign_2_4: {
    mapId: 'campaign_2_4',
    title: '第二幕 2-4 · 铁轨上的巨兽',
    subtitle: '东境铁道终点站 · 三节联动铁道炮决战',
    commandNote:
      '三节铁道巨炮「雷鸣号」正沿第 5 行铁轨全速西进。在其撞入西侧终点站 [2, 5] 前，请集结远程与空中火力优先摧毁「巨炮炮塔车」。顺带一提，今天这页账单不必再交还后方归档了。',
    tacticalTips: [
      '先拆「装甲车头」可令列车永久停驶，敲碎「蒸汽锅炉」拖慢装填，直轰「巨炮炮塔车」则直接获胜。',
      '留意地面红框炮击预警格，及时撤离高价值单位；抢下北方空港 [6, 2] 可稳步空袭拆车厢。'
    ],
    hotspots: [
      {
        coord: [2, 5],
        label: '西侧终点站',
        detail: '铁道防线最后的底线，一旦「雷鸣号」车头冲入此格即宣告全线失守。',
        kind: 'objective'
      },
      {
        coord: [6, 2],
        label: '北方空港',
        detail: '铁道北翼的制空跳板，夺下后可源源不断派出武直炮艇俯冲拆车厢。',
        kind: 'facility'
      },
      {
        coord: [18, 5],
        label: '雷鸣号铁轨防线',
        detail: '三节铁道巨兽起点：车头管停驶、锅炉管装填、炮塔车一破即刻完胜。',
        kind: 'boss'
      }
    ],
    cgBanner: {
      imageUrl: '/assets/briefing/cg_act2_rail_behemoth.webp',
      title: '最终决战 · 铁轨上的巨兽',
      caption: '滚烫蒸汽在折纸铁轨上翻涌，三节黑铁车厢喷吐着红橙炮火驶向车站，十二道旗帜此刻并肩立于站台前。'
    }
  }
};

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
      '辛迪加先锋已越过东岸铁桥。优先抢占桥西森林掩体接敌，利用先手重坦与步兵推进渡桥，直取敌方司令部。',
    tacticalTips: [
      '轻型巡洋坦停驻森林或城市可获得地形减伤，避免在开阔公路被先手集火。',
      '敌军无生产基地，击溃桥头三支前哨单位或占领 [9, 1] 即可速胜。'
    ],
    hotspots: [
      {
        coord: [0, 1],
        label: '己方 HQ 机库',
        detail: '绯红前哨指挥所，可为相邻或驻防受损地面单位提供每回合补给维修。',
        kind: 'ally'
      },
      {
        coord: [6, 1],
        label: '东岸桥头要道',
        detail: '敌先锋轻坦驻防的东岸渡桥公路入口，越过浮桥即可展开正面对决。',
        kind: 'hazard'
      },
      {
        coord: [9, 1],
        label: '敌方 HQ',
        detail: '辛迪加前哨指挥部，派遣步兵占领即可提前终结战局。',
        kind: 'objective'
      }
    ]
  },

  prologue_0_2: {
    mapId: 'prologue_0_2',
    title: '序章 0-2 · 铁壁防线',
    subtitle: '赤岩窄谷 · 六日死守战',
    commandNote:
      '敌军掌握铸造厂产能且侦察车机动极高。切勿孤军追出窄谷，依托山脊与管墙卡死谷口，用榴弹炮远程消耗敌锋。',
    tacticalTips: [
      '将轻坦横置在谷口公路与林缘掩护后方榴弹炮，敌侦察车强冲必损。',
      '坚持守住 [0, 1] 己方 HQ 至第 6 天结束即可自动获胜。'
    ],
    hotspots: [
      {
        coord: [0, 1],
        label: '天元螺旋机库',
        detail: '己方司令部与多莉的工兵后勤枢纽，一旦失守则防线立即崩溃。',
        kind: 'ally'
      },
      {
        coord: [3, 3],
        label: '谷口防线',
        detail: '南北管墙之间的核心窄口，适合重甲单位轮换卡位并掩护炮火输出。',
        kind: 'hazard'
      },
      {
        coord: [9, 1],
        label: '敌方右翼 HQ',
        detail: '齿轮夫人督战的东岸补给总部，其西侧铸造厂会持续增援前线。',
        kind: 'objective'
      }
    ]
  },

  prologue_0_3: {
    mapId: 'prologue_0_3',
    title: '序章 0-3 · 步坦穿插',
    subtitle: '前哨桥镇 · 双 CO 协同破炮阵',
    commandNote:
      '敌炮群躲在步兵人墙后方封锁渡口。善用罗宾的高机动侦察车绕开 ZOC 穿插炮阵，同时步兵抢桥推进 10 天内拔除敌 HQ。',
    tacticalTips: [
      '中路轻骑可绕道侧翼切入敌方榴弹炮盲区，打乱其远程封锁。',
      '本关开启 10 天时限与双 CO 切换，适时换席可兼顾穿插与正面强攻。'
    ],
    hotspots: [
      {
        coord: [4, 4],
        label: '步坦穿插中路',
        detail: '苍翠侦察分队前出待命的枢纽高地，可随时切向南北两座铁桥。',
        kind: 'ally'
      },
      {
        coord: [6, 4],
        label: '敌前排桥头',
        detail: '辛迪加步兵与炮台交汇的东岸桥头，切勿与敌步兵在桥面僵持消耗。',
        kind: 'hazard'
      },
      {
        coord: [10, 2],
        label: '敌方 HQ',
        detail: '位于东岸炮阵掩护后的敌军司令部，需在 10 天期限内完成夺占。',
        kind: 'objective'
      }
    ]
  },

  campaign_1_1: {
    mapId: 'campaign_1_1',
    title: '第一幕 1-1 · 迷雾哨站',
    subtitle: '苍翠雾林 · 浓雾侦察与听音炮击',
    commandNote:
      '浓雾下森林格隐藏未侦察敌军。先派步兵攀登高地或抢占北岸增幅电塔撑开视野，再以榴弹炮安全点杀林中伏兵。',
    tacticalTips: [
      '步兵站在山地 [3, 5] 可获得额外高地视距，是撕开雾区的关键哨眼。',
      '北岸 [1, 1] 与南岸 [10, 5] 的增幅电塔可提升全军火力并扩大视野。'
    ],
    hotspots: [
      {
        coord: [1, 1],
        label: '北岸电塔',
        detail: '靠近我方北翼的增幅电塔，早期夺占可立即强化全队攻击与侦察。',
        kind: 'facility'
      },
      {
        coord: [3, 5],
        label: '侦察高地',
        detail: '俯瞰河谷的山地观察哨，步兵登顶即可洞悉对岸林缘动向。',
        kind: 'ally'
      },
      {
        coord: [10, 2],
        label: '雾林敌 HQ',
        detail: '隐藏在东北松林后的辛迪加指挥部，必须在第 12 天结束前拿下。',
        kind: 'objective'
      }
    ],
    cgBanner: {
      imageUrl: '/assets/briefing/cg_act1_mist_outpost.webp',
      title: '迷雾哨站 · 林梢听风',
      caption: '浓雾锁住苍翠松林，斥候的侦察光束与听音铜喇叭正穿过黑灰烟幕校准坐标。'
    }
  },

  campaign_1_2: {
    mapId: 'campaign_1_2',
    title: '第一幕 1-2 · 空中旋翼',
    subtitle: '蔚蓝酸雨空港 · 制空争夺战',
    commandNote:
      '酸雨天气下燃料消耗加剧。开局速夺西侧前线空港建立空中补给站，配合防空履带车反制敌炮艇，气垫坦可由泥沼捷径侧袭。',
    tacticalTips: [
      '空港仅能为空中单位提供维修补给，务必保护好高机动的武直炮艇。',
      '可切换诺亚降低恶劣天气对航程的影响，再换回赛琳强袭空港。'
    ],
    hotspots: [
      {
        coord: [3, 2],
        label: '前线空港',
        detail: '北岸关键制空机场，控制后可补产空中单位并修复受损炮艇。',
        kind: 'facility'
      },
      {
        coord: [4, 4],
        label: '泥沼捷径',
        detail: '普通轮式与履带难以通行的浅泥沼与吊桥侧道，气垫坦可高速直插。',
        kind: 'hazard'
      },
      {
        coord: [12, 2],
        label: '敌方 HQ',
        detail: '蔚蓝海湾东岸的敌军司令部，周围布有防空履带车与铸造厂增援。',
        kind: 'objective'
      }
    ]
  },

  campaign_1_3: {
    mapId: 'campaign_1_3',
    title: '第一幕 1-3 · 烟囱管廊',
    subtitle: '琥珀黄铜城墙 · 接缝爆破突破',
    commandNote:
      '黑烟削减视野且黄铜管墙不可通行。集中火箭炮与重坦优先击碎南北两处 99HP 铜铁接缝打开缺口，再由克劳迪娅军费稳步扩军。',
    tacticalTips: [
      '火箭炮站在后排安全距离轰击接缝，可让前排坦克保持满血冲锋状态。',
      '砸开任意一条接缝后留意敌方反扑火箭炮，先以侦察车探明煤烟盲区。'
    ],
    hotspots: [
      {
        coord: [8, 3],
        label: '北段铜铁接缝 (99HP)',
        detail: '黄铜管线北翼薄弱接缝，击碎后可直接打通直指敌铸造厂的公路走廊。',
        kind: 'hazard'
      },
      {
        coord: [8, 7],
        label: '南段铜铁接缝 (99HP)',
        detail: '黄铜管线南翼接缝，破壁后便于外骨骼与步兵顺势抢占南侧电塔与空港。',
        kind: 'hazard'
      },
      {
        coord: [14, 4],
        label: '敌方 HQ',
        detail: '管墙深处的辛迪加区域枢纽，15 天内突破城墙即可夺占。',
        kind: 'objective'
      }
    ]
  },

  campaign_1_4: {
    mapId: 'campaign_1_4',
    title: '第一幕 1-4 · 泥沼赌局',
    subtitle: '琥珀工业湿地 · 气垫机动作战',
    commandNote:
      '紫色工业泥沼会死死拖慢履带部队。放手让气垫坦走泥沼侧翼切入，补给车紧随其后补油补弹，抢先拿下东岸敌 HQ。',
    tacticalTips: [
      '气垫坦在泥沼与河道均仅消耗 1 点移动力，是本关绕过桥头重兵的王牌。',
      '齿轮夫人的机械恢复能力强，尽量集火点杀残血敌军避免其回厂续命。'
    ],
    hotspots: [
      {
        coord: [1, 1],
        label: '豪赌号机库',
        detail: '赛文的指挥据点与金库补给起点，兼顾北翼轻坦的桥头支援路线。',
        kind: 'ally'
      },
      {
        coord: [3, 4],
        label: '泥沼气垫通道',
        detail: '气垫编队贴水洼直插东岸的黄金通道，可绕开中央桥头步行机甲。',
        kind: 'hazard'
      },
      {
        coord: [13, 2],
        label: '敌方 HQ',
        detail: '湿地东北角的辛迪加指挥部，12 天期限内由东北侧包抄效率最高。',
        kind: 'objective'
      }
    ]
  },

  campaign_2_1: {
    mapId: 'campaign_2_1',
    title: '第二幕 2-1 · 电塔争锋',
    subtitle: '千折中线河谷 · 三塔信号争夺',
    commandNote:
      '中线河谷并列三座增幅电塔，每占一座都能显著放大联合军团火力。利用炮艇空降步兵与气垫快速抢塔，再用远程炮群覆盖对岸。',
    tacticalTips: [
      '电塔每座提供 +10% 攻击加成与 +3 视野，控制两座以上即可全面压制敌阵。',
      '希尔达负责远程校准齐射，必要时切换赛琳抢攻敌军防空与炮艇。'
    ],
    hotspots: [
      {
        coord: [7, 2],
        label: '北电塔',
        detail: '北岸公路拐角的高地增幅塔，距双方北翼行军线最近。',
        kind: 'facility'
      },
      {
        coord: [7, 5],
        label: '中央电塔',
        detail: '横跨河道主桥东侧的中枢电塔，是正面拉锯战的火力胜负手。',
        kind: 'facility'
      },
      {
        coord: [7, 8],
        label: '南电塔',
        detail: '南翼空港旁的增幅电塔，拿下后可顺势接管南侧前线机场。',
        kind: 'facility'
      },
      {
        coord: [15, 2],
        label: '敌方 HQ',
        detail: '零号总裁远端监控下的东岸 HQ，14 天内夺占即可破局。',
        kind: 'objective'
      }
    ]
  },

  campaign_2_2: {
    mapId: 'campaign_2_2',
    title: '第二幕 2-2 · 双重轰鸣',
    subtitle: '东境要塞防线 · 双座驾铁壁强袭',
    commandNote:
      '三处黄铜接缝封锁整条正面战线。部署布雷兹与多莉的双重座驾联动破壁，击穿中央接缝后切入双 CO 接力「双重轰鸣」一波击溃要塞。',
    tacticalTips: [
      '主副两位指挥官座驾均就位且蓄满能量时，可发动连续两回合总攻。',
      '优先击碎中路接缝 [7, 5] 与北路接缝，谨防后排敌火箭炮交叉覆盖。'
    ],
    hotspots: [
      {
        coord: [1, 1],
        label: '双重座驾机库',
        detail: '绯红兄妹的总攻出发点，高额初始军费支持多线重装持续补产。',
        kind: 'ally'
      },
      {
        coord: [7, 5],
        label: '中央接缝要塞',
        detail: '贯通要塞腹地的正中 99HP 管线接缝，破门后可直扑敌炮群侧翼。',
        kind: 'hazard'
      },
      {
        coord: [15, 2],
        label: '敌方 HQ',
        detail: '东境三重管墙最深处的指挥核心，须在 12 天内攻破夺占。',
        kind: 'objective'
      }
    ]
  },

  campaign_2_3: {
    mapId: 'campaign_2_3',
    title: '第二幕 2-3 · 白羽出击',
    subtitle: '联合前线大道 · 折页参谋的真身',
    commandNote:
      '零号与终极「末日巨像」正沿大道压境。抢夺西北空港维持空军出击，利用「白羽传令号」与全军协同集火巨像并直取零号司令部。',
    tacticalTips: [
      '末日巨像正面装甲极厚，可用火箭炮削甲后再以主战单位合围收割。',
      '保护我方补给车与前线航空中队，第 15 天前务必压制 [17, 2] 零号 HQ。'
    ],
    hotspots: [
      {
        coord: [4, 2],
        label: '西北空港',
        detail: '前线唯一紧邻主航道的空港设施，为空中破阵部队提供关键补给与增援。',
        kind: 'facility'
      },
      {
        coord: [12, 5],
        label: '末日巨像防区',
        detail: '零号亲率重型决战巨像镇守的中央交叉路口，切忌零散单位逐一送死。',
        kind: 'boss'
      },
      {
        coord: [17, 2],
        label: '零号 HQ',
        detail: '辛迪加中枢阵地最东端司令部，夺占或全歼敌军即可直通最终决战。',
        kind: 'objective'
      }
    ],
    cgBanner: {
      imageUrl: '/assets/briefing/cg_act2_white_feather.webp',
      title: '折页参谋 · 白羽现身',
      caption: '“纸面算力差，有时得由站在沙盘前的人亲手去补。”——封存三年的白羽传令号正式升空。'
    }
  },

  campaign_2_4: {
    mapId: 'campaign_2_4',
    title: '第二幕 2-4 · 铁轨上的巨兽',
    subtitle: '东境铁道终点站 · 三节联动铁道炮决战',
    commandNote:
      '三节铁道巨炮「雷鸣号」沿第 5 行铁轨全速西进！在它撞入西侧终点站 [2, 5] 前，集中远程与空中火力击毁其「巨炮炮塔车」。',
    tacticalTips: [
      '可先拆毁前端「装甲车头」延缓列车西进速度，或直接集火后段「巨炮炮塔车」一举制胜。',
      '注意地面红框炮击预警格，及时将高价值单位撤离轰炸落点；北方空港可作为空袭跳板。'
    ],
    hotspots: [
      {
        coord: [2, 5],
        label: '西侧终点站',
        detail: '铁道防线最后的底线！一旦「雷鸣号」车头驶入此处即宣告战役失败。',
        kind: 'objective'
      },
      {
        coord: [6, 2],
        label: '北方空港',
        detail: '靠近铁道北翼的制空机场，控制后可持续增援武直炮艇俯冲拆车厢。',
        kind: 'facility'
      },
      {
        coord: [18, 5],
        label: '雷鸣号铁轨防线',
        detail: '三节联动铁道巨炮起点：装甲车头、蒸汽锅炉车与终极目标巨炮炮塔车。',
        kind: 'boss'
      }
    ],
    cgBanner: {
      imageUrl: '/assets/briefing/cg_act2_rail_behemoth.webp',
      title: '最终决战 · 铁轨上的巨兽',
      caption: '黑铁烟柱直冲云霄，「雷鸣号」轰鸣驶向联合营地终点站——四国全员此刻并肩迎战。'
    }
  }
};

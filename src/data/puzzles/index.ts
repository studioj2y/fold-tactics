import type { Command, MapSpec } from '../../core/types';

export interface PuzzleEntry {
  readonly spec: MapSpec;
  readonly solution: readonly Command[];
}

function makePuzzle(
  id: string,
  code: string,
  name: string,
  tier: 'basic' | 'advanced' | 'master',
  turnLimit: number,
  mechanicTag: string,
  objectiveSummary: string,
  hintText: string,
  size: readonly [number, number],
  rows: readonly string[],
  units: NonNullable<MapSpec['units']>,
  solution: readonly Command[],
  extra?: {
    readonly p0Cos?: readonly string[];
    readonly p1Cos?: readonly string[];
    readonly fogEnabled?: boolean;
    readonly p0Funds?: number;
  }
): PuzzleEntry {
  return {
    spec: {
      id,
      name,
      mode: 'puzzle',
      size,
      rows,
      fogEnabled: extra?.fogEnabled ?? false,
      tagEnabled: false,
      players: [
        {
          faction: 'crimson',
          cos: extra?.p0Cos ?? ['blaze'],
          funds: extra?.p0Funds ?? 0,
          ai: null
        },
        {
          faction: 'soot',
          cos: extra?.p1Cos ?? ['cinder'],
          funds: 0,
          ai: 'dionysus_v2'
        }
      ],
      units,
      puzzle: {
        code,
        tier,
        turnLimit,
        mechanicTag,
        objectiveSummary,
        hintText
      }
    },
    solution
  };
}

/**
 * 20 关 0-luck 确定性折页战术残局（基础 7 关 / 进阶 7 关 / 大师 6 关）。
 * 每关均附带确定性自动化通关解并在 tests/core/puzzles.test.ts 中全量回归校验。
 */
export const PUZZLE_ENTRIES: readonly PuzzleEntry[] = [
  // P01：基础集火斩杀
  makePuzzle(
    'puzzle_01',
    'P01',
    '铁骑收割',
    'basic',
    1,
    '基础集火',
    '1 回合内全歼敌军轻坦',
    '两辆轻坦合力夹击，利用地形无减伤的平地先手打残再补刀。',
    [6, 4],
    ['H . . . . .', '. . . . . .', '. . . . . .', '. . . . . h'],
    [
      { type: 'LT', owner: 0, pos: [1, 1], hp: 100 },
      { type: 'LT', owner: 0, pos: [1, 2], hp: 100 },
      { type: 'LT', owner: 1, pos: [3, 1], hp: 100 }
    ],
    [
      { type: 'Attack', unitId: 'u_1', path: [{ x: 1, y: 1 }, { x: 2, y: 1 }], target: { x: 3, y: 1 } },
      { type: 'Attack', unitId: 'u_2', path: [{ x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 2 }], target: { x: 3, y: 1 } }
    ]
  ),

  // P02：硬 ZOC 破口
  makePuzzle(
    'puzzle_02',
    'P02',
    '撕裂控制区',
    'basic',
    1,
    '硬 ZOC 解锁',
    '1 回合内击穿拦路敌坦并歼灭后排残血步兵',
    '敌轻坦的 ZOC 封死了中路，先用我方重甲机甲将其一击清理，轻坦即可长驱直入！',
    [7, 4],
    ['H . . . . . .', '. = = = = = .', '. . ^ ^ ^ . .', '. . . . . . h'],
    [
      { type: 'WLK', owner: 0, pos: [1, 1], hp: 100 },
      { type: 'LT', owner: 0, pos: [0, 1], hp: 100 },
      { type: 'LT', owner: 1, pos: [2, 1], hp: 50 },
      { type: 'INF', owner: 1, pos: [5, 1], hp: 60 }
    ],
    [
      { type: 'Attack', unitId: 'u_1', path: [{ x: 1, y: 1 }], target: { x: 2, y: 1 } },
      {
        type: 'Attack',
        unitId: 'u_2',
        path: [{ x: 0, y: 1 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 1 }],
        target: { x: 5, y: 1 }
      }
    ]
  ),

  // P03：远程炮兵先削后收
  makePuzzle(
    'puzzle_03',
    'P03',
    '先炮后甲',
    'basic',
    1,
    '间接火力配合',
    '1 回合内全歼敌方四足步行机甲',
    '直接拿轻坦撞满血步行机甲会惨遭反击；先用榴弹炮远射削血，再由轻坦无损收尾。',
    [7, 4],
    ['H . . . . . .', '. . . . . . .', '. . . . . . .', '. . . . . . h'],
    [
      { type: 'HOW', owner: 0, pos: [1, 1], hp: 100 },
      { type: 'LT', owner: 0, pos: [2, 2], hp: 100 },
      { type: 'WLK', owner: 1, pos: [4, 1], hp: 60 }
    ],
    [
      { type: 'Attack', unitId: 'u_1', path: [{ x: 1, y: 1 }], target: { x: 4, y: 1 } },
      { type: 'Attack', unitId: 'u_2', path: [{ x: 2, y: 2 }, { x: 3, y: 2 }, { x: 4, y: 2 }], target: { x: 4, y: 1 } }
    ]
  ),

  // P04：防空猎杀炮艇
  makePuzzle(
    'puzzle_04',
    'P04',
    '折翼时刻',
    'basic',
    1,
    '防空克制',
    '1 回合内击坠敌军双旋翼炮艇',
    '四联高射炮对空中单位拥有毁灭性克制，一轮齐射即可清空空域。',
    [6, 4],
    ['H . . . . .', '. . ~ ~ . .', '. . ~ ~ . .', '. . . . . h'],
    [
      { type: 'FLK', owner: 0, pos: [1, 1], hp: 100 },
      { type: 'GUN', owner: 1, pos: [2, 1], hp: 100 }
    ],
    [{ type: 'Attack', unitId: 'u_1', path: [{ x: 1, y: 1 }], target: { x: 2, y: 1 } }]
  ),

  // P05：外骨骼攀山奇袭
  makePuzzle(
    'puzzle_05',
    'P05',
    '翻岭斩首',
    'basic',
    1,
    '山地机动',
    '1 回合内翻越山岭击毁敌军榴弹炮',
    '坦克无法跨越山脊，但重装外骨骼可以翻山直击脆弱的敌方火炮！',
    [6, 4],
    ['H . ^ . . .', '. . ^ . . .', '. . ^ . . .', '. . ^ . . h'],
    [
      { type: 'EXO', owner: 0, pos: [1, 1], hp: 100 },
      { type: 'HOW', owner: 1, pos: [3, 1], hp: 60 }
    ],
    [
      {
        type: 'Attack',
        unitId: 'u_1',
        path: [{ x: 1, y: 1 }, { x: 2, y: 1 }],
        target: { x: 3, y: 1 }
      }
    ]
  ),

  // P06：气垫坦渡河奇袭
  makePuzzle(
    'puzzle_06',
    'P06',
    '涡轮渡河',
    'basic',
    1,
    '河流无阻',
    '1 回合内跨河歼灭敌军火箭车',
    '普通坦克被宽阔河道拦住，涡轮气垫坦过河只耗 1 移动力，直插敌后！',
    [7, 4],
    ['H . ~ ~ . . .', '. . ~ ~ . . .', '. . ~ ~ . . .', '. . ~ ~ . . h'],
    [
      { type: 'HOV', owner: 0, pos: [1, 1], hp: 100 },
      { type: 'KAT', owner: 1, pos: [5, 1], hp: 80 }
    ],
    [
      {
        type: 'Attack',
        unitId: 'u_1',
        path: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }, { x: 4, y: 1 }],
        target: { x: 5, y: 1 }
      }
    ]
  ),

  // P07：残血合流破敌
  makePuzzle(
    'puzzle_07',
    'P07',
    '断纸重黏',
    'basic',
    2,
    '部队合流',
    '2 回合内将两辆半血轻坦合流满血，随后一击摧毁敌军装甲补给车',
    '单辆半血轻坦输出乏力；第一回合两辆轻坦先 Join 合流为满血精锐，第二回合即可一击秒杀敌方补给车！',
    [6, 4],
    ['H . . . . .', '. . . . . .', '. . . . . .', '. . . . . h'],
    [
      { type: 'LT', owner: 0, pos: [1, 1], hp: 50 },
      { type: 'LT', owner: 0, pos: [2, 1], hp: 50 },
      { type: 'SUP', owner: 1, pos: [4, 1], hp: 65 }
    ],
    [
      { type: 'Join', unitId: 'u_1', path: [{ x: 1, y: 1 }, { x: 2, y: 1 }], targetUnitId: 'u_2' },
      { type: 'EndTurn' },
      { type: 'EndTurn' },
      { type: 'Attack', unitId: 'u_2', path: [{ x: 2, y: 1 }, { x: 3, y: 1 }], target: { x: 4, y: 1 } }
    ]
  ),

  // P08：补给车运兵速占 HQ
  makePuzzle(
    'puzzle_08',
    'P08',
    '快车送旗',
    'advanced',
    3,
    '运载突击',
    '3 回合内运载步兵并夺取敌方 HQ (5, 1)',
    '步兵单走太慢；让步兵先登上装甲补给车，沿公路冲到敌 HQ 旁卸下并在次日完成占领！',
    [7, 4],
    ['H . . . . . .', '. = = = = h .', '. . . . . . .', '. . . . . . .'],
    [
      { type: 'INF', owner: 0, pos: [0, 1], hp: 100 },
      { type: 'SUP', owner: 0, pos: [1, 1], hp: 100 },
      { type: 'INF', owner: 1, pos: [6, 3], hp: 10 }
    ],
    [
      { type: 'Load', unitId: 'u_1', path: [{ x: 0, y: 1 }, { x: 1, y: 1 }], transportUnitId: 'u_2' },
      {
        type: 'Drop',
        unitId: 'u_2',
        path: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }, { x: 4, y: 1 }],
        cargoUnitId: 'u_1',
        dropPos: { x: 5, y: 1 }
      },
      { type: 'EndTurn' },
      { type: 'EndTurn' },
      { type: 'Capture', unitId: 'u_1', path: [{ x: 5, y: 1 }] },
      { type: 'EndTurn' },
      { type: 'EndTurn' },
      { type: 'Capture', unitId: 'u_1', path: [{ x: 5, y: 1 }] }
    ]
  ),

  // P09：补给车续弹反杀
  makePuzzle(
    'puzzle_09',
    'P09',
    '最后三发',
    'advanced',
    1,
    '战地补给',
    '1 回合内为弹尽的巨像补给并击毁敌军步行机甲',
    '末日巨像主炮已空（0 发），先派装甲补给车贴身执行 Supply，再开主炮轰碎敌机甲！',
    [6, 4],
    ['H . . . . .', '. . . . . .', '. . . . . .', '. . . . . h'],
    [
      { type: 'SUP', owner: 0, pos: [1, 2], hp: 100 },
      { type: 'LEV', owner: 0, pos: [3, 1], hp: 100, ammo: 0 },
      { type: 'WLK', owner: 1, pos: [4, 1], hp: 100 }
    ],
    [
      { type: 'Supply', unitId: 'u_1', path: [{ x: 1, y: 2 }, { x: 2, y: 2 }, { x: 2, y: 1 }] },
      { type: 'Attack', unitId: 'u_2', path: [{ x: 3, y: 1 }], target: { x: 4, y: 1 } }
    ]
  ),

  // P10：多莉钻头轰开管线接缝破壁
  makePuzzle(
    'puzzle_10',
    'P10',
    '黄铜裂口',
    'advanced',
    1,
    '破墙穿插',
    '1 回合内用多莉钻头轰破 99HP 管线接缝并消灭墙后敌炮兵',
    '管线墙阻隔去路，多莉座驾对管线接缝造成双倍破壁伤害，一钻轰穿 (2, 1) 后轻坦直穿缺口斩首！',
    [6, 4],
    ['H . W . . .', '. . S . . .', '. . W . . .', '. . W . . h'],
    [
      { type: 'LEV', owner: 0, pos: [1, 1], hp: 100, isCoVehicle: 'dolly' },
      { type: 'LT', owner: 0, pos: [0, 1], hp: 100 },
      { type: 'HOW', owner: 1, pos: [4, 1], hp: 60 }
    ],
    [
      { type: 'Attack', unitId: 'u_1', path: [{ x: 1, y: 1 }], target: { x: 2, y: 1 } },
      {
        type: 'Attack',
        unitId: 'u_2',
        path: [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }],
        target: { x: 4, y: 1 }
      }
    ],
    { p0Cos: ['dolly'] }
  ),

  // P11：迷雾侦察开眼狙击
  makePuzzle(
    'puzzle_11',
    'P11',
    '拨雾见影',
    'advanced',
    1,
    '迷雾反潜',
    '1 回合内探出林中伏兵并远程歼灭',
    '森林中的敌军必须紧贴才能侦测！先让侦察车冲到森林旁点亮视野，火箭车立刻隔空点杀。',
    [7, 4],
    ['H . . . . . .', '. = = . T . .', '. . . . . . .', '. . . . . . h'],
    [
      { type: 'SCT', owner: 0, pos: [1, 1], hp: 100 },
      { type: 'KAT', owner: 0, pos: [0, 1], hp: 100 },
      { type: 'HOW', owner: 1, pos: [4, 1], hp: 60 }
    ],
    [
      { type: 'Wait', unitId: 'u_1', path: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }] },
      { type: 'Attack', unitId: 'u_2', path: [{ x: 0, y: 1 }], target: { x: 4, y: 1 } }
    ],
    { fogEnabled: true }
  ),

  // P12：四足步行机甲穿林压制
  makePuzzle(
    'puzzle_12',
    'P12',
    '翠林巨步',
    'advanced',
    1,
    '穿林机动',
    '1 回合内穿林击毁林深处的敌军气垫坦',
    '履带单位进密林举步维艰，四足步行机甲穿林仅耗 1 步，直扑林中气垫坦！',
    [7, 4],
    ['H . T T T . .', '. T T T T . .', '. . T T T . .', '. . . . . . h'],
    [
      { type: 'WLK', owner: 0, pos: [0, 1], hp: 100 },
      { type: 'HOV', owner: 1, pos: [4, 1], hp: 60 }
    ],
    [
      {
        type: 'Attack',
        unitId: 'u_1',
        path: [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }],
        target: { x: 4, y: 1 }
      }
    ]
  ),

  // P13：电塔增幅临界点
  makePuzzle(
    'puzzle_13',
    'P13',
    '十分之一的胜利',
    'advanced',
    2,
    '电塔增幅',
    '2 回合内占领电塔放大火力并歼灭敌军轻坦',
    '先用步兵两回合夺下增幅电塔（+10% 全军攻击），轻坦即可借助增幅一击摧毁敌方轻坦！',
    [6, 4],
    ['H R . . . .', '. . . . . .', '. . . . . .', '. . . . . h'],
    [
      { type: 'INF', owner: 0, pos: [1, 0], hp: 100 },
      { type: 'LT', owner: 0, pos: [2, 1], hp: 100 },
      { type: 'LT', owner: 1, pos: [3, 1], hp: 55 }
    ],
    [
      { type: 'Capture', unitId: 'u_1', path: [{ x: 1, y: 0 }] },
      { type: 'Wait', unitId: 'u_2', path: [{ x: 2, y: 1 }] },
      { type: 'EndTurn' },
      { type: 'EndTurn' },
      { type: 'Capture', unitId: 'u_1', path: [{ x: 1, y: 0 }] },
      { type: 'Attack', unitId: 'u_2', path: [{ x: 2, y: 1 }], target: { x: 3, y: 1 } }
    ]
  ),

  // P14：火箭车超距清场
  makePuzzle(
    'puzzle_14',
    'P14',
    '五格雷鸣',
    'advanced',
    1,
    '超距覆盖',
    '1 回合内隔河摧毁敌军两座脆弱火炮阵地',
    '火箭车最远可打 5 格，配合气垫坦渡河，一回合双杀对岸敌方炮兵。',
    [8, 4],
    ['H . . ~ ~ . . .', '. . . ~ ~ . . .', '. . . ~ ~ . . .', '. . . ~ ~ . . h'],
    [
      { type: 'KAT', owner: 0, pos: [1, 1], hp: 100 },
      { type: 'HOV', owner: 0, pos: [2, 2], hp: 100 },
      { type: 'HOW', owner: 1, pos: [6, 1], hp: 70 },
      { type: 'KAT', owner: 1, pos: [6, 2], hp: 80 }
    ],
    [
      { type: 'Attack', unitId: 'u_1', path: [{ x: 1, y: 1 }], target: { x: 6, y: 1 } },
      {
        type: 'Attack',
        unitId: 'u_2',
        path: [{ x: 2, y: 2 }, { x: 3, y: 2 }, { x: 4, y: 2 }, { x: 5, y: 2 }],
        target: { x: 6, y: 2 }
      }
    ]
  ),

  // P15：巨像绕开吊桥
  makePuzzle(
    'puzzle_15',
    'P15',
    '重载绕桥',
    'master',
    1,
    '巨像限制',
    '1 回合内绕开不可通行的吊桥，击毁对岸敌军步行机甲',
    '末日巨像太重不能过吊桥（D），必须走北侧石桥（#）一炮定乾坤！',
    [7, 4],
    ['H . = # = . .', '. . . ~ . . .', '. = = D = = .', '. . . ~ . . h'],
    [
      { type: 'LEV', owner: 0, pos: [2, 1], hp: 100 },
      { type: 'WLK', owner: 1, pos: [5, 0], hp: 100 }
    ],
    [
      {
        type: 'Attack',
        unitId: 'u_1',
        path: [{ x: 2, y: 1 }, { x: 2, y: 0 }, { x: 3, y: 0 }, { x: 4, y: 0 }],
        target: { x: 5, y: 0 }
      }
    ]
  ),

  // P16：空炮协同猎杀巨像
  makePuzzle(
    'puzzle_16',
    'P16',
    '大卫与歌利亚',
    'master',
    1,
    '反巨像协同',
    '1 回合内用炮兵与双旋翼炮艇击毁 100HP 末日巨像',
    '别拿正面轻装甲硬拼巨像；火箭车先远距重创，两架双旋翼炮艇空中补刀完成围猎！',
    [7, 4],
    ['H . . . . . .', '. . . . . . .', '. . . . . . .', '. . . . . . h'],
    [
      { type: 'KAT', owner: 0, pos: [0, 1], hp: 100 },
      { type: 'GUN', owner: 0, pos: [2, 0], hp: 100 },
      { type: 'GUN', owner: 0, pos: [2, 2], hp: 100 },
      { type: 'LEV', owner: 1, pos: [4, 1], hp: 65 }
    ],
    [
      { type: 'Attack', unitId: 'u_1', path: [{ x: 0, y: 1 }], target: { x: 4, y: 1 } },
      { type: 'Attack', unitId: 'u_2', path: [{ x: 2, y: 0 }, { x: 3, y: 0 }, { x: 4, y: 0 }], target: { x: 4, y: 1 } },
      { type: 'Attack', unitId: 'u_3', path: [{ x: 2, y: 2 }, { x: 3, y: 2 }, { x: 4, y: 2 }], target: { x: 4, y: 1 } }
    ]
  ),

  // P17：布雷兹 CO 座驾冲锋
  makePuzzle(
    'puzzle_17',
    'P17',
    '热血铁拳',
    'master',
    1,
    'CO 座驾光环',
    '1 回合内发挥布雷兹直战 +10% 与座驾精英加成全歼敌军',
    '布雷兹座驾在场时，全军直战火力 +10%，自身再享 +10% 精英加成，一拳贯穿敌阵！',
    [6, 4],
    ['H . . . . .', '. . . . . .', '. . . . . .', '. . . . . h'],
    [
      { type: 'WLK', owner: 0, pos: [1, 1], hp: 100, isCoVehicle: 'blaze' },
      { type: 'LT', owner: 0, pos: [1, 2], hp: 100 },
      { type: 'WLK', owner: 1, pos: [3, 1], hp: 58 },
      { type: 'LT', owner: 1, pos: [3, 2], hp: 55 }
    ],
    [
      { type: 'Attack', unitId: 'u_1', path: [{ x: 1, y: 1 }, { x: 2, y: 1 }], target: { x: 3, y: 1 } },
      { type: 'Attack', unitId: 'u_2', path: [{ x: 1, y: 2 }, { x: 2, y: 2 }], target: { x: 3, y: 2 } }
    ],
    { p0Cos: ['blaze'] }
  ),

  // P18：赛琳气垫无视 ZOC 穿墙斩首
  makePuzzle(
    'puzzle_18',
    'P18',
    '疾风穿阵',
    'master',
    1,
    '无视 ZOC',
    '1 回合内赛琳无视敌坦 ZOC 封锁穿阵斩杀后排火箭车，同时炮兵清剿拦截敌坦',
    '赛琳座驾在场时所有气垫坦无视硬 ZOC！直接从敌坦的控制区滑过秒杀后排火箭车，再由榴弹炮收掉前排残血敌坦！',
    [8, 4],
    ['H . . . . . . .', '. . . . . . . .', '. . . . . . . .', '. . . . . . . h'],
    [
      { type: 'HOV', owner: 0, pos: [1, 1], hp: 100, isCoVehicle: 'celine' },
      { type: 'HOW', owner: 0, pos: [1, 0], hp: 100 },
      { type: 'LT', owner: 1, pos: [3, 0], hp: 40 },
      { type: 'KAT', owner: 1, pos: [6, 1], hp: 100 }
    ],
    [
      {
        type: 'Attack',
        unitId: 'u_1',
        path: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }, { x: 4, y: 1 }, { x: 5, y: 1 }],
        target: { x: 6, y: 1 }
      },
      { type: 'Attack', unitId: 'u_2', path: [{ x: 1, y: 0 }], target: { x: 3, y: 0 } }
    ],
    { p0Cos: ['celine'] }
  ),

  // P19：希尔达翠林守望炮网
  makePuzzle(
    'puzzle_19',
    'P19',
    '翠林守望',
    'master',
    1,
    '远程炮学协同',
    '1 回合内借助希尔达间射 +20% 火力全歼敌重甲集群',
    '希尔达座驾在场让全军间接火炮伤害飙升 +20%，榴弹炮与火箭车交叉点名即可清屏！',
    [7, 4],
    ['H . . . . . .', '. . ~ . . . .', '. . ~ . . . .', '. . . . . . h'],
    [
      { type: 'HOW', owner: 0, pos: [1, 1], hp: 100, isCoVehicle: 'hilda' },
      { type: 'KAT', owner: 0, pos: [0, 2], hp: 100 },
      { type: 'WLK', owner: 1, pos: [4, 1], hp: 54 },
      { type: 'LT', owner: 1, pos: [4, 2], hp: 85 }
    ],
    [
      { type: 'Attack', unitId: 'u_1', path: [{ x: 1, y: 1 }], target: { x: 4, y: 1 } },
      { type: 'Attack', unitId: 'u_2', path: [{ x: 0, y: 2 }], target: { x: 4, y: 2 } }
    ],
    { p0Cos: ['hilda'] }
  ),

  // P20：终局折页合奏（补给 + 多莉破墙 + 穿林 + 炮火总决战）
  makePuzzle(
    'puzzle_20',
    'P20',
    '折页终章',
    'master',
    1,
    '综合大师考验',
    '1 回合内协同补给、多莉破墙、炮火削血与穿林机甲，全歼敌军防线',
    '先补给弹尽的多莉座驾巨像 → 一钻轰穿 99HP 管线接缝 → 榴弹炮远距削弱 → 步行机甲穿过缺口与林地收尾！',
    [8, 4],
    ['H . . W . . . .', '. . . S T . . .', '. . . W . . . .', '. . . W . . . h'],
    [
      { type: 'SUP', owner: 0, pos: [1, 2], hp: 100 },
      { type: 'LEV', owner: 0, pos: [2, 1], hp: 100, ammo: 0, isCoVehicle: 'dolly' },
      { type: 'HOW', owner: 0, pos: [3, 2], hp: 100 },
      { type: 'WLK', owner: 0, pos: [1, 1], hp: 100 },
      { type: 'WLK', owner: 1, pos: [5, 1], hp: 80 }
    ],
    [
      { type: 'Supply', unitId: 'u_1', path: [{ x: 1, y: 2 }, { x: 2, y: 2 }] },
      { type: 'Attack', unitId: 'u_2', path: [{ x: 2, y: 1 }], target: { x: 3, y: 1 } },
      { type: 'Attack', unitId: 'u_3', path: [{ x: 3, y: 2 }], target: { x: 5, y: 1 } },
      {
        type: 'Attack',
        unitId: 'u_4',
        path: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }, { x: 4, y: 1 }],
        target: { x: 5, y: 1 }
      }
    ],
    { p0Cos: ['dolly'] }
  )
];

export const PUZZLE_MAPS: readonly MapSpec[] = PUZZLE_ENTRIES.map((p) => p.spec);

export function getPuzzleEntry(id: string): PuzzleEntry | undefined {
  return PUZZLE_ENTRIES.find((p) => p.spec.id === id);
}

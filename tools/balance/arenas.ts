import type { MapSpec } from '../../src/core/types';

/**
 * 4 张严格 180° 点对称的高密度平衡回归基准竞技场（8×6，覆盖标准/河泥/林雾/高经济空港重装生态），
 * 用于 1,000 局蒙特卡洛在 15–30 秒内高统计置信度评估全部 12 位 CO 与 12 兵种表现。
 */
export const BALANCE_ARENA_MAPS: readonly MapSpec[] = [
  // 1. 标准公路与河道对称竞技场
  {
    id: 'arena_standard',
    name: '标准均衡场',
    mode: 'skirmish',
    size: [8, 6],
    tagEnabled: true,
    weather: 'clear',
    rows: [
      'H F = # = @ . T',
      'C . T ~ . . @ .',
      '. @ . ~ ~ . T R',
      'R T . ~ ~ . @ .',
      '. @ . . ~ T . c',
      'T . @ = # = f h'
    ],
    players: [
      { faction: 'crimson', cos: ['blaze', 'dolly'], funds: 6000, ai: 'dionysus_v2' },
      { faction: 'azure', cos: ['noah', 'celine'], funds: 7000, ai: 'dionysus_v2' }
    ],
    units: [
      { type: 'INF', owner: 0, pos: [2, 0], hp: 100 },
      { type: 'LT', owner: 0, pos: [2, 1], hp: 100 },
      { type: 'HOW', owner: 0, pos: [1, 2], hp: 100 },
      { type: 'HOV', owner: 0, pos: [2, 2], hp: 100 },
      { type: 'INF', owner: 1, pos: [5, 5], hp: 100 },
      { type: 'LT', owner: 1, pos: [5, 4], hp: 100 },
      { type: 'HOW', owner: 1, pos: [6, 3], hp: 100 },
      { type: 'HOV', owner: 1, pos: [5, 3], hp: 100 }
    ]
  },
  // 2. 森林与泥沼山地竞技场（检验 WLK / EXO / Robin / Dolly）
  {
    id: 'arena_woodland',
    name: '林海泥沼场',
    mode: 'skirmish',
    size: [8, 6],
    tagEnabled: true,
    weather: 'clear',
    rows: [
      'H F T . ^ @ . T',
      'C T . T % . @ .',
      '. @ T ^ % T . R',
      'R . T % ^ T @ .',
      '. @ . % T . T c',
      'T . @ ^ . T f h'
    ],
    players: [
      { faction: 'verdant', cos: ['robin', 'hilda'], funds: 6000, ai: 'dionysus_v2' },
      { faction: 'soot', cos: ['cinder', 'cog'], funds: 7000, ai: 'dionysus_v2' }
    ],
    units: [
      { type: 'INF', owner: 0, pos: [2, 0], hp: 100 },
      { type: 'WLK', owner: 0, pos: [2, 1], hp: 100 },
      { type: 'EXO', owner: 0, pos: [1, 2], hp: 100 },
      { type: 'HOW', owner: 0, pos: [2, 2], hp: 100 },
      { type: 'INF', owner: 1, pos: [5, 5], hp: 100 },
      { type: 'WLK', owner: 1, pos: [5, 4], hp: 100 },
      { type: 'EXO', owner: 1, pos: [6, 3], hp: 100 },
      { type: 'HOW', owner: 1, pos: [5, 3], hp: 100 }
    ]
  },
  // 3. 高经济空港重装决战（检验 LEV / GUN / FLK / KAT / Claudia / Tag）
  {
    id: 'arena_heavy_air',
    name: '重装空战决战',
    mode: 'skirmish',
    size: [8, 6],
    tagEnabled: true,
    weather: 'acid_rain',
    rows: [
      'H F P = = @ . .',
      'C @ . T . . @ .',
      '. @ . . % . . R',
      'R . . % . . @ .',
      '. @ . . T . @ c',
      '. . @ = = p f h'
    ],
    players: [
      { faction: 'amber', cos: ['claudia', 'seven'], funds: 18000, ai: 'dionysus_v2' },
      { faction: 'azure', cos: ['noah', 'celine'], funds: 19000, ai: 'dionysus_v2' }
    ],
    units: [
      { type: 'LT', owner: 0, pos: [3, 0], hp: 100 },
      { type: 'GUN', owner: 0, pos: [2, 1], hp: 100 },
      { type: 'FLK', owner: 0, pos: [1, 2], hp: 100 },
      { type: 'KAT', owner: 0, pos: [0, 2], hp: 100 },
      { type: 'LT', owner: 1, pos: [4, 5], hp: 100 },
      { type: 'GUN', owner: 1, pos: [5, 4], hp: 100 },
      { type: 'FLK', owner: 1, pos: [6, 3], hp: 100 },
      { type: 'KAT', owner: 1, pos: [7, 3], hp: 100 }
    ]
  },
  // 4. 迷雾与煤烟侦察对抗（检验 Fog / SCT / Cinder / Robin / Noah）
  {
    id: 'arena_fog_smog',
    name: '迷雾煤烟场',
    mode: 'skirmish',
    size: [8, 6],
    tagEnabled: true,
    fogEnabled: true,
    weather: 'smog',
    rows: [
      'H F = T . @ . T',
      'C . T = T . @ .',
      '. @ . T . T . R',
      'R . T . T . @ .',
      '. @ . T = T . c',
      'T . @ . T = f h'
    ],
    players: [
      { faction: 'soot', cos: ['cinder', 'zero'], funds: 8000, ai: 'dionysus_v2' },
      { faction: 'crimson', cos: ['ariel', 'blaze'], funds: 9000, ai: 'dionysus_v2' }
    ],
    units: [
      { type: 'SCT', owner: 0, pos: [2, 0], hp: 100 },
      { type: 'LT', owner: 0, pos: [2, 1], hp: 100 },
      { type: 'INF', owner: 0, pos: [1, 2], hp: 100 },
      { type: 'HOW', owner: 0, pos: [0, 2], hp: 100 },
      { type: 'SCT', owner: 1, pos: [5, 5], hp: 100 },
      { type: 'LT', owner: 1, pos: [5, 4], hp: 100 },
      { type: 'INF', owner: 1, pos: [6, 3], hp: 100 },
      { type: 'HOW', owner: 1, pos: [7, 3], hp: 100 }
    ]
  }
];

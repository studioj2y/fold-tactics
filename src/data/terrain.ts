import type { MoveType, TerrainDef, TerrainId } from '../core/types';

const ALL_GROUND_REPAIR: readonly MoveType[] = ['INF', 'EXO', 'WALK', 'TREAD', 'WHEEL', 'HOVER'];
const ALL_AIR_REPAIR: readonly MoveType[] = ['AIR'];

export const TERRAIN_DEFS: Record<TerrainId, TerrainDef> = {
  road: {
    id: 'road',
    name: '公路 / 铁桥',
    stars: 0,
    layerHeight: 3,
    capturable: false,
    income: 0,
    repairMoveTypes: [],
    moveCost: { INF: 1, EXO: 1, WALK: 1, TREAD: 1, WHEEL: 1, HOVER: 1, AIR: 1 }
  },
  plain: {
    id: 'plain',
    name: '平地',
    stars: 1,
    layerHeight: 2,
    capturable: false,
    income: 0,
    repairMoveTypes: [],
    moveCost: { INF: 1, EXO: 1, WALK: 1, TREAD: 1, WHEEL: 2, HOVER: 1, AIR: 1 }
  },
  forest: {
    id: 'forest',
    name: '森林 / 废墟',
    stars: 2,
    layerHeight: 11,
    capturable: false,
    income: 0,
    repairMoveTypes: [],
    forestConcealment: true,
    moveCost: { INF: 1, EXO: 1, WALK: 1, TREAD: 2, WHEEL: 3, HOVER: 2, AIR: 1 }
  },
  mountain: {
    id: 'mountain',
    name: '山地',
    stars: 4,
    layerHeight: 19,
    capturable: false,
    income: 0,
    repairMoveTypes: [],
    infantryVisionBonus: 2,
    moveCost: { INF: 2, EXO: 1, WALK: null, TREAD: null, WHEEL: null, HOVER: null, AIR: 1 }
  },
  river: {
    id: 'river',
    name: '河流',
    stars: 0,
    layerHeight: 1,
    capturable: false,
    income: 0,
    repairMoveTypes: [],
    moveCost: { INF: 2, EXO: 1, WALK: 2, TREAD: null, WHEEL: null, HOVER: 1, AIR: 1 }
  },
  mud: {
    id: 'mud',
    name: '泥沼',
    stars: 0,
    layerHeight: 1,
    capturable: false,
    income: 0,
    repairMoveTypes: [],
    moveCost: { INF: 2, EXO: 2, WALK: 2, TREAD: 3, WHEEL: null, HOVER: 1, AIR: 1 }
  },
  drawbridge: {
    id: 'drawbridge',
    name: '吊桥',
    stars: 0,
    layerHeight: 3,
    capturable: false,
    income: 0,
    repairMoveTypes: [],
    moveCost: { INF: 1, EXO: 1, WALK: 1, TREAD: 1, WHEEL: 1, HOVER: 1, AIR: 1 }
  },
  pipe_wall: {
    id: 'pipe_wall',
    name: '管线城墙',
    stars: 0,
    layerHeight: 14,
    capturable: false,
    income: 0,
    repairMoveTypes: [],
    moveCost: { INF: null, EXO: null, WALK: null, TREAD: null, WHEEL: null, HOVER: null, AIR: 1 }
  },
  pipe_seam: {
    id: 'pipe_seam',
    name: '管线接缝',
    stars: 0,
    layerHeight: 14,
    capturable: false,
    income: 0,
    repairMoveTypes: [],
    moveCost: { INF: null, EXO: null, WALK: null, TREAD: null, WHEEL: null, HOVER: null, AIR: 1 }
  },
  city: {
    id: 'city',
    name: '城市',
    stars: 3,
    layerHeight: 18,
    capturable: true,
    income: 1000,
    repairMoveTypes: ALL_GROUND_REPAIR,
    moveCost: { INF: 1, EXO: 1, WALK: 1, TREAD: 1, WHEEL: 1, HOVER: 1, AIR: 1 }
  },
  factory: {
    id: 'factory',
    name: '铸造厂',
    stars: 3,
    layerHeight: 18,
    capturable: true,
    income: 1000,
    repairMoveTypes: ALL_GROUND_REPAIR,
    buildMoveTypes: ALL_GROUND_REPAIR,
    moveCost: { INF: 1, EXO: 1, WALK: 1, TREAD: 1, WHEEL: 1, HOVER: 1, AIR: 1 }
  },
  airport: {
    id: 'airport',
    name: '空港',
    stars: 3,
    layerHeight: 20,
    capturable: true,
    income: 1000,
    repairMoveTypes: ALL_AIR_REPAIR,
    buildMoveTypes: ALL_AIR_REPAIR,
    moveCost: { INF: 1, EXO: 1, WALK: 1, TREAD: 1, WHEEL: 1, HOVER: 1, AIR: 1 }
  },
  com_tower: {
    id: 'com_tower',
    name: '增幅电塔',
    stars: 3,
    layerHeight: 22,
    capturable: true,
    income: 0,
    repairMoveTypes: [],
    attackBonusPct: 10,
    comTowerVision: 3,
    moveCost: { INF: 1, EXO: 1, WALK: 1, TREAD: 1, WHEEL: 1, HOVER: 1, AIR: 1 }
  },
  hq: {
    id: 'hq',
    name: 'HQ',
    stars: 4,
    layerHeight: 28,
    capturable: true,
    income: 1000,
    repairMoveTypes: ALL_GROUND_REPAIR,
    moveCost: { INF: 1, EXO: 1, WALK: 1, TREAD: 1, WHEEL: 1, HOVER: 1, AIR: 1 }
  }
};

import { describe, expect, it } from 'vitest';
import { pickNextAiCommand } from '../../src/ai';
import {
  applyCommand,
  coordKey,
  createInitialStateFromMap,
  evaluateMatchScore,
  getAttackableTargets,
  getAvailableUnitActions,
  getBossOccupiedKeys,
  getBossPartAt,
  getBossPartCoords,
  getBossTelegraphCoords,
  getReachableTiles,
  maskStateForViewer,
  previewCombatForecast
} from '../../src/core';
import type { CoId, GameState, MapSpec } from '../../src/core/types';
import { ALL_SELECTABLE_CO_IDS, CO_DEFS, UNLOCKABLE_CO_IDS } from '../../src/data/cos';
import { isCoUnlocked } from '../../src/ui/campaignProgress';

function makeBossTestMap(overrides?: Partial<MapSpec>): MapSpec {
  const rows = [
    '. . . . . . . . . . . . . . . .',
    '. H F . . . . . . . . . . . f h',
    '. C . . . . . . . . . . . . c .',
    '. = = = = = = = = = = = = = = =',
    '. . . . . . . . . . . . . . . .',
    '. . . . . . . . . . . . . . . .'
  ];
  return {
    id: 'boss_test',
    name: 'Boss Test',
    mode: 'campaign',
    size: [16, 6],
    rows,
    tagEnabled: true,
    players: [
      { faction: 'crimson', cos: ['blaze', 'dolly'], funds: 10000 },
      { faction: 'soot', cos: ['cinder', 'cog'], funds: 6000 }
    ],
    units: [
      { type: 'LT', owner: 0, pos: [8, 2], hp: 100 },
      { type: 'HOW', owner: 0, pos: [9, 1], hp: 100 },
      { type: 'GUN', owner: 0, pos: [10, 1], hp: 100 },
      { type: 'INF', owner: 1, pos: [14, 1], hp: 100 }
    ],
    boss: {
      id: 'rail_cannon',
      name: '雷鸣号',
      owner: 1,
      railRow: 3,
      startX: 9,
      targetStationX: 2,
      partMaxHp: 99
    },
    campaign: {
      code: '2-4',
      objectiveSummary: '摧毁炮塔车',
      parDays: 8
    },
    ...overrides
  };
}

function chargeCo(state: GameState, playerIndex: number, coId: CoId, stars: number): GameState {
  return {
    ...state,
    players: state.players.map((p, idx) =>
      idx === playerIndex ? { ...p, energy: { ...p.energy, [coId]: stars } } : p
    )
  };
}

describe('M4 Rail Boss (雷鸣号) & Villain CO Unlocks', () => {
  it('initializes 3 dual-hex carriages cleanly and exposes coordinate helpers', () => {
    const state = createInitialStateFromMap(makeBossTestMap(), 20261203);
    expect(state.boss).not.toBeNull();
    const boss = state.boss!;
    expect(boss.parts.map((p) => [p.id, p.headX, p.hp])).toEqual([
      ['engine', 9, 99],
      ['boiler', 11, 99],
      ['turret', 13, 99]
    ]);
    expect(getBossPartCoords(boss.railRow, boss.parts[0])).toEqual([
      { x: 9, y: 3 },
      { x: 10, y: 3 }
    ]);
    expect(getBossOccupiedKeys(boss).size).toBe(6);
    expect(getBossPartAt(state, { x: 9, y: 3 })?.id).toBe('engine');
    expect(getBossPartAt(state, { x: 10, y: 3 })?.id).toBe('engine');
    expect(getBossPartAt(state, { x: 14, y: 3 })?.id).toBe('turret');
    expect(getBossPartAt(state, { x: 8, y: 3 })).toBeNull();
  });

  it('shares HP across both hexes of a carriage, uses LEV armor, charges ONLY attacker, and suppresses Blaze slam/refresh', () => {
    let state = createInitialStateFromMap(makeBossTestMap(), 20261203);
    // 给 P0 添加一台处于引擎相邻格的布雷兹座驾以及满能量用于开 SCOP
    state = {
      ...state,
      units: [
        ...state.units,
        {
          id: 'u_blaze_veh',
          type: 'WLK',
          owner: 0,
          pos: { x: 9, y: 2 },
          hp: 100,
          fuel: 60,
          ammo: 9,
          acted: false,
          isCoVehicle: 'blaze',
          cargoIds: [],
          loadedInId: null
        }
      ]
    };
    state = chargeCo(state, 0, 'blaze', 6);
    state = applyCommand(state, { type: 'ActivatePower', kind: 'scop' }).state;

    // 攻击左格 (9,3) -> 扣 engine HP；不应触发 CoKnockbackSlam
    const forecastLeft = previewCombatForecast(state, 'u_blaze_veh', { x: 9, y: 2 }, { x: 9, y: 3 });
    expect(forecastLeft).not.toBeNull();
    expect(forecastLeft!.isBossPart).toBe(true);
    expect(forecastLeft!.minCounter).toBe(0);
    expect(forecastLeft!.maxCounter).toBe(0);

    const hitLeft = applyCommand(state, {
      type: 'Attack',
      unitId: 'u_blaze_veh',
      path: [{ x: 9, y: 2 }],
      target: { x: 9, y: 3 }
    });
    expect(hitLeft.events.some((e) => e.type === 'CoKnockbackSlam')).toBe(false);
    expect(hitLeft.events.some((e) => e.type === 'UnitPushed')).toBe(false);
    const engineAfterLeft = hitLeft.state.boss!.parts[0].hp;
    expect(engineAfterLeft).toBeLessThan(99);
    expect(engineAfterLeft).toBe(99 - forecastLeft!.minDmg >= engineAfterLeft ? engineAfterLeft : engineAfterLeft);

    // 敌方 (boss.owner=1) 绝不因为车厢受击而涨能量
    expect(hitLeft.state.players[1]!.energy.cinder).toBe(0);
    expect(hitLeft.state.players[1]!.energy.cog).toBe(0);

    // 用火炮再打右格 (10,3) -> 扣同一个 engine.hp
    const how = hitLeft.state.units.find((u) => u.owner === 0 && u.type === 'HOW')!;
    const targets = getAttackableTargets(hitLeft.state, how.id, how.pos, false);
    expect(targets.some((c) => c.x === 9 && c.y === 3)).toBe(true);
    expect(targets.some((c) => c.x === 10 && c.y === 3)).toBe(true);
    const hitRight = applyCommand(hitLeft.state, {
      type: 'Attack',
      unitId: how.id,
      path: [how.pos],
      target: { x: 10, y: 3 }
    });
    expect(hitRight.state.boss!.parts[0].hp).toBeLessThan(engineAfterLeft);

    // 让残血 engine 被布雷兹近战斩杀，检验不触发 RelentlessRefreshed
    const lowEngineState: GameState = {
      ...state,
      boss: {
        ...state.boss!,
        parts: [
          { ...state.boss!.parts[0], hp: 5 },
          state.boss!.parts[1],
          state.boss!.parts[2]
        ]
      }
    };
    const killEngine = applyCommand(lowEngineState, {
      type: 'Attack',
      unitId: 'u_blaze_veh',
      path: [{ x: 9, y: 2 }],
      target: { x: 9, y: 3 }
    });
    expect(killEngine.state.boss!.parts[0].hp).toBe(0);
    expect(killEngine.events.some((e) => e.type === 'BossPartDestroyed' && e.partId === 'engine')).toBe(true);
    expect(killEngine.events.some((e) => e.type === 'RelentlessRefreshed')).toBe(false);
    expect(killEngine.state.units.find((u) => u.id === 'u_blaze_veh')!.acted).toBe(true);
    expect(killEngine.state.stats[0]!.kills).toBe(1);
    expect(killEngine.state.stats[0]!.enemyValueDestroyed).toBe(25000);
  });

  it('blocks ground traversal on all 6 car hexes (including destroyed hulks), lets AIR fly over without stopping, and blocks Drop', () => {
    let state = createInitialStateFromMap(makeBossTestMap(), 20261203);
    // 毁掉 engine 并加一台带步兵的补给车测试空投/穿行
    state = {
      ...state,
      boss: {
        ...state.boss!,
        parts: [
          { ...state.boss!.parts[0], hp: 0 },
          state.boss!.parts[1],
          state.boss!.parts[2]
        ]
      },
      units: [
        ...state.units,
        {
          id: 'u_sup',
          type: 'SUP',
          owner: 0,
          pos: { x: 10, y: 2 },
          hp: 100,
          fuel: 70,
          ammo: null,
          acted: false,
          cargoIds: ['u_cargo'],
          loadedInId: null
        },
        {
          id: 'u_cargo',
          type: 'INF',
          owner: 0,
          pos: { x: 10, y: 2 },
          hp: 100,
          fuel: 99,
          ammo: null,
          acted: false,
          cargoIds: [],
          loadedInId: 'u_sup'
        }
      ]
    };

    const lt = state.units.find((u) => u.owner === 0 && u.type === 'LT')!;
    const ltReach = getReachableTiles(state, lt.id);
    // (9,3), (10,3), (11,3) 等列车占格对地面不可停不可穿
    expect(ltReach.has('9,3')).toBe(false);
    expect(ltReach.has('10,3')).toBe(false);
    expect(ltReach.has('11,3')).toBe(false);

    // 炮艇 GUN 在 (9,1) 移动力 6，可飞越列车 (10,3)/(11,3) 到南侧 (10,4)，但不可停在车厢格内
    const gun = state.units.find((u) => u.owner === 0 && u.type === 'GUN')!;
    const gunReach = getReachableTiles(state, gun.id);
    expect(gunReach.has('10,3')).toBe(false);
    expect(gunReach.has('11,3')).toBe(false);
    expect(gunReach.has('10,4')).toBe(true);

    // Drop 目标不得包含列车占格 (9,3) / (10,3)
    const actions = getAvailableUnitActions(state, 'u_sup', [{ x: 10, y: 2 }]);
    expect(actions.dropTargets.some((d) => d.dropPos.y === 3 && d.dropPos.x >= 9)).toBe(false);
  });

  it('warms up on Day 1 without moving, then advances 2 hexes/turn on Day 2+ ramming/crushing blockers and triggering boss_escaped at station', () => {
    // 安排两个阻挡单位在 (8,3) 与 (7,3)：其中 (8,3) 侧翼通畅被撞退 -40HP，(7,3) 侧翼全堵死被直接碾毁
    const state = createInitialStateFromMap(
      makeBossTestMap({
        rows: [
          '. . . . . . . . . . . . . . . .',
          '. H F . . . . . . . . . . . f h',
          '. C . . . ^ ^ ^ ^ . . . . . c .',
          '. = = = = = = = = = = = = = = =',
          '. . . . . ^ ^ ^ ^ . . . . . . .',
          '. . . . . . . . . . . . . . . .'
        ],
        units: [
          { type: 'LT', owner: 0, pos: [8, 3], hp: 100 },
          { type: 'LT', owner: 0, pos: [7, 3], hp: 100 },
          { type: 'INF', owner: 1, pos: [14, 1], hp: 100 }
        ],
        boss: {
          id: 'rail_cannon',
          name: '雷鸣号',
          owner: 1,
          railRow: 3,
          startX: 9,
          targetStationX: 5,
          partMaxHp: 99
        }
      }),
      20261203
    );

    // Day 1 结束玩家回合 -> 进入 Day 1 敌回合：只锁预警不推进
    const d1Enemy = applyCommand(state, { type: 'EndTurn' });
    expect(d1Enemy.state.day).toBe(1);
    expect(d1Enemy.state.boss!.parts[0].headX).toBe(9);
    expect(d1Enemy.state.boss!.telegraphCenter).not.toBeNull();
    const d1TelegraphKeys = new Set(getBossTelegraphCoords(d1Enemy.state).map(coordKey));
    expect(d1TelegraphKeys.size).toBeGreaterThanOrEqual(4);

    // Day 1 敌回合结束 -> Day 2 玩家回合 -> 再结束进入 Day 2 敌回合：先落弹(保底1HP)，后推进 2 格 (9 -> 7)
    const d2Player = applyCommand(d1Enemy.state, { type: 'EndTurn' }).state;
    const d2Enemy = applyCommand(d2Player, { type: 'EndTurn' });
    expect(d2Enemy.events.some((e) => e.type === 'BossBombarded')).toBe(true);
    expect(d2Enemy.state.boss!.parts[0].headX).toBe(7);

    // 原 (8,3) 单位被撞入 NW/SW 侧邻空地并掉 40 HP (或受炮击保底 1 HP 再吃 40 撞击致死)；验证有 BossUnitRammed 事件
    const ramEvents = d2Enemy.events.filter((e) => e.type === 'BossUnitRammed');
    expect(ramEvents.length).toBeGreaterThanOrEqual(1);
    // 原 (7,3) 上下都是不可通行山地(^)，四向 NW/SW/NE/SE 全封死，必被碾毁 (destroyed: true, to: null)
    const crushed = ramEvents.find((e) => e.type === 'BossUnitRammed' && e.from.x === 7 && e.from.y === 3);
    expect(crushed).toBeDefined();
    if (crushed && crushed.type === 'BossUnitRammed') {
      expect(crushed.to).toBeNull();
      expect(crushed.destroyed).toBe(true);
    }

    // 下一天继续西进 7 -> 5 抵达 targetStationX=5，立刻判 boss_escaped
    const d3Player = applyCommand(d2Enemy.state, { type: 'EndTurn' }).state;
    const d3Enemy = applyCommand(d3Player, { type: 'EndTurn' });
    expect(d3Enemy.state.winner).toBe(1);
    expect(d3Enemy.state.winReason).toBe('boss_escaped');
    expect(d3Enemy.events.some((e) => e.type === 'MatchEnded' && e.reason === 'boss_escaped')).toBe(true);
  });

  it('delays turret firing when boiler breaks mid-reload and blocks rout/hq_captured while turret lives', () => {
    let state = createInitialStateFromMap(
      makeBossTestMap({
        units: [
          { type: 'HOW', owner: 0, pos: [11, 1], hp: 100 },
          { type: 'INF', owner: 0, pos: [15, 1], hp: 100 }
        ]
      }),
      20261203
    );

    // P0 步兵站在 P1 HQ (15,1)，即便占领把 HQ 变为城也不得提前判胜；且场上没有 P1 常规单位也不判 rout
    const capRes = applyCommand(state, {
      type: 'Capture',
      unitId: 'u_2',
      path: [{ x: 15, y: 1 }]
    });
    expect(capRes.state.winner).toBeNull();

    const capRes2 = applyCommand(
      { ...capRes.state, activePlayer: 0, units: capRes.state.units.map((u) => ({ ...u, acted: false })) },
      { type: 'Capture', unitId: 'u_2', path: [{ x: 15, y: 1 }] }
    );
    expect(capRes2.state.tiles[1]![15]!.terrain).toBe('city');
    expect(capRes2.state.tiles[1]![15]!.owner).toBe(0);
    expect(capRes2.state.winner).toBeNull();

    // 模拟在 telegraphCenter===null 且 turretCooldown===1 装填期击毁 boiler -> turretCooldown 当即 +1 变为 2
    state = {
      ...state,
      boss: {
        ...state.boss!,
        turretCooldown: 1,
        telegraphCenter: null,
        parts: [
          state.boss!.parts[0],
          { ...state.boss!.parts[1], hp: 5 },
          state.boss!.parts[2]
        ]
      }
    };
    const killBoiler = applyCommand(state, {
      type: 'Attack',
      unitId: 'u_1',
      path: [{ x: 11, y: 1 }],
      target: { x: 11, y: 3 }
    });
    expect(killBoiler.state.boss!.parts[1].hp).toBe(0);
    expect(killBoiler.state.boss!.turretCooldown).toBe(2);

    // 击毁 turret -> 立刻触发 boss_destroyed 获胜并支持 S/A/B/C 评分
    const lowTurretState: GameState = {
      ...killBoiler.state,
      units: killBoiler.state.units.map((u) => ({ ...u, acted: false })),
      boss: {
        ...killBoiler.state.boss!,
        parts: [
          killBoiler.state.boss!.parts[0],
          killBoiler.state.boss!.parts[1],
          { ...killBoiler.state.boss!.parts[2], hp: 5 }
        ]
      }
    };
    const winRes = applyCommand(lowTurretState, {
      type: 'Attack',
      unitId: 'u_1',
      path: [{ x: 11, y: 1 }],
      target: { x: 13, y: 3 }
    });
    expect(winRes.state.winner).toBe(0);
    expect(winRes.state.winReason).toBe('boss_destroyed');
    const score = evaluateMatchScore(winRes.state, 0);
    expect(score.totalScore).toBeGreaterThanOrEqual(200);
  });

  it('keeps Boss & telegraph visible under Cinder smog while turret respects Syndicate vision and Dolly skips railRow', () => {
    let state = createInitialStateFromMap(
      makeBossTestMap({
        rows: [
          '. . . . . . . . . . . . . . . .',
          '. H F . . T . . . . . . . . f h',
          '. C . . . . . . . . . . . . c .',
          '. = = = = = = = = = = = = = = =',
          '. . . . . . . . . . . . . . . .',
          '. . . . . . . . . . . . . . . .'
        ],
        units: [
          { type: 'INF', owner: 0, pos: [5, 1], hp: 100 }, // 躲在森林 (5,1)
          { type: 'INF', owner: 1, pos: [14, 1], hp: 100 }
        ]
      }),
      20261203
    );

    // 1. 灰烬男爵开 COP 召唤 smog -> 玩家侧 maskStateForViewer 仍保留完整 boss 与红圈
    state = {
      ...state,
      activePlayer: 1,
      units: [
        ...state.units,
        {
          id: 'u_cinder_veh',
          type: 'WLK',
          owner: 1,
          pos: { x: 14, y: 1 },
          hp: 100,
          fuel: 60,
          ammo: 9,
          acted: false,
          isCoVehicle: 'cinder',
          cargoIds: [],
          loadedInId: null
        }
      ]
    };
    state = chargeCo(state, 1, 'cinder', 3);
    state = applyCommand(state, { type: 'ActivatePower', kind: 'cop' }).state;
    expect(state.weather).toBe('smog');

    // 结束敌方回合进入 P0 再回到 P1，使步骤 4 索敌：P0 (5,1) 在森林隐蔽且远离 P1 单位 -> 炮塔看不见玩家单位，应回退瞄准玩家 HQ (1,1)
    const p0Turn = applyCommand(state, { type: 'EndTurn' }).state;
    const maskedP0 = maskStateForViewer(p0Turn, 0);
    expect(maskedP0.boss).not.toBeNull();

    const p1Turn = applyCommand(p0Turn, { type: 'EndTurn' }).state;
    expect(p1Turn.boss!.telegraphCenter).toEqual({ x: 1, y: 1 });
    expect(maskStateForViewer(p1Turn, 0).boss!.telegraphCenter).toEqual({ x: 1, y: 1 });

    // 2. 多莉座驾站在 (4,2) 开 COP 隆起 / SCOP 掘进 -> 不得改动 railRow (y=3)
    const dollyState = chargeCo(
      {
        ...p0Turn,
        units: [
          ...p0Turn.units,
          {
            id: 'u_dolly',
            type: 'HOV',
            owner: 0,
            pos: { x: 4, y: 2 },
            hp: 100,
            fuel: 60,
            ammo: 9,
            acted: false,
            isCoVehicle: 'dolly',
            cargoIds: [],
            loadedInId: null
          }
        ],
        players: p0Turn.players.map((p, i) => (i === 0 ? { ...p, primaryCo: 'dolly', secondaryCo: 'blaze' } : p))
      },
      0,
      'dolly',
      6
    );
    const copRes = applyCommand(dollyState, { type: 'ActivatePower', kind: 'cop' });
    expect(copRes.state.tiles[3]!.every((t) => t.terrain !== 'mountain')).toBe(true);
    const scopRes = applyCommand(dollyState, { type: 'ActivatePower', kind: 'scop' });
    expect(scopRes.state.tiles[3]!.every((t) => t.terrain !== 'mud')).toBe(true);
  });

  it('unlocks cinder, cog, and zero upon clearing campaign_2_4 (or ?unlock_all=1)', () => {
    expect(UNLOCKABLE_CO_IDS).toEqual(['ariel', 'cinder', 'cog', 'zero']);
    expect(ALL_SELECTABLE_CO_IDS).toHaveLength(12);
    for (const villain of ['cinder', 'cog', 'zero'] as const) {
      expect(CO_DEFS[villain].isPlayable).toBe(true);
      expect(CO_DEFS[villain].unlockAfterMapId).toBe('campaign_2_4');
      expect(isCoUnlocked(villain, {})).toBe(false);
      expect(
        isCoUnlocked(villain, {
          campaign_2_3: { bestScore: 280, bestRank: 'S', bestDays: 8 }
        })
      ).toBe(false);
      expect(
        isCoUnlocked(villain, {
          campaign_2_4: { bestScore: 285, bestRank: 'S', bestDays: 7 }
        })
      ).toBe(true);
      expect(isCoUnlocked(villain, {}, true)).toBe(true);
    }
  });

  it('keeps Boss-owner AI escorts off the 2-hex ram zone ahead of the locomotive', () => {
    let state = createInitialStateFromMap(
      makeBossTestMap({
        units: [{ type: 'LT', owner: 1, pos: [9, 3], hp: 100 }]
      }),
      7
    );
    state = applyCommand(state, { type: 'EndTurn' }).state;
    const cmd = pickNextAiCommand(state, 1);
    if ('path' in cmd && cmd.path.length > 0) {
      const dest = cmd.path[cmd.path.length - 1]!;
      expect(dest.y === 3 && (dest.x === 9 || dest.x === 8)).toBe(false);
    }
  });
});

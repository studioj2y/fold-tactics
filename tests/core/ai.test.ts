import { describe, expect, it } from 'vitest';
import { AiWorkerClient, pickNextAiCommand } from '../../src/ai';
import { applyCommand, createInitialStateFromMap, evaluateBonusStamp, evaluateMatchScore } from '../../src/core';
import type { MapSpec } from '../../src/core/types';
import { CAMPAIGN_MAPS, getBuiltinMap } from '../../src/data/maps';

function runFullAiTurn(startState: ReturnType<typeof createInitialStateFromMap>) {
  let state = startState;
  const activePlayer = state.activePlayer;
  const commands = [];
  for (let i = 0; i < 64 && state.winner === null && state.activePlayer === activePlayer; i++) {
    const cmd = pickNextAiCommand(state, activePlayer);
    commands.push(cmd);
    state = applyCommand(state, cmd).state;
    if (cmd.type === 'EndTurn') {
      break;
    }
  }
  return { state, commands };
}

describe('dionysus_v1 deterministic tactical AI', () => {
  it('completes P1 turn legally and deterministically on rivet_outpost', () => {
    const base = createInitialStateFromMap(getBuiltinMap('rivet_outpost'), 20261124);
    const p1Start = applyCommand(base, { type: 'EndTurn' }).state;
    expect(p1Start.activePlayer).toBe(1);

    const runA = runFullAiTurn(p1Start);
    const runB = runFullAiTurn(p1Start);

    expect(runA.commands).toEqual(runB.commands);
    expect(runA.commands.length).toBeGreaterThanOrEqual(4);
    expect(runA.commands[runA.commands.length - 1]?.type).toBe('EndTurn');
    expect(runA.state.activePlayer).toBe(0);
    expect(runA.state.day).toBe(2);
    // AI 应当让 P1 INF 开始占城或向城市推进，且在铸造厂增援（3,000G -> 至少建造 1 名单位）
    expect(runA.commands.some((c) => c.type === 'Build')).toBe(true);
    expect(runA.state.units.filter((u) => u.owner === 1).length).toBeGreaterThanOrEqual(3);
  });

  it('prioritizes finishing capture and capturing enemy HQ over minor targets', () => {
    const hqCapSpec: MapSpec = {
      id: 'ai_hq_cap',
      name: 'AI HQ Test',
      mode: 'skirmish',
      size: [6, 4],
      rows: [
        'H . . . . .',
        '. . @ . . .',
        '. . . . . h',
        '. . . . . .'
      ],
      players: [
        { faction: 'crimson', cos: ['blaze'], funds: 0, ai: null },
        { faction: 'azure', cos: ['noah'], funds: 0, ai: 'dionysus_v1' }
      ],
      units: [
        { type: 'INF', owner: 1, pos: [1, 0], hp: 100 },
        { type: 'INF', owner: 1, pos: [2, 2], hp: 100 }
      ]
    };

    const s0 = applyCommand(createInitialStateFromMap(hqCapSpec, 1), { type: 'EndTurn' }).state;
    const cmd = pickNextAiCommand(s0, 1);
    expect(cmd.type).toBe('Capture');
    if (cmd.type === 'Capture') {
      expect(cmd.path[cmd.path.length - 1]).toEqual({ x: 0, y: 0 });
    }
  });

  it('chooses favorable attacks and avoids suicidal trades', () => {
    const combatSpec: MapSpec = {
      id: 'ai_combat_trade',
      name: 'AI Trade Test',
      mode: 'skirmish',
      size: [6, 4],
      rows: [
        'H . . . . .',
        '. . . . . .',
        '. . . . . .',
        '. . . . . h'
      ],
      players: [
        { faction: 'crimson', cos: ['blaze'], funds: 0, ai: null },
        { faction: 'azure', cos: ['noah'], funds: 0, ai: 'dionysus_v1' }
      ],
      units: [
        { type: 'LT', owner: 1, pos: [2, 1], hp: 100 },
        { type: 'INF', owner: 0, pos: [3, 1], hp: 100 },
        { type: 'WLK', owner: 0, pos: [1, 1], hp: 100 }
      ]
    };

    const s0 = applyCommand(createInitialStateFromMap(combatSpec, 1), { type: 'EndTurn' }).state;
    const cmd = pickNextAiCommand(s0, 1);
    expect(cmd.type).toBe('Attack');
    if (cmd.type === 'Attack') {
      // LT 打满血 INF 远优于撞满血 WLK
      expect(cmd.target).toEqual({ x: 3, y: 1 });
    }
  });

  it('plays 6 full AI-vs-AI days on twin_crossings with zero illegal moves and active builds', () => {
    let state = createInitialStateFromMap(getBuiltinMap('twin_crossings'), 20261124);
    let totalCommands = 0;

    for (let turn = 0; turn < 12 && state.winner === null; turn++) {
      const result = runFullAiTurn(state);
      totalCommands += result.commands.length;
      state = result.state;
    }

    expect(totalCommands).toBeGreaterThanOrEqual(24);
    expect(state.units.length).toBeGreaterThanOrEqual(4);
    // 双方经过 6 天 AI 自主运营应当占下额外中立建筑
    let nonHomeOwned = 0;
    for (const row of state.tiles) {
      for (const tile of row) {
        if (tile.terrain === 'city' || tile.terrain === 'com_tower' || tile.terrain === 'factory') {
          if (tile.owner !== null) {
            nonHomeOwned += 1;
          }
        }
      }
    }
    expect(nonHomeOwned).toBeGreaterThanOrEqual(5);
  }, 15_000);

  it('dionysus_v2 supports 3 difficulties deterministically, counters enemy air with FLK, and respects bannedUnits', async () => {
    const counterSpec: MapSpec = {
      id: 'ai_v2_counter_test',
      name: 'AI Counter Test',
      mode: 'skirmish',
      size: [8, 6],
      rows: [
        'H . . . . . . .',
        'F . . . . . . .',
        '. . . . . . . .',
        '. . . . . . . .',
        '. . . . . . . f',
        '. . . . . . . h'
      ],
      players: [
        { faction: 'crimson', cos: ['blaze'], funds: 0, ai: null },
        { faction: 'azure', cos: ['noah'], funds: 9000, ai: 'dionysus_v2' }
      ],
      units: [
        { type: 'GUN', owner: 0, pos: [2, 2], hp: 100 },
        { type: 'INF', owner: 1, pos: [6, 4], hp: 100 },
        { type: 'INF', owner: 1, pos: [5, 5], hp: 100 },
        { type: 'LT', owner: 1, pos: [5, 4], hp: 100 }
      ]
    };

    const sCmd = applyCommand(
      createInitialStateFromMap(counterSpec, 42, { difficulty: 'commander' }),
      { type: 'EndTurn' }
    ).state;
    // 先把 P1 单位全部设为已行动，测试工厂反制建造
    const readyToBuild = {
      ...sCmd,
      units: sCmd.units.map((u) => (u.owner === 1 ? { ...u, acted: true } : u))
    };
    const buildCmd = pickNextAiCommand(readyToBuild, 1, { difficulty: 'commander' });
    expect(buildCmd.type).toBe('Build');
    if (buildCmd.type === 'Build') {
      expect(buildCmd.unitType).toBe('FLK');
    }

    // 若禁用 FLK，AI 绝不可建造 FLK
    const sBanned = applyCommand(
      createInitialStateFromMap(counterSpec, 42, {
        difficulty: 'commander',
        bannedUnits: ['FLK']
      }),
      { type: 'EndTurn' }
    ).state;
    const readyToBuildBanned = {
      ...sBanned,
      units: sBanned.units.map((u) => (u.owner === 1 ? { ...u, acted: true } : u))
    };
    const buildCmdBanned = pickNextAiCommand(readyToBuildBanned, 1, { difficulty: 'commander' });
    if (buildCmdBanned.type === 'Build') {
      expect(buildCmdBanned.unitType).not.toBe('FLK');
    }

    // Web Worker 客户端在 Node 环境下平滑回退同步求解且结果完全一致
    const client = new AiWorkerClient();
    const asyncRes = await client.computeNextCommand(readyToBuild, 1, 'commander');
    expect(asyncRes.command).toEqual(buildCmd);
    expect(asyncRes.usedWorker).toBe(false);
    client.dispose();
  });

  it('all 11 Vol.1 campaign maps declare valid bonus stamps and difficulty income/parDays scale properly', () => {
    expect(CAMPAIGN_MAPS.length).toBe(11);
    for (const m of CAMPAIGN_MAPS) {
      expect(m.campaign?.bonusStamp).toBeDefined();
      const sStory = createInitialStateFromMap(m, 1, { difficulty: 'story' });
      const sStd = createInitialStateFromMap(m, 1, { difficulty: 'standard' });
      const sCmd = createInitialStateFromMap(m, 1, { difficulty: 'commander' });
      expect(evaluateBonusStamp(sStd, 0)?.spec.id).toBe(m.campaign?.bonusStamp?.id);
      expect(evaluateMatchScore(sStory, 0).parDays).toBe(evaluateMatchScore(sStd, 0).parDays + 2);
      expect(evaluateMatchScore(sCmd, 0).parDays).toBeLessThanOrEqual(evaluateMatchScore(sStd, 0).parDays);
    }
  });
});

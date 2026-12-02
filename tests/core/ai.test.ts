import { describe, expect, it } from 'vitest';
import { pickNextAiCommand } from '../../src/ai';
import { applyCommand, createInitialStateFromMap } from '../../src/core';
import type { MapSpec } from '../../src/core/types';
import { getBuiltinMap } from '../../src/data/maps';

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
});

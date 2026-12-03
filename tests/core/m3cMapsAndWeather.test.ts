import { describe, expect, it } from 'vitest';
import { pickNextAiCommand } from '../../src/ai';
import {
  applyCommand,
  computeVisionState,
  createInitialStateFromMap,
  getEffectiveUnitVision,
  isEffectiveFogActive
} from '../../src/core';
import type { MapSpec } from '../../src/core/types';
import { getBuiltinMap } from '../../src/data/maps';

describe('M3-C Ambient Weather, Pipe-Seam AI Breaching & Expansion Maps', () => {
  it('initializes baseWeather on campaign_1_2 (acid_rain) and restores it when temporary CO weather expires', () => {
    const map12 = getBuiltinMap('campaign_1_2');
    let state = createInitialStateFromMap(map12, 20261129);
    expect(state.baseWeather).toBe('acid_rain');
    expect(state.weather).toBe('acid_rain');
    expect(state.weatherTurns).toBe(0);
    expect(isEffectiveFogActive(state)).toBe(true);
    expect(computeVisionState(state, 0).fogActive).toBe(true);

    // Simulate temporary CO weather override (thunderstorm for 1 turn) expiring on next Day 2 rollover
    state = {
      ...state,
      weather: 'thunderstorm',
      weatherTurns: 1
    };
    state = applyCommand(state, { type: 'EndTurn' }).state; // -> P1
    expect(state.weather).toBe('thunderstorm');
    state = applyCommand(state, { type: 'EndTurn' }).state; // -> Day 2 P0
    expect(state.day).toBe(2);
    expect(state.weatherTurns).toBe(0);
    expect(state.weather).toBe('acid_rain');
  });

  it('enforces permanent smog -1 vision on non-immune P0 while Cinder units stay immune on campaign_1_3', () => {
    const map13 = getBuiltinMap('campaign_1_3');
    const state = createInitialStateFromMap(map13, 20261129);
    expect(state.baseWeather).toBe('smog');
    expect(state.weather).toBe('smog');
    expect(isEffectiveFogActive(state)).toBe(true);

    const p0Scout = state.units.find((u) => u.owner === 0 && u.type === 'SCT')!;
    const p1Scout = state.units.find((u) => u.owner === 1 && u.type === 'SCT')!;
    expect(getEffectiveUnitVision(state, p0Scout)).toBe(4); // SCT 5 - 1 smog
    expect(getEffectiveUnitVision(state, p1Scout)).toBe(4); // Before Cinder CO vehicle deploys
    const withCinderState = {
      ...state,
      units: state.units.map((u) =>
        u.id === p1Scout.id ? { ...u, isCoVehicle: 'cinder' as const } : u
      )
    };
    expect(getEffectiveUnitVision(withCinderState, withCinderState.units.find((u) => u.id === p1Scout.id)!)).toBe(5); // Cinder immune to smog
  });

  it('routes dionysus_v1 ground combat units toward intact pipe_seam walls and breaches them', () => {
    const walledMap: MapSpec = {
      id: 'ai_seam_breach_test',
      name: 'AI Seam Test',
      mode: 'campaign',
      size: [8, 3],
      rows: [
        '. . . W . . . .',
        'H = = S = = . h',
        '. . . W . . . .'
      ],
      players: [
        { faction: 'crimson', cos: ['blaze'], funds: 0, ai: 'dionysus_v1' },
        { faction: 'soot', cos: ['cinder'], funds: 0, ai: 'dionysus_v1' }
      ],
      units: [
        { type: 'LT', owner: 0, pos: [1, 1], hp: 100 },
        { type: 'INF', owner: 1, pos: [6, 1], hp: 100 }
      ]
    };

    let state = createInitialStateFromMap(walledMap, 17);
    const cmd = pickNextAiCommand(state, 0);
    expect(cmd.type).toBe('Attack');
    if (cmd.type === 'Attack') {
      expect(cmd.target).toEqual({ x: 3, y: 1 });
    }
    state = applyCommand(state, cmd).state;
    const seamTile = state.tiles[1]![3]!;
    expect(seamTile.terrain).toBe('pipe_seam');
    expect(seamTile.seamHp!).toBeLessThan(99);
  });

  it('chains prologue_0_1..campaign_2_3 cleanly and runs AI turns on expansion maps without errors', () => {
    const chain = [
      'prologue_0_1',
      'prologue_0_2',
      'prologue_0_3',
      'campaign_1_1',
      'campaign_1_2',
      'campaign_1_3',
      'campaign_1_4',
      'campaign_2_1',
      'campaign_2_2',
      'campaign_2_3',
      'campaign_2_4'
    ];
    for (let i = 0; i < chain.length - 1; i++) {
      const cur = getBuiltinMap(chain[i]!);
      expect(cur.campaign?.nextMapId).toBe(chain[i + 1]);
    }
    expect(getBuiltinMap('campaign_2_4').campaign?.nextMapId).toBeUndefined();

    for (const mapId of ['skyline_airfield', 'brass_conduit', 'campaign_1_2', 'campaign_1_3']) {
      let state = createInitialStateFromMap(getBuiltinMap(mapId), 20261129);
      state = applyCommand(state, { type: 'EndTurn' }).state;
      for (let i = 0; i < 36 && state.activePlayer === 1 && state.winner === null; i++) {
        const cmd = pickNextAiCommand(state, 1);
        state = applyCommand(state, cmd).state;
        if (cmd.type === 'EndTurn') break;
      }
      expect(state.winner).toBeNull();
      expect(state.day).toBe(2);
      expect(state.activePlayer).toBe(0);
    }
  });
});

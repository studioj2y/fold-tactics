import { describe, expect, it } from 'vitest';
import { pickNextAiCommand } from '../../src/ai';
import {
  applyCommand,
  computeBuildingVisionCoords,
  computeNewlyRevealedFogCoords,
  computeUnitVisionCoords,
  computeVisionState,
  coordKey,
  createInitialStateFromMap,
  getEffectiveUnitVision,
  getReachableTiles,
  maskStateForViewer
} from '../../src/core';
import type { MapSpec } from '../../src/core/types';
import { getBuiltinMap } from '../../src/data/maps';

function makeFogMap(
  rows: readonly string[],
  units: MapSpec['units'],
  opts?: { readonly fogEnabled?: boolean; readonly p0Cos?: readonly string[] }
): MapSpec {
  const height = rows.length;
  const width = rows[0]?.trim().split(/\s+/).length ?? 0;
  return {
    id: 'fog_test_map',
    name: 'Fog Test Map',
    mode: 'skirmish',
    size: [width, height],
    rows,
    fogEnabled: opts?.fogEnabled ?? true,
    players: [
      { faction: 'verdant', cos: [...(opts?.p0Cos ?? ['robin', 'hilda'])], funds: 5000 },
      { faction: 'soot', cos: ['cinder', 'cog'], funds: 5000, ai: 'dionysus_v1' }
    ],
    units
  };
}

describe('M3-B Fog of War, Forest Concealment & Ambush Trap', () => {
  it('computes vision radius from units, mountains (+2), com_towers (3), and smog (-1)', () => {
    const map = makeFogMap(
      ['H . ^ . . . . . . h', '. R . . . . . . . .'],
      [
        { type: 'INF', owner: 0, pos: [2, 0], hp: 100 }, // mountain: 2 + 2 = 4 vision
        { type: 'SCT', owner: 0, pos: [0, 1], hp: 100 }, // plain: 5 vision
        { type: 'INF', owner: 1, pos: [7, 0], hp: 100 }, // unlit outside radius 4 of (2,0)
        { type: 'INF', owner: 1, pos: [5, 0], hp: 100 }  // dist 3 from (2,0) -> lit
      ]
    );
    let state = createInitialStateFromMap(map, 1);
    // Grant owned com_tower at (1, 1) to P0 as well
    state = {
      ...state,
      tiles: state.tiles.map((row, y) =>
        row.map((t, x) => (x === 1 && y === 1 ? { ...t, owner: 0 } : t))
      )
    };

    expect(getEffectiveUnitVision(state, state.units[0]!)).toBe(4);
    expect(getEffectiveUnitVision(state, state.units[1]!)).toBe(5);

    const snap = computeVisionState(state, 0);
    expect(snap.fogActive).toBe(true);
    expect(snap.visibleTileKeys.has(coordKey({ x: 5, y: 0 }))).toBe(true);
    expect(snap.visibleTileKeys.has(coordKey({ x: 7, y: 0 }))).toBe(false);
    expect(snap.visibleUnitIds.has('u_4')).toBe(true);
    expect(snap.visibleUnitIds.has('u_3')).toBe(false);

    // Smog reduces non-Cinder/non-Noah vision by 1 (min 1)
    const smogState = { ...state, fogEnabled: false, weather: 'smog' as const, weatherTurns: 2 };
    expect(computeVisionState(smogState, 0).fogActive).toBe(true);
    expect(getEffectiveUnitVision(smogState, smogState.units[0]!)).toBe(3);
  });

  it('conceals enemy ground units in forest unless adjacent (dist=1) or revealed by Robin SCOP', () => {
    const map = makeFogMap(
      ['H . T . . h', '. . . . . .'],
      [
        { type: 'SCT', owner: 0, pos: [0, 1], hp: 100 }, // dist 2 from (2,0) forest
        { type: 'LT', owner: 1, pos: [2, 0], hp: 100 },  // ground in forest -> hidden until adj
        { type: 'GUN', owner: 1, pos: [1, 0], hp: 100 }  // plain -> visible
      ]
    );
    let state = createInitialStateFromMap(map, 1);
    const snap = computeVisionState(state, 0);
    expect(snap.visibleTileKeys.has(coordKey({ x: 2, y: 0 }))).toBe(true);
    expect(snap.visibleUnitIds.has('u_2')).toBe(false); // concealed in forest at dist 2
    expect(snap.visibleUnitIds.has('u_3')).toBe(true);

    // AIR unit hovering over forest is NOT concealed
    const airForestState = {
      ...state,
      units: state.units.map((u) => (u.id === 'u_2' ? { ...u, type: 'GUN' as const } : u))
    };
    expect(computeVisionState(airForestState, 0).visibleUnitIds.has('u_2')).toBe(true);

    // Robin SCOP pierces forest concealment across the map (requires CO vehicle alive)
    const robinScopState = {
      ...state,
      units: state.units.map((u) => (u.id === 'u_1' ? { ...u, isCoVehicle: 'robin' as const } : u)),
      players: state.players.map((p, i) => (i === 0 ? { ...p, activePower: 'scop' as const } : p))
    };
    expect(computeVisionState(robinScopState, 0).visibleUnitIds.has('u_2')).toBe(true);
  });

  it('halts a unit with UnitTrapped event when walking onto a hidden enemy or hidden enemy ZOC', () => {
    const map = makeFogMap(
      ['H = = T = h', '. . . . . .'],
      [
        { type: 'LT', owner: 0, pos: [1, 0], hp: 100 },  // vision 3 reaches x=4, NOT forest concealment at x=3
        { type: 'INF', owner: 1, pos: [3, 0], hp: 100 }  // hidden inside forest (3,0)
      ]
    );
    const state = createInitialStateFromMap(map, 1);
    const masked = maskStateForViewer(state, 0);
    expect(masked.units.some((u) => u.id === 'u_2')).toBe(false);
    // Player sees (4,0) as reachable on road
    const reach = getReachableTiles(masked, 'u_1');
    expect(reach.has(coordKey({ x: 4, y: 0 }))).toBe(true);

    const ambushRes = applyCommand(state, {
      type: 'Wait',
      unitId: 'u_1',
      path: [
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 3, y: 0 },
        { x: 4, y: 0 }
      ]
    });

    expect(ambushRes.events.some((e) => e.type === 'UnitTrapped' && e.stopPos.x === 2 && e.stopPos.y === 0)).toBe(true);
    const trappedLt = ambushRes.state.units.find((u) => u.id === 'u_1')!;
    expect(trappedLt.pos).toEqual({ x: 2, y: 0 });
    expect(trappedLt.fuel).toBe(69); // only 1 step deducted
    expect(trappedLt.acted).toBe(true);
  });

  it('runs campaign_1_1 cleanly and lets fog-masked dionysus_v1 AI play without illegal moves', () => {
    const map11 = getBuiltinMap('campaign_1_1');
    let state = createInitialStateFromMap(map11, 20261129);
    expect(state.fogEnabled).toBe(true);
    expect(state.campaign?.code).toBe('1-1');

    state = applyCommand(state, { type: 'EndTurn' }).state;
    for (let i = 0; i < 32 && state.activePlayer === 1 && state.winner === null; i++) {
      const cmd = pickNextAiCommand(state, 1);
      state = applyCommand(state, cmd).state;
      if (cmd.type === 'EndTurn') break;
    }
    expect(state.winner).toBeNull();
    expect(state.day).toBe(2);
    expect(state.activePlayer).toBe(0);
  });

  it('computes unit/building vision discs, destination terrain bonuses (+2 mountain / +1 Robin forest), and newly uncovered fog hexes', () => {
    const map = makeFogMap(
      ['H . ^ . T . . . . h', '. R . . . . . . . .'],
      [
        { type: 'INF', owner: 0, pos: [1, 0], hp: 100 }, // plain vision 2 -> mountain (2,0) gives 4; forest (4,0) gives Robin +1 = 3
        { type: 'SCT', owner: 0, pos: [0, 1], hp: 100 }
      ]
    );
    let state = createInitialStateFromMap(map, 1);
    state = {
      ...state,
      tiles: state.tiles.map((row, y) =>
        row.map((t, x) => (x === 1 && y === 1 ? { ...t, owner: 0 } : t))
      ),
      units: state.units.map((u) =>
        u.id === 'u_2' ? { ...u, isCoVehicle: 'robin' as const } : u
      )
    };

    const inf = state.units[0]!;
    const currentDisc = computeUnitVisionCoords(state, inf);
    const mountainDisc = computeUnitVisionCoords(state, inf, { x: 2, y: 0 });
    const forestDisc = computeUnitVisionCoords(state, inf, { x: 4, y: 0 });

    expect(currentDisc.some((c) => c.x === 5 && c.y === 0)).toBe(false);
    expect(mountainDisc.some((c) => c.x === 6 && c.y === 0)).toBe(true);
    // Robin +1 forest vision at (4,0) yields radius 3 -> reaches (7,0)
    expect(forestDisc.some((c) => c.x === 7 && c.y === 0)).toBe(true);

    const towerDisc = computeBuildingVisionCoords(state, { x: 1, y: 1 });
    expect(towerDisc.some((c) => c.x === 4 && c.y === 1)).toBe(true);

    const snap = computeVisionState(state, 0);
    const newlyRevealed = computeNewlyRevealedFogCoords(forestDisc, snap.visibleTileKeys);
    expect(newlyRevealed.length).toBeGreaterThan(0);
    for (const c of newlyRevealed) {
      expect(snap.visibleTileKeys.has(coordKey(c))).toBe(false);
    }
  });
});

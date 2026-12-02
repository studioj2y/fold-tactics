import { describe, expect, it } from 'vitest';
import {
  axialToOffset,
  coordKey,
  createInitialStateFromMap,
  getAttackableTargets,
  getHexNeighbors,
  getReachableTiles,
  hexDistance,
  offsetToAxial,
  unitExertsZoc
} from '../../src/core';
import type { MapSpec } from '../../src/core/types';

function makeCustomMap(
  rows: readonly string[],
  units: MapSpec['units'] = [],
  cos: [string, string] = ['blaze', 'noah']
): MapSpec {
  const height = rows.length;
  const width = rows[0]?.trim().split(/\s+/).length ?? 0;
  return {
    id: 'test_map',
    name: 'Test Map',
    mode: 'skirmish',
    size: [width, height],
    rows,
    players: [
      { faction: 'crimson', cos: [cos[0]], funds: 0 },
      { faction: 'azure', cos: [cos[1]], funds: 0 }
    ],
    units
  };
}

describe('Pointy-Top hex math, pathfinding & Hard ZOC', () => {
  it('round-trips Odd-R <-> Axial coordinates and computes symmetric hexDistance & 6 neighbors', () => {
    for (let y = 0; y < 6; y++) {
      for (let x = 0; x < 6; x++) {
        const axial = offsetToAxial({ x, y });
        expect(axialToOffset(axial.q, axial.r)).toEqual({ x, y });
      }
    }
    expect(hexDistance({ x: 2, y: 1 }, { x: 3, y: 0 })).toBe(1); // odd NE
    expect(hexDistance({ x: 2, y: 1 }, { x: 2, y: 0 })).toBe(1); // odd NW
    expect(hexDistance({ x: 2, y: 1 }, { x: 1, y: 0 })).toBe(2);
    expect(hexDistance({ x: 1, y: 0 }, { x: 2, y: 1 })).toBe(2);
    expect(getHexNeighbors({ x: 2, y: 1 }, 6, 4)).toEqual([
      { x: 3, y: 1 },
      { x: 3, y: 0 },
      { x: 2, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 2 }
    ]);
  });

  it('computes terrain costs, blocks enemy tiles, and allows friendly pass-through without stopping on healthy friends', () => {
    const map = makeCustomMap(
      [
        'H . . . . .',
        '. . T . . .',
        '. . . . . h',
        '. . . . . .'
      ],
      [
        { type: 'INF', owner: 0, pos: [1, 0], hp: 100 },
        { type: 'LT', owner: 0, pos: [2, 0], hp: 100 }, // healthy friendly blocker WITH ZOC=false to self
        { type: 'INF', owner: 1, pos: [1, 1], hp: 100 } // enemy blocker (INF has no ZOC)
      ]
    );
    const state = createInitialStateFromMap(map, 1);
    const inf = state.units.find((u) => u.type === 'INF' && u.owner === 0)!;
    const reachable = getReachableTiles(state, inf.id);

    expect(reachable.get(coordKey({ x: 1, y: 0 }))?.stopKind).toBe('self');
    expect(reachable.has(coordKey({ x: 1, y: 1 }))).toBe(false);
    expect(reachable.has(coordKey({ x: 2, y: 0 }))).toBe(false);
    expect(reachable.get(coordKey({ x: 3, y: 0 }))?.stopKind).toBe('empty');
    expect(reachable.get(coordKey({ x: 4, y: 0 }))?.cost).toBe(3);
    expect(reachable.get(coordKey({ x: 2, y: 1 }))?.cost).toBe(2); // INF forest moveCost=1 -> (1,0)->(2,0)->(2,1) = 2
  });

  it('caps movement distance by unit fuel even when move allowance is higher', () => {
    const map = makeCustomMap(
      ['H = = = = = = = = h'],
      [{ type: 'SCT', owner: 0, pos: [1, 0], hp: 100 }]
    );
    let state = createInitialStateFromMap(map, 1);
    state = {
      ...state,
      units: state.units.map((u) => ({ ...u, fuel: 2 }))
    };
    const sct = state.units[0]!;
    const reachable = getReachableTiles(state, sct.id);

    expect(reachable.has(coordKey({ x: 3, y: 0 }))).toBe(true);
    expect(reachable.has(coordKey({ x: 4, y: 0 }))).toBe(false);
  });

  it('prevents LEV from entering drawbridge while allowing other TREAD units', () => {
    const map = makeCustomMap(
      ['H . D . . h'],
      [
        { type: 'LEV', owner: 0, pos: [1, 0], hp: 100 },
        { type: 'LT', owner: 0, pos: [0, 0], hp: 100 }
      ]
    );
    const state = createInitialStateFromMap(map, 1);
    const lev = state.units.find((u) => u.type === 'LEV')!;
    const lt = state.units.find((u) => u.type === 'LT')!;

    expect(getReachableTiles(state, lev.id).has(coordKey({ x: 2, y: 0 }))).toBe(false);
    expect(getReachableTiles(state, lt.id).has(coordKey({ x: 2, y: 0 }))).toBe(true);
    expect(getReachableTiles(state, lt.id).has(coordKey({ x: 3, y: 0 }))).toBe(true);
  });

  it('allows stopping on damaged same-type friend (join) and empty friendly SUP (load)', () => {
    const cleanMap = makeCustomMap(
      [
        'H . . . .',
        '. . . . h'
      ],
      [
        { type: 'INF', owner: 0, pos: [1, 0], hp: 60 },
        { type: 'INF', owner: 0, pos: [2, 0], hp: 70 },
        { type: 'SUP', owner: 0, pos: [1, 1], hp: 100 }
      ]
    );
    const state = createInitialStateFromMap(cleanMap, 1);
    const inf = state.units[0]!;
    const reachable = getReachableTiles(state, inf.id);

    expect(reachable.get(coordKey({ x: 2, y: 0 }))?.stopKind).toBe('join');
    expect(reachable.get(coordKey({ x: 1, y: 1 }))?.stopKind).toBe('load');
  });

  it('enforces indirect move-lockout and min/max range plus pipe_seam targeting', () => {
    const map = makeCustomMap(
      ['H . . S . . . h'],
      [
        { type: 'HOW', owner: 0, pos: [0, 0], hp: 100 },
        { type: 'INF', owner: 1, pos: [1, 0], hp: 100 },
        { type: 'INF', owner: 1, pos: [2, 0], hp: 100 }
      ]
    );
    const state = createInitialStateFromMap(map, 1);
    const how = state.units[0]!;

    const staticTargets = getAttackableTargets(state, how.id, { x: 0, y: 0 }, false);
    expect(staticTargets).toEqual([
      { x: 2, y: 0 },
      { x: 3, y: 0 }
    ]);

    const afterMoveTargets = getAttackableTargets(state, how.id, { x: 0, y: 0 }, true);
    expect(afterMoveTargets).toEqual([]);
  });

  it('enforces pure unit-class exertsZoc table including CO vehicle benchmarks', () => {
    for (const noZoc of ['INF', 'EXO', 'SUP', 'HOW', 'KAT', 'GUN'] as const) {
      expect(unitExertsZoc({ type: noZoc })).toBe(false);
    }
    for (const yesZoc of ['SCT', 'LT', 'HOV', 'WLK', 'LEV', 'FLK'] as const) {
      expect(unitExertsZoc({ type: yesZoc })).toBe(true);
    }
    expect(unitExertsZoc({ type: 'LT', isCoVehicle: 'celine' })).toBe(false); // GUN benchmark
    expect(unitExertsZoc({ type: 'LT', isCoVehicle: 'hilda' })).toBe(false); // HOW benchmark
    expect(unitExertsZoc({ type: 'LT', isCoVehicle: 'dolly' })).toBe(true); // HOV benchmark
  });

  it('stops units entering enemy ZOC, allows leaving ZOC freely, ignores friendly masking, and exempts INF/HOW ZOC + AIR/Celine', () => {
    // 8x2 road strip:
    // Row 0: H = = = = = = h
    // Row 1: . . . . . . . .
    // P0 SCT (move 8) at (0,0); Enemy LT at (3,1) exerts ZOC on (3,0), (4,0), (2,1), (4,1)!
    const zocMap = makeCustomMap(
      ['H = = = = = = h', '. . . . . . . .'],
      [
        { type: 'SCT', owner: 0, pos: [0, 0], hp: 100 },
        { type: 'INF', owner: 0, pos: [3, 0], hp: 100 }, // friendly on enemy ZOC must NOT negate ZOC
        { type: 'LT', owner: 1, pos: [3, 1], hp: 100 }
      ]
    );
    const sctState = createInitialStateFromMap(zocMap, 1);
    const sct = sctState.units.find((u) => u.type === 'SCT')!;
    const reach = getReachableTiles(sctState, sct.id);

    // Along top road: (1,0) & (2,0) & (2,1)->wait (2,1) is W of (3,1) which is ZOC!
    // Check neighbors of (3,1)[odd]: E=(4,1), NE=(4,0), NW=(3,0), W=(2,1)
    expect(reach.has('1,0')).toBe(true);
    expect(reach.has('2,0')).toBe(true);
    expect(reach.has('4,0')).toBe(false); // blocked from continuing east through (3,0) ZOC
    expect(reach.has('2,1')).toBe(true); // can enter ZOC hex (2,1) and stop!
    expect(reach.has('1,1')).toBe(true);

    // Leaving ZOC is allowed: start P0 LT at (2,1) inside enemy (3,1) ZOC -> can walk away to (0,0) AND sidestep 1 hex to (3,0) ZOC!
    const leaveMap = makeCustomMap(
      ['H = = = = = h', '. . . . . . .'],
      [
        { type: 'LT', owner: 0, pos: [2, 1], hp: 100 },
        { type: 'LT', owner: 1, pos: [3, 1], hp: 100 }
      ]
    );
    const leaveState = createInitialStateFromMap(leaveMap, 1);
    const p0Lt = leaveState.units[0]!;
    const leaveReach = getReachableTiles(leaveState, p0Lt.id);
    expect(leaveReach.has('0,0')).toBe(true); // freely exits ZOC
    expect(leaveReach.has('3,0')).toBe(true); // sidestep 1 hex into adjacent ZOC & stops
    expect(leaveReach.has('4,0')).toBe(false); // cannot pass beyond (3,0) ZOC

    // Enemy INF & HOW exert NO ZOC -> SCT blasts straight past!
    const noZocMap = makeCustomMap(
      ['H = = = = = h', '. . . . . . .'],
      [
        { type: 'SCT', owner: 0, pos: [0, 0], hp: 100 },
        { type: 'INF', owner: 1, pos: [1, 1], hp: 100 },
        { type: 'HOW', owner: 1, pos: [3, 1], hp: 100 }
      ]
    );
    const noZocReach = getReachableTiles(createInitialStateFromMap(noZocMap, 1), 'u_1');
    expect(noZocReach.has('5,0')).toBe(true);

    // GUN (AIR) 恒绕 ZOC；当赛琳座驾未上场时己方 HOV 仍受 ZOC 阻拦，上场后 HOV 穿行无阻
    const celineMap = makeCustomMap(
      ['H = = = = = h', '. . . . . . .'],
      [
        { type: 'GUN', owner: 0, pos: [0, 0], hp: 100 },
        { type: 'HOV', owner: 0, pos: [0, 1], hp: 100 },
        { type: 'LT', owner: 1, pos: [2, 1], hp: 100 }
      ],
      ['celine', 'noah']
    );
    const celineState = createInitialStateFromMap(celineMap, 1);
    expect(getReachableTiles(celineState, celineState.units[0]!.id).has('5,0')).toBe(true);
    expect(getReachableTiles(celineState, celineState.units[1]!.id).has('5,0')).toBe(false);
    const celineWithVehicle: typeof celineState = {
      ...celineState,
      units: celineState.units.map((u, idx) =>
        idx === 0 ? { ...u, type: 'GUN' as const, isCoVehicle: 'celine' as const } : u
      )
    };
    expect(getReachableTiles(celineWithVehicle, celineState.units[0]!.id).has('5,0')).toBe(true);
    expect(getReachableTiles(celineWithVehicle, celineState.units[1]!.id).has('5,0')).toBe(true);
  });
});

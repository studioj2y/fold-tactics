import { describe, expect, it } from 'vitest';
import {
  applyCommand,
  canActivatePowerNow,
  canTileBuildNow,
  createInitialStateFromMap,
  getActionableBuildingCoords,
  getMinBuildableCost,
  getStationaryRestHeal,
  hasRemainingPlayerActions,
  previewCombatForecast,
  replayCommands
} from '../../src/core';
import type { Command, MapSpec } from '../../src/core/types';
import { getBuiltinMap } from '../../src/data/maps';
import { listActionableTargets } from '../../src/render/tacticalFocus';

function makeTestMap(rows: readonly string[], units: MapSpec['units'] = []): MapSpec {
  const height = rows.length;
  const width = rows[0]?.trim().split(/\s+/).length ?? 0;
  return {
    id: 'engine_test',
    name: 'Engine Test',
    mode: 'skirmish',
    size: [width, height],
    rows,
    players: [
      { faction: 'crimson', cos: ['blaze'], funds: 0 },
      { faction: 'azure', cos: ['noah'], funds: 1000 }
    ],
    units
  };
}

describe('core skirmish engine', () => {
  it('grants Day 1 P0 turn-start income and allows EndTurn even when units: [] without false Day-2 rout', () => {
    const twin = getBuiltinMap('twin_crossings');
    const state1 = createInitialStateFromMap(twin, 42);

    // P0 starts with 0 + (H + F + C) = 3,000G on Day 1
    expect(state1.day).toBe(1);
    expect(state1.activePlayer).toBe(0);
    expect(state1.players[0]?.funds).toBe(3000);
    expect(state1.players[0]?.hasDeployedUnit).toBe(false);

    // P0 skips building on Day 1 -> EndTurn to P1
    const afterP0End = applyCommand(state1, { type: 'EndTurn' }).state;
    expect(afterP0End.activePlayer).toBe(1);
    expect(afterP0End.players[1]?.funds).toBe(1000 + 3000); // P2 1000G FTA + 3000G buildings

    // P1 also skips -> wraps to Day 2 P0, should NOT trigger rout loss because no unit ever deployed
    const day2 = applyCommand(afterP0End, { type: 'EndTurn' }).state;
    expect(day2.day).toBe(2);
    expect(day2.winner).toBeNull();
  });

  it('resolves direct combat with com_tower +10% bonus, deterministic RNG, counterattack, and acted lock', () => {
    const map = makeTestMap(
      ['R . . . h'],
      [
        { type: 'LT', owner: 0, pos: [1, 0], hp: 100 },
        { type: 'LT', owner: 1, pos: [3, 0], hp: 100 }
      ]
    );
    // Capture-owned com_tower simulation by setting tiles[0][0].owner = 0 after init
    let state = createInitialStateFromMap(map, 777);
    state = {
      ...state,
      tiles: state.tiles.map((row, y) =>
        row.map((t, x) => (x === 0 && y === 0 ? { ...t, owner: 0 } : t))
      )
    };

    const p0Lt = state.units[0]!;
    const forecast = previewCombatForecast(state, p0Lt.id, { x: 2, y: 0 }, { x: 3, y: 0 });
    expect(forecast).not.toBeNull();
    // Base 55 * 1.10 (1 com_tower) = 60.5; +0..9 luck; plain 1 star => x0.9 => min floor(60.5 * 0.9) = 54
    expect(forecast!.minDmg).toBe(54);
    expect(forecast!.maxDmg).toBe(62);

    const { state: next, events } = applyCommand(state, {
      type: 'Attack',
      unitId: p0Lt.id,
      path: [
        { x: 1, y: 0 },
        { x: 2, y: 0 }
      ],
      target: { x: 3, y: 0 }
    });

    const updatedAttacker = next.units.find((u) => u.id === p0Lt.id)!;
    const updatedDefender = next.units.find((u) => u.owner === 1)!;
    expect(updatedAttacker.pos).toEqual({ x: 2, y: 0 });
    expect(updatedAttacker.acted).toBe(true);
    expect(updatedAttacker.ammo).toBe(8);
    expect(updatedAttacker.fuel).toBe(69);
    expect(updatedDefender.hp).toBeLessThanOrEqual(46);
    expect(updatedDefender.ammo).toBe(8);
    expect(events.some((e) => e.type === 'UnitAttacked')).toBe(true);
  });

  it('destroys pipe_seam using LEV column damage and converts tile into passable plain', () => {
    const map = makeTestMap(
      ['H . S . h'],
      [{ type: 'LEV', owner: 0, pos: [1, 0], hp: 100 }]
    );
    let state = createInitialStateFromMap(map, 1);
    expect(state.tiles[0]?.[2]?.seamHp).toBe(99);

    // First attack: LEV vs LEV base 65 => 65..74 dmg
    let res = applyCommand(state, {
      type: 'Attack',
      unitId: state.units[0]!.id,
      path: [{ x: 1, y: 0 }],
      target: { x: 2, y: 0 }
    });
    expect(res.state.tiles[0]?.[2]?.terrain).toBe('pipe_seam');
    expect(res.state.tiles[0]?.[2]?.seamHp).toBeGreaterThan(0);

    // End turns back to P0 and finish off seam
    res = applyCommand(res.state, { type: 'EndTurn' });
    res = applyCommand(res.state, { type: 'EndTurn' });
    res = applyCommand(res.state, {
      type: 'Attack',
      unitId: res.state.units[0]!.id,
      path: [{ x: 1, y: 0 }],
      target: { x: 2, y: 0 }
    });

    expect(res.state.tiles[0]?.[2]?.terrain).toBe('plain');
    expect(res.events.some((e) => e.type === 'PipeSeamDestroyed')).toBe(true);
  });

  it('handles 20-pt capture, interrupted capture reset, and HQ win downgrade', () => {
    const map = makeTestMap(
      ['H . @ h'],
      [
        { type: 'INF', owner: 0, pos: [1, 0], hp: 100 },
        { type: 'INF', owner: 1, pos: [2, 0], hp: 50 } // on neutral city initially
      ]
    );
    let state = createInitialStateFromMap(map, 1);
    // Start P0 capture on @ at (2,0) after removing P1 inf or using empty @: test clean map
    const capMap = makeTestMap(
      ['H . @ h'],
      [{ type: 'INF', owner: 0, pos: [1, 0], hp: 100 }]
    );
    state = createInitialStateFromMap(capMap, 1);
    const infId = state.units[0]!.id;

    // Day 1: INF moves to @ (2,0) and captures 10 pts -> progress = 10
    state = applyCommand(state, {
      type: 'Capture',
      unitId: infId,
      path: [
        { x: 1, y: 0 },
        { x: 2, y: 0 }
      ]
    }).state;
    expect(state.tiles[0]?.[2]?.captureProgress).toBe(10);
    expect(state.tiles[0]?.[2]?.owner).toBeNull();

    // Pass turns back to Day 2 P0, then INF steps off @ -> progress resets to 0
    state = applyCommand(state, { type: 'EndTurn' }).state;
    state = applyCommand(state, { type: 'EndTurn' }).state;
    state = applyCommand(state, {
      type: 'Wait',
      unitId: infId,
      path: [
        { x: 2, y: 0 },
        { x: 1, y: 0 }
      ]
    }).state;
    expect(state.tiles[0]?.[2]?.captureProgress).toBe(0);

    // Capturing enemy HQ at (3,0) in 2 turns triggers hq_captured victory & downgrades HQ to city
    state = applyCommand(state, { type: 'EndTurn' }).state;
    state = applyCommand(state, { type: 'EndTurn' }).state;
    state = applyCommand(state, {
      type: 'Capture',
      unitId: infId,
      path: [
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 3, y: 0 }
      ]
    }).state;
    expect(state.winner).toBeNull();

    state = applyCommand(state, { type: 'EndTurn' }).state;
    state = applyCommand(state, { type: 'EndTurn' }).state;
    const winRes = applyCommand(state, {
      type: 'Capture',
      unitId: infId,
      path: [{ x: 3, y: 0 }]
    });
    expect(winRes.state.winner).toBe(0);
    expect(winRes.state.winReason).toBe('hq_captured');
    expect(winRes.state.tiles[0]?.[3]?.terrain).toBe('city');
    expect(winRes.state.tiles[0]?.[3]?.owner).toBe(0);
    void map;
  });

  it('refunds excess HP on Join, and supports SUP load/drop/supply + partial low-funds repair + AIR fuel crash', () => {
    const map = makeTestMap(
      ['H C = . h'],
      [
        { type: 'LT', owner: 0, pos: [2, 0], hp: 70 }, // visual 7
        { type: 'LT', owner: 0, pos: [3, 0], hp: 60 }, // visual 6 => join sum 13 => +3 * 700 = +2,100G refund
        { type: 'INF', owner: 0, pos: [1, 0], hp: 80 }, // standing on city C: partial repair test
        { type: 'GUN', owner: 1, pos: [4, 0], hp: 100 }
      ]
    );
    let state = createInitialStateFromMap(map, 1);
    const startFunds = state.players[0]!.funds; // 0 + H(1000) + C(1000) = 2000G
    const ltA = state.units[0]!;
    const ltB = state.units[1]!;

    const joined = applyCommand(state, {
      type: 'Join',
      unitId: ltA.id,
      path: [
        { x: 2, y: 0 },
        { x: 3, y: 0 }
      ],
      targetUnitId: ltB.id
    }).state;

    const survivor = joined.units.find((u) => u.id === ltB.id)!;
    expect(survivor.hp).toBe(100);
    expect(survivor.acted).toBe(true);
    expect(joined.units.some((u) => u.id === ltA.id)).toBe(false);
    expect(joined.players[0]!.funds).toBe(startFunds + 2100);

    // Partial repair check: INF at C with 80 HP (needs 2 visual HP = 200G), funds = 100G => heals +10 HP (to 90)
    let repairState: typeof state = {
      ...state,
      players: state.players.map((p, idx) => (idx === 0 ? { ...p, funds: 100 } : p)),
      units: state.units.map((u) =>
        u.type === 'INF' ? { ...u, hp: 80 } : u.owner === 1 ? { ...u, fuel: 2 } : u
      )
    };
    // Make P0 own zero income cities temporarily so funds don't inflate before repair check; actually C gives 1000!
    // Wait: income runs BEFORE repair in turn start, so test low funds with com_tower/neutral? No! Put INF on owned airport/factory with 0 net funds or just test factory-less map with starting funds 100
    const tightMap: MapSpec = {
      id: 'tight',
      name: 'Tight Repair',
      mode: 'skirmish',
      size: [3, 1],
      rows: ['C . h'],
      players: [
        { faction: 'crimson', cos: ['blaze'], funds: 100 },
        { faction: 'azure', cos: ['noah'], funds: 0 }
      ],
      units: [{ type: 'INF', owner: 0, pos: [0, 0], hp: 80 }]
    };
    // C yields 1000 on Turn 1 -> wait: to leave only 100G after income + build: buy? No, on Day 1 start income ran once; spend funds down to 100 then cycle EndTurn with 0 owned income! Wait if owner has C, C yields +1000G each turn, so 100 + 1000 = 1100G. To test partial repair when funds = 100G, check Build/repair on LEV (25,000G => 2,500G per 1 visual HP)!
    // YES! Repairing LEV costs 2,500G/HP: with 1 building (+1,000G/turn) and 2,000G stored => turn start gives 3,000G total, affording ONLY +1 visual HP (2,500G), leaving 500G!
    const levRepairMap: MapSpec = {
      id: 'lev_repair',
      name: 'LEV Tight Repair',
      mode: 'skirmish',
      size: [3, 1],
      rows: ['H . h'],
      players: [
        { faction: 'crimson', cos: ['blaze'], funds: 2000 },
        { faction: 'azure', cos: ['noah'], funds: 0 }
      ],
      units: [
        { type: 'LEV', owner: 0, pos: [0, 0], hp: 80 }, // 80 HP (visual 8) on H => needs 2 HP (5000G)
        { type: 'GUN', owner: 1, pos: [2, 0], hp: 100 }
      ]
    };
    repairState = createInitialStateFromMap(levRepairMap, 1);
    const repairedLev = repairState.units.find((u) => u.type === 'LEV')!;
    expect(repairedLev.hp).toBe(90); // 2000 + 1000 income = 3000G => heals +1 visual HP for 2200G (LEV 22k) => 800G left!
    expect(repairState.players[0]!.funds).toBe(800);

    // Also test AIR fuel crash on Day 2 P1 turn start (fuel: 4 -> Day 1 burns 2 -> Day 2 burns 2 -> crash -> rout win)
    repairState = {
      ...repairState,
      units: repairState.units.map((u) => (u.type === 'GUN' ? { ...u, fuel: 4 } : u))
    };
    const p1Day1 = applyCommand(repairState, { type: 'EndTurn' }).state;
    expect(p1Day1.units.find((u) => u.type === 'GUN')?.fuel).toBe(2);
    expect(p1Day1.winner).toBeNull();
    const p0Day2 = applyCommand(p1Day1, { type: 'EndTurn' }).state;
    const p1Day2 = applyCommand(p0Day2, { type: 'EndTurn' }).state;
    expect(p1Day2.units.some((u) => u.type === 'GUN')).toBe(false);
    expect(p1Day2.winner).toBe(0);
    expect(p1Day2.winReason).toBe('rout');
  });

  it('supports Build on unoccupied factory, SUP Load/Supply/Drop, and deterministic replayCommands', () => {
    const map = makeTestMap(
      ['H F . . h'],
      [{ type: 'SUP', owner: 0, pos: [2, 0], hp: 100 }]
    );
    let state = createInitialStateFromMap(map, 99);
    const cmds: Command[] = [
      { type: 'Build', pos: { x: 1, y: 0 }, unitType: 'INF' },
      { type: 'EndTurn' },
      { type: 'EndTurn' }
    ];
    for (const c of cmds) {
      state = applyCommand(state, c).state;
    }
    const inf = state.units.find((u) => u.type === 'INF')!;
    const sup = state.units.find((u) => u.type === 'SUP')!;
    expect(inf.pos).toEqual({ x: 1, y: 0 });
    expect(inf.acted).toBe(false); // new Day 2 refreshed!

    // Load INF into SUP at (2, 0)
    const loadCmd: Command = {
      type: 'Load',
      unitId: inf.id,
      path: [
        { x: 1, y: 0 },
        { x: 2, y: 0 }
      ],
      transportUnitId: sup.id
    };
    state = applyCommand(state, loadCmd).state;
    expect(state.units.find((u) => u.id === sup.id)!.cargoIds).toEqual([inf.id]);

    // Drop INF at (3, 0)
    const dropCmd: Command = {
      type: 'Drop',
      unitId: sup.id,
      path: [{ x: 2, y: 0 }],
      cargoUnitId: inf.id,
      dropPos: { x: 3, y: 0 }
    };
    state = applyCommand(state, dropCmd).state;
    const droppedInf = state.units.find((u) => u.id === inf.id)!;
    expect(droppedInf.pos).toEqual({ x: 3, y: 0 });
    expect(droppedInf.acted).toBe(true);

    // Deterministic replay produces deep-equal GameState
    const replayed = replayCommands(map, 99, [...cmds, loadCmd, dropCmd]);
    expect(replayed).toEqual(state);
  });

  it('rejects indirect attack after moving or outside [minRange, maxRange]', () => {
    const map = makeTestMap(
      ['H . . . . h'],
      [
        { type: 'HOW', owner: 0, pos: [0, 0], hp: 100 },
        { type: 'INF', owner: 1, pos: [3, 0], hp: 100 },
        { type: 'INF', owner: 1, pos: [5, 0], hp: 100 }
      ]
    );
    const state = createInitialStateFromMap(map, 1);
    const how = state.units[0]!;

    // Moving 1 tile before firing with HOW must fail
    expect(() =>
      applyCommand(state, {
        type: 'Attack',
        unitId: how.id,
        path: [
          { x: 0, y: 0 },
          { x: 1, y: 0 }
        ],
        target: { x: 3, y: 0 }
      })
    ).toThrow();

    // Target outside maxRange=3 (at dist=5) must fail
    expect(() =>
      applyCommand(state, {
        type: 'Attack',
        unitId: how.id,
        path: [{ x: 0, y: 0 }],
        target: { x: 5, y: 0 }
      })
    ).toThrow();
  });

  it('evaluates buildable production buildings and remaining player actions accurately', () => {
    expect(getMinBuildableCost('factory')).toBe(1000);
    expect(getMinBuildableCost('airport')).toBe(9000);
    expect(getMinBuildableCost('city')).toBeNull();

    const map: MapSpec = {
      id: 'actionable_test',
      name: 'Actionable Test',
      mode: 'skirmish',
      size: [4, 1],
      rows: ['F P C h'],
      players: [
        { faction: 'crimson', cos: ['blaze'], funds: 1000 },
        { faction: 'azure', cos: ['noah'], funds: 0 }
      ],
      units: [{ type: 'INF', owner: 0, pos: [2, 0], hp: 100 }]
    };

    // Start of turn: C gives +1000G, F +1000G, A +1000G => P0 has 4,000G, plus unacted INF at (2,0)
    const state = createInitialStateFromMap(map, 1);
    expect(canTileBuildNow(state, { x: 0, y: 0 })).toBe(true); // factory >= 1000G
    expect(canTileBuildNow(state, { x: 1, y: 0 })).toBe(false); // airport needs >= 9000G
    expect(getActionableBuildingCoords(state)).toEqual([{ x: 0, y: 0 }]);
    expect(hasRemainingPlayerActions(state)).toBe(true);

    // Exhaust INF via Wait -> factory still empty and affordable => still hasRemainingPlayerActions
    const afterWait = applyCommand(state, {
      type: 'Wait',
      unitId: state.units[0]!.id,
      path: [{ x: 2, y: 0 }]
    }).state;
    expect(hasRemainingPlayerActions(afterWait)).toBe(true);

    // Build on factory for 1000G => factory occupied and airport unaffordable at 3000G => all actions done
    const afterBuild = applyCommand(afterWait, {
      type: 'Build',
      pos: { x: 0, y: 0 },
      unitType: 'INF'
    }).state;
    expect(canTileBuildNow(afterBuild, { x: 0, y: 0 })).toBe(false);
    expect(getActionableBuildingCoords(afterBuild)).toEqual([]);
    expect(hasRemainingPlayerActions(afterBuild)).toBe(false);

    // With 9000G and unoccupied airport (factory still occupied), airport becomes actionable
    const richState = {
      ...afterBuild,
      players: afterBuild.players.map((p, idx) => (idx === 0 ? { ...p, funds: 9000 } : p))
    };
    expect(canTileBuildNow(richState, { x: 1, y: 0 })).toBe(true);
    expect(getActionableBuildingCoords(richState)).toEqual([{ x: 1, y: 0 }]);
    expect(hasRemainingPlayerActions(richState)).toBe(true);

    // With 900G and unoccupied empty factory, cannot afford INF => false
    const poorState = {
      ...afterWait,
      players: afterWait.players.map((p, idx) => (idx === 0 ? { ...p, funds: 900 } : p))
    };
    expect(canTileBuildNow(poorState, { x: 0, y: 0 })).toBe(false);
    expect(hasRemainingPlayerActions(poorState)).toBe(false);
  });

  it('matches HUD actionable targets even when unspent CO power stars are ready', () => {
    const map = getBuiltinMap('prologue_0_2');
    const base = createInitialStateFromMap(map, 1);

    // Day 4 with Dolly alive & COP/SCOP stars ready, all units acted, Blaze locked until Day 5
    const day4WithPowerReady = {
      ...base,
      day: 4,
      units: base.units.map((u, idx) =>
        idx === 0 ? { ...u, acted: true, isCoVehicle: 'dolly' as const } : { ...u, acted: true }
      ),
      players: base.players.map((p, idx) =>
        idx === 0
          ? {
              ...p,
              freeSortiesUsed: 1,
              coDeployedOnce: { ...p.coDeployedOnce, dolly: true },
              energy: { ...p.energy, dolly: 6 }
            }
          : p
      )
    };
    expect(canActivatePowerNow(day4WithPowerReady, 'cop', 0)).toBe(true);
    expect(canActivatePowerNow(day4WithPowerReady, 'scop', 0)).toBe(true);
    expect(listActionableTargets(day4WithPowerReady, 0)).toEqual([]);
    expect(hasRemainingPlayerActions(day4WithPowerReady, 0)).toBe(false);

    // Day 5 with Blaze free sortie unlocked at empty HQ (0,1): HQ becomes actionable until occupied/deployed
    const day5HqReady = { ...day4WithPowerReady, day: 5 };
    expect(getActionableBuildingCoords(day5HqReady, 0)).toEqual([{ x: 0, y: 1 }]);
    expect(listActionableTargets(day5HqReady, 0)).toEqual([
      { coord: { x: 0, y: 1 }, kind: 'building', isHqSortie: true }
    ]);
    expect(hasRemainingPlayerActions(day5HqReady, 0)).toBe(true);
  });

  it('supports 6-neighbor hex SUP resupply/Drop and rejects forged paths passing through enemy ZOC', () => {
    const hexSupMap = makeTestMap(
      ['H F = = . h', '. . . . . .'],
      [
        { type: 'SUP', owner: 0, pos: [2, 1], hp: 100 },
        { type: 'LT', owner: 0, pos: [3, 0], hp: 100 } // NE hex neighbor of (2,1), manhattan=2
      ]
    );
    let supState = createInitialStateFromMap(hexSupMap, 1);
    supState = {
      ...supState,
      units: supState.units.map((u) => (u.type === 'LT' ? { ...u, fuel: 10, ammo: 1 } : u))
    };
    const sup = supState.units.find((u) => u.type === 'SUP')!;
    const resupplied = applyCommand(supState, {
      type: 'Supply',
      unitId: sup.id,
      path: [{ x: 2, y: 1 }]
    }).state;
    const ltAfter = resupplied.units.find((u) => u.type === 'LT')!;
    expect(ltAfter.fuel).toBe(70);
    expect(ltAfter.ammo).toBe(9);

    // Forged path through enemy ZOC at (2,0) to (3,0) must throw
    const forgedMap = makeTestMap(
      ['H = = = = h', '. . . . . .'],
      [
        { type: 'SCT', owner: 0, pos: [0, 0], hp: 100 },
        { type: 'LT', owner: 1, pos: [1, 1], hp: 100 } // exerts ZOC on (1,0) & (2,0)
      ]
    );
    const forgedState = createInitialStateFromMap(forgedMap, 1);
    const sct = forgedState.units[0]!;
    expect(() =>
      applyCommand(forgedState, {
        type: 'Wait',
        unitId: sct.id,
        path: [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 2, y: 0 },
          { x: 3, y: 0 }
        ]
      })
    ).toThrow(/ZOC/);
  });

  it('heals stationary Wait units (+10 HP in field, +20 HP in owned compatible building, 0 after moving)', () => {
    const restMap = makeTestMap(
      ['H C P . . h'],
      [
        { type: 'INF', owner: 0, pos: [3, 0], hp: 70 }, // u_1 plain
        { type: 'LT', owner: 0, pos: [1, 0], hp: 70 }, // u_2 owned city
        { type: 'GUN', owner: 0, pos: [2, 0], hp: 70 }, // u_3 owned airport
        { type: 'GUN', owner: 0, pos: [0, 0], hp: 95 } // u_4 owned HQ (AIR not repairMoveTypes -> +5 cap 100)
      ]
    );
    let state = createInitialStateFromMap(restMap, 7);
    // Reset funds to 0 & clear turn-start paid repair side-effects to isolate stationary Wait healing
    state = {
      ...state,
      players: state.players.map((p, idx) => (idx === 0 ? { ...p, funds: 0 } : p)),
      units: state.units.map((u) => ({
        ...u,
        hp: u.id === 'u_4' ? 95 : 70
      }))
    };

    expect(getStationaryRestHeal(state, state.units[0]!)).toBe(10);
    expect(getStationaryRestHeal(state, state.units[1]!)).toBe(20);
    expect(getStationaryRestHeal(state, state.units[2]!)).toBe(20);
    expect(getStationaryRestHeal(state, state.units[3]!)).toBe(5);

    // 1. Stationary Wait on plain: +10 HP (70 -> 80)
    const fieldRes = applyCommand(state, {
      type: 'Wait',
      unitId: 'u_1',
      path: [{ x: 3, y: 0 }]
    });
    expect(fieldRes.state.units.find((u) => u.id === 'u_1')?.hp).toBe(80);
    expect(fieldRes.events).toContainEqual({
      type: 'UnitRestHealed',
      unitId: 'u_1',
      owner: 0,
      pos: { x: 3, y: 0 },
      amount: 10,
      newHp: 80,
      inOwnedBuilding: false
    });

    // 2. Stationary Wait on owned city with 0G funds: +20 HP (70 -> 90)
    const cityRes = applyCommand(fieldRes.state, {
      type: 'Wait',
      unitId: 'u_2',
      path: [{ x: 1, y: 0 }]
    });
    expect(cityRes.state.units.find((u) => u.id === 'u_2')?.hp).toBe(90);
    expect(cityRes.events).toContainEqual({
      type: 'UnitRestHealed',
      unitId: 'u_2',
      owner: 0,
      pos: { x: 1, y: 0 },
      amount: 20,
      newHp: 90,
      inOwnedBuilding: true
    });

    // 3. Stationary Wait on owned airport with GUN: +20 HP (70 -> 90)
    const airRes = applyCommand(cityRes.state, {
      type: 'Wait',
      unitId: 'u_3',
      path: [{ x: 2, y: 0 }]
    });
    expect(airRes.state.units.find((u) => u.id === 'u_3')?.hp).toBe(90);

    // 4. Stationary GUN on owned HQ (non-airport) heals +10 field maintenance, capped at 100 (95 -> 100)
    const capRes = applyCommand(airRes.state, {
      type: 'Wait',
      unitId: 'u_4',
      path: [{ x: 0, y: 0 }]
    });
    expect(capRes.state.units.find((u) => u.id === 'u_4')?.hp).toBe(100);

    // 5. Moving 1 hex before Wait heals 0 HP
    const movedRes = applyCommand(state, {
      type: 'Wait',
      unitId: 'u_1',
      path: [
        { x: 3, y: 0 },
        { x: 4, y: 0 }
      ]
    });
    expect(movedRes.state.units.find((u) => u.id === 'u_1')?.hp).toBe(70);
    expect(movedRes.events.some((e) => e.type === 'UnitRestHealed')).toBe(false);
  });
});

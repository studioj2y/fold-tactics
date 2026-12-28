import { describe, expect, it } from 'vitest';
import { pickNextAiCommand } from '../../src/ai';
import {
  applyCommand,
  canActivatePowerNow,
  canTileBuildNow,
  coordKey,
  createInitialStateFromMap,
  getEffectiveUnitMove,
  getEffectiveUnitRange,
  getReachableTiles,
  getRequiredPowerStars,
  previewCombatForecast
} from '../../src/core';
import type { CoId, GameState, MapSpec } from '../../src/core/types';
import { CO_DEFS } from '../../src/data/cos';

function makePowerMap(
  rows: readonly string[],
  units: MapSpec['units'] = [],
  p0Cos: readonly CoId[] = ['blaze', 'dolly'],
  p1Cos: readonly CoId[] = ['cinder', 'cog'],
  funds: readonly [number, number] = [20000, 20000],
  tagEnabled = true
): MapSpec {
  const height = rows.length;
  const width = rows[0]?.trim().split(/\s+/).length ?? 0;
  return {
    id: 'power_test_map',
    name: 'Power Test Map',
    mode: 'skirmish',
    size: [width, height],
    rows,
    tagEnabled,
    players: [
      { faction: CO_DEFS[p0Cos[0]!].faction, cos: [...p0Cos], funds: funds[0] },
      { faction: CO_DEFS[p1Cos[0]!].faction, cos: [...p1Cos], funds: funds[1] }
    ],
    units
  };
}

function chargeEnergy(
  state: GameState,
  playerIndex: number,
  amounts: Partial<Record<CoId, number>>
): GameState {
  return {
    ...state,
    players: state.players.map((p, idx) =>
      idx === playerIndex
        ? {
            ...p,
            energy: {
              ...p.energy,
              ...amounts
            }
          }
        : p
    )
  };
}

describe('M2-B Commander Powers, Tag Turn & Weather Rules', () => {
  it('enforces CO vehicle alive requirement, tagEnabled toggle, +20% cost escalation, and active-power energy lock', () => {
    const map = makePowerMap(
      ['H . . . . h', '. . . . . .'],
      [
        { type: 'WLK', owner: 0, pos: [1, 0], hp: 100 }, // blaze
        { type: 'HOV', owner: 0, pos: [1, 1], hp: 100 }, // dolly
        { type: 'INF', owner: 1, pos: [3, 0], hp: 100 }
      ],
      ['blaze', 'dolly']
    );
    let state = createInitialStateFromMap(map, 1);
    state = chargeEnergy(state, 0, { blaze: 10, dolly: 10 });

    // No CO vehicles marked yet -> cannot activate powers
    expect(canActivatePowerNow(state, 'cop', 0)).toBe(false);
    expect(canActivatePowerNow(state, 'tag', 0)).toBe(false);

    // Put Blaze CO vehicle on board -> COP & SCOP ready, Tag still blocked until Dolly is on board
    state = {
      ...state,
      units: state.units.map((u, i) => (i === 0 ? { ...u, isCoVehicle: 'blaze' } : u))
    };
    expect(canActivatePowerNow(state, 'cop', 0)).toBe(true);
    expect(canActivatePowerNow(state, 'scop', 0)).toBe(true);
    expect(canActivatePowerNow(state, 'tag', 0)).toBe(false);

    // Put Dolly CO vehicle on board -> Tag ready unless tagEnabled=false
    state = {
      ...state,
      units: state.units.map((u, i) => (i === 1 ? { ...u, isCoVehicle: 'dolly' } : u))
    };
    expect(canActivatePowerNow(state, 'tag', 0)).toBe(true);
    expect(canActivatePowerNow({ ...state, tagEnabled: false }, 'tag', 0)).toBe(false);

    // Activate COP (3★): deducts 3★, increments powerUses.blaze -> next COP is 3.6★, SCOP 7.2★
    const res = applyCommand(state, { type: 'ActivatePower', kind: 'cop' });
    state = res.state;
    expect(res.events.some((e) => e.type === 'PowerActivated' && e.kind === 'cop')).toBe(true);
    expect(state.players[0]!.activePower).toBe('cop');
    expect(state.players[0]!.energy.blaze).toBeCloseTo(7, 3);
    expect(state.players[0]!.powerUses.blaze).toBe(1);
    expect(getRequiredPowerStars(state.players[0]!, 'blaze', 'cop')).toBeCloseTo(3.6, 3);
    expect(getRequiredPowerStars(state.players[0]!, 'blaze', 'scop')).toBeCloseTo(7.2, 3);

    // Primary CO energy is locked while COP is active
    const energyBeforeStrike = state.players[0]!.energy.blaze;
    state = applyCommand(state, {
      type: 'Attack',
      unitId: state.units[0]!.id,
      path: [{ x: 1, y: 0 }, { x: 2, y: 0 }],
      target: { x: 3, y: 0 }
    }).state;
    expect(state.players[0]!.energy.blaze).toBe(energyBeforeStrike);
  });

  it('runs Tag Power extra turn: swaps secondary -> primary SCOP, skips income/repair/air-fuel/day++, refreshes units & preserves capture', () => {
    const map = makePowerMap(
      ['H F @ . . . h', '. . . . . . .'],
      [
        { type: 'WLK', owner: 0, pos: [0, 1], hp: 100 }, // blaze
        { type: 'HOV', owner: 0, pos: [1, 1], hp: 100 }, // dolly
        { type: 'INF', owner: 0, pos: [2, 0], hp: 100 }, // on neutral city @
        { type: 'GUN', owner: 0, pos: [3, 0], hp: 100 }, // AIR unit for zero daily fuel burn check
        { type: 'LT', owner: 0, pos: [2, 1], hp: 80 }, // damaged unit: moves onto HQ (0,0) before EndTurn, must NOT repair on Tag turn 2!
        { type: 'LT', owner: 1, pos: [5, 0], hp: 100 }
      ],
      ['blaze', 'dolly'],
      ['cinder', 'cog'],
      [15000, 15000]
    );
    let state = createInitialStateFromMap(map, 1);
    state = {
      ...state,
      day: 5,
      units: state.units.map((u, idx) =>
        idx === 0
          ? { ...u, isCoVehicle: 'blaze' }
          : idx === 1
            ? { ...u, isCoVehicle: 'dolly' }
            : u
      )
    };
    state = chargeEnergy(state, 0, { blaze: 6, dolly: 6 });

    // Activate Tag Power (Blaze + Dolly = 热血钻头 +20% synergy!)
    const tagRes = applyCommand(state, { type: 'ActivatePower', kind: 'tag' });
    state = tagRes.state;
    expect(
      tagRes.events.some(
        (e) =>
          e.type === 'PowerActivated' &&
          e.kind === 'tag' &&
          e.tagSynergyName === '热血钻头' &&
          e.tagSynergyBonusPct === 20
      )
    ).toBe(true);
    expect(state.players[0]!.tagPhase).toBe('turn1');
    expect(state.players[0]!.energy.blaze).toBe(0);
    expect(state.players[0]!.energy.dolly).toBe(0);

    // Start capturing neutral city (progress -> 10) & build a new INF on empty factory (1,0)
    state = applyCommand(state, {
      type: 'Capture',
      unitId: 'u_3',
      path: [{ x: 2, y: 0 }]
    }).state;
    expect(state.tiles[0]![2]!.captureProgress).toBe(10);

    // Move damaged LT from (2,1) -> (1,1)? No, (1,1) occupied; move (2,1) -> (0,1)? occupied; wait on owned HQ via (2,1)->(3,1)->(4,0) no wait: move (2,1) -> (2,0) (occupied)? Wait, let's put damaged LT at (0,0) with hp:80 AFTER createInitialStateFromMap or start at (4,0)! Let's move LT from (4,0) -> (5,0)? No, let's park damaged LT on (0,0) HQ? Let's just use (0,0) directly!
    state = {
      ...state,
      units: state.units.map((u) => (u.id === 'u_5' ? { ...u, pos: { x: 0, y: 0 }, hp: 80 } : u))
    };
    state = applyCommand(state, { type: 'Build', pos: { x: 1, y: 0 }, unitType: 'INF' }).state;
    const newlyBuiltInf = state.units.find((u) => u.pos.x === 1 && u.pos.y === 0)!;
    expect(newlyBuiltInf.acted).toBe(true);

    const fundsAtEndTurn1 = state.players[0]!.funds;
    const gunFuelAtEndTurn1 = state.units.find((u) => u.id === 'u_4')!.fuel;

    // EndTurn -> Tag Turn 2 extra turn!
    const relayRes = applyCommand(state, { type: 'EndTurn' });
    state = relayRes.state;
    expect(relayRes.events.some((e) => e.type === 'TagTurnStarted' && e.primaryCo === 'dolly')).toBe(true);
    expect(state.day).toBe(5);
    expect(state.activePlayer).toBe(0);
    expect(state.players[0]!.primaryCo).toBe('dolly');
    expect(state.players[0]!.activePower).toBe('scop');
    expect(state.players[0]!.tagPhase).toBe('turn2');
    expect(state.players[0]!.funds).toBe(fundsAtEndTurn1); // No income
    expect(state.units.find((u) => u.id === 'u_4')!.fuel).toBe(gunFuelAtEndTurn1); // No air daily fuel burn
    expect(state.units.find((u) => u.id === 'u_5')!.hp).toBe(80); // No repair
    expect(state.tiles[0]![2]!.captureProgress).toBe(10); // Preserved capture progress
    expect(state.units.find((u) => u.id === newlyBuiltInf.id)!.acted).toBe(false); // Newly built unit refreshed!

    // Finish 2-turn capture in one Tag Power!
    const capRes = applyCommand(state, {
      type: 'Capture',
      unitId: 'u_3',
      path: [{ x: 2, y: 0 }]
    });
    expect(capRes.events.some((e) => e.type === 'TileCaptured' && e.newOwner === 0)).toBe(true);
    expect(capRes.state.tiles[0]![2]!.owner).toBe(0);

    // EndTurn after Turn 2 rotates to P1 cleanly without changing day yet (P0->P1)
    const p1Turn = applyCommand(capRes.state, { type: 'EndTurn' }).state;
    expect(p1Turn.activePlayer).toBe(1);
    expect(p1Turn.day).toBe(5);
  });

  it('resolves Blaze relentless kill refresh, Dolly mountain raise & drill, Celine splash, and Noah weather countdown', () => {
    // 1. Blaze SCOP melee kill refresh (1 per turn per unit)
    const blazeMap = makePowerMap(
      ['H . . . . h', '. . . . . .'],
      [
        { type: 'WLK', owner: 0, pos: [1, 0], hp: 100 }, // Blaze vehicle
        { type: 'LT', owner: 0, pos: [2, 0], hp: 100 },
        { type: 'INF', owner: 1, pos: [3, 0], hp: 100 },
        { type: 'INF', owner: 1, pos: [2, 1], hp: 100 }
      ],
      ['blaze', 'dolly']
    );
    let bState = createInitialStateFromMap(blazeMap, 1);
    bState = {
      ...bState,
      units: bState.units.map((u, i) => (i === 0 ? { ...u, isCoVehicle: 'blaze' } : u))
    };
    bState = chargeEnergy(bState, 0, { blaze: 6 });
    bState = applyCommand(bState, { type: 'ActivatePower', kind: 'scop' }).state;
    expect(getEffectiveUnitMove(bState, bState.units[1]!)).toBe(8); // LT 6 + 2

    const kill1 = applyCommand(bState, {
      type: 'Attack',
      unitId: 'u_2',
      path: [{ x: 2, y: 0 }],
      target: { x: 3, y: 0 }
    });
    expect(kill1.events.some((e) => e.type === 'RelentlessRefreshed' && e.unitId === 'u_2')).toBe(true);
    expect(kill1.state.units.find((u) => u.id === 'u_2')!.acted).toBe(false);

    // 2nd kill in same turn does NOT refresh again
    const kill2 = applyCommand(kill1.state, {
      type: 'Attack',
      unitId: 'u_2',
      path: [{ x: 2, y: 0 }],
      target: { x: 2, y: 1 }
    });
    expect(kill2.state.units.find((u) => u.id === 'u_2')!.acted).toBe(true);

    // 2. Dolly COP raises mountains while protecting river bridges #, and SCOP drills axial mud + 40 HP
    const dollyMap = makePowerMap(
      ['H . . ~ ~ . h', '. . = # = . .'],
      [
        { type: 'HOV', owner: 0, pos: [1, 1], hp: 100 }, // next to road/bridge axis; (3,1) is road flanked by (3,0)=river & (3,2) omitted—put 3 rows!
        { type: 'WLK', owner: 1, pos: [4, 1], hp: 50 }
      ],
      ['dolly', 'blaze']
    );
    const bridgeMap = makePowerMap(
      ['H . . ~ . . h', '. . = # = . .', '. . ~ ~ . . .'],
      [
        { type: 'HOV', owner: 0, pos: [1, 1], hp: 100 },
        { type: 'WLK', owner: 1, pos: [4, 1], hp: 50 }
      ],
      ['dolly', 'blaze']
    );
    void dollyMap;
    let dState = createInitialStateFromMap(bridgeMap, 1);
    dState = {
      ...dState,
      units: dState.units.map((u, i) => (i === 0 ? { ...u, isCoVehicle: 'dolly' } : u))
    };
    dState = chargeEnergy(dState, 0, { dolly: 6 });
    const dCop = applyCommand(dState, { type: 'ActivatePower', kind: 'cop' });
    expect(dCop.events.some((e) => e.type === 'PowerActivated' && (e.raisedCoords?.length ?? 0) > 0)).toBe(true);
    // Bridge tile (3,1) must stay 'road'!
    expect(dCop.state.tiles[1]![3]!.terrain).toBe('road');

    const dScopState = chargeEnergy(dState, 0, { dolly: 6 });
    const dScop = applyCommand(dScopState, { type: 'ActivatePower', kind: 'scop' });
    expect(dScop.state.units.find((u) => u.owner === 1)!.hp).toBe(10); // 50 - 40 = 10
    expect(dScop.state.tiles[1]![3]!.terrain).toBe('road'); // bridge preserved!
    expect(dScop.state.tiles[1]![4]!.terrain).toBe('mud'); // drilled to mud!

    // 3. Celine SCOP 10 HP splash + Noah Thunderstorm countdown & immunity
    const celineMap = makePowerMap(
      ['H . . . . h', '. . . . . .'],
      [
        { type: 'GUN', owner: 0, pos: [1, 0], hp: 100 },
        { type: 'INF', owner: 1, pos: [2, 0], hp: 100 },
        { type: 'LT', owner: 1, pos: [3, 0], hp: 15 }
      ],
      ['celine', 'noah']
    );
    let cState = createInitialStateFromMap(celineMap, 1);
    cState = {
      ...cState,
      units: cState.units.map((u, i) => (i === 0 ? { ...u, isCoVehicle: 'celine' } : u))
    };
    cState = chargeEnergy(cState, 0, { celine: 6 });
    cState = applyCommand(cState, { type: 'ActivatePower', kind: 'scop' }).state;
    const splashRes = applyCommand(cState, {
      type: 'Attack',
      unitId: 'u_1',
      path: [{ x: 1, y: 0 }],
      target: { x: 2, y: 0 }
    });
    expect(splashRes.events.some((e) => e.type === 'SplashDamaged' && e.unitId === 'u_3' && e.damage === 10)).toBe(true);
    expect(splashRes.state.units.find((u) => u.id === 'u_3')!.hp).toBe(5);

    const noahMap = makePowerMap(
      ['H . . . h'],
      [
        { type: 'GUN', owner: 0, pos: [1, 0], hp: 100 },
        { type: 'GUN', owner: 1, pos: [3, 0], hp: 100 }
      ],
      ['noah', 'celine']
    );
    let nState = createInitialStateFromMap(noahMap, 1);
    nState = {
      ...nState,
      units: nState.units.map((u, i) => (i === 0 ? { ...u, isCoVehicle: 'noah' } : u))
    };
    nState = chargeEnergy(nState, 0, { noah: 7 });
    nState = applyCommand(nState, { type: 'ActivatePower', kind: 'scop' }).state;
    expect(nState.weather).toBe('thunderstorm');
    expect(nState.weatherTurns).toBe(2);
    expect(nState.units.find((u) => u.owner === 1)!.hp).toBe(80);
    expect(getEffectiveUnitMove(nState, nState.units[1]!)).toBe(4); // enemy AIR 6 - 2 = 4!
    expect(getEffectiveUnitMove(nState, nState.units[0]!)).toBe(5); // Noah AIR immune!

    // Day 1 -> Day 2 P0 decrements weatherTurns 2 -> 1; Day 3 -> clear
    nState = applyCommand(nState, { type: 'EndTurn' }).state;
    nState = applyCommand(nState, { type: 'EndTurn' }).state;
    expect(nState.day).toBe(2);
    expect(nState.weatherTurns).toBe(1);
    nState = applyCommand(nState, { type: 'EndTurn' }).state;
    nState = applyCommand(nState, { type: 'EndTurn' }).state;
    expect(nState.day).toBe(3);
    expect(nState.weather).toBe('clear');
  });

  it('implements Claudia, Seven, Hilda, Robin, Cinder, Cog, Zero powers and AI ActivatePower', () => {
    // Claudia COP city recruitment + SCOP +20HP & fund atk scaling
    const claudiaMap = makePowerMap(
      ['H C . . h'],
      [
        { type: 'LT', owner: 0, pos: [2, 0], hp: 70 },
        { type: 'INF', owner: 1, pos: [4, 0], hp: 100 }
      ],
      ['claudia', 'seven'],
      ['zero', 'cinder'],
      [20000, 10000]
    );
    let clState = createInitialStateFromMap(claudiaMap, 1);
    clState = {
      ...clState,
      tiles: clState.tiles.map((row) =>
        row.map((t, x) => (x === 1 ? { ...t, owner: 0 } : t))
      ),
      units: clState.units.map((u, i) => (i === 0 ? { ...u, isCoVehicle: 'claudia' } : u))
    };
    expect(canTileBuildNow(clState, { x: 1, y: 0 }, 0)).toBe(false);
    clState = chargeEnergy(clState, 0, { claudia: 7 });
    const clCop = applyCommand(clState, { type: 'ActivatePower', kind: 'cop' }).state;
    expect(canTileBuildNow(clCop, { x: 1, y: 0 }, 0)).toBe(true);
    const builtFromCity = applyCommand(clCop, { type: 'Build', pos: { x: 1, y: 0 }, unitType: 'LT' }).state;
    expect(builtFromCity.units.some((u) => u.pos.x === 1 && u.pos.y === 0 && u.type === 'LT')).toBe(true);

    const clScop = applyCommand(clState, { type: 'ActivatePower', kind: 'scop' }).state;
    expect(clScop.units[0]!.hp).toBe(90); // 70 + 20

    // Hilda SCOP halves terrain stars & +2 indirect range; Robin SCOP half counter
    const hrMap = makePowerMap(
      ['H . . . ^ . . h'],
      [
        { type: 'HOW', owner: 0, pos: [1, 0], hp: 100 },
        { type: 'INF', owner: 1, pos: [4, 0], hp: 100 } // standing on mountain (3★)
      ],
      ['hilda', 'robin']
    );
    let hState = createInitialStateFromMap(hrMap, 1);
    hState = {
      ...hState,
      units: hState.units.map((u, i) => (i === 0 ? { ...u, isCoVehicle: 'hilda' } : u))
    };
    hState = chargeEnergy(hState, 0, { hilda: 6 });
    const fcBefore = previewCombatForecast(hState, 'u_1', { x: 1, y: 0 }, { x: 4, y: 0 })!;
    hState = applyCommand(hState, { type: 'ActivatePower', kind: 'scop' }).state;
    expect(getEffectiveUnitRange(hState, hState.units[0]!, { x: 1, y: 0 }).maxRange).toBe(6); // 3 + 1 D2D + 2 SCOP
    const fcAfter = previewCombatForecast(hState, 'u_1', { x: 1, y: 0 }, { x: 4, y: 0 })!;
    expect(fcAfter.minDmg).toBeGreaterThan(fcBefore.maxDmg);

    // Robin COP zero counter in forest
    const robMap = makePowerMap(
      ['H T . h'],
      [
        { type: 'LT', owner: 0, pos: [1, 0], hp: 100 }, // forest
        { type: 'LT', owner: 1, pos: [2, 0], hp: 100 }
      ],
      ['robin', 'hilda']
    );
    let rState = createInitialStateFromMap(robMap, 1);
    rState = {
      ...rState,
      units: rState.units.map((u, i) => (i === 0 ? { ...u, isCoVehicle: 'robin' } : u))
    };
    rState = chargeEnergy(rState, 0, { robin: 6 });
    rState = applyCommand(rState, { type: 'ActivatePower', kind: 'cop' }).state;
    const fcRob = previewCombatForecast(rState, 'u_1', { x: 1, y: 0 }, { x: 2, y: 0 })!;
    expect(fcRob.maxCounter).toBe(0);

    // Seven deterministic dice
    const sevMap = makePowerMap(
      ['H . . h'],
      [
        { type: 'HOV', owner: 0, pos: [1, 0], hp: 100 },
        { type: 'INF', owner: 1, pos: [2, 0], hp: 100 }
      ],
      ['seven', 'claudia']
    );
    let sState = createInitialStateFromMap(sevMap, 12345);
    sState = {
      ...sState,
      units: sState.units.map((u, i) => (i === 0 ? { ...u, isCoVehicle: 'seven' } : u))
    };
    sState = chargeEnergy(sState, 0, { seven: 6 });
    const sRes = applyCommand(sState, { type: 'ActivatePower', kind: 'cop' });
    const ev = sRes.events.find((e) => e.type === 'PowerActivated');
    expect(ev?.type === 'PowerActivated' && ev.sevenRoll).toBeGreaterThanOrEqual(1);
    expect(ev?.type === 'PowerActivated' && ev.sevenRoll).toBeLessThanOrEqual(6);

    // Cinder smog + Cog ready build & factory LT + Zero move penalty + AI pick
    const cogZeroMap = makePowerMap(
      ['H F . . h'],
      [
        { type: 'SUP', owner: 0, pos: [2, 0], hp: 100 }, // Cog
        { type: 'WLK', owner: 1, pos: [3, 0], hp: 100 }, // Zero
        { type: 'INF', owner: 1, pos: [4, 0], hp: 100 }
      ],
      ['cog', 'cinder'],
      ['zero', 'cinder']
    );
    let czState = createInitialStateFromMap(cogZeroMap, 1);
    czState = {
      ...czState,
      units: czState.units.map((u, i) =>
        i === 0 ? { ...u, isCoVehicle: 'cog' } : i === 1 ? { ...u, isCoVehicle: 'zero' } : u
      )
    };
    czState = chargeEnergy(czState, 0, { cog: 7 });
    // AI should immediately choose ActivatePower('scop') for Cog!
    expect(pickNextAiCommand(czState, 0)).toEqual({ type: 'ActivatePower', kind: 'scop' });
    const czScop = applyCommand(czState, { type: 'ActivatePower', kind: 'scop' });
    const spawnedLt = czScop.state.units.find((u) => u.pos.x === 1 && u.pos.y === 0 && u.type === 'LT')!;
    expect(spawnedLt.hp).toBe(70);
    expect(spawnedLt.acted).toBe(false);

    // Zero SCOP reduces enemy moves by 2 for 1 turn
    let zState = applyCommand(czState, { type: 'EndTurn' }).state;
    zState = chargeEnergy(zState, 1, { zero: 8 });
    zState = applyCommand(zState, { type: 'ActivatePower', kind: 'scop' }).state;
    zState = applyCommand(zState, { type: 'EndTurn' }).state; // P0 turn starts with movePenaltyTurns=1
    expect(getEffectiveUnitMove(zState, zState.units[0]!)).toBe(4); // Cog SUP 6 - 2 = 4
    // After P0 ends turn, penalty expires back to normal
    zState = applyCommand(zState, { type: 'EndTurn' }).state;
    zState = applyCommand(zState, { type: 'EndTurn' }).state;
    expect(getEffectiveUnitMove(zState, zState.units[0]!)).toBe(6);

    // Verify getReachableTiles respects Zero move penalty
    expect(getReachableTiles(zState, 'u_1').has(coordKey({ x: 4, y: 0 }))).toBe(false);
  });

  it('implements Ariel COP (+2,000G, 10~29 luck), SCOP (+1 move, 20~49 luck), and piercing Zero D2D suppression', () => {
    const arielMap = makePowerMap(
      ['H . . . . h', '. . . . . .'],
      [
        { type: 'LT', owner: 0, pos: [1, 0], hp: 100 }, // Ariel CO vehicle (u_1)
        { type: 'LT', owner: 0, pos: [3, 0], hp: 100 }, // Allied LT (u_2)
        { type: 'WLK', owner: 1, pos: [4, 0], hp: 100 } // Zero CO vehicle (u_3)
      ],
      ['ariel', 'blaze'],
      ['zero', 'cog'],
      [1000, 1000]
    );
    let state = createInitialStateFromMap(arielMap, 20261130);
    state = {
      ...state,
      units: state.units.map((u, idx) =>
        idx === 0 ? { ...u, isCoVehicle: 'ariel' } : idx === 2 ? { ...u, isCoVehicle: 'zero' } : u
      )
    };

    // Baseline vs Zero D2D: Ariel's passive D2D & vehicle aura luck is clamped to [0, 0]
    // LT vs WLK (isCoVehicle -> 110 def, Zero D2D -12 def -> 98 def), LT plain 1★ (200 - 98 - 10 = 92%): base=20, luck=0 -> 18
    const fcBaseVsZero = previewCombatForecast(state, 'u_2', { x: 3, y: 0 }, { x: 4, y: 0 })!;
    expect(fcBaseVsZero.minDmg).toBe(Math.floor(20 * 1.0 * 0.92));
    expect(fcBaseVsZero.maxDmg).toBe(Math.floor(20 * 1.0 * 0.92));

    // Ariel COP (3★): +2,000G immediate funds (1000 initial + 1000 Turn1 HQ income + 2000 COP = 4000) + luck [10, 29] pierces Zero D2D + global +10% atk!
    state = chargeEnergy(state, 0, { ariel: 6 });
    const afterCop = applyCommand(state, { type: 'ActivatePower', kind: 'cop' }).state;
    expect(afterCop.players[0]!.funds).toBe(4000);
    const fcCopVsZero = previewCombatForecast(afterCop, 'u_2', { x: 3, y: 0 }, { x: 4, y: 0 })!;
    expect(fcCopVsZero.minDmg).toBe(Math.floor((20 * 1.1 + 10) * 0.92));
    expect(fcCopVsZero.maxDmg).toBe(Math.floor((20 * 1.1 + 29) * 0.92));

    // Ariel SCOP (6★): +1 move + luck [20, 49] pierces Zero D2D
    const afterScop = applyCommand(state, { type: 'ActivatePower', kind: 'scop' }).state;
    expect(getEffectiveUnitMove(afterScop, afterScop.units[1]!)).toBe(7); // LT 6 + 1
    const fcScopVsZero = previewCombatForecast(afterScop, 'u_2', { x: 3, y: 0 }, { x: 4, y: 0 })!;
    expect(fcScopVsZero.minDmg).toBe(Math.floor((20 * 1.1 + 20) * 0.92));
    expect(fcScopVsZero.maxDmg).toBe(Math.floor((20 * 1.1 + 49) * 0.92));
  });
});

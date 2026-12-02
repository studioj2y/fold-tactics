import { describe, expect, it } from 'vitest';
import { pickNextAiCommand } from '../../src/ai';
import {
  applyCommand,
  canSwapCoNow,
  coordKey,
  createInitialStateFromMap,
  getActiveD2dCo,
  getAvailableUnitActions,
  getBoardAuraHexes,
  getEffectiveCaptureDelta,
  getEffectiveDailyFuelCost,
  getEffectiveUnitBuildCost,
  getEffectiveUnitRange,
  getPlayerCoHangarStatuses,
  getReachableTiles,
  getTagSynergyInfo,
  previewCombatForecast
} from '../../src/core';
import type { CoId, GameState, MapSpec } from '../../src/core/types';
import { CO_DEFS } from '../../src/data/cos';

function makeCoMap(
  rows: readonly string[],
  units: MapSpec['units'] = [],
  p0Cos: readonly CoId[] = ['blaze', 'dolly'],
  p1Cos: readonly CoId[] = ['cinder', 'cog'],
  funds: readonly [number, number] = [20000, 20000]
): MapSpec {
  const height = rows.length;
  const width = rows[0]?.trim().split(/\s+/).length ?? 0;
  return {
    id: 'co_test_map',
    name: 'CO Test Map',
    mode: 'skirmish',
    size: [width, height],
    rows,
    players: [
      { faction: CO_DEFS[p0Cos[0]!].faction, cos: [...p0Cos], funds: funds[0] },
      { faction: CO_DEFS[p1Cos[0]!].faction, cos: [...p1Cos], funds: funds[1] }
    ],
    units
  };
}

function advanceTurns(state: GameState, turns: number): GameState {
  let cur = state;
  for (let i = 0; i < turns; i++) {
    cur = applyCommand(cur, { type: 'EndTurn' }).state;
  }
  return cur;
}

function withCoVehicleOnUnit(
  state: GameState,
  unitIndex: number,
  coId: CoId
): GameState {
  return {
    ...state,
    units: state.units.map((u, idx) =>
      idx === unitIndex
        ? { ...u, type: CO_DEFS[coId].vehicleBenchmark, isCoVehicle: coId }
        : u
    )
  };
}

describe('M2-A Commander Hangar Sortie, Swap, Energy & 11-CO Rules', () => {
  it('enforces Day 3 / Day 5 free HQ sortie schedule, acted=true, and forbids Capture/Join/Load', () => {
    const map = makeCoMap(
      ['H F . . . h', '. . . . . .'],
      [{ type: 'SUP', owner: 0, pos: [2, 0], hp: 100 }],
      ['blaze', 'dolly']
    );
    let state = createInitialStateFromMap(map, 1);

    // Day 1-2: both CO slots locked until Day 3
    expect(getPlayerCoHangarStatuses(state, 0).every((s) => s.status === 'locked' && s.unlockDay === 3)).toBe(true);
    expect(() => applyCommand(state, { type: 'DeployCo', coId: 'blaze' })).toThrow();

    // Advance to Day 3 Player 0 -> 1st free sortie unlocked
    state = advanceTurns(state, 4);
    expect(state.day).toBe(3);
    expect(state.activePlayer).toBe(0);
    const d3Statuses = getPlayerCoHangarStatuses(state, 0);
    expect(d3Statuses.every((s) => s.status === 'ready' && s.cost === 0 && s.canDeploy)).toBe(true);

    // Pre-action SwapCo unlocks dolly to primary before acting, then dolly deploys free at HQ
    state = applyCommand(state, { type: 'SwapCo' }).state;
    expect(state.players[0]!.primaryCo).toBe('dolly');
    expect(canSwapCoNow(state, 0)).toBe(false);
    expect(() => applyCommand(state, { type: 'SwapCo' })).toThrow();

    const fundsBeforeDeploy = state.players[0]!.funds;
    const deployRes = applyCommand(state, { type: 'DeployCo', coId: 'dolly' });
    state = deployRes.state;
    expect(deployRes.events.some((e) => e.type === 'CoDeployed' && e.coId === 'dolly' && e.cost === 0)).toBe(true);
    expect(state.players[0]!.funds).toBe(fundsBeforeDeploy);
    const dollyUnit = state.units.find((u) => u.isCoVehicle === 'dolly')!;
    expect(dollyUnit.type).toBe('HOV');
    expect(dollyUnit.acted).toBe(true);
    expect(getActiveD2dCo(state, 0)).toBe('dolly');

    // Day 4: 2nd free sortie is still locked until Day 5
    state = advanceTurns(state, 2);
    expect(state.day).toBe(4);
    const d4Blaze = getPlayerCoHangarStatuses(state, 0).find((s) => s.coId === 'blaze')!;
    expect(d4Blaze.status).toBe('locked');
    expect(d4Blaze.unlockDay).toBe(5);

    // CO vehicle cannot Join or Load
    const d4Reach = getReachableTiles(state, dollyUnit.id);
    expect(d4Reach.has('2,0')).toBe(false); // cannot stop to Load into SUP at (2,0)
    const actions = getAvailableUnitActions(state, dollyUnit.id, [dollyUnit.pos]);
    expect(actions.canCapture).toBe(false);
    expect(actions.joinTargetId).toBeNull();
    expect(actions.loadTransportId).toBeNull();

    // Advance to Day 5 -> 2nd free sortie unlocks (need empty HQ, move dolly off HQ first or verify hq_occupied!)
    state = advanceTurns(state, 2);
    expect(state.day).toBe(5);
    expect(getPlayerCoHangarStatuses(state, 0).find((s) => s.coId === 'blaze')!.status).toBe('hq_occupied');
    state = applyCommand(state, { type: 'Wait', unitId: dollyUnit.id, path: [dollyUnit.pos, { x: 0, y: 1 }] }).state;
    // Swapping after Wait must fail
    expect(() => applyCommand(state, { type: 'SwapCo' })).toThrow();
    expect(getPlayerCoHangarStatuses(state, 0).find((s) => s.coId === 'blaze')!.status).toBe('ready');
    state = applyCommand(state, { type: 'DeployCo', coId: 'blaze' }).state;
    expect(state.units.find((u) => u.isCoVehicle === 'blaze')?.type).toBe('WLK');
  });

  it('tracks combat energy (13,000G CO vehicle value), halves energy & auto-promotes on Primary CO death, and enforces 2-day rebuild cooldown & 8k->12k->16k escalation', () => {
    const map = makeCoMap(
      ['H . . . . h', '. . . . . .'],
      [
        { type: 'WLK', owner: 0, pos: [2, 0], hp: 100 }, // will become Blaze CO
        { type: 'LEV', owner: 1, pos: [3, 0], hp: 100 },
        { type: 'INF', owner: 0, pos: [0, 1], hp: 100 } // keeps P0 from routing when Blaze falls while leaving HQ empty
      ],
      ['blaze', 'claudia']
    );
    let state = createInitialStateFromMap(map, 1);
    state = {
      ...state,
      day: 3,
      activePlayer: 1,
      players: state.players.map((p, idx) =>
        idx === 0
          ? {
              ...p,
              energy: { ...p.energy, blaze: 4, claudia: 1 },
              coDeployedOnce: { ...p.coDeployedOnce, blaze: true },
              freeSortiesUsed: 1
            }
          : p
      ),
      units: state.units.map((u, idx) => (idx === 0 ? { ...u, isCoVehicle: 'blaze' } : u))
    };

    // P1 LEV (25,000G) vs P0 Blaze WLK (13,000G value, +10% CO def): P1 destroys P0 Blaze vehicle
    const res = applyCommand(state, {
      type: 'Attack',
      unitId: state.units[1]!.id,
      path: [state.units[1]!.pos],
      target: { x: 2, y: 0 }
    });
    state = res.state;

    // P0 Blaze had 4.0★ + gained 100/100 * 13000/9000 = 1.4444★ -> 5.4444★, then HALVED on death!
    const p0 = state.players[0]!;
    expect(p0.energy.blaze).toBeCloseTo(2.7222, 3);
    expect(p0.primaryCo).toBe('claudia');
    expect(p0.secondaryCo).toBe('blaze');
    expect(res.events.some((e) => e.type === 'CoSwapped' && e.reason === 'primary_destroyed')).toBe(true);
    expect(p0.coCooldownUntilDay.blaze).toBe(5);
    expect(p0.coRebuilds.blaze).toBe(1);

    // Advance to P0 Day 4 (cooldown still blocks rebuild, unlocks Day 5 at 8,000G for 1st rebuild)
    state = advanceTurns(state, 1);
    expect(state.day).toBe(4);
    expect(state.activePlayer).toBe(0);
    const d4Blaze = getPlayerCoHangarStatuses(state, 0).find((s) => s.coId === 'blaze')!;
    expect(d4Blaze.status).toBe('cooldown');
    expect(d4Blaze.unlockDay).toBe(5);
    expect(d4Blaze.cost).toBe(8000);

    // Day 5 unlocks 1st rebuild at 8,000G, subsequent deaths escalate to 12,000G -> 16,000G
    state = advanceTurns(state, 2);
    expect(state.day).toBe(5);
    const d5Blaze = getPlayerCoHangarStatuses(state, 0).find((s) => s.coId === 'blaze')!;
    const fundsBeforeRebuild = state.players[0]!.funds;
    expect(d5Blaze.status).toBe('ready');
    expect(d5Blaze.cost).toBe(8000);
    state = applyCommand(state, { type: 'DeployCo', coId: 'blaze' }).state;
    expect(state.players[0]!.funds).toBe(fundsBeforeRebuild - 8000);
    expect(
      getPlayerCoHangarStatuses(
        {
          ...state,
          day: 9,
          units: state.units.filter((u) => u.isCoVehicle !== 'blaze'),
          players: state.players.map((p, i) =>
            i === 0 ? { ...p, coRebuilds: { ...p.coRebuilds, blaze: 2 } } : p
          )
        },
        0
      ).find((s) => s.coId === 'blaze')!.cost
    ).toBe(12000);
    expect(
      getPlayerCoHangarStatuses(
        {
          ...state,
          day: 9,
          units: state.units.filter((u) => u.isCoVehicle !== 'blaze'),
          players: state.players.map((p, i) =>
            i === 0 ? { ...p, coRebuilds: { ...p.coRebuilds, blaze: 4 } } : p
          )
        },
        0
      ).find((s) => s.coId === 'blaze')!.cost
    ).toBe(16000);
  });

  it('activates Blaze knockback + wall slam + min 80 counter floor & indirect penalty ONLY when Blaze CO vehicle is alive', () => {
    const map = makeCoMap(
      ['H . . . . h', '. . . . . .'],
      [
        { type: 'WLK', owner: 0, pos: [1, 0], hp: 100 },
        { type: 'INF', owner: 1, pos: [2, 0], hp: 100 }, // push target to (3,0) empty
        { type: 'HOW', owner: 0, pos: [0, 1], hp: 100 }
      ],
      ['blaze', 'noah']
    );
    const base = createInitialStateFromMap(map, 1);
    const withoutCo = base;
    const withCo = withCoVehicleOnUnit(base, 0, 'blaze');

    // HOW maxRange: 3 normally, reduced to 2 while Blaze D2D is active!
    expect(getEffectiveUnitRange(withoutCo, withoutCo.units[2]!, { x: 0, y: 1 }).maxRange).toBe(3);
    expect(getEffectiveUnitRange(withCo, withCo.units[2]!, { x: 0, y: 1 }).maxRange).toBe(2);

    // Push test against surviving WLK (WLK vs WLK base 55 -> survives punch and gets pushed!)
    const pushMap = makeCoMap(
      ['H . . . ^ h'],
      [
        { type: 'WLK', owner: 0, pos: [1, 0], hp: 100 },
        { type: 'WLK', owner: 1, pos: [2, 0], hp: 100 },
        { type: 'INF', owner: 1, pos: [4, 0], hp: 100 }
      ],
      ['blaze', 'noah']
    );
    let pushState = withCoVehicleOnUnit(createInitialStateFromMap(pushMap, 1), 0, 'blaze');
    // Attack pushes enemy WLK from (2,0) -> (3,0)
    const pushRes = applyCommand(pushState, {
      type: 'Attack',
      unitId: pushState.units[0]!.id,
      path: [{ x: 1, y: 0 }],
      target: { x: 2, y: 0 }
    });
    expect(pushRes.events.some((e) => e.type === 'UnitPushed' && e.to.x === 3 && e.to.y === 0)).toBe(true);
    expect(pushRes.state.units.find((u) => u.owner === 1 && u.type === 'WLK')?.pos).toEqual({ x: 3, y: 0 });

    // Now WLK at (3,0) has mountain (impassable to WALK!) behind at (4,0); restore target HP to 100 so it survives initial strike to trigger +15 wall slam!
    const slamSetup: GameState = {
      ...pushRes.state,
      units: pushRes.state.units.map((u) =>
        u.owner === 1 && u.type === 'WLK' ? { ...u, hp: 100 } : { ...u, acted: false }
      )
    };
    const slamForecast = previewCombatForecast(slamSetup, slamSetup.units[0]!.id, { x: 2, y: 0 }, { x: 3, y: 0 });
    expect(slamForecast).not.toBeNull();
    const slamRes = applyCommand(
      slamSetup,
      {
        type: 'Attack',
        unitId: slamSetup.units[0]!.id,
        path: [{ x: 1, y: 0 }, { x: 2, y: 0 }],
        target: { x: 3, y: 0 }
      }
    );
    expect(slamRes.events.some((e) => e.type === 'CoKnockbackSlam' && e.bonusDamage > 0)).toBe(true);

    // Blaze min 80 HP counterattack floor: low-HP (20 HP) Blaze LT attacked by INF counters at >= 80 HP!
    const counterMap = makeCoMap(
      ['H . . . h', '. . . . .'],
      [
        { type: 'INF', owner: 0, pos: [1, 0], hp: 100 },
        { type: 'WLK', owner: 1, pos: [3, 1], hp: 100 }, // Blaze CO vehicle alive on board
        { type: 'LT', owner: 1, pos: [2, 0], hp: 20 }
      ],
      ['noah', 'celine'],
      ['blaze', 'dolly']
    );
    const baseCounterState = createInitialStateFromMap(counterMap, 1);
    const p1BlazeState: GameState = {
      ...baseCounterState,
      units: baseCounterState.units.map((u, i) =>
        i === 1 ? { ...u, isCoVehicle: 'blaze' as const } : u
      )
    };
    const fBlaze = previewCombatForecast(p1BlazeState, p1BlazeState.units[0]!.id, { x: 1, y: 0 }, { x: 2, y: 0 })!;
    const fPlain = previewCombatForecast(baseCounterState, baseCounterState.units[0]!.id, { x: 1, y: 0 }, { x: 2, y: 0 })!;
    expect(fBlaze.minCounter).toBeGreaterThan(fPlain.maxCounter * 2);
  });

  it('implements Dolly mountain climb + seam x2, Celine air fuel 0, Noah FLK 60 cap + 3-hex storm aura', () => {
    // Dolly mountain climb + pipe_seam 2x
    const dollyMap = makeCoMap(
      ['H ^ S . h'],
      [
        { type: 'HOV', owner: 0, pos: [0, 0], hp: 100 },
        { type: 'LT', owner: 0, pos: [0, 0], hp: 100 }
      ],
      ['dolly', 'noah']
    );
    let dState = createInitialStateFromMap(dollyMap, 1);
    dState = {
      ...dState,
      units: [
        { ...dState.units[0]!, pos: { x: 0, y: 0 }, isCoVehicle: 'dolly' as const },
        { ...dState.units[1]!, pos: { x: 0, y: 0 } }
      ].map((u, i) => (i === 1 ? { ...u, pos: { x: 0, y: 0 } } : { ...u, pos: { x: 3, y: 0 } }))
    };
    expect(getReachableTiles(dState, dState.units[1]!.id).has('1,0')).toBe(true); // LT enters mountain!
    const seamFcDolly = previewCombatForecast(dState, dState.units[0]!.id, { x: 3, y: 0 }, { x: 2, y: 0 })!;
    expect(seamFcDolly.minDmg).toBe(33); // HOV vs LEV base 15 * 2 = 30, Dolly +10% CO atk = 33 (plain vs non-CO 15)

    // Celine 0 daily air fuel + move 7
    const celineMap = makeCoMap(
      ['H . . . . . . . h'],
      [
        { type: 'GUN', owner: 0, pos: [1, 0], hp: 100 },
        { type: 'GUN', owner: 0, pos: [2, 0], hp: 100 }
      ],
      ['celine', 'noah']
    );
    const celState = withCoVehicleOnUnit(createInitialStateFromMap(celineMap, 1), 0, 'celine');
    expect(getReachableTiles(celState, celState.units[0]!.id).has('8,0')).toBe(true);
    expect(getEffectiveDailyFuelCost(celState, celState.units[1]!)).toBe(0);

    // Noah FLK 60 base cap + 3-hex aura (+15% atk/def & enemy indirect -1 range)
    const noahMap = makeCoMap(
      ['H . . . . . h'],
      [
        { type: 'FLK', owner: 0, pos: [1, 0], hp: 100 },
        { type: 'GUN', owner: 1, pos: [2, 0], hp: 100 },
        { type: 'HOW', owner: 0, pos: [4, 0], hp: 100 }
      ],
      ['blaze', 'noah']
    );
    const noahPlain = createInitialStateFromMap(noahMap, 1);
    const noahWithCo = withCoVehicleOnUnit(noahPlain, 1, 'noah');
    const fcNormalGun = previewCombatForecast(noahPlain, noahPlain.units[0]!.id, { x: 1, y: 0 }, { x: 2, y: 0 })!;
    const fcNoahCo = previewCombatForecast(noahWithCo, noahWithCo.units[0]!.id, { x: 1, y: 0 }, { x: 2, y: 0 })!;
    expect(fcNormalGun.minDmg).toBe(100);
    expect(fcNoahCo.maxDmg).toBeLessThan(70); // 60 base vs +25% def (10 CO + 15 aura)
    expect(getEffectiveUnitRange(noahWithCo, noahWithCo.units[2]!, { x: 4, y: 0 }).maxRange).toBe(2);
    expect(getBoardAuraHexes(noahWithCo).some((h) => h.coId === 'noah')).toBe(true);
  });

  it('implements Claudia discount/insurance/heal, Seven luck/crit, Hilda point-blank/range+1, Robin ZOC/forest, Cinder/Cog/Zero', () => {
    // Claudia -15% cost + 20% refund + turn-start heal
    const claudiaMap = makeCoMap(
      ['H F . . . h'],
      [
        { type: 'LT', owner: 0, pos: [2, 0], hp: 100 },
        { type: 'LT', owner: 0, pos: [3, 0], hp: 80 },
        { type: 'LEV', owner: 1, pos: [4, 0], hp: 100 }
      ],
      ['claudia', 'zero'],
      ['zero', 'cinder'],
      [10000, 10000]
    );
    let claudiaState = withCoVehicleOnUnit(createInitialStateFromMap(claudiaMap, 1), 0, 'claudia');
    expect(getEffectiveUnitBuildCost(claudiaState, 0, 'LT')).toBe(5950); // 7000 * 0.85

    // Turn cycle heals adjacent LT from 80 -> 90 HP
    claudiaState = advanceTurns(claudiaState, 2);
    expect(claudiaState.units.find((u) => u.id === 'u_2')?.hp).toBe(90);

    // When P1 Zero destroys P0 non-CO LT at (3,0), P0 receives 20% = 1400G refund
    claudiaState = { ...claudiaState, activePlayer: 1 };
    const fundsBefore = claudiaState.players[0]!.funds;
    const deathRes = applyCommand(claudiaState, {
      type: 'Attack',
      unitId: 'u_3',
      path: [{ x: 4, y: 0 }],
      target: { x: 3, y: 0 }
    });
    expect(deathRes.events.some((e) => e.type === 'InsuranceRefunded' && e.amount === 1400)).toBe(true);
    expect(deathRes.state.players[0]!.funds).toBe(fundsBefore + 1400);

    // Seven [-8, 18] luck & +25% 777 crit; Zero opponent luck=0 / own luck=9
    const sevenMap = makeCoMap(
      ['H . . . h'],
      [
        { type: 'HOV', owner: 0, pos: [1, 0], hp: 100 },
        { type: 'WLK', owner: 1, pos: [2, 0], hp: 100 }
      ],
      ['seven', 'blaze']
    );
    const sevenState = withCoVehicleOnUnit(createInitialStateFromMap(sevenMap, 1), 0, 'seven');
    const fcSeven = previewCombatForecast(sevenState, 'u_1', { x: 1, y: 0 }, { x: 2, y: 0 })!;
    expect(fcSeven.maxDmg - fcSeven.minDmg).toBeGreaterThanOrEqual(30); // -8..+18 luck + 25% 777 crit

    const vsZeroState: GameState = {
      ...sevenState,
      players: sevenState.players.map((p, i) => (i === 1 ? { ...p, primaryCo: 'zero' } : p)),
      units: sevenState.units.map((u, i) => (i === 1 ? { ...u, type: 'WLK', isCoVehicle: 'zero' } : u))
    };
    const fcSevenVsZero = previewCombatForecast(vsZeroState, 'u_1', { x: 1, y: 0 }, { x: 2, y: 0 })!;
    expect(fcSevenVsZero.minDmg).toBe(fcSevenVsZero.maxDmg); // Zero forces attacker luck=0

    // Hilda HOW vehicle minRange=1 & D2D indirect maxRange+1
    const hildaMap = makeCoMap(
      ['H . . . . . h'],
      [
        { type: 'HOW', owner: 0, pos: [1, 0], hp: 100 },
        { type: 'INF', owner: 1, pos: [2, 0], hp: 100 },
        { type: 'HOW', owner: 0, pos: [0, 0], hp: 100 }
      ],
      ['hilda', 'noah']
    );
    const hildaState = withCoVehicleOnUnit(createInitialStateFromMap(hildaMap, 1), 0, 'hilda');
    expect(previewCombatForecast(hildaState, 'u_1', { x: 1, y: 0 }, { x: 2, y: 0 })).not.toBeNull();
    expect(getEffectiveUnitRange(hildaState, hildaState.units[2]!, { x: 0, y: 0 }).maxRange).toBe(4);

    // Robin army ignores enemy Hard ZOC + forest evasion -30% counter
    const robinMap = makeCoMap(
      ['H = T = = = h', '. . . . . . .'],
      [
        { type: 'LT', owner: 0, pos: [0, 0], hp: 100 }, // Robin CO vehicle
        { type: 'SCT', owner: 0, pos: [1, 0], hp: 100 }, // walks past enemy ZOC!
        { type: 'LT', owner: 1, pos: [3, 1], hp: 100 } // exerts ZOC on (3,0), (4,0), (2,1), (4,1)
      ],
      ['robin', 'noah']
    );
    const robinState = withCoVehicleOnUnit(createInitialStateFromMap(robinMap, 1), 0, 'robin');
    expect(getReachableTiles(robinState, 'u_2').has(coordKey({ x: 5, y: 0 }))).toBe(true);

    // Cog +10% build cost & 3-step factory repair
    const cogMap = makeCoMap(
      ['H F . . h'],
      [
        { type: 'SUP', owner: 0, pos: [2, 0], hp: 100 },
        { type: 'INF', owner: 0, pos: [1, 0], hp: 60 }
      ],
      ['cog', 'cinder']
    );
    let cogState = withCoVehicleOnUnit(createInitialStateFromMap(cogMap, 1), 0, 'cog');
    expect(getEffectiveUnitBuildCost(cogState, 0, 'LT')).toBe(7700);
    cogState = advanceTurns(cogState, 2);
    // Factory repaired 3 steps (+30 HP) + Cog adjacent +10 HP = 100 HP!
    expect(cogState.units.find((u) => u.id === 'u_2')?.hp).toBe(100);
  });

  it('dionysus_v1 AI automatically deploys ready CO vehicles from empty HQ starting Day 3', () => {
    const map = makeCoMap(
      ['H F . . . f h'],
      [
        { type: 'INF', owner: 0, pos: [2, 0], hp: 100 }
      ],
      ['blaze', 'dolly'],
      ['noah', 'celine']
    );
    let state = createInitialStateFromMap(map, 1);
    state = advanceTurns(state, 5); // Day 3 Player 1
    expect(state.day).toBe(3);
    expect(state.activePlayer).toBe(1);
    const aiCmd = pickNextAiCommand(state, 1);
    expect(aiCmd).toEqual({ type: 'DeployCo', coId: 'noah' });
  });

  it('implements Ariel adjacent turn-start resupply (no HP heal), luck floor +5, D2D 0~19 luck, and +20% capture speed', () => {
    const map = makeCoMap(
      ['H . @ . . h'],
      [
        { type: 'LT', owner: 0, pos: [1, 0], hp: 100 }, // Ariel CO vehicle
        { type: 'LT', owner: 0, pos: [2, 0], hp: 60 }, // adjacent ally on neutral city
        { type: 'INF', owner: 0, pos: [2, 0], hp: 90 }, // wait: move INF to [0,0] or [3,0] - let's use separate tile
      ],
      ['ariel', 'blaze'],
      ['cinder', 'cog']
    );
    // Build clean non-overlapping unit placements
    const cleanMap = makeCoMap(
      ['H . . @ . h', '. . . . . .'],
      [
        { type: 'LT', owner: 0, pos: [1, 0], hp: 100 }, // Ariel CO vehicle (u_1)
        { type: 'LT', owner: 0, pos: [2, 0], hp: 60 }, // adjacent LT low fuel/ammo (u_2)
        { type: 'INF', owner: 0, pos: [3, 0], hp: 90 }, // 9 HP INF on neutral city (u_3)
        { type: 'LT', owner: 1, pos: [4, 0], hp: 100 } // enemy LT (u_4)
      ],
      ['ariel', 'blaze'],
      ['cinder', 'cog']
    );
    void map;
    let state = withCoVehicleOnUnit(createInitialStateFromMap(cleanMap, 1), 0, 'ariel');
    expect(getTagSynergyInfo('ariel', 'blaze')).toEqual({
      name: '白羽炽拳',
      stars: 4,
      bonusPct: 20
    });
    const expandedSynergyChecks: ReadonlyArray<readonly [CoId, CoId, string, number, number]> = [
      ['ariel', 'zero', '命运对弈', 4, 20],
      ['ariel', 'claudia', '金章密令', 3, 15],
      ['ariel', 'celine', '白羽苍穹', 3, 15],
      ['ariel', 'hilda', '精密弹道', 3, 15],
      ['celine', 'hilda', '鹰眼炮幕', 3, 15],
      ['claudia', 'dolly', '重工契约', 3, 15],
      ['blaze', 'seven', '豪赌铁拳', 3, 15],
      ['hilda', 'noah', '雷鸣炮火', 3, 15],
      ['robin', 'seven', '奇袭轮盘', 3, 15],
      ['cinder', 'zero', '终局黑幕', 5, 30],
      ['cog', 'zero', '机械神谕', 5, 30]
    ];
    for (const [a, b, name, stars, bonusPct] of expandedSynergyChecks) {
      expect(getTagSynergyInfo(a, b)).toEqual({ name, stars, bonusPct });
      expect(getTagSynergyInfo(b, a)).toEqual({ name, stars, bonusPct });
    }

    // Deplete u_2 fuel/ammo to verify Ariel resupply without HP healing
    state = {
      ...state,
      units: state.units.map((u) => (u.id === 'u_2' ? { ...u, fuel: 12, ammo: 1 } : u))
    };

    // Adjacent ally forecast reflects Ariel luck floor >= 5 and D2D max 19:
    // Base LT vs LT = 55, plain 1★ (90%) -> min=(55+5)*0.6*0.9=32, max=(55+19)*0.6*0.9=39
    const fc = previewCombatForecast(state, 'u_2', { x: 3, y: 0 }, { x: 4, y: 0 });
    expect(fc).not.toBeNull();
    // Note: u_2 moves to (3,0) which is dist 2 from Ariel at (1,0), whereas u_1 attacking from (3,0) or u_2 from (2,0) has dist<=1!
    // Check Ariel vehicle self attacking from (2,0) or adjacent ally from (2,0) against city/enemy:
    const fcDist1 = previewCombatForecast(
      {
        ...state,
        units: state.units.map((u) => (u.id === 'u_4' ? { ...u, pos: { x: 3, y: 0 } } : u.id === 'u_3' ? { ...u, pos: { x: 3, y: 1 } } : u))
      },
      'u_2',
      { x: 2, y: 0 },
      { x: 3, y: 0 }
    )!;
    // u_2 at (2,0) is dist 1 from Ariel at (1,0) -> luckMin=5, luckMax=19; defender u_4 on @ city (3★ -> def 0.7)
    expect(fcDist1.minDmg).toBe(Math.floor((55 * 1.0 + 5) * 0.6 * 0.7));
    expect(fcDist1.maxDmg).toBe(Math.floor((55 * 1.0 + 19) * 0.6 * 0.7));

    // INF capture speed +20% (90 HP -> visual 9 -> floor(9 * 1.2) = 10 -> 2 turns to capture 20)
    const inf = state.units.find((u) => u.id === 'u_3')!;
    expect(getEffectiveCaptureDelta(state, inf)).toBe(10);
    const cap1 = applyCommand(state, {
      type: 'Capture',
      unitId: 'u_3',
      path: [{ x: 3, y: 0 }]
    }).state;
    expect(cap1.tiles[0]![3]!.captureProgress).toBe(10);
    expect(cap1.tiles[0]![3]!.owner).toBeNull();

    // Advance full round -> Turn-start settlement refills u_2 fuel & ammo, does NOT heal HP (stays 60)
    const nextRound = advanceTurns(cap1, 2);
    const refreshedLt = nextRound.units.find((u) => u.id === 'u_2')!;
    expect(refreshedLt.fuel).toBe(70);
    expect(refreshedLt.ammo).toBe(9);
    expect(refreshedLt.hp).toBe(60);

    // Second capture finishes neutral city (10 + 10 >= 20)
    const cap2 = applyCommand(nextRound, {
      type: 'Capture',
      unitId: 'u_3',
      path: [{ x: 3, y: 0 }]
    }).state;
    expect(cap2.tiles[0]![3]!.owner).toBe(0);
    expect(cap2.tiles[0]![3]!.captureProgress).toBe(0);
  });
});

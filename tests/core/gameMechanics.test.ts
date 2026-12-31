import { describe, expect, it } from 'vitest';
import {
  applyCommand,
  CLOSING_FRONTLINE_EROSION_HP,
  CLOSING_FRONTLINE_MIN_HP,
  computeClosingFrontline,
  computeMatchCloseProgress,
  computeUnderdogResolve,
  createInitialStateFromMap,
  resolveTacticalChainReward
} from '../../src/core';
import type { MapSpec } from '../../src/core/types';

function buildMechanicsTestMap(): MapSpec {
  return {
    id: 'test_mechanics_arena',
    name: 'Mechanics Test Arena',
    mode: 'skirmish',
    size: [8, 8],
    fogEnabled: false,
    weather: 'clear',
    tagEnabled: true,
    rows: [
      '. . . . . . . .',
      '. H . C . . . .',
      '. . . . . . . .',
      '. . . . . . . .',
      '. . . . . . . .',
      '. . . . . . . .',
      '. . . . c . h .',
      '. . . . . . . .'
    ],
    players: [
      { faction: 'crimson', cos: ['blaze', 'noah'], funds: 1000 },
      { faction: 'soot', cos: ['zero'], funds: 1000 }
    ],
    units: [
      // P0 units (indices 0, 1, 2)
      { type: 'INF', owner: 0, pos: [3, 1], hp: 100 },
      { type: 'LT', owner: 0, pos: [2, 4], hp: 100 },
      { type: 'LT', owner: 0, pos: [3, 4], hp: 100 },
      // P1 units (indices 3, 4, 5, 6)
      { type: 'LEV', owner: 1, pos: [2, 5], hp: 5 },
      { type: 'INF', owner: 1, pos: [3, 5], hp: 10 },
      { type: 'LT', owner: 1, pos: [2, 2], hp: 100 },
      { type: 'INF', owner: 1, pos: [0, 0], hp: 20 }
    ]
  };
}

describe('Absorbed Game Mechanics (luisMDev/game-mechanics-skill)', () => {
  it('computes transparent Underdog Resolve (#11 The Comeback) without nerfing the leader', () => {
    const spec = buildMechanicsTestMap();
    const state = createInitialStateFromMap(spec, 2026);
    const trailingState = {
      ...state,
      day: 3,
      units: [
        ...state.units.filter((u) => u.owner === 1),
        {
          id: 'p0_solo',
          type: 'INF' as const,
          owner: 0,
          pos: { x: 1, y: 1 },
          hp: 100,
          fuel: 99,
          ammo: null,
          acted: false,
          cargoIds: [],
          loadedInId: null
        },
        {
          id: 'p1_heavy1',
          type: 'LEV' as const,
          owner: 1,
          pos: { x: 6, y: 6 },
          hp: 100,
          fuel: 50,
          ammo: 6,
          acted: false,
          cargoIds: [],
          loadedInId: null
        }
      ]
    };

    const p0Underdog = computeUnderdogResolve(trailingState, 0);
    const p1Leader = computeUnderdogResolve(trailingState, 1);

    expect(p0Underdog.tier).toBe(2);
    expect(p0Underdog.multiplier).toBeCloseTo(1.4, 4);
    expect(p0Underdog.bonusPct).toBe(40);
    // Leader is NEVER nerfed
    expect(p1Leader.tier).toBe(0);
    expect(p1Leader.multiplier).toBe(1);

    // Puzzle mode disables Underdog Resolve to protect deterministic solutions
    const puzzleState = { ...trailingState, mode: 'puzzle' as const };
    expect(computeUnderdogResolve(puzzleState, 0).multiplier).toBe(1);
  });

  it('triggers Tactical Chain (#3 Combo Meter) across same-turn kills and resets on next turn', () => {
    const spec = buildMechanicsTestMap();
    let state = createInitialStateFromMap(spec, 2026, { fixedZeroLuck: true });
    const lt1 = state.units[1]!;
    const lt2 = state.units[2]!;

    // Kill #1: lt1 destroys LEV (15 HP) -> chainCount = 1 (first strike, no chain toast yet)
    const r1 = applyCommand(state, {
      type: 'Attack',
      unitId: lt1.id,
      path: [{ x: 2, y: 4 }],
      target: { x: 2, y: 5 }
    });
    state = r1.state;
    expect(state.players[0]!.turnChainCount).toBe(1);
    expect(r1.events.some((e) => e.type === 'TacticalChainTriggered')).toBe(false);

    // Kill #2: lt2 destroys INF (15 HP) -> chainCount = 2 -> triggers TacticalChainTriggered!
    const r2 = applyCommand(state, {
      type: 'Attack',
      unitId: lt2.id,
      path: [{ x: 3, y: 4 }],
      target: { x: 3, y: 5 }
    });
    state = r2.state;
    expect(state.players[0]!.turnChainCount).toBe(2);
    const chainEv = r2.events.find((e) => e.type === 'TacticalChainTriggered');
    expect(chainEv).toBeDefined();
    if (chainEv?.type === 'TacticalChainTriggered') {
      expect(chainEv.chainCount).toBe(2);
      expect(chainEv.energyBonus).toBeGreaterThan(0);
    }

    // Verify puzzle reward gives 0 energy stars
    expect(resolveTacticalChainReward(3, true).energyStars).toBe(0);
    expect(resolveTacticalChainReward(3, false).energyStars).toBeGreaterThan(0);

    // End both turns -> P0's turnChainCount resets cleanly to 0
    const e1 = applyCommand(state, { type: 'EndTurn' });
    const e2 = applyCommand(e1.state, { type: 'EndTurn' });
    expect(e2.state.players[0]!.turnChainCount).toBe(0);
  });

  it('awards Risk & Reward (#1) bounty when killing heavy unit inside Enemy Danger Zone', () => {
    const spec = buildMechanicsTestMap();
    const state = createInitialStateFromMap(spec, 2026, { fixedZeroLuck: true });
    const fundsBefore = state.players[0]!.funds;
    const lt1 = state.units[1]!;

    // lt1 at (2,4) is inside P1 LT (4,2) Danger Zone; destroying P1 LEV (24,000G) triggers +500G bounty!
    const res = applyCommand(state, {
      type: 'Attack',
      unitId: lt1.id,
      path: [{ x: 2, y: 4 }],
      target: { x: 2, y: 5 }
    });
    const bountyEv = res.events.find((e) => e.type === 'RiskRewardBounty');
    expect(bountyEv).toBeDefined();
    if (bountyEv?.type === 'RiskRewardBounty') {
      expect(bountyEv.kind).toBe('bold_kill');
      expect(bountyEv.bonusFunds).toBe(500);
    }
    expect(res.state.players[0]!.funds).toBe(fundsBefore + 500);
  });

  it('telegraphs Closing Frontline (#12 The Closing Space) 1 day early and applies non-lethal soot erosion', () => {
    const spec = buildMechanicsTestMap();
    const base = createInitialStateFromMap(spec, 2026, { closingFrontline: true });
    const edgeId = base.units[6]!.id;

    // Day 4: 1-day warning before Day 5 shrink
    const day4 = computeClosingFrontline({ ...base, day: 4 });
    expect(day4.enabled).toBe(true);
    expect(day4.activeRingDepth).toBe(0);
    expect(day4.isWarningDay).toBe(true);
    expect(day4.warningCoords.length).toBeGreaterThan(0);

    // Day 5: ring 1 active, outer edge unit erodes by -15 HP floored at 10 HP
    const preDay5 = { ...base, day: 5, activePlayer: 0 };
    const endP0 = applyCommand(preDay5, { type: 'EndTurn' });
    const erodedEv = endP0.events.find((e) => e.type === 'ClosingFrontlineEroded');
    expect(erodedEv).toBeDefined();
    if (erodedEv?.type === 'ClosingFrontlineEroded') {
      expect(erodedEv.affectedUnitIds).toContain(edgeId);
      expect(erodedEv.damage).toBe(CLOSING_FRONTLINE_EROSION_HP);
    }
    const edgeUnit = endP0.state.units.find((u) => u.id === edgeId);
    expect(edgeUnit).toBeDefined();
    expect(edgeUnit!.hp).toBe(CLOSING_FRONTLINE_MIN_HP);

    // Even at Day 99, an 8x8 map preserves at least a 4x4 center arena (maxRingDepth = 2)
    const late = computeClosingFrontline({ ...base, day: 99 });
    expect(late.activeRingDepth).toBe(2);
    expect(late.activeKeySet.has('3,3')).toBe(false);
    expect(late.activeKeySet.has('4,4')).toBe(false);
  });

  it('computes truthful So Close (#13) progress for standard rout and Rail Boss maps', () => {
    const spec = buildMechanicsTestMap();
    const state = createInitialStateFromMap(spec, 2026);
    const midState = {
      ...state,
      stats: state.stats.map((s, idx) =>
        idx === 0 ? { ...s, enemyValueDestroyed: 30000 } : s
      )
    };
    const routClose = computeMatchCloseProgress(midState);
    expect(routClose.percent).toBeGreaterThan(0);
    expect(routClose.percent).toBeLessThanOrEqual(99);

    const bossState = {
      ...state,
      boss: {
        id: 'rail_cannon' as const,
        name: '雷鸣号',
        owner: 1,
        railRow: 3,
        targetStationX: 0,
        turretCooldown: 0,
        telegraphCenter: null,
        parts: [
          { id: 'turret' as const, name: '主炮', hp: 50, maxHp: 100, headX: 4 },
          { id: 'boiler' as const, name: '锅炉', hp: 50, maxHp: 100, headX: 2 },
          { id: 'engine' as const, name: '车头', hp: 50, maxHp: 100, headX: 0 }
        ] as const
      }
    };
    const bossClose = computeMatchCloseProgress(bossState);
    expect(bossClose.percent).toBe(50);
    expect(bossClose.detailZh).toContain('50%');
  });
});

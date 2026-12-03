import { describe, expect, it } from 'vitest';
import { pickNextAiCommand } from '../../src/ai';
import {
  applyCommand,
  coordKey,
  createInitialStateFromMap,
  evaluateMatchScore,
  getBossTelegraphCoords
} from '../../src/core';
import { CAMPAIGN_MAPS, getBuiltinMap } from '../../src/data/maps';

describe('M3-A prologue campaign missions & 300-point scoring', () => {
  it('initializes all prologue and Act-1/2 campaign maps and lets dionysus AI execute legal turns', { timeout: 20000 }, () => {
    expect(CAMPAIGN_MAPS.map((m) => m.campaign?.code)).toEqual([
      '0-1',
      '0-2',
      '0-3',
      '1-1',
      '1-2',
      '1-3',
      '1-4',
      '2-1',
      '2-2',
      '2-3',
      '2-4'
    ]);

    for (const mapSpec of CAMPAIGN_MAPS) {
      let state = createInitialStateFromMap(mapSpec, 20261129);
      expect(state.mode).toBe('campaign');
      expect(state.campaign?.hints?.length ?? 0).toBeGreaterThanOrEqual(2);
      expect(state.campaign?.introScript?.length ?? 0).toBeGreaterThanOrEqual(2);
      expect(state.campaign?.outroScript?.length ?? 0).toBeGreaterThanOrEqual(2);

      // P0 结束回合 -> P1 AI 执行一整回合
      state = applyCommand(state, { type: 'EndTurn' }).state;
      for (let step = 0; step < 32 && state.activePlayer === 1 && state.winner === null; step++) {
        const cmd = pickNextAiCommand(state, 1);
        state = applyCommand(state, cmd).state;
        if (cmd.type === 'EndTurn') break;
      }
      expect(state.winner).toBeNull();
      expect(state.day).toBe(2);
      expect(state.activePlayer).toBe(0);
    }
  });

  it('wins prologue_0_2 with survive_days and S rank once Day 6 completes with P0 HQ & units alive', () => {
    const map02 = getBuiltinMap('prologue_0_2');
    let state = createInitialStateFromMap(map02, 20261129);
    expect(state.campaign?.surviveDays).toBe(6);

    // 推进至 Day 6 的 P1 回合末并结算结束
    for (let i = 0; i < 11; i++) {
      state = applyCommand(state, { type: 'EndTurn' }).state;
      expect(state.winner).toBeNull();
    }
    expect(state.day).toBe(6);
    expect(state.activePlayer).toBe(1);

    const finalRes = applyCommand(state, { type: 'EndTurn' });
    expect(finalRes.state.winner).toBe(0);
    expect(finalRes.state.winReason).toBe('survive_days');
    expect(
      finalRes.events.some((e) => e.type === 'MatchEnded' && e.winner === 0 && e.reason === 'survive_days')
    ).toBe(true);

    const score = evaluateMatchScore(finalRes.state, 0);
    expect(score.speedScore).toBe(100);
    expect(score.powerScore).toBeGreaterThanOrEqual(92);
    expect(score.techniqueScore).toBe(95);
    expect(score.totalScore).toBeGreaterThanOrEqual(280);
    expect(score.rank).toBe('S');
  });

  it('triggers turn_limit defeat on prologue_0_3 when Day 10 ends without P0 victory', () => {
    const map03 = getBuiltinMap('prologue_0_3');
    let state = createInitialStateFromMap(map03, 20261129);
    expect(state.campaign?.turnLimitDays).toBe(10);

    for (let i = 0; i < 19; i++) {
      state = applyCommand(state, { type: 'EndTurn' }).state;
      expect(state.winner).toBeNull();
    }
    expect(state.day).toBe(10);
    expect(state.activePlayer).toBe(1);

    const timedOut = applyCommand(state, { type: 'EndTurn' });
    expect(timedOut.state.winner).toBe(1);
    expect(timedOut.state.winReason).toBe('turn_limit');

    const lossScore = evaluateMatchScore(timedOut.state, 0);
    expect(lossScore.rank).toBe('C');
  });

  it('tallies real combat damage, kills and value ratios in evaluateMatchScore', () => {
    const map01 = getBuiltinMap('prologue_0_1');
    const state = createInitialStateFromMap(map01, 20261129);
    // P0 LT (2,1) 经 (3,1) 开桥头至 (4,1)，P1 LT (6,1) 移动至 (5,1) 对撞交火并检验统计累积
    const lt0 = state.units.find((u) => u.owner === 0 && u.type === 'LT' && u.pos.y === 1)!;
    const afterWait = applyCommand(state, {
      type: 'Wait',
      unitId: lt0.id,
      path: [lt0.pos, { x: 3, y: 1 }, { x: 4, y: 1 }]
    }).state;

    // 手动模拟一回合交火验证战绩字段增长
    const enemyNear = afterWait.units.find((u) => u.owner === 1 && u.type === 'LT')!;
    const p1Turn = applyCommand(afterWait, { type: 'EndTurn' }).state;
    const p1Move = applyCommand(p1Turn, {
      type: 'Attack',
      unitId: enemyNear.id,
      path: [enemyNear.pos, { x: 5, y: 1 }],
      target: { x: 4, y: 1 }
    });
    expect(p1Move.state.stats[1]?.attacksMade).toBe(1);
    expect(p1Move.state.stats[1]?.damageDealtHp).toBeGreaterThan(0);
    expect(p1Move.state.stats[0]?.damageDealtHp).toBeGreaterThan(0);

    const summary = evaluateMatchScore({ ...p1Move.state, winner: 0, winReason: 'rout' }, 0);
    expect(summary.totalScore).toBeLessThanOrEqual(300);
    expect(summary.speedScore).toBe(100);
  });

  it('configures campaign_2_3 finale with Ariel + Blaze vs Zero + Cog and chains to campaign_2_4 Rail Boss', () => {
    const finale = getBuiltinMap('campaign_2_3');
    const state = createInitialStateFromMap(finale, 20261130);
    expect(state.players[0]!.primaryCo).toBe('ariel');
    expect(state.players[0]!.secondaryCo).toBe('blaze');
    expect(state.players[1]!.primaryCo).toBe('zero');
    expect(state.players[1]!.secondaryCo).toBe('cog');
    expect(state.units.some((u) => u.owner === 1 && u.type === 'LEV')).toBe(true);
    expect(state.campaign?.outroScript?.some((l) => l.text.includes('铁道'))).toBe(true);
    expect(state.campaign?.nextMapId).toBe('campaign_2_4');

    const bossMap = getBuiltinMap('campaign_2_4');
    let bossState = createInitialStateFromMap(bossMap, 20261203);
    expect(bossState.boss?.id).toBe('rail_cannon');
    expect(bossState.boss?.railRow).toBe(5);

    // P0 结束回合 -> P1 辛迪加 AI 在锁定预警后，常规单位不得主动停在红圈内
    bossState = applyCommand(bossState, { type: 'EndTurn' }).state;
    const telegraphSet = new Set(getBossTelegraphCoords(bossState).map(coordKey));
    expect(telegraphSet.size).toBeGreaterThanOrEqual(4);
    for (let step = 0; step < 32 && bossState.activePlayer === 1 && bossState.winner === null; step++) {
      const cmd = pickNextAiCommand(bossState, 1);
      bossState = applyCommand(bossState, cmd).state;
      if (cmd.type === 'EndTurn') break;
    }
    expect(bossState.winner).toBeNull();
    expect(
      bossState.units
        .filter((u) => u.owner === 1 && !u.loadedInId)
        .every((u) => !telegraphSet.has(coordKey(u.pos)))
    ).toBe(true);
  });
});

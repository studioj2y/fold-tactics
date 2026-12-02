import { expect, describe, it } from 'vitest';
import { createInitialStateFromMap } from '../../src/core';
import { getBuiltinMap } from '../../src/data/maps';
import { computeCameraDistance } from '../../src/render/SceneRenderer';
import {
  AI_NARROW_FOLLOW_ZOOM,
  MAX_TACTICAL_AUTO_ZOOM,
  MIN_TACTICAL_AUTO_ZOOM,
  computeAiCommandFocus,
  computeDesktopActionFocusPan,
  computeTacticalFocusTarget,
  findNextActionableFocusCoord,
  stepTacticalFocusLatch,
  zoomFactorToDistanceDivisor
} from '../../src/render/tacticalFocus';
import { handleInteraction, initialUiSelectionState } from '../../src/ui/interaction';

describe('SceneRenderer camera distance framing curve', () => {
  it('fits open book spread at 1x and tightens smoothly at 2x and 3x without 360p overflow', () => {
    const aspectDesktop = 1280 / 720;
    const d1 = computeCameraDistance(14, 9, aspectDesktop, 46, 1);
    const d2 = computeCameraDistance(14, 9, aspectDesktop, 46, 2);
    const d3 = computeCameraDistance(14, 9, aspectDesktop, 46, 3);

    expect(d1).toBeGreaterThan(d2);
    expect(d2).toBeGreaterThan(d3);
    // At 1x desktop 1280x720 (FOV 26 deg), full 14-col book + 2.2 margins fit comfortably inside width
    const visibleWidth1x = 2 * d1 * Math.tan((13 * Math.PI) / 180) * aspectDesktop;
    expect(visibleWidth1x).toBeGreaterThanOrEqual(16.2);

    // At 58 deg high overhead pitch, 1x still keeps full 9-row depth framed
    const d1Steep = computeCameraDistance(10, 8, 844 / 390, 58, 1);
    expect(d1Steep).toBeGreaterThan(12);
  });

  it('interpolates continuous camera distance divisors monotonically across integer anchors', () => {
    expect(zoomFactorToDistanceDivisor(1)).toBeCloseTo(1.0, 5);
    expect(zoomFactorToDistanceDivisor(1.5)).toBeCloseTo(1.21, 5);
    expect(zoomFactorToDistanceDivisor(2)).toBeCloseTo(1.42, 5);
    expect(zoomFactorToDistanceDivisor(3)).toBeCloseTo(2.15, 5);

    const d1 = computeCameraDistance(10, 8, 844 / 390, 46, 1);
    const dMid = computeCameraDistance(10, 8, 844 / 390, 46, 1.65);
    const d2 = computeCameraDistance(10, 8, 844 / 390, 46, 2);
    expect(d1).toBeGreaterThan(dMid);
    expect(dMid).toBeGreaterThan(d2);
  });

  it('computes envelope-adaptive mobile close-up framing within [1.55x, 1.80x] without over-panning', () => {
    const state = createInitialStateFromMap(getBuiltinMap('rivet_outpost'), 20261124);
    const d1x = computeCameraDistance(state.width, state.height, 844 / 390, 46, 1, true);

    const infRes = handleInteraction(state, initialUiSelectionState(), 'classic', {
      type: 'TileClick',
      coord: { x: 1, y: 3 },
      pointerType: 'touch'
    });
    const infTarget = computeTacticalFocusTarget(state, infRes.uiState, 844, 390, 46, d1x);
    expect(infTarget).not.toBeNull();
    expect(infTarget!.zoomFactor).toBeGreaterThanOrEqual(MIN_TACTICAL_AUTO_ZOOM);
    expect(infTarget!.zoomFactor).toBeLessThanOrEqual(MAX_TACTICAL_AUTO_ZOOM);
    expect(infTarget!.zoomFactor).toBeGreaterThan(1.65);

    const buildRes = handleInteraction(state, initialUiSelectionState(), 'classic', {
      type: 'TileClick',
      coord: { x: 1, y: 1 },
      pointerType: 'touch'
    });
    const buildTarget = computeTacticalFocusTarget(state, buildRes.uiState, 844, 390, 46, d1x);
    expect(buildTarget).not.toBeNull();
    expect(buildTarget!.zoomFactor).toBeCloseTo(MAX_TACTICAL_AUTO_ZOOM, 3);

    // 对更大地图（twin_crossings 14x10）高机动单位：包络更大时会自适应回调倍率（仍 >= 1.55x 且 <= 建筑紧焦）
    const baseWide = createInitialStateFromMap(getBuiltinMap('twin_crossings'), 20261124);
    const wideState = {
      ...baseWide,
      units: [
        {
          id: 'sct_wide_test',
          type: 'SCT' as const,
          owner: 0,
          pos: { x: 3, y: 2 },
          hp: 100,
          fuel: 80,
          ammo: 9,
          acted: false,
          cargoIds: [],
          loadedInId: null
        }
      ]
    };
    const wideD1x = computeCameraDistance(wideState.width, wideState.height, 844 / 390, 46, 1, true);
    const wideSctRes = handleInteraction(wideState, initialUiSelectionState(), 'classic', {
      type: 'TileClick',
      coord: { x: 3, y: 2 },
      pointerType: 'touch'
    });
    const wideSctTarget = computeTacticalFocusTarget(wideState, wideSctRes.uiState, 844, 390, 46, wideD1x);
    expect(wideSctTarget).not.toBeNull();
    expect(wideSctTarget!.zoomFactor).toBeGreaterThanOrEqual(MIN_TACTICAL_AUTO_ZOOM);
    expect(wideSctTarget!.zoomFactor).toBeLessThanOrEqual(buildTarget!.zoomFactor);
  });

  it('implements Option B latch policy vs Option A per_action policy cleanly', () => {
    // 选中单位：两者皆进入近景
    expect(
      stepTacticalFocusLatch({
        prevLatched: false,
        policy: 'latch',
        nextUiMode: 'unit_selected',
        commandDispatched: false,
        isEndTurn: false,
        hasRemainingActions: true
      })
    ).toBe(true);

    // 完成操作且仍有队友可行动：方案 B 保持近景，方案 A 退回全景
    expect(
      stepTacticalFocusLatch({
        prevLatched: true,
        policy: 'latch',
        nextUiMode: 'idle',
        commandDispatched: true,
        isEndTurn: false,
        hasRemainingActions: true
      })
    ).toBe(true);
    expect(
      stepTacticalFocusLatch({
        prevLatched: true,
        policy: 'per_action',
        nextUiMode: 'idle',
        commandDispatched: true,
        isEndTurn: false,
        hasRemainingActions: true
      })
    ).toBe(false);

    // 全军及建筑皆已穷尽：方案 B 自动退回全景
    expect(
      stepTacticalFocusLatch({
        prevLatched: true,
        policy: 'latch',
        nextUiMode: 'idle',
        commandDispatched: true,
        isEndTurn: false,
        hasRemainingActions: false
      })
    ).toBe(false);

    // 轻点空白格取消至 idle 或结束回合：立即退回全景
    expect(
      stepTacticalFocusLatch({
        prevLatched: true,
        policy: 'latch',
        nextUiMode: 'idle',
        commandDispatched: false,
        isEndTurn: false,
        hasRemainingActions: true
      })
    ).toBe(false);
    expect(
      stepTacticalFocusLatch({
        prevLatched: true,
        policy: 'latch',
        nextUiMode: 'idle',
        commandDispatched: true,
        isEndTurn: true,
        hasRemainingActions: true
      })
    ).toBe(false);
  });

  it('computes AI command follow focus for narrow (1.60x) and desktop (pan-only) viewports', () => {
    const state = createInitialStateFromMap(getBuiltinMap('rivet_outpost'), 20261124);
    const moveCmd = {
      type: 'Capture' as const,
      unitId: 'u_4',
      path: [
        { x: 8, y: 4 },
        { x: 7, y: 5 }
      ]
    };
    const narrowFocus = computeAiCommandFocus(state, moveCmd, 844, 390);
    const desktopFocus = computeAiCommandFocus(state, moveCmd, 1280, 720);
    const endFocus = computeAiCommandFocus(state, { type: 'EndTurn' }, 844, 390);

    expect(narrowFocus).not.toBeNull();
    expect(narrowFocus!.zoomFactor).toBe(AI_NARROW_FOLLOW_ZOOM);
    expect(desktopFocus).not.toBeNull();
    expect(desktopFocus!.zoomFactor).toBeNull();
    expect(endFocus).toBeNull();
  });

  it('finds next actionable unit or building and computes bounded desktop focus pan', () => {
    const base = createInitialStateFromMap(getBuiltinMap('rivet_outpost'), 20261124);
    const first = findNextActionableFocusCoord(base, 0, null);
    expect(first).not.toBeNull();

    const nearLt = findNextActionableFocusCoord(base, 0, { x: 2, y: 1 });
    expect(nearLt).toEqual({ x: 2, y: 1 });

    // Mark all P0 units acted -> falls back to actionable factory at (1,1)
    const allUnitsActed = {
      ...base,
      units: base.units.map((u) => (u.owner === 0 ? { ...u, acted: true } : u))
    };
    const fallbackBuilding = findNextActionableFocusCoord(allUnitsActed, 0, { x: 4, y: 2 });
    expect(fallbackBuilding).toEqual({ x: 1, y: 1 });

    const pan = computeDesktopActionFocusPan({ x: 1, y: 1 }, base.width, base.height);
    expect(pan.panX).toBeLessThan(0);
    expect(pan.panZ).toBeLessThan(0);

    // Zero funds and all acted -> null
    const exhausted = {
      ...allUnitsActed,
      players: allUnitsActed.players.map((p, idx) => (idx === 0 ? { ...p, funds: 0 } : p))
    };
    expect(findNextActionableFocusCoord(exhausted, 0, null)).toBeNull();
  });
});

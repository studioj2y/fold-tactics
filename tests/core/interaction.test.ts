import { describe, expect, it } from 'vitest';
import { createInitialStateFromMap } from '../../src/core';
import type { MapSpec } from '../../src/core/types';
import {
  getAbandoningCaptureProgress,
  handleInteraction,
  initialUiSelectionState,
  shouldFlipInfoCardRight,
  type UiSelectionState
} from '../../src/ui/interaction';

function makeInteractionMap(): MapSpec {
  return {
    id: 'ui_test',
    name: 'UI Test',
    mode: 'skirmish',
    size: [7, 4],
    rows: [
      'H F . . . . h',
      '. . @ . . . .',
      '. . . . . . .',
      '. . . . . . .'
    ],
    players: [
      { faction: 'crimson', cos: ['blaze'], funds: 5000 },
      { faction: 'azure', cos: ['noah'], funds: 5000 }
    ],
    units: [
      { type: 'LT', owner: 0, pos: [2, 0], hp: 100 },
      { type: 'INF', owner: 0, pos: [2, 2], hp: 100 },
      { type: 'INF', owner: 1, pos: [4, 0], hp: 100 }
    ]
  };
}

describe('dual-scheme UI interaction controller', () => {
  it('follows classic two-step preview -> action_menu -> wait (and shortcut double-tap dest)', () => {
    const state = createInitialStateFromMap(makeInteractionMap(), 1);
    let ui: UiSelectionState = initialUiSelectionState();

    // Click LT at (2,0)
    let res = handleInteraction(state, ui, 'classic', { type: 'TileClick', coord: { x: 2, y: 0 } });
    ui = res.uiState;
    expect(res.commandToDispatch).toBeNull();
    expect(ui.mode).toBe('unit_selected');

    // Click empty tile (3,0) adjacent to enemy (4,0): enters action_menu without dispatching Command
    res = handleInteraction(state, ui, 'classic', { type: 'TileClick', coord: { x: 3, y: 0 } });
    ui = res.uiState;
    expect(res.commandToDispatch).toBeNull();
    expect(ui.mode).toBe('action_menu');
    if (ui.mode === 'action_menu') {
      expect(ui.actions.attackTargets).toEqual([{ x: 4, y: 0 }]);
    }

    // Clicking the same preview tile (3,0) again dispatches Wait
    const shortcut = handleInteraction(state, ui, 'classic', {
      type: 'TileClick',
      coord: { x: 3, y: 0 }
    });
    expect(shortcut.commandToDispatch).toEqual({
      type: 'Wait',
      unitId: 'u_1',
      path: [
        { x: 2, y: 0 },
        { x: 3, y: 0 }
      ]
    });
    expect(shortcut.uiState.mode).toBe('idle');

    // Cancel from action_menu returns cleanly without mutating state or dispatching
    const cancelled = handleInteraction(state, ui, 'classic', { type: 'Cancel' });
    expect(cancelled.commandToDispatch).toBeNull();
    expect(cancelled.uiState.mode).toBe('unit_selected');
  });

  it('supports classic Attack aiming -> forecast -> confirm flow', () => {
    const state = createInitialStateFromMap(makeInteractionMap(), 1);
    let ui: UiSelectionState = initialUiSelectionState();

    ui = handleInteraction(state, ui, 'classic', {
      type: 'TileClick',
      coord: { x: 2, y: 0 }
    }).uiState;
    ui = handleInteraction(state, ui, 'classic', {
      type: 'TileClick',
      coord: { x: 3, y: 0 }
    }).uiState;
    ui = handleInteraction(state, ui, 'classic', {
      type: 'MenuAction',
      action: 'attack'
    }).uiState;
    expect(ui.mode).toBe('aiming');

    // Touch tap enemy once -> updates previewTarget + previewForecast without firing
    let aimRes = handleInteraction(state, ui, 'classic', {
      type: 'TileClick',
      coord: { x: 4, y: 0 },
      pointerType: 'touch'
    });
    expect(aimRes.commandToDispatch).toBeNull();
    expect(aimRes.uiState.mode).toBe('aiming');
    if (aimRes.uiState.mode === 'aiming') {
      expect(aimRes.uiState.previewTarget).toEqual({ x: 4, y: 0 });
      expect(aimRes.uiState.previewForecast?.minDmg).toBeGreaterThan(0);
    }

    // Tap same enemy second time -> dispatches Attack
    aimRes = handleInteraction(state, aimRes.uiState, 'classic', {
      type: 'TileClick',
      coord: { x: 4, y: 0 },
      pointerType: 'touch'
    });
    expect(aimRes.commandToDispatch).toEqual({
      type: 'Attack',
      unitId: 'u_1',
      path: [
        { x: 2, y: 0 },
        { x: 3, y: 0 }
      ],
      target: { x: 4, y: 0 }
    });
  });

  it('supports quick mode direct move-and-wait, action_menu only when options exist, and quick attack', () => {
    const state = createInitialStateFromMap(makeInteractionMap(), 1);
    let ui: UiSelectionState = initialUiSelectionState();

    // Select INF at (2,2), click empty plain (3,2) with no enemies/capture -> immediate Wait!
    ui = handleInteraction(state, ui, 'quick', {
      type: 'TileClick',
      coord: { x: 2, y: 2 }
    }).uiState;
    const directWait = handleInteraction(state, ui, 'quick', {
      type: 'TileClick',
      coord: { x: 3, y: 2 }
    });
    expect(directWait.commandToDispatch).toEqual({
      type: 'Wait',
      unitId: 'u_2',
      path: [
        { x: 2, y: 2 },
        { x: 3, y: 2 }
      ]
    });

    // Click neutral city (2,1) with INF -> canCapture exists, opens action_menu instead of auto-wait
    const infOnCity = handleInteraction(state, ui, 'quick', {
      type: 'TileClick',
      coord: { x: 2, y: 1 }
    });
    expect(infOnCity.commandToDispatch).toBeNull();
    expect(infOnCity.uiState.mode).toBe('action_menu');

    // Quick attack with LT at (2,0) clicking enemy at (4,0):
    // Touch: first tap opens quick_aim_confirm with forecast, second tap fires!
    let ltUi = handleInteraction(state, initialUiSelectionState(), 'quick', {
      type: 'TileClick',
      coord: { x: 2, y: 0 }
    }).uiState;
    const tap1 = handleInteraction(state, ltUi, 'quick', {
      type: 'TileClick',
      coord: { x: 4, y: 0 },
      pointerType: 'touch'
    });
    expect(tap1.commandToDispatch).toBeNull();
    expect(tap1.uiState.mode).toBe('quick_aim_confirm');

    const tap2 = handleInteraction(state, tap1.uiState, 'quick', {
      type: 'TileClick',
      coord: { x: 4, y: 0 },
      pointerType: 'touch'
    });
    expect(tap2.commandToDispatch?.type).toBe('Attack');

    // Desktop mouse single click on reachable enemy fires immediately in quick mode
    const mouseShot = handleInteraction(state, ltUi, 'quick', {
      type: 'TileClick',
      coord: { x: 4, y: 0 },
      pointerType: 'mouse'
    });
    expect(mouseShot.commandToDispatch?.type).toBe('Attack');
  });

  it('opens build_modal when clicking unoccupied owned factory and computes info-card auto-flip threshold', () => {
    const state = createInitialStateFromMap(makeInteractionMap(), 1);
    const res = handleInteraction(state, initialUiSelectionState(), 'classic', {
      type: 'TileClick',
      coord: { x: 1, y: 0 }
    });
    expect(res.uiState).toEqual({ mode: 'build_modal', buildingPos: { x: 1, y: 0 } });

    expect(shouldFlipInfoCardRight(200, 600, 1280, 720)).toBe(true); // x=15.6% < 38%, y=83% > 58%
    expect(shouldFlipInfoCardRight(600, 600, 1280, 720)).toBe(false);
    expect(shouldFlipInfoCardRight(200, 200, 1280, 720)).toBe(false);
  });

  it('guards against accidental move-off from a partially captured city even in quick mode', () => {
    let state = createInitialStateFromMap(makeInteractionMap(), 1);
    // Move P0 INF u_2 from (2,2) to neutral city (2,1) and capture halfway (10/20)
    state = {
      ...state,
      units: state.units.map((u) => (u.id === 'u_2' ? { ...u, pos: { x: 2, y: 1 } } : u)),
      tiles: state.tiles.map((row, y) =>
        row.map((t, x) => (x === 2 && y === 1 ? { ...t, captureProgress: 10 } : t))
      )
    };

    expect(getAbandoningCaptureProgress(state, 'u_2', { x: 2, y: 1 })).toBe(0);
    expect(getAbandoningCaptureProgress(state, 'u_2', { x: 2, y: 2 })).toBe(10);

    const sel = handleInteraction(state, initialUiSelectionState(), 'quick', {
      type: 'TileClick',
      coord: { x: 2, y: 1 }
    }).uiState;
    const moveOff = handleInteraction(state, sel, 'quick', {
      type: 'TileClick',
      coord: { x: 2, y: 2 }
    });
    expect(moveOff.commandToDispatch).toBeNull();
    expect(moveOff.uiState.mode).toBe('action_menu');
  });

  it('allows activating CO power directly from CO unit action_menu in both classic/quick modes and even after acting', () => {
    let state = createInitialStateFromMap(makeInteractionMap(), 1);
    state = {
      ...state,
      players: state.players.map((p, idx) =>
        idx === 0
          ? {
              ...p,
              primaryCo: 'blaze',
              secondaryCo: 'noah',
              energy: { ...p.energy, blaze: 6, noah: 6 }
            }
          : p
      ),
      units: state.units.map((u) => (u.id === 'u_1' ? { ...u, isCoVehicle: 'blaze' } : u))
    };

    // Quick mode clicking CO unit in place opens action_menu when power is ready
    const sel = handleInteraction(state, initialUiSelectionState(), 'quick', {
      type: 'TileClick',
      coord: { x: 2, y: 0 }
    }).uiState;
    const inPlace = handleInteraction(state, sel, 'quick', {
      type: 'TileClick',
      coord: { x: 2, y: 0 }
    });
    expect(inPlace.commandToDispatch).toBeNull();
    expect(inPlace.uiState.mode).toBe('action_menu');

    // Selecting power_scop from action_menu dispatches ActivatePower SCOP
    const powerRes = handleInteraction(state, inPlace.uiState, 'quick', {
      type: 'MenuAction',
      action: 'power_scop'
    });
    expect(powerRes.uiState.mode).toBe('idle');
    expect(powerRes.commandToDispatch).toEqual({ type: 'ActivatePower', kind: 'scop' });

    // Even if CO unit already acted this turn, clicking it still opens power action_menu
    const actedState = {
      ...state,
      units: state.units.map((u) => (u.id === 'u_1' ? { ...u, acted: true } : u))
    };
    const actedOpen = handleInteraction(actedState, initialUiSelectionState(), 'classic', {
      type: 'TileClick',
      coord: { x: 2, y: 0 }
    });
    expect(actedOpen.commandToDispatch).toBeNull();
    expect(actedOpen.uiState.mode).toBe('action_menu');
    if (actedOpen.uiState.mode === 'action_menu') {
      expect(actedOpen.uiState.actions.canWait).toBe(false);
    }

    const cancelActed = handleInteraction(actedState, actedOpen.uiState, 'classic', {
      type: 'Cancel'
    });
    expect(cancelActed.uiState.mode).toBe('idle');
  });
});

import {
  canActivatePowerNow,
  canSwapCoNow,
  coordKey,
  getAttackableTargets,
  getAvailableUnitActions,
  getEffectiveTileBuildMoveTypes,
  getPowerAvailability,
  getReachableTiles,
  getUnitAt,
  previewCombatForecast,
  sameCoord,
  type AvailableUnitActions,
  type CombatForecast,
  type ReachableTile
} from '../core';
import type { CoId, Command, Coord, GameState, UnitState, UnitTypeId } from '../core/types';
import { TERRAIN_DEFS } from '../data/terrain';

export type ControlScheme = 'classic' | 'quick';

export type UiMenuAction =
  | 'attack'
  | 'capture'
  | 'join'
  | 'load'
  | 'drop'
  | 'supply'
  | 'power_cop'
  | 'power_scop'
  | 'power_tag'
  | 'wait'
  | 'cancel';

export interface QuickAttackPreview {
  readonly path: readonly Coord[];
  readonly dest: Coord;
  readonly target: Coord;
  readonly forecast: CombatForecast;
}

export type UiSelectionState =
  | { readonly mode: 'idle' }
  | {
      readonly mode: 'unit_selected';
      readonly unitId: string;
      readonly reachable: ReadonlyMap<string, ReachableTile>;
      readonly staticAttackTargets: readonly Coord[];
      readonly hoverPreview?: QuickAttackPreview | null;
    }
  | {
      readonly mode: 'action_menu';
      readonly unitId: string;
      readonly path: readonly Coord[];
      readonly dest: Coord;
      readonly reachable: ReadonlyMap<string, ReachableTile>;
      readonly actions: AvailableUnitActions;
    }
  | {
      readonly mode: 'aiming';
      readonly unitId: string;
      readonly path: readonly Coord[];
      readonly dest: Coord;
      readonly reachable: ReadonlyMap<string, ReachableTile>;
      readonly actions: AvailableUnitActions;
      readonly previewTarget: Coord | null;
      readonly previewForecast: CombatForecast | null;
    }
  | {
      readonly mode: 'quick_aim_confirm';
      readonly unitId: string;
      readonly path: readonly Coord[];
      readonly dest: Coord;
      readonly reachable: ReadonlyMap<string, ReachableTile>;
      readonly target: Coord;
      readonly forecast: CombatForecast;
    }
  | {
      readonly mode: 'drop_select';
      readonly unitId: string;
      readonly path: readonly Coord[];
      readonly dest: Coord;
      readonly dropTargets: readonly { readonly cargoId: string; readonly dropPos: Coord }[];
    }
  | {
      readonly mode: 'build_modal';
      readonly buildingPos: Coord;
    }
  | {
      readonly mode: 'hq_modal';
      readonly buildingPos: Coord;
    };

export type InteractionEvent =
  | {
      readonly type: 'TileClick';
      readonly coord: Coord;
      readonly pointerType?: 'mouse' | 'touch';
    }
  | { readonly type: 'TileHover'; readonly coord: Coord | null }
  | { readonly type: 'MenuAction'; readonly action: UiMenuAction }
  | { readonly type: 'DropSelect'; readonly cargoId: string; readonly dropPos: Coord }
  | { readonly type: 'BuildSelect'; readonly unitType: UnitTypeId }
  | { readonly type: 'DeployCoSelect'; readonly coId: CoId }
  | { readonly type: 'SwapCoClick' }
  | { readonly type: 'ActivatePowerClick'; readonly kind: 'cop' | 'scop' | 'tag' }
  | { readonly type: 'QuickFireConfirm' }
  | { readonly type: 'Cancel' };

export interface InteractionResult {
  readonly uiState: UiSelectionState;
  readonly commandToDispatch: Command | null;
}

export function initialUiSelectionState(): UiSelectionState {
  return { mode: 'idle' };
}

/**
 * 检查单位若移动至 dest 是否会放弃正在进行中的占领进度；若是则返回原建筑已积累占领值 (>0)。
 */
export function getAbandoningCaptureProgress(
  state: GameState,
  unitId: string,
  dest: Coord
): number {
  const unit = state.units.find((u) => u.id === unitId && !u.loadedInId);
  if (!unit || sameCoord(unit.pos, dest)) {
    return 0;
  }
  const originTile = state.tiles[unit.pos.y]?.[unit.pos.x];
  if (
    originTile &&
    TERRAIN_DEFS[originTile.terrain].capturable &&
    originTile.captureProgress > 0 &&
    originTile.owner !== unit.owner
  ) {
    return originTile.captureProgress;
  }
  return 0;
}

export function shouldFlipInfoCardRight(
  screenX: number,
  screenY: number,
  viewportW: number,
  viewportH: number
): boolean {
  if (viewportW <= 0 || viewportH <= 0) {
    return false;
  }
  return screenX < 0.38 * viewportW && screenY > 0.58 * viewportH;
}

function selectUnit(state: GameState, unitId: string): UiSelectionState {
  const unit = state.units.find((u) => u.id === unitId && !u.loadedInId);
  if (!unit) {
    return initialUiSelectionState();
  }
  return {
    mode: 'unit_selected',
    unitId: unit.id,
    reachable: getReachableTiles(state, unit.id),
    staticAttackTargets: getAttackableTargets(state, unit.id, unit.pos, false),
    hoverPreview: null
  };
}

export function findBestQuickAttack(
  state: GameState,
  unitId: string,
  reachable: ReadonlyMap<string, ReachableTile>,
  target: Coord
): QuickAttackPreview | null {
  let best: { reach: ReachableTile; score: number; forecast: CombatForecast } | null = null;

  for (const reach of reachable.values()) {
    if (reach.stopKind !== 'empty' && reach.stopKind !== 'self') {
      continue;
    }
    const moved = reach.steps > 0;
    const atkTargets = getAttackableTargets(state, unitId, reach.pos, moved);
    if (!atkTargets.some((c) => sameCoord(c, target))) {
      continue;
    }
    const forecast = previewCombatForecast(state, unitId, reach.pos, target);
    if (!forecast) {
      continue;
    }
    const tile = state.tiles[reach.pos.y]?.[reach.pos.x];
    const stars = tile ? TERRAIN_DEFS[tile.terrain].stars : 0;
    // 优先就近省油并兼顾高地形星级
    const score = stars * 100 - reach.steps * 15 - (moved ? 1 : 0);
    if (!best || score > best.score) {
      best = { reach, score, forecast };
    }
  }

  return best
    ? {
        path: best.reach.path,
        dest: best.reach.pos,
        target,
        forecast: best.forecast
      }
    : null;
}

/**
 * 判断指定单位是否为当前行动方主将座驾且已积满至少一档可用必杀。
 */
export function isUnitReadyToTriggerCoPower(state: GameState, unit: UnitState): boolean {
  const activePlayer = state.players[state.activePlayer];
  if (!activePlayer || unit.owner !== state.activePlayer || unit.isCoVehicle !== activePlayer.primaryCo) {
    return false;
  }
  const avail = getPowerAvailability(state, state.activePlayer);
  return avail.copReady || avail.scopReady || avail.tagReady;
}

function openFromIdle(state: GameState, coord: Coord): InteractionResult {
  const unit = getUnitAt(state, coord);
  if (unit && unit.owner === state.activePlayer) {
    if (!unit.acted) {
      return {
        uiState: selectUnit(state, unit.id),
        commandToDispatch: null
      };
    }
    if (isUnitReadyToTriggerCoPower(state, unit)) {
      return {
        uiState: {
          mode: 'action_menu',
          unitId: unit.id,
          path: [unit.pos],
          dest: unit.pos,
          reachable: new Map(),
          actions: {
            stopKind: 'self',
            attackTargets: [],
            canCapture: false,
            joinTargetId: null,
            loadTransportId: null,
            dropTargets: [],
            canSupply: false,
            canWait: false
          }
        },
        commandToDispatch: null
      };
    }
  }
  if (!unit) {
    const tile = state.tiles[coord.y]?.[coord.x];
    if (tile && tile.owner === state.activePlayer) {
      if (tile.terrain === 'hq') {
        return {
          uiState: { mode: 'hq_modal', buildingPos: coord },
          commandToDispatch: null
        };
      }
      if (getEffectiveTileBuildMoveTypes(state, tile, state.activePlayer).length > 0) {
        return {
          uiState: { mode: 'build_modal', buildingPos: coord },
          commandToDispatch: null
        };
      }
    }
  }
  return { uiState: initialUiSelectionState(), commandToDispatch: null };
}

function executeActionFromMenu(
  state: GameState,
  menu: Extract<UiSelectionState, { mode: 'action_menu' }>,
  action: UiMenuAction
): InteractionResult {
  switch (action) {
    case 'cancel':
      return { uiState: initialUiSelectionState(), commandToDispatch: null };
    case 'wait':
      return {
        uiState: initialUiSelectionState(),
        commandToDispatch: { type: 'Wait', unitId: menu.unitId, path: menu.path }
      };
    case 'capture':
      if (!menu.actions.canCapture) return { uiState: menu, commandToDispatch: null };
      return {
        uiState: initialUiSelectionState(),
        commandToDispatch: { type: 'Capture', unitId: menu.unitId, path: menu.path }
      };
    case 'join':
      if (!menu.actions.joinTargetId) return { uiState: menu, commandToDispatch: null };
      return {
        uiState: initialUiSelectionState(),
        commandToDispatch: {
          type: 'Join',
          unitId: menu.unitId,
          path: menu.path,
          targetUnitId: menu.actions.joinTargetId
        }
      };
    case 'load':
      if (!menu.actions.loadTransportId) return { uiState: menu, commandToDispatch: null };
      return {
        uiState: initialUiSelectionState(),
        commandToDispatch: {
          type: 'Load',
          unitId: menu.unitId,
          path: menu.path,
          transportUnitId: menu.actions.loadTransportId
        }
      };
    case 'supply':
      if (!menu.actions.canSupply) return { uiState: menu, commandToDispatch: null };
      return {
        uiState: initialUiSelectionState(),
        commandToDispatch: { type: 'Supply', unitId: menu.unitId, path: menu.path }
      };
    case 'attack':
      if (menu.actions.attackTargets.length === 0) return { uiState: menu, commandToDispatch: null };
      return {
        uiState: {
          mode: 'aiming',
          unitId: menu.unitId,
          path: menu.path,
          dest: menu.dest,
          reachable: menu.reachable,
          actions: menu.actions,
          previewTarget: null,
          previewForecast: null
        },
        commandToDispatch: null
      };
    case 'power_cop':
    case 'power_scop':
    case 'power_tag': {
      const kind = action === 'power_tag' ? 'tag' : action === 'power_scop' ? 'scop' : 'cop';
      if (!canActivatePowerNow(state, kind)) {
        return { uiState: menu, commandToDispatch: null };
      }
      return {
        uiState: initialUiSelectionState(),
        commandToDispatch: { type: 'ActivatePower', kind }
      };
    }
    case 'drop':
      if (menu.actions.dropTargets.length === 0) return { uiState: menu, commandToDispatch: null };
      return {
        uiState: {
          mode: 'drop_select',
          unitId: menu.unitId,
          path: menu.path,
          dest: menu.dest,
          dropTargets: menu.actions.dropTargets
        },
        commandToDispatch: null
      };
  }
}

export function handleInteraction(
  state: GameState,
  uiState: UiSelectionState,
  scheme: ControlScheme,
  event: InteractionEvent
): InteractionResult {
  if (state.winner !== null) {
    return { uiState: initialUiSelectionState(), commandToDispatch: null };
  }

  if (event.type === 'Cancel') {
    if (uiState.mode === 'aiming' || uiState.mode === 'drop_select') {
      const actions = getAvailableUnitActions(state, uiState.unitId, uiState.path);
      return {
        uiState: {
          mode: 'action_menu',
          unitId: uiState.unitId,
          path: uiState.path,
          dest: uiState.dest,
          reachable: getReachableTiles(state, uiState.unitId),
          actions
        },
        commandToDispatch: null
      };
    }
    if (uiState.mode === 'action_menu' || uiState.mode === 'quick_aim_confirm') {
      if (uiState.mode === 'action_menu' && !uiState.actions.canWait && uiState.reachable.size === 0) {
        return { uiState: initialUiSelectionState(), commandToDispatch: null };
      }
      return { uiState: selectUnit(state, uiState.unitId), commandToDispatch: null };
    }
    return { uiState: initialUiSelectionState(), commandToDispatch: null };
  }

  if (event.type === 'BuildSelect') {
    if (uiState.mode !== 'build_modal') {
      return { uiState, commandToDispatch: null };
    }
    return {
      uiState: initialUiSelectionState(),
      commandToDispatch: { type: 'Build', pos: uiState.buildingPos, unitType: event.unitType }
    };
  }

  if (event.type === 'DeployCoSelect') {
    if (uiState.mode !== 'hq_modal') {
      return { uiState, commandToDispatch: null };
    }
    return {
      uiState: initialUiSelectionState(),
      commandToDispatch: { type: 'DeployCo', coId: event.coId }
    };
  }

  if (event.type === 'SwapCoClick') {
    if (!canSwapCoNow(state)) {
      return { uiState, commandToDispatch: null };
    }
    return {
      uiState: initialUiSelectionState(),
      commandToDispatch: { type: 'SwapCo' }
    };
  }

  if (event.type === 'ActivatePowerClick') {
    if (!canActivatePowerNow(state, event.kind)) {
      return { uiState, commandToDispatch: null };
    }
    return {
      uiState: initialUiSelectionState(),
      commandToDispatch: { type: 'ActivatePower', kind: event.kind }
    };
  }

  if (event.type === 'QuickFireConfirm') {
    if (uiState.mode !== 'quick_aim_confirm') {
      return { uiState, commandToDispatch: null };
    }
    return {
      uiState: initialUiSelectionState(),
      commandToDispatch: {
        type: 'Attack',
        unitId: uiState.unitId,
        path: uiState.path,
        target: uiState.target
      }
    };
  }

  if (event.type === 'DropSelect') {
    if (uiState.mode !== 'drop_select') {
      return { uiState, commandToDispatch: null };
    }
    return {
      uiState: initialUiSelectionState(),
      commandToDispatch: {
        type: 'Drop',
        unitId: uiState.unitId,
        path: uiState.path,
        cargoUnitId: event.cargoId,
        dropPos: event.dropPos
      }
    };
  }

  if (event.type === 'MenuAction') {
    if (uiState.mode !== 'action_menu') {
      return { uiState, commandToDispatch: null };
    }
    return executeActionFromMenu(state, uiState, event.action);
  }

  if (event.type === 'TileHover') {
    if (uiState.mode === 'aiming') {
      const hovered =
        event.coord && uiState.actions.attackTargets.some((t) => sameCoord(t, event.coord!))
          ? event.coord
          : null;
      return {
        uiState: {
          ...uiState,
          previewTarget: hovered,
          previewForecast: hovered
            ? previewCombatForecast(state, uiState.unitId, uiState.dest, hovered)
            : null
        },
        commandToDispatch: null
      };
    }
    if (uiState.mode === 'unit_selected' && scheme === 'quick') {
      const hoverPreview = event.coord
        ? findBestQuickAttack(state, uiState.unitId, uiState.reachable, event.coord)
        : null;
      return {
        uiState: { ...uiState, hoverPreview },
        commandToDispatch: null
      };
    }
    return { uiState, commandToDispatch: null };
  }

  // event.type === 'TileClick'
  const coord = event.coord;

  if (uiState.mode === 'idle' || uiState.mode === 'build_modal' || uiState.mode === 'hq_modal') {
    return openFromIdle(state, coord);
  }

  if (uiState.mode === 'unit_selected') {
    const reach = uiState.reachable.get(coordKey(coord));
    if (reach) {
      const actions = getAvailableUnitActions(state, uiState.unitId, reach.path);
      const abandoningCapture = getAbandoningCaptureProgress(state, uiState.unitId, reach.pos) > 0;
      if (scheme === 'quick' && !abandoningCapture) {
        if (reach.stopKind === 'join' && actions.joinTargetId) {
          return {
            uiState: initialUiSelectionState(),
            commandToDispatch: {
              type: 'Join',
              unitId: uiState.unitId,
              path: reach.path,
              targetUnitId: actions.joinTargetId
            }
          };
        }
        if (reach.stopKind === 'load' && actions.loadTransportId) {
          return {
            uiState: initialUiSelectionState(),
            commandToDispatch: {
              type: 'Load',
              unitId: uiState.unitId,
              path: reach.path,
              transportUnitId: actions.loadTransportId
            }
          };
        }
        const selectedUnit = state.units.find((u) => u.id === uiState.unitId && !u.loadedInId);
        const canTriggerPowerInPlace =
          reach.steps === 0 &&
          Boolean(selectedUnit && isUnitReadyToTriggerCoPower(state, selectedUnit));
        const hasExtraActions =
          actions.attackTargets.length > 0 ||
          actions.canCapture ||
          actions.canSupply ||
          actions.dropTargets.length > 0 ||
          canTriggerPowerInPlace;
        if (!hasExtraActions) {
          return {
            uiState: initialUiSelectionState(),
            commandToDispatch: { type: 'Wait', unitId: uiState.unitId, path: reach.path }
          };
        }
      }

      return {
        uiState: {
          mode: 'action_menu',
          unitId: uiState.unitId,
          path: reach.path,
          dest: reach.pos,
          reachable: uiState.reachable,
          actions
        },
        commandToDispatch: null
      };
    }

    if (scheme === 'quick') {
      const quickAtk = findBestQuickAttack(state, uiState.unitId, uiState.reachable, coord);
      if (quickAtk) {
        const abandoningCapture =
          getAbandoningCaptureProgress(state, uiState.unitId, quickAtk.dest) > 0;
        if (event.pointerType === 'mouse' && !abandoningCapture) {
          return {
            uiState: initialUiSelectionState(),
            commandToDispatch: {
              type: 'Attack',
              unitId: uiState.unitId,
              path: quickAtk.path,
              target: quickAtk.target
            }
          };
        }
        return {
          uiState: {
            mode: 'quick_aim_confirm',
            unitId: uiState.unitId,
            path: quickAtk.path,
            dest: quickAtk.dest,
            reachable: uiState.reachable,
            target: quickAtk.target,
            forecast: quickAtk.forecast
          },
          commandToDispatch: null
        };
      }
    }

    return openFromIdle(state, coord);
  }

  if (uiState.mode === 'action_menu') {
    if (sameCoord(coord, uiState.dest)) {
      if (uiState.actions.joinTargetId) {
        return executeActionFromMenu(state, uiState, 'join');
      }
      if (uiState.actions.loadTransportId) {
        return executeActionFromMenu(state, uiState, 'load');
      }
      if (uiState.actions.canWait) {
        return executeActionFromMenu(state, uiState, 'wait');
      }
      return { uiState: initialUiSelectionState(), commandToDispatch: null };
    }

    if (uiState.actions.attackTargets.some((t) => sameCoord(t, coord))) {
      const forecast = previewCombatForecast(state, uiState.unitId, uiState.dest, coord);
      return {
        uiState: {
          mode: 'aiming',
          unitId: uiState.unitId,
          path: uiState.path,
          dest: uiState.dest,
          reachable: uiState.reachable,
          actions: uiState.actions,
          previewTarget: coord,
          previewForecast: forecast
        },
        commandToDispatch: null
      };
    }

    return { uiState: initialUiSelectionState(), commandToDispatch: null };
  }

  if (uiState.mode === 'aiming') {
    if (uiState.actions.attackTargets.some((t) => sameCoord(t, coord))) {
      if (
        event.pointerType === 'mouse' ||
        (uiState.previewTarget && sameCoord(uiState.previewTarget, coord))
      ) {
        return {
          uiState: initialUiSelectionState(),
          commandToDispatch: {
            type: 'Attack',
            unitId: uiState.unitId,
            path: uiState.path,
            target: coord
          }
        };
      }
      return {
        uiState: {
          ...uiState,
          previewTarget: coord,
          previewForecast: previewCombatForecast(state, uiState.unitId, uiState.dest, coord)
        },
        commandToDispatch: null
      };
    }
    return {
      uiState: {
        mode: 'action_menu',
        unitId: uiState.unitId,
        path: uiState.path,
        dest: uiState.dest,
        reachable: uiState.reachable,
        actions: uiState.actions
      },
      commandToDispatch: null
    };
  }

  if (uiState.mode === 'quick_aim_confirm') {
    if (sameCoord(coord, uiState.target)) {
      return {
        uiState: initialUiSelectionState(),
        commandToDispatch: {
          type: 'Attack',
          unitId: uiState.unitId,
          path: uiState.path,
          target: uiState.target
        }
      };
    }
    return openFromIdle(state, coord);
  }

  if (uiState.mode === 'drop_select') {
    const match = uiState.dropTargets.find((d) => sameCoord(d.dropPos, coord));
    if (match) {
      return {
        uiState: initialUiSelectionState(),
        commandToDispatch: {
          type: 'Drop',
          unitId: uiState.unitId,
          path: uiState.path,
          cargoUnitId: match.cargoId,
          dropPos: match.dropPos
        }
      };
    }
    return { uiState: initialUiSelectionState(), commandToDispatch: null };
  }

  return { uiState, commandToDispatch: null };
}

import { UNIT_DEFS } from '../data/units';
import type { Command, DomainEvent, GameState } from './types';
import { computeVisionState, isEffectiveFogActive } from './vision';

export interface UndoEntry {
  readonly state: GameState;
  readonly unitId: string;
  readonly label: string;
}

export interface UndoEvaluation {
  readonly action: 'push' | 'clear' | 'noop';
  readonly entry?: UndoEntry;
  readonly reason?: string;
}

/**
 * 判断一条已执行玩家指令是否允许压入“安全走位悔棋”栈：
 * - 仅允许纯 Move / Wait；
 * - 任何攻击、占领、装卸、补给、建造、技能、切回合、触发伏击或揭开新迷雾格均会清空悔棋栈（防 SL 探图作弊）。
 */
export function evaluateCommandForUndo(
  prevState: GameState,
  nextState: GameState,
  command: Command,
  events: readonly DomainEvent[],
  viewerPlayer: number
): UndoEvaluation {
  if (command.type === 'SwapCo') {
    return { action: 'noop', reason: 'swap_co' };
  }

  if (nextState.winner !== null || nextState.activePlayer !== prevState.activePlayer) {
    return { action: 'clear', reason: 'turn_or_match_ended' };
  }

  if (command.type !== 'Move' && command.type !== 'Wait') {
    return { action: 'clear', reason: 'irreversible_command' };
  }

  for (const ev of events) {
    if (
      ev.type === 'UnitTrapped' ||
      ev.type === 'UnitAttacked' ||
      ev.type === 'UnitDestroyed' ||
      ev.type === 'TileCaptured' ||
      ev.type === 'TileCaptureProgress'
    ) {
      return { action: 'clear', reason: `event_${ev.type}` };
    }
  }

  if (isEffectiveFogActive(prevState) || isEffectiveFogActive(nextState)) {
    const prevVision = computeVisionState(prevState, viewerPlayer);
    const nextVision = computeVisionState(nextState, viewerPlayer);
    for (const key of nextVision.visibleTileKeys) {
      if (!prevVision.visibleTileKeys.has(key)) {
        return { action: 'clear', reason: 'fog_revealed' };
      }
    }
    for (const unitId of nextVision.visibleUnitIds) {
      if (!prevVision.visibleUnitIds.has(unitId)) {
        return { action: 'clear', reason: 'enemy_spotted' };
      }
    }
  }

  const movedUnit = prevState.units.find((u) => u.id === command.unitId);
  const unitName = movedUnit ? UNIT_DEFS[movedUnit.type].name : '单位';
  const label = command.path.length >= 2 ? `撤回 ${unitName} 移动` : `撤回 ${unitName} 待命`;

  return {
    action: 'push',
    entry: {
      state: prevState,
      unitId: command.unitId,
      label
    }
  };
}

export function pushUndoEntry(
  stack: readonly UndoEntry[],
  entry: UndoEntry,
  maxDepth = 16
): readonly UndoEntry[] {
  const next = [...stack, entry];
  if (next.length > maxDepth) {
    return next.slice(next.length - maxDepth);
  }
  return next;
}

export function popUndoEntry(stack: readonly UndoEntry[]): {
  readonly entry: UndoEntry | null;
  readonly rest: readonly UndoEntry[];
} {
  if (stack.length === 0) {
    return { entry: null, rest: stack };
  }
  return {
    entry: stack[stack.length - 1]!,
    rest: stack.slice(0, -1)
  };
}

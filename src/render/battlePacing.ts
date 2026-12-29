import type { Command, Coord, DomainEvent, GameState, UnitState } from '../core/types';
import { getUnitAt } from '../core/pathfinding';

export type BattleVisualStage =
  | 'moving'
  | 'attacker_fire'
  | 'defender_hit'
  | 'defender_counter'
  | 'attacker_hit'
  | 'settle';

export interface BattleTimeline {
  readonly isAttack: boolean;
  readonly hasMove: boolean;
  readonly hasCounter: boolean;
  readonly attackerId: string | null;
  readonly attackerEndPos: Coord | null;
  readonly defenderId: string | null;
  readonly moveDurationMs: number;
  readonly attackerFireMs: number;
  readonly defenderHitMs: number;
  readonly defenderCounterFireMs: number | null;
  readonly attackerHitMs: number | null;
  readonly settleMs: number;
  readonly totalMs: number;
  readonly stages: readonly { readonly atMs: number; readonly stage: BattleVisualStage }[];
}

export const BATTLE_MOVE_STEP_MS = 100;
export const BATTLE_MOVE_SETTLE_MS = 160;

/**
 * 计算一次指令的清晰分阶段演出时间轴（纯函数，供音效、3D 特效、血量/减员切换与变灰同步驱动）：
 * 移动 → 进攻方开火 → 防御方受击（减员） → 防御方反击 → 进攻方受击（减员） → 结算变灰。
 */
export function computeBattleTimeline(
  prevState: GameState,
  _nextState: GameState,
  cmd: Command,
  events: readonly DomainEvent[],
  isFastAi = false
): BattleTimeline | null {
  const scale = isFastAi ? 0.45 : 1.0;
  const movedEv = events.find((e) => e.type === 'UnitMoved');
  const movePathLen =
    movedEv && movedEv.type === 'UnitMoved'
      ? movedEv.path.length
      : 'path' in cmd
        ? cmd.path.length
        : 0;
  const hasMove = movePathLen >= 2;
  const rawMoveMs = hasMove
    ? (movePathLen - 1) * BATTLE_MOVE_STEP_MS + BATTLE_MOVE_SETTLE_MS
    : 0;
  const moveDurationMs = Math.round(rawMoveMs * scale);

  const atkEv = events.find((e) => e.type === 'UnitAttacked');
  const bossEv = events.find((e) => e.type === 'BossDamaged');
  const seamEv = events.find((e) => e.type === 'PipeSeamDamaged');
  const isAttack = cmd.type === 'Attack' && Boolean(atkEv || bossEv || seamEv);

  if (!isAttack) {
    if (!hasMove) {
      return null;
    }
    const unitId = 'unitId' in cmd ? cmd.unitId : null;
    const settleMs = moveDurationMs;
    const totalMs = settleMs + Math.round(140 * scale);
    return {
      isAttack: false,
      hasMove: true,
      hasCounter: false,
      attackerId: unitId,
      attackerEndPos: 'path' in cmd && cmd.path.length > 0 ? cmd.path[cmd.path.length - 1]! : null,
      defenderId: null,
      moveDurationMs,
      attackerFireMs: settleMs,
      defenderHitMs: settleMs,
      defenderCounterFireMs: null,
      attackerHitMs: null,
      settleMs,
      totalMs,
      stages: [
        { atMs: 0, stage: 'moving' },
        { atMs: settleMs, stage: 'settle' }
      ]
    };
  }

  const attackerId = cmd.unitId;
  const prevDef = getUnitAt(prevState, cmd.target);
  const defenderId =
    atkEv && atkEv.type === 'UnitAttacked' ? atkEv.defenderId : prevDef?.id ?? null;
  const hasCounter = Boolean(atkEv && atkEv.type === 'UnitAttacked' && atkEv.counterDamage > 0);

  const aimLeadMs = hasMove ? moveDurationMs : Math.round(70 * scale);
  const attackerFireMs = aimLeadMs;
  const defenderHitMs = attackerFireMs + Math.round(210 * scale);
  const defenderHitHoldMs = Math.round(380 * scale);

  const stages: Array<{ readonly atMs: number; readonly stage: BattleVisualStage }> = [];
  if (hasMove) {
    stages.push({ atMs: 0, stage: 'moving' });
  }
  stages.push({ atMs: attackerFireMs, stage: 'attacker_fire' });
  stages.push({ atMs: defenderHitMs, stage: 'defender_hit' });

  let defenderCounterFireMs: number | null = null;
  let attackerHitMs: number | null = null;
  let settleMs: number;

  if (hasCounter) {
    defenderCounterFireMs = defenderHitMs + defenderHitHoldMs + Math.round(70 * scale);
    attackerHitMs = defenderCounterFireMs + Math.round(210 * scale);
    settleMs = attackerHitMs + Math.round(360 * scale);
    stages.push({ atMs: defenderCounterFireMs, stage: 'defender_counter' });
    stages.push({ atMs: attackerHitMs, stage: 'attacker_hit' });
  } else {
    settleMs = defenderHitMs + defenderHitHoldMs;
  }

  stages.push({ atMs: settleMs, stage: 'settle' });
  const totalMs = settleMs + Math.round(220 * scale);

  return {
    isAttack: true,
    hasMove,
    hasCounter,
    attackerId,
    attackerEndPos: cmd.path.length > 0 ? cmd.path[cmd.path.length - 1]! : null,
    defenderId,
    moveDurationMs,
    attackerFireMs,
    defenderHitMs,
    defenderCounterFireMs,
    attackerHitMs,
    settleMs,
    totalMs,
    stages
  };
}

/**
 * 依据当前战斗演出阶段，生成供 3D 渲染与血条投影展示的中间视觉状态（不触碰确定性核心状态）：
 * - moving / attacker_fire：进攻方在目标位但保持彩色且战前血量，防御方保持战前血量与人数；
 * - defender_hit / defender_counter：防御方即时减员/掉血/退场，进攻方仍保持彩色与战前血量；
 * - attacker_hit：进攻方即时减员/掉血/退场，若存活仍保持彩色；
 * - settle：进入结算收束，结束后交还真实 nextState（进攻方正式变灰 acted: true）。
 */
export function buildStagedVisualState(
  prevState: GameState,
  nextState: GameState,
  timeline: BattleTimeline,
  stage: BattleVisualStage
): GameState {
  const atkId = timeline.attackerId;
  const defId = timeline.defenderId;
  const prevAtk = atkId ? prevState.units.find((u) => u.id === atkId) ?? null : null;
  const nextAtk = atkId ? nextState.units.find((u) => u.id === atkId) ?? null : null;
  const prevDef = defId ? prevState.units.find((u) => u.id === defId) ?? null : null;

  const revealDefenderResult =
    stage === 'defender_hit' ||
    stage === 'defender_counter' ||
    stage === 'attacker_hit' ||
    stage === 'settle';
  const revealAttackerHp = stage === 'attacker_hit' || stage === 'settle';
  const revealAttackerActed = stage === 'settle';

  // 若在防御方受击前或进攻方反击受击前，保持战前存活与血量；
  // 进攻方坐标始终采用 nextAtk（或终格）以便 PaperFxPool 平滑播完移动路径后停留在终格。
  const nextUnits: UnitState[] = [];
  let hasAttackerInNext = false;
  let hasDefenderInNext = false;

  for (const u of nextState.units) {
    if (atkId && u.id === atkId) {
      hasAttackerInNext = true;
      nextUnits.push({
        ...u,
        hp: revealAttackerHp ? u.hp : (prevAtk?.hp ?? u.hp),
        acted: revealAttackerActed ? u.acted : false
      });
      continue;
    }
    if (defId && u.id === defId) {
      hasDefenderInNext = true;
      nextUnits.push({
        ...u,
        hp: revealDefenderResult ? u.hp : (prevDef?.hp ?? u.hp)
      });
      continue;
    }
    nextUnits.push(u);
  }

  // 防御方已被击破但在 defender_hit 之前仍需以战前完整形态在场上显示
  if (defId && !hasDefenderInNext && !revealDefenderResult && prevDef) {
    nextUnits.push({ ...prevDef });
  }

  // 进攻方在反击中被击破，但在 attacker_hit 之前仍需停留在进攻位置以战前血量与彩色形态显示
  if (atkId && !hasAttackerInNext && !revealAttackerHp && prevAtk) {
    const movedPos: Coord = nextAtk?.pos ?? timeline.attackerEndPos ?? prevAtk.pos;
    nextUnits.push({
      ...prevAtk,
      pos: movedPos,
      acted: false
    });
  }

  // 在未到 defender_hit 之前保留战前的 Boss 部位血量与管线接缝（防止未开火先变废墟）
  const stagedBoss = !revealDefenderResult && prevState.boss ? prevState.boss : nextState.boss;
  const stagedTiles = !revealDefenderResult && timeline.isAttack ? prevState.tiles : nextState.tiles;

  return {
    ...nextState,
    tiles: stagedTiles,
    boss: stagedBoss,
    units: nextUnits
  };
}

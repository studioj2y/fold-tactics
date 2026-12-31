import type { Command, Coord, DomainEvent, GameState, UnitState } from '../core/types';
import { getUnitAt } from '../core/pathfinding';
import type { BattleAnimationMode, BattleCameraMode } from '../ui/userPreferences';

export type BattleVisualStage =
  | 'moving'
  | 'dive_in'
  | 'theater_open'
  | 'attacker_fire'
  | 'defender_hit'
  | 'defender_counter'
  | 'attacker_hit'
  | 'settle';

export interface BattleTimeline {
  readonly isAttack: boolean;
  readonly hasMove: boolean;
  readonly hasCounter: boolean;
  readonly hasDive: boolean;
  readonly hasTheater: boolean;
  readonly attackerId: string | null;
  readonly attackerEndPos: Coord | null;
  readonly defenderId: string | null;
  readonly moveDurationMs: number;
  readonly diveInStartMs: number | null;
  readonly diveInDurationMs: number;
  readonly theaterOpenMs: number | null;
  readonly attackerFireMs: number;
  readonly defenderHitMs: number;
  readonly defenderCounterFireMs: number | null;
  readonly attackerHitMs: number | null;
  readonly settleMs: number;
  readonly totalMs: number;
  readonly stages: readonly { readonly atMs: number; readonly stage: BattleVisualStage }[];
}

export interface BattleTimelineOptions {
  readonly enableDive?: boolean;
  readonly enableTheater?: boolean;
  readonly isIndirect?: boolean;
}

export const BATTLE_MOVE_STEP_MS = 100;
export const BATTLE_MOVE_SETTLE_MS = 160;
export const BATTLE_DIVE_IN_MS = 310;
export const BATTLE_DIVE_PULLOUT_MS = 300;
/** 大画面分幕导演节奏：立体书展开(240ms) → 攻方CO喊台词(680ms) → 单位开火(480/560ms) → 受击+防方CO发言(1140ms) → [反击CO喊台词(620ms) → 反击开火(460ms) → 攻方受击+CO发言(1080ms)] */
export const BATTLE_THEATER_INTRO_MS = 240;
export const BATTLE_THEATER_ATK_CALLOUT_MS = 680;
export const BATTLE_THEATER_DEF_REACT_HOLD_MS = 1140;
export const BATTLE_THEATER_COUNTER_CALLOUT_MS = 620;
export const BATTLE_THEATER_ATK_REACT_HOLD_MS = 1080;
export const BATTLE_THEATER_OUTRO_MS = 280;

/**
 * 判断本次交战是否展开「大画面华丽立体书剧场」（纯函数）：
 * - AI 极速模式（isFastAi）始终走地图快演，不打断节奏；
 * - off：关闭大画面，交由地图内常规演出（轻俯冲 + 精简底边战报条）；
 * - player_only（默认）：玩家主动交战展开大剧场；
 * - all：玩家与视野内 AI 交战均展开大剧场。
 */
export function shouldOpenBattleTheater(
  mode: BattleAnimationMode,
  isPlayerTurn: boolean,
  isFastAi = false
): boolean {
  if (isFastAi || mode === 'off') {
    return false;
  }
  if (mode === 'all') {
    return true;
  }
  return isPlayerTurn;
}

/**
 * 判断本次交火是否应触发 3D Walk-In 俯冲战地机位（纯函数）：
 * - AI 回合绝不俯冲（避免敌方连续行动导致晕镜头与拖慢节奏）；
 * - player_dive（默认）：玩家每次主动攻击均平滑俯冲；
 * - dramatic_only：仅重创(>=55%)、击杀、Boss/管线攻坚或 CO 技能激活时俯冲；
 * - off：全程保持战术俯视视角。
 */
export function shouldTriggerBattleDive(
  mode: BattleCameraMode,
  isPlayerTurn: boolean,
  meta: {
    readonly damage: number;
    readonly targetKilled: boolean;
    readonly attackerKilled: boolean;
    readonly isBossOrSeam: boolean;
    readonly hasActivePower: boolean;
  }
): boolean {
  if (!isPlayerTurn || mode === 'off') {
    return false;
  }
  if (mode === 'player_dive') {
    return true;
  }
  return (
    meta.targetKilled ||
    meta.attackerKilled ||
    meta.damage >= 55 ||
    meta.isBossOrSeam ||
    meta.hasActivePower
  );
}

/**
 * 计算一次指令的清晰分阶段演出时间轴（纯函数，供音效、3D 特效、血量/减员切换与变灰同步驱动）：
 * 移动 → [可选：3D 俯冲入场与瞄准前摇] → 进攻方开火 → 防御方受击（减员） → 防御方反击 → 进攻方受击（减员） → 结算变灰（镜头拉回）。
 */
export function computeBattleTimeline(
  prevState: GameState,
  _nextState: GameState,
  cmd: Command,
  events: readonly DomainEvent[],
  isFastAi = false,
  options?: BattleTimelineOptions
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
      hasDive: false,
      hasTheater: false,
      attackerId: unitId,
      attackerEndPos: 'path' in cmd && cmd.path.length > 0 ? cmd.path[cmd.path.length - 1]! : null,
      defenderId: null,
      moveDurationMs,
      diveInStartMs: null,
      diveInDurationMs: 0,
      theaterOpenMs: null,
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
  const hasTheater = Boolean(options?.enableTheater && !isFastAi);
  const hasDive = !hasTheater && Boolean(options?.enableDive && !isFastAi);
  const diveInDurationMs = hasDive ? BATTLE_DIVE_IN_MS : 0;
  const diveInStartMs = hasDive ? moveDurationMs : null;
  const theaterOpenMs = hasTheater ? moveDurationMs : null;

  const aimLeadMs = hasTheater
    ? moveDurationMs + BATTLE_THEATER_INTRO_MS + BATTLE_THEATER_ATK_CALLOUT_MS
    : hasDive
      ? moveDurationMs + diveInDurationMs
      : hasMove
        ? moveDurationMs
        : Math.round(70 * scale);
  const flightMs = hasTheater
    ? options?.isIndirect
      ? 560
      : 480
    : options?.isIndirect
      ? 290
      : 210;
  const attackerFireMs = aimLeadMs;
  const defenderHitMs = attackerFireMs + Math.round(flightMs * scale);
  const defenderHitHoldMs = Math.round(
    (hasTheater ? BATTLE_THEATER_DEF_REACT_HOLD_MS : hasDive ? 410 : 380) * scale
  );

  const stages: Array<{ readonly atMs: number; readonly stage: BattleVisualStage }> = [];
  if (hasMove) {
    stages.push({ atMs: 0, stage: 'moving' });
  }
  if (hasTheater && theaterOpenMs !== null) {
    stages.push({ atMs: theaterOpenMs, stage: 'theater_open' });
  } else if (hasDive && diveInStartMs !== null) {
    stages.push({ atMs: diveInStartMs, stage: 'dive_in' });
  }
  stages.push({ atMs: attackerFireMs, stage: 'attacker_fire' });
  stages.push({ atMs: defenderHitMs, stage: 'defender_hit' });

  let defenderCounterFireMs: number | null = null;
  let attackerHitMs: number | null = null;
  let settleMs: number;

  if (hasCounter) {
    defenderCounterFireMs =
      defenderHitMs +
      defenderHitHoldMs +
      Math.round((hasTheater ? BATTLE_THEATER_COUNTER_CALLOUT_MS : 70) * scale);
    attackerHitMs = defenderCounterFireMs + Math.round((hasTheater ? 460 : 210) * scale);
    settleMs =
      attackerHitMs +
      Math.round((hasTheater ? BATTLE_THEATER_ATK_REACT_HOLD_MS : hasDive ? 390 : 360) * scale);
    stages.push({ atMs: defenderCounterFireMs, stage: 'defender_counter' });
    stages.push({ atMs: attackerHitMs, stage: 'attacker_hit' });
  } else {
    // 无反击时，防方CO受击发言后给攻方CO留 540ms 简短收尾台词
    settleMs = defenderHitMs + defenderHitHoldMs + (hasTheater ? 540 : 0);
  }

  stages.push({ atMs: settleMs, stage: 'settle' });
  const totalMs =
    settleMs + Math.round((hasTheater ? BATTLE_THEATER_OUTRO_MS : hasDive ? BATTLE_DIVE_PULLOUT_MS : 220) * scale);

  return {
    isAttack: true,
    hasMove,
    hasCounter,
    hasDive,
    hasTheater,
    attackerId,
    attackerEndPos: cmd.path.length > 0 ? cmd.path[cmd.path.length - 1]! : null,
    defenderId,
    moveDurationMs,
    diveInStartMs,
    diveInDurationMs,
    theaterOpenMs,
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

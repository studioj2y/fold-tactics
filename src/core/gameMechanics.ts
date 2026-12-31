import { UNIT_DEFS } from '../data/units';
import { computeEnemyDangerZone } from './dangerZone';
import { coordKey } from './pathfinding';
import type { Coord, GameState, UnitState } from './types';

/**
 * 1) The Comeback（透明逆风振奋机制）：
 * 当某方存活兵力总价值明显落后于对手时，透明提升其 CO 战斗充能速率：
 * - 落后 ≥ 30%：+25% 充能（tier 1）
 * - 落后 ≥ 50%：+40% 充能（tier 2）
 * - 追平后自动消退至 1.0×；残局模式（puzzle）永不生效；绝不削弱领先方。
 */
export interface UnderdogResolveInfo {
  readonly tier: 0 | 1 | 2;
  readonly multiplier: number;
  readonly bonusPct: number;
  readonly deficitRatio: number;
}

export function computePlayerArmyValue(state: GameState, playerIndex: number): number {
  let total = 0;
  for (const unit of state.units) {
    if (unit.owner !== playerIndex) continue;
    const def = UNIT_DEFS[unit.type];
    total += Math.round((def.cost * Math.max(10, unit.hp)) / 100);
  }
  return total;
}

export function computeUnderdogResolve(
  state: GameState,
  playerIndex: number
): UnderdogResolveInfo {
  if (state.mode === 'puzzle' || state.rules?.coPowersDisabled || state.day < 3) {
    return { tier: 0, multiplier: 1, bonusPct: 0, deficitRatio: 0 };
  }
  const ownValue = computePlayerArmyValue(state, playerIndex);
  let maxOpponentValue = 0;
  let maxOpponentUnits = 0;
  for (const p of state.players) {
    if (p.index === playerIndex) continue;
    const val = computePlayerArmyValue(state, p.index);
    const cnt = state.units.filter((u) => u.owner === p.index).length;
    if (val > maxOpponentValue) {
      maxOpponentValue = val;
      maxOpponentUnits = cnt;
    }
  }
  // 仅在中盘（第3回合起）且敌方拥有成建制兵力（>=3 支且总值 >=18,000G）时触发，避免残局 1v1 误触发
  if (maxOpponentUnits < 3 || maxOpponentValue < 18000 || ownValue >= maxOpponentValue) {
    return { tier: 0, multiplier: 1, bonusPct: 0, deficitRatio: 0 };
  }
  const deficitRatio = (maxOpponentValue - ownValue) / maxOpponentValue;
  if (deficitRatio >= 0.5) {
    return { tier: 2, multiplier: 1.4, bonusPct: 40, deficitRatio };
  }
  if (deficitRatio >= 0.3) {
    return { tier: 1, multiplier: 1.25, bonusPct: 25, deficitRatio };
  }
  return { tier: 0, multiplier: 1, bonusPct: 0, deficitRatio };
}

/**
 * 2) The Combo Meter（单回合战术连携链）：
 * 玩家在同一回合内连续完成高价值战术战果（击毁敌军 / 占领建筑 / 破除管缝 / 单击重创≥50HP）
 * 累积连携阶梯：×2 破竹、×3 势如破竹、×4+ 折页兵仙，并给予轻量 CO 士气充能（残局模式纯视听）。
 */
export type TacticalChainReason = 'destroy' | 'capture' | 'breach' | 'heavy_strike';

export interface TacticalChainReward {
  readonly chainCount: number;
  readonly labelZh: string;
  readonly labelEn: string;
  readonly energyStars: number;
}

export function resolveTacticalChainReward(
  chainCount: number,
  isPuzzle: boolean
): TacticalChainReward {
  const clamped = Math.max(1, Math.floor(chainCount));
  if (clamped >= 4) {
    return {
      chainCount: clamped,
      labelZh: `折页兵仙 ×${clamped}`,
      labelEn: `GRAND CHAIN ×${clamped}`,
      energyStars: isPuzzle ? 0 : 0.35
    };
  }
  if (clamped === 3) {
    return {
      chainCount: clamped,
      labelZh: '势如破竹 ×3',
      labelEn: 'BLITZ CHAIN ×3',
      energyStars: isPuzzle ? 0 : 0.25
    };
  }
  if (clamped === 2) {
    return {
      chainCount: clamped,
      labelZh: '破竹连携 ×2',
      labelEn: 'CHAIN ×2',
      energyStars: isPuzzle ? 0 : 0.15
    };
  }
  return {
    chainCount: 1,
    labelZh: '首捷',
    labelEn: 'FIRST STRIKE',
    energyStars: 0
  };
}

/**
 * 3) Risk and Reward（险中求胜战地嘉奖）：
 * 当单位深入敌方威胁圈（Danger Zone）内完成建筑占领或击毁高价值敌军（>= 9,000G）时，
 * 奖励即时战地军费（安全路线依然稳妥可行，但高风险推进能获得清晰节奏红利）。
 */
export interface RiskRewardOutcome {
  readonly triggered: boolean;
  readonly kind: 'bold_capture' | 'bold_kill';
  readonly bonusFunds: number;
}

export function evaluateRiskRewardBounty(
  stateBeforeAction: GameState,
  actorPlayer: number,
  actionCoord: Coord,
  kind: 'bold_capture' | 'bold_kill',
  destroyedUnit?: Pick<UnitState, 'type'> | null
): RiskRewardOutcome {
  if (stateBeforeAction.mode === 'puzzle') {
    return { triggered: false, kind, bonusFunds: 0 };
  }
  if (kind === 'bold_kill') {
    if (!destroyedUnit || UNIT_DEFS[destroyedUnit.type].cost < 9000) {
      return { triggered: false, kind, bonusFunds: 0 };
    }
  }
  const danger = computeEnemyDangerZone(stateBeforeAction, actorPlayer);
  if (!danger.keySet.has(coordKey(actionCoord))) {
    return { triggered: false, kind, bonusFunds: 0 };
  }
  return {
    triggered: true,
    kind,
    bonusFunds: kind === 'bold_capture' ? 300 : 500
  };
}

/**
 * 4) The Closing Space（战情室可选：铁幕合围缩圈机制）：
 * 第 5 回合起每 3 回合向中心推进 1 圈煤烟警戒带，提前 1 回合在 3D 棋盘标红预告；
 * 滞留煤烟带的单位每回合初受 -15 HP 非致命侵蚀（最低保留 10 HP，杜绝被圈白毒死）。
 */
export const CLOSING_FRONTLINE_START_DAY = 5;
export const CLOSING_FRONTLINE_STEP_DAYS = 3;
export const CLOSING_FRONTLINE_EROSION_HP = 15;
export const CLOSING_FRONTLINE_MIN_HP = 10;

export interface ClosingFrontlineSnapshot {
  readonly enabled: boolean;
  readonly activeRingDepth: number;
  readonly nextRingDepth: number;
  readonly nextShrinkDay: number | null;
  readonly isWarningDay: boolean;
  readonly activeCoords: readonly Coord[];
  readonly warningCoords: readonly Coord[];
  readonly activeKeySet: ReadonlySet<string>;
}

export function computeClosingFrontline(
  state: Pick<GameState, 'day' | 'width' | 'height' | 'rules' | 'mode'>
): ClosingFrontlineSnapshot {
  const enabled = Boolean(state.rules?.closingFrontline) && state.mode !== 'puzzle';
  const emptySet = new Set<string>();
  if (!enabled) {
    return {
      enabled: false,
      activeRingDepth: 0,
      nextRingDepth: 0,
      nextShrinkDay: null,
      isWarningDay: false,
      activeCoords: [],
      warningCoords: [],
      activeKeySet: emptySet
    };
  }

  // 始终至少保留中心 4×4 决战区
  const maxRingDepth = Math.max(0, Math.floor((Math.min(state.width, state.height) - 4) / 2));
  if (maxRingDepth <= 0) {
    return {
      enabled: true,
      activeRingDepth: 0,
      nextRingDepth: 0,
      nextShrinkDay: null,
      isWarningDay: false,
      activeCoords: [],
      warningCoords: [],
      activeKeySet: emptySet
    };
  }

  const activeRingDepth =
    state.day < CLOSING_FRONTLINE_START_DAY
      ? 0
      : Math.min(
          maxRingDepth,
          Math.floor((state.day - CLOSING_FRONTLINE_START_DAY) / CLOSING_FRONTLINE_STEP_DAYS) + 1
        );

  const nextRingDepth = Math.min(maxRingDepth, activeRingDepth + 1);
  const nextShrinkDay =
    activeRingDepth >= maxRingDepth
      ? null
      : CLOSING_FRONTLINE_START_DAY + activeRingDepth * CLOSING_FRONTLINE_STEP_DAYS;
  const isWarningDay = nextShrinkDay !== null && state.day === nextShrinkDay - 1;

  const activeCoords: Coord[] = [];
  const warningCoords: Coord[] = [];
  const activeKeySet = new Set<string>();

  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const edgeDist = Math.min(x, y, state.width - 1 - x, state.height - 1 - y);
      if (edgeDist < activeRingDepth) {
        const pos = { x, y };
        activeCoords.push(pos);
        activeKeySet.add(coordKey(pos));
      } else if (isWarningDay && edgeDist === activeRingDepth) {
        warningCoords.push({ x, y });
      }
    }
  }

  return {
    enabled: true,
    activeRingDepth,
    nextRingDepth,
    nextShrinkDay,
    isWarningDay,
    activeCoords,
    warningCoords,
    activeKeySet
  };
}

/**
 * 5) So Close（真实战果接近度计算）：
 * 严格基于本局真实状态计算 0..99% 的目标达成度，绝不造假：
 * - 雷鸣号 Boss 关：按 Boss 三部件总损血占比计算；
 * - 常规 / 残局关：取「敌方 HQ 占领进度%」与「已歼灭敌军价值占比%」的真实最大值。
 */
export interface MatchCloseProgress {
  readonly percent: number;
  readonly goalLabelZh: string;
  readonly goalLabelEn: string;
  readonly detailZh: string;
  readonly detailEn: string;
}

export function computeMatchCloseProgress(state: GameState): MatchCloseProgress {
  // 1) 雷鸣号 Boss 关
  if (state.boss && state.boss.parts.length > 0) {
    let maxHp = 0;
    let remainingHp = 0;
    for (const part of state.boss.parts) {
      maxHp += Math.max(1, part.maxHp);
      remainingHp += Math.max(0, part.hp);
    }
    const dealtPct = Math.round(((maxHp - remainingHp) / Math.max(1, maxHp)) * 100);
    const percent = Math.max(0, Math.min(99, dealtPct));
    const remainPct = Math.max(1, 100 - percent);
    return {
      percent,
      goalLabelZh: '击破雷鸣号',
      goalLabelEn: 'Rail Boss Destroyed',
      detailZh: `已削弱雷鸣号 ${percent}% · 距摧毁仅差 ${remainPct}%`,
      detailEn: `${percent}% boss armor stripped · only ${remainPct}% left`
    };
  }

  // 2) 敌方 HQ 占领进度
  let hqCapturePct = 0;
  for (const row of state.tiles) {
    for (const tile of row) {
      if (tile.terrain === 'hq' && tile.owner !== null && tile.owner !== 0) {
        hqCapturePct = Math.max(hqCapturePct, Math.round((tile.captureProgress / 20) * 100));
      }
    }
  }

  // 3) 敌军歼灭价值占比（已击毁价值 / (已击毁价值 + 敌方现存价值)）
  const p0Stats = state.stats[0];
  const destroyedVal = p0Stats?.enemyValueDestroyed ?? 0;
  let survivingEnemyVal = 0;
  let survivingEnemyCount = 0;
  for (const u of state.units) {
    if (u.owner !== 0) {
      survivingEnemyCount += 1;
      survivingEnemyVal += Math.round((UNIT_DEFS[u.type].cost * Math.max(10, u.hp)) / 100);
    }
  }
  const totalEnemyPool = destroyedVal + survivingEnemyVal;
  const routPct =
    totalEnemyPool > 0 ? Math.round((destroyedVal / totalEnemyPool) * 100) : 0;

  if (hqCapturePct >= routPct && hqCapturePct > 0) {
    const percent = Math.max(0, Math.min(99, hqCapturePct));
    return {
      percent,
      goalLabelZh: '攻占敌方司令部',
      goalLabelEn: 'Capture Enemy HQ',
      detailZh: `敌方司令部占领进度 ${percent}% · 仅差临门一脚`,
      detailEn: `Enemy HQ capture at ${percent}% · one step from victory`
    };
  }

  const percent = Math.max(0, Math.min(99, routPct));
  return {
    percent,
    goalLabelZh: '肃清敌军主力',
    goalLabelEn: 'Eliminate Enemy Forces',
    detailZh:
      survivingEnemyCount > 0
        ? `已肃清敌军 ${percent}% · 敌方仅剩 ${survivingEnemyCount} 支残部`
        : `作战推进 ${percent}%`,
    detailEn:
      survivingEnemyCount > 0
        ? `${percent}% enemy force eliminated · ${survivingEnemyCount} squad(s) left`
        : `Operation progress ${percent}%`
  };
}

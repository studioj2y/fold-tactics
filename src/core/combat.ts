import type { MoveType } from './types';

/** 内部真实 HP (1..100) 转换为界面可视 HP (1..10) */
export function visualHp(hp: number): number {
  if (hp <= 0) {
    return 0;
  }
  return Math.min(10, Math.ceil(hp / 10));
}

export interface DamageCalcParams {
  /** 基础伤害百分比（查表得来） */
  readonly baseDamage: number;
  /** 攻方综合攻击修正（基准 100） */
  readonly atkPct: number;
  /** 攻方幸运随机整数（默认 0..9） */
  readonly luck: number;
  /** 攻方当前真实 HP (1..100) */
  readonly attackerHp: number;
  /** 守方当前真实 HP (1..100) */
  readonly defenderHp: number;
  /** 守方综合防御修正（基准 100） */
  readonly defPct: number;
  /** 守方所在格地形星级 (0..4) */
  readonly terrainStars: number;
  /** 守方移动类型，AIR 恒无视地形防御 */
  readonly defenderMoveType: MoveType;
}

/**
 * 依据 GDD v0.2 第 4.2 节计算单次交火造成的实际 HP 伤害（向下取整并钳制至守方剩余 HP）。
 */
export function calculateDamage(params: DamageCalcParams): number {
  const hpA = visualHp(params.attackerHp);
  const hpD = visualHp(params.defenderHp);
  if (hpA <= 0 || hpD <= 0 || params.baseDamage <= 0) {
    return 0;
  }

  const starsD = params.defenderMoveType === 'AIR' ? 0 : params.terrainStars;
  const offenseTerm = params.baseDamage * (params.atkPct / 100) + params.luck;
  const defenseFactor = Math.max(0, (200 - (params.defPct + starsD * hpD)) / 100);
  const raw = offenseTerm * (hpA / 10) * defenseFactor;

  return Math.max(0, Math.min(params.defenderHp, Math.floor(raw)));
}

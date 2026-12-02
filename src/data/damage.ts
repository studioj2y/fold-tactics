import type { UnitTypeId } from '../core/types';

type DamageRow = Readonly<Record<UnitTypeId, number | null>>;

const EMPTY_ROW: DamageRow = {
  INF: null,
  EXO: null,
  SCT: null,
  SUP: null,
  LT: null,
  HOV: null,
  WLK: null,
  LEV: null,
  HOW: null,
  KAT: null,
  FLK: null,
  GUN: null
};

/** 主武器基础伤害表（GDD v0.2 第 4.3 节） */
export const PRIMARY_DAMAGE_TABLE: Readonly<Record<UnitTypeId, DamageRow>> = {
  INF: { INF: 55, EXO: 45, SCT: 12, SUP: 14, LT: 5, HOV: 6, WLK: 1, LEV: 1, HOW: 15, KAT: 25, FLK: 5, GUN: 7 },
  EXO: { INF: null, EXO: null, SCT: 85, SUP: 75, LT: 55, HOV: 60, WLK: 20, LEV: 10, HOW: 70, KAT: 85, FLK: 65, GUN: null },
  SCT: { INF: 70, EXO: 65, SCT: 35, SUP: 45, LT: 6, HOV: 8, WLK: 1, LEV: 1, HOW: 45, KAT: 55, FLK: 4, GUN: 12 },
  SUP: EMPTY_ROW,
  LT: { INF: null, EXO: null, SCT: 85, SUP: 75, LT: 55, HOV: 60, WLK: 20, LEV: 10, HOW: 70, KAT: 85, FLK: 65, GUN: null },
  HOV: { INF: null, EXO: null, SCT: 95, SUP: 90, LT: 70, HOV: 65, WLK: 35, LEV: 15, HOW: 90, KAT: 95, FLK: 85, GUN: null },
  WLK: { INF: null, EXO: null, SCT: 105, SUP: 105, LT: 85, HOV: 90, WLK: 55, LEV: 25, HOW: 105, KAT: 105, FLK: 105, GUN: null },
  LEV: { INF: null, EXO: null, SCT: 195, SUP: 195, LT: 180, HOV: 185, WLK: 125, LEV: 65, HOW: 195, KAT: 195, FLK: 195, GUN: null },
  HOW: { INF: 90, EXO: 85, SCT: 80, SUP: 70, LT: 70, HOV: 75, WLK: 45, LEV: 20, HOW: 75, KAT: 80, FLK: 75, GUN: null },
  KAT: { INF: 95, EXO: 90, SCT: 90, SUP: 80, LT: 80, HOV: 85, WLK: 55, LEV: 30, HOW: 80, KAT: 85, FLK: 85, GUN: null },
  FLK: { INF: 105, EXO: 105, SCT: 60, SUP: 50, LT: 25, HOV: 30, WLK: 10, LEV: 1, HOW: 50, KAT: 45, FLK: 45, GUN: 120 },
  GUN: { INF: null, EXO: null, SCT: 55, SUP: 60, LT: 55, HOV: 60, WLK: 30, LEV: 22, HOW: 65, KAT: 65, FLK: 25, GUN: null }
};

/** 副武器基础伤害表（无限弹药；主武器无对目标伤或弹药耗尽时启用，见 GDD v0.2 第 4.3/4.4 节） */
export const SECONDARY_DAMAGE_TABLE: Readonly<Partial<Record<UnitTypeId, DamageRow>>> = {
  EXO: { INF: 65, EXO: 55, SCT: 18, SUP: 20, LT: 6, HOV: 6, WLK: 1, LEV: 1, HOW: 32, KAT: 35, FLK: 6, GUN: 9 },
  LT: { INF: 75, EXO: 70, SCT: 40, SUP: 45, LT: 6, HOV: 7, WLK: 1, LEV: 1, HOW: 45, KAT: 55, FLK: 5, GUN: 10 },
  HOV: { INF: 85, EXO: 80, SCT: 40, SUP: 45, LT: 6, HOV: 7, WLK: 1, LEV: 1, HOW: 45, KAT: 55, FLK: 5, GUN: 12 },
  WLK: { INF: 105, EXO: 95, SCT: 45, SUP: 50, LT: 8, HOV: 9, WLK: 1, LEV: 1, HOW: 45, KAT: 55, FLK: 7, GUN: 15 },
  LEV: { INF: 135, EXO: 125, SCT: 65, SUP: 65, LT: 10, HOV: 12, WLK: 3, LEV: 1, HOW: 65, KAT: 75, FLK: 17, GUN: 22 },
  GUN: { INF: 75, EXO: 75, SCT: 30, SUP: 20, LT: 6, HOV: 7, WLK: 1, LEV: 1, HOW: 25, KAT: 35, FLK: 6, GUN: 65 }
};

export interface BaseDamageLookup {
  readonly base: number;
  readonly usesAmmo: boolean;
}

export function getBaseDamage(
  attacker: UnitTypeId,
  defender: UnitTypeId,
  hasAmmo: boolean
): BaseDamageLookup | null {
  if (hasAmmo) {
    const primary = PRIMARY_DAMAGE_TABLE[attacker][defender];
    if (primary !== null) {
      return { base: primary, usesAmmo: true };
    }
  }
  const secondaryRow = SECONDARY_DAMAGE_TABLE[attacker];
  if (secondaryRow) {
    const secondary = secondaryRow[defender];
    if (secondary !== null) {
      return { base: secondary, usesAmmo: false };
    }
  }
  return null;
}

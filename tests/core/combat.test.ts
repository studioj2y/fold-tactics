import { describe, expect, it } from 'vitest';
import { calculateDamage, createRng, visualHp } from '../../src/core';
import { CO_DEFS } from '../../src/data/cos';
import { getBaseDamage } from '../../src/data/damage';
import { TERRAIN_DEFS } from '../../src/data/terrain';
import { UNIT_DEFS } from '../../src/data/units';

describe('createRng', () => {
  it('produces identical sequences for identical seeds', () => {
    const a = createRng(123456);
    const b = createRng(123456);
    const seqA = Array.from({ length: 10 }, () => a.nextInt(0, 9));
    const seqB = Array.from({ length: 10 }, () => b.nextInt(0, 9));

    expect(seqA).toEqual(seqB);
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(9);
    }
  });
});

describe('GDD v0.2 data tables', () => {
  it('defines all 12 units, 14 terrains, and 12 commanders', () => {
    expect(Object.keys(UNIT_DEFS)).toHaveLength(12);
    expect(Object.keys(TERRAIN_DEFS)).toHaveLength(14);
    expect(Object.keys(CO_DEFS)).toHaveLength(12);

    expect(UNIT_DEFS.HOV.move).toBe(6);
    expect(UNIT_DEFS.LEV.noDrawbridge).toBe(true);
    expect(TERRAIN_DEFS.mountain.moveCost.EXO).toBe(1);
    expect(TERRAIN_DEFS.mountain.moveCost.WALK).toBeNull();
    expect(TERRAIN_DEFS.river.moveCost.HOVER).toBe(1);
    expect(TERRAIN_DEFS.mud.moveCost.HOVER).toBe(1);
  });

  it('resolves primary and secondary weapons correctly', () => {
    expect(getBaseDamage('LT', 'LT', true)).toEqual({ base: 55, usesAmmo: true });
    expect(getBaseDamage('LT', 'LT', false)).toEqual({ base: 6, usesAmmo: false });
    expect(getBaseDamage('LT', 'INF', true)).toEqual({ base: 75, usesAmmo: false });
    expect(getBaseDamage('HOW', 'GUN', true)).toBeNull();
    expect(getBaseDamage('SUP', 'INF', true)).toBeNull();
  });
});

describe('calculateDamage (GDD v0.2 section 4.2 & 4.5)', () => {
  it('converts internal 1..100 HP to 1..10 visual HP', () => {
    expect(visualHp(0)).toBe(0);
    expect(visualHp(1)).toBe(1);
    expect(visualHp(40)).toBe(4);
    expect(visualHp(48)).toBe(5);
    expect(visualHp(100)).toBe(10);
  });

  it('matches GDD v0.2 worked example (LT vs LT in forest + counterattack)', () => {
    const base = getBaseDamage('LT', 'LT', true)?.base ?? 0;
    expect(base).toBe(55);

    const minAtkDmg = calculateDamage({
      baseDamage: base,
      atkPct: 120,
      luck: 0,
      attackerHp: 100,
      defenderHp: 100,
      defPct: 100,
      terrainStars: TERRAIN_DEFS.forest.stars,
      defenderMoveType: UNIT_DEFS.LT.moveType
    });
    const maxAtkDmg = calculateDamage({
      baseDamage: base,
      atkPct: 120,
      luck: 9,
      attackerHp: 100,
      defenderHp: 100,
      defPct: 100,
      terrainStars: TERRAIN_DEFS.forest.stars,
      defenderMoveType: UNIT_DEFS.LT.moveType
    });
    expect(minAtkDmg).toBe(52);
    expect(maxAtkDmg).toBe(60);

    const counterMin = calculateDamage({
      baseDamage: base,
      atkPct: 100,
      luck: 0,
      attackerHp: 48,
      defenderHp: 100,
      defPct: 100,
      terrainStars: TERRAIN_DEFS.plain.stars,
      defenderMoveType: UNIT_DEFS.LT.moveType
    });
    const counterMax = calculateDamage({
      baseDamage: base,
      atkPct: 100,
      luck: 9,
      attackerHp: 48,
      defenderHp: 100,
      defPct: 100,
      terrainStars: TERRAIN_DEFS.plain.stars,
      defenderMoveType: UNIT_DEFS.LT.moveType
    });
    expect(counterMin).toBe(24);
    expect(counterMax).toBe(28);
  });

  it('ignores terrain stars for AIR units', () => {
    const base = getBaseDamage('FLK', 'GUN', true)?.base ?? 0;
    const onMountain = calculateDamage({
      baseDamage: base,
      atkPct: 100,
      luck: 0,
      attackerHp: 100,
      defenderHp: 100,
      defPct: 100,
      terrainStars: TERRAIN_DEFS.mountain.stars,
      defenderMoveType: UNIT_DEFS.GUN.moveType
    });
    const onRoad = calculateDamage({
      baseDamage: base,
      atkPct: 100,
      luck: 0,
      attackerHp: 100,
      defenderHp: 100,
      defPct: 100,
      terrainStars: TERRAIN_DEFS.road.stars,
      defenderMoveType: UNIT_DEFS.GUN.moveType
    });
    expect(onMountain).toBe(100);
    expect(onRoad).toBe(100);
  });
});

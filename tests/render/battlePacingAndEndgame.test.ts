import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyCommand, createInitialStateFromMap } from '../../src/core/engine';
import type { CoId, Command, MapSpec } from '../../src/core/types';
import { CO_DEFS } from '../../src/data/cos';
import { CO_BATTLE_LINES, pickCoBattleLine } from '../../src/data/coBattleLines';
import { pickCoEndgameSpeech } from '../../src/data/coEndgameSpeeches';
import {
  buildStagedVisualState,
  computeBattleTimeline,
  shouldOpenBattleTheater,
  shouldTriggerBattleDive
} from '../../src/render/battlePacing';
import {
  computeSquadDisplayCounts,
  resolveTheaterTerrainProps
} from '../../src/ui/combatCutaway';
import {
  detectRecommendedQualityPreset,
  isIntegratedOrLowPowerGpu
} from '../../src/render/MacroPostPipeline';
import {
  DEFAULT_USER_PREFERENCES,
  hasSavedQualityPreset,
  loadUserPreferences,
  USER_PREFS_STORAGE_KEY
} from '../../src/ui/userPreferences';
import { resolveCoCutoutPortraitUrl } from '../../src/ui/portraitResolver';
import {
  CAMPAIGN_POLAROIDS,
  getMissionPolaroidSpec,
  isMissionPolaroidUnlocked,
  localizeMissionPolaroid
} from '../../src/data/polaroids';

function makeDuelMap(): MapSpec {
  return {
    id: 'test_duel_pacing',
    name: 'Test Duel',
    mode: 'skirmish',
    size: [6, 4],
    rows: ['......', '......', '......', '......'],
    players: [
      { faction: 'crimson', cos: ['blaze', 'claudia'], funds: 1000, ai: null },
      { faction: 'soot', cos: ['cinder'], funds: 1000, ai: 'dionysus_v2' }
    ],
    units: [
      { owner: 0, type: 'LT', pos: [1, 1], hp: 100 },
      { owner: 1, type: 'LT', pos: [3, 1], hp: 100 }
    ]
  };
}

describe('Battle pacing staged visual state machine', () => {
  it('separates moving, attacker_fire, defender_hit, defender_counter, attacker_hit, and settle strictly', () => {
    const prev = createInitialStateFromMap(makeDuelMap(), 1234, { fixedZeroLuck: true });
    const atk = prev.units.find((u) => u.owner === 0)!;
    const def = prev.units.find((u) => u.owner === 1)!;
    const cmd: Command = {
      type: 'Attack',
      unitId: atk.id,
      path: [
        { x: 1, y: 1 },
        { x: 2, y: 1 }
      ],
      target: { x: 3, y: 1 }
    };
    const { state: next, events } = applyCommand(prev, cmd);
    const timeline = computeBattleTimeline(prev, next, cmd, events, false);
    expect(timeline).not.toBeNull();
    expect(timeline!.isAttack).toBe(true);
    expect(timeline!.hasMove).toBe(true);
    expect(timeline!.hasCounter).toBe(true);
    expect(timeline!.attackerFireMs).toBeGreaterThan(0);
    expect(timeline!.defenderHitMs).toBeGreaterThan(timeline!.attackerFireMs);
    expect(timeline!.defenderCounterFireMs!).toBeGreaterThan(timeline!.defenderHitMs);
    expect(timeline!.attackerHitMs!).toBeGreaterThan(timeline!.defenderCounterFireMs!);
    expect(timeline!.settleMs).toBeGreaterThan(timeline!.attackerHitMs!);
    expect(timeline!.totalMs).toBeGreaterThan(timeline!.settleMs);

    // 1) moving: attacker stays colorful (acted=false) & pre-hit HP; defender stays pre-hit HP
    const sMoving = buildStagedVisualState(prev, next, timeline!, 'moving');
    expect(sMoving.units.find((u) => u.id === atk.id)?.acted).toBe(false);
    expect(sMoving.units.find((u) => u.id === atk.id)?.hp).toBe(100);
    expect(sMoving.units.find((u) => u.id === def.id)?.hp).toBe(100);

    // 2) attacker_fire: still pre-hit HP on both sides, attacker still colorful
    const sFire = buildStagedVisualState(prev, next, timeline!, 'attacker_fire');
    expect(sFire.units.find((u) => u.id === def.id)?.hp).toBe(100);
    expect(sFire.units.find((u) => u.id === atk.id)?.acted).toBe(false);

    // 3) defender_hit: defender drops HP immediately, attacker still pre-counter HP & colorful
    const sDefHit = buildStagedVisualState(prev, next, timeline!, 'defender_hit');
    const nextDefHp = next.units.find((u) => u.id === def.id)!.hp;
    expect(nextDefHp).toBeLessThan(100);
    expect(sDefHit.units.find((u) => u.id === def.id)?.hp).toBe(nextDefHp);
    expect(sDefHit.units.find((u) => u.id === atk.id)?.hp).toBe(100);
    expect(sDefHit.units.find((u) => u.id === atk.id)?.acted).toBe(false);

    // 4) attacker_hit: attacker drops counter HP, still colorful until settle
    const sAtkHit = buildStagedVisualState(prev, next, timeline!, 'attacker_hit');
    const nextAtkHp = next.units.find((u) => u.id === atk.id)!.hp;
    expect(nextAtkHp).toBeLessThan(100);
    expect(sAtkHit.units.find((u) => u.id === atk.id)?.hp).toBe(nextAtkHp);
    expect(sAtkHit.units.find((u) => u.id === atk.id)?.acted).toBe(false);

    // 5) settle: attacker finally grays out (acted=true)
    const sSettle = buildStagedVisualState(prev, next, timeline!, 'settle');
    expect(sSettle.units.find((u) => u.id === atk.id)?.acted).toBe(true);
  });

  it('keeps moving non-attack units colorful until settle', () => {
    const prev = createInitialStateFromMap(makeDuelMap(), 1234, { fixedZeroLuck: true });
    const atk = prev.units.find((u) => u.owner === 0)!;
    const cmd: Command = {
      type: 'Wait',
      unitId: atk.id,
      path: [
        { x: 1, y: 1 },
        { x: 1, y: 2 }
      ]
    };
    const { state: next, events } = applyCommand(prev, cmd);
    const timeline = computeBattleTimeline(prev, next, cmd, events, false);
    expect(timeline).not.toBeNull();
    expect(timeline!.isAttack).toBe(false);
    const sMoving = buildStagedVisualState(prev, next, timeline!, 'moving');
    expect(sMoving.units.find((u) => u.id === atk.id)?.acted).toBe(false);
    const sSettle = buildStagedVisualState(prev, next, timeline!, 'settle');
    expect(sSettle.units.find((u) => u.id === atk.id)?.acted).toBe(true);
  });

  it('inserts dive_in stage when walk-in battle dive is enabled and never dives on AI turns', () => {
    expect(
      shouldTriggerBattleDive('player_dive', true, {
        damage: 25,
        targetKilled: false,
        attackerKilled: false,
        isBossOrSeam: false,
        hasActivePower: false
      })
    ).toBe(true);
    expect(
      shouldTriggerBattleDive('player_dive', false, {
        damage: 99,
        targetKilled: true,
        attackerKilled: false,
        isBossOrSeam: true,
        hasActivePower: true
      })
    ).toBe(false);
    expect(
      shouldTriggerBattleDive('dramatic_only', true, {
        damage: 30,
        targetKilled: false,
        attackerKilled: false,
        isBossOrSeam: false,
        hasActivePower: false
      })
    ).toBe(false);
    expect(
      shouldTriggerBattleDive('dramatic_only', true, {
        damage: 70,
        targetKilled: false,
        attackerKilled: false,
        isBossOrSeam: false,
        hasActivePower: false
      })
    ).toBe(true);
    expect(
      shouldTriggerBattleDive('off', true, {
        damage: 99,
        targetKilled: true,
        attackerKilled: true,
        isBossOrSeam: true,
        hasActivePower: true
      })
    ).toBe(false);

    const prev = createInitialStateFromMap(makeDuelMap(), 1234, { fixedZeroLuck: true });
    const atk = prev.units.find((u) => u.owner === 0)!;
    const cmd: Command = {
      type: 'Attack',
      unitId: atk.id,
      path: [
        { x: 1, y: 1 },
        { x: 2, y: 1 }
      ],
      target: { x: 3, y: 1 }
    };
    const { state: next, events } = applyCommand(prev, cmd);
    const diveTimeline = computeBattleTimeline(prev, next, cmd, events, false, {
      enableDive: true,
      isIndirect: false
    });
    expect(diveTimeline).not.toBeNull();
    expect(diveTimeline!.hasDive).toBe(true);
    expect(diveTimeline!.diveInStartMs).toBe(diveTimeline!.moveDurationMs);
    expect(diveTimeline!.attackerFireMs).toBeGreaterThan(diveTimeline!.moveDurationMs);
    expect(diveTimeline!.stages.some((s) => s.stage === 'dive_in')).toBe(true);
    const sDive = buildStagedVisualState(prev, next, diveTimeline!, 'dive_in');
    expect(sDive.units.find((u) => u.id === atk.id)?.acted).toBe(false);

    // Full-stage Pop-Up Battle Theater pacing & squad casualties
    expect(shouldOpenBattleTheater('player_only', true, false)).toBe(true);
    expect(shouldOpenBattleTheater('player_only', false, false)).toBe(false);
    expect(shouldOpenBattleTheater('all', false, false)).toBe(true);
    expect(shouldOpenBattleTheater('all', false, true)).toBe(false);
    expect(shouldOpenBattleTheater('off', true, false)).toBe(false);

    const theaterTimeline = computeBattleTimeline(prev, next, cmd, events, false, {
      enableTheater: true,
      enableDive: true,
      isIndirect: false
    });
    expect(theaterTimeline!.hasTheater).toBe(true);
    expect(theaterTimeline!.hasDive).toBe(false);
    expect(theaterTimeline!.theaterOpenMs).toBe(theaterTimeline!.moveDurationMs);
    expect(theaterTimeline!.stages.some((s) => s.stage === 'theater_open')).toBe(true);

    expect(computeSquadDisplayCounts('unit', 'LT', 100, 20, 100)).toEqual({
      maxSlots: 5,
      beforeCount: 5,
      afterCount: 1,
      lostCount: 4
    });
    expect(computeSquadDisplayCounts('unit', 'HOW', 100, 0, 100)).toEqual({
      maxSlots: 3,
      beforeCount: 3,
      afterCount: 0,
      lostCount: 3
    });
    expect(computeSquadDisplayCounts('unit', 'LEV', 100, 40, 100).maxSlots).toBe(1);
    expect(resolveTheaterTerrainProps('forest', 'neutral')).toHaveLength(3);
    expect(resolveTheaterTerrainProps('hq', 'crimson')).toEqual(['./assets/paper/terrain/hq_crimson.png']);

    // Verify all 12 COs have complete bilingual battle callout/reaction lines with cog-only & anti-spoiler discipline
    const allCos = Object.keys(CO_DEFS) as CoId[];
    expect(Object.keys(CO_BATTLE_LINES)).toHaveLength(12);
    for (const coId of allCos) {
      for (const cat of [
        'attack',
        'attackHeavy',
        'hurtLight',
        'hurtHeavy',
        'counterCallout',
        'aftermathWin'
      ] as const) {
        const zh = pickCoBattleLine(coId, cat, 'zh-CN', 1);
        const en = pickCoBattleLine(coId, cat, 'en-US', 2);
        expect(zh && zh.length >= 6).toBe(true);
        expect(en && en.length >= 6).toBe(true);
        if (coId !== 'cog') {
          expect(zh).not.toContain('小家伙');
          expect(en!.toLowerCase()).not.toContain('little one');
        }
      }
    }
  });
});

describe('Quality preset migration, Extra tier & low-end auto-detection', () => {
  it('migrates legacy high quality preference to extra and detects saved preference flag', () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      }
    } as unknown as Storage;

    expect(DEFAULT_USER_PREFERENCES.qualityPreset).toBe('extra');
    expect(hasSavedQualityPreset(mockStorage)).toBe(false);

    store.set(USER_PREFS_STORAGE_KEY, JSON.stringify({ qualityPreset: 'high' }));
    expect(hasSavedQualityPreset(mockStorage)).toBe(true);
    expect(loadUserPreferences(mockStorage).qualityPreset).toBe('extra');

    expect(isIntegratedOrLowPowerGpu('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)')).toBe(true);
    expect(detectRecommendedQualityPreset('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)', false)).toBe('standard');
    expect(detectRecommendedQualityPreset('ANGLE (NVIDIA, GeForce RTX 4080)', false)).toBe('extra');
    expect(detectRecommendedQualityPreset('Google SwiftShader', false)).toBe('eco');
  });
});

describe('Participating CO endgame speeches & papercut cutout portraits', () => {
  it('covers all 12 COs with distinct bilingual victory and defeat speeches and adheres to anti-spoiler rules', () => {
    const allCos = Object.keys(CO_DEFS) as CoId[];
    expect(allCos).toHaveLength(12);

    for (const coId of allCos) {
      for (const locale of ['zh-CN', 'en-US'] as const) {
        const winLine = pickCoEndgameSpeech([coId], true, locale, 0.13);
        const loseLine = pickCoEndgameSpeech([coId], false, locale, 0.41);
        expect(winLine.coId).toBe(coId);
        expect(loseLine.coId).toBe(coId);
        expect(winLine.text.length).toBeGreaterThan(10);
        expect(loseLine.text.length).toBeGreaterThan(10);
        // Zero CJK leaks in English speeches
        if (locale === 'en-US') {
          expect(/[\u4e00-\u9fff]/.test(winLine.text)).toBe(false);
          expect(/[\u4e00-\u9fff]/.test(loseLine.text)).toBe(false);
        }
        // Anti-spoiler: Ariel speech never leaks Syndicate / Boss / Zero codename
        if (coId === 'ariel') {
          expect(/辛迪加|灰烬男爵|齿轮夫人|零号|Syndicate|Zero/i.test(winLine.text)).toBe(false);
          expect(/辛迪加|灰烬男爵|齿轮夫人|零号|Syndicate|Zero/i.test(loseLine.text)).toBe(false);
        }
        // Voice discipline: only Cog uses "小家伙" / "little one"
        if (coId !== 'cog') {
          expect(winLine.text).not.toContain('小家伙');
          expect(loseLine.text).not.toContain('小家伙');
          expect(winLine.text.toLowerCase()).not.toContain('little one');
          expect(loseLine.text.toLowerCase()).not.toContain('little one');
        }
      }
    }
  });

  it('ships all 60 transparent papercut cutout portraits on disk and resolves clean URLs', () => {
    const cutoutDir = path.resolve(process.cwd(), 'public', 'assets', 'portraits_cutout');
    const files = fs.readdirSync(cutoutDir).filter((f) => f.endsWith('.webp'));
    expect(files.length).toBe(60);
    expect(resolveCoCutoutPortraitUrl('ariel', 'happy')).toBe('/assets/portraits_cutout/ariel_happy.webp');
    expect(resolveCoCutoutPortraitUrl('blaze', 'default')).toBe('/assets/portraits_cutout/blaze.webp');
  });

  it('ships bespoke illustrated Polaroids for all 11 campaign missions with unlock gating and bilingual copy', () => {
    expect(CAMPAIGN_POLAROIDS).toHaveLength(11);
    const polaroidDir = path.resolve(process.cwd(), 'public', 'assets', 'polaroids');
    for (const spec of CAMPAIGN_POLAROIDS) {
      const filePath = path.join(polaroidDir, `${spec.mapId}.webp`);
      expect(fs.existsSync(filePath)).toBe(true);
      expect(fs.statSync(filePath).size).toBeGreaterThan(5000);
      expect(getMissionPolaroidSpec(spec.mapId)?.id).toBe(spec.id);

      const en = localizeMissionPolaroid(spec, 'en-US');
      const zh = localizeMissionPolaroid(spec, 'zh-CN');
      expect(zh.caption.length).toBeGreaterThan(10);
      expect(en.caption.length).toBeGreaterThan(10);
      expect(/[\u4e00-\u9fff]/.test(en.title)).toBe(false);
      expect(/[\u4e00-\u9fff]/.test(en.location)).toBe(false);
      expect(/[\u4e00-\u9fff]/.test(en.caption)).toBe(false);

      expect(isMissionPolaroidUnlocked(spec.mapId, {}, false)).toBe(false);
      expect(isMissionPolaroidUnlocked(spec.mapId, {}, true)).toBe(true);
      expect(
        isMissionPolaroidUnlocked(
          spec.mapId,
          {
            [spec.mapId]: {
              bestRank: 'S',
              bestScore: 300,
              bestDays: 4
            }
          },
          false
        )
      ).toBe(true);
    }
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyCommand, createInitialStateFromMap } from '../../src/core/engine';
import { INTERLUDES, getInterludeById } from '../../src/data/interludes';
import { TAG_BOND_LORE_ENTRIES, resolveSupportSkitLines } from '../../src/data/loreArchive';
import { CAMPAIGN_MAPS, getBuiltinMap } from '../../src/data/maps';
import { buildCombatCutawayEvent, resolveUnitStickerUrl } from '../../src/ui/combatCutaway';
import {
  INTERLUDE_BACKDROP_IDS,
  isInterludeUnlocked,
  resolveInterludeBackdropUrl
} from '../../src/ui/interludeProgress';
import {
  DEFAULT_USER_PREFERENCES,
  loadUserPreferences,
  saveUserPreferences
} from '../../src/ui/userPreferences';

const ORDERED_CAMPAIGN_IDS = CAMPAIGN_MAPS.map((m) => m.id);

const FORBIDDEN_ARIEL_PRE_2_3_TOKENS = [
  '白羽传令号',
  '白羽',
  '封存',
  '机密',
  '前代王牌',
  '传奇战术官'
];

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, val: string) => {
      store.set(key, val);
    }
  };
}

describe('M6.1 & M6.3: Interlude backdrops, replay unlock, skit choice echoes & combat cutaway', () => {
  it('ships all 7 WebP interlude backdrop assets on disk and resolves clean URLs', () => {
    const assetsDir = path.resolve(process.cwd(), 'public', 'assets', 'interludes');
    expect(INTERLUDE_BACKDROP_IDS).toHaveLength(7);

    for (const backdropId of INTERLUDE_BACKDROP_IDS) {
      expect(resolveInterludeBackdropUrl(backdropId)).toBe(`./assets/interludes/${backdropId}.webp`);
      const fullPath = path.join(assetsDir, `${backdropId}.webp`);
      expect(fs.existsSync(fullPath), `Missing backdrop asset: ${fullPath}`).toBe(true);
      const stat = fs.statSync(fullPath);
      expect(stat.size).toBeGreaterThan(20_000);
    }
  });

  it('computes interlude manual replay unlocks accurately across campaign progression', () => {
    const i0 = getInterludeById('interlude_0')!;
    const i1 = getInterludeById('interlude_1')!;
    const epilogue = getInterludeById('interlude_epilogue')!;

    // Fresh save: only I0 is unlocked by default
    expect(isInterludeUnlocked(i0, {}, [], ORDERED_CAMPAIGN_IDS, false)).toBe(true);
    expect(isInterludeUnlocked(i1, {}, [], ORDERED_CAMPAIGN_IDS, false)).toBe(false);
    expect(isInterludeUnlocked(epilogue, {}, [], ORDERED_CAMPAIGN_IDS, false)).toBe(false);

    // Clearing 0-1 unlocks I1 (beforeMapId: prologue_0_2)
    const after01 = { prologue_0_1: { bestScore: 280, bestRank: 'S' as const, bestDays: 4 } };
    expect(isInterludeUnlocked(i1, after01, [], ORDERED_CAMPAIGN_IDS, false)).toBe(true);
    expect(isInterludeUnlocked(epilogue, after01, [], ORDERED_CAMPAIGN_IDS, false)).toBe(false);

    // Seen list also unlocks replay
    expect(isInterludeUnlocked(i1, {}, ['interlude_1'], ORDERED_CAMPAIGN_IDS, false)).toBe(true);

    // Clearing 2-4 unlocks epilogue
    const after24 = { campaign_2_4: { bestScore: 290, bestRank: 'S' as const, bestDays: 10 } };
    expect(isInterludeUnlocked(epilogue, after24, [], ORDERED_CAMPAIGN_IDS, false)).toBe(true);

    // forceUnlockAll unlocks all 12 interludes
    for (const spec of INTERLUDES) {
      expect(isInterludeUnlocked(spec, {}, [], ORDERED_CAMPAIGN_IDS, true)).toBe(true);
    }
  });

  it('injects interlude choice echoes into support skits without breaking writing & anti-spoiler rules', () => {
    const serialized = JSON.stringify(TAG_BOND_LORE_ENTRIES);
    expect(serialized).not.toContain('#000000');
    expect(serialized).not.toContain('林海炮学');

    const blazeDolly = TAG_BOND_LORE_ENTRIES.find(
      (b) => b.pair[0] === 'blaze' && b.pair[1] === 'dolly'
    );
    expect(blazeDolly?.supportSkits?.length).toBeGreaterThan(0);
    const bdSkit = blazeDolly!.supportSkits![0]!;

    const baseBd = resolveSupportSkitLines(bdSkit, {});
    expect(baseBd.matchedEchoIds).toEqual([]);
    expect(baseBd.lines).toHaveLength(3);

    const teaBd = resolveSupportSkitLines(bdSkit, { interlude_0: 'tea' });
    expect(teaBd.matchedEchoIds).toEqual(['interlude_0:tea']);
    expect(teaBd.lines).toHaveLength(4);
    expect(teaBd.lines.map((l) => l.text).join('')).toContain('大吉岭热茶');

    const briefBd = resolveSupportSkitLines(bdSkit, { interlude_0: 'briefing' });
    expect(briefBd.matchedEchoIds).toEqual(['interlude_0:briefing']);
    expect(briefBd.lines.map((l) => l.text).join('')).toContain('五页条例');

    // Early-available blaze x dolly skit must strictly avoid pre-2-3 Ariel spoiler tokens
    const allBdText = [...teaBd.lines, ...briefBd.lines].map((l) => l.text).join('\n');
    for (const token of FORBIDDEN_ARIEL_PRE_2_3_TOKENS) {
      expect(allBdText).not.toContain(token);
    }

    const claudiaSeven = TAG_BOND_LORE_ENTRIES.find(
      (b) => b.pair[0] === 'claudia' && b.pair[1] === 'seven'
    );
    const csSkit = claudiaSeven!.supportSkits![0]!;
    const auditCs = resolveSupportSkitLines(csSkit, { interlude_6: 'audit' });
    expect(auditCs.matchedEchoIds).toEqual(['interlude_6:audit']);
    expect(auditCs.lines.map((l) => l.text).join('')).toContain('红钢笔');

    const diceCs = resolveSupportSkitLines(csSkit, { interlude_6: 'dice' });
    expect(diceCs.matchedEchoIds).toEqual(['interlude_6:dice']);
    expect(diceCs.lines.map((l) => l.text).join('')).toContain('双倍利息');
  });

  it('builds deterministic combat cutaway payloads for unit combat and persists cutaway toggle preference', () => {
    const mapSpec = getBuiltinMap('prologue_0_1');
    const state = createInitialStateFromMap(mapSpec, 20261124);
    const attacker = state.units.find((u) => u.owner === 0 && u.type === 'LT')!;
    const defender = state.units.find((u) => u.owner === 1)!;

    // Position attacker adjacent to defender in a synthetic deterministic test state
    const stagedState = {
      ...state,
      units: state.units.map((u) =>
        u.id === attacker.id ? { ...u, pos: { x: defender.pos.x - 1, y: defender.pos.y }, hp: 100 } : u
      )
    };

    const res = applyCommand(stagedState, {
      type: 'Attack',
      unitId: attacker.id,
      path: [{ x: defender.pos.x - 1, y: defender.pos.y }],
      target: defender.pos
    });
    expect(res.events.some((e) => e.type === 'UnitAttacked')).toBe(true);

    const cutaway = buildCombatCutawayEvent(
      stagedState,
      res.state,
      attacker.id,
      [{ x: defender.pos.x - 1, y: defender.pos.y }],
      defender.pos,
      res.events,
      7
    );
    expect(cutaway).not.toBeNull();
    expect(cutaway!.id).toBe(7);
    expect(cutaway!.attacker.unitType).toBe('LT');
    expect(cutaway!.attacker.stickerUrl).toBe(
      resolveUnitStickerUrl('LT', stagedState.players[0]!.faction, 'right')
    );
    expect(cutaway!.defender.kind).toBe('unit');
    expect(cutaway!.damageDealt).toBeGreaterThan(0);
    expect(cutaway!.defender.hpAfter).toBeLessThan(cutaway!.defender.hpBefore);
    expect(['KO!', 'CRIT!', 'BOOM!', 'BANG!']).toContain(cutaway!.stampTag);

    // User preferences default & persistence for combatCutaway
    const storage = createMemoryStorage();
    expect(loadUserPreferences(storage).combatCutaway).toBe(true);
    saveUserPreferences({ ...DEFAULT_USER_PREFERENCES, combatCutaway: false }, storage);
    expect(loadUserPreferences(storage).combatCutaway).toBe(false);
  });
});

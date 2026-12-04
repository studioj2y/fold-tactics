import { afterEach, describe, expect, it } from 'vitest';
import type { CoId, CoPortraitVariant } from '../../src/core/types';
import { CO_DEFS } from '../../src/data/cos';
import { CAMPAIGN_MAPS } from '../../src/data/maps';
import {
  getNextCampaignFrontierId,
  isArielIdentityRevealed,
  isCampaignMapUnlocked,
  loadCampaignProgress,
  type CampaignProgressMap
} from '../../src/ui/campaignProgress';
import {
  getAvailableVariantsForCo,
  resolveCoPortraitUrl
} from '../../src/ui/portraitResolver';

const ORDERED_MAP_IDS = CAMPAIGN_MAPS.map((m) => m.id);

function makeRecord(rank: 'S' | 'A' | 'B' | 'C' = 'A', score = 250, days = 5) {
  return { bestScore: score, bestRank: rank, bestDays: days };
}

describe('Task 1: World Progression, Ariel Anti-Spoiler, Portrait Resolver & CO Power Cries', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  describe('Sequential campaign progression & legacy save tolerance', () => {
    it('unlocks only prologue_0_1 on a fresh save and progresses sequentially as maps clear', () => {
      const fresh: CampaignProgressMap = {};
      expect(isCampaignMapUnlocked('prologue_0_1', fresh, ORDERED_MAP_IDS)).toBe(true);
      expect(isCampaignMapUnlocked('prologue_0_2', fresh, ORDERED_MAP_IDS)).toBe(false);
      expect(isCampaignMapUnlocked('campaign_2_4', fresh, ORDERED_MAP_IDS)).toBe(false);
      expect(getNextCampaignFrontierId(fresh, ORDERED_MAP_IDS)).toBe('prologue_0_1');

      let progress: CampaignProgressMap = {};
      for (let i = 0; i < ORDERED_MAP_IDS.length - 1; i++) {
        const clearedId = ORDERED_MAP_IDS[i]!;
        const nextId = ORDERED_MAP_IDS[i + 1]!;
        progress = { ...progress, [clearedId]: makeRecord() };
        expect(isCampaignMapUnlocked(nextId, progress, ORDERED_MAP_IDS)).toBe(true);
        expect(getNextCampaignFrontierId(progress, ORDERED_MAP_IDS)).toBe(nextId);
        if (i + 2 < ORDERED_MAP_IDS.length) {
          expect(isCampaignMapUnlocked(ORDERED_MAP_IDS[i + 2]!, progress, ORDERED_MAP_IDS)).toBe(false);
        }
      }
    });

    it('handles legacy out-of-order saves with campaign_1_4 cleared and unlocks campaign_2_1 cleanly', () => {
      const legacySave: CampaignProgressMap = {
        prologue_0_1: makeRecord('S', 290, 3),
        campaign_1_4: makeRecord('B', 220, 8)
      };
      expect(isCampaignMapUnlocked('campaign_2_1', legacySave, ORDERED_MAP_IDS)).toBe(true);
      expect(isCampaignMapUnlocked('campaign_2_2', legacySave, ORDERED_MAP_IDS)).toBe(false);
      expect(getNextCampaignFrontierId(legacySave, ORDERED_MAP_IDS)).toBe('campaign_2_1');
    });

    it('unlocks all 11 maps when forceUnlockAll is true', () => {
      const fresh: CampaignProgressMap = {};
      expect(ORDERED_MAP_IDS).toHaveLength(11);
      for (const mapId of ORDERED_MAP_IDS) {
        expect(isCampaignMapUnlocked(mapId, fresh, ORDERED_MAP_IDS, true)).toBe(true);
      }
    });

    it('tolerates malformed or corrupted localStorage entries in ironstack_campaign_v1', () => {
      (globalThis as { window?: unknown }).window = {
        localStorage: {
          getItem: () =>
            JSON.stringify({
              prologue_0_1: { bestScore: 285, bestRank: 'S', bestDays: 3 },
              corrupt_null: null,
              corrupt_rank: { bestScore: 200, bestRank: 'Z', bestDays: 4 },
              corrupt_nan: { bestScore: null, bestRank: 'A', bestDays: 'bad' },
              campaign_1_4: { bestScore: 240, bestRank: 'B', bestDays: 7 }
            })
        }
      };

      const loaded = loadCampaignProgress();
      expect(loaded['prologue_0_1']).toEqual({ bestScore: 285, bestRank: 'S', bestDays: 3 });
      expect(loaded['campaign_1_4']).toEqual({ bestScore: 240, bestRank: 'B', bestDays: 7 });
      expect(loaded['corrupt_null']).toBeUndefined();
      expect(loaded['corrupt_rank']).toBeUndefined();
      expect(loaded['corrupt_nan']).toBeUndefined();

      (globalThis as { window?: unknown }).window = {
        localStorage: {
          getItem: () => '{broken json'
        }
      };
      expect(loadCampaignProgress()).toEqual({});
    });
  });

  describe('Ariel identity reveal gate', () => {
    it('stays false before campaign_2_3 is cleared and turns true after 2-3 or with forceUnlockAll', () => {
      const pre23: CampaignProgressMap = {
        prologue_0_1: makeRecord(),
        campaign_2_2: makeRecord()
      };
      expect(isArielIdentityRevealed(pre23, false)).toBe(false);
      expect(isArielIdentityRevealed(pre23, true)).toBe(true);

      const post23: CampaignProgressMap = {
        ...pre23,
        campaign_2_3: makeRecord('S', 295, 5)
      };
      expect(isArielIdentityRevealed(post23, false)).toBe(true);
    });
  });

  describe('5-state portrait resolver & fallback', () => {
    it('returns variant URL when present, falls back to default <coId>.webp when missing, and returns null if absent', () => {
      const manifestVariants: Readonly<Record<string, readonly CoPortraitVariant[]>> = {
        blaze: ['default', 'happy', 'serious', 'power'],
        ariel: ['default', 'power']
      };
      const basePortraits = ['blaze', 'dolly', 'ariel'];

      expect(resolveCoPortraitUrl('blaze', 'default', manifestVariants, basePortraits)).toBe(
        '/assets/portraits/blaze.webp'
      );
      expect(resolveCoPortraitUrl('blaze', 'happy', manifestVariants, basePortraits)).toBe(
        '/assets/portraits/blaze_happy.webp'
      );
      expect(resolveCoPortraitUrl('blaze', 'power', manifestVariants, basePortraits)).toBe(
        '/assets/portraits/blaze_power.webp'
      );
      // Missing variant ('shocked') falls back to default <coId>.webp
      expect(resolveCoPortraitUrl('blaze', 'shocked', manifestVariants, basePortraits)).toBe(
        '/assets/portraits/blaze.webp'
      );
      // Empty manifestVariants still falls back to basePortraits
      expect(resolveCoPortraitUrl('dolly', 'serious', manifestVariants, basePortraits)).toBe(
        '/assets/portraits/dolly.webp'
      );
      // Absent from both manifestVariants and basePortraits -> null
      expect(resolveCoPortraitUrl('zero', 'power', manifestVariants, basePortraits)).toBeNull();

      expect(getAvailableVariantsForCo('blaze', manifestVariants, basePortraits)).toEqual([
        'default',
        'happy',
        'serious',
        'power'
      ]);
      expect(getAvailableVariantsForCo('dolly', manifestVariants, basePortraits)).toEqual(['default']);
      expect(getAvailableVariantsForCo('zero', manifestVariants, basePortraits)).toEqual([]);
    });
  });

  describe('CO_DEFS powerCry coverage', () => {
    it('defines non-empty distinct cop and scop battle cries for all 12 COs', () => {
      const coIds = Object.keys(CO_DEFS) as CoId[];
      expect(coIds).toHaveLength(12);
      for (const coId of coIds) {
        const def = CO_DEFS[coId];
        expect(def.powerCry).toBeDefined();
        expect(def.powerCry?.cop.trim().length).toBeGreaterThan(0);
        expect(def.powerCry?.scop.trim().length).toBeGreaterThan(0);
        expect(def.powerCry?.cop).not.toBe(def.powerCry?.scop);
      }
    });
  });
});

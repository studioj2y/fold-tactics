import { describe, expect, it } from 'vitest';
import { getTagSynergyInfo } from '../../src/core/coRules';
import type { CoId, FactionId } from '../../src/core/types';
import { CO_DEFS } from '../../src/data/cos';
import { CAMPAIGN_MAPS } from '../../src/data/maps';
import {
  CO_ARCHIVE_DOSSIERS,
  FACTION_LORE_ENTRIES,
  getVisibleCoDossiers,
  getVisibleFactionLore,
  getVisibleTagBonds,
  TAG_BOND_LORE_ENTRIES,
  WORLD_CHRONICLE_CHAPTERS
} from '../../src/data/loreArchive';
import {
  WORLD_ATLAS_NODES,
  WORLD_ATLAS_REGIONS,
  type WorldRegionId
} from '../../src/data/worldAtlas';
import type { CampaignProgressMap } from '../../src/ui/campaignProgress';

function makeRecord(rank: 'S' | 'A' | 'B' | 'C' = 'A', score = 260, days = 5) {
  return { bestScore: score, bestRank: rank, bestDays: days };
}

const FORBIDDEN_ARIEL_PRE_2_3_TOKENS = [
  '白羽传令号',
  '白羽',
  '封存',
  '机密',
  '非作战',
  '战车',
  '座驾',
  '联合演算所',
  '加急公文',
  '最高动员令',
  '参谋批示',
  '前代王牌',
  '传奇战术官'
];

describe('Task 2: Foldland World Atlas & Battle Archive Lore', () => {
  describe('WORLD_ATLAS_REGIONS & WORLD_ATLAS_NODES', () => {
    it('defines all 5 Foldland regions with SVG paths, labelPos, and Approach C pos3dHint seams', () => {
      const expectedIds: readonly WorldRegionId[] = [
        'crimson_basin',
        'verdant_woods',
        'azure_skies',
        'amber_marsh',
        'soot_rail'
      ];
      expect(WORLD_ATLAS_REGIONS).toHaveLength(5);
      expect(WORLD_ATLAS_REGIONS.map((r) => r.id)).toEqual(expectedIds);

      for (const region of WORLD_ATLAS_REGIONS) {
        expect(region.name.trim().length).toBeGreaterThan(0);
        expect(region.summary.trim().length).toBeGreaterThan(0);
        expect(region.svgPath.trim().length).toBeGreaterThan(10);
        expect(region.labelPos).toHaveLength(2);
        expect(region.pos3dHint).toBeDefined();
        expect(region.pos3dHint).toHaveLength(3);
      }
    });

    it('defines 11 ordered mission nodes matching CAMPAIGN_MAPS IDs 1:1 with pos3dHint seams', () => {
      const expectedMapIds = CAMPAIGN_MAPS.map((m) => m.id);
      expect(WORLD_ATLAS_NODES).toHaveLength(11);
      expect(WORLD_ATLAS_NODES.map((n) => n.mapId)).toEqual(expectedMapIds);

      const regionIds = new Set(WORLD_ATLAS_REGIONS.map((r) => r.id));
      for (const node of WORLD_ATLAS_NODES) {
        expect(regionIds.has(node.regionId)).toBe(true);
        expect(node.coord2d).toHaveLength(2);
        expect(node.coord2d[0]).toBeGreaterThan(0);
        expect(node.coord2d[0]).toBeLessThan(960);
        expect(node.coord2d[1]).toBeGreaterThan(0);
        expect(node.coord2d[1]).toBeLessThan(520);
        expect(node.pos3dHint).toBeDefined();
        expect(node.pos3dHint).toHaveLength(3);
        expect(node.regionBlurb.trim().length).toBeGreaterThan(0);
        expect(node.featuredCos.length).toBeGreaterThan(0);
      }

      // Ariel must not appear in featuredCos prior to 2-3
      for (const node of WORLD_ATLAS_NODES.slice(0, 9)) {
        expect(node.featuredCos).not.toContain('ariel');
      }
    });
  });

  describe('WORLD_CHRONICLE_CHAPTERS & FACTION_LORE_ENTRIES', () => {
    it('covers all 5 factions and labels Verdant Concord as 翠林守望 (never 林海炮学)', () => {
      const expectedFactions: readonly FactionId[] = [
        'crimson',
        'verdant',
        'azure',
        'amber',
        'soot'
      ];
      expect(FACTION_LORE_ENTRIES).toHaveLength(5);
      expect(FACTION_LORE_ENTRIES.map((f) => f.faction)).toEqual(expectedFactions);

      const serialized = JSON.stringify({
        WORLD_CHRONICLE_CHAPTERS,
        FACTION_LORE_ENTRIES,
        CO_ARCHIVE_DOSSIERS,
        TAG_BOND_LORE_ENTRIES
      });
      expect(serialized).not.toContain('林海炮学');
      expect(serialized).not.toContain('#000000');

      const verdant = FACTION_LORE_ENTRIES.find((f) => f.faction === 'verdant')!;
      expect(verdant.tagline).toContain('翠林守望');
      expect(WORLD_CHRONICLE_CHAPTERS.length).toBeGreaterThanOrEqual(3);
    });

    it('progressively unlocks factions and upgrades soot after 2-4', () => {
      const fresh: CampaignProgressMap = {};
      const startFactions = getVisibleFactionLore(fresh, false);
      expect(startFactions.map((f) => f.faction)).toEqual(['crimson']);

      const post11 = getVisibleFactionLore({ campaign_1_1: makeRecord() }, false);
      expect(post11.map((f) => f.faction)).toEqual(['crimson', 'verdant', 'azure', 'soot']);
      expect(post11.find((f) => f.faction === 'soot')?.stage).toBe('initial');

      const post12 = getVisibleFactionLore({ campaign_1_2: makeRecord() }, false);
      expect(post12.map((f) => f.faction)).toEqual(['crimson', 'verdant', 'azure', 'amber', 'soot']);

      const post24 = getVisibleFactionLore({ campaign_2_4: makeRecord() }, false);
      expect(post24.find((f) => f.faction === 'soot')?.stage).toBe('revealed');

      const fullUnlock = getVisibleFactionLore(fresh, true);
      expect(fullUnlock).toHaveLength(5);
      expect(fullUnlock.every((f) => f.stage === 'revealed')).toBe(true);
    });
  });

  describe('Ariel anti-spoiler & CO dossier progression', () => {
    it('masks Ariel strictly as an ordinary HQ chief secretary before 2-3 and hides all Ariel Tag bonds', () => {
      const pre23Cases: readonly CampaignProgressMap[] = [
        {},
        { prologue_0_1: makeRecord(), campaign_2_2: makeRecord() }
      ];

      for (const progress of pre23Cases) {
        const dossiers = getVisibleCoDossiers(progress, false);
        const ariel = dossiers.find((d) => d.coId === 'ariel');
        expect(ariel).toBeDefined();
        expect(ariel?.stage).toBe('secretary');

        const combinedText = [
          ariel?.roleLabel,
          ariel?.likes,
          ariel?.dislikes,
          ariel?.bio,
          ariel?.vehicleNote ?? '',
          ariel?.quote
        ].join(' | ');

        for (const forbidden of FORBIDDEN_ARIEL_PRE_2_3_TOKENS) {
          expect(combinedText).not.toContain(forbidden);
        }

        const visibleBonds = getVisibleTagBonds(progress, false);
        const arielBonds = visibleBonds.filter(
          (b) => b.pair[0] === 'ariel' || b.pair[1] === 'ariel'
        );
        expect(arielBonds).toHaveLength(0);
      }
    });

    it('reveals Ariel full frontline dossier and Ariel Tag bonds after 2-3 or with forceUnlockAll', () => {
      const post23: CampaignProgressMap = { campaign_2_3: makeRecord('S', 295, 5) };
      const dossiers = getVisibleCoDossiers(post23, false);
      const ariel = dossiers.find((d) => d.coId === 'ariel');
      expect(ariel).toBeDefined();
      expect(ariel?.stage).toBe('revealed');
      expect(ariel?.vehicleNote).toContain('白羽传令号');

      const visibleBonds = getVisibleTagBonds(post23, false);
      const arielBonds = visibleBonds.filter(
        (b) => b.pair[0] === 'ariel' || b.pair[1] === 'ariel'
      );
      expect(arielBonds.length).toBeGreaterThan(0);

      // forceUnlockAll on empty progress unlocks all 12 COs in revealed stage and all 20 bonds
      const allDossiers = getVisibleCoDossiers({}, true);
      expect(allDossiers).toHaveLength(12);
      expect(allDossiers.every((d) => d.stage === 'revealed')).toBe(true);
      expect(getVisibleTagBonds({}, true)).toHaveLength(20);
    });

    it('unlocks all 12 CO dossiers in step with campaign progress and upgrades villains after 2-4', () => {
      const expectedCoIds = Object.keys(CO_DEFS) as CoId[];
      expect(CO_ARCHIVE_DOSSIERS).toHaveLength(12);
      expect(CO_ARCHIVE_DOSSIERS.map((d) => d.coId).sort()).toEqual([...expectedCoIds].sort());

      const startIds = getVisibleCoDossiers({}, false).map((d) => d.coId);
      expect(startIds).toEqual(['blaze', 'dolly', 'ariel']);

      const post11 = getVisibleCoDossiers({ campaign_1_1: makeRecord() }, false);
      expect(post11.find((d) => d.coId === 'cinder')?.stage).toBe('initial');
      expect(post11.find((d) => d.coId === 'hilda')).toBeDefined();

      const post14 = getVisibleCoDossiers({ campaign_1_4: makeRecord() }, false);
      expect(post14.find((d) => d.coId === 'cog')?.stage).toBe('initial');

      const post21 = getVisibleCoDossiers({ campaign_2_1: makeRecord() }, false);
      expect(post21.find((d) => d.coId === 'zero')?.stage).toBe('initial');

      const post24 = getVisibleCoDossiers({ campaign_2_4: makeRecord() }, false);
      expect(post24).toHaveLength(12);
      expect(post24.find((d) => d.coId === 'cinder')?.stage).toBe('revealed');
      expect(post24.find((d) => d.coId === 'cog')?.stage).toBe('revealed');
      expect(post24.find((d) => d.coId === 'zero')?.stage).toBe('revealed');
    });
  });

  describe('TAG_BOND_LORE_ENTRIES (20 official Tag pairs)', () => {
    it('matches all 20 named pairs in getTagSynergyInfo (name & stars) and includes Approach C fields', () => {
      expect(TAG_BOND_LORE_ENTRIES).toHaveLength(20);

      const seenPairs = new Set<string>();
      for (const entry of TAG_BOND_LORE_ENTRIES) {
        const [a, b] = entry.pair;
        expect(a).not.toBe(b);
        const key = [a, b].sort().join('+');
        expect(seenPairs.has(key)).toBe(false);
        seenPairs.add(key);

        const synergy = getTagSynergyInfo(a, b);
        expect(entry.title).toBe(synergy.name);
        expect(entry.stars).toBe(synergy.stars);
        expect(entry.teaser.trim().length).toBeGreaterThan(0);
        expect(typeof entry.bondPointsThreshold).toBe('number');
        expect(Array.isArray(entry.supportSkits)).toBe(true);
      }
    });
  });
});

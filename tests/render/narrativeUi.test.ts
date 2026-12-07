import { describe, expect, it } from 'vitest';
import { applyCommand, createInitialStateFromMap } from '../../src/core';
import type { BattleRadioQuip, CoDef, CoId, CoPortraitVariant } from '../../src/core/types';
import { ALL_SELECTABLE_CO_IDS, CO_DEFS } from '../../src/data/cos';
import { CAMPAIGN_MAPS, getBuiltinMap } from '../../src/data/maps';
import { pickBattleRadioQuip } from '../../src/ui/BattleRadioToast';
import type { CampaignProgressMap } from '../../src/ui/campaignProgress';
import { computeHexGridLayout, getHotspotKey } from '../../src/ui/HexBriefingMinimap';
import { collectActivePowerEffects, getSelectableSkirmishCos } from '../../src/ui/MatchHud';
import { resolveCoPortraitUrl } from '../../src/ui/portraitResolver';
import { hasPowerPortraitCutout, resolveCutInShout } from '../../src/ui/PowerCutInBanner';
import {
  createTypewriterController,
  getActivePortraitSide,
  getInitialBriefingPhase,
  getSpokenBacklogLines,
  stepTheaterAdvance
} from '../../src/ui/StoryTheaterModal';
import { buildWorldMapNodeViewModels } from '../../src/ui/WorldMapView';

describe('Task 5: StoryTheater & BattleRadioToast helpers', () => {
  describe('stepTheaterAdvance', () => {
    it('reveals text first when incomplete, advances when revealed before last line, and closes on last line', () => {
      expect(stepTheaterAdvance(false, 0, 4)).toBe('reveal');
      expect(stepTheaterAdvance(false, 3, 4)).toBe('reveal');
      expect(stepTheaterAdvance(true, 0, 4)).toBe('next');
      expect(stepTheaterAdvance(true, 2, 4)).toBe('next');
      expect(stepTheaterAdvance(true, 3, 4)).toBe('close');
      expect(stepTheaterAdvance(true, 0, 1)).toBe('close');
    });
  });

  describe('createTypewriterController', () => {
    it('stops the active interval on completeReveal so late ticks cannot regress revealedChars', () => {
      let nextId = 1;
      const activeTimers = new Map<number, () => void>();
      const ctrl = createTypewriterController({
        setInterval: (cb) => {
          const id = nextId++;
          activeTimers.set(id, cb);
          return id;
        },
        clearInterval: (id) => {
          activeTimers.delete(id);
        }
      });

      let revealed = -1;
      const update = (count: number): void => {
        revealed = count;
      };

      ctrl.start(10, update, 20);
      expect(revealed).toBe(0);
      expect(ctrl.isActive()).toBe(true);

      const tick = Array.from(activeTimers.values())[0]!;
      tick();
      tick();
      expect(revealed).toBe(2);

      // Click-to-reveal immediately stops the timer and locks revealedChars to targetLength
      ctrl.completeReveal(10, update);
      expect(revealed).toBe(10);
      expect(ctrl.isActive()).toBe(false);
      expect(activeTimers.size).toBe(0);

      // Calling stop again is a safe no-op and does not regress revealed
      ctrl.stop();
      expect(revealed).toBe(10);
    });

    it('clears the previous interval when start is called again for a new line', () => {
      let nextId = 1;
      const activeTimers = new Map<number, () => void>();
      const ctrl = createTypewriterController({
        setInterval: (cb) => {
          const id = nextId++;
          activeTimers.set(id, cb);
          return id;
        },
        clearInterval: (id) => {
          activeTimers.delete(id);
        }
      });

      let revealed = -1;
      ctrl.start(8, (c) => {
        revealed = c;
      });
      expect(activeTimers.size).toBe(1);
      const firstId = Array.from(activeTimers.keys())[0]!;

      ctrl.start(5, (c) => {
        revealed = c;
      });
      expect(activeTimers.has(firstId)).toBe(false);
      expect(activeTimers.size).toBe(1);
      expect(revealed).toBe(0);

      ctrl.stop();
      expect(activeTimers.size).toBe(0);
      expect(ctrl.isActive()).toBe(false);
    });
  });

  describe('resolveCoPortraitUrl with expressions and fallback', () => {
    it('selects expression variant URLs when present and falls back cleanly to default or null', () => {
      const manifestVariants: Readonly<Record<string, readonly CoPortraitVariant[]>> = {
        ariel: ['default', 'happy', 'serious'],
        blaze: ['default', 'shocked']
      };
      const basePortraits = ['ariel', 'blaze', 'dolly'];

      expect(resolveCoPortraitUrl('ariel', 'serious', manifestVariants, basePortraits)).toBe(
        '/assets/portraits/ariel_serious.webp'
      );
      expect(resolveCoPortraitUrl('ariel', 'shocked', manifestVariants, basePortraits)).toBe(
        '/assets/portraits/ariel.webp'
      );
      expect(resolveCoPortraitUrl('blaze', 'shocked', manifestVariants, basePortraits)).toBe(
        '/assets/portraits/blaze_shocked.webp'
      );
      expect(resolveCoPortraitUrl('dolly', 'happy', manifestVariants, basePortraits)).toBe(
        '/assets/portraits/dolly.webp'
      );
      expect(resolveCoPortraitUrl('cinder', 'serious', manifestVariants, basePortraits)).toBeNull();
    });

    it('resolves a non-empty portrait URL for every campaign dialogue line', () => {
      for (const map of CAMPAIGN_MAPS) {
        const lines = [
          ...(map.campaign?.introScript ?? []),
          ...(map.campaign?.outroScript ?? [])
        ];
        for (const line of lines) {
          const url = resolveCoPortraitUrl(line.speakerCo, line.expression ?? 'default');
          expect(url).toMatch(/^\/assets\/portraits\/[a-z_]+\.webp$/);
        }
      }
    });
  });

  describe('pickBattleRadioQuip', () => {
    it('matches co_deploy, tag_relay, and boss_part_down cleanly on campaign battleQuips', () => {
      const map23Quips = getBuiltinMap('campaign_2_3').campaign?.battleQuips;
      const map24Quips = getBuiltinMap('campaign_2_4').campaign?.battleQuips;

      expect(pickBattleRadioQuip(undefined, 'co_deploy', 'ariel')).toBeNull();
      expect(pickBattleRadioQuip([], 'co_deploy', 'ariel')).toBeNull();

      const ariel23 = pickBattleRadioQuip(map23Quips, 'co_deploy', 'ariel');
      expect(ariel23?.id).toBe('2_3_ariel_deploy');
      expect(ariel23?.text).toContain('白羽传令号');

      const blaze23 = pickBattleRadioQuip(map23Quips, 'co_deploy', 'blaze');
      expect(blaze23?.id).toBe('2_3_blaze_deploy');

      // Non-matching CO on co_deploy returns null rather than leaking another CO's line
      expect(pickBattleRadioQuip(map23Quips, 'co_deploy', 'dolly')).toBeNull();

      // tag_relay matches exact speaker when present and falls back to any tag_relay quip if swapped
      const tag23 = pickBattleRadioQuip(map23Quips, 'tag_relay', 'blaze');
      expect(tag23?.id).toBe('2_3_tag_relay');
      const tag24Fallback = pickBattleRadioQuip(map24Quips, 'tag_relay', 'blaze');
      expect(tag24Fallback?.id).toBe('2_4_tag_relay');

      // boss_part_down matches exact targetPartId
      const engineDown = pickBattleRadioQuip(map24Quips, 'boss_part_down', undefined, 'engine');
      expect(engineDown?.id).toBe('2_4_engine_down');
      expect(engineDown?.speakerCo).toBe('cinder');

      const boilerDown = pickBattleRadioQuip(map24Quips, 'boss_part_down', undefined, 'boiler');
      expect(boilerDown?.id).toBe('2_4_boiler_down');
      expect(boilerDown?.speakerCo).toBe('cog');

      expect(pickBattleRadioQuip(map24Quips, 'boss_part_down', undefined, 'turret')).toBeNull();
    });

    it('prefers matching speakerCo when multiple quips share a trigger', () => {
      const custom: readonly BattleRadioQuip[] = [
        { id: 'q1', trigger: 'tag_relay', speakerCo: 'blaze', text: 'blaze relay' },
        { id: 'q2', trigger: 'tag_relay', speakerCo: 'dolly', text: 'dolly relay' }
      ];
      expect(pickBattleRadioQuip(custom, 'tag_relay', 'dolly')?.id).toBe('q2');
      expect(pickBattleRadioQuip(custom, 'tag_relay', 'ariel')?.id).toBe('q1');
    });
  });
});

describe('Task 6: PowerCutInBanner helpers', () => {
  describe('resolveCutInShout', () => {
    it('maps cop to powerCry.cop and scop/tag/tag_relay to powerCry.scop for all 12 COs', () => {
      for (const coId of ALL_SELECTABLE_CO_IDS) {
        const def = CO_DEFS[coId];
        expect(resolveCutInShout(coId, 'cop')).toBe(def.powerCry?.cop);
        expect(resolveCutInShout(coId, 'scop')).toBe(def.powerCry?.scop);
        expect(resolveCutInShout(coId, 'tag')).toBe(def.powerCry?.scop);
        expect(resolveCutInShout(coId, 'tag_relay')).toBe(def.powerCry?.scop);
        expect(resolveCutInShout(coId, 'cop').length).toBeGreaterThan(0);
        expect(resolveCutInShout(coId, 'scop').length).toBeGreaterThan(0);
      }
    });

    it('falls back cleanly to tagline when powerCry is absent on a CO definition', () => {
      const mockDefs = {
        ...CO_DEFS,
        blaze: {
          ...CO_DEFS.blaze,
          powerCry: undefined
        }
      } satisfies Record<CoId, CoDef>;

      expect(resolveCutInShout('blaze', 'cop', mockDefs)).toBe(CO_DEFS.blaze.tagline);
      expect(resolveCutInShout('blaze', 'scop', mockDefs)).toBe(CO_DEFS.blaze.tagline);
      expect(resolveCutInShout('blaze', 'tag', mockDefs)).toBe(CO_DEFS.blaze.tagline);
      expect(resolveCutInShout('blaze', 'tag_relay', mockDefs)).toBe(CO_DEFS.blaze.tagline);
    });
  });

  describe('resolveCoPortraitUrl & hasPowerPortraitCutout for power cut-ins', () => {
    it('returns _power.webp and true cutout flag when power variant is registered, and falls back to default otherwise', () => {
      const manifestVariants: Readonly<Record<string, readonly CoPortraitVariant[]>> = {
        blaze: ['default', 'power'],
        noah: ['default', 'serious']
      };
      const basePortraits = ['blaze', 'noah', 'ariel'];

      expect(hasPowerPortraitCutout('blaze', manifestVariants)).toBe(true);
      expect(resolveCoPortraitUrl('blaze', 'power', manifestVariants, basePortraits)).toBe(
        '/assets/portraits/blaze_power.webp'
      );

      expect(hasPowerPortraitCutout('noah', manifestVariants)).toBe(false);
      expect(resolveCoPortraitUrl('noah', 'power', manifestVariants, basePortraits)).toBe(
        '/assets/portraits/noah.webp'
      );

      expect(hasPowerPortraitCutout('ariel', manifestVariants)).toBe(false);
      expect(resolveCoPortraitUrl('ariel', 'power', manifestVariants, basePortraits)).toBe(
        '/assets/portraits/ariel.webp'
      );

      expect(hasPowerPortraitCutout('zero', manifestVariants)).toBe(false);
      expect(resolveCoPortraitUrl('zero', 'power', manifestVariants, basePortraits)).toBeNull();
    });
  });
});

describe('Task 7: WorldMapView & Ariel skirmish anti-spoiler helpers', () => {
  describe('getSelectableSkirmishCos', () => {
    it('returns 11 COs excluding ariel prior to clearing campaign_2_3', () => {
      const emptyProgress: CampaignProgressMap = {};
      const pre23Progress: CampaignProgressMap = {
        prologue_0_1: { bestScore: 280, bestRank: 'S', bestDays: 3 },
        campaign_2_2: { bestScore: 250, bestRank: 'A', bestDays: 6 }
      };

      const emptyList = getSelectableSkirmishCos(emptyProgress, false);
      expect(emptyList).toHaveLength(11);
      expect(emptyList).not.toContain('ariel');
      expect(emptyList).toContain('blaze');
      expect(emptyList).toContain('zero');

      const pre23List = getSelectableSkirmishCos(pre23Progress, false);
      expect(pre23List).toHaveLength(11);
      expect(pre23List).not.toContain('ariel');
    });

    it('returns all 12 COs including ariel after clearing campaign_2_3 or when forceUnlockAll is true', () => {
      const post23Progress: CampaignProgressMap = {
        campaign_2_3: { bestScore: 295, bestRank: 'S', bestDays: 6 }
      };

      const post23List = getSelectableSkirmishCos(post23Progress, false);
      expect(post23List).toHaveLength(12);
      expect(post23List).toContain('ariel');

      const forcedList = getSelectableSkirmishCos({}, true);
      expect(forcedList).toHaveLength(12);
      expect(forcedList).toContain('ariel');
    });
  });

  describe('buildWorldMapNodeViewModels', () => {
    it('marks only prologue_0_1 unlocked and frontier on empty save and locks 0-2..2-4', () => {
      const models = buildWorldMapNodeViewModels({}, false);
      expect(models).toHaveLength(CAMPAIGN_MAPS.length);

      expect(models[0]?.node.mapId).toBe('prologue_0_1');
      expect(models[0]?.unlocked).toBe(true);
      expect(models[0]?.cleared).toBe(false);
      expect(models[0]?.isFrontier).toBe(true);
      expect(models[0]?.bestRecord).toBeNull();

      for (let i = 1; i < models.length; i++) {
        expect(models[i]?.unlocked).toBe(false);
        expect(models[i]?.cleared).toBe(false);
        expect(models[i]?.isFrontier).toBe(false);
      }
    });

    it('unlocks up to i+1 sequentially on clear and preserves best rank records', () => {
      const progress: CampaignProgressMap = {
        prologue_0_1: { bestScore: 290, bestRank: 'S', bestDays: 3 },
        prologue_0_2: { bestScore: 245, bestRank: 'A', bestDays: 5 }
      };
      const models = buildWorldMapNodeViewModels(progress, false);

      expect(models[0]?.unlocked).toBe(true);
      expect(models[0]?.cleared).toBe(true);
      expect(models[0]?.isFrontier).toBe(false);
      expect(models[0]?.bestRecord?.bestRank).toBe('S');

      expect(models[1]?.unlocked).toBe(true);
      expect(models[1]?.cleared).toBe(true);
      expect(models[1]?.isFrontier).toBe(false);
      expect(models[1]?.bestRecord?.bestRank).toBe('A');

      expect(models[2]?.node.mapId).toBe('prologue_0_3');
      expect(models[2]?.unlocked).toBe(true);
      expect(models[2]?.cleared).toBe(false);
      expect(models[2]?.isFrontier).toBe(true);
      expect(models[2]?.bestRecord).toBeNull();

      for (let i = 3; i < models.length; i++) {
        expect(models[i]?.unlocked).toBe(false);
        expect(models[i]?.isFrontier).toBe(false);
      }
    });

    it('unlocks all 11 campaign nodes when forceUnlockAll is true', () => {
      const models = buildWorldMapNodeViewModels({}, true);
      expect(models).toHaveLength(11);
      for (const vm of models) {
        expect(vm.unlocked).toBe(true);
      }
      expect(models[0]?.isFrontier).toBe(true);
    });
  });

  describe('collectActivePowerEffects', () => {
    it('returns active power descriptions for both player and enemy forces during effect duration', () => {
      let state = createInitialStateFromMap(getBuiltinMap('rivet_outpost'), 2026);
      state = {
        ...state,
        players: state.players.map((p, idx) =>
          idx === 0
            ? {
                ...p,
                primaryCo: 'blaze',
                secondaryCo: 'noah',
                energy: { ...p.energy, blaze: 6, noah: 6 }
              }
            : {
                ...p,
                primaryCo: 'cinder',
                secondaryCo: 'cog',
                energy: { ...p.energy, cinder: 6, cog: 6 }
              }
        ),
        units: state.units.map((u, i) =>
          i === 0
            ? { ...u, owner: 0, isCoVehicle: 'blaze' }
            : i === 1
              ? { ...u, owner: 1, isCoVehicle: 'cinder' }
              : u
        )
      };
      state = applyCommand(state, { type: 'ActivatePower', kind: 'scop' }).state;
      state = applyCommand(state, { type: 'EndTurn' }).state;
      state = applyCommand(state, { type: 'ActivatePower', kind: 'cop' }).state;

      const effects = collectActivePowerEffects(state, 'ai');
      expect(effects).toHaveLength(2);
      expect(effects[0]?.sideLabel).toBe('我方');
      expect(effects[0]?.coId).toBe('blaze');
      expect(effects[0]?.levelLabel).toBe('SCOP');
      expect(effects[0]?.effectSummary).toBe(CO_DEFS.blaze.scopDesc);

      expect(effects[1]?.sideLabel).toBe('敌方');
      expect(effects[1]?.coId).toBe('cinder');
      expect(effects[1]?.levelLabel).toBe('COP');
      expect(effects[1]?.effectSummary).toBe(CO_DEFS.cinder.copDesc);
    });
  });

  describe('Approach C Task 4: StoryTheaterModal dossier, backlog & single-side portrait helpers', () => {
    it('opens dossier by default on intro with briefing and bypasses to dialogue on outro or skirmish maps', () => {
      const prologueMap = getBuiltinMap('prologue_0_1');
      const finalMap = getBuiltinMap('campaign_2_4');
      const skirmishMap = getBuiltinMap('rivet_outpost');

      expect(getInitialBriefingPhase('intro', prologueMap)).toBe('dossier');
      expect(getInitialBriefingPhase('intro', finalMap)).toBe('dossier');
      expect(getInitialBriefingPhase('intro', prologueMap, 'dialogue')).toBe('dialogue');

      expect(getInitialBriefingPhase('outro', prologueMap)).toBe('dialogue');
      expect(getInitialBriefingPhase('outro', finalMap, 'dossier')).toBe('dialogue');

      expect(getInitialBriefingPhase('intro', skirmishMap)).toBe('dialogue');
      expect(getInitialBriefingPhase('intro', null)).toBe('dialogue');
      expect(getInitialBriefingPhase('intro', undefined, 'dossier')).toBe('dialogue');
    });

    it('slices spoken backlog lines cleanly across 0..lineIndex without leaking future lines', () => {
      const lines = getBuiltinMap('prologue_0_1').campaign?.introScript ?? [];
      expect(lines.length).toBeGreaterThanOrEqual(4);

      expect(getSpokenBacklogLines([], 0)).toEqual([]);
      expect(getSpokenBacklogLines(lines, -1)).toEqual([]);

      const firstOnly = getSpokenBacklogLines(lines, 0);
      expect(firstOnly).toHaveLength(1);
      expect(firstOnly[0]).toEqual(lines[0]);

      const upToTwo = getSpokenBacklogLines(lines, 2);
      expect(upToTwo).toHaveLength(3);
      expect(upToTwo.map((l) => l.text)).toEqual(lines.slice(0, 3).map((l) => l.text));

      const clamped = getSpokenBacklogLines(lines, lines.length + 5);
      expect(clamped).toHaveLength(lines.length);
    });

    it('identifies strictly one active portrait side per dialogue line', () => {
      expect(getActivePortraitSide(undefined)).toBeNull();
      expect(getActivePortraitSide(null)).toBeNull();

      for (const map of CAMPAIGN_MAPS) {
        const lines = [
          ...(map.campaign?.introScript ?? []),
          ...(map.campaign?.outroScript ?? [])
        ];
        for (const line of lines) {
          const side = getActivePortraitSide(line);
          expect(side === 'left' || side === 'right').toBe(true);
          expect(side).toBe(line.side);
        }
      }
    });

    it('computes adaptive pointy-top odd-row hex grid layout up to 24x12 and unique hotspot keys', () => {
      const layout10x8 = computeHexGridLayout(10, 8);
      const layout24x12 = computeHexGridLayout(24, 12);
      expect(layout24x12.width).toBeGreaterThan(layout10x8.width);
      expect(layout24x12.height).toBeGreaterThan(layout10x8.height);
      expect(layout24x12.hexW).toBeCloseTo(Math.sqrt(3) * layout24x12.hexRadius, 5);
      expect(layout24x12.rowStep).toBeCloseTo(1.5 * layout24x12.hexRadius, 5);

      const key0 = getHotspotKey(
        { coord: [0, 1], label: 'HQ', detail: 'd', kind: 'ally' },
        0
      );
      const key1 = getHotspotKey(
        { coord: [9, 1], label: 'Target', detail: 'd', kind: 'objective' },
        1
      );
      expect(key0).not.toBe(key1);
    });
  });
});

import { describe, expect, it } from 'vitest';
import type { BattleRadioQuip, CoPortraitVariant } from '../../src/core/types';
import { CAMPAIGN_MAPS, getBuiltinMap } from '../../src/data/maps';
import { pickBattleRadioQuip } from '../../src/ui/BattleRadioToast';
import { resolveCoPortraitUrl } from '../../src/ui/portraitResolver';
import {
  createTypewriterController,
  stepTheaterAdvance
} from '../../src/ui/StoryTheaterModal';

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

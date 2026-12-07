import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PROLOGUE_IDLE_TRIGGER_MS as CONFIG_PROLOGUE_IDLE_TRIGGER_MS,
  parsePrologueIdleMs as configParsePrologueIdleMs
} from '../../src/data/prologueConfig';
import {
  PROLOGUE_IDLE_TRIGGER_MS,
  PROLOGUE_SLIDES,
  getNextPrologueIndex,
  getPrevPrologueIndex,
  parsePrologueIdleMs
} from '../../src/data/prologueSlides';
import type { FactionId } from '../../src/core/types';
import { resolveCoPortraitUrl } from '../../src/ui/portraitResolver';

const ROOT_DIR = path.resolve(__dirname, '..', '..');

describe('prologueSlides storybook canon & navigation helpers', () => {
  it('defines 9 cohesive slides: 3 world plates, 5 distinct faction spreads, and 1 finale', () => {
    expect(PROLOGUE_IDLE_TRIGGER_MS).toBe(8000);
    expect(PROLOGUE_SLIDES).toHaveLength(9);

    const worldSlides = PROLOGUE_SLIDES.slice(0, 3);
    const factionSlides = PROLOGUE_SLIDES.slice(3, 8);
    const finaleSlide = PROLOGUE_SLIDES[8];

    expect(worldSlides.every((s) => s.kind === 'world' && s.eraGroup === 'era_world')).toBe(true);
    expect(
      factionSlides.every((s) => s.kind === 'faction' && s.eraGroup === 'era_factions')
    ).toBe(true);
    expect(finaleSlide?.kind).toBe('finale');
    expect(finaleSlide?.eraGroup).toBe('era_finale');

    const seenFactions = new Set<FactionId>();
    for (const slide of worldSlides) {
      if (slide.kind !== 'world') continue;
      expect(slide.eraLabel.trim().length).toBeGreaterThan(0);
    }

    for (const slide of factionSlides) {
      if (slide.kind !== 'faction') continue;
      seenFactions.add(slide.faction);
      expect(slide.durationMs).toBeGreaterThan(0);
      expect(slide.panoramaAsset).toBe(`/assets/prologue/faction_${slide.faction}_panorama.webp`);
      expect(slide.motto.trim().length).toBeGreaterThan(0);
      expect(slide.tacticalTraits.length).toBeGreaterThanOrEqual(2);
      expect(slide.tacticalTraits.length).toBeLessThanOrEqual(3);
      expect(slide.tacticalTraits.every((t) => t.trim().length > 0)).toBe(true);
    }
    expect(seenFactions).toEqual(
      new Set<FactionId>(['crimson', 'verdant', 'azure', 'amber', 'soot'])
    );

    if (finaleSlide?.kind === 'finale') {
      expect(finaleSlide.finaleAsset).toBe('/assets/prologue/finale_foldland_curtain.webp');
      expect(finaleSlide.deployMapId).toBe('prologue_0_1');
    }

    for (const slide of PROLOGUE_SLIDES) {
      expect(slide.durationMs).toBeGreaterThan(0);
    }
  });

  it('masks Zero as a classified silhouette and avoids spoiling Ariel', () => {
    const sootSlide = PROLOGUE_SLIDES.find(
      (slide) => slide.kind === 'faction' && slide.faction === 'soot'
    );
    expect(sootSlide?.kind).toBe('faction');
    if (sootSlide?.kind === 'faction') {
      const zeroCard = sootSlide.featuredCos.find((co) => co.coId === 'zero');
      expect(zeroCard).toBeDefined();
      expect(zeroCard?.classified).toBe(true);
      expect(zeroCard?.role).toContain('绝密');
    }

    const expectedWatermarks: Record<FactionId, string> = {
      crimson: 'blaze',
      verdant: 'robin',
      azure: 'celine',
      amber: 'claudia',
      soot: 'cinder'
    };

    for (const slide of PROLOGUE_SLIDES) {
      if (slide.kind === 'faction') {
        expect(slide.featuredCos.some((co) => co.coId === 'ariel')).toBe(false);
        expect(slide.watermarkCo).toBe(expectedWatermarks[slide.faction]);
        expect(slide.watermarkCo).not.toBe('zero');
        expect(slide.watermarkCo).not.toBe('ariel');
      }
    }

    const rawSource = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'data', 'prologueSlides.ts'),
      'utf8'
    );
    expect(rawSource.toLowerCase()).not.toContain('ariel');
  });

  it('resolves all referenced world plates, paper cutouts, and CO portraits on disk', () => {
    for (const slide of PROLOGUE_SLIDES) {
      if (slide.kind === 'world') {
        const assetPath = path.join(ROOT_DIR, 'public', slide.imageUrl.replace(/^\//, ''));
        expect(fs.existsSync(assetPath), `Missing world plate: ${assetPath}`).toBe(true);
      } else if (slide.kind === 'faction') {
        const panoramaPath = path.join(ROOT_DIR, 'public', slide.panoramaAsset.replace(/^\//, ''));
        expect(fs.existsSync(panoramaPath), `Missing faction panorama: ${panoramaPath}`).toBe(true);
        const bldgPath = path.join(ROOT_DIR, 'public', slide.buildingAssetUrl.replace(/^\//, ''));
        const unitPath = path.join(ROOT_DIR, 'public', slide.unitAssetUrl.replace(/^\//, ''));
        expect(fs.existsSync(bldgPath), `Missing building cutout: ${bldgPath}`).toBe(true);
        expect(fs.existsSync(unitPath), `Missing unit cutout: ${unitPath}`).toBe(true);
        for (const co of slide.featuredCos) {
          const url = resolveCoPortraitUrl(co.coId, co.variant ?? 'default');
          expect(url, `Expected portrait URL for ${co.coId}`).not.toBeNull();
          const coPath = path.join(ROOT_DIR, 'public', url!.replace(/^\//, ''));
          expect(fs.existsSync(coPath), `Missing CO portrait: ${coPath}`).toBe(true);
        }
      } else if (slide.kind === 'finale') {
        const finalePath = path.join(ROOT_DIR, 'public', slide.finaleAsset.replace(/^\//, ''));
        expect(fs.existsSync(finalePath), `Missing finale curtain plate: ${finalePath}`).toBe(true);
      }
    }
  });

  it('handles forward/backward index wrapping and ?prologue_idle_ms query parsing', () => {
    expect(getNextPrologueIndex(0, 9)).toBe(1);
    expect(getNextPrologueIndex(7, 9)).toBe(8);
    expect(getNextPrologueIndex(8, 9)).toBeNull();
    expect(getNextPrologueIndex(-1, 9)).toBeNull();

    expect(getPrevPrologueIndex(0)).toBe(0);
    expect(getPrevPrologueIndex(-3)).toBe(0);
    expect(getPrevPrologueIndex(4)).toBe(3);

    expect(parsePrologueIdleMs('')).toBe(PROLOGUE_IDLE_TRIGGER_MS);
    expect(parsePrologueIdleMs('?foo=bar')).toBe(PROLOGUE_IDLE_TRIGGER_MS);
    expect(parsePrologueIdleMs('?prologue_idle_ms=1500')).toBe(1500);
    expect(parsePrologueIdleMs('?prologue_idle_ms=920.8')).toBe(920);
    expect(parsePrologueIdleMs('?prologue_idle_ms=0')).toBe(0);
    expect(parsePrologueIdleMs('?prologue_idle_ms=abc')).toBe(PROLOGUE_IDLE_TRIGGER_MS);
    expect(parsePrologueIdleMs('?prologue_idle_ms=-200')).toBe(PROLOGUE_IDLE_TRIGGER_MS);
  });

  it('re-exports matching PROLOGUE_IDLE_TRIGGER_MS and parsePrologueIdleMs from prologueConfig and prologueSlides', () => {
    expect(CONFIG_PROLOGUE_IDLE_TRIGGER_MS).toBe(PROLOGUE_IDLE_TRIGGER_MS);
    expect(configParsePrologueIdleMs).toBe(parsePrologueIdleMs);

    const sampleQueries = [
      '',
      '?foo=bar',
      '?prologue_idle_ms=1500',
      '?prologue_idle_ms=0',
      '?prologue_idle_ms=invalid',
      '?prologue_idle_ms=-10'
    ];
    for (const q of sampleQueries) {
      expect(configParsePrologueIdleMs(q)).toBe(parsePrologueIdleMs(q));
    }
  });
});

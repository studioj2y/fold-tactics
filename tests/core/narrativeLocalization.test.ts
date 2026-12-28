import { describe, expect, it } from 'vitest';
import { INTERLUDES } from '../../src/data/interludes';
import {
  getVisibleCoDossiers,
  getVisibleFactionLore,
  getVisibleTagBonds,
  resolveSupportSkitLines,
  WORLD_CHRONICLE_CHAPTERS
} from '../../src/data/loreArchive';
import { CAMPAIGN_MAPS } from '../../src/data/maps';
import { MISSION_BRIEFINGS } from '../../src/data/missionBriefings';
import { PROLOGUE_SLIDES } from '../../src/data/prologueSlides';
import { PUZZLE_ENTRIES } from '../../src/data/puzzles';
import {
  localizeCampaignSpec,
  localizeInterludeSpec,
  localizeMissionBriefing,
  localizePrologueSlides,
  localizePuzzleMeta,
  localizeTagBonds,
  localizeVisibleCoDossiers,
  localizeVisibleFactionLore,
  localizeWorldChronicles,
  preloadNarrativePack
} from '../../src/i18n';

const HAS_CJK = /[\u4e00-\u9fff]/;

describe('R2.4 Full Volume I English Narrative Localization Pack', () => {
  it('lazy-loads en-US pack and achieves 100% parity with zero leftover CJK across all Volume I content', async () => {
    const pack = await preloadNarrativePack('en-US');
    expect(pack).not.toBeNull();

    // 1. Prologue Book (9 slides)
    const slides = localizePrologueSlides(PROLOGUE_SLIDES, 'en-US', pack);
    expect(slides).toHaveLength(9);
    for (const s of slides) {
      if (s.kind === 'world') {
        expect(s.eraLabel).not.toMatch(HAS_CJK);
        expect(s.title).not.toMatch(HAS_CJK);
        for (const line of s.lines) expect(line).not.toMatch(HAS_CJK);
      } else if (s.kind === 'faction') {
        expect(s.name).not.toMatch(HAS_CJK);
        expect(s.tagline).not.toMatch(HAS_CJK);
        expect(s.geography).not.toMatch(HAS_CJK);
        expect(s.summary).not.toMatch(HAS_CJK);
        expect(s.motto).not.toMatch(HAS_CJK);
        for (const tr of s.tacticalTraits) expect(tr).not.toMatch(HAS_CJK);
        for (const co of s.featuredCos) {
          expect(co.name).not.toMatch(HAS_CJK);
          expect(co.role).not.toMatch(HAS_CJK);
        }
      } else {
        expect(s.eyebrow).not.toMatch(HAS_CJK);
        expect(s.subtitle).not.toMatch(HAS_CJK);
      }
    }

    // 2. Mission Briefings (11 missions)
    for (const map of CAMPAIGN_MAPS) {
      const rawBriefing = MISSION_BRIEFINGS[map.id];
      expect(rawBriefing).toBeDefined();
      const locB = localizeMissionBriefing(rawBriefing, 'en-US', pack)!;
      expect(locB.title).not.toMatch(HAS_CJK);
      expect(locB.subtitle).not.toMatch(HAS_CJK);
      expect(locB.commandNote).not.toMatch(HAS_CJK);
      for (const tip of locB.tacticalTips) expect(tip).not.toMatch(HAS_CJK);
      for (const hs of locB.hotspots) {
        expect(hs.label).not.toMatch(HAS_CJK);
        expect(hs.detail).not.toMatch(HAS_CJK);
      }
      if (locB.cgBanner) {
        expect(locB.cgBanner.title).not.toMatch(HAS_CJK);
        expect(locB.cgBanner.caption).not.toMatch(HAS_CJK);
      }
    }

    // 3. All 11 Campaign Maps (actLabel, objective, bonusStamp, intro, outro, hints, battleQuips)
    for (const map of CAMPAIGN_MAPS) {
      const locC = localizeCampaignSpec(map.id, map.campaign, 'en-US', pack)!;
      expect(locC.objectiveSummary).not.toMatch(HAS_CJK);
      if (locC.actLabel) expect(locC.actLabel).not.toMatch(HAS_CJK);
      if (locC.bonusStamp) {
        expect(locC.bonusStamp.title).not.toMatch(HAS_CJK);
        expect(locC.bonusStamp.desc).not.toMatch(HAS_CJK);
      }
      for (const line of locC.introScript ?? []) expect(line.text).not.toMatch(HAS_CJK);
      for (const line of locC.outroScript ?? []) expect(line.text).not.toMatch(HAS_CJK);
      for (const hint of locC.hints ?? []) {
        expect(hint.title).not.toMatch(HAS_CJK);
        expect(hint.body).not.toMatch(HAS_CJK);
      }
      for (const quip of locC.battleQuips ?? []) expect(quip.text).not.toMatch(HAS_CJK);
    }

    // 4. All 12 Interludes (120 beats + choice options & replies)
    expect(INTERLUDES).toHaveLength(12);
    for (const rawInterlude of INTERLUDES) {
      const locI = localizeInterludeSpec(rawInterlude, 'en-US', pack)!;
      expect(locI.title).not.toMatch(HAS_CJK);
      expect(locI.locationLabel).not.toMatch(HAS_CJK);
      expect(locI.timeLabel).not.toMatch(HAS_CJK);
      expect(locI.beats).toHaveLength(rawInterlude.beats.length);
      for (const beat of locI.beats) {
        if (beat.kind === 'line') expect(beat.line.text).not.toMatch(HAS_CJK);
        else if (beat.kind === 'narration') expect(beat.text).not.toMatch(HAS_CJK);
        else if (beat.kind === 'prop') expect(beat.caption).not.toMatch(HAS_CJK);
        else {
          expect(beat.prompt).not.toMatch(HAS_CJK);
          for (const opt of beat.options) {
            expect(opt.label).not.toMatch(HAS_CJK);
            for (const r of opt.reply) expect(r.text).not.toMatch(HAS_CJK);
          }
        }
      }
    }

    // 5. Lore Archive (Chronicles, Factions, CO Dossiers pre- & post-reveal, Tag Bonds & Support Skits)
    for (const ch of localizeWorldChronicles(WORLD_CHRONICLE_CHAPTERS, 'en-US', pack)) {
      expect(ch.eraLabel).not.toMatch(HAS_CJK);
      expect(ch.title).not.toMatch(HAS_CJK);
      expect(ch.summary).not.toMatch(HAS_CJK);
    }
    for (const fac of localizeVisibleFactionLore(getVisibleFactionLore({}, true), 'en-US', pack)) {
      expect(fac.name).not.toMatch(HAS_CJK);
      expect(fac.tagline).not.toMatch(HAS_CJK);
      expect(fac.geography).not.toMatch(HAS_CJK);
      expect(fac.overview).not.toMatch(HAS_CJK);
      expect(fac.tagline).not.toMatch(/Forest Artillery/i);
    }

    // Anti-spoiler check on Ariel pre-2-3 secretary dossier
    const initialDossiers = localizeVisibleCoDossiers(getVisibleCoDossiers({}, false), 'en-US', pack);
    const arielPre = initialDossiers.find((d) => d.coId === 'ariel');
    expect(arielPre).toBeDefined();
    expect(arielPre!.stage).toBe('secretary');
    const arielPreText = `${arielPre!.roleLabel} ${arielPre!.bio} ${arielPre!.quote}`;
    expect(arielPreText).not.toMatch(HAS_CJK);
    expect(arielPreText).not.toMatch(/Syndicate|Zero|brother|sister|spy|double agent/i);

    for (const d of localizeVisibleCoDossiers(getVisibleCoDossiers({}, true), 'en-US', pack)) {
      expect(d.name).not.toMatch(HAS_CJK);
      expect(d.title).not.toMatch(HAS_CJK);
      expect(d.roleLabel).not.toMatch(HAS_CJK);
      expect(d.likes).not.toMatch(HAS_CJK);
      expect(d.dislikes).not.toMatch(HAS_CJK);
      expect(d.bio).not.toMatch(HAS_CJK);
      expect(d.quote).not.toMatch(HAS_CJK);
      if (d.vehicleNote) expect(d.vehicleNote).not.toMatch(HAS_CJK);
    }

    for (const bond of localizeTagBonds(getVisibleTagBonds({}, true), 'en-US', pack)) {
      expect(bond.title).not.toMatch(HAS_CJK);
      expect(bond.teaser).not.toMatch(HAS_CJK);
      for (const skit of bond.supportSkits ?? []) {
        if (skit.title) expect(skit.title).not.toMatch(HAS_CJK);
        const resolved = resolveSupportSkitLines(skit, {
          interlude_0: 'tea',
          interlude_6: 'audit'
        });
        for (const l of resolved.lines) expect(l.text).not.toMatch(HAS_CJK);
      }
    }

    // 6. All 20 Tactical Puzzles
    expect(PUZZLE_ENTRIES).toHaveLength(20);
    for (const entry of PUZZLE_ENTRIES) {
      const locP = localizePuzzleMeta(entry.spec.id, entry.spec.name, entry.spec.puzzle!, 'en-US', pack);
      expect(locP.name).not.toMatch(HAS_CJK);
      expect(locP.meta.mechanicTag).not.toMatch(HAS_CJK);
      expect(locP.meta.objectiveSummary).not.toMatch(HAS_CJK);
      expect(locP.meta.hintText).not.toMatch(HAS_CJK);
    }
  });
});

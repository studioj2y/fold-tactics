import { useEffect, useState } from 'preact/hooks';
import type {
  BattleRadioQuip,
  BonusStampSpec,
  CampaignHintSpec,
  CampaignMetaSpec,
  CoId,
  FactionId,
  PuzzleMetaSpec,
  StoryDialogueLine
} from '../../core/types';
import type { InterludeBeat, InterludeSpec } from '../../data/interludes';
import type {
  SupportSkitChoiceEcho,
  SupportSkitSpec,
  TagBondLoreEntry,
  VisibleCoDossier,
  VisibleFactionLore,
  WorldChronicleChapter
} from '../../data/loreArchive';
import type { MissionBriefingSpec } from '../../data/missionBriefings';
import type { PrologueSlideSpec } from '../../data/prologueSlides';
import { localizeCoInfo } from '../dataLocale';
import type { LocaleId } from '../types';
import type { NarrativeLocalePack } from './types';

export * from './types';

const loadedPacks = new Map<LocaleId, NarrativeLocalePack>();
const pendingLoads = new Map<LocaleId, Promise<NarrativeLocalePack | null>>();
const packListeners = new Set<() => void>();

function notifyPackListeners(): void {
  for (const fn of packListeners) {
    fn();
  }
}

export function registerNarrativePack(locale: LocaleId, pack: NarrativeLocalePack): void {
  loadedPacks.set(locale, pack);
  notifyPackListeners();
}

export function getLoadedNarrativePack(locale: LocaleId): NarrativeLocalePack | null {
  if (locale === 'zh-CN') return null;
  return loadedPacks.get(locale) ?? null;
}

/**
 * 按需异步加载目标语言的第一卷叙事包（zh-CN 直读源数据零额外加载；en-US 自动独立拆包；未来 ja-JP 可无缝扩展）。
 */
export async function preloadNarrativePack(locale: LocaleId): Promise<NarrativeLocalePack | null> {
  if (locale === 'zh-CN') {
    return null;
  }
  const existing = loadedPacks.get(locale);
  if (existing) {
    return existing;
  }
  const inFlight = pendingLoads.get(locale);
  if (inFlight) {
    return inFlight;
  }
  const promise = (async (): Promise<NarrativeLocalePack | null> => {
    try {
      if (locale === 'en-US') {
        const mod = await import('./en-US');
        loadedPacks.set(locale, mod.EN_US_NARRATIVE_PACK);
        notifyPackListeners();
        return mod.EN_US_NARRATIVE_PACK;
      }
      return null;
    } catch {
      return null;
    } finally {
      pendingLoads.delete(locale);
    }
  })();
  pendingLoads.set(locale, promise);
  return promise;
}

export function useNarrativePack(locale: LocaleId): NarrativeLocalePack | null {
  const [pack, setPack] = useState<NarrativeLocalePack | null>(() =>
    getLoadedNarrativePack(locale)
  );

  useEffect(() => {
    if (locale === 'zh-CN') {
      setPack(null);
      return;
    }
    const cached = getLoadedNarrativePack(locale);
    setPack(cached);
    const onUpdate = () => {
      setPack(getLoadedNarrativePack(locale));
    };
    packListeners.add(onUpdate);
    if (!cached) {
      void preloadNarrativePack(locale);
    }
    return () => {
      packListeners.delete(onUpdate);
    };
  }, [locale]);

  return pack;
}

export function localizePrologueSlides(
  slides: readonly PrologueSlideSpec[],
  locale: LocaleId,
  pack: NarrativeLocalePack | null = getLoadedNarrativePack(locale)
): readonly PrologueSlideSpec[] {
  if (locale === 'zh-CN' || !pack) return slides;
  return slides.map((slide) => {
    if (slide.kind === 'world') {
      const loc = pack.prologue.world[slide.id];
      if (!loc) return slide;
      return { ...slide, eraLabel: loc.eraLabel, title: loc.title, lines: loc.lines };
    }
    if (slide.kind === 'faction') {
      const loc = pack.prologue.factions[slide.id];
      if (!loc) return slide;
      return {
        ...slide,
        name: loc.name,
        tagline: loc.tagline,
        geography: loc.geography,
        summary: loc.summary,
        motto: loc.motto,
        tacticalTraits: loc.tacticalTraits,
        featuredCos: slide.featuredCos.map((co) => ({
          ...co,
          name: localizeCoInfo(co.coId, locale).name,
          role: loc.featuredRoles[co.coId] ?? co.role
        }))
      };
    }
    const loc = pack.prologue.finale[slide.id];
    if (!loc) return slide;
    return { ...slide, eyebrow: loc.eyebrow, subtitle: loc.subtitle };
  });
}

export function localizeMissionBriefing(
  briefing: MissionBriefingSpec | undefined,
  locale: LocaleId,
  pack: NarrativeLocalePack | null = getLoadedNarrativePack(locale)
): MissionBriefingSpec | undefined {
  if (!briefing || locale === 'zh-CN' || !pack) return briefing;
  const loc = pack.briefings[briefing.mapId];
  if (!loc) return briefing;
  return {
    ...briefing,
    title: loc.title,
    subtitle: loc.subtitle,
    commandNote: loc.commandNote,
    tacticalTips: loc.tacticalTips,
    hotspots: briefing.hotspots.map((hs, i) => ({
      ...hs,
      label: loc.hotspots[i]?.label ?? hs.label,
      detail: loc.hotspots[i]?.detail ?? hs.detail
    })),
    cgBanner:
      briefing.cgBanner && loc.cgBanner
        ? {
            ...briefing.cgBanner,
            title: loc.cgBanner.title,
            caption: loc.cgBanner.caption
          }
        : briefing.cgBanner
  };
}

export function localizeCampaignSpec(
  mapId: string,
  campaign: CampaignMetaSpec | null | undefined,
  locale: LocaleId,
  pack: NarrativeLocalePack | null = getLoadedNarrativePack(locale)
): CampaignMetaSpec | undefined {
  if (!campaign) return undefined;
  if (locale === 'zh-CN' || !pack) return campaign;
  const loc = pack.campaigns[mapId];
  if (!loc) return campaign;
  const mapLines = (
    lines: readonly StoryDialogueLine[] | undefined,
    texts: readonly string[]
  ): readonly StoryDialogueLine[] | undefined =>
    lines?.map((line, i) => ({
      ...line,
      text: texts[i] ?? line.text
    }));
  const localizedBonus: BonusStampSpec | undefined =
    campaign.bonusStamp && loc.bonusStamp
      ? {
          ...campaign.bonusStamp,
          title: loc.bonusStamp.title,
          desc: loc.bonusStamp.description
        }
      : campaign.bonusStamp;
  const localizedHints: readonly CampaignHintSpec[] | undefined = campaign.hints?.map((h, i) => {
    const raw = loc.hints?.[i];
    if (!raw) return h;
    const sepIdx = raw.indexOf(' — ');
    if (sepIdx > 0 && sepIdx < 48) {
      return {
        ...h,
        title: raw.slice(0, sepIdx).trim(),
        body: raw.slice(sepIdx + 3).trim()
      };
    }
    const colonIdx = raw.indexOf(': ');
    if (colonIdx > 0 && colonIdx < 40) {
      return {
        ...h,
        title: raw.slice(0, colonIdx).trim(),
        body: raw.slice(colonIdx + 2).trim()
      };
    }
    return {
      ...h,
      title: `Field Tip ${i + 1}`,
      body: raw
    };
  });
  const localizedQuips: readonly BattleRadioQuip[] | undefined = campaign.battleQuips
    ? campaign.battleQuips.map((q, i) => ({
        ...q,
        text: loc.battleQuips?.[i] ?? q.text
      }))
    : undefined;
  return {
    ...campaign,
    actLabel: loc.chapterLabel || campaign.actLabel,
    objectiveSummary: loc.objectiveText || campaign.objectiveSummary,
    bonusStamp: localizedBonus,
    introScript: mapLines(campaign.introScript, loc.intro),
    outroScript: mapLines(campaign.outroScript, loc.outro),
    hints: localizedHints,
    battleQuips: localizedQuips
  };
}

export function localizeInterludeSpec(
  spec: InterludeSpec | null | undefined,
  locale: LocaleId,
  pack: NarrativeLocalePack | null = getLoadedNarrativePack(locale)
): InterludeSpec | null {
  if (!spec) return null;
  if (locale === 'zh-CN' || !pack) return spec;
  const loc = pack.interludes[spec.id];
  if (!loc) return spec;
  const beats: InterludeBeat[] = spec.beats.map((beat, idx) => {
    const locBeat = loc.beats[idx];
    if (!locBeat || locBeat.kind !== beat.kind) return beat;
    if (beat.kind === 'line' && locBeat.kind === 'line') {
      return { ...beat, line: { ...beat.line, text: locBeat.text } };
    }
    if (beat.kind === 'narration' && locBeat.kind === 'narration') {
      return { ...beat, text: locBeat.text };
    }
    if (beat.kind === 'prop' && locBeat.kind === 'prop') {
      return { ...beat, caption: locBeat.caption };
    }
    if (beat.kind === 'choice' && locBeat.kind === 'choice') {
      return {
        ...beat,
        prompt: locBeat.choice.prompt,
        options: beat.options.map((opt) => {
          const locOpt = locBeat.choice.options[opt.id];
          if (!locOpt) return opt;
          return {
            ...opt,
            label: locOpt.label,
            reply: opt.reply.map((rLine, ri) => ({
              ...rLine,
              text: locOpt.reply[ri] ?? rLine.text
            }))
          };
        })
      };
    }
    return beat;
  });
  return {
    ...spec,
    title: loc.title,
    locationLabel: loc.locationLabel,
    timeLabel: loc.timeLabel,
    beats
  };
}

export function localizeWorldChronicles(
  chapters: readonly WorldChronicleChapter[],
  locale: LocaleId,
  pack: NarrativeLocalePack | null = getLoadedNarrativePack(locale)
): readonly WorldChronicleChapter[] {
  if (locale === 'zh-CN' || !pack) return chapters;
  return chapters.map((ch) => {
    const loc = pack.archive.chronicles[ch.id];
    if (!loc) return ch;
    return { ...ch, eraLabel: loc.eraLabel, title: loc.title, summary: loc.summary };
  });
}

export function localizeVisibleFactionLore(
  entries: readonly VisibleFactionLore[],
  locale: LocaleId,
  pack: NarrativeLocalePack | null = getLoadedNarrativePack(locale)
): readonly VisibleFactionLore[] {
  if (locale === 'zh-CN' || !pack) return entries;
  return entries.map((item) => {
    const loc = pack.archive.factions[item.faction as FactionId];
    if (!loc) return item;
    return {
      ...item,
      name: loc.name,
      tagline: loc.tagline,
      geography: loc.geography,
      overview: item.stage === 'revealed' ? loc.fullOverview : loc.initialOverview
    };
  });
}

export function localizeVisibleCoDossiers(
  entries: readonly VisibleCoDossier[],
  locale: LocaleId,
  pack: NarrativeLocalePack | null = getLoadedNarrativePack(locale)
): readonly VisibleCoDossier[] {
  if (locale === 'zh-CN' || !pack) return entries;
  return entries.map((d) => {
    const coInfo = localizeCoInfo(d.coId as CoId, locale);
    const locStages = pack.archive.dossiers[d.coId as CoId];
    const locProfile = locStages?.[d.stage] ?? locStages?.revealed;
    if (!locProfile) {
      return { ...d, name: coInfo.name, title: coInfo.title };
    }
    return {
      ...d,
      name: coInfo.name,
      title: coInfo.title,
      roleLabel: locProfile.roleLabel,
      likes: locProfile.likes,
      dislikes: locProfile.dislikes,
      bio: locProfile.bio,
      vehicleNote: locProfile.vehicleNote ?? d.vehicleNote,
      quote: locProfile.quote
    };
  });
}

export function getTagBondKey(pair: readonly [CoId, CoId]): string {
  return `${pair[0]}:${pair[1]}`;
}

export function localizeTagBonds(
  bonds: readonly TagBondLoreEntry[],
  locale: LocaleId,
  pack: NarrativeLocalePack | null = getLoadedNarrativePack(locale)
): readonly TagBondLoreEntry[] {
  if (locale === 'zh-CN' || !pack) return bonds;
  return bonds.map((bond) => {
    const loc = pack.archive.tagBonds[getTagBondKey(bond.pair)];
    if (!loc) return bond;
    const supportSkits: readonly SupportSkitSpec[] | undefined = bond.supportSkits?.map((skit) => {
      const locSkit = loc.supportSkits?.[skit.id];
      if (!locSkit) return skit;
      const choiceEchoes: readonly SupportSkitChoiceEcho[] | undefined = skit.choiceEchoes?.map(
        (echo) => {
          const echoKey = `${echo.interludeId}:${echo.optionId}`;
          const locLines = locSkit.choiceEchoes?.[echoKey];
          if (!locLines) return echo;
          return {
            ...echo,
            lines: echo.lines.map((l, i) => ({ ...l, text: locLines[i] ?? l.text }))
          };
        }
      );
      return {
        ...skit,
        title: locSkit.title ?? skit.title,
        lines: skit.lines.map((l, i) => ({ ...l, text: locSkit.lines[i] ?? l.text })),
        choiceEchoes
      };
    });
    return {
      ...bond,
      title: loc.title,
      teaser: loc.teaser,
      supportSkits
    };
  });
}

export function localizePuzzleMeta(
  puzzleId: string,
  fallbackName: string,
  meta: PuzzleMetaSpec,
  locale: LocaleId,
  pack: NarrativeLocalePack | null = getLoadedNarrativePack(locale)
): { readonly name: string; readonly meta: PuzzleMetaSpec } {
  if (locale === 'zh-CN' || !pack) {
    return { name: fallbackName, meta };
  }
  const loc = pack.puzzles[puzzleId];
  if (!loc) {
    return { name: fallbackName, meta };
  }
  return {
    name: loc.name,
    meta: {
      ...meta,
      mechanicTag: loc.mechanicTag,
      objectiveSummary: loc.objectiveSummary,
      hintText: loc.hintText
    }
  };
}

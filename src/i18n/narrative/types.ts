import type { CoId, FactionId } from '../../core/types';
import type { LoreRevealStage } from '../../data/loreArchive';

export interface LocalizedPrologueWorldSlide {
  readonly eraLabel: string;
  readonly title: string;
  readonly lines: readonly string[];
}

export interface LocalizedPrologueFactionSlide {
  readonly name: string;
  readonly tagline: string;
  readonly geography: string;
  readonly summary: string;
  readonly motto: string;
  readonly tacticalTraits: readonly string[];
  readonly featuredRoles: Readonly<Partial<Record<CoId, string>>>;
}

export interface LocalizedPrologueFinaleSlide {
  readonly eyebrow: string;
  readonly subtitle: string;
}

export interface LocalizedProloguePack {
  readonly world: Readonly<Record<string, LocalizedPrologueWorldSlide>>;
  readonly factions: Readonly<Record<string, LocalizedPrologueFactionSlide>>;
  readonly finale: Readonly<Record<string, LocalizedPrologueFinaleSlide>>;
}

export interface LocalizedBriefingHotspot {
  readonly label: string;
  readonly detail: string;
}

export interface LocalizedMissionBriefing {
  readonly title: string;
  readonly subtitle: string;
  readonly commandNote: string;
  readonly tacticalTips: readonly string[];
  readonly hotspots: readonly LocalizedBriefingHotspot[];
  readonly cgBanner?: {
    readonly title: string;
    readonly caption: string;
  };
}

export interface LocalizedCampaignMapNarrative {
  readonly chapterLabel: string;
  readonly objectiveText: string;
  readonly bonusStamp?: {
    readonly title: string;
    readonly description: string;
  };
  readonly intro: readonly string[];
  readonly outro: readonly string[];
  readonly hints?: readonly string[];
  readonly battleQuips?: readonly string[];
}

export interface LocalizedInterludeChoiceBeat {
  readonly prompt: string;
  readonly options: Readonly<
    Record<
      string,
      {
        readonly label: string;
        readonly reply: readonly string[];
      }
    >
  >;
}

export type LocalizedInterludeBeat =
  | { readonly kind: 'line'; readonly text: string }
  | { readonly kind: 'narration'; readonly text: string }
  | { readonly kind: 'prop'; readonly caption: string }
  | { readonly kind: 'choice'; readonly choice: LocalizedInterludeChoiceBeat };

export interface LocalizedInterludeSpec {
  readonly title: string;
  readonly locationLabel: string;
  readonly timeLabel: string;
  readonly beats: readonly LocalizedInterludeBeat[];
}

export interface LocalizedWorldChronicleChapter {
  readonly eraLabel: string;
  readonly title: string;
  readonly summary: string;
}

export interface LocalizedFactionLore {
  readonly name: string;
  readonly tagline: string;
  readonly geography: string;
  readonly initialOverview: string;
  readonly fullOverview: string;
}

export interface LocalizedCoProfile {
  readonly roleLabel: string;
  readonly likes: string;
  readonly dislikes: string;
  readonly bio: string;
  readonly vehicleNote?: string;
  readonly quote: string;
}

export interface LocalizedSupportSkit {
  readonly title?: string;
  readonly lines: readonly string[];
  readonly choiceEchoes?: Readonly<Record<string, readonly string[]>>;
}

export interface LocalizedTagBondLore {
  readonly title: string;
  readonly teaser: string;
  readonly supportSkits?: Readonly<Record<string, LocalizedSupportSkit>>;
}

export interface LocalizedArchivePack {
  readonly chronicles: Readonly<Record<string, LocalizedWorldChronicleChapter>>;
  readonly factions: Readonly<Record<FactionId, LocalizedFactionLore>>;
  readonly dossiers: Readonly<
    Record<CoId, Readonly<Partial<Record<LoreRevealStage, LocalizedCoProfile>>>>
  >;
  readonly tagBonds: Readonly<Record<string, LocalizedTagBondLore>>;
}

export interface LocalizedPuzzleMeta {
  readonly name: string;
  readonly mechanicTag: string;
  readonly objectiveSummary: string;
  readonly hintText: string;
}

export interface NarrativeLocalePack {
  readonly prologue: LocalizedProloguePack;
  readonly briefings: Readonly<Record<string, LocalizedMissionBriefing>>;
  readonly campaigns: Readonly<Record<string, LocalizedCampaignMapNarrative>>;
  readonly interludes: Readonly<Record<string, LocalizedInterludeSpec>>;
  readonly archive: LocalizedArchivePack;
  readonly puzzles: Readonly<Record<string, LocalizedPuzzleMeta>>;
}

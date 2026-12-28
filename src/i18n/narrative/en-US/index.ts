import type { NarrativeLocalePack } from '../types';
import { EN_US_ARCHIVE } from './archive';
import { EN_US_BRIEFINGS } from './briefings';
import { EN_US_CAMPAIGNS } from './campaigns';
import { EN_US_INTERLUDES } from './interludes';
import { EN_US_PROLOGUE } from './prologue';
import { EN_US_PUZZLES } from './puzzles';

export const EN_US_NARRATIVE_PACK: NarrativeLocalePack = {
  prologue: EN_US_PROLOGUE,
  briefings: EN_US_BRIEFINGS,
  campaigns: EN_US_CAMPAIGNS,
  interludes: EN_US_INTERLUDES,
  archive: EN_US_ARCHIVE,
  puzzles: EN_US_PUZZLES
};

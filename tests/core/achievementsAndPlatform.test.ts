import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  evaluateNewAchievements,
  localizeAchievement
} from '../../src/core/achievements';
import {
  isCampaignMapAllowedInBuild,
  isInterludeAllowedInBuild,
  isPuzzleAllowedInBuild,
  isSkirmishMapAllowedInBuild,
  resolveBuildTarget,
  shouldShowDemoCompletionModal
} from '../../src/platform/buildTarget';
import {
  computeFoldSaveChecksum,
  createEmptySlotData,
  importFoldSaveIntoSlot,
  loadAllSaveSlots,
  loadSaveSlot,
  parseFoldSave,
  saveSlotData,
  serializeFoldSave,
  switchActiveSaveSlot
} from '../../src/platform/platformBridge';

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    }
  };
}

describe('R3.2 & R3.3 Achievements, 3-Slot Saves, .foldsave & Web Demo Slice', () => {
  it('defines exactly 30 bilingual rubber-stamp achievements with deterministic unlocking', () => {
    expect(ACHIEVEMENTS).toHaveLength(30);
    const ids = new Set(ACHIEVEMENTS.map((a) => a.id));
    expect(ids.size).toBe(30);

    for (const a of ACHIEVEMENTS) {
      const zh = localizeAchievement(a.id, 'zh-CN');
      const en = localizeAchievement(a.id, 'en-US');
      expect(zh.title.length).toBeGreaterThan(0);
      expect(en.title.length).toBeGreaterThan(0);
      expect(en.title).not.toMatch(/[\u4e00-\u9fff]/);
      expect(en.desc).not.toMatch(/[\u4e00-\u9fff]/);
    }

    const newly = evaluateNewAchievements(
      {
        campaignProgress: {
          prologue_0_1: { bestRank: 'S', bonusStampEarned: true, bestRankByDifficulty: { commander: 'S' } },
          prologue_0_2: { bestRank: 'A' },
          prologue_0_3: { bestRank: 'S' }
        },
        solvedPuzzleIds: ['puzzle_01'],
        skirmishWonMapIds: ['rivet_outpost'],
        customRulesWonCount: 1,
        seenInterludeCount: 6,
        archiveOpened: true,
        replayWatched: true,
        polaroidExported: true,
        latestMatch: {
          winner: 0,
          winReason: 'hq_captured',
          score: {
            speedScore: 100,
            powerScore: 100,
            techniqueScore: 100,
            totalScore: 300,
            rank: 'S',
            daysTaken: 3,
            parDays: 5,
            difficulty: 'commander'
          },
          unitsLost: 0,
          powerActivated: true,
          tagActivated: true,
          pipeSeamBreached: true
        }
      },
      []
    );

    expect(newly).toContain('first_fold');
    expect(newly).toContain('prologue_complete');
    expect(newly).toContain('first_s_rank');
    expect(newly).toContain('commander_veteran');
    expect(newly).toContain('first_bonus_stamp');
    expect(newly).toContain('first_power');
    expect(newly).toContain('dual_tag_burst');
    expect(newly).toContain('no_loss_victory');
    expect(newly).toContain('hq_capture_win');
    expect(newly).toContain('flawless_speed');
    expect(newly).toContain('pipe_breacher');
    expect(newly).toContain('first_puzzle');
    expect(newly).toContain('war_room_debut');
    expect(newly).toContain('custom_rules_win');
    expect(newly).toContain('archive_reader');
    expect(newly).toContain('interlude_keeper');
    expect(newly).toContain('replay_watcher');
    expect(newly).toContain('polaroid_collector');

    // Re-evaluating with alreadyUnlocked yields zero duplicates
    expect(
      evaluateNewAchievements(
        {
          campaignProgress: { prologue_0_1: { bestRank: 'S' } },
          solvedPuzzleIds: [],
          skirmishWonMapIds: [],
          customRulesWonCount: 0,
          seenInterludeCount: 0,
          archiveOpened: false,
          replayWatched: false,
          polaroidExported: false
        },
        newly
      )
    ).toEqual([]);
  });

  it('supports 3 isolated save slots and checksum-verified .foldsave transfer from Web Demo to Standalone', () => {
    const storage = makeMemoryStorage();
    const demoSlot = {
      ...createEmptySlotData('slot_1', 'Demo Run'),
      campaignProgress: {
        prologue_0_1: { bestScore: 295, bestRank: 'S' as const, bestDays: 3, bonusStampEarned: true },
        prologue_0_2: { bestScore: 280, bestRank: 'A' as const, bestDays: 6 },
        prologue_0_3: { bestScore: 290, bestRank: 'S' as const, bestDays: 5 }
      },
      puzzleProgress: { puzzle_01: { solvedAt: 1000, days: 1 } },
      seenInterludes: ['interlude_0', 'interlude_1', 'interlude_2'],
      achievements: ['first_fold', 'prologue_complete', 'first_s_rank'] as const
    };
    saveSlotData(demoSlot, storage, true);

    // Export as .foldsave from web-demo
    const raw = serializeFoldSave(demoSlot, { sourceBuild: 'web-demo', nowMs: 123456 });
    const parsed = parseFoldSave(raw);
    expect(parsed.ok).toBe(true);
    expect(parsed.bundle?.sourceBuild).toBe('web-demo');
    expect(parsed.bundle?.checksum).toBe(computeFoldSaveChecksum(JSON.stringify(parsed.bundle?.payload)));

    // Tampered file is rejected cleanly
    const tampered = raw.replace('295', '999');
    expect(parseFoldSave(tampered).ok).toBe(false);

    // Import into slot_2 on standalone client without touching slot_3
    const imp = importFoldSaveIntoSlot(raw, 'slot_2', storage);
    expect(imp.ok).toBe(true);
    const slots = loadAllSaveSlots(storage);
    expect(slots).toHaveLength(3);
    expect(Object.keys(slots[1]!.campaignProgress)).toEqual([
      'prologue_0_1',
      'prologue_0_2',
      'prologue_0_3'
    ]);
    expect(Object.keys(slots[2]!.campaignProgress)).toEqual([]);

    // Switching active slot mirrors slot_2 into main runtime keys
    switchActiveSaveSlot('slot_2', storage);
    const reloaded = loadSaveSlot('slot_2', storage);
    expect(reloaded.achievements).toContain('prologue_complete');
  });

  it('enforces Web Demo boundaries cleanly while leaving Full standalone unrestricted', () => {
    expect(resolveBuildTarget({ envTarget: 'web-demo' })).toBe('web-demo');
    expect(resolveBuildTarget({ envTarget: 'full', search: '?demo=1' })).toBe('web-demo');
    expect(resolveBuildTarget({ envTarget: 'full', search: '' })).toBe('full');

    // Web Demo boundaries
    expect(isCampaignMapAllowedInBuild('prologue_0_1', true)).toBe(true);
    expect(isCampaignMapAllowedInBuild('prologue_0_3', true)).toBe(true);
    expect(isCampaignMapAllowedInBuild('campaign_1_1', true)).toBe(false);
    expect(isCampaignMapAllowedInBuild('campaign_2_4', true)).toBe(false);

    expect(isSkirmishMapAllowedInBuild('rivet_outpost', true)).toBe(true);
    expect(isSkirmishMapAllowedInBuild('twin_crossings', true)).toBe(true);
    expect(isSkirmishMapAllowedInBuild('thunder_mesa', true)).toBe(false);

    expect(isPuzzleAllowedInBuild('puzzle_01', true)).toBe(true);
    expect(isPuzzleAllowedInBuild('puzzle_03', true)).toBe(true);
    expect(isPuzzleAllowedInBuild('puzzle_04', true)).toBe(false);

    expect(isInterludeAllowedInBuild('interlude_0', true)).toBe(true);
    expect(isInterludeAllowedInBuild('interlude_2', true)).toBe(true);
    expect(isInterludeAllowedInBuild('interlude_3', true)).toBe(false);

    expect(shouldShowDemoCompletionModal('prologue_0_3', 0, true)).toBe(true);
    expect(shouldShowDemoCompletionModal('prologue_0_2', 0, true)).toBe(false);
    expect(shouldShowDemoCompletionModal('prologue_0_3', 0, false)).toBe(false);

    // Full build allows everything
    expect(isCampaignMapAllowedInBuild('campaign_2_4', false)).toBe(true);
    expect(isPuzzleAllowedInBuild('puzzle_20', false)).toBe(true);
  });
});

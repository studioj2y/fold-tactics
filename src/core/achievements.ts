import type { WinReason } from './types';
import type { MatchScoreSummary, ScoreRank } from './scoring';
import type { LocaleId } from '../i18n/types';

export type AchievementCategory = 'campaign' | 'mastery' | 'combat' | 'endgame' | 'archive';

export type AchievementId =
  | 'first_fold'
  | 'prologue_complete'
  | 'act1_complete'
  | 'act2_complete'
  | 'rail_breaker'
  | 'first_s_rank'
  | 'five_s_ranks'
  | 'all_s_ranks'
  | 'commander_veteran'
  | 'commander_ace'
  | 'first_bonus_stamp'
  | 'five_bonus_stamps'
  | 'all_bonus_stamps'
  | 'first_power'
  | 'dual_tag_burst'
  | 'boss_full_dismantle'
  | 'no_loss_victory'
  | 'hq_capture_win'
  | 'flawless_speed'
  | 'pipe_breacher'
  | 'first_puzzle'
  | 'ten_puzzles'
  | 'all_puzzles'
  | 'war_room_debut'
  | 'war_room_veteran'
  | 'custom_rules_win'
  | 'archive_reader'
  | 'interlude_keeper'
  | 'replay_watcher'
  | 'polaroid_collector';

export interface AchievementDef {
  readonly id: AchievementId;
  readonly category: AchievementCategory;
  readonly titleZh: string;
  readonly titleEn: string;
  readonly descZh: string;
  readonly descEn: string;
  readonly sealTone: 'crimson' | 'gold' | 'azure' | 'verdant' | 'soot';
}

export interface AchievementEvalContext {
  readonly campaignProgress: Readonly<
    Record<
      string,
      {
        readonly bestRank: ScoreRank;
        readonly bonusStampEarned?: boolean;
        readonly bestRankByDifficulty?: Readonly<Partial<Record<'story' | 'standard' | 'commander', ScoreRank>>>;
      }
    >
  >;
  readonly solvedPuzzleIds: readonly string[];
  readonly skirmishWonMapIds: readonly string[];
  readonly customRulesWonCount: number;
  readonly seenInterludeCount: number;
  readonly archiveOpened: boolean;
  readonly replayWatched: boolean;
  readonly polaroidExported: boolean;
  readonly latestMatch?: {
    readonly winner: number | null;
    readonly winReason: WinReason | null;
    readonly score: MatchScoreSummary;
    readonly unitsLost: number;
    readonly powerActivated?: boolean;
    readonly tagActivated?: boolean;
    readonly pipeSeamBreached?: boolean;
    readonly bossAllPartsDestroyed?: boolean;
  };
  readonly recentAction?: {
    readonly powerActivated?: boolean;
    readonly tagActivated?: boolean;
    readonly pipeSeamBreached?: boolean;
  };
}

/**
 * 《折页战记》v1.0 官方 30 项橡胶印章成就注册表（纯数据、零 DOM、支持本地与 Steamworks 同步）。
 */
export const ACHIEVEMENTS: readonly AchievementDef[] = [
  // Campaign (5)
  {
    id: 'first_fold',
    category: 'campaign',
    titleZh: '第一道折痕',
    titleEn: 'First Crease',
    descZh: '通关序章 0-1《铆钉新兵》',
    descEn: 'Clear Prologue 0-1: Rivet Rookie',
    sealTone: 'crimson'
  },
  {
    id: 'prologue_complete',
    category: 'campaign',
    titleZh: '序章结案',
    titleEn: 'Prologue Sealed',
    descZh: '通关序章全部 3 关（0-1 ~ 0-3）',
    descEn: 'Clear all 3 Prologue missions (0-1 to 0-3)',
    sealTone: 'crimson'
  },
  {
    id: 'act1_complete',
    category: 'campaign',
    titleZh: '四国合流',
    titleEn: 'Four-Nation Accord',
    descZh: '通关第一幕全部 4 关（1-1 ~ 1-4）',
    descEn: 'Clear all 4 Act I missions (1-1 to 1-4)',
    sealTone: 'verdant'
  },
  {
    id: 'act2_complete',
    category: 'campaign',
    titleZh: '煤烟与白羽',
    titleEn: 'Soot & White Feather',
    descZh: '通关第一卷全部 11 场主线战役',
    descEn: 'Clear all 11 Volume I campaign missions',
    sealTone: 'gold'
  },
  {
    id: 'rail_breaker',
    category: 'campaign',
    titleZh: '雷鸣坠轨',
    titleEn: 'Derail the Thunderbolt',
    descZh: '在 2-4 中击毁铁道巨炮「雷鸣号」主炮塔',
    descEn: 'Destroy the Thunderbolt Rail Behemoth in Mission 2-4',
    sealTone: 'soot'
  },

  // Mastery (8)
  {
    id: 'first_s_rank',
    category: 'mastery',
    titleZh: '朱砂满分',
    titleEn: 'Vermilion S-Rank',
    descZh: '在任意战役中首次斩获 S 级火漆评级',
    descEn: 'Earn your first S-Rank wax seal in Campaign',
    sealTone: 'gold'
  },
  {
    id: 'five_s_ranks',
    category: 'mastery',
    titleZh: '金印参谋',
    titleEn: 'Gold-Seal Tactician',
    descZh: '累计在 5 场战役中斩获 S 级评价',
    descEn: 'Earn S-Rank seals on 5 distinct Campaign missions',
    sealTone: 'gold'
  },
  {
    id: 'all_s_ranks',
    category: 'mastery',
    titleZh: '完美折页师',
    titleEn: 'Master Foldout',
    descZh: '第一卷全部 11 关达成全 S 级评价',
    descEn: 'Achieve S-Rank on all 11 Volume I missions',
    sealTone: 'gold'
  },
  {
    id: 'commander_veteran',
    category: 'mastery',
    titleZh: '指挥官印记',
    titleEn: "Commander's Stamp",
    descZh: '在「指挥官」难度下通关任意一场战役',
    descEn: 'Clear any Campaign mission on Commander difficulty',
    sealTone: 'soot'
  },
  {
    id: 'commander_ace',
    category: 'mastery',
    titleZh: '铁血统帅',
    titleEn: 'Iron Marshal',
    descZh: '在「指挥官」难度下斩获 3 枚 S 级印章',
    descEn: 'Earn 3 S-Ranks on Commander difficulty',
    sealTone: 'soot'
  },
  {
    id: 'first_bonus_stamp',
    category: 'mastery',
    titleZh: '战地荣誉',
    titleEn: 'Field Citation',
    descZh: '首次在战役中达成额外「战地荣誉挑战章」',
    descEn: 'Earn your first Campaign Bonus Stamp',
    sealTone: 'azure'
  },
  {
    id: 'five_bonus_stamps',
    category: 'mastery',
    titleZh: '满襟勋章',
    titleEn: 'Decorated Ribbon',
    descZh: '累计收集 5 枚战役荣誉挑战章',
    descEn: 'Collect 5 Campaign Bonus Stamps',
    sealTone: 'azure'
  },
  {
    id: 'all_bonus_stamps',
    category: 'mastery',
    titleZh: '全章收集者',
    titleEn: 'Full Ribbon Case',
    descZh: '集齐第一卷全部 11 枚荣誉挑战章',
    descEn: 'Collect all 11 Volume I Bonus Stamps',
    sealTone: 'gold'
  },

  // Combat (7)
  {
    id: 'first_power',
    category: 'combat',
    titleZh: '必杀折页',
    titleEn: 'Fold-Out Strike',
    descZh: '在实战中发动一次 CO 必杀或超必杀',
    descEn: 'Activate a CO Power or Super Power in battle',
    sealTone: 'crimson'
  },
  {
    id: 'dual_tag_burst',
    category: 'combat',
    titleZh: '双重轰鸣',
    titleEn: 'Dual Resonance',
    descZh: '在实战中发动一次双 CO「双重轰鸣」联携技',
    descEn: 'Unleash a Dual Tag Power in battle',
    sealTone: 'gold'
  },
  {
    id: 'boss_full_dismantle',
    category: 'combat',
    titleZh: '全车拆解',
    titleEn: 'Complete Dismantle',
    descZh: '摧毁雷鸣号的牵引车头、高压锅炉与巨炮主塔全部三节车厢',
    descEn: 'Destroy all 3 Thunderbolt cars (Locomotive, Boiler, and Turret)',
    sealTone: 'soot'
  },
  {
    id: 'no_loss_victory',
    category: 'combat',
    titleZh: '零损完胜',
    titleEn: 'Flawless Fold',
    descZh: '以 0 部队战损赢得任意一场完整战局',
    descEn: 'Win any match with zero allied units lost',
    sealTone: 'verdant'
  },
  {
    id: 'hq_capture_win',
    category: 'combat',
    titleZh: '夺旗制胜',
    titleEn: 'Flag on the Roof',
    descZh: '通过占领敌方司令部赢得一场战局',
    descEn: 'Win a match by capturing the enemy HQ',
    sealTone: 'crimson'
  },
  {
    id: 'flawless_speed',
    category: 'combat',
    titleZh: '闪击折线',
    titleEn: 'Blitz Crease',
    descZh: '以 100/100 速度满分赢得一场战局',
    descEn: 'Win a match with a perfect 100/100 Speed score',
    sealTone: 'azure'
  },
  {
    id: 'pipe_breacher',
    category: 'combat',
    titleZh: '破壁钻手',
    titleEn: 'Brass Breacher',
    descZh: '在战场上成功击穿一处黄铜管线接缝',
    descEn: 'Breach a Brass Pipe Seam during battle',
    sealTone: 'crimson'
  },

  // Endgame (6)
  {
    id: 'first_puzzle',
    category: 'endgame',
    titleZh: '残局入门',
    titleEn: 'First Checkmate',
    descZh: '解开第 1 关折页残局谜题',
    descEn: 'Solve your first Tactical Puzzle',
    sealTone: 'azure'
  },
  {
    id: 'ten_puzzles',
    category: 'endgame',
    titleZh: '棋盘解谜人',
    titleEn: 'Tactical Savant',
    descZh: '累计解开 10 关折页残局谜题',
    descEn: 'Solve 10 distinct Tactical Puzzles',
    sealTone: 'azure'
  },
  {
    id: 'all_puzzles',
    category: 'endgame',
    titleZh: '二十局全破',
    titleEn: 'Grandmaster of 20',
    descZh: '通关全部 20 关折页残局谜题',
    descEn: 'Solve all 20 Tactical Puzzles',
    sealTone: 'gold'
  },
  {
    id: 'war_room_debut',
    category: 'endgame',
    titleZh: '战情室首胜',
    titleEn: 'War Room Debut',
    descZh: '在战情挑战室赢得第 1 场遭遇战胜利',
    descEn: 'Win your first War Room Skirmish match',
    sealTone: 'verdant'
  },
  {
    id: 'war_room_veteran',
    category: 'endgame',
    titleZh: '五图制霸',
    titleEn: 'Five-Theater Veteran',
    descZh: '在 5 张不同战情室地图上赢得胜利',
    descEn: 'Win on 5 distinct War Room Skirmish maps',
    sealTone: 'verdant'
  },
  {
    id: 'custom_rules_win',
    category: 'endgame',
    titleZh: '规则改写者',
    titleEn: 'House Rules',
    descZh: '启用自定义规则并赢得一场战情室对局',
    descEn: 'Win a War Room match with Custom Rules enabled',
    sealTone: 'soot'
  },

  // Archive & Keepsakes (4)
  {
    id: 'archive_reader',
    category: 'archive',
    titleZh: '史官手札',
    titleEn: 'Field Archivist',
    descZh: '翻阅一次「战情档案馆」人物志或世界志',
    descEn: 'Open the War Archive to inspect dossiers and lore',
    sealTone: 'azure'
  },
  {
    id: 'interlude_keeper',
    category: 'archive',
    titleZh: '幕间收藏家',
    titleEn: 'Interlude Chronicler',
    descZh: '累计阅览 6 段以上第一卷幕间手记',
    descEn: 'View 6 or more Volume I Interlude chapters',
    sealTone: 'verdant'
  },
  {
    id: 'replay_watcher',
    category: 'archive',
    titleZh: '战地放映员',
    titleEn: 'Film Reel Critic',
    descZh: '在战地录像回放机中播放一场历史战局',
    descEn: 'Watch a saved match in the Replay Theater',
    sealTone: 'azure'
  },
  {
    id: 'polaroid_collector',
    category: 'archive',
    titleZh: '拍立得留念',
    titleEn: 'Polaroid Keepsake',
    descZh: '导出一张纸艺拍立得战果纪念卡',
    descEn: 'Export a papercraft Polaroid battle keepsake',
    sealTone: 'gold'
  }
];

export const ACHIEVEMENT_BY_ID: Readonly<Record<AchievementId, AchievementDef>> = Object.fromEntries(
  ACHIEVEMENTS.map((a) => [a.id, a])
) as Record<AchievementId, AchievementDef>;

export function localizeAchievement(
  id: AchievementId,
  locale: LocaleId
): { readonly title: string; readonly desc: string; readonly sealTone: AchievementDef['sealTone'] } {
  const def = ACHIEVEMENT_BY_ID[id];
  return locale === 'en-US'
    ? { title: def.titleEn, desc: def.descEn, sealTone: def.sealTone }
    : { title: def.titleZh, desc: def.descZh, sealTone: def.sealTone };
}

const PROLOGUE_IDS = ['prologue_0_1', 'prologue_0_2', 'prologue_0_3'] as const;
const ACT1_IDS = ['campaign_1_1', 'campaign_1_2', 'campaign_1_3', 'campaign_1_4'] as const;
const VOLUME1_IDS = [
  ...PROLOGUE_IDS,
  ...ACT1_IDS,
  'campaign_2_1',
  'campaign_2_2',
  'campaign_2_3',
  'campaign_2_4'
] as const;

/**
 * 纯确定性成就评估器：给定当前档案状态与最新战局/事件，返回本次新解锁的成就 ID 列表。
 */
export function evaluateNewAchievements(
  ctx: AchievementEvalContext,
  alreadyUnlocked: readonly string[]
): readonly AchievementId[] {
  const owned = new Set(alreadyUnlocked);
  const newly: AchievementId[] = [];
  const grant = (id: AchievementId, cond: boolean): void => {
    if (cond && !owned.has(id)) {
      owned.add(id);
      newly.push(id);
    }
  };

  const prog = ctx.campaignProgress;
  const sRankCount = VOLUME1_IDS.filter((id) => prog[id]?.bestRank === 'S').length;
  const bonusCount = VOLUME1_IDS.filter((id) => Boolean(prog[id]?.bonusStampEarned)).length;
  const commanderClearedCount = VOLUME1_IDS.filter((id) =>
    Boolean(prog[id]?.bestRankByDifficulty?.commander)
  ).length;
  const commanderSCount = VOLUME1_IDS.filter(
    (id) => prog[id]?.bestRankByDifficulty?.commander === 'S'
  ).length;

  grant('first_fold', Boolean(prog['prologue_0_1']));
  grant('prologue_complete', PROLOGUE_IDS.every((id) => Boolean(prog[id])));
  grant('act1_complete', ACT1_IDS.every((id) => Boolean(prog[id])));
  grant('act2_complete', VOLUME1_IDS.every((id) => Boolean(prog[id])));
  grant('rail_breaker', Boolean(prog['campaign_2_4']));

  grant('first_s_rank', sRankCount >= 1);
  grant('five_s_ranks', sRankCount >= 5);
  grant('all_s_ranks', sRankCount >= VOLUME1_IDS.length);
  grant('commander_veteran', commanderClearedCount >= 1);
  grant('commander_ace', commanderSCount >= 3);
  grant('first_bonus_stamp', bonusCount >= 1);
  grant('five_bonus_stamps', bonusCount >= 5);
  grant('all_bonus_stamps', bonusCount >= VOLUME1_IDS.length);

  grant(
    'first_power',
    Boolean(ctx.recentAction?.powerActivated || ctx.latestMatch?.powerActivated)
  );
  grant(
    'dual_tag_burst',
    Boolean(ctx.recentAction?.tagActivated || ctx.latestMatch?.tagActivated)
  );
  grant(
    'pipe_breacher',
    Boolean(ctx.recentAction?.pipeSeamBreached || ctx.latestMatch?.pipeSeamBreached)
  );

  if (ctx.latestMatch && ctx.latestMatch.winner === 0) {
    grant('boss_full_dismantle', Boolean(ctx.latestMatch.bossAllPartsDestroyed));
    grant('no_loss_victory', ctx.latestMatch.unitsLost === 0);
    grant('hq_capture_win', ctx.latestMatch.winReason === 'hq_captured');
    grant('flawless_speed', ctx.latestMatch.score.speedScore >= 100);
  }

  grant('first_puzzle', ctx.solvedPuzzleIds.length >= 1);
  grant('ten_puzzles', ctx.solvedPuzzleIds.length >= 10);
  grant('all_puzzles', ctx.solvedPuzzleIds.length >= 20);

  grant('war_room_debut', ctx.skirmishWonMapIds.length >= 1);
  grant('war_room_veteran', ctx.skirmishWonMapIds.length >= 5);
  grant('custom_rules_win', ctx.customRulesWonCount >= 1);

  grant('archive_reader', ctx.archiveOpened);
  grant('interlude_keeper', ctx.seenInterludeCount >= 6);
  grant('replay_watcher', ctx.replayWatched);
  grant('polaroid_collector', ctx.polaroidExported);

  return newly;
}

import { useEffect, useState } from 'preact/hooks';
import { MatchHudSettingsDrawer } from './MatchHudSettingsDrawer';
import { ProjectedBoardBadges } from './ProjectedBoardBadges';
import { CustomRulesPanel } from './CustomRulesPanel';
import { PuzzlePickerPanel } from './PuzzlePickerPanel';
import { ReplayPlaybackBar, ReplayTheaterPanel } from './ReplayTheaterPanel';
import type { PuzzleProgressMap } from './puzzleProgress';
import type { SavedReplayRecord } from './replayStorage';
import {
  canSwapCoNow,
  canTileBuildNow,
  computeClosingFrontline,
  computeUnderdogResolve,
  evaluateBonusStamp,
  evaluateMatchScore,
  findOwnedHqPos,
  getActiveD2dCo,
  getActivePowerState,
  getBossPartAt,
  getEffectiveTileBuildMoveTypes,
  getEffectiveUnitBuildCost,
  getPlayerCoHangarStatuses,
  getPowerAvailability,
  getRequiredPowerStars,
  getStationaryRestHeal,
  getTagSynergyInfo,
  getUnitAt,
  isEffectiveFogActive,
  isOwnedGarrisonForUnit,
  unitExertsZoc,
  visualHp
} from '../core';
import type {
  CampaignHintSpec,
  CoId,
  Coord,
  DifficultyId,
  FactionId,
  GameState,
  MapSpec,
  MatchRulesConfig,
  UnitTypeId,
  WeatherType
} from '../core/types';
import { ALL_SELECTABLE_CO_IDS, CO_DEFS } from '../data/cos';
import { CAMPAIGN_MAPS, getBuiltinMap, SKIRMISH_MAPS } from '../data/maps';
import {
  isArielIdentityRevealed,
  isCampaignMapUnlocked,
  isCoUnlocked,
  type CampaignProgressMap
} from './campaignProgress';
import { WorldMapView } from './WorldMapView';
import { TERRAIN_DEFS } from '../data/terrain';
import { UNIT_DEFS } from '../data/units';
import { getAbandoningCaptureProgress } from './interaction';
import { AVAILABLE_CO_PORTRAITS, PAPER_MANIFEST } from '../generated/paperManifest';
import {
  getTerrainSurfaceLayers,
  getUnitBadgeTopLayers,
  type CameraPitch,
  type IntegerZoom,
  type SceneViewMode
} from '../render/SceneRenderer';
import {
  localizeCampaignSpec,
  localizeBossName,
  localizeCoCombatDetails,
  localizeCoInfo,
  localizeFactionName,
  localizeMapName,
  localizeMissionBriefing,
  localizePuzzleMeta,
  localizeTagSynergyName,
  localizeTerrainName,
  localizeUnitName,
  localizeWeatherName,
  setLocale,
  t,
  useLocale,
  useNarrativePack,
  type LocaleId
} from '../i18n';
import {
  getGlyphPromptMap,
  type InputDeviceGlyph
} from '../input/GamepadController';
import {
  isCampaignMapAllowedInBuild,
  isSkirmishMapAllowedInBuild,
  isWebDemoBuild
} from '../platform/buildTarget';
import type { BattleAnimationMode, BattleCameraMode, QualityPreset } from './userPreferences';
import type { ActionableTargetEntry } from '../render/tacticalFocus';
import { CoPortraitSlot } from './CoPortraitSlot';
import { formatSevenPowerOutcome, PowerCutInBanner, type CutInBannerPayload } from './PowerCutInBanner';
import { TurnTransitionBanner, type TurnBannerPayload } from './TurnTransitionBanner';
import {
  shouldFlipInfoCardRight,
  type ControlScheme,
  type UiMenuAction,
  type UiSelectionState
} from './interaction';
import { FactionEmblem } from './FactionEmblem';
import { StampIcon } from './StampIcons';
import {
  evaluateMissionChecklist,
  formatChecklistPillSummary,
  getMissionBriefing,
  type ChecklistItemStatus
} from './missionBriefing';
import { computeUiScale } from './uiScale';

export type OpponentMode = 'ai' | 'hotseat';

export interface CombatFloatPopup {
  readonly id: number;
  readonly coord: Coord;
  readonly text: string;
  readonly tone: 'hit' | 'kill' | 'counter';
  readonly delayMs?: number;
}

export interface MatchHudProps {
  readonly state: GameState;
  readonly uiState: UiSelectionState;
  readonly scheme: ControlScheme;
  readonly hoveredCoord: Coord | null;
  readonly cursorCoord: Coord | null;
  readonly yawDeg: number;
  readonly pitchDeg: CameraPitch;
  readonly zoom: IntegerZoom;
  readonly macroPostEnabled: boolean;
  readonly drawerOpen: boolean;
  readonly launcherOpen: boolean;
  readonly endTurnConfirm: boolean;
  readonly autoEndTurn: boolean;
  readonly autoEndingSoon: boolean;
  readonly autoFocusEnabled: boolean;
  readonly opponentMode: OpponentMode;
  readonly activeInputGlyph?: InputDeviceGlyph;
  readonly difficulty?: DifficultyId;
  readonly onSetDifficulty?: (difficulty: DifficultyId) => void;
  readonly isAiTurn: boolean;
  readonly aiSpeed: 1 | 2.5;
  readonly audioMuted: boolean;
  readonly bgmVolume: number;
  readonly sfxVolume: number;
  readonly qualityPreset: QualityPreset;
  readonly combatCutawayEnabled: boolean;
  readonly onToggleCombatCutaway: () => void;
  readonly battleCameraMode: BattleCameraMode;
  readonly onBattleCameraModeChange: (mode: BattleCameraMode) => void;
  readonly battleAnimationMode: BattleAnimationMode;
  readonly onBattleAnimationModeChange: (mode: BattleAnimationMode) => void;
  readonly undoCount: number;
  readonly undoLabel: string | null;
  readonly dangerZoneActive: boolean;
  readonly dangerZoneCount: number;
  readonly webglContextLost: boolean;
  readonly onUndo: () => void;
  readonly onToggleDangerZone: () => void;
  readonly onOpenCodex: () => void;
  readonly onBgmVolumeChange: (volume: number) => void;
  readonly onSfxVolumeChange: (volume: number) => void;
  readonly onQualityPresetChange: (preset: QualityPreset) => void;
  readonly onReloadAfterContextLoss: () => void;
  readonly turnBanner: TurnBannerPayload | null;
  readonly turnBannerPaused: boolean;
  readonly onDismissTurnBanner: () => void;
  readonly combatPopups?: readonly CombatFloatPopup[];
  readonly actionableTargets: readonly ActionableTargetEntry[];
  readonly onCycleNextReady: () => void;
  readonly viewportSize: { readonly width: number; readonly height: number };
  readonly projectGridToScreen: (
    gx: number,
    gy: number,
    yLayers?: number
  ) => { readonly x: number; readonly y: number };
  readonly subscribeCameraView?: (cb: () => void) => () => void;
  readonly onRotateStep: (delta: -1 | 1) => void;
  readonly onRecenter: () => void;
  readonly onToggleDrawer: () => void;
  readonly onCycleZoom: () => void;
  readonly onToggleMacroPost: () => void;
  readonly onTogglePitch: () => void;
  readonly onToggleAutoEndTurn: () => void;
  readonly onToggleAutoFocus: () => void;
  readonly onToggleOpponentMode: () => void;
  readonly onSetOpponentMode: (mode: OpponentMode) => void;
  readonly onToggleAiSpeed: () => void;
  readonly onSkipAiTurn: () => void;
  readonly onToggleAudioMute: () => void;
  readonly onSetScheme: (scheme: ControlScheme) => void;
  readonly onEndTurnClick: () => void;
  readonly onMenuAction: (action: UiMenuAction) => void;
  readonly onQuickFireConfirm: () => void;
  readonly onDropSelect: (cargoId: string, dropPos: Coord) => void;
  readonly onBuildSelect: (unitType: UnitTypeId) => void;
  readonly onDeployCoSelect: (coId: CoId) => void;
  readonly onSwapCoClick: () => void;
  readonly onActivatePowerClick: (kind: 'cop' | 'scop' | 'tag') => void;
  readonly tagEnabled: boolean;
  readonly onToggleTagEnabled: () => void;
  readonly fogEnabled: boolean;
  readonly onToggleFogEnabled: () => void;
  readonly hotseatHandoffOpen: boolean;
  readonly onRevealHotseatTurn: () => void;
  readonly ambushToastText: string | null;
  readonly mechanicsToast?: {
    readonly id: number;
    readonly kind: 'chain' | 'bounty' | 'closing';
    readonly title: string;
    readonly detail?: string;
  } | null;
  readonly onInstantRetry?: () => void;
  readonly cutInBanner: CutInBannerPayload | null;
  readonly onDismissCutIn: () => void;
  readonly selectedCos: readonly [CoId, CoId];
  readonly coPickSlot: 'primary' | 'secondary';
  readonly onSetCoPickSlot: (slot: 'primary' | 'secondary') => void;
  readonly onSelectLauncherCo: (coId: CoId) => void;
  readonly launcherTab: 'skirmish' | 'campaign' | 'puzzles' | 'replays';
  readonly onSetLauncherTab: (tab: 'skirmish' | 'campaign' | 'puzzles' | 'replays') => void;
  readonly skirmishRules?: MatchRulesConfig;
  readonly onChangeSkirmishRules?: (next: MatchRulesConfig) => void;
  readonly puzzleProgress?: PuzzleProgressMap;
  readonly savedReplays?: readonly SavedReplayRecord[];
  readonly onPlayReplay?: (record: SavedReplayRecord) => void;
  readonly onDeleteReplay?: (replayId: string) => void;
  readonly onExportPolaroid?: (record?: SavedReplayRecord) => void;
  readonly activeReplay?: {
    readonly record: SavedReplayRecord;
    readonly stepIndex: number;
    readonly totalSteps: number;
    readonly currentDay: number;
    readonly availableDays: readonly number[];
    readonly playing: boolean;
    readonly speed: 0.5 | 1 | 2 | 4;
    readonly godView: boolean;
    readonly onTogglePlay: () => void;
    readonly onStepDelta: (delta: number) => void;
    readonly onJumpDay: (day: number) => void;
    readonly onCycleSpeed: () => void;
    readonly onToggleGodView: () => void;
    readonly onExportPolaroid: () => void;
    readonly onExitReplay: () => void;
  } | null;
  readonly campaignViewMode: 'map' | 'list';
  readonly onSetCampaignViewMode: (mode: 'map' | 'list') => void;
  readonly onReplayStory: (mapId: string, hasClearedOutro: boolean) => void;
  readonly onReplayInterlude?: (interludeId: string) => void;
  readonly seenInterludes?: readonly string[];
  readonly onOpenArchive: (focusCoId?: CoId) => void;
  readonly campaignProgress: CampaignProgressMap;
  readonly forceUnlockAllCos: boolean;
  readonly justUnlockedAriel: boolean;
  readonly justUnlockedVillains: boolean;
  readonly storyModalOpen: boolean;
  readonly mapSpec?: MapSpec | null;
  readonly activeHint: CampaignHintSpec | null;
  readonly hintDismissed?: boolean;
  readonly onDismissHint: () => void;
  readonly onReopenChecklist?: () => void;
  readonly onFocusHintCoord: (coord: Coord) => void;
  readonly onStartMatch: (mapId: string) => void;
  readonly onAdvanceNextMission?: (nextMapId: string) => void;
  readonly onOpenEpilogue?: () => void;
  readonly endgameReceiptVisible?: boolean;
  readonly onOpenEndgameSpeech?: () => void;
  readonly onRestartMatch: () => void;
  readonly onOpenLauncher: () => void;
  readonly hasStartedMatch: boolean;
  readonly onCloseLauncher: () => void;
  readonly onGoHome: () => void;
  readonly onSwitchShowcase: (mode: SceneViewMode) => void;
  readonly onCancelUi: () => void;
}

const FACTION_NAMES: Record<FactionId, string> = {
  crimson: '绯红联邦',
  azure: '蔚蓝同盟',
  amber: '琥珀共和',
  verdant: '苍翠议会',
  soot: '煤烟辛迪加'
};

const WEATHER_LABELS: Record<WeatherType, string> = {
  clear: '晴朗',
  acid_rain: '酸雨',
  thunderstorm: '雷暴',
  smog: '煤烟',
  blizzard: '暴雪',
  sandstorm: '沙暴'
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function renderDefenseStamps(stars: number, locale: LocaleId = 'zh-CN') {
  return (
    <span
      class="info-stars"
      aria-label={locale === 'en-US' ? `Defense ${stars} stars` : `防御 ${stars} 星`}
    >
      {[0, 1, 2, 3].map((idx) => (
        <StampIcon
          key={idx}
          kind={idx < stars ? 'star' : 'star_empty'}
          className="stamp-star"
        />
      ))}
    </span>
  );
}

export interface ActivePowerEffectBadge {
  readonly playerIndex: number;
  readonly faction: FactionId;
  readonly sideLabel: string;
  readonly coId: CoId;
  readonly coName: string;
  readonly levelLabel: string;
  readonly powerName: string;
  readonly effectSummary: string;
}

/**
 * 收集当前回合及生效期内所有参战势力（含敌我双方）激活中的 CO 必杀与简略效果描述。
 */
export function collectActivePowerEffects(
  state: GameState,
  opponentMode: OpponentMode,
  locale: LocaleId = 'zh-CN'
): readonly ActivePowerEffectBadge[] {
  const isEn = locale === 'en-US';
  const out: ActivePowerEffectBadge[] = [];
  for (const player of state.players) {
    const pwr = getActivePowerState(state, player.index);
    if (!pwr) {
      continue;
    }
    const coInfo = localizeCoInfo(pwr.coId, locale);
    const coCombat = localizeCoCombatDetails(pwr.coId, locale);
    const powerName = pwr.level === 'cop' ? coInfo.copName : coInfo.scopName;
    const baseDesc = pwr.level === 'cop' ? coCombat.copDesc : coCombat.scopDesc;
    const rollText =
      pwr.coId === 'seven' && pwr.sevenRoll !== null
        ? isEn
          ? ` (${formatSevenPowerOutcome(pwr.level, pwr.sevenRoll, locale)})`
          : `（${formatSevenPowerOutcome(pwr.level, pwr.sevenRoll, locale)}）`
        : '';
    const isTag = player.tagPhase !== 'none' && player.tagPartnerCo !== null;
    const tagNote = isTag
      ? isEn
        ? ` · Dual Tag +${pwr.tagBonusPct}%`
        : ` · 双重轰鸣+${pwr.tagBonusPct}%`
      : '';
    const levelLabel =
      player.tagPhase === 'turn1'
        ? 'TAG 1/2'
        : player.tagPhase === 'turn2'
          ? 'TAG 2/2'
          : pwr.level === 'scop'
            ? 'SCOP'
            : 'COP';
    const sideLabel =
      opponentMode === 'ai'
        ? player.index === 0
          ? isEn
            ? 'Ally'
            : '我方'
          : isEn
            ? 'Enemy'
            : '敌方'
        : player.index === state.activePlayer
          ? isEn
            ? 'Active'
            : '本方'
          : isEn
            ? 'Rival'
            : '对方';

    out.push({
      playerIndex: player.index,
      faction: player.faction,
      sideLabel,
      coId: pwr.coId,
      coName: coInfo.name,
      levelLabel,
      powerName,
      effectSummary: `${baseDesc}${rollText}${tagNote}`
    });
  }
  return out;
}

/**
 * 遭遇战可选 CO 列表：未揭晓爱芮尔身份前彻底隐藏 'ariel'（返回 11 位），通关 2-3 或全解锁后恢复 12 位。
 */
export function getSelectableSkirmishCos(
  progress: CampaignProgressMap,
  forceUnlockAll = false
): readonly CoId[] {
  return isArielIdentityRevealed(progress, forceUnlockAll)
    ? ALL_SELECTABLE_CO_IDS
    : ALL_SELECTABLE_CO_IDS.filter((id) => id !== 'ariel');
}

const CHECKLIST_STATUS_GLYPH: Readonly<Record<ChecklistItemStatus, string>> = {
  done: '✓',
  in_progress: '▶',
  pending: '○',
  failed: '✕'
};

export function MatchHud(props: MatchHudProps) {
  const locale = useLocale();
  const narrativePack = useNarrativePack(locale);
  const isEn = locale === 'en-US';
  const { state, uiState, scheme, viewportSize, projectGridToScreen, subscribeCameraView } = props;
  const [localChecklistOpen, setLocalChecklistOpen] = useState(false);
  const [, setAnchoredPopoverTick] = useState(0);
  const hasAnchoredPopover =
    uiState.mode === 'action_menu' ||
    uiState.mode === 'aiming' ||
    uiState.mode === 'quick_aim_confirm' ||
    uiState.mode === 'drop_select' ||
    (uiState.mode === 'unit_selected' && Boolean(uiState.hoverPreview));

  useEffect(() => {
    if (!subscribeCameraView || !hasAnchoredPopover) return;
    return subscribeCameraView(() => {
      setAnchoredPopoverTick((v) => (v + 1) % 100000);
    });
  }, [subscribeCameraView, hasAnchoredPopover]);
  const uiScale = computeUiScale(viewportSize.width, viewportSize.height);
  const activePlayer = state.players[state.activePlayer]!;
  const factionName = localizeFactionName(activePlayer.faction, locale);

  const pendingOverridePos =
    uiState.mode === 'action_menu' ||
    uiState.mode === 'aiming' ||
    uiState.mode === 'quick_aim_confirm' ||
    uiState.mode === 'drop_select'
      ? { unitId: uiState.unitId, pos: uiState.dest }
      : null;

  // 情报卡焦点格
  const inspectCoord: Coord =
    props.hoveredCoord ??
    props.cursorCoord ??
    (uiState.mode === 'unit_selected'
      ? state.units.find((u) => u.id === uiState.unitId)?.pos ?? { x: 0, y: 0 }
      : pendingOverridePos?.pos ?? { x: 0, y: 0 });

  const inspectTile = state.tiles[inspectCoord.y]?.[inspectCoord.x];
  const inspectUnit =
    pendingOverridePos &&
    inspectCoord.x === pendingOverridePos.pos.x &&
    inspectCoord.y === pendingOverridePos.pos.y
      ? state.units.find((u) => u.id === pendingOverridePos.unitId)
      : getUnitAt(state, inspectCoord);
  const inspectTerrainDef = inspectTile ? TERRAIN_DEFS[inspectTile.terrain] : TERRAIN_DEFS.plain;
  const inspectBossPart = getBossPartAt(state, inspectCoord);
  const inspectUnitDef = inspectUnit ? UNIT_DEFS[inspectUnit.type] : null;

  const inspectProj = projectGridToScreen(inspectCoord.x, inspectCoord.y, 4);
  const flipRight = shouldFlipInfoCardRight(
    inspectProj.x,
    inspectProj.y,
    viewportSize.width,
    viewportSize.height
  );

  // 屏幕空间伤害预估便利贴目标
  let forecastAnchor: Coord | null = null;
  const forecastData =
    uiState.mode === 'aiming'
      ? uiState.previewForecast
      : uiState.mode === 'quick_aim_confirm'
        ? uiState.forecast
        : uiState.mode === 'unit_selected' && uiState.hoverPreview
          ? uiState.hoverPreview.forecast
          : null;

  if (uiState.mode === 'aiming' && uiState.previewTarget) {
    forecastAnchor = uiState.previewTarget;
  } else if (uiState.mode === 'quick_aim_confirm') {
    forecastAnchor = uiState.target;
  } else if (uiState.mode === 'unit_selected' && uiState.hoverPreview) {
    forecastAnchor = uiState.hoverPreview.target;
  }

  const forecastScreen = forecastAnchor
    ? projectGridToScreen(forecastAnchor.x, forecastAnchor.y, 16)
    : null;

  // 贴身卡纸指令卡坐标
  const menuScreen =
    uiState.mode === 'action_menu'
      ? projectGridToScreen(uiState.dest.x, uiState.dest.y, 6)
      : null;
  const menuLeft = menuScreen
    ? clamp(
        menuScreen.x + Math.round(28 * uiScale),
        12,
        Math.max(12, viewportSize.width - Math.round(180 * uiScale))
      )
    : 0;
  const menuTop = menuScreen
    ? clamp(
        menuScreen.y - Math.round(76 * uiScale),
        Math.round(72 * uiScale),
        Math.max(Math.round(72 * uiScale), viewportSize.height - Math.round(290 * uiScale))
      )
    : 0;

  // 征用单候选兵种（含克劳迪娅 COP 城市征用陆军）
  const buildTile =
    uiState.mode === 'build_modal'
      ? state.tiles[uiState.buildingPos.y]?.[uiState.buildingPos.x]
      : undefined;
  const buildTypes = buildTile
    ? getEffectiveTileBuildMoveTypes(state, buildTile, state.activePlayer)
    : [];
  const buildUnits = (Object.values(UNIT_DEFS) as (typeof UNIT_DEFS)[UnitTypeId][]).filter((u) =>
    buildTypes.includes(u.moveType)
  );
  const powerAvail = getPowerAvailability(state, state.activePlayer);
  const priCoDef = CO_DEFS[activePlayer.primaryCo];
  const tagSynergy = getTagSynergyInfo(activePlayer.primaryCo, activePlayer.secondaryCo);
  const readyUnitCount = props.actionableTargets.filter((t) => t.kind === 'unit').length;
  const readyBuildingCount = props.actionableTargets.filter((t) => t.kind === 'building').length;
  const onlyHqSortie =
    readyUnitCount === 0 &&
    readyBuildingCount > 0 &&
    props.actionableTargets.every((t) => t.kind !== 'building' || t.isHqSortie);
  const hasReadyPower = powerAvail.copReady || powerAvail.scopReady || powerAvail.tagReady;
  const activePowerEffects = collectActivePowerEffects(state, props.opponentMode, locale);
  const readyPillVisible =
    !props.isAiTurn && state.winner === null && !props.drawerOpen && props.actionableTargets.length > 0;
  const formatStars = (n: number): string => {
    const r = Math.round(n * 10) / 10;
    return Number.isInteger(r) ? String(r) : r.toFixed(1);
  };
  const energyEnoughButNoVehicle =
    !hasReadyPower &&
    activePlayer.activePower === 'none' &&
    activePlayer.tagPhase === 'none' &&
    !powerAvail.vehicleAlive &&
    powerAvail.primaryEnergy + 1e-4 >= powerAvail.copRequired;
  const hqCoordForPri = findOwnedHqPos(state, activePlayer.index);
  const showPowerDock =
    !props.isAiTurn &&
    state.winner === null &&
    !props.launcherOpen &&
    !props.storyModalOpen &&
    (hasReadyPower || energyEnoughButNoVehicle);

  const isCampaignMatch = state.mode === 'campaign';
  const resolvedMapSpec =
    props.mapSpec ??
    CAMPAIGN_MAPS.find((m) => m.id === state.mapId) ??
    SKIRMISH_MAPS.find((m) => m.id === state.mapId);
  const checklistItems = isCampaignMatch
    ? evaluateMissionChecklist(state, resolvedMapSpec, locale)
    : [];
  const checklistPillSummary = isCampaignMatch
    ? formatChecklistPillSummary(state, resolvedMapSpec, locale)
    : null;
  const isCardOverlayBlocked =
    props.launcherOpen ||
    props.storyModalOpen ||
    props.drawerOpen ||
    props.turnBannerPaused ||
    uiState.mode === 'build_modal' ||
    uiState.mode === 'hq_modal' ||
    Boolean(props.cutInBanner) ||
    state.winner !== null;
  const isHintControlled = props.hintDismissed !== undefined;
  const effectiveHintDismissed = isHintControlled
    ? props.hintDismissed!
    : props.activeHint !== null
      ? false
      : !localChecklistOpen;
  const shouldShowStickyCard =
    !isCardOverlayBlocked &&
    !effectiveHintDismissed &&
    (Boolean(props.activeHint) || isCampaignMatch || Boolean(state.puzzle));
  const shouldShowBriefingPill =
    isCampaignMatch &&
    !isCardOverlayBlocked &&
    effectiveHintDismissed &&
    checklistPillSummary !== null;

  const handleDismissStickyCard = (): void => {
    if (!isHintControlled) {
      setLocalChecklistOpen(false);
    }
    props.onDismissHint();
  };

  const handleReopenStickyCard = (): void => {
    if (!isHintControlled) {
      setLocalChecklistOpen(true);
    }
    props.onReopenChecklist?.();
  };

  const isReceiptShowing =
    state.winner !== null &&
    !props.launcherOpen &&
    !props.storyModalOpen &&
    !props.activeReplay &&
    props.endgameReceiptVisible !== false;

  useEffect(() => {
    if (!isReceiptShowing || !props.onOpenEndgameSpeech) {
      return;
    }
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
        const target = ev.target as HTMLElement | null;
        if (target?.closest('button, [role="button"]')) return;
        ev.preventDefault();
        props.onOpenEndgameSpeech?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isReceiptShowing, props.onOpenEndgameSpeech]);

  return (
    <>
      {/* 屏幕空间置顶模切小标签（Direct-DOM 相机同步层：镜头平移/缩放 0 次 VDOM 重渲染） */}
      {!props.launcherOpen && !props.storyModalOpen && (
        <ProjectedBoardBadges
          state={state}
          activePlayerFaction={activePlayer.faction}
          activePlayerPrimaryCo={activePlayer.primaryCo}
          activePlayerSecondaryCo={activePlayer.secondaryCo}
          hasReadyPower={hasReadyPower}
          tagReady={powerAvail.tagReady}
          isAiTurn={props.isAiTurn}
          actionableTargets={props.actionableTargets}
          pendingOverridePos={pendingOverridePos}
          combatPopups={props.combatPopups}
          uiScale={uiScale}
          locale={locale}
          projectGridToScreen={projectGridToScreen}
          subscribeCameraView={subscribeCameraView}
        />
      )}

      {/* 回合切换暂停微暗聚焦遮罩（z-index: 18 处于画布与顶栏控制钮之间） */}
      {props.turnBannerPaused && (
        <div
          class="turn-transition-backdrop"
          data-testid="turn-pause-backdrop"
          onClick={props.onDismissTurnBanner}
          aria-hidden="true"
        />
      )}

      {/* 战情手账轻 HUD */}
      {!props.launcherOpen && !props.storyModalOpen && (
      <div class="match-hud">
        <div class={`hud-pill journal-strip match-top-left faction-border-${activePlayer.faction}`}>
          <span class={`badge faction-bg-${activePlayer.faction}`}>
            <FactionEmblem faction={activePlayer.faction} className="badge-emblem-icon" />
            {factionName}
          </span>
          <span class="day-text">Day {state.day}</span>
          <span class="funds-text" data-testid="funds-readout">
            {activePlayer.funds.toLocaleString()}G
          </span>
          {state.campaign && (
            <span class="objective-chip" data-testid="objective-chip">
              {state.campaign.surviveDays
                ? isEn
                  ? `Hold ${state.day}/${state.campaign.surviveDays}D`
                  : `坚守 ${state.day}/${state.campaign.surviveDays}D`
                : state.campaign.turnLimitDays
                  ? isEn
                    ? `${state.campaign.code} · Limit ${state.campaign.turnLimitDays}D`
                    : `${state.campaign.code} · 限 ${state.campaign.turnLimitDays}D`
                  : isEn
                    ? `${state.campaign.code} · Par ${state.campaign.parDays}D`
                    : `${state.campaign.code} · 目标 ${state.campaign.parDays}D`}
            </span>
          )}
          {state.weather !== 'clear' && (
            <span class={`weather-chip is-${state.weather}`} data-testid="weather-chip">
              {state.weatherTurns > 0
                ? `${localizeWeatherName(state.weather, locale)} ${state.weatherTurns}D`
                : localizeWeatherName(state.weather, locale)}
            </span>
          )}
          {isEffectiveFogActive(state) && (
            <span class="fog-chip" data-testid="fog-chip">
              {locale === 'en-US' ? 'Fog' : '迷雾'}
            </span>
          )}
          {(activePlayer.activePower !== 'none' || activePlayer.tagPhase !== 'none') && (
            <span class="power-active-chip" data-testid="active-power-chip">
              {activePlayer.tagPhase === 'turn1'
                ? 'TAG R1'
                : activePlayer.tagPhase === 'turn2'
                  ? 'TAG R2'
                  : activePlayer.activePower === 'scop'
                    ? 'SCOP'
                    : 'COP'}
            </span>
          )}
        </div>

        {state.boss && (() => {
          const boss = state.boss;
          const engine = boss.parts[0];
          const boiler = boss.parts[1];
          const turret = boss.parts[2];
          const distToStation = Math.max(0, engine.headX - boss.targetStationX);
          return (
            <div class="hud-pill journal-strip boss-status-bar" data-testid="boss-status-bar">
              <span class="badge faction-bg-soot boss-bar-title">
                {localizeBossName(boss.name, locale)}
              </span>
              <span class={`boss-part-chip ${engine.hp <= 0 ? 'is-wreck' : ''}`}>
                {isEn ? (
                  <>ENG {Math.max(0, engine.hp)}</>
                ) : (
                  <>
                    <span class="boss-verbose-label">车</span>头 {Math.max(0, engine.hp)}
                  </>
                )}
              </span>
              <span class={`boss-part-chip ${boiler.hp <= 0 ? 'is-wreck' : ''}`}>
                {isEn ? (
                  <>BLR {Math.max(0, boiler.hp)}</>
                ) : (
                  <>
                    <span class="boss-verbose-label">锅</span>炉 {Math.max(0, boiler.hp)}
                  </>
                )}
              </span>
              <span class={`boss-part-chip ${turret.hp <= 0 ? 'is-wreck' : ''}`}>
                {isEn ? (
                  <>GUN {Math.max(0, turret.hp)}</>
                ) : (
                  <>
                    <span class="boss-verbose-label">炮</span>塔 {Math.max(0, turret.hp)}
                  </>
                )}
              </span>
              <span class="boss-dist-chip">
                {isEn ? `${distToStation} to Term.` : `距站 ${distToStation}格`}
              </span>
              {turret.hp > 0 && (
                <span class={`boss-warn-chip ${boss.telegraphCenter ? 'is-live' : ''}`}>
                  {boss.telegraphCenter
                    ? isEn
                      ? 'Target Lock'
                      : '预警锁定'
                    : isEn
                      ? `Load ${boss.turretCooldown}D`
                      : `装填 ${boss.turretCooldown}D`}
                </span>
              )}
            </div>
          );
        })()}

        <div class="hud-controls journal-tabs match-top-right">
          <button
            type="button"
            class={`touch-btn ${props.yawDeg < 0 ? 'is-active' : ''}`}
            aria-label={isEn ? 'Peek left 8°' : '左探视 8 度'}
            onClick={() => props.onRotateStep(-1)}
          >
            <StampIcon kind="rotate_left" />
            <span>Q</span>
          </button>
          <button
            type="button"
            class={`touch-btn ${props.yawDeg > 0 ? 'is-active' : ''}`}
            aria-label={isEn ? 'Peek right 8°' : '右探视 8 度'}
            onClick={() => props.onRotateStep(1)}
          >
            <span>E</span>
            <StampIcon kind="rotate_right" />
          </button>
          <button
            type="button"
            class="touch-btn desktop-only-tab"
            aria-label={isEn ? 'Cycle zoom' : '切换缩放'}
            onClick={props.onCycleZoom}
          >
            {props.zoom}×
          </button>
          <button
            type="button"
            class={`touch-btn desktop-only-tab ${props.pitchDeg === 58 ? 'is-active' : ''}`}
            aria-label={isEn ? 'Toggle pitch' : '切换俯角'}
            onClick={props.onTogglePitch}
          >
            {props.pitchDeg}°
          </button>
          <button
            type="button"
            class={`touch-btn ${props.undoCount === 0 || props.isAiTurn ? 'is-disabled' : ''}`}
            disabled={props.undoCount === 0 || props.isAiTurn}
            data-testid="undo-btn"
            aria-label={t('hud.undoTooltip', undefined, locale)}
            title={
              props.undoLabel && locale === 'zh-CN'
                ? `${props.undoLabel} (Z / Ctrl+Z)`
                : t('hud.undoTooltip', undefined, locale)
            }
            onClick={props.onUndo}
          >
            {props.undoCount > 0
              ? t('hud.undoCount', { count: props.undoCount }, locale)
              : t('hud.undo', undefined, locale)}
          </button>
          <button
            type="button"
            class={`touch-btn ${props.dangerZoneActive ? 'is-active is-danger-active' : ''}`}
            data-testid="danger-zone-btn"
            aria-label={t('hud.dangerTooltip', undefined, locale)}
            title={t('hud.dangerTooltip', undefined, locale)}
            onClick={props.onToggleDangerZone}
          >
            {props.dangerZoneActive && props.dangerZoneCount > 0
              ? t('hud.dangerCount', { count: props.dangerZoneCount }, locale)
              : t('hud.danger', undefined, locale)}
          </button>
          <button
            type="button"
            class="touch-btn desktop-only-tab"
            data-testid="codex-btn"
            aria-label={t('hud.codexTooltip', undefined, locale)}
            title={t('hud.codexTooltip', undefined, locale)}
            onClick={props.onOpenCodex}
          >
            {t('hud.codex', undefined, locale)}
          </button>
          <button
            type="button"
            class={`touch-btn ${props.drawerOpen ? 'is-active' : ''}`}
            aria-label={t('hud.settingsAria', undefined, locale)}
            data-testid="settings-btn"
            onClick={props.onToggleDrawer}
          >
            <StampIcon kind="settings" />
          </button>
          <button
            type="button"
            class={`touch-btn stamp-end-turn ${props.endTurnConfirm ? 'is-confirming' : 'btn-primary-end'} ${props.isAiTurn ? 'is-disabled' : ''}`}
            disabled={props.isAiTurn}
            data-testid="end-turn-btn"
            onClick={props.onEndTurnClick}
          >
            {props.isAiTurn
              ? t('hud.enemyTurn', undefined, locale)
              : props.endTurnConfirm
                ? t('hud.confirmEndTurn', undefined, locale)
                : props.autoEndingSoon
                  ? t('hud.autoEnding', undefined, locale)
                  : t('hud.endTurn', undefined, locale)}
          </button>
        </div>

        {readyPillVisible && (
            <button
              type="button"
              class={`touch-btn next-ready-pill faction-border-${activePlayer.faction}`}
              data-testid="next-ready-btn"
              title={
                isEn
                  ? 'Cycle to next ready unit or buildable facility (Tab / N)'
                  : '循环定位下一个尚未行动的单位或可征用建筑 (Tab / N)'
              }
              onClick={props.onCycleNextReady}
            >
              <StampIcon kind="recenter" />
              <span>
                {readyUnitCount > 0 && readyBuildingCount > 0
                  ? t('hud.readyBoth', { units: readyUnitCount, buildings: readyBuildingCount }, locale)
                  : readyUnitCount > 0
                    ? t('hud.readyUnits', { units: readyUnitCount }, locale)
                    : onlyHqSortie
                      ? t('hud.readyHq', undefined, locale)
                      : t('hud.readyBuildings', { buildings: readyBuildingCount }, locale)}
              </span>
              <kbd class="ready-kbd">Tab</kbd>
            </button>
          )}

        {activePowerEffects.length > 0 &&
          !props.hotseatHandoffOpen &&
          !props.drawerOpen &&
          state.winner === null && (
            <div
              class={`active-power-effects-stack ${readyPillVisible ? 'has-ready-pill' : ''}`}
              data-testid="active-power-effects"
            >
              {activePowerEffects.map((item) => (
                <div
                  key={`active-pwr-${item.playerIndex}-${item.coId}-${item.levelLabel}`}
                  class={`active-power-effect-card faction-border-${item.faction}`}
                  data-testid={`active-power-card-p${item.playerIndex}`}
                >
                  <div class="active-power-effect-head">
                    <span class={`badge faction-bg-${item.faction}`}>
                      {item.sideLabel} · {item.coName}
                    </span>
                    <span class="active-power-level-chip">{item.levelLabel}</span>
                    <strong class="active-power-name">{item.powerName}</strong>
                  </div>
                  <p class="active-power-effect-desc">{item.effectSummary}</p>
                </div>
              ))}
            </div>
          )}

        {props.isAiTurn && !props.launcherOpen && (
          <div
            class={`ai-turn-banner faction-border-${activePlayer.faction}`}
            data-testid="ai-turn-banner"
          >
            <span class={`badge faction-bg-${activePlayer.faction}`}>
            <FactionEmblem faction={activePlayer.faction} className="badge-emblem-icon" />
            {factionName}
          </span>
            <span class="ai-banner-text">{isEn ? 'AI Commanding…' : 'AI 指挥行动中'}</span>
            <button
              type="button"
              class={`touch-btn ${props.aiSpeed > 1 ? 'is-active' : ''}`}
              data-testid="ai-speed-btn"
              onClick={props.onToggleAiSpeed}
            >
              {props.aiSpeed > 1 ? t('hud.aiSpeedOn', undefined, locale) : t('hud.aiSpeed', undefined, locale)}
            </button>
            <button
              type="button"
              class="touch-btn"
              data-testid="ai-skip-btn"
              onClick={props.onSkipAiTurn}
            >
              {t('hud.skip', undefined, locale)}
            </button>
          </div>
        )}

        {props.turnBanner &&
          !props.cutInBanner &&
          !props.hotseatHandoffOpen &&
          !props.launcherOpen &&
          state.winner === null && (
            <TurnTransitionBanner
              banner={props.turnBanner}
              onDismiss={props.onDismissTurnBanner}
            />
          )}

        {props.drawerOpen && (
          <MatchHudSettingsDrawer
            locale={locale}
            scheme={scheme}
            zoom={props.zoom}
            pitchDeg={props.pitchDeg}
            macroPostEnabled={props.macroPostEnabled}
            audioMuted={props.audioMuted}
            bgmVolume={props.bgmVolume}
            sfxVolume={props.sfxVolume}
            qualityPreset={props.qualityPreset}
            combatCutawayEnabled={props.combatCutawayEnabled}
            battleCameraMode={props.battleCameraMode}
            battleAnimationMode={props.battleAnimationMode}
            autoEndTurn={props.autoEndTurn}
            autoFocusEnabled={props.autoFocusEnabled}
            opponentMode={props.opponentMode}
            onCycleZoom={props.onCycleZoom}
            onToggleMacroPost={props.onToggleMacroPost}
            onToggleAudioMute={props.onToggleAudioMute}
            onQualityPresetChange={props.onQualityPresetChange}
            onToggleCombatCutaway={props.onToggleCombatCutaway}
            onBattleCameraModeChange={props.onBattleCameraModeChange}
            onBattleAnimationModeChange={props.onBattleAnimationModeChange}
            onBgmVolumeChange={props.onBgmVolumeChange}
            onSfxVolumeChange={props.onSfxVolumeChange}
            onTogglePitch={props.onTogglePitch}
            onRecenter={props.onRecenter}
            onSetScheme={props.onSetScheme}
            onToggleAutoEndTurn={props.onToggleAutoEndTurn}
            onToggleAutoFocus={props.onToggleAutoFocus}
            onToggleOpponentMode={props.onToggleOpponentMode}
            onRestartMatch={props.onRestartMatch}
            onOpenLauncher={props.onOpenLauncher}
            onOpenCodex={props.onOpenCodex}
            onSwitchShowcase={props.onSwitchShowcase}
            onGoHome={props.onGoHome}
          />
        )}

        {props.webglContextLost && (
          <div class="webgl-recovery-banner journal-index-card" data-testid="webgl-context-lost-banner" role="alert">
            <span>{t('settings.webglLost', undefined, locale)}</span>
            <button type="button" class="touch-btn is-active" onClick={props.onReloadAfterContextLoss}>
              {t('settings.webglRestore', undefined, locale)}
            </button>
          </div>
        )}

        {showPowerDock && (
          <div
            class={`power-stamp-dock ${flipRight ? 'is-right' : 'is-left'}`}
            data-testid="power-stamp-dock"
          >
            {hasReadyPower ? (
              <>
                <span class="power-ready-callout">
                  <StampIcon kind="star" className="pip-icon" />
                  <span>{isEn ? 'Power Ready' : '必杀就绪'}</span>
                </span>
                {powerAvail.copReady && (
                  <button
                    type="button"
                    class="touch-btn power-stamp-btn is-cop"
                    data-testid="activate-cop-btn"
                    onClick={() => props.onActivatePowerClick('cop')}
                  >
                    <StampIcon kind="star" className="pip-icon" />
                    <span>
                      {isEn
                        ? `COP · ${localizeCoInfo(activePlayer.primaryCo, locale).copName} (${formatStars(powerAvail.copRequired)}★)`
                        : `发动必杀 · ${priCoDef.copName} (${formatStars(powerAvail.copRequired)}★)`}
                    </span>
                  </button>
                )}
                {powerAvail.scopReady && (
                  <button
                    type="button"
                    class="touch-btn power-stamp-btn is-scop"
                    data-testid="activate-scop-btn"
                    onClick={() => props.onActivatePowerClick('scop')}
                  >
                    <StampIcon kind="star" className="pip-icon" />
                    <span>
                      {isEn
                        ? `SCOP · ${localizeCoInfo(activePlayer.primaryCo, locale).scopName} (${formatStars(powerAvail.scopRequired)}★)`
                        : `超必杀 · ${priCoDef.scopName} (${formatStars(powerAvail.scopRequired)}★)`}
                    </span>
                  </button>
                )}
                {powerAvail.tagReady && (
                  <button
                    type="button"
                    class="touch-btn power-stamp-btn is-tag"
                    data-testid="activate-tag-btn"
                    onClick={() => props.onActivatePowerClick('tag')}
                  >
                    <StampIcon kind="attack" className="pip-icon" />
                    <span>
                      {isEn
                        ? `Dual Tag · ${localizeTagSynergyName(activePlayer.primaryCo, activePlayer.secondaryCo, tagSynergy.name, locale)}`
                        : `双重轰鸣 · ${tagSynergy.name}`}
                    </span>
                  </button>
                )}
              </>
            ) : hqCoordForPri ? (
              <button
                type="button"
                class="touch-btn power-stamp-btn is-locked-hint"
                data-testid="power-need-vehicle-hint"
                onClick={() => props.onFocusHintCoord(hqCoordForPri)}
              >
                <StampIcon kind="star" className="pip-icon" />
                <span>
                  {isEn
                    ? `Charged (${powerAvail.primaryEnergy.toFixed(1)}★) · Deploy Lead CO at HQ first`
                    : `能量已满 (${powerAvail.primaryEnergy.toFixed(1)}★) · 需先点击 HQ 出击主将座驾`}
                </span>
              </button>
            ) : (
              <span class="power-locked-banner" data-testid="power-need-vehicle-hint">
                {isEn
                  ? '★ Charged · Deploy Lead CO vehicle to activate Power'
                  : '★ 能量已满 · 需主将座驾在场方可发动必杀'}
              </span>
            )}
          </div>
        )}

        {shouldShowBriefingPill && checklistPillSummary && (
          <button
            type="button"
            class={`touch-btn mission-briefing-pill faction-border-${activePlayer.faction}${state.boss ? ' has-boss-bar' : ''}`}
            data-testid="mission-briefing-pill"
            aria-label={
              isEn
                ? `Expand ${checklistPillSummary.label}`
                : `展开 ${checklistPillSummary.label} 实时任务清单`
            }
            onClick={handleReopenStickyCard}
          >
            <span aria-hidden="true">📋</span>
            <span>{checklistPillSummary.label}</span>
            <span class="mission-briefing-caret" aria-hidden="true">
              ▾
            </span>
          </button>
        )}

        {shouldShowStickyCard && (() => {
            const hint = props.activeHint;
            const speaker = hint?.speakerCo;
            const hasPortrait = Boolean(speaker && AVAILABLE_CO_PORTRAITS.includes(speaker));
            const missionBriefing = isCampaignMatch ? getMissionBriefing(state.mapId) : null;
            const missionCode =
              state.campaign?.code ?? resolvedMapSpec?.campaign?.code ?? '';
            const parDays =
              state.campaign?.parDays ??
              resolvedMapSpec?.campaign?.parDays ??
              (state.width >= 14 ? 12 : 9);
            const overPar = state.day > parDays;
            const locCampaign = localizeCampaignSpec(state.mapId, state.campaign, locale, narrativePack);
            const locBriefing = localizeMissionBriefing(missionBriefing ?? undefined, locale, narrativePack);
            const locHint =
              hint && locCampaign?.hints
                ? locCampaign.hints.find((h) => h.id === hint.id) ?? hint
                : hint;
            const locPuzzle = state.puzzle
              ? localizePuzzleMeta(state.mapId, resolvedMapSpec?.name ?? state.mapId, state.puzzle, locale, narrativePack)
              : null;
            const speakerLoc = speaker ? localizeCoInfo(speaker, locale) : null;
            return (
              <aside
                class={`tutorial-sticky ${hasPortrait ? 'has-avatar' : ''}${state.boss ? ' has-boss-bar' : ''}`}
                data-testid="tutorial-sticky"
              >
                <div class="tutorial-sticky-layout">
                  {hasPortrait && speaker && speakerLoc && (
                    <div class="tutorial-sticky-avatar-frame">
                      <img
                        src={`/assets/portraits/${speaker}.webp`}
                        alt={speakerLoc.name}
                        class="tutorial-sticky-avatar"
                        loading="eager"
                        decoding="sync"
                        data-testid="tutorial-sticky-avatar"
                      />
                    </div>
                  )}
                  <div class="tutorial-sticky-content">
                    <div class="tutorial-sticky-head">
                      <span
                        class={`badge faction-bg-${speaker ? CO_DEFS[speaker].faction : state.players[0]?.faction ?? 'crimson'}`}
                      >
                        {speakerLoc
                          ? speakerLoc.name
                          : missionCode
                            ? isEn
                              ? `${missionCode} · Orders`
                              : `${missionCode} · 战地要务`
                            : isEn
                              ? 'Briefing'
                              : '战术简报'}
                      </span>
                      <strong>
                        {locHint
                          ? locHint.title
                          : locBriefing?.subtitle ??
                            (locPuzzle
                              ? locPuzzle.name
                              : resolvedMapSpec
                                ? localizeMapName(resolvedMapSpec.id, resolvedMapSpec.name, locale)
                                : isEn
                                  ? 'Current Objectives'
                                  : '当前任务清单')}
                      </strong>
                    </div>
                    {locHint ? (
                      <p class="tutorial-sticky-body">{locHint.body}</p>
                    ) : locCampaign?.objectiveSummary ? (
                      <p class="tutorial-sticky-body">{locCampaign.objectiveSummary}</p>
                    ) : locPuzzle ? (
                      <div class="puzzle-hud-objective" data-testid="puzzle-hud-objective">
                        <p class="tutorial-sticky-body">
                          <strong>
                            {isEn
                              ? `${locPuzzle.meta.code} · ${locPuzzle.meta.mechanicTag} (${locPuzzle.meta.turnLimit}T limit)`
                              : `${locPuzzle.meta.code} · ${locPuzzle.meta.mechanicTag}（限 ${locPuzzle.meta.turnLimit} 回合）`}
                          </strong>
                          {isEn ? `: ${locPuzzle.meta.objectiveSummary}` : `：${locPuzzle.meta.objectiveSummary}`}
                        </p>
                        <div class="puzzle-instant-retry-row">
                          <details class="puzzle-hint-details">
                            <summary>{isEn ? 'Show Tactical Hint' : '展开参谋战术提示'}</summary>
                            <p>{locPuzzle.meta.hintText}</p>
                          </details>
                          <button
                            type="button"
                            class="touch-btn puzzle-instant-retry-btn"
                            data-testid="puzzle-instant-retry-btn"
                            onClick={() => (props.onInstantRetry ?? props.onRestartMatch)()}
                          >
                            {isEn ? '⚡ Retry (R)' : '⚡ 极速重开 (R)'}
                          </button>
                        </div>
                      </div>
                    ) : null}
                    {(() => {
                      const bs = evaluateBonusStamp(state, 0);
                      if (!bs) return null;
                      const bsSpec = locCampaign?.bonusStamp ?? bs.spec;
                      return (
                        <div
                          class={`bonus-stamp-inline ${bs.achieved ? 'is-earned' : ''}`}
                          data-testid="hud-bonus-stamp"
                        >
                          <StampIcon kind="star" className="inline-stamp" />
                          <span>
                            {isEn
                              ? `Bonus "${bsSpec.title}": ${bsSpec.desc}`
                              : `荣誉章「${bsSpec.title}」：${bsSpec.desc}（${bs.statusText}）`}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                </div>
                {isCampaignMatch && checklistItems.length > 0 && (
                  <section
                    class="mission-checklist-section"
                    aria-label={isEn ? 'Live Mission Orders' : '实时任务清单'}
                  >
                    <div class="mission-checklist-head">
                      <span class="mission-checklist-title">
                        {isEn ? 'Field Orders Checklist' : '战地要务清单'}
                      </span>
                      <span
                        class={`mission-pace-pill ${overPar ? 'is-over' : 'is-on-pace'}`}
                        data-testid="mission-pace-pill"
                      >
                        {isEn
                          ? `S-Par · Day ${state.day}/${parDays}`
                          : `S级基准 · 第${state.day}/${parDays}天`}
                      </span>
                    </div>
                    <ul class="mission-checklist-list" data-testid="mission-checklist">
                      {checklistItems.map((item, idx) => (
                        <li
                          key={item.id}
                          class={`mission-checklist-item is-${item.status} kind-${item.kind}`}
                          data-testid={`mission-checklist-item-${idx}`}
                        >
                          <span
                            class={`mission-checklist-glyph is-${item.status}`}
                            aria-hidden="true"
                          >
                            {CHECKLIST_STATUS_GLYPH[item.status]}
                          </span>
                          <div class="mission-checklist-text">
                            <span class="mission-checklist-label">{item.label}</span>
                            <span class="mission-checklist-detail">{item.detail}</span>
                          </div>
                          {item.coord && (
                            <button
                              type="button"
                              class="touch-btn mission-checklist-focus-btn"
                              data-testid={`checklist-focus-${idx}`}
                              aria-label={isEn ? `Focus ${item.label}` : `定位 ${item.label}`}
                              onClick={() => props.onFocusHintCoord(item.coord!)}
                            >
                              {isEn ? '🎯 Focus' : '🎯 定位'}
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                <div class="tutorial-sticky-actions">
                  {hint?.focusCoord && (
                    <button
                      type="button"
                      class="touch-btn"
                      data-testid="focus-hint-btn"
                      onClick={() =>
                        props.onFocusHintCoord({
                          x: hint.focusCoord![0],
                          y: hint.focusCoord![1]
                        })
                      }
                    >
                      {isEn ? 'Focus' : '定位'}
                    </button>
                  )}
                  <button
                    type="button"
                    class="touch-btn is-active"
                    data-testid="dismiss-hint-btn"
                    onClick={handleDismissStickyCard}
                  >
                    {isEn ? (hint ? 'Got It' : 'Hide') : hint ? '知道了' : '收起'}
                  </button>
                </div>
              </aside>
            );
          })()}

        {/* 底角自动避让战地手账档案卡 + 拍立得 CO 预留槽 */}
        <div
          class={`info-card journal-dossier ${flipRight ? 'is-right' : 'is-left'}`}
          data-testid="info-card"
        >
          <CoPortraitSlot faction={activePlayer.faction} coId={activePlayer.primaryCo} />
          <div class="info-dossier-body">
            <div class="info-co-bar">
              {(() => {
                const totalStars = Math.max(
                  1,
                  Math.min(10, Math.ceil(powerAvail.scopRequired - 1e-4))
                );
                const copStars = Math.max(1, Math.min(totalStars, Math.round(powerAvail.copRequired)));
                return (
                  <div
                    class={`co-energy-capsule ${hasReadyPower ? 'is-ready' : ''}`}
                    data-testid="co-energy-strip"
                    title={
                      isEn
                        ? `Combat charges CO meter; ${formatStars(powerAvail.copRequired)}★ unlocks COP, ${formatStars(powerAvail.scopRequired)}★ unlocks SCOP`
                        : `交战即可充能；满 ${formatStars(powerAvail.copRequired)}★ 可发动普通必杀，满 ${formatStars(powerAvail.scopRequired)}★ 可发动超必杀`
                    }
                  >
                    <span class="co-energy-label">
                      {locale === 'en-US' ? 'Power' : '必杀能量'}
                    </span>
                    <strong class="co-energy-name">
                      {locale === 'en-US'
                        ? `1 ${localizeCoInfo(activePlayer.primaryCo, locale).name}`
                        : `主 ${priCoDef.name}`}
                    </strong>
                    <span class="co-star-meter" aria-hidden="true">
                      {Array.from({ length: totalStars }, (_, idx) => {
                        const fillPct = Math.max(
                          0,
                          Math.min(100, Math.round((powerAvail.primaryEnergy - idx) * 100))
                        );
                        const tierClass = idx < copStars ? 'is-cop-tier' : 'is-scop-tier';
                        const fillState =
                          fillPct >= 100 ? 'is-full' : fillPct > 0 ? 'is-partial' : '';
                        return (
                          <>
                            {idx === copStars && (
                              <i
                                key={`div-${idx}`}
                                class="co-star-divider"
                                title={
                                  isEn
                                    ? `${copStars}★ unlocks COP`
                                    : `满 ${copStars}★ 解锁 COP 必杀`
                                }
                              />
                            )}
                            <span key={`star-${idx}`} class={`co-star-pip ${tierClass} ${fillState}`}>
                              <i class="co-star-pip-fill" style={{ width: `${fillPct}%` }} />
                              <span class="co-star-glyph">★</span>
                            </span>
                          </>
                        );
                      })}
                    </span>
                    <span class="co-energy-nums">
                      {powerAvail.primaryEnergy.toFixed(1)}/{formatStars(powerAvail.copRequired)}·
                      {formatStars(powerAvail.scopRequired)}★
                    </span>
                    {(() => {
                      const underdog = computeUnderdogResolve(state, activePlayer.index);
                      if (underdog.tier <= 0) return null;
                      return (
                        <span
                          class={`underdog-resolve-badge is-tier-${underdog.tier}`}
                          data-testid="underdog-resolve-badge"
                          title={
                            isEn
                              ? `Underdog Resolve: trailing army value boosts CO charge by +${underdog.bonusPct}% until caught up`
                              : `逆风振奋：当前兵力价值落后，CO 战斗充能透明提升 +${underdog.bonusPct}%，追平后自动消退`
                          }
                        >
                          {isEn ? `Comeback +${underdog.bonusPct}%` : `逆风振奋 +${underdog.bonusPct}%`}
                        </span>
                      );
                    })()}
                  </div>
                );
              })()}
              {(() => {
                const closing = computeClosingFrontline(state);
                if (!closing.enabled) return null;
                return (
                  <span
                    class={`closing-frontline-pill ${closing.isWarningDay ? 'is-warning' : ''}`}
                    data-testid="closing-frontline-pill"
                    title={
                      isEn
                        ? 'Closing Space active: units caught in outer soot rings lose 15 HP at turn start (min 10 HP)'
                        : '铁幕合围已开启：滞留外圈煤烟警戒带的单位每回合初受 -15 HP 侵蚀（最低留 10 HP）'
                    }
                  >
                    {closing.isWarningDay
                      ? isEn
                        ? `Ring Shrinks Day ${closing.nextShrinkDay}`
                        : `缩圈预警：第 ${closing.nextShrinkDay} 天合围`
                      : closing.activeRingDepth > 0
                        ? isEn
                          ? `Closing Ring #${closing.activeRingDepth}`
                          : `铁幕合围 · 第 ${closing.activeRingDepth} 环`
                        : isEn
                          ? `Ring Starts Day ${closing.nextShrinkDay ?? 5}`
                          : `第 ${closing.nextShrinkDay ?? 5} 天起合围`}
                  </span>
                );
              })()}
              {activePlayer.secondaryCo && (
                <span class="info-co-chip is-sec">
                  {locale === 'en-US'
                    ? `2 ${localizeCoInfo(activePlayer.secondaryCo, locale).name}`
                    : `副 ${CO_DEFS[activePlayer.secondaryCo].name}`}{' '}
                  {powerAvail.secondaryEnergy.toFixed(1)}/{formatStars(powerAvail.secScopRequired)}★
                </span>
              )}
              <span
                class={`info-d2d-tag ${getActiveD2dCo(state, activePlayer.index) ? 'is-live' : ''}`}
                data-testid="co-d2d-status"
              >
                {getActiveD2dCo(state, activePlayer.index)
                  ? locale === 'en-US'
                    ? 'D2D Live'
                    : 'D2D 生效'
                  : state.day < 3 && activePlayer.freeSortiesUsed === 0
                    ? locale === 'en-US'
                      ? 'D3 HQ Sortie'
                      : 'D3 HQ出击'
                    : !powerAvail.vehicleAlive
                      ? locale === 'en-US'
                        ? 'Sortie at HQ'
                        : '需HQ出击座驾'
                      : locale === 'en-US'
                        ? 'Standby'
                        : '待命'}
              </span>
            </div>
            <div class="info-terrain-line">
              <span class="info-title">
                {localizeTerrainName(inspectTerrainDef.id, locale)}
              </span>
              {renderDefenseStamps(inspectTerrainDef.stars, locale)}
              {inspectTile && inspectTerrainDef.capturable && inspectTile.captureProgress > 0 && (
                <span class="info-extra info-capture-strip" data-testid="info-capture-bar">
                  <StampIcon kind="capture" className="inline-stamp" />
                  <span>
                    {isEn
                      ? `Cap ${inspectTile.captureProgress}/20`
                      : `占领 ${inspectTile.captureProgress}/20`}
                  </span>
                  <span class="info-capture-track">
                    <i
                      style={{
                        width: `${Math.min(100, (inspectTile.captureProgress / 20) * 100)}%`
                      }}
                    />
                  </span>
                </span>
              )}
              {inspectTile?.terrain === 'pipe_seam' && (
                <span class="info-extra">
                  {isEn ? `HP ${inspectTile.seamHp ?? 0}` : `耐久 ${inspectTile.seamHp ?? 0}`}
                </span>
              )}
            </div>
            {inspectUnit && inspectUnitDef ? (
              <div class="info-unit-line">
                <span class={`info-unit-name faction-ink-${state.players[inspectUnit.owner]?.faction ?? 'crimson'}`}>
                  {inspectUnit.isCoVehicle
                    ? `${locale === 'en-US' ? localizeCoInfo(inspectUnit.isCoVehicle, locale).name : CO_DEFS[inspectUnit.isCoVehicle].vehicleName}★`
                    : localizeUnitName(inspectUnitDef.id, locale)}
                </span>
                {inspectUnit.isCoVehicle ? (
                  <span class="elite-unit-chip is-co" data-testid="info-elite-chip">
                    {state.players[inspectUnit.owner]?.primaryCo === inspectUnit.isCoVehicle
                      ? locale === 'en-US'
                        ? 'Lead Ace'
                        : '王牌主将'
                      : locale === 'en-US'
                        ? 'Tag Ace'
                        : '王牌副将'}
                  </span>
                ) : inspectUnit.type === 'LEV' ? (
                  <span class="elite-unit-chip is-apex" data-testid="info-elite-chip">
                    {locale === 'en-US' ? 'Apex Armor' : '重装精英'}
                  </span>
                ) : null}
                <span
                  class={`zoc-stamp ${unitExertsZoc(inspectUnit) ? 'is-active' : 'is-none'}`}
                  data-testid="zoc-badge"
                  title={
                    unitExertsZoc(inspectUnit)
                      ? isEn
                        ? 'Direct ground armor: blocks enemy movement past adjacent hexes'
                        : '近战地面装甲单位：阻拦敌军擦身穿过相邻六格'
                      : isEn
                        ? 'Infantry/Indirect/Air: does not block enemy movement'
                        : '步兵/远程/空军：不阻拦敌方穿行'
                  }
                >
                  {unitExertsZoc(inspectUnit)
                    ? locale === 'en-US'
                      ? 'ZOC'
                      : '控制区 ZOC'
                    : locale === 'en-US'
                      ? 'No ZOC'
                      : '无控制区'}
                </span>
                {isEffectiveFogActive(state) &&
                  inspectUnit.owner === state.activePlayer &&
                  inspectTile &&
                  TERRAIN_DEFS[inspectTile.terrain].forestConcealment &&
                  inspectUnitDef.moveType !== 'AIR' && (
                    <span class="concealed-stamp" data-testid="concealed-badge">
                      {locale === 'en-US' ? 'Hidden' : '隐蔽'}
                    </span>
                  )}
                <span>HP {visualHp(inspectUnit.hp)}/10</span>
                <span>
                  {locale === 'en-US' ? 'F' : '油'} {inspectUnit.fuel}/{inspectUnitDef.maxFuel}
                </span>
                <span>
                  {locale === 'en-US' ? 'A' : '弹'}{' '}
                  {inspectUnit.ammo === null ? '∞' : `${inspectUnit.ammo}/${inspectUnitDef.maxAmmo}`}
                </span>
                {inspectUnit.cargoIds.length > 0 && (
                  <span class="info-cargo">{locale === 'en-US' ? 'Cargo 1' : '已载 1'}</span>
                )}
              </div>
            ) : inspectBossPart && state.boss ? (
              <div class="info-unit-line" data-testid="info-boss-line">
                <span class="info-unit-name faction-ink-soot">
                  {localizeBossName(state.boss.name, locale)}·
                  {inspectBossPart.id === 'engine'
                    ? isEn
                      ? 'Locomotive'
                      : '牵引车头'
                    : inspectBossPart.id === 'boiler'
                      ? isEn
                        ? 'Boiler Car'
                        : '高压锅炉'
                      : isEn
                        ? 'Main Turret'
                        : '巨炮主塔'}
                </span>
                <span class="elite-unit-chip is-apex">
                  {isEn ? 'Mega Armor' : '巨构装甲'}
                </span>
                <span>HP {Math.max(0, inspectBossPart.hp)}/{inspectBossPart.maxHp}</span>
                <span class="info-extra">
                  {inspectBossPart.hp <= 0
                    ? isEn
                      ? 'Wrecked'
                      : '已摧毁残骸'
                    : inspectBossPart.id === 'engine'
                      ? isEn
                        ? 'Destroy to halt'
                        : '击毁停进'
                      : inspectBossPart.id === 'boiler'
                        ? isEn
                          ? 'Destroy to slow fire'
                          : '击毁降射速'
                        : isEn
                          ? 'Destroy to win'
                          : '击毁获胜'}
                </span>
              </div>
            ) : (
              (() => {
                const buildingHint =
                  inspectTile &&
                  inspectTile.owner === state.activePlayer &&
                  inspectTile.terrain === 'hq'
                    ? isEn
                      ? 'Click for Hangar'
                      : '点击整备'
                    : getEffectiveTileBuildMoveTypes(state, inspectTile, state.activePlayer).length > 0
                      ? canTileBuildNow(state, inspectCoord)
                        ? isEn
                          ? 'Click to Build'
                          : '点击征用'
                        : isEn
                          ? 'Low Funds'
                          : '经费不足'
                      : '';
                return buildingHint ? (
                  <div class="info-unit-line is-muted">{buildingHint}</div>
                ) : null;
              })()
            )}
          </div>
          {activePlayer.secondaryCo && (
            <button
              type="button"
              class={`touch-btn info-swap-btn ${canSwapCoNow(state) && !props.isAiTurn ? '' : 'is-disabled'}`}
              disabled={!canSwapCoNow(state) || props.isAiTurn}
              data-testid="swap-co-btn"
              title={
                isEn
                  ? 'Swap primary & secondary CO before acting (1/turn)'
                  : '行动前切换主副指挥官（每回合 1 次）'
              }
              onClick={props.onSwapCoClick}
            >
              {locale === 'en-US' ? 'Swap' : '换席'}
            </button>
          )}
        </div>
      </div>
      )}

      {/* 卸载选格提示条 */}
      {uiState.mode === 'drop_select' && (
        <div class="drop-banner">
          <span>{isEn ? 'Select a highlighted hex to unload' : '点击高亮邻格卸载'}</span>
          <button type="button" class="touch-btn" onClick={props.onCancelUi}>
            {isEn ? 'Cancel' : '取消'}
          </button>
        </div>
      )}

      {/* 柠檬黄手账便利贴伤害预估 */}
      {forecastScreen && forecastData && (
        <div
          class="forecast-pill"
          data-testid="forecast-pill"
          style={{
            left: `${Math.round(clamp(forecastScreen.x - Math.round(68 * uiScale), 12, Math.max(12, viewportSize.width - Math.round(210 * uiScale))))}px`,
            top: `${Math.round(clamp(forecastScreen.y - Math.round(56 * uiScale), Math.round(72 * uiScale), Math.max(Math.round(72 * uiScale), viewportSize.height - Math.round(115 * uiScale))))}px`
          }}
        >
          <div class="forecast-row">
            <span class="forecast-atk">
              {isEn ? 'ATK' : '攻'} {forecastData.minDmg}%~{forecastData.maxDmg}%
              {forecastData.minDmg >= forecastData.defenderHp && (
                <StampIcon kind="skull" className="inline-stamp" />
              )}
            </span>
            {!forecastData.isSeam && !forecastData.isBossPart ? (
              <span class="forecast-counter">
                {isEn ? 'CTR' : '反'} {forecastData.minCounter}%~{forecastData.maxCounter}%
              </span>
            ) : forecastData.isBossPart ? (
              <span class="forecast-counter">
                {isEn ? 'No Counter · Car Armor' : '无反击 · 车厢装甲'}
              </span>
            ) : null}
          </div>
          {uiState.mode === 'quick_aim_confirm' &&
            getAbandoningCaptureProgress(state, uiState.unitId, uiState.dest) > 0 && (
              <div class="abandon-capture-warn" data-testid="abandon-capture-warning">
                {isEn
                  ? `Moving resets capture (${getAbandoningCaptureProgress(state, uiState.unitId, uiState.dest)}/20)!`
                  : `移位开火将清零占领 (${getAbandoningCaptureProgress(state, uiState.unitId, uiState.dest)}/20)！`}
              </div>
            )}
          {uiState.mode === 'quick_aim_confirm' && (
            <button
              type="button"
              class="touch-btn is-active forecast-fire-btn"
              data-testid="forecast-fire-btn"
              onClick={props.onQuickFireConfirm}
            >
              <StampIcon kind="attack" />
              <span>{isEn ? 'Confirm Fire' : '确认开火'}</span>
            </button>
          )}
        </div>
      )}

      {/* 贴身纸签行动菜单 */}
      {uiState.mode === 'action_menu' && (() => {
        const abandonPts = getAbandoningCaptureProgress(state, uiState.unitId, uiState.dest);
        const actingUnit = state.units.find((u) => u.id === uiState.unitId);
        const showCoPowerActions =
          !props.isAiTurn &&
          Boolean(
            actingUnit &&
              actingUnit.owner === state.activePlayer &&
              actingUnit.isCoVehicle === activePlayer.primaryCo &&
              uiState.path.length <= 1 &&
              hasReadyPower
          );
        const restHeal =
          abandonPts === 0 && uiState.path.length <= 1 && actingUnit
            ? getStationaryRestHeal(state, actingUnit, uiState.dest)
            : 0;
        const restInBuilding =
          restHeal > 0 && actingUnit
            ? isOwnedGarrisonForUnit(state.tiles[uiState.dest.y]?.[uiState.dest.x], actingUnit)
            : false;
        const waitLabel =
          abandonPts > 0
            ? isEn
              ? 'Abandon Cap & Wait'
              : '放弃占领待机'
            : restHeal > 0
              ? isEn
                ? `${restInBuilding ? 'Garrison Rest' : 'Field Rest'} (+${Math.ceil(restHeal / 10)} HP)`
                : `${restInBuilding ? '驻守休整' : '原地休整'} (+${Math.ceil(restHeal / 10)} HP)`
              : isEn
                ? 'Wait'
                : '待机';
        return (
          <div
            class="action-menu"
            data-testid="action-menu"
            style={{ left: `${Math.round(menuLeft)}px`, top: `${Math.round(menuTop)}px` }}
          >
            {abandonPts > 0 && (
              <div class="abandon-capture-warn" data-testid="abandon-capture-warning">
                {isEn
                  ? `Leaving resets capture (${abandonPts}/20)!`
                  : `移开将清零占领 (${abandonPts}/20)！`}
              </div>
            )}
            {showCoPowerActions && powerAvail.tagReady && (
              <button
                type="button"
                class="touch-btn action-btn is-power is-power-tag"
                data-testid="action-power-tag-btn"
                onClick={() => props.onMenuAction('power_tag')}
              >
                <StampIcon kind="attack" />
                <span>
                  {isEn
                    ? `Dual Tag · ${localizeTagSynergyName(activePlayer.primaryCo, activePlayer.secondaryCo, tagSynergy.name, locale)}`
                    : `双重轰鸣 · ${tagSynergy.name}`}
                </span>
              </button>
            )}
            {showCoPowerActions && powerAvail.scopReady && (
              <button
                type="button"
                class="touch-btn action-btn is-power is-power-scop"
                data-testid="action-power-scop-btn"
                onClick={() => props.onMenuAction('power_scop')}
              >
                <StampIcon kind="star" />
                <span>
                  {isEn
                    ? `SCOP · ${localizeCoInfo(activePlayer.primaryCo, locale).scopName}`
                    : `超必杀 · ${priCoDef.scopName}`}
                </span>
              </button>
            )}
            {showCoPowerActions && powerAvail.copReady && (
              <button
                type="button"
                class="touch-btn action-btn is-power"
                data-testid="action-power-cop-btn"
                onClick={() => props.onMenuAction('power_cop')}
              >
                <StampIcon kind="star" />
                <span>
                  {isEn
                    ? `COP · ${localizeCoInfo(activePlayer.primaryCo, locale).copName}`
                    : `必杀 · ${priCoDef.copName}`}
                </span>
              </button>
            )}
            {uiState.actions.attackTargets.length > 0 && (
              <button
                type="button"
                class="touch-btn action-btn is-danger"
                onClick={() => props.onMenuAction('attack')}
              >
                <StampIcon kind="attack" />
                <span>{isEn ? 'Fire' : '攻击'}</span>
              </button>
            )}
            {uiState.actions.canCapture && (
              <button
                type="button"
                class="touch-btn action-btn is-capture"
                onClick={() => props.onMenuAction('capture')}
              >
                <StampIcon kind="capture" />
                <span>{isEn ? 'Capture' : '占领'}</span>
              </button>
            )}
            {uiState.actions.joinTargetId && (
              <button
                type="button"
                class="touch-btn action-btn"
                onClick={() => props.onMenuAction('join')}
              >
                <StampIcon kind="join" />
                <span>{isEn ? 'Join' : '合流'}</span>
              </button>
            )}
            {uiState.actions.loadTransportId && (
              <button
                type="button"
                class="touch-btn action-btn"
                onClick={() => props.onMenuAction('load')}
              >
                <StampIcon kind="load" />
                <span>{isEn ? 'Load' : '搭载'}</span>
              </button>
            )}
            {uiState.actions.dropTargets.length > 0 && (
              <button
                type="button"
                class="touch-btn action-btn"
                onClick={() => props.onMenuAction('drop')}
              >
                <StampIcon kind="drop" />
                <span>{isEn ? 'Drop' : '卸载'}</span>
              </button>
            )}
            {uiState.actions.canSupply && (
              <button
                type="button"
                class="touch-btn action-btn"
                onClick={() => props.onMenuAction('supply')}
              >
                <StampIcon kind="supply" />
                <span>{isEn ? 'Supply' : '补给'}</span>
              </button>
            )}
            {uiState.actions.canWait && (
              <button
                type="button"
                class={`touch-btn action-btn ${abandonPts > 0 ? 'is-warn-wait' : restHeal > 0 ? 'is-rest-heal' : ''}`}
                data-testid="action-wait-btn"
                onClick={() => props.onMenuAction('wait')}
              >
                <StampIcon kind="wait" />
                <span>{waitLabel}</span>
              </button>
            )}
            <button
              type="button"
              class="touch-btn action-btn is-cancel"
              onClick={() => props.onMenuAction('cancel')}
            >
              <StampIcon kind="cancel" />
              <span>{isEn ? 'Cancel' : '取消'}</span>
            </button>
          </div>
        );
      })()}

      {/* 铸造厂 / 空港纸艺征用单 */}
      {uiState.mode === 'build_modal' && (
        <div class="modal-backdrop" data-testid="build-modal" onClick={props.onCancelUi}>
          <div class="modal-card build-modal journal-casefile" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <span>
                {buildTile?.terrain === 'airport'
                  ? isEn
                    ? 'Airport Requisition'
                    : '空港征用'
                  : isEn
                    ? 'Factory Requisition'
                    : '工厂征用'}
              </span>
              <span class="funds-text">{activePlayer.funds.toLocaleString()}G</span>
              <button
                type="button"
                class="touch-btn"
                aria-label={isEn ? 'Close modal' : '关闭弹窗'}
                onClick={props.onCancelUi}
              >
                <StampIcon kind="cancel" />
              </button>
            </div>
            <div class="build-list">
              {buildUnits.map((def) => {
                const effCost = getEffectiveUnitBuildCost(state, state.activePlayer, def.id);
                const canAfford = activePlayer.funds >= effCost;
                const roleTag = def.canCapture
                  ? isEn
                    ? 'Capture'
                    : '占领'
                  : def.isIndirect
                    ? isEn
                      ? `Range ${def.minRange}~${def.maxRange}`
                      : `远程 ${def.minRange}~${def.maxRange}`
                    : def.carryCapacity > 0
                      ? isEn
                        ? 'Supply Rig'
                        : '运输补给'
                      : isEn
                        ? `Move ${def.move}`
                        : `移动 ${def.move}`;
                const thumbUrl = PAPER_MANIFEST[`${def.id}_${activePlayer.faction}_right`]?.url;
                return (
                  <button
                    key={def.id}
                    type="button"
                    class={`touch-btn build-item ${canAfford ? '' : 'is-disabled'}`}
                    disabled={!canAfford}
                    data-testid={`build-unit-${def.id}`}
                    onClick={() => props.onBuildSelect(def.id)}
                  >
                    <span class="build-item-left">
                      {thumbUrl && <img class="build-thumb" src={thumbUrl} alt="" loading="lazy" decoding="async" />}
                      <span class="build-item-name">{localizeUnitName(def.id, locale)}</span>
                    </span>
                    <span class="build-item-meta">{roleTag}</span>
                    <span class="build-item-cost">{effCost.toLocaleString()}G</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* HQ 机库整备单 */}
      {uiState.mode === 'hq_modal' && (
        <div class="modal-backdrop" data-testid="hq-modal" onClick={props.onCancelUi}>
          <div class="modal-card hq-modal journal-casefile" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <span>{isEn ? `HQ Hangar · Day ${state.day}` : `司令部机库 · Day ${state.day}`}</span>
              <span class="funds-text">{activePlayer.funds.toLocaleString()}G</span>
              <button
                type="button"
                class="touch-btn"
                aria-label={isEn ? 'Close modal' : '关闭弹窗'}
                onClick={props.onCancelUi}
              >
                <StampIcon kind="cancel" />
              </button>
            </div>
            <div class="hq-slot-list">
              {getPlayerCoHangarStatuses(state, state.activePlayer).map((slot) => {
                const coDef = CO_DEFS[slot.coId];
                const coInfo = localizeCoInfo(slot.coId, locale);
                const coCombat = localizeCoCombatDetails(slot.coId, locale);
                const btnLabel =
                  slot.status === 'alive'
                    ? isEn
                      ? 'Deployed'
                      : '已在战场'
                    : slot.status === 'locked'
                      ? isEn
                        ? `Unlocks D${slot.unlockDay}`
                        : `Day ${slot.unlockDay} 解锁`
                      : slot.status === 'cooldown'
                        ? isEn
                          ? `Repairing (D${slot.unlockDay})`
                          : `修整中 (D${slot.unlockDay})`
                        : slot.status === 'hq_occupied'
                          ? isEn
                            ? 'HQ Occupied'
                            : 'HQ 被占用'
                          : slot.status === 'no_hq'
                            ? isEn
                              ? 'No HQ'
                              : '无 HQ'
                            : slot.status === 'no_funds'
                              ? isEn
                                ? `Need ${slot.cost.toLocaleString()}G`
                                : `不足 ${slot.cost.toLocaleString()}G`
                              : slot.cost === 0
                                ? isEn
                                  ? 'Free Sortie (0G)'
                                  : '免费出击 (0G)'
                                : isEn
                                  ? `Rebuild (${slot.cost.toLocaleString()}G)`
                                  : `重建 (${slot.cost.toLocaleString()}G)`;
                return (
                  <div key={slot.coId} class={`hq-co-card faction-border-${coDef.faction}`}>
                    <CoPortraitSlot faction={coDef.faction} coId={slot.coId} />
                    <div class="hq-co-body">
                      <div class="hq-co-head">
                        <span class={`badge faction-bg-${coDef.faction}`}>
                          {slot.role === 'primary'
                            ? isEn
                              ? 'Lead'
                              : '主席'
                            : isEn
                              ? 'Tag'
                              : '副席'}
                        </span>
                        <strong>
                          {coInfo.name} · {coCombat.vehicleName}
                        </strong>
                      </div>
                      <div class="hq-co-desc">
                        <b>{isEn ? 'Rig: ' : '座驾：'}</b>
                        {coCombat.vehicleTraitDesc}
                      </div>
                      <div class="hq-co-desc">
                        <b>{isEn ? 'D2D: ' : '被动：'}</b>
                        {coCombat.d2dDesc}
                      </div>
                      <div class="hq-co-desc">
                        <b>
                          {isEn
                            ? `Power (${coDef.copStars}★/${coDef.scopStars}★): `
                            : `必杀 (${coDef.copStars}★/${coDef.scopStars}★)：`}
                        </b>
                        {coCombat.scopDesc}
                      </div>
                    </div>
                    <button
                      type="button"
                      class={`touch-btn ${slot.canDeploy ? 'is-active' : 'is-disabled'}`}
                      disabled={!slot.canDeploy}
                      data-testid={`deploy-co-${slot.coId}`}
                      onClick={() => props.onDeployCoSelect(slot.coId)}
                    >
                      {btnLabel}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 翻开桌面战棋手册开局面板 */}
      {props.launcherOpen && (
        <div class="modal-backdrop" data-testid="launcher-modal">
          <div
            class={`modal-card launcher-card journal-casefile ${props.launcherTab === 'campaign' && props.campaignViewMode === 'map' ? 'is-world-map' : ''}`}
          >
            <div class="modal-header">
              <span class="launcher-header-title">
                <span class="badge">FOLDOUT</span>
                <span>
                  {isEn ? 'Foldout Tactics · Field Atlas' : '折页战记 · 战地沙盘手册'}
                </span>
              </span>
              <div class="launcher-header-actions">
                <button
                  type="button"
                  class="touch-btn launcher-nav-btn"
                  data-testid="launcher-home-btn"
                  onClick={props.onGoHome}
                >
                  {isEn ? 'Home' : '首页'}
                </button>
                {props.hasStartedMatch && (
                  <button
                    type="button"
                    class="touch-btn launcher-nav-btn"
                    data-testid="launcher-close-btn"
                    aria-label={isEn ? 'Return to current match' : '返回当前对局'}
                    onClick={props.onCloseLauncher}
                  >
                    <StampIcon kind="cancel" />
                  </button>
                )}
              </div>
            </div>
            <div class="launcher-tab-bar">
              <button
                type="button"
                class={`touch-btn ${props.launcherTab === 'skirmish' ? 'is-active' : ''}`}
                data-testid="launcher-tab-skirmish"
                onClick={() => props.onSetLauncherTab('skirmish')}
              >
                {t('launcher.tabSkirmish', undefined, locale)}
              </button>
              <button
                type="button"
                class={`touch-btn ${props.launcherTab === 'campaign' ? 'is-active' : ''}`}
                data-testid="launcher-tab-campaign"
                onClick={() => props.onSetLauncherTab('campaign')}
              >
                {locale === 'en-US' ? t('launcher.tabCampaign', undefined, locale) : '战役关卡'}
              </button>
              <button
                type="button"
                class={`touch-btn ${props.launcherTab === 'puzzles' ? 'is-active' : ''}`}
                data-testid="launcher-tab-puzzles"
                onClick={() => props.onSetLauncherTab('puzzles')}
              >
                {locale === 'en-US' ? 'Puzzles (20)' : '残局谜题'}
              </button>
              <button
                type="button"
                class={`touch-btn ${props.launcherTab === 'replays' ? 'is-active' : ''}`}
                data-testid="launcher-tab-replays"
                onClick={() => props.onSetLauncherTab('replays')}
              >
                {locale === 'en-US' ? 'Replays' : '录像回放'}
              </button>
              {props.onSetDifficulty && (
                <div class="launcher-difficulty-group" data-testid="launcher-difficulty-group">
                  {(
                    [
                      { id: 'story', zh: '休闲', en: 'Story', tipZh: '我方收入 +25%，S 级天数 +2', tipEn: 'Allied income +25%, S-Rank par +2 days' },
                      { id: 'standard', zh: '标准', en: 'Standard', tipZh: '官方平衡标准规则', tipEn: 'Standard balanced tactical rules' },
                      { id: 'commander', zh: '指挥官', en: 'Commander', tipZh: 'AI 满血协同搜索 + 收入 +15%，S 级天数 -1', tipEn: 'Full tactical AI search +15% income, S-Rank par -1 day' }
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      title={isEn ? d.tipEn : d.tipZh}
                      class={`touch-btn difficulty-pill is-${d.id} ${(props.difficulty ?? 'standard') === d.id ? 'is-active' : ''}`}
                      data-testid={`difficulty-${d.id}`}
                      onClick={() => props.onSetDifficulty?.(d.id)}
                    >
                      {locale === 'en-US' ? d.en : d.zh}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {props.launcherTab === 'skirmish' ? (
              <div class="launcher-skirmish-spread">
                <div class="launcher-spread-left">
                  <div class="launcher-co-picker" data-testid="launcher-co-picker">
                    <div class="launcher-synergy-line" data-testid="launcher-synergy-line">
                      {isEn ? 'Bond: ' : '羁绊：'}
                      {localizeTagSynergyName(
                        props.selectedCos[0],
                        props.selectedCos[1],
                        getTagSynergyInfo(props.selectedCos[0], props.selectedCos[1]).name,
                        locale
                      )}{' '}
                      +{getTagSynergyInfo(props.selectedCos[0], props.selectedCos[1]).bonusPct}%
                    </div>
                    <div class="launcher-co-summary">
                      {(
                        [
                          { slot: 'primary', idx: 0, label: t('launcher.primaryCo', undefined, locale) },
                          { slot: 'secondary', idx: 1, label: t('launcher.secondaryCo', undefined, locale) }
                        ] as const
                      ).map(({ slot, idx, label }) => {
                        const slotCoId = props.selectedCos[idx];
                        const slotCo = localizeCoInfo(slotCoId, locale);
                        return (
                          <div key={slot} class="launcher-slot-cell">
                            <button
                              type="button"
                              class={`touch-btn launcher-slot-btn ${props.coPickSlot === slot ? 'is-active' : ''}`}
                              data-testid={`co-slot-${slot}-btn`}
                              onClick={() => props.onSetCoPickSlot(slot)}
                            >
                              {AVAILABLE_CO_PORTRAITS.includes(slotCoId) && (
                                <span class="launcher-slot-avatar-frame">
                                  <img
                                    src={`/assets/portraits/${slotCoId}.webp`}
                                    alt=""
                                    class="launcher-slot-avatar"
                                    decoding="async"
                                  />
                                </span>
                              )}
                              <span class="launcher-slot-copy">
                                <span class="launcher-slot-role">
                                  {label}：{slotCo.name}
                                </span>
                                <small class="launcher-slot-sub">{slotCo.title}</small>
                              </span>
                            </button>
                            <button
                              type="button"
                              class="touch-btn launcher-slot-archive-btn"
                              data-testid={`inspect-co-${slotCoId}`}
                              title={isEn ? `View ${slotCo.name} dossier` : `查看${slotCo.name}人物志`}
                              aria-label={isEn ? `View ${slotCo.name} dossier` : `查看${slotCo.name}人物志`}
                              onClick={() => props.onOpenArchive(slotCoId)}
                            >
                              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                                <path
                                  d="M4 2.5h8v11l-4-2.8-4 2.8z"
                                  fill="currentColor"
                                />
                              </svg>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    <div class="launcher-co-grid">
                      {getSelectableSkirmishCos(props.campaignProgress, props.forceUnlockAllCos).map((coId) => {
                        const co = CO_DEFS[coId];
                        const unlocked = isCoUnlocked(coId, props.campaignProgress, props.forceUnlockAllCos);
                        const isPri = unlocked && props.selectedCos[0] === coId;
                        const isSec = unlocked && props.selectedCos[1] === coId;
                        if (!unlocked) {
                          const unlockCode = co.unlockAfterMapId === 'campaign_2_4' ? '2-4' : '2-3';
                          return (
                            <button
                              key={coId}
                              type="button"
                              disabled
                              class={`touch-btn launcher-co-pill faction-border-${co.faction} is-locked`}
                              data-testid={`pick-co-${coId}`}
                              title={
                                isEn
                                  ? `Clear mission ${unlockCode} to unlock`
                                  : `通关战役 ${unlockCode} 解锁`
                              }
                            >
                              <StampIcon kind="lock" className="co-lock-icon" />
                              <span>{localizeCoInfo(coId, locale).name}</span>
                              <span class="co-role-badge is-lock-tag">{unlockCode}</span>
                            </button>
                          );
                        }
                        return (
                          <button
                            key={coId}
                            type="button"
                            class={`touch-btn launcher-co-pill faction-border-${co.faction} ${isPri || isSec ? 'is-active' : ''}`}
                            data-testid={`pick-co-${coId}`}
                            onClick={() => props.onSelectLauncherCo(coId)}
                          >
                            {AVAILABLE_CO_PORTRAITS.includes(coId) && (
                              <span class="launcher-co-avatar-frame">
                                <img
                                  src={`/assets/portraits/${coId}.webp`}
                                  alt=""
                                  class="launcher-co-avatar"
                                  loading="lazy"
                                  decoding="async"
                                />
                              </span>
                            )}
                            <span>{localizeCoInfo(coId, locale).name}</span>
                            {(isPri || isSec) && (
                              <span class="co-role-badge">
                                {isPri ? (locale === 'en-US' ? '1' : '主') : locale === 'en-US' ? '2' : '副'}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <div class="launcher-spread-right">
                  <div class="launcher-mode-bar">
                    <button
                      type="button"
                      class={`touch-btn ${props.opponentMode === 'ai' ? 'is-active' : ''}`}
                      data-testid="launcher-mode-ai"
                      onClick={() => props.onSetOpponentMode('ai')}
                    >
                      {locale === 'en-US' ? 'vs AI' : '人机对战'}
                    </button>
                    <button
                      type="button"
                      class={`touch-btn ${props.opponentMode === 'hotseat' ? 'is-active' : ''}`}
                      data-testid="launcher-mode-hotseat"
                      onClick={() => props.onSetOpponentMode('hotseat')}
                    >
                      {locale === 'en-US' ? 'Hotseat' : '双人热座'}
                    </button>
                    <button
                      type="button"
                      class={`touch-btn ${props.tagEnabled ? 'is-active' : ''}`}
                      data-testid="launcher-tag-toggle"
                      onClick={props.onToggleTagEnabled}
                    >
                      {locale === 'en-US'
                        ? `Tag: ${props.tagEnabled ? 'On' : 'Off'}`
                        : `双重轰鸣：${props.tagEnabled ? '开' : '关'}`}
                    </button>
                    <button
                      type="button"
                      class={`touch-btn ${props.fogEnabled ? 'is-active' : ''}`}
                      data-testid="launcher-fog-toggle"
                      onClick={props.onToggleFogEnabled}
                    >
                      {locale === 'en-US'
                        ? `Fog: ${props.fogEnabled ? 'On' : 'Off'}`
                        : `战争迷雾：${props.fogEnabled ? '开' : '关'}`}
                    </button>
                  </div>
                  {props.onChangeSkirmishRules && (
                    <CustomRulesPanel
                      rules={props.skirmishRules ?? {}}
                      onChange={props.onChangeSkirmishRules}
                    />
                  )}
                  <div class="launcher-list">
                    {SKIRMISH_MAPS.map((m) => {
                      const demoLocked = isWebDemoBuild() && !isSkirmishMapAllowedInBuild(m.id, true);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={demoLocked}
                          class={`touch-btn launcher-map-btn ${demoLocked ? 'is-locked' : ''}`}
                          data-testid={`start-${m.id}`}
                          onClick={() => !demoLocked && props.onStartMatch(m.id)}
                        >
                          <span>{localizeMapName(m.id, m.name, locale)}</span>
                          <span class="launcher-tag">
                            {demoLocked
                              ? isEn
                                ? '🔒 Full Edition'
                                : '🔒 独立完整版开放'
                              : `${m.size[0]}×${m.size[1]} · ${
                                  (m.units?.length ?? 0) > 0
                                    ? locale === 'en-US'
                                      ? 'Pre-deployed'
                                      : '预设兵力'
                                    : locale === 'en-US'
                                      ? 'Fresh Start'
                                      : '部署开局'
                                }`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : props.launcherTab === 'puzzles' ? (
              <PuzzlePickerPanel
                progress={props.puzzleProgress ?? {}}
                onStartPuzzle={props.onStartMatch}
              />
            ) : props.launcherTab === 'replays' ? (
              <ReplayTheaterPanel
                replays={props.savedReplays ?? []}
                onPlayReplay={(rec) => props.onPlayReplay?.(rec)}
                onDeleteReplay={(id) => props.onDeleteReplay?.(id)}
                onExportPolaroid={(rec) => props.onExportPolaroid?.(rec)}
              />
            ) : props.campaignViewMode === 'map' ? (
              <WorldMapView
                campaignProgress={props.campaignProgress}
                forceUnlockAllCos={props.forceUnlockAllCos}
                seenInterludes={props.seenInterludes}
                onStartMatch={props.onStartMatch}
                onReplayStory={props.onReplayStory}
                onReplayInterlude={props.onReplayInterlude}
                onToggleListView={() => props.onSetCampaignViewMode('list')}
              />
            ) : (
              <div class="campaign-list-wrap">
                <div class="world-map-topbar">
                  <div class="world-map-heading">
                    <span class="badge faction-bg-crimson">
                      {isEn ? 'List View' : '列表视图'}
                    </span>
                    <strong>
                      {isEn
                        ? 'Volume I · Soot & White Feather (All 11 Missions)'
                        : '第一卷 · 煤烟与白羽（全部 11 关）'}
                    </strong>
                  </div>
                  <button
                    type="button"
                    class="touch-btn world-view-toggle-btn"
                    data-testid="campaign-view-toggle-btn"
                    onClick={() => props.onSetCampaignViewMode('map')}
                  >
                    {isEn ? 'Theater Map' : '切换战区图'}
                  </button>
                </div>
                <div class="launcher-list is-campaign-grid">
                  {(() => {
                    const orderedCampaignIds = CAMPAIGN_MAPS.map((cm) => cm.id);
                    return CAMPAIGN_MAPS.map((m) => {
                      const rec = props.campaignProgress[m.id];
                      const demoLocked = isWebDemoBuild() && !isCampaignMapAllowedInBuild(m.id, true);
                      const unlocked =
                        !demoLocked &&
                        isCampaignMapUnlocked(
                          m.id,
                          props.campaignProgress,
                          orderedCampaignIds,
                          props.forceUnlockAllCos
                        );
                      const locCamp = localizeCampaignSpec(m.id, m.campaign, locale, narrativePack);
                      const mapTitle = localizeMapName(m.id, m.name, locale);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={!unlocked}
                          class={`touch-btn launcher-map-btn is-campaign ${unlocked ? '' : 'is-locked'}`}
                          data-testid={`start-${m.id}`}
                          title={
                            demoLocked
                              ? isEn
                                ? 'Available in Volume I Standalone Edition'
                                : '第一卷独立正式版开放'
                              : unlocked
                                ? mapTitle
                                : isEn
                                  ? `Clear previous mission to unlock ${mapTitle}`
                                  : `通关前置关卡后解锁 ${m.name}`
                          }
                          onClick={() => unlocked && props.onStartMatch(m.id)}
                        >
                          <span class="campaign-map-left">
                            <span class="badge faction-bg-crimson">{m.campaign?.code}</span>
                            {!unlocked && <StampIcon kind="lock" className="co-lock-icon" />}
                            <span class="campaign-map-copy">
                              <strong>{mapTitle}</strong>
                              <small class="launcher-tag">
                                {locCamp?.objectiveSummary} · {m.campaign?.parDays}D
                                {locCamp?.bonusStamp
                                  ? ` · ★${locCamp.bonusStamp.title}`
                                  : ''}
                              </small>
                            </span>
                          </span>
                          <span
                            class={`campaign-rank-pill ${rec ? `rank-${rec.bestRank.toLowerCase()}` : ''}`}
                            data-testid={`campaign-rank-${m.id}`}
                          >
                            {demoLocked
                              ? isEn
                                ? 'Full Edition'
                                : '正式版开放'
                              : !unlocked
                                ? isEn
                                  ? 'Locked'
                                  : '未解锁'
                                : rec
                                  ? isEn
                                    ? `Rank ${rec.bestRank} · ${rec.bestScore}${rec.bonusStampEarned ? ' ★' : ''}`
                                    : `${rec.bestRank} 级 · ${rec.bestScore}${rec.bonusStampEarned ? ' ★' : ''}`
                                  : isEn
                                    ? 'Ready'
                                    : '待出击'}
                          </span>
                        </button>
                      );
                    });
                  })()}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 迷雾行军遭遇伏击提示条 */}
      {props.ambushToastText && (
        <div class="ambush-toast" data-testid="ambush-toast">
          {props.ambushToastText}
        </div>
      )}

      {/* 战术连携 / 险中求胜 / 铁幕合围手账印章浮标 */}
      {props.mechanicsToast && (
        <div
          key={props.mechanicsToast.id}
          class={`mechanics-stamp-toast is-${props.mechanicsToast.kind}`}
          data-testid="mechanics-stamp-toast"
        >
          <strong class="mechanics-toast-title">{props.mechanicsToast.title}</strong>
          {props.mechanicsToast.detail && (
            <span class="mechanics-toast-detail">{props.mechanicsToast.detail}</span>
          )}
        </div>
      )}

      {/* 双人热座迷雾换手保密遮罩 */}
      {props.hotseatHandoffOpen && !props.launcherOpen && state.winner === null && (
        <div class="fog-handoff-backdrop" data-testid="fog-handoff-modal">
          <div class="modal-card journal-casefile fog-handoff-card">
            <span class={`badge faction-bg-${activePlayer.faction}`}>
              {isEn ? 'Sealed Handoff' : '保密交接'}
            </span>
            <h2 class="victory-title">
              {isEn ? `Pass to ${factionName}` : `移交 ${factionName}`}
            </h2>
            <p class="victory-desc">
              {isEn
                ? `Day ${state.day} · Enemy vision concealed`
                : `Day ${state.day} · 敌方视野已遮蔽`}
            </p>
            <button
              type="button"
              class="touch-btn is-active"
              data-testid="reveal-fog-turn-btn"
              onClick={props.onRevealHotseatTurn}
            >
              {isEn ? 'Reveal Vision' : '展开视野'}
            </button>
          </div>
        </div>
      )}

      {/* 热血动画风 Gainax 3:1 全屏斜切必杀 Cut-in 横幅 */}
      {props.cutInBanner && (
        <PowerCutInBanner banner={props.cutInBanner} onDismiss={props.onDismissCutIn} />
      )}

      {/* 动态手柄 / Steam Deck 按键图标条（检测到手柄输入时自动出现） */}
      {props.activeInputGlyph &&
        props.activeInputGlyph !== 'kbm' &&
        props.activeInputGlyph !== 'touch' &&
        !props.launcherOpen &&
        state.winner === null &&
        (() => {
          const gp = getGlyphPromptMap(props.activeInputGlyph, locale);
          return (
            <div class="gamepad-glyph-strip" data-testid="gamepad-glyph-strip">
              <span>{gp.deviceLabel}</span>
              <span>
                <kbd>{gp.confirm}</kbd>
                {isEn ? 'Select' : '确认'}
              </span>
              <span>
                <kbd>{gp.cancel}</kbd>
                {isEn ? 'Back' : '取消'}
              </span>
              <span>
                <kbd>{gp.nextReady}</kbd>
                {isEn ? 'Ready' : '待命'}
              </span>
              <span>
                <kbd>{gp.dangerZone}</kbd>
                {isEn ? 'Threat' : '威胁'}
              </span>
              <span>
                <kbd>{gp.codex}</kbd>
                {isEn ? 'Codex' : '速查'}
              </span>
              <span>
                <kbd>{gp.peek}</kbd>
                {isEn ? 'Peek' : '探视'}
              </span>
            </div>
          );
        })()}

      {/* 战地录像回放控制条 */}
      {props.activeReplay && !props.launcherOpen && (
        <ReplayPlaybackBar {...props.activeReplay} />
      )}

      {/* 锯齿边缘战情结案收据 */}
      {isReceiptShowing && (() => {
        const winnerIndex = state.winner!;
        const score = evaluateMatchScore(state, 0);
        const p0Stats = state.stats[0] ?? {
          attacksMade: 0,
          damageDealtHp: 0,
          kills: 0,
          enemyValueDestroyed: 0,
          unitsLost: 0,
          ownValueLost: 0
        };
        const reasonLabel =
          state.winReason === 'boss_destroyed'
            ? isEn
              ? 'Thunderbolt Main Turret Destroyed'
              : '击毁「雷鸣号」主炮塔'
            : state.winReason === 'boss_escaped'
              ? isEn
                ? 'Thunderbolt Breached the Terminus'
                : '「雷鸣号」突破终点防线'
              : state.winReason === 'hq_captured'
                ? isEn
                  ? 'Enemy HQ Captured'
                  : '夺取敌方司令部'
                : state.winReason === 'survive_days'
                  ? isEn
                    ? 'Defense Line Held'
                    : '坚守至目标天数'
                  : state.winReason === 'turn_limit'
                    ? isEn
                      ? 'Turn Limit Exceeded'
                      : '超出作战时限'
                    : isEn
                      ? 'All Enemy Forces Routed'
                      : '全歼敌军';
        return (
          <div
            class="modal-backdrop"
            data-testid="victory-modal"
            onClick={(ev) => {
              if (ev.target === ev.currentTarget && props.onOpenEndgameSpeech) {
                props.onOpenEndgameSpeech();
              }
            }}
          >
            <div class="modal-card victory-card receipt-card">
              <span class={`badge faction-bg-${state.players[winnerIndex]?.faction ?? 'crimson'}`}>
                {isEn ? 'After-Action Seal' : '作战结案章'}
              </span>
              <h2 class="victory-title">
                {locale === 'en-US'
                  ? `${localizeFactionName(state.players[winnerIndex]?.faction ?? 'crimson', locale)} Wins!`
                  : `${localizeFactionName(state.players[winnerIndex]?.faction ?? 'crimson', locale)} 获胜！`}
              </h2>
              <p class="victory-desc">
                {isEn
                  ? `Day ${state.day} · ${reasonLabel}`
                  : `第 ${state.day} 天 · ${reasonLabel}`}
              </p>
              {props.justUnlockedAriel && state.winner === 0 && (
                <div class="ariel-unlock-banner" data-testid="ariel-unlock-banner">
                  <StampIcon kind="star" className="inline-stamp" />
                  <span>
                    {isEn
                      ? 'New Commander Unlocked: Secret CO "Ariel"!'
                      : '新参战许可：隐藏 CO「爱芮尔」已解锁！'}
                  </span>
                </div>
              )}
              {props.justUnlockedVillains && state.winner === 0 && (
                <div class="ariel-unlock-banner villains-unlock-banner" data-testid="villains-unlock-banner">
                  <StampIcon kind="star" className="inline-stamp" />
                  <span>
                    {isEn
                      ? 'New Commanders Unlocked: Baron Cinder, Madam Cog & Zero!'
                      : '新参战许可：辛迪加三首脑「灰烬男爵 / 齿轮夫人 / 零号」已解锁！'}
                  </span>
                </div>
              )}
              <div class="victory-rank-row">
                <div
                  class={`victory-rank-stamp rank-${score.rank.toLowerCase()}`}
                  data-testid="victory-rank-stamp"
                >
                  {score.rank}
                </div>
                <div class="victory-total-score">
                  {isEn ? `Score ${score.totalScore} / 300` : `总评 ${score.totalScore} / 300`}
                </div>
              </div>
              <div class="receipt-breakdown" data-testid="victory-score-breakdown">
                <div class="receipt-line">
                  <span>
                    {isEn
                      ? `Speed · ${score.daysTaken}D / Par ${score.parDays}D`
                      : `速度 · ${score.daysTaken}D / 标准 ${score.parDays}D`}
                  </span>
                  <strong>{score.speedScore} / 100</strong>
                </div>
                <div class="receipt-line">
                  <span>
                    {isEn
                      ? `Power · ${p0Stats.kills} Routed / ${p0Stats.unitsLost} Lost`
                      : `战力 · 歼敌 ${p0Stats.kills} / 战损 ${p0Stats.unitsLost}`}
                  </span>
                  <strong>{score.powerScore} / 100</strong>
                </div>
                <div class="receipt-line">
                  <span>
                    {isEn
                      ? `Technique · ${p0Stats.attacksMade} Engagements`
                      : `技术 · 交战 ${p0Stats.attacksMade} 次`}
                  </span>
                  <strong>{score.techniqueScore} / 100</strong>
                </div>
                {score.bonusStamp && (() => {
                  const receiptLocCamp = localizeCampaignSpec(state.mapId, state.campaign, locale, narrativePack);
                  const bsSpec = receiptLocCamp?.bonusStamp ?? score.bonusStamp.spec;
                  return (
                    <div
                      class={`receipt-bonus-stamp ${score.bonusStamp.achieved ? 'is-achieved' : 'is-missed'}`}
                      data-testid="victory-bonus-stamp"
                    >
                      <span class="receipt-bonus-badge">
                        <StampIcon kind="star" className="inline-stamp" />
                        {score.bonusStamp.achieved
                          ? isEn
                            ? 'Bonus Earned'
                            : '荣誉章达成'
                          : isEn
                            ? 'Bonus Missed'
                            : '荣誉章未达成'}
                      </span>
                      <div class="receipt-bonus-copy">
                        <strong>{bsSpec.title}</strong>
                        <small>
                          {isEn
                            ? bsSpec.desc
                            : `${bsSpec.desc}（${score.bonusStamp.statusText}）`}
                        </small>
                      </div>
                    </div>
                  );
                })()}
              </div>
              <div class="launcher-footer">
                <button
                  type="button"
                  class="touch-btn is-active"
                  data-testid="victory-continue-btn"
                  onClick={() =>
                    props.onOpenEndgameSpeech
                      ? props.onOpenEndgameSpeech()
                      : props.onOpenLauncher()
                  }
                >
                  {isEn ? 'Continue →' : '继续 →'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}

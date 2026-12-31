import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  FACTION_LABELS,
  buildMapSpecWithPlayerCos,
  computeOverlay,
  computeValidPickTargetKeys,
  computeYawBetween,
  computeYawFromPath,
  createInitialAppState,
  isAiActiveTurn,
  readAutostart,
  readInitialCos,
  readInitialFogEnabled,
  readInitialMapId,
  readInitialOpponentMode,
  readInitialTagEnabled,
  readInitialViewMode,
  readInstantStoryText,
  readSkipWelcome,
  shouldStartOnTitle
} from './matchHelpers';
import { AiWorkerClient, pickNextAiCommand } from '../ai';
import {
  BgmController,
  SoundBank,
  mapAttackToCue,
  mapMoveTypeToCue,
  resolveActiveBgmTrack
} from '../audio';
import {
  applyCommand,
  canActivatePowerNow,
  computeBuildingVisionCoords,
  computeEnemyDangerZone,
  resolveTacticalChainReward,
  computeEnemyZocKeys,
  computeNewlyRevealedFogCoords,
  computeUnitVisionCoords,
  computeVisionState,
  coordKey,
  createInitialStateFromMap,
  doesUnitIgnoreZoc,
  evaluateCommandForUndo,
  evaluateMatchScore,
  findOwnedHqPos,
  getBoardAuraHexes,
  getBossTelegraphCoords,
  getEffectiveUnitMove,
  getHexNeighbors,
  getUnitAt,
  hasRemainingPlayerActions,
  hexDistance,
  isEffectiveFogActive,
  maskStateForViewer,
  popUndoEntry,
  pushUndoEntry,
  sameCoord,
  unitExertsZoc,
  type UndoEntry
} from '../core';
import type {
  BattleRadioQuip,
  CampaignHintSpec,
  CoId,
  Command,
  Coord,
  DifficultyId,
  DomainEvent,
  FactionId,
  GameState,
  MapSpec,
  MatchRulesConfig,
  UnitTypeId
} from '../core/types';
import { CO_DEFS, PLAYABLE_CO_IDS } from '../data/cos';
import {
  getInterludeAfterMap,
  getInterludeBeforeMap,
  getInterludeById,
  type InterludeSpec
} from '../data/interludes';
import { BUILTIN_MAPS, CAMPAIGN_MAPS, getBuiltinMap } from '../data/maps';
import { PUZZLE_MAPS } from '../data/puzzles';
import {
  hasSkipInterludeParam,
  loadInterludeChoices,
  loadSeenInterludes,
  markInterludeSeen,
  recordInterludeChoice,
  shouldAutoPlayInterlude
} from './interludeProgress';
import { buildCombatCutawayEvent, type CombatCutawayEvent } from './combatCutaway';
import { BattleTheaterOverlay } from './BattleTheaterOverlay';
import { CombatCutawayOverlay } from './CombatCutawayOverlay';
import {
  loadPuzzleProgress,
  recordPuzzleSolved,
  type PuzzleProgressMap
} from './puzzleProgress';
import {
  buildReplayTimeline,
  deleteReplayRecord,
  loadSavedReplays,
  saveReplayRecord,
  type ReplayTimeline,
  type SavedReplayRecord
} from './replayStorage';
import {
  getMissionPolaroidSpec,
  localizeMissionPolaroid,
  type MissionPolaroidSpec
} from '../data/polaroids';
import type { ArchiveTab } from './ArchiveModal';
import {
  PolaroidLightboxModal,
  type PolaroidDisplayPayload
} from './PolaroidLightboxModal';
import {
  getNextCampaignFrontierId,
  hasForceUnlockParam,
  isCampaignMapUnlocked,
  isCoUnlocked,
  loadCampaignProgress,
  recordMissionVictory,
  type CampaignProgressMap
} from './campaignProgress';
import {
  clearMatchSession,
  loadMatchSession,
  saveMatchSession,
  type SavedMatchSession
} from './matchSessionSave';
import {
  hasSavedQualityPreset,
  loadUserPreferences,
  saveUserPreferences,
  type BattleAnimationMode,
  type BattleCameraMode,
  type QualityPreset
} from './userPreferences';
import { TERRAIN_DEFS } from '../data/terrain';
import { UNIT_DEFS } from '../data/units';
import {
  getLocale,
  localizeCampaignSpec,
  localizeCoInfo,
  localizeFactionName,
  localizeMapName,
  t,
  useLocale,
  useNarrativePack
} from '../i18n';
import {
  evaluateNewAchievements,
  type AchievementId
} from '../core/achievements';
import {
  GamepadController,
  snapHexNeighborByVector,
  type InputDeviceGlyph
} from '../input/GamepadController';
import { shouldShowDemoCompletionModal } from '../platform/buildTarget';
import {
  getActiveSaveSlotId,
  importFoldSaveIntoSlot,
  loadAllSaveSlots,
  loadSaveSlot,
  notifyPlatformAchievementUnlocked,
  resetSaveSlot,
  saveSlotData,
  switchActiveSaveSlot,
  type ProfileSlotData,
  type SaveSlotId
} from '../platform/platformBridge';
import { AchievementToast } from './AchievementToast';
import { DemoCompleteModal } from './DemoCompleteModal';
import { EndgameCinematicOverlay, type EndgameStage } from './EndgameCinematicOverlay';
import { ProfileSlotsModal } from './ProfileSlotsModal';
import { pickCoEndgameSpeech, type CoEndgameSpeech } from '../data/coEndgameSpeeches';
import {
  BATTLE_DIVE_IN_MS,
  BATTLE_MOVE_STEP_MS,
  buildStagedVisualState,
  computeBattleTimeline,
  shouldOpenBattleTheater,
  shouldTriggerBattleDive,
  type BattleTimeline,
  type BattleTimelineOptions
} from '../render/battlePacing';
import { attachInputListeners } from '../input';
import { hexToWorld } from '../render/hexGeometry';
import { PAPER_PALETTE } from '../render/palette';
import {
  computeAttackStartDelaySec,
  computeMoveHopDurationSec
} from '../render/PaperFxPool';
import {
  SceneRenderer,
  computeCameraDistance,
  type CameraPitch,
  type IntegerZoom,
  type MatchRenderOverlay,
  type SceneViewMode
} from '../render/SceneRenderer';
import {
  DEFAULT_AUTO_FOCUS_POLICY,
  buildTacticalFocusKey,
  computeAiCommandFocus,
  computeDesktopActionFocusPan,
  computeTacticalFocusTarget,
  findNextActionableFocusCoord,
  isNarrowTacticalViewport,
  listActionableTargets,
  stepTacticalFocusLatch
} from '../render/tacticalFocus';
import {
  findBestQuickAttack,
  handleInteraction,
  initialUiSelectionState,
  type ControlScheme,
  type InteractionEvent,
  type UiMenuAction,
  type UiSelectionState
} from './interaction';
import { BattleRadioToast, pickBattleRadioQuip } from './BattleRadioToast';
import { MatchHud, type CombatFloatPopup, type OpponentMode } from './MatchHud';
import type { PrologueCloseReason } from './PrologueBookModal';
import { parsePrologueIdleMs } from '../data/prologueConfig';
import type { CutInBannerPayload } from './PowerCutInBanner';
import type { TurnBannerPayload } from './TurnTransitionBanner';
import { StampIcon } from './StampIcons';
import { TitleScreen } from './TitleScreen';
import { computeUiScale, getLogicalLandscapeSize, type LogicalViewportSize } from './uiScale';
import { preloadLazyModule, useLazyModule } from './useLazyModule';

const loadArchiveModal = () => import('./ArchiveModal').then((m) => m.ArchiveModal);
const loadStoryTheaterModal = () => import('./StoryTheaterModal').then((m) => m.StoryTheaterModal);
const loadPrologueBookModal = () => import('./PrologueBookModal').then((m) => m.PrologueBookModal);
const loadInterludeModal = () => import('./InterludeModal').then((m) => m.InterludeModal);
const loadTacticalCodexModal = () => import('./TacticalCodexModal').then((m) => m.TacticalCodexModal);

declare global {
  interface Window {
    __IRONSTACK_PROJECT__?: (gx: number, gy: number, yLayers?: number) => { x: number; y: number };
    __IRONSTACK_STATS__?: () => ReturnType<SceneRenderer['getRenderStats']>;
  }
}

export function App() {
  const locale = useLocale();
  const narrativePack = useNarrativePack(locale);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<SceneRenderer | null>(null);

  const [viewMode, setViewMode] = useState<SceneViewMode>(readInitialViewMode);
  const [mapId, setMapId] = useState<string>(readInitialMapId);
  const [campaignProgress, setCampaignProgress] = useState<CampaignProgressMap>(() =>
    loadCampaignProgress()
  );
  const [forceUnlockAllCos] = useState<boolean>(hasForceUnlockParam);
  const [selectedCos, setSelectedCos] = useState<readonly [CoId, CoId]>(() =>
    readInitialCos(loadCampaignProgress(), hasForceUnlockParam())
  );
  const [coPickSlot, setCoPickSlot] = useState<'primary' | 'secondary'>('primary');
  const [tagEnabled, setTagEnabled] = useState<boolean>(readInitialTagEnabled);
  const [fogEnabled, setFogEnabled] = useState<boolean>(readInitialFogEnabled);
  const [hotseatHandoffOpen, setHotseatHandoffOpen] = useState<boolean>(false);
  const [ambushToastText, setAmbushToastText] = useState<string | null>(null);
  const [mechanicsToast, setMechanicsToast] = useState<{
    readonly id: number;
    readonly kind: 'chain' | 'bounty' | 'closing';
    readonly title: string;
    readonly detail?: string;
  } | null>(null);
  const mechanicsToastTimerRef = useRef<number | null>(null);
  const mechanicsToastSeqRef = useRef<number>(1);
  const showMechanicsToast = (
    kind: 'chain' | 'bounty' | 'closing',
    title: string,
    detail?: string,
    durationMs = 2400
  ): void => {
    if (mechanicsToastTimerRef.current !== null) {
      window.clearTimeout(mechanicsToastTimerRef.current);
    }
    setMechanicsToast({
      id: mechanicsToastSeqRef.current++,
      kind,
      title,
      detail
    });
    mechanicsToastTimerRef.current = window.setTimeout(() => {
      mechanicsToastTimerRef.current = null;
      setMechanicsToast(null);
    }, durationMs);
  };
  const [radioToastQuip, setRadioToastQuip] = useState<BattleRadioQuip | null>(null);
  const [cutInBanner, setCutInBanner] = useState<CutInBannerPayload | null>(null);
  const [storyStage, setStoryStage] = useState<'intro' | 'outro' | null>(null);
  const [storyLineIndex, setStoryLineIndex] = useState<number>(0);
  const [storyReplayQueue, setStoryReplayQueue] = useState<{
    readonly mapId: string;
    readonly stages: readonly ('intro' | 'outro')[];
    readonly stageIndex: number;
  } | null>(null);
  const [instantStoryText] = useState<boolean>(readInstantStoryText);
  const [justUnlockedAriel, setJustUnlockedAriel] = useState<boolean>(false);
  const [justUnlockedVillains, setJustUnlockedVillains] = useState<boolean>(false);
  const [launcherTab, setLauncherTab] = useState<'skirmish' | 'campaign' | 'puzzles' | 'replays'>(() =>
    getBuiltinMap(readInitialMapId()).mode === 'campaign' ? 'campaign' : 'skirmish'
  );
  const [skirmishRules, setSkirmishRules] = useState<MatchRulesConfig>({});
  const [puzzleProgress, setPuzzleProgress] = useState<PuzzleProgressMap>(() => loadPuzzleProgress());
  const [savedReplays, setSavedReplays] = useState<readonly SavedReplayRecord[]>(() =>
    loadSavedReplays()
  );
  const [activeReplay, setActiveReplay] = useState<{
    readonly record: SavedReplayRecord;
    readonly timeline: ReplayTimeline;
    readonly stepIndex: number;
    readonly playing: boolean;
    readonly speed: 0.5 | 1 | 2 | 4;
    readonly godView: boolean;
  } | null>(null);
  const matchCommandsRef = useRef<Command[]>([]);
  const matchLaunchMetaRef = useRef<{
    seed: number;
    rules?: MatchRulesConfig;
    savedReplayDone: boolean;
  }>({ seed: 20261124, savedReplayDone: false });
  const [campaignViewMode, setCampaignViewMode] = useState<'map' | 'list'>('map');
  const [archiveOpen, setArchiveOpen] = useState<boolean>(false);
  const [archiveFocusCoId, setArchiveFocusCoId] = useState<CoId | null>(null);
  const [archiveInitialTab, setArchiveInitialTab] = useState<ArchiveTab | null>(null);
  const [activePolaroid, setActivePolaroid] = useState<PolaroidDisplayPayload | null>(null);
  const [prologueOpen, setPrologueOpen] = useState<boolean>(false);
  const [prologueAudioNeedsUnlock, setPrologueAudioNeedsUnlock] = useState<boolean>(false);
  const [seenInterludes, setSeenInterludes] = useState<readonly string[]>(() => loadSeenInterludes());
  const [interludeChoices, setInterludeChoices] = useState<Readonly<Record<string, string>>>(() =>
    loadInterludeChoices()
  );
  const [activeInterlude, setActiveInterlude] = useState<{
    readonly spec: InterludeSpec;
    readonly pendingMapId: string | null;
    readonly cos: readonly [CoId, CoId];
    readonly afterAction?: 'start_match' | 'open_campaign_menu';
  } | null>(null);
  const [activeHint, setActiveHint] = useState<CampaignHintSpec | null>(null);
  const [hintDismissed, setHintDismissed] = useState<boolean>(false);
  const [matchState, setMatchState] = useState<GameState>(createInitialAppState);
  const [stagedVisualState, setStagedVisualState] = useState<GameState | null>(null);
  const [endgameStage, setEndgameStage] = useState<EndgameStage | null>(null);
  const [endgameSpeech, setEndgameSpeech] = useState<CoEndgameSpeech | null>(null);
  const [uiState, setUiState] = useState<UiSelectionState>(initialUiSelectionState);
  const [scheme, setScheme] = useState<ControlScheme>('classic');
  const [hoveredCoord, setHoveredCoord] = useState<Coord | null>(null);
  const [cursorCoord, setCursorCoord] = useState<Coord | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [titleOpen, setTitleOpen] = useState<boolean>(shouldStartOnTitle);
  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(() => shouldStartOnTitle() && !readSkipWelcome());
  const [hasStartedMatch, setHasStartedMatch] = useState<boolean>(() => readAutostart());
  const [showcaseOrigin, setShowcaseOrigin] = useState<'title' | 'match'>(() =>
    readAutostart() ? 'match' : 'title'
  );
  const [launcherOpen, setLauncherOpen] = useState<boolean>(
    () => readInitialViewMode() === 'match' && !readAutostart() && !shouldStartOnTitle()
  );
  const [endTurnConfirm, setEndTurnConfirm] = useState(false);
  const [autoEndTurn, setAutoEndTurn] = useState(true);
  const [autoFocusEnabled, setAutoFocusEnabled] = useState(true);
  const [autoFocusLatched, setAutoFocusLatched] = useState(false);
  const initialPrefs = useMemo(() => loadUserPreferences(), []);
  const [savedSession, setSavedSession] = useState<SavedMatchSession | null>(() => loadMatchSession());
  const [undoStack, setUndoStack] = useState<readonly UndoEntry[]>([]);
  const [dangerZoneActive, setDangerZoneActive] = useState(false);
  const [codexOpen, setCodexOpen] = useState(false);
  const [activeInputGlyph, setActiveInputGlyph] = useState<InputDeviceGlyph>('kbm');
  const [activeSlotId, setActiveSlotId] = useState<SaveSlotId>(() => getActiveSaveSlotId());
  const [saveSlots, setSaveSlots] = useState<readonly ProfileSlotData[]>(() => loadAllSaveSlots());
  const [profileModalTab, setProfileModalTab] = useState<'slots' | 'achievements' | null>(null);
  const [achievementToastId, setAchievementToastId] = useState<AchievementId | null>(null);
  const achievementToastTimerRef = useRef<number | null>(null);
  const [demoCompleteOpen, setDemoCompleteOpen] = useState(false);
  const gamepadRef = useRef<GamepadController | null>(null);
  const [webglContextLost, setWebglContextLost] = useState(false);
  const [opponentMode, setOpponentMode] = useState<OpponentMode>(readInitialOpponentMode);
  const [aiSpeed, setAiSpeed] = useState<1 | 2.5>(1);
  const [audioMuted, setAudioMuted] = useState(initialPrefs.audioMuted);
  const [bgmVolume, setBgmVolume] = useState(initialPrefs.bgmVolume);
  const [sfxVolume, setSfxVolume] = useState(initialPrefs.sfxVolume);
  const [qualityPreset, setQualityPreset] = useState<QualityPreset>(initialPrefs.qualityPreset);
  const [difficulty, setDifficulty] = useState<DifficultyId>(initialPrefs.difficulty ?? 'standard');
  const [combatCutawayEnabled, setCombatCutawayEnabled] = useState<boolean>(
    initialPrefs.combatCutaway
  );
  const combatCutawayEnabledRef = useRef<boolean>(initialPrefs.combatCutaway);
  combatCutawayEnabledRef.current = combatCutawayEnabled;
  const [battleCameraMode, setBattleCameraMode] = useState<BattleCameraMode>(
    initialPrefs.battleCameraMode
  );
  const battleCameraModeRef = useRef<BattleCameraMode>(initialPrefs.battleCameraMode);
  battleCameraModeRef.current = battleCameraMode;
  const [battleAnimationMode, setBattleAnimationMode] = useState<BattleAnimationMode>(
    initialPrefs.battleAnimationMode ?? 'player_only'
  );
  const battleAnimationModeRef = useRef<BattleAnimationMode>(
    initialPrefs.battleAnimationMode ?? 'player_only'
  );
  battleAnimationModeRef.current = battleAnimationMode;
  const [battleDiveActive, setBattleDiveActive] = useState(false);
  const battleDiveTimersRef = useRef<Set<number>>(new Set());
  const combatCutawayOpenTimerRef = useRef<number | null>(null);
  const [combatCutawayEvent, setCombatCutawayEvent] = useState<CombatCutawayEvent | null>(null);
  const combatCutawaySeqRef = useRef(1);
  const combatCutawayTimerRef = useRef<number | null>(null);
  const [turnBanner, setTurnBanner] = useState<TurnBannerPayload | null>(null);
  const [combatPopups, setCombatPopups] = useState<CombatFloatPopup[]>([]);
  const [actedThisTurn, setActedThisTurn] = useState(false);
  const [autoEndingSoon, setAutoEndingSoon] = useState(false);

  const [yawDeg, setYawDeg] = useState(0);
  const [pitchDeg, setPitchDeg] = useState<CameraPitch>(46);
  const [macroPostEnabled, setMacroPostEnabled] = useState(initialPrefs.qualityPreset !== 'eco');
  const [zoom, setZoom] = useState<IntegerZoom>(() => {
    const logical = getLogicalLandscapeSize(window.innerWidth, window.innerHeight);
    return logical.width < 960 || logical.height < 500 ? 1 : 2;
  });
  const [viewportSize, setViewportSize] = useState<LogicalViewportSize>(() =>
    getLogicalLandscapeSize(window.innerWidth, window.innerHeight)
  );
  const cameraViewListenersRef = useRef<Set<() => void>>(new Set());
  const subscribeCameraView = useCallback((cb: () => void) => {
    cameraViewListenersRef.current.add(cb);
    return () => {
      cameraViewListenersRef.current.delete(cb);
    };
  }, []);
  const lastFocusKeyRef = useRef('');
  const soundBankRef = useRef<SoundBank | null>(null);
  const bgmRef = useRef<BgmController | null>(null);
  const audioUnlockedRef = useRef(false);
  const prevTurnSigRef = useRef('');
  const turnBannerSeqRef = useRef(1);
  const combatPopupSeqRef = useRef(1);
  const turnBannerTimerRef = useRef<number | null>(null);
  const turnRefocusTimerRef = useRef<number | null>(null);
  const pendingTurnRefocusStateRef = useRef<GameState | null>(null);
  const battleStageTimersRef = useRef<Set<number>>(new Set());
  const endgameBannerTimerRef = useRef<number | null>(null);
  const endgameHandledRef = useRef<boolean>(false);
  const pendingAudioTimersRef = useRef<Set<number>>(new Set());
  const pendingPopupTimersRef = useRef<Set<number>>(new Set());
  const readyCycleIndexRef = useRef(0);
  const aiStepCountRef = useRef(0);
  const aiWorkerRef = useRef<AiWorkerClient | null>(null);
  const getAiWorker = (): AiWorkerClient => {
    if (!aiWorkerRef.current) {
      aiWorkerRef.current = new AiWorkerClient();
    }
    return aiWorkerRef.current;
  };
  const nextAiStepDelayRef = useRef(260);
  const cutInSeqRef = useRef(1);
  const cutInTimerRef = useRef<number | null>(null);
  const ambushTimerRef = useRef<number | null>(null);
  const radioTimerRef = useRef<number | null>(null);
  const seenRadioKeysRef = useRef<Set<string>>(new Set());
  const postActionFocusTimerRef = useRef<number | null>(null);
  const lastActionAnimUntilRef = useRef(0);
  const lastFogPeelAudioAtRef = useRef(0);
  const seenHintIdsRef = useRef<Set<string>>(new Set());
  const outroShownForMatchRef = useRef<boolean>(false);
  const hotseatTurnSigRef = useRef(`${matchState.day}:${matchState.activePlayer}`);

  const clearPostActionFocusTimer = (): void => {
    if (postActionFocusTimerRef.current !== null) {
      window.clearTimeout(postActionFocusTimerRef.current);
      postActionFocusTimerRef.current = null;
    }
  };

  const clearBattleStaging = (): void => {
    for (const id of battleStageTimersRef.current) {
      window.clearTimeout(id);
    }
    battleStageTimersRef.current.clear();
    for (const id of battleDiveTimersRef.current) {
      window.clearTimeout(id);
    }
    battleDiveTimersRef.current.clear();
    if (combatCutawayOpenTimerRef.current !== null) {
      window.clearTimeout(combatCutawayOpenTimerRef.current);
      combatCutawayOpenTimerRef.current = null;
    }
    rendererRef.current?.endBattleDiveCamera(true);
    setBattleDiveActive(false);
    setStagedVisualState(null);
  };

  const clearEndgameTimers = (): void => {
    if (endgameBannerTimerRef.current !== null) {
      window.clearTimeout(endgameBannerTimerRef.current);
      endgameBannerTimerRef.current = null;
    }
  };

  const refocusTurnActiveUnit = (targetState: GameState): void => {
    const renderer = rendererRef.current;
    if (!renderer) {
      return;
    }
    const activePlayer = targetState.activePlayer;
    const focusCoord =
      findNextActionableFocusCoord(targetState, activePlayer, null) ??
      targetState.units.find((u) => u.owner === activePlayer && !u.loadedInId)?.pos ??
      null;
    if (focusCoord) {
      const { panX, panZ } = computeDesktopActionFocusPan(
        focusCoord,
        targetState.width,
        targetState.height,
        0.62
      );
      renderer.focusActiveUnitAfterPullback(panX, panZ, null, 5.8);
      if (activePlayer === 0 || latestRef.current.opponentMode === 'hotseat') {
        setCursorCoord(focusCoord);
      }
    } else {
      renderer.focusActiveUnitAfterPullback(0, 0, null, 5.8);
    }
  };

  const dismissTurnBanner = (): void => {
    if (turnBannerTimerRef.current !== null) {
      window.clearTimeout(turnBannerTimerRef.current);
      turnBannerTimerRef.current = null;
    }
    if (turnRefocusTimerRef.current !== null) {
      window.clearTimeout(turnRefocusTimerRef.current);
      turnRefocusTimerRef.current = null;
    }
    const pendingState = pendingTurnRefocusStateRef.current;
    pendingTurnRefocusStateRef.current = null;
    if (pendingState) {
      refocusTurnActiveUnit(pendingState);
    }
    setTurnBanner(null);
  };

  const cycleNextReadyTarget = (): boolean => {
    const cur = latestRef.current;
    if (
      cur.viewMode !== 'match' ||
      cur.titleOpen ||
      cur.launcherOpen ||
      cur.storyModalOpen ||
      cur.hotseatHandoffOpen ||
      cur.isTurnBannerPaused ||
      cur.isAiTurn ||
      cur.matchState.winner !== null
    ) {
      return false;
    }
    if (cur.actionableTargets.length === 0) {
      return false;
    }
    const entry = cur.actionableTargets[readyCycleIndexRef.current % cur.actionableTargets.length]!;
    readyCycleIndexRef.current += 1;
    dismissTurnBanner();
    clearPostActionFocusTimer();
    setEndTurnConfirm(false);
    setDrawerOpen(false);
    if (cur.uiState.mode !== 'idle') {
      setUiState(initialUiSelectionState());
    }
    setCursorCoord(entry.coord);
    soundBankRef.current?.play('ui_tap');
    const w = hexToWorld(entry.coord.x, entry.coord.y, cur.matchState.width, cur.matchState.height);
    rendererRef.current?.focusWorldPoint(w.wx, w.wz, null, 0.35);
    return true;
  };

  const focusNextPlayerTarget = (
    targetState: GameState,
    refCoord: Coord | null,
    snap = false
  ): void => {
    const renderer = rendererRef.current;
    if (!renderer || !latestRef.current.autoFocusEnabled) {
      return;
    }
    const logical = getLogicalLandscapeSize(window.innerWidth, window.innerHeight);
    if ((isNarrowTacticalViewport(logical.width, logical.height) || targetState.width >= 22) && renderer.getZoom() === 1) {
      const nextCoord = findNextActionableFocusCoord(targetState, targetState.activePlayer, refCoord);
      if (nextCoord) {
        setCursorCoord(nextCoord);
      }
      return;
    }
    const nextCoord = findNextActionableFocusCoord(targetState, targetState.activePlayer, refCoord);
    if (!nextCoord) {
      return;
    }
    const { panX, panZ } = computeDesktopActionFocusPan(
      nextCoord,
      targetState.width,
      targetState.height,
      0.62
    );
    renderer.focusWorldPoint(panX, panZ, null, snap ? 0 : 0.55, snap);
    setCursorCoord(nextCoord);
  };

  const frameTitleStage = (renderer: SceneRenderer, asWelcome = false): void => {
    renderer.setViewMode('welcome_book');
    if (asWelcome) {
      renderer.setWelcomeAttractMode(true, true);
      setZoom(renderer.getZoom());
      return;
    }
    renderer.setWelcomeAttractMode(false, false);
    renderer.resetCamera();
    const logical = getLogicalLandscapeSize(window.innerWidth, window.innerHeight);
    if (logical.width >= 820 && logical.height >= 460) {
      renderer.focusWorldPoint(-1.45, 0.04, 1, 0, true);
    }
    setZoom(renderer.getZoom());
  };

  const storyModalOpen = storyStage !== null || activeInterlude !== null;

  const isAiTurn =
    activeReplay === null &&
    viewMode === 'match' &&
    !titleOpen &&
    !launcherOpen &&
    !storyModalOpen &&
    isAiActiveTurn(matchState, opponentMode);

  const isTurnBannerPaused =
    activeReplay === null &&
    turnBanner !== null &&
    cutInBanner === null &&
    viewMode === 'match' &&
    !titleOpen &&
    !launcherOpen &&
    !storyModalOpen &&
    !hotseatHandoffOpen &&
    matchState.winner === null;

  const presentedMatchState = stagedVisualState ?? matchState;
  const viewerOwner = opponentMode === 'hotseat' ? matchState.activePlayer : 0;
  const replayGodView = Boolean(activeReplay?.godView);
  const vision = useMemo(
    () =>
      replayGodView
        ? { fogActive: false, visibleTileKeys: new Set<string>() }
        : computeVisionState(presentedMatchState, viewerOwner),
    [presentedMatchState, viewerOwner, replayGodView]
  );
  const viewState = useMemo(
    () =>
      replayGodView
        ? presentedMatchState
        : hotseatHandoffOpen
          ? { ...presentedMatchState, units: [] }
          : maskStateForViewer(presentedMatchState, viewerOwner),
    [presentedMatchState, viewerOwner, hotseatHandoffOpen, replayGodView]
  );
  const actionableTargets = useMemo(
    () => (isAiTurn || hotseatHandoffOpen ? [] : listActionableTargets(matchState, matchState.activePlayer)),
    [matchState, isAiTurn, hotseatHandoffOpen]
  );
  const fogCoords = useMemo(() => {
    const out: Coord[] = [];
    if (hotseatHandoffOpen || vision.fogActive) {
      for (let y = 0; y < viewState.height; y++) {
        for (let x = 0; x < viewState.width; x++) {
          if (hotseatHandoffOpen || !vision.visibleTileKeys.has(`${x},${y}`)) {
            out.push({ x, y });
          }
        }
      }
    }
    return out;
  }, [viewState.width, viewState.height, vision, hotseatHandoffOpen]);
  const auraHexes = useMemo(
    () =>
      getBoardAuraHexes(viewState).map((a) => ({
        coord: a.coord,
        colorHex: a.coId === 'noah' ? PAPER_PALETTE.riverLine : PAPER_PALETTE.factions.soot[1]
      })),
    [viewState]
  );
  const validPickTargetKeys = useMemo(
    () => computeValidPickTargetKeys(viewState, uiState, scheme),
    [viewState, uiState, scheme]
  );

  const dangerZone = useMemo(() => {
    if (!dangerZoneActive || viewMode !== 'match' || hotseatHandoffOpen || titleOpen || launcherOpen) {
      return { allCoords: [] as readonly Coord[], keySet: new Set<string>(), unitCount: 0 };
    }
    const viewer = opponentMode === 'hotseat' ? matchState.activePlayer : 0;
    const hoveredEnemy =
      hoveredCoord && uiState.mode === 'idle' ? getUnitAt(viewState, hoveredCoord) : null;
    const focusEnemyId =
      hoveredEnemy && hoveredEnemy.owner !== viewer && !hoveredEnemy.loadedInId
        ? hoveredEnemy.id
        : null;
    return computeEnemyDangerZone(viewState, viewer, focusEnemyId);
  }, [dangerZoneActive, viewMode, hotseatHandoffOpen, titleOpen, launcherOpen, opponentMode, matchState.activePlayer, hoveredCoord, uiState.mode, viewState]);

  const latestRef = useRef({
    viewMode,
    matchState,
    viewState,
    vision,
    hotseatHandoffOpen,
    uiState,
    scheme,
    titleOpen,
    welcomeOpen,
    hasStartedMatch,
    launcherOpen,
    storyModalOpen,
    drawerOpen,
    codexOpen,
    activeInterludeOpen: activeInterlude !== null,
    archiveOpen,
    prologueOpen,
    undoStack,
    opponentMode,
    hoveredCoord,
    cursorCoord,
    yawDeg,
    autoFocusEnabled,
    autoFocusLatched,
    isAiTurn,
    aiSpeed,
    difficulty,
    audioMuted,
    turnBanner,
    cutInBanner,
    isTurnBannerPaused,
    isBattleStaging: stagedVisualState !== null,
    validPickTargetKeys,
    actionableTargets
  });
  latestRef.current = {
    viewMode,
    matchState,
    viewState,
    vision,
    hotseatHandoffOpen,
    uiState,
    scheme,
    titleOpen,
    welcomeOpen,
    hasStartedMatch,
    launcherOpen,
    storyModalOpen,
    drawerOpen,
    codexOpen,
    activeInterludeOpen: activeInterlude !== null,
    archiveOpen,
    prologueOpen,
    undoStack,
    opponentMode,
    hoveredCoord,
    cursorCoord,
    yawDeg,
    autoFocusEnabled,
    autoFocusLatched,
    isAiTurn,
    aiSpeed,
    difficulty,
    audioMuted,
    turnBanner,
    cutInBanner,
    isTurnBannerPaused,
    isBattleStaging: stagedVisualState !== null,
    validPickTargetKeys,
    actionableTargets
  };

  const scheduleAudioTimeout = (fn: () => void, ms: number): void => {
    const id = window.setTimeout(() => {
      pendingAudioTimersRef.current.delete(id);
      fn();
    }, ms);
    pendingAudioTimersRef.current.add(id);
  };

  const clearPendingTransientTimers = (): void => {
    for (const id of pendingAudioTimersRef.current) {
      window.clearTimeout(id);
    }
    pendingAudioTimersRef.current.clear();
    for (const id of pendingPopupTimersRef.current) {
      window.clearTimeout(id);
    }
    pendingPopupTimersRef.current.clear();
    clearBattleStaging();
    clearEndgameTimers();
    if (turnRefocusTimerRef.current !== null) {
      window.clearTimeout(turnRefocusTimerRef.current);
      turnRefocusTimerRef.current = null;
    }
    pendingTurnRefocusStateRef.current = null;
  };

  const startBattleStaging = (
    prevState: GameState,
    nextState: GameState,
    cmd: Command,
    events: readonly DomainEvent[],
    isFastAi = false,
    options?: BattleTimelineOptions
  ): BattleTimeline | null => {
    clearBattleStaging();
    const timeline = computeBattleTimeline(prevState, nextState, cmd, events, isFastAi, options);
    if (!timeline || timeline.stages.length === 0) {
      return null;
    }
    setStagedVisualState(
      buildStagedVisualState(prevState, nextState, timeline, timeline.stages[0]!.stage)
    );
    for (let i = 1; i < timeline.stages.length; i++) {
      const step = timeline.stages[i]!;
      const tid = window.setTimeout(() => {
        battleStageTimersRef.current.delete(tid);
        setStagedVisualState(buildStagedVisualState(prevState, nextState, timeline, step.stage));
      }, step.atMs);
      battleStageTimersRef.current.add(tid);
    }
    const endId = window.setTimeout(() => {
      battleStageTimersRef.current.delete(endId);
      setStagedVisualState(null);
    }, timeline.totalMs);
    battleStageTimersRef.current.add(endId);
    return timeline;
  };

  const pushCombatPopups = (items: ReadonlyArray<Omit<CombatFloatPopup, 'id'>>): void => {
    if (items.length === 0) {
      return;
    }
    const maxDelay = items.reduce((m, item) => Math.max(m, item.delayMs ?? 0), 0);
    const created = items.map((item) => ({
      ...item,
      id: combatPopupSeqRef.current++
    }));
    const createdIds = new Set(created.map((item) => item.id));
    setCombatPopups((prev) => [...prev, ...created].slice(-10));
    const timerId = window.setTimeout(() => {
      pendingPopupTimersRef.current.delete(timerId);
      setCombatPopups((prev) => prev.filter((item) => !createdIds.has(item.id)));
    }, Math.max(1100, maxDelay + 1050));
    pendingPopupTimersRef.current.add(timerId);
  };

  const dismissCombatCutaway = (): void => {
    if (combatCutawayOpenTimerRef.current !== null) {
      window.clearTimeout(combatCutawayOpenTimerRef.current);
      combatCutawayOpenTimerRef.current = null;
    }
    if (combatCutawayTimerRef.current !== null) {
      window.clearTimeout(combatCutawayTimerRef.current);
      combatCutawayTimerRef.current = null;
    }
    const wasTheater = Boolean(combatCutawayEvent?.theaterActive);
    setCombatCutawayEvent(null);
    if (wasTheater) {
      clearBattleStaging();
      for (const id of pendingAudioTimersRef.current) {
        window.clearTimeout(id);
      }
      pendingAudioTimersRef.current.clear();
    }
    if (battleDiveActive || rendererRef.current?.isBattleDiveActive()) {
      for (const id of battleDiveTimersRef.current) {
        window.clearTimeout(id);
      }
      battleDiveTimersRef.current.clear();
      rendererRef.current?.endBattleDiveCamera(false);
      setBattleDiveActive(false);
    }
  };

  const triggerAttackPaperFx = (
    prevState: GameState,
    nextState: GameState,
    unitId: string,
    path: readonly Coord[],
    target: Coord,
    events: readonly DomainEvent[],
    isFastAi = false,
    timeline?: BattleTimeline | null
  ): void => {
    const prevAtk = prevState.units.find((u) => u.id === unitId);
    const attackerFrom = path[path.length - 1] ?? prevAtk?.pos ?? target;
    const prevDef = getUnitAt(prevState, target);
    const nextDef = getUnitAt(nextState, target);
    let destroyedTarget: { readonly coord: Coord; readonly faction: 'crimson' | 'azure' | 'amber' | 'verdant' | 'soot' } | null = null;
    if (prevDef && (!nextDef || nextDef.id !== prevDef.id)) {
      const defFaction = prevState.players[prevDef.owner]?.faction ?? 'crimson';
      destroyedTarget = { coord: target, faction: defFaction };
    } else if (
      prevState.tiles[target.y]?.[target.x]?.terrain === 'pipe_seam' &&
      nextState.tiles[target.y]?.[target.x]?.terrain !== 'pipe_seam'
    ) {
      destroyedTarget = { coord: target, faction: 'crimson' };
    }
    let destroyedAttacker: { readonly coord: Coord; readonly faction: 'crimson' | 'azure' | 'amber' | 'verdant' | 'soot' } | null = null;
    if (prevAtk && !nextState.units.some((u) => u.id === unitId)) {
      const atkFaction = prevState.players[prevAtk.owner]?.faction ?? 'crimson';
      destroyedAttacker = { coord: attackerFrom, faction: atkFaction };
    }
    const atkEv = events.find((e) => e.type === 'UnitAttacked');
    const bossEv = events.find((e) => e.type === 'BossDamaged');
    const seamEv = events.find((e) => e.type === 'PipeSeamDamaged');
    const damage =
      atkEv?.type === 'UnitAttacked'
        ? atkEv.damage
        : bossEv?.type === 'BossDamaged'
          ? bossEv.damage
          : seamEv?.type === 'PipeSeamDamaged'
            ? seamEv.damage
            : 35;
    const counterDamage = atkEv?.type === 'UnitAttacked' ? atkEv.counterDamage : 0;
    const isIndirect =
      Math.abs(attackerFrom.x - target.x) + Math.abs(attackerFrom.y - target.y) > 1 ||
      Boolean(prevAtk && UNIT_DEFS[prevAtk.type].isIndirect);
    const theaterEnabled = Boolean(timeline?.hasTheater && !isFastAi);
    const diveEnabled = !theaterEnabled && Boolean(timeline?.hasDive && !isFastAi);
    const moveDelaySec = timeline
      ? timeline.attackerFireMs / 1000
      : computeAttackStartDelaySec(path.length);
    const defenderHitSec = timeline ? timeline.defenderHitMs / 1000 : moveDelaySec + 0.16;
    const counterFireSec =
      timeline && timeline.defenderCounterFireMs !== null
        ? timeline.defenderCounterFireMs / 1000
        : null;
    const attackerHitSec =
      timeline && timeline.attackerHitMs !== null ? timeline.attackerHitMs / 1000 : null;
    const aimLeadSec = diveEnabled
      ? Math.max(0.18, BATTLE_DIVE_IN_MS / 1000 - 0.05)
      : isFastAi
        ? 0
        : 0.10;
    rendererRef.current?.triggerCombatFx(
      unitId,
      attackerFrom,
      target,
      destroyedTarget,
      destroyedAttacker,
      {
        defenderUnitId: prevDef?.id ?? null,
        attackerUnitType: prevAtk?.type ?? null,
        attackerAmmo: prevAtk?.ammo ?? null,
        defenderUnitType: prevDef?.type ?? null,
        defenderAmmo: prevDef?.ammo ?? null,
        isIndirect,
        aimLeadSec,
        damage,
        counterDamage,
        moveDelaySec,
        attackerFireSec: moveDelaySec,
        defenderHitSec,
        counterFireSec,
        attackerHitSec,
        destroyedTargetUnit: prevDef && (!nextDef || nextDef.id !== prevDef.id) ? prevDef : null,
        destroyedAttackerUnit: destroyedAttacker && prevAtk ? prevAtk : null
      }
    );

    // 驱动真 3D Walk-In 战地俯冲机位（严格对齐时间轴，不触发 AI 回合俯冲）
    if (diveEnabled && timeline) {
      for (const id of battleDiveTimersRef.current) {
        window.clearTimeout(id);
      }
      battleDiveTimersRef.current.clear();
      const holdBattleDive =
        typeof window !== 'undefined' &&
        (new URLSearchParams(window.location.search).has('hold_battle_dive') ||
          new URLSearchParams(window.location.search).has('hold_cutaway'));
      const diveStartMs = timeline.diveInStartMs ?? 0;
      const startDive = (): void => {
        setBattleDiveActive(true);
        rendererRef.current?.beginBattleDiveCamera(attackerFrom, target, {
          isIndirect,
          diveDurationSec: Math.max(0.20, timeline.diveInDurationMs / 1000)
        });
      };
      if (diveStartMs <= 0) {
        startDive();
      } else {
        const startTid = window.setTimeout(() => {
          battleDiveTimersRef.current.delete(startTid);
          startDive();
        }, diveStartMs);
        battleDiveTimersRef.current.add(startTid);
      }
      if (timeline.defenderCounterFireMs !== null) {
        const shiftAtMs = Math.max(
          timeline.defenderHitMs + 130,
          timeline.defenderCounterFireMs - 110
        );
        const shiftTid = window.setTimeout(() => {
          battleDiveTimersRef.current.delete(shiftTid);
          rendererRef.current?.shiftBattleDiveCameraForCounter(target, attackerFrom);
        }, shiftAtMs);
        battleDiveTimersRef.current.add(shiftTid);
      }
      if (!holdBattleDive) {
        const pullOutTid = window.setTimeout(() => {
          battleDiveTimersRef.current.delete(pullOutTid);
          rendererRef.current?.endBattleDiveCamera(false);
        }, timeline.settleMs);
        battleDiveTimersRef.current.add(pullOutTid);

        const doneTid = window.setTimeout(() => {
          battleDiveTimersRef.current.delete(doneTid);
          setBattleDiveActive(false);
        }, timeline.totalMs);
        battleDiveTimersRef.current.add(doneTid);
      }
    }

    if (theaterEnabled || combatCutawayEnabledRef.current || diveEnabled) {
      const openDelayMs = theaterEnabled ? Math.max(0, timeline?.theaterOpenMs ?? 0) : 0;
      const relFireMs = timeline
        ? Math.max(240, timeline.attackerFireMs - openDelayMs)
        : Math.round(moveDelaySec * 1000);
      const relImpactMs = timeline
        ? Math.max(relFireMs + 220, timeline.defenderHitMs - openDelayMs)
        : undefined;
      const relCounterFireMs =
        timeline && timeline.defenderCounterFireMs !== null
          ? Math.max((relImpactMs ?? relFireMs) + 900, timeline.defenderCounterFireMs - openDelayMs)
          : null;
      const relCounterHitMs =
        timeline && timeline.attackerHitMs !== null
          ? Math.max((relCounterFireMs ?? relImpactMs ?? relFireMs) + 220, timeline.attackerHitMs - openDelayMs)
          : null;
      const theaterStayMs = timeline
        ? Math.max(1800, timeline.settleMs - openDelayMs + 160)
        : 3200;
      const cutaway = buildCombatCutawayEvent(
        prevState,
        nextState,
        unitId,
        path,
        target,
        events,
        combatCutawaySeqRef.current++,
        {
          fastAi: isFastAi,
          diveActive: diveEnabled,
          theaterActive: theaterEnabled,
          theaterDelayMs: openDelayMs,
          moveDelayMs: relFireMs,
          fireAtMs: relFireMs,
          impactAtMs: relImpactMs,
          counterFireAtMs: relCounterFireMs,
          counterAtMs: relCounterHitMs,
          totalDurationMs: theaterEnabled
            ? theaterStayMs
            : timeline
              ? diveEnabled
                ? timeline.totalMs
                : timeline.totalMs + (isFastAi ? 120 : 200)
              : undefined
        }
      );
      if (cutaway) {
        if (combatCutawayOpenTimerRef.current !== null) {
          window.clearTimeout(combatCutawayOpenTimerRef.current);
          combatCutawayOpenTimerRef.current = null;
        }
        if (combatCutawayTimerRef.current !== null) {
          window.clearTimeout(combatCutawayTimerRef.current);
          combatCutawayTimerRef.current = null;
        }
        const holdOverlay =
          typeof window !== 'undefined' &&
          (new URLSearchParams(window.location.search).has('hold_cutaway') ||
            new URLSearchParams(window.location.search).has('hold_battle_dive') ||
            new URLSearchParams(window.location.search).has('hold_battle_theater'));
        const presentCutaway = (): void => {
          setCombatCutawayEvent(cutaway);
          const totalMs = holdOverlay ? 45000 : cutaway.durationMs;
          combatCutawayTimerRef.current = window.setTimeout(() => {
            combatCutawayTimerRef.current = null;
            setCombatCutawayEvent(null);
          }, totalMs);
        };
        if (openDelayMs > 0) {
          combatCutawayOpenTimerRef.current = window.setTimeout(() => {
            combatCutawayOpenTimerRef.current = null;
            presentCutaway();
          }, openDelayMs);
        } else {
          presentCutaway();
        }
      }
    }
  };

  const dismissCutIn = (): void => {
    if (cutInTimerRef.current !== null) {
      window.clearTimeout(cutInTimerRef.current);
      cutInTimerRef.current = null;
    }
    setCutInBanner(null);
  };

  const dismissRadioToast = (): void => {
    if (radioTimerRef.current !== null) {
      window.clearTimeout(radioTimerRef.current);
      radioTimerRef.current = null;
    }
    setRadioToastQuip(null);
  };

  const showRadioToast = (quip: BattleRadioQuip, dedupeKey: string): void => {
    if (seenRadioKeysRef.current.has(dedupeKey)) {
      return;
    }
    seenRadioKeysRef.current.add(dedupeKey);
    if (radioTimerRef.current !== null) {
      window.clearTimeout(radioTimerRef.current);
    }
    setRadioToastQuip(quip);
    radioTimerRef.current = window.setTimeout(() => {
      radioTimerRef.current = null;
      setRadioToastQuip(null);
    }, 2400);
  };

  const triggerPresentationEvents = (
    events: readonly DomainEvent[],
    isFastAi = false,
    timeline?: BattleTimeline | null
  ): void => {
    const bank = soundBankRef.current;
    const curMatchState = latestRef.current.matchState;
    const battleQuips = localizeCampaignSpec(
      curMatchState.mapId,
      curMatchState.campaign,
      getLocale()
    )?.battleQuips;
    const cutInHoldMs = isFastAi
      ? 1200
      : new URLSearchParams(window.location.search).has('e2e_m2b')
        ? 45000
        : 4200;
    for (const ev of events) {
      if (ev.type === 'PowerActivated') {
        const cue =
          ev.kind === 'tag'
            ? 'power_tag'
            : ev.kind === 'scop'
              ? 'power_scop'
              : 'power_cop';
        bank?.play(cue);
        if (ev.raisedCoords?.length || ev.spawnedUnitIds?.length) {
          bank?.play('paper_flap');
        }
        const pOwner = curMatchState.players[ev.playerIndex];
        const coUnit =
          curMatchState.units.find((u) => u.owner === ev.playerIndex && u.isCoVehicle === ev.coId) ??
          curMatchState.units.find((u) => u.owner === ev.playerIndex);
        const powerCoord: Coord = coUnit
          ? coUnit.pos
          : { x: Math.floor(curMatchState.width / 2), y: Math.floor(curMatchState.height / 2) };
        rendererRef.current?.triggerCoPowerFx(
          powerCoord,
          pOwner?.faction ?? 'crimson',
          ev.kind
        );
        if (cutInTimerRef.current !== null) {
          window.clearTimeout(cutInTimerRef.current);
        }
        setCutInBanner({
          id: cutInSeqRef.current++,
          kind: ev.kind,
          primaryCo: ev.coId,
          secondaryCo: ev.secondaryCoId,
          powerName: ev.powerName,
          tagline: ev.tagline,
          tagSynergyName: ev.tagSynergyName,
          tagSynergyBonusPct: ev.tagSynergyBonusPct,
          sevenRoll: ev.sevenRoll
        });
        cutInTimerRef.current = window.setTimeout(() => {
          cutInTimerRef.current = null;
          setCutInBanner(null);
        }, cutInHoldMs);
      } else if (ev.type === 'TagTurnStarted') {
        bank?.play('power_scop');
        if (ev.spawnedUnitIds?.length) {
          bank?.play('paper_flap');
        }
        const pOwner = curMatchState.players[ev.playerIndex];
        const coUnit =
          curMatchState.units.find((u) => u.owner === ev.playerIndex && u.isCoVehicle === ev.partnerCo) ??
          curMatchState.units.find((u) => u.owner === ev.playerIndex);
        const relayCoord: Coord = coUnit
          ? coUnit.pos
          : { x: Math.floor(curMatchState.width / 2), y: Math.floor(curMatchState.height / 2) };
        rendererRef.current?.triggerCoPowerFx(
          relayCoord,
          pOwner?.faction ?? 'crimson',
          'tag_relay'
        );
        if (cutInTimerRef.current !== null) {
          window.clearTimeout(cutInTimerRef.current);
        }
        setCutInBanner({
          id: cutInSeqRef.current++,
          kind: 'tag_relay',
          primaryCo: ev.primaryCo,
          secondaryCo: ev.partnerCo,
          powerName: ev.powerName,
          tagline: ev.tagline,
          sevenRoll: ev.sevenRoll
        });
        cutInTimerRef.current = window.setTimeout(() => {
          cutInTimerRef.current = null;
          setCutInBanner(null);
        }, cutInHoldMs);
        if (ev.playerIndex === 0) {
          const quip = pickBattleRadioQuip(
            battleQuips,
            'tag_relay',
            ev.partnerCo ?? undefined
          );
          if (quip) {
            showRadioToast(quip, `tag_relay:${quip.id}`);
          }
        }
      } else if (ev.type === 'CoDeployed') {
        bank?.play('paper_flap');
        if (ev.owner === 0) {
          const quip = pickBattleRadioQuip(battleQuips, 'co_deploy', ev.coId);
          if (quip) {
            showRadioToast(quip, `co_deploy:${ev.coId}`);
          }
        }
      } else if (ev.type === 'UnitTrapped') {
        if (ev.owner === 0 || opponentMode === 'hotseat') {
          bank?.play('ui_cancel');
          bank?.play('paper_flap');
          if (ambushTimerRef.current !== null) {
            window.clearTimeout(ambushTimerRef.current);
          }
          setAmbushToastText(
            getLocale() === 'en-US'
              ? `Ambush! Unit halted at (${ev.stopPos.x}, ${ev.stopPos.y})`
              : `遭遇伏击！部队在 (${ev.stopPos.x}, ${ev.stopPos.y}) 被迫刹停`
          );
          ambushTimerRef.current = window.setTimeout(() => {
            ambushTimerRef.current = null;
            setAmbushToastText(null);
          }, 2600);
        }
      } else if (ev.type === 'BossMoved' || ev.type === 'BossTelegraphed') {
        bank?.play('boss_horn');
      } else if (ev.type === 'BossBombarded') {
        bank?.play('boss_bombard');
        rendererRef.current?.triggerBossBombardFx(ev.center);
      } else if (ev.type === 'BossUnitRammed') {
        bank?.play(ev.destroyed ? 'explode' : 'fire_cannon');
        const victimFaction =
          latestRef.current.matchState.players[ev.owner]?.faction ?? 'crimson';
        rendererRef.current?.triggerCombatFx(
          null,
          ev.from,
          ev.to ?? ev.from,
          ev.destroyed ? { coord: ev.to ?? ev.from, faction: victimFaction } : null,
          null,
          { defenderUnitId: ev.unitId, damage: ev.damage }
        );
      } else if (ev.type === 'PipeSeamDestroyed') {
        bank?.play('explode');
        const quip = pickBattleRadioQuip(battleQuips, 'seam_breached');
        if (quip) {
          showRadioToast(quip, `seam_breached:${quip.id}`);
        }
      } else if (ev.type === 'TurnStarted' && ev.playerIndex === 0) {
        const quip = pickBattleRadioQuip(battleQuips, 'turn_start', undefined, undefined, ev.day);
        if (quip) {
          showRadioToast(quip, `turn_start:${ev.day}:${quip.id}`);
        }
      } else if (ev.type === 'TacticalChainTriggered') {
        if (ev.playerIndex === 0 || opponentMode === 'hotseat') {
          bank?.playChainChime(ev.chainCount);
          const reward = resolveTacticalChainReward(ev.chainCount, curMatchState.mode === 'puzzle');
          const isEn = getLocale() === 'en-US';
          const energyNote =
            ev.energyBonus > 0
              ? isEn
                ? `+${ev.energyBonus.toFixed(2)}★ CO Morale`
                : `CO 士气 +${ev.energyBonus.toFixed(2)}★`
              : undefined;
          showMechanicsToast('chain', isEn ? reward.labelEn : reward.labelZh, energyNote, 2400);
        }
      } else if (ev.type === 'RiskRewardBounty') {
        if (ev.playerIndex === 0 || opponentMode === 'hotseat') {
          bank?.playBountyChime();
          const isEn = getLocale() === 'en-US';
          showMechanicsToast(
            'bounty',
            isEn ? `BOLD PLAY +${ev.bonusFunds}G` : `险中求胜 +${ev.bonusFunds}G`,
            ev.kind === 'bold_capture'
              ? isEn
                ? 'Captured inside Enemy Danger Zone'
                : '敌军威胁圈内强夺据点嘉奖'
              : isEn
                ? 'High-value kill inside Enemy Danger Zone'
                : '敌军威胁圈内斩首重甲嘉奖',
            2600
          );
        }
      } else if (ev.type === 'ClosingFrontlineEroded') {
        if (ev.playerIndex === 0 || opponentMode === 'hotseat') {
          bank?.play('damage_creak');
          const isEn = getLocale() === 'en-US';
          showMechanicsToast(
            'closing',
            isEn ? `CLOSING RING #${ev.ringDepth}` : `铁幕合围 · 第 ${ev.ringDepth} 环`,
            isEn
              ? `${ev.affectedUnitIds.length} unit(s) eroded (-${ev.damage} HP)`
              : `${ev.affectedUnitIds.length} 支部队受煤烟侵蚀（-${ev.damage} HP）`,
            2600
          );
        }
      } else if (ev.type === 'BossPartDestroyed') {
        bank?.play('explode');
        for (const bc of ev.coords) {
          rendererRef.current?.triggerCombatFx(null, bc, bc, { coord: bc, faction: 'soot' }, null);
        }
        const quip = pickBattleRadioQuip(
          battleQuips,
          'boss_part_down',
          undefined,
          ev.partId
        );
        if (quip) {
          showRadioToast(quip, `boss_part_down:${ev.partId}`);
        }
      }
    }

    const destroyedUnitIds = new Set(
      events.filter((e) => e.type === 'UnitDestroyed').map((e) => e.unitId)
    );
    const seamDestroyed = events.some((e) => e.type === 'PipeSeamDestroyed');
    const bossDestroyedParts = new Set(
      events.filter((e) => e.type === 'BossPartDestroyed').map((e) => e.partId)
    );
    const curVision = latestRef.current.vision;
    const canSeePopup = (coord: Coord): boolean =>
      !curVision.fogActive || curVision.visibleTileKeys.has(coordKey(coord));
    const movedEv = events.find((e) => e.type === 'UnitMoved');
    const attackDelayMs = timeline
      ? timeline.attackerFireMs
      : movedEv && movedEv.type === 'UnitMoved'
        ? Math.round(computeAttackStartDelaySec(movedEv.path.length) * 1000)
        : 0;
    const defPopupDelayMs = timeline ? timeline.defenderHitMs : attackDelayMs > 0 ? attackDelayMs + 75 : 65;
    const counterPopupDelayMs =
      timeline && timeline.attackerHitMs !== null ? timeline.attackerHitMs : attackDelayMs + 235;
    const popups: Array<Omit<CombatFloatPopup, 'id'>> = [];
    const isEnPopup = getLocale() === 'en-US';
    for (const ev of events) {
      if (ev.type === 'UnitAttacked') {
        const defKilled = destroyedUnitIds.has(ev.defenderId);
        if (canSeePopup(ev.defenderPos)) {
          popups.push({
            coord: ev.defenderPos,
            text: defKilled
              ? isEnPopup
                ? `-${ev.damage}% KO!`
                : `-${ev.damage}% 击破!`
              : `-${ev.damage}%`,
            tone: defKilled ? 'kill' : 'hit',
            delayMs: defPopupDelayMs
          });
        }
        if (ev.counterDamage > 0 && canSeePopup(ev.attackerPos)) {
          const atkKilled = destroyedUnitIds.has(ev.attackerId);
          popups.push({
            coord: ev.attackerPos,
            text: atkKilled
              ? isEnPopup
                ? `Counter -${ev.counterDamage}% KO!`
                : `反击 -${ev.counterDamage}% 击破!`
              : isEnPopup
                ? `Counter -${ev.counterDamage}%`
                : `反击 -${ev.counterDamage}%`,
            tone: atkKilled ? 'kill' : 'counter',
            delayMs: counterPopupDelayMs
          });
        }
      } else if (ev.type === 'SplashDamaged') {
        if (canSeePopup(ev.pos)) {
          popups.push({
            coord: ev.pos,
            text: `-${ev.damage}%`,
            tone: 'hit',
            delayMs: defPopupDelayMs + 60
          });
        }
      } else if (ev.type === 'PipeSeamDamaged') {
        if (canSeePopup(ev.pos)) {
          popups.push({
            coord: ev.pos,
            text:
              seamDestroyed || ev.remainingHp <= 0
                ? isEnPopup
                  ? `-${ev.damage}% Breached!`
                  : `-${ev.damage}% 击破!`
                : `-${ev.damage}%`,
            tone: seamDestroyed || ev.remainingHp <= 0 ? 'kill' : 'hit',
            delayMs: defPopupDelayMs
          });
        }
      } else if (ev.type === 'BossDamaged') {
        const partDown = bossDestroyedParts.has(ev.partId) || ev.remainingHp <= 0;
        popups.push({
          coord: ev.pos,
          text: partDown
            ? isEnPopup
              ? `-${ev.damage} Disabled!`
              : `-${ev.damage} 瘫痪!`
            : `-${ev.damage}`,
          tone: partDown ? 'kill' : 'hit',
          delayMs: defPopupDelayMs
        });
      } else if (ev.type === 'BossUnitRammed') {
        const ramCoord = ev.to ?? ev.from;
        if (canSeePopup(ramCoord)) {
          popups.push({
            coord: ramCoord,
            text: ev.destroyed
              ? isEnPopup
                ? `-${ev.damage}% Crushed!`
                : `-${ev.damage}% 撞毁!`
              : `-${ev.damage}%`,
            tone: ev.destroyed ? 'kill' : 'hit'
          });
        }
      } else if (ev.type === 'BossBombarded') {
        popups.push({
          coord: ev.center,
          text: isEnPopup ? `-${ev.damage}% Shell!` : `-${ev.damage}% 轰击!`,
          tone: 'kill'
        });
      }
    }
    pushCombatPopups(popups);
  };

  const playCommandAudio = (
    prevState: GameState,
    nextState: GameState,
    cmd: Command,
    events: readonly DomainEvent[] = [],
    timeline?: BattleTimeline | null
  ): void => {
    const bank = soundBankRef.current;
    if (!bank) {
      return;
    }
    if (cmd.type === 'ActivatePower') {
      return;
    }
    if (cmd.type === 'EndTurn') {
      if (!events.some((e) => e.type === 'TagTurnStarted')) {
        bank.play('ui_stamp');
      }
      return;
    }
    if (cmd.type === 'SwapCo') {
      bank.play('ui_stamp');
      return;
    }
    if (cmd.type === 'DeployCo') {
      bank.play('build');
      return;
    }
    if (cmd.type === 'Build') {
      bank.play('build');
      return;
    }
    if (cmd.type === 'Attack') {
      const atk = prevState.units.find((u) => u.id === cmd.unitId);
      const fireDelayMs = timeline
        ? timeline.attackerFireMs
        : Math.round(computeAttackStartDelaySec(cmd.path.length) * 1000);
      const defHitDelayMs = timeline ? timeline.defenderHitMs : fireDelayMs + 80;
      const counterFireDelayMs =
        timeline && timeline.defenderCounterFireMs !== null
          ? timeline.defenderCounterFireMs
          : fireDelayMs + 165;
      const atkHitDelayMs =
        timeline && timeline.attackerHitMs !== null
          ? timeline.attackerHitMs
          : fireDelayMs + 240;
      if (cmd.path.length >= 2 && atk) {
        bank.play(mapMoveTypeToCue(UNIT_DEFS[atk.type].moveType));
      }
      if (atk) {
        const fireCue = mapAttackToCue(atk.type, atk.ammo);
        if (fireDelayMs <= 0) {
          bank.play(fireCue);
        } else {
          scheduleAudioTimeout(() => soundBankRef.current?.play(fireCue), fireDelayMs);
        }
      }
      const atkEv = events.find((e) => e.type === 'UnitAttacked');
      const hasHitDamage =
        Boolean(atkEv) || events.some((e) => e.type === 'PipeSeamDamaged' || e.type === 'BossDamaged');
      const isHeavyHit =
        (atkEv?.type === 'UnitAttacked' && atkEv.damage >= 50) ||
        Boolean(atk && (atk.type === 'HOW' || atk.type === 'KAT' || atk.type === 'LEV' || atk.type === 'WLK'));
      if (hasHitDamage) {
        scheduleAudioTimeout(
          () => soundBankRef.current?.play(isHeavyHit ? 'hit_heavy' : 'hit_impact'),
          defHitDelayMs
        );
      }
      const hasCounter = Boolean(atkEv && atkEv.type === 'UnitAttacked' && atkEv.counterDamage > 0);
      if (hasCounter) {
        const def = getUnitAt(prevState, cmd.target);
        if (def) {
          const counterCue = mapAttackToCue(def.type, def.ammo);
          scheduleAudioTimeout(() => soundBankRef.current?.play(counterCue), counterFireDelayMs);
        }
        scheduleAudioTimeout(() => soundBankRef.current?.play('hit_impact'), atkHitDelayMs);
      }
      const prevDef = getUnitAt(prevState, cmd.target);
      const nextDef = getUnitAt(nextState, cmd.target);
      const targetDead = Boolean(prevDef && (!nextDef || nextDef.id !== prevDef.id));
      const attackerDead = Boolean(atk && !nextState.units.some((u) => u.id === cmd.unitId));
      const seamDestroyed =
        prevState.tiles[cmd.target.y]?.[cmd.target.x]?.terrain === 'pipe_seam' &&
        nextState.tiles[cmd.target.y]?.[cmd.target.x]?.terrain !== 'pipe_seam';
      const bossPartDestroyed = events.some((e) => e.type === 'BossPartDestroyed');
      if (targetDead || seamDestroyed || bossPartDestroyed) {
        scheduleAudioTimeout(() => soundBankRef.current?.play('explode'), defHitDelayMs + 45);
      } else if (prevDef && nextDef && prevDef.hp > 50 && nextDef.hp <= 50) {
        scheduleAudioTimeout(() => soundBankRef.current?.play('damage_creak'), defHitDelayMs + 50);
      }
      if (attackerDead) {
        const atkExplodeDelay = hasCounter ? atkHitDelayMs + 45 : defHitDelayMs + 45;
        scheduleAudioTimeout(() => soundBankRef.current?.play('explode'), atkExplodeDelay);
      } else if (timeline) {
        scheduleAudioTimeout(() => soundBankRef.current?.play('ui_tap'), timeline.settleMs);
      }
    } else {
      if ('path' in cmd && cmd.path.length >= 2) {
        const unit = prevState.units.find((u) => u.id === cmd.unitId);
        if (unit) {
          bank.play(mapMoveTypeToCue(UNIT_DEFS[unit.type].moveType));
        }
      }
      if (cmd.type === 'Capture') {
        const completedCapture = events.some((e) => e.type === 'TileCaptured');
        bank.play(completedCapture ? 'capture' : 'capture_tick');
      } else if (cmd.type === 'Wait' || cmd.type === 'Move') {
        if (events.some((e) => e.type === 'UnitRestHealed')) {
          bank.play('ui_stamp');
        } else if (!('path' in cmd) || cmd.path.length < 2) {
          bank.play('ui_tap');
        }
      } else if (cmd.type === 'Join' || cmd.type === 'Load' || cmd.type === 'Drop' || cmd.type === 'Supply') {
        bank.play('ui_stamp');
      }
    }
    if (nextState.winner !== null) {
      scheduleAudioTimeout(() => soundBankRef.current?.play('victory'), 240);
    }
    if (!hotseatHandoffOpen && prevState.activePlayer === nextState.activePlayer) {
      const prevSnap = computeVisionState(prevState, viewerOwner);
      if (prevSnap.fogActive) {
        const nextSnap = computeVisionState(nextState, viewerOwner);
        let revealedAny = false;
        for (const k of nextSnap.visibleTileKeys) {
          if (!prevSnap.visibleTileKeys.has(k)) {
            revealedAny = true;
            break;
          }
        }
        if (revealedAny) {
          const nowMs = performance.now();
          if (nowMs - lastFogPeelAudioAtRef.current > 380) {
            lastFogPeelAudioAtRef.current = nowMs;
            bank.play('fog_peel');
          }
        }
      }
    }
  };

  const dispatchInteraction = (event: InteractionEvent): void => {
    clearPostActionFocusTimer();
    const cur = latestRef.current;
    if (
      cur.viewMode !== 'match' ||
      cur.launcherOpen ||
      cur.storyModalOpen ||
      cur.hotseatHandoffOpen ||
      cur.isTurnBannerPaused ||
      cur.isBattleStaging ||
      cur.isAiTurn
    ) {
      return;
    }
    const { uiState: nextUi, commandToDispatch } = handleInteraction(
      cur.viewState,
      cur.uiState,
      cur.scheme,
      event
    );
    setUiState(nextUi);
    setEndTurnConfirm(false);

    const applied = commandToDispatch ? applyCommand(cur.matchState, commandToDispatch) : null;
    if (commandToDispatch && applied) {
      matchCommandsRef.current.push(commandToDispatch);
    }
    const nextState = applied ? applied.state : cur.matchState;
    const nextEvents = applied ? applied.events : [];
    const logicalFocus = getLogicalLandscapeSize(window.innerWidth, window.innerHeight);
    const eligible =
      cur.autoFocusEnabled &&
      isNarrowTacticalViewport(logicalFocus.width, logicalFocus.height) &&
      (rendererRef.current?.getZoom() ?? 1) === 1;
    const nextLatched = eligible
      ? stepTacticalFocusLatch({
          prevLatched: cur.autoFocusLatched,
          policy: DEFAULT_AUTO_FOCUS_POLICY,
          nextUiMode: nextUi.mode,
          commandDispatched: Boolean(commandToDispatch),
          isEndTurn: commandToDispatch?.type === 'EndTurn',
          hasRemainingActions: hasRemainingPlayerActions(nextState)
        })
      : false;
    setAutoFocusLatched(nextLatched);
    if (!nextLatched) {
      lastFocusKeyRef.current = '';
    }

    if (commandToDispatch) {
      latestRef.current.hoveredCoord = null;
      setHoveredCoord(null);
      const movedEv = nextEvents.find((e) => e.type === 'UnitMoved');
      let diveOpt: BattleTimelineOptions | undefined;
      if (commandToDispatch.type === 'Attack') {
        const atkUnit = cur.matchState.units.find((u) => u.id === commandToDispatch.unitId);
        const atkEndPos =
          commandToDispatch.path.length > 0
            ? commandToDispatch.path[commandToDispatch.path.length - 1]!
            : atkUnit?.pos ?? commandToDispatch.target;
        const isIndirectAttack =
          Math.abs(atkEndPos.x - commandToDispatch.target.x) +
            Math.abs(atkEndPos.y - commandToDispatch.target.y) >
            1 || Boolean(atkUnit && UNIT_DEFS[atkUnit.type].isIndirect);
        const atkEv = nextEvents.find((e) => e.type === 'UnitAttacked');
        const bossEv = nextEvents.find((e) => e.type === 'BossDamaged');
        const seamEv = nextEvents.find((e) => e.type === 'PipeSeamDamaged');
        const dmgVal =
          atkEv?.type === 'UnitAttacked'
            ? atkEv.damage
            : bossEv?.type === 'BossDamaged'
              ? bossEv.damage
              : seamEv?.type === 'PipeSeamDamaged'
                ? seamEv.damage
                : 0;
        const prevDef = getUnitAt(cur.matchState, commandToDispatch.target);
        const nextDef = getUnitAt(nextState, commandToDispatch.target);
        const targetKilled = Boolean(prevDef && (!nextDef || nextDef.id !== prevDef.id));
        const attackerKilled = Boolean(
          atkUnit && !nextState.units.some((u) => u.id === commandToDispatch.unitId)
        );
        const activePlayerObj = cur.matchState.players[cur.matchState.activePlayer];
        const enableTheater = shouldOpenBattleTheater(battleAnimationModeRef.current, true, false);
        const enableDive =
          !enableTheater &&
          shouldTriggerBattleDive(battleCameraModeRef.current, true, {
            damage: dmgVal,
            targetKilled,
            attackerKilled,
            isBossOrSeam: Boolean(bossEv || seamEv),
            hasActivePower: Boolean(activePlayerObj && activePlayerObj.activePower !== 'none')
          });
        diveOpt = { enableTheater, enableDive, isIndirect: isIndirectAttack };
      }
      const timeline = startBattleStaging(
        cur.matchState,
        nextState,
        commandToDispatch,
        nextEvents,
        false,
        diveOpt
      );
      const moveMs =
        timeline?.moveDurationMs ??
        (movedEv && movedEv.type === 'UnitMoved' && movedEv.path.length >= 2
          ? Math.round(computeMoveHopDurationSec(movedEv.path.length) * 1000)
          : 0);
      if (movedEv && movedEv.type === 'UnitMoved' && movedEv.path.length >= 2) {
        rendererRef.current?.recordUnitMovePath(
          movedEv.unitId,
          movedEv.path,
          BATTLE_MOVE_STEP_MS / 1000
        );
      }
      const totalActionMs =
        timeline?.totalMs ?? (moveMs + (commandToDispatch.type === 'Attack' ? 420 : 120));
      lastActionAnimUntilRef.current = performance.now() + totalActionMs;
      const viewerForUndo = cur.opponentMode === 'hotseat' ? cur.matchState.activePlayer : 0;
      const undoEval = evaluateCommandForUndo(
        cur.matchState,
        nextState,
        commandToDispatch,
        nextEvents,
        viewerForUndo
      );
      if (undoEval.action === 'push' && undoEval.entry) {
        setUndoStack((prev) => pushUndoEntry(prev, undoEval.entry!));
      } else if (undoEval.action === 'clear') {
        setUndoStack([]);
      }
      setMatchState(nextState);
      if (commandToDispatch.type !== 'SwapCo') {
        setActedThisTurn(commandToDispatch.type !== 'EndTurn');
      }
      playCommandAudio(cur.matchState, nextState, commandToDispatch, nextEvents, timeline);
      triggerPresentationEvents(nextEvents, false, timeline);
      if (
        commandToDispatch.type === 'Attack' &&
        nextEvents.some(
          (e) => e.type === 'UnitAttacked' || e.type === 'BossDamaged' || e.type === 'PipeSeamDamaged'
        )
      ) {
        triggerAttackPaperFx(
          cur.matchState,
          nextState,
          commandToDispatch.unitId,
          commandToDispatch.path,
          commandToDispatch.target,
          nextEvents,
          false,
          timeline
        );
      }
      if (
        commandToDispatch.type !== 'EndTurn' &&
        commandToDispatch.type !== 'SwapCo' &&
        commandToDispatch.type !== 'ActivatePower' &&
        nextState.winner === null &&
        nextState.activePlayer === cur.matchState.activePlayer &&
        hasRemainingPlayerActions(nextState)
      ) {
        const refCoord =
          'pos' in commandToDispatch
            ? commandToDispatch.pos
            : 'path' in commandToDispatch && commandToDispatch.path.length > 0
              ? commandToDispatch.path[commandToDispatch.path.length - 1]!
              : null;
        postActionFocusTimerRef.current = window.setTimeout(() => {
          postActionFocusTimerRef.current = null;
          const latest = latestRef.current;
          if (
            latest.viewMode !== 'match' ||
            latest.launcherOpen ||
            latest.hotseatHandoffOpen ||
            latest.isAiTurn ||
            latest.uiState.mode !== 'idle' ||
            latest.matchState.winner !== null
          ) {
            return;
          }
          focusNextPlayerTarget(latest.matchState, refCoord, false);
        }, Math.max(280, totalActionMs + 120));
      }
    } else if (event.type === 'Cancel') {
      if (nextUi.mode === 'idle') {
        latestRef.current.hoveredCoord = null;
        setHoveredCoord(null);
      }
      if (cur.uiState.mode !== 'idle') {
        soundBankRef.current?.play('ui_cancel');
      }
    } else if (event.type === 'TileClick' || event.type === 'MenuAction') {
      if (nextUi.mode !== 'idle') {
        soundBankRef.current?.play('ui_tap');
        if (
          event.type === 'TileClick' &&
          cur.autoFocusEnabled &&
          (!isNarrowTacticalViewport(logicalFocus.width, logicalFocus.height) ||
            (rendererRef.current?.getZoom() ?? 1) > 1)
        ) {
          const { panX, panZ } = computeDesktopActionFocusPan(
            event.coord,
            cur.matchState.width,
            cur.matchState.height,
            0.62
          );
          rendererRef.current?.focusWorldPoint(panX, panZ, null, 1.65);
        }
      } else if (cur.uiState.mode !== 'idle') {
        soundBankRef.current?.play('ui_cancel');
      }
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const initialMode = readInitialViewMode();
    const bank = new SoundBank();
    soundBankRef.current = bank;
    bank.setVolume(sfxVolume);
    bank.setMuted(audioMuted);
    const bgm = new BgmController();
    bgmRef.current = bgm;
    bgm.setVolumeScale(bgmVolume);
    bgm.setMuted(audioMuted);
    bgm.setTrack(
      resolveActiveBgmTrack({
        viewMode: initialMode,
        titleOpen: latestRef.current.titleOpen,
        launcherOpen: latestRef.current.launcherOpen,
        mapId: latestRef.current.matchState.mapId,
        hasBoss: latestRef.current.matchState.boss !== null
      })
    );
    const unlockAudio = (): void => {
      bank.unlock();
      bgm.unlock();
      audioUnlockedRef.current = true;
      setPrologueAudioNeedsUnlock(false);
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    window.addEventListener('click', unlockAudio, { passive: true });
    const syncViewportMetrics = (w: number, h: number): LogicalViewportSize => {
      const logical = getLogicalLandscapeSize(w, h);
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--ui-scale', String(computeUiScale(logical.width, logical.height)));
      rootStyle.setProperty('--app-vw', `${logical.width / 100}px`);
      rootStyle.setProperty('--app-vh', `${logical.height / 100}px`);
      return logical;
    };
    syncViewportMetrics(window.innerWidth, window.innerHeight);

    const initialRendererMode: SceneViewMode =
      initialMode === 'match' && latestRef.current.titleOpen ? 'welcome_book' : initialMode;
    const renderer = new SceneRenderer(
      canvas,
      (deg) => setYawDeg(deg),
      initialRendererMode,
      (pitch) => setPitchDeg(pitch),
      () => {
        const cur = latestRef.current;
        if (cur.viewMode === 'match' && !cur.titleOpen && !cur.launcherOpen && !cur.storyModalOpen) {
          for (const cb of cameraViewListenersRef.current) {
            cb();
          }
        }
      }
    );
    rendererRef.current = renderer;
    renderer.setContextStatusListener((lost) => setWebglContextLost(lost));
    const effectiveInitialQuality: QualityPreset = hasSavedQualityPreset()
      ? qualityPreset
      : renderer.detectHardwareRecommendedPreset();
    if (effectiveInitialQuality !== qualityPreset) {
      setQualityPreset(effectiveInitialQuality);
      setMacroPostEnabled(effectiveInitialQuality !== 'eco');
    }
    renderer.setQualityPreset(effectiveInitialQuality);
    window.__IRONSTACK_PROJECT__ = (gx, gy, yLayers) => renderer.projectGridToScreen(gx, gy, yLayers);
    window.__IRONSTACK_STATS__ = () => renderer.getRenderStats();
    if (initialMode === 'match' && latestRef.current.titleOpen) {
      frameTitleStage(renderer, latestRef.current.welcomeOpen);
    }
    setZoom(renderer.getZoom());
    setPitchDeg(renderer.getTargetPitchDeg());
    setMacroPostEnabled(renderer.isMacroPostEnabled());
    if (initialMode === 'match' && !latestRef.current.titleOpen) {
      if (
        (latestRef.current.viewState.boss !== null || latestRef.current.viewState.width >= 22) &&
        !new URLSearchParams(window.location.search).has('zoom')
      ) {
        renderer.setZoom(1);
        setZoom(1);
      }
      renderer.setMatchState(
        latestRef.current.viewState,
        computeOverlay(
          latestRef.current.viewState,
          latestRef.current.uiState,
          null,
          null,
          latestRef.current.vision,
          latestRef.current.hotseatHandoffOpen
        )
      );
      if (!latestRef.current.launcherOpen && !latestRef.current.hotseatHandoffOpen) {
        focusNextPlayerTarget(latestRef.current.viewState, null, true);
      }
    }
    renderer.start();

    const onResize = (): void => {
      const logical = syncViewportMetrics(window.innerWidth, window.innerHeight);
      renderer.resize();
      setViewportSize(logical);
      if (latestRef.current.viewMode === 'match' && latestRef.current.titleOpen && !latestRef.current.welcomeOpen) {
        frameTitleStage(renderer, false);
      }
    };
    window.addEventListener('resize', onResize);

    const detachInput = attachInputListeners(window, canvas, {
      onRotateStep: (delta) => renderer.rotateStep(delta),
      onTogglePitch: () => renderer.togglePitch(),
      onRecenter: () => {
        setAutoFocusLatched(false);
        lastFocusKeyRef.current = buildTacticalFocusKey(latestRef.current.uiState);
        renderer.resetCamera();
      },
      onCycleNextReady: () => cycleNextReadyTarget(),
      onUndo: () => {
        const cur = latestRef.current;
        if (
          cur.viewMode !== 'match' ||
          cur.titleOpen ||
          cur.launcherOpen ||
          cur.storyModalOpen ||
          cur.hotseatHandoffOpen ||
          cur.codexOpen ||
          cur.activeInterludeOpen ||
          cur.archiveOpen ||
          cur.prologueOpen ||
          cur.isTurnBannerPaused ||
          cur.isAiTurn ||
          cur.undoStack.length === 0
        ) {
          return;
        }
        const popped = popUndoEntry(cur.undoStack);
        if (!popped.entry) return;
        setUndoStack(popped.rest);
        setMatchState(popped.entry.state);
    matchCommandsRef.current.pop();
        setUiState(initialUiSelectionState());
        setEndTurnConfirm(false);
        setHoveredCoord(null);
        soundBankRef.current?.play('ui_cancel');
      },
      onToggleDangerZone: () => {
        const cur = latestRef.current;
        if (
          cur.viewMode !== 'match' ||
          cur.titleOpen ||
          cur.launcherOpen ||
          cur.storyModalOpen ||
          cur.hotseatHandoffOpen ||
          cur.codexOpen ||
          cur.activeInterludeOpen ||
          cur.archiveOpen ||
          cur.prologueOpen
        ) {
          return;
        }
        soundBankRef.current?.play('ui_tap');
        setDangerZoneActive((v) => !v);
      },
      onToggleCodex: () => {
        const cur = latestRef.current;
        if (
          cur.viewMode !== 'match' ||
          cur.titleOpen ||
          cur.launcherOpen ||
          cur.storyModalOpen ||
          cur.hotseatHandoffOpen ||
          cur.activeInterludeOpen ||
          cur.archiveOpen ||
          cur.prologueOpen
        ) {
          return;
        }
        soundBankRef.current?.play('paper_flap');
        setDrawerOpen(false);
        setCodexOpen((v) => !v);
      },
      onPointerMoveNorm: (nx, ny) => {
        if (latestRef.current.viewMode !== 'match' || latestRef.current.titleOpen) {
          renderer.setPointerParallax(nx, ny);
        }
      },
      onPan: (dx, dy) => {
        if (latestRef.current.isTurnBannerPaused) {
          return;
        }
        clearPostActionFocusTimer();
        renderer.panByPixels(dx, dy);
      },
      onZoomDelta: (dir) => {
        if (latestRef.current.isTurnBannerPaused) {
          return;
        }
        const cur = renderer.getZoom();
        const next = Math.max(1, Math.min(3, cur + dir)) as IntegerZoom;
        if (next !== cur) {
          setAutoFocusLatched(false);
          lastFocusKeyRef.current = '';
          renderer.setZoom(next);
          setZoom(next);
        }
      },
      onHover: (clientX, clientY) => {
        if (
          latestRef.current.viewMode !== 'match' ||
          latestRef.current.titleOpen ||
          latestRef.current.launcherOpen ||
          latestRef.current.storyModalOpen ||
          latestRef.current.hotseatHandoffOpen ||
          latestRef.current.isTurnBannerPaused ||
          latestRef.current.isAiTurn
        ) {
          return;
        }
        const curUi = latestRef.current.uiState;
        const coord = renderer.screenToGrid(
          clientX,
          clientY,
          curUi.mode,
          latestRef.current.validPickTargetKeys
        );
        const prevHover = latestRef.current.hoveredCoord;
        const sameHover =
          (prevHover === null && coord === null) ||
          (prevHover !== null && coord !== null && sameCoord(prevHover, coord));
        if (sameHover) {
          return;
        }
        latestRef.current.hoveredCoord = coord;
        setHoveredCoord(coord);
        if (curUi.mode === 'aiming' || (curUi.mode === 'unit_selected' && latestRef.current.scheme === 'quick')) {
          const { uiState: nextUi } = handleInteraction(
            latestRef.current.viewState,
            curUi,
            latestRef.current.scheme,
            { type: 'TileHover', coord }
          );
          setUiState(nextUi);
        }
      },
      onHoverLeave: () => {
        if (latestRef.current.hoveredCoord !== null) {
          latestRef.current.hoveredCoord = null;
          setHoveredCoord(null);
        }
        const curUi = latestRef.current.uiState;
        if (curUi.mode === 'aiming' || (curUi.mode === 'unit_selected' && latestRef.current.scheme === 'quick')) {
          const { uiState: nextUi } = handleInteraction(
            latestRef.current.viewState,
            curUi,
            latestRef.current.scheme,
            { type: 'TileHover', coord: null }
          );
          setUiState(nextUi);
        }
      },
      onTap: (clientX, clientY, pointerType) => {
        if (
          latestRef.current.viewMode !== 'match' ||
          latestRef.current.titleOpen ||
          latestRef.current.launcherOpen ||
          latestRef.current.storyModalOpen ||
          latestRef.current.hotseatHandoffOpen
        ) {
          return;
        }
        if (latestRef.current.drawerOpen) {
          setDrawerOpen(false);
          return;
        }
        if (latestRef.current.isTurnBannerPaused) {
          dismissTurnBanner();
          return;
        }
        if (latestRef.current.isAiTurn) {
          setAiSpeed(2.5);
          return;
        }
        const curUi = latestRef.current.uiState;
        const coord = renderer.screenToGrid(
          clientX,
          clientY,
          curUi.mode,
          latestRef.current.validPickTargetKeys
        );
        if (!coord) {
          dispatchInteraction({ type: 'Cancel' });
          return;
        }
        dismissTurnBanner();
        setCursorCoord(coord);
        dispatchInteraction({ type: 'TileClick', coord, pointerType });
      },
      onCancel: () => {
        if (latestRef.current.codexOpen) {
          setCodexOpen(false);
          return;
        }
        setEndTurnConfirm(false);
        setDrawerOpen(false);
        dispatchInteraction({ type: 'Cancel' });
      }
    });

    return () => {
      clearPostActionFocusTimer();
      clearPendingTransientTimers();
      dismissTurnBanner();
      dismissRadioToast();
      detachInput();
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('resize', onResize);
      delete window.__IRONSTACK_PROJECT__;
      delete window.__IRONSTACK_STATS__;
      bgm.dispose();
      bgmRef.current = null;
      bank.dispose();
      soundBankRef.current = null;
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (
      !renderer ||
      viewMode !== 'match' ||
      titleOpen ||
      (launcherOpen && !hasStartedMatch && renderer.getViewMode() !== 'match')
    ) {
      return;
    }
    const overlay = computeOverlay(
      viewState,
      uiState,
      latestRef.current.hoveredCoord,
      cursorCoord,
      vision,
      hotseatHandoffOpen,
      fogCoords,
      auraHexes,
      dangerZone.allCoords
    );
    renderer.setMatchState(viewState, overlay);
  }, [viewMode, titleOpen, launcherOpen, hasStartedMatch, viewState, vision, hotseatHandoffOpen, uiState, cursorCoord, fogCoords, auraHexes, dangerZone]);

  const hadHoverZocOverlayRef = useRef(false);

  // 鼠标悬停移动时走轻量动态覆盖层通道（仅更新光标与 ZoC/行军箭头动态层，绝不重跑全盘 setMatchState）
  useEffect(() => {
    const renderer = rendererRef.current;
    if (
      !renderer ||
      viewMode !== 'match' ||
      titleOpen ||
      launcherOpen ||
      hotseatHandoffOpen
    ) {
      return;
    }
    if (uiState.mode === 'idle' && !dangerZoneActive) {
      const hoveredUnit = hoveredCoord ? getUnitAt(viewState, hoveredCoord) : null;
      const showsZoc = Boolean(hoveredUnit && unitExertsZoc(hoveredUnit));
      if (!showsZoc && !hadHoverZocOverlayRef.current) {
        renderer.updateCursorOnly(hoveredCoord ?? cursorCoord);
        return;
      }
      hadHoverZocOverlayRef.current = showsZoc;
    } else {
      hadHoverZocOverlayRef.current = false;
    }
    const overlay = computeOverlay(
      viewState,
      uiState,
      hoveredCoord,
      cursorCoord,
      vision,
      hotseatHandoffOpen,
      fogCoords,
      auraHexes,
      dangerZone.allCoords
    );
    renderer.updateOverlayOnly(viewState, overlay);
  }, [viewMode, titleOpen, launcherOpen, hotseatHandoffOpen, hoveredCoord, cursorCoord, uiState, dangerZoneActive, viewState, vision, fogCoords, auraHexes, dangerZone]);

  useEffect(() => {
    saveUserPreferences({
      bgmVolume,
      sfxVolume,
      audioMuted,
      qualityPreset,
      combatCutaway: combatCutawayEnabled,
      battleCameraMode,
      battleAnimationMode,
      difficulty
    });
  }, [
    bgmVolume,
    sfxVolume,
    audioMuted,
    qualityPreset,
    combatCutawayEnabled,
    battleCameraMode,
    battleAnimationMode,
    difficulty
  ]);

  useEffect(() => {
    if (titleOpen) {
      setSavedSession(loadMatchSession());
      return;
    }
    if (viewMode !== 'match' || !hasStartedMatch) {
      return;
    }
    if (matchState.winner !== null) {
      clearMatchSession();
      setSavedSession(null);
      return;
    }
    if (isAiTurn) {
      return;
    }
    // 180ms 防抖异步落盘，避免每次点击指令都在主线程同步 JSON.stringify 阻塞动画帧
    const timer = window.setTimeout(() => {
      const spec = BUILTIN_MAPS.find((m) => m.id === matchState.mapId);
      saveMatchSession({
        mapId: matchState.mapId,
        mapName: spec?.name ?? matchState.mapId,
        missionCode: matchState.campaign?.code ?? spec?.campaign?.code,
        mode: matchState.mode,
        opponentMode,
        selectedCos,
        state: matchState
      });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [viewMode, hasStartedMatch, titleOpen, isAiTurn, matchState, opponentMode, selectedCos]);

  useEffect(() => {
    const sig = `${matchState.day}:${matchState.activePlayer}`;
    if (sig === hotseatTurnSigRef.current) {
      return;
    }
    hotseatTurnSigRef.current = sig;
    if (
      viewMode === 'match' &&
      !titleOpen &&
      !launcherOpen &&
      opponentMode === 'hotseat' &&
      isEffectiveFogActive(matchState) &&
      matchState.winner === null
    ) {
      setHotseatHandoffOpen(true);
    }
  }, [
    viewMode,
    titleOpen,
    launcherOpen,
    opponentMode,
    matchState.day,
    matchState.activePlayer,
    matchState.winner,
    matchState.fogEnabled,
    matchState.weather
  ]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) {
      return;
    }
    if (isAiTurn) {
      lastFocusKeyRef.current = '';
      if (autoFocusLatched) {
        setAutoFocusLatched(false);
      }
      return;
    }
    const eligible =
      viewMode === 'match' &&
      !launcherOpen &&
      autoFocusEnabled &&
      isNarrowTacticalViewport(viewportSize.width, viewportSize.height) &&
      zoom === 1;
    if (!eligible) {
      lastFocusKeyRef.current = '';
      renderer.setTacticalAutoFocus(null);
      if (autoFocusLatched) {
        setAutoFocusLatched(false);
      }
      return;
    }

    if (uiState.mode !== 'idle') {
      if (!autoFocusLatched) {
        setAutoFocusLatched(true);
      }
      const key = buildTacticalFocusKey(uiState);
      if (key !== lastFocusKeyRef.current) {
        lastFocusKeyRef.current = key;
        const aspect = viewportSize.width / Math.max(1, viewportSize.height);
        const d1x = computeCameraDistance(
          matchState.width,
          matchState.height,
          aspect,
          pitchDeg,
          1,
          true
        );
        const target = computeTacticalFocusTarget(
          matchState,
          uiState,
          viewportSize.width,
          viewportSize.height,
          pitchDeg,
          d1x
        );
        if (target) {
          renderer.setTacticalAutoFocus(target);
        }
      }
      return;
    }

    lastFocusKeyRef.current = '';
    if (!autoFocusLatched || matchState.winner !== null || !hasRemainingPlayerActions(matchState)) {
      if (autoFocusLatched) {
        setAutoFocusLatched(false);
      }
      renderer.setTacticalAutoFocus(null);
    }
  }, [
    viewMode,
    launcherOpen,
    isAiTurn,
    autoFocusEnabled,
    autoFocusLatched,
    viewportSize.width,
    viewportSize.height,
    zoom,
    pitchDeg,
    matchState,
    uiState
  ]);

  useEffect(() => {
    return () => {
      aiWorkerRef.current?.dispose();
      aiWorkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!isAiTurn) {
      aiStepCountRef.current = 0;
      nextAiStepDelayRef.current = aiSpeed > 1 ? 260 : 900;
      return;
    }
    if (isTurnBannerPaused) {
      return;
    }

    let cancelled = false;
    const delay = nextAiStepDelayRef.current;
    const timer = window.setTimeout(() => {
      const cur = latestRef.current;
      if (cancelled || !cur.isAiTurn || cur.matchState.winner !== null) {
        return;
      }
      if (aiStepCountRef.current >= 128) {
        setMatchState(applyCommand(cur.matchState, { type: 'EndTurn' }).state);
        return;
      }
      aiStepCountRef.current += 1;

      const snapshotState = cur.matchState;
      const snapshotPlayer = snapshotState.activePlayer;
      const snapshotDifficulty = cur.difficulty;

      void getAiWorker()
        .computeNextCommand(snapshotState, snapshotPlayer, snapshotDifficulty)
        .then(({ command: cmd }) => {
          const live = latestRef.current;
          if (
            cancelled ||
            !live.isAiTurn ||
            live.matchState !== snapshotState ||
            live.matchState.winner !== null
          ) {
            return;
          }
          let nextState: GameState;
          let nextEvents: readonly DomainEvent[];
          try {
            const applied = applyCommand(snapshotState, cmd);
            matchCommandsRef.current.push(cmd);
            nextState = applied.state;
            nextEvents = applied.events;
          } catch {
            matchCommandsRef.current.push({ type: 'EndTurn' });
            setMatchState(applyCommand(snapshotState, { type: 'EndTurn' }).state);
            return;
          }

          const isFast = live.aiSpeed > 1;
          const focusCoord =
            cmd.type === 'Build'
              ? cmd.pos
              : cmd.type === 'DeployCo'
                ? nextState.units.find((u) => u.isCoVehicle === cmd.coId && u.owner === snapshotPlayer)?.pos ?? null
                : 'target' in cmd
                  ? cmd.target
                  : 'dropPos' in cmd
                    ? cmd.dropPos
                    : 'path' in cmd && cmd.path.length > 0
                      ? cmd.path[cmd.path.length - 1]!
                      : null;
          const trappedPlayer = nextEvents.some((e) => e.type === 'UnitTrapped' && e.owner === 0);
          const isVisibleToViewer =
            !live.vision.fogActive ||
            trappedPlayer ||
            (focusCoord !== null && live.vision.visibleTileKeys.has(coordKey(focusCoord)));

          let aiBattleOpt: BattleTimelineOptions | undefined;
          if (isVisibleToViewer && cmd.type === 'Attack') {
            const aiAtkUnit = snapshotState.units.find((u) => u.id === cmd.unitId);
            const aiEndPos =
              cmd.path.length > 0 ? cmd.path[cmd.path.length - 1]! : aiAtkUnit?.pos ?? cmd.target;
            const aiIndirect =
              Math.abs(aiEndPos.x - cmd.target.x) + Math.abs(aiEndPos.y - cmd.target.y) > 1 ||
              Boolean(aiAtkUnit && UNIT_DEFS[aiAtkUnit.type].isIndirect);
            aiBattleOpt = {
              enableTheater: shouldOpenBattleTheater(battleAnimationModeRef.current, false, isFast),
              enableDive: false,
              isIndirect: aiIndirect
            };
          }
          const aiTimeline = isVisibleToViewer
            ? startBattleStaging(snapshotState, nextState, cmd, nextEvents, isFast, aiBattleOpt)
            : null;
          const aiMoveMs =
            aiTimeline?.moveDurationMs ??
            ('path' in cmd && cmd.path.length >= 2
              ? Math.round(computeMoveHopDurationSec(cmd.path.length) * 1000)
              : 0);
          nextAiStepDelayRef.current =
            cmd.type === 'ActivatePower'
              ? isFast
                ? 650
                : 1750
              : aiTimeline
                ? aiTimeline.totalMs + (isFast ? 140 : 320)
                : Math.max(isFast ? 240 : 720, aiMoveMs + (isFast ? 140 : 420));

          if (isVisibleToViewer) {
            const logicalAiFocus = getLogicalLandscapeSize(window.innerWidth, window.innerHeight);
            const focus = computeAiCommandFocus(
              snapshotState,
              cmd,
              logicalAiFocus.width,
              logicalAiFocus.height
            );
            if (focus) {
              rendererRef.current?.focusWorldPoint(focus.panX, focus.panZ, focus.zoomFactor);
            }
          }
          const movedEv = nextEvents.find((e) => e.type === 'UnitMoved');
          if (movedEv && movedEv.type === 'UnitMoved' && movedEv.path.length >= 2) {
            if (isVisibleToViewer) {
              rendererRef.current?.recordUnitMovePath(
                movedEv.unitId,
                movedEv.path,
                (BATTLE_MOVE_STEP_MS * (isFast ? 0.45 : 1)) / 1000
              );
            } else {
              rendererRef.current?.updateUnitOrientationSilent(movedEv.unitId, movedEv.path);
            }
          }
          if (aiTimeline) {
            lastActionAnimUntilRef.current = performance.now() + aiTimeline.totalMs;
          }
          setUiState(initialUiSelectionState());
          setHoveredCoord(null);
          setCursorCoord(isVisibleToViewer ? focusCoord : null);
          setMatchState(nextState);
          if (isVisibleToViewer) {
            playCommandAudio(snapshotState, nextState, cmd, nextEvents, aiTimeline);
          }
          triggerPresentationEvents(nextEvents, isFast, aiTimeline);
          if (
            isVisibleToViewer &&
            cmd.type === 'Attack' &&
            nextEvents.some(
              (e) => e.type === 'UnitAttacked' || e.type === 'BossDamaged' || e.type === 'PipeSeamDamaged'
            )
          ) {
            triggerAttackPaperFx(
              snapshotState,
              nextState,
              cmd.unitId,
              cmd.path,
              cmd.target,
              nextEvents,
              live.aiSpeed > 1,
              aiTimeline
            );
          }
        })
        .catch(() => {
          if (!cancelled && latestRef.current.matchState === snapshotState && latestRef.current.matchState.winner === null) {
            setMatchState(applyCommand(snapshotState, { type: 'EndTurn' }).state);
          }
        });
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isAiTurn, isTurnBannerPaused, matchState, aiSpeed, difficulty]);

  useEffect(() => {
    rendererRef.current?.setTurnPaused(isTurnBannerPaused);
    if (isTurnBannerPaused || isAiTurn) {
      latestRef.current.hoveredCoord = null;
      setHoveredCoord(null);
    }
    if (!isTurnBannerPaused) {
      return;
    }
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) {
        return;
      }
      if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar' || ev.key === 'Escape') {
        ev.preventDefault();
        dismissTurnBanner();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isTurnBannerPaused, isAiTurn]);

  useEffect(() => {
    if (!battleDiveActive && !combatCutawayEvent?.theaterActive) {
      return;
    }
    const onSkipDiveKey = (ev: KeyboardEvent): void => {
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) {
        return;
      }
      if (ev.key === ' ' || ev.key === 'Spacebar' || ev.key === 'Escape') {
        ev.preventDefault();
        dismissCombatCutaway();
      }
    };
    window.addEventListener('keydown', onSkipDiveKey);
    return () => window.removeEventListener('keydown', onSkipDiveKey);
  }, [battleDiveActive, combatCutawayEvent?.theaterActive]);

  useEffect(() => {
    if (
      viewMode !== 'match' ||
      titleOpen ||
      launcherOpen ||
      storyModalOpen ||
      hotseatHandoffOpen ||
      matchState.winner !== null
    ) {
      if (titleOpen || launcherOpen || matchState.winner !== null) {
        dismissTurnBanner();
      }
      return;
    }
    if (
      opponentMode === 'hotseat' &&
      isEffectiveFogActive(matchState) &&
      hotseatTurnSigRef.current !== `${matchState.day}:${matchState.activePlayer}`
    ) {
      return;
    }
    const activeP = matchState.players[matchState.activePlayer];
    if (!activeP) {
      return;
    }
    const sig = `${matchState.mapId}:${matchState.day}:${matchState.activePlayer}:${activeP.tagPhase}`;
    if (sig === prevTurnSigRef.current) {
      return;
    }
    const isFirstTurnMount = prevTurnSigRef.current === '';
    prevTurnSigRef.current = sig;
    readyCycleIndexRef.current = 0;

    if (activeP.tagPhase === 'turn2') {
      dismissTurnBanner();
      return;
    }
    if (isFirstTurnMount && readAutostart()) {
      if (!isAiTurn) {
        focusNextPlayerTarget(matchState, null, false);
      }
      return;
    }

    soundBankRef.current?.play('turn_start');
    if (!isAiTurn || aiSpeed === 1) {
      soundBankRef.current?.play('paper_flap');
    }

    if (turnBannerTimerRef.current !== null) {
      window.clearTimeout(turnBannerTimerRef.current);
    }
    if (turnRefocusTimerRef.current !== null) {
      window.clearTimeout(turnRefocusTimerRef.current);
    }
    const curLoc = getLocale();
    const holdTurnBanner =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).has('hold_turn_banner');
    const durationMs = holdTurnBanner
      ? 25000
      : isAiTurn && aiSpeed > 1
        ? 1200
        : isFirstTurnMount
          ? 2450
          : 2250;
    const mapSpecObj =
      BUILTIN_MAPS.find((m) => m.id === matchState.mapId) ??
      PUZZLE_MAPS.find((m) => m.id === matchState.mapId);
    const missionTitle = localizeMapName(
      matchState.mapId,
      mapSpecObj?.name ?? matchState.mapId,
      curLoc
    );

    // 阶段 1：镜头平滑拉远至整张立体书全局
    rendererRef.current?.beginOverviewPullback({
      zoomFactor: 0.84,
      pitchDeg: 58,
      rate: isAiTurn && aiSpeed > 1 ? 7.5 : 4.8
    });
    pendingTurnRefocusStateRef.current = matchState;

    // 阶段 2：全屏标识动效展开
    setTurnBanner({
      id: turnBannerSeqRef.current++,
      kind: isFirstTurnMount ? 'match_start' : 'turn_start',
      day: matchState.day,
      faction: activeP.faction,
      factionName: localizeFactionName(activeP.faction, curLoc),
      missionTitle,
      primaryCo: activeP.primaryCo,
      coName: localizeCoInfo(activeP.primaryCo, curLoc).name,
      isAi: isAiTurn,
      isTagExtraTurn: false,
      durationMs
    });

    // 阶段 3：横幅收束前重新平滑推近聚焦至行动单位
    const refocusAtMs = Math.round(durationMs * 0.64);
    turnRefocusTimerRef.current = window.setTimeout(() => {
      turnRefocusTimerRef.current = null;
      const snap = pendingTurnRefocusStateRef.current;
      pendingTurnRefocusStateRef.current = null;
      if (snap) {
        refocusTurnActiveUnit(snap);
      }
    }, refocusAtMs);

    turnBannerTimerRef.current = window.setTimeout(() => {
      turnBannerTimerRef.current = null;
      setTurnBanner(null);
    }, durationMs);
  }, [
    viewMode,
    titleOpen,
    launcherOpen,
    storyModalOpen,
    hotseatHandoffOpen,
    isAiTurn,
    aiSpeed,
    opponentMode,
    matchState
  ]);

  useEffect(() => {
    if (
      viewMode !== 'match' ||
      titleOpen ||
      launcherOpen ||
      storyModalOpen ||
      hotseatHandoffOpen ||
      drawerOpen ||
      isTurnBannerPaused ||
      cutInBanner !== null ||
      isAiTurn ||
      !autoEndTurn ||
      matchState.winner !== null ||
      uiState.mode !== 'idle'
    ) {
      setAutoEndingSoon(false);
      return;
    }
    if (hasRemainingPlayerActions(matchState)) {
      setAutoEndingSoon(false);
      return;
    }
    const playerHasActed =
      actedThisTurn || Boolean(matchState.players[matchState.activePlayer]?.hasActedThisTurn);
    const hasAnyPowerReady =
      canActivatePowerNow(matchState, 'tag') ||
      canActivatePowerNow(matchState, 'scop') ||
      canActivatePowerNow(matchState, 'cop');
    if (!playerHasActed && hasAnyPowerReady) {
      setAutoEndingSoon(false);
      return;
    }

    setAutoEndingSoon(true);
    const animWaitMs = Math.max(0, Math.ceil(lastActionAnimUntilRef.current - performance.now()));
    const delayMs = Math.max(playerHasActed ? 480 : 850, animWaitMs + 180);
    const timer = window.setTimeout(() => {
      const cur = latestRef.current;
      setAutoEndingSoon(false);
      if (
        cur.viewMode !== 'match' ||
        cur.titleOpen ||
        cur.launcherOpen ||
        cur.storyModalOpen ||
        cur.hotseatHandoffOpen ||
        cur.drawerOpen ||
        cur.isTurnBannerPaused ||
        cur.cutInBanner !== null ||
        cur.isAiTurn ||
        cur.matchState.winner !== null ||
        cur.uiState.mode !== 'idle' ||
        hasRemainingPlayerActions(cur.matchState)
      ) {
        return;
      }
      setEndTurnConfirm(false);
      setActedThisTurn(false);
      setAutoFocusLatched(false);
      lastFocusKeyRef.current = '';
      setUiState(initialUiSelectionState());
      const res = applyCommand(cur.matchState, { type: 'EndTurn' });
      matchCommandsRef.current.push({ type: 'EndTurn' });
      setMatchState(res.state);
      playCommandAudio(cur.matchState, res.state, { type: 'EndTurn' }, res.events);
      triggerPresentationEvents(res.events, false);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    viewMode,
    titleOpen,
    launcherOpen,
    storyModalOpen,
    hotseatHandoffOpen,
    drawerOpen,
    isTurnBannerPaused,
    cutInBanner,
    isAiTurn,
    autoEndTurn,
    actedThisTurn,
    matchState,
    uiState.mode
  ]);

  useEffect(() => {
    if (
      viewMode !== 'match' ||
      titleOpen ||
      launcherOpen ||
      storyModalOpen ||
      isTurnBannerPaused ||
      matchState.winner !== null
    ) {
      return;
    }
    const hints = matchState.campaign?.hints;
    if (!hints || hints.length === 0 || activeHint !== null) {
      return;
    }
    for (const hint of hints) {
      if (seenHintIdsRef.current.has(hint.id)) {
        continue;
      }
      const matched =
        (hint.trigger === 'match_start' && matchState.activePlayer === 0) ||
        (hint.trigger === 'unit_selected' && uiState.mode === 'unit_selected') ||
        (hint.trigger === 'day_2' && matchState.day === 2 && matchState.activePlayer === 0) ||
        (hint.trigger === 'day_3' && matchState.day === 3 && matchState.activePlayer === 0);
      if (matched) {
        seenHintIdsRef.current.add(hint.id);
        setActiveHint(hint);
        setHintDismissed(false);
        break;
      }
    }
  }, [
    viewMode,
    titleOpen,
    launcherOpen,
    storyModalOpen,
    isTurnBannerPaused,
    matchState.winner,
    matchState.day,
    matchState.activePlayer,
    matchState.campaign,
    uiState.mode,
    activeHint
  ]);

  useEffect(() => {
    if (
      viewMode !== 'match' ||
      titleOpen ||
      launcherOpen ||
      storyStage === null ||
      storyReplayQueue !== null
    ) {
      return;
    }
    const lines =
      storyStage === 'intro' ? matchState.campaign?.introScript : matchState.campaign?.outroScript;
    const line = lines?.[storyLineIndex];
    if (line?.focusCoord) {
      const target = { x: line.focusCoord[0], y: line.focusCoord[1] };
      setCursorCoord(target);
      const w = hexToWorld(target.x, target.y, matchState.width, matchState.height);
      rendererRef.current?.focusWorldPoint(w.wx, w.wz, null, 0.45);
    }
  }, [
    viewMode,
    titleOpen,
    launcherOpen,
    storyStage,
    storyLineIndex,
    storyReplayQueue,
    matchState.campaign,
    matchState.width,
    matchState.height
  ]);

  const activeProfileSlot = useMemo(
    () => saveSlots.find((s) => s.slotId === activeSlotId) ?? saveSlots[0]!,
    [saveSlots, activeSlotId]
  );

  const showAchievementToast = useCallback((id: AchievementId): void => {
    setAchievementToastId(id);
    if (achievementToastTimerRef.current !== null) {
      window.clearTimeout(achievementToastTimerRef.current);
    }
    achievementToastTimerRef.current = window.setTimeout(() => {
      achievementToastTimerRef.current = null;
      setAchievementToastId(null);
    }, 4200);
  }, []);

  const syncActiveSlotAndEvaluateAchievements = useCallback(
    (
      patch?: Partial<ProfileSlotData>,
      extra?: {
        readonly latestMatch?: Parameters<typeof evaluateNewAchievements>[0]['latestMatch'];
        readonly recentAction?: Parameters<typeof evaluateNewAchievements>[0]['recentAction'];
      }
    ): void => {
      const slotId = getActiveSaveSlotId();
      const base = loadSaveSlot(slotId);
      const merged: ProfileSlotData = {
        ...base,
        campaignProgress: patch?.campaignProgress ?? loadCampaignProgress(),
        puzzleProgress: patch?.puzzleProgress ?? loadPuzzleProgress(),
        seenInterludes: patch?.seenInterludes ?? loadSeenInterludes(),
        interludeChoices: patch?.interludeChoices ?? loadInterludeChoices(),
        skirmishWonMapIds: patch?.skirmishWonMapIds ?? base.skirmishWonMapIds,
        customRulesWonCount: patch?.customRulesWonCount ?? base.customRulesWonCount,
        archiveOpened: patch?.archiveOpened ?? base.archiveOpened,
        replayWatched: patch?.replayWatched ?? base.replayWatched,
        polaroidExported: patch?.polaroidExported ?? base.polaroidExported
      };
      const newlyUnlocked = evaluateNewAchievements(
        {
          campaignProgress: merged.campaignProgress,
          solvedPuzzleIds: Object.keys(merged.puzzleProgress),
          skirmishWonMapIds: merged.skirmishWonMapIds,
          customRulesWonCount: merged.customRulesWonCount,
          seenInterludeCount: merged.seenInterludes.length,
          archiveOpened: merged.archiveOpened,
          replayWatched: merged.replayWatched,
          polaroidExported: merged.polaroidExported,
          latestMatch: extra?.latestMatch,
          recentAction: extra?.recentAction
        },
        merged.achievements
      );
      const nextSlot: ProfileSlotData =
        newlyUnlocked.length > 0
          ? { ...merged, achievements: [...merged.achievements, ...newlyUnlocked] }
          : merged;
      saveSlotData(nextSlot, undefined, false);
      setSaveSlots(loadAllSaveSlots());
      if (newlyUnlocked.length > 0) {
        for (const achId of newlyUnlocked) {
          notifyPlatformAchievementUnlocked(achId);
        }
        soundBankRef.current?.play('ui_stamp');
        gamepadRef.current?.rumble('stamp');
        showAchievementToast(newlyUnlocked[0]!);
      }
    },
    [showAchievementToast]
  );

  const handleSwitchSaveSlot = (nextSlotId: SaveSlotId): void => {
    soundBankRef.current?.play('paper_flap');
    const loaded = switchActiveSaveSlot(nextSlotId);
    setActiveSlotId(nextSlotId);
    setCampaignProgress(loaded.campaignProgress);
    setPuzzleProgress(loaded.puzzleProgress);
    setSeenInterludes(loaded.seenInterludes);
    setInterludeChoices(loaded.interludeChoices);
    setSaveSlots(loadAllSaveSlots());
  };

  const handleResetSaveSlot = (targetSlotId: SaveSlotId): void => {
    soundBankRef.current?.play('washi_tear');
    const cleared = resetSaveSlot(targetSlotId);
    setSaveSlots(loadAllSaveSlots());
    if (targetSlotId === activeSlotId) {
      setCampaignProgress(cleared.campaignProgress);
      setPuzzleProgress(cleared.puzzleProgress);
      setSeenInterludes(cleared.seenInterludes);
      setInterludeChoices(cleared.interludeChoices);
    }
  };

  const handleImportFoldSave = (
    rawJson: string,
    targetSlotId: SaveSlotId
  ): { readonly ok: boolean; readonly error?: string } => {
    const res = importFoldSaveIntoSlot(rawJson, targetSlotId);
    if (!res.ok || !res.slot) {
      return { ok: false, error: res.error };
    }
    soundBankRef.current?.play('ui_stamp');
    setSaveSlots(loadAllSaveSlots());
    if (targetSlotId === activeSlotId) {
      setCampaignProgress(res.slot.campaignProgress);
      setPuzzleProgress(res.slot.puzzleProgress);
      setSeenInterludes(res.slot.seenInterludes);
      setInterludeChoices(res.slot.interludeChoices);
    }
    return { ok: true };
  };

  useEffect(() => {
    const gp = new GamepadController({
      onGlyphChange: (glyph) => setActiveInputGlyph(glyph),
      onRightStickPan: (dxPx, dyPx) => {
        rendererRef.current?.panByPixels(dxPx, dyPx);
      },
      onStepHex: (dirX, dirY) => {
        const cur = latestRef.current;
        if (
          cur.viewMode !== 'match' ||
          cur.titleOpen ||
          cur.launcherOpen ||
          cur.storyModalOpen ||
          cur.hotseatHandoffOpen ||
          cur.isAiTurn
        ) {
          return;
        }
        const state = cur.viewState;
        const base = cur.cursorCoord ?? {
          x: Math.floor(state.width / 2),
          y: Math.floor(state.height / 2)
        };
        const next = snapHexNeighborByVector(
          base,
          dirX,
          dirY,
          state.width,
          state.height,
          cur.yawDeg
        );
        if (next) {
          setCursorCoord(next);
          setHoveredCoord(next);
          const wp = hexToWorld(next.x, next.y, state.width, state.height);
          rendererRef.current?.focusWorldPoint(wp.wx, wp.wz, null);
          soundBankRef.current?.play('ui_tap');
        }
      },
      onAction: (action) => {
        const cur = latestRef.current;
        if (cur.welcomeOpen) {
          if (action === 'confirm' || action === 'pause') {
            enterMenuFromWelcome();
          }
          return;
        }
        if (action === 'cancel') {
          if (cur.codexOpen) {
            setCodexOpen(false);
            return;
          }
          if (cur.drawerOpen) {
            setDrawerOpen(false);
            return;
          }
          setUiState(initialUiSelectionState());
          return;
        }
        if (cur.viewMode !== 'match' || cur.titleOpen || cur.launcherOpen || cur.storyModalOpen) {
          return;
        }
        if (action === 'pause') {
          setDrawerOpen((v) => !v);
          return;
        }
        if (action === 'codex') {
          setCodexOpen((v) => !v);
          return;
        }
        if (action === 'danger_zone') {
          setDangerZoneActive((v) => !v);
          return;
        }
        if (action === 'peek_left') {
          rendererRef.current?.rotateStep(-1);
          return;
        }
        if (action === 'peek_right') {
          rendererRef.current?.rotateStep(1);
          return;
        }
        if (action === 'cycle_next' || action === 'cycle_prev') {
          cycleNextReadyTarget();
          return;
        }
        if (action === 'undo') {
          handleUndoMove();
          return;
        }
        if (action === 'confirm' && !cur.isAiTurn) {
          const coord = cur.cursorCoord ?? {
            x: Math.floor(cur.viewState.width / 2),
            y: Math.floor(cur.viewState.height / 2)
          };
          dispatchInteraction({ type: 'TileClick', coord });
          gp.rumble('tap');
        }
      }
    });
    gamepadRef.current = gp;
    gp.start();
    const onKb = (): void => gp.setActiveGlyph('kbm');
    const onTouch = (): void => gp.setActiveGlyph('touch');
    window.addEventListener('keydown', onKb, { passive: true });
    window.addEventListener('touchstart', onTouch, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKb);
      window.removeEventListener('touchstart', onTouch);
      gp.stop();
      gamepadRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (matchState.winner === null || activeReplay !== null) {
      return;
    }
    const summary = evaluateMatchScore(matchState, 0);
    let nextPuzzleProg: PuzzleProgressMap | undefined;
    if (matchState.winner === 0 && matchState.mode === 'puzzle') {
      nextPuzzleProg = recordPuzzleSolved(matchState.mapId, matchState.day);
      setPuzzleProgress(nextPuzzleProg);
    }
    if (!matchLaunchMetaRef.current.savedReplayDone && matchCommandsRef.current.length > 0) {
      matchLaunchMetaRef.current.savedReplayDone = true;
      const mapEntry =
        BUILTIN_MAPS.find((m) => m.id === matchState.mapId) ??
        PUZZLE_MAPS.find((m) => m.id === matchState.mapId);
      setSavedReplays(
        saveReplayRecord({
          mapId: matchState.mapId,
          mapName: mapEntry?.name ?? matchState.mapId,
          mode: matchState.mode,
          seed: matchLaunchMetaRef.current.seed,
          rules: matchLaunchMetaRef.current.rules,
          selectedCos,
          winner: matchState.winner,
          winReason: matchState.winReason,
          days: matchState.day,
          rank: summary.rank,
          totalScore: summary.totalScore,
          commands: [...matchCommandsRef.current]
        })
      );
    }
    let nextCampaignProg: CampaignProgressMap | undefined;
    if (matchState.winner === 0 && matchState.mode === 'campaign') {
      const prevProgress = loadCampaignProgress();
      const wasArielUnlocked = isCoUnlocked('ariel', prevProgress, false);
      const wasCinderUnlocked = isCoUnlocked('cinder', prevProgress, false);
      nextCampaignProg = recordMissionVictory(matchState.mapId, summary);
      setCampaignProgress(nextCampaignProg);
      if (!wasArielUnlocked && isCoUnlocked('ariel', nextCampaignProg, false)) {
        setJustUnlockedAriel(true);
      }
      if (!wasCinderUnlocked && isCoUnlocked('cinder', nextCampaignProg, false)) {
        setJustUnlockedVillains(true);
      }
      if (shouldShowDemoCompletionModal(matchState.mapId, matchState.winner)) {
        setDemoCompleteOpen(true);
      }
    }
    const baseSlot = loadSaveSlot(getActiveSaveSlotId());
    const isSkirmishWin = matchState.winner === 0 && matchState.mode === 'skirmish';
    const nextSkirmishWins =
      isSkirmishWin && !baseSlot.skirmishWonMapIds.includes(matchState.mapId)
        ? [...baseSlot.skirmishWonMapIds, matchState.mapId]
        : baseSlot.skirmishWonMapIds;
    const hasCustomRules = Boolean(
      matchLaunchMetaRef.current.rules &&
        Object.keys(matchLaunchMetaRef.current.rules).length > 0
    );
    const nextCustomRulesWins =
      isSkirmishWin && hasCustomRules
        ? baseSlot.customRulesWonCount + 1
        : baseSlot.customRulesWonCount;
    const bossAllDestroyed = Boolean(
      matchState.boss && matchState.boss.parts.every((p) => p.hp <= 0)
    );
    syncActiveSlotAndEvaluateAchievements(
      {
        ...(nextCampaignProg ? { campaignProgress: nextCampaignProg } : {}),
        ...(nextPuzzleProg ? { puzzleProgress: nextPuzzleProg } : {}),
        skirmishWonMapIds: nextSkirmishWins,
        customRulesWonCount: nextCustomRulesWins
      },
      {
        latestMatch: {
          winner: matchState.winner,
          winReason: matchState.winReason,
          score: summary,
          unitsLost: matchState.stats[0]?.unitsLost ?? 0,
          bossAllPartsDestroyed: bossAllDestroyed
        }
      }
    );
    if (!endgameHandledRef.current) {
      endgameHandledRef.current = true;
      const p0 = matchState.players[0];
      const friendlyCos: CoId[] = p0
        ? p0.secondaryCo
          ? [p0.primaryCo, p0.secondaryCo]
          : [p0.primaryCo]
        : ['blaze'];
      const speech = pickCoEndgameSpeech(friendlyCos, matchState.winner === 0, getLocale());
      setEndgameSpeech(speech);

      const skipOutroDebug =
        new URLSearchParams(window.location.search).get('e2e_m3a') === 'win';
      if (skipOutroDebug) {
        setEndgameStage('receipt');
      } else {
        const animWaitMs = Math.max(
          0,
          Math.min(2200, Math.ceil(lastActionAnimUntilRef.current - performance.now()))
        );
        clearEndgameTimers();
        const triggerBanner = (): void => {
          rendererRef.current?.beginOverviewPullback({
            zoomFactor: 0.78,
            pitchDeg: 58,
            rate: 3.4
          });
          setEndgameStage('banner');
          endgameBannerTimerRef.current = window.setTimeout(() => {
            endgameBannerTimerRef.current = null;
            const live = latestRef.current.matchState;
            if (
              live.winner === 0 &&
              live.mode === 'campaign' &&
              !outroShownForMatchRef.current &&
              (live.campaign?.outroScript?.length ?? 0) > 0
            ) {
              outroShownForMatchRef.current = true;
              soundBankRef.current?.play('paper_flap');
              setStoryStage('outro');
              setStoryLineIndex(0);
            }
            setEndgameStage('receipt');
          }, 2400);
        };
        if (animWaitMs > 80) {
          endgameBannerTimerRef.current = window.setTimeout(triggerBanner, animWaitMs + 80);
        } else {
          triggerBanner();
        }
      }
    }
  }, [matchState, activeReplay, selectedCos]);

  useEffect(() => {
    if (!activeReplay || !activeReplay.playing) {
      return;
    }
    const maxIdx = activeReplay.timeline.states.length - 1;
    if (activeReplay.stepIndex >= maxIdx) {
      setActiveReplay((prev) => (prev ? { ...prev, playing: false } : null));
      return;
    }
    const intervalMs = Math.max(110, Math.round(560 / activeReplay.speed));
    const timer = window.setTimeout(() => {
      setActiveReplay((prev) => {
        if (!prev || !prev.playing) return prev;
        const nextIdx = Math.min(prev.timeline.states.length - 1, prev.stepIndex + 1);
        const nextState = prev.timeline.states[nextIdx]!;
        setMatchState(nextState);
        return {
          ...prev,
          stepIndex: nextIdx,
          playing: nextIdx < prev.timeline.states.length - 1
        };
      });
    }, intervalMs);
    return () => window.clearTimeout(timer);
  }, [activeReplay]);

  const enterMenuFromWelcome = (): void => {
    if (!latestRef.current.welcomeOpen) {
      return;
    }
    const bank = soundBankRef.current;
    bank?.unlock();
    bgmRef.current?.unlock();
    audioUnlockedRef.current = true;
    setPrologueAudioNeedsUnlock(false);
    setPrologueOpen(false);
    bank?.play('paper_flap');
    bank?.play('ui_stamp');
    setWelcomeOpen(false);
    const logicalWelcome = getLogicalLandscapeSize(window.innerWidth, window.innerHeight);
    const wide = logicalWelcome.width >= 820 && logicalWelcome.height >= 460;
    const renderer = rendererRef.current;
    if (renderer) {
      renderer.exitWelcomeAttractToMenu(wide ? -1.45 : 0, wide ? 0.04 : 0, 1);
    }
    setZoom(1);
  };

  const openPrologueManual = (): void => {
    const bank = soundBankRef.current;
    bank?.unlock();
    bgmRef.current?.unlock();
    audioUnlockedRef.current = true;
    setPrologueAudioNeedsUnlock(false);
    bank?.play('paper_flap');
    setPrologueOpen(true);
  };

  const unlockAudioFromPrologue = (): void => {
    const bank = soundBankRef.current;
    bank?.unlock();
    bgmRef.current?.unlock();
    audioUnlockedRef.current = true;
    setPrologueAudioNeedsUnlock(false);
    bank?.play('ui_tap');
  };

  const closePrologue = (reason: PrologueCloseReason = 'skip'): void => {
    if (reason === 'finish' && latestRef.current.welcomeOpen) {
      enterMenuFromWelcome();
      return;
    }
    if (audioUnlockedRef.current) {
      soundBankRef.current?.play('paper_flap');
    }
    setPrologueOpen(false);
  };

  const deployMissionFromPrologue = (targetMapId: string): void => {
    const bank = soundBankRef.current;
    bank?.unlock();
    bgmRef.current?.unlock();
    audioUnlockedRef.current = true;
    setPrologueAudioNeedsUnlock(false);
    setPrologueOpen(false);
    setArchiveOpen(false);
    rendererRef.current?.setWelcomeAttractMode(false, true);
    startCampaignOrInterlude(targetMapId, selectedCos, 'first_mission');
  };

  const openArchiveFromPrologue = (): void => {
    const bank = soundBankRef.current;
    bank?.unlock();
    bgmRef.current?.unlock();
    audioUnlockedRef.current = true;
    setPrologueAudioNeedsUnlock(false);
    setPrologueOpen(false);
    if (latestRef.current.welcomeOpen) {
      setWelcomeOpen(false);
      const logicalWelcome = getLogicalLandscapeSize(window.innerWidth, window.innerHeight);
      const wide = logicalWelcome.width >= 820 && logicalWelcome.height >= 460;
      rendererRef.current?.exitWelcomeAttractToMenu(wide ? -1.45 : 0, wide ? 0.04 : 0, 1);
      setZoom(1);
    }
    openArchiveModal();
  };

  useEffect(() => {
    if (
      viewMode !== 'match' ||
      !titleOpen ||
      !welcomeOpen ||
      prologueOpen ||
      archiveOpen ||
      launcherOpen ||
      storyStage !== null
    ) {
      return;
    }
    const idleMs = parsePrologueIdleMs(window.location.search);
    if (idleMs <= 0) {
      return;
    }
    let timer: number | null = null;
    let raf1 = 0;
    let raf2 = 0;
    let disposed = false;

    const armTimer = (): void => {
      if (disposed) {
        return;
      }
      if (timer !== null) {
        window.clearTimeout(timer);
      }
      timer = window.setTimeout(() => {
        if (disposed) {
          return;
        }
        setPrologueAudioNeedsUnlock(!audioUnlockedRef.current && !latestRef.current.audioMuted);
        setPrologueOpen(true);
      }, idleMs);
    };

    const onActivity = (): void => {
      armTimer();
    };

    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        if (disposed) {
          return;
        }
        armTimer();
        window.addEventListener('pointerdown', onActivity, { passive: true });
        window.addEventListener('pointermove', onActivity, { passive: true });
        window.addEventListener('touchstart', onActivity, { passive: true });
        window.addEventListener('keydown', onActivity, { passive: true });
        window.addEventListener('wheel', onActivity, { passive: true });
        window.addEventListener('resize', onActivity, { passive: true });
      });
    });

    return () => {
      disposed = true;
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      if (timer !== null) {
        window.clearTimeout(timer);
      }
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('pointermove', onActivity);
      window.removeEventListener('touchstart', onActivity);
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('wheel', onActivity);
      window.removeEventListener('resize', onActivity);
    };
  }, [viewMode, titleOpen, welcomeOpen, prologueOpen, archiveOpen, launcherOpen, storyStage]);

  useEffect(() => {
    if (viewMode !== 'match' || !titleOpen || !welcomeOpen || prologueOpen) {
      return;
    }
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) {
        return;
      }
      if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
        const target = ev.target as HTMLElement | null;
        if (
          target?.closest('[data-testid="title-audio-btn"]') ||
          target?.closest('[data-testid="welcome-prologue-btn"]')
        ) {
          return;
        }
        ev.preventDefault();
        enterMenuFromWelcome();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, titleOpen, welcomeOpen, prologueOpen]);

  const goToTitleScreen = (): void => {
    lastActionAnimUntilRef.current = 0;
    clearPostActionFocusTimer();
    clearPendingTransientTimers();
    dismissTurnBanner();
    dismissCutIn();
    dismissRadioToast();
    seenRadioKeysRef.current.clear();
    setCombatPopups([]);
    dismissCombatCutaway();
    setEndgameStage(null);
    setEndgameSpeech(null);
    endgameHandledRef.current = false;
    setStoryReplayQueue(null);
    setStoryStage(null);
    setArchiveOpen(false);
    setArchiveFocusCoId(null);
    setPrologueOpen(false);
    setDrawerOpen(false);
    setLauncherOpen(false);
    setEndTurnConfirm(false);
    setUiState(initialUiSelectionState());
    setShowcaseOrigin('title');
    setWelcomeOpen(false);
    setTitleOpen(true);
    setViewMode('match');
    soundBankRef.current?.play('ui_tap');
    const renderer = rendererRef.current;
    if (renderer) {
      frameTitleStage(renderer, false);
    }
  };

  const openLauncherFromTitle = (tab: 'campaign' | 'skirmish'): void => {
    soundBankRef.current?.play('ui_tap');
    setLauncherTab(tab);
    setPrologueOpen(false);
    setWelcomeOpen(false);
    setTitleOpen(false);
    if (tab === 'campaign') {
      const frontierId = getNextCampaignFrontierId(
        campaignProgress,
        CAMPAIGN_MAPS.map((m) => m.id)
      );
      const interlude = getInterludeBeforeMap(frontierId);
      if (interlude && shouldAutoPlayInterlude(interlude.id, seenInterludes, hasSkipInterludeParam())) {
        setArchiveOpen(false);
        setLauncherOpen(false);
        setStoryReplayQueue(null);
        setStoryStage(null);
        soundBankRef.current?.play('paper_flap');
        setActiveInterlude({
          spec: interlude,
          pendingMapId: null,
          cos: selectedCos,
          afterAction: 'open_campaign_menu'
        });
        return;
      }
    }
    setLauncherOpen(true);
  };

  const openShowcaseFromTitle = (mode: 'diorama' | 'catalog'): void => {
    soundBankRef.current?.play('ui_tap');
    setShowcaseOrigin('title');
    setPrologueOpen(false);
    setWelcomeOpen(false);
    setTitleOpen(false);
    setLauncherOpen(false);
    setViewMode(mode);
    const renderer = rendererRef.current;
    if (renderer) {
      renderer.setViewMode(mode);
      renderer.resetCamera();
      setZoom(renderer.getZoom());
    }
  };

  const switchMode = (nextMode: SceneViewMode): void => {
    if (nextMode !== 'match' && viewMode === 'match') {
      setShowcaseOrigin(hasStartedMatch ? 'match' : 'title');
    }
    setViewMode(nextMode);
    setCombatPopups([]);
    dismissCombatCutaway();
    setDrawerOpen(false);
    setWelcomeOpen(false);
    setTitleOpen(false);
    setAutoFocusLatched(false);
    lastFocusKeyRef.current = '';
    const renderer = rendererRef.current;
    if (!renderer) {
      return;
    }
    if (nextMode === 'match') {
      renderer.setViewMode('match');
      renderer.setMatchState(
        viewState,
        computeOverlay(
          viewState,
          uiState,
          hoveredCoord,
          cursorCoord,
          vision,
          hotseatHandoffOpen,
          fogCoords,
          auraHexes
        )
      );
      renderer.resetCamera();
    } else {
      setLauncherOpen(false);
      renderer.setViewMode(nextMode);
    }
    setZoom(renderer.getZoom());
  };

  const cycleZoom = (): void => {
    const nextZoom: IntegerZoom = zoom === 1 ? 2 : zoom === 2 ? 3 : 1;
    setZoom(nextZoom);
    setAutoFocusLatched(false);
    lastFocusKeyRef.current = '';
    rendererRef.current?.setZoom(nextZoom);
  };

  const startCampaignOrInterlude = (
    targetMapId: string,
    cos: readonly [CoId, CoId] = selectedCos,
    mode: 'first_mission' | 'victory_next' | 'direct' = 'direct'
  ): void => {
    if (mode === 'victory_next' || (mode === 'first_mission' && targetMapId === 'prologue_0_1')) {
      const interlude = getInterludeBeforeMap(targetMapId);
      if (interlude && shouldAutoPlayInterlude(interlude.id, seenInterludes, hasSkipInterludeParam())) {
        setWelcomeOpen(false);
        setTitleOpen(false);
        setLauncherOpen(false);
        setArchiveOpen(false);
        setPrologueOpen(false);
        setStoryReplayQueue(null);
        setStoryStage(null);
        soundBankRef.current?.play('paper_flap');
        setActiveInterlude({ spec: interlude, pendingMapId: targetMapId, cos });
        return;
      }
    }
    startNewMatch(targetMapId, cos);
  };

  const openCampaignEpilogue = (): void => {
    const epilogue = getInterludeAfterMap('campaign_2_4');
    if (!epilogue) return;
    soundBankRef.current?.play('paper_flap');
    setActiveInterlude({ spec: epilogue, pendingMapId: null, cos: selectedCos });
  };

  const replayInterludeById = (interludeId: string): void => {
    const spec = getInterludeById(interludeId);
    if (!spec) return;
    soundBankRef.current?.play('paper_flap');
    setActiveInterlude({ spec, pendingMapId: null, cos: selectedCos });
  };

  const closeInterlude = (reason: 'finish' | 'skip'): void => {
    if (!activeInterlude) return;
    soundBankRef.current?.play(reason === 'finish' ? 'paper_flap' : 'ui_tap');
    const updated = markInterludeSeen(activeInterlude.spec.id);
    setSeenInterludes(updated);
    const pendingId = activeInterlude.pendingMapId;
    const pendingCos = activeInterlude.cos;
    const afterAction = activeInterlude.afterAction;
    setActiveInterlude(null);
    if (afterAction === 'open_campaign_menu') {
      setLauncherTab('campaign');
      setLauncherOpen(true);
      return;
    }
    if (pendingId) {
      startNewMatch(pendingId, pendingCos);
    }
  };

  const handleInterludeChoice = (interludeId: string, optionId: string): void => {
    const updated = recordInterludeChoice(interludeId, optionId);
    setInterludeChoices(updated);
  };

  const startNewMatch = (targetMapId: string, customCos: readonly [CoId, CoId] | null = selectedCos): void => {
    const base = getBuiltinMap(targetMapId);
    if (
      base.mode === 'campaign' &&
      !isCampaignMapUnlocked(
        targetMapId,
        campaignProgress,
        CAMPAIGN_MAPS.map((m) => m.id),
        forceUnlockAllCos
      )
    ) {
      return;
    }
    setCombatPopups([]);
    dismissCombatCutaway();
    const isLockedCampaign =
      (base.mode === 'campaign' && base.campaign?.lockLoadout !== false) || base.mode === 'puzzle';
    const effectiveOpponentMode: OpponentMode =
      base.mode === 'campaign' || base.mode === 'puzzle' ? 'ai' : opponentMode;
    if (base.mode === 'campaign') {
      setOpponentMode('ai');
      setLauncherTab('campaign');
    } else if (base.mode === 'puzzle') {
      setOpponentMode('ai');
      setLauncherTab('puzzles');
    } else {
      setLauncherTab('skirmish');
    }
    const spec =
      base.mode === 'puzzle'
        ? base
        : buildMapSpecWithPlayerCos(
            base,
            isLockedCampaign ? null : customCos,
            tagEnabled,
            fogEnabled
          );
    aiWorkerRef.current?.cancelPending();
    setActiveReplay(null);
    const launchRules: MatchRulesConfig =
      base.mode === 'skirmish'
        ? { ...skirmishRules, difficulty }
        : base.mode === 'puzzle'
          ? { difficulty: 'standard', fixedZeroLuck: true }
          : { difficulty };
    matchCommandsRef.current = [];
    matchLaunchMetaRef.current = {
      seed: 20261124,
      rules: launchRules,
      savedReplayDone: false
    };
    const fresh = createInitialStateFromMap(spec, 20261124, launchRules);
    hotseatTurnSigRef.current = `${fresh.day}:${fresh.activePlayer}`;
    outroShownForMatchRef.current = false;
    endgameHandledRef.current = false;
    setEndgameStage(null);
    setEndgameSpeech(null);
    clearBattleStaging();
    clearEndgameTimers();
    setJustUnlockedAriel(false);
    setJustUnlockedVillains(false);
    setHotseatHandoffOpen(false);
    setAmbushToastText(null);
    dismissRadioToast();
    seenRadioKeysRef.current.clear();
    seenHintIdsRef.current.clear();
    setActiveHint(null);
    setHintDismissed(false);
    const hasIntro = (fresh.campaign?.introScript?.length ?? 0) > 0;
    setStoryReplayQueue(null);
    setStoryStage(hasIntro ? 'intro' : null);
    setStoryLineIndex(0);
    setMapId(targetMapId);
    setMatchState(fresh);
    setUndoStack([]);
    setDangerZoneActive(false);
    setCodexOpen(false);
    dismissCutIn();
    dismissTurnBanner();
    setUiState(initialUiSelectionState());
    setHoveredCoord(null);
    setCursorCoord(null);
    setEndTurnConfirm(false);
    setActedThisTurn(false);
    setAutoEndingSoon(false);
    setAutoFocusLatched(false);
    lastFocusKeyRef.current = '';
    prevTurnSigRef.current = '';
    readyCycleIndexRef.current = 0;
    soundBankRef.current?.play(hasIntro ? 'paper_flap' : 'ui_stamp');
    setDrawerOpen(false);
    setHasStartedMatch(true);
    setShowcaseOrigin('match');
    setWelcomeOpen(false);
    setTitleOpen(false);
    setLauncherOpen(false);
    setViewMode('match');
    lastActionAnimUntilRef.current = 0;
    clearPostActionFocusTimer();
    clearPendingTransientTimers();
    const renderer = rendererRef.current;
    if (renderer) {
      renderer.setViewMode('match');
      if (
        (fresh.boss !== null || fresh.width >= 22) &&
        !new URLSearchParams(window.location.search).has('zoom')
      ) {
        renderer.setZoom(1);
      }
      setZoom(renderer.getZoom());
      renderer.resetMatchOrientations();
      const freshViewer = effectiveOpponentMode === 'hotseat' ? fresh.activePlayer : 0;
      const freshVision = computeVisionState(fresh, freshViewer);
      const freshView = maskStateForViewer(fresh, freshViewer);
      renderer.setMatchState(
        freshView,
        computeOverlay(freshView, initialUiSelectionState(), null, null, freshVision, false)
      );
      renderer.resetCamera();
    }
    if (!hasIntro) {
      focusNextPlayerTarget(fresh, null, true);
    }
  };

  /**
   * 1 秒极速内存重开（Instant Retry）：
   * 跳过剧情开场白与全屏横幅，直接内存重建初始战局（< 50ms），专为残局与战败快速复盘打造。
   */
  const instantRetryCurrentMatch = (): void => {
    const base = getBuiltinMap(mapId);
    const isLockedCampaign =
      (base.mode === 'campaign' && base.campaign?.lockLoadout !== false) || base.mode === 'puzzle';
    const effectiveOpponentMode: OpponentMode =
      base.mode === 'campaign' || base.mode === 'puzzle' ? 'ai' : opponentMode;
    const spec =
      base.mode === 'puzzle'
        ? base
        : buildMapSpecWithPlayerCos(
            base,
            isLockedCampaign ? null : selectedCos,
            tagEnabled,
            fogEnabled
          );
    aiWorkerRef.current?.cancelPending();
    setActiveReplay(null);
    setCombatPopups([]);
    dismissCombatCutaway();
    const launchRules: MatchRulesConfig =
      base.mode === 'skirmish'
        ? { ...skirmishRules, difficulty }
        : base.mode === 'puzzle'
          ? { difficulty: 'standard', fixedZeroLuck: true }
          : { difficulty };
    matchCommandsRef.current = [];
    matchLaunchMetaRef.current = {
      seed: 20261124,
      rules: launchRules,
      savedReplayDone: false
    };
    const fresh = createInitialStateFromMap(spec, 20261124, launchRules);
    hotseatTurnSigRef.current = `${fresh.day}:${fresh.activePlayer}`;
    outroShownForMatchRef.current = false;
    endgameHandledRef.current = false;
    setEndgameStage(null);
    setEndgameSpeech(null);
    clearBattleStaging();
    clearEndgameTimers();
    setJustUnlockedAriel(false);
    setJustUnlockedVillains(false);
    setHotseatHandoffOpen(false);
    setAmbushToastText(null);
    setMechanicsToast(null);
    dismissRadioToast();
    seenRadioKeysRef.current.clear();
    setStoryReplayQueue(null);
    setStoryStage(null);
    setStoryLineIndex(0);
    setMatchState(fresh);
    setUndoStack([]);
    setDangerZoneActive(false);
    setCodexOpen(false);
    dismissCutIn();
    dismissTurnBanner();
    setUiState(initialUiSelectionState());
    setHoveredCoord(null);
    setCursorCoord(null);
    setEndTurnConfirm(false);
    setActedThisTurn(false);
    setAutoEndingSoon(false);
    setAutoFocusLatched(false);
    lastFocusKeyRef.current = '';
    prevTurnSigRef.current = `${fresh.day}:${fresh.activePlayer}`;
    readyCycleIndexRef.current = 0;
    soundBankRef.current?.play('paper_flap');
    setDrawerOpen(false);
    setLauncherOpen(false);
    setTitleOpen(false);
    lastActionAnimUntilRef.current = 0;
    clearPostActionFocusTimer();
    clearPendingTransientTimers();
    const renderer = rendererRef.current;
    if (renderer) {
      renderer.setViewMode('match');
      renderer.resetMatchOrientations();
      const freshViewer = effectiveOpponentMode === 'hotseat' ? fresh.activePlayer : 0;
      const freshVision = computeVisionState(fresh, freshViewer);
      const freshView = maskStateForViewer(fresh, freshViewer);
      renderer.setMatchState(
        freshView,
        computeOverlay(freshView, initialUiSelectionState(), null, null, freshVision, false)
      );
    }
    focusNextPlayerTarget(fresh, null, true);
  };

  useEffect(() => {
    const onPuzzleRetryKey = (ev: KeyboardEvent): void => {
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key !== 'r' && ev.key !== 'R') return;
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      const cur = latestRef.current;
      if (
        cur.viewMode !== 'match' ||
        cur.titleOpen ||
        cur.launcherOpen ||
        cur.drawerOpen ||
        cur.storyModalOpen ||
        cur.activeInterludeOpen ||
        cur.archiveOpen ||
        cur.codexOpen ||
        cur.prologueOpen ||
        cur.cutInBanner !== null ||
        cur.matchState.mode !== 'puzzle'
      ) {
        return;
      }
      ev.preventDefault();
      instantRetryCurrentMatch();
    };
    window.addEventListener('keydown', onPuzzleRetryKey);
    return () => window.removeEventListener('keydown', onPuzzleRetryKey);
  }, [mapId, selectedCos, tagEnabled, fogEnabled, skirmishRules, difficulty]);

  const resumeSavedMatch = (): void => {
    const latestSaved = loadMatchSession() ?? savedSession;
    if (!latestSaved) return;
    setCombatPopups([]);
    dismissCombatCutaway();
    setUndoStack([]);
    setDangerZoneActive(false);
    setCodexOpen(false);
    setOpponentMode(latestSaved.opponentMode);
    setSelectedCos(latestSaved.selectedCos);
    setLauncherTab(latestSaved.mode === 'campaign' ? 'campaign' : 'skirmish');
    hotseatTurnSigRef.current = `${latestSaved.state.day}:${latestSaved.state.activePlayer}`;
    outroShownForMatchRef.current = false;
    endgameHandledRef.current = false;
    setEndgameStage(null);
    setEndgameSpeech(null);
    clearBattleStaging();
    clearEndgameTimers();
    setJustUnlockedAriel(false);
    setJustUnlockedVillains(false);
    setHotseatHandoffOpen(false);
    setAmbushToastText(null);
    dismissRadioToast();
    setActiveHint(null);
    setHintDismissed(true);
    setStoryReplayQueue(null);
    setStoryStage(null);
    setStoryLineIndex(0);
    setMapId(latestSaved.mapId);
    setMatchState(latestSaved.state);
    dismissCutIn();
    dismissTurnBanner();
    setUiState(initialUiSelectionState());
    setHoveredCoord(null);
    setCursorCoord(null);
    setEndTurnConfirm(false);
    setActedThisTurn(false);
    setAutoEndingSoon(false);
    setAutoFocusLatched(false);
    lastFocusKeyRef.current = '';
    prevTurnSigRef.current = `${latestSaved.state.day}:${latestSaved.state.activePlayer}`;
    readyCycleIndexRef.current = 0;
    soundBankRef.current?.play('ui_stamp');
    setDrawerOpen(false);
    setHasStartedMatch(true);
    setShowcaseOrigin('match');
    setWelcomeOpen(false);
    setTitleOpen(false);
    setLauncherOpen(false);
    setViewMode('match');
    const renderer = rendererRef.current;
    if (renderer) {
      renderer.setViewMode('match');
      if (
        (latestSaved.state.boss !== null || latestSaved.state.width >= 22) &&
        !new URLSearchParams(window.location.search).has('zoom')
      ) {
        renderer.setZoom(1);
      }
      setZoom(renderer.getZoom());
      renderer.resetMatchOrientations();
      const viewer = latestSaved.opponentMode === 'hotseat' ? latestSaved.state.activePlayer : 0;
      const resumedVision = computeVisionState(latestSaved.state, viewer);
      const resumedView = maskStateForViewer(latestSaved.state, viewer);
      renderer.setMatchState(
        resumedView,
        computeOverlay(resumedView, initialUiSelectionState(), null, null, resumedVision, false)
      );
      renderer.resetCamera();
    }
    focusNextPlayerTarget(latestSaved.state, null, true);
  };

  const handleUndoMove = (): void => {
    if (isAiTurn || isTurnBannerPaused || undoStack.length === 0) return;
    const popped = popUndoEntry(undoStack);
    if (!popped.entry) return;
    setUndoStack(popped.rest);
    setMatchState(popped.entry.state);
    matchCommandsRef.current.pop();
    setUiState(initialUiSelectionState());
    setEndTurnConfirm(false);
    setHoveredCoord(null);
    soundBankRef.current?.play('ui_cancel');
  };

  const handleEndTurnClick = (): void => {
    if (matchState.winner !== null || isAiTurn) return;
    const hasActionsLeft = hasRemainingPlayerActions(matchState);
    if (hasActionsLeft && !endTurnConfirm) {
      setEndTurnConfirm(true);
      return;
    }
    dismissTurnBanner();
    setUndoStack([]);
    setEndTurnConfirm(false);
    setAutoEndingSoon(false);
    setActedThisTurn(false);
    setAutoFocusLatched(false);
    lastFocusKeyRef.current = '';
    latestRef.current.hoveredCoord = null;
    setHoveredCoord(null);
    setUiState(initialUiSelectionState());
    const res = applyCommand(matchState, { type: 'EndTurn' });
    matchCommandsRef.current.push({ type: 'EndTurn' });
    setMatchState(res.state);
    playCommandAudio(matchState, res.state, { type: 'EndTurn' }, res.events);
    triggerPresentationEvents(res.events, false);
  };

  const skipAiTurn = (): void => {
    const cur = latestRef.current;
    if (!cur.isAiTurn || cur.matchState.winner !== null) {
      return;
    }
    let next = cur.matchState;
    const aiOwner = next.activePlayer;
    for (let i = 0; i < 128 && next.winner === null && next.activePlayer === aiOwner; i++) {
      let cmd: Command;
      try {
        cmd = pickNextAiCommand(next, next.activePlayer);
        next = applyCommand(next, cmd).state;
        matchCommandsRef.current.push(cmd);
      } catch {
        next = applyCommand(next, { type: 'EndTurn' }).state;
        matchCommandsRef.current.push({ type: 'EndTurn' });
        break;
      }
      if ('path' in cmd) {
        rendererRef.current?.updateUnitOrientationSilent(
          cmd.unitId,
          cmd.path,
          cmd.type === 'Attack' ? cmd.target : undefined
        );
      }
      if (cmd.type === 'EndTurn' && next.activePlayer !== aiOwner) {
        break;
      }
    }
    clearPostActionFocusTimer();
    clearPendingTransientTimers();
    dismissTurnBanner();
    dismissCutIn();
    setUiState(initialUiSelectionState());
    setHoveredCoord(null);
    setCursorCoord(null);
    setActedThisTurn(false);
    setEndTurnConfirm(false);
    setAutoFocusLatched(false);
    lastFocusKeyRef.current = '';
    setMatchState(next);
  };

  const handleMenuAction = (action: UiMenuAction): void => {
    dispatchInteraction({ type: 'MenuAction', action });
  };

  const handleQuickFireConfirm = (): void => {
    dispatchInteraction({ type: 'QuickFireConfirm' });
  };

  const handleDropSelect = (cargoId: string, dropPos: Coord): void => {
    dispatchInteraction({ type: 'DropSelect', cargoId, dropPos });
  };

  const handleBuildSelect = (unitType: UnitTypeId): void => {
    dispatchInteraction({ type: 'BuildSelect', unitType });
  };

  const handleDeployCoSelect = (coId: CoId): void => {
    dispatchInteraction({ type: 'DeployCoSelect', coId });
  };

  const handleSwapCoClick = (): void => {
    dispatchInteraction({ type: 'SwapCoClick' });
  };

  const handleActivatePowerClick = (kind: 'cop' | 'scop' | 'tag'): void => {
    dispatchInteraction({ type: 'ActivatePowerClick', kind });
  };

  const handleSelectLauncherCo = (coId: CoId): void => {
    if (!isCoUnlocked(coId, campaignProgress, forceUnlockAllCos)) {
      return;
    }
    const [pri, sec] = selectedCos;
    if (coPickSlot === 'primary') {
      setSelectedCos(coId === sec ? [sec, pri] : [coId, sec]);
      setCoPickSlot('secondary');
    } else {
      setSelectedCos(coId === pri ? [sec, pri] : [pri, coId]);
      setCoPickSlot('primary');
    }
  };

  const activeStorySpec = storyReplayQueue ? getBuiltinMap(storyReplayQueue.mapId) : null;
  const activeStoryMapSpec = activeStorySpec ?? getBuiltinMap(matchState.mapId);
  const rawActiveStoryCampaign = activeStorySpec?.campaign ?? matchState.campaign;
  const activeStoryCampaign = localizeCampaignSpec(
    activeStoryMapSpec.id,
    rawActiveStoryCampaign,
    locale,
    narrativePack
  );
  const activeStoryMissionName = activeStoryMapSpec.name;
  const activeStoryLines =
    storyStage === 'intro'
      ? activeStoryCampaign?.introScript ?? []
      : storyStage === 'outro'
        ? activeStoryCampaign?.outroScript ?? []
        : [];

  const showStoryTheater =
    viewMode === 'match' &&
    !titleOpen &&
    (!launcherOpen || storyReplayQueue !== null) &&
    storyStage !== null &&
    activeStoryLines.length > 0 &&
    Boolean(activeStoryCampaign);

  const LazyStoryTheaterModal = useLazyModule(showStoryTheater, loadStoryTheaterModal, () =>
    closeStoryTheater()
  );
  const LazyArchiveModal = useLazyModule(archiveOpen, loadArchiveModal, () =>
    closeArchiveModal()
  );
  const LazyPrologueBookModal = useLazyModule(prologueOpen, loadPrologueBookModal, () =>
    closePrologue('skip')
  );
  const LazyInterludeModal = useLazyModule(activeInterlude !== null, loadInterludeModal, () =>
    closeInterlude('skip')
  );
  const LazyTacticalCodexModal = useLazyModule(codexOpen, loadTacticalCodexModal, () =>
    setCodexOpen(false)
  );

  useEffect(() => {
    const t1 = window.setTimeout(() => {
      void preloadLazyModule(loadPrologueBookModal).catch(() => undefined);
    }, 200);
    const t2 = window.setTimeout(() => {
      void preloadLazyModule(loadArchiveModal).catch(() => undefined);
    }, 600);
    const t3 = window.setTimeout(() => {
      void preloadLazyModule(loadStoryTheaterModal).catch(() => undefined);
    }, 1000);
    const t4 = window.setTimeout(() => {
      void preloadLazyModule(loadInterludeModal).catch(() => undefined);
    }, 1400);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, []);

  useEffect(() => {
    const isOpaqueWorldMap =
      launcherOpen && launcherTab === 'campaign' && campaignViewMode === 'map';
    rendererRef.current?.setRenderPaused(
      Boolean(prologueOpen || archiveOpen || activeInterlude !== null || codexOpen || isOpaqueWorldMap)
    );
  }, [prologueOpen, archiveOpen, activeInterlude, codexOpen, launcherOpen, launcherTab, campaignViewMode]);

  const replayCampaignStory = (targetMapId: string, hasClearedOutro: boolean): void => {
    const spec = getBuiltinMap(targetMapId);
    const stages: Array<'intro' | 'outro'> = [];
    if ((spec.campaign?.introScript?.length ?? 0) > 0) {
      stages.push('intro');
    }
    if (hasClearedOutro && (spec.campaign?.outroScript?.length ?? 0) > 0) {
      stages.push('outro');
    }
    if (stages.length === 0) {
      return;
    }
    soundBankRef.current?.play('paper_flap');
    setStoryReplayQueue({ mapId: targetMapId, stages, stageIndex: 0 });
    setStoryStage(stages[0]!);
    setStoryLineIndex(0);
  };
  const openArchiveModal = (focusCoId?: CoId, tab?: ArchiveTab): void => {
    soundBankRef.current?.play('ui_tap');
    setArchiveFocusCoId(focusCoId ?? null);
    setArchiveInitialTab(tab ?? (focusCoId ? 'cos' : null));
    setArchiveOpen(true);
    syncActiveSlotAndEvaluateAchievements({ archiveOpened: true });
  };

  const closeArchiveModal = (): void => {
    soundBankRef.current?.play('ui_tap');
    setArchiveOpen(false);
    setArchiveInitialTab(null);
  };

  const showPolaroidFromRecord = (rec: SavedReplayRecord): void => {
    const curLoc = getLocale();
    const spec = getMissionPolaroidSpec(rec.mapId);
    const dateStr = new Date(rec.savedAt).toISOString().slice(0, 10);
    let artUrl: string | null = spec?.artUrl ?? null;
    if (!artUrl && canvasRef.current) {
      try {
        artUrl = canvasRef.current.toDataURL('image/jpeg', 0.88);
      } catch {
        artUrl = null;
      }
    }
    const locSpec = spec ? localizeMissionPolaroid(spec, curLoc) : null;
    soundBankRef.current?.play('paper_flap');
    setActivePolaroid({
      mapId: rec.mapId,
      mapName: rec.mapName,
      code: spec?.code,
      actLabel: locSpec?.act,
      locationLabel: locSpec?.location,
      caption: locSpec?.caption,
      artUrl,
      featuredCos: spec?.featuredCos ?? rec.selectedCos,
      faction: spec?.faction,
      rank: rec.rank,
      totalScore: rec.totalScore,
      days: rec.days,
      commandsCount: rec.commands.length,
      dateStr,
      isVictory: rec.winner === 0,
      savedToAlbum: Boolean(spec && (rec.winner === 0 || campaignProgress[rec.mapId] || forceUnlockAllCos))
    });
    syncActiveSlotAndEvaluateAchievements({ polaroidExported: true });
  };

  const showPolaroidFromArchive = (spec: MissionPolaroidSpec): void => {
    const curLoc = getLocale();
    const locSpec = localizeMissionPolaroid(spec, curLoc);
    const best = campaignProgress[spec.mapId];
    soundBankRef.current?.play('paper_flap');
    setActivePolaroid({
      mapId: spec.mapId,
      mapName: locSpec.title,
      code: spec.code,
      actLabel: locSpec.act,
      locationLabel: locSpec.location,
      caption: locSpec.caption,
      artUrl: spec.artUrl,
      featuredCos: spec.featuredCos,
      faction: spec.faction,
      rank: best?.bestRank,
      totalScore: best?.bestScore,
      days: best?.bestDays,
      savedToAlbum: true
    });
    syncActiveSlotAndEvaluateAchievements({ polaroidExported: true });
  };

  const closeStoryTheater = (): void => {
    const finishedStage = storyStage;
    const wasReplay = storyReplayQueue !== null;
    soundBankRef.current?.play('ui_tap');
    setStoryReplayQueue(null);
    setStoryStage(null);
    setStoryLineIndex(0);
    if (!wasReplay && finishedStage === 'intro') {
      focusNextPlayerTarget(matchState, null, false);
    }
  };

  const advanceStoryTheater = (): void => {
    if (storyLineIndex + 1 >= activeStoryLines.length) {
      if (
        storyReplayQueue !== null &&
        storyReplayQueue.stageIndex + 1 < storyReplayQueue.stages.length
      ) {
        const nextStageIndex = storyReplayQueue.stageIndex + 1;
        const nextStage = storyReplayQueue.stages[nextStageIndex]!;
        soundBankRef.current?.play('paper_flap');
        setStoryReplayQueue({ ...storyReplayQueue, stageIndex: nextStageIndex });
        setStoryStage(nextStage);
        setStoryLineIndex(0);
        return;
      }
      closeStoryTheater();
      return;
    }
    soundBankRef.current?.play('ui_tap');
    setStoryLineIndex((idx) => idx + 1);
  };

  const handleFocusHintCoord = (coord: Coord): void => {
    setCursorCoord(coord);
    const w = hexToWorld(coord.x, coord.y, matchState.width, matchState.height);
    rendererRef.current?.focusWorldPoint(w.wx, w.wz, null, 0);
  };

  // 防无单位占位检查（确保 getUnitAt 在 UI 回调一致）
  void getUnitAt;

  const hasBossInMatch = matchState.boss !== null;
  const activeTheaterFaction: FactionId | undefined = (() => {
    const id = matchState.mapId;
    if (id === 'campaign_1_1' || id === 'emerald_canopy' || id === 'mist_switchyard') return 'verdant';
    if (id === 'campaign_1_2' || id === 'skyline_airfield' || id === 'wind_plateau' || id === 'cobalt_deltas') return 'azure';
    if (id === 'campaign_1_3' || id === 'campaign_1_4' || id === 'amber_canal' || id === 'acid_basin') return 'amber';
    if (id === 'campaign_2_2' || id === 'campaign_2_3' || id === 'soot_refinery' || id === 'foundry_ring' || id === 'clockwork_pass') return 'soot';
    if (id.startsWith('prologue_') || id === 'campaign_2_1') return 'crimson';
    return matchState.players[0]?.faction;
  })();
  const isCrisisTrack = (() => {
    if (matchState.winner !== null || matchState.puzzle) return false;
    const activeP = matchState.players[matchState.activePlayer];
    if (activeP && activeP.activePower !== 'none') return true;
    const p0Units = matchState.units.filter((u) => u.owner === 0).length;
    const enemyUnits = matchState.units.filter((u) => u.owner !== 0).length;
    return matchState.day >= 4 && p0Units > 0 && p0Units <= 2 && enemyUnits >= p0Units + 2;
  })();
  const isVictoryTrack = matchState.winner === 0;

  useEffect(() => {
    bgmRef.current?.setTrack(
      resolveActiveBgmTrack({
        viewMode,
        titleOpen,
        launcherOpen,
        interludeOpen: activeInterlude !== null,
        mapId: matchState.mapId,
        hasBoss: hasBossInMatch,
        theaterFaction: activeTheaterFaction,
        isCrisis: isCrisisTrack,
        isVictory: isVictoryTrack
      })
    );
  }, [
    viewMode,
    titleOpen,
    launcherOpen,
    activeInterlude,
    matchState.mapId,
    hasBossInMatch,
    activeTheaterFaction,
    isCrisisTrack,
    isVictoryTrack
  ]);

  const toggleAudioMute = (): void => {
    setAudioMuted((prev) => {
      const next = !prev;
      soundBankRef.current?.setMuted(next);
      bgmRef.current?.setMuted(next);
      return next;
    });
  };

  const handleBgmVolumeChange = (nextVol: number): void => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setBgmVolume(clamped);
    bgmRef.current?.setVolumeScale(clamped);
    if (audioMuted && clamped > 0) {
      setAudioMuted(false);
      bgmRef.current?.setMuted(false);
      soundBankRef.current?.setMuted(false);
    }
  };

  const handleSfxVolumeChange = (nextVol: number): void => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setSfxVolume(clamped);
    soundBankRef.current?.setVolume(clamped);
    if (audioMuted && clamped > 0) {
      setAudioMuted(false);
      bgmRef.current?.setMuted(false);
      soundBankRef.current?.setMuted(false);
    }
  };

  const handleQualityPresetChange = (preset: QualityPreset): void => {
    setQualityPreset(preset);
    setMacroPostEnabled(preset !== 'eco');
    rendererRef.current?.setQualityPreset(preset);
  };

  const handleToggleCombatCutaway = (): void => {
    setCombatCutawayEnabled((prev) => {
      const next = !prev;
      if (!next) {
        dismissCombatCutaway();
      }
      return next;
    });
    soundBankRef.current?.play('ui_tap');
  };

  const handleBattleCameraModeChange = (mode: BattleCameraMode): void => {
    setBattleCameraMode(mode);
    if (mode === 'off') {
      rendererRef.current?.endBattleDiveCamera(false);
      setBattleDiveActive(false);
    }
    soundBankRef.current?.play('ui_tap');
  };

  const handleBattleAnimationModeChange = (mode: BattleAnimationMode): void => {
    setBattleAnimationMode(mode);
    soundBankRef.current?.play('ui_tap');
  };

  return (
    <div
      class={`viewport-shell${viewportSize.isPortrait ? ' is-forced-landscape' : ''}${
        combatCutawayEvent !== null ? ' is-combat-strip-open' : ''
      }`}
    >
      <canvas ref={canvasRef} class="stage-canvas" />

      {viewMode === 'turntable' ? null : viewMode !== 'match' ? (
        <header class="hud-top">
          <div class="hud-pill journal-strip">
            <span class="badge">FOLDOUT</span>
            <span>{t('brand.showcaseBanner', undefined, locale)}</span>
          </div>
          <div class="hud-controls journal-tabs">
            <button
              type="button"
              class="touch-btn"
              onClick={() => (showcaseOrigin === 'title' ? goToTitleScreen() : switchMode('match'))}
            >
              {showcaseOrigin === 'title' ? t('title.backHome', undefined, locale) : t('title.backMatch', undefined, locale)}
            </button>
            <button
              type="button"
              class={`touch-btn ${viewMode === 'diorama' ? 'is-active' : ''}`}
              onClick={() => switchMode('diorama')}
            >
              {t('title.diorama', undefined, locale)}
            </button>
            <button
              type="button"
              class={`touch-btn ${viewMode === 'catalog' ? 'is-active' : ''}`}
              onClick={() => switchMode('catalog')}
            >
              {t('title.catalog', undefined, locale)}
            </button>
            <button
              type="button"
              class="touch-btn desktop-only-tab"
              aria-label={locale === 'en-US' ? 'Cycle zoom level' : '切换整数缩放倍率'}
              onClick={cycleZoom}
            >
              {zoom}×
            </button>
            <button
              type="button"
              class={`touch-btn desktop-only-tab ${pitchDeg === 58 ? 'is-active' : ''}`}
              aria-label={locale === 'en-US' ? 'Toggle camera pitch' : '切换视角俯角'}
              onClick={() => rendererRef.current?.togglePitch()}
            >
              {pitchDeg}°
            </button>
            {viewMode === 'diorama' && (
              <button
                type="button"
                data-testid="macro-post-btn"
                class={`touch-btn desktop-only-tab ${macroPostEnabled ? 'is-active' : ''}`}
                aria-label={locale === 'en-US' ? 'Toggle macro depth of field' : '切换微距景深'}
                onClick={() => {
                  const next = !macroPostEnabled;
                  setMacroPostEnabled(next);
                  rendererRef.current?.setMacroPostEnabled(next);
                }}
              >
                {locale === 'en-US' ? 'Macro Lens' : '微距镜头'}
              </button>
            )}
            <span class="hud-divider" />
            <button
              type="button"
              class="touch-btn"
              aria-label={locale === 'en-US' ? 'Peek left 8°' : '左探视 8 度'}
              onClick={() => rendererRef.current?.rotateStep(-1)}
            >
              <StampIcon kind="rotate_left" />
              <span>Q</span>
            </button>
            <span class="yaw-readout">{Math.round(yawDeg)}°</span>
            <button
              type="button"
              class="touch-btn"
              aria-label={locale === 'en-US' ? 'Peek right 8°' : '右探视 8 度'}
              onClick={() => rendererRef.current?.rotateStep(1)}
            >
              <span>E</span>
              <StampIcon kind="rotate_right" />
            </button>
            <button
              type="button"
              class="touch-btn desktop-only-tab"
              aria-label={locale === 'en-US' ? 'Reset camera' : '正放视角'}
              onClick={() => rendererRef.current?.resetCamera()}
            >
              <StampIcon kind="recenter" />
              <span>R</span>
            </button>
          </div>
        </header>
      ) : titleOpen ? (
        <TitleScreen
          welcomeOpen={welcomeOpen}
          completedCampaignCount={Object.keys(campaignProgress).length}
          totalCampaignCount={CAMPAIGN_MAPS.length}
          activeSlotIndex={activeSlotId === 'slot_1' ? 1 : activeSlotId === 'slot_2' ? 2 : 3}
          unlockedAchievementCount={activeProfileSlot.achievements.length}
          savedSession={savedSession}
          audioMuted={audioMuted}
          onEnterFromWelcome={enterMenuFromWelcome}
          onResumeSavedSession={resumeSavedMatch}
          onOpenCampaign={() => openLauncherFromTitle('campaign')}
          onOpenSkirmish={() => openLauncherFromTitle('skirmish')}
          onOpenDiorama={() => openShowcaseFromTitle('diorama')}
          onOpenCatalog={() => openShowcaseFromTitle('catalog')}
          onOpenArchive={() => openArchiveModal()}
          onOpenPrologue={openPrologueManual}
          onOpenProfileSlots={(tab) => {
            soundBankRef.current?.play('ui_tap');
            setProfileModalTab(tab ?? 'slots');
          }}
          onToggleAudioMute={toggleAudioMute}
        />
      ) : endgameStage === 'banner' ||
        endgameStage === 'co_speech' ||
        battleDiveActive ||
        combatCutawayEvent !== null ? null : (
        <MatchHud
          state={viewState}
          uiState={uiState}
          scheme={scheme}
          hoveredCoord={hoveredCoord}
          cursorCoord={cursorCoord}
          yawDeg={Math.round(yawDeg)}
          pitchDeg={pitchDeg}
          zoom={zoom}
          macroPostEnabled={macroPostEnabled}
          drawerOpen={drawerOpen}
          launcherOpen={launcherOpen}
          endTurnConfirm={endTurnConfirm}
          autoEndTurn={autoEndTurn}
          autoEndingSoon={autoEndingSoon}
          autoFocusEnabled={autoFocusEnabled}
          opponentMode={opponentMode}
          activeInputGlyph={activeInputGlyph}
          difficulty={difficulty}
          onSetDifficulty={(next) => {
            soundBankRef.current?.play('ui_tap');
            setDifficulty(next);
          }}
          isAiTurn={isAiTurn}
          aiSpeed={aiSpeed}
          audioMuted={audioMuted}
          bgmVolume={bgmVolume}
          sfxVolume={sfxVolume}
          qualityPreset={qualityPreset}
          combatCutawayEnabled={combatCutawayEnabled}
          onToggleCombatCutaway={handleToggleCombatCutaway}
          battleCameraMode={battleCameraMode}
          onBattleCameraModeChange={handleBattleCameraModeChange}
          battleAnimationMode={battleAnimationMode}
          onBattleAnimationModeChange={handleBattleAnimationModeChange}
          undoCount={undoStack.length}
          undoLabel={undoStack.length > 0 ? undoStack[undoStack.length - 1]!.label : null}
          dangerZoneActive={dangerZoneActive}
          dangerZoneCount={dangerZone.unitCount}
          webglContextLost={webglContextLost}
          onUndo={handleUndoMove}
          onToggleDangerZone={() => {
            soundBankRef.current?.play('ui_tap');
            setDangerZoneActive((v) => !v);
          }}
          onOpenCodex={() => {
            soundBankRef.current?.play('paper_flap');
            setDrawerOpen(false);
            setCodexOpen(true);
          }}
          onBgmVolumeChange={handleBgmVolumeChange}
          onSfxVolumeChange={handleSfxVolumeChange}
          onQualityPresetChange={handleQualityPresetChange}
          onReloadAfterContextLoss={() => window.location.reload()}
          turnBanner={turnBanner}
          turnBannerPaused={isTurnBannerPaused}
          onDismissTurnBanner={dismissTurnBanner}
          combatPopups={combatPopups}
          actionableTargets={actionableTargets}
          onCycleNextReady={() => {
            cycleNextReadyTarget();
          }}
          viewportSize={viewportSize}
          projectGridToScreen={(gx, gy, yLayers) =>
            rendererRef.current?.projectGridToScreen(gx, gy, yLayers) ?? { x: 0, y: 0 }
          }
          subscribeCameraView={subscribeCameraView}
          onRotateStep={(delta) => rendererRef.current?.rotateStep(delta)}
          onRecenter={() => {
            setAutoFocusLatched(false);
            lastFocusKeyRef.current = buildTacticalFocusKey(latestRef.current.uiState);
            rendererRef.current?.resetCamera();
          }}
          onToggleDrawer={() => {
            setEndTurnConfirm(false);
            setDrawerOpen((open) => {
              const next = !open;
              if (next && latestRef.current.uiState.mode === 'action_menu') {
                setUiState(initialUiSelectionState());
              }
              return next;
            });
          }}
          onCycleZoom={cycleZoom}
          onToggleMacroPost={() => {
            const next = !macroPostEnabled;
            setMacroPostEnabled(next);
            rendererRef.current?.setMacroPostEnabled(next);
          }}
          onTogglePitch={() => rendererRef.current?.togglePitch()}
          onToggleAutoEndTurn={() => setAutoEndTurn((v) => !v)}
          onToggleAutoFocus={() => setAutoFocusEnabled((v) => !v)}
          onToggleOpponentMode={() =>
            setOpponentMode((m) => (m === 'ai' ? 'hotseat' : 'ai'))
          }
          onSetOpponentMode={(mode) => setOpponentMode(mode)}
          onToggleAiSpeed={() => setAiSpeed((s) => (s > 1 ? 1 : 2.5))}
          onSkipAiTurn={skipAiTurn}
          onToggleAudioMute={toggleAudioMute}
          onSetScheme={(next) => {
            setScheme(next);
            setUiState(initialUiSelectionState());
            setDrawerOpen(false);
          }}
          onEndTurnClick={handleEndTurnClick}
          onMenuAction={handleMenuAction}
          onQuickFireConfirm={handleQuickFireConfirm}
          onDropSelect={handleDropSelect}
          onBuildSelect={handleBuildSelect}
          onDeployCoSelect={handleDeployCoSelect}
          onSwapCoClick={handleSwapCoClick}
          onActivatePowerClick={handleActivatePowerClick}
          tagEnabled={tagEnabled}
          onToggleTagEnabled={() => setTagEnabled((v) => !v)}
          fogEnabled={fogEnabled}
          onToggleFogEnabled={() => setFogEnabled((v) => !v)}
          hotseatHandoffOpen={hotseatHandoffOpen}
          onRevealHotseatTurn={() => {
            setHotseatHandoffOpen(false);
            focusNextPlayerTarget(matchState, null, false);
          }}
          ambushToastText={ambushToastText}
          mechanicsToast={mechanicsToast}
          onInstantRetry={instantRetryCurrentMatch}
          cutInBanner={cutInBanner}
          onDismissCutIn={dismissCutIn}
          selectedCos={selectedCos}
          coPickSlot={coPickSlot}
          onSetCoPickSlot={setCoPickSlot}
          onSelectLauncherCo={handleSelectLauncherCo}
          launcherTab={launcherTab}
          onSetLauncherTab={setLauncherTab}
          skirmishRules={skirmishRules}
          onChangeSkirmishRules={setSkirmishRules}
          puzzleProgress={puzzleProgress}
          savedReplays={savedReplays}
          onPlayReplay={(record) => {
            try {
              const spec = getBuiltinMap(record.mapId);
              const timeline = buildReplayTimeline(spec, record);
              const firstState = timeline.states[0]!;
              aiWorkerRef.current?.cancelPending();
              setMapId(record.mapId);
              setMatchState(firstState);
              setActiveReplay({
                record,
                timeline,
                stepIndex: 0,
                playing: true,
                speed: 1,
                godView: true
              });
              setHasStartedMatch(true);
              setTitleOpen(false);
              setWelcomeOpen(false);
              setLauncherOpen(false);
              setViewMode('match');
              rendererRef.current?.setViewMode('match');
              rendererRef.current?.resetMatchOrientations();
              rendererRef.current?.resetCamera();
            } catch {
              // 忽略未知旧地图录像
            }
          }}
          onDeleteReplay={(id) => {
            setSavedReplays(deleteReplayRecord(id));
          }}
          onExportPolaroid={(explicitRec) => {
            const summary = evaluateMatchScore(matchState, 0);
            const mapEntry =
              BUILTIN_MAPS.find((m) => m.id === matchState.mapId) ??
              PUZZLE_MAPS.find((m) => m.id === matchState.mapId);
            const rec: SavedReplayRecord = explicitRec ?? {
              id: 'current',
              version: 1,
              savedAt: Date.now(),
              mapId: matchState.mapId,
              mapName: mapEntry?.name ?? matchState.mapId,
              mode: matchState.mode,
              seed: matchLaunchMetaRef.current.seed,
              rules: matchLaunchMetaRef.current.rules,
              selectedCos,
              winner: matchState.winner ?? 0,
              winReason: matchState.winReason,
              days: matchState.day,
              rank: summary.rank,
              totalScore: summary.totalScore,
              commands: [...matchCommandsRef.current]
            };
            showPolaroidFromRecord(rec);
          }}
          activeReplay={
            activeReplay
              ? {
                  record: activeReplay.record,
                  stepIndex: activeReplay.stepIndex,
                  totalSteps: Math.max(0, activeReplay.timeline.states.length - 1),
                  currentDay: activeReplay.timeline.states[activeReplay.stepIndex]?.day ?? 1,
                  availableDays: [...activeReplay.timeline.turnStartIndices.keys()],
                  playing: activeReplay.playing,
                  speed: activeReplay.speed,
                  godView: activeReplay.godView,
                  onTogglePlay: () =>
                    setActiveReplay((prev) => (prev ? { ...prev, playing: !prev.playing } : null)),
                  onStepDelta: (delta) =>
                    setActiveReplay((prev) => {
                      if (!prev) return null;
                      const nextIdx = Math.max(
                        0,
                        Math.min(prev.timeline.states.length - 1, prev.stepIndex + delta)
                      );
                      setMatchState(prev.timeline.states[nextIdx]!);
                      return { ...prev, stepIndex: nextIdx, playing: false };
                    }),
                  onJumpDay: (day) =>
                    setActiveReplay((prev) => {
                      if (!prev) return null;
                      const targetIdx = prev.timeline.turnStartIndices.get(day) ?? 0;
                      setMatchState(prev.timeline.states[targetIdx]!);
                      return { ...prev, stepIndex: targetIdx, playing: false };
                    }),
                  onCycleSpeed: () =>
                    setActiveReplay((prev) => {
                      if (!prev) return null;
                      const order: readonly (0.5 | 1 | 2 | 4)[] = [0.5, 1, 2, 4];
                      const next = order[(order.indexOf(prev.speed) + 1) % order.length] ?? 1;
                      return { ...prev, speed: next };
                    }),
                  onToggleGodView: () =>
                    setActiveReplay((prev) => (prev ? { ...prev, godView: !prev.godView } : null)),
                  onExportPolaroid: () => {
                    showPolaroidFromRecord(activeReplay.record);
                  },
                  onExitReplay: () => {
                    setActiveReplay(null);
                    setLauncherTab('replays');
                    setLauncherOpen(true);
                  }
                }
              : null
          }
          campaignViewMode={campaignViewMode}
          onSetCampaignViewMode={setCampaignViewMode}
          onReplayStory={replayCampaignStory}
          onReplayInterlude={replayInterludeById}
          seenInterludes={seenInterludes}
          onOpenArchive={(focusCoId) => openArchiveModal(focusCoId)}
          campaignProgress={campaignProgress}
          forceUnlockAllCos={forceUnlockAllCos}
          justUnlockedAriel={justUnlockedAriel}
          justUnlockedVillains={justUnlockedVillains}
          storyModalOpen={storyModalOpen}
          mapSpec={
            BUILTIN_MAPS.find((m) => m.id === viewState.mapId) ??
            PUZZLE_MAPS.find((m) => m.id === viewState.mapId) ??
            null
          }
          activeHint={activeHint}
          hintDismissed={hintDismissed}
          onDismissHint={() => {
            setActiveHint(null);
            setHintDismissed(true);
          }}
          onReopenChecklist={() => setHintDismissed(false)}
          onFocusHintCoord={handleFocusHintCoord}
          onStartMatch={(id) =>
            startCampaignOrInterlude(
              id,
              selectedCos,
              id === 'prologue_0_1' ? 'first_mission' : 'direct'
            )
          }
          onAdvanceNextMission={(nextId) =>
            startCampaignOrInterlude(nextId, selectedCos, 'victory_next')
          }
          onOpenEpilogue={openCampaignEpilogue}
          endgameReceiptVisible={endgameStage === null || endgameStage === 'receipt'}
          onOpenEndgameSpeech={() => {
            soundBankRef.current?.play('paper_flap');
            setEndgameStage('co_speech');
          }}
          onRestartMatch={() => startNewMatch(mapId, selectedCos)}
          onOpenLauncher={() => {
            setDrawerOpen(false);
            setTitleOpen(false);
            setStoryReplayQueue(null);
            setStoryStage(null);
            setLauncherOpen(true);
          }}
          hasStartedMatch={hasStartedMatch}
          onCloseLauncher={() => setLauncherOpen(false)}
          onGoHome={goToTitleScreen}
          onSwitchShowcase={switchMode}
          onCancelUi={() => {
            setEndTurnConfirm(false);
            setDrawerOpen(false);
            dispatchInteraction({ type: 'Cancel' });
          }}
        />
      )}

      {viewMode === 'match' &&
        !titleOpen &&
        !launcherOpen &&
        !storyModalOpen &&
        !hotseatHandoffOpen &&
        !cutInBanner &&
        (combatCutawayEvent?.theaterActive ? (
          <BattleTheaterOverlay
            event={combatCutawayEvent}
            onDismiss={dismissCombatCutaway}
          />
        ) : (
          <CombatCutawayOverlay
            event={combatCutawayEvent}
            diveActive={battleDiveActive && Boolean(combatCutawayEvent?.diveActive)}
            onDismiss={dismissCombatCutaway}
          />
        ))}

      {viewMode === 'match' &&
        !titleOpen &&
        !launcherOpen &&
        !storyModalOpen &&
        !hotseatHandoffOpen &&
        !cutInBanner && (
          <BattleRadioToast quip={radioToastQuip} onDismiss={dismissRadioToast} />
        )}

      {showStoryTheater && LazyStoryTheaterModal && storyStage !== null && activeStoryCampaign && (
        <LazyStoryTheaterModal
          stage={storyStage}
          missionCode={activeStoryCampaign.code}
          missionName={activeStoryMissionName}
          actLabel={activeStoryCampaign.actLabel ?? null}
          mapSpec={activeStoryMapSpec}
          replayMode={storyReplayQueue !== null}
          hasNextStage={
            storyReplayQueue !== null &&
            storyReplayQueue.stageIndex + 1 < storyReplayQueue.stages.length
          }
          instantText={instantStoryText}
          lines={activeStoryLines}
          lineIndex={storyLineIndex}
          onNext={advanceStoryTheater}
          onSkip={closeStoryTheater}
        />
      )}

      {viewMode === 'match' &&
        !titleOpen &&
        !launcherOpen &&
        !storyModalOpen &&
        activeReplay === null &&
        matchState.winner !== null &&
        (endgameStage === 'banner' || endgameStage === 'co_speech') && (
          <EndgameCinematicOverlay
            stage={endgameStage}
            state={matchState}
            speech={endgameSpeech}
            onAdvanceFromBanner={() => {
              clearEndgameTimers();
              const live = latestRef.current.matchState;
              if (
                live.winner === 0 &&
                live.mode === 'campaign' &&
                !outroShownForMatchRef.current &&
                (live.campaign?.outroScript?.length ?? 0) > 0
              ) {
                outroShownForMatchRef.current = true;
                soundBankRef.current?.play('paper_flap');
                setStoryStage('outro');
                setStoryLineIndex(0);
              }
              setEndgameStage('receipt');
            }}
            onBackToReceipt={() => {
              soundBankRef.current?.play('ui_tap');
              setEndgameStage('receipt');
            }}
            onAdvanceNextMission={(nextId) =>
              startCampaignOrInterlude(nextId, selectedCos, 'victory_next')
            }
            onOpenEpilogue={openCampaignEpilogue}
            onExportPolaroid={() => {
              const summary = evaluateMatchScore(matchState, 0);
              const mapEntry =
                BUILTIN_MAPS.find((m) => m.id === matchState.mapId) ??
                PUZZLE_MAPS.find((m) => m.id === matchState.mapId);
              const rec: SavedReplayRecord = {
                id: 'current',
                version: 1,
                savedAt: Date.now(),
                mapId: matchState.mapId,
                mapName: mapEntry?.name ?? matchState.mapId,
                mode: matchState.mode,
                seed: matchLaunchMetaRef.current.seed,
                rules: matchLaunchMetaRef.current.rules,
                selectedCos,
                winner: matchState.winner ?? 0,
                winReason: matchState.winReason,
                days: matchState.day,
                rank: summary.rank,
                totalScore: summary.totalScore,
                commands: [...matchCommandsRef.current]
              };
              showPolaroidFromRecord(rec);
            }}
            onStartMatch={(id) =>
              startCampaignOrInterlude(
                id,
                selectedCos,
                id === 'prologue_0_1' ? 'first_mission' : 'direct'
              )
            }
            onRestartMatch={() => startNewMatch(mapId, selectedCos)}
            onInstantRetry={instantRetryCurrentMatch}
            onOpenLauncher={() => {
              setEndgameStage(null);
              setDrawerOpen(false);
              setTitleOpen(false);
              setStoryReplayQueue(null);
              setStoryStage(null);
              setLauncherOpen(true);
            }}
            onGoHome={goToTitleScreen}
          />
        )}

      {activeInterlude && LazyInterludeModal && (
        <LazyInterludeModal
          spec={activeInterlude.spec}
          instantText={instantStoryText}
          exitLabel={
            activeInterlude.afterAction === 'open_campaign_menu'
              ? getLocale() === 'en-US'
                ? 'To Briefing'
                : '进入备战'
              : undefined
          }
          onChoice={handleInterludeChoice}
          onPlayCue={(cue) => {
            soundBankRef.current?.play(cue);
          }}
          onFinish={() => closeInterlude('finish')}
          onSkip={() => closeInterlude('skip')}
        />
      )}

      {codexOpen && LazyTacticalCodexModal && (
        <LazyTacticalCodexModal onClose={() => setCodexOpen(false)} />
      )}

      {archiveOpen && LazyArchiveModal && (
        <LazyArchiveModal
          open={archiveOpen}
          initialCoId={archiveFocusCoId}
          initialTab={archiveInitialTab}
          campaignProgress={campaignProgress}
          forceUnlockAllCos={forceUnlockAllCos}
          seenInterludes={seenInterludes}
          interludeChoices={interludeChoices}
          onReplayInterlude={replayInterludeById}
          onInspectPolaroid={showPolaroidFromArchive}
          onClose={closeArchiveModal}
        />
      )}

      {activePolaroid && (
        <PolaroidLightboxModal
          payload={activePolaroid}
          onOpenAlbum={
            archiveOpen
              ? undefined
              : () => {
                  setActivePolaroid(null);
                  openArchiveModal(undefined, 'polaroids');
                }
          }
          onClose={() => {
            soundBankRef.current?.play('ui_tap');
            setActivePolaroid(null);
          }}
        />
      )}

      {prologueOpen && LazyPrologueBookModal && (
        <LazyPrologueBookModal
          open={prologueOpen}
          audioMuted={audioMuted}
          audioNeedsUnlock={prologueAudioNeedsUnlock}
          onUnlockAudio={unlockAudioFromPrologue}
          onPlayCue={(cue) => {
            if (audioUnlockedRef.current) {
              soundBankRef.current?.play(cue);
            }
          }}
          onClose={closePrologue}
          onDeployMission={deployMissionFromPrologue}
          onOpenArchive={openArchiveFromPrologue}
        />
      )}

      {profileModalTab !== null && (
        <ProfileSlotsModal
          openTab={profileModalTab}
          activeSlotId={activeSlotId}
          slots={saveSlots}
          onSwitchSlot={handleSwitchSaveSlot}
          onResetSlot={handleResetSaveSlot}
          onImportFoldSave={handleImportFoldSave}
          onClose={() => setProfileModalTab(null)}
        />
      )}

      {demoCompleteOpen && (
        <DemoCompleteModal
          activeSlot={activeProfileSlot}
          onPlayDemoSkirmish={() => {
            setDemoCompleteOpen(false);
            setLauncherTab('skirmish');
            setLauncherOpen(true);
          }}
          onClose={() => setDemoCompleteOpen(false)}
        />
      )}

      {achievementToastId && (
        <AchievementToast
          achievementId={achievementToastId}
          onDismiss={() => setAchievementToastId(null)}
        />
      )}

      </div>
  );
}

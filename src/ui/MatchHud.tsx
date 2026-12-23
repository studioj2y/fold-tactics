import { useState } from 'preact/hooks';
import {
  canSwapCoNow,
  canTileBuildNow,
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
  FactionId,
  GameState,
  MapSpec,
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
  localizeCoInfo,
  localizeFactionName,
  localizeMapName,
  localizeTerrainName,
  localizeUnitName,
  localizeWeatherName,
  setLocale,
  t,
  useLocale
} from '../i18n';
import type { QualityPreset } from './userPreferences';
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
  readonly isAiTurn: boolean;
  readonly aiSpeed: 1 | 2.5;
  readonly audioMuted: boolean;
  readonly bgmVolume: number;
  readonly sfxVolume: number;
  readonly qualityPreset: QualityPreset;
  readonly combatCutawayEnabled: boolean;
  readonly onToggleCombatCutaway: () => void;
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
  readonly cutInBanner: CutInBannerPayload | null;
  readonly onDismissCutIn: () => void;
  readonly selectedCos: readonly [CoId, CoId];
  readonly coPickSlot: 'primary' | 'secondary';
  readonly onSetCoPickSlot: (slot: 'primary' | 'secondary') => void;
  readonly onSelectLauncherCo: (coId: CoId) => void;
  readonly launcherTab: 'skirmish' | 'campaign';
  readonly onSetLauncherTab: (tab: 'skirmish' | 'campaign') => void;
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

function renderDefenseStamps(stars: number) {
  return (
    <span class="info-stars" aria-label={`防御 ${stars} 星`}>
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
  opponentMode: OpponentMode
): readonly ActivePowerEffectBadge[] {
  const out: ActivePowerEffectBadge[] = [];
  for (const player of state.players) {
    const pwr = getActivePowerState(state, player.index);
    if (!pwr) {
      continue;
    }
    const coDef = CO_DEFS[pwr.coId];
    const powerName = pwr.level === 'cop' ? coDef.copName : coDef.scopName;
    const baseDesc = pwr.level === 'cop' ? coDef.copDesc : coDef.scopDesc;
    const rollText =
      pwr.coId === 'seven' && pwr.sevenRoll !== null
        ? `（${formatSevenPowerOutcome(pwr.level, pwr.sevenRoll)}）`
        : '';
    const isTag = player.tagPhase !== 'none' && player.tagPartnerCo !== null;
    const tagNote = isTag
      ? ` · 双重轰鸣+${pwr.tagBonusPct}%`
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
          ? '我方'
          : '敌方'
        : player.index === state.activePlayer
          ? '本方'
          : '对方';

    out.push({
      playerIndex: player.index,
      faction: player.faction,
      sideLabel,
      coId: coDef.id,
      coName: coDef.name,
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
  const { state, uiState, scheme, viewportSize, projectGridToScreen } = props;
  const [localChecklistOpen, setLocalChecklistOpen] = useState(false);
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
  const activePowerEffects = collectActivePowerEffects(state, props.opponentMode);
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
    ? evaluateMissionChecklist(state, resolvedMapSpec)
    : [];
  const checklistPillSummary = isCampaignMatch
    ? formatChecklistPillSummary(state, resolvedMapSpec)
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
    (Boolean(props.activeHint) || isCampaignMatch);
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

  return (
    <>
      {/* 屏幕空间置顶模切小标签（可征用建筑、HP 1..9、主将/精英徽标、未行动指示、占领旗、装载箱、油弹告急） */}
      {!props.launcherOpen && !props.storyModalOpen && (
      <div class="projected-layer" aria-hidden="true">
        {!props.isAiTurn &&
          state.winner === null &&
          props.actionableTargets
            .filter((t) => t.kind === 'building')
            .map((t) => {
              const terrain = state.tiles[t.coord.y]?.[t.coord.x]?.terrain ?? 'factory';
              const proj = projectGridToScreen(
                t.coord.x,
                t.coord.y,
                getTerrainSurfaceLayers(terrain) + 9
              );
              return (
                <span
                  key={`bldg-${t.coord.x}-${t.coord.y}`}
                  class={`building-ready-pill ${t.isHqSortie ? 'is-hq' : `faction-border-${activePlayer.faction}`}`}
                  data-testid={`ready-bldg-${t.coord.x}-${t.coord.y}`}
                  style={{
                    transform: `translate3d(${Math.round(proj.x - Math.round(24 * uiScale))}px, ${Math.round(proj.y - Math.round(14 * uiScale))}px, 0)`
                  }}
                >
                  <StampIcon kind="star" className="pip-icon" />
                  <span>
                    {t.isHqSortie
                      ? locale === 'en-US'
                        ? 'Sortie'
                        : '可出击'
                      : locale === 'en-US'
                        ? 'Build'
                        : '可征用'}
                  </span>
                </span>
              );
            })}
        {state.units.map((u) => {
          if (u.loadedInId) return null;
          const pos =
            pendingOverridePos && pendingOverridePos.unitId === u.id ? pendingOverridePos.pos : u.pos;
          const tile = state.tiles[pos.y]?.[pos.x];
          const terrain = tile?.terrain ?? 'plain';
          const def = UNIT_DEFS[u.type];
          const vhp = visualHp(u.hp);

          const bottomRight = projectGridToScreen(pos.x, pos.y, getTerrainSurfaceLayers(terrain) + 2);
          const topCenter = projectGridToScreen(pos.x, pos.y, getUnitBadgeTopLayers(u.type, terrain));

          const showHp = vhp < 10;
          const showFlag = Boolean(
            tile && tile.captureProgress > 0 && tile.owner !== u.owner && def.canCapture
          );
          const lowSupply =
            u.fuel <= def.maxFuel * 0.25 ||
            (def.maxAmmo !== null && u.ammo !== null && u.ammo <= 1);
          const hasCargo = u.cargoIds.length > 0;
          const coId = u.isCoVehicle;
          const isPrimaryCo = Boolean(coId && state.players[u.owner]?.primaryCo === coId);
          const isPowerChargedCo = Boolean(
            coId &&
              u.owner === state.activePlayer &&
              !props.isAiTurn &&
              state.winner === null &&
              ((coId === activePlayer.primaryCo && hasReadyPower) ||
                (coId === activePlayer.secondaryCo && powerAvail.tagReady))
          );
          const isApexElite = !coId && u.type === 'LEV';
          const isActedUnit = u.owner === state.activePlayer && u.acted;
          const showReadyPip =
            u.owner === state.activePlayer &&
            !u.acted &&
            !props.isAiTurn &&
            state.winner === null;

          return (
            <div key={u.id}>
              {showHp && (
                <span
                  class={`unit-hp-badge faction-${state.players[u.owner]?.faction ?? 'crimson'} ${isActedUnit ? 'is-acted' : ''}`}
                  style={{
                    transform: `translate3d(${Math.round(bottomRight.x + 4)}px, ${Math.round(bottomRight.y - 8)}px, 0)`
                  }}
                >
                  {vhp}
                </span>
              )}
              {(coId || isApexElite || showReadyPip || showFlag || lowSupply || hasCargo) && (
                <div
                  class={`unit-top-pips ${isActedUnit && !isPowerChargedCo ? 'is-acted' : ''}`}
                  style={{
                    transform: `translate3d(${Math.round(topCenter.x - 18)}px, ${Math.round(topCenter.y - 18)}px, 0)`
                  }}
                >
                  {showReadyPip && (
                    <span
                      class={`unit-pip is-ready-pip faction-${state.players[u.owner]?.faction ?? 'crimson'}`}
                      data-testid={`ready-unit-${u.id}`}
                    >
                      <i class="ready-pip-dot" />
                    </span>
                  )}
                  {coId && (
                    <span
                      class={`unit-pip is-co-crown ${isPrimaryCo ? 'is-primary-co' : 'is-secondary-co'} ${isPowerChargedCo ? 'is-power-charged' : ''} faction-bg-${state.players[u.owner]?.faction ?? 'crimson'}`}
                      data-testid={isPowerChargedCo ? `co-power-ready-${coId}` : `co-badge-${coId}`}
                    >
                      <StampIcon kind="star" className="pip-icon" />
                      <span>
                        {isPowerChargedCo
                          ? isPrimaryCo
                            ? '主将·满气'
                            : '副将·满气'
                          : isPrimaryCo
                            ? '主将'
                            : '副将'}
                      </span>
                    </span>
                  )}
                  {isApexElite && (
                    <span
                      class={`unit-pip is-elite-crest faction-bg-${state.players[u.owner]?.faction ?? 'crimson'}`}
                      data-testid={`elite-badge-${u.id}`}
                    >
                      <StampIcon kind="attack" className="pip-icon" />
                      <span>精英</span>
                    </span>
                  )}
                  {showFlag && (
                    <span class="unit-capture-pill" data-testid={`unit-capture-pill-${u.id}`}>
                      <span class="unit-capture-pill-row">
                        <StampIcon kind="capture" className="pip-icon" />
                        <span>{tile!.captureProgress}/20</span>
                      </span>
                      <span class="unit-capture-track">
                        <i
                          class="unit-capture-fill"
                          style={{
                            width: `${Math.min(100, (tile!.captureProgress / 20) * 100)}%`
                          }}
                        />
                      </span>
                    </span>
                  )}
                  {hasCargo && (
                    <span class="unit-pip is-cargo">
                      <StampIcon kind="load" className="pip-icon" />
                    </span>
                  )}
                  {lowSupply && (
                    <span class="unit-pip is-warn">
                      <StampIcon kind="warn" className="pip-icon" />
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {state.boss &&
          state.boss.parts.map((part) => {
            const proj = projectGridToScreen(part.headX + 0.5, state.boss!.railRow, 22);
            const shortName = part.id === 'engine' ? '头' : part.id === 'boiler' ? '锅' : '炮';
            return (
              <span
                key={`boss-car-${part.id}`}
                class={`boss-car-hp-badge ${part.hp <= 0 ? 'is-wreck' : ''}`}
                data-testid={`boss-part-hp-${part.id}`}
                style={{
                  transform: `translate3d(${Math.round(proj.x - Math.round(18 * uiScale))}px, ${Math.round(proj.y - Math.round(10 * uiScale))}px, 0)`
                }}
              >
                {part.hp <= 0 ? `${shortName} 毁` : `${shortName} ${part.hp}`}
              </span>
            );
          })}
        {state.boss?.telegraphCenter && (() => {
          const tProj = projectGridToScreen(
            state.boss.telegraphCenter.x,
            state.boss.telegraphCenter.y,
            10
          );
          return (
            <span
              class="boss-telegraph-badge"
              data-testid="boss-telegraph-badge"
              style={{
                transform: `translate3d(${Math.round(tProj.x - Math.round(28 * uiScale))}px, ${Math.round(tProj.y - Math.round(26 * uiScale))}px, 0)`
              }}
            >
              下轮轰炸
            </span>
          );
        })()}
        {props.combatPopups?.map((pop) => {
          const tile = state.tiles[pop.coord.y]?.[pop.coord.x];
          const terrain = tile?.terrain ?? 'plain';
          const proj = projectGridToScreen(
            pop.coord.x,
            pop.coord.y,
            getTerrainSurfaceLayers(terrain) + 11
          );
          return (
            <span
              key={pop.id}
              class={`combat-float-tag is-${pop.tone}`}
              style={{
                left: `${Math.round(proj.x)}px`,
                top: `${Math.round(proj.y)}px`,
                animationDelay: `${pop.delayMs ?? 0}ms`
              }}
            >
              {pop.text}
            </span>
          );
        })}
      </div>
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
          <span class={`badge faction-bg-${activePlayer.faction}`}>{factionName}</span>
          <span class="day-text">Day {state.day}</span>
          <span class="funds-text" data-testid="funds-readout">
            {activePlayer.funds.toLocaleString()}G
          </span>
          {state.campaign && (
            <span class="objective-chip" data-testid="objective-chip">
              {state.campaign.surviveDays
                ? `坚守 ${state.day}/${state.campaign.surviveDays}D`
                : state.campaign.turnLimitDays
                  ? `${state.campaign.code} · 限 ${state.campaign.turnLimitDays}D`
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
              <span class="badge faction-bg-soot boss-bar-title">{boss.name}</span>
              <span class={`boss-part-chip ${engine.hp <= 0 ? 'is-wreck' : ''}`}>
                <span class="boss-verbose-label">车</span>头 {Math.max(0, engine.hp)}
              </span>
              <span class={`boss-part-chip ${boiler.hp <= 0 ? 'is-wreck' : ''}`}>
                <span class="boss-verbose-label">锅</span>炉 {Math.max(0, boiler.hp)}
              </span>
              <span class={`boss-part-chip ${turret.hp <= 0 ? 'is-wreck' : ''}`}>
                <span class="boss-verbose-label">炮</span>塔 {Math.max(0, turret.hp)}
              </span>
              <span class="boss-dist-chip">距站 {distToStation}格</span>
              {turret.hp > 0 && (
                <span class={`boss-warn-chip ${boss.telegraphCenter ? 'is-live' : ''}`}>
                  {boss.telegraphCenter ? '预警锁定' : `装填 ${boss.turretCooldown}D`}
                </span>
              )}
            </div>
          );
        })()}

        <div class="hud-controls journal-tabs match-top-right">
          <button
            type="button"
            class={`touch-btn ${props.yawDeg < 0 ? 'is-active' : ''}`}
            aria-label="左探视 8 度"
            onClick={() => props.onRotateStep(-1)}
          >
            <StampIcon kind="rotate_left" />
            <span>Q</span>
          </button>
          <button
            type="button"
            class={`touch-btn ${props.yawDeg > 0 ? 'is-active' : ''}`}
            aria-label="右探视 8 度"
            onClick={() => props.onRotateStep(1)}
          >
            <span>E</span>
            <StampIcon kind="rotate_right" />
          </button>
          <button
            type="button"
            class="touch-btn desktop-only-tab"
            aria-label="切换缩放"
            onClick={props.onCycleZoom}
          >
            {props.zoom}×
          </button>
          <button
            type="button"
            class={`touch-btn desktop-only-tab ${props.pitchDeg === 58 ? 'is-active' : ''}`}
            aria-label="切换俯角"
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
              title="循环定位下一个尚未行动的单位或可征用建筑 (Tab / N)"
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
            <span class={`badge faction-bg-${activePlayer.faction}`}>{factionName}</span>
            <span class="ai-banner-text">AI 指挥行动中</span>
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
          <div class="settings-drawer journal-index-card" data-testid="settings-drawer">
            <div class="drawer-row">
              <span class="drawer-label">{t('settings.display', undefined, locale)}</span>
              <div class="drawer-seg">
                <button type="button" class="touch-btn" onClick={props.onCycleZoom}>
                  {props.zoom}×
                </button>
                <button
                  type="button"
                  class={`touch-btn ${props.macroPostEnabled ? 'is-active' : ''}`}
                  data-testid="match-macro-btn"
                  onClick={props.onToggleMacroPost}
                >
                  {t('settings.macro', undefined, locale)}
                </button>
                <button
                  type="button"
                  class={`touch-btn ${!props.audioMuted ? 'is-active' : ''}`}
                  data-testid="audio-mute-btn"
                  onClick={props.onToggleAudioMute}
                >
                  {props.audioMuted ? t('title.audioMuted', undefined, locale) : t('title.audioOn', undefined, locale)}
                </button>
              </div>
            </div>
            <div class="drawer-row">
              <span class="drawer-label">{t('settings.quality', undefined, locale)}</span>
              <div class="drawer-seg">
                {(
                  [
                    ['high', t('settings.qualityHigh', undefined, locale)],
                    ['standard', t('settings.qualityStandard', undefined, locale)],
                    ['eco', t('settings.qualityEco', undefined, locale)]
                  ] as const
                ).map(([presetId, label]) => (
                  <button
                    key={presetId}
                    type="button"
                    class={`touch-btn ${props.qualityPreset === presetId ? 'is-active' : ''}`}
                    data-testid={`quality-${presetId}-btn`}
                    onClick={() => props.onQualityPresetChange(presetId)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div class="drawer-row">
              <span class="drawer-label">{t('settings.combatCutaway', undefined, locale)}</span>
              <div class="drawer-seg">
                <button
                  type="button"
                  class={`touch-btn ${props.combatCutawayEnabled ? 'is-active' : ''}`}
                  data-testid="combat-cutaway-toggle-btn"
                  onClick={props.onToggleCombatCutaway}
                >
                  {props.combatCutawayEnabled
                    ? t('settings.cutawayOn', undefined, locale)
                    : t('settings.cutawayOff', undefined, locale)}
                </button>
              </div>
            </div>
            <div class="drawer-row">
              <span class="drawer-label">{t('settings.language', undefined, locale)}</span>
              <div class="drawer-seg">
                <button
                  type="button"
                  class={`touch-btn ${locale === 'zh-CN' ? 'is-active' : ''}`}
                  data-testid="lang-zh-btn"
                  onClick={() => setLocale('zh-CN')}
                >
                  中文
                </button>
                <button
                  type="button"
                  class={`touch-btn ${locale === 'en-US' ? 'is-active' : ''}`}
                  data-testid="lang-en-btn"
                  onClick={() => setLocale('en-US')}
                >
                  English
                </button>
              </div>
            </div>
            <div class="drawer-row drawer-slider-row">
              <span class="drawer-label">{t('settings.bgm', undefined, locale)}</span>
              <div class="drawer-slider-wrap">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(props.bgmVolume * 100)}
                  aria-label={t('settings.bgm', undefined, locale)}
                  data-testid="bgm-volume-slider"
                  onInput={(ev) =>
                    props.onBgmVolumeChange(Number((ev.currentTarget as HTMLInputElement).value) / 100)
                  }
                />
                <span class="drawer-slider-val">{Math.round(props.bgmVolume * 100)}%</span>
              </div>
            </div>
            <div class="drawer-row drawer-slider-row">
              <span class="drawer-label">{t('settings.sfx', undefined, locale)}</span>
              <div class="drawer-slider-wrap">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(props.sfxVolume * 100)}
                  aria-label={t('settings.sfx', undefined, locale)}
                  data-testid="sfx-volume-slider"
                  onInput={(ev) =>
                    props.onSfxVolumeChange(Number((ev.currentTarget as HTMLInputElement).value) / 100)
                  }
                />
                <span class="drawer-slider-val">{Math.round(props.sfxVolume * 100)}%</span>
              </div>
            </div>
            <div class="drawer-row">
              <span class="drawer-label">{t('settings.camera', undefined, locale)}</span>
              <div class="drawer-seg">
                <button
                  type="button"
                  class={`touch-btn ${props.pitchDeg === 58 ? 'is-active' : ''}`}
                  onClick={props.onTogglePitch}
                >
                  {props.pitchDeg}°
                </button>
                <button
                  type="button"
                  class="touch-btn"
                  aria-label={t('settings.recenter', undefined, locale)}
                  onClick={props.onRecenter}
                >
                  {t('settings.recenter', undefined, locale)}
                </button>
              </div>
            </div>
            <div class="drawer-row">
              <span class="drawer-label">{t('settings.controls', undefined, locale)}</span>
              <div class="drawer-seg">
                <button
                  type="button"
                  class={`touch-btn ${scheme === 'classic' ? 'is-active' : ''}`}
                  data-testid="scheme-classic-btn"
                  onClick={() => props.onSetScheme('classic')}
                >
                  {t('settings.schemeClassic', undefined, locale)}
                </button>
                <button
                  type="button"
                  class={`touch-btn ${scheme === 'quick' ? 'is-active' : ''}`}
                  data-testid="scheme-quick-btn"
                  onClick={() => props.onSetScheme('quick')}
                >
                  {t('settings.schemeQuick', undefined, locale)}
                </button>
              </div>
            </div>
            <div class="drawer-row">
              <span class="drawer-label">{t('settings.assist', undefined, locale)}</span>
              <div class="drawer-seg">
                <button
                  type="button"
                  class={`touch-btn ${props.autoEndTurn ? 'is-active' : ''}`}
                  data-testid="auto-end-turn-btn"
                  onClick={props.onToggleAutoEndTurn}
                >
                  {props.autoEndTurn ? t('settings.on', undefined, locale) : t('settings.off', undefined, locale)}
                </button>
                <button
                  type="button"
                  class={`touch-btn ${props.autoFocusEnabled ? 'is-active' : ''}`}
                  data-testid="auto-focus-btn"
                  onClick={props.onToggleAutoFocus}
                >
                  {props.autoFocusEnabled
                    ? t('settings.autoFocusOn', undefined, locale)
                    : t('settings.autoFocusOff', undefined, locale)}
                </button>
                <button
                  type="button"
                  class={`touch-btn ${props.opponentMode === 'ai' ? 'is-active' : ''}`}
                  data-testid="opponent-mode-btn"
                  onClick={props.onToggleOpponentMode}
                >
                  {props.opponentMode === 'ai'
                    ? t('settings.modeAi', undefined, locale)
                    : t('settings.modeHotseat', undefined, locale)}
                </button>
              </div>
            </div>
            <div class="drawer-actions">
              <button type="button" class="touch-btn" onClick={props.onRestartMatch}>
                {t('settings.restart', undefined, locale)}
              </button>
              <button type="button" class="touch-btn" onClick={props.onOpenLauncher}>
                {t('settings.launcher', undefined, locale)}
              </button>
              <button type="button" class="touch-btn" onClick={props.onOpenCodex}>
                {t('settings.codex', undefined, locale)}
              </button>
              <button
                type="button"
                class="touch-btn"
                onClick={() => props.onSwitchShowcase('catalog')}
              >
                {t('settings.catalog', undefined, locale)}
              </button>
              <button
                type="button"
                class="touch-btn"
                data-testid="drawer-home-btn"
                onClick={props.onGoHome}
              >
                {t('settings.home', undefined, locale)}
              </button>
            </div>
            <div class="drawer-shortcuts" aria-label="Shortcuts">
              <span><strong>Z</strong> {t('settings.shortcutUndo', undefined, locale)}</span>
              <span><strong>T</strong> {t('settings.shortcutDanger', undefined, locale)}</span>
              <span><strong>H</strong> {t('settings.shortcutCodex', undefined, locale)}</span>
              <span><strong>Q/E</strong> {t('settings.shortcutRotate', undefined, locale)}</span>
              <span><strong>R</strong> {t('settings.shortcutRecenter', undefined, locale)}</span>
              <span><strong>Tab</strong> {t('settings.shortcutReady', undefined, locale)}</span>
            </div>
          </div>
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
                  <span>必杀就绪</span>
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
                      发动必杀 · {priCoDef.copName} ({formatStars(powerAvail.copRequired)}★)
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
                      超必杀 · {priCoDef.scopName} ({formatStars(powerAvail.scopRequired)}★)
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
                    <span>双重轰鸣 · {tagSynergy.name}</span>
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
                  能量已满 ({powerAvail.primaryEnergy.toFixed(1)}★) · 需先点击 HQ 出击主将座驾
                </span>
              </button>
            ) : (
              <span class="power-locked-banner" data-testid="power-need-vehicle-hint">
                ★ 能量已满 · 需主将座驾在场方可发动必杀
              </span>
            )}
          </div>
        )}

        {shouldShowBriefingPill && checklistPillSummary && (
          <button
            type="button"
            class={`touch-btn mission-briefing-pill faction-border-${activePlayer.faction}${state.boss ? ' has-boss-bar' : ''}`}
            data-testid="mission-briefing-pill"
            aria-label={`展开 ${checklistPillSummary.label} 实时任务清单`}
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
            return (
              <aside
                class={`tutorial-sticky ${hasPortrait ? 'has-avatar' : ''}${state.boss ? ' has-boss-bar' : ''}`}
                data-testid="tutorial-sticky"
              >
                <div class="tutorial-sticky-layout">
                  {hasPortrait && speaker && (
                    <div class="tutorial-sticky-avatar-frame">
                      <img
                        src={`/assets/portraits/${speaker}.webp`}
                        alt={CO_DEFS[speaker].name}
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
                        {speaker
                          ? CO_DEFS[speaker].name
                          : missionCode
                            ? `${missionCode} · 战地要务`
                            : '战术简报'}
                      </span>
                      <strong>
                        {hint
                          ? hint.title
                          : missionBriefing?.subtitle ??
                            resolvedMapSpec?.name ??
                            '当前任务清单'}
                      </strong>
                    </div>
                    {hint ? (
                      <p class="tutorial-sticky-body">{hint.body}</p>
                    ) : state.campaign?.objectiveSummary ? (
                      <p class="tutorial-sticky-body">{state.campaign.objectiveSummary}</p>
                    ) : null}
                  </div>
                </div>
                {isCampaignMatch && checklistItems.length > 0 && (
                  <section class="mission-checklist-section" aria-label="实时任务清单">
                    <div class="mission-checklist-head">
                      <span class="mission-checklist-title">战地要务清单</span>
                      <span
                        class={`mission-pace-pill ${overPar ? 'is-over' : 'is-on-pace'}`}
                        data-testid="mission-pace-pill"
                      >
                        S级基准 · 第{state.day}/{parDays}天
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
                              aria-label={`定位 ${item.label}`}
                              onClick={() => props.onFocusHintCoord(item.coord!)}
                            >
                              🎯 定位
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
                      定位
                    </button>
                  )}
                  <button
                    type="button"
                    class="touch-btn is-active"
                    data-testid="dismiss-hint-btn"
                    onClick={handleDismissStickyCard}
                  >
                    {hint ? '知道了' : '收起'}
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
                    title={`交战即可充能；满 ${formatStars(powerAvail.copRequired)}★ 可发动普通必杀，满 ${formatStars(powerAvail.scopRequired)}★ 可发动超必杀`}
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
                                title={`满 ${copStars}★ 解锁 COP 必杀`}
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
                  </div>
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
              {renderDefenseStamps(inspectTerrainDef.stars)}
              {inspectTile && inspectTerrainDef.capturable && inspectTile.captureProgress > 0 && (
                <span class="info-extra info-capture-strip" data-testid="info-capture-bar">
                  <StampIcon kind="capture" className="inline-stamp" />
                  <span>占领 {inspectTile.captureProgress}/20</span>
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
                <span class="info-extra">耐久 {inspectTile.seamHp ?? 0}</span>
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
                      ? '近战地面装甲单位：阻拦敌军擦身穿过相邻六格'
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
                  {state.boss.name}·
                  {inspectBossPart.id === 'engine'
                    ? '牵引车头'
                    : inspectBossPart.id === 'boiler'
                      ? '高压锅炉'
                      : '巨炮主塔'}
                </span>
                <span class="elite-unit-chip is-apex">巨构装甲</span>
                <span>HP {Math.max(0, inspectBossPart.hp)}/{inspectBossPart.maxHp}</span>
                <span class="info-extra">
                  {inspectBossPart.hp <= 0
                    ? '已摧毁残骸'
                    : inspectBossPart.id === 'engine'
                      ? '击毁停进'
                      : inspectBossPart.id === 'boiler'
                        ? '击毁降射速'
                        : '击毁获胜'}
                </span>
              </div>
            ) : (
              (() => {
                const buildingHint =
                  inspectTile &&
                  inspectTile.owner === state.activePlayer &&
                  inspectTile.terrain === 'hq'
                    ? '点击整备'
                    : getEffectiveTileBuildMoveTypes(state, inspectTile, state.activePlayer).length > 0
                      ? canTileBuildNow(state, inspectCoord)
                        ? '点击征用'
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
              title="行动前切换主副指挥官（每回合 1 次）"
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
          <span>点击高亮邻格卸载</span>
          <button type="button" class="touch-btn" onClick={props.onCancelUi}>
            取消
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
              攻 {forecastData.minDmg}%~{forecastData.maxDmg}%
              {forecastData.minDmg >= forecastData.defenderHp && (
                <StampIcon kind="skull" className="inline-stamp" />
              )}
            </span>
            {!forecastData.isSeam && !forecastData.isBossPart ? (
              <span class="forecast-counter">
                反 {forecastData.minCounter}%~{forecastData.maxCounter}%
              </span>
            ) : forecastData.isBossPart ? (
              <span class="forecast-counter">无反击 · 车厢装甲</span>
            ) : null}
          </div>
          {uiState.mode === 'quick_aim_confirm' &&
            getAbandoningCaptureProgress(state, uiState.unitId, uiState.dest) > 0 && (
              <div class="abandon-capture-warn" data-testid="abandon-capture-warning">
                移位开火将清零占领 (
                {getAbandoningCaptureProgress(state, uiState.unitId, uiState.dest)}/20)！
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
              <span>确认开火</span>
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
            ? '放弃占领待机'
            : restHeal > 0
              ? `${restInBuilding ? '驻守休整' : '原地休整'} (+${Math.ceil(restHeal / 10)} HP)`
              : '待机';
        return (
          <div
            class="action-menu"
            data-testid="action-menu"
            style={{ left: `${Math.round(menuLeft)}px`, top: `${Math.round(menuTop)}px` }}
          >
            {abandonPts > 0 && (
              <div class="abandon-capture-warn" data-testid="abandon-capture-warning">
                移开将清零占领 ({abandonPts}/20)！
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
                <span>双重轰鸣 · {tagSynergy.name}</span>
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
                <span>超必杀 · {priCoDef.scopName}</span>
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
                <span>必杀 · {priCoDef.copName}</span>
              </button>
            )}
            {uiState.actions.attackTargets.length > 0 && (
              <button
                type="button"
                class="touch-btn action-btn is-danger"
                onClick={() => props.onMenuAction('attack')}
              >
                <StampIcon kind="attack" />
                <span>攻击</span>
              </button>
            )}
            {uiState.actions.canCapture && (
              <button
                type="button"
                class="touch-btn action-btn is-capture"
                onClick={() => props.onMenuAction('capture')}
              >
                <StampIcon kind="capture" />
                <span>占领</span>
              </button>
            )}
            {uiState.actions.joinTargetId && (
              <button
                type="button"
                class="touch-btn action-btn"
                onClick={() => props.onMenuAction('join')}
              >
                <StampIcon kind="join" />
                <span>合流</span>
              </button>
            )}
            {uiState.actions.loadTransportId && (
              <button
                type="button"
                class="touch-btn action-btn"
                onClick={() => props.onMenuAction('load')}
              >
                <StampIcon kind="load" />
                <span>搭载</span>
              </button>
            )}
            {uiState.actions.dropTargets.length > 0 && (
              <button
                type="button"
                class="touch-btn action-btn"
                onClick={() => props.onMenuAction('drop')}
              >
                <StampIcon kind="drop" />
                <span>卸载</span>
              </button>
            )}
            {uiState.actions.canSupply && (
              <button
                type="button"
                class="touch-btn action-btn"
                onClick={() => props.onMenuAction('supply')}
              >
                <StampIcon kind="supply" />
                <span>补给</span>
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
              <span>取消</span>
            </button>
          </div>
        );
      })()}

      {/* 铸造厂 / 空港纸艺征用单 */}
      {uiState.mode === 'build_modal' && (
        <div class="modal-backdrop" data-testid="build-modal" onClick={props.onCancelUi}>
          <div class="modal-card build-modal journal-casefile" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <span>{buildTile?.terrain === 'airport' ? '空港征用' : '工厂征用'}</span>
              <span class="funds-text">{activePlayer.funds.toLocaleString()}G</span>
              <button
                type="button"
                class="touch-btn"
                aria-label="关闭弹窗"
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
                  ? '占领'
                  : def.isIndirect
                    ? `远程 ${def.minRange}~${def.maxRange}`
                    : def.carryCapacity > 0
                      ? '运输补给'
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
                      <span class="build-item-name">{def.name}</span>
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
              <span>司令部机库 · Day {state.day}</span>
              <span class="funds-text">{activePlayer.funds.toLocaleString()}G</span>
              <button
                type="button"
                class="touch-btn"
                aria-label="关闭弹窗"
                onClick={props.onCancelUi}
              >
                <StampIcon kind="cancel" />
              </button>
            </div>
            <div class="hq-slot-list">
              {getPlayerCoHangarStatuses(state, state.activePlayer).map((slot) => {
                const coDef = CO_DEFS[slot.coId];
                const btnLabel =
                  slot.status === 'alive'
                    ? '已在战场'
                    : slot.status === 'locked'
                      ? `Day ${slot.unlockDay} 解锁`
                      : slot.status === 'cooldown'
                        ? `修整中 (D${slot.unlockDay})`
                        : slot.status === 'hq_occupied'
                          ? 'HQ 被占用'
                          : slot.status === 'no_hq'
                            ? '无 HQ'
                            : slot.status === 'no_funds'
                              ? `不足 ${slot.cost.toLocaleString()}G`
                              : slot.cost === 0
                                ? '免费出击 (0G)'
                                : `重建 (${slot.cost.toLocaleString()}G)`;
                return (
                  <div key={slot.coId} class={`hq-co-card faction-border-${coDef.faction}`}>
                    <CoPortraitSlot faction={coDef.faction} coId={slot.coId} />
                    <div class="hq-co-body">
                      <div class="hq-co-head">
                        <span class={`badge faction-bg-${coDef.faction}`}>
                          {slot.role === 'primary' ? '主席' : '副席'}
                        </span>
                        <strong>
                          {coDef.name} · {coDef.vehicleName}
                        </strong>
                      </div>
                      <div class="hq-co-desc">
                        <b>座驾：</b>
                        {coDef.vehicleTraitDesc}
                      </div>
                      <div class="hq-co-desc">
                        <b>被动：</b>
                        {coDef.d2dDesc}
                      </div>
                      <div class="hq-co-desc">
                        <b>必杀 ({coDef.copStars}★/{coDef.scopStars}★)：</b>
                        {coDef.scopDesc}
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
                <span>折页战记 · 战地沙盘手册</span>
              </span>
              <div class="launcher-header-actions">
                <button
                  type="button"
                  class="touch-btn launcher-nav-btn"
                  data-testid="launcher-home-btn"
                  onClick={props.onGoHome}
                >
                  首页
                </button>
                {props.hasStartedMatch && (
                  <button
                    type="button"
                    class="touch-btn launcher-nav-btn"
                    data-testid="launcher-close-btn"
                    aria-label="返回当前对局"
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
            </div>
            {props.launcherTab === 'skirmish' ? (
              <div class="launcher-skirmish-spread">
                <div class="launcher-spread-left">
                  <div class="launcher-co-picker" data-testid="launcher-co-picker">
                    <div class="launcher-synergy-line" data-testid="launcher-synergy-line">
                      羁绊：{getTagSynergyInfo(props.selectedCos[0], props.selectedCos[1]).name} +
                      {getTagSynergyInfo(props.selectedCos[0], props.selectedCos[1]).bonusPct}%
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
                              title={`查看${slotCo.name}人物志`}
                              aria-label={`查看${slotCo.name}人物志`}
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
                              title={`通关战役 ${unlockCode} 解锁`}
                            >
                              <StampIcon kind="lock" className="co-lock-icon" />
                              <span>{co.name}</span>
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
                  <div class="launcher-list">
                    {SKIRMISH_MAPS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        class="touch-btn launcher-map-btn"
                        data-testid={`start-${m.id}`}
                        onClick={() => props.onStartMatch(m.id)}
                      >
                        <span>{localizeMapName(m.id, m.name, locale)}</span>
                        <span class="launcher-tag">
                          {m.size[0]}×{m.size[1]} ·{' '}
                          {(m.units?.length ?? 0) > 0
                            ? locale === 'en-US'
                              ? 'Pre-deployed'
                              : '预设兵力'
                            : locale === 'en-US'
                              ? 'Fresh Start'
                              : '部署开局'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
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
                    <span class="badge faction-bg-crimson">列表视图</span>
                    <strong>第一卷 · 煤烟与白羽（全部 11 关）</strong>
                  </div>
                  <button
                    type="button"
                    class="touch-btn world-view-toggle-btn"
                    data-testid="campaign-view-toggle-btn"
                    onClick={() => props.onSetCampaignViewMode('map')}
                  >
                    切换战区图
                  </button>
                </div>
                <div class="launcher-list is-campaign-grid">
                  {(() => {
                    const orderedCampaignIds = CAMPAIGN_MAPS.map((cm) => cm.id);
                    return CAMPAIGN_MAPS.map((m) => {
                      const rec = props.campaignProgress[m.id];
                      const unlocked = isCampaignMapUnlocked(
                        m.id,
                        props.campaignProgress,
                        orderedCampaignIds,
                        props.forceUnlockAllCos
                      );
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={!unlocked}
                          class={`touch-btn launcher-map-btn is-campaign ${unlocked ? '' : 'is-locked'}`}
                          data-testid={`start-${m.id}`}
                          title={unlocked ? m.name : `通关前置关卡后解锁 ${m.name}`}
                          onClick={() => props.onStartMatch(m.id)}
                        >
                          <span class="campaign-map-left">
                            <span class="badge faction-bg-crimson">{m.campaign?.code}</span>
                            {!unlocked && <StampIcon kind="lock" className="co-lock-icon" />}
                            <span class="campaign-map-copy">
                              <strong>{m.name}</strong>
                              <small class="launcher-tag">
                                {m.campaign?.objectiveSummary} · {m.campaign?.parDays}D
                              </small>
                            </span>
                          </span>
                          <span
                            class={`campaign-rank-pill ${rec ? `rank-${rec.bestRank.toLowerCase()}` : ''}`}
                            data-testid={`campaign-rank-${m.id}`}
                          >
                            {!unlocked
                              ? '未解锁'
                              : rec
                                ? `${rec.bestRank} 级 · ${rec.bestScore}`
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

      {/* 双人热座迷雾换手保密遮罩 */}
      {props.hotseatHandoffOpen && !props.launcherOpen && state.winner === null && (
        <div class="fog-handoff-backdrop" data-testid="fog-handoff-modal">
          <div class="modal-card journal-casefile fog-handoff-card">
            <span class={`badge faction-bg-${activePlayer.faction}`}>保密交接</span>
            <h2 class="victory-title">移交 {factionName}</h2>
            <p class="victory-desc">Day {state.day} · 敌方视野已遮蔽</p>
            <button
              type="button"
              class="touch-btn is-active"
              data-testid="reveal-fog-turn-btn"
              onClick={props.onRevealHotseatTurn}
            >
              展开视野
            </button>
          </div>
        </div>
      )}

      {/* 热血动画风 Gainax 3:1 全屏斜切必杀 Cut-in 横幅 */}
      {props.cutInBanner && (
        <PowerCutInBanner banner={props.cutInBanner} onDismiss={props.onDismissCutIn} />
      )}

      {/* 锯齿边缘战情结案收据 */}
      {state.winner !== null && !props.launcherOpen && !props.storyModalOpen && (() => {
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
            ? '击毁「雷鸣号」主炮塔'
            : state.winReason === 'boss_escaped'
              ? '「雷鸣号」突破终点防线'
              : state.winReason === 'hq_captured'
                ? '夺取敌方司令部'
                : state.winReason === 'survive_days'
                  ? '坚守至目标天数'
                  : state.winReason === 'turn_limit'
                    ? '超出作战时限'
                    : '全歼敌军';
        const nextMapId = state.winner === 0 ? state.campaign?.nextMapId : undefined;
        const nextMissionCode = nextMapId ? getBuiltinMap(nextMapId).campaign?.code : undefined;

        return (
          <div class="modal-backdrop" data-testid="victory-modal">
            <div class="modal-card victory-card receipt-card">
              <span class={`badge faction-bg-${state.players[state.winner]?.faction ?? 'crimson'}`}>
                作战结案章
              </span>
              <h2 class="victory-title">
                {locale === 'en-US'
                  ? `${localizeFactionName(state.players[state.winner]?.faction ?? 'crimson', locale)} Wins!`
                  : `${localizeFactionName(state.players[state.winner]?.faction ?? 'crimson', locale)} 获胜！`}
              </h2>
              <p class="victory-desc">
                第 {state.day} 天 · {reasonLabel}
              </p>
              {props.justUnlockedAriel && state.winner === 0 && (
                <div class="ariel-unlock-banner" data-testid="ariel-unlock-banner">
                  <StampIcon kind="star" className="inline-stamp" />
                  <span>新参战许可：隐藏 CO「爱芮尔」已解锁！</span>
                </div>
              )}
              {props.justUnlockedVillains && state.winner === 0 && (
                <div class="ariel-unlock-banner villains-unlock-banner" data-testid="villains-unlock-banner">
                  <StampIcon kind="star" className="inline-stamp" />
                  <span>新参战许可：辛迪加三首脑「灰烬男爵 / 齿轮夫人 / 零号」已解锁！</span>
                </div>
              )}
              <div class="victory-rank-row">
                <div
                  class={`victory-rank-stamp rank-${score.rank.toLowerCase()}`}
                  data-testid="victory-rank-stamp"
                >
                  {score.rank}
                </div>
                <div class="victory-total-score">总评 {score.totalScore} / 300</div>
              </div>
              <div class="receipt-breakdown" data-testid="victory-score-breakdown">
                <div class="receipt-line">
                  <span>速度 · {score.daysTaken}D / 标准 {score.parDays}D</span>
                  <strong>{score.speedScore} / 100</strong>
                </div>
                <div class="receipt-line">
                  <span>战力 · 歼敌 {p0Stats.kills} / 战损 {p0Stats.unitsLost}</span>
                  <strong>{score.powerScore} / 100</strong>
                </div>
                <div class="receipt-line">
                  <span>技术 · 交战 {p0Stats.attacksMade} 次</span>
                  <strong>{score.techniqueScore} / 100</strong>
                </div>
              </div>
              <div class="launcher-footer">
                {nextMapId && (
                  <button
                    type="button"
                    class="touch-btn is-active"
                    data-testid="victory-next-mission-btn"
                    onClick={() =>
                      props.onAdvanceNextMission
                        ? props.onAdvanceNextMission(nextMapId)
                        : props.onStartMatch(nextMapId)
                    }
                  >
                    下一关 · {nextMissionCode ?? '继续'}
                  </button>
                )}
                {!nextMapId &&
                  state.winner === 0 &&
                  state.mapId === 'campaign_2_4' &&
                  props.onOpenEpilogue && (
                    <button
                      type="button"
                      class="touch-btn is-active"
                      data-testid="victory-epilogue-btn"
                      onClick={props.onOpenEpilogue}
                    >
                      终幕手记 · 干杯
                    </button>
                  )}
                <button
                  type="button"
                  class={`touch-btn ${nextMapId ? '' : 'is-active'}`}
                  data-testid="victory-restart-btn"
                  onClick={props.onRestartMatch}
                >
                  再来一局
                </button>
                <button
                  type="button"
                  class="touch-btn"
                  data-testid="victory-open-launcher-btn"
                  onClick={props.onOpenLauncher}
                >
                  选关
                </button>
                <button
                  type="button"
                  class="touch-btn"
                  data-testid="victory-home-btn"
                  onClick={props.onGoHome}
                >
                  首页
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}

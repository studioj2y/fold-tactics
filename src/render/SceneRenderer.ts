import * as THREE from 'three';
import { visualHp } from '../core/combat';
import { getPowerAvailability } from '../core/coRules';
import { getActionableBuildingCoords } from '../core/engine';
import { getBossPartCoords } from '../core/pathfinding';
import type {
  BossPartId,
  Coord,
  FactionId,
  GameState,
  TerrainId,
  TileState,
  UnitState,
  UnitTypeId,
  WeatherType
} from '../core/types';
import { hashTile } from './BoardPaperComposer';
import type { QualityPreset } from '../ui/userPreferences';
import { getLogicalLandscapeSize, isPortraitViewport } from '../ui/uiScale';
import {
  buildCardstockDioramaShowcase,
  type CardstockAnimatedItem
} from './CardstockDioramaBuilder';
import { buildWelcomeBookShowcase } from './WelcomeDioramaBuilder';
import {
  ATTRACT_TOUR_PERIOD_SEC,
  MATCH_CAMERA_FOV_DEG,
  computeEffectiveCameraFov,
  sampleAttractCameraPose
} from './attractTour';
import {
  CardstockMaterialLibrary,
  createDualPassPeekClone,
  type CardstockDisposableBucket
} from './CardstockMaterial';
import {
  buildCardstockBossCarModel,
  buildCardstockTerrainProp,
  buildCardstockUnitModel,
  type BuiltCardstockBossCar,
  type CardstockTerrainModelKind,
  type CardstockUnitMountOffset
} from './CardstockModels';
import {
  HEX_BRIDGE_ARCH_CROWN,
  buildHexPopUpBookBoard,
  isHexBridgeTile,
  selectBoardLanternAnchors,
  updateRiverAnimItems,
  type HexBoardTileInput,
  type RailTrackVisualSpec,
  type RiverAnimatedItem
} from './HexBoardMeshBuilder';
import {
  buildNonDestructiveStaticBatches,
  mergeStaticMeshesInGroup
} from './geometryBatch';
import { SceneOverlayController } from './SceneOverlayController';
import {
  CAMERA_FOV_DEG,
  DEFAULT_PITCH_DEG,
  DEFAULT_YAW_DEG,
  LAYER_TO_WORLD_Y,
  TURNTABLE_MODEL_INVENTORY,
  computeCameraDistance,
  createDisposableBucket,
  disposeBucket,
  getFactionReadyAccentHex,
  getTerrainSurfaceLayers,
  getUnitBadgeTopLayers,
  mapTerrainToModelKind,
  type BuiltUnitRecord,
  type CameraPitch,
  type DyingUnitStandIn,
  type IntegerZoom,
  type MatchRenderOverlay,
  type MutableUnitPickTarget3D,
  type SceneViewMode,
  type TerrainSurfaceEntry,
  type TileTerrainCacheEntry,
  type TurntableAngle,
  type TurntableShotSpec,
  type UnitAnimBinding
} from './sceneHelpers';

export {
  TURNTABLE_MODEL_INVENTORY,
  computeCameraDistance,
  getFactionReadyAccentHex,
  getTerrainSurfaceLayers,
  getUnitBadgeTopLayers,
  type CameraPitch,
  type IntegerZoom,
  type MatchRenderOverlay,
  type SceneViewMode,
  type TurntableAngle,
  type TurntableShotSpec
};
import {
  HEX_DIR_ANGLES_RAD,
  HEX_RADIUS,
  HEX_ROAD_RISE,
  HEX_SLAB_HEIGHT,
  getBoardWorldBounds,
  getHexNeighborCoords,
  getPointyHexVertices2D,
  hexToWorld,
  sampleMildBookArchY
} from './hexGeometry';
import {
  MacroPostPipeline,
  computeEffectivePixelRatio,
  detectRecommendedQualityPreset
} from './MacroPostPipeline';
import { sharedHeroModelLibrary } from './HeroModelLoader';
import { FlapSpring, flapProgressToRad } from './flapSpring';
import {
  BIOME_DESK_WASHES,
  PAPER_LIGHTING,
  PAPER_PALETTE,
  PAPER_WEATHER_MOODS,
  resolveBiomeDeskId,
  type BiomeDeskId
} from './palette';
import {
  computePaperLifeWindMultiplier,
  isAlwaysActiveAmbientKind,
  isRuntimeAmbientMotionDisabled,
  resolveTerrainPartAnimKind,
  stepPaperLifeItem
} from './paperLife';
import { enablePaperSoftShadows } from './PaperSoftShadows';
import { PaperFxPool, resolveWeaponFxProfile, type WeaponFxProfile } from './PaperFxPool';
import {
  computePeekBuildingCoords,
  pickPaperGrid,
  type PickModeHint,
  type UnitPickTarget3D
} from './PaperPicking';
import { zoomFactorToDistanceDivisor, type TacticalFocusTarget } from './tacticalFocus';

declare global {
  interface Window {
    __IRONSTACK_FRAMES__?: number;
    __FOLD_DETERMINISTIC__?: boolean;
    __FOLD_TURNTABLE__?: {
      setShot: (spec: TurntableShotSpec) => void;
      listModels: () => typeof TURNTABLE_MODEL_INVENTORY;
    };
  }
}

export class SceneRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly raycaster = new THREE.Raycaster();

  private readonly materialDisposables = createDisposableBucket();
  private readonly stageDisposables = createDisposableBucket();
  private readonly terrainDisposables = createDisposableBucket();
  private readonly terrainBatchDisposables = createDisposableBucket();
  private readonly unitDisposables = createDisposableBucket();
  private readonly unitBatchDisposables = createDisposableBucket();
  private readonly bossDisposables = createDisposableBucket();

  private readonly stageGroup = new THREE.Group();
  private readonly terrainGroup = new THREE.Group();
  private readonly terrainBatchGroup = new THREE.Group();
  private readonly overlayCtrl: SceneOverlayController;
  private readonly unitsGroup = new THREE.Group();
  private readonly unitsBatchGroup = new THREE.Group();
  private readonly dyingUnitsGroup = new THREE.Group();
  private readonly bossGroup = new THREE.Group();
  private readonly fxPool = new PaperFxPool();

  private boardCols = 10;
  private boardRows = 8;

  private pickTargets3D: MutableUnitPickTarget3D[] = [];
  private bossPickTargets3D: MutableUnitPickTarget3D[] = [];
  private bossCarRecords = new Map<
    BossPartId,
    {
      readonly partId: BossPartId;
      readonly destroyed: boolean;
      readonly built: BuiltCardstockBossCar;
      readonly relX: number;
      readonly railZ: number;
    }
  >();
  private bossVisualHeadX = 0;
  private bossTargetHeadX = 0;
  private bossHasInitializedHead = false;
  private bossTurretTargetYaw = -Math.PI * 0.5;
  private lastBossStageKey = '';
  private lastBossPartStateKey = '';
  private terrainSurfaceMap = new Map<string, TerrainSurfaceEntry>();
  private terrainRootMap = new Map<string, THREE.Group>();
  private readonly tileTerrainRecords = new Map<string, TileTerrainCacheEntry>();
  private hiddenTerrainSourceMeshes: THREE.Mesh[] = [];
  private terrainBatchNeedsRebuild = false;
  private hiddenUnitSourceMeshes: THREE.Mesh[] = [];
  private unitBatchNeedsRebuild = false;
  private readonly builtUnitRecords = new Map<string, BuiltUnitRecord>();
  private lastPreviewUnitId: string | null = null;
  private sharedBeaconGeo: THREE.BufferGeometry | null = null;
  private sharedBeaconBackGeo: THREE.BufferGeometry | null = null;
  private sharedBeaconMats: Partial<Record<FactionId | 'neutral', THREE.MeshBasicMaterial>> = {};
  private readonly sharedBeaconMatList: THREE.MeshBasicMaterial[] = [];
  private sharedBeaconBackMat: THREE.MeshBasicMaterial | null = null;
  private cachedCanvasRect: DOMRect | null = null;
  private readonly projScratch = new THREE.Vector3();
  private readonly focalScratch = new THREE.Vector3();
  private readonly ndcScratch = new THREE.Vector2();
  private shakeElapsed = 0;
  private shakeDuration = 0;
  private shakeAmp = 0;
  private shakeDelay = 0;
  private readonly unitOrientations = new Map<string, { hullYaw: number; turretYaw: number }>();
  private recordedHopUnits = new Set<string>();
  private unitFlapSprings = new Map<string, FlapSpring>();
  private terrainFlapSprings = new Map<string, FlapSpring>();
  private captureFlagSprings = new Map<string, { readonly spring: FlapSpring; readonly target: THREE.Object3D }>();
  private dyingUnitStandIns: DyingUnitStandIn[] = [];
  private readyBeaconMeshes: THREE.Mesh[] = [];
  private readyUnitRingMeshes: THREE.Mesh[] = [];
  private powerReadyRingMeshes: THREE.Mesh[] = [];
  private unitAnimBindings: UnitAnimBinding[] = [];
  private unitAnimItems: CardstockAnimatedItem[] = [];
  private dioramaAnimItems: readonly CardstockAnimatedItem[] = [];
  private terrainAnimItems: CardstockAnimatedItem[] = [];
  private riverAnimItems: readonly RiverAnimatedItem[] = [];

  private hemiLight: THREE.HemisphereLight | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private fillLight: THREE.DirectionalLight | null = null;
  private currentLanternIntensity = PAPER_WEATHER_MOODS.clear.lanternIntensity;
  private readonly moodTargetColor = new THREE.Color();
  private lastWeatherKind: WeatherType = 'clear';
  private weatherLerpRemainingSec = 0;
  private lastAmbientStepMs = 0;
  private lastIdleRenderMs = 0;
  private lastActiveMotionMs = 0;

  private cardstockMats: CardstockMaterialLibrary | null = null;
  private macroPost: MacroPostPipeline | null = null;
  private macroPostEnabled = true;
  private qualityPreset: QualityPreset = 'extra';
  private contextLost = false;
  private renderPaused = false;
  private onContextStatusChange?: (lost: boolean) => void;
  private readonly handleWebGlContextLost = (ev: Event): void => {
    ev.preventDefault();
    this.contextLost = true;
    this.onContextStatusChange?.(true);
  };
  private readonly handleWebGlContextRestored = (): void => {
    this.contextLost = false;
    this.markShadowDirty();
    this.macroPost?.markGtaoDirty();
    this.cameraDirty = true;
    this.onContextStatusChange?.(false);
  };
  private focalOverrideCoord: Coord | null = null;
  private currentFocalDist = 0;
  private readonly g0CamMode: boolean;
  private readonly biomeOverride: BiomeDeskId | null;
  private lastStageBiomeKey = '';
  private turntableShot: TurntableShotSpec = {
    category: 'unit',
    id: 'LT',
    faction: 'crimson',
    angle: 'front',
    biome: 'default'
  };
  private turntableSubjectMetrics = { centerY: 0.32, boundRadius: 0.55 };

  private viewMode: SceneViewMode;
  private zoom: IntegerZoom;
  private currentZoomFactor: number;
  private targetZoomFactor: number;
  private targetPeekYawDeg = DEFAULT_YAW_DEG;
  private currentPeekYawDeg = DEFAULT_YAW_DEG;
  private targetPitchDeg: CameraPitch = DEFAULT_PITCH_DEG;
  private currentPitchDeg: number = DEFAULT_PITCH_DEG;
  private parallaxX = 0;
  private parallaxY = 0;
  private panOffsetX = 0;
  private panOffsetZ = 0;
  private targetPanOffsetX = 0;
  private targetPanOffsetZ = 0;
  private autoFocusActive = false;
  private maxPanOffset = 8;
  private attractActive = false;
  private attractElapsedSec = 0;
  private attractWeight = 0;
  private transitionCamRateOverride: number | null = null;
  private battleDive: {
    phase: 'diving' | 'holding' | 'returning';
    elapsedSec: number;
    diveDurationSec: number;
    returnDurationSec: number;
    fromPanX: number;
    fromPanZ: number;
    fromZoomFactor: number;
    fromPitchDeg: number;
    fromYawDeg: number;
    targetPanX: number;
    targetPanZ: number;
    targetZoomFactor: number;
    targetPitchDeg: number;
    targetYawDeg: number;
    shiftStartPanX: number;
    shiftStartPanZ: number;
    shiftStartYawDeg: number;
    shiftElapsedSec: number;
    shiftDurationSec: number;
    curPanX: number;
    curPanZ: number;
    curZoomFactor: number;
    curPitchDeg: number;
    curYawDeg: number;
    retStartPanX: number;
    retStartPanZ: number;
    retStartZoomFactor: number;
    retStartPitchDeg: number;
    retStartYawDeg: number;
  } | null = null;
  private turnPaused = false;
  private cameraDirty = true;
  private lastViewSig = '';

  private onYawChange?: (yawDeg: number) => void;
  private onPitchChange?: (pitchDeg: CameraPitch) => void;
  private onViewChange?: () => void;

  private matchState: GameState | null = null;
  private lastMatchTiles: readonly (readonly TileState[])[] | null = null;
  private lastMatchUnits: readonly UnitState[] | null = null;
  private lastActionableKey = '';
  private lastPeekKey = '';
  private lastOccupiedKey = '';
  private lastPendingKey = '';
  private lastPowerReadyKey = '';

  private rafId: number | null = null;
  private lastTime = 0;
  private unsubscribeHeroModels: (() => void) | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    onYawChange?: (yawDeg: number) => void,
    initialMode: SceneViewMode = 'match',
    onPitchChange?: (pitchDeg: CameraPitch) => void,
    onViewChange?: () => void
  ) {
    this.onYawChange = onYawChange;
    this.onPitchChange = onPitchChange;
    this.onViewChange = onViewChange;
    this.viewMode = initialMode;
    const params = new URLSearchParams(window.location.search);
    this.g0CamMode = params.get('g0cam') === '1';
    this.macroPostEnabled = params.get('macro') !== '0';
    const biomeParam = params.get('biome');
    this.biomeOverride = biomeParam ? resolveBiomeDeskId(biomeParam) : null;
    if (initialMode === 'turntable') {
      const catParam = params.get('category');
      const angleParam = params.get('angle');
      const factionParam = params.get('faction') as FactionId | null;
      this.turntableShot = {
        category:
          catParam === 'terrain' || catParam === 'boss' || catParam === 'unit' ? catParam : 'unit',
        id: params.get('model') || 'LT',
        faction:
          factionParam === 'crimson' ||
          factionParam === 'azure' ||
          factionParam === 'amber' ||
          factionParam === 'verdant' ||
          factionParam === 'soot'
            ? factionParam
            : 'crimson',
        angle:
          angleParam === 'top' || angleParam === 'macro' || angleParam === 'front'
            ? angleParam
            : 'front',
        biome: this.biomeOverride ?? 'default'
      };
    }
    const logicalViewport = getLogicalLandscapeSize(window.innerWidth, window.innerHeight);
    const isNarrow = logicalViewport.width < 960 || logicalViewport.height < 500;
    const zoomParam = Number(params.get('zoom'));
    if (initialMode === 'diorama' && (zoomParam === 1 || zoomParam === 2 || zoomParam === 3)) {
      this.zoom = zoomParam;
    } else {
      this.zoom = initialMode !== 'match' ? 1 : isNarrow ? 1 : 2;
    }
    this.currentZoomFactor = this.zoom;
    this.targetZoomFactor = this.zoom;
    if (initialMode === 'diorama') {
      const panXParam = Number(params.get('panx'));
      const panZParam = Number(params.get('panz'));
      if (Number.isFinite(panXParam)) this.panOffsetX = Math.max(-6, Math.min(6, panXParam));
      if (Number.isFinite(panZParam)) this.panOffsetZ = Math.max(-6, Math.min(6, panZParam));
    }
    this.targetPanOffsetX = this.panOffsetX;
    this.targetPanOffsetZ = this.panOffsetZ;
    if (initialMode === 'diorama' && this.g0CamMode) {
      this.targetPeekYawDeg = -5;
      this.currentPeekYawDeg = -5;
      this.currentPitchDeg = 39;
    }

    const width = Math.max(1, canvas.parentElement?.clientWidth ?? window.innerWidth);
    const height = Math.max(1, canvas.parentElement?.clientHeight ?? window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
    this.renderer.info.autoReset = false;
    this.renderer.setPixelRatio(
      computeEffectivePixelRatio(width, height, window.devicePixelRatio || 1, this.getPixelBudget())
    );
    this.canvas.addEventListener('webglcontextlost', this.handleWebGlContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.handleWebGlContextRestored, false);
    sharedHeroModelLibrary.preloadInBrowser();
    this.unsubscribeHeroModels = sharedHeroModelLibrary.onLoaded(() => {
      if (this.viewMode === 'match' && this.matchState) {
        this.lastBossPartStateKey = '';
        this.populateMatchUnits(this.matchState, null);
        this.populateMatchBoss(this.matchState);
      } else if (this.viewMode !== 'match') {
        this.rebuildShowcase();
      }
      this.markShadowDirty();
      this.macroPost?.markGtaoDirty();
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    enablePaperSoftShadows();
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;

    this.scene = new THREE.Scene();
    const initialBiome = this.biomeOverride ?? 'default';
    this.scene.background = new THREE.Color(BIOME_DESK_WASHES[initialBiome].deskBase);

    this.camera = new THREE.PerspectiveCamera(
      computeEffectiveCameraFov(initialMode, 0),
      width / height,
      0.5,
      160
    );

    this.overlayCtrl = new SceneOverlayController({
      ensureCardstockLibrary: () => this.ensureCardstockLibrary(),
      toBoardTileInputs: (tiles, players) => this.toBoardTileInputs(tiles, players),
      getTerrainSurface: (key) => this.terrainSurfaceMap.get(key)
    });
    this.fxPool.group.userData.skipGtao = true;

    this.scene.add(this.stageGroup);
    this.scene.add(this.terrainGroup);
    this.scene.add(this.terrainBatchGroup);
    this.scene.add(this.overlayCtrl.overlayGroup);
    this.scene.add(this.overlayCtrl.cursorGroup);
    this.scene.add(this.unitsGroup);
    this.scene.add(this.unitsBatchGroup);
    this.scene.add(this.dyingUnitsGroup);
    this.scene.add(this.bossGroup);
    this.scene.add(this.overlayCtrl.fogPeelGroup);
    this.scene.add(this.fxPool.group);

    this.resize();
    if (this.viewMode !== 'match') {
      this.rebuildShowcase();
    }
    this.updateCameraTransform();
  }

  private ensureCardstockLibrary(): CardstockMaterialLibrary {
    if (!this.cardstockMats) {
      this.cardstockMats = new CardstockMaterialLibrary(this.materialDisposables);
    }
    return this.cardstockMats;
  }

  private ensureMacroPost(): void {
    if (this.macroPost) {
      return;
    }
    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent?.clientWidth ?? window.innerWidth);
    const height = Math.max(1, parent?.clientHeight ?? window.innerHeight);
    this.macroPost = new MacroPostPipeline(
      this.renderer,
      this.scene,
      this.camera,
      width,
      height,
      this.macroPostEnabled
    );
    this.macroPost.setGBufferScale(
      this.qualityPreset === 'standard' ? 0.65 : 0.85,
      this.qualityPreset === 'standard' ? 0.35 : 0.5
    );
    this.macroPost.setExtraDetail(this.qualityPreset === 'extra');
    this.fxPool.setExtraSunMotesEnabled(
      this.qualityPreset === 'extra',
      this.boardCols,
      this.boardRows
    );
  }

  private addStudioLights(
    target: THREE.Group,
    cols: number,
    rows: number,
    boardTiles: ReadonlyArray<HexBoardTileInput> = []
  ): void {
    const mood = PAPER_WEATHER_MOODS[this.matchState?.weather ?? 'clear'];
    const hemi = new THREE.HemisphereLight(
      mood.hemiSkyHex,
      mood.hemiGroundHex,
      mood.hemiIntensity
    );
    target.add(hemi);
    this.hemiLight = hemi;

    const bounds = getBoardWorldBounds(cols, rows);
    const spanX = Math.max(9.5, bounds.width * 0.72);
    const spanZ = Math.max(7.5, bounds.depth * 0.78);

    const keyLight = new THREE.DirectionalLight(mood.keyHex, mood.keyIntensity);
    keyLight.position.set(-10.5, 11.2, 6.2);
    keyLight.castShadow = true;
    const shadowSize = this.getShadowMapSize();
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    keyLight.shadow.camera.left = -spanX;
    keyLight.shadow.camera.right = spanX;
    keyLight.shadow.camera.top = spanZ;
    keyLight.shadow.camera.bottom = -spanZ;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 30;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.012;
    target.add(keyLight);
    this.keyLight = keyLight;

    const mats = this.ensureCardstockLibrary();
    mats.updateKeyDirection(keyLight.position);
    mats.updateWeatherMood(this.matchState?.weather ?? 'clear');

    const fillLight = new THREE.DirectionalLight(mood.fillHex, mood.fillIntensity);
    fillLight.position.set(7.5, 5.5, 8.2);
    target.add(fillLight);
    this.fillLight = fillLight;

    const lanternAnchors = selectBoardLanternAnchors(cols, rows, boardTiles);
    this.currentLanternIntensity = mood.lanternIntensity;
    mats.updateLanternAnchors(lanternAnchors);
    mats.updateLanternIntensity(mood.lanternIntensity);
  }

  private clearGroup(group: THREE.Group): void {
    group.traverse((obj) => {
      const asLight = obj as THREE.Light;
      if ((asLight as { isLight?: boolean }).isLight && typeof asLight.dispose === 'function') {
        asLight.dispose();
      }
    });
    while (group.children.length > 0) {
      group.remove(group.children[0]!);
    }
  }

  private clearDyingUnitStandIns(): void {
    for (const item of this.dyingUnitStandIns) {
      this.dyingUnitsGroup.remove(item.root);
      disposeBucket(item.bucket);
    }
    this.dyingUnitStandIns = [];
  }

  private markShadowDirty(): void {
    this.renderer.shadowMap.needsUpdate = true;
    this.macroPost?.markGtaoDirty();
  }

  private clearTerrainStaticBatch(): void {
    for (let i = 0; i < this.hiddenTerrainSourceMeshes.length; i++) {
      this.hiddenTerrainSourceMeshes[i]!.visible = true;
    }
    this.hiddenTerrainSourceMeshes = [];
    this.clearGroup(this.terrainBatchGroup);
    disposeBucket(this.terrainBatchDisposables);
    this.terrainBatchNeedsRebuild = false;
  }

  private rebuildTerrainStaticBatch(): void {
    this.clearTerrainStaticBatch();
    if (this.viewMode !== 'match' || this.tileTerrainRecords.size === 0) {
      return;
    }
    const skipSet = new Set<THREE.Object3D>();
    for (const anim of this.terrainAnimItems) {
      skipSet.add(anim.group);
    }
    for (const beacon of this.readyBeaconMeshes) {
      skipSet.add(beacon);
    }
    for (const key of this.terrainFlapSprings.keys()) {
      const root = this.terrainRootMap.get(key);
      if (root) {
        skipSet.add(root);
      }
    }
    this.hiddenTerrainSourceMeshes = buildNonDestructiveStaticBatches(
      this.terrainGroup,
      this.terrainBatchGroup,
      this.terrainBatchDisposables,
      skipSet,
      { bakePaperColor: true, includeContactDecals: true }
    );
  }

  private clearStaticUnitBatch(): void {
    for (let i = 0; i < this.hiddenUnitSourceMeshes.length; i++) {
      this.hiddenUnitSourceMeshes[i]!.visible = true;
    }
    this.hiddenUnitSourceMeshes = [];
    this.clearGroup(this.unitsBatchGroup);
    disposeBucket(this.unitBatchDisposables);
    this.unitBatchNeedsRebuild = false;
  }

  private rebuildStaticUnitBatch(): void {
    this.clearStaticUnitBatch();
    if (
      this.viewMode !== 'match' ||
      this.unitAnimBindings.length === 0 ||
      this.fxPool.hasActiveEffects()
    ) {
      if (this.viewMode === 'match' && this.unitAnimBindings.length > 0) {
        this.unitBatchNeedsRebuild = true;
      }
      return;
    }
    const skipSet = new Set<THREE.Object3D>();
    for (const b of this.unitAnimBindings) {
      if (this.unitFlapSprings.has(b.unitId) || b.unitId === this.lastPreviewUnitId) {
        skipSet.add(b.root);
      } else if (b.mode !== 'static') {
        // 仅跳过动态摇摆/悬停的 hullPivot，让其底部的静态接触影 contactDecal 照常合批
        skipSet.add(b.hullPivot);
      }
    }
    for (const r of this.readyUnitRingMeshes) skipSet.add(r);
    for (const r of this.powerReadyRingMeshes) skipSet.add(r);
    for (const a of this.unitAnimItems) skipSet.add(a.group);
    this.hiddenUnitSourceMeshes = buildNonDestructiveStaticBatches(
      this.unitsGroup,
      this.unitsBatchGroup,
      this.unitBatchDisposables,
      skipSet,
      { bakePaperColor: true, includeContactDecals: true }
    );
  }

  private clearTileTerrainRecords(): void {
    this.clearTerrainStaticBatch();
    for (const rec of this.tileTerrainRecords.values()) {
      disposeBucket(rec.bucket);
    }
    this.tileTerrainRecords.clear();
    this.sharedBeaconGeo = null;
    this.sharedBeaconBackGeo = null;
    this.sharedBeaconMats = {};
    this.sharedBeaconMatList.length = 0;
    this.sharedBeaconBackMat = null;
  }

  private getOrCreateBeaconMat(faction: FactionId | 'neutral'): THREE.MeshBasicMaterial {
    const existing = this.sharedBeaconMats[faction];
    if (existing) {
      return existing;
    }
    const color = getFactionReadyAccentHex(faction);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    this.sharedBeaconMats[faction] = mat;
    this.sharedBeaconMatList.push(mat);
    this.terrainDisposables.materials.push(mat);
    return mat;
  }

  private clearWorldAll(): void {
    this.clearGroup(this.stageGroup);
    this.clearGroup(this.terrainGroup);
    this.clearTileTerrainRecords();
    this.overlayCtrl.clearAll();
    this.clearGroup(this.unitsGroup);
    this.clearStaticUnitBatch();
    this.clearDyingUnitStandIns();
    this.clearGroup(this.bossGroup);
    this.builtUnitRecords.clear();
    this.bossCarRecords.clear();
    this.bossHasInitializedHead = false;
    this.lastBossStageKey = '';
    this.lastBossPartStateKey = '';
    this.lastPreviewUnitId = null;
    this.pickTargets3D = [];
    this.bossPickTargets3D = [];
    this.terrainSurfaceMap.clear();
    this.terrainRootMap.clear();
    this.unitFlapSprings.clear();
    this.terrainFlapSprings.clear();
    this.captureFlagSprings.clear();
    this.unitAnimItems = [];
    this.readyBeaconMeshes = [];
    this.readyUnitRingMeshes = [];
    this.powerReadyRingMeshes = [];
    this.focalOverrideCoord = null;
    this.currentFocalDist = 0;
    this.cardstockMats?.updateFogMask(0, 0, []);
    this.unitAnimBindings = [];
    this.dioramaAnimItems = [];
    this.terrainAnimItems = [];
    this.riverAnimItems = [];
    this.hemiLight = null;
    this.keyLight = null;
    this.fillLight = null;
    this.currentLanternIntensity = PAPER_WEATHER_MOODS.clear.lanternIntensity;
    this.lastWeatherKind = 'clear';
    this.weatherLerpRemainingSec = 0;
    this.matchState = null;
    this.lastMatchTiles = null;
    this.lastMatchUnits = null;
    this.lastStageBiomeKey = '';
    this.lastActionableKey = '';
    this.lastPeekKey = '';
    this.lastOccupiedKey = '';
    this.lastPendingKey = '';
    this.lastPowerReadyKey = '';
    this.fxPool.reset();
    disposeBucket(this.stageDisposables);
    disposeBucket(this.terrainDisposables);
    disposeBucket(this.unitDisposables);
    disposeBucket(this.bossDisposables);
    if (this.macroPost) {
      this.macroPost.dispose();
      this.macroPost = null;
    }
    this.cardstockMats?.dispose();
    this.cardstockMats = null;
    disposeBucket(this.materialDisposables);
    this.markShadowDirty();
  }

  private toBoardTileInputs(
    tiles: readonly (readonly TileState[])[],
    players: readonly { readonly faction: FactionId }[]
  ): HexBoardTileInput[] {
    const rows = tiles.length;
    const cols = tiles[0]?.length ?? 1;
    const list: HexBoardTileInput[] = [];
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const tile = tiles[gy]?.[gx];
        if (!tile) continue;
        const ownerFaction =
          tile.owner !== null ? players[tile.owner]?.faction ?? 'neutral' : 'neutral';
        list.push({
          gx,
          gy,
          terrain: tile.terrain,
          ownerFaction
        });
      }
    }
    return list;
  }

  private buildHexStage(
    tiles: readonly (readonly TileState[])[],
    players: readonly { readonly faction: FactionId }[],
    includeDeskProps = true
  ): void {
    const rows = tiles.length;
    const cols = tiles[0]?.length ?? 1;
    this.boardCols = cols;
    this.boardRows = rows;
    this.maxPanOffset = Math.max(cols, rows) * 0.55;

    this.clearGroup(this.stageGroup);
    disposeBucket(this.stageDisposables);

    const mats = this.ensureCardstockLibrary();
    const boardTiles = this.toBoardTileInputs(tiles, players);
    this.addStudioLights(this.stageGroup, cols, rows, boardTiles);

    const railSpec: RailTrackVisualSpec | null = this.matchState?.boss
      ? {
          railRow: this.matchState.boss.railRow,
          stationX: this.matchState.boss.targetStationX,
          endX: Math.max(cols - 1, this.matchState.boss.parts[2].headX + 1)
        }
      : null;

    const biomeId: BiomeDeskId =
      this.biomeOverride ?? resolveBiomeDeskId(this.matchState?.campaign?.regionId);
    this.scene.background = new THREE.Color(BIOME_DESK_WASHES[biomeId].deskBase);
    this.lastStageBiomeKey = biomeId;

    const board = buildHexPopUpBookBoard({
      cols,
      rows,
      tiles: boardTiles,
      overlay: {
        reachableCoords: [],
        attackableCoords: [],
        zocCoords: [],
        pathCoords: []
      },
      railSpec,
      mats,
      bucket: this.stageDisposables,
      includeDeskProps,
      biomeId
    });
    const stageSkipSet = new Set<THREE.Object3D>();
    for (const item of board.riverAnimItems) {
      if (item.kind === 'ripple_glide') {
        stageSkipSet.add(item.group);
      } else {
        stageSkipSet.add(item.mesh);
      }
    }
    mergeStaticMeshesInGroup(board.boardGroup, this.stageDisposables, stageSkipSet, {
      bakePaperColor: true
    });
    this.stageGroup.add(board.boardGroup);
    this.riverAnimItems = board.riverAnimItems;
    this.markShadowDirty();
  }

  private computeSurfaceBaseY(
    tiles: readonly (readonly TileState[])[],
    gx: number,
    gy: number
  ): number {
    const rows = tiles.length;
    const cols = tiles[0]?.length ?? 1;
    const { wx } = hexToWorld(gx, gy, cols, rows);
    const spreadHalfW = getBoardWorldBounds(cols, rows).width * 0.5 + 0.48;
    const archY = sampleMildBookArchY(wx, spreadHalfW);
    const terrain = tiles[gy]?.[gx]?.terrain ?? 'plain';
    const isBridge = isHexBridgeTile(gx, gy, cols, rows, (x, y) => tiles[y]?.[x]?.terrain);
    if (isBridge) {
      return archY + HEX_SLAB_HEIGHT + 0.018 + HEX_ROAD_RISE + HEX_BRIDGE_ARCH_CROWN;
    }
    if (terrain === 'river') {
      return archY - 0.068;
    }
    const roadLift = terrain === 'road' ? HEX_ROAD_RISE : 0;
    return archY + HEX_SLAB_HEIGHT + 0.018 + roadLift;
  }

  private buildHexRingBufferGeometry(innerRadius: number, outerRadius: number): THREE.BufferGeometry {
    const inner = getPointyHexVertices2D(innerRadius);
    const outer = getPointyHexVertices2D(outerRadius);
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < 6; i++) {
      const iv = inner[i]!;
      const ov = outer[i]!;
      pos.push(iv[0], 0, iv[1], ov[0], 0, ov[1]);
    }
    for (let i = 0; i < 6; i++) {
      const n = (i + 1) % 6;
      const i0 = i * 2;
      const o0 = i * 2 + 1;
      const i1 = n * 2;
      const o1 = n * 2 + 1;
      idx.push(i0, o0, i1, i1, o0, o1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  private populateMatchTerrains(
    tiles: readonly (readonly TileState[])[],
    players: readonly { readonly faction: FactionId }[],
    actionableSet: ReadonlySet<string>,
    peekSet: ReadonlySet<string>,
    occupiedSet: ReadonlySet<string>,
    fullRebuild = false,
    capturingFactionMap?: ReadonlyMap<string, FactionId>,
    capturedKeys?: ReadonlySet<string>
  ): void {
    const mats = this.ensureCardstockLibrary();
    if (fullRebuild) {
      this.clearGroup(this.terrainGroup);
      this.clearTileTerrainRecords();
      disposeBucket(this.terrainDisposables);
      this.terrainSurfaceMap.clear();
      this.terrainRootMap.clear();
    }

    if (!this.sharedBeaconGeo || !this.sharedBeaconBackGeo || !this.sharedBeaconBackMat) {
      this.sharedBeaconBackGeo = this.buildHexRingBufferGeometry(0.81 * HEX_RADIUS, 0.96 * HEX_RADIUS);
      this.sharedBeaconGeo = this.buildHexRingBufferGeometry(0.84 * HEX_RADIUS, 0.93 * HEX_RADIUS);
      this.sharedBeaconBackMat = new THREE.MeshBasicMaterial({
        color: PAPER_PALETTE.ivory,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      });
      this.terrainDisposables.geometries.push(this.sharedBeaconBackGeo, this.sharedBeaconGeo);
      this.terrainDisposables.materials.push(this.sharedBeaconBackMat);
    }

    const rows = tiles.length;
    const cols = tiles[0]?.length ?? 1;
    let changedAny = fullRebuild;

    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const tile = tiles[gy]?.[gx];
        if (!tile) continue;
        const key = `${gx},${gy}`;
        const baseY = this.computeSurfaceBaseY(tiles, gx, gy);
        const kind = mapTerrainToModelKind(tile.terrain, gx, gy);
        if (!kind) {
          const prev = this.tileTerrainRecords.get(key);
          if (prev) {
            for (const o of prev.objects) this.terrainGroup.remove(o);
            disposeBucket(prev.bucket);
            this.tileTerrainRecords.delete(key);
            this.terrainRootMap.delete(key);
            changedAny = true;
          }
          this.terrainSurfaceMap.set(key, {
            baseY,
            mountOffset: { x: 0, y: 0, z: 0, scale: 1 }
          });
          continue;
        }

        const ownerFaction =
          tile.owner !== null ? players[tile.owner]?.faction ?? 'neutral' : 'neutral';
        const isOccupied = occupiedSet.has(key);
        const sameTerrainDirs =
          tile.terrain === 'mountain' || tile.terrain === 'forest'
            ? getHexNeighborCoords(gx, gy, cols, rows)
                .filter((n) => tiles[n.y]?.[n.x]?.terrain === tile.terrain)
                .map((n) => n.dir)
            : tile.terrain === 'pipe_wall' || tile.terrain === 'pipe_seam'
              ? getHexNeighborCoords(gx, gy, cols, rows)
                  .filter((n) => {
                    const nt = tiles[n.y]?.[n.x]?.terrain;
                    return nt === 'pipe_wall' || nt === 'pipe_seam';
                  })
                  .map((n) => n.dir)
              : [];

        const isPeeked = peekSet.has(key);
        const isActionableReady = this.viewMode === 'match' && actionableSet.has(key);
        const capProg = tile.captureProgress ?? 0;
        const capFaction = capProg > 0 ? capturingFactionMap?.get(key) : undefined;
        const sig = `${kind}|${ownerFaction}|${isActionableReady ? 1 : 0}|${isPeeked ? 1 : 0}|${isOccupied ? 1 : 0}|${capProg}|${capFaction ?? ''}|${sameTerrainDirs.join(',')}`;

        const cached = this.tileTerrainRecords.get(key);
        if (!fullRebuild && cached && cached.sig === sig) {
          continue;
        }

        const justCaptured = Boolean(
          capturedKeys?.has(key) ||
            (!fullRebuild && cached && cached.ownerFaction && cached.ownerFaction !== ownerFaction && ownerFaction !== 'neutral')
        );

        if (cached) {
          for (const o of cached.objects) {
            this.terrainGroup.remove(o);
          }
          disposeBucket(cached.bucket);
          this.tileTerrainRecords.delete(key);
          this.terrainRootMap.delete(key);
        }
        changedAny = true;

        const tileBucket = createDisposableBucket();
        const tileObjects: THREE.Object3D[] = [];
        const tileAnims: CardstockAnimatedItem[] = [];
        const tileBeacons: THREE.Mesh[] = [];

        mats.setDefaultReadyPulse(isActionableReady);
        let built;
        try {
          built = buildCardstockTerrainProp(kind, ownerFaction, mats, tileBucket, {
            occupied: isOccupied,
            sameTerrainDirs,
            skipContactDecal: isPeeked,
            captureProgress: capProg,
            capturingFaction: capFaction,
            animateCaptureFlag: justCaptured
          });
        } finally {
          mats.setDefaultReadyPulse(false);
        }
        const { wx, wz } = hexToWorld(gx, gy, cols, rows);

        this.terrainSurfaceMap.set(key, {
          baseY,
          mountOffset: built.unitMountOffset
        });

        if (isActionableReady && !isPeeked && this.sharedBeaconBackGeo && this.sharedBeaconGeo) {
          const back = new THREE.Mesh(this.sharedBeaconBackGeo, this.sharedBeaconBackMat!);
          back.position.set(wx, baseY + 0.005, wz);
          back.renderOrder = 18;
          back.userData.skipGtao = true;
          this.terrainGroup.add(back);
          tileObjects.push(back);

          const beacon = new THREE.Mesh(
            this.sharedBeaconGeo,
            this.getOrCreateBeaconMat(ownerFaction)
          );
          beacon.position.set(wx, baseY + 0.0065, wz);
          beacon.renderOrder = 19;
          beacon.userData.skipGtao = true;
          this.terrainGroup.add(beacon);
          tileObjects.push(beacon);
          tileBeacons.push(beacon);
        }

        if (isPeeked) {
          built.root.position.set(wx, baseY, wz);
          const peekClone = createDualPassPeekClone(built.root, tileBucket, 0.52);
          const softShadow = mats.createContactAoDecal(0.32, 0.28, 0.26, tileBucket);
          softShadow.position.set(wx + 0.015, baseY + 0.002, wz + 0.015);
          this.terrainGroup.add(softShadow, peekClone);
          tileObjects.push(softShadow, peekClone);
        } else {
          built.root.position.set(wx, baseY, wz);
          const tSpring = this.terrainFlapSprings.get(key);
          if (tSpring && !tSpring.atRest) {
            built.root.rotation.x = flapProgressToRad(tSpring.p);
          }
          this.terrainGroup.add(built.root);
          tileObjects.push(built.root);
          this.terrainRootMap.set(key, built.root);
          if (justCaptured && built.captureFlag) {
            const flagSpring = new FlapSpring({ p: 0, size: 0.40, delaySec: 0.03 });
            flagSpring.set(1);
            built.captureFlag.rotation.x = flapProgressToRad(0);
            this.captureFlagSprings.set(key, { spring: flagSpring, target: built.captureFlag });
          }
          const shouldAnimateReady = actionableSet.has(key) || tile.terrain === 'pipe_seam';
          built.animatedParts.forEach((part, idx) => {
            const animKind = resolveTerrainPartAnimKind(part);
            if (isAlwaysActiveAmbientKind(animKind) || shouldAnimateReady) {
              tileAnims.push({
                group: part,
                kind: animKind,
                phase: gx * 0.9 + gy * 0.5 + idx * 1.4,
                basePos: part.position.clone(),
                baseRotY: part.rotation.y
              });
            }
          });
        }

        this.tileTerrainRecords.set(key, {
          sig,
          objects: tileObjects,
          anims: tileAnims,
          beacons: tileBeacons,
          bucket: tileBucket,
          ownerFaction,
          captureFlag: built.captureFlag ?? null
        });
      }
    }

    this.terrainAnimItems = [];
    this.readyBeaconMeshes = [];
    for (const rec of this.tileTerrainRecords.values()) {
      for (const a of rec.anims) this.terrainAnimItems.push(a);
      for (const b of rec.beacons) this.readyBeaconMeshes.push(b);
    }
    if (changedAny) {
      this.rebuildTerrainStaticBatch();
      this.markShadowDirty();
    }
  }

  private getOrInitUnitOrientation(
    unitId: string,
    owner: number
  ): { hullYaw: number; turretYaw: number } {
    const existing = this.unitOrientations.get(unitId);
    if (existing) {
      return existing;
    }
    const defaultYaw = owner % 2 === 0 ? HEX_DIR_ANGLES_RAD[0] : HEX_DIR_ANGLES_RAD[3];
    const init = { hullYaw: defaultYaw, turretYaw: defaultYaw };
    this.unitOrientations.set(unitId, init);
    return init;
  }

  private addUnit3DModel(
    unit: Pick<UnitState, 'id' | 'type' | 'owner' | 'pos' | 'hp' | 'acted' | 'isCoVehicle'>,
    faction: FactionId,
    cols: number,
    rows: number,
    animateReady: boolean,
    opts?: {
      readonly posOverride?: Coord;
      readonly hullYawOverride?: number;
      readonly turretYawOverride?: number;
      readonly isPreview?: boolean;
      readonly isPrimaryCo?: boolean;
      readonly isPowerChargedCo?: boolean;
    }
  ): void {
    const pos = opts?.posOverride ?? unit.pos;
    const { wx, wz } = hexToWorld(pos.x, pos.y, cols, rows);
    const surf = this.terrainSurfaceMap.get(`${pos.x},${pos.y}`);
    const baseY = surf?.baseY ?? HEX_SLAB_HEIGHT + 0.018;
    const mount = surf?.mountOffset ?? { x: 0, y: 0, z: 0, scale: 1 };

    const vhp = visualHp(unit.hp);
    const squadCount: 1 | 2 | 3 = vhp >= 7 ? 3 : vhp >= 4 ? 2 : 1;
    const isActedVisual = unit.acted && !opts?.isPreview;
    const isDamagedVisual = unit.hp <= 50 && !opts?.isPreview;

    const isPulseReady = this.viewMode === 'match' && animateReady && !opts?.isPreview;
    const mats = this.ensureCardstockLibrary();
    mats.setDefaultFogImmune(true);
    mats.setDefaultReadyPulse(isPulseReady);
    let built;
    try {
      built = buildCardstockUnitModel(unit.type, faction, mats, this.unitDisposables, {
        countOverride: squadCount,
        acted: isActedVisual,
        damaged: isDamagedVisual,
        coId: unit.isCoVehicle,
        isPrimaryCo: opts?.isPrimaryCo
      });
    } finally {
      mats.setDefaultReadyPulse(false);
      mats.setDefaultFogImmune(false);
    }

    const readyRings: THREE.Mesh[] = [];
    if (isPulseReady) {
      const backGeo = this.buildHexRingBufferGeometry(0.54 * HEX_RADIUS, 0.71 * HEX_RADIUS);
      const backMat = new THREE.MeshBasicMaterial({
        color: PAPER_PALETTE.ivory,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      });
      const ringGeo = this.buildHexRingBufferGeometry(0.57 * HEX_RADIUS, 0.68 * HEX_RADIUS);
      const ringMat = new THREE.MeshBasicMaterial({
        color: getFactionReadyAccentHex(faction),
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      });
      this.unitDisposables.geometries.push(backGeo, ringGeo);
      this.unitDisposables.materials.push(backMat, ringMat);
      const backMesh = new THREE.Mesh(backGeo, backMat);
      backMesh.position.set(0, 0.005, 0);
      backMesh.renderOrder = 18;
      backMesh.userData.skipGtao = true;
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.set(0, 0.0065, 0);
      ringMesh.renderOrder = 19;
      ringMesh.userData.skipGtao = true;
      built.root.add(backMesh, ringMesh);
      readyRings.push(backMesh, ringMesh);
      this.readyUnitRingMeshes.push(ringMesh);
    }

    if (opts?.isPowerChargedCo) {
      const goldBackGeo = this.buildHexRingBufferGeometry(0.67 * HEX_RADIUS, 0.84 * HEX_RADIUS);
      const goldBackMat = new THREE.MeshBasicMaterial({
        color: PAPER_PALETTE.washiPath,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3
      });
      const goldInnerGeo = this.buildHexRingBufferGeometry(0.71 * HEX_RADIUS, 0.80 * HEX_RADIUS);
      const goldInnerMat = new THREE.MeshBasicMaterial({
        color: PAPER_PALETTE.thunderPaper,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3
      });
      this.unitDisposables.geometries.push(goldBackGeo, goldInnerGeo);
      this.unitDisposables.materials.push(goldBackMat, goldInnerMat);
      const goldBackMesh = new THREE.Mesh(goldBackGeo, goldBackMat);
      goldBackMesh.position.set(0, 0.009, 0);
      goldBackMesh.renderOrder = 20;
      goldBackMesh.userData.skipGtao = true;
      const goldInnerMesh = new THREE.Mesh(goldInnerGeo, goldInnerMat);
      goldInnerMesh.position.set(0, 0.011, 0);
      goldInnerMesh.renderOrder = 21;
      goldInnerMesh.userData.skipGtao = true;
      built.root.add(goldBackMesh, goldInnerMesh);
      this.powerReadyRingMeshes.push(goldBackMesh, goldInnerMesh);
    }

    const orient = this.getOrInitUnitOrientation(unit.id, unit.owner);
    const hullYaw = opts?.hullYawOverride ?? orient.hullYaw;
    const turretYaw = opts?.turretYawOverride ?? orient.turretYaw;

    const finalX = wx + mount.x;
    const finalY = baseY + mount.y;
    const finalZ = wz + mount.z;

    built.root.position.set(finalX, finalY, finalZ);
    built.root.scale.setScalar(mount.scale);

    if (built.turretPivot) {
      built.hullPivot.rotation.y = hullYaw;
      built.turretPivot.rotation.y = turretYaw - hullYaw;
    } else {
      built.hullPivot.rotation.y = hullYaw;
    }

    this.unitsGroup.add(built.root);

    const isAir = unit.type === 'GUN';
    const pickTarget: MutableUnitPickTarget3D = {
      coord: pos,
      object: built.hullPivot,
      isAirborne: isAir,
      worldCenter: new THREE.Vector3(finalX, finalY + (isAir ? 0.48 : 0.16), finalZ),
      boundingRadius: isAir ? 0.78 : 0.62
    };
    this.pickTargets3D.push(pickTarget);

    built.animatedParts.forEach((part, idx) => {
      this.unitAnimItems.push({
        group: part,
        kind: resolveTerrainPartAnimKind(part),
        phase: pos.x * 0.7 + pos.y * 1.1 + idx * 1.3,
        basePos: part.position.clone(),
        baseRotY: part.rotation.y
      });
    });

    const damageRollZ = isDamagedVisual
      ? (unit.id.charCodeAt(unit.id.length - 1) % 2 === 0 ? 0.085 : -0.085)
      : 0;

    const animBinding: UnitAnimBinding = {
      unitId: unit.id,
      root: built.root,
      hullPivot: built.hullPivot,
      turretPivot: built.turretPivot,
      contactDecal: built.contactDecal,
      baseX: finalX,
      baseY: finalY,
      baseZ: finalZ,
      baseScale: mount.scale,
      hasYawOverride:
        opts?.hullYawOverride !== undefined || opts?.turretYawOverride !== undefined,
      mode: isAir ? 'hover' : animateReady ? 'idle_rock' : 'static',
      phase: pos.x * 0.45 + pos.y * 0.73,
      damageRollZ
    };
    this.unitAnimBindings.push(animBinding);
    if ('owner' in unit && 'type' in unit) {
      this.builtUnitRecords.set(unit.id, {
        unit: unit as UnitState,
        isReadyActive: animateReady,
        root: built.root,
        hullPivot: built.hullPivot,
        turretPivot: built.turretPivot,
        readyRings,
        pickTarget,
        animBinding
      });
    }
  }

  private populateMatchUnits(
    state: GameState,
    override: MatchRenderOverlay['pendingUnitOverride']
  ): void {
    this.clearGroup(this.unitsGroup);
    this.clearStaticUnitBatch();
    disposeBucket(this.unitDisposables);
    this.pickTargets3D = [];
    this.unitAnimBindings = [];
    this.unitAnimItems = [];
    this.readyUnitRingMeshes = [];
    this.powerReadyRingMeshes = [];
    this.builtUnitRecords.clear();
    this.lastPreviewUnitId = override?.unitId ?? null;

    const powerAvail = getPowerAvailability(state, state.activePlayer);
    const activePlayer = state.players[state.activePlayer];
    const priReadyPower = powerAvail.copReady || powerAvail.scopReady || powerAvail.tagReady;

    for (const unit of state.units) {
      if (unit.loadedInId) continue;
      const faction = state.players[unit.owner]?.faction ?? 'crimson';
      const activeOverride = override && override.unitId === unit.id ? override : null;
      const isReadyActive = unit.owner === state.activePlayer && !unit.acted;
      const isPrimaryCo = Boolean(unit.isCoVehicle && state.players[unit.owner]?.primaryCo === unit.isCoVehicle);
      const isPowerChargedCo = Boolean(
        !activeOverride &&
          unit.owner === state.activePlayer &&
          unit.isCoVehicle &&
          activePlayer &&
          ((unit.isCoVehicle === activePlayer.primaryCo && priReadyPower) ||
            (unit.isCoVehicle === activePlayer.secondaryCo && powerAvail.tagReady))
      );
      this.addUnit3DModel(unit, faction, state.width, state.height, isReadyActive, {
        posOverride: activeOverride?.pos,
        hullYawOverride: activeOverride?.hullYaw,
        turretYawOverride: activeOverride?.turretYaw,
        isPreview: Boolean(activeOverride),
        isPrimaryCo,
        isPowerChargedCo
      });
    }
    this.rebuildStaticUnitBatch();
    this.markShadowDirty();
  }

  private applyPendingUnitOverrideInPlace(
    state: GameState,
    override: MatchRenderOverlay['pendingUnitOverride']
  ): boolean {
    const prevId = this.lastPreviewUnitId;
    const nextId = override?.unitId ?? null;
    if (prevId && !this.builtUnitRecords.has(prevId)) return false;
    if (nextId && !this.builtUnitRecords.has(nextId)) return false;

    const updateOne = (id: string, activeOverride: MatchRenderOverlay['pendingUnitOverride']): void => {
      const rec = this.builtUnitRecords.get(id);
      if (!rec) return;
      const pos = activeOverride ? activeOverride.pos : rec.unit.pos;
      const { wx, wz } = hexToWorld(pos.x, pos.y, state.width, state.height);
      const surf = this.terrainSurfaceMap.get(`${pos.x},${pos.y}`);
      const baseY = surf?.baseY ?? HEX_SLAB_HEIGHT + 0.018;
      const mount = surf?.mountOffset ?? { x: 0, y: 0, z: 0, scale: 1 };
      const finalX = wx + mount.x;
      const finalY = baseY + mount.y;
      const finalZ = wz + mount.z;

      const orient = this.getOrInitUnitOrientation(id, rec.unit.owner);
      const hullYaw = activeOverride?.hullYaw ?? orient.hullYaw;
      const turretYaw = activeOverride?.turretYaw ?? orient.turretYaw;

      rec.root.position.set(finalX, finalY, finalZ);
      rec.root.scale.setScalar(mount.scale);
      if (rec.turretPivot) {
        rec.hullPivot.rotation.y = hullYaw;
        rec.turretPivot.rotation.y = turretYaw - hullYaw;
      } else {
        rec.hullPivot.rotation.y = hullYaw;
      }
      for (const r of rec.readyRings) {
        r.visible = !activeOverride && rec.isReadyActive;
      }
      rec.pickTarget.coord = pos;
      rec.pickTarget.worldCenter.set(finalX, finalY + (rec.pickTarget.isAirborne ? 0.48 : 0.16), finalZ);
      rec.animBinding.baseX = finalX;
      rec.animBinding.baseY = finalY;
      rec.animBinding.baseZ = finalZ;
      rec.animBinding.baseScale = mount.scale;
      rec.animBinding.hasYawOverride = Boolean(activeOverride);
      rec.animBinding.mode = rec.pickTarget.isAirborne ? 'hover' : rec.isReadyActive ? 'idle_rock' : 'static';
    };

    if (prevId && prevId !== nextId) {
      updateOne(prevId, null);
    }
    if (nextId) {
      updateOne(nextId, override);
    }
    this.lastPreviewUnitId = nextId;
    this.markShadowDirty();
    return true;
  }

  private updateCursorMesh(state: GameState, cursorCoord: Coord | null): void {
    this.overlayCtrl.updateCursorMesh(state, cursorCoord);
  }

  private rebuildMatchOverlays(state: GameState, overlay: MatchRenderOverlay): void {
    this.focalOverrideCoord = this.overlayCtrl.rebuildMatchOverlays(state, overlay);
  }

  private updateFogPeelTransitions(
    state: GameState,
    fogCoords: ReadonlyArray<Coord>,
    allowSpawn: boolean
  ): void {
    this.overlayCtrl.updateFogPeelTransitions(state, fogCoords, allowSpawn);
  }

  private rebuildShowcase(): void {
    this.clearWorldAll();
    if (this.viewMode !== 'turntable' && typeof window !== 'undefined' && window.__FOLD_TURNTABLE__) {
      delete window.__FOLD_TURNTABLE__;
    }
    if (this.viewMode === 'diorama') {
      this.buildDioramaShowcase();
    } else if (this.viewMode === 'welcome_book') {
      this.buildWelcomeBookShowcase();
    } else if (this.viewMode === 'catalog') {
      this.buildCatalogShowcase();
    } else if (this.viewMode === 'turntable') {
      this.buildTurntableShowcase(this.turntableShot);
    }
    this.macroPost?.markGtaoDirty();
  }

  private buildDioramaShowcase(): void {
    const mats = this.ensureCardstockLibrary();
    const biomeId = this.biomeOverride ?? 'default';
    this.scene.background = new THREE.Color(BIOME_DESK_WASHES[biomeId].deskBase);
    const res = buildCardstockDioramaShowcase(
      this.stageGroup,
      this.terrainGroup,
      this.overlayCtrl.showcaseOverlayGroup,
      this.unitsGroup,
      mats,
      this.stageDisposables,
      biomeId
    );
    this.boardCols = res.cols;
    this.boardRows = res.rows;
    this.maxPanOffset = 6;
    this.dioramaAnimItems = res.animatedItems;
    this.riverAnimItems = res.riverAnimItems;
    this.ensureMacroPost();
    this.markShadowDirty();
  }

  private buildWelcomeBookShowcase(): void {
    const mats = this.ensureCardstockLibrary();
    const biomeId = this.biomeOverride ?? 'default';
    this.scene.background = new THREE.Color(BIOME_DESK_WASHES[biomeId].deskBase);
    const res = buildWelcomeBookShowcase(
      this.stageGroup,
      this.terrainGroup,
      this.overlayCtrl.showcaseOverlayGroup,
      this.unitsGroup,
      mats,
      this.stageDisposables,
      biomeId
    );
    this.boardCols = res.cols;
    this.boardRows = res.rows;
    this.maxPanOffset = 6;
    this.dioramaAnimItems = res.animatedItems;
    this.riverAnimItems = res.riverAnimItems;
    this.ensureMacroPost();
    this.markShadowDirty();
  }

  private buildTurntableShowcase(spec: TurntableShotSpec, reuseStage = false): void {
    const prevShot = this.turntableShot;
    this.turntableShot = {
      category: spec.category,
      id: spec.id,
      faction: spec.faction ?? 'crimson',
      angle: spec.angle ?? 'front',
      biome: spec.biome ?? this.biomeOverride ?? 'default',
      yawDeg: spec.yawDeg
    };
    const biomeId = this.turntableShot.biome ?? 'default';
    this.scene.background = new THREE.Color(BIOME_DESK_WASHES[biomeId].deskBase);

    const mats = this.ensureCardstockLibrary();
    const cols = 3;
    const rows = 3;
    const stageNeedsRebuild =
      !reuseStage ||
      this.stageGroup.children.length === 0 ||
      prevShot.biome !== this.turntableShot.biome ||
      (prevShot.id === 'mud') !== (this.turntableShot.id === 'mud');

    if (stageNeedsRebuild) {
      this.clearGroup(this.stageGroup);
      disposeBucket(this.stageDisposables);
      const tiles: HexBoardTileInput[] = [];
      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          tiles.push({
            gx,
            gy,
            terrain: gx === 1 && gy === 1 && this.turntableShot.id === 'mud' ? 'mud' : 'plain',
            ownerFaction: 'neutral'
          });
        }
      }
      this.addStudioLights(this.stageGroup, cols, rows, tiles);
      const board = buildHexPopUpBookBoard({
        cols,
        rows,
        tiles,
        overlay: {
          reachableCoords: [],
          attackableCoords: [],
          zocCoords: [],
          pathCoords: []
        },
        mats,
        bucket: this.stageDisposables,
        includeDeskProps: false,
        biomeId
      });
      this.stageGroup.add(board.boardGroup);
      this.boardCols = cols;
      this.boardRows = rows;
      this.maxPanOffset = 2;
    }

    const subjectNeedsRebuild =
      !reuseStage ||
      prevShot.category !== this.turntableShot.category ||
      prevShot.id !== this.turntableShot.id ||
      prevShot.faction !== this.turntableShot.faction ||
      prevShot.yawDeg !== this.turntableShot.yawDeg;

    if (subjectNeedsRebuild) {
      this.clearGroup(this.terrainGroup);
      this.clearGroup(this.unitsGroup);
      this.clearGroup(this.bossGroup);
      disposeBucket(this.terrainDisposables);
      disposeBucket(this.unitDisposables);
      disposeBucket(this.bossDisposables);

      const bounds = getBoardWorldBounds(cols, rows);
      const spreadHalfW = bounds.width * 0.5 + 0.48;
      const center = hexToWorld(1, 1, cols, rows);
      const surfaceY = sampleMildBookArchY(center.wx, spreadHalfW) + HEX_SLAB_HEIGHT + 0.018;
      const faction = this.turntableShot.faction ?? 'crimson';
      const yawRad = ((this.turntableShot.yawDeg ?? 0) * Math.PI) / 180;

      let subjectRoot: THREE.Object3D;
      if (this.turntableShot.category === 'terrain') {
        const kind = (TURNTABLE_MODEL_INVENTORY.terrain.includes(
          this.turntableShot.id as CardstockTerrainModelKind
        )
          ? this.turntableShot.id
          : 'hq') as CardstockTerrainModelKind;
        const built = buildCardstockTerrainProp(kind, faction, mats, this.terrainDisposables, {
          occupied: false
        });
        built.root.position.set(center.wx, surfaceY, center.wz);
        built.root.rotation.y = yawRad;
        this.terrainGroup.add(built.root);
        subjectRoot = built.root;
      } else if (this.turntableShot.category === 'boss') {
        const partId = (TURNTABLE_MODEL_INVENTORY.boss.includes(this.turntableShot.id as BossPartId)
          ? this.turntableShot.id
          : 'turret') as BossPartId;
        const built = buildCardstockBossCarModel(partId, false, mats, this.bossDisposables);
        built.root.position.set(center.wx, surfaceY + 0.024, center.wz);
        built.root.rotation.y = yawRad;
        this.bossGroup.position.set(0, 0, 0);
        this.bossGroup.add(built.root);
        subjectRoot = built.root;
      } else {
        const unitType = (TURNTABLE_MODEL_INVENTORY.unit.includes(this.turntableShot.id as UnitTypeId)
          ? this.turntableShot.id
          : 'LT') as UnitTypeId;
        const built = buildCardstockUnitModel(unitType, faction, mats, this.unitDisposables, {
          countOverride: 3
        });
        built.root.position.set(center.wx, surfaceY, center.wz);
        built.hullPivot.rotation.y = HEX_DIR_ANGLES_RAD[0] + yawRad;
        this.unitsGroup.add(built.root);
        subjectRoot = built.root;
      }
      subjectRoot.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(subjectRoot);
      const size = new THREE.Vector3();
      const boxCenter = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(boxCenter);
      const halfSpan = Math.max(0.38, Math.hypot(size.x * 0.5, size.y * 0.5, size.z * 0.5));
      this.turntableSubjectMetrics = {
        centerY: Number.isFinite(boxCenter.y) ? boxCenter.y : surfaceY + 0.28,
        boundRadius: Number.isFinite(halfSpan) ? halfSpan : 0.55
      };
      this.markShadowDirty();
    }

    if (typeof window !== 'undefined') {
      window.__FOLD_TURNTABLE__ = {
        setShot: (nextSpec: TurntableShotSpec) => {
          this.buildTurntableShowcase({ ...this.turntableShot, ...nextSpec }, true);
        },
        listModels: () => TURNTABLE_MODEL_INVENTORY
      };
    }

    this.ensureMacroPost();
    this.cameraDirty = true;
    this.updateCameraTransform();
  }

  private buildCatalogShowcase(): void {
    const cols = 12;
    const rows = 6;
    const tiles: TileState[][] = Array.from({ length: rows }, (_, gy) =>
      Array.from({ length: cols }, (__, gx) => ({
        terrain: gy === 3 ? ('road' as TerrainId) : ('plain' as TerrainId),
        owner: null,
        captureProgress: 0
      }))
    );
    const players: ReadonlyArray<{ readonly faction: FactionId }> = [
      { faction: 'crimson' },
      { faction: 'azure' },
      { faction: 'amber' },
      { faction: 'verdant' },
      { faction: 'soot' }
    ];
    const row0: ReadonlyArray<[TerrainId, number | null]> = [
      ['river', null],
      ['mud', null],
      ['drawbridge', null],
      ['pipe_wall', null],
      ['pipe_seam', null],
      ['forest', null],
      ['mountain', null],
      ['city', 0],
      ['factory', 1],
      ['airport', 2],
      ['com_tower', 3],
      ['hq', 4]
    ];
    row0.forEach(([t, owner], gx) => {
      tiles[0]![gx] = { terrain: t, owner, captureProgress: 0 };
    });

    this.buildHexStage(tiles, players, true);
    this.populateMatchTerrains(tiles, players, new Set(['8,0', '9,0', '4,0']), new Set(), new Set(), true);

    const row1: ReadonlyArray<[UnitTypeId, number]> = [
      ['INF', 0],
      ['EXO', 2],
      ['SCT', 1],
      ['SUP', 2],
      ['LT', 0],
      ['HOV', 1]
    ];
    const row2: ReadonlyArray<[UnitTypeId, number]> = [
      ['WLK', 0],
      ['LEV', 4],
      ['HOW', 3],
      ['KAT', 0],
      ['FLK', 3],
      ['GUN', 1]
    ];

    row1.forEach(([type, owner], idx) => {
      const gx = idx * 2 + 1;
      const yaw = HEX_DIR_ANGLES_RAD[0];
      this.addUnit3DModel(
        { id: `c1_${idx}`, type, owner, pos: { x: gx, y: 2 }, hp: 100, acted: false },
        players[owner]!.faction,
        cols,
        rows,
        true,
        { hullYawOverride: yaw, turretYawOverride: yaw }
      );
    });
    row2.forEach(([type, owner], idx) => {
      const gx = idx * 2 + 1;
      const yaw = HEX_DIR_ANGLES_RAD[0];
      this.addUnit3DModel(
        { id: `c2_${idx}`, type, owner, pos: { x: gx, y: 4 }, hp: 100, acted: false },
        players[owner]!.faction,
        cols,
        rows,
        true,
        { hullYawOverride: yaw, turretYawOverride: yaw }
      );
    });
    this.ensureMacroPost();
    this.markShadowDirty();
  }

  public resetMatchOrientations(): void {
    this.unitOrientations.clear();
    this.recordedHopUnits.clear();
  }

  public recordUnitMovePath(
    unitId: string,
    path: readonly Coord[],
    stepDurationSec?: number
  ): void {
    this.updateUnitOrientationSilent(unitId, path);
    if (path.length < 2) {
      return;
    }
    this.recordedHopUnits.add(unitId);
    this.fxPool.triggerMoveHop(unitId, path, stepDurationSec);
  }

  public updateUnitOrientationSilent(
    unitId: string,
    path: readonly Coord[],
    targetCoord?: Coord
  ): void {
    let hullYaw: number | null = null;
    if (path.length >= 2) {
      const a = path[path.length - 2]!;
      const b = path[path.length - 1]!;
      const aw = hexToWorld(a.x, a.y, this.boardCols, this.boardRows);
      const bw = hexToWorld(b.x, b.y, this.boardCols, this.boardRows);
      const dx = bw.wx - aw.wx;
      const dz = bw.wz - aw.wz;
      if (Math.hypot(dx, dz) > 1e-4) {
        hullYaw = Math.atan2(dx, dz);
      }
    }
    const existing = this.unitOrientations.get(unitId);
    const resolvedHull = hullYaw ?? existing?.hullYaw;
    let turretYaw = resolvedHull;
    if (targetCoord) {
      const origin = path[path.length - 1] ?? targetCoord;
      const ow = hexToWorld(origin.x, origin.y, this.boardCols, this.boardRows);
      const tw = hexToWorld(targetCoord.x, targetCoord.y, this.boardCols, this.boardRows);
      const dx = tw.wx - ow.wx;
      const dz = tw.wz - ow.wz;
      if (Math.hypot(dx, dz) > 1e-4) {
        turretYaw = Math.atan2(dx, dz);
      }
    }
    if (resolvedHull !== undefined && turretYaw !== undefined) {
      this.unitOrientations.set(unitId, { hullYaw: resolvedHull, turretYaw });
    }
  }

  public updateOverlayOnly(state: GameState, overlay: MatchRenderOverlay): void {
    if (this.viewMode !== 'match' || !this.matchState) {
      return;
    }
    this.lastActiveMotionMs = typeof performance !== 'undefined' ? performance.now() : 0;
    this.rebuildMatchOverlays(state, overlay);
  }

  public updateCursorOnly(coord: Coord | null): void {
    if (this.viewMode !== 'match' || !this.matchState) {
      return;
    }
    this.focalOverrideCoord = coord;
    this.updateCursorMesh(this.matchState, coord);
    this.lastActiveMotionMs = typeof performance !== 'undefined' ? performance.now() : 0;
  }

  public setMatchState(state: GameState, overlay: MatchRenderOverlay): void {
    this.lastActiveMotionMs = typeof performance !== 'undefined' ? performance.now() : 0;
    const prevState = this.matchState;
    this.matchState = state;

    const actionableCoords = getActionableBuildingCoords(state);
    const actionableSet = new Set(actionableCoords.map((c) => `${c.x},${c.y}`));
    const actionableKey = [...actionableSet].sort().join(';');
    const pending = overlay.pendingUnitOverride ?? null;
    const peekSet = computePeekBuildingCoords(state, pending);
    const peekKey = [...peekSet].sort().join(';');
    const occupiedSet = new Set<string>();
    for (const u of state.units) {
      if (u.loadedInId) continue;
      const pos = pending && pending.unitId === u.id ? pending.pos : u.pos;
      occupiedSet.add(`${pos.x},${pos.y}`);
    }
    if (state.boss) {
      for (const part of state.boss.parts) {
        for (const pc of getBossPartCoords(state.boss.railRow, part)) {
          occupiedSet.add(`${pc.x},${pc.y}`);
        }
      }
    }
    const occupiedKey = [...occupiedSet].sort().join(';');
    const bossStageKey = state.boss
      ? `${state.boss.railRow}:${state.boss.targetStationX}:${state.width}`
      : '';

    const pendingKey = pending
      ? `${pending.unitId}:${pending.pos.x},${pending.pos.y}:${pending.hullYaw ?? ''}:${pending.turretYaw ?? ''}`
      : '';
    const powerAvail = getPowerAvailability(state, state.activePlayer);
    const activeP = state.players[state.activePlayer];
    const powerReadyKey = `${state.activePlayer}:${powerAvail.copReady ? 1 : 0}${powerAvail.scopReady ? 1 : 0}${powerAvail.tagReady ? 1 : 0}:${activeP?.primaryCo ?? ''}:${activeP?.secondaryCo ?? ''}`;

    const sizeChanged =
      !prevState || prevState.width !== state.width || prevState.height !== state.height;

    const capturingFactionMap = new Map<string, FactionId>();
    for (const u of state.units) {
      if (u.loadedInId) continue;
      const tile = state.tiles[u.pos.y]?.[u.pos.x];
      if (tile && tile.captureProgress > 0) {
        const uf = state.players[u.owner]?.faction;
        if (uf) {
          capturingFactionMap.set(`${u.pos.x},${u.pos.y}`, uf);
        }
      }
    }

    if (this.viewMode !== 'match' || sizeChanged) {
      this.viewMode = 'match';
      this.panOffsetX = 0;
      this.panOffsetZ = 0;
      this.targetPanOffsetX = 0;
      this.targetPanOffsetZ = 0;
      this.autoFocusActive = false;
      this.targetZoomFactor = this.zoom;
      this.currentZoomFactor = this.zoom;
      this.clearWorldAll();
      this.matchState = state;
      this.buildHexStage(state.tiles, state.players, true);
      this.lastBossStageKey = bossStageKey;
      this.populateMatchTerrains(
        state.tiles,
        state.players,
        actionableSet,
        peekSet,
        occupiedSet,
        true,
        capturingFactionMap
      );
      this.populateMatchUnits(state, pending);
      this.populateMatchBoss(state);
      this.rebuildMatchOverlays(state, overlay);
      this.updateFogPeelTransitions(state, overlay.fogCoords ?? [], false);
      this.ensureMacroPost();
      this.lastMatchTiles = state.tiles;
      this.lastMatchUnits = state.units;
      this.lastActionableKey = actionableKey;
      this.lastPeekKey = peekKey;
      this.lastOccupiedKey = occupiedKey;
      this.lastPendingKey = pendingKey;
      this.lastPowerReadyKey = powerReadyKey;
      this.updateCameraTransform();
      return;
    }

    const tilesChanged = this.lastMatchTiles !== state.tiles;
    const capturedKeys = new Set<string>();
    if (tilesChanged && prevState) {
      let raisedIdx = 0;
      for (let gy = 0; gy < state.height; gy++) {
        for (let gx = 0; gx < state.width; gx++) {
          const prevTile = prevState.tiles[gy]?.[gx];
          const nextTile = state.tiles[gy]?.[gx];
          const prevT = prevTile?.terrain;
          const nextT = nextTile?.terrain;
          if (prevT !== 'mountain' && nextT === 'mountain') {
            const spring = new FlapSpring({ p: 0, size: 0.54, jitter: (raisedIdx % 3) - 1, delaySec: raisedIdx * 0.05 });
            spring.set(1);
            this.terrainFlapSprings.set(`${gx},${gy}`, spring);
            raisedIdx += 1;
          }
          if (prevTile && nextTile && prevTile.owner !== nextTile.owner && nextTile.owner !== null) {
            capturedKeys.add(`${gx},${gy}`);
          }
        }
      }
    }
    const stageBiomeKey = this.biomeOverride ?? resolveBiomeDeskId(state.campaign?.regionId);
    if (tilesChanged || bossStageKey !== this.lastBossStageKey || stageBiomeKey !== this.lastStageBiomeKey) {
      this.buildHexStage(state.tiles, state.players, true);
      this.lastBossStageKey = bossStageKey;
      this.populateMatchTerrains(
        state.tiles,
        state.players,
        actionableSet,
        peekSet,
        occupiedSet,
        true,
        capturingFactionMap,
        capturedKeys
      );
      this.lastMatchTiles = state.tiles;
      this.lastActionableKey = actionableKey;
      this.lastPeekKey = peekKey;
      this.lastOccupiedKey = occupiedKey;
      this.overlayCtrl.resetCacheKeys();
    } else if (
      this.lastActionableKey !== actionableKey ||
      this.lastPeekKey !== peekKey ||
      this.lastOccupiedKey !== occupiedKey
    ) {
      this.populateMatchTerrains(
        state.tiles,
        state.players,
        actionableSet,
        peekSet,
        occupiedSet,
        false,
        capturingFactionMap
      );
      this.lastActionableKey = actionableKey;
      this.lastPeekKey = peekKey;
      this.lastOccupiedKey = occupiedKey;
    }

    const unitsChanged = this.lastMatchUnits !== state.units;
    const pendingChanged = this.lastPendingKey !== pendingKey;
    const powerReadyChanged = this.lastPowerReadyKey !== powerReadyKey;
    if (tilesChanged || unitsChanged || powerReadyChanged) {
      if (prevState && prevState.units !== state.units && !pending) {
        const prevUnitIds = new Set(prevState.units.map((u) => u.id));
        let spawnIdx = 0;
        for (const u of state.units) {
          if (u.loadedInId) continue;
          if (!prevUnitIds.has(u.id)) {
            const spring = new FlapSpring({
              p: 0,
              size: u.isCoVehicle ? 0.58 : 0.44,
              jitter: (spawnIdx % 5) - 2,
              delaySec: spawnIdx * 0.048
            });
            spring.set(1);
            this.unitFlapSprings.set(u.id, spring);
            spawnIdx += 1;
          }
          if (this.recordedHopUnits.has(u.id)) {
            this.recordedHopUnits.delete(u.id);
            continue;
          }
          const prevU = prevState.units.find((p) => p.id === u.id);
          if (prevU && (prevU.pos.x !== u.pos.x || prevU.pos.y !== u.pos.y)) {
            this.recordUnitMovePath(u.id, [prevU.pos, u.pos]);
            this.recordedHopUnits.delete(u.id);
          }
        }
      }
      this.populateMatchUnits(state, pending);
      this.lastMatchUnits = state.units;
      this.lastPendingKey = pendingKey;
      this.lastPowerReadyKey = powerReadyKey;
    } else if (pendingChanged) {
      if (!this.applyPendingUnitOverrideInPlace(state, pending)) {
        this.populateMatchUnits(state, pending);
      }
      this.lastPendingKey = pendingKey;
    }

    this.populateMatchBoss(state);
    this.rebuildMatchOverlays(state, overlay);
    this.updateFogPeelTransitions(state, overlay.fogCoords ?? [], true);
  }

  private sampleRailSurfaceY(
    tiles: readonly (readonly TileState[])[],
    worldX: number,
    railRow: number
  ): number {
    const rows = tiles.length;
    const cols = tiles[0]?.length ?? 1;
    const bounds = getBoardWorldBounds(cols, rows);
    const fx = worldX + bounds.xOffset - ((railRow & 1) !== 0 ? 0.5 : 0);
    const x0 = Math.max(0, Math.min(cols - 1, Math.floor(fx)));
    const x1 = Math.max(0, Math.min(cols - 1, Math.ceil(fx)));
    const t = Math.max(0, Math.min(1, fx - Math.floor(fx)));
    const y0 = this.computeSurfaceBaseY(tiles, x0, railRow);
    const y1 = this.computeSurfaceBaseY(tiles, x1, railRow);
    return y0 + (y1 - y0) * t;
  }

  private populateMatchBoss(state: GameState): void {
    const boss = state.boss;
    if (!boss) {
      if (this.lastBossPartStateKey !== '') {
        this.clearGroup(this.bossGroup);
        disposeBucket(this.bossDisposables);
        this.bossCarRecords.clear();
        this.bossPickTargets3D = [];
        this.bossHasInitializedHead = false;
        this.lastBossPartStateKey = '';
      }
      return;
    }

    const trainHeadX = boss.parts[0].headX;
    const headW = hexToWorld(trainHeadX, boss.railRow, state.width, state.height);
    this.bossTargetHeadX = headW.wx;
    if (!this.bossHasInitializedHead) {
      this.bossVisualHeadX = headW.wx;
      this.bossHasInitializedHead = true;
    }
    this.bossGroup.position.set(this.bossVisualHeadX, 0, 0);

    const turretPart = boss.parts.find((p) => p.id === 'turret');
    if (boss.telegraphCenter && turretPart) {
      const turretW = hexToWorld(turretPart.headX, boss.railRow, state.width, state.height);
      const tcW = hexToWorld(boss.telegraphCenter.x, boss.telegraphCenter.y, state.width, state.height);
      this.bossTurretTargetYaw = Math.atan2(tcW.wx - (turretW.wx + 0.5), tcW.wz - turretW.wz);
    } else {
      this.bossTurretTargetYaw = -Math.PI * 0.5;
    }

    const partStateKey = boss.parts
      .map((p) => `${p.id}:${p.hp <= 0 ? 'wreck' : 'ok'}:${p.headX}:${boss.railRow}`)
      .join('|');
    if (partStateKey === this.lastBossPartStateKey) {
      return;
    }
    this.lastBossPartStateKey = partStateKey;

    this.clearGroup(this.bossGroup);
    disposeBucket(this.bossDisposables);
    this.bossCarRecords.clear();
    this.bossPickTargets3D = [];
    const mats = this.ensureCardstockLibrary();

    for (const part of boss.parts) {
      const destroyed = part.hp <= 0;
      const built = buildCardstockBossCarModel(part.id, destroyed, mats, this.bossDisposables);
      const relX = part.headX - trainHeadX + 0.5;
      const railZ = headW.wz;
      const surfY = this.sampleRailSurfaceY(state.tiles, this.bossVisualHeadX + relX, boss.railRow);
      built.root.position.set(relX, surfY + 0.024, railZ);
      if (built.turretPivot) {
        built.turretPivot.rotation.y = this.bossTurretTargetYaw;
      }
      this.bossGroup.add(built.root);
      this.bossCarRecords.set(part.id, {
        partId: part.id,
        destroyed,
        built,
        relX,
        railZ
      });

      for (const pc of getBossPartCoords(boss.railRow, part)) {
        const pcW = hexToWorld(pc.x, pc.y, state.width, state.height);
        this.bossPickTargets3D.push({
          coord: { x: pc.x, y: pc.y },
          object: built.bodyPivot,
          isAirborne: false,
          isTallTarget: true,
          worldCenter: new THREE.Vector3(pcW.wx, surfY + 0.36, pcW.wz),
          boundingRadius: 0.72
        });
      }
    }
    this.markShadowDirty();
  }

  public triggerBossBombardFx(targetCoord: Coord): void {
    const boss = this.matchState?.boss;
    const turret = boss?.parts.find((p) => p.id === 'turret');
    const srcCoord: Coord = turret
      ? { x: turret.headX, y: boss!.railRow }
      : targetCoord;
    if (boss && turret) {
      const srcW = hexToWorld(turret.headX, boss.railRow, this.boardCols, this.boardRows);
      const tgtW = hexToWorld(targetCoord.x, targetCoord.y, this.boardCols, this.boardRows);
      this.bossTurretTargetYaw = Math.atan2(tgtW.wx - (srcW.wx + 0.5), tgtW.wz - srcW.wz);
    }
    const srcSurf = this.matchState
      ? this.computeSurfaceBaseY(this.matchState.tiles, srcCoord.x, srcCoord.y)
      : 0.2;
    const tgtSurf = this.terrainSurfaceMap.get(`${targetCoord.x},${targetCoord.y}`);
    this.fxPool.triggerAttack(
      null,
      srcCoord,
      targetCoord,
      this.boardCols,
      this.boardRows,
      srcSurf + 0.55,
      { targetSurfaceY: tgtSurf?.baseY, damage: 50, weaponProfile: 'boss_cannon' }
    );
    this.fxPool.triggerDestroyConfetti(
      targetCoord,
      'soot',
      this.boardCols,
      this.boardRows,
      tgtSurf?.baseY
    );
    this.macroPost?.triggerBloomPulse(0.28, 0.52, '#FFD29D');
    this.triggerScreenShake(0.14, 0.28);
  }

  public triggerCoPowerFx(
    coord: Coord,
    faction: FactionId,
    kind: 'cop' | 'scop' | 'tag' | 'tag_relay'
  ): void {
    const surf = this.terrainSurfaceMap.get(`${coord.x},${coord.y}`);
    this.fxPool.triggerCoPowerBurst(
      coord,
      faction,
      kind,
      this.boardCols,
      this.boardRows,
      surf?.baseY
    );
    const ramp = PAPER_PALETTE.factions[faction];
    const isSuper = kind === 'scop' || kind === 'tag' || kind === 'tag_relay';
    this.macroPost?.triggerBloomPulse(
      kind === 'tag' ? 0.34 : isSuper ? 0.28 : 0.22,
      isSuper ? 0.92 : 0.68,
      ramp[2]
    );
    this.triggerScreenShake(isSuper ? 0.11 : 0.065, isSuper ? 0.30 : 0.20);
  }

  private spawnDyingUnitStandIn(
    unit: UnitState,
    faction: FactionId,
    coord: Coord,
    holdSec: number
  ): void {
    if (holdSec <= 0.02) {
      return;
    }
    const existingLive = this.builtUnitRecords.get(unit.id);
    if (existingLive) {
      existingLive.root.visible = false;
    }
    const { wx, wz } = hexToWorld(coord.x, coord.y, this.boardCols, this.boardRows);
    const surf = this.terrainSurfaceMap.get(`${coord.x},${coord.y}`);
    const baseY = surf?.baseY ?? HEX_SLAB_HEIGHT + 0.018;
    const mount = surf?.mountOffset ?? { x: 0, y: 0, z: 0, scale: 1 };
    const vhp = visualHp(unit.hp);
    const squadCount: 1 | 2 | 3 = vhp >= 7 ? 3 : vhp >= 4 ? 2 : 1;
    const bucket = createDisposableBucket();
    const mats = this.ensureCardstockLibrary();
    mats.setDefaultFogImmune(true);
    mats.setDefaultReadyPulse(false);
    let built;
    try {
      built = buildCardstockUnitModel(unit.type, faction, mats, bucket, {
        countOverride: squadCount,
        acted: false,
        coId: unit.isCoVehicle
      });
    } finally {
      mats.setDefaultFogImmune(false);
    }
    const orient = this.getOrInitUnitOrientation(unit.id, unit.owner);
    const finalX = wx + mount.x;
    const finalY = baseY + mount.y;
    const finalZ = wz + mount.z;
    built.root.position.set(finalX, finalY, finalZ);
    built.root.scale.setScalar(mount.scale);
    if (built.turretPivot) {
      built.hullPivot.rotation.y = orient.hullYaw;
      built.turretPivot.rotation.y = orient.turretYaw - orient.hullYaw;
    } else {
      built.hullPivot.rotation.y = orient.hullYaw;
    }
    this.dyingUnitsGroup.add(built.root);
    this.dyingUnitStandIns.push({
      unitId: unit.id,
      root: built.root,
      hullPivot: built.hullPivot,
      contactDecal: built.contactDecal,
      baseX: finalX,
      baseY: finalY,
      baseZ: finalZ,
      remainingSec: holdSec,
      bucket
    });
    this.markShadowDirty();
  }

  public triggerScreenShake(amp = 0.07, duration = 0.20, delaySec = 0): void {
    const activeRemainingFrac =
      this.shakeDuration > 0 && this.shakeDelay <= 0
        ? Math.max(0, 1 - this.shakeElapsed / this.shakeDuration)
        : this.shakeDuration > 0
          ? 1
          : 0;
    const currentEffectiveAmp = this.shakeAmp * activeRemainingFrac;
    if (amp >= currentEffectiveAmp || this.shakeDuration <= 0) {
      this.shakeAmp = amp;
      this.shakeDuration = duration;
      this.shakeElapsed = 0;
      this.shakeDelay = Math.max(0, delaySec);
    }
  }

  public triggerCombatFx(
    attackerUnitId: string | null,
    attackerCoord: Coord,
    targetCoord: Coord,
    destroyedTarget?: { readonly coord: Coord; readonly faction: FactionId } | null,
    destroyedAttacker?: { readonly coord: Coord; readonly faction: FactionId } | null,
    impactMeta?: {
      readonly defenderUnitId?: string | null;
      readonly attackerUnitType?: UnitTypeId | null;
      readonly attackerAmmo?: number | null;
      readonly defenderUnitType?: UnitTypeId | null;
      readonly defenderAmmo?: number | null;
      readonly isIndirect?: boolean;
      readonly aimLeadSec?: number;
      readonly damage?: number;
      readonly counterDamage?: number;
      readonly moveDelaySec?: number;
      readonly attackerFireSec?: number;
      readonly defenderHitSec?: number;
      readonly counterFireSec?: number | null;
      readonly attackerHitSec?: number | null;
      readonly destroyedTargetUnit?: UnitState | null;
      readonly destroyedAttackerUnit?: UnitState | null;
    }
  ): void {
    const atkW = hexToWorld(attackerCoord.x, attackerCoord.y, this.boardCols, this.boardRows);
    const tgtW = hexToWorld(targetCoord.x, targetCoord.y, this.boardCols, this.boardRows);
    const dx = tgtW.wx - atkW.wx;
    const dz = tgtW.wz - atkW.wz;
    const atkFireSec = Math.max(0, impactMeta?.attackerFireSec ?? impactMeta?.moveDelaySec ?? 0);
    const defHitSec = Math.max(
      atkFireSec + 0.075,
      impactMeta?.defenderHitSec ?? atkFireSec + 0.16
    );
    const atkImpactOffset = Math.max(0.075, defHitSec - atkFireSec);
    if (attackerUnitId && Math.hypot(dx, dz) > 1e-4) {
      const aimYaw = Math.atan2(dx, dz);
      this.unitOrientations.set(attackerUnitId, {
        hullYaw: aimYaw,
        turretYaw: aimYaw
      });
    }
    const atkSurf = this.terrainSurfaceMap.get(`${attackerCoord.x},${attackerCoord.y}`);
    const atkY = atkSurf ? atkSurf.baseY + atkSurf.mountOffset.y : undefined;
    const tgtSurf = this.terrainSurfaceMap.get(`${targetCoord.x},${targetCoord.y}`);
    const tgtY = tgtSurf ? tgtSurf.baseY + tgtSurf.mountOffset.y : undefined;
    const atkProfile: WeaponFxProfile | undefined =
      impactMeta?.attackerUnitType !== undefined
        ? resolveWeaponFxProfile(
            impactMeta.attackerUnitType,
            impactMeta.attackerAmmo,
            Boolean(impactMeta.isIndirect)
          )
        : undefined;
    this.fxPool.triggerAttack(
      attackerUnitId,
      attackerCoord,
      targetCoord,
      this.boardCols,
      this.boardRows,
      atkY,
      {
        defenderUnitId: impactMeta?.defenderUnitId ?? null,
        targetSurfaceY: tgtY,
        damage: impactMeta?.damage,
        delaySec: atkFireSec,
        impactDelayOffsetSec: atkImpactOffset,
        weaponProfile: atkProfile,
        aimLeadSec: impactMeta?.aimLeadSec ?? 0
      }
    );
    const counterFireSec =
      (impactMeta?.counterDamage ?? 0) > 0
        ? Math.max(defHitSec + 0.12, impactMeta?.counterFireSec ?? defHitSec + 0.36)
        : null;
    const atkHitSec =
      counterFireSec !== null
        ? Math.max(counterFireSec + 0.075, impactMeta?.attackerHitSec ?? counterFireSec + 0.18)
        : null;
    if (counterFireSec !== null && atkHitSec !== null) {
      const defUnitId = impactMeta?.defenderUnitId ?? null;
      if (defUnitId && Math.hypot(dx, dz) > 1e-4) {
        const counterYaw = Math.atan2(-dx, -dz);
        this.unitOrientations.set(defUnitId, {
          hullYaw: counterYaw,
          turretYaw: counterYaw
        });
      }
      const defProfile: WeaponFxProfile | undefined =
        impactMeta?.defenderUnitType !== undefined
          ? resolveWeaponFxProfile(impactMeta.defenderUnitType, impactMeta.defenderAmmo, false)
          : undefined;
      this.fxPool.triggerAttack(
        defUnitId,
        targetCoord,
        attackerCoord,
        this.boardCols,
        this.boardRows,
        tgtY,
        {
          defenderUnitId: attackerUnitId,
          targetSurfaceY: atkY,
          damage: impactMeta?.counterDamage,
          delaySec: counterFireSec,
          impactDelayOffsetSec: Math.max(0.075, atkHitSec - counterFireSec),
          weaponProfile: defProfile,
          aimLeadSec: 0
        }
      );
    }
    const isHeavy =
      Boolean(destroyedTarget || destroyedAttacker) ||
      (impactMeta?.damage ?? 0) >= 45 ||
      atkProfile === 'artillery_arc' ||
      atkProfile === 'rocket_salvo' ||
      atkProfile === 'boss_cannon';
    this.triggerScreenShake(isHeavy ? 0.125 : 0.068, isHeavy ? 0.27 : 0.18, defHitSec);
    if (isHeavy) {
      this.macroPost?.triggerBloomPulse(
        destroyedTarget || destroyedAttacker ? 0.26 : 0.18,
        destroyedTarget || destroyedAttacker ? 0.48 : 0.34,
        '#FFE4B8'
      );
    }
    if (destroyedTarget) {
      this.fxPool.triggerDestroyConfetti(
        destroyedTarget.coord,
        destroyedTarget.faction,
        this.boardCols,
        this.boardRows,
        tgtSurf?.baseY,
        defHitSec
      );
      this.fxPool.triggerScorchRemnant(
        destroyedTarget.coord,
        this.boardCols,
        this.boardRows,
        tgtSurf?.baseY,
        defHitSec + 0.04
      );
      if (impactMeta?.destroyedTargetUnit) {
        this.spawnDyingUnitStandIn(
          impactMeta.destroyedTargetUnit,
          destroyedTarget.faction,
          destroyedTarget.coord,
          defHitSec + 0.005
        );
      }
    }
    if (destroyedAttacker) {
      const atkDeathDelay = atkHitSec ?? defHitSec;
      this.fxPool.triggerDestroyConfetti(
        destroyedAttacker.coord,
        destroyedAttacker.faction,
        this.boardCols,
        this.boardRows,
        atkY,
        atkDeathDelay
      );
      this.fxPool.triggerScorchRemnant(
        destroyedAttacker.coord,
        this.boardCols,
        this.boardRows,
        atkSurf?.baseY,
        atkDeathDelay + 0.04
      );
      if (impactMeta?.destroyedAttackerUnit) {
        this.spawnDyingUnitStandIn(
          impactMeta.destroyedAttackerUnit,
          destroyedAttacker.faction,
          destroyedAttacker.coord,
          atkDeathDelay
        );
      }
    }
  }

  public screenToGrid(
    clientX: number,
    clientY: number,
    modeHint: PickModeHint = 'idle',
    validTargets?: ReadonlySet<string>
  ): Coord | null {
    if (this.viewMode !== 'match' || !this.matchState) {
      return null;
    }
    let ndcX: number;
    let ndcY: number;
    if (isPortraitViewport(window.innerWidth, window.innerHeight)) {
      const logical = getLogicalLandscapeSize(window.innerWidth, window.innerHeight);
      const width = this.canvas.clientWidth || logical.width;
      const height = this.canvas.clientHeight || logical.height;
      if (width <= 0 || height <= 0) {
        return null;
      }
      ndcX = (clientX / width) * 2 - 1;
      ndcY = -(clientY / height) * 2 + 1;
    } else {
      if (!this.cachedCanvasRect || this.cachedCanvasRect.width <= 0) {
        this.cachedCanvasRect = this.canvas.getBoundingClientRect();
      }
      const rect = this.cachedCanvasRect;
      if (rect.width <= 0 || rect.height <= 0) {
        return null;
      }
      ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    }
    this.raycaster.setFromCamera(this.ndcScratch.set(ndcX, ndcY), this.camera);

    return pickPaperGrid(this.raycaster.ray, {
      cols: this.matchState.width,
      rows: this.matchState.height,
      modeHint,
      validTargetKeys: validTargets,
      unitTargets3D:
        this.bossPickTargets3D.length > 0
          ? [...this.pickTargets3D, ...this.bossPickTargets3D]
          : this.pickTargets3D
    });
  }

  public projectGridToScreen(
    gx: number,
    gy: number,
    yLayers = 4
  ): { readonly x: number; readonly y: number } {
    const cols = this.boardCols;
    const rows = this.boardRows;
    const { wx, wz } = hexToWorld(gx, gy, cols, rows);
    const surf = this.terrainSurfaceMap.get(`${gx},${gy}`);
    const baseSurfaceY = surf?.baseY ?? HEX_SLAB_HEIGHT + 0.018;
    const mountY = surf?.mountOffset.y ?? 0;
    const worldY = baseSurfaceY + mountY + Math.max(0, (yLayers - 2) * LAYER_TO_WORLD_Y);
    const world = this.projScratch.set(wx, worldY, wz);
    world.project(this.camera);

    const logical = getLogicalLandscapeSize(window.innerWidth, window.innerHeight);
    const width =
      this.canvas.clientWidth || (logical.isPortrait ? logical.width : this.cachedCanvasRect?.width || logical.width);
    const height =
      this.canvas.clientHeight || (logical.isPortrait ? logical.height : this.cachedCanvasRect?.height || logical.height);
    return {
      x: (world.x * 0.5 + 0.5) * width,
      y: (-world.y * 0.5 + 0.5) * height
    };
  }

  public setViewMode(mode: SceneViewMode): void {
    if (this.viewMode === mode) {
      return;
    }
    this.viewMode = mode;
    const modeBiome = this.biomeOverride ?? 'default';
    this.scene.background = new THREE.Color(BIOME_DESK_WASHES[modeBiome].deskBase);
    this.panOffsetX = 0;
    this.panOffsetZ = 0;
    this.targetPanOffsetX = 0;
    this.targetPanOffsetZ = 0;
    this.autoFocusActive = false;
    this.attractActive = false;
    this.attractWeight = 0;
    this.transitionCamRateOverride = null;
    this.battleDive = null;
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;

    if (mode !== 'match') {
      this.zoom = 1;
    } else {
      this.parallaxX = 0;
      this.parallaxY = 0;
      const logical = getLogicalLandscapeSize(window.innerWidth, window.innerHeight);
      const isNarrow = logical.width < 960 || logical.height < 500;
      this.zoom = isNarrow ? 1 : 2;
    }
    this.currentZoomFactor = this.zoom;
    this.targetZoomFactor = this.zoom;
    if (mode !== 'match') {
      this.rebuildShowcase();
    } else {
      this.clearWorldAll();
    }
    this.cameraDirty = true;
    this.updateCameraTransform();
    this.macroPost?.markGtaoDirty();
  }

  public isWelcomeAttractActive(): boolean {
    return this.attractActive;
  }

  public setWelcomeAttractMode(active: boolean, snap = false): void {
    this.attractActive = active;
    if (active) {
      this.autoFocusActive = false;
      this.transitionCamRateOverride = null;
      if (snap) {
        this.attractElapsedSec = 0;
        this.attractWeight = 1;
        const pose = sampleAttractCameraPose(0);
        this.panOffsetX = pose.panX;
        this.panOffsetZ = pose.panZ;
        this.targetPanOffsetX = pose.panX;
        this.targetPanOffsetZ = pose.panZ;
        this.currentZoomFactor = pose.zoomFactor;
        this.targetZoomFactor = pose.zoomFactor;
        this.currentPitchDeg = pose.pitchDeg;
        this.targetPitchDeg = DEFAULT_PITCH_DEG;
        this.currentPeekYawDeg = pose.yawDeg;
        this.targetPeekYawDeg = pose.yawDeg;
        this.currentFocalDist = 0;
        this.updateCameraTransform();
      } else {
        this.cameraDirty = true;
      }
    } else if (snap) {
      this.attractWeight = 0;
      this.transitionCamRateOverride = null;
      this.cameraDirty = true;
      this.updateCameraTransform();
    }
  }

  public exitWelcomeAttractToMenu(panX: number, panZ: number, zoomFactor = 1): void {
    this.attractActive = false;
    this.autoFocusActive = false;
    this.zoom = 1;
    this.targetZoomFactor = Math.max(1, Math.min(3, zoomFactor));
    this.targetPanOffsetX = Math.max(-this.maxPanOffset, Math.min(this.maxPanOffset, panX));
    this.targetPanOffsetZ = Math.max(-this.maxPanOffset, Math.min(this.maxPanOffset, panZ));
    this.targetPitchDeg = DEFAULT_PITCH_DEG;
    this.targetPeekYawDeg = DEFAULT_YAW_DEG;
    this.transitionCamRateOverride = 4.6;
    this.cameraDirty = true;
    this.onYawChange?.(DEFAULT_YAW_DEG);
    this.onPitchChange?.(DEFAULT_PITCH_DEG);
  }

  public setTurnPaused(paused: boolean): void {
    this.turnPaused = paused;
  }

  /**
   * 演出镜头平滑拉远至整张立体书全局（用于开局、回合转换、胜负终局仪式感）。
   */
  public beginOverviewPullback(opts?: {
    readonly zoomFactor?: number;
    readonly pitchDeg?: CameraPitch;
    readonly rate?: number;
  }): void {
    if (this.attractActive || this.viewMode !== 'match') {
      return;
    }
    this.autoFocusActive = false;
    this.battleDive = null;
    this.targetZoomFactor = Math.max(0.76, Math.min(1.05, opts?.zoomFactor ?? 0.84));
    this.targetPanOffsetX = 0;
    this.targetPanOffsetZ = 0;
    this.targetPeekYawDeg = DEFAULT_YAW_DEG;
    if (opts?.pitchDeg) {
      this.targetPitchDeg = opts.pitchDeg;
    }
    this.transitionCamRateOverride = opts?.rate ?? 4.8;
    this.cameraDirty = true;
  }

  /**
   * 从全局拉远镜头平滑重新推近并聚焦到指定世界坐标上的行动单位。
   */
  public focusActiveUnitAfterPullback(
    panX: number,
    panZ: number,
    zoomFactorOverride?: number | null,
    rate = 5.8
  ): void {
    if (this.attractActive || this.viewMode !== 'match') {
      return;
    }
    const targetZoom =
      zoomFactorOverride !== undefined && zoomFactorOverride !== null
        ? Math.max(1, Math.min(3, zoomFactorOverride))
        : this.zoom;
    this.targetZoomFactor = targetZoom;
    this.targetPanOffsetX = Math.max(-this.maxPanOffset, Math.min(this.maxPanOffset, panX));
    this.targetPanOffsetZ = Math.max(-this.maxPanOffset, Math.min(this.maxPanOffset, panZ));
    this.targetPitchDeg = DEFAULT_PITCH_DEG;
    this.transitionCamRateOverride = rate;
    this.cameraDirty = true;
  }

  /**
   * 真 3D Walk-In 战地俯冲机位：从高空战术俯视平滑压低推近至攻防连线的 3/4 过肩侧机位，
   * 自动避开山脉/高层建筑更密集的一侧，并在结算后无缝拉回原机位。
   */
  public beginBattleDiveCamera(
    attackerCoord: Coord,
    targetCoord: Coord,
    opts?: {
      readonly isIndirect?: boolean;
      readonly diveDurationSec?: number;
      readonly returnDurationSec?: number;
    }
  ): void {
    if (this.attractActive || this.viewMode !== 'match') {
      return;
    }
    const atkW = hexToWorld(attackerCoord.x, attackerCoord.y, this.boardCols, this.boardRows);
    const tgtW = hexToWorld(targetCoord.x, targetCoord.y, this.boardCols, this.boardRows);
    const dx = tgtW.wx - atkW.wx;
    const dz = tgtW.wz - atkW.wz;
    const distWorld = Math.max(0.6, Math.hypot(dx, dz));
    const isIndirect = Boolean(opts?.isIndirect) || distWorld > 1.9;

    const midX = atkW.wx * 0.44 + tgtW.wx * 0.56;
    const midZ = atkW.wz * 0.44 + tgtW.wz * 0.56;

    const fromPanX = this.battleDive ? this.battleDive.fromPanX : this.panOffsetX;
    const fromPanZ = this.battleDive ? this.battleDive.fromPanZ : this.panOffsetZ;
    const fromZoomFactor = this.battleDive ? this.battleDive.fromZoomFactor : this.currentZoomFactor;
    const fromPitchDeg = this.battleDive ? this.battleDive.fromPitchDeg : this.currentPitchDeg;
    const fromYawDeg = this.battleDive ? this.battleDive.fromYawDeg : this.currentPeekYawDeg;

    // 选攻防连线后侧左右两个 3/4 过肩候选机位，避开高障碍地形一侧并走最短旋转角
    const behindYawDeg = (Math.atan2(-dx, -dz) * 180) / Math.PI;
    const candA = behindYawDeg - 54;
    const candB = behindYawDeg + 54;
    const normDelta = (targetDeg: number, baseDeg: number): number => {
      let d = (targetDeg - baseDeg) % 360;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      return d;
    };
    const sampleSideObstruction = (yawDeg: number): number => {
      const rad = (yawDeg * Math.PI) / 180;
      const sx = Math.round((attackerCoord.x + targetCoord.x) * 0.5 + Math.sin(rad) * 1.4);
      const sy = Math.round((attackerCoord.y + targetCoord.y) * 0.5 + Math.cos(rad) * 1.4);
      const surf = this.terrainSurfaceMap.get(`${sx},${sy}`);
      return surf ? surf.baseY : 0;
    };
    const obsA = sampleSideObstruction(candA);
    const obsB = sampleSideObstruction(candB);
    const deltaA = normDelta(candA, fromYawDeg);
    const deltaB = normDelta(candB, fromYawDeg);
    let chosenDelta: number;
    if (Math.abs(obsA - obsB) > 0.16) {
      chosenDelta = obsA < obsB ? deltaA : deltaB;
    } else {
      chosenDelta = Math.abs(deltaA) <= Math.abs(deltaB) ? deltaA : deltaB;
    }
    // 限制单次俯冲旋转幅度，兼顾电影过肩构图与防眩晕
    const clampedDelta = Math.max(-68, Math.min(68, chosenDelta));
    const targetYawDeg = fromYawDeg + clampedDelta;

    const targetPitchDeg = isIndirect ? 28 : 23.5;
    const targetZoomFactor = isIndirect
      ? Math.max(1.62, Math.min(2.15, 3.35 / Math.max(1.45, distWorld * 0.55)))
      : Math.max(Math.min(2.65, fromZoomFactor * 1.15), 2.35);

    const curPanX = this.battleDive ? this.battleDive.curPanX : this.panOffsetX;
    const curPanZ = this.battleDive ? this.battleDive.curPanZ : this.panOffsetZ;
    const curZoomFactor = this.battleDive ? this.battleDive.curZoomFactor : this.currentZoomFactor;
    const curPitchDeg = this.battleDive ? this.battleDive.curPitchDeg : this.currentPitchDeg;
    const curYawDeg = this.battleDive ? this.battleDive.curYawDeg : this.currentPeekYawDeg;

    this.battleDive = {
      phase: 'diving',
      elapsedSec: 0,
      diveDurationSec: Math.max(0.16, opts?.diveDurationSec ?? 0.30),
      returnDurationSec: Math.max(0.14, opts?.returnDurationSec ?? 0.28),
      fromPanX,
      fromPanZ,
      fromZoomFactor,
      fromPitchDeg,
      fromYawDeg,
      targetPanX: midX,
      targetPanZ: midZ,
      targetZoomFactor,
      targetPitchDeg,
      targetYawDeg,
      shiftStartPanX: midX,
      shiftStartPanZ: midZ,
      shiftStartYawDeg: targetYawDeg,
      shiftElapsedSec: 0,
      shiftDurationSec: 0,
      curPanX,
      curPanZ,
      curZoomFactor,
      curPitchDeg,
      curYawDeg,
      retStartPanX: curPanX,
      retStartPanZ: curPanZ,
      retStartZoomFactor: curZoomFactor,
      retStartPitchDeg: curPitchDeg,
      retStartYawDeg: curYawDeg
    };
    this.cameraDirty = true;
  }

  /**
   * 反击阶段镜头重心微调：焦点由防御方微移向原进攻方，并轻转约 11° 呈现电影级反打机位。
   */
  public shiftBattleDiveCameraForCounter(defenderCoord: Coord, attackerCoord: Coord): void {
    const dive = this.battleDive;
    if (!dive || dive.phase === 'returning') {
      return;
    }
    const defW = hexToWorld(defenderCoord.x, defenderCoord.y, this.boardCols, this.boardRows);
    const atkW = hexToWorld(attackerCoord.x, attackerCoord.y, this.boardCols, this.boardRows);
    dive.shiftStartPanX = dive.curPanX;
    dive.shiftStartPanZ = dive.curPanZ;
    dive.shiftStartYawDeg = dive.curYawDeg;
    dive.targetPanX = atkW.wx * 0.58 + defW.wx * 0.42;
    dive.targetPanZ = atkW.wz * 0.58 + defW.wz * 0.42;
    const yawDir = dive.targetYawDeg >= dive.fromYawDeg ? -1 : 1;
    dive.targetYawDeg = dive.curYawDeg + yawDir * 11;
    dive.shiftElapsedSec = 0;
    dive.shiftDurationSec = 0.24;
    this.cameraDirty = true;
  }

  /**
   * 平滑结束战地俯冲，无缝拉回战前原始视角；immediate=true 时立即恢复。
   */
  public endBattleDiveCamera(immediate = false): void {
    const dive = this.battleDive;
    if (!dive) {
      return;
    }
    if (immediate) {
      this.panOffsetX = dive.fromPanX;
      this.panOffsetZ = dive.fromPanZ;
      this.targetPanOffsetX = dive.fromPanX;
      this.targetPanOffsetZ = dive.fromPanZ;
      this.currentZoomFactor = dive.fromZoomFactor;
      this.targetZoomFactor = dive.fromZoomFactor;
      this.currentPitchDeg = dive.fromPitchDeg;
      this.currentPeekYawDeg = dive.fromYawDeg;
      this.targetPeekYawDeg = dive.fromYawDeg;
      this.battleDive = null;
      this.cameraDirty = true;
      this.updateCameraTransform();
      return;
    }
    if (dive.phase === 'returning') {
      return;
    }
    dive.phase = 'returning';
    dive.elapsedSec = 0;
    dive.retStartPanX = dive.curPanX;
    dive.retStartPanZ = dive.curPanZ;
    dive.retStartZoomFactor = dive.curZoomFactor;
    dive.retStartPitchDeg = dive.curPitchDeg;
    dive.retStartYawDeg = dive.curYawDeg;
    this.cameraDirty = true;
  }

  public isBattleDiveActive(): boolean {
    return this.battleDive !== null;
  }

  public getViewMode(): SceneViewMode {
    return this.viewMode;
  }

  public setZoom(zoom: IntegerZoom): void {
    if (this.attractActive) {
      return;
    }
    this.zoom = zoom;
    this.autoFocusActive = false;
    this.targetZoomFactor = zoom;
    if (zoom === 1) {
      this.targetPanOffsetX = 0;
      this.targetPanOffsetZ = 0;
    }
    this.cameraDirty = true;
    this.updateCameraTransform();
  }

  public getZoom(): IntegerZoom {
    return this.zoom;
  }

  public getEffectiveZoomFactor(): number {
    return this.currentZoomFactor;
  }

  public setTacticalAutoFocus(target: TacticalFocusTarget | null): void {
    if (target) {
      this.autoFocusActive = true;
      this.targetZoomFactor = Math.max(1, Math.min(3, target.zoomFactor));
      this.targetPanOffsetX = Math.max(-this.maxPanOffset, Math.min(this.maxPanOffset, target.panX));
      this.targetPanOffsetZ = Math.max(-this.maxPanOffset, Math.min(this.maxPanOffset, target.panZ));
      this.cameraDirty = true;
    } else if (this.autoFocusActive) {
      this.autoFocusActive = false;
      this.targetZoomFactor = this.zoom;
      if (this.zoom === 1) {
        this.targetPanOffsetX = 0;
        this.targetPanOffsetZ = 0;
      }
      this.cameraDirty = true;
    }
  }

  public focusWorldPoint(
    panX: number,
    panZ: number,
    zoomFactorOverride: number | null,
    desktopDeadzone = 1.6,
    snap = false
  ): void {
    const clampedX = Math.max(-this.maxPanOffset, Math.min(this.maxPanOffset, panX));
    const clampedZ = Math.max(-this.maxPanOffset, Math.min(this.maxPanOffset, panZ));
    if (zoomFactorOverride !== null) {
      this.autoFocusActive = true;
      this.targetZoomFactor = Math.max(1, Math.min(3, zoomFactorOverride));
      this.targetPanOffsetX = clampedX;
      this.targetPanOffsetZ = clampedZ;
      if (snap) {
        this.currentZoomFactor = this.targetZoomFactor;
        this.panOffsetX = clampedX;
        this.panOffsetZ = clampedZ;
        this.updateCameraTransform();
      } else {
        this.cameraDirty = true;
      }
      return;
    }
    if (snap || Math.hypot(clampedX - this.targetPanOffsetX, clampedZ - this.targetPanOffsetZ) >= desktopDeadzone) {
      this.targetPanOffsetX = clampedX;
      this.targetPanOffsetZ = clampedZ;
      if (snap) {
        this.panOffsetX = clampedX;
        this.panOffsetZ = clampedZ;
        this.updateCameraTransform();
      } else {
        this.cameraDirty = true;
      }
    }
  }

  public setMacroPostEnabled(enabled: boolean): void {
    this.macroPostEnabled = enabled;
    this.macroPost?.setEnabled(enabled);
  }

  public isMacroPostEnabled(): boolean {
    return this.macroPostEnabled;
  }

  public setContextStatusListener(cb?: (lost: boolean) => void): void {
    this.onContextStatusChange = cb;
  }

  private getPixelBudget(): number {
    if (this.qualityPreset === 'eco') return 921_600;
    if (this.qualityPreset === 'standard') return 1_150_000;
    return 2_050_000;
  }

  private getShadowMapSize(): number {
    return this.qualityPreset === 'extra' ? 2048 : 1024;
  }

  public detectHardwareRecommendedPreset(): QualityPreset {
    const gl = this.renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const glRendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent?.clientWidth ?? window.innerWidth);
    return detectRecommendedQualityPreset(glRendererName, width < 960);
  }

  public setQualityPreset(preset: QualityPreset): void {
    this.qualityPreset = preset;
    this.setMacroPostEnabled(preset !== 'eco');
    this.macroPost?.setGBufferScale(
      preset === 'standard' ? 0.65 : 0.85,
      preset === 'standard' ? 0.35 : 0.5
    );
    this.macroPost?.setExtraDetail(preset === 'extra');
    this.fxPool.setExtraSunMotesEnabled(preset === 'extra', this.boardCols, this.boardRows);
    if (this.keyLight) {
      const targetSize = this.getShadowMapSize();
      if (this.keyLight.shadow.mapSize.x !== targetSize) {
        this.keyLight.shadow.mapSize.set(targetSize, targetSize);
        this.keyLight.shadow.map?.dispose();
        this.keyLight.shadow.map = null;
        this.markShadowDirty();
      }
    }
    this.resize();
  }

  public togglePitch(): CameraPitch {
    if (this.attractActive) {
      return this.targetPitchDeg;
    }
    this.targetPitchDeg = this.targetPitchDeg === 46 ? 58 : 46;
    this.cameraDirty = true;
    this.onPitchChange?.(this.targetPitchDeg);
    return this.targetPitchDeg;
  }

  public getTargetPitchDeg(): CameraPitch {
    return this.targetPitchDeg;
  }

  public rotateStep(delta: -1 | 1): void {
    if (this.attractActive) {
      return;
    }
    // Q/E 切换 ±8° 探头斜视，再次同向或反向按回 0° 正放
    const target = delta * 8;
    this.targetPeekYawDeg = this.targetPeekYawDeg === target ? 0 : target;
    this.cameraDirty = true;
    this.onYawChange?.(this.targetPeekYawDeg);
  }

  public getTargetYawDeg(): number {
    return this.targetPeekYawDeg;
  }

  public setPointerParallax(nx: number, ny: number): void {
    // 战局模式禁用鼠标镜头微晃，避免悬停选格期间每帧唤醒 G-Buffer/GTAO 重绘与 2D 血条全量重投影
    if (this.viewMode === 'match') {
      if (this.parallaxX !== 0 || this.parallaxY !== 0) {
        this.parallaxX = 0;
        this.parallaxY = 0;
        this.cameraDirty = true;
      }
      return;
    }
    const cx = Math.max(-1, Math.min(1, nx));
    const cy = Math.max(-1, Math.min(1, ny));
    if (Math.abs(cx - this.parallaxX) > 0.012 || Math.abs(cy - this.parallaxY) > 0.012) {
      this.parallaxX = cx;
      this.parallaxY = cy;
      this.cameraDirty = true;
    }
  }

  public resetCamera(): void {
    if (this.attractActive) {
      return;
    }
    this.battleDive = null;
    this.panOffsetX = 0;
    this.panOffsetZ = 0;
    this.targetPanOffsetX = 0;
    this.targetPanOffsetZ = 0;
    this.autoFocusActive = false;
    this.targetZoomFactor = this.zoom;
    this.currentZoomFactor = this.zoom;
    this.targetPeekYawDeg = DEFAULT_YAW_DEG;
    this.currentPeekYawDeg = DEFAULT_YAW_DEG;
    this.targetPitchDeg = DEFAULT_PITCH_DEG;
    this.currentPitchDeg = DEFAULT_PITCH_DEG;
    this.parallaxX = 0;
    this.parallaxY = 0;
    this.cameraDirty = true;
    this.onYawChange?.(DEFAULT_YAW_DEG);
    this.onPitchChange?.(DEFAULT_PITCH_DEG);
    this.updateCameraTransform();
  }

  public setRenderPaused(paused: boolean): void {
    if (this.renderPaused === paused) {
      return;
    }
    this.renderPaused = paused;
    if (!paused) {
      this.macroPost?.markGtaoDirty();
    }
  }

  public panByPixels(dxPx: number, dyPx: number): void {
    if (this.attractActive) {
      return;
    }
    const height = Math.max(1, this.canvas.parentElement?.clientHeight ?? window.innerHeight);
    const width = Math.max(1, this.canvas.parentElement?.clientWidth ?? window.innerWidth);
    const activeFov = this.camera.fov;
    const radius = computeCameraDistance(
      this.boardCols,
      this.boardRows,
      width / height,
      this.currentPitchDeg,
      this.currentZoomFactor,
      true,
      activeFov
    );
    const visibleH = 2 * radius * Math.tan(((activeFov * 0.5) * Math.PI) / 180);
    const pxPerTile = height / Math.max(1, visibleH);
    const pitchSin = Math.sin((this.currentPitchDeg * Math.PI) / 180);
    const yawRad = (this.currentPeekYawDeg * Math.PI) / 180;

    const worldDx = -dxPx / pxPerTile;
    const worldDz = -dyPx / (pxPerTile * pitchSin);
    const nextX = this.panOffsetX + worldDx * Math.cos(yawRad) + worldDz * Math.sin(yawRad);
    const nextZ = this.panOffsetZ - worldDx * Math.sin(yawRad) + worldDz * Math.cos(yawRad);

    this.panOffsetX = Math.max(-this.maxPanOffset, Math.min(this.maxPanOffset, nextX));
    this.panOffsetZ = Math.max(-this.maxPanOffset, Math.min(this.maxPanOffset, nextZ));
    this.targetPanOffsetX = this.panOffsetX;
    this.targetPanOffsetZ = this.panOffsetZ;
    this.cameraDirty = true;
    this.updateCameraTransform();
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent?.clientWidth ?? window.innerWidth);
    const height = Math.max(1, parent?.clientHeight ?? window.innerHeight);

    this.renderer.setPixelRatio(
      computeEffectivePixelRatio(width, height, window.devicePixelRatio || 1, this.getPixelBudget())
    );
    this.renderer.setSize(width, height, false);
    this.cachedCanvasRect = this.canvas.getBoundingClientRect();
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.macroPost?.setSize(width, height, width < 960);
    this.cameraDirty = true;
    this.updateCameraTransform();
  }

  private computeDesiredFocalDistance(): number {
    if (this.viewMode === 'match' && this.battleDive) {
      return this.camera.position.distanceTo(
        this.focalScratch.set(this.battleDive.curPanX, 0.24, this.battleDive.curPanZ)
      );
    }
    if (this.viewMode === 'match' && this.focalOverrideCoord) {
      const { wx, wz } = hexToWorld(
        this.focalOverrideCoord.x,
        this.focalOverrideCoord.y,
        this.boardCols,
        this.boardRows
      );
      const wy =
        (this.terrainSurfaceMap.get(`${this.focalOverrideCoord.x},${this.focalOverrideCoord.y}`)?.baseY ??
          0.06) + 0.08;
      return this.camera.position.distanceTo(this.focalScratch.set(wx, wy, wz));
    }
    return this.camera.position.distanceTo(
      this.focalScratch.set(this.panOffsetX, 0.12, this.panOffsetZ)
    );
  }

  private updateCameraTransform(): void {
    if (this.viewMode === 'turntable') {
      const targetFov = computeEffectiveCameraFov('turntable', 0);
      if (Math.abs(this.camera.fov - targetFov) > 0.01) {
        this.camera.fov = targetFov;
        this.camera.updateProjectionMatrix();
      }
      const center = hexToWorld(1, 1, this.boardCols, this.boardRows);
      const angle = this.turntableShot.angle ?? 'front';
      const { centerY, boundRadius } = this.turntableSubjectMetrics;
      const halfFovSin = Math.sin(((this.camera.fov * 0.5) * Math.PI) / 180);
      const baseDist = boundRadius / Math.max(0.1, halfFovSin);
      const preset =
        angle === 'top'
          ? { yawDeg: 0, pitchDeg: 70, radius: Math.max(2.9, baseDist * 1.48), lookY: centerY * 0.85 }
          : angle === 'macro'
            ? { yawDeg: 34, pitchDeg: 18, radius: Math.max(2.35, baseDist * 1.24), lookY: centerY }
            : { yawDeg: -24, pitchDeg: 28, radius: Math.max(2.7, baseDist * 1.38), lookY: centerY };
      const pitchRad = (preset.pitchDeg * Math.PI) / 180;
      const yawRad = (preset.yawDeg * Math.PI) / 180;
      const horiz = preset.radius * Math.cos(pitchRad);
      this.camera.position.set(
        center.wx + horiz * Math.sin(yawRad),
        preset.lookY + preset.radius * Math.sin(pitchRad),
        center.wz + horiz * Math.cos(yawRad)
      );
      this.camera.lookAt(center.wx, preset.lookY, center.wz);
      this.camera.updateMatrixWorld();
      const focalDist = this.camera.position.distanceTo(
        this.focalScratch.set(center.wx, preset.lookY, center.wz)
      );
      this.currentFocalDist = focalDist;
      this.macroPost?.updateFocus(focalDist, 1, this.camera.near, this.camera.far, 0);
      this.macroPost?.markGtaoDirty();
      this.cameraDirty = false;
      return;
    }

    const dive = this.viewMode === 'match' ? this.battleDive : null;
    const parallaxScale = this.viewMode === 'match' ? 0 : this.attractActive ? 0.35 : 1.0;
    const basePitchDeg = dive ? dive.curPitchDeg : this.currentPitchDeg;
    const baseYawDeg = dive ? dive.curYawDeg : this.currentPeekYawDeg;
    const baseZoomFactor = dive ? dive.curZoomFactor : this.currentZoomFactor;
    const basePanX = dive ? dive.curPanX : this.panOffsetX;
    const basePanZ = dive ? dive.curPanZ : this.panOffsetZ;

    const effPitchDeg = basePitchDeg + this.parallaxY * 1.4 * parallaxScale;
    const effYawDeg = baseYawDeg + this.parallaxX * 2.4 * parallaxScale;
    const pitchRad = (effPitchDeg * Math.PI) / 180;
    const yawRad = (effYawDeg * Math.PI) / 180;

    const targetFov = computeEffectiveCameraFov(this.viewMode, this.attractWeight);
    if (Math.abs(this.camera.fov - targetFov) > 0.01) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent?.clientWidth ?? window.innerWidth);
    const height = Math.max(1, parent?.clientHeight ?? window.innerHeight);
    const radius = computeCameraDistance(
      this.boardCols,
      this.boardRows,
      width / height,
      basePitchDeg,
      baseZoomFactor,
      true,
      this.camera.fov
    );
    const horiz = radius * Math.cos(pitchRad);

    let shakeX = 0;
    let shakeZ = 0;
    if (this.shakeDuration > 0 && this.shakeDelay <= 0 && this.shakeElapsed < this.shakeDuration) {
      const u = this.shakeElapsed / this.shakeDuration;
      const env = (1 - u) * (1 - u) * this.shakeAmp;
      shakeX = Math.sin(this.shakeElapsed * 56) * env;
      shakeZ = Math.cos(this.shakeElapsed * 43) * env * 0.85;
    }

    const lookX = basePanX + shakeX;
    const lookY = dive ? 0.22 : 0.12;
    const lookZ = basePanZ + shakeZ;

    this.camera.position.set(
      lookX + horiz * Math.sin(yawRad),
      lookY + radius * Math.sin(pitchRad),
      lookZ + horiz * Math.cos(yawRad)
    );
    this.camera.lookAt(lookX, lookY, lookZ);
    this.camera.updateMatrixWorld();
    const desiredFocal = this.computeDesiredFocalDistance();
    if (this.currentFocalDist <= 0 || dive) {
      this.currentFocalDist = desiredFocal;
    }
    const dofBoostWeight = dive ? Math.max(this.attractWeight, 0.52) : this.attractWeight;
    this.macroPost?.updateFocus(
      this.currentFocalDist,
      baseZoomFactor,
      this.camera.near,
      this.camera.far,
      dofBoostWeight
    );
    this.macroPost?.markGtaoDirty();
    this.cameraDirty = false;

    const sig = `${effPitchDeg.toFixed(2)},${effYawDeg.toFixed(2)},${lookX.toFixed(3)},${lookZ.toFixed(3)},${baseZoomFactor.toFixed(3)},${width}x${height},${this.boardCols}x${this.boardRows}`;
    if (sig !== this.lastViewSig) {
      this.lastViewSig = sig;
      this.onViewChange?.();
    }
  }

  public start(): void {
    if (this.rafId !== null) {
      return;
    }
    this.lastTime = performance.now();
    const tick = (now: number): void => {
      const dt = Math.max(0, Math.min(0.05, (now - this.lastTime) / 1000));
      this.lastTime = now;
      if (this.renderPaused || this.contextLost || (typeof document !== 'undefined' && document.hidden)) {
        this.rafId = requestAnimationFrame(tick);
        return;
      }

      let camMoved = this.cameraDirty;
      if (this.attractActive) {
        this.attractElapsedSec = (this.attractElapsedSec + dt) % ATTRACT_TOUR_PERIOD_SEC;
        const pose = sampleAttractCameraPose(this.attractElapsedSec);
        this.panOffsetX = pose.panX;
        this.panOffsetZ = pose.panZ;
        this.targetPanOffsetX = pose.panX;
        this.targetPanOffsetZ = pose.panZ;
        this.currentZoomFactor = pose.zoomFactor;
        this.targetZoomFactor = pose.zoomFactor;
        this.currentPitchDeg = pose.pitchDeg;
        this.targetPitchDeg = DEFAULT_PITCH_DEG;
        this.currentPeekYawDeg = pose.yawDeg;
        this.targetPeekYawDeg = pose.yawDeg;
        this.attractWeight += (1 - this.attractWeight) * (1 - Math.exp(-6 * dt));
        camMoved = true;
      } else {
        if (this.attractWeight > 0) {
          this.attractWeight *= Math.exp(-5 * dt);
          if (this.attractWeight < 0.004) {
            this.attractWeight = 0;
          }
        }
        const angleRate = this.transitionCamRateOverride ?? 12;
        const angleAlpha = 1 - Math.exp(-angleRate * dt);
        const yawDiff = this.targetPeekYawDeg - this.currentPeekYawDeg;
        if (Math.abs(yawDiff) > 0.04) {
          this.currentPeekYawDeg += yawDiff * angleAlpha;
          camMoved = true;
        } else if (this.currentPeekYawDeg !== this.targetPeekYawDeg) {
          this.currentPeekYawDeg = this.targetPeekYawDeg;
          camMoved = true;
        }

        const effectiveTargetPitch =
          this.g0CamMode && this.viewMode === 'diorama' ? 39 : this.targetPitchDeg;
        const pitchDiff = effectiveTargetPitch - this.currentPitchDeg;
        if (Math.abs(pitchDiff) > 0.04) {
          this.currentPitchDeg += pitchDiff * angleAlpha;
          camMoved = true;
        } else if (this.currentPitchDeg !== effectiveTargetPitch) {
          this.currentPitchDeg = effectiveTargetPitch;
          camMoved = true;
        }

        const linearRate = this.transitionCamRateOverride ?? 14;
        const camAlpha = 1 - Math.exp(-linearRate * dt);
        const zoomDiff = this.targetZoomFactor - this.currentZoomFactor;
        if (Math.abs(zoomDiff) > 0.002) {
          this.currentZoomFactor += zoomDiff * camAlpha;
          camMoved = true;
        } else if (this.currentZoomFactor !== this.targetZoomFactor) {
          this.currentZoomFactor = this.targetZoomFactor;
          camMoved = true;
        }

        const panXDiff = this.targetPanOffsetX - this.panOffsetX;
        if (Math.abs(panXDiff) > 0.002) {
          this.panOffsetX += panXDiff * camAlpha;
          camMoved = true;
        } else if (this.panOffsetX !== this.targetPanOffsetX) {
          this.panOffsetX = this.targetPanOffsetX;
          camMoved = true;
        }

        const panZDiff = this.targetPanOffsetZ - this.panOffsetZ;
        if (Math.abs(panZDiff) > 0.002) {
          this.panOffsetZ += panZDiff * camAlpha;
          camMoved = true;
        } else if (this.panOffsetZ !== this.targetPanOffsetZ) {
          this.panOffsetZ = this.targetPanOffsetZ;
          camMoved = true;
        }

        if (
          this.transitionCamRateOverride !== null &&
          Math.abs(this.targetZoomFactor - this.currentZoomFactor) < 0.015 &&
          Math.abs(this.targetPanOffsetX - this.panOffsetX) < 0.02 &&
          Math.abs(this.targetPanOffsetZ - this.panOffsetZ) < 0.02 &&
          this.attractWeight < 0.02
        ) {
          this.transitionCamRateOverride = null;
        }
      }

      if (this.battleDive && this.viewMode === 'match') {
        const dive = this.battleDive;
        const easeInOut = (u: number): number =>
          u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        const easeOut = (u: number): number => 1 - Math.pow(1 - u, 3);
        if (dive.phase === 'diving') {
          dive.elapsedSec += dt;
          const t = Math.min(1, dive.elapsedSec / dive.diveDurationSec);
          const e = easeInOut(t);
          dive.curPanX = dive.fromPanX + (dive.targetPanX - dive.fromPanX) * e;
          dive.curPanZ = dive.fromPanZ + (dive.targetPanZ - dive.fromPanZ) * e;
          dive.curZoomFactor = dive.fromZoomFactor + (dive.targetZoomFactor - dive.fromZoomFactor) * e;
          dive.curPitchDeg = dive.fromPitchDeg + (dive.targetPitchDeg - dive.fromPitchDeg) * e;
          dive.curYawDeg = dive.fromYawDeg + (dive.targetYawDeg - dive.fromYawDeg) * e;
          if (t >= 1) {
            dive.phase = 'holding';
            dive.elapsedSec = 0;
          }
          camMoved = true;
        } else if (dive.phase === 'holding') {
          if (dive.shiftDurationSec > 0 && dive.shiftElapsedSec < dive.shiftDurationSec) {
            dive.shiftElapsedSec += dt;
            const st = Math.min(1, dive.shiftElapsedSec / dive.shiftDurationSec);
            const se = easeOut(st);
            dive.curPanX = dive.shiftStartPanX + (dive.targetPanX - dive.shiftStartPanX) * se;
            dive.curPanZ = dive.shiftStartPanZ + (dive.targetPanZ - dive.shiftStartPanZ) * se;
            dive.curYawDeg = dive.shiftStartYawDeg + (dive.targetYawDeg - dive.shiftStartYawDeg) * se;
            camMoved = true;
          }
        } else {
          dive.elapsedSec += dt;
          const t = Math.min(1, dive.elapsedSec / dive.returnDurationSec);
          const e = easeOut(t);
          dive.curPanX = dive.retStartPanX + (dive.fromPanX - dive.retStartPanX) * e;
          dive.curPanZ = dive.retStartPanZ + (dive.fromPanZ - dive.retStartPanZ) * e;
          dive.curZoomFactor = dive.retStartZoomFactor + (dive.fromZoomFactor - dive.retStartZoomFactor) * e;
          dive.curPitchDeg = dive.retStartPitchDeg + (dive.fromPitchDeg - dive.retStartPitchDeg) * e;
          dive.curYawDeg = dive.retStartYawDeg + (dive.fromYawDeg - dive.retStartYawDeg) * e;
          camMoved = true;
          if (t >= 1) {
            this.panOffsetX = dive.fromPanX;
            this.panOffsetZ = dive.fromPanZ;
            this.targetPanOffsetX = dive.fromPanX;
            this.targetPanOffsetZ = dive.fromPanZ;
            this.currentZoomFactor = dive.fromZoomFactor;
            this.targetZoomFactor = dive.fromZoomFactor;
            this.currentPitchDeg = dive.fromPitchDeg;
            this.currentPeekYawDeg = dive.fromYawDeg;
            this.targetPeekYawDeg = dive.fromYawDeg;
            this.battleDive = null;
          }
        }
      }

      if (this.shakeDuration > 0) {
        if (this.shakeDelay > 0) {
          this.shakeDelay = Math.max(0, this.shakeDelay - dt);
        } else {
          this.shakeElapsed += dt;
          if (this.shakeElapsed >= this.shakeDuration) {
            this.shakeDuration = 0;
            this.shakeAmp = 0;
          }
          camMoved = true;
        }
      }

      if (camMoved) {
        this.lastActiveMotionMs = now;
        this.updateCameraTransform();
      }

      // 镜头移动时必须逐帧同步更新 G-Buffer（tNormal/tDepth/tGtao），避免纸芯白边/描边/AO 滞后 1–3 帧形成刷新率不同步般的白边拖尾
      this.macroPost?.setGtaoMotionStride(0);

      // 对战静置智能节能：无镜头运动/粒子/翻雾/跳格且超过 450ms 无交互时优雅节流至 30 FPS，任意操作当帧恢复满帧
      const isMatchIdle =
        this.viewMode === 'match' &&
        !camMoved &&
        !this.attractActive &&
        this.battleDive === null &&
        this.unitFlapSprings.size === 0 &&
        this.terrainFlapSprings.size === 0 &&
        !this.overlayCtrl.hasActiveFogPeels() &&
        this.dyingUnitStandIns.length === 0 &&
        !this.fxPool.hasActiveEffects() &&
        !(this.macroPost?.hasActiveBloomPulse() ?? false) &&
        now - this.lastActiveMotionMs > 450;
      if (isMatchIdle && now - this.lastIdleRenderMs < 32) {
        this.rafId = requestAnimationFrame(tick);
        return;
      }
      this.lastIdleRenderMs = now;

      this.fxPool.update(dt);
      const activeWeather = this.viewMode === 'match' && this.matchState ? this.matchState.weather : 'clear';
      const ambientFrozen = dt > 0.1 || isRuntimeAmbientMotionDisabled();
      const windMult = computePaperLifeWindMultiplier(activeWeather);
      this.fxPool.updateWeather(activeWeather, this.boardCols, this.boardRows, dt);
      if (!ambientFrozen) {
        this.fxPool.updateSunMotes(dt);
      }

      // 去滤镜纸艺天气光照色温插值（收敛后自动短路跳过每帧灯光遍历）
      if (activeWeather !== this.lastWeatherKind) {
        this.lastWeatherKind = activeWeather;
        this.weatherLerpRemainingSec = 1.25;
      }
      if (this.weatherLerpRemainingSec > 0) {
        this.weatherLerpRemainingSec = Math.max(0, this.weatherLerpRemainingSec - dt);
        const targetMood = PAPER_WEATHER_MOODS[activeWeather];
        const moodAlpha = this.weatherLerpRemainingSec <= 0 ? 1 : 1 - Math.exp(-8 * dt);
        this.cardstockMats?.updateWeatherMood(activeWeather, moodAlpha);
        if (this.keyLight) {
          this.moodTargetColor.setHex(targetMood.keyHex);
          this.keyLight.color.lerp(this.moodTargetColor, moodAlpha);
          this.keyLight.intensity += (targetMood.keyIntensity - this.keyLight.intensity) * moodAlpha;
        }
        if (this.fillLight) {
          this.moodTargetColor.setHex(targetMood.fillHex);
          this.fillLight.color.lerp(this.moodTargetColor, moodAlpha);
          this.fillLight.intensity += (targetMood.fillIntensity - this.fillLight.intensity) * moodAlpha;
        }
        if (this.hemiLight) {
          this.moodTargetColor.setHex(targetMood.hemiSkyHex);
          this.hemiLight.color.lerp(this.moodTargetColor, moodAlpha);
          this.moodTargetColor.setHex(targetMood.hemiGroundHex);
          this.hemiLight.groundColor.lerp(this.moodTargetColor, moodAlpha);
          this.hemiLight.intensity += (targetMood.hemiIntensity - this.hemiLight.intensity) * moodAlpha;
        }
        this.currentLanternIntensity += (targetMood.lanternIntensity - this.currentLanternIntensity) * moodAlpha;
        this.cardstockMats?.updateLanternIntensity(this.currentLanternIntensity);
      }

      // 步进折痕铰链弹簧并驱动新出击座驾/单位/隆起山体与揭雾纸片翻散展开
      this.overlayCtrl.stepFogPeels(dt);
      let unitFlapSettled = false;
      for (const [id, spring] of this.unitFlapSprings.entries()) {
        spring.step(dt);
        if (spring.atRest) {
          this.unitFlapSprings.delete(id);
          unitFlapSettled = true;
        }
      }
      if (this.fxPool.hasActiveEffects() && this.hiddenUnitSourceMeshes.length > 0) {
        this.clearStaticUnitBatch();
        this.unitBatchNeedsRebuild = true;
      } else if (
        (unitFlapSettled || this.unitBatchNeedsRebuild) &&
        this.unitFlapSprings.size === 0 &&
        !this.fxPool.hasActiveEffects()
      ) {
        this.rebuildStaticUnitBatch();
      }
      let terrainFlapSettled = false;
      for (const [key, spring] of this.terrainFlapSprings.entries()) {
        spring.step(dt);
        const root = this.terrainRootMap.get(key);
        if (root) {
          root.rotation.x = spring.atRest ? 0 : flapProgressToRad(spring.p);
        }
        if (spring.atRest) {
          this.terrainFlapSprings.delete(key);
          terrainFlapSettled = true;
        }
      }
      if (terrainFlapSettled && this.terrainFlapSprings.size === 0) {
        this.terrainBatchNeedsRebuild = true;
      }
      if (this.terrainBatchNeedsRebuild && this.terrainFlapSprings.size === 0) {
        this.rebuildTerrainStaticBatch();
        this.markShadowDirty();
      }

      for (const [key, entry] of this.captureFlagSprings.entries()) {
        entry.spring.step(dt);
        entry.target.rotation.x = entry.spring.atRest ? 0 : flapProgressToRad(entry.spring.p);
        if (entry.spring.atRest) {
          this.captureFlagSprings.delete(key);
        }
      }
      let hasActiveShadowAnim =
        this.unitFlapSprings.size > 0 ||
        this.terrainFlapSprings.size > 0 ||
        this.captureFlagSprings.size > 0;

      // 3D 对战单位跳格、折痕弹起、开火后坐、受击震颤与轻呼吸动画
      for (const b of this.unitAnimBindings) {
        const uSpring = this.unitFlapSprings.get(b.unitId);
        const flapRad = uSpring && !uSpring.atRest ? flapProgressToRad(uSpring.p) : 0;
        const fx = this.fxPool.sampleUnitTransform(b.unitId, this.boardCols, this.boardRows);
        if (fx) {
          hasActiveShadowAnim = true;
          const targetX = (fx.hasHop ? fx.x : b.baseX) + fx.recoilX;
          const targetZ = (fx.hasHop ? fx.z : b.baseZ) + fx.recoilZ;
          b.root.position.set(targetX, b.baseY + fx.yLift, targetZ);
          b.hullPivot.rotation.x = flapRad + fx.hitTiltX;
          b.hullPivot.rotation.z = fx.hitTiltZ;
          if (fx.hitFlashAlpha > 0.01) {
            const squash = 1 - fx.hitFlashAlpha * 0.08;
            const stretch = 1 + fx.hitFlashAlpha * 0.09;
            b.hullPivot.scale.set(stretch, squash, stretch);
          } else if (b.hullPivot.scale.x !== 1 || b.hullPivot.scale.y !== 1) {
            b.hullPivot.scale.set(1, 1, 1);
          }
          if (fx.hasHop && fx.hopYaw !== null) {
            b.hullPivot.rotation.y = fx.hopYaw;
            if (b.turretPivot) {
              b.turretPivot.rotation.y = 0;
            }
          } else if (!b.hasYawOverride) {
            const orient = this.unitOrientations.get(b.unitId);
            if (orient) {
              b.hullPivot.rotation.y = orient.hullYaw;
              if (b.turretPivot) {
                b.turretPivot.rotation.y = orient.turretYaw - orient.hullYaw;
              }
            }
          }
          b.contactDecal.scale.set(fx.shadowScale, fx.shadowScale, 1);
          continue;
        }
        if (!b.hasYawOverride) {
          const orient = this.unitOrientations.get(b.unitId);
          if (orient) {
            b.hullPivot.rotation.y = orient.hullYaw;
            if (b.turretPivot) {
              b.turretPivot.rotation.y = orient.turretYaw - orient.hullYaw;
            }
          }
        }
        b.hullPivot.rotation.x = flapRad;
        if (b.hullPivot.scale.x !== 1 || b.hullPivot.scale.y !== 1) {
          b.hullPivot.scale.set(1, 1, 1);
        }
        b.root.position.set(b.baseX, b.baseY, b.baseZ);
        b.contactDecal.scale.set(1, 1, 1);
        const unitMotionPaused = this.turnPaused || ambientFrozen;
        const dmgRoll = b.damageRollZ ?? 0;
        if (b.mode === 'hover') {
          const bob = unitMotionPaused ? 0 : Math.sin(now * 0.0032 + b.phase) * 0.028;
          b.hullPivot.position.y = bob;
          b.hullPivot.rotation.z =
            dmgRoll + (unitMotionPaused ? 0 : Math.cos(now * 0.0024 + b.phase) * 0.024);
          b.hullPivot.rotation.x =
            flapRad +
            (unitMotionPaused ? 0 : Math.sin(now * 0.0021 + b.phase * 1.4) * 0.014 * Math.min(1.5, windMult));
        } else if (b.mode === 'idle_rock') {
          b.hullPivot.position.y = unitMotionPaused
            ? 0
            : Math.max(0, Math.sin(now * 0.0036 + b.phase)) * 0.012;
          b.hullPivot.rotation.z = dmgRoll;
        } else {
          b.hullPivot.position.y = 0;
          b.hullPivot.rotation.z = dmgRoll;
        }
      }

      for (let i = this.dyingUnitStandIns.length - 1; i >= 0; i--) {
        const item = this.dyingUnitStandIns[i]!;
        item.remainingSec -= dt;
        if (item.remainingSec <= 0) {
          this.dyingUnitsGroup.remove(item.root);
          disposeBucket(item.bucket);
          this.dyingUnitStandIns.splice(i, 1);
          hasActiveShadowAnim = true;
          continue;
        }
        hasActiveShadowAnim = true;
        const fx = this.fxPool.sampleUnitTransform(item.unitId, this.boardCols, this.boardRows);
        if (fx) {
          const targetX = (fx.hasHop ? fx.x : item.baseX) + fx.recoilX;
          const targetZ = (fx.hasHop ? fx.z : item.baseZ) + fx.recoilZ;
          item.root.position.set(targetX, item.baseY + fx.yLift, targetZ);
          item.hullPivot.rotation.x = fx.hitTiltX;
          item.hullPivot.rotation.z = fx.hitTiltZ;
          if (fx.hasHop && fx.hopYaw !== null) {
            item.hullPivot.rotation.y = fx.hopYaw;
          } else {
            const orient = this.unitOrientations.get(item.unitId);
            if (orient) {
              item.hullPivot.rotation.y = orient.hullYaw;
            }
          }
          item.contactDecal.scale.set(fx.shadowScale, fx.shadowScale, 1);
        }
      }

      if (hasActiveShadowAnim) {
        this.markShadowDirty();
      }

      if (this.viewMode === 'match' && this.matchState?.boss && this.bossCarRecords.size > 0) {
        const boss = this.matchState.boss;
        const dx = this.bossTargetHeadX - this.bossVisualHeadX;
        if (Math.abs(dx) > 0.002) {
          this.bossVisualHeadX += dx * Math.min(1, dt * 6.5);
          this.markShadowDirty();
        } else {
          this.bossVisualHeadX = this.bossTargetHeadX;
        }
        this.bossGroup.position.x = this.bossVisualHeadX;

        for (const rec of this.bossCarRecords.values()) {
          const sy = this.sampleRailSurfaceY(
            this.matchState.tiles,
            this.bossVisualHeadX + rec.relX,
            boss.railRow
          );
          rec.built.root.position.y = sy + 0.024;
          if (rec.built.turretPivot) {
            let diff = this.bossTurretTargetYaw - rec.built.turretPivot.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            rec.built.turretPivot.rotation.y += diff * Math.min(1, dt * 8);
          }
          const bossAnimNow = ambientFrozen ? 0 : now;
          for (const animPart of rec.built.animatedParts) {
            if (animPart.userData.bossAnimKind === 'smoke_puff') {
              const phase = Number(animPart.userData.phase ?? 0);
              const s = (((bossAnimNow * 0.0008 + phase) % 1) + 1) % 1;
              animPart.position.y = 0.76 + s * 0.24;
              const sc = 0.75 + Math.sin(s * Math.PI) * 0.45;
              animPart.scale.set(sc, sc, sc);
            } else if (animPart.userData.bossAnimKind === 'valve_pulse') {
              const pulse = Math.sin(bossAnimNow * 0.012);
              animPart.position.y = 0.54 + Math.max(0, pulse) * 0.016;
            }
          }
        }
      }

      // 样片及图鉴 / 对战纸艺微动效与河道波纹按 ~30Hz 节奏步进，视觉等价且削减一半矩阵与 InstancedBuffer 上传开销
      const timeSec = now * 0.001;
      if (ambientFrozen || now - this.lastAmbientStepMs >= 32) {
        this.lastAmbientStepMs = now;
        for (let i = 0; i < this.dioramaAnimItems.length; i++) {
          stepPaperLifeItem(this.dioramaAnimItems[i]!, timeSec, windMult, ambientFrozen);
        }
        for (let i = 0; i < this.terrainAnimItems.length; i++) {
          stepPaperLifeItem(this.terrainAnimItems[i]!, timeSec, windMult, ambientFrozen);
        }
        for (let i = 0; i < this.unitAnimItems.length; i++) {
          stepPaperLifeItem(this.unitAnimItems[i]!, timeSec, windMult, ambientFrozen);
        }

        // 水彩河道双 V 波纹顺流漂移 & 扇贝白沫微幅呼吸
        updateRiverAnimItems(this.riverAnimItems, ambientFrozen ? 0 : timeSec);
      }

      // 呼吸式明灭高亮（未行动单位 & 可行动建筑底座/模型）+ 实时微距焦点锁定当前操作格
      const readyWave = this.viewMode === 'match' ? 0.5 + 0.5 * Math.sin(now * 0.0046) : 0;
      this.cardstockMats?.updateReadyPulse(this.turnPaused ? 0.5 : readyWave);
      const beaconOpacity = this.turnPaused ? 0.9 : 0.48 + 0.48 * readyWave;
      const beaconScale = this.turnPaused ? 1 : 0.96 + 0.07 * readyWave;
      for (let i = 0; i < this.sharedBeaconMatList.length; i++) {
        this.sharedBeaconMatList[i]!.opacity = beaconOpacity;
      }
      for (const m of this.readyBeaconMeshes) {
        m.scale.set(beaconScale, 1, beaconScale);
      }
      for (const m of this.readyUnitRingMeshes) {
        (m.material as THREE.MeshBasicMaterial).opacity = beaconOpacity;
        m.scale.set(beaconScale, 1, beaconScale);
      }
      if (this.powerReadyRingMeshes.length > 0) {
        const goldWave = 0.5 + 0.5 * Math.sin(now * 0.0062);
        const goldOpacity = this.turnPaused ? 0.92 : 0.62 + 0.36 * goldWave;
        const goldScale = this.turnPaused ? 1.02 : 0.97 + 0.11 * goldWave;
        for (const m of this.powerReadyRingMeshes) {
          (m.material as THREE.MeshBasicMaterial).opacity = goldOpacity;
          m.scale.set(goldScale, 1, goldScale);
          if (!this.turnPaused) {
            m.rotation.y = (now * 0.0005) % (Math.PI * 2);
          }
        }
      }

      const desiredFocal = this.computeDesiredFocalDistance();
      if (!Number.isFinite(this.currentFocalDist) || this.currentFocalDist <= 0 || this.currentFocalDist > 200) {
        this.currentFocalDist = desiredFocal;
      } else if (Math.abs(desiredFocal - this.currentFocalDist) > 0.005) {
        this.currentFocalDist += (desiredFocal - this.currentFocalDist) * (1 - Math.exp(-18 * dt));
      }
      this.macroPost?.updateFocus(
        this.currentFocalDist,
        this.currentZoomFactor,
        this.camera.near,
        this.camera.far,
        this.attractWeight
      );

      this.cardstockMats?.updateCameraPos(this.camera.position);

      if (camMoved || hasActiveShadowAnim || this.overlayCtrl.hasActiveFogPeels()) {
        this.macroPost?.markGtaoDirty();
      }

      this.renderer.info.reset();
      if (this.macroPost && this.macroPostEnabled) {
        this.macroPost.render(dt);
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      window.__IRONSTACK_FRAMES__ = (window.__IRONSTACK_FRAMES__ ?? 0) + 1;

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public getRenderStats(): {
    readonly totalCalls: number;
    readonly totalTriangles: number;
    readonly geometries: number;
    readonly textures: number;
    readonly visibleMeshes: number;
    readonly instancedMeshes: number;
    readonly byGroup: Record<string, number>;
    readonly qualityPreset: QualityPreset;
    readonly macroPostEnabled: boolean;
  } {
    let visibleMeshes = 0;
    let instancedMeshes = 0;
    const countVisible = (group: THREE.Object3D): number => {
      let c = 0;
      group.traverseVisible((obj) => {
        if ((obj as THREE.Mesh).isMesh) c += 1;
      });
      return c;
    };
    this.scene.traverseVisible((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        visibleMeshes += 1;
        if ((obj as THREE.InstancedMesh).isInstancedMesh) {
          instancedMeshes += 1;
        }
      }
    });
    return {
      totalCalls: this.renderer.info.render.calls,
      totalTriangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      visibleMeshes,
      instancedMeshes,
      byGroup: {
        stage: countVisible(this.stageGroup),
        terrain: countVisible(this.terrainGroup),
        terrainBatch: countVisible(this.terrainBatchGroup),
        overlay: countVisible(this.overlayCtrl.overlayGroup),
        units: countVisible(this.unitsGroup),
        unitsBatch: countVisible(this.unitsBatchGroup),
        boss: countVisible(this.bossGroup),
        fx: countVisible(this.fxPool.group)
      },
      qualityPreset: this.qualityPreset,
      macroPostEnabled: this.macroPostEnabled
    };
  }

  public dispose(): void {
    this.unsubscribeHeroModels?.();
    this.unsubscribeHeroModels = null;
    this.canvas.removeEventListener('webglcontextlost', this.handleWebGlContextLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this.handleWebGlContextRestored, false);
    if (typeof window !== 'undefined' && window.__FOLD_TURNTABLE__) {
      delete window.__FOLD_TURNTABLE__;
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.clearWorldAll();
    this.fxPool.dispose();
    this.renderer.dispose();
  }
}

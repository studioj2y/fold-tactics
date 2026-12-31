export type FactionId = 'crimson' | 'azure' | 'amber' | 'verdant' | 'soot';

export type MoveType = 'INF' | 'EXO' | 'WALK' | 'TREAD' | 'WHEEL' | 'HOVER' | 'AIR';

export type TerrainId =
  | 'road'
  | 'plain'
  | 'forest'
  | 'mountain'
  | 'river'
  | 'mud'
  | 'drawbridge'
  | 'pipe_wall'
  | 'pipe_seam'
  | 'city'
  | 'factory'
  | 'airport'
  | 'com_tower'
  | 'hq';

export type UnitTypeId =
  | 'INF'
  | 'EXO'
  | 'SCT'
  | 'SUP'
  | 'LT'
  | 'HOV'
  | 'WLK'
  | 'LEV'
  | 'HOW'
  | 'KAT'
  | 'FLK'
  | 'GUN';

export type WeatherType =
  | 'clear'
  | 'acid_rain'
  | 'blizzard'
  | 'sandstorm'
  | 'smog'
  | 'thunderstorm';

export type CoId =
  | 'blaze'
  | 'dolly'
  | 'celine'
  | 'noah'
  | 'claudia'
  | 'seven'
  | 'hilda'
  | 'robin'
  | 'ariel'
  | 'cinder'
  | 'cog'
  | 'zero';

export interface Coord {
  readonly x: number;
  readonly y: number;
}

export interface TerrainDef {
  readonly id: TerrainId;
  readonly name: string;
  readonly stars: number;
  readonly layerHeight: number;
  readonly capturable: boolean;
  readonly income: number;
  readonly moveCost: Readonly<Record<MoveType, number | null>>;
  readonly repairMoveTypes: readonly MoveType[];
  readonly buildMoveTypes?: readonly MoveType[];
  readonly forestConcealment?: boolean;
  readonly infantryVisionBonus?: number;
  readonly comTowerVision?: number;
  readonly attackBonusPct?: number;
}

export interface UnitDef {
  readonly id: UnitTypeId;
  readonly name: string;
  readonly cost: number;
  readonly moveType: MoveType;
  readonly move: number;
  readonly vision: number;
  readonly maxFuel: number;
  /** null 表示主武器弹药无限，0 表示无武装 */
  readonly maxAmmo: number | null;
  readonly minRange: number;
  readonly maxRange: number;
  readonly hasSecondary: boolean;
  readonly canCapture: boolean;
  readonly isIndirect: boolean;
  readonly dailyFuelCost: number;
  readonly noDrawbridge: boolean;
  readonly carryCapacity: number;
  readonly carryMoveTypes: readonly MoveType[];
  readonly exertsZoc: boolean;
}

export interface CoHookContext {
  readonly state: GameState;
  readonly playerIndex: number;
  readonly coId: CoId;
  readonly powerLevel: 'none' | 'cop' | 'scop';
}

export interface CoHooks {
  readonly modifyAttack?: (ctx: CoHookContext, unit: UnitState, baseAtk: number) => number;
  readonly modifyDefense?: (ctx: CoHookContext, unit: UnitState, baseDef: number) => number;
  readonly modifyLuck?: (ctx: CoHookContext, defaultRange: readonly [number, number]) => readonly [number, number];
  readonly afterAttack?: (ctx: CoHookContext, attackerId: string, killedTarget: boolean) => void;
  readonly onPowerActivate?: (ctx: CoHookContext) => void;
  readonly canEnterTerrain?: (ctx: CoHookContext, unit: UnitState, terrain: TerrainId) => number | null;
}

export type CoPortraitVariant = 'default' | 'happy' | 'serious' | 'shocked' | 'power';

export type StoryDialogueExpression = 'default' | 'happy' | 'serious' | 'shocked';

export type StoryDialogueMood = 'calm' | 'excited' | 'angry' | 'smug' | 'shocked';

export interface CoDef {
  readonly id: CoId;
  readonly name: string;
  readonly title: string;
  readonly faction: FactionId;
  readonly archetype: 'orthodox' | 'eccentric' | 'villain';
  readonly isPlayable: boolean;
  readonly unlockAfterMapId?: string;
  readonly vehicleName: string;
  readonly vehicleBenchmark: UnitTypeId;
  readonly vehicleTraitName: string;
  readonly vehicleTraitDesc: string;
  readonly d2dName: string;
  readonly d2dDesc: string;
  readonly copStars: number;
  readonly scopStars: number;
  readonly copName: string;
  readonly copDesc: string;
  readonly scopName: string;
  readonly scopDesc: string;
  readonly tagline: string;
  readonly powerCry?: {
    readonly cop: string;
    readonly scop: string;
  };
  readonly hooks: CoHooks;
}

export interface MapPlayerSpec {
  readonly faction: FactionId;
  readonly cos: readonly string[];
  readonly funds: number;
  readonly ai?: string | null;
}

export interface MapUnitSpec {
  readonly type: UnitTypeId;
  readonly owner: number;
  readonly pos: readonly [number, number];
  readonly hp?: number;
  readonly ammo?: number;
  readonly fuel?: number;
  readonly isCoVehicle?: CoId;
}

export type CampaignHintTrigger = 'match_start' | 'unit_selected' | 'day_2' | 'day_3';

export interface CampaignHintSpec {
  readonly id: string;
  readonly trigger: CampaignHintTrigger;
  readonly speakerCo?: CoId;
  readonly title: string;
  readonly body: string;
  readonly focusCoord?: readonly [number, number];
}

export interface StoryDialogueLine {
  readonly speakerCo: CoId;
  readonly side: 'left' | 'right';
  readonly text: string;
  readonly focusCoord?: readonly [number, number];
  readonly expression?: StoryDialogueExpression;
  readonly mood?: StoryDialogueMood;
}

export interface BattleRadioQuip {
  readonly id: string;
  readonly trigger: 'co_deploy' | 'boss_part_down' | 'tag_relay' | 'turn_start' | 'seam_breached';
  readonly speakerCo: CoId;
  readonly targetPartId?: BossPartId;
  readonly day?: number;
  readonly text: string;
  readonly expression?: StoryDialogueExpression;
}

export type DifficultyId = 'story' | 'standard' | 'commander';

export type BonusStampKind =
  | 'max_units_lost'
  | 'max_days'
  | 'min_kills'
  | 'no_co_lost'
  | 'capture_hq'
  | 'hold_buildings_kind'
  | 'seam_breached'
  | 'boss_parts_all_down'
  | 'tag_activated';

export interface BonusStampSpec {
  readonly id: string;
  readonly title: string;
  readonly desc: string;
  readonly kind: BonusStampKind;
  readonly value?: number;
  readonly terrain?: TerrainId;
}

export interface MatchRulesConfig {
  readonly difficulty?: DifficultyId;
  readonly startingFunds?: number;
  readonly incomeMultiplier?: number;
  readonly maxDays?: number | null;
  readonly fogOverride?: boolean | null;
  readonly weatherOverride?: WeatherType | null;
  readonly tagOverride?: boolean | null;
  readonly coPowersDisabled?: boolean;
  readonly fixedZeroLuck?: boolean;
  readonly closingFrontline?: boolean;
  readonly bannedUnits?: readonly UnitTypeId[];
  readonly playerCosOverride?: Readonly<Record<number, readonly [CoId, CoId | null]>>;
}

export interface NormalizedMatchRules {
  readonly incomeMultiplier: number;
  readonly maxDays: number | null;
  readonly coPowersDisabled: boolean;
  readonly fixedZeroLuck: boolean;
  readonly closingFrontline?: boolean;
  readonly bannedUnits: readonly UnitTypeId[];
}

export interface PuzzleMetaSpec {
  readonly code: string;
  readonly tier: 'basic' | 'advanced' | 'master';
  readonly turnLimit: number;
  readonly mechanicTag: string;
  readonly objectiveSummary: string;
  readonly hintText: string;
}

export interface CampaignMetaSpec {
  readonly code: string;
  readonly objectiveSummary: string;
  readonly parDays: number;
  readonly surviveDays?: number;
  readonly turnLimitDays?: number;
  readonly lockLoadout?: boolean;
  readonly nextMapId?: string;
  readonly actLabel?: string;
  readonly regionId?: string;
  readonly bonusStamp?: BonusStampSpec;
  readonly hints?: readonly CampaignHintSpec[];
  readonly introScript?: readonly StoryDialogueLine[];
  readonly outroScript?: readonly StoryDialogueLine[];
  readonly battleQuips?: readonly BattleRadioQuip[];
}

export type BossPartId = 'engine' | 'boiler' | 'turret';

export interface RailBossPartState {
  readonly id: BossPartId;
  readonly name: string;
  /** 本节车厢西侧格列坐标；占用 (headX, railRow) 与 (headX + 1, railRow) */
  readonly headX: number;
  readonly hp: number;
  readonly maxHp: number;
}

export interface RailBossSpec {
  readonly id: 'rail_cannon';
  readonly name: string;
  readonly owner?: number;
  readonly railRow: number;
  readonly startX: number;
  readonly targetStationX: number;
  readonly partMaxHp?: number;
}

export interface RailBossState {
  readonly id: 'rail_cannon';
  readonly name: string;
  readonly owner: number;
  readonly railRow: number;
  readonly targetStationX: number;
  readonly parts: readonly [RailBossPartState, RailBossPartState, RailBossPartState];
  readonly turretCooldown: number;
  readonly telegraphCenter: Coord | null;
}

export interface MapSpec {
  readonly id: string;
  readonly name: string;
  readonly mode?: 'skirmish' | 'campaign' | 'puzzle';
  readonly size: readonly [number, number];
  readonly rows: readonly string[];
  readonly players: readonly MapPlayerSpec[];
  readonly units?: readonly MapUnitSpec[];
  readonly fogEnabled?: boolean;
  readonly weather?: WeatherType;
  readonly tagEnabled?: boolean;
  readonly boss?: RailBossSpec;
  readonly campaign?: CampaignMetaSpec;
  readonly puzzle?: PuzzleMetaSpec;
}

export interface UnitState {
  readonly id: string;
  readonly type: UnitTypeId;
  readonly owner: number;
  readonly pos: Coord;
  /** 内部真实血量 1..100 */
  readonly hp: number;
  readonly fuel: number;
  readonly ammo: number | null;
  readonly acted: boolean;
  readonly isCoVehicle?: CoId;
  readonly relentlessUsed?: boolean;
  readonly cargoIds: readonly string[];
  readonly loadedInId?: string | null;
}

export interface TileState {
  readonly terrain: TerrainId;
  readonly owner: number | null;
  readonly captureProgress: number;
  readonly seamHp?: number;
}

export interface PlayerState {
  readonly index: number;
  readonly faction: FactionId;
  readonly primaryCo: CoId;
  readonly secondaryCo: CoId | null;
  readonly funds: number;
  readonly energy: Record<CoId, number>;
  readonly powerUses: Record<CoId, number>;
  readonly activePower: 'none' | 'cop' | 'scop';
  readonly tagPhase: 'none' | 'turn1' | 'turn2';
  readonly tagQueuedCo: CoId | null;
  readonly tagPartnerCo: CoId | null;
  readonly sevenRoll: number | null;
  readonly movePenaltyTurns: number;
  readonly hasDeployedUnit: boolean;
  readonly freeSortiesUsed: number;
  readonly coDeployedOnce: Record<CoId, boolean>;
  readonly coRebuilds: Record<CoId, number>;
  readonly coCooldownUntilDay: Record<CoId, number>;
  readonly swappedThisTurn: boolean;
  readonly hasActedThisTurn: boolean;
  /** 本回合战术连携计数（击毁/占领/破缝/重创递进，回合初自动清零） */
  readonly turnChainCount?: number;
  readonly ai?: string | null;
}

export type WinReason =
  | 'hq_captured'
  | 'rout'
  | 'survive_days'
  | 'turn_limit'
  | 'boss_destroyed'
  | 'boss_escaped';

export interface PlayerMatchStats {
  readonly attacksMade: number;
  readonly damageDealtHp: number;
  readonly kills: number;
  readonly enemyValueDestroyed: number;
  readonly unitsLost: number;
  readonly ownValueLost: number;
  readonly coVehiclesLost?: number;
  readonly seamsBreached?: number;
  readonly tagPowersActivated?: number;
}

export interface GameState {
  readonly mapId: string;
  readonly mode: 'skirmish' | 'campaign' | 'puzzle';
  readonly campaign: CampaignMetaSpec | null;
  readonly puzzle?: PuzzleMetaSpec | null;
  readonly difficulty?: DifficultyId;
  readonly rules?: NormalizedMatchRules;
  readonly day: number;
  readonly activePlayer: number;
  readonly width: number;
  readonly height: number;
  readonly fogEnabled: boolean;
  readonly baseWeather?: WeatherType;
  readonly weather: WeatherType;
  readonly weatherTurns: number;
  readonly tagEnabled: boolean;
  readonly rngState: number;
  readonly tiles: readonly (readonly TileState[])[];
  readonly units: readonly UnitState[];
  readonly players: readonly PlayerState[];
  readonly stats: readonly PlayerMatchStats[];
  readonly winner: number | null;
  readonly winReason: WinReason | null;
  readonly nextUnitSeq: number;
  readonly boss: RailBossState | null;
}

export type Command =
  | { readonly type: 'Move'; readonly unitId: string; readonly path: readonly Coord[] }
  | { readonly type: 'Wait'; readonly unitId: string; readonly path: readonly Coord[] }
  | {
      readonly type: 'Attack';
      readonly unitId: string;
      readonly path: readonly Coord[];
      readonly target: Coord;
    }
  | { readonly type: 'Capture'; readonly unitId: string; readonly path: readonly Coord[] }
  | {
      readonly type: 'Join';
      readonly unitId: string;
      readonly path: readonly Coord[];
      readonly targetUnitId: string;
    }
  | {
      readonly type: 'Load';
      readonly unitId: string;
      readonly path: readonly Coord[];
      readonly transportUnitId: string;
    }
  | {
      readonly type: 'Drop';
      readonly unitId: string;
      readonly path: readonly Coord[];
      readonly cargoUnitId: string;
      readonly dropPos: Coord;
    }
  | { readonly type: 'Supply'; readonly unitId: string; readonly path: readonly Coord[] }
  | { readonly type: 'Build'; readonly pos: Coord; readonly unitType: UnitTypeId }
  | { readonly type: 'DeployCo'; readonly coId: CoId }
  | { readonly type: 'SwapCo' }
  | { readonly type: 'ActivatePower'; readonly kind: 'cop' | 'scop' | 'tag' }
  | { readonly type: 'EndTurn'; readonly swapCo?: boolean };

export type DomainEvent =
  | { readonly type: 'UnitMoved'; readonly unitId: string; readonly path: readonly Coord[] }
  | {
      readonly type: 'UnitAttacked';
      readonly attackerId: string;
      readonly defenderId: string;
      readonly attackerPos: Coord;
      readonly defenderPos: Coord;
      readonly damage: number;
      readonly counterDamage: number;
    }
  | {
      readonly type: 'PipeSeamDamaged';
      readonly attackerId: string;
      readonly pos: Coord;
      readonly damage: number;
      readonly remainingHp: number;
    }
  | { readonly type: 'PipeSeamDestroyed'; readonly pos: Coord }
  | {
      readonly type: 'UnitDestroyed';
      readonly unitId: string;
      readonly unitType: UnitTypeId;
      readonly owner: number;
      readonly pos: Coord;
      readonly reason: 'combat' | 'fuel' | 'cargo_loss';
    }
  | {
      readonly type: 'UnitJoined';
      readonly absorbedUnitId: string;
      readonly survivorUnitId: string;
      readonly pos: Coord;
      readonly newHp: number;
      readonly refundFunds: number;
    }
  | {
      readonly type: 'UnitLoaded';
      readonly unitId: string;
      readonly transportUnitId: string;
      readonly pos: Coord;
    }
  | {
      readonly type: 'UnitDropped';
      readonly transportUnitId: string;
      readonly unitId: string;
      readonly dropPos: Coord;
    }
  | {
      readonly type: 'UnitSupplied';
      readonly unitId: string;
      readonly sourceUnitId?: string;
      readonly pos: Coord;
    }
  | {
      readonly type: 'UnitRestHealed';
      readonly unitId: string;
      readonly owner: number;
      readonly pos: Coord;
      readonly amount: number;
      readonly newHp: number;
      readonly inOwnedBuilding: boolean;
    }
  | {
      readonly type: 'TileCaptureProgress';
      readonly pos: Coord;
      readonly owner: number;
      readonly progress: number;
    }
  | {
      readonly type: 'TileCaptured';
      readonly pos: Coord;
      readonly previousOwner: number | null;
      readonly newOwner: number;
      readonly wasHq: boolean;
    }
  | {
      readonly type: 'UnitBuilt';
      readonly unitId: string;
      readonly unitType: UnitTypeId;
      readonly owner: number;
      readonly pos: Coord;
      readonly cost: number;
    }
  | {
      readonly type: 'CoDeployed';
      readonly unitId: string;
      readonly coId: CoId;
      readonly owner: number;
      readonly pos: Coord;
      readonly cost: number;
    }
  | {
      readonly type: 'CoSwapped';
      readonly playerIndex: number;
      readonly primaryCo: CoId;
      readonly secondaryCo: CoId;
      readonly reason: 'manual' | 'primary_destroyed';
    }
  | {
      readonly type: 'UnitPushed';
      readonly unitId: string;
      readonly from: Coord;
      readonly to: Coord;
    }
  | {
      readonly type: 'CoKnockbackSlam';
      readonly attackerId: string;
      readonly defenderId: string;
      readonly bonusDamage: number;
    }
  | {
      readonly type: 'InsuranceRefunded';
      readonly playerIndex: number;
      readonly unitId: string;
      readonly amount: number;
    }
  | {
      readonly type: 'PowerActivated';
      readonly playerIndex: number;
      readonly coId: CoId;
      readonly secondaryCoId?: CoId;
      readonly kind: 'cop' | 'scop' | 'tag';
      readonly powerName: string;
      readonly tagline: string;
      readonly tagSynergyName?: string;
      readonly tagSynergyBonusPct?: number;
      readonly sevenRoll?: number;
      readonly raisedCoords?: readonly Coord[];
      readonly drilledCoords?: readonly Coord[];
      readonly spawnedUnitIds?: readonly string[];
    }
  | {
      readonly type: 'TagTurnStarted';
      readonly day: number;
      readonly playerIndex: number;
      readonly primaryCo: CoId;
      readonly partnerCo: CoId | null;
      readonly powerName: string;
      readonly tagline: string;
      readonly sevenRoll?: number;
      readonly drilledCoords?: readonly Coord[];
      readonly spawnedUnitIds?: readonly string[];
    }
  | {
      readonly type: 'SplashDamaged';
      readonly attackerId: string;
      readonly unitId: string;
      readonly pos: Coord;
      readonly damage: number;
    }
  | {
      readonly type: 'RelentlessRefreshed';
      readonly unitId: string;
      readonly pos: Coord;
    }
  | {
      readonly type: 'UnitTrapped';
      readonly unitId: string;
      readonly owner: number;
      readonly stopPos: Coord;
      readonly blockerPos: Coord;
      readonly blockerUnitId: string;
    }
  | {
      readonly type: 'BossDamaged';
      readonly bossId: 'rail_cannon';
      readonly partId: BossPartId;
      readonly attackerId: string;
      readonly pos: Coord;
      readonly damage: number;
      readonly remainingHp: number;
    }
  | {
      readonly type: 'BossPartDestroyed';
      readonly bossId: 'rail_cannon';
      readonly partId: BossPartId;
      readonly coords: readonly Coord[];
    }
  | {
      readonly type: 'BossMoved';
      readonly bossId: 'rail_cannon';
      readonly fromHeadX: number;
      readonly toHeadX: number;
      readonly steps: number;
    }
  | {
      readonly type: 'BossUnitRammed';
      readonly unitId: string;
      readonly unitType: UnitTypeId;
      readonly owner: number;
      readonly from: Coord;
      readonly to: Coord | null;
      readonly damage: number;
      readonly destroyed: boolean;
    }
  | {
      readonly type: 'BossBoilerHealed';
      readonly bossId: 'rail_cannon';
      readonly unitIds: readonly string[];
    }
  | {
      readonly type: 'BossTelegraphed';
      readonly bossId: 'rail_cannon';
      readonly center: Coord;
      readonly affectedCoords: readonly Coord[];
    }
  | {
      readonly type: 'BossBombarded';
      readonly bossId: 'rail_cannon';
      readonly center: Coord;
      readonly hitUnitIds: readonly string[];
      readonly damage: number;
    }
  | {
      readonly type: 'TacticalChainTriggered';
      readonly playerIndex: number;
      readonly chainCount: number;
      readonly reason: 'destroy' | 'capture' | 'breach' | 'heavy_strike';
      readonly energyBonus: number;
      readonly pos: Coord;
    }
  | {
      readonly type: 'RiskRewardBounty';
      readonly playerIndex: number;
      readonly kind: 'bold_capture' | 'bold_kill';
      readonly bonusFunds: number;
      readonly pos: Coord;
    }
  | {
      readonly type: 'ClosingFrontlineEroded';
      readonly playerIndex: number;
      readonly ringDepth: number;
      readonly affectedUnitIds: readonly string[];
      readonly damage: number;
    }
  | {
      readonly type: 'TurnStarted';
      readonly day: number;
      readonly playerIndex: number;
      readonly income: number;
    }
  | {
      readonly type: 'MatchEnded';
      readonly winner: number;
      readonly reason: WinReason;
    };

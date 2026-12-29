import { parseAsciiTerrain } from '../core/mapParser';
import { isEffectiveFogActive } from '../core/vision';
import type {
  CoId,
  Coord,
  FactionId,
  GameState,
  MapSpec,
  TerrainId,
  UnitTypeId,
  WeatherType
} from '../core/types';
import type { LocaleId } from '../i18n/types';
import {
  MISSION_BRIEFINGS,
  type MissionBriefingSpec
} from '../data/missionBriefings';
import { UNIT_DEFS } from '../data/units';
import { PAPER_PALETTE } from '../render/palette';

export interface MissionHazardTag {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
  readonly tone: 'weather' | 'fog' | 'terrain' | 'boss' | 'turn_limit' | 'survive' | 'tag';
}

export interface ForceSideSummary {
  readonly playerIndex: number;
  readonly faction: FactionId;
  readonly cos: readonly CoId[];
  readonly funds: number;
  readonly unitCount: number;
  readonly unitCountsByType: Readonly<Partial<Record<UnitTypeId, number>>>;
  readonly propertyCounts: {
    readonly hq: number;
    readonly factory: number;
    readonly airport: number;
    readonly city: number;
    readonly comTower: number;
  };
}

export interface MissionForceSummary {
  readonly ally: ForceSideSummary;
  readonly enemy: ForceSideSummary;
  readonly neutralProperties: {
    readonly city: number;
    readonly factory: number;
    readonly airport: number;
    readonly comTower: number;
  };
  readonly hasAirUnits: boolean;
  readonly hasIndirectUnits: boolean;
}

export type ChecklistItemStatus = 'pending' | 'in_progress' | 'done' | 'failed';

export interface MissionChecklistItem {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
  readonly status: ChecklistItemStatus;
  readonly kind: 'primary' | 'secondary' | 'pace';
  readonly coord?: Coord;
}

export interface ChecklistPillSummary {
  readonly code: string;
  readonly doneCount: number;
  readonly totalCount: number;
  readonly label: string;
}

export interface MinimapCell {
  readonly x: number;
  readonly y: number;
  readonly token: string;
  readonly terrain: TerrainId;
  readonly owner: number | null;
  readonly isBridge: boolean;
  readonly color: string;
}

/**
 * 暖纸艺战术小地图色板：严格采用 PAPER_PALETTE 暖纸色系，禁止使用 #000000 纯黑。
 */
export const TERRAIN_MINIMAP_PALETTE: Readonly<Record<TerrainId, string>> = {
  plain: PAPER_PALETTE.creamAlt,
  road: PAPER_PALETTE.kraft,
  forest: PAPER_PALETTE.sageBase,
  mountain: PAPER_PALETTE.kraftDeep,
  river: PAPER_PALETTE.river,
  mud: PAPER_PALETTE.mud,
  drawbridge: PAPER_PALETTE.woodPaper,
  pipe_wall: PAPER_PALETTE.slateDark,
  pipe_seam: PAPER_PALETTE.stampRed,
  city: PAPER_PALETTE.ivory,
  factory: PAPER_PALETTE.deskOakBase,
  airport: PAPER_PALETTE.rainPaper,
  com_tower: PAPER_PALETTE.washiPath,
  hq: PAPER_PALETTE.ink
};

const WEATHER_TAG_META: Readonly<
  Record<Exclude<WeatherType, 'clear'>, { readonly label: string; readonly detail: string }>
> = {
  acid_rain: {
    label: '酸雨天气',
    detail: '酸雨笼罩战区，空中与前线单位燃料消耗加剧'
  },
  smog: {
    label: '煤烟遮蔽',
    detail: '浓烟压制全体单位视距，需依赖侦察与电塔视野'
  },
  blizzard: {
    label: '暴风雪',
    detail: '严寒风暴拖慢机动力并加剧燃油消耗'
  },
  sandstorm: {
    label: '沙尘暴',
    detail: '强风沙尘压缩射程或侦察视野，谨防伏击'
  },
  thunderstorm: {
    label: '雷暴天候',
    detail: '高空雷暴频繁干扰航道与通讯'
  }
};

const WEATHER_TAG_META_EN: Readonly<
  Record<Exclude<WeatherType, 'clear'>, { readonly label: string; readonly detail: string }>
> = {
  acid_rain: {
    label: 'Acid Rain',
    detail: 'Acid rain drains extra fuel from frontline and air units each turn'
  },
  smog: {
    label: 'Heavy Smog',
    detail: 'Dense industrial soot trims sightlines; rely on scouts and com towers'
  },
  blizzard: {
    label: 'Blizzard',
    detail: 'Freezing squalls slow mobility and increase fuel burn'
  },
  sandstorm: {
    label: 'Sandstorm',
    detail: 'Gale-force dust narrows firing range and vision; watch for ambushes'
  },
  thunderstorm: {
    label: 'Thunderstorm',
    detail: 'High-altitude lightning disrupts flight corridors and comms'
  }
};

/**
 * 获取指定关卡的战前简报预设；遭遇战或未配置简报的地图返回 null。
 */
export function getMissionBriefing(mapId: string): MissionBriefingSpec | null {
  return MISSION_BRIEFINGS[mapId] ?? null;
}

/**
 * 从地图配置自动提取地形、天候、雾区、限期、Boss 与双 CO 等战场特征标签。
 */
export function getMissionHazardTags(
  mapSpec: MapSpec,
  locale: 'zh-CN' | 'en-US' = 'zh-CN'
): readonly MissionHazardTag[] {
  const isEn = locale === 'en-US';
  const tags: MissionHazardTag[] = [];
  const parsed = parseAsciiTerrain(mapSpec.size, mapSpec.rows);
  const flatTiles = parsed.flat();

  const fogActive = isEffectiveFogActive({
    fogEnabled: Boolean(mapSpec.fogEnabled),
    weather: mapSpec.weather ?? 'clear'
  });

  if (fogActive) {
    tags.push({
      id: 'fog',
      label: isEn ? 'Fog of War' : '迷雾战争',
      detail: isEn
        ? 'Unscouted hexes hide enemy movements; forests conceal ambushes'
        : mapSpec.fogEnabled
          ? '未侦察区域隐藏敌方动向，林地单位具备潜伏隐蔽性'
          : '当前天候伴随战争迷雾，未侦察区域隐藏敌方动向与林地伏兵',
      tone: 'fog'
    });
  }

  if (mapSpec.weather && mapSpec.weather !== 'clear') {
    const meta = isEn ? WEATHER_TAG_META_EN[mapSpec.weather] : WEATHER_TAG_META[mapSpec.weather];
    tags.push({
      id: `weather_${mapSpec.weather}`,
      label: meta.label,
      detail: meta.detail,
      tone: 'weather'
    });
  }

  if (mapSpec.boss) {
    tags.push({
      id: 'rail_boss',
      label: isEn ? 'Rail Behemoth' : '铁道巨炮',
      detail: isEn
        ? 'Armored rail cannon advances along the tracks—destroy its turret car before it hits the terminus'
        : `「${mapSpec.boss.name}」沿铁轨推进，须在撞入终点站前摧毁炮塔车`,
      tone: 'boss'
    });
  }

  if (mapSpec.units?.some((u) => u.type === 'LEV')) {
    tags.push({
      id: 'leviathan',
      label: isEn ? 'Behemoth Tank' : '末日巨像',
      detail: isEn
        ? 'Heavily armored super-tank deployed; soften with indirect fire before closing in'
        : '敌阵部署高甲决战巨像，推荐远程削甲后集火合围',
      tone: 'boss'
    });
  }

  const seamCount = flatTiles.filter((t) => t.terrain === 'pipe_seam').length;
  if (seamCount > 0) {
    tags.push({
      id: 'pipe_seam',
      label: isEn ? `Pipe Seams ×${seamCount}` : `管线接缝 ×${seamCount}`,
      detail: isEn
        ? '99HP breachable brass seams; shatter them to punch through impassable pipe walls'
        : '99HP 可击穿接缝；摧毁后可撕开原本不可通行的黄铜管墙',
      tone: 'terrain'
    });
  }

  if (flatTiles.some((t) => t.terrain === 'mud')) {
    tags.push({
      id: 'mud',
      label: isEn ? 'Marshland' : '泥沼湿地',
      detail: isEn
        ? 'Bogs down wheeled and heavy tracked units; Hover Assault glides straight across'
        : '轮式与重履带通过受阻，气垫坦可无阻高速穿越',
      tone: 'terrain'
    });
  }

  const comTowerCount = flatTiles.filter((t) => t.terrain === 'com_tower').length;
  if (comTowerCount > 0) {
    tags.push({
      id: 'com_tower',
      label: isEn ? `Com Towers ×${comTowerCount}` : `增幅电塔 ×${comTowerCount}`,
      detail: isEn
        ? 'Each controlled Com Tower grants +10% global ATK and expanded vision'
        : '每控制一座电塔可为全军提供 +10% 攻击加成与额外视野',
      tone: 'terrain'
    });
  }

  if (mapSpec.campaign?.surviveDays) {
    tags.push({
      id: 'survive_days',
      label: isEn ? `Hold ${mapSpec.campaign.surviveDays}D` : `坚守 ${mapSpec.campaign.surviveDays} 日`,
      detail: isEn
        ? `Defend your HQ through the end of Day ${mapSpec.campaign.surviveDays}`
        : `保住己方 HQ 并撑过第 ${mapSpec.campaign.surviveDays} 天结束`,
      tone: 'survive'
    });
  }

  if (mapSpec.campaign?.turnLimitDays) {
    tags.push({
      id: 'turn_limit',
      label: isEn ? `Limit ${mapSpec.campaign.turnLimitDays}D` : `限期 ${mapSpec.campaign.turnLimitDays} 日`,
      detail: isEn
        ? `Achieve victory before the end of Day ${mapSpec.campaign.turnLimitDays}`
        : `须在第 ${mapSpec.campaign.turnLimitDays} 天结束前达成胜利条件`,
      tone: 'turn_limit'
    });
  }

  if (mapSpec.tagEnabled) {
    tags.push({
      id: 'tag_enabled',
      label: isEn ? 'Dual CO Tag' : '双 CO 换席',
      detail: isEn
        ? 'Supports primary/secondary CO swapping and Dual Strike Tag powers'
        : '支持主副指挥官切席协同与 TAG 联动技能',
      tone: 'tag'
    });
  }

  return tags;
}

function buildSideSummary(
  mapSpec: MapSpec,
  playerIndex: number,
  flatTiles: readonly { readonly terrain: TerrainId; readonly owner: number | null }[]
): ForceSideSummary {
  const player = mapSpec.players[playerIndex];
  const faction: FactionId = player?.faction ?? (playerIndex === 0 ? 'crimson' : 'soot');
  const cos = (player?.cos ?? []) as readonly CoId[];
  const funds = player?.funds ?? 0;

  const unitCountsByType: Partial<Record<UnitTypeId, number>> = {};
  let unitCount = 0;
  for (const unit of mapSpec.units ?? []) {
    if (unit.owner !== playerIndex) continue;
    unitCount += 1;
    unitCountsByType[unit.type] = (unitCountsByType[unit.type] ?? 0) + 1;
  }

  let hq = 0;
  let factory = 0;
  let airport = 0;
  let city = 0;
  let comTower = 0;
  for (const tile of flatTiles) {
    if (tile.owner !== playerIndex) continue;
    switch (tile.terrain) {
      case 'hq':
        hq += 1;
        break;
      case 'factory':
        factory += 1;
        break;
      case 'airport':
        airport += 1;
        break;
      case 'city':
        city += 1;
        break;
      case 'com_tower':
        comTower += 1;
        break;
      default:
        break;
    }
  }

  return {
    playerIndex,
    faction,
    cos,
    funds,
    unitCount,
    unitCountsByType,
    propertyCounts: {
      hq,
      factory,
      airport,
      city,
      comTower
    }
  };
}

/**
 * 汇总地图初始双方兵力、指挥官配置、资金与设施分布，供战前简报面板展示。
 */
export function getForceSummary(mapSpec: MapSpec): MissionForceSummary {
  const parsed = parseAsciiTerrain(mapSpec.size, mapSpec.rows);
  const flatTiles = parsed.flat();

  const ally = buildSideSummary(mapSpec, 0, flatTiles);
  const enemy = buildSideSummary(mapSpec, 1, flatTiles);

  let city = 0;
  let factory = 0;
  let airport = 0;
  let comTower = 0;
  for (const tile of flatTiles) {
    if (tile.owner !== null) continue;
    if (tile.terrain === 'city') city += 1;
    else if (tile.terrain === 'factory') factory += 1;
    else if (tile.terrain === 'airport') airport += 1;
    else if (tile.terrain === 'com_tower') comTower += 1;
  }

  const allUnits = mapSpec.units ?? [];
  const hasAirUnits = allUnits.some((u) => UNIT_DEFS[u.type].moveType === 'AIR');
  const hasIndirectUnits = allUnits.some((u) => UNIT_DEFS[u.type].isIndirect);

  return {
    ally,
    enemy,
    neutralProperties: { city, factory, airport, comTower },
    hasAirUnits,
    hasIndirectUnits
  };
}

function findTileCoords(
  state: GameState,
  predicate: (terrain: TerrainId, owner: number | null) => boolean
): Coord[] {
  const result: Coord[] = [];
  for (let y = 0; y < state.height; y++) {
    const row = state.tiles[y];
    if (!row) continue;
    for (let x = 0; x < state.width; x++) {
      const tile = row[x];
      if (!tile) continue;
      if (predicate(tile.terrain, tile.owner)) {
        result.push({ x, y });
      }
    }
  }
  return result;
}

/**
 * 依据实时对局状态与地图预设，推导动态任务清单与 S 级速度基准进度。
 */
export function evaluateMissionChecklist(
  state: GameState,
  mapSpec?: MapSpec,
  locale: LocaleId = 'zh-CN'
): readonly MissionChecklistItem[] {
  const isEn = locale === 'en-US';
  const items: MissionChecklistItem[] = [];
  const campaign = state.campaign ?? mapSpec?.campaign ?? null;
  const allyHq = findTileCoords(state, (t, o) => t === 'hq' && o === 0)[0];
  const enemyHq = findTileCoords(state, (t, o) => t === 'hq' && o !== null && o !== 0)[0];

  if (state.boss) {
    const turret = state.boss.parts.find((p) => p.id === 'turret') ?? state.boss.parts[2];
    const engine = state.boss.parts.find((p) => p.id === 'engine') ?? state.boss.parts[0];
    const turretCoord: Coord = { x: turret.headX, y: state.boss.railRow };
    const stationCoord: Coord = { x: state.boss.targetStationX, y: state.boss.railRow };
    const distance = Math.max(0, engine.headX - state.boss.targetStationX);
    const bossLabel = isEn ? 'Thunderbolt' : state.boss.name;

    items.push({
      id: 'rail_boss_turret',
      label: isEn
        ? `Destroy "${bossLabel}" Main Turret Car`
        : `击毁「${state.boss.name}」巨炮炮塔车`,
      detail:
        turret.hp <= 0 || state.winner === 0
          ? isEn
            ? 'Main turret car destroyed'
            : '巨炮炮塔车已彻底击毁'
          : isEn
            ? `Remaining HP ${turret.hp}/${turret.maxHp} at (${turret.headX}, ${state.boss.railRow})`
            : `剩余耐久 ${turret.hp}/${turret.maxHp} HP（位置 (${turret.headX}, ${state.boss.railRow})）`,
      status:
        turret.hp <= 0 || state.winner === 0
          ? 'done'
          : state.winner !== null
            ? 'failed'
            : 'in_progress',
      kind: 'primary',
      coord: turretCoord
    });

    items.push({
      id: 'rail_boss_station',
      label: isEn
        ? `Stop the train before Terminus (${state.boss.targetStationX}, ${state.boss.railRow})`
        : `阻止列车驶入终点站 (${state.boss.targetStationX}, ${state.boss.railRow})`,
      detail:
        state.winReason === 'boss_escaped'
          ? isEn
            ? 'The rail behemoth breached the terminus'
            : '列车已冲入终点站，防线失守'
          : state.winner !== null && state.winner !== 0
            ? isEn
              ? 'Defense line collapsed before stopping the train'
              : '防线失守，未能阻截铁甲巨兽'
            : engine.hp <= 0
              ? isEn
                ? 'Locomotive disabled — train halted'
                : '装甲车头已击毁，列车停止西进'
              : isEn
                ? `${distance} hexes remaining to Terminus`
                : `车头距终点站尚余 ${distance} 格`,
      status:
        state.winReason === 'boss_escaped' || (state.winner !== null && state.winner !== 0)
          ? 'failed'
          : state.winner === 0
            ? 'done'
            : 'in_progress',
      kind: 'primary',
      coord: stationCoord
    });
  } else if (campaign?.surviveDays) {
    const targetDays = campaign.surviveDays;
    items.push({
      id: 'survive_days',
      label: isEn
        ? `Hold the line through end of Day ${targetDays}`
        : `坚守防线至第 ${targetDays} 天结束`,
      detail:
        state.winner === 0
          ? isEn
            ? `Successfully held for ${targetDays} days`
            : `已成功坚守满 ${targetDays} 天`
          : state.winner !== null
            ? isEn
              ? 'Defense line or HQ lost'
              : '己方防线或 HQ 失守'
            : isEn
              ? `Day ${Math.min(state.day, targetDays)}/${targetDays} — protect your HQ`
              : `当前第 ${Math.min(state.day, targetDays)}/${targetDays} 天（保住己方 HQ）`,
      status:
        state.winner === 0
          ? 'done'
          : state.winner !== null
            ? 'failed'
            : 'in_progress',
      kind: 'primary',
      ...(allyHq ? { coord: allyHq } : {})
    });
  } else {
    const enemyUnits = state.units.filter((u) => u.owner !== 0 && !u.loadedInId);
    const enemyHqProgress = enemyHq
      ? state.tiles[enemyHq.y]?.[enemyHq.x]?.captureProgress ?? 0
      : 0;
    const fogActive = isEffectiveFogActive(state);
    const enemyStatusText = fogActive
      ? enemyUnits.length > 0
        ? isEn
          ? `${enemyUnits.length} enemies spotted (more may hide in fog)`
          : `视野内敌军 ${enemyUnits.length} 支（迷雾隐藏未知伏兵）`
        : isEn
          ? 'Enemies hidden in fog — scout ahead'
          : '敌军隐蔽于迷雾中（需侦察点亮）'
      : isEn
        ? `${enemyUnits.length} enemies remaining`
        : `敌军残存 ${enemyUnits.length} 支`;
    items.push({
      id: 'capture_or_rout',
      label: enemyHq
        ? isEn
          ? `Capture enemy HQ (${enemyHq.x}, ${enemyHq.y}) or rout all foes`
          : `夺取敌方 HQ (${enemyHq.x}, ${enemyHq.y}) 或全歼敌军`
        : isEn
          ? 'Rout all enemy forces'
          : '全歼敌方部队',
      detail:
        state.winner === 0
          ? state.winReason === 'hq_captured'
            ? isEn
              ? 'Enemy HQ captured'
              : '敌方司令部已占领'
            : isEn
              ? 'All enemy units routed'
              : '敌方部队已全灭'
          : state.winner !== null
            ? isEn
              ? 'Objective failed'
              : '作战未能达成目标'
            : `${enemyStatusText}${
                enemyHqProgress > 0
                  ? isEn
                    ? ` · HQ Cap ${enemyHqProgress}/20`
                    : ` · HQ 占领 ${enemyHqProgress}/20`
                  : ''
              }`,
      status:
        state.winner === 0
          ? 'done'
          : state.winner !== null
            ? 'failed'
            : 'in_progress',
      kind: 'primary',
      ...(enemyHq ? { coord: enemyHq } : {})
    });

    if (campaign?.turnLimitDays) {
      const limit = campaign.turnLimitDays;
      const daysLeft = Math.max(0, limit - state.day + 1);
      const limitExceeded =
        state.winReason === 'turn_limit' ||
        (state.winner !== null && state.winner !== 0 && state.day > limit);
      const defeatedEarly = state.winner !== null && state.winner !== 0 && !limitExceeded;

      items.push({
        id: 'turn_limit',
        label: isEn ? `Win before end of Day ${limit}` : `第 ${limit} 天结束前完胜`,
        detail: limitExceeded
          ? isEn
            ? `Exceeded ${limit}-day limit`
            : `已超过 ${limit} 天时限`
          : defeatedEarly
            ? isEn
              ? `Defeated on Day ${state.day}`
              : `第 ${state.day} 天作战失利，未能在时限内完胜`
            : state.winner === 0
              ? isEn
                ? `Cleared on Day ${state.day}/${limit}`
                : `第 ${state.day}/${limit} 天提前完胜`
              : isEn
                ? `Day ${state.day}/${limit} (${daysLeft}D left)`
                : `当前第 ${state.day}/${limit} 天（剩余 ${daysLeft} 天）`,
        status:
          limitExceeded || defeatedEarly
            ? 'failed'
            : state.winner === 0
              ? 'done'
              : 'in_progress',
        kind: 'primary'
      });
    }
  }

  // 管线接缝进度
  const originalSeamCoords: Coord[] = mapSpec
    ? parseAsciiTerrain(mapSpec.size, mapSpec.rows)
        .flat()
        .filter((cell) => cell.terrain === 'pipe_seam')
        .map((cell) => ({ x: cell.x, y: cell.y }))
    : [];
  const liveSeamCoords = findTileCoords(state, (t) => t === 'pipe_seam');

  if (originalSeamCoords.length > 0 || liveSeamCoords.length > 0) {
    const totalSeams =
      originalSeamCoords.length > 0 ? originalSeamCoords.length : liveSeamCoords.length;
    const liveSeamEntries = liveSeamCoords.map((coord) => ({
      coord,
      hp: state.tiles[coord.y]?.[coord.x]?.seamHp ?? 99
    }));
    const brokenCount =
      originalSeamCoords.length > 0
        ? originalSeamCoords.filter(
            (c) => state.tiles[c.y]?.[c.x]?.terrain !== 'pipe_seam'
          ).length
        : 0;
    const anyDamaged = liveSeamEntries.some((entry) => entry.hp < 99);
    const focusSeam = liveSeamEntries[0]?.coord ?? originalSeamCoords[0];

    items.push({
      id: 'pipe_seams',
      label: isEn
        ? `Breach Pipe Seams (${brokenCount}/${totalSeams})`
        : `击穿管线接缝 (${brokenCount}/${totalSeams})`,
      detail:
        liveSeamEntries.length === 0
          ? isEn
            ? 'All brass pipe seams breached'
            : '全部黄铜管线接缝已击穿，通路敞开'
          : isEn
            ? `${liveSeamEntries.length} intact (${liveSeamEntries
                .map((s) => `${s.hp}HP`)
                .join(' / ')})`
            : `待破接缝 ${liveSeamEntries.length} 处（${liveSeamEntries
                .map((s) => `${s.hp}HP`)
                .join(' / ')}）`,
      status:
        liveSeamEntries.length === 0
          ? 'done'
          : brokenCount > 0 || anyDamaged
            ? 'in_progress'
            : 'pending',
      kind: 'secondary',
      ...(focusSeam ? { coord: focusSeam } : {})
    });
  }

  // 关键战术设施：增幅电塔 & 空港
  const comTowers = findTileCoords(state, (t) => t === 'com_tower');
  if (comTowers.length > 0) {
    const ownedTowers = comTowers.filter((c) => state.tiles[c.y]?.[c.x]?.owner === 0);
    const nextTower = comTowers.find((c) => state.tiles[c.y]?.[c.x]?.owner !== 0) ?? comTowers[0];
    items.push({
      id: 'com_towers',
      label: isEn
        ? `Capture Com Towers (${ownedTowers.length}/${comTowers.length})`
        : `夺取增幅电塔 (${ownedTowers.length}/${comTowers.length})`,
      detail:
        ownedTowers.length === comTowers.length
          ? isEn
            ? `Army gains +${ownedTowers.length * 10}% global ATK`
            : `全军获得 +${ownedTowers.length * 10}% 攻击加成`
          : isEn
            ? `Each tower grants +10% ATK & +3 vision (${ownedTowers.length} held)`
            : `每座电塔提供 +10% 攻击与 +3 视野（已控 ${ownedTowers.length} 座）`,
      status:
        ownedTowers.length === comTowers.length
          ? 'done'
          : ownedTowers.length > 0
            ? 'in_progress'
            : 'pending',
      kind: 'secondary',
      ...(nextTower ? { coord: nextTower } : {})
    });
  }

  const airports = findTileCoords(state, (t) => t === 'airport');
  if (airports.length > 0) {
    const ownedAirports = airports.filter((c) => state.tiles[c.y]?.[c.x]?.owner === 0);
    const nextAirport = airports.find((c) => state.tiles[c.y]?.[c.x]?.owner !== 0) ?? airports[0];
    items.push({
      id: 'airports',
      label: isEn
        ? `Secure Frontline Airports (${ownedAirports.length}/${airports.length})`
        : `控制前线空港 (${ownedAirports.length}/${airports.length})`,
      detail:
        ownedAirports.length === airports.length
          ? isEn
            ? 'All frontline air supply hubs secured'
            : '前线制空补给节点已全部掌握'
          : isEn
            ? 'Capture airports to deploy and repair air units'
            : '夺占空港可生产并修复空中部队',
      status:
        ownedAirports.length === airports.length
          ? 'done'
          : ownedAirports.length > 0
            ? 'in_progress'
            : 'pending',
      kind: 'secondary',
      ...(nextAirport ? { coord: nextAirport } : {})
    });
  }

  // S 级评价基准天数追踪
  const parDays = campaign?.parDays ?? (state.width >= 14 ? 12 : 9);
  const daysOver = state.day - parDays;
  const paceStatus: ChecklistItemStatus =
    state.winner === 0
      ? state.day <= parDays
        ? 'done'
        : 'failed'
      : state.winner !== null
        ? 'failed'
        : state.day <= parDays
          ? 'in_progress'
          : 'failed';

  items.push({
    id: 's_rank_pace',
    label: isEn ? `S-Rank Speed Par · ≤ ${parDays}D` : `S 级速度基准 · ≤ ${parDays} 天`,
    detail:
      state.winner === 0
        ? state.day <= parDays
          ? isEn
            ? `Cleared on Day ${state.day} (Full S-Rank speed)`
            : `第 ${state.day} 天达成胜利（符合 S 级速度满分）`
          : isEn
            ? `Cleared on Day ${state.day} (+${daysOver}D over par)`
            : `第 ${state.day} 天通关（超出基准 ${daysOver} 天）`
        : state.winner !== null
          ? isEn
            ? `Match ended on Day ${state.day}`
            : `第 ${state.day} 天战局结束`
          : state.day <= parDays
            ? isEn
              ? `Day ${state.day}/${parDays} (${parDays - state.day}D buffer left)`
              : `当前第 ${state.day}/${parDays} 天（尚余 ${parDays - state.day} 天缓冲）`
            : isEn
              ? `Over par by ${daysOver}D (Day ${state.day}/${parDays})`
              : `已超出基准 ${daysOver} 天（第 ${state.day}/${parDays} 天）`,
    status: paceStatus,
    kind: 'pace'
  });

  return items;
}

/**
 * 格式化左上角折叠态任务胶囊的摘要文本与完成计数（排除仅作节奏参照的 S 级速度项）。
 */
export function formatChecklistPillSummary(
  state: GameState,
  mapSpec?: MapSpec,
  locale: LocaleId = 'zh-CN'
): ChecklistPillSummary {
  const items = evaluateMissionChecklist(state, mapSpec, locale);
  const objectiveItems = items.filter((item) => item.kind !== 'pace');
  const pool = objectiveItems.length > 0 ? objectiveItems : items;
  const doneCount = pool.filter((item) => item.status === 'done').length;
  const totalCount = pool.length;
  const code = state.campaign?.code ?? mapSpec?.campaign?.code ?? state.mapId;
  return {
    code,
    doneCount,
    totalCount,
    label:
      locale === 'en-US'
        ? `${code} Orders ${doneCount}/${totalCount}`
        : `${code} 要务 ${doneCount}/${totalCount}`
  };
}

/**
 * 解析地图 ASCII 行数据为带暖纸艺配色的二维网格，供 HexBriefingMinimap 渲染使用。
 */
export function parseMapSymbolGrid(mapSpec: MapSpec): readonly (readonly MinimapCell[])[] {
  const parsed = parseAsciiTerrain(mapSpec.size, mapSpec.rows);
  return parsed.map((row) =>
    row.map((cell) => {
      let color = TERRAIN_MINIMAP_PALETTE[cell.terrain];
      if (cell.owner !== null) {
        const ownerFaction = mapSpec.players[cell.owner]?.faction;
        if (ownerFaction) {
          color = PAPER_PALETTE.factions[ownerFaction][1];
        }
      }
      return {
        x: cell.x,
        y: cell.y,
        token: cell.token,
        terrain: cell.terrain,
        owner: cell.owner,
        isBridge: cell.isBridge,
        color
      };
    })
  );
}

import {
  computeBuildingVisionCoords,
  computeClosingFrontline,
  computeEnemyZocKeys,
  computeNewlyRevealedFogCoords,
  computeUnitVisionCoords,
  coordKey,
  createInitialStateFromMap,
  doesUnitIgnoreZoc,
  findOwnedHqPos,
  getBoardAuraHexes,
  getBossTelegraphCoords,
  getEffectiveUnitMove,
  getHexNeighbors,
  getUnitAt,
  hexDistance,
  unitExertsZoc
} from '../core';
import type { CoId, Coord, GameState, MapSpec } from '../core/types';
import { CO_DEFS, PLAYABLE_CO_IDS } from '../data/cos';
import { BUILTIN_MAPS, getBuiltinMap } from '../data/maps';
import { TERRAIN_DEFS } from '../data/terrain';
import { UNIT_DEFS } from '../data/units';
import { hexToWorld } from '../render/hexGeometry';
import { PAPER_PALETTE } from '../render/palette';
import type { MatchRenderOverlay, SceneViewMode } from '../render/SceneRenderer';
import {
  hasForceUnlockParam,
  isCoUnlocked,
  loadCampaignProgress,
  type CampaignProgressMap
} from './campaignProgress';
import {
  findBestQuickAttack,
  type ControlScheme,
  type UiSelectionState
} from './interaction';
import type { OpponentMode } from './MatchHud';

export const FACTION_LABELS: Record<'crimson' | 'azure' | 'amber' | 'verdant' | 'soot', string> = {
  crimson: '绯红联邦',
  azure: '蔚蓝同盟',
  amber: '琥珀共和',
  verdant: '苍翠议会',
  soot: '煤烟辛迪加'
};

export function readInstantStoryText(): boolean {
  try {
    if (new URLSearchParams(window.location.search).has('e2e_m2b')) {
      return true;
    }
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return false;
  }
}

export function readInitialViewMode(): SceneViewMode {
  const view = new URLSearchParams(window.location.search).get('view');
  if (view === 'catalog') return 'catalog';
  if (view === 'diorama') return 'diorama';
  if (view === 'turntable') return 'turntable';
  return 'match';
}

export function readInitialMapId(): string {
  const mapParam = new URLSearchParams(window.location.search).get('map');
  if (mapParam && BUILTIN_MAPS.some((m) => m.id === mapParam)) {
    return mapParam;
  }
  return 'rivet_outpost';
}

export function readAutostart(): boolean {
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

export function shouldStartOnTitle(): boolean {
  const params = new URLSearchParams(window.location.search);
  if (readInitialViewMode() !== 'match') return false;
  if (readAutostart()) return false;
  if (params.has('map')) return false;
  return true;
}

export function readSkipWelcome(): boolean {
  return new URLSearchParams(window.location.search).get('skip_welcome') === '1';
}

export function readInitialTagEnabled(): boolean {
  return new URLSearchParams(window.location.search).get('tag') !== '0';
}

export function readInitialFogEnabled(): boolean {
  return new URLSearchParams(window.location.search).get('fog') === '1';
}

export function readInitialCos(
  progress: CampaignProgressMap = loadCampaignProgress(),
  forceUnlockAll: boolean = hasForceUnlockParam()
): readonly [CoId, CoId] {
  const params = new URLSearchParams(window.location.search);
  const c1 = params.get('co1') as CoId | null;
  const c2 = params.get('co2') as CoId | null;
  const p1: CoId = c1 && isCoUnlocked(c1, progress, forceUnlockAll) ? c1 : 'blaze';
  let p2: CoId = c2 && isCoUnlocked(c2, progress, forceUnlockAll) ? c2 : 'dolly';
  if (p2 === p1) {
    p2 = PLAYABLE_CO_IDS.find((id) => id !== p1) ?? 'dolly';
  }
  return [p1, p2];
}

export function buildMapSpecWithPlayerCos(
  base: MapSpec,
  cos: readonly [CoId, CoId] | null,
  tagEnabled: boolean,
  fogEnabled?: boolean
): MapSpec {
  const isLockedCampaign = base.mode === 'campaign' && base.campaign?.lockLoadout !== false;
  const withTag: MapSpec = isLockedCampaign
    ? base
    : { ...base, tagEnabled, ...(fogEnabled !== undefined ? { fogEnabled } : {}) };
  if (!cos) {
    return withTag;
  }
  const [primary, secondary] = cos;
  return {
    ...withTag,
    players: base.players.map((p, idx) =>
      idx === 0
        ? {
            ...p,
            faction: CO_DEFS[primary].faction,
            cos: [primary, secondary]
          }
        : p
    )
  };
}

export function findSpawnTileForCo(state: GameState, coId: CoId, preferCoord?: Coord | null): Coord {
  const def = UNIT_DEFS[CO_DEFS[coId].vehicleBenchmark];
  const isPassable = (c: Coord): boolean => {
    if (getUnitAt(state, c)) return false;
    const tile = state.tiles[c.y]?.[c.x];
    return Boolean(tile && TERRAIN_DEFS[tile.terrain].moveCost[def.moveType] !== null);
  };
  if (preferCoord && isPassable(preferCoord)) {
    return preferCoord;
  }
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const c = { x, y };
      if (isPassable(c)) return c;
    }
  }
  return { x: 0, y: 0 };
}

export function createInitialAppState(): GameState {
  const base = getBuiltinMap(readInitialMapId());
  const params = new URLSearchParams(window.location.search);
  const hasCoParam = params.has('co1') || params.has('co2');
  const tagEnabled = readInitialTagEnabled();
  const fogEnabled = params.get('fog') === '1' ? true : undefined;
  const state = createInitialStateFromMap(
    buildMapSpecWithPlayerCos(base, hasCoParam ? readInitialCos() : null, tagEnabled, fogEnabled),
    20261124
  );

  if (readAutostart() && params.get('e2e_m2b') === 'tag') {
    const p0 = state.players[0]!;
    const pri = p0.primaryCo;
    const sec = p0.secondaryCo ?? 'dolly';
    const hq = findOwnedHqPos(state, 0);
    const priPos = findSpawnTileForCo(state, pri, hq);
    const priDef = UNIT_DEFS[CO_DEFS[pri].vehicleBenchmark];
    let nextSeq = state.nextUnitSeq;
    const priUnit = {
      id: `u_${nextSeq++}`,
      type: priDef.id,
      owner: 0,
      pos: priPos,
      hp: 100,
      fuel: priDef.maxFuel,
      ammo: priDef.maxAmmo,
      acted: false,
      isCoVehicle: pri,
      cargoIds: [],
      loadedInId: null
    };
    const withPri: GameState = { ...state, units: [...state.units, priUnit], nextUnitSeq: nextSeq };
    const secPos = findSpawnTileForCo(withPri, sec, {
      x: Math.min(state.width - 1, priPos.x + 1),
      y: priPos.y + 1
    });
    const secDef = UNIT_DEFS[CO_DEFS[sec].vehicleBenchmark];
    const secUnit = {
      id: `u_${nextSeq++}`,
      type: secDef.id,
      owner: 0,
      pos: secPos,
      hp: 100,
      fuel: secDef.maxFuel,
      ammo: secDef.maxAmmo,
      acted: false,
      isCoVehicle: sec,
      cargoIds: [],
      loadedInId: null
    };
    return {
      ...withPri,
      day: 5,
      units: [...withPri.units, secUnit],
      nextUnitSeq: nextSeq,
      players: withPri.players.map((p, idx) =>
        idx === 0
          ? {
              ...p,
              freeSortiesUsed: 2,
              coDeployedOnce: { ...p.coDeployedOnce, [pri]: true, [sec]: true },
              energy: {
                ...p.energy,
                [pri]: CO_DEFS[pri].scopStars,
                [sec]: CO_DEFS[sec].scopStars
              }
            }
          : p
      )
    };
  }

  if (readAutostart() && params.get('e2e_m3a') === 'win') {
    return {
      ...state,
      day: state.campaign?.surviveDays ?? 6,
      activePlayer: 1
    };
  }

  return state;
}

export function readInitialOpponentMode(): OpponentMode {
  const params = new URLSearchParams(window.location.search);
  if (params.get('ai') === '1') return 'ai';
  if (params.get('ai') === '0') return 'hotseat';
  if (params.get('autostart') === '1') return 'hotseat';
  return 'ai';
}

export function isAiActiveTurn(state: GameState, mode: OpponentMode): boolean {
  if (mode !== 'ai' || state.winner !== null || state.activePlayer === 0) {
    return false;
  }
  const active = state.players[state.activePlayer];
  return Boolean(active?.ai ?? true);
}

export function computeValidPickTargetKeys(
  state: GameState,
  uiState: UiSelectionState,
  scheme: ControlScheme
): ReadonlySet<string> | undefined {
  if (uiState.mode === 'action_menu') {
    return new Set(uiState.actions.attackTargets.map(coordKey));
  }
  if (uiState.mode === 'unit_selected') {
    const keys = new Set<string>(uiState.reachable.keys());
    for (const c of uiState.staticAttackTargets) {
      keys.add(coordKey(c));
    }
    if (uiState.hoverPreview) {
      keys.add(coordKey(uiState.hoverPreview.target));
    }
    if (scheme === 'quick') {
      const attacker = state.units.find((u) => u.id === uiState.unitId);
      if (attacker) {
        for (const u of state.units) {
          if (u.loadedInId || u.owner === attacker.owner || u.type !== 'GUN') continue;
          const k = coordKey(u.pos);
          if (!keys.has(k) && findBestQuickAttack(state, uiState.unitId, uiState.reachable, u.pos)) {
            keys.add(k);
          }
        }
      }
    }
    return keys;
  }
  if (uiState.mode === 'aiming') {
    return new Set(uiState.actions.attackTargets.map(coordKey));
  }
  if (uiState.mode === 'quick_aim_confirm') {
    return new Set([coordKey(uiState.target)]);
  }
  if (uiState.mode === 'drop_select') {
    return new Set(uiState.dropTargets.map((d) => coordKey(d.dropPos)));
  }
  return undefined;
}

export function computeYawFromPath(
  path: readonly Coord[],
  cols: number,
  rows: number
): number | undefined {
  if (path.length >= 2) {
    const a = path[path.length - 2]!;
    const b = path[path.length - 1]!;
    const aw = hexToWorld(a.x, a.y, cols, rows);
    const bw = hexToWorld(b.x, b.y, cols, rows);
    return Math.atan2(bw.wx - aw.wx, bw.wz - aw.wz);
  }
  return undefined;
}

export function computeYawBetween(from: Coord, to: Coord, cols: number, rows: number): number | undefined {
  const fw = hexToWorld(from.x, from.y, cols, rows);
  const tw = hexToWorld(to.x, to.y, cols, rows);
  const dx = tw.wx - fw.wx;
  const dz = tw.wz - fw.wz;
  return Math.hypot(dx, dz) > 1e-4 ? Math.atan2(dx, dz) : undefined;
}

export function computeVisibleZocCoords(
  state: GameState,
  uiState: UiSelectionState,
  hoveredCoord: Coord | null
): Coord[] {
  if (uiState.mode === 'unit_selected') {
    const unit = state.units.find((u) => u.id === uiState.unitId && !u.loadedInId);
    if (!unit || doesUnitIgnoreZoc(state, unit)) {
      return [];
    }
    const maxDist = getEffectiveUnitMove(state, unit) + 2;
    const keys = computeEnemyZocKeys(state, unit.owner);
    const out: Coord[] = [];
    for (const k of keys) {
      const [xs, ys] = k.split(',');
      const c: Coord = { x: Number(xs), y: Number(ys) };
      if (hexDistance(unit.pos, c) <= maxDist) {
        out.push(c);
      }
    }
    return out;
  }

  if (uiState.mode === 'idle' && hoveredCoord) {
    const u = getUnitAt(state, hoveredCoord);
    if (u && unitExertsZoc(u)) {
      return getHexNeighbors(u.pos, state.width, state.height);
    }
  }
  return [];
}

export function computeOverlay(
  state: GameState,
  uiState: UiSelectionState,
  hoveredCoord: Coord | null,
  cursorCoord: Coord | null,
  vision: { readonly fogActive: boolean; readonly visibleTileKeys: ReadonlySet<string> },
  hideAllForHandoff: boolean,
  precomputedFogCoords?: readonly Coord[],
  precomputedAuraHexes?: ReadonlyArray<{ readonly coord: Coord; readonly colorHex: string }>,
  dangerCoords: readonly Coord[] = []
): MatchRenderOverlay {
  let reachableCoords: readonly Coord[] = [];
  let attackableCoords: readonly Coord[] = [];
  let pathCoords: readonly Coord[] = [];
  let pendingUnitOverride: MatchRenderOverlay['pendingUnitOverride'] = null;
  const fogCoords =
    precomputedFogCoords ??
    (() => {
      const out: Coord[] = [];
      if (hideAllForHandoff || vision.fogActive) {
        for (let y = 0; y < state.height; y++) {
          for (let x = 0; x < state.width; x++) {
            if (hideAllForHandoff || !vision.visibleTileKeys.has(`${x},${y}`)) {
              out.push({ x, y });
            }
          }
        }
      }
      return out;
    })();
  const zocCoords = computeVisibleZocCoords(state, uiState, hoveredCoord);
  const auraHexes =
    precomputedAuraHexes ??
    getBoardAuraHexes(state).map((a) => ({
      coord: a.coord,
      colorHex: a.coId === 'noah' ? PAPER_PALETTE.riverLine : PAPER_PALETTE.factions.soot[1]
    }));

  if (uiState.mode === 'unit_selected') {
    reachableCoords = [...uiState.reachable.values()].map((r) => r.pos);
    attackableCoords = uiState.staticAttackTargets;

    if (uiState.hoverPreview) {
      attackableCoords = [uiState.hoverPreview.target];
      pathCoords = uiState.hoverPreview.path;
    } else if (hoveredCoord) {
      const hoverReach = uiState.reachable.get(coordKey(hoveredCoord));
      if (hoverReach) {
        pathCoords = hoverReach.path;
      }
    }
  } else if (uiState.mode === 'action_menu' || uiState.mode === 'aiming') {
    attackableCoords = uiState.actions.attackTargets;
    pathCoords = uiState.path;
    const hullYaw = computeYawFromPath(uiState.path, state.width, state.height);
    const turretYaw =
      uiState.mode === 'aiming' && uiState.previewTarget
        ? computeYawBetween(uiState.dest, uiState.previewTarget, state.width, state.height) ?? hullYaw
        : hullYaw;
    pendingUnitOverride = { unitId: uiState.unitId, pos: uiState.dest, hullYaw, turretYaw };
  } else if (uiState.mode === 'quick_aim_confirm') {
    attackableCoords = [uiState.target];
    pathCoords = uiState.path;
    const hullYaw = computeYawFromPath(uiState.path, state.width, state.height);
    const turretYaw =
      computeYawBetween(uiState.dest, uiState.target, state.width, state.height) ?? hullYaw;
    pendingUnitOverride = {
      unitId: uiState.unitId,
      pos: uiState.dest,
      hullYaw,
      turretYaw
    };
  } else if (uiState.mode === 'drop_select') {
    attackableCoords = uiState.dropTargets.map((d) => d.dropPos);
    pathCoords = uiState.path;
    const hullYaw = computeYawFromPath(uiState.path, state.width, state.height);
    pendingUnitOverride = {
      unitId: uiState.unitId,
      pos: uiState.dest,
      hullYaw,
      turretYaw: hullYaw
    };
  }

  let visionRingCoords: readonly Coord[] = [];
  let visionPreviewFogCoords: readonly Coord[] = [];
  if (vision.fogActive && !hideAllForHandoff) {
    if (
      uiState.mode === 'unit_selected' ||
      uiState.mode === 'action_menu' ||
      uiState.mode === 'aiming' ||
      uiState.mode === 'quick_aim_confirm' ||
      uiState.mode === 'drop_select'
    ) {
      const activeUnit = state.units.find((u) => u.id === uiState.unitId && !u.loadedInId);
      if (activeUnit && activeUnit.owner === state.activePlayer) {
        const previewDest =
          uiState.mode === 'unit_selected'
            ? pathCoords.length >= 2
              ? pathCoords[pathCoords.length - 1]!
              : null
            : uiState.dest;
        if (previewDest && (previewDest.x !== activeUnit.pos.x || previewDest.y !== activeUnit.pos.y)) {
          visionRingCoords = computeUnitVisionCoords(state, activeUnit, previewDest);
          visionPreviewFogCoords = computeNewlyRevealedFogCoords(
            visionRingCoords,
            vision.visibleTileKeys
          );
        } else {
          visionRingCoords = computeUnitVisionCoords(state, activeUnit);
        }
      }
    } else if (uiState.mode === 'idle' && hoveredCoord) {
      const hoveredUnit = getUnitAt(state, hoveredCoord);
      if (hoveredUnit && hoveredUnit.owner === state.activePlayer) {
        visionRingCoords = computeUnitVisionCoords(state, hoveredUnit);
      } else if (!hoveredUnit) {
        const hoveredTile = state.tiles[hoveredCoord.y]?.[hoveredCoord.x];
        if (
          hoveredTile &&
          hoveredTile.owner === state.activePlayer &&
          hoveredTile.terrain === 'com_tower'
        ) {
          visionRingCoords = computeBuildingVisionCoords(state, hoveredCoord);
        }
      }
    }
  }

  const closing = computeClosingFrontline(state);
  const telegraphCoords = closing.enabled
    ? [...getBossTelegraphCoords(state), ...closing.activeCoords, ...closing.warningCoords]
    : getBossTelegraphCoords(state);

  return {
    reachableCoords,
    attackableCoords,
    zocCoords,
    pathCoords,
    auraHexes,
    fogCoords,
    visionRingCoords,
    visionPreviewFogCoords,
    telegraphCoords,
    dangerCoords: hideAllForHandoff ? [] : dangerCoords,
    cursorCoord: hoveredCoord ?? cursorCoord,
    pendingUnitOverride
  };
}

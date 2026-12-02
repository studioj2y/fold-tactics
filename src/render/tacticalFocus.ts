import { findOwnedHqPos } from '../core/coRules';
import { getActionableBuildingCoords } from '../core/engine';
import type { Command, Coord, GameState } from '../core/types';
import type { UiSelectionState } from '../ui/interaction';
import { getBoardWorldBounds, hexToWorld } from './hexGeometry';

export type TacticalAutoFocusPolicy = 'latch' | 'per_action';

export const DEFAULT_AUTO_FOCUS_POLICY: TacticalAutoFocusPolicy = 'latch';
export const MIN_TACTICAL_AUTO_ZOOM = 1.55;
export const MAX_TACTICAL_AUTO_ZOOM = 1.80;
export const AI_NARROW_FOLLOW_ZOOM = 1.60;

export interface AiCommandFocusTarget {
  readonly zoomFactor: number | null;
  readonly panX: number;
  readonly panZ: number;
}

const CAMERA_FOV_DEG = 26;

export interface TacticalFocusTarget {
  readonly zoomFactor: number;
  readonly panX: number;
  readonly panZ: number;
}

export interface StepTacticalLatchInput {
  readonly prevLatched: boolean;
  readonly policy: TacticalAutoFocusPolicy;
  readonly nextUiMode: UiSelectionState['mode'];
  readonly commandDispatched: boolean;
  readonly isEndTurn: boolean;
  readonly hasRemainingActions: boolean;
}

export function isNarrowTacticalViewport(width: number, height: number): boolean {
  return width < 960 || height < 500;
}

/**
 * 将连续倍率 [1, 3] 分段线性映射到相机距离除数，
 * 精确经过既有整数锚点：1× -> 1.00，2× -> 1.42，3× -> 2.15。
 */
export function zoomFactorToDistanceDivisor(zoomFactor: number): number {
  const z = Math.max(1, Math.min(3, zoomFactor));
  if (z <= 2) {
    return 1 + (z - 1) * 0.42;
  }
  return 1.42 + (z - 2) * 0.73;
}

function distanceDivisorToZoomFactor(divisor: number): number {
  if (divisor <= 1) {
    return 1;
  }
  if (divisor <= 1.42) {
    return 1 + (divisor - 1) / 0.42;
  }
  return Math.min(3, 2 + (divisor - 1.42) / 0.73);
}

/**
 * 生成触发镜头重定位的稳定键值。
 * 特意忽略 unit_selected.hoverPreview，避免指针滑动或试探路径时镜头来回晃动。
 */
export function buildTacticalFocusKey(uiState: UiSelectionState): string {
  switch (uiState.mode) {
    case 'idle':
      return '';
    case 'unit_selected':
      return `unit_selected:${uiState.unitId}`;
    case 'action_menu':
      return `action_menu:${uiState.unitId}:${uiState.dest.x},${uiState.dest.y}`;
    case 'aiming':
      return `aiming:${uiState.unitId}:${uiState.dest.x},${uiState.dest.y}:${
        uiState.previewTarget ? `${uiState.previewTarget.x},${uiState.previewTarget.y}` : ''
      }`;
    case 'quick_aim_confirm':
      return `quick_aim_confirm:${uiState.unitId}:${uiState.dest.x},${uiState.dest.y}:${uiState.target.x},${uiState.target.y}`;
    case 'drop_select':
      return `drop_select:${uiState.unitId}:${uiState.dest.x},${uiState.dest.y}`;
    case 'build_modal':
      return `build_modal:${uiState.buildingPos.x},${uiState.buildingPos.y}`;
    case 'hq_modal':
      return `hq_modal:${uiState.buildingPos.x},${uiState.buildingPos.y}`;
  }
}

/**
 * 依据当前交互状态、行动范围包络与视口宽高比计算移动端战术近景目标参数。
 */
export function computeTacticalFocusTarget(
  state: GameState,
  uiState: UiSelectionState,
  viewportW: number,
  viewportH: number,
  pitchDeg: number,
  d1x: number
): TacticalFocusTarget | null {
  if (uiState.mode === 'idle') {
    return null;
  }

  let anchor: Coord | null = null;
  let envelopeCoords: Coord[] = [];

  switch (uiState.mode) {
    case 'unit_selected': {
      const unit = state.units.find((u) => u.id === uiState.unitId && !u.loadedInId);
      if (!unit) {
        return null;
      }
      anchor = unit.pos;
      envelopeCoords = [
        unit.pos,
        ...[...uiState.reachable.values()].map((r) => r.pos),
        ...uiState.staticAttackTargets
      ];
      break;
    }
    case 'action_menu':
      anchor = uiState.dest;
      envelopeCoords = [uiState.dest, ...uiState.path, ...uiState.actions.attackTargets];
      break;
    case 'aiming':
      anchor = uiState.previewTarget ?? uiState.dest;
      envelopeCoords = [uiState.dest, ...uiState.actions.attackTargets];
      break;
    case 'quick_aim_confirm':
      anchor = uiState.target;
      envelopeCoords = [uiState.dest, uiState.target, ...uiState.path];
      break;
    case 'drop_select':
      anchor = uiState.dest;
      envelopeCoords = [uiState.dest, ...uiState.dropTargets.map((d) => d.dropPos)];
      break;
    case 'build_modal':
    case 'hq_modal':
      anchor = uiState.buildingPos;
      envelopeCoords = [uiState.buildingPos];
      break;
  }

  if (!anchor) {
    return null;
  }

  const anchorW = hexToWorld(anchor.x, anchor.y, state.width, state.height);
  let minX = anchorW.wx;
  let maxX = anchorW.wx;
  let minZ = anchorW.wz;
  let maxZ = anchorW.wz;

  for (const c of envelopeCoords) {
    const w = hexToWorld(c.x, c.y, state.width, state.height);
    if (w.wx < minX) minX = w.wx;
    if (w.wx > maxX) maxX = w.wx;
    if (w.wz < minZ) minZ = w.wz;
    if (w.wz > maxZ) maxZ = w.wz;
  }

  // 行动菜单默认挂在落点右侧，为右侧浮窗预留水平空间
  if (uiState.mode === 'action_menu') {
    maxX = Math.max(maxX, anchorW.wx + 1.5);
  }

  const reqW = maxX - minX + 1.8;
  const reqD = maxZ - minZ + 1.5;
  const safeAspect = Math.max(0.6, viewportW / Math.max(1, viewportH));
  const tanHalfFov = Math.tan(((CAMERA_FOV_DEG * 0.5) * Math.PI) / 180);
  const sinPitch = Math.sin((pitchDeg * Math.PI) / 180);

  const dNeedW = reqW / 0.86 / (2 * tanHalfFov * safeAspect);
  const dNeedH = (reqD * sinPitch) / 0.80 / (2 * tanHalfFov);
  const dNeed = Math.max(4, dNeedW, dNeedH);

  const rawDivisor = d1x / dNeed;
  const rawZoom = distanceDivisorToZoomFactor(rawDivisor);
  const zoomFactor = Math.max(
    MIN_TACTICAL_AUTO_ZOOM,
    Math.min(MAX_TACTICAL_AUTO_ZOOM, rawZoom)
  );

  const envCenterX = (minX + maxX) * 0.5;
  const envCenterZ = (minZ + maxZ) * 0.5;
  const rawPanX = anchorW.wx * 0.45 + envCenterX * 0.55;
  // +0.26 让视觉焦点略靠画幅中上方，天然避让底部情报档案卡
  const rawPanZ = anchorW.wz * 0.45 + envCenterZ * 0.55 + 0.26;

  const bounds = getBoardWorldBounds(state.width, state.height);
  const maxPanX = Math.max(1.2, bounds.width * 0.42);
  const maxPanZ = Math.max(1.0, bounds.depth * 0.42);

  return {
    zoomFactor,
    panX: Math.max(-maxPanX, Math.min(maxPanX, rawPanX)),
    panZ: Math.max(-maxPanZ, Math.min(maxPanZ, rawPanZ))
  };
}

/**
 * 方案 A ('per_action') 与 方案 B ('latch') 的唯一规则分岔点。
 */
export function stepTacticalFocusLatch(input: StepTacticalLatchInput): boolean {
  if (input.isEndTurn) {
    return false;
  }
  if (input.commandDispatched) {
    if (input.policy === 'per_action') {
      return false;
    }
    return input.prevLatched && input.hasRemainingActions;
  }
  return input.nextUiMode !== 'idle';
}

/**
 * 计算 AI 单步指令的自动跟焦参数：窄屏自动推近至 1.60×，桌面端保持当前倍率仅平移跟焦。
 */
export function computeAiCommandFocus(
  state: GameState,
  cmd: Command,
  viewportW: number,
  viewportH: number
): AiCommandFocusTarget | null {
  if (cmd.type === 'EndTurn' || cmd.type === 'ActivatePower' || cmd.type === 'SwapCo') {
    return null;
  }

  let focusWx = 0;
  let focusWz = 0;

  if (cmd.type === 'DeployCo') {
    const hq = findOwnedHqPos(state, state.activePlayer);
    if (!hq) {
      return null;
    }
    const w = hexToWorld(hq.x, hq.y, state.width, state.height);
    focusWx = w.wx;
    focusWz = w.wz;
  } else if (cmd.type === 'Build') {
    const w = hexToWorld(cmd.pos.x, cmd.pos.y, state.width, state.height);
    focusWx = w.wx;
    focusWz = w.wz;
  } else if (cmd.type === 'Attack') {
    const dest = cmd.path[cmd.path.length - 1] ?? cmd.target;
    const dw = hexToWorld(dest.x, dest.y, state.width, state.height);
    const tw = hexToWorld(cmd.target.x, cmd.target.y, state.width, state.height);
    focusWx = (dw.wx + tw.wx) * 0.5;
    focusWz = (dw.wz + tw.wz) * 0.5;
  } else if (cmd.type === 'Drop') {
    const dest = cmd.path[cmd.path.length - 1] ?? cmd.dropPos;
    const dw = hexToWorld(dest.x, dest.y, state.width, state.height);
    const pw = hexToWorld(cmd.dropPos.x, cmd.dropPos.y, state.width, state.height);
    focusWx = (dw.wx + pw.wx) * 0.5;
    focusWz = (dw.wz + pw.wz) * 0.5;
  } else {
    const start = cmd.path[0];
    const dest = cmd.path[cmd.path.length - 1] ?? start;
    if (!start || !dest) {
      return null;
    }
    const sw = hexToWorld(start.x, start.y, state.width, state.height);
    const dw = hexToWorld(dest.x, dest.y, state.width, state.height);
    focusWx = sw.wx * 0.3 + dw.wx * 0.7;
    focusWz = sw.wz * 0.3 + dw.wz * 0.7;
  }

  const narrow = isNarrowTacticalViewport(viewportW, viewportH);
  const bounds = getBoardWorldBounds(state.width, state.height);
  const maxPanX = Math.max(1.2, bounds.width * 0.42);
  const maxPanZ = Math.max(1.0, bounds.depth * 0.42);
  const rawZ = narrow ? focusWz + 0.20 : focusWz;

  return {
    zoomFactor: narrow ? AI_NARROW_FOLLOW_ZOOM : null,
    panX: Math.max(-maxPanX, Math.min(maxPanX, focusWx)),
    panZ: Math.max(-maxPanZ, Math.min(maxPanZ, rawZ))
  };
}

export interface ActionableTargetEntry {
  readonly coord: Coord;
  readonly kind: 'unit' | 'building';
  readonly unitId?: string;
  readonly isHqSortie?: boolean;
}

/**
 * 列出指定玩家当前所有仍可行动的未行动单位与可操作建筑（主将座驾 -> 副将座驾 -> 按行列排序的普通未行动单位 -> 可征用/可整备建筑）。
 */
export function listActionableTargets(
  state: GameState,
  playerIndex = state.activePlayer
): readonly ActionableTargetEntry[] {
  if (state.winner !== null) {
    return [];
  }

  const player = state.players[playerIndex];
  const priCo = player?.primaryCo;
  const secCo = player?.secondaryCo;

  const readyUnits = state.units
    .filter((u) => u.owner === playerIndex && !u.acted && !u.loadedInId)
    .sort((a, b) => {
      const rank = (u: typeof a): number => {
        if (priCo && u.isCoVehicle === priCo) return 0;
        if (secCo && u.isCoVehicle === secCo) return 1;
        return 2;
      };
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      if (a.pos.y !== b.pos.y) return a.pos.y - b.pos.y;
      return a.pos.x - b.pos.x;
    });

  const out: ActionableTargetEntry[] = readyUnits.map((u) => ({
    coord: u.pos,
    kind: 'unit',
    unitId: u.id
  }));

  for (const coord of getActionableBuildingCoords(state, playerIndex)) {
    const tile = state.tiles[coord.y]?.[coord.x];
    out.push({
      coord,
      kind: 'building',
      isHqSortie: tile?.terrain === 'hq'
    });
  }

  return out;
}

/**
 * 查找指定玩家下一个推荐跟焦的待行动单位或可生产建筑：
 * - 若给出刚完成行动的参考坐标 referenceCoord，则就近选取下一位未行动单位；
 * - 若为回合切换/开局（referenceCoord 为 null），优先本方主将座驾或靠向棋盘中央的前线未行动单位；
 * - 全军均已行动时回落到最近的可行动工厂/空港/HQ。
 */
export function findNextActionableFocusCoord(
  state: GameState,
  playerIndex = state.activePlayer,
  referenceCoord: Coord | null = null
): Coord | null {
  if (state.winner !== null) {
    return null;
  }

  const readyUnits = state.units.filter((u) => u.owner === playerIndex && !u.acted && !u.loadedInId);
  if (readyUnits.length > 0) {
    if (referenceCoord) {
      const refW = hexToWorld(referenceCoord.x, referenceCoord.y, state.width, state.height);
      let best = readyUnits[0]!;
      let bestDist = Infinity;
      for (const u of readyUnits) {
        const uw = hexToWorld(u.pos.x, u.pos.y, state.width, state.height);
        const dist = Math.hypot(uw.wx - refW.wx, uw.wz - refW.wz) + (u.isCoVehicle ? -0.15 : 0);
        if (dist < bestDist) {
          bestDist = dist;
          best = u;
        }
      }
      return best.pos;
    }

    const priCo = state.players[playerIndex]?.primaryCo;
    const primaryReady = readyUnits.find((u) => priCo && u.isCoVehicle === priCo);
    if (primaryReady) {
      return primaryReady.pos;
    }

    let best = readyUnits[0]!;
    let bestCenterDist = Infinity;
    for (const u of readyUnits) {
      const uw = hexToWorld(u.pos.x, u.pos.y, state.width, state.height);
      const centerDist = Math.hypot(uw.wx, uw.wz);
      if (centerDist < bestCenterDist) {
        bestCenterDist = centerDist;
        best = u;
      }
    }
    return best.pos;
  }

  const buildings = getActionableBuildingCoords(state, playerIndex);
  if (buildings.length === 0) {
    return null;
  }
  if (!referenceCoord) {
    return buildings[0]!;
  }
  const refW = hexToWorld(referenceCoord.x, referenceCoord.y, state.width, state.height);
  let bestB = buildings[0]!;
  let bestDist = Infinity;
  for (const b of buildings) {
    const bw = hexToWorld(b.x, b.y, state.width, state.height);
    const d = Math.hypot(bw.wx - refW.wx, bw.wz - refW.wz);
    if (d < bestDist) {
      bestDist = d;
      bestB = b;
    }
  }
  return bestB;
}

/**
 * 将棋盘格坐标折算为桌面端温柔防边缘截断的相机平移目标（保留周边书页参照）。
 */
export function computeDesktopActionFocusPan(
  coord: Coord,
  cols: number,
  rows: number,
  dampingFactor = 0.62
): { readonly panX: number; readonly panZ: number } {
  const { wx, wz } = hexToWorld(coord.x, coord.y, cols, rows);
  const bounds = getBoardWorldBounds(cols, rows);
  const maxPanX = Math.max(1.2, bounds.width * 0.44);
  const maxPanZ = Math.max(1.0, bounds.depth * 0.44);
  return {
    panX: Math.max(-maxPanX, Math.min(maxPanX, wx * dampingFactor)),
    panZ: Math.max(-maxPanZ, Math.min(maxPanZ, wz * dampingFactor))
  };
}

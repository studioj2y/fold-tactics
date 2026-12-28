import {
  axialToOffset,
  getHexNeighbors,
  offsetToAxial,
  parseAsciiTerrain,
  type Coord,
  type MapPlayerSpec,
  type MapSpec,
  type MapUnitSpec,
  type MoveType,
  type ParsedMapTile
} from '../../src/core';
import { TERRAIN_DEFS } from '../../src/data/terrain';
import { UNIT_DEFS } from '../../src/data/units';

export { parseAsciiTerrain };
export type { MapPlayerSpec, MapSpec, MapUnitSpec, ParsedMapTile };

export type AuditSeverity = 'ERROR' | 'WARN';

export type AuditCode =
  | 'FACTORY_RUSH_DISTANCE'
  | 'CENTER_NEUTRAL_FACTORY'
  | 'FTA_UNCOMPENSATED'
  | 'OCCLUSION_WALL'
  | 'CHOKEPOINT_NO_FLANK'
  | 'COM_TOWER_CAP'
  | 'STARTING_AIRPORT'
  | 'EVEN_HEIGHT_HEX_SYMMETRY';

export interface AuditIssue {
  readonly severity: AuditSeverity;
  readonly code: AuditCode;
  readonly message: string;
  readonly coords?: readonly Coord[];
}

export interface AuditMetrics {
  readonly width: number;
  readonly height: number;
  readonly minFactoryTreadDist: number;
  readonly hoverOrExoFlankExists: boolean;
  readonly maxContiguousHighTerrain: number;
  readonly p0StartingIncome: number;
  readonly p1StartingIncome: number;
  readonly neutralPropertyCount: number;
  readonly comTowerCount: number;
  readonly steadyDailyIncomePerSide: number;
  readonly leviathanIncomeRatio: number;
}

export interface AuditReport {
  readonly mapId: string;
  readonly mapName: string;
  readonly mode: 'skirmish' | 'campaign' | 'puzzle';
  readonly issues: readonly AuditIssue[];
  readonly metrics: AuditMetrics;
  readonly summary: {
    readonly passed: boolean;
    readonly errors: number;
    readonly warnings: number;
  };
}

function coordKey(x: number, y: number): string {
  return `${x},${y}`;
}

interface DijkstraResult {
  readonly dist: number[];
  readonly prev: number[];
}

function runDijkstra(
  grid: readonly (readonly ParsedMapTile[])[],
  width: number,
  height: number,
  starts: readonly Coord[],
  moveType: MoveType,
  options?: {
    readonly blockedKeys?: ReadonlySet<string>;
    readonly seamPassableCost?: number;
  }
): DijkstraResult {
  const total = width * height;
  const dist = new Array<number>(total).fill(Infinity);
  const prev = new Array<number>(total).fill(-1);
  const visited = new Uint8Array(total);
  const queue: number[] = [];

  for (const s of starts) {
    if (s.x < 0 || s.x >= width || s.y < 0 || s.y >= height) continue;
    if (options?.blockedKeys?.has(coordKey(s.x, s.y))) continue;
    const idx = s.y * width + s.x;
    dist[idx] = 0;
    queue.push(idx);
  }

  while (queue.length > 0) {
    let bestPos = 0;
    let bestDist = dist[queue[0]!] ?? Infinity;
    for (let i = 1; i < queue.length; i++) {
      const candidateIdx = queue[i]!;
      const candidateDist = dist[candidateIdx] ?? Infinity;
      if (candidateDist < bestDist) {
        bestDist = candidateDist;
        bestPos = i;
      }
    }

    const currentIdx = queue.splice(bestPos, 1)[0]!;
    if (visited[currentIdx] === 1) continue;
    visited[currentIdx] = 1;

    const cx = currentIdx % width;
    const cy = Math.floor(currentIdx / width);
    const curCost = dist[currentIdx] ?? Infinity;

    for (const neighbor of getHexNeighbors({ x: cx, y: cy }, width, height)) {
      const nx = neighbor.x;
      const ny = neighbor.y;
      if (options?.blockedKeys?.has(coordKey(nx, ny))) continue;

      const tile = grid[ny]?.[nx];
      if (!tile) continue;

      let stepCost = TERRAIN_DEFS[tile.terrain].moveCost[moveType];
      if (
        stepCost === null &&
        tile.terrain === 'pipe_seam' &&
        options?.seamPassableCost !== undefined
      ) {
        stepCost = options.seamPassableCost;
      }
      if (stepCost === null) continue;

      const nextIdx = ny * width + nx;
      const candidate = curCost + stepCost;
      if (candidate < (dist[nextIdx] ?? Infinity)) {
        dist[nextIdx] = candidate;
        prev[nextIdx] = currentIdx;
        queue.push(nextIdx);
      }
    }
  }

  return { dist, prev };
}

function reconstructPath(
  prev: readonly number[],
  width: number,
  targetIdx: number
): Coord[] {
  const path: Coord[] = [];
  let cursor = targetIdx;
  while (cursor !== -1) {
    path.push({ x: cursor % width, y: Math.floor(cursor / width) });
    cursor = prev[cursor] ?? -1;
  }
  path.reverse();
  return path;
}

function hasPathToAny(
  dist: readonly number[],
  width: number,
  targets: readonly Coord[]
): { reachable: boolean; bestDist: number; bestTarget: Coord | null } {
  let bestDist = Infinity;
  let bestTarget: Coord | null = null;
  for (const t of targets) {
    const d = dist[t.y * width + t.x] ?? Infinity;
    if (d < bestDist) {
      bestDist = d;
      bestTarget = t;
    }
  }
  return { reachable: Number.isFinite(bestDist), bestDist, bestTarget };
}

function isChokeCandidate(
  grid: readonly (readonly ParsedMapTile[])[],
  tile: ParsedMapTile
): boolean {
  if (tile.isBridge || tile.terrain === 'drawbridge') {
    return true;
  }
  if (tile.terrain !== 'road') {
    return false;
  }
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  for (const n of getHexNeighbors({ x: tile.x, y: tile.y }, width, height)) {
    const neighbor = grid[n.y]?.[n.x];
    if (neighbor && (neighbor.terrain === 'river' || neighbor.terrain === 'pipe_wall')) {
      return true;
    }
  }
  return false;
}

const HEX_LINE_AXES: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [0, 1],
  [1, -1]
];

function maxHighTerrainRun(grid: readonly (readonly ParsedMapTile[])[], width: number, height: number): {
  maxRun: number;
  worstCoords: Coord[];
} {
  let maxRun = 0;
  let worstCoords: Coord[] = [];

  for (const [dq, dr] of HEX_LINE_AXES) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const axial = offsetToAxial({ x, y });
        const prev = axialToOffset(axial.q - dq, axial.r - dr);
        if (prev.x >= 0 && prev.x < width && prev.y >= 0 && prev.y < height) {
          continue;
        }
        let q = axial.q;
        let r = axial.r;
        let run = 0;
        let runCoords: Coord[] = [];
        while (true) {
          const cur = axialToOffset(q, r);
          if (cur.x < 0 || cur.x >= width || cur.y < 0 || cur.y >= height) {
            break;
          }
          const tile = grid[cur.y]?.[cur.x];
          if (tile && TERRAIN_DEFS[tile.terrain].layerHeight >= 16) {
            run += 1;
            runCoords.push(cur);
            if (run > maxRun) {
              maxRun = run;
              worstCoords = [...runCoords];
            }
          } else {
            run = 0;
            runCoords = [];
          }
          q += dq;
          r += dr;
        }
      }
    }
  }

  return { maxRun, worstCoords };
}

export function auditMap(spec: MapSpec): AuditReport {
  const mode = spec.mode ?? 'skirmish';
  const [width, height] = spec.size;
  const grid = parseAsciiTerrain(spec.size, spec.rows);
  const issues: AuditIssue[] = [];

  const p0Factories: Coord[] = [];
  const p1Factories: Coord[] = [];
  const p0Hqs: Coord[] = [];
  const p1Hqs: Coord[] = [];
  const neutralCapturables: Coord[] = [];
  const centerNeutralFactories: Coord[] = [];
  const startingOwnedAirports: Coord[] = [];
  let p0StartingIncome = 0;
  let p1StartingIncome = 0;
  let neutralIncomeProps = 0;
  let comTowerCount = 0;

  const xOffset = (width - 1) * 0.5 + (height > 1 ? 0.25 : 0);
  const zOffset = (height - 1) * 0.5 * (Math.sqrt(3) / 2);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tile = grid[y]?.[x];
      if (!tile) continue;
      const def = TERRAIN_DEFS[tile.terrain];

      if (tile.terrain === 'factory') {
        if (tile.owner === 0) p0Factories.push({ x, y });
        else if (tile.owner === 1) p1Factories.push({ x, y });
        else {
          const wx = x + ((y & 1) !== 0 ? 0.5 : 0) - xOffset;
          const wz = y * (Math.sqrt(3) / 2) - zOffset;
          if (Math.hypot(wx, wz) <= 2.5) {
            centerNeutralFactories.push({ x, y });
          }
        }
      }

      if (tile.terrain === 'hq') {
        if (tile.owner === 0) p0Hqs.push({ x, y });
        else if (tile.owner === 1) p1Hqs.push({ x, y });
      }

      if (tile.terrain === 'com_tower') {
        comTowerCount += 1;
      }

      if (tile.terrain === 'airport' && tile.owner !== null) {
        startingOwnedAirports.push({ x, y });
      }

      if (def.capturable) {
        if (tile.owner === 0) p0StartingIncome += def.income;
        else if (tile.owner === 1) p1StartingIncome += def.income;
        else {
          neutralCapturables.push({ x, y });
          if (def.income > 0) {
            neutralIncomeProps += 1;
          }
        }
      }
    }
  }

  // 0. Even-height Odd-R 180° point-symmetry check (skirmish)
  if (mode === 'skirmish') {
    if (height % 2 !== 0) {
      issues.push({
        severity: 'ERROR',
        code: 'EVEN_HEIGHT_HEX_SYMMETRY',
        message: `Odd-R 六角对战地图行数必须为偶数（当前 height=${height}），否则 180° 点对称破坏奇偶行邻接同构。`
      });
    } else {
      const asymCoords: Coord[] = [];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const tile = grid[y]?.[x];
          const mirror = grid[height - 1 - y]?.[width - 1 - x];
          if (!tile || !mirror) continue;
          const expectedOwner = tile.owner === null ? null : tile.owner === 0 ? 1 : 0;
          if (
            tile.terrain !== mirror.terrain ||
            tile.isBridge !== mirror.isBridge ||
            mirror.owner !== expectedOwner
          ) {
            asymCoords.push({ x, y });
          }
        }
      }
      const units = spec.units ?? [];
      for (const u of units) {
        const mx = width - 1 - u.pos[0];
        const my = height - 1 - u.pos[1];
        const mirrorUnit = units.find(
          (other) =>
            other.pos[0] === mx &&
            other.pos[1] === my &&
            other.type === u.type &&
            other.owner === (u.owner === 0 ? 1 : 0) &&
            (other.hp ?? 100) === (u.hp ?? 100)
        );
        if (!mirrorUnit) {
          asymCoords.push({ x: u.pos[0], y: u.pos[1] });
        }
      }
      if (asymCoords.length > 0) {
        issues.push({
          severity: 'ERROR',
          code: 'EVEN_HEIGHT_HEX_SYMMETRY',
          message: `遭遇战六角地图未满足 180° 旋转点对称布局（地形/归属或初始单位不对称）。`,
          coords: asymCoords.slice(0, 6)
        });
      }
    }
  }

  // 1. Center neutral factory check (skirmish)
  if (mode === 'skirmish' && centerNeutralFactories.length > 0) {
    issues.push({
      severity: 'ERROR',
      code: 'CENTER_NEUTRAL_FACTORY',
      message: '中立铸造厂位于地图正中心附近（六角世界距离 <= 2.5），会导致极端的占厂暴兵滚雪球。',
      coords: centerNeutralFactories
    });
  }

  // 2. Factory rush distance check (TREAD >= 12)
  let minFactoryTreadDist = Infinity;
  if (p0Factories.length > 0 && p1Factories.length > 0) {
    const res = runDijkstra(grid, width, height, p0Factories, 'TREAD');
    const hit = hasPathToAny(res.dist, width, p1Factories);
    minFactoryTreadDist = hit.bestDist;
    if (mode === 'skirmish' && minFactoryTreadDist < 12) {
      issues.push({
        severity: 'ERROR',
        code: 'FACTORY_RUSH_DISTANCE',
        message: `双方起始铸造厂 TREAD 最短路径仅 ${minFactoryTreadDist} 步（要求 >= 12），首日即可跨线速攻。`,
        coords: [...p0Factories, ...p1Factories]
      });
    }
  }

  // 3. Sprite-stack occlusion wall check (layerHeight >= 16 run >= 4 across 3 hex axes)
  const occlusion = maxHighTerrainRun(grid, width, height);
  if (occlusion.maxRun >= 4) {
    issues.push({
      severity: 'WARN',
      code: 'OCCLUSION_WALL',
      message: `存在连续 ${occlusion.maxRun} 格高遮挡地形（layerHeight >= 16），在六角立体视角下会遮挡后方单位（建议三轴连续 <= 3 格）。`,
      coords: occlusion.worstCoords
    });
  }

  // 4. Chokepoint / flank route check
  const p0Anchors = p0Hqs.length > 0 ? p0Hqs : p0Factories;
  const p1Anchors = p1Hqs.length > 0 ? p1Hqs : p1Factories;
  let hoverOrExoFlankExists = true;

  if (mode === 'skirmish' && p0Anchors.length > 0 && p1Anchors.length > 0) {
    const baseTread = runDijkstra(grid, width, height, p0Anchors, 'TREAD');
    const treadHit = hasPathToAny(baseTread.dist, width, p1Anchors);

    if (!treadHit.reachable || !treadHit.bestTarget) {
      const hoverFull = runDijkstra(grid, width, height, p0Anchors, 'HOVER');
      const exoFull = runDijkstra(grid, width, height, p0Anchors, 'EXO', { seamPassableCost: 1 });
      hoverOrExoFlankExists =
        hasPathToAny(hoverFull.dist, width, p1Anchors).reachable ||
        hasPathToAny(exoFull.dist, width, p1Anchors).reachable;

      if (!hoverOrExoFlankExists) {
        issues.push({
          severity: 'WARN',
          code: 'CHOKEPOINT_NO_FLANK',
          message: '双方主基地之间既无履带通路，也缺少气垫坦（HOVER）或外骨骼（EXO）/ 接缝绕行路线。'
        });
      }
    } else {
      const path = reconstructPath(
        baseTread.prev,
        width,
        treadHit.bestTarget.y * width + treadHit.bestTarget.x
      );
      const candidates = path.filter((coord) => {
        const tile = grid[coord.y]?.[coord.x];
        return tile ? isChokeCandidate(grid, tile) : false;
      });

      for (const choke of candidates) {
        const blocked = new Set<string>([coordKey(choke.x, choke.y)]);
        const treadAlt = runDijkstra(grid, width, height, p0Anchors, 'TREAD', { blockedKeys: blocked });
        if (hasPathToAny(treadAlt.dist, width, p1Anchors).reachable) {
          continue;
        }

        const hoverAlt = runDijkstra(grid, width, height, p0Anchors, 'HOVER', { blockedKeys: blocked });
        const exoAlt = runDijkstra(grid, width, height, p0Anchors, 'EXO', {
          blockedKeys: blocked,
          seamPassableCost: 1
        });
        const hasFlank =
          hasPathToAny(hoverAlt.dist, width, p1Anchors).reachable ||
          hasPathToAny(exoAlt.dist, width, p1Anchors).reachable;

        if (!hasFlank) {
          hoverOrExoFlankExists = false;
          issues.push({
            severity: 'WARN',
            code: 'CHOKEPOINT_NO_FLANK',
            message: `单一桥梁/咽喉 (${choke.x},${choke.y}) 被堵死后，无任何 HOVER 或 EXO / pipe_seam 侧翼迂回路线，极易陷入远程对蹲死局。`,
            coords: [choke]
          });
          break;
        }
      }
    }
  }

  // 5. First-Turn Advantage (FTA) compensation check
  if (mode === 'skirmish' && spec.players.length >= 2) {
    const units = spec.units ?? [];
    const p0CaptureUnits = units
      .filter((u) => u.owner === 0 && (u.type === 'INF' || u.type === 'EXO'))
      .map((u) => ({ x: u.pos[0], y: u.pos[1] }));
    const p1CaptureUnits = units
      .filter((u) => u.owner === 1 && (u.type === 'INF' || u.type === 'EXO'))
      .map((u) => ({ x: u.pos[0], y: u.pos[1] }));

    const p0Origins =
      p0CaptureUnits.length > 0 ? p0CaptureUnits : p0Factories.length > 0 ? p0Factories : p0Hqs;
    const p1Origins =
      p1CaptureUnits.length > 0 ? p1CaptureUnits : p1Factories.length > 0 ? p1Factories : p1Hqs;

    const p0Inf = runDijkstra(grid, width, height, p0Origins, 'INF');
    const p1Inf = runDijkstra(grid, width, height, p1Origins, 'INF');

    const p0DistList = neutralCapturables
      .map((c) => p0Inf.dist[c.y * width + c.x] ?? Infinity)
      .filter((d) => Number.isFinite(d))
      .sort((a, b) => a - b);
    const p1DistList = neutralCapturables
      .map((c) => p1Inf.dist[c.y * width + c.x] ?? Infinity)
      .filter((d) => Number.isFinite(d))
      .sort((a, b) => a - b);

    const p1HasCloserProperty = p1DistList.some((d, idx) => d < (p0DistList[idx] ?? Infinity));
    const p0Funds = spec.players[0]?.funds ?? 0;
    const p1Funds = spec.players[1]?.funds ?? 0;
    const p0UnitCost = units
      .filter((u) => u.owner === 0)
      .reduce((sum, u) => sum + UNIT_DEFS[u.type].cost, 0);
    const p1UnitCost = units
      .filter((u) => u.owner === 1)
      .reduce((sum, u) => sum + UNIT_DEFS[u.type].cost, 0);

    if (!p1HasCloserProperty && p1Funds <= p0Funds && p1UnitCost <= p0UnitCost) {
      issues.push({
        severity: 'WARN',
        code: 'FTA_UNCOMPENSATED',
        message: '后手方（P2）未获得起始资金补偿（如 +1,000G）、额外初始单位或更近中立城市，纯对称地图先手优势过高。'
      });
    }
  }

  // 6. Com Tower cap & starting airport check
  if (comTowerCount > 6) {
    issues.push({
      severity: 'WARN',
      code: 'COM_TOWER_CAP',
      message: `地图电塔总数达 ${comTowerCount} 座（建议每方不超过 3 座 / 总计 <= 6 座，防止全军攻击膨胀失控）。`
    });
  }

  if (mode === 'skirmish' && startingOwnedAirports.length > 0) {
    issues.push({
      severity: 'WARN',
      code: 'STARTING_AIRPORT',
      message: '遭遇战地图不建议开局自带已占领空港（应设为中立争夺点，避免过早速出炮艇）。',
      coords: startingOwnedAirports
    });
  }

  const ownedIncomeAvg = Math.round((p0StartingIncome + p1StartingIncome) / 2);
  const steadyDailyIncomePerSide = ownedIncomeAvg + Math.floor(neutralIncomeProps / 2) * 1000;
  const leviathanIncomeRatio = Number(
    (UNIT_DEFS.LEV.cost / Math.max(1000, steadyDailyIncomePerSide)).toFixed(2)
  );

  const errors = issues.filter((i) => i.severity === 'ERROR').length;
  const warnings = issues.filter((i) => i.severity === 'WARN').length;

  return {
    mapId: spec.id,
    mapName: spec.name,
    mode,
    issues,
    metrics: {
      width,
      height,
      minFactoryTreadDist,
      hoverOrExoFlankExists,
      maxContiguousHighTerrain: occlusion.maxRun,
      p0StartingIncome,
      p1StartingIncome,
      neutralPropertyCount: neutralCapturables.length,
      comTowerCount,
      steadyDailyIncomePerSide,
      leviathanIncomeRatio
    },
    summary: {
      passed: errors === 0 && warnings === 0,
      errors,
      warnings
    }
  };
}

export function formatAuditReport(report: AuditReport): string {
  const lines: string[] = [
    `[map-audit] ${report.mapName} (${report.mapId}) · ${report.metrics.width}x${report.metrics.height} [${report.mode}]`,
    `  metrics: factoryTreadDist=${report.metrics.minFactoryTreadDist}, hoverOrExoFlank=${report.metrics.hoverOrExoFlankExists}, maxHighRun=${report.metrics.maxContiguousHighTerrain}, steadyIncome=${report.metrics.steadyDailyIncomePerSide}G/day (LEV=${report.metrics.leviathanIncomeRatio}x)`
  ];

  if (report.issues.length === 0) {
    lines.push('  result: PASS (0 errors, 0 warnings)');
    return lines.join('\n');
  }

  for (const issue of report.issues) {
    const coordStr = issue.coords
      ? ` @ ${issue.coords.map((c) => `(${c.x},${c.y})`).join(', ')}`
      : '';
    lines.push(`  [${issue.severity}] ${issue.code}: ${issue.message}${coordStr}`);
  }
  lines.push(
    `  result: ${report.summary.errors > 0 ? 'FAIL' : 'WARN'} (${report.summary.errors} errors, ${report.summary.warnings} warnings)`
  );
  return lines.join('\n');
}

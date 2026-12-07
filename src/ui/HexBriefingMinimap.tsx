import type { BriefingHotspotKind, BriefingHotspotSpec } from '../data/missionBriefings';
import type { MapSpec } from '../core/types';
import { PAPER_PALETTE, hexToRgba } from '../render/palette';
import { TERRAIN_MINIMAP_PALETTE, parseMapSymbolGrid } from './missionBriefing';

export interface HexBriefingMinimapProps {
  readonly mapSpec: MapSpec;
  readonly hotspots?: readonly BriefingHotspotSpec[];
  readonly activeHotspotId?: string | null;
  readonly onSelectHotspot?: (hotspot: BriefingHotspotSpec) => void;
}

export interface HexGridLayout {
  readonly cols: number;
  readonly rows: number;
  readonly hexRadius: number;
  readonly hexW: number;
  readonly rowStep: number;
  readonly xOffset: number;
  readonly yOffset: number;
  readonly width: number;
  readonly height: number;
}

const DEFAULT_HEX_RADIUS = 14;
const DEFAULT_PADDING = 14;

/**
 * 构建战前简报六角格 SVG 稳定唯一标识，用于热点高亮与无障碍定位。
 */
export function getHotspotKey(hotspot: BriefingHotspotSpec, index: number): string {
  return `${index}:${hotspot.coord[0]},${hotspot.coord[1]}:${hotspot.label}`;
}

/**
 * 计算尖顶奇行右错（Pointy-Top, Odd-R）SVG 自适应画布尺寸与偏移参数。
 */
export function computeHexGridLayout(
  cols: number,
  rows: number,
  hexRadius = DEFAULT_HEX_RADIUS,
  padding = DEFAULT_PADDING
): HexGridLayout {
  const safeCols = Math.max(1, cols);
  const safeRows = Math.max(1, rows);
  const hexW = Math.sqrt(3) * hexRadius;
  const rowStep = 1.5 * hexRadius;
  const xOffset = padding + hexW / 2;
  const yOffset = padding + hexRadius;
  const width = padding * 2 + (safeRows > 1 ? safeCols + 0.5 : safeCols) * hexW;
  const height = padding * 2 + (safeRows - 1) * rowStep + 2 * hexRadius;
  return {
    cols: safeCols,
    rows: safeRows,
    hexRadius,
    hexW,
    rowStep,
    xOffset,
    yOffset,
    width,
    height
  };
}

function getHexCenter(
  col: number,
  row: number,
  layout: HexGridLayout
): { readonly cx: number; readonly cy: number } {
  return {
    cx: layout.xOffset + (col + (row % 2) * 0.5) * layout.hexW,
    cy: layout.yOffset + row * layout.rowStep
  };
}

function buildPointyHexPoints(cx: number, cy: number, radius: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 3;
    const x = cx + radius * Math.cos(angle);
    const y = cy + radius * Math.sin(angle);
    pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return pts.join(' ');
}

function getHotspotBadgeFill(kind: BriefingHotspotKind): string {
  switch (kind) {
    case 'ally':
      return PAPER_PALETTE.factions.crimson[1];
    case 'objective':
      return PAPER_PALETTE.stampRed;
    case 'hazard':
      return PAPER_PALETTE.factions.amber[1];
    case 'facility':
      return PAPER_PALETTE.washiReach;
    case 'boss':
      return PAPER_PALETTE.factions.soot[1];
  }
}

function isHotspotActive(
  hotspot: BriefingHotspotSpec,
  index: number,
  activeHotspotId: string | null | undefined
): boolean {
  if (!activeHotspotId) {
    return false;
  }
  return (
    activeHotspotId === getHotspotKey(hotspot, index) ||
    activeHotspotId === String(index) ||
    activeHotspotId === hotspot.label ||
    activeHotspotId === `${hotspot.coord[0]},${hotspot.coord[1]}`
  );
}

/**
 * 暖纸艺尖顶六角格战术简图：还原 Odd-R 地形、桥梁管线、铁路巨炮、双方兵力点位与可交互战情热点图钉。
 */
export function HexBriefingMinimap(props: HexBriefingMinimapProps) {
  const grid = parseMapSymbolGrid(props.mapSpec);
  const [cols, rows] = props.mapSpec.size;
  const layout = computeHexGridLayout(cols, rows);
  const { hexRadius } = layout;
  const hexStroke = hexToRgba(PAPER_PALETTE.ink, 0.28);
  const hotspots = props.hotspots ?? [];
  const boss = props.mapSpec.boss;
  const units = props.mapSpec.units ?? [];

  return (
    <div class="hex-briefing-minimap">
      <svg
        class="hex-briefing-svg"
        viewBox={`0 0 ${layout.width.toFixed(1)} ${layout.height.toFixed(1)}`}
        role="img"
        aria-label={`${props.mapSpec.name} 战术六角格简图`}
      >
        {/* 纸张底板 */}
        <rect
          x="1"
          y="1"
          width={layout.width - 2}
          height={layout.height - 2}
          rx="8"
          fill={PAPER_PALETTE.cream}
          stroke={hexToRgba(PAPER_PALETTE.ink, 0.22)}
          stroke-width="1.2"
        />

        {/* 六角格地形底色与地标符号 */}
        <g class="hex-minimap-terrain-layer">
          {grid.map((rowCells) =>
            rowCells.map((cell) => {
              const { cx, cy } = getHexCenter(cell.x, cell.y, layout);
              const isBridge = cell.isBridge || cell.terrain === 'drawbridge';
              const baseFill = isBridge ? TERRAIN_MINIMAP_PALETTE.river : cell.color;
              const points = buildPointyHexPoints(cx, cy, hexRadius - 0.35);

              return (
                <g key={`hex-${cell.x}-${cell.y}`}>
                  <polygon
                    points={points}
                    fill={baseFill}
                    stroke={hexStroke}
                    stroke-width="0.9"
                  />

                  {/* 河流波纹 */}
                  {cell.terrain === 'river' && !isBridge && (
                    <path
                      d={`M ${(cx - 5.5).toFixed(1)} ${(cy - 1).toFixed(1)} Q ${(cx - 2).toFixed(1)} ${(cy - 3.5).toFixed(1)} ${cx.toFixed(1)} ${(cy - 1).toFixed(1)} T ${(cx + 5.5).toFixed(1)} ${(cy - 1).toFixed(1)}`}
                      fill="none"
                      stroke={PAPER_PALETTE.riverShoal}
                      stroke-width="1.2"
                      stroke-linecap="round"
                    />
                  )}

                  {/* 桥梁 / 吊桥甲板 */}
                  {isBridge && (
                    <g>
                      <rect
                        x={cx - 7.5}
                        y={cy - 3.5}
                        width={15}
                        height={7}
                        rx="1.5"
                        fill={
                          cell.terrain === 'drawbridge'
                            ? TERRAIN_MINIMAP_PALETTE.drawbridge
                            : TERRAIN_MINIMAP_PALETTE.road
                        }
                        stroke={PAPER_PALETTE.ink}
                        stroke-width="1"
                      />
                      <line
                        x1={cx - 3}
                        y1={cy - 3}
                        x2={cx - 3}
                        y2={cy + 3}
                        stroke={hexToRgba(PAPER_PALETTE.ink, 0.55)}
                        stroke-width="0.9"
                      />
                      <line
                        x1={cx + 3}
                        y1={cy - 3}
                        x2={cx + 3}
                        y2={cy + 3}
                        stroke={hexToRgba(PAPER_PALETTE.ink, 0.55)}
                        stroke-width="0.9"
                      />
                      {cell.terrain === 'drawbridge' && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={1.6}
                          fill={PAPER_PALETTE.stickyYellow}
                          stroke={PAPER_PALETTE.ink}
                          stroke-width="0.7"
                        />
                      )}
                    </g>
                  )}

                  {/* 森林 / 山地剪影 */}
                  {cell.terrain === 'forest' && (
                    <polygon
                      points={`${cx},${cy - 5.2} ${cx + 4.4},${cy + 3.2} ${cx - 4.4},${cy + 3.2}`}
                      fill={PAPER_PALETTE.forestDeep}
                      opacity="0.55"
                    />
                  )}

                  {cell.terrain === 'mountain' && (
                    <path
                      d={`M ${cx - 5.8} ${cy + 3.8} L ${cx - 1.5} ${cy - 4.8} L ${cx + 1.2} ${cy + 0.4} L ${cx + 3.2} ${cy - 2.6} L ${cx + 6} ${cy + 3.8} Z`}
                      fill={PAPER_PALETTE.deskOakGrain}
                      opacity="0.6"
                    />
                  )}

                  {/* 黄铜管墙与可击穿接缝 (S) */}
                  {cell.terrain === 'pipe_wall' && (
                    <g>
                      <rect
                        x={cx - 8}
                        y={cy - 3.6}
                        width={16}
                        height={7.2}
                        rx="2"
                        fill={PAPER_PALETTE.slateLight}
                        stroke={PAPER_PALETTE.slateDark}
                        stroke-width="1.2"
                      />
                      <line
                        x1={cx - 5}
                        y1={cy}
                        x2={cx + 5}
                        y2={cy}
                        stroke={PAPER_PALETTE.slateTile}
                        stroke-width="1.2"
                        stroke-linecap="round"
                      />
                    </g>
                  )}

                  {cell.terrain === 'pipe_seam' && (
                    <g>
                      <rect
                        x={cx - 7.5}
                        y={cy - 4.2}
                        width={15}
                        height={8.4}
                        rx="2"
                        fill={PAPER_PALETTE.stampRed}
                        stroke={PAPER_PALETTE.ink}
                        stroke-width="1.1"
                      />
                      <path
                        d={`M ${cx - 3.2} ${cy - 2.4} L ${cx + 3.2} ${cy + 2.4} M ${cx + 3.2} ${cy - 2.4} L ${cx - 3.2} ${cy + 2.4}`}
                        stroke={PAPER_PALETTE.stickyYellow}
                        stroke-width="1.5"
                        stroke-linecap="round"
                      />
                    </g>
                  )}

                  {/* 司令部 HQ */}
                  {cell.terrain === 'hq' && (
                    <g>
                      <polygon
                        points={buildPointyHexPoints(cx, cy, hexRadius - 3.2)}
                        fill="none"
                        stroke={PAPER_PALETTE.ivory}
                        stroke-width="1.4"
                      />
                      <polygon
                        points={`${cx},${cy - 5.5} ${cx + 1.6},${cy - 1.8} ${cx + 5.6},${cy - 1.5} ${cx + 2.4},${cy + 1} ${cx + 3.5},${cy + 5} ${cx},${cy + 2.6} ${cx - 3.5},${cy + 5} ${cx - 2.4},${cy + 1} ${cx - 5.6},${cy - 1.5} ${cx - 1.6},${cy - 1.8}`}
                        fill={PAPER_PALETTE.stickyYellow}
                        stroke={PAPER_PALETTE.ink}
                        stroke-width="0.9"
                      />
                    </g>
                  )}

                  {/* 铸造厂 Factory */}
                  {cell.terrain === 'factory' && (
                    <g>
                      <path
                        d={`M ${cx - 5.2} ${cy + 4.4} L ${cx - 5.2} ${cy - 1} L ${cx - 1.8} ${cy - 3.6} L ${cx - 1.8} ${cy - 1} L ${cx + 1.6} ${cy - 3.6} L ${cx + 1.6} ${cy - 1} L ${cx + 5.2} ${cy - 3.6} L ${cx + 5.2} ${cy + 4.4} Z`}
                        fill={PAPER_PALETTE.ivory}
                        stroke={PAPER_PALETTE.ink}
                        stroke-width="1"
                        stroke-linejoin="round"
                      />
                    </g>
                  )}

                  {/* 空港 Airport */}
                  {cell.terrain === 'airport' && (
                    <g>
                      <path
                        d={`M ${cx} ${cy - 5.2} L ${cx + 1.6} ${cy - 1} L ${cx + 5.6} ${cy + 1.2} L ${cx + 5.6} ${cy + 2.6} L ${cx + 1.4} ${cy + 1.4} L ${cx + 1.2} ${cy + 4.8} L ${cx - 1.2} ${cy + 4.8} L ${cx - 1.4} ${cy + 1.4} L ${cx - 5.6} ${cy + 2.6} L ${cx - 5.6} ${cy + 1.2} L ${cx - 1.6} ${cy - 1} Z`}
                        fill={PAPER_PALETTE.ivory}
                        stroke={PAPER_PALETTE.ink}
                        stroke-width="0.95"
                        stroke-linejoin="round"
                      />
                    </g>
                  )}

                  {/* 增幅电塔 Com Tower */}
                  {cell.terrain === 'com_tower' && (
                    <g>
                      <line
                        x1={cx}
                        y1={cy + 4.8}
                        x2={cx}
                        y2={cy - 4.4}
                        stroke={PAPER_PALETTE.ink}
                        stroke-width="1.6"
                        stroke-linecap="round"
                      />
                      <circle
                        cx={cx}
                        cy={cy - 4.4}
                        r={2}
                        fill={PAPER_PALETTE.stickyYellow}
                        stroke={PAPER_PALETTE.ink}
                        stroke-width="0.9"
                      />
                      <path
                        d={`M ${cx - 4.2} ${cy - 2.6} A 4.8 4.8 0 0 1 ${cx - 4.2} ${cy - 6.6} M ${cx + 4.2} ${cy - 2.6} A 4.8 4.8 0 0 0 ${cx + 4.2} ${cy - 6.6}`}
                        fill="none"
                        stroke={PAPER_PALETTE.ink}
                        stroke-width="1"
                        stroke-linecap="round"
                      />
                    </g>
                  )}

                  {/* 城市 City */}
                  {cell.terrain === 'city' && (
                    <rect
                      x={cx - 3.4}
                      y={cy - 3.4}
                      width={6.8}
                      height={6.8}
                      rx="1.2"
                      fill={PAPER_PALETTE.ivory}
                      stroke={PAPER_PALETTE.ink}
                      stroke-width="0.95"
                    />
                  )}
                </g>
              );
            })
          )}
        </g>

        {/* 铁道巨炮轨道、终点站与列车起始标记 */}
        {boss && (() => {
          const rowStart = getHexCenter(0, boss.railRow, layout);
          const rowEnd = getHexCenter(cols - 1, boss.railRow, layout);
          const stationPt = getHexCenter(boss.targetStationX, boss.railRow, layout);
          const bossStartPt = getHexCenter(boss.startX, boss.railRow, layout);
          const bossOwner = boss.owner ?? 1;
          const bossFaction = props.mapSpec.players[bossOwner]?.faction ?? 'soot';
          const bossColor = PAPER_PALETTE.factions[bossFaction][0];

          return (
            <g class="hex-minimap-rail-layer">
              <line
                x1={rowStart.cx - layout.hexW * 0.35}
                y1={rowStart.cy}
                x2={rowEnd.cx + layout.hexW * 0.35}
                y2={rowEnd.cy}
                stroke={hexToRgba(PAPER_PALETTE.trackCharcoal, 0.55)}
                stroke-width="3"
                stroke-dasharray="4 3"
              />
              <line
                x1={rowStart.cx - layout.hexW * 0.35}
                y1={rowStart.cy - 2.2}
                x2={rowEnd.cx + layout.hexW * 0.35}
                y2={rowEnd.cy - 2.2}
                stroke={hexToRgba(PAPER_PALETTE.ink, 0.4)}
                stroke-width="0.9"
              />
              <line
                x1={rowStart.cx - layout.hexW * 0.35}
                y1={rowStart.cy + 2.2}
                x2={rowEnd.cx + layout.hexW * 0.35}
                y2={rowEnd.cy + 2.2}
                stroke={hexToRgba(PAPER_PALETTE.ink, 0.4)}
                stroke-width="0.9"
              />

              {/* 终点站警告标记 */}
              <g transform={`translate(${stationPt.cx.toFixed(1)}, ${stationPt.cy.toFixed(1)})`}>
                <polygon
                  points="0,-9 9,0 0,9 -9,0"
                  fill={PAPER_PALETTE.stampRed}
                  stroke={PAPER_PALETTE.ivory}
                  stroke-width="1.3"
                />
                <circle cx="0" cy="0" r="2.6" fill={PAPER_PALETTE.stickyYellow} />
              </g>

              {/* 巨炮列车起始标记 */}
              <g transform={`translate(${bossStartPt.cx.toFixed(1)}, ${bossStartPt.cy.toFixed(1)})`}>
                <rect
                  x="-11"
                  y="-6"
                  width="22"
                  height="12"
                  rx="3"
                  fill={bossColor}
                  stroke={PAPER_PALETTE.ivory}
                  stroke-width="1.3"
                />
                <line
                  x1="-15"
                  y1="-1"
                  x2="-6"
                  y2="-1"
                  stroke={PAPER_PALETTE.stickyYellow}
                  stroke-width="2.4"
                  stroke-linecap="round"
                />
                <circle cx="0" cy="0" r="2.2" fill={PAPER_PALETTE.stickyYellow} />
              </g>
            </g>
          );
        })()}

        {/* 初始部署单位派系圆点 */}
        <g class="hex-minimap-units-layer">
          {units.map((unit, idx) => {
            const [ux, uy] = unit.pos;
            const { cx, cy } = getHexCenter(ux, uy, layout);
            const faction =
              props.mapSpec.players[unit.owner]?.faction ??
              (unit.owner === 0 ? 'crimson' : 'soot');
            const ramp = PAPER_PALETTE.factions[faction];
            return (
              <g key={`unit-${idx}-${ux}-${uy}`}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={4.2}
                  fill={ramp[1]}
                  stroke={PAPER_PALETTE.ivory}
                  stroke-width="1.4"
                />
                <circle
                  cx={cx}
                  cy={cy}
                  r={1.6}
                  fill={ramp[0]}
                />
              </g>
            );
          })}
        </g>

        {/* 可交互战情热点图钉 */}
        <g class="hex-minimap-hotspots-layer">
          {hotspots.map((hotspot, idx) => {
            const [hx, hy] = hotspot.coord;
            const { cx, cy } = getHexCenter(hx, hy, layout);
            const active = isHotspotActive(hotspot, idx, props.activeHotspotId);
            const pinColor = getHotspotBadgeFill(hotspot.kind);

            return (
              <g
                key={getHotspotKey(hotspot, idx)}
                class={`hex-hotspot-pin is-kind-${hotspot.kind}${active ? ' is-active' : ''}`}
                data-testid={`dossier-hotspot-${idx}`}
                role="button"
                tabIndex={0}
                aria-label={`${idx + 1}. ${hotspot.label} (${hx}, ${hy})`}
                aria-pressed={active}
                transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}
                onClick={() => props.onSelectHotspot?.(hotspot)}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
                    ev.preventDefault();
                    ev.stopPropagation();
                    props.onSelectHotspot?.(hotspot);
                  }
                }}
              >
                {active && (
                  <circle
                    cx="0"
                    cy="0"
                    r={12}
                    fill={hexToRgba(PAPER_PALETTE.stickyYellow, 0.55)}
                    stroke={PAPER_PALETTE.stampRed}
                    stroke-width="1.8"
                  />
                )}
                <circle
                  cx="0"
                  cy="0"
                  r={active ? 8.2 : 6.8}
                  fill={pinColor}
                  stroke={PAPER_PALETTE.ivory}
                  stroke-width={active ? 1.8 : 1.4}
                />
                <text
                  x="0"
                  y="0.6"
                  text-anchor="middle"
                  dominant-baseline="central"
                  fill={PAPER_PALETTE.ivory}
                  font-size={active ? '9.5' : '8.2'}
                  font-weight="800"
                >
                  {idx + 1}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}

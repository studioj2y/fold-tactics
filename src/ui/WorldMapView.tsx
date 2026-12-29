import { useEffect, useMemo, useState } from 'preact/hooks';
import type { BonusStampSpec, CoId, FactionId } from '../core/types';
import { CO_DEFS } from '../data/cos';
import { getInterludeAfterMap, getInterludeBeforeMap, type InterludeSpec } from '../data/interludes';
import {
  localizeCampaignSpec,
  localizeCoInfo,
  localizeInterludeSpec,
  localizeMapName,
  localizeRegionName,
  t,
  useLocale,
  useNarrativePack
} from '../i18n';
import { CAMPAIGN_MAPS, getBuiltinMap } from '../data/maps';
import {
  WORLD_ATLAS_DECOR,
  WORLD_ATLAS_NODES,
  WORLD_ATLAS_REGIONS,
  WORLD_ATLAS_VIEWBOX,
  type WorldMapNodeSpec,
  type WorldMapRegionSpec
} from '../data/worldAtlas';
import { hexToRgba, PAPER_PALETTE } from '../render/palette';
import {
  isCampaignMapAllowedInBuild,
  isInterludeAllowedInBuild,
  isWebDemoBuild
} from '../platform/buildTarget';
import {
  getNextCampaignFrontierId,
  isArielIdentityRevealed,
  isCampaignMapUnlocked,
  type CampaignProgressMap,
  type MissionBestRecord
} from './campaignProgress';
import { isInterludeUnlocked } from './interludeProgress';
import { resolveCoPortraitUrl } from './portraitResolver';
import { StampIcon } from './StampIcons';

const ATLAS_WIDTH = 960;
const ATLAS_HEIGHT = 520;

const ORDERED_CAMPAIGN_IDS: readonly string[] = CAMPAIGN_MAPS.map((m) => m.id);

export interface WorldMapNodeViewModel {
  readonly node: WorldMapNodeSpec;
  readonly unlocked: boolean;
  readonly cleared: boolean;
  readonly isFrontier: boolean;
  readonly bestRecord: MissionBestRecord | null;
  readonly objectiveSummary: string;
  readonly parDays: number;
  readonly bonusStamp: BonusStampSpec | null;
  readonly hasIntro: boolean;
  readonly hasOutro: boolean;
}

export interface WorldMapViewProps {
  readonly campaignProgress: CampaignProgressMap;
  readonly forceUnlockAllCos: boolean;
  readonly seenInterludes?: readonly string[];
  readonly onStartMatch: (mapId: string) => void;
  readonly onReplayStory: (mapId: string, hasClearedOutro: boolean) => void;
  readonly onReplayInterlude?: (interludeId: string) => void;
  readonly onToggleListView: () => void;
}

/**
 * 根据战役存档进度与全解锁开关推导千折大陆 11 个战役节点的解锁、通关评级与前线状态。
 */
export function buildWorldMapNodeViewModels(
  progress: CampaignProgressMap,
  forceUnlockAll = false
): readonly WorldMapNodeViewModel[] {
  const demo = isWebDemoBuild();
  const frontierId = getNextCampaignFrontierId(progress, ORDERED_CAMPAIGN_IDS);
  return WORLD_ATLAS_NODES.map((node) => {
    const spec = getBuiltinMap(node.mapId);
    const bestRecord = progress[node.mapId] ?? null;
    const cleared = Boolean(bestRecord);
    const allowedInBuild = isCampaignMapAllowedInBuild(node.mapId, demo);
    const unlocked =
      allowedInBuild &&
      isCampaignMapUnlocked(node.mapId, progress, ORDERED_CAMPAIGN_IDS, forceUnlockAll);
    return {
      node,
      unlocked,
      cleared,
      isFrontier: allowedInBuild && node.mapId === frontierId && !cleared,
      bestRecord,
      objectiveSummary: spec.campaign?.objectiveSummary ?? '',
      parDays: spec.campaign?.parDays ?? 6,
      bonusStamp: spec.campaign?.bonusStamp ?? null,
      hasIntro: (spec.campaign?.introScript?.length ?? 0) > 0,
      hasOutro: (spec.campaign?.outroScript?.length ?? 0) > 0
    };
  });
}

function getRegionFactionRamp(faction: FactionId): readonly [string, string, string] {
  return PAPER_PALETTE.factions[faction];
}

function getRegionPrimaryColor(region: WorldMapRegionSpec, isActive: boolean): string {
  const ramp = getRegionFactionRamp(region.faction);
  return hexToRgba(ramp[2], isActive ? 0.42 : 0.2);
}

export function WorldMapView(props: WorldMapViewProps) {
  const locale = useLocale();
  const narrativePack = useNarrativePack(locale);
  const isEn = locale === 'en-US';
  const nodeModels = useMemo(
    () => buildWorldMapNodeViewModels(props.campaignProgress, props.forceUnlockAllCos),
    [props.campaignProgress, props.forceUnlockAllCos]
  );

  const frontierId = useMemo(
    () => getNextCampaignFrontierId(props.campaignProgress, ORDERED_CAMPAIGN_IDS),
    [props.campaignProgress]
  );

  const [selectedMapId, setSelectedMapId] = useState<string>(frontierId);
  const [brokenImgUrls, setBrokenImgUrls] = useState<Record<string, true>>({});

  const markBrokenImg = (url: string): void => {
    setBrokenImgUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  useEffect(() => {
    const current = nodeModels.find((vm) => vm.node.mapId === selectedMapId);
    if (!current || !current.unlocked) {
      setSelectedMapId(frontierId);
    }
  }, [frontierId, nodeModels, selectedMapId]);

  const selectedVm =
    nodeModels.find((vm) => vm.node.mapId === selectedMapId) ?? nodeModels[0]!;
  const selectedRegion =
    WORLD_ATLAS_REGIONS.find((r) => r.id === selectedVm.node.regionId) ??
    WORLD_ATLAS_REGIONS[0]!;
  const clearedCount = nodeModels.filter((vm) => vm.cleared).length;
  const arielRevealed = isArielIdentityRevealed(
    props.campaignProgress,
    props.forceUnlockAllCos
  );

  const regionUnlockedMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const vm of nodeModels) {
      if (vm.unlocked) {
        map.set(vm.node.regionId, true);
      }
    }
    return map;
  }, [nodeModels]);

  const canReplaySelected =
    selectedVm.unlocked &&
    (selectedVm.hasIntro || (selectedVm.cleared && selectedVm.hasOutro));

  const seenInterludes = props.seenInterludes ?? [];

  const selectedPreInterlude = useMemo(() => {
    const spec = getInterludeBeforeMap(selectedVm.node.mapId);
    if (!spec) return null;
    const unlocked = isInterludeUnlocked(
      spec,
      props.campaignProgress,
      seenInterludes,
      ORDERED_CAMPAIGN_IDS,
      props.forceUnlockAllCos
    );
    return unlocked ? spec : null;
  }, [selectedVm.node.mapId, props.campaignProgress, seenInterludes, props.forceUnlockAllCos]);

  const routeBookmarks = useMemo(() => {
    const items: Array<{
      readonly spec: InterludeSpec;
      readonly code: string;
      readonly x: number;
      readonly y: number;
    }> = [];
    // I0 开篇书签（位于 0-1 节点左上方偏移）
    const firstNode = nodeModels[0]?.node;
    const i0 = firstNode ? getInterludeBeforeMap(firstNode.mapId) : null;
    if (
      firstNode &&
      i0 &&
      isInterludeUnlocked(
        i0,
        props.campaignProgress,
        seenInterludes,
        ORDERED_CAMPAIGN_IDS,
        props.forceUnlockAllCos
      )
    ) {
      items.push({
        spec: i0,
        code: 'I0',
        x: Math.max(44, firstNode.coord2d[0] - 46),
        y: Math.max(42, firstNode.coord2d[1] - 28)
      });
    }
    // 关间连线中点书签（I1 ~ I10）
    for (let i = 0; i < nodeModels.length - 1; i++) {
      const a = nodeModels[i]!;
      const b = nodeModels[i + 1]!;
      const spec = getInterludeBeforeMap(b.node.mapId);
      if (!spec) continue;
      if (
        !isInterludeAllowedInBuild(spec.id) ||
        !isInterludeUnlocked(
          spec,
          props.campaignProgress,
          seenInterludes,
          ORDERED_CAMPAIGN_IDS,
          props.forceUnlockAllCos
        )
      ) {
        continue;
      }
      items.push({
        spec,
        code: `I${i + 1}`,
        x: (a.node.coord2d[0] + b.node.coord2d[0]) * 0.5,
        y: (a.node.coord2d[1] + b.node.coord2d[1]) * 0.5
      });
    }
    // 尾声 E 书签（通关 2-4 后位于终关右下方）
    const lastNode = nodeModels[nodeModels.length - 1]?.node;
    const epilogue = lastNode ? getInterludeAfterMap(lastNode.mapId) : null;
    if (
      lastNode &&
      epilogue &&
      isInterludeUnlocked(
        epilogue,
        props.campaignProgress,
        seenInterludes,
        ORDERED_CAMPAIGN_IDS,
        props.forceUnlockAllCos
      )
    ) {
      items.push({
        spec: epilogue,
        code: 'E',
        x: Math.min(ATLAS_WIDTH - 46, lastNode.coord2d[0] + 46),
        y: Math.min(ATLAS_HEIGHT - 42, lastNode.coord2d[1] + 24)
      });
    }
    return items;
  }, [nodeModels, props.campaignProgress, seenInterludes, props.forceUnlockAllCos]);

  const renderCoChip = (coId: CoId) => {
    const co = CO_DEFS[coId];
    const coLoc = localizeCoInfo(coId, locale);
    const url = resolveCoPortraitUrl(coId, 'default');
    const displayTitle =
      coId === 'ariel' && !arielRevealed
        ? locale === 'en-US'
          ? 'Chief Field Secretary'
          : '首席战情秘书'
        : coLoc.title;
    return (
      <span
        key={coId}
        class={`world-drawer-co faction-border-${co.faction}`}
        title={`${coLoc.name} · ${displayTitle}`}
      >
        {url && !brokenImgUrls[url] && (
          <span class="world-drawer-co-frame">
            <img
              src={url}
              alt={coLoc.name}
              class="world-drawer-co-img"
              decoding="sync"
              onError={() => markBrokenImg(url)}
            />
          </span>
        )}
        <span class="world-drawer-co-name">{coLoc.name}</span>
      </span>
    );
  };

  return (
    <div class="world-map-view" data-testid="world-map-view">
      <div class="world-map-topbar">
        <div class="world-map-heading">
          <span class="badge faction-bg-crimson">{locale === 'en-US' ? 'Vol. I' : '第一卷'}</span>
          <strong>
            {locale === 'en-US'
              ? 'Foldland Atlas · Soot & White Feather'
              : '千折大陆战区图 · 煤烟与白羽'}
          </strong>
          <span class="world-map-progress-pill">
            {locale === 'en-US'
              ? `Cleared ${clearedCount} / ${nodeModels.length} · ★ ${nodeModels.filter((vm) => vm.bestRecord?.bonusStampEarned).length}`
              : `已克复 ${clearedCount} / ${nodeModels.length} · 荣誉章 ${nodeModels.filter((vm) => vm.bestRecord?.bonusStampEarned).length}/${nodeModels.length}`}
          </span>
        </div>
        <button
          type="button"
          class="touch-btn world-view-toggle-btn"
          data-testid="campaign-view-toggle-btn"
          onClick={props.onToggleListView}
        >
          {locale === 'en-US' ? 'List View' : '切换列表'}
        </button>
      </div>

      <div class="world-map-layout">
        <div class="world-map-board-shell">
          <div class="world-map-stage">
            <svg
              class="world-map-svg"
              viewBox={WORLD_ATLAS_VIEWBOX}
              role="img"
              aria-label="千折大陆战役路线图"
            >
              <rect
                x="6"
                y="6"
                width={ATLAS_WIDTH - 12}
                height={ATLAS_HEIGHT - 12}
                rx="10"
                fill={PAPER_PALETTE.cream}
                stroke={PAPER_PALETTE.ink}
                stroke-width="2.5"
              />
              <rect
                x="14"
                y="14"
                width={ATLAS_WIDTH - 28}
                height={ATLAS_HEIGHT - 28}
                rx="6"
                fill="none"
                stroke={PAPER_PALETTE.kraftDeep}
                stroke-width="1.2"
                stroke-dasharray="6 4"
              />

              {/* 五大地形板块 */}
              {WORLD_ATLAS_REGIONS.map((region) => {
                const isActiveRegion =
                  regionUnlockedMap.get(region.id) === true ||
                  selectedVm.node.regionId === region.id;
                const ramp = getRegionFactionRamp(region.faction);
                return (
                  <g key={region.id}>
                    <path
                      d={region.svgPath}
                      fill={getRegionPrimaryColor(region, isActiveRegion)}
                      stroke={isActiveRegion ? ramp[0] : PAPER_PALETTE.kraftDeep}
                      stroke-width={selectedVm.node.regionId === region.id ? 2.6 : 1.7}
                      stroke-linejoin="round"
                    />
                    {!isActiveRegion && (
                      <path
                        d={region.svgPath}
                        fill={hexToRgba(PAPER_PALETTE.creamAlt, 0.56)}
                        stroke="none"
                      />
                    )}
                  </g>
                );
              })}

              {/* 折叠书页折痕 */}
              {WORLD_ATLAS_DECOR.foldCreases.map((d, idx) => (
                <path
                  key={`crease-${idx}`}
                  d={d}
                  fill="none"
                  stroke={hexToRgba(PAPER_PALETTE.inkSoft, 0.24)}
                  stroke-width="1.4"
                  stroke-dasharray="8 6"
                />
              ))}

              {/* 河道 */}
              {WORLD_ATLAS_DECOR.rivers.map((d, idx) => (
                <path
                  key={`river-${idx}`}
                  d={d}
                  fill="none"
                  stroke={PAPER_PALETTE.riverLine}
                  stroke-width="4.5"
                  stroke-linecap="round"
                  stroke-opacity="0.72"
                />
              ))}

              {/* 东境铁道线 */}
              {WORLD_ATLAS_DECOR.railLines.map((d, idx) => (
                <g key={`rail-${idx}`}>
                  <path
                    d={d}
                    fill="none"
                    stroke={PAPER_PALETTE.trackCharcoal}
                    stroke-width="3"
                    stroke-opacity="0.55"
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke={PAPER_PALETTE.ivory}
                    stroke-width="1.4"
                    stroke-dasharray="5 7"
                    stroke-opacity="0.85"
                  />
                </g>
              ))}

              {/* 指南针纹章 */}
              <g
                transform={`translate(${WORLD_ATLAS_DECOR.compassPos[0]}, ${WORLD_ATLAS_DECOR.compassPos[1]})`}
                opacity="0.82"
              >
                <circle
                  cx="0"
                  cy="0"
                  r="24"
                  fill={hexToRgba(PAPER_PALETTE.ivory, 0.78)}
                  stroke={PAPER_PALETTE.inkSoft}
                  stroke-width="1.5"
                />
                <path
                  d="M 0 -19 L 5 -4 L 0 -7 L -5 -4 Z"
                  fill={PAPER_PALETTE.stampRed}
                />
                <path
                  d="M 0 19 L 4 4 L 0 7 L -4 4 Z"
                  fill={PAPER_PALETTE.inkSoft}
                />
                <path
                  d="M -18 0 L 18 0"
                  stroke={PAPER_PALETTE.inkSoft}
                  stroke-width="1.2"
                />
              </g>

              {/* 行军虚线路线 */}
              {nodeModels.slice(0, -1).map((vm, idx) => {
                const nextVm = nodeModels[idx + 1]!;
                const segmentUnlocked = vm.unlocked && nextVm.unlocked;
                return (
                  <line
                    key={`route-${vm.node.mapId}-${nextVm.node.mapId}`}
                    x1={vm.node.coord2d[0]}
                    y1={vm.node.coord2d[1]}
                    x2={nextVm.node.coord2d[0]}
                    y2={nextVm.node.coord2d[1]}
                    stroke={
                      segmentUnlocked
                        ? PAPER_PALETTE.stampRed
                        : hexToRgba(PAPER_PALETTE.kraftDeep, 0.65)
                    }
                    stroke-width={segmentUnlocked ? 3.2 : 2.2}
                    stroke-dasharray={segmentUnlocked ? '7 5' : '4 7'}
                    stroke-linecap="round"
                  />
                );
              })}

              {/* 区域名称标签 */}
              {WORLD_ATLAS_REGIONS.map((region) => {
                const isActiveRegion = regionUnlockedMap.get(region.id) === true;
                return (
                  <g key={`label-${region.id}`}>
                    <rect
                      x={region.labelPos[0] - 44}
                      y={region.labelPos[1] - 13}
                      width="88"
                      height="22"
                      rx="4"
                      fill={hexToRgba(PAPER_PALETTE.ivory, isActiveRegion ? 0.9 : 0.68)}
                      stroke={hexToRgba(PAPER_PALETTE.ink, isActiveRegion ? 0.6 : 0.28)}
                      stroke-width="1.2"
                    />
                    <text
                      x={region.labelPos[0]}
                      y={region.labelPos[1] + 2}
                      text-anchor="middle"
                      font-size="12"
                      font-weight="800"
                      fill={isActiveRegion ? PAPER_PALETTE.ink : PAPER_PALETTE.inkSoft}
                    >
                      {localizeRegionName(region.id, region.name, locale)}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* 可交互节点图钉层 */}
            <div class="world-map-pins-layer">
              {nodeModels.map((vm) => {
                const leftPct = (vm.node.coord2d[0] / ATLAS_WIDTH) * 100;
                const topPct = (vm.node.coord2d[1] / ATLAS_HEIGHT) * 100;
                const isSelected = selectedVm.node.mapId === vm.node.mapId;
                const stateCls = !vm.unlocked
                  ? 'is-locked'
                  : vm.cleared
                    ? 'is-cleared'
                    : vm.isFrontier
                      ? 'is-frontier'
                      : 'is-unlocked';
                return (
                  <button
                    key={vm.node.mapId}
                    type="button"
                    disabled={!vm.unlocked}
                    style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                    class={`world-node-pin ${stateCls} ${isSelected ? 'is-selected' : ''}`}
                    data-testid={`world-node-${vm.node.mapId}`}
                    aria-label={`${vm.node.code} ${vm.node.title}${vm.unlocked ? '' : '（未解锁）'}`}
                    title={
                      vm.unlocked
                        ? `${vm.node.code} ${vm.node.title}`
                        : `${vm.node.code} ${vm.node.title} · 通关前置关卡解锁`
                    }
                    onClick={() => setSelectedMapId(vm.node.mapId)}
                  >
                    <span class="world-node-code">{vm.node.code}</span>
                    {!vm.unlocked ? (
                      <StampIcon kind="lock" className="world-node-lock" />
                    ) : vm.bestRecord ? (
                      <>
                        <span
                          class={`world-node-rank rank-${vm.bestRecord.bestRank.toLowerCase()}`}
                          data-testid={`world-node-rank-${vm.node.mapId}`}
                        >
                          {vm.bestRecord.bestRank}
                        </span>
                        {vm.bestRecord.bonusStampEarned && (
                          <span
                            class="world-node-bonus-star"
                            data-testid={`world-node-bonus-${vm.node.mapId}`}
                            title="已获战地荣誉挑战章"
                          >
                            ★
                          </span>
                        )}
                      </>
                    ) : (
                      <span class="world-node-dot" aria-hidden="true" />
                    )}
                  </button>
                );
              })}

              {/* 幕间折页书签节点（Phase 3 手动重温入口） */}
              {props.onReplayInterlude &&
                routeBookmarks.map((bm) => {
                  const leftPct = (bm.x / ATLAS_WIDTH) * 100;
                  const topPct = (bm.y / ATLAS_HEIGHT) * 100;
                  return (
                    <button
                      key={`bm-${bm.spec.id}`}
                      type="button"
                      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                      class="world-interlude-bookmark"
                      data-testid={`world-interlude-bookmark-${bm.spec.id}`}
                      title={`幕间手记 ${bm.code} · ${bm.spec.title}`}
                      aria-label={`重温幕间手记 ${bm.code} ${bm.spec.title}`}
                      onClick={() => props.onReplayInterlude?.(bm.spec.id)}
                    >
                      <span class="world-bookmark-code">{bm.code}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>

        {/* 底部战情抽屉 */}
        {(() => {
          const selectedRawSpec = getBuiltinMap(selectedVm.node.mapId);
          const selectedLocCampaign = localizeCampaignSpec(
            selectedVm.node.mapId,
            selectedRawSpec.campaign,
            locale,
            narrativePack
          );
          const selectedLocInterlude = selectedPreInterlude
            ? localizeInterludeSpec(selectedPreInterlude, locale, narrativePack) ?? selectedPreInterlude
            : null;
          const displayActLabel = selectedLocCampaign?.actLabel ?? selectedVm.node.actLabel;
          const displayObjective =
            selectedLocCampaign?.objectiveSummary ?? selectedVm.objectiveSummary;
          const displayBonus = selectedLocCampaign?.bonusStamp ?? selectedVm.bonusStamp;
          const displayBlurb = isEn
            ? narrativePack?.briefings[selectedVm.node.mapId]?.subtitle ?? selectedVm.node.regionBlurb
            : selectedVm.node.regionBlurb;
          return (
            <div class="world-map-drawer" data-testid="world-map-drawer">
              <div class="world-drawer-info">
                <div class="world-drawer-badges">
                  {displayActLabel && (
                    <span class="world-act-chip">{displayActLabel}</span>
                  )}
                  <span class={`badge faction-bg-${selectedRegion.faction}`}>
                    {selectedVm.node.code} · {localizeRegionName(selectedRegion.id, selectedRegion.name, locale)}
                  </span>
                  {selectedVm.bestRecord ? (
                    <span
                      class={`campaign-rank-pill rank-${selectedVm.bestRecord.bestRank.toLowerCase()}`}
                    >
                      {isEn
                        ? `Rank ${selectedVm.bestRecord.bestRank} · ${selectedVm.bestRecord.bestScore}`
                        : `${selectedVm.bestRecord.bestRank} 级 · ${selectedVm.bestRecord.bestScore}`}
                    </span>
                  ) : (
                    <span class="campaign-rank-pill">
                      {selectedVm.isFrontier
                        ? isEn
                          ? 'Active Front'
                          : '当前前线'
                        : isEn
                          ? 'Ready'
                          : '待出击'}
                    </span>
                  )}
                </div>

                <div class="world-drawer-title-row">
                  <strong class="world-drawer-title">
                    {isEn
                      ? localizeMapName(selectedVm.node.mapId, selectedVm.node.title, locale)
                      : selectedVm.node.title}
                  </strong>
                  <span class="world-drawer-obj">
                    {isEn
                      ? `Goal: ${displayObjective} · ${selectedVm.parDays}D`
                      : `目标：${displayObjective} · ${selectedVm.parDays}D`}
                  </span>
                </div>

                {displayBonus && (
                  <div
                    class={`world-drawer-bonus-stamp ${selectedVm.bestRecord?.bonusStampEarned ? 'is-earned' : ''}`}
                    data-testid="world-drawer-bonus-stamp"
                  >
                    <StampIcon kind="star" className="inline-stamp" />
                    <span>
                      {isEn
                        ? `${selectedVm.bestRecord?.bonusStampEarned ? 'Bonus Earned' : 'Bonus Stamp'} "${displayBonus.title}": ${displayBonus.desc}`
                        : `${selectedVm.bestRecord?.bonusStampEarned ? '已获荣誉章' : '荣誉挑战章'}「${displayBonus.title}」：${displayBonus.desc}`}
                    </span>
                  </div>
                )}

                <p class="world-drawer-blurb">{displayBlurb}</p>

                <div class="world-drawer-cos">
                  <span class="world-drawer-cos-label">
                    {isEn ? 'Commanders:' : '活跃将领：'}
                  </span>
                  <div class="world-drawer-co-list">
                    {selectedVm.node.featuredCos.map(renderCoChip)}
                  </div>
                </div>
              </div>

              <div class="world-drawer-actions">
                {selectedLocInterlude && props.onReplayInterlude && (
                  <button
                    type="button"
                    class="touch-btn world-interlude-drawer-btn"
                    data-testid="world-drawer-interlude-btn"
                    onClick={() => props.onReplayInterlude?.(selectedLocInterlude.id)}
                  >
                    {t('world.interludeBtn', { title: selectedLocInterlude.title }, locale)}
                  </button>
                )}
                <button
                  type="button"
                  class="touch-btn world-replay-btn"
                  data-testid="world-replay-btn"
                  disabled={!canReplaySelected}
                  onClick={() =>
                    props.onReplayStory(selectedVm.node.mapId, selectedVm.cleared)
                  }
                >
                  {isEn ? 'Replay Story' : '重温剧情'}
                </button>
                <button
                  type="button"
                  class="touch-btn is-active world-deploy-btn"
                  data-testid="world-deploy-btn"
                  disabled={!selectedVm.unlocked}
                  onClick={() => props.onStartMatch(selectedVm.node.mapId)}
                >
                  {isEn ? 'Deploy' : '出击作战'}
                </button>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}

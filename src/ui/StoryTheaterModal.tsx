import { useEffect, useRef, useState } from 'preact/hooks';
import type {
  CoId,
  CoPortraitVariant,
  MapSpec,
  StoryDialogueLine,
  StoryDialogueMood
} from '../core/types';
import { CO_DEFS } from '../data/cos';
import {
  localizeCampaignSpec,
  localizeCoInfo,
  localizeMapName,
  localizeMissionBriefing,
  useLocale,
  useNarrativePack,
  type LocaleId
} from '../i18n';
import type { BriefingHotspotKind } from '../data/missionBriefings';
import { PAPER_PALETTE } from '../render/palette';
import { HexBriefingMinimap, getHotspotKey } from './HexBriefingMinimap';
import {
  getForceSummary,
  getMissionBriefing,
  getMissionHazardTags
} from './missionBriefing';
import { resolveCoCutoutPortraitUrl, resolveCoPortraitUrl } from './portraitResolver';

const TYPEWRITER_CHAR_MS = 20;

export type StoryTheaterPhase = 'dossier' | 'dialogue';

export interface StoryTheaterModalProps {
  readonly stage: 'intro' | 'outro';
  readonly missionCode: string;
  readonly missionName: string;
  readonly actLabel?: string | null;
  readonly mapSpec?: MapSpec | null;
  readonly initialPhase?: StoryTheaterPhase;
  readonly replayMode?: boolean;
  readonly hasNextStage?: boolean;
  readonly instantText?: boolean;
  readonly lines: readonly StoryDialogueLine[];
  readonly lineIndex: number;
  readonly onNext: () => void;
  readonly onSkip: () => void;
}

export interface TypewriterTimerController {
  readonly start: (
    targetLength: number,
    onUpdate: (count: number) => void,
    intervalMs?: number
  ) => void;
  readonly completeReveal: (targetLength: number, onUpdate: (count: number) => void) => void;
  readonly stop: () => void;
  readonly isActive: () => boolean;
}

/**
 * 推导剧场模态的初始页签阶段：仅在战前 intro 且存在卷宗简报时默认进入 'dossier'，其余（含 outro 或无简报地图）直接进入 'dialogue'。
 */
export function getInitialBriefingPhase(
  stage: 'intro' | 'outro',
  mapSpec?: MapSpec | null,
  initialPhase?: StoryTheaterPhase
): StoryTheaterPhase {
  if (stage === 'outro') {
    return 'dialogue';
  }
  const hasDossier = Boolean(mapSpec && getMissionBriefing(mapSpec.id));
  if (!hasDossier) {
    return 'dialogue';
  }
  return initialPhase ?? 'dossier';
}

/**
 * 截取截至当前行（含）已播放的对白历史记录（0..lineIndex），供战情回看抽屉渲染。
 */
export function getSpokenBacklogLines(
  lines: readonly StoryDialogueLine[],
  lineIndex: number
): readonly StoryDialogueLine[] {
  if (lines.length === 0 || lineIndex < 0) {
    return [];
  }
  const endExclusive = Math.min(lines.length, Math.floor(lineIndex) + 1);
  return lines.slice(0, endExclusive);
}

/**
 * 解析当前行唯一激活的立绘侧位（严格单侧展示，不渲染对侧暗化立绘或占位剪影）。
 */
export function getActivePortraitSide(
  line?: StoryDialogueLine | null
): 'left' | 'right' | null {
  return line ? line.side : null;
}

/**
 * 剧场打字机定时器控制器：保存活动定时器句柄，确保点击补全或切换行时立即终止旧定时器，防止后续 tick 回写字符数。
 */
export function createTypewriterController(
  timerApi: {
    readonly setInterval: (cb: () => void, ms: number) => number;
    readonly clearInterval: (id: number) => void;
  } = window
): TypewriterTimerController {
  let timerId: number | null = null;
  let count = 0;

  const stop = (): void => {
    if (timerId !== null) {
      timerApi.clearInterval(timerId);
      timerId = null;
    }
  };

  return {
    start(targetLength, onUpdate, intervalMs = TYPEWRITER_CHAR_MS) {
      stop();
      count = 0;
      if (targetLength <= 0) {
        onUpdate(0);
        return;
      }
      onUpdate(0);
      timerId = timerApi.setInterval(() => {
        count += 1;
        onUpdate(count);
        if (count >= targetLength) {
          stop();
        }
      }, intervalMs);
    },
    completeReveal(targetLength, onUpdate) {
      stop();
      count = targetLength;
      onUpdate(targetLength);
    },
    stop,
    isActive: () => timerId !== null
  };
}

/**
 * 剧场对白推进状态机：未完全显影时先补全整行；已显影时按当前行位置决定下一行或结束。
 */
export function stepTheaterAdvance(
  isRevealed: boolean,
  lineIndex: number,
  totalLines: number
): 'reveal' | 'next' | 'close' {
  if (!isRevealed) {
    return 'reveal';
  }
  return lineIndex + 1 < totalLines ? 'next' : 'close';
}

export function detectInstantTheaterText(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    if (new URLSearchParams(window.location.search).has('e2e_m2b')) {
      return true;
    }
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return false;
  }
}

const HOTSPOT_KIND_LABELS_ZH: Readonly<Record<BriefingHotspotKind, string>> = {
  ally: '己方据点',
  objective: '作战目标',
  hazard: '危险区域',
  facility: '关键设施',
  boss: '巨炮威胁'
};

const HOTSPOT_KIND_LABELS_EN: Readonly<Record<BriefingHotspotKind, string>> = {
  ally: 'Allied Post',
  objective: 'Objective',
  hazard: 'Hazard Zone',
  facility: 'Key Facility',
  boss: 'Rail Threat'
};

function formatCoList(cos: readonly CoId[], locale: LocaleId): string {
  if (cos.length === 0) {
    return locale === 'en-US' ? 'Field Officer' : '常规战区指挥官';
  }
  return cos.map((id) => localizeCoInfo(id, locale).name).join(' / ');
}

export function TheaterPortrait({
  coId,
  expression,
  mood,
  variant = 'card'
}: {
  readonly coId: CoId;
  readonly expression?: CoPortraitVariant;
  readonly mood?: StoryDialogueMood;
  readonly variant?: 'card' | 'papercut';
}) {
  const co = CO_DEFS[coId];
  const ramp = PAPER_PALETTE.factions[co.faction];
  const cutoutUrl =
    variant === 'papercut' ? resolveCoCutoutPortraitUrl(coId, expression ?? 'default') : null;
  const fallbackUrl = resolveCoPortraitUrl(coId, expression ?? 'default');
  const [cutoutFailed, setCutoutFailed] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setCutoutFailed(false);
    setImgFailed(false);
  }, [cutoutUrl, fallbackUrl]);

  const activeUrl = variant === 'papercut' && cutoutUrl && !cutoutFailed ? cutoutUrl : fallbackUrl;
  const isPapercut = variant === 'papercut' && Boolean(cutoutUrl && !cutoutFailed);
  const slotStateClass = `is-speaking is-mood-${mood ?? 'calm'}${
    variant === 'papercut' ? ' is-papercut' : ''
  }`;

  return (
    <div
      class={`story-portrait-slot story-stage-portrait ${
        isPapercut ? `faction-accent-${co.faction}` : `faction-border-${co.faction}`
      } ${slotStateClass}`}
    >
      {activeUrl && !imgFailed ? (
        <img
          src={activeUrl}
          alt={co.name}
          class={isPapercut ? 'story-portrait-img is-papercut-img' : 'story-portrait-img'}
          decoding="async"
          onError={() => {
            if (variant === 'papercut' && !cutoutFailed && fallbackUrl && activeUrl !== fallbackUrl) {
              setCutoutFailed(true);
            } else {
              setImgFailed(true);
            }
          }}
        />
      ) : (
        <svg class="story-portrait-img" viewBox="0 0 72 72" aria-hidden="true">
          <rect width="72" height="72" fill={PAPER_PALETTE.deskWood} />
          <path
            d="M14 68 C16 44, 56 44, 58 68 Z"
            fill={ramp[1]}
            stroke={PAPER_PALETTE.ink}
            stroke-width="2"
          />
          <circle
            cx="36"
            cy="27"
            r="13"
            fill={PAPER_PALETTE.cream}
            stroke={PAPER_PALETTE.ink}
            stroke-width="2"
          />
        </svg>
      )}
    </div>
  );
}

/**
 * 折页战情剧场（战前军情卷宗简报 + 单侧精雕立绘对白 + 对白回看抽屉）。
 */
export function StoryTheaterModal(props: StoryTheaterModalProps) {
  const locale = useLocale();
  const narrativePack = useNarrativePack(locale);
  const isEn = locale === 'en-US';
  const rawBriefing = props.mapSpec ? getMissionBriefing(props.mapSpec.id) : null;
  const briefing = rawBriefing
    ? localizeMissionBriefing(rawBriefing, locale, narrativePack) ?? rawBriefing
    : null;
  const localizedCampaign = props.mapSpec?.campaign
    ? localizeCampaignSpec(props.mapSpec.id, props.mapSpec.campaign, locale, narrativePack)
    : undefined;
  const displayMissionName = props.mapSpec
    ? localizeMapName(props.mapSpec.id, props.missionName, locale)
    : props.missionName;
  const displayActLabel = localizedCampaign?.actLabel ?? props.actLabel;
  const hasDossier = props.stage === 'intro' && Boolean(props.mapSpec && briefing);
  const [phase, setPhase] = useState<StoryTheaterPhase>(() =>
    getInitialBriefingPhase(props.stage, props.mapSpec, props.initialPhase)
  );
  const [selectedHotspotIdx, setSelectedHotspotIdx] = useState<number>(0);
  const [backlogOpen, setBacklogOpen] = useState<boolean>(false);

  useEffect(() => {
    setPhase(getInitialBriefingPhase(props.stage, props.mapSpec, props.initialPhase));
    setSelectedHotspotIdx(0);
    setBacklogOpen(false);
  }, [props.stage, props.mapSpec?.id, props.initialPhase]);

  const effectivePhase: StoryTheaterPhase = hasDossier ? phase : 'dialogue';

  const current = props.lines[props.lineIndex];
  const fullText = current?.text ?? '';
  const instant = props.instantText ?? detectInstantTheaterText();
  const [revealedChars, setRevealedChars] = useState<number>(() =>
    instant ? fullText.length : 0
  );
  const typewriterRef = useRef<TypewriterTimerController | null>(null);
  if (typewriterRef.current === null && typeof window !== 'undefined') {
    typewriterRef.current = createTypewriterController({
      setInterval: (cb, ms) => window.setInterval(cb, ms),
      clearInterval: (id) => window.clearInterval(id)
    });
  }

  useEffect(() => {
    const ctrl = typewriterRef.current;
    if (!ctrl) {
      return;
    }
    if (effectivePhase !== 'dialogue' || !current) {
      ctrl.stop();
      return;
    }
    if (instant || fullText.length === 0) {
      ctrl.completeReveal(fullText.length, setRevealedChars);
      return () => {
        ctrl.stop();
      };
    }
    ctrl.start(fullText.length, setRevealedChars, TYPEWRITER_CHAR_MS);
    return () => {
      ctrl.stop();
    };
  }, [effectivePhase, props.stage, props.lineIndex, fullText, instant, Boolean(current)]);

  useEffect(() => {
    if (typeof Image === 'undefined') {
      return;
    }
    const targetLine =
      effectivePhase === 'dossier'
        ? props.lines[0]
        : effectivePhase === 'dialogue'
          ? props.lines[props.lineIndex + 1]
          : undefined;
    if (!targetLine) {
      return;
    }
    const nextUrl = resolveCoPortraitUrl(
      targetLine.speakerCo,
      targetLine.expression ?? 'default'
    );
    if (nextUrl) {
      const img = new Image();
      img.decoding = 'async';
      img.src = nextUrl;
    }
  }, [effectivePhase, props.lines, props.lineIndex]);

  const isRevealed = instant || revealedChars >= fullText.length;

  const handleAdvance = (): void => {
    const step = stepTheaterAdvance(isRevealed, props.lineIndex, props.lines.length);
    if (step === 'reveal') {
      if (typewriterRef.current) {
        typewriterRef.current.completeReveal(fullText.length, setRevealedChars);
      } else {
        setRevealedChars(fullText.length);
      }
      return;
    }
    props.onNext();
  };

  const advanceRef = useRef(handleAdvance);
  advanceRef.current = handleAdvance;

  useEffect(() => {
    if (effectivePhase !== 'dialogue' || backlogOpen || !current) {
      return;
    }
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) {
        return;
      }
      if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
        const target = ev.target as HTMLElement | null;
        if (
          target?.closest(
            'button, [role="button"], [data-testid="story-skip-btn"], [data-testid="story-toggle-dossier-btn"], [data-testid="story-backlog-btn"]'
          )
        ) {
          return;
        }
        ev.preventDefault();
        advanceRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [effectivePhase, backlogOpen, Boolean(current)]);

  const cardFaction =
    effectivePhase === 'dossier' && props.mapSpec
      ? props.mapSpec.players[0]?.faction ?? 'crimson'
      : current
        ? CO_DEFS[current.speakerCo].faction
        : 'crimson';

  const showActPill =
    props.stage === 'intro' &&
    Boolean(props.actLabel) &&
    (effectivePhase === 'dossier' || props.lineIndex === 0);

  if (effectivePhase === 'dossier' && props.mapSpec && briefing) {
    const hazards = getMissionHazardTags(props.mapSpec, locale);
    const forceSummary = getForceSummary(props.mapSpec);
    const safeHotspotIdx =
      briefing.hotspots.length > 0
        ? Math.min(selectedHotspotIdx, briefing.hotspots.length - 1)
        : 0;
    const activeHotspot = briefing.hotspots[safeHotspotIdx] ?? null;
    const activeHotspotId = activeHotspot
      ? getHotspotKey(activeHotspot, safeHotspotIdx)
      : null;
    const campaignMeta = localizedCampaign ?? props.mapSpec.campaign;
    const hotspotLabels = isEn ? HOTSPOT_KIND_LABELS_EN : HOTSPOT_KIND_LABELS_ZH;

    return (
      <div
        class={`story-theater-backdrop is-dossier ${props.replayMode ? 'is-replay' : ''}`}
        data-testid="story-theater-modal"
      >
        <div
          class={`story-theater-card is-dossier journal-casefile faction-border-${cardFaction}`}
          data-testid="briefing-dossier-panel"
        >
          {showActPill && displayActLabel && (
            <div class="story-act-pill" data-testid="story-act-pill">
              <span class="story-act-seal" aria-hidden="true">
                ❖
              </span>
              <span>{displayActLabel}</span>
            </div>
          )}

          <div class="story-theater-head">
            <div class="story-theater-title-wrap">
              <span class={`badge faction-bg-${cardFaction}`}>
                {props.missionCode} · {isEn ? 'Field Dossier' : '军情卷宗'}
              </span>
              <strong class="story-mission-name">{displayMissionName}</strong>
              <span class="story-step-count">{briefing.subtitle}</span>
            </div>
            <div class="story-head-actions">
              <button
                type="button"
                class="touch-btn story-skip-btn"
                data-testid="story-skip-btn"
                onClick={props.onSkip}
              >
                {isEn ? 'Skip' : '跳过'}
              </button>
            </div>
          </div>

          <div class="briefing-dossier-grid">
            <div class="briefing-dossier-left">
              <HexBriefingMinimap
                mapSpec={props.mapSpec}
                hotspots={briefing.hotspots}
                activeHotspotId={activeHotspotId}
                onSelectHotspot={(hotspot) => {
                  const idx = briefing.hotspots.indexOf(hotspot);
                  if (idx >= 0) {
                    setSelectedHotspotIdx(idx);
                  }
                }}
              />

              {activeHotspot && (
                <div class="briefing-hotspot-detail" data-testid="briefing-hotspot-detail">
                  <div class="briefing-hotspot-head">
                    <span class={`briefing-hotspot-badge is-kind-${activeHotspot.kind}`}>
                      #{safeHotspotIdx + 1} · {hotspotLabels[activeHotspot.kind]}
                    </span>
                    <strong class="briefing-hotspot-title">{activeHotspot.label}</strong>
                    <span class="briefing-hotspot-coord">
                      ({activeHotspot.coord[0]}, {activeHotspot.coord[1]})
                    </span>
                  </div>
                  <p class="briefing-hotspot-body">{activeHotspot.detail}</p>
                </div>
              )}
            </div>

            <div class="briefing-dossier-right">
              {briefing.cgBanner && (
                <div class="briefing-cg-banner" data-testid="briefing-cg-banner">
                  <img
                    src={briefing.cgBanner.imageUrl}
                    alt={briefing.cgBanner.title}
                    class="briefing-cg-img"
                    decoding="async"
                  />
                  <div class="briefing-cg-caption">
                    <strong>{briefing.cgBanner.title}</strong>
                    <span>{briefing.cgBanner.caption}</span>
                  </div>
                </div>
              )}

              <div class="briefing-orders-box">
                <div class="briefing-section-label">{isEn ? 'Mission Orders' : '作战指令'}</div>
                {campaignMeta?.objectiveSummary && (
                  <p class="briefing-objective-line">{campaignMeta.objectiveSummary}</p>
                )}
                <p class="briefing-command-note">{briefing.commandNote}</p>
                {briefing.tacticalTips[0] && (
                  <p class="briefing-tip-line" data-testid="briefing-tip-line">
                    <span class="briefing-tip-label">{isEn ? 'Tactical Tip: ' : '战术要点：'}</span>
                    {briefing.tacticalTips[0]}
                  </p>
                )}

                <div class="briefing-metrics-row">
                  {campaignMeta?.parDays && (
                    <span class="briefing-metric-chip is-par">
                      {isEn ? `S-Rank ≤ ${campaignMeta.parDays}D` : `S 级目标 ≤ ${campaignMeta.parDays} 天`}
                    </span>
                  )}
                  {campaignMeta?.turnLimitDays && (
                    <span class="briefing-metric-chip is-limit">
                      {isEn ? `Limit ${campaignMeta.turnLimitDays}D` : `限时 ${campaignMeta.turnLimitDays} 天`}
                    </span>
                  )}
                  {campaignMeta?.surviveDays && (
                    <span class="briefing-metric-chip is-survive">
                      {isEn ? `Hold ${campaignMeta.surviveDays}D` : `坚守 ${campaignMeta.surviveDays} 天`}
                    </span>
                  )}
                </div>

                {hazards.length > 0 && (
                  <div class="briefing-hazards-row">
                    {hazards.map((tag) => (
                      <span
                        key={tag.id}
                        class={`briefing-hazard-chip is-tone-${tag.tone}`}
                        title={tag.detail}
                      >
                        {tag.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div class="briefing-force-grid">
                <div class={`briefing-force-card faction-border-${forceSummary.ally.faction}`}>
                  <div class="briefing-force-head">
                    <span class={`badge faction-bg-${forceSummary.ally.faction}`}>
                      {isEn ? 'Allied Force' : '我方部署'}
                    </span>
                    <span class="briefing-force-units">
                      {isEn ? `${forceSummary.ally.unitCount} units` : `${forceSummary.ally.unitCount} 支编队`}
                    </span>
                  </div>
                  <div class="briefing-force-cos">{formatCoList(forceSummary.ally.cos, locale)}</div>
                  <div class="briefing-force-meta">
                    {isEn
                      ? `Funds ${forceSummary.ally.funds}G · Fact ${forceSummary.ally.propertyCounts.factory}${forceSummary.ally.propertyCounts.airport > 0 ? ` · Air ${forceSummary.ally.propertyCounts.airport}` : ''}`
                      : `军费 ${forceSummary.ally.funds}G · 工厂 ${forceSummary.ally.propertyCounts.factory}${forceSummary.ally.propertyCounts.airport > 0 ? ` · 空港 ${forceSummary.ally.propertyCounts.airport}` : ''}`}
                  </div>
                </div>

                <div class={`briefing-force-card faction-border-${forceSummary.enemy.faction}`}>
                  <div class="briefing-force-head">
                    <span class={`badge faction-bg-${forceSummary.enemy.faction}`}>
                      {isEn ? 'Enemy Intel' : '敌方情报'}
                    </span>
                    <span class="briefing-force-units">
                      {isEn
                        ? `${forceSummary.enemy.unitCount} units${props.mapSpec.boss ? ' + Boss' : ''}`
                        : `${forceSummary.enemy.unitCount} 支编队${props.mapSpec.boss ? ' + 巨炮' : ''}`}
                    </span>
                  </div>
                  <div class="briefing-force-cos">{formatCoList(forceSummary.enemy.cos, locale)}</div>
                  <div class="briefing-force-meta">
                    {isEn
                      ? `Funds ${forceSummary.enemy.funds}G · Fact ${forceSummary.enemy.propertyCounts.factory}${forceSummary.enemy.propertyCounts.airport > 0 ? ` · Air ${forceSummary.enemy.propertyCounts.airport}` : ''}`
                      : `军费 ${forceSummary.enemy.funds}G · 工厂 ${forceSummary.enemy.propertyCounts.factory}${forceSummary.enemy.propertyCounts.airport > 0 ? ` · 空港 ${forceSummary.enemy.propertyCounts.airport}` : ''}`}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class={`story-theater-footer ${props.replayMode ? 'is-replay' : ''}`}>
            {props.replayMode && (
              <span class="story-replay-badge" data-testid="story-replay-badge">
                {isEn ? 'Archive Replay' : '战地档案重温'}
              </span>
            )}
            <button
              type="button"
              class="touch-btn story-skip-btn"
              data-testid="briefing-direct-deploy-btn"
              onClick={props.onSkip}
            >
              {isEn ? 'Deploy Now' : '直接出击'}
            </button>
            <button
              type="button"
              class="touch-btn is-active story-next-btn briefing-enter-dialogue-btn"
              data-testid="briefing-enter-dialogue-btn"
              onClick={() => setPhase('dialogue')}
            >
              {isEn ? 'Hear Briefing ▶' : '听取战前简报 ▶'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!current) {
    return null;
  }

  const speaker = CO_DEFS[current.speakerCo];
  const speakerLoc = localizeCoInfo(speaker.id, locale);
  const activeSide = getActivePortraitSide(current);
  const isLast = props.lineIndex >= props.lines.length - 1;
  const nextLabel = !isLast
    ? isEn
      ? 'Next'
      : '继续'
    : props.replayMode
      ? props.hasNextStage
        ? isEn
          ? 'Next'
          : '继续'
        : isEn
          ? 'End Replay'
          : '结束重温'
      : props.stage === 'intro'
        ? isEn
          ? 'Start Battle'
          : '开始作战'
        : isEn
          ? 'View Results'
          : '查看战绩';
  const visibleText = isRevealed ? fullText : fullText.slice(0, revealedChars);
  const backlogLines = backlogOpen ? getSpokenBacklogLines(props.lines, props.lineIndex) : [];

  return (
    <div
      class={`story-theater-backdrop ${props.replayMode ? 'is-replay' : ''}`}
      data-testid="story-theater-modal"
    >
      <div class={`story-theater-card journal-casefile faction-border-${speaker.faction}`}>
        <div class="story-portrait-row">
          <div class="story-stage-side is-left">
            {activeSide === 'left' && (
              <TheaterPortrait
                coId={current.speakerCo}
                expression={current.expression}
                mood={current.mood}
              />
            )}
          </div>
          <div class="story-stage-side is-right">
            {activeSide === 'right' && (
              <TheaterPortrait
                coId={current.speakerCo}
                expression={current.expression}
                mood={current.mood}
              />
            )}
          </div>
        </div>

        {showActPill && displayActLabel && (
          <div class="story-act-pill" data-testid="story-act-pill">
            <span class="story-act-seal" aria-hidden="true">
              ❖
            </span>
            <span>{displayActLabel}</span>
          </div>
        )}

        <div class="story-theater-head">
          <div class="story-theater-title-wrap">
            <span class={`badge faction-bg-${speaker.faction}`}>
              {props.missionCode} · {props.stage === 'intro' ? (isEn ? 'Briefing' : '战前简报') : isEn ? 'Debrief' : '战后纪要'}
            </span>
            <strong class="story-mission-name">{displayMissionName}</strong>
            <span class="story-step-count">
              {props.lineIndex + 1}/{props.lines.length}
            </span>
          </div>
          <div class="story-head-actions">
            {hasDossier && (
              <button
                type="button"
                class="touch-btn story-head-btn"
                data-testid="story-toggle-dossier-btn"
                onClick={() => {
                  setBacklogOpen(false);
                  setPhase('dossier');
                }}
              >
                {isEn ? '📋 Dossier' : '📋 军情卷宗'}
              </button>
            )}
            <button
              type="button"
              class={`touch-btn story-head-btn ${backlogOpen ? 'is-active' : ''}`}
              data-testid="story-backlog-btn"
              aria-expanded={backlogOpen}
              onClick={() => setBacklogOpen((prev) => !prev)}
            >
              {isEn ? '📜 Log' : '📜 记录'}
            </button>
            <button
              type="button"
              class="touch-btn story-skip-btn"
              data-testid="story-skip-btn"
              onClick={props.onSkip}
            >
              {isEn ? 'Skip' : '跳过'}
            </button>
          </div>
        </div>

        {backlogOpen && (
          <div class="story-backlog-drawer" data-testid="story-backlog-drawer">
            <div class="story-backlog-header">
              <strong>{isEn ? 'Radio Transcript' : '电台通联记录'}</strong>
              <span>{isEn ? `${backlogLines.length} lines` : `已播 ${backlogLines.length} 条`}</span>
            </div>
            <div class="story-backlog-list">
              {backlogLines.map((entry, idx) => {
                const entryCo = CO_DEFS[entry.speakerCo];
                const entryCoLoc = localizeCoInfo(entryCo.id, locale);
                return (
                  <div
                    key={`${idx}-${entry.speakerCo}`}
                    class={`story-backlog-entry${idx === props.lineIndex ? ' is-current' : ''}`}
                  >
                    <div class="story-backlog-meta">
                      <span class="story-backlog-step">#{idx + 1}</span>
                      <span class={`story-backlog-speaker faction-ink-${entryCo.faction}`}>
                        {entryCoLoc.name}
                      </span>
                    </div>
                    <p class="story-backlog-text">{entry.text}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div class="story-dialogue-box" onClick={handleAdvance}>
          <div class="story-speaker-line">
            <span class={`story-speaker-name faction-ink-${speaker.faction}`}>{speakerLoc.name}</span>
            <span class="story-speaker-role">· {speakerLoc.title}</span>
          </div>
          <p class="story-dialogue-text" data-testid="story-dialogue-text">
            {visibleText}
          </p>
        </div>

        <div class={`story-theater-footer ${props.replayMode ? 'is-replay' : ''}`}>
          {props.replayMode && (
            <span class="story-replay-badge" data-testid="story-replay-badge">
              {isEn ? 'Archive Replay' : '战地档案重温'}
            </span>
          )}
          <button
            type="button"
            class="touch-btn is-active story-next-btn"
            data-testid="story-next-btn"
            onClick={handleAdvance}
          >
            {nextLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

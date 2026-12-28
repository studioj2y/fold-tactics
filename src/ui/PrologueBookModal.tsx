import { useEffect, useRef, useState } from 'preact/hooks';
import type { FactionId } from '../core/types';
import {
  PROLOGUE_SLIDES,
  getNextPrologueIndex,
  getPrevPrologueIndex,
  type PrologueEraGroup,
  type PrologueFactionSlide,
  type PrologueFinaleSlide,
  type PrologueSlideSpec,
  type PrologueWorldSlide
} from '../data/prologueSlides';
import {
  WORLD_ATLAS_DECOR,
  WORLD_ATLAS_REGIONS,
  WORLD_ATLAS_VIEWBOX,
  type WorldRegionId
} from '../data/worldAtlas';
import { localizePrologueSlides, useLocale, useNarrativePack, type LocaleId } from '../i18n';
import { PAPER_PALETTE } from '../render/palette';
import { resolveCoPortraitUrl } from './portraitResolver';
import { WelcomeEmblem } from './WelcomeEmblem';

export type PrologueCloseReason = 'skip' | 'finish' | 'auto';

export interface PrologueBookModalProps {
  readonly open: boolean;
  readonly audioMuted: boolean;
  readonly audioNeedsUnlock: boolean;
  readonly onUnlockAudio: () => void;
  readonly onPlayCue?: (cue: 'paper_flap' | 'ui_stamp') => void;
  readonly onClose: (reason?: PrologueCloseReason) => void;
  readonly onDeployMission?: (mapId: string) => void;
  readonly onOpenArchive?: () => void;
}

interface PrologueEraTab {
  readonly eraGroup: PrologueEraGroup;
  readonly labelZh: string;
  readonly labelEn: string;
  readonly startIndex: number;
}

const PROLOGUE_ERA_TABS: readonly PrologueEraTab[] = [
  { eraGroup: 'era_world', labelZh: '序 · 浩劫与新历', labelEn: 'I · Calamity & New Era', startIndex: 0 },
  { eraGroup: 'era_factions', labelZh: '邦 · 四邦与辛迪加', labelEn: 'II · The Five Powers', startIndex: 3 },
  { eraGroup: 'era_finale', labelZh: '卷 · 战前总览', labelEn: 'III · Call to Arms', startIndex: 8 }
];

function renderSlideBadge(slide: PrologueSlideSpec, locale: LocaleId): string {
  switch (slide.kind) {
    case 'world':
      return slide.eraLabel;
    case 'faction':
      return locale === 'en-US'
        ? `FACTION · 0${slide.factionIndex}/05`
        : `势力档案 · 0${slide.factionIndex}/05`;
    case 'finale':
      return locale === 'en-US' ? 'VOLUME I PRELUDE' : '卷首序引';
  }
}

function WorldAtlasSvg({
  regionId,
  faction,
  name
}: {
  readonly regionId: WorldRegionId;
  readonly faction: FactionId;
  readonly name: string;
}) {
  const factionColors = PAPER_PALETTE.factions[faction];
  return (
    <svg
      class="prologue-atlas-svg"
      viewBox={WORLD_ATLAS_VIEWBOX}
      role="img"
      aria-label={`${name}疆域示意图`}
    >
      <rect
        x="16"
        y="16"
        width="928"
        height="488"
        rx="14"
        fill={PAPER_PALETTE.cream}
        stroke={PAPER_PALETTE.kraftDeep}
        stroke-width="2"
      />
      {WORLD_ATLAS_DECOR.foldCreases.map((d, i) => (
        <path
          key={`crease-${i}`}
          d={d}
          fill="none"
          stroke={PAPER_PALETTE.kraftDeep}
          stroke-width="1.6"
          stroke-dasharray="7 6"
          opacity="0.65"
        />
      ))}
      {WORLD_ATLAS_REGIONS.map((region) => {
        const active = region.id === regionId;
        return (
          <path
            key={region.id}
            d={region.svgPath}
            fill={active ? factionColors[1] : PAPER_PALETTE.creamAlt}
            fill-opacity={active ? 0.88 : 0.72}
            stroke={active ? PAPER_PALETTE.ink : PAPER_PALETTE.kraftDeep}
            stroke-width={active ? 3.5 : 1.8}
            stroke-linejoin="round"
            class={active ? 'prologue-region-active' : undefined}
          />
        );
      })}
      {WORLD_ATLAS_DECOR.rivers.map((d, i) => (
        <path
          key={`river-${i}`}
          d={d}
          fill="none"
          stroke={PAPER_PALETTE.river}
          stroke-width="4"
          stroke-linecap="round"
          opacity="0.72"
        />
      ))}
      {WORLD_ATLAS_DECOR.railLines.map((d, i) => (
        <path
          key={`rail-${i}`}
          d={d}
          fill="none"
          stroke={PAPER_PALETTE.inkSoft}
          stroke-width="2.4"
          stroke-dasharray="6 4"
          opacity="0.6"
        />
      ))}
    </svg>
  );
}

function WorldPlateBody({ slide }: { readonly slide: PrologueWorldSlide }) {
  return (
    <div class="prologue-world-page" data-testid={`prologue-slide-${slide.id}`}>
      <div
        class="prologue-plate-stage"
        style={{ borderColor: slide.accentColor }}
      >
        <img
          src={slide.imageUrl}
          alt={slide.title}
          class={`prologue-plate-img is-${slide.panPreset}`}
          decoding="sync"
          draggable={false}
        />
        <div class="prologue-book-spine" aria-hidden="true" />
        <div class="prologue-spine-crease" aria-hidden="true" />
        <span class="prologue-corner-tape is-left" aria-hidden="true" />
        <span class="prologue-corner-tape is-right" aria-hidden="true" />
      </div>

      <div class="prologue-world-caption">
        <div class="prologue-caption-head">
          <span
            class="prologue-era-dot"
            style={{ backgroundColor: slide.accentColor }}
            aria-hidden="true"
          />
          <span
            class="prologue-world-era-stamp"
            data-testid="prologue-world-era-stamp"
            style={{ borderColor: slide.accentColor }}
          >
            {slide.eraLabel}
          </span>
          <h2 class="prologue-world-title">{slide.title}</h2>
        </div>
        <div class="prologue-world-lines">
          {slide.lines.map((line, idx) => (
            <p key={idx} class="prologue-world-line">
              {line}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}

function FactionSpreadBody({
  slide,
  locale
}: {
  readonly slide: PrologueFactionSlide;
  readonly locale: LocaleId;
}) {
  const factionColors = PAPER_PALETTE.factions[slide.faction];
  const safeWatermarkCo =
    slide.watermarkCo !== 'zero' && slide.watermarkCo !== 'ariel'
      ? slide.watermarkCo
      : null;
  const watermarkUrl = safeWatermarkCo
    ? resolveCoPortraitUrl(safeWatermarkCo, 'power')
    : null;

  return (
    <div class="prologue-faction-spread" data-testid={`prologue-slide-${slide.id}`}>
      <div class="prologue-spread-page is-left">
        <div
          class="prologue-panorama-stage"
          style={{ borderColor: factionColors[0] }}
        >
          <img
            src={slide.panoramaAsset}
            alt={`${slide.name}疆域全景`}
            class="prologue-panorama-img"
            decoding="sync"
            draggable={false}
          />
          <div class="prologue-book-spine is-subtle" aria-hidden="true" />
          <span class="prologue-corner-tape is-left" aria-hidden="true" />
          <span class="prologue-corner-tape is-right" aria-hidden="true" />
        </div>

        <div class="prologue-pop-shelf">
          <div class="prologue-atlas-frame prologue-atlas-inset">
            <WorldAtlasSvg
              regionId={slide.regionId}
              faction={slide.faction}
              name={slide.name}
            />
          </div>

          <div class="prologue-cutout-stage">
            <div class="prologue-cutout-card">
              <img
                src={slide.buildingAssetUrl}
                alt={`${slide.name}代表建筑`}
                class="prologue-cutout-img"
                decoding="async"
                draggable={false}
              />
            </div>
            <div class="prologue-cutout-card is-unit">
              <img
                src={slide.unitAssetUrl}
                alt={`${slide.name}主力单位`}
                class="prologue-cutout-img"
                decoding="async"
                draggable={false}
              />
            </div>
          </div>
        </div>
      </div>

      <div class="prologue-spread-spine" aria-hidden="true" />

      <div class="prologue-spread-page is-right">
        {watermarkUrl && (
          <img
            src={watermarkUrl}
            alt=""
            aria-hidden="true"
            class="prologue-co-watermark"
            decoding="async"
            draggable={false}
          />
        )}

        <div class="prologue-spread-content">
          <div
            class="prologue-faction-stripe"
            style={{ backgroundColor: factionColors[1] }}
          />
          <div class="prologue-faction-head">
            <span
              class="prologue-faction-seal"
              style={{
                backgroundColor: factionColors[1],
                borderColor: PAPER_PALETTE.ink
              }}
              aria-hidden="true"
            >
              0{slide.factionIndex}
            </span>
            <h2 class="prologue-faction-name">{slide.name}</h2>
            <span
              class="prologue-faction-tagline"
              style={{
                backgroundColor: factionColors[0],
                borderColor: PAPER_PALETTE.ink
              }}
            >
              {slide.tagline}
            </span>
          </div>

          <div class="prologue-trait-chips" data-testid="prologue-trait-chips">
            {slide.tacticalTraits.map((trait) => (
              <span
                key={trait}
                class="prologue-trait-chip"
                style={{ borderColor: factionColors[0] }}
              >
                {trait}
              </span>
            ))}
          </div>

          <blockquote
            class="prologue-faction-motto"
            data-testid="prologue-faction-motto"
            style={{ borderLeftColor: factionColors[1] }}
          >
            “{slide.motto}”
          </blockquote>

          <p class="prologue-faction-geo">{slide.geography}</p>
          <p class="prologue-faction-summary">{slide.summary}</p>

          <div
            class={`prologue-co-grid ${
              slide.featuredCos.length >= 3 ? 'is-three' : 'is-two'
            }`}
          >
            {slide.featuredCos.map((co) => {
              const portraitUrl = resolveCoPortraitUrl(
                co.coId,
                co.variant ?? 'default'
              );
              return (
                <figure
                  key={co.coId}
                  class={`prologue-co-card ${co.classified ? 'is-classified' : ''}`}
                >
                  <div class="prologue-co-frame">
                    {portraitUrl ? (
                      <img
                        src={portraitUrl}
                        alt={co.classified ? '绝密档案剪影' : co.name}
                        class={`prologue-co-portrait ${
                          co.classified ? 'is-silhouette' : ''
                        }`}
                        decoding="async"
                        draggable={false}
                      />
                    ) : (
                      <div class="prologue-co-fallback" aria-hidden="true">
                        ?
                      </div>
                    )}
                    {co.classified && (
                      <span
                        class="prologue-classified-stamp"
                        data-testid="prologue-classified-stamp"
                      >
                        {locale === 'en-US' ? 'CLASSIFIED' : '绝密'}
                      </span>
                    )}
                  </div>
                  <figcaption class="prologue-co-caption">
                    <strong class="prologue-co-name">{co.name}</strong>
                    <span class="prologue-co-role">{co.role}</span>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function FinaleBody({
  slide,
  locale,
  onDeployMission,
  onOpenArchive,
  onFinish
}: {
  readonly slide: PrologueFinaleSlide;
  readonly locale: LocaleId;
  readonly onDeployMission?: (mapId: string) => void;
  readonly onOpenArchive?: () => void;
  readonly onFinish: () => void;
}) {
  const isEn = locale === 'en-US';
  return (
    <div class="prologue-finale-page" data-testid={`prologue-slide-${slide.id}`}>
      <div class="prologue-finale-visual">
        <div class="prologue-finale-plate-stage">
          <img
            src={slide.finaleAsset}
            alt={slide.eyebrow}
            class="prologue-finale-plate-img"
            decoding="sync"
            draggable={false}
          />
          <div class="prologue-book-spine is-subtle" aria-hidden="true" />
          <span class="prologue-corner-tape is-left" aria-hidden="true" />
          <span class="prologue-corner-tape is-right" aria-hidden="true" />
        </div>
        <p class="prologue-finale-recap">
          {isEn
            ? 'The embers of the Static Calamity still smolder. As black smoke rises along the eastern rails, the field dossier and rosters of all five powers stand ready.'
            : '浩劫余烬未熄，四邦立约守望；东境铁道黑烟渐起，前线战情简报与五邦名录已整备就绪。'}
        </p>
      </div>

      <div class="prologue-finale-panel">
        <span class="badge prologue-finale-eyebrow">{slide.eyebrow}</span>
        <div class="prologue-finale-emblem">
          <WelcomeEmblem />
        </div>
        <p class="prologue-finale-subtitle">{slide.subtitle}</p>

        <div class="prologue-finale-actions">
          <button
            type="button"
            class="touch-btn prologue-deploy-btn"
            data-testid="prologue-deploy-btn"
            onClick={() => onDeployMission?.(slide.deployMapId)}
          >
            {isEn ? 'Deploy 0-1 ▶' : '立即出击 0-1 ▶'}
          </button>
          <button
            type="button"
            class="touch-btn prologue-archive-btn"
            data-testid="prologue-archive-btn"
            onClick={() => onOpenArchive?.()}
          >
            {isEn ? 'Open War Archive' : '翻阅战情档案馆'}
          </button>
          <button
            type="button"
            class="touch-btn prologue-finish-btn"
            data-testid="prologue-finish-btn"
            onClick={onFinish}
          >
            {isEn ? 'Open Chronicle' : '翻开战记'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function PrologueBookModal(props: PrologueBookModalProps) {
  const locale = useLocale();
  const narrativePack = useNarrativePack(locale);
  const isEn = locale === 'en-US';
  const slides = localizePrologueSlides(PROLOGUE_SLIDES, locale, narrativePack);
  const [slideIndex, setSlideIndex] = useState<number>(0);
  const [paused, setPaused] = useState<boolean>(false);

  const indexRef = useRef(slideIndex);
  indexRef.current = slideIndex;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const onCloseRef = useRef(props.onClose);
  onCloseRef.current = props.onClose;
  const onPlayCueRef = useRef(props.onPlayCue);
  onPlayCueRef.current = props.onPlayCue;
  const onDeployMissionRef = useRef(props.onDeployMission);
  onDeployMissionRef.current = props.onDeployMission;
  const onOpenArchiveRef = useRef(props.onOpenArchive);
  onOpenArchiveRef.current = props.onOpenArchive;

  useEffect(() => {
    if (props.open) {
      setSlideIndex(0);
      setPaused(false);
    }
  }, [props.open]);

  const totalSlides = slides.length;
  const clampedIndex = Math.min(Math.max(0, slideIndex), totalSlides - 1);
  const currentSlide = slides[clampedIndex]!;

  useEffect(() => {
    if (!props.open || typeof Image === 'undefined') {
      return;
    }
    const nextSlide = PROLOGUE_SLIDES[clampedIndex + 1];
    if (!nextSlide) {
      return;
    }
    const plateUrl =
      nextSlide.kind === 'world'
        ? nextSlide.imageUrl
        : nextSlide.kind === 'faction'
          ? nextSlide.panoramaAsset
          : nextSlide.finaleAsset;
    const img = new Image();
    img.decoding = 'async';
    img.src = plateUrl;
  }, [props.open, clampedIndex]);

  const goToIndex = (targetIndex: number): void => {
    const clamped = Math.min(Math.max(0, targetIndex), totalSlides - 1);
    if (clamped === indexRef.current) {
      return;
    }
    const targetSlide = PROLOGUE_SLIDES[clamped];
    onPlayCueRef.current?.(targetSlide?.kind === 'faction' ? 'ui_stamp' : 'paper_flap');
    setSlideIndex(clamped);
  };

  const handleEraJump = (tab: PrologueEraTab): void => {
    const clamped = Math.min(Math.max(0, tab.startIndex), totalSlides - 1);
    if (clamped === indexRef.current) {
      return;
    }
    onPlayCueRef.current?.('paper_flap');
    setSlideIndex(clamped);
  };

  const handleNext = (): void => {
    const next = getNextPrologueIndex(indexRef.current, totalSlides);
    if (next === null) {
      onPlayCueRef.current?.('ui_stamp');
      onCloseRef.current('finish');
      return;
    }
    goToIndex(next);
  };

  const handlePrev = (): void => {
    const prev = getPrevPrologueIndex(indexRef.current);
    if (prev !== indexRef.current) {
      goToIndex(prev);
    }
  };

  const handleSkip = (): void => {
    onPlayCueRef.current?.('ui_stamp');
    onCloseRef.current('skip');
  };

  const handleFinish = (): void => {
    onPlayCueRef.current?.('ui_stamp');
    onCloseRef.current('finish');
  };

  useEffect(() => {
    if (!props.open || paused) {
      return;
    }
    const timer = window.setTimeout(() => {
      const next = getNextPrologueIndex(indexRef.current, totalSlides);
      if (next === null) {
        onCloseRef.current('auto');
        return;
      }
      const nextSlide = PROLOGUE_SLIDES[next];
      onPlayCueRef.current?.(nextSlide?.kind === 'faction' ? 'ui_stamp' : 'paper_flap');
      setSlideIndex(next);
    }, currentSlide.durationMs);
    return () => window.clearTimeout(timer);
  }, [props.open, paused, clampedIndex, currentSlide.durationMs, totalSlides]);

  useEffect(() => {
    if (!props.open) {
      return;
    }
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) {
        return;
      }
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        handleSkip();
        return;
      }
      const targetEl = ev.target instanceof HTMLElement ? ev.target : null;
      const isInteractiveTarget = Boolean(
        targetEl?.closest('button, [role="button"], [role="tab"], a[href], input, textarea, select')
      );
      if (ev.key === 'ArrowRight') {
        ev.preventDefault();
        ev.stopPropagation();
        handleNext();
        return;
      }
      if (ev.key === 'Enter') {
        if (isInteractiveTarget) {
          return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        handleNext();
        return;
      }
      if (ev.key === 'ArrowLeft') {
        ev.preventDefault();
        ev.stopPropagation();
        handlePrev();
        return;
      }
      if (ev.key === ' ' || ev.key === 'Spacebar') {
        if (isInteractiveTarget) {
          return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        setPaused(!pausedRef.current);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [props.open]);

  if (!props.open) {
    return null;
  }

  return (
    <div
      class="prologue-backdrop"
      data-testid="prologue-modal"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Foldout Tactics Prologue Chronicle' : '折页战记前情提要'}
      onClick={(ev) => ev.stopPropagation()}
    >
      <div class="prologue-book prologue-book-frame">
        <nav
          class="prologue-era-timeline"
          data-testid="prologue-era-timeline"
          aria-label={isEn ? 'Prologue Era Timeline' : '折页时代时间轴'}
        >
          {PROLOGUE_ERA_TABS.map((tab, idx) => {
            const active = currentSlide.eraGroup === tab.eraGroup;
            return (
              <button
                key={tab.eraGroup}
                type="button"
                class={`touch-btn prologue-era-tab ${active ? 'is-active' : ''}`}
                data-testid={`prologue-era-tab-${tab.eraGroup}`}
                aria-pressed={active}
                onClick={() => handleEraJump(tab)}
              >
                <span class="prologue-era-tab-num">0{idx + 1}</span>
                <span class="prologue-era-tab-label">{isEn ? tab.labelEn : tab.labelZh}</span>
              </button>
            );
          })}
        </nav>

        <header class="prologue-header">
          <div class="prologue-header-left">
            <span class="badge prologue-badge">{renderSlideBadge(currentSlide, locale)}</span>
            <span class="prologue-series-label">
              {isEn ? 'FOLDOUT CHRONICLE' : '前情提要 · FOLDOUT CHRONICLE'}
            </span>
          </div>

          <div class="prologue-header-right">
            {props.audioNeedsUnlock && !props.audioMuted && (
              <button
                type="button"
                class="touch-btn prologue-audio-unlock-btn"
                data-testid="prologue-unlock-audio-btn"
                onClick={() => props.onUnlockAudio()}
              >
                {isEn ? 'Enable Audio' : '开启声音'}
              </button>
            )}
            <span class="prologue-page-counter" data-testid="prologue-page-counter">
              {clampedIndex + 1} / {totalSlides}
            </span>
            <button
              type="button"
              class="touch-btn prologue-skip-btn"
              data-testid="prologue-skip-btn"
              onClick={handleSkip}
            >
              {isEn ? 'Skip' : '跳过'}
            </button>
          </div>
        </header>

        <div class="prologue-body" key={currentSlide.id}>
          {currentSlide.kind === 'world' && <WorldPlateBody slide={currentSlide} />}
          {currentSlide.kind === 'faction' && <FactionSpreadBody slide={currentSlide} locale={locale} />}
          {currentSlide.kind === 'finale' && (
            <FinaleBody
              slide={currentSlide}
              locale={locale}
              onDeployMission={(mapId) => {
                onPlayCueRef.current?.('ui_stamp');
                onDeployMissionRef.current?.(mapId);
              }}
              onOpenArchive={() => {
                onPlayCueRef.current?.('paper_flap');
                onOpenArchiveRef.current?.();
              }}
              onFinish={handleFinish}
            />
          )}
        </div>

        <footer class="prologue-footer">
          <button
            type="button"
            class="touch-btn prologue-nav-btn"
            data-testid="prologue-prev-btn"
            disabled={clampedIndex === 0}
            onClick={handlePrev}
          >
            {isEn ? 'Prev' : '上一页'}
          </button>

          <div class="prologue-dots" role="tablist" aria-label={isEn ? 'Prologue chapters' : '前情提要章节进度'}>
            {slides.map((slide, idx) => {
              const active = idx === clampedIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={isEn ? `Page ${idx + 1}` : `第 ${idx + 1} 页`}
                  class={`prologue-dot ${active ? 'is-active' : ''} ${
                    paused ? 'is-paused' : ''
                  }`}
                  data-testid={`prologue-dot-${idx}`}
                  style={
                    active
                      ? ({ '--prologue-slide-ms': `${slide.durationMs}ms` } as Record<
                          string,
                          string
                        >)
                      : undefined
                  }
                  onClick={() => goToIndex(idx)}
                />
              );
            })}
          </div>

          <div class="prologue-footer-right">
            <button
              type="button"
              class="touch-btn prologue-nav-btn"
              data-testid="prologue-pause-btn"
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? (isEn ? 'Resume' : '继续') : isEn ? 'Pause' : '暂停'}
            </button>
            <button
              type="button"
              class="touch-btn prologue-nav-btn is-primary"
              data-testid="prologue-next-btn"
              onClick={handleNext}
            >
              {clampedIndex === totalSlides - 1
                ? isEn
                  ? 'Finish'
                  : '结束'
                : isEn
                  ? 'Next'
                  : '下一页'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

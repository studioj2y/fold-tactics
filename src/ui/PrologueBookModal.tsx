import { useEffect, useRef, useState } from 'preact/hooks';
import {
  PROLOGUE_SLIDES,
  getNextPrologueIndex,
  getPrevPrologueIndex,
  type PrologueFactionSlide,
  type PrologueFinaleSlide,
  type PrologueSlideSpec,
  type PrologueWorldSlide
} from '../data/prologueSlides';
import {
  WORLD_ATLAS_DECOR,
  WORLD_ATLAS_REGIONS,
  WORLD_ATLAS_VIEWBOX
} from '../data/worldAtlas';
import { PAPER_PALETTE } from '../render/palette';
import { resolveCoPortraitUrl } from './portraitResolver';
import { WelcomeEmblem } from './WelcomeEmblem';

export interface PrologueBookModalProps {
  readonly open: boolean;
  readonly audioMuted: boolean;
  readonly audioNeedsUnlock: boolean;
  readonly onUnlockAudio: () => void;
  readonly onPlayCue: (cue: 'paper_flap' | 'ui_stamp') => void;
  readonly onClose: () => void;
}

function renderSlideBadge(slide: PrologueSlideSpec): string {
  switch (slide.kind) {
    case 'world':
      return slide.eraLabel;
    case 'faction':
      return `势力档案 · 0${slide.factionIndex}/05`;
    case 'finale':
      return '卷首序引';
  }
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
          draggable={false}
        />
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

function FactionSpreadBody({ slide }: { readonly slide: PrologueFactionSlide }) {
  const factionColors = PAPER_PALETTE.factions[slide.faction];

  return (
    <div class="prologue-faction-spread" data-testid={`prologue-slide-${slide.id}`}>
      <div class="prologue-spread-page is-left">
        <div class="prologue-atlas-frame">
          <svg
            class="prologue-atlas-svg"
            viewBox={WORLD_ATLAS_VIEWBOX}
            role="img"
            aria-label={`${slide.name}疆域示意图`}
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
              const active = region.id === slide.regionId;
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
        </div>

        <div class="prologue-cutout-stage">
          <div class="prologue-cutout-card">
            <img
              src={slide.buildingAssetUrl}
              alt={`${slide.name}代表建筑`}
              class="prologue-cutout-img"
              draggable={false}
            />
          </div>
          <div class="prologue-cutout-card is-unit">
            <img
              src={slide.unitAssetUrl}
              alt={`${slide.name}主力单位`}
              class="prologue-cutout-img"
              draggable={false}
            />
          </div>
        </div>
      </div>

      <div class="prologue-spread-spine" aria-hidden="true" />

      <div class="prologue-spread-page is-right">
        <div
          class="prologue-faction-stripe"
          style={{ backgroundColor: factionColors[1] }}
        />
        <div class="prologue-faction-head">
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
                      绝密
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
  );
}

function FinaleBody({
  slide,
  onClose
}: {
  readonly slide: PrologueFinaleSlide;
  readonly onClose: () => void;
}) {
  return (
    <div class="prologue-finale-page" data-testid={`prologue-slide-${slide.id}`}>
      <span class="badge prologue-finale-eyebrow">{slide.eyebrow}</span>
      <div class="prologue-finale-emblem">
        <WelcomeEmblem />
      </div>
      <p class="prologue-finale-subtitle">{slide.subtitle}</p>
      <button
        type="button"
        class="touch-btn prologue-finish-btn"
        data-testid="prologue-finish-btn"
        onClick={onClose}
      >
        翻开战记
      </button>
    </div>
  );
}

export function PrologueBookModal(props: PrologueBookModalProps) {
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

  useEffect(() => {
    if (props.open) {
      setSlideIndex(0);
      setPaused(false);
    }
  }, [props.open]);

  const totalSlides = PROLOGUE_SLIDES.length;
  const clampedIndex = Math.min(Math.max(0, slideIndex), totalSlides - 1);
  const currentSlide = PROLOGUE_SLIDES[clampedIndex]!;

  const goToIndex = (targetIndex: number): void => {
    const clamped = Math.min(Math.max(0, targetIndex), totalSlides - 1);
    if (clamped === indexRef.current) {
      return;
    }
    const targetSlide = PROLOGUE_SLIDES[clamped];
    onPlayCueRef.current(targetSlide?.kind === 'faction' ? 'ui_stamp' : 'paper_flap');
    setSlideIndex(clamped);
  };

  const handleNext = (): void => {
    const next = getNextPrologueIndex(indexRef.current, totalSlides);
    if (next === null) {
      onPlayCueRef.current('ui_stamp');
      onCloseRef.current();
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
    onPlayCueRef.current('ui_stamp');
    onCloseRef.current();
  };

  useEffect(() => {
    if (!props.open || paused) {
      return;
    }
    const timer = window.setTimeout(() => {
      const next = getNextPrologueIndex(indexRef.current, totalSlides);
      if (next === null) {
        onCloseRef.current();
        return;
      }
      const nextSlide = PROLOGUE_SLIDES[next];
      onPlayCueRef.current(nextSlide?.kind === 'faction' ? 'ui_stamp' : 'paper_flap');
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
      if (ev.key === 'ArrowRight' || ev.key === 'Enter') {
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
      aria-label="折页战记前情提要"
      onClick={(ev) => ev.stopPropagation()}
    >
      <div class="prologue-book">
        <header class="prologue-header">
          <div class="prologue-header-left">
            <span class="badge prologue-badge">{renderSlideBadge(currentSlide)}</span>
            <span class="prologue-series-label">前情提要 · FOLDOUT CHRONICLE</span>
          </div>

          <div class="prologue-header-right">
            {props.audioNeedsUnlock && !props.audioMuted && (
              <button
                type="button"
                class="touch-btn prologue-audio-unlock-btn"
                data-testid="prologue-unlock-audio-btn"
                onClick={() => props.onUnlockAudio()}
              >
                开启声音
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
              跳过
            </button>
          </div>
        </header>

        <div class="prologue-body" key={currentSlide.id}>
          {currentSlide.kind === 'world' && <WorldPlateBody slide={currentSlide} />}
          {currentSlide.kind === 'faction' && <FactionSpreadBody slide={currentSlide} />}
          {currentSlide.kind === 'finale' && (
            <FinaleBody slide={currentSlide} onClose={handleSkip} />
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
            上一页
          </button>

          <div class="prologue-dots" role="tablist" aria-label="前情提要章节进度">
            {PROLOGUE_SLIDES.map((slide, idx) => {
              const active = idx === clampedIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`第 ${idx + 1} 页`}
                  class={`prologue-dot ${active ? 'is-active' : ''} ${
                    paused ? 'is-paused' : ''
                  }`}
                  data-testid={`prologue-dot-${idx}`}
                  style={
                    active
                      ? { '--prologue-slide-ms': `${slide.durationMs}ms` } as Record<string, string>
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
              {paused ? '继续' : '暂停'}
            </button>
            <button
              type="button"
              class="touch-btn prologue-nav-btn is-primary"
              data-testid="prologue-next-btn"
              onClick={handleNext}
            >
              {clampedIndex === totalSlides - 1 ? '结束' : '下一页'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

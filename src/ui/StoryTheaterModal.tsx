import type { CoId, StoryDialogueLine } from '../core/types';
import { CO_DEFS } from '../data/cos';
import { AVAILABLE_CO_PORTRAITS } from '../generated/paperManifest';
import { PAPER_PALETTE } from '../render/palette';

export interface StoryTheaterModalProps {
  readonly stage: 'intro' | 'outro';
  readonly missionCode: string;
  readonly missionName: string;
  readonly lines: readonly StoryDialogueLine[];
  readonly lineIndex: number;
  readonly onNext: () => void;
  readonly onSkip: () => void;
}

function TheaterPortrait({
  coId,
  speaking
}: {
  readonly coId: CoId;
  readonly speaking: boolean;
}) {
  const co = CO_DEFS[coId];
  const ramp = PAPER_PALETTE.factions[co.faction];
  const hasImg = AVAILABLE_CO_PORTRAITS.includes(coId);

  return (
    <div
      class={`story-portrait-slot faction-border-${co.faction} ${speaking ? 'is-speaking' : 'is-listening'}`}
    >
      {hasImg ? (
        <img
          src={`/assets/portraits/${coId}.webp`}
          alt={co.name}
          class="story-portrait-img"
        />
      ) : (
        <svg class="story-portrait-img" viewBox="0 0 72 72" aria-hidden="true">
          <rect width="72" height="72" fill={PAPER_PALETTE.deskWood} />
          <path d="M14 68 C16 44, 56 44, 58 68 Z" fill={ramp[1]} stroke={PAPER_PALETTE.ink} stroke-width="2" />
          <circle cx="36" cy="27" r="13" fill={PAPER_PALETTE.cream} stroke={PAPER_PALETTE.ink} stroke-width="2" />
        </svg>
      )}
    </div>
  );
}

/**
 * 折页战情剧场（战前简报 / 战后纪要双角色纸艺对话叠层）。
 */
export function StoryTheaterModal(props: StoryTheaterModalProps) {
  const current = props.lines[props.lineIndex];
  if (!current) {
    return null;
  }

  let leftCo: CoId | null = current.side === 'left' ? current.speakerCo : null;
  let rightCo: CoId | null = current.side === 'right' ? current.speakerCo : null;

  for (let i = props.lineIndex - 1; i >= 0; i--) {
    const prev = props.lines[i]!;
    if (!leftCo && prev.side === 'left') {
      leftCo = prev.speakerCo;
    }
    if (!rightCo && prev.side === 'right') {
      rightCo = prev.speakerCo;
    }
    if (leftCo && rightCo) break;
  }

  if (!leftCo || !rightCo) {
    for (const candidate of props.lines) {
      if (!leftCo && candidate.side === 'left' && candidate.speakerCo !== rightCo) {
        leftCo = candidate.speakerCo;
      }
      if (!rightCo && candidate.side === 'right' && candidate.speakerCo !== leftCo) {
        rightCo = candidate.speakerCo;
      }
    }
  }

  const speaker = CO_DEFS[current.speakerCo];
  const isLast = props.lineIndex >= props.lines.length - 1;
  const nextLabel = isLast ? (props.stage === 'intro' ? '开始作战' : '查看战绩') : '继续';

  return (
    <div class="story-theater-backdrop" data-testid="story-theater-modal">
      <div class={`story-theater-card journal-casefile faction-border-${speaker.faction}`}>
        <div class="story-portrait-row">
          <div class="story-stage-side is-left">
            {leftCo && (
              <TheaterPortrait
                coId={leftCo}
                speaking={current.side === 'left' && current.speakerCo === leftCo}
              />
            )}
          </div>
          <div class="story-stage-side is-right">
            {rightCo && (
              <TheaterPortrait
                coId={rightCo}
                speaking={current.side === 'right' && current.speakerCo === rightCo}
              />
            )}
          </div>
        </div>

        <div class="story-theater-head">
          <div class="story-theater-title-wrap">
            <span class={`badge faction-bg-${speaker.faction}`}>
              {props.missionCode} · {props.stage === 'intro' ? '战前简报' : '战后纪要'}
            </span>
            <strong class="story-mission-name">{props.missionName}</strong>
            <span class="story-step-count">
              {props.lineIndex + 1}/{props.lines.length}
            </span>
          </div>
          <button
            type="button"
            class="touch-btn story-skip-btn"
            data-testid="story-skip-btn"
            onClick={props.onSkip}
          >
            跳过
          </button>
        </div>

        <div class="story-dialogue-box">
          <div class="story-speaker-line">
            <span class={`story-speaker-name faction-ink-${speaker.faction}`}>{speaker.name}</span>
            <span class="story-speaker-role">· {speaker.title}</span>
          </div>
          <p class="story-dialogue-text" data-testid="story-dialogue-text">
            {current.text}
          </p>
        </div>

        <div class="story-theater-footer">
          <button
            type="button"
            class="touch-btn is-active story-next-btn"
            data-testid="story-next-btn"
            onClick={props.onNext}
          >
            {nextLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

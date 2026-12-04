import { useEffect, useRef, useState } from 'preact/hooks';
import type {
  CoId,
  StoryDialogueExpression,
  StoryDialogueLine,
  StoryDialogueMood
} from '../core/types';
import { CO_DEFS } from '../data/cos';
import { PAPER_PALETTE } from '../render/palette';
import { resolveCoPortraitUrl } from './portraitResolver';

const TYPEWRITER_CHAR_MS = 20;

export interface StoryTheaterModalProps {
  readonly stage: 'intro' | 'outro';
  readonly missionCode: string;
  readonly missionName: string;
  readonly actLabel?: string | null;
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

function detectInstantTheaterText(): boolean {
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

function TheaterPortrait({
  coId,
  speaking,
  expression,
  mood
}: {
  readonly coId: CoId;
  readonly speaking: boolean;
  readonly expression?: StoryDialogueExpression;
  readonly mood?: StoryDialogueMood;
}) {
  const co = CO_DEFS[coId];
  const ramp = PAPER_PALETTE.factions[co.faction];
  const portraitUrl = resolveCoPortraitUrl(
    coId,
    speaking ? (expression ?? 'default') : 'default'
  );
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [portraitUrl]);

  const slotStateClass = speaking
    ? `is-speaking is-mood-${mood ?? 'calm'}`
    : 'is-listening';

  return (
    <div class={`story-portrait-slot faction-border-${co.faction} ${slotStateClass}`}>
      {portraitUrl && !imgFailed ? (
        <img
          src={portraitUrl}
          alt={co.name}
          class="story-portrait-img"
          onError={() => setImgFailed(true)}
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
 * 折页战情剧场（战前简报 / 战后纪要双角色纸艺对话叠层，支持表情立绘、情绪微动效、幕间题头与轻打字机节奏）。
 */
export function StoryTheaterModal(props: StoryTheaterModalProps) {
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
    if (!current || !ctrl) {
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
  }, [props.stage, props.lineIndex, fullText, instant, Boolean(current)]);

  useEffect(() => {
    const nextLine = props.lines[props.lineIndex + 1];
    if (!nextLine || typeof Image === 'undefined') {
      return;
    }
    const nextUrl = resolveCoPortraitUrl(
      nextLine.speakerCo,
      nextLine.expression ?? 'default'
    );
    if (nextUrl) {
      const img = new Image();
      img.src = nextUrl;
    }
  }, [props.lines, props.lineIndex]);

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
    if (!current) {
      return;
    }
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) {
        return;
      }
      if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
        const target = ev.target as HTMLElement | null;
        if (target?.closest('[data-testid="story-skip-btn"]')) {
          return;
        }
        ev.preventDefault();
        advanceRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [Boolean(current)]);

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
  const nextLabel = !isLast
    ? '继续'
    : props.replayMode
      ? props.hasNextStage
        ? '继续'
        : '结束重温'
      : props.stage === 'intro'
        ? '开始作战'
        : '查看战绩';
  const visibleText = isRevealed ? fullText : fullText.slice(0, revealedChars);
  const showActPill = props.stage === 'intro' && props.lineIndex === 0 && Boolean(props.actLabel);

  return (
    <div
      class={`story-theater-backdrop ${props.replayMode ? 'is-replay' : ''}`}
      data-testid="story-theater-modal"
    >
      <div class={`story-theater-card journal-casefile faction-border-${speaker.faction}`}>
        <div class="story-portrait-row">
          <div class="story-stage-side is-left">
            {leftCo && (
              <TheaterPortrait
                coId={leftCo}
                speaking={current.side === 'left' && current.speakerCo === leftCo}
                expression={current.expression}
                mood={current.mood}
              />
            )}
          </div>
          <div class="story-stage-side is-right">
            {rightCo && (
              <TheaterPortrait
                coId={rightCo}
                speaking={current.side === 'right' && current.speakerCo === rightCo}
                expression={current.expression}
                mood={current.mood}
              />
            )}
          </div>
        </div>

        {showActPill && (
          <div class="story-act-pill" data-testid="story-act-pill">
            <span class="story-act-seal" aria-hidden="true">
              ❖
            </span>
            <span>{props.actLabel}</span>
          </div>
        )}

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

        <div class="story-dialogue-box" onClick={handleAdvance}>
          <div class="story-speaker-line">
            <span class={`story-speaker-name faction-ink-${speaker.faction}`}>{speaker.name}</span>
            <span class="story-speaker-role">· {speaker.title}</span>
          </div>
          <p class="story-dialogue-text" data-testid="story-dialogue-text">
            {visibleText}
          </p>
        </div>

        <div class={`story-theater-footer ${props.replayMode ? 'is-replay' : ''}`}>
          {props.replayMode && (
            <span class="story-replay-badge" data-testid="story-replay-badge">
              战地档案重温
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

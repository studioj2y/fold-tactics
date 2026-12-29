import { useEffect, useRef, useState } from 'preact/hooks';
import type { CoId, FactionId, StoryDialogueLine } from '../core/types';
import { CO_DEFS } from '../data/cos';
import {
  localizeCoInfo,
  localizeInterludeSpec,
  useLocale,
  useNarrativePack,
  type LocaleId
} from '../i18n';
import type { InterludeBackdropId, InterludeBeat, InterludePropId, InterludeSpec } from '../data/interludes';
import { resolveInterludeBackdropUrl } from './interludeProgress';
import { resolveCoPortraitUrl } from './portraitResolver';
import {
  createTypewriterController,
  detectInstantTheaterText,
  stepTheaterAdvance,
  TheaterPortrait,
  type TypewriterTimerController
} from './StoryTheaterModal';

const TYPEWRITER_CHAR_MS = 20;

export interface InterludeCursor {
  readonly beatIndex: number;
  readonly replyIndex: number;
  readonly choicesByBeat: Readonly<Record<number, string>>;
}

export type InterludeResolvedContent =
  | {
      readonly kind: 'line';
      readonly line: StoryDialogueLine;
      readonly text: string;
      readonly isChoiceLocked: false;
      readonly isLastStep: boolean;
    }
  | {
      readonly kind: 'narration';
      readonly text: string;
      readonly isChoiceLocked: false;
      readonly isLastStep: boolean;
    }
  | {
      readonly kind: 'prop';
      readonly propId: InterludePropId;
      readonly text: string;
      readonly isChoiceLocked: false;
      readonly isLastStep: boolean;
    }
  | {
      readonly kind: 'choice';
      readonly text: string;
      readonly options: readonly {
        readonly id: string;
        readonly label: string;
        readonly reply: readonly StoryDialogueLine[];
      }[];
      readonly isChoiceLocked: true;
      readonly isLastStep: boolean;
    };

export interface InterludeBacklogItem {
  readonly id: string;
  readonly kind: 'line' | 'narration' | 'prop' | 'choice';
  readonly stepNumber: number;
  readonly speakerName: string;
  readonly faction?: FactionId;
  readonly text: string;
}

export interface InterludeModalProps {
  readonly spec: InterludeSpec;
  readonly instantText?: boolean;
  readonly exitLabel?: string;
  readonly onChoice?: (interludeId: string, optionId: string) => void;
  readonly onPlayCue?: (cue: 'paper_flap' | 'ui_tap' | 'ui_stamp') => void;
  readonly onFinish: () => void;
  readonly onSkip: () => void;
}

export function createInitialInterludeCursor(): InterludeCursor {
  return {
    beatIndex: 0,
    replyIndex: 0,
    choicesByBeat: {}
  };
}

function getChoiceOption(
  beat: Extract<InterludeBeat, { kind: 'choice' }>,
  optionId: string | undefined
) {
  if (!optionId) {
    return null;
  }
  return beat.options.find((opt) => opt.id === optionId) ?? null;
}

/**
 * 解析当前幕间游标指向的展示内容（普通对白、旁白卡、物证特写、分支问题或已选回复队列）。
 */
export function resolveCurrentInterludeContent(
  spec: InterludeSpec,
  cursor: InterludeCursor
): InterludeResolvedContent | null {
  const beat = spec.beats[cursor.beatIndex];
  if (!beat) {
    return null;
  }
  const onLastBeat = cursor.beatIndex >= spec.beats.length - 1;

  switch (beat.kind) {
    case 'line':
      return {
        kind: 'line',
        line: beat.line,
        text: beat.line.text,
        isChoiceLocked: false,
        isLastStep: onLastBeat
      };
    case 'narration':
      return {
        kind: 'narration',
        text: beat.text,
        isChoiceLocked: false,
        isLastStep: onLastBeat
      };
    case 'prop':
      return {
        kind: 'prop',
        propId: beat.propId,
        text: beat.caption,
        isChoiceLocked: false,
        isLastStep: onLastBeat
      };
    case 'choice': {
      const picked = getChoiceOption(beat, cursor.choicesByBeat[cursor.beatIndex]);
      if (!picked) {
        return {
          kind: 'choice',
          text: beat.prompt,
          options: beat.options,
          isChoiceLocked: true,
          isLastStep: false
        };
      }
      const replyLine = picked.reply[cursor.replyIndex] ?? picked.reply[0];
      if (!replyLine) {
        return {
          kind: 'choice',
          text: beat.prompt,
          options: beat.options,
          isChoiceLocked: true,
          isLastStep: false
        };
      }
      const onLastReply = cursor.replyIndex >= picked.reply.length - 1;
      return {
        kind: 'line',
        line: replyLine,
        text: replyLine.text,
        isChoiceLocked: false,
        isLastStep: onLastBeat && onLastReply
      };
    }
  }
}

export type InterludeCursorAction = 'advance' | { readonly selectOptionId: string };

/**
 * 纯函数推进幕间播放游标；当幕间全部播放完成时返回 nextCursor: null。
 */
export function stepInterludeCursor(
  spec: InterludeSpec,
  cursor: InterludeCursor,
  action: InterludeCursorAction
): { readonly nextCursor: InterludeCursor | null; readonly chosenOptionId?: string } {
  const beat = spec.beats[cursor.beatIndex];
  if (!beat) {
    return { nextCursor: null };
  }

  if (typeof action === 'object') {
    if (beat.kind !== 'choice') {
      return { nextCursor: cursor };
    }
    const opt = getChoiceOption(beat, action.selectOptionId);
    if (!opt) {
      return { nextCursor: cursor };
    }
    const nextChoices = { ...cursor.choicesByBeat, [cursor.beatIndex]: opt.id };
    if (opt.reply.length > 0) {
      return {
        nextCursor: {
          beatIndex: cursor.beatIndex,
          replyIndex: 0,
          choicesByBeat: nextChoices
        },
        chosenOptionId: opt.id
      };
    }
    if (cursor.beatIndex + 1 < spec.beats.length) {
      return {
        nextCursor: {
          beatIndex: cursor.beatIndex + 1,
          replyIndex: 0,
          choicesByBeat: nextChoices
        },
        chosenOptionId: opt.id
      };
    }
    return { nextCursor: null, chosenOptionId: opt.id };
  }

  if (beat.kind === 'choice') {
    const opt = getChoiceOption(beat, cursor.choicesByBeat[cursor.beatIndex]);
    if (!opt) {
      return { nextCursor: cursor };
    }
    if (cursor.replyIndex + 1 < opt.reply.length) {
      return {
        nextCursor: {
          beatIndex: cursor.beatIndex,
          replyIndex: cursor.replyIndex + 1,
          choicesByBeat: cursor.choicesByBeat
        }
      };
    }
  }

  if (cursor.beatIndex + 1 < spec.beats.length) {
    return {
      nextCursor: {
        beatIndex: cursor.beatIndex + 1,
        replyIndex: 0,
        choicesByBeat: cursor.choicesByBeat
      }
    };
  }
  return { nextCursor: null };
}

/**
 * 收集截至当前游标已呈现的幕间对白、旁白、物证与抉择回复，供记录抽屉渲染。
 */
export function collectInterludeBacklog(
  spec: InterludeSpec,
  cursor: InterludeCursor
): readonly InterludeBacklogItem[] {
  const out: InterludeBacklogItem[] = [];
  const endBeat = Math.min(spec.beats.length - 1, Math.max(0, cursor.beatIndex));

  for (let i = 0; i <= endBeat; i++) {
    const beat = spec.beats[i];
    if (!beat) continue;
    const stepNumber = i + 1;

    if (beat.kind === 'line') {
      const co = CO_DEFS[beat.line.speakerCo];
      out.push({
        id: `b-${i}`,
        kind: 'line',
        stepNumber,
        speakerName: co?.name ?? beat.line.speakerCo,
        faction: co?.faction,
        text: beat.line.text
      });
    } else if (beat.kind === 'narration') {
      out.push({
        id: `b-${i}`,
        kind: 'narration',
        stepNumber,
        speakerName: '手记旁白',
        text: beat.text
      });
    } else if (beat.kind === 'prop') {
      out.push({
        id: `b-${i}`,
        kind: 'prop',
        stepNumber,
        speakerName: '纸艺物证',
        text: beat.caption
      });
    } else {
      const picked = getChoiceOption(beat, cursor.choicesByBeat[i]);
      out.push({
        id: `b-${i}-prompt`,
        kind: 'choice',
        stepNumber,
        speakerName: picked ? `参谋抉择 · ${picked.label}` : '参谋抉择',
        text: beat.prompt
      });
      if (picked) {
        const replyLimit =
          i < endBeat ? picked.reply.length - 1 : Math.min(picked.reply.length - 1, cursor.replyIndex);
        for (let r = 0; r <= replyLimit; r++) {
          const rLine = picked.reply[r];
          if (!rLine) continue;
          const rCo = CO_DEFS[rLine.speakerCo];
          out.push({
            id: `b-${i}-r-${r}`,
            kind: 'line',
            stepNumber,
            speakerName: rCo?.name ?? rLine.speakerCo,
            faction: rCo?.faction,
            text: rLine.text
          });
        }
      }
    }
  }
  return out;
}

const PROP_TITLES_ZH: Readonly<Record<InterludePropId, string>> = {
  old_silicon_strip: '旧硅加密晶条',
  cinder_letter: '黑金火漆战书',
  seven_ious: '一打红印白条',
  purple_scarf: '紫毛线手织围巾',
  old_hangar_key: '褪色布条黄铜钥匙'
};

const PROP_TITLES_EN: Readonly<Record<InterludePropId, string>> = {
  old_silicon_strip: 'Old-Silicon Cipher Strip',
  cinder_letter: 'Black-Gold Wax-Sealed Challenge',
  seven_ious: 'Stack of Red-Stamped IOUs',
  purple_scarf: 'Hand-Knit Violet Wool Scarf',
  old_hangar_key: 'Faded-Ribbon Brass Hangar Key'
};

function getPropTitle(propId: InterludePropId, locale: LocaleId): string {
  return locale === 'en-US' ? PROP_TITLES_EN[propId] : PROP_TITLES_ZH[propId];
}

function InterludeBackdropLayer({ backdrop }: { readonly backdrop: InterludeBackdropId }) {
  const [imgState, setImgState] = useState<'loading' | 'loaded' | 'error'>('loading');
  const artworkUrl = resolveInterludeBackdropUrl(backdrop);

  useEffect(() => {
    setImgState('loading');
  }, [backdrop]);

  return (
    <div class="interlude-backdrop-media" data-testid={`interlude-backdrop-media-${backdrop}`}>
      <svg
        class="interlude-scene-svg"
        viewBox="0 0 960 360"
        preserveAspectRatio="xMidYMid slice"
        data-testid={`interlude-backdrop-${backdrop}`}
        aria-hidden="true"
      >
      {backdrop === 'command_tent' && (
        <g>
          <rect width="960" height="360" fill="#efe3ca" />
          <polygon points="0,0 480,58 960,0 960,120 480,146 0,120" fill="#d9c39b" />
          <path d="M480 58 L480 360" stroke="#9e825f" stroke-width="4" stroke-dasharray="10 7" opacity="0.55" />
          <polygon points="120,360 280,248 680,248 840,360" fill="#c7ad82" stroke="#7d6449" stroke-width="2" />
          <circle cx="480" cy="96" r="64" fill="#f7d894" opacity="0.45" />
          <rect x="458" y="42" width="44" height="28" rx="6" fill="#7d6449" />
          <polygon points="462,70 498,70 508,96 452,96" fill="#f2c46d" stroke="#5a4532" stroke-width="2" />
        </g>
      )}
      {backdrop === 'crimson_hangar' && (
        <g>
          <rect width="960" height="360" fill="#e8d4c2" />
          <rect x="0" y="0" width="960" height="54" fill="#a84e3d" opacity="0.28" />
          <path d="M80 0 L80 360 M260 0 L260 360 M700 0 L700 360 M880 0 L880 360" stroke="#7a5143" stroke-width="8" opacity="0.35" />
          <path d="M0 92 L960 92" stroke="#6d4739" stroke-width="10" opacity="0.4" />
          <path d="M80 92 L180 0 M260 92 L360 0 M700 92 L600 0 M880 92 L780 0" stroke="#7a5143" stroke-width="4" opacity="0.3" />
          <ellipse cx="480" cy="316" rx="340" ry="62" fill="#d5a380" opacity="0.42" />
        </g>
      )}
      {backdrop === 'trench_dawn' && (
        <g>
          <rect width="960" height="360" fill="#f2dcc6" />
          <circle cx="480" cy="212" r="105" fill="#efb27d" opacity="0.58" />
          <path d="M0 245 Q220 185 450 228 T960 218 L960 360 L0 360 Z" fill="#c89f78" opacity="0.82" />
          <path d="M0 288 Q260 250 560 280 T960 268 L960 360 L0 360 Z" fill="#9c7b59" opacity="0.9" />
          <rect x="78" y="254" width="64" height="24" rx="10" fill="#b7966e" stroke="#5d4833" stroke-width="2" />
          <rect x="132" y="266" width="68" height="24" rx="10" fill="#cbb086" stroke="#5d4833" stroke-width="2" />
          <rect x="760" y="248" width="70" height="26" rx="10" fill="#b7966e" stroke="#5d4833" stroke-width="2" />
        </g>
      )}
      {backdrop === 'troop_train' && (
        <g>
          <rect width="960" height="360" fill="#dce5de" />
          <path d="M0 224 L180 148 L360 210 L560 132 L780 205 L960 156 L960 280 L0 280 Z" fill="#9eb69d" opacity="0.72" />
          <rect x="0" y="0" width="960" height="36" fill="#7c5b40" />
          <rect x="0" y="274" width="960" height="86" fill="#8b694c" />
          <rect x="30" y="24" width="24" height="260" fill="#6b4d35" />
          <rect x="320" y="24" width="24" height="260" fill="#6b4d35" />
          <rect x="616" y="24" width="24" height="260" fill="#6b4d35" />
          <rect x="906" y="24" width="24" height="260" fill="#6b4d35" />
        </g>
      )}
      {backdrop === 'forest_campfire' && (
        <g>
          <rect width="960" height="360" fill="#2e3e37" />
          <polygon points="80,310 145,112 210,310" fill="#415a4a" />
          <polygon points="210,310 278,136 346,310" fill="#354b3e" />
          <polygon points="620,310 690,124 760,310" fill="#354b3e" />
          <polygon points="750,310 825,104 900,310" fill="#415a4a" />
          <circle cx="480" cy="285" r="145" fill="#e89b4b" opacity="0.28" />
          <polygon points="480,192 518,288 442,288" fill="#ea7e38" opacity="0.88" />
          <polygon points="480,218 504,288 456,288" fill="#f7cf6c" />
          <rect x="0" y="294" width="960" height="66" fill="#4a3b2c" />
        </g>
      )}
      {backdrop === 'azure_tower' && (
        <g>
          <rect width="960" height="360" fill="#d5e2eb" />
          <ellipse cx="260" cy="110" rx="180" ry="54" fill="#b8cad8" opacity="0.72" />
          <ellipse cx="670" cy="90" rx="220" ry="62" fill="#b8cad8" opacity="0.65" />
          <path d="M180 60 L152 142 M310 40 L282 122 M540 52 L512 134 M740 72 L712 154" stroke="#6f93ad" stroke-width="3" stroke-linecap="round" opacity="0.58" />
          <path d="M0 286 L960 286 L960 360 L0 360 Z" fill="#90aebe" />
          <rect x="64" y="0" width="22" height="360" fill="#5e6b73" opacity="0.45" />
          <rect x="874" y="0" width="22" height="360" fill="#5e6b73" opacity="0.45" />
        </g>
      )}
      {backdrop === 'amber_teahouse' && (
        <g>
          <rect width="960" height="360" fill="#efe1be" />
          <path d="M80 286 Q240 202 400 286" fill="none" stroke="#9e7a4c" stroke-width="14" opacity="0.48" />
          <circle cx="195" cy="96" r="34" fill="#e7a552" stroke="#6e4b2b" stroke-width="2.5" />
          <circle cx="765" cy="96" r="34" fill="#e7a552" stroke="#6e4b2b" stroke-width="2.5" />
          <rect x="0" y="280" width="960" height="80" fill="#c9a571" />
          <rect x="650" y="42" width="210" height="238" fill="none" stroke="#85623d" stroke-width="6" opacity="0.42" />
          <path d="M720 42 L720 280 M790 42 L790 280 M650 120 L860 120 M650 198 L860 198" stroke="#85623d" stroke-width="3" opacity="0.32" />
        </g>
      )}
    </svg>
      {imgState !== 'error' && (
        <img
          src={artworkUrl}
          alt=""
          class={`interlude-backdrop-img ${imgState === 'loaded' ? 'is-loaded' : ''}`}
          data-testid={`interlude-backdrop-img-${backdrop}`}
          loading="eager"
          decoding="async"
          onLoad={() => setImgState('loaded')}
          onError={() => setImgState('error')}
        />
      )}
      <div class="interlude-backdrop-vignette" aria-hidden="true" />
    </div>
  );
}

function InterludePropArtwork({ propId }: { readonly propId: InterludePropId }) {
  switch (propId) {
    case 'old_silicon_strip':
      return (
        <svg class="interlude-prop-svg" viewBox="0 0 180 110" aria-hidden="true">
          <rect x="18" y="26" width="144" height="58" rx="6" fill="#465156" stroke="#2c2520" stroke-width="3" />
          <path d="M36 42 L86 42 L98 54 L144 54 M36 68 L72 68 L84 56 M112 38 L142 38" fill="none" stroke="#e4b756" stroke-width="3" stroke-linecap="round" />
          <circle cx="52" cy="54" r="6" fill="#c98541" stroke="#f7e3a6" stroke-width="2" />
          <polygon points="130,26 162,26 162,56 146,44" fill="#2c2520" opacity="0.45" />
        </svg>
      );
    case 'cinder_letter':
      return (
        <svg class="interlude-prop-svg" viewBox="0 0 180 110" aria-hidden="true">
          <rect x="20" y="18" width="140" height="76" rx="5" fill="#423741" stroke="#2c2520" stroke-width="3" />
          <polyline points="20,18 90,62 160,18" fill="none" stroke="#d8b572" stroke-width="2.5" />
          <circle cx="90" cy="58" r="14" fill="#a83931" stroke="#f2dec4" stroke-width="2" />
          <rect x="82" y="51" width="16" height="9" rx="1.5" fill="#f7e9d2" />
          <rect x="78" y="59" width="24" height="3" rx="1.5" fill="#f7e9d2" />
        </svg>
      );
    case 'seven_ious':
      return (
        <svg class="interlude-prop-svg" viewBox="0 0 180 110" aria-hidden="true">
          <g transform="rotate(-7 88 55)">
            <rect x="24" y="22" width="112" height="66" rx="4" fill="#f6eedc" stroke="#6b543c" stroke-width="2.5" />
          </g>
          <g transform="rotate(4 94 55)">
            <rect x="38" y="20" width="112" height="66" rx="4" fill="#fcf7ea" stroke="#4d3b2b" stroke-width="2.5" />
            <line x1="54" y1="40" x2="128" y2="40" stroke="#7d6449" stroke-width="3" />
            <line x1="54" y1="54" x2="112" y2="54" stroke="#7d6449" stroke-width="2.5" />
            <circle cx="122" cy="64" r="11" fill="none" stroke="#c3483b" stroke-width="2.5" />
          </g>
          <rect x="128" y="64" width="26" height="26" rx="5" fill="#faf4e8" stroke="#3a2a1e" stroke-width="2.5" />
          <circle cx="141" cy="77" r="3" fill="#c3483b" />
        </svg>
      );
    case 'purple_scarf':
      return (
        <svg class="interlude-prop-svg" viewBox="0 0 180 110" aria-hidden="true">
          <path d="M30 42 C52 24, 128 24, 146 46 C158 60, 128 74, 88 68 C58 64, 38 78, 36 94" fill="none" stroke="#79518c" stroke-width="20" stroke-linecap="round" />
          <path d="M108 58 L138 94" fill="none" stroke="#9368a8" stroke-width="18" stroke-linecap="round" />
          <rect x="46" y="26" width="38" height="22" rx="3" fill="#f5e9cf" stroke="#5b4632" stroke-width="2" transform="rotate(-10 65 37)" />
          <circle cx="53" cy="36" r="2.5" fill="#c3483b" />
        </svg>
      );
    case 'old_hangar_key':
      return (
        <svg class="interlude-prop-svg" viewBox="0 0 180 110" aria-hidden="true">
          <path d="M54 56 C30 46, 26 24, 48 22 C66 20, 66 44, 54 56 Z" fill="#f2ead9" stroke="#6b5640" stroke-width="2.5" />
          <circle cx="62" cy="56" r="19" fill="none" stroke="#cfa14a" stroke-width="7" />
          <circle cx="62" cy="56" r="19" fill="none" stroke="#5d4222" stroke-width="2" />
          <rect x="80" y="52" width="68" height="9" rx="3" fill="#cfa14a" stroke="#5d4222" stroke-width="2" />
          <rect x="122" y="61" width="8" height="12" fill="#cfa14a" stroke="#5d4222" stroke-width="2" />
          <rect x="136" y="61" width="8" height="16" fill="#cfa14a" stroke="#5d4222" stroke-width="2" />
        </svg>
      );
  }
}

export function InterludeModal(props: InterludeModalProps) {
  const locale = useLocale();
  const narrativePack = useNarrativePack(locale);
  const isEn = locale === 'en-US';
  const spec = localizeInterludeSpec(props.spec, locale, narrativePack) ?? props.spec;
  const [cursor, setCursor] = useState<InterludeCursor>(() => createInitialInterludeCursor());
  const [backlogOpen, setBacklogOpen] = useState(false);

  useEffect(() => {
    setCursor(createInitialInterludeCursor());
    setBacklogOpen(false);
  }, [spec.id]);

  const content = resolveCurrentInterludeContent(spec, cursor);
  const fullText = content?.text ?? '';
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
    if (!ctrl) return;
    if (!content) {
      ctrl.stop();
      return;
    }
    if (instant || fullText.length === 0) {
      ctrl.completeReveal(fullText.length, setRevealedChars);
      return () => ctrl.stop();
    }
    ctrl.start(fullText.length, setRevealedChars, TYPEWRITER_CHAR_MS);
    return () => ctrl.stop();
  }, [spec.id, cursor.beatIndex, cursor.replyIndex, cursor.choicesByBeat[cursor.beatIndex], fullText, instant, Boolean(content)]);

  useEffect(() => {
    if (typeof Image === 'undefined') return;
    const nextRes = stepInterludeCursor(spec, cursor, 'advance');
    if (!nextRes.nextCursor) return;
    const nextContent = resolveCurrentInterludeContent(spec, nextRes.nextCursor);
    if (nextContent?.kind !== 'line') return;
    const nextUrl = resolveCoPortraitUrl(
      nextContent.line.speakerCo,
      nextContent.line.expression ?? 'default'
    );
    if (nextUrl) {
      const img = new Image();
      img.decoding = 'async';
      img.src = nextUrl;
    }
  }, [spec, cursor]);

  const isRevealed = instant || revealedChars >= fullText.length;

  const revealAllText = (): void => {
    if (typewriterRef.current) {
      typewriterRef.current.completeReveal(fullText.length, setRevealedChars);
    } else {
      setRevealedChars(fullText.length);
    }
  };

  const handleAdvance = (): void => {
    if (!content) {
      props.onFinish();
      return;
    }
    if (!isRevealed) {
      revealAllText();
      return;
    }
    if (content.isChoiceLocked) {
      return;
    }
    const step = stepTheaterAdvance(isRevealed, content.isLastStep ? 0 : 0, content.isLastStep ? 1 : 2);
    if (step === 'reveal') {
      revealAllText();
      return;
    }
    const res = stepInterludeCursor(spec, cursor, 'advance');
    if (!res.nextCursor) {
      props.onPlayCue?.('paper_flap');
      props.onFinish();
      return;
    }
    props.onPlayCue?.('ui_tap');
    setCursor(res.nextCursor);
  };

  const handlePickOption = (optionId: string): void => {
    const res = stepInterludeCursor(spec, cursor, { selectOptionId: optionId });
    if (res.chosenOptionId) {
      props.onPlayCue?.('ui_stamp');
      props.onChoice?.(spec.id, res.chosenOptionId);
    }
    if (!res.nextCursor) {
      props.onFinish();
      return;
    }
    setCursor(res.nextCursor);
  };

  const advanceRef = useRef(handleAdvance);
  advanceRef.current = handleAdvance;
  const skipRef = useRef(props.onSkip);
  skipRef.current = props.onSkip;

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key === 'Escape') {
        ev.preventDefault();
        skipRef.current();
        return;
      }
      if (backlogOpen || content?.isChoiceLocked) return;
      if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
        const target = ev.target as HTMLElement | null;
        if (target?.closest('button, [role="button"]')) return;
        ev.preventDefault();
        advanceRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [backlogOpen, Boolean(content?.isChoiceLocked)]);

  if (!content) {
    return null;
  }

  const lineSpeaker = content.kind === 'line' ? CO_DEFS[content.line.speakerCo as CoId] : null;
  const lineSpeakerLoc = lineSpeaker ? localizeCoInfo(lineSpeaker.id, locale) : null;
  const activeSide = content.kind === 'line' ? content.line.side : null;
  const cardFaction: FactionId = lineSpeaker?.faction ?? 'crimson';
  const visibleText = isRevealed ? fullText : fullText.slice(0, revealedChars);
  const backlogItems = backlogOpen ? collectInterludeBacklog(spec, cursor) : [];
  const nextLabel = content.isLastStep
    ? props.exitLabel ??
      (spec.id === 'interlude_epilogue'
        ? isEn
          ? 'Close Journal'
          : '合上手记'
        : isEn
          ? 'To Briefing'
          : '进入备战')
    : isEn
      ? 'Next'
      : '继续';

  return (
    <div class="interlude-backdrop" data-testid="interlude-modal">
      <div class={`interlude-stage-card journal-casefile faction-border-${cardFaction}`}>
        <header class="interlude-head">
          <div class="interlude-head-left">
            <span class="badge interlude-badge">
              {isEn ? `Interlude · ${spec.title}` : `幕间手记 · ${spec.title}`}
            </span>
            <span class="interlude-meta-chip">{spec.locationLabel}</span>
            <span class="interlude-meta-chip is-time">{spec.timeLabel}</span>
            <span class="story-step-count" data-testid="interlude-step-count">
              {cursor.beatIndex + 1}/{spec.beats.length}
            </span>
          </div>
          <div class="interlude-head-actions">
            <button
              type="button"
              class={`touch-btn story-head-btn ${backlogOpen ? 'is-active' : ''}`}
              data-testid="interlude-backlog-btn"
              aria-expanded={backlogOpen}
              onClick={() => setBacklogOpen((prev) => !prev)}
            >
              {isEn ? '📜 Log' : '📜 记录'}
            </button>
            <button
              type="button"
              class="touch-btn story-skip-btn"
              data-testid="interlude-skip-btn"
              onClick={props.onSkip}
            >
              {isEn ? 'Skip' : '跳过'}
            </button>
          </div>
        </header>

        <div class="interlude-canvas-stage">
          <div class="interlude-backdrop-layer">
            <InterludeBackdropLayer backdrop={spec.backdrop} />
            <div class="interlude-center-fold" aria-hidden="true" />
          </div>

          <div class="interlude-stage-main">
            {content.kind === 'line' && (
              <div class="interlude-portrait-stage">
                <div class="story-stage-side is-left">
                  {activeSide === 'left' && (
                    <TheaterPortrait
                      coId={content.line.speakerCo}
                      expression={content.line.expression}
                      mood={content.line.mood}
                      variant="papercut"
                    />
                  )}
                </div>
                <div class="story-stage-side is-right">
                  {activeSide === 'right' && (
                    <TheaterPortrait
                      coId={content.line.speakerCo}
                      expression={content.line.expression}
                      mood={content.line.mood}
                      variant="papercut"
                    />
                  )}
                </div>
              </div>
            )}

            {content.kind === 'narration' && (
              <div class="interlude-narration-wrap">
                <div class="interlude-narration-card" onClick={handleAdvance}>
                  <span class="interlude-card-tape" aria-hidden="true" />
                  <span class="interlude-narration-tag">{isEn ? 'Field Note' : '折页随笔'}</span>
                  <p class="interlude-narration-text" data-testid="interlude-text">
                    {visibleText}
                  </p>
                </div>
              </div>
            )}

            {content.kind === 'prop' && (
              <div class="interlude-prop-wrap">
                <div
                  class="interlude-prop-card"
                  data-testid="interlude-prop-card"
                  onClick={handleAdvance}
                >
                  <span class="interlude-card-tape" aria-hidden="true" />
                  <strong class="interlude-prop-title">
                    {isEn
                      ? `Exhibit · ${getPropTitle(content.propId, locale)}`
                      : `物证特写 · ${getPropTitle(content.propId, locale)}`}
                  </strong>
                  <div class="interlude-prop-art">
                    <InterludePropArtwork propId={content.propId} />
                  </div>
                  <p class="interlude-prop-caption" data-testid="interlude-text">
                    {visibleText}
                  </p>
                </div>
              </div>
            )}

            {content.kind === 'choice' && (
              <div class="interlude-choice-wrap">
                <div class="interlude-choice-card">
                  <span class="interlude-narration-tag">
                    {isEn ? 'Staff Choice' : '参谋选择'}
                  </span>
                  <p class="interlude-choice-prompt" data-testid="interlude-text">
                    {visibleText}
                  </p>
                  <div class="interlude-choice-options">
                    {content.options.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        class="touch-btn interlude-choice-btn"
                        data-testid={`interlude-choice-${opt.id}`}
                        onClick={() => handlePickOption(opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {backlogOpen && (
          <div class="story-backlog-drawer interlude-backlog-drawer" data-testid="interlude-backlog-drawer">
            <div class="story-backlog-header">
              <strong>{isEn ? 'Interlude Log' : '幕间手记回看'}</strong>
              <span>{isEn ? `${backlogItems.length} entries` : `已翻阅 ${backlogItems.length} 条`}</span>
            </div>
            <div class="story-backlog-list">
              {backlogItems.map((item) => (
                <div key={item.id} class="story-backlog-entry">
                  <div class="story-backlog-meta">
                    <span class="story-backlog-step">#{item.stepNumber}</span>
                    <span
                      class={`story-backlog-speaker ${item.faction ? `faction-ink-${item.faction}` : ''}`}
                    >
                      {item.speakerName}
                    </span>
                  </div>
                  <p class="story-backlog-text">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {content.kind === 'line' && lineSpeaker && lineSpeakerLoc && (
          <div class="story-dialogue-box interlude-dialogue-box" onClick={handleAdvance}>
            <div class="story-speaker-line">
              <span class={`story-speaker-name faction-ink-${lineSpeaker.faction}`}>
                {lineSpeakerLoc.name}
              </span>
              <span class="story-speaker-role">· {lineSpeakerLoc.title}</span>
            </div>
            <p class="story-dialogue-text" data-testid="interlude-text">
              {visibleText}
            </p>
          </div>
        )}

        <footer class="interlude-footer">
          <span class="interlude-footer-tip">
            {content.isChoiceLocked
              ? isEn
                ? 'Choose a reply to continue'
                : '请择一回应以继续'
              : isEn
                ? 'Click dialogue / Enter / Space to continue'
                : '点击对白框 / Enter / 空格继续'}
          </span>
          <button
            type="button"
            class="touch-btn is-active story-next-btn"
            data-testid="interlude-next-btn"
            disabled={content.isChoiceLocked}
            onClick={handleAdvance}
          >
            {nextLabel}
          </button>
        </footer>
      </div>
    </div>
  );
}

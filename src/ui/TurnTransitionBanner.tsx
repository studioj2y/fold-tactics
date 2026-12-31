import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { CoId, FactionId } from '../core/types';
import { AVAILABLE_CO_PORTRAITS } from '../generated/paperManifest';
import { useLocale } from '../i18n';
import { runTurnBannerTimeline } from './animeMotion';
import { FactionEmblem } from './FactionEmblem';

export interface TurnBannerPayload {
  readonly id: number;
  readonly kind?: 'match_start' | 'turn_start';
  readonly day: number;
  readonly faction: FactionId;
  readonly factionName: string;
  readonly missionTitle?: string;
  readonly primaryCo: CoId;
  readonly coName: string;
  readonly isAi: boolean;
  readonly isTagExtraTurn: boolean;
  readonly durationMs: number;
}

export interface TurnTransitionBannerProps {
  readonly banner: TurnBannerPayload;
  readonly onDismiss?: () => void;
}

/**
 * 全屏纸艺折页横幅（开局打响 & 回合转换专用）：
 * 配合 3D 镜头先拉远全局、横幅展开停顿、随后重新聚焦行动单位。
 */
export function TurnTransitionBanner(props: TurnTransitionBannerProps) {
  const { banner } = props;
  const isEn = useLocale() === 'en-US';
  const rootRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const handle = runTurnBannerTimeline(rootRef.current);
    return () => handle.cancel();
  }, [banner.id]);
  const hasPortrait = AVAILABLE_CO_PORTRAITS.includes(banner.primaryCo);
  const isMatchStart = banner.kind === 'match_start';
  const eyebrowText = isMatchStart
    ? isEn
      ? 'BATTLE START'
      : '作战打响'
    : isEn
      ? `DAY ${banner.day} · ${banner.isAi ? 'ENEMY PHASE' : 'PLAYER PHASE'}`
      : `第 ${banner.day} 回合 · ${banner.isAi ? '敌军行动' : '我军行动'}`;
  const headlineText = isMatchStart
    ? banner.missionTitle || (isEn ? 'Deploy Forces!' : '全军出击！')
    : isEn
      ? `${banner.factionName} Turn`
      : `${banner.factionName} 行动`;

  return (
    <div
      key={banner.id}
      ref={rootRef}
      class={`turn-transition-wrap is-fullscreen-cinematic faction-${banner.faction}${
        isMatchStart ? ' is-match-start' : ''
      }`}
      style={{ '--turn-banner-ms': `${banner.durationMs}ms` } as JSX.CSSProperties}
      data-testid="turn-toast"
      data-turn-banner="true"
      data-banner-kind={banner.kind ?? 'turn_start'}
      role="button"
      tabIndex={0}
      aria-live="polite"
      onClick={props.onDismiss}
    >
      <div class={`turn-fullscreen-ribbon faction-bg-${banner.faction}`} aria-hidden="true" />
      <div class={`turn-transition-card faction-border-${banner.faction}`}>
        <span class={`turn-wing is-left faction-bg-${banner.faction}`} aria-hidden="true" />
        <div class="turn-card-main">
          <div class={`turn-co-medallion faction-border-${banner.faction}`}>
            {hasPortrait ? (
              <img
                src={`/assets/portraits/${banner.primaryCo}.webp`}
                alt=""
                class="turn-co-portrait"
                decoding="async"
              />
            ) : (
              <span class={`turn-co-monogram faction-bg-${banner.faction}`}>
                {banner.coName.slice(0, 1)}
              </span>
            )}
          </div>
          <div class="turn-copy">
            <div class="turn-eyebrow">
              <span class={`badge faction-bg-${banner.faction}`}>
                <FactionEmblem faction={banner.faction} className="badge-emblem-icon" />
                {eyebrowText}
              </span>
              {banner.isTagExtraTurn && (
                <span class="turn-phase-tag is-tag">{isEn ? 'Dual Tag' : '双重轰鸣'}</span>
              )}
            </div>
            <div class="turn-headline-row">
              <strong class="turn-headline">{headlineText}</strong>
              <span class="turn-subline">
                {isMatchStart
                  ? `${banner.factionName} · ${banner.coName}`
                  : banner.coName}
              </span>
            </div>
            <svg
              class="turn-ink-flourish-svg"
              viewBox="0 0 280 10"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                class="turn-ink-flourish-path"
                d="M 2 5 Q 140 1.5 278 5"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
              />
            </svg>
          </div>
        </div>
        <span class={`turn-wing is-right faction-bg-${banner.faction}`} aria-hidden="true" />
      </div>
    </div>
  );
}

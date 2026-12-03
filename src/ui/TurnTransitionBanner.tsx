import type { JSX } from 'preact';
import type { CoId, FactionId } from '../core/types';
import { AVAILABLE_CO_PORTRAITS } from '../generated/paperManifest';

export interface TurnBannerPayload {
  readonly id: number;
  readonly day: number;
  readonly faction: FactionId;
  readonly factionName: string;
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
 * 回合切换纸艺折页条幅（暂停游戏交接期间可点击任意处或按 Enter/Space 跳过）：
 * 展示第 X 回合（Day X）与当前行动势力 + 主将立绘徽章 + 暂停读秒条。
 */
export function TurnTransitionBanner(props: TurnTransitionBannerProps) {
  const { banner } = props;
  const hasPortrait = AVAILABLE_CO_PORTRAITS.includes(banner.primaryCo);
  const phaseLabel = banner.isTagExtraTurn
    ? '双重轰鸣 · 额外回合'
    : banner.isAi
      ? '敌方行动阶段'
      : '我方行动阶段';

  return (
    <div
      key={banner.id}
      class={`turn-transition-wrap faction-${banner.faction}`}
      style={{ '--turn-banner-ms': `${banner.durationMs}ms` } as JSX.CSSProperties}
      data-testid="turn-toast"
      data-turn-banner="true"
      role="button"
      tabIndex={0}
      aria-live="polite"
      onClick={props.onDismiss}
    >
      <div class={`turn-transition-card faction-border-${banner.faction}`}>
        <span class={`turn-wing is-left faction-bg-${banner.faction}`} aria-hidden="true" />
        <div class="turn-card-main">
          <div class={`turn-co-medallion faction-border-${banner.faction}`}>
            {hasPortrait ? (
              <img
                src={`/assets/portraits/${banner.primaryCo}.webp`}
                alt=""
                class="turn-co-portrait"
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
                DAY {banner.day} · 第 {banner.day} 回合
              </span>
              <span class={`turn-phase-tag ${banner.isTagExtraTurn ? 'is-tag' : ''}`}>
                {phaseLabel}
              </span>
            </div>
            <div class="turn-headline-row">
              <strong class="turn-headline">{banner.factionName} 行动</strong>
              <span class="turn-subline">主将：{banner.coName}</span>
            </div>
          </div>
          <span class={`turn-seal faction-border-${banner.faction}`} aria-hidden="true">
            作战
          </span>
        </div>
        <div class="turn-pause-footer">
          <span class="turn-pause-hint">回合交接暂停 · 点击任意处继续</span>
          <span class="turn-pause-bar" aria-hidden="true">
            <i class={`turn-pause-bar-fill faction-bg-${banner.faction}`} />
          </span>
        </div>
        <span class={`turn-wing is-right faction-bg-${banner.faction}`} aria-hidden="true" />
      </div>
    </div>
  );
}

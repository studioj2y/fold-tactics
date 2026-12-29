import type { JSX } from 'preact';
import type { CoId, FactionId } from '../core/types';
import { AVAILABLE_CO_PORTRAITS } from '../generated/paperManifest';
import { useLocale } from '../i18n';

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
 * 精炼回合切换纸艺折页横幅（短暂暂停游戏，点击任意处或按 Enter/Space 可提前恢复）：
 * 展示第 X 回合、当前行动势力、主将名与立绘徽章。
 */
export function TurnTransitionBanner(props: TurnTransitionBannerProps) {
  const { banner } = props;
  const isEn = useLocale() === 'en-US';
  const hasPortrait = AVAILABLE_CO_PORTRAITS.includes(banner.primaryCo);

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
                {isEn ? `Day ${banner.day}` : `第 ${banner.day} 回合`}
              </span>
              {banner.isTagExtraTurn && (
                <span class="turn-phase-tag is-tag">{isEn ? 'Dual Tag' : '双重轰鸣'}</span>
              )}
            </div>
            <div class="turn-headline-row">
              <strong class="turn-headline">
                {isEn ? `${banner.factionName} Turn` : `${banner.factionName} 行动`}
              </strong>
              <span class="turn-subline">{banner.coName}</span>
            </div>
          </div>
        </div>
        <span class={`turn-wing is-right faction-bg-${banner.faction}`} aria-hidden="true" />
      </div>
    </div>
  );
}

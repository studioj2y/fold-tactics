import { PAPER_PALETTE } from '../render/palette';

export type StampIconKind =
  | 'attack'
  | 'capture'
  | 'join'
  | 'load'
  | 'drop'
  | 'supply'
  | 'wait'
  | 'cancel'
  | 'settings'
  | 'skull'
  | 'star'
  | 'star_empty'
  | 'warn'
  | 'lock'
  | 'rotate_left'
  | 'rotate_right'
  | 'recenter';

export interface StampIconProps {
  readonly kind: StampIconKind;
  readonly className?: string;
}

/**
 * 24x24 双色橡胶印章矢量图标（暖墨 #3A2A1E + 朱砂印泥红 #B8342A / 纸色点缀），全 HUD 零 Emoji。
 */
export function StampIcon({ kind, className }: StampIconProps) {
  const cls = className ? `stamp-svg ${className}` : 'stamp-svg';

  switch (kind) {
    case 'attack':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8" />
          <path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          <circle cx="12" cy="12" r="2.2" fill={PAPER_PALETTE.stampRed} />
        </svg>
      );
    case 'capture':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 21V4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
          <path d="M6.5 4.5L19 8.5L6.5 13Z" fill={PAPER_PALETTE.stampRed} stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M4 21h6" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      );
    case 'join':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="2 1.5" />
          <path d="M12 7.5v9M7.5 12h9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
        </svg>
      );
    case 'load':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="11" width="14" height="8.5" rx="1.5" fill={PAPER_PALETTE.kraft} stroke="currentColor" stroke-width="1.8" />
          <path d="M12 3.5v9M9 9.5L12 13l3-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      );
    case 'drop':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="13" width="14" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8" />
          <path d="M12 13.5v-9M9 7.5L12 4l3 3.5" fill="none" stroke={PAPER_PALETTE.stampRed} stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      );
    case 'supply':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 7.5L9 5h7a2 2 0 0 1 2 2v12H6V7.5Z" fill={PAPER_PALETTE.stickyYellow} stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
          <path d="M9.5 10.5l5 5M14.5 10.5l-5 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
          <path d="M10.5 3.5h3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      );
    case 'wait':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8" />
          <path d="M7.8 12.2l2.9 3 5.7-6" fill="none" stroke={PAPER_PALETTE.washiReach} stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      );
    case 'cancel':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 7l10 10M17 7L7 17" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
        </svg>
      );
    case 'settings':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="3.4" fill="none" stroke="currentColor" stroke-width="1.9" />
          <path
            d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M18.4 5.6l-1.7 1.7M7.3 16.7l-1.7 1.7"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          />
        </svg>
      );
    case 'skull':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6.5 11.5a5.5 5.5 0 1 1 11 0c0 2-1 3.3-2 4.1V18h-7v-2.4c-1-.8-2-2.1-2-4.1Z" fill={PAPER_PALETTE.stampRed} stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          <circle cx="9.8" cy="11.5" r="1.1" fill={PAPER_PALETTE.ivory} />
          <circle cx="14.2" cy="11.5" r="1.1" fill={PAPER_PALETTE.ivory} />
          <path d="M10.5 18v-2M13.5 18v-2" stroke="currentColor" stroke-width="1.5" />
        </svg>
      );
    case 'star':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 3.2l2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.8Z"
            fill={PAPER_PALETTE.kraft}
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linejoin="round"
          />
        </svg>
      );
    case 'star_empty':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 3.2l2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.8Z"
            fill="none"
            stroke="currentColor"
            stroke-opacity="0.45"
            stroke-width="1.6"
            stroke-linejoin="round"
          />
        </svg>
      );
    case 'warn':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3.5L21 19.5H3Z" fill={PAPER_PALETTE.stickyYellow} stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
          <path d="M12 9.5v4.5" stroke={PAPER_PALETTE.stampRed} stroke-width="2.2" stroke-linecap="round" />
          <circle cx="12" cy="16.8" r="1.1" fill={PAPER_PALETTE.stampRed} />
        </svg>
      );
    case 'lock':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M7.5 11V8.2a4.5 4.5 0 0 1 9 0V11"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          />
          <rect
            x="5.5"
            y="11"
            width="13"
            height="9.5"
            rx="2"
            fill={PAPER_PALETTE.kraft}
            stroke="currentColor"
            stroke-width="1.8"
          />
          <circle cx="12" cy="15.7" r="1.35" fill="currentColor" />
        </svg>
      );
    case 'rotate_left':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8.5 7.5H4.5V3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M5 7.2a8 8 0 1 1-1 6.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      );
    case 'rotate_right':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15.5 7.5h4V3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M19 7.2a8 8 0 1 0 1 6.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      );
    case 'recenter':
      return (
        <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="12" cy="12" r="2.2" fill={PAPER_PALETTE.stampRed} />
        </svg>
      );
  }
}

import { localizeAchievement, type AchievementId } from '../core/achievements';
import { useLocale } from '../i18n';
import { StampIcon } from './StampIcons';

export interface AchievementToastProps {
  readonly achievementId: AchievementId;
  readonly onDismiss: () => void;
}

/**
 * 右下角橡胶印章成就解锁轻提示（非阻塞，点击可立即收起）。
 */
export function AchievementToast({ achievementId, onDismiss }: AchievementToastProps) {
  const locale = useLocale();
  const isEn = locale === 'en-US';
  const loc = localizeAchievement(achievementId, locale);

  return (
    <button
      type="button"
      class={`achievement-toast tone-${loc.sealTone}`}
      data-testid="achievement-toast"
      onClick={onDismiss}
    >
      <span class={`achievement-toast-seal tone-${loc.sealTone}`}>
        <StampIcon kind="star" />
      </span>
      <span class="achievement-toast-body">
        <span class="achievement-toast-eyebrow">
          {isEn ? 'STAMP ACHIEVEMENT UNLOCKED' : '橡胶印章成就解锁'}
        </span>
        <strong>{loc.title}</strong>
        <small>{loc.desc}</small>
      </span>
    </button>
  );
}

import { useEffect, useState } from 'preact/hooks';
import type { BattleRadioQuip, BossPartId, CoId } from '../core/types';
import { CO_DEFS } from '../data/cos';
import { localizeCoInfo, useLocale } from '../i18n';
import { PAPER_PALETTE } from '../render/palette';
import { resolveCoPortraitUrl } from './portraitResolver';

export interface BattleRadioToastProps {
  readonly quip: BattleRadioQuip | null;
  readonly onDismiss: () => void;
}

/**
 * 从关卡战地语音清单中按触发类型与目标匹配最贴切的短气泡；未命中返回 null。
 */
export function pickBattleRadioQuip(
  quips: readonly BattleRadioQuip[] | undefined,
  trigger: BattleRadioQuip['trigger'],
  speakerCo?: CoId,
  targetPartId?: BossPartId,
  day?: number
): BattleRadioQuip | null {
  if (!quips || quips.length === 0) {
    return null;
  }

  const byTrigger = quips.filter((q) => q.trigger === trigger);
  if (byTrigger.length === 0) {
    return null;
  }

  if (trigger === 'turn_start') {
    if (day !== undefined) {
      return byTrigger.find((q) => q.day === day) ?? null;
    }
    return byTrigger[0] ?? null;
  }

  if (trigger === 'seam_breached') {
    return byTrigger[0] ?? null;
  }

  if (trigger === 'co_deploy') {
    if (speakerCo !== undefined) {
      return byTrigger.find((q) => q.speakerCo === speakerCo) ?? null;
    }
    return byTrigger[0] ?? null;
  }

  if (trigger === 'boss_part_down') {
    if (targetPartId !== undefined) {
      const byPart = byTrigger.filter((q) => q.targetPartId === targetPartId);
      if (byPart.length === 0) {
        return null;
      }
      if (speakerCo !== undefined) {
        return byPart.find((q) => q.speakerCo === speakerCo) ?? byPart[0] ?? null;
      }
      return byPart[0] ?? null;
    }
    if (speakerCo !== undefined) {
      return byTrigger.find((q) => q.speakerCo === speakerCo) ?? byTrigger[0] ?? null;
    }
    return byTrigger[0] ?? null;
  }

  if (speakerCo !== undefined) {
    return byTrigger.find((q) => q.speakerCo === speakerCo) ?? byTrigger[0] ?? null;
  }
  return byTrigger[0] ?? null;
}

/**
 * 战地电台短气泡：右上角非阻塞纸艺电台卡片，展示 CO 表情立绘与单行战地快讯，点击可立即收起。
 */
export function BattleRadioToast({ quip, onDismiss }: BattleRadioToastProps) {
  const locale = useLocale();
  const [imgFailed, setImgFailed] = useState(false);
  const portraitUrl = quip
    ? resolveCoPortraitUrl(quip.speakerCo, quip.expression ?? 'default')
    : null;

  useEffect(() => {
    setImgFailed(false);
  }, [quip?.id, portraitUrl]);

  if (!quip) {
    return null;
  }

  const co = CO_DEFS[quip.speakerCo];
  const coLoc = localizeCoInfo(quip.speakerCo, locale);
  const ramp = PAPER_PALETTE.factions[co.faction];

  return (
    <div
      class={`battle-radio-toast faction-border-${co.faction}`}
      data-testid="battle-radio-toast"
      role="status"
      aria-live="polite"
      title={locale === 'en-US' ? 'Click to dismiss field radio' : '点击收起战地电台'}
      onClick={onDismiss}
    >
      <div class="battle-radio-portrait" style={{ backgroundColor: PAPER_PALETTE.deskWood }}>
        {portraitUrl && !imgFailed ? (
          <img
            src={portraitUrl}
            alt={coLoc.name}
            class="battle-radio-portrait-img"
            decoding="async"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <svg class="battle-radio-portrait-img" viewBox="0 0 72 72" aria-hidden="true">
            <rect width="72" height="72" fill={PAPER_PALETTE.deskWood} />
            <path d="M14 68 C16 44, 56 44, 58 68 Z" fill={ramp[1]} stroke={PAPER_PALETTE.ink} stroke-width="2" />
            <circle cx="36" cy="27" r="13" fill={PAPER_PALETTE.cream} stroke={PAPER_PALETTE.ink} stroke-width="2" />
          </svg>
        )}
      </div>
      <div class="battle-radio-copy">
        <div class="battle-radio-meta">
          <span class={`badge faction-bg-${co.faction}`}>RADIO</span>
          <strong class={`battle-radio-speaker faction-ink-${co.faction}`}>{coLoc.name}</strong>
        </div>
        <p class="battle-radio-text" data-testid="battle-radio-text">
          {quip.text}
        </p>
      </div>
    </div>
  );
}

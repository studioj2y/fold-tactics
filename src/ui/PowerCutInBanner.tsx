import { useEffect, useState } from 'preact/hooks';
import type { CoId, FactionId } from '../core/types';
import { CO_DEFS } from '../data/cos';
import { AVAILABLE_CO_PORTRAITS } from '../generated/paperManifest';
import { PAPER_PALETTE } from '../render/palette';

export interface CutInBannerPayload {
  readonly id: number;
  readonly kind: 'cop' | 'scop' | 'tag' | 'tag_relay';
  readonly primaryCo: CoId;
  readonly secondaryCo?: CoId | null;
  readonly powerName: string;
  readonly tagline: string;
  readonly tagSynergyName?: string;
  readonly tagSynergyBonusPct?: number;
  readonly sevenRoll?: number;
}

export interface PowerCutInBannerProps {
  readonly banner: CutInBannerPayload;
  readonly onDismiss: () => void;
}

function CutInVisualPortrait({ coId, faction }: { readonly coId: CoId; readonly faction: FactionId }) {
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [coId]);

  const ramp = PAPER_PALETTE.factions[faction];
  const hasPortrait = !imgFailed && AVAILABLE_CO_PORTRAITS.includes(coId);

  if (hasPortrait) {
    return (
      <img
        src={`/assets/portraits/${coId}.webp`}
        alt={CO_DEFS[coId].name}
        class="cutin-portrait-img"
        onError={() => setImgFailed(true)}
      />
    );
  }

  return (
    <svg class="cutin-gainax-svg" viewBox="0 0 220 140" aria-hidden="true">
      <rect width="220" height="140" fill={PAPER_PALETTE.deskWood} />
      <path d="M14 128 L206 16" stroke={ramp[2]} stroke-opacity="0.45" stroke-width="28" stroke-linecap="round" />
      <path d="M22 106 L192 26" stroke={ramp[1]} stroke-opacity="0.28" stroke-width="14" stroke-linecap="round" />
      {/* 象牙白模切卡纸立牌轮廓 + 暖棕投影 */}
      <g transform="translate(4,6)" opacity="0.22">
        <circle cx="110" cy="54" r="30" fill={PAPER_PALETTE.ink} />
        <path d="M54 138 C60 88, 160 88, 166 138 Z" fill={PAPER_PALETTE.ink} />
      </g>
      <circle cx="110" cy="54" r="30" fill={PAPER_PALETTE.ivory} />
      <path d="M52 138 C58 86, 162 86, 168 138 Z" fill={PAPER_PALETTE.ivory} />
      {/* 方案 C 圆润绘本水彩纸偶剪影 */}
      <path
        d="M59 134 C65 92, 155 92, 161 134 Z"
        fill={ramp[1]}
        stroke={PAPER_PALETTE.ink}
        stroke-width="3.5"
      />
      <circle cx="110" cy="54" r="23" fill={PAPER_PALETTE.cream} stroke={PAPER_PALETTE.ink} stroke-width="3.5" />
      <path
        d="M86 50 C90 32, 130 32, 134 50"
        fill={ramp[0]}
        stroke={PAPER_PALETTE.ink}
        stroke-width="3.5"
      />
    </svg>
  );
}

function renderSevenOutcomeText(kind: CutInBannerPayload['kind'], roll: number): string {
  if (kind === 'scop' || kind === 'tag' || kind === 'tag_relay') {
    if (roll === 1) return '轮盘：黄金雨 (+6,000G & +2 HP)';
    if (roll === 2) return '轮盘：全押冲锋 (+2 移 & +30% 攻)';
    return '轮盘：777 大满贯 (必满幸运 & +45% 攻)';
  }
  if (roll === 1) return '骰子 [1] · 破釜沉舟 (+20% 攻)';
  if (roll === 2 || roll === 3) return `骰子 [${roll}] · 疾行 (+1 移)`;
  if (roll === 4 || roll === 5) return `骰子 [${roll}] · 奖池 (+3,000G & +15% 攻)`;
  return '骰子 [6] · 大顺 (+1 HP & +1 移 & +25% 攻)';
}

/**
 * 热血动画风 Gainax 3:1 全屏斜切必杀 Cut-in 横幅（支持单人 COP/SCOP 与 Tag 双将对撞）。
 */
export function PowerCutInBanner({ banner, onDismiss }: PowerCutInBannerProps) {
  const priDef = CO_DEFS[banner.primaryCo];
  const secDef = banner.secondaryCo ? CO_DEFS[banner.secondaryCo] : null;
  const isTag = banner.kind === 'tag' || banner.kind === 'tag_relay';
  const kindLabel =
    banner.kind === 'tag'
      ? 'DUAL STRIKE · 双重轰鸣'
      : banner.kind === 'tag_relay'
        ? 'TAG RELAY · 二段接力'
        : banner.kind === 'scop'
          ? 'SCOP · 超必杀'
          : 'COP · 指挥官必杀';

  return (
    <div
      class={`cutin-backdrop ${isTag ? 'is-tag' : ''}`}
      data-testid="power-cutin-banner"
      role="button"
      tabIndex={0}
      aria-label="关闭必杀演出横幅"
      onClick={onDismiss}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
          onDismiss();
        }
      }}
    >
      <div class={`cutin-strip faction-border-${priDef.faction}`}>
        <div class={`cutin-visuals ${isTag && secDef ? 'is-dual' : ''}`}>
          <div class="cutin-panel">
            <CutInVisualPortrait coId={priDef.id} faction={priDef.faction} />
          </div>
          {isTag && secDef && (
            <div class="cutin-panel is-second">
              <CutInVisualPortrait coId={secDef.id} faction={secDef.faction} />
            </div>
          )}
        </div>
        <div class="cutin-copy">
          <div class="cutin-kicker-row">
            <span class={`badge faction-bg-${priDef.faction}`}>{kindLabel}</span>
            {banner.tagSynergyName && (
              <span class="cutin-synergy-chip">
                {banner.tagSynergyName} +{banner.tagSynergyBonusPct ?? 10}%
              </span>
            )}
          </div>
          <div class="cutin-co-line">
            <span>{priDef.name}</span>
            {isTag && secDef && <span class="cutin-cross">× {secDef.name}</span>}
          </div>
          <div class="cutin-power-name">{banner.powerName}</div>
          <div class="cutin-tagline">「{banner.tagline}」</div>
          {banner.sevenRoll !== undefined && (
            <div class="cutin-seven-chip" data-testid="cutin-seven-roll">
              <svg class="inline-stamp" viewBox="0 0 16 16" aria-hidden="true">
                <rect x="2" y="2" width="12" height="12" rx="2" fill={PAPER_PALETTE.ivory} stroke={PAPER_PALETTE.ink} stroke-width="1.6" />
                <circle cx="5.5" cy="5.5" r="1.2" fill={PAPER_PALETTE.stampRed} />
                <circle cx="10.5" cy="10.5" r="1.2" fill={PAPER_PALETTE.stampRed} />
                <circle cx="8" cy="8" r="1.2" fill={PAPER_PALETTE.stampRed} />
              </svg>
              <span>{renderSevenOutcomeText(banner.kind, banner.sevenRoll)}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

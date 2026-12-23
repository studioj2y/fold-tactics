import { useEffect, useState } from 'preact/hooks';
import type { CoId, FactionId } from '../core/types';
import { AVAILABLE_CO_PORTRAITS } from '../generated/paperManifest';
import { localizeCoInfo, useLocale } from '../i18n';
import { PAPER_PALETTE } from '../render/palette';

export interface CoPortraitSlotProps {
  readonly faction: FactionId;
  readonly coId?: CoId;
}

const DEFAULT_CO_BY_FACTION: Record<FactionId, CoId> = {
  crimson: 'blaze',
  azure: 'celine',
  amber: 'seven',
  verdant: 'hilda',
  soot: 'cinder'
};

/**
 * 拍立得档案卡 CO 立绘槽（方案 C · 模切白边日式绘本水彩剪纸立牌）：
 * - 若 `public/assets/portraits/<coId>.webp` 已通过 `paper:build` 注册于 manifest，则展示对应立绘；
 * - 未检测到图片时渲染 #E8DAC3 牛皮纸底 + 模切白边水彩剪纸占位，避免 404 报错。
 */
export function CoPortraitSlot({ faction, coId }: CoPortraitSlotProps) {
  const locale = useLocale();
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedCoId = coId ?? DEFAULT_CO_BY_FACTION[faction];
  useEffect(() => {
    setImgFailed(false);
  }, [resolvedCoId]);

  const coDef = localizeCoInfo(resolvedCoId, locale);
  const ramp = PAPER_PALETTE.factions[faction];
  const hasDeliverable = !imgFailed && AVAILABLE_CO_PORTRAITS.includes(resolvedCoId);

  return (
    <div class={`polaroid-slot faction-frame-${faction}`} title={`${coDef.name} · ${coDef.title}`}>
      <svg class="polaroid-clip" viewBox="0 0 24 28" aria-hidden="true">
        <path
          d="M8 24V8.5a4 4 0 0 1 8 0V21a2.4 2.4 0 0 1-4.8 0V10.5"
          fill="none"
          stroke={PAPER_PALETTE.ink}
          stroke-width="2.1"
          stroke-linecap="round"
        />
      </svg>
      <div class="polaroid-photo" style={{ backgroundColor: PAPER_PALETTE.deskWood }}>
        {hasDeliverable ? (
          <img
            src={`/assets/portraits/${resolvedCoId}.webp`}
            alt={coDef.name}
            class="polaroid-img"
            decoding="async"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <svg class="polaroid-gainax-svg" viewBox="0 0 72 72" aria-hidden="true">
            <rect width="72" height="72" fill={PAPER_PALETTE.deskWood} />
            {/* 淡水彩斜扫底痕 */}
            <path d="M6 62 L66 12" stroke={ramp[2]} stroke-opacity="0.45" stroke-width="14" stroke-linecap="round" />
            {/* 象牙白模切卡纸外框 + 暖墨棕柔和底影 */}
            <g transform="translate(2,3)" opacity="0.22">
              <circle cx="36" cy="27" r="15" fill={PAPER_PALETTE.ink} />
              <path d="M14 68 C16 45, 56 45, 58 68 Z" fill={PAPER_PALETTE.ink} />
            </g>
            <circle cx="36" cy="27" r="15.5" fill={PAPER_PALETTE.ivory} />
            <path d="M13 68 C15 43, 57 43, 59 68 Z" fill={PAPER_PALETTE.ivory} />
            {/* 圆润水彩剪纸人物剪影 */}
            <path d="M17 65 C19 46, 53 46, 55 65 Z" fill={ramp[1]} stroke={PAPER_PALETTE.ink} stroke-width="2" />
            <circle cx="36" cy="27" r="12" fill={PAPER_PALETTE.cream} stroke={PAPER_PALETTE.ink} stroke-width="2" />
            <path d="M24 25 C26 17, 46 17, 48 25" fill={ramp[0]} stroke={PAPER_PALETTE.ink} stroke-width="2" />
          </svg>
        )}
      </div>
      <div class="polaroid-caption">{coDef.name}</div>
    </div>
  );
}

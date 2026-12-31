import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { CoDef, CoId, CoPortraitVariant, FactionId } from '../core/types';
import { CO_DEFS } from '../data/cos';
import { AVAILABLE_CO_PORTRAIT_VARIANTS } from '../generated/paperManifest';
import { localizeCoInfo, useLocale, type LocaleId } from '../i18n';
import { hexToRgba, PAPER_PALETTE } from '../render/palette';
import { runPowerCutInTimeline } from './animeMotion';
import { resolveCoPortraitUrl } from './portraitResolver';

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

const EN_POWER_CRIES: Readonly<Record<CoId, { readonly cop: string; readonly scop: string }>> = {
  blaze: { cop: 'Full throttle—punch right through!', scop: 'Steel hearts never yield—charge!' },
  dolly: { cop: 'Brace the line—let the earth heave!', scop: 'Spin the drills—pierce the heavens!' },
  celine: { cop: 'Dive low and strike before they blink!', scop: 'Blue comet descending—clear the skies!' },
  noah: { cop: 'Winds obey—call the squall!', scop: 'Let the tempest sweep the board!' },
  claudia: { cop: 'Rush order approved—roll them out!', scop: 'Open the vault—outspend the storm!' },
  seven: { cop: 'Eyes on the dice—lucky break coming!', scop: 'Spin the wheel—jackpot or bust!' },
  hilda: { cop: 'Range locked—salvo out.', scop: 'Every barrel in chorus—fire.' },
  robin: { cop: 'Into the pines—strike unseen.', scop: 'Night of a hundred foxes begins.' },
  ariel: { cop: 'Coordinates verified—advance on cue.', scop: 'White feathers aloft—execute the plan!' },
  cinder: { cop: 'Cue the soot—curtain up!', scop: 'Behold my ashen grand finale!' },
  cog: { cop: 'Wrenches ready—patch them up!', scop: 'Overdrive engaged—full workshop pressure!' },
  zero: { cop: 'Target frequency locked.', scop: 'Absolute formula—zero variance.' }
};

/**
 * 解析必杀横幅的角色专属喊话：COP 取 `powerCry.cop`，SCOP/Tag/接力取 `powerCry.scop`，缺失时回退至日常 `tagline`。
 */
export function resolveCutInShout(
  coId: CoId,
  kind: CutInBannerPayload['kind'],
  defs: Readonly<Record<CoId, CoDef>> = CO_DEFS,
  locale: LocaleId = 'zh-CN'
): string {
  if (locale === 'en-US') {
    const en = EN_POWER_CRIES[coId];
    return kind === 'cop' ? en.cop : en.scop;
  }
  const def = defs[coId];
  if (kind === 'cop') {
    return def.powerCry?.cop ?? def.tagline;
  }
  return def.powerCry?.scop ?? def.tagline;
}

/**
 * 判断指定指挥官是否已在清单中注册了透明半身大招动作抠像（`_power.webp`）。
 */
export function hasPowerPortraitCutout(
  coId: CoId,
  manifestVariants: Readonly<Record<string, readonly CoPortraitVariant[]>> = AVAILABLE_CO_PORTRAIT_VARIANTS
): boolean {
  return Boolean(manifestVariants[coId]?.includes('power'));
}

function CutInVisualPortrait({
  coId,
  faction,
  side
}: {
  readonly coId: CoId;
  readonly faction: FactionId;
  readonly side: 'left' | 'right';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [coId]);

  const ramp = PAPER_PALETTE.factions[faction];
  const portraitUrl = imgFailed ? null : resolveCoPortraitUrl(coId, 'power');
  const isPowerCutout = portraitUrl !== null && hasPowerPortraitCutout(coId);

  if (portraitUrl) {
    return (
      <div
        class={`cutin-portrait-stage is-side-${side} ${isPowerCutout ? 'is-power-cutout' : 'is-framed-portrait'}`}
      >
        <img
          src={portraitUrl}
          alt={CO_DEFS[coId].name}
          class={`cutin-portrait-img ${isPowerCutout ? 'is-power-cutout' : 'is-framed-portrait'}`}
          loading="eager"
          decoding="sync"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }

  return (
    <div class={`cutin-portrait-stage is-side-${side} is-framed-portrait`}>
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
    </div>
  );
}

export function formatSevenPowerOutcome(
  kind: CutInBannerPayload['kind'],
  roll: number,
  locale: LocaleId = 'zh-CN'
): string {
  if (locale === 'en-US') {
    if (kind === 'scop' || kind === 'tag' || kind === 'tag_relay') {
      if (roll === 1) return 'Wheel: Golden Rain (+6,000G & +2 HP)';
      if (roll === 2) return 'Wheel: All-In Charge (+2 Move & +30% ATK)';
      return 'Wheel: 777 Jackpot (Max Luck & +45% ATK)';
    }
    if (roll === 1) return 'Die [1] · Burn the Boats (+20% ATK)';
    if (roll === 2 || roll === 3) return `Die [${roll}] · Swift Stride (+1 Move)`;
    if (roll === 4 || roll === 5) return `Die [${roll}] · Jackpot (+3,000G & +15% ATK)`;
    return 'Die [6] · Lucky Break (+1 HP, +1 Move, +25% ATK)';
  }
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
 * 全屏大魄力纸艺斜切必杀 Cut-in 舞台（支持单人 COP/SCOP 破框抠像演出与 Tag 双将左右对撞）。
 */
export function PowerCutInBanner({ banner, onDismiss }: PowerCutInBannerProps) {
  const locale = useLocale();
  const rootRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const handle = runPowerCutInTimeline(rootRef.current);
    return () => handle.cancel();
  }, [banner.id]);
  const priDef = CO_DEFS[banner.primaryCo];
  const secDef = banner.secondaryCo ? CO_DEFS[banner.secondaryCo] : null;
  const priLoc = localizeCoInfo(priDef.id, locale);
  const secLoc = secDef ? localizeCoInfo(secDef.id, locale) : null;
  const isTag = banner.kind === 'tag' || banner.kind === 'tag_relay';
  const hasDual = Boolean(isTag && secDef);
  const priHasPower = hasPowerPortraitCutout(priDef.id);
  const secHasPower = secDef ? hasPowerPortraitCutout(secDef.id) : false;
  const hasAnyPowerCutout = priHasPower || secHasPower;

  const priRamp = PAPER_PALETTE.factions[priDef.faction];
  const secRamp = secDef ? PAPER_PALETTE.factions[secDef.faction] : priRamp;

  const stageVars = {
    '--cutin-primary-dark': priRamp[0],
    '--cutin-primary-base': priRamp[1],
    '--cutin-primary-light': priRamp[2],
    '--cutin-primary-wash': hexToRgba(priRamp[1], 0.28),
    '--cutin-secondary-dark': secRamp[0],
    '--cutin-secondary-base': secRamp[1],
    '--cutin-secondary-light': secRamp[2],
    '--cutin-secondary-wash': hexToRgba(secRamp[1], 0.28)
  } as JSX.CSSProperties;

  const kindLabel =
    locale === 'en-US'
      ? banner.kind === 'tag'
        ? 'DUAL STRIKE'
        : banner.kind === 'tag_relay'
          ? 'TAG RELAY'
          : banner.kind === 'scop'
            ? 'SUPER CO POWER'
            : 'CO POWER'
      : banner.kind === 'tag'
        ? 'DUAL STRIKE · 双重轰鸣'
        : banner.kind === 'tag_relay'
          ? 'TAG RELAY · 二段接力'
          : banner.kind === 'scop'
            ? 'SCOP · 超必杀'
            : 'COP · 指挥官必杀';

  const shout = resolveCutInShout(priDef.id, banner.kind, CO_DEFS, locale);
  const displayPowerName =
    locale === 'en-US'
      ? banner.kind === 'cop'
        ? priLoc.copName
        : priLoc.scopName
      : banner.powerName;

  const renderCopyBlock = (extraClass: string) => (
    <div class={`cutin-copy ${extraClass}`}>
      <div class="cutin-kicker-row">
        <span class={`badge faction-bg-${priDef.faction}`}>{kindLabel}</span>
        {banner.tagSynergyName && (
          <span class="cutin-synergy-chip">
            {banner.tagSynergyName} +{banner.tagSynergyBonusPct ?? 10}%
          </span>
        )}
      </div>
      <div class="cutin-co-line">
        <span class={`faction-ink-${priDef.faction}`}>{priLoc.name}</span>
        {hasDual && secDef && secLoc ? (
          <>
            <span class="cutin-cross" aria-hidden="true">×</span>
            <span class={`faction-ink-${secDef.faction}`}>{secLoc.name}</span>
          </>
        ) : (
          <span class="cutin-co-sub">
            {locale === 'en-US' ? priLoc.title : `${priDef.title} · ${priDef.vehicleName}`}
          </span>
        )}
      </div>
      <div class="cutin-power-name">{displayPowerName}</div>
      <div class="cutin-tagline">{locale === 'en-US' ? `"${shout}"` : `「${shout}」`}</div>
      {banner.sevenRoll !== undefined && (
        <div class="cutin-seven-chip" data-testid="cutin-seven-roll">
          <svg class="inline-stamp" viewBox="0 0 16 16" aria-hidden="true">
            <rect
              x="2"
              y="2"
              width="12"
              height="12"
              rx="2"
              fill={PAPER_PALETTE.ivory}
              stroke={PAPER_PALETTE.ink}
              stroke-width="1.6"
            />
            <circle cx="5.5" cy="5.5" r="1.2" fill={PAPER_PALETTE.stampRed} />
            <circle cx="10.5" cy="10.5" r="1.2" fill={PAPER_PALETTE.stampRed} />
            <circle cx="8" cy="8" r="1.2" fill={PAPER_PALETTE.stampRed} />
          </svg>
          <span>{formatSevenPowerOutcome(banner.kind, banner.sevenRoll, locale)}</span>
        </div>
      )}
    </div>
  );

  return (
    <div
      ref={rootRef}
      class={`cutin-backdrop ${isTag ? 'is-tag' : ''} ${hasDual ? 'is-dual' : ''} ${hasAnyPowerCutout ? 'has-power-cutout' : ''}`}
      style={stageVars}
      data-testid="power-cutin-banner"
      role="button"
      tabIndex={0}
      aria-label={locale === 'en-US' ? 'Dismiss CO Power banner' : '关闭必杀演出横幅'}
      onClick={onDismiss}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
          e.preventDefault();
          onDismiss();
        }
      }}
    >
      {/* 全屏斜向折纸高速速度线 + 阵营水彩渲染层 */}
      <div class={`cutin-stage is-hero-stage ${hasDual ? 'is-dual' : ''}`} aria-hidden="true">
        <div class="cutin-speed-lines" />
        <div class="cutin-paper-ribbon-top" />
        <div class="cutin-paper-ribbon-bottom" />
      </div>

      {/* 中央横贯斜切色带 + 和纸贴片 + 破框半身像舞台 */}
      <div class={`cutin-strip faction-border-${priDef.faction} ${hasDual ? 'is-dual' : ''} ${hasAnyPowerCutout ? 'has-power-cutout' : ''}`}>
        <span class="cutin-washi-tape is-left" aria-hidden="true" />
        <span class="cutin-washi-tape is-right" aria-hidden="true" />
        <div class="cutin-band-backdrop" aria-hidden="true" />
        <svg
          class="cutin-ink-slash-svg"
          viewBox="0 0 1200 220"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            class="cutin-ink-slash-path"
            d="M 18 196 L 1182 26"
            fill="none"
            stroke="rgba(255, 248, 232, 0.72)"
            stroke-width="3.2"
            stroke-linecap="round"
          />
          <path
            class="cutin-ink-slash-path"
            d="M 70 206 L 1130 44"
            fill="none"
            stroke="rgba(58, 42, 30, 0.42)"
            stroke-width="2"
            stroke-linecap="round"
          />
        </svg>
        {hasDual && secDef ? (
          <div class="cutin-dual-layout">
            <div class={`cutin-panel is-primary ${priHasPower ? 'is-power-cutout' : 'is-framed-portrait'}`}>
              <CutInVisualPortrait coId={priDef.id} faction={priDef.faction} side="left" />
            </div>
            {renderCopyBlock('is-dual-center')}
            <div class={`cutin-panel is-second ${secHasPower ? 'is-power-cutout' : 'is-framed-portrait'}`}>
              <CutInVisualPortrait coId={secDef.id} faction={secDef.faction} side="right" />
            </div>
          </div>
        ) : (
          <div class="cutin-single-layout">
            <div class={`cutin-panel is-primary ${priHasPower ? 'is-power-cutout' : 'is-framed-portrait'}`}>
              <CutInVisualPortrait coId={priDef.id} faction={priDef.faction} side="left" />
            </div>
            {renderCopyBlock('is-single-copy')}
          </div>
        )}
      </div>
    </div>
  );
}

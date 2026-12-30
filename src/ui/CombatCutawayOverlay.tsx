import { useLayoutEffect, useState } from 'preact/hooks';
import { localizeTerrainName, localizeUnitName, t, useLocale } from '../i18n';
import type { CombatCutawayEvent, CombatCutawaySide } from './combatCutaway';
import { resolveCoCutoutPortraitUrl, resolveCoPortraitUrl } from './portraitResolver';

export interface CombatCutawayOverlayProps {
  readonly event: CombatCutawayEvent | null;
  readonly diveActive?: boolean;
  readonly onDismiss?: () => void;
}

function toDisplayPips(hp: number, maxHp: number): number {
  if (hp <= 0) return 0;
  if (maxHp === 100) {
    return Math.max(1, Math.ceil(hp / 10));
  }
  return Math.max(1, Math.round(hp));
}

function formatHpTransition(side: CombatCutawaySide, destroyedLabel: string): string {
  const before = toDisplayPips(side.hpBefore, side.maxHp);
  const after = toDisplayPips(side.hpAfter, side.maxHp);
  if (side.destroyed) {
    return `${before}➜0 · ${destroyedLabel}`;
  }
  if (before === after) {
    return `${after}/${side.maxHp === 100 ? 10 : side.maxHp}`;
  }
  return `${before}➜${after}`;
}

export function CombatCutawayOverlay(props: CombatCutawayOverlayProps) {
  const locale = useLocale();
  const ev = props.event;
  const [phase, setPhase] = useState<'enter' | 'impact' | 'counter'>('enter');
  const [brokenUrls, setBrokenUrls] = useState<Record<string, true>>({});

  useLayoutEffect(() => {
    if (!ev) {
      setPhase('enter');
      return;
    }
    setPhase('enter');
    const impactDelay =
      ev.impactAtMs !== undefined
        ? Math.max(90, ev.impactAtMs)
        : Math.max(110, Math.min(260, ev.delayMs + 90));
    const impactTimer = window.setTimeout(() => {
      setPhase('impact');
    }, impactDelay);

    let counterTimer: number | null = null;
    if (ev.counterDamage > 0) {
      const counterDelay =
        ev.counterAtMs !== undefined && ev.counterAtMs !== null
          ? Math.max(impactDelay + 180, ev.counterAtMs)
          : Math.max(460, Math.min(680, ev.delayMs + 460));
      counterTimer = window.setTimeout(() => {
        setPhase('counter');
      }, counterDelay);
    }
    return () => {
      window.clearTimeout(impactTimer);
      if (counterTimer !== null) {
        window.clearTimeout(counterTimer);
      }
    };
  }, [ev?.id]);

  if (!ev) {
    return null;
  }

  const markBroken = (url: string): void => {
    setBrokenUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  const atkName = ev.attacker.unitType
    ? localizeUnitName(ev.attacker.unitType, locale)
    : locale === 'en-US'
      ? ev.attacker.labelEn
      : ev.attacker.labelZh;
  const defName = ev.defender.unitType
    ? localizeUnitName(ev.defender.unitType, locale)
    : locale === 'en-US'
      ? ev.defender.labelEn
      : ev.defender.labelZh;

  const atkTerrain = localizeTerrainName(ev.attacker.terrainId, locale);
  const defTerrain = localizeTerrainName(ev.defender.terrainId, locale);

  const atkPctBefore = Math.max(0, Math.min(100, (ev.attacker.hpBefore / Math.max(1, ev.attacker.maxHp)) * 100));
  const atkPctAfter = Math.max(0, Math.min(100, (ev.attacker.hpAfter / Math.max(1, ev.attacker.maxHp)) * 100));
  const defPctBefore = Math.max(0, Math.min(100, (ev.defender.hpBefore / Math.max(1, ev.defender.maxHp)) * 100));
  const defPctAfter = Math.max(0, Math.min(100, (ev.defender.hpAfter / Math.max(1, ev.defender.maxHp)) * 100));

  const showDefImpact = phase === 'impact' || phase === 'counter';
  const showAtkCounter = phase === 'counter' && ev.counterDamage > 0;
  const atkCoUrl = ev.attacker.coId ? resolveCoPortraitUrl(ev.attacker.coId, 'default') : null;
  const defCoUrl = ev.defender.coId ? resolveCoPortraitUrl(ev.defender.coId, 'default') : null;
  const atkCutoutUrl = ev.attacker.coId
    ? resolveCoCutoutPortraitUrl(ev.attacker.coId, ev.attackerPowerActive ? 'power' : 'serious')
    : null;

  const destroyedWord = t('combat.destroyed', undefined, locale);
  const showDiveChrome = props.diveActive !== undefined ? props.diveActive : ev.diveActive;

  return (
    <>
      {showDiveChrome && (
        <div
          class="battle-dive-frame"
          data-testid="battle-dive-letterbox"
          aria-hidden="true"
        >
          <div class="battle-dive-bar is-top">
            <span class="battle-dive-skip-hint">
              {t('combat.diveSkipHint', undefined, locale)}
            </span>
          </div>
          <div class="battle-dive-bar is-bottom" />
        </div>
      )}

      {showDiveChrome && ev.showCoCutIn && atkCutoutUrl && !brokenUrls[atkCutoutUrl] && (
        <div
          class={`battle-co-cutin faction-cutin-${ev.attacker.faction}`}
          data-testid="battle-co-cutin"
          aria-hidden="true"
        >
          <img
            src={atkCutoutUrl}
            alt=""
            class="battle-co-cutin-img"
            decoding="async"
            onError={() => markBroken(atkCutoutUrl)}
          />
          <span class="battle-co-cutin-tag">
            {ev.defender.destroyed ? 'KO!' : ev.stampTag}
          </span>
        </div>
      )}

      <div
        class={`combat-cutaway-wrap is-compact-strip phase-${phase} ${showDiveChrome ? 'is-dive-active' : ''}`}
        data-testid="combat-cutaway-overlay"
        role="status"
        aria-live="polite"
        onClick={props.onDismiss}
      >
        <div class="combat-cutaway-card is-compact-card">
          <span class="combat-cutaway-tape is-left" aria-hidden="true" />
          <span class="combat-cutaway-tape is-right" aria-hidden="true" />

          {/* 左侧：进攻方精简血条与徽章 */}
          <div
            class={`combat-cutaway-pane is-attacker faction-pane-${ev.attacker.faction} ${
              showAtkCounter ? 'is-hit' : ''
            } ${showAtkCounter && ev.attacker.destroyed ? 'is-ko' : ''}`}
          >
            <div class="combat-strip-badge-col">
              {atkCoUrl && !brokenUrls[atkCoUrl] ? (
                <span class="combat-strip-avatar">
                  <img
                    src={atkCoUrl}
                    alt=""
                    class="combat-co-stamp-img"
                    decoding="async"
                    onError={() => markBroken(atkCoUrl)}
                  />
                </span>
              ) : ev.attacker.stickerUrl && !brokenUrls[ev.attacker.stickerUrl] ? (
                <span class="combat-strip-avatar is-sticker">
                  <img
                    src={ev.attacker.stickerUrl}
                    alt={atkName}
                    class="combat-strip-sticker-img"
                    decoding="async"
                    onError={() => markBroken(ev.attacker.stickerUrl!)}
                  />
                </span>
              ) : null}
            </div>

            <div class="combat-strip-info">
              <div class="combat-pane-top">
                <span class="combat-pane-unit">{atkName}</span>
                <span class="combat-pane-terrain">
                  {atkTerrain}
                  {ev.attacker.defenseStars > 0 ? ` ★${ev.attacker.defenseStars}` : ''}
                </span>
              </div>
              <div class="combat-hp-row">
                <div class="combat-hp-track">
                  <div class="combat-hp-ghost" style={{ width: `${atkPctBefore}%` }} />
                  <div
                    class={`combat-hp-fill faction-bg-${ev.attacker.faction}`}
                    style={{ width: `${showAtkCounter ? atkPctAfter : atkPctBefore}%` }}
                  />
                </div>
                <span class="combat-hp-text">
                  {showAtkCounter
                    ? formatHpTransition(ev.attacker, destroyedWord)
                    : `${toDisplayPips(ev.attacker.hpBefore, ev.attacker.maxHp)}/${ev.attacker.maxHp === 100 ? 10 : ev.attacker.maxHp}`}
                </span>
              </div>
            </div>

            {showAtkCounter && (
              <span class="combat-hit-burst is-counter" data-testid="combat-counter-badge">
                -{ev.counterDamage}%
              </span>
            )}
          </div>

          {/* 中缝折痕 + 伤害数字与印章 */}
          <div class="combat-cutaway-seam" aria-hidden="true">
            <span class="combat-vs-chip">
              {ev.isIndirect ? t('combat.indirect', undefined, locale) : 'VS'}
            </span>
            {showDefImpact && (
              <span
                class={`combat-stamp-tag ${ev.defender.destroyed ? 'is-ko-stamp' : ''}`}
                data-testid="combat-stamp-tag"
              >
                {ev.stampTag}
              </span>
            )}
          </div>

          {/* 右侧：防守方精简血条与徽章 */}
          <div
            class={`combat-cutaway-pane is-defender faction-pane-${ev.defender.faction} ${
              showDefImpact ? 'is-hit' : ''
            } ${showDefImpact && ev.defender.destroyed ? 'is-ko' : ''}`}
          >
            {showDefImpact && (
              <span class="combat-hit-burst is-primary" data-testid="combat-damage-badge">
                -{ev.damageDealt}%
              </span>
            )}

            <div class="combat-strip-info">
              <div class="combat-pane-top">
                <span class="combat-pane-terrain">
                  {defTerrain}
                  {ev.defender.defenseStars > 0 ? ` ★${ev.defender.defenseStars}` : ''}
                </span>
                <span class="combat-pane-unit">{defName}</span>
              </div>
              <div class="combat-hp-row">
                <span class="combat-hp-text" data-testid="combat-defender-hp">
                  {showDefImpact
                    ? formatHpTransition(ev.defender, destroyedWord)
                    : `${toDisplayPips(ev.defender.hpBefore, ev.defender.maxHp)}/${ev.defender.maxHp === 100 ? 10 : ev.defender.maxHp}`}
                </span>
                <div class="combat-hp-track">
                  <div class="combat-hp-ghost" style={{ width: `${defPctBefore}%` }} />
                  <div
                    class={`combat-hp-fill faction-bg-${ev.defender.faction}`}
                    style={{ width: `${showDefImpact ? defPctAfter : defPctBefore}%` }}
                  />
                </div>
              </div>
              {showDefImpact && ev.counterDamage === 0 && !ev.defender.destroyed && (
                <span class="combat-nocounter-pill">
                  {t('combat.noCounter', undefined, locale)}
                </span>
              )}
            </div>

            <div class="combat-strip-badge-col">
              {defCoUrl && !brokenUrls[defCoUrl] ? (
                <span class="combat-strip-avatar">
                  <img
                    src={defCoUrl}
                    alt=""
                    class="combat-co-stamp-img"
                    decoding="async"
                    onError={() => markBroken(defCoUrl)}
                  />
                </span>
              ) : ev.defender.stickerUrl && !brokenUrls[ev.defender.stickerUrl] ? (
                <span class="combat-strip-avatar is-sticker">
                  <img
                    src={ev.defender.stickerUrl}
                    alt={defName}
                    class="combat-strip-sticker-img"
                    decoding="async"
                    onError={() => markBroken(ev.defender.stickerUrl!)}
                  />
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { CoPortraitVariant, TerrainId } from '../core/types';
import { localizeTerrainName, localizeUnitName, t, useLocale } from '../i18n';
import { BattleTheaterFxRunner } from './battleTheaterCanvas';
import {
  computeSquadDisplayCounts,
  resolveTheaterTerrainProps,
  type CombatCutawayEvent,
  type CombatCutawaySide
} from './combatCutaway';
import { FactionEmblem } from './FactionEmblem';
import { resolveCoCutoutPortraitUrl } from './portraitResolver';

export interface BattleTheaterOverlayProps {
  readonly event: CombatCutawayEvent | null;
  readonly onDismiss?: () => void;
}

type TheaterPhase = 'enter' | 'fire' | 'impact' | 'counter_fire' | 'counter_hit';

interface SquadSlotPos {
  readonly xPct: number;
  readonly yPct: number;
  readonly scale: number;
  readonly z: number;
}

const SQUAD_SLOTS_5: readonly SquadSlotPos[] = [
  { xPct: 24, yPct: 48, scale: 0.78, z: 2 },
  { xPct: 46, yPct: 44, scale: 0.76, z: 1 },
  { xPct: 34, yPct: 60, scale: 0.90, z: 4 },
  { xPct: 58, yPct: 57, scale: 0.88, z: 3 },
  { xPct: 44, yPct: 72, scale: 1.0, z: 5 }
];

const SQUAD_SLOTS_3: readonly SquadSlotPos[] = [
  { xPct: 28, yPct: 48, scale: 0.86, z: 2 },
  { xPct: 54, yPct: 54, scale: 0.94, z: 3 },
  { xPct: 38, yPct: 69, scale: 1.04, z: 4 }
];

const SQUAD_SLOTS_1: readonly SquadSlotPos[] = [
  { xPct: 44, yPct: 60, scale: 1.24, z: 4 }
];

function getSquadLayout(maxSlots: number): readonly SquadSlotPos[] {
  if (maxSlots >= 5) return SQUAD_SLOTS_5;
  if (maxSlots >= 3) return SQUAD_SLOTS_3;
  return SQUAD_SLOTS_1;
}

function toDisplayPips(hp: number, maxHp: number): number {
  if (hp <= 0) return 0;
  if (maxHp === 100) return Math.max(1, Math.ceil(hp / 10));
  return Math.max(1, Math.round(hp));
}

function formatHpTransition(side: CombatCutawaySide, destroyedLabel: string): string {
  const before = toDisplayPips(side.hpBefore, side.maxHp);
  const after = toDisplayPips(side.hpAfter, side.maxHp);
  if (side.destroyed) return `${before}➜0 · ${destroyedLabel}`;
  if (before === after) return `${after}/${side.maxHp === 100 ? 10 : side.maxHp}`;
  return `${before}➜${after}`;
}

function resolveGroundTheme(terrainId: TerrainId): string {
  switch (terrainId) {
    case 'road':
    case 'drawbridge':
      return 'is-road';
    case 'forest':
      return 'is-forest';
    case 'mountain':
      return 'is-mountain';
    case 'river':
      return 'is-river';
    case 'mud':
      return 'is-mud';
    case 'city':
    case 'factory':
    case 'airport':
    case 'com_tower':
    case 'hq':
      return 'is-urban';
    case 'pipe_wall':
    case 'pipe_seam':
      return 'is-industrial';
    default:
      return 'is-plain';
  }
}

function resolveAttackerCoMood(
  ev: CombatCutawayEvent,
  phase: TheaterPhase
): CoPortraitVariant {
  if (phase === 'counter_hit') {
    return ev.attacker.destroyed || ev.counterDamage >= 35 ? 'shocked' : 'serious';
  }
  if (phase === 'impact') {
    return ev.defender.destroyed || ev.damageDealt >= 60 ? 'happy' : 'serious';
  }
  if (phase === 'fire') {
    return ev.attackerPowerActive || ev.damageDealt >= 65 || ev.defender.destroyed
      ? 'power'
      : 'serious';
  }
  return ev.attackerPowerActive ? 'power' : 'default';
}

function resolveDefenderCoMood(
  ev: CombatCutawayEvent,
  phase: TheaterPhase
): CoPortraitVariant {
  if (phase === 'counter_fire' || phase === 'counter_hit') {
    return 'serious';
  }
  if (phase === 'impact') {
    return ev.defender.destroyed || ev.damageDealt >= 30 ? 'shocked' : 'serious';
  }
  return 'default';
}

/**
 * 大画面「立体书 Pop-Up 交战大剧场」（《高级战争》多编队演出 × 纸艺立体书）：
 * - 对开立体书页翻折展开 + 双方所站真实地形纸艺立牌 + 实时天气天空；
 * - 1–5 机纵深编队动态开火、受击逐个炸飞折倒、幸存单位顽强反击；
 * - 独立 60fps Canvas 2D 炮火/跨缝弹道/高抛空降火柱/纸艺爆炸云/彩纸屑；
 * - 左右两侧透明剪纸 CO 大立绘随战况实时切换五表情与速度线爆发。
 */
export function BattleTheaterOverlay(props: BattleTheaterOverlayProps) {
  const locale = useLocale();
  const ev = props.event;
  const [phase, setPhase] = useState<TheaterPhase>('enter');
  const [brokenUrls, setBrokenUrls] = useState<Record<string, true>>({});
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useLayoutEffect(() => {
    if (!ev || !ev.theaterActive) {
      setPhase('enter');
      return;
    }
    setPhase('enter');
    const fireDelay = Math.max(120, ev.fireAtMs);
    const impactDelay = Math.max(fireDelay + 180, ev.impactAtMs ?? fireDelay + 380);
    const timers: number[] = [];

    timers.push(window.setTimeout(() => setPhase('fire'), fireDelay));
    timers.push(window.setTimeout(() => setPhase('impact'), impactDelay));

    if (ev.counterDamage > 0) {
      const counterFireDelay = Math.max(
        impactDelay + 280,
        ev.counterFireAtMs ?? impactDelay + 540
      );
      const counterHitDelay = Math.max(
        counterFireDelay + 180,
        ev.counterAtMs ?? counterFireDelay + 380
      );
      timers.push(window.setTimeout(() => setPhase('counter_fire'), counterFireDelay));
      timers.push(window.setTimeout(() => setPhase('counter_hit'), counterHitDelay));
    }

    return () => {
      for (const id of timers) {
        window.clearTimeout(id);
      }
    };
  }, [ev?.id, ev?.theaterActive]);

  useEffect(() => {
    if (!ev || !ev.theaterActive || !canvasRef.current) {
      return;
    }
    const atkSquad = computeSquadDisplayCounts(
      ev.attacker.kind,
      ev.attacker.unitType,
      ev.attacker.hpBefore,
      ev.attacker.hpAfter,
      ev.attacker.maxHp
    );
    const defSquad = computeSquadDisplayCounts(
      ev.defender.kind,
      ev.defender.unitType,
      ev.defender.hpBefore,
      ev.defender.hpAfter,
      ev.defender.maxHp
    );
    const fireSec = Math.max(0.12, ev.fireAtMs / 1000);
    const impactSec = Math.max(fireSec + 0.18, (ev.impactAtMs ?? ev.fireAtMs + 380) / 1000);
    const counterFireSec =
      ev.counterDamage > 0
        ? Math.max(impactSec + 0.28, (ev.counterFireAtMs ?? impactSec * 1000 + 540) / 1000)
        : null;
    const counterHitSec =
      counterFireSec !== null
        ? Math.max(counterFireSec + 0.18, (ev.counterAtMs ?? counterFireSec * 1000 + 380) / 1000)
        : null;

    const runner = new BattleTheaterFxRunner(canvasRef.current, {
      attackerProfile: ev.attacker.weaponProfile,
      defenderProfile: ev.defender.weaponProfile,
      attackerFaction: ev.attacker.faction,
      defenderFaction: ev.defender.faction,
      weather: ev.weather,
      fireDelaySec: fireSec,
      impactDelaySec: impactSec,
      counterFireDelaySec: counterFireSec,
      counterImpactDelaySec: counterHitSec,
      damageDealt: ev.damageDealt,
      counterDamage: ev.counterDamage,
      defenderDestroyed: ev.defender.destroyed,
      attackerDestroyed: ev.attacker.destroyed,
      attackerSlots: atkSquad.beforeCount,
      defenderSlots: defSquad.beforeCount
    });
    runner.start();
    const onResize = () => runner.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      runner.dispose();
    };
  }, [ev?.id, ev?.theaterActive]);

  if (!ev || !ev.theaterActive) {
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

  const atkSquad = computeSquadDisplayCounts(
    ev.attacker.kind,
    ev.attacker.unitType,
    ev.attacker.hpBefore,
    ev.attacker.hpAfter,
    ev.attacker.maxHp
  );
  const defSquad = computeSquadDisplayCounts(
    ev.defender.kind,
    ev.defender.unitType,
    ev.defender.hpBefore,
    ev.defender.hpAfter,
    ev.defender.maxHp
  );
  const atkLayout = getSquadLayout(atkSquad.maxSlots);
  const defLayout = getSquadLayout(defSquad.maxSlots);

  const atkProps = resolveTheaterTerrainProps(
    ev.attacker.terrainId,
    ev.attacker.terrainOwnerFaction
  );
  const defProps = resolveTheaterTerrainProps(
    ev.defender.terrainId,
    ev.defender.terrainOwnerFaction
  );

  const showDefImpact =
    phase === 'impact' || phase === 'counter_fire' || phase === 'counter_hit';
  const showAtkCounter = phase === 'counter_hit' && ev.counterDamage > 0;
  const isAtkFiring = phase === 'fire';
  const isDefCounterFiring = phase === 'counter_fire';
  const isDramaticBurst =
    ev.attackerPowerActive || ev.damageDealt >= 65 || ev.defender.destroyed;

  const atkPctBefore = Math.max(0, Math.min(100, (ev.attacker.hpBefore / Math.max(1, ev.attacker.maxHp)) * 100));
  const atkPctAfter = Math.max(0, Math.min(100, (ev.attacker.hpAfter / Math.max(1, ev.attacker.maxHp)) * 100));
  const defPctBefore = Math.max(0, Math.min(100, (ev.defender.hpBefore / Math.max(1, ev.defender.maxHp)) * 100));
  const defPctAfter = Math.max(0, Math.min(100, (ev.defender.hpAfter / Math.max(1, ev.defender.maxHp)) * 100));

  const atkMood = resolveAttackerCoMood(ev, phase);
  const defMood = resolveDefenderCoMood(ev, phase);
  const atkCoUrl = ev.attacker.coId
    ? resolveCoCutoutPortraitUrl(ev.attacker.coId, atkMood)
    : null;
  const defCoUrl = ev.defender.coId
    ? resolveCoCutoutPortraitUrl(ev.defender.coId, defMood)
    : null;
  const destroyedWord = t('combat.destroyed', undefined, locale);

  const isAtkAir = ev.attacker.unitType === 'GUN';
  const isDefAir = ev.defender.unitType === 'GUN';

  return (
    <div
      class={`battle-theater-backdrop phase-${phase} weather-${ev.weather}`}
      data-testid="battle-theater-overlay"
      role="dialog"
      aria-label={`${atkName} vs ${defName}`}
      onClick={props.onDismiss}
    >
      <div
        class={`battle-theater-book ${
          phase === 'impact' ? 'is-shake-right' : phase === 'counter_hit' ? 'is-shake-left' : ''
        }`}
        data-testid="battle-theater-stage"
      >
        <span class="battle-theater-tape is-tl" aria-hidden="true" />
        <span class="battle-theater-tape is-tr" aria-hidden="true" />
        <span class="battle-theater-tape is-bl" aria-hidden="true" />
        <span class="battle-theater-tape is-br" aria-hidden="true" />

        {/* 顶部双侧战况大抬头栏 */}
        <header class="battle-theater-header">
          <div class={`battle-theater-hud-side is-attacker faction-pane-${ev.attacker.faction}`}>
            <div class="battle-theater-title-row">
              <span class={`battle-theater-emblem-pill faction-bg-${ev.attacker.faction}`}>
                <FactionEmblem faction={ev.attacker.faction} className="battle-theater-emblem-svg" />
              </span>
              <strong class="battle-theater-unit-name">{atkName}</strong>
              <span class="battle-theater-terrain-pill">
                {atkTerrain}
                {ev.attacker.defenseStars > 0 ? ` ★${ev.attacker.defenseStars}` : ''}
              </span>
            </div>
            <div class="battle-theater-hp-row">
              <div class="battle-theater-hp-track">
                <div class="battle-theater-hp-ghost" style={{ width: `${atkPctBefore}%` }} />
                <div
                  class={`battle-theater-hp-fill faction-bg-${ev.attacker.faction}`}
                  style={{ width: `${showAtkCounter ? atkPctAfter : atkPctBefore}%` }}
                />
              </div>
              <span class="battle-theater-hp-num" data-testid="battle-theater-attacker-hp">
                {showAtkCounter
                  ? formatHpTransition(ev.attacker, destroyedWord)
                  : `${toDisplayPips(ev.attacker.hpBefore, ev.attacker.maxHp)}/${ev.attacker.maxHp === 100 ? 10 : ev.attacker.maxHp}`}
              </span>
            </div>
          </div>

          <div class="battle-theater-vs-hub">
            <span class="battle-theater-vs-badge">
              {ev.isIndirect ? t('combat.indirect', undefined, locale) : 'VS'}
            </span>
            {showDefImpact && (
              <span
                class={`battle-theater-stamp ${ev.defender.destroyed ? 'is-ko-stamp' : ''}`}
                data-testid="combat-stamp-tag"
              >
                {ev.stampTag}
              </span>
            )}
          </div>

          <div class={`battle-theater-hud-side is-defender faction-pane-${ev.defender.faction}`}>
            <div class="battle-theater-title-row is-right">
              <span class="battle-theater-terrain-pill">
                {defTerrain}
                {ev.defender.defenseStars > 0 ? ` ★${ev.defender.defenseStars}` : ''}
              </span>
              <strong class="battle-theater-unit-name">{defName}</strong>
              <span class={`battle-theater-emblem-pill faction-bg-${ev.defender.faction}`}>
                <FactionEmblem faction={ev.defender.faction} className="battle-theater-emblem-svg" />
              </span>
            </div>
            <div class="battle-theater-hp-row is-right">
              <span class="battle-theater-hp-num" data-testid="combat-defender-hp">
                {showDefImpact
                  ? formatHpTransition(ev.defender, destroyedWord)
                  : `${toDisplayPips(ev.defender.hpBefore, ev.defender.maxHp)}/${ev.defender.maxHp === 100 ? 10 : ev.defender.maxHp}`}
              </span>
              <div class="battle-theater-hp-track">
                <div class="battle-theater-hp-ghost" style={{ width: `${defPctBefore}%` }} />
                <div
                  class={`battle-theater-hp-fill faction-bg-${ev.defender.faction}`}
                  style={{ width: `${showDefImpact ? defPctAfter : defPctBefore}%` }}
                />
              </div>
            </div>
          </div>
        </header>

        {/* 主体对开立体书大舞台 */}
        <div class="battle-theater-arena">
          {/* 左侧：进攻方立体书页 */}
          <section
            class={`battle-theater-page is-left weather-${ev.weather} ${resolveGroundTheme(
              ev.attacker.terrainId
            )} ${showAtkCounter ? 'is-page-hit' : ''}`}
          >
            <div class="battle-theater-sky" aria-hidden="true">
              <span class="battle-theater-cloud is-c1" />
              <span class="battle-theater-cloud is-c2" />
              <span class="battle-theater-hills" />
            </div>
            <div class="battle-theater-ground" aria-hidden="true" />
            <div class="battle-theater-props" aria-hidden="true">
              {atkProps.map((url, idx) =>
                brokenUrls[url] ? null : (
                  <img
                    key={`atk-prop-${idx}`}
                    src={url}
                    alt=""
                    class={`battle-theater-prop is-slot-${idx}`}
                    decoding="async"
                    onError={() => markBroken(url)}
                  />
                )
              )}
            </div>

            <div
              class="battle-theater-squad is-attacker-squad"
              data-testid="battle-theater-attacker-squad"
            >
              {Array.from({ length: atkSquad.beforeCount }).map((_, idx) => {
                const pos = atkLayout[idx] ?? atkLayout[atkLayout.length - 1]!;
                const isCasualty = showAtkCounter && idx >= atkSquad.afterCount;
                const isHitSurviving = showAtkCounter && !isCasualty;
                const unitStyle = {
                  left: `${pos.xPct}%`,
                  top: `${isAtkAir ? pos.yPct - 24 : pos.yPct}%`,
                  '--slot-scale': String(pos.scale),
                  '--slot-delay': `${idx * 48}ms`,
                  zIndex: pos.z
                } as JSX.CSSProperties;
                return (
                  <div
                    key={`atk-u-${idx}`}
                    class={`battle-theater-unit is-attacker-unit ${
                      isAtkAir ? 'is-air-unit' : ''
                    } ${isAtkFiring ? `is-firing weapon-${ev.attacker.weaponProfile}` : ''} ${
                      isCasualty ? 'is-casualty' : ''
                    } ${isHitSurviving ? 'is-hit-survive' : ''}`}
                    style={unitStyle}
                  >
                    <span class="battle-theater-unit-shadow" aria-hidden="true" />
                    {ev.attacker.stickerUrl && !brokenUrls[ev.attacker.stickerUrl] ? (
                      <img
                        src={ev.attacker.stickerUrl}
                        alt={idx === 0 ? atkName : ''}
                        class="battle-theater-unit-img"
                        decoding="async"
                        onError={() => markBroken(ev.attacker.stickerUrl!)}
                      />
                    ) : (
                      <span class="battle-theater-unit-fallback">{atkName}</span>
                    )}
                  </div>
                );
              })}
            </div>

            {showAtkCounter && (
              <span
                class="battle-theater-dmg-callout is-counter"
                data-testid="combat-counter-badge"
              >
                -{ev.counterDamage}%
              </span>
            )}
          </section>

          {/* 中央立体书装订折痕 */}
          <div class="battle-theater-spine" aria-hidden="true">
            <span class="battle-theater-staple is-top" />
            <span class="battle-theater-staple is-bot" />
          </div>

          {/* 右侧：防御方立体书页 */}
          <section
            class={`battle-theater-page is-right weather-${ev.weather} ${resolveGroundTheme(
              ev.defender.terrainId
            )} ${showDefImpact ? 'is-page-hit' : ''}`}
          >
            <div class="battle-theater-sky" aria-hidden="true">
              <span class="battle-theater-cloud is-c1" />
              <span class="battle-theater-cloud is-c2" />
              <span class="battle-theater-hills" />
            </div>
            <div class="battle-theater-ground" aria-hidden="true" />
            <div class="battle-theater-props" aria-hidden="true">
              {defProps.map((url, idx) =>
                brokenUrls[url] ? null : (
                  <img
                    key={`def-prop-${idx}`}
                    src={url}
                    alt=""
                    class={`battle-theater-prop is-slot-${idx}`}
                    decoding="async"
                    onError={() => markBroken(url)}
                  />
                )
              )}
            </div>

            <div
              class="battle-theater-squad is-defender-squad"
              data-testid="battle-theater-defender-squad"
            >
              {Array.from({ length: defSquad.beforeCount }).map((_, idx) => {
                const pos = defLayout[idx] ?? defLayout[defLayout.length - 1]!;
                const isCasualty = showDefImpact && idx >= defSquad.afterCount;
                const isHitSurviving = showDefImpact && !isCasualty;
                const wreckAngles = [34, 56, -28, 64, 42];
                const unitStyle = {
                  left: `${100 - pos.xPct}%`,
                  top: `${isDefAir ? pos.yPct - 24 : pos.yPct}%`,
                  '--slot-scale': String(pos.scale),
                  '--slot-delay': `${idx * 48}ms`,
                  '--wreck-rot': `${wreckAngles[idx % wreckAngles.length]!}deg`,
                  zIndex: pos.z
                } as JSX.CSSProperties;
                return (
                  <div
                    key={`def-u-${idx}`}
                    class={`battle-theater-unit is-defender-unit ${
                      isDefAir ? 'is-air-unit' : ''
                    } ${isDefCounterFiring && !isCasualty ? `is-firing weapon-${ev.defender.weaponProfile}` : ''} ${
                      isCasualty ? 'is-casualty' : ''
                    } ${isHitSurviving ? 'is-hit-survive' : ''}`}
                    style={unitStyle}
                  >
                    <span class="battle-theater-unit-shadow" aria-hidden="true" />
                    {ev.defender.stickerUrl && !brokenUrls[ev.defender.stickerUrl] ? (
                      <img
                        src={ev.defender.stickerUrl}
                        alt={idx === 0 ? defName : ''}
                        class="battle-theater-unit-img"
                        decoding="async"
                        onError={() => markBroken(ev.defender.stickerUrl!)}
                      />
                    ) : (
                      <span class="battle-theater-unit-fallback">{defName}</span>
                    )}
                  </div>
                );
              })}
            </div>

            {showDefImpact && (
              <span
                class="battle-theater-dmg-callout is-primary"
                data-testid="combat-damage-badge"
              >
                -{ev.damageDealt}%
              </span>
            )}
            {showDefImpact && ev.counterDamage === 0 && !ev.defender.destroyed && (
              <span class="battle-theater-nocounter">
                {t('combat.noCounter', undefined, locale)}
              </span>
            )}
          </section>

          {/* 60fps Canvas 2D 跨页弹道、高抛空降、漫画爆炸云与彩纸爆发层 */}
          <canvas
            ref={canvasRef}
            class="battle-theater-fx-canvas"
            data-testid="battle-theater-canvas"
            aria-hidden="true"
          />

          {/* 左右双侧 CO 透明剪纸大立绘（随战况实时切换表情 + 重击速度线） */}
          {atkCoUrl && !brokenUrls[atkCoUrl] && (
            <div
              class={`battle-theater-co is-left ${
                isAtkFiring && isDramaticBurst ? 'is-power-surge' : ''
              } ${showAtkCounter ? 'is-co-shocked' : ''}`}
              data-testid="battle-theater-co-attacker"
            >
              {isAtkFiring && isDramaticBurst && (
                <span class="battle-theater-speedburst" aria-hidden="true" />
              )}
              <img
                src={atkCoUrl}
                alt=""
                class="battle-theater-co-img"
                decoding="async"
                onError={() => markBroken(atkCoUrl)}
              />
            </div>
          )}

          {defCoUrl && !brokenUrls[defCoUrl] && (
            <div
              class={`battle-theater-co is-right ${showDefImpact ? 'is-co-shocked' : ''} ${
                isDefCounterFiring ? 'is-power-surge' : ''
              }`}
              data-testid="battle-theater-co-defender"
            >
              <img
                src={defCoUrl}
                alt=""
                class="battle-theater-co-img"
                decoding="async"
                onError={() => markBroken(defCoUrl)}
              />
            </div>
          )}
        </div>

        <footer class="battle-theater-footer">
          <span class="battle-theater-skip-hint">
            {t('combat.theaterSkipHint', undefined, locale)}
          </span>
        </footer>
      </div>
    </div>
  );
}

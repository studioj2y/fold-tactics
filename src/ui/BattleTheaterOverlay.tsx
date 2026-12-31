import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { CoPortraitVariant, TerrainId } from '../core/types';
import { pickCoBattleLine } from '../data/coBattleLines';
import { localizeCoInfo, localizeTerrainName, localizeUnitName, t, useLocale } from '../i18n';
import {
  BATTLE_THEATER_ATK_CALLOUT_MS,
  BATTLE_THEATER_COUNTER_CALLOUT_MS,
  BATTLE_THEATER_INTRO_MS
} from '../render/battlePacing';
import { BattleTheaterFxRunner } from './battleTheaterCanvas';
import { runBattleTheaterBeatCue, runBattleTheaterIntroTimeline } from './animeMotion';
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

export type TheaterStage =
  | 'intro'
  | 'atk_callout'
  | 'atk_action'
  | 'def_hit'
  | 'def_react'
  | 'def_counter_callout'
  | 'def_counter_action'
  | 'atk_hit'
  | 'atk_react';

interface SquadSlotPos {
  readonly xPct: number;
  readonly yPct: number;
  readonly scale: number;
  readonly z: number;
}

/**
 * 严格匹配 3/4 等距俯角地台纵深（远小近大，落在 57%..81% 透视行走带内，避开边缘 CO 立绘）
 */
const SQUAD_SLOTS_5: readonly SquadSlotPos[] = [
  { xPct: 37, yPct: 57, scale: 0.72, z: 2 },
  { xPct: 60, yPct: 55, scale: 0.70, z: 1 },
  { xPct: 48, yPct: 66, scale: 0.86, z: 4 },
  { xPct: 71, yPct: 64, scale: 0.84, z: 3 },
  { xPct: 57, yPct: 77, scale: 1.00, z: 5 }
];

const SQUAD_SLOTS_3: readonly SquadSlotPos[] = [
  { xPct: 42, yPct: 57, scale: 0.80, z: 2 },
  { xPct: 67, yPct: 63, scale: 0.90, z: 3 },
  { xPct: 52, yPct: 75, scale: 1.02, z: 4 }
];

const SQUAD_SLOTS_1: readonly SquadSlotPos[] = [
  { xPct: 56, yPct: 67, scale: 1.18, z: 4 }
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

/**
 * 2.5D 真 3/4 俯角斜向透视立体书地台 SVG：
 * 与 30°-35° 俯视等距纸模单位严格对齐透视平面，消除“平面壁纸贴纸感”。
 */
function TheaterGroundDeckSvg({
  terrainId,
  side
}: {
  readonly terrainId: TerrainId;
  readonly side: 'left' | 'right';
}) {
  const isLeft = side === 'left';
  // 透视线向内侧远端微微收敛，形成自然 3/4 立体书沙盘视角
  const palette =
    terrainId === 'road' || terrainId === 'drawbridge'
      ? { top: '#8DA465', bottom: '#687E48', grid: 'rgba(58,42,30,0.12)', rim: '#5B493A' }
      : terrainId === 'forest'
        ? { top: '#789A5D', bottom: '#506B3E', grid: 'rgba(42,58,34,0.16)', rim: '#4A3B2D' }
        : terrainId === 'mountain'
          ? { top: '#BFAEA0', bottom: '#857464', grid: 'rgba(58,42,30,0.18)', rim: '#59483B' }
          : terrainId === 'river'
            ? { top: '#6AAEC9', bottom: '#3D7694', grid: 'rgba(240,250,255,0.22)', rim: '#4B5B64' }
            : terrainId === 'mud'
              ? { top: '#9B8466', bottom: '#69553E', grid: 'rgba(58,42,30,0.18)', rim: '#4B3A2C' }
              : terrainId === 'city' ||
                  terrainId === 'factory' ||
                  terrainId === 'airport' ||
                  terrainId === 'com_tower' ||
                  terrainId === 'hq'
                ? { top: '#D2C6B0', bottom: '#9C8F79', grid: 'rgba(58,42,30,0.18)', rim: '#5A4A3B' }
                : terrainId === 'pipe_wall' || terrainId === 'pipe_seam'
                  ? { top: '#A89F96', bottom: '#726963', grid: 'rgba(58,42,30,0.22)', rim: '#4B433E' }
                  : { top: '#AFC481', bottom: '#7C9354', grid: 'rgba(58,42,30,0.13)', rim: '#5A4938' };

  const gradId = `deck-grad-${side}-${terrainId}`;
  const roadGradId = `road-grad-${side}-${terrainId}`;
  // 透视方向：左侧页面从左下斜向右上/右中推进，右侧页面镜像对称
  const vanishX = isLeft ? 540 : -40;

  return (
    <svg
      class="battle-theater-ground-svg"
      viewBox="0 0 500 240"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color={palette.top} />
          <stop offset="100%" stop-color={palette.bottom} />
        </linearGradient>
        <linearGradient id={roadGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#BFB39F" />
          <stop offset="55%" stop-color="#A89B86" />
          <stop offset="100%" stop-color="#8F826E" />
        </linearGradient>
      </defs>

      {/* 地台基底渐变 */}
      <rect x="0" y="0" width="500" height="226" fill={`url(#${gradId})`} />

      {/* 2.5D 等距/透视地格线（让大脑立刻感知 3/4 俯视地面平面） */}
      <g stroke={palette.grid} stroke-width="1.3">
        {[26, 56, 92, 134, 182].map((y) => (
          <line key={`h-${y}`} x1="0" y1={y} x2="500" y2={y} />
        ))}
        {[-120, 0, 120, 240, 360, 480, 600].map((bx) => (
          <line
            key={`v-${bx}`}
            x1={bx}
            y1="226"
            x2={bx + (vanishX - bx) * 0.36}
            y2="0"
          />
        ))}
      </g>

      {/* 地形专属 2.5D 透视地表刻画 */}
      {(terrainId === 'road' || terrainId === 'drawbridge') && (
        <g>
          {/* 3/4 透视宽阔公路/铁桥路面（明显斜向纵深与前宽后窄透视） */}
          <polygon
            points={
              isLeft
                ? '0,64 500,26 500,174 0,214'
                : '0,26 500,64 500,214 0,174'
            }
            fill={`url(#${roadGradId})`}
          />
          {/* 远端石砖路缘/护栏基座 */}
          <polygon
            points={
              isLeft
                ? '0,54 500,18 500,30 0,68'
                : '0,18 500,54 500,68 0,30'
            }
            fill="#6E5B49"
            stroke="#3A2A1E"
            stroke-width="1.3"
          />
          {/* 近端厚实路肩护栏基座 */}
          <polygon
            points={
              isLeft
                ? '0,206 500,166 500,182 0,222'
                : '0,166 500,206 500,222 0,182'
            }
            fill="#655342"
            stroke="#3A2A1E"
            stroke-width="1.5"
          />
          {/* 透视中轴虚线车道标线 */}
          <line
            x1="0"
            y1={isLeft ? 138 : 100}
            x2="500"
            y2={isLeft ? 100 : 138}
            stroke="#F6EED9"
            stroke-width="4.5"
            stroke-dasharray="28 20"
            stroke-linecap="round"
            opacity="0.92"
          />
          {/* 路面横向伸缩缝 */}
          {[70, 180, 290, 405].map((x) => (
            <line
              key={`seam-${x}`}
              x1={x}
              y1="30"
              x2={x + (isLeft ? -26 : 26)}
              y2="208"
              stroke="rgba(58,42,30,0.22)"
              stroke-width="1.5"
            />
          ))}
        </g>
      )}

      {(terrainId === 'plain' || terrainId === 'forest') && (
        <g>
          {/* 阶梯折纸草坡阴影带与草丛切痕 */}
          <polygon
            points={isLeft ? '0,148 500,126 500,226 0,226' : '0,126 500,148 500,226 0,226'}
            fill="rgba(58, 76, 40, 0.16)"
          />
          <ellipse cx="140" cy="86" rx="46" ry="12" fill="rgba(250,244,218,0.16)" />
          <ellipse cx="355" cy="156" rx="64" ry="16" fill="rgba(58,42,30,0.12)" />
        </g>
      )}

      {terrainId === 'mountain' && (
        <g>
          <polygon
            points="0,78 190,56 360,82 500,64 500,226 0,226"
            fill="rgba(96, 80, 65, 0.24)"
          />
          <polygon
            points="0,152 210,136 420,162 500,146 500,226 0,226"
            fill="rgba(72, 59, 48, 0.24)"
          />
        </g>
      )}

      {terrainId === 'river' && (
        <g stroke="rgba(244, 251, 255, 0.55)" stroke-width="2.5" stroke-linecap="round" fill="none">
          <path d="M24,66 Q95,54 166,66 T310,66 T462,62" />
          <path d="M52,124 Q138,110 220,124 T390,122 T490,118" />
          <path d="M16,178 Q112,164 205,178 T382,174" />
        </g>
      )}

      {(terrainId === 'city' ||
        terrainId === 'factory' ||
        terrainId === 'airport' ||
        terrainId === 'com_tower' ||
        terrainId === 'hq') && (
        <g>
          <polygon
            points={isLeft ? '0,62 500,48 500,192 0,206' : '0,48 500,62 500,206 0,192'}
            fill="rgba(250, 245, 232, 0.26)"
            stroke="rgba(58,42,30,0.22)"
            stroke-width="1.5"
          />
          <line
            x1="0"
            y1={isLeft ? 132 : 120}
            x2="500"
            y2={isLeft ? 120 : 132}
            stroke="rgba(244, 212, 118, 0.72)"
            stroke-width="3.5"
            stroke-dasharray="18 14"
          />
        </g>
      )}

      {/* 地台前缘立体厚纸板切面（显著 24px 暖牛皮纸立体厚度 + 象牙纸芯高光边，强微缩沙盘感） */}
      <rect x="0" y="212" width="500" height="28" fill="#C6AA82" />
      <rect x="0" y="212" width="500" height="5" fill="#FAF2DE" />
      <rect x="0" y="232" width="500" height="8" fill="#9A7E5A" />
      <line x1="0" y1="212" x2="500" y2="212" stroke="#3A2A1E" stroke-width="2.2" />
      <line x1="0" y1="217" x2="500" y2="217" stroke="rgba(58,42,30,0.5)" stroke-width="1.2" />
      <line x1="0" y1="2" x2="500" y2="2" stroke="rgba(58,42,30,0.45)" stroke-width="2.5" />
    </svg>
  );
}

function resolveAttackerCoMood(
  ev: CombatCutawayEvent,
  stage: TheaterStage
): CoPortraitVariant {
  if (stage === 'atk_hit') {
    return ev.attacker.destroyed || ev.counterDamage >= 30 ? 'shocked' : 'serious';
  }
  if (stage === 'atk_react') {
    if (ev.counterDamage > 0 && (ev.attacker.destroyed || ev.counterDamage >= 35)) {
      return 'shocked';
    }
    return ev.defender.destroyed || ev.damageDealt >= 50 || ev.counterDamage <= 15
      ? 'happy'
      : 'serious';
  }
  if (stage === 'atk_callout' || stage === 'atk_action') {
    return ev.attackerPowerActive || ev.damageDealt >= 65 || ev.defender.destroyed
      ? 'power'
      : 'serious';
  }
  if (stage === 'def_hit') {
    return ev.defender.destroyed || ev.damageDealt >= 60 ? 'happy' : 'serious';
  }
  return ev.attackerPowerActive ? 'power' : 'default';
}

function resolveDefenderCoMood(
  ev: CombatCutawayEvent,
  stage: TheaterStage
): CoPortraitVariant {
  if (stage === 'def_counter_callout' || stage === 'def_counter_action') {
    return ev.counterDamage >= 35 ? 'power' : 'serious';
  }
  if (stage === 'def_hit' || stage === 'def_react') {
    return ev.defender.destroyed || ev.damageDealt >= 25 ? 'shocked' : 'serious';
  }
  if (stage === 'atk_hit') {
    return ev.counterDamage >= 35 ? 'happy' : 'serious';
  }
  return 'default';
}

function getStageBadgeText(stage: TheaterStage, locale: 'zh-CN' | 'en-US'): string {
  switch (stage) {
    case 'intro':
    case 'atk_callout':
      return t('combat.stageAtkCallout', undefined, locale);
    case 'atk_action':
      return t('combat.stageAtkFire', undefined, locale);
    case 'def_hit':
      return t('combat.stageDefHit', undefined, locale);
    case 'def_react':
      return t('combat.stageDefReact', undefined, locale);
    case 'def_counter_callout':
      return t('combat.stageCounterCallout', undefined, locale);
    case 'def_counter_action':
      return t('combat.stageCounterFire', undefined, locale);
    case 'atk_hit':
      return t('combat.stageAtkHit', undefined, locale);
    case 'atk_react':
      return t('combat.stageAftermath', undefined, locale);
  }
}

/**
 * 大画面「立体书 Pop-Up 交战大剧场」（2.5D 透视地台 + 8 幕 CO 台词与行动分阶段演出）：
 * 1) intro 展开 → 2) 攻方 CO 喊开火台词 → 3) 攻方单位齐射 → 4) 防方单位受击减员
 * → 5) 防方 CO 受击发言 → [若有反击：6) 防方 CO 喊反击台词 → 7) 防方单位反击 → 8) 攻方受击]
 * → 9) 攻方 CO 战后收束发言。
 */
export function BattleTheaterOverlay(props: BattleTheaterOverlayProps) {
  const locale = useLocale();
  const ev = props.event;
  const [stage, setStage] = useState<TheaterStage>('intro');
  const [brokenUrls, setBrokenUrls] = useState<Record<string, true>>({});
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useLayoutEffect(() => {
    if (!ev || !ev.theaterActive) {
      setStage('intro');
      return;
    }
    const forcedStage =
      typeof window !== 'undefined'
        ? (new URLSearchParams(window.location.search).get('theater_stage') as TheaterStage | null)
        : null;
    if (forcedStage) {
      setStage(forcedStage);
      return;
    }

    setStage('intro');
    const atkCalloutAt = Math.min(BATTLE_THEATER_INTRO_MS, Math.max(120, ev.fireAtMs - BATTLE_THEATER_ATK_CALLOUT_MS));
    const atkActionAt = Math.max(atkCalloutAt + 280, ev.fireAtMs);
    const defHitAt = Math.max(atkActionAt + 220, ev.impactAtMs ?? atkActionAt + 480);
    const defReactAt = defHitAt + 500;

    const timers: number[] = [];
    timers.push(window.setTimeout(() => setStage('atk_callout'), atkCalloutAt));
    timers.push(window.setTimeout(() => setStage('atk_action'), atkActionAt));
    timers.push(window.setTimeout(() => setStage('def_hit'), defHitAt));
    timers.push(window.setTimeout(() => setStage('def_react'), defReactAt));

    if (ev.counterDamage > 0) {
      const counterActionAt = Math.max(
        defReactAt + 520,
        ev.counterFireAtMs ?? defReactAt + BATTLE_THEATER_COUNTER_CALLOUT_MS + 540
      );
      const counterCalloutAt = Math.max(
        defReactAt + 460,
        counterActionAt - BATTLE_THEATER_COUNTER_CALLOUT_MS
      );
      const atkHitAt = Math.max(
        counterActionAt + 220,
        ev.counterAtMs ?? counterActionAt + 460
      );
      const atkReactAt = atkHitAt + 460;

      timers.push(window.setTimeout(() => setStage('def_counter_callout'), counterCalloutAt));
      timers.push(window.setTimeout(() => setStage('def_counter_action'), counterActionAt));
      timers.push(window.setTimeout(() => setStage('atk_hit'), atkHitAt));
      timers.push(window.setTimeout(() => setStage('atk_react'), atkReactAt));
    } else {
      timers.push(window.setTimeout(() => setStage('atk_react'), defReactAt + 600));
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
    const fireSec = Math.max(0.25, ev.fireAtMs / 1000);
    const impactSec = Math.max(fireSec + 0.22, (ev.impactAtMs ?? ev.fireAtMs + 480) / 1000);
    const counterFireSec =
      ev.counterDamage > 0
        ? Math.max(impactSec + 0.9, (ev.counterFireAtMs ?? impactSec * 1000 + 1600) / 1000)
        : null;
    const counterHitSec =
      counterFireSec !== null
        ? Math.max(counterFireSec + 0.22, (ev.counterAtMs ?? counterFireSec * 1000 + 460) / 1000)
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

  useEffect(() => {
    if (!ev || !ev.theaterActive || !rootRef.current) {
      return;
    }
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('theater_stage')) {
      return;
    }
    const handle = runBattleTheaterIntroTimeline(rootRef.current);
    return () => handle.cancel();
  }, [ev?.id, ev?.theaterActive]);

  useEffect(() => {
    if (!ev || !ev.theaterActive || !rootRef.current || stage === 'intro') {
      return;
    }
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('theater_stage')) {
      return;
    }
    const handle = runBattleTheaterBeatCue(rootRef.current, stage);
    return () => handle.cancel();
  }, [ev?.id, ev?.theaterActive, stage]);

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

  const atkCoName = ev.attacker.coId ? localizeCoInfo(ev.attacker.coId, locale).name : null;
  const defCoName = ev.defender.coId ? localizeCoInfo(ev.defender.coId, locale).name : null;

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
    stage === 'def_hit' ||
    stage === 'def_react' ||
    stage === 'def_counter_callout' ||
    stage === 'def_counter_action' ||
    stage === 'atk_hit' ||
    stage === 'atk_react';
  const showAtkCounter =
    ev.counterDamage > 0 && (stage === 'atk_hit' || stage === 'atk_react');
  const isAtkFiring = stage === 'atk_action';
  const isDefCounterFiring = stage === 'def_counter_action';
  const isDramaticBurst =
    ev.attackerPowerActive || ev.damageDealt >= 65 || ev.defender.destroyed;

  // 舞台聚光灯焦点：明确突出当前正在发言或行动的一侧
  const focusSide: 'left' | 'right' | 'both' =
    stage === 'atk_callout' || stage === 'atk_action' || stage === 'atk_hit' || stage === 'atk_react'
      ? 'left'
      : stage === 'def_hit' ||
          stage === 'def_react' ||
          stage === 'def_counter_callout' ||
          stage === 'def_counter_action'
        ? 'right'
        : 'both';

  // 当前发言 CO 的专属战斗台词
  const atkSpeechLine =
    stage === 'atk_callout'
      ? pickCoBattleLine(
          ev.attacker.coId,
          isDramaticBurst ? 'attackHeavy' : 'attack',
          locale,
          ev.id
        )
      : stage === 'atk_react'
        ? pickCoBattleLine(
            ev.attacker.coId,
            ev.counterDamage > 0
              ? ev.attacker.destroyed || ev.counterDamage >= 35
                ? 'hurtHeavy'
                : 'hurtLight'
              : 'aftermathWin',
            locale,
            ev.id + 3
          )
        : null;

  const defSpeechLine =
    stage === 'def_react'
      ? pickCoBattleLine(
          ev.defender.coId,
          ev.defender.destroyed || ev.damageDealt >= 40 ? 'hurtHeavy' : 'hurtLight',
          locale,
          ev.id + 1
        )
      : stage === 'def_counter_callout'
        ? pickCoBattleLine(ev.defender.coId, 'counterCallout', locale, ev.id + 2)
        : null;

  const atkPctBefore = Math.max(0, Math.min(100, (ev.attacker.hpBefore / Math.max(1, ev.attacker.maxHp)) * 100));
  const atkPctAfter = Math.max(0, Math.min(100, (ev.attacker.hpAfter / Math.max(1, ev.attacker.maxHp)) * 100));
  const defPctBefore = Math.max(0, Math.min(100, (ev.defender.hpBefore / Math.max(1, ev.defender.maxHp)) * 100));
  const defPctAfter = Math.max(0, Math.min(100, (ev.defender.hpAfter / Math.max(1, ev.defender.maxHp)) * 100));
  const defGhostSettled =
    stage === 'def_react' ||
    stage === 'def_counter_callout' ||
    stage === 'def_counter_action' ||
    stage === 'atk_hit' ||
    stage === 'atk_react';
  const atkGhostSettled = stage === 'atk_react';

  const atkMood = resolveAttackerCoMood(ev, stage);
  const defMood = resolveDefenderCoMood(ev, stage);
  const atkCoUrl = ev.attacker.coId
    ? resolveCoCutoutPortraitUrl(ev.attacker.coId, atkMood)
    : null;
  const defCoUrl = ev.defender.coId
    ? resolveCoCutoutPortraitUrl(ev.defender.coId, defMood)
    : null;
  const destroyedWord = t('combat.destroyed', undefined, locale);

  const isAtkAir = ev.attacker.unitType === 'GUN';
  const isDefAir = ev.defender.unitType === 'GUN';

  const stageSteps: readonly { readonly id: string; readonly label: string; readonly stages: readonly TheaterStage[] }[] =
    ev.counterDamage > 0
      ? [
          { id: 'callout', label: t('combat.stageAtkCallout', undefined, locale), stages: ['intro', 'atk_callout'] },
          { id: 'fire', label: t('combat.stageAtkFire', undefined, locale), stages: ['atk_action'] },
          { id: 'hit', label: t('combat.stageDefHit', undefined, locale), stages: ['def_hit'] },
          { id: 'react', label: t('combat.stageDefReact', undefined, locale), stages: ['def_react'] },
          { id: 'counter', label: t('combat.stageCounterFire', undefined, locale), stages: ['def_counter_callout', 'def_counter_action', 'atk_hit'] },
          { id: 'after', label: t('combat.stageAftermath', undefined, locale), stages: ['atk_react'] }
        ]
      : [
          { id: 'callout', label: t('combat.stageAtkCallout', undefined, locale), stages: ['intro', 'atk_callout'] },
          { id: 'fire', label: t('combat.stageAtkFire', undefined, locale), stages: ['atk_action'] },
          { id: 'hit', label: t('combat.stageDefHit', undefined, locale), stages: ['def_hit'] },
          { id: 'react', label: t('combat.stageDefReact', undefined, locale), stages: ['def_react'] },
          { id: 'after', label: t('combat.stageAftermath', undefined, locale), stages: ['atk_react'] }
        ];
  const activeStepIdx = Math.max(
    0,
    stageSteps.findIndex((s) => s.stages.includes(stage))
  );

  return (
    <div
      ref={rootRef}
      class={`battle-theater-backdrop stage-${stage} focus-${focusSide} weather-${ev.weather}`}
      data-testid="battle-theater-overlay"
      data-theater-stage={stage}
      role="dialog"
      aria-label={`${atkName} vs ${defName}`}
      onClick={props.onDismiss}
    >
      <div
        class={`battle-theater-book ${
          stage === 'def_hit' ? 'is-shake-right' : stage === 'atk_hit' ? 'is-shake-left' : ''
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
                <div
                  class="battle-theater-hp-ghost"
                  style={{ width: `${atkGhostSettled ? atkPctAfter : atkPctBefore}%` }}
                />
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
                <div
                  class="battle-theater-hp-ghost"
                  style={{ width: `${defGhostSettled ? defPctAfter : defPctBefore}%` }}
                />
                <div
                  class={`battle-theater-hp-fill faction-bg-${ev.defender.faction}`}
                  style={{ width: `${showDefImpact ? defPctAfter : defPctBefore}%` }}
                />
              </div>
            </div>
          </div>
        </header>

        {/* 主体对开立体书 2.5D 透视大舞台 */}
        <div class="battle-theater-arena">
          {/* 左侧：进攻方立体书页 */}
          <section
            class={`battle-theater-page is-left weather-${ev.weather} ${
              focusSide === 'right' ? 'is-dimmed' : ''
            } ${stage === 'atk_hit' ? 'is-page-hit' : ''}`}
          >
            <div class="battle-theater-sky" aria-hidden="true">
              <span class="battle-theater-cloud is-c1" />
              <span class="battle-theater-cloud is-c2" />
              <span class="battle-theater-hills" />
            </div>

            <div class="battle-theater-ground" aria-hidden="true">
              <TheaterGroundDeckSvg terrainId={ev.attacker.terrainId} side="left" />
            </div>

            <div class="battle-theater-props" aria-hidden="true">
              {atkProps.map((url, idx) =>
                brokenUrls[url] ? null : (
                  <div key={`atk-prop-${idx}`} class={`battle-theater-prop-wrap is-slot-${idx}`}>
                    <span class="battle-theater-prop-shadow" />
                    <img
                      src={url}
                      alt=""
                      class="battle-theater-prop-img"
                      decoding="async"
                      onError={() => markBroken(url)}
                    />
                  </div>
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
                const isHitSurviving = stage === 'atk_hit' && !isCasualty;
                const wreckAngles = [-34, -56, 26, -62, -40];
                const unitStyle = {
                  left: `${pos.xPct}%`,
                  top: `${isAtkAir ? pos.yPct - 24 : pos.yPct}%`,
                  '--slot-scale': String(pos.scale),
                  '--slot-delay': `${idx * 48}ms`,
                  '--wreck-rot': `${wreckAngles[idx % wreckAngles.length]!}deg`,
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
                    <span class="battle-theater-unit-ao" aria-hidden="true" />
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
            class={`battle-theater-page is-right weather-${ev.weather} ${
              focusSide === 'left' ? 'is-dimmed' : ''
            } ${stage === 'def_hit' ? 'is-page-hit' : ''}`}
          >
            <div class="battle-theater-sky" aria-hidden="true">
              <span class="battle-theater-cloud is-c1" />
              <span class="battle-theater-cloud is-c2" />
              <span class="battle-theater-hills" />
            </div>

            <div class="battle-theater-ground" aria-hidden="true">
              <TheaterGroundDeckSvg terrainId={ev.defender.terrainId} side="right" />
            </div>

            <div class="battle-theater-props" aria-hidden="true">
              {[...defProps].reverse().map((url, idx) =>
                brokenUrls[url] ? null : (
                  <div key={`def-prop-${idx}`} class={`battle-theater-prop-wrap is-right-prop is-slot-${idx}`}>
                    <span class="battle-theater-prop-shadow" />
                    <img
                      src={url}
                      alt=""
                      class="battle-theater-prop-img is-mirrored"
                      decoding="async"
                      onError={() => markBroken(url)}
                    />
                  </div>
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
                const isHitSurviving = stage === 'def_hit' && !isCasualty;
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
                    <span class="battle-theater-unit-ao" aria-hidden="true" />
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

          {/* 左侧进攻方 CO 透明剪纸大立绘 */}
          {atkCoUrl && !brokenUrls[atkCoUrl] && (
            <div
              class={`battle-theater-co is-left ${
                stage === 'atk_callout' || (isAtkFiring && isDramaticBurst) ? 'is-speaking is-power-surge' : ''
              } ${stage === 'atk_react' ? 'is-speaking' : ''} ${
                stage === 'atk_hit' ? 'is-co-shocked' : ''
              } ${focusSide === 'right' ? 'is-co-dim' : ''}`}
              data-testid="battle-theater-co-attacker"
            >
              {(stage === 'atk_callout' || (isAtkFiring && isDramaticBurst)) && (
                <span class="battle-theater-speedburst" aria-hidden="true" />
              )}
              <img
                src={atkCoUrl}
                alt={atkCoName ?? ''}
                class="battle-theater-co-img"
                decoding="async"
                onError={() => markBroken(atkCoUrl)}
              />
            </div>
          )}

          {/* 左侧 CO 漫画风台词气泡（独立锚定在上方开阔蓝天带，绝不遮挡单位与树木！） */}
          {atkSpeechLine && (
            <div
              class={`battle-theater-speech is-left faction-border-${ev.attacker.faction}`}
              data-testid="battle-theater-co-speech-left"
            >
              <div class="battle-theater-speech-head">
                <span class={`battle-theater-speech-name faction-bg-${ev.attacker.faction}`}>
                  {atkCoName}
                </span>
              </div>
              <p class="battle-theater-speech-text">{atkSpeechLine}</p>
            </div>
          )}

          {/* 右侧防御方 CO 透明剪纸大立绘 */}
          {defCoUrl && !brokenUrls[defCoUrl] && (
            <div
              class={`battle-theater-co is-right ${
                stage === 'def_counter_callout' || isDefCounterFiring ? 'is-speaking is-power-surge' : ''
              } ${stage === 'def_react' ? 'is-speaking' : ''} ${
                stage === 'def_hit' ? 'is-co-shocked' : ''
              } ${focusSide === 'left' ? 'is-co-dim' : ''}`}
              data-testid="battle-theater-co-defender"
            >
              {(stage === 'def_counter_callout' || isDefCounterFiring) && (
                <span class="battle-theater-speedburst" aria-hidden="true" />
              )}
              <img
                src={defCoUrl}
                alt={defCoName ?? ''}
                class="battle-theater-co-img"
                decoding="async"
                onError={() => markBroken(defCoUrl)}
              />
            </div>
          )}

          {/* 右侧 CO 漫画风台词气泡（独立锚定在上方开阔蓝天带） */}
          {defSpeechLine && (
            <div
              class={`battle-theater-speech is-right faction-border-${ev.defender.faction}`}
              data-testid="battle-theater-co-speech-right"
            >
              <div class="battle-theater-speech-head is-right">
                <span class={`battle-theater-speech-name faction-bg-${ev.defender.faction}`}>
                  {defCoName}
                </span>
              </div>
              <p class="battle-theater-speech-text">{defSpeechLine}</p>
            </div>
          )}
        </div>

        {/* 底部演出分幕步骤条 + 跳过提示 */}
        <footer class="battle-theater-footer">
          <div class="battle-theater-beat-track" data-testid="battle-theater-beat-indicator">
            <div class="battle-theater-beat-steps">
              {stageSteps.map((step, idx) => (
                <span
                  key={step.id}
                  class={`battle-theater-beat-step ${
                    idx < activeStepIdx
                      ? 'is-done'
                      : idx === activeStepIdx
                        ? 'is-current'
                        : ''
                  }`}
                >
                  {step.label}
                </span>
              ))}
            </div>
          </div>
          <span class="battle-theater-skip-hint">
            {t('combat.theaterSkipHint', undefined, locale)}
          </span>
        </footer>
      </div>
    </div>
  );
}

import { useEffect, useRef } from 'preact/hooks';
import { visualHp } from '../core';
import type { Coord, FactionId, GameState } from '../core/types';
import { UNIT_DEFS } from '../data/units';
import type { LocaleId } from '../i18n';
import { getTerrainSurfaceLayers, getUnitBadgeTopLayers } from '../render/SceneRenderer';
import type { ActionableTargetEntry } from '../render/tacticalFocus';
import { FactionEmblem } from './FactionEmblem';
import { StampIcon } from './StampIcons';

export interface ProjectedCombatPopup {
  readonly id: number;
  readonly coord: Coord;
  readonly text: string;
  readonly tone: 'hit' | 'kill' | 'counter';
  readonly delayMs?: number;
}

export interface ProjectedBoardBadgesProps {
  readonly state: GameState;
  readonly activePlayerFaction: FactionId;
  readonly activePlayerPrimaryCo: string;
  readonly activePlayerSecondaryCo: string | null;
  readonly hasReadyPower: boolean;
  readonly tagReady: boolean;
  readonly isAiTurn: boolean;
  readonly actionableTargets: readonly ActionableTargetEntry[];
  readonly pendingOverridePos: { readonly unitId: string; readonly pos: Coord } | null;
  readonly combatPopups?: readonly ProjectedCombatPopup[];
  readonly uiScale: number;
  readonly locale: LocaleId;
  readonly projectGridToScreen: (
    gx: number,
    gy: number,
    yLayers?: number
  ) => { readonly x: number; readonly y: number };
  readonly subscribeCameraView?: (cb: () => void) => () => void;
}

/**
 * Direct-DOM 屏幕空间投影层：
 * 相机平移/缩放/探视/震动时直接批量写各节点 `style.transform` / `left`/`top`，
 * 实现 0 次 App / MatchHud VDOM 重渲染。
 */
export function ProjectedBoardBadges(props: ProjectedBoardBadgesProps) {
  const {
    state,
    activePlayerFaction,
    activePlayerPrimaryCo,
    activePlayerSecondaryCo,
    hasReadyPower,
    tagReady,
    isAiTurn,
    actionableTargets,
    pendingOverridePos,
    combatPopups,
    uiScale,
    locale,
    projectGridToScreen,
    subscribeCameraView
  } = props;

  const layerRef = useRef<HTMLDivElement | null>(null);
  const projectRef = useRef(projectGridToScreen);
  projectRef.current = projectGridToScreen;

  useEffect(() => {
    if (!subscribeCameraView) return;
    return subscribeCameraView(() => {
      const container = layerRef.current;
      if (!container) return;
      const nodes = container.querySelectorAll<HTMLElement>('[data-proj-gx]');
      const project = projectRef.current;
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i]!;
        const gx = Number(el.dataset.projGx);
        const gy = Number(el.dataset.projGy);
        const yl = Number(el.dataset.projYl);
        const ox = Number(el.dataset.projOx || 0);
        const oy = Number(el.dataset.projOy || 0);
        const proj = project(gx, gy, yl);
        if (el.dataset.projMode === 'pos') {
          el.style.left = `${Math.round(proj.x + ox)}px`;
          el.style.top = `${Math.round(proj.y + oy)}px`;
        } else {
          el.style.transform = `translate3d(${Math.round(proj.x + ox)}px, ${Math.round(proj.y + oy)}px, 0)`;
        }
      }
    });
  }, [subscribeCameraView]);

  const bldgOx = -Math.round(24 * uiScale);
  const bldgOy = -Math.round(14 * uiScale);
  const bossOx = -Math.round(18 * uiScale);
  const bossOy = -Math.round(10 * uiScale);
  const teleOx = -Math.round(28 * uiScale);
  const teleOy = -Math.round(26 * uiScale);

  return (
    <div ref={layerRef} class="projected-layer" aria-hidden="true">
      {!isAiTurn &&
        state.winner === null &&
        actionableTargets
          .filter((t) => t.kind === 'building')
          .map((t) => {
            const terrain = state.tiles[t.coord.y]?.[t.coord.x]?.terrain ?? 'factory';
            const yLayers = getTerrainSurfaceLayers(terrain) + 9;
            const proj = projectGridToScreen(t.coord.x, t.coord.y, yLayers);
            return (
              <span
                key={`bldg-${t.coord.x}-${t.coord.y}`}
                class={`building-ready-pill ${t.isHqSortie ? 'is-hq' : `faction-border-${activePlayerFaction}`}`}
                data-testid={`ready-bldg-${t.coord.x}-${t.coord.y}`}
                data-proj-gx={t.coord.x}
                data-proj-gy={t.coord.y}
                data-proj-yl={yLayers}
                data-proj-ox={bldgOx}
                data-proj-oy={bldgOy}
                style={{
                  transform: `translate3d(${Math.round(proj.x + bldgOx)}px, ${Math.round(proj.y + bldgOy)}px, 0)`
                }}
              >
                <StampIcon kind="star" className="pip-icon" />
                <span>
                  {t.isHqSortie
                    ? locale === 'en-US'
                      ? 'Sortie'
                      : '可出击'
                    : locale === 'en-US'
                      ? 'Build'
                      : '可征用'}
                </span>
              </span>
            );
          })}
      {state.units.map((u) => {
        if (u.loadedInId) return null;
        const pos =
          pendingOverridePos && pendingOverridePos.unitId === u.id ? pendingOverridePos.pos : u.pos;
        const tile = state.tiles[pos.y]?.[pos.x];
        const terrain = tile?.terrain ?? 'plain';
        const def = UNIT_DEFS[u.type];
        const vhp = visualHp(u.hp);

        const bottomYLayers = getTerrainSurfaceLayers(terrain) + 2;
        const topYLayers = getUnitBadgeTopLayers(u.type, terrain);
        const bottomRight = projectGridToScreen(pos.x, pos.y, bottomYLayers);
        const topCenter = projectGridToScreen(pos.x, pos.y, topYLayers);

        const showHp = vhp < 10;
        const showFlag = Boolean(
          tile && tile.captureProgress > 0 && tile.owner !== u.owner && def.canCapture
        );
        const lowSupply =
          u.fuel <= def.maxFuel * 0.25 ||
          (def.maxAmmo !== null && u.ammo !== null && u.ammo <= 1);
        const hasCargo = u.cargoIds.length > 0;
        const coId = u.isCoVehicle;
        const isPrimaryCo = Boolean(coId && state.players[u.owner]?.primaryCo === coId);
        const isPowerChargedCo = Boolean(
          coId &&
            u.owner === state.activePlayer &&
            !isAiTurn &&
            state.winner === null &&
            ((coId === activePlayerPrimaryCo && hasReadyPower) ||
              (coId === activePlayerSecondaryCo && tagReady))
        );
        const isApexElite = !coId && u.type === 'LEV';
        const isActedUnit = u.owner === state.activePlayer && u.acted;
        const showReadyPip =
          u.owner === state.activePlayer && !u.acted && !isAiTurn && state.winner === null;

        return (
          <div key={u.id}>
            {showHp && (
              <span
                class={`unit-hp-badge faction-${state.players[u.owner]?.faction ?? 'crimson'} ${isActedUnit ? 'is-acted' : ''}`}
                data-proj-gx={pos.x}
                data-proj-gy={pos.y}
                data-proj-yl={bottomYLayers}
                data-proj-ox={4}
                data-proj-oy={-8}
                style={{
                  transform: `translate3d(${Math.round(bottomRight.x + 4)}px, ${Math.round(bottomRight.y - 8)}px, 0)`
                }}
              >
                {vhp}
              </span>
            )}
            {(coId || isApexElite || showReadyPip || showFlag || lowSupply || hasCargo) && (
              <div
                class={`unit-top-pips ${isActedUnit && !isPowerChargedCo ? 'is-acted' : ''}`}
                data-proj-gx={pos.x}
                data-proj-gy={pos.y}
                data-proj-yl={topYLayers}
                data-proj-ox={-18}
                data-proj-oy={-18}
                style={{
                  transform: `translate3d(${Math.round(topCenter.x - 18)}px, ${Math.round(topCenter.y - 18)}px, 0)`
                }}
              >
                {showReadyPip && (
                  <span
                    class={`unit-pip is-ready-pip faction-${state.players[u.owner]?.faction ?? 'crimson'}`}
                    data-testid={`ready-unit-${u.id}`}
                  >
                    <FactionEmblem
                      faction={state.players[u.owner]?.faction ?? 'crimson'}
                      className="ready-pip-emblem"
                    />
                  </span>
                )}
                {coId && (
                  <span
                    class={`unit-pip is-co-crown ${isPrimaryCo ? 'is-primary-co' : 'is-secondary-co'} ${isPowerChargedCo ? 'is-power-charged' : ''} faction-bg-${state.players[u.owner]?.faction ?? 'crimson'}`}
                    data-testid={isPowerChargedCo ? `co-power-ready-${coId}` : `co-badge-${coId}`}
                  >
                    <StampIcon kind="star" className="pip-icon" />
                    <span>
                      {locale === 'en-US'
                        ? isPowerChargedCo
                          ? isPrimaryCo
                            ? 'Lead·MAX'
                            : 'Tag·MAX'
                          : isPrimaryCo
                            ? 'Lead'
                            : 'Tag'
                        : isPowerChargedCo
                          ? isPrimaryCo
                            ? '主将·满气'
                            : '副将·满气'
                          : isPrimaryCo
                            ? '主将'
                            : '副将'}
                    </span>
                  </span>
                )}
                {isApexElite && (
                  <span
                    class={`unit-pip is-elite-crest faction-bg-${state.players[u.owner]?.faction ?? 'crimson'}`}
                    data-testid={`elite-badge-${u.id}`}
                  >
                    <StampIcon kind="attack" className="pip-icon" />
                    <span>{locale === 'en-US' ? 'Apex' : '精英'}</span>
                  </span>
                )}
                {showFlag && (
                  <span class="unit-capture-pill" data-testid={`unit-capture-pill-${u.id}`}>
                    <span class="unit-capture-pill-row">
                      <StampIcon kind="capture" className="pip-icon" />
                      <span>{tile!.captureProgress}/20</span>
                    </span>
                    <span class="unit-capture-track">
                      <i
                        class="unit-capture-fill"
                        style={{
                          width: `${Math.min(100, (tile!.captureProgress / 20) * 100)}%`
                        }}
                      />
                    </span>
                  </span>
                )}
                {hasCargo && (
                  <span class="unit-pip is-cargo">
                    <StampIcon kind="load" className="pip-icon" />
                  </span>
                )}
                {lowSupply && (
                  <span class="unit-pip is-warn">
                    <StampIcon kind="warn" className="pip-icon" />
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })}
      {state.boss &&
        state.boss.parts.map((part) => {
          const gx = part.headX + 0.5;
          const gy = state.boss!.railRow;
          const proj = projectGridToScreen(gx, gy, 22);
          const shortName =
            locale === 'en-US'
              ? part.id === 'engine'
                ? 'ENG'
                : part.id === 'boiler'
                  ? 'BLR'
                  : 'GUN'
              : part.id === 'engine'
                ? '头'
                : part.id === 'boiler'
                  ? '锅'
                  : '炮';
          return (
            <span
              key={`boss-car-${part.id}`}
              class={`boss-car-hp-badge ${part.hp <= 0 ? 'is-wreck' : ''}`}
              data-testid={`boss-part-hp-${part.id}`}
              data-proj-gx={gx}
              data-proj-gy={gy}
              data-proj-yl={22}
              data-proj-ox={bossOx}
              data-proj-oy={bossOy}
              style={{
                transform: `translate3d(${Math.round(proj.x + bossOx)}px, ${Math.round(proj.y + bossOy)}px, 0)`
              }}
            >
              {part.hp <= 0
                ? locale === 'en-US'
                  ? `${shortName} KO`
                  : `${shortName} 毁`
                : `${shortName} ${part.hp}`}
            </span>
          );
        })}
      {state.boss?.telegraphCenter && (() => {
        const tc = state.boss.telegraphCenter;
        const tProj = projectGridToScreen(tc.x, tc.y, 10);
        return (
          <span
            class="boss-telegraph-badge"
            data-testid="boss-telegraph-badge"
            data-proj-gx={tc.x}
            data-proj-gy={tc.y}
            data-proj-yl={10}
            data-proj-ox={teleOx}
            data-proj-oy={teleOy}
            style={{
              transform: `translate3d(${Math.round(tProj.x + teleOx)}px, ${Math.round(tProj.y + teleOy)}px, 0)`
            }}
          >
            {locale === 'en-US' ? 'Shelling Next' : '下轮轰炸'}
          </span>
        );
      })()}
      {combatPopups?.map((pop) => {
        const tile = state.tiles[pop.coord.y]?.[pop.coord.x];
        const terrain = tile?.terrain ?? 'plain';
        const yLayers = getTerrainSurfaceLayers(terrain) + 11;
        const proj = projectGridToScreen(pop.coord.x, pop.coord.y, yLayers);
        return (
          <span
            key={pop.id}
            class={`combat-float-tag is-${pop.tone}`}
            data-proj-gx={pop.coord.x}
            data-proj-gy={pop.coord.y}
            data-proj-yl={yLayers}
            data-proj-mode="pos"
            style={{
              left: `${Math.round(proj.x)}px`,
              top: `${Math.round(proj.y)}px`,
              animationDelay: `${pop.delayMs ?? 0}ms`
            }}
          >
            {pop.text}
          </span>
        );
      })}
    </div>
  );
}

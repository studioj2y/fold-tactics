import { useEffect, useState } from 'preact/hooks';
import type { MoveType, TerrainId, UnitTypeId } from '../core/types';
import { getBaseDamage } from '../data/damage';
import { TERRAIN_DEFS } from '../data/terrain';
import { UNIT_DEFS } from '../data/units';
import {
  localizeMoveType,
  localizeTerrainName,
  localizeUnitName,
  t,
  useLocale
} from '../i18n';

export interface TacticalCodexModalProps {
  readonly onClose: () => void;
}

const UNIT_ORDER: readonly UnitTypeId[] = [
  'INF',
  'EXO',
  'SCT',
  'SUP',
  'LT',
  'HOV',
  'WLK',
  'LEV',
  'HOW',
  'KAT',
  'FLK',
  'GUN'
];

const TERRAIN_ORDER: readonly TerrainId[] = [
  'road',
  'plain',
  'forest',
  'mountain',
  'river',
  'mud',
  'drawbridge',
  'pipe_wall',
  'pipe_seam',
  'city',
  'factory',
  'airport',
  'com_tower',
  'hq'
];

const MOVE_TYPES: readonly MoveType[] = ['INF', 'EXO', 'WALK', 'TREAD', 'WHEEL', 'HOVER', 'AIR'];

function damageTierClass(base: number | null): string {
  if (base === null) return 'is-none';
  if (base >= 85) return 'is-lethal';
  if (base >= 50) return 'is-strong';
  if (base >= 20) return 'is-mid';
  return 'is-light';
}

/**
 * 战情手账速查折页（M5.3 + M6.4 双语）：直接从 UNIT_DEFS / DAMAGE_TABLE / TERRAIN_DEFS 动态生成。
 */
export function TacticalCodexModal(props: TacticalCodexModalProps) {
  const locale = useLocale();
  const [tab, setTab] = useState<'matchup' | 'terrain'>('matchup');
  const [selectedUnit, setSelectedUnit] = useState<UnitTypeId>('LT');

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape' || ev.key === 'h' || ev.key === 'H' || ev.key === '?') {
        ev.preventDefault();
        props.onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [props.onClose]);

  const activeDef = UNIT_DEFS[selectedUnit];

  return (
    <div
      class="codex-backdrop"
      data-testid="tactical-codex-modal"
      role="dialog"
      aria-modal="true"
      aria-label={t('codex.title', undefined, locale)}
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) props.onClose();
      }}
    >
      <section class="codex-sheet journal-index-card">
        <header class="codex-header">
          <div class="codex-title-group">
            <span class="badge">{t('codex.badge', undefined, locale)}</span>
            <h2>{t('codex.title', undefined, locale)}</h2>
          </div>
          <div class="codex-tabs">
            <button
              type="button"
              class={`touch-btn ${tab === 'matchup' ? 'is-active' : ''}`}
              data-testid="codex-tab-matchup"
              onClick={() => setTab('matchup')}
            >
              {t('codex.tabMatchup', undefined, locale)}
            </button>
            <button
              type="button"
              class={`touch-btn ${tab === 'terrain' ? 'is-active' : ''}`}
              data-testid="codex-tab-terrain"
              onClick={() => setTab('terrain')}
            >
              {t('codex.tabTerrain', undefined, locale)}
            </button>
            <button
              type="button"
              class="touch-btn"
              data-testid="codex-close-btn"
              onClick={props.onClose}
            >
              {t('codex.close', undefined, locale)}
            </button>
          </div>
        </header>

        {tab === 'matchup' ? (
          <div class="codex-body">
            <div class="codex-unit-strip" data-testid="codex-unit-summary">
              <strong class="codex-unit-name">
                {activeDef.id} · {localizeUnitName(activeDef.id, locale)}
              </strong>
              <span>{t('codex.cost', { cost: activeDef.cost.toLocaleString() }, locale)}</span>
              <span>
                {t(
                  'codex.move',
                  { move: activeDef.move, moveType: localizeMoveType(activeDef.moveType, locale) },
                  locale
                )}
              </span>
              <span>
                {t(
                  'codex.range',
                  {
                    range:
                      activeDef.minRange === activeDef.maxRange
                        ? activeDef.maxRange
                        : `${activeDef.minRange}–${activeDef.maxRange}`
                  },
                  locale
                )}
              </span>
              <span>{t('codex.vision', { vision: activeDef.vision }, locale)}</span>
              <span>{t('codex.fuel', { fuel: activeDef.maxFuel }, locale)}</span>
              <span>{t('codex.ammo', { ammo: activeDef.maxAmmo ?? '∞' }, locale)}</span>
              {activeDef.exertsZoc && <span class="badge">{t('codex.tagZoc', undefined, locale)}</span>}
              {activeDef.canCapture && <span class="badge">{t('codex.tagCapture', undefined, locale)}</span>}
              {activeDef.isIndirect && <span class="badge">{t('codex.tagIndirect', undefined, locale)}</span>}
            </div>

            <div class="codex-table-wrap">
              <table class="codex-matrix" aria-label={t('codex.tabMatchup', undefined, locale)}>
                <thead>
                  <tr>
                    <th class="codex-corner">{t('codex.corner', undefined, locale)}</th>
                    {UNIT_ORDER.map((defId) => (
                      <th
                        key={defId}
                        class={defId === selectedUnit ? 'is-selected' : ''}
                        title={localizeUnitName(defId, locale)}
                        onClick={() => setSelectedUnit(defId)}
                      >
                        {defId}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {UNIT_ORDER.map((atkId) => (
                    <tr key={atkId} class={atkId === selectedUnit ? 'is-selected-row' : ''}>
                      <th
                        class={atkId === selectedUnit ? 'is-selected' : ''}
                        title={localizeUnitName(atkId, locale)}
                        onClick={() => setSelectedUnit(atkId)}
                      >
                        <span class="codex-row-id">{atkId}</span>
                        <span class="codex-row-name">{localizeUnitName(atkId, locale)}</span>
                      </th>
                      {UNIT_ORDER.map((defId) => {
                        const dmg = getBaseDamage(atkId, defId, true);
                        const val = dmg ? dmg.base : null;
                        return (
                          <td
                            key={defId}
                            class={`codex-cell ${damageTierClass(val)} ${
                              atkId === selectedUnit || defId === selectedUnit ? 'is-crosshair' : ''
                            }`}
                            title={`${localizeUnitName(atkId, locale)} → ${localizeUnitName(defId, locale)}: ${
                              val !== null
                                ? `${val}% (${
                                    dmg?.usesAmmo
                                      ? t('codex.primaryWeapon', undefined, locale)
                                      : t('codex.secondaryWeapon', undefined, locale)
                                  })`
                                : t('codex.cantAttack', undefined, locale)
                            }`}
                            onClick={() => setSelectedUnit(atkId)}
                          >
                            {val !== null ? val : '—'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p class="codex-footnote">{t('codex.footnote', undefined, locale)}</p>
          </div>
        ) : (
          <div class="codex-body">
            <div class="codex-table-wrap">
              <table class="codex-terrain-table" aria-label={t('codex.tabTerrain', undefined, locale)}>
                <thead>
                  <tr>
                    <th>{t('codex.terrainCol', undefined, locale)}</th>
                    <th>{t('codex.starsCol', undefined, locale)}</th>
                    <th>{t('codex.traitsCol', undefined, locale)}</th>
                    {MOVE_TYPES.map((mt) => (
                      <th key={mt}>{localizeMoveType(mt, locale)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {TERRAIN_ORDER.map((tid) => {
                    const def = TERRAIN_DEFS[tid];
                    const tags: string[] = [];
                    if (def.capturable) tags.push(t('codex.traitCapturable', undefined, locale));
                    if (def.income > 0) tags.push(`+${def.income}G`);
                    if (def.forestConcealment) tags.push(t('codex.traitForest', undefined, locale));
                    if (def.infantryVisionBonus) {
                      tags.push(t('codex.traitInfVision', { bonus: def.infantryVisionBonus }, locale));
                    }
                    if (def.comTowerVision) {
                      tags.push(t('codex.traitComVision', { vision: def.comTowerVision }, locale));
                    }
                    if (tid === 'pipe_seam') tags.push(t('codex.traitSeam', undefined, locale));
                    if (tid === 'pipe_wall') tags.push(t('codex.traitWall', undefined, locale));
                    return (
                      <tr key={tid}>
                        <th class="codex-terrain-name">{localizeTerrainName(tid, locale)}</th>
                        <td>{def.stars > 0 ? '★'.repeat(def.stars) : '—'}</td>
                        <td class="codex-terrain-tags">
                          {tags.length > 0 ? tags.join(' · ') : t('codex.traitNormal', undefined, locale)}
                        </td>
                        {MOVE_TYPES.map((mt) => {
                          const cost = def.moveCost[mt];
                          return (
                            <td key={mt} class={cost === null ? 'is-none' : cost >= 3 ? 'is-heavy' : ''}>
                              {cost === null ? t('codex.impassable', undefined, locale) : cost}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

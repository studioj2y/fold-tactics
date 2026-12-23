import { useEffect, useState } from 'preact/hooks';
import type { MoveType, TerrainId, UnitTypeId } from '../core/types';
import { getBaseDamage } from '../data/damage';
import { TERRAIN_DEFS } from '../data/terrain';
import { UNIT_DEFS } from '../data/units';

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

const MOVE_TYPE_LABELS: ReadonlyArray<{ readonly id: MoveType; readonly label: string }> = [
  { id: 'INF', label: '步兵' },
  { id: 'EXO', label: '外骨骼' },
  { id: 'WALK', label: '步行' },
  { id: 'TREAD', label: '履带' },
  { id: 'WHEEL', label: '轮胎' },
  { id: 'HOVER', label: '气垫' },
  { id: 'AIR', label: '空中' }
];

function damageTierClass(base: number | null): string {
  if (base === null) return 'is-none';
  if (base >= 85) return 'is-lethal';
  if (base >= 50) return 'is-strong';
  if (base >= 20) return 'is-mid';
  return 'is-light';
}

/**
 * 战情手账速查折页（M5.3）：直接从 UNIT_DEFS / DAMAGE_TABLE / TERRAIN_DEFS 动态生成，零重复配置。
 */
export function TacticalCodexModal(props: TacticalCodexModalProps) {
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
      aria-label="兵种克制与地形速查折页"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) props.onClose();
      }}
    >
      <section class="codex-sheet journal-index-card">
        <header class="codex-header">
          <div class="codex-title-group">
            <span class="badge">手账速查</span>
            <h2>战地克制与地形折页</h2>
          </div>
          <div class="codex-tabs">
            <button
              type="button"
              class={`touch-btn ${tab === 'matchup' ? 'is-active' : ''}`}
              data-testid="codex-tab-matchup"
              onClick={() => setTab('matchup')}
            >
              兵种克制矩阵
            </button>
            <button
              type="button"
              class={`touch-btn ${tab === 'terrain' ? 'is-active' : ''}`}
              data-testid="codex-tab-terrain"
              onClick={() => setTab('terrain')}
            >
              地形与移动开销
            </button>
            <button
              type="button"
              class="touch-btn"
              data-testid="codex-close-btn"
              onClick={props.onClose}
            >
              收起 (Esc)
            </button>
          </div>
        </header>

        {tab === 'matchup' ? (
          <div class="codex-body">
            <div class="codex-unit-strip" data-testid="codex-unit-summary">
              <strong class="codex-unit-name">
                {activeDef.id} · {activeDef.name}
              </strong>
              <span>造价 {activeDef.cost.toLocaleString()}G</span>
              <span>移动 {activeDef.move} ({MOVE_TYPE_LABELS.find((m) => m.id === activeDef.moveType)?.label ?? activeDef.moveType})</span>
              <span>射程 {activeDef.minRange === activeDef.maxRange ? activeDef.maxRange : `${activeDef.minRange}–${activeDef.maxRange}`}</span>
              <span>视野 {activeDef.vision}</span>
              <span>燃料 {activeDef.maxFuel}</span>
              <span>弹药 {activeDef.maxAmmo ?? '∞'}</span>
              {activeDef.exertsZoc && <span class="badge">ZoC 压制</span>}
              {activeDef.canCapture && <span class="badge">可占领</span>}
              {activeDef.isIndirect && <span class="badge">曲射</span>}
            </div>

            <div class="codex-table-wrap">
              <table class="codex-matrix" aria-label="12兵种基础伤害克制矩阵">
                <thead>
                  <tr>
                    <th class="codex-corner">攻 \ 守</th>
                    {UNIT_ORDER.map((defId) => (
                      <th
                        key={defId}
                        class={defId === selectedUnit ? 'is-selected' : ''}
                        title={UNIT_DEFS[defId].name}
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
                        title={UNIT_DEFS[atkId].name}
                        onClick={() => setSelectedUnit(atkId)}
                      >
                        <span class="codex-row-id">{atkId}</span>
                        <span class="codex-row-name">{UNIT_DEFS[atkId].name}</span>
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
                            title={`${UNIT_DEFS[atkId].name} → ${UNIT_DEFS[defId].name}: ${
                              val !== null ? `${val}%${dmg?.usesAmmo ? ' (主炮)' : ' (副武器)'}` : '无法攻击'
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
            <p class="codex-footnote">
              数值为满血无地形/CO加成下的基础伤害百分比（红 ≥85% · 琥珀 50–84% · 绿 20–49%）；点击任意行或列可高亮核对。
            </p>
          </div>
        ) : (
          <div class="codex-body">
            <div class="codex-table-wrap">
              <table class="codex-terrain-table" aria-label="地形防御与各移动类型消耗表">
                <thead>
                  <tr>
                    <th>地形</th>
                    <th>防星</th>
                    <th>特性</th>
                    {MOVE_TYPE_LABELS.map((m) => (
                      <th key={m.id}>{m.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {TERRAIN_ORDER.map((tid) => {
                    const def = TERRAIN_DEFS[tid];
                    const tags: string[] = [];
                    if (def.capturable) tags.push('可占领');
                    if (def.income > 0) tags.push(`+${def.income}G`);
                    if (def.forestConcealment) tags.push('林雾隐蔽');
                    if (def.infantryVisionBonus) tags.push(`步兵视野+${def.infantryVisionBonus}`);
                    if (def.comTowerVision) tags.push(`电塔视野${def.comTowerVision}`);
                    if (tid === 'pipe_seam') tags.push('可击破通道');
                    if (tid === 'pipe_wall') tags.push('不可通行屏障');
                    return (
                      <tr key={tid}>
                        <th class="codex-terrain-name">{def.name}</th>
                        <td>{def.stars > 0 ? '★'.repeat(def.stars) : '—'}</td>
                        <td class="codex-terrain-tags">{tags.length > 0 ? tags.join(' · ') : '常规'}</td>
                        {MOVE_TYPE_LABELS.map((m) => {
                          const cost = def.moveCost[m.id];
                          return (
                            <td key={m.id} class={cost === null ? 'is-none' : cost >= 3 ? 'is-heavy' : ''}>
                              {cost === null ? '禁' : cost}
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

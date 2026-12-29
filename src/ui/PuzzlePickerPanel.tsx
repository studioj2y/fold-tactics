import { PUZZLE_ENTRIES } from '../data/puzzles';
import { localizePuzzleMeta, useLocale, useNarrativePack } from '../i18n';
import { isPuzzleAllowedInBuild, isWebDemoBuild } from '../platform/buildTarget';
import type { PuzzleProgressMap } from './puzzleProgress';

export interface PuzzlePickerPanelProps {
  readonly progress: PuzzleProgressMap;
  readonly onStartPuzzle: (puzzleId: string) => void;
}

const TIERS = [
  { id: 'basic', zh: '基础篇 · 兵种克制与 ZOC', en: 'Basic · Counters & ZOC' },
  { id: 'advanced', zh: '进阶篇 · 补给、破壁与侦察', en: 'Advanced · Logistics & Breach' },
  { id: 'master', zh: '大师篇 · 王牌座驾与协同绝杀', en: 'Master · CO Vehicles & Combos' }
] as const;

export function PuzzlePickerPanel({ progress, onStartPuzzle }: PuzzlePickerPanelProps) {
  const locale = useLocale();
  const narrativePack = useNarrativePack(locale);
  const solvedCount = PUZZLE_ENTRIES.filter((p) => Boolean(progress[p.spec.id])).length;

  return (
    <div class="puzzle-picker-shell" data-testid="puzzle-picker-panel">
      <div class="puzzle-picker-header">
        <div>
          <strong>{locale === 'en-US' ? 'Foldout Tactical Puzzles' : '折页战术残局谜题'}</strong>
          <small>
            {locale === 'en-US'
              ? 'Deterministic 0-luck 1–3 turn tactical challenges'
              : '固定 0 幸运 · 1–3 回合精巧制胜残局'}
          </small>
        </div>
        <span class="campaign-rank-pill rank-s" data-testid="puzzle-solved-counter">
          {locale === 'en-US' ? `Solved ${solvedCount} / 20` : `已解开 ${solvedCount} / 20`}
        </span>
      </div>

      <div class="puzzle-tier-list">
        {TIERS.map((tier) => {
          const items = PUZZLE_ENTRIES.filter((p) => p.spec.puzzle?.tier === tier.id);
          return (
            <section key={tier.id} class="puzzle-tier-section">
              <h4 class="puzzle-tier-title">{locale === 'en-US' ? tier.en : tier.zh}</h4>
              <div class="puzzle-grid">
                {items.map((entry) => {
                  const localized = localizePuzzleMeta(
                    entry.spec.id,
                    entry.spec.name,
                    entry.spec.puzzle!,
                    locale,
                    narrativePack
                  );
                  const meta = localized.meta;
                  const solved = Boolean(progress[entry.spec.id]);
                  const demoLocked = isWebDemoBuild() && !isPuzzleAllowedInBuild(entry.spec.id, true);
                  return (
                    <button
                      key={entry.spec.id}
                      type="button"
                      disabled={demoLocked}
                      class={`touch-btn puzzle-card-btn ${solved ? 'is-solved' : ''} ${demoLocked ? 'is-locked' : ''}`}
                      data-testid={`start-${entry.spec.id}`}
                      onClick={() => !demoLocked && onStartPuzzle(entry.spec.id)}
                    >
                      <div class="puzzle-card-top">
                        <span class="badge faction-bg-crimson">{meta.code}</span>
                        <span class="puzzle-tag">
                          {demoLocked
                            ? locale === 'en-US'
                              ? 'Full Edition'
                              : '完整版开放'
                            : meta.mechanicTag}
                        </span>
                        <span class={`puzzle-status ${solved ? 'is-done' : ''}`}>
                          {demoLocked
                            ? '🔒'
                            : solved
                              ? locale === 'en-US'
                                ? '★ Solved'
                                : '★ 已破局'
                              : locale === 'en-US'
                                ? `${meta.turnLimit}T`
                                : `${meta.turnLimit} 回合`}
                        </span>
                      </div>
                      <strong>{localized.name}</strong>
                      <small>{meta.objectiveSummary}</small>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

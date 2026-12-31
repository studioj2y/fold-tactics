import { useState } from 'preact/hooks';
import type { MatchRulesConfig, UnitTypeId, WeatherType } from '../core/types';
import { UNIT_DEFS } from '../data/units';
import { useLocale } from '../i18n';

export interface CustomRulesPanelProps {
  readonly rules: MatchRulesConfig;
  readonly onChange: (next: MatchRulesConfig) => void;
}

const ALL_UNIT_TYPES: readonly UnitTypeId[] = [
  'INF', 'EXO', 'SCT', 'SUP', 'LT', 'HOV', 'WLK', 'LEV', 'HOW', 'KAT', 'FLK', 'GUN'
];

const WEATHER_OPTIONS: ReadonlyArray<{ readonly value: WeatherType | ''; readonly zh: string; readonly en: string }> = [
  { value: '', zh: '地图默认', en: 'Map Default' },
  { value: 'clear', zh: '晴朗', en: 'Clear' },
  { value: 'acid_rain', zh: '酸雨', en: 'Acid Rain' },
  { value: 'smog', zh: '煤烟', en: 'Smog' },
  { value: 'blizzard', zh: '暴风雪', en: 'Blizzard' },
  { value: 'sandstorm', zh: '沙尘', en: 'Sandstorm' },
  { value: 'thunderstorm', zh: '雷暴', en: 'Storm' }
];

export function hasCustomSkirmishRules(rules: MatchRulesConfig): boolean {
  return Boolean(
    rules.startingFunds !== undefined ||
      (rules.incomeMultiplier !== undefined && rules.incomeMultiplier !== 1) ||
      (rules.maxDays !== undefined && rules.maxDays !== null) ||
      (rules.weatherOverride !== undefined && rules.weatherOverride !== null) ||
      rules.coPowersDisabled ||
      rules.fixedZeroLuck ||
      rules.closingFrontline ||
      (rules.bannedUnits && rules.bannedUnits.length > 0)
  );
}

export function CustomRulesPanel({ rules, onChange }: CustomRulesPanelProps) {
  const locale = useLocale();
  const [expanded, setExpanded] = useState(false);
  const isCustom = hasCustomSkirmishRules(rules);
  const banned = rules.bannedUnits ?? [];

  const toggleBan = (ut: UnitTypeId): void => {
    const next = banned.includes(ut) ? banned.filter((x) => x !== ut) : [...banned, ut];
    onChange({ ...rules, bannedUnits: next });
  };

  return (
    <div class="custom-rules-box" data-testid="custom-rules-panel">
      <div class="custom-rules-head">
        <button
          type="button"
          class={`touch-btn custom-rules-toggle ${isCustom ? 'is-active' : ''}`}
          data-testid="custom-rules-toggle-btn"
          onClick={() => setExpanded((v) => !v)}
        >
          {locale === 'en-US'
            ? `Custom Rules${isCustom ? ' (Active)' : ''} ${expanded ? '▲' : '▼'}`
            : `自定义规则${isCustom ? '（已修改）' : ''} ${expanded ? '▲' : '▼'}`}
        </button>
        {isCustom && (
          <button
            type="button"
            class="touch-btn custom-rules-reset"
            data-testid="custom-rules-reset-btn"
            onClick={() => onChange({})}
          >
            {locale === 'en-US' ? 'Reset' : '恢复默认'}
          </button>
        )}
      </div>

      {expanded && (
        <div class="custom-rules-body" data-testid="custom-rules-body">
          <div class="custom-rules-row">
            <label>{locale === 'en-US' ? 'Starting Funds' : '初始资金'}</label>
            <div class="custom-rules-chips">
              {(
                [
                  { label: locale === 'en-US' ? 'Default' : '默认', val: undefined },
                  { label: '0G', val: 0 },
                  { label: '5k', val: 5000 },
                  { label: '10k', val: 10000 },
                  { label: '20k', val: 20000 }
                ] as const
              ).map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  class={`touch-btn rule-chip ${rules.startingFunds === opt.val ? 'is-active' : ''}`}
                  onClick={() => onChange({ ...rules, startingFunds: opt.val })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div class="custom-rules-row">
            <label>{locale === 'en-US' ? 'City Tax' : '城市税率'}</label>
            <div class="custom-rules-chips">
              {([0.5, 1, 1.5, 2] as const).map((mult) => (
                <button
                  key={mult}
                  type="button"
                  class={`touch-btn rule-chip ${(rules.incomeMultiplier ?? 1) === mult ? 'is-active' : ''}`}
                  onClick={() => onChange({ ...rules, incomeMultiplier: mult })}
                >
                  {mult}×
                </button>
              ))}
            </div>
          </div>

          <div class="custom-rules-row">
            <label>{locale === 'en-US' ? 'Day Limit' : '回合上限'}</label>
            <div class="custom-rules-chips">
              {(
                [
                  { label: locale === 'en-US' ? 'None' : '无限', val: null },
                  { label: '12D', val: 12 },
                  { label: '16D', val: 16 },
                  { label: '24D', val: 24 }
                ] as const
              ).map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  class={`touch-btn rule-chip ${(rules.maxDays ?? null) === opt.val ? 'is-active' : ''}`}
                  onClick={() => onChange({ ...rules, maxDays: opt.val })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div class="custom-rules-row">
            <label>{locale === 'en-US' ? 'Weather' : '固定天气'}</label>
            <div class="custom-rules-chips">
              {WEATHER_OPTIONS.map((w) => (
                <button
                  key={w.value || 'default'}
                  type="button"
                  class={`touch-btn rule-chip ${(rules.weatherOverride ?? '') === w.value ? 'is-active' : ''}`}
                  onClick={() =>
                    onChange({
                      ...rules,
                      weatherOverride: w.value === '' ? null : w.value
                    })
                  }
                >
                  {locale === 'en-US' ? w.en : w.zh}
                </button>
              ))}
            </div>
          </div>

          <div class="custom-rules-row">
            <label>{locale === 'en-US' ? 'Modifiers' : '进阶开关'}</label>
            <div class="custom-rules-chips">
              <button
                type="button"
                class={`touch-btn rule-chip ${rules.coPowersDisabled ? 'is-active' : ''}`}
                data-testid="rule-toggle-no-co"
                onClick={() => onChange({ ...rules, coPowersDisabled: !rules.coPowersDisabled })}
              >
                {locale === 'en-US'
                  ? `CO Powers: ${rules.coPowersDisabled ? 'Off' : 'On'}`
                  : `CO 技能：${rules.coPowersDisabled ? '禁用(纯兵棋)' : '开启'}`}
              </button>
              <button
                type="button"
                class={`touch-btn rule-chip ${rules.fixedZeroLuck ? 'is-active' : ''}`}
                data-testid="rule-toggle-zero-luck"
                onClick={() => onChange({ ...rules, fixedZeroLuck: !rules.fixedZeroLuck })}
              >
                {locale === 'en-US'
                  ? `Luck: ${rules.fixedZeroLuck ? '0% Fixed' : 'Standard'}`
                  : `幸运值：${rules.fixedZeroLuck ? '固定 0 幸运' : '标准随机'}`}
              </button>
              <button
                type="button"
                class={`touch-btn rule-chip ${rules.closingFrontline ? 'is-active' : ''}`}
                data-testid="rule-toggle-closing-frontline"
                title={
                  locale === 'en-US'
                    ? 'From Day 5, soot rings close inward every 3 days (1-day telegraph, -15 HP erosion, min 10 HP)'
                    : '第 5 回合起每 3 回合向外圈合围煤烟警戒带（提前 1 天预告，滞留 -15 HP，最低留 10 HP）'
                }
                onClick={() => onChange({ ...rules, closingFrontline: !rules.closingFrontline })}
              >
                {locale === 'en-US'
                  ? `Closing Space: ${rules.closingFrontline ? 'On' : 'Off'}`
                  : `铁幕合围：${rules.closingFrontline ? '开启（第5天起缩圈）' : '关闭'}`}
              </button>
            </div>
          </div>

          <div class="custom-rules-row">
            <label>{locale === 'en-US' ? 'Ban Pool' : '兵种禁用池'}</label>
            <div class="custom-rules-chips">
              {ALL_UNIT_TYPES.map((ut) => {
                const isBanned = banned.includes(ut);
                return (
                  <button
                    key={ut}
                    type="button"
                    title={UNIT_DEFS[ut].name}
                    class={`touch-btn rule-chip ${isBanned ? 'is-banned' : ''}`}
                    data-testid={`rule-ban-${ut}`}
                    onClick={() => toggleBan(ut)}
                  >
                    {isBanned ? `✕ ${ut}` : ut}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

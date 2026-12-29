import { useRef, useState } from 'preact/hooks';
import {
  ACHIEVEMENTS,
  localizeAchievement,
  type AchievementCategory,
  type AchievementId
} from '../core/achievements';
import { useLocale } from '../i18n';
import {
  exportFoldSaveFile,
  isTauriRuntime,
  type ProfileSlotData,
  type SaveSlotId
} from '../platform/platformBridge';
import { StampIcon } from './StampIcons';

export interface ProfileSlotsModalProps {
  readonly openTab: 'slots' | 'achievements';
  readonly activeSlotId: SaveSlotId;
  readonly slots: readonly ProfileSlotData[];
  readonly onSwitchSlot: (slotId: SaveSlotId) => void;
  readonly onResetSlot: (slotId: SaveSlotId) => void;
  readonly onImportFoldSave: (rawJson: string, targetSlotId: SaveSlotId) => {
    readonly ok: boolean;
    readonly error?: string;
  };
  readonly onClose: () => void;
}

const CATEGORY_TABS: readonly {
  readonly id: 'all' | AchievementCategory;
  readonly zh: string;
  readonly en: string;
}[] = [
  { id: 'all', zh: '全部 (30)', en: 'All (30)' },
  { id: 'campaign', zh: '战役', en: 'Campaign' },
  { id: 'mastery', zh: '精通', en: 'Mastery' },
  { id: 'combat', zh: '实战', en: 'Combat' },
  { id: 'endgame', zh: '终局', en: 'Endgame' },
  { id: 'archive', zh: '手账', en: 'Archive' }
];

export function ProfileSlotsModal(props: ProfileSlotsModalProps) {
  const locale = useLocale();
  const isEn = locale === 'en-US';
  const [tab, setTab] = useState<'slots' | 'achievements'>(props.openTab);
  const [achFilter, setAchFilter] = useState<'all' | AchievementCategory>('all');
  const [statusMsg, setStatusMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [confirmResetId, setConfirmResetId] = useState<SaveSlotId | null>(null);
  const [importTargetSlot, setImportTargetSlot] = useState<SaveSlotId>(props.activeSlotId);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeSlot = props.slots.find((s) => s.slotId === props.activeSlotId) ?? props.slots[0]!;
  const unlockedSet = new Set<AchievementId>(activeSlot.achievements);
  const filteredAchievements =
    achFilter === 'all' ? ACHIEVEMENTS : ACHIEVEMENTS.filter((a) => a.category === achFilter);

  const handleExport = async (slot: ProfileSlotData): Promise<void> => {
    const ok = await exportFoldSaveFile(slot);
    setStatusMsg({
      tone: ok ? 'ok' : 'err',
      text: ok
        ? isEn
          ? `Exported ${slot.label} as .foldsave!`
          : `已导出「${slot.label}」为 .foldsave 便携存档！`
        : isEn
          ? 'Export failed in this environment.'
          : '当前环境导出失败。'
    });
  };

  const triggerImportFor = (slotId: SaveSlotId): void => {
    setImportTargetSlot(slotId);
    fileInputRef.current?.click();
  };

  const handleFileChange = (ev: Event): void => {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = props.onImportFoldSave(text, importTargetSlot);
      if (res.ok) {
        setStatusMsg({
          tone: 'ok',
          text: isEn
            ? `Imported .foldsave cleanly into ${importTargetSlot.replace('_', ' ').toUpperCase()}!`
            : `已将 .foldsave 档案无损导入至存档槽 ${importTargetSlot.slice(-1)}！`
        });
      } else {
        setStatusMsg({
          tone: 'err',
          text: isEn
            ? `Import rejected: ${res.error ?? 'Invalid file'}`
            : `导入失败：${res.error ?? '存档校验未通过'}`
        });
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      class="modal-backdrop"
      data-testid="profile-slots-modal"
      onClick={props.onClose}
    >
      <div
        class="modal-card journal-casefile profile-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div class="modal-header">
          <span class="launcher-header-title">
            <span class="badge faction-bg-crimson">
              {isTauriRuntime() ? (isEn ? 'DESKTOP' : '独立客户端') : 'PROFILE'}
            </span>
            <span>
              {isEn ? 'Save Ledger & Rubber-Stamp Trophies' : '战地存档簿 · 橡胶印章成就'}
            </span>
          </span>
          <button
            type="button"
            class="touch-btn"
            data-testid="profile-modal-close-btn"
            aria-label={isEn ? 'Close' : '关闭'}
            onClick={props.onClose}
          >
            <StampIcon kind="cancel" />
          </button>
        </div>

        <div class="profile-tab-bar">
          <button
            type="button"
            class={`touch-btn ${tab === 'slots' ? 'is-active' : ''}`}
            data-testid="profile-tab-slots"
            onClick={() => {
              setTab('slots');
              setStatusMsg(null);
            }}
          >
            {isEn ? 'Save Slots (3) & .foldsave' : '三槽存档与 .foldsave 互通'}
          </button>
          <button
            type="button"
            class={`touch-btn ${tab === 'achievements' ? 'is-active' : ''}`}
            data-testid="profile-tab-achievements"
            onClick={() => {
              setTab('achievements');
              setStatusMsg(null);
            }}
          >
            {isEn
              ? `Stamp Achievements (${activeSlot.achievements.length}/30)`
              : `印章成就 (${activeSlot.achievements.length}/30)`}
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".foldsave,.json"
          style={{ display: 'none' }}
          data-testid="foldsave-file-input"
          onChange={handleFileChange}
        />

        {tab === 'slots' && statusMsg && (
          <div
            class={`profile-status-banner is-${statusMsg.tone}`}
            data-testid="profile-status-banner"
          >
            {statusMsg.text}
          </div>
        )}

        {tab === 'slots' ? (
          <div class="profile-slots-grid" data-testid="profile-slots-list">
            {props.slots.map((slot, idx) => {
              const isActive = slot.slotId === props.activeSlotId;
              const cleared = Object.keys(slot.campaignProgress).length;
              const sRanks = Object.values(slot.campaignProgress).filter(
                (r) => r.bestRank === 'S'
              ).length;
              const puzzles = Object.keys(slot.puzzleProgress).length;
              const updatedText =
                slot.updatedAt > 0
                  ? new Date(slot.updatedAt).toLocaleString()
                  : isEn
                    ? 'Empty Slot'
                    : '空白存档槽';

              return (
                <div
                  key={slot.slotId}
                  class={`profile-slot-card ${isActive ? 'is-active' : ''}`}
                  data-testid={`save-slot-card-${slot.slotId}`}
                >
                  <div class="profile-slot-head">
                    <div>
                      <span class={`badge ${isActive ? 'faction-bg-crimson' : 'faction-bg-soot'}`}>
                        {isEn ? `SLOT ${idx + 1}` : `槽位 ${idx + 1}`}
                      </span>
                      <strong class="profile-slot-title">
                        {isEn ? `Field Ledger #${idx + 1}` : `战地手账 #${idx + 1}`}
                      </strong>
                    </div>
                    {isActive && (
                      <span class="profile-active-chip">
                        {isEn ? 'Active' : '当前使用'}
                      </span>
                    )}
                  </div>

                  <div class="profile-slot-stats">
                    <span>
                      {isEn ? `Campaign ${cleared}/11` : `战役 ${cleared}/11`}
                    </span>
                    <span>{isEn ? `S-Rank ${sRanks}` : `S 级 ${sRanks}`}</span>
                    <span>{isEn ? `Puzzles ${puzzles}/20` : `残局 ${puzzles}/20`}</span>
                    <span>
                      {isEn
                        ? `Stamps ${slot.achievements.length}/30`
                        : `印章 ${slot.achievements.length}/30`}
                    </span>
                  </div>
                  <small class="profile-slot-time">{updatedText}</small>

                  <div class="profile-slot-actions">
                    {!isActive && (
                      <button
                        type="button"
                        class="touch-btn is-active"
                        data-testid={`switch-slot-${slot.slotId}`}
                        onClick={() => {
                          props.onSwitchSlot(slot.slotId);
                          setStatusMsg({
                            tone: 'ok',
                            text: isEn
                              ? `Switched to Slot ${idx + 1}.`
                              : `已切换至存档槽 #${idx + 1}。`
                          });
                        }}
                      >
                        {isEn ? 'Load Slot' : '切换载入'}
                      </button>
                    )}
                    <button
                      type="button"
                      class="touch-btn"
                      data-testid={`export-slot-${slot.slotId}`}
                      onClick={() => void handleExport(slot)}
                    >
                      {isEn ? 'Export .foldsave' : '导出 .foldsave'}
                    </button>
                    <button
                      type="button"
                      class="touch-btn"
                      data-testid={`import-slot-${slot.slotId}`}
                      onClick={() => triggerImportFor(slot.slotId)}
                    >
                      {isEn ? 'Import .foldsave' : '导入 .foldsave'}
                    </button>
                    {confirmResetId === slot.slotId ? (
                      <button
                        type="button"
                        class="touch-btn is-danger"
                        data-testid={`confirm-reset-slot-${slot.slotId}`}
                        onClick={() => {
                          props.onResetSlot(slot.slotId);
                          setConfirmResetId(null);
                          setStatusMsg({
                            tone: 'ok',
                            text: isEn ? `Cleared Slot ${idx + 1}.` : `已清空存档槽 #${idx + 1}。`
                          });
                        }}
                      >
                        {isEn ? 'Confirm Wipe?' : '确认清空?'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        class="touch-btn"
                        data-testid={`reset-slot-${slot.slotId}`}
                        onClick={() => setConfirmResetId(slot.slotId)}
                      >
                        {isEn ? 'Clear' : '清空'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            <p class="profile-foldsave-note">
              {isEn
                ? 'Portable .foldsave files include a checksum and carry your Campaign, Puzzles, Interludes & Stamps seamlessly between the Web Demo and the Standalone Desktop Edition.'
                : '.foldsave 便携存档内置校验和，可将你在 Web 免费试玩 Demo 中的序章、谜题、幕间与印章成就无损继承至独立客户端正式版。'}
            </p>
          </div>
        ) : (
          <div class="achievements-shell" data-testid="achievements-panel">
            <div class="achievements-filter-bar">
              {CATEGORY_TABS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  class={`touch-btn ${achFilter === cat.id ? 'is-active' : ''}`}
                  data-testid={`ach-filter-${cat.id}`}
                  onClick={() => setAchFilter(cat.id)}
                >
                  {isEn ? cat.en : cat.zh}
                </button>
              ))}
            </div>
            <div class="achievements-grid">
              {filteredAchievements.map((ach) => {
                const earned = unlockedSet.has(ach.id);
                const loc = localizeAchievement(ach.id, locale);
                return (
                  <div
                    key={ach.id}
                    class={`achievement-card ${earned ? 'is-earned' : 'is-locked'} tone-${ach.sealTone}`}
                    data-testid={`achievement-item-${ach.id}`}
                  >
                    <div class={`achievement-seal-disc tone-${ach.sealTone}`}>
                      <StampIcon kind={earned ? 'star' : 'lock'} />
                    </div>
                    <div class="achievement-copy">
                      <strong>{loc.title}</strong>
                      <small>{loc.desc}</small>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

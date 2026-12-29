import { useState } from 'preact/hooks';
import { useLocale } from '../i18n';
import { exportFoldSaveFile, type ProfileSlotData } from '../platform/platformBridge';
import { StampIcon } from './StampIcons';

export interface DemoCompleteModalProps {
  readonly activeSlot: ProfileSlotData;
  readonly onPlayDemoSkirmish: () => void;
  readonly onClose: () => void;
}

/**
 * Web 免费试玩 Demo 通关 0-3 后的立体书转化纪念页：
 * 支持一键导出 `.foldsave` 进度无缝继承至独立客户端 v1.0 正式版。
 */
export function DemoCompleteModal({
  activeSlot,
  onPlayDemoSkirmish,
  onClose
}: DemoCompleteModalProps) {
  const locale = useLocale();
  const isEn = locale === 'en-US';
  const [exported, setExported] = useState(false);

  const handleExport = async (): Promise<void> => {
    const ok = await exportFoldSaveFile(activeSlot);
    if (ok) {
      setExported(true);
    }
  };

  return (
    <div class="modal-backdrop" data-testid="demo-complete-modal" onClick={onClose}>
      <div
        class="modal-card journal-casefile demo-complete-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div class="demo-complete-ribbon">
          <span class="badge faction-bg-crimson">
            {isEn ? 'WEB DEMO COMPLETE' : '试玩版序章通关'}
          </span>
          <span class="badge faction-bg-amber">
            {isEn ? 'VOLUME I STANDALONE' : '第一卷独立正式版'}
          </span>
        </div>

        <h2 class="demo-complete-title">
          {isEn
            ? 'Thank You for Playing the Foldout Tactics Demo!'
            : '感谢试玩《折页战记》序章！'}
        </h2>
        <p class="demo-complete-lead">
          {isEn
            ? 'The Four Nations stand at the brink of war—continue straight from Mission 1-1 in the Standalone PC / Steam Deck Edition with all your Prologue seals intact.'
            : '序章风波已定，四国合流与「雷鸣号」铁道决战正待展开——导出你的 .foldsave 进度文件，即可在独立客户端正式版中零损失接续第 1-1 关！'}
        </p>

        <ul class="demo-feature-list">
          <li>
            <StampIcon kind="star" className="inline-stamp" />
            <span>
              {isEn
                ? 'Full Volume I Campaign: 11 handcrafted missions + 12 storybook interludes + Rail Behemoth finale'
                : '完整第一卷《煤烟与白羽》：11 关精修主线 + 12 段绘本幕间 + 铁道巨炮决战'}
            </span>
          </li>
          <li>
            <StampIcon kind="star" className="inline-stamp" />
            <span>
              {isEn
                ? 'Endgame Trio: 16 War Room maps + Custom Rules, 20 Tactical Puzzles & Replay Theater'
                : '买断制耐玩终局：16 张战情室地图 + 自定义规则、20 关折页残局与录像回放机'}
            </span>
          </li>
          <li>
            <StampIcon kind="star" className="inline-stamp" />
            <span>
              {isEn
                ? 'Native Offline Desktop Client: Steam Deck Verified 1280×800, Gamepad support & 30 Stamp Achievements'
                : '独立离线客户端：原生手柄与 Steam Deck 1280×800 适配、三槽存档与 30 项印章成就'}
            </span>
          </li>
        </ul>

        <div class="demo-complete-actions">
          <button
            type="button"
            class="touch-btn is-active demo-export-btn"
            data-testid="demo-export-foldsave-btn"
            onClick={() => void handleExport()}
          >
            <StampIcon kind="capture" />
            <span>
              {exported
                ? isEn
                  ? '.foldsave Exported! Ready for Full Version'
                  : '已导出 .foldsave！可随时导入正式版'
                : isEn
                  ? 'Export .foldsave Progress'
                  : '一键导出 .foldsave 继承存档'}
            </span>
          </button>
          <button
            type="button"
            class="touch-btn"
            data-testid="demo-skirmish-btn"
            onClick={onPlayDemoSkirmish}
          >
            {isEn ? 'Play Demo Skirmish & Puzzles' : '继续体验 Demo 遭遇战与残局'}
          </button>
          <button
            type="button"
            class="touch-btn"
            data-testid="demo-close-btn"
            onClick={onClose}
          >
            {isEn ? 'Back to Map' : '返回沙盘'}
          </button>
        </div>
      </div>
    </div>
  );
}

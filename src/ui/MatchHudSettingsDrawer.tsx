import { setLocale, t, type LocaleId } from '../i18n';
import type { CameraPitch, IntegerZoom, SceneViewMode } from '../render/SceneRenderer';
import type { ControlScheme } from './interaction';
import type { BattleAnimationMode, BattleCameraMode, QualityPreset } from './userPreferences';

export interface MatchHudSettingsDrawerProps {
  readonly locale: LocaleId;
  readonly scheme: ControlScheme;
  readonly zoom: IntegerZoom;
  readonly pitchDeg: CameraPitch;
  readonly macroPostEnabled: boolean;
  readonly audioMuted: boolean;
  readonly bgmVolume: number;
  readonly sfxVolume: number;
  readonly qualityPreset: QualityPreset;
  readonly combatCutawayEnabled: boolean;
  readonly battleCameraMode: BattleCameraMode;
  readonly battleAnimationMode: BattleAnimationMode;
  readonly autoEndTurn: boolean;
  readonly autoFocusEnabled: boolean;
  readonly opponentMode: 'ai' | 'hotseat';
  readonly onCycleZoom: () => void;
  readonly onToggleMacroPost: () => void;
  readonly onToggleAudioMute: () => void;
  readonly onQualityPresetChange: (preset: QualityPreset) => void;
  readonly onToggleCombatCutaway: () => void;
  readonly onBattleCameraModeChange: (mode: BattleCameraMode) => void;
  readonly onBattleAnimationModeChange: (mode: BattleAnimationMode) => void;
  readonly onBgmVolumeChange: (volume: number) => void;
  readonly onSfxVolumeChange: (volume: number) => void;
  readonly onTogglePitch: () => void;
  readonly onRecenter: () => void;
  readonly onSetScheme: (scheme: ControlScheme) => void;
  readonly onToggleAutoEndTurn: () => void;
  readonly onToggleAutoFocus: () => void;
  readonly onToggleOpponentMode: () => void;
  readonly onRestartMatch: () => void;
  readonly onOpenLauncher: () => void;
  readonly onOpenCodex: () => void;
  readonly onSwitchShowcase: (mode: SceneViewMode) => void;
  readonly onGoHome: () => void;
}

export function MatchHudSettingsDrawer(props: MatchHudSettingsDrawerProps) {
  const { locale, scheme } = props;
  return (
    <div class="settings-drawer journal-index-card" data-testid="settings-drawer">
      <div class="drawer-row">
        <span class="drawer-label">{t('settings.display', undefined, locale)}</span>
        <div class="drawer-seg">
          <button type="button" class="touch-btn" onClick={props.onCycleZoom}>
            {props.zoom}×
          </button>
          <button
            type="button"
            class={`touch-btn ${props.macroPostEnabled ? 'is-active' : ''}`}
            data-testid="match-macro-btn"
            onClick={props.onToggleMacroPost}
          >
            {t('settings.macro', undefined, locale)}
          </button>
          <button
            type="button"
            class={`touch-btn ${!props.audioMuted ? 'is-active' : ''}`}
            data-testid="audio-mute-btn"
            onClick={props.onToggleAudioMute}
          >
            {props.audioMuted
              ? t('title.audioMuted', undefined, locale)
              : t('title.audioOn', undefined, locale)}
          </button>
        </div>
      </div>
      <div class="drawer-row">
        <span class="drawer-label">{t('settings.quality', undefined, locale)}</span>
        <div class="drawer-seg">
          {(
            [
              ['extra', t('settings.qualityHigh', undefined, locale)],
              ['standard', t('settings.qualityStandard', undefined, locale)],
              ['eco', t('settings.qualityEco', undefined, locale)]
            ] as const
          ).map(([presetId, label]) => (
            <button
              key={presetId}
              type="button"
              class={`touch-btn ${props.qualityPreset === presetId ? 'is-active' : ''}`}
              data-testid={`quality-${presetId}-btn`}
              onClick={() => props.onQualityPresetChange(presetId)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div class="drawer-row">
        <span class="drawer-label">{t('settings.battleAnim', undefined, locale)}</span>
        <div class="drawer-seg">
          {(
            [
              ['player_only', t('settings.battleAnimPlayer', undefined, locale)],
              ['all', t('settings.battleAnimAll', undefined, locale)],
              ['off', t('settings.battleAnimOff', undefined, locale)]
            ] as const
          ).map(([animMode, label]) => (
            <button
              key={animMode}
              type="button"
              class={`touch-btn ${props.battleAnimationMode === animMode ? 'is-active' : ''}`}
              data-testid={`battle-anim-${animMode}-btn`}
              onClick={() => props.onBattleAnimationModeChange(animMode)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div class="drawer-row">
        <span class="drawer-label">{t('settings.combatCutaway', undefined, locale)}</span>
        <div class="drawer-seg">
          <button
            type="button"
            class={`touch-btn ${props.combatCutawayEnabled ? 'is-active' : ''}`}
            data-testid="combat-cutaway-toggle-btn"
            onClick={props.onToggleCombatCutaway}
          >
            {props.combatCutawayEnabled
              ? t('settings.cutawayOn', undefined, locale)
              : t('settings.cutawayOff', undefined, locale)}
          </button>
        </div>
      </div>
      <div class="drawer-row">
        <span class="drawer-label">{t('settings.battleCamera', undefined, locale)}</span>
        <div class="drawer-seg">
          {(
            [
              ['player_dive', t('settings.camPlayerDive', undefined, locale)],
              ['dramatic_only', t('settings.camDramatic', undefined, locale)],
              ['off', t('settings.camOff', undefined, locale)]
            ] as const
          ).map(([camMode, label]) => (
            <button
              key={camMode}
              type="button"
              class={`touch-btn ${props.battleCameraMode === camMode ? 'is-active' : ''}`}
              data-testid={`battle-cam-${camMode}-btn`}
              onClick={() => props.onBattleCameraModeChange(camMode)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div class="drawer-row">
        <span class="drawer-label">{t('settings.language', undefined, locale)}</span>
        <div class="drawer-seg">
          <button
            type="button"
            class={`touch-btn ${locale === 'zh-CN' ? 'is-active' : ''}`}
            data-testid="lang-zh-btn"
            onClick={() => setLocale('zh-CN')}
          >
            中文
          </button>
          <button
            type="button"
            class={`touch-btn ${locale === 'en-US' ? 'is-active' : ''}`}
            data-testid="lang-en-btn"
            onClick={() => setLocale('en-US')}
          >
            English
          </button>
        </div>
      </div>
      <div class="drawer-row drawer-slider-row">
        <span class="drawer-label">{t('settings.bgm', undefined, locale)}</span>
        <div class="drawer-slider-wrap">
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(props.bgmVolume * 100)}
            aria-label={t('settings.bgm', undefined, locale)}
            data-testid="bgm-volume-slider"
            onInput={(ev) =>
              props.onBgmVolumeChange(Number((ev.currentTarget as HTMLInputElement).value) / 100)
            }
          />
          <span class="drawer-slider-val">{Math.round(props.bgmVolume * 100)}%</span>
        </div>
      </div>
      <div class="drawer-row drawer-slider-row">
        <span class="drawer-label">{t('settings.sfx', undefined, locale)}</span>
        <div class="drawer-slider-wrap">
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(props.sfxVolume * 100)}
            aria-label={t('settings.sfx', undefined, locale)}
            data-testid="sfx-volume-slider"
            onInput={(ev) =>
              props.onSfxVolumeChange(Number((ev.currentTarget as HTMLInputElement).value) / 100)
            }
          />
          <span class="drawer-slider-val">{Math.round(props.sfxVolume * 100)}%</span>
        </div>
      </div>
      <div class="drawer-row">
        <span class="drawer-label">{t('settings.camera', undefined, locale)}</span>
        <div class="drawer-seg">
          <button
            type="button"
            class={`touch-btn ${props.pitchDeg === 58 ? 'is-active' : ''}`}
            onClick={props.onTogglePitch}
          >
            {props.pitchDeg}°
          </button>
          <button
            type="button"
            class="touch-btn"
            aria-label={t('settings.recenter', undefined, locale)}
            onClick={props.onRecenter}
          >
            {t('settings.recenter', undefined, locale)}
          </button>
        </div>
      </div>
      <div class="drawer-row">
        <span class="drawer-label">{t('settings.controls', undefined, locale)}</span>
        <div class="drawer-seg">
          <button
            type="button"
            class={`touch-btn ${scheme === 'classic' ? 'is-active' : ''}`}
            data-testid="scheme-classic-btn"
            onClick={() => props.onSetScheme('classic')}
          >
            {t('settings.schemeClassic', undefined, locale)}
          </button>
          <button
            type="button"
            class={`touch-btn ${scheme === 'quick' ? 'is-active' : ''}`}
            data-testid="scheme-quick-btn"
            onClick={() => props.onSetScheme('quick')}
          >
            {t('settings.schemeQuick', undefined, locale)}
          </button>
        </div>
      </div>
      <div class="drawer-row">
        <span class="drawer-label">{t('settings.assist', undefined, locale)}</span>
        <div class="drawer-seg">
          <button
            type="button"
            class={`touch-btn ${props.autoEndTurn ? 'is-active' : ''}`}
            data-testid="auto-end-turn-btn"
            onClick={props.onToggleAutoEndTurn}
          >
            {props.autoEndTurn
              ? t('settings.on', undefined, locale)
              : t('settings.off', undefined, locale)}
          </button>
          <button
            type="button"
            class={`touch-btn ${props.autoFocusEnabled ? 'is-active' : ''}`}
            data-testid="auto-focus-btn"
            onClick={props.onToggleAutoFocus}
          >
            {props.autoFocusEnabled
              ? t('settings.autoFocusOn', undefined, locale)
              : t('settings.autoFocusOff', undefined, locale)}
          </button>
          <button
            type="button"
            class={`touch-btn ${props.opponentMode === 'ai' ? 'is-active' : ''}`}
            data-testid="opponent-mode-btn"
            onClick={props.onToggleOpponentMode}
          >
            {props.opponentMode === 'ai'
              ? t('settings.modeAi', undefined, locale)
              : t('settings.modeHotseat', undefined, locale)}
          </button>
        </div>
      </div>
      <div class="drawer-actions">
        <button type="button" class="touch-btn" onClick={props.onRestartMatch}>
          {t('settings.restart', undefined, locale)}
        </button>
        <button type="button" class="touch-btn" onClick={props.onOpenLauncher}>
          {t('settings.launcher', undefined, locale)}
        </button>
        <button type="button" class="touch-btn" onClick={props.onOpenCodex}>
          {t('settings.codex', undefined, locale)}
        </button>
        <button
          type="button"
          class="touch-btn"
          onClick={() => props.onSwitchShowcase('catalog')}
        >
          {t('settings.catalog', undefined, locale)}
        </button>
        <button
          type="button"
          class="touch-btn"
          data-testid="drawer-home-btn"
          onClick={props.onGoHome}
        >
          {t('settings.home', undefined, locale)}
        </button>
      </div>
      <div class="drawer-shortcuts" aria-label="Shortcuts">
        <span><strong>Z</strong> {t('settings.shortcutUndo', undefined, locale)}</span>
        <span><strong>T</strong> {t('settings.shortcutDanger', undefined, locale)}</span>
        <span><strong>H</strong> {t('settings.shortcutCodex', undefined, locale)}</span>
        <span><strong>Q/E</strong> {t('settings.shortcutRotate', undefined, locale)}</span>
        <span><strong>R</strong> {t('settings.shortcutRecenter', undefined, locale)}</span>
        <span><strong>Tab</strong> {t('settings.shortcutReady', undefined, locale)}</span>
      </div>
    </div>
  );
}

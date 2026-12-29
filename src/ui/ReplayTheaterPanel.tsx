import type { SavedReplayRecord } from './replayStorage';
import { localizeMapName, useLocale } from '../i18n';

export interface ReplayTheaterPanelProps {
  readonly replays: readonly SavedReplayRecord[];
  readonly onPlayReplay: (record: SavedReplayRecord) => void;
  readonly onDeleteReplay: (replayId: string) => void;
  readonly onExportPolaroid: (record: SavedReplayRecord) => void;
}

export function ReplayTheaterPanel({
  replays,
  onPlayReplay,
  onDeleteReplay,
  onExportPolaroid
}: ReplayTheaterPanelProps) {
  const locale = useLocale();

  return (
    <div class="replay-theater-shell" data-testid="replay-theater-panel">
      <div class="puzzle-picker-header">
        <div>
          <strong>{locale === 'en-US' ? 'Battlefield Replay Theater' : '战地录像回放机'}</strong>
          <small>
            {locale === 'en-US'
              ? 'Deterministic command-stream archive (latest 20 matches)'
              : '自动留存最近 20 场确定性战局录像，支持倍速、跳回合与上帝视角'}
          </small>
        </div>
        <span class="campaign-rank-pill">{replays.length} / 20</span>
      </div>

      {replays.length === 0 ? (
        <div class="replay-empty-state" data-testid="replay-empty-state">
          {locale === 'en-US'
            ? 'No completed match replays yet. Finish any campaign, skirmish, or puzzle match to save it automatically.'
            : '暂无已结案的战局录像。完成任意战役、遭遇战或残局对局后将自动归档。'}
        </div>
      ) : (
        <div class="replay-list">
          {replays.map((rep) => (
            <div key={rep.id} class="replay-row-card" data-testid={`replay-item-${rep.id}`}>
              <div class="replay-row-info">
                <div class="replay-row-head">
                  <span class={`campaign-rank-pill rank-${rep.rank.toLowerCase()}`}>
                    {rep.rank} · {rep.totalScore}
                  </span>
                  <strong>{localizeMapName(rep.mapId, rep.mapName, locale)}</strong>
                  <span class="puzzle-tag">
                    {locale === 'en-US'
                      ? `${rep.days}D · ${rep.commands.length} orders`
                      : `${rep.days}D · ${rep.commands.length} 步`}
                  </span>
                </div>
                <small>
                  {locale === 'en-US'
                    ? rep.winner === 0
                      ? 'Allied Victory'
                      : 'Enemy Victory'
                    : rep.winner === 0
                      ? '我方胜出'
                      : '敌方胜出'}{' '}
                  · {new Date(rep.savedAt).toLocaleString()}
                </small>
              </div>
              <div class="replay-row-actions">
                <button
                  type="button"
                  class="touch-btn is-active"
                  data-testid={`replay-play-${rep.id}`}
                  onClick={() => onPlayReplay(rep)}
                >
                  {locale === 'en-US' ? 'Watch' : '播放'}
                </button>
                <button
                  type="button"
                  class="touch-btn"
                  data-testid={`replay-polaroid-${rep.id}`}
                  onClick={() => onExportPolaroid(rep)}
                >
                  {locale === 'en-US' ? 'Polaroid' : '拍立得'}
                </button>
                <button
                  type="button"
                  class="touch-btn"
                  aria-label={locale === 'en-US' ? 'Delete replay' : '删除录像'}
                  onClick={() => onDeleteReplay(rep.id)}
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export interface ReplayPlaybackBarProps {
  readonly record: SavedReplayRecord;
  readonly stepIndex: number;
  readonly totalSteps: number;
  readonly currentDay: number;
  readonly availableDays: readonly number[];
  readonly playing: boolean;
  readonly speed: 0.5 | 1 | 2 | 4;
  readonly godView: boolean;
  readonly onTogglePlay: () => void;
  readonly onStepDelta: (delta: number) => void;
  readonly onJumpDay: (day: number) => void;
  readonly onCycleSpeed: () => void;
  readonly onToggleGodView: () => void;
  readonly onExportPolaroid: () => void;
  readonly onExitReplay: () => void;
}

export function ReplayPlaybackBar(props: ReplayPlaybackBarProps) {
  const locale = useLocale();
  const isEn = locale === 'en-US';
  return (
    <div class="replay-playback-bar" data-testid="replay-playback-bar">
      <div class="replay-bar-meta">
        <span class="badge faction-bg-crimson">REPLAY</span>
        <strong>{localizeMapName(props.record.mapId, props.record.mapName, locale)}</strong>
        <span class="replay-step-pill">
          Day {props.currentDay} · {props.stepIndex} / {props.totalSteps}
        </span>
      </div>
      <div class="replay-bar-controls">
        <button
          type="button"
          class="touch-btn"
          disabled={props.stepIndex <= 0}
          onClick={() => props.onStepDelta(-1)}
        >
          ◀
        </button>
        <button
          type="button"
          class="touch-btn is-active"
          data-testid="replay-play-pause-btn"
          onClick={props.onTogglePlay}
        >
          {isEn ? (props.playing ? 'Pause' : 'Play') : props.playing ? '暂停' : '播放'}
        </button>
        <button
          type="button"
          class="touch-btn"
          disabled={props.stepIndex >= props.totalSteps}
          onClick={() => props.onStepDelta(1)}
        >
          ▶
        </button>
        <button
          type="button"
          class="touch-btn"
          data-testid="replay-speed-btn"
          onClick={props.onCycleSpeed}
        >
          {props.speed}×
        </button>
        <select
          class="replay-day-select"
          aria-label={isEn ? 'Jump to day' : '跳转回合'}
          value={props.currentDay}
          onChange={(e) => props.onJumpDay(Number((e.target as HTMLSelectElement).value))}
        >
          {props.availableDays.map((d) => (
            <option key={d} value={d}>
              Day {d}
            </option>
          ))}
        </select>
        <button
          type="button"
          class={`touch-btn ${props.godView ? 'is-active' : ''}`}
          data-testid="replay-godview-btn"
          onClick={props.onToggleGodView}
        >
          {isEn
            ? props.godView
              ? 'Omniscient: On'
              : 'Omniscient: Off'
            : props.godView
              ? '上帝视角：开'
              : '上帝视角：关'}
        </button>
        <button
          type="button"
          class="touch-btn"
          data-testid="replay-bar-polaroid-btn"
          onClick={props.onExportPolaroid}
        >
          {isEn ? 'Polaroid' : '拍立得纪念卡'}
        </button>
        <button
          type="button"
          class="touch-btn"
          data-testid="replay-exit-btn"
          onClick={props.onExitReplay}
        >
          {isEn ? 'Exit Replay' : '退出回放'}
        </button>
      </div>
    </div>
  );
}

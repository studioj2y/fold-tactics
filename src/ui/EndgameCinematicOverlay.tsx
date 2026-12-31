import { useEffect, useMemo, useRef } from 'preact/hooks';
import { computeMatchCloseProgress } from '../core/gameMechanics';
import type { CoEndgameSpeech } from '../data/coEndgameSpeeches';
import { CO_DEFS } from '../data/cos';
import type { GameState } from '../core/types';
import { getBuiltinMap } from '../data/maps';
import { localizeCoInfo, localizeFactionName, localizeMapName, useLocale } from '../i18n';
import { runEndgameBannerTimeline, runEndgameSpeechTimeline } from './animeMotion';
import { recordBestAttemptProgress } from './bestProgressStorage';
import { StampIcon } from './StampIcons';
import { TheaterPortrait } from './StoryTheaterModal';

export type EndgameStage = 'banner' | 'receipt' | 'co_speech';

export interface EndgameCinematicOverlayProps {
  readonly stage: EndgameStage;
  readonly state: GameState;
  readonly speech: CoEndgameSpeech | null;
  readonly onAdvanceFromBanner: () => void;
  readonly onBackToReceipt: () => void;
  readonly onAdvanceNextMission?: (nextMapId: string) => void;
  readonly onOpenEpilogue?: () => void;
  readonly onExportPolaroid?: () => void;
  readonly onStartMatch: (mapId: string) => void;
  readonly onRestartMatch: () => void;
  readonly onInstantRetry?: () => void;
  readonly onOpenLauncher: () => void;
  readonly onGoHome: () => void;
}

/**
 * 终局电影感演出层：
 * 1) `banner`：全局拉远镜头之上的「战斗胜利 / 战斗失败」全屏横幅动效；
 * 2) `co_speech`：游戏结算后，我方参战 CO 以超大剪纸立绘出场发表随机感言，增强临场感。
 */
export function EndgameCinematicOverlay(props: EndgameCinematicOverlayProps) {
  const locale = useLocale();
  const isEn = locale === 'en-US';
  const { stage, state, speech } = props;
  const isVictory = state.winner === 0;
  const winnerFaction = state.players[state.winner ?? 0]?.faction ?? 'crimson';
  const playerFaction = state.players[0]?.faction ?? 'crimson';
  const mapTitle = localizeMapName(state.mapId, state.mapId, locale);
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const speechRef = useRef<HTMLDivElement | null>(null);
  const closeProgress = useMemo(() => {
    if (isVictory || stage !== 'banner') {
      return null;
    }
    const progress = computeMatchCloseProgress(state);
    const best = recordBestAttemptProgress(state.mapId, progress.percent);
    return { progress, best };
  }, [isVictory, stage, state]);

  useEffect(() => {
    if (stage === 'banner') {
      const handle = runEndgameBannerTimeline(bannerRef.current);
      return () => handle.cancel();
    }
    if (stage === 'co_speech' && speech) {
      const handle = runEndgameSpeechTimeline(speechRef.current);
      return () => handle.cancel();
    }
    return undefined;
  }, [stage, speech?.coId, speech?.text]);

  useEffect(() => {
    if (stage !== 'banner' && stage !== 'co_speech') {
      return;
    }
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (!isVictory && stage === 'banner' && (ev.key === 'r' || ev.key === 'R')) {
        ev.preventDefault();
        (props.onInstantRetry ?? props.onRestartMatch)();
        return;
      }
      if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar' || ev.key === 'Escape') {
        const target = ev.target as HTMLElement | null;
        if (stage === 'co_speech' && target?.closest('button, [role="button"]')) return;
        ev.preventDefault();
        if (stage === 'banner') {
          props.onAdvanceFromBanner();
        } else {
          props.onOpenLauncher();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage, props.onAdvanceFromBanner, props.onOpenLauncher]);

  if (stage === 'banner') {
    const headline = isVictory
      ? isEn
        ? 'VICTORY'
        : '战斗胜利'
      : isEn
        ? 'DEFEAT'
        : '战斗失败';
    const subline = isVictory
      ? isEn
        ? `${localizeFactionName(winnerFaction, locale)} Triumphs · Day ${state.day}`
        : `${localizeFactionName(winnerFaction, locale)} 凯旋 · 第 ${state.day} 天`
      : isEn
        ? `${localizeFactionName(winnerFaction, locale)} Prevailed · Day ${state.day}`
        : `${localizeFactionName(winnerFaction, locale)} 占领战区 · 第 ${state.day} 天`;

    return (
      <div
        ref={bannerRef}
        class={`endgame-banner-backdrop ${isVictory ? 'is-victory' : 'is-defeat'} faction-${winnerFaction}`}
        data-testid="endgame-banner"
        role="button"
        tabIndex={0}
        onClick={props.onAdvanceFromBanner}
      >
        <div class={`endgame-banner-ribbon ${isVictory ? 'is-victory' : 'is-defeat'}`}>
          <div class="endgame-banner-inner">
            <div class="endgame-banner-seal">
              <svg
                class="endgame-seal-ring-svg"
                viewBox="0 0 88 88"
                aria-hidden="true"
              >
                <circle
                  class="endgame-seal-ring-path"
                  cx="44"
                  cy="44"
                  r="40"
                  fill="none"
                  stroke="rgba(58, 42, 30, 0.55)"
                  stroke-width="2.2"
                  stroke-dasharray="6 4"
                />
              </svg>
              <StampIcon kind={isVictory ? 'star' : 'warn'} className="endgame-seal-icon" />
            </div>
            <div class="endgame-banner-copy">
              <span class="endgame-banner-eyebrow">
                {mapTitle} · {isVictory ? (isEn ? 'OPERATION COMPLETE' : '作战圆满达成') : isEn ? 'LINE BREACHED' : '防线失守'}
              </span>
              <h1 class="endgame-banner-title">{headline}</h1>
              <p class="endgame-banner-sub">{subline}</p>
            </div>
          </div>
          {closeProgress && (
            <div
              class="so-close-panel"
              data-testid="so-close-bar"
              onClick={(ev) => ev.stopPropagation()}
            >
              <div class="so-close-head">
                <span class="so-close-detail">
                  {isEn ? closeProgress.progress.detailEn : closeProgress.progress.detailZh}
                </span>
                <span class="so-close-goal">
                  {isEn
                    ? `Goal: ${closeProgress.progress.goalLabelEn}`
                    : `目标：${closeProgress.progress.goalLabelZh}`}
                </span>
              </div>
              <div class="so-close-track">
                <div
                  class="so-close-fill"
                  style={{ width: `${Math.max(4, closeProgress.progress.percent)}%` }}
                />
                {closeProgress.best.bestPercent > 0 && (
                  <span
                    class="so-close-best-pin"
                    style={{ left: `${closeProgress.best.bestPercent}%` }}
                    title={
                      isEn
                        ? `Personal Best: ${closeProgress.best.bestPercent}%`
                        : `历史最佳：${closeProgress.best.bestPercent}%`
                    }
                  >
                    <i>
                      {closeProgress.best.isNewBest
                        ? isEn
                          ? `NEW BEST ${closeProgress.best.bestPercent}%`
                          : `新纪录 ${closeProgress.best.bestPercent}%`
                        : isEn
                          ? `BEST ${closeProgress.best.bestPercent}%`
                          : `最佳 ${closeProgress.best.bestPercent}%`}
                    </i>
                  </span>
                )}
              </div>
              <div class="so-close-actions">
                <button
                  type="button"
                  class="touch-btn is-active instant-retry-btn"
                  data-testid="instant-retry-btn"
                  onClick={() => (props.onInstantRetry ?? props.onRestartMatch)()}
                >
                  {isEn ? '⚡ Instant Retry (R)' : '⚡ 极速重开 (R)'}
                </button>
                <button
                  type="button"
                  class="touch-btn"
                  onClick={props.onAdvanceFromBanner}
                >
                  {isEn ? 'After-Action Ledger →' : '查看战报结算 →'}
                </button>
              </div>
            </div>
          )}
          <span class="endgame-banner-tip">
            {isEn ? 'Click or press Space for After-Action Ledger' : '点击屏幕或按空格查看战报结算'}
          </span>
        </div>
      </div>
    );
  }

  if (stage === 'co_speech' && speech) {
    const co = CO_DEFS[speech.coId];
    const coLoc = localizeCoInfo(speech.coId, locale);
    const nextMapId = isVictory ? state.campaign?.nextMapId : undefined;
    const nextMissionCode = nextMapId ? getBuiltinMap(nextMapId).campaign?.code : undefined;

    return (
      <div
        ref={speechRef}
        class={`endgame-speech-backdrop ${isVictory ? 'is-victory' : 'is-defeat'} faction-${co?.faction ?? playerFaction}`}
        data-testid="endgame-co-speech"
      >
        <div class="endgame-speech-stage">
          <div class="endgame-speech-portrait-wrap">
            <TheaterPortrait
              coId={speech.coId}
              expression={speech.expression}
              mood={isVictory ? 'excited' : 'calm'}
              variant="papercut"
            />
          </div>

          <div class={`endgame-speech-card journal-casefile faction-border-${co?.faction ?? playerFaction}`}>
            <span class="interlude-card-tape" aria-hidden="true" />
            <div class="endgame-speech-head">
              <span class={`badge faction-bg-${co?.faction ?? playerFaction}`}>
                {isVictory
                  ? isEn
                    ? 'Victory Debrief'
                    : '凯旋感言'
                  : isEn
                    ? 'Retreat Debrief'
                    : '撤退感言'}
              </span>
              <strong class={`endgame-speech-speaker faction-ink-${co?.faction ?? playerFaction}`}>
                {coLoc.name}
              </strong>
              <span class="endgame-speech-role">· {coLoc.title}</span>
            </div>

            <blockquote
              class="endgame-speech-quote"
              data-testid="endgame-co-speech-text"
              style={{ cursor: 'pointer' }}
              onClick={props.onOpenLauncher}
            >
              「{speech.text}」
            </blockquote>

            <div class="endgame-speech-actions">
              <button
                type="button"
                class="touch-btn is-active"
                data-testid="speech-launcher-btn"
                onClick={props.onOpenLauncher}
              >
                {isEn ? 'Continue to Menu →' : '进入菜单 →'}
              </button>
              {nextMapId && (
                <button
                  type="button"
                  class="touch-btn"
                  data-testid="speech-next-mission-btn"
                  onClick={() =>
                    props.onAdvanceNextMission
                      ? props.onAdvanceNextMission(nextMapId)
                      : props.onStartMatch(nextMapId)
                  }
                >
                  {isEn
                    ? `Next · ${nextMissionCode ?? 'Continue'}`
                    : `下一关 · ${nextMissionCode ?? '继续'}`}
                </button>
              )}
              {!nextMapId &&
                isVictory &&
                state.mapId === 'campaign_2_4' &&
                props.onOpenEpilogue && (
                  <button
                    type="button"
                    class="touch-btn"
                    data-testid="speech-epilogue-btn"
                    onClick={props.onOpenEpilogue}
                  >
                    {isEn ? 'Epilogue · A Toast' : '终幕手记 · 干杯'}
                  </button>
                )}
              {props.onExportPolaroid && (
                <button
                  type="button"
                  class="touch-btn"
                  data-testid="speech-polaroid-btn"
                  onClick={props.onExportPolaroid}
                >
                  {isEn ? 'Polaroid' : '拍立得纪念卡'}
                </button>
              )}
              <button
                type="button"
                class="touch-btn"
                data-testid="speech-restart-btn"
                onClick={props.onRestartMatch}
              >
                {isEn ? 'Replay' : '再来一局'}
              </button>
              <button
                type="button"
                class="touch-btn"
                data-testid="speech-home-btn"
                onClick={props.onGoHome}
              >
                {isEn ? 'Home' : '首页'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

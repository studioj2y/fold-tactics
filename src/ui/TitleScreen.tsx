import { useEffect, useRef, useState } from 'preact/hooks';
import type { SavedMatchSession } from './matchSessionSave';
import { StampIcon } from './StampIcons';
import { WelcomeEmblem } from './WelcomeEmblem';

export interface TitleScreenProps {
  readonly welcomeOpen: boolean;
  readonly completedCampaignCount: number;
  readonly totalCampaignCount: number;
  readonly savedSession?: SavedMatchSession | null;
  readonly audioMuted: boolean;
  readonly onEnterFromWelcome: () => void;
  readonly onResumeSavedSession?: () => void;
  readonly onOpenCampaign: () => void;
  readonly onOpenSkirmish: () => void;
  readonly onOpenDiorama: () => void;
  readonly onOpenCatalog: () => void;
  readonly onOpenArchive: () => void;
  readonly onOpenPrologue: () => void;
  readonly onToggleAudioMute: () => void;
}

function PromptDiamond() {
  return (
    <svg class="welcome-diamond" width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M6 1L11 6L6 11L1 6Z" fill="currentColor" />
    </svg>
  );
}

export function TitleScreen(props: TitleScreenProps) {
  const prevWelcomeRef = useRef(props.welcomeOpen);
  const [exitingWelcome, setExitingWelcome] = useState(false);

  useEffect(() => {
    let timer: number | null = null;
    if (prevWelcomeRef.current && !props.welcomeOpen) {
      setExitingWelcome(true);
      timer = window.setTimeout(() => {
        setExitingWelcome(false);
      }, 340);
    } else if (props.welcomeOpen) {
      setExitingWelcome(false);
    }
    prevWelcomeRef.current = props.welcomeOpen;
    return () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    };
  }, [props.welcomeOpen]);

  return (
    <section
      class={`title-screen ${props.welcomeOpen ? 'is-welcome' : 'is-menu'}`}
      data-testid="title-screen"
    >
      {(props.welcomeOpen || exitingWelcome) && (
        <div
          class={`welcome-edge-bokeh ${!props.welcomeOpen ? 'is-exiting' : ''}`}
          aria-hidden="true"
        />
      )}

      {props.welcomeOpen && (
        <button
          type="button"
          class="touch-btn welcome-prologue-btn"
          data-testid="welcome-prologue-btn"
          onClick={(ev) => {
            ev.stopPropagation();
            props.onOpenPrologue();
          }}
        >
          前情提要
        </button>
      )}

      <button
        type="button"
        class="touch-btn title-audio-btn"
        data-testid="title-audio-btn"
        onClick={(ev) => {
          ev.stopPropagation();
          props.onToggleAudioMute();
        }}
      >
        {props.audioMuted ? '静音' : '音效开'}
      </button>

      {props.welcomeOpen ? (
        <div
          class="welcome-stage"
          data-testid="welcome-screen"
          role="button"
          tabIndex={0}
          aria-label="点击任意处翻开折页战记"
          onClick={props.onEnterFromWelcome}
        >
          <WelcomeEmblem />
          <div class="welcome-prompt-pill" data-testid="welcome-start-prompt">
            <PromptDiamond />
            <span class="welcome-prompt-main">点击任意处翻开战记</span>
            <span class="welcome-prompt-sub">PRESS ENTER OR CLICK</span>
            <PromptDiamond />
          </div>
        </div>
      ) : (
        <>
          {exitingWelcome && (
            <div class="welcome-stage is-exiting" aria-hidden="true">
              <WelcomeEmblem />
              <div class="welcome-prompt-pill">
                <PromptDiamond />
                <span class="welcome-prompt-main">点击任意处翻开战记</span>
                <span class="welcome-prompt-sub">PRESS ENTER OR CLICK</span>
                <PromptDiamond />
              </div>
            </div>
          )}

          <div class={`title-card ${exitingWelcome ? 'is-from-welcome' : ''}`}>
            <div class="title-stamp-row">
              <span class="badge">FOLDOUT</span>
              <span class="title-en">FOLDOUT TACTICS</span>
            </div>
            <h1 class="title-heading">折页战记</h1>
            <p class="title-tagline">微距纸艺六角战棋</p>
            <div class="title-rule" />

            <nav class="title-nav" aria-label="主菜单">
              {props.savedSession && props.onResumeSavedSession && (
                <button
                  type="button"
                  class="touch-btn title-btn is-resume"
                  data-testid="title-resume-btn"
                  onClick={props.onResumeSavedSession}
                >
                  <span class="title-btn-label">
                    <StampIcon kind="recenter" />
                    <span>继续战局</span>
                  </span>
                  <span class="title-progress-chip">
                    {props.savedSession.missionCode
                      ? `${props.savedSession.missionCode} · D${props.savedSession.day}`
                      : `${props.savedSession.mapName} · D${props.savedSession.day}`}
                  </span>
                </button>
              )}

              <button
                type="button"
                class={`touch-btn title-btn ${props.savedSession ? '' : 'is-primary'}`}
                data-testid="title-campaign-btn"
                onClick={props.onOpenCampaign}
              >
                <span class="title-btn-label">
                  <StampIcon kind="capture" />
                  <span>战役模式</span>
                </span>
                {props.completedCampaignCount > 0 && (
                  <span class="title-progress-chip">
                    {props.completedCampaignCount}/{props.totalCampaignCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                class="touch-btn title-btn"
                data-testid="title-skirmish-btn"
                onClick={props.onOpenSkirmish}
              >
                <span class="title-btn-label">
                  <StampIcon kind="attack" />
                  <span>遭遇战</span>
                </span>
              </button>

              <div class="title-sub-row">
                <button
                  type="button"
                  class="touch-btn title-sub-btn"
                  data-testid="title-diorama-btn"
                  onClick={props.onOpenDiorama}
                >
                  <span>立体书</span>
                </button>
                <button
                  type="button"
                  class="touch-btn title-sub-btn"
                  data-testid="title-catalog-btn"
                  onClick={props.onOpenCatalog}
                >
                  <span>纸艺图鉴</span>
                </button>
                <button
                  type="button"
                  class="touch-btn title-sub-btn"
                  data-testid="title-archive-btn"
                  onClick={props.onOpenArchive}
                >
                  <span>战情档案馆</span>
                </button>
                <button
                  type="button"
                  class="touch-btn title-sub-btn"
                  data-testid="title-prologue-btn"
                  onClick={props.onOpenPrologue}
                >
                  <span>前情提要</span>
                </button>
              </div>
            </nav>
          </div>
        </>
      )}
    </section>
  );
}

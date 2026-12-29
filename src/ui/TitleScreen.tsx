import { useEffect, useRef, useState } from 'preact/hooks';
import { localizeMapName, t, toggleLocale, useLocale } from '../i18n';
import { isWebDemoBuild } from '../platform/buildTarget';
import type { SavedMatchSession } from './matchSessionSave';
import { StampIcon } from './StampIcons';
import { WelcomeEmblem } from './WelcomeEmblem';

export interface TitleScreenProps {
  readonly welcomeOpen: boolean;
  readonly completedCampaignCount: number;
  readonly totalCampaignCount: number;
  readonly activeSlotIndex?: number;
  readonly unlockedAchievementCount?: number;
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
  readonly onOpenProfileSlots?: (tab?: 'slots' | 'achievements') => void;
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
  const locale = useLocale();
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
          {t('title.prologue', undefined, locale)}
        </button>
      )}

      <div class="title-top-right-actions">
        <button
          type="button"
          class="touch-btn title-lang-btn"
          data-testid="title-lang-btn"
          aria-label="Switch language"
          onClick={(ev) => {
            ev.stopPropagation();
            toggleLocale();
          }}
        >
          {locale === 'zh-CN' ? 'EN' : '中文'}
        </button>

        <button
          type="button"
          class="touch-btn title-audio-btn"
          data-testid="title-audio-btn"
          onClick={(ev) => {
            ev.stopPropagation();
            props.onToggleAudioMute();
          }}
        >
          {props.audioMuted ? t('title.audioMuted', undefined, locale) : t('title.audioOn', undefined, locale)}
        </button>
      </div>

      {props.welcomeOpen ? (
        <div
          class="welcome-stage"
          data-testid="welcome-screen"
          role="button"
          tabIndex={0}
          aria-label={t('welcome.ariaLabel', undefined, locale)}
          onClick={props.onEnterFromWelcome}
        >
          <WelcomeEmblem />
          <div class="welcome-prompt-pill" data-testid="welcome-start-prompt">
            <PromptDiamond />
            <span class="welcome-prompt-main">{t('welcome.promptMain', undefined, locale)}</span>
            <span class="welcome-prompt-sub">{t('welcome.promptSub', undefined, locale)}</span>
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
                <span class="welcome-prompt-main">{t('welcome.promptMain', undefined, locale)}</span>
                <span class="welcome-prompt-sub">{t('welcome.promptSub', undefined, locale)}</span>
                <PromptDiamond />
              </div>
            </div>
          )}

          <div class={`title-card ${exitingWelcome ? 'is-from-welcome' : ''}`}>
            <div class="title-stamp-row">
              <span class="badge">FOLDOUT</span>
              <span class="title-en">FOLDOUT TACTICS</span>
              {isWebDemoBuild() && (
                <span class="demo-ribbon-badge" data-testid="web-demo-badge">
                  {locale === 'en-US' ? 'FREE WEB DEMO' : '免费试玩版 DEMO'}
                </span>
              )}
            </div>
            <h1 class="title-heading">{t('brand.title', undefined, locale)}</h1>
            <p class="title-tagline">{t('brand.subtitle', undefined, locale)}</p>
            <div class="title-rule" />

            <nav class="title-nav" aria-label={t('brand.title', undefined, locale)}>
              {props.savedSession && props.onResumeSavedSession && (
                <button
                  type="button"
                  class="touch-btn title-btn is-resume"
                  data-testid="title-resume-btn"
                  onClick={props.onResumeSavedSession}
                >
                  <span class="title-btn-label">
                    <StampIcon kind="recenter" />
                    <span>{t('title.resumeMatch', undefined, locale)}</span>
                  </span>
                  <span class="title-progress-chip">
                    {props.savedSession.missionCode
                      ? `${props.savedSession.missionCode} · D${props.savedSession.day}`
                      : `${localizeMapName(props.savedSession.mapId, props.savedSession.mapName, locale)} · D${props.savedSession.day}`}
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
                  <span>{t('title.campaign', undefined, locale)}</span>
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
                  <span>{t('title.skirmish', undefined, locale)}</span>
                </span>
              </button>

              <div class="title-sub-row">
                <button
                  type="button"
                  class="touch-btn title-sub-btn"
                  data-testid="title-diorama-btn"
                  onClick={props.onOpenDiorama}
                >
                  <span>{t('title.diorama', undefined, locale)}</span>
                </button>
                <button
                  type="button"
                  class="touch-btn title-sub-btn"
                  data-testid="title-catalog-btn"
                  onClick={props.onOpenCatalog}
                >
                  <span>{t('title.catalog', undefined, locale)}</span>
                </button>
                <button
                  type="button"
                  class="touch-btn title-sub-btn"
                  data-testid="title-archive-btn"
                  onClick={props.onOpenArchive}
                >
                  <span>{t('title.archive', undefined, locale)}</span>
                </button>
                <button
                  type="button"
                  class="touch-btn title-sub-btn"
                  data-testid="title-prologue-btn"
                  onClick={props.onOpenPrologue}
                >
                  <span>{t('title.prologue', undefined, locale)}</span>
                </button>
              </div>
              {props.onOpenProfileSlots && (
                <div class="title-sub-row">
                  <button
                    type="button"
                    class="touch-btn title-sub-btn"
                    data-testid="title-slots-btn"
                    onClick={() => props.onOpenProfileSlots?.('slots')}
                  >
                    <span>
                      {locale === 'en-US'
                        ? `Save Slot #${props.activeSlotIndex ?? 1}`
                        : `存档槽 #${props.activeSlotIndex ?? 1}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    class="touch-btn title-sub-btn"
                    data-testid="title-achievements-btn"
                    onClick={() => props.onOpenProfileSlots?.('achievements')}
                  >
                    <span>
                      {locale === 'en-US'
                        ? `Stamps ${props.unlockedAchievementCount ?? 0}/30`
                        : `印章成就 ${props.unlockedAchievementCount ?? 0}/30`}
                    </span>
                  </button>
                </div>
              )}
            </nav>
          </div>
        </>
      )}
    </section>
  );
}

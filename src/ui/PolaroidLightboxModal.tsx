import { useEffect, useState } from 'preact/hooks';
import type { CoId, FactionId } from '../core/types';
import type { ScoreRank } from '../core/scoring';
import { CO_DEFS } from '../data/cos';
import { localizeCoInfo, localizeMapName, useLocale } from '../i18n';
import { resolveCoPortraitUrl } from './portraitResolver';
import { StampIcon } from './StampIcons';

export interface PolaroidDisplayPayload {
  readonly mapId: string;
  readonly mapName: string;
  readonly code?: string;
  readonly actLabel?: string;
  readonly locationLabel?: string;
  readonly caption?: string;
  readonly artUrl: string | null;
  readonly featuredCos?: readonly CoId[];
  readonly faction?: FactionId;
  readonly rank?: ScoreRank;
  readonly totalScore?: number;
  readonly days?: number;
  readonly commandsCount?: number;
  readonly dateStr?: string;
  readonly isVictory?: boolean;
  readonly savedToAlbum?: boolean;
}

export interface PolaroidLightboxModalProps {
  readonly payload: PolaroidDisplayPayload | null;
  readonly onOpenAlbum?: () => void;
  readonly onClose: () => void;
}

/**
 * 实时拍立得纪念卡展示台（仅实时展示并收录至典藏馆，不触发浏览器文件下载）。
 */
export function PolaroidLightboxModal(props: PolaroidLightboxModalProps) {
  const locale = useLocale();
  const isEn = locale === 'en-US';
  const payload = props.payload;
  const [artFailed, setArtFailed] = useState(false);

  useEffect(() => {
    setArtFailed(false);
  }, [payload?.artUrl, payload?.mapId]);

  useEffect(() => {
    if (!payload) {
      return;
    }
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
        const target = ev.target as HTMLElement | null;
        if (ev.key !== 'Escape' && target?.closest('button, [role="button"]')) return;
        ev.preventDefault();
        props.onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [payload, props.onClose]);

  if (!payload) {
    return null;
  }

  const displayTitle = payload.code
    ? `${payload.code} · ${localizeMapName(payload.mapId, payload.mapName, locale)}`
    : localizeMapName(payload.mapId, payload.mapName, locale);
  const rank = payload.rank ?? 'A';
  const featuredCos = payload.featuredCos ?? [];

  return (
    <div
      class="polaroid-lightbox-backdrop"
      data-testid="polaroid-lightbox-modal"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Commemorative Polaroid' : '拍立得纪念卡'}
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) {
          props.onClose();
        }
      }}
    >
      <div class="polaroid-sheet-stage">
        <article class="polaroid-card-frame" data-testid="polaroid-card-frame">
          <span class="polaroid-washi-tape is-left" aria-hidden="true" />
          <span class="polaroid-washi-tape is-right" aria-hidden="true" />

          <div class="polaroid-photo-window">
            {payload.artUrl && !artFailed ? (
              <img
                src={payload.artUrl}
                alt={displayTitle}
                class="polaroid-photo-img"
                data-testid="polaroid-photo-img"
                decoding="async"
                onError={() => setArtFailed(true)}
              />
            ) : (
              <div class="polaroid-photo-fallback">
                <StampIcon kind="star" className="polaroid-fallback-icon" />
                <span>{displayTitle}</span>
              </div>
            )}
            {payload.actLabel && <span class="polaroid-act-tag">{payload.actLabel}</span>}
          </div>

          <div class="polaroid-chin">
            <div class="polaroid-chin-main">
              <div class="polaroid-title-row">
                <strong class="polaroid-title" data-testid="polaroid-title">
                  {displayTitle}
                </strong>
                {payload.locationLabel && (
                  <span class="polaroid-location">{payload.locationLabel}</span>
                )}
              </div>

              {payload.caption && (
                <p class="polaroid-caption" data-testid="polaroid-caption">
                  {payload.caption}
                </p>
              )}

              <div class="polaroid-meta-row">
                {featuredCos.length > 0 && (
                  <div class="polaroid-co-chips">
                    {featuredCos.map((coId) => {
                      const co = CO_DEFS[coId];
                      const coLoc = localizeCoInfo(coId, locale);
                      const thumb = resolveCoPortraitUrl(coId, 'default');
                      return (
                        <span key={coId} class={`polaroid-co-chip faction-border-${co?.faction ?? 'crimson'}`}>
                          {thumb && <img src={thumb} alt="" class="polaroid-co-chip-img" />}
                          <span>{coLoc.name}</span>
                        </span>
                      );
                    })}
                  </div>
                )}

                <span class="polaroid-stats-line">
                  {payload.days !== undefined
                    ? isEn
                      ? `Day ${payload.days}`
                      : `第 ${payload.days} 天`
                    : ''}
                  {payload.totalScore !== undefined
                    ? isEn
                      ? ` · ${payload.totalScore}/300`
                      : ` · 总评 ${payload.totalScore}/300`
                    : ''}
                  {payload.dateStr ? ` · ${payload.dateStr}` : ''}
                </span>
              </div>

              {payload.savedToAlbum && (
                <div class="polaroid-album-badge" data-testid="polaroid-saved-badge">
                  <StampIcon kind="star" className="inline-stamp" />
                  <span>
                    {isEn
                      ? 'Collected in Archive · Polaroid Album'
                      : '已收录至典藏馆 · 拍立得纪念册'}
                  </span>
                </div>
              )}
            </div>

            {payload.rank && (
              <div
                class={`polaroid-rank-seal rank-${rank.toLowerCase()}`}
                data-testid="polaroid-rank-seal"
              >
                {rank}
              </div>
            )}
          </div>
        </article>

        <div class="polaroid-lightbox-actions">
          {props.onOpenAlbum && (
            <button
              type="button"
              class="touch-btn is-active"
              data-testid="polaroid-open-album-btn"
              onClick={props.onOpenAlbum}
            >
              {isEn ? 'Open Polaroid Album' : '打开典藏馆纪念册'}
            </button>
          )}
          <button
            type="button"
            class="touch-btn"
            data-testid="polaroid-close-btn"
            onClick={props.onClose}
          >
            {isEn ? 'Close' : '收起相片'}
          </button>
        </div>
      </div>
    </div>
  );
}

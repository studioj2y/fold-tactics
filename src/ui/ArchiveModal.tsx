import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { CoId, CoPortraitVariant, FactionId } from '../core/types';
import { CO_DEFS } from '../data/cos';
import {
  getVisibleCoDossiers,
  getVisibleFactionLore,
  getVisibleTagBonds,
  WORLD_CHRONICLE_CHAPTERS,
  type VisibleCoDossier
} from '../data/loreArchive';
import type { CampaignProgressMap } from './campaignProgress';
import { getAvailableVariantsForCo, resolveCoPortraitUrl } from './portraitResolver';
import { StampIcon } from './StampIcons';

export type ArchiveTab = 'cos' | 'world' | 'bonds';

export interface ArchiveModalProps {
  readonly open: boolean;
  readonly initialCoId?: CoId | null;
  readonly campaignProgress: CampaignProgressMap;
  readonly forceUnlockAllCos: boolean;
  readonly onClose: () => void;
}

const FACTION_NAMES: Record<FactionId, string> = {
  crimson: '绯红联邦',
  azure: '蔚蓝同盟',
  amber: '琥珀共和',
  verdant: '苍翠议会',
  soot: '煤烟辛迪加'
};

const PORTRAIT_VARIANT_OPTIONS: readonly {
  readonly id: CoPortraitVariant;
  readonly label: string;
}[] = [
  { id: 'default', label: '常态' },
  { id: 'happy', label: '喜悦' },
  { id: 'serious', label: '凝重' },
  { id: 'shocked', label: '惊愕' },
  { id: 'power', label: '必杀' }
];

export function ArchiveModal(props: ArchiveModalProps) {
  const [activeTab, setActiveTab] = useState<ArchiveTab>('cos');
  const [selectedCoId, setSelectedCoId] = useState<CoId>('blaze');
  const [selectedVariant, setSelectedVariant] = useState<CoPortraitVariant>('default');
  const [brokenImgUrls, setBrokenImgUrls] = useState<Record<string, true>>({});
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const detailRef = useRef<HTMLElement | null>(null);

  const markBrokenImg = (url: string): void => {
    setBrokenImgUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  const visibleDossiers = useMemo(
    () => getVisibleCoDossiers(props.campaignProgress, props.forceUnlockAllCos),
    [props.campaignProgress, props.forceUnlockAllCos]
  );

  const visibleFactions = useMemo(
    () => getVisibleFactionLore(props.campaignProgress, props.forceUnlockAllCos),
    [props.campaignProgress, props.forceUnlockAllCos]
  );

  const visibleBonds = useMemo(
    () => getVisibleTagBonds(props.campaignProgress, props.forceUnlockAllCos),
    [props.campaignProgress, props.forceUnlockAllCos]
  );

  useEffect(() => {
    if (!props.open) {
      return;
    }
    setActiveTab('cos');
    setSelectedVariant('default');
    if (
      props.initialCoId &&
      visibleDossiers.some((d) => d.coId === props.initialCoId)
    ) {
      setSelectedCoId(props.initialCoId);
    } else {
      setSelectedCoId((prev) =>
        visibleDossiers.some((d) => d.coId === prev)
          ? prev
          : (visibleDossiers[0]?.coId ?? 'blaze')
      );
    }
  }, [props.open, props.initialCoId, visibleDossiers]);

  useEffect(() => {
    if (!props.open) {
      return;
    }
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        props.onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [props.open, props.onClose]);

  useEffect(() => {
    if (!props.open) {
      return;
    }
    if (detailRef.current) {
      detailRef.current.scrollTop = 0;
    }
  }, [props.open, activeTab, selectedCoId]);

  useEffect(() => {
    if (!props.open) {
      return;
    }
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [props.open, activeTab]);

  if (!props.open) {
    return null;
  }

  const activeDossier: VisibleCoDossier | undefined =
    visibleDossiers.find((d) => d.coId === selectedCoId) ?? visibleDossiers[0];

  const availableVariants = activeDossier
    ? getAvailableVariantsForCo(activeDossier.coId)
    : [];

  const effectiveVariant: CoPortraitVariant =
    activeDossier &&
    activeDossier.stage !== 'secretary' &&
    availableVariants.includes(selectedVariant)
      ? selectedVariant
      : 'default';

  const activePortraitUrl = activeDossier
    ? resolveCoPortraitUrl(activeDossier.coId, effectiveVariant)
    : null;

  const activeCoDef = activeDossier ? CO_DEFS[activeDossier.coId] : null;
  const activeBonds =
    activeDossier && activeDossier.stage !== 'secretary'
      ? visibleBonds.filter(
          (b) => b.pair[0] === activeDossier.coId || b.pair[1] === activeDossier.coId
        )
      : [];

  return (
    <div
      class="modal-backdrop archive-modal-backdrop"
      data-testid="archive-modal"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) {
          props.onClose();
        }
      }}
    >
      <div
        class="modal-card archive-card journal-casefile"
        data-testid="archive-card"
        role="dialog"
        aria-modal="true"
        aria-label="战情档案馆"
      >
        <div class="modal-header archive-header">
          <span class="launcher-header-title">
            <span class="badge">ARCHIVE</span>
            <span>战情档案馆 · 第一卷「煤烟与白羽」</span>
          </span>
          <button
            type="button"
            class="touch-btn launcher-nav-btn"
            data-testid="archive-close-btn"
            aria-label="关闭战情档案馆"
            onClick={props.onClose}
          >
            <StampIcon kind="cancel" />
            <span>关闭</span>
          </button>
        </div>

        <div class="archive-tab-bar" role="tablist" aria-label="战情档案馆分类">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cos'}
            class={`touch-btn ${activeTab === 'cos' ? 'is-active' : ''}`}
            data-testid="archive-tab-cos"
            onClick={() => setActiveTab('cos')}
          >
            指挥官人物志
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'world'}
            class={`touch-btn ${activeTab === 'world' ? 'is-active' : ''}`}
            data-testid="archive-tab-world"
            onClick={() => setActiveTab('world')}
          >
            势力与世界志
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'bonds'}
            class={`touch-btn ${activeTab === 'bonds' ? 'is-active' : ''}`}
            data-testid="archive-tab-bonds"
            onClick={() => setActiveTab('bonds')}
          >
            羁绊手账
          </button>
        </div>

        <div class="archive-body" ref={bodyRef}>
          {activeTab === 'cos' && activeDossier && activeCoDef && (
            <div class="archive-cos-spread">
              <aside class="archive-co-roster" aria-label="指挥官名录">
                <div class="archive-section-note">
                  已收录 {visibleDossiers.length} / 12 位战地人物
                </div>
                <div class="archive-co-list">
                  {visibleDossiers.map((dossier) => {
                    const thumb = resolveCoPortraitUrl(dossier.coId, 'default');
                    const isSelected = dossier.coId === activeDossier.coId;
                    return (
                      <button
                        key={dossier.coId}
                        type="button"
                        class={`touch-btn archive-co-item faction-border-${dossier.faction} ${isSelected ? 'is-active' : ''}`}
                        data-testid={`archive-co-${dossier.coId}`}
                        onClick={() => {
                          setSelectedCoId(dossier.coId);
                          setSelectedVariant('default');
                        }}
                      >
                        {thumb && !brokenImgUrls[thumb] && (
                          <span class="archive-co-thumb-frame">
                            <img
                              src={thumb}
                              alt=""
                              class="archive-co-thumb"
                              loading="lazy"
                              decoding="async"
                              onError={() => markBrokenImg(thumb)}
                            />
                          </span>
                        )}
                        <span class="archive-co-item-copy">
                          <strong>{dossier.name}</strong>
                          <small>{dossier.title}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </aside>

              <section
                class="archive-co-detail"
                data-testid="archive-co-detail"
                ref={detailRef}
              >
                <div class="archive-detail-top">
                  <div class="archive-portrait-column">
                    <div
                      class={`archive-portrait-stage faction-border-${activeDossier.faction} ${effectiveVariant === 'power' ? 'is-power-variant' : ''}`}
                    >
                      {activePortraitUrl && !brokenImgUrls[activePortraitUrl] ? (
                        <img
                          src={activePortraitUrl}
                          alt={`${activeDossier.name}（${effectiveVariant}）`}
                          class={`archive-portrait-img ${effectiveVariant === 'power' ? 'is-power' : ''}`}
                          decoding="async"
                          onError={() => markBrokenImg(activePortraitUrl)}
                        />
                      ) : (
                        <span class="archive-portrait-fallback">{activeDossier.name}</span>
                      )}
                    </div>

                    <div class="archive-expr-bar" role="group" aria-label="立绘神态切换">
                      {PORTRAIT_VARIANT_OPTIONS.map((opt) => {
                        const isSecretaryLocked =
                          activeDossier.stage === 'secretary' && opt.id !== 'default';
                        const isAvailable =
                          !isSecretaryLocked && availableVariants.includes(opt.id);
                        const isCurrent = effectiveVariant === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={!isAvailable}
                            class={`touch-btn archive-expr-chip ${isCurrent ? 'is-active' : ''}`}
                            data-testid={`archive-expr-${opt.id}`}
                            title={
                              isAvailable
                                ? `查看${opt.label}立绘`
                                : `${opt.label}立绘尚未归档`
                            }
                            onClick={() => setSelectedVariant(opt.id)}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div class="archive-detail-meta">
                    <div class="archive-detail-badges">
                      <span class={`badge faction-bg-${activeDossier.faction}`}>
                        {FACTION_NAMES[activeDossier.faction]}
                      </span>
                      <span class="archive-role-chip">{activeDossier.roleLabel}</span>
                    </div>

                    <h3 class="archive-detail-name">
                      {activeDossier.name}
                      <span class="archive-detail-title"> · {activeDossier.title}</span>
                    </h3>

                    <blockquote class="archive-quote">{activeDossier.quote}</blockquote>

                    <div class="archive-prefs-grid">
                      <div class="archive-pref-item">
                        <span class="archive-pref-label">喜欢</span>
                        <span>{activeDossier.likes}</span>
                      </div>
                      <div class="archive-pref-item">
                        <span class="archive-pref-label">讨厌</span>
                        <span>{activeDossier.dislikes}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div class="archive-detail-prose">
                  <p class="archive-bio">{activeDossier.bio}</p>

                  {activeDossier.stage !== 'secretary' && activeDossier.vehicleNote && (
                    <div class="archive-vehicle-box" data-testid="archive-vehicle-box">
                      <div class="archive-vehicle-head">
                        <StampIcon kind="settings" className="inline-stamp" />
                        <strong>专属座驾：{activeCoDef.vehicleName}</strong>
                      </div>
                      <p class="archive-vehicle-note">{activeDossier.vehicleNote}</p>
                    </div>
                  )}

                  {activeDossier.stage !== 'secretary' && (
                    <div class="archive-bond-summary">
                      <span>已解锁羁绊：{activeBonds.length} 组</span>
                      {activeBonds.length > 0 && (
                        <span class="archive-bond-partners">
                          {activeBonds
                            .map((b) => {
                              const partnerId =
                                b.pair[0] === activeDossier.coId ? b.pair[1] : b.pair[0];
                              return `${CO_DEFS[partnerId].name}（${b.title}）`;
                            })
                            .join(' · ')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {activeTab === 'world' && (
            <div class="archive-world-grid">
              <section class="archive-world-section">
                <h3 class="archive-section-title">千折大陆编年纪要</h3>
                <div class="archive-chronicle-list">
                  {WORLD_CHRONICLE_CHAPTERS.map((chap) => (
                    <article key={chap.id} class="archive-lore-card">
                      <div class="archive-lore-head">
                        <span class="badge faction-bg-amber">{chap.eraLabel}</span>
                        <strong>{chap.title}</strong>
                      </div>
                      <p class="archive-lore-copy">{chap.summary}</p>
                    </article>
                  ))}
                </div>
              </section>

              <section class="archive-world-section">
                <h3 class="archive-section-title">
                  大陆势力志（已收录 {visibleFactions.length} / 5）
                </h3>
                <div class="archive-faction-list">
                  {visibleFactions.map((fac) => (
                    <article
                      key={fac.faction}
                      class={`archive-lore-card faction-border-${fac.faction} is-faction-card`}
                    >
                      <div class="archive-lore-head">
                        <span class={`badge faction-bg-${fac.faction}`}>{fac.name}</span>
                        <strong>{fac.tagline}</strong>
                        {fac.stage === 'initial' && (
                          <span class="archive-stage-tag">初探情报</span>
                        )}
                      </div>
                      <p class="archive-lore-geo">风土：{fac.geography}</p>
                      <p class="archive-lore-copy">{fac.overview}</p>
                    </article>
                  ))}
                </div>
              </section>
            </div>
          )}

          {activeTab === 'bonds' && (
            <div class="archive-bonds-wrap">
              <div class="archive-section-note">
                已解锁联合羁绊：{visibleBonds.length} / 20 组
              </div>
              {visibleBonds.length === 0 ? (
                <div class="archive-empty-note">
                  随着战役推进与四国指挥官合流，双人羁绊手账将在此自动点亮。
                </div>
              ) : (
                <div class="archive-bonds-grid">
                  {visibleBonds.map((bond) => {
                    const [coA, coB] = bond.pair;
                    const urlA = resolveCoPortraitUrl(coA, 'default');
                    const urlB = resolveCoPortraitUrl(coB, 'default');
                    return (
                      <article
                        key={`${coA}-${coB}`}
                        class="archive-bond-card"
                        data-testid={`archive-bond-${coA}-${coB}`}
                      >
                        <div class="archive-bond-head">
                          <div class="archive-bond-avatars">
                            {urlA && !brokenImgUrls[urlA] && (
                              <span class="archive-bond-avatar-frame">
                                <img
                                  src={urlA}
                                  alt={CO_DEFS[coA].name}
                                  class="archive-co-thumb"
                                  loading="lazy"
                                  decoding="async"
                                  onError={() => markBrokenImg(urlA)}
                                />
                              </span>
                            )}
                            {urlB && !brokenImgUrls[urlB] && (
                              <span class="archive-bond-avatar-frame">
                                <img
                                  src={urlB}
                                  alt={CO_DEFS[coB].name}
                                  class="archive-co-thumb"
                                  loading="lazy"
                                  decoding="async"
                                  onError={() => markBrokenImg(urlB)}
                                />
                              </span>
                            )}
                          </div>
                          <div class="archive-bond-title-wrap">
                            <strong>{bond.title}</strong>
                            <small>
                              {CO_DEFS[coA].name} × {CO_DEFS[coB].name}
                            </small>
                          </div>
                          <span class="archive-bond-stars">
                            {'★'.repeat(bond.stars)} +{bond.bonusPct}%
                          </span>
                        </div>
                        <p class="archive-bond-teaser">{bond.teaser}</p>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

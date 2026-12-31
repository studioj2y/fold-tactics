import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { CoId, CoPortraitVariant, FactionId } from '../core/types';
import { CO_DEFS } from '../data/cos';
import { INTERLUDES, type InterludeSpec } from '../data/interludes';
import {
  getVisibleCoDossiers,
  getVisibleFactionLore,
  getVisibleTagBonds,
  resolveSupportSkitLines,
  WORLD_CHRONICLE_CHAPTERS,
  type VisibleCoDossier
} from '../data/loreArchive';
import { CAMPAIGN_MAPS } from '../data/maps';
import {
  CAMPAIGN_POLAROIDS,
  isMissionPolaroidUnlocked,
  localizeMissionPolaroid,
  type MissionPolaroidSpec
} from '../data/polaroids';
import {
  localizeCoInfo,
  localizeFactionName,
  localizeInterludeSpec,
  localizeTagBonds,
  localizeVisibleCoDossiers,
  localizeVisibleFactionLore,
  localizeWorldChronicles,
  t,
  useLocale,
  useNarrativePack
} from '../i18n';
import type { CampaignProgressMap } from './campaignProgress';
import {
  isInterludeUnlocked,
  resolveInterludeBackdropUrl
} from './interludeProgress';
import { getAvailableVariantsForCo, resolveCoPortraitUrl } from './portraitResolver';
import { FactionEmblem } from './FactionEmblem';
import { StampIcon } from './StampIcons';

export type ArchiveTab = 'cos' | 'world' | 'bonds' | 'interludes' | 'polaroids';

const ORDERED_CAMPAIGN_MAP_IDS: readonly string[] = CAMPAIGN_MAPS.map((m) => m.id);

function findChoiceOptionLabel(spec: InterludeSpec, optionId: string | undefined): string | null {
  if (!optionId) return null;
  for (const beat of spec.beats) {
    if (beat.kind === 'choice') {
      const opt = beat.options.find((o) => o.id === optionId);
      if (opt) return opt.label;
    }
  }
  return null;
}

export interface ArchiveModalProps {
  readonly open: boolean;
  readonly initialCoId?: CoId | null;
  readonly initialTab?: ArchiveTab | null;
  readonly campaignProgress: CampaignProgressMap;
  readonly forceUnlockAllCos: boolean;
  readonly seenInterludes?: readonly string[];
  readonly interludeChoices?: Readonly<Record<string, string>>;
  readonly onReplayInterlude?: (interludeId: string) => void;
  readonly onInspectPolaroid?: (spec: MissionPolaroidSpec) => void;
  readonly onClose: () => void;
}

const PORTRAIT_VARIANT_OPTIONS: readonly {
  readonly id: CoPortraitVariant;
  readonly labelZh: string;
  readonly labelEn: string;
}[] = [
  { id: 'default', labelZh: '常态', labelEn: 'Default' },
  { id: 'happy', labelZh: '喜悦', labelEn: 'Happy' },
  { id: 'serious', labelZh: '凝重', labelEn: 'Serious' },
  { id: 'shocked', labelZh: '惊愕', labelEn: 'Shocked' },
  { id: 'power', labelZh: '必杀', labelEn: 'Power' }
];

export function ArchiveModal(props: ArchiveModalProps) {
  const locale = useLocale();
  const narrativePack = useNarrativePack(locale);
  const isEn = locale === 'en-US';
  const [activeTab, setActiveTab] = useState<ArchiveTab>(props.initialTab ?? 'cos');
  const [selectedCoId, setSelectedCoId] = useState<CoId>('blaze');
  const [selectedVariant, setSelectedVariant] = useState<CoPortraitVariant>('default');
  const [expandedSkitIds, setExpandedSkitIds] = useState<Record<string, boolean>>({});
  const [brokenImgUrls, setBrokenImgUrls] = useState<Record<string, true>>({});
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const detailRef = useRef<HTMLElement | null>(null);

  const seenInterludes = props.seenInterludes ?? [];
  const interludeChoices = props.interludeChoices ?? {};

  const interludeEntries = useMemo(
    () =>
      INTERLUDES.map((rawSpec, idx) => {
        const spec = localizeInterludeSpec(rawSpec, locale, narrativePack) ?? rawSpec;
        return {
          spec,
          code: spec.id === 'interlude_epilogue' ? 'E' : `I${idx}`,
          unlocked: isInterludeUnlocked(
            rawSpec,
            props.campaignProgress,
            seenInterludes,
            ORDERED_CAMPAIGN_MAP_IDS,
            props.forceUnlockAllCos
          ),
          seen: seenInterludes.includes(spec.id),
          chosenLabel: findChoiceOptionLabel(spec, interludeChoices[spec.id])
        };
      }),
    [props.campaignProgress, props.forceUnlockAllCos, seenInterludes, interludeChoices, locale, narrativePack]
  );

  const unlockedInterludeCount = interludeEntries.filter((item) => item.unlocked).length;

  const polaroidEntries = useMemo(
    () =>
      CAMPAIGN_POLAROIDS.map((spec) => {
        const unlocked = isMissionPolaroidUnlocked(
          spec.mapId,
          props.campaignProgress,
          props.forceUnlockAllCos
        );
        const record = props.campaignProgress[spec.mapId] ?? null;
        return {
          spec,
          loc: localizeMissionPolaroid(spec, locale),
          unlocked,
          record
        };
      }),
    [props.campaignProgress, props.forceUnlockAllCos, locale]
  );
  const unlockedPolaroidCount = polaroidEntries.filter((item) => item.unlocked).length;

  const markBrokenImg = (url: string): void => {
    setBrokenImgUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  const visibleDossiers = useMemo(
    () =>
      localizeVisibleCoDossiers(
        getVisibleCoDossiers(props.campaignProgress, props.forceUnlockAllCos),
        locale,
        narrativePack
      ),
    [props.campaignProgress, props.forceUnlockAllCos, locale, narrativePack]
  );

  const visibleFactions = useMemo(
    () =>
      localizeVisibleFactionLore(
        getVisibleFactionLore(props.campaignProgress, props.forceUnlockAllCos),
        locale,
        narrativePack
      ),
    [props.campaignProgress, props.forceUnlockAllCos, locale, narrativePack]
  );

  const visibleBonds = useMemo(
    () =>
      localizeTagBonds(
        getVisibleTagBonds(props.campaignProgress, props.forceUnlockAllCos),
        locale,
        narrativePack
      ),
    [props.campaignProgress, props.forceUnlockAllCos, locale, narrativePack]
  );

  const chronicles = useMemo(
    () => localizeWorldChronicles(WORLD_CHRONICLE_CHAPTERS, locale, narrativePack),
    [locale, narrativePack]
  );

  useEffect(() => {
    if (!props.open) {
      return;
    }
    setActiveTab(props.initialTab ?? 'cos');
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
  }, [props.open, props.initialCoId, props.initialTab, visibleDossiers]);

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
        aria-label={isEn ? 'War Archive' : '战情档案馆'}
      >
        <div class="modal-header archive-header">
          <span class="launcher-header-title">
            <span class="badge">ARCHIVE</span>
            <span>
              {isEn
                ? 'War Archive · Vol. I: Soot & White Feather'
                : '战情档案馆 · 第一卷「煤烟与白羽」'}
            </span>
          </span>
          <button
            type="button"
            class="touch-btn launcher-nav-btn"
            data-testid="archive-close-btn"
            aria-label={isEn ? 'Close War Archive' : '关闭战情档案馆'}
            onClick={props.onClose}
          >
            <StampIcon kind="cancel" />
            <span>{isEn ? 'Close' : '关闭'}</span>
          </button>
        </div>

        <div class="archive-tab-bar" role="tablist" aria-label={isEn ? 'Archive Sections' : '战情档案馆分类'}>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cos'}
            class={`touch-btn ${activeTab === 'cos' ? 'is-active' : ''}`}
            data-testid="archive-tab-cos"
            onClick={() => setActiveTab('cos')}
          >
            {isEn ? 'Commanders' : '指挥官人物志'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'world'}
            class={`touch-btn ${activeTab === 'world' ? 'is-active' : ''}`}
            data-testid="archive-tab-world"
            onClick={() => setActiveTab('world')}
          >
            {isEn ? 'World & Factions' : '势力与世界志'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'bonds'}
            class={`touch-btn ${activeTab === 'bonds' ? 'is-active' : ''}`}
            data-testid="archive-tab-bonds"
            onClick={() => setActiveTab('bonds')}
          >
            {isEn ? 'Tag Bonds' : '羁绊手账'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'interludes'}
            class={`touch-btn ${activeTab === 'interludes' ? 'is-active' : ''}`}
            data-testid="archive-tab-interludes"
            onClick={() => setActiveTab('interludes')}
          >
            {t('archive.tabInterludes', undefined, locale)} ({unlockedInterludeCount}/{INTERLUDES.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'polaroids'}
            class={`touch-btn ${activeTab === 'polaroids' ? 'is-active' : ''}`}
            data-testid="archive-tab-polaroids"
            onClick={() => setActiveTab('polaroids')}
          >
            {isEn ? 'Polaroid Album' : '拍立得纪念册'} ({unlockedPolaroidCount}/{CAMPAIGN_POLAROIDS.length})
          </button>
        </div>

        <div class="archive-body" ref={bodyRef}>
          {activeTab === 'cos' && activeDossier && activeCoDef && (
            <div class="archive-cos-spread">
              <aside class="archive-co-roster" aria-label={isEn ? 'Commander Roster' : '指挥官名录'}>
                <div class="archive-section-note">
                  {isEn
                    ? `Recorded ${visibleDossiers.length} / 12 Commanders`
                    : `已收录 ${visibleDossiers.length} / 12 位战地人物`}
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

                    <div class="archive-expr-bar" role="group" aria-label={isEn ? 'Portrait Expressions' : '立绘神态切换'}>
                      {PORTRAIT_VARIANT_OPTIONS.map((opt) => {
                        const optLabel = isEn ? opt.labelEn : opt.labelZh;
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
                                ? isEn
                                  ? `View ${optLabel} portrait`
                                  : `查看${optLabel}立绘`
                                : isEn
                                  ? `${optLabel} portrait locked`
                                  : `${optLabel}立绘尚未归档`
                            }
                            onClick={() => setSelectedVariant(opt.id)}
                          >
                            {optLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div class="archive-detail-meta">
                    <div class="archive-detail-badges">
                      <span class={`badge faction-bg-${activeDossier.faction}`}>
                        {localizeFactionName(activeDossier.faction, locale)}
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
                        <span class="archive-pref-label">{isEn ? 'Likes' : '喜欢'}</span>
                        <span>{activeDossier.likes}</span>
                      </div>
                      <div class="archive-pref-item">
                        <span class="archive-pref-label">{isEn ? 'Dislikes' : '讨厌'}</span>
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
                        <strong>
                          {isEn
                            ? `Signature Rig · ${activeDossier.name}`
                            : `专属座驾：${activeCoDef.vehicleName}`}
                        </strong>
                      </div>
                      <p class="archive-vehicle-note">{activeDossier.vehicleNote}</p>
                    </div>
                  )}

                  {activeDossier.stage !== 'secretary' && (
                    <div class="archive-bond-summary">
                      <span>
                        {isEn
                          ? `Unlocked Bonds: ${activeBonds.length}`
                          : `已解锁羁绊：${activeBonds.length} 组`}
                      </span>
                      {activeBonds.length > 0 && (
                        <span class="archive-bond-partners">
                          {activeBonds
                            .map((b) => {
                              const partnerId =
                                b.pair[0] === activeDossier.coId ? b.pair[1] : b.pair[0];
                              const partnerName = localizeCoInfo(partnerId, locale).name;
                              return isEn
                                ? `${partnerName} (${b.title})`
                                : `${partnerName}（${b.title}）`;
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
                <h3 class="archive-section-title">
                  {isEn ? 'Foldland World Chronicle' : '千折大陆编年纪要'}
                </h3>
                <div class="archive-chronicle-list">
                  {chronicles.map((chap) => (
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
                  {isEn
                    ? `Continental Powers (${visibleFactions.length} / 5)`
                    : `大陆势力志（已收录 ${visibleFactions.length} / 5）`}
                </h3>
                <div class="archive-faction-list">
                  {visibleFactions.map((fac) => (
                    <article
                      key={fac.faction}
                      class={`archive-lore-card faction-border-${fac.faction} is-faction-card`}
                    >
                      <div class="archive-lore-head">
                        <span class={`badge faction-bg-${fac.faction}`}>
                          <FactionEmblem faction={fac.faction} className="badge-emblem-icon" />
                          {fac.name}
                        </span>
                        <strong>{fac.tagline}</strong>
                        {fac.stage === 'initial' && (
                          <span class="archive-stage-tag">
                            {isEn ? 'Initial Intel' : '初探情报'}
                          </span>
                        )}
                      </div>
                      <p class="archive-lore-geo">
                        {isEn ? `Geography: ${fac.geography}` : `风土：${fac.geography}`}
                      </p>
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
                {isEn
                  ? `Unlocked Tag Bonds: ${visibleBonds.length} / 20`
                  : `已解锁联合羁绊：${visibleBonds.length} / 20 组`}
              </div>
              {visibleBonds.length === 0 ? (
                <div class="archive-empty-note">
                  {isEn
                    ? 'As allied commanders unite across the campaign, their Tag Bond entries will appear here.'
                    : '随着战役推进与四国指挥官合流，双人羁绊手账将在此自动点亮。'}
                </div>
              ) : (
                <div class="archive-bonds-grid">
                  {visibleBonds.map((bond) => {
                    const [coA, coB] = bond.pair;
                    const nameA = localizeCoInfo(coA, locale).name;
                    const nameB = localizeCoInfo(coB, locale).name;
                    const urlA = resolveCoPortraitUrl(coA, 'default');
                    const urlB = resolveCoPortraitUrl(coB, 'default');
                    const firstSkit = bond.supportSkits?.[0] ?? null;
                    const resolvedSkit = firstSkit
                      ? resolveSupportSkitLines(firstSkit, interludeChoices)
                      : null;
                    const isSkitOpen = Boolean(firstSkit && expandedSkitIds[firstSkit.id]);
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
                                  alt={nameA}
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
                                  alt={nameB}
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
                              {nameA} × {nameB}
                            </small>
                          </div>
                          <span class="archive-bond-stars">
                            {'★'.repeat(bond.stars)} +{bond.bonusPct}%
                          </span>
                        </div>
                        <p class="archive-bond-teaser">{bond.teaser}</p>

                        {firstSkit && resolvedSkit && (
                          <div class="archive-skit-block">
                            <div class="archive-skit-bar">
                              <button
                                type="button"
                                class={`touch-btn archive-skit-toggle ${isSkitOpen ? 'is-active' : ''}`}
                                data-testid={`archive-skit-toggle-${coA}-${coB}`}
                                onClick={() =>
                                  setExpandedSkitIds((prev) => ({
                                    ...prev,
                                    [firstSkit.id]: !prev[firstSkit.id]
                                  }))
                                }
                              >
                                {isSkitOpen
                                  ? t('archive.skitToggleClose', undefined, locale)
                                  : t('archive.skitToggleOpen', undefined, locale)}
                                {firstSkit.title ? ` · ${firstSkit.title}` : ''}
                              </button>
                              {resolvedSkit.matchedEchoIds.length > 0 && (
                                <span
                                  class="archive-skit-echo-badge"
                                  data-testid={`archive-skit-echo-${coA}-${coB}`}
                                >
                                  {t('archive.skitEchoTag', undefined, locale)}
                                </span>
                              )}
                            </div>

                            {isSkitOpen && (
                              <div
                                class="archive-skit-lines"
                                data-testid={`archive-skit-lines-${coA}-${coB}`}
                              >
                                {resolvedSkit.lines.map((line, lineIdx) => {
                                  const speaker = CO_DEFS[line.speakerCo];
                                  const speakerName = localizeCoInfo(line.speakerCo, locale).name;
                                  return (
                                    <div key={`${firstSkit.id}-${lineIdx}`} class="archive-skit-line">
                                      <strong class={`faction-ink-${speaker.faction}`}>
                                        {isEn ? `${speakerName}: ` : `${speakerName}：`}
                                      </strong>
                                      <span>{line.text}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'interludes' && (
            <div class="archive-interludes-wrap" data-testid="archive-interludes-panel">
              <div class="archive-section-note">
                {isEn
                  ? `Unlocked Interludes: ${unlockedInterludeCount} / ${INTERLUDES.length} (replay anytime to explore alternate choices)`
                  : `已解锁幕间手记：${unlockedInterludeCount} / ${INTERLUDES.length} 篇（可随时重温并体验不同参谋抉择）`}
              </div>
              <div class="archive-interludes-grid">
                {interludeEntries.map(({ spec, code, unlocked, seen, chosenLabel }) => {
                  const thumbUrl = resolveInterludeBackdropUrl(spec.backdrop);
                  return (
                    <article
                      key={spec.id}
                      class={`archive-interlude-card ${unlocked ? 'is-unlocked' : 'is-locked'}`}
                      data-testid={`archive-interlude-card-${spec.id}`}
                    >
                      <div class="archive-interlude-thumb-wrap">
                        {unlocked && !brokenImgUrls[thumbUrl] ? (
                          <img
                            src={thumbUrl}
                            alt={spec.title}
                            class="archive-interlude-thumb"
                            data-testid={`archive-interlude-thumb-${spec.id}`}
                            loading="eager"
                            decoding="sync"
                            onError={() => markBrokenImg(thumbUrl)}
                          />
                        ) : (
                          <div class="archive-interlude-thumb-fallback">
                            {unlocked ? (
                              <span class="archive-interlude-fallback-glyph">📜</span>
                            ) : (
                              <StampIcon kind="lock" />
                            )}
                          </div>
                        )}
                        <span class="archive-interlude-code">{code}</span>
                        {seen && (
                          <span class="archive-interlude-seen">
                            {isEn ? 'Read' : '已阅'}
                          </span>
                        )}
                      </div>

                      <div class="archive-interlude-body">
                        <div class="archive-interlude-title-row">
                          <strong>
                            {unlocked ? spec.title : isEn ? 'Sealed Note' : '未拆封手记'}
                          </strong>
                          <span class="archive-interlude-time">
                            {unlocked ? spec.timeLabel : '???'}
                          </span>
                        </div>
                        <p class="archive-interlude-loc">
                          {unlocked ? spec.locationLabel : t('archive.interludeLocked', undefined, locale)}
                        </p>
                        {unlocked && chosenLabel && (
                          <div
                            class="archive-interlude-choice-pill"
                            data-testid={`archive-interlude-choice-${spec.id}`}
                          >
                            {t('archive.choiceRecorded', { label: chosenLabel }, locale)}
                          </div>
                        )}
                        <div class="archive-interlude-actions">
                          <button
                            type="button"
                            class={`touch-btn ${unlocked ? 'is-active' : ''}`}
                            disabled={!unlocked || !props.onReplayInterlude}
                            data-testid={`archive-replay-${spec.id}`}
                            onClick={() => props.onReplayInterlude?.(spec.id)}
                          >
                            {unlocked
                              ? t('archive.replayInterlude', undefined, locale)
                              : t('archive.interludeLocked', undefined, locale)}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'polaroids' && (
            <div class="archive-polaroids-wrap" data-testid="archive-polaroids-panel">
              <div class="archive-section-note">
                {isEn
                  ? `Collected Commemorative Polaroids: ${unlockedPolaroidCount} / ${CAMPAIGN_POLAROIDS.length} (clear each campaign mission to unlock its illustrated Polaroid)`
                  : `已收录战地拍立得纪念卡：${unlockedPolaroidCount} / ${CAMPAIGN_POLAROIDS.length} 张（通关对应战役关卡自动解锁本关专属插画纪念卡，点击可放大端详）`}
              </div>
              <div class="archive-polaroids-grid">
                {polaroidEntries.map(({ spec, loc, unlocked, record }) => (
                  <button
                    key={spec.id}
                    type="button"
                    disabled={!unlocked}
                    class={`archive-polaroid-card ${unlocked ? 'is-unlocked' : 'is-locked'}`}
                    data-testid={`archive-polaroid-card-${spec.mapId}`}
                    onClick={() => unlocked && props.onInspectPolaroid?.(spec)}
                  >
                    <div class="archive-polaroid-frame">
                      {unlocked && !brokenImgUrls[spec.artUrl] ? (
                        <img
                          src={spec.artUrl}
                          alt={`${spec.code} ${loc.title}`}
                          class="archive-polaroid-thumb"
                          data-testid={`archive-polaroid-thumb-${spec.mapId}`}
                          loading="lazy"
                          decoding="async"
                          onError={() => markBrokenImg(spec.artUrl)}
                        />
                      ) : (
                        <div class="archive-polaroid-locked-art">
                          <StampIcon kind="lock" className="archive-polaroid-lock-icon" />
                          <span>
                            {isEn ? `Clear ${spec.code}` : `通关 ${spec.code} 解锁`}
                          </span>
                        </div>
                      )}
                      <span class="archive-polaroid-code">{spec.code}</span>
                      {unlocked && record && (
                        <span
                          class={`archive-polaroid-rank rank-${record.bestRank.toLowerCase()}`}
                        >
                          {record.bestRank}
                        </span>
                      )}
                    </div>
                    <div class="archive-polaroid-meta">
                      <strong>{unlocked ? loc.title : isEn ? 'Unexposed Film' : '未显影底片'}</strong>
                      <small>{unlocked ? loc.location : loc.act}</small>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

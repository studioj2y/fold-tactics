# Foldout Tactics World Narrative, Interactive Surfaces & 5-State Portrait Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `0-1 ~ 2-4` and the 12 COs into Book 1 (*煤烟与白羽*) of a living *Advance Wars: Dual Strike*-style retro-mechanical adventure world via a sequential Foldout Continent Map, an anti-spoiler Battle Archive, rewritten character-driven scripts + Battlefield Radio Toasts, 5-state CO portraits (including full-screen dynamic `power` half-body cutouts), and full-screen `PowerCutInBanner`.

**Architecture:** All narrative/world data stays strictly in pure static modules (`src/data/worldAtlas.ts`, `src/data/loreArchive.ts`, `assets/maps/*.json`) and optional readonly TypeScript fields in `src/core/types.ts` without altering core combat/AI runtime logic. UI surfaces (`WorldMapView`, `ArchiveModal`, upgraded `StoryTheaterModal`, `BattleRadioToast`, `PowerCutInBanner`) resolve CO portraits through `resolveCoPortraitUrl` with graceful fallback to `<coId>.webp`, keeping code/UI decoupled from Phase 3's 48 portrait generations while preserving Approach C (`pos3dHint`, `bondPointsThreshold`, `supportSkits`) data seams.

**Tech Stack:** TypeScript 5.7, Preact 10, Vite 6, Vitest 3, Playwright 1.50, Python 3.10 + Pillow/numpy (`tools/paper_pipeline/process_cutouts.py`).

**Spec:** [2026-12-04-world-narrative-and-archive-design.md](file:///d:/Pt/Antigravity/Ideas/fold-tactics/docs/superpowers/specs/2026-12-04-world-narrative-and-archive-design.md)

## Global Constraints

- `src/core/` and `src/ai/` MUST remain 100% pure: zero DOM, Audio, Three.js, `Math.random()`, or `Date.now()` imports; only optional readonly TypeScript interface additions are allowed in `src/core/types.ts`.
- Palette single source of truth: use `PAPER_PALETTE` from `src/render/palette.ts` (`#3A2A1E` warm ink; **strictly zero `#000000` pure black** anywhere in CSS, SVG, or generated WebPs; zero text/letters/numbers/kanji inside portrait art).
- Ariel strict anti-spoiler rule: prior to clearing `campaign_2_3` (when `!forceUnlockAll`), Archive displays only an ordinary HQ Chief Secretary entry (ZERO mention of vehicles, combat abilities, or "sealed/classified/non-combat" hints), Tag Bonds hides Ariel's pairs, and Skirmish hides `pick-co-ariel` completely (11 CO buttons before `2-3`, 12 after `2-3`).
- Sequential campaign progression: `prologue_0_1` unlocked initially; clearing `CAMPAIGN_MAPS[i]` unlocks `CAMPAIGN_MAPS[i + 1]` (`0-1` -> `2-4`); `?unlock_all=1` unlocks all 11 missions, 12 COs, and all Archive entries; `ironstack_campaign_v1` `localStorage` format remains 100% backward compatible.
- Clickable stability: NEVER place infinite CSS `transform` animations on interactive/clickable buttons (causes Playwright click timeouts); use `box-shadow` pulse or one-shot entrance animations only.
- Windows PowerShell command syntax: always prefix commands with `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics;`, use `npm.cmd` / `npx.cmd`, and chain checks with `; if ($LASTEXITCODE -eq 0) { ... }` (never `&&`).
- Phase 3 image production: generate all 48 new portrait masters directly via `image-generator` anchored on existing `assets/portraits_raw/<coId>.jpg`, build via `npm.cmd run paper:build`, and visually inspect cutouts/E2E screenshots via research/QA subagent (never load bulk `.png` screenshots into main agent context).

## Review Focus

- **Legacy / malformed `ironstack_campaign_v1` saves**: players updating from an older build who cleared `campaign_1_4` without clearing `prologue_0_2` (or corrupted JSON values) must never crash, and clearing `campaign_1_4` unlocks up to the frontier without losing prior rank stamps (pinned in Task 1).
- **Cross-surface Ariel pre-`2-3` leak**: Archive CO list, Archive World/Tag Bond tabs, and Skirmish CO grid must simultaneously suppress Ariel's combat persona and bonds until `campaign_2_3` is recorded or `?unlock_all=1` is active (pinned in Tasks 1, 2, 7, 8).
- **Missing / partial 5-state portrait variant fallback**: when `<coId>_{happy,serious,shocked,power}.webp` is missing on disk or disabled in `paperManifest`, `resolveCoPortraitUrl` and UI components must deterministically fall back to `<coId>.webp` (or SVG silhouette if `default` is absent) with zero 404 console errors (pinned in Tasks 1, 4, 5, 6).
- **Story Theater rapid-tap & replay isolation**: clicking during typewriter reveal completes the full line first instead of skipping unread text; `Replay` mode plays `introScript` (plus `outroScript` if cleared) and exits cleanly back to `WorldMapView` without restarting or mutating match state (pinned in Task 5).
- **Forced-landscape mobile & full-screen Cut-in layout bounds**: `WorldMapView`, `ArchiveModal`, and the upgraded full-screen `PowerCutInBanner` must fit `--app-vw` / `--app-vh` cleanly at both `1280×720` desktop and `390×844` forced-landscape mobile without clipping dismiss/action buttons (pinned in Tasks 6, 7, 8).

---

## File Structure

| File | Responsibility | Task |
| :--- | :--- | :--- |
| `src/core/types.ts` | Extend `CoPortraitVariant`, `StoryDialogueMood`, `BattleRadioQuip`, `StoryDialogueLine`, `CampaignMetaSpec`, `CoDef` | Task 1 |
| `src/ui/portraitResolver.ts` | Pure variant URL resolution & fallback logic (`default`/`happy`/`serious`/`shocked`/`power`) | Task 1 |
| `src/ui/campaignProgress.ts` | Sequential mission unlock helper, frontier detection, Archive/Ariel visibility predicates | Task 1 |
| `src/data/cos/index.ts` | Add `powerCry: { cop, scop }` lines for all 12 COs | Task 1 |
| `src/data/worldAtlas.ts` | Foldland 5 region specs (with `pos3dHint` for Approach C) & 11 campaign node graph | Task 2 |
| `src/data/loreArchive.ts` | World timeline, 5 faction dossiers, 12 CO bios (with Ariel mundane secretary vs full bio), all 20 Tag bonds (with `supportSkits` seam) | Task 2 |
| `assets/maps/{prologue_0_*,campaign_*}.json` | Rewritten 6–10 line character scripts (`expression`, `mood`, `actLabel`, `regionId`, `battleQuips`) + separated hint notes | Task 3 |
| `tools/paper_pipeline/process_cutouts.py` | Process 5 portrait variants (`512×512` mood + `768×576` RGBA chroma-key `power`) and emit `AVAILABLE_CO_PORTRAIT_VARIANTS` | Task 4 |
| `src/generated/paperManifest.ts` | Auto-generated manifest containing `AVAILABLE_CO_PORTRAITS` + `AVAILABLE_CO_PORTRAIT_VARIANTS` | Task 4, 9, 10 |
| `src/ui/BattleRadioToast.tsx` | Non-blocking 2.4s mini-portrait + 1-line battlefield radio toast | Task 5 |
| `src/ui/StoryTheaterModal.tsx` | Multi-expression portraits, mood micro-motion, act interlude banner, typewriter reveal, replay mode | Task 5 |
| `src/ui/PowerCutInBanner.tsx` | Full-viewport speed-line stage, pop-out RGBA `power` half-body, dual-CO Tag confrontation, `powerCry` | Task 6 |
| `src/ui/WorldMapView.tsx` | SVG Foldland continent campaign selector, fogged future paths, rank pins, `[重温剧情]` + `[切换列表]` | Task 7 |
| `src/ui/ArchiveModal.tsx` | 3-tab Battle Archive (`人物志` / `势力与世界志` / `羁绊手账`) + 5-state portrait switcher | Task 7 |
| `src/ui/TitleScreen.tsx`, `src/ui/MatchHud.tsx`, `src/ui/App.tsx`, `src/style.css` | Wire `[战情档案馆]`, `WorldMapView`, `BattleRadioToast`, `StoryTheaterModal` replay, full-screen `PowerCutInBanner`, hide pre-`2-3` `pick-co-ariel` | Task 5, 6, 7 |
| `tests/core/worldProgression.test.ts`, `tests/core/loreArchive.test.ts`, `tests/core/campaignAndScoring.test.ts`, `tests/render/paperPipeline.test.ts`, `tests/render/narrativeUi.test.ts`, `tests/e2e/visual.spec.ts` | Unit + pipeline + component + Playwright visual regressions | Tasks 1–8, 10 |
| `docs/PAPER_ASSET_PROMPTS.md`, `docs/PORTRAIT_BRIEF.md`, `AGENTS.md`, `assets/portraits_raw/*`, `public/assets/portraits/*` | Remove outdated portrait ban, document 5-state specs, generate & verify 48 new CO portraits | Task 4, 9, 10 |

---

### Task 1: Core Types, 5-State Portrait Resolver, Progression Helpers & `powerCry` Copy

**Files:**
- Modify: `src/core/types.ts:116-184`
- Create: `src/ui/portraitResolver.ts`
- Modify: `src/ui/campaignProgress.ts:1-95`
- Modify: `src/data/cos/index.ts:24-293`
- Create: `tests/core/worldProgression.test.ts`

**Interfaces:**
- Consumes: `CampaignProgressMap`, `CO_DEFS`, `CAMPAIGN_MAPS`
- Produces:
  - `CoPortraitVariant`, `StoryDialogueExpression`, `StoryDialogueMood`, `BattleRadioQuip`, extended `StoryDialogueLine`, `CampaignMetaSpec`, `CoDef` in `src/core/types.ts`
  - `resolveCoPortraitUrl(coId: CoId, variant: CoPortraitVariant, manifestVariants?: Readonly<Record<string, readonly CoPortraitVariant[]>>, basePortraits?: readonly string[]): string | null` in `src/ui/portraitResolver.ts`
  - `isCampaignMapUnlocked(mapId: string, progress: CampaignProgressMap, orderedMapIds: readonly string[], forceUnlockAll?: boolean): boolean`
  - `getNextCampaignFrontierId(progress: CampaignProgressMap, orderedMapIds: readonly string[]): string`
  - `isArielIdentityRevealed(progress: CampaignProgressMap, forceUnlockAll?: boolean): boolean`

- [ ] **Step 1: Write failing tests in `tests/core/worldProgression.test.ts`**

Cover:
1. Sequential map unlock on fresh save (`prologue_0_1` true, `prologue_0_2` false), progressive unlock as each map completes, legacy save with `campaign_1_4` cleared unlocks `campaign_2_1` cleanly without throwing, and `forceUnlockAll = true` unlocks all 11 maps.
2. `isArielIdentityRevealed(progress, false)` returns `false` until `campaign_2_3` is cleared (`true` afterward or when `forceUnlockAll = true`).
3. `resolveCoPortraitUrl` returns `/assets/portraits/<coId>_<variant>.webp` when present in `manifestVariants`, falls back to `/assets/portraits/<coId>.webp` when the variant is missing but `<coId>` is in `basePortraits`, and returns `null` when both are absent.
4. `CO_DEFS` every entry (`12` COs) defines non-empty `powerCry.cop` and `powerCry.scop`.

- [ ] **Step 2: Run test to verify it fails**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npx.cmd vitest run tests/core/worldProgression.test.ts`
Expected: FAIL because `portraitResolver.ts` and new exports in `campaignProgress.ts` / `powerCry` do not exist yet.

- [ ] **Step 3: Extend types in `src/core/types.ts` & add `powerCry` in `src/data/cos/index.ts`**

In `src/core/types.ts`:
- Export `CoPortraitVariant = 'default' | 'happy' | 'serious' | 'shocked' | 'power'`, `StoryDialogueExpression = 'default' | 'happy' | 'serious' | 'shocked'`, `StoryDialogueMood = 'calm' | 'excited' | 'angry' | 'smug' | 'shocked'`, and `BattleRadioQuip { id: string; trigger: 'co_deploy' | 'boss_part_down' | 'tag_relay'; speakerCo: CoId; targetPartId?: BossPartId; text: string; expression?: StoryDialogueExpression }`.
- Add optional `powerCry?: { readonly cop: string; readonly scop: string }` on `CoDef`.
- Add optional `expression?: StoryDialogueExpression` and `mood?: StoryDialogueMood` on `StoryDialogueLine`.
- Add optional `actLabel?: string`, `regionId?: string`, and `battleQuips?: readonly BattleRadioQuip[]` on `CampaignMetaSpec`.
In `src/data/cos/index.ts`: add distinct spirited COP & SCOP battle cries (`powerCry`) for all 12 COs (`blaze` through `zero`).

- [ ] **Step 4: Implement `src/ui/portraitResolver.ts` & extend `src/ui/campaignProgress.ts`**

- `src/ui/portraitResolver.ts`: pure helper `resolveCoPortraitUrl` checking `AVAILABLE_CO_PORTRAIT_VARIANTS` (with fallback to `AVAILABLE_CO_PORTRAITS` for `'default'`); also export `getAvailableVariantsForCo(coId)` for `ArchiveModal`.
- `src/ui/campaignProgress.ts`: export `isCampaignMapUnlocked`, `getNextCampaignFrontierId`, and `isArielIdentityRevealed` (`Boolean(forceUnlockAll || progress['campaign_2_3'])`). Keep `loadCampaignProgress` tolerant of malformed or out-of-order entries in `ironstack_campaign_v1`.

- [ ] **Step 5: Run Vitest + typecheck to verify pass**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npm.cmd run typecheck; if ($LASTEXITCODE -eq 0) { npx.cmd vitest run tests/core/worldProgression.test.ts tests/core/commanders.test.ts }`
Expected: PASS on all checks and tests.

- [ ] **Step 6: Commit**

```powershell
Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; git add src/core/types.ts src/ui/portraitResolver.ts src/ui/campaignProgress.ts src/data/cos/index.ts tests/core/worldProgression.test.ts; if ($LASTEXITCODE -eq 0) { git commit -m "feat(narrative): add 5-state portrait types, progression helpers, and CO power cries" }
```

---

### Task 2: Foldland World Atlas (`worldAtlas.ts`) & Battle Archive Lore (`loreArchive.ts`)

**Files:**
- Create: `src/data/worldAtlas.ts`
- Create: `src/data/loreArchive.ts`
- Create: `tests/core/loreArchive.test.ts`

**Interfaces:**
- Consumes: `CoId`, `FactionId`, `StoryDialogueLine`, `CO_DEFS`, `getTagSynergyInfo`, `CampaignProgressMap`, `isArielIdentityRevealed`, `isCoUnlocked`
- Produces:
  - `WORLD_ATLAS_REGIONS: readonly WorldMapRegionSpec[]` (5 Foldland regions with `svgPath`, `labelPos`, `pos3dHint`), `WORLD_ATLAS_NODES: readonly WorldMapNodeSpec[]` (11 nodes `0-1 ~ 2-4` with `mapId`, `regionId`, `coord2d`, `pos3dHint`, `featuredCos`, `regionBlurb`)
  - `WORLD_CHRONICLE_CHAPTERS`, `FACTION_LORE_ENTRIES` (`苍翠议会 = 翠林守望`), `CO_ARCHIVE_DOSSIERS`, `TAG_BOND_LORE_ENTRIES` (20 official combinations matching `src/core/coRules.ts`, plus `bondPointsThreshold` & `supportSkits` Approach C fields)
  - Pure unlock selectors: `getVisibleCoDossiers(progress, forceUnlockAll)`, `getVisibleFactionLore(progress, forceUnlockAll)`, `getVisibleTagBonds(progress, forceUnlockAll)`

- [ ] **Step 1: Write failing tests in `tests/core/loreArchive.test.ts`**

Assert:
1. All 5 Foldland regions exist (`crimson_basin`, `verdant_woods`, `azure_skies`, `amber_marsh`, `soot_rail`) with `pos3dHint` seams, and `WORLD_ATLAS_NODES` has 11 entries matching `CAMPAIGN_MAPS` IDs 1:1.
2. `FACTION_LORE_ENTRIES` covers all 5 factions and labels Verdant as `翠林守望` (never `林海炮学`).
3. Pre-`2-3` Ariel anti-spoiler test: with empty progress (`{}`) and `forceUnlockAll = false`, `getVisibleCoDossiers` returns Ariel in `'secretary'` stage where `bio`, `vehicleNote`, `roleLabel`, `likes`, `dislikes` contain NONE of `白羽传令号`, `封存`, `机密`, `非作战`, `战车`, `座驾`, or skill mechanics; and `getVisibleTagBonds` returns `0` entries containing `'ariel'`.
4. Post-`2-3` progress (`{ campaign_2_3: ... }`): `getVisibleCoDossiers` returns Ariel in `'revealed'` stage with `白羽传令号` lore, and `getVisibleTagBonds` includes `ariel` pairs.
5. Every one of the 20 Tag pairs defined in `TAG_BOND_LORE_ENTRIES` matches `getTagSynergyInfo(a, b)` (`name` and `stars`) in `src/core/coRules.ts` cleanly!

- [ ] **Step 2: Run test to verify it fails**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npx.cmd vitest run tests/core/loreArchive.test.ts`
Expected: FAIL with missing module errors.

- [ ] **Step 3: Create `src/data/worldAtlas.ts`**

Define 5 SVG landmass polygons + decorative rivers/rails for the Foldland continent viewBox (`0 0 960 520`), 11 ordered mission nodes (`prologue_0_1` -> `campaign_2_4`) along an intuitive west-to-east route (`绯红盆地 -> 苍翠雾林 -> 蔚蓝空港 -> 琥珀湿地 -> 中线河谷/要塞 -> 东境铁道带`), with `pos3dHint` reserved for Approach C.

- [ ] **Step 4: Create `src/data/loreArchive.ts`**

Write full *Advance Wars: Dual Strike*-toned dossiers for:
- **千折大陆简史**: 静电浩劫 → 煤油纪元 → 旧硅之谜 & 第一卷序引。
- **5 大势力风土**: 绯红联邦（铁血重工）、苍翠议会（翠林守望）、蔚蓝同盟（河谷空港）、琥珀共和（商贸湿地）、煤烟辛迪加（旧硅财团，含 `1-1` 初识版 vs `2-4` 揭晓版文案）。
- **12 位 CO 完整档案**（对齐 Spec §4.5 性格核心、喜好/讨厌、座驾轶事与经典语录；包含 `cinder` / `cog` / `zero` 的初遇版与 `2-4` 完全版，以及 `ariel` 的日常首席战情秘书 `secretaryProfile` 与 `2-3` 后的 `revealed` 英雄档案）。
- **20 组 Tag 羁绊小传**：按 `src/core/coRules.ts` exact pair names & star tiers 补齐双人拌嘴段子与 Approach C `bondPointsThreshold` / `supportSkits?: []` 预留字段；实现 `getVisibleCoDossiers` / `getVisibleFactionLore` / `getVisibleTagBonds`。

- [ ] **Step 5: Run Vitest + typecheck to verify pass**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npm.cmd run typecheck; if ($LASTEXITCODE -eq 0) { npx.cmd vitest run tests/core/loreArchive.test.ts }`
Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; git add src/data/worldAtlas.ts src/data/loreArchive.ts tests/core/loreArchive.test.ts; if ($LASTEXITCODE -eq 0) { git commit -m "feat(narrative): add Foldland world atlas and battle archive lore data" }
```

---

### Task 3: Rewrite All 11 Campaign Scripts (`0-1 ~ 2-4`) & Battle Radio Quips

**Files:**
- Modify: `assets/maps/prologue_0_1.json` .. `assets/maps/prologue_0_3.json`
- Modify: `assets/maps/campaign_1_1.json` .. `assets/maps/campaign_1_4.json`
- Modify: `assets/maps/campaign_2_1.json` .. `assets/maps/campaign_2_4.json`
- Modify: `tests/core/campaignAndScoring.test.ts`

**Interfaces:**
- Consumes: `StoryDialogueLine`, `CampaignMetaSpec`, `BattleRadioQuip`, `worldAtlas` region IDs
- Produces: Rich 6–10 line `introScript` and 4–6 line `outroScript` across all 11 maps with `expression`, `mood`, `actLabel` on `0-1`/`1-1`/`2-1`, `regionId`, and `battleQuips` (keeping tutorial mechanics cleanly isolated inside `hints[]`)

- [ ] **Step 1: Add script quality & anti-spoiler assertions to `tests/core/campaignAndScoring.test.ts`**

Add a test `'enforces narrative richness, mood tags, and Ariel anti-spoiler rules across all 11 campaign scripts'` asserting:
1. Every `CAMPAIGN_MAPS` entry has `regionId`, `introScript.length >= 6`, `outroScript.length >= 4`, valid `expression` values (`default`/`happy`/`serious`/`shocked`), and non-empty `battleQuips` (`2-4` includes `boss_part_down` quips for `'engine'` and `'boiler'`).
2. `prologue_0_1`, `campaign_1_1`, and `campaign_2_1` define `actLabel`.
3. Every `ariel` dialogue line prior to `campaign_2_3` never mentions `白羽传令号`, `双重轰鸣`, or `遭遇战解锁`, and `campaign_2_4.outroScript` stays 100% in-universe (no "模拟演习场/解锁进选将" fourth-wall break; closes on stopping 雷鸣号 and Soot retreat toward 烟囱塔).

- [ ] **Step 2: Run test to verify it fails**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npx.cmd vitest run tests/core/campaignAndScoring.test.ts`
Expected: FAIL on existing short 3-line scripts and missing `regionId` / `actLabel` / `battleQuips`.

- [ ] **Step 3: Rewrite Prologue (`0-1`, `0-2`, `0-3`) campaign blocks**

Update `prologue_0_1.json`, `prologue_0_2.json`, `prologue_0_3.json`: preserve `rows`, `units`, `players`, `parDays`, `hints` unchanged; rewrite `introScript` & `outroScript` for lively Blaze/Dolly banter + Robin's cheeky arrival + Ariel's crisp objective secretary tone; add `actLabel` (`序章 · 边界来信` on `0-1`), `regionId`, and `battleQuips` (`co_deploy`).

- [ ] **Step 4: Rewrite Act 1 (`1-1`, `1-2`, `1-3`, `1-4`) campaign blocks**

Update `campaign_1_1.json` .. `campaign_1_4.json`: add `actLabel` (`第一幕 · 四国巡访` on `1-1`), `regionId`, lively ensemble chemistry (Hilda + Cinder curtain call, Celine vs Noah storm debate, Claudia vs Seven ledger & supply banter + Cog's knitting introduction), plant Ariel's single tiny veteran windage slip in `1-2` or `1-4` (immediately brushed off as "archival tables"), and add `battleQuips`.

- [ ] **Step 5: Rewrite Act 2 (`2-1`, `2-2`, `2-3`, `2-4`) campaign blocks**

Update `campaign_2_1.json` .. `campaign_2_4.json`: add `actLabel` (`第二幕 · 煤烟与白羽` on `2-1`), `regionId`, Zero's chilling recognition beat on Ariel's cadence in `2-1`, Blaze + Dolly's sync breakthrough in `2-2`, Ariel's triumphant `2-3` reveal against Zero (`serious` -> `白羽传令号` `co_deploy` quip -> Zero `shocked`), and `2-4` all-nation finale vs Cinder & Cog aboard 雷鸣号 (including `engine`/`boiler` `boss_part_down` quips and an in-universe epilogue teasing eastern `烟囱塔`).

- [ ] **Step 6: Verify all 11 maps pass Vitest and `audit:map`**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npx.cmd vitest run tests/core/campaignAndScoring.test.ts tests/core/mapAudit.test.ts`
Expected: PASS with 0 errors and 0 warnings across all 11 maps.

- [ ] **Step 7: Commit**

```powershell
Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; git add assets/maps/ tests/core/campaignAndScoring.test.ts; if ($LASTEXITCODE -eq 0) { git commit -m "feat(narrative): rewrite 11 campaign mission scripts and add battle radio quips" }
```

---

### Task 4: 5-State Portrait Pipeline (`process_cutouts.py`), Manifest & Legacy Prompt Cleanup

**Files:**
- Modify: `tools/paper_pipeline/process_cutouts.py:570-658`
- Modify: `src/generated/paperManifest.ts` (regenerated by `paper:build`)
- Modify: `docs/PAPER_ASSET_PROMPTS.md:1-20`
- Modify: `tests/render/paperPipeline.test.ts`

**Interfaces:**
- Consumes: `assets/portraits_raw/<coId>.jpg`, optional `<coId>_{happy,serious,shocked}.{jpg,png}`, optional `<coId>_power.{png,jpg}`
- Produces:
  - `public/assets/portraits/<coId>.webp`, `<coId>_{happy,serious,shocked}.webp` (`512×512` RGB WebP), `<coId>_power.webp` (`768×576` RGBA transparent WebP chroma-keyed from `#00A8E8` with dark-ink clamp & no pure `#000000`)
  - `AVAILABLE_CO_PORTRAITS: readonly string[]` + `AVAILABLE_CO_PORTRAIT_VARIANTS: Readonly<Record<string, readonly ('default' | 'happy' | 'serious' | 'shocked' | 'power')[]>>` in `src/generated/paperManifest.ts`

- [ ] **Step 1: Extend `tests/render/paperPipeline.test.ts` with multi-variant & RGBA `_power` chroma-key checks**

Add tests (via `--self-test` JSON report expansion) asserting:
1. Synthetic `_power` `#00A8E8` chroma-key image extracts a clean RGBA `768×576` image (transparent corners `alpha === 0`, opaque center `alpha === 255`, zero pure `#000000` opaque pixels).
2. Manifest writer preserves `AVAILABLE_CO_PORTRAITS` AND emits valid `AVAILABLE_CO_PORTRAIT_VARIANTS` entries matching files present in `public/assets/portraits/`.

- [ ] **Step 2: Run pipeline test to verify it fails**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npx.cmd vitest run tests/render/paperPipeline.test.ts`
Expected: FAIL because `--self-test` doesn't report `powerRgbaChromaClean` or `portraitVariants` yet.

- [ ] **Step 3: Update `tools/paper_pipeline/process_cutouts.py` & `docs/PAPER_ASSET_PROMPTS.md`**

- In `process_portraits()`: loop each `coId` across `('default', 'happy', 'serious', 'shocked', 'power')`.
  - Mood variants (`default`/`happy`/`serious`/`shocked`): existing `512×512` cotton-tooth + faction glaze + warm ink floor RGB WebP (`quality=85, method=6`), skipping absent optional files without failing.
  - `'power'` variant: detect `<coId>_power.{png,jpg}`, apply existing `#00A8E8` chroma-key background removal & despill (preserving the 4mm ivory die-cut border cleanly), aspect-fit pad/scale to `768×576` RGBA, apply warm ink floor (`>= (28, 20, 16)`) on opaque pixels, save RGBA WebP (`quality=88, method=6`) to `public/assets/portraits/<coId>_power.webp`.
- In `write_ts_manifest()`: compute `AVAILABLE_CO_PORTRAIT_VARIANTS` by inspecting existing `<coId>[_{variant}].webp` files and export it cleanly alongside unchanged `AVAILABLE_CO_PORTRAITS`.
- In `docs/PAPER_ASSET_PROMPTS.md`: replace lines 9’s outdated "AGENTS.md 严格禁止使用生图工具绘制指挥官人物立绘或人脸" warning with a note pointing to `docs/PORTRAIT_BRIEF.md` & the 2026-12-04 5-state in-house image-to-image workflow.

- [ ] **Step 4: Run `npm.cmd run paper:build`, `typecheck`, and `paperPipeline.test.ts`**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npm.cmd run paper:build; if ($LASTEXITCODE -eq 0) { npm.cmd run typecheck }; if ($LASTEXITCODE -eq 0) { npx.cmd vitest run tests/render/paperPipeline.test.ts }`
Expected: PASS; `paperManifest.ts` now exports `AVAILABLE_CO_PORTRAIT_VARIANTS` with `["default"]` for all 12 COs cleanly.

- [ ] **Step 5: Commit**

```powershell
Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; git add tools/paper_pipeline/process_cutouts.py src/generated/paperManifest.ts docs/PAPER_ASSET_PROMPTS.md tests/render/paperPipeline.test.ts; if ($LASTEXITCODE -eq 0) { git commit -m "feat(pipeline): support 5-state CO portraits and RGBA power chroma-key cutouts" }
```

---

### Task 5: Upgrade `StoryTheaterModal`, Create `BattleRadioToast`, & Wire App State

**Files:**
- Create: `src/ui/BattleRadioToast.tsx`
- Modify: `src/ui/StoryTheaterModal.tsx:1-151`
- Modify: `src/ui/App.tsx` (HUD props, radio toast trigger, typewriter skip param, replay mode)
- Modify: `src/style.css`
- Create: `tests/render/narrativeUi.test.ts`

**Interfaces:**
- Consumes: `resolveCoPortraitUrl`, `StoryDialogueLine`, `BattleRadioQuip`, `CoDef`
- Produces:
  - `<BattleRadioToast quip={...} onDismiss={...} />` (`data-testid="battle-radio-toast"`)
  - `<StoryTheaterModal />` accepting `actLabel?: string | null`, `replayMode?: boolean`, `instantText?: boolean`, `expression` portrait lookup, `mood` animation class, click-to-complete typewriter
  - Pure testable helpers `stepTheaterAdvance(isRevealed: boolean, lineIndex: number, totalLines: number): 'reveal' | 'next' | 'close'` and `pickBattleRadioQuip(quips: readonly BattleRadioQuip[] | undefined, trigger: BattleRadioQuip['trigger'], speakerCo?: CoId, targetPartId?: BossPartId): BattleRadioQuip | null`

- [ ] **Step 1: Write component/helper tests in `tests/render/narrativeUi.test.ts` (Part 1: StoryTheater & BattleRadioToast)**

Assert:
1. `stepTheaterAdvance(false, 0, 4) === 'reveal'`, `stepTheaterAdvance(true, 0, 4) === 'next'`, `stepTheaterAdvance(true, 3, 4) === 'close'`.
2. `resolveCoPortraitUrl(coId, line.expression ?? 'default', ...)` selects variant URLs when present and falls back cleanly to `default`.
3. `pickBattleRadioQuip` matches `co_deploy` (`speakerCo`), `tag_relay`, and `boss_part_down` (`targetPartId`) cleanly against `campaign.battleQuips`.

- [ ] **Step 2: Run test to verify it fails**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npx.cmd vitest run tests/render/narrativeUi.test.ts`
Expected: FAIL because `narrativeUi.test.ts` targets uncreated helpers/components.

- [ ] **Step 3: Implement `src/ui/BattleRadioToast.tsx` and upgrade `src/ui/StoryTheaterModal.tsx`**

- `StoryTheaterModal.tsx`:
  - Accept optional `actLabel?: string | null`, `replayMode?: boolean`, `instantText?: boolean`.
  - Maintain revealed character count on `lineIndex` changes; reset or show immediately when `instantText || prefersReducedMotion`; clicking `[data-testid="story-next-btn"]` or pressing `Enter`/`Space` finishes revealing first if incomplete, then advances; `[data-testid="story-skip-btn"]` exits immediately.
  - Pass `expression={current.expression ?? 'default'}` to `TheaterPortrait` using `resolveCoPortraitUrl`, and add `.is-mood-${current.mood ?? 'calm'}` on the active speaker portrait + preload next line's portrait URL.
  - Display `actLabel` pill banner cleanly on line `0` when present.
- `BattleRadioToast.tsx`:
  - Render compact non-blocking paper radio card (`pointer-events: auto` only for optional click-dismiss, never covering board) showing miniature CO `expression` portrait + speaker badge + 1-line `text`.
- Export pure `stepTheaterAdvance` and `pickBattleRadioQuip` helpers so Vitest Node environment tests every edge case directly without needing heavy DOM mocking.

- [ ] **Step 4: Wire `BattleRadioToast` and Story Theater replay callback in `src/ui/App.tsx` & `src/style.css`**

- Auto-dismiss `BattleRadioToast` after `2400ms` (triggered on `CoDeployed`, `BossPartDestroyed`, and `TagTurnStarted` in `triggerPresentationEvents`, deduplicated per unit/part).
- Add CSS rules in `src/style.css` (using `PAPER_PALETTE` vars, zero `#000000`, one-shot entrance & mood keyframes only on inner non-button artwork).
- Support `storyReplayQueue` state in `App.tsx` so `[重温剧情]` from Campaign Map plays `intro` (and `outro` if cleared) then closes straight back to launcher/map without restarting match state.

- [ ] **Step 5: Run Vitest + typecheck**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npm.cmd run typecheck; if ($LASTEXITCODE -eq 0) { npx.cmd vitest run tests/render/narrativeUi.test.ts }`
Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; git add src/ui/BattleRadioToast.tsx src/ui/StoryTheaterModal.tsx src/ui/App.tsx src/style.css tests/render/narrativeUi.test.ts; if ($LASTEXITCODE -eq 0) { git commit -m "feat(ui): upgrade StoryTheater with expressions/typewriter and add BattleRadioToast" }
```

---

### Task 6: Full-Screen High-Impact `PowerCutInBanner` Redesign

**Files:**
- Modify: `src/ui/PowerCutInBanner.tsx:1-157`
- Modify: `src/ui/App.tsx:927-978` (pass `powerCry` banner copy cleanly)
- Modify: `src/style.css:510-650,2955-2980`
- Modify: `tests/render/narrativeUi.test.ts`

**Interfaces:**
- Consumes: `resolveCoPortraitUrl(coId, 'power')`, `CO_DEFS[coId].powerCry`
- Produces: Upgraded full-screen `PowerCutInBanner` keeping `data-testid="power-cutin-banner"` and `data-testid="cutin-seven-roll"` contract intact, plus exported pure helper `resolveCutInShout(coId: CoId, kind: CutInBannerPayload['kind']): string`

- [ ] **Step 1: Add Cut-in variant & layout assertion to `tests/render/narrativeUi.test.ts`**

Add pure tests verifying:
1. `resolveCutInShout(coId, kind)` returns `powerCry.cop` / `powerCry.scop` (fallback to `tagline`).
2. `resolveCoPortraitUrl(coId, 'power', ...)` resolves `_power.webp` when registered (with RGBA transparent cutout flag) and cleanly falls back to `default` when not yet generated.

- [ ] **Step 2: Run test to verify it fails**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npx.cmd vitest run tests/render/narrativeUi.test.ts`
Expected: FAIL on missing `resolveCutInShout`.

- [ ] **Step 3: Upgrade `src/ui/PowerCutInBanner.tsx` & `.cutin-*` CSS**

- Keep outer `.cutin-backdrop` with `data-testid="power-cutin-banner"` covering 100% of `.app-shell` (`inset: 0`).
- Render dramatic diagonal speed-line paper layer (`is-hero-stage`) + central slanted color band (`--faction` accent).
- When `hasPowerRgba` (`AVAILABLE_CO_PORTRAIT_VARIANTS[coId]?.includes('power')`), apply `.is-power-cutout` class allowing the `768×576` transparent half-body cutout to break beyond the band top/bottom borders (`object-fit: contain`, one-shot CSS slam-in transition, zero infinite `transform` on clickable root!); when `_power` is not yet generated, neatly mask `<coId>.webp` in the slanted hero frame.
- Support dual-CO left/right clash composition when `isTag && secDef` is active, displaying `powerCry` shout + `powerName` + synergy chip (`tagSynergyName +bonusPct%`) + `cutin-seven-roll` inside responsive `--app-vw` / `--app-vh` bounds so both `1280×720` and forced-landscape `390×844` fit cleanly.

- [ ] **Step 4: Run Vitest + typecheck**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npm.cmd run typecheck; if ($LASTEXITCODE -eq 0) { npx.cmd vitest run tests/render/narrativeUi.test.ts }`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; git add src/ui/PowerCutInBanner.tsx src/ui/App.tsx src/style.css tests/render/narrativeUi.test.ts; if ($LASTEXITCODE -eq 0) { git commit -m "feat(ui): upgrade PowerCutInBanner to full-screen action cutout composition" }
```

---

### Task 7: Foldout Continent Map (`WorldMapView`), Battle Archive (`ArchiveModal`), & Ariel Skirmish Hiding

**Files:**
- Create: `src/ui/WorldMapView.tsx`
- Create: `src/ui/ArchiveModal.tsx`
- Modify: `src/ui/TitleScreen.tsx:5-166`
- Modify: `src/ui/MatchHud.tsx:130-140,1485-1700`
- Modify: `src/ui/App.tsx` (state for `archiveOpen`, `archiveFocusCoId`, `campaignViewMode`, `replayCampaignStory`)
- Modify: `src/style.css`
- Modify: `tests/render/narrativeUi.test.ts`

**Interfaces:**
- Consumes: `WORLD_ATLAS_REGIONS`, `WORLD_ATLAS_NODES`, `getVisibleCoDossiers`, `getVisibleFactionLore`, `getVisibleTagBonds`, `isCampaignMapUnlocked`, `getNextCampaignFrontierId`, `isArielIdentityRevealed`, `resolveCoPortraitUrl`
- Produces:
  - `<WorldMapView />` (`data-testid="world-map-view"`, node buttons `data-testid="world-node-<mapId>"`, drawer `[出击作战]` `data-testid="world-deploy-btn"`, `[重温剧情]` `data-testid="world-replay-btn"`, `[切换列表]` `data-testid="campaign-view-toggle-btn"`)
  - `<ArchiveModal />` (`data-testid="archive-modal"`, tabs `archive-tab-cos` / `archive-tab-world` / `archive-tab-bonds`, 5-state viewer buttons `archive-expr-<variant>`)
  - `TitleScreen` button `[战情档案馆]` (`data-testid="title-archive-btn"`)
  - Skirmish CO grid (`MatchHud.tsx`) + pure exported helpers `getSelectableSkirmishCos(progress: CampaignProgressMap, forceUnlockAll?: boolean): readonly CoId[]` and `buildWorldMapNodeViewModels(progress: CampaignProgressMap, forceUnlockAll?: boolean)` filtering `'ariel'` out completely prior to `campaign_2_3`!

- [ ] **Step 1: Add Archive & Skirmish visibility assertions to `tests/render/narrativeUi.test.ts`**

Add tests checking:
1. `getSelectableSkirmishCos(progress, forceUnlockAll)` returns 11 COs (excludes `'ariel'`) when `campaign_2_3` is not cleared, and all 12 COs once cleared or when `forceUnlockAll = true`.
2. `buildWorldMapNodeViewModels(progress, forceUnlockAll)` marks only `prologue_0_1` unlocked + frontier initially, locks `prologue_0_2..campaign_2_4`, sets rank badges accurately, and unlocks all when `forceUnlockAll = true`.

- [ ] **Step 2: Run test to verify it fails**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npx.cmd vitest run tests/render/narrativeUi.test.ts`
Expected: FAIL because helpers don't exist yet.

- [ ] **Step 3: Implement `src/ui/WorldMapView.tsx` & `src/ui/ArchiveModal.tsx`**

- `WorldMapView.tsx`:
  - Render SVG continent board (`WORLD_ATLAS_REGIONS`), dashed march routes connecting `WORLD_ATLAS_NODES`, paper-fog tint + lock badge on unreached nodes (`disabled`), golden rank stamp pin (`S/A/B/C`) on cleared nodes, box-shadow halo on current frontier node (zero infinite `transform`).
  - Render bottom info drawer for `selectedNodeId`: region blurb, mission code/title/objective, featured CO portraits, `[重温剧情]` (enabled on unlocked/cleared nodes), `[出击作战]` (launches match).
  - Include `[切换列表]` toggle; in list mode (`is-campaign-grid`), apply exact same `isCampaignMapUnlocked` disable/lock rules cleanly.
- `ArchiveModal.tsx`:
  - Render 3 tabs (`指挥官人物志` / `势力与世界志` / `羁绊手账`).
  - CO page: sidebar roster + detail sheet showing 5-state variant switcher (`default`/`happy`/`serious`/`shocked`/`power` — disabled chips for ungenerated variants until Phase 3 builds them, or previewable via `resolveCoPortraitUrl`), `喜欢 / 讨厌`, bio, `vehicleName` & `vehicleNote` (omitted completely for Ariel pre-`2-3`), quote, and unlocked bond count.

- [ ] **Step 4: Integrate `TitleScreen.tsx`, `MatchHud.tsx`, `App.tsx` & `src/style.css`**

- `TitleScreen.tsx`: add `[战情档案馆]` (`data-testid="title-archive-btn"`) to `.title-sub-row` alongside `立体书` & `纸艺图鉴`.
- `MatchHud.tsx`:
  - Replace hardcoded `pick-co-*` lock for `ariel` with hiding `'ariel'` unless `isArielIdentityRevealed(props.campaignProgress, props.forceUnlockAllCos)` (retaining locked preview pills for `cinder` / `cog` / `zero` as villains `[2-4]`).
  - Add small bookmark inspect button on unlocked CO cards to open `ArchiveModal` focused on that CO.
  - Default `launcherTab === 'campaign'` view to `<WorldMapView />` with `[切换列表]` switching between continent map and `.is-campaign-grid` (where locked missions are also disabled cleanly).
- Ensure responsive styling for `1280×720` desktop, `1920×1080` FHD, and forced-landscape `390×844` mobile in `src/style.css` (using CSS Grid/Flex containment, zero pure `#000000`).

- [ ] **Step 5: Run typecheck + full Vitest suite**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npm.cmd run typecheck; if ($LASTEXITCODE -eq 0) { npm.cmd test -- --maxWorkers=2 }`
Expected: PASS across all unit tests (`src/core/` and `src/ai/` unchanged).

- [ ] **Step 6: Commit**

```powershell
Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; git add src/ui/WorldMapView.tsx src/ui/ArchiveModal.tsx src/ui/TitleScreen.tsx src/ui/MatchHud.tsx src/ui/App.tsx src/style.css tests/render/narrativeUi.test.ts; if ($LASTEXITCODE -eq 0) { git commit -m "feat(ui): add Foldland campaign map, Battle Archive, and Ariel skirmish anti-spoiler" }
```

---

### Task 8: Playwright E2E Suite Adaptation & Visual Regression Verification

**Files:**
- Modify: `tests/e2e/visual.spec.ts` (adapt `m3a-campaign-prologue-and-receipt`, `campaign-story-theater-and-ariel-unlock`, `fhd-1920x1080-ui-and-portraits-scale`, `m4-launcher-12co-unlocks-and-responsive`; add new test `world-narrative-map-archive-and-cutin`)

**Interfaces:**
- Consumes: `data-testid="world-map-view"`, `world-node-*`, `world-deploy-btn`, `world-replay-btn`, `campaign-view-toggle-btn`, `title-archive-btn`, `archive-modal`, `power-cutin-banner`, `ironstack_campaign_v1`

- [ ] **Step 1: Read exact affected test blocks in `tests/e2e/visual.spec.ts`**

Inspect lines around `m3a-campaign-prologue-and-receipt` (`~730`), `campaign-story-theater-and-ariel-unlock` (`~1050`), `fhd-1920x1080-ui-and-portraits-scale` (`~1155`), and `m4-launcher-12co-unlocks-and-responsive` (`~1310`) in `tests/e2e/visual.spec.ts`.

- [ ] **Step 2: Update existing E2E tests for sequential unlock, WorldMap toggle, & Ariel hiding**

- `m4-launcher-12co-unlocks-and-responsive` & `campaign-story-theater-and-ariel-unlock`:
  - Assert that before clearing `2-3`, `pick-co-ariel` is **hidden / not attached** (`toHaveCount(0)`), while `11` CO cards (`blaze..robin` + locked `cinder`/`cog`/`zero`) render cleanly!
  - Seed `ironstack_campaign_v1` up to `campaign_2_2` (or use `?unlock_all=1` for `fhd-1920x1080-ui-and-portraits-scale`), verify `world-map-view` is visible by default when switching to `launcher-tab-campaign`, test `[切换列表]` (`campaign-view-toggle-btn`) opens `start-<mapId>`, and verify clearing `2-3` reveals both Ariel's revealed profile and `pick-co-ariel`!

- [ ] **Step 3: Add new E2E test `world-narrative-map-archive-and-cutin`**

Verify end-to-end at `1280×720` and `390×844`:
1. Click `title-archive-btn` -> `archive-modal` opens -> before `2-3`, Ariel displays secretary profile without vehicle/classified text, and Tag Bonds has 0 Ariel entries.
2. Open Campaign -> verify `world-map-view` (`world-node-prologue_0_1` unlocked, `world-node-campaign_2_4` locked), test `[重温剧情]` (`world-replay-btn`), select `0-1`, launch, step through upgraded `StoryTheaterModal` typewriter (`first click reveals text; second advances`) cleanly with zero console errors.
3. Verify upgraded full-screen `power-cutin-banner` rendering & click-to-dismiss cleanly (e.g. extending or pairing with the existing M2-B cut-in test flow) and capture screenshots to `qa/screenshots/world-map-1280x720.png`, `qa/screenshots/archive-1280x720.png`, `qa/screenshots/story-theater-1280x720.png`, and `qa/screenshots/world-map-portrait-390x844.png`.

- [ ] **Step 4: Run full Playwright suite + inspect screenshots via subagent**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npm.cmd run build; if ($LASTEXITCODE -eq 0) { npx.cmd playwright test --reporter=list }`
Dispatch `research` subagent (text-only report, keeping PNGs out of main context) to inspect the new `qa/screenshots/*.png` for layout overflow, legible fonts, intact paper styling, zero `#000000`, and crisp alignment. Fix any visual issues and rerun affected tests if needed.

- [ ] **Step 5: Commit Phase 2 completion**

```powershell
Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; git add tests/e2e/visual.spec.ts; if ($LASTEXITCODE -eq 0) { git commit -m "test(e2e): adapt suite for Foldland progression/Ariel anti-spoiler and verify new UI" }
```

---

### Task 9 (Phase 3A): Generate 36 CO Dialogue Expression Masters (`happy` / `serious` / `shocked`) in 3 Batches

**Files:**
- Create: `assets/portraits_raw/<coId>_happy.jpg` (×12), `<coId>_serious.jpg` (×12), `<coId>_shocked.jpg` (×12)
- Update (auto): `public/assets/portraits/*.webp`, `src/generated/paperManifest.ts`

- [ ] **Step 1: Batch 9A — Crimson & Verdant (`blaze`, `dolly`, `hilda`, `robin`, 12 images)**

Invoke `image-generator` for each CO anchored against its existing `assets/portraits_raw/<coId>.jpg` master, preserving exact Style C watercolor/gouache proportions, sepia `#3A2A1E` ink, `#E8DAC3` oak-kraft background, and `4mm` `#FBF7F0` ivory die-cut border + zero text/no `#000000` (using exact Spec §5.2 expression/prop cues; e.g. `hilda` keeps eye patch/copper ear horns while shifting mouth/gesture).

- [ ] **Step 2: Batch 9B — Azure & Amber (`celine`, `noah`, `claudia`, `seven`, 12 images)**

Invoke `image-generator` anchored against `<coId>.jpg` for `celine`, `noah`, `claudia`, `seven` (`seven` playing cards must stay strictly suit-symbols-only with **NO digits/letters**).

- [ ] **Step 3: Batch 9C — Joint HQ & Soot Syndicate (`ariel`, `cinder`, `cog`, `zero`, 12 images)**

Invoke `image-generator` anchored against `<coId>.jpg` for `ariel` (`serious` drops glasses slightly with sharp legendary veteran gaze!), `cinder` (gas mask lenses glow crescent violet / chimney smoke puffs / tilted top hat for `shocked`), `cog`, and `zero` (`shocked` shows tiny hairline crack / narrowed pupil on forehead mint prism!).

- [ ] **Step 4: Run `npm.cmd run paper:build` & visual likeness/QA check**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npm.cmd run paper:build; if ($LASTEXITCODE -eq 0) { npm.cmd run typecheck }; if ($LASTEXITCODE -eq 0) { npx.cmd vitest run tests/render/paperPipeline.test.ts }`
Dispatch QA subagent to verify all 36 expression WebPs against the 12 original masters (character likeness locked, zero text artifacts, zero `#000000`, consistent die-cut borders) and present a concise summary for user spot-check.

- [ ] **Step 5: Commit 36 expression portraits**

```powershell
Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; git add assets/portraits_raw/ public/assets/portraits/ src/generated/paperManifest.ts; if ($LASTEXITCODE -eq 0) { git commit -m "feat(art): add happy/serious/shocked portrait variants for all 12 COs" }
```

---

### Task 10 (Phase 3B): Generate 12 Full-Screen `power` Action Cutouts (`#00A8E8`), Update Docs, & Final Release Verification

**Files:**
- Create: `assets/portraits_raw/<coId>_power.png` (×12 on flat `#00A8E8` chroma-key background)
- Update (auto): `public/assets/portraits/<coId>_power.webp`, `src/generated/paperManifest.ts`
- Modify: `docs/PORTRAIT_BRIEF.md`, `AGENTS.md`

- [ ] **Step 1: Generate 12 `power` dynamic half-body masters on flat `#00A8E8` cyan background**

Invoke `image-generator` in 3 batches of 4 COs (`blaze/dolly/hilda/robin`, `celine/noah/claudia/seven`, `ariel/cinder/cog/zero`), anchored against `assets/portraits_raw/<coId>.jpg` for exact likeness and outfits, instructing horizontal/three-quarter dynamic skill action pose per Spec §5.2 (`768×576`-friendly 4:3 composition, `4mm` ivory `#FBF7F0` die-cut white border around character + dynamic paper-cut FX, ZERO drop shadows on `#00A8E8` cyan, ZERO text, ZERO `#000000`).

- [ ] **Step 2: Run `npm.cmd run paper:build` & verify asset size budget**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npm.cmd run paper:build; if ($LASTEXITCODE -eq 0) { (Get-ChildItem public/assets/portraits/*_power.webp | Measure-Object Length -Sum).Sum / 1KB }`
Expected: 12 `<coId>_power.webp` files generated cleanly with transparent RGBA corners, `AVAILABLE_CO_PORTRAIT_VARIANTS` lists all 5 states `["default", "happy", "power", "serious", "shocked"]` for all 12 COs, and new portrait pack footprint stays near Spec §7.2 budget (~3 MB).

- [ ] **Step 3: Update `docs/PORTRAIT_BRIEF.md` & `AGENTS.md`**

Document the 5-state portrait system (`default`/`happy`/`serious`/`shocked`/`power`), updated `process_portraits()` specification, and add Stage Status entry #14 in `AGENTS.md` once all checks pass.

- [ ] **Step 4: Run FULL release verification & Playwright Cut-in Visual QA**

Run: `Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; npm.cmd run typecheck; if ($LASTEXITCODE -eq 0) { npm.cmd test -- --maxWorkers=2 }; if ($LASTEXITCODE -eq 0) { npm.cmd run build }; if ($LASTEXITCODE -eq 0) { npx.cmd playwright test --reporter=list }`
Have QA subagent inspect updated Playwright screenshots (specifically verifying `PowerCutInBanner` pop-out `power` half-body alignment, `StoryTheaterModal` expression changes, `ArchiveModal`, and `WorldMapView` at desktop + mobile forced-landscape) with zero `console.error` / `pageerror`.

- [ ] **Step 5: Commit & await user push confirmation**

```powershell
Set-Location d:\Pt\Antigravity\Ideas\fold-tactics; git add assets/portraits_raw/ public/assets/portraits/ src/generated/paperManifest.ts docs/PORTRAIT_BRIEF.md AGENTS.md; if ($LASTEXITCODE -eq 0) { git commit -m "feat(art): add full-screen CO power cutouts and complete Book 1 narrative update" }
```
Ask user before pushing `origin/main` to deploy to Vercel.

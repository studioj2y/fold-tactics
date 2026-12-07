# Foldout Tactics — Approach C Opening Prologue & Two-Phase Tactical Briefing Design Spec

Date: 2026-12-07
Status: Approved (Approach C + Clean Single-Side Story Portrait)

## 1. Goals & User Direction
Upgrade the opening prologue (`PrologueBookModal`) and pre/in-mission tactical briefings (`StoryTheaterModal`, `MatchHud`) using **Approach C (Interactive Pop-Up Prologue Panorama + Two-Phase Briefing Dossier & Collapsible Match Checklist)**:

1. **Rich Pop-Up Prologue Panorama (`PrologueBookModal`)**:
   - Preserve the 9-slide storybook cadence (~52s total, 3 world + 5 faction + 1 finale) with idle auto-open (`PROLOGUE_IDLE_TRIGGER_MS = 8000`) and manual triggers (`welcome-prologue-btn`, `title-prologue-btn`).
   - Add an interactive top **Origami Era Timeline Bar** (`prologue-era-timeline`) with era groups (`序 · 浩劫与新历` / `邦 · 四邦与辛迪加` / `卷 · 战前总览`) and smooth active-slide sync.
   - Enhance **World Canon Slides (1–3)** with 3D spine crease highlight and layered papercraft frame depth while keeping gentle Ken Burns motion and existing plates (`static_calamity.webp`, `kerosene_age.webp`, `old_silicon_mystery.webp`).
   - Upgrade **Separated Faction Spreads (4–8)** with **5 bespoke 1280×720 16:9 watercolor papercraft panoramas** (`faction_crimson_panorama.webp`, `faction_verdant_panorama.webp`, `faction_azure_panorama.webp`, `faction_amber_panorama.webp`, `faction_soot_panorama.webp`), paired with:
     - 2.5D pop-up unit/terrain cardstock cutouts (`buildCutoutAssetUrl` / `buildTerrainCutoutUrl`),
     - Subtle existing `_power` CO half-body silhouette/watermark backdrop (omitting `zero` and `ariel` to preserve spoilers),
     - Faction tactical Doctrine/Trait chips + in-world motto quote + Polaroid CO cards (`zero` remains `'绝密'` classified darkened silhouette!).
   - Upgrade **Slide 9 Finale (`volume_one_finale`)** with a warm-ink **"First Volume Curtain Panorama"** (`finale_foldland_curtain.webp`), chapter recap card, and 3 explicit post-prologue branch actions:
     - `立即出击 0-1 ▶` (`data-testid="prologue-deploy-btn"`) — starts `prologue_0_1` directly (or next uncleared/selected mission if provided, defaulting to `prologue_0_1`),
     - `翻阅战情档案馆` (`data-testid="prologue-archive-btn"`) — opens `LoreArchiveModal`,
     - `翻开战记` (`data-testid="prologue-finish-btn"`) — enters the main menu / title view cleanly.

2. **Two-Phase Briefing Dossier + Clean Single-Side Dialogue (`StoryTheaterModal`)**:
   - Campaign missions with intro scripts open in **Phase `'dossier'`** (`briefing-dossier-panel`) by default before entering dialogue (replay queue can start on `'dossier'` or toggle seamlessly; outro stage goes directly to `'dialogue'`).
   - **Dossier Left Column — Interactive `HexBriefingMinimap`**:
     - Pure deterministic SVG pointy-top hex map rendered straight from `MapSpec` (`width`, `height`, `rows`, terrain tint palette using warm cardstock inks, never `#000000`), showing key terrain, rivers, bridges, pipes, HQs, factories, airports, radio towers, and unit tokens.
     - `2–4` clickable recon hotspot pins (`! / ?`, `data-testid="dossier-hotspot-<idx>"`) per mission that reveal short tactical callouts and highlight linked hex coordinates.
   - **Dossier Right Column — Operations Order & Optional Act CG**:
     - Header: Mission code (`0-1` .. `2-4`), title, Act label, Region tag,
     - **3 Key-Act 1280×720 CG Banners** shown inside the dossier header on pivotal chapters (`campaign_1_1` → `cg_act1_mist_outpost.webp`, `campaign_2_3` → `cg_act2_white_feather.webp`, `campaign_2_4` → `cg_act2_rail_behemoth.webp`),
     - Victory / Defeat conditions, `S` Rank target (`parDays`), deadline/survive counters,
     - Hazard & Rule badges (e.g., Fog of War, Acid Rain, Smog, Rail Cannon Boss, Tag Team, Pipe Seam),
     - CO Matchup & Initial Force count summary, plus 1 concise Tactical Tip,
     - Action footer: `[直接出击]` (`story-skip-btn` style / `briefing-direct-deploy-btn`) and `[听取战前简报 ▶]` (`briefing-enter-dialogue-btn`).
     - **E2E Backward Compatibility**: Keep `data-testid="story-skip-btn"` always rendered and clickable in the header of `story-theater-modal` across BOTH `'dossier'` and `'dialogue'` phases so existing skip-based Playwright flows remain 100% intact.
   - **Dialogue Phase (`'dialogue'`) — Strictly Single-Side Portrait**:
     - User mandate: **Keep single-side portrait layout cleanly** (`"对话我觉得还是保留单侧立绘，让界面清爽一点，不要留对侧要素"`). Render ONLY the speaking character on their declared side (`left` or `right`), with ZERO dimmed/inactive opposite-side portrait elements.
     - Add header toggle `[📋 军情卷宗]` (`data-testid="story-toggle-dossier-btn"`) during campaign intro to revisit the minimap & dossier at any time.
     - Add `[📜 记录]` (`data-testid="story-backlog-btn"`) toggleable dialogue transcript drawer (`data-testid="story-backlog-drawer"`) listing already-spoken lines up to current `lineIndex`.

3. **Collapsible In-Match Mission Checklist (`MatchHud`)**:
   - Upgrade `tutorial-sticky` inside `MatchHud` with live-evaluated checklist rows (`mission-checklist-item-<idx>`):
     - Derived purely by `evaluateMissionChecklist(matchState, mapSpec)` in `src/ui/missionBriefing.ts` (live day/turn tracking, enemy HQ / survive countdown, secondary key objective captures like radio towers / airports / pipe seams / rail turret HP, and S-rank `parDays` pace tracker).
     - Each hotspot/objective item with a coordinate includes a camera focus button (`checklist-focus-<idx>`) calling `onFocusHintCoord(coord)`.
   - When the user collapses/dismisses `tutorial-sticky` in campaign mode, show a compact top-left restore pill (`data-testid="mission-briefing-pill"`) showing mission code + live completion fraction (e.g., `1-1 · 要务 1/3 ▾`) that re-expands the sticky checklist on click.

## 2. Spoiler, Palette, & Architecture Boundaries
- **Spoiler Policy**:
  - `zero` never shows a face in `PrologueBookModal`; keeps darkened `'绝密'` classified card.
  - `ariel` is completely omitted from `PrologueBookModal` (text, portraits, watermark, panoramas) and from all `0-1..2-2` CG plates; `cg_act2_white_feather` only attaches to `campaign_2_3`.
- **Visual Style & Warm-Ink Floor**:
  - All 9 new plates follow the established Style C watercolor papercraft illustration pipeline anchored to `assets/prologue_raw/kerosene_age.jpg` (`1280×720` RGB WebP, `#3A2A1E` sepia ink outlines, warm parchment grain, `#000000` pixel count strictly `0` via warm sepia floor `(28, 20, 16)` in `tools/paper_pipeline/build_story_plates.py`).
  - Zero letters, numbers, kanji, or watermark labels inside generated images.
- **Core / AI Purity**:
  - Zero edits to `src/core/engine.ts` rules or `src/ai/` heuristics; all briefing metadata and checklist evaluators live cleanly under `src/data/` and `src/ui/`.

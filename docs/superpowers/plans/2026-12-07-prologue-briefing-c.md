# Approach C Opening Prologue & Tactical Briefing Implementation Plan

> **For agentic workers:** Execute via SDD subagents (`sdd-implementer`, `sdd-reviewer`, `image-generator`). Keep main session clean of image binaries; verify every task with exact commands before committing.

**Goal:** Implement Approach C across `PrologueBookModal`, `StoryTheaterModal` + `HexBriefingMinimap`, and `MatchHud`, backed by 9 bespoke `1280×720` Style C plates and deterministic briefing data.

**Base Commit:** `87f4c70bdbf7df1fa586cbbc73eb1107b30a7058`

---

### Task 1: Story Plate Pipeline, Expanded Prologue Metadata & Pure Mission Briefing Data/Helpers
- **Files**:
  - Create `tools/paper_pipeline/build_story_plates.py` (processes `assets/prologue_raw/*.jpg|png` → `public/assets/prologue/<id>.webp` and `assets/briefing_raw/*.jpg|png` → `public/assets/briefing/<id>.webp` at `1280×720` RGB with `sepia_floor=(28,20,16)`, subtle cotton grain, center cover-crop; `--self-test` verifies `#000000` clamping & exact 16:9 sizing).
  - Modify `src/data/prologueSlides.ts` (add `eraGroup`, `panoramaAsset`, `motto`, `tacticalTraits`, `watermarkCo`, `finaleAsset`, `deployMapId` with zero Ariel mentions and Zero kept classified).
  - Create `src/data/missionBriefings.ts` (authoritative briefing dossiers + 2–4 verified-coord recon hotspots per mission across all 11 campaign/prologue maps + `BRIEFING_CG_ASSETS` mapping for `campaign_1_1`, `campaign_2_3`, `campaign_2_4`).
  - Create `src/ui/missionBriefing.ts` (pure helpers: `getMissionBriefing(mapId)`, `getMissionHazardTags(mapSpec, briefing)`, `evaluateMissionChecklist(matchState, mapSpec)`, `stepBriefingPhase(...)`, deterministic color/terrain helpers for SVG hex minimap).
  - Create `tests/render/missionBriefing.test.ts` and extend `tests/render/prologueBook.test.ts` (metadata & logic tests; asset on-disk assertions for the 9 new WebPs added right after Task 2 generates them).
- **Verify**: `python tools/paper_pipeline/build_story_plates.py --self-test`, `npm.cmd run typecheck`, `npx.cmd vitest run tests/render/prologueBook.test.ts tests/render/missionBriefing.test.ts`.

### Task 2: Generate, Process, and Visually QA All 9 New `1280×720` Style C Illustrations
- **Waves (max 3 `image-generator` calls per wave, anchored to `assets/prologue_raw/kerosene_age.jpg`)**:
  - Wave A (3): `faction_crimson_panorama`, `faction_verdant_panorama`, `faction_azure_panorama`
  - Wave B (3): `faction_amber_panorama`, `faction_soot_panorama`, `finale_foldland_curtain`
  - Wave C (3): `cg_act1_mist_outpost` (`1-1`), `cg_act2_white_feather` (`2-3`), `cg_act2_rail_behemoth` (`2-4`)
- **Process**: Stage raw `.jpg`/`.png` into `assets/prologue_raw/` (6) and `assets/briefing_raw/` (3), run `python tools/paper_pipeline/build_story_plates.py`, verify exact `(1280, 720) RGB` and `pure_black_pixels == 0`, add WebP existence checks to `prologueBook.test.ts` & `missionBriefing.test.ts`, and run isolated `sdd-reviewer` Visual QA on all 9 processed `.webp` plates (re-generating any failing plate before continuing).
- **Verify**: `python tools/paper_pipeline/build_story_plates.py --verify-only`, `npx.cmd vitest run tests/render/prologueBook.test.ts tests/render/missionBriefing.test.ts`.

### Task 3: Upgrade `PrologueBookModal.tsx`, `App.tsx`, and `src/style.css`
- Add `prologue-era-timeline`, 3D book-spine depth & era indicator on world slides (1–3).
- Render 16:9 faction panorama backdrop + 2.5D pop-up unit/terrain cutouts + subtle `_power` CO watermark + tactical trait chips + motto quote + Polaroid CO cards (Zero classified) on slides 4–8.
- Render `finale_foldland_curtain.webp` + chapter recap + branch buttons (`prologue-deploy-btn`, `prologue-archive-btn`, `prologue-finish-btn`) on slide 9; wire `onDeployTutorial` / `onOpenArchive` in `App.tsx`.
- **Verify**: `npm.cmd run typecheck`, `npx.cmd vitest run tests/render/prologueBook.test.ts tests/render/narrativeUi.test.ts`.

### Task 4: Implement `HexBriefingMinimap.tsx` and Two-Phase Single-Side `StoryTheaterModal.tsx`
- Create `src/ui/HexBriefingMinimap.tsx` (deterministic SVG pointy-top hex map parsed from `MapSpec`, warm cardstock terrain fills, key buildings, unit faction markers, clickable hotspot badges `dossier-hotspot-*`).
- Upgrade `src/ui/StoryTheaterModal.tsx` to manage `'dossier' | 'dialogue'` phase when `stage === 'intro'` & dossier exists (`replayMode` preserves dossier access cleanly too; `story-skip-btn` stays rendered in BOTH phases!).
- Render **strictly single-side portrait** in `'dialogue'` phase (`current.side` only, zero opposite-side elements!), plus `[📋 军情卷宗]` (`story-toggle-dossier-btn`) and `[📜 记录]` (`story-backlog-btn` / `story-backlog-drawer`).
- Pass `mapSpec={activeStoryMapSpec}` in `src/ui/App.tsx`; update `tests/render/narrativeUi.test.ts`.
- **Verify**: `npm.cmd run typecheck`, `npx.cmd vitest run tests/render/missionBriefing.test.ts tests/render/narrativeUi.test.ts`.

### Task 5: Collapsible In-Match `MissionChecklist` & Camera Fly-To (`MatchHud.tsx`)
- Upgrade `tutorial-sticky` in `src/ui/MatchHud.tsx` with `evaluateMissionChecklist` progress rows, `S` par-day pace meter, camera focus buttons (`checklist-focus-*` → `onFocusHintCoord`), and compact `mission-briefing-pill` restore trigger when collapsed in campaign mode.
- Add unit tests verifying live state updates (HP/turn/tower capture/collapse pill logic) in `tests/render/missionBriefing.test.ts`.
- **Verify**: `npm.cmd run typecheck`, `npx.cmd vitest run tests/render/missionBriefing.test.ts`.

### Task 6: Playwright E2E Adaptation, Visual Screenshot QA, & Documentation
- Update `tests/e2e/visual.spec.ts` assertions & add focused checks (`prologue-storybook-idle-and-manual`, `world-narrative-map-archive-and-cutin`, `campaign-story-theater-and-ariel-unlock`, `m3a-campaign-prologue-and-receipt`), explicitly asserting:
  - Panorama & timeline visibility + Slide 9 branch buttons,
  - Dossier minimap + hotspot click + transition to single-side dialogue (exactly 1 `.story-stage-portrait` present!) + backlog drawer,
  - Collapsible in-match checklist & pill restore,
  - Zero `console.error` / `pageerror` and clean `390×844` mobile layout without overflow.
- Run targeted Playwright tests one-by-one (`--workers=1`) + `npm.cmd run build` + full Vitest suite (`npx.cmd vitest run`), and inspect captured E2E screenshots through an isolated `sdd-reviewer` Visual QA subagent.
- Update `AGENTS.md` (#15) and `README.md` with new asset pipeline & briefing system details.

### Task 7: Final Whole-Branch Review & User Handoff
- Dispatch `sdd-reviewer` (`Model: "pro"`) to audit `git diff 87f4c70..HEAD -- . ':!*.webp' ':!*.jpg' ':!*.png'` against this spec/plan.
- Remove scratch `.superpowers/sdd/2026-12-07-prologue-briefing-c/` directory, run final `npm.cmd run typecheck`, `npx.cmd vitest run`, and `npm.cmd run build`, confirm clean `git status -s`, and report exact verified results to user before asking about push/Vercel deployment.

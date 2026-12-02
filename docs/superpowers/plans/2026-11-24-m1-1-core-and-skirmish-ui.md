# M1-1 Core Skirmish Engine & Plan A HUD Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver M1-1 — a pure deterministic skirmish rules engine (`src/core/`), audited skirmish maps (`twin_crossings`, `rivet_outpost`), Plan A 4-corner floating HUD with `[⚙]` settings drawer, dual control schemes (`classic` default + `quick`), and Path 1 3D pixel highlights + screen-projected micro-badges runnable as local hotseat on desktop & mobile landscape.

**Architecture:** `src/core/` computes Dijkstra movement/ranges and resolves atomic `Command` actions via `applyCommand(state, cmd) -> { state, events }` using `createRng(state.rngState)` without DOM or Three.js dependencies. `src/ui/interaction.ts` manages preview moves and classic/quick control schemes cleanly before dispatching committed `Command`s, while `SceneRenderer` renders terrain-hugging `NearestFilter` highlight quads (hidden from Pass-2 `maskTarget`) and projects grid coordinates for Preact `translate3d` overlays.

**Tech Stack:** TypeScript (`strict`), Vite, Three.js `0.172.0` (`270p` Sprite Stack + `1px` cel outline), Preact, Vitest, Playwright (Edge + SwiftShader).

**Spec:** [2026-11-24-m1-skirmish-ui-and-loop-design.md](../specs/2026-11-24-m1-skirmish-ui-and-loop-design.md)

## Global Constraints
- **Purity (`AGENTS.md` #1):** Zero DOM, Browser APIs, `three`, `Math.random()`, or `Date.now()` in `src/core/`.
- **Single Palette Source (`AGENTS.md` #2):** Every render color imports from `src/render/palette.ts`.
- **No Portrait Generation:** Never invoke `image-generator`.
- **Touch & Mobile Landscape:** All interactive HUD buttons `>= 44×44 CSS px`; zero full-width bottom bars on `844×390`; `@media (orientation: portrait)` hides all HUD/modals behind `.portrait-guard`.
- **Windows Shell:** Always prefix `$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH` and run `npm.cmd` / `npx.cmd`.

## Review Focus
1. Interrupted capture resets `tile.captureProgress` to `0` on leave, `Join`, or death.
2. `Join` overflow caps `hp` at `100`, takes max `fuel`/`ammo`, refunds `(visualHp(a) + visualHp(b) - 10) / 10 * cost`, and sets `acted: true`.
3. Indirect units (`HOW`/`KAT`) cannot fire after moving (`path.length > 1`) and enforce `[minRange, maxRange]`.
4. Turn-start repair heals `+1` visual HP (`+10` internal HP) when funds cover 1 HP but not 2 HP.
5. 3D tile highlight planes hide during Pass-2 `maskTarget` so zero black outlines wrap highlight tiles, and `390×844` portrait hides all match UI.

---

- [ ] **Task 1:** Add `rivet_outpost.json`, `src/data/maps/index.ts`, extend `tests/core/mapAudit.test.ts`, pass `npm.cmd run audit:map` (`0 errors, 0 warnings`).
- [ ] **Task 2:** Implement `src/core/types.ts`, `src/core/pathfinding.ts`, `src/core/engine.ts`, `src/core/index.ts` via TDD (`tests/core/pathfinding.test.ts`, `tests/core/engine.test.ts`).
- [ ] **Task 3:** Implement dual-scheme `src/ui/interaction.ts` + auto-flip threshold helper via TDD (`tests/core/interaction.test.ts`).
- [ ] **Task 4:** Extend `src/input/index.ts` gesture threshold (`<= 6px` tap vs drag pan, right-click/`Esc` cancel) and `SceneRenderer` `'match'` mode + Path 1 highlights (excluded from Pass 2) + projection/ray picking.
- [ ] **Task 5:** Build `src/ui/MatchHud.tsx`, update `src/ui/App.tsx` + `src/style.css` with Plan A 4-corner HUD, `[⚙]` drawer, launcher card, adjacent action menu, forecast pill, build modal, victory modal, and portrait hiding.
- [ ] **Task 6:** Update `tests/e2e/visual.spec.ts` (`?view=diorama` M0 preservation + new desktop & mobile M1-1 hotseat E2E tests), run `typecheck`, `vitest`, `audit:map`, `playwright`, `vite build`, and inspect screenshots via `read_file`.

# Papercraft Diorama & Tactical Field Journal (Phase 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver Phase 1 of the *IronStack Tactics* papercraft overhaul — replacing the 360p voxel sprite-stack renderer and dark HUD with a studio-lit 2.5D Pop-Up Book Diorama (`PerspectiveCamera(26°)`, `0°` yaw, `46°/58°` pitch, 3-layer anti-occlusion picking, `52%` Cardstock Peek, seamless kraft/aqua board composer, 20 `#00A8E8` AI-cutout masters + 6 cohesive cardstock standee fallbacks) and unified Tactical Field Journal UI runnable on desktop (`1280×720`) and mobile landscape (`844×390`).

**Architecture:** `src/render/BoardPaperComposer.ts` bakes seamless connected kraft roads, recessed `#CBE4E2` river channels, deterministic mud patches, and translucent washi-paper command highlights onto the open-book page texture (`128 px/tile`). `tools/paper_pipeline/process_cutouts.py` (pure Python 3.10 + Pillow `12.3.0`) chroma-keys AI-generated `#00A8E8` studio papercraft masters, pre-bakes 5 faction variants with `left`-mirroring applied *before* upper-left 3200K lighting, stamps cold-press cotton grain + `3px #FBF7F0` die-cut rims, and exports `64×64` alpha masks to `src/generated/paperManifest.ts`. `src/render/SceneRenderer.ts` composes the 4-layer 2.5D stage with `PaperPicking.ts` and `PaperFxPool.ts`, while `src/ui/` implements the cream/kraft/Polaroid stationery HUD preserving `src/core/` purity and external Gainax CO portraits.

**Tech Stack:** TypeScript (`strict`), Vite `6`, Three.js `0.172.0` (`PerspectiveCamera`, native `antialias: true`), Preact `10`, Python `3.10` + `Pillow 12.3.0` (`PIL`), Vitest (`node` environment), Playwright (Edge + SwiftShader).

**Spec:** [2026-11-25-papercraft-diorama-overhaul-design.md](../specs/2026-11-25-papercraft-diorama-overhaul-design.md)

## Global Constraints
- **Core Purity (`AGENTS.md` #1):** Zero DOM, Browser APIs, `three`, `Math.random()`, or `Date.now()` in `src/core/` or `src/ai/`.
- **Single Palette Source (`AGENTS.md` #2):** Every render color imports from `src/render/palette.ts` (`PAPER_PALETTE`, warm ink `#3A2A1E`, never pure `#000000`, contact shadow `rgba(58,42,30,0.22..0.34)`); keep legacy non-grayscale `FACTION_PALETTE` / `METAL_PALETTE` / `STONE_PALETTE` / `TERRAIN_PALETTE` exports intact during Phase 1 so `tools/voxgen` & `tests/core/voxgen.test.ts` remain green.
- **CO Portrait Red Line (`AGENTS.md`):** **NEVER** invoke `image-generator` to draw CO character portraits or human faces; `CoPortraitSlot` loads `/assets/portraits/${coId}.png` with a pure geometric Gainax radial burst + silhouette SVG fallback.
- **Zero Text & Pure-Pillow Python:** AI-generated raw `#00A8E8` sheets contain zero text, letters, numbers, or watermarks; `tools/paper_pipeline/` uses pure Python 3.10 stdlib + `PIL` (`Pillow 12.3.0`) with **zero `numpy` imports**.
- **Touch & Mobile Ergonomics:** All interactive buttons `>= 44×44 CSS px`; zero emojis in UI (use 24px `#3A2A1E` / `#B8342A` SVG rubber stamps); viewports `< 960px` collapse zoom/pitch tabs into `[⚙]` `settings-drawer`; `@media (orientation: portrait)` hides all HUD/modals behind `.portrait-guard`.
- **Windows PowerShell Commands:** Always prepend `$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"`, call `npm.cmd` / `npx.cmd`, and chain with `; if ($LASTEXITCODE -eq 0) { ... }` (never `&&`). Zero git commits unless explicitly requested by user.

## Review Focus
1. **`drawbridge` Dual Connectivity (Task 1):** A `drawbridge` (`#`) tile must connect `river` channels across its water axis while simultaneously connecting `road` kraft strips across its road axis without breaking either network.
2. **Mirrored P2 Lighting Reversal (Task 2):** Left-facing (`_left.png`) units must be horizontally mirrored *before* applying upper-left 3200K ivory seam highlights and lower-right `#3A2A1E` seam shadows so opposing armies share one physical studio key light.
3. **Command-Mode Occlusion & Airborne `GUN` Target Exception (Task 4):** When `uiState.mode` is `'unit_selected' | 'action_menu' | 'aiming' | 'quick_aim_confirm' | 'drop_select'`, clicking behind a front friendly unit or tall `factory` picks `(gx, gy)` via `y = 0` plane lock, except clicking an elevated valid-target enemy `GUN` when the `y = 0` tile behind it is not itself a valid target.
4. **Double-Alpha Roof Seam under `52%` Cardstock Peek (Task 2 & Task 5):** Capturable buildings (`city`, `factory`, `airport`, `com_tower`, `hq`) use single-layer pre-baked `<building>_<faction>.png` cutouts so `opacity = 0.52` Cardstock Peek produces uniform translucency with zero dark roof-wall seam overlap.
5. **Missing CO Portrait Fallback & Mobile Top-Bar Spacing (Task 6 & Task 7):** Missing `/assets/portraits/<coId>.png` triggers `CoPortraitSlot` SVG fallback cleanly with zero `console.error`/`pageerror`, and `844×390` mobile landscape keeps `.match-top-left` cleanly clear of `.match-top-right` (`topLeft.x + topLeft.width < topRight.x`).

## File Map
| File | Responsibility |
| :--- | :--- |
| `src/render/palette.ts` | Authoritative `PAPER_PALETTE` + legacy `ColorRamp` compatibility exports |
| `src/render/BoardPaperComposer.ts` | Deterministic hash, NESW road/river masks, path ribbon builder, seamless 128px/tile board & washi overlay Canvas compositor |
| `tools/paper_pipeline/generate_standee_tokens.py` | Pure-Pillow generator for 6 Phase-1 fallback unit tokens (`SUP/HOV/WLK/LEV/KAT/GUN`), 3 Layer-0 desk props, G1 contact sheet stitcher |
| `tools/paper_pipeline/process_cutouts.py` | Pure-Pillow `#00A8E8` flood-fill chroma key, despill, 5-faction cardstock recolor, directional 3200K bevel + cotton grain, `64×64` alpha-mask manifest generator |
| `src/generated/paperManifest.ts` | Auto-generated manifest of `public/assets/paper/**` PNG paths, natural pixel sizes, anchor heights, and 1024-char `64×64` hex alpha masks |
| `src/render/PaperPicking.ts` | `sampleAlphaMask64`, 3-layer anti-occlusion `pickPaperGrid`, `computePeekBuildingCoords` |
| `src/render/PaperFxPool.ts` | Paper hop arc/shadow scaling, cannon recoil + cream puff muzzle smoke, fluttering cardstock confetti scraps |
| `src/render/SceneRenderer.ts` | `PerspectiveCamera(26°)`, `0°` yaw + `±8°` Q/E peek + `46°/58°` pitch, `1×/2×/3×` framing, 4-layer 2.5D book stage, `52%` Peek, `INF` 1–3 soldier instances, `diorama`/`catalog` views |
| `src/input/index.ts` | Update `Q/E` to peek, add `R` recenter + `onPointerMoveNorm` parallax hook |
| `src/ui/StampIcons.tsx` & `src/ui/CoPortraitSlot.tsx` | 24px SVG rubber-stamp icons & Polaroid CO portrait loader + Gainax vector fallback |
| `src/ui/App.tsx`, `src/ui/MatchHud.tsx`, `src/style.css` | Full Tactical Field Journal stationery UI, `< 960px` drawer collapse, `uiMode`/`validTargets` passed into `screenToGrid` |
| `tests/render/boardPaper.test.ts`, `paperPipeline.test.ts`, `paperPicking.test.ts` | Unit test suites pinning geometry, Python pipeline, and picking guarantees |
| `tests/e2e/visual.spec.ts` | Updated palette metrics + desktop/mobile E2E + `back-row-behind-building-selection` regression |

---

### Task 1: Paper Palette & Seamless Board Paper Composer

**Files:**
- Modify: `src/render/palette.ts:1-35`
- Create: `src/render/BoardPaperComposer.ts`
- Test: `tests/render/boardPaper.test.ts`

**Interfaces:**
- Consumes: `Coord`, `FactionId`, `TerrainId`, `TileState` from `src/core/types.ts`, `MatchRenderOverlay` type shape (`reachableCoords`, `attackableCoords`, `pathCoords`, `cursorCoord`).
- Produces (`src/render/palette.ts`): `PAPER_PALETTE` (with CSS hex + numeric hex tokens for `deskWood: '#E8DAC3'`, `cream: '#F4EBDD'`, `creamAlt: '#EFE4D2'`, `ivory: '#FBF7F0'`, `kraft: '#C9A87C'`, `kraftDeep: '#A9845A'`, `mud: '#BA9E7A'`, `river: '#CBE4E2'`, `riverLine: '#98C4C2'`, `ink: '#3A2A1E'`, `stampRed: '#B8342A'`, `washiReach: '#6E8B4E'`, `washiAttack: '#D4646A'`, `washiPath: '#E8C14A'`, `stickyYellow: '#F6EBB5'`, and 5 `factions` `[dark, base, light]` cardstock ramps matching spec §4.2), `PAPER_BACKGROUND_HEX = 0xe8dac3`, `PAPER_BACKGROUND_CSS = '#e8dac3'`, plus retained `FACTION_PALETTE`, `METAL_PALETTE`, `STONE_PALETTE`, `TERRAIN_PALETTE`.
- Produces (`src/render/BoardPaperComposer.ts`): `DIR_N = 1`, `DIR_E = 2`, `DIR_S = 4`, `DIR_W = 8`, `hashTile(gx: number, gy: number, salt?: number): number`, `isRoadLinkTerrain(terrain: TerrainId | undefined): boolean`, `isRiverLinkTerrain(terrain: TerrainId | undefined): boolean`, `computeRoadMask(tiles: readonly (readonly TileState[])[], gx: number, gy: number): number`, `computeRiverMask(tiles: readonly (readonly TileState[])[], gx: number, gy: number): number`, `buildPathRibbon(path: readonly Coord[]): readonly { readonly from: Coord; readonly to: Coord; readonly isHead: boolean; readonly angleRad: number }[]`, `composeBoardCanvas(tiles: readonly (readonly TileState[])[], tilePx?: number, createCanvas?: CanvasFactory): HTMLCanvasElement`, `composeOverlayCanvas(cols: number, rows: number, overlay: BoardOverlayInput, tilePx?: number, createCanvas?: CanvasFactory): HTMLCanvasElement`.

- [ ] **Step 1: Write the failing Vitest tests in `tests/render/boardPaper.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { parseAsciiMap } from '../../src/core/mapParser';
import { PAPER_PALETTE, FACTION_PALETTE } from '../../src/render/palette';
import {
  DIR_E,
  DIR_N,
  DIR_S,
  DIR_W,
  buildPathRibbon,
  composeBoardCanvas,
  computeRiverMask,
  computeRoadMask,
  hashTile
} from '../../src/render/BoardPaperComposer';

describe('PAPER_PALETTE & BoardPaperComposer', () => {
  it('exposes locked paper colors while preserving non-grayscale legacy ramps', () => {
    expect(PAPER_PALETTE.cream).toBe('#F4EBDD');
    expect(PAPER_PALETTE.ink).toBe('#3A2A1E');
    expect(PAPER_PALETTE.factions.crimson[1]).toBe('#C85652');
    for (const ramp of Object.values(FACTION_PALETTE)) {
      for (const hex of ramp) {
        const r = (hex >> 16) & 0xff, g = (hex >> 8) & 0xff, b = hex & 0xff;
        expect(r === g && g === b).toBe(false);
      }
    }
  });

  it('connects drawbridge on both river N/S and road E/W axes simultaneously', () => {
    const parsed = parseAsciiMap({
      id: 'bridge_test',
      name: 'bridge_test',
      mode: 'skirmish',
      size: [3, 3],
      rows: ['. ~ .', '= # C', '. ~ .'],
      players: [
        { faction: 'crimson', cos: ['blaze', 'dolly'], funds: 0, ai: null },
        { faction: 'azure', cos: ['noah', 'celine'], funds: 0, ai: null }
      ],
      units: []
    });
    expect(computeRoadMask(parsed.tiles, 1, 1)).toBe(DIR_W | DIR_E);
    expect(computeRiverMask(parsed.tiles, 1, 1)).toBe(DIR_N | DIR_S);
    expect(hashTile(1, 1, 7)).toBe(hashTile(1, 1, 7));
  });

  it('builds deterministic path ribbon segments and invokes Canvas drawing deterministically', () => {
    const ribbon = buildPathRibbon([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }]);
    expect(ribbon).toHaveLength(2);
    expect(ribbon[0]?.isHead).toBe(false);
    expect(ribbon[1]?.isHead).toBe(true);

    const parsed = parseAsciiMap({
      id: 'draw_test', name: 'd', mode: 'skirmish', size: [2, 2],
      rows: ['. =', '~ *'],
      players: [
        { faction: 'crimson', cos: ['blaze', 'dolly'], funds: 0, ai: null },
        { faction: 'azure', cos: ['noah', 'celine'], funds: 0, ai: null }
      ],
      units: []
    });
    const ops: string[] = [];
    const mockCtx = new Proxy({}, {
      get: (_t, prop) => typeof prop === 'string' && prop === 'createLinearGradient'
        ? () => ({ addColorStop: () => {} })
        : (..._a: unknown[]) => { ops.push(String(prop)); }
    }) as unknown as CanvasRenderingContext2D;
    composeBoardCanvas(parsed.tiles, 128, (w, h) => ({ width: w, height: h, getContext: () => mockCtx } as unknown as HTMLCanvasElement));
    expect(ops.length).toBeGreaterThan(10);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npx.cmd vitest run tests/render/boardPaper.test.ts`
Expected: FAIL because `PAPER_PALETTE` and `src/render/BoardPaperComposer.ts` do not exist yet.

- [ ] **Step 3: Add `PAPER_PALETTE`, `PAPER_BACKGROUND_HEX`, and `PAPER_BACKGROUND_CSS` to `src/render/palette.ts`**

Keep existing `FACTION_PALETTE`, `METAL_PALETTE`, `STONE_PALETTE`, `TERRAIN_PALETTE`, `INK_OUTLINE_HEX`, and add `PAPER_PALETTE` (`#E8DAC3`, `#F4EBDD`, `#EFE4D2`, `#FBF7F0`, `#C9A87C`, `#A9845A`, `#BA9E7A`, `#CBE4E2`, `#98C4C2`, `#3A2A1E`, `#B8342A`, `#6E8B4E`, `#D4646A`, `#E8C14A`, `#F6EBB5`, plus `factions` matching spec §4.2).

- [ ] **Step 4: Implement `src/render/BoardPaperComposer.ts`**

Implement `DIR_N/E/S/W`, deterministic integer hash `hashTile`, `computeRoadMask` (connecting `road`, `drawbridge`, `city`, `factory`, `airport`, `hq`), `computeRiverMask` (connecting `river`, `drawbridge`), `buildPathRibbon`, `composeBoardCanvas` (baking cotton-paper weave, subtle `(gx+gy)%2` alternating `cream`/`creamAlt`, grid corner cross-ticks `#3A2A1E`, torn deterministic `mud` patches, recessed `#CBE4E2` rivers with `#FBF7F0` inner cut rim + upper-left shadow, and continuous rounded `#C9A87C` kraft road strips with dashed `#3A2A1E` centerlines + `2–3px` `#FBF7F0` bevel & lower-right drop shadow + pipe base grooves), and `composeOverlayCanvas` (translucent washi-paper reach/attack tiles, dashed cursor frame, and die-cut `#E8C14A` path ribbon with arrowhead). Default `createCanvas` uses `document.createElement('canvas')` when in browser.

- [ ] **Step 5: Run Vitest & typecheck to verify Task 1 passes**

Run: `$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npm.cmd run typecheck; if ($LASTEXITCODE -eq 0) { npx.cmd vitest run tests/render/boardPaper.test.ts tests/core/voxgen.test.ts }`
Expected: PASS (`boardPaper.test.ts` and `voxgen.test.ts` green, `typecheck` exit `0`).

---

### Task 2: Pure-Pillow Chroma-Key Pipeline, Pre-Baked Factions & Alpha-Mask Manifest

**Files:**
- Create: `tools/paper_pipeline/generate_standee_tokens.py`
- Create: `tools/paper_pipeline/process_cutouts.py`
- Modify: `package.json:6-16` (add `"paper:build": "python tools/paper_pipeline/process_cutouts.py"`)
- Create (via script output & self-test): `src/generated/paperManifest.ts`
- Test: `tests/render/paperPipeline.test.ts`

**Interfaces:**
- Consumes: Raw `#00A8E8` RGB images under `assets/paper_raw/{terrain,units}/*.{jpg,png}` (and synthesized fixtures under `--self-test` / fallback standee generation).
- Produces (`tools/paper_pipeline/process_cutouts.py`):
  - CLI `--self-test` (runs flood-fill key, despill, directional mirror-before-bevel lighting check, single-layer pre-baked faction building opacity invariance, and `64×64` mask bitset test using temporary buffers without polluting `public/assets/paper/`);
  - CLI `--contact-sheet <path>` (builds labeled visual QA grid onto `<path>`);
  - Writes normalized RGBA PNGs into `public/assets/paper/{desk,terrain,units}/*.png` and emits `src/generated/paperManifest.ts` exporting `PaperSpriteMeta` (`url`, `width`, `height`, `anchorY`, `alphaMask64: string` — 1024 hex chars encoding `64×64` bits row-major, `1` iff alpha `>= 77`), `TERRAIN_SPRITE_KEYS`, `UNIT_SPRITE_KEYS`, `DESK_SPRITE_KEYS`, `PAPER_MANIFEST: Readonly<Record<string, PaperSpriteMeta>>`.

- [ ] **Step 1: Write the failing test in `tests/render/paperPipeline.test.ts`**

```ts
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(process.cwd());

describe('Pure-Pillow paper cutout pipeline', () => {
  it('passes pure-Pillow self-test for chroma key, mirror-before-bevel lighting, and 64x64 alpha bitmask', () => {
    const script = path.join(ROOT, 'tools', 'paper_pipeline', 'process_cutouts.py');
    expect(fs.existsSync(script)).toBe(true);
    const stdout = execFileSync('python', [script, '--self-test'], { cwd: ROOT, encoding: 'utf8' });
    const report = JSON.parse(stdout) as {
      ok: boolean;
      numpyImported: boolean;
      mirrorLeftTopHighlightBrighterThanRight: boolean;
      buildingSingleLayerCount: number;
      maskHexLength: number;
    };
    expect(report.ok).toBe(true);
    expect(report.numpyImported).toBe(false);
    expect(report.mirrorLeftTopHighlightBrighterThanRight).toBe(true);
    expect(report.buildingSingleLayerCount).toBe(6);
    expect(report.maskHexLength).toBe(1024);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npx.cmd vitest run tests/render/paperPipeline.test.ts`
Expected: FAIL because `tools/paper_pipeline/process_cutouts.py` does not exist yet.

- [ ] **Step 3: Implement `tools/paper_pipeline/generate_standee_tokens.py` (Pure Python 3.10 + `PIL`, ZERO `numpy`)**

Implement deterministic pure-Pillow generators using `Image`, `ImageDraw`, `ImageFilter`, `ImageChops`, and `PAPER_PALETTE` hex tokens:
1. `apply_cotton_grain_and_diecut(rgba_img, rim_px=3)` -> adds subtle cold-press horizontal cotton fiber flecks, upper-left `#FBF7F0` paper bevel edge highlight, lower-right `#3A2A1E` seam shadow (never flipping on mirrored inputs because it runs *after* any horizontal flip), `3px #FBF7F0` die-cut border, and `1px #3A2A1E` outer hairline.
2. `generate_desk_props(out_dir)` -> generates `prop_kraft_tag.png`, `prop_washi_strip.png`, `prop_polaroid_blank.png` (matching `g0_sf1` blank desk stationery, zero text, zero faces).
3. `generate_fallback_unit_tokens(out_dir)` -> generates `5 factions × {right,left}` single-layer standee tokens for the 6 Phase-1 fallback specialty units (`SUP` supply truck silhouette, `HOV` fan-skirt hovercraft silhouette, `WLK` 4-leg diesel walker silhouette, `LEV` twin-barrel dozer behemoth silhouette, `KAT` rocket launcher rack silhouette, `GUN` rotor gunship silhouette) using unified M1/M3 cream backing card, faction cardstock torso fill, `#3A2A1E` ink mechanical print lines, kraft standee fold tab, and directional lighting applied *after* mirroring for `left`.
4. `build_contact_sheet(paths_with_labels, out_path, cols=5)` -> stitches crisp thumbnails onto warm `#E8DAC3` grid for G1 visual inspection.

- [ ] **Step 4: Implement `tools/paper_pipeline/process_cutouts.py` (Pure Python 3.10 + `PIL`, ZERO `numpy`)**

Implement pure-Pillow `#00A8E8` processor:
1. Border-BFS + enclosed-hole flood fill removing `#00A8E8` cyan and darkened cyan floor shadows (`collections.deque` over `image.tobytes()` / `bytearray`), plus green/cyan edge despill (clamp blue/green excess over red on matte foreground fringe) and smooth `1.2px` feathered alpha edge.
2. Tightly crop to non-transparent bounding box with consistent baseline padding (`anchorY`), normalize output resolution (`256×256` for 1-tile terrains/buildings, `320×256` for wide pipe/bridge, `256×256` for units).
3. Faction recoloring via smooth RGB/HSV hue-distance mask (`target_red_terracotta` pixels shift cleanly to `crimson #C85652`, `azure #5882A6`, `amber #D9A441`, `verdant #4C8258`, `soot #7A6892` while preserving neutral cream walls, ink lines `#3A2A1E`, and warm highlights):
   - Units (`INF, EXO, SCT, LT, HOW, FLK` from `assets/paper_raw/units/`): output `5 factions × {right, left}` (apply horizontal mirror *before* calling `apply_cotton_grain_and_diecut`).
   - Capturable buildings (`city, factory, airport, com_tower, hq` from `assets/paper_raw/terrain/`): output 6 single-layer PNGs (`neutral` + 5 factions -> `<building>_<faction>.png`, preventing double-alpha seam artifacts under `52%` Peek!).
   - Natural terrains & dynamic props (`mountain_a, mountain_b, forest_a, forest_b, drawbridge_arch, pipe_wall, pipe_seam, prop_smoke_puff, prop_radar_dish`): output chroma-keyed grained cutouts.
4. Calls `generate_desk_props` and `generate_fallback_unit_tokens`, computes exact `64×64` hex bitmask (`1024` hex chars where bit `1` iff downsampled alpha `>= 77`), writes `src/generated/paperManifest.ts`, supports `--self-test` JSON verification output, `--contact-sheet <path>`, and `--allow-missing-raw` (for CI/test before Task 3 AI sheets are placed).
5. Wire `"paper:build": "python tools/paper_pipeline/process_cutouts.py"` in `package.json`.

- [ ] **Step 5: Run Vitest & typecheck to verify Task 2 passes**

Run: `$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npx.cmd vitest run tests/render/paperPipeline.test.ts; if ($LASTEXITCODE -eq 0) { npm.cmd run typecheck }`
Expected: PASS (`paperPipeline.test.ts` green, `numpyImported: false`, `mirrorLeftTopHighlightBrighterThanRight: true`, `typecheck` exit `0`).

---

### Task 3: Generate 20 `#00A8E8` Studio Papercraft Masters & Verify G1 Contact Sheet

**Files:**
- Create: `assets/paper_raw/terrain/{mountain_a,mountain_b,forest_a,forest_b,drawbridge_arch,pipe_wall,pipe_seam,city,factory,airport,com_tower,hq,prop_smoke_puff,prop_radar_dish}.png` (or `.jpg`)
- Create: `assets/paper_raw/units/{INF,EXO,SCT,LT,HOW,FLK}.png` (or `.jpg`)
- Update (via script): `public/assets/paper/**` & `src/generated/paperManifest.ts`
- Artifact for G1 QA: `C:\Users\J2y\.gemini\antigravity\brain\380b5479-edce-48a1-b5a3-92d93a986604\qa\g1_contact_sheet.png`

**Interfaces:**
- Consumes: `STYLE_LOCK` & `NEGATIVE_LOCK` anchored to `g0_sf1_battle_diorama_1795618521776.jpg` and `g0_sf2_unit_closeup_1795618778848.jpg`, processed by `tools/paper_pipeline/process_cutouts.py`.
- Produces: Complete populated `public/assets/paper/{desk,terrain,units}/*.png` and full `src/generated/paperManifest.ts`.

- [ ] **Step 1: Invoke `image-generator` for the 14 Layer-2 `#00A8E8` terrain, building, and dynamic prop masters**

Prompt EVERY asset with the `milktea-manager` chroma-key isolation lock + G0 references (`g0_sf1` & `g0_sf2`):
- **Flat unlit chroma-cyan backdrop `#00A8E8`**: explicit instruction *"Isolated single papercraft pop-up model centered on a completely flat, solid, unlit bright chroma-cyan #00A8E8 studio background with ZERO cast shadow on the blue background, ZERO white sticker outline, ZERO wooden desk surface, ZERO checkerboard transparency, ZERO text/letters/numbers."*
- **Natural terrain & props**: `mountain_a` (tall folded sage cardstock twin peaks with ivory snow caps), `mountain_b` (offset asymmetric folded paper crag with snow cap), `forest_a` (3 slotted 3D matcha cardstock pine trees on grass-paper cluster), `forest_b` (2 rounded olive cardstock deciduous + 1 pine), `drawbridge_arch` (arched cream/kraft cardstock bridge cutout, side-on 25° angle), `pipe_wall` (corrugated dark taupe cardstock industrial pipeline wall segment), `pipe_seam` (cracked weak kraft/coral patch pipe seam segment), `prop_smoke_puff` (sculpted 3-lobe layered ivory paper smoke cloud puff), `prop_radar_dish` (folded ivory cardstock parabolic radar dish on small swivel post).
- **Capturable buildings (neutral cream `#F4EBDD` walls with bright terracotta `#C85652` maskable roof cap & small rooftop pennant so `process_cutouts.py` can cleanly tint 6 states)**: `city`, `factory` (sawtooth corrugated roof + twin paper chimneys), `airport` (runway-apron hanger + cream control tower with terracotta roof trim), `com_tower` (tall cream cardstock Lattice relay tower with terracotta Dish trim), `hq` (layered cream & kraft command fortress citadel with prominent terracotta banner).

- [ ] **Step 2: Invoke `image-generator` for the 6 Phase-1 core unit `#00A8E8` masters**

Generate on the same flat unlit `#00A8E8` backdrop at **~26° tabletop three-quarter view facing RIGHT**, terracotta `#C85652` primary cardstock armor + cream `2-3mm` cut edges + rolled kraft cannon/wheels (matching `g0_sf2`):
- `INF`: **single** folded cardstock rifleman figurine on tiny oval paper disc (strictly 1 soldier, NEVER 3 grouped).
- `EXO`: bulky cardstock armored exosuit walker with heavy shoulder pod.
- `SCT`: 6-wheel nimble wheeled scout armored car with spare tire.
- `LT`: crisp medium/light tank with rolled kraft gun barrel & printed roadwheels.
- `HOW`: tracked self-propelled heavy howitzer with long elevated cream/kraft cannon.
- `FLK`: tracked anti-air radar tank with foldable parabolic paper dish & twin cannon tubes.

- [ ] **Step 3: Run `paper:build` and generate `g1_contact_sheet.png`**

Run: `$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npm.cmd run paper:build; if ($LASTEXITCODE -eq 0) { python tools/paper_pipeline/process_cutouts.py --contact-sheet "C:\Users\J2y\.gemini\antigravity\brain\380b5479-edce-48a1-b5a3-92d93a986604\qa\g1_contact_sheet.png" }`
Expected: Exits `0`, populates all PNGs under `public/assets/paper/` and writes `src/generated/paperManifest.ts`.

- [ ] **Step 4: Visually inspect `g1_contact_sheet.png` (and spot-check full cutouts) via `read_file` & fix any defects**

Verify zero cyan halos, intact `3px #FBF7F0` cut edges, `INF` has only 1 figure, P2 `left` sprites show upper-left highlights (not flipped lighting), and zero text/faces. Re-generate any failed master via `image-generator` + re-run Step 3 before moving on.

- [ ] **Step 5: Verify `typecheck` & `paperPipeline.test.ts` pass against full manifest**

Run: `$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npm.cmd run typecheck; if ($LASTEXITCODE -eq 0) { npx.cmd vitest run tests/render/paperPipeline.test.ts }`
Expected: PASS.

---

### Task 4: 3-Layer Anti-Occlusion Picking & Cardstock Peek

**Files:**
- Create: `src/render/PaperPicking.ts`
- Test: `tests/render/paperPicking.test.ts`

**Interfaces:**
- Consumes: `Coord`, `GameState`, `TerrainId`, `UnitState` from `src/core/types.ts`, `UiSelectionState['mode']` (`PickModeHint`).
- Produces: `PickModeHint`, `UnitPickQuad` (`{ coord: Coord; center: THREE.Vector3; right: THREE.Vector3; up: THREE.Vector3; halfWidth: number; height: number; maskHex: string; isAirborne: boolean }`), `PaperPickContext`, `sampleAlphaMask64(maskHex: string, u: number, v: number): boolean`, `isTallOccluderTerrain(terrain: TerrainId): boolean`, `computePeekBuildingCoords(state: GameState): ReadonlySet<string>`, `pickPaperGrid(ray: THREE.Ray, ctx: PaperPickContext): Coord | null`.

- [ ] **Step 1: Write the failing Vitest tests in `tests/render/paperPicking.test.ts`**

Pin all 3 layers + Review Focus #3:
- Layer A (`modeHint: 'unit_selected' | 'aiming'`): ray hitting upper height of tall front unit `(5, 4)` or factory `(5, 4)` on its way to `(5, 3)` returns `{ x: 5, y: 3 }`; airborne valid-target enemy `GUN` quad above `(5, 3)` returns `{ x: 5, y: 3 }` when `y = 0` plane intersection `(5, 2)` is NOT in `validTargets`, and prefers valid ground target when `(5, 2)` IS in `validTargets`.
- Layer B (`modeHint: 'idle'`): factory `(5, 4)` has ZERO elevated quad; transparent corner pixel (`maskHex` bit `0`) on front tank `(5, 4)` yields to opaque back unit `(5, 3)`; core ground footprint (`|dx| <= 0.36, |dz| <= 0.32`) protects back-row unit when aiming at its base.
- Layer C (`computePeekBuildingCoords`): returns `Set(['5,4'])` when a unit stands at `(5, 3)` behind a `factory`/`mountain` at `(5, 4)`, and empty set when `(5, 4)` is `plain` or no non-loaded unit is at `(5, 3)`.

- [ ] **Step 2: Run test to verify it fails**

Run: `$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npx.cmd vitest run tests/render/paperPicking.test.ts`
Expected: FAIL because `src/render/PaperPicking.ts` does not exist yet.

- [ ] **Step 3: Implement `src/render/PaperPicking.ts`**

Implement `sampleAlphaMask64`, `isTallOccluderTerrain` (`mountain | forest | city | factory | airport | hq | com_tower | pipe_wall`), `computePeekBuildingCoords`, and `pickPaperGrid`:
- Intersect `ray` with `y = 0` (`Plane(Vector3(0,1,0), 0)`) to get ground `(gx, gy)` & local `(dx, dz)` in `[-0.5, 0.5]`.
- Under Layer A (`modeHint` in command modes), return ground `(gx, gy)` unless an airborne `GUN` quad in `ctx.unitQuads` (`isAirborne && validTargetKeys.has(key)`) is hit via opaque `sampleAlphaMask64` pixel AND the `y = 0` ground cell is not itself in `validTargetKeys`.
- Under Layer B (`idle`), test tilted unit quads front-to-back skipping any pixel where `!sampleAlphaMask64(quad.maskHex, u, v)` (`u ∈ [0,1], v ∈ [0,1]`), applying back-row footprint protection (`|dx| <= 0.36 && |dz| <= 0.32` at ground `(gx, gy)` when no front-row unit owns the ground cell), else fall back to clamped `y = 0` board tile `(gx, gy)`.

- [ ] **Step 4: Run Vitest & typecheck to verify Task 4 passes**

Run: `$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npx.cmd vitest run tests/render/paperPicking.test.ts; if ($LASTEXITCODE -eq 0) { npm.cmd run typecheck }`
Expected: PASS.

---

### Task 5: Three.js 2.5D Pop-Up Diorama `SceneRenderer`, Camera & Paper Physics

**Files:**
- Modify: `src/input/index.ts:1-124`
- Create: `src/render/PaperFxPool.ts`
- Modify: `src/render/SceneRenderer.ts` (full rewrite replacing 360p Sprite Stack passes with 2.5D Pop-Up Diorama engine while preserving compatible public methods)
- Extend: `tests/render/paperPicking.test.ts` (smoke-test framing & projection math helper)

**Interfaces:**
- Consumes: `PAPER_PALETTE`, `PAPER_BACKGROUND_HEX` from `src/render/palette.ts`, `BoardPaperComposer.ts`, `src/generated/paperManifest.ts`, `PaperPicking.ts` (`pickPaperGrid`, `computePeekBuildingCoords`, `PickModeHint`), `TERRAIN_DEFS` & `UNIT_DEFS`, `getActionableBuildingCoords` & `visualHp` from `src/core/`.
- Produces (`src/input/index.ts`): adds `onRecenter?: () => void` (`r`/`R`) and `onPointerMoveNorm?: (nx: number, ny: number) => void` alongside `onRotateStep` (now mapped to `Q/E` `±8°` peek toggle), `onTogglePitch` (`V`), `onPan`, `onZoomDelta`, `onTap`, `onHover`, `onCancel`.
- Produces (`src/render/PaperFxPool.ts`): `PaperFxPool` managing `triggerMoveHop(unitId, path)`, `triggerAttack(attackerCoord, targetCoord)`, `triggerDestroyConfetti(coord, faction)`, `update(dt, nowMs)` (layered cream muzzle puff + fluttering die-cut confetti scraps).
- Produces (`src/render/SceneRenderer.ts`): `export type CameraPitch = 46 | 58`, `export type IntegerZoom = 1 | 2 | 3`, `export type SceneViewMode = 'match' | 'diorama' | 'catalog'`, `getTerrainSurfaceLayers(terrain)`, `getUnitBadgeTopLayers(unitType, terrain)`, and `SceneRenderer` with `setViewMode`, `setZoom`, `getZoom`, `togglePitch`, `getTargetPitchDeg`, `rotateStep` (cycles `-8 / 0 / +8` peek yaw), `getTargetYawDeg`, `setPointerParallax(nx, ny)`, `resetCamera`, `panByPixels`, `setMatchState(state, overlay, fxEvents?)`, `screenToGrid(clientX, clientY, modeHint?: PickModeHint, validTargets?: ReadonlySet<string>): Coord | null`, `projectGridToScreen(gx, gy, yLayers?): { x, y }`, `resize`, `start`, `dispose`.

- [ ] **Step 1: Update `src/input/index.ts` for `Q/E` peek, `R` recenter, and pointer parallax**

Extend `InputCallbacks` with optional `onRecenter` (`r` / `R`) and `onPointerMoveNorm` (normalized `[-1, 1]` viewport position on pointermove for gentle `Shop3D.js` camera parallax). Keep `TAP_MAX_TRAVEL_PX = 6`.

- [ ] **Step 2: Implement `src/render/PaperFxPool.ts`**

Create reusable transient group pool under Three.js for:
- Move hop timing metadata consumed per unit group (parabolic lift + ground shadow squash);
- Attack recoil + layered `#FBF7F0` paper-puff smoke disks scaling/fading at barrel tip;
- Destroyed-unit confetti burst (`8–12` matte triangular cardstock scraps in unit faction + `#F4EBDD` fluttering outward with sinusoidal flutter & warm gravity settling over `480ms`).

- [ ] **Step 3: Refactor `src/render/SceneRenderer.ts` to 4-Layer 2.5D Pop-Up Diorama**

Implement cleanly without any `360p` `RenderTarget`, `maskTarget`, `NearestFilter`, or `SpriteStackMaterial`:
- Renderer: `WebGLRenderer({ canvas, antialias: true, alpha: false })`, `setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))`, `SRGBColorSpace`.
- Camera: `PerspectiveCamera(26, aspect, 0.5, 120)`, `DEFAULT_YAW_DEG = 0`, `DEFAULT_PITCH_DEG = 46` (toggles to `58`), peek `±8°`, smooth pointer parallax `±3.0°` yaw / `±1.8°` pitch around look target, adaptive `1×/2×/3×` radius formula calibrated so `1×` frames the full open book + Layer-0 wood desk props (`prop_kraft_tag`, `prop_washi_strip`, `prop_polaroid_blank`), `2×` frames tactical play (`~84px/tile` on `1280×720`), `3×` zooms to macro inspection.
- Texture loader caching `THREE.Texture` (`SRGBColorSpace`, `LinearMipmapLinearFilter`, `anisotropy = 4`) from `PAPER_MANIFEST`, incrementing `window.__IRONSTACK_FRAMES__` once core assets are ready.
- Layer 0: Warm studio `#E8DAC3` wood-grain desk surface + sculpted arched creamy book spread (`Shape` / curved vertex ribbon with central binding spine shadow & `2–3mm` stacked page edge thickness scaling cleanly to `cols × rows` map bounds) + marginal desk props placed outside book bounds.
- Layer 1: High-res `CanvasTexture` from `composeBoardCanvas` mapped cleanly onto the book top surface (`y = 0.002`) + dynamic `composeOverlayCanvas` (`y = 0.01`) refreshed only when `overlay` changes.
- Layer 2: `~22°`-tilted standee planes (`renderOrder = 100 + gy * 10 + layer`) using pre-baked `<building>_<faction>.png` & terrain cutouts from `PAPER_MANIFEST`, smoothly lerping `opacity` to `0.52` (`depthWrite = false`) whenever `computePeekBuildingCoords(state)` includes `gx,gy`. Animate actionable `factory` (`prop_smoke_puff` 3-stage cream puffs rising from twin chimneys) and actionable `airport` (`prop_radar_dish` oscillating scan).
- Layer 3: Dual-mesh units (`y = 0.015` elliptical `#3A2A1E` contact shadow + tilted unit standee quad), supporting `1..3` staggered `INF` soldiers on a shared `#C9A87C` kraft standee tab based on `visualHp(unit.hp)`, `GUN` elevated hover height, gentle ready tilt/bob (`±1.2°`), `0.72×` warm kraft-sepia dim on `acted: true`, `PaperFxPool` motion/confetti playback, `?view=diorama` showcase (`1×` full book showcase), and `?view=catalog` swatch collector board showing all 12 units + 14 terrains cleanly labeled by world layout.
- Wire `screenToGrid(clientX, clientY, modeHint, validTargets)` via `pickPaperGrid` and `projectGridToScreen(gx, gy, yLayers)` via `PerspectiveCamera` projection.

- [ ] **Step 4: Run Vitest, typecheck, and framing projection unit check**

Run: `$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npm.cmd run typecheck; if ($LASTEXITCODE -eq 0) { npm.cmd test }`
Expected: PASS (`typecheck` exit `0` + all unit tests green).

---

### Task 6: Global "Tactical Field Journal" Stationery UI & Polaroid CO Dossier

**Files:**
- Create: `src/ui/StampIcons.tsx`
- Create: `src/ui/CoPortraitSlot.tsx`
- Modify: `src/ui/MatchHud.tsx`
- Modify: `src/ui/App.tsx`
- Modify: `src/style.css`

**Interfaces:**
- Consumes: `CO_DEFS` from `src/data/cos/index.ts`, `PAPER_PALETTE` concepts (`src/style.css` matching hex tokens), `PAPER_MANIFEST` unit thumbnails for requisition sheet, `SceneRenderer` (`CameraPitch = 46 | 58`, `onRecenter`, `setPointerParallax`, `screenToGrid(x, y, uiState.mode, validTargetSet)`).
- Produces:
  - `StampIcons.tsx`: `StampIcon({ kind, className? })` returning `24×24` `#3A2A1E` / `#B8342A` dual-tone SVG rubber stamps (`attack`, `capture`, `join`, `supply`, `load`, `drop`, `wait`, `cancel`, `settings`, `zoom`, `pitch`, `faction`, `star`, `warning`) — zero emojis anywhere in HUD!
  - `CoPortraitSlot.tsx`: renders `<img>` pointing to `/assets/portraits/${coId}.png` with `onError` state switching to a pure geometric Gainax radial focus-line + hard-cel silhouette `<svg>` (strictly adhering to `AGENTS.md`: zero AI-generated portraits!).
  - Updated `MatchHud.tsx`, `App.tsx`, `style.css`: all screens unified as cream `#F4EBDD` / ivory `#FBF7F0` / kraft `#C9A87C` / `#3A2A1E` ink stationery (`2–6px` corners, washi-tape corners, metallic paperclip Polaroid CO dossier `info-card` auto-flipping left↔right, tilted `-1.5°` red rubber-stamp `end-turn-btn`, desktop top-right `zoom + pitch` paper tabs collapsing into `settings-drawer` below `960px` so mobile `844×390` top bars never collide, paper action tags `action-menu`, lemon sticky-note `forecast-pill`, requisition `build-modal`, open manual `launcher-modal`, thermal-receipt `victory-modal`, closed kraft-journal `portrait-guard`), preserving all existing `data-testid`s (`funds-readout`, `info-card`, `action-menu`, `action-wait-btn`, `end-turn-btn`, `build-modal`, `build-unit-INF`, `settings-btn`, `settings-drawer`, `auto-end-turn-btn`, `scheme-classic-btn`, `scheme-quick-btn`, `forecast-pill`, `launcher-modal`, `victory-modal`).

- [ ] **Step 1: Create `src/ui/StampIcons.tsx` & `src/ui/CoPortraitSlot.tsx`**

Implement crisp `24×24` rubber-stamp SVG icons (`2px` round-cap `#3A2A1E` stroke + faction/tea accent fill) and `CoPortraitSlot` with automatic `/assets/portraits/${coId}.png` loading and `onError` Gainax radial burst + angular silhouette SVG fallback.

- [ ] **Step 2: Restyle & restructure `src/ui/MatchHud.tsx`, `src/ui/App.tsx`, and `src/style.css`**

- Pass `uiState.mode` and active valid target `Coord` set from `App.tsx` into `renderer.screenToGrid(clientX, clientY, uiState.mode, validTargetKeys)` and track `actedThisTurn` + `DomainEvent`-driven `PaperFxPool` triggers via `SceneRenderer` hooks.
- Strip `.stage-canvas { image-rendering: pixelated; }` and dark `#1a1817` capsule theme; replace with warm `#E8DAC3` desktop matte background, `.tactical-journal` tokens, `280ms cubic-bezier(.34,1.56,.64,1)` card pop transitions, `180ms+120ms` stamp press animation, `< 960px` media query collapsing zoom/pitch buttons out of `.match-top-right` into `[⚙]`, and removing all unicode emojis from HUD JSX.
- Desktop default zoom = `2`, mobile landscape (`innerWidth < 960 || innerHeight < 500`) default zoom = `1`; `?view=diorama` defaults zoom = `1` so full open book + desk margin stationery render immediately.

- [ ] **Step 3: Run `typecheck`, `vitest`, and `npm.cmd run build` to verify UI/renderer wiring**

Run: `$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npm.cmd run typecheck; if ($LASTEXITCODE -eq 0) { npm.cmd test }; if ($LASTEXITCODE -eq 0) { npm.cmd run build }`
Expected: PASS (`typecheck` exit `0`, all Vitest green, Vite production build exit `0`).

---

### Task 7: Docs/Skills Sync, Playwright Visual + Back-Row Selection E2E Suite & Full Visual QA

**Files:**
- Modify: `docs/ART_STYLE.md`, `AGENTS.md`, `.agents/skills/ironstack-voxgen-render/SKILL.md`, `.agents/skills/ironstack-juice-audio/SKILL.md`
- Modify: `tests/e2e/visual.spec.ts`

**Interfaces:**
- Verifies full E2E runtime behavior across `1280×720`, `844×390`, and `390×844` in real headless Chromium/Edge + SwiftShader.

- [ ] **Step 1: Sync `docs/ART_STYLE.md`, `AGENTS.md`, and `.agents/skills/ironstack-{voxgen-render,juice-audio}/SKILL.md`**

Update project docs and local skills from v0.3 360p pixel-stack specs to the v1.0 Pop-Up Book Papercraft Diorama & Tactical Field Journal bible (`PerspectiveCamera(26°)`, `0°` yaw, `46°/58°` pitch, `±8°` Q/E peek, `#00A8E8` Pure-Pillow cutout pipeline, `52%` Cardstock Peek, `PAPER_PALETTE` `#F4EBDD`/`#3A2A1E`, CO Polaroid rule preserving `docs/PORTRAIT_BRIEF.md`).

- [ ] **Step 2: Rewrite & expand `tests/e2e/visual.spec.ts` (including back-row occluded unit test & missing-portrait zero-error assertion)**

Update palette assertions in `analyzePng` to check cream/wood/ink/papercraft palette diversity (`distinctColors >= 48`, `nonBgRatio >= 0.15`, presence of crimson `#C85652` cardstock ink-red pixels) and capture/assert:
1. `desktop-1280x720-diorama.png` (`/?view=diorama`, `1×` open book + tabletop stationery, `errors === []`);
2. `desktop-1280x720-peek-yaw8.png` (`/?view=diorama` + press `e` -> `+8°` peek);
3. `desktop-1280x720-pitch58.png` (`/?view=diorama` + press `v` -> `58°` high pitch);
4. `desktop-1280x720-catalog.png` (`/?view=catalog`);
5. `mobile-landscape-844x390.png` (`844×390`, `.portrait-guard` hidden, `[1×/2×/3×]`/`[46°/58°]` tucked cleanly inside `[⚙]`);
6. `mobile-portrait-390x844.png` (`390×844`, `.portrait-guard` visible, `.match-hud` hidden);
7. `m1-skirmish-desktop-1280x720.png` & **`back-row-behind-building-selection`**: on `rivet_outpost` (`autostart=1`), move `LT (2,1)` directly behind a front building/tall tile (e.g. end turn or pre-position unit behind `factory (1,1)` / `mountain (3,0)` — specifically move `P0 LT (2,1)` or `INF (1,3)` to `(1, 0)` wait — on `rivet_outpost.json`, row `0` is `. . ^ T ~ . . @ T ^` and `(1,1)` is crimson `F` Factory! Move `P0 LT (2,1)` to `(1, 0)` Wait, `(1, 0)` is `.` plain DIRECTLY behind `(1, 1)` `F` Factory! Then end turn/next turn OR test immediately after move on Turn 3 / test enemy/unit selection: move `LT (2,1)` to `(1,0)`, finish turn cycle back to P0 Day 2, click upper body of `LT (1,0)` occluded behind `Factory (1,1)`, and assert `getByTestId('info-card')` shows `轻型巡洋坦` and `getByTestId('build-modal')` remains hidden!);
8. `m1-skirmish-mobile-844x390.png` (confirming `topLeft.x + topLeft.width < topRight.x`, `settings-drawer` fits inside `390px`, quick scheme move & zero `console.error`/`pageerror`).

- [ ] **Step 3: Run full verification gate (`typecheck`, `vitest`, `audit:map`, `playwright`, `build`)**

Run:
`$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npm.cmd run typecheck; if ($LASTEXITCODE -eq 0) { npm.cmd test }; if ($LASTEXITCODE -eq 0) { npm.cmd run audit:map -- assets/maps/twin_crossings.json }; if ($LASTEXITCODE -eq 0) { npm.cmd run audit:map -- assets/maps/rivet_outpost.json }; if ($LASTEXITCODE -eq 0) { npx.cmd playwright test --reporter=list }; if ($LASTEXITCODE -eq 0) { npm.cmd run build }`
Expected: ALL commands exit `0` with `0` errors and `0` warnings.

- [ ] **Step 4: Visually inspect ALL rendered PNG screenshots via `read_file` and archive copies to artifact `qa/`**

Read every `qa/screenshots/*.png` with `read_file`, check against `g0_sf1` & `g0_sf2` quality bar (warm 3200K lighting, zero cyan chroma halos, readable ink/kraft badges, clear `52%` Cardstock Peek over `(1,0)` behind `(1,1)` Factory, intact Polaroid CO fallback portrait, non-overlapping desktop & mobile HUD), fix any visual defect spotted and re-run Step 3 before finishing.

---

## Self-Review Results (Internal Verification)
1. **Spec coverage:** All 8 sections of `2026-11-25-papercraft-diorama-overhaul-design.md` (locked G0 style, Method 1 asset pipeline + G1 contact sheet, `PerspectiveCamera(26°)` + `0°` yaw + `±8°` Q/E peek + `46°/58°` pitch + `1×/2×/3×` framing, 3-layer picking + `52%` Cardstock Peek, seamless 128px/tile `BoardPaperComposer`, `INF` 1–3 soldier instances, pre-baked faction roofs, 6 fallback standees, global Tactical Journal UI + external CO slot, showcase views, E2E & unit tests) map directly to Tasks 1–7 with zero gaps.
2. **Step scan:** Every test step lists exact assertions; every script/module step pins exact filenames, symbol signatures, CLI flags, and spec values; pure Python 3.10 + Pillow `12.3.0` (`zero numpy`) matches the verified runtime environment.
3. **Type consistency:** `PAPER_PALETTE`, `PaperSpriteMeta` / `PAPER_MANIFEST`, `PickModeHint`, `UnitPickQuad`, `CameraPitch = 46 | 58`, `IntegerZoom = 1 | 2 | 3`, `screenToGrid(clientX, clientY, modeHint?, validTargets?)`, `projectGridToScreen(gx, gy, yLayers?)` match consistently across all 7 tasks and existing `visual.spec.ts` / `voxgen.test.ts` contracts.
4. **Review Focus:** All 5 edge cases are pinned to concrete Vitest or Playwright assertions (`drawbridge` dual connectivity in Task 1, P2 mirror-before-bevel lighting in Task 2, command-mode occlusion + airborne `GUN` targeting in Task 4, single-layer `<building>_<faction>.png` under `52%` Peek in Tasks 2 & 5, missing CO portrait fallback + `< 960px` mobile bar fit in Tasks 6 & 7).
5. **Proportion:** Concise task plan focusing on contracts, values, and verification rather than pasting production source transcripts.

# Foldout Tactics — Papercraft Visual Craft Overhaul (Phase 1, Phase 2 & Phase 3 Blueprint)

**Date**: 2026-12-08  
**Repo**: `fold-tactics` (`d:\Pt\Antigravity\Ideas\fold-tactics`)  
**Reference Benchmark**: `xikhar/papercraft` (skillset & `paperkit-3d.js` / `look.md` / `procedural-art.md` / `three-js.md` / `scripts/measure.py`)

---

## 1. Executive Summary & Baseline Craft Audit

While Foldout Tactics already has strong tabletop diorama framing (radial bevelled hex board, cardstock building/unit silhouettes, GTAO + tilt-shift macro post-processing, weather mood grading), comparing live screenshots against `xikhar/papercraft` reference scenes revealed four root visual gaps:

1. **Specular Plastic Response & Weak White Edges**: `CardstockMaterialLibrary.paper()` uses `MeshStandardMaterial` with specular highlights and triple stacked white cut-edge treatments (`cardCoreMask` all-around normal edges + `cardRimTerm` Fresnel + convex `curvature > 0.04` ivory highlight in `MacroPostPipeline.ts`), making models read slightly glossy/CAD-wireframed rather than dead-matte fibrous cardstock.
2. **Cool/Shallow Shadow Penumbra & Flat Shadow Fill**: `PCFSoftShadowMap` with subtle contrast creates relatively thin grey-tinted shadows without contact-hardening near the base or warm amber shadow-leak / back-lit thin-sheet translucency.
3. **Solid Unprinted Albedo Slabs**: Units, buildings, and terrain tiles rely on flat per-part palette colors instead of collaged miniature paper prints (shingles, brick/rivet plates, terrain strata, cobbled roads, turf textures, and subtle per-piece tone variation).
4. **Visible Hex Gaps & Discontinuous Roads**: `0.966 * HEX_RADIUS` tiles over dark `#3A2A1E` crevices create heavy black inter-tile outlines, while road ribbons stopping at `0.50` leave subtle breaks across adjacent hexes.

### Baseline `measure.py` Snapshot (Before Phase 1–2)

| Screenshot | `lumaP5` | `lumaP50` | `lumaP95` | `satMean` | `shadowWarmth` | `cornerCentre` | `flatPct` | `barePct` | `printDetail` | `toothRms` | `WARN` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `desktop-1280x720-diorama.png` | 0.334 | 0.623 | 0.870 | 0.313 | 0.214 | 0.823 | 46.2% | 18.0% | 0.182 | 0.0149 | 3 |
| `m3a-prologue-sticky-1280x720.png` | 0.353 | 0.841 | 0.970 | 0.202 | 0.204 | 0.957 | 54.2% | 39.5% | 0.122 | 0.0099 | 5 |
| `fhd-1920x1080-match-hud.png` | 0.421 | 0.845 | 0.970 | 0.175 | 0.160 | 0.962 | 49.7% | 40.6% | 0.109 | 0.0092 | 5 |
| `g2_hex_macro_3x_tanks.png` | 0.311 | 0.818 | 0.869 | 0.166 | 0.132 | 1.070 | 47.4% | 18.0% | 0.153 | 0.0162 | 4 |

Primary quantitative targets after Phase 1 + Phase 2:
- `flatPct` down significantly (`< 32%` on tactical diorama / macro views), `barePct` reduced (`< 22%`), `printDetail` increased (`>= 0.20`), `shadowWarmth` enriched (`>= 0.22`), `lumaP50` anchored closer to studio craft tabletop range (`~0.50–0.65`), and `WARN` count strictly reduced.

---

## 2. Phase 1 Design: Dead-Matte Paper BRDF, Three r172 PCSS, Directional Cut-Edge & Gobo

### 2.1 Dead-Matte Paper BRDF (`src/render/CardstockMaterial.ts`)
- Replace base cardstock class from `THREE.MeshStandardMaterial` to `THREE.MeshLambertMaterial` (`LAMBERT_PAPER`) so specular lobes and metallic/roughness plastic highlights vanish completely on paper stock.
- Preserve existing triplanar world-space procedural fiber tooth (`vCardWorldPos`, `vCardWorldNormal`), crease AO (`contactAoTex`), fog-of-war paper saturation/grain tinting (`fogMaskTex` + `uCardFogMix`), and ready-pulse animations.
- Inject wrapped Lambert lighting (`RE_Direct_Lambert` + `RE_IndirectDiffuse_Lambert`) with:
  - `uPaperWrap = 0.30` (wrapped grazing diffuse scatter for fibrous stock).
  - Warm amber shadow leak `#a0602c` (`uPaperLeak`) on shadow-side indirect bounce so shadows stay rich ochre/umber instead of muddy grey.
  - Back-lit thin-sheet translucency (`uPaperTrans` tint `#ffb070`, `uCardTransScale`) activated via per-material `translucency` option on canopies, banners, tent awnings, bridges, and roofs, driven by blocker transmittance (`gPaperShadowT`).
- Replace the 3-way white CAD edge stack:
  - Remove white Fresnel `cardRimTerm` completely from `CardstockMaterial.ts`.
  - Gate `cardCoreMask` by key-light facing (`smoothstep(0.08, 0.35, dot(cardWNormC, uCardKeyDir))`), capping peak cream edge lighten to `<= 0.22`, while gently warming/darkening shadowed creases toward sepia.
- Support optional `map` (`DataTexture`), per-piece `toneJitter` scalar (`±4.5%` deterministic luminance/warmth shift), `translucency`, and `edgeStrength` in `CardstockMaterialLibrary.paper(...)`.
- Preserve `createDualPassPeekClone(...)` compatibility on `MeshLambertMaterial` (same uniforms & cloned shader hooks) and existing `customProgramCacheKey` naming guarantees (`ironstack-cardstock-v5-*`) verified in `tests/render/cardstockMaterial.test.ts`.

### 2.2 Three.js `0.172.0` PCSS Contact-Hardening Shadows (`src/render/PaperSoftShadows.ts`)
- Important version adaptation: Three `0.172.0` encodes directional shadow depth in RGBA (`unpackRGBAToDepth( texture2D( depths, uv ) )`) and evaluates `#else\n\t\t\tshadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );\n\t\t#endif` in `ShaderChunk.shadowmap_pars_fragment` (unlike Three `r187`'s `.r` read).
- Implement idempotent `enablePaperSoftShadows()` targeting `THREE.BasicShadowMap` + `THREE.ShaderChunk`:
  - Patch `ShaderChunk.shadowmap_pars_fragment` at `float getShadow(` and `#else\n\t\t\tshadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );` with Vogel-disc blocker search + contact-hardening penumbra PCSS (`papercraftPCSS`), exporting both `gPaperShadow` and sheet-thickness translucency fraction `gPaperShadowT` (`orLitT`).
  - Patch `ShaderChunk.lights_fragment_begin` to record direct-light blocker state cleanly for `LAMBERT_PAPER`.
  - Provide deterministic guard/no-op safety if already patched or running headless without WebGL.

### 2.3 Studio Raking Key Light, Weather Mood Sync & Gobo Falloff (`src/render/SceneRenderer.ts`, `src/render/MacroPostPipeline.ts`, `src/render/palette.ts`)
- **`SceneRenderer.ts`**:
  - Configure `renderer.shadowMap.type = THREE.BasicShadowMap`, call `enablePaperSoftShadows()`, set `renderer.toneMappingExposure = 0.88`.
  - Position directional key light at raking `(-10.5, 11.2, 6.2)` (`castShadow = true`) for dramatic sculptural paper relief.
  - Add `updateWeatherMood` & `updateKeyDirection` methods on `CardstockMaterialLibrary` and synchronize them from `SceneRenderer` whenever weather/time-of-day mood ticks.
- **`MacroPostPipeline.ts`**:
  - Remove the global convex `curvature > 0.04` ivory edge highlight mix (which produced the remaining CAD outline halo).
  - Add subtle studio Gobo vignetted pool (`goboStrength: 0.13`, `goboTint: 0.06` uniforms) plus warm paper GTAO (`aoStrength: 0.64`) and refined edge/tilt-shift parameters (`maxBlurPx: 8.2`, `outlineStrength: 0.62`, `vignetteStrength: 0.15`), keeping `paperCoreColor` uniform in place for existing shader contract tests.

---

## 3. Phase 2 Design: Zero-DOM `PaperPrintAtlas` & Terrain / 26-Model Craft Overhaul

### 3.1 Zero-DOM Procedural `PaperPrintAtlas.ts` (`src/render/PaperPrintAtlas.ts`)
- Strict constraint: **Zero DOM / zero `HTMLCanvasElement` / zero `Math.random` / zero `#000000` pure black**. All textures must run identically inside Node/Vitest and headless environments via `Uint8Array` + seeded PRNG (`mulberry32`/LCG) wrapped in `THREE.DataTexture` (`RGBAFormat`, `RepeatWrapping`, `SRGBColorSpace`, mipmaps enabled).
- Generate **10 tileable `128x128` paper collage motifs**, each built with miniature printed ink marks featuring thin **lit upper lip**, **warm umber under-shadow**, and **fibrous speckle**:
  1. `plain_meadow` — fine stippled grass blades + paper pulp flecks
  2. `forest_boughs` — layered pine needle chevrons & canopy print marks
  3. `mountain_strata` — stepped contour ridges + chiseled slate grain
  4. `roof_shingles` — staggered craft shingle tiles with shadowed lip
  5. `wall_facade` — warm masonry courses + fine ink joint lines
  6. `factory_plate` — riveted industrial iron sheeting + panel seams
  7. `armor_plate` — matte turret/hull seam lines + stencil micro-rivets
  8. `infantry_card` — woven uniform cloth crosshatch + collar trim flecks
  9. `road_cobble` — miniature cobblestone / packed dirt wheel ruts
  10. `mud_marsh` — stippled bog reeds + damp peat speckle
- Enforce zero `#000000` pixels (minimum floor luminance / warm espresso shadow floor). Cache generated textures per `CardstockMaterialLibrary` / singleton lifecycle with clean `dispose()`.

### 3.2 Terrain Tiles, Hex Seams & Continuous Roads (`src/render/HexBoardMeshBuilder.ts`)
- Tighten `buildBeveledHexTileGeometry` outer radius from `0.966 * HEX_RADIUS` to `0.986 * HEX_RADIUS` and warm the `creviceMat` tone (`#6D5944` kraft backing instead of dark `#3A2A1E`) so tiles read like tightly cut craft tiles glued onto kraft cardboard rather than black-outlined polygons.
- Generate clean planar top/side tile UVs on hex bevel geometry so `PaperPrintAtlas` motifs (`plain_meadow`, `forest_boughs`, `mountain_strata`, `mud_marsh`, etc.) map sharply without stretching.
- Seed per-tile `toneJitter` (`±4.5%`) per hex `(q, r)` so meadow/forest tiles show authentic hand-sorted paper batch variation (`barePct` & `flatPct` reduction).
- Extend smooth hex road ribbon endpoints from `0.50` to `0.528` with `roadKraftMat` / `road_cobble` printed texture and crisp `creamAlt` cut-edge lip so cross-hex roads fuse seamlessly.

### 3.3 All 26 Cardstock Models + Rail Boss (`src/render/CardstockModels.ts`)
- Wire appropriate `PaperPrintAtlas` motif (`roof_shingles`, `wall_facade`, `factory_plate`, `armor_plate`, `infantry_card`, `forest_boughs`, `mountain_strata`), deterministic per-part `toneJitter`, reduced `edgeStrength` (`0.14–0.22`), and `translucency` (canopies, tents, sails/banners, wood/paper roofs, signal flags) across:
  - Terrain props (trees, mountain peaks, HQ/City/Factory/Airport/Port/Silo/Lab/Bridge/bunker variants)
  - Faction units (Infantry, Mech, Recon, Light/Medium/Heavy Tank, Artillery, Rocket, APC, Anti-Air, Supply Truck, Cruiser/Corvette/Lander/Sub, Fighter/Bomber/Chopper, Rail Boss carriages).

---

## 4. Phase 3 Blueprint: Automated Quality Gates, Camera Craft, Biome Washes & Ambient Life

Phase 3 turns the craft overhaul into an institutional production standard with zero regressions and rich environmental storytelling. Phase 3 is structured into 4 self-contained workstreams (`P3.1`–`P3.4`):

### P3.1 Automated Papercraft Regression Gate (`tools/qa/check_papercraft_metrics.py`)
- **Goal**: Fail CI or pre-release screenshot audits automatically whenever shader, lighting, or UI edits regress tabletop craft metrics.
- **Implementation**:
  - Wrap `.agents/skills_archive/xikhar-papercraft/skills/papercraft/scripts/measure.py` (or vendor its metric extractor directly into `tools/qa/papercraft_metrics.py` with zero external repo dependency) and compare screenshots from `tests/e2e/visual.spec.ts` against strict profile thresholds:
    - **`tactical_diorama`** (`desktop-1280x720-diorama.png`, `g2_hex_macro_3x_tanks.png`, `fhd-1920x1080-match-hud.png`):
      - `lumaP50` in `[0.42, 0.72]` (prevents washout & dark crush)
      - `shadowWarmth >= 0.18` (protects warm amber shadow leak + sepia GTAO)
      - `flatPct <= 35.0%` & `barePct <= 24.0%` (verifies printed atlas + tooth grain reach full board)
      - `printDetail >= 0.17` & `toothRms >= 0.011`
      - `cornerCentre <= 0.98` (confirms studio Gobo/vignette frames the board center)
    - **`sticky_overlay_hud`** (`m3a-prologue-sticky-1280x720.png`):
      - `flatPct <= 42.0%`, `shadowWarmth >= 0.18`, `toothRms >= 0.010`
  - Add npm script `"qa:craft": "python tools/qa/check_papercraft_metrics.py"` writing JSON + pass/fail table to `artifacts/visual-qa/craft-report.json`.

### P3.2 Welcome/Title Macro Framing & Dusk Practical Lights (`src/render/SceneRenderer.ts`, `src/ui/screens/TitleScreen.tsx`)
- **Goal**: Give the Title/Welcome backdrop and dusk chapters editorial miniature depth and warm lamp accents without hurting FPS or Shader compile stability.
- **Technical Constraints (Learned from P0 Optimization)**:
  - **NEVER allocate or destroy `THREE.PointLight` dynamically at runtime** (doing so triggers Three.js shader program recompilation stutters across all paper materials).
  - Pre-allocate a fixed pool of **3 practical `THREE.PointLight`s** (`color: 0xffb86c`, `decay: 1`, `distance: 7.5`, `castShadow: false`) at `SceneRenderer` startup with `intensity = 0` in daylight moods.
  - Fade intensity smoothly in `tickWeatherMood()` only during dusk/storm/thunderstorm/city-siege chapters (`amber -> 0.9`, `crimson -> 0.65`, `clear -> 0.0`) positioned over HQ/City lantern coordinates on the board.
- **Macro Framing Preset (`TitleBackdropCamera`)**:
  - Offset camera slightly off-center (`lookAt` shifted toward lower-left diorama cluster) with foreground blurred out-of-focus pine/tank silhouettes (`DoF focusDistance` locked onto mid-ground HQ, `maxBlurPx: 9.2`) so Title Screen typography sits over clean bokeh studio desk space.

### P3.3 Act 1–2 Per-Region Biome Desk & Ground Washes (`src/render/palette.ts`, `src/render/HexBoardMeshBuilder.ts`)
- **Goal**: Give each faction/chapter biome a distinct hand-painted watercolor/kraft table mat and subtle board-edge wash instead of sharing one neutral desk color.
- **Region Palette Table** (`BIOME_DESK_WASHES` in `palette.ts`):
  - `verdant` / Act 1 Meadow: warm linen-sage wash (`deskBase: #DCCBB4`, `deskEdge: #C2AF93`, `crevice: #6E5D47`)
  - `azure` / River Crossing & Port: cool bleached slate-kraft (`deskBase: #CED0CC`, `deskEdge: #A9B1B3`, `crevice: #5A6266`)
  - `amber` / Canyon & Highland: sun-baked sandstone-kraft (`deskBase: #DFC39F`, `deskEdge: #BE9C73`, `crevice: #73573A`)
  - `crimson` & `soot` / Volcanic Rail Citadel: scorched ash-parchment (`deskBase: #C6BCB3`, `deskEdge: #9E9188`, `crevice: #4F453E`, still well above `#000000`).
- Update `createAshDeskDataTexture(biomeId)` and `HexBoardMeshBuilder` board skirt/crevice colors dynamically per `biomeId` / mission theme when building the board mesh.

### P3.4 `ab_sheet.py` Model Turntable & `paper-life` Ambient Craft Polish (`tools/qa/ab_sheet.py`, `src/render/SceneRenderer.ts`)
- **`tools/qa/ab_sheet.py` Contact Sheet Harness**:
  - Headless Playwright + Vite script that spawns isolated showcases of all 26 units/buildings + sample hex clusters across 3 studio angles (`front-raking`, `top-orthographic`, `macro-grazing`) and stitches labeled comparison grids (`before.png` vs `after.png`) using Pillow for zero-effort visual regression inspection.
- **`paper-life` Ambient Diorama Motion** (low-cost transforms updated in `SceneRenderer.updateIdleMotion(dt)`, zero material/geometry allocations):
  - **Bough Sway**: Gentle deterministic wind phase (`sin(t * 1.15 + hexHash) * 0.025 rad`) on forest foliage cones and flag pennants, scaled by `weatherMood` wind multiplier (`thunderstorm`/`blizzard` stronger sway).
  - **Radar & Port Crane Micro-Tick**: Subtle slow sweep (`0.18 rad/s`) on Factory/Airport radar dishes and Port cranes.
  - **Paper Card Flutter**: Tiny hover-bob (`±0.015` world Y) on airborne choppers/fighters so air units float distinctly above terrain contact shadows.
  - Strictly gated to `dt <= 0.1` and disabled automatically under `prefers-reduced-motion` / E2E deterministic screenshot mode (`window.__FOLD_DETERMINISTIC__` or `?staticMotion=1`) so Playwright pixel assertions remain 100% deterministic.

---

## 5. Verification Plan (Phase 1 + Phase 2 Delivery)
1. `npm run typecheck` (`0` errors)
2. Targeted & full unit suite (`npx vitest run --fileParallelism=false`) including new `paperPrintAtlas.test.ts` and updated `cardstockMaterial.test.ts` / `macroPostPipeline.test.ts` / `hexBoardAndModels.test.ts`
3. `npm run build` (`vite build` succeeds cleanly)
4. Targeted Playwright E2E visual captures (`desktop-1280x720-diorama.png`, `g2_hex_macro_3x_tanks.png`, `m3a-prologue-sticky-1280x720.png`, `fhd-1920x1080-match-hud.png`) via `--workers=1 --reporter=list`
5. Before -> After quantitative check with `measure.py` + isolated `sdd-reviewer` text-only Visual QA against `xikhar/papercraft` gallery frames.

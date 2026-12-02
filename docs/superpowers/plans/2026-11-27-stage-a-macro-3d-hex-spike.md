# 阶段 A（Gate G2）：微距精工 3D 纸艺 × 尖顶六角拼块样片 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the interactive Stage A (`?view=diorama`) Macro DSLR True-3D Refined Folded-Cardstock Pointy-Top Hex Diorama Spike — complete with world-space triplanar coarse cotton-paper grain, distance-adaptive ivory paper-core crease edges, vertex + dual-layer contact AO, capability-safe MSAA + warm-tinted `GTAOPass` + vertical Tilt-Shift macro post-processing, `3mm` beveled hex tiles with sunken watercolor rivers, physical board-game tactical accessories (washi wafers, `#B8342A` ZOC dashed stamp rings, `2.5mm` 3D path arrow), and 11 hero terrain/building/articulated-unit models — ready for Gate G2 `1×` and `3×` close-up visual sign-off without disturbing existing `match`/`catalog` gameplay.

**Architecture:** Five reusable production modules under `src/render/` (`hexGeometry.ts`, `CardstockMaterial.ts`, `MacroPostPipeline.ts`, `HexBoardMeshBuilder.ts`, `CardstockModels.ts`) cleanly separate pure Pointy-Top `Odd-R` world math, `THREE.DataTexture`-backed triplanar paper shaders + X-ray-free EqualDepth peek, `RoomEnvironment` IBL + `EffectComposer` (`GTAOPass` + `MacroTabletopShaderPass` + `OutputPass`), beveled hex board geometry, and dual-pivot (`hullPivot` + `turretPivot`) 3D cardstock models. `CardstockDioramaBuilder.ts`, `SceneRenderer.ts`, and `App.tsx` wire Stage A into `?view=diorama` (with `?g0cam=1`, `?zoom=1|2|3`, `?panx`/`?panz`, and a live `[微距镜头]` toggle) so Stage B can reuse 100% of these modules for `match` and `catalog`.

**Tech Stack:** TypeScript 5.7, Three.js 0.172 (`EffectComposer`, `GTAOPass`, `ShaderPass`, `OutputPass`, `RoomEnvironment`, `RoundedBoxGeometry`, `ExtrudeGeometry`), Preact 10, Vite 6, Vitest 3 (`environment: 'node'`), Playwright 1.50.

**Spec:** [docs/superpowers/specs/2026-11-27-macro-3d-cardstock-hex-design.md](../specs/2026-11-27-macro-3d-cardstock-hex-design.md)

## Global Constraints

- Stage A touches ONLY `src/render/`, `src/ui/App.tsx` (showcase header controls), `tests/render/`, and `tests/e2e/visual.spec.ts`; `src/core/`, `src/ai/`, `src/data/`, `tools/map-audit/`, `assets/maps/`, and `match`/`catalog` 2D standee paths remain untouched and 100% green.
- `src/core/` and `src/ai/` MUST retain zero DOM, Browser, Three.js, `Math.random()`, or `Date.now()` imports; all procedural textures and jitter in `src/render/` MUST use deterministic `hashTile` (zero `Math.random()`).
- All render and shader colors MUST come from `src/render/palette.ts` (`PAPER_PALETTE`, `PAPER_RGBA`, `PAPER_LIGHTING`); never use pure `#000000` or cool gray shadows — all AO/crevice/contact shadows tint toward warm espresso `#3A2A1E` (`PAPER_PALETTE.ink`).
- Vitest runs in `environment: 'node'` (`vitest.config.ts`) without `document`; procedural textures in `CardstockMaterial.ts`, `MacroPostPipeline.ts`, and `HexBoardMeshBuilder.ts` MUST use `THREE.DataTexture` so every render module is directly unit-testable in Node.
- Uniform `3mm` (`0.036`) beveled hex tile slabs across non-river land/building/forest/mountain tiles (only `river` drops `-0.068`, `road` rises `+0.012`), and all 3D terrain/building props MUST stay within `<= 0.72 * HEX_RADIUS` (`<= 0.4157`) ground footprint so outer `0.82 * R .. 0.91 * R` ZOC stamp rings, washi wafers, and `2.5mm` 3D path ribbons never clip into walls.
- Never invoke `image-generator` for CO portraits or human faces (`AGENTS.md`); do NOT create git commits unless explicitly requested by the user.
- Windows PowerShell command prefix: `$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"` using `npm.cmd` / `npx.cmd` (avoid `|` inside `--grep` strings on `npx.cmd`) and `; if ($LASTEXITCODE -eq 0) { ... }` (never `&&`).

## Review Focus

1. Node Vitest runs without `document.createElement('canvas')` — procedural paper bump/grain, wood desk, and contact-AO textures must use deterministic `THREE.DataTexture` so unit tests instantiate materials, boards, and models in Node without DOM crashes -> Pinned in Task 2 (`tests/render/cardstockMaterial.test.ts`) and Task 4 (`tests/render/hexBoardAndModels.test.ts`).
2. `GTAOPass` overrides scene materials with `MeshNormalMaterial`, which turns flat translucent decals (`ContactAoDecal`), washi wafers, ZOC stamp rings, and `GUN` rotor discs into opaque G-buffer quads casting dark rectangular AO halos unless hidden via `userData.skipGtao === true` during the GTAO pass -> Pinned in Task 2, Task 3, and Task 4 (`tests/render/macroPostPipeline.test.ts`, `tests/render/hexBoardAndModels.test.ts`).
3. `EffectComposer(renderer, customRT)` in Three.js `0.172` treats `customRT.width` as CSS width and multiplies by `pixelRatio` inside `addPass`, and WebGL contexts with `maxSamples === 0` throw if `samples: 4` is hard-coded -> Pinned in Task 3 (`computeSafeMsaaSamples` + CSS-sized initial `WebGLRenderTarget` followed by `composer.setPixelRatio` + `composer.setSize`, tested in `tests/render/macroPostPipeline.test.ts`).
4. Oversized 3D mountain/forest/building bases (`> 0.72 * HEX_RADIUS`) swallow outer hex ZOC dashed rings (`0.82 * R .. 0.91 * R`) and washi wafers -> Pinned in Task 5 (`tests/render/hexBoardAndModels.test.ts` ground-band vertex radius check).
5. Naive `transparent: true, depthWrite: false` on multi-part 3D cardstock buildings creates X-ray internal overlap seams during `52%` Peek -> Pinned in Task 2 (`createDualPassPeekClone` with `colorWrite: false, depthWrite: true` pre-pass + `THREE.EqualDepth` color pass + `castShadow: false`, tested in `tests/render/cardstockMaterial.test.ts`).

---

## File Structure

| Layer | Action | File | Responsibility |
| :--- | :--- | :--- | :--- |
| Palette | Modify | `src/render/palette.ts` | Add `tileCrevice`, `riverDeep`, `windowShadow` tokens and `PAPER_RGBA.zocFill` / `zocStroke` |
| Hex geometry | Create | `src/render/hexGeometry.ts` | Pure Pointy-Top `Odd-R` / Axial math, `hexToWorld`, `worldToHex`, `HEX_DIR_ANGLES_RAD`, `sampleMildBookArchY` |
| Cardstock shader | Create | `src/render/CardstockMaterial.ts` | Deterministic `DataTexture` cotton grain, triplanar normal/roughness + distance-adaptive `#FBF7F0` paper-core crease shader, vertex crevice AO, `ContactAoDecal`, `createDualPassPeekClone` |
| Macro post-FX | Create | `src/render/MacroPostPipeline.ts` | `RoomEnvironment` IBL, capability-checked `HalfFloatType` MSAA target, skip-decal `GTAOPass`, `MACRO_TABLETOP_SHADER` (Tilt-Shift + `#3A2A1E` AO tint + vignette), `OutputPass` |
| Hex board | Create | `src/render/HexBoardMeshBuilder.ts` | Ash desk, `±0.055` mild-arch book + stacked page edges + stationery clips, `3mm` beveled Pointy-Top hex slabs, sunken `-0.068` rivers, 6-way kraft roads, rotated 3D bridges, washi wafers, `#B8342A` ZOC rings, `2.5mm` 3D path ribbon |
| 3D models | Create | `src/render/CardstockModels.ts` | Stage A 11 hero models (`mountain_a/b`, `forest_a/b`, `factory`, `hq`, `com_tower`, `LT`, `LEV`, `WLK`, `INF`, `HOW`, `FLK`, `GUN`) with `<= 0.72 * HEX_RADIUS` ground guard and dual `hullPivot`/`turretPivot` |
| Showcase & loop | Modify | `src/render/CardstockDioramaBuilder.ts`, `src/render/SceneRenderer.ts`, `src/ui/App.tsx` | Assemble `11×8` Stage A hex diorama, wire `MacroPostPipeline` + `?zoom` / `?panx` / `?panz` / `?macro=0`, expose `[微距镜头]` toggle |
| Verification | Create / Modify | `tests/render/hexGeometry.test.ts`, `tests/render/cardstockMaterial.test.ts`, `tests/render/macroPostPipeline.test.ts`, `tests/render/hexBoardAndModels.test.ts`, `tests/e2e/visual.spec.ts` | Node unit suites for all Stage A modules + Playwright `1×`, `39°`, and `3×` Gate G2 macro close-up screenshots |

---

### Task 1: Pointy-Top Hex World Geometry, Mild Book Arch & Tactile Palette Tokens

**Files:**
- Modify: `src/render/palette.ts:47-85`
- Create: `src/render/hexGeometry.ts`
- Test: `tests/render/hexGeometry.test.ts`

**Interfaces:**
- Consumes: `PAPER_PALETTE` (`src/render/palette.ts`)
- Produces (`src/render/hexGeometry.ts`):
  - `HEX_COL_SPACING = 1.0`, `HEX_RADIUS = 1 / Math.sqrt(3)`, `HEX_ROW_SPACING = Math.sqrt(3) / 2`
  - `HEX_SLAB_HEIGHT = 0.036`, `HEX_RIVER_DROP = -0.068`, `HEX_ROAD_RISE = 0.012`, `HEX_PROP_MAX_RADIUS = 0.72 * HEX_RADIUS`
  - `HEX_DIR_ANGLES_RAD: readonly [number, number, number, number, number, number]` (`atan2(dx, dz)` for `[E, NE, NW, W, SW, SE]`)
  - `hexOffsetToAxial(gx: number, gy: number): { readonly q: number; readonly r: number }`
  - `hexAxialToOffset(q: number, r: number): { readonly x: number; readonly y: number }`
  - `hexGridDistance(ax: number, ay: number, bx: number, by: number): number`
  - `getHexNeighborCoords(gx: number, gy: number, cols: number, rows: number): Array<{ readonly x: number; readonly y: number; readonly dir: 0 | 1 | 2 | 3 | 4 | 5 }>`
  - `getBoardWorldBounds(cols: number, rows: number): { readonly width: number; readonly depth: number; readonly xOffset: number; readonly zOffset: number }`
  - `hexToWorld(gx: number, gy: number, cols: number, rows: number): { readonly wx: number; readonly wz: number }`
  - `worldToHex(wx: number, wz: number, cols: number, rows: number): { readonly x: number; readonly y: number } | null`
  - `getPointyHexVertices2D(radius: number): ReadonlyArray<readonly [number, number]>`
  - `sampleMildBookArchY(wx: number, spreadHalfWidth: number): number`

- [ ] **Step 1: Write the failing test in `tests/render/hexGeometry.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import {
  HEX_COL_SPACING,
  HEX_DIR_ANGLES_RAD,
  HEX_PROP_MAX_RADIUS,
  HEX_RADIUS,
  HEX_RIVER_DROP,
  HEX_ROAD_RISE,
  HEX_ROW_SPACING,
  HEX_SLAB_HEIGHT,
  getBoardWorldBounds,
  getHexNeighborCoords,
  getPointyHexVertices2D,
  hexAxialToOffset,
  hexGridDistance,
  hexOffsetToAxial,
  hexToWorld,
  sampleMildBookArchY,
  worldToHex
} from '../../src/render/hexGeometry';
import { PAPER_PALETTE, PAPER_RGBA } from '../../src/render/palette';

describe('hexGeometry', () => {
  it('exposes exact Pointy-Top metrics, palette crevice/ZOC tokens, and 6 neighbor angles', () => {
    expect(HEX_COL_SPACING).toBe(1);
    expect(HEX_RADIUS).toBeCloseTo(1 / Math.sqrt(3), 6);
    expect(HEX_ROW_SPACING).toBeCloseTo(Math.sqrt(3) / 2, 6);
    expect(HEX_SLAB_HEIGHT).toBe(0.036);
    expect(HEX_RIVER_DROP).toBe(-0.068);
    expect(HEX_ROAD_RISE).toBe(0.012);
    expect(HEX_PROP_MAX_RADIUS).toBeCloseTo(0.72 * HEX_RADIUS, 6);
    expect(HEX_DIR_ANGLES_RAD).toHaveLength(6);
    expect(PAPER_PALETTE.tileCrevice).toBe('#4A3728');
    expect(PAPER_RGBA.zocStroke).toContain('184, 52, 42');
  });

  it('round-trips every cell of an 11x8 Odd-R board between hexToWorld and worldToHex including jittered edges', () => {
    const cols = 11;
    const rows = 8;
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const { wx, wz } = hexToWorld(gx, gy, cols, rows);
        expect(worldToHex(wx, wz, cols, rows)).toEqual({ x: gx, y: gy });
        expect(worldToHex(wx + 0.18, wz - 0.14, cols, rows)).toEqual({ x: gx, y: gy });
      }
    }
    expect(worldToHex(-99, -99, cols, rows)).toBeNull();
    const oddZero = hexToWorld(0, 1, cols, rows);
    const evenZero = hexToWorld(0, 0, cols, rows);
    expect(oddZero.wx - evenZero.wx).toBeCloseTo(0.5, 6);
    expect(oddZero.wz - evenZero.wz).toBeCloseTo(HEX_ROW_SPACING, 6);
  });

  it('computes Odd-R axial conversions, symmetric distance, and bounded mild book arch in [-0.055, +0.045]', () => {
    expect(hexOffsetToAxial(2, 1)).toEqual({ q: 2, r: 1 });
    expect(hexAxialToOffset(2, 1)).toEqual({ x: 2, y: 1 });
    expect(hexGridDistance(2, 0, 2, 1)).toBe(1);
    expect(hexGridDistance(3, 0, 2, 1)).toBe(1);
    expect(hexGridDistance(1, 0, 2, 1)).toBe(2);
    expect(getHexNeighborCoords(2, 1, 6, 4).map((n) => [n.x, n.y])).toEqual([
      [3, 1],
      [3, 0],
      [2, 0],
      [1, 1],
      [2, 2],
      [3, 2]
    ]);
    const bounds = getBoardWorldBounds(11, 8);
    expect(bounds.width).toBeCloseTo(11.5, 5);
    const verts = getPointyHexVertices2D(HEX_RADIUS);
    expect(verts[0]![0]).toBeCloseTo(0, 6);
    expect(Math.abs(verts[0]![1])).toBeCloseTo(HEX_RADIUS, 6);

    for (let x = -6; x <= 6; x += 0.5) {
      const y = sampleMildBookArchY(x, 6);
      expect(y).toBeGreaterThanOrEqual(-0.0551);
      expect(y).toBeLessThanOrEqual(0.0451);
    }
    expect(sampleMildBookArchY(0, 6)).toBeCloseTo(-0.055, 3);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"
npx.cmd vitest run tests/render/hexGeometry.test.ts
```
Expected: FAIL (`Cannot find module '../../src/render/hexGeometry'`).

- [ ] **Step 3: Add tokens to `src/render/palette.ts` and implement `src/render/hexGeometry.ts`**

Add `tileCrevice: '#4A3728'`, `riverDeep: '#A9CECC'`, `windowShadow: '#2E221B'` to `PAPER_PALETTE`, and `zocFill: hexToRgba(PAPER_PALETTE.stampRed, 0.14)`, `zocStroke: hexToRgba(PAPER_PALETTE.stampRed, 0.86)` to `PAPER_RGBA` in `src/render/palette.ts`.
Implement `src/render/hexGeometry.ts` using:
- `xOffset = (cols - 1) * 0.5 + (rows > 1 ? 0.25 : 0)`, `zOffset = (rows - 1) * 0.5 * HEX_ROW_SPACING`, `wx = gx + ((gy & 1) !== 0 ? 0.5 : 0) - xOffset`, `wz = gy * HEX_ROW_SPACING - zOffset`.
- `worldToHex`: `uz = wz + zOffset`, `ux = wx + xOffset`, `fr = uz / HEX_ROW_SPACING`, `fq = ux - 0.5 * fr`, standard Cube Rounding `(fq, -fq - fr, fr)` -> `hexAxialToOffset(rq, rr)` -> bounds check.
- `HEX_DIR_ANGLES_RAD`: exact `Math.atan2(dx, dz)` for `[E, NE, NW, W, SW, SE]` relative to centered world axes (`[+1, 0]`, `[+0.5, -HEX_ROW_SPACING]`, `[-0.5, -HEX_ROW_SPACING]`, `[-1, 0]`, `[-0.5, +HEX_ROW_SPACING]`, `[+0.5, +HEX_ROW_SPACING]`).
- `sampleMildBookArchY(wx, spreadHalfWidth)`: `-0.055 * Math.exp(-u * 13.5) + 0.045 * Math.sin(u * Math.PI * 0.94)` where `u = Math.min(1, Math.abs(wx) / Math.max(0.001, spreadHalfWidth))`.

- [ ] **Step 4: Run test to verify it passes**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"
npx.cmd vitest run tests/render/hexGeometry.test.ts
```
Expected: PASS (`3 passed`).

---

### Task 2: Triplanar Cotton-Paper Shader, Distance-Adaptive Paper-Core Edge, Vertex Crevice AO & X-Ray-Free Peek (`CardstockMaterial.ts`)

**Files:**
- Create: `src/render/CardstockMaterial.ts`
- Test: `tests/render/cardstockMaterial.test.ts`

**Interfaces:**
- Consumes: `hashTile` (`src/render/BoardPaperComposer.ts`), `PAPER_PALETTE` / `PAPER_RGBA` (`src/render/palette.ts`)
- Produces (`src/render/CardstockMaterial.ts`):
  - `export interface CardstockDisposableBucket { readonly geometries: THREE.BufferGeometry[]; readonly materials: THREE.Material[]; readonly textures: THREE.Texture[] }`
  - `createCoarsePaperGrainTexture(bucket: CardstockDisposableBucket, size?: number): THREE.DataTexture`
  - `applyVertexCreviceAO<T extends THREE.BufferGeometry>(geo: T, opts?: { readonly bottomY?: number; readonly topY?: number; readonly minAo?: number; readonly concaveBias?: number }): T`
  - `export class CardstockMaterialLibrary`:
    - `constructor(bucket: CardstockDisposableBucket)`
    - `paper(colorHex: string, opts?: { readonly flat?: boolean; readonly roughness?: number; readonly side?: THREE.Side; readonly edgeStrength?: number; readonly grainScale?: number; readonly metalness?: number }): THREE.MeshStandardMaterial`
    - `metalWire(): THREE.MeshStandardMaterial`
    - `createContactAoDecal(radiusX: number, radiusZ: number, opacity?: number): THREE.Mesh` (marks `userData.skipGtao = true`)
    - `updateCameraPos(worldPos: THREE.Vector3): void`
  - `createDualPassPeekClone(sourceGroup: THREE.Group, bucket: CardstockDisposableBucket, opacity?: number): THREE.Group` (depth pre-pass `colorWrite: false, depthWrite: true` + color pass `THREE.EqualDepth, transparent: true, opacity`, `castShadow = false`, `userData.skipGtao = true`)

- [ ] **Step 1: Write the failing test in `tests/render/cardstockMaterial.test.ts`**

```ts
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CardstockMaterialLibrary,
  applyVertexCreviceAO,
  createCoarsePaperGrainTexture,
  createDualPassPeekClone,
  type CardstockDisposableBucket
} from '../../src/render/CardstockMaterial';
import { PAPER_PALETTE } from '../../src/render/palette';

function makeBucket(): CardstockDisposableBucket {
  return { geometries: [], materials: [], textures: [] };
}

describe('CardstockMaterial', () => {
  it('generates deterministic zero-DOM coarse cotton grain DataTexture', () => {
    const b1 = makeBucket();
    const b2 = makeBucket();
    const t1 = createCoarsePaperGrainTexture(b1, 64);
    const t2 = createCoarsePaperGrainTexture(b2, 64);

    expect(t1).toBeInstanceOf(THREE.DataTexture);
    expect(t1.wrapS).toBe(THREE.RepeatWrapping);
    expect(t1.wrapT).toBe(THREE.RepeatWrapping);
    expect(Array.from(t1.image.data as Uint8Array)).toEqual(Array.from(t2.image.data as Uint8Array));
    expect(b1.textures).toContain(t1);
  });

  it('bakes warm espresso #3A2A1E crevice AO vertex colors (never pure black) and caches shader materials', () => {
    const bucket = makeBucket();
    const lib = new CardstockMaterialLibrary(bucket);
    const matA = lib.paper(PAPER_PALETTE.cream);
    const matB = lib.paper(PAPER_PALETTE.cream);
    expect(matA).toBe(matB);
    expect(matA.vertexColors).toBe(true);
    expect(typeof matA.onBeforeCompile).toBe('function');

    const box = new THREE.BoxGeometry(1, 1, 1);
    box.translate(0, 0.5, 0);
    applyVertexCreviceAO(box, { bottomY: 0, topY: 1, minAo: 0.76 });
    const colorAttr = box.getAttribute('color');
    const posAttr = box.getAttribute('position');
    expect(colorAttr).toBeDefined();

    let minBottomR = 1;
    let minBottomB = 1;
    let maxTopR = 0;
    for (let i = 0; i < posAttr.count; i++) {
      const y = posAttr.getY(i);
      const r = colorAttr.getX(i);
      const b = colorAttr.getZ(i);
      if (y < 0.05) {
        minBottomR = Math.min(minBottomR, r);
        minBottomB = Math.min(minBottomB, b);
      } else if (y > 0.95) {
        maxTopR = Math.max(maxTopR, r);
      }
    }
    expect(minBottomR).toBeGreaterThanOrEqual(0.75);
    expect(minBottomR).toBeLessThan(maxTopR);
    // Warm espresso bias shifts blue channel darker than red channel
    expect(minBottomB).toBeLessThan(minBottomR);

    lib.updateCameraPos(new THREE.Vector3(0, 12, 10));
    const decal = lib.createContactAoDecal(0.32, 0.24, 0.85);
    expect(decal.userData.skipGtao).toBe(true);
    expect((decal.material as THREE.MeshBasicMaterial).polygonOffset).toBe(true);
  });

  it('creates an X-ray-free two-pass EqualDepth peek clone with castShadow disabled', () => {
    const bucket = makeBucket();
    const lib = new CardstockMaterialLibrary(bucket);
    const src = new THREE.Group();
    const part1 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.6, 0.4), lib.paper(PAPER_PALETTE.factions.crimson[1]));
    const part2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), lib.paper(PAPER_PALETTE.kraft));
    part1.castShadow = true;
    part2.castShadow = true;
    src.add(part1, part2);

    const peek = createDualPassPeekClone(src, bucket, 0.52);
    const meshes: THREE.Mesh[] = [];
    peek.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh);
    });
    expect(meshes).toHaveLength(4);
    const depthPre = meshes.filter((m) => (m.material as THREE.Material).colorWrite === false);
    const colorPass = meshes.filter((m) => (m.material as THREE.Material).depthFunc === THREE.EqualDepth);
    expect(depthPre).toHaveLength(2);
    expect(colorPass).toHaveLength(2);
    expect(meshes.every((m) => m.castShadow === false && m.userData.skipGtao === true)).toBe(true);
    expect((colorPass[0]!.material as THREE.Material).opacity).toBeCloseTo(0.52, 4);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"
npx.cmd vitest run tests/render/cardstockMaterial.test.ts
```
Expected: FAIL (`Cannot find module '../../src/render/CardstockMaterial'`).

- [ ] **Step 3: Implement `src/render/CardstockMaterial.ts`**

Key details:
- `createCoarsePaperGrainTexture`: `size = 128`, deterministic `hashTile(x, y, 71)` high-frequency cotton speckles (`RGBA`: R/G derivable height, B roughness grain, A fiber ridge), `THREE.RGBAFormat`, `RepeatWrapping`, `LinearMipmapLinearFilter`.
- `applyVertexCreviceAO`: iterates vertices (`[bottomY..topY]`), computes smooth vertical AO factor blended with `#3A2A1E` (`[0.227, 0.165, 0.118]` ratio -> warm brown shadow bias so B attenuates ~1.18x more than R, staying well above zero and peaking at `1.0` at tops). Ensure all meshes sharing vertex-color-enabled `lib.paper(...)` materials also receive default white `color` if not explicitly passed through `applyVertexCreviceAO` or clamp safely. (In `CardstockModels.ts` and `HexBoardMeshBuilder.ts`, run `applyVertexCreviceAO` on every built geometry so `vertexColors: true` is always satisfied cleanly.)
- `CardstockMaterialLibrary.paper`: `MeshStandardMaterial` with `vertexColors: true`, `metalness: opts?.metalness ?? 0.0`, `roughness: opts?.roughness ?? 0.93`, `envMapIntensity: 0.72`, `customProgramCacheKey` including edge/grain params, and `onBeforeCompile` injecting:
  - Varying `vCardWorldPos` and `vCardWorldNormal` in vertex shader (`worldPosition` + transformed normal via `modelMatrix`);
  - Shared `uCardCameraPos`, `uCardGrainTex`, `uCardCoreColor` (`new THREE.Color(PAPER_PALETTE.ivory)`), `uCardEdgeStrength`, `uCardGrainScale`;
  - Fragment world-space triplanar sampling across `XZ / XY / YZ` weighted by `pow(abs(normalize(vCardWorldNormal)), 4.0)` using `dFdx`/`dFdy` perturbation of `normal` (`bumpIntensity ~ 0.08`) and `roughnessFactor` (`±0.055`);
  - Distance-adaptive paper-core highlight using `length(fwidth(vCardWorldNormal))` + grazing/fold factor attenuated by `1.0 - smoothstep(4.0, 14.0, distance(uCardCameraPos, vCardWorldPos))` so `#FBF7F0` is crisp at `2×/3×` and gentle at `1×`.
- `createContactAoDecal`: `64×64` `DataTexture` radial double-tier gradient using `#3A2A1E` RGBA weights, `MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })`, `userData.skipGtao = true`.
- `createDualPassPeekClone`: clones hierarchy of `sourceGroup`, creating for each mesh a depth pre-pass (`colorWrite: false, depthWrite: true, renderOrder: baseOrder + 10`) and an `EqualDepth` color pass (`depthFunc: THREE.EqualDepth, depthWrite: false, transparent: true, opacity, renderOrder: baseOrder + 11`), all with `castShadow = false` and `userData.skipGtao = true`.

- [ ] **Step 4: Run test to verify it passes**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"
npx.cmd vitest run tests/render/cardstockMaterial.test.ts
```
Expected: PASS (`3 passed`).

---

### Task 3: Studio Warm IBL, Skip-Decal GTAO & Macro Tilt-Shift Post-Processing (`MacroPostPipeline.ts`)

**Files:**
- Create: `src/render/MacroPostPipeline.ts`
- Test: `tests/render/macroPostPipeline.test.ts`

**Interfaces:**
- Consumes: `PAPER_PALETTE`, `PAPER_RGBA` (`src/render/palette.ts`)
- Produces (`src/render/MacroPostPipeline.ts`):
  - `computeSafeMsaaSamples(maxSamples: number, isNarrowViewport: boolean): number`
  - `computeTiltShiftBlurWeight(uvY: number, focusY?: number, focusHalfBand?: number): number`
  - `MACRO_TABLETOP_SHADER`: Three.js shader object with uniforms `{ tDiffuse, tGtao, resolution, focusY, focusHalfBand, maxBlurPx, vignetteStrength, aoTintColor, aoStrength, tiltShiftEnabled }`
  - `export class MacroPostPipeline`:
    - `constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, width: number, height: number, initialEnabled?: boolean)`
    - `setEnabled(enabled: boolean): void`
    - `isEnabled(): boolean`
    - `setSize(width: number, height: number, isNarrowViewport?: boolean): void`
    - `render(dt?: number): void`
    - `dispose(): void`

- [ ] **Step 1: Write the failing test in `tests/render/macroPostPipeline.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import {
  MACRO_TABLETOP_SHADER,
  computeSafeMsaaSamples,
  computeTiltShiftBlurWeight
} from '../../src/render/MacroPostPipeline';
import { PAPER_PALETTE } from '../../src/render/palette';

describe('MacroPostPipeline pure helpers & shader spec', () => {
  it('clamps MSAA samples safely for capability-0 and narrow viewports', () => {
    expect(computeSafeMsaaSamples(0, false)).toBe(0);
    expect(computeSafeMsaaSamples(8, false)).toBe(4);
    expect(computeSafeMsaaSamples(2, false)).toBe(2);
    expect(computeSafeMsaaSamples(4, true)).toBe(0);
  });

  it('keeps at least center [0.30..0.72] combat band at zero tilt-shift blur and blurs outer book/desk margins smoothly', () => {
    for (let y = 0.30; y <= 0.72; y += 0.04) {
      expect(computeTiltShiftBlurWeight(y, 0.51, 0.21)).toBe(0);
    }
    expect(computeTiltShiftBlurWeight(0.05, 0.51, 0.21)).toBeGreaterThan(0.5);
    expect(computeTiltShiftBlurWeight(0.96, 0.51, 0.21)).toBeGreaterThan(0.5);
    expect(computeTiltShiftBlurWeight(0.24, 0.51, 0.21)).toBeGreaterThan(0);
    expect(computeTiltShiftBlurWeight(0.24, 0.51, 0.21)).toBeLessThan(
      computeTiltShiftBlurWeight(0.05, 0.51, 0.21)
    );
  });

  it('configures warm espresso #3A2A1E AO tint and finite shader uniforms', () => {
    const tint = MACRO_TABLETOP_SHADER.uniforms.aoTintColor.value;
    const expected = parseInt(PAPER_PALETTE.ink.slice(1), 16);
    expect(tint.getHex()).toBe(expected);
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('tGtao');
    expect(MACRO_TABLETOP_SHADER.fragmentShader).toContain('focusHalfBand');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"
npx.cmd vitest run tests/render/macroPostPipeline.test.ts
```
Expected: FAIL (`Cannot find module '../../src/render/MacroPostPipeline'`).

- [ ] **Step 3: Implement `src/render/MacroPostPipeline.ts`**

Key details:
- `computeSafeMsaaSamples(maxSamples, isNarrowViewport)`: returns `isNarrowViewport || maxSamples <= 0 ? 0 : Math.min(4, maxSamples)`.
- `computeTiltShiftBlurWeight(uvY, focusY = 0.51, focusHalfBand = 0.21)`: matches the GLSL `smoothstep(focusHalfBand, focusHalfBand + 0.26, abs(uvY - focusY))` so `[0.30..0.72]` is `0.0`.
- `MACRO_TABLETOP_SHADER`: fragment shader samples `tDiffuse` and `tGtao`, multiplies warm `#3A2A1E`-tinted AO (`mix(aoTintColor, vec3(1.0), clamp(ao + 0.15, 0.0, 1.0))`), runs 9-tap soft circular disc Blur scaled by `tiltShiftEnabled * blurWeight * maxBlurPx / resolution`, applies subtle `12%` warm oak vignette (`aoTintColor` biased), and tiny high-freq paper film grain. Runs *before* `OutputPass` in linear HalfFloat space so `OutputPass` handles `ACESFilmicToneMapping` + `SRGBTransfer`.
- `MacroPostPipeline` constructor:
  - Generates `RoomEnvironment` PMREM via `THREE.PMREMGenerator` -> sets `scene.environment` and `scene.environmentIntensity = 0.62`, stores `pmremTarget` for cleanup on `dispose()`.
  - Checks `renderer.capabilities.isWebGL2 ? renderer.capabilities.maxSamples : 0` + narrow check (`width < 960`). Creates initial `WebGLRenderTarget(Math.max(1, width), Math.max(1, height), { samples, type: THREE.HalfFloatType })` (CSS units so `composer.setPixelRatio(renderer.getPixelRatio())` and `composer.setSize(width, height)` never double-scale), wraps `RenderPass(scene, camera)` -> `GtaoSkipDecalPass` (subclasses or wraps `GTAOPass`: sets `output = GTAOPass.OUTPUT.Off`, `needsSwap = false`, overrides `overrideVisibility` to also hide `obj.userData?.skipGtao === true` during the G-buffer pass, configures `radius: 0.26, distanceExponent: 1.8, thickness: 1.0, samples: 12, blendIntensity: 0` with `pdMaterial` smoothing) -> binds `gtaoPass.gtaoMap` to `macroPass.uniforms.tGtao.value` -> `ShaderPass(MACRO_TABLETOP_SHADER)` -> `OutputPass()`.
  - When `setEnabled(false)`, bypasses `GTAOPass` & Tilt-Shift via `this.renderer.render(this.scene, this.camera)` cleanly with zero GPU errors; when narrow `<960`, keeps Tilt-Shift disabled by default (`tiltShiftEnabled = 0`) while keeping clean AO/IBL.
  - `dispose()`: disposes `EffectComposer`, render targets, `gtaoPass.dispose()`, `gtaoPass.gtaoMaterial.dispose()`, `gtaoPass.blendMaterial.dispose()`, `macroPass.dispose()`, `outputPass.dispose()`, and `envRenderTarget.dispose()`.

- [ ] **Step 4: Run test to verify it passes**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"
npx.cmd vitest run tests/render/macroPostPipeline.test.ts
```
Expected: PASS (`3 passed`).

---

### Task 4: `3mm` Beveled Thick-Cardstock Pointy-Top Hex Board & Physical Board-Game Accessories (`HexBoardMeshBuilder.ts`)

**Files:**
- Create: `src/render/HexBoardMeshBuilder.ts`
- Test: `tests/render/hexBoardAndModels.test.ts` (Part 1: board, rivers, bridges, and accessories)

**Interfaces:**
- Consumes: `src/render/hexGeometry.ts`, `src/render/CardstockMaterial.ts`, `src/render/palette.ts`, `hashTile` (`src/render/BoardPaperComposer.ts`)
- Produces (`src/render/HexBoardMeshBuilder.ts`):
  - `export interface HexBoardTileInput { readonly gx: number; readonly gy: number; readonly terrain: TerrainId; readonly ownerFaction?: FactionId | 'neutral' | null }`
  - `export interface HexBoardOverlayInput { readonly reachableCoords: ReadonlyArray<Coord>; readonly attackableCoords: ReadonlyArray<Coord>; readonly zocCoords: ReadonlyArray<Coord>; readonly pathCoords: ReadonlyArray<Coord> }`
  - `export interface HexBoardBuildResult { readonly boardGroup: THREE.Group; readonly overlayGroup: THREE.Group; readonly riverSurfaceY: number }`
  - `buildBeveledHexTileGeometry(outerRadius?: number, height?: number): THREE.ExtrudeGeometry`
  - `buildHexPopUpBookBoard(opts: { readonly cols: number; readonly rows: number; readonly tiles: ReadonlyArray<HexBoardTileInput>; readonly overlay: HexBoardOverlayInput; readonly mats: CardstockMaterialLibrary; readonly bucket: CardstockDisposableBucket; readonly includeDeskProps?: boolean }): HexBoardBuildResult`

- [ ] **Step 1: Write the failing test in `tests/render/hexBoardAndModels.test.ts`**

```ts
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CardstockMaterialLibrary,
  type CardstockDisposableBucket
} from '../../src/render/CardstockMaterial';
import { HEX_RADIUS, HEX_RIVER_DROP, HEX_SLAB_HEIGHT, hexToWorld } from '../../src/render/hexGeometry';
import {
  buildBeveledHexTileGeometry,
  buildHexPopUpBookBoard
} from '../../src/render/HexBoardMeshBuilder';

function makeBucket(): CardstockDisposableBucket {
  return { geometries: [], materials: [], textures: [] };
}

describe('HexBoardMeshBuilder (Stage A)', () => {
  it('builds 3mm beveled Pointy-Top hex geometry and non-DOM hex pop-up book board with sunken rivers, bridges & tactile overlays', () => {
    const geo = buildBeveledHexTileGeometry();
    geo.computeBoundingBox();
    expect(geo.boundingBox!.max.y - geo.boundingBox!.min.y).toBeCloseTo(HEX_SLAB_HEIGHT + 0.018, 2);
    expect(geo.getAttribute('color')).toBeDefined();

    const bucket = makeBucket();
    const mats = new CardstockMaterialLibrary(bucket);
    const cols = 7;
    const rows = 4;
    const tiles = [];
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        tiles.push({
          gx,
          gy,
          terrain: (gx === 3 && gy !== 2 ? 'river' : gx === 3 && gy === 2 ? 'drawbridge' : gy === 2 ? 'road' : 'plain') as
            | 'river'
            | 'drawbridge'
            | 'road'
            | 'plain'
        });
      }
    }

    const res = buildHexPopUpBookBoard({
      cols,
      rows,
      tiles,
      overlay: {
        reachableCoords: [{ x: 1, y: 2 }, { x: 2, y: 2 }],
        attackableCoords: [{ x: 4, y: 2 }],
        zocCoords: [{ x: 4, y: 1 }, { x: 4, y: 2 }],
        pathCoords: [{ x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 2 }]
      },
      mats,
      bucket,
      includeDeskProps: true
    });

    expect(res.riverSurfaceY).toBeLessThan(0);
    expect(res.riverSurfaceY).toBeGreaterThanOrEqual(HEX_RIVER_DROP - 0.06);

    const tileMeshes: THREE.Mesh[] = [];
    const bridgeMeshes: THREE.Mesh[] = [];
    res.boardGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        if (o.userData.hexKind === 'tile') tileMeshes.push(o as THREE.Mesh);
        if (o.userData.hexKind === 'bridge') bridgeMeshes.push(o as THREE.Mesh);
      }
    });
    // 2 river hexes are sunken cutout slots (not top thick slabs) -> 28 - 2 = 26 slabs
    expect(tileMeshes.length).toBe(26);
    expect(bridgeMeshes.length).toBeGreaterThan(0);

    const zocMeshes: THREE.Mesh[] = [];
    const pathMeshes: THREE.Mesh[] = [];
    res.overlayGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        expect(o.userData.skipGtao).toBe(true);
        if (o.userData.overlayKind === 'zoc') zocMeshes.push(o as THREE.Mesh);
        if (o.userData.overlayKind === 'path') pathMeshes.push(o as THREE.Mesh);
      }
    });
    expect(zocMeshes.length).toBe(12); // 6 dashed stamp ticks * 2 ZOC hexes
    expect(pathMeshes.length).toBeGreaterThanOrEqual(2); // ribbon + arrowhead
    // Sanity check hex center stays within board radius
    const c = hexToWorld(2, 2, cols, rows);
    expect(Math.hypot(c.wx, c.wz)).toBeLessThan(HEX_RADIUS * 6);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"
npx.cmd vitest run tests/render/hexBoardAndModels.test.ts
```
Expected: FAIL (`Cannot find module '../../src/render/HexBoardMeshBuilder'`).

- [ ] **Step 3: Implement `src/render/HexBoardMeshBuilder.ts`**

Key details:
- Ash wood desk (`DataTexture` 256×256 deterministic warm studio grain, zero DOM), left/right hardcover kraft book plates, book spine barrel caps at front/back notches, 3-step stacked paper edges, mild book arch `sampleMildBookArchY`, and dark `#4A3728` (`PAPER_PALETTE.tileCrevice`) under-slab crevice plate with cutaway river void so `river` tiles drop down to `-0.068` (`#CBE4E2` sunken watercolor river bed + soft `#98C4C2` fold ripples) and catch real bank wall step shadows.
- `buildBeveledHexTileGeometry(outerRadius = 0.955 * HEX_RADIUS, height = HEX_SLAB_HEIGHT)`: Pointy-Top `THREE.Shape` using `getPointyHexVertices2D`, extruded along `depth: height`, `bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.014, bevelSegments: 2`, rotated to lie in `XZ` with base at `y = 0` and beveled top edge highlighting the ivory `#FBF7F0` paper core via `CardstockMaterial.ts` + `applyVertexCreviceAO`.
- `road` / `drawbridge` tiles get connected `+0.012` raised `#C9A87C` kraft road segments extending cleanly toward neighbor directions (`road`, `drawbridge`, `factory`, `hq`, `city`, `airport`) plus `#6B5444` centerline dashes; `drawbridge` spans a rotated 3D ivory arch bridge aligned across the crossing axis (`0°`, `+60°`, or `-60°`).
- Physical board-game accessories in `overlayGroup` (all tagged `userData.skipGtao = true`):
  - Height-conforming translucent washi hex wafers (`washiLime` / `washiReach` / `washiAttack`);
  - Cinnabar `#B8342A` dashed ZOC rubber-stamp inner hex rings: 6 crisp dashed ink bars drawn around the `0.84 * HEX_RADIUS` outer rim band so terrain/buildings in `<= 0.72 * HEX_RADIUS` never overlap them;
  - `2.5mm` (`0.028`) extruded `#E8C14A` (`washiPath`) 3D cardstock ribbon along `pathCoords` centers + extruded 3D triangular arrowhead on the final segment (`castShadow: true`).
- Include 3D stationery desk props around margins (kraft hang-tags with metallic paperclip loops, sawtooth grid washi strip, and blank cream Polaroid frame).

- [ ] **Step 4: Run test to verify it passes**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"
npx.cmd vitest run tests/render/hexBoardAndModels.test.ts
```
Expected: PASS (`1 passed`).

---

### Task 5: Refined Multi-Part 3D Cardstock Models (`CardstockModels.ts`), Showcase Integration & Gate G2 `1×`/`3×` Visual Verification

**Files:**
- Create: `src/render/CardstockModels.ts`
- Modify: `src/render/CardstockDioramaBuilder.ts`
- Modify: `src/render/SceneRenderer.ts`
- Modify: `src/ui/App.tsx`
- Modify: `tests/render/hexBoardAndModels.test.ts`
- Modify: `tests/e2e/visual.spec.ts`

**Interfaces:**
- Consumes: `src/render/hexGeometry.ts`, `src/render/CardstockMaterial.ts`, `src/render/HexBoardMeshBuilder.ts`, `src/render/MacroPostPipeline.ts`, `src/render/palette.ts`
- Produces (`src/render/CardstockModels.ts`):
  - `export type StageATerrainModelKind = 'mountain_a' | 'mountain_b' | 'forest_a' | 'forest_b' | 'factory' | 'hq' | 'com_tower'`
  - `export type StageAUnitModelKind = 'LT' | 'LEV' | 'WLK' | 'INF' | 'HOW' | 'FLK' | 'GUN'`
  - `export interface BuiltCardstockTerrain { readonly root: THREE.Group; readonly contactDecal: THREE.Mesh; readonly animatedParts: readonly THREE.Group[] }`
  - `export interface BuiltCardstockUnit { readonly root: THREE.Group; readonly hullPivot: THREE.Group; readonly turretPivot: THREE.Group | null; readonly contactDecal: THREE.Mesh; readonly animatedParts: readonly THREE.Group[] }`
  - `buildCardstockTerrainProp(kind: StageATerrainModelKind, faction: FactionId | 'neutral', mats: CardstockMaterialLibrary, bucket: CardstockDisposableBucket): BuiltCardstockTerrain`
  - `buildCardstockUnitModel(kind: StageAUnitModelKind, faction: FactionId, mats: CardstockMaterialLibrary, bucket: CardstockDisposableBucket, countOverride?: 1 | 2 | 3): BuiltCardstockUnit`

- [ ] **Step 1: Extend `tests/render/hexBoardAndModels.test.ts` with failing tests for `CardstockModels.ts` & diorama builder**

```ts
import {
  buildCardstockTerrainProp,
  buildCardstockUnitModel,
  type StageATerrainModelKind,
  type StageAUnitModelKind
} from '../../src/render/CardstockModels';
import { buildCardstockDioramaShowcase } from '../../src/render/CardstockDioramaBuilder';

describe('CardstockModels & Stage A Hex Diorama', () => {
  it('keeps every terrain/building model ground footprint within <= 0.72 * HEX_RADIUS and creates separate hull/turret pivots', () => {
    const bucket = makeBucket();
    const mats = new CardstockMaterialLibrary(bucket);
    const terrains: StageATerrainModelKind[] = [
      'mountain_a',
      'mountain_b',
      'forest_a',
      'forest_b',
      'factory',
      'hq',
      'com_tower'
    ];
    for (const kind of terrains) {
      const built = buildCardstockTerrainProp(kind, 'crimson', mats, bucket);
      built.root.updateMatrixWorld(true);
      let maxGroundR = 0;
      built.root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || mesh === built.contactDecal) return;
        const pos = mesh.geometry.getAttribute('position');
        const v = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          if (v.y <= 0.16) {
            maxGroundR = Math.max(maxGroundR, Math.hypot(v.x, v.z));
          }
        }
      });
      expect(maxGroundR).toBeLessThanOrEqual(0.72 * HEX_RADIUS + 0.015);
    }

    const turreted: StageAUnitModelKind[] = ['LT', 'LEV', 'HOW', 'FLK'];
    for (const kind of turreted) {
      const unit = buildCardstockUnitModel(kind, 'azure', mats, bucket);
      expect(unit.turretPivot).not.toBeNull();
      expect(unit.turretPivot).not.toBe(unit.hullPivot);
    }
    const inf = buildCardstockUnitModel('INF', 'crimson', mats, bucket, 3);
    expect(inf.turretPivot).toBeNull();
  });

  it('builds 11x8 Stage A Pointy-Top Hex Diorama with 0 DOM dependencies and animated parts', () => {
    const bucket = makeBucket();
    const stageGroup = new THREE.Group();
    const terrainGroup = new THREE.Group();
    const overlayGroup = new THREE.Group();
    const unitsGroup = new THREE.Group();
    const mats = new CardstockMaterialLibrary(bucket);

    const res = buildCardstockDioramaShowcase(
      stageGroup,
      terrainGroup,
      overlayGroup,
      unitsGroup,
      mats,
      bucket
    );
    expect(res.cols).toBe(11);
    expect(res.rows).toBe(8);
    expect(res.animatedItems.length).toBeGreaterThanOrEqual(4);
    expect(unitsGroup.children.length).toBeGreaterThanOrEqual(9);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"
npx.cmd vitest run tests/render/hexBoardAndModels.test.ts
```
Expected: FAIL (`Cannot find module '../../src/render/CardstockModels'`).

- [ ] **Step 3: Implement `CardstockModels.ts`, rewrite `CardstockDioramaBuilder.ts` for Stage A Hex Diorama, and wire `SceneRenderer.ts` + `App.tsx`**

Key details:
- `src/render/CardstockModels.ts`:
  - Helper `markShadow(mesh, cast = true, receive = true)` + `applyVertexCreviceAO` on every custom `ExtrudeGeometry` / `RoundedBoxGeometry` / faceted cone so vertices carry warm `#3A2A1E` crease darkening.
  - Terrain props (strictly constrained to `<= 0.72 * HEX_RADIUS` (`<= 0.4157`) radial envelope on `y <= 0.16`):
    - `mountain_a` / `mountain_b`: asymmetric 5-face origami peak pair with ivory zigzag snow-cap sleeve.
    - `forest_a` / `forest_b`: thin `#C9A87C` kraft base disc (`r = 0.34`) holding 3 staggered cross-slotted pine/round trees at different heights & rotations.
    - `factory`: scaled down cleanly into hex (`0.58 × 0.50` footprint) with extruded sawtooth roof, side annex, recessed dark `#2E221B` windows & door, twin rolled `#C9A87C` kraft stacks, and drifting 3D smoke puffs.
    - `hq` / `com_tower`: 3-tier stepped kraft tower (`0.56` base) with overhang eaves, recessed slit windows, and roof mast/antenna.
  - Stage A Units (`<= 0.78 * HEX_RADIUS` compact tabletop miniature silhouette, clean faction matte armor + `#C9A87C` kraft barrel/chassis details, `hullPivot` faces travel heading and optional `turretPivot` rotates independently):
    - `LT`: beveled lower hull + recessed dark-brown `#3B2E26` track sponsons with 3 embossed faction roadwheels per side + beveled turret (`turretPivot`) with rolled kraft main barrel & hatch.
    - `LEV`: heavy wide tracks + front sloped dozer blade + twin-barrel heavyweight `#C9A87C` kraft cannon turret (`turretPivot`).
    - `WLK`: faceted sloped cockpit + twin side gun pods + 4 articulated 3-segment reverse-joint paper legs & footpads (`hullPivot`).
    - `INF`: rounded pull-tab kraft base tray (`+0.08` pull tab) holding `countOverride` (`3`) thick beveled cardstock silhouette soldiers with rifle/bayonet cutouts (`hullPivot`).
    - `HOW`: tracked/wheeled SPG chassis + rear spade strut + open gun shield & elevated `38°` long kraft howitzer barrel (`turretPivot`).
    - `FLK`: compact AA tracked hull + twin elevated kraft AA barrels + folding circular radar dish (`turretPivot`).
    - `GUN`: elevated twin-rotor gunship (`y = +0.52`) over a tilted translucent rotor wash & soft shadow, slanted fuselage + twin stub missile wings + translucent top spun rotor disc (`userData.skipGtao = true`).
- `src/render/CardstockDioramaBuilder.ts`:
  - Uses `hexToWorld`, `HEX_DIR_ANGLES_RAD`, `buildHexPopUpBookBoard`, and `buildCardstockTerrainProp`/`buildCardstockUnitModel` to compose the `11×8` Pointy-Top Hex showcase: central sunken `river` (`x = 5`), `drawbridge` at `(5, 4)`, 6-way kraft road network connecting Crimson West bank & Azure East bank, flanking snow mountains & forests, Crimson `factory` at `(2, 2)`, Azure `hq` tower at `(8, 2)`, Crimson `LEV`, `LT` ×2, `WLK`, `INF` and Azure `LT`, `HOW`, `FLK`, `GUN`, `INF` posed along realistic `60°` hex headings with separated `turretPivot` aim, plus live washi reach/attack wafers, `#B8342A` dashed ZOC rings around front-line enemy ZOC units, and a 3-hex `2.5mm` 3D yellow cardstock path arrow.
- `src/render/SceneRenderer.ts`:
  - Integrates `CardstockMaterialLibrary` & `MacroPostPipeline` when `viewMode === 'diorama'`.
  - Updates `computeCameraDistance` to optionally accept real world `boardWidth`/`boardDepth` from `getBoardWorldBounds(cols, rows)` in `diorama` mode so the full `11×8` hex book frames snugly.
  - Supports `?zoom=1|2|3`, `?panx=N`, `?panz=N`, `?macro=0` query params when `initialMode === 'diorama'` so Playwright can shoot deterministic `3×` close-ups!
  - Adds `setMacroPostEnabled(enabled: boolean)` and `isMacroPostEnabled(): boolean`.
  - Renders via `macroPost.render(dt)` when active in `diorama` mode, falling back cleanly to `this.renderer.render(this.scene, this.camera)` in `match`/`catalog` or when macro post is disabled. Disposes `MacroPostPipeline` cleanly in `clearWorldAll()`/`dispose()`.
- `src/ui/App.tsx`:
  - Syncs initial `zoom` state from `renderer.getZoom()`, exposes `macroEnabled` state toggled by a crisp `[微距镜头]` button (`data-testid="macro-post-btn"`, `aria-label="切换微距景深"`) visible when `viewMode === 'diorama'`.

- [ ] **Step 4: Run unit tests to verify they pass**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"
npx.cmd vitest run tests/render/hexGeometry.test.ts tests/render/cardstockMaterial.test.ts tests/render/macroPostPipeline.test.ts tests/render/hexBoardAndModels.test.ts
```
Expected: All 4 render test suites PASS (`0` failed).

- [ ] **Step 5: Add Gate G2 `3×` Macro E2E Test in `tests/e2e/visual.spec.ts` and Run Full Gate G2 Verification Suite**

Add `desktop-1280x720-g2-hex-macro-3x` to `tests/e2e/visual.spec.ts`:
- Opens `/?view=diorama&zoom=3&panx=-1.6&panz=0.9`, waits >= 12 frames, saves `qa/screenshots/g2_hex_macro_3x_tanks.png`;
- Opens `/?view=diorama&zoom=3&panx=0.3&panz=0.3`, waits >= 12 frames, saves `qa/screenshots/g2_hex_macro_3x_river_bridge.png`;
- Toggles `[data-testid="macro-post-btn"]` off/on and verifies `0` `console.error` / `pageerror` and rich pixel diversity (`distinctColors >= 96`, `crimsonCount >= 40`).

Run full verification chain:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"
npm.cmd run typecheck; if ($LASTEXITCODE -eq 0) { npm.cmd test }; if ($LASTEXITCODE -eq 0) { npx.cmd playwright test --reporter=list }; if ($LASTEXITCODE -eq 0) { npm.cmd run build }
```
Expected: `typecheck` exit 0, all Vitest files pass, all Playwright tests (`11/11`+) pass with `0` `console.error`, `vite build` passes.
Then visually inspect `qa/screenshots/desktop-1280x720-diorama.png`, `qa/screenshots/g0_3d_spike_cam.png`, `qa/screenshots/g2_hex_macro_3x_tanks.png`, and `qa/screenshots/g2_hex_macro_3x_river_bridge.png` via `read_file`, fix any visual blemishes inline, and **STOP to present Gate G2 screenshots to the user for approval before Stage B**.

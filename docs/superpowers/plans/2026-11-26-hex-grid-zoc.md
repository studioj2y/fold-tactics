# 尖顶六角格（Pointy-Top ⬢）与纯兵种硬控制区（Hard ZOC）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate *IronStack* from 4-way Manhattan square tiles to an `Odd-R` Pointy-Top hexagonal grid with deterministic unit-class Hard Zone of Control (ZOC), honeycomb pop-up diorama rendering/picking, visual ZOC cues on the board and HUD, point-symmetric hex skirmish maps, and early-mission ZOC tutorial design in `docs/GDD.md`.

**Architecture:** Core grid storage keeps `Coord { x, y }` (`0 <= x < width`, `0 <= y < height`) with `Odd-R` parity (`y & 1` shifted `+0.5` East) mapped cleanly to Axial `(q, r)` in `src/core/pathfinding.ts` for exact 6-neighbor adjacency, `hexDistance`, and ZOC-aware Dijkstra expansion (`startIdx` always expands; entering enemy ZOC at `steps >= 1` records stop without re-pushing). A new pure helper module `src/render/hexGeometry.ts` provides a 1:1 `HEX_COL_SPACING = 1.0` world mapping (`HEX_RADIUS = 1 / Math.sqrt(3)`, `HEX_ROW_SPACING = Math.sqrt(3) / 2`) shared by `BoardPaperComposer.ts`, `PaperPicking.ts`, `PaperFxPool.ts`, `SceneRenderer.ts`, and `App.tsx`, allowing 100% reuse of all 162 existing `PAPER_MANIFEST` PNG cutouts.

**Tech Stack:** TypeScript, Three.js 0.172, Preact, Vite, Vitest, Playwright, tsx

**Spec:** [docs/superpowers/specs/2026-11-26-hex-grid-zoc-design.md](../specs/2026-11-26-hex-grid-zoc-design.md)

## Global Constraints

- `src/core/` and `src/ai/` MUST contain zero DOM, Browser, Three.js, `Math.random()`, or `Date.now()` imports.
- All render and canvas colors MUST reference `src/render/palette.ts` (`PAPER_PALETTE` / `PAPER_RGBA`); never introduce pure `#000000` or cool gray shadows.
- Never invoke `image-generator` for CO portraits or human faces; reuse all 162 existing `public/assets/paper/` standee cutouts at 1:1 scale.
- Maintain a single Pointy-Top hex grid model across core, audit, render, and UI — never keep parallel square-vs-hex runtime branches (`manhattan` and `CARDINAL_DIRS` are replaced, not toggled).
- Pure unit-class Hard ZOC (`UnitDef.exertsZoc: boolean`): zero HP thresholds; friendly units standing on an enemy ZOC hex do NOT cancel enemy ZOC on that hex.
- Non-goals strictly out of scope: general tactical AI (`src/ai/index.ts`), campaign scripting engine, runtime Fog of War system (`fogEnabled` stays `false`), CO power execution, and `12×12` base damage value changes.
- Windows PowerShell command prefix: `$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"` using `npm.cmd` / `npx.cmd` and `; if ($LASTEXITCODE -eq 0) { ... }` (never `&&`). Omit `git commit` steps unless explicitly requested by the user.

## Review Focus

1. Friendly unit occupying an enemy ZOC hex must NOT cancel enemy ZOC on that hex (`computeEnemyZocKeys` keeps it in `enemyZocSet`; an allied unit may enter only to `join`/`load` and stops immediately without passing through) -> Pinned in Task 1 (`tests/core/pathfinding.test.ts`).
2. Forged `applyCommand` move path passing *through* an enemy ZOC hex on an intermediate index `1 <= i < path.length - 1` must throw in `validateAndComputeMove`, even when the final destination is reachable via another detour -> Pinned in Task 1 (`tests/core/engine.test.ts`).
3. Active CO `celine` (`primaryCo === 'celine'`) exempts ONLY `HOVER` (`HOV`) and `AIR` (`GUN`) units from enemy ZOC, whereas `TREAD`/`WHEEL`/`INF` owned by Celine still stop upon entering enemy ZOC -> Pinned in Task 1 (`tests/core/pathfinding.test.ts`).
4. Diagonal (`NE+SW` / `NW+SE`) river-spanning fixed road bridges (`#`) must trigger `isBridgeOverRiverTile`, and any 3 mutually-adjacent river hexes forming a triangular intersection must fill their center gusset without leaving a cream hole -> Pinned in Task 2 & Task 3 (`tests/core/mapAudit.test.ts`, `tests/render/boardPaper.test.ts`).
5. Under `Odd-R`, tall terrain in EITHER south neighbor (`SW` or `SE` on `gy + 1`, parity-dependent) triggers 52% Cardstock Peek in `computePeekBuildingCoords`, and `pickPaperGrid` uses cube-rounded `worldToHex` on `y = 0` so odd rows (`+0.5` East shift) and back-row core footprints (`<= 0.34`) pick cleanly -> Pinned in Task 4 (`tests/render/paperPicking.test.ts`).

---

## File Structure

| Layer | Action | File | Responsibility |
| :--- | :--- | :--- | :--- |
| Core types | Modify | `src/core/types.ts` | Add `readonly exertsZoc: boolean` to `UnitDef` |
| Unit catalog | Modify | `src/data/units.ts` | Populate `exertsZoc` per unit class (`SCT, LT, HOV, WLK, LEV, FLK` = `true`; others `false`) |
| Core hex & ZOC | Modify | `src/core/pathfinding.ts` | Replace `manhattan`/`CARDINAL_DIRS` with `Odd-R`/Axial math, `hexDistance`, `getHexNeighbors`, ZOC helpers, and Hard-ZOC Dijkstra |
| Core engine | Modify | `src/core/engine.ts` | Use `hexDistance`, 6-neighbor `SUP`/`Drop`, and intermediate-step ZOC rejection in `validateAndComputeMove` |
| Map auditor | Modify | `tools/map-audit/auditMap.ts` | 6-way hex Dijkstra, 3-axis `OCCLUSION_WALL`, and `EVEN_HEIGHT_HEX_SYMMETRY` skirmish audit |
| Skirmish maps | Modify | `assets/maps/rivet_outpost.json`, `assets/maps/twin_crossings.json` | 180° point-symmetric Pointy-Top hex maps (`10×8` & `14×10`) passing 0 error / 0 warning |
| Hex geometry | Create | `src/render/hexGeometry.ts` | Pure Pointy-Top `hexToWorld`, `worldToHex` (cube round), `getBoardWorldBounds`, `getHexVertices2D` |
| Palette | Modify | `src/render/palette.ts` | Add `PAPER_RGBA.zocFill` and `PAPER_RGBA.zocStroke` (`#B8342A`) |
| Board composer | Modify | `src/render/BoardPaperComposer.ts` | Honeycomb hex tiles, 6-bit river/road masks, 3-hex river triangle fill, `#B8342A` dashed ZOC rings |
| Picking & peek | Modify | `src/render/PaperPicking.ts` | Cube-round hex ground pick, radial core protection, dual-south (`SW`/`SE`) `computePeekBuildingCoords` |
| Paper FX & 3D | Modify | `src/render/PaperFxPool.ts`, `src/render/SceneRenderer.ts` | World-coord migration via `hexGeometry.ts`, `zocCoords` overlay key, rotated hex bridge arches |
| HUD & UI | Modify | `src/ui/App.tsx`, `src/ui/MatchHud.tsx`, `src/style.css` | Tactical ZOC ring scoping (`unit_selected` / `idle`), hex yaw, `[控制区 ZOC]` / `[无控制区]` stamp chip |
| Docs & E2E | Modify | `docs/GDD.md`, `docs/ART_STYLE.md`, `AGENTS.md`, `.agents/skills/*/SKILL.md`, `tests/e2e/visual.spec.ts` | Hex rules + Prologue `0-1 ~ 0-3` tutorial blueprint, updated skills, E2E hex + ZOC screenshot verification |

---

### Task 1: Core Pointy-Top (`Odd-R` / Axial) Topology & Unit-Class Hard ZOC

**Files:**
- Modify: `src/core/types.ts:77-96`
- Modify: `src/data/units.ts:3-232`
- Modify: `src/core/pathfinding.ts:1-256`
- Modify: `src/core/engine.ts:6-15,187-208,348-353,563-664,944-1030`
- Test: `tests/core/pathfinding.test.ts`, `tests/core/engine.test.ts`, `tests/core/interaction.test.ts`

**Interfaces:**
- Consumes: `TERRAIN_DEFS` (`src/data/terrain.ts`), `getBaseDamage` (`src/data/damage.ts`)
- Produces (exported via `src/core/index.ts` re-export of `./pathfinding`):
  - `HEX_EVEN_DIRS: readonly Coord[]` and `HEX_ODD_DIRS: readonly Coord[]` in `[E, NE, NW, W, SW, SE]` (`0..5`) order
  - `offsetToAxial(c: Coord): { readonly q: number; readonly r: number }`
  - `axialToOffset(q: number, r: number): Coord`
  - `hexDistance(a: Coord, b: Coord): number`
  - `getHexNeighbors(c: Coord, width: number, height: number): Coord[]`
  - `unitExertsZoc(unit: Pick<UnitState, 'type' | 'isCoVehicle'>): boolean`
  - `doesUnitIgnoreZoc(state: GameState, unit: UnitState, ignoreZocOverride?: boolean): boolean`
  - `computeEnemyZocKeys(state: GameState, movingOwner: number): Set<string>`
  - `getReachableTiles(state: GameState, unitId: string, opts?: { readonly ignoreZocOverride?: boolean }): ReadonlyMap<string, ReachableTile>`

- [ ] **Step 1: Write failing tests in `tests/core/pathfinding.test.ts`, `tests/core/engine.test.ts`, and `tests/core/interaction.test.ts`**

Update existing tests in those 3 files where `manhattan` square expectations change under `Odd-R` (e.g., odd/even row neighbors), and add these ZOC & hex assertions in `tests/core/pathfinding.test.ts` and `tests/core/engine.test.ts`:

```ts
// tests/core/pathfinding.test.ts
it('converts Odd-R offset <-> axial coordinates and computes symmetric 6-way hexDistance', () => {
  expect(offsetToAxial({ x: 2, y: 1 })).toEqual({ q: 2, r: 1 });
  expect(axialToOffset(2, 1)).toEqual({ x: 2, y: 1 });
  // On Odd-R: (2,1) is SE of (2,0) and SW of (3,0), both at distance 1;
  // diagonal NW (1,0) from odd row (2,1) is distance 2.
  expect(hexDistance({ x: 2, y: 0 }, { x: 2, y: 1 })).toBe(1);
  expect(hexDistance({ x: 3, y: 0 }, { x: 2, y: 1 })).toBe(1);
  expect(hexDistance({ x: 1, y: 0 }, { x: 2, y: 1 })).toBe(2);
  expect(getHexNeighbors({ x: 2, y: 1 }, 6, 4)).toEqual([
    { x: 3, y: 1 },
    { x: 3, y: 0 },
    { x: 2, y: 0 },
    { x: 1, y: 1 },
    { x: 2, y: 2 },
    { x: 3, y: 2 }
  ]);
});

it('enforces unit-class Hard ZOC: INF/HOW/GUN exert none; LT stops entering ZOC without locking withdraw; friendly occupancy does not cancel ZOC', () => {
  // 7x4 plain map:
  // P0 LT at (0,1), P1 LT at (3,1) [exerts ZOC on (2,1),(3,0),(2,0),(4,1),(2,2),(3,2)]
  // P0 INF standing at (2,1) inside P1 ZOC does NOT cancel ZOC for P0 SCT at (1,1).
  // P1 INF at (5,1) & HOW at (5,3) exert ZERO ZOC.
  const map = makeCustomMap(
    ['. . . . . . .', '. . . . . . .', '. . . . . . .', 'H . . . . . h'],
    [
      { type: 'SCT', owner: 0, pos: [1, 1], hp: 100 },
      { type: 'INF', owner: 0, pos: [2, 1], hp: 100 }, // damaged friendly? test both empty (2,0) & occupied (2,1)
      { type: 'LT', owner: 1, pos: [3, 1], hp: 30 }, // low HP still exerts ZOC!
      { type: 'INF', owner: 1, pos: [5, 1], hp: 100 }
    ]
  );
  const state = createInitialStateFromMap(map, 1);
  const sct = state.units.find((u) => u.type === 'SCT')!;
  const p0Inf = state.units.find((u) => u.type === 'INF' && u.owner === 0)!;

  expect(unitExertsZoc(p0Inf)).toBe(false);
  expect(unitExertsZoc(state.units.find((u) => u.type === 'LT')!)).toBe(true);

  const sctReach = getReachableTiles(state, sct.id);
  // Entering (2,0) stops SCT (reachable as endpoint, cannot continue east to (3,0) or (4,0))
  expect(sctReach.has(coordKey({ x: 2, y: 0 }))).toBe(true);
  expect(sctReach.has(coordKey({ x: 4, y: 0 }))).toBe(false);
  // Even with P0 INF at (2,1), enemy ZOC still locks passing through (2,1) into (3,2)
  expect(sctReach.has(coordKey({ x: 3, y: 2 }))).toBe(false);

  // Unit starting inside enemy ZOC (p0Inf at (2,1)) can freely withdraw West to (1,0) -> full 3 steps
  const infReach = getReachableTiles(state, p0Inf.id);
  expect(infReach.has(coordKey({ x: 0, y: 0 }))).toBe(true);
});

it('grants ZOC immunity to AIR units and to Celine HOVER/AIR only (not Celine TREAD)', () => {
  const map: MapSpec = {
    id: 'celine_zoc',
    name: 'Celine ZOC',
    mode: 'skirmish',
    size: [6, 3],
    rows: ['H . . . . .', '. . . . . .', '. . . . . h'],
    players: [
      { faction: 'azure', cos: ['celine'], funds: 0 },
      { faction: 'crimson', cos: ['blaze'], funds: 0 }
    ],
    units: [
      { type: 'HOV', owner: 0, pos: [0, 0], hp: 100 },
      { type: 'LT', owner: 0, pos: [0, 2], hp: 100 },
      { type: 'LT', owner: 1, pos: [2, 1], hp: 100 }
    ]
  };
  const state = createInitialStateFromMap(map, 1);
  const hovReach = getReachableTiles(state, state.units[0]!.id);
  const ltReach = getReachableTiles(state, state.units[1]!.id);
  // Celine HOV passes ZOC around (2,1) to reach (3,0); Celine LT is stopped at (1,2)
  expect(hovReach.has(coordKey({ x: 3, y: 0 }))).toBe(true);
  expect(ltReach.has(coordKey({ x: 2, y: 2 }))).toBe(true);
  expect(ltReach.has(coordKey({ x: 3, y: 2 }))).toBe(false);
});
```

```ts
// tests/core/engine.test.ts
it('rejects forged applyCommand path stepping through enemy ZOC on an intermediate hex', () => {
  const map = makeTestMap(
    ['H . . . .', '. . . . .', '. . . . h'],
    [
      { type: 'SCT', owner: 0, pos: [0, 0], hp: 100 },
      { type: 'LT', owner: 1, pos: [2, 1], hp: 100 } // exerts ZOC on (1,0), (2,0), (1,1)...
    ]
  );
  const state = createInitialStateFromMap(map, 1);
  expect(() =>
    applyCommand(state, {
      type: 'Wait',
      unitId: state.units[0]!.id,
      path: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }]
    })
  ).toThrow(/ZOC/i);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npx.cmd vitest run tests/core/pathfinding.test.ts tests/core/engine.test.ts
```
Expected: FAIL because `offsetToAxial`, `hexDistance`, `unitExertsZoc`, and Hard ZOC checks are not implemented yet.

- [ ] **Step 3: Add `exertsZoc` to `src/core/types.ts` and `src/data/units.ts`**

Add `readonly exertsZoc: boolean;` to `UnitDef` in `src/core/types.ts`, and populate it on all 12 entries in `src/data/units.ts`:
- `true`: `SCT`, `LT`, `HOV`, `WLK`, `LEV`, `FLK`
- `false`: `INF`, `EXO`, `SUP`, `HOW`, `KAT`, `GUN`

- [ ] **Step 4: Implement hex topology and Hard ZOC in `src/core/pathfinding.ts`**

Remove `CARDINAL_DIRS` and `manhattan` completely (replacing every callsite cleanly across `src/core/`). Export `HEX_EVEN_DIRS`, `HEX_ODD_DIRS`, `offsetToAxial`, `axialToOffset`, `hexDistance`, `getHexNeighbors`, `unitExertsZoc` (mapping `isCoVehicle` with `CO_VEHICLE_EXERTS_ZOC: Record<CoId, boolean>` where `celine`/`noah`/`hilda`/`cog` are `false` and the 7 direct ground COs are `true`, fallback to `UNIT_DEFS[unit.type].exertsZoc`), `doesUnitIgnoreZoc`, `computeEnemyZocKeys`, and update `getReachableTiles` + `getAttackableTargets` to use 6-way neighbors, `hexDistance`, and ZOC stop-on-entry:

```ts
// Inside getReachableTiles Dijkstra loop after enemy-occupancy & budget checks:
const nextIdx = next.y * state.width + next.x;
const oldCost = bestCost[nextIdx] ?? Infinity;
const oldSteps = bestSteps[nextIdx] ?? Infinity;
if (nextCost < oldCost || (nextCost === oldCost && nextSteps < oldSteps)) {
  bestCost[nextIdx] = nextCost;
  bestSteps[nextIdx] = nextSteps;
  prevIdx[nextIdx] = curIdx;
  if (ignoresZoc || !enemyZocSet.has(coordKey(next))) {
    queue.push(nextIdx);
  }
}
```

- [ ] **Step 5: Update `src/core/engine.ts` for 6-way hex distance, neighbor checks, and intermediate ZOC validation**

Replace `manhattan` / `CARDINAL_DIRS` imports with `hexDistance`, `getHexNeighbors`, `computeEnemyZocKeys`, `doesUnitIgnoreZoc`. In `validateAndComputeMove`, reject if `!inBounds(state, cur) || hexDistance(prev, cur) !== 1`, and for intermediate hexes (`i < path.length - 1`), reject if `!ignoresZoc && enemyZocSet.has(coordKey(cur))` with an explicit error containing `'ZOC'`. Note `getAvailableUnitActions` `Drop` loop and `runTurnStartSettlement` `SUP` loop now use `getHexNeighbors` / `hexDistance === 1`. Also add a test in `tests/core/engine.test.ts` verifying `SUP` supplies an ally positioned at `NE` (`hexDistance === 1`) and `Drop` offers 6 hex neighbors.

- [ ] **Step 6: Run full core + UI interaction Vitest suite**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npx.cmd vitest run tests/core/pathfinding.test.ts tests/core/engine.test.ts tests/core/interaction.test.ts tests/core/combat.test.ts tests/core/determinism.test.ts
```
Expected: All core Vitest suites PASS.

---

### Task 2: Hex Map Auditor & Point-Symmetric Skirmish Maps (`10×8` & `14×10`)

**Files:**
- Modify: `tools/map-audit/auditMap.ts:1-529`
- Modify: `assets/maps/rivet_outpost.json` (`10×8`)
- Modify: `assets/maps/twin_crossings.json` (`14×10`)
- Test: `tests/core/mapAudit.test.ts`

**Interfaces:**
- Consumes: `getHexNeighbors`, `hexDistance`, `offsetToAxial`, `parseAsciiTerrain` (`src/core`)
- Produces: Updated `AuditCode` union adding `'EVEN_HEIGHT_HEX_SYMMETRY'` and hex-accurate `auditMap(spec: MapSpec): AuditReport`

- [ ] **Step 1: Update `tests/core/mapAudit.test.ts` with failing hex-audit tests**

Update `TWIN_CROSSINGS_ROWS` to the new `14×10` spec (after finalizing its layout in Step 4), add a test asserting an odd-height (`size: [10, 5]`) skirmish map triggers `'EVEN_HEIGHT_HEX_SYMMETRY'` warning, add a diagonal `>= 4` hex mountain wall occlusion test (`OCCLUSION_WALL`), and assert `BUILTIN_MAPS` (`twin_crossings` `14×10`, `rivet_outpost` `10×8`) pass with `0 errors, 0 warnings`.

- [ ] **Step 2: Run `tests/core/mapAudit.test.ts` to verify RED failure**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npx.cmd vitest run tests/core/mapAudit.test.ts
```
Expected: FAIL before `auditMap.ts` and the map JSONs are updated.

- [ ] **Step 3: Refactor `tools/map-audit/auditMap.ts` for `Odd-R` hex graphs**

Replace `CARDINAL_DIRS` in `runDijkstra` and `isChokeCandidate` with `getHexNeighbors({ x, y }, width, height)`. Replace center-neutral-factory distance check with `hexDistance({ x, y }, { x: Math.floor(width / 2), y: Math.floor(height / 2) }) <= 2`. Update `maxHighTerrainRun` to scan all 3 Pointy-Top hex axes: East-West (`q` axis along each row `r`), and the two `±60°` diagonals (`q = const` and `q + r = const` using `axialToOffset` inside bounds). Add `EVEN_HEIGHT_HEX_SYMMETRY` (`WARN`) when `mode === 'skirmish' && height % 2 !== 0`.

- [ ] **Step 4: Redesign `assets/maps/rivet_outpost.json` (`10×8`) and `assets/maps/twin_crossings.json` (`14×10`)**

Design both maps to satisfy exact 180° point symmetry `T(x, y) = (W - 1 - x, H - 1 - y)` under `Odd-R`, `0` errors & `0` warnings under `audit:map`, clear ZOC canyon/bridge tactical lanes, and E2E ergonomics:
- `rivet_outpost.json` (`10×8`): P0 starts with `LT` and `INF` near `(1,1)` owned `F` and open plain `NW/NE` north behind `F` for behind-building Playwright selection; twin bridges across central meandering river; neutral `@` cities & `R` com towers; `minFactoryTreadDist >= 12`; `hoverOrExoFlankExists = true`; `maxContiguousHighTerrain <= 3`.
- `twin_crossings.json` (`14×10`): two `=` East-West highways with `#` fixed bridges, twin neutral `&` factories off-center, `%` mud & `~` river HOVER/EXO flanks, `R` com towers, `units: []`, `funds: [0, 1000]`.

- [ ] **Step 5: Run `auditMap` tests and `npm.cmd run audit:map`**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npx.cmd vitest run tests/core/mapAudit.test.ts; if ($LASTEXITCODE -eq 0) { npm.cmd run audit:map }
```
Expected: `tests/core/mapAudit.test.ts` PASSES and `npm.cmd run audit:map` prints `PASS (0 errors, 0 warnings)` for both `rivet_outpost` and `twin_crossings`.

---

### Task 3: Shared Hex World Geometry, Honeycomb Board Composer & ZOC Red Dashed Rings

**Files:**
- Create: `src/render/hexGeometry.ts`
- Modify: `src/render/palette.ts:57-74`
- Modify: `src/render/BoardPaperComposer.ts:1-537`
- Test: `tests/render/boardPaper.test.ts`

**Interfaces:**
- Consumes: `PAPER_PALETTE`, `PAPER_RGBA`, `hexToRgba` (`src/render/palette.ts`), `Coord`, `TileState` (`src/core/types`)
- Produces (`src/render/hexGeometry.ts`):
  - `HEX_COL_SPACING = 1.0`, `HEX_RADIUS = 1 / Math.sqrt(3)`, `HEX_ROW_SPACING = Math.sqrt(3) / 2`
  - `HEX_DIR_ANGLES_RAD: readonly number[]` (`0, -Math.PI/3, -2*Math.PI/3, Math.PI, 2*Math.PI/3, Math.PI/3` for `[E, NE, NW, W, SW, SE]` in screen `X` right / `Z` down)
  - `getBoardWorldBounds(cols: number, rows: number): { readonly width: number; readonly height: number }`
  - `hexToWorld(gx: number, gy: number, cols: number, rows: number): { readonly wx: number; readonly wz: number }`
  - `worldToHex(wx: number, wz: number, cols: number, rows: number): { readonly coord: Coord | null; readonly localDist: number }`
  - `getHexVertices2D(cx: number, cy: number, radiusPx: number): ReadonlyArray<readonly [number, number]>`
- Produces (`src/render/BoardPaperComposer.ts`):
  - `DIR_E = 1`, `DIR_NE = 2`, `DIR_NW = 4`, `DIR_W = 8`, `DIR_SW = 16`, `DIR_SE = 32`
  - `BoardOverlayInput` updated with `readonly zocCoords?: readonly Coord[]`
  - `getBridgeAxisAngleRad(tiles, gx, gy): number`
  - `buildPathRibbon(path: readonly Coord[], cols: number, rows: number): readonly PathSegment[]`

- [ ] **Step 1: Write failing tests for `hexGeometry.ts` and honeycomb `BoardPaperComposer.ts` in `tests/render/boardPaper.test.ts`**

Include tests verifying:
1. `hexToWorld` round-trips through `worldToHex` on both even (`gy = 0`) and odd (`gy = 1`) rows, plus `rows = 1` vs `rows > 1` bounds (`width = cols + (rows > 1 ? 0.5 : 0)`).
2. Diagonal fixed bridges (`#` along `NE+SW` on `Odd-R`) return `isBridgeOverRiverTile === true`, `computeRoadMask === (DIR_NE | DIR_SW)`, `computeRiverMask === (DIR_NW | DIR_SE)`.
3. A 3-hex mutually-adjacent river triangle cluster (`(1,0), (2,0), (1,1)` in `Odd-R`) invokes triangle-centroid vertex fill in `PAPER_PALETTE.river` so no cream pinhole remains.
4. `composeOverlayCanvas` with `zocCoords: [{ x: 1, y: 1 }]` sets dashed stroke with `PAPER_RGBA.zocStroke` and fills `PAPER_RGBA.zocFill`.

- [ ] **Step 2: Run `tests/render/boardPaper.test.ts` to verify RED failure**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npx.cmd vitest run tests/render/boardPaper.test.ts
```
Expected: FAIL because `src/render/hexGeometry.ts` and hex masks do not exist yet.

- [ ] **Step 3: Create `src/render/hexGeometry.ts` and add ZOC colors to `src/render/palette.ts`**

Add `zocFill: hexToRgba(PAPER_PALETTE.stampRed, 0.11)` and `zocStroke: hexToRgba(PAPER_PALETTE.stampRed, 0.88)` to `PAPER_RGBA` in `src/render/palette.ts`.

Implement `src/render/hexGeometry.ts` matching Spec §4.1 & §4.3.1:
```ts
const oddRowShiftCenter = rows > 1 ? 0.25 : 0;
const xOffset = (cols - 1) * 0.5 + oddRowShiftCenter;
const wx = gx + ((gy & 1) !== 0 ? 0.5 : 0) - xOffset;
const wz = (gy - (rows - 1) * 0.5) * HEX_ROW_SPACING;
```
And in `worldToHex(wx, wz, cols, rows)`: shift back by `+ xOffset` / `+ (rows - 1) * 0.5 * HEX_ROW_SPACING`, convert `(ux, uz)` to fractional axial `fr = uz / HEX_ROW_SPACING`, `fq = ux - 0.5 * fr`, cube-round `(fq, -fq - fr, fr)` to `(iq, is, ir)`, convert via `axialToOffset(iq, ir)`, compute radial `localDist = Math.hypot(wx - cWx, wz - cWz)`, and return `null` when out of `[0..cols-1] × [0..rows-1]`.

- [ ] **Step 4: Rewrite `src/render/BoardPaperComposer.ts` for Pointy-Top honeycombs, 6-way channels, river gussets & ZOC dashed hex rings**

- Allocate canvas dimensions from `getBoardWorldBounds(cols, rows)` × `tilePx`.
- Paint cream paper ground `#F4EBDD`/`#EFE4D2` per Pointy-Top hex with inner `#FBF7F0` edge highlight, deterministic flecks, and `#3A2A1E` hairline hex outlines + book spine shadow.
- Compute 6-bit river/road masks using `HEX_EVEN_DIRS` / `HEX_ODD_DIRS`. Render radial rounded capsule arms (`angleRad` from `HEX_DIR_ANGLES_RAD`) plus triangular gusset fills whenever 3 river hexes share a vertex (`(gx,gy)` with `(dir i)` and `(dir (i+1)%6)` all `isRiverLinkAt`).
- In `composeOverlayCanvas`: draw `#6E8B4E` washi fill/stroke hexes (`reachableCoords`), `#D4646A` attack hexes (`attackableCoords`), **`#B8342A` ZOC hexes (`zocCoords`)** with inner `0.88 * HEX_RADIUS * tilePx` dashed strokes `[tilePx * 0.09, tilePx * 0.06]`, world-accurate path ribbon (`hexToWorld`), and cursor dashed hex outline.

- [ ] **Step 5: Run `tests/render/boardPaper.test.ts`**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npx.cmd vitest run tests/render/boardPaper.test.ts
```
Expected: PASS.

---

### Task 4: Hex Anti-Occlusion Picking, Dual-South Cardstock Peek & `SceneRenderer` Integration

**Files:**
- Modify: `src/render/PaperPicking.ts:1-197`
- Modify: `src/render/PaperFxPool.ts:57-196`
- Modify: `src/render/SceneRenderer.ts:46-112,417-1252,1338-1363`
- Test: `tests/render/paperPicking.test.ts`, `tests/render/cameraFraming.test.ts`

**Interfaces:**
- Consumes: `hexToWorld`, `worldToHex`, `getBoardWorldBounds`, `HEX_ROW_SPACING` (`src/render/hexGeometry.ts`), `HEX_EVEN_DIRS`, `HEX_ODD_DIRS` (`src/core`), `getBridgeAxisAngleRad` (`src/render/BoardPaperComposer.ts`)
- Produces (`src/render/SceneRenderer.ts`):
  - `MatchRenderOverlay` updated with `readonly zocCoords: readonly Coord[]`
  - World-accurate `screenToGrid`, `projectGridToScreen`, and `computeCameraDistance` using `getBoardWorldBounds`

- [ ] **Step 1: Update `tests/render/paperPicking.test.ts` and `tests/render/cameraFraming.test.ts` with failing hex picking & dual-south Peek assertions**

Update unit quad placements in `tests/render/paperPicking.test.ts` to use `hexToWorld`, test that odd-row units (`(2,1)` shifted `+0.5` East) pick cleanly on `y = 0` and protect `localDist <= 0.34`, and assert `computePeekBuildingCoords` marks BOTH `SW` and `SE` tall neighbors south (`gy + 1`) of a unit (both even-row `y=0` checking `(x-1,1)` & `(x,1)` and odd-row `y=1` checking `(x,2)` & `(x+1,2)`), while ignoring loaded cargo. In `tests/render/cameraFraming.test.ts`, assert `computeCameraDistance(14, 10, 1280/720, 46, 1)` frames full hex board width `>= 14.5 + 2.0`.

- [ ] **Step 2: Run picking and framing tests to verify RED failure**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npx.cmd vitest run tests/render/paperPicking.test.ts tests/render/cameraFraming.test.ts
```
Expected: FAIL on odd-row world coords and dual-south Peek assertions.

- [ ] **Step 3: Upgrade `src/render/PaperPicking.ts` & `src/render/PaperFxPool.ts`**

- In `PaperPicking.ts`: replace square rounding with `const { coord: groundCoord, localDist } = hasGround ? worldToHex(groundHit.x, groundHit.z, ctx.cols, ctx.rows) : { coord: null, localDist: Infinity }`, replace `Math.abs(localDx) <= 0.36 && Math.abs(localDz) <= 0.32` with `localDist <= 0.34`, and update `computePeekBuildingCoords` to inspect indices `4` (`SW`) and `5` (`SE`) of `HEX_EVEN_DIRS` / `HEX_ODD_DIRS`.
- In `PaperFxPool.ts`: replace `(cols - 1) / 2` & `(rows - 1) / 2` formulas in `sampleUnitTransform`, `triggerAttack`, and `triggerDestroyConfetti` with `hexToWorld(...)` linear interpolation along adjacent hex centers.

- [ ] **Step 4: Upgrade `src/render/SceneRenderer.ts` for Pointy-Top honeycomb stage and `zocCoords` overlay**

- Add `readonly zocCoords: readonly Coord[];` to `MatchRenderOverlay` and include it in `rebuildMatchOverlays` cache key & empty-check.
- Replace square board stage `PlaneGeometry(cols, rows)` and book cover/pages dimensions in `buildBookStage` with `getBoardWorldBounds(cols, rows)`.
- Replace every `(gx - (cols - 1) / 2, gy - (rows - 1) / 2)` in `populateTerrainStandees`, `addUnitStandee`, and `projectGridToScreen` with `hexToWorld(...)`; rotate `drawbridge_arch` around `Y` by `-getBridgeAxisAngleRad(tiles, gx, gy)` for diagonal bridges; update `computeCameraDistance` to use `getBoardWorldBounds(cols, rows)`; adjust `buildDioramaShowcase` (`10×8` or `9×8` even height) & `buildCatalogShowcase` (`12×6` even height) so standees avoid awkward row-shift overlaps.

- [ ] **Step 5: Run render Vitest tests and TypeScript check**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npx.cmd vitest run tests/render/boardPaper.test.ts tests/render/paperPicking.test.ts tests/render/cameraFraming.test.ts; if ($LASTEXITCODE -eq 0) { npm.cmd run typecheck }
```
Expected: Tests PASS (`App.tsx` error on missing `zocCoords` is expected only if `typecheck` runs before Task 5 — note if `typecheck` fails solely on `App.tsx` missing `zocCoords`, resolve it in Task 5 Step 1).

---

### Task 5: Tactical Field Journal ZOC Prompts & Hex Interaction Wiring (`App.tsx`, `MatchHud.tsx`, `style.css`)

**Files:**
- Modify: `src/ui/App.tsx:99-175,313-322`
- Modify: `src/ui/MatchHud.tsx:401-425`
- Modify: `src/style.css:470-488`
- Test: `tests/core/interaction.test.ts` (verify untouched green)

**Interfaces:**
- Consumes: `computeEnemyZocKeys`, `doesUnitIgnoreZoc`, `getHexNeighbors`, `hexDistance`, `unitExertsZoc` (`src/core`), `hexToWorld` (`src/render/hexGeometry.ts`), `UNIT_DEFS` (`src/data/units.ts`)
- Produces: `MatchRenderOverlay.zocCoords` populated per Spec §4.3.2 & `data-testid="zoc-chip"` in `MatchHud.tsx` per Spec §4.3.4

- [ ] **Step 1: Update `src/ui/App.tsx` for hex facing & tactical `zocCoords`**

- Update `computeYawFromPath` and aiming yaw calculation to use `hexToWorld` deltas instead of raw `(b.x - a.x, b.y - a.y)` so odd-row diagonal moves face the true hex angle.
- In `computeOverlay(state, uiState, hoveredCoord, cursorCoord)`:
  - When `uiState.mode === 'unit_selected'`: find selected unit `u`; if `u` exists and `!doesUnitIgnoreZoc(state, u)`, parse `computeEnemyZocKeys(state, u.owner)` and keep every coord with `hexDistance(u.pos, c) <= UNIT_DEFS[u.type].move + 2`.
  - When `uiState.mode === 'idle'`: inspect `focus = hoveredCoord ?? cursorCoord`; if a visible unit stands at `focus` with `unitExertsZoc(u) === true`, set `zocCoords = getHexNeighbors(u.pos, state.width, state.height)`.

- [ ] **Step 2: Add `[控制区 ZOC]` / `[无控制区]` stamp chip in `src/ui/MatchHud.tsx` and styles in `src/style.css`**

In `src/ui/MatchHud.tsx` inside `.info-unit-line` right next to unit name:
```tsx
const exertsZoc = unitExertsZoc(inspectUnit);
// ...
<span
  class={`zoc-chip ${exertsZoc ? 'is-active' : 'is-none'}`}
  data-testid="zoc-chip"
  title={
    exertsZoc
      ? '近战地面装甲单位：阻拦敌军擦身穿过相邻六格'
      : '步兵/远程/空军：不阻拦敌方穿行'
  }
>
  {exertsZoc ? '控制区 ZOC' : '无控制区'}
</span>
```
Style `.zoc-chip.is-active` (ivory/tinted stamp-red border `#B8342A` + cinnabar text) and `.zoc-chip.is-none` (kraft-cream soft tag) in `src/style.css` so it fits desktop `1280×720` and mobile `844×390` cleanly without wrapping overflow.

- [ ] **Step 3: Run `typecheck` and Vitest full suite**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npm.cmd run typecheck; if ($LASTEXITCODE -eq 0) { npm.cmd test }
```
Expected: `typecheck` exit 0, all Vitest suites PASS.

---

### Task 6: `docs/GDD.md` Hex + Prologue Tutorial Blueprint Sync, Docs Update & Playwright Visual QA

**Files:**
- Modify: `docs/GDD.md` (§1, §3, §4, §7 including §7.5.1 Prologue `0-1 ~ 0-3` ZOC tutorial table)
- Modify: `docs/ART_STYLE.md`, `AGENTS.md`
- Modify: `.agents/skills/ironstack-tactics-core/SKILL.md`, `.agents/skills/ironstack-level-and-balance/SKILL.md`, `.agents/skills/ironstack-voxgen-render/SKILL.md`
- Modify: `tests/e2e/visual.spec.ts`

- [ ] **Step 1: Sync `docs/GDD.md`, `docs/ART_STYLE.md`, `AGENTS.md`, and `.agents/skills/` to Pointy-Top Hex + Pure Unit-Class Hard ZOC**

- Update `docs/GDD.md` §1, §3, §4, and §7 (remove square/no-ZOC statements; document `Odd-R` Pointy-Top hexes, pure unit-class `exertsZoc`, Celine `HOVER`/`AIR` ZOC pass-through, `14×10` `twin_crossings`, and add §7.5.1 **序章新手教学蓝图 `0-1 ~ 0-3`** copying the exact sticky-note copy and tactical focus from Design Spec §4.5).
- Update `docs/ART_STYLE.md`, `AGENTS.md`, and the 3 repo skills with Pointy-Top honeycomb world metrics (`HEX_COL_SPACING = 1.0`, `HEX_ROW_SPACING = √3/2`), `#B8342A` dashed ZOC rings, and `SW`/`SE` dual-south Cardstock Peek.

- [ ] **Step 2: Update `tests/e2e/visual.spec.ts` for hex map coordinates + ZOC UI/board verification**

Update tile coordinates in `m1-skirmish-desktop-1280x720`, `m1-skirmish-mobile-844x390`, and `back-row-behind-building-selection` to match the redesigned `rivet_outpost.json` (`10×8`), and assert:
1. Selecting P0 `LT` shows `轻型巡洋坦` and `data-testid="zoc-chip"` with text `控制区 ZOC` (and triggers red dashed ZOC rings in the viewport when approaching P1 `LT` / hovering P1 `LT`).
2. Selecting P0 `INF` shows `突击步兵` and `data-testid="zoc-chip"` with text `无控制区`.
3. Placing a unit behind `Factory` on its open `NW`/`NE` neighbor and clicking its upper torso hits the back-row unit rather than opening `build-modal`, verifying `SW`/`SE` Cardstock Peek + alpha picking on hex rows.

- [ ] **Step 3: Run full verification gate (`typecheck`, `vitest`, `audit:map`, `playwright`, `build`)**

Run:
```powershell
$env:PATH = "$env:LOCALAPPDATA\Programs\nodejs;" + $env:PATH; Set-Location "h:\temp\Codex\Gamedev\ironstack-tactics"; npm.cmd run typecheck; if ($LASTEXITCODE -eq 0) { npm.cmd test }; if ($LASTEXITCODE -eq 0) { npm.cmd run audit:map }; if ($LASTEXITCODE -eq 0) { npx.cmd playwright test }; if ($LASTEXITCODE -eq 0) { npm.cmd run build }
```
Expected: `typecheck` exit 0, all Vitest suites pass, `audit:map` `0 errors / 0 warnings` on both maps, all Playwright tests pass with `errors === []`, and `vite build` succeeds.

- [ ] **Step 4: Visually inspect every screenshot in `qa/screenshots/*.png` via `read_file` and run final `pro` code review subagent**

Read all generated PNGs (`desktop-1280x720-diorama.png`, `desktop-1280x720-peek-yaw8.png`, `desktop-1280x720-pitch58.png`, `mobile-landscape-844x390.png`, `mobile-portrait-390x844.png`, `desktop-1280x720-catalog.png`, `m1-skirmish-desktop-1280x720.png`, `m1-skirmish-mobile-844x390.png`, `back-row-behind-building-selection.png`), fix any clipping/hole/offset if found, and run an independent `pro` review subagent over the full diff before reporting completion.

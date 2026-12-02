# 折页战记 · Welcome Page（浅景深全地形巡礼开场 + 定制多层折纸 SVG 立体徽标）实施计划

> **For agentic workers:** Execute step-by-step with TDD for pure modules and full Playwright + visual screenshot verification. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为《折页战记》实装包含 14 种地形浓缩立体书 `welcome_book`、闭环浅景深微距巡礼、定制多层折纸 SVG 立体徽标及「点击开始一镜拉远至主菜单」的 Welcome Page。

**Architecture:** 在纯函数层 `src/render/attractTour.ts` 计算周期闭合 Catmull-Rom 巡礼姿态与浅景深光圈插值参数；在 `src/render/WelcomeDioramaBuilder.ts` 编排覆盖全 14 类地形与代表单位的 `12×8` 无网格立体书；在 `SceneRenderer.ts` 与 `MacroPostPipeline.ts` 驱动巡礼与 `~0.8s` 无闪烁一镜拉远；在 `WelcomeEmblem.tsx` + `TitleScreen.tsx` + `App.tsx` 完成方案 A 定制矢量折纸徽标与两段式首页交互。

**Tech Stack:** TypeScript, Three.js (`MacroPostPipeline`, `EffectComposer`), Preact, Vitest, Playwright

**Spec:** [2026-12-01-welcome-page-design.md](../specs/2026-12-01-welcome-page-design.md)

## Global Constraints
1. 严禁主动执行 `git commit`。
2. PowerShell 下使用 `npm.cmd` / `npx.cmd`，串联命令用 `; if ($LASTEXITCODE -eq 0) { ... }`，Playwright `-g` 参数禁用 `|`。
3. `src/core/` 与 `src/ai/` 保持零修改；`src/render/attractTour.ts` 保持零 DOM / Three.js 依赖。
4. 全 SVG / CSS / 3D 颜色必须源自 `PAPER_PALETTE`（`src/render/palette.ts`）与 `--paper-*`，全局禁用 `#000000` 纯黑与 Unicode Emoji。
5. `/?view=diorama` 与 `/?view=catalog`、局内返回首页直达主菜单、`?skip_welcome=1`、`?autostart=1` 与 `?map=...` 语义保持完整兼容。
6. `1280×720` 与 `844×390` 下所有 `.touch-btn` 零溢出，且逐张审阅新截图。

## Review Focus
1. 巡礼周期边界 $t = 0$ 与 $t = 24$ 的位置、缩放、俯仰与偏航必须 $C^0$/$C^1$ 连续且支持负数 / `NaN` 保护。
2. 点击右上 `[data-testid="title-audio-btn"]` 仅切换静音，绝不能冒泡触发欢迎页进入主菜单。
3. 在 `welcome` 态点击画面进入 `menu` 态期间及之后，从选单/对局/陈列页点击「返回首页」必须直接回到主菜单，不再重弹欢迎页。
4. `welcome` 态切换至 `match`/`diorama`/`catalog` 时，`attractActive` 与 `attractWeight` 必须清零，不得把窄景深或自动漫游带进实战。
5. `844×390` 矮横屏下徽标与底部提示条之间必须留足中景视野，且零按钮文字溢出。

---

### Task 1: 纯函数闭环巡礼样条与浅景深光圈计算（TDD）
**Files:**
- Create: `tests/render/attractTour.test.ts`
- Create: `src/render/attractTour.ts`

**Interfaces:**
- Produces: `ATTRACT_TOUR_PERIOD_SEC`, `AttractCameraPose`, `MacroApertureParams`, `sampleAttractCameraPose(elapsedSec)`, `computeMacroApertureParams(zoom, attractWeight)`

- [x] **Step 1:** 编写 `tests/render/attractTour.test.ts`，覆盖 `t=0` 与 `t=24` 接缝连续性、非有限/负数输入安全、6 航点循环边界以及 `computeMacroApertureParams` 在 `attractWeight=0` 与 `1` 时的光圈参数。
- [x] **Step 2:** 运行 `npx.cmd vitest run tests/render/attractTour.test.ts`，确认初始 RED。
- [x] **Step 3:** 实现 `src/render/attractTour.ts`。
- [x] **Step 4:** 重跑测试确认 GREEN。

### Task 2: 专用 `12×8` 全地形浓缩立体书 `WelcomeDioramaBuilder.ts`（TDD）
**Files:**
- Modify: `src/render/CardstockDioramaBuilder.ts`
- Modify: `tests/render/hexBoardAndModels.test.ts`
- Create: `src/render/WelcomeDioramaBuilder.ts`

**Interfaces:**
- Produces: `WELCOME_BOOK_SPEC`（或 `buildWelcomeBookShowcase(stageGroup, terrainGroup, overlayGroup, unitsGroup, mats, bucket): CardstockDioramaResult`）

- [x] **Step 1:** 在 `tests/render/hexBoardAndModels.test.ts` 新增 `buildWelcomeBookShowcase` 测试：校验 14 种 `TerrainId` 全覆盖、`overlayGroup` 为空、`units` >= 11 且含 `smoke_drift` / `air_hover` 动画件。
- [x] **Step 2:** 运行 `npx.cmd vitest run tests/render/hexBoardAndModels.test.ts`，确认初始 RED。
- [x] **Step 3:** 扩展 `CardstockAnimatedItem['kind']` 含 `'air_hover'`，实现 `src/render/WelcomeDioramaBuilder.ts`。
- [x] **Step 4:** 重跑测试确认 GREEN。

### Task 3: 接入 `welcome_book` 巡礼模式、强化浅景深与一镜拉远过渡
**Files:**
- Modify: `src/render/MacroPostPipeline.ts`
- Modify: `src/render/SceneRenderer.ts`

**Interfaces:**
- Consumes: `sampleAttractCameraPose`, `computeMacroApertureParams`, `buildWelcomeBookShowcase`
- Produces: `SceneViewMode` 含 `'welcome_book'`、`SceneRenderer.isWelcomeAttractActive()`、`SceneRenderer.setWelcomeAttractMode(active, snap)`、`SceneRenderer.exitWelcomeAttractToMenu(panX, panZ, zoomFactor)`

- [x] **Step 1:** 更新 `MacroPostPipeline.updateFocus(..., attractWeight = 0)` 使用 `computeMacroApertureParams` 动态调整 `focusDepthRange`、`cocRamp`、`maxBlurPx`。
- [x] **Step 2:** 更新 `SceneRenderer.ts` 支持 `'welcome_book'` 模式、闭环漫游、`air_hover` 起伏、巡礼期间输入锁、一镜拉远阻尼回正与切模式清零。

### Task 4: 定制多层折纸 SVG 立体徽标与两段式 `TitleScreen`
**Files:**
- Create: `src/ui/WelcomeEmblem.tsx`
- Modify: `src/ui/TitleScreen.tsx`
- Modify: `src/ui/App.tsx`
- Modify: `src/style.css`

**Interfaces:**
- Consumes: `SceneRenderer.setWelcomeAttractMode`, `SceneRenderer.exitWelcomeAttractToMenu`
- Produces: `[data-testid="welcome-screen"]`, `[data-testid="welcome-emblem"]`, `[data-testid="welcome-start-prompt"]`, `?skip_welcome=1`

- [x] **Step 1:** 编写 `src/ui/WelcomeEmblem.tsx`（`viewBox="0 0 760 236"`，`PAPER_PALETTE` 配色，零 `#000000`）。
- [x] **Step 2:** 更新 `TitleScreen.tsx`、`App.tsx` 与 `src/style.css` 实现两态切换、`Enter`/`Space` 与点击任意处入场、翻纸解锁音效、`goToTitleScreen` 直达主菜单以及 `844×390` 矮屏媒体查询兜底。

### Task 5: E2E 回归、文档更新与全量视觉验收
**Files:**
- Modify: `tests/e2e/visual.spec.ts`
- Modify: `AGENTS.md`

- [x] **Step 1:** 更新 `title-screen-and-zero-button-overflow` 用例并新增 Welcome Page 巡礼位移、静音不退出、返回首页不拦路与双分辨率截图 assertions。
- [x] **Step 2:** 运行 `npm.cmd run typecheck`、完整 Vitest 单测、Playwright 视觉/交互套件与 `npm.cmd run build`。
- [x] **Step 3:** 使用 `read_file` 审阅 `qa/screenshots/welcome-page-1280x720.png`、`welcome-page-mobile-844x390.png` 与 `title-screen-1280x720.png`。

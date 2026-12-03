# M4 铁道巨炮「雷鸣号」（2-4）、反派 CO 解锁与 Vercel 部署实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实装铁道巨炮 Boss「雷鸣号」多格核心机制、战役关 `2-4 铁轨上的巨兽`、3 位辛迪加反派 CO（`cinder` / `cog` / `zero`）自定义池解锁、3D 折叠卡纸巨构与铁轨预警表现，以及 Vercel 在线试玩部署配置。

**Architecture:** 在 `src/core/` 引入独立多格实体 `GameState.boss: RailBossState | null`，通过 `getBossPartAt` 等纯函数接入寻路阻塞、射程瞄准、`LEV` 护甲承伤与敌回合初四步确定性调度（轰炸 → 推进撞退/碾压 → 锅炉回血 → 索敌预警）；在 `src/ai/` 增加避险与护航逻辑；在 `src/render/` 构建横跨两格的 3D 折叠卡纸车厢、铁轨枕木、朱砂 7 格预警圈及 3D 射线拾取；在 `src/ui/` 补齐 Boss 状态条与 12 人选将布局；最后通过 `vercel.json` 与 Vercel Git 项目关联实现自动在线预览部署。

**Tech Stack:** TypeScript 5.7, Vite 6, Three.js 0.172, Preact 10, Vitest 3 (`environment: 'node'`), Playwright 1.50, Vercel (`vite`)

**Spec:** [2026-12-03-m4-rail-boss-and-villains-design.md](../specs/2026-12-03-m4-rail-boss-and-villains-design.md)

## Global Constraints

1. **Workspace & Shell**：工作目录 `d:\Pt\Antigravity\Ideas\fold-tactics`；Windows PowerShell 统一使用 `npm.cmd` / `npx.cmd`，串联命令使用 `; if ($LASTEXITCODE -eq 0) { ... }`（禁止 `&&`），Playwright `-g` 参数禁止 `|`。
2. **Git Safety**：不自动执行 `git commit` 或 `git push`，待用户验收后按指令提交推送。
3. **Core & AI Purity (`AGENTS.md` #1)**：`src/core/` 与 `src/ai/` 零 DOM、Browser API、Three.js、Web Audio、`Math.random()` 或 `Date.now()`；所有随机通过 `createRng(state.rngState)`；所有程序化渲染纹理使用 `THREE.DataTexture` 与 `hashTile`，保证 Node Vitest 无 `document` 可运行。
4. **Palette & Aesthetic (`AGENTS.md` #2)**：所有渲染、SVG 与 CSS 色彩源自 `src/render/palette.ts`（`PAPER_PALETTE`）与 `--paper-*`；严禁 `#000000` 纯黑、冷灰阴影与 Unicode Emoji；贴地半透明贴花/铁轨枕木/预警圈全部标记 `userData.skipGtao = true`。
5. **Responsive & Touch Ergonomics**：所有 `button.touch-btn` 满足 `>= 44×44 CSS px`，并在 `1280×720`、`844×390` 与 `1920×1080` 下满足零溢出（`scrollWidth <= clientWidth + 1 && scrollHeight <= clientHeight + 1`），`1920×1080` 下 `.launcher-co-avatar-frame` 宽度 `>= 48px`。

## Review Focus

1. 攻击车厢任一格扣减同一 `part.hp`（`LEV` 列 / 0 星 / 0 反击），**仅向攻方**发放 CO 能量，且不触发多莉 2× 接缝、布雷兹击退/`CoKnockbackSlam` 与 SCOP `RelentlessRefreshed`。
2. 列车 6 格（含残骸）阻塞地面穿越、允许 `AIR` 飞越但禁止所有单位（含 `AIR` / `Drop` / `Build` / `DeployCo`）停驻/生成。
3. Day 1 敌首回合列车不推进仅锁定首轮预警；Day >= 2 每步西移 1 格（共 2 步），将前端格阻挡单位按 `['NW', 'SW', 'NE', 'SE']` 推向侧邻并造成 `40` 点致死伤害，无路可退则直接碾毁（连带乘员与 CO 惩罚），抵达 `targetStationX` 立即触发 `'boss_escaped'`。
4. 装填期（`telegraphCenter === null && turretCooldown === 1`）击毁 `boiler` 当即延长 `turretCooldown` 至 `2`；`turret.hp > 0` 时豁免 `'rout'` 且占领敌 `hq` 降级为 `city` 而不触发 `'hq_captured'`。
5. `smog` 激活期间 `boss` 与红圈对玩家保持可见，炮塔索敌遵循 `computeVisionState(state, boss.owner)`；多莉隆起/掘进跳过 `railRow`；12 人选将网格在三档分辨率下零溢出。

---

### Task 1: Core `RailBossState` Engine, Combat, Pathfinding, Vision & Villain CO Unlock Data (TDD)

**Files:**
- Modify: `src/core/types.ts`, `src/core/pathfinding.ts`, `src/core/coRules.ts`, `src/core/engine.ts`, `src/core/index.ts`, `src/data/cos/index.ts`
- Create: `tests/core/railBoss.test.ts`

- [x] **Step 1:** 编写 `tests/core/railBoss.test.ts` 覆盖上述全部 5 条 Review Focus 及 `cinder`/`cog`/`zero` 解锁条件。
- [x] **Step 2:** 运行 `npx.cmd vitest run tests/core/railBoss.test.ts` 确认初始 RED。
- [x] **Step 3:** 实装核心类型、`getBossPartCoords`/`getBossOccupiedKeys`/`getBossPartAt`/`getBossTelegraphCoords`、寻路/生产/空投阻挡、`LEV` 伤害与攻方充能、敌回合初 4 步调度、多莉铁轨保护及 `UNLOCKABLE_CO_IDS` 更新。
- [x] **Step 4:** 重跑 `npx.cmd vitest run tests/core/` 确认全绿。

### Task 2: Boss-Aware AI (`dionysus_v1`) & Campaign Mission `2-4 铁轨上的巨兽`

**Files:**
- Modify: `src/ai/index.ts`, `assets/maps/campaign_2_3.json`, `src/data/maps/index.ts`, `tests/core/mapAudit.test.ts`, `tests/core/campaignAndScoring.test.ts`
- Create: `assets/maps/campaign_2_4.json`

- [x] **Step 1:** 扩展 `mapAudit.test.ts` 与 `campaignAndScoring.test.ts` 纳入 `2-4` 与 Boss AI 行为断言。
- [x] **Step 2:** 更新 `src/ai/index.ts` 接入列车阻塞、红圈避险（`-25000`）、护航站位及打击车厢评分（`turret > engine > boiler`）。
- [x] **Step 3:** 设计并写入 `24×12` 关卡 `assets/maps/campaign_2_4.json`，串联 `campaign_2_3.nextMapId` 并注册至 `CAMPAIGN_MAPS`。
- [x] **Step 4:** 运行 `npm.cmd run audit:map -- assets/maps/campaign_2_4.json` 与 `npx.cmd vitest run tests/core/` 确认 `0 errors / 0 warnings` 与单测全绿。

### Task 3: 3D Folded Cardstock Rail Boss, Railway Track, Telegraph Overlay, Picking & Audio (TDD)

**Files:**
- Modify: `src/render/HexBoardMeshBuilder.ts`, `src/render/CardstockModels.ts`, `src/render/PaperPicking.ts`, `src/render/SceneRenderer.ts`, `src/audio/SoundBank.ts`
- Modify: `tests/render/hexBoardAndModels.test.ts`, `tests/render/paperPicking.test.ts`, `tests/render/soundBank.test.ts`

- [x] **Step 1:** 在 `tests/render/` 补充铁轨/红圈网格、3 节 Boss 3D 模型（含 `turretPivot` 与残骸态）、`isTallTarget` 3D 拾取及 `boss_horn`/`boss_bombard` 音效测试，确认 RED。
- [x] **Step 2:** 实现铁轨枕木/缓冲器、朱砂 7 格红圈、`buildCardstockBossCarModel`、South Peek 兼容、`SceneRenderer` 同步与阻尼滑移、`PaperPicking` `isTallTarget` 命中及 `SoundBank` 音效。
- [x] **Step 3:** 运行 `npx.cmd vitest run tests/render/` 确认全绿。

### Task 4: HUD Boss Status Strip, Forecast/Info Labels, 12-CO Grid & App Event Wiring

**Files:**
- Modify: `src/ui/MatchHud.tsx`, `src/ui/App.tsx`, `src/style.css`

- [x] **Step 1:** 在 `MatchHud.tsx` & `style.css` 新增 `[data-testid="boss-status-bar"]`、车厢投影 HP 标签、悬浮情报/伤害预估适配、`'boss_destroyed'`/`'boss_escaped'` 结算文案、`villains-unlock-banner`，并修复 12 人选将锁标记与双端零溢出排版。
- [x] **Step 2:** 在 `App.tsx` 传入 `telegraphCoords`、接入 Boss 战斗/轰炸/撞击 VFX 与音效，并跟踪 `justUnlockedVillains`。

### Task 5: Vercel Configuration, Documentation Sync & Live Vercel Project Setup

**Files:**
- Create: `vercel.json`
- Modify: `docs/REMOTE_DEV_GUIDE.md`, `AGENTS.md`, `README.md`

- [x] **Step 1:** 创建 `vercel.json`（Vite 构建与缓存/安全头）并同步更新 `REMOTE_DEV_GUIDE.md` 第 6 章、`AGENTS.md` 第 13 项状态与 `README.md`。
- [x] **Step 2:** 通过 Vercel MCP (`create_git_project`) 将 `studioj2y/fold-tactics` 绑定到 Vercel 并触发首个预览部署。

### Task 6: E2E Regression, Build Verification & Visual Screenshot Audit

**Files:**
- Modify: `tests/e2e/visual.spec.ts`

- [x] **Step 1:** 新增 `m4-launcher-12co-unlocks-and-responsive`、`m4-rail-boss-campaign-2-4-and-telegraph` 与 `m4-rail-boss-mobile-844x390` 用例验证 12 枚 CO 胶囊零溢出、`2-4` 桌面与手机横屏 Boss 状态条/铁轨/3D 车厢/红圈预警与反派解锁。
- [x] **Step 2:** 运行 `audit:map`、`typecheck`、`vitest`、`playwright test` 与 `npm.cmd run build`，检视 `qa/screenshots/m4-*.png` 并确认 Vercel 部署状态。

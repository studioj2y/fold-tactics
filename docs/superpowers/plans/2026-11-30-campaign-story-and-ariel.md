# 折页战记 · 战役剧情剧场、10 关主线扩展与隐藏 CO「爱芮尔」实施计划

> **Spec:** [2026-11-29-campaign-story-and-ariel-design.md](../specs/2026-11-29-campaign-story-and-ariel-design.md)
> **Goal:** 实装隐藏金发美女秘书官 CO **爱芮尔（`ariel`）**、战前/战后折页剧场弹窗（`StoryTheaterModal`）与带头像教学便签、翻新旧 6 关剧本并新增 4 张通过 `audit:map` 的战役关卡（`1-4 ~ 2-3`）。

## 全局约束
1. 不主动执行 `git commit`。
2. PowerShell 下使用 `npm.cmd` / `npx.cmd`，串联命令用 `; if ($LASTEXITCODE -eq 0) { ... }`，Playwright `-g` 参数禁用 `|`。
3. `src/core/` 与 `src/ai/` 保持零 DOM、零 `three`、零 `Math.random()` / `Date.now()`。
4. 全 UI 禁用 `#000000` 与 Emoji，统一使用 `PAPER_PALETTE`、`--paper-*` 与 `StampIcon`。
5. 复用 `CAMPAIGN_STORAGE_KEY = 'ironstack_campaign_v1'` 保持旧存档兼容。
6. 全部 `.touch-btn` 在 `1280×720` 与 `844×390` 均零溢出且逐张视觉检查 `qa/screenshots/*.png`。

## 任务拆解
- [ ] **Step 1：生成爱芮尔方案 C 立绘并更新 `paper:build`**（`assets/portraits_raw/ariel.jpg`、`tools/paper_pipeline/process_cutouts.py`、`docs/PORTRAIT_BRIEF.md`、`public/assets/portraits/ariel.png`）
- [ ] **Step 2：核心类型、`CO_DEFS.ariel`、规则与 AI 适配及单元测试**（`src/core/types.ts`、`src/data/cos/index.ts`、`src/core/coRules.ts`、`src/core/engine.ts`、`src/core/index.ts`、`src/ai/index.ts`、`tests/core/{combat,commanders,powers}.test.ts`）
- [ ] **Step 3：3D 折纸座驾「白羽传令号」专属配饰**（`src/render/CardstockModels.ts`、`tests/render/hexBoardAndModels.test.ts`）
- [ ] **Step 4：10 关剧本注入与 4 张新战役图制作与 `audit:map` 校验**（`assets/maps/prologue_0_{1..3}.json`、`assets/maps/campaign_1_{1..4}.json`、`assets/maps/campaign_2_{1..3}.json`、`src/data/maps/index.ts`、`tests/core/{mapAudit,campaignAndScoring}.test.ts`）
- [ ] **Step 5：`StoryTheaterModal`、带头像便签与选将解锁 UI**（`src/ui/StampIcons.tsx`、`src/ui/campaignProgress.ts`、`src/ui/StoryTheaterModal.tsx`、`src/ui/MatchHud.tsx`、`src/ui/App.tsx`、`src/style.css`）
- [ ] **Step 6：文档同步、E2E 回归与视觉验收**（`docs/COMMANDERS.md`、`AGENTS.md`、`tests/e2e/visual.spec.ts`、全量检查与截图审阅）

# M2-A 架构与设计规格：指挥官座驾、11-CO 特性与日常被动（D2D）

- **日期**：2026-11-28
- **状态**：已由用户批准，进入实施（M2-A）
- **关联文档**：`docs/COMMANDERS.md` v2、`docs/GDD.md` §6.1~6.2

## 1. 目标与边界

### M2-A 范围（本里程碑）
1. **`HQ` 机库整备出击（`DeployCo`）与重建冷却**：
   - 第 1 台免费 CO 座驾（`0G`）在 `day >= 3` 解锁；第 2 台免费 CO 座驾（`0G`）在 `day >= 5` 解锁，绑定到队伍己出击的免费座驾次数 `freeSortiesUsed`（`0 | 1 | 2`），保证开局第 1–2 天换席不会卡死首发出击。
   - 座驾部署于己方空置 `hq` 格，`acted: true`，`hp: 100`，基准单位为 `CO_DEFS[coId].vehicleBenchmark`，禁用 `Capture` / `Join` / `Load`。
   - 被击毁后：对应 CO 能量减半、被动/光环立刻失效、若为主将且副将存在则自动晋升副将为主将，且该 CO 进入 `2` 天重建冷却（`coCooldownUntilDay[coId] = day + 2`），后续重建费为 `8,000G -> 12,000G -> 16,000G`。
2. **回合前主副换席（`SwapCo`）**：
   - 仅当 `!hasActedThisTurn && !swappedThisTurn && secondaryCo !== null && activePlayer` 时允许在回合开始阶段切换一次主副席。
3. **全 11 位指挥官数据化面板与确定性规则（`src/core/coRules.ts`）**：
   - 覆盖 `blaze` / `dolly` / `celine` / `noah` / `claudia` / `seven` / `hilda` / `robin` / `cinder` / `cog` / `zero` 的单兵种对标座驾特性与主将存活 D2D。
4. **能量蓄积（`1★ = 9,000G`）**：
   - 承伤获 `100%`（主）/ `50%`（副），造成伤害（仅对敌军单位，不含 `pipe_seam`）获 `50%`（主）/ `25%`（副），座驾本身价值固定按 `13,000G` 核算，其余单位按 `UNIT_DEFS[type].cost`（不受造价折扣影响）。
5. **Option C 3D 纸艺座驾套件与 HUD / 开局选将**：
   - `1.08×` 放大基准车体 + 象牙/琥珀金双层六角勋章底座 + 燕尾指挥旗 + 11 种专属折纸小配件 + 诺亚 3 格风暴 / 灰烬 2 格煤烟光环六角提示圈 + 头顶 `[★]` 金色徽章。
   - 开局选将条（8 位可用 CO 主副双选）+ `《HQ 机库整备单》` 弹窗 + 底角情报卡主副 ★ 槽与 `[换席]` 按钮（`>= 44×44px`）。
6. **`dionysus_v1` AI 适配**：
   - 在 Day 3 / Day 5 优先从空置 HQ 派驻己方座驾，并高权重猎杀敌方指挥官座驾（`18,000G` 战略价值），且在距离场与造价计算中尊重地形、射程与造价修正。

### 延后至 M2-B
- `ActivatePower`（COP / SCOP / Tag Power 主动必杀执行、Tag 额外回合、全屏立绘口号 Cut-in）。

## 2. 确定性规则要点

1. **`getActiveD2dCo(state, playerIndex)`**：仅当 `player.primaryCo` 的座驾目前仍存活于 `state.units`（`unit.isCoVehicle === player.primaryCo`）时返回 `player.primaryCo`，否则返回 `null`。
2. **`getEffectiveTerrainMoveCost` & `getEffectiveUnitMove` & `doesCoGrantZocImmunity`**：由 `pathfinding.ts` 与 `engine.ts` 共源调用，确保预览、高亮与指令校验完全一致。
3. **`previewCombatForecast` & `Attack`**：通过 `computeStrikeModifiers` 计算基础伤害覆盖（多莉打 `pipe_seam ×2`、高射炮打诺亚 `<=60`）、综合攻防修正、幸运值区间（赛文 `-8..18` 且 `>=7` 时 `+25%` 暴击、零号 `9/0` 锁死）、布雷兹反击最低 `80 HP` 下限、罗宾森林受反击 `×0.7`，以及布雷兹近战撞击退/撞墙 `+15 HP` 伤害。
4. **Pure Core 约束**：`src/core/` 与 `src/ai/` 不引入任何 Three.js、DOM、Audio 或非确定性随机数。

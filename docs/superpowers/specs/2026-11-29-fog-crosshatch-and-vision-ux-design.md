# M3-B 进阶视觉：战情手稿战争迷雾、单位视野圈与揭雾折纸动效设计

**日期：** 2026-11-29  
**状态：** 已确认并实施（方案 C + 插件 1 + 插件 2）  
**前置参考：** [fog_visual_comparison.md](file:///C:/Users/J2y/.gemini/antigravity/brain/380b5479-edce-48a1-b5a3-92d93a986604/fog_visual_comparison.md)

---

## 1. 背景与意图（Intent & Why）

当前 M3-B 战争迷雾仅在地面六角砖表层铺设一层 `0.34` 透明度的平铺盖板与 `0.014` 宽的细棕虚线。山地（19 层）、总部（28 层）、电塔（22 层）、城市/工厂（18 层）与森林（11 层）等 3D 卡纸地形直接竖立在盖板上方并保持 100% 饱和度与棚灯高亮，使迷雾区与亮区难以区分，视野边界也易被砖缝与树冠遮断。

本次将其重塑为**「战情手稿（Cartographer Crosshatch Draft）」**视觉语言，并补齐侦察算路预判与揭雾 tactile 反馈。

## 2. 目标、非目标与反目标

- **目标（Goals）**：
  1. **全域三维手稿退色与排线（方案 C）**：迷雾格上的地砖、河道与全部 3D 山脉/森林/建筑模型同步褪为浅原浆牛皮纸/描图纸色系，并叠加基于世界坐标的 45° 钢笔斜线排线（保留雪顶、林冠、屋顶的明度层次与剪影，100% 可辨识地形类型）。
  2. **高对比钢笔双实线视野边界（方案 C）**：在精确的亮/暗六角格交界边上生成微抬的象牙白衬底带、双道暖墨棕（`PAPER_PALETTE.ink` `#3A2A1E`）钢笔实线及六角顶点刻度圆点。
  3. **插件 1 · 个体视野圈与探路新开视野预标**：迷雾局内点选或悬停己方单位（或己方增幅电塔）时，用粉笔象牙 + 青绿点划线外沿框出其有效视野范围；拖拽或悬停预览移动终点时，将可新揭开的迷雾格以柔和象牙内框预标（自动纳入步兵/外骨骼登高 `+2`、罗宾森林 `+1`）。
  4. **插件 2 · `FlapSpring` 揭雾折痕翻散动效**：在同一玩家探索推动视野扩张时，新点亮的格子原位生成带斜线纹路的小牛皮纸六角薄片，由 `FlapSpring` 驱动沿折痕边快速向后翻折淡出，并伴随轻柔 `1.5kHz` 暖噪翻纸声。
- **非目标（Non-Goals）**：不改动 `src/core/vision.ts` 既有的视野距离、森林隐蔽、伏击触发（`UnitTrapped`）或 AI 视野迷雾规则。
- **反目标（Anti-Goals）**：
  - 严禁出现 `#000000` 纯黑阴影或任何全屏模糊雾化滤镜；
  - 严禁远景拉远时产生高频斜线摩尔纹闪烁；
  - 严禁遮挡迷雾下城市、山地、道路与桥梁的战术算路可读性；
  - 严禁热座换手遮帘（`hotseatHandoffOpen`）切换时误触发全图纸片揭雾爆炸。

## 3. 约束（Constraints）

- `src/core/` 与 `src/ai/` 保持 100% 纯函数与确定性，零 DOM / Three.js / Web Audio / `Math.random()` / `Date.now()` 依赖。
- 全部渲染色值统一来自 `src/render/palette.ts`（`PAPER_PALETTE`）。
- 遵循 `AGENTS.md` 渲染验收红线：改动落地后必须通过 `typecheck`、`vitest`、`playwright` 并人工审阅实拍截图。

## 4. 备选方案与选型（Approaches）

| 方案 | 核心特点 | 舍弃/选用理由 |
| --- | --- | --- |
| **方案 A（书桌台灯聚光 + 立体双色和纸封边）** | 迷雾区立体压暗约 55% 成背光暖棕剪影 + 象牙红边和纸条 | 明暗反差极强，但绘本手稿线条感弱于 C；未选 |
| **方案 B（浮空模切棉纸云絮盖牌）** | 格顶悬浮厚云朵纸牌遮盖 | 遮挡底层道路与据点，不利战棋迷雾算路；舍弃 |
| **方案 C（战情手稿斜线排线 + 钢笔双实线，已选）** | 迷雾区全域退为浅牛皮纸手稿 + 45° 抗锯齿钢笔斜线 + 双实线转角刻度边界 | 既与 3D 地形协同响应、一眼分明，又 100% 保留未探索区建筑与地形手账草图质感；叠加 **插件 1 + 插件 2** 兼顾实用性与纸艺手感 |

## 5. 架构与实现要点（Builder Calls）

1. **全域三维手稿着色（`src/render/CardstockMaterial.ts` + `src/render/SceneRenderer.ts`）**：
   - 在 `CardstockMaterialLibrary` 共享 uniform 中加入 `uFogMaskTex`（`cols × rows` `RGBAFormat`/`RedFormat` `NearestFilter` `DataTexture`）、`uFogBoardParams`（格数 `cols, rows` 与 `HEX_RADIUS`）与 `uFogEnabled` 开关；通过棋盘 `worldXZ -> pointy-top 轴向取整 (col, row)` 判定当前片元是否位于迷雾格内，且仅作用于棋盘区域内的地形地砖与 3D 地形模型（单位立牌与桌外木框不采样迷雾）。
   - 片元进入迷雾格时：将原漫反射色按亮度映射为浅原浆牛皮纸调色板（保底维持明暗阶梯，雪山顶更浅、松林与屋檐略深），并按世界坐标 `(wx + wz) * freq` 叠加双级（45° 主排线 + 疏距副排线）`fwidth` 抗锯齿钢笔斜线；同时随相机距离 `smoothstep` 平滑衰减斜线对比度以消除远景摩尔纹。
2. **钢笔双实线视野边界（`src/render/HexBoardMeshBuilder.ts`）**：
   - 保留 `overlay.fogCoords` 交界边计算，升级为三层复合几何：`y + 0.002` 象牙白加宽衬底带（`#FBF6EA`）+ 内外双道 `PAPER_PALETTE.ink`（`#3A2A1E`）钢笔细实线 + 六角顶点刻度小圆点（全数标记 `skipGtao = true` 防边缘黑框）。
3. **插件 1 · 个体视野圈与探路新开视野预标（`src/core/vision.ts` + `src/ui/App.tsx` + `src/render/HexBoardMeshBuilder.ts`）**：
   - 在 `src/core/vision.ts` 新增纯函数 `computeUnitVisionDisc(state, unit, atPos?)`：按 `getEffectiveUnitVision(state, { ...unit, pos: atPos })` 返回给定站位可见六角格坐标集（复用于玩家当前点选/悬停单位或己方电塔）；移动预览悬停某终点 `dest` 时，差分计算 `visionDisc(dest) \ currentVisibleTiles` 作为新揭迷雾格列表。
   - 在 `HexBoardMeshBuilder.ts` 将单元视野外沿边绘制为粉笔象牙 + `PAPER_PALETTE.riverLine` 青绿细点划线环，将可新揭开格绘制为柔和象牙点划内框。
4. **插件 2 · `FlapSpring` 揭雾折纸消散（`src/render/SceneRenderer.ts` + `src/audio/SoundBank.ts`）**：
   - `SceneRenderer` 记录上次渲染时的正常对局玩家归属与 `fogKeys` 集合；仅当 `lastFogViewer === state.activePlayer` 且 `!hideAllForHandoff` 且原迷雾格转为可见时，批量生成带斜线纹路的浅牛皮纸六角盖片（单批上限 `28` 片，按传播中心错相延迟 `0 ~ 0.14s`），使用 `FlapSpring` 从平铺 `1 -> 0` 向上翻起收折并在动画末段透明淡出后销毁，并触发柔和短促的暖噪翻纸声。

## 6. 验收方式（Verification）

- `npm.cmd run typecheck` 通过；
- `npx.cmd vitest run --maxWorkers=2 --testTimeout=15000` 补充并全数通过 `computeUnitVisionDisc` 纯函数单测；
- `npx.cmd playwright test` 全数通过，并用 `read_file` 实拍检视 `qa/screenshots/m3b-fog-outpost-1280x720.png` 与单位移动预标截图，核验迷雾排线、双实线边界、3D 山林同步褪色与零 `#000000` 纯黑。

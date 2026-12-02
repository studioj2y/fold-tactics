# 架构与设计规格：Welcome Page（浅景深全地形巡礼开场 + 定制多层折纸 SVG 立体徽标）

- **日期**：2026-12-01
- **状态**：草案待审（已完成视觉方案 A 与 3D 架构路径 1 选型，等待设计文档终审批准）
- **关联文档**：`docs/ART_STYLE.md`、`src/render/SceneRenderer.ts`、`src/render/MacroPostPipeline.ts`、`src/render/CardstockDioramaBuilder.ts`、`src/ui/TitleScreen.tsx`、`src/ui/App.tsx`

---

## 1. 意图与背景（Intent & Why）

为《折页战记》（`Foldout Tactics`）构建更具仪式感的主机级“Press Start”开场欢迎页（Welcome Page）：

1. **首屏沉浸式视觉锚点**：当前根路径 `/` 直接停留在 `1×` 远景静止立体书与左侧 `308px` 书签主菜单上，且现有 `diorama` 样片仅覆盖山林、水彩河拱桥、工厂与总部。改为首屏先以微距浅景深镜头沿闭环曲线平滑平移巡礼整本全地形立体书，居中浮现醒目高冲击力的定制折纸大徽标与「点击任意处翻开战记」提示，在玩家进入菜单前率先立住“微距纸艺六角战棋”的美术辨识度。
2. **一镜到底的开书转场与自然音效解锁**：利用浏览器首屏“点击开始”这一必要交互，自然完成 WebAudio 音频解锁并在点击瞬间播放翻纸音效；随后无需重建 3D 场景，同一个摄影机在约 `0.8s` 内从微距特写丝滑拉远定格至整本立体书全景，同时滑出现有的四入口书签主菜单。

---

## 2. 目标、非目标与反目标（Goals, Non-Goals & Anti-Goals）

### Goals
1. **专用 `12×8` 全地形浓缩立体书舞台（`welcome_book` 模式）**：新建 `src/render/WelcomeDioramaBuilder.ts`，将全游 14 种 `TerrainId`（`plain`、`road`、`river`、`mud`、`drawbridge`、`mountain`、`forest`、`city`、`factory`、`airport`、`com_tower`、`hq`、`pipe_wall`、`pipe_seam`）与代表性动态纸艺单位（`LEV`、`WLK`、`LT`、`HOV`、`HOW`、`KAT`、`FLK`、`GUN`、`INF`、`EXO`、`SUP`）紧凑编排进同一本摊开立体书，并保持零地面战术格子叠加（不显示蓝色可移动格、黄色路径箭或红虚线 ZOC）。
2. **纯函数闭环巡礼轨线 + 强化浅景深散景**：新增纯函数模块 `src/render/attractTour.ts` 驱动平滑闭环 Catmull-Rom 镜头巡礼（低俯角 + 微距缩放 + 轻柔偏航），升级 `MacroPostPipeline.ts` 支持 `attractWeight ∈ [0, 1]` 动态窄景深散景，并在 `SceneRenderer.ts` 中支持点击开始后约 `0.8s` 的“一镜拉远”无停顿回正。
3. **定制多层折纸 SVG 立体徽标与两段式首页交互**：新增 `src/ui/WelcomeEmblem.tsx` 绘制高精度多层矢量折纸徽标（方案 A），并将 `TitleScreen.tsx` 升级为两段式（`welcome` 欢迎态 → `menu` 主菜单态），支持点击画面任意处、键盘 `Enter`/`Space` 触发入场、右上角独立静音开关、WebAudio 音效解锁及桌面（`1280×720`）/ 手机横屏（`844×390`）零溢出响应式适配。

### Non-Goals
- 本需求**不修改** `src/core/` 与 `src/ai/` 任何对局规则、数值或 AI 推演逻辑。
- 本需求**不改动** `/?view=diorama` 陈列模式（保留 M0/G2 样片构图、红蓝对峙与战术叠加演示，以免影响既有陈列页视觉基线）以及 `/?view=catalog` 纸艺图鉴页。
- 本需求**不改变**进入 `menu` 态后的四入口书签主菜单按钮结构（战役模式 / 遭遇战 / 立体书 / 纸艺图鉴）。

### Anti-Goals（技术能跑也算失败）
- 玩家在当前会话中从战役/遭遇战选单、对局中或立体书/图鉴点击「返回首页」时，**严禁**再次用 Welcome Page 拦路（必须直达 `menu` 书签主菜单）。
- 主标题**严禁**使用未经几何层次雕琢的普通放大系统字体；全 UI 严禁出现 `#000000` 纯黑与任何 Unicode emoji 字符（仅使用 SVG 矢量图标）。
- 从 `welcome` 点击进入 `menu` 时，**严禁**触发 3D WebGL 场景销毁重建或画面闪断（必须复用同一 `welcome_book` 场景完成一镜拉远）。
- 在 `1280×720` 与 `844×390` 视口下严禁出现 `.touch-btn` 溢出或徽标贴边裁切。

---

## 3. 工程与设计约束（Constraints）

1. **调色板单一来源**：所有 3D 材质、SVG 徽标与 CSS 样式必须引用 `PAPER_PALETTE`（`src/render/palette.ts`）或 `--paper-*` 变量（`src/style.css`），禁止 `#000000`。
2. **纯函数与 DOM 解耦**：巡礼样条曲线采样、周期连续性计算与转场权重衰减逻辑写入纯 TypeScript 模块 `src/render/attractTour.ts`（不依赖 `window`、`document` 或 Three.js 全局对象），供 Vitest 在纯 Node 环境校验。
3. **URL 与 E2E 兼容入口**：
   - 当 `shouldStartOnTitle()` 为真且 URL 未携带 `?skip_welcome=1` 时，首页默认处于 `welcomeOpen = true, titleOpen = true`（`welcome` 欢迎态）。
   - 新增 URL 参数 `?skip_welcome=1` *(设计调用 / Builder Call)*：在 `/` 直接跳过开场进入 `menu` 书签主菜单，便于快捷调试或直达测试。
   - 既有 `?map=...`、`?autostart=1`、`?view=diorama`、`?view=catalog` 维持原有直通行为不变。

---

## 4. 方案对比与选型记录（Approaches）

| 维度 | 选定方案 | 备选方案与淘汰理由 |
| :--- | :--- | :--- |
| **前景排版与衔接** | **方案 A（居中定制 SVG 多层折纸徽标 + 两段式一镜拉远）** | 淘汰 **方案 B（一段式替换旧书签卡）**——会挤压立体书全景留白；淘汰 **方案 C（左下规整画册留白）**——偏安静摄影感，不如方案 A 与《折页战记》热血指挥官交锋气质契合。 |
| **3D 背景舞台** | **路径 1（定制 `12×8` 全地形浓缩立体书 `welcome_book` + 闭环巡礼）** | 淘汰 **路径 2（多关卡轮播叠化）**——重建 WebGL 棋盘有卡顿且点击无法一镜拉远；淘汰 **路径 3（直接复用旧样片）**——缺少空港、管廊、通讯塔、泥沼、城市 5 类特色地形。 |

---

## 5. 核心设计细则（Confirmed Design & Builder Calls）

### 5.1 专用 `12×8` 全地形浓缩立体书（`src/render/WelcomeDioramaBuilder.ts`）

- 在 `SceneRenderer.ts` 的 `SceneViewMode` 联合类型中新增 `'welcome_book'`（既有 `'match' | 'diorama' | 'catalog'` 保持不变）。
- 新增 `buildWelcomeBookShowcase(...)` 构建函数，复用 `buildHexPopUpBookBoard`（`includeDeskProps: true`、`overlay` 全空数组隐藏移动/攻击/路径/ZOC 覆盖层）与 `buildCardstockTerrainProp` / `buildCardstockUnitModel`：
  - **12×8 四大生态分区编排** *(设计调用 / Builder Call)*：
    1. **西北工业群山带**：连绵 `mountain` A/B 雪峰、`pipe_wall` 与 `pipe_seam` 形成的黄铜管廊防线、冒烟 `crimson` 工厂（`factory`）及周边护卫机甲（`WLK`、`LEV`）。
    2. **中央水彩河谷与泥沼渡口**：贯通南北的连续下沉水彩河（`river`）与跨河 3D 象牙拱桥（`drawbridge`），南端河湾过渡至湿润泥沼（`mud`）配涉水气垫坦（`HOV`），两岸由牛皮纸公路（`road`）与多阵营/中立城市（`city`）串联。
    3. **东北林海与通讯高塔**：连片落叶/松柏森林（`forest` A/B）、高耸的碧翠阵营通讯塔（`com_tower`）以及林间伏击与炮兵阵位（`LT`、`HOW`、`KAT`、`INF`）。
    4. **东南云端空港与总部要塞**：琥珀/蔚蓝云端空港（`airport`）停机位配悬停微微起伏的武装炮艇（`GUN`）、防空车（`FLK`），以及蔚蓝总部要塞（`hq`）配补给车/外骨骼步兵（`SUP`、`EXO`）。
  - 保留工厂蒸汽烟雾漂浮、水面波纹顺流漂移与悬停单位呼吸动画，不额外加载重型粒子以保障首屏高帧率。

### 5.2 闭环微距巡礼轨线、浅景深加强与一镜拉远（`src/render/attractTour.ts` + `MacroPostPipeline.ts` + `SceneRenderer.ts`）

1. **纯函数闭环巡礼样条（`src/render/attractTour.ts`）**：
   - 定义 `AttractCameraPose`（`panX`, `panZ`, `zoomFactor`, `pitchDeg`, `yawDeg`）及导出函数 `sampleAttractCameraPose(elapsedSec: number)`。
   - 使用周期闭合 Catmull-Rom 样条串联 6 个景观航点，完整巡礼周期 `ATTRACT_TOUR_PERIOD_SEC = 24` *(设计调用 / Builder Call)*：
     - 依次平稳滑过：西北群山工厂与黄铜管廊 → 中央水彩河拱桥 → 南湾泥沼气垫涉渡 → 东南云端空港与悬停炮艇 → 东南总部与公路城市 → 东北林海与通讯高塔 → 回到西北起点实现 $C^0$/$C^1$ 无跳变闭合循环。
     - `zoomFactor` 保持在 `[2.65, 2.88]` 范围（微距特写倍率）、`pitchDeg` 在 `[36, 39]` 低俯角漫游、`yawDeg` 在 `[-6.5, +6.5]` 轻柔偏航摆动，避免大幅急转造成眩晕。
2. **微距浅景深加强与转场平滑衰减（`MacroPostPipeline.ts`）**：
   - `MacroPostPipeline` 增加 `attractWeight`（默认 `0.0`，欢迎态为 `1.0`），并在 `updateFocus(focalDistance, zoom, near, far, attractWeight)` 中对焦内深度带与最大散景半径做线性混合 *(设计调用 / Builder Call)*：
     - 当 `attractWeight = 1` 时：`focusDepthRange = 0.42`、`cocRamp = 0.85`、`maxBlurPx = 9.2`，突出前景与远景圆斑散景、焦平面锁定在画面中心掠过的纸艺模型；
     - 当 `attractWeight = 0` 时：完整恢复现有的常规 `depthRange`（`1.68 ~ 1.95`）、`ramp`（`1.75 ~ 1.85`）与 `maxBlurPx = 6.8`，不影响立体书展示与对局锐度。
   - **窄屏兜底（`width < 960`）**：现有 `MacroPostPipeline` 在宽度 `< 960px` 时关闭 WebGL 移轴通道；在 `.welcome-screen` 叠层内叠加一层轻量 CSS 上下边缘柔焦遮罩 `.welcome-edge-bokeh`（仅对顶部 20% 与底部 22% 施加 `backdrop-filter: blur(2.6px)`，点击进入 `menu` 时随标题淡出），保证手机横屏同样具备清晰的浅景深画幅感。
3. **`SceneRenderer` 巡礼状态与一镜拉远衔接**：
   - 新增状态开关 `attractActive: boolean`、`attractElapsedSec: number`、`attractBlend: number` 以及控制接口：
     - `setWelcomeAttractMode(active: boolean, snap = false)`：开启时在 `tick` 中直接从 `sampleAttractCameraPose` 更新目标相机姿态并缓慢逼近 `attractBlend -> 1`，期间屏蔽鼠标拖拽平移、滚轮缩放与 `Q/E/R/P` 视角快捷键，仅保留极轻微（`0.35×`）鼠标视差；
     - `exitWelcomeAttractToMenu(targetPanX: number, targetPanZ: number, targetZoom: number)`：关闭 `attractActive`，保留当前瞬间所在的微距巡礼相机坐标与角度，把目标切换至 `menu` 机位（桌面 `>= 820×460` 为 `panX = -1.45, panZ = 0.04, zoom = 1`；小屏为 `0, 0, zoom = 1`；`pitch = 46°`、`yaw = 0°`），并让镜头阻尼速率略作放缓（从微距快速滑回全景耗时约 `0.8s`，即每秒指数衰减权重 `~4.6`，并在稳定后自动恢复常规 `14` 阻尼），实现无黑屏、无场景重建的一镜拉远效果 *(设计调用 / Builder Call)*。

### 5.3 定制多层折纸立体徽标与两段式 `TitleScreen`（`src/ui/WelcomeEmblem.tsx` + `TitleScreen.tsx` + `App.tsx` + `src/style.css`）

1. **`src/ui/WelcomeEmblem.tsx` 矢量折纸徽标规格** *(设计调用 / Builder Call)*：
   - 采用响应式内联 `<svg viewBox="0 0 760 236">`，全部颜色来自 `PAPER_PALETTE` 同源十六进制（禁用 `#000000`）：
     - **底层折纸双翼绶带**：对称折叠牛皮纸燕尾绶带与六角形几何角徽（`#c9a87c` 主面 + `#a9845a` 暗折面 + `#6b5444` 虚线折痕 + `#d9a441` 黄铜铆钉点缀）。
     - **顶沿斜印英文火漆条**：微倾 `-2.5°` 的朱砂红印章条 `FOLDOUT TACTICS`（`#b8342a` 底、`#fbf7f0` 字、`#3a2a1e` 描边与硬投影）。
     - **居中高冲击力错落四字纸牌**（`折` `页` `战` `记`）：四个独立模切圆角方牌分别带 `-3.5° / +1.8° / -1.8° / +3.2°` 微弧张力错位排布；每枚纸牌具备底/侧 `6px` 厚度挤出投影（`#3a2a1e` + `#a9845a`）、`4px` 象牙白模切宽边（`#fbf7f0`）、左上/右下斜切折痕双色纸面（`#fbf7f0` / `#f4ebdd`），以及粗重极具冲击力的立体字形（以醒目矢量字形叠加暖纸描边与立体折面，确保任何系统字体缺失环境下也能稳定呈现锋利冲击力）。
     - **下缘折角副标条**：象牙纸签承载 `微 距 纸 艺 六 角 战 棋`。
2. **两段式 `TitleScreen` 状态流转（`src/ui/App.tsx` & `src/ui/TitleScreen.tsx`）**：
   - `App.tsx` 新增 `welcomeOpen` 状态（初始值为 `shouldStartOnTitle() && !readSkipWelcome()`）。
   - 当 `titleOpen === true` 时，`frameTitleStage(renderer)` 加载 `'welcome_book'`；若 `welcomeOpen === true` 调用 `renderer.setWelcomeAttractMode(true, true)` 立即进入微距巡礼初始帧，若为 `false`（如带 `?skip_welcome=1` 或局内点 `返回首页`）则直接调用 `renderer.setWelcomeAttractMode(false)` 并定格 `menu` 全景机位。
   - **`TitleScreen` 两态渲染与交互**：
     - 右上角 `[data-testid="title-audio-btn"]` 按钮在 `welcome` 与 `menu` 两态下始终固定于右上角，点击时调用 `e.stopPropagation()`，只切换静音不触发欢迎页退场。
     - **`welcomeOpen === true`**：渲染全屏点击容器 `[data-testid="welcome-screen"]`（`role="button"` / `aria-label="点击翻开折页战记"`），上区居中挂 `[data-testid="welcome-emblem"]`，画面中段完全透空让巡礼山林桥梁穿行展示，下区居中挂带轻柔呼吸动画的折叠纸签 `[data-testid="welcome-start-prompt"]`（「点击任意处翻开战记」）。点击任意非静音区或按 `Enter` / `Space` 后：解锁音频播放 `'paper_flap'` + `'ui_stamp'`，调用 `onEnterFromWelcome()` 将 `welcomeOpen` 置为 `false` 并触发 `renderer.exitWelcomeAttractToMenu(...)`。
     - **`welcomeOpen === false`**：`.welcome-screen` 播放 `320ms` 上浮淡出退出（或卸载前保持过渡可见性，简化实现可在两态均存在 `title-screen` 根容器内分别做 `opacity/transform` CSS 过渡，确保 `menu` 态接管指针点击、`welcome` 态退场无阻塞），既有 `.title-card` 书签主菜单自左侧弹性滑入（`delay ~200ms` 配合镜头拉远节奏）。
     - `goToTitleScreen()` 固定设置 `setWelcomeOpen(false)` 与 `setTitleOpen(true)`，确保游戏内或立体书/图鉴返回首页直接进入主菜单。
3. **响应式布局约束（`@media (max-height: 500px)` 与竖屏守卫）** *(设计调用 / Builder Call)*：
   - 在 `844×390` 等窄高横屏下，`.welcome-screen` 内边距收紧至 `10px 16px 12px`，`WelcomeEmblem` 最大宽度限制为 `min(430px, 68vw)`，底部提示纸签缩小高度与字距（仍保证单行零溢出），确保画面中央至少保留 45% 以上视野欣赏 3D 巡礼地形。
   - `@media (orientation: portrait)` 继续隐藏 `.title-screen`（含 `.welcome-screen`），显示「请旋转设备至横屏游玩」守卫卡。

---

## 6. 测试与视觉验收标准（Verification Plan）

1. **纯函数单元测试（`tests/render/attractTour.test.ts`）**：
   - 验证 `sampleAttractCameraPose(0)` 与 `sampleAttractCameraPose(ATTRACT_TOUR_PERIOD_SEC)` 位置/缩放/角度无缝衔接（差值 `< 1e-4`），以及巡礼期间各输出值在安全包围盒与合理景深区间内。
2. **TypeScript 与构建验证**：
   - `npm.cmd run typecheck`、完整 Vitest 单测与 `npm.cmd run build` 均退出码 `0`。
3. **Playwright E2E 与真实截屏走查（`tests/e2e/visual.spec.ts` `title-screen-and-zero-button-overflow`）**：
   - 根路径 `/` 默认呈现 `[data-testid="welcome-screen"]`、`[data-testid="welcome-emblem"]`、`[data-testid="welcome-start-prompt"]`，而 `.title-card` 尚不可点击进入；
   - 连续等待多帧，验证巡礼期间画布正常推进且 `0` 控制台/页面错误；点击右上 `[data-testid="title-audio-btn"]` 仅切换静音文案，不关闭欢迎页；
   - 在 `1280×720` 与 `844×390` 均断言零 `.touch-btn` 溢出并拍摄 `qa/screenshots/welcome-page-1280x720.png` 与 `qa/screenshots/welcome-page-mobile-844x390.png`；
   - 点击 `[data-testid="welcome-screen"]` 后，等待约 `0.9s` 验证丝滑进入主菜单态（`title-campaign-btn`、`title-skirmish-btn`、`title-diorama-btn`、`title-catalog-btn` 可见且无溢出），并验证从选单进入立体书后再点「返回首页」直接回主菜单、不再重弹欢迎页。
   - 使用 `read_file` 肉眼审阅新拍摄的桌面与手机横屏迎宾页截图。

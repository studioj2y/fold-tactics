# 《钢铁层叠：双重轰鸣》美术规范圣经（Art Style Bible）v1.0 · 手工立体书沙盘

> 本文档定义 **Project: IronStack** 的 v1.0 **手工折叠纸艺立体书沙盘（Pop-Up Book Diorama）** 与 **战情手账（Tactical Field Journal）** 美术规范，涵盖长焦微缩镜头与抗遮挡拾取标准、棉花纸调色板约束、四层物理立体舞台、`#00A8E8` 纯 Pillow 抠像管线、立绘规范与视觉 QA 验收清单。后续渲染、立牌母版与 UI 制作均以此为准。

---

## 1. 长焦微缩镜头与三层抗遮挡拾取（Camera & Anti-Occlusion Spec）

* **短边基准 / 长焦投影**：使用 `PerspectiveCamera(26°, aspect, 0.5, 160)`，抗锯齿开启（`antialias: true`），`SRGBColorSpace`，设备像素比限制在 `min(devicePixelRatio, 2)`，配合 `LinearMipmapLinearFilter` 与 `anisotropy = 4` 保留绵纸纤维质感与顺滑边缘。
* **正交基准偏航 + ±8° 探视角**：
  * **默认 `DEFAULT_YAW_DEG = 0°`**（正南朝北正放，立牌正面向玩家，消除斜轴透视下前排建筑屋顶横扫遮挡后格的问题）。
  * 按 `Q / E` 切换 **`±8°` 轻探头斜视**（可看清纸片厚层侧缘与建筑后侧间隙），按 `R` 或设定内「归正」键一键回正至 `0°`。
  * 配合指针轻视差（`±2.4°` 偏航 / `±1.4°` 俯仰微动）营造桌游实景呼吸感。
* **陡峭双俯角切换（Dual Pitch）**：
  * 默认 **`46°` 桌面立体书斜俯视**（比旧版 `40°` 更陡，显著压低建筑向北投影占格，同时保留 `~22°` 立牌立面立体感）。
  * 按 `V` 键或点击 HUD 俯角键平滑切换至 **`58°` 战情全盘俯视**（便于密集战线算路与查格）。
* **自适应缩放档位（Zoom `1× / 2× / 3×`）**：
  * `1×` 完整收纳整本摊开立体书 + 桌沿便签/标签道具（桌面 `?view=diorama` 与手机横屏默认值）；
  * `2×` 为桌面常规战术视距；`3×` 近距微缩特写。
* **三层抗遮挡拾取 + Dual-South Cardstock Peek（`52%` 无重影半透）**：
  * **Layer A**：进入选移动/射程/空投等指令态时默认直穿书拱六角地面交点反算 `worldToHex`，仅对高空 `GUN` 单位保留合法目标 3D 网格命中例外；
  * **Layer B**：建筑无高位碰撞盒，`idle` 态直接对单位真实 3D 网格射线拾取，配合后排六角中心半径 `<= 0.34` 核心足迹保护；
  * **Layer C（Dual-South Cardstock Peek）**：当建筑/山林位于任意未搭载单位南侧 `SW / SE`（`gy + 1`）时，以 `createDualPassPeekClone` 双 Pass 统一深度外壳渲染 **`52%` 均匀半透** 并同步减弱脚底接触影，杜绝内部 X 光叠加重影。

---

## 2. 战情手账调色板（`PAPER_PALETTE` · 单一来源 `src/render/palette.ts`）

全渲染与 HUD **严禁使用冷灰与纯黑 `#000000`**，所有阴影与描边统一使用暖墨棕 `#3A2A1E`。

### 2.1 纸张、桌台与水彩手账基色

| Token | 色值 | 用途 |
| :--- | :---: | :--- |
| `deskWood` / `deskWoodDeep` | `#E8DAC3` / `#D7C3A5` | 工作室暖橡木桌面底色与渐晕 |
| `cream` / `creamAlt` | `#F4EBDD` / `#EFE4D2` | 绵纸书页、棋盘平地棋盘格、中性建筑墙体 |
| `ivory` | `#FBF7F0` | 立牌 `3px` 模切白边、山脊雪顶、烟云、情报卡底面 |
| `kraft` / `kraftDeep` | `#C9A87C` / `#A9845A` | 牛皮纸立牌插槽底座、卷纸炮管、价签 |
| `mud` / `river` / `riverLine` | `#BA9E7A` / `#CBE4E2` / `#98C4C2` | 水彩河道（含手绘双线波纹）与浅泥沼 |
| `ink` / `stampRed` | `#3A2A1E` / `#B8342A` | 钢笔墨线、印章描边、朱砂「结束回合」印泥 |
| `washiReach` / `washiAttack` / `washiPath` | `#6E8B4E` / `#D4646A` / `#E8C14A` | 半透明和纸胶带移动范围、瞄准十字靶、手绘路径箭 |
| `stickyYellow` | `#F6EBB5` | 伤害预估便利贴、卸载提示条 |

### 2.2 五大阵营低饱和水粉纸色板

| 阵营 | 暗部 `dark` | 基色 `base` | 亮部 `light` |
| :--- | :---: | :---: | :---: |
| `crimson`（绯红联邦 · 陶土红） | `#9B3B37` | `#C85652` | `#E07E78` |
| `azure`（蔚蓝同盟 · 灰调钴蓝） | `#3B5F7E` | `#5882A6` | `#86ACC9` |
| `amber`（琥珀共和 · 芥末铬黄） | `#AD7C22` | `#D9A441` | `#ECC46B` |
| `verdant`（苍翠议会 · 抹茶鼠尾草绿） | `#325D3C` | `#4C8258` | `#78AD82` |
| `soot`（煤烟辛迪加 · 紫灰墨兰） | `#54446A` | `#7A6892` | `#A291B8` |

---

## 3. 四层物理立体书舞台架构（Pop-Up Stage Architecture · Stage B 全真 3D 版）

1. **Layer 0 · 细直橡木桌面与微拱精装书壳**：`createAshDeskDataTexture()` 铺设 `512×512` 6 拼板细直橡木台面，居中摆放含中缝微凹与层叠切口的双页微拱立体书，桌沿点缀 3D 牛皮吊牌、金属曲别针、方格和纸胶带、拍立得相框，并经 `MacroPostPipeline` 提供全分辨率 G-Buffer 手账墨线/折痕线、半分辨率 `GTAOPass` 与真深度 16-Tap 圆盘景深。
2. **Layer 1 · `3mm` 倒角厚卡纸六角拼块与水彩河道**：`HexBoardMeshBuilder.ts` 拼装暖墨棕砖缝底衬、带 `#FBF7F0` 纸芯切边的 `3mm` 倒角六角拼块、光滑 Bezier / 内倒角牛皮纸公路、跨河 `#`/`drawbridge` 立体拱桥、下沉 `#99C7C5` 水彩河床与三层浅滩/颜料沉边/扇贝白沫岸线，并通过 `updateRiverAnimItems()` 驱动双相位顺流双 V 波纹漂移与沿岸白沫微幅呼吸（全模式同步播放、`skipGtao = true`），以及和纸/朱砂红 ZOC 虚线环/2.5mm 3D 路径带。
3. **Layer 2 · 全真 3D 折叠卡纸地形与同地形桥接**：`CardstockModels.ts` 构建含蓝灰群山（同邻接鞍部连绵桥接）、4 阶苔藓大型森林（同邻接过渡树冠）、城市/铸造厂/空港/增幅电塔/HQ/管线城墙/管线接缝/泥沼全 `14` 种地形；占领与单位进驻时建筑自动退居后半格让出前院，山峰筑出观景崖台、森林让出中央苔地。
4. **Layer 3 · 双轴转向 3D 折叠兵棋单位**：`CardstockModels.ts` 补齐全 `12` 兵种（支持 `5` 阵营着色、`INF`/`EXO` 按可视 HP 摆出 `1~3` 剪影小兵、`acted` 暖棕褐降亮），`SceneRenderer` 按 `unitId` 持久化 `{ hullYaw, turretYaw }` 实现车身与炮塔分离 `6` 向转向；`PaperFxPool.ts` 负责六角跳格弧线、后坐力、奶油纸烟团与彩色纸屑爆散。既有 `PAPER_MANIFEST` 2D PNG 保留作征用单内印刷缩略图。

---

## 4. `#00A8E8` 纸艺抠像流水线（`tools/paper_pipeline/`）

* **运行环境**：基于 Python 3.10 + `Pillow`（`PIL`），可按需使用 `numpy` 加速大图抠像、去溢色（despill）与纸纹处理。
* **执行命令**：`npm.cmd run paper:build`（读取 `assets/paper_raw/{terrain,units}/`；若母版未齐备则自动采用内置纯 Pillow 折叠卡纸模切兜底并生成完整 `public/assets/paper/**` 与 `src/generated/paperManifest.ts`，支持 `--contact-sheet <path>` 拼图质检与 `--self-test` 自测）。
* **先镜像后重光**：面向左侧 `_left` 单位先做水平翻转，再统一打左上 `3200K` 高光斜边、右下 `#3A2A1E` 折痕暗部、`3px #FBF7F0` 模切白边与冷压棉纸纹理。
* **提示词库**：见 [PAPER_ASSET_PROMPTS.md](PAPER_ASSET_PROMPTS.md)。

---

## 5. 指挥官立绘规范（CO Portrait Spec · 方案 C 定稿）

采用 **方案 C · 模切白边 · 日式绘本水彩剪纸立牌** 风格，与 3D 折叠卡纸立体书沙盘共享同一手工桌游工艺语言——温和圆润的绘本比例、暖墨棕 `#3A2A1E` 钢笔线（**零 `#000000` 纯黑**）、透明淡水彩笔触、角色外圈 `4mm` 象牙白 `#FBF7F0` 模切卡纸白边与柔和纸片投影，落于带轻度冷压纤维纸纹与阵营水彩洗痕的 `#E8DAC3` 暖橡木牛皮纸底，严禁出现任何文字或水印。

| 类型 | 尺寸 | 用途 |
| :--- | :---: | :--- |
| 单母版立绘（Master） | `1024 × 1024`（管线输出 `512 × 512`） | 开局选将、战地拍立得槽、3:1 必杀横幅裁切复用 |

完整风格定义、11 位 CO 的单母版出图指令与管线叠层规范见 [PORTRAIT_BRIEF.md](PORTRAIT_BRIEF.md)；正式母版存放于 `assets/portraits_raw/<coId>.jpg`，经 `npm.cmd run paper:build` 自动叠加统一冷压纸纹与淡彩洗痕后输出 `public/assets/portraits/<coId>.png` 并自动注册到 `AVAILABLE_CO_PORTRAITS`。

---

## 6. 视觉 QA 检查清单（Visual QA Checklist）

### 6.1 自动化硬性指标（`tests/e2e/visual.spec.ts`）
* 画布非纯底色：非桌面底色（`#E8DAC3` ±10 容差）像素占比 `≥ 15%`。
* 色彩层次充足：截取画面去重颜色数 `≥ 32`。
* 阵营色存在性：画面包含足够的陶土红/朱砂印红高饱和像素（`R > 155, G < 115, B < 110` 且像素数 `≥ 20`）。
* 抗遮挡回归：被 `Factory (1,1)` 遮挡的后排格 `(1,0)` 单位可通过点击立牌上躯干直选，且不误触建筑造兵框。
* 运行时零报错：控制台 `console.error` 与 `pageerror` 严格为 `0`。
* 移动端横屏与竖屏保护：`844×390` 下 `.match-top-left` 与 `.match-top-right` 互不重叠、设定卡不超过 `390px` 底缘；`390×844` 下 `.portrait-guard` 可见且 `.match-hud` 隐藏。

### 6.2 人工目视审查项
* 立体书纸张折痕、棉纸底色 `#E8DAC3 / #F4EBDD`、和纸高亮条与朱砂「结束回合」印章观感温润协调，无生硬灰黑 UI 割裂。
* 12 兵种与 14 地形剪影在 `46°` 默认视距下一目了然，`INF` 三小兵、`LT` 炮管、`HOW` 仰角火炮与建筑阵营屋顶色鲜明好认。
* 后排单位触发前方建筑 `52%` Cardstock Peek 半透效果自然平滑，无双层透明穿模重影。
* 立绘按 [PORTRAIT_BRIEF.md](PORTRAIT_BRIEF.md) 第 7 节验收。

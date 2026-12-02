# 《钢铁层叠：双重轰鸣》微距精工 3D 纸艺立体书 × 尖顶六角与硬控制区总设计文档

> **状态**：已确认（2026-11-27 用户拍板 · Route A + Approach 1 分阶段推进）  
> **关联规则设计**：[2026-11-26-hex-grid-zoc-design.md](2026-11-26-hex-grid-zoc-design.md)（其尖顶 `Odd-R` 六角数学、纯兵种 `exertsZoc`、地图审计与 `GDD` 序章 `0-1 ~ 0-3` 教学规范 100% 沿用并合入本总设计）  
> **实施约束**：`src/core/` 与 `src/ai/` 零 DOM / Three.js / `Math.random` / `Date.now`；全渲染引用 `src/render/palette.ts`（`PAPER_PALETTE`）；零 AI 生成 CO 人像立绘；先前烘焙之 2D PNG 资源保留作征用单内印刷缩略图，不再用作棋盘 2D 纸片立牌。

---

## 1. 设计意图与核心问题（Intent & Why）

1. **彻底消除首轮 3D 样片的“低模塑料积木感”**：仅靠 `MeshStandardMaterial` + 平行光硬阴影会因**缺少接缝环境光遮蔽（AO）、UV 拉伸导致棉纸肌理失效、缺少象牙白纸芯切边、方块直拼与平整地面留白过多**而显单薄简陋。本轮通过**世界空间三平面粗棉浆纸纹 Shader + 预烘焙顶点折痕 AO + 预制双层接触软影 + 3mm 倒角厚卡纸六角拼块 + GTAO/微距移轴摄影后处理**，让棋盘在任意视角与微距近景（`3×`）下均呈现出《手工艺摄影棚实拍微缩纸模》的厚实肌理。
2. **让六角地形与真 3D 自由转向一次性合一**：在正式落地尖顶六角格（Pointy-Top `⬢`）时同步完成 3D 化改造——单位可沿六角 `6` 个方向（每 `60°` 间隔）真实旋转炮塔与车身朝向，彻底告别 2D 纸片左右翻转生硬感；同时也避免先画 2D 六角画布再推倒重做 3D 六角砖的返工。
3. **两步门禁可控落地**：**阶段 A（Gate G2）**先在 `?view=diorama` 构建「微距精工 3D 纸艺 × 六角拼块样片」交由用户 `1×` 宏景与 `3×` 特写验收质感；质感过关后再启动 **阶段 B（Full Rollout）**，补齐全 12 兵种 + 14 地形 3D 建模并接通 Core 尖顶六角寻路、纯兵种 Hard ZOC、红虚线印章、3D 立体路径箭与全量 E2E。

---

## 2. 目标、非目标与禁止事项（Goals, Non-Goals & Anti-Goals）

### Goals
* **纸艺材质着色管线（`src/render/CardstockMaterial.ts`）**：基于 `MeshStandardMaterial.onBeforeCompile` 注入**世界空间三平面重颗粒冷压棉浆纸纹（Triplanar Grain Normal/Bump + Roughness 扰动）**，消除侧壁拉伸；加入**距离自适应浅白纸芯切边高光**（折角法线突变处呈现 `#FBF7F0` 微切边，近看 `2×/3×` 清晰、`1×` 远景温和衰减防噪点）；写入**生成期顶点折痕 AO（Vertex Crevice AO）**压暗履带内槽、轮窝、屋檐内角与砖体底边。
* **多层次阴影与微距单反后处理（`src/render/MacroPostPipeline.ts`）**：
  * `PMREMGenerator` + 暖棚 `RoomEnvironment`（提供真实纸面彼此漫反射 bounce，杜绝死黑背光面）；
  * 左上 `3200K` 主平行光 `2048×2048 PCFSoftShadowMap` 柔边投影；
  * 每枚建筑/单位脚底标配**预制双层暖棕软接触影贴花（Contact AO Decal）**；
  * `EffectComposer`（WebGL2 `4× MSAA HalfFloatType` RenderTarget）集成 **`GTAOPass` 缝隙环境光遮蔽**、**微距移轴竖向清晰带（Tilt-Shift Blur：中央交战区锐利，书本远近边缘与桌面静物柔焦）**及**暖木影调渐晕（Vignette）**；并在设置卡提供「微距景深」开关。
* **厚卡纸六角棋盘（`src/render/HexBoardMeshBuilder.ts`）**：双页微拱精装立体书外框（中缝深 V 折痕 + 层叠书页厚度切口 + 桌边 3D 回形针吊牌/拍立得/锯齿网格和纸胶带），内部镶嵌 **`3mm` 倒角厚卡纸尖顶六角拼块**（砖缝自带深棕接触底衬 AO），其中 `river` 格**真实下沉挖空**露出底层淡青水彩折纸河床并接收岸壁真阴影，`road` 格铺设 6 向凸起 `#C9A87C` 牛皮纸带，`drawbridge` 跨接 3D 象牙纸拱桥。
* **精工折纸模型重制（`src/render/CardstockModels.ts`）**：全部模型贯彻**「干净哑光主色块面 + 局部原色牛皮纸炮管/烟囱/底座 + 无外圈白贴纸框」**美学；以斜切折面、微倒角（`ExtrudeGeometry` bevel / `RoundedBoxGeometry` / 凹陷轮毂）彻底取代粗糙方盒直拼。阶段 A 完成 `LT`、`LEV`、`WLK`、`INF`（抽拉纸舌底座 3 剪影小兵）、`HOW`、`FLK`、双峰雪山、十字插片松树/圆冠树、红砖锯齿工厂与阶梯高塔；阶段 B 补齐全 `12` 兵种与 `14` 地形（含 `INF` 随可视 HP 动态摆放 1~3 小兵）。
* **实体桌游配件态战术提示 & 完整 Core 六角硬 ZOC**：
  * `reachableCoords` / `attackableCoords` 贴合各六角高度铺设半透明和纸薄片（透出底下粗纸纹）；
  * `zocCoords` 盖上**朱砂红 `#B8342A` 橡胶印章虚线内圈**；
  * `pathCoords` 生成 **`2.5mm` 实体挤出卡纸折线路径带与立体箭头**（带微投影）；
  * 玩法逻辑、ZOC 判定、对称地图 `10×8` / `14×10`、HUD 印章小签与 `GDD.md` 序章教学蓝图全面遵循 [2026-11-26-hex-grid-zoc-design.md](2026-11-26-hex-grid-zoc-design.md)。

### Non-Goals（本轮明确不做）
* 不实现通用战术 AI（`src/ai/index.ts`）、战役剧本、战争迷雾运行时逻辑（`fogEnabled` 保持 `false`）或 CO 必杀技释放。
* 不调用 AI 生图绘制 CO 人物半身像；不改动 `12×12` 基础伤害数值表。

### Anti-Goals
* 禁止在棋盘上使用 2D 扁平贴纸立牌或外圈白色贴纸包边；
* 禁止对屏幕中央主要交战区或 DOM HUD/文字叠加景深模糊；
* 禁止使用纯黑 `#000000` 阴影或冷灰阴影；禁止在代码中同时保留方格与六角双套玩法模式。

---

## 3. 备选方案对比与拍板（Approaches）

### 3.1 渲染技术路线选型
1. **路线 A · 全真 3D 精工折纸 + 世界空间三平面纸纹 + 预烘焙 AO + 预制接触影 + GTAO/移轴微距（用户选定）**：自由 `360°` / 6 方向旋转不穿帮，物理光影、砖缝凹凸与纸芯高光完全真实，与六角棋盘天然绝配。
2. **路线 B · HD-2D 混合立体书**：3D 书页搭 2D 无白边纸片立牌；受限于单面立牌，镜头旋转角与 6 向单位朝向表现受束缚，近景仍有“贴片感”。
3. **路线 C · 离线 6 朝向预渲染图集**：依赖外部 Blender 离线管线烘出 6 视角贴图，无法动态适配实时 ZOC/路径起伏与任意俯角。

### 3.2 交付节奏选型
1. **方案 1 · 先过「阶段 A：Gate G2 六角微距 3D 质感样片门禁」，确认后推「阶段 B：全量 26 模型 + 玩法/UI 全合入」（用户选定）**：先在独立样片验明重颗粒纸纹、AO 层次、六角倒角砖块与移轴微距效果，确认满意后再大面积重绘其余兵种与玩法联调，零返工风险。
2. **方案 2 · 一次性全量完工**：单轮改动面跨越底层 Shader、26 套模型、寻路、地图、HUD 与 E2E，质感调优耦合过重。
3. **方案 3 · 先跑 2D 六角玩法、下轮再重做 3D 渲染**：六角棋盘绘制与拾取须经历两次重写，成本高于方案 1。

---

## 4. 详细技术架构与视觉规范

### 4.1 阶段 A：Gate G2「微距精工 3D 纸艺 × 六角拼块」样片（首要交付与验收门槛）

阶段 A 暂不修改 `src/core/` 与对战 HUD 流程，仅在 `src/render/` 打造可实时交互与截图验收的 `diorama` 样片（同时补齐通用 Shader 与六角底座模块供阶段 B 直接复用）：

#### 4.1.1 纸艺质感自定义材质（`src/render/CardstockMaterial.ts`）
* **基础物理参数**：全卡纸使用 `MeshStandardMaterial`（`metalness: 0.0`, `roughness: 0.90~0.96`, `envMapIntensity: 0.68`），配 `128×128` 纤维噪声 `DataTexture` 与 `256×256` **Sobel 编织棉浆真法线贴图（`createWovenCardstockNormalTexture`，含冷压凹坑与网纹线，零 `Math.random` / 零 DOM）**。
* **`onBeforeCompile` Shader 注入四项核心特征（融合 Lettier 教程技法）**：
  1. **世界空间三平面切线微法线 + 粗糙度扰动**：依据片元 `vCardWorldPos` 与 `vCardWorldNormal` 权重在 `XZ / XY / YZ` 三平面混合双尺度 Sobel 真法线贴图与粗糙度变化，使斜切山面、坦克侧面、六角砖倒角边都能在任意倍距下呈现清晰、无闪烁的编织棉纸肌理。
  2. **纸纤维包裹漫反射与掠射柔光边缘（Wrapped Diffuse + Grazing Rim Light）**：在 `#include <lights_fragment_end>` 温和向背光面渗透 `~15%` 暖纸散射光，并为纸张掠射角轮廓补一层柔暖摄影棚边缘绒光。
  3. **距离自适应象牙纸芯切边（Distance-Adaptive Paper-Core Edge）**：对棱角硬折缝叠加 `#FBF7F0` 极细浅白纸芯高光，在 `2×/3×` 近景清晰、在 `1×` 远景温和衰减。
  4. **顶点折痕环境遮蔽（Vertex Crevice AO）**：为每个几何体构件赋予 `color` 顶点色属性（暖棕 `#3A2A1E` 衰减权重），配合原色漫反射叠加深层接触暗部。

#### 4.1.2 预制软影、GTAO、手账折痕线与真深度微距后处理（`src/render/MacroPostPipeline.ts`）
* **预制双层接触影（`addContactAoDecal`）**：每个建筑/单位/树丛贴合地面 `y` 放置贴地圆形/椭圆形暖墨棕 `#3A2A1E` 双阶径向渐变贴片（`userData.skipGtao = true`，`polygonOffset` 防闪烁），保证物体紧实“咬进”六角纸砖里。
* **后处理链路（`EffectComposer`，阶段 A.2.1 按用户选择采用方案 B「手绘插画立体书风」校准版）**：
  1. **抗锯齿渲染缓冲**：桌面端优先使用 `WebGLRenderTarget(..., { samples: 4, type: THREE.HalfFloatType })`；对 `maxSamples === 0`、窄屏 `<960px` 及软件光栅器（SwiftShader/llvmpipe）自动降级 `samples: 0`。
  2. **全分辨率 G-Buffer + 半分辨率 `GTAOPass`**：`SkipDecalGtaoPass` 将 `normalRenderTarget`（法线与深度缓冲）保持**全分辨率**以供精细描边与景深采样，将 `GTAOPass` 与双边平滑降至半分辨率以兼顾性能与细腻缝隙软遮蔽。
  3. **Lettier 风格化后处理整合 Shader（`MACRO_TABLETOP_SHADER`）**：
     * **真深度缓冲 16-Tap 圆盘弥散圆景深（CoC DoF）**：依据 `tDepth` 与摄影机焦点距离 `focalDistance` 结合按倍镜标定的 `focusDepthRange`（`1×: 1.68 / 2×: 1.02 / 3×: 0.60`）与 `cocRamp`（`1×: 1.75 / 2×: 1.15 / 3×: 0.88`）执行双环 16 点抗渗色圆盘散景（`maxBlurPx = 6.8`），保证 `1×`/`39°` 视图下的主战场与山峰清晰、远近桌面与书沿呈现明显微距奶油虚化，`3×` 仅对焦中央棋子；
     * **焦内平缓混合微锐化（Unsharp Sharpen）**：在 `CoC ∈ [0, 0.22]` 区间平滑过渡执行 9 点邻域细节锐化（`sharpenStrength = 0.52`），配合提高后的冷压棉纸法线与颗粒调制度明显提亮纸纹、铆钉与切边；
     * **方案 B 手账蘸水笔外轮廓 + 纸艺结构折痕线**：复用 G-Buffer `tNormal` 与 `tDepth` 做倾斜角自适应深度跳跃描边（外剪影 `#3A2A1E` 暖墨钢笔微带纸齿感）、内凹结构细铅笔暗线，并在外凸折叠棱线叠加 `#FBF7F0` 纸芯高亮（零纯黑 `#000000`）；
     * **暖橡木暗角 + 温和胶片阶调微提纯**；顶栏保留 `[微距镜头]` 实时开关。

#### 4.1.3 厚卡纸尖顶六角棋盘（`src/render/HexBoardMeshBuilder.ts`）
* 复用共享六角度量（`HEX_COL_SPACING = 1.0`, `HEX_RADIUS = 1/√3 ≈ 0.57735`, `HEX_ROW_SPACING = √3/2 ≈ 0.866025`）。
* **温和双页微拱书壳与细直橡木拼板桌面**：`±0.055` 世界单位微拱（中心书脊微凹 `-0.055`，两侧平缓微拱至 `+0.045`），外框精装硬壳封面、多层叠页切口、3D 回形针书桌配件与 `512×512` 细直木纹 6 拼板（`repeat(3, 3)`）暖烤橡木桌面（`#B4916B -> #9F7C57 -> #8B6947 -> #725437` 柔和木纹导管与隐约板缝，`convertLinearToSRGB()` 精确 sRGB 色彩）。
* **单个六角拼块构造（`buildBeveledHexTileGeometry`）**：
  * 非河道格统一等厚 `3mm`（`0.036`）倒角厚卡纸砖面，`0.984 * HEX_RADIUS` 深棕/牛皮衬底透出精细砖缝（山地砖面采用浅青灰岩调 `#E3E5E4`、森林砖面采用浅苔绿调 `#E5E8D6`）；建筑底盘严格约束在 `<= 0.72 * HEX_RADIUS` 核心圈内，独立自然山林地形放宽至 `<= 0.82 * HEX_RADIUS` 保持饱满体量，且全部留足外围 `0.87 * HEX_RADIUS` ZOC 虚线印章环与路径箭空间。
  * **河道格（`river` / `drawbridge`）**：真实下沉 `-0.068` 并随书拱顺滑曲面变形消除拼缝台阶，露出浓郁青瓷水彩河床 `#99C7C5`，岸壁与陆地严丝合缝并铺设三层水岸：**浅青水彩浅滩带（`#C4E5E1`）+ Lettier 深青颜料积边线（`#689D9D`）+ 扇贝波浪剪纸白沫丝带（`#FFFDF8`）**与中流剪纸双 V 水流纹；`drawbridge` 下方保持开放水彩河道并对齐两岸道路抬升与共线跨河朝向。
  * **光滑 Bezier 与内倒角挤出牛皮纸公路（`road`）**：消除两相邻路格对同一建筑同时分叉的冗余三角叉并赋予建筑主入口圆头车道引桥（Placed on `boardGroup`）；2 向弯道采用 20 段二次 Bezier 丝带、3+ 向岔口采用凹角正切二次曲线内倒角（`quadraticCurveTo`）配合统一高度随书拱弯曲挤出，呈现象牙白纸边上的丝滑 Y 型与 120° 弧形岔路。
  * **实体战术配件**：和纸移动/攻击薄片、朱砂红 `#B8342A` 橡胶印章 ZOC 虚线环（`0.87 * HEX_RADIUS`）、`2.5mm` 3D 挤出黄色路径带与箭头。

#### 4.1.4 阶段 A 验收展示模型（`src/render/CardstockModels.ts`）
阶段 A 在六角样片中共展示至少 **8 类精选 2~3 层叠纸精工模型**（含门窗框、挡泥板、炮口箍环、舱门圈、散热百叶、抽拉圆孔纸舌、起落橇与机鼻感应器等微结构细节；建筑严格在 `<= 0.72 * HEX_RADIUS`，独立山林在 `<= 0.82 * HEX_RADIUS`，支持同地形相邻桥接 `sameTerrainDirs` 与单位进驻模式 `occupied` + `unitMountOffset`）：
* **蓝灰板岩双峰雪山群（`mountain_a` / `mountain_b`）**：改用蓝灰岩阶（`#485968 / #637789 / #8498A9 / #9AA6AF`）配合 `#FBF7F0` 雪冠彻底区别于森林绿；宽基多面折纸五峰岩座；同地形邻接时跨边生成鞍部岩脊实现「群山连绵」；`occupied: true` 时主峰退后并在前中段搭出平顶观景崖台供山地侦察步兵高踞驻守（`unitMountOffset.y >= 0.20`）。
* **浓密苔原森林群（`forest_a` / `forest_b`）**：`#C9A87C` 框边叠加 `#7C905B` 苔藓地垫与 6 株多色深浅松树/阔叶林 + 3 丛低矮折叠灌木；同地形邻接时跨边补植苔藓连接垫与交错边缘树丛实现「大型森林」；`occupied: true` 时中央让出 `r = 0.24` 苔地空地，后环半围 5 棵树木与前排矮灌木，供装甲/步兵隐蔽进驻且无穿模遮挡。
* **红砖锯齿双烟囱工厂（`factory`） & 阶梯高塔司令部（`hq` / `com_tower`）**：清晰窗口暗槽、折角雨棚、牛皮纸卷筒烟囱 + 立体层叠云烟团，顶部预烘焙暗角 AO；`occupied: true` 时建筑缩放至 `0.74` 退守后半格并在前半格铺出带白纸边牛皮纸前院驻兵平台供单位进驻。
* **精工多构件单位（干净主色 + 局部牛皮纸结构件）**：
  * `LT`（斜甲车体 + 凹槽深棕履带 + 阵营色凸起路轮 + 卷纸炮管 + 车长塔盖）；
  * `LEV`（加宽双排履带 + 前推铲 + 双连牛皮纸重炮管）；
  * `WLK`（斜棱多面驾驶舱 + 双副炮 + 4 条三段式反关节机械纸腿与脚掌）；
  * `INF`（圆角抽拉纸舌底座 tray + 3 名激光模切步兵厚纸剪影，配枪支刺刀轮廓）；
  * `HOW`（敞开炮盾 + 尾锄 + `38°` 仰角牛皮纸长榴弹炮管）；
  * `FLK`（双联高射炮管 + 折叠圆碟防空雷达）；
  * `GUN`（旋翼停机悬空姿态，配起落架投影与顶部半透桨叶盘）。

#### 4.1.5 阶段 A（Gate G2）验收方式
* 运行 `/?view=diorama`（默认 `46°` 游戏俯角）、`/?view=diorama&g0cam=1`（`39°` 概念对比视角）及 **`3×` 近距微距特写视角**（新增 `?view=diorama&zoom=3` 或 Playwright 截图）；
* 由 AI 自检并呈送「G0 概念原图 vs 1× 六角立体书全貌 vs 3× 微距精工局部特写（检验粗纸纹、砖缝 AO、白纸芯边、接触软影与移轴景深）」，**用户明确回复满意后才进入阶段 B**。

---

### 4.2 阶段 B：全量 26 模型补齐 + 尖顶六角与硬 ZOC 全面合入

阶段 A 质感验收通过后，按 [2026-11-26-hex-grid-zoc-design.md](2026-11-26-hex-grid-zoc-design.md) 无缝接通全部系统：
1. **补齐全量 3D 模型库**：补足 `EXO`（重装外骨骼）、`SCT`（6 轮侦察车）、`SUP`（履带补给车）、`HOV`（涡轮气垫坦）、`KAT`（多管火箭车）、`city`、`airport`、`pipe_wall`、`pipe_seam`、`mud`；支持 `5` 大阵营 + `neutral` 动态着染；支持 `INF` 按可视血量在纸舌座上动态摆出 `1 / 2 / 3` 人；支持 `acted` 行动完毕单位转为低饱和暖棕褐降亮。
2. **Core 六角与纯兵种硬 ZOC（按既定规范零修改）**：
   * `src/core/types.ts` & `src/data/units.ts` 固化 `exertsZoc`；
   * `src/core/pathfinding.ts` & `src/core/engine.ts` 实现 `Odd-R ↔ Axial`、`hexDistance`、`getHexNeighbors`、踩入敌方 ZOC 即停步（撤离不锁、友军不抵消、`AIR` 与赛琳 `HOVER/AIR` 豁免）、`SUP`/`Drop` 6 邻格、以及伪造路径穿透 ZOC 校验。
3. **地图审计与点对称六角地图**：重构 `tools/map-audit/auditMap.ts`（6 向 Dijkstra、三轴 `OCCLUSION_WALL`、`EVEN_HEIGHT_HEX_SYMMETRY`），重制 `rivet_outpost.json`（`10×8`）与 `twin_crossings.json`（`14×10`）。
4. **实机交互、单位双轴持久朝向、三层防遮挡拾取与无重影 Dual-South Peek**：
   * `SceneRenderer`（`match` 与 `catalog` 全部切为这套真 3D 精工六角舞台）；
   * **[Author Call · 渲染层持久化车体+炮塔双轴朝向]**：不修改 `src/core/types.ts` 中的 `UnitState`（保持 Core 确定性与回放协议干净），由 `SceneRenderer` 内部按 `unitId` 维护 `{ hullYaw, turretYaw }` 映射（初始左方朝东 `0` / 右方朝西 `π`，移动结束后保留路径末段 `hullYaw`，瞄准与开火后保留 `turretYaw` 至敌目标方向，开新局/重开时清空），带炮塔载具（`LT`、`LEV`、`HOW`、`FLK`、`HOV`）在 `CardstockModels.ts` 独立拆分 `turretPivot` 实现车身走位与炮塔索敌分离转动。
   * **Layer A**：按曲线表面交点反算 `worldToHex` 立方舍入，选攻击敌方悬空 `GUN` 时保留 3D 网格命中例外；
   * **Layer B**：待命态用 `THREE.Raycaster` 直接检测单位真实 3D 网格（建筑地形**不设**高位拾取阻挡盒，并保留 `localDist <= 0.34` 后排六角中心足迹保护）；
   * **Layer C（无重影 Dual-South Cardstock Peek）**：**[Author Call]** 当 `SW` 与 `SE`（`gy + 1`）高大 3D 地形与建筑需触发 `52%` 窥视时，严禁直接对多构件重叠群组开启普通 `depthWrite: false` 半透（否则会产生内部 X 光重影）。改为：在全部不透明单位之后渲染窥视建筑组——先对该建筑自建一组仅写入局部自身深度的 Pre-pass（或分离 `colorWrite: false, depthWrite: true` + 主透明绘制 `opacity: 0.52, depthFunc: EqualDepth` 的双 Pass 整块统一透明壳），并**同步关闭该建筑 `castShadow` 与减弱脚底接触影**，使被遮挡的后排单位既不被黑影笼罩、又能透过干净均匀的 `52%` 半透明卡纸一清二楚。
   * 保留 `PaperFxPool` 的 3D 跳格弧线、后坐力震动、三维卡纸烟团与彩色纸屑爆散动画；
   * 保留 `MatchHud.tsx` 的战情手账 UI、`[控制区 ZOC]`/`[无控制区]` 印章小签、旧 2D 立牌 PNG 作征用单印刷缩略图，在右上设定抽屉增加 `[微距镜头]` 开关；
   * 同步更新 `docs/GDD.md`（含序章 `0-1 ~ 0-3` ZOC 教学蓝图）、`docs/ART_STYLE.md`、`AGENTS.md` 与技能文档。

---

## 5. 交给实施者自主决定（Left to Builder）

* `CardstockMaterial.ts` 中三平面粗纸纹采样频率、Sharpness 纸芯边缘阈值与随 `cameraDistance` 衰减曲线参数；
* `MacroPostPipeline.ts` 中 `GTAOPass` 半径/权重、移轴模糊焦点纵坐标 `focusY` 与带半宽（须确保棋盘中央至少 60% 区域 0 模糊）；
* 阶段 A / B 各兵种 `3D` 部件细节比例（需一眼可辨兵种职能并与现有 `PAPER_PALETTE` 色相一致）；
* 对角方向（`±60°`）跨河道路与桥跨在 3D 六角砖块上的接头过渡细节。

---

## 6. 全量验证口径（Verification Criteria）

* **阶段 A（Gate G2）验收门禁**：
  1. `npm.cmd run typecheck` 通过（0 错误），`npm.cmd test` 原有 10 个测试文件全绿（新增材质/几何体确定性与资源释放单元测试一并通过）。
  2. `npx.cmd playwright test` 全通过且无 `console.error / pageerror`。
  3. 输出至少 3 张实机对比图：`/?view=diorama`（`1×` 宏景）、`/?view=diorama&g0cam=1`（`39°` 同构视角）与 **`3×` 近距微距特写图**，经人工目视确认粗纸纹、砖缝 AO、白纸芯边、接触软影与微距虚化效果达到预期后，解锁阶段 B。
* **阶段 B（全量合入）验收门禁**：
  1. `npm.cmd run typecheck`、完整 Vitest（六角寻路 + 硬 ZOC + 3D 拾取 + Dual-South Peek + 地图审计）、`npm.cmd run audit:map`（0 error / 0 warning）、全量 Playwright E2E（涵盖 `catalog` 12 兵种/14 地形、`match` 开局→移动踩 ZOC 停步→红虚线→攻击→占领→产兵→SW/SE 后排窥视直选、桌面与手机横屏 `844×390` 无重叠）、`npm.cmd run build` 全数通过，并完成全部截图目视审查与独立 `pro` Code Review。

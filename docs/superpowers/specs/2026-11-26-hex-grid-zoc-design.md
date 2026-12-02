# 《钢铁层叠：双重轰鸣》尖顶六角格（Pointy-Top ⬢）与纯兵种硬控制区（Hard ZOC）重构设计文档

> **状态**：已确认（2026-11-26 · Approach 3 分阶段推进）  
> **前置基线**：Phase 1 手工立体书沙盘引擎与战情手账 UI（已验证构建通过）  
> **实施约束**：`src/core/` 与 `src/ai/` 零 DOM / Three.js / `Math.random` / `Date.now`；全渲染引用 `src/render/palette.ts`（`PAPER_PALETTE`）；零 AI 生成 CO 人像立绘；现有 `public/assets/paper/` 162 张立牌裁片 100% 复用。

---

## 1. 设计意图与核心问题（Intent & Why）

1. **消除方格移动失真，确立桌面兵棋机动与侧翼感**：四向曼哈顿方格在斜向移动上存在约 `29%` 慢速失真，且开阔战线主要靠窄路堵口，难以体验围绕侧翼与反迂回的桌上兵棋博弈。改用**尖顶六角格（Pointy-Top `⬢`）**后，6 个方向距离与移动消耗完全对等，东西推进拥有笔直公路与跨河桥，南北相邻行天然水平错开半格，还能配合 `46°`/`58°` 立体书视角从几何层面显著减轻前排对后排的遮挡。
2. **用“一眼可读”的纯兵种硬控制区（Hard ZOC）稳住战线**：在六角高机动棋盘上引入确定性的控制区拦截，防止高机动车辆无视前排轻坦长驱直入偷袭后排火炮或 CO 座驾（回应 [docs/COMMANDERS.md](../../../COMMANDERS.md) 第 9 节安全隐患）；同时**彻底放弃 HP 门槛**，严格按兵种大类固定赋予 ZOC——步兵与远程/运输/空军无 ZOC、直瞄地面战斗载具/机甲恒有 ZOC，玩家无需查看血量数字，看棋子剪影即可秒懂战线。
3. **盘面直觉引导与后续战役教学锚点**：本轮同步落地盘面朱砂红虚线六角 ZOC 提示框与情报卡印章标记，并将前几关（序章 `0-1 ~ 0-3`）的“尖顶六角 + ZOC 保护火炮 + 绕步兵切后排”教学设计写入 [docs/GDD.md](../../../docs/GDD.md)，供下一里程碑实现 AI 与战役时直接开图制作。

---

## 2. 目标、非目标与禁止事项（Goals, Non-Goals & Anti-Goals）

### Goals
* **Core 全六角化**：`src/core/`（寻路、射程环、补给车 `SUP` 6 邻格、搭载/卸载 `Drop` 6 邻格、地图解析与引擎路径合法性校验）全面切为 `Odd-R` 尖顶六角拓扑，并向外导出统一的 `hexDistance` / `getHexNeighbors` 原语供后续战争迷雾与战役系统直接复用。
* **纯兵种硬 ZOC**：在 `UnitDef` 固化 `exertsZoc: boolean`，实现踏入敌方 ZOC 即停步、撤离不锁腿、特定单位/CO 特性无视 ZOC 的确定性寻路与指令校验。
* **蜂巢立体书渲染与拾取**：`BoardPaperComposer.ts` 绘制无缝 `128px` 六角棉纸书页、6 向水彩河道/桥跨、6 向牛皮纸公路与红虚线 ZOC 叠加层；`PaperPicking.ts` 升级 `y=0` 精确立方取整（cube rounding）六角拾取与南侧 `SW`/`SE` 双邻格 Cardstock Peek；`SceneRenderer.ts` 与 `PaperFxPool.ts` 对齐 `HEX_COL_SPACING = 1.0`、`HEX_ROW_SPACING = √3/2` 世界坐标，完整复用现有 162 张 `PAPER_MANIFEST` 立牌 PNG。
* **战情手账 ZOC 视觉提示**：选中我方单位或悬停任意单位时，盘面绘制朱砂 `#B8342A` 虚线内圈标注 ZOC 范围；左下角 `info-card` 展示 `[控制区 ZOC]` / `[无控制区]` 印章标签。
* **地图与审计升级**：`tools/map-audit/auditMap.ts` 基于 6 向六角 Dijkstra 与偶高对称检查重构；重制两张对称遭遇战地图 `rivet_outpost.json`（`10×8`）与 `twin_crossings.json`（`14×10`）并通过 0 error / 0 warning 审计；更新 `docs/GDD.md` 第 1/3/4/7 章及序章教学蓝图。

### Non-Goals（本轮明确不做）
* 不实现通用战术 AI（`src/ai/index.ts`）、战役剧本事件引擎、战争迷雾整套系统（当前 `engine.ts` 中 `fogEnabled` 尚为占位关闭状态，本轮仅导出 `hexDistance` 等六角原语并更新 [docs/GDD.md](../../../docs/GDD.md) 文档口径，实际视野遮罩/伏击停步逻辑留待后续战役里程碑实现）或独立可玩的单人 PVE 教学关（用户已选定方案 3 · 分阶段推进）。
* 不重绘/重新调用 AI 生图制作 162 张立体书裁片资产；不调整 `12×12` 基础伤害表数值。

### Anti-Goals
* 禁止在代码库中同时维护“方格 + 六角”双套平行切换模式。
* 禁止将“HP 阈值”或“友军占位抵消敌方 ZOC”重新引入判定（破坏盘面红虚线所见即所得的纯兵种直觉）。

---

## 3. 备选方案与用户拍板（Approaches）

在讨论阶段评估了三种工程推进路线：
1. **方案 1 · 一步闭环**：全六角底层 + 硬 ZOC + 提前接入基础战术 AI + 2 关单人演练关（一次性跨度过大，AI 状态机与网格拓扑变更耦合）。
2. **方案 2 · 轻量脚本残局**：全六角底层 + 硬 ZOC + 2 关固定目标小残局脚本（仍需新增战役目标与 AI 占位脚本体系）。
3. **方案 3 · 分阶段推进（用户选定）**：本轮聚焦切净**尖顶六角底层 + 纯兵种硬 ZOC + 盘面/手账 UI 视觉提示 + 六角版遭遇战图与审计器**，并同步在 [docs/GDD.md](../../../docs/GDD.md) 中完成前几关 ZOC 教学关卡设计稿；单人练习关随下一轮 AI 与战役里程碑一同落地，实现路径最干净、风险可控。

---

## 4. 详细规则与架构设计

### 4.1 坐标系统：`Odd-R` 偏移存储 + 轴向（Axial）数学

保持既有 `Coord { readonly x: number; readonly y: number }` 类型签名与 JSON `rows` 字符串矩阵存储格式兼容（`0 <= x < width`, `0 <= y < height`，`coordKey(c) = "${x},${y}"`）：

* **奇偶行偏移**：偶行（`y % 2 === 0`）无额外水平偏移；奇行（`y % 2 === 1`）相对偶行向东（`+X`）错开 **半格（`+0.5`）**。
* **偏移 <-> 轴向 `(q, r)` 换算**（新增于 `src/core/pathfinding.ts` 并由 `src/core/index.ts` 导出）：
  * `offsetToAxial(c)`: `q = c.x - ((c.y - (c.y & 1)) >> 1)`，`r = c.y`。
  * `axialToOffset(q, r)`: `x = q + ((r - (r & 1)) >> 1)`，`y = r`。
* **六角距离 `hexDistance(a, b)`**：
  $$\text{dist}(a, b) = \frac{|\Delta q| + |\Delta q + \Delta r| + |\Delta r|}{2}$$
  取代原方格 `manhattan(a, b)`（`pathfinding.ts` 保留 `hexDistance` 供寻路、射程 `minRange..maxRange`、补给车 `SUP` 邻格、视野与地图审计统一调用；若外部测试尚引用 `manhattan`，仅在移除方格测试前迁移其测试至 `hexDistance`）。
* **六角邻域表 `getHexNeighbors(c, width, height)`**（统一按东、东北、西北、西、西南、东南逆时针排列，映射固定 6-bit 掩码 `0..5`）：
  * 偶行（`y % 2 === 0`）：`[+1,0] (E)`, `[0,-1] (NE)`, `[-1,-1] (NW)`, `[-1,0] (W)`, `[-1,+1] (SW)`, `[0,+1] (SE)`。
  * 奇行（`y % 2 === 1`）：`[+1,0] (E)`, `[+1,-1] (NE)`, `[0,-1] (NW)`, `[-1,0] (W)`, `[0,+1] (SW)`, `[+1,+1] (SE)`。
* **[Author Call] 偶高点对称约束**：在 `Odd-R` 奇行右移 `+0.5` 坐标系下，旋转 180° 点对称映射 `T(x, y) = (W - 1 - x, H - 1 - y)` 成为严格保持六角邻接关系、道路角度与距离公平性的图同构，**当且仅当地图行数 `H` 为偶数**（因偶数 `H` 使 `y` 与 `H - 1 - y` 必为异奇偶性，恒有 `wx(x,y) + wx(T(x,y)) = 常量`）。因此本轮将 `twin_crossings.json` 由 `14×9` 调整为 `14×10`（契合 `GDD.md` §7.2 小型标准），`rivet_outpost.json` 保持 `10×8`，且 `auditMap.ts` 对对称遭遇战地图校验 `height % 2 === 0`。

### 4.2 纯兵种硬控制区（Hard ZOC）规则

#### 4.2.1 兵种控制区归属表（`UnitDef.exertsZoc: boolean`）

在 `src/core/types.ts` 的 `UnitDef` 中新增 `readonly exertsZoc: boolean`，在 `src/data/units.ts` 中写死以下全表，并定义辅助函数 `unitExertsZoc(unit: UnitState): boolean`（普通单位查 `UNIT_DEFS[unit.type].exertsZoc`；若挂载 `isCoVehicle`，依 `CO_DEFS[unit.isCoVehicle].vehicleBenchmark` 继承，或优先取该 CO 座驾等效护甲/机动归属——即近战地面座驾均产生 ZOC，空军 `celine`/`noah`、间接炮兵 `hilda`、无武装 `cog` 不产生 ZOC）：

| 兵种代码 | 名称 | 定位 | 移动类型 | `exertsZoc` | 设计依据 |
| :--- | :--- | :--- | :---: | :-: | :--- |
| `INF` | 突击步兵 | 轻步兵 | `INF` | **`false`** | 1,000G 廉价步兵不锁重坦战线 |
| `EXO` | 重装外骨骼 | 重步兵 | `EXO` | **`false`** | 步兵大类统一定律，极简直观 |
| `SUP` | 装甲补给车 | 无武装运输 | `TREAD` | **`false`** | 无攻击武器，不具拦截威胁 |
| `HOW` | 自行榴弹炮 | 远程 2~3 | `TREAD` | **`false`** | 最小射程 `2`，贴脸无法反击 |
| `KAT` | 蒸汽火箭车 | 远程 3~5 | `WHEEL` | **`false`** | 最小射程 `3`，需坦克护卫 |
| `GUN` | 双旋翼炮艇 | 空中单位 | `AIR` | **`false`** | 高空单位不阻拦地面道路行军 |
| **`SCT`** | 轮式侦察车 | 直瞄轻型 | `WHEEL` | **`true`** | 高机动抢线与卡位 |
| **`LT`** | 轻型巡洋坦 | 直瞄主力 | `TREAD` | **`true`** | 常规正面战线支柱 |
| **`HOV`** | 涡轮气垫坦 | 两栖突击 | `HOVER` | **`true`** | 抢渡河流/泥沼海峡要点 |
| **`WLK`** | 四足步行机甲 | 林地重甲 | `WALK` | **`true`** | 林间重装卡口 |
| **`LEV`** | 末日巨像 | 终极重坦 | `TREAD` | **`true`** | 绝对正面压制核心 |
| **`FLK`** | 四联高射炮 | 防空/近战 | `TREAD` | **`true`** | 伴随防空掩护线 |

#### 4.2.2 控制区判定与寻路停步细则
1. **敌方 ZOC 集合计算 `computeEnemyZocKeys(state, movingOwner)`**：遍历场上所有未装载且 `u.owner !== movingOwner` 且 `unitExertsZoc(u) === true` 的单位，将其 `getHexNeighbors(u.pos)` 全部合法六角坐标加入 `enemyZocSet`。**[Author Call]**：即使某 ZOC 格上站有我方友军，该格仍留在 `enemyZocSet` 中（友军不“抵消”红虚线），确保盘面高亮与真实停步位置永远所见即所得。
2. **无视 ZOC 豁免判定 `doesUnitIgnoreZoc(state, unit)`**：满足任一条件即无视敌方 ZOC：
   * `UNIT_DEFS[unit.type].moveType === 'AIR'`（空中飞行单位 `GUN` 等）；
   * 己方主席 CO 为 `celine`（赛琳「流星轨迹」）且 `moveType === 'HOVER' || moveType === 'AIR'`；
   * 预留标记参数（例如 `robin` 战后撤退阶段传入 `ignoreZocOverride?: boolean`）。
3. **Dijkstra 扩散规则（`getReachableTiles`）**：
   * 起点格 `startIdx`（`steps === 0`）无论是否位于 `enemyZocSet`，始终允许向 6 个邻格正常迈出第一步（**撤离 ZOC 不锁死**；若沿敌身边擦肩横移入另一 ZOC 格，也仅走这 1 步）。
   * 当单位从 `curIdx` 走入邻格 `nextIdx`（`steps >= 1`），依次检定不可进入地形、`noDrawbridge` 限制、敌方单位占据、总消耗 `<= maxMove` 与步数 `<= fuel`；
   * 若 `!ignoresZoc && enemyZocSet.has(nextKey)`：**允许将 `nextIdx` 写入可达表并作为合法停靠终点（可执行近战攻击、占领或合流/搭载）**，但**禁止将该节点推入队列继续向外扩展**（踏入 ZOC 即刻消耗尽本回合剩余机动力）。
4. **权威指令路径校验（`src/core/engine.ts`）**：校验 `Move / Wait / Attack / Capture / Join / Load / Drop / Supply` 的传入路径 `path = [p0, p1, ..., pk]` 时，验证相邻两步满足 `hexDistance(pi, pi+1) === 1`，且若 `!ignoresZoc`，任何**中间经过格** `p1 .. p_{k-1}` 不得属于 `enemyZocSet`。
5. **非移动邻接规则同步**：`SUP` 自动补给、`Drop` 卸载选格以及所有现有核心规则与地图审计器的距离/邻格判断，全部从曼哈顿 `1` 改为 `hexDistance === 1`（6 邻格）。**[Author Call]** 当前仓库尚未实装战争迷雾系统（`GameState.fogEnabled` 恒为 `false`），因此本轮仅保证 `hexDistance` / `getHexNeighbors` 原语与 [docs/GDD.md](../../../docs/GDD.md) 规范按六角拓扑对齐，完整迷雾视野网格、伏击拦截与遮罩渲染随后续关卡特性统一实装（不混入本轮六角底座重构）。

### 4.3 蜂巢立体书渲染、拾取与桌面端 ZOC 提示

#### 4.3.1 统一六角世界空间度量（`src/render/hexGeometry.ts` 新增共享纯函数）
* 选用正切边间距为 `1.0` 的标准化尖顶六角比例：
  * 外接圆半径：`HEX_RADIUS = 1 / Math.sqrt(3)`（`≈ 0.57735`）；
  * 同行水平中心距：`HEX_COL_SPACING = 1.0`；
  * 相邻行竖直中心距：`HEX_ROW_SPACING = Math.sqrt(3) / 2`（`≈ 0.866025`）。
* `(gx, gy)` 网格坐标对应的立体书世界坐标 `(wx, wz)`（总盘面居中于 `(0, 0)`）：
  $$w_x = g_x + \frac{g_y \& 1}{2} - \left(\frac{\text{cols} - 1}{2} + 0.25\right), \quad w_z = \left(g_y - \frac{\text{rows} - 1}{2}\right) \cdot \text{HEX\_ROW\_SPACING}$$
  棋盘物理外接宽深：`boardWorldW = cols + 0.5`，`boardWorldH = (rows - 1) * HEX_ROW_SPACING + 2 * HEX_RADIUS`。该比例下 `cols=10, rows=8` 的世界宽深约为 `10.5 × 7.22`，现有 `128px/单位` 的像素密度、`26°` 镜头距离曲线（`computeCameraDistance`）、立牌尺寸与所有 162 张 PNG 资源零比例失真直接复用。

#### 4.3.2 棋盘画布与红虚线 ZOC 叠加层（`BoardPaperComposer.ts`）
* **棋盘基底（`composeBoardCanvas`）**：按每世界单位 `128 px` 分配画布，以浅奶纸 `#F4EBDD` 与 `#EFE4D2` 绘制带 `#FBF7F0` 内切高光边与 `#3A2A1E` 柔印灰棕细框的尖顶六角格；保留书页中缝装订压痕影。
* **6 向连通河道与公路**：采用 `6-bit` 方向掩码（`DIR_E=1, DIR_NE=2, DIR_NW=4, DIR_W=8, DIR_SW=16, DIR_SE=32`），沿 `0°, ±60°` 六角法线方向延伸宽窄通道与 `#3A2A1E` 压痕柔影；`isBridgeOverRiverTile` 推广至三组对向轴（`E+W`、`NE+SW`、`NW+SE`）识别固定桥下水流；若三个互为邻格的六角围成实心三角水域，自动填充三角交汇中心块，消除任意三格河湾孔洞。
* **和纸叠加与 ZOC 红虚线层（`composeOverlayCanvas`）**：
  * `reachableCoords`：鼠尾草和纸绿 `#6E8B4E` 半透明填充六角块；
  * `attackableCoords`：珊瑚红 `#D4646A` 攻击瞄准六角格；
  * **`zocCoords`**：在六角内缩约 `10%` 处绘制**朱砂红 `#B8342A` 粗虚线六角框 + 极浅红色斜纹/底染**，视觉优先级压于和纸移动块边缘之上，让玩家清晰看清“能走进红框，但红框格是终点无法继续外延”；
  * **[Author Call] 盘面 ZOC 提示出现时机**：
    * 处于 `unit_selected` 选人移动态（且选中单位不无视 ZOC）时，展示**以选中单位为中心、六角距离 `<= selectedDef.move + 2` 范围内的敌方 ZOC 格**（局部战术聚焦，不糊满全图）；
    * 处于 `idle` 待命态悬停任意拥有 `exertsZoc === true` 的场上单位时，展示该单位的 **6 邻格 ZOC 圈**（方便玩家随时探查任一敌我车辆的控制范围）。

#### 4.3.3 六角反算拾取与双南邻格 Cardstock Peek（`PaperPicking.ts` + `SceneRenderer.ts`）
* **`worldToHex(wx, wz, cols, rows)`**：将 `y=0` 地面交点逆变换为浮点轴向坐标 `(fq, fr)` 后执行标准立方坐标舍入（Cube Rounding），校验 `offset` 落在 `[0..cols-1] × [0..rows-1]` 且六角内切半径内返回精准 `Coord | null`。
* **Layer A / Layer B / Layer C**：
  * Layer A（指令执行态）锁定 `worldToHex` 与 `validTargetKeys` 悬空 `GUN` 例外，逻辑与既有设计一致；
  * Layer B（待命态）在 `unitQuads` 精确 `alphaMask64` 命中之外，采用**半径 `<= 0.34` 世界单位的六角中心核心足迹保护**；
  * **Layer C（Cardstock Peek 升级）**：由于 `Odd-R` 中 `(gx, gy)` 的正前方南侧被 **西南 `SW` 与东南 `SE` 两格（均在 `gy + 1` 行）** 遮挡，且 `drawbridge_arch` 等水平桥贴合 6 方向角度自动旋转（`0° / ±60°`），`computePeekBuildingCoords` 对任意未搭载单位检测其 `SW` 与 `SE` 两个南邻格中所有 `isTallOccluderTerrain` 地块，自动触发 `52%` 半透窥视。

#### 4.3.4 战情手账 UI ZOC 提示（`MatchHud.tsx` & `style.css`）
* 在左下角 `info-card` 查看任意单位时，紧邻单位名称右侧追加手账印章小签：
  * `unitExertsZoc(inspectUnit)` 为真时显示红框朱砂印章 **`控制区 ZOC`**（`title="近战地面装甲单位：阻拦敌军擦身穿过相邻六格"`）；
  * 为假时显示浅牛皮灰墨小签 **`无控制区`**（`title="步兵/远程/空军：不阻拦敌方穿行"`）。

### 4.4 地图审计器与对称六角对战地图（`tools/map-audit/auditMap.ts` & `assets/maps/*.json`）
* **`auditMap.ts` 升级**：将 `CARDINAL_DIRS` 与 `manhattan` 全部替换为 `getHexNeighbors` 与 `hexDistance`；增加 `EVEN_HEIGHT_HEX_SYMMETRY` 检查；**高地连续遮挡检查（`OCCLUSION_WALL`）**改为检测六角地图任意行与 `±60°` 斜轴上的连续 `layerHeight >= 16` 地块长度 `<= 3`。
* **重绘两张遭遇战地图**：
  * `assets/maps/rivet_outpost.json`（`10×8`，点对称）：东西双桥横跨中线弯河，双方各有 `LT + INF` 开局配置、中立城与电塔争夺点；确保 `factoryTreadDist >= 12`、`hoverOrExoFlank = true`、`OCCLUSION_WALL = 0`，同时特意保留 `Factory` 正北 `NW/NE` 平原格及 `(1,3)`/`(2,3)` 等稳定路线，既展示 ZOC 峡谷卡口，又兼容 Playwright 全流程与遮挡回归测试。
  * `assets/maps/twin_crossings.json`（`14×10`，偶高点对称）：两条 `=` 东西直通公路配双 `#` 铁桥、中路两座待抢 `&` 中立铸造厂、两侧 `%` 泥沼与 `~` 河湾绕后线及高台电塔 `R`。

### 4.5 前几关「六角走位与控制区」新手教学蓝图（写入 `docs/GDD.md`）

为支撑用户提出“在前几关给玩家足够的提示和练习”的要求，本轮将在 [docs/GDD.md](../../../docs/GDD.md) 第 7.5 节新增明确的教学关卡规范（待下一轮战役与 AI 里程碑实装）：

| 关卡 | 名称 | 尺寸/目标 | 核心教学与 ZOC 练习重点 | 手账便利贴引导节奏（Preset） |
| :-: | :--- | :---: | :--- | :--- |
| **0-1** | 铆钉新兵 | `10×8` 歼灭 | 尖顶六角 6 向等距机动、山地/森林星级防御，及 **敌方 `LT` 红虚线 ZOC 停步初见** | 选中我方坦克指向前线时弹出柠檬黄便利贴：*「带红虚线的六角格为敌方载具控制区，踩入即停，注意不要被卡在森林外围。」* |
| **0-2** | 铁壁防线 | `10×8` 坚守 6 天 | **用两辆 `LT` 隔 2 格摆出 ZOC 铁壁**，护住后排 `HOW`（无 ZOC）不受敌侦察车切入，再趁机反击 | 开局 2 辆 `LT` + 1 辆 `HOW` 面对窄谷出口；便利贴标出建议卡位两格：*「步兵与炮兵没有控制区！将两辆轻坦错开两格架在谷口，红虚线连成一片即可锁死敌坦通路。」* |
| **0-3** | 步坦穿插 | `12×10` 夺取 HQ | **实操辨认「无控制区」兵种**：用 `SCT` 绕过敌方前排 `INF` 步兵，直切敌军无防备的 `HOW` 阵地并掩护步兵占城 | 敌阵故意摆出“前排 `INF` + 后排 `HOW`”的反面示范；悬停提示：*「轻步兵不产生控制区，用高机动侦察车从侧翼直接穿过去！」* |

---

## 5. 交给实施者自主决定（Left to Builder）

* `rivet_outpost.json`（`10×8`）与 `twin_crossings.json`（`14×10`）的具体山川城市格摆位（需满足六角版 `audit:map` 0 error / 0 warning、180° 点对称及前排遮挡测试可用性）。
* `BoardPaperComposer.ts` 中六角描边粗细、3 格交汇河湾弧度、`#B8342A` ZOC 虚线间距与斜纹透明度参数。
* `tests/e2e/visual.spec.ts` 中具体点击的新六角地图坐标调整。

---

## 6. 全量验证口径（Verification Criteria）

实施完成后的全套门禁必须满足：
1. `npm.cmd run typecheck` 退出码 `0`。
2. `npm.cmd test` 全部核心寻路、`Odd-R`/`Axial` 换算、纯兵种硬 ZOC（含 `INF` 无 ZOC、`HOW` 无 ZOC、`LT` 踏入停步、撤离不锁、ZOC 下横移限制、`AIR` 无视 ZOC）、地图审计与六角拾取/绘制单元测试通过。
3. `npm.cmd run audit:map` 对 `rivet_outpost.json` 与 `twin_crossings.json` 均输出 `PASS (0 errors, 0 warnings)`。
4. `npx.cmd playwright test` 全量视觉与流程回归（含在六角地形上触发并截屏验证**红虚线 ZOC 高亮与情报卡 ZOC 印章**、以及南偏 `SW/SE` 建筑物遮挡直选）通过，控制台 `console.error === 0` 且人工打开全部 `qa/screenshots/*.png` 目视确认无错位/孔洞/裁切。
5. `npm.cmd run build` 成功产出 `dist/`。

# 《折页战记》纸艺立体书风格与渲染工艺规范（Papercraft Style Skill v1.1）

> 本规范结合《折页战记》（Foldout Tactics）实测渲染管线参数、`xikhar/papercraft` 实体纸工原则与 `Windkeeper` 风格化光影配方编写。凡在 `src/render/`、`src/ui/` 或 `assets/` 中新增 3D 模型、材质、光照、镜头或地形部件时，须严格遵循以下量化约束，避免画面发脏、塑料高光或性能回退。

---

## 1. 核心美学三原则

1. **死哑光冷压棉纸（Dead-Matte Fibrous Cardstock）**：
   - 所有卡纸/地形/单位/建筑统一基于 `THREE.MeshLambertMaterial`（`LAMBERT_PAPER`），禁止引入镜面塑料高光（金属细线 `metalWire()` 除外）。
   - 借助世界空间主轴 Sobel 编织法线 + 冷压纤维颗粒 + `PaperPrintAtlas`（10 套零 DOM 印刷拼贴纹样）呈现 300g 棉浆纸触感，而非平涂塑料块。
2. **冷暗部 → 暖亮部色相微偏（Cold-Shadow to Warm-Highlight Hue Shift）**：
   - 阴影严禁使用纯黑 `#000000` 或死灰压暗。
   - 在 `LAMBERT_PAPER` 直接光与间接漫反射中，以半兰伯特受光因子 `t = clamp((0.5 * N·L + 0.5) * mix(0.40, 1.0, shadow), 0, 1)` 与主光背向权重驱动微幅色相偏移：暗部透出清透冷天光（晴天 `#E4EFF5` / 雷暴 `#CBDCF2`）并辅以暖琥珀阴影漏光（`uPaperLeak`），亮部泛出柔和奶油暖金（`#FFF4DC`）。
3. **暖墨棕接触影与克制装饰（Warm Ink Contact & Low-Sat Accents）**：
   - 接触软影与手账墨线统一使用暖墨棕 `#3A2A1E`；纸砖接缝衬底使用暖牛皮折痕 `#6D5944`。
   - 草地与林缘点缀使用高明度、低饱和的奶油白 `#EFEAD0` 与浅暖金 `#DFC97B` 微型折纸野花，仅落在六角边缘（`r ∈ [0.30, 0.41]`），绝不与格心棋子底盘冲突。

---

## 2. 实测调色规范（Shadow / Mid / Highlight）

所有色值单一真源位于 `src/render/palette.ts`（`PAPER_PALETTE` & `PAPER_WEATHER_MOODS`）：

| 部件 / 角色 | 暗部 / 阴影 | 中间调 / 基色 | 亮部 / 高光 | 工艺备注 |
| :--- | :--- | :--- | :--- | :--- |
| **桌面底板 (`deskOak`)** | `#725437`（木纹） | `#9F7C57` | `#B4916B` | 自然暖橡木直纹，绝不过暗发黑 |
| **手账纸张 (`cream/ivory`)** | `#DFD1BC`（书口） | `#F4EBDD` | `#FBF7F0` | 高调洁净棚拍基准，大面板不超过 `#F4EAD6` 视觉压迫 |
| **公路 / 牛皮 (`kraft`)** | `#6D5944`（砖缝） | `#C9A87C` | `#EFE4D2`（切边） | 叠加 `road_cobble` 印刷纹样 |
| **林地 / 草坡 (`sage`)** | `#445930` | `#728656` | `#8FA36F` | 搭配 `plain_meadow` / `forest_boughs` + `translucency` |
| **山岩 / 石板 (`slate`)** | `#485968` | `#637789` | `#8498A9` | 叠加 `mountain_strata` 阶梯纹 |
| **水彩河道 (`river`)** | `#689D9D`（水线） | `#99C7C5` | `#C4E5E1` / `#FFFDF8` | 浅滩与扇贝白沫必须 `skipGtao = true` |
| **卡纸野花 (`flower`)** | `#6D8856`（茎叶） | `#DFC97B`（浅金） | `#EFEAD0`（奶油白） | 高明度低饱和，单 `InstancedMesh` 批绘 |
| **建筑暖灯 (`lanternWarm`)** | — | `#E3C889` | `#F6E29D` | 短程柔和衰减（`distance=2.8, decay=1.6`） |
| **绯红阵营 (`crimson`)** | `#9B3B37` | `#C85652` | `#E07E78` | 陆军装甲与工厂主色 |
| **蔚蓝阵营 (`azure`)** | `#3B5F7E` | `#5882A6` | `#86ACC9` | 联合司令部与河谷守军 |
| **琥珀阵营 (`amber`)** | `#AD7C22` | `#D9A441` | `#ECC46B` | 空港与高地机动部队 |
| **翠林守望 (`verdant`)** | `#325D3C` | `#4C8258` | `#78AD82` | 护林与炮兵阵地（严禁用「林海炮学」） |
| **煤烟阵营 (`soot`)** | `#54446A` | `#7A6892` | `#A291B8` | 工业要塞与铁道巨炮 |

### 天气色相偏移与暖灯强度表

| 天气 (`WeatherType`) | `shadowTint` | `highlightTint` | `hueShift` | `uPaperLeak` | 暖灯强度 (`lanternIntensity`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `clear`（晴朗） | `#E4EFF5` | `#FFF4DC` | `0.24` | `#CF9E6E` | `0.00`（晴日关闭，零片元开销） |
| `sandstorm`（沙尘） | `#DFD8E3` | `#FFE8BD` | `0.26` | `#9C622B` | `0.62` |
| `acid_rain`（酸雨） | `#D2EAE4` | `#F4F7DC` | `0.30` | `#6A7D72` | `0.78` |
| `thunderstorm`（雷暴） | `#CBDCF2` | `#EEF0FF` | `0.34` | `#5A6C8C` | `0.92`（冷风暴+暖灯强对比） |
| `smog`（煤烟） | `#DAD2E6` | `#FCE4CC` | `0.28` | `#7A6674` | `0.85` |
| `blizzard`（暴雪） | `#D6E7FA` | `#FFF9ED` | `0.30` | `#7F8EAB` | `0.82` |

---

## 3. 空间尺度、坐标系与镜头规范（Y-up）

* **世界坐标系**：右手 `Y-up`，尖顶六角格（Pointy-Top）平铺于 `XZ` 平面，随书脊微拱 `sampleMildBookArchY(wx, spreadHalfW)` 柔和抬升。
* **核心尺度基准**（`src/render/hexGeometry.ts`）：
  * 六角外接半径：`HEX_RADIUS = 0.57735`（相邻格心水平距 `1.0`）
  * 拼块纸板厚：`HEX_SLAB_HEIGHT = 0.044`（含斜切倒角总高 `0.062`）
  * 牛皮公路抬升：`HEX_ROAD_RISE = 0.016`
  * 下沉河道落差：`HEX_RIVER_DROP = -0.068`
  * 卡纸野花高度：`~0.032`（严格低于单位底盘，避免穿模与点击遮挡）
  * 单体原点：所有地形、建筑、单位模型均以**底部中心 `Y = 0`** 落地。
* **棚拍光照规范**：
  * 主光（Key）：`DirectionalLight` 位于 `(-10.5, 11.2, 6.2)`（左前上方 3:1 雕塑侧光），`2048×2048` BasicShadowMap + `PaperSoftShadows`（r172 4/6 采样 Vogel PCSS），`autoUpdate = false` 按需脏标更新。
  * 补光（Fill）：`DirectionalLight` 位于 `(7.5, 5.5, 8.2)`，柔化背光不抢主影。
  * 天光（Hemi）：`HemisphereLight` 模拟暖棚反射。
  * 建筑暖灯池：**零 `PointLight` 着色器内嵌 3 槽短程暖灯池**（`uLanternPos[3]` + `uLanternColor = #F6E29D` + `uLanternIntensity`，平方距离 `< 7.84` 早退，`NUM_POINT_LIGHTS === 0`），既保留 HQ/城市/工厂短程奶油烛光晕染，又彻底杜绝 Three.js PointLight 全屏循环开销与 shader 重编译掉帧。
* **镜头焦段规范**：
  * **对战/战术态（`match` / `diorama` / `catalog`）**：垂直 FOV **`26°`**，俯角 `46° ↔ 58°`，`Q/E` 探头 `±8°`，保障无透视畸变与后排防遮挡拾取。
  * **首页立体书展示态（`welcome_book` / Attract Tour）**：垂直 FOV **`29°`**，搭配自然移轴景深（`focusDepthRange = 1.25`, `cocRamp = 1.55`, `maxBlurPx = 7.2`）与失焦区描边淡出，中景拱桥与单位清晰锐利、前景与远景山脉柔美虚化。

---

## 4. 性能与确定性硬红线

1. **零 DOM / 零 `Math.random`**：`src/core/`、`src/ai/`、`src/data/` 及所有 Node 可测 `src/render/` 模块必须 100% 确定性（使用 `hashTile` / 确定性 PRNG），不依赖 `document` 或 `HTMLCanvasElement`。
2. **严格合批**：重复棋盘件（地砖、砖缝、公路虚线、水波、岸沫、卡纸野花）必须使用 `InstancedMesh`；静态书页/桥梁/道路/建筑部件必须经 `mergeStaticMeshesInGroup` 合批，避免 Draw Call 膨胀。
3. **静止省电与按需更新**：阴影贴图仅在单位/地形/Boss 变动时 `markShadowDirty()`；GTAO 仅在镜头/动画变化时 `markGtaoDirty()`；全屏不透明弹窗开启时暂停 WebGL 渲染（`setRenderPaused(true)`）。

---

## 5. 产出前量化自检清单（配合 `npm.cmd run qa:craft`）

每次修改 `src/render/`、`src/ui/` 样式或贴图管线后，执行 `npm.cmd run qa:craft` 并核验以下 6 项门槛：

- [ ] **零纯黑违例**：`pureBlackPct <= 0.15%`（任意有效画面严禁大面积 `#000000` 死黑）。
- [ ] **棚拍亮度中位**：战术沙盘 `lumaP50 ∈ [0.42, 0.86]`，既不发灰变暗也不过曝发白。
- [ ] **暖阴影健康度**：`shadowWarmth >= 0.08`（暗部 20% 像素保持暖纸/清透天光层次，非死黑淤泥）。
- [ ] **纸肌理与印刷丰富度**：`toothRms >= 0.008`，避免画面退化为大面积无纹理平涂。
- [ ] **色相与饱和克制**：`satMean ∈ [0.10, 0.42]`，避免刺眼荧光色破坏纸工观感。
- [ ] **零运行时重编译与控制台洁净**：`NUM_POINT_LIGHTS === 0`（暖灯走早退式 Shader 3 槽 Uniform），Playwright E2E `console.error === 0`。

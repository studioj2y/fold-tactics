# Foldout Tactics（《折页战记》，原代号 Project IronStack）项目记忆与开发规范

近未来柴油朋克题材回合制战棋（参照《高级战争：双重打击》），采用 **TypeScript + Vite + Three.js（2.5D 手工纸艺立体书沙盘）+ Preact 战情手账 HUD** 架构，兼顾桌面浏览器与手机横屏 PWA。

---

## 核心设计文档索引

* [README.md](README.md)：项目总览、3 分钟快速启动、常用脚本与调试 URL 参数速查
* [docs/REMOTE_DEV_GUIDE.md](docs/REMOTE_DEV_GUIDE.md)：异地/多设备接力开发手册（跨平台初始化、Git SOP、本地存档迁移与 AI 交接）
* [docs/GDD.md](docs/GDD.md)：核心玩法、经济、地形矩阵、12 兵种伤害表与关卡草案（v0.2）
* [docs/COMMANDERS.md](docs/COMMANDERS.md)：v2 指挥官设定（8 位玩家 CO + 3 位辛迪加反派、Day 3/5 HQ 机库出击、单一对标座驾与 Hex-ZOC 日常被动）
* [docs/TECH_STACK.md](docs/TECH_STACK.md)：引擎渲染方案、确定性状态/指令架构与触屏规范
* [docs/ART_STYLE.md](docs/ART_STYLE.md)：v1.0 手工立体书沙盘规范、长焦与三层抗遮挡拾取、`PAPER_PALETTE`、四层舞台与视觉 QA 清单
* [docs/PAPER_ASSET_PROMPTS.md](docs/PAPER_ASSET_PROMPTS.md)：20 项 `#00A8E8` Chroma-Key 纸艺立牌母版生图提示词库与 `paper:build` 热替换指南
* [docs/PORTRAIT_BRIEF.md](docs/PORTRAIT_BRIEF.md)：v3 方案 C 指挥官立绘规范（模切白边日式绘本水彩剪纸风 · 11 位 CO 单母版与 `paper:build` 验收清单）

---

## 本地环境与常用命令

* **Node.js / npm**：`package.json` 声明 `engines.node` 为 `"22.x"`（推荐 **Node 22 LTS**，本机实装 `%LOCALAPPDATA%\Programs\nodejs` v22.22.2）；Windows PowerShell 下因执行策略限制请调用 `npm.cmd` / `npx.cmd`（串联命令用 `; if ($LASTEXITCODE -eq 0) { ... }`，禁止 `&&`）；macOS / Linux 直接使用 `npm` / `npx`。
* **Python 环境**：Python 3.10 + `Pillow`（`PIL`）+ `numpy`（可用于纸艺抠像、去溢色与视觉量化体检脚本）。
* **纸艺立牌管线**：`npm.cmd run paper:build`（从 `assets/paper_raw/{terrain,units}/` 执行 `#00A8E8` 抠像、先镜像后重光、预烘 6 态建筑与 5 阵营单位，输出 `public/assets/paper/**` 与 `src/generated/paperManifest.ts`）。
* **剧情与简报插画板管线**：`python tools/paper_pipeline/build_story_plates.py`（从 `assets/{prologue_raw,briefing_raw}/` 生成标准化 `1280×720` RGB WebP 暖墨插画板至 `public/assets/{prologue,briefing}/`，强制暖棕墨色下限 `(28, 20, 16)` + 确定性棉纸肌理并校验零 `#000000` 纯黑像素）。
* **体素切片兼容脚本**：`npm.cmd run voxgen`（保留 `tools/voxgen/` 历史测试回归：`tests/core/voxgen.test.ts`）。
* **关卡自动体检**：`npm.cmd run audit:map -- <map.json>`（基于 Dijkstra 与 AWBW/GDD §7.1 规则自动检测首日速攻、中立中心厂、先手补偿、高层遮挡墙与单咽喉死锁）。
* **开发预览**：`npm.cmd run dev`（支持 `?view=diorama` / `?view=catalog` / `?map=rivet_outpost&autostart=1`；`V` / HUD 切换 `46°` / `58°` 俯角、`1×/2×/3×` 整数缩放、`Q/E` 切换 `±8°` 探视、按 `R` 归正 `0°` 与指针拖拽平移）。

---

## 项目专属开发 Skills（`.agents/skills/`）

* `ironstack-tactics-core`：不可变 `GameState` + `applyCommand` 纯函数状态流、`createRng` 种子化确定性、CO 座驾与 Tag 额外回合硬约束、`dionysus` 式无状态 AI 循环。
* `ironstack-level-and-balance`：遭遇战制图数学硬指标（`TREAD >= 12`、P2 FTA 补偿、禁中心中立厂、三路线绕行、`<= 3` 高层遮挡、`audit:map` 必跑门槛）与战役三段式/300 分 S 级评分标准。
* `ironstack-voxgen-render`：v1.0 手工立体书沙盘规范（`PerspectiveCamera(26°)`、`0°` 正放 + `±8°` 探视、`46°/58°` 双俯角、`PAPER_PALETTE` 单一来源、三层抗遮挡拾取与 `52%` Cardstock Peek、纯 Pillow `#00A8E8` 管线与战情手账 HUD）。
* `ironstack-juice-audio`：核心 `DomainEvent[]` 与 `PresentationQueue` 解耦、`PaperFxPool` 纸艺跳跃/烟团/彩纸屑飞散、轻手账反馈动效与 Web Audio 程序化柴油机械音效规范。
* `xikhar/papercraft`（完整上游归档）：`.agents/skills_archive/xikhar-papercraft/skills/papercraft/`（MIT v0.7.0，隔离保存在 `.agents/skills/` 之外以免与桌面边缘、六角格、半透明 Peek 与手账 HUD 规范冲突；其适配配方已吸收进 `ironstack-voxgen-render` 与 `ironstack-juice-audio`，随时可查阅或拷贝启用）。
* **类型检查**：`npm.cmd run typecheck`
* **单元测试**：`npm.cmd test`（Vitest）
* **视觉截图测试**：`npx.cmd playwright test --reporter=list`（Windows 默认使用本机 Edge + SwiftShader 软渲染，macOS/Linux 或设 `PW_CHANNEL=""` 时使用 Playwright Chromium，截图输出至 `qa/screenshots/`）
* **生产构建**：`npm.cmd run build`

---

## 工程红线

1. **逻辑与渲染严格解耦**：`src/core/` 与 `src/ai/` 禁止引入任何 DOM、Browser API、`Math.random()`、`Date.now()` 或 Three.js 依赖，保证纯 Node 可测与确定性。
2. **调色板单一来源**：所有渲染色彩必须引用 `src/render/palette.ts`（纸艺管线使用 `PAPER_PALETTE` / `PAPER_BACKGROUND_HEX`），禁止在渲染模块散落硬编码色值。
3. **视觉改动必跑回归**：每次修改 `tools/paper_pipeline/`、`src/render/` 或 `src/ui/` 后，必须运行 `npm.cmd run typecheck` + `npx.cmd playwright test` 并亲自打开 `qa/screenshots/*.png` 检查画面。

---

## 立绘决策记录

* **风格定型（v3 方案 C）**：全面切换为**模切白边 · 日式绘本水彩剪纸立牌（Style C）**，每名指挥官扩充为 **`12 × 5 = 60` 张 5 态立绘矩阵**（`default` / `happy` / `serious` / `shocked` 四表情 `512×512` 方牌 + `#00A8E8` RGBA `768×576` `_power` 破框必杀半身像）。
* **管线实装**：12 位 CO 母版与三表情/破框变体存放于 `assets/portraits_raw/<coId>[_{happy,serious,shocked,power}].*`（含隐藏 CO `ariel`），由 `tools/paper_pipeline/process_cutouts.py`（`npm.cmd run paper:build`）统一缩放与冷压棉纸处理并钳位零纯黑后输出至 `public/assets/portraits/*.webp`，自动注册于 `AVAILABLE_CO_PORTRAITS` 与 `AVAILABLE_CO_PORTRAIT_VARIANTS`（可用 `npm.cmd run optimize:assets` 一键瘦身 BGM 与立绘/纸片素材）。
* **v1 样张留档**：早期试作的 `blaze` / `seven` / `hilda` v1 样张保留在 `assets/portraits/rejected/` 作为历史反面参考。

---

## 当前阶段状态（Stage Status）

1. [x] **M1 核心规则与热座交互闭环**：不可变状态机、路径/射程/占领/生产/载具搭载卸载与经典/快捷双操作模式全部可玩并经 Vitest 覆盖。
2. [x] **Stage A & B 微距精工 3D 纸艺六角 × 硬 ZOC 全面合入**：完成世界空间三平面棉纸着色、全 `26` 模型 3D 折叠卡纸库、`MacroPostPipeline`（GTAO + 手账描边 + 真深度 16-Tap 圆盘景深 + 焦内微锐化）、Pointy-Top `Odd-R` 六角数学与纯兵种 Hard ZOC、`10×8` / `14×10` 偶高点对称地图与 6 向审计、持续双轴转向 `{ hullYaw, turretYaw }`、三层六角拾取与 Dual-South 52% 无重影 Peek、`[控制区 ZOC]` 印章与 `[微距镜头]` 开关。
3. [x] **C1 确定性战术 AI 与自动跟焦回放**：完成纯函数 `dionysus_v1` 战术 AI（多源穿桥 Dijkstra 寻路、期望战损比交火评估、硬 ZOC 卡位与动态造兵）、开局人机/热座模式选择、AI 回合自动跟焦展示及 `2.5×` 加速/一键跳过控制栏。
4. [x] **C2 水彩河道流动动效、程序化音效与回合提示**：`HexBoardMeshBuilder.ts` 为每格水体生成双相位顺流双 V 波纹组与沿岸扇贝白沫/深水线微幅呼吸动效（在 `match` / `diorama` / `catalog` 全局激活且 `skipGtao = true`）；新增 `src/audio/SoundBank.ts` 15 项 Web Audio 柴油机械 × 纸艺程序化音效与抽屉 `音效开 / 静音` 切换，以及非阻塞 `turn-toast` 回合提示条。
5. [x] **M2-A 指挥官座驾、HQ 机库整备与全 11 位 CO 常驻规则**：完成 [src/core/coRules.ts](src/core/coRules.ts) 与 `docs/COMMANDERS.md` v2 同步，实装 `Day 3 / Day 5` 免费 HQ 出击、回合前 `SwapCo`、阵亡能量减半/自动升任/2天冷却（`8k->12k->16k`）重建、全 11 位 CO 单兵种对标特性与 D2D 被动、Option C 3D 纸艺座驾勋章底座/燕尾旗/专属小件、诺亚/灰烬光环提示、`HQ 机库整备单`、开局双将选将及 `dionysus_v1` AI 派驻与猎杀适配。
6. [x] **M2-B 指挥官主动必杀、双重轰鸣（Tag Power）与纸艺工艺融合**：完成 [src/core/coRules.ts](src/core/coRules.ts)、[src/core/engine.ts](src/core/engine.ts) 与 `dionysus_v1` AI 的 `ActivatePower` 全量接入，覆盖 11 位 CO 方案 A 一键必杀、能量星数递增（`+20%/次` 至 `+100%`）、Tag Power 额外回合（跳过敌方回合、不结算收入/维修/空军油耗/天数，副将自动接力 SCOP 与全表羁绊加成）、轻量 `weatherTurns` 风暴/煤烟天气、底角浮动必杀印章栏、开局双重轰鸣开关、`PowerCutInBanner` 3:1 横幅演出、全 11 位方案 C 日式水彩模切卡纸立绘、以及吸收自 `xikhar/papercraft` 的 `FlapSpring` 折痕铰链弹起、去滤镜三光天气色温插值与 `1.5kHz` 暖噪纸艺音效。
7. [x] **M3-A 序章 `0-1 ~ 0-3` 战役教学与 300 分 S/A/B/C 热敏收据**：完成 `survive_days` / `turn_limit` 战役胜利/超时机制、[src/core/scoring.ts](src/core/scoring.ts) 三维评分、三张序章教学图（全过 `audit:map`）、开局战役选关页签、手账柠檬黄便利贴教学简报及 `localStorage` 评级存档。
8. [x] **M3-B 战争迷雾（Fog of War）与潜伏侦察博弈**：完成 [src/core/vision.ts](src/core/vision.ts) 视野网格、森林地面隐蔽、酸雨/煤烟天气强制迷雾、罗宾森林侦察与全图透视、行军遭遇伏击强制刹停（`UnitTrapped`）、方案 C 全域三维战情手稿 45° 排线迷雾与钢笔双实线边界、插件 1 单位视野预览圈与探路新开雾格预标、插件 2 `FlapSpring` 揭雾翻折消散与 `fog_peel` 暖噪纸响、热座换手保密遮羞卡、开局迷雾开关、脱敏 `dionysus_v1` AI，以及 `1-1 迷雾哨站` 战役关。
9. [x] **M3-C 空陆争锋与管线破壁战略扩展**：新增遭遇战地图 `skyline_airfield`（云端空港）与 `brass_conduit`（黄铜管廊），以及正篇第一幕 `1-2 空中旋翼`（常驻酸雨）、`1-3 烟囱管廊`（常驻煤烟 + `99HP` 黄铜管线接缝破壁）（全过 `audit:map` 0 错 0 警）；在引擎加入 `MapSpec.weather` / `GameState.baseWeather` 常驻天气回退机制与 `HUD` 天气标签区隔，并增强 `dionysus_v1` 对 `pipe_seam` 的主动寻路与集火破壁。
10. [x] **折页战情剧场、10 关战役扩充与隐藏秘书官「爱芮尔（`ariel`）」**：新增战前/战后双立绘对话叠层 `StoryTheaterModal` 与带迷你立绘头像的手账便签，补全旧 6 关剧本并新增 `1-4 泥沼赌局`、`2-1 电塔争锋`、`2-2 双重轰鸣`、`2-3 白羽出击`（全过 `audit:map` 0 错 0 警），并实装第 12 位指挥官 **爱芮尔「折页参谋」**（`白羽传令号` 3D 座驾、邻格补油弹+幸运保底、D2D 0~19 幸运/+20% 占领、COP/SCOP 击穿 `zero` 演算压制、通关 `2-3` 解锁进遭遇战选将池）。
11. [x] **开场 Welcome Page（`12×8` 全地形浓缩立体书巡礼 + 定制多层 SVG 折纸立体徽标）**：新增纯函数闭环巡礼轨线与浅景深光圈计算（`src/render/attractTour.ts`）、覆盖全 14 种地形的 `12×8` 无网格首页立体书 `welcome_book`（`src/render/WelcomeDioramaBuilder.ts`）、方案 A 多层矢量折纸立体徽标（`src/ui/WelcomeEmblem.tsx`），点击画面或 `Enter`/`Space` 解锁音效后 `~0.8s` 一镜拉远定格至书签主菜单（返回首页直接回主菜单；支持 `?skip_welcome=1`）。
12. [x] **FHD 视口适配、性能优化与战局状态辨识度强化**：完成 `1920×1080` 自适应 UI/立绘比例放大、渲染与 HUD 交互降卡顿优化、势力代表色统一未行动 3D 底环/信标/2D 头像角标/快捷定位按钮、精英阶梯星标、原地待命休整回血（野外 `+10 HP` / 己方兼容建筑 `+20 HP`）与 3.4 秒全盘暂停回合交接横幅（`TurnTransitionBanner` + 点击/按键跳过）。
13. [x] **M4 铁道巨炮 Boss「雷鸣号」巨构战、反派 CO 解锁、3 曲目 BGM 与 Vercel 在线试玩部署**：
   * 实装独立 `GameState.boss: RailBossState` 多格巨构机制（3 节双格车厢 `engine`/`boiler`/`turret`、Day 2+ 西进撞退/碾压、`7` 格红圈预警非致死炮击、锅炉回血/击毁降射速、CO 全屏与煤烟视野隔离），新增 `24×12` 战役关 `2-4 铁轨上的巨兽`，通关解锁辛迪加三首脑（`cinder`/`cog`/`zero`）进自定义选将池；完成 3D 折叠铁轨与列车炮模型、HUD 状态条、`BgmController` 三场景渐隐渐显 BGM 接入（`bgm_menu`/`bgm_frontline`/`bgm_boss`，`0.28` 音量复用静音），以及 `vercel.json` 在线试玩部署配置（20 项高清立体书场景立牌母版作为后续美术增值项保留）。
14. [x] **第一卷《煤烟与白羽》世界观叙事升级、战情档案馆、折页大陆战区图与 5 态 CO 立绘矩阵**：
   * 完成「千折大陆（Foldland）· 煤油纪元」世界观定调与全 11 关（`0-1 ~ 2-4`）人物群像剧本重写（剥离旧教学式对话），同步新增 `src/data/worldAtlas.ts`、`src/data/loreArchive.ts`（含后期 3D 大地图与支援好感小剧场方案 C 扩展缝）。
   * 实装 **千折大陆折页 SVG 战区图（`WorldMapView`）**（5 大地形板块、顺序逐关顺推解锁 + `[切换列表]` + 战情抽屉重温剧情模式）、**三页签《战情档案馆》（`ArchiveModal`）**（人物志 / 势力世界志 / 全 20 组 Tag 羁绊手账）与战地短电台气泡（`BattleRadioToast`）。
   * 落地 **爱芮尔防剧透机制**（`2-3` 通关前档案馆仅呈示联合司令部首席战情秘书常规文职简档且遭遇战完全隐藏 `pick-co-ariel`，过关即切换前线完全态并开放选将）、升级 `StoryTheaterModal` 幕间副题/轻打字机/情绪微动效。
   * 扩充 `12 × 5 = 60` 张立绘管线（新增 `happy` / `serious` / `shocked` 三表情方牌与 `#00A8E8` RGBA `768×576` `_power` 破框半身像 + `AVAILABLE_CO_PORTRAIT_VARIANTS` 清单与回退解析），并全面升级全屏大魄力 `PowerCutInBanner` 破框与 Tag 双人碰撞演出。
15. [x] **第一卷叙事与简报 2.0（方案 C：双阶战情卷宗、全景绘本与可折叠要务清单）**：
   * 新增 `tools/paper_pipeline/build_story_plates.py` 标准化 `1280×720` Style C 插画板管线，交付 9 张新插画板：`faction_{crimson,verdant,azure,amber,soot}_panorama.webp`、`finale_foldland_curtain.webp`（`public/assets/prologue/`）与 `cg_act1_mist_outpost.webp`、`cg_act2_white_feather.webp`、`cg_act2_rail_behemoth.webp`（`public/assets/briefing/`）。
   * 升级 `StoryTheaterModal` 为「军情卷宗（`HexBriefingMinimap` 尖顶六角格简图 + 可点击热点图钉 + CG 横幅 + 兵力对比）→ 严格单侧精雕立绘对白 + `[📋 军情卷宗]` / `[📜 记录]` 回看抽屉」两阶段架构。
   * 升级 `PrologueBookModal` 顶部时代时间轴（`prologue-era-timeline`）、势力全景跨页与第 9 页卷尾总览三大分流按钮（立即出击 `0-1` / 翻阅战情档案馆 / 翻开战记），并在对局 `MatchHud` 落地实时 `mission-checklist`、一键相机聚焦与可折叠 `mission-briefing-pill` 恢复胶囊。
16. [x] **手工纸艺视觉工艺升级 Phase 1 + Phase 2（`LAMBERT_PAPER` BRDF · r172 PCSS 软影 · 零 DOM 高明度印刷图集 · 六角无缝拼接）**（P3 规划详案见 [2026-12-08-papercraft-visual-overhaul-design.md](docs/superpowers/specs/2026-12-08-papercraft-visual-overhaul-design.md)）：
   * **Phase 1（明快 3:1 日光哑光纸张 BRDF + 软影 + 利落折痕亮边）**：[src/render/CardstockMaterial.ts](src/render/CardstockMaterial.ts) 将 `paper()` 从高光 `MeshStandardMaterial` 迁移为哑光 `MeshLambertMaterial` + `LAMBERT_PAPER` 环绕漫反射（`uPaperWrap = 0.28`、清朗暖琥珀阴影溢色 `#cf9e6e`、背光薄片透光 `uPaperTrans = 1.25` / `#ffd49e`），温和收敛三平面纤维噪点与法线振幅、移除塑料 Fresnel `cardRimTerm` 并保留迎光利落折痕切边（`<= 0.38`）、战雾排线与 Dual-Pass Peek；新增 [src/render/PaperSoftShadows.ts](src/render/PaperSoftShadows.ts) 适配 **Three.js 0.172.0** `BasicShadowMap` + `unpackRGBAToDepth` Vogel-disc 接触硬化软影（8/12 采样配 IGN 旋转 + `orLitT` 透光）；[src/render/SceneRenderer.ts](src/render/SceneRenderer.ts)、[src/render/palette.ts](src/render/palette.ts) 与 showcase builder 统一采用明快 3:1 棚拍三光（clear `2.35 / 0.58 / 0.62`）、侧逆主光 `(-10.5, 11.2, 6.2)` 与 `toneMappingExposure = 0.96`；[src/render/MacroPostPipeline.ts](src/render/MacroPostPipeline.ts) 去除双重压暗暗角（`goboStrength = 0.0`, `vignetteStrength = 0.06`）、回调轻柔暖羊皮纸 GTAO（`aoStrength = 0.38`）并保留精致外凸纸芯微亮边（`<= 0.22`）。
   * **Phase 2（零 DOM 高明度棉纸压纹图集 + 26 模型/地形与道路接缝）**：新增零 DOM / 零 `Math.random` / 零 `#000000` 的 [src/render/PaperPrintAtlas.ts](src/render/PaperPrintAtlas.ts)（10 类 `128×128` 确定性高明度压纹 `DataTexture`，均值亮度 `0.93–0.97`，包含 `plain_meadow` 清朗水彩底晕、`forest_boughs`、`mountain_strata`、`roof_shingles`、`wall_facade`、`factory_plate`、`armor_plate`、`infantry_card`、`road_cobble`、`mud_marsh`，全数通过无缝平铺校验）；[src/render/HexBoardMeshBuilder.ts](src/render/HexBoardMeshBuilder.ts) 收紧六角拼块半径至 `0.974 * HEX_RADIUS`（倒角外边距 `0.498 < 0.500`，消除黑缝并坐落于暖牛皮纸 `kraftCrease: '#6D5944'` 衬底）、加入确定性 6 折（`60°` 步进）地形 UV 去重、修复桥栏盒投影 UV，并将连续公路延长至 `0.528` 配错位防闪烁与 `road_cobble` 纹路；[src/render/CardstockModels.ts](src/render/CardstockModels.ts) 全量接入 26 种地形/建筑/兵种与雷鸣号 Boss 的压纹图集、量化分桶 `toneJitter` 与薄片 `translucency`。
17. [x] **4 支柱 3–5× 渲染性能优化全链路落地（`geometryBatch` 静态合批 · `HexBoard` 实例绘制 · 着色器减采与按需 GTAO · 遮挡/后台停绘）**：
   * **静态合批与材质收敛（[geometryBatch.ts](src/render/geometryBatch.ts), [CardstockModels.ts](src/render/CardstockModels.ts), [CardstockMaterial.ts](src/render/CardstockMaterial.ts)）**：将部件级 `toneJitter` 经 `applyVertexCreviceAO` 直接烘焙入顶点色，同色全 12 兵种材质收敛至 `<= 18`；通过零 DOM `mergeStaticMeshesInGroup` 按材质/阴影/标签合并地形道具、单位（保留 `turretPivot`、`contactDecal`、`animatedParts`）与 Boss 车厢静态子网格。
   * **棋盘全量实例化与静态合并（[HexBoardMeshBuilder.ts](src/render/HexBoardMeshBuilder.ts), [CardstockMaterial.ts](src/render/CardstockMaterial.ts)）**：着色器顶点钩子接入 `#ifdef USE_INSTANCING`（`instanceMatrix` 同步计算世界坐标与法线，War-Fog 排线与世界纸纹对齐实测 `PASS`）；六角拼块按 `PaperPrintMotif` 合为 `<= 6` 个 `InstancedMesh`（配 `setColorAt` 逐格变色与 6 折方向）、砖缝衬底/公路虚线/水波岸线白沫分别压成单次或成对 `InstancedMesh`；静态路网、桥面、铁轨与书页均合批，并将书脊附近公路 `conformGeometryToBookArch` 向下钳位（`minDy = -0.002`）防穿入平坦六角顶面。结果使 `diorama (11×8)` Draw Calls **`1,289 → 363`（-71.8%, 3.55×）**、`campaign_2_3 (18×12)` **`2,015 → 420`（-79.2%, 4.80×）**、`campaign_2_4 (24×12)` **`2,080 → 403`（-80.6%, 5.16×）**，阴影投射减少 **72%–74%**。
   * **着色器与后处理减负（[PaperSoftShadows.ts](src/render/PaperSoftShadows.ts), [CardstockMaterial.ts](src/render/CardstockMaterial.ts), [MacroPostPipeline.ts](src/render/MacroPostPipeline.ts)）**：PCSS 改为预计算 4 遮挡 + 6 过滤旋转 Vogel 采样并加双早停（全亮/深影区零循环）；三平面 7-tap 纸纹法线简化为主轴 2-tap；移除无用 `RoomEnvironment`/`PMREM` 与独立 `OutputPass`（内联至 `MACRO_TABLETOP_SHADER`），`SkipDecalGtaoPass` 支持 `markGtaoDirty()` 按需重算（静止帧跳过额外场景绘制与 GTAO/去噪两遍管线），`FHD (1080p+)` MSAA 自适应降至 `2×`，并精简为 5-tap 十字锐化与 8-tap Vogel 散景。
   * **交互期合成器与闲置省电（[src/style.css](src/style.css), [SceneRenderer.ts](src/render/SceneRenderer.ts), [src/ui/App.tsx](src/ui/App.tsx)）**：移除全屏 CSS `backdrop-filter: blur`，并在 `document.hidden` 或 `PrologueBookModal` / `ArchiveModal` 全屏遮挡时通过 `setRenderPaused` 暂停 WebGL 渲染循环，实测 `fhd-1920x1080-ui-and-portraits-scale` 端到端 Playwright 总耗时从 `6.5m` 降至 `2.0m`。

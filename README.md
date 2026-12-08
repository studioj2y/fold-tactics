# 《折页战记 · Foldout Tactics》

> 原代号 **Project IronStack** —— 近未来柴油朋克题材回合制战棋（参照《高级战争：双重打击》），采用 **TypeScript + Vite + Three.js（2.5D 手工纸艺立体书沙盘）+ Preact 战情手账 HUD** 架构，兼顾桌面浏览器与手机横屏 PWA。

---

## 核心特性

* **六角网格硬 ZOC 与确定性核心**：采用 Pointy-Top `Odd-R` 六角坐标、不可变 `GameState` + `applyCommand` 纯函数状态机与种子化 RNG（`src/core/`、`src/ai/` 零 DOM / Three.js 依赖）。
* **12 位指挥官（CO）与双将 Tag 系统**：包含 8 位常驻玩家 CO、隐藏折页参谋「爱芮尔（`ariel`，通关 `2-3` 解锁）」与 3 位辛迪加三首脑（`cinder` / `cog` / `zero`，通关 `2-4` 解锁）；支持 Day 3 / Day 5 HQ 机库免费出击、单一对标座驾 3D 徽章识别、主动 COP / SCOP 必杀，以及 Tag Power 连续行动额外回合。
* **11 关折页战役 + 4 张遭遇战地图**：涵盖序章 `0-1 ~ 0-3`、正篇 `1-1 ~ 2-4` 铁道巨炮「雷鸣号」终极 Boss 决战（含 `WorldMapView` 千折大陆战区图、`ArchiveModal` 三页签战情档案馆、9 页带时代时间轴与第 9 页出击/档案馆分流的 `PrologueBookModal` 前情绘本、两阶段 `StoryTheaterModal` 军情卷宗 `HexBriefingMinimap` + 单侧精雕立绘对白与通联记录抽屉、`S/A/B/C` 热敏收据 300 分评价、战争迷雾与管线破壁），以及 `rivet_outpost` / `twin_crossings` / `skyline_airfield` / `brass_conduit` 遭遇战图；支持通过根目录 `vercel.json` 一键部署至 Vercel 在线试玩。
* **2.5D 微距立体书沙盘 & 手账交互**：
  * `CardstockMaterial`（`LAMBERT_PAPER` 全哑光棉纸 BRDF + 暖琥珀阴影溢色 + 迎光单向裁切微边）、`PaperSoftShadows`（Three.js `0.172.0` PCSS 接触硬化软影）、`PaperPrintAtlas`（10 类零 DOM 确定性印刷拼贴 `DataTexture` + 6 折六角防平铺与 `0.528` 连续路网）、`MacroPostPipeline`（暖褐 GTAO + Gobo 棚拍光池 + 手账描边 + 真深度景深）、`FlapSpring` 揭雾/折叠动效与水彩河道波纹，以及 `SoundBank` 15 项 Web Audio 柴油机械 × 纸艺程序化音效 + `BgmController` 三场景渐隐渐显 BGM。
  * **状态识别与回合节奏**：12 × 5 = 60 张 CO 表情与破框必杀立绘矩阵、9 张 `1280×720` Style C 势力全景与战役关键事件 CG 插画板（`faction_*_panorama`、`finale_foldland_curtain`、`cg_act1_mist_outpost`、`cg_act2_white_feather`、`cg_act2_rail_behemoth`）、FHD 自适应 HUD 与高清立体书立绘缩放、可折叠实时战役要务清单与左上角 `mission-briefing-pill` 恢复胶囊、各势力专属代表色待命底环/头部标记/快捷定位胶囊、精英星级角标、原地待命休整回血（野外 `+1 HP` / 己方兼容建筑 `+2 HP`），以及可点击跳过的全盘暂停回合交接横幅。

---

## 3 分钟快速上手（跨设备通用）

运行时贴图与立绘产物（`public/assets/**`）及清单（`src/generated/*.ts`）**已直接纳入 Git 仓库**，异地新电脑**无需先配 Python** 即可启动开发与验证：

```bash
git clone https://github.com/studioj2y/fold-tactics.git
cd fold-tactics
npm ci
npm run dev
```

> **Windows PowerShell 提示**：若本机执行策略限制直接调用 `npm` / `npx`，请改用 `npm.cmd` / `npx.cmd`（例如 `npm.cmd ci`、`npm.cmd run dev`）。详细跨设备协同与存档迁移说明见 [docs/REMOTE_DEV_GUIDE.md](docs/REMOTE_DEV_GUIDE.md)。

---

## 常用脚本与调试参数

### NPM 脚本

| 命令 | 说明 |
| :--- | :--- |
| `npm run dev` | 启动 Vite 本地开发服务器（默认监听 `--host`，端口 `5173`，支持局域网手机调试） |
| `npm run build` | 执行 `tsc --noEmit` 类型检查并输出生产构建到 `dist/` |
| `npm run preview` | 预览 `dist/` 生产包 |
| `npm run typecheck` | 运行严格模式 TypeScript 检查（`tsc --noEmit`） |
| `npm test` | 运行 Vitest 核心规则、AI、地图与渲染单元测试 |
| `npm run test:e2e` | 运行 Playwright 视觉与交互 E2E 测试（Windows 默认 Edge，macOS/Linux 默认 Chromium） |
| `npm run audit:map -- <map.json>` | 使用六角图数学体检工具检查对称性、首日速攻、中立中心厂与地形遮挡 |
| `npm run paper:build` | 从 `assets/paper_raw/` 与 `assets/portraits_raw/` 重新抠像烘焙纸艺立牌与 5 态 CO 立绘（需 Python 3.10 + Pillow/numpy） |
| `python tools/paper_pipeline/build_story_plates.py` | 从 `assets/{prologue_raw,briefing_raw}/` 生成 9 张标准化 `1280×720` Style C 故事/简报插画板（暖墨防纯黑 + 棉纸肌理，需 Python 3.10 + Pillow/numpy） |
| `npm run optimize:assets` | 一键瘦身 `public/assets/` 下 BGM MP3 与 WebP 图像素材（音频可选 FFmpeg，图像仅需 Pillow） |
| `npm run voxgen` | 重新生成历史兼容体素图集（对应 `tests/core/voxgen.test.ts`） |

### 常用开发调试 URL 参数

| 参数 | 效果 |
| :--- | :--- |
| `?skip_welcome=1` | 跳过开场 `12×8` 立体书巡礼，直达书签主菜单 |
| `?unlock_all=1` | 临时全解锁 12 位可选指挥官（含隐藏 CO `ariel` 与反派 `cinder`/`cog`/`zero`），方便新机与在线试玩直接测试 |
| `?map=rivet_outpost&autostart=1` | 直接跳过菜单启动指定地图对局（热座/默认配置） |
| `?view=diorama` | 进入纸艺立体书沙盘陈列视图（配合 `&zoom=3`、`&g0cam=1` 可做微距检视） |
| `?view=catalog` | 进入全单位与地形纸艺立牌图鉴陈列模式 |

---

## 目录结构

```text
fold-tactics/
├─ .github/workflows/ci.yml   # GitHub Actions 自动验证（typecheck + vitest + build）
├─ .agents/skills/            # 项目专属 AI 开发规范 Skills
├─ assets/                    # 地图 JSON (maps/)、原始立牌/立绘母版 (paper_raw/, portraits_raw/)
├─ docs/                      # GDD、CO 设定、美术规范、远程异地开发手册等文档
├─ public/assets/             # 预烘焙立牌、CO 立绘与精灵产物（Git 已追踪，开箱即用）
├─ qa/                        # 截图输出目录（*.png 已 gitignore，保留 .gitkeep）
├─ src/
│  ├─ core/                   # 纯 TS 确定性规则引擎（状态、指令、战斗、CO 钩子、迷雾、评分）
│  ├─ ai/                     # 无状态确定性战术 AI（dionysus_v1）
│  ├─ data/                   # 兵种、地形、伤害表、CO 定义与关卡配置
│  ├─ generated/              # 自动生成的 atlasManifest.ts 与 paperManifest.ts
│  ├─ render/                 # Three.js 2.5D 纸艺沙盘、相机、着色器与后处理管线
│  ├─ audio/                  # Web Audio 程序化柴油机械 × 纸艺音效库与 BgmController 三曲目 BGM 控制器
│  ├─ input/                  # 鼠标 / 键盘 / 触屏手势统一抽象
│  └─ ui/                     # Preact 战情手账 HUD、主菜单、剧场弹窗与立绘组件
├─ tests/                     # Vitest 单元测试与 Playwright E2E 视觉回归测试
└─ tools/                     # 纸艺抠像管线 (paper_pipeline/)、地图体检 (map-audit/) 与 voxgen
```

---

## 文档索引

* [docs/REMOTE_DEV_GUIDE.md](docs/REMOTE_DEV_GUIDE.md)：**异地/多设备接力开发手册**（环境初始化、Git 协同 SOP、存档迁移与 AI 会话交接）
* [AGENTS.md](AGENTS.md)：项目工程红线、开发阶段清单与 AI 协作约定
* [docs/GDD.md](docs/GDD.md)：核心玩法、经济、地形矩阵、12 兵种伤害表与关卡草案
* [docs/COMMANDERS.md](docs/COMMANDERS.md)：v2 指挥官设定（8 位玩家 CO + `ariel` + 3 位辛迪加反派、座驾与必杀机制）
* [docs/ART_STYLE.md](docs/ART_STYLE.md)：v1.0 手工立体书沙盘视觉规范、`PAPER_PALETTE` 与相机/景深标准
* [docs/PORTRAIT_BRIEF.md](docs/PORTRAIT_BRIEF.md)：v3 方案 C 指挥官立绘规范与 `paper:build` 验收清单
* [docs/PAPER_ASSET_PROMPTS.md](docs/PAPER_ASSET_PROMPTS.md)：Chroma-Key 纸艺立牌母版生图提示词库
* [docs/TECH_STACK.md](docs/TECH_STACK.md)：历史 M0 技术选型记录（具体渲染方案以 `docs/ART_STYLE.md` 为准）

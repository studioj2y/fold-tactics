# 架构与设计规格：战役剧情扩展、折页战情剧场与隐藏指挥官「爱芮尔」（`ariel`）

- **日期**：2026-11-29
- **状态**：草案待审（已通过方案与路径 1 选型，等待设计文档终审批准）
- **关联文档**：`docs/GDD.md` §7、`docs/COMMANDERS.md` v2、`docs/PORTRAIT_BRIEF.md` v3、`docs/ART_STYLE.md`、`docs/superpowers/specs/2026-11-28-m2a-commander-vehicles-design.md`、`docs/superpowers/specs/2026-11-29-m2b-commander-powers-design.md`

---

## 1. 意图与背景（Intent & Why）

为《折页战记》（`Foldout Tactics`）的单人战役补足叙事温度、机制教学阶梯与通关解锁正反馈：

1. **引入联合司令部首席秘书官 · 爱芮尔「折页参谋」（`ariel`）**：致敬《高级战争》的奈尔（Nell），由这位温婉干练的金发美女秘书官全程担任序章教学与四国联军反击煤烟辛迪加的战情串联角色；并在新增第 10 关亲自驾车出击供玩家试用，通关后永久解锁为遭遇战隐藏指挥官（全游第 12 位 CO / 第 9 位玩家可选 CO）。
2. **补齐剧情演出的载体与现有 6 关连贯性**：现有 `0-1 ~ 1-3` 仅依赖局内无头像黄便签推进，缺少战前/战后角色对手戏（且 `0-2` 仍残留早期“堡垒号”旧称）。通过轻量数据驱动的「折页战情剧场」与带迷你立绘头像的战地便签，将绯红、苍翠、蔚蓝、琥珀四国的对抗线串成一体。
3. **补齐 4 项关键教学与角色空白**：现有战役尚未覆盖琥珀「赛文」登场、气垫坦渡河泥沼与补给车续航、中线多电塔争夺与换席节奏、`Tag Power`（双重轰鸣）实战爆发以及末日巨像（`LEV`）重甲压迫。新增 `1-4` 至 `2-3` 共 4 关后，战役扩充至 10 关，并在 `2-3` 战后收束中埋下东方铁轨震动的伏笔，无缝衔接后续 M4「铁轨上的巨兽 · 雷鸣号」Boss 战。

---

## 2. 目标、非目标与反目标（Goals, Non-Goals & Anti-Goals）

### Goals
1. **实装第 12 位 CO `ariel`**：接入核心规则（`types.ts`、`coRules.ts`、`engine.ts`、`src/data/cos/`）、`dionysus_v1` AI 必杀逻辑、3D 折叠卡纸座驾专属配饰（`CardstockModels.ts`）与方案 C 模切水彩剪纸立绘（`assets/portraits_raw/ariel.jpg` → `paper:build` → `public/assets/portraits/ariel.png`）。
2. **实装折页战情剧场与带头像便签**：新增 `StoryTheaterModal` 展示战前（`introScript`）与战后（`outroScript`）角色对白；升级局内 `tutorial-sticky` 在左侧展示说话人迷你头像；修正 `prologue_0_2` 残留旧文案。
3. **补齐 10 关完整主线与通关解锁**：为旧 6 关注入剧情对白，新增 4 张均通过 `npm.cmd run audit:map` 校验的新战役图（`campaign_1_4`、`campaign_2_1`、`campaign_2_2`、`campaign_2_3`），并以现有 `localStorage` 存档实现 `campaign_2_3` 通关解锁爱芮尔。

### Non-Goals
- 本批次**不实装** M4 铁道巨炮「雷鸣号」多格 Boss、导弹井、吊桥升降开关或双线 AI 托管战场（留待 M4 及后续里程碑，仅在 `2-3` 战后对白中预埋铁轨震动悬念）。
- 本批次**不开放** 3 位煤烟辛迪加反派 CO（`cinder`、`cog`、`zero`）给玩家选用（保留为 M4 Boss 通关奖励）。

### Anti-Goals（技术能跑也算失败）
- 严禁把对白播放进度、跳过状态或强制锁格点击引导写入 `src/core/` 纯函数状态机，以免破坏确定性回放、Vitest 纯 Node 测试或 AI 推演。
- 严禁出现任何 UI 文字溢出或截断（特别是 `launcher-co-grid` 排入第 9 枚隐藏 CO 按钮后，以及 `<= 500px` 窄高手机横屏下的 `StoryTheaterModal` 对白卡）。
- 爱芮尔立绘与造型严禁与琥珀「克劳迪娅」（金色双螺旋钻头卷 + 华丽齿轮蓬裙）撞型；立绘必须严守 `PORTRAIT_BRIEF.md` 方案 C 的「零文字/数字、零 `#000000` 纯黑、`4mm` 象牙白模切边」红线。

---

## 3. 工程与设计约束（Constraints）

1. **核心纯净红线**：`src/core/` 与 `src/ai/` 禁止引入 DOM、浏览器 API、`Math.random()`、`Date.now()` 或 Three.js；幸运骰全部走 `createRng(state.rngState)`。
2. **调色板单一来源**：所有渲染材质、3D 配件及 UI 颜色必须引用 `src/render/palette.ts`（`PAPER_PALETTE`）与 `src/style.css` `--paper-*` 变量，全局禁用 `#000000`。
3. **存档兼容性**：沿用 `CAMPAIGN_STORAGE_KEY = 'ironstack_campaign_v1'` 与现有 `CampaignProgressMap` 结构，不新增破坏旧存档的字段；解锁判定直接检查 `Boolean(campaignProgress['campaign_2_3'])`（或调试参数 `?unlock_all=1`），老玩家保留历史记录不丢失。
4. **地图硬指标与 E2E 兼容**：
   - 所有新增/修改战役图须通过 `npm.cmd run audit:map -- <map.json>`（`ERROR = 0`，且连续高遮挡地形 `OCCLUSION_WALL <= 3`、己方 HQ 至少 1 个合法邻格可供 CO 座驾空降）。
   - URL 带 `?autostart=1` 时跳过战前 `introScript`（确保现有直连截图/交互测试稳定运行）；带 `e2e_m3a=win` 或快捷测试直达胜利时可配置跳过或兼容既有测试流程（详见 §5.2）。

---

## 4. 方案对比与选型记录（Approaches）

| 方案 | 架构方式 | 优点 | 取舍与淘汰原因 |
| :--- | :--- | :--- | :--- |
| **路径 1（已选定）** | **独立 `StoryTheaterModal` 叠层 + 地图数据驱动 + 存档直连解锁** | 战前/战后双立绘同台演出剧场感强，防棋盘误触；`src/core/` 完全不掺入演出状态；后续 M4 Boss 可直接复用脚本格式。 | 需单独做好桌面与窄高手机横屏的响应式叠层排版。 |
| 路径 2 | 便签翻页合并式（全靠局内便签与结算窗文字） | 改动量最小，不用加新弹窗组件。 | 看剧情易误触棋盘，缺少双角色同台感，且会把已精简的结算收据重新塞满。 |
| 路径 3 | 引擎内嵌强引导状态机（锁格点击 + 局中停顿演出） | 可做像素级强制步进新手引导。 | 污染纯函数 `applyCommand` 状态机与 AI 搜索，老玩家重打刷 S 级体验差。 |

---

## 5. 核心设计细则（Confirmed Design & Builder Calls）

### 5.1 隐藏指挥官：爱芮尔 ·「折页参谋」（`ariel`）

#### 基础档案与定位
- **`CoId` 扩展**：`'ariel'` 加入 `src/core/types.ts` `CoId` 联合类型；`engine.ts` 的 `emptyCoRecord()` / `emptyCoBoolRecord()` 同步补齐 `ariel` 键。
- **`CoDef` 扩展（`src/core/types.ts` & `src/data/cos/index.ts`）**：
  - 为 `CoDef` 新增可选字段 `readonly unlockAfterMapId?: string;`。
  - `id: 'ariel'`、`name: '爱芮尔'`、`title: '折页参谋'`、`faction: 'azure'`（联合司令部象牙白配海军蓝镶金参谋制服，UI 与阵营边框走 `azure` 蔚蓝系）、`archetype: 'orthodox'`、`isPlayable: true`、`unlockAfterMapId: 'campaign_2_3'`。
  - `tagline`：`「沙盘推演完毕——全军按批示推进！」` *（设计调用 / Builder Call）*
  - `PLAYABLE_CO_IDS` 保持 8 位初始可选常规 CO；新增导出 `ALL_SELECTABLE_CO_IDS: readonly CoId[] = [...PLAYABLE_CO_IDS, 'ariel']` 与辅助判定 `isCoUnlocked(coId, progress, forceUnlockAll)`供选将界面与随机/兜底校验使用。

#### 立绘与 3D 纸艺模型规范
- **方案 C 单母版立绘生产与管线更新（`assets/portraits_raw/ariel.jpg` → `public/assets/portraits/ariel.png`）** *（设计调用 / Builder Call）*：
  - `docs/PAPER_ASSET_PROMPTS.md` 第 9 行的旧提示系早期地形/单位批产期遗留；本项目后续已在 `docs/PORTRAIT_BRIEF.md` v3 定型方案 C 并完成现有 11 位 CO 的 `assets/portraits_raw/<coId>.jpg`。本需求中立绘沿用 `docs/PORTRAIT_BRIEF.md` v3 方案 C 模板由 `image-generator` 生成 `1024×1024` 原画至 `assets/portraits_raw/ariel.jpg`（若外部美术替换，直接覆盖同名文件即可），并在 `tools/paper_pipeline/process_cutouts.py` 的 `ALL_COS` 与 `CO_FACTIONS` 补充 `'ariel': 'azure'` 后运行 `npm.cmd run paper:build` 输出 `512×512` `public/assets/portraits/ariel.png`；同时 `StoryTheaterModal` 与 `tutorial-sticky` 在 `AVAILABLE_CO_PORTRAITS` 暂缺时自动回退至 `CoPortraitSlot` 风格化水彩剪纸 SVG 剪影兜底。
  - 造型细则（严守方案 C 零文字/零 `#000000` 红线）：约 24 岁金发美女参谋官，柔顺暖金色侧编盘发配海军蓝参谋船形帽饰或发带（绝不用克劳迪娅式双钻头卷发），佩戴纤细黄铜半框眼镜与白羽领针，身穿象牙白配海军蓝镶金修身参谋制服（非蓬裙），左臂轻抱盖有朱砂火漆印（纯图案无字）的牛皮战情夹板，右手持黄铜白羽钢笔温柔微笑；外圈 `4mm` 象牙白模切边，底角点缀切纸白羽与金色星芒纸片。
- **座驾与 3D 配饰（`src/render/CardstockModels.ts`）**：
  - `vehicleName`: `'白羽传令号'`，`vehicleBenchmark`: `'LT'`（战略估值 `13,000G`、精英 `+10%` 攻防、硬 ZOC 控制区），`CO_VEHICLE_MOVE_OVERRIDES.ariel = 6`（与标准 `LT` 一致）。
  - 3D `case 'ariel'` 专属卡纸小件：在炮塔/车体后部斜置一枚微缩牛皮战情夹板（`kraftMat` 底板 + `ivoryMat` 叠纸 + `redMat` 朱砂火漆圆章），炮塔侧翼斜插一根黄铜白羽传令旗杆（`goldMat` + `ivoryMat` 折纸羽片）。

#### 战斗规则、被动光环与必杀数值
> **统一交火口径（设计调用 / Builder Call）**：沿用现有 `src/core/coRules.ts` `computeStrikeModifiers` 中 `seven` 与 `zero` 的既有实现机制——所有幸运区间修正均写入 `computeStrikeModifiers`（不新增 `isCounter` 分叉签名），即与赛文、零号总裁一样，攻守双方命中判定（含必杀持续至下一正常回合开始前的反击）共用同一 `luckMin..luckMax` 计算链。

1. **座驾特性 · 现场督导**：
   - **回合开始补给**：在 `engine.ts` 回合开始结算（与 `claudia` / `cog` 随行逻辑同处，位于自身常规补给之后）检查若己方 `ariel` 座驾存活于棋盘，为其相邻 6 格（`hexDistance(healer.pos, u.pos) === 1`）内所有未搭载友军**免费补满燃料与主武器弹药**（不回复 HP，保留后勤定位差异）。
   - **近身护航幸运保底**：在 `coRules.ts` `computeStrikeModifiers` 中，若出手攻击的己方单位距离己方存活的 `ariel` 座驾 `hexDistance <= 1`（包含座驾自身 `dist === 0` 与相邻 6 格友军），当次交火幸运下限抬高至 `luckMin = Math.max(luckMin, 5)`，且 `luckMax = Math.max(luckMax, luckMin)`。
2. **日常被动（D2D）· 参谋批示**（主席 `ariel` 座驾在场时生效，无负面代价）：
   - **好运加持**：全军交火幸运区间由默认 `[0, 9]` 提升为 **`[0, 19]`**。
   - **步兵快速接管**：在 `engine.ts` 执行 `Capture` 时，若 `getActiveD2dCo(state, unit.owner) === 'ariel'`，本次占领进度增量改为 `Math.floor(visualHp(unit.hp) * 1.2)`（例：满血 `10 HP` 单回合推 `12/20`，`9 HP` 单回合推 `10/20` 两回合仍可拿下 `20` 耐久建筑）。
3. **主动必杀（`ActivatePower`）**：
   - **COP（3★）· 加急公文**：`applyImmediatePower` 立即为己方增加 **`+2,000G`** 经费；必杀激活期内，己方全军交火幸运区间提升至 **`[10, 29]`**（叠享全军通用 `+10%` 攻防）。
   - **SCOP（6★）· 最高动员令**：必杀激活期内全军移动力 **`+1`**（接入 `getEffectiveUnitMove`），己方全军交火幸运区间飙升至 **`[20, 49]`**（叠享全军通用 `+10%` 攻防）。
4. **与零号总裁（`zero`）「完美演算」的优先级（关键边界决策）**：
   - `zero` 存活担任主席时，其日常被动「完美演算」仍会将敌方**常态与 D2D/光环级**幸运值（默认 `0~9`、赛文 D2D `-8~18`、爱芮尔 D2D `0~19` 与邻格 `+5` 保底）强行压归 `0`；
   - **但主动必杀级幸运覆写高于守方 D2D 被动**：当出手方处于 **`ariel` COP（`10~29`）/ SCOP（`20~49`）** 或 **`seven` SCOP 777 大满贯（`18`）** 时，不再被 `zero` 的 D2D 归零。这保证了 `2-3` 终盘对抗零号总裁时爱芮尔必杀不会沦为空转白板，符合剧情上「以最高参谋动员击穿冰冷演算」的高潮体验。
5. **Tag 羁绊与 AI 适配**：
   - `coRules.ts` `getTagSynergyInfo` 新增 **`ariel + blaze`**（`★★★★` `+20%`，组合名 **「白羽炽拳」**），直接服务 `2-3` 双将携手；其余 `ariel` 组合返回通用 `★★ +10%`。
   - `src/ai/index.ts` 增加 `ariel` 的 COP/SCOP 释放判断（优先在开火或资源紧张回合使用）。

---

### 5.2 折页战情剧场（`StoryTheaterModal`）与局内立绘便签

#### 静态剧本数据模型（`src/core/types.ts`）
```ts
export interface StoryDialogueLine {
  readonly speakerCo: CoId;
  readonly side: 'left' | 'right';
  readonly text: string;
  readonly focusCoord?: readonly [number, number];
}
```
在 `CampaignMetaSpec` 新增可选字段：
- `readonly introScript?: readonly StoryDialogueLine[];`
- `readonly outroScript?: readonly StoryDialogueLine[];`

*(全部为静态地图元数据，不在 `GameState` 内保存任何对白步进指针或播放状态。)*

#### 演出状态机与防冲突流转（`src/ui/App.tsx` + `src/ui/StoryTheaterModal.tsx`）
1. **战前剧场（`storyStage: 'intro' | 'outro' | null`）**：
   - 在 `startNewMatch` 启动 `campaign` 地图时，若该关配置了非空 `introScript`，且页面 URL **未带** `autostart=1`（确保既有自动测试与直连链接直入棋盘），则进入 `storyStage = 'intro'`、`storyLineIndex = 0`。
   - `storyStage !== null` 时：**暂停**触发 `match_start` `tutorial-sticky` 便签、屏蔽棋盘指针点击与自动聚焦计时器、隐藏底部 `info-card` 避免重叠；若当前台词配置了 `focusCoord`，自动调用 `renderer.focusWorldPoint(...)` 轻移镜头看向目标格。
   - 用户点击 `继续` 推进台词（末句按钮文案变为 `开始作战`），或随时点击右上角 `跳过`；结束时置 `storyStage = null`，随即正常弹出本关首条 `tutorial-sticky` 并聚焦首个可行动单位。
2. **局内带头像便签升级（`src/ui/MatchHud.tsx` `.tutorial-sticky`）**：
   - 保留原有柠檬黄手账便利贴结构，当 `activeHint.speakerCo` 存在且立绘可用时，在头部左侧嵌入 `36×36` 圆角带 `2px` 象牙白边的高清迷你头像，一眼区分「爱芮尔参谋指导」与「战区指挥官发言」。
3. **战后剧场与解锁印章（`outro` → `victory-modal`）**：
   - 当 `matchState.winner === 0 && matchState.mode === 'campaign'` 时，若该关有非空 `outroScript`、尚未在本局触发过 `outroShown`、且 **未命中** `e2e_m3a=win` 快速直测参数（*Builder Call：确保现有 M3-A E2E 用例不因新增弹窗中断*），先打开 `storyStage = 'outro'` 播放战后收束剧情。
   - 读完或跳过 `outro` 后（或无 `outroScript` 时直接）弹出 `victory-modal` 热敏评分收据。
   - 若本局为 `campaign_2_3` 且此前存档尚未记录 `campaign_2_3` 通关（即本次为**首次解锁**，可用 `justUnlockedAriel` 本地状态追踪），在 `victory-modal` 评分收据上方盖出一枚鎏金+朱砂印章提示条：`★ 隐藏指挥官「爱芮尔」已编入遭遇战选将池！`。

#### 界面布局、移动端兼容与选将面板锁定态
- **桌面端剧场卡（`StoryTheaterModal`）**：位于画面中下部（底边距 `22px`、`max-width: 640px`），上方透出立体书沙盘与焦点坐标；卡面上缘左右分列两位 CO 的方案 C 模切立绘（说话方 `opacity: 1; scale(1.04)`，听话方 `opacity: 0.68; scale(0.94)`，缺省仅显示说话单侧）。
- **手机横屏 `@media (max-height: 500px)`**：立绘卡尺寸收紧至 `64×64px`，卡片内边距与字号紧凑适配，保证整块剧场不超过视口高度 `52%`；`继续`/`跳过` 按钮保持 `.touch-btn` `>= 44×44px` 且零文字换行溢出。
- **遭遇战选将栏锁定格（`MatchHud.tsx` `.launcher-co-grid`）**：
  - 使用 `ALL_SELECTABLE_CO_IDS` 渲染 9 个格子（桌面 4 列自然折行成 `4+4+1` 或调整网格适配）；
  - 当 `!isCoUnlocked('ariel', props.campaignProgress)` 时，`pick-co-ariel` 渲染为 `disabled` 锁定样式（暖灰牛皮纸底 + 锁图标 `StampIcon` 或 SVG 锁头 + `爱芮尔` + 短标签 `2-3`），鼠标悬浮 `title="通关战役 2-3 解锁"`；通关 `campaign_2_3`（或 URL `?unlock_all=1`）后即刻亮起并显示爱芮尔头像，可自由编入主将/副将位。

---

### 5.3 全 10 关战役剧情脉络与新增 4 关规格表

#### 已有 6 关剧本翻新与勘误
| 关号 | 地图 ID / 名称 | 剧情脉络与角色对手戏 | 便签修正与衔接 |
| :-: | :--- | :--- | :--- |
| `0-1` | `prologue_0_1` 铆钉新兵 | 战前：爱芮尔在联合沙盘室迎新讲解六角移动与 ZOC，布雷兹在边境大桥请求立刻开火；战后：从辛迪加残部截获可疑调拨密函，正式引出后续追击。 | 局内 `0_1_start`/`0_1_zoc`/`0_1_day3` 交替使用 `ariel` 与 `blaze` 头像指导。 |
| `0-2` | `prologue_0_2` 铁壁防线 | 战前：爱芮尔与多莉在峡谷口布阵，拆解“轻坦 ZOC 封锁谷口 + 火炮隔墙输出”；战后：齿轮夫人遁走，密函指向下一处河岸哨卡。 | **勘误**：`0_2_day3` 文案将旧称“堡垒号重坦”修正为「**天元螺旋号突击车**」。 |
| `0-3` | `prologue_0_3` 步坦穿插 | 战前：罗宾携苍翠前线敌情赶来，爱芮尔点破敌军纯步兵前排无 ZOC 的破绽；战后：夺回桥梁并确认辛迪加正向苍翠腹地渗透。 | 保留 `nextMapId: "campaign_1_1"`。 |
| `1-1` | `campaign_1_1` 迷雾哨站 | 战前：步入苍翠迷雾河谷，爱芮尔警示林间伏击与电塔照明，希尔达与罗宾协同推进；战后：确认灰烬男爵正在制造浓烟掩护工厂迁徙。 | 保留 `nextMapId: "campaign_1_2"`。 |
| `1-2` | `campaign_1_2` 空中旋翼 | 战前：爱芮尔与赛琳、诺亚赶赴被酸雨笼罩的蔚蓝河谷空港，说明天气油耗与空防反制；战后：夺回制空权并锁定琥珀边境的管廊入口。 | 保留 `nextMapId: "campaign_1_3"`。 |
| `1-3` | `campaign_1_3` 烟囱管廊 | 战前：克劳迪娅出资与布雷兹强攻铜铁管廊，爱芮尔标出 `99HP` 黄铜管线接缝突破点；战后：破壁后发现后方沼泽湿地潜伏着大批气垫工兵。 | 将 `campaign_1_3.json` 的 `nextMapId` 指向 `"campaign_1_4"`。 |

#### 新增 4 关详细规格（均要求 `audit:map` 0 ERROR & `OCCLUSION_WALL <= 3`）
| 关号 | 地图 ID / 名称 | 尺寸 / 环境 | 我方 vs 敌方阵容 | 胜负目标 / `parDays` / 限期 | 核心教学与剧情定位 |
| :-: | :--- | :--- | :--- | :--- | :--- |
| **`1-4`** | `campaign_1_4` **泥沼赌局** | `14×10` 晴天明牌 `tagEnabled: true` | 琥珀 `["seven", "claudia"]` vs 辛迪加 `["cog", "cinder"]` | 夺取敌 HQ 或歼灭；`parDays: 8`，`turnLimitDays: 12`，`nextMapId: "campaign_2_1"` | **赛文首秀 + `HOV` 跨河泥沼机动 + `SUP` 补给续航**。开局配多台 `HOV`、1 台 `SUP` 与步兵；爱芮尔与赛文一唱一和展示「泥沼仅耗 1 移动绕开正面重甲、补给车紧随恢复油弹」，同时见识赛文高波动幸运骰。 |
| **`2-1`** | `campaign_2_1` **电塔争锋** | `16×10` 晴天明牌 `tagEnabled: true` | 苍翠 `["hilda", "celine"]` vs 辛迪加 `["cinder", "cog"]` | 夺取敌 HQ 或歼灭；`parDays: 9`，`turnLimitDays: 14`，`nextMapId: "campaign_2_2"` | **中线 3 座 `com_tower` 增幅电塔抢点 + `SwapCo` 换席协同**。地图中线部署 3 座对称电塔，爱芮尔点明每座 `+10%` 攻势滚雪球与希尔达/赛琳按射程/制空切换主副席的价值；战后零号总裁首次发来冷酷演算挑衅。 |
| **`2-2`** | `campaign_2_2` **双重轰鸣** | `16×12` 晴天明牌 `tagEnabled: true` | 绯红 `["blaze", "dolly"]` vs 辛迪加 `["cinder", "zero"]` | `12` 天内限时突破管廊防线并夺取 HQ；`parDays: 8`，`turnLimitDays: 12`，`nextMapId: "campaign_2_3"` | **`Tag Power`（双重轰鸣）实战爆发教学**。多线防线纵深较厚，开局配置适量前期兵力加快主副将蓄能节奏，爱芮尔在简报与 `day_3` 提示玩家等待 `Day 5` 凑齐「赤铁男爵 + 天元螺旋号」双座驾在场并蓄满 6★，触发 `★★★★ 热血钻头（+20%）` 连动两回合破阵。 |
| **`2-3`** | `campaign_2_3` **白羽出击** | `18×12` 晴天明牌 `tagEnabled: true` | 蔚蓝 `["ariel", "blaze"]` vs 辛迪加 `["zero", "cog"]` | `15` 天内击败巨像防线并夺取零号总裁 HQ；`parDays: 10`，`turnLimitDays: 15`（无 `nextMapId`，本批终章） | **`LEV` 末日巨像压迫战 + 爱芮尔首次亲征试用**。零号总裁在要道镇守 1 台 `LEV` 末日巨像（搭配护卫与空港）；爱芮尔亲自签发参谋出击令与布雷兹并肩（`★★★★ 白羽炽拳`），引导玩家用炮艇/火炮远距削血再以「最高动员令」正面击溃完美演算。战后：零号总裁撤向东方铁路网，地面传来「雷鸣号」铁轨轰鸣，正式解锁 `ariel` 进入遭遇战选将池。 |

---

## 6. 留给实施者的自由度（Left to the Builder）

1. **地图逐格拓扑与兵力微调**：4 张新地图的具体 `rows` 字符阵列、起始资金、双方预置兵力坐标及 `parDays` 微调由实施者直接设计并经 `npm.cmd run audit:map` 验证（允许按实测平衡调整 `funds` 或初始 1~2 个中立城市归属，但不得偏离各关核心教学主题与三路线反僵持约束）。
2. **台词具体文字润色**：各关 `introScript`（建议 3~4 句）与 `outroScript`（建议 2~4 句）的具体措辞由实施者编写，须控制单句不超过 55 个中文字符、保留每位 CO 的鲜明口吻且避免空洞说教。
3. **剧场 UI 动画参数**：`StoryTheaterModal` 卡片入场与立绘切换的 CSS 过渡曲线及 `ui_tap` / `paper_flap` 音效触发时机可复用现有手账弹窗风格自行微调。
4. **验证标准（供下一阶段计划参照）**：`npm.cmd run typecheck`、Vitest 单元测试（覆盖 `ariel` D2D/光环/COP/SCOP、与 `zero` 优先级交互、占领加速、存档解锁判定与 4 张新图基础可玩）、`audit:map` 全 10 关通过、以及 Playwright E2E 实测 `StoryTheaterModal` 桌面/手机横屏与选将锁定/解锁态视觉截图。

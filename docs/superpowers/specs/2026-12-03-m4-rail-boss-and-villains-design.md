# M4 架构与设计规格：铁道巨炮 Boss「雷鸣号」（2-4）、辛迪加反派解锁与 Vercel 试玩部署

- **日期**：2026-12-03
- **状态**：已由用户批准（进入实施）
- **关联文档**：[docs/GDD.md](../../GDD.md) §7.4 & §7.7、[docs/COMMANDERS.md](../../COMMANDERS.md) v2、[docs/ART_STYLE.md](../../ART_STYLE.md)、[docs/REMOTE_DEV_GUIDE.md](../../REMOTE_DEV_GUIDE.md)、[2026-11-29-campaign-story-and-ariel-design.md](./2026-11-29-campaign-story-and-ariel-design.md)

---

## 1. 意图与背景（Intent & Why）

1. **兑现 `2-3 白羽出击` 战后伏笔，交付第二幕压轴 Boss 战**：`2-3` 战后零号总裁宣布启动「铁道巨兽协议」，东方铁轨震动。M4 将把 `GDD.md` §7.7 规划的铁道巨炮 **「雷鸣号（Rail Cannon）」** 落为可玩战役关 **`2-4 铁轨上的巨兽`（`campaign_2_4.json`）**，提供「断车头止进 / 拆锅炉降射速 / 攒 Tag 强攻炮塔」三条清晰战术路线。
   * `[Builder Call]` **关卡顺延编号为 `2-4`**：原 GDD 草案中 `2-4` 的 Tag Power 教学已提前落地为 `2-2 双重轰鸣`，故本关接续 `2-3 白羽出击` 顺延编号为 `2-4`（`campaign_2_4`），由 `campaign_2_3.campaign.nextMapId` 直接衔接。
2. **正式解锁 3 位煤烟辛迪加反派 CO**：`cinder`（灰烬男爵）、`cog`（齿轮夫人）、`zero`（零号总裁）的底层规则钩子、3D 折叠卡纸座驾与方案 C 模切水彩立绘已在前序里程碑就绪。通关 `2-4`（或调试参数 `?unlock_all=1`）后，三人将正式进入遭遇战/热座自定义选将池，凑齐全部 **12 位可选指挥官**。
3. **澄清历史 2D 立牌待办条目**：旧版 `AGENTS.md` 第 13 项曾提及「20 项高清立体书场景立牌母版」，该方向在 Stage A/B 已全面演进为全真 3D 折叠卡纸模型（26 张原始母版也已存在于 `assets/paper_raw/`）。因此 M4 的美术投入聚焦于 **「雷鸣号」三节双格 3D 折叠卡纸车厢、东西向铁轨枕木与终点缓冲站、7 格朱砂轰炸预警圈**。
4. **提供 Vercel 零后端在线试玩部署**：本项目为纯静态前端 Vite SPA/PWA（`public/assets/**` 与 `src/generated/*.ts` 均已纳入 Git，无需服务端或 Python 构建步骤），补齐根目录 `vercel.json` 与远程手册部署章节后，即可一键生成桌面与手机横屏均可随时扫码/点链接试玩的在线预览地址。

---

## 2. 目标、非目标与反目标（Goals, Non-Goals & Anti-Goals）

### Goals
1. **核心 Boss 引擎（`src/core/`）**：实装独立多格实体 `GameState.boss: RailBossState | null`，支持三节双格车厢独立 `99 HP` 承伤（`LEV` 列）、地面禁行/空军可飞越不可停驻、敌回合初四步确定性调度（轰炸落弹 → 车头牵引西进并强推/碾压 → 锅炉邻格回血 → 炮塔索敌立下轮 `7` 格预警）、`'boss_destroyed'` 与 `'boss_escaped'` 胜负结算。
2. **AI 与核心适配（`src/ai/`）**：`dionysus_v1` 护卫队主动避开己方红圈预警格、协同护航并在需托管的对局中优先打击 `turret > engine > boiler`。
3. **3D 折叠卡纸巨构与反馈（`src/render/` + `src/audio/`）**：构建横跨两格的三节 3D 卡纸车厢（含炮塔朝 `telegraphCenter` 偏航抬炮管与击毁残骸态）、六角铁轨枕木与终点缓冲站、`7` 格朱砂 `#B8342A` 轰炸预警圈、列车西进平滑滑移与烟团/纸屑/炮击音效反馈，以及点击 3D 车厢精确拾取。
4. **战役新关与反派解锁（`assets/maps/` + `src/data/` + `src/ui/`）**：新增过 `audit:map` 校验的 `24×12` 关卡 `campaign_2_4.json`（含战前/战后剧场对白与便签）；解锁 `cinder`/`cog`/`zero` 并完成 12 人选将网格与顶部 Boss 状态纸签条在 `1280×720` 与 `844×390` 下的响应式零溢出排版。
5. **Vercel 部署与文档同步**：新增 `vercel.json`、更新 `docs/REMOTE_DEV_GUIDE.md` 与 `AGENTS.md` 状态清单。

### Non-Goals
* 本轮不实装第三幕 `3-1` 双线托管战场、导弹井、可升降吊桥开关或自动产兵烟囱工厂（`3-1 ~ 3-4` 留待后续扩展）。
* 本轮不重绘 26 张 2D 纸艺立牌，不修改现有 `12×12` 基础伤害矩阵，不改动前 10 关与 4 张遭遇战地图的既有平衡。
* 本轮不搭建云端存档同步或联机对战服务器（试玩与解锁继续使用本地 `localStorage` 与 `?unlock_all=1`）。

### Anti-Goals
* `src/core/` 与 `src/ai/` 严禁出现 DOM、Browser API、Three.js、Web Audio、`Math.random()` 或 `Date.now()`。
* 严禁廉价单位站在铁轨正前方「肉身堵死火车」逃课。
* 严禁敌方护卫队全灭但炮塔仍存活时，被 `resolveRoutWinner` 误判 `'rout'` 提前获胜。
* 严禁 CO 全屏攻击/溅射技能对双格车厢造成双倍伤害或无视战线磨血。
* 严禁全局出现 `#000000` 纯黑、Unicode Emoji，或在 `1280×720` / `844×390` 下发生选将按钮、Boss 状态条文字截断或溢出。

---

## 3. 备选方案对比与已拍板决策（Approaches）

### 3.1 六角铁轨排布与挡路规则（用户已拍板：**方案 A**）

| 方案 | 机制描述 | 取舍理由 |
| :--- | :--- | :--- |
| **方案 A（已选定）· 单轨 `1×6` 修长列车 + 强行撞退/碾压** | 一条东西向笔直铁轨沿单行 `railRow` 横贯全图，三节车厢首尾相连各占 2 格（共 `1×6`）。车头存活时每回合向西推进 2 格；挡在铁轨正前方的单位被强行撞向南北侧邻格并受重创，若四向无退路则直接碾毁。 | 在尖顶 `Odd-R` 六角网格下，东西向单行最贴合蒸汽装甲列车的修长比例；强撞/碾压机制彻底封死「每回合造 1,000G 步兵堵车逃课」，维持断车头/拆锅炉/炸炮塔三条硬核路线。 |
| 方案 B（已淘汰）· 双轨 `2×3` 宽体 + 遇阻停步 | 南北平行双轨共占 `2×3` 六角格，撞上阻挡单位后本步停下。 | 双轨过宽压缩战线且容易用高防单位卡死推进节奏。 |

### 3.2 底层实体建模路径（用户已拍板：**路径 1**）

| 路径 | 架构方式 | 取舍理由 |
| :--- | :--- | :--- |
| **路径 1（已选定）· 独立多格实体 `GameState.boss`** | 在 `GameState` 新增可选 `boss: RailBossState | null`，通过统一查询原语 `getBossPartAt(state, coord)` 接入寻路阻塞、射程瞄准、伤害预估与 `Attack` 指令，前 10 关与遭遇战保持 `boss: null` 零侵入。 | 天然支持「双格共享 99 HP」、免疫布雷兹击退与全屏技能、豁免护卫全歼提前判胜，也便于 Three.js 直接绘制横跨两格的完整车厢。 |
| 路径 2（已淘汰）· 伪装成特殊 `UnitState` 双格替身 | 向 `units[]` 塞入 6 个绑定同步扣血的单位。 | 会被击退、合流、全歼检测与双血条角标击穿，补丁脆弱。 |
| 路径 3（已淘汰）· 动态擦写 `TileState` 地形 | 新增车厢地形并每回合搬移擦写网格。 | 仍需跨格同步 HP，且破坏地面铁轨图层与列车顺滑位移动画。 |

---

## 4. 核心规则与 `[Builder Call]` 工程细则

### 4.1 核心类型与地图规格（`src/core/types.ts`）

```ts
export type BossPartId = 'engine' | 'boiler' | 'turret';

export interface RailBossPartState {
  readonly id: BossPartId;
  readonly name: string;
  /** 本节车厢西侧格列坐标；占 (headX, railRow) 与 (headX + 1, railRow) */
  readonly headX: number;
  readonly hp: number;
  readonly maxHp: number;
}

export interface RailBossSpec {
  readonly id: 'rail_cannon';
  readonly name: string;
  readonly owner?: number;
  readonly railRow: number;
  /** 列车最前端 engine 的初始 west 格坐标；三节依次占用 [startX..startX+5] */
  readonly startX: number;
  /** 车头抵达或越过该列 (engine.headX <= targetStationX) 即判玩家失败 */
  readonly targetStationX: number;
  readonly partMaxHp?: number;
}

export interface RailBossState {
  readonly id: 'rail_cannon';
  readonly name: string;
  readonly owner: number;
  readonly railRow: number;
  readonly targetStationX: number;
  readonly parts: readonly [RailBossPartState, RailBossPartState, RailBossPartState];
  /** 炮塔剩余冷却回合；<=1 且未刚开火则本回合锁定预警，0 表示已锁定等待下回合落弹 */
  readonly turretCooldown: number;
  /** 已锁定的 7 格梅花轰炸中心坐标；null 表示当前未进入预警态 */
  readonly telegraphCenter: Coord | null;
}
```

* **`MapSpec` 与 `GameState` 扩展**：
  * `MapSpec` 新增 `readonly boss?: RailBossSpec;`。
  * `GameState` 新增 `readonly boss: RailBossState | null;`（常规地图为 `null`；有 `spec.boss` 时初始化 `parts` 顺次为 `engine (startX)`、`boiler (startX + 2)`、`turret (startX + 4)`，默认 `hp = 99, maxHp = 99`，`turretCooldown = 1`，`telegraphCenter = null`）。
* **`WinReason` 扩展**：新增 `'boss_destroyed' | 'boss_escaped'`。
* **`DomainEvent` 扩展**：
  * `BossDamaged { bossId, partId, attackerId, pos, damage, remainingHp }`
  * `BossPartDestroyed { bossId, partId, coords: readonly Coord[] }`
  * `BossMoved { bossId, fromHeadX, toHeadX, steps }`
  * `BossUnitRammed { unitId, unitType, owner, from, to: Coord | null, damage, destroyed }`
  * `BossBoilerHealed { bossId, unitIds: readonly string[] }`
  * `BossTelegraphed { bossId, center: Coord, affectedCoords: readonly Coord[] }`
  * `BossBombarded { bossId, center: Coord, hitUnitIds: readonly string[], damage: number }`

### 4.2 阻塞、瞄准、交火与结算规则（`[Builder Call]`）

1. **铁轨与车厢占据判定（`src/core/pathfinding.ts`）**：
   * 导出纯函数 `getBossPartCoords(railRow, part)`、`getBossPartAt(state, coord)`、`getBossOccupiedKeys(boss)` 与 `getBossTelegraphCoords(state)`。
   * **通行与停驻**：列车全部 6 格（含 `hp <= 0` 的已毁车厢残骸格，保持车身连贯不断节）对地面移动类型（非 `AIR`）视为不可进入；对 `AIR`（`GUN` / 飞行 CO 座驾）可飞越但不可停驻在车厢格内。未被车厢占据的铁轨格保留其地图底层地形消耗（`road` 耗 `1`），单位可自由穿过与停驻。
   * **控制区与隐蔽**：车厢本身不施加六角硬 ZOC（`exertsZoc = false`），不提供森林隐蔽，确保玩家可通过 `HOV`/`WLK`/`GUN`/`LT` 贴轨包夹。
2. **瞄准、伤害与 CO 隔离（`src/core/coRules.ts` & `src/core/engine.ts`）**：
   * **合法目标**：`getAttackableTargets` 在常规敌军与 `pipe_seam` 之外，将射程内 `hp > 0` 的 `BossPart` 占据格纳入攻击目标；同一节车厢的两格均可被点选攻击（`previewCombatForecast` 返回 `isSeam: false, isBossPart: true, bossPartId`），对同一 `partId` 扣减同一份 `part.hp`。
   * **伤害公式**：沿用 `computeStrikeModifiers` 目标类型 `'LEV'`（即全兵种按对阵 `LEV` 末日巨像的基础伤害表计算），`terrainStars = 0`、`defPct = 100`、无反击（`minCounter = maxCounter = 0`）。多莉 `pipe_seam` 2× 特攻不触发于车厢。
   * **布雷兹近战技能对齐 `pipe_seam`**：车厢属于巨构设施而非常规 `UnitState`，故布雷兹座驾近战打击车厢时**不触发**击退（`UnitPushed`）、撞墙伤（`CoKnockbackSlam` `+15 HP`）与 SCOP 击杀再动（`RelentlessRefreshed`）。
   * **CO 全屏/溅射隔离**：诺亚 SCOP `-20`、灰烬男爵 SCOP `-10`、多莉 SCOP 掘进与赛琳流星雨溅射仅作用于常规 `UnitState`，不对车厢扣血。
   * **充能与战绩统计**：
     * 攻击车厢按 `25,000G`（对标 `LEV`）核算**仅攻方** CO 能量（`dealtStars * 0.5` / 副席 `* 0.25`），**不向 `boss.owner` 发放受击充能**（对齐 `pipe_seam`，防止辛迪加借车厢挨打白嫖 ~8.3★ 无限开大）；攻方 `stats` 正常累计 `attacksMade`、`damageDealtHp`，击毁任意一节车厢计 `kills += 1` 与 `enemyValueDestroyed += 25,000G`。
     * 列车轰炸（`BossBombarded`）与碾压/撞退（`BossUnitRammed`）视作场地机关伤害，双方均**不**借此获取 CO 充能；单位被列车碾压/撞毁时正常计入受害方的 `unitsLost += 1` 与 `ownValueLost`（用于 S 级战力/技术评分）。
   * **胜利锁定与防提前判胜**：
     * 击毁 `turret`（`newHp <= 0`）立即触发 `winner = unit.owner, winReason = 'boss_destroyed'`。
     * 当 `state.boss !== null` 且 `turret.hp > 0` 时：① `resolveRoutWinner` 豁免 `state.boss.owner` 方的常规单位全灭判负；② 若玩家占领敌方 `hq`，该 `hq` 正常降级为己方 `city`（切断敌方后续 CO 出击），但**不提前触发 `'hq_captured'` 判胜**，确保击败炮塔车是唯一胜利途径；玩家方全灭或失去己方 `hq` 仍正常判负。
   * **迷雾与煤烟交互（`src/core/vision.ts`）**：
     * 尽管 `2-4` 开局 `fogEnabled: false`，灰烬男爵（`cinder`）释放 COP/SCOP 召唤 `smog` 后会激活 `isEffectiveFogActive(state)`。由于巨构列车声震全图且炮击带弹道预警，**列车三节车厢本体、血量状态条与 `7` 格 `telegraphCenter` 红圈始终对玩家全局可见**（`maskStateForViewer` 不隐藏 `boss`）。
     * 反过来，步骤 4 炮塔索敌在 `isEffectiveFogActive(state)` 为真时遵循 `computeVisionState(state, boss.owner)`，仅瞄准对辛迪加可见的玩家单位（林间隐蔽单位可借煤烟掩护躲避锁定；若无可见单位则瞄准玩家 `hq`）。
   * **锅炉中途损毁补偿**：若玩家在 `telegraphCenter === null`（装填阶段）击毁 `boiler` 且当前 `turretCooldown === 1`，当即将 `turretCooldown` 增至 `2`，使「拆锅炉降射速」在本轮装填即刻兑现。

### 4.3 敌方回合初「雷鸣号」四步确定性调度（`[Builder Call]`）

在 `runTurnStartSettlement` 中，当 `playerIdx === state.boss.owner` 且 `state.winner === null` 时，按固定顺序执行以下 4 步（置于回合开始基础收入与常规单位刷新之后）：

1. **步骤 1 · 巨炮轰炸落弹**：
   * 若 `turret.hp > 0 && boss.telegraphCenter !== null`：对全图满足 `hexDistance(u.pos, boss.telegraphCenter) <= 1`（中心 + 6 邻格共 `7` 格）的未搭载常规单位（不区分敌我）造成 `50` 点内部 HP（`-5` 可视 HP）轰炸伤害，**非致死保底留 `1` HP（`Math.max(1, u.hp - 50)`）**。
   * 落弹后清空 `telegraphCenter = null`，记录 `firedThisTurn = true`，并重置 `turretCooldown = boiler.hp > 0 ? 1 : 2`。
2. **步骤 2 · 车头牵引西进与强推撞退/碾压（方案 A）**：
   * 若 `engine.hp > 0` 且 **`initialState.day >= 2`**（Day 1 敌首回合为蒸汽升压准备期，仅立预警不前进，详见 §5.1 节奏校验）：循环执行最多 `2` 次单格西移（每次全体车厢 `headX -= 1`）：
     * 每次西移 `1` 格前，检查新进入的前端格 `frontCoord = { x: engine.headX - 1, y: boss.railRow }` 是否有未搭载单位 `blocker`：
     * 若有 `blocker`，按固定六角邻格顺序 **`['NW', 'SW', 'NE', 'SE']`** 查找脱离铁轨的侧翼逃生格（必须在地图内、非列车占格、无其他单位、且对 `blocker` 的 `moveType` 可通行）。
     * **若找到逃生格**：将 `blocker` 移入逃生格（清空原格占领进度）并施加 **`40` 点内部 HP 致死型撞击伤害**；若 `hp <= 40` 则击毁该单位（触发 `UnitDestroyed`，若为 CO 座驾则联动 `applyDestroyedUnitCoEffects`、若为运输车则连带清理乘员并同步全歼检查）。
     * **若四向均无逃生格**：`blocker` 被直接碾毁（`UnitDestroyed`，连带乘员与 CO 惩罚）。
     * 完成该步 `headX -= 1` 后立即判定 `engine.headX <= boss.targetStationX`；若成立，立刻触发 `MatchEnded { winner: boss.owner, reason: 'boss_escaped' }` 并终止后续步骤。
3. **步骤 3 · 锅炉邻格抢修**：
   * 若 `boiler.hp > 0`：遍历己方（`owner === boss.owner`）所有未搭载常规单位，若其位置与 `boiler` 两格中任一格满足 `hexDistance <= 1`，回复 `+10` 内部 HP（上限 `100`）。
4. **步骤 4 · 炮塔索敌与下轮红圈锁定**：
   * 若 `turret.hp > 0 && !firedThisTurn`：
     * 若 `turretCooldown <= 1`：遍历全图非列车占格，计算以该格为中心的 `7` 格梅花阵内所有对 `boss.owner` 可见（受 `computeVisionState(state, boss.owner)` 约束）且未搭载的玩家单位（`owner === 0`）战略价值总和（按 `getUnitStrategicBaseValue(u) * (u.hp / 100)` 累加；若红圈覆盖己方单位则微幅减分防误伤；若全图无可见玩家单位，则以玩家 `hq` 为中心）。平局优先取 `x` 更小、再取 `|y - railRow|` 更小、再取 `y` 更小。写入 `telegraphCenter` 并将 `turretCooldown = 0`，发送 `BossTelegraphed`。
     * 否则 `turretCooldown -= 1`。

> **节拍验证**：
> - `boiler` 存活时：`Day 1` 锁圈 → `Day 2` 落弹并重置 `cooldown = 1` → `Day 3` 锁圈 → `Day 4` 落弹（稳定 **每 2 天 1 炮**，且每次落弹前玩家总有完整 1 回合撤离）。
> - `boiler` 击毁后：落弹后重置 `cooldown = 2` → 下一回合 `cooldown: 2 -> 1`（静默装填）→ 再下一回合 `cooldown <= 1` 锁圈 → 再下一回合落弹（稳定 **每 3 天 1 炮**）。

### 4.4 `dionysus_v1` AI 适配（`src/ai/index.ts`）

* **躲避预警**：AI 移动评分对落入 `getBossTelegraphCoords(state)` 内的落点施加重罚（`-25,000`），且站在预警圈内的己方护卫单位优先向安全格撤离。
* **护卫与反 Boss 兼容**：敌方护卫队以 `engine` / `turret` 附近前方/侧翼阵位作为高权重前线锚点，拦截试图靠近铁轨的 `GUN`/`HOV`/`KAT`；若测试场景下由 AI 接管玩家方，AI 将射程内存活车厢纳入高优先级攻击目标（`turret` 权重高于 `engine` 与 `boiler`）。

---

## 5. 关卡 `2-4`、反派解锁与渲染 / UI 规范

### 5.1 关卡设计：`assets/maps/campaign_2_4.json`（`[Builder Call]`）

* **尺寸与节奏验算**：选用 **`24×12`** 宽幅地图（符合 `GDD §7.2` 大型战役规格），铁轨铺设在 `y = 5`：
  * 起点：`startX = 18`（`engine` 占 `18..19`、`boiler` 占 `20..21`、`turret` 占 `22..23`）。
  * 终点缓冲站：`targetStationX = 2`（玩家 `hq` 在 `(1, 6)` 紧邻终点站）。
  * **推进窗口验算**：因 `Day 1` 敌首回合列车蒸汽升压不前进，从 `Day 2` 起每回合向西 `2` 格：`18 → 16(D2) → 14(D3) → 12(D4) → 10(D5) → 8(D6) → 6(D7) → 4(D8) → 2(D9 判负)`。共给予玩家 **8~9 个完整作战日**，既能靠前期 `GUN`/`HOV` 突袭断掉车头，也能在中路交战后用 `Day 3 / Day 5` 出击 CO 座驾并攒出 `Tag Power` 两连回合拆掉炮塔，远优于 `20×12` 仅 `5~6` 天冲线导致的过早压死。
* **兵力与地形**：
  * 玩家（`azure` 或由玩家自选 CO，`[Builder Call]` 设 `lockLoadout: false`，默认 `cos: ["blaze", "ariel"]`，`funds: 10000`）：开局配置 `HQ + 2 座铸造厂 + 1 座夺占中立空港 + 前锋 LT/HOV/HOW/GUN/INF/SUP`；
  * 辛迪加（`soot`，`cos: ["cinder", "cog"]`，`funds: 6000`）：护卫编制包含 `WLK/LT/FLK/HOW/INF` 沿南北翼护航；
  * 地形严格遵守 `audit:map`（`OCCLUSION_WALL <= 3`、`0` 错误）、南北含森林/山地/河道与公路三线突破路径，无迷雾（`fogEnabled: false`），`tagEnabled: true`，`parDays: 8`。
* **剧情与串联**：
  * `assets/maps/campaign_2_3.json` 补充 `"nextMapId": "campaign_2_4"`；
  * `campaign_2_4.json` 配置 `introScript`（灰烬男爵与齿轮夫人押运「雷鸣号」出战、布雷兹与爱芮尔分析三节车厢弱点）、`outroScript`（雷鸣号停摆、辛迪加三首脑撤入烟囱塔并正式解锁至自定义选将池）及 `match_start` / `day_2` 战地便签。

### 5.2 三位反派 CO 解锁与 12 人选将布局（`src/data/cos/` & `src/ui/`）

* **`src/data/cos/index.ts`**：
  * 将 `cinder`、`cog`、`zero` 改为 `isPlayable: true` 与 `unlockAfterMapId: 'campaign_2_4'`，并加入 `UNLOCKABLE_CO_IDS: ['ariel', 'cinder', 'cog', 'zero']`。
* **`src/ui/MatchHud.tsx` & `src/style.css`**：
  * 修复未解锁按钮的硬编码提示文案 `2-3`，改为从 `CO_DEFS[coId].unlockAfterMapId` 动态提取关卡代号（`campaign_2_3 → 2-3`、`campaign_2_4 → 2-4`）。
  * `.launcher-co-grid` 针对 12 枚选将胶囊调整自适应列数与紧凑高度（全部按钮保持 `>= 44×44 CSS px`），保证 `1280×720` 与 `844×390` 手机横屏下不开裂、无滚动死区且零文字截断。

### 5.3 3D 折叠卡纸巨构、拾取与 HUD 反馈（`src/render/` + `src/audio/` + `src/ui/`）

1. **铁轨与预警圈（`HexBoardMeshBuilder.ts`）**：
   * 当地图存在 `boss` 时，沿 `railRow` 从 `targetStationX` 至 `width - 1` 铺设牛皮纸枕木（`kraftDeep`）、双轨铁条（`sootDark` / `amberDark` 金属纸条）及位于 `(targetStationX, railRow)` 的朱砂警示挡车缓冲器（`skipGtao = true`）。
   * 若 `telegraphCenter` 非空，在对应 `7` 格表面绘制半透明朱砂 `#B8342A` 瞄准内环与十字交叉准星带（`skipGtao = true`）。
2. **三节 3D 折叠卡纸车厢（`CardstockModels.ts` & `SceneRenderer.ts`）**：
   * 新增 `buildCardstockRailBossGroup`：在统一的 `CardstockMaterial` 暖光棉纸规范下构建三节跨 `2×HEX_COL_SPACING` 的折纸巨构：
     * **`engine`（装甲车头）**：斜切推土防撞铲、煤黑与陶土饰带装甲车体、高耸铆接烟囱（带缓慢漂浮 `prop_smoke_puff`）；
     * **`boiler`（锅炉车）**：双联紫光真空管压力釜与黄铜管路；
     * **`turret`（炮塔车）**：八角重装旋转底座 + 可随 `telegraphCenter` 实时转向并微微仰起的长身管重炮（`turretPivot`）。
   * 当某节 `hp <= 0` 时，平滑压低高度切换为焦煤残骸态保留在编组内；`engine.headX` 变化时在渲染帧循环中以指数阻尼平滑滑移整列火车世界 `X` 坐标。
   * **3D 拾取与角标**：`PaperPicking` 将存活车厢的 3D 网格写入 `unitTargets3D`（允许在 `idle` 或 `aiming` 态直接点车厢任何位置返回对应车厢格坐标）；屏幕投影置顶显示每节车厢的 `HP` 徽章（仅满血 `99` 之外或固定显示清晰数值 `99` 便于玩家算血）。
3. **HUD 与音效（`MatchHud.tsx`、`SoundBank.ts`、`App.tsx`）**：
   * 顶部增加紧凑手账纸签条 `[data-testid="boss-status-bar"]`（仅 `state.boss !== null` 时展示）：显示 `雷鸣号 · 车头 99 | 锅炉 99 | 炮塔 99 · 距终点 16 格`（`844×390` 窄屏自动精简为紧凑数字胶囊避免撞击 `.match-top-left` / `.match-top-right`）。
   * 监听 `BossDamaged`、`BossPartDestroyed`、`BossUnitRammed`、`BossBombarded` 驱动 `PaperFxPool` 烟团、彩色纸屑爆散与 `SoundBank` 暖噪低频重炮/蒸汽汽笛音效（全部低于 `1.6kHz` 暖噪门限）。

---

## 6. Vercel 在线试玩部署方案

1. **适用性结论**：《折页战记》纯客户端运行（Vite 6 + Preact + Three.js + Web Audio），所有切图与立绘均已预烘焙进 `public/assets/**` 与 `src/generated/*.ts`，构建命令 `npm run build`（即 `tsc --noEmit && vite build`）可在标准 Node 22 容器中数秒完成，**100% 适合部署至 Vercel 作为免费线上试玩版**。
2. **新增 `vercel.json`（仓库根目录）**：
   * 显式锁定 `framework: "vite"`、`buildCommand: "npm run build"`、`outputDirectory: "dist"`；
   * 配置基础安全头（`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`）；
   * 为 `/assets/(.*)` 设置长效只读缓存、为 `index.html` 与 `manifest.webmanifest` 设置 `max-age=0, must-revalidate` 确保每次推送新版本即时生效。
3. **文档更新（`docs/REMOTE_DEV_GUIDE.md`）**：
   * 增补第 6 章「Vercel 在线试玩与预览部署指南」，说明 GitHub 仓库绑定 Vercel 后的自动 `main` 生产部署 + 分支 Preview 链接机制，以及配合 `?unlock_all=1` / `?skip_welcome=1` 快速发给测试朋友试玩的 URL 组合。

---

## 7. 验收与验证清单（Verification Plan）

* `npm.cmd run audit:map -- assets/maps/campaign_2_4.json`：`0 ERROR / 0 WARN`。
* `npm.cmd run typecheck`：严格模式零错误。
* `npm.cmd test`（Vitest）：新增 `tests/core/railBoss.test.ts` 覆盖双格共享 HP、LEV 伤害计算、锅炉破坏降频、车头撞退/碾压、终点站判负、全歼豁免、CO 全屏隔离、反派解锁与评分结算，以及 `tests/render/` 对 Boss 模型与铁轨几何的 Node 单元测试，全量全绿。
* `npx.cmd playwright test --reporter=list`：新增 `campaign_2_4` 对局开打、铁轨/三节车厢/红圈预警、12 人选将界面在 `1280×720` 与 `844×390` 下的零溢出及视觉截图检查，`0` 控制台错误，并逐张审阅 `qa/screenshots/*.png`。
* `npm.cmd run build`：确认生产包 `dist/` 打包零警告通过（可直接对接 Vercel 构建）。

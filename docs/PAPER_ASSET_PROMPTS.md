# IronStack Phase-1 AI 纸艺立牌母版生图提示词清单（`#00A8E8` Chroma-Key Pack · 全 26 张）

当图像生成服务可用时，可按本清单生成 **26 张 1:1 孤立纸艺立体微缩母版**（14 张地形/建筑/动态件 + 全部 12 兵种），放至 `assets/paper_raw/terrain/` 与 `assets/paper_raw/units/` 后执行一次命令即可热替换游戏内全部 162 张高精纸艺 cutout：

```powershell
npm.cmd run paper:build
```

> **立绘管线更新（2026-12-04）**：指挥官人物立绘已统一采用我方 5 态图生图流程（基于 `assets/portraits_raw/<coId>.jpg` 方案 C 定稿母版，扩展 `happy` / `serious` / `shocked` 与 `#00A8E8` 背景 `power` 必杀动作立牌），规范与提示词详见 [PORTRAIT_BRIEF.md](PORTRAIT_BRIEF.md) 与 [2026-12-04-world-narrative-and-archive-design.md](superpowers/specs/2026-12-04-world-narrative-and-archive-design.md)，经 `npm.cmd run paper:build` 自动输出至 `public/assets/portraits/`。

---

## 1. 全局风格与抠像锁定词（Style & Negative Lock）

* **参考母版**：`g0_sf1_battle_diorama_1795618521776.jpg`（立体书沙盘光影）与 `g0_sf2_unit_closeup_1795618778848.jpg`（多层卡纸兵种材质）
* **`STYLE_LOCK`**：
  > Handcrafted folded cotton cardstock miniature model in the exact tactile papercraft studio style of Project IronStack Gate G0: crisp 2-3mm off-white `#FBF7F0` paper thickness edges, matte cold-press paper fiber texture `#F4EBDD` & kraft brown accents `#C9A87C`, subtle studio directional light from upper-left (`3200K`) with warm `#3A2A1E` fold crevices, 26-degree tabletop front-three-quarter diorama view. Isolated single model centered on a completely flat, solid, unlit bright chroma-cyan `#00A8E8` studio background.
* **`NEGATIVE_LOCK`**：
  > NO cast shadow on the cyan background, NO outer white sticker outline, NO wooden desk or checkerboard background, NO multiple copies, NO 2D flat ink vector lines, NO text/letters/numbers/labels, NO grey concrete or neon glow, NO human faces or portraits.

---

## 2. Layer-2 地形与建筑（14 张 -> `assets/paper_raw/terrain/<name>.{png,jpg}`）

### 自然地形（4 张）
1. **`mountain_a`**: *Isolated folded sage-green cardstock (`#6E8B4E`) twin mountain peaks with notched ivory `#FBF7F0` paper snow caps and kraft base tab, flat unlit `#00A8E8` cyan background.*
2. **`mountain_b`**: *Isolated asymmetric faceted olive/sage cardstock mountain crag with cream paper ridge fold and white snow cap, flat unlit `#00A8E8` cyan background.*
3. **`forest_a`**: *Isolated cluster of 3 slotted 3D matcha-sage paper pine trees mounted on a round kraft paper standee base, flat unlit `#00A8E8` cyan background.*
4. **`forest_b`**: *Isolated cluster of 2 rounded olive cardstock deciduous trees plus 1 slotted pine tree on a small kraft paper base, flat unlit `#00A8E8` cyan background.*

### 管线、桥梁与动态件（5 张）
5. **`drawbridge_arch`**: *Isolated arched kraft & cream cardstock truss drawbridge model in ~25° three-quarter view with paper rivets, flat unlit `#00A8E8` cyan background.*
6. **`pipe_wall`**: *Isolated horizontal corrugated dark taupe/kraft cardstock industrial pipeline wall segment with cream bolted flange collars, flat unlit `#00A8E8` cyan background.*
7. **`pipe_seam`**: *Isolated cracked industrial paper pipeline joint with exposed terracotta `#C85652` weak-point patch and ivory repair valve, flat unlit `#00A8E8` cyan background.*
8. **`prop_smoke_puff`**: *Isolated sculptural 3-lobe layered matte ivory `#FBF7F0` paper steam/smoke cloud cutout, flat unlit `#00A8E8` cyan background.*
9. **`prop_radar_dish`**: *Isolated folded cream cardstock miniature parabolic radar dish on tiny swivel peg, flat unlit `#00A8E8` cyan background.*

### 可占领中性建筑（5 张 — 纯 Pillow 管道自动烘焙 `neutral` + 5 阵营共 6 态）
> 注：墙体保持纯白奶纸 `#F4EBDD` / 牛皮纸 `#C9A87C`，**仅屋顶、旗帜或门楣装饰采用哑光陶土红 `#C85652`**，以便 `process_cutouts.py` 单层精准染出 6 套配色。

10. **`city`**: *Isolated layered cream cardstock block town houses with tiny punched dark ink `#3A2A1E` windows and terracotta `#C85652` pitched paper roofs, flat unlit `#00A8E8` cyan background.*
11. **`factory`**: *Isolated cream cardstock diesel factory hall with terracotta `#C85652` sawtooth skylight roof & doorway stripe plus twin tall kraft paper smokestacks, flat unlit `#00A8E8` cyan background.*
12. **`airport`**: *Isolated cream cardstock curved air hangar with terracotta `#C85652` roof stripe & tiny attached cream radar control tower, flat unlit `#00A8E8` cyan background.*
13. **`com_tower`**: *Isolated cream bunker base supporting a tall tapered lattice cardstock radio spire with terracotta `#C85652` banner fin, flat unlit `#00A8E8` cyan background.*
14. **`hq`**: *Isolated grand multi-tiered cream & kraft command fortress citadel with central spire and prominent terracotta `#C85652` pitched roof & flag, flat unlit `#00A8E8` cyan background.*

---

## 3. Layer-3 全部 12 兵种母版（12 张 -> `assets/paper_raw/units/<ID>.{png,jpg}`）

> 统一要求：**正面略偏右（facing RIGHT）的 26° 桌面斜俯视**，主涂装为陶土红 `#C85652` 水粉卡纸 + 牛皮纸 `#C9A87C` / 奶白 `#F4EBDD` 卷纸炮管与车轮，`process_cutouts.py` 会自动镜像并重打左上棚拍高光（保证面向左侧单位阴影不穿帮），再烘焙全 5 阵营配色与 `64×64` 像素命中掩码。

15. **`INF`（突击步兵·单兵剪纸小人）**: *Strictly ONE SINGLE chibi folded cardstock rifleman figurine standing on a tiny oval kraft paper foot disc (oversized terracotta `#C85652` helmet, **opaque cream `#F4EBDD` paper visor strip with ZERO human face/eyes/skin**, rolled kraft paper rifle with bayonet facing RIGHT), NEVER 3 soldiers in one image, flat unlit `#00A8E8` cyan background.*
16. **`EXO`（重装外骨骼）**: *Chunky terracotta `#C85652` cardstock diesel-powered exosuit miniature with cream cuirass, opaque ivory slit visor (NO human face), shoulder missile pods, and twin arm cannon facing RIGHT on a small kraft paper tab, flat unlit `#00A8E8` cyan background.*
17. **`SCT`（轮式侦察车）**: *Nimble 6-wheel terracotta `#C85652` cardstock scout armored buggy with rolled dark-ink tires, cream bonnet stripe, rear spare wheel, and roof MG facing RIGHT on a neat kraft paper tab, flat unlit `#00A8E8` cyan background.*
18. **`SUP`（装甲补给车）**: *Boxy tracked terracotta `#C85652` cardstock armored supply truck facing RIGHT on a kraft paper base tab, covered ivory `#FBF7F0` & kraft canvas cargo bed with spare fuel drums, unarmed cab, flat unlit `#00A8E8` cyan background.*
19. **`LT`（轻型巡洋坦）**: *Chibi layered terracotta `#C85652` cardstock light tank with chunky espresso-ink paper tracks, 4 cream hubcap roadwheels, curved turret hatch, and prominent rolled cream/kraft gun barrel with muzzle brake facing RIGHT on a kraft tab, flat unlit `#00A8E8` cyan background.*
20. **`HOV`（涡轮气垫坦）**: *Sleek amphibious terracotta `#C85652` cardstock hover-tank facing RIGHT on a kraft paper tab, chunky dark espresso-ink pleated paper air-cushion skirt, rear twin ducted kraft turbo-fans, and turret cannon pointing RIGHT, flat unlit `#00A8E8` cyan background.*
21. **`WLK`（四足步行机甲）**: *Chibi quadrupedal terracotta `#C85652` cardstock diesel spider-walker mech facing RIGHT on a kraft paper tab, 4 articulated kraft & dark ink folded legs, cream slit optic visor, and heavy hull cannon pointing RIGHT, flat unlit `#00A8E8` cyan background.*
22. **`LEV`（末日巨像）**: *Massive super-heavy terracotta `#C85652` cardstock Leviathan siege tank facing RIGHT on a kraft paper tab, double-wide layered ink tracks, chunky cream front dozer ram blade, stepped citadel turret with twin heavy kraft cannon barrels pointing RIGHT, flat unlit `#00A8E8` cyan background.*
23. **`HOW`（自行榴弹炮）**: *Open-topped terracotta `#C85652` cardstock SPG howitzer on tracks with rear recoil spade and long elevated cream/kraft artillery barrel (~38° upper-right) facing RIGHT on a kraft tab, flat unlit `#00A8E8` cyan background.*
24. **`KAT`（蒸汽火箭车）**: *Wheeled terracotta `#C85652` cardstock multi-tube steam Katyusha rocket truck facing RIGHT on a kraft tab, armored paper cab with angled kraft rocket launcher pod aimed ~35° upper-right showing ivory rocket nose cones, flat unlit `#00A8E8` cyan background.*
25. **`FLK`（四联高射炮）**: *Terracotta `#C85652` cardstock anti-air tank with twin elevated autocannon barrels pointing upper-right and small foldable ivory parabolic radar dish facing RIGHT on a kraft tab, flat unlit `#00A8E8` cyan background.*
26. **`GUN`（双旋翼炮艇·无地面底座）**: *Chibi terracotta `#C85652` cardstock twin-rotor gunship helicopter hovering facing RIGHT (**NO ground kraft base tab**, clean paper landing skids only), opaque cream `#F4EBDD` cockpit canopy (NO pilot face), twin ivory paper rotor discs and chin turret pointing RIGHT, flat unlit `#00A8E8` cyan background.*

---

## 4. 验收与热替换命令

1. 将上述图像放入 `assets/paper_raw/terrain/` 与 `assets/paper_raw/units/`（支持 `.png` / `.jpg` / `.webp`）。
2. 执行流水线并输出 G1 校验拼图：
   ```powershell
   npm.cmd run paper:build
   python tools/paper_pipeline/process_cutouts.py --contact-sheet qa/g1_contact_sheet.png
   ```
3. 执行完整门禁：`npm.cmd run typecheck; npm.cmd test; npx.cmd playwright test` 并检查 `qa/screenshots/`。

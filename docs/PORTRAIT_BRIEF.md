# 指挥官立绘美术指南与出图指令（Portrait Brief v3 · 方案 C）

> 本文档定义 **《钢铁层叠：双重轰鸣》** 的正式指挥官立绘规范——**方案 C · 模切白边 · 日式绘本水彩剪纸立牌**，取代早期 v1 美漫尝试与 v2 Gainax 纯黑赛璐璐草案。

---

## 1. 风格定型：为什么切换为方案 C（模切水彩剪纸风）

* **世界观无缝统一**：游戏本体是微距手工纸艺立体书沙盘（`#E8DAC3` 暖橡木桌面、`#F4EBDD` 冷压棉纸、`#3A2A1E` 暖墨棕钢笔线、全局禁用 `#000000` 纯黑）。方案 C 让指挥官与棋盘上的 `3mm` 模切纸偶共用同一种桌游配件语言，放入拍立得相框或斜切必杀横幅时毫无割裂感。
* **单母版全端复用**：每位 CO 仅维护 **1 张 `1024 × 1024` 方形立牌母版**（存放于 `assets/portraits_raw/<coId>.jpg`），同时供开局选将头像（`24×24`）、左下角拍立得相框与 `3:1` 必杀斜切横幅（裁切聚焦人脸 `object-position: center 22%`）复用，砍掉重复产图量并确保五官/色彩绝对一致。
* **历史反面档案**：早期 v1 试作（交叉排线过多、证件照站姿、希尔达画老）归档于 `assets/portraits/rejected/` 留作反面对照。

---

## 2. 视觉工艺规范（Visual & Craft Spec）

1. **线稿与比例**：温和圆润的日式绘本水彩角色比例，暖墨棕钢笔线（`#3A2A1E`，**严禁 `#000000` 纯黑线条与死黑块面**）。
2. **着彩**：通透的日式淡水彩 / 轻水粉叠涂，保留纸白高光、轻水痕晕染与冷压纤维肌理，阵营色彩对齐 `PAPER_PALETTE.factions`（绯红 `#C85652`、蔚蓝 `#5882A6`、琥珀 `#D9A441`、苍翠 `#4C8258`、煤烟 `#7A6892`）。
3. **模切立牌装帧**：角色半身像与随身道具外圈统一包裹约 **`4mm` 象牙白冷压卡纸模切白边（`#FBF7F0`）**，向 `#E8DAC3` 暖橡木牛皮棉纸底板投下柔和暖棕纸片投影，外缘辅以 `1~2` 片同工艺层叠剪纸小配饰（流云、火花、齿轮、烟云、晶棱等）。
4. **零文字红线**：画面内（含扑克牌、金币、怀表、晶片）严禁出现任何英文字母、阿拉伯数字、日文汉字、签名、Logo 或 UI 边框。
5. **管线后处理**：运行 `npm.cmd run paper:build`（[process_cutouts.py](../tools/paper_pipeline/process_cutouts.py)）会自动将 `assets/portraits_raw/<coId>.jpg` 统一缩放为 `512 × 512 PNG`、叠加确定性冷压棉纸纤维与微弱阵营角落水彩洗痕，并将暗部钳位至暖墨下限，输出到 `public/assets/portraits/<coId>.png` 且自动更新 `AVAILABLE_CO_PORTRAITS`。

---

## 3. 通用出图风格块（Style C Prompt Block）

### STYLE BLOCK
```text
Handcrafted Japanese watercolor papercraft cutout standee portrait (1:1 square), slightly stylized warm rounded Japanese picture-book watercolor character proportions. Outlined in warm sepia-brown ink lines (#3A2A1E, strictly NO #000000 pure black outlines or black shadows) with soft transparent watercolor/gouache washes and visible paper grain. The entire character bust and props are framed by a clean ~4mm die-cut ivory cardstock white border (#FBF7F0) that casts a soft warm-brown paper drop shadow onto a textured warm oak-kraft cotton paper backdrop (#E8DAC3), accented by 1-2 small layered paper-cut motif slips behind the cutout edge.
```

### NEGATIVE BLOCK
```text
Strictly NO text, NO letters, NO numbers, NO digits, NO kanji, NO logos, NO signatures, NO watermarks, NO UI frames. Strictly NO pure #000000 black ink or black solid shadows, NO western comic cross-hatching, NO 3D render, NO photorealism.
```

---

## 4. 11 位指挥官单母版定稿摘要

| `coId` | 指挥官 | 阵营 | 核心识别要素与模切纸片配饰 |
| :--- | :--- | :--- | :--- |
| `blaze` | 布雷兹「炽拳」 | 绯红联邦 | 火焰刺猬头、额头焊接风镜、绷带胸膛 + 破损陶土红披风、举起铆接黄铜液压铁拳露齿大笑；纸切火焰与蒸汽片 |
| `dolly` | 多莉「钻头」 | 绯红联邦 | ~22 岁，螺旋卷毛、大圆飞行风镜、工装裤别扳手、背后巨型螺旋钻头绕过肩头、星眼灿笑；纸切碎石与火花片 |
| `celine` | 赛琳「蓝色流星」 | 蔚蓝同盟 | 碎短发、左眼下短疤、挂脖黄铜风镜、棕色飞行夹克、大幅飘扬水粉蓝围巾、敬礼自信笑；纸切流云片 |
| `noah` | 诺亚「雨师」 | 蔚蓝同盟 | 和蔼老年海将（允许温润岁月纹）、卷云白大胡子、叼木烟斗、斜撑小伞下飘着迷你切纸小雨云与雨滴 |
| `claudia` | 克劳迪娅「黄金齿轮」 | 琥珀共和 | 金色双螺旋钻头卷发、单片眼镜、芥末金齿轮蓬裙、齿轮折扇半遮得意笑；纸切黄铜齿轮与无字光面金币 |
| `seven` | 赛文「幸运七」 | 琥珀共和 | 紫褐高礼帽、单片眼镜、燕尾服、手握**纯花色无字无数字**扑克牌与点数骰子、眨眼坏笑；纸切四角星与菱片 |
| `hilda` | 希尔达「静默」 | 苍翠议会 | ~28 岁年轻顺滑肌肤（**严禁皱纹**）、银长发、绣绿叶黑布眼罩、双耳黄铜听音喇叭耳机、军衣挂弹壳、抬手指挥淡笑；纸切绿叶与声波弧线 |
| `robin` | 罗宾「林中狐」 | 苍翠议会 | 狐耳兜帽插枝叶、脸颊绿迷彩条纹、烟雾弹斜挎带、比狐狸手势坏笑；纸切森林树叶与卷曲苔绿烟团 |
| `ariel` | 爱芮尔「折页参谋」 | 联合司令部（蔚蓝） | 白金/浅钛金色大波浪长发、高冷沉静神情、白手套轻推黄铜半框眼镜、象牙白配海军蓝参谋制服、单手怀抱朱砂火漆牛皮战情夹板（不执笔）；模切白边外环绕多层切纸白羽与散落羽片 |
| `cinder` | 灰烬男爵 | 煤烟辛迪加 | 铆接烟囱造型高礼帽持续冒烟、防毒面具透出柔紫镜光、紫灰燕尾服扶黄铜手杖剧场鞠躬；多层紫灰切纸烟云 |
| `cog` | 齿轮夫人 | 煤烟辛迪加 | 慈祥圆润中年女总管、圆框黄铜眼镜、牛皮围裙、背后展开机械臂同时编织紫围巾与握大扳手；纸切齿轮片 |
| `zero` | 零号总裁 | 煤烟辛迪加 | 一尘不染象牙白三件套西装配灰紫领带、银灰短发、额前薄荷绿菱形晶片、戴手套双手在胸前指尖相抵冷漠平视；纸切几何棱镜片 |

---

## 5. 交付与构建验收清单

* [x] **零文字 / 零纯黑**：全部 11 张图均无字母/数字/水印，`process_cutouts.py` 强制暗部暖墨下限，无 `#000000`。
* [x] **工艺统一**：11 张均具 `4mm` 象牙白模切边、暖棕纸影与统一冷压棉纸颗粒。
* [x] **全端挂载**：`npm.cmd run paper:build` 后 `AVAILABLE_CO_PORTRAITS` 自动导出完整 11 项，选将卡、拍立得槽与 Cut-in 横幅全部自动启用。

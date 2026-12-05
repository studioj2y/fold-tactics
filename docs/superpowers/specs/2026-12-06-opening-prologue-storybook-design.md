# Foldout Tactics — Opening Prologue Storybook Design Spec

Date: 2026-12-06
Status: Approved (Route A — Interactive Pop-Up Storybook Theater)

## 1. Overview & Goals
Add an interactive opening prologue storybook ("前情提要") that introduces the *Foldout Tactics* (*折页战记*) world lore and each of the 5 factions separately in the signature macro papercraft / pop-up book art style.

- **Triggers**:
  1. **Welcome Idle Auto-Play**: Automatically fades in after **8 seconds** (`PROLOGUE_IDLE_TRIGGER_MS = 8000`, overrideable via `?prologue_idle_ms=`) of inactivity on the Welcome Screen, resetting on pointer/touch/keyboard/wheel/resize activity.
  2. **Manual Replay**:
     - Top-left button (`前情提要`, `data-testid="welcome-prologue-btn"`) on the Welcome Screen (stops propagation so it opens the prologue instead of entering the main menu).
     - Button (`前情提要`, `data-testid="title-prologue-btn"`) inside `.title-sub-row` on the Title Menu.
- **Duration & Structure**: 9 slides (~52 seconds total):
  - **Slides 1–3 (World Canon Plates)**: 3 bespoke 16:9 papercraft-watercolor spreads with gentle Ken Burns motion, center-fold crease overlay, and concise 2-line narration:
    1. `static_calamity` (`6500ms`) — 纪元前 30 年 · 静电浩劫
    2. `kerosene_age` (`6500ms`) — 新历元年 · 煤油纪元
    3. `old_silicon_mystery` (`6500ms`) — 暗流涌动 · 旧硅余烬
  - **Slides 4–8 (Separated 5 Faction Spreads)**: Left/right open-book spread (`5500ms` each). Left page renders the interactive Origami World Atlas SVG focused on that faction's territory plus pop-up 2D cardstock building & unit cutouts; right page displays faction stamp, geography, tactical overview, and Polaroid CO portraits:
    4. `faction_crimson` — 绯红联邦（布雷兹、多莉）
    5. `faction_verdant` — 苍翠议会（罗宾、希尔达）
    6. `faction_azure` — 蔚蓝同盟（赛琳、诺亚）
    7. `faction_amber` — 琥珀共和（克劳迪娅、赛文）
    8. `faction_soot` — 煤烟辛迪加（灰烬男爵、齿轮夫人、以及加盖朱砂「绝密」印章的代号·零剪影卡）
  - **Slide 9 (Finale)**: `volume_one_finale` (`4500ms`) — `<WelcomeEmblem />` + 「第一卷 · 煤烟与白羽」收束页。

## 2. Spoiler & Audio Policies
- **No Spoilers**:
  - `zero` on the Soot Syndicate slide uses a darkened classified silhouette card (`classified: true`) stamped `绝密`.
  - `ariel` ("白羽") is omitted from the opening prologue so her late-game reveal remains intact.
- **Audio & Controls**:
  - Page turns trigger `paper_flap`; faction stamps and skip trigger `ui_stamp`.
  - Manual opening unlocks `SoundBank` and `BgmController` (`bgm_menu`).
  - Idle auto-open before user gesture remains gracefully muted without throwing Web Audio warnings, exposing an inline `开启声音` pill (`data-testid="prologue-unlock-audio-btn"`) when audio is not yet unlocked and not muted.
  - Supports clickable dots (`0..8`), Prev/Next buttons, Pause/Resume, Skip/Close (`Esc`), and keyboard arrows (`ArrowLeft`, `ArrowRight`, `Enter`, `Space`).

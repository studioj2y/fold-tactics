# 异地与多设备接力开发手册（Remote & Multi-Device Guide）

本手册面向《折页战记 · Foldout Tactics》（仓库：<https://github.com/studioj2y/fold-tactics>），用于保证你在**不同电脑、不同城市或不同操作系统（Windows / macOS / Linux）**之间无缝切换开发进度，并避免跨机环境差异、代码冲突或本地存档丢失。

---

## 1. 异地新机首次环境初始化

### 1.1 必装工具（所有设备）

* **Git**：建议安装最新版 Git（Windows 自带 Credential Manager；macOS 可用 `xcode-select --install` 或 Homebrew）。
* **Node.js**：`package.json` 声明 `"engines": { "node": "22.x" }`，推荐安装 **Node 22 LTS**（与本机 `v22.22.2` 及 CI 环境一致）。

首次拉取并启动：

```bash
git clone https://github.com/studioj2y/fold-tactics.git
cd fold-tactics
npm ci
npm run dev
```

* 启动后浏览器访问 `http://localhost:5173`。
* **Windows PowerShell 提示**：若遇到脚本执行策略阻止 `npm` / `npx`，可直接运行 `npm.cmd` / `npx.cmd`，或执行一次：
  ```powershell
  Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
  ```
* **首次 Git 作者信息检查**（如新电脑尚未配置过全局身份）：
  ```bash
  git config user.name "studioj2y"
  git config user.email "studioj2y@users.noreply.github.com"
  ```

### 1.2 按需安装工具（非日常改代码无需配置）

* **Python 美术管线**（仅当你修改了 `assets/paper_raw/` 或 `assets/portraits_raw/` 并需要执行 `npm run paper:build` 时安装）：
  * Python `>= 3.10`
  * 安装依赖：`pip install pillow numpy`
  * **说明**：`public/assets/**` 与 `src/generated/paperManifest.ts` 已随 Git 提交，纯改 TS/Render/UI 代码时**不需要 Python**。
* **Playwright E2E 视觉测试浏览器**：
  * **Windows**：[playwright.config.ts](../playwright.config.ts) 默认自动选用系统自带的 Microsoft Edge（`channel: 'msedge'`），通常免下载即可运行 `npx.cmd playwright test`。
  * **macOS / Linux**（或无 Edge 的 Windows 环境，通过设置 `PW_CHANNEL=""` 强制使用 Chromium）：需执行一次：
    ```bash
    npx playwright install chromium
    ```

---

## 2. 异地接力标准作业流（SOP）

### 2.1 离开当前设备前（收工 4 步）

切勿把未提交修改留在本机硬盘里跨地出发：

```bash
git status
npm run typecheck && npm test && npm run build
git add -A
git commit -m "<简洁描述本次改动>"
git push origin main
```

> **PowerShell 串联提醒**：Windows PowerShell 5.1 不支持 `&&`，请逐行运行或用 `; if ($LASTEXITCODE -eq 0) { ... }`。

### 2.2 到达异地设备后（开工 3 步）

```bash
git fetch origin
git pull --rebase origin main
# 若 git pull 输出显示 package-lock.json 有更新，请补跑：
npm ci
npm run dev
```

### 2.3 半成品跨机暂存（禁止只靠 `git stash`）

`git stash` 只保存在单机 `.git/` 中，换电脑看不到。若功能未做完就要换机器继续：

```bash
git switch -c wip/你的功能名
git add -A
git commit -m "wip: 暂存跨设备进度"
git push -u origin wip/你的功能名
```

到另一台机器后直接 `git fetch origin && git switch wip/你的功能名` 即可接续；完成后合并回 `main` 并删除远程临时分支。

### 2.4 常见合并冲突处理

* 优先每次开工前执行 `git pull --rebase origin main`。
* 若跨机修改了原始美术资源导致 `src/generated/paperManifest.ts` 文本冲突：**不要手工编辑 manifest**，先保留或合并 `assets/paper_raw/` / `assets/portraits_raw/` 的图片，再重新运行 `npm run paper:build` 覆写生成文件即可。

---

## 3. 仓库同步边界与本地存档迁移

### 3.1 哪些文件会同步 / 哪些不会

| 类别 | 路径 | 是否随 Git 同步 | 说明 |
| :--- | :--- | :---: | :--- |
| 核心源码与数据 | `src/`（含 `src/generated/`）、`tests/`、`tools/` | ✅ 同步 | 所有规则、渲染、UI 与自动生成清单 |
| 预烘焙与原始美术 | `public/assets/**`、`assets/maps/`、`assets/paper_raw/`、`assets/portraits_raw/` | ✅ 同步 | 异地新机克隆即可直接运行游戏与跑测试 |
| 文档与 AI 规范 | `README.md`、`AGENTS.md`、`docs/`、`.agents/` | ✅ 同步 | 设计文档与编码约束随库走 |
| 构建/依赖/缓存 | `node_modules/`、`dist/`、`.vite/`、`__pycache__/`、`*.tsbuildinfo` | ❌ 忽略 | 在新机通过 `npm ci` / `npm run build` 还原 |
| 测试截图与体素缓存 | `qa/screenshots/*.png`、`playwright-report/`、`test-results/`、`assets/vox_generated/*.vox` | ❌ 忽略 | 避免高频截图污染 Git 历史；需要时跑测试或 `npm run voxgen` 重新生成 |
| 本地私有草稿/密钥 | `.superpowers/`、`.env`、`.env.*`、`.DS_Store`、`Thumbs.db` | ❌ 忽略 | 永远不要把个人 API Key 或本地日志提交到仓库 |

### 3.2 战役进度与隐藏 CO（`ariel`）跨设备迁移

战役通关评级与隐藏指挥官「爱芮尔（`ariel`）」解锁状态保存在浏览器 `localStorage` 中（见 [src/ui/campaignProgress.ts](../src/ui/campaignProgress.ts)，键名为 `ironstack_campaign_v1`），**不会随 Git 同步**。换机器后有两种方式恢复：

1. **快捷开发测试解锁**：在浏览器地址栏加上 `?unlock_all=1`（例如 `http://localhost:5173/?skip_welcome=1&unlock_all=1`），立即在遭遇战选将池解锁全部可用 CO。
2. **精确导入导出存档 JSON**（打开游戏页面 → 按 `F12` 进入 DevTools Console）：
   * **旧电脑导出**（自动复制到剪贴板）：
     ```js
     copy(localStorage.getItem('ironstack_campaign_v1') || '{}')
     ```
   * **新电脑导入**（粘贴上一步得到的 JSON 字符串并刷新）：
     ```js
     localStorage.setItem('ironstack_campaign_v1', '<粘贴导出的JSON>'); location.reload();
     ```

---

## 4. AI 编程助手（Antigravity / Codex / Claude Code）异地交接约定

项目根目录的 [AGENTS.md](../AGENTS.md) 与 `.agents/skills/` 会随 Git 自动带到任意新机器。在新电脑打开仓库继续协作时建议遵守：

1. **里程碑收工必更状态**：每次完成一个阶段性改动准备 `push` 前，顺手更新 [AGENTS.md](../AGENTS.md) 底部的 `## 当前阶段状态（Stage Status）`。
2. **新机开场提示**：在异地开启新对话时，只需让 AI 阅读 `AGENTS.md` 和你当前想做的需求即可快速恢复上下文，无需重新口述过往聊天记录。
3. **禁止删除历史留档目录**：`assets/paper_raw/`、`assets/portraits/rejected/`、`.agents/skills_archive/` 均属有意保留的基线资产，异地清理磁盘时请勿误删。

---

## 5. 局域网真机调试与跨平台排障

* **手机横屏联调**：`npm run dev` 已配置 `--host`。只要电脑和手机处于同一 Wi-Fi / 热点，在手机浏览器访问终端输出的 `http://<局域网IP>:5173` 即可直接测试横屏触控与缩放。
* **换行符统一**：仓库通过 [.gitattributes](../.gitattributes) 强制源码（`.ts` / `.tsx` / `.css` / `.md` / `.json` 等）统一以 `LF` 存储在 Git 中，Windows 脚本（`.cmd` / `.bat` / `.ps1`）保持 `CRLF`，多媒体/字体保持 `binary`。若在旧环境出现大面积虚空换行 diff，可执行一次 `git add --renormalize .` 后再查看。
* **Playwright 端口与渲染超时**：
  * 如果 `4173` 端口被占用，可通过环境变量指定端口：`PW_PORT=4175 npx playwright test`。
  * 无独显环境（如远程 SSH / 轻薄本 / CI）运行 3D 截图测试时，SwiftShader 软渲染每张截图约耗时 2–3 秒；`visual.spec.ts` 已为此预设较大超时，尽量按模块过滤运行单个用例（注意 `-g` 参数中**不要使用 `|` 正则**，防止 shell 管道误解析），例如：
    ```bash
    npx playwright test tests/e2e/visual.spec.ts -g "desktop-1280x720-diorama"
    ```
* **大文件警戒**：GitHub 单文件硬上限为 `100 MB`（> `50 MB` 会警告）。后续新增 `assets/paper_raw/` 或 `assets/portraits_raw/` 母版图时，建议控制单张图片不超过 `5–10 MB`。

---

## 6. Vercel 在线试玩与预览部署指南

本项目采用纯客户端架构（Vite 6 + Three.js + Preact + Web Audio），全部静态切图与立绘均已在仓库预烘焙完成，配合根目录 `vercel.json` 即可零后端部署至 Vercel 提供线上试玩。

1. **自动构建规则**：
   * 关联 GitHub 仓库 `studioj2y/fold-tactics` 后，Vercel 使用 `npm run build`（即 `tsc --noEmit && vite build`）生成 `dist/`。
   * 推送至 `main` 分支会自动触发 **Production** 生产域部署；推送到特性分支或提交 PR 会生成独立的 **Preview** 预览链接，方便远程对比验收。
2. **线上试玩快捷参数**：
   * `?skip_welcome=1`：跳过开场立体书巡礼，直达书签主菜单。
   * `?unlock_all=1`：临时解锁全 12 名 CO（含爱芮尔与辛迪加三首脑 `cinder` / `cog` / `zero`），方便朋友在线体验完整遭遇战编组。
   * `?map=campaign_2_4&skip_welcome=1`：直达 M4「雷鸣号」铁道巨炮决战关。
3. **缓存策略（`vercel.json`）**：
   * `/assets/*` 采用 `max-age=31536000, immutable` 长效缓存，加速全球试玩加载。
   * `index.html` 与 `manifest.webmanifest` 采用 `max-age=0, must-revalidate`，确保每次新版本推送后刷新页面即刻生效。

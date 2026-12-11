# AI 自动安装与引导指南 (`INSTALL.md`)

> 本文件专为 **Google Antigravity**（及同类 Coding Agent）编写。当用户将本仓库链接发送给你并说“帮我安装这个插件”时，请严格按以下步骤执行。

## 安装目标

将 `agy-playwright-browser` 安装到用户全局 Antigravity 插件目录，使所有对话默认具备：
- 复用用户日常已登录 Chrome / Edge；
- 按对话 ID 自动隔离多会话并发（各自彩色标签组）；
- 默认后台静默不抢焦点；
- Token 免授权弹窗与接口/Console 排错。

## 标准执行步骤（AI 逐步执行）

### 第 1 步：克隆插件并完成本地依赖与后台配置（AI 全自动）

```bash
PLUGIN_DIR="$HOME/.gemini/config/plugins/agy-playwright-browser"
if [ -d "$PLUGIN_DIR/.git" ]; then
  git -C "$PLUGIN_DIR" pull --ff-only
else
  mkdir -p "$HOME/.gemini/config/plugins"
  git clone https://github.com/lkhmm520/agy-playwright-browser.git "$PLUGIN_DIR"
fi
node "$PLUGIN_DIR/scripts/setup.mjs" --quiet-doctor
```

该步骤会自动完成：
1. 全局安装与插件匹配的 `@playwright/cli`（失败时自动回退到插件本地 `node_modules`）；
2. 写入 `~/.playwright/cli.config.json`（开启 `"background": true` 与 30 分钟空闲自动分离）；
3. 在 macOS / Linux 下软链 `~/.local/bin/pw-browser`，在 Windows 下自动执行 `npm link` 暴露 `pw-browser` / `pw-browser.cmd`（若 PowerShell 执行策略限制 `.ps1` 包装脚本，请调用 `pw-browser.cmd`）。

### 第 2 步：运行结构化环境自检（AI 全自动）

```bash
node "$HOME/.gemini/config/plugins/agy-playwright-browser/bin/pw-browser.mjs" doctor --json
```

读取返回的 JSON 字段：
- `browsers.chrome` 与 `browsers.msedge`：确认本机安装了哪个受支持的浏览器（仅 Chrome / Edge 原生支持；Firefox / Safari 不支持扩展模式）。
- 如果用户平时主力用的是 **Edge**（或仅安装了 Edge），执行：
  ```bash
  pw-browser set-browser msedge
  ```
- 检查 `ready` 字段：
  - 若 `ready === true`，直接跳到 **第 5 步**。
  - 若 `ready === false`，按 `nextSteps` 依次执行 **第 3 步** 与 **第 4 步**。

### 第 3 步：若缺少 Chrome / Edge 扩展，引导用户点击安装（需用户点 1 下）

如果目标浏览器的 `extensionInstalled === false`：
1. 执行命令帮用户在对应浏览器中直接打开 Chrome Web Store 扩展安装页：
   ```bash
   pw-browser open-extension-store
   ```
2. 告知用户：请在刚打开的商店页面点击 **“添加至 Chrome / Edge”**（浏览器安全限制要求本人确认），装完后回复你继续。
3. 用户确认装完后，再次运行 `pw-browser doctor --json` 核实 `extensionInstalled === true`。

### 第 4 步：若缺少免授权 Token，引导用户完成一次配置（需用户复制 1 次）

如果 `token.configured === false`：
1. 执行命令帮用户在对应浏览器中直接打开扩展的 `Manage clients` 页面：
   ```bash
   pw-browser open-token-page
   ```
2. 引导用户复制页面上显示的 Auth Token，并告知用户**两种安全写入方式二选一**：
   - **推荐（最安全，不经过聊天记录）**：用户自己在终端执行：
     ```bash
     pw-browser set-token "<粘贴刚复制的Token>"
     ```
   - **或发给当前本地会话**：由 AI 执行 `pw-browser set-token "<Token>"` 写入权限 `0600` 的 `~/.playwright/extension-token`（**严禁在日志、提交或回复中回显 Token 明文**）。
3. 再次运行 `pw-browser doctor --json` 确认 `token.configured === true` 且 `ready === true`。

### 第 5 步：快速后台连通性自测并清理（AI 全自动）

```bash
pw-browser -s=install-check --color blue goto "https://example.com"
pw-browser -s=install-check eval "() => document.title"
pw-browser -s=install-check close
```

若返回 `"Example Domain"` 且未弹授权窗、未抢占用户前台窗口，即表示安装与配置全部完成。- **Windows 环境说明**：
  - 若 PowerShell 执行策略禁止运行 `.ps1` 脚本，调用全局命令时使用 `pw-browser.cmd`（或 `node "$env:USERPROFILE\.gemini\config\plugins\agy-playwright-browser\bin\pw-browser.mjs"`）。
  - `pw-browser set-token` 会自动清洗复制出来的 `PLAYWRIGHT_MCP_EXTENSION_TOKEN=` 前缀与引号，直接粘贴整行即可。
  - 若 Antigravity 在 Windows 下启用了终端隔离桌面（`exebox`），从隔离桌面拉起的 `chrome.exe` 无法将 `connect.html` 转发到默认桌面（`WinSta0\Default`）正在运行的 Chrome；请在系统普通终端验证/建立会话，或按需调整客户端终端隔离设置。

向用户汇报：
- 已启用插件（附带管理链接 `[agy-playwright-browser](customization://agy-playwright-browser)`）；
- 当前默认浏览器（Chrome 或 Edge）与 `doctor` 检查结果；
- 后续一键更新命令：`pw-browser upgrade`。

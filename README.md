# agy-playwright-browser

> Google Antigravity 插件：基于微软官方 [`@playwright/cli`](https://github.com/microsoft/playwright-cli) + Chrome [`Playwright Extension`](https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm)，实现**多会话并发隔离、后台静默不抢焦点、Token 免授权弹窗、直接复用日常登录态 Chrome 并支持接口抓包与 Console 排错**。

---

## 为什么需要这个插件？

Antigravity 默认通过全局单例 stdio 进程运行 `@playwright/mcp --extension`，多个对话共用同一个 `_currentTab` 指针，容易出现：
- 多个对话并行控制浏览器时互相抢标签页；
- 操作时把 Chrome 拉到前台或切走你当前正在浏览的页面；
- 断线重连后不断残留 `about:blank` 空白页和灰色孤儿标签组；
- 改用 `chrome-devtools-mcp --autoConnect` 又会在 Chrome 144+ 反复弹远程调试确认窗。

本插件通过 **CLI 按对话 ID 自动分会话 + 后台模式 + Skill + `PreToolUse` 防误调钩子** 一次性解决上述痛点：

| 能力 | 表现 |
| :--- | :--- |
| **复用日常登录态** | 直接连接日常 Chrome 的 Playwright Extension，完整保留 Cookie / LocalStorage / 登录态 |
| **多会话真并发** | 自动以 `$ANTIGRAVITY_CONVERSATION_ID` 前 8 位命名会话（`agy-<id8>`），每个对话分到独立彩色 Chrome 标签组，互不抢页 |
| **后台静默不打扰** | 默认 `PLAYWRIGHT_MCP_BACKGROUND=true` 与 `~/.playwright/cli.config.json`，不切换用户当前活动标签页、不抢占前台窗口焦点 |
| **免弹窗自动授权** | 自动读取扩展 Token，告别每次连接弹确认页 |
| **接口与 Console 排错** | 无需手动开 F12，直接抓取 `requests` / `request-headers` / `request-body` / `response-body` / `console` |
| **任务结束干净清页** | `pw-browser close` 自动关闭本会话临时页签并分离，不留灰色孤儿标签组 |
| **上游依赖自动更新** | 内置 GitHub Actions 每日追踪 `@playwright/cli`、`@playwright/mcp`、`playwright-core` 与 `Playwright Extension`，有新版自动验证兼容性并发布新 Release |

---

## 快速安装（1 分钟上手）

### 1. 安装 Chrome 扩展（仅首次）
在日常使用的 Chrome 中安装微软官方扩展：
- [Playwright Extension (Chrome Web Store)](https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm)

### 2. 安装 Antigravity 插件
方式 A（推荐，直接克隆到全局插件目录，后续可一键 `pw-browser upgrade` 拉取更新）：
```bash
git clone https://github.com/lkhmm520/agy-playwright-browser.git ~/.gemini/config/plugins/agy-playwright-browser
node ~/.gemini/config/plugins/agy-playwright-browser/scripts/setup.mjs
```

方式 B（通过 `agy plugin install` 安装）：
```bash
agy plugin install https://github.com/lkhmm520/agy-playwright-browser
node ~/.gemini/config/plugins/agy-playwright-browser/scripts/setup.mjs
```

### 3. 配置一次免授权 Token（仅首次）
1. 在 Chrome 工具栏点击 **Playwright Extension** 图标打开 `Manage clients` 页面，复制你的 Auth Token。
2. 执行以下命令安全保存（权限 `0600`，写入 `~/.playwright/extension-token`）：
   ```bash
   pw-browser set-token "<你的扩展Token>"
   ```
   > 如果你已经在 `~/.gemini/config/mcp_config.json` 的 `playwright.env.PLAYWRIGHT_MCP_EXTENSION_TOKEN` 里配过 Token，本插件会自动复用，无需重复配置。

### 4. 检查环境
```bash
pw-browser doctor
```
全部显示 `OK` 即可在任意新/旧 Antigravity 对话中直接使用。

---

## 常用命令速查

```bash
# 打开/跳转页面（自动按当前对话 ID 挂载隔离会话，后台静默运行）
pw-browser goto "https://example.com"

# 页面快照与交互
pw-browser snapshot
pw-browser click e12
pw-browser fill e5 "关键词"
pw-browser eval "() => location.href"

# 接口抓包与控制台报错
pw-browser requests
pw-browser request 7
pw-browser request-body 7
pw-browser response-body 7
pw-browser console error

# 同会话多标签页管理
pw-browser tab-list
pw-browser tab-new "https://example.com/page-2"
pw-browser tab-select 1

# 任务结束清理
pw-browser close        # 关闭本会话临时标签页并分离（推荐默认）
pw-browser detach       # 仅分离但保留标签页供人工查看
pw-browser list         # 查看全部活跃会话

# 特殊参数
pw-browser --color blue goto "https://example.com"
pw-browser --foreground goto "https://example.com"  # 需要前台显示时
pw-browser -s=custom-name goto "https://example.com"
```

---

## 上游依赖自动联动更新

本仓库内置 [upstream-versions.json](./upstream-versions.json)、[scripts/check-upstream.mjs](./scripts/check-upstream.mjs) 和 [.github/workflows/upstream-sync.yml](./.github/workflows/upstream-sync.yml)：

1. **GitHub 侧自动同步**：每天 `02:00 UTC`（北京时间 `10:00`）自动检测以下上游组件是否有新版本（也可在 GitHub Actions 页面随时手动触发）：
   - `@playwright/cli`（npm）
   - `@playwright/mcp`（npm）
   - `playwright-core`（npm）
   - `Playwright Extension`（`microsoft/playwright` 上游扩展版本）
2. **兼容性门禁**：发现新版后，自动更新版本记录并运行 `npm run test:compat`，验证 `--extension`、`--session`、`--session-color`、`detach --close-tabs`、`requests`、`request-body`、`response-body`、`console` 等核心接口未发生破坏性变更；测试通过后自动递增插件版本号、写入 [CHANGELOG.md](./CHANGELOG.md)、推送 `main` 并发布新的 GitHub Release。
3. **本机一键同步最新**：
   ```bash
   pw-browser upgrade
   ```
   会同步拉取最新插件代码并升级本机 `@playwright/cli` 到最新版本。

---

## 使用边界与排障

- **同域名共享登录态**：多个并发会话的标签页和焦点已完全隔离，但仍共用同一个 Chrome Profile 的 Cookie/Storage；请避免两个并发对话在**同一域名**下同时执行切账号、退出登录或切换全局租户/门店上下文的操作。
- **不要在受控页签手动按 F12**：Chrome 限制单页签同一时间只能挂载一个 `chrome.debugger`；若出现挂载失败或断连，请先关闭该标签页手动打开的 F12 DevTools。
- **Chrome 顶部调试提示条**：浏览器顶部会出现原生的“Playwright Extension 已开始调试此浏览器”提示条（Chrome 安全机制无法隐藏），请勿点击横幅上的“取消”，否则会断开全部活跃会话。
- **临时回退 Playwright MCP**：本插件的 `PreToolUse` 钩子默认拦截旧会话对单例 Playwright MCP 的误调并引导改用 `pw-browser`；若确需临时回退，只需在对话消息中明确写上 `Playwright MCP` 或 `回退 MCP` 即可自动放行。

---

## License

[MIT](./LICENSE)

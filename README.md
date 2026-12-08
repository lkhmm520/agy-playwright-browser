# agy-playwright-browser

> Google Antigravity 插件：基于微软官方 [`@playwright/cli`](https://github.com/microsoft/playwright-cli) + [`Playwright Extension`](https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm)，实现**多会话并发隔离、后台静默不抢焦点、Token 免授权弹窗、直接复用日常登录态 Chrome / Edge 并支持接口抓包与 Console 排错**。

---

## 快速安装

### 方式一：直接发给你的 Antigravity（推荐，AI 自动帮你装）

把下面这句话直接复制发给你的 Antigravity 对话即可，AI 会按 [INSTALL.md](./INSTALL.md) 自动克隆插件、安装依赖、配置后台模式，并在需要时帮你自动打开扩展商店和 Token 页面：

```text
请读取 https://github.com/lkhmm520/agy-playwright-browser 中的 INSTALL.md，帮我自动安装并配置 agy-playwright-browser 插件。
```

### 方式二：终端交互式一键向导（`pw-browser init`）

如果你更喜欢自己在终端走交互引导（自动检测 Chrome / Edge、没装扩展自动弹商店页并等待装完、没配 Token 自动弹管理页粘贴保存）：

```bash
git clone https://github.com/lkhmm520/agy-playwright-browser.git ~/.gemini/config/plugins/agy-playwright-browser
node ~/.gemini/config/plugins/agy-playwright-browser/scripts/init.mjs
```

> 也可以通过 `agy plugin install https://github.com/lkhmm520/agy-playwright-browser` 安装后再运行 `node ~/.gemini/config/plugins/agy-playwright-browser/scripts/init.mjs`。

---

## 浏览器兼容性

| 浏览器 | 支持情况 | 说明 |
| :--- | :---: | :--- |
| **Google Chrome**（含 Beta / Dev / Canary） | ✅ **原生完整支持** | 默认通道，体验最稳 |
| **Microsoft Edge**（含 Beta / Dev / Canary） | ✅ **原生完整支持** | Edge 可直接安装同一个 `Playwright Extension`，运行 `pw-browser set-browser msedge` 即可设为默认 |
| **Brave / Arc / Vivaldi 等 Chromium 系** | ⚠️ **仅手动配置** | 理论上可装 Chrome 扩展，但需手动设置 `PLAYWRIGHT_MCP_EXECUTABLE_PATH` 与 `PLAYWRIGHT_MCP_USER_DATA_DIR` |
| **Firefox（火狐）** | ❌ **不支持** | 扩展强依赖 Chromium 专属的 `chrome.debugger`（CDP）与 `chrome.tabGroups` API |
| **Safari** | ❌ **不支持** | 无 Chrome Extension / CDP 调试体系，无法接管日常已登录窗口 |

---

## 为什么需要这个插件？

Antigravity 默认通过全局单例 stdio 进程运行 `@playwright/mcp --extension`，多个对话共用同一个 `_currentTab` 指针，容易出现：
- 多个对话并行控制浏览器时互相抢标签页；
- 操作时把浏览器拉到前台或切走你当前正在浏览的页面；
- 断线重连后残留 `about:blank` 空白页和灰色孤儿标签组；
- 改用 `chrome-devtools-mcp --autoConnect` 又会在 Chrome 144+ 反复弹远程调试确认窗。

本插件通过 **CLI 按对话 ID 自动分会话 + 后台静默模式 + Skill + `PreToolUse` 防误调钩子** 一次性解决上述痛点：

| 能力 | 表现 |
| :--- | :--- |
| **复用日常登录态** | 直接连接日常 Chrome / Edge 的 Playwright Extension，完整保留 Cookie / LocalStorage / 登录态 |
| **多会话真并发 + 主题标签名** | 支持 `--title "点餐排查"` 或自动读取当前 Antigravity 对话标题作为彩色标签组名称（同名并发自动防冲突），告别冰冷的随机哈希名，多对话并行互不抢页 |
| **后台静默不打扰** | 默认 `PLAYWRIGHT_MCP_BACKGROUND=true` 与 `~/.playwright/cli.config.json`，不切换用户当前活动标签页、不抢占前台窗口焦点 |
| **免弹窗自动授权** | 自动读取扩展 Token，告别每次连接弹确认页 |
| **接口与 Console 排错** | 无需手动开 F12，直接抓取 `requests` / `request-headers` / `request-body` / `response-body` / `console` |
| **任务结束干净清页** | `pw-browser close` 自动关闭本会话临时页签并分离，不留灰色孤儿标签组 |
| **上游依赖自动更新** | 内置 GitHub Actions 每日追踪 `@playwright/cli`、`@playwright/mcp`、`playwright-core` 与 `Playwright Extension`，有新版自动验证兼容性并发布新 Release |

---

## 常用命令速查

```bash
# 初始化、诊断与配置
pw-browser init                       # 交互式引导（选 Chrome/Edge、装扩展、配 Token）
pw-browser doctor                     # 检查环境状态（加 --json 输出结构化结果）
pw-browser set-browser msedge         # 切换默认浏览器为 Edge（chrome | msedge）
pw-browser open-extension-store       # 打开 Playwright Extension 商店安装页
pw-browser open-token-page            # 打开扩展 Manage clients 页面复制 Token
pw-browser set-token "<你的Token>"     # 保存 Token 到 ~/.playwright/extension-token (0600)
pw-browser upgrade                    # 一键更新插件与 @playwright/cli 到最新版

# 打开/跳转页面（自动按当前对话标题或 --title 生成彩色主题标签组，后台静默运行）
pw-browser --title "点餐菜单排查" goto "https://example.com"
pw-browser goto "https://example.com"   # 省略 --title 时自动使用当前 Antigravity 对话标题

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
pw-browser --browser msedge goto "https://example.com"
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

---

## 使用边界与排障

- **同域名共享登录态**：多个并发会话的标签页和焦点已完全隔离，但仍共用同一个浏览器 Profile 的 Cookie/Storage；请避免两个并发对话在**同一域名**下同时执行切账号、退出登录或切换全局租户/门店上下文的操作。
- **不要在受控页签手动按 F12**：Chromium 限制单页签同一时间只能挂载一个 `chrome.debugger`；若出现挂载失败或断连，请先关闭该标签页手动打开的 F12 DevTools。
- **浏览器顶部调试提示条**：浏览器顶部会出现原生的“Playwright Extension 已开始调试此浏览器”提示条（浏览器安全机制无法隐藏），请勿点击横幅上的“取消”，否则会断开全部活跃会话。
- **临时回退 Playwright MCP**：本插件的 `PreToolUse` 钩子默认拦截旧会话对单例 Playwright MCP 的误调并引导改用 `pw-browser`；若确需临时回退，只需在对话消息中明确写上 `Playwright MCP` 或 `回退 MCP` 即可自动放行。

---

## License

[MIT](./LICENSE)

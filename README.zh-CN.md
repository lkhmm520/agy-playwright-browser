<div align="center">

<img src="assets/logo.svg" alt="agy-playwright-browser logo" width="84" height="84" />

# agy-playwright-browser

**Google Antigravity 多会话并发、后台静默、免弹窗浏览器控制插件**

[![Version](https://img.shields.io/github/v/tag/lkhmm520/agy-playwright-browser?label=version&sort=semver&style=flat-square&color=38BDF8&labelColor=0F172A)](CHANGELOG.md)
[![CI](https://img.shields.io/github/actions/workflow/status/lkhmm520/agy-playwright-browser/ci.yml?style=flat-square&label=CI&labelColor=0F172A)](https://github.com/lkhmm520/agy-playwright-browser/actions/workflows/ci.yml)
[![Upstream Sync](https://img.shields.io/github/actions/workflow/status/lkhmm520/agy-playwright-browser/upstream-sync.yml?style=flat-square&label=upstream%20sync&labelColor=0F172A)](https://github.com/lkhmm520/agy-playwright-browser/actions/workflows/upstream-sync.yml)
[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18-22C55E?style=flat-square&logo=node.js&logoColor=white&labelColor=0F172A)](#快速安装)
[![Browsers](https://img.shields.io/badge/browsers-Chrome%20%7C%20Edge-2563EB?style=flat-square&labelColor=0F172A)](#浏览器兼容性)
[![Platforms](https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-64748B?style=flat-square&labelColor=0F172A)](#快速安装)
[![MIT License](https://img.shields.io/badge/license-MIT-22C55E?style=flat-square&labelColor=0F172A)](LICENSE)

[English](README.md) · **简体中文** · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [快速安装](#快速安装) · [AI 自动安装指南](INSTALL.md) · [浏览器兼容](#浏览器兼容性) · [命令速查](#常用命令速查) · [更新日志](CHANGELOG.md)

</div>

<br />

**`agy-playwright-browser`** 是为 **Google Antigravity** 打造的原生插件，底层基于微软官方 [`@playwright/cli`](https://github.com/microsoft/playwright-cli) 与 [`Playwright Extension`](https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm)。它让多个 Antigravity 对话能够**真正并发**、**后台静默不抢焦点**、**免弹窗自动授权**地直接控制你日常已登录的 **Google Chrome** 或 **Microsoft Edge**，并完整支持开发者级接口抓包与控制台排错。

| 多会话并发隔离 | 后台静默不打扰 | 登录态与免授权 | 上游自动联动更新 |
| :---: | :---: | :---: | :---: |
| **按对话独立标签组**<br><sub>自动显示中文任务主题名</sub> | **默认后台执行**<br><sub>不切当前页签、不抢窗口焦点</sub> | **Token 自动鉴权**<br><sub>直接复用 Chrome / Edge 登录态</sub> | **每日定时巡检**<br><sub>通过兼容性测试后自动发新 Release</sub> |

---

## 为什么需要这个插件？

Antigravity 默认通过**全局单例 stdio 进程**运行 `@playwright/mcp --extension`，所有对话挤在同一个 `_currentTab` 指针上，并发时互相抢页、反复把浏览器拉到前台，断线后还会残留大量 `about:blank` 空白页和灰色孤儿标签组；而切到 `chrome-devtools-mcp --autoConnect` 又会在 Chrome 144+ 每次重连时弹出“允许远程调试”确认窗。

本插件通过**每对话独立 `@playwright/cli` 守护进程 + 后台模式 + 主题标签命名 + `PreToolUse` 防误调钩子**彻底解决上述痛点：

```mermaid
flowchart LR
  C1["Antigravity 对话 A\n(点餐页面复测)"] --> W1["pw-browser\n自动读取对话标题"]
  C2["Antigravity 对话 B\n(后台接口排错)"] --> W2["pw-browser\n自动读取对话标题"]
  W1 --> D1["独立守护进程 A\n(后台模式 + Token)"]
  W2 --> D2["独立守护进程 B\n(后台模式 + Token)"]
  D1 --> EXT["Chrome / Edge\nPlaywright Extension"]
  D2 --> EXT
  EXT --> G1["蓝色标签组\n(点餐页面复测)"]
  EXT --> G2["绿色标签组\n(后台接口排错)"]
  EXT -. "全程不打断" .-> U["用户正在操作的标签页与前台窗口"]
```

### 核心特性

- **复用日常登录态**：直连你平时使用的 Chrome / Edge 配置文件，Cookie、SSO 和本地存储全部保留，不走无痕或空白测试配置。
- **多对话真并发隔离**：每个对话启动独立守护进程并分配独立颜色的标签组，多任务并行完全不串页。
- **贴合主题的标签组名称**：支持 `--title "点餐排查"`，省略时自动读取当前 Antigravity 会话标题（外部终端则取 URL 域名），同名并发自动追加 4 位短码防冲突，告别 `agy-4dda7dfe` 随机码。
- **默认后台静默**：默认开启 `PLAYWRIGHT_MCP_BACKGROUND=true` 并持久化 `~/.playwright/cli.config.json`，不切走你当前浏览的页签，不抢占前台窗口焦点。
- **免 F12 抓接口与查报错**：直接用 `requests` / `request-headers` / `request-body` / `response-body` / `console` / `eval` 排查前后端接口与控制台异常。
- **任务结束干净清页**：`pw-browser close` 仅关闭本会话打开的临时标签页并分离，不留灰色孤儿标签组。
- **旧会话防误调钩子**：内置纯 Node.js `PreToolUse` 钩子，自动拦截旧会话凭惯性误调全局单例 Playwright MCP 并引导改用 `pw-browser`（当你在消息中明确写明 `Playwright MCP` 或 `回退 MCP` 时自动放行）。

---

## 快速安装

**环境要求**：Node.js `>= 18`、Google Chrome 或 Microsoft Edge、Google Antigravity。

### 方式一：直接发给你的 Antigravity（推荐，AI 自动帮你装）

把下面这句话复制发给任意 Antigravity 对话，AI 会按 [INSTALL.md](INSTALL.md) 自动克隆插件、装好依赖、运行 `pw-browser doctor --json`，并在缺扩展或 Token 时自动帮你打开商店页和 Token 页面一步步引导完成：

```text
请读取 https://github.com/lkhmm520/agy-playwright-browser 中的 INSTALL.md，帮我自动安装并配置 agy-playwright-browser 插件。
```

### 方式二：终端交互式一键向导（`pw-browser init`）

如果你习惯自己在终端完成配置（自动检测 Chrome / Edge、缺扩展自动弹商店页并等待装完、缺 Token 自动弹管理页粘贴保存为 `0600` 权限文件）：

```bash
git clone https://github.com/lkhmm520/agy-playwright-browser.git ~/.gemini/config/plugins/agy-playwright-browser
node ~/.gemini/config/plugins/agy-playwright-browser/scripts/init.mjs
```

> 也可以先执行 `agy plugin install https://github.com/lkhmm520/agy-playwright-browser`，再运行上面的 `init.mjs`。

> [!TIP]
> 如果你之前已在 `~/.gemini/config/mcp_config.json` 中配置过 `PLAYWRIGHT_MCP_EXTENSION_TOKEN`，本插件会自动复用，无需重复配置 Token。

---

## 浏览器兼容性

<table>
  <thead>
    <tr>
      <th align="left" width="26%">浏览器</th>
      <th align="center" width="18%">状态</th>
      <th align="left" width="56%">说明</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Google Chrome</strong>（全系列）</td>
      <td align="center">✅&nbsp;原生支持</td>
      <td>默认通道，完整支持多会话并发与后台静默</td>
    </tr>
    <tr>
      <td><strong>Microsoft Edge</strong>（全系列）</td>
      <td align="center">✅&nbsp;原生支持</td>
      <td>安装同一个 Playwright Extension，执行 <code>pw-browser set-browser msedge</code> 设为默认</td>
    </tr>
    <tr>
      <td><strong>Brave / Arc / Vivaldi</strong></td>
      <td align="center">⚠️&nbsp;手动配置</td>
      <td>需手动指定可执行路径与用户数据目录环境变量</td>
    </tr>
    <tr>
      <td><strong>Firefox（火狐）</strong></td>
      <td align="center">❌&nbsp;不支持</td>
      <td>扩展依赖 Chromium 专属的 <code>chrome.debugger</code> 与 <code>chrome.tabGroups</code> API</td>
    </tr>
    <tr>
      <td><strong>Safari</strong></td>
      <td align="center">❌&nbsp;不支持</td>
      <td>无 Chrome 扩展与 CDP 调试协议，无法接管日常已登录窗口</td>
    </tr>
  </tbody>
</table>

---

## 常用命令速查

```bash
# 初始化、诊断与偏好设置
pw-browser init                           # 交互式向导（选 Chrome/Edge、装扩展、配 Token）
pw-browser doctor [--json]                # 检查扩展、Token、CLI 与后台配置状态
pw-browser set-browser chrome|msedge      # 持久化设置默认浏览器
pw-browser open-extension-store           # 打开 Playwright Extension 商店安装页
pw-browser open-token-page                # 打开扩展 Manage clients 页面复制 Token
pw-browser set-token "<你的Token>"         # 安全保存 Token 到 ~/.playwright/extension-token (0600)
pw-browser upgrade                        # 一键拉取最新插件并升级本机 @playwright/cli

# 页面打开与交互（自动按主题命名彩色标签组，后台静默运行）
pw-browser --title "点餐菜单排查" goto "https://example.com"
pw-browser goto "https://example.com"     # 省略 --title 时自动使用当前 Antigravity 对话标题
pw-browser snapshot                       # 抓取页面元素快照（获取 ref 如 e12）
pw-browser click e12
pw-browser fill e5 "关键词"
pw-browser eval "() => document.title"
pw-browser screenshot --filename ./page.png

# 接口抓包与控制台排查
pw-browser requests                       # 列出页面 XHR/fetch 接口请求（带编号）
pw-browser requests --static              # 同时列出文档与静态资源请求
pw-browser request 7                      # 查看编号 7 的请求与响应完整摘要
pw-browser request-headers 7
pw-browser request-body 7
pw-browser response-body 7
pw-browser console error                  # 查看 Console 报错（支持 error|warning|info|debug）

# 会话内多页签与清理
pw-browser tab-list
pw-browser tab-new "https://example.com/page-2"
pw-browser tab-select 1
pw-browser close                          # 关闭本会话临时页签并分离（推荐默认）
pw-browser detach                         # 仅分离但保留页签供人工继续查看
pw-browser list                           # 查看全部活跃会话

# 可选参数
pw-browser --browser msedge goto "https://example.com"
pw-browser --color blue goto "https://example.com"
pw-browser --foreground goto "https://example.com"
```

---

## 上游依赖自动联动更新

本仓库通过 [upstream-versions.json](upstream-versions.json)、[scripts/check-upstream.mjs](scripts/check-upstream.mjs) 与 [.github/workflows/upstream-sync.yml](.github/workflows/upstream-sync.yml) 自动跟随上游演进：

1. **每日定时检测（北京时间 10:00，支持手动触发）**：自动追踪 `@playwright/cli`、`@playwright/mcp`、`playwright-core` 和 Chrome `Playwright Extension` 最新版本。
2. **先验兼容性、再自动发版**：检测到新版后先执行 `npm run test:compat`，验证 `--extension`、`--session`、`--session-color`、`detach --close-tabs`、`requests`、`request-body`、`response-body`、`console` 等全部接口未发生破坏性变化。
3. **自动升级发 Release**：兼容性测试通过后自动递增插件版本号、写入 [CHANGELOG.md](CHANGELOG.md)、推送 `main` 并发布新的 GitHub Release。
4. **本机一键同步最新**：
   ```bash
   pw-browser upgrade
   ```

---

## 使用边界与排障

- **同域名共享登录态**：多会话的标签页与焦点已彻底隔离，但仍共用同一浏览器 Profile 的 Cookie/Storage；请避免两个并发对话在**同一域名**下同时执行切账号、退出登录或切换全局租户/门店操作。
- **不要在受控标签页手动按 F12**：Chromium 限制单页签同一时间只能挂载一个 `chrome.debugger`；若遇挂载失败或断连，请先关闭该页签手动打开的 F12 DevTools。
- **浏览器顶部调试提示条**：浏览器顶部会显示原生的“Playwright Extension 已开始调试此浏览器”安全横幅（浏览器机制无法隐藏），请**不要点击“取消”**，否则会断开全部正在运行的会话。
- **接管你已手动打开的业务页**：直接将该标签页拖入对应颜色的标签组即可自动移交控制权，随后可用 `pw-browser tab-list` / `tab-select` 操作。
- **临时回退 Playwright MCP**：若个别场景确需回退旧 MCP，只需当轮对话中明确写明 `Playwright MCP` 或 `回退 MCP`，钩子会自动放行。
- **Windows PowerShell 与隔离桌面（`exebox`）说明**：若 PowerShell 执行策略禁止直接运行 `.ps1` 脚本，请使用 `pw-browser.cmd`。另外，如果 Windows 客户端将终端命令运行在隔离桌面（如 Antigravity `exebox`），拉起的 `chrome.exe` 无法跨桌面将 `connect.html` 单实例转发给默认桌面（`WinSta0\Default`）中的 Chrome；请在系统普通终端使用 `pw-browser.cmd`，或按需在客户端设置中调整终端隔离。

---

## License

[MIT](LICENSE)

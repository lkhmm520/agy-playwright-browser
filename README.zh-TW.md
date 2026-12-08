<div align="center">

<img src="assets/logo.svg" alt="agy-playwright-browser logo" width="84" height="84" />

# agy-playwright-browser

**Google Antigravity 多工作階段並行、背景靜默、免彈窗瀏覽器控制外掛**

[![Version](https://img.shields.io/github/v/tag/lkhmm520/agy-playwright-browser?label=version&sort=semver&style=flat-square&color=38BDF8&labelColor=0F172A)](CHANGELOG.md)
[![CI](https://img.shields.io/github/actions/workflow/status/lkhmm520/agy-playwright-browser/ci.yml?style=flat-square&label=CI&labelColor=0F172A)](https://github.com/lkhmm520/agy-playwright-browser/actions/workflows/ci.yml)
[![Upstream Sync](https://img.shields.io/github/actions/workflow/status/lkhmm520/agy-playwright-browser/upstream-sync.yml?style=flat-square&label=upstream%20sync&labelColor=0F172A)](https://github.com/lkhmm520/agy-playwright-browser/actions/workflows/upstream-sync.yml)
[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18-22C55E?style=flat-square&logo=node.js&logoColor=white&labelColor=0F172A)](#快速安裝)
[![Browsers](https://img.shields.io/badge/browsers-Chrome%20%7C%20Edge-2563EB?style=flat-square&labelColor=0F172A)](#瀏覽器相容性)
[![Platforms](https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-64748B?style=flat-square&labelColor=0F172A)](#快速安裝)
[![MIT License](https://img.shields.io/badge/license-MIT-22C55E?style=flat-square&labelColor=0F172A)](LICENSE)

[English](README.md) · [简体中文](README.zh-CN.md) · **繁體中文** · [日本語](README.ja.md) · [快速安裝](#快速安裝) · [AI 自動安裝指南](INSTALL.md) · [瀏覽器相容](#瀏覽器相容性) · [常用指令](#常用指令速查) · [更新日誌](CHANGELOG.md)

</div>

<br />

**`agy-playwright-browser`** 是專為 **Google Antigravity** 打造的原生外掛，底層採用微軟官方 [`@playwright/cli`](https://github.com/microsoft/playwright-cli) 與 [`Playwright Extension`](https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm)。讓多個 Antigravity 對話能夠**真正並行**、**背景靜默不搶焦點**、**免彈窗自動授權**地控制你日常已登入的 **Google Chrome** 或 **Microsoft Edge**，並完整支援 API 封包與 Console 除錯。

| 多工作階段隔離 | 背景靜默不打擾 | 登入態與免授權 | 上游自動同步更新 |
| :---: | :---: | :---: | :---: |
| **依對話獨立分頁群組**<br><sub>自動顯示任務主題名稱</sub> | **預設背景執行**<br><sub>不切換目前分頁、不搶視窗焦點</sub> | **Token 自動驗證**<br><sub>直接沿用 Chrome / Edge 登入態</sub> | **每日排程巡檢**<br><sub>相容性測試通過後自動發布 Release</sub> |

---

## 為什麼需要此外掛？

Antigravity 預設以**全域單例 stdio 程序**執行 `@playwright/mcp --extension`，多個對話共用同一個 `_currentTab` 指標，並行時會互相搶分頁、頻繁搶前景焦點，斷線後還會殘留 `about:blank` 空白分頁與灰色孤兒分頁群組；而切換至 `chrome-devtools-mcp --autoConnect` 又會在 Chrome 144+ 每次重連時跳出遠端除錯確認視窗。

此外掛透過**每個對話獨立的 `@playwright/cli` 背景服務 + 主題分頁群組命名 + `PreToolUse` 防誤用掛鉤**一次解決以上痛點：

```mermaid
flowchart LR
  C1["Antigravity 對話 A\n(點餐介面驗證)"] --> W1["pw-browser\n自動讀取對話標題"]
  C2["Antigravity 對話 B\n(後台 API 排查)"] --> W2["pw-browser\n自動讀取對話標題"]
  W1 --> D1["獨立背景程序 A\n(背景模式 + Token)"]
  W2 --> D2["獨立背景程序 B\n(背景模式 + Token)"]
  D1 --> EXT["Chrome / Edge\nPlaywright Extension"]
  D2 --> EXT
  EXT --> G1["藍色分頁群組\n(點餐介面驗證)"]
  EXT --> G2["綠色分頁群組\n(後台 API 排查)"]
  EXT -. "全程不打斷" .-> U["使用者正在操作的分頁與前景視窗"]
```

---

## 快速安裝

**環境需求**：Node.js `>= 18`、Google Chrome 或 Microsoft Edge、Google Antigravity。

### 方式一：直接交給你的 Antigravity（推薦，AI 自動安裝）

將以下文字貼給任一 Antigravity 對話，AI 會依 [INSTALL.md](INSTALL.md) 自動複製專案、安裝相依套件、執行 `pw-browser doctor --json`，並在缺少擴充功能或 Token 時自動開啟商店頁與 Token 頁面逐步引導：

```text
請讀取 https://github.com/lkhmm520/agy-playwright-browser 中的 INSTALL.md，幫我自動安裝並設定 agy-playwright-browser 外掛。
```

### 方式二：終端互動式精靈（`pw-browser init`）

```bash
git clone https://github.com/lkhmm520/agy-playwright-browser.git ~/.gemini/config/plugins/agy-playwright-browser
node ~/.gemini/config/plugins/agy-playwright-browser/scripts/init.mjs
```

> [!TIP]
> 若你先前已在 `~/.gemini/config/mcp_config.json` 設定過 `PLAYWRIGHT_MCP_EXTENSION_TOKEN`，此外掛會自動沿用，無須重複設定。

---

## 瀏覽器相容性

<table>
  <thead>
    <tr>
      <th align="left" width="26%">瀏覽器</th>
      <th align="center" width="18%">狀態</th>
      <th align="left" width="56%">說明</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Google Chrome</strong>（全系列）</td>
      <td align="center">✅&nbsp;原生支援</td>
      <td>預設通道，完整支援多工作階段並行與背景靜默</td>
    </tr>
    <tr>
      <td><strong>Microsoft Edge</strong>（全系列）</td>
      <td align="center">✅&nbsp;原生支援</td>
      <td>安裝同一個 Playwright Extension，執行 <code>pw-browser set-browser msedge</code> 設為預設</td>
    </tr>
    <tr>
      <td><strong>Brave / Arc / Vivaldi</strong></td>
      <td align="center">⚠️&nbsp;手動設定</td>
      <td>需手動指定執行檔路徑與使用者資料目錄環境變數</td>
    </tr>
    <tr>
      <td><strong>Firefox</strong></td>
      <td align="center">❌&nbsp;不支援</td>
      <td>擴充功能依賴 Chromium 專屬的 <code>chrome.debugger</code> 與 <code>chrome.tabGroups</code> API</td>
    </tr>
    <tr>
      <td><strong>Safari</strong></td>
      <td align="center">❌&nbsp;不支援</td>
      <td>無 Chrome 擴充功能與 CDP 除錯協定，無法接管日常已登入視窗</td>
    </tr>
  </tbody>
</table>

---

## 常用指令速查

```bash
# 初始化、環境診斷與偏好設定
pw-browser init                           # 互動式設定精靈（選瀏覽器、裝擴充、設 Token）
pw-browser doctor [--json]                # 檢查擴充功能、Token、CLI 與背景模式狀態
pw-browser set-browser chrome|msedge      # 永久切換預設瀏覽器
pw-browser open-extension-store           # 開啟 Playwright Extension 商店安裝頁
pw-browser open-token-page                # 開啟擴充功能 Manage clients 頁面複製 Token
pw-browser set-token "<TOKEN>"            # 安全儲存 Token 至 ~/.playwright/extension-token (0600)
pw-browser upgrade                        # 一鍵更新外掛與本機 @playwright/cli

# 開啟頁面與互動（自動以對話標題或 --title 命名分頁群組，背景靜默執行）
pw-browser --title "點餐選單排查" goto "https://example.com"
pw-browser goto "https://example.com"
pw-browser snapshot
pw-browser click e12
pw-browser fill e5 "關鍵字"
pw-browser eval "() => document.title"

# API 封包與 Console 除錯
pw-browser requests
pw-browser request 7
pw-browser request-headers 7
pw-browser request-body 7
pw-browser response-body 7
pw-browser console error

# 分頁管理與收尾
pw-browser tab-list
pw-browser tab-new "https://example.com/page-2"
pw-browser close                          # 關閉本工作階段臨時分頁並分離（預設推薦）
pw-browser detach                         # 僅分離但保留分頁供人工檢視
pw-browser list
```

---

## 上游相依自動同步更新

透過 [upstream-versions.json](upstream-versions.json)、[scripts/check-upstream.mjs](scripts/check-upstream.mjs) 與 [.github/workflows/upstream-sync.yml](.github/workflows/upstream-sync.yml)，每日 `02:00 UTC` 自動追蹤 `@playwright/cli`、`@playwright/mcp`、`playwright-core` 及 `Playwright Extension`：偵測到新版時自動執行 `npm run test:compat` 驗證相容性，通過後自動遞增版本號、更新 [CHANGELOG.md](CHANGELOG.md) 並發布 GitHub Release。本機隨時可執行 `pw-browser upgrade` 同步最新。

---

## 注意事項

- **同網域共用登入態**：分頁與焦點已完全隔離，但仍共用同一瀏覽器 Profile 的 Cookie / Storage；避免兩個並行對話在同網域同時切換帳號或登出。
- **避免在受控分頁手動開 F12**：Chromium 限制單分頁僅能掛載一個 `chrome.debugger`。
- **勿點瀏覽器頂部「取消」按鈕**：頂部除錯提示條為瀏覽器安全機制，點擊取消會中斷全部活躍工作階段。

---

## License

[MIT](LICENSE)

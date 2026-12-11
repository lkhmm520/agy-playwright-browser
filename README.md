<div align="center">

<img src="assets/logo.svg" alt="agy-playwright-browser logo" width="84" height="84" />

# agy-playwright-browser

**Multi-Session, Background-Silent, Zero-Prompt Browser Automation Plugin for Google Antigravity**

[![Version](https://img.shields.io/github/v/tag/lkhmm520/agy-playwright-browser?label=version&sort=semver&style=flat-square&color=38BDF8&labelColor=0F172A)](CHANGELOG.md)
[![CI](https://img.shields.io/github/actions/workflow/status/lkhmm520/agy-playwright-browser/ci.yml?style=flat-square&label=CI&labelColor=0F172A)](https://github.com/lkhmm520/agy-playwright-browser/actions/workflows/ci.yml)
[![Upstream Sync](https://img.shields.io/github/actions/workflow/status/lkhmm520/agy-playwright-browser/upstream-sync.yml?style=flat-square&label=upstream%20sync&labelColor=0F172A)](https://github.com/lkhmm520/agy-playwright-browser/actions/workflows/upstream-sync.yml)
[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18-22C55E?style=flat-square&logo=node.js&logoColor=white&labelColor=0F172A)](#quick-start)
[![Browsers](https://img.shields.io/badge/browsers-Chrome%20%7C%20Edge-2563EB?style=flat-square&labelColor=0F172A)](#browser-compatibility)
[![Platforms](https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-64748B?style=flat-square&labelColor=0F172A)](#quick-start)
[![MIT License](https://img.shields.io/badge/license-MIT-22C55E?style=flat-square&labelColor=0F172A)](LICENSE)

**English** · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [Quick Start](#quick-start) · [AI Auto-Install](INSTALL.md) · [Browser Support](#browser-compatibility) · [Commands](#command-reference) · [Changelog](CHANGELOG.md)

</div>

<br />

**`agy-playwright-browser`** is a native plugin for **Google Antigravity** powered by Microsoft's official [`@playwright/cli`](https://github.com/microsoft/playwright-cli) and [`Playwright Extension`](https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm). It lets multiple Antigravity conversations control your everyday logged-in **Google Chrome** or **Microsoft Edge** browser **concurrently**, **silently in the background**, and **without repeated permission prompts** — complete with full network/API payload and console inspection.

| Concurrent Isolation | Background Execution | Authentication | Upstream Maintenance |
| :---: | :---: | :---: | :---: |
| **Per-Conversation**<br><sub>Topic-named colored tab groups</sub> | **Silent by Default**<br><sub>Never steals focus or active tab</sub> | **Zero-Prompt Token**<br><sub>Reuses your real Chrome / Edge logins</sub> | **Auto-Synced Daily**<br><sub>CI-tested GitHub Releases on upstream bumps</sub> |

---

## Why This Plugin?

When Antigravity connects to `@playwright/mcp --extension`, the host spawns a **single shared stdio MCP process** across all conversations. Every conversation fights over one `_currentTab` pointer, steals window focus, and leaves behind stray `about:blank` tabs and grey orphan tab groups. Meanwhile, `chrome-devtools-mcp --autoConnect` triggers Chrome 144+'s "Allow remote debugging?" dialog on reconnects.

`agy-playwright-browser` solves this cleanly by routing each conversation through an isolated `@playwright/cli` daemon bound to Microsoft's signed `Playwright Extension`:

```mermaid
flowchart LR
  C1["Antigravity Chat A\n(Order UI Debug)"] --> W1["pw-browser\n--title / auto topic"]
  C2["Antigravity Chat B\n(API Regression)"] --> W2["pw-browser\n--title / auto topic"]
  W1 --> D1["@playwright/cli daemon A\n(background + token)"]
  W2 --> D2["@playwright/cli daemon B\n(background + token)"]
  D1 --> EXT["Chrome / Edge\nPlaywright Extension"]
  D2 --> EXT
  EXT --> G1["Blue Tab Group\n(Order UI Debug)"]
  EXT --> G2["Green Tab Group\n(API Regression)"]
  EXT -. "Untouched" .-> U["User's Active Tab & Window Focus"]
```

### Key Features

- **Reuse your real logged-in browser**: Connects directly to your normal Chrome or Edge profile — cookies, SSO, and local storage work immediately with no incognito/isolated empty profiles.
- **True multi-conversation concurrency**: Each conversation gets its own isolated daemon and colored tab group. Parallel chats never overwrite each other's pages.
- **Topic-aware tab group titles**: Pass `--title "<short topic>"` or let `pw-browser` automatically read the current Antigravity conversation title (falling back to URL hostname), with automatic suffix disambiguation if two parallel chats share the same title.
- **Background-silent by default**: Injects `PLAYWRIGHT_MCP_BACKGROUND=true` and persists `~/.playwright/cli.config.json` (`"background": true`), keeping your active tab and foreground app undisturbed.
- **Built-in DevTools API & Console inspection**: Capture XHR/fetch `requests`, `request-headers`, `request-body`, `response-body`, `console` errors, and `eval` without opening manual F12.
- **Clean teardown**: `pw-browser close` detaches and closes only that session's temporary tabs — no lingering `about:blank` tabs or grey orphan tab groups.
- **Legacy MCP guard hook**: Includes a pure Node.js `PreToolUse` hook that redirects old conversations from singleton Playwright MCP to `pw-browser` (with an automatic escape hatch whenever you explicitly ask for `Playwright MCP`).

---

## Quick Start

**Requirements:** Node.js `>= 18`, Google Chrome or Microsoft Edge, and Google Antigravity.

### Option 1: Let Your Antigravity AI Install It Automatically (Recommended)

Paste the following message into any Antigravity chat. Your agent will read [INSTALL.md](INSTALL.md), install the plugin and dependencies, run `pw-browser doctor --json`, and open the extension store / token page for you if needed:

```text
Please read INSTALL.md in https://github.com/lkhmm520/agy-playwright-browser and automatically install and configure the agy-playwright-browser plugin for me.
```

### Option 2: Interactive Terminal Wizard (`pw-browser init`)

Guided step-by-step setup (detects Chrome & Edge, opens the Chrome Web Store and waits for installation, opens the extension's `Manage clients` page to save your Auth Token with `0600` permissions):

```bash
git clone https://github.com/lkhmm520/agy-playwright-browser.git ~/.gemini/config/plugins/agy-playwright-browser
node ~/.gemini/config/plugins/agy-playwright-browser/scripts/init.mjs
```

> You can also install via `agy plugin install https://github.com/lkhmm520/agy-playwright-browser` and then run `node ~/.gemini/config/plugins/agy-playwright-browser/scripts/init.mjs`.

> [!TIP]
> If you already configured `PLAYWRIGHT_MCP_EXTENSION_TOKEN` in `~/.gemini/config/mcp_config.json`, `pw-browser` automatically reuses it — no duplicate token setup required.

---

## Browser Compatibility

<table>
  <thead>
    <tr>
      <th align="left" width="28%">Browser</th>
      <th align="center" width="18%">Status</th>
      <th align="left" width="54%">Notes</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Google Chrome</strong> (all channels)</td>
      <td align="center">✅&nbsp;Native</td>
      <td>Default channel with full multi-session &amp; background support</td>
    </tr>
    <tr>
      <td><strong>Microsoft Edge</strong> (all channels)</td>
      <td align="center">✅&nbsp;Native</td>
      <td>Install the same Playwright Extension; set default via <code>pw-browser set-browser msedge</code></td>
    </tr>
    <tr>
      <td><strong>Brave / Arc / Vivaldi</strong></td>
      <td align="center">⚠️&nbsp;Manual</td>
      <td>Requires manual executable path &amp; user data dir env vars</td>
    </tr>
    <tr>
      <td><strong>Firefox</strong></td>
      <td align="center">❌&nbsp;No</td>
      <td>Extension requires Chromium-only <code>chrome.debugger</code> &amp; <code>chrome.tabGroups</code> APIs</td>
    </tr>
    <tr>
      <td><strong>Safari</strong></td>
      <td align="center">❌&nbsp;No</td>
      <td>No Chrome Extension or CDP bridge for logged-in Safari windows</td>
    </tr>
  </tbody>
</table>

---

## Command Reference

```bash
# Setup, diagnostics & preferences
pw-browser init                           # Interactive onboarding wizard (browser, extension, token)
pw-browser doctor [--json]                # Verify Chrome/Edge extension, token, CLI & background config
pw-browser set-browser chrome|msedge      # Persist default browser channel
pw-browser open-extension-store           # Open Chrome Web Store Playwright Extension page
pw-browser open-token-page                # Open extension Manage clients page to copy token
pw-browser set-token "<TOKEN>"            # Save token securely to ~/.playwright/extension-token (0600)
pw-browser upgrade                        # Pull latest plugin release & upgrade @playwright/cli

# Navigation & interaction (auto-attaches isolated background session)
pw-browser --title "Checkout Debug" goto "https://example.com"
pw-browser goto "https://example.com"     # Auto-uses current Antigravity conversation title
pw-browser snapshot                       # Accessibility tree snapshot with element refs (e.g. e12)
pw-browser click e12
pw-browser fill e5 "query"
pw-browser eval "() => document.title"
pw-browser screenshot --filename ./page.png

# Network / API & Console debugging
pw-browser requests                       # List captured XHR/fetch requests (numbered)
pw-browser requests --static              # Include document & static asset requests
pw-browser request 7                      # Full summary for request #7
pw-browser request-headers 7
pw-browser request-body 7
pw-browser response-body 7
pw-browser console error                  # Filter console output (error|warning|info|debug)

# Multi-tab & lifecycle
pw-browser tab-list
pw-browser tab-new "https://example.com/page-2"
pw-browser tab-select 1
pw-browser close                          # Close only this session's tabs and detach cleanly
pw-browser detach                         # Detach while keeping tabs open for manual review
pw-browser list                           # List all active sessions

# Optional flags
pw-browser --browser msedge goto "https://example.com"
pw-browser --color blue goto "https://example.com"
pw-browser --foreground goto "https://example.com"
```

---

## Automated Upstream Sync

This repository tracks upstream Playwright releases automatically via [upstream-versions.json](upstream-versions.json), [scripts/check-upstream.mjs](scripts/check-upstream.mjs), and [.github/workflows/upstream-sync.yml](.github/workflows/upstream-sync.yml):

1. **Daily check (`02:00 UTC` + manual dispatch)**: Monitors `@playwright/cli`, `@playwright/mcp`, `playwright-core`, and Chrome `Playwright Extension`.
2. **Compatibility gate**: Before releasing any bump, CI installs the new `@playwright/cli` and runs `npm run test:compat` to verify all required flags and subcommands (`--extension`, `--session`, `--session-color`, `detach --close-tabs`, `requests`, `request-body`, `response-body`, `console`).
3. **Auto-release**: If compatibility passes, the workflow bumps `plugin.json` & `package.json`, updates [CHANGELOG.md](CHANGELOG.md), pushes `main`, and publishes a new GitHub Release tag.
4. **Update locally anytime**:
   ```bash
   pw-browser upgrade
   ```

---

## Known Boundaries & Troubleshooting

- **Shared browser profile cookies**: Tabs and focus are strictly isolated per session, but concurrent sessions share the same browser profile's cookies and storage. Avoid running concurrent account switches, logouts, or global tenant switches on the **same origin**.
- **Manual F12 DevTools conflict**: Chromium allows only one `chrome.debugger` attachment per tab. Close manual F12 on the target controlled tab if attachment drops.
- **Browser debugging banner**: Chrome/Edge displays a native *"Playwright Extension started debugging this browser"* info bar for security. Do **not** click **Cancel**, or all active sessions will disconnect.
- **Adopting an already-open tab**: Drag any existing browser tab into the session's colored tab group — the extension transfers ownership automatically so `pw-browser tab-list` / `tab-select` can control it immediately.
- **Temporary Playwright MCP fallback**: To bypass the `PreToolUse` redirect hook for a single turn, explicitly mention `Playwright MCP` in your prompt.
- **Windows PowerShell & isolated desktop (`exebox`)**: If PowerShell's ExecutionPolicy blocks `.ps1` shims, invoke `pw-browser.cmd` instead. On Windows, if your AI client runs terminal commands inside an isolated Windows Desktop (such as Antigravity `exebox`), `chrome.exe` cannot forward the single-instance `connect.html` handoff across desktops to Chrome running on `WinSta0\Default` — run `pw-browser.cmd` from a standard Windows terminal or adjust terminal desktop isolation settings if desired.

---

## License

[MIT](LICENSE)

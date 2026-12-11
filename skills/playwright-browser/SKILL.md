---
name: playwright-browser
description: >-
  Control the user's logged-in Chrome or Edge browser via Playwright Extension with per-conversation multi-session isolation, silent background execution (no focus stealing), zero-prompt token auth, and built-in network/API/console inspection. Use whenever verifying live web apps, inspecting API payloads/responses, or running concurrent browser automation across multiple Antigravity conversations.
---

# Playwright Browser (`pw-browser`)

Drive the user's real Chrome or Microsoft Edge browser (preserving existing logins and cookies) using `pw-browser` — a thin multi-session wrapper over Microsoft's `@playwright/cli` + `Playwright Extension`.

> **Supported browsers**: Google Chrome and Microsoft Edge (all channels) are natively supported. Firefox and Safari do not support the Chrome `Playwright Extension` / `chrome.debugger` protocol.

## Command Resolution

Invoke `pw-browser` directly if installed on `PATH`; otherwise run it from the plugin directory:

```bash
pw-browser <command> [args...]
# Fallback if not linked on PATH:
node ~/.gemini/config/plugins/agy-playwright-browser/bin/pw-browser.mjs <command> [args...]
```

## Core Properties

- **Topic-aware per-conversation isolation**: Pass a short task topic via `--title "<topic>"` on first navigation (e.g. `pw-browser --title "点餐菜单排查" goto ...`); if omitted, `pw-browser` automatically fetches the current Antigravity conversation title (or target URL host) for the Chrome/Edge tab group name and binds it to the conversation so concurrent conversations stay isolated with readable tab group titles.
- **Silent background execution**: Runs with `PLAYWRIGHT_MCP_BACKGROUND=true` by default (never switches the user's active tab or steals window focus). Pass `--foreground` only when foreground visibility is explicitly needed.
- **Zero-prompt token auth**: Automatically reads `PLAYWRIGHT_MCP_EXTENSION_TOKEN` from environment, `~/.gemini/config/mcp_config.json`, `~/.gemini/antigravity/mcp_config.json`, or `~/.playwright/extension-token`.
- **Chrome + Edge auto-detection**: Respects saved preference in `~/.playwright/pw-browser.json` (`pw-browser set-browser msedge|chrome`) or auto-detects whichever browser has the Playwright Extension installed.

## First-Time Onboarding (If Extension or Token Is Missing)

If `pw-browser` fails to connect on a fresh machine, run `pw-browser doctor --json` first:
1. If the user prefers Microsoft Edge (or only Edge is installed), run `pw-browser set-browser msedge`.
2. If `extensionInstalled` is `false`, run `pw-browser open-extension-store` to open the Chrome Web Store install page for the user and ask them to click **Add to Chrome / Edge**.
3. If `token.configured` is `false`, run `pw-browser open-token-page` to open the extension's `Manage clients` page, and guide the user to copy the token and save it via `pw-browser set-token "<TOKEN>"` (never echo the token in output or commit it).
4. Users in an interactive terminal can also run `pw-browser init` for a step-by-step guided wizard.

## Standard Workflow

### 1. Open / navigate (auto-attaches on first call)
Pass a short, human-readable `--title` matching the task topic so the browser tab group label is immediately recognizable (otherwise `pw-browser` automatically uses the Antigravity conversation title):

```bash
pw-browser --title "订单列表排查" goto "https://example.com"
# Optional flags:
pw-browser --browser msedge --title "订单列表排查" goto "https://example.com"
pw-browser --color blue --title "订单列表排查" goto "https://example.com"
pw-browser --foreground goto "https://example.com"
```

### 2. Inspect & interact
```bash
pw-browser snapshot                    # Capture accessibility snapshot with element refs (e.g. e12)
pw-browser click e12                   # Click element by ref
pw-browser fill e5 "search text"       # Fill input
pw-browser press Enter                 # Press key
pw-browser eval "() => location.href"  # Evaluate JS in page context
pw-browser screenshot --filename /tmp/page.png
```

### 3. API / Network & Console debugging
If the page finished loading before attaching, run `pw-browser reload` or re-trigger the action first:

```bash
pw-browser requests                    # List captured XHR/fetch requests (numbered)
pw-browser requests --static           # Include static document/asset requests
pw-browser request <index>             # Full request + response summary
pw-browser request-headers <index>     # Request headers
pw-browser request-body <index>        # Request payload
pw-browser response-headers <index>    # Response headers
pw-browser response-body <index>       # Response body
pw-browser console error               # Console messages (error|warning|info|debug)
```

### 4. Multi-tab management (within one session)
```bash
pw-browser tab-list
pw-browser tab-new "https://example.com/page-2"
pw-browser tab-select 1
pw-browser tab-close 1
```

### 5. Clean teardown (always run when finished)
```bash
pw-browser close      # Close only this session's tabs and detach (default)
pw-browser detach     # Detach while leaving tabs open for the user
pw-browser list       # List all active sessions
```

### 6. Diagnostics & upgrades
```bash
pw-browser doctor [--json]     # Check Chrome/Edge extension, token, CLI & config status
pw-browser set-browser msedge  # Persist default browser (chrome|msedge)
pw-browser set-token <token>   # Save extension token securely (0600) to ~/.playwright/extension-token
pw-browser upgrade             # Update plugin (if git-installed) and @playwright/cli to latest
```

## Boundaries & Troubleshooting

- **Shared browser profile state**: Although tabs are strictly isolated per session, concurrent sessions share the browser profile's cookies/storage — avoid concurrent account switches, logouts, or global tenant/store switches on the same origin.
- **Manual F12 DevTools conflict**: Chromium allows only one `chrome.debugger` per tab. If attachment fails or drops, close manual F12 DevTools on the target tab.
- **Adopting an already-open user tab**: Ask the user to drag that tab into the session's colored tab group; the extension transfers ownership automatically, and `pw-browser tab-list` / `pw-browser tab-select` can immediately target it.
- **Windows PowerShell & isolated desktop (`exebox`)**: Use `pw-browser.cmd` if PowerShell blocks `.ps1` shims. When running inside an isolated Windows desktop (e.g. Antigravity `exebox`), `chrome.exe` cannot hand off `connect.html` to Chrome on `WinSta0\Default`; guide the user to run `pw-browser.cmd` in a standard Windows terminal or adjust terminal desktop isolation.

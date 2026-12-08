---
name: playwright-browser
description: >-
  Control the user's logged-in Chrome browser via Playwright Extension with per-conversation multi-session isolation, silent background execution (no focus stealing), zero-prompt token auth, and built-in network/API/console inspection. Use whenever verifying live web apps, inspecting API payloads/responses, or running concurrent browser automation across multiple Antigravity conversations.
---

# Playwright Browser (`pw-browser`)

Drive the user's real Chrome browser (preserving existing logins and cookies) using `pw-browser` — a thin multi-session wrapper over Microsoft's `@playwright/cli` + Chrome `Playwright Extension`.

## Command Resolution

Invoke `pw-browser` directly if installed on `PATH`; otherwise run it from the plugin directory:

```bash
pw-browser <command> [args...]
# Fallback if not linked on PATH:
node ~/.gemini/config/plugins/agy-playwright-browser/bin/pw-browser.mjs <command> [args...]
```

## Core Properties

- **Per-conversation isolation**: Automatically derives the session name from `$ANTIGRAVITY_CONVERSATION_ID` (`agy-<id8>`). Concurrent conversations each get their own daemon and colored Chrome tab group without colliding on active tabs.
- **Silent background execution**: Runs with `PLAYWRIGHT_MCP_BACKGROUND=true` by default (never switches the user's active tab or steals window focus). Pass `--foreground` only when foreground visibility is explicitly needed.
- **Zero-prompt token auth**: Automatically reads `PLAYWRIGHT_MCP_EXTENSION_TOKEN` from environment, `~/.gemini/config/mcp_config.json`, `~/.gemini/antigravity/mcp_config.json`, or `~/.playwright/extension-token`.

## Standard Workflow

### 1. Open / navigate (auto-attaches on first call)
```bash
pw-browser goto "https://example.com"
# Optional flags:
pw-browser --color blue goto "https://example.com"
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

### 6. Setup, diagnostics, and upgrades
```bash
pw-browser doctor              # Check Node, @playwright/cli, Chrome extension, token, background config
pw-browser set-token <token>   # Save extension token securely (0600) to ~/.playwright/extension-token
pw-browser upgrade             # Update plugin (if git-installed) and @playwright/cli to latest
```

## Boundaries & Troubleshooting

- **Shared Chrome profile state**: Although tabs are strictly isolated per session, concurrent sessions share the Chrome profile's cookies/storage — avoid concurrent account switches, logouts, or global tenant/store switches on the same origin.
- **Manual F12 DevTools conflict**: Chrome allows only one `chrome.debugger` per tab. If attachment fails or drops, close manual F12 DevTools on the target tab.
- **Adopting an already-open user tab**: Ask the user to drag that tab into the session's colored Chrome tab group; the extension transfers ownership automatically, and `pw-browser tab-list` / `pw-browser tab-select` can immediately target it.

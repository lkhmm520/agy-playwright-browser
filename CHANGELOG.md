# Changelog

## [1.1.4] - 2026-12-18

### Upstream Sync
- Update `@playwright/cli`: `0.1.26` -> `0.1.27`
- Update `@playwright/mcp`: `0.0.87` -> `0.0.88`
- Update `playwright-core`: `1.66.0-alpha-2026-12-10` -> `1.67.0-alpha-2026-12-17`

## [1.1.3] - 2026-12-11

### Upstream Sync
- Update `@playwright/cli`: `0.1.25` -> `0.1.26`
- Update `@playwright/mcp`: `0.0.86` -> `0.0.87`
- Update `playwright-core`: `1.66.0-alpha-2026-11-18` -> `1.66.0-alpha-2026-12-10`

## [1.1.2] - 2026-12-11

### Fixed (Windows & Cross-Platform)
- `bin/pw-browser.mjs`: unwrap Windows `.cmd` shims (`playwright-cli.cmd` and `npx`) directly to their `.js` entrypoints via `node`, fixing `EINVAL` spawn errors (Node.js CVE-2024-27980), paths with spaces (`C:\Program Files\nodejs`), and `where playwright-cli` returning POSIX sh shims on Windows.
- `scripts/setup.mjs`: invoke `npm-cli.js` directly via `process.execPath` on Windows (avoiding `spawnSync("npm.cmd")` `EINVAL`) and automatically run `npm link` on Windows to expose `pw-browser` / `pw-browser.cmd` on `PATH`.
- `bin/pw-browser.mjs` & `scripts/init.mjs`: normalize pasted Auth Tokens automatically (`normalizeExtensionToken`), stripping `PLAYWRIGHT_MCP_EXTENSION_TOKEN=`, `export`, `set`, `$env:`, and surrounding quotes.
- `bin/pw-browser.mjs`: detect user-level Windows Edge installations (`%LOCALAPPDATA%`), warn in `doctor` when the installed Chrome/Edge Playwright Extension is older than the tracked version (`extensionOutdated`), and print actionable Windows troubleshooting hints (including isolated desktop sandboxes such as Antigravity `exebox`) when `attach` fails.
- `scripts/test.mjs`: make frontmatter assertions CRLF-safe and add Windows unit tests & Windows personal-path leak checks.

## [1.1.1] - 2026-12-09

### Upstream Sync
- Update `playwright-extension`: `0.6.0` -> `0.7.0`

## [1.1.0] - 2026-12-08

### Added
- Topic-aware Chrome/Edge tab group naming: supports `--title` / `--topic`, automatically queries the current Antigravity conversation title when omitted (falling back to URL hostname), binds the topic name per conversation, and auto-disambiguates if two concurrent conversations share the same title.
- Full Microsoft Edge (`msedge`) detection and persistent default browser selection (`pw-browser set-browser chrome|msedge`, saved to `~/.playwright/pw-browser.json`).
- Interactive onboarding wizard (`pw-browser init` / `scripts/init.mjs`) that selects Chrome or Edge, opens the Playwright Extension store page and waits for installation, opens the `Manage clients` page, and guides saving the Auth Token.
- Structured diagnostics (`pw-browser doctor --json`) and guided helper commands (`pw-browser open-extension-store`, `pw-browser open-token-page`).
- AI-agent-ready installation guide (`INSTALL.md`), updated `README.md` with browser compatibility matrix & copy-paste AI install prompt, and first-time onboarding guidance in `SKILL.md`.

## [1.0.0] - 2026-12-08

### Added
- Initial release of `agy-playwright-browser`, a native Google Antigravity plugin for multi-session concurrent, background-silent, token-authenticated Chrome control.
- `bin/pw-browser.mjs`: cross-platform CLI wrapper over `@playwright/cli` with automatic `$ANTIGRAVITY_CONVERSATION_ID` session isolation, `PLAYWRIGHT_MCP_BACKGROUND=true` default background mode, automatic token discovery, `doctor`, `set-token`, `close`, and `upgrade`.
- `skills/playwright-browser/SKILL.md` and `rules/AGENTS.md`: built-in workflow instructions for Antigravity agents.
- `hooks.json` + `scripts/hook-pre-tool-use.mjs`: pure Node.js `PreToolUse` guard redirecting legacy singleton Playwright MCP calls to `pw-browser` (with explicit user fallback escape hatch).
- `scripts/check-upstream.mjs` + `.github/workflows/upstream-sync.yml`: automated daily upstream sync for `@playwright/cli` (`0.1.25`), `@playwright/mcp` (`0.0.86`), `playwright-core` (`1.66.0-alpha-2026-11-18`), and Chrome `Playwright Extension` (`0.6.0`).

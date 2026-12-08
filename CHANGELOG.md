# Changelog

## [1.0.0] - 2026-12-08

### Added
- Initial release of `agy-playwright-browser`, a native Google Antigravity plugin for multi-session concurrent, background-silent, token-authenticated Chrome control.
- `bin/pw-browser.mjs`: cross-platform CLI wrapper over `@playwright/cli` with automatic `$ANTIGRAVITY_CONVERSATION_ID` session isolation, `PLAYWRIGHT_MCP_BACKGROUND=true` default background mode, automatic token discovery, `doctor`, `set-token`, `close`, and `upgrade`.
- `skills/playwright-browser/SKILL.md` and `rules/AGENTS.md`: built-in workflow instructions for Antigravity agents.
- `hooks.json` + `scripts/hook-pre-tool-use.mjs`: pure Node.js `PreToolUse` guard redirecting legacy singleton Playwright MCP calls to `pw-browser` (with explicit user fallback escape hatch).
- `scripts/check-upstream.mjs` + `.github/workflows/upstream-sync.yml`: automated daily upstream sync for `@playwright/cli` (`0.1.25`), `@playwright/mcp` (`0.0.86`), `playwright-core` (`1.66.0-alpha-2026-11-18`), and Chrome `Playwright Extension` (`0.6.0`).

# Playwright Browser (Multi-Session Background Mode)

When automating, inspecting, or debugging real web pages in the user's logged-in Chrome browser from Antigravity:

1. Prefer the `playwright-browser` skill (`pw-browser` CLI backed by `@playwright/cli` + Chrome Playwright Extension) over singleton Playwright MCP.
2. Each Antigravity conversation automatically isolates into its own named session and colored Chrome/Edge tab group; pass a concise topic title on first navigation (`pw-browser --title "<short topic>" goto <url>`) or let `pw-browser` auto-derive the tab group title from the current Antigravity conversation title so every tab group clearly reflects its task topic (avoid opaque hash labels).
3. Run silently in background mode by default (`PLAYWRIGHT_MCP_BACKGROUND=true`); only pass `--foreground` when the user explicitly asks to watch the page or a page strictly requires foreground visibility.
4. Use `pw-browser requests`, `pw-browser request <index>`, `pw-browser request-body <index>`, `pw-browser response-body <index>`, and `pw-browser console` for API/network/console debugging instead of opening manual F12 DevTools on controlled tabs (manual F12 conflicts with `chrome.debugger`).
5. Always clean up at the end of a task with `pw-browser close` (closes only this session's temporary tabs and detaches cleanly without leaving grey orphan groups), or `pw-browser detach` if the user needs to keep the page open.
6. Only fall back to Playwright MCP when explicitly requested by the user or when CLI execution is unavailable, and never use singleton Playwright MCP for concurrent sessions.

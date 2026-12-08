#!/usr/bin/env node

import fs from "node:fs";

const ESCAPE_PATTERN =
  /(playwright\s*mcp|回退\s*mcp|强制\s*mcp|mcp_playwright|使用\s*mcp|改用\s*mcp|用\s*mcp|use\s+playwright\s+mcp|fallback\s+mcp)/i;

const REDIRECT_REASON =
  "[agy-playwright-browser] Multi-session background mode is active: use `run_command` with `pw-browser` " +
  "(auto-isolates by $ANTIGRAVITY_CONVERSATION_ID into separate colored Chrome tab groups, runs silently in background without stealing focus, and auto-loads the extension token) " +
  "instead of singleton Playwright MCP. Common commands: `pw-browser goto <url>`, `pw-browser snapshot`, `pw-browser click <ref>`, " +
  "`pw-browser requests`, `pw-browser request <index>`, `pw-browser response-body <index>`, `pw-browser console`, `pw-browser close`. " +
  "See the `playwright-browser` skill for full usage.";

export function isPlaywrightMcpCall(toolName, args) {
  const nameLower = String(toolName || "").toLowerCase();
  const serverName = String(
    args?.ServerName ?? args?.serverName ?? args?.server_name ?? ""
  ).toLowerCase();

  if (serverName === "playwright") return true;
  if (nameLower.startsWith("mcp_playwright_")) return true;
  if (nameLower.startsWith("browser_")) return true;
  return false;
}

export function evaluateHookPayload(payload) {
  const toolCall = payload?.toolCall ?? {};
  const toolName = String(toolCall?.name ?? "");
  const args = toolCall?.args && typeof toolCall.args === "object" ? toolCall.args : {};

  if (!isPlaywrightMcpCall(toolName, args)) {
    return { decision: "allow" };
  }

  const lastUserInput = String(payload?.lastUserInput ?? "");
  if (ESCAPE_PATTERN.test(lastUserInput)) {
    return { decision: "allow" };
  }

  return {
    decision: "deny",
    reason: REDIRECT_REASON,
  };
}

function main() {
  let raw = "";
  try {
    raw = fs.readFileSync(0, "utf8");
  } catch {
    process.stdout.write(JSON.stringify({ decision: "allow" }));
    return;
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    process.stdout.write(JSON.stringify({ decision: "allow" }));
    return;
  }

  process.stdout.write(JSON.stringify(evaluateHookPayload(payload)));
}

import { fileURLToPath } from "node:url";
import path from "node:path";

const __filename = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  main();
}

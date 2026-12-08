#!/usr/bin/env node

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  defaultSessionName,
  parseWrapperArgs,
  resolvePlaywrightCli,
  sanitizeSessionName,
} from "../bin/pw-browser.mjs";
import { evaluateHookPayload } from "./hook-pre-tool-use.mjs";
import { bumpPatch } from "./check-upstream.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, "..");

const runCompat = process.argv.includes("--compat");

const ALLOWED_PLUGIN_JSON_KEYS = new Set([
  "name",
  "displayName",
  "version",
  "description",
  "logo",
  "suggestedPrompts",
  "author",
  "homepage",
  "repository",
  "disabled",
]);

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, relPath), "utf8"));
}

function testManifestsAndStructure() {
  const plugin = readJson("plugin.json");
  const pkg = readJson("package.json");
  const hooks = readJson("hooks.json");
  const upstream = readJson("upstream-versions.json");

  for (const key of Object.keys(plugin)) {
    assert.ok(
      ALLOWED_PLUGIN_JSON_KEYS.has(key),
      `Unexpected top-level key in plugin.json: "${key}"`
    );
  }
  assert.equal(plugin.name, "agy-playwright-browser");
  assert.equal(plugin.version, pkg.version, "plugin.json and package.json version must match");
  assert.ok(fs.existsSync(path.join(PLUGIN_ROOT, plugin.logo)), "plugin logo file must exist");
  assert.ok(
    Array.isArray(plugin.suggestedPrompts) && plugin.suggestedPrompts.length === 3,
    "suggestedPrompts should have 3 items"
  );

  // Verify hooks.json structure
  const guard = hooks["agy-playwright-browser-guard"];
  assert.ok(guard && Array.isArray(guard.PreToolUse), "PreToolUse guard must exist in hooks.json");
  assert.ok(
    fs.existsSync(path.join(PLUGIN_ROOT, "scripts", "hook-pre-tool-use.mjs")),
    "hook script must exist"
  );

  // Verify SKILL.md frontmatter
  const skillText = fs.readFileSync(
    path.join(PLUGIN_ROOT, "skills", "playwright-browser", "SKILL.md"),
    "utf8"
  );
  assert.match(skillText, /^---\nname: playwright-browser\n/m, "SKILL.md must declare name frontmatter");

  // Verify rules/AGENTS.md has no frontmatter
  const ruleText = fs.readFileSync(path.join(PLUGIN_ROOT, "rules", "AGENTS.md"), "utf8");
  assert.ok(!ruleText.startsWith("---\n"), "rules/AGENTS.md must be plain markdown without frontmatter");

  // Verify upstream-versions.json matches package.json
  assert.equal(
    upstream.tracked["@playwright/cli"],
    pkg.dependencies["@playwright/cli"],
    "upstream-versions.json @playwright/cli must match package.json"
  );
  assert.equal(
    upstream.tracked["@playwright/mcp"],
    pkg.devDependencies["@playwright/mcp"],
    "upstream-versions.json @playwright/mcp must match package.json"
  );

  console.log("PASS manifests & structure checks");
}

function testNoPersonalPathsOrSecrets() {
  const filesToScan = [
    "plugin.json",
    "package.json",
    "hooks.json",
    "upstream-versions.json",
    "README.md",
    "CHANGELOG.md",
    "rules/AGENTS.md",
    "skills/playwright-browser/SKILL.md",
    "bin/pw-browser.mjs",
    "scripts/hook-pre-tool-use.mjs",
    "scripts/setup.mjs",
    "scripts/check-upstream.mjs",
  ];
  for (const rel of filesToScan) {
    const content = fs.readFileSync(path.join(PLUGIN_ROOT, rel), "utf8");
    assert.ok(!/\/Users\/[a-zA-Z0-9._-]+\//.test(content), `Personal path found in ${rel}`);
    assert.ok(!/ubI09zRJEi/.test(content), `Personal token leaked in ${rel}`);
  }
  console.log("PASS no personal paths or leaked secrets");
}

function testWrapperParsing() {
  assert.equal(sanitizeSessionName("agy 1234/abc!"), "agy-1234-abc");
  assert.equal(
    defaultSessionName({ ANTIGRAVITY_CONVERSATION_ID: "2256ab77-d069-4ce9-8410-05622add7656" }),
    "agy-2256ab77"
  );
  assert.equal(
    defaultSessionName({ PW_BROWSER_SESSION: "custom-task", ANTIGRAVITY_CONVERSATION_ID: "aaaa1111" }),
    "custom-task"
  );

  const parsed = parseWrapperArgs(
    ["--color", "blue", "-s=my-tab", "--foreground", "goto", "https://example.com"],
    {}
  );
  assert.equal(parsed.session, "my-tab");
  assert.equal(parsed.color, "blue");
  assert.equal(parsed.foreground, true);
  assert.deepEqual(parsed.rest, ["goto", "https://example.com"]);

  console.log("PASS pw-browser argument & session parsing");
}

function testPreToolUseHook() {
  // In-process checks
  assert.equal(
    evaluateHookPayload({
      toolCall: { name: "call_mcp_tool", args: { ServerName: "playwright", ToolName: "browser_navigate" } },
      lastUserInput: "open page",
    }).decision,
    "deny"
  );
  assert.equal(
    evaluateHookPayload({
      toolCall: { name: "mcp_playwright_browser_snapshot", args: {} },
      lastUserInput: "check ui",
    }).decision,
    "deny"
  );
  assert.equal(
    evaluateHookPayload({
      toolCall: { name: "browser_click", args: {} },
      lastUserInput: "click button",
    }).decision,
    "deny"
  );
  assert.equal(
    evaluateHookPayload({
      toolCall: { name: "call_mcp_tool", args: { ServerName: "chrome-devtools", ToolName: "take_heapsnapshot" } },
      lastUserInput: "profile memory",
    }).decision,
    "allow"
  );
  assert.equal(
    evaluateHookPayload({
      toolCall: { name: "call_mcp_tool", args: { ServerName: "playwright", ToolName: "browser_navigate" } },
      lastUserInput: "please fallback to Playwright MCP",
    }).decision,
    "allow"
  );

  // Subprocess stdin/stdout contract check
  const hookPath = path.join(PLUGIN_ROOT, "scripts", "hook-pre-tool-use.mjs");
  const proc = spawnSync(process.execPath, [hookPath], {
    input: JSON.stringify({
      toolCall: { name: "call_mcp_tool", args: { ServerName: "playwright", ToolName: "browser_tabs" } },
      lastUserInput: "list tabs",
    }),
    encoding: "utf8",
  });
  assert.equal(proc.status, 0);
  const out = JSON.parse(proc.stdout);
  assert.equal(out.decision, "deny");
  assert.match(out.reason, /pw-browser/);

  console.log("PASS PreToolUse hook unit & stdio contract tests");
}

function testUpstreamHelpers() {
  assert.equal(bumpPatch("1.0.0"), "1.0.1");
  assert.equal(bumpPatch("1.2.9"), "1.2.10");
  console.log("PASS upstream version helpers");
}

function testPlaywrightCliCompatibility() {
  const cli = resolvePlaywrightCli();
  const ver = spawnSync(cli.cmd, [...cli.prefixArgs, "--version"], { encoding: "utf8" });
  assert.equal(ver.status, 0, `playwright-cli --version failed: ${ver.stderr}`);

  const attachHelp = spawnSync(cli.cmd, [...cli.prefixArgs, "attach", "--help"], { encoding: "utf8" });
  assert.equal(attachHelp.status, 0, "playwright-cli attach --help failed");
  for (const flag of ["--extension", "--session", "--session-color", "--no-tab-group"]) {
    assert.ok(
      attachHelp.stdout.includes(flag),
      `Upstream @playwright/cli breaking change: missing ${flag} in attach --help`
    );
  }

  const detachHelp = spawnSync(cli.cmd, [...cli.prefixArgs, "detach", "--help"], { encoding: "utf8" });
  assert.equal(detachHelp.status, 0, "playwright-cli detach --help failed");
  assert.ok(
    detachHelp.stdout.includes("--close-tabs"),
    "Upstream @playwright/cli breaking change: missing --close-tabs in detach --help"
  );

  const globalHelp = spawnSync(cli.cmd, [...cli.prefixArgs, "--help"], { encoding: "utf8" });
  assert.equal(globalHelp.status, 0);
  for (const subcmd of ["requests", "request-body", "response-body", "console", "snapshot", "goto"]) {
    assert.ok(
      globalHelp.stdout.includes(subcmd),
      `Upstream @playwright/cli breaking change: missing subcommand "${subcmd}"`
    );
  }

  console.log(`PASS @playwright/cli compatibility checks (v${ver.stdout.trim()}, source: ${cli.source})`);
}

testManifestsAndStructure();
testNoPersonalPathsOrSecrets();
testWrapperParsing();
testPreToolUseHook();
testUpstreamHelpers();
if (runCompat) {
  testPlaywrightCliCompatibility();
}
console.log("\nAll tests passed.");

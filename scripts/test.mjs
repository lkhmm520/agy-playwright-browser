#!/usr/bin/env node

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  compareSemver,
  defaultSessionName,
  deriveTopicFromUrl,
  extractOpenSessionNamesFromJson,
  getBrowserPaths,
  loadSavedBrowserChannel,
  normalizeExtensionToken,
  parseWrapperArgs,
  resolveDefaultBrowser,
  resolvePlaywrightCli,
  resolveSmartSessionName,
  sanitizeSessionName,
  saveBrowserChannel,
  unwrapWindowsPlaywrightCli,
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

  // Verify SKILL.md frontmatter (LF or CRLF)
  const skillText = fs.readFileSync(
    path.join(PLUGIN_ROOT, "skills", "playwright-browser", "SKILL.md"),
    "utf8"
  );
  assert.match(skillText, /^---\r?\nname: playwright-browser\r?\n/m, "SKILL.md must declare name frontmatter");

  // Verify rules/AGENTS.md has no frontmatter
  const ruleText = fs.readFileSync(path.join(PLUGIN_ROOT, "rules", "AGENTS.md"), "utf8");
  assert.ok(!/^---\r?\n/.test(ruleText), "rules/AGENTS.md must be plain markdown without frontmatter");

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
    "INSTALL.md",
    "README.md",
    "README.zh-CN.md",
    "README.zh-TW.md",
    "README.ja.md",
    "CHANGELOG.md",
    "rules/AGENTS.md",
    "skills/playwright-browser/SKILL.md",
    "bin/pw-browser.mjs",
    "scripts/hook-pre-tool-use.mjs",
    "scripts/init.mjs",
    "scripts/setup.mjs",
    "scripts/check-upstream.mjs",
  ];
  for (const rel of filesToScan) {
    assert.ok(fs.existsSync(path.join(PLUGIN_ROOT, rel)), `Expected file missing: ${rel}`);
    const content = fs.readFileSync(path.join(PLUGIN_ROOT, rel), "utf8");
    assert.ok(!/\/Users\/[a-zA-Z0-9._-]+\//.test(content), `Personal path found in ${rel}`);
    assert.ok(!/[A-Za-z]:\\Users\\[a-zA-Z0-9._-]+\\/.test(content), `Windows personal path found in ${rel}`);
    assert.ok(!/ubI09zRJEi/.test(content), `Personal token leaked in ${rel}`);
  }
  console.log("PASS no personal paths or leaked secrets");
}

async function testWrapperParsing() {
  assert.equal(sanitizeSessionName("点餐菜单排查 / H5"), "点餐菜单排查 H5");
  assert.equal(sanitizeSessionName("Playwright 扩展空白标签与多会话冲突解析"), "Playwright 扩展空白");
  assert.equal(deriveTopicFromUrl("https://opms.qimai.shop/list"), "opms.qimai");
  const openFromBrowsers = extractOpenSessionNamesFromJson({
    browsers: [
      { name: "主题标签实测", status: "open" },
      { name: "已关闭会话", status: "stopped" },
    ],
  });
  assert.ok(openFromBrowsers.has("主题标签实测"));
  assert.ok(!openFromBrowsers.has("已关闭会话"));
  assert.equal(
    defaultSessionName({ ANTIGRAVITY_CONVERSATION_ID: "2256ab77-d069-4ce9-8410-05622add7656" }),
    "agy-2256ab77"
  );
  assert.equal(
    defaultSessionName({ PW_BROWSER_SESSION: "custom-task", ANTIGRAVITY_CONVERSATION_ID: "aaaa1111" }),
    "custom-task"
  );

  const parsed = parseWrapperArgs(
    ["--browser", "msedge", "--title", "点餐排查", "--color", "blue", "--foreground", "goto", "https://example.com"],
    {},
    "chrome"
  );
  assert.equal(parsed.browser, "msedge");
  assert.equal(parsed.title, "点餐排查");
  assert.equal(parsed.session, "点餐排查");
  assert.equal(parsed.color, "blue");
  assert.equal(parsed.foreground, true);
  assert.deepEqual(parsed.rest, ["goto", "https://example.com"]);

  // Test smart topic session resolution, sticky binding, and concurrent collision disambiguation
  const tmpMapDir = path.join(os.tmpdir(), `pw-browser-test-map-${Date.now()}`);
  try {
    const open = new Set();
    const s1 = await resolveSmartSessionName(
      parseWrapperArgs(["goto", "https://example.com"], {}, "chrome"),
      null,
      { ANTIGRAVITY_CONVERSATION_ID: "1111aaaa-0000" },
      "goto",
      ["https://example.com"],
      {
        mapDir: tmpMapDir,
        fetchTitle: async () => "点餐菜单核对",
        getOpenSessions: () => open,
      }
    );
    assert.equal(s1, "点餐菜单核对");
    open.add(s1);

    // Same conversation reuses sticky session even if title changes later
    const s1Again = await resolveSmartSessionName(
      parseWrapperArgs(["snapshot"], {}, "chrome"),
      null,
      { ANTIGRAVITY_CONVERSATION_ID: "1111aaaa-0000" },
      "snapshot",
      [],
      {
        mapDir: tmpMapDir,
        fetchTitle: async () => "改后的标题",
        getOpenSessions: () => open,
      }
    );
    assert.equal(s1Again, "点餐菜单核对");

    // Second concurrent conversation with identical title gets auto-disambiguated
    const s2 = await resolveSmartSessionName(
      parseWrapperArgs(["goto", "https://example.org"], {}, "chrome"),
      null,
      { ANTIGRAVITY_CONVERSATION_ID: "2222bbbb-0000" },
      "goto",
      ["https://example.org"],
      {
        mapDir: tmpMapDir,
        fetchTitle: async () => "点餐菜单核对",
        getOpenSessions: () => open,
      }
    );
    assert.equal(s2, "点餐菜单核对-2222");
  } finally {
    fs.rmSync(tmpMapDir, { recursive: true, force: true });
  }

  // Test browser preference persistence & auto-fallback to msedge
  const tmpPrefs = path.join(os.tmpdir(), `pw-browser-test-prefs-${Date.now()}.json`);
  try {
    saveBrowserChannel("msedge", tmpPrefs);
    assert.equal(loadSavedBrowserChannel(tmpPrefs), "msedge");
    assert.equal(resolveDefaultBrowser({}, tmpPrefs), "msedge");
    assert.equal(resolveDefaultBrowser({ PW_BROWSER_CHANNEL: "chrome" }, tmpPrefs), "chrome");
  } finally {
    fs.rmSync(tmpPrefs, { force: true });
  }

  // Test auto-detection prefers browser with extension installed
  assert.equal(
    resolveDefaultBrowser({}, "/nonexistent/prefs.json", {
      chrome: { browserInstalled: true, extensionInstalled: false },
      msedge: { browserInstalled: true, extensionInstalled: true },
    }),
    "msedge"
  );

  // Test token normalization (handles copied KEY=VALUE, export, $env:, quotes)
  assert.equal(normalizeExtensionToken("abc123"), "abc123");
  assert.equal(normalizeExtensionToken("PLAYWRIGHT_MCP_EXTENSION_TOKEN=abc123"), "abc123");
  assert.equal(normalizeExtensionToken('export PLAYWRIGHT_MCP_EXTENSION_TOKEN="abc123"'), "abc123");
  assert.equal(normalizeExtensionToken("$env:PLAYWRIGHT_MCP_EXTENSION_TOKEN='abc123'"), "abc123");
  assert.equal(normalizeExtensionToken("   "), "");

  // Test semver comparison for extension version checks
  assert.equal(compareSemver("0.6.0", "0.7.0"), -1);
  assert.equal(compareSemver("0.7.0", "0.7.0"), 0);
  assert.equal(compareSemver("0.10.0", "0.7.0"), 1);

  // Test Windows .cmd shim unwrapping (global and plugin-local) & POSIX passthrough
  const globalShim = path.join("C:", "Program Files", "nodejs", "playwright-cli.cmd");
  const expectedGlobalJs = path.join("C:", "Program Files", "nodejs", "node_modules", "@playwright", "cli", "playwright-cli.js");
  assert.deepEqual(
    unwrapWindowsPlaywrightCli(globalShim, {
      platform: "win32",
      nodeExecPath: "C:\\Program Files\\nodejs\\node.exe",
      existsSync: (p) => p === expectedGlobalJs,
    }),
    { cmd: "C:\\Program Files\\nodejs\\node.exe", prefixArgs: [expectedGlobalJs] }
  );
  const localShim = path.join("C:", "plugin", "node_modules", ".bin", "playwright-cli.cmd");
  const expectedLocalJs = path.join("C:", "plugin", "node_modules", "@playwright", "cli", "playwright-cli.js");
  assert.deepEqual(
    unwrapWindowsPlaywrightCli(localShim, {
      platform: "win32",
      nodeExecPath: "node.exe",
      existsSync: (p) => p === expectedLocalJs,
    }),
    { cmd: "node.exe", prefixArgs: [expectedLocalJs] }
  );
  assert.deepEqual(
    unwrapWindowsPlaywrightCli("/usr/local/bin/playwright-cli", { platform: "darwin" }),
    { cmd: "/usr/local/bin/playwright-cli", prefixArgs: [] }
  );

  // Test Windows browser paths include user-level Chrome and Edge
  const winBrowsers = getBrowserPaths("win32", "C:\\Users\\demo", {
    LOCALAPPDATA: "C:\\Users\\demo\\AppData\\Local",
    ProgramFiles: "C:\\Program Files",
    "ProgramFiles(x86)": "C:\\Program Files (x86)",
  });
  assert.ok(winBrowsers.chrome.executables.some((p) => p.includes("AppData")));
  assert.ok(winBrowsers.msedge.executables.some((p) => p.includes("AppData")));

  // Test doctor --json outputs valid JSON contract
  const doctorProc = spawnSync(
    process.execPath,
    [path.join(PLUGIN_ROOT, "bin", "pw-browser.mjs"), "doctor", "--json"],
    { encoding: "utf8" }
  );
  assert.equal(doctorProc.status, 0, `doctor --json failed: ${doctorProc.stderr}`);
  const report = JSON.parse(doctorProc.stdout);
  assert.equal(report.plugin.name, "agy-playwright-browser");
  assert.equal(report.platform, process.platform);
  assert.equal(typeof report.extensionOutdated, "boolean");
  assert.ok("chrome" in report.browsers && "msedge" in report.browsers);
  assert.ok(Array.isArray(report.nextSteps));

  console.log("PASS pw-browser argument, topic naming, Windows shims, token, Edge channel, and doctor --json tests");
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
await testWrapperParsing();
testPreToolUseHook();
testUpstreamHelpers();
if (runCompat) {
  testPlaywrightCliCompatibility();
}
console.log("\nAll tests passed.");

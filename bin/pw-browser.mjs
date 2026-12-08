#!/usr/bin/env node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, "..");

const EXTENSION_ID = "mmlmfjhmonkocbjadbfplnigmagldckm";
const EXTENSION_STORE_URL = `https://chromewebstore.google.com/detail/playwright-extension/${EXTENSION_ID}`;

const TOKEN_FILE = path.join(os.homedir(), ".playwright", "extension-token");
const GLOBAL_CLI_CONFIG = path.join(os.homedir(), ".playwright", "cli.config.json");
const MCP_CONFIG_CANDIDATES = [
  path.join(os.homedir(), ".gemini", "config", "mcp_config.json"),
  path.join(os.homedir(), ".gemini", "antigravity", "mcp_config.json"),
];

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function getTrackedVersions() {
  const data = readJsonSafe(path.join(PLUGIN_ROOT, "upstream-versions.json"));
  return data?.tracked ?? {};
}

function getPluginMeta() {
  return readJsonSafe(path.join(PLUGIN_ROOT, "plugin.json")) ?? { name: "agy-playwright-browser", version: "0.0.0" };
}

function isExecutableFile(p) {
  try {
    return fs.existsSync(p) && fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

export function resolvePlaywrightCli() {
  if (process.env.PLAYWRIGHT_CLI_BIN && isExecutableFile(process.env.PLAYWRIGHT_CLI_BIN)) {
    return { cmd: process.env.PLAYWRIGHT_CLI_BIN, prefixArgs: [], source: "env" };
  }

  const binName = process.platform === "win32" ? "playwright-cli.cmd" : "playwright-cli";
  const localBin = path.join(PLUGIN_ROOT, "node_modules", ".bin", binName);
  if (isExecutableFile(localBin)) {
    return { cmd: localBin, prefixArgs: [], source: "plugin-local" };
  }

  const locator = process.platform === "win32" ? "where" : "which";
  const which = spawnSync(locator, ["playwright-cli"], { encoding: "utf8" });
  if (which.status === 0 && which.stdout.trim()) {
    const first = which.stdout.trim().split(/\r?\n/)[0].trim();
    if (first) {
      return { cmd: first, prefixArgs: [], source: "PATH" };
    }
  }

  const extraCandidates = [
    path.join(os.homedir(), ".local", "share", "fnm", "aliases", "default", "bin", binName),
    path.join(os.homedir(), ".volta", "bin", binName),
    path.join("/opt/homebrew/bin", binName),
    path.join("/usr/local/bin", binName),
  ];
  for (const candidate of extraCandidates) {
    if (isExecutableFile(candidate)) {
      return { cmd: candidate, prefixArgs: [], source: "common-bin" };
    }
  }

  // Zero-setup fallback via npx using tracked version
  const tracked = getTrackedVersions()["@playwright/cli"] || "latest";
  const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
  return {
    cmd: npxCmd,
    prefixArgs: ["-y", `@playwright/cli@${tracked}`],
    source: `npx(@playwright/cli@${tracked})`,
  };
}

export function loadExtensionToken() {
  if (process.env.PLAYWRIGHT_MCP_EXTENSION_TOKEN?.trim()) {
    return { token: process.env.PLAYWRIGHT_MCP_EXTENSION_TOKEN.trim(), source: "env" };
  }
  for (const cfgPath of MCP_CONFIG_CANDIDATES) {
    const cfg = readJsonSafe(cfgPath);
    const token = cfg?.mcpServers?.playwright?.env?.PLAYWRIGHT_MCP_EXTENSION_TOKEN;
    if (typeof token === "string" && token.trim()) {
      return { token: token.trim(), source: cfgPath };
    }
  }
  try {
    const raw = fs.readFileSync(TOKEN_FILE, "utf8").trim();
    if (raw) {
      return { token: raw, source: TOKEN_FILE };
    }
  } catch {
    // No saved token file
  }
  return { token: undefined, source: null };
}

export function sanitizeSessionName(raw) {
  const cleaned = String(raw || "")
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || "agy-default";
}

export function defaultSessionName(env = process.env) {
  if (env.PW_BROWSER_SESSION) {
    return sanitizeSessionName(env.PW_BROWSER_SESSION);
  }
  if (env.PLAYWRIGHT_CLI_SESSION) {
    return sanitizeSessionName(env.PLAYWRIGHT_CLI_SESSION);
  }
  if (env.ANTIGRAVITY_CONVERSATION_ID) {
    return sanitizeSessionName("agy-" + env.ANTIGRAVITY_CONVERSATION_ID.slice(0, 8));
  }
  return "agy-default";
}

export function parseWrapperArgs(argv, env = process.env) {
  let session;
  let color;
  let foreground = false;
  let noTabGroup = false;
  let browser = "chrome";
  const rest = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--foreground") {
      foreground = true;
    } else if (arg === "--no-tab-group") {
      noTabGroup = true;
    } else if (arg === "-s" || arg === "--session") {
      session = argv[++i];
    } else if (arg.startsWith("-s=")) {
      session = arg.slice(3);
    } else if (arg.startsWith("--session=")) {
      session = arg.slice("--session=".length);
    } else if (arg === "--color" || arg === "--session-color") {
      color = argv[++i];
    } else if (arg.startsWith("--color=")) {
      color = arg.slice("--color=".length);
    } else if (arg.startsWith("--session-color=")) {
      color = arg.slice("--session-color=".length);
    } else if (arg === "--browser") {
      browser = argv[++i] || "chrome";
    } else if (arg.startsWith("--browser=")) {
      browser = arg.slice("--browser=".length) || "chrome";
    } else {
      rest.push(arg);
    }
  }

  return {
    session: session ? sanitizeSessionName(session) : defaultSessionName(env),
    color,
    foreground,
    noTabGroup,
    browser,
    rest,
  };
}

function buildEnv(foreground) {
  const env = { ...process.env };
  const { token } = loadExtensionToken();
  if (token) {
    env.PLAYWRIGHT_MCP_EXTENSION_TOKEN = token;
  }
  env.PLAYWRIGHT_MCP_BACKGROUND = foreground ? "false" : "true";
  return env;
}

function runCli(cli, args, env, capture = false) {
  return spawnSync(cli.cmd, [...cli.prefixArgs, ...args], {
    env,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
  });
}

function isSessionOpen(cli, session, env) {
  const res = runCli(cli, ["list", "--json"], env, true);
  if (res.status === 0 && res.stdout) {
    try {
      const parsed = JSON.parse(res.stdout);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.sessions)
          ? parsed.sessions
          : [];
      for (const item of list) {
        if (item?.name === session) {
          return item.status === "open" || item.open === true || item.running === true;
        }
      }
    } catch {
      // Fallback to text parsing below
    }
  }
  const textRes = runCli(cli, ["list"], env, true);
  if (textRes.status !== 0) return false;
  const lines = (textRes.stdout || "").split(/\r?\n/);
  let inTarget = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === `- ${session}:`) {
      inTarget = true;
      continue;
    }
    if (trimmed.startsWith("- ") && trimmed.endsWith(":")) {
      inTarget = false;
      continue;
    }
    if (inTarget && /status:\s*open\b/i.test(trimmed)) {
      return true;
    }
  }
  return false;
}

function ensureAttached(cli, opts, env) {
  if (isSessionOpen(cli, opts.session, env)) {
    return true;
  }
  const attachArgs = [
    "attach",
    `--extension=${opts.browser}`,
    `--session=${opts.session}`,
  ];
  if (opts.color) {
    attachArgs.push(`--session-color=${opts.color}`);
  }
  if (opts.noTabGroup) {
    attachArgs.push("--no-tab-group");
  }
  const res = runCli(cli, attachArgs, env, false);
  if (res.status !== 0) {
    process.exit(res.status || 1);
  }
  return false;
}

function detectChromeExtension() {
  const chromeRoots = [];
  if (process.platform === "darwin") {
    chromeRoots.push(path.join(os.homedir(), "Library", "Application Support", "Google", "Chrome"));
  } else if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    chromeRoots.push(path.join(localAppData, "Google", "Chrome", "User Data"));
  } else {
    chromeRoots.push(path.join(os.homedir(), ".config", "google-chrome"));
    chromeRoots.push(path.join(os.homedir(), ".config", "chromium"));
  }

  for (const root of chromeRoots) {
    if (!fs.existsSync(root)) continue;
    let entries = [];
    try {
      entries = fs.readdirSync(root);
    } catch {
      continue;
    }
    const profiles = entries.filter((e) => e === "Default" || /^Profile \d+$/.test(e));
    for (const profile of profiles) {
      const extDir = path.join(root, profile, "Extensions", EXTENSION_ID);
      if (fs.existsSync(extDir)) {
        let versions = [];
        try {
          versions = fs.readdirSync(extDir).filter((v) => !v.startsWith("."));
        } catch {
          versions = [];
        }
        const rawVer = versions.sort().pop() || "unknown";
        const cleanVer = rawVer.replace(/_\d+$/, "");
        return { installed: true, profile, version: cleanVer };
      }
    }
  }
  return { installed: false, profile: null, version: null };
}

function runDoctor(cli, env) {
  const meta = getPluginMeta();
  const tracked = getTrackedVersions();
  const tokenInfo = loadExtensionToken();
  const extInfo = detectChromeExtension();
  const cliCfg = readJsonSafe(GLOBAL_CLI_CONFIG);

  const verRes = runCli(cli, ["--version"], env, true);
  const installedCliVer = verRes.status === 0 ? (verRes.stdout || "").trim() : "unavailable";

  console.log(`agy-playwright-browser v${meta.version} — Environment Doctor`);
  console.log("=".repeat(56));
  console.log(`Node.js:                ${process.version}`);
  console.log(`playwright-cli:         ${installedCliVer} (source: ${cli.source}, tracked: ${tracked["@playwright/cli"] || "unknown"})`);
  console.log(
    `Playwright Extension:   ${
      extInfo.installed
        ? `OK v${extInfo.version} in "${extInfo.profile}" (tracked: ${tracked["playwright-extension"] || "unknown"})`
        : `NOT FOUND — install from ${EXTENSION_STORE_URL}`
    }`
  );
  console.log(
    `Extension Auth Token:   ${
      tokenInfo.token
        ? `OK (loaded from ${tokenInfo.source}, hidden)`
        : `NOT SET — run: pw-browser set-token <token> (get token from extension Manage clients page)`
    }`
  );
  console.log(
    `Background Config:      ${
      cliCfg?.background === true
        ? `OK (${GLOBAL_CLI_CONFIG} background=true)`
        : `RUNTIME-ONLY (run "node ${path.join(PLUGIN_ROOT, "scripts", "setup.mjs")}" to persist ~/.playwright/cli.config.json)`
    }`
  );
  console.log(`Default Session Name:   ${defaultSessionName()}`);

  const listRes = runCli(cli, ["list"], env, true);
  if (listRes.status === 0) {
    const summary = (listRes.stdout || "").trim() || "(no browsers)";
    console.log("\nActive Sessions:\n" + summary);
  }
}

function runSetToken(token) {
  if (!token || !token.trim()) {
    console.error("Usage: pw-browser set-token <PLAYWRIGHT_EXTENSION_TOKEN>");
    console.error("Find your token in Chrome -> Playwright Extension icon -> Manage clients.");
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true });
  fs.writeFileSync(TOKEN_FILE, token.trim() + "\n", { mode: 0o600 });
  if (process.platform !== "win32") {
    fs.chmodSync(TOKEN_FILE, 0o600);
  }
  console.log(`Saved extension token to ${TOKEN_FILE} (mode 0600).`);
}

function printHelp() {
  const meta = getPluginMeta();
  console.log(`pw-browser (agy-playwright-browser v${meta.version})
Multi-session concurrent, background-silent Chrome control for Antigravity.

Defaults:
  - Session name: auto-derived from $ANTIGRAVITY_CONVERSATION_ID (agy-<id8>)
  - Mode:         silent background (PLAYWRIGHT_MCP_BACKGROUND=true)
  - Auth:         auto-loads PLAYWRIGHT_MCP_EXTENSION_TOKEN (no popup)

Common commands:
  pw-browser goto <url>              Auto-attach isolated session & navigate
  pw-browser snapshot                Capture accessibility snapshot with element refs
  pw-browser click <ref>             Click element ref
  pw-browser fill <ref> <text>       Fill input field
  pw-browser requests [--static]     List captured network requests
  pw-browser request <index>         Inspect full request/response summary
  pw-browser request-body <index>    Print request payload
  pw-browser response-body <index>   Print response body
  pw-browser console [level]         Print console messages
  pw-browser eval "<fn>"             Evaluate JS in current page
  pw-browser screenshot [target]     Save screenshot
  pw-browser tab-list / tab-new      Manage tabs inside current session
  pw-browser close                   Close this session's tabs and detach cleanly
  pw-browser detach                  Detach while keeping tabs open
  pw-browser list                    List all active sessions
  pw-browser doctor                  Check extension, token, CLI & config status
  pw-browser set-token <token>       Save Playwright Extension token (~/.playwright/extension-token)
  pw-browser upgrade                 Update plugin & @playwright/cli to latest
  pw-browser session-name            Print resolved session name

Wrapper flags:
  -s, --session <name>               Override session name
  --color <color>                    Tab group color (blue|red|yellow|green|pink|purple|cyan|orange)
  --foreground                       Allow activating controlled tab & focusing Chrome window
  --no-tab-group                     Do not group controlled tabs
  --browser <chrome|msedge>          Target Chromium channel (default: chrome)`);
}

export function main(argv = process.argv.slice(2)) {
  if (argv.length === 0 || argv[0] === "-h" || argv[0] === "--help" || argv[0] === "help") {
    printHelp();
    return;
  }

  const opts = parseWrapperArgs(argv);
  const cmd = opts.rest[0];
  const cmdArgs = opts.rest.slice(1);

  if (!cmd) {
    printHelp();
    return;
  }

  if (cmd === "session-name") {
    console.log(opts.session);
    return;
  }

  if (cmd === "set-token") {
    runSetToken(cmdArgs[0]);
    return;
  }

  if (cmd === "upgrade" || cmd === "setup") {
    const setupScript = path.join(PLUGIN_ROOT, "scripts", "setup.mjs");
    const setupArgs = cmd === "upgrade" ? ["--upgrade", ...cmdArgs] : cmdArgs;
    const res = spawnSync(process.execPath, [setupScript, ...setupArgs], { stdio: "inherit" });
    process.exit(res.status || 0);
  }

  const cli = resolvePlaywrightCli();
  const env = buildEnv(opts.foreground);

  if (cmd === "doctor") {
    runDoctor(cli, env);
    return;
  }

  if (
    ["list", "close-all", "kill-all", "--version", "install", "install-browser"].includes(cmd) ||
    cmdArgs.includes("--help") ||
    cmdArgs.includes("-h")
  ) {
    const res = runCli(cli, [cmd, ...cmdArgs], env, false);
    process.exit(res.status || 0);
  }

  if (cmd === "attach") {
    const alreadyOpen = ensureAttached(cli, opts, env);
    if (alreadyOpen) {
      console.log(`Session "${opts.session}" is already attached.`);
    }
    return;
  }

  if (cmd === "close" || cmd === "cleanup") {
    if (!isSessionOpen(cli, opts.session, env)) {
      console.log(`Session "${opts.session}" is not running.`);
      return;
    }
    const res = runCli(cli, [`-s=${opts.session}`, "detach", "--close-tabs"], env, false);
    process.exit(res.status || 0);
  }

  if (cmd === "detach") {
    if (!isSessionOpen(cli, opts.session, env)) {
      console.log(`Session "${opts.session}" is not running.`);
      return;
    }
    const res = runCli(cli, [`-s=${opts.session}`, "detach", ...cmdArgs], env, false);
    process.exit(res.status || 0);
  }

  if (cmd === "open") {
    ensureAttached(cli, opts, env);
    if (cmdArgs[0] && !cmdArgs[0].startsWith("-")) {
      const res = runCli(cli, [`-s=${opts.session}`, "goto", cmdArgs[0]], env, false);
      process.exit(res.status || 0);
    }
    return;
  }

  ensureAttached(cli, opts, env);
  const res = runCli(cli, [`-s=${opts.session}`, cmd, ...cmdArgs], env, false);
  process.exit(res.status || 0);
}

const isEntry =
  process.argv[1] &&
  path.resolve(fs.realpathSync(process.argv[1])) === path.resolve(fs.realpathSync(__filename));
if (isEntry) {
  main();
}

#!/usr/bin/env node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, "..");

export const EXTENSION_ID = "mmlmfjhmonkocbjadbfplnigmagldckm";
export const EXTENSION_STORE_URL = `https://chromewebstore.google.com/detail/playwright-extension/${EXTENSION_ID}`;
export const EXTENSION_MANAGE_URL = `chrome-extension://${EXTENSION_ID}/manage.html`;

const SUPPORTED_CHANNELS = new Set([
  "chrome",
  "chrome-beta",
  "chrome-dev",
  "chrome-canary",
  "msedge",
  "msedge-beta",
  "msedge-dev",
  "msedge-canary",
]);

const TOKEN_FILE = path.join(os.homedir(), ".playwright", "extension-token");
const PREFS_FILE = path.join(os.homedir(), ".playwright", "pw-browser.json");
const SESSION_MAP_DIR = path.join(os.homedir(), ".playwright", "agy-sessions");
const GLOBAL_CLI_CONFIG = path.join(os.homedir(), ".playwright", "cli.config.json");
const MCP_CONFIG_CANDIDATES = [
  path.join(os.homedir(), ".gemini", "config", "mcp_config.json"),
  path.join(os.homedir(), ".gemini", "antigravity", "mcp_config.json"),
];

const MAX_TOPIC_DISPLAY_WIDTH = 20;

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

export function getPluginMeta() {
  return readJsonSafe(path.join(PLUGIN_ROOT, "plugin.json")) ?? { name: "agy-playwright-browser", version: "0.0.0" };
}

function isExecutableFile(p) {
  try {
    return fs.existsSync(p) && fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

export function getBrowserPaths(platform = process.platform, home = os.homedir(), env = process.env) {
  const localAppData = env.LOCALAPPDATA || path.join(home, "AppData", "Local");
  const programFiles = env.ProgramFiles || "C:\\Program Files";
  const programFilesX86 = env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  const configHome = env.CHROME_CONFIG_HOME || env.XDG_CONFIG_HOME || path.join(home, ".config");

  if (platform === "darwin") {
    return {
      chrome: {
        label: "Google Chrome",
        userDataDir: path.join(home, "Library", "Application Support", "Google", "Chrome"),
        executables: ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"],
        macAppName: "Google Chrome",
      },
      msedge: {
        label: "Microsoft Edge",
        userDataDir: path.join(home, "Library", "Application Support", "Microsoft Edge"),
        executables: ["/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"],
        macAppName: "Microsoft Edge",
      },
    };
  }
  if (platform === "win32") {
    return {
      chrome: {
        label: "Google Chrome",
        userDataDir: path.join(localAppData, "Google", "Chrome", "User Data"),
        executables: [
          path.join(programFiles, "Google", "Chrome", "Application", "chrome.exe"),
          path.join(programFilesX86, "Google", "Chrome", "Application", "chrome.exe"),
          path.join(localAppData, "Google", "Chrome", "Application", "chrome.exe"),
        ],
      },
      msedge: {
        label: "Microsoft Edge",
        userDataDir: path.join(localAppData, "Microsoft", "Edge", "User Data"),
        executables: [
          path.join(programFilesX86, "Microsoft", "Edge", "Application", "msedge.exe"),
          path.join(programFiles, "Microsoft", "Edge", "Application", "msedge.exe"),
          path.join(localAppData, "Microsoft", "Edge", "Application", "msedge.exe"),
        ],
      },
    };
  }
  return {
    chrome: {
      label: "Google Chrome",
      userDataDir: path.join(configHome, "google-chrome"),
      executables: ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium"],
    },
    msedge: {
      label: "Microsoft Edge",
      userDataDir: path.join(configHome, "microsoft-edge"),
      executables: ["/usr/bin/microsoft-edge", "/usr/bin/microsoft-edge-stable"],
    },
  };
}

function detectExtensionInUserDataDir(userDataDir) {
  if (!userDataDir || !fs.existsSync(userDataDir)) {
    return { installed: false, profile: null, version: null };
  }
  let entries = [];
  try {
    entries = fs.readdirSync(userDataDir);
  } catch {
    return { installed: false, profile: null, version: null };
  }

  const localState = readJsonSafe(path.join(userDataDir, "Local State"));
  const lastUsed = typeof localState?.profile?.last_used === "string" ? localState.profile.last_used : null;
  const profiles = entries.filter((e) => e === "Default" || /^Profile \d+$/.test(e));
  const ordered =
    lastUsed && profiles.includes(lastUsed)
      ? [lastUsed, ...profiles.filter((p) => p !== lastUsed)]
      : profiles;

  for (const profile of ordered) {
    const extDir = path.join(userDataDir, profile, "Extensions", EXTENSION_ID);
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
  return { installed: false, profile: null, version: null };
}

export function detectBrowsers() {
  const defs = getBrowserPaths();
  const results = {};
  for (const [channel, info] of Object.entries(defs)) {
    const executable = info.executables.find((p) => fs.existsSync(p)) || null;
    const hasProfileDir = fs.existsSync(info.userDataDir);
    const ext = detectExtensionInUserDataDir(info.userDataDir);
    results[channel] = {
      channel,
      label: info.label,
      browserInstalled: Boolean(executable || hasProfileDir),
      executable,
      userDataDir: info.userDataDir,
      extensionInstalled: ext.installed,
      extensionVersion: ext.version,
      extensionProfile: ext.profile,
      macAppName: info.macAppName || null,
    };
  }
  return results;
}

export function loadSavedBrowserChannel(prefsPath = PREFS_FILE) {
  const prefs = readJsonSafe(prefsPath);
  const b = prefs?.browser;
  return typeof b === "string" && SUPPORTED_CHANNELS.has(b) ? b : undefined;
}

export function saveBrowserChannel(channel, prefsPath = PREFS_FILE) {
  if (!SUPPORTED_CHANNELS.has(channel)) {
    throw new Error(
      `Unsupported browser channel "${channel}". Supported channels: ${[...SUPPORTED_CHANNELS].join(", ")}`
    );
  }
  fs.mkdirSync(path.dirname(prefsPath), { recursive: true });
  const existing = readJsonSafe(prefsPath) ?? {};
  fs.writeFileSync(prefsPath, JSON.stringify({ ...existing, browser: channel }, null, 2) + "\n", "utf8");
}

export function resolveDefaultBrowser(env = process.env, prefsPath = PREFS_FILE, detected = null) {
  const fromEnv = env.PW_BROWSER_CHANNEL || env.PLAYWRIGHT_MCP_BROWSER;
  if (fromEnv && SUPPORTED_CHANNELS.has(fromEnv)) {
    return fromEnv;
  }
  const saved = loadSavedBrowserChannel(prefsPath);
  if (saved) {
    return saved;
  }
  const browsers = detected ?? detectBrowsers();
  if (browsers.chrome?.extensionInstalled) return "chrome";
  if (browsers.msedge?.extensionInstalled) return "msedge";
  if (browsers.chrome?.browserInstalled) return "chrome";
  if (browsers.msedge?.browserInstalled) return "msedge";
  return "chrome";
}

export function compareSemver(a, b) {
  if (!a || !b) return 0;
  const pa = String(a).replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export function normalizeExtensionToken(raw) {
  if (typeof raw !== "string") return "";
  let s = raw.trim();
  if (!s) return "";
  s = s.replace(/^(?:export\s+|set\s+|\$env:)/i, "").trim();
  s = s.replace(/^PLAYWRIGHT_MCP_EXTENSION_TOKEN\s*=\s*/i, "").trim();
  if (
    (s.startsWith("\"") && s.endsWith("\"") && s.length >= 2) ||
    (s.startsWith("'") && s.endsWith("'") && s.length >= 2)
  ) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

export function unwrapWindowsPlaywrightCli(
  binPath,
  { platform = process.platform, nodeExecPath = process.execPath, existsSync = fs.existsSync } = {}
) {
  if (platform === "win32" && /\.(cmd|bat)$/i.test(binPath)) {
    const dir = path.dirname(binPath);
    const candidates = [
      path.join(dir, "node_modules", "@playwright", "cli", "playwright-cli.js"),
      path.join(dir, "..", "@playwright", "cli", "playwright-cli.js"),
    ];
    for (const jsEntry of candidates) {
      if (existsSync(jsEntry)) {
        return { cmd: nodeExecPath, prefixArgs: [jsEntry] };
      }
    }
  }
  return { cmd: binPath, prefixArgs: [] };
}

export function resolvePlaywrightCli() {
  if (process.env.PLAYWRIGHT_CLI_BIN && isExecutableFile(process.env.PLAYWRIGHT_CLI_BIN)) {
    return { ...unwrapWindowsPlaywrightCli(process.env.PLAYWRIGHT_CLI_BIN), source: "env" };
  }

  const binName = process.platform === "win32" ? "playwright-cli.cmd" : "playwright-cli";
  const locator = process.platform === "win32" ? "where" : "which";
  const which = spawnSync(locator, [binName], { encoding: "utf8" });
  if (which.status === 0 && which.stdout.trim()) {
    const first = which.stdout.trim().split(/\r?\n/)[0].trim();
    if (first) {
      return { ...unwrapWindowsPlaywrightCli(first), source: "PATH" };
    }
  }

  const localJs = path.join(PLUGIN_ROOT, "node_modules", "@playwright", "cli", "playwright-cli.js");
  if (isExecutableFile(localJs)) {
    return { cmd: process.execPath, prefixArgs: [localJs], source: "plugin-local" };
  }

  const localBin = path.join(PLUGIN_ROOT, "node_modules", ".bin", binName);
  if (isExecutableFile(localBin)) {
    return { ...unwrapWindowsPlaywrightCli(localBin), source: "plugin-local" };
  }

  const extraCandidates = [
    path.join(os.homedir(), ".local", "share", "fnm", "aliases", "default", "bin", binName),
    path.join(os.homedir(), ".volta", "bin", binName),
    path.join("/opt/homebrew/bin", binName),
    path.join("/usr/local/bin", binName),
  ];
  for (const candidate of extraCandidates) {
    if (isExecutableFile(candidate)) {
      return { ...unwrapWindowsPlaywrightCli(candidate), source: "common-bin" };
    }
  }

  const tracked = getTrackedVersions()["@playwright/cli"] || "latest";
  if (process.platform === "win32") {
    const npxCliJs = path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npx-cli.js");
    if (isExecutableFile(npxCliJs)) {
      return {
        cmd: process.execPath,
        prefixArgs: [npxCliJs, "-y", `@playwright/cli@${tracked}`],
        source: `npx(@playwright/cli@${tracked})`,
      };
    }
  }
  const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
  return {
    cmd: npxCmd,
    prefixArgs: ["-y", `@playwright/cli@${tracked}`],
    source: `npx(@playwright/cli@${tracked})`,
  };
}

export function loadExtensionToken() {
  const envToken = normalizeExtensionToken(process.env.PLAYWRIGHT_MCP_EXTENSION_TOKEN);
  if (envToken) {
    return { token: envToken, source: "env" };
  }
  for (const cfgPath of MCP_CONFIG_CANDIDATES) {
    const cfg = readJsonSafe(cfgPath);
    const token = normalizeExtensionToken(cfg?.mcpServers?.playwright?.env?.PLAYWRIGHT_MCP_EXTENSION_TOKEN);
    if (token) {
      return { token, source: cfgPath };
    }
  }
  try {
    const raw = normalizeExtensionToken(fs.readFileSync(TOKEN_FILE, "utf8"));
    if (raw) {
      return { token: raw, source: TOKEN_FILE };
    }
  } catch {
    // No saved token file
  }
  return { token: undefined, source: null };
}

function charDisplayWidth(ch) {
  const cp = ch.codePointAt(0) ?? 0;
  return cp > 0x7f ? 2 : 1;
}

function truncateByDisplayWidth(str, maxWidth = MAX_TOPIC_DISPLAY_WIDTH) {
  let width = 0;
  let out = "";
  for (const ch of str) {
    const w = charDisplayWidth(ch);
    if (width + w > maxWidth) break;
    out += ch;
    width += w;
  }
  return out.trim();
}

export function sanitizeSessionName(raw, maxWidth = MAX_TOPIC_DISPLAY_WIDTH) {
  // Strip filesystem-forbidden characters and control chars while preserving Chinese, Unicode, emoji, and spaces.
  const cleaned = String(raw || "")
    .replace(/[\x00-\x1f\x7f/\\:*?"<>|｜]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.-]+|[.-]+$/g, "")
    .trim();
  if (!cleaned) return "";
  return truncateByDisplayWidth(cleaned, maxWidth);
}

export function deriveTopicFromUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./i, "");
    const parts = host.split(".").filter(Boolean);
    const label = parts.length >= 2 ? parts.slice(0, 2).join(".") : host;
    return sanitizeSessionName(label, 18);
  } catch {
    return "";
  }
}

export async function fetchConversationTitle(env = process.env, timeoutMs = 600) {
  const addr = env.ANTIGRAVITY_LS_ADDRESS;
  const cid = env.ANTIGRAVITY_CONVERSATION_ID;
  const csrf = env.ANTIGRAVITY_CSRF_TOKEN || "";
  if (!addr || !cid) return "";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`http://${addr}/product.v1.ConversationService/GetConversation`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Connect-Protocol-Version": "1",
        "x-antigravity-csrf-token": csrf,
      },
      body: JSON.stringify({ conversationId: cid }),
      signal: controller.signal,
    });
    if (!res.ok) return "";
    const data = await res.json();
    const title = data?.annotations?.title || data?.conversation?.annotations?.title || "";
    return typeof title === "string" ? sanitizeSessionName(title) : "";
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

function convSessionMapPath(cid, mapDir = SESSION_MAP_DIR) {
  const safeId = String(cid || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 16);
  return safeId ? path.join(mapDir, `${safeId}.json`) : null;
}

export function loadConversationSession(cid, mapDir = SESSION_MAP_DIR) {
  const p = convSessionMapPath(cid, mapDir);
  if (!p) return null;
  const data = readJsonSafe(p);
  return typeof data?.sessionName === "string" && data.sessionName.trim() ? data.sessionName.trim() : null;
}

export function saveConversationSession(cid, sessionName, mapDir = SESSION_MAP_DIR) {
  const p = convSessionMapPath(cid, mapDir);
  if (!p || !sessionName) return;
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify({ conversationId: cid, sessionName, updatedAt: new Date().toISOString() }, null, 2) + "\n", "utf8");
}

export function clearConversationSession(cid, mapDir = SESSION_MAP_DIR) {
  const p = convSessionMapPath(cid, mapDir);
  if (!p) return;
  try {
    fs.rmSync(p, { force: true });
  } catch {
    // Ignore cleanup errors
  }
}

export function defaultSessionName(env = process.env) {
  if (env.PW_BROWSER_SESSION) {
    return sanitizeSessionName(env.PW_BROWSER_SESSION) || "agy-default";
  }
  if (env.PLAYWRIGHT_CLI_SESSION) {
    return sanitizeSessionName(env.PLAYWRIGHT_CLI_SESSION) || "agy-default";
  }
  if (env.ANTIGRAVITY_CONVERSATION_ID) {
    return "agy-" + env.ANTIGRAVITY_CONVERSATION_ID.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8);
  }
  return "agy-default";
}

export function parseWrapperArgs(argv, env = process.env, defaultBrowser = null) {
  let explicitSession;
  let title;
  let color;
  let foreground = false;
  let noTabGroup = false;
  let browser;
  const rest = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--foreground") {
      foreground = true;
    } else if (arg === "--no-tab-group") {
      noTabGroup = true;
    } else if (arg === "-s" || arg === "--session") {
      explicitSession = argv[++i];
    } else if (arg.startsWith("-s=")) {
      explicitSession = arg.slice(3);
    } else if (arg.startsWith("--session=")) {
      explicitSession = arg.slice("--session=".length);
    } else if (arg === "--title" || arg === "--topic") {
      title = argv[++i];
    } else if (arg.startsWith("--title=")) {
      title = arg.slice("--title=".length);
    } else if (arg.startsWith("--topic=")) {
      title = arg.slice("--topic=".length);
    } else if (arg === "--color" || arg === "--session-color") {
      color = argv[++i];
    } else if (arg.startsWith("--color=")) {
      color = arg.slice("--color=".length);
    } else if (arg.startsWith("--session-color=")) {
      color = arg.slice("--session-color=".length);
    } else if (arg === "--browser") {
      browser = argv[++i];
    } else if (arg.startsWith("--browser=")) {
      browser = arg.slice("--browser=".length);
    } else {
      rest.push(arg);
    }
  }

  const sanitizedExplicit = explicitSession ? sanitizeSessionName(explicitSession) : undefined;
  const sanitizedTitle = title ? sanitizeSessionName(title) : undefined;

  return {
    explicitSession: sanitizedExplicit,
    title: sanitizedTitle,
    session: sanitizedExplicit || sanitizedTitle || defaultSessionName(env),
    color,
    foreground,
    noTabGroup,
    browser: browser || defaultBrowser || resolveDefaultBrowser(env),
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

function resolveRelativeFileArgs(cmd, cmdArgs, callerCwd) {
  const out = [];
  for (let i = 0; i < cmdArgs.length; i++) {
    const arg = cmdArgs[i];
    if (arg === "--filename" && cmdArgs[i + 1]) {
      out.push(arg, path.resolve(callerCwd, cmdArgs[++i]));
    } else if (arg.startsWith("--filename=")) {
      out.push(`--filename=${path.resolve(callerCwd, arg.slice("--filename=".length))}`);
    } else if (
      (cmd === "upload" || cmd === "state-save" || cmd === "state-load") &&
      !arg.startsWith("-")
    ) {
      out.push(path.resolve(callerCwd, arg));
    } else {
      out.push(arg);
    }
  }
  return out;
}

function runCli(cli, args, env, capture = false) {
  fs.mkdirSync(path.join(os.homedir(), ".playwright"), { recursive: true });
  const fullArgs = [...cli.prefixArgs, ...args];
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(cli.cmd)) {
    return spawnSync("cmd.exe", ["/d", "/s", "/c", `"${cli.cmd}"`, ...fullArgs], {
      cwd: os.homedir(),
      env,
      encoding: "utf8",
      windowsVerbatimArguments: false,
      stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
    });
  }
  return spawnSync(cli.cmd, fullArgs, {
    cwd: os.homedir(),
    env,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
  });
}

export function extractOpenSessionNamesFromJson(parsed) {
  const openNames = new Set();
  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.browsers)
      ? parsed.browsers
      : Array.isArray(parsed?.sessions)
        ? parsed.sessions
        : null;
  if (!list) return null;
  for (const item of list) {
    if (item?.name && (item.status === "open" || item.open === true || item.running === true)) {
      openNames.add(item.name);
    }
  }
  return openNames;
}

function listOpenSessionNames(cli, env) {
  const openNames = new Set();
  const res = runCli(cli, ["list", "--json"], env, true);
  if (res.status === 0 && res.stdout) {
    try {
      const parsed = JSON.parse(res.stdout);
      const extracted = extractOpenSessionNamesFromJson(parsed);
      if (extracted !== null) {
        return extracted;
      }
    } catch {
      // Fallback to text parsing below
    }
  }
  const textRes = runCli(cli, ["list"], env, true);
  if (textRes.status !== 0) return openNames;
  const lines = (textRes.stdout || "").split(/\r?\n/);
  let current = null;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("- ") && trimmed.endsWith(":")) {
      current = trimmed.slice(2, -1);
      continue;
    }
    if (current && /status:\s*open\b/i.test(trimmed)) {
      openNames.add(current);
    }
  }
  return openNames;
}

function isSessionOpen(cli, session, env) {
  return listOpenSessionNames(cli, env).has(session);
}

export async function resolveSmartSessionName(opts, cli, env, cmd, cmdArgs, options = {}) {
  const cid = env.ANTIGRAVITY_CONVERSATION_ID || "";
  const mapDir = options.mapDir || SESSION_MAP_DIR;
  const fetchTitleFn = options.fetchTitle || fetchConversationTitle;
  const getOpenSessionsFn = options.getOpenSessions || (() => listOpenSessionNames(cli, env));

  // 1. Explicit -s / --session always wins
  if (opts.explicitSession) {
    return opts.explicitSession;
  }

  // 2. Explicit env override
  if (env.PW_BROWSER_SESSION) {
    return sanitizeSessionName(env.PW_BROWSER_SESSION) || "agy-default";
  }
  if (env.PLAYWRIGHT_CLI_SESSION) {
    return sanitizeSessionName(env.PLAYWRIGHT_CLI_SESSION) || "agy-default";
  }

  const openSessions = getOpenSessionsFn();

  // 3. Sticky binding for current conversation if still open (unless user explicitly passed a new --title for attach)
  if (cid) {
    const bound = loadConversationSession(cid, mapDir);
    if (bound && openSessions.has(bound)) {
      return bound;
    }
    // Also support legacy agy-<id8> session if already open in this conversation
    const legacy = "agy-" + cid.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8);
    if (openSessions.has(legacy)) {
      return legacy;
    }
    // For close/detach, if there's a remembered name even if already stopped, return it
    if (bound && (cmd === "close" || cmd === "cleanup" || cmd === "detach")) {
      return bound;
    }
  }

  // 4. Derive human-readable topic label: explicit --title > Antigravity conversation title > URL host > fallback
  let candidate = opts.title || "";
  if (!candidate && cid) {
    candidate = await fetchTitleFn(env);
  }
  if (!candidate && (cmd === "goto" || cmd === "open") && cmdArgs[0] && !cmdArgs[0].startsWith("-")) {
    candidate = deriveTopicFromUrl(cmdArgs[0]);
  }
  if (!candidate) {
    candidate = defaultSessionName(env);
  }

  // 5. Avoid colliding with another conversation's open session that happens to share the same title
  if (cid && openSessions.has(candidate)) {
    const shortId = cid.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4);
    const base = truncateByDisplayWidth(candidate, Math.max(8, MAX_TOPIC_DISPLAY_WIDTH - 5));
    candidate = `${base}-${shortId}`;
  }

  if (cid && cmd !== "close" && cmd !== "cleanup" && cmd !== "detach" && cmd !== "session-name") {
    saveConversationSession(cid, candidate, mapDir);
  }

  return candidate;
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
    if (process.platform === "win32") {
      console.error(
        "\n[Windows tip] If the browser connect tab did not open or timed out:\n" +
          "  1) Ensure Playwright Extension is enabled and updated to the latest version in Chrome/Edge.\n" +
          "  2) If invoked from an isolated Windows desktop sandbox (e.g. Antigravity exebox), Chrome cannot receive single-instance URL handoffs across desktops — run `pw-browser.cmd` in a standard Windows terminal or disable terminal desktop isolation in client settings."
      );
    }
    process.exit(res.status || 1);
  }
  return false;
}

export function openUrlInBrowser(url, browserChannel) {
  const baseChannel = browserChannel.startsWith("msedge") ? "msedge" : "chrome";
  const browsers = detectBrowsers();
  const info = browsers[baseChannel];

  const launchArgs = [];
  if (info?.extensionProfile && url.startsWith("chrome-extension://")) {
    launchArgs.push(`--profile-directory=${info.extensionProfile}`);
  }
  launchArgs.push(url);

  if (info?.executable && fs.existsSync(info.executable)) {
    const child = spawn(info.executable, launchArgs, {
      detached: true,
      stdio: "ignore",
      windowsHide: false,
    });
    child.unref();
    return true;
  }

  if (process.platform === "darwin") {
    const appArgs = info?.macAppName ? ["-a", info.macAppName, url] : [url];
    spawn("open", appArgs, { detached: true, stdio: "ignore" }).unref();
    return true;
  }
  if (process.platform === "win32") {
    spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
    return true;
  }
  spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
  return true;
}

export function collectDoctorReport(cli, env, activeBrowser, resolvedSessionName = null) {
  const meta = getPluginMeta();
  const tracked = getTrackedVersions();
  const tokenInfo = loadExtensionToken();
  const browsers = detectBrowsers();
  const cliCfg = readJsonSafe(GLOBAL_CLI_CONFIG);
  const baseChannel = activeBrowser.startsWith("msedge") ? "msedge" : "chrome";
  const activeInfo = browsers[baseChannel] || browsers.chrome;

  const verRes = runCli(cli, ["--version"], env, true);
  const installedCliVer = verRes.status === 0 ? (verRes.stdout || "").trim() : null;

  const listRes = runCli(cli, ["list"], env, true);
  const activeSessionsRaw = listRes.status === 0 ? (listRes.stdout || "").trim() : "";

  const trackedExtVer = tracked["playwright-extension"] || null;
  const extensionOutdated = Boolean(
    activeInfo?.extensionInstalled &&
      activeInfo.extensionVersion &&
      activeInfo.extensionVersion !== "unknown" &&
      trackedExtVer &&
      compareSemver(activeInfo.extensionVersion, trackedExtVer) < 0
  );

  const nextSteps = [];
  if (!activeInfo?.extensionInstalled) {
    nextSteps.push({
      step: "install-extension",
      message: `Install Playwright Extension in ${activeInfo?.label || activeBrowser} from ${EXTENSION_STORE_URL}`,
      command: `pw-browser --browser ${activeBrowser} open-extension-store`,
    });
  } else if (extensionOutdated) {
    nextSteps.push({
      step: "upgrade-extension",
      message: `Update Playwright Extension in ${activeInfo.label} from v${activeInfo.extensionVersion} to v${trackedExtVer} (open chrome://extensions -> Developer mode -> Update)`,
      command: `pw-browser --browser ${activeBrowser} open-extension-store`,
    });
  }
  if (!tokenInfo.token) {
    nextSteps.push({
      step: "set-token",
      message: `Copy Auth Token from Playwright Extension Manage clients page (${EXTENSION_MANAGE_URL}) and run: pw-browser set-token "<TOKEN>"`,
      command: `pw-browser --browser ${activeBrowser} open-token-page`,
    });
  }
  if (cliCfg?.background !== true) {
    nextSteps.push({
      step: "persist-background-config",
      message: "Run setup to persist background mode in ~/.playwright/cli.config.json",
      command: `node ${path.join(PLUGIN_ROOT, "scripts", "setup.mjs")}`,
    });
  }

  return {
    plugin: { name: meta.name, version: meta.version },
    platform: process.platform,
    node: process.version,
    activeBrowser,
    playwrightCli: {
      installed: Boolean(installedCliVer),
      version: installedCliVer,
      source: cli.source,
      tracked: tracked["@playwright/cli"] || null,
    },
    browsers: {
      chrome: {
        installed: browsers.chrome.browserInstalled,
        extensionInstalled: browsers.chrome.extensionInstalled,
        extensionVersion: browsers.chrome.extensionVersion,
        extensionProfile: browsers.chrome.extensionProfile,
      },
      msedge: {
        installed: browsers.msedge.browserInstalled,
        extensionInstalled: browsers.msedge.extensionInstalled,
        extensionVersion: browsers.msedge.extensionVersion,
        extensionProfile: browsers.msedge.extensionProfile,
      },
    },
    trackedExtensionVersion: trackedExtVer,
    extensionOutdated,
    extensionStoreUrl: EXTENSION_STORE_URL,
    extensionManageUrl: EXTENSION_MANAGE_URL,
    token: {
      configured: Boolean(tokenInfo.token),
      source: tokenInfo.source,
    },
    backgroundConfig: {
      persisted: cliCfg?.background === true,
      path: GLOBAL_CLI_CONFIG,
    },
    defaultSessionName: resolvedSessionName || defaultSessionName(),
    ready: Boolean(installedCliVer && activeInfo?.extensionInstalled && tokenInfo.token),
    nextSteps,
    activeSessionsRaw,
  };
}

function runDoctor(cli, env, activeBrowser, asJson, resolvedSessionName) {
  const report = collectDoctorReport(cli, env, activeBrowser, resolvedSessionName);
  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log(`agy-playwright-browser v${report.plugin.version} — Environment Doctor`);
  console.log("=".repeat(58));
  console.log(`Node.js:                ${report.node}`);
  console.log(`Default Browser:        ${report.activeBrowser} (Chrome & Edge natively supported)`);
  console.log(
    `playwright-cli:         ${report.playwrightCli.version || "unavailable"} (source: ${report.playwrightCli.source}, tracked: ${report.playwrightCli.tracked || "unknown"})`
  );
  for (const [ch, label] of [
    ["chrome", "Chrome Extension"],
    ["msedge", "Edge Extension  "],
  ]) {
    const b = report.browsers[ch];
    const status = b.extensionInstalled
      ? `OK v${b.extensionVersion} in "${b.extensionProfile}" (tracked: ${report.trackedExtensionVersion || "unknown"})`
      : b.installed
        ? `NOT INSTALLED (browser found; run: pw-browser --browser ${ch} open-extension-store)`
        : "browser not detected";
    console.log(`${label}:       ${status}`);
  }
  console.log(
    `Extension Auth Token:   ${
      report.token.configured
        ? `OK (loaded from ${report.token.source}, hidden)`
        : `NOT SET — run: pw-browser open-token-page && pw-browser set-token "<TOKEN>"`
    }`
  );
  console.log(
    `Background Config:      ${
      report.backgroundConfig.persisted
        ? `OK (${report.backgroundConfig.path} background=true)`
        : `RUNTIME-ONLY (run: pw-browser setup)`
    }`
  );
  console.log(`Resolved Tab Group:     ${report.defaultSessionName}`);
  console.log(`Status:                 ${report.ready ? "READY" : "NEEDS SETUP (run: pw-browser init)"}`);

  if (report.nextSteps.length > 0) {
    console.log("\nNext steps:");
    for (const s of report.nextSteps) {
      console.log(`  - ${s.message}`);
    }
  }

  console.log("\nActive Sessions:\n" + (report.activeSessionsRaw || "(no browsers)"));
}

function runSetToken(rawToken) {
  const token = normalizeExtensionToken(rawToken);
  if (!token) {
    console.error("Usage: pw-browser set-token <PLAYWRIGHT_EXTENSION_TOKEN>");
    console.error(`Run "pw-browser open-token-page" to open ${EXTENSION_MANAGE_URL} and copy your token.`);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true });
  fs.writeFileSync(TOKEN_FILE, token + "\n", { mode: 0o600 });
  if (process.platform !== "win32") {
    fs.chmodSync(TOKEN_FILE, 0o600);
  }
  console.log(`Saved extension token to ${TOKEN_FILE} (mode 0600).`);
}

function printHelp() {
  const meta = getPluginMeta();
  console.log(`pw-browser (agy-playwright-browser v${meta.version})
Multi-session concurrent, background-silent Chrome / Edge control for Antigravity.

Defaults:
  - Tab group name: auto-derived from --title, Antigravity conversation title, or target URL
  - Mode:           silent background (PLAYWRIGHT_MCP_BACKGROUND=true)
  - Auth:           auto-loads PLAYWRIGHT_MCP_EXTENSION_TOKEN (no popup)
  - Browsers:       Google Chrome & Microsoft Edge natively supported

Common commands:
  pw-browser init                    Interactive onboarding wizard (browser, extension, token)
  pw-browser doctor [--json]         Check Chrome/Edge extension, token, CLI & config status
  pw-browser set-browser <ch>        Save default browser channel (chrome|msedge)
  pw-browser set-token <token>       Save Playwright Extension token (~/.playwright/extension-token)
  pw-browser open-extension-store    Open Chrome Web Store Playwright Extension install page
  pw-browser open-token-page         Open Playwright Extension Manage clients page to copy token
  pw-browser upgrade                 Update plugin & @playwright/cli to latest

Browser automation:
  pw-browser [--title "主题"] goto <url>  Auto-attach isolated session with topic tab group & navigate
  pw-browser snapshot                     Capture accessibility snapshot with element refs
  pw-browser click <ref>                  Click element ref
  pw-browser fill <ref> <text>            Fill input field
  pw-browser requests [--static]          List captured network requests
  pw-browser request <index>              Inspect full request/response summary
  pw-browser request-body <index>         Print request payload
  pw-browser response-body <index>        Print response body
  pw-browser console [level]              Print console messages
  pw-browser eval "<fn>"                  Evaluate JS in current page
  pw-browser screenshot [target]          Save screenshot
  pw-browser tab-list / tab-new           Manage tabs inside current session
  pw-browser close                        Close this session's tabs and detach cleanly
  pw-browser detach                       Detach while keeping tabs open
  pw-browser list                         List all active sessions
  pw-browser session-name                 Print resolved tab group / session name

Wrapper flags:
  --title, --topic <text>            Human-readable tab group title (e.g. "点餐菜单核对")
  -s, --session <name>               Explicit session name override
  --color <color>                    Tab group color (blue|red|yellow|green|pink|purple|cyan|orange)
  --foreground                       Allow activating controlled tab & focusing browser window
  --no-tab-group                     Do not group controlled tabs
  --browser <chrome|msedge>          Override target Chromium channel`);
}

export async function main(argv = process.argv.slice(2)) {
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

  if (cmd === "set-token") {
    runSetToken(cmdArgs[0]);
    return;
  }

  if (cmd === "set-browser") {
    const channel = cmdArgs[0];
    if (!channel) {
      console.error("Usage: pw-browser set-browser <chrome|msedge>");
      process.exit(1);
    }
    try {
      saveBrowserChannel(channel);
      console.log(`Saved default browser channel "${channel}" to ${PREFS_FILE}.`);
    } catch (err) {
      console.error(err.message);
      process.exit(1);
    }
    return;
  }

  if (cmd === "open-extension-store") {
    openUrlInBrowser(EXTENSION_STORE_URL, opts.browser);
    console.log(`Opened Playwright Extension store page in ${opts.browser}: ${EXTENSION_STORE_URL}`);
    return;
  }

  if (cmd === "open-token-page") {
    openUrlInBrowser(EXTENSION_MANAGE_URL, opts.browser);
    console.log(`Opened Playwright Extension Manage clients page in ${opts.browser}: ${EXTENSION_MANAGE_URL}`);
    console.log('Copy the Auth Token shown on the page, then run: pw-browser set-token "<TOKEN>"');
    return;
  }

  if (cmd === "init") {
    const initScript = path.join(PLUGIN_ROOT, "scripts", "init.mjs");
    const res = spawnSync(process.execPath, [initScript, ...cmdArgs], { stdio: "inherit" });
    process.exit(res.status || 0);
  }

  if (cmd === "upgrade" || cmd === "setup") {
    const setupScript = path.join(PLUGIN_ROOT, "scripts", "setup.mjs");
    const setupArgs = cmd === "upgrade" ? ["--upgrade", ...cmdArgs] : cmdArgs;
    const res = spawnSync(process.execPath, [setupScript, ...setupArgs], { stdio: "inherit" });
    process.exit(res.status || 0);
  }

  const cli = resolvePlaywrightCli();
  const env = buildEnv(opts.foreground);

  if (cmd === "session-name") {
    const resolved = await resolveSmartSessionName(opts, cli, env, cmd, cmdArgs);
    console.log(resolved);
    return;
  }

  if (cmd === "doctor") {
    const resolved = await resolveSmartSessionName(opts, cli, env, "session-name", []);
    runDoctor(cli, env, opts.browser, cmdArgs.includes("--json"), resolved);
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

  opts.session = await resolveSmartSessionName(opts, cli, env, cmd, cmdArgs);

  if (cmd === "attach") {
    const alreadyOpen = ensureAttached(cli, opts, env);
    if (alreadyOpen) {
      console.log(`Session "${opts.session}" is already attached.`);
    }
    return;
  }

  if (cmd === "close" || cmd === "cleanup") {
    const wasOpen = isSessionOpen(cli, opts.session, env);
    if (env.ANTIGRAVITY_CONVERSATION_ID && !opts.explicitSession) {
      clearConversationSession(env.ANTIGRAVITY_CONVERSATION_ID);
    }
    if (!wasOpen) {
      console.log(`Session "${opts.session}" is not running.`);
      return;
    }
    const res = runCli(cli, [`-s=${opts.session}`, "detach", "--close-tabs"], env, false);
    process.exit(res.status || 0);
  }

  if (cmd === "detach") {
    const wasOpen = isSessionOpen(cli, opts.session, env);
    if (env.ANTIGRAVITY_CONVERSATION_ID && !opts.explicitSession) {
      clearConversationSession(env.ANTIGRAVITY_CONVERSATION_ID);
    }
    if (!wasOpen) {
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

  const callerCwd = process.cwd();
  const resolvedArgs = resolveRelativeFileArgs(cmd, cmdArgs, callerCwd);

  ensureAttached(cli, opts, env);
  const res = runCli(cli, [`-s=${opts.session}`, cmd, ...resolvedArgs], env, false);
  process.exit(res.status || 0);
}

const isEntry =
  process.argv[1] &&
  path.resolve(fs.realpathSync(process.argv[1])) === path.resolve(fs.realpathSync(__filename));
if (isEntry) {
  main().catch((err) => {
    console.error(err?.message || err);
    process.exit(1);
  });
}

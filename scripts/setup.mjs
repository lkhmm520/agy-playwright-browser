#!/usr/bin/env node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const isUpgrade = args.has("--upgrade");
const skipGlobalInstall = args.has("--skip-npm");
const skipLink = args.has("--skip-link");
const quietDoctor = args.has("--quiet-doctor");

function readJsonSafe(p) {
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return null;
  }
}

function run(cmd, cmdArgs, opts = {}) {
  console.log(`> ${cmd} ${cmdArgs.join(" ")}`);
  return spawnSync(cmd, cmdArgs, { stdio: "inherit", ...opts });
}

function runNpm(npmArgs, opts = {}) {
  if (process.platform === "win32") {
    const npmCliJs = path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
    if (fs.existsSync(npmCliJs)) {
      console.log(`> npm ${npmArgs.join(" ")}`);
      return spawnSync(process.execPath, [npmCliJs, ...npmArgs], { stdio: "inherit", ...opts });
    }
    return run("npm.cmd", npmArgs, { shell: true, ...opts });
  }
  return run("npm", npmArgs, opts);
}

function updateGitPluginIfApplicable() {
  if (!isUpgrade) return;
  if (!fs.existsSync(path.join(PLUGIN_ROOT, ".git"))) return;
  console.log("\n[1/4] Updating plugin repository via git pull --ff-only...");
  const res = run("git", ["-C", PLUGIN_ROOT, "pull", "--ff-only"]);
  if (res.status !== 0) {
    console.warn("Warning: git pull --ff-only did not succeed (local edits or non-tracking branch). Continuing...");
  }
}

function installPlaywrightCli() {
  if (skipGlobalInstall) return;
  const upstream = readJsonSafe(path.join(PLUGIN_ROOT, "upstream-versions.json"));
  const targetVer = isUpgrade ? "latest" : (upstream?.tracked?.["@playwright/cli"] || "latest");
  console.log(`\n[2/4] Installing @playwright/cli@${targetVer} globally...`);
  const res = runNpm(["install", "-g", `@playwright/cli@${targetVer}`]);
  if (res.status !== 0) {
    console.warn("Warning: global npm install failed. Falling back to local plugin node_modules install...");
    const localRes = runNpm(["install", "--omit=dev"], { cwd: PLUGIN_ROOT });
    if (localRes.status !== 0) {
      console.error("Error: unable to install @playwright/cli.");
      process.exit(1);
    }
  }
}

function ensureGlobalCliConfig() {
  console.log("\n[3/4] Ensuring ~/.playwright/cli.config.json enables background mode...");
  const configPath = path.join(os.homedir(), ".playwright", "cli.config.json");
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  const existing = readJsonSafe(configPath) ?? {};
  const merged = {
    ...existing,
    background: true,
    timeouts: {
      idle: 1800000,
      ...(existing.timeouts ?? {}),
    },
  };
  fs.writeFileSync(configPath, JSON.stringify(merged, null, 2) + "\n", "utf8");
  console.log(`Updated ${configPath}`);
}

function linkBinary() {
  if (skipLink) return;
  const sourceBin = path.join(PLUGIN_ROOT, "bin", "pw-browser.mjs");
  if (process.platform !== "win32") {
    fs.chmodSync(sourceBin, 0o755);
    const localBinDir = path.join(os.homedir(), ".local", "bin");
    fs.mkdirSync(localBinDir, { recursive: true });
    const targetLink = path.join(localBinDir, "pw-browser");
    try {
      if (fs.existsSync(targetLink) || fs.lstatSync(targetLink)) {
        fs.rmSync(targetLink, { force: true });
      }
    } catch {
      // Nothing to remove
    }
    fs.symlinkSync(sourceBin, targetLink);
    console.log(`\n[4/4] Linked ${targetLink} -> ${sourceBin}`);
    if (!(process.env.PATH || "").split(":").includes(localBinDir)) {
      console.log(`Note: Add ${localBinDir} to your PATH to invoke "pw-browser" directly.`);
    }
  } else {
    console.log("\n[4/4] Linking `pw-browser` globally on Windows via `npm link`...");
    const linkRes = runNpm(["link"], { cwd: PLUGIN_ROOT });
    if (linkRes.status === 0) {
      console.log("Linked `pw-browser` on PATH (in PowerShell with restricted ExecutionPolicy, invoke `pw-browser.cmd`).");
    } else {
      console.warn("Warning: `npm link` did not succeed. You can run `npm link` manually or invoke `node bin/pw-browser.mjs`.");
    }
  }
}

function main() {
  updateGitPluginIfApplicable();
  installPlaywrightCli();
  ensureGlobalCliConfig();
  linkBinary();

  if (quietDoctor) {
    return;
  }

  console.log("\nRunning environment doctor...\n");
  const doctor = spawnSync(process.execPath, [path.join(PLUGIN_ROOT, "bin", "pw-browser.mjs"), "doctor"], {
    stdio: "inherit",
  });
  process.exit(doctor.status || 0);
}

main();

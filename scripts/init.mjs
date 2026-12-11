#!/usr/bin/env node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  EXTENSION_MANAGE_URL,
  EXTENSION_STORE_URL,
  collectDoctorReport,
  detectBrowsers,
  loadExtensionToken,
  normalizeExtensionToken,
  openUrlInBrowser,
  resolveDefaultBrowser,
  resolvePlaywrightCli,
  saveBrowserChannel,
} from "../bin/pw-browser.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, "..");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForExtensionInstall(browserChannel, timeoutMs = 180000) {
  const start = Date.now();
  process.stdout.write("Waiting for Playwright Extension installation (press Ctrl+C to skip)...");
  while (Date.now() - start < timeoutMs) {
    const info = detectBrowsers()[browserChannel];
    if (info?.extensionInstalled) {
      console.log(`\nDetected Playwright Extension v${info.extensionVersion} in "${info.extensionProfile}".`);
      return true;
    }
    await sleep(2000);
    process.stdout.write(".");
  }
  console.log("\nTimed out waiting for extension installation. You can finish installing and re-run: pw-browser init");
  return false;
}

async function main() {
  const nonInteractive = !process.stdin.isTTY || process.argv.includes("--non-interactive");

  console.log("=== agy-playwright-browser Interactive Setup Wizard ===\n");

  // Step 1: Ensure CLI, background config, and symlink via setup.mjs
  const setupRes = spawnSync(
    process.execPath,
    [path.join(PLUGIN_ROOT, "scripts", "setup.mjs"), "--quiet-doctor"],
    { stdio: "inherit" }
  );
  if (setupRes.status !== 0) {
    process.exit(setupRes.status || 1);
  }

  // Step 2: Detect Chrome & Edge
  const browsers = detectBrowsers();
  let chosenBrowser = resolveDefaultBrowser();

  if (nonInteractive) {
    const cli = resolvePlaywrightCli();
    const report = collectDoctorReport(cli, process.env, chosenBrowser);
    console.log("\nNon-interactive terminal detected. Environment report:");
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log("\n[Step 1/3] Select default Chromium browser (Chrome & Edge are natively supported):");
    console.log(
      `  1) Google Chrome   ${browsers.chrome.browserInstalled ? (browsers.chrome.extensionInstalled ? `[installed, Extension v${browsers.chrome.extensionVersion}]` : "[installed, extension missing]") : "[not detected]"}`
    );
    console.log(
      `  2) Microsoft Edge  ${browsers.msedge.browserInstalled ? (browsers.msedge.extensionInstalled ? `[installed, Extension v${browsers.msedge.extensionVersion}]` : "[installed, extension missing]") : "[not detected]"}`
    );
    const defaultChoice = chosenBrowser === "msedge" ? "2" : "1";
    const ans = (await rl.question(`Choose [1/2] (default: ${defaultChoice}): `)).trim();
    chosenBrowser = ans === "2" ? "msedge" : ans === "1" ? "chrome" : chosenBrowser;
    saveBrowserChannel(chosenBrowser);
    console.log(`Default browser saved: ${chosenBrowser}`);

    // Step 3: Check & guide Playwright Extension installation
    console.log("\n[Step 2/3] Check Playwright Extension:");
    let currentBrowserInfo = detectBrowsers()[chosenBrowser];
    if (currentBrowserInfo?.extensionInstalled) {
      console.log(
        `OK — Playwright Extension v${currentBrowserInfo.extensionVersion} already installed in ${currentBrowserInfo.label} (${currentBrowserInfo.extensionProfile}).`
      );
    } else {
      console.log(`Playwright Extension is not installed in ${currentBrowserInfo?.label || chosenBrowser}.`);
      console.log(`Store URL: ${EXTENSION_STORE_URL}`);
      const openAns = (await rl.question("Open the Chrome Web Store install page now? [Y/n]: ")).trim().toLowerCase();
      if (openAns !== "n" && openAns !== "no") {
        openUrlInBrowser(EXTENSION_STORE_URL, chosenBrowser);
        await waitForExtensionInstall(chosenBrowser);
      }
    }

    // Step 4: Check & guide Auth Token configuration
    console.log("\n[Step 3/3] Check Extension Auth Token (for zero-prompt background control):");
    const tokenInfo = loadExtensionToken();
    if (tokenInfo.token) {
      console.log(`OK — Auth Token already configured (loaded from ${tokenInfo.source}).`);
    } else {
      console.log("No Auth Token configured yet.");
      const openTok = (
        await rl.question("Open Playwright Extension Manage clients page to copy your token? [Y/n]: ")
      )
        .trim()
        .toLowerCase();
      if (openTok !== "n" && openTok !== "no") {
        openUrlInBrowser(EXTENSION_MANAGE_URL, chosenBrowser);
        console.log(`Opened: ${EXTENSION_MANAGE_URL}`);
      }
      const rawToken = await rl.question("Paste your Playwright Extension Auth Token (leave empty to skip): ");
      const token = normalizeExtensionToken(rawToken);
      if (token) {
        const tokenFile = path.join(os.homedir(), ".playwright", "extension-token");
        fs.mkdirSync(path.dirname(tokenFile), { recursive: true });
        fs.writeFileSync(tokenFile, token + "\n", { mode: 0o600 });
        if (process.platform !== "win32") {
          fs.chmodSync(tokenFile, 0o600);
        }
        console.log(`Saved Auth Token securely to ${tokenFile} (mode 0600).`);
      } else {
        console.log('Skipped token setup. You can set it later with: pw-browser set-token "<TOKEN>"');
      }
    }
  } finally {
    rl.close();
  }

  console.log("\n=== Final Verification ===\n");
  spawnSync(process.execPath, [path.join(PLUGIN_ROOT, "bin", "pw-browser.mjs"), "doctor"], {
    stdio: "inherit",
  });
}

main().catch((err) => {
  console.error("Setup wizard failed:", err.message);
  process.exit(1);
});

#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const apply = args.has("--apply");
const jsonOut = args.has("--json");
const noBump = args.has("--no-bump");

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "agy-playwright-browser-upstream-sync/1.0" },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return await res.json();
}

export function bumpPatch(semver) {
  const parts = String(semver || "1.0.0").split(".").map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    throw new Error(`Invalid semver: ${semver}`);
  }
  return `${parts[0]}.${parts[1]}.${parts[2] + 1}`;
}

async function fetchUpstreamVersions() {
  const [cliPkg, mcpPkg, extPkg] = await Promise.all([
    fetchJson("https://registry.npmjs.org/@playwright/cli/latest"),
    fetchJson("https://registry.npmjs.org/@playwright/mcp/latest"),
    fetchJson("https://raw.githubusercontent.com/microsoft/playwright/main/packages/extension/package.json"),
  ]);

  const playwrightCore =
    cliPkg?.dependencies?.["playwright-core"] ??
    mcpPkg?.dependencies?.["playwright-core"] ??
    null;

  return {
    "@playwright/cli": cliPkg.version,
    "@playwright/mcp": mcpPkg.version,
    "playwright-core": playwrightCore,
    "playwright-extension": extPkg.version,
  };
}

function updateChangelog(newVersion, changes) {
  const changelogPath = path.join(PLUGIN_ROOT, "CHANGELOG.md");
  const today = new Date().toISOString().slice(0, 10);
  const bullets = changes
    .map((c) => `- Update \`${c.name}\`: \`${c.from}\` -> \`${c.to}\``)
    .join("\n");
  const entry = `## [${newVersion}] - ${today}\n\n### Upstream Sync\n${bullets}\n\n`;

  let existing = "";
  if (fs.existsSync(changelogPath)) {
    existing = fs.readFileSync(changelogPath, "utf8");
  }
  const marker = "# Changelog\n\n";
  if (existing.startsWith(marker)) {
    const rest = existing.slice(marker.length);
    fs.writeFileSync(changelogPath, marker + entry + rest, "utf8");
  } else {
    fs.writeFileSync(changelogPath, marker + entry + existing, "utf8");
  }
}

async function main() {
  const upstreamPath = path.join(PLUGIN_ROOT, "upstream-versions.json");
  const pkgPath = path.join(PLUGIN_ROOT, "package.json");
  const pluginPath = path.join(PLUGIN_ROOT, "plugin.json");

  const currentUpstream = JSON.parse(fs.readFileSync(upstreamPath, "utf8"));
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  const plugin = JSON.parse(fs.readFileSync(pluginPath, "utf8"));

  const latest = await fetchUpstreamVersions();
  const changes = [];
  for (const [name, latestVer] of Object.entries(latest)) {
    const prevVer = currentUpstream.tracked?.[name] ?? null;
    if (latestVer && prevVer !== latestVer) {
      changes.push({ name, from: prevVer, to: latestVer });
    }
  }

  const previousVersion = plugin.version;
  let nextVersion = plugin.version;
  if (apply && changes.length > 0) {
    if (!noBump) {
      nextVersion = bumpPatch(plugin.version);
      plugin.version = nextVersion;
      pkg.version = nextVersion;
    }

    pkg.dependencies = {
      ...(pkg.dependencies ?? {}),
      "@playwright/cli": latest["@playwright/cli"],
    };
    pkg.devDependencies = {
      ...(pkg.devDependencies ?? {}),
      "@playwright/mcp": latest["@playwright/mcp"],
    };

    currentUpstream.tracked = latest;
    currentUpstream.checkedAt = new Date().toISOString();

    fs.writeFileSync(upstreamPath, JSON.stringify(currentUpstream, null, 2) + "\n", "utf8");
    fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");
    fs.writeFileSync(pluginPath, JSON.stringify(plugin, null, 2) + "\n", "utf8");
    updateChangelog(nextVersion, changes);
  }

  const summary = {
    changed: changes.length > 0,
    applied: apply && changes.length > 0,
    previousVersion,
    version: nextVersion,
    changes,
    latest,
  };

  if (jsonOut) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  if (changes.length === 0) {
    console.log("All tracked upstream dependencies are up to date:");
    for (const [k, v] of Object.entries(latest)) {
      console.log(`  - ${k}: ${v}`);
    }
    return;
  }

  console.log(apply ? `Synced upstream updates and bumped plugin to v${nextVersion}:` : "Upstream updates available:");
  for (const c of changes) {
    console.log(`  - ${c.name}: ${c.from} -> ${c.to}`);
  }
}

const isEntry =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);
if (isEntry) {
  main().catch((err) => {
    console.error("Error checking upstream versions:", err.message);
    process.exit(1);
  });
}

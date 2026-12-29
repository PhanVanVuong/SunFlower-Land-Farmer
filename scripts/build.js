#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const OUTPUT_FILE = path.join(ROOT, "sunflower_land_auto_farmer.js");

// Thứ tự ghép cố định để bảo toàn TDZ và ranh giới slice của tests/*.test.cjs
const MANIFEST = [
  "src/meta.js",
  "src/core/helpers.js",
  "src/data/game-data.js",
  "src/core/state.js",
  "src/ui/panel-markup.js",
  "src/ui/panel-controls.js",
  "src/ui/status-log.js",
  "src/core/runtime.js",
  "src/captcha/solver.js",
  "src/core/dialogs.js",
  "src/core/game-bridge.js",
  "src/modules/scan.js",
  "src/modules/power-skills.js",
  "src/core/actions.js",
  "src/modules/salt-and-compost.js",
  "src/modules/tools-and-seeds.js",
  "src/modules/hen-house.js",
  "src/modules/cooking.js",
  "src/modules/social-and-giant-fruit.js",
  "src/modules/flowers.js",
  "src/modules/pets.js",
  "src/modules/delivery.js",
  "src/modules/crafting-box.js",
  "src/modules/love-island.js",
  "src/modules/daily-reward.js",
  "src/modules/player-gifts.js",
  "src/modules/reward-box.js",
  "src/core/loop.js",
];

function parseArgs(argv) {
  let version = null;
  let verify = false;
  let dev = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--verify") {
      verify = true;
    } else if (arg === "--dev") {
      dev = true;
    } else if (arg === "--version" && argv[i + 1]) {
      version = argv[++i].trim();
    } else if (arg.startsWith("--version=")) {
      version = arg.slice("--version=".length).trim();
    }
  }
  return { version, verify, dev };
}

function syncVersion(version) {
  if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error(`Định dạng @version không hợp lệ: "${version}" (cần dạng X.Y.Z).`);
  }
  const metaPath = path.join(ROOT, "src/meta.js");
  const meta = fs.readFileSync(metaPath, "utf8");
  const nextMeta = meta.replace(/^(\/\/\s*@version\s+)([^\r\n]+)/m, `$1${version}`);
  if (nextMeta === meta && !meta.includes(`@version      ${version}`)) {
    throw new Error("Không tìm thấy dòng // @version trong src/meta.js.");
  }
  if (nextMeta !== meta) fs.writeFileSync(metaPath, nextMeta, "utf8");

  const markupPath = path.join(ROOT, "src/ui/panel-markup.js");
  const markup = fs.readFileSync(markupPath, "utf8");
  const nextMarkup = markup.replace(
    /(GM_info\?\.script\?\.version \? GM_info\.script\.version : ")([^"]+)(")/,
    `$1${version}$3`
  );
  if (nextMarkup !== markup) fs.writeFileSync(markupPath, nextMarkup, "utf8");
}

function build(options = {}) {
  if (options.version) syncVersion(options.version);

  const missing = MANIFEST.filter(rel => !fs.existsSync(path.join(ROOT, rel)));
  if (missing.length) {
    throw new Error(`Thiếu file mô-đun trong manifest:\n- ${missing.join("\n- ")}`);
  }

  const parts = MANIFEST.map(rel => fs.readFileSync(path.join(ROOT, rel), "utf8"));
  let bundled = parts.join("");
  if (options.dev) {
    bundled = bundled.replace(
      /^(\/\/\s*@match\s+https:\/\/sunflower-land\.com\/\*[^\r\n]*)(\r?\n)/m,
      "$1$2// @match        http://localhost:3000/*$2"
    );
  }
  const versionMatch = bundled.match(/^\/\/\s*@version\s+([^\r\n]+)/m);
  const currentVersion = versionMatch ? versionMatch[1].trim() : "unknown";

  fs.writeFileSync(OUTPUT_FILE, bundled, "utf8");

  // Tự động kiểm tra cú pháp file phát hành
  execFileSync(process.execPath, ["--check", OUTPUT_FILE], { stdio: "inherit" });

  const lineCount = bundled.split(/\r?\n/).length;
  const byteSize = Buffer.byteLength(bundled, "utf8");
  console.log(
    `[build] Thành công: ${MANIFEST.length} mô-đun -> ${path.basename(OUTPUT_FILE)} (v${currentVersion}${options.dev ? " [dev]" : ""}, ${lineCount} dòng, ${byteSize} bytes) · node --check PASS`
  );

  if (options.verify) {
    const testDir = path.join(ROOT, "tests");
    const testFiles = fs.readdirSync(testDir)
      .filter(f => f.endsWith(".test.cjs"))
      .sort()
      .map(f => path.join(testDir, f));
    execFileSync(process.execPath, ["--test", ...testFiles], { stdio: "inherit" });
  }

  return { outputFile: OUTPUT_FILE, version: currentVersion, lines: lineCount, bytes: byteSize };
}

if (require.main === module) {
  try {
    build(parseArgs(process.argv.slice(2)));
  } catch (err) {
    console.error(`[build] Lỗi: ${err.message}`);
    process.exit(1);
  }
}

module.exports = { MANIFEST, build };

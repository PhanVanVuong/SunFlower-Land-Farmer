const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "..", "sunflower_land_auto_farmer.js"), "utf8");
const helperStart = source.indexOf("  function formatLogTime(");
const helperEnd = source.indexOf("  const SUPPORTED_POWER_SKILLS =");
const { formatLogTime, pushStatusLog, parseSettingsBackup, shouldOpenPickerUp, pruneExpiredMaps } = new Function(
  `${source.slice(helperStart, helperEnd)}; return { formatLogTime, pushStatusLog, parseSettingsBackup, shouldOpenPickerUp, pruneExpiredMaps };`,
)();

test("pushStatusLog deduplicates consecutive identical messages, ignores empty text, and caps at max", () => {
  const entries = [];
  const t0 = new Date(2026, 0, 1, 8, 5, 9).getTime();
  assert.equal(formatLogTime(t0), "08:05:09");
  assert.equal(pushStatusLog(entries, "   ", t0), false);
  assert.equal(pushStatusLog(entries, "Đang chạy...", t0), true);
  assert.equal(pushStatusLog(entries, "Đang chạy...", t0 + 1000), false);
  assert.equal(pushStatusLog(entries, "Thu hoạch Crop", t0 + 2000), true);
  assert.equal(pushStatusLog(entries, "Đang chạy...", t0 + 3000), true);
  assert.equal(entries.length, 3);
  assert.equal(entries[0].text, "Đang chạy...");
  assert.equal(entries[0].time, "08:05:12");

  for (let i = 0; i < 20; i++) pushStatusLog(entries, `Msg ${i}`, t0 + (i + 4) * 1000, 15);
  assert.equal(entries.length, 15);
  assert.equal(entries[0].text, "Msg 19");
  assert.equal(entries[14].text, "Msg 5");
});

test("parseSettingsBackup validates JSON, strips unknown keys, and rejects invalid payloads", () => {
  const valid = parseSettingsBackup(JSON.stringify({
    controls: { "auto-delivery": true },
    kindOrder: ["crop", "fruit"],
    panelWide: true,
    seasonalPresets: { crop: {} },
    deliveryDisabledNpcs: ["guria"],
    powerSkills: { "Instant Growth": true },
    injectedKey: "ignore-me",
  }));
  assert.deepEqual(valid.controls, { "auto-delivery": true });
  assert.equal(valid.panelWide, true);
  assert.equal("injectedKey" in valid, false);

  assert.throws(() => parseSettingsBackup("not json"), /JSON không hợp lệ/);
  assert.throws(() => parseSettingsBackup("[]"), /đối tượng JSON/);
  assert.throws(() => parseSettingsBackup("null"), /đối tượng JSON/);
  assert.throws(() => parseSettingsBackup('{"foo": 1}'), /Không tìm thấy dữ liệu cài đặt/);
  assert.throws(() => parseSettingsBackup('{"controls": []}'), /controls/);
  assert.throws(() => parseSettingsBackup('{"kindOrder": [1, 2]}'), /kindOrder/);
  assert.throws(() => parseSettingsBackup('{"deliveryDisabledNpcs": "betty"}'), /deliveryDisabledNpcs/);
});

test("UI structural regressions: salt tab dot, popover anchors, data-ui-only filter, auto-recover & flower switch", () => {
  const tabDotsStart = source.indexOf("  function syncPanelTabDots()");
  const tabDotsEnd = source.indexOf("  showPanelTab(", tabDotsStart);
  const tabDotsBlock = source.slice(tabDotsStart, tabDotsEnd);
  const careLine = tabDotsBlock.match(/care:\s*Boolean\(([^)]+)\)/)?.[1] || "";
  const cookingLine = tabDotsBlock.match(/cooking:\s*Boolean\(([^)]+)\)/)?.[1] || "";
  assert.equal(careLine.includes("enabled.salt"), false, "Aging Shed (enabled.salt) must not be under care tab");
  assert.equal(cookingLine.includes("enabled.salt"), true, "Aging Shed (enabled.salt) must be under cooking tab");

  assert.ok(source.includes('#flower-plan,#ferm-plan,#fish-salt-plan,[id$="-plan-grid"]{position:relative}'));
  assert.ok(source.includes('ui.querySelectorAll("input:not([data-ui-only]),textarea:not([data-ui-only]),select:not([data-ui-only])")'));
  assert.ok(source.includes('"auto-recover": ["🛡️"'));
  assert.ok(source.includes('["flower", "seed-buy-settings",'));
  assert.ok(source.includes('.delivery-board-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))'));
  assert.ok(source.includes(':host([data-wide]) .delivery-board-grid{grid-template-columns:repeat(4,minmax(0,1fr))'));
  const seedHeightIdx = source.indexOf('.seed-block .seed-priority-cell .item-picker>summary{height:80px}');
  const fertHeightIdx = source.indexOf('.seed-block .seed-priority-cell .item-picker.slot-fert-picker>summary{height:28px');
  assert.ok(seedHeightIdx > 0 && fertHeightIdx > seedHeightIdx, 'slot-fert-picker summary height must come after 80px seed summary rule');
  assert.ok(source.includes('.item-picker.open-up>.item-options{top:auto!important;bottom:calc(100% + 4px)!important}'));
  assert.ok(source.includes(':host([data-wide]) #speed-settings .fields{grid-template-columns:repeat(3,minmax(0,1fr))}'));
  assert.ok(source.includes(':host([data-wide]) #group-priorities{grid-template-columns:repeat(3,minmax(0,1fr))'));
});

test("shouldOpenPickerUp flips upward only when below space is tight and above has more room", () => {
  assert.equal(shouldOpenPickerUp(90, 260), true);
  assert.equal(shouldOpenPickerUp(210, 300), false);
  assert.equal(shouldOpenPickerUp(120, 100), false);
  assert.equal(shouldOpenPickerUp(120, 120), false);
  assert.equal(shouldOpenPickerUp(0, 180), true);
});

test("pruneExpiredMaps clears expired timestamps and stale daily social keys", () => {
  const m1 = new Map([["a", 1000], ["b", 5000]]);
  const m2 = new Map([["c", 2000], ["d", 9000]]);
  const daily = new Set(["farm1:2026-12-10", "farm2:2026-12-11", "farm3:2026-12-09"]);
  const removed = pruneExpiredMaps([m1, null, m2], 3000, daily, "2026-12-11");
  assert.equal(removed, 4);
  assert.deepEqual([...m1.keys()], ["b"]);
  assert.deepEqual([...m2.keys()], ["d"]);
  assert.deepEqual([...daily], ["farm2:2026-12-11"]);
});

test("v1.5.32 regressions: stop() cleanup, CAPTCHA timer pause, Delivery econ dedupe & 24/7 recovery", () => {
  const stopStart = source.indexOf("  function stop(reason,");
  const stopEnd = source.indexOf("  function danger(", stopStart);
  const stopBody = source.slice(stopStart, stopEnd);
  for (const needle of ["petTask = null;", "petCookRequest = null;", "deliveryCookRequest = null;", "deliverySaltRequest = null;"]) {
    assert.ok(stopBody.includes(needle), `stop() must clear ${needle}`);
  }
  assert.ok(source.includes("saltTask, saltNodeTask, socialTask, craftingTask"), "pauseTaskTimers must include saltNodeTask & socialTask");
  assert.ok(source.includes("function deliveryBlockedReason(order, game, cfg, now = Date.now(), precomputedEcon = null)"));
  assert.ok(source.includes('uiEl("delivery-settings")?.hidden'));
  assert.ok(source.includes("Fermentation: quá thời gian xác nhận"));
});

test("v1.5.33 TDZ guard: seedBadgesDirty, seedInventory and uiInitComplete precede flushVisiblePanelUI/renderMinimized", () => {
  const initFlagIdx = source.indexOf("  let uiInitComplete = false;");
  const seedStateIdx = source.indexOf("  let seedInventory = null, seedBadgesDirty = false;");
  const flushIdx = source.indexOf("  function flushVisiblePanelUI()");
  const renderMinCallIdx = source.indexOf("  renderMinimized();");
  const initDoneIdx = source.indexOf("  uiInitComplete = true;");
  assert.ok(initFlagIdx > 0 && seedStateIdx > initFlagIdx, "uiInitComplete and seedInventory/seedBadgesDirty must be declared early");
  assert.ok(seedStateIdx < flushIdx && flushIdx < renderMinCallIdx, "seed state must precede flushVisiblePanelUI and renderMinimized()");
  assert.ok(initDoneIdx > renderMinCallIdx, "uiInitComplete = true must happen after UI init");
  assert.ok(source.includes("if (!uiInitComplete || document.hidden || isMinimized) return;"));
  assert.equal((source.match(/\blet\s+seedInventory\b/g) || []).length, 1);
  assert.equal((source.match(/\blet\s+seedBadgesDirty\b/g) || []).length, 0);
});

test("v1.5.42 panel shell UI: compact 1-row header, 4x2 icon tabs, and 250px Mini-Bar with #mini-toggle-btn", () => {
  assert.equal(source.includes("brand-caption"), false, "SUNFLOWER LAND subtitle must be removed");
  assert.equal(source.includes(">Sunflower Land</span>"), false, "SUNFLOWER LAND caption text must be removed");
  assert.ok(source.includes('id="mini-toggle-btn"'), "collapsed Mini-Bar quick toggle button must exist");
  assert.ok(source.includes(":host([data-collapsed]) section{width:250px"), "collapsed Mini-Bar must be 250px wide");
  assert.ok(source.includes(":host([data-collapsed]) #width-btn"), "width button must be hidden in collapsed Mini-Bar");
  assert.ok(source.includes(":host([data-collapsed]) #status{margin:0;max-height:none;overflow:hidden;white-space:nowrap;text-overflow:ellipsis"), "collapsed Mini-Bar must keep 1-line ellipsis #status");
  for (const [tab, icon, label] of [
    ["farm", "🌱", "Trồng"],
    ["mining", "⛏", "Khai thác"],
    ["care", "🐾", "Chăm sóc"],
    ["cooking", "🍳", "Bếp"],
    ["craft", "🔨", "Craft"],
    ["delivery", "📦", "Đơn"],
    ["social", "🤝", "Bạn bè"],
    ["settings", "⚙", "Cài đặt"],
  ]) {
    assert.ok(source.includes(`["${tab}", "${icon}", "${label}"]`), `panelTabs must include ${icon} ${label}`);
  }
});

test("Auto Daily Reward setting #auto-daily-reward defaults to checked and persists in backups", () => {
  assert.ok(source.includes('<input id="auto-daily-reward" type="checkbox" checked>'));
  assert.ok(source.includes('"auto-daily-reward": ["🎁"'));
  const backup = parseSettingsBackup(JSON.stringify({ controls: { "auto-daily-reward": false } }));
  assert.equal(backup.controls["auto-daily-reward"], false);
  const oldBackup = parseSettingsBackup(JSON.stringify({ controls: { "auto-close-dialog": true } }));
  assert.equal("auto-daily-reward" in oldBackup.controls, false);
});

test("Player Gifts settings (#auto-gift-claim, #auto-gift-send, #gift-target-farm) exist in social tab and persist in backups", () => {
  assert.ok(source.includes('<input id="auto-gift-claim" type="checkbox" checked>'));
  assert.ok(source.includes('<input id="auto-gift-send" type="checkbox">'));
  assert.ok(source.includes('id="gift-target-farm"'));
  assert.ok(source.includes('"auto-gift-claim": ["🎀"'));
  assert.ok(source.includes('"auto-gift-send": ["💌"'));
  assert.ok(source.includes('else if (input.id === "gift-target-farm")'), "gift-target-farm must have its own restore branch so Farm IDs > 60000 are not clamped to 60000");
  const backup = parseSettingsBackup(JSON.stringify({
    controls: { "auto-gift-claim": true, "auto-gift-send": true, "gift-target-farm": "123456789" },
  }));
  assert.equal(backup.controls["auto-gift-send"], true);
  assert.equal(backup.controls["gift-target-farm"], "123456789");
});

test("Auto Reward Box setting #auto-reward-box defaults to checked, has description, and persists in backups", () => {
  assert.ok(source.includes('<input id="auto-reward-box" type="checkbox" checked>'));
  assert.ok(source.includes('"auto-reward-box": ["📦"'));
  const backup = parseSettingsBackup(JSON.stringify({ controls: { "auto-reward-box": false } }));
  assert.equal(backup.controls["auto-reward-box"], false);
  const oldBackup = parseSettingsBackup(JSON.stringify({ controls: { "auto-close-dialog": true } }));
  assert.equal("auto-reward-box" in oldBackup.controls, false);
});

test("010-US1: gift-target-farm clear/validation, syncPanelTabDots, #start toggles, RUN_STATE_KEY, checkAutoReload & stop() cleanup", () => {
  // 1. saveSettings handles gift-target-farm clear ("") and validation without restoring stale ID
  const saveStart = source.indexOf("  function saveSettings()");
  const saveEnd = source.indexOf("  let uiInitComplete = false;", saveStart);
  const saveBody = source.slice(saveStart, saveEnd);
  const giftInput = { id: "gift-target-farm", type: "text", tagName: "INPUT", value: "" };
  const stored = {};
  const runSave = new Function(
    "settingsControls", "settingName", "savedSettings", "kinds", "stoneSection", "prioritySection",
    "settingsGroups", "ui", "isMinimized", "isWide", "powerSkillSelections", "deliveryDisabledNpcs",
    "seasonalPresets", "autoCloseBeforePower", "localStorage", "settingsKey", "uiInitComplete",
    `${saveBody}; return { save: () => { saveSettings(); return savedSettings; }, setSaved: s => { savedSettings = s; } };`
  )(
    [giftInput], i => i.id, { controls: { "gift-target-farm": "12345" } }, [], { open: false }, { open: false },
    [], { querySelectorAll: () => [], querySelector: () => null }, false, false, {}, new Set(),
    {}, null, { setItem: (k, v) => { stored[k] = v; } }, "k", false
  );
  // Clearing input saves ""
  giftInput.value = "   ";
  assert.equal(runSave.save().controls["gift-target-farm"], "");
  // Valid positive safe integer saves trimmed
  giftInput.value = "  987654321  ";
  assert.equal(runSave.save().controls["gift-target-farm"], "987654321");
  // Invalid input preserves previous valid value
  giftInput.value = "abc";
  assert.equal(runSave.save().controls["gift-target-farm"], "987654321");
  giftInput.value = "0";
  assert.equal(runSave.save().controls["gift-target-farm"], "987654321");

  // 2. syncPanelTabDots includes auto-gift-claim in social & daily/reward/giant in settings
  const tabDotsStart = source.indexOf("  function syncPanelTabDots()");
  const tabDotsEnd = source.indexOf("  showPanelTab(", tabDotsStart);
  const tabDotsBlock = source.slice(tabDotsStart, tabDotsEnd);
  assert.ok(tabDotsBlock.includes('uiEl("auto-gift-claim")?.checked'), "social tab dot must include auto-gift-claim");
  for (const id of ["auto-daily-reward", "auto-reward-box", "auto-giant-fruit"]) {
    assert.ok(tabDotsBlock.includes(`uiEl("${id}")?.checked`), `settings tab dot must include ${id}`);
  }

  // 3. #start handler accepts all 9 new toggles individually
  const startBlock = source.slice(
    source.indexOf('  uiEl("start").addEventListener("click"'),
    source.indexOf('  uiEl("stop").addEventListener("click"')
  );
  for (const id of [
    "auto-buy-axe", "auto-buy-pickaxe", "auto-daily-shipment", "auto-axe-restock",
    "auto-daily-reward", "auto-reward-box", "auto-gift-claim", "auto-gift-send", "auto-giant-fruit",
  ]) {
    assert.ok(startBlock.includes(`uiEl("${id}")?.checked`), `#start must check ${id}`);
  }

  // 4. RUN_STATE_KEY === "0" prevents auto-start on page load, while "1" and null auto-start
  const autoStartBlock = source.slice(source.indexOf("  // Respect saved RUN_STATE_KEY"));
  for (const [val, expectStart] of [["0", false], ["1", true], [null, true]]) {
    let timerScheduled = false;
    const logs = [];
    const fn = new Function(
      "RUN_STATE_KEY", "localStorage", "log", "danger", "handleWaitingDialog", "status",
      "stop", "scan", "uiEl", "window",
      `let autoStartPending = false, autoStartTimer = 0; const DIALOG_WAIT = "W"; ${autoStartBlock.replace(/\}\)\(\);\s*$/, "")}; return { autoStartPending };`
    );
    const res = fn(
      "sfl-auto-farmer-running",
      { getItem: () => val },
      msg => logs.push(msg),
      () => "",
      () => {},
      {},
      () => {},
      () => ({ saveState: { playing: false }, game: {} }),
      () => null,
      { setTimeout: () => { timerScheduled = true; return 1; } }
    );
    assert.equal(res.autoStartPending, expectStart, `RUN_STATE_KEY=${val}`);
    assert.equal(timerScheduled, expectStart, `timerScheduled for RUN_STATE_KEY=${val}`);
    if (!expectStart) assert.ok(logs.some(m => /Đang tắt/.test(m)));
  }

  // 5. hasActiveBlockingTask() blocks checkAutoReload() when any task is active
  const reloadStart = source.indexOf("  let reloadTimer = 0, reloadAt = 0, reloading = false;");
  const reloadEnd = source.indexOf("  function scheduleAutoReload()", reloadStart);
  const reloadBody = source.slice(reloadStart, reloadEnd);
  let reloaded = 0;
  const checkReloadWith = taskName => {
    reloaded = 0;
    const vars = [
      "socialTask", "flowerPlantTask", "cookingTask", "henTask", "petTask", "saltTask",
      "saltNodeTask", "craftingTask", "deliveryTask", "axeRestockTask", "seedBuyTask",
      "giantFruitTask", "dailyRewardTask", "giftTask", "rewardBoxTask", "compostTask",
      "honeyTask", "power", "saving", "pending", "woodRow", "preparedTarget", "itemSelection",
    ];
    const decls = vars.map(v => `let ${v} = ${v === taskName ? "{}" : "null"};`).join(" ");
    const fn = new Function(
      "uiEl", "stop", "window",
      `${decls} ${reloadBody} reloadAt = Date.now() - 1000; checkAutoReload(); return hasActiveBlockingTask();`
    );
    return fn(() => ({ checked: true }), () => {}, { location: { reload: () => { reloaded++; } } });
  };
  assert.equal(checkReloadWith("dailyRewardTask"), true);
  assert.equal(reloaded, 0);
  assert.equal(checkReloadWith("henTask"), true);
  assert.equal(reloaded, 0);
  assert.equal(checkReloadWith("woodRow"), true);
  assert.equal(reloaded, 0);
  assert.equal(checkReloadWith(null), false);
  assert.equal(reloaded, 1);

  // 6. stop() resets tick._errCount & giftClaimFailCount, and tick() prunes rewardBoxSkippedIds
  const stopStart = source.indexOf("  function stop(reason,");
  const stopEnd = source.indexOf("  function danger(", stopStart);
  const stopBody = source.slice(stopStart, stopEnd);
  assert.ok(stopBody.includes("tick._errCount = 0;"));
  assert.ok(stopBody.includes("giftClaimFailCount = 0;"));
  const pruneSlice = source.slice(source.indexOf("const maps = ["), source.indexOf("const dailySet ="));
  assert.ok(pruneSlice.includes("rewardBoxSkippedIds"));
});

test("011-US5: #auto-love-island defaults unchecked, updates tab dot/#start, blocks checkAutoReload, cleans up in stop(), and preserves old backups", () => {
  // 1. Checkbox markup defaults unchecked and has toggle description
  assert.ok(
    source.includes('<input id="auto-love-island" type="checkbox">'),
    "#auto-love-island must exist and default to unchecked"
  );
  assert.ok(source.includes('"auto-love-island": ["🏝️"'), "#auto-love-island must have toggle description");

  // 2. syncPanelTabDots includes auto-love-island in settings tab
  const tabDotsStart = source.indexOf("  function syncPanelTabDots()");
  const tabDotsEnd = source.indexOf("  showPanelTab(", tabDotsStart);
  const tabDotsBlock = source.slice(tabDotsStart, tabDotsEnd);
  assert.ok(tabDotsBlock.includes('uiEl("auto-love-island")?.checked'), "settings tab dot must include auto-love-island");

  // 3. #start handler accepts auto-love-island on its own
  const startBlock = source.slice(
    source.indexOf('  uiEl("start").addEventListener("click"'),
    source.indexOf('  uiEl("stop").addEventListener("click"')
  );
  assert.ok(startBlock.includes('uiEl("auto-love-island")?.checked'), "#start must check auto-love-island");

  // 4. hasActiveBlockingTask() blocks checkAutoReload() when loveIslandTask is active
  const reloadStart = source.indexOf("  let reloadTimer = 0, reloadAt = 0, reloading = false;");
  const reloadEnd = source.indexOf("  function scheduleAutoReload()", reloadStart);
  const reloadBody = source.slice(reloadStart, reloadEnd);
  let reloaded = 0;
  const checkWithLoveIsland = active => {
    reloaded = 0;
    const fn = new Function(
      "uiEl", "stop", "window",
      `let loveIslandTask = ${active ? "{}" : "null"}; ${reloadBody} reloadAt = Date.now() - 1000; checkAutoReload(); return hasActiveBlockingTask();`
    );
    return fn(() => ({ checked: true }), () => {}, { location: { reload: () => { reloaded++; } } });
  };
  assert.equal(checkWithLoveIsland(true), true);
  assert.equal(reloaded, 0);
  assert.equal(checkWithLoveIsland(false), false);
  assert.equal(reloaded, 1);

  // 5. stop() releases Love Island keys and resets module state
  const stopStart = source.indexOf("  function stop(reason,");
  const stopEnd = source.indexOf("  function danger(", stopStart);
  const stopBody = source.slice(stopStart, stopEnd);
  assert.ok(stopBody.includes("releaseLoveIslandKeys()"));
  assert.ok(stopBody.includes("loveIslandTask = null;"));
  assert.ok(stopBody.includes("loveIslandNextCheck = 0;"));
  assert.ok(stopBody.includes("loveIslandBoxActionAt = 0;"));

  // 6. parseSettingsBackup preserves new setting and stays backward-compatible with old backups
  const backup = parseSettingsBackup(JSON.stringify({ controls: { "auto-love-island": true } }));
  assert.equal(backup.controls["auto-love-island"], true);
  const oldBackup = parseSettingsBackup(JSON.stringify({ controls: { "auto-close-dialog": true } }));
  assert.equal("auto-love-island" in oldBackup.controls, false);
});

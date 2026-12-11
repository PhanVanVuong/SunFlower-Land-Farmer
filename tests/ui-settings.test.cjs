const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "..", "sunflower_land_auto_farmer.js"), "utf8");
const helperStart = source.indexOf("  function formatLogTime(");
const helperEnd = source.indexOf("  const SUPPORTED_POWER_SKILLS =");
const { formatLogTime, pushStatusLog, parseSettingsBackup } = new Function(
  `${source.slice(helperStart, helperEnd)}; return { formatLogTime, pushStatusLog, parseSettingsBackup };`,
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
  assert.ok(source.includes(':host([data-wide]) .delivery-board-grid{grid-template-columns:repeat(2,minmax(0,1fr))'));
});

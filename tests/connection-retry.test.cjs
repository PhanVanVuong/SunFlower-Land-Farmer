const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const assert = require("node:assert/strict");

const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, "utf8");
const body = source.slice(
  source.indexOf("  const ERROR_REFRESH_KEY ="),
  source.indexOf("  function waitForDialog()")
);

function setup({ text = "Connection problem: AUTOSAVE_FAILED", buttonLabel = "Try again", history = [] } = {}) {
  let now = 100000;
  let reloaded = 0;
  let rememberCalls = 0;
  const clicks = [];
  const store = new Map();
  if (history.length) store.set("sfl-auto-farmer-error-refresh-history", JSON.stringify(history));
  const dialog = { textContent: text };
  const btn = { label: buttonLabel };
  const deps = {
    running: true,
    autoStartPending: false,
    navigator: { onLine: true },
    status: { textContent: "" },
    Date: { now: () => now },
    sessionStorage: {
      getItem: key => (store.has(key) ? store.get(key) : null),
      setItem: (key, val) => store.set(key, val),
    },
    location: { reload: () => { reloaded++; } },
    rememberRunning: () => { rememberCalls++; },
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [dialog] }),
    powerButton: (_, label) => (label === buttonLabel ? btn : null),
    hitPoint: () => ({ x: 1, y: 2, hit: {} }),
    simClick: () => { clicks.push(buttonLabel); return true; },
    log: () => {},
  };
  const api = new Function(
    ...Object.keys(deps),
    `let connectionRetryAt = 0, connectionRetryCount = 0;
     ${body}
     return { tryConnectionAgain, getCount: () => connectionRetryCount };`
  )(...Object.values(deps));

  return {
    tick: () => api.tryConnectionAgain(),
    advance: ms => { now += ms; },
    clicks,
    status: deps.status,
    reloaded: () => reloaded,
    rememberCalls: () => rememberCalls,
    count: () => api.getCount(),
    dialog,
  };
}

test("recognizes AUTOSAVE_FAILED, Network Error, Failed to fetch and Retry button", () => {
  for (const [text, buttonLabel] of [
    ["Connection problem: AUTOSAVE_FAILED", "Try again"],
    ["Network Error while saving farm", "Retry"],
    ["Failed to fetch from server", "Retry"],
  ]) {
    const s = setup({ text, buttonLabel });
    assert.equal(s.tick(), true);
    assert.equal(s.clicks.length, 0);
    s.advance(3000);
    assert.equal(s.tick(), true);
    assert.deepEqual(s.clicks, [buttonLabel]);
  }
});

test("ignores unrelated dialogs without connection error text or retry button", () => {
  const s = setup({ text: "Welcome to Sunflower Land", buttonLabel: "Close" });
  assert.equal(s.tick(), false);
  assert.equal(s.clicks.length, 0);
});

test("reloads page after 3 failed retries respecting refresh history rate limit", () => {
  const s = setup({ text: "Connection problem: Could not reach the server", buttonLabel: "Try again" });
  // Initial 3s wait + 3 retries (backoff: 10s, 20s, 40s)
  assert.equal(s.tick(), true);
  s.advance(3000);
  assert.equal(s.tick(), true); // click 1
  s.advance(10000);
  assert.equal(s.tick(), true); // click 2
  s.advance(20000);
  assert.equal(s.tick(), true); // click 3
  assert.equal(s.count(), 3);
  assert.equal(s.reloaded(), 0);

  // Backoff 40s elapses -> triggers reload
  s.advance(40000);
  assert.equal(s.tick(), true);
  assert.equal(s.reloaded(), 1);
  assert.equal(s.rememberCalls(), 1);
});

test("blocks reload when 3 error reloads already occurred within 10 minutes", () => {
  const s = setup({ history: [10000, 20000, 30000] });
  assert.equal(s.tick(), true);
  s.advance(3000); s.tick();
  s.advance(10000); s.tick();
  s.advance(20000); s.tick();
  s.advance(40000); s.tick();
  assert.equal(s.reloaded(), 0);
  assert.match(s.status.textContent, /3 lần/);
});

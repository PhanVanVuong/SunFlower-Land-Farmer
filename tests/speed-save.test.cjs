const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, "utf8");
const speedBody = source.slice(source.indexOf("  function miningSpeed("),
  source.indexOf("  function showMiningSpeed()"));

test("speed edits apply on the next read and invalid values are bounded", () => {
  const inputs = { "#mining-clicks": { value: "3" }, "#mining-interval": { value: "10" } };
  const read = new Function("ui", "uiEl", `${speedBody} return miningSpeed;`)({
    querySelector: id => inputs[id],
  }, id => inputs[`#${id}`]);
  assert.deepEqual(read(), { clicks: 3, interval: 10 });
  inputs["#mining-clicks"].value = "5";
  inputs["#mining-interval"].value = "100";
  assert.deepEqual(read(), { clicks: 5, interval: 100 });
  inputs["#mining-clicks"].value = "999";
  inputs["#mining-interval"].value = "1";
  assert.deepEqual(read(), { clicks: 30, interval: 10 });
  inputs["#mining-clicks"].value = "";
  inputs["#mining-interval"].value = "no";
  assert.deepEqual(read(), { clicks: 3, interval: 300 });
});

function setup({ hasButton = true } = {}) {
  let now = 1000, clicks = 0, stopped = false;
  const state = { playing: true, autosaving: false, unsaved: 2 };
  const body = source.slice(source.indexOf("  function findSaveButtons("), source.indexOf("  function beginWoodRow("));
  const saveButton = {
    closest: () => null,
    getBoundingClientRect: () => ({ left: 1200, top: 700, width: 40, height: 40 }),
    querySelector: () => ({}),
    __reactProps$1: { onClick: () => '.send("SAVE")' },
    dispatchEvent: () => { clicks++; return true; },
  };
  const deps = {
    Date: { now: () => now },
    innerWidth: 1366, innerHeight: 768,
    document: { querySelectorAll: () => hasButton ? [saveButton] : [], elementFromPoint: () => null },
    visible: () => true, hitPoint: () => ({ x: 1220, y: 720 }),
    waitForDialog: () => false, MouseEvent: function(t, o) { this.type = t; Object.assign(this, o); },
    window: {}, log: () => {}, stop: () => { stopped = true; },
  };
  const tick = new Function(...Object.keys(deps),
    `let saving=null, power=null, running=true;
    ${body} return tickSave;`)(...Object.values(deps));
  return { state, tick: (finish = false) => tick(state, finish),
    clicks: () => clicks, stopped: () => stopped, advance: ms => { now += ms; } };
}

test("clicks save when available and clears saving once game reports 0 unsaved", () => {
  const s = setup();
  assert.equal(s.tick(), true);
  assert.equal(s.clicks(), 1);
  assert.equal(s.tick(), true);
  assert.equal(s.clicks(), 1);
  s.state.unsaved = 0;
  s.advance(1000);
  // Button gone once saved
  const s2 = setup({ hasButton: false });
  s2.state.unsaved = 0;
  assert.equal(s2.tick(), false);
  assert.equal(s2.clicks(), 0);
});

test("waits for ongoing autosave before clicking manual save", () => {
  const s = setup({ hasButton: false });
  s.state.playing = false;
  s.state.autosaving = true;
  assert.equal(s.tick(), true);
  assert.equal(s.clicks(), 0);
  s.state.playing = true;
  s.state.autosaving = false;
  s.state.unsaved = 0;
  assert.equal(s.tick(), false);
  assert.equal(s.clicks(), 0);
});

test("retries save every 5s up to 3 times and stops if still unconfirmed", () => {
  const s = setup();
  assert.equal(s.tick(), true);
  assert.equal(s.clicks(), 1);
  s.advance(5000);
  assert.equal(s.tick(), true);
  assert.equal(s.clicks(), 2);
  s.advance(5000);
  assert.equal(s.tick(), true);
  assert.equal(s.clicks(), 3);
  s.advance(5000);
  assert.equal(s.tick(), true);
  assert.equal(s.stopped(), true);
  assert.equal(s.clicks(), 3);
});

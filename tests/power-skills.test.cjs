const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const assert = require("node:assert/strict");

const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, "utf8");
const body = source.slice(source.indexOf("  function allTreesChopped("),
  source.indexOf("  function hitPoint("));

function setup({ ready = true, enabled = true } = {}) {
  let now = 1000 + 24 * 3600000, stage = "closed", used = 0, stopped = false;
  const clicks = [];
  const recoveringTrees = new Map([["1", 5400]]);
  const game = { trees: { 1: {} }, bumpkin: {
    skills: { "Tree Blitz": true }, previousPowerUseAt: {},
  } };
  const select = { id: "select" };
  const dialog = {
    get textContent() { return ready ? "Power Skills Tree Blitz Power Skill Ready" : "Power Skills Tree Blitz Next use"; },
    querySelectorAll(selector) {
      if (selector === "img") return [{ src: "Treeblitz-123.png", closest: () => select }];
      if (selector === "span") return stage === "open" ? [] : [{ textContent: "Tree Blitz" }];
      return [{ id: "back" }];
    },
  };
  const deps = {
    ui: { querySelector: () => ({ checked: enabled }) },
    uiEl: id => ({ checked: id === "auto-recover" ? false : enabled }),
    SUPPORTED_POWER_SKILLS: ["Tree Blitz"],
    powerSkillSelections: { "Tree Blitz": true },
    renderPowerSkills: () => {},
    suspendDialogClosing: () => {},
    restoreDialogClosing: () => {},
    powerReadyAt: () => 0,
    powerOpener: () => ({ icon: {}, opener: { id: "open" } }),
    powerAlertVisible: () => true,
    powerCard: () => ({ id: "select" }),
    selectedPowerSkill: () => stage === "selected" || stage === "confirm" || stage === "sent",
    powerCloseButton: () => ({ id: "back" }),
    enabled: { wood: true },
    document: { querySelectorAll: () => [{ id: "open", src: "https://game/assets/lightning-123.png" }] },
    Date: { now: () => now },
    visible: () => true, hitPoint: () => true, log: () => {},
    powerStatus: () => {},
    clickableElement: el => el.closest ? el.closest(".cursor-pointer") : el,
    powerDialog: () => stage === "closed" ? null : dialog,
    powerButton: (_, text) => text === "Cancel" ?
      (stage === "confirm" ? { id: "cancel" } : null) : { id: "use" },
    powerClick: el => {
      clicks.push(el.id);
      if (el.id === "open") stage = "open";
      if (el.id === "select") stage = "selected";
      if (el.id === "use") {
        if (stage === "confirm") { used++; stage = "sent"; }
        else stage = "confirm";
      }
      if (el.id === "back") stage = "closed";
      return true;
    },
    stop: () => { stopped = true; },
  };
  const tick = new Function(...Object.keys(deps),
    `let power=null, nextPowerCheck=0, pending=null, saving=null;
     const failures=new Map(); ${body} return tickPower;`)(...Object.values(deps));
  return {
    tick: (candidates = new Map()) => tick(game, candidates, recoveringTrees),
    clicks, game, recoveringTrees, used: () => used, stopped: () => stopped,
    advance: ms => { now += ms; },
  };
}

test("opens, selects, confirms once, verifies timestamp, then closes", () => {
  const s = setup();
  for (let i = 0; i < 8; i++) s.tick();
  assert.deepEqual(s.clicks, ["open", "select", "use", "use"]);
  assert.equal(s.used(), 1);
  s.game.bumpkin.previousPowerUseAt["Tree Blitz"] = 1000 + 24 * 3600000 + 1;
  s.tick(); s.tick(); s.tick();
  assert.deepEqual(s.clicks, ["open", "select", "use", "use", "back"]);
});

test("cooldown closes without using skill", () => {
  const s = setup({ ready: false });
  for (let i = 0; i < 5; i++) s.tick();
  assert.deepEqual(s.clicks, ["open", "select", "back"]);
});

test("opt-out and remaining visible trees prevent opening", () => {
  const off = setup({ enabled: false });
  assert.equal(off.tick(), false);
  const s = setup();
  assert.equal(s.tick(new Map([["wood:1", { kind: "wood", el: {} }]])), false);
  assert.deepEqual(s.clicks, []);
});

test("missing confirmation times out without sending Use again", () => {
  const s = setup();
  for (let i = 0; i < 4; i++) s.tick();
  s.advance(16000);
  s.tick();
  assert.equal(s.stopped(), true);
  assert.equal(s.used(), 1);
});

test("offscreen or unknown tree blocks skill even without clickable candidates", () => {
  const s = setup();
  s.game.trees["2"] = {};
  assert.equal(s.tick(), false);
  assert.deepEqual(s.clicks, []);
  s.recoveringTrees.set("2", 5400);
  assert.equal(s.tick(), true);
  assert.deepEqual(s.clicks, ["open"]);
});

test("tree regrowing before confirmation prevents skill use", () => {
  const s = setup();
  s.tick(); s.tick(); s.tick();
  s.recoveringTrees.delete("1");
  s.tick(); s.tick(); s.tick();
  assert.deepEqual(s.clicks, ["open", "select", "use", "back"]);
  assert.equal(s.used(), 0);
});

test("empty farm never triggers skill", () => {
  const s = setup();
  s.game.trees = {};
  assert.equal(s.tick(), false);
  assert.deepEqual(s.clicks, []);
});

test("modal exception never permits other dialogs or CAPTCHA", () => {
  const dangerBody = source.slice(source.indexOf("  function danger("),
    source.indexOf("  function dispatchClickEvents("));
  const allowed = { matches: () => true };
  const other = { matches: () => true };
  const captcha = { matches: () => false };
  let elements = [allowed];
  const check = new Function("document", "navigator", "location", "powerDialog",
    `const power={}, initialURL="game", visible=()=>true, CAPTCHA_SELECTOR='iframe[src*="captcha"]', DIALOG_WAIT="Có hộp thoại hoặc CAPTCHA; hãy xử lý thủ công.";
     const errorDialogSnapshot = () => { const all = document.querySelectorAll('dialog'); return { hasCaptchaEl: all.some(el => !el.matches()), allDialogs: all }; };
     ${dangerBody} return danger;`)({
    hidden: false,
    querySelectorAll: selector => selector.includes('role="alert"') ? [] : elements,
  }, { onLine: true }, { href: "game" }, () => allowed);
  assert.equal(check(), "");
  elements = [allowed, other];
  assert.match(check(), /hộp thoại/);
  elements = [allowed, captcha];
  assert.match(check(), /hộp thoại|CAPTCHA/);
});

test("legacy recovering trees without name are recognized only by their own stump", () => {
  const resourceIDBody = source.slice(source.indexOf("  function resourceID("),
    source.indexOf("  function fingerprint("));
  const adapterBody = source.slice(source.indexOf("  function recoveringTreeID("),
    source.indexOf("  function powerStatus("));
  const identify = new Function(`${resourceIDBody} ${adapterBody} return recoveringTreeID;`)();
  const trees = { 1: { wood: { choppedAt: 123 } } };
  const f = {
    memoizedProps: { timeLeft: 120, island: {}, season: "spring" },
    return: { memoizedProps: { id: "1" } },
    child: { memoizedProps: { src: "https://assets/resources/tree/spring_stump.png" } },
  };
  assert.equal(identify(f, trees), "1");
  f.child.memoizedProps.src = "https://assets/resources/stone.png";
  assert.equal(identify(f, trees), null);
  f.memoizedProps.name = "Tree";
  assert.equal(identify(f, trees), "1");
  f.memoizedProps.timeLeft = 0;
  assert.equal(identify(f, trees), null);
  f.memoizedProps.timeLeft = 120;
  f.memoizedProps.name = "Stone";
  assert.equal(identify(f, trees), null);
});

test("icon resolves to its React clickable parent and ignores decorative lightning", () => {
  const body = source.slice(source.indexOf("  function clickableElement("),
    source.indexOf("  const seedControls ="));
  const document = { body: {} };
  const resolve = new Function("document", `${body} return clickableElement;`)(document);
  const button = { matches: () => false, parentElement: document.body,
    __reactProps$test: { onClick: () => {} } };
  const image = { matches: () => false, parentElement: button };
  assert.equal(resolve(image), button);
  delete button.__reactProps$test.onClick;
  assert.equal(resolve(image), null);
  button.matches = selector => selector.includes("disabled");
  assert.equal(resolve(image), null);
});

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

test("Tree Blitz uses dynamic 75% recovery threshold for boosted trees and ignores unplaced trees", () => {
  const s = setup();
  const choppedAt = 1000 + 24 * 3600000 - 900 * 1000;
  // Placed tree with Foreman Beaver (baseDurationMs = 60m = 3600s -> 75% = 2700s) + 1 unplaced tree in inventory.
  s.game.trees = {
    1: { x: 2, y: 3, wood: { choppedAt, baseDurationMs: 3600 * 1000 } },
    2: { wood: { choppedAt: 0 } },
  };
  s.recoveringTrees.set("1", 2400); // 40m < 45m -> blocked
  assert.equal(s.tick(), false);
  assert.deepEqual(s.clicks, []);
  s.recoveringTrees.set("1", 2700); // 45m >= 45m -> triggers, ignoring unplaced tree #2
  assert.equal(s.tick(), true);
  assert.deepEqual(s.clicks, ["open"]);
});

test("Tree Blitz respects 2x Totem window (30m full recovery -> 22.5m threshold)", () => {
  const s = setup();
  const choppedAt = 1000 + 24 * 3600000 - 400 * 1000;
  const phaserTreeReadyAt = tree => tree.wood.choppedAt + 1800 * 1000; // 30m total with Beaver + Totem
  const fn = new Function("phaserTreeReadyAt", `${body} return allTreesChopped;`)(phaserTreeReadyAt);
  const game = { trees: { 1: { x: 1, y: 1, wood: { choppedAt, baseDurationMs: 3600 * 1000 } } } };
  assert.equal(fn(game, new Map([["1", 1300]])), false); // 21.6m < 22.5m
  assert.equal(fn(game, new Map([["1", 1400]])), true);  // 23.3m >= 22.5m
});

test("direct skill.used dispatch binds bridge `this`, verifies timestamp, and skips DOM modal", () => {
  let now = 1000 + 24 * 3600000;
  const dispatched = [], clicks = [];
  const bridge = {
    tag: "live-bridge",
    dispatch(evt) {
      assert.equal(this, bridge);
      dispatched.push(evt);
    },
  };
  const game = {
    trees: { 1: { x: 1, y: 1, wood: { choppedAt: now - 300000, baseDurationMs: 3600 * 1000 } } },
    bumpkin: { skills: { "Tree Blitz": 1 }, previousPowerUseAt: {} },
  };
  const deps = {
    uiEl: id => ({ checked: id !== "auto-recover" }),
    SUPPORTED_POWER_SKILLS: ["Instant Growth", "Tree Blitz", "Salt Surge"],
    powerSkillSelections: { "Tree Blitz": true },
    renderPowerSkills: () => {},
    enabled: { wood: true },
    Date: { now: () => now },
    log: () => {},
    powerStatus: () => {},
    gameBridge: () => bridge,
    powerOpener: () => { clicks.push("open"); return { icon: {}, opener: { id: "open" } }; },
    powerAlertVisible: () => true,
    powerClick: () => { clicks.push("click"); return true; },
    stop: () => { throw new Error("unexpected stop"); },
  };
  const tick = new Function(...Object.keys(deps),
    `let power=null, nextPowerCheck=0, pending=null, saving=null; ${body} return tickPower;`)(...Object.values(deps));
  assert.equal(tick(game, new Map(), new Map([["1", 3000]])), true);
  assert.deepEqual(dispatched, [{ type: "skill.used", skill: "Tree Blitz" }]);
  assert.deepEqual(clicks, []);
  game.bumpkin.previousPowerUseAt["Tree Blitz"] = now + 1;
  assert.equal(tick(game, new Map(), new Map([["1", 3000]])), true);
  assert.equal(dispatched.length, 1);
});

test("new Power Skills default unchecked and enforce anti-waste guards when opted in", () => {
  let now = 1000 + 120 * 3600000;
  const dispatched = [];
  const bridge = { dispatch: evt => dispatched.push(evt) };
  const skillsList = [
    "Instant Growth", "Tree Blitz", "Salt Surge", "Barnyard Rouse",
    "Petal Blessed", "Instant Gratification", "Greenhouse Guru", "Grease Lightning",
  ];
  function runWith(game, selections, candidates = new Map(), toggles = {}) {
    dispatched.length = 0;
    const deps = {
      uiEl: id => ({ checked: toggles[id] ?? (id === "power") }),
      SUPPORTED_POWER_SKILLS: skillsList,
      powerSkillSelections: selections,
      renderPowerSkills: () => {},
      enabled: { wood: true, crop: true },
      Date: { now: () => now },
      log: () => {},
      powerStatus: () => {},
      gameBridge: () => bridge,
      stop: () => {},
    };
    const tick = new Function(...Object.keys(deps),
      `let power=null, nextPowerCheck=0, pending=null, saving=null; ${body} return tickPower;`)(...Object.values(deps));
    tick(game, candidates, new Map());
    return [...dispatched];
  }

  // New skill (Salt Surge) defaults OFF when not in powerSkillSelections
  const saltGame = {
    bumpkin: { skills: { "Salt Surge": 1 }, previousPowerUseAt: {} },
    inventory: { "Salt Rake": 5 },
    saltFarm: { nodes: { 0: { salt: { storedCharges: 0, nextChargeAt: now + 3600000 } } } },
  };
  assert.deepEqual(runWith(saltGame, {}), []);

  // Salt Surge waits when auto-rake is ON and a node still has ready charges
  const saltReadyGame = {
    ...saltGame,
    saltFarm: { nodes: { 0: { salt: { storedCharges: 1, nextChargeAt: now + 3600000 } } } },
  };
  assert.deepEqual(runWith(saltReadyGame, { "Salt Surge": true }, new Map(), { power: true, "auto-salt-node": true }), []);
  // Fires once all nodes have 0 ready charges
  assert.deepEqual(runWith(saltGame, { "Salt Surge": true }, new Map(), { power: true, "auto-salt-node": true }), [
    { type: "skill.used", skill: "Salt Surge" },
  ]);

  // Instant Growth waits while crop harvest/plant candidates exist, fires when growing crop present
  const cropGame = {
    bumpkin: { skills: { "Instant Growth": 1 }, previousPowerUseAt: {} },
    crops: { 1: { x: 1, y: 1, crop: { name: "Wheat", plantedAt: now - 1000 } } },
  };
  assert.deepEqual(runWith(cropGame, { "Instant Growth": true }, new Map([["crop:1", { kind: "crop", action: "trồng" }]])), []);
  assert.deepEqual(runWith(cropGame, { "Instant Growth": true }, new Map()), [
    { type: "skill.used", skill: "Instant Growth" },
  ]);

  // Instant Gratification requires an active cooking recipe
  const cookIdle = {
    bumpkin: { skills: { "Instant Gratification": 1 }, previousPowerUseAt: {} },
    buildings: { "Fire Pit": [{ coordinates: { x: 0, y: 0 }, crafting: [{ readyAt: now - 1000 }] }] },
  };
  assert.deepEqual(runWith(cookIdle, { "Instant Gratification": true }), []);
  cookIdle.buildings["Fire Pit"][0].crafting[0].readyAt = now + 60000;
  assert.deepEqual(runWith(cookIdle, { "Instant Gratification": true }), [
    { type: "skill.used", skill: "Instant Gratification" },
  ]);

  // Barnyard Rouse requires a sleeping animal
  const animalAwake = {
    bumpkin: { skills: { "Barnyard Rouse": 1 }, previousPowerUseAt: {} },
    henHouse: { animals: { 1: { awakeAt: now - 1000 } } },
  };
  assert.deepEqual(runWith(animalAwake, { "Barnyard Rouse": true }), []);
  animalAwake.henHouse.animals[1].awakeAt = now + 3600000;
  assert.deepEqual(runWith(animalAwake, { "Barnyard Rouse": true }), [
    { type: "skill.used", skill: "Barnyard Rouse" },
  ]);
});

test("direct dispatch falls back to gameContext(nodes).gameService.send with bound this", () => {
  let now = 1000 + 24 * 3600000;
  const sent = [];
  const gameService = {
    tag: "xstate-service",
    send(evt) {
      assert.equal(this, gameService);
      sent.push(evt);
    },
  };
  const game = {
    trees: { 1: { x: 1, y: 1, wood: { choppedAt: now - 300000, baseDurationMs: 3600 * 1000 } } },
    bumpkin: { skills: { "Tree Blitz": 1 }, previousPowerUseAt: {} },
  };
  const deps = {
    uiEl: id => ({ checked: id !== "auto-recover" }),
    SUPPORTED_POWER_SKILLS: ["Tree Blitz"],
    powerSkillSelections: { "Tree Blitz": true },
    renderPowerSkills: () => {},
    enabled: { wood: true },
    Date: { now: () => now },
    log: () => {},
    powerStatus: () => {},
    gameBridge: () => null,
    gameContext: () => ({ gameService }),
    stop: () => { throw new Error("unexpected stop"); },
  };
  const tick = new Function(...Object.keys(deps),
    `let power=null, nextPowerCheck=0, pending=null, saving=null; ${body} return tickPower;`)(...Object.values(deps));
  assert.equal(tick(game, new Map(), new Map([["1", 3000]])), true);
  assert.deepEqual(sent, [{ type: "skill.used", skill: "Tree Blitz" }]);
});

test("renderPowerSkills renders all 8 skills, sorts unlocked first, disables locked, and formats cooldowns", () => {
  const renderBody = source.slice(
    source.indexOf("  function renderPowerSkills("),
    source.indexOf("  function clickableElement("),
  );
  const readyBody = source.slice(
    source.indexOf("  function powerReadyAt("),
    source.indexOf("  function tickPower("),
  );
  function makeEl(tag) {
    const el = {
      tag, dataset: {}, className: "", children: [], textContent: "",
      checked: false, disabled: false,
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren(...nodes) { this.children = [...nodes]; },
      addEventListener() {},
      querySelector(sel) {
        const cls = sel.slice(1);
        const walk = node => {
          if (node.className && node.className.split(/\s+/).includes(cls)) return node;
          for (const c of node.children || []) { const hit = walk(c); if (hit) return hit; }
          return null;
        };
        return walk(this);
      },
    };
    return el;
  }
  const list = makeEl("div");
  const now = 1000 + 200 * 3600000;
  const skillsList = [
    "Instant Growth", "Tree Blitz", "Salt Surge", "Barnyard Rouse",
    "Petal Blessed", "Instant Gratification", "Greenhouse Guru", "Grease Lightning",
  ];
  const fn = new Function("uiEl", "SUPPORTED_POWER_SKILLS", "powerSkillSelections", "document", "saveSettings", "Date",
    `${readyBody} ${renderBody} return renderPowerSkills;`)(
    id => id === "power-skills-list" ? list : { hidden: false },
    skillsList,
    { "Instant Growth": true, "Tree Blitz": true, "Salt Surge": false },
    { hidden: false, createElement: makeEl },
    () => {},
    { now: () => now },
  );
  const game = {
    bumpkin: {
      skills: { "Tree Blitz": 1, "Salt Surge": 1 },
      previousPowerUseAt: { "Tree Blitz": 0, "Salt Surge": now - 2 * 3600000 }, // Tree Blitz ready, Salt Surge 70h left
    },
  };
  fn(["Tree Blitz", "Salt Surge"], game, true);
  assert.equal(list.children.length, 8);
  assert.equal(list.children[0].dataset.powerSkillCard, "Tree Blitz");
  assert.equal(list.children[1].dataset.powerSkillCard, "Salt Surge");
  assert.equal(list.children[0].children[0].disabled, false);
  assert.equal(list.children[0].children[0].checked, true);
  assert.equal(list.children[1].children[0].disabled, false);
  assert.equal(list.children[1].children[0].checked, false);
  assert.equal(list.children[2].children[0].disabled, true);
  assert.equal(list.children[2].className, "ps-locked");
  assert.equal(list.children[0].querySelector(".ps-meta").textContent, "Sẵn sàng");
  assert.equal(list.children[0].querySelector(".ps-meta").className, "ps-meta ready");
  assert.equal(list.children[1].querySelector(".ps-meta").textContent, "Còn 2n 22g");
  assert.equal(list.children[1].querySelector(".ps-meta").className, "ps-meta cd");
  assert.equal(list.children[2].querySelector(".ps-meta").textContent, "Chưa mở khóa");
});

test("Tree Blitz uses multiplier-weighted average >= 75% for staggered trees, reports live %, and still blocks ready trees", () => {
  const now = 1000 + 24 * 3600000;
  const choppedAt = now - 600 * 1000;
  const statuses = [];
  const clicks = [];
  const deps = {
    ui: { querySelector: () => ({ checked: true }) },
    uiEl: id => ({ checked: id === "auto-recover" ? false : true }),
    SUPPORTED_POWER_SKILLS: ["Tree Blitz"],
    powerSkillSelections: { "Tree Blitz": true },
    renderPowerSkills: () => {},
    suspendDialogClosing: () => {},
    restoreDialogClosing: () => {},
    powerReadyAt: () => 0,
    powerOpener: () => ({ icon: {}, opener: { id: "open" } }),
    powerAlertVisible: () => true,
    enabled: { wood: true },
    Date: { now: () => now },
    visible: () => true, hitPoint: () => true, log: () => {},
    powerStatus: msg => statuses.push(msg),
    powerClick: el => { clicks.push(el.id); return true; },
    stop: () => {},
  };
  const makeRunner = () => new Function(...Object.keys(deps),
    `let power=null, nextPowerCheck=0, pending=null, saving=null;
     const failures=new Map(); ${body} return { tickPower, allTreesChopped };`)(...Object.values(deps));

  const mkTree = (x, y, multiplier = 1) => ({ x, y, multiplier, wood: { choppedAt, baseDurationMs: 3600 * 1000 } });

  // 1. Staggered trees with avg >= 75% (58m, 55m, 50m, 18m -> 75.4%) trigger even with 18m tree
  const r1 = makeRunner();
  const g1 = {
    trees: { 1: mkTree(1, 1), 2: mkTree(2, 1), 3: mkTree(3, 1), 4: mkTree(4, 1) },
    bumpkin: { skills: { "Tree Blitz": 1 }, previousPowerUseAt: {} },
  };
  const rec1 = new Map([["1", 58 * 60], ["2", 55 * 60], ["3", 50 * 60], ["4", 18 * 60]]);
  assert.equal(r1.allTreesChopped(g1, rec1), true);
  assert.equal(r1.tickPower(g1, new Map(), rec1), true);
  assert.deepEqual(clicks, ["open"]);

  // 2. Staggered trees with avg < 75% (50m, 45m, 30m, 5m -> 54%) block and report live %
  clicks.length = 0;
  statuses.length = 0;
  const r2 = makeRunner();
  const rec2 = new Map([["1", 50 * 60], ["2", 45 * 60], ["3", 30 * 60], ["4", 5 * 60]]);
  assert.equal(r2.allTreesChopped(g1, rec2), false);
  assert.equal(r2.tickPower(g1, new Map(), rec2), false);
  assert.deepEqual(clicks, []);
  assert.match(statuses.at(-1), /54%\/75%/);

  // 3. Tier 3 tree (multiplier 4) at 95% + Tier 1 tree (multiplier 1) at 20% -> weighted avg 80% >= 75%
  const r3 = makeRunner();
  const g3 = {
    trees: { 1: mkTree(1, 1, 4), 2: mkTree(2, 1, 1) },
    bumpkin: { skills: { "Tree Blitz": 1 }, previousPowerUseAt: {} },
  };
  const rec3 = new Map([["1", 57 * 60], ["2", 12 * 60]]);
  assert.equal(r3.allTreesChopped(g3, rec3), true);
  assert.equal(r3.tickPower(g3, new Map(), rec3), true);
  assert.deepEqual(clicks, ["open"]);

  // 4. Any placed tree not recovering (0s or missing) blocks even when other trees are 100%
  clicks.length = 0;
  const r4 = makeRunner();
  const rec4Missing = new Map([["1", 60 * 60], ["2", 60 * 60], ["3", 60 * 60]]);
  assert.equal(r4.allTreesChopped(g1, rec4Missing), false);
  assert.equal(r4.tickPower(g1, new Map(), rec4Missing), false);
  const rec4Zero = new Map([["1", 60 * 60], ["2", 60 * 60], ["3", 60 * 60], ["4", 0]]);
  assert.equal(r4.allTreesChopped(g1, rec4Zero), false);
  assert.deepEqual(clicks, []);
});

test("006-US3: Petal Blessed, Greenhouse Guru, and Grease Lightning use synced boost windows", () => {
  const boostSlice = source.slice(
    source.indexOf("  function randomCropId("),
    source.indexOf("  function phaserPlotWeatherLocked(")
  );
  const t0 = 500_000_000;
  const runSkill = (skillName, game, now) => {
    const dispatched = [];
    const deps = {
      ui: { querySelector: () => ({ checked: true }) },
      uiEl: id => ({ checked: id !== "flower-plant" && id !== "auto-recover" }),
      SUPPORTED_POWER_SKILLS: [skillName],
      powerSkillSelections: { [skillName]: true },
      renderPowerSkills: () => {},
      suspendDialogClosing: () => {},
      restoreDialogClosing: () => {},
      powerReadyAt: () => 0,
      gameBridge: () => ({ dispatch: evt => dispatched.push(evt) }),
      enabled: {},
      Date: { now: () => now, UTC: Date.UTC },
      visible: () => true, hitPoint: () => true, log: () => {},
      powerStatus: () => {},
      stop: () => {},
    };
    const tick = new Function(...Object.keys(deps),
      `${boostSlice}\nlet power=null, nextPowerCheck=0, pending=null, saving=null;
       const failures=new Map(); ${body} return tickPower;`)(...Object.values(deps));
    tick(game, new Map(), new Map());
    return dispatched;
  };

  // 1. Petal Blessed: Super Totem MUST NOT speed up flowers (still growing at 70s of 100s)
  const flowerTotemGame = {
    collectibles: { "Super Totem": [{ coordinates: { x: 0, y: 0 }, createdAt: t0 }] },
    flowers: { flowerBeds: { 1: { x: 1, y: 1, flower: { name: "Red Pansy", plantedAt: t0, baseDurationMs: 100_000 } } } },
    bumpkin: { skills: { "Petal Blessed": 1 }, previousPowerUseAt: {} },
  };
  assert.equal(runSkill("Petal Blessed", flowerTotemGame, t0 + 70_000).length, 1);

  // Petal Blessed: Moth Shrine (1.35x) finishes 135s flower at 100s -> at 101s flower is ready -> do NOT fire
  const flowerMothGame = {
    collectibles: { "Moth Shrine": [{ coordinates: { x: 0, y: 0 }, createdAt: t0 }] },
    flowers: { flowerBeds: { 1: { x: 1, y: 1, flower: { name: "Red Pansy", plantedAt: t0, baseDurationMs: 135_000 } } } },
    bumpkin: { skills: { "Petal Blessed": 1 }, previousPowerUseAt: {} },
  };
  assert.equal(runSkill("Petal Blessed", flowerMothGame, t0 + 101_000).length, 0);

  // 2. Greenhouse Guru: Tortoise Shrine (1.5x) + Super Totem (2x) = 3x -> 300s Rice finishes at 100s
  const ghGame = {
    collectibles: {
      "Super Totem": [{ coordinates: { x: 0, y: 0 }, createdAt: t0 }],
      "Tortoise Shrine": [{ coordinates: { x: 1, y: 0 }, createdAt: t0 }],
    },
    greenhouse: { pots: { 1: { plant: { name: "Rice", plantedAt: t0, baseDurationMs: 300_000 } } } },
    bumpkin: { skills: { "Greenhouse Guru": 1 }, previousPowerUseAt: {} },
  };
  assert.equal(runSkill("Greenhouse Guru", ghGame, t0 + 90_000).length, 1);
  assert.equal(runSkill("Greenhouse Guru", ghGame, t0 + 101_000).length, 0);

  // Greenhouse Guru: Grape with Orchard Hourglass (1.35x) + Greenhouse Glow (1.25x) = 1.6875x
  const ghGrapeGame = {
    collectibles: { "Orchard Hourglass": [{ coordinates: { x: 0, y: 0 }, createdAt: t0 }] },
    greenhouse: {
      pots: {
        1: {
          plant: { name: "Grape", plantedAt: t0, baseDurationMs: 168_750 },
          fertiliser: { name: "Greenhouse Glow", fertilisedAt: t0 },
        },
      },
    },
    bumpkin: { skills: { "Greenhouse Guru": 1 }, previousPowerUseAt: {} },
  };
  assert.equal(runSkill("Greenhouse Guru", ghGrapeGame, t0 + 99_000).length, 1);
  assert.equal(runSkill("Greenhouse Guru", ghGrapeGame, t0 + 101_000).length, 0);

  // 3. Grease Lightning: Golden Shrine proxies Stag Shrine (1.35x) -> 135s oil finishes at 100s
  const oilGame = {
    collectibles: { "Golden Shrine": [{ coordinates: { x: 0, y: 0 }, placedAt: t0 }] },
    oilReserves: { 1: { x: 1, y: 1, oil: { drilledAt: t0, baseDurationMs: 135_000 } } },
    bumpkin: { skills: { "Grease Lightning": 1 }, previousPowerUseAt: {} },
  };
  assert.equal(runSkill("Grease Lightning", oilGame, t0 + 95_000).length, 1);
  assert.equal(runSkill("Grease Lightning", oilGame, t0 + 101_000).length, 0);

  // Grease Lightning: Flood (0.5x) extends 100s oil to 200s -> still refilling at 150s
  const oilFloodGame = {
    collectibles: {},
    weather: { forecast: [{ name: "flood", startAt: t0, endAt: t0 + 500_000 }] },
    oilReserves: { 1: { x: 1, y: 1, oil: { drilledAt: t0, baseDurationMs: 100_000 } } },
    bumpkin: { skills: { "Grease Lightning": 1 }, previousPowerUseAt: {} },
  };
  assert.equal(runSkill("Grease Lightning", oilFloodGame, t0 + 150_000).length, 1);
});

test("010-US2: tickPower checks real DOM IDs for Salt Surge (incl. Ascended Idol), Barnyard Rouse (henHouse only) & Petal Blessed", () => {
  const now = 1000 + 200 * 3600000;
  function runWith(skill, game, toggles = {}, enabledMap = {}) {
    const dispatched = [];
    const deps = {
      uiEl: id => ({ checked: Boolean(toggles[id] ?? (id === "power")) }),
      SUPPORTED_POWER_SKILLS: [skill],
      powerSkillSelections: { [skill]: true },
      renderPowerSkills: () => {},
      enabled: enabledMap,
      Date: { now: () => now },
      log: () => {},
      powerStatus: () => {},
      gameBridge: () => ({ dispatch: evt => dispatched.push(evt) }),
      stop: () => {},
    };
    const tick = new Function(...Object.keys(deps),
      `let power=null, nextPowerCheck=0, pending=null, saving=null; ${body} return tickPower;`)(...Object.values(deps));
    tick(game, new Map(), new Map());
    return dispatched;
  }

  // Salt Surge: with Ascended Idol placed in home.collectibles and 0 Salt Rakes, still waits for ready salt node
  const saltIdolGame = {
    bumpkin: { skills: { "Salt Surge": 1 }, previousPowerUseAt: {} },
    inventory: { "Salt Rake": 0 },
    home: { collectibles: { "Ascended Idol": [{ coordinates: { x: 1, y: 1 }, readyAt: 0 }] } },
    saltFarm: { nodes: { 0: { salt: { storedCharges: 1, nextChargeAt: now + 3600000 } } } },
  };
  assert.equal(runWith("Salt Surge", saltIdolGame, { power: true, "auto-salt-node": true }).length, 0);
  saltIdolGame.saltFarm.nodes[0].salt.storedCharges = 0;
  assert.equal(runWith("Salt Surge", saltIdolGame, { power: true, "auto-salt-node": true }).length, 1);

  // Barnyard Rouse: waits for awake henHouse chicken when auto-hen is ON, but is NOT blocked by awake Barn animal
  const henGame = {
    bumpkin: { skills: { "Barnyard Rouse": 1 }, previousPowerUseAt: {} },
    henHouse: { animals: { 1: { awakeAt: now + 3600000 }, 2: { awakeAt: now - 1000, state: "idle" } } },
    barn: { animals: { 10: { awakeAt: now - 1000, state: "idle" } } },
  };
  assert.equal(runWith("Barnyard Rouse", henGame, { power: true, "auto-hen": true }).length, 0);
  henGame.henHouse.animals[2].awakeAt = now + 3600000;
  assert.equal(runWith("Barnyard Rouse", henGame, { power: true, "auto-hen": true }).length, 1);

  // Petal Blessed: waits when auto-flower + auto-plant-flower are ON and a bed is empty
  const flowerGame = {
    bumpkin: { skills: { "Petal Blessed": 1 }, previousPowerUseAt: {} },
    flowers: {
      flowerBeds: {
        1: { x: 0, y: 0, flower: { name: "Red Pansy", plantedAt: now - 1000, baseDurationMs: 86400000 } },
        2: { x: 1, y: 0 },
      },
    },
  };
  assert.equal(runWith("Petal Blessed", flowerGame, { power: true, "auto-flower": true, "auto-plant-flower": true }).length, 0);
  flowerGame.flowers.flowerBeds[2].flower = { name: "Red Pansy", plantedAt: now - 1000, baseDurationMs: 86400000 };
  assert.equal(runWith("Petal Blessed", flowerGame, { power: true, "auto-flower": true, "auto-plant-flower": true }).length, 1);
});

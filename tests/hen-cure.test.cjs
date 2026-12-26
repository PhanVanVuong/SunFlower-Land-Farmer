const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const assert = require("node:assert/strict");

const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, "utf8");
const scheduleBody = source.slice(
  source.indexOf("  function henAwakeAt("),
  source.indexOf("  function henFeedShortfall(")
);
const tickBody = source.slice(
  source.indexOf("  function tickHen(startGame"),
  source.indexOf("  let cookingTask =")
);

test("henSchedule marks ready for sick chicken only when hen-cure is enabled and Barn Delight is owned", () => {
  const controls = {
    "hen-care": { checked: false },
    "hen-feed": { checked: false },
    "hen-collect": { checked: false },
    "hen-cure": { checked: false },
    "hen-timing-status": { textContent: "" },
  };
  const schedule = new Function(
    "uiEl",
    `const henTools=new Set(['Brush']), henBlockedMeals=new Map(); ${scheduleBody}; return henSchedule;`
  )(id => controls[id]);

  const game = {
    inventory: { "Barn Delight": 0 },
    henHouse: { animals: { 1: { state: "sick", asleepAt: 1000, awakeAt: 999999999 } } },
  };
  assert.equal(schedule(game, 2000).ready, false);
  controls["hen-cure"].checked = true;
  assert.equal(schedule(game, 2000).ready, false);
  game.inventory["Barn Delight"] = 1;
  assert.equal(schedule(game, 2000).ready, true);
});

test("tickHen selects Barn Delight and cures sick chicken inside Hen House", () => {
  const shortcuts = [];
  const clicks = [];
  const controls = {
    "auto-hen": { checked: true },
    "hen-care": { checked: false },
    "hen-feed": { checked: false },
    "hen-collect": { checked: false },
    "hen-cure": { checked: true },
  };
  const game = {
    inventory: { "Barn Delight": 1 },
    henHouse: { animals: { 1: { state: "sick", asleepAt: 1000, awakeAt: 999999999 } } },
  };
  let selectedItem = "";
  const img = { alt: "Sick Chicken" };
  const cell = {
    querySelector: sel => (sel.includes("Chicken") || sel === "img" ? img : null),
    contains: el => el === img,
  };
  const nodes = [
    { memoizedProps: { id: "1", disabled: false } },
  ];
  const deps = {
    uiEl: id => controls[id],
    HTMLElement: class {},
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [] }),
    fibers: () => nodes,
    reactRoot: () => null,
    gameContext: () => ({
      selectedItem,
      shortcutItem: item => { shortcuts.push(item); selectedItem = item; },
      gameService: { getSnapshot: () => ({ matches: s => s === "playing", context: { state: game } }) },
    }),
    location: { hash: "#/hen-house", pathname: "", href: "https://sunflower-land.com/#/hen-house" },
    document: { getElementById: id => (id === "chicken-1" ? cell : null) },
    visible: () => true,
    clickableElement: el => el,
    compostClick: el => { clicks.push(el); return true; },
    fingerprint: JSON.stringify,
    henInterval: () => 0,
    henAwakeAt: () => 999999999,
    henCareAt: () => Infinity,
    henTools: new Set(["Petting Hand", "Brush", "Music Box"]),
    henFoods: new Set(["Kernel Blend", "Hay", "NutriBarley", "Mixed Grain"]),
    henFoodControls: {},
    resourceID: () => "1",
    powerButton: () => null,
    tickSave: () => false,
    log: () => {},
    stop: msg => assert.fail(`Unexpected stop: ${msg}`),
    status: { textContent: "" },
  };

  const api = new Function(
    ...Object.keys(deps),
    `let henTask = { stage: 'work', at: 0, home: 'home', pending: null, skipped: new Set() }, nextHenCheck = 0, initialURL = 'home', lastMapBoard = null;
     ${tickBody}
     return { tick: tickHen, getTask: () => henTask };`
  )(...Object.values(deps));

  // Tick 1: selects Barn Delight
  assert.equal(api.tick(game), true);
  assert.deepEqual(shortcuts, ["Barn Delight"]);
  assert.equal(clicks.length, 0);

  // Tick 2: clicks sick chicken
  assert.equal(api.tick(game), true);
  assert.deepEqual(clicks, [img]);
  assert.equal(api.getTask().pending.mode, "sick");

  // Tick 3: state changes -> confirmed
  game.henHouse.animals[1].state = "idle";
  assert.equal(api.tick(game), true);
  assert.equal(api.getTask().pending, null);
});

test("henBountyMatch sells closest sick chicken >= deal.level within maxDiff, prefers Tickets over Coins, and auto-buys replacement", () => {
  const sent = [];
  const controls = {
    "auto-hen": { checked: true },
    "hen-care": { checked: false },
    "hen-feed": { checked: false },
    "hen-collect": { checked: false },
    "hen-cure": { checked: false },
    "hen-bounty-ticket": { checked: true },
    "hen-bounty-coins": { checked: true },
    "hen-auto-buy": { checked: true },
    "hen-bounty-max-diff": { value: "2" },
    "hen-timing-status": { textContent: "" },
    "hen-bounty-status": { textContent: "" },
  };
  const now = 100000;
  const game = {
    coins: 200,
    inventory: {},
    henHouse: {
      level: 1, // capacity 10
      animals: {
        healthy5: { type: "Chicken", state: "idle", experience: 480, awakeAt: 0 }, // Lv5 healthy -> ignored
        sick3: { type: "Chicken", state: "sick", experience: 240, awakeAt: 0 }, // Lv3 sick -> too low for Lv4
        sick5: { type: "Chicken", state: "sick", experience: 480, awakeAt: 0 }, // Lv5 sick -> matches Lv4 (diff 1)
        sick9: { type: "Chicken", state: "sick", experience: 1200, awakeAt: 0 }, // Lv9 sick -> diff 5 > maxDiff 2
      },
    },
    bounties: {
      requests: [
        { id: "c1", name: "Chicken", level: 4, coins: 500 },
        { id: "t1", name: "Chicken", level: 4, items: { "Duende Cap": 6 } },
      ],
      completed: [],
    },
  };
  const deps = {
    uiEl: id => controls[id],
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [] }),
    fibers: () => [],
    reactRoot: () => null,
    gameContext: () => ({
      gameService: {
        getSnapshot: () => ({ matches: s => s === "playing", context: { state: game, actions: [{ type: "animal.sold" }] } }),
        send: evt => sent.push(evt),
      },
    }),
    location: { hash: "", pathname: "/", href: "https://sunflower-land.com/" },
    log: () => {},
    stop: msg => assert.fail(`Unexpected stop: ${msg}`),
    status: { textContent: "" },
    fingerprint: JSON.stringify,
  };
  const api = new Function(
    ...Object.keys(deps),
    `let henTask = null, nextHenCheck = 0, activeKind = null, pending = null, preparedTarget = null, power = null, saving = null, compostTask = null, honeyTask = null, itemSelection = null, _snapTick = 0;
     const henTools = new Set(), henBlockedMeals = new Map();
     ${scheduleBody}
     ${tickBody}
     return { henBountyMatch, henCanAutoBuy, henCapacity, tickHen, task: () => henTask, clearSave: () => { saving = null; } };`
  )(...Object.values(deps));

  assert.equal(api.henCapacity(game), 10);
  const match = api.henBountyMatch(game, now);
  assert.equal(match.deal.id, "t1"); // Tickets before Coins
  assert.equal(match.animalId, "sick5"); // Closest sick chicken >= Lv4 within maxDiff=2

  // Tick 1: sends animal.sold for t1 + sick5
  assert.equal(api.tickHen(game), true);
  assert.deepEqual(sent[0], { type: "animal.sold", requestId: "t1", animalId: "sick5" });

  // Confirm sale -> deletes sick5 & records completion
  delete game.henHouse.animals.sick5;
  game.bounties.completed.push({ id: "t1", soldAt: now });
  assert.equal(api.tickHen(), true);
  assert.equal(api.task(), null);
  api.clearSave();

  // No more matching sick chickens (sick3 too low, sick9 exceeds maxDiff=2) -> auto-buy Chicken since 3 < 10 capacity & 200 >= 50 coins
  assert.equal(api.henBountyMatch(game, now), null);
  assert.equal(api.henCanAutoBuy(game), true);
  assert.equal(api.tickHen(game), true);
  assert.equal(sent[1].type, "animal.bought");
  assert.equal(sent[1].animal, "Chicken");
});

test("007-US2: henSchedule honors Oracle Syringe (0) and Medic Apron (0.5) Barn Delight cure cost", () => {
  const controls = {
    "hen-care": { checked: false },
    "hen-feed": { checked: false },
    "hen-collect": { checked: false },
    "hen-cure": { checked: true },
    "hen-timing-status": { textContent: "" },
  };
  const schedule = new Function(
    "uiEl",
    `const henTools=new Set(['Brush']), henBlockedMeals=new Map(); ${scheduleBody}; return henSchedule;`
  )(id => controls[id]);

  // Oracle Syringe -> 0 Barn Delight required
  const gSyringe = {
    inventory: { "Barn Delight": 0 },
    bumpkin: { equipped: { tool: "Oracle Syringe" } },
    henHouse: { animals: { 1: { state: "sick", asleepAt: 1000, awakeAt: 999999999 } } },
  };
  assert.equal(schedule(gSyringe, 2000).ready, true);

  // Medic Apron -> 0.5 Barn Delight required
  const gApronLow = {
    inventory: { "Barn Delight": 0.25 },
    bumpkin: { equipped: { coat: "Medic Apron" } },
    henHouse: { animals: { 1: { state: "sick", asleepAt: 1000, awakeAt: 999999999 } } },
  };
  assert.equal(schedule(gApronLow, 2000).ready, false);
  gApronLow.inventory["Barn Delight"] = 0.5;
  assert.equal(schedule(gApronLow, 2000).ready, true);
});

test("007-US3: henSchedule tracks sleeping sick Bounty awakeAt and tickHen._cooldownUntil separates clean exit (0s) from skipped exit (60s)", () => {
  let now = 100_000;
  const controls = {
    "auto-hen": { checked: true },
    "hen-care": { checked: false },
    "hen-feed": { checked: true },
    "hen-collect": { checked: false },
    "hen-cure": { checked: false },
    "hen-bounty-ticket": { checked: true },
    "hen-bounty-coins": { checked: false },
    "hen-bounty-max-diff": { value: "2" },
    "hen-timing-status": { textContent: "" },
    "hen-bounty-status": { textContent: "" },
  };
  const game = {
    inventory: {},
    henHouse: {
      level: 1,
      animals: {
        sickSleep: { type: "Chicken", state: "sick", experience: 480, asleepAt: 50_000, awakeAt: 150_000 },
      },
    },
    bounties: {
      requests: [{ id: "t1", name: "Chicken", level: 4, items: { "Duende Cap": 6 } }],
      completed: [],
    },
  };
  const deps = {
    uiEl: id => controls[id],
    Date: class FakeDate extends Date { static now() { return now; } },
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [] }),
    fibers: () => [],
    reactRoot: () => null,
    gameContext: () => ({
      gameService: {
        getSnapshot: () => ({ matches: s => s === "playing", context: { state: game, actions: [] } }),
        send: () => {},
      },
    }),
    gameBridge: () => ({ navigateTo: () => {} }),
    location: { hash: "", pathname: "/", href: "https://sunflower-land.com/" },
    document: { querySelectorAll: () => [], querySelector: () => null },
    visible: () => false,
    log: () => {},
    stop: msg => assert.fail(`Unexpected stop: ${msg}`),
    status: { textContent: "" },
    fingerprint: JSON.stringify,
  };
  const api = new Function(
    ...Object.keys(deps),
    `let henTask = null, nextHenCheck = 0, activeKind = null, pending = null, preparedTarget = null, power = null, saving = null, compostTask = null, honeyTask = null, itemSelection = null, initialURL = '', lastMapBoard = null;
     const henTools = new Set(), henBlockedMeals = new Map();
     ${scheduleBody}
     ${tickBody}
     return { henSchedule, tickHen, setTask: t => { henTask = t; }, getTask: () => henTask };`
  )(...Object.values(deps));

  // Sleeping sick Bounty chicken populates next = 150_000 + 1000 & nextKind === "Thức"
  const sched = api.henSchedule(game, now);
  assert.equal(sched.ready, false);
  assert.equal(sched.next, 151_000);
  assert.equal(sched.nextKind, "Thức");

  // Clean exit (skipped.size === 0) clears tickHen._cooldownUntil = 0 -> immediate re-entry 15s later
  api.setTask({ stage: "exit", at: now, home: "/", pending: null, skipped: new Set() });
  assert.equal(api.tickHen(game), true);
  assert.equal(api.getTask(), null);
  assert.equal(api.tickHen._cooldownUntil, 0);

  // Add an awake healthy chicken 15s later -> enters immediately without waiting 60s
  now += 15_000;
  game.henHouse.animals.c2 = { type: "Chicken", state: "idle", experience: 0, asleepAt: 0, awakeAt: 0 };
  assert.equal(api.tickHen(game), true);
  assert.equal(api.getTask()?.stage, "enter");

  // Skipped exit (skipped.size > 0) sets tickHen._cooldownUntil = now + 60000 -> blocks re-entry for 60s
  api.setTask({ stage: "exit", at: now, home: "/", pending: null, skipped: new Set(["c2"]) });
  assert.equal(api.tickHen(game), true);
  assert.equal(api.tickHen._cooldownUntil, now + 60_000);
  now += 30_000;
  assert.equal(api.tickHen(game), false);
  now += 30_000;
  assert.equal(api.tickHen(game), true);
});

test("009-US2: Tornado guard blocks Hen House in henSchedule and tickHen with Vietnamese status", () => {
  const now = 200_000;
  const controls = {
    "auto-hen": { checked: true },
    "hen-care": { checked: false },
    "hen-feed": { checked: true },
    "hen-collect": { checked: false },
    "hen-cure": { checked: false },
    "hen-timing-status": { textContent: "" },
  };
  const game = {
    inventory: { "Kernel Blend": 5 },
    henHouse: {
      level: 1,
      animals: { c1: { type: "Chicken", state: "idle", experience: 0, asleepAt: 0, awakeAt: 0 } },
    },
  };
  const deps = {
    uiEl: id => controls[id],
    Date: class FakeDate extends Date { static now() { return now; } },
    isBuildingTornadoDisabled: (_g, name) => name === "Hen House",
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [] }),
    fibers: () => [],
    reactRoot: () => null,
    gameContext: () => ({ gameService: { getSnapshot: () => ({ matches: s => s === "playing", context: { state: game, actions: [] } }) } }),
    gameBridge: () => ({ navigateTo: () => assert.fail("Must not enter Hen House during Tornado") }),
    location: { hash: "", pathname: "/", href: "https://sunflower-land.com/" },
    document: { querySelectorAll: () => [], querySelector: () => null },
    visible: () => false,
    log: () => {},
    stop: msg => assert.fail(`Unexpected stop: ${msg}`),
    status: { textContent: "" },
    fingerprint: JSON.stringify,
  };
  const api = new Function(
    ...Object.keys(deps),
    `let henTask = null, nextHenCheck = 0, activeKind = null, pending = null, preparedTarget = null, power = null, saving = null, compostTask = null, honeyTask = null, itemSelection = null, initialURL = '', lastMapBoard = null;
     const henTools = new Set(), henBlockedMeals = new Map();
     ${scheduleBody}
     ${tickBody}
     return { henSchedule, tickHen, getTask: () => henTask };`
  )(...Object.values(deps));

  const sched = api.henSchedule(game, now);
  assert.equal(sched.ready, false);
  assert.equal(sched.next, Infinity);
  assert.match(controls["hen-timing-status"].textContent, /Hen House đang bị khóa bởi bão Tornado/);

  assert.equal(api.tickHen(game), false);
  assert.equal(api.getTask(), null);
});

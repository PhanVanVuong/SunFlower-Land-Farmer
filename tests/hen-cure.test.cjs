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

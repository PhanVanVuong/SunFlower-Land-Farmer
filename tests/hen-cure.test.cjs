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

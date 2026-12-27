const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const assert = require("node:assert/strict");

const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, "utf8");
const runnerBody = source.slice(
  source.indexOf("  function taskAdvance("),
  source.indexOf("  const SUPPORTED_POWER_SKILLS =")
);
const saltWorkBody = source.slice(
  source.indexOf("  function saltWork("),
  source.indexOf("  function tickSalt(")
);
const tickSaltBody = source.slice(
  source.indexOf("  function tickSalt("),
  source.indexOf("  let honeyTask =")
);

function makeGame(overrides = {}) {
  return {
    buildings: { "Aging Shed": [{ coordinates: { x: 1, y: 1 }, readyAt: 0 }] },
    agingShed: { level: 1, racks: { aging: [], spice: [] } },
    inventory: { Salt: 20, Tuna: 3 },
    bumpkin: { skills: {} },
    ...overrides,
  };
}

function makeHarness({ autoSalt = false, game = makeGame(), deliverySaltRequest = null, buttonFilter = () => true, tabs = ["agingRack", "spiceRack"] } = {}) {
  const clicks = [];
  const dialog = { querySelectorAll: () => [], textContent: "" };
  const snapshot = { dialogs: [] };
  let currentTab = tabs[0];
  let selectedFish = null;
  let selectedRecipeId = null;
  const controls = {
    "auto-salt": { checked: autoSalt },
    "auto-salt-fish": { checked: autoSalt },
    "auto-refined-salt": { checked: autoSalt },
    "refined-salt-amount": { value: "" },
    "auto-recover": { checked: false },
  };
  const deferMap = new Map();
  const deliveryCookBlocked = new Map();
  let curDeliveryReq = deliverySaltRequest;

  const fibers = () => [
    { memoizedProps: { currentTab, selectedFish, selectedRecipeId } },
    { stateNode: { id: "shed-host" }, memoizedProps: { onClick: () => {}, name: "Aging Shed" }, return: { memoizedProps: { name: "Aging Shed" } } },
  ];

  const deps = {
    ui: { querySelector: () => controls["auto-salt"] },
    uiEl: id => controls[id] || null,
    errorDialogSnapshot: () => snapshot,
    reactRoot: () => null,
    fibers,
    gameContext: () => ({ gameService: { getSnapshot: () => ({ context: { state: game, actions: [{}] }, matches: () => true }) } }),
    openPhaserModal: () => { snapshot.dialogs = [dialog]; return true; },
    compostClick: value => {
      clicks.push(value);
      if (value === "Aging") currentTab = "agingRack";
      else if (value === "Spice") currentTab = "spiceRack";
      else if (value === "Tuna") selectedFish = "Tuna";
      else if (value === "Refined Salt") selectedRecipeId = "Refined Salt";
      else if (value === "Close") snapshot.dialogs = [];
      return true;
    },
    powerButton: (_, label) => buttonFilter(label) ? label : null,
    powerCloseButton: () => "Close",
    clickableElement: x => x,
    hitPoint: () => true,
    log: () => {},
    stop: message => assert.fail(`Unexpected stop: ${message}`),
    saveSettings: () => {},
    HTMLElement: class {},
    saltDeferUntil: deferMap,
    deliveryCookBlocked,
  };

  const api = new Function(...Object.keys(deps), `
    let saltTask = null, nextSaltCheck = 0, agingRackCap = null, saving = null,
      activeKind = null, pending = null, preparedTarget = null, itemSelection = null,
      power = null, henTask = null, compostTask = null, honeyTask = null, seedBuyTask = null, axeRestockTask = null;
    let deliverySaltRequest = null;
    ${runnerBody}
    ${saltWorkBody}
    ${tickSaltBody}
    return {
      saltWork, saltCanStartJob, saltIsDeferred, saltDeferKey, tickSalt,
      setReq: r => { deliverySaltRequest = r; },
      getReq: () => deliverySaltRequest,
      getTask: () => saltTask,
      setTask: t => { saltTask = t; },
      resetNextCheck: () => { nextSaltCheck = 0; },
    };
  `)(...Object.values(deps));
  api.setReq(curDeliveryReq);
  return {
    api, game, clicks, snapshot, dialog, deferMap, deliveryCookBlocked,
    setTab: t => { currentTab = t; },
    setSelectedFish: f => { selectedFish = f; },
    setSelectedRecipe: r => { selectedRecipeId = r; },
  };
}

test("saltCanStartJob & saltIsDeferred validate placement, rack slots, Ager ingredients, and per-recipe defer", () => {
  const { api } = makeHarness();
  const now = 10_000;
  const g = makeGame();

  // Enough Salt + Tuna + free slots -> both racks allowed
  assert.equal(api.saltCanStartJob(g, "aging", "Tuna", null, now, null), true);
  assert.equal(api.saltCanStartJob(g, "spice", "Refined Salt", null, now, null), true);

  // Missing Tuna blocks aging, does not block spice
  g.inventory.Tuna = 0;
  assert.equal(api.saltCanStartJob(g, "aging", "Tuna", null, now, null), false);
  assert.equal(api.saltCanStartJob(g, "spice", "Refined Salt", null, now, null), true);

  // Ager skill 2 => 3x ingredients (Tuna >= 3, Salt >= 36 for aging [12*3], 18 with Surfer Hair; Salt >= 30 for Refined Salt)
  g.inventory.Tuna = 2;
  g.inventory.Salt = 20;
  g.bumpkin.skills.Ager = 2;
  assert.equal(api.saltCanStartJob(g, "aging", "Tuna", null, now, null), false);
  assert.equal(api.saltCanStartJob(g, "spice", "Refined Salt", null, now, null), false);
  g.inventory.Tuna = 3;
  g.inventory.Salt = 35;
  assert.equal(api.saltCanStartJob(g, "aging", "Tuna", null, now, null), false);
  assert.equal(api.saltCanStartJob(g, "spice", "Refined Salt", null, now, null), true);
  g.inventory.Salt = 36;
  assert.equal(api.saltCanStartJob(g, "aging", "Tuna", null, now, null), true);
  // Surfer Hair halves aging Salt cost (36 -> 18)
  g.inventory.Salt = 18;
  g.bumpkin.equipped = { hair: "Surfer Hair" };
  assert.equal(api.saltCanStartJob(g, "aging", "Tuna", null, now, null), true);
  delete g.bumpkin.equipped;
  g.inventory.Salt = 36;

  // Full aging rack blocks aging only; spice remains available
  g.agingShed.racks.aging = [{ id: "a1", fish: "Tuna", readyAt: now + 60000 }];
  assert.equal(api.saltCanStartJob(g, "aging", "Tuna", null, now, null), false);
  assert.equal(api.saltCanStartJob(g, "spice", "Refined Salt", null, now, null), true);

  // Module-level defer blocks only matching rack:recipe until expiry
  const defer = new Map([[api.saltDeferKey("spice", "Refined Salt"), now + 30000]]);
  assert.equal(api.saltIsDeferred(defer, "spice", "Refined Salt", now), true);
  assert.equal(api.saltIsDeferred(defer, "aging", "Tuna", now), false);
  assert.equal(api.saltCanStartJob(g, "spice", "Refined Salt", null, now, defer), false);
  assert.equal(api.saltCanStartJob(g, "spice", "Refined Salt", null, now + 30000, defer), true);
});

test("Delivery Aging Shed request does NOT close immediately when #auto-salt is OFF", () => {
  const req = { rack: "aging", recipe: "Tuna", item: "Aged Tuna", needed: 1, collectOnly: false };
  const s = makeHarness({ autoSalt: false, deliverySaltRequest: req });
  s.setSelectedFish("Tuna");

  // Tick 1: opens Aging Shed via Phaser modal -> stage becomes "tab"
  assert.equal(s.api.tickSalt(s.game), true);
  assert.equal(s.api.getTask().stage, "tab");
  s.api.tickSalt(); // tab -> select
  assert.equal(s.api.getTask().stage, "select");
  s.api.tickSalt(); // select -> act (must NOT close even though #auto-salt is OFF!)
  assert.equal(s.api.getTask().stage, "act");
  s.api.tickSalt(); // act -> clicks Start Aging -> verify
  assert.equal(s.api.getTask().stage, "verify");
  assert.ok(s.clicks.includes("Start Aging"));
});

test("failed Start persists saltDeferUntil outside saltTask so dialog does not reopen in a loop", () => {
  const req = { rack: "aging", recipe: "Tuna", item: "Aged Tuna", needed: 1, collectOnly: false };
  const s = makeHarness({
    autoSalt: false,
    deliverySaltRequest: req,
    buttonFilter: label => label !== "Start Aging", // simulate Start Aging unavailable
  });
  s.setSelectedFish("Tuna");

  // Open -> tab -> select -> act (Start Aging fails -> deferred in saltDeferUntil -> close)
  s.api.tickSalt(s.game); // open -> tab
  s.api.tickSalt();       // tab -> select
  s.api.tickSalt();       // select -> act
  s.api.tickSalt();       // act fails -> close + deferMap set
  assert.equal(s.api.getTask().stage, "close");
  assert.equal(s.api.saltIsDeferred(s.deferMap, "aging", "Tuna", Date.now()), true);

  // Close dialog -> saltTask cleared, but deferMap still holds aging:Tuna!
  s.api.tickSalt(); // clicks Close
  s.api.tickSalt(); // dialog gone -> saltTask = null
  assert.equal(s.api.getTask(), null);

  // Even if Delivery re-sets the same request immediately, saltWork returns null (no loop!)
  s.api.setReq(req);
  s.api.resetNextCheck();
  assert.equal(s.api.saltWork(s.game), null);
  assert.equal(s.api.tickSalt(s.game), false);
});

test("simultaneous Delivery requests (Aged Tuna + Refined Salt) switch tab directly without closing dialog", () => {
  const multiReq = {
    rack: "aging",
    recipe: "Tuna",
    item: "Aged Tuna",
    needed: 1,
    collectOnly: false,
    requests: [
      { rack: "aging", recipe: "Tuna", item: "Aged Tuna", needed: 1, collectOnly: false },
      { rack: "spice", recipe: "Refined Salt", item: "Refined Salt", needed: 1, collectOnly: false },
    ],
  };
  const s = makeHarness({ autoSalt: false, deliverySaltRequest: multiReq });
  s.setSelectedFish("Tuna");
  s.setSelectedRecipe("Refined Salt");

  // Open -> tab -> select -> act (Start Aging) -> verify
  for (let i = 0; i < 4; i++) s.api.tickSalt(i === 0 ? s.game : null);
  assert.equal(s.api.getTask().stage, "verify");
  assert.equal(s.api.getTask().rack, "aging");

  // Game confirms Aged Tuna queued -> tickSalt MUST switch directly to tab "spice" without closing!
  s.game.agingShed.racks.aging.push({ id: "j-tuna", fish: "Tuna", readyAt: Date.now() + 60000 });
  s.api.tickSalt();
  assert.equal(s.api.getTask().stage, "tab");
  assert.equal(s.api.getTask().rack, "spice");
  assert.equal(s.api.getTask().recipe, "Refined Salt");
  assert.equal(s.clicks.includes("Close"), false);

  // Switch to Spice tab -> select -> act (Start Refined Salt) -> verify
  s.api.tickSalt(); // clicks Spice -> waitTab
  s.api.tickSalt(); // waitTab -> select
  s.api.tickSalt(); // select -> act
  s.api.tickSalt(); // act -> clicks Start -> verify
  assert.equal(s.api.getTask().stage, "verify");
  assert.ok(s.clicks.includes("Spice"));
  assert.ok(s.clicks.includes("Start"));

  // Game confirms Refined Salt queued -> now closes dialog ONCE!
  s.game.agingShed.racks.spice.push({ id: "j-salt", recipe: "Refined Salt", readyAt: Date.now() + 60000 });
  s.api.tickSalt();
  assert.equal(s.api.getTask().stage, "close");
  s.api.tickSalt();
  assert.equal(s.clicks.filter(c => c === "Close").length, 1);
});

test("010-US3: direct dispatch error immediately defers recipe in saltDeferUntil and clears saltTask", () => {
  const game = makeGame({ inventory: { Salt: 50, Tuna: 3 } });
  const deferMap = new Map();
  const controls = { "auto-salt": { checked: true }, "auto-salt-fish": { checked: true }, "auto-refined-salt": { checked: false }, "salt-fish-1": { value: "Tuna" }, "salt-fish-amount-1": { value: "1" } };
  const deps = {
    ui: { querySelector: () => controls["auto-salt"] },
    uiEl: id => controls[id] || null,
    selectedSaltFish: () => ({ fish: "Tuna", amount: 1, rank: 1 }),
    errorDialogSnapshot: () => ({ dialogs: [], blocked: false }),
    reactRoot: () => null,
    fibers: () => [],
    gameBridge: () => ({ dispatch: () => { throw new Error("Insufficient Salt"); } }),
    gameContext: () => ({ gameService: { getSnapshot: () => ({ context: { state: game, actions: [] }, matches: () => true }) } }),
    log: () => {},
    stop: m => assert.fail(`Unexpected stop: ${m}`),
    saveSettings: () => {},
    saltDeferUntil: deferMap,
  };
  const api = new Function(...Object.keys(deps), `
    let saltTask = null, nextSaltCheck = 0, agingRackCap = null, saving = null,
      activeKind = null, pending = null, preparedTarget = null, itemSelection = null,
      power = null, henTask = null, compostTask = null, honeyTask = null, seedBuyTask = null, axeRestockTask = null;
    ${runnerBody}
    ${saltWorkBody}
    ${tickSaltBody}
    return { tickSalt, saltIsDeferred, getTask: () => saltTask };
  `)(...Object.values(deps));

  assert.equal(api.tickSalt(game), false);
  assert.equal(api.getTask(), null);
  assert.equal(api.saltIsDeferred(deferMap, "aging", "Tuna", Date.now()), true);
});

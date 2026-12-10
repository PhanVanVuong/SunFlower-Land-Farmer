const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const assert = require("node:assert/strict");

const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, "utf8");
const gameBridgeBody = source.slice(
  source.indexOf("  function findBodyFiber("),
  source.indexOf("  function clickHost(")
);
const scanBody = source.slice(
  source.indexOf("  function scan("),
  source.indexOf("  function powerDialog(")
);
const clickBody = source.slice(
  source.indexOf("  function click("),
  source.indexOf("  function findSaveButtons(")
);

test("gameBridge extracts bridge from React fiber props", () => {
  const bridgeObj = { dispatch: () => {}, farmModal: { open: () => {} } };
  const gameBridge = new Function(`${gameBridgeBody}; return gameBridge;`)();
  assert.equal(gameBridge([{ memoizedProps: {} }, { memoizedProps: { bridge: bridgeObj } }]), bridgeObj);
  assert.equal(gameBridge([{ memoizedProps: { bridge: { dispatch: () => {} } } }]), null);
});

test("scan and click in Phaser mode build and dispatch XState events without DOM map elements", () => {
  const sent = [];
  const selected = [];
  const bridge = { dispatch: evt => sent.push(evt), farmModal: { open: () => {} }, selectItem: item => selected.push(item) };
  const now = Date.now();
  const game = {
    season: { season: "spring" },
    inventory: { "Sunflower Seed": 5, "Pumpkin Seed": 2, Axe: 2, Pickaxe: 2, "Sprout Mix": 2 },
    crops: {
      1: { x: 0, y: 0, crop: { name: "Sunflower", plantedAt: now - 120000 } },
      2: { x: 1, y: 0 },
    },
    fruitPatches: {
      10: { x: 2, y: 0, fruit: { name: "Tomato", plantedAt: now - 10000000, harvestsLeft: 2 } },
      11: { x: 3, y: 0, fruit: { name: "Tomato", plantedAt: now - 10000000, harvestsLeft: 0 } },
    },
    trees: {
      20: { x: 4, y: 0, wood: { choppedAt: 0 } },
    },
    stones: {
      30: { x: 5, y: 0, stone: { minedAt: 0 } },
    },
  };
  const service = {
    getSnapshot: () => ({ context: { state: game, actions: [] }, matches: s => s === "playing" }),
    send: evt => sent.push(evt),
  };
  const context = { gameService: service, selectedItem: "Sunflower Seed", shortcutItem: () => {} };
  const nodes = [
    { memoizedProps: { value: context } },
    { memoizedProps: { bridge } },
  ];
  const controls = {
    "auto-next-seed": { checked: false },
    "crop-seed": { value: "Sunflower Seed", options: [{ value: "Sunflower Seed" }], append() {}, dispatchEvent() {} },
    "crop-priority-1": { value: "Sunflower Seed" },
    "crop-backup-seed": { value: "none" },
    "crop-priority-3": { value: "none" },
    "crop-priority-4": { value: "none" },
    "crop-fertilizer": { value: "none" },
    "crop-seed-status": { textContent: "" },
    "fruit-seed": { value: "Tomato Seed", options: [{ value: "Tomato Seed" }], append() {}, dispatchEvent() {} },
    "fruit-priority-1": { value: "Tomato Seed" },
    "fruit-backup-seed": { value: "none" },
    "fruit-priority-3": { value: "none" },
    "fruit-priority-4": { value: "none" },
    "fruit-fertilizer": { value: "none" },
    "fruit-seed-status": { textContent: "" },
    power: { checked: false },
  };
  const deps = {
    document: { getElementById: () => null },
    performance: { now: () => 1000 },
    reactRoot: () => ({}),
    fibers: () => nodes,
    gameContext: () => context,
    syncCropSeason: () => {},
    syncSaltNodeStatus: () => {},
    seasonalCropSeeds: () => ["Sunflower Seed", "Pumpkin Seed"],
    seasonalFruitSeeds: () => ["Tomato Seed"],
    enabled: { crop: true, fruit: true, wood: true, stone: true },
    uiEl: id => controls[id],
    ui: { querySelector: sel => controls[sel.slice(1)] },
    log: () => {},
    waitForDialog: () => false,
    hitPoint: () => null,
    simClick: () => false,
    stop: () => {},
    fingerprint: v => JSON.stringify(v),
    visible: () => false,
    clickableElement: () => null,
    controls,
  };

  const api = new Function(
    ...Object.keys(deps),
    `let _snapTick = 0, lastClick = 0, running = true;
     const _ctxTick = -1;
     ${gameBridgeBody}
     function clickHost() { return null; }
     function resourceID() { return null; }
     function recoveringTreeID() { return null; }
     const seedControls = {
       crop: { selected: controls["crop-seed"], fertilizer: controls["crop-fertilizer"], status: controls["crop-seed-status"], priorities: [controls["crop-priority-1"], controls["crop-backup-seed"], controls["crop-priority-3"], controls["crop-priority-4"]] },
       fruit: { selected: controls["fruit-seed"], fertilizer: controls["fruit-fertilizer"], status: controls["fruit-seed-status"], priorities: [controls["fruit-priority-1"], controls["fruit-backup-seed"], controls["fruit-priority-3"], controls["fruit-priority-4"]] },
     };
     const autoNextSeedControl = controls["auto-next-seed"];
     function selectAvailableSeed() {}
     ${scanBody.slice(scanBody.indexOf("  function scan("))}
     ${clickBody}
     return { scan, click };`
  )(...Object.values(deps));

  const res = api.scan(nodes);
  assert.equal(res.candidates.get("crop:1")?.action, "thu hoạch");
  assert.equal(res.candidates.get("crop:2")?.action, "trồng");
  assert.equal(res.candidates.get("fruit:10")?.action, "thu hoạch");
  assert.equal(res.candidates.get("fruitStump:11")?.action, "chặt gốc trái cây");
  assert.equal(res.candidates.get("wood:20")?.action, "khai thác");
  assert.equal(res.candidates.get("stone:30")?.action, "khai thác");

  assert.equal(api.click(res.candidates.get("crop:1")), true);
  assert.equal(api.click(res.candidates.get("crop:2")), true);
  assert.equal(api.click(res.candidates.get("wood:20")), true);
  assert.equal(api.click(res.candidates.get("stone:30")), true);

  assert.deepEqual(sent[0], { type: "crop.harvested", index: "1" });
  assert.equal(sent[1].type, "seed.planted");
  assert.equal(sent[1].index, "2");
  assert.equal(sent[1].item, "Sunflower Seed");
  assert.equal(typeof sent[1].cropId, "string");
  assert.deepEqual(sent[2], { type: "timber.chopped", index: "20", item: "Axe" });
  assert.deepEqual(sent[3], { type: "stoneRock.mined", index: "30" });
  assert.deepEqual(selected, ["Sunflower Seed", "Axe", "Pickaxe"]);
});

test("Phaser scan respects weather lock, Tree Blitz recoveringTrees, flower harvest, honey, and saltNode", () => {
  const sent = [];
  const bridge = { dispatch: evt => sent.push(evt), farmModal: { open: () => {} }, selectItem: () => {} };
  const now = Date.now();
  const game = {
    season: { season: "spring" },
    inventory: { "Sunflower Seed": 5, "Sproutroot Surprise": 2, "Salt Rake": 1, Honey: 0, Salt: 0 },
    calendar: { tornado: { startedAt: now - 1000, protected: false } },
    waterWell: { level: 4 },
    buildings: { "Water Well": [{ coordinates: { x: 0, y: 0 } }] },
    crops: {
      1: { x: 0, y: 0, weather: { tornado: true } },
      2: { x: 1, y: 0, crop: { name: "Sunflower", plantedAt: now - 1000 } },
    },
    fruitPatches: {},
    trees: {
      20: { x: 4, y: 0, wood: { choppedAt: now - 60000 } },
    },
    stones: {},
    flowers: {
      flowerBeds: {
        1: { x: 0, y: 0, flower: { name: "Red Pansy", plantedAt: now - 2 * 86400 * 1000 } },
        2: { x: 3, y: 0, flower: { name: "Red Pansy", plantedAt: now - 1000, dirty: false } },
      },
    },
    beehives: {
      1: { x: 0, y: 2, honey: { produced: 86400000, updatedAt: now } },
    },
    saltFarm: {
      nodes: {
        0: { salt: { storedCharges: 1, nextChargeAt: now + 60000 } },
      },
    },
  };
  const service = {
    getSnapshot: () => ({ context: { state: game, actions: [] }, matches: s => s === "playing" }),
    send: evt => sent.push(evt),
  };
  const context = { gameService: service, selectedItem: "Sproutroot Surprise", shortcutItem: () => {} };
  const nodes = [{ memoizedProps: { value: context } }, { memoizedProps: { bridge } }];
  const controls = {
    "auto-next-seed": { checked: false },
    "auto-honey": { checked: true },
    "crop-seed": { value: "Sunflower Seed", options: [{ value: "Sunflower Seed" }], append() {}, dispatchEvent() {} },
    "crop-priority-1": { value: "Sunflower Seed" },
    "crop-backup-seed": { value: "none" },
    "crop-priority-3": { value: "none" },
    "crop-priority-4": { value: "none" },
    "crop-fertilizer": { value: "Sproutroot Surprise" },
    "crop-seed-status": { textContent: "" },
    "fruit-seed": { value: "none", options: [], append() {}, dispatchEvent() {} },
    "fruit-priority-1": { value: "none" },
    "fruit-backup-seed": { value: "none" },
    "fruit-priority-3": { value: "none" },
    "fruit-priority-4": { value: "none" },
    "fruit-fertilizer": { value: "none" },
    "fruit-seed-status": { textContent: "" },
    power: { checked: true },
  };
  const flowerBody = source.slice(
    source.indexOf("  function flowerHarvestChoice("),
    source.indexOf("  function flowerRecipeStep(")
  );
  const honeyBody = source.slice(
    source.indexOf("  let honeyTask ="),
    source.indexOf("  function compostClick(")
  );
  const saltNodeBody = source.slice(
    source.indexOf("  let saltNodeTask ="),
    source.indexOf("  let compostTask =")
  );
  const recipesBody = source.slice(
    source.indexOf("  const FLOWER_RECIPES ="),
    source.indexOf("  const CAPTCHA_SELECTOR =")
  );
  const deps = {
    document: { getElementById: id => id === "game-board" ? { querySelectorAll: () => [] } : null, querySelectorAll: () => [] },
    performance: { now: () => 1000 },
    reactRoot: () => ({}),
    fibers: () => nodes,
    gameContext: () => context,
    syncCropSeason: () => {},
    syncSaltNodeStatus: () => {},
    seasonalCropSeeds: () => ["Sunflower Seed"],
    seasonalFruitSeeds: () => [],
    enabled: { crop: true, fruit: false, wood: true, stone: false, saltNode: true },
    uiEl: id => controls[id],
    ui: { querySelector: sel => controls[sel.slice(1)] },
    log: () => {},
    waitForDialog: () => false,
    hitPoint: () => null,
    simClick: () => false,
    stop: () => {},
    fingerprint: v => JSON.stringify(v),
    visible: () => false,
    clickableElement: () => null,
    tickSave: () => false,
    status: { textContent: "" },
    controls,
    HTMLElement: class {},
  };
  const api = new Function(
    ...Object.keys(deps),
    `let _snapTick = 0, lastClick = 0, running = true, activeKind = null, pending = null, preparedTarget = null, itemSelection = null, power = null, saving = null, woodRow = null, saltTask = null, axeRestockTask = null, seedBuyTask = null, henTask = null, compostTask = null;
     const _ctxTick = -1;
     ${recipesBody}
     ${gameBridgeBody}
     function clickHost() { return null; }
     function resourceID() { return null; }
     function recoveringTreeID() { return null; }
     const seedControls = {
       crop: { selected: controls["crop-seed"], fertilizer: controls["crop-fertilizer"], status: controls["crop-seed-status"], priorities: [controls["crop-priority-1"], controls["crop-backup-seed"], controls["crop-priority-3"], controls["crop-priority-4"]] },
       fruit: { selected: controls["fruit-seed"], fertilizer: controls["fruit-fertilizer"], status: controls["fruit-seed-status"], priorities: [controls["fruit-priority-1"], controls["fruit-backup-seed"], controls["fruit-priority-3"], controls["fruit-priority-4"]] },
     };
     const autoNextSeedControl = controls["auto-next-seed"];
     function selectAvailableSeed() {}
     ${scanBody.slice(scanBody.indexOf("  function scan("))}
     ${clickBody}
     ${flowerBody}
     ${honeyBody}
     ${saltNodeBody}
     return { scan, click, flowerHarvestChoice, tickHoney, tickSaltNode };`
  )(...Object.values(deps));

  const res = api.scan(nodes);
  assert.equal(res.candidates.has("crop:1"), false);
  assert.equal(res.candidates.get("crop:2")?.action, "bón phân crop");
  assert.ok(res.recoveringTrees.get("20") > 7000);
  assert.deepEqual(api.flowerHarvestChoice(game, nodes), { id: "1", action: "harvest", name: "Red Pansy" });
  assert.equal(api.tickSaltNode(game, nodes, res.saveState), true);
  assert.deepEqual(sent[0], { type: "salt.harvested", id: "0" });
  assert.equal(api.tickHoney(game, res.saveState, nodes), true);
  assert.deepEqual(sent[1], { type: "beehive.harvested", id: "1" });
});

test("Bakery, updated fish names, and Year in Review Not now handling", () => {
  assert.match(source, /bakery:\s*"Bakery"/);
  assert.match(source, /"Angelfish"/);
  assert.match(source, /"Sea Horse"/);
  assert.match(source, /"Sproutroot Surprise"/);
  assert.match(source, /year\\s\*in\\s\*review/);
});

test("phaserPlotFertile matches plant.ts Water Well capacity (17/18 + 8 * level) sorted by createdAt", () => {
  const phaserPlotFertile = new Function(`${gameBridgeBody}; return phaserPlotFertile;`)();
  const crops = {};
  for (let i = 1; i <= 30; i++) crops[String(i)] = { x: i, y: 0, createdAt: i * 100 };
  // Non-basic island + Level 1 Water Well = 18 + 8 = 26 fertile plots
  const game = { island: { type: "spring" }, waterWell: { level: 1 }, buildings: { "Water Well": [{ coordinates: { x: 0, y: 0 } }] }, crops };
  assert.equal(phaserPlotFertile("1", game), true);
  assert.equal(phaserPlotFertile("26", game), true);
  assert.equal(phaserPlotFertile("27", game), false);
  // Basic island without Water Well = 17 fertile plots
  const basic = { island: { type: "basic" }, waterWell: { level: 1 }, buildings: {}, crops };
  assert.equal(phaserPlotFertile("17", basic), true);
  assert.equal(phaserPlotFertile("18", basic), false);
});

test("phaserCropReady honors Power hour and Sunshower, and click() binds service.send when bridge is null", () => {
  const phaserCropReady = new Function(`${gameBridgeBody}; return phaserCropReady;`)();
  const baseNow = Date.UTC(2026, 11, 10, 12, 0, 0);
  // 60s Sunflower planted 35s ago -> not ready normally, ready with Power hour (2x -> 70s work) or Sunshower (2x)
  const plot = { crop: { name: "Sunflower", plantedAt: baseNow - 35000 } };
  assert.equal(phaserCropReady(plot, {}, baseNow), false);
  assert.equal(phaserCropReady(plot, { buffs: { "Power hour": { startedAt: baseNow - 40000, durationMS: 3600000 } } }, baseNow), true);
  assert.equal(phaserCropReady(plot, { calendar: { sunshower: { startedAt: baseNow - 40000 } } }, baseNow), true);
  // Weather forecast Sun Shower (1.6x with Winter Guardian -> 40s * 1.6 = 64s >= 60s)
  const plotWeather = { crop: { name: "Sunflower", plantedAt: baseNow - 40000 } };
  assert.equal(phaserCropReady(plotWeather, {
    weather: { forecast: [{ name: "sunshower", startAt: baseNow - 50000, endAt: baseNow + 50000 }] },
    collectibles: { "Winter Guardian": [{ coordinates: { x: 0, y: 0 } }] },
  }, baseNow), true);
  // Calendar sunshower + Winter Guardian (2x * 2x = 4x -> 16s * 4 = 64s >= 60s)
  const plot4x = { crop: { name: "Sunflower", plantedAt: baseNow - 16000 } };
  assert.equal(phaserCropReady(plot4x, {
    calendar: { sunshower: { startedAt: baseNow - 20000 } },
    collectibles: { "Winter Guardian": [{ coordinates: { x: 0, y: 0 } }] },
  }, baseNow), true);

  // click() preserves `this` on service.send when bridge is null
  const sent = [];
  const service = {
    tag: "xstate-service",
    send(evt) {
      assert.equal(this.tag, "xstate-service");
      sent.push(evt);
    },
  };
  const clickFn = new Function(
    "waitForDialog", "running", "log", "performance",
    `let _snapTick = 0, lastClick = 0; ${clickBody}; return click;`
  )(() => false, true, () => {}, { now: () => 100 });
  assert.equal(clickFn({ phaser: true, kind: "crop", id: "1", action: "thu hoạch", key: "crop:1", bridge: null, service, event: { type: "crop.harvested", index: "1" } }), true);
  assert.equal(clickFn({ phaser: true, kind: "fruit", id: "2", action: "thu hoạch", key: "fruit:2", bridge: null, service, event: { type: "fruit.harvested", index: "2" } }), true);
  assert.deepEqual(sent, [
    { type: "crop.harvested", index: "1" },
    { type: "fruit.harvested", index: "2" },
  ]);
});

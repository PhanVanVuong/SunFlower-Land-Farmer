const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const assert = require("node:assert/strict");

const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, "utf8");
const boostBody = source.slice(
  source.indexOf("  function randomCropId("),
  source.indexOf("  function phaserPlotWeatherLocked(")
);
const vipBody = source.slice(
  source.indexOf("  function cookingCapacity("),
  source.indexOf("  function cookingQueueFull(")
);
const craftingBody = source.slice(
  source.indexOf("  let craftingTask ="),
  source.indexOf("  function tick()")
);

function setup(overrides = {}) {
  const now = Date.now();
  const game = {
    buildings: { "Crafting Box": [{ id: "cb-1", coordinates: { x: 0, y: 0 }, readyAt: 0 }] },
    inventory: { Wood: 10, Leather: 5, Wool: 5 },
    wardrobe: { "Red Farmer Shirt": 2 },
    collectibles: {},
    home: { collectibles: {} },
    bumpkin: { equipped: { shirt: "Red Farmer Shirt" }, skills: {} },
    farmHands: { bumpkins: {} },
    craftingBox: {
      status: "idle",
      queue: [],
      recipes: {
        Timber: {
          name: "Timber",
          type: "collectible",
          time: 0,
          ingredients: [{ collectible: "Wood" }, { collectible: "Wood" }, { collectible: "Wood" }],
        },
        Doll: {
          name: "Doll",
          type: "collectible",
          time: 2 * 3600 * 1000,
          ingredients: [{ collectible: "Leather" }, { collectible: "Wool" }],
        },
        "Basic Bed": {
          name: "Basic Bed",
          type: "collectible",
          time: 8 * 3600 * 1000,
          ingredients: [{ collectible: "Timber" }, { wearable: "Red Farmer Shirt" }],
        },
      },
    },
    ...overrides,
  };

  const makeSelect = () => ({
    value: "none",
    options: [{ value: "none" }],
    replaceChildren(...opts) { this.options = opts; },
  });
  const controls = {
    "auto-crafting": { checked: true },
    "auto-crafting-collect": { checked: true },
    "auto-crafting-queue": { checked: true },
    "crafting-status": { textContent: "" },
    ...Object.fromEntries([1, 2, 3, 4].flatMap(r => [
      [`crafting-recipe-${r}`, makeSelect()],
      [`crafting-amount-${r}`, { value: "0" }],
    ])),
  };

  const events = [];
  const stops = [];
  let savedSettingsCount = 0;
  const c = { farmId: 1, state: game, actions: [{}] };
  const bridge = {
    dispatch: evt => events.push(evt),
    farmModal: { open: () => {} },
  };
  const service = {
    getSnapshot: () => ({ context: c, matches: s => s === "playing" }),
    send: evt => events.push(evt),
  };

  class MockOption {
    constructor(text, value) { this.text = text; this.value = value; }
  }

  const deps = {
    Option: MockOption,
    ui: {},
    uiEl: id => controls[id],
    enabled: { crafting: true },
    fibers: () => [],
    reactRoot: () => null,
    gameContext: () => ({ gameService: service }),
    gameBridge: () => bridge,
    location: { href: "https://sunflower-land.com/play/#/" },
    danger: () => null,
    saveSettings: () => { savedSettingsCount++; },
    log: () => {},
    stop: msg => stops.push(msg),
  };

  const api = new Function(
    ...Object.keys(deps),
    `let activeKind = null, pending = null, preparedTarget = null, itemSelection = null, saving = null, power = null, woodRow = null, _snapTick = 0, fishmarketSingleSlot = false;
     ${boostBody}
     ${vipBody}
     ${craftingBody}
     return {
       tick: tickCraftingBox,
       work: craftingWork,
       icon: craftingIcon,
       maxBatches: craftingMaxBatches,
       readyAts: craftingQueueReadyAts,
       isDisabled: isCraftingBoxDisabled,
       task: () => craftingTask,
       saved: () => saving,
       clearSave: () => { saving = null; },
       resetCooldown: () => { nextCraftingCheck = 0; },
     };`
  )(...Object.values(deps));

  return { api, game, c, controls, events, stops, now, savedSettings: () => savedSettingsCount };
}

test("collects ready items accounting for Fox Shrine / Super Totem boosts and chained timings", () => {
  const { api, game, events, now } = setup();
  // Active Fox Shrine (1.35x) + Super Totem (2x) = 2.7x speed -> 2h base finishes in < 1h
  game.collectibles["Fox Shrine"] = [{ coordinates: { x: 1, y: 1 }, createdAt: now - 3 * 3600000 }];
  game.collectibles["Super Totem"] = [{ coordinates: { x: 2, y: 2 }, createdAt: now - 3 * 3600000 }];
  game.craftingBox.status = "crafting";
  game.craftingBox.queue = [
    { id: "q1", name: "Doll", type: "collectible", startedAt: now - 3600000, baseDurationMs: 2 * 3600000, readyAt: now + 3600000 },
    { id: "q2", name: "Doll", type: "collectible", baseDurationMs: 2 * 3600000, readyAt: now + 10800000 },
  ];

  const readyAts = api.readyAts(game.craftingBox.queue, game);
  assert.ok(readyAts[0] <= now, "boosted head item should already be ready");
  assert.ok(readyAts[1] > now, "chained second item should still be in progress");

  assert.equal(api.tick(game), true);
  assert.deepEqual(events, [{ type: "crafting.collected" }]);
  assert.equal(api.task().action, "collect");

  // Simulate game removing q1 and promoting q2
  game.craftingBox.queue = [{ id: "q2", name: "Doll", type: "collectible", startedAt: readyAts[0], baseDurationMs: 2 * 3600000, readyAt: readyAts[1] }];
  api.tick(game);
  assert.equal(api.task(), null);
  assert.ok(api.saved());
});

test("instant recipes (time === 0) batch-craft consecutively, pad 9 slots, decrement quota, and ignore full non-VIP queue", () => {
  const { api, game, controls, events, now, savedSettings } = setup();
  // Non-VIP queue already has 1 timed Doll running (full for non-VIP)
  game.craftingBox.status = "crafting";
  game.craftingBox.queue = [{ id: "q1", name: "Doll", type: "collectible", startedAt: now, baseDurationMs: 7200000, readyAt: now + 7200000 }];
  controls["crafting-recipe-1"].value = "Timber";
  controls["crafting-amount-1"].value = "2";

  // Start batch #1
  assert.equal(api.tick(game), true);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, "crafting.started");
  assert.equal(events[0].ingredients.length, 9);
  assert.deepEqual(events[0].ingredients.slice(0, 3), [{ collectible: "Wood" }, { collectible: "Wood" }, { collectible: "Wood" }]);
  assert.deepEqual(events[0].ingredients.slice(3), [null, null, null, null, null, null]);

  // Confirm batch #1 -> immediately starts batch #2 without closing/idling
  game.inventory.Wood -= 3;
  game.inventory.Timber = 1;
  api.tick(game);
  assert.equal(controls["crafting-amount-1"].value, "1");
  assert.equal(events.length, 2);
  assert.equal(events[1].type, "crafting.started");

  // Confirm batch #2 -> quota hits 0 -> schedules save and stops
  game.inventory.Wood -= 3;
  game.inventory.Timber = 2;
  api.tick(game);
  assert.equal(controls["crafting-amount-1"].value, "0");
  assert.equal(savedSettings(), 2);
  assert.equal(api.task(), null);
  assert.ok(api.saved());
});

test("timed recipes stop at 1 slot for non-VIP, and fill up to 4 slots across Ô 1 -> Ô 2 for VIP", () => {
  const { api, game, controls, events, now } = setup();
  controls["crafting-recipe-1"].value = "Doll";
  controls["crafting-amount-1"].value = "2";
  controls["crafting-recipe-2"].value = "Basic Bed";
  controls["crafting-amount-2"].value = "2";
  game.inventory.Timber = 3;

  // Non-VIP: queues 1 Doll, then stops because queue (1) == non-VIP capacity (1)
  assert.equal(api.tick(game), true);
  const firstId = events[0].queueItemId;
  game.inventory.Leather--;
  game.inventory.Wool--;
  game.craftingBox.status = "crafting";
  game.craftingBox.queue.push({ id: firstId, name: "Doll", type: "collectible", startedAt: now, baseDurationMs: 7200000, readyAt: now + 7200000 });
  api.tick(game);
  assert.equal(controls["crafting-amount-1"].value, "1");
  assert.equal(api.task(), null);
  assert.equal(events.length, 1);

  // Grant VIP -> capacity becomes 4 -> queues remaining 1 Doll (Ô 1) + 1 Basic Bed (Ô 2, only 1 unequipped Red Farmer Shirt is free!)
  game.inventory["Lifetime Farmer Banner"] = 1;
  api.clearSave();
  api.resetCooldown();
  assert.equal(api.tick(game), true);
  assert.equal(events.length, 2);
  const secondId = events[1].queueItemId;
  game.inventory.Leather--;
  game.inventory.Wool--;
  game.craftingBox.queue.push({ id: secondId, name: "Doll", type: "collectible", baseDurationMs: 7200000, readyAt: now + 14400000 });

  // Verify 2nd Doll -> Ô 1 hits 0 -> automatically advances to Ô 2 (Basic Bed)!
  api.tick(game);
  assert.equal(controls["crafting-amount-1"].value, "0");
  assert.equal(events.length, 3);
  assert.deepEqual(events[2].ingredients.slice(0, 2), [{ collectible: "Timber" }, { wearable: "Red Farmer Shirt" }]);

  // Confirm Basic Bed #1 -> remaining Red Farmer Shirt is 1, which is EQUIPPED on Bumpkin, so 2nd Basic Bed is NOT sent!
  const thirdId = events[2].queueItemId;
  game.inventory.Timber--;
  game.wardrobe["Red Farmer Shirt"] = 1;
  game.craftingBox.queue.push({ id: thirdId, name: "Basic Bed", type: "collectible", baseDurationMs: 28800000, readyAt: now + 43200000 });
  api.tick(game);
  assert.equal(controls["crafting-amount-2"].value, "1");
  assert.equal(events.length, 3);
  assert.equal(api.task(), null);
});

test("protects placed collectibles and FarmHand equipped wearables, and skips unplaced or Tornado-disabled Crafting Box", () => {
  const { api, game, controls, now } = setup();
  // Place Timber on island and equip 2nd Red Farmer Shirt on a FarmHand -> 0 free copies of both!
  game.inventory.Timber = 1;
  game.collectibles.Timber = [{ id: "t1", coordinates: { x: 3, y: 3 } }];
  game.farmHands.bumpkins = { fh1: { equipped: { shirt: "Red Farmer Shirt" } } };
  assert.equal(api.maxBatches(game, game.craftingBox.recipes["Basic Bed"]), 0);

  // Free ingredients, but Tornado disables Crafting Box
  game.inventory.Wood = 10;
  controls["crafting-recipe-1"].value = "Timber";
  controls["crafting-amount-1"].value = "1";
  game.calendar = { tornado: { startedAt: new Date(now - 1000).toISOString(), protected: false } };
  game.weather = { tornado: { startAt: now - 1000, buildings: [{ name: "Crafting Box", id: "cb-1" }] } };
  assert.equal(api.isDisabled(game, now), true);
  assert.equal(api.work(game, now), null);

  // Protected tornado does NOT disable Crafting Box
  game.calendar.tornado.protected = true;
  assert.equal(api.isDisabled(game, now), false);
  assert.equal(api.work(game, now)?.recipeName, "Timber");

  // Unplaced Crafting Box returns null
  game.buildings["Crafting Box"] = [{ id: "cb-1" }];
  assert.equal(api.work(game, now), null);
});

test("craftingIcon resolves verified CDN and repo URLs for materials, dolls, beds, and bears", () => {
  const { api } = setup();
  assert.equal(api.icon("Timber")[0], "https://sunflower-land.com/game-assets/crafting/timber.webp");
  assert.equal(api.icon("Cushion")[0], "https://sunflower-land.com/game-assets/crafting/cushion.webp");
  assert.match(api.icon("Sizzle Doll")[0], /sfts\/dolls\/sizzler_doll\.webp$/);
  assert.match(api.icon("Cluck Doll")[0], /sfts\/dolls\/cluky_doll\.webp$/);
  assert.match(api.icon("Pig Doll")[0], /sfts\/pig_doll\.webp$/);
  assert.match(api.icon("Floral Bed")[0], /bumpkins\/flower_bed\.webp$/);
  assert.match(api.icon("Basic Bed")[0], /decorations\/bed\.png$/);
  assert.match(api.icon("Ocean's Treasure")[0], /crafting\/oceans_treasure_2\.webp$/);
  assert.match(api.icon("Bear Trap")[0], /sfts\/bears\/bear_trap\.png$/);
  assert.match(api.icon("Jacuzzi Bear")[0], /sfts\/bears\/spa_bear\.webp$/);
  assert.match(api.icon("Basic Bear")[0], /sfts\/bears\/basic_bear\.png$/);
});

test("craftingIcon is TDZ-safe during early UI init and deliveryDisabledNpcs precedes saveSettings", () => {
  const fnStart = source.indexOf("  function craftingIcon(");
  const fnEnd = source.indexOf("  function formatCraftDuration(");
  const standaloneIcon = new Function(`${source.slice(fnStart, fnEnd)}; return craftingIcon;`)();
  assert.equal(standaloneIcon("Timber")[0], "https://sunflower-land.com/game-assets/crafting/timber.webp");
  assert.ok(source.indexOf("const deliveryDisabledNpcs =") < source.indexOf("function saveSettings()"));
});

test("binds service.send `this` without bridge, preserves deliveryTask, and allows status === 'pending'", () => {
  const { game, controls, c } = setup();
  game.craftingBox.status = "pending";
  controls["crafting-recipe-1"].value = "Timber";
  controls["crafting-amount-1"].value = "1";

  const sent = [];
  const strictService = {
    tag: "strict-service",
    getSnapshot: () => ({ context: c, matches: s => s === "playing" }),
    send(evt) {
      assert.equal(this, strictService);
      sent.push(evt);
    },
  };
  class MockOption { constructor(text, value) { this.text = text; this.value = value; } }
  const deps = {
    Option: MockOption, ui: {}, uiEl: id => controls[id], enabled: { crafting: true },
    fibers: () => [], reactRoot: () => null,
    gameContext: () => ({ gameService: strictService }),
    gameBridge: () => null,
    location: { href: "https://sunflower-land.com/play/#/" },
    danger: () => null, saveSettings: () => {}, log: () => {}, stop: msg => { throw new Error(msg); },
  };
  const api = new Function(...Object.keys(deps),
    `let activeKind=null, pending=null, preparedTarget=null, itemSelection=null, saving=null, power=null, woodRow=null, _snapTick=0, fishmarketSingleSlot=false;
     let deliveryTask = { id: "keep-me" };
     ${boostBody} ${vipBody} ${craftingBody}
     return { tick: tickCraftingBox, deliveryTask: () => deliveryTask };`
  )(...Object.values(deps));

  assert.equal(api.tick(game), true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, "crafting.started");
  game.inventory.Timber = 1;
  api.tick(game);
  assert.deepEqual(api.deliveryTask(), { id: "keep-me" });
});

test("recursively crafts unlocked sub-recipes (Cushion -> Doll -> Juicy Doll), avoids duplicate queuing, and preserves target quota until target starts", () => {
  const { api, game, controls, events, now } = setup();
  game.inventory = { Feather: 5, Wool: 9, Leather: 4, Tomato: 8 };
  game.inventory["Lifetime Farmer Banner"] = 1; // VIP 4 slots to verify no duplicate Doll is queued!
  game.craftingBox.recipes = {
    Cushion: {
      name: "Cushion", type: "collectible", time: 0,
      ingredients: [{ collectible: "Feather" }, { collectible: "Wool" }],
    },
    Doll: {
      name: "Doll", type: "collectible", time: 2 * 3600 * 1000,
      ingredients: [{ collectible: "Cushion" }, { collectible: "Leather" }, { collectible: "Wool" }],
    },
    "Juicy Doll": {
      name: "Juicy Doll", type: "collectible", time: 8 * 3600 * 1000,
      ingredients: [{ collectible: "Doll" }, { collectible: "Tomato" }, { collectible: "Tomato" }],
    },
  };
  controls["crafting-recipe-1"].value = "Juicy Doll";
  controls["crafting-amount-1"].value = "1";

  // Step 1: starts Cushion (Instant sub-recipe)
  assert.equal(api.tick(game), true);
  assert.equal(events.length, 1);
  assert.deepEqual(events[0].ingredients.slice(0, 2), [{ collectible: "Feather" }, { collectible: "Wool" }]);

  // Confirm Cushion -> quota for Juicy Doll stays 1, immediately chains into Doll (timed sub-recipe)
  game.inventory.Feather -= 1;
  game.inventory.Wool -= 1;
  game.inventory.Cushion = 1;
  api.tick(game);
  assert.equal(controls["crafting-amount-1"].value, "1");
  assert.equal(events.length, 2);
  assert.deepEqual(events[1].ingredients.slice(0, 3), [{ collectible: "Cushion" }, { collectible: "Leather" }, { collectible: "Wool" }]);

  // Confirm Doll queued -> quota stays 1, does NOT queue a 2nd Doll even with VIP 4 slots!
  const dollId = events[1].queueItemId;
  game.inventory.Cushion = 0;
  game.craftingBox.queue.push({ id: dollId, name: "Doll", type: "collectible", startedAt: now, baseDurationMs: 7200000, readyAt: now + 7200000 });
  api.tick(game);
  assert.equal(controls["crafting-amount-1"].value, "1");
  assert.equal(events.length, 2);
  assert.match(controls["crafting-status"].textContent, /đang chờ Doll trong hàng chờ/);

  // Doll finishes -> collect -> immediately starts Juicy Doll!
  game.craftingBox.queue[0].startedAt = now - 8000000;
  game.craftingBox.queue[0].readyAt = now - 1000;
  api.clearSave();
  api.resetCooldown();
  assert.equal(api.tick(game), true);
  assert.equal(events[2].type, "crafting.collected");

  game.craftingBox.queue = [];
  game.inventory.Doll = 1;
  api.tick(game);
  assert.equal(events.length, 4);
  assert.deepEqual(events[3].ingredients.slice(0, 3), [{ collectible: "Doll" }, { collectible: "Tomato" }, { collectible: "Tomato" }]);

  // Confirm Juicy Doll queued -> NOW quota decrements 1 -> 0!
  game.craftingBox.queue.push({ id: events[3].queueItemId, name: "Juicy Doll", type: "collectible", startedAt: now, baseDurationMs: 28800000, readyAt: now + 28800000 });
  api.tick(game);
  assert.equal(controls["crafting-amount-1"].value, "0");
});

test("reports exact missing base ingredient and does not waste sub-recipes when base ingredient is missing", () => {
  const { api, game, controls, events } = setup();
  game.inventory = { Feather: 5, Wool: 9, Leather: 4, Tomato: 0 };
  game.craftingBox.recipes = {
    Doll: {
      name: "Doll", type: "collectible", time: 2 * 3600 * 1000,
      ingredients: [{ collectible: "Leather" }, { collectible: "Wool" }],
    },
    "Juicy Doll": {
      name: "Juicy Doll", type: "collectible", time: 8 * 3600 * 1000,
      ingredients: [{ collectible: "Doll" }, { collectible: "Tomato" }, { collectible: "Tomato" }],
    },
  };
  controls["crafting-recipe-1"].value = "Juicy Doll";
  controls["crafting-amount-1"].value = "1";

  // Tomato (0/2) is missing -> must NOT craft Doll; must report missing Tomato clearly
  assert.equal(api.tick(game), false);
  assert.equal(events.length, 0);
  assert.match(controls["crafting-status"].textContent, /Ô 1 \(Juicy Doll\): thiếu Tomato \(0\/2\)/);
});

test("syncCraftingOptions refreshes when collectibles change even if inventory reference is unchanged", () => {
  const { api, game, controls } = setup();
  game.inventory.Timber = 1;
  game.collectibles = { Timber: [{ id: "t1", coordinates: { x: 1, y: 1 } }] };
  api.tick(game);
  const optBefore = controls["crafting-recipe-1"].options.find(o => o.value === "Basic Bed")?.text;
  assert.match(optBefore, /×0$/);

  // Lift Timber off island (new collectibles object, same inventory reference)
  game.collectibles = {};
  api.resetCooldown();
  api.tick(game);
  const optAfter = controls["crafting-recipe-1"].options.find(o => o.value === "Basic Bed")?.text;
  assert.match(optAfter, /×1$/);
});

test("009-US2: Crafting Box stays disabled across multi-day (>24h) Tornado and respects Autumn Guardian / Balk", () => {
  const DAY = 86400000;
  const now = Date.now();
  const tornadoStart = now - 36 * 3600000; // 36h into a 3-day Tornado (> 24h)
  const tornadoEnd = tornadoStart + 3 * DAY;

  const { api, game, controls, events } = setup({
    weather: {
      forecast: [{ name: "tornado", startAt: tornadoStart, endAt: tornadoEnd }],
      tornado: { startAt: tornadoStart, buildings: [{ name: "Crafting Box", id: "cb-1" }] },
    },
  });
  controls["crafting-recipe-1"].value = "Timber";
  controls["crafting-amount-1"].value = "1";

  // Day 2 (>24h) unprotected -> disabled
  assert.equal(api.tick(game), false);
  assert.equal(events.length, 0);
  assert.match(controls["crafting-status"].textContent, /khóa bởi bão Tornado/);

  // Spent Balk from earlier event -> still disabled
  game.collectibles = { Balk: [{ coordinates: { x: 2, y: 2 }, placedAt: tornadoStart - 10 * DAY, usedUntil: tornadoStart - DAY }] };
  api.resetCooldown();
  assert.equal(api.tick(game), false);
  assert.equal(events.length, 0);

  // Fresh Balk placed mid-event -> unlocked and crafts immediately
  game.collectibles = { Balk: [{ coordinates: { x: 2, y: 2 }, placedAt: now - 1000 }] };
  api.resetCooldown();
  assert.equal(api.tick(game), true);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, "crafting.started");
});

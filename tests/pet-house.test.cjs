const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const assert = require("node:assert/strict");

const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, "utf8");
const constants = source.slice(
  source.indexOf("  const COOKING_BUILDINGS ="),
  source.indexOf("  const FLOWER_COMMON_SEEDS =")
);
const petBody = source.slice(
  source.indexOf("  let petTask = null,"),
  source.indexOf("  function findSleepingPetCandidate(")
);

function setup({
  pets = {},
  inventory = {},
  collectibles = {},
  petHouse = {},
  buildings = {},
  allowedFoods = [],
  wake = true,
  feed = true,
  autoCook = false,
  feedOrder = "default",
  keepStock = 0,
} = {}) {
  let now = Date.parse("2026-12-07T10:00:00Z");
  const sent = [];
  const cookCalls = [];
  const game = {
    pets,
    inventory,
    collectibles,
    petHouse,
    buildings,
    bumpkin: { equipped: {} },
  };
  const c = { farmId: 1, state: game };
  const controls = {
    "pet-wake": { checked: wake },
    "pet-feed": { checked: feed },
    "pet-auto-cook": { checked: autoCook },
    "pet-feed-order": { value: feedOrder },
    "pet-keep-stock": { value: String(keepStock) },
    "pet-status": { textContent: "" },
  };
  const deps = {
    PET_NAP_MS: 2 * 60 * 60 * 1000,
    Date: { now: () => now },
    location: { href: "home" },
    enabled: { pet: true },
    uiEl: id => controls[id] || { checked: allowedFoods.includes(id) },
    fibers: () => [],
    reactRoot: () => null,
    gameContext: () => ({
      gameService: {
        getSnapshot: () => ({ context: c, matches: s => s === "playing" }),
        send: evt => sent.push(evt),
      },
    }),
    danger: () => "",
    log: () => {},
    cookingHasReady: () => false,
    cookingQueueFull: () => false,
    tickCooking: (g, kind) => { cookCalls.push(kind); return true; },
  };

  const api = new Function(
    ...Object.keys(deps),
    `${constants}
     const PET_FOOD_ALLOWED = new Set(${JSON.stringify(allowedFoods)});
     let pending = null, preparedTarget = null, itemSelection = null, power = null, saving = null, woodRow = null,
       cookingTask = null, flowerPlantTask = null, saltTask = null, saltNodeTask = null, axeRestockTask = null,
       seedBuyTask = null, henTask = null, compostTask = null, honeyTask = null, petCookRequest = null;
     const petCookBlocked = new Map(), cookingNextCheck = new Map();
     const uiElOrig = uiEl;
     uiEl = id => id.startsWith("pet-food-") && id !== "pet-food-picker" && id !== "pet-food-summary" && id !== "pet-food-all" && id !== "pet-food-none"
       ? { checked: PET_FOOD_ALLOWED.has(id) } : uiElOrig(id);
     ${petBody}
     return { tickPet, petFoodBuilding, petFilteredRequests, petIsPlaced, petLevelFromXp, petIsNeglected, PET_FOOD_ID, COOKING_BUILDINGS, COOKING_FOODS, getTask: () => petTask, getCookReq: () => petCookRequest };`
  )(...Object.values(deps));

  return {
    api,
    game,
    sent,
    cookCalls,
    controls,
    now: () => now,
    advance: ms => { now += ms; },
  };
}

test("Kitchen and Smoothie Shack are included in COOKING_BUILDINGS and COOKING_FOODS", () => {
  const s = setup();
  assert.equal(s.api.COOKING_BUILDINGS.kitchen, "Kitchen");
  assert.equal(s.api.COOKING_BUILDINGS.smoothie, "Smoothie Shack");
  assert.ok(s.api.COOKING_FOODS.kitchen.includes("Bumpkin Salad"));
  assert.ok(s.api.COOKING_FOODS.smoothie.includes("Grape Juice"));
  assert.equal(s.api.petFoodBuilding("Bumpkin Salad"), "kitchen");
  assert.equal(s.api.petFoodBuilding("Grape Juice"), "smoothie");
  assert.equal(s.api.petFoodBuilding("Mashed Potato"), "firepit");
  assert.equal(s.api.petFoodBuilding("Cheese"), "deli");
});

test("wakes sleeping pet (pet.pet) and confirms by pettedAt", () => {
  const s = setup({
    pets: {
      common: {
        Barkley: {
          name: "Barkley",
          experience: 100,
          pettedAt: Date.parse("2026-12-07T07:00:00Z"),
          requests: { food: ["Mashed Potato"], fedAt: 0 },
        },
      },
    },
    petHouse: { pets: { Barkley: [{ coordinates: { x: 1, y: 1 } }] } },
    feed: false,
  });

  assert.equal(s.api.tickPet(s.game), true);
  assert.deepEqual(s.sent, [{ type: "pet.pet", petId: "Barkley" }]);
  s.game.pets.common.Barkley.pettedAt = s.now();
  assert.equal(s.api.tickPet(s.game), true);
  assert.equal(s.api.getTask(), null);
});

test("feeds awake pet only allowed foods and respects daily foodFed", () => {
  const s = setup({
    pets: {
      common: {
        Barkley: {
          name: "Barkley",
          experience: 6000,
          pettedAt: Date.parse("2026-12-07T09:30:00Z"),
          requests: { food: ["Mashed Potato", "Bumpkin Salad"], foodFed: ["Mashed Potato"], fedAt: Date.parse("2026-12-07T01:00:00Z") },
        },
      },
    },
    collectibles: { Barkley: [{ coordinates: { x: 0, y: 0 } }] },
    inventory: { "Mashed Potato": 2, "Bumpkin Salad": 1 },
    allowedFoods: ["pet-food-mashed-potato", "pet-food-bumpkin-salad"],
    wake: false,
  });

  assert.equal(s.api.tickPet(s.game), true);
  assert.deepEqual(s.sent, [{ type: "pet.fed", petId: "Barkley", food: "Bumpkin Salad" }]);
  s.game.pets.common.Barkley.requests.foodFed.push("Bumpkin Salad");
  assert.equal(s.api.tickPet(s.game), true);
  assert.equal(s.api.getTask(), null);
});

test("auto-cook routes missing allowed food to Kitchen or Smoothie Shack", () => {
  const s = setup({
    pets: {
      common: {
        Barkley: {
          name: "Barkley",
          experience: 6000,
          pettedAt: Date.parse("2026-12-07T09:30:00Z"),
          requests: { food: ["Grape Juice"], fedAt: Date.parse("2026-12-07T01:00:00Z") },
        },
      },
    },
    petHouse: { pets: { Barkley: [{ coordinates: { x: 1, y: 1 } }] } },
    buildings: { "Smoothie Shack": [{ coordinates: { x: 2, y: 2 }, readyAt: 0 }] },
    inventory: {},
    allowedFoods: ["pet-food-grape-juice"],
    autoCook: true,
  });

  assert.equal(s.api.tickPet(s.game), true);
  assert.deepEqual(s.cookCalls, ["smoothie"]);
  assert.deepEqual(s.api.getCookReq(), { kind: "smoothie", food: "Grape Juice" });
});

test("does not feed when no food is selected (default unchecked)", () => {
  const s = setup({
    pets: {
      common: {
        Barkley: {
          name: "Barkley",
          experience: 6000,
          pettedAt: Date.parse("2026-12-07T09:30:00Z"),
          requests: { food: ["Mashed Potato"], fedAt: 0 },
        },
      },
    },
    collectibles: { Barkley: [{ coordinates: { x: 0, y: 0 } }] },
    inventory: { "Mashed Potato": 5 },
    allowedFoods: [],
    wake: false,
  });

  assert.equal(s.api.tickPet(s.game), false);
  assert.equal(s.sent.length, 0);
  assert.match(s.controls["pet-status"].textContent, /chưa tích chọn món/);
});

test("feedOrder sorts feeding priority between easy-first and hard-first", () => {
  const base = {
    pets: {
      common: {
        Peanuts: {
          name: "Peanuts",
          experience: 10000,
          pettedAt: Date.parse("2026-12-07T09:30:00Z"),
          requests: { food: ["Sauerkraut", "Mashed Potato", "Bumpkin Roast"], fedAt: Date.parse("2026-12-06T10:00:00Z") },
        },
      },
    },
    collectibles: { Peanuts: [{ coordinates: { x: 0, y: 0 } }] },
    inventory: { Sauerkraut: 1, "Mashed Potato": 1, "Bumpkin Roast": 1 },
    allowedFoods: ["pet-food-sauerkraut", "pet-food-mashed-potato", "pet-food-bumpkin-roast"],
    wake: false,
  };

  const easyFirst = setup({ ...base, feedOrder: "easy" });
  assert.equal(easyFirst.api.tickPet(easyFirst.game), true);
  assert.deepEqual(easyFirst.sent[0], { type: "pet.fed", petId: "Peanuts", food: "Mashed Potato" });

  const hardFirst = setup({ ...base, feedOrder: "hard" });
  assert.equal(hardFirst.api.tickPet(hardFirst.game), true);
  assert.deepEqual(hardFirst.sent[0], { type: "pet.fed", petId: "Peanuts", food: "Bumpkin Roast" });
});

test("pre-cooks allowed foods to maintain keepStock >= 1 and skips foods already queued", () => {
  const base = {
    pets: {
      common: {
        Peanuts: {
          name: "Peanuts",
          experience: 1000,
          pettedAt: Date.parse("2026-12-07T09:30:00Z"),
          requests: {
            food: ["Pumpkin Soup"],
            fedAt: Date.parse("2026-12-07T09:40:00Z"),
            foodFed: ["Pumpkin Soup"],
          },
        },
      },
    },
    collectibles: { Peanuts: [{ coordinates: { x: 0, y: 0 } }] },
    buildings: { "Fire Pit": [{ coordinates: { x: 2, y: 2 }, readyAt: 0, crafting: [] }] },
    inventory: { "Mashed Potato": 0 },
    allowedFoods: ["pet-food-mashed-potato"],
    wake: false,
    autoCook: true,
    keepStock: 1,
  };

  const needsReserve = setup(base);
  assert.equal(needsReserve.api.tickPet(needsReserve.game), true);
  assert.deepEqual(needsReserve.cookCalls, ["firepit"]);
  assert.deepEqual(needsReserve.api.getCookReq(), { kind: "firepit", food: "Mashed Potato" });

  const alreadyQueued = setup({
    ...base,
    buildings: {
      "Fire Pit": [{
        coordinates: { x: 2, y: 2 },
        readyAt: 0,
        crafting: [{ name: "Mashed Potato", readyAt: Date.parse("2026-12-07T10:05:00Z") }],
      }],
    },
  });
  assert.equal(alreadyQueued.api.tickPet(alreadyQueued.game), false);
  assert.deepEqual(alreadyQueued.cookCalls, []);
});

test("009-US3: PET_REQUESTS.hard includes all 3 Truffle dishes (67 total) and petSortFoods tie-breaks by PET_FOOD_XP", () => {
  const { PET_REQUEST_FOOD_XP, PET_REQUESTS, PET_FOOD_XP, PET_ALL_FOODS, petFilteredRequests, petSortFoods } = new Function(
    `${constants}
     const uiEl = () => null;
     ${petBody}
     return { PET_REQUEST_FOOD_XP, PET_REQUESTS, PET_FOOD_XP, PET_ALL_FOODS, petFilteredRequests, petSortFoods };`
  )();

  assert.equal(PET_ALL_FOODS.length, 67);
  for (const dish of ["Ember-Roasted Truffle Potatoes", "Truffle Cake", "Creamy Truffle Risotto"]) {
    assert.ok(PET_REQUESTS.hard.includes(dish), `${dish} must be in PET_REQUESTS.hard`);
    assert.ok(PET_ALL_FOODS.includes(dish), `${dish} must be in PET_ALL_FOODS`);
  }
  assert.equal(PET_FOOD_XP["Ember-Roasted Truffle Potatoes"], 160);
  assert.equal(PET_FOOD_XP["Truffle Cake"], 515);
  assert.equal(PET_FOOD_XP["Creamy Truffle Risotto"], 515);
  assert.equal(PET_REQUEST_FOOD_XP.easy["Mashed Potato"], 10);
  assert.equal(PET_REQUEST_FOOD_XP.easy["Popcorn"], 30);

  // Level 10+ pet keeps the new Truffle Hard requests
  const filtered = petFilteredRequests({
    experience: 5000,
    requests: { food: ["Mashed Potato", "Boiled Eggs", "Truffle Cake", "Ember-Roasted Truffle Potatoes"] },
  }, false, Date.now());
  assert.deepEqual(filtered, ["Mashed Potato", "Boiled Eggs", "Truffle Cake", "Ember-Roasted Truffle Potatoes"]);

  // Easy order: tier easy->medium->hard, within same tier XP ascending
  const sample = ["Truffle Cake", "Cabbage Cake", "Popcorn", "Mashed Potato", "Pancakes", "Boiled Eggs", "Ember-Roasted Truffle Potatoes"];
  assert.deepEqual(petSortFoods(sample, "easy"), [
    "Mashed Potato", "Popcorn",
    "Boiled Eggs", "Pancakes",
    "Cabbage Cake", "Ember-Roasted Truffle Potatoes", "Truffle Cake",
  ]);

  // Hard order: tier hard->medium->easy, within same tier XP descending
  assert.deepEqual(petSortFoods(sample, "hard"), [
    "Truffle Cake", "Ember-Roasted Truffle Potatoes", "Cabbage Cake",
    "Pancakes", "Boiled Eggs",
    "Popcorn", "Mashed Potato",
  ]);
});

test("010-US1: tickPetWake returns false and clears pending state when enabled.pet or pet-wake is disabled", () => {
  const wakeStart = source.indexOf("  function tickPetWake(");
  const wakeEnd = source.indexOf("  let deliveryTask =", wakeStart);
  const wakeBody = source.slice(wakeStart, wakeEnd);
  let clicked = 0;
  function runWake({ petEnabled, wakeChecked, initialPending = null }) {
    clicked = 0;
    const deps = {
      enabled: { pet: petEnabled },
      uiEl: id => ({ checked: id === "pet-wake" ? wakeChecked : false }),
      findSleepingPetCandidate: () => ({ id: "Barkley", el: {} }),
      click: () => { clicked++; return true; },
      log: () => {},
      status: { textContent: "" },
      performance: { now: () => 1000 },
    };
    const api = new Function(...Object.keys(deps), `
      let petWakePending = ${JSON.stringify(initialPending)}, nextPetWakeCheck = 0,
        pending = null, preparedTarget = null, itemSelection = null, power = null,
        saving = null, woodRow = null, saltTask = null, axeRestockTask = null,
        seedBuyTask = null, henTask = null, compostTask = null, honeyTask = null;
      ${wakeBody}
      return {
        run: () => tickPetWake({ pets: { common: { Barkley: { pettedAt: 0 } } } }, [], { playing: true, autosaving: false, unsaved: 0 }),
        getPending: () => petWakePending,
      };
    `)(...Object.values(deps));
    const ret = api.run();
    return { ret, pending: api.getPending(), clicked };
  }
  const offPet = runWake({ petEnabled: false, wakeChecked: true, initialPending: { id: "Barkley" } });
  assert.equal(offPet.ret, false);
  assert.equal(offPet.pending, null);
  assert.equal(offPet.clicked, 0);

  const offWake = runWake({ petEnabled: true, wakeChecked: false, initialPending: { id: "Barkley" } });
  assert.equal(offWake.ret, false);
  assert.equal(offWake.pending, null);
  assert.equal(offWake.clicked, 0);

  const onBoth = runWake({ petEnabled: true, wakeChecked: true });
  assert.equal(onBoth.ret, true);
  assert.equal(onBoth.clicked, 1);
});

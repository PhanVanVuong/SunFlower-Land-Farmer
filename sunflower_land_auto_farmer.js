// ==UserScript==
// @name         Sunflower Land Auto Farmer
// @namespace    local.sunflower.auto-farmer
// @version      1.5.64
// @description  Tự động chăm cây, trồng lại và dùng Power Skill khi có thông báo sẵn sàng.
// @match        https://sunflower-land.com/*
// @updateURL    https://raw.githubusercontent.com/PhanVanVuong/SunFlower-Land-Farmer/main/sunflower_land_auto_farmer.js
// @downloadURL  https://raw.githubusercontent.com/PhanVanVuong/SunFlower-Land-Farmer/main/sunflower_land_auto_farmer.js
// @run-at       document-end
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      sfl.world
// @noframes
// ==/UserScript==

(() => {
  "use strict";

  if (document.getElementById("sfl-auto-farmer")) return;
  const MIN_DELAY = 1500, MAX_DELAY = 4000;
  const RELOAD_DAY = 24 * 60 * 60 * 1000;
  const RUN_STATE_KEY = "sfl-auto-farmer-running";
  function rememberRunning(value) {
    try { localStorage.setItem(RUN_STATE_KEY, value ? "1" : "0"); } catch {}
  }
  function formatLogTime(ts) {
    const d = new Date(ts);
    const pad = n => String(n).padStart(2, "0");
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }
  function pushStatusLog(entries, text, now = Date.now(), max = 15) {
    const clean = String(text || "").trim();
    if (!clean || entries[0]?.text === clean) return false;
    entries.unshift({ time: formatLogTime(now), text: clean });
    if (entries.length > max) entries.length = max;
    return true;
  }
  const SETTINGS_BACKUP_KEYS = [
    "controls", "kindOrder", "stoneExpanded", "priorityExpanded", "groups",
    "groupOpen", "uiTab", "minimized", "panelWide", "powerSkills",
    "deliveryDisabledNpcs", "seasonalPresets",
  ];
  function parseSettingsBackup(raw) {
    let data;
    try { data = JSON.parse(String(raw || "").trim()); }
    catch { throw new Error("JSON không hợp lệ — hãy kiểm tra lại chuỗi sao lưu."); }
    if (!data || typeof data !== "object" || Array.isArray(data))
      throw new Error("Dữ liệu cấu hình phải là đối tượng JSON.");
    const isPlainObj = v => Boolean(v && typeof v === "object" && !Array.isArray(v));
    if (data.controls !== undefined && !isPlainObj(data.controls))
      throw new Error("Trường controls không đúng định dạng.");
    if (data.kindOrder !== undefined && (!Array.isArray(data.kindOrder) || !data.kindOrder.every(x => typeof x === "string")))
      throw new Error("Trường kindOrder không đúng định dạng.");
    if (data.deliveryDisabledNpcs !== undefined && (!Array.isArray(data.deliveryDisabledNpcs) || !data.deliveryDisabledNpcs.every(x => typeof x === "string")))
      throw new Error("Trường deliveryDisabledNpcs không đúng định dạng.");
    if (data.seasonalPresets !== undefined && !isPlainObj(data.seasonalPresets))
      throw new Error("Trường seasonalPresets không đúng định dạng.");
    if (data.powerSkills !== undefined && !isPlainObj(data.powerSkills))
      throw new Error("Trường powerSkills không đúng định dạng.");
    const cleaned = {};
    for (const key of SETTINGS_BACKUP_KEYS) {
      if (Object.prototype.hasOwnProperty.call(data, key) && data[key] !== undefined)
        cleaned[key] = data[key];
    }
    const coreKeys = ["controls", "kindOrder", "seasonalPresets", "powerSkills", "deliveryDisabledNpcs"];
    if (!coreKeys.some(k => Object.prototype.hasOwnProperty.call(cleaned, k)))
      throw new Error("Không tìm thấy dữ liệu cài đặt Auto Farmer hợp lệ trong JSON.");
    return cleaned;
  }
  function shouldOpenPickerUp(spaceBelow, spaceAbove, minHeight = 200) {
    return Number(spaceBelow) < minHeight && Number(spaceAbove) > Number(spaceBelow);
  }
  function pruneExpiredMaps(maps, now, dailySet = null, todayPrefix = "") {
    let removed = 0;
    for (const m of maps || []) {
      if (!(m instanceof Map)) continue;
      for (const [k, exp] of m) {
        if (Number.isFinite(Number(exp)) && Number(exp) <= now) {
          m.delete(k);
          removed++;
        }
      }
    }
    if (dailySet instanceof Set && todayPrefix) {
      for (const key of dailySet) {
        if (!String(key).includes(todayPrefix)) {
          dailySet.delete(key);
          removed++;
        }
      }
    }
    return removed;
  }
  function humanizeDelay(baseMs, enabled = true, minMs = 10, rng = Math.random) {
    const base = Number(baseMs);
    const floor = Math.max(0, Number(minMs) || 0);
    if (!Number.isFinite(base) || base <= 0) return floor;
    if (!enabled) return Math.max(floor, Math.round(base));
    const r = typeof rng === "function" ? Number(rng()) : Math.random();
    const clamped = Number.isFinite(r) ? Math.min(1, Math.max(0, r)) : 0.5;
    const factor = 0.8 + clamped * 0.4;
    return Math.max(floor, Math.round(base * factor));
  }
  function formatCountdownMs(ms) {
    const totalSec = Math.max(0, Math.ceil(Number(ms || 0) / 1000));
    const m = Math.floor(totalSec / 60), s = totalSec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  function evaluateSessionBreak(state, now, enabled, runMins = 45, breakMins = 4) {
    if (!enabled) {
      return { onBreak: false, startedBreak: false, endedBreak: false, remainingMs: 0, state: { runStartedAt: 0, breakUntil: 0 } };
    }
    const runMs = Math.min(240, Math.max(5, Math.floor(Number(runMins) || 45))) * 60000;
    const breakMs = Math.min(60, Math.max(1, Math.floor(Number(breakMins) || 4))) * 60000;
    const prev = state && typeof state === "object" ? state : { runStartedAt: 0, breakUntil: 0 };
    if (prev.breakUntil > 0) {
      if (now < prev.breakUntil) {
        return { onBreak: true, startedBreak: false, endedBreak: false, remainingMs: prev.breakUntil - now, state: prev };
      }
      return { onBreak: false, startedBreak: false, endedBreak: true, remainingMs: 0, state: { runStartedAt: now, breakUntil: 0 } };
    }
    const runStartedAt = prev.runStartedAt > 0 ? prev.runStartedAt : now;
    if (now - runStartedAt >= runMs) {
      const breakUntil = now + breakMs;
      return { onBreak: true, startedBreak: true, endedBreak: false, remainingMs: breakMs, state: { runStartedAt: 0, breakUntil } };
    }
    return { onBreak: false, startedBreak: false, endedBreak: false, remainingMs: runMs - (now - runStartedAt), state: { runStartedAt, breakUntil: 0 } };
  }
  function recordCaptchaOutcome(prevFails, solved, maxFails = 3) {
    const limit = Math.min(10, Math.max(1, Math.floor(Number(maxFails) || 3)));
    if (solved) return { fails: 0, shouldStop: false, limit };
    const fails = Math.max(0, Math.floor(Number(prevFails) || 0)) + 1;
    return { fails, shouldStop: fails >= limit, limit };
  }
  function taskAdvance(task, stage, now = Date.now()) {
    if (!task || typeof task !== "object") return task;
    task.stage = stage;
    task.at = now;
    return task;
  }
  function taskGuardCaptcha(task, blocked, now = Date.now()) {
    if (!blocked || !task || typeof task !== "object") return false;
    task.at = now;
    task.captchaInterrupted = true;
    return true;
  }
  function taskShouldRetryPostCaptcha(task, now = Date.now(), waitMs = 4000, allowRetry = true) {
    if (!task?.captchaInterrupted || !Number.isFinite(task.at)) return false;
    if (now - task.at <= waitMs) return false;
    delete task.captchaInterrupted;
    return Boolean(allowRetry);
  }
  function taskEvaluateTimeout(task, now = Date.now(), opts = {}) {
    const timeoutMs = Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0 ? opts.timeoutMs : 18000;
    const deferMs = Number.isFinite(opts.deferMs) && opts.deferMs > 0 ? opts.deferMs : 30000;
    const elapsedMs = task && Number.isFinite(task.at) ? Math.max(0, now - task.at) : 0;
    if (!task || !Number.isFinite(task.at) || elapsedMs <= timeoutMs) {
      return { action: "none", elapsedMs, deferMs: 0 };
    }
    if (!opts.autoRecover) return { action: "stop", elapsedMs, deferMs: 0 };
    return { action: opts.hasPendingAction ? "recover-keep-pending" : "recover", elapsedMs, deferMs };
  }
  function taskSnapshotBefore(value) {
    if (value === undefined) return "undefined";
    try { return JSON.stringify(value); } catch { return String(value); }
  }
  function taskHasChanged(before, after) {
    return taskSnapshotBefore(after) !== before;
  }
  const SUPPORTED_POWER_SKILLS = Object.freeze([
    "Instant Growth", "Tree Blitz", "Salt Surge", "Barnyard Rouse",
    "Petal Blessed", "Instant Gratification", "Greenhouse Guru", "Grease Lightning",
  ]);
  const DEFAULT_ENABLED_POWER_SKILLS = new Set(["Instant Growth", "Tree Blitz"]);
  const COOKING_BUILDINGS = { firepit: "Fire Pit", kitchen: "Kitchen", bakery: "Bakery", deli: "Deli", smoothie: "Smoothie Shack", fishmarket: "Fish Market" };
  const SALT_FISH_LEGACY_MAP = {
    "Angel Fish": "Angelfish",
    "Butterfly Fish": "Butterflyfish",
    "Football Fish": "Football fish",
    "Hammerhead Shark": "Hammerhead shark",
    "Napoleonfish": "Napoleanfish",
    "Parrot Fish": "Parrotfish",
    "Seahorse": "Sea Horse",
  };
  const SALT_FISH_NAMES = ["Anchovy", "Angelfish", "Barred Knifejaw", "Blowfish", "Blue Marlin", "Butterflyfish", "Clownfish", "Cobia", "Coelacanth", "Football fish", "Halibut", "Hammerhead shark", "Horse Mackerel", "Mahi Mahi", "Moray Eel", "Muskellunge", "Napoleanfish", "Oarfish", "Olive Flounder", "Parrotfish", "Porgy", "Ray", "Red Snapper", "Rock Blackfish", "Saw Shark", "Sea Bass", "Sea Horse", "Squid", "Sunfish", "Surgeonfish", "Tilapia", "Trout", "Tuna", "Walleye", "Weakfish", "Whale Shark", "White Shark", "Zebra Turkeyfish"];
  const SALT_FISH_ICONS = {
    Angelfish: "angel_fish",
    Butterflyfish: "butterfly_fish",
    Cobia: "copia",
    Napoleanfish: "napoleonfish",
    Parrotfish: "parrot_fish",
    "Sea Horse": "seahorse",
    Weakfish: "weak_fish",
  };
  const FERMENTATION_STATIC_RECIPES = {
    "Pickled Radish": [1, { Radish: 10, Salt: 5 }],
    "Pickled Zucchini": [1, { Zucchini: 75, Salt: 5 }],
    "Pickled Tomato": [1, { Tomato: 15, Salt: 5 }],
    "Pickled Broccoli": [1, { Broccoli: 20, Salt: 5 }],
    "Pickled Onion": [1, { Onion: 10, Salt: 5 }],
    "Pickled Pepper": [1, { Pepper: 30, Salt: 5 }],
    "Pickled Cabbage to Broccoli": [0, { "Pickled Cabbage": 1 }],
    "Sproutroot Surprise": [1, { "Sprout Mix": 5, "Rapid Root": 5, "Refined Salt": 2 }],
    "Turbofruit Mix": [1, { "Rapid Root": 5, "Fruitful Blend": 5, "Refined Salt": 2 }],
    "Greenhouse Glow: Pickled Tomato": [1, { "Pickled Tomato": 1, "Refined Salt": 1 }],
    "Greenhouse Glow: Pickled Zucchini": [1, { "Pickled Zucchini": 1, "Refined Salt": 1 }],
    "Greenhouse Glow: Pickled Broccoli": [1, { "Pickled Broccoli": 1, "Refined Salt": 1 }],
    "Greenhouse Goodie: Pickled Radish": [1, { "Pickled Radish": 1, "Refined Salt": 1 }],
    "Greenhouse Goodie: Pickled Pepper": [1, { "Pickled Pepper": 1, "Refined Salt": 1 }],
    "Greenhouse Goodie: Pickled Onion": [1, { "Pickled Onion": 1, "Refined Salt": 1 }],
    "Salt from Seaweed": [0, { Seaweed: 4 }],
    "Salt from Old Bottle": [0, { "Old Bottle": 8 }],
    "Salt from Crab": [0, { Crab: 4 }],
    "Salt from Bones": [0, { "Camel Bone": 2 }],
  };
  const FERMENTATION_FISH_TIERS = {
    basic: ["Anchovy", "Butterflyfish", "Blowfish", "Clownfish", "Sea Bass", "Sea Horse", "Horse Mackerel", "Halibut", "Squid", "Porgy", "Muskellunge"],
    advanced: ["Red Snapper", "Moray Eel", "Olive Flounder", "Napoleanfish", "Surgeonfish", "Angelfish", "Zebra Turkeyfish", "Ray", "Hammerhead shark", "Barred Knifejaw", "Walleye", "Rock Blackfish", "Tilapia"],
    expert: ["Tuna", "Mahi Mahi", "Blue Marlin", "Oarfish", "Football fish", "Sunfish", "Coelacanth", "Parrotfish", "Whale Shark", "Saw Shark", "White Shark", "Cobia", "Trout", "Weakfish"],
  };
  const FERMENTATION_RECIPES = { ...FERMENTATION_STATIC_RECIPES };
  const FERMENTATION_BAIT_NAMES = [];
  for (const [tier, bait, pickles] of [
    ["basic", "Capsule Bait", ["Pickled Zucchini", "Pickled Tomato"]],
    ["advanced", "Umbrella Bait", ["Pickled Broccoli", "Pickled Pepper"]],
    ["expert", "Crimson Baitfish", ["Pickled Radish", "Pickled Onion"]],
  ]) {
    for (const fish of FERMENTATION_FISH_TIERS[tier]) {
      for (const pickle of pickles) {
        for (const prefix of ["Aged", "Prime Aged"]) {
          const name = `${bait} (${prefix} ${fish}, ${pickle})`;
          FERMENTATION_RECIPES[name] = [1, { [`${prefix} ${fish}`]: 1, [pickle]: 1 }];
          FERMENTATION_BAIT_NAMES.push(name);
        }
      }
    }
  }
  function fermentationIcon(name) {
    const raw = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets";
    if (!name || name === "none") return "";
    if (name === "Pickled Cabbage to Broccoli") return `${raw}/pickled_crops/pickled_broccoli.webp`;
    if (name.startsWith("Pickled ")) return `${raw}/pickled_crops/${name.toLowerCase().replace(/ /g, "_")}.webp`;
    if (name.startsWith("Greenhouse Glow")) return `${raw}/icons/greenhouse_glow.webp`;
    if (name.startsWith("Greenhouse Goodie")) return `${raw}/icons/greenhouse_goodie.webp`;
    if (name === "Sproutroot Surprise") return `${raw}/icons/sproutroot_surprise.webp`;
    if (name === "Turbofruit Mix") return `${raw}/icons/turbofruit_mix.webp`;
    if (name.startsWith("Salt from ")) return `${raw}/resources/salt.webp`;
    if (name.startsWith("Capsule Bait")) return `${raw}/fish/bait/capsule_bait.webp`;
    if (name.startsWith("Umbrella Bait")) return `${raw}/fish/bait/umbrella_bait.webp`;
    if (name.startsWith("Crimson Baitfish")) return `${raw}/fish/bait/crimson_baitfish.webp`;
    return "";
  }
  const COOKING_FOODS = {
    firepit: ["Mashed Potato", "Rhubarb Tart", "Pumpkin Soup", "Reindeer Carrot", "Mushroom Soup", "Popcorn", "Bumpkin Broth", "Cabbers n Mash", "Boiled Eggs", "Kale Stew", "Kale Omelette", "Gumbo", "Rapid Roast", "Fried Tofu", "Rice Bun", "Antipasto", "Pizza Margherita", "Ember-Roasted Truffle Potatoes", "Furikake Sprinkle", "Saltbite", "Crystal Cookie"],
    kitchen: ["Sunflower Crunch", "Mushroom Jacket Potatoes", "Fruit Salad", "Pancakes", "Roast Veggies", "Cauliflower Burger", "Club Sandwich", "Bumpkin Salad", "Bumpkin ganoush", "Goblin's Treat", "Chowder", "Bumpkin Roast", "Goblin Brunch", "Beetroot Blaze", "Steamed Red Rice", "Tofu Scramble", "Fried Calamari", "Fish Burger", "Fish Omelette", "Ocean's Olive", "Seafood Basket", "Fish n Chips", "Sushi Roll", "Caprese Salad", "Spaghetti al Limone", "Creamy Truffle Risotto", "Surimi Rice Bowl", "Creamy Crab Bite", "Crimstone Infused Fish Oil"],
    bakery: ["Sunflower Cake", "Potato Cake", "Pumpkin Cake", "Carrot Cake", "Cabbage Cake", "Beetroot Cake", "Cauliflower Cake", "Parsnip Cake", "Eggplant Cake", "Cornbread", "Radish Cake", "Wheat Cake", "Apple Pie", "Kale & Mushroom Pie", "Orange Cake", "Honey Cake", "Lemon Cheesecake", "Truffle Cake"],
    deli: ["Cheese", "Blueberry Jam", "Fermented Carrots", "Sauerkraut", "Fancy Fries", "Fermented Fish", "Shroom Syrup", "Blue Cheese", "Honey Cheddar"],
    smoothie: ["Purple Smoothie", "Orange Juice", "Apple Juice", "Power Smoothie", "Bumpkin Detox", "Banana Blast", "Grape Juice", "The Lot", "Carrot Juice", "Quick Juice", "Slow Juice", "Sour Shake"],
    fishmarket: ["Fish Flake", "Fish Stick", "Crab Stick", "Fish Oil"],
  };
  const PET_REQUEST_FOOD_XP = {
    easy: {
      "Mashed Potato": 10, "Rhubarb Tart": 10, "Pumpkin Soup": 10, "Reindeer Carrot": 15,
      "Bumpkin Broth": 20, Popcorn: 30, "Sunflower Crunch": 15, "Roast Veggies": 25,
      "Club Sandwich": 25, "Fruit Salad": 30, Cheese: 10, "Quick Juice": 20,
      "Carrot Juice": 30, "Purple Smoothie": 30,
    },
    medium: {
      "Boiled Eggs": 50, "Cabbers n Mash": 65, "Fried Tofu": 85, "Kale Stew": 85,
      "Cauliflower Burger": 65, "Bumpkin Salad": 70, "Goblin's Treat": 95, Pancakes: 135,
      "Bumpkin ganoush": 135, "Tofu Scramble": 130, "Sunflower Cake": 95, Cornbread: 105,
      "Pumpkin Cake": 105, "Potato Cake": 105, "Apple Pie": 110, "Orange Cake": 115,
      "Carrot Cake": 115, "Fermented Carrots": 65, "Blueberry Jam": 95, Sauerkraut: 95,
      "Fancy Fries": 130, "Orange Juice": 80, "Apple Juice": 95, "Power Smoothie": 115,
      "Bumpkin Detox": 130, "Sour Shake": 130,
    },
    hard: {
      "Kale Omelette": 175, "Rice Bun": 255, Antipasto: 275, "Pizza Margherita": 515,
      "Bumpkin Roast": 250, "Goblin Brunch": 250, "Steamed Red Rice": 275, "Caprese Salad": 385,
      "Spaghetti al Limone": 515, "Cabbage Cake": 150, "Wheat Cake": 165, "Cauliflower Cake": 170,
      "Radish Cake": 175, "Beetroot Cake": 175, "Parsnip Cake": 180, "Eggplant Cake": 185,
      "Honey Cake": 315, "Lemon Cheesecake": 515, "Blue Cheese": 385, "Honey Cheddar": 515,
      "Banana Blast": 175, "Grape Juice": 285, "Slow Juice": 430, "The Lot": 195,
      "Ember-Roasted Truffle Potatoes": 160, "Truffle Cake": 515, "Creamy Truffle Risotto": 515,
    },
  };
  const PET_REQUESTS = {
    easy: Object.keys(PET_REQUEST_FOOD_XP.easy),
    medium: Object.keys(PET_REQUEST_FOOD_XP.medium),
    hard: Object.keys(PET_REQUEST_FOOD_XP.hard),
  };
  const PET_FOOD_XP = {
    ...PET_REQUEST_FOOD_XP.easy,
    ...PET_REQUEST_FOOD_XP.medium,
    ...PET_REQUEST_FOOD_XP.hard,
  };
  const PET_ALL_FOODS = [...new Set([...PET_REQUESTS.easy, ...PET_REQUESTS.medium, ...PET_REQUESTS.hard])];
  const PET_FOOD_ID = food => `pet-food-${food.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
  function petFoodTag(food) {
    if (COOKING_FOODS.firepit.includes(food)) return ["FP", "Fire Pit"];
    if (COOKING_FOODS.kitchen.includes(food)) return ["KT", "Kitchen"];
    if (COOKING_FOODS.deli.includes(food)) return ["DL", "Deli"];
    if (COOKING_FOODS.smoothie.includes(food)) return ["SM", "Smoothie Shack"];
    return ["BK", "Bakery"];
  }
  const PET_FOOD_CAKES = new Set(["Sunflower Cake", "Pumpkin Cake", "Potato Cake", "Orange Cake", "Carrot Cake", "Cabbage Cake", "Wheat Cake", "Cauliflower Cake", "Radish Cake", "Beetroot Cake", "Parsnip Cake", "Eggplant Cake", "Honey Cake"]);
  const FOOD_PROCESSED = new Set(["Furikake Sprinkle", "Surimi Rice Bowl", "Creamy Crab Bite", "Crimstone Infused Fish Oil", ...COOKING_FOODS.fishmarket]);
  const FOOD_WEBP = new Set(["Antipasto", "Blue Cheese", "Cheese", "Ember-Roasted Truffle Potatoes", "Honey Cheddar", "Pizza Margherita", "Rhubarb Tart", "Rice Bun", "Furikake Sprinkle", "Fish Flake", "Fish Stick", "Crab Stick", "Fish Oil", "Fried Calamari", "Fish Burger", "Fish Omelette", "Ocean's Olive", "Seafood Basket", "Sushi Roll", "Caprese Salad", "Creamy Truffle Risotto", "Surimi Rice Bowl", "Creamy Crab Bite", "Crimstone Infused Fish Oil", "Steamed Red Rice", "Fish n Chips", "Spaghetti al Limone", "Grape Juice", "The Lot", "Carrot Juice", "Quick Juice", "Slow Juice", "Sour Shake", "Lemon Cheesecake", "Truffle Cake"]);
  const FOOD_SPECIAL = {
    Cornbread: "corn_bread",
    "Kale & Mushroom Pie": "mushroom_kale_pie",
    "Pizza Margherita": "pizza_marguerita",
    "Honey Cheddar": "honey_chedder",
    "Goblin's Treat": "goblins_treat",
    "Ocean's Olive": "oceans_olive",
    "Mushroom Jacket Potatoes": "mushroom_jacket_potato",
    Saltbite: "salt_snack",
    "Steamed Red Rice": "red_rice",
    "Fish n Chips": "fish_and_chips",
    "Spaghetti al Limone": "spaghetti_al_limone2",
  };
  function cookingIcon(food) {
    if (!Object.values(COOKING_FOODS).some(items => items.includes(food)) && !PET_ALL_FOODS.includes(food)) return "";
    if (food === "Fish Oil") return "https://sunflower-land.com/game-assets/animals/foods/fish_oil.webp";
    const file = FOOD_SPECIAL[food] || food.toLowerCase().replace(/'/g, "").replace(/[ -]/g, "_");
    const folder = FOOD_PROCESSED.has(food) ? "processedFoods" : PET_FOOD_CAKES.has(food) ? "food/cakes" : "food";
    return `https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/${folder}/${file}.${FOOD_WEBP.has(food) ? "webp" : "png"}`;
  }
  const FLOWER_COMMON_SEEDS = ["Sunpetal Seed", "Bloom Seed", "Lily Seed"];
  const FLOWER_SEASON_SEEDS = { spring: "Lavender Seed", summer: "Gladiolus Seed", autumn: "Clover Seed", winter: "Edelweiss Seed" };
  function seasonalFlowerSeeds(season) {
    return FLOWER_SEASON_SEEDS[season] ? [...FLOWER_COMMON_SEEDS, FLOWER_SEASON_SEEDS[season]] : [];
  }
  const FLOWER_BREEDS = [
    { Sunflower: 50, Beetroot: 10, Cauliflower: 5, Parsnip: 5, Eggplant: 5, Radish: 5, Kale: 5, Blueberry: 3, Apple: 3, Banana: 3 },
    { Rhubarb: 25, Pepper: 15, Onion: 10, Artichoke: 8, Barley: 5 },
  ];
  for (const [index, species] of [[0, ["Pansy", "Cosmos", "Balloon Flower", "Daffodil", "Carnation", "Lotus"]],
    [1, ["Edelweiss", "Gladiolus", "Lavender", "Clover"]]]) {
    for (const name of species) for (const color of ["Red", "Yellow", "Purple", "White", "Blue"])
      FLOWER_BREEDS[index][`${color} ${name}`] = 1;
  }
  for (const name of ["Prism Petal", "Celestial Frostbloom", "Primula Enigma"]) FLOWER_BREEDS[0][name] = 1;
  // SFL World flower recipes, checked 2026-11-19.
  const FLOWER_RECIPES = Object.fromEntries(`
Red Pansy|Sunpetal Seed|Radish,Banana,Red Cosmos,Purple Daffodil,Red Balloon Flower,Red Lotus,Primula Enigma|
Yellow Pansy|Sunpetal Seed|Sunflower,Apple,Red Pansy,Red Daffodil,Yellow Balloon Flower,Yellow Carnation|
Purple Pansy|Sunpetal Seed|Blue Pansy,Purple Balloon Flower,Purple Carnation|Purple Cosmos,Blue Pansy,Purple Pansy
White Pansy|Sunpetal Seed|Yellow Cosmos|Yellow Pansy,Yellow Cosmos,White Pansy
Blue Pansy|Sunpetal Seed|Purple Cosmos,White Pansy,White Cosmos,White Daffodil,Blue Daffodil,White Carnation|Purple Cosmos,Blue Pansy
Red Cosmos|Sunpetal Seed|Yellow Daffodil,Purple Lotus|White Lotus,Yellow Daffodil,Red Cosmos
Yellow Cosmos|Sunpetal Seed|Yellow Pansy,White Balloon Flower,Red Carnation|Yellow Pansy,Yellow Cosmos
Purple Cosmos|Sunpetal Seed|Beetroot,Eggplant,Kale,Blue Cosmos,Blue Balloon Flower,Celestial Frostbloom|
White Cosmos|Sunpetal Seed|Prism Petal,Yellow Lotus|Red Pansy,Yellow Lotus,White Cosmos
Blue Cosmos|Sunpetal Seed|Cauliflower,Parsnip,Blueberry,Purple Pansy,White Lotus,Blue Carnation|
Prism Petal|Sunpetal Seed|Blue Lotus|Purple Cosmos,Blue Pansy,Blue Lotus,Prism Petal
Red Balloon Flower|Bloom Seed|Sunflower,Beetroot,Apple,Banana,Purple Pansy,Red Pansy,Red Daffodil,Yellow Daffodil,Purple Daffodil,Yellow Carnation|
Yellow Balloon Flower|Bloom Seed|Yellow Lotus|Red Pansy,Yellow Lotus,Yellow Balloon Flower
Purple Balloon Flower|Bloom Seed|Blue Carnation|Purple Daffodil,Blue Carnation,Purple Balloon Flower
White Balloon Flower|Bloom Seed|White Cosmos,Blue Daffodil,White Daffodil,White Balloon Flower|Yellow Pansy,Yellow Cosmos,White Daffodil,White Balloon Flower
Blue Balloon Flower|Bloom Seed|Cauliflower,Parsnip,Eggplant,Kale,Blue Pansy,Blue Cosmos,Purple Cosmos,Blue Balloon Flower,Celestial Frostbloom|
Red Daffodil|Bloom Seed|Yellow Pansy,Yellow Balloon Flower,Red Carnation,Primula Enigma|Yellow Pansy,Red Daffodil
Yellow Daffodil|Bloom Seed|Red Cosmos,White Carnation,White Lotus|White Lotus,Yellow Daffodil
Purple Daffodil|Bloom Seed|Radish,Blueberry,Red Balloon Flower,Red Lotus,Blue Lotus|
White Daffodil|Bloom Seed|Yellow Cosmos,Prism Petal|Yellow Pansy,Yellow Cosmos,White Daffodil
Blue Daffodil|Bloom Seed|Purple Balloon Flower,Purple Carnation,Purple Lotus|Purple Carnation,Blue Daffodil
Celestial Frostbloom|Bloom Seed|White Pansy|Yellow Pansy,Yellow Cosmos,White Pansy,Celestial Frostbloom
Red Carnation|Lily Seed|Purple Pansy|Purple Cosmos,Blue Pansy,Purple Pansy,Red Carnation
Yellow Carnation|Lily Seed|Sunflower,Yellow Cosmos,Red Lotus,White Carnation|
Purple Carnation|Lily Seed|Eggplant,Blueberry,Apple,Blue Cosmos,Blue Balloon Flower,Purple Lotus|
White Carnation|Lily Seed|Yellow Pansy,White Cosmos,Prism Petal,Yellow Daffodil,Celestial Frostbloom|Yellow Pansy,White Carnation
Blue Carnation|Lily Seed|Purple Daffodil,White Balloon Flower,Primula Enigma|Purple Daffodil,Blue Carnation
Red Lotus|Lily Seed|Beetroot,Radish,Purple Cosmos,Red Balloon Flower,Yellow Balloon Flower,Purple Carnation,Yellow Carnation,Red Carnation|
Yellow Lotus|Lily Seed|Red Pansy,Red Cosmos,Red Daffodil,Yellow Lotus|Red Pansy,Yellow Lotus
Purple Lotus|Lily Seed|Blue Carnation|Purple Daffodil,Blue Carnation,Purple Lotus
White Lotus|Lily Seed|Cauliflower,Parsnip,Kale,Banana,White Pansy,Blue Daffodil,Blue Lotus,White Lotus|
Blue Lotus|Lily Seed|Blue Pansy,White Daffodil|Purple Cosmos,Blue Pansy,Blue Lotus
Primula Enigma|Lily Seed|Purple Balloon Flower|Purple Daffodil,Blue Carnation,Purple Balloon Flower,Primula Enigma
Red Edelweiss|Edelweiss Seed|Artichoke,Barley,Yellow Edelweiss,Yellow Lavender,Purple Lavender,Red Clover|
Yellow Edelweiss|Edelweiss Seed|Onion,Red Edelweiss,Yellow Gladiolus,Red Lavender,White Lavender|
Purple Edelweiss|Edelweiss Seed|Rhubarb,Pepper,Red Gladiolus,Purple Gladiolus,Blue Gladiolus,Blue Lavender,Blue Clover|
White Edelweiss|Edelweiss Seed|Blue Edelweiss,Yellow Clover|
Blue Edelweiss|Edelweiss Seed|Purple Edelweiss,White Edelweiss,White Gladiolus,Purple Clover,White Clover|
Red Gladiolus|Gladiolus Seed|Yellow Edelweiss|
Yellow Gladiolus|Gladiolus Seed|Pepper,Onion,Barley,Yellow Gladiolus,White Gladiolus,Red Lavender,Yellow Lavender,White Lavender,Yellow Clover|
Purple Gladiolus|Gladiolus Seed|Artichoke,Red Edelweiss,Red Gladiolus,Purple Gladiolus,Red Clover,Purple Clover|
White Gladiolus|Gladiolus Seed|White Edelweiss,Blue Edelweiss,Blue Gladiolus|
Blue Gladiolus|Gladiolus Seed|Rhubarb,Purple Edelweiss,Purple Lavender,Blue Lavender,White Clover,Blue Clover|
Red Lavender|Lavender Seed|Pepper,Artichoke,Red Edelweiss,Purple Edelweiss,Red Lavender,Purple Lavender,Yellow Clover|
Yellow Lavender|Lavender Seed|Red Gladiolus,Yellow Gladiolus,White Gladiolus,Yellow Lavender,Red Clover|
Purple Lavender|Lavender Seed|Blue Lavender,Purple Gladiolus|
White Lavender|Lavender Seed|Rhubarb,Onion,Barley,Yellow Edelweiss,Blue Gladiolus,White Lavender|
Blue Lavender|Lavender Seed|White Edelweiss,Blue Edelweiss,Purple Clover,White Clover,Blue Clover|
Red Clover|Clover Seed|Red Edelweiss,Purple Clover|
Yellow Clover|Clover Seed|Pepper,Onion,Barley,Yellow Edelweiss,Red Gladiolus,Yellow Lavender,White Lavender,Yellow Clover|
Purple Clover|Clover Seed|Red Lavender,Red Clover|
White Clover|Clover Seed|Blue Edelweiss,Yellow Gladiolus,Blue Lavender|
Blue Clover|Clover Seed|Rhubarb,Artichoke,Purple Edelweiss,White Edelweiss,Purple Gladiolus,White Gladiolus,Blue Gladiolus,Purple Lavender,White Clover,Blue Clover|
`.trim().split("\n").map(line => {
    const [name, seed, inputs, chain] = line.split("|");
    return [name, { seed, inputs: inputs ? inputs.split(",") : [], chain: chain ? chain.split(",") : [] }];
  }));
  const CAPTCHA_SELECTOR = 'iframe[src*="captcha"],iframe[src*="challenges.cloudflare.com"],.h-captcha,.g-recaptcha,[data-testid*="captcha"]';
  let autoStartTimer = 0, autoStartPending = false;
  let petWakePending = null;
  let nextPetWakeCheck = 0;
  const PET_NAP_MS = 2 * 60 * 60 * 1000;
  const isMining = kind => kind === "wood" || kind === "stone" || kind === "fruitStump";

  const enabled = { wood: true, stone: false, crop: false, fruit: true, flower: true, hen: false, pet: false, honey: true, compost: true, salt: false, crafting: false, delivery: false, saltNode: false, firepit: false, kitchen: false, bakery: false, deli: false, smoothie: false, fishmarket: false };
  let running = false, timer = 0, lastClick = 0, pending = null;
  const failures = new Map();
  let initialURL = location.href;
  const kinds = Object.keys(enabled);
  let power = null, nextPowerCheck = 0;
  let autoCloseBeforePower = null;
  let saving = null;
  const DIALOG_WAIT = "Có hộp thoại hoặc CAPTCHA; hãy xử lý thủ công.";
  let dialogWaitAt = null;
  let itemSelection = null;
  let preparedTarget = null;
  let idleScans = 0;
  let woodRow = null;
  let lastWoodChopAt = null;
  let activeKind = null, activeKindEmptySince = null;
  let sessionBreak = { runStartedAt: 0, breakUntil: 0 };
  let captchaConsecutiveFails = 0;
  const taskKind = candidate => candidate.kind === "fruitStump" ? "fruit" : candidate.kind;
  const CROP_SEASONS = {
    spring: ["Sunflower", "Rhubarb", "Carrot", "Cabbage", "Soybean", "Corn", "Wheat", "Kale", "Barley"],
    summer: ["Sunflower", "Potato", "Zucchini", "Pepper", "Beetroot", "Cauliflower", "Eggplant", "Radish", "Wheat"],
    autumn: ["Potato", "Pumpkin", "Carrot", "Yam", "Broccoli", "Soybean", "Wheat", "Barley", "Artichoke"],
    winter: ["Potato", "Cabbage", "Beetroot", "Cauliflower", "Parsnip", "Onion", "Turnip", "Wheat", "Kale"],
  };
  const FRUIT_SEASONS = {
    spring: ["Tomato Seed", "Blueberry Seed", "Orange Seed"],
    summer: ["Lemon Seed", "Orange Seed", "Banana Plant"],
    autumn: ["Tomato Seed", "Apple Seed", "Banana Plant"],
    winter: ["Lemon Seed", "Blueberry Seed", "Apple Seed"],
  };
  function seasonalFruitSeeds(game) {
    const seeds = FRUIT_SEASONS[game.season?.season];
    if (!seeds) return [];
    // Full Moon berries can be planted in every season; show owned event seeds.
    return [...seeds, ...["Celestine Seed", "Lunara Seed", "Duskberry Seed"]
      .filter(seed => Number(game.inventory?.[seed] ?? 0) >= 1)];
  }
  function seasonalCropSeeds(season, game = null) {
    const crops = CROP_SEASONS[season];
    if (!crops) return [];
    const base = crops.map(name => `${name} Seed`);
    const ownedEvent = ["Saltwort Seed", "Crystal Leaf Seed"]
      .filter(seed => Number(game?.inventory?.[seed] ?? 0) >= 1);
    return [...base, ...ownedEvent];
  }

  const _uiCache = new Map();
  function uiEl(id) { let el = _uiCache.get(id); if (!el) { el = ui.getElementById(id); if (el) _uiCache.set(id, el); } return el; }
  function log(message, level = "info") {
    const colors = { info: "#38bdf8", success: "#22c55e", warn: "#f59e0b", error: "#ef4444" };
    console.log(`%c[AutoBot] ${message}`, `color:${colors[level]};font-weight:bold`);
    if (status) status.textContent = message;
    const runState = uiEl("run-state");
    if (runState) {
      runState.textContent = running ? (dialogWaitAt !== null ? "Chờ hộp thoại" : "Đang chạy") : autoStartPending ? "Đang chờ" : "Đang tắt";
      runState.style.color = running ? "#4ade80" : "#94a3b8";
      uiEl("start").disabled = running;
    }
    const miniBtn = uiEl("mini-toggle-btn");
    if (miniBtn && !miniBtn.classList.contains("is-confirming")) {
      const active = running || autoStartPending;
      miniBtn.textContent = active ? "■" : "▶";
      miniBtn.classList.toggle("is-running", active);
      miniBtn.title = active ? "Tắt Auto Farmer (bấm 2 lần)" : "Bật Auto Farmer";
      miniBtn.setAttribute("aria-label", miniBtn.title);
    }
  }

  const PANEL_GA = "https://sunflower-land.com/game-assets";
  const PANEL_RAW = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets";
  const PANEL_GAME_ICONS = Object.freeze({
    "tab-farm": `${PANEL_GA}/icons/plant.png`,
    "tab-mining": `${PANEL_GA}/tools/stone_pickaxe.png`,
    "tab-care": `${PANEL_GA}/resources/animals/chicken.png`,
    "tab-cooking": `${PANEL_GA}/buildings/fire_pit.png`,
    "tab-craft": `${PANEL_GA}/tools/hammer.png`,
    "tab-delivery": `${PANEL_GA}/icons/basket.png`,
    "tab-social": `${PANEL_GA}/icons/heart.png`,
    "tab-settings": `${PANEL_GA}/icons/settings.png`,
    crop: `${PANEL_GA}/crops/sprout.webp`,
    fruit: `${PANEL_RAW}/resources/apple.png`,
    flower: `${PANEL_RAW}/flowers/red_pansy.webp`,
    speed: `${PANEL_GA}/icons/stopwatch.png`,
    wood: `${PANEL_GA}/resources/tree.png`,
    stone: `${PANEL_GA}/resources/stone.png`,
    saltNode: `${PANEL_GA}/tools/salt_rake.webp`,
    hen: `${PANEL_GA}/buildings/hen_house.png`,
    pet: `${PANEL_GA}/buildings/pet_house_red.webp`,
    honey: `${PANEL_RAW}/resources/honey.png`,
    compost: `${PANEL_GA}/composters/composter_basic.webp`,
    firepit: `${PANEL_GA}/buildings/fire_pit.png`,
    kitchen: `${PANEL_GA}/buildings/kitchen.png`,
    bakery: `${PANEL_GA}/buildings/bakery.png`,
    deli: `${PANEL_GA}/buildings/deli.png`,
    smoothie: `${PANEL_RAW}/food/purple_smoothie.png`,
    fishmarket: `${PANEL_GA}/buildings/fish_market.webp`,
    salt: `${PANEL_GA}/buildings/aging_shed_1.webp`,
    crafting: `${PANEL_RAW}/buildings/crafting_table.webp`,
    delivery: `${PANEL_GA}/buildings/bounty_board.png`,
    social: `${PANEL_GA}/icons/player.png`,
    gift: `${PANEL_RAW}/icons/gift.png`,
    priority: `${PANEL_GA}/icons/drag.png`,
    power: `${PANEL_GA}/icons/lightning.png`,
    map: `${PANEL_GA}/icons/world.webp`,
    backup: `${PANEL_RAW}/icons/save.webp`,
    general: `${PANEL_GA}/icons/settings.png`,
    "hen-care": `${PANEL_GA}/icons/heart.png`,
    "hen-feed": `${PANEL_GA}/animals/foods/omnifeed.webp`,
    "hen-food-kernel": `${PANEL_GA}/animals/foods/kernel_blend_v2.webp`,
    "hen-food-hay": `${PANEL_GA}/animals/foods/hay.webp`,
    "hen-food-barley": `${PANEL_GA}/animals/foods/nutri_barley_v2.webp`,
    "hen-food-mixed": `${PANEL_GA}/animals/foods/mixed_grain_v2.webp`,
    "hen-collect": `${PANEL_GA}/resources/animals/egg.png`,
    "hen-cure": `${PANEL_GA}/animals/foods/barn_delight.webp`,
    "hen-bounty-ticket": `${PANEL_RAW}/icons/ticket.png`,
    "hen-bounty-coins": `${PANEL_GA}/ui/coins.png`,
    "hen-auto-buy": `${PANEL_GA}/resources/animals/chicken.png`,
    "auto-buy-axe": `${PANEL_GA}/tools/axe.png`,
    "auto-buy-pickaxe": `${PANEL_GA}/tools/stone_pickaxe.png`,
    "auto-buy-salt-rake": `${PANEL_GA}/tools/salt_rake.webp`,
    "auto-daily-shipment": `${PANEL_RAW}/icons/chest.png`,
    "auto-axe-restock": `${PANEL_RAW}/icons/gem.webp`,
    "buy-seed-crop": `${PANEL_GA}/icons/seeds.png`,
    "buy-seed-fruit": `${PANEL_RAW}/resources/apple.png`,
    "buy-seed-flower": `${PANEL_RAW}/flowers/sunpetal_seed.webp`,
    "auto-harvest-flower": `${PANEL_RAW}/flowers/red_pansy.webp`,
    "auto-plant-flower": `${PANEL_GA}/icons/seedling.png`,
    "auto-map-view": `${PANEL_GA}/icons/world.webp`,
    "compost-bin": `${PANEL_GA}/composters/composter_basic.webp`,
    "compost-turbo": `${PANEL_GA}/composters/composter_advanced.webp`,
    "compost-premium": `${PANEL_GA}/composters/composter_expert.webp`,
    "auto-next-seed": `${PANEL_GA}/icons/arrow_right.png`,
    "auto-recover": `${PANEL_GA}/icons/confirm.png`,
    "auto-continue-disaster": `${PANEL_GA}/icons/sunflorea.png`,
    "auto-close-dialog": `${PANEL_GA}/icons/close.png`,
    "auto-daily-reward": `${PANEL_RAW}/icons/letter.png`,
    "auto-reward-box": `${PANEL_RAW}/icons/chest.png`,
    "auto-love-island": `${PANEL_RAW}/rewardBoxes/bronze_love_box.webp`,
    "auto-gift-claim": `${PANEL_RAW}/icons/gift.png`,
    "auto-gift-send": `${PANEL_RAW}/icons/love_letter.png`,
    "auto-solve-captcha": `${PANEL_GA}/icons/search.png`,
    "anti-ban-jitter": `${PANEL_GA}/icons/timer.png`,
    "anti-ban-break": `${PANEL_GA}/icons/sleeping.webp`,
    "auto-reload": `${PANEL_GA}/icons/stopwatch.png`,
    "auto-giant-fruit": `${PANEL_RAW}/resources/orange.png`,
    "pet-wake": `${PANEL_GA}/icons/heart.png`,
    "pet-feed": `${PANEL_RAW}/food/pumpkin_soup.png`,
    "pet-auto-cook": `${PANEL_GA}/buildings/fire_pit.png`,
    "delivery-sfl": `${PANEL_RAW}/icons/flower_token.webp`,
    "delivery-coins": `${PANEL_GA}/ui/coins.png`,
    "delivery-ticket": `${PANEL_RAW}/icons/ticket.png`,
    "delivery-confirm": `${PANEL_GA}/icons/confirm.png`,
    "delivery-heart": `${PANEL_RAW}/icons/delivery_heart.webp`,
    "delivery-medal": `${PANEL_RAW}/icons/red_medal_short.webp`,
    "delivery-npc-fallback": `${PANEL_RAW}/npcs/silhouette.webp`,
    "delivery-ticket-duende": `${PANEL_RAW}/icons/beetle_wing.webp`,
    "delivery-ticket-ascension": `${PANEL_RAW}/icons/shiny_feather.webp`,
    "delivery-ticket-salt": `${PANEL_RAW}/icons/salt_rock_ticket.webp`,
  });
  function panelIconHtml(key, fallback = "") {
    const src = PANEL_GAME_ICONS[key];
    if (!src) return fallback;
    const fb = String(fallback || "").replace(/"/g, "&quot;");
    return `<img class="panel-game-icon" src="${src}" alt="" loading="lazy" data-fallback="${fb}">`;
  }
  const host = document.createElement("div");
  host.id = "sfl-auto-farmer";
  host.style.cssText = "position:fixed;right:12px;top:80px;z-index:2147483647;display:block;visibility:visible;opacity:1";
  const ui = host.attachShadow({ mode: "open" });
  ui.innerHTML = `
    <style>
      :host{all:initial;--bg:#101b1b;--card:#172625;--line:#344a44;--muted:#a4b7af;--accent:#b4e181;--text:#eef5e9;color-scheme:dark}
      *{box-sizing:border-box} [hidden]{display:none!important}
      section{font:12px/1.5 "Segoe UI",system-ui,sans-serif;color:var(--text);background:var(--bg);border:1px solid #526457;border-radius:16px;width:320px;max-width:calc(100vw - 24px);padding:12px;box-shadow:0 18px 48px #0006;display:flex;flex-direction:column;overflow:hidden;max-height:calc(100vh - var(--panel-top,80px) - 12px)}
      :host([data-wide]) section{width:400px}
      #drag-handle{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-shrink:0;padding:0 0 8px;cursor:grab;touch-action:none;user-select:none}
      #drag-handle.dragging{cursor:grabbing}.brand{display:flex;align-items:center;gap:7px;min-width:0;flex:1}.brand-icon{display:grid;place-items:center;width:28px;height:28px;border-radius:8px;background:#293d26;font-size:16px;overflow:hidden;flex:none}.brand-row{display:flex;align-items:center;gap:5px;min-width:0;flex-wrap:nowrap}.brand-title{font-size:13px;font-weight:700;letter-spacing:.2px;white-space:nowrap}.brand-ver{font-size:9px;font-weight:700;padding:1px 5px;border-radius:5px;background:#1d3326;border:1px solid #3c5c43;color:#a8d982;letter-spacing:.3px;flex:none}
      #run-state{display:inline-flex;align-items:center;gap:4px;font-size:9.5px;font-weight:600;padding:1px 6px;border-radius:999px;background:#15251f;border:1px solid #2b4036;white-space:nowrap;flex:none}#run-state::before{content:'●';font-size:7px}
      button,input,select{font:inherit}button{cursor:pointer;border:1px solid var(--line);background:#22332e;color:var(--text);border-radius:8px;padding:7px 10px;margin:0;min-height:30px}button:hover{background:#30493c;border-color:#7c9c6e}button:disabled{opacity:.4;cursor:default}
      .header-actions{display:flex;align-items:center;gap:4px;flex:none}#mini-toggle-btn,#width-btn,#minimize-btn{flex:none;width:26px;height:26px;min-height:26px;padding:0;background:transparent;color:var(--muted)}#mini-toggle-btn{display:none;font-size:11px;font-weight:700;background:var(--accent);border-color:var(--accent);color:#182813}#mini-toggle-btn.is-running{background:#352726;border-color:#66433b;color:#ffc4b7}#mini-toggle-btn.is-confirming{background:#7f1d1d;border-color:#ef4444;color:#fff}#width-btn{font-size:13px}#minimize-btn{font-size:18px;color:var(--text)}
      #panel-controls{flex-shrink:0;padding-bottom:6px}.actions{display:grid;grid-template-columns:1fr 1fr;gap:6px}.actions button{font-weight:700;min-height:32px}#start{background:var(--accent);border-color:var(--accent);color:#182813}#stop{color:#ffc4b7;background:#352726;border-color:#66433b}
      .panel-nav{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));background:#0b1515;padding:3px;border-radius:10px;margin-top:7px;gap:3px}.panel-nav button{position:relative;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:4px 2px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--muted);min-height:38px;line-height:1.15}.panel-nav button:hover{background:#182924;color:var(--text);border-color:#2c4237}.panel-nav button[aria-pressed=true]{background:#253a2b;color:#e5fad0;border-color:#4b6e4e;box-shadow:0 1px 4px #0005;font-weight:650}.panel-nav .tab-icon{display:grid;place-items:center;height:18px;font-size:13px;line-height:1}.panel-nav .tab-label{font-size:9.5px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.panel-nav button.has-active::after{content:"";position:absolute;top:4px;right:5px;width:5px;height:5px;border-radius:50%;background:#4ade80;box-shadow:0 0 5px #4ade80b3}
      .panel-game-icon{width:16px;height:16px;object-fit:contain;image-rendering:pixelated;flex:none;vertical-align:middle}.panel-nav .tab-icon .panel-game-icon{width:17px;height:17px}.panel-card>summary .panel-game-icon{width:16px;height:16px}.hen-option-icon .panel-game-icon,.option-icon .panel-game-icon{width:18px;height:18px}.hen-food-icon{display:grid;place-items:center;width:24px;height:24px;flex:none}.hen-food-icon .panel-game-icon{width:22px;height:22px}#group-priorities .priority-tile-icon{display:inline-grid;place-items:center;width:16px;height:16px;flex:none}#group-priorities .priority-tile-icon .panel-game-icon{width:15px;height:15px}.delivery-section-head{display:inline-flex;align-items:center;gap:5px}.delivery-section-head .panel-game-icon{width:15px;height:15px}
      #panel-content{min-height:0;flex:1 1 auto;overflow:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:#4c6252 transparent;overscroll-behavior:contain;padding-right:3px}.toolbar{padding:0}
      .panel-card{background:var(--card);border:1px solid var(--line);border-radius:10px;margin:0 0 5px;padding:0 9px;transition:border-color .15s}.panel-card.card-on{border-color:#3d6346}.panel-card>summary{display:flex;align-items:center;gap:6px;min-height:33px;list-style:none;font-weight:650;color:#dce9db;cursor:pointer;user-select:none}.panel-card>summary::-webkit-details-marker{display:none}.panel-card>summary::after{content:'›';margin-left:4px;color:#8ba08b;font-size:17px;line-height:1;flex:none}.panel-card>summary:not(:has(.card-pill))::after{margin-left:auto}.panel-card[open]>summary{color:var(--accent);border-bottom:1px solid var(--line);margin-bottom:7px}.panel-card[open]>summary::after{transform:rotate(90deg)}.panel-card[open]{padding-bottom:8px}
      .card-pill{margin-left:auto;flex:none;min-height:19px;height:19px;padding:0 7px;border-radius:999px;font-size:9px;font-weight:700;letter-spacing:.4px;border:1px solid #593333;background:#2b1919;color:#f8b4b4;line-height:1}.card-pill:hover{border-color:#ef4444;background:#3d2020}.card-pill.on{border-color:#348249;background:#163822;color:#86efac}.card-pill.on:hover{border-color:#4ade80;background:#1d4a2d}
      label{display:block;color:#d0ded2;margin:7px 0;font-size:11px}label:has(>input[type=checkbox]){display:flex;align-items:center;gap:8px;cursor:pointer;line-height:1.45;min-height:25px}
      input[type=checkbox]{flex:none;appearance:none;width:16px;height:16px;border:1px solid #6d8174;border-radius:5px;background:#0c1916;margin:0;display:grid;place-items:center;cursor:pointer}input[type=checkbox]:checked{background:var(--accent);border-color:var(--accent)}input[type=checkbox]:checked::after{content:'✓';color:#18301a;font-size:12px;font-weight:900}
      select,input[type=number],input[type=text]{width:100%;min-height:32px;border:1px solid #40554a;border-radius:7px;background:#0f1d1a;color:var(--text);padding:6px 8px;margin-top:4px;outline:none}input:hover,select:hover{border-color:#718d72}
      :focus-visible{outline:2px solid var(--accent);outline-offset:2px}.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.fields label{min-width:0}.fields input{width:100%}small{display:block;color:var(--muted);font-size:10px;line-height:1.55;margin:5px 0}p{margin:7px 0 0;overflow-wrap:anywhere}
      #status-wrap{flex-shrink:0;border:1px solid #3c5142;border-left:3px solid var(--accent);background:#15251d;border-radius:8px;margin:5px 0 0;padding:5px 8px}
      #status-head{display:flex;align-items:center;justify-content:space-between;gap:6px;cursor:pointer;user-select:none}.status-label{letter-spacing:1px;font-size:8.5px;font-weight:700;color:#a9ca8f}#status-log-meta{font-size:9px;color:var(--muted)}
      #status{margin:2px 0 0;padding:0;border:0;background:transparent;font-size:10.5px;line-height:1.35;max-height:46px;overflow:auto;scrollbar-width:thin;cursor:pointer}
      #status-log-panel{margin-top:6px;padding-top:5px;border-top:1px solid #2b4034}
      .status-log-tools{display:flex;align-items:center;gap:4px;margin-bottom:4px;font-size:9px;color:var(--muted)}.status-log-tools span{margin-right:auto}.status-log-tools button{min-height:20px;padding:1px 6px;font-size:9px}
      #status-log-list{max-height:130px;overflow-y:auto;scrollbar-width:thin;display:flex;flex-direction:column;gap:2px;font-size:9.5px;line-height:1.35}
      .status-log-row{display:flex;gap:5px;color:#cfe0d0}.status-log-time{color:#8fb28b;font-variant-numeric:tabular-nums;flex:none}
      :host([data-collapsed]) section{width:250px;padding:8px 10px}:host([data-collapsed]) #panel-controls,:host([data-collapsed]) #width-btn,:host([data-collapsed]) .brand-ver,:host([data-collapsed]) #status-head,:host([data-collapsed]) #status-log-panel{display:none}:host([data-collapsed]) #mini-toggle-btn{display:inline-grid;place-items:center}:host([data-collapsed]) #drag-handle{padding-bottom:0}:host([data-collapsed]) #status-wrap{margin:6px 0 0;padding:4px 7px}:host([data-collapsed]) #status{margin:0;max-height:none;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:10px;line-height:1.3}
      .cfg-btn-grid{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin:5px 0}.cfg-btn-grid button{min-height:28px;padding:4px 6px;font-size:10.5px}
      #cfg-json-box{width:100%;min-height:72px;resize:vertical;border:1px solid #40554a;border-radius:7px;background:#0f1d1a;color:var(--text);padding:6px 8px;margin-top:5px;font:10px/1.35 ui-monospace,Consolas,monospace;outline:none}
      #cfg-reset{width:100%;margin-top:6px;min-height:28px;font-size:10.5px;color:#fca5a5;background:#2a1919;border-color:#5a3333}#cfg-reset.confirming{background:#7f1d1d;border-color:#ef4444;color:#fff;font-weight:700}
      .toggles label{padding:6px 8px!important;border:1px solid var(--line);border-radius:7px;background:#10201b}.toggles label:has(input:checked){border-color:#64835a;background:#253b28}.toggles button{min-height:28px;border-radius:6px}
      #power-skills-list{display:grid;grid-template-columns:1fr 1fr;gap:6px}#power-skills-list label{padding:5px;border:1px solid var(--line);border-radius:7px}.item-picker{border:1px solid #40554a;background:#0f1d1a;border-radius:8px;margin:5px 0}.item-picker>summary{padding:7px 9px;font-size:11px;cursor:pointer;list-style:none}.item-current{display:inline-flex;gap:8px;align-items:center;vertical-align:middle}.item-options{display:flex;flex-direction:column;gap:4px;padding:5px;max-height:min(220px,32vh);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}.item-options button{display:flex;gap:8px;align-items:center;text-align:left;font-size:11px;background:#13241c}.item-options button[aria-pressed=true]{border-color:var(--accent);background:#2d4528;color:#e8ffd4}.item-picker img,.item-no-icon{width:24px;height:24px;object-fit:contain;image-rendering:pixelated;flex:none}.item-no-icon{display:inline-grid;place-items:center;color:var(--muted)}
      #apply-map-view{width:100%;margin-top:5px}#crop-seed-status,#fruit-seed-status{font-size:10px;color:#b5caa5}
      @media(max-height:800px){section{padding:10px;width:308px;border-radius:13px}:host([data-wide]) section{width:388px}:host([data-collapsed]) section{width:250px;padding:8px 10px}.panel-card>summary{min-height:33px}.brand-icon{width:26px;height:26px}#drag-handle{padding-bottom:6px}#status{max-height:44px}.panel-nav{margin-top:6px}}
      .hen-schedule{border:1px solid #4a6045;background:#233523;border-radius:9px;padding:9px 10px;margin-bottom:10px}.hen-eyebrow{font-size:9px;letter-spacing:1px;font-weight:700;color:var(--accent)}.hen-schedule #hen-timing-status{color:#e0ead4;font-size:11px;margin:4px 0 0}
      .hen-block{background:#101e1a;border:1px solid #2e4337;border-radius:9px;padding:9px;margin-top:8px}#hen-settings .hen-option{display:flex;gap:8px;align-items:center;margin:0;min-height:34px}.hen-option-icon{display:grid;place-items:center;width:29px;height:29px;flex:none;background:#23362a;border-radius:8px;font-size:18px;color:var(--accent)}.hen-option-copy{flex:1;min-width:0}.hen-option-copy b{font-size:12px;font-weight:600}.hen-option-copy small{font-size:10px;margin:2px 0 0;color:#9caf9e}
      #hen-settings .hen-option>input{appearance:none;width:30px;height:18px;border-radius:12px;background:#2d3d35;position:relative;border:1px solid #52675a;display:block}#hen-settings .hen-option>input::after{content:'';position:absolute;width:12px;height:12px;left:2px;top:2px;border-radius:50%;background:#aec0b1}#hen-settings .hen-option>input:checked{background:var(--accent);border-color:var(--accent)}#hen-settings .hen-option>input:checked::after{left:14px;background:#21351d}
      .hen-food-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:10px}#hen-settings .hen-food{position:relative;display:flex;align-items:center;gap:6px;padding:9px 5px;border:1px solid #34483b;border-radius:8px;margin:0;min-width:0;background:#15231c;min-height:60px}#hen-settings .hen-food:has(input:checked){border-color:#638350;background:#253922}.hen-food>input{position:absolute;right:4px;top:4px;width:12px;height:12px;border-radius:4px}.hen-food>input:checked::after{font-size:10px}.hen-food-icon{font-size:20px;flex:none}.hen-food b{font-size:10px;font-weight:600;white-space:nowrap}.hen-food small{font-size:9px;margin:1px 0 0}.hen-note{font-size:9px;color:#a4b7a3;line-height:1.5;margin:8px 0 0}#hen-settings .hen-block:has(#hen-feed:not(:checked)) .hen-food-grid{opacity:.5}
      .option-card{display:flex!important;align-items:center;gap:8px!important;background:#101e1a;border:1px solid #2e4337;border-radius:8px;padding:6px 8px;margin:5px 0!important;min-height:44px!important}.option-icon{display:grid;place-items:center;width:26px;height:26px;flex:none;background:#23362a;border-radius:7px;font-size:15px;color:var(--accent)}.option-copy{flex:1;min-width:0}.option-copy b{display:block;font-size:11px;font-weight:600}.option-copy small{font-size:9.5px;margin:1px 0 0;color:#9caf9e}
      .option-card>input[type=checkbox]{appearance:none;width:30px;height:18px;border-radius:12px;background:#2d3d35;position:relative;border:1px solid #52675a;display:block}.option-card>input[type=checkbox]::after{content:'';position:absolute;width:12px;height:12px;left:2px;top:2px;border-radius:50%;background:#aec0b1}.option-card>input[type=checkbox]:checked{background:var(--accent);border-color:var(--accent)}.option-card>input[type=checkbox]:checked::after{left:14px;background:#21351d}
      .fields{gap:7px}.fields>label,.field-card{background:#101e1a;border:1px solid #2e4337;border-radius:9px;padding:9px;margin:4px 0;color:#b7c9b8;font-size:10px}.fields input{font-size:14px;font-weight:600;font-variant-numeric:tabular-nums;min-height:36px;margin-top:7px}.fields input:focus{border-color:var(--accent)}
      .seed-block{background:#101e1a;border:1px solid #2e4337;border-radius:9px;padding:9px;margin:8px 0}.block-caption{display:block;font-size:9px;font-weight:700;letter-spacing:1px;color:#b4cd9c;margin-bottom:7px}.seed-block .seed-priority-row{gap:5px;position:relative}.seed-block .seed-priority-cell .item-picker{position:static;margin:0}.seed-block .seed-priority-cell .seed-short-name{font-size:9px;line-height:1.15;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.seed-block .seed-priority-cell>label{color:#b4cd9c;font-size:10px}.seed-block .seed-priority-cell .item-options{position:absolute;top:calc(100% + 4px);left:0;right:0;z-index:30;background:#0d1916;border:1px solid #527348;border-radius:10px;box-shadow:0 12px 28px #000b;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;padding:6px;max-height:240px;overflow-y:auto}.seed-block .seed-priority-cell .item-options button{min-width:0;min-height:56px;padding:5px 3px;border-radius:7px;border-color:#2b3f33;background:#14241d;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:9px;line-height:1.15;text-align:center;overflow-wrap:anywhere}.seed-block .seed-priority-cell .item-options button:hover{border-color:#7c9c6e;background:#1e3529}.seed-block .seed-priority-cell .item-options button img{width:24px;height:24px}
      .info-banner{border:1px solid #4a6045;background:#233523;border-radius:8px;padding:8px 10px!important;color:#d9e7cc!important;margin:8px 0!important;font-size:10px!important;line-height:1.5}#power-skills-list label{background:#101e1a;padding:7px 8px;min-height:46px;align-items:flex-start;gap:6px}#power-skills-list label:has(input:checked){background:#253922;border-color:#638350}#power-skills-list label.ps-locked{opacity:.48;cursor:not-allowed;border-style:dashed}.ps-info{display:flex;flex-direction:column;min-width:0;line-height:1.25;gap:2px}.ps-name{font-size:11px;font-weight:600;color:#e5f0da}.ps-meta{font-size:9.5px;color:#9caf9e;font-variant-numeric:tabular-nums}.ps-meta.ready{color:#86efac;font-weight:600}.ps-meta.cd{color:#fcd34d}
      #apply-map-view{min-height:36px;background:#2c422c;color:#dff2d0;border-color:#5f7f51}
      .priority-tools{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:8px 0;color:var(--muted);font-size:11px}
      .priority-tools button{font-size:10px;padding:5px 8px;min-height:30px}
      #group-priorities{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;max-height:min(340px,46vh);overflow-y:auto;overscroll-behavior:contain;padding:2px 4px 4px 2px;scrollbar-width:thin}
      #group-priorities .priority-tile{position:relative;display:flex;flex-direction:column;gap:5px;padding:7px 8px;border:1px solid #486b49;border-left:4px solid var(--accent);border-radius:9px;background:linear-gradient(160deg,#182c21,#101f19);box-shadow:inset 0 1px 0 #ffffff12,0 2px 6px #0004;cursor:grab;user-select:none;transition:transform .12s,border-color .12s,box-shadow .12s,opacity .12s}
      #group-priorities .priority-tile::after{content:'';position:absolute;right:-3px;top:50%;width:5px;height:14px;transform:translateY(-50%);border-radius:0 4px 4px 0;background:#294132;border:1px solid #486b49;border-left:0;pointer-events:none}
      #group-priorities .priority-tile:hover{border-color:#7ca871;box-shadow:inset 0 1px 0 #ffffff1a,0 4px 10px #0006}
      #group-priorities .priority-tile:active{cursor:grabbing}
      #group-priorities .priority-tile[hidden]{display:none}
      #group-priorities .priority-tile.priority-off{opacity:.56;border-color:#2d3d36;border-left-color:#4d5f56;background:#0e1916}
      #group-priorities .priority-tile.priority-off::after{background:#182420;border-color:#2d3d36}
      #group-priorities .priority-tile.priority-dragging{opacity:.35;transform:scale(.96)}
      #group-priorities .priority-tile.priority-drop-target{outline:2px dashed var(--accent);outline-offset:1px;border-color:var(--accent);background:#223c26;transform:translateY(-1px)}
      #group-priorities .priority-tile-head{display:flex;align-items:center;justify-content:space-between;gap:4px}
      #group-priorities .priority-tile-meta{display:flex;align-items:center;gap:4px;min-width:0}
      #group-priorities .priority-rank{display:inline-grid;place-items:center;min-width:22px;height:18px;padding:0 4px;border-radius:5px;background:#0b1512;border:1px solid #3c5443;color:#b8d994;font-size:10px;font-weight:700;font-variant-numeric:tabular-nums}
      #group-priorities .priority-grip{color:#78927e;font-size:11px;letter-spacing:-1px;line-height:1}
      #group-priorities .priority-tile-body{display:flex;align-items:center;gap:5px;min-width:0;font-size:11px;font-weight:600;color:#e5f0e2;line-height:1.2}
      #group-priorities .priority-tile-icon{font-size:13px;flex:none}
      #group-priorities .priority-tile-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .brand-icon img{width:24px;height:24px;object-fit:cover;object-position:center top;image-rendering:pixelated;pointer-events:none}
      .flower-choices{display:grid;grid-template-columns:1fr 1fr;gap:6px;position:relative;margin:8px 0}
      .flower-choices>.field-card{min-width:0;margin:0;padding:7px}
      .flower-choices .item-picker{position:static;margin-bottom:0}
      .flower-choices summary{min-height:72px;display:flex;align-items:center;justify-content:center;text-align:center;padding:5px}
      .flower-choices .item-current{display:flex;flex-direction:column;gap:5px;font-size:11px;overflow-wrap:anywhere}
      .flower-choices .item-options{position:absolute;left:0;right:0;z-index:30;background:#0d1916;border:1px solid #527348;border-radius:10px;box-shadow:0 12px 28px #000b;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;padding:6px;max-height:240px;overflow-y:auto}
      .flower-choices .item-options button{flex-direction:column;justify-content:center;text-align:center;min-width:0;font-size:9px;line-height:1.15;min-height:58px;padding:5px 3px;gap:3px;border-radius:7px;border-color:#2b3f33;background:#14241d;overflow-wrap:anywhere}
      .flower-choices .item-options button:hover{border-color:#7c9c6e;background:#1e3529}
      .feature-switch{display:flex!important;align-items:center;justify-content:space-between;gap:8px;background:#101e1a;border:1px solid #4a2a2a;border-radius:8px;padding:6px 9px;margin:4px 0 6px!important;cursor:pointer;font-size:11px;font-weight:600;color:#fca5a5;transition:border-color .15s,background .15s,color .15s}
      .feature-switch:has(input:checked){border-color:#2d6a3e;background:#142b1d;color:#bbf7d0}
      .feature-switch>input[type=checkbox]{appearance:none;width:36px;height:20px;border-radius:12px;background:#991b1b;border:1px solid #ef4444;position:relative;flex:none;cursor:pointer;margin:0;transition:background .15s,border-color .15s}
      .feature-switch>input[type=checkbox]::after{content:'';position:absolute;width:14px;height:14px;left:2px;top:2px;border-radius:50%;background:#fee2e2;transition:left .15s,background .15s}
      .feature-switch>input[type=checkbox]:checked{background:#16a34a;border-color:#22c55e}
      .feature-switch>input[type=checkbox]:checked::after{left:18px;background:#fff}
      #group-priorities .priority-tile input[type=checkbox]{appearance:none;width:28px;height:16px;border-radius:12px;background:#991b1b;border:1px solid #ef4444;position:relative;flex:none;margin:0;cursor:pointer;transition:background .15s,border-color .15s}
      #group-priorities .priority-tile input[type=checkbox]::after{content:'';position:absolute;width:10px;height:10px;left:2px;top:2px;border-radius:50%;background:#fee2e2;transition:left .15s}
      #group-priorities .priority-tile input[type=checkbox]:checked{background:#16a34a;border-color:#22c55e}
      #group-priorities .priority-tile input[type=checkbox]:checked::after{left:14px;background:#fff}
      .social-mode-row{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:6px 0}
      .social-toggle{display:flex!important;align-items:flex-start!important;gap:6px!important;margin:0!important;padding:7px!important;border:1px solid #30413d;border-radius:8px;background:#101e1a;line-height:1.15;cursor:pointer;min-height:46px!important}
      .social-toggle:has(input:checked){border-color:#5b8252;background:#182d1f}
      .social-toggle input{margin:2px 0 0!important;flex:none}
      .social-toggle b{display:block;font-size:11px;color:#e6f2e2}
      .social-toggle small{display:block;color:var(--muted);font-size:9px;margin:3px 0 0;line-height:1.25}
      .social-limit-card{display:flex!important;align-items:center;justify-content:space-between;gap:10px;margin:6px 0;padding:7px 9px}
      .social-limit-card input{width:76px;flex:none;margin-top:0;min-height:28px;font-size:12px;text-align:center;font-variant-numeric:tabular-nums}
      .social-list-head{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:5px}
      .social-list-title{display:flex;flex-direction:column;gap:1px;min-width:0}
      .social-list-title>span{font-size:10px;font-weight:700;letter-spacing:.6px;color:#b4cd9c;text-transform:uppercase}
      #social-list-meta{font-size:9px;color:#95b38c;margin:0;font-variant-numeric:tabular-nums}
      #social-add-farm{padding:4px 8px;min-height:26px;font-size:10px;background:#1e3528;border-color:#4b6b4d;color:#d9f2c7;flex:none}
      .social-col-head{display:flex;align-items:center;gap:4px;padding:0 2px 4px;border-bottom:1px solid #263831;margin-bottom:4px;font-size:9px;color:#8fa695}
      .social-col-id{flex:1;min-width:0;padding-left:26px}
      .social-col-btn{flex:none;width:36px;height:22px;min-height:22px;padding:0;font-size:11px;border-radius:6px;background:#14241d;border-color:#354e3c;line-height:1}
      .social-col-pad{flex:none;width:26px}
      #social-farm-rows{max-height:min(215px,34vh);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;padding-right:2px}
      .social-farm-row{display:flex;align-items:center;gap:4px;margin:4px 0;transition:opacity .12s}
      .social-row-idx{flex:none;width:22px;text-align:center;font-size:9px;font-weight:700;color:#a6bf91;font-variant-numeric:tabular-nums;user-select:none}
      .social-farm-row.is-muted{opacity:.5}
      .social-farm-row.is-muted .social-row-idx{color:#7c8f83}
      .social-farm-row.is-over-limit{opacity:.68}
      .social-farm-row.is-over-limit .social-row-idx{color:#eab308}
      .social-farm-row.is-invalid input[type=text]{border-color:#ef4444}
      .social-farm-row.is-invalid .social-row-idx{color:#f87171}
      .social-farm-row input[type=text]{flex:1;min-width:0;margin-top:0;height:30px;min-height:30px;padding:4px 6px;font-size:11px;font-variant-numeric:tabular-nums}
      .social-farm-flag{display:inline-flex!important;align-items:center;justify-content:center;gap:2px!important;flex:none;width:36px;margin:0!important;padding:0 2px;height:30px;min-height:30px!important;border:1px solid #30413d;border-radius:7px;background:#101c19;font-size:11px;user-select:none}
      .social-farm-flag:has(input:checked){border-color:#5b8252;background:#1d3321}
      .social-farm-flag input[type=checkbox]{width:12px;height:12px;border-radius:3px}
      .social-farm-flag input[type=checkbox]:checked::after{font-size:9px}
      #social-settings:has(#social-help:not(:checked)) .social-farm-flag[data-role=help],#social-settings:has(#social-help:not(:checked)) .social-col-btn[data-role=help]{opacity:.35;pointer-events:none}
      #social-settings:has(#social-cheer:not(:checked)) .social-farm-flag[data-role=cheer],#social-settings:has(#social-cheer:not(:checked)) .social-col-btn[data-role=cheer]{opacity:.35;pointer-events:none}
      .social-farm-row button{flex:none;width:26px;height:30px;min-height:30px;padding:0;color:#fca5a5;background:#2d1d1d;border-color:#5a3333;font-size:14px;line-height:1}
      .social-farm-row button:hover{background:#452626;border-color:#ef4444}
      #social-again{width:100%;margin-top:6px;min-height:34px;background:#243827;border-color:#527348;color:#dff2d0;font-weight:600}
      .salt-mode-row{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:5px 0}
      .salt-toggle{display:flex;align-items:flex-start;gap:6px;margin:0!important;padding:5px 7px!important;border:1px solid #456947;border-radius:8px;background:#13281d;line-height:1.15}
      .salt-toggle input{margin:2px 0 0!important;flex:none}.salt-toggle b{display:block;font-size:11px}.salt-toggle small{display:block;color:var(--muted);font-size:9px;margin-top:3px}
      .salt-plan-heading{display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:11px}.salt-plan-heading span{font-size:9px;color:var(--muted)}
      .delivery-reward-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:5px 0}
      .delivery-reward-row .salt-toggle{align-items:center;padding:4px 6px!important;gap:5px}
      .delivery-reward-row .salt-toggle input{margin:0!important}.delivery-reward-row .salt-toggle small{margin-top:1px}
      .delivery-npc-details{border:1px solid var(--line);border-radius:8px;background:#101f1b;padding:0 8px;margin:5px 0}
      .delivery-npc-details>summary{display:flex;align-items:center;justify-content:space-between;min-height:28px;cursor:pointer;font-size:11px;font-weight:600;color:#dce9db;list-style:none}
      .delivery-npc-details>summary::-webkit-details-marker{display:none}
      .delivery-npc-group{margin:6px 0 8px}.delivery-npc-head{display:flex;justify-content:space-between;align-items:center;font-size:10px;color:var(--muted);margin-bottom:4px}
      .delivery-npc-head button{min-height:20px;padding:1px 6px;font-size:9px}
      .delivery-npc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
      .delivery-npc-grid label{margin:0;padding:4px 6px;border:1px solid var(--line);border-radius:6px;background:#0d1916;font-size:10px;min-height:24px;text-transform:capitalize}
      .delivery-filter-bar{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin-top:6px}
      .delivery-filter-bar button{min-height:22px;padding:2px 3px;font-size:9px;border-radius:6px;background:#0d1916;color:var(--muted);border:1px solid var(--line);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .delivery-filter-bar button.active{background:#233d24;color:#eef5e9;border-color:#5b8a4e;font-weight:700}
      .delivery-orders-list{display:flex;flex-direction:column;gap:8px;max-height:440px;overflow:auto;scrollbar-width:thin;margin-top:6px;padding-right:2px}
      .delivery-section{display:flex;flex-direction:column;gap:5px}
      .delivery-section-row{display:flex;align-items:center;gap:5px}
      .delivery-section-head{display:inline-flex;align-items:center;gap:4px;align-self:flex-start;padding:2px 8px;border-radius:6px;background:#1a2d24;border:1px solid #3c5947;color:#eef5e9;font-size:10px;font-weight:700}
      .delivery-section-medal{width:15px;height:15px;object-fit:contain;image-rendering:pixelated;flex:none}
      .delivery-board-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
      .delivery-card{position:relative;display:flex;flex-direction:column;border:1.5px solid #354e41;border-radius:7px;background:#13241d;overflow:hidden;min-width:0;cursor:pointer;padding:0;transition:border-color .12s,background .12s,box-shadow .12s}
      .delivery-card:hover{border-color:#74a85d;background:#172d24}
      .delivery-card.done{border-color:#2e5b36}.delivery-card.ready{border-color:#c68a24}.delivery-card.skip{border-color:#4d312e}
      .delivery-card.selected{border-color:#f3d27a;background:#1c3127;box-shadow:0 0 0 1px #f3d27a66,inset 0 0 0 1px #f3d27a44}
      .delivery-sel-corner{position:absolute;width:6px;height:6px;pointer-events:none;z-index:3;border-color:#f3d27a;border-style:solid;border-width:0}
      .delivery-sel-corner.tl{top:1px;left:1px;border-top-width:2px;border-left-width:2px}
      .delivery-sel-corner.tr{top:1px;right:1px;border-top-width:2px;border-right-width:2px}
      .delivery-sel-corner.bl{bottom:1px;left:1px;border-bottom-width:2px;border-left-width:2px}
      .delivery-sel-corner.br{bottom:1px;right:1px;border-bottom-width:2px;border-right-width:2px}
      .delivery-card-top{display:flex;align-items:center;justify-content:space-between;gap:2px;min-height:15px;padding:2px 3px 0}
      .delivery-profit{font-size:8.5px;line-height:1.15;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:calc(100% - 14px);padding:1px 3px;border-radius:3px;flex:none}
      .delivery-profit.pos{background:#1b3320;color:#9de87b}.delivery-profit.neg{background:#38201e;color:#f59e8b}.delivery-profit.ticket{background:#2f2a19;color:#f3d27a}
      .delivery-card-heart{width:13px;height:13px;object-fit:contain;image-rendering:pixelated;flex:none;margin-left:auto}
      .delivery-card-stage{display:flex;align-items:center;justify-content:space-between;gap:2px;padding:2px 3px 5px;min-height:36px;flex:1}
      .delivery-npc-avatar{width:28px;height:28px;object-fit:contain;image-rendering:pixelated;flex:none}
      .delivery-card-items{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:3px;flex:1;min-width:0}
      .delivery-card-item{position:relative;display:inline-flex;align-items:center;justify-content:center;min-width:20px;min-height:20px;padding:1px;border-radius:4px;background:#0d1a15;border:1px solid #263d34;color:#dce9db;font-size:8px;font-weight:700;font-variant-numeric:tabular-nums;max-width:100%}
      .delivery-card-item.short{background:#311e1d;border-color:#8c3d38;color:#f5b7a5}
      .delivery-card-item.text-only{padding:1px 3px;min-width:0}
      .delivery-card-item img{width:18px;height:18px;object-fit:contain;image-rendering:pixelated;display:block;flex:none}
      .delivery-item-qty{position:absolute;right:-2px;bottom:-3px;padding:0 2px;border-radius:3px;background:#0a1512eb;border:1px solid #2c4439;color:#eef5e9;font-size:7.5px;line-height:1.15;font-weight:700;font-variant-numeric:tabular-nums;pointer-events:none;white-space:nowrap}
      .delivery-card-item.short .delivery-item-qty{background:#4a1f1deb;border-color:#8c3d38;color:#ffd0c4}
      .delivery-card-bar{display:flex;align-items:center;justify-content:center;gap:3px;margin-top:auto;min-height:20px;padding:2px 3px;font-size:9.5px;font-weight:700;font-variant-numeric:tabular-nums;text-align:center;line-height:1.1;white-space:nowrap}
      .delivery-card-bar img{width:13px;height:13px;object-fit:contain;image-rendering:pixelated;flex:none}
      .delivery-card-bar.done{background:#2d7a36;color:#ecfdf5}
      .delivery-card-bar.ready{background:#d99018;color:#1b1204}
      .delivery-card-bar.skip{background:#34201f;color:#e7b5a8;border-top:1px solid #4d312e}
      .delivery-detail-panel{margin-top:6px;padding:8px;border:1px solid #527358;border-radius:9px;background:#12221d;display:flex;flex-direction:column;gap:6px;box-shadow:0 4px 12px #0004}
      .delivery-detail-head{display:flex;align-items:center;gap:7px}
      .delivery-detail-avatar{width:36px;height:36px;object-fit:contain;image-rendering:pixelated;flex:none;background:#0d1916;border:1px solid #2c4439;border-radius:6px;padding:2px}
      .delivery-detail-title{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
      .delivery-detail-npc{font-size:12px;font-weight:700;color:#eef5e9;text-transform:capitalize;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .delivery-detail-reward{display:inline-flex;align-items:center;gap:4px;font-size:10px;font-weight:700;color:#f3d27a}
      .delivery-detail-reward img{width:14px;height:14px;object-fit:contain;image-rendering:pixelated;flex:none}
      .delivery-detail-close{width:22px;height:22px;min-height:22px;padding:0;margin-left:auto;font-size:13px;line-height:1;flex:none}
      .delivery-detail-items{display:flex;flex-wrap:wrap;gap:4px}
      .delivery-detail-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 6px;border-radius:5px;background:#0d1a15;border:1px solid #2a4337;color:#dce9db;font-size:10px;font-variant-numeric:tabular-nums}
      .delivery-detail-chip.short{background:#311e1d;border-color:#8c3d38;color:#f5b7a5}
      .delivery-detail-chip img{width:16px;height:16px;object-fit:contain;image-rendering:pixelated;flex:none}
      .delivery-detail-meta{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px;font-size:10px;color:var(--muted)}
      .delivery-detail-status{padding:1px 6px;border-radius:4px;font-weight:700;font-size:9.5px}
      .delivery-detail-status.done{background:#1b3b22;color:#86efac}
      .delivery-detail-status.ready{background:#3d2f14;color:#f7d58b}
      .delivery-detail-status.skip{background:#3a2120;color:#f5b7a5}
      .delivery-detail-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
      .delivery-detail-actions button{min-height:26px;padding:3px 5px;font-size:10px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .delivery-detail-actions button.primary{background:var(--accent);border-color:var(--accent);color:#182813}
      .delivery-detail-actions button.warn{background:#3b2b18;border-color:#7d5a28;color:#f7d58b}
      .delivery-detail-actions button.npc-off{background:#362221;border-color:#6e3d39;color:#f5b7a5}
      .delivery-price-bar{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:5px 0;padding:4px 7px;border:1px solid var(--line);border-radius:7px;background:#0d1916;font-size:10px;color:var(--muted)}
      .delivery-price-bar button{flex:none;min-height:24px;padding:2px 7px;font-size:10px}
      :host([data-wide]) .delivery-board-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}
      :host([data-wide]) .delivery-orders-list{max-height:520px;gap:6px}
      :host([data-wide]) .delivery-npc-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
      #delivery-blacklist{width:100%;min-height:46px;resize:vertical;border:1px solid #40554a;border-radius:7px;background:#0f1d1a;color:var(--text);padding:6px 8px;margin-top:4px;font:inherit;outline:none}
      .seed-priority-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;position:relative;margin:5px 0}
      .season-preset-bar{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin:6px 0 4px}
      .season-preset-bar button{position:relative;min-height:24px;padding:2px 3px;font-size:9px;border-radius:6px;background:#0d1916;color:var(--muted);border:1px solid var(--line);white-space:nowrap}
      .season-preset-bar button.active{background:#233d24;color:#eef5e9;border-color:#74a85d;font-weight:700}
      .season-preset-bar button.live::after{content:"";position:absolute;top:2px;right:3px;width:5px;height:5px;border-radius:50%;background:#b4e181}
      .seed-priority-cell{min-width:0}.seed-priority-cell>label{text-align:center;margin:0 0 3px}
      .seed-priority-cell .item-picker{position:static;margin:0}
      .seed-priority-cell .item-picker>summary{display:flex;justify-content:center;align-items:center;box-sizing:border-box;padding:4px 3px;list-style:none;border-radius:6px;background:#102019}
      .seed-priority-cell .item-picker>summary::marker{content:""}.seed-priority-cell .item-picker>summary::-webkit-details-marker{display:none}
      .seed-priority-cell .item-picker>summary:hover{background:#263d2b}.seed-priority-cell .item-picker[open]>summary{background:#2b432b;outline:1px solid #b4e181}
      .seed-priority-cell .item-current{display:flex;flex-direction:column;justify-content:center;gap:3px;width:100%;min-width:0;font-size:10px;line-height:13px;overflow-wrap:normal}
      .seed-priority-cell .item-current img,.seed-priority-cell .item-current .item-no-icon{width:24px;height:24px;flex:none}
      .seed-priority-cell .item-current img{object-fit:contain;image-rendering:pixelated}
      .seed-priority-cell .item-current .item-no-icon{display:flex;align-items:center;justify-content:center;font-size:20px}
      .seed-priority-cell .seed-short-name{display:block;width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:center}
      .seed-count{display:inline-block;border-radius:4px;padding:1px 5px;background:#263d2b;color:#cbe7b3;font-size:10px;line-height:13px;font-variant-numeric:tabular-nums;white-space:nowrap}
      .seed-count.empty{color:#e6b1a5;background:#412b27}
      .item-options .seed-count,.fertilizer-picker .item-current .seed-count{margin-left:auto}.fertilizer-picker .item-current{width:100%}
      .seed-block .seed-priority-cell .item-picker>summary{height:80px}
      .seed-block .seed-priority-cell .item-picker.slot-fert-picker{margin-top:4px}
      .seed-block .seed-priority-cell .item-picker.slot-fert-picker>summary{height:28px;padding:2px 4px;border:1px solid #2e4337;border-radius:6px;background:#0d1916}
      .seed-block .seed-priority-cell .item-picker.slot-fert-picker .item-current{flex-direction:row;align-items:center;justify-content:center;gap:3px;font-size:9.5px;line-height:1}
      .seed-block .seed-priority-cell .item-picker.slot-fert-picker .item-current img,.seed-block .seed-priority-cell .item-picker.slot-fert-picker .item-current .item-no-icon{width:14px;height:14px;font-size:10px}
      .seed-block .seed-priority-cell .item-picker.slot-fert-picker .item-current>span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
      .seed-block .seed-priority-cell .item-picker.slot-fert-picker .item-options{grid-template-columns:1fr;gap:3px;padding:5px}
      .seed-block .seed-priority-cell .item-picker.slot-fert-picker .item-options button{flex-direction:row;justify-content:flex-start;text-align:left;min-height:30px;padding:4px 8px;gap:7px;font-size:10.5px}
      .seed-block .seed-priority-cell .item-picker.slot-fert-picker .item-options button img{width:18px;height:18px}
      #flower-plan,#ferm-plan,#fish-salt-plan,[id$="-plan-grid"]{position:relative}
      #flower-plan input[type=number],#ferm-plan input[type=number],#fish-salt-plan input[type=number],[id$="-plan-grid"] input[type=number]{text-align:center;padding:4px 2px;min-height:28px;font-size:11px;margin-top:0;font-variant-numeric:tabular-nums;-moz-appearance:textfield}
      #flower-plan input[type=number]::-webkit-outer-spin-button,#flower-plan input[type=number]::-webkit-inner-spin-button,#ferm-plan input[type=number]::-webkit-outer-spin-button,#ferm-plan input[type=number]::-webkit-inner-spin-button,#fish-salt-plan input[type=number]::-webkit-outer-spin-button,#fish-salt-plan input[type=number]::-webkit-inner-spin-button,[id$="-plan-grid"] input[type=number]::-webkit-outer-spin-button,[id$="-plan-grid"] input[type=number]::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
      .flower-target-picker,[id$="-plan-grid"] .item-picker{margin:0}
      .flower-target-picker>summary,[id$="-plan-grid"] .item-picker>summary{padding:4px 3px;height:62px;box-sizing:border-box}
      [id$="-plan-grid"] .item-picker>summary{font-size:9px;line-height:1.15;display:flex;align-items:center;justify-content:center;text-align:center;overflow:hidden}
      .flower-target-picker .item-current{display:flex;flex-direction:column;gap:3px;text-align:center;font-size:9px;line-height:1.15;width:100%}
      .flower-target-picker .item-current>span:first-child,.flower-target-picker .item-options button>span:first-child{font-size:20px}
      .flower-target-picker .item-current>span:last-child{width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      [id$="-plan-grid"] .item-current{display:flex;flex-direction:column;gap:3px;align-items:center;width:100%;overflow-wrap:anywhere}
      .flower-target-picker img,.salt-fish-picker img,[id$="-plan-grid"] .item-picker img,.salt-fish-picker .item-options button img{width:24px;height:24px;object-fit:contain;image-rendering:pixelated;flex-shrink:0}
      .flower-target-picker .item-options,.salt-fish-picker .item-options,[id$="-plan-grid"] .item-options{position:absolute;left:0;right:0;z-index:30;background:#0d1916;border:1px solid #527348;border-radius:10px;box-shadow:0 12px 28px #000b;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;padding:6px;max-height:240px;overflow-y:auto}
      .flower-target-picker .item-options{top:68px}[id$="-plan-grid"] .item-options{top:calc(100% + 4px)}
      .flower-target-picker .item-options button,.salt-fish-picker .item-options button,[id$="-plan-grid"] .item-options button{min-width:0;min-height:56px;padding:5px 3px;border-radius:7px;border-color:#2b3f33;background:#14241d;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:9px;line-height:1.15;text-align:center;overflow-wrap:anywhere}
      .flower-target-picker .item-options button:hover,.salt-fish-picker .item-options button:hover,[id$="-plan-grid"] .item-options button:hover{border-color:#7c9c6e;background:#1e3529}
      .item-picker.open-up>.item-options{top:auto!important;bottom:calc(100% + 4px)!important}
      :host([data-wide]) #speed-settings .fields{grid-template-columns:repeat(3,minmax(0,1fr))}
      :host([data-wide]) #group-priorities{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
      :host([data-wide]) #hen-settings .hen-food{min-height:48px;padding:6px 7px}
      .pet-food-tools{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}.pet-food-tools button{flex:1 1 0;min-width:48px;min-height:26px;font-size:10px;padding:4px 6px}
      .pet-list{display:grid;gap:4px;margin-top:6px}
      .pet-card{padding:6px 8px;border:1px solid #2b3f33;border-radius:7px;background:#111f19;font-size:10px;display:grid;gap:3px}
      .pet-card-head{display:flex;justify-content:space-between;gap:6px;font-weight:700;color:#e3efd7}
      .pet-card-meta{color:#9ab69c;font-size:9px}
      .pet-card-reqs{display:flex;flex-wrap:wrap;gap:4px}
      .pet-req-chip{padding:1px 5px;border-radius:4px;background:#1a2d23;border:1px solid #2e4537;font-size:9px;color:#cde0c0}
      .pet-req-chip.fed{border-color:#537a49;background:#1f3520;color:#b8e6a3}
      .pet-req-chip.missing{border-color:#7a5a3a;color:#f0c48d}
      #pet-food-search,#priority-search{margin:6px 0;min-height:28px;font-size:11px;padding:4px 8px}
      .pet-food-list{display:grid;grid-template-columns:1fr;gap:4px;max-height:220px;overflow-y:auto;padding-right:3px;scrollbar-width:thin}
      .pet-food-list label{margin:0;padding:4px 6px;border:1px solid #2b3f33;border-radius:6px;background:#13231c;font-size:10px;min-height:28px;line-height:1.2;gap:6px}
      .pet-food-list label:has(input:checked){border-color:#638350;background:#233720}
      .pet-food-icon{width:18px;height:18px;object-fit:contain;image-rendering:pixelated;flex:none}
      .pet-food-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pet-food-tag{flex:none;font-size:8px;font-weight:700;padding:1px 4px;border-radius:4px;background:#23362a;color:#a9ca8f;letter-spacing:.3px}
      @media(prefers-reduced-motion:no-preference){button{transition:background .12s,border-color .12s}}
    </style>
    <section>
      <div id="drag-handle" title="Giữ và kéo để di chuyển bảng">
        <div class="brand"><span class="brand-icon"><img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGQAAABkCAYAAABw4pVUAAAAAXNSR0IArs4c6QAACCVJREFUeJztnFtoFFccxr9ttRoUikqzxWa95lKEpO5DaRpjYiGpIrOiQaVC6wWrGAiapgkpVvsihoZIGkWwKFJaWyi2tDa7D9oGtGkJeYskVKK5VTfddi0xFsQLFacPu2ecmT0zOzs7M2dme36wZObMzNkz55vv/M9lNgCHw+FwOBwOh8PhcDgc9+BjXQA9Lh7YKOodX3f8gqvLbwbX3VA6EWjkkjCuuZFToVIRAJYuW246j1wQhskNjIyMKPZ7muqyFoOwvKEDSN7XwoULcWdqCgAQWLQo67ydYAbLL4/H4yIAlLaeAgDc++aYVVmLAHyxWEwhihdg5hAiBsHv9yvOGTvZYjr/pEsAmVPmzJljOj8neYZ1AexAJmbGHQTWMBEkHo8r9tXusAK5KLFYzPL87YKVQ3Sf3GyaKzvycRLmTZaVsYOG10RhLghHiasEsetpHjvZ4png7ipBOC4SxGttvV24RhBOAiZTJ0Pt9dJ0STwex1B7PXUeSzbiVqDnJto1XnKfow65eGCjSKbXh9rr055vRUV6SQzAQYfI1zmWLluOifExQ9dlWqFeE0CNow5Ri0BcUtP5XVqBdpwbxI5zg4a+J5Nz3YbjQZ1UvBVrH7mIo4JoiaCebPw/4+h6iHq9fGJ8TOpt+f1+9DTVUUVbM2OFtH3l8bW030M73yvLu446ZN3xC76J8TGQj5x4PI6azu+cLI5hqkqC4vtVr4tfbquzfQqGyVMjiiLu37+PWCyGnqY6kbgESDhFq6f0b81uAIAgCCnHXlyQ6qzP3ymTtjN1SPX6nSIACJs240xXV8rxPY2NaNkjWF5/zASZjEbx8NEjEj9SlnPTiaLm3R0HFPtyMQDzgvx5c1LznBu/9Vhef8xecigIBDA6Okp2fZCJohfkZ/acxdqu71PS/5oSJJeoxVje0AEcv2C6rCvKCnFtcFRz30qYz2XJFqgUT5vWtAkAXGrcpHlMLYYVXBscxYqyQgD2igEwbLIAqJst6TDZ0Gu6jELe0yoqKsroOlZNFlOHFAQCmD1rljpZusl4PK7rlHQQMbIZ5+xpbMwoPVuYOoQwGY3i5q1bKaeRDdKsGXULETEphA8AKisrzRUWQEXNXqksfT2nba0zpm8uEgoCAYUg/3zV8dqzz/kwd0szgETF+v3+jNxi9eh/SdEyAEBfj6XZpuAKhwBAdXFQBIDy/Dys/uAgZvacBQBJlEzf3ZK7A8jOIVUlQfFV/2wAQG0wUQ67Rv7Me1lINE3izzcGpIRfPm6Txhvkfd9snngzL+KRtZtToVJxW/Fj1Ab9KHz+nukyGIWlICJ0XpgTBCFFFCAhDE0cki4/Nj09bdlUB5nqoU37WAmrGKJZUf23H6A8Pw+tlRVo/7UPEUBqvjJhenqa/BWT26abGPos9ZDZ7HRx3CEiLYAkkTdbBLlTCEPt9VSXHNzVoPm94XBYJB8j5bTbCVo46hA9MfQgk4lkqqVgb1vKOZnECbkooVBI4Rz5EkHOC0IjEolQZ2+1WLVqFSKRiNQkESHO7NwunTM8PEy9NhwOIxQKKdKM/KbRSWEca7Jo7ohEIrrXRJvnSx8AKCxMzCcJgqApolazRRMD0K5sebo6htSHh2wbLjBziFoM+X7/7QcAgNVrvgAACEII0eb5CBy7k5IPGTSSa8wwMT6mqHS1SG0Xb4JUVe/1Ae+P1I3GDkEQ8MqV7Qgcm0a0eR5+6HoPSxo/QbR5XjJNKcrikUSw95eUpnQI5AJruUNOumaJDAx7rxu5E/MwcYheU/V292Kge7G035JMK+9/OZFQWQEA2NDeARQlusMP7/qBu6PYvX4LgKe9NUEQ0jaLbsN2QfTcIX9ySeW1dB5B7e8nAAA/LdmPjqbDAJDSJPXvakDbZyeloD48PIwf978AILWjcPjQIR/5WbTRbi/wNFZUlQQd+zmD4w7Re2IFQUB1cRC1yYolYpTn51HP725twYb2DnS3JmaBa9+aK12nFfTV3VzyDwvU2Bm49bBVEKPuIFQXBwEAb574W0rTEoPGR1/fyzi4s6p4LZiPQ/Qoz89LW8H9sm5ueX6edE11cVCKJV75Lw6Aw4KQ5krPHQS5M4y4JJtubzp6rw/47O5dEVztEEKmlW3EWW7FVkHUb4dMJvv6p8NDvlAoJMUXPXfQ9mnQBKguDqKl84jxArsANyxQcWQ4JojWSJh0bQk0d6QN7Mk1FCP5ux3bBDHzn+G00BNFTwwvwjSoZ/L0aomiJYZXA7vjgpCBGE2MdE+6WSdUFa0Ue0euumoAqAUP6i7DUUH0pilyKQ5kgyOCsFib9iqOOYS7wxi2CcJdYQ5HHOK2KW43Y6sgxCVWDhJzHdsdQhOlqmiltM3jhxJHe1lay6V24UWxmU8ucpTYJggtkPPgnh5bHcIFyBzbJxf5gDAzPLGmLkc9pZ5ronpmtrf/9gPq+oYX1zz0YOoQI6t98gqXr2nIxzK5tGroWoeoHaFeYFLv54pTmAuirnha06S12peLojAXhKAVI9ItveqJ4kWBXCMIDaPr4DRRvCgGwECQo1vLxLXBJ2nP88pLCVbj+E0f3VqWMsF4aUD5XJgVY/PKBVLeweKXUo5/eH7Q9SK7YmC4NvgEAzf+AAB8e3XK9ZVmJ0xuvq+vTwSAy137pDSrBNFyiRfcATByiFwIwDoxaLzR+Gli43yF1VnbAhNBSCVd7toniWEXavHdjuOCHN1aJtIqya7Y4TWHONquqntYcndYJYheT8sLccSxAsorioYdgtj5PRwOh8PhcDgcDsc0/wG9E6WpZ+cfFQAAAABJRU5ErkJggg==" alt="Farmer" draggable="false"></span><span class="brand-row"><span class="brand-title">Auto Farmer</span><span class="brand-ver" id="brand-ver">v${typeof GM_info !== "undefined" && GM_info?.script?.version ? GM_info.script.version : "1.5.64"}</span></span></div><span id="run-state">Đang tắt</span>
        <div class="header-actions"><button id="mini-toggle-btn" type="button" title="Bật Auto Farmer" aria-label="Bật Auto Farmer">▶</button><button id="width-btn" type="button" title="Đổi cỡ bảng: Gọn (320px) ↔ Rộng (400px)" aria-label="Mở rộng chiều ngang bảng">↔</button><button id="minimize-btn" type="button" title="Thu nhỏ / Mở rộng" aria-label="Thu nhỏ bảng" aria-expanded="true">−</button></div>
      </div>
      <div id="panel-controls">
        <div class="actions"><button id="start">▶ Bật</button><button id="stop">■ Tắt</button></div>
        <nav class="panel-nav" aria-label="Nhóm cài đặt Auto Farmer"></nav>
      </div>
      <div id="panel-content">
        <details id="crop-settings" class="section-group panel-card" data-tab="farm"><summary>${panelIconHtml("crop", "🌱")} Hoa màu · Hạt giống & phân bón</summary>
          <small id="crop-season" class="info-banner">Đang đọc mùa trong game…</small>
          <label hidden>Chọn hạt giống Crop:
            <select id="crop-seed">
              <option value="Sunflower Seed">Sunflower Seed</option>
              <option value="Potato Seed">Potato Seed</option>
              <option value="Pumpkin Seed">Pumpkin Seed</option>
              <option value="Carrot Seed">Carrot Seed</option>
              <option value="Cabbage Seed">Cabbage Seed</option>
              <option value="Beetroot Seed">Beetroot Seed</option>
              <option value="Cauliflower Seed">Cauliflower Seed</option>
              <option value="Parsnip Seed">Parsnip Seed</option>
              <option value="Eggplant Seed">Eggplant Seed</option>
              <option value="Corn Seed">Corn Seed</option>
              <option value="Radish Seed">Radish Seed</option>
              <option value="Wheat Seed">Wheat Seed</option>
              <option value="Soybean Seed">Soybean Seed</option>
              <option value="Rice Seed">Rice Seed</option>
            </select>
          </label>
          <label>Hạt Crop dự phòng (khi hết hạt chính):
            <select id="crop-backup-seed"><option value="none">Không dùng</option></select>
          </label>
          <label>Phân bón Crop:
            <select id="crop-fertilizer">
              <option value="none">Không dùng</option>
              <option value="Sprout Mix">Sprout Mix</option>
              <option value="Rapid Root">Rapid Root</option>
              <option value="Sproutroot Surprise">Sproutroot Surprise</option>
            </select>
          </label>
          <small>Cấu hình riêng 4 ô hạt &amp; phân bón cho từng mùa. Khi chạy bot tự dùng bộ của mùa hiện tại.</small>
          <label><input id="buy-seed-crop" type="checkbox"> Mua tất cả hạt Crop đang bán</label>
        </details>
        <details id="fruit-settings" class="section-group panel-card" data-tab="farm"><summary>${panelIconHtml("fruit", "🍎")} Trái cây · Cây giống & phân bón</summary>
          <label>Chọn cây giống Fruit:
            <select id="fruit-seed">
              <option value="Apple Seed">Apple Seed</option>
              <option value="Orange Seed">Orange Seed</option>
              <option value="Blueberry Seed">Blueberry Seed</option>
              <option value="Banana Plant">Banana Plant</option>
              <option value="Lemon Seed">Lemon Seed</option>
              <option value="Tomato Seed">Tomato Seed</option>
              <option value="Celestine Seed">Celestine Seed · Full Moon</option>
              <option value="Lunara Seed">Lunara Seed · Full Moon</option>
              <option value="Duskberry Seed">Duskberry Seed · Full Moon</option>
            </select>
          </label>
          <label>Hạt Fruit dự phòng (khi hết hạt chính):
            <select id="fruit-backup-seed"><option value="none">Không dùng</option></select>
          </label>
          <label>Phân bón Fruit:
            <select id="fruit-fertilizer">
              <option value="none">Không dùng</option>
              <option value="Fruitful Blend">Fruitful Blend</option>
              <option value="Turbofruit Mix">Turbofruit Mix</option>
            </select>
          </label>
          <small>Thu → chặt gốc → trồng lại. Chọn hạt &amp; phân bón riêng từng ô cho cả 4 mùa.</small>
          <label><input id="buy-seed-fruit" type="checkbox"> Mua tất cả hạt Fruit đang bán</label>
        </details>
        <details id="seed-buy-settings" class="panel-card" data-tab="farm"><summary>${panelIconHtml("flower", "🌸")} Hoa · Thu hoạch, trồng & hạt giống</summary>
          <label><input id="auto-harvest-flower" type="checkbox"> Tự thu hoạch hoa sẵn sàng</label>
          <label><input id="auto-plant-flower" type="checkbox"> Tự trồng hoa trên luống trống</label>
          <small id="flower-season">Đang đọc mùa trong game…</small>
          <label class="field-card">Cách trồng:<select id="flower-mode"><option value="best">Best recipe · SFL World</option><option value="manual">Thông thường · Chọn hạt và nguyên liệu</option></select></label>
          <div id="flower-plan" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:8px 0">
            ${[1,2,3,4].map(rank => `<select id="flower-target-${rank}" aria-label="Hoa mục tiêu ${rank}" style="width:100%;min-width:0;font-size:10px"><option value="none">Hoa ${rank}</option>${Object.keys(FLOWER_RECIPES).map(name => `<option value="${name}">${name}</option>`).join("")}</select>`).join("")}
            ${[1,2,3,4].map(rank => `<input id="flower-quantity-${rank}" aria-label="Số lượng hoa ${rank}" type="number" min="0" max="9999" step="1" placeholder="SL ${rank}" style="width:100%;min-width:0;box-sizing:border-box">`).join("")}
          </div>
          <small>Trồng theo thứ tự 1 → 4. Để trống hoặc 0: bỏ qua. Số lượng giảm sau mỗi lần trồng bước cuối được xác nhận; không tính hoa trung gian.</small>
          <small id="flower-recipe-status">Chọn hoa mục tiêu để tự đi theo công thức. Công thức không bảo đảm kết quả lai.</small>
          <label class="field-card">Hạt hoa:<select id="flower-seed" disabled><option value="">Đang đọc mùa…</option></select></label>
          <label class="field-card">Nguyên liệu lai:<select id="flower-crossbreed"><option value="none">Chọn nguyên liệu</option>${Object.entries({ ...FLOWER_BREEDS[0], ...FLOWER_BREEDS[1] }).map(([name, amount]) => `<option value="${name}">${name} · ${amount}/luống</option>`).join("")}</select></label>
          <small id="flower-plant-status" role="status">Mỗi luống dùng 1 hạt và nguyên liệu lai đã chọn.</small>
          <label><input id="buy-seed-flower" type="checkbox"> Mua tất cả hạt Flower đang bán</label>
          <small>Thu hoa sẵn sàng trước, sau đó trồng lại nếu đã bật. Trồng đúng mùa, chờ khi thiếu nguyên liệu. Bật/tắt cả nhóm Hoa và đổi vị trí trong Thứ tự ưu tiên.</small>
        </details>
        <details id="speed-settings" class="section-group panel-card" data-tab="farm" open><summary>${panelIconHtml("speed", "⏱")} Tốc độ trồng, bón & thu hoạch</summary>
          <div class="fields">
          <label>Bón phân (ms)
            <input id="fertilizer-interval" type="number" min="100" max="60000" step="50" value="300">
          </label>
          <label>Thu Crop / Fruit (ms)
            <input id="harvest-interval" type="number" min="100" max="60000" step="50" value="1500">
          </label>
          <label>Trồng Crop/Fruit (ms)
            <input id="grow-interval" type="number" min="100" max="60000" step="50" value="1500">
          </label>
          </div>
          <small>Số nhỏ hơn = nhanh hơn. Áp dụng ngay khi đang chạy; vẫn chờ game xác nhận thao tác.</small>
          <label><input id="auto-next-seed" type="checkbox" checked> Dùng hạt theo thứ tự 1 → 2 → 3 → 4 (tắt: chỉ dùng ô 1)</label>
        </details>
        <details id="wood-settings" class="section-group panel-card" data-tab="mining"><summary>${panelIconHtml("wood", "🌳")} Chặt cây & mua rìu</summary>
          <div class="fields">
          <label>Click mỗi lượt:
            <input id="mining-clicks" type="number" min="1" max="30" step="1" value="3">
          </label>
          <label>Khoảng nghỉ (ms):
            <input id="mining-interval" type="text" inputmode="numeric" autocomplete="off" value="300">
          </label>
          </div>
          <small id="mining-rate" class="info-banner"></small>
          <label><input id="auto-daily-shipment" type="checkbox" checked> Daily Shipment · Restock Free mỗi ngày</label>
          <label><input id="auto-axe-restock" type="checkbox"> Restock Workbench · 10 gem khi hết rìu</label>
          <label><input id="auto-buy-axe" type="checkbox"> Tự mua rìu khi hết</label>
          <label class="field-card">Số rìu mua mỗi lần hết (hoặc max):<input id="axe-buy-amount" type="text" min="1" max="1000" value="10" placeholder="10, 350 hoặc max"></label>
          <small>350 hoặc max: dùng nút Craft lớn bên dưới Craft 10. Số khác: dùng Craft 1/Craft 10.</small>
          <small>Mua rìu theo số lượng đã nhập. Dừng sớm nếu hết hàng hoặc thiếu xu. Restock bằng gem là tùy chọn riêng.</small>
        </details>
        <details id="stone-settings" class="section-group panel-card" data-tab="mining"><summary>${panelIconHtml("stone", "◆")} Đào đá & mua cuốc</summary>
          <div class="fields">
            <label>Click mỗi lượt:<input id="stone-clicks" type="number" min="1" max="30" step="1" value="3"></label>
            <label>Nghỉ mỗi lượt (ms):<input id="stone-interval" type="number" min="10" max="60000" step="10" value="300"></label>
          </div>
          <small id="stone-rate" class="info-banner"></small>
          <label><input id="auto-buy-pickaxe" type="checkbox"> Tự mua cuốc đào đá khi hết</label>
          <label class="field-card">Số cuốc mua mỗi lần hết (hoặc max):<input id="pickaxe-buy-amount" type="text" min="1" max="1000" value="10" placeholder="10, 350 hoặc max"></label>
          <small>350 hoặc max: dùng nút Craft lớn bên dưới Craft 10. Số khác: dùng Craft 1/Craft 10.</small>
          <small>Mua Pickaxe theo số lượng đã nhập bằng xu và gỗ. Dừng sớm nếu hết hàng hoặc thiếu nguyên liệu.</small>
        </details>
        <details id="salt-node-settings" class="section-group panel-card" data-tab="mining"><summary>${panelIconHtml("saltNode", "🧂")} Cào muối · Salt Nodes</summary>
          <label class="feature-switch"><span>Tự cào muối ở Salt Nodes</span><input id="auto-salt-node" type="checkbox"></label>
          <label><input id="auto-buy-salt-rake" type="checkbox"> Tự mua Salt Rake khi hết</label>
          <label class="field-card">Số Salt Rake mua mỗi lần hết (hoặc max):<input id="salt-rake-buy-amount" type="text" min="1" max="1000" value="10" placeholder="10, 350 hoặc max"></label>
          <small>Cào Salt Nodes ven biển khi có lượt sẵn sàng; tự mua Salt Rake tại Workbench khi hết.</small>
          <p id="salt-node-status" class="info-banner" role="status">Salt Nodes: đang đọc dữ liệu…</p>
        </details>
        <details id="hen-settings" class="panel-card" data-tab="care"><summary>${panelIconHtml("hen", "🐔")} Hen House · Chăm sóc gà</summary>
          <label><input id="auto-hen" type="checkbox"> Tự vào Hen House</label>
          <div class="hen-schedule"><span class="hen-eyebrow">◷ LỊCH CHĂM GÀ</span><small id="hen-timing-status">Đang chờ đọc lịch chăm gà.</small></div>
          <div class="hen-block">
            <label class="hen-option"><span class="hen-option-icon" aria-hidden="true">${panelIconHtml("hen-care", "♡")}</span><span class="hen-option-copy"><b>Animal Tools</b><small>Chăm đúng lúc gà yêu cầu</small></span><input id="hen-care" type="checkbox" checked></label>
            <p class="hen-note">Tối đa 2 lần mỗi giấc ngủ · Khoảng nghỉ ở cuối mục này.</p>
          </div>
          <div class="hen-block">
            <label class="hen-option"><span class="hen-option-icon" aria-hidden="true">${panelIconHtml("hen-feed", "♧")}</span><span class="hen-option-copy"><b>Cho gà ăn</b><small>Theo loại thức ăn gà yêu cầu</small></span><input id="hen-feed" type="checkbox" checked></label>
            <div class="hen-food-grid" role="group" aria-label="Thức ăn cho phép sử dụng">
              <label class="hen-food"><input id="hen-food-kernel" type="checkbox" checked><span class="hen-food-icon" aria-hidden="true">${panelIconHtml("hen-food-kernel", "🌽")}</span><span><b>Kernel Blend</b><small>Ngô</small></span></label>
              <label class="hen-food"><input id="hen-food-hay" type="checkbox" checked><span class="hen-food-icon" aria-hidden="true">${panelIconHtml("hen-food-hay", "🌾")}</span><span><b>Hay</b><small>Lúa mì</small></span></label>
              <label class="hen-food"><input id="hen-food-barley" type="checkbox" checked><span class="hen-food-icon" aria-hidden="true">${panelIconHtml("hen-food-barley", "🌱")}</span><span><b>NutriBarley</b><small>Lúa mạch</small></span></label>
              <label class="hen-food"><input id="hen-food-mixed" type="checkbox" checked><span class="hen-food-icon" aria-hidden="true">${panelIconHtml("hen-food-mixed", "🥣")}</span><span><b>Mixed Grain</b><small>Hỗn hợp</small></span></label>
            </div>
            <p class="hen-note">Chỉ dùng loại đã tích. Nếu thiếu, tự làm vừa đủ phần ăn từ crop trong kho rồi cho gà ăn.</p>
          </div>
          <div class="hen-block"><label class="hen-option"><span class="hen-option-icon" aria-hidden="true">${panelIconHtml("hen-collect", "🥚")}</span><span class="hen-option-copy"><b>Thu sản phẩm</b><small>Tự thu khi gà sẵn sàng</small></span><input id="hen-collect" type="checkbox" checked></label></div>
          <div class="hen-block"><label class="hen-option"><span class="hen-option-icon" aria-hidden="true">${panelIconHtml("hen-cure", "💊")}</span><span class="hen-option-copy"><b>Chữa gà ốm</b><small>Dùng Barn Delight khi có trong kho</small></span><input id="hen-cure" type="checkbox"></label></div>
          <details class="delivery-npc-details" style="margin-top:6px"><summary><span style="display:inline-flex;align-items:center;gap:5px">${panelIconHtml("hen-bounty-ticket", "🎫")} Bounties gà ốm &amp; Tự mua gà</span><span style="font-size:10px;color:var(--muted)">Mở / Thu gọn</span></summary>
            <div style="padding:4px 0 8px">
              <label class="hen-option"><span class="hen-option-icon" aria-hidden="true">${panelIconHtml("hen-bounty-ticket", "🎫")}</span><span class="hen-option-copy"><b>Đổi gà ốm lấy Vé sự kiện</b><small>Duende Cap / Chapter Bounties (ưu tiên trước)</small></span><input id="hen-bounty-ticket" type="checkbox"></label>
              <label class="hen-option" style="margin-top:6px"><span class="hen-option-icon" aria-hidden="true">${panelIconHtml("hen-bounty-coins", "C")}</span><span class="hen-option-copy"><b>Đổi gà ốm lấy Coins</b><small>Coins Bounties</small></span><input id="hen-bounty-coins" type="checkbox"></label>
              <label class="hen-option" style="margin-top:6px"><span class="hen-option-icon" aria-hidden="true">${panelIconHtml("hen-auto-buy", "🐣")}</span><span class="hen-option-copy"><b>Tự mua gà mới khi trống chuồng</b><small>Mua gà mới (50 Coins) sau khi bán / còn slot</small></span><input id="hen-auto-buy" type="checkbox"></label>
              <div class="fields" style="margin-top:6px">
                <label style="grid-column:1/-1">Độ chênh cấp tối đa khi bán gà ốm (0 = khớp đúng cấp)<input id="hen-bounty-max-diff" type="number" min="0" max="15" step="1" value="2"></label>
              </div>
              <p id="hen-bounty-status" class="hen-note">Bounty gà: chưa đọc được danh sách.</p>
            </div>
          </details>
          <div class="fields">
            <label style="grid-column:1/-1">Chăm sóc gà (ms)<input id="hen-interval" type="number" min="100" max="60000" step="50" value="100"><small>Animal Tools · Cho ăn · Thu trứng</small></label>
          </div>
        </details>
        <details id="pet-settings" class="panel-card" data-tab="care"><summary>${panelIconHtml("pet", "🐾")} Pet House · Thú cưng</summary>
          <label><input id="auto-pet" type="checkbox"> Tự chăm sóc Pet House</label>
          <label><input id="pet-wake" type="checkbox" checked> Đánh thức / vuốt pet</label>
          <label><input id="pet-feed" type="checkbox" checked> Cho pet ăn food</label>
          <label><input id="pet-auto-cook" type="checkbox"> Tự nấu món thiếu</label>
          <label class="field-card"><span>Thứ tự ưu tiên món</span><select id="pet-feed-order"><option value="default">Mặc định (theo game)</option><option value="easy">Easy trước (tiết kiệm)</option><option value="hard">Hard trước (nhiều XP/Energy)</option></select></label>
          <label class="field-card"><span>Giữ tồn kho tối thiểu (món đã tích)</span><input id="pet-keep-stock" type="number" min="0" max="99" step="1" value="1"></label>
          <details id="pet-food-picker" class="field-card">
            <summary id="pet-food-summary" style="cursor:pointer;font-weight:600;color:#d9e7cc">Món được phép cho ăn (0/${PET_ALL_FOODS.length})</summary>
            <input id="pet-food-search" type="text" data-ui-only="true" placeholder="Tìm món, bếp hoặc độ khó (easy, medium, hard)...">
            <div class="pet-food-tools"><button id="pet-food-all" type="button">Chọn hết</button><button id="pet-food-none" type="button">Bỏ hết</button><button type="button" data-pet-diff="easy">+Easy</button><button type="button" data-pet-diff="medium">+Med</button><button type="button" data-pet-diff="hard">+Hard</button></div>
            <div class="pet-food-list">${PET_ALL_FOODS.map(food => { const [tag, bName] = petFoodTag(food); const diff = PET_REQUESTS.easy.includes(food) ? "easy" : PET_REQUESTS.medium.includes(food) ? "medium" : "hard"; const icon = cookingIcon(food); return `<label title="${food} (${bName} · ${diff})" data-diff="${diff}" data-search="${(food + " " + bName + " " + tag + " " + diff).toLowerCase()}"><input id="${PET_FOOD_ID(food)}" type="checkbox" data-pet-food="${food}">${icon ? `<img class="pet-food-icon" src="${icon}" alt="" loading="lazy">` : ""}<span class="pet-food-name">${food}</span><span class="seed-count" data-seed-count="${food}">…</span><span class="pet-food-tag">${tag}</span></label>`; }).join("")}</div>
          </details>
          <small>Chỉ cho ăn &amp; tự nấu các món đã tích. Nếu bật Tự nấu món thiếu, tự mở Fire Pit / Kitchen / Deli / Smoothie Shack khi đủ nguyên liệu.</small>
          <p id="pet-status" class="info-banner" role="status">Pet House: chưa chạy.</p>
          <div id="pet-list" class="pet-list" hidden></div>
        </details>
        <details id="honey-settings" class="panel-card" data-tab="care"><summary>${panelIconHtml("honey", "🍯")} Thu mật ong</summary>
          <label><input id="auto-honey" type="checkbox" checked> Tự thu mật ong khi tổ đầy</label>
        </details>
        <details id="composter-settings" class="panel-card" data-tab="care"><summary>${panelIconHtml("compost", "♻")} Ủ phân · Composter</summary>
          <label><input id="compost-bin" type="checkbox" checked> Compost Bin</label>
          <label><input id="compost-turbo" type="checkbox" checked> Turbo Composter</label>
          <label><input id="compost-premium" type="checkbox" checked> Premium Composter</label>
          <small>Collect → Compost. Không dùng Add Eggs. Nút chưa sẵn sàng sẽ thử lại sau.</small>
        </details>
        ${Object.entries(COOKING_BUILDINGS).map(([kind, name]) => `<details id="${kind}-settings" class="panel-card" data-tab="cooking"><summary>${panelIconHtml(kind, { firepit: "🔥", kitchen: "🍳", bakery: "🧁", deli: "🥪", smoothie: "🥤", fishmarket: "🐟" }[kind] || "🍲")} ${name} · Nấu ăn</summary>
          <label><input id="auto-${kind}" type="checkbox"> Tự nấu & thu món tại ${name}</label>
          <div class="field-card">
            <span class="block-caption">CHỌN MÓN & SỐ LƯỢT · Ô 1 → 4</span>
            <div id="${kind}-plan-grid" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:8px 0">
              ${[1,2,3,4].map(rank => `<select id="${kind}-food-${rank}" data-food="true" data-kind="${kind}" aria-label="${name} món ${rank}" style="width:100%;min-width:0;font-size:10px"><option value="none">Món ${rank}</option>${COOKING_FOODS[kind].map(food => `<option value="${food}">${food}</option>`).join("")}</select>`).join("")}
              ${[1,2,3,4].map(rank => `<input id="${kind}-amount-${rank}" aria-label="Số lượng ${name} ${rank}" type="number" min="0" max="1000" step="1" placeholder="SL ${rank}" style="width:100%;min-width:0;box-sizing:border-box">`).join("")}
            </div>
          </div>
          <small>Chạy ô 1 → 4. Để trống hoặc 0: bỏ qua. Xong 1 lượt tự trừ 1; thiếu nguyên liệu sẽ không bấm mở bếp.</small>
          <small id="${kind}-status" role="status">Chưa có đợt nấu. Tiến độ được lưu khi tải lại trang.</small>
        </details>`).join("")}
        <details id="salt-settings" class="panel-card" data-tab="cooking"><summary>${panelIconHtml("salt", "🧂")} Aging Shed · Muối, Cá & Lên men</summary>
          <label class="feature-switch"><span>Bật Aging Shed (Muối cá, Refined Salt & Lên men)</span><input id="auto-salt" type="checkbox"></label>
          <div class="salt-mode-row">
            <label class="salt-toggle"><input id="auto-salt-fish" type="checkbox" checked><span><b>Muối cá</b><small>Tự chọn và nhận mẻ xong</small></span></label>
            <label class="salt-toggle"><input id="auto-refined-salt" type="checkbox" checked><span><b>Refined Salt</b><small>Làm khi không có cá</small></span></label>
          </div>
          <label class="field-card" style="margin-top:6px"><span>Số lượt Refined Salt (trống = vô hạn, 0 = dừng)</span><input id="refined-salt-amount" type="number" min="0" max="9999" step="1" placeholder="Trống = vô hạn"></label>
          <label class="feature-switch" style="margin-top:6px"><span>Bật Fermentation Rack (Lên men tự động)</span><input id="auto-fermentation" type="checkbox"></label>
          <div class="salt-plan-heading"><b>Lên men (Fermentation)</b><span>Ô 1 → 4</span></div>
          <div id="ferm-plan" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:6px 0">
            ${[1,2,3,4].map(rank => `<select id="ferm-recipe-${rank}" aria-label="Lên men ${rank}" style="width:100%;min-width:0;font-size:10px"><option value="none">Món ${rank}</option><optgroup label="Pickled / Phân bón / Salt">${Object.keys(FERMENTATION_STATIC_RECIPES).map(n => `<option value="${n}">${n}</option>`).join("")}</optgroup><optgroup label="Bait (Cá Aged / Prime)">${FERMENTATION_BAIT_NAMES.map(n => `<option value="${n}">${n}</option>`).join("")}</optgroup></select>`).join("")}
            ${[1,2,3,4].map(rank => `<input id="ferm-amount-${rank}" aria-label="Số lượt lên men ${rank}" type="number" min="0" max="9999" step="1" placeholder="SL ${rank}" style="width:100%;min-width:0;box-sizing:border-box">`).join("")}
          </div>
          <small id="ferm-status" role="status">Fermentation: chưa chạy.</small>
          <div class="salt-plan-heading"><b>Cá ưu tiên</b><span>Ô 1 → 4</span></div>
          <div id="fish-salt-plan" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:8px 0">
            ${[1,2,3,4].map(rank => `<select id="salt-fish-${rank}" aria-label="Cá muối ${rank}" style="width:100%;min-width:0;font-size:10px"><option value="none">Cá ${rank}</option>${SALT_FISH_NAMES.map(name => `<option value="${name}">${name}</option>`).join("")}</select>`).join("")}
            ${[1,2,3,4].map(rank => `<input id="salt-fish-amount-${rank}" aria-label="Số lượng cá ${rank}" type="number" min="0" max="9999" step="1" placeholder="SL ${rank}" style="width:100%;min-width:0;box-sizing:border-box">`).join("")}
          </div>
          <small>Thu mẻ đã xong, ưu tiên lên men & muối cá theo ô 1 → 4; khi không có cá được chọn thì làm Refined Salt. Không thao tác khi mẻ đang chờ.</small>
        </details>
        <details id="crafting-settings" class="section-group panel-card" data-tab="craft" open><summary>${panelIconHtml("crafting", "🧰")} Crafting Box · Chế tạo</summary>
          <label class="feature-switch"><span>Bật Crafting Box (Tự thu & chế tạo)</span><input id="auto-crafting" type="checkbox"></label>
          <div class="salt-mode-row">
            <label class="salt-toggle"><input id="auto-crafting-collect" type="checkbox" checked><span><b>Tự thu đồ xong</b><small>Nhận ngay khi hoàn tất</small></span></label>
            <label class="salt-toggle"><input id="auto-crafting-queue" type="checkbox" checked><span><b>Tự xếp hàng chờ</b><small>1 slot thường · 4 slot VIP</small></span></label>
          </div>
          <div class="salt-plan-heading"><b>Công thức ưu tiên</b><span>Ô 1 → 4</span></div>
          <div id="crafting-plan-grid" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:8px 0">
            ${[1,2,3,4].map(rank => `<select id="crafting-recipe-${rank}" data-food="true" aria-label="Công thức Crafting Box ${rank}" style="width:100%;min-width:0;font-size:10px"><option value="none">Món ${rank}</option></select>`).join("")}
            ${[1,2,3,4].map(rank => `<input id="crafting-amount-${rank}" aria-label="Số lượng chế tạo ${rank}" type="number" min="0" max="9999" step="1" placeholder="SL ${rank}" style="width:100%;min-width:0;box-sizing:border-box">`).join("")}
          </div>
          <small>Tự nạp mọi công thức đã mở khóa trong Crafting Box. Món Instant (0s) làm ngay không tốn slot; món có giờ tự nhồi đủ slot. Không dùng nhầm đồ đang đặt hoặc đang mặc.</small>
          <small id="crafting-status" role="status">Crafting Box: chưa chạy.</small>
        </details>
        <details id="delivery-settings" class="section-group panel-card" data-tab="delivery" open><summary>${panelIconHtml("delivery", "📦")} Delivery · Giao đơn</summary>
          <label class="feature-switch"><span>Bật tự động giao đơn Delivery</span><input id="auto-delivery" type="checkbox"></label>
          <div class="delivery-reward-row">
            <label class="salt-toggle"><input id="delivery-tickets" type="checkbox" checked><span><b>Vé sự kiện</b><small>Tickets</small></span></label>
            <label class="salt-toggle"><input id="delivery-coins" type="checkbox" checked><span><b>Coins</b><small>Tiền vàng</small></span></label>
            <label class="salt-toggle"><input id="delivery-sfl" type="checkbox"><span><b>FLOWER</b><small>Đơn SFL</small></span></label>
          </div>
          <div class="delivery-price-bar">
            <span id="delivery-price-meta">Giá P2P: đang chờ tải...</span>
            <button id="delivery-price-refresh" type="button">↻ Cập nhật giá</button>
          </div>
          <details class="delivery-npc-details"><summary><span style="display:inline-flex;align-items:center;gap:5px">${panelIconHtml("general", "⚙")} Cài đặt Delivery</span><span style="font-size:10px;color:var(--muted)">Mở / Thu gọn</span></summary>
            <div style="padding:4px 0 8px">
              <label class="feature-switch"><span>Chỉ giao khi Cost &lt; Reward (P2P -10%)</span><input id="delivery-profit-only" type="checkbox" checked></label>
              <label class="feature-switch"><span>Tự nấu ăn / ướp cá cho đơn lãi thiếu món</span><input id="delivery-auto-cook" type="checkbox"></label>
              <label class="feature-switch"><span>Tự bỏ qua đơn lỗ / bị chặn (đủ 24h)</span><input id="delivery-auto-skip" type="checkbox"></label>
              <div class="fields">
                <label>1 FLOWER = Coins<input id="delivery-coins-per-flower" type="number" min="1" max="1000000" step="1" value="320"></label>
                <label>Tối đa 🌸/Vé (0=thả)<input id="delivery-max-ticket-cost" type="number" min="0" max="100" step="0.05" value="0.5"></label>
              </div>
              <label><input id="delivery-allow-sfl-cost" type="checkbox"> Cho phép giao đơn yêu cầu trả FLOWER (mặc định chặn)</label>
              <label>Giới hạn Coins tối đa mỗi đơn (0 = chặn đơn đòi Coins)<input id="delivery-max-coins" type="number" min="0" max="10000000" step="1" value="0"></label>
              <label>Vật phẩm cần giữ / không giao (cách nhau bằng dấu phẩy)<textarea id="delivery-blacklist" placeholder="Ví dụ: Egg, Honey, Apple Cake"></textarea></label>
              <details class="delivery-npc-details" style="margin-bottom:0"><summary><span>Chọn NPC được phép giao</span><span id="delivery-npc-count">24/24</span></summary>
                <div id="delivery-npc-groups"></div>
              </details>
            </div>
          </details>
          <small id="delivery-status" role="status">Delivery: đang tắt.</small>
          <div id="delivery-filter-bar" class="delivery-filter-bar">
            <button type="button" data-filter="all" class="active">Tất cả</button>
            <button type="button" data-filter="ready">Sẵn sàng</button>
            <button type="button" data-filter="done">Đã giao</button>
            <button type="button" data-filter="skip">Bị chặn</button>
          </div>
          <div id="delivery-detail-panel" class="delivery-detail-panel" hidden></div>
          <div id="delivery-orders-list" class="delivery-orders-list"></div>
        </details>
        <details id="social-settings" class="section-group panel-card" data-tab="social" open><summary>${panelIconHtml("social", "🤝")} Help farm</summary>
          <div class="social-mode-row">
            <label class="social-toggle"><input id="social-help" type="checkbox"><span><b>🤝 Giúp farm</b><small>Rác, dự án & thăm pet</small></span></label>
            <label class="social-toggle"><input id="social-cheer" type="checkbox"><span><b>📣 Gửi Cheers</b><small>Tặng Cheer bạn bè</small></span></label>
          </div>
          <label class="field-card social-limit-card"><span>Số farm tối đa mỗi đợt</span><input id="social-limit" type="number" min="1" max="100" value="5"></label>
          <div class="field-card">
            <div class="social-list-head">
              <div class="social-list-title"><span>Danh sách Farm ID</span><small id="social-list-meta">0 farm</small></div>
              <button id="social-add-farm" type="button">＋ Thêm farm</button>
            </div>
            <div class="social-col-head">
              <span class="social-col-id">Thứ tự · Farm ID</span>
              <button type="button" class="social-col-btn" data-role="help" title="Bật/tắt nhanh Giúp farm (dọn rác, dự án, pet) cho tất cả dòng">🤝</button>
              <button type="button" class="social-col-btn" data-role="cheer" title="Bật/tắt nhanh Cheers cho tất cả dòng">📣</button>
              <span class="social-col-pad"></span>
            </div>
            <textarea id="social-farms" hidden></textarea>
            <div id="social-farm-rows"></div>
          </div>
          <small>Tự chạy 1 đợt/ngày theo thứ tự #1 → giới hạn đợt; dòng tắt hết (—) tự bỏ qua. Xong tự về farm nhà.</small>
          <button id="social-again" type="button">↻ Chạy lại danh sách</button>
          <p id="social-status" class="info-banner" role="status">Bạn bè: chưa chạy.</p>
        </details>
        <details id="gift-settings" class="section-group panel-card" data-tab="social" open><summary>${panelIconHtml("gift", "🎁")} Quà tặng · Player Gifts</summary>
          <label><input id="auto-gift-claim" type="checkbox" checked> Tự nhận quà chờ từ bạn bè</label>
          <label><input id="auto-gift-send" type="checkbox"> Tự gửi quà mỗi ngày (VIP · 1 quà/ngày UTC)</label>
          <label class="field-card"><span>Farm ID nhận quà (cố định)</span><input id="gift-target-farm" type="text" inputmode="numeric" autocomplete="off" placeholder="Nhập 1 Farm ID mutual (VD: 12345)"></label>
          <small>Chỉ gửi đúng Farm ID đã nhập nếu hai bên theo dõi nhau (mutual) và tài khoản có VIP. Không tự chọn người khác.</small>
          <p id="gift-status" class="info-banner" role="status">Quà tặng: sẵn sàng.</p>
        </details>
        <details id="priority-section" class="section-group panel-card" data-tab="settings"><summary>${panelIconHtml("priority", "📋")} Thứ tự ưu tiên</summary>
          <small>Kéo và thả các ô lắp ghép để đổi thứ tự chạy (#1 → cuối). Hỗ trợ phím ↑/↓ khi chọn ô.</small>
          <input id="priority-search" type="text" data-ui-only="true" placeholder="Lọc nhanh nhóm...">
          <div class="priority-tools"><span id="priority-count"></span><button id="priority-filter" type="button" aria-pressed="false">Chỉ hiện đang bật</button></div>
          <div class="toggles" id="group-priorities">
            <label><input type="checkbox" data-kind="wood" checked> Gỗ</label>
            <label><input type="checkbox" data-kind="stone"> Đá</label>
            <label><input type="checkbox" data-kind="crop"> Crop · Hoa màu</label>
            <label><input type="checkbox" data-kind="fruit" checked> Fruit · Trái cây</label>
          </div>
        </details>
        <details id="power-settings" class="section-group panel-card" data-tab="settings"><summary>${panelIconHtml("power", "⚡")} Kỹ năng · Power Skills</summary>
          <label><input id="power" type="checkbox"> Tự dùng Power Skills khi sẵn sàng</label>
          <small>8 Power Skills hồi chiêu · đã mở khóa xếp trên, tích chọn skill muốn tự dùng:</small>
          <div id="power-skills-list" role="group" aria-label="Power Skills"></div>
          <p id="power-status" class="info-banner" role="status">Power Skills: đang tắt.</p>
        </details>
        <details id="map-view-settings" class="panel-card" data-tab="settings"><summary>${panelIconHtml("map", "🗺")} Bản đồ · Zoom & căn giữa</summary>
          <label class="field-card">Zoom bản đồ (%)<input id="map-zoom" type="number" min="50" max="100" step="5" value="75"></label>
          <label><input id="auto-map-view" type="checkbox" checked> Tự áp dụng khi vào đảo</label>
          <button id="apply-map-view" type="button">Áp dụng & căn giữa</button>
          <small>50% thu nhỏ nhất · 100% bình thường. Tự lưu mức đã chọn.</small>
        </details>
        <details id="backup-settings" class="section-group panel-card" data-tab="settings"><summary>${panelIconHtml("backup", "💾")} Sao lưu &amp; Khôi phục cấu hình</summary>
          <div class="cfg-btn-grid">
            <button id="cfg-copy" type="button">📋 Copy JSON</button>
            <button id="cfg-paste-toggle" type="button">📥 Dán JSON</button>
            <button id="cfg-download" type="button">💾 Tải file .json</button>
            <button id="cfg-upload-btn" type="button">📂 Chọn file .json</button>
          </div>
          <input id="cfg-import-file" type="file" accept=".json,application/json" data-ui-only="true" hidden>
          <div id="cfg-paste-wrap" hidden>
            <textarea id="cfg-json-box" data-ui-only="true" placeholder="Dán chuỗi JSON cấu hình vào đây rồi bấm Áp dụng..."></textarea>
            <div class="cfg-btn-grid">
              <button id="cfg-paste-apply" type="button">✓ Áp dụng JSON</button>
              <button id="cfg-paste-cancel" type="button">Hủy</button>
            </div>
          </div>
          <button id="cfg-reset" type="button">↺ Reset cấu hình mặc định</button>
          <small id="cfg-backup-status">Xuất JSON để sao lưu hoặc đồng bộ sang trình duyệt/máy khác. Sau khi nhập hoặc reset, trang sẽ tự tải lại.</small>
        </details>
        <details id="general-settings" class="section-group panel-card" data-tab="settings"><summary>${panelIconHtml("general", "⚙")} Tự động hóa & hướng dẫn</summary>
          <label><input id="auto-recover" type="checkbox" checked> 🛡️ Tự phục hồi &amp; chống treo 24/7 (cooldown 60s + tự reload an toàn)</label>
          <label><input id="auto-continue-disaster" type="checkbox" checked> Tiếp tục sự kiện / chuyển mùa</label>
          <label><input id="auto-close-dialog" type="checkbox" checked> Tự đóng hộp thoại (bấm ngoài / X)</label>
          <label><input id="auto-daily-reward" type="checkbox" checked> Tự nhận Daily Reward mỗi ngày (qua 00:00 UTC)</label>
          <label><input id="auto-reward-box" type="checkbox" checked> Tự nhận hộp quà / Airdrop (trên đảo &amp; popup)</label>
          <label><input id="auto-love-island" type="checkbox"> Tự động Love Island (Boulder/Kraken + Push/Buttons &amp; mở box)</label>
          <label><input id="auto-solve-captcha" type="checkbox"> Tự động giải CAPTCHA (Rotate, Drag Crop &amp; Jigsaw)</label>
          <label class="field-card">Dừng sau N lỗi CAPTCHA liên tiếp<input id="captcha-max-fails" type="number" min="1" max="10" step="1" value="3"></label>
          <label><input id="anti-ban-jitter" type="checkbox" checked> Dao động nhịp thao tác ±20% (Humanize Jitter)</label>
          <label><input id="anti-ban-break" type="checkbox"> Nghỉ giải lao theo chu kỳ (Session Guard)</label>
          <div class="fields">
            <label>Chạy (phút)<input id="anti-ban-run-mins" type="number" min="5" max="240" step="1" value="45"></label>
            <label>Nghỉ (phút)<input id="anti-ban-break-mins" type="number" min="1" max="60" step="1" value="4"></label>
          </div>
          <label><input id="auto-reload" type="checkbox" checked> Làm mới lúc 07:00 mỗi ngày (UTC+7)</label>
          <label><input id="auto-giant-fruit" type="checkbox" checked> Tự nhận & làm mới Big Orange / Apple / Banana bằng Coin</label>
          <small>Kéo tiêu đề để di chuyển. Nhấn − để thu gọn, Esc để dừng. Tool tự chọn phân/hạt giống đã thiết lập và chờ game xác nhận trước khi thao tác.</small>
          <small>Ctrl+Alt+F để khôi phục UI nếu bị ẩn hoặc lệch màn hình.</small>
        </details>
      </div>
      <div id="status-wrap">
        <div id="status-head" role="button" tabindex="0" aria-expanded="false" title="Bấm để mở/thu gọn lịch sử 15 dòng gần nhất">
          <span class="status-label">HOẠT ĐỘNG</span>
          <span id="status-log-meta">Lịch sử ▾</span>
        </div>
        <p id="status" role="status">Đang tắt.</p>
        <div id="status-log-panel" hidden>
          <div class="status-log-tools">
            <span id="status-log-count">0 dòng</span>
            <button id="status-log-copy" type="button">📋 Copy</button>
            <button id="status-log-clear" type="button">Xóa</button>
          </div>
          <div id="status-log-list"></div>
        </div>
      </div>
    </section>`;
  document.body.append(host);
  function mountPanel() {
    const parent = document.fullscreenElement || document.body || document.documentElement;
    if (!parent) return;
    if (host.parentElement !== parent) parent.append(host);
  }
  mountPanel();
  // Keep panel interactions from bubbling into the game's map controls.
  for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "wheel", "touchstart", "touchmove", "dragstart", "dragover", "drop"])
    host.addEventListener(type, event => event.stopPropagation(), { passive: true });
  function createPanelGameIcon(key, fallback = "•") {
    const src = typeof PANEL_GAME_ICONS !== "undefined" ? PANEL_GAME_ICONS[key] : "";
    if (!src) return document.createTextNode(fallback);
    const img = document.createElement("img");
    img.className = "panel-game-icon";
    img.src = src;
    img.alt = "";
    img.loading = "lazy";
    img.addEventListener("error", () => {
      img.replaceWith(document.createTextNode(fallback));
    }, { once: true });
    return img;
  }
  ui.querySelectorAll("img.panel-game-icon").forEach(img => {
    img.addEventListener("error", () => {
      const span = document.createElement("span");
      span.setAttribute("aria-hidden", "true");
      span.textContent = img.dataset.fallback || "•";
      img.replaceWith(span);
    }, { once: true });
  });
  const cropSeedSelect = uiEl("crop-seed");
  cropSeedSelect.replaceChildren(...[...new Set(Object.values(CROP_SEASONS).flat())].map(name => {
    const option = document.createElement("option");
    option.value = option.textContent = `${name} Seed`;
    return option;
  }));

  const settingsKey = "sfl-auto-farmer-settings-v1";
  let savedSettings = {};
  try {
    const stored = JSON.parse(localStorage.getItem(settingsKey));
    if (stored && typeof stored === "object" && !Array.isArray(stored)) savedSettings = stored;
  } catch {}
  const storedOrder = Array.isArray(savedSettings.kindOrder) ? savedSettings.kindOrder : [];
  kinds.splice(0, kinds.length, ...new Set([...storedOrder.filter(kind =>
    Object.prototype.hasOwnProperty.call(enabled, kind)), ...kinds]));
  const priorityContainer = uiEl("group-priorities");
  for (const [kind, id, text] of [["hen", "auto-hen", "Gà"], ["pet", "auto-pet", "Pet House"], ["honey", "auto-honey", "Mật ong"], ["salt", "auto-salt", "Aging Shed"], ["crafting", "auto-crafting", "Crafting Box"], ["delivery", "auto-delivery", "Delivery"], ["saltNode", "auto-salt-node", "Cào muối"], ["firepit", "auto-firepit", "Fire Pit"], ["kitchen", "auto-kitchen", "Kitchen"], ["bakery", "auto-bakery", "Bakery"], ["deli", "auto-deli", "Deli"], ["smoothie", "auto-smoothie", "Smoothie Shack"], ["fishmarket", "auto-fishmarket", "Fish Market"]]) {
    const original = uiEl(`${id}`);
    const input = document.createElement("input");
    input.type = "checkbox";
    input.id = `priority-${kind}`;
    input.checked = original.checked;
    input.dataset.kind = kind;
    const label = document.createElement("label");
    label.append(input, document.createTextNode(` ${text}`));
    priorityContainer.append(label);
  }
  const compostLabel = document.createElement("label");
  compostLabel.innerHTML = '<input id="auto-compost" type="checkbox" data-kind="compost" checked> Composter';
  priorityContainer.append(compostLabel);
  const flowerLabel = document.createElement("label");
  flowerLabel.innerHTML = '<input id="auto-flower" type="checkbox" data-kind="flower" checked> Hoa';
  priorityContainer.append(flowerLabel);
  const priorityNames = { wood: "Chặt cây", stone: "Đào đá", crop: "Hoa màu", fruit: "Trái cây", flower: "Hoa", hen: "Chăm gà", pet: "Pet House", honey: "Mật ong", compost: "Ủ phân", salt: "Aging Shed", crafting: "Crafting Box", delivery: "Delivery", saltNode: "Cào muối", firepit: "Fire Pit", kitchen: "Kitchen", bakery: "Bakery", deli: "Deli", smoothie: "Smoothie Shack", fishmarket: "Fish Market" };
  const priorityIcons = { wood: "🪓", stone: "⛏️", crop: "🌾", fruit: "🍎", flower: "🌸", hen: "🐔", pet: "🐾", honey: "🍯", compost: "🪱", salt: "🧂", crafting: "🧰", delivery: "📦", saltNode: "🌊", firepit: "🔥", kitchen: "🍳", bakery: "🧁", deli: "🥪", smoothie: "🥤", fishmarket: "🐟" };
  let priorityOnlyEnabled = false;
  let draggingPriorityKind = null;
  const priorityRows = new Map();
  const movePriorityKind = (fromKind, toIndex) => {
    const fromIndex = kinds.indexOf(fromKind);
    if (fromIndex < 0) return;
    const bounded = Math.max(0, Math.min(kinds.length - 1, toIndex));
    if (fromIndex === bounded) return;
    kinds.splice(fromIndex, 1);
    kinds.splice(bounded, 0, fromKind);
    renderGroupPriorities();
    saveSettings();
  };
  for (const kind of kinds) {
    const oldLabel = priorityContainer.querySelector(`input[data-kind="${kind}"]`).parentElement;
    const input = oldLabel.querySelector("input");
    oldLabel.remove();
    const row = document.createElement("div");
    row.className = "priority-tile";
    row.draggable = true;
    row.tabIndex = 0;
    row.dataset.kind = kind;
    row.title = `Kéo để đổi thứ tự ${priorityNames[kind]} (hoặc bấm ↑/↓)`;
    const head = document.createElement("div");
    head.className = "priority-tile-head";
    const meta = document.createElement("div");
    meta.className = "priority-tile-meta";
    const grip = document.createElement("span");
    grip.className = "priority-grip";
    grip.textContent = "⋮⋮";
    grip.setAttribute("aria-hidden", "true");
    const rank = document.createElement("span");
    rank.className = "priority-rank";
    meta.append(grip, rank);
    input.setAttribute("aria-label", `Bật/tắt ${priorityNames[kind]}`);
    head.append(meta, input);
    const body = document.createElement("div");
    body.className = "priority-tile-body";
    const icon = document.createElement("span");
    icon.className = "priority-tile-icon";
    icon.append(createPanelGameIcon(kind, priorityIcons[kind] || "🧩"));
    icon.setAttribute("aria-hidden", "true");
    const name = document.createElement("span");
    name.className = "priority-tile-name";
    name.textContent = priorityNames[kind];
    body.append(icon, name);
    row.append(head, body);
    input.addEventListener("change", renderGroupPriorities);
    row.addEventListener("dragstart", event => {
      if (event.target === input) { event.preventDefault(); return; }
      draggingPriorityKind = kind;
      row.classList.add("priority-dragging");
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", kind);
      }
    });
    row.addEventListener("dragover", event => {
      if (!draggingPriorityKind || draggingPriorityKind === kind) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      row.classList.add("priority-drop-target");
    });
    row.addEventListener("dragleave", () => row.classList.remove("priority-drop-target"));
    row.addEventListener("drop", event => {
      event.preventDefault();
      row.classList.remove("priority-drop-target");
      const dragged = draggingPriorityKind || event.dataTransfer?.getData("text/plain");
      if (!dragged || dragged === kind) return;
      movePriorityKind(dragged, kinds.indexOf(kind));
    });
    row.addEventListener("dragend", () => {
      draggingPriorityKind = null;
      for (const item of priorityRows.values())
        item.row.classList.remove("priority-dragging", "priority-drop-target");
    });
    row.addEventListener("keydown", event => {
      if (event.target === input) return;
      const idx = kinds.indexOf(kind);
      if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        event.preventDefault(); movePriorityKind(kind, idx - 1); row.focus();
      } else if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        event.preventDefault(); movePriorityKind(kind, idx + 1); row.focus();
      }
    });
    priorityRows.set(kind, { row, rank, input });
  }
  function renderGroupPriorities() {
    const query = (uiEl("priority-search")?.value || "").trim().toLowerCase();
    kinds.forEach((kind, index) => {
      const { row, rank, input } = priorityRows.get(kind);
      rank.textContent = `#${index + 1}`;
      const matchQuery = !query || priorityNames[kind].toLowerCase().includes(query) || kind.toLowerCase().includes(query);
      row.hidden = (priorityOnlyEnabled && !input.checked) || !matchQuery;
      row.classList.toggle("priority-off", !input.checked);
      priorityContainer.append(row);
    });
    uiEl("priority-count").textContent = `${[...priorityRows.values()].filter(item => item.input.checked).length}/${kinds.length} nhóm bật`;
  }
  uiEl("priority-search")?.addEventListener("input", renderGroupPriorities);
  uiEl("priority-filter").addEventListener("click", event => {
    priorityOnlyEnabled = !priorityOnlyEnabled;
    event.currentTarget.setAttribute("aria-pressed", String(priorityOnlyEnabled));
    event.currentTarget.textContent = priorityOnlyEnabled ? "Hiện tất cả" : "Chỉ hiện đang bật";
    renderGroupPriorities();
  });
  renderGroupPriorities();
  const PRESET_SEASONS = ["spring", "summer", "autumn", "winter"];
  const PRESET_SEASON_LABELS = { spring: "🌸 Xuân", summer: "☀️ Hè", autumn: "🍂 Thu", winter: "❄️ Đông" };
  const SLOT_FERT_OPTIONS = {
    crop: [["none", "—"], ["Sprout Mix", "Sprout"], ["Rapid Root", "Rapid"], ["Sproutroot Surprise", "Surprise"]],
    fruit: [["none", "—"], ["Fruitful Blend", "Fruitful"], ["Turbofruit Mix", "Turbo"]],
  };
  const seasonalView = { crop: "spring", fruit: "spring" };
  const seasonalManualPick = { crop: false, fruit: false };
  const seasonalLive = { crop: null, fruit: null };
  const seasonalPresets = { crop: {}, fruit: {} };
  for (const kind of ["crop", "fruit"]) {
    const legacySeeds = [1, 2, 3, 4].map(rank => {
      let v = savedSettings.controls?.[rank === 2 ? `${kind}-backup-seed` : `${kind}-priority-${rank}`];
      if (rank === 1 && !v) v = savedSettings.controls?.[`${kind}-seed`];
      if (kind === "fruit" && v === "Banana Seed") v = "Banana Plant";
      return typeof v === "string" && v ? v : "none";
    });
    const legacyFert = typeof savedSettings.controls?.[`${kind}-fertilizer`] === "string" ? savedSettings.controls[`${kind}-fertilizer`] : "none";
    const legacyAll = savedSettings.controls?.[`${kind}-fert-all`];
    const legacyFerts = [0, 1, 2, 3].map(i => (i === 0 || (kind === "crop" ? legacyAll !== false : legacyAll === true)) ? legacyFert : "none");
    for (const s of PRESET_SEASONS) {
      const saved = savedSettings.seasonalPresets?.[kind]?.[s];
      const seeds = Array.isArray(saved?.seeds) && saved.seeds.length === 4 ? saved.seeds.map(v => (kind === "fruit" && v === "Banana Seed" ? "Banana Plant" : String(v || "none"))) : [...legacySeeds];
      const ferts = Array.isArray(saved?.ferts) && saved.ferts.length === 4 ? saved.ferts.map(v => String(v || "none")) : [...legacyFerts];
      seasonalPresets[kind][s] = { seeds, ferts };
    }
  }
  for (const kind of ["crop", "fruit"]) {
    const source = uiEl(`${kind}-seed`);
    const backup = uiEl(`${kind}-backup-seed`);
    const backupLabel = backup.parentElement;
    source.parentElement.hidden = true;
    const group = document.createElement("div");
    group.className = "seed-priority-row";
    group.dataset.kind = kind;
    group.dataset.allowed = "[]";
    for (let rank = 1; rank <= 4; rank++) {
      const cell = document.createElement("div");
      cell.className = "seed-priority-cell";
      const label = document.createElement("label");
      label.textContent = `${rank}`;
      const select = rank === 2 ? backup : document.createElement("select");
      select.id = rank === 2 ? `${kind}-backup-seed` : `${kind}-priority-${rank}`;
      select.replaceChildren(new Option("Không dùng", "none"),
        ...[...source.options].map(option => option.cloneNode(true)));
      if (rank === 1) select.value = source.value;
      label.append(select);
      const fertSelect = document.createElement("select");
      fertSelect.id = `${kind}-fert-${rank}`;
      fertSelect.className = "slot-fert-select";
      fertSelect.dataset.uiOnly = "true";
      fertSelect.title = `Phân bón cho Ô ${rank}`;
      for (const [val, txt] of SLOT_FERT_OPTIONS[kind]) fertSelect.add(new Option(txt, val));
      cell.append(label, fertSelect);
      group.append(cell);
    }
    backupLabel.remove();
    const oldLabel = uiEl(`${kind}-fertilizer`).parentElement;
    source.closest("details.section-group").insertBefore(group, oldLabel);
    const seedStatus = document.createElement("small");
    seedStatus.id = `${kind}-seed-status`;
    seedStatus.textContent = "Đang đọc số hạt trong kho…";
    group.after(seedStatus);
  }
  const settingsControls = [...ui.querySelectorAll("input:not([data-ui-only]),textarea:not([data-ui-only]),select:not([data-ui-only])")];
  const powerSkillSelections = Object.fromEntries(SUPPORTED_POWER_SKILLS.map(name => {
    const saved = savedSettings.powerSkills?.[name];
    return [name, typeof saved === "boolean" ? saved : DEFAULT_ENABLED_POWER_SKILLS.has(name)];
  }));
  const DELIVERY_TICKET_NPCS = ["pumpkin' pete", "bert", "finley", "raven", "miranda", "finn", "pharaoh", "cornwell", "timmy", "tywin", "jester"];
  const DELIVERY_COIN_NPCS = ["peggy", "blacksmith", "betty", "corale", "tango", "old salty", "victoria"];
  const DELIVERY_SFL_NPCS = ["grimbly", "grimtooth", "grubnuk", "gambit", "gordo", "guria"];
  const DELIVERY_ALL_NPCS = [...DELIVERY_TICKET_NPCS, ...DELIVERY_COIN_NPCS, ...DELIVERY_SFL_NPCS];
  let deliveryFilter = "all";
  const deliveryDisabledNpcs = new Set(Array.isArray(savedSettings.deliveryDisabledNpcs)
    ? savedSettings.deliveryDisabledNpcs.map(name => String(name).toLowerCase()) : []);
  const settingName = input => input.type === "checkbox" && input.dataset.kind ? `kind:${input.dataset.kind}` : input.id;
  for (const input of settingsControls) {
    let value = savedSettings.controls?.[settingName(input)] ?? savedSettings.controls?.[input.id] ?? savedSettings.controls?.[{ "priority-salt": "auto-salt", "priority-hen": "auto-hen", "priority-honey": "auto-honey" }[input.id]] ?? (input.id === "grow-interval"
      ? savedSettings.controls?.["crop-plant-interval"] ?? savedSettings.controls?.["fruit-harvest-interval"]
      : input.id === "harvest-interval"
        ? String(Math.max(Number(savedSettings.controls?.["crop-harvest-interval"] || savedSettings.controls?.["grow-interval"] || 1500),
          Number(savedSettings.controls?.["fruit-harvest-interval"] || savedSettings.controls?.["grow-interval"] || 1500))) : input.id.endsWith("-priority-1")
          ? savedSettings.controls?.[input.id.replace("-priority-1", "-seed")] : undefined);
    if (input.id.startsWith("fruit-") && value === "Banana Seed") value = "Banana Plant";
    if (input.type === "checkbox") {
      if (typeof value === "boolean") input.checked = value;
    } else if (input.id === "social-farms") {
      if (typeof value === "string") input.value = value.trim().split(/[\s,;]+/).filter(Boolean).join("\n");
    } else if (input.id === "gift-target-farm") {
      const cleaned = typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
      input.value = /^\d+$/.test(cleaned) && Number(cleaned) > 0 && Number.isSafeInteger(Number(cleaned)) ? cleaned : "";
    } else if (input.id === "delivery-blacklist") {
      if (typeof value === "string") input.value = value;
    } else if (input.id === "delivery-max-coins") {
      input.value = typeof value === "string" && value.trim() && Number.isFinite(Number(value))
        ? String(Math.min(10000000, Math.max(0, Math.floor(Number(value))))) : "0";
    } else if (input.id === "delivery-coins-per-flower") {
      input.value = typeof value === "string" && value.trim() && Number.isFinite(Number(value))
        ? String(Math.min(1000000, Math.max(1, Math.floor(Number(value))))) : "320";
    } else if (input.id === "delivery-max-ticket-cost") {
      input.value = typeof value === "string" && value.trim() && Number.isFinite(Number(value))
        ? String(Math.min(100, Math.max(0, Number(value)))) : "0.5";
    } else if (input.id === "hen-bounty-max-diff") {
      input.value = typeof value === "string" && value.trim() && Number.isFinite(Number(value))
        ? String(Math.min(15, Math.max(0, Math.floor(Number(value))))) : "2";
    } else if (input.id.startsWith("flower-quantity-")) {
      input.value = typeof value === "string" && value.trim() && Number.isFinite(Number(value))
        ? String(Math.min(9999, Math.max(0, Math.floor(Number(value))))) : "";
    } else if (input.tagName === "SELECT") {
      if (input.dataset.food && typeof value === "string" && value !== "none" &&
        ![...input.options].some(option => option.value === value))
        input.add(new Option(value, value));
      if (input.id.startsWith("salt-fish-") && typeof value === "string" && SALT_FISH_LEGACY_MAP[value])
        value = SALT_FISH_LEGACY_MAP[value];
      if ([...input.options].some(option => option.value === value)) input.value = value;
    } else if (/^(axe|pickaxe|salt-rake)-buy-amount$/.test(input.id) && String(value).trim().toLowerCase() === "max") {
      input.value = "max";
    } else if (/^(firepit|kitchen|bakery|deli|smoothie|fishmarket|crafting|ferm)-amount-\d$/.test(input.id) || input.id === "refined-salt-amount") {
      const cap = (input.id.startsWith("crafting-") || input.id.startsWith("ferm-") || input.id === "refined-salt-amount") ? 9999 : 1000;
      input.value = typeof value === "string" && value.trim() && Number.isFinite(Number(value))
        ? String(Math.min(cap, Math.max(0, Math.floor(Number(value))))) : "";
    } else if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) {
      const min = Number(input.min || 10), max = Number(input.max || 60000);
      input.value = String(Math.min(max, Math.max(min, Math.floor(Number(value)))));
    }
    if (input.type === "checkbox" && input.dataset.kind) enabled[input.dataset.kind] = input.checked;
  }
  const prioritySection = uiEl("priority-section");
  for (const [kind, id] of [["hen", "auto-hen"], ["pet", "auto-pet"], ["honey", "auto-honey"], ["salt", "auto-salt"], ["crafting", "auto-crafting"], ["delivery", "auto-delivery"], ["saltNode", "auto-salt-node"], ["firepit", "auto-firepit"], ["kitchen", "auto-kitchen"], ["bakery", "auto-bakery"], ["deli", "auto-deli"], ["smoothie", "auto-smoothie"], ["fishmarket", "auto-fishmarket"]]) {
    const control = ui.getElementById(id), mirror = priorityRows.get(kind).input;
    control.checked = mirror.checked;
    control.addEventListener("change", () => {
      mirror.checked = control.checked;
      enabled[kind] = control.checked;
      renderGroupPriorities();
    });
    mirror.addEventListener("change", () => { control.checked = mirror.checked; });
  }
  renderGroupPriorities();
  prioritySection.open = savedSettings.priorityExpanded === true;
  const stoneSection = uiEl("stone-settings");
  stoneSection.open = savedSettings.stoneExpanded === true;
  for (const suffix of ["clicks", "interval"]) {
    if (savedSettings.controls?.[`stone-${suffix}`] === undefined)
      uiEl(`stone-${suffix}`).value = uiEl(`mining-${suffix}`).value;
  }
  const settingsGroups = [...ui.querySelectorAll("details.section-group:not(#priority-section):not(#stone-settings)")];
  settingsGroups.forEach((group, index) => {
    const expanded = savedSettings.groupOpen?.[group.id] ?? savedSettings.groups?.[index];
    if (typeof expanded === "boolean") group.open = expanded;
  });
  if (uiEl("power").checked)
    uiEl("power-status").textContent = "Power Skills: đã bật, chờ thông báo.";

  function saveSettings() {
    const controls = {};
    for (const input of settingsControls) {
      if (input.id.startsWith("flower-quantity-")) {
        controls[input.id] = input.value.trim();
        continue;
      }
      if (/^(firepit|kitchen|bakery|deli|smoothie|fishmarket|crafting|ferm)-amount-\d$/.test(input.id) || input.id === "refined-salt-amount") {
        controls[input.id] = input.value.trim();
        continue;
      }
      if (input.id === "social-farms" || input.id === "delivery-blacklist") {
        controls[input.id] = input.value;
        continue;
      }
      if (input.id === "gift-target-farm") {
        const raw = input.value.trim();
        if (raw === "") {
          controls[input.id] = "";
        } else if (/^\d+$/.test(raw) && Number(raw) > 0 && Number.isSafeInteger(Number(raw))) {
          controls[input.id] = raw;
        } else {
          controls[input.id] = savedSettings.controls?.[input.id] ?? "";
        }
        continue;
      }
      if (/^(axe|pickaxe|salt-rake)-buy-amount$/.test(input.id) && input.value.trim().toLowerCase() === "max") {
        controls[settingName(input)] = "max";
        continue;
      }
      if (input.type !== "checkbox" && input.tagName !== "SELECT" &&
        (!input.value.trim() || !Number.isFinite(Number(input.value)))) {
        controls[settingName(input)] = savedSettings.controls?.[settingName(input)];
        continue;
      }
      controls[settingName(input)] = input.type === "checkbox" ? input.checked : input.value;
      if (input.id === "auto-close-dialog" && autoCloseBeforePower !== null)
        controls[input.id] = autoCloseBeforePower;
    }
    savedSettings = { ...savedSettings, controls, kindOrder: [...kinds], stoneExpanded: stoneSection.open, priorityExpanded: prioritySection.open, groups: settingsGroups.map(group => group.open),
      groupOpen: Object.fromEntries([...ui.querySelectorAll("details.panel-card[id]")].map(group => [group.id, group.open])),
      uiTab: ui.querySelector(".panel-nav button[aria-pressed=true]")?.dataset.tab || savedSettings.uiTab || "farm",
      minimized: isMinimized, panelWide: isWide, powerSkills: { ...powerSkillSelections },
      deliveryDisabledNpcs: [...deliveryDisabledNpcs],
      seasonalPresets: JSON.parse(JSON.stringify(seasonalPresets)) };
    try { localStorage.setItem(settingsKey, JSON.stringify(savedSettings)); }
    catch { console.warn("[AutoBot] Không lưu được thiết lập: bộ nhớ trình duyệt không khả dụng."); }
    if (uiInitComplete && typeof syncPanelTabDots === "function") syncPanelTabDots();
    if (uiInitComplete && typeof syncCardBadges === "function") syncCardBadges();
  }

  let uiInitComplete = false;
  let seedInventory = null, seedBadgesDirty = false;
  const minimizeBtn = uiEl("minimize-btn");
  const miniToggleBtn = uiEl("mini-toggle-btn");
  const widthBtn = uiEl("width-btn");
  const panelContent = uiEl("panel-content");
  let isMinimized = savedSettings.minimized === true;
  let isWide = savedSettings.panelWide === true;
  function flushVisiblePanelUI() {
    if (!uiInitComplete || document.hidden || isMinimized) return;
    if (typeof flushSeedBadges === "function") flushSeedBadges();
    const activeTab = ui.querySelector(".panel-nav button[aria-pressed=true]")?.dataset.tab;
    if (activeTab === "delivery" && typeof renderDeliveryOrders === "function" && renderDeliveryOrders._lastGame)
      renderDeliveryOrders(renderDeliveryOrders._lastGame, Date.now(), true);
    if (activeTab === "craft" && typeof syncCraftingOptions === "function" && syncCraftingOptions._lastGame)
      syncCraftingOptions(syncCraftingOptions._lastGame, true);
    if (activeTab === "mining" && typeof syncSaltNodeStatus === "function" && syncSaltNodeStatus._lastGame)
      syncSaltNodeStatus(syncSaltNodeStatus._lastGame, true);
    if (activeTab === "settings" && typeof renderPowerSkills === "function")
      renderPowerSkills(renderPowerSkills._lastSkills || [], renderPowerSkills._lastGame || null, true);
  }
  function renderMinimized() {
    panelContent.style.display = isMinimized ? "none" : "block";
    host.toggleAttribute("data-collapsed", isMinimized);
    minimizeBtn.textContent = isMinimized ? "+" : "−";
    minimizeBtn.setAttribute("aria-expanded", String(!isMinimized));
    minimizeBtn.setAttribute("aria-label", isMinimized ? "Mở rộng bảng" : "Thu nhỏ bảng");
    if (!isMinimized) flushVisiblePanelUI();
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) flushVisiblePanelUI(); });
  function renderWide() {
    host.toggleAttribute("data-wide", isWide);
    if (widthBtn) {
      widthBtn.textContent = isWide ? "⇥" : "↔";
      widthBtn.title = isWide ? "Thu gọn bảng (320px)" : "Mở rộng bảng (400px)";
      widthBtn.setAttribute("aria-pressed", String(isWide));
      widthBtn.setAttribute("aria-label", widthBtn.title);
    }
  }
  renderMinimized();
  renderWide();
  minimizeBtn.addEventListener("click", () => {
    isMinimized = !isMinimized;
    renderMinimized();
    saveSettings();
  });
  miniToggleBtn?.addEventListener("click", () => {
    (running || autoStartPending ? uiEl("stop") : uiEl("start"))?.click();
  });
  widthBtn?.addEventListener("click", () => {
    isWide = !isWide;
    renderWide();
    if (typeof movePanel === "function") {
      const rect = host.getBoundingClientRect();
      movePanel(rect.left, rect.top);
      savePanelPosition();
    }
    saveSettings();
  });
  ui.addEventListener("input", saveSettings);
  ui.addEventListener("change", saveSettings);
  const socialStorage = ui.getElementById("social-farms");
  const socialRows = ui.getElementById("social-farm-rows");
  const socialMeta = ui.getElementById("social-list-meta");
  function parseSocialRowToken(raw = "") {
    const match = String(raw).trim().match(/^([^:]*?)(?::(hc|ch|h|c|-))?$/);
    if (!match) return { id: String(raw).trim(), help: true, cheer: true };
    const flags = match[2];
    return {
      id: match[1].trim(),
      help: flags ? flags.includes("h") : true,
      cheer: flags ? flags.includes("c") : true,
    };
  }
  function renderSocialMeta() {
    const gHelp = uiEl("social-help").checked, gCheer = uiEl("social-cheer").checked;
    const limit = Math.min(100, Math.max(1, Math.floor(Number(uiEl("social-limit").value) || 5)));
    const seen = new Set();
    let activeOrder = 0, runCount = 0, helpCount = 0, cheerCount = 0, totalValid = 0;
    for (const row of socialRows.querySelectorAll(".social-farm-row")) {
      const idxEl = row.querySelector(".social-row-idx");
      const raw = row.querySelector('input[type="text"]').value.trim();
      const h = row.querySelector('input[data-role="help"]').checked;
      const c = row.querySelector('input[data-role="cheer"]').checked;
      row.classList.remove("is-muted", "is-over-limit", "is-invalid");
      if (!raw) { idxEl.textContent = "·"; continue; }
      const num = Number(raw);
      if (!/^\d+$/.test(raw) || !Number.isSafeInteger(num) || num <= 0) {
        row.classList.add("is-invalid"); idxEl.textContent = "!"; idxEl.title = "Farm ID không hợp lệ"; continue;
      }
      if (seen.has(num)) {
        row.classList.add("is-muted"); idxEl.textContent = "≡"; idxEl.title = "Trùng Farm ID ở dòng trên (sẽ bỏ qua)"; continue;
      }
      seen.add(num);
      totalValid++;
      const effH = gHelp && h, effC = gCheer && c;
      if (!effH && !effC) {
        row.classList.add("is-muted"); idxEl.textContent = "—"; idxEl.title = "Đang tắt cả Giúp & Cheers (bỏ qua)"; continue;
      }
      activeOrder++;
      if (activeOrder > limit) {
        row.classList.add("is-over-limit"); idxEl.textContent = `>${limit}`; idxEl.title = `Vượt giới hạn ${limit} farm/đợt`; continue;
      }
      runCount++;
      if (effH) helpCount++;
      if (effC) cheerCount++;
      idxEl.textContent = String(activeOrder);
      idxEl.title = `Chạy thứ #${activeOrder} trong đợt`;
    }
    if (socialMeta) {
      socialMeta.textContent = !totalValid
        ? "Chưa có Farm ID"
        : `${runCount}/${totalValid} farm sẽ chạy · 🤝 ${helpCount} · 📣 ${cheerCount}`;
    }
  }
  function saveSocialRows() {
    socialStorage.value = [...socialRows.querySelectorAll(".social-farm-row")].map(row => {
      const id = row.querySelector('input[type="text"]').value.trim();
      if (!id) return "";
      const h = row.querySelector('input[data-role="help"]').checked;
      const c = row.querySelector('input[data-role="cheer"]').checked;
      const flags = (h ? "h" : "") + (c ? "c" : "") || "-";
      return `${id}:${flags}`;
    }).filter(Boolean).join("\n");
    renderSocialMeta();
    saveSettings();
  }
  function addSocialRow(value = "", afterRow = null) {
    const parsed = parseSocialRowToken(value);
    const row = document.createElement("div");
    row.className = "social-farm-row";
    const idx = document.createElement("span");
    idx.className = "social-row-idx"; idx.textContent = "·";
    const input = document.createElement("input");
    input.type = "text"; input.inputMode = "numeric"; input.placeholder = "Nhập Farm ID";
    input.setAttribute("aria-label", "Farm ID"); input.value = parsed.id;
    const mkFlag = (role, icon, title, checked) => {
      const lbl = document.createElement("label");
      lbl.className = "social-farm-flag"; lbl.dataset.role = role; lbl.title = title;
      const cb = document.createElement("input");
      cb.type = "checkbox"; cb.dataset.role = role; cb.dataset.uiOnly = "true"; cb.checked = checked;
      cb.setAttribute("aria-label", title);
      cb.addEventListener("change", saveSocialRows);
      const sp = document.createElement("span");
      sp.setAttribute("aria-hidden", "true"); sp.textContent = icon;
      lbl.append(cb, sp);
      return lbl;
    };
    const helpFlag = mkFlag("help", "🤝", "Dọn rác, dự án và thăm pet", parsed.help);
    const cheerFlag = mkFlag("cheer", "📣", "Tặng Cheers", parsed.cheer);
    input.addEventListener("input", () => {
      const parts = input.value.trim().split(/[\s,;]+/).filter(Boolean);
      if (parts.length > 1) {
        const curH = helpFlag.querySelector("input").checked;
        const curC = cheerFlag.querySelector("input").checked;
        const defFlags = (curH ? "h" : "") + (curC ? "c" : "") || "-";
        const first = parseSocialRowToken(parts[0]);
        input.value = first.id;
        if (parts[0].includes(":")) {
          helpFlag.querySelector("input").checked = first.help;
          cheerFlag.querySelector("input").checked = first.cheer;
        }
        let anchor = row;
        for (const token of parts.slice(1)) {
          const nextInput = addSocialRow(token.includes(":") ? token : `${token}:${defFlags}`, anchor);
          anchor = nextInput.closest(".social-farm-row");
        }
      }
      saveSocialRows();
    });
    const remove = document.createElement("button");
    remove.type = "button"; remove.textContent = "×"; remove.title = "Xóa farm"; remove.setAttribute("aria-label", "Xóa farm");
    remove.addEventListener("click", () => { row.remove(); if (!socialRows.children.length) addSocialRow(); saveSocialRows(); });
    row.append(idx, input, helpFlag, cheerFlag, remove);
    if (afterRow) afterRow.after(row); else socialRows.append(row);
    return input;
  }
  const initialFarmIDs = socialStorage.value.trim().split(/[\s,;]+/).filter(Boolean);
  for (const id of initialFarmIDs.length ? initialFarmIDs : [""]) addSocialRow(id);
  renderSocialMeta();
  ui.getElementById("social-add-farm").addEventListener("click", () => { const inp = addSocialRow(); renderSocialMeta(); inp.focus(); });
  for (const id of ["social-help", "social-cheer", "social-limit"]) {
    ui.getElementById(id).addEventListener("change", renderSocialMeta);
    ui.getElementById(id).addEventListener("input", renderSocialMeta);
  }
  for (const btn of ui.querySelectorAll(".social-col-btn")) {
    btn.addEventListener("click", () => {
      const role = btn.dataset.role;
      const boxes = [...socialRows.querySelectorAll(`.social-farm-row input[data-role="${role}"]`)];
      if (!boxes.length) return;
      const nextChecked = boxes.some(cb => !cb.checked);
      for (const cb of boxes) cb.checked = nextChecked;
      saveSocialRows();
    });
  }
  settingsGroups.forEach(group => group.addEventListener("toggle", saveSettings));
  prioritySection.addEventListener("toggle", saveSettings);
  stoneSection.addEventListener("toggle", saveSettings);

  const ITEM_ICONS = {"Turbofruit Mix": "data:image/webp;base64,UklGRpAAAABXRUJQVlA4TIMAAAAvD0ACEEegJgDQhDTUICXF9JX5GqmNZIN6/Rf2QagCISWIiDYgfOlezSsmidr8BwAYSSfytmZyK1i/DpvAKLbtJm/19y8OQnOAgTQD/OzpOAAL33cGDxH9nwBgNRMA60TugrUMdOGUkgfPoOeTB7qg75oHMqiseTZbVNbaVCna5PP7BQA=", "Sprout Mix": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAICAYAAADA+m62AAAAAXNSR0IArs4c6QAAAKtJREFUGJVtkLEKglAYhb8b2dLWEkJLlxLa0iVcbGzsYXwOHyoXadExqNAluGjQpgQOtngvCZ7x45z/5xxBrzDwO0YUxYkAENq029oUhwW2NwdApTXr64fbQxHFiZiGgd+dT3sAvt4MgKzNcT2J87Zw5BKgm+gX97wE4PJ64lpywACMsU9yXG3I2nzAjLGpFE2lUGkNgGtJVFobPrhYlLUpoQOaDVqPTfM/0Q81AUYm90CvAwAAAABJRU5ErkJggg==", "Blueberry Seed": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAkAAAAJAgMAAACd/+6DAAAADFBMVEUAAAAaYc0RTYkDl92BEBmNAAAAAXRSTlMAQObYZgAAAB9JREFUCNdjYFrAwMD9g4FBN46BYWt4AwwD+WBxkDwAo38JBSnOMAkAAAAASUVORK5CYII=", "Apple Seed": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAkAAAAJAgMAAACd/+6DAAAACVBMVEUAAADpQUqyKDcAKEvxAAAAAXRSTlMAQObYZgAAACtJREFUCNdj4GpgYFBNYGCYGcHAMC2MgWHq1AYG1dQGBs7IBgamUKDkKgYAiqUIBE1ZIjIAAAAASUVORK5CYII=", "Banana Seed": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAMAAAC67D+PAAAAAXNSR0IArs4c6QAAABhQTFRFAAAAwoVp5KZyuG9QY8dNJlxCTadvPolIBHEHkwAAAAh0Uk5TAP/////////VylQyAAAAL0lEQVQImWNgwA7Y2NigBDsLCwsbG5BgZ2AFkSA+KwMDKysrOzuQgCiH0ahMDAAAMG0Ax0M6L2sAAAAASUVORK5CYII=", "Rapid Root": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAICAYAAADA+m62AAAAAXNSR0IArs4c6QAAALVJREFUGJVtkKEOglAYhT8cDYsEmJtFN9k0aWRXqSZn4U18Dt6EZjGjd0SbbrJpZBCgiMWAAXXejRPPvrP/P0fjo63n1rQoiGINQPtCk3GfQ29BJQQAhpQsyyOXJCWIYk3fem69Wc0A2E8bKMxNfCFwzgnOyAaoO98T11sGwO70wLcKxQP4gZ8k63mXMDcVD0AHeOZp81cpqYTAtwoMKXm+UhUEuGcVDJoS/97QNlBat03zP9EbgCg9q6elC/4AAAAASUVORK5CYII=", "Orange Seed": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAkAAAAJBAMAAAASvxsjAAAAD1BMVEUAAAD+rjT143v+52H/8Z0Uh7ElAAAAAXRSTlMAQObYZgAAADJJREFUCNdjYBAUZGBgYDQ2FmBgEDZSNgSSSkpADpBUAZJGQBIoq+QCknZxBCkVFGAAAHIiBFdUjbgHAAAAAElFTkSuQmCC", "Tomato Seed": "data:image/webp;base64,UklGRkYAAABXRUJQVlA4TDkAAAAvBUABEB+gkG0EODSg+zhOIEAYEOD/Q5tAIMVD7NH8B+SrNoFCAECb/pULssENIZOI/seDo+vvq4MA", "Fruitful Blend": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAICAYAAADA+m62AAAAAXNSR0IArs4c6QAAALVJREFUGJVt0LFqwmAUhuEnwaHgItIQMqUVW+jWKeDi2rEX43V4Uy5CbkBopa1T+GsJLjab6RKLAb/x5T2cc75Il8V81rqS5WodQXSWnh4yt19HRToGZaj93A1t3ivL1ToaLOaz9vXlGUybAzjt9oo8sZ2MPE5SaOPzirePAA7bSpwnPQb/YjdpNM2cdvsegwH8flfdXY0iHYvzRBlqN0nTF+EzHGViZahdsvt0qPf1tWouK/oDwkw9oii9HTMAAAAASUVORK5CYII="}; // Embedded game icons.
  const FRUIT_ICON_BASE = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/fruit";
  ITEM_ICONS["Banana Plant"] = ITEM_ICONS["Banana Seed"];
  ITEM_ICONS["Lemon Seed"] = `${FRUIT_ICON_BASE}/lemon/lemonSeed.webp`;
  ITEM_ICONS["Celestine Seed"] = `${FRUIT_ICON_BASE}/celestine/celestine_seed.webp`;
  ITEM_ICONS["Lunara Seed"] = `${FRUIT_ICON_BASE}/lunara/lunara_seed.webp`;
  ITEM_ICONS["Duskberry Seed"] = `${FRUIT_ICON_BASE}/duskberry/duskberry_seed.webp`;
  ITEM_ICONS["Sproutroot Surprise"] = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/icons/sproutroot_surprise.webp";
  const priorityRenderers = new Map();
  const seedCountFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
  function updateSeedCount(badge) {
    const count = seedInventory ? Math.max(0, Math.floor(Number(seedInventory[badge.dataset.seedCount] || 0))) : null;
    const text = count === null ? "…" : seedCountFormat.format(count);
    if (badge.textContent !== text) badge.textContent = text;
    badge.title = count === null ? "Chưa đọc được kho" : `Còn ${text} trong kho`;
    badge.classList.toggle("empty", count === 0);
  }
  function seedCountBadge(seed) {
    const badge = document.createElement("span");
    badge.className = "seed-count";
    badge.dataset.seedCount = seed;
    updateSeedCount(badge);
    return badge;
  }
  function flushSeedBadges() {
    if (!seedBadgesDirty || !seedInventory) return;
    seedBadgesDirty = false;
    for (const badge of ui.querySelectorAll("[data-seed-count]")) updateSeedCount(badge);
  }
  function syncSeedInventory(game, force = false) {
    const next = game.inventory || null;
    if (!force && next === seedInventory && !seedBadgesDirty) return;
    seedInventory = next;
    if (!force && (document.hidden || isMinimized)) {
      seedBadgesDirty = true;
      return;
    }
    seedBadgesDirty = false;
    for (const badge of ui.querySelectorAll("[data-seed-count]")) updateSeedCount(badge);
  }
  function positionPickerPopover(picker, list) {
    if (!picker.open) {
      picker.classList.remove("open-up");
      list.style.maxHeight = "";
      return;
    }
    const container = uiEl("panel-content");
    if (!container) return;
    const anchor = picker.closest("#flower-plan,#ferm-plan,#fish-salt-plan,[id$='-plan-grid'],.seed-priority-row,.flower-choices") || picker;
    const cRect = container.getBoundingClientRect();
    const aRect = anchor.getBoundingClientRect();
    const spaceBelow = cRect.bottom - aRect.bottom;
    const spaceAbove = aRect.top - cRect.top;
    if (shouldOpenPickerUp(spaceBelow, spaceAbove, 200)) {
      picker.classList.add("open-up");
      list.style.maxHeight = `${Math.max(130, Math.min(240, Math.floor(spaceAbove - 10)))}px`;
    } else {
      picker.classList.remove("open-up");
      list.style.maxHeight = `${Math.max(150, Math.min(240, Math.floor(Math.max(spaceBelow, 160) - 10)))}px`;
      requestAnimationFrame(() => {
        if (picker.open && typeof list.scrollIntoView === "function") list.scrollIntoView({ block: "nearest" });
      });
    }
  }
  function createItemPicker(id, title) {
    const select = uiEl(`${id}`);
    const flowerTarget = id.startsWith("flower-target-");
    const saltFish = id.startsWith("salt-fish-");
    const fermRecipe = id.startsWith("ferm-recipe-");
    const craftingRecipe = id.startsWith("crafting-recipe-");
    const flowerPicker = id === "flower-seed" || id === "flower-crossbreed";
    const slotFert = /^(crop|fruit)-fert-\d+$/.test(id);
    const fertilizerPicker = id === "crop-fertilizer" || id === "fruit-fertilizer" || slotFert;
    const priorityGroup = slotFert ? null : select.closest(".seed-priority-row");
    select.hidden = true;
    const picker = document.createElement("details");
    picker.className = "item-picker";
    if (fertilizerPicker) picker.classList.add("fertilizer-picker");
    if (slotFert) picker.classList.add("slot-fert-picker");
    picker.id = `${id}-picker`;
    const summary = document.createElement("summary");
    summary.setAttribute("aria-label", title);
    const current = document.createElement("span");
    current.className = "item-current";
    summary.append(current);
    const list = document.createElement("div");
    list.className = "item-options";
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", title);
    picker.append(summary, list);
    if (slotFert) {
      select.after(picker);
    } else if (flowerTarget || saltFish || fermRecipe || craftingRecipe || select.dataset.food) {
      const cell = document.createElement("div");
      cell.style.minWidth = "0";
      select.before(cell); cell.append(select, picker);
      if (flowerTarget || saltFish || fermRecipe || craftingRecipe) picker.classList.add("flower-target-picker");
      if (saltFish || fermRecipe || craftingRecipe) picker.classList.add("salt-fish-picker");
    } else if (id.startsWith("flower-")) {
      const label = select.parentElement, field = document.createElement("div"), caption = document.createElement("span");
      field.className = "field-card";
      caption.textContent = title;
      caption.style.cssText = "font-size:10px;color:var(--muted)";
      label.before(field);
      field.append(caption, select, picker);
      label.remove();
    } else select.parentElement.after(picker);
    function content(value, label) {
      if (flowerTarget) {
        const icon = document.createElement(value === "none" ? "span" : "img");
        if (value === "none") icon.textContent = "—";
        else {
          const raw = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets";
          const slug = value.toLowerCase().replace(/'/g, "").replace(/[ -]+/g, "_");
          const urls = [`${raw}/flowers/${slug}.webp`, `${raw}/flowers/${slug}.png`];
          let idx = 0;
          icon.src = urls[0];
          icon.alt = "";
          icon.loading = "lazy";
          icon.addEventListener("error", () => {
            idx++;
            if (idx < urls.length) { icon.src = urls[idx]; return; }
            icon.hidden = true;
          });
        }
        const name = document.createElement("span"); name.textContent = label;
        return [icon, name];
      }
      if (craftingRecipe) {
        const icon = document.createElement(value === "none" ? "span" : "img");
        if (value === "none") icon.textContent = "🧰";
        else {
          const urls = craftingIcon(value);
          icon.src = urls[0];
          icon.alt = ""; icon.loading = "lazy";
          let idx = 0;
          icon.addEventListener("error", () => {
            idx++;
            if (idx < urls.length) { icon.src = urls[idx]; return; }
            const fallback = document.createElement("span");
            fallback.className = "item-no-icon";
            fallback.textContent = "🧰";
            icon.replaceWith(fallback);
          });
        }
        const name = document.createElement("span"); name.textContent = label;
        return [icon, name];
      }
      if (fermRecipe) {
        const src = fermentationIcon(value);
        const icon = document.createElement(src ? "img" : "span");
        if (!src) {
          icon.className = "item-no-icon";
          icon.textContent = "🧪";
        } else {
          icon.src = src;
          icon.alt = ""; icon.loading = "lazy";
          icon.addEventListener("error", () => {
            const fallback = document.createElement("span");
            fallback.className = "item-no-icon";
            fallback.textContent = "🧪";
            icon.replaceWith(fallback);
          }, { once: true });
        }
        const name = document.createElement("span"); name.textContent = label;
        return [icon, name];
      }
      if (saltFish) {
        const icon = document.createElement(value === "none" ? "span" : "img");
        if (value === "none") icon.textContent = "🐟";
        else {
          icon.src = `https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/fish/${SALT_FISH_ICONS[value] || value.toLowerCase().replace(/ /g, "_")}.png`;
          icon.alt = ""; icon.loading = "lazy";
          icon.addEventListener("error", () => {
            const fallback = document.createElement("span");
            fallback.className = "item-no-icon";
            fallback.textContent = "🐟";
            icon.replaceWith(fallback);
          }, { once: true });
        }
        const name = document.createElement("span"); name.textContent = label;
        return [icon, name];
      }
      const cropName = value.replace(/ Seed$/, "");
      const cropBase = priorityGroup?.dataset.iconBase || "https://sunflower-land.com/game-assets/crops";
      const cropIcon = priorityGroup?.dataset.kind === "crop" && value !== "none"
        ? `${cropBase}/${cropName === "Broccoli" ? "brocolli" : cropName.toLowerCase().replace(/\s+/g, "_")}/seed.png` : "";
      let flowerIcon = "";
      if (flowerPicker && value && value !== "none") {
        const raw = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets";
        const file = value.toLowerCase().replace(/ /g, "_");
        const crops = ["Sunflower", "Beetroot", "Cauliflower", "Parsnip", "Eggplant", "Radish", "Kale", "Rhubarb", "Pepper", "Onion", "Artichoke", "Barley"];
        if (["Apple", "Blueberry", "Banana"].includes(value)) flowerIcon = `${raw}/resources/${file}.png`;
        else if (crops.includes(value)) {
          const base = ui.querySelector('.seed-priority-row[data-kind="crop"]')?.dataset.iconBase || "https://sunflower-land.com/game-assets/crops";
          flowerIcon = `${base}/${file === "broccoli" ? "brocolli" : file}/crop.png`;
        } else flowerIcon = `${raw}/flowers/${file}.webp`;
      }
      const src = flowerIcon || ITEM_ICONS[value] || (select.dataset.food ? cookingIcon(value) : cropIcon);
      const fallbackText = select.dataset.food ? "🍲" : id === "flower-seed" ? "🌸" : id === "flower-crossbreed" ? "🌾" : ["Celestine Seed", "Lunara Seed", "Duskberry Seed"].includes(value) ? "🌕" : value === "Lemon Seed" ? "🍋" : "—";
      const icon = document.createElement(src ? "img" : "span");
      if (src) {
        icon.src = src; icon.alt = ""; icon.loading = "lazy";
        icon.addEventListener("error", () => {
          const fallback = document.createElement("span");
          fallback.className = "item-no-icon";
          fallback.textContent = fallbackText;
          fallback.setAttribute("aria-hidden", "true");
          icon.replaceWith(fallback);
        }, { once: true });
      } else {
        icon.className = "item-no-icon";
        icon.textContent = fallbackText;
        icon.setAttribute("aria-hidden", "true");
      }
      return [icon, document.createTextNode(label)];
    }
    function render() {
      summary.setAttribute("aria-disabled", String(select.disabled));
      if (select.disabled) picker.open = false;
      const selected = select.selectedOptions[0];
      current.replaceChildren(...content(select.value, selected?.textContent || title));
      if (slotFert) {
        const textNode = current.lastChild;
        if (textNode && textNode.nodeType === 3) {
          const sp = document.createElement("span");
          sp.textContent = select.value === "none" ? "Phân" : textNode.textContent;
          textNode.replaceWith(sp);
        }
        summary.title = select.value === "none" ? title : select.value;
      } else if ((flowerPicker || fertilizerPicker) && select.value && select.value !== "none") {
        current.append(seedCountBadge(select.value));
      }
      if (priorityGroup) {
        const name = document.createElement("span");
        name.className = "seed-short-name";
        name.textContent = select.value === "none" ? "Chọn hạt" : select.value.replace(/ (Seed|Plant)$/, "");
        current.lastChild.replaceWith(name);
        if (select.value && select.value !== "none") current.append(seedCountBadge(select.value));
        summary.title = selected?.textContent || title;
      }
      if (!picker.open) {
        if (list.childElementCount) list.replaceChildren();
        return;
      }
      const used = priorityGroup ? new Set([...priorityGroup.querySelectorAll("select")]
        .filter(other => other !== select).map(other => other.value)) : new Set();
      const allowed = priorityGroup ? JSON.parse(priorityGroup.dataset.allowed) : null;
      list.replaceChildren(...[...select.options].filter(option => option.value === "none" ||
        (!used.has(option.value) && (!allowed || allowed.includes(option.value)))).map(option => {
        const button = document.createElement("button");
        button.type = "button";
        const optLabel = slotFert ? (option.value === "none" ? "Không bón" : option.value) : option.textContent;
        button.title = optLabel;
        button.setAttribute("aria-pressed", String(option.value === select.value));
        button.append(...content(option.value, optLabel));
        if ((priorityGroup || flowerPicker || fertilizerPicker) && option.value && option.value !== "none") button.append(seedCountBadge(option.value));
        button.addEventListener("click", () => {
          select.value = option.value;
          select.dispatchEvent(new Event("change", { bubbles: true }));
          picker.open = false;
        });
        return button;
      }));
    }
    priorityRenderers.set(select, render);
    summary.addEventListener("click", event => { if (select.disabled) event.preventDefault(); });
    if (priorityGroup) {
      select.addEventListener("change", () => {
        for (const other of priorityGroup.querySelectorAll("select")) priorityRenderers.get(other)?.();
      });
      picker.addEventListener("toggle", () => {
        if (picker.open) {
          for (const other of ui.querySelectorAll("details.item-picker[open]")) if (other !== picker) other.open = false;
        }
        render();
        positionPickerPopover(picker, list);
      });
    } else {
      select.addEventListener("change", render);
      picker.addEventListener("toggle", () => {
        if (picker.open) {
          for (const other of ui.querySelectorAll("details.item-picker[open]")) if (other !== picker) other.open = false;
        }
        render();
        positionPickerPopover(picker, list);
      });
    }
    render();
  }
  ui.addEventListener("click", event => {
    if (event.target?.closest?.("details.item-picker")) return;
    for (const openPicker of ui.querySelectorAll("details.item-picker[open]")) openPicker.open = false;
  });
  for (const kind of ["crop", "fruit"]) {
    for (let rank = 1; rank <= 4; rank++) {
      createItemPicker(rank === 2 ? `${kind}-backup-seed` : `${kind}-priority-${rank}`,
        `Hạt ${kind} ưu tiên ${rank}`);
      createItemPicker(`${kind}-fert-${rank}`, `Phân bón ${kind} Ô ${rank}`);
    }
  }
  createItemPicker("crop-fertilizer", "Phân bón Crop");
  createItemPicker("fruit-fertilizer", "Phân bón Fruit");
  createItemPicker("flower-seed", "Chọn hạt hoa");
  createItemPicker("flower-crossbreed", "Chọn nguyên liệu lai");
  for (const rank of [1, 2, 3, 4]) createItemPicker(`flower-target-${rank}`, `Hoa ${rank}`);
  const flowerChoices = document.createElement("div");
  flowerChoices.className = "flower-choices";
  const flowerSeedField = ui.getElementById("flower-seed").parentElement;
  flowerSeedField.before(flowerChoices);
  flowerChoices.append(flowerSeedField, ui.getElementById("flower-crossbreed").parentElement);
  function syncFlowerManualControls() {
    const automatic = ui.getElementById("flower-mode").value === "best";
    const plan = ui.getElementById("flower-plan");
    plan.hidden = !automatic;
    plan.inert = !automatic;
    plan.style.opacity = automatic ? "1" : "0.45";
    for (const control of plan.querySelectorAll("input,select")) {
      control.disabled = !automatic;
      priorityRenderers.get(control)?.();
    }
    flowerChoices.hidden = automatic;
    for (const id of ["flower-seed", "flower-crossbreed"]) {
      const select = ui.getElementById(id);
      select.disabled = automatic || (id === "flower-seed" && ![...select.options].some(option => / Seed$/.test(option.value)));
      const picker = ui.getElementById(`${id}-picker`);
      picker.inert = select.disabled;
      picker.style.opacity = select.disabled ? "0.45" : "1";
      picker.title = automatic ? "Đang dùng công thức tự động; chọn Thủ công để chỉnh." : "";
      priorityRenderers.get(select)?.();
    }
  }
  ui.getElementById("flower-mode").addEventListener("change", syncFlowerManualControls);
  syncFlowerManualControls();
  for (let rank = 1; rank <= 4; rank++) createItemPicker(`salt-fish-${rank}`, `Chọn cá muối ${rank}`);
  function syncSaltFishControls() {
    const enabled = uiEl("auto-salt-fish").checked;
    for (let rank = 1; rank <= 4; rank++) {
      const select = uiEl(`salt-fish-${rank}`);
      const amount = uiEl(`salt-fish-amount-${rank}`);
      select.disabled = !enabled;
      amount.disabled = !enabled;
      priorityRenderers.get(select)?.();
      const picker = uiEl(`salt-fish-${rank}-picker`);
      picker.style.opacity = enabled ? "1" : "0.45";
      picker.title = enabled ? "" : "Bật Muối cá tự động để chọn cá.";
    }
  }
  uiEl("auto-salt-fish").addEventListener("change", syncSaltFishControls);
  syncSaltFishControls();
  for (let rank = 1; rank <= 4; rank++) createItemPicker(`ferm-recipe-${rank}`, `Chọn lên men ${rank}`);
  function syncFermControls() {
    const on = uiEl("auto-fermentation").checked;
    for (let rank = 1; rank <= 4; rank++) {
      const select = uiEl(`ferm-recipe-${rank}`);
      const amount = uiEl(`ferm-amount-${rank}`);
      select.disabled = !on;
      amount.disabled = !on;
      priorityRenderers.get(select)?.();
      const picker = uiEl(`ferm-recipe-${rank}-picker`);
      if (picker) {
        picker.style.opacity = on ? "1" : "0.45";
        picker.title = on ? "" : "Bật Fermentation Rack để chọn món lên men.";
      }
    }
  }
  uiEl("auto-fermentation").addEventListener("change", syncFermControls);
  syncFermControls();
  for (let rank = 1; rank <= 4; rank++) createItemPicker(`crafting-recipe-${rank}`, `Chọn món chế tạo ${rank}`);
  function syncCraftingControls() {
    const enabledQueue = uiEl("auto-crafting-queue").checked;
    for (let rank = 1; rank <= 4; rank++) {
      const select = uiEl(`crafting-recipe-${rank}`);
      const amount = uiEl(`crafting-amount-${rank}`);
      select.disabled = !enabledQueue;
      amount.disabled = !enabledQueue;
      priorityRenderers.get(select)?.();
      const picker = uiEl(`crafting-recipe-${rank}-picker`);
      if (picker) {
        picker.style.opacity = enabledQueue ? "1" : "0.45";
        picker.title = enabledQueue ? "" : "Bật Tự xếp hàng chờ để chọn công thức.";
      }
    }
  }
  uiEl("auto-crafting-queue").addEventListener("change", syncCraftingControls);
  syncCraftingControls();
  for (const kind of Object.keys(COOKING_BUILDINGS)) {
    for (let rank = 1; rank <= 4; rank++) {
      createItemPicker(`${kind}-food-${rank}`, `Chọn món ${COOKING_BUILDINGS[kind]} · Ô ${rank}`);
    }
  }
  const optionDescriptions = {
    "auto-buy-axe": ["🪓", "Tự mua rìu", "Mua theo số lượng bên dưới khi hết rìu"],
    "auto-buy-pickaxe": ["⛏", "Tự mua cuốc đào đá", "Mua theo số lượng bên dưới khi hết cuốc"],
    "auto-buy-salt-rake": ["🧹", "Tự mua Salt Rake", "Mua tại Workbench theo số lượng bên dưới khi hết"],
    "auto-daily-shipment": ["📦", "Daily Shipment (Free)", "Tự dùng gói Free mỗi ngày trước khi dùng 10 gem"],
    "auto-axe-restock": ["💎", "Restock Workbench (10 gem)", "Dùng 10 gem khi hết rìu và đã hết lượt Free trong ngày"],
    "buy-seed-crop": ["🌱", "Mua hạt Crop", "Tất cả hạt đúng mùa đang bán"],
    "buy-seed-fruit": ["🍎", "Mua hạt Fruit", "Tất cả hạt đúng mùa đang bán"],
    "buy-seed-flower": ["🌸", "Mua hạt Flower", "Tất cả hạt đúng mùa đang bán"],
    "auto-harvest-flower": ["✂️", "Thu hoạch hoa", "Tự thu khi hoa trên luống đã chín"],
    "auto-plant-flower": ["🌷", "Trồng hoa", "Tự trồng hoa trên luống trống"],
    power: ["⚡", "Tự dùng Power Skills", "Chỉ kiểm tra skill đã chọn khi hết hồi"],
    "auto-map-view": ["◎", "Tự căn giữa đảo", "Áp dụng mức zoom khi vào đảo"],
    "compost-bin": ["♧", "Compost Bin", "Thu phân rồi bắt đầu lượt ủ mới"],
    "compost-turbo": ["⚡", "Turbo Composter", "Thu phân rồi bắt đầu lượt ủ mới"],
    "compost-premium": ["✦", "Premium Composter", "Thu phân rồi bắt đầu lượt ủ mới"],
    "auto-next-seed": ["↦", "Đổi hạt theo ưu tiên", "Bật: ô 1 → 4 · Tắt: chỉ dùng ô 1"],
    "auto-recover": ["🛡️", "Tự phục hồi 24/7", "Cooldown 60s khi kẹt + tự reload an toàn khi treo >3 phút"],
    "auto-continue-disaster": ["☀", "Tiếp tục sự kiện", "Xử lý thông báo thời tiết và chuyển mùa"],
    "auto-close-dialog": ["×", "Tự đóng hộp thoại", "Bấm bên ngoài hoặc nút đóng"],
    "auto-daily-reward": ["🎁", "Auto Daily Reward", "Tự mở LetterBox nhận thưởng ngày mới sau 00:00 UTC (trễ 15–60s)"],
    "auto-reward-box": ["📦", "Tự nhận hộp quà / Airdrop", "Tự mở rương Airdrop rơi trên đảo và bấm trọn luồng popup hộp thưởng"],
    "auto-love-island": ["🏝️", "Tự động Love Island", "Tự canh lịch mở đảo, chơi Boulder/Kraken + Push/Buttons, đổi server đông & mở box ngay"],
    "auto-gift-claim": ["🎀", "Tự nhận quà chờ", "Tự mở nút hộp quà trên nút Chat, bấm Open gift và đóng ngay"],
    "auto-gift-send": ["💌", "Tự gửi quà VIP mỗi ngày", "Gửi 1 quà miễn phí/ngày UTC tới đúng Farm ID mutual đã nhập"],
    "auto-solve-captcha": ["🧩", "Tự giải CAPTCHA", "Rotate, Drag Crop & Jigsaw khi đang chạy"],
    "anti-ban-jitter": ["🎲", "Humanize Jitter ±20%", "Dao động ngẫu nhiên độ trễ thao tác để tránh nhịp cố định"],
    "anti-ban-break": ["☕", "Nghỉ giải lao định kỳ", "Tạm nghỉ theo chu kỳ Chạy / Nghỉ và đếm ngược trên trạng thái"],
    "auto-reload": ["↻", "Làm mới mỗi ngày", "07:00 · Giờ Việt Nam (UTC+7)"],
    "auto-giant-fruit": ["🍊", "Big Orange / Apple / Banana", "Tự nhận thưởng & làm mới bằng Coin"],
    "pet-wake": ["🐾", "Đánh thức / vuốt pet", "Nhận +10 EXP khi pet đang ngủ (mỗi 2 giờ)"],
    "pet-feed": ["🍖", "Cho pet ăn food", "Theo yêu cầu hàng ngày của pet và món đã chọn"],
    "pet-auto-cook": ["🍳", "Tự nấu món thiếu", "Gửi sang Fire Pit / Kitchen / Deli / Smoothie Shack"],
  };
  for (const [id, [icon, title, description]] of Object.entries(optionDescriptions)) {
    const input = ui.getElementById(id), label = input.closest("label");
    label.classList.add("option-card");
    const symbol = document.createElement("span");
    symbol.className = "option-icon";
    symbol.setAttribute("aria-hidden", "true");
    symbol.append(createPanelGameIcon(id, icon));
    const copy = document.createElement("span");
    copy.className = "option-copy";
    const name = document.createElement("b"), hint = document.createElement("small");
    name.textContent = title;
    hint.textContent = description;
    copy.append(name, hint);
    label.replaceChildren(symbol, copy, input);
  }
  function syncSeedSeasonUI(kind) {
    const season = seasonalView[kind];
    const preset = seasonalPresets[kind][season];
    const group = ui.querySelector(`.seed-priority-row[data-kind="${kind}"]`);
    if (group) {
      const allowed = kind === "crop" ? seasonalCropSeeds(season) : seasonalFruitSeeds({ season: { season } });
      group.dataset.allowed = JSON.stringify(allowed);
    }
    for (let rank = 1; rank <= 4; rank++) {
      const sel = ui.getElementById(rank === 2 ? `${kind}-backup-seed` : `${kind}-priority-${rank}`);
      const fert = ui.getElementById(`${kind}-fert-${rank}`);
      if (sel) {
        sel.value = [...sel.options].some(o => o.value === preset.seeds[rank - 1]) ? preset.seeds[rank - 1] : "none";
        priorityRenderers.get(sel)?.();
      }
      if (fert) {
        fert.value = [...fert.options].some(o => o.value === preset.ferts[rank - 1]) ? preset.ferts[rank - 1] : "none";
        priorityRenderers.get(fert)?.();
      }
    }
    const bar = ui.getElementById(`${kind}-season-bar`);
    if (bar) {
      for (const b of bar.querySelectorAll("button[data-season]")) {
        b.classList.toggle("active", b.dataset.season === season);
        b.classList.toggle("live", b.dataset.season === seasonalLive[kind]);
      }
    }
  }
  for (const kind of ["crop", "fruit"]) {
    const seeds = ui.querySelector(`.seed-priority-row[data-kind="${kind}"]`);
    const block = document.createElement("div");
    block.className = "seed-block";
    const caption = document.createElement("span");
    caption.className = "block-caption";
    caption.textContent = "HẠT GIỐNG & PHÂN BÓN THEO MÙA · Ô 1 → 4";
    const bar = document.createElement("div");
    bar.id = `${kind}-season-bar`;
    bar.className = "season-preset-bar";
    for (const s of PRESET_SEASONS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.season = s;
      btn.textContent = PRESET_SEASON_LABELS[s];
      btn.addEventListener("click", () => {
        seasonalView[kind] = s;
        seasonalManualPick[kind] = true;
        syncSeedSeasonUI(kind);
      });
      bar.append(btn);
    }
    seeds.before(block);
    block.append(caption, bar, seeds, ui.getElementById(`${kind}-seed-status`));
    for (let rank = 1; rank <= 4; rank++) {
      const sel = ui.getElementById(rank === 2 ? `${kind}-backup-seed` : `${kind}-priority-${rank}`);
      const fert = ui.getElementById(`${kind}-fert-${rank}`);
      sel?.addEventListener("change", () => {
        seasonalPresets[kind][seasonalView[kind]].seeds[rank - 1] = sel.value;
        saveSettings();
      });
      fert?.addEventListener("change", () => {
        seasonalPresets[kind][seasonalView[kind]].ferts[rank - 1] = fert.value;
        saveSettings();
      });
    }
    syncSeedSeasonUI(kind);
    const fertilizerLabel = ui.getElementById(`${kind}-fertilizer`).closest("label");
    const fertilizerPicker = fertilizerLabel.nextElementSibling;
    fertilizerLabel.hidden = true;
    if (fertilizerPicker?.classList.contains("item-picker")) fertilizerPicker.hidden = true;
  }
  for (const id of ["auto-hen", "auto-pet", "auto-honey", "auto-salt", "auto-crafting", "auto-firepit", "auto-kitchen", "auto-bakery", "auto-deli", "auto-smoothie", "auto-fishmarket"]) {
    const input = ui.getElementById(id);
    const label = input?.closest("label");
    if (!label) continue;
    label.classList.add("feature-switch");
    const span = document.createElement("span");
    span.textContent = label.textContent.trim();
    label.replaceChildren(span, input);
  }
  for (const [kind, cardId, labelText] of [
    ["wood", "wood-settings", "Bật Chặt cây"],
    ["stone", "stone-settings", "Bật Đào đá"],
    ["crop", "crop-settings", "Bật Trồng & thu Hoa màu"],
    ["fruit", "fruit-settings", "Bật Trồng & thu Trái cây"],
    ["flower", "seed-buy-settings", "Bật nhóm Hoa (Thu & Trồng)"],
    ["compost", "composter-settings", "Bật Ủ phân (Composter)"],
  ]) {
    const card = ui.getElementById(cardId);
    const mirror = priorityRows.get(kind)?.input;
    if (!card || !mirror) continue;
    const label = document.createElement("label");
    label.className = "feature-switch";
    const span = document.createElement("span");
    span.textContent = labelText;
    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.id = `toggle-${kind}`;
    toggle.dataset.uiOnly = "true";
    toggle.checked = mirror.checked;
    toggle.addEventListener("change", () => {
      mirror.checked = toggle.checked;
      enabled[kind] = toggle.checked;
      renderGroupPriorities();
      saveSettings();
    });
    mirror.addEventListener("change", () => { toggle.checked = mirror.checked; });
    label.append(span, toggle);
    card.querySelector("summary").after(label);
  }
  const cardBadgeBindings = [];
  for (const [cardId, inputIds] of [
    ["crop-settings", ["toggle-crop"]],
    ["fruit-settings", ["toggle-fruit"]],
    ["seed-buy-settings", ["toggle-flower"]],
    ["wood-settings", ["toggle-wood"]],
    ["stone-settings", ["toggle-stone"]],
    ["salt-node-settings", ["auto-salt-node"]],
    ["hen-settings", ["auto-hen"]],
    ["pet-settings", ["auto-pet"]],
    ["honey-settings", ["auto-honey"]],
    ["composter-settings", ["toggle-compost"]],
    ...Object.keys(COOKING_BUILDINGS).map(kind => [`${kind}-settings`, [`auto-${kind}`]]),
    ["salt-settings", ["auto-salt"]],
    ["crafting-settings", ["auto-crafting"]],
    ["delivery-settings", ["auto-delivery"]],
    ["social-settings", ["social-help", "social-cheer"]],
    ["gift-settings", ["auto-gift-claim", "auto-gift-send"]],
    ["power-settings", ["power"]],
  ]) {
    const card = ui.getElementById(cardId);
    const summary = card?.querySelector(":scope > summary");
    const inputs = inputIds.map(id => ui.getElementById(id)).filter(Boolean);
    if (!card || !summary || !inputs.length) continue;
    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "card-pill";
    pill.title = "Bấm để bật/tắt nhanh mục này";
    pill.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      const next = !inputs.some(inp => inp.checked);
      for (const inp of inputs) {
        if (inp.checked !== next) {
          inp.checked = next;
          inp.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
      saveSettings();
    });
    summary.append(pill);
    cardBadgeBindings.push({ card, pill, inputs });
  }
  function syncCardBadges() {
    for (const { card, pill, inputs } of cardBadgeBindings) {
      const on = inputs.some(inp => inp.checked);
      pill.classList.toggle("on", on);
      pill.textContent = on ? "BẬT" : "TẮT";
      pill.setAttribute("aria-pressed", String(on));
      card.classList.toggle("card-on", on);
    }
  }
  const panelNav = ui.querySelector(".panel-nav");
  const panelCards = [...panelContent.querySelectorAll(":scope > details.panel-card")];
  for (const card of panelCards) {
    if (typeof savedSettings.groupOpen?.[card.id] === "boolean") card.open = savedSettings.groupOpen[card.id];
    if (!settingsGroups.includes(card) && card.id !== "priority-section" && card.id !== "stone-settings")
      card.addEventListener("toggle", saveSettings);
  }
  function showPanelTab(tab) {
    for (const card of panelCards) card.hidden = card.dataset.tab !== tab;
    for (const button of panelNav.querySelectorAll("button"))
      button.setAttribute("aria-pressed", String(button.dataset.tab === tab));
    panelContent.scrollTop = 0;
    fitPanelHeight();
    if (tab === "delivery" && typeof renderDeliveryOrders === "function" && renderDeliveryOrders._lastGame)
      renderDeliveryOrders(renderDeliveryOrders._lastGame, Date.now(), true);
    if (tab === "craft" && typeof syncCraftingOptions === "function" && syncCraftingOptions._lastGame)
      syncCraftingOptions(syncCraftingOptions._lastGame, true);
    if (tab === "mining" && typeof syncSaltNodeStatus === "function" && syncSaltNodeStatus._lastGame)
      syncSaltNodeStatus(syncSaltNodeStatus._lastGame, true);
    if (typeof flushSeedBadges === "function") flushSeedBadges();
  }
  function renderDeliveryNpcControls() {
    const hostEl = uiEl("delivery-npc-groups");
    if (!hostEl) return;
    hostEl.replaceChildren();
    const updateCount = () => {
      const countEl = uiEl("delivery-npc-count");
      if (countEl) countEl.textContent = `${DELIVERY_ALL_NPCS.length - deliveryDisabledNpcs.size}/${DELIVERY_ALL_NPCS.length}`;
    };
    const groups = [
      ["Vé sự kiện (Tickets)", DELIVERY_TICKET_NPCS],
      ["Coins", DELIVERY_COIN_NPCS],
      ["FLOWER (SFL)", DELIVERY_SFL_NPCS],
    ];
    for (const [title, list] of groups) {
      const wrap = document.createElement("div");
      wrap.className = "delivery-npc-group";
      const head = document.createElement("div");
      head.className = "delivery-npc-head";
      const span = document.createElement("span");
      span.textContent = title;
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      const syncBtn = () => {
        const allOn = list.every(npc => !deliveryDisabledNpcs.has(npc));
        toggleBtn.textContent = allOn ? "Tắt nhóm" : "Bật nhóm";
      };
      const grid = document.createElement("div");
      grid.className = "delivery-npc-grid";
      const boxes = [];
      for (const npc of list) {
        const label = document.createElement("label");
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = !deliveryDisabledNpcs.has(npc);
        cb.addEventListener("change", () => {
          if (cb.checked) deliveryDisabledNpcs.delete(npc);
          else deliveryDisabledNpcs.add(npc);
          syncBtn(); updateCount(); saveSettings();
          deliveryRenderSig = "";
        });
        boxes.push([npc, cb]);
        label.append(cb, document.createTextNode(npc));
        grid.append(label);
      }
      toggleBtn.addEventListener("click", () => {
        const turnOn = list.some(npc => deliveryDisabledNpcs.has(npc));
        for (const [npc, cb] of boxes) {
          cb.checked = turnOn;
          if (turnOn) deliveryDisabledNpcs.delete(npc);
          else deliveryDisabledNpcs.add(npc);
        }
        syncBtn(); updateCount(); saveSettings();
        deliveryRenderSig = "";
      });
      syncBtn();
      head.append(span, toggleBtn);
      wrap.append(head, grid);
      hostEl.append(wrap);
    }
    updateCount();
  }
  renderDeliveryNpcControls();
  for (const id of ["auto-delivery", "delivery-tickets", "delivery-coins", "delivery-sfl", "delivery-profit-only", "delivery-auto-cook", "delivery-auto-skip", "delivery-coins-per-flower", "delivery-max-ticket-cost", "delivery-allow-sfl-cost", "delivery-max-coins", "delivery-blacklist"]) {
    uiEl(id)?.addEventListener("input", () => { deliveryRenderSig = ""; nextDeliveryCheck = 0; });
    uiEl(id)?.addEventListener("change", () => { deliveryRenderSig = ""; nextDeliveryCheck = 0; });
  }
  uiEl("delivery-filter-bar")?.addEventListener("click", e => {
    const btn = e.target.closest("button[data-filter]");
    if (!btn) return;
    deliveryFilter = btn.dataset.filter || "all";
    for (const b of uiEl("delivery-filter-bar").querySelectorAll("button[data-filter]"))
      b.classList.toggle("active", b === btn);
    deliveryRenderSig = "";
    if (typeof renderDeliveryOrders === "function" && renderDeliveryOrders._lastGame)
      renderDeliveryOrders(renderDeliveryOrders._lastGame, Date.now(), true);
  });
  uiEl("delivery-price-refresh")?.addEventListener("click", () => {
    if (typeof refreshDeliveryPrices === "function") refreshDeliveryPrices(true);
  });
  const panelTabs = [
    ["farm", "🌱", "Trồng"],
    ["mining", "⛏", "Khai thác"],
    ["care", "🐾", "Chăm sóc"],
    ["cooking", "🍳", "Bếp"],
    ["craft", "🔨", "Craft"],
    ["delivery", "📦", "Đơn"],
    ["social", "🤝", "Bạn bè"],
    ["settings", "⚙", "Cài đặt"],
  ];
  for (const [tab, icon, label] of panelTabs) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.tab = tab;
    const tabIcon = document.createElement("span");
    tabIcon.className = "tab-icon";
    tabIcon.setAttribute("aria-hidden", "true");
    tabIcon.append(createPanelGameIcon(`tab-${tab}`, icon));
    const tabLabel = document.createElement("span");
    tabLabel.className = "tab-label";
    tabLabel.textContent = label;
    button.append(tabIcon, tabLabel);
    button.addEventListener("click", () => { showPanelTab(tab); saveSettings(); });
    panelNav.append(button);
  }
  function syncPanelTabDots() {
    if (!panelNav) return;
    const activeTabs = {
      farm: Boolean(enabled.crop || enabled.fruit || (enabled.flower && (uiEl("auto-plant-flower")?.checked || uiEl("auto-harvest-flower")?.checked)) || uiEl("buy-seed-crop")?.checked || uiEl("buy-seed-fruit")?.checked || uiEl("buy-seed-flower")?.checked),
      mining: Boolean(enabled.wood || enabled.stone || uiEl("auto-salt-node")?.checked || uiEl("auto-buy-axe")?.checked || uiEl("auto-buy-pickaxe")?.checked || uiEl("auto-buy-salt-rake")?.checked),
      care: Boolean(enabled.hen || enabled.pet || enabled.honey || enabled.compost),
      cooking: Boolean(enabled.firepit || enabled.kitchen || enabled.bakery || enabled.deli || enabled.smoothie || enabled.fishmarket || enabled.salt),
      craft: Boolean(enabled.crafting),
      delivery: Boolean(enabled.delivery),
      social: Boolean(uiEl("social-help")?.checked || uiEl("social-cheer")?.checked || uiEl("auto-gift-claim")?.checked || uiEl("auto-gift-send")?.checked),
      settings: Boolean(uiEl("power")?.checked || uiEl("auto-daily-reward")?.checked || uiEl("auto-reward-box")?.checked || uiEl("auto-love-island")?.checked || uiEl("auto-giant-fruit")?.checked),
    };
    for (const btn of panelNav.querySelectorAll("button[data-tab]")) {
      btn.classList.toggle("has-active", Boolean(activeTabs[btn.dataset.tab]));
    }
  }
  showPanelTab(panelTabs.some(([tab]) => tab === savedSettings.uiTab) ? savedSettings.uiTab : "farm");
  uiEl("gift-target-farm")?.addEventListener("change", () => {
    const input = uiEl("gift-target-farm");
    if (!input) return;
    const raw = input.value.trim();
    if (raw === "") {
      input.value = "";
    } else if (/^\d+$/.test(raw) && Number(raw) > 0 && Number.isSafeInteger(Number(raw))) {
      input.value = raw;
    } else {
      input.value = savedSettings.controls?.["gift-target-farm"] ?? "";
    }
  });
  syncPanelTabDots();
  syncCardBadges();
  uiInitComplete = true;
  if (typeof renderPowerSkills === "function") renderPowerSkills([], null, true);
  function syncPetFoodSummary() {
    const boxes = [...ui.querySelectorAll("[data-pet-food]")];
    const checkedCount = boxes.filter(b => b.checked).length;
    const summary = uiEl("pet-food-summary");
    if (summary) summary.textContent = `Món được phép cho ăn (${checkedCount}/${boxes.length})`;
  }
  for (const img of ui.querySelectorAll(".pet-food-icon")) img.addEventListener("error", () => img.remove());
  syncPetFoodSummary();
  uiEl("pet-food-picker")?.addEventListener("change", syncPetFoodSummary);
  function filterPetFoods() {
    const query = (uiEl("pet-food-search")?.value || "").trim().toLowerCase();
    for (const label of ui.querySelectorAll(".pet-food-list label")) {
      label.hidden = Boolean(query && !label.dataset.search?.includes(query));
    }
  }
  uiEl("pet-food-search")?.addEventListener("input", filterPetFoods);
  uiEl("pet-food-all")?.addEventListener("click", () => {
    for (const label of ui.querySelectorAll(".pet-food-list label")) {
      if (!label.hidden) { const box = label.querySelector("input"); if (box) box.checked = true; }
    }
    syncPetFoodSummary();
    saveSettings();
  });
  uiEl("pet-food-none")?.addEventListener("click", () => {
    for (const label of ui.querySelectorAll(".pet-food-list label")) {
      if (!label.hidden) { const box = label.querySelector("input"); if (box) box.checked = false; }
    }
    syncPetFoodSummary();
    saveSettings();
  });
  for (const btn of ui.querySelectorAll("[data-pet-diff]")) {
    btn.addEventListener("click", () => {
      const diff = btn.dataset.petDiff;
      const boxes = [...ui.querySelectorAll(`.pet-food-list label[data-diff="${diff}"] input`)];
      const target = !boxes.length || boxes.some(b => !b.checked);
      for (const box of boxes) box.checked = target;
      syncPetFoodSummary();
      saveSettings();
    });
  }
  function copyTextToClipboard(text) {
    if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
    return new Promise((resolve, reject) => {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.cssText = "position:fixed;opacity:0;pointer-events:none";
        document.body.append(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        resolve();
      } catch (err) { reject(err); }
    });
  }
  {
    const cfgStatus = uiEl("cfg-backup-status");
    const pasteWrap = uiEl("cfg-paste-wrap");
    const jsonBox = uiEl("cfg-json-box");
    const fileInput = uiEl("cfg-import-file");
    const resetBtn = uiEl("cfg-reset");
    const setCfgStatus = (msg, isErr = false) => {
      if (!cfgStatus) return;
      cfgStatus.textContent = msg;
      cfgStatus.style.color = isErr ? "#f8b4b4" : "#b5e09b";
    };
    const applyImportedSettings = raw => {
      try {
        const parsed = parseSettingsBackup(raw);
        localStorage.setItem(settingsKey, JSON.stringify(parsed));
        setCfgStatus("Đã khôi phục cấu hình — đang tải lại trang…");
        window.setTimeout(() => location.reload(), 400);
      } catch (err) {
        setCfgStatus(err?.message || "Không thể nhập cấu hình.", true);
      }
    };
    uiEl("cfg-copy")?.addEventListener("click", () => {
      saveSettings();
      copyTextToClipboard(JSON.stringify(savedSettings, null, 2))
        .then(() => setCfgStatus("Đã copy toàn bộ cấu hình JSON vào bộ nhớ tạm."))
        .catch(() => setCfgStatus("Trình duyệt chặn copy — hãy dùng nút Tải file .json.", true));
    });
    uiEl("cfg-download")?.addEventListener("click", () => {
      saveSettings();
      try {
        const blob = new Blob([JSON.stringify(savedSettings, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        const d = new Date();
        const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        a.href = url;
        a.download = `sfl-auto-farmer-config-${stamp}.json`;
        document.body.append(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setCfgStatus("Đã tải xuống file cấu hình .json.");
      } catch { setCfgStatus("Không tạo được file tải xuống.", true); }
    });
    uiEl("cfg-paste-toggle")?.addEventListener("click", () => {
      if (!pasteWrap) return;
      pasteWrap.hidden = !pasteWrap.hidden;
      if (!pasteWrap.hidden && jsonBox) { jsonBox.value = ""; jsonBox.focus(); }
    });
    uiEl("cfg-paste-cancel")?.addEventListener("click", () => {
      if (pasteWrap) pasteWrap.hidden = true;
    });
    uiEl("cfg-paste-apply")?.addEventListener("click", () => {
      applyImportedSettings(jsonBox?.value || "");
    });
    uiEl("cfg-upload-btn")?.addEventListener("click", () => {
      if (fileInput) { fileInput.value = ""; fileInput.click(); }
    });
    fileInput?.addEventListener("change", () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      if (typeof file.text === "function") {
        file.text().then(applyImportedSettings).catch(() => setCfgStatus("Không đọc được file đã chọn.", true));
      } else {
        const reader = new FileReader();
        reader.onload = () => applyImportedSettings(String(reader.result || ""));
        reader.onerror = () => setCfgStatus("Không đọc được file đã chọn.", true);
        reader.readAsText(file);
      }
    });
    let resetTimer = null;
    resetBtn?.addEventListener("click", () => {
      if (!resetBtn.classList.contains("confirming")) {
        resetBtn.classList.add("confirming");
        resetBtn.textContent = "⚠ Bấm lại trong 5s để xác nhận Reset";
        resetTimer = window.setTimeout(() => {
          resetBtn.classList.remove("confirming");
          resetBtn.textContent = "↺ Reset cấu hình mặc định";
        }, 5000);
        return;
      }
      window.clearTimeout(resetTimer);
      rememberRunning(false);
      try {
        localStorage.removeItem(settingsKey);
        localStorage.removeItem("sfl-auto-farmer-panel-position");
      } catch {}
      setCfgStatus("Đã xóa cấu hình — đang tải lại trang về mặc định…");
      window.setTimeout(() => location.reload(), 400);
    });
  }

  let fruitSeedSignature = null;
  let flowerSeasonSignature = null;
  function syncFlowerSeason(game) {
    const season = game.season?.season, seeds = seasonalFlowerSeeds(season);
    const signature = seeds.join("|");
    if (signature === flowerSeasonSignature) return;
    flowerSeasonSignature = signature;
    const select = ui.getElementById("flower-seed");
    const previous = select.value && select.value !== "none" ? select.value : savedSettings.controls?.["flower-seed"] || "Sunpetal Seed";
    select.replaceChildren(new Option(seeds.length ? "Chọn hạt đúng mùa" : "Đang đọc mùa…", "none"),
      ...seeds.map(seed => new Option(seed, seed)));
    select.disabled = !seeds.length;
    select.value = seeds.includes(previous) ? previous : "none";
    syncFlowerManualControls();
    priorityRenderers.get(select)?.();
    ui.getElementById("flower-season").textContent = seeds.length
      ? `Mùa ${{ spring: "Xuân", summer: "Hè", autumn: "Thu", winter: "Đông" }[season]} · ${seeds.length} loại hạt hoa`
      : "Chưa đọc được mùa — tạm chờ trồng hoa.";
    if (seeds.length && select.value === "none")
      ui.getElementById("flower-plant-status").textContent = "Hãy chọn hạt hoa phù hợp mùa hiện tại; giữ nguyên nguyên liệu lai đã chọn.";
  }
  function syncFruitSeason(game) {
    const season = game.season?.season;
    const seeds = seasonalFruitSeeds(game);
    const signature = `${season}|${seeds.join("|")}`;
    if (signature === fruitSeedSignature) return;
    fruitSeedSignature = signature;
    if (PRESET_SEASONS.includes(season)) {
      seasonalLive.fruit = season;
      if (!seasonalManualPick.fruit) seasonalView.fruit = season;
      syncSeedSeasonUI("fruit");
    }
    const group = ui.querySelector('.seed-priority-row[data-kind="fruit"]');
    if (seasonalView.fruit === season) {
      group.dataset.allowed = JSON.stringify(seeds);
      for (const select of group.querySelectorAll("select:not(.slot-fert-select)")) priorityRenderers.get(select)?.();
    }
  }
  let cropSeason = null, cropIconBase = "", cropSeedSignature = "";
  function syncCropSeason(game) {
    syncSeedInventory(game);
    syncFruitSeason(game);
    syncFlowerSeason(game);
    const season = game.season?.season;
    const seeds = seasonalCropSeeds(season, game);
    const signature = seeds.join("|");
    // Asset URLs stay fixed during this page session. Avoid querying every
    // image on every farming tick once the season and icon base are known.
    if (season === cropSeason && cropIconBase && signature === cropSeedSignature) return;
    const image = [...document.querySelectorAll("img")].find(img => /\/crops\/[^/]+\/(?:seed|seedling|halfway|almost|ready|crop)\.png(?:\?|$)/.test(img.src));
    const base = image?.src.match(/^(.*?)\/crops\//)?.[1]?.replace(/\/volcano$/, "");
    const iconBase = base ? `${base}/crops` : (cropIconBase || "https://sunflower-land.com/game-assets/crops");
    if (season === cropSeason && iconBase === cropIconBase && signature === cropSeedSignature) return;
    cropSeason = season;
    cropSeedSignature = signature;
    cropIconBase = iconBase;
    const priorityGroup = ui.querySelector('.seed-priority-row[data-kind="crop"]');
    priorityGroup.dataset.iconBase = iconBase;
    if (PRESET_SEASONS.includes(season)) {
      seasonalLive.crop = season;
      if (!seasonalManualPick.crop) seasonalView.crop = season;
      syncSeedSeasonUI("crop");
    }
    if (seasonalView.crop === season) priorityGroup.dataset.allowed = JSON.stringify(seeds);
    for (const id of ["flower-seed", "flower-crossbreed"]) priorityRenderers.get(ui.getElementById(id))?.();
    for (const select of priorityGroup.querySelectorAll("select:not(.slot-fert-select)")) priorityRenderers.get(select)?.();
    const previous = cropSeedSelect.value || savedSettings.controls?.["crop-seed"];
    cropSeedSelect.replaceChildren(...seeds.map(seed => {
      const option = document.createElement("option");
      option.value = option.textContent = seed;
      return option;
    }));
    cropSeedSelect.disabled = !seeds.length;
    cropSeedSelect.value = seeds.includes(previous) ? previous
      : seeds.find(seed => Number(game.inventory[seed] ?? 0) >= 1) || seeds[0] || "";
    uiEl("crop-season").textContent = seeds.length
      ? `Mùa ${{ spring: "Xuân", summer: "Hè", autumn: "Thu", winter: "Đông" }[season]} · ${seeds.length} loại hạt`
      : "Chưa đọc được mùa — tạm chờ trồng crop.";
    if (seeds.length) saveSettings();
  }
  window.setInterval(() => {
    if (running || document.hidden || isMinimized) return;
    try {
      const context = gameContext(fibers(reactRoot()));
      const snapshot = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
      if (snapshot?.context?.state?.inventory) {
        syncCropSeason(snapshot.context.state);
        syncCraftingOptions(snapshot.context.state);
        renderPowerSkills(Object.keys(snapshot.context.state.bumpkin?.skills || {}), snapshot.context.state);
      }
    } catch {}
  }, 10000);

  const dragHandle = uiEl("drag-handle");
  const positionKey = "sfl-auto-farmer-panel-position";
  let drag = null;
  function fitPanelHeight() {
    const viewportHeight = window.visualViewport?.height || innerHeight;
    const top = Math.max(0, Math.min(host.getBoundingClientRect().top, Math.max(0, viewportHeight - 160)));
    host.style.top = `${top}px`;
    host.style.setProperty("--panel-top", `${top}px`);
    ui.querySelector("section").style.maxHeight = `${Math.max(0, viewportHeight - top - 12)}px`;
  }
  function movePanel(x, y) {
    const rect = host.getBoundingClientRect();
    host.style.right = "auto";
    host.style.left = `${Math.max(0, Math.min(x, innerWidth - rect.width))}px`;
    host.style.top = `${Math.max(0, Math.min(y, innerHeight - rect.height))}px`;
    fitPanelHeight();
  }
  function savePanelPosition() {
    const { left: x, top: y } = host.getBoundingClientRect();
    try { localStorage.setItem(positionKey, JSON.stringify({ x, y })); } catch {}
  }
  try {
    const position = JSON.parse(localStorage.getItem(positionKey));
    if (Number.isFinite(position?.x) && Number.isFinite(position?.y))
      movePanel(position.x, position.y);
  } catch {}
  const UI_RECOVERY_KEY = "sfl-auto-farmer-ui-restored-v1.9.7";
  function recoverPanel(reset = false) {
    mountPanel();
    // Keep the shadow UI above the game, including after page/fullscreen changes.
    for (const [name, value] of Object.entries({
      display: "block", visibility: "visible", opacity: "1", "z-index": "2147483647",
      position: "fixed"
    })) {
      if (host.style.getPropertyValue(name) !== value || host.style.getPropertyPriority(name) !== "important")
        host.style.setProperty(name, value, "important");
    }
    if (reset) {
      isMinimized = false;
      renderMinimized();
      host.style.left = "12px";
      host.style.right = "auto";
      host.style.top = "70px";
      fitPanelHeight();
      savePanelPosition();
      saveSettings();
      return;
    }
    const rect = host.getBoundingClientRect();
    if (rect.width < 100 || rect.height < 20 || rect.right < 30 || rect.bottom < 20 ||
        rect.left > innerWidth - 30 || rect.top > innerHeight - 20) {
      host.style.left = "12px";
      host.style.right = "auto";
      host.style.top = "70px";
      savePanelPosition();
    }
    fitPanelHeight();
  }
  window.visualViewport?.addEventListener("resize", fitPanelHeight);
  // On the first run of this UI repair version, open the panel and reset its
  // saved position once so a previously hidden panel becomes visible again.
  try {
    if (localStorage.getItem(UI_RECOVERY_KEY) !== "1") {
      recoverPanel(true);
      localStorage.setItem(UI_RECOVERY_KEY, "1");
    } else recoverPanel();
  } catch { recoverPanel(); }
  window.setInterval(() => { if (!document.hidden) recoverPanel(); }, 5000);
  document.addEventListener("fullscreenchange", () => recoverPanel());
  window.addEventListener("keydown", event => {
    if (event.ctrlKey && event.altKey && event.key.toLowerCase() === "f") {
      event.preventDefault();
      recoverPanel(true);
      console.info("[AutoBot] Đã khôi phục giao diện Auto Farmer.");
    }
  }, true);
  dragHandle.addEventListener("pointerdown", event => {
    if (event.target.closest("button")) return;
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = host.getBoundingClientRect();
    drag = { id: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top };
    dragHandle.setPointerCapture(event.pointerId);
    dragHandle.classList.add("dragging");
  });
  dragHandle.addEventListener("pointermove", event => {
    if (!drag || event.pointerId !== drag.id) return;
    event.preventDefault();
    event.stopPropagation();
    movePanel(event.clientX - drag.dx, event.clientY - drag.dy);
  });
  function endPanelDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    drag = null;
    dragHandle.classList.remove("dragging");
    if (dragHandle.hasPointerCapture(event.pointerId))
      dragHandle.releasePointerCapture(event.pointerId);
    savePanelPosition();
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    dragHandle.addEventListener(type, endPanelDrag);
  window.addEventListener("resize", () => {
    const rect = host.getBoundingClientRect();
    movePanel(rect.left, rect.top);
    savePanelPosition();
  });

  const status = uiEl("status");
  const statusHead = uiEl("status-head");
  const statusLogPanel = uiEl("status-log-panel");
  const statusLogMeta = uiEl("status-log-meta");
  const statusLogCount = uiEl("status-log-count");
  const statusLogList = uiEl("status-log-list");
  const statusLogEntries = [];
  function renderStatusLog() {
    const open = statusLogPanel && !statusLogPanel.hidden;
    if (statusLogMeta) statusLogMeta.textContent = open ? "Thu gọn ▴" : `Lịch sử (${statusLogEntries.length}) ▾`;
    if (statusLogCount) statusLogCount.textContent = `${statusLogEntries.length} dòng gần nhất`;
    if (!statusLogList || !open) return;
    statusLogList.replaceChildren(...statusLogEntries.map(item => {
      const row = document.createElement("div");
      row.className = "status-log-row";
      const time = document.createElement("span");
      time.className = "status-log-time";
      time.textContent = `[${item.time}]`;
      const msg = document.createElement("span");
      msg.textContent = item.text;
      row.append(time, msg);
      return row;
    }));
  }
  function toggleStatusLog() {
    if (!statusLogPanel) return;
    statusLogPanel.hidden = !statusLogPanel.hidden;
    statusHead?.setAttribute("aria-expanded", String(!statusLogPanel.hidden));
    renderStatusLog();
  }
  pushStatusLog(statusLogEntries, status.textContent);
  renderStatusLog();
  if (typeof MutationObserver === "function") {
    new MutationObserver(() => {
      if (pushStatusLog(statusLogEntries, status.textContent)) renderStatusLog();
    }).observe(status, { childList: true, characterData: true, subtree: true });
  }
  statusHead?.addEventListener("click", toggleStatusLog);
  statusHead?.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggleStatusLog(); }
  });
  status.addEventListener("click", toggleStatusLog);
  uiEl("status-log-copy")?.addEventListener("click", () => {
    const btn = uiEl("status-log-copy");
    const dump = statusLogEntries.map(e => `[${e.time}] ${e.text}`).join("\n");
    copyTextToClipboard(dump || status.textContent).then(() => {
      if (!btn) return;
      btn.textContent = "✓ Đã copy";
      window.setTimeout(() => { btn.textContent = "📋 Copy"; }, 1200);
    }).catch(() => {});
  });
  uiEl("status-log-clear")?.addEventListener("click", () => {
    statusLogEntries.length = 0;
    pushStatusLog(statusLogEntries, status.textContent);
    renderStatusLog();
  });
  function miningSpeed(kind = "wood") {
    const prefix = kind === "stone" ? "stone" : "mining";
    const read = (id, fallback, min, max) => {
      const value = Number(ui.querySelector(id).value);
      return Number.isFinite(value) && value > 0 ?
        Math.min(max, Math.max(min, Math.floor(value))) : fallback;
    };
    return {
      clicks: read(`#${prefix}-clicks`, 3, 1, 30),
      interval: read(`#${prefix}-interval`, 300, 10, 60000),
    };
  }
  function showMiningSpeed() {
    for (const kind of ["wood", "stone"]) {
      const { clicks, interval } = miningSpeed(kind);
      const rateEl = ui.querySelector(kind === "stone" ? "#stone-rate" : "#mining-rate");
      if (rateEl) rateEl.textContent = `${clicks} click / ${interval} ms · tối đa ~${Math.round(clicks * 1000 / interval)} click/s`;
    }
  }
  function actionInterval(candidate, applyJitter = true) {
    const id = candidate.action === "bón phân crop" || candidate.action === "bón phân fruit"
      ? "#fertilizer-interval"
      : ["crop", "fruit"].includes(candidate.kind)
        ? candidate.action === "thu hoạch" ? "#harvest-interval"
          : candidate.action === "trồng" ? "#grow-interval" : null
        : null;
    if (!id) {
      const jitterOn = applyJitter && typeof uiEl === "function" && Boolean(uiEl("anti-ban-jitter")?.checked);
      return jitterOn && typeof humanizeDelay === "function" ? humanizeDelay(MIN_DELAY, true, 100) : MIN_DELAY;
    }
    const value = Number(ui.querySelector(id).value);
    const base = Number.isFinite(value) && value > 0
      ? Math.min(60000, Math.max(100, Math.floor(value))) : id === "#fertilizer-interval" ? 300 : 1500;
    const jitterOn = applyJitter && typeof uiEl === "function" && Boolean(uiEl("anti-ban-jitter")?.checked);
    return jitterOn && typeof humanizeDelay === "function" ? humanizeDelay(base, true, 100) : base;
  }
  function henInterval() {
    const value = Number(uiEl("hen-interval").value);
    return Number.isFinite(value) && value > 0 ? Math.min(60000, Math.max(100, Math.floor(value))) : 100;
  }
  uiEl("hen-interval").addEventListener("change", () => {
    uiEl("hen-interval").value = henInterval();
    saveSettings();
  });
  for (const id of ["#fertilizer-interval", "#grow-interval", "#harvest-interval"]) {
    ui.querySelector(id).addEventListener("change", () => {
      const candidate = id === "#fertilizer-interval"
        ? { action: "bón phân crop" } : id === "#grow-interval"
          ? { kind: "crop", action: "trồng" }
          : { kind: "crop", action: "thu hoạch" };
      ui.querySelector(id).value = actionInterval(candidate, false);
      if (running && !power && !saving) {
        clearTimeout(timer);
        timer = window.setTimeout(tick, 0);
      }
    });
  }
  for (const id of ["#mining-clicks", "#mining-interval", "#stone-clicks", "#stone-interval"]) {
    ui.querySelector(id).addEventListener("input", showMiningSpeed);
    ui.querySelector(id).addEventListener("change", () => {
      const prefix = id.startsWith("#stone") ? "stone" : "mining";
      const speed = miningSpeed(prefix === "stone" ? "stone" : "wood");
      uiEl(`${prefix}-clicks`).value = speed.clicks;
      uiEl(`${prefix}-interval`).value = speed.interval;
      showMiningSpeed();
    });
  }
  showMiningSpeed();
  ui.querySelectorAll("input[data-kind]").forEach(input => {
    input.addEventListener("change", () => { enabled[input.dataset.kind] = input.checked; });
  });
  for (const id of ["auto-plant-flower", "auto-harvest-flower", "buy-seed-flower"]) {
    ui.getElementById(id).addEventListener("change", event => {
      if (!event.target.checked) return;
      ui.getElementById("auto-flower").checked = enabled.flower = true;
      renderGroupPriorities();
    });
  }
  uiEl("power").addEventListener("change", () => {
    nextPowerCheck = 0;
    if (power) stop("Đã đổi tùy chọn Power Skills; hãy đóng bảng skill rồi bấm Bật lại.");
  });

  let reloadTimer = 0, reloadAt = 0, reloading = false;
  function hasActiveBlockingTask() {
    return Boolean(
      (typeof socialTask !== "undefined" && socialTask) ||
      (typeof flowerPlantTask !== "undefined" && flowerPlantTask) ||
      (typeof cookingTask !== "undefined" && cookingTask) ||
      (typeof henTask !== "undefined" && henTask) ||
      (typeof petTask !== "undefined" && petTask) ||
      (typeof saltTask !== "undefined" && saltTask) ||
      (typeof saltNodeTask !== "undefined" && saltNodeTask) ||
      (typeof craftingTask !== "undefined" && craftingTask) ||
      (typeof deliveryTask !== "undefined" && deliveryTask) ||
      (typeof axeRestockTask !== "undefined" && axeRestockTask) ||
      (typeof seedBuyTask !== "undefined" && seedBuyTask) ||
      (typeof giantFruitTask !== "undefined" && giantFruitTask) ||
      (typeof dailyRewardTask !== "undefined" && dailyRewardTask) ||
      (typeof giftTask !== "undefined" && giftTask) ||
      (typeof rewardBoxTask !== "undefined" && rewardBoxTask) ||
      (typeof loveIslandTask !== "undefined" && loveIslandTask) ||
      (typeof compostTask !== "undefined" && compostTask) ||
      (typeof honeyTask !== "undefined" && honeyTask) ||
      (typeof power !== "undefined" && power) ||
      (typeof saving !== "undefined" && saving) ||
      (typeof pending !== "undefined" && pending) ||
      (typeof woodRow !== "undefined" && woodRow) ||
      (typeof preparedTarget !== "undefined" && preparedTarget) ||
      (typeof itemSelection !== "undefined" && itemSelection)
    );
  }
  function checkAutoReload() {
    if (hasActiveBlockingTask()) return;
    if (reloading || !uiEl("auto-reload").checked ||
      !reloadAt || Date.now() < reloadAt) return;
    reloading = true;
    stop("Đã đến 07:00 (UTC+7); đang tự làm mới trang.", true);
    window.location.reload();
  }
  function scheduleAutoReload() {
    window.clearTimeout(reloadTimer);
    reloadAt = 0;
    if (!uiEl("auto-reload").checked) return;
    const now = Date.now();
    reloadAt = (Math.floor(now / RELOAD_DAY) + 1) * RELOAD_DAY;
    reloadTimer = window.setTimeout(function waitForReload() {
      checkAutoReload();
      if (!reloading && reloadAt && uiEl("auto-reload").checked)
        reloadTimer = window.setTimeout(waitForReload, Math.min(60000, Math.max(1, reloadAt - Date.now())));
    }, Math.min(60000, reloadAt - now));
  }
  uiEl("auto-reload").addEventListener("change", scheduleAutoReload);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkAutoReload();
  });
  window.addEventListener("pageshow", checkAutoReload);
  scheduleAutoReload();

  function visible(el) {
    if (!(el instanceof Element) || !el.isConnected) return false;
    const r = el.getBoundingClientRect(), css = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && css.display !== "none" &&
      css.visibility === "visible" && Number(css.opacity) > 0;
  }

  function suspendDialogClosing() {
    const input = uiEl("auto-close-dialog");
    if (autoCloseBeforePower === null) autoCloseBeforePower = input.checked;
    input.checked = false;
    input.disabled = true;
    input.title = "Tạm ngưng trong khi kiểm tra Power Skills";
  }
  function restoreDialogClosing() {
    if (autoCloseBeforePower === null) return;
    const input = uiEl("auto-close-dialog");
    input.checked = autoCloseBeforePower;
    input.disabled = false;
    input.title = "";
    autoCloseBeforePower = null;
  }
  let _keepAliveCtx = null, _keepAliveUnlock = null;
  function startKeepAlive() {
    if (!_keepAliveUnlock && navigator.locks?.request) {
      navigator.locks.request("sfl-auto-farmer-keepalive", { mode: "exclusive" },
        () => new Promise(resolve => { _keepAliveUnlock = resolve; })).catch(() => {});
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!_keepAliveCtx) {
        _keepAliveCtx = new AC();
        const osc = _keepAliveCtx.createOscillator();
        const gain = _keepAliveCtx.createGain();
        gain.gain.value = 0;
        osc.connect(gain);
        gain.connect(_keepAliveCtx.destination);
        osc.start();
      }
      if (_keepAliveCtx.state === "suspended") _keepAliveCtx.resume().catch(() => {});
    } catch {}
  }
  function stopKeepAlive() {
    if (_keepAliveUnlock) { _keepAliveUnlock(); _keepAliveUnlock = null; }
    if (_keepAliveCtx) { _keepAliveCtx.close().catch(() => {}); _keepAliveCtx = null; }
  }
  function playAlertBeep() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const ctx = new AC();
      const now = ctx.currentTime;
      for (const offset of [0, 0.22, 0.44]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.18, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.17);
      }
      window.setTimeout(() => ctx.close().catch(() => {}), 900);
      return true;
    } catch { return false; }
  }

  function stop(reason, preserveResume = false) {
    petTask = null;
    petWakePending = null;
    nextPetWakeCheck = 0;
    petCookRequest = null;
    deliveryCookRequest = null;
    deliverySaltRequest = null;
    cookingTask = null;
    flowerPlantTask = null;
    socialTask = null;
    axeRestockTask = null;
    seedBuyTask = null;
    henTask = null;
    if (typeof tickHen === "function") tickHen._cooldownUntil = 0;
    if (typeof nextHenCheck !== "undefined") nextHenCheck = 0;
    saltTask = null;
    craftingTask = null;
    deliveryTask = null;
    if (typeof deliveryManualPoll !== "undefined" && deliveryManualPoll) { clearTimeout(deliveryManualPoll); deliveryManualPoll = null; }
    saltNodeTask = null;
    giantFruitTask = null;
    if (typeof dailyRewardTask !== "undefined") dailyRewardTask = null;
    if (typeof dailyRewardScheduler !== "undefined") dailyRewardScheduler.nextCheck = 0;
    if (typeof giftTask !== "undefined") giftTask = null;
    if (typeof giftClaimNextCheck !== "undefined") giftClaimNextCheck = 0;
    if (typeof giftClaimFailCount !== "undefined") giftClaimFailCount = 0;
    if (typeof giftSendScheduler !== "undefined") giftSendScheduler.nextCheck = 0;
    if (typeof rewardBoxTask !== "undefined") rewardBoxTask = null;
    if (typeof rewardBoxNextCheck !== "undefined") rewardBoxNextCheck = 0;
    if (typeof rewardBoxFailCount !== "undefined") rewardBoxFailCount = 0;
    if (typeof rewardBoxSkippedIds !== "undefined") rewardBoxSkippedIds.clear();
    if (typeof releaseLoveIslandKeys === "function") releaseLoveIslandKeys();
    if (typeof loveIslandTask !== "undefined") loveIslandTask = null;
    if (typeof loveIslandNextCheck !== "undefined") loveIslandNextCheck = 0;
    if (typeof loveIslandBoxActionAt !== "undefined") loveIslandBoxActionAt = 0;
    if (typeof tick === "function") tick._errCount = 0;
    honeyTask = null;
    compostTask = null;
    stopKeepAlive();
    restoreDialogClosing();
    if (!preserveResume) {
      rememberRunning(false);
    }
    autoStartPending = false;
    clearTimeout(autoStartTimer);
    running = false;
    woodRow = null;
    lastWoodChopAt = null;
    activeKind = null;
    activeKindEmptySince = null;
    itemSelection = null;
    preparedTarget = null;
    idleScans = 0;
    dialogWaitAt = null;
    nextCaptchaAttemptAt = 0;
    lastCaptchaSolvedAt = 0;
    captchaConsecutiveFails = 0;
    sessionBreak = { runStartedAt: 0, breakUntil: 0 };
    if (typeof saltDeferUntil !== "undefined") saltDeferUntil.clear();
    if (typeof failures !== "undefined") failures.clear();
    clearTimeout(timer);
    pending = null;
    power = null;
    saving = null;
    log(reason, "warn");
  }

  function danger(allowedDialog = null) {
    if (!navigator.onLine) return "Mất kết nối mạng.";
    if (String(location.href || "").replace(/#\/?$/, "") !== String(initialURL || "").replace(/#\/?$/, "")) return "Game đã chuyển trang.";
    const snap = errorDialogSnapshot();
    if (snap.hasCaptchaEl) return DIALOG_WAIT;
    if (!snap.allDialogs.length) return "";
    const allowed = allowedDialog || (power ? powerDialog() : null);
    if (snap.allDialogs.some(el => el !== allowed)) return DIALOG_WAIT;
    return "";
  }

  function dispatchClickEvents(types, point, dialog = null, guard = null, onClick = null) {
    for (const type of types) {
      if (guard && guard() === false) return false;
      if (!point.hit.isConnected || (dialog && !visible(dialog)) ||
        document.elementFromPoint(point.x, point.y) !== point.hit) return false;
      if (type === "click" && onClick && onClick() === false) return false;
      const options = {
        bubbles: true, cancelable: true, composed: true, view: typeof unsafeWindow !== "undefined" ? unsafeWindow : window,
        clientX: point.x, clientY: point.y, button: 0,
        buttons: type.endsWith("down") ? 1 : 0,
      };
      point.hit.dispatchEvent(type.startsWith("pointer")
        ? new PointerEvent(type, { ...options, pointerId: 1, pointerType: "mouse", isPrimary: true })
        : new MouseEvent(type, options));
    }
    _snapTick = -1;
    return true;
  }

  function simClick(point, dialog = null, guard = null, onClick = null) {
    return dispatchClickEvents(["mousedown", "mouseup", "click"], point, dialog, guard, onClick);
  }

  function simPointerClick(point, dialog = null, guard = null) {
    return dispatchClickEvents(["pointerdown", "mousedown", "pointerup", "mouseup", "click"], point, dialog, guard);
  }

  const continuedDisasters = new WeakMap();
  function tryContinueDisaster(snapshot = errorDialogSnapshot()) {
    if ((!running && !autoStartPending) || power || !uiEl("auto-continue-disaster").checked) return false;
    if (snapshot.blocked || snapshot.dialogs.length !== 1) return false;
    const dialog = snapshot.dialogs[0];
    // Only acknowledge known weather/event notices, not other Continue flows.
    // Adjacent React elements can produce "TsunamiYou protected..." in textContent.
    const compact = (dialog.textContent || "").toLowerCase().replace(/[^a-z]/g, "");
    // Protection and damage variants have different body text, but the same title.
    // Documented events: https://docs.sunflower-land.com/game-guides/seasons-and-weather
    const eventName = ["Tsunami", "Tornado", "Great Freeze", "Insect Plague",
      "Sunshower", "Bountiful Harvest", "Fish Frenzy", "Full Moon", "Double Delivery"]
      .find(name => compact.includes(`specialevent${name.toLowerCase().replace(/\s/g, "")}`));
    const season = ["Spring", "Summer", "Autumn", "Winter"].find(name =>
      compact.includes(`${name.toLowerCase()}hasbegun`) && compact.includes(`enter${name.toLowerCase()}`));
    if (!eventName && !season) return false;
    const action = season ? `Enter ${season}` : "Continue";
    const stage = season || eventName;
    const previousAttempt = continuedDisasters.get(dialog);
    const attempt = previousAttempt?.stage === stage ? previousAttempt : null;
    if (attempt && Date.now() - attempt.at < 2000) return true;
    // Give Continue time to complete, then dismiss a lingering weather notice.
    if (attempt && !season && tryCloseDialog(false, snapshot)) return true;
    if (attempt?.count >= 3) {
      status.textContent = `Chưa đóng được thông báo sau 3 lần; hãy bấm ${action} thủ công.`;
      return true;
    }
    const button = powerButton(dialog, action);
    if (!button) {
      status.textContent = `Đã nhận diện sự kiện; đang chờ nút ${action}.`;
      return true;
    }
    const point = hitPoint(button);
    if (!point) {
      status.textContent = `Nút ${action} đang bị che; chờ nút có thể bấm.`;
      return true;
    }
    continuedDisasters.set(dialog, { stage, at: Date.now(), count: (attempt?.count || 0) + 1 });
    simClick(point, dialog, () => running || autoStartPending);
    log(`Đã bấm ${action} ở thông báo ${stage}; chờ game tiếp tục.`);
    return true;
  }

  let connectionRetryAt = 0;
  let connectionRetryCount = 0;
  let _tickId = 0, _snapTick = -1, _snapVal = null;
  function errorDialogSnapshot() {
    if (_tickId && _snapTick === _tickId) return _snapVal;
    const allDialogs = [...new Set(document.querySelectorAll('[role="dialog"],[aria-modal="true"],.modal.show'))].filter(visible);
    const hasCaptchaEl = [...document.querySelectorAll(CAPTCHA_SELECTOR)].some(visible);
    const snap = {
      hasCaptchaEl,
      allDialogs,
      blocked: hasCaptchaEl ||
        allDialogs.some(el => /captcha|quick check|complete this challenge|verify you are human|xác minh.*con người|drag the crop into the empty slot|rotate the item until it is upright/i.test(el.textContent || "")),
      dialogs: allDialogs.filter(el => !allDialogs.some(other => other !== el && el.contains(other))),
    };
    if (_tickId) { _snapTick = _tickId; _snapVal = snap; }
    return snap;
  }
const CAPTCHA_SOLVER_CONFIG = {
    rotate: {
      stepDeg: 45,       // Verified from RotateCollectibleGame.tsx: STEPS = 8 (360 / 8)
      clickDelayMs: 260, // uncalibrated: > 200ms CSS transition-transform duration-200
      maxRotateClicks: 10,
      // Optional: endpoint nhận { imageBase64 } -> trả { stepsRight: 0 | 1 | 2 | 3 }
      visionApiUrl: null,
    },
    dragCrop: {
      // Verified from PuzzleDragGame.tsx: 300x150 canvas, PIECE_SIZE=36, TOLERANCE=12, silhouette=#3e2731
      canvasWidth: 300,
      canvasHeight: 150,
      pieceSize: 36,
      pieceStartX: 15,
      slotRgb: [62, 39, 49], // #3e2731
      slotColorTol: 24,      // uncalibrated: L1 RGB tolerance for #3e2731
      minSlotPixels: 25,     // uncalibrated
      bgDiffThreshold: 45,   // uncalibrated: L1 RGB distance from grass background
      minCropPixels: 25,     // uncalibrated
      dragSteps: 20,         // uncalibrated
      stepDelayMs: 16,       // uncalibrated
      releaseDelayMs: 24,    // uncalibrated: wait 1-2 frames before pointerup
    },
    chest: {
      clickDelayMs: 250,     // uncalibrated
    },
    // Verified from Captcha.tsx: 400ms snap (PuzzleDragGame) + 1800ms FEEDBACK_MS
    feedbackWaitMs: 2400,
    cooldownMs: 3000,
    maxAttemptsPerDialog: 2, // Verified from Captcha.tsx: MAX_FAILURES = 2
  };

  let captchaSolving = false;
  let nextCaptchaAttemptAt = 0;
  let lastCaptchaSolvedAt = 0;
  const captchaDialogAttempts = new WeakMap();
  const captchaSleep = ms => new Promise(resolve => window.setTimeout(resolve, ms));
  const captchaCanRun = () => (running || autoStartPending) && Boolean(uiEl("auto-solve-captcha")?.checked);

  function captureCaptchaImageData(el) {
    const width = el.naturalWidth || el.width || el.clientWidth;
    const height = el.naturalHeight || el.height || el.clientHeight;
    if (!width || !height) return null;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(el, 0, 0, width, height);
    try {
      return { width, height, data: ctx.getImageData(0, 0, width, height).data };
    } catch (err) {
      console.error("[AutoBot][Captcha] Không đọc được pixel (CORS tainted canvas):", err);
      return null;
    }
  }

  function captchaElementToBase64(el) {
    const width = el.naturalWidth || el.width || el.clientWidth;
    const height = el.naturalHeight || el.height || el.clientHeight;
    if (!width || !height) return null;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(el, 0, 0, width, height);
    try {
      return canvas.toDataURL("image/png");
    } catch (err) {
      console.error("[AutoBot][Captcha] Không xuất được base64 (CORS tainted canvas):", err);
      return null;
    }
  }

  function getCaptchaDialogs(snapshot) {
    const dialogs = [...(snapshot?.allDialogs || [])].reverse().filter(visible);
    if (dialogs.length) return dialogs;
    return [...document.querySelectorAll('[role="dialog"],[aria-modal="true"]')].reverse().filter(visible);
  }

  function findCaptchaLockoutContext(snapshot) {
    const rawLock = window.localStorage?.getItem("captcha.lockedUntil");
    const lockedUntil = Number(rawLock);
    const localLocked = Number.isFinite(lockedUntil) && lockedUntil > Date.now();

    for (const root of getCaptchaDialogs(snapshot)) {
      const hasStopwatch = [...root.querySelectorAll("img")].some(
        el => visible(el) && /icons\/stopwatch/i.test(el.currentSrc || el.getAttribute("src") || "")
      );
      const hasGameControls = Boolean(
        root.querySelector("canvas") ||
        [...root.querySelectorAll("img")].some(el => /arrow_(?:left|right)/i.test(el.currentSrc || el.getAttribute("src") || ""))
      );
      if (hasStopwatch && !hasGameControls) {
        return { root, lockedUntil: localLocked ? lockedUntil : null };
      }
    }
    return null;
  }

  function isCaptchaFeedbackVisible(root) {
    if (!root || !root.isConnected || !visible(root)) return { done: true, outcome: "closed" };
    const imgs = [...root.querySelectorAll("img")].filter(visible);
    if (imgs.some(el => /icons\/confirm/i.test(el.currentSrc || el.getAttribute("src") || ""))) {
      return { done: true, outcome: "correct" };
    }
    if (imgs.some(el => /icons\/cancel/i.test(el.currentSrc || el.getAttribute("src") || ""))) {
      // Distinguish full-screen wrong feedback (w-12) from small failure counter icons
      const bigCancel = imgs.some(el => {
        if (!/icons\/cancel/i.test(el.currentSrc || el.getAttribute("src") || "")) return false;
        const r = el.getBoundingClientRect();
        return r.width >= 36;
      });
      if (bigCancel) return { done: true, outcome: "wrong" };
    }
    return { done: false, outcome: "pending" };
  }

  async function waitCaptchaOutcome(root, timeoutMs = CAPTCHA_SOLVER_CONFIG.feedbackWaitMs) {
    const deadline = Date.now() + timeoutMs;
    let sawCorrect = false;
    while (Date.now() < deadline) {
      if (!captchaCanRun()) return false;
      const state = isCaptchaFeedbackVisible(root);
      if (state.outcome === "closed") return true;
      if (state.outcome === "wrong") return false;
      if (state.outcome === "correct") sawCorrect = true;
      await captchaSleep(150);
    }
    if (!root || !root.isConnected || !visible(root)) return true;
    return sawCorrect;
  }

  function findRotateContext(snapshot) {
    const dialogs = getCaptchaDialogs(snapshot);
    for (const root of dialogs) {
      const media = [...root.querySelectorAll("img")].filter(visible);
      const leftArrowImg = media.find(el => /arrow_left/i.test(el.currentSrc || el.getAttribute("src") || ""));
      const rightArrowImg = media.find(el => /arrow_right/i.test(el.currentSrc || el.getAttribute("src") || ""));
      if (!leftArrowImg || !rightArrowImg) continue;

      const rotateLeftBtn = clickableElement(leftArrowImg) || leftArrowImg.closest('button,[role="button"]');
      const rotateRightBtn = clickableElement(rightArrowImg) || rightArrowImg.closest('button,[role="button"]');
      if (!rotateLeftBtn || !rotateRightBtn || rotateLeftBtn === rotateRightBtn) continue;

      const nonArrow = media.filter(el => el !== leftArrowImg && el !== rightArrowImg && !el.closest('button,[role="button"]'));
      const img = nonArrow.find(el => getInlineCssRotationDegrees(el) !== null) ||
        nonArrow.find(el => getCssRotationDegrees(el) !== null) ||
        nonArrow.sort((a, b) => {
          const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
          return (rb.width * rb.height) - (ra.width * ra.height);
        })[0] ||
        null;

      const buttons = [...root.querySelectorAll('button,[role="button"]')].filter(visible);
      const submitBtn = buttons.find(b => b !== rotateLeftBtn && b !== rotateRightBtn && b.textContent?.trim().toLowerCase() === "submit") ||
        buttons.find(b => b !== rotateLeftBtn && b !== rotateRightBtn) ||
        null;

      if (img && submitBtn) {
        return { root, img, rotateLeftBtn, rotateRightBtn, submitBtn };
      }
    }
    return null;
  }

  function normalizeAngleDeg(deg) {
    return ((Math.round(deg) % 360) + 360) % 360;
  }

  function parseRotationString(str) {
    if (!str || str === "none") return null;
    const degMatch = str.match(/rotate(?:Z)?\(\s*(-?\d+(?:\.\d+)?)deg\s*\)/i) ||
      str.match(/^\s*(-?\d+(?:\.\d+)?)deg\s*$/i);
    if (degMatch) {
      const deg = Number(degMatch[1]);
      return Number.isFinite(deg) ? normalizeAngleDeg(deg) : null;
    }
    const radMatch = str.match(/rotate(?:Z)?\(\s*(-?\d+(?:\.\d+)?)rad\s*\)/i) ||
      str.match(/^\s*(-?\d+(?:\.\d+)?)rad\s*$/i);
    if (radMatch) {
      const rad = Number(radMatch[1]);
      return Number.isFinite(rad) ? normalizeAngleDeg(rad * (180 / Math.PI)) : null;
    }
    const turnMatch = str.match(/rotate(?:Z)?\(\s*(-?\d+(?:\.\d+)?)turn\s*\)/i) ||
      str.match(/^\s*(-?\d+(?:\.\d+)?)turn\s*$/i);
    if (turnMatch) {
      const turn = Number(turnMatch[1]);
      return Number.isFinite(turn) ? normalizeAngleDeg(turn * 360) : null;
    }
    const matMatch = str.match(/^matrix(?:3d)?\(([^)]+)\)$/);
    if (matMatch) {
      const values = matMatch[1].split(",").map(Number);
      if (values.length >= 2 && values.every(Number.isFinite)) {
        const [a, b] = values;
        return normalizeAngleDeg(Math.atan2(b, a) * (180 / Math.PI));
      }
    }
    return null;
  }

  function getInlineCssRotationDegrees(el) {
    for (const target of [el, el.parentElement]) {
      if (!target || !target.style) continue;
      const inlineAngle = parseRotationString(target.style.transform) ??
        parseRotationString(target.style.rotate);
      if (inlineAngle !== null) return inlineAngle;
    }
    return null;
  }

  function getCssRotationDegrees(el) {
    // 1. Prefer inline style first so CSS transition interpolation never causes overshoot
    const inlineAngle = getInlineCssRotationDegrees(el);
    if (inlineAngle !== null) return inlineAngle;
    // 2. Fallback to computed style (supports matrix, matrix3d, and standalone CSS rotate)
    for (const target of [el, el.parentElement]) {
      if (!target) continue;
      const style = window.getComputedStyle(target);
      const computedAngle = parseRotationString(style.transform || style.webkitTransform) ??
        parseRotationString(style.rotate);
      if (computedAngle !== null) return computedAngle;
    }
    return null;
  }

  async function detectRotateStepsFromPixels(imgEl) {
    if (!CAPTCHA_SOLVER_CONFIG.rotate.visionApiUrl) {
      log("CAPTCHA Rotate: ảnh không có CSS rotate và chưa cấu hình visionApiUrl; hãy xử lý thủ công.", "warn");
      return null;
    }
    const imageBase64 = captchaElementToBase64(imgEl);
    if (!imageBase64) return null;
    const res = await fetch(CAPTCHA_SOLVER_CONFIG.rotate.visionApiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64 }),
    });
    if (!res.ok) throw new Error(`Vision API HTTP ${res.status}`);
    const data = await res.json();
    const steps = Number(data?.stepsRight);
    return Number.isInteger(steps) && steps >= 0 && steps <= 7 ? steps : null;
  }

  function clickCaptchaButton(btn, root) {
    const point = hitPoint(btn);
    if (point) return simClick(point, root, captchaCanRun);
    if (!captchaCanRun() || !btn.isConnected) return false;
    btn.click();
    _snapTick = -1;
    return true;
  }

  function angleDistanceToZero(deg) {
    const n = ((deg % 360) + 360) % 360;
    return Math.min(n, 360 - n);
  }

  async function solveRotateCaptcha(ctx) {
    const { root, img, rotateLeftBtn, rotateRightBtn, submitBtn } = ctx;
    const cssDeg = getCssRotationDegrees(img);

    if (cssDeg === null) {
      const stepsRight = await detectRotateStepsFromPixels(img);
      if (stepsRight === null) return false;
      const plan = stepsRight > 4
        ? { direction: "left", clicks: 8 - stepsRight }
        : { direction: "right", clicks: stepsRight };
      const clicks = Math.min(plan.clicks, CAPTCHA_SOLVER_CONFIG.rotate.maxRotateClicks);
      const targetBtn = plan.direction === "left" && rotateLeftBtn ? rotateLeftBtn : rotateRightBtn;
      for (let i = 0; i < clicks; i++) {
        if (!captchaCanRun() || !targetBtn.isConnected || !visible(root)) return false;
        if (!clickCaptchaButton(targetBtn, root)) return false;
        await captchaSleep(CAPTCHA_SOLVER_CONFIG.rotate.clickDelayMs);
      }
      if (!captchaCanRun() || !submitBtn.isConnected || !visible(root)) return false;
      if (!clickCaptchaButton(submitBtn, root)) return false;
      const verified = await waitCaptchaOutcome(root);
      if (verified) log("CAPTCHA Rotate (Vision): đã xoay và xác nhận thành công.", "success");
      return verified;
    }

    // Closed-loop CSS rotation (RotateCollectibleGame.tsx: 45°/step, inline style.transform)
    let preferLeft = cssDeg > 0 && cssDeg <= 180;
    let unchangedStreak = 0;
    for (let i = 0; i < CAPTCHA_SOLVER_CONFIG.rotate.maxRotateClicks; i++) {
      const currentDeg = getCssRotationDegrees(img);
      if (currentDeg === null) return false;
      const distBefore = angleDistanceToZero(currentDeg);
      if (distBefore <= 5) break;

      const btn = preferLeft && rotateLeftBtn ? rotateLeftBtn : rotateRightBtn;
      if (!captchaCanRun() || !btn.isConnected || !visible(root)) return false;
      if (!clickCaptchaButton(btn, root)) return false;
      await captchaSleep(CAPTCHA_SOLVER_CONFIG.rotate.clickDelayMs);

      const nextDeg = getCssRotationDegrees(img);
      if (nextDeg === null) return false;
      const distAfter = angleDistanceToZero(nextDeg);
      if (distAfter <= 5) break;
      if (nextDeg === currentDeg) {
        if (++unchangedStreak >= 3) break;
        continue;
      }
      unchangedStreak = 0;
      if (distAfter > distBefore) preferLeft = !preferLeft;
    }

    const finalDeg = getCssRotationDegrees(img);
    if (finalDeg === null || angleDistanceToZero(finalDeg) > 5) {
      log(`CAPTCHA Rotate: góc cuối còn ${finalDeg}° sau khi xoay; dừng để tránh bấm Submit sai.`, "warn");
      return false;
    }

    if (!captchaCanRun() || !submitBtn.isConnected || !visible(root)) return false;
    if (!clickCaptchaButton(submitBtn, root)) return false;

    const verified = await waitCaptchaOutcome(root);
    if (verified) log("CAPTCHA Rotate: đã xoay về 0° và xác nhận thành công.", "success");
    return verified;
  }

  function findDragCropContext(snapshot) {
    for (const root of getCaptchaDialogs(snapshot)) {
      const canvas = [...root.querySelectorAll("canvas")].find(el => {
        if (!visible(el)) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 150 || r.height < 80) return false;
        // Verified from PuzzleDragGame.tsx: intrinsic 300x150 (aspect 2:1)
        const isExact = el.width === CAPTCHA_SOLVER_CONFIG.dragCrop.canvasWidth &&
          el.height === CAPTCHA_SOLVER_CONFIG.dragCrop.canvasHeight;
        const ratio = r.width / r.height;
        return isExact || (ratio >= 1.7 && ratio <= 2.3);
      });
      if (canvas) return { root, canvas };
    }
    return null;
  }

  function analyzeDragCropCanvas(canvas) {
    const img = captureCaptchaImageData(canvas);
    if (!img) return null;
    const { width, height, data } = img;
    const cfg = CAPTCHA_SOLVER_CONFIG.dragCrop;
    const [slotR, slotG, slotB] = cfg.slotRgb;
    const scaleX = width / cfg.canvasWidth;
    const scaleY = height / cfg.canvasHeight;

    // 1. Find empty silhouette slot (#3e2731) in the right half (PuzzleDragGame.tsx: x >= CANVAS_WIDTH/2 + 20)
    const slotMinX = Math.max(0, Math.floor(width * 0.5));
    let slotCount = 0, slotSumX = 0, slotSumY = 0;
    for (let y = 0; y < height; y++) {
      for (let x = slotMinX; x < width; x++) {
        const p = (y * width + x) * 4;
        if (data[p + 3] < 200) continue;
        const dist = Math.abs(data[p] - slotR) + Math.abs(data[p + 1] - slotG) + Math.abs(data[p + 2] - slotB);
        if (dist <= cfg.slotColorTol) {
          slotCount++;
          slotSumX += x;
          slotSumY += y;
        }
      }
    }
    if (slotCount < cfg.minSlotPixels) return null;
    const slot = { cx: slotSumX / slotCount, cy: slotSumY / slotCount };

    // 2. Estimate grass background color from the guaranteed-empty middle strip (x in [70..140])
    const midX0 = Math.floor(70 * scaleX);
    const midX1 = Math.min(width, Math.floor(140 * scaleX));
    const bucketCounts = new Map();
    let bestBucket = 0, bestCount = 0;
    for (let y = 0; y < height; y += 2) {
      for (let x = midX0; x < midX1; x += 2) {
        const p = (y * width + x) * 4;
        if (data[p + 3] < 200) continue;
        const key = ((data[p] >> 4) << 8) | ((data[p + 1] >> 4) << 4) | (data[p + 2] >> 4);
        const c = (bucketCounts.get(key) || 0) + 1;
        bucketCounts.set(key, c);
        if (c > bestCount) { bestCount = c; bestBucket = key; }
      }
    }
    const bgR = ((bestBucket >> 8) & 0xf) * 16 + 8;
    const bgG = ((bestBucket >> 4) & 0xf) * 16 + 8;
    const bgB = (bestBucket & 0xf) * 16 + 8;

    // 3. Find draggable crop inside its fixed left strip (PuzzleDragGame.tsx: x=15, size=36)
    const cropX0 = Math.max(0, Math.floor((cfg.pieceStartX - 2) * scaleX));
    const cropX1 = Math.min(width, Math.ceil((cfg.pieceStartX + cfg.pieceSize + 2) * scaleX));
    const cropY0 = Math.max(0, Math.floor(8 * scaleY));
    const cropY1 = Math.min(height, Math.ceil((cfg.canvasHeight - 8) * scaleY));

    let cropCount = 0, cropSumX = 0, cropSumY = 0;
    for (let y = cropY0; y < cropY1; y++) {
      for (let x = cropX0; x < cropX1; x++) {
        const p = (y * width + x) * 4;
        if (data[p + 3] < 128) continue;
        const diff = Math.abs(data[p] - bgR) + Math.abs(data[p + 1] - bgG) + Math.abs(data[p + 2] - bgB);
        if (diff >= cfg.bgDiffThreshold) {
          cropCount++;
          cropSumX += x;
          cropSumY += y;
        }
      }
    }
    if (cropCount < cfg.minCropPixels) return null;
    const crop = { cx: cropSumX / cropCount, cy: cropSumY / cropCount };

    if (!Number.isFinite(crop.cx) || !Number.isFinite(crop.cy) || !Number.isFinite(slot.cx) || !Number.isFinite(slot.cy)) {
      return null;
    }
    return { width, height, crop, slot };
  }

  async function dragCanvasPointer(canvas, startX, startY, endX, endY) {
    const { dragSteps, stepDelayMs, releaseDelayMs } = CAPTCHA_SOLVER_CONFIG.dragCrop;
    let lastX = startX, lastY = startY;
    const fire = (type, clientX, clientY, buttons) => {
      const opts = {
        bubbles: true, cancelable: true, composed: true,
        view: typeof unsafeWindow !== "undefined" ? unsafeWindow : window,
        clientX, clientY, button: 0, buttons,
        pointerId: 1, pointerType: "mouse", isPrimary: true,
      };
      canvas.dispatchEvent(new PointerEvent(type, opts));
    };

    fire("pointerdown", startX, startY, 1);
    try {
      for (let i = 1; i <= dragSteps; i++) {
        if (!captchaCanRun() || !canvas.isConnected) return false;
        const t = i / dragSteps;
        const eased = 1 - Math.pow(1 - t, 3);
        lastX = startX + (endX - startX) * eased;
        lastY = startY + (endY - startY) * eased;
        fire("pointermove", lastX, lastY, 1);
        await captchaSleep(stepDelayMs);
      }
      lastX = endX;
      lastY = endY;
      fire("pointermove", lastX, lastY, 1);
      await captchaSleep(releaseDelayMs);
      return true;
    } finally {
      if (canvas.isConnected) fire("pointerup", lastX, lastY, 0);
    }
  }

  async function solveDragCropCaptcha(ctx) {
    const { root, canvas } = ctx;
    const analysis = analyzeDragCropCanvas(canvas);
    if (!analysis) {
      log("CAPTCHA Drag Crop: không tìm thấy silhouette #3e2731 hoặc cây ở mép trái.", "warn");
      return false;
    }

    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / analysis.width;
    const scaleY = rect.height / analysis.height;
    const startX = rect.left + analysis.crop.cx * scaleX;
    const startY = rect.top + analysis.crop.cy * scaleY;
    const endX = rect.left + analysis.slot.cx * scaleX;
    const endY = rect.top + analysis.slot.cy * scaleY;

    const dragged = await dragCanvasPointer(canvas, startX, startY, endX, endY);
    if (!dragged) return false;

    const verified = await waitCaptchaOutcome(root);
    if (verified) {
      log(`CAPTCHA Drag Crop: đã kéo (${Math.round(analysis.crop.cx)}, ${Math.round(analysis.crop.cy)}) → (${Math.round(analysis.slot.cx)}, ${Math.round(analysis.slot.cy)}) và xác nhận thành công.`, "success");
    }
    return verified;
  }

  // Verified from ChestCaptcha.tsx: relative wrapper with full-width background <img> + absolute w-16 chest <img> with perspective(9cm)
  function findChestCaptchaContext(snapshot) {
    for (const root of getCaptchaDialogs(snapshot)) {
      const containers = [...root.querySelectorAll("div.relative")].filter(visible);
      for (const box of containers) {
        const imgs = [...box.querySelectorAll("img")].filter(visible);
        if (imgs.length !== 2) continue;
        const chestImg = imgs.find(el =>
          el.classList.contains("absolute") &&
          (/perspective\(9cm\)/i.test(el.style.transform || "") || el.classList.contains("w-16"))
        );
        const bgImg = imgs.find(el => el !== chestImg);
        if (!chestImg || !bgImg) continue;
        const bgRect = bgImg.getBoundingClientRect();
        const chestRect = chestImg.getBoundingClientRect();
        if (bgRect.width >= 150 && chestRect.width >= 20 && chestRect.width < bgRect.width * 0.5) {
          return { root, chestImg };
        }
      }
    }
    return null;
  }

  async function solveChestCaptcha(ctx) {
    const { root, chestImg } = ctx;
    if (!captchaCanRun() || !chestImg.isConnected || !visible(chestImg)) return false;
    if (!clickCaptchaButton(chestImg, root)) return false;
    await captchaSleep(CAPTCHA_SOLVER_CONFIG.chest.clickDelayMs);
    const closed = !chestImg.isConnected || !visible(chestImg);
    if (closed) log("CAPTCHA Chest: đã bấm trúng rương.", "success");
    return closed;
  }

  // Verified from StopTheGoblins.tsx: 4x4 grid of 16 w-1/4 tiles with perspective(9cm) imgs; 3 fails triggers bot.detected
  function findStopTheGoblinsContext(snapshot) {
    for (const root of getCaptchaDialogs(snapshot)) {
      const transformedImgs = [...root.querySelectorAll("img")].filter(
        el => visible(el) && /perspective\(9cm\)/i.test(el.style.transform || "")
      );
      if (transformedImgs.length >= 10) {
        return { root };
      }
    }
    return null;
  }

  function trySolveCaptcha(snapshot = errorDialogSnapshot()) {
    if (!captchaCanRun() || !snapshot.blocked) return false;
    if (captchaSolving || Date.now() < nextCaptchaAttemptAt) return true;

    const lockCtx = findCaptchaLockoutContext(snapshot);
    if (lockCtx) {
      const mins = lockCtx.lockedUntil ? Math.max(1, Math.ceil((lockCtx.lockedUntil - Date.now()) / 60000)) : 5;
      status.textContent = `CAPTCHA đang bị khóa (~${mins} phút); dừng an toàn.`;
      if (running) {
        if (typeof playAlertBeep === "function") playAlertBeep();
        stop(`Dừng an toàn: CAPTCHA đang bị khóa 5 phút; hãy chờ hết đếm ngược.`);
      }
      return true;
    }

    const goblinsCtx = findStopTheGoblinsContext(snapshot);
    if (goblinsCtx) {
      status.textContent = "Phát hiện CAPTCHA Stop the Goblins; cần bấm thủ công.";
      if (running) {
        if (typeof playAlertBeep === "function") playAlertBeep();
        stop("Dừng an toàn: CAPTCHA Stop the Goblins (sai 3 lần sẽ báo bot.detected); hãy bấm thủ công.");
      }
      return true;
    }

    const rotateCtx = findRotateContext(snapshot);
    const dragCropCtx = rotateCtx ? null : findDragCropContext(snapshot);
    const chestCtx = (rotateCtx || dragCropCtx) ? null : findChestCaptchaContext(snapshot);
    const activeCtx = rotateCtx || dragCropCtx || chestCtx;
    if (!activeCtx) return false;

    const mode = rotateCtx ? "Rotate" : dragCropCtx ? "Drag Crop" : "Chest";
    const maxFails = Math.min(10, Math.max(1, Math.floor(Number(uiEl("captcha-max-fails")?.value || CAPTCHA_SOLVER_CONFIG.maxAttemptsPerDialog))));
    const attemptLimit = Math.min(maxFails, CAPTCHA_SOLVER_CONFIG.maxAttemptsPerDialog);
    const attempts = captchaDialogAttempts.get(activeCtx.root) || 0;
    if (attempts >= attemptLimit) {
      status.textContent = `Tự giải CAPTCHA thất bại sau ${attempts} lần; hãy xử lý thủ công.`;
      if (running) {
        if (typeof playAlertBeep === "function") playAlertBeep();
        stop(`Dừng an toàn: tự giải CAPTCHA (${mode}) thất bại liên tiếp; hãy xử lý thủ công.`);
      }
      return true;
    }

    captchaDialogAttempts.set(activeCtx.root, attempts + 1);
    captchaSolving = true;
    log(`Đang tự động giải CAPTCHA (${mode}) lần ${attempts + 1}...`);

    const runner = rotateCtx
      ? solveRotateCaptcha(rotateCtx)
      : dragCropCtx
        ? solveDragCropCaptcha(dragCropCtx)
        : solveChestCaptcha(chestCtx);

    for (const t of [saltTask, cookingTask, axeRestockTask, seedBuyTask, henTask, henTask?.mix]) {
      if (t) t.captchaInterrupted = true;
    }
    const handleOutcome = solved => {
      if (solved) {
        lastCaptchaSolvedAt = Date.now();
        captchaConsecutiveFails = 0;
        return;
      }
      const res = typeof recordCaptchaOutcome === "function"
        ? recordCaptchaOutcome(captchaConsecutiveFails, false, maxFails)
        : { fails: captchaConsecutiveFails + 1, shouldStop: captchaConsecutiveFails + 1 >= maxFails, limit: maxFails };
      captchaConsecutiveFails = res.fails;
      if (res.shouldStop && running) {
        if (typeof playAlertBeep === "function") playAlertBeep();
        stop(`Dừng an toàn: giải CAPTCHA thất bại ${res.fails}/${res.limit} lần liên tiếp; hãy xử lý thủ công.`);
      }
    };
    runner
      .then(ok => handleOutcome(Boolean(ok)))
      .catch(err => {
        console.error("[AutoBot][Captcha] Lỗi khi giải:", err);
        handleOutcome(false);
      })
      .finally(() => {
        captchaSolving = false;
        _snapTick = -1;
        nextCaptchaAttemptAt = Date.now() + CAPTCHA_SOLVER_CONFIG.cooldownMs;
      });
    return true;
  }

  const captchaSuccessAttempts = new WeakMap();
  function tryContinueCaptchaSuccess(snapshot = errorDialogSnapshot()) {
    if (!captchaCanRun() || snapshot.blocked) return false;
    let dialog = null, button = null;
    const containers = [];
    for (let i = snapshot.allDialogs.length - 1; i >= 0; i--) {
      const d = snapshot.allDialogs[i];
      const panels = [...d.querySelectorAll('[id^="headlessui-dialog-panel"],[data-headlessui-dialog-panel],.modal-dialog')].filter(visible);
      for (let j = panels.length - 1; j >= 0; j--) containers.push(panels[j]);
      containers.push(d);
    }
    for (const candidate of containers) {
      const compact = (candidate.textContent || "").replace(/\s+/g, " ").trim();
      if (!(/\bsuccess!/i.test(compact) || /\bwoohoo/i.test(compact)) || compact.length > 160) continue;
      const btn = powerButton(candidate, "Continue") || powerButton(candidate, "Claim") || powerButton(candidate, "Close");
      if (btn) { dialog = candidate; button = btn; break; }
    }
    if (!dialog && lastCaptchaSolvedAt && Date.now() - lastCaptchaSolvedAt < 30000) {
      for (const btn of document.querySelectorAll('button,[role="button"]')) {
        if (!visible(btn) || btn.closest('[disabled],[aria-disabled="true"],[inert]')) continue;
        const label = (btn.textContent || "").trim().toLowerCase();
        if (label !== "continue" && label !== "claim") continue;
        for (let p = btn.parentElement, depth = 0; p && depth < 6 && p !== document.body; p = p.parentElement, depth++) {
          const compact = (p.textContent || "").replace(/\s+/g, " ").trim();
          if ((/\bsuccess!/i.test(compact) || /\bwoohoo/i.test(compact)) && compact.length <= 160) {
            dialog = p; button = btn; break;
          }
        }
        if (dialog) break;
      }
    }
    if (!dialog || !button) return false;

    const prev = captchaSuccessAttempts.get(dialog);
    if (prev && Date.now() - prev.at < 2000) return true;
    if (prev?.count >= 3) {
      status.textContent = "CAPTCHA Success/Reward: chưa đóng sau 3 lần bấm; hãy bấm thủ công.";
      return true;
    }

    if (clickCaptchaButton(button, dialog)) {
      captchaConsecutiveFails = 0;
      captchaSuccessAttempts.set(dialog, { at: Date.now(), count: (prev?.count || 0) + 1 });
      log("CAPTCHA Success/Reward: đã bấm xác nhận; chờ đóng hộp thoại.", "success");
    }
    return true;
  }  let nextDialogActionAt = 0;
  function handleWaitingDialog(snapshot = errorDialogSnapshot()) {
    if ((!running && !autoStartPending) || Date.now() < nextDialogActionAt) return;
    nextDialogActionAt = Date.now() + 1000;
    if (snapshot.blocked) {
      trySolveCaptcha(snapshot);
      return;
    }
    if (tryContinueCaptchaSuccess(snapshot)) return;
    if (!tryErrorRefresh(snapshot) && !tryConnectionAgain(snapshot) && !tryCloseDialog(true, snapshot) &&
      !tryOpenRewardBox(snapshot) && !tryContinueDisaster(snapshot)) tryCloseDialog(false, snapshot);
  }
  const openedRewardBoxes = new WeakMap();
  function tryOpenRewardBox(snapshot) {
    if (snapshot.blocked || power || (!running && !autoStartPending) || !snapshot.dialogs.length) return false;
    const dialog = snapshot.dialogs[snapshot.dialogs.length - 1];
    const text = (dialog.textContent || "").replace(/\s+/g, " ").trim();
    if (/Reward\s*Discovered/i.test(text)) return false; // Existing Claim flow.
    const isDailyBox = /daily\s*reward/i.test(text);
    const autoRewardBoxOn = typeof uiEl === "function" && uiEl("auto-reward-box")
      ? Boolean(uiEl("auto-reward-box").checked) : true;
    if (!autoRewardBoxOn && !isDailyBox) return false;
    // A whole modal can have exactly this text too. Start from the leaf
    // label, then find the chest image and its shared clickable container.
    const isOpenLabel = el => /^Tap\s+to\s+open$/i.test((el.textContent || "").trim());
    const label = [...dialog.querySelectorAll("span,p,div")].find(el =>
      isOpenLabel(el) && ![...el.children].some(isOpenLabel) && visible(el));
    if (!label) return false;
    const attempt = openedRewardBoxes.get(dialog);
    if (attempt && Date.now() - attempt.at < 5000) return true;
    if (attempt?.count >= 3) {
      status.textContent = "Mở rương: chưa có phản hồi sau 3 lần; hãy bấm thủ công.";
      return true;
    }
    let point = null;
    for (let parent = label.parentElement; parent && dialog.contains(parent); parent = parent.parentElement) {
      for (const icon of parent.querySelectorAll("img")) {
        if (!visible(icon)) continue;
        const opener = clickableElement(icon);
        if (!opener || !dialog.contains(opener) || !opener.contains(label)) continue;
        point = hitPoint(icon);
        if (point) break;
      }
      if (point || parent === dialog) break;
    }
    if (!point) {
      const opener = clickableElement(label);
      point = (opener && (opener === dialog || dialog.contains(opener)) && hitPoint(opener)) ||
        hitPoint(label) || findRewardTapPoint(label, null, dialog);
    }
    if (!point) {
      status.textContent = "Đã nhận diện Tap to open; chưa tìm được vùng rương có thể bấm.";
      return true;
    }
    if (!simClick(point, dialog, () => running || autoStartPending, () => {
      openedRewardBoxes.set(dialog, { at: Date.now(), count: (attempt?.count || 0) + 1 });
    })) return true;
    log("Đã bấm mở rương; chờ hiện phần thưởng để nhận.");
    return true;
  }
  const ERROR_REFRESH_KEY = "sfl-auto-farmer-error-refresh-history";
  function readErrorRefreshHistory(now = Date.now()) {
    let history;
    try {
      const stored = JSON.parse(sessionStorage.getItem(ERROR_REFRESH_KEY) || "[]");
      history = (Array.isArray(stored) ? stored : []).filter(at => Number.isFinite(at) && now - at < 600000);
    } catch {
      return { ok: false, message: "Không lưu được giới hạn tải lại; hãy tải lại trang thủ công." };
    }
    if (history.length >= 3) {
      return { ok: false, message: "Lỗi lặp lại: đã tải lại 3 lần trong 10 phút; đang chờ, hãy kiểm tra game." };
    }
    const retryAt = history.length ? Math.max(...history) + 60000 : 0;
    if (!navigator.onLine || now < retryAt) {
      return {
        ok: false,
        message: !navigator.onLine ? "Mất mạng; đang chờ kết nối để tải lại."
          : `Chờ ${Math.ceil((retryAt - now) / 1000)} giây trước lần tải lại tiếp theo.`,
      };
    }
    return { ok: true, history };
  }
  function recordErrorRefresh(history, now = Date.now()) {
    try {
      sessionStorage.setItem(ERROR_REFRESH_KEY, JSON.stringify([...history, now]));
      return true;
    } catch {
      return false;
    }
  }
  function tryConnectionAgain(snapshot = errorDialogSnapshot()) {
    if (!running && !autoStartPending) return false;
    if (snapshot.blocked) return false;
    const { dialogs } = snapshot;
    if (dialogs.length !== 1) return false;
    const dialog = dialogs[0];
    const text = (dialog.textContent || "").replace(/\s+/g, " ");
    const matchesError = /Connection problem|AUTOSAVE_TIMEOUT|AUTOSAVE_FAILED|Could not reach the server|Network\s*Error|Failed to fetch|Unable to connect/i.test(text);
    if (!matchesError) return false;
    const button = powerButton(dialog, "Try again") || powerButton(dialog, "Retry");
    if (!button && !/Connection problem/i.test(text)) return false;
    // Own this error dialog so generic closing never dismisses a failed save.
    const now = Date.now();
    if (!navigator.onLine || now < connectionRetryAt) return true;
    if (connectionRetryCount >= 3) {
      const guard = readErrorRefreshHistory(now);
      if (!guard.ok) {
        status.textContent = guard.message;
        return true;
      }
      if (!recordErrorRefresh(guard.history, now)) {
        status.textContent = "Không lưu được giới hạn tải lại; hãy tải lại trang thủ công.";
        return true;
      }
      if (running || autoStartPending) rememberRunning(true);
      log("Kết nối chưa phục hồi sau 3 lần thử; tự tải lại trang.");
      location.reload();
      return true;
    }
    if (!connectionRetryAt) {
      connectionRetryAt = now + 3000;
      status.textContent = "Lỗi kết nối; chờ 3 giây rồi bấm thử lại.";
      return true;
    }
    const point = button && hitPoint(button);
    if (!point) return true;
    if (!simClick(point, dialog, () => running || autoStartPending)) return true;
    connectionRetryCount++;
    connectionRetryAt = now + Math.min(60000, 10000 * 2 ** (connectionRetryCount - 1));
    log(`Đã bấm thử lại lần ${connectionRetryCount}; chờ game kết nối và lưu lại.`);
    return true;
  }

  const refreshErrorSeen = new WeakMap();
  const refreshedErrors = new WeakSet();
  function tryErrorRefresh(snapshot = errorDialogSnapshot()) {
    if (!running && !autoStartPending) return false;
    if (snapshot.blocked) return false;
    const dialogs = snapshot.dialogs.filter(el => /Oops!\s*Something\s+went\s+wrong!/i.test(el.textContent || ""));
    if (dialogs.length !== 1) return false;
    const dialog = dialogs[0];
    if (refreshedErrors.has(dialog)) return true;
    const now = Date.now();
    if (!refreshErrorSeen.has(dialog)) refreshErrorSeen.set(dialog, now);
    if (now - refreshErrorSeen.get(dialog) < 3000) {
      status.textContent = "Oops! Something went wrong! — chờ 3 giây rồi bấm Refresh.";
      return true;
    }
    const guard = readErrorRefreshHistory(now);
    if (!guard.ok) {
      status.textContent = guard.message;
      return true;
    }
    const button = powerButton(dialog, "Refresh");
    const point = button && hitPoint(button);
    if (!point) {
      status.textContent = "Đã nhận diện lỗi; chờ nút Refresh có thể bấm.";
      return true;
    }
    simClick(point, dialog, () => running || autoStartPending, () => {
      // Persist before clicking: Refresh can unload the page synchronously.
      if (!recordErrorRefresh(guard.history, now)) {
        status.textContent = "Không lưu được giới hạn tải lại; hãy bấm Refresh thủ công.";
        return false;
      }
      refreshedErrors.add(dialog);
      log("Đã gửi Refresh ở hộp thoại Oops! Something went wrong!; chờ game tải lại.");
    });
    return true;
  }

  function waitForDialog() {
    const reason = danger();
    if (reason && reason !== DIALOG_WAIT) {
      stop(reason);
      return true;
    }
    if (reason === DIALOG_WAIT) {
      const snap = errorDialogSnapshot();
      if (dialogWaitAt === null) {
        dialogWaitAt = Date.now();
        log(snap.blocked && captchaCanRun()
          ? "Phát hiện CAPTCHA; đang tự động xử lý..."
          : "Đang chờ hộp thoại đóng; sẽ tự tiếp tục. Nếu có CAPTCHA, hãy xử lý thủ công.", "warn");
      }
      if (snap.blocked && captchaCanRun()) {
        trySolveCaptcha(snap);
      } else if (Date.now() - dialogWaitAt >= 800) {
        handleWaitingDialog(snap);
      }
      return true;
    }
    if (dialogWaitAt !== null) {
      nextDialogActionAt = 0;
      connectionRetryAt = 0;
      connectionRetryCount = 0;
      const elapsed = Math.max(0, Date.now() - dialogWaitAt);
      // Exclude time spent in an unrelated dialog from action timeouts.
      if (power) power.started += elapsed;
      if (saving) saving.started += elapsed;
      if (pending) pending.sentAt += elapsed;
      dialogWaitAt = null;
      log("Hộp thoại đã đóng; tiếp tục tự động.");
    }
    return false;
  }

  const dialogCloseAttempts = new WeakMap();
  const dailyRewardActions = new WeakMap();
  function findRewardLeafLabel(root, pattern) {
    if (!root || typeof root.querySelectorAll !== "function") return null;
    const matches = el => pattern.test((el.textContent || "").trim());
    return [...root.querySelectorAll("span,p,div,button")].find(el =>
      matches(el) && ![...(el.children || [])].some(matches) && visible(el)) || null;
  }
  function findRewardTapPoint(label, panel, dialog) {
    const inside = el => Boolean(el && (el === dialog || dialog.contains(el)));
    const clickTarget = clickableElement(label);
    if (inside(clickTarget)) {
      const pt = hitPoint(clickTarget);
      if (pt) return pt;
    }
    for (let cur = label; inside(cur); cur = cur.parentElement) {
      const pt = hitPoint(cur);
      if (pt) return pt;
      if (cur === dialog) break;
    }
    return (panel && hitPoint(panel)) || hitPoint(dialog) || null;
  }
  function tryCloseDialog(rewardOnly = false, snapshot = errorDialogSnapshot()) {
    if ((!running && !autoStartPending) || power) return false;
    if (snapshot.blocked || !snapshot.dialogs.length) return false;
    const dialog = snapshot.dialogs[snapshot.dialogs.length - 1];
    // Only click a recognised modal's own overlay, never the map underneath it.
    const panel = dialog.querySelector('[id^="headlessui-dialog-panel"],[data-headlessui-dialog-panel],.modal-dialog');
    const yearInReview = /year\s*in\s*review/i.test(dialog.textContent);
    if (yearInReview) {
      const notNow = powerButton(panel || dialog, "Not now");
      const point = notNow && hitPoint(notNow);
      if (point && simClick(point, dialog, () => running || autoStartPending)) {
        log("Year in Review: đã bấm Not now để tiếp tục farm.");
        return true;
      }
    }
    const autoRewardBoxOn = typeof uiEl === "function" && uiEl("auto-reward-box")
      ? Boolean(uiEl("auto-reward-box").checked) : true;
    const dailyReward = /daily\s*reward/i.test(dialog.textContent);
    const rewardCanvas = typeof dialog.querySelector === "function" ? dialog.querySelector("canvas") : null;
    const hasRewardCanvas = Boolean(rewardCanvas && rewardCanvas !== panel);
    const dailyAlreadyClaimed = dailyReward && !hasRewardCanvas &&
      /come\s*back\s*tomorrow|return\s*tomorrow/i.test(dialog.textContent || "");
    const rewardDiscovered = /reward\s*discovered/i.test(dialog.textContent);
    const marketplaceSold = /item\s*sold/i.test(dialog.textContent) &&
      /your\s*item\(s\)\s*sold\s*while\s*you\s*were\s*away/i.test(dialog.textContent);
    const giftReceived = /sent\s*you\s*a\s*gift|gift\s*received|a\s*gift\s*for\s*you|gift\s*opened!/i.test(dialog.textContent);
    const beeSwarm = /bee\s*swarm/i.test(dialog.textContent);
    const collectLabel = !marketplaceSold
      ? findRewardLeafLabel(panel || dialog, /^Tap\s+to\s+collect$/i) ||
        (panel && panel !== dialog ? findRewardLeafLabel(dialog, /^Tap\s+to\s+collect$/i) : null)
      : null;
    const claimButton = powerButton(panel || dialog, "Claim") || (giftReceived ? powerButton(panel || dialog, "Open gift") : null);
    const treasureIcon = typeof dialog.querySelector === "function" ? dialog.querySelector('img[src*="treasure_chest"]') : null;
    const hasTreasureIcon = Boolean(treasureIcon && treasureIcon !== panel);
    const customClaimReward = Boolean(
      claimButton && !dailyReward && !giftReceived && !marketplaceSold && !beeSwarm &&
      (hasTreasureIcon || /airdrop|reward|bonus|referral|gift|chest|prize/i.test(dialog.textContent || ""))
    );
    const openingCanvas = typeof dialog.querySelector === "function"
      ? dialog.querySelector(".cursor-pointer canvas, canvas.pointer-events-none") : null;
    const hasOpeningCanvas = Boolean(
      hasRewardCanvas && !dailyAlreadyClaimed && !marketplaceSold && !giftReceived && !beeSwarm &&
      (
        (openingCanvas && openingCanvas !== panel) ||
        /reward\s*box|love\s*box|tool\s*box|food\s*box|flower\s*box|farmer\s*box|fishing\s*box|buff\s*box|resource\s*box|xp\s*box|streak\s*box|weekly\s*box|mystery\s*box/i.test(dialog.textContent || "")
      )
    );
    const independentReward = (dailyReward && !dailyAlreadyClaimed) || marketplaceSold || giftReceived || beeSwarm;
    const genericReward = rewardDiscovered || customClaimReward || Boolean(collectLabel) || hasOpeningCanvas;
    if (genericReward && !independentReward && !autoRewardBoxOn) {
      dailyRewardActions.delete(dialog);
      return false;
    }
    if (independentReward || genericReward) {
      const continueButton = !marketplaceSold && !claimButton ? powerButton(panel || dialog, "Continue") : null;
      const closeRewardBtn = !marketplaceSold && !claimButton && !continueButton && (giftReceived || beeSwarm)
        ? powerButton(panel || dialog, "Close") : null;
      const button = claimButton || continueButton || closeRewardBtn;
      const openLabel = !button && !collectLabel
        ? findRewardLeafLabel(panel || dialog, /^Tap\s+to\s+open$/i) ||
          (panel && panel !== dialog ? findRewardLeafLabel(dialog, /^Tap\s+to\s+open$/i) : null)
        : null;
      // Let tryOpenRewardBox handle the "Tap to open" chest step even when titled "Daily Reward".
      if (openLabel) return false;
      const action = claimButton ? "Claim" : closeRewardBtn ? "Close" : continueButton ? "Continue" : "Tap to collect";
      const stage = marketplaceSold ? "Marketplace" : rewardDiscovered ? "Reward Discovered" : customClaimReward ? "Hộp quà" : giftReceived ? "Gift" : beeSwarm ? "Bee Swarm" : dailyReward ? "Daily Reward" : hasOpeningCanvas ? "Hộp quà" : "Reward";
      const actionKey = `${stage}:${action}`;
      const previous = dailyRewardActions.get(dialog);
      const attempt = previous?.actionKey === actionKey ? previous : null;
      // Wait for the reward animation/response rather than closing the panel prematurely.
      if (!button && !collectLabel) {
        status.textContent = (dailyReward || hasOpeningCanvas) && hasRewardCanvas
          ? `${dailyReward ? "Daily Reward" : "Hộp quà"}: đang chờ hộp thưởng mở xong (Tap to collect).`
          : `${stage}: đang chờ nút Claim / Continue / Tap to collect.`;
        return true;
      }
      if (attempt && Date.now() - attempt.at < 5000) return true;
      if (attempt?.count >= 3) {
        status.textContent = `${stage}: chưa có phản hồi sau 3 lần; hãy nhận thưởng thủ công.`;
        return true;
      }
      const point = button ? hitPoint(button) : findRewardTapPoint(collectLabel, panel, dialog);
      if (!point) return true;
      const clicked = button
        ? simClick(point, dialog, () => running || autoStartPending)
        : simPointerClick(point, dialog, () => running || autoStartPending);
      if (clicked) {
        dailyRewardActions.set(dialog, { actionKey, at: Date.now(), count: (attempt?.count || 0) + 1 });
        log(`${stage}: đã bấm ${action}; chờ game phản hồi.`);
      }
      return true;
    }
    dailyRewardActions.delete(dialog);
    if (rewardOnly || snapshot.dialogs.length !== 1 || !uiEl("auto-close-dialog").checked) return false;
    if (!panel || !visible(panel)) return false;
    const closeAttempt = dialogCloseAttempts.get(dialog);
    if (closeAttempt && (Date.now() - closeAttempt.at < 2000 || closeAttempt.count >= 3)) return false;
    const findCloseBtn = () => {
      const closes = [...new Set([...panel.querySelectorAll('button,[role="button"],img,[aria-label],[title]')]
        .filter(el => {
          const label = [el.getAttribute("alt"), el.getAttribute("aria-label"), el.getAttribute("title"),
            el.getAttribute("src")].filter(Boolean).join(" ");
          return visible(el) && (/close|cross|exit/i.test(label) || /^(?:Close|×|✕|✖|X)$/.test(el.textContent?.trim()));
        }).map(clickableElement).filter(el => el && panel.contains(el) && visible(el) && hitPoint(el)))];
      return closes.length === 1 ? closes[0] : (powerButton(panel, "Close") || powerCloseButton(dialog));
    };
    const isDisasterAfterContinue = /special\s*event\s*[-–—:]\s*(tsunami|tornado|great\s*freeze)/i.test(dialog.textContent) &&
      continuedDisasters.has(dialog);
    // Prefer clicking outside on attempt 1 (except post-Continue weather notices), then fall back to Close/X.
    if (!isDisasterAfterContinue && !closeAttempt) {
      const r = panel.getBoundingClientRect();
      const points = [[r.left - 16, r.top + r.height / 2], [r.right + 16, r.top + r.height / 2],
        [r.left + r.width / 2, r.top - 16], [r.left + r.width / 2, r.bottom + 16]];
      for (const [x, y] of points) {
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        const hit = document.elementFromPoint(x, y);
        if (!hit || !dialog.contains(hit) || panel.contains(hit) ||
          hit.closest('button,a,input,select,textarea,[role="button"]')) continue;
        dialogCloseAttempts.set(dialog, { at: Date.now(), count: 1 });
        simPointerClick({ x, y, hit }, dialog, () => running || autoStartPending);
        log("Đã bấm ngoài hộp thoại; chờ đóng để tiếp tục.");
        return true;
      }
    }
    const closeBtn = findCloseBtn();
    const closePoint = closeBtn && hitPoint(closeBtn);
    if (closePoint) {
      dialogCloseAttempts.set(dialog, { at: Date.now(), count: (closeAttempt?.count || 0) + 1 });
      simClick(closePoint, dialog, () => running || autoStartPending);
      log(isDisasterAfterContinue
        ? "Đã bấm đóng thông báo thiên tai sau Continue; chờ tiếp tục farm."
        : "Đã bấm nút đóng hộp thoại (Close/×); chờ tiếp tục farm.");
      return true;
    }
    return false;
  }

  const pageDocument = () => (typeof unsafeWindow !== "undefined" && unsafeWindow?.document) ? unsafeWindow.document : document;
  let _cachedRoot = null;
  function reactRoot() {
    if (_cachedRoot?.containerInfo?.isConnected && _cachedRoot.current) return _cachedRoot.current;
    for (const rootEl of pageDocument().querySelectorAll("#root,#__next")) {
      for (const el of [rootEl, ...rootEl.children]) {
        const key = Object.keys(el).find(k => k.startsWith("__reactFiber$") ||
          k.startsWith("__reactContainer$"));
        let fiber = key && el[key];
        if (!fiber) continue;
        while (fiber.return) fiber = fiber.return;
        if (fiber.stateNode?.current) {
          _cachedRoot = fiber.stateNode;
          return _cachedRoot.current;
        }
      }
    }
    _cachedRoot = null;
    return null;
  }

  let _fibersTick = -1, _fibersRoot = null, _fibersVal = null;
  function fibers(root) {
    if (!root) return [];
    if (typeof _tickId === "number" && _tickId && _fibersTick === _tickId && _fibersRoot === root) return _fibersVal;
    const result = [], stack = [root];
    let sp = 1;
    while (sp > 0 && result.length < 60000) {
      const f = stack[--sp];
      result.push(f);
      if (f.sibling) stack[sp++] = f.sibling;
      if (f.child) stack[sp++] = f.child;
    }
    if (typeof _tickId === "number" && _tickId) { _fibersTick = _tickId; _fibersRoot = root; _fibersVal = result; }
    return result;
  }

  let lastMapBoard = null, lastMapHref = "", lastMapCheckAt = 0, mapViewRequested = false;
  function applyMapView(sharedNodes = null) {
    if (!mapViewRequested && !uiEl("auto-map-view").checked) return false;
    if (!mapViewRequested && lastMapBoard && lastMapBoard !== true && lastMapBoard.isConnected &&
      lastMapHref === location.href && Date.now() - lastMapCheckAt < 3000) return false;
    const board = document.getElementById("game-board");
    const island = document.getElementById("genesisBlock");
    if (!board || !island || !board.contains(island)) {
      const nodes = sharedNodes || fibers(reactRoot());
      const scene = phaserScene(nodes);
      const cam = scene?.farmCamera;
      lastMapHref = location.href;
      lastMapCheckAt = Date.now();
      if (!scene || scene.location !== "farm" || !cam) { lastMapBoard = null; return false; }
      const canvas = scene.game?.canvas || document.querySelector("canvas");
      if (!mapViewRequested && lastMapBoard === canvas) return false;
      if (pending || preparedTarget || itemSelection || power || saving || henTask || compostTask || honeyTask || seedBuyTask || giantFruitTask || saltNodeTask) return false;
      const dialogState = errorDialogSnapshot();
      if (dialogState.blocked || dialogState.dialogs.length) return false;
      const input = uiEl("map-zoom");
      const zoom = Math.min(100, Math.max(50, Number(input.value) || 75));
      input.value = String(zoom);
      if (typeof cam.setUserZoom === "function") cam.setUserZoom(zoom / 100);
      else { cam.userZoom = zoom / 100; cam.applyZoom?.(); }
      const season = gameContext(nodes)?.gameService?.getSnapshot?.()?.context?.state?.season?.season;
      const cx = season === "winter" ? 0 : -12;
      const cy = 1 / 2.625;
      scene.cameras?.main?.centerOn?.(cx, cy);
      scene.bridge?.anchors?.reprojectAll?.();
      lastMapBoard = canvas || true;
      mapViewRequested = false;
      saveSettings();
      log(`Bản đồ (Phaser): zoom ${zoom}%, đã căn giữa đảo.`);
      return true;
    }
    if (!mapViewRequested && (!uiEl("auto-map-view").checked || lastMapBoard === board)) return false;
    if (pending || preparedTarget || itemSelection || power || saving || henTask || compostTask || honeyTask || seedBuyTask || giantFruitTask || saltNodeTask) return false;
    const dialogState = errorDialogSnapshot();
    if (dialogState.blocked || dialogState.dialogs.length) return false;
    const key = Object.keys(board).find(name => name.startsWith("__reactFiber$"));
    let scale = null;
    for (let node = key && board[key]; node && !scale; node = node.return) {
      for (let context = node.dependencies?.firstContext; context; context = context.next) {
        const candidate = context.memoizedValue?.scale;
        if (typeof candidate?.get === "function" && typeof candidate?.set === "function") { scale = candidate; break; }
      }
    }
    if (!scale) return false;
    const input = uiEl("map-zoom");
    const zoom = Math.min(100, Math.max(50, Number(input.value) || 75));
    input.value = String(zoom);
    scale.set(zoom / 100);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (island.isConnected && document.getElementById("game-board") === board)
        island.scrollIntoView({ behavior: "instant", block: "center", inline: "center" });
    }));
    lastMapBoard = board;
    mapViewRequested = false;
    saveSettings();
    log(`Bản đồ: zoom ${zoom}%, đã căn giữa đảo.`);
    return true;
  }
  uiEl("apply-map-view").addEventListener("click", () => {
    mapViewRequested = true;
    if (!applyMapView()) log("Chờ về đảo và hoàn tất thao tác hiện tại để áp dụng zoom.");
  });
  uiEl("map-zoom").addEventListener("change", () => {
    mapViewRequested = true;
    applyMapView();
  });
  uiEl("auto-map-view").addEventListener("change", () => { lastMapBoard = null; });
  window.addEventListener("resize", () => { lastMapBoard = null; });

  let _ctxTick = -1, _ctxNodes = null, _ctxVal = null;
  function gameContext(nodes) {
    if (_tickId && _ctxTick === _tickId && _ctxNodes === nodes) return _ctxVal;
    for (const f of nodes) {
      for (let d = f.dependencies?.firstContext; d; d = d.next) {
        const value = d.memoizedValue;
        if (value?.gameService && "selectedItem" in value) {
          if (_tickId) { _ctxTick = _tickId; _ctxNodes = nodes; _ctxVal = value; }
          return value;
        }
      }
      const value = f.memoizedProps?.value;
      if (value?.gameService && "selectedItem" in value) {
        if (_tickId) { _ctxTick = _tickId; _ctxNodes = nodes; _ctxVal = value; }
        return value;
      }
    }
    return null;
  }

  function findBodyFiber(pick) {
    const doc = typeof pageDocument === "function" ? pageDocument() : (typeof document !== "undefined" ? document : null);
    if (!doc?.body) return null;
    for (const el of doc.body.children) {
      const key = Object.keys(el).find(k => k.startsWith("__reactFiber$"));
      if (!key) continue;
      const stack = [el[key]];
      let seen = 0;
      while (stack.length && seen++ < 4000) {
        const f = stack.pop();
        const hit = pick(f);
        if (hit) return hit;
        if (f.sibling) stack.push(f.sibling);
        if (f.child) stack.push(f.child);
      }
    }
    return null;
  }

  let _bridgeTick = -1, _bridgeNodes = null, _bridgeVal = null;
  function gameBridge(nodes) {
    if (typeof _tickId === "number" && _tickId && _bridgeTick === _tickId && _bridgeNodes === nodes) return _bridgeVal;
    const pickBridge = f => {
      const b = f?.memoizedProps?.bridge;
      return typeof b?.dispatch === "function" && typeof b?.farmModal?.open === "function" ? b : null;
    };
    let found = null;
    for (const f of nodes || []) { found = pickBridge(f); if (found) break; }
    if (!found) found = findBodyFiber(pickBridge);
    if (found && typeof _tickId === "number" && _tickId) { _bridgeTick = _tickId; _bridgeNodes = nodes; _bridgeVal = found; }
    return found;
  }

  let _sceneTick = -1, _sceneNodes = null, _sceneVal = null;
  function phaserScene(nodes) {
    if (typeof _tickId === "number" && _tickId && _sceneTick === _tickId && _sceneNodes === nodes) return _sceneVal;
    const pickScene = f => {
      const s = f?.memoizedProps?.scene;
      if (s?.farmCamera && s?.cameras?.main) return s;
      if (typeof f?.memoizedProps?.getCamera === "function") {
        const cam = f.memoizedProps.getCamera();
        if (cam?.scene) return cam.scene;
      }
      return null;
    };
    let found = null;
    for (const f of nodes || []) { found = pickScene(f); if (found) break; }
    if (!found) found = findBodyFiber(pickScene);
    if (typeof _tickId === "number" && _tickId) { _sceneTick = _tickId; _sceneNodes = nodes; _sceneVal = found; }
    return found;
  }

  function openPhaserModal(nodes, modalName, data) {
    const bridge = gameBridge(nodes);
    if (!bridge || errorDialogSnapshot().blocked) return false;
    bridge.farmModal.open(modalName, data);
    _snapTick = -1;
    return true;
  }

  function randomCropId() {
    return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10).padEnd(8, "0");
  }

  const CROP_GROW_SECONDS = {
    Sunflower: 60, Potato: 300, Rhubarb: 600, Pumpkin: 1800, Zucchini: 1800,
    Carrot: 3600, Yam: 3600, Cabbage: 7200, Broccoli: 7200, Soybean: 10800,
    Beetroot: 14400, Pepper: 14400, Cauliflower: 28800, Parsnip: 43200,
    Eggplant: 57600, Corn: 72000, Onion: 72000, Radish: 86400, Wheat: 86400,
    Turnip: 86400, Kale: 129600, Artichoke: 129600, Barley: 172800,
    Saltwort: 43200, "Crystal Leaf": 86400,
  };
  const FRUIT_GROW_SECONDS = {
    Tomato: 7200, Lemon: 14400, Blueberry: 21600, Orange: 28800,
    Apple: 43200, Banana: 43200, Celestine: 21600, Lunara: 43200, Duskberry: 86400,
  };
  const FLOWER_GROW_DAYS = {
    "Sunpetal Seed": 1, "Bloom Seed": 2, "Lily Seed": 5,
    "Edelweiss Seed": 3, "Gladiolus Seed": 3, "Lavender Seed": 3, "Clover Seed": 3,
  };
  const BOOST_EXPIRY_MS = {
    "Super Totem": 7 * 86400000, "Time Warp Totem": 4 * 3600000,
    "Gourmet Hourglass": 6 * 3600000, "Harvest Hourglass": 9 * 3600000,
    "Timber Hourglass": 4 * 3600000, "Ore Hourglass": 5 * 3600000,
    "Orchard Hourglass": 8 * 3600000, "Blossom Hourglass": 12 * 3600000,
    "Fisher's Hourglass": 4 * 3600000,
    "Legendary Shrine": 24 * 3600000, "Obsidian Shrine": 14 * 86400000,
    "Trading Shrine": 30 * 86400000,
    "Sparrow Shrine": 7 * 86400000, "Toucan Shrine": 7 * 86400000,
    "Badger Shrine": 7 * 86400000, "Mole Shrine": 7 * 86400000,
    "Moth Shrine": 7 * 86400000, "Bantam Shrine": 7 * 86400000,
    "Fox Shrine": 7 * 86400000, "Stag Shrine": 7 * 86400000,
    "Collie Shrine": 7 * 86400000, "Tortoise Shrine": 7 * 86400000,
    "Boar Shrine": 7 * 86400000,
  };
  const GOLDEN_SHRINE_BUFFS = new Set([
    "Obsidian Shrine", "Sparrow Shrine", "Toucan Shrine", "Badger Shrine",
    "Mole Shrine", "Moth Shrine", "Bantam Shrine", "Fox Shrine",
    "Stag Shrine", "Collie Shrine", "Tortoise Shrine", "Boar Shrine",
  ]);
  const ONE_DAY_WEATHER_FROM = Date.UTC(2026, 11, 28);
  function collectibleSurfaces(game) {
    return [game?.collectibles, game?.home?.collectibles, game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles].filter(Boolean);
  }
  function hasBuiltCollectible(game, name, now = Date.now()) {
    return collectibleSurfaces(game).some(s =>
      Array.isArray(s?.[name]) && s[name].some(item =>
        Boolean(item && item.coordinates !== undefined && item.coordinates !== null &&
          Number(item.readyAt ?? 0) <= now && !item.used)
      )
    );
  }
  function goldenShrinePeriods(game) {
    const periods = [];
    for (const s of collectibleSurfaces(game)) {
      for (const item of s["Golden Shrine"] || []) {
        if (item?.coordinates !== undefined && Number.isFinite(item?.placedAt)) {
          periods.push({ from: item.placedAt, to: Number.MAX_SAFE_INTEGER });
        }
      }
    }
    for (const w of game?.boostHistory?.["Golden Shrine"] || []) {
      if (Number.isFinite(w?.from) && Number.isFinite(w?.to) && w.to > w.from) {
        periods.push({ from: w.from, to: w.to });
      }
    }
    return periods;
  }
  const WEATHER_GUARDIANS = {
    spring: "Spring Guardian",
    summer: "Summer Guardian",
    autumn: "Autumn Guardian",
    winter: "Winter Guardian",
  };
  const WEATHER_THREAT_ITEMS = {
    flood: "Sandbag",
    tornado: "Balk",
    insectPlague: "Pest Smoker",
    greatFreeze: "Thaw Stone",
    heavyRains: "Merino Wool Insulation",
  };
  const WEATHER_ITEM_EVENTS = {
    Sandbag: "flood",
    Balk: "tornado",
    "Pest Smoker": "insectPlague",
    "Thaw Stone": "greatFreeze",
    "Merino Wool Insulation": "heavyRains",
  };
  const FIRST_SEASON_WEEK_START_AT = Date.UTC(2024, 11, 16);
  function weatherSeasonAt(at) {
    const days = Math.floor((at - FIRST_SEASON_WEEK_START_AT) / 86400000);
    const weeks = Math.max(Math.floor(days / 7), 0);
    return ["spring", "summer", "autumn", "winter"][weeks % 4];
  }
  function weatherGuardianOutAt(game, startAt) {
    const guardian = WEATHER_GUARDIANS[weatherSeasonAt(startAt)];
    if (!guardian) return false;
    const placed = collectibleSurfaces(game).some(s =>
      (s?.[guardian] || []).some(p => p && p.coordinates !== undefined && (p.placedAt ?? 0) <= startAt));
    if (placed) return true;
    return (game?.boostHistory?.[guardian] || []).some(w =>
      Number.isFinite(w?.from) && Number.isFinite(w?.to) && w.from <= startAt && startAt < w.to);
  }
  function weatherIsCoveredByGuardian(game, event) {
    return Boolean(event?.name && event.name !== "heavyRains" && Number.isFinite(event.startAt) &&
      weatherGuardianOutAt(game, event.startAt));
  }
  function weatherEventsList(game) {
    if (game?.island?.type === "basic") return [];
    return Array.isArray(game?.weather?.forecast) ? game.weather.forecast : [];
  }
  function weatherFindUsedEvent(game, item, from, to, events) {
    const eventName = WEATHER_ITEM_EVENTS[item];
    if (!eventName) return undefined;
    return events.find(ev =>
      ev?.name === eventName && Number.isFinite(ev.startAt) && Number.isFinite(ev.endAt) &&
      ev.startAt < to && from < ev.endAt && !weatherIsCoveredByGuardian(game, ev));
  }
  function weatherItemUsedUntil(game, item, placement, events, now) {
    if (placement?.usedUntil !== undefined) return placement.usedUntil;
    if (!placement || placement.coordinates === undefined) return undefined;
    const from = Math.max(Number(placement.placedAt ?? 0), Number(placement.weatherCheckedUntil ?? 0));
    return weatherFindUsedEvent(game, item, from, now, events)?.endAt;
  }
  function weatherUnprotectedThreat(game, name, now = Date.now()) {
    const events = weatherEventsList(game);
    const event = events.find(ev =>
      ev?.name === name && Number.isFinite(ev.startAt) && Number.isFinite(ev.endAt) &&
      ev.startAt <= now && now < ev.endAt);
    if (!event || weatherIsCoveredByGuardian(game, event)) return null;
    const item = WEATHER_THREAT_ITEMS[name];
    if (item) {
      const covered = collectibleSurfaces(game).some(s =>
        (s?.[item] || []).some(p => {
          if (!p || p.coordinates === undefined) return false;
          const usedUntil = weatherItemUsedUntil(game, item, p, events, now);
          return usedUntil === undefined || usedUntil === event.endAt;
        }));
      if (covered) return null;
    }
    return event;
  }
  function isBuildingTornadoDisabled(game, name, id = undefined, now = Date.now()) {
    if (!game || !name) return false;
    const pick = game.weather?.tornado;
    if (!Array.isArray(pick?.buildings) || !pick.buildings.length) return false;
    const hasForecast = Array.isArray(game.weather?.forecast);
    if (hasForecast) {
      const active = weatherUnprotectedThreat(game, "tornado", now);
      if (!active || pick.startAt !== active.startAt) return false;
    } else {
      const calTornado = game.calendar?.tornado;
      if (calTornado && (calTornado.protected || new Date(calTornado.startedAt || 0).getTime() <= now - 86400000)) return false;
      if (!calTornado && (!pick.startAt || pick.startAt <= now - 86400000)) return false;
    }
    const copies = (game.buildings?.[name] || []).filter(b => id === undefined || b?.id === id);
    const placed = copies.filter(b => b?.coordinates !== undefined);
    const checked = id === undefined && placed.length > 0 ? placed : copies;
    return checked.length > 0 && checked.every(b =>
      pick.buildings.some(p => p?.name === name && p?.id === b?.id));
  }
  function weatherFloodWindows(game) {
    const events = weatherEventsList(game);
    const floods = events.filter(ev => ev?.name === "flood" && Number.isFinite(ev.startAt) && Number.isFinite(ev.endAt) && ev.endAt > ev.startAt);
    if (!floods.length) return [];
    const surfaces = collectibleSurfaces(game);
    const sandbagHistory = (game?.boostHistory?.Sandbag || []).filter(w => Number.isFinite(w?.from) && Number.isFinite(w?.to) && w.to > w.from);
    const placedSandbags = surfaces.flatMap(s => (s?.Sandbag || []).filter(p => p && p.coordinates !== undefined));
    const uncovered = [];
    for (const ev of floods) {
      if (weatherIsCoveredByGuardian(game, ev)) continue;
      const covers = [];
      for (const w of sandbagHistory) {
        const from = Math.max(ev.startAt, w.from), to = Math.min(ev.endAt, w.to);
        if (to > from) covers.push({ from, to, speed: 1 });
      }
      for (const p of placedSandbags) {
        const matched = p.usedUntil !== undefined
          ? p.usedUntil === ev.endAt
          : weatherFindUsedEvent(game, "Sandbag", Math.max(Number(p.placedAt ?? 0), Number(p.weatherCheckedUntil ?? 0)), Number.MAX_SAFE_INTEGER, events) === ev;
        if (!matched) continue;
        const from = Math.max(ev.startAt, Number(p.placedAt ?? 0));
        if (ev.endAt > from) covers.push({ from, to: ev.endAt, speed: 1 });
      }
      const mergedCovers = mergeBoostWindows(covers);
      let cursor = ev.startAt;
      for (const c of mergedCovers) {
        if (c.from > cursor) uncovered.push({ from: cursor, to: c.from, speed: 0.5 });
        cursor = Math.max(cursor, c.to);
      }
      if (cursor < ev.endAt) uncovered.push({ from: cursor, to: ev.endAt, speed: 0.5 });
    }
    return mergeBoostWindows(uncovered);
  }
  function mergeBoostWindows(windows) {
    const valid = (windows || []).filter(w => Number.isFinite(w?.from) && Number.isFinite(w?.to) && w.to > w.from);
    if (valid.length <= 1) return valid.map(w => ({ from: w.from, to: w.to, speed: w.speed }));
    const sorted = valid.map(w => ({ from: w.from, to: w.to, speed: w.speed })).sort((a, b) => a.from - b.from || a.to - b.to);
    const merged = [sorted[0]];
    for (let i = 1; i < sorted.length; i++) {
      const prev = merged[merged.length - 1], cur = sorted[i];
      if (cur.from <= prev.to) prev.to = Math.max(prev.to, cur.to);
      else merged.push(cur);
    }
    return merged;
  }
  const TOTEM_BOOST_NAMES = new Set(["Super Totem", "Time Warp Totem"]);
  function collectBoostWindows(game, speedMap, extra = []) {
    const windows = [...extra];
    const surfaces = collectibleSurfaces(game);
    const goldenPeriods = goldenShrinePeriods(game);
    const totemRaw = [];
    let totemSpeed = 2;
    for (const [name, speed] of Object.entries(speedMap)) {
      const dur = BOOST_EXPIRY_MS[name];
      if (!dur) continue;
      const isTotem = TOTEM_BOOST_NAMES.has(name);
      const bucket = isTotem ? totemRaw : [];
      if (isTotem) totemSpeed = speed;
      for (const s of surfaces) {
        for (const item of s[name] || []) {
          if (item?.coordinates === undefined && item?.removedAt === undefined) continue;
          if (!Number.isFinite(item?.createdAt)) continue;
          const exp = item.createdAt + dur + (item.extendedMs || 0);
          const to = item.removedAt !== undefined ? Math.min(exp, item.removedAt) : exp;
          if (to > item.createdAt) bucket.push({ from: item.createdAt, to, speed });
        }
      }
      for (const w of game?.boostHistory?.[name] || []) {
        if (w?.to > w?.from) bucket.push({ from: w.from, to: w.to, speed });
      }
      if (GOLDEN_SHRINE_BUFFS.has(name)) {
        for (const p of goldenPeriods) bucket.push({ from: p.from, to: p.to, speed });
      }
      if (!isTotem && bucket.length) windows.push(...mergeBoostWindows(bucket));
    }
    if (totemRaw.length) {
      windows.push(...mergeBoostWindows(totemRaw.map(w => ({ from: w.from, to: w.to, speed: totemSpeed }))));
    }
    return windows;
  }
  function workAccruedAt(startedAt, at, windows) {
    if (at <= startedAt) return 0;
    const clipped = windows.map(w => ({ from: Math.max(w.from, startedAt), to: w.to, speed: w.speed })).filter(w => w.to > w.from);
    if (!clipped.length) return at - startedAt;
    const bounds = [...new Set([startedAt, ...clipped.flatMap(w => [w.from, w.to])])].sort((a, b) => a - b);
    let work = 0;
    for (let i = 0; i < bounds.length - 1; i++) {
      const from = bounds[i], to = bounds[i + 1];
      if (at <= from) return work;
      const mid = (from + to) / 2;
      const speed = clipped.reduce((acc, w) => (w.from <= mid && mid < w.to ? acc * w.speed : acc), 1);
      work += (Math.min(at, to) - from) * speed;
      if (at <= to) return work;
    }
    const tail = bounds[bounds.length - 1];
    return at > tail ? work + (at - tail) : work;
  }
  function computeReadyAt(startedAt, baseDurationMs, windows) {
    if (baseDurationMs <= 0) return startedAt;
    const clipped = windows.map(w => ({ from: Math.max(w.from, startedAt), to: w.to, speed: w.speed })).filter(w => w.to > w.from);
    if (!clipped.length) return startedAt + baseDurationMs;
    const bounds = [...new Set([startedAt, ...clipped.flatMap(w => [w.from, w.to])])].sort((a, b) => a - b);
    let acc = 0;
    for (let i = 0; i < bounds.length - 1; i++) {
      const from = bounds[i], to = bounds[i + 1], mid = (from + to) / 2;
      const speed = clipped.reduce((s, w) => (w.from <= mid && mid < w.to ? s * w.speed : s), 1);
      const segWork = (to - from) * speed;
      if (acc + segWork >= baseDurationMs) return from + (baseDurationMs - acc) / speed;
      acc += segWork;
    }
    return bounds[bounds.length - 1] + (baseDurationMs - acc);
  }
  function phaserPlotWeatherLocked(id, plot, game, now) {
    const freezeEv = weatherUnprotectedThreat(game, "greatFreeze", now);
    if (freezeEv && game?.weather?.greatFreeze?.startAt === freezeEv.startAt &&
      Array.isArray(game.weather.greatFreeze.plotIds)) {
      return game.weather.greatFreeze.plotIds.includes(id) ||
        game.weather.greatFreeze.plotIds.includes(String(id));
    }
    if (weatherEventsList(game).some(ev =>
      ev?.name === "greatFreeze" && Number.isFinite(ev.startAt) && Number.isFinite(ev.endAt) &&
      ev.startAt <= now && now < ev.endAt)) {
      return false;
    }
    const cal = game?.calendar;
    if (!cal) return false;
    const active = ["tornado", "tsunami", "greatFreeze"].find(ev => {
      const e = cal[ev];
      return e?.startedAt && new Date(e.startedAt).getTime() > now - 86400000 && !e.protected;
    });
    if (!active) return false;
    const frozen = game.weather?.greatFreeze?.plotIds || game.calendar?.greatFreeze?.plotIds;
    if (active === "greatFreeze" && Array.isArray(frozen)) return frozen.includes(id) || frozen.includes(String(id));
    return Boolean(plot?.weather?.[active]);
  }
  function phaserPlotFertile(id, game, now = Date.now()) {
    const initial = game.island?.type === "basic" ? 17 : 18;
    const hasWell = (game.buildings?.["Water Well"] || []).some(b => b?.coordinates !== undefined);
    let effectiveLevel = Number(game.waterWell?.level || 1);
    if (Number(game.waterWell?.upgradeReadyAt || 0) > now) effectiveLevel = Math.max(0, effectiveLevel - 1);
    const supported = !hasWell ? initial : (effectiveLevel >= 4 ? Infinity : effectiveLevel * 8 + initial);
    const placedIds = Object.entries(game.crops || {})
      .filter(([, p]) => p && p.x !== undefined && p.y !== undefined)
      .sort(([, a], [, b]) => (Number(a.createdAt || 0) > Number(b.createdAt || 0) ? 1 : -1))
      .map(([plotId]) => plotId);
    const pos = placedIds.indexOf(String(id));
    return pos !== -1 && pos < supported;
  }
  let _lastCropDiagAt = 0;
  function phaserCropWindows(plot, game) {
    const extra = [];
    if (plot?.fertiliser?.name === "Rapid Root" || plot?.fertiliser?.name === "Sproutroot Surprise") {
      extra.push({ from: plot.fertiliser.fertilisedAt || 0, to: Number.MAX_SAFE_INTEGER, speed: 2 });
    }
    const powerHour = game.buffs?.["Power hour"];
    if (Number.isFinite(powerHour?.startedAt) && Number.isFinite(powerHour?.durationMS) && powerHour.durationMS > 0) {
      extra.push({ from: powerHour.startedAt, to: powerHour.startedAt + powerHour.durationMS, speed: 2 });
    }
    for (const w of game.boostHistory?.["Power hour"] || []) {
      if (w?.to > w?.from && w.from !== powerHour?.startedAt) extra.push({ from: w.from, to: w.to, speed: 2 });
    }
    const surfaces = collectibleSurfaces(game);
    const guardianNames = ["Spring Guardian", "Summer Guardian", "Autumn Guardian", "Winter Guardian"];
    const hasGuardian = guardianNames.some(g => surfaces.some(s => s?.[g]?.some(i => i?.coordinates)) || (game.boostHistory?.[g]?.length > 0));
    const hasShadeCloth = surfaces.some(s => s?.["Shade Cloth"]?.some(i => i?.coordinates)) || (game.boostHistory?.["Shade Cloth"]?.length > 0);
    const weatherForecast = Array.isArray(game.weather?.forecast) ? game.weather.forecast : [];
    const weatherSunshowers = weatherForecast.filter(ev => ev?.name === "sunshower" && Number.isFinite(ev.startAt) && Number.isFinite(ev.endAt) && ev.endAt > ev.startAt);
    for (const ev of weatherSunshowers) {
      const oneDay = ev.startAt >= ONE_DAY_WEATHER_FROM || (ev.endAt - ev.startAt) <= 86400000;
      const speed = oneDay
        ? (hasGuardian && hasShadeCloth ? 4 : (hasGuardian || hasShadeCloth ? 3 : 2))
        : (hasGuardian && hasShadeCloth ? 2 : (hasGuardian || hasShadeCloth ? 1.6 : 1.3));
      extra.push({ from: ev.startAt, to: ev.endAt, speed });
    }
    extra.push(...weatherFloodWindows(game));
    if (!weatherSunshowers.length) {
      const sunshowerAt = game.calendar?.sunshower?.startedAt;
      const sunHist = game.boostHistory?.Sunshower || [];
      const calSun = [];
      for (const w of sunHist) if (w?.to > w?.from) calSun.push({ from: w.from, to: w.to });
      if (Number.isFinite(sunshowerAt) && !sunHist.some(w => w?.from === sunshowerAt)) {
        const d = new Date(sunshowerAt);
        const endOfDay = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
        if (endOfDay > sunshowerAt) calSun.push({ from: sunshowerAt, to: endOfDay });
      }
      for (const w of calSun) {
        extra.push({ from: w.from, to: w.to, speed: 2 });
        if (hasGuardian) extra.push({ from: w.from, to: w.to, speed: 2 });
      }
    }
    return collectBoostWindows(game, {
      "Sparrow Shrine": 1.35, "Harvest Hourglass": 1.35, "Super Totem": 2, "Time Warp Totem": 2,
    }, extra);
  }
  function phaserCropReady(plot, game, now) {
    const crop = plot?.crop;
    if (!crop) return false;
    const baseMs = crop.baseDurationMs ?? (CROP_GROW_SECONDS[crop.name] || 60) * 1000;
    return workAccruedAt(crop.plantedAt, now, phaserCropWindows(plot, game)) >= baseMs;
  }
  function phaserFruitStage(patch, game, now) {
    const fruit = patch?.fruit;
    if (!fruit) return "Empty";
    if (Number(fruit.harvestsLeft || 0) <= 0) return "Dead";
    const startedAt = fruit.harvestedAt || fruit.plantedAt;
    const baseMs = fruit.baseDurationMs ?? (FRUIT_GROW_SECONDS[fruit.name] || 7200) * 1000;
    const extra = [
      ...(patch.fertiliser?.name === "Turbofruit Mix"
        ? [{ from: patch.fertiliser.fertilisedAt || 0, to: Number.MAX_SAFE_INTEGER, speed: 1.25 }] : []),
      ...weatherFloodWindows(game),
    ];
    const windows = collectBoostWindows(game, {
      "Super Totem": 2, "Time Warp Totem": 2, "Orchard Hourglass": 1.35, "Toucan Shrine": 1.35,
    }, extra);
    if (workAccruedAt(startedAt, now, windows) < baseMs) return fruit.harvestedAt ? "Replenishing" : "Seedling";
    return "Replenished";
  }
  function phaserTreeReadyAt(tree, game) {
    const baseMs = tree.wood?.baseDurationMs ?? 7200 * 1000;
    const windows = collectBoostWindows(game, {
      "Super Totem": 2, "Time Warp Totem": 2, "Timber Hourglass": 1.35, "Badger Shrine": 1.35,
    }, weatherFloodWindows(game));
    return computeReadyAt(Number(tree.wood?.choppedAt || 0), baseMs, windows);
  }
  function phaserStoneReadyAt(rock, game) {
    const baseMs = rock.stone?.baseDurationMs ?? 14400 * 1000;
    const windows = collectBoostWindows(game, {
      "Super Totem": 2, "Time Warp Totem": 2, "Ore Hourglass": 2, "Badger Shrine": 1.35,
    }, weatherFloodWindows(game));
    return computeReadyAt(Number(rock.stone?.minedAt || 0), baseMs, windows);
  }

  function clickHost(f) {
    for (let p = f.return, depth = 0; p && depth < 15; p = p.return, depth++) {
      if (p.stateNode instanceof HTMLElement && typeof p.memoizedProps?.onClick === "function")
        return p.stateNode;
    }
    return null;
  }

  function resourceID(f, table) {
    for (let p = f, depth = 0; p && depth < 20; p = p.return, depth++) {
      const id = p.memoizedProps?.id;
      if (id != null && Object.hasOwn(table || {}, id)) return String(id);
    }
    return null;
  }

  function fingerprint(resource) {
    return JSON.stringify(resource);
  }

  function recoveringTreeID(f, trees) {
    const p = f.memoizedProps;
    if (!Number.isFinite(p?.timeLeft) || p.timeLeft <= 0 || !p.island || !p.season)
      return null;
    const id = resourceID(f, trees), tree = id === null ? null : trees[id];
    if (!tree?.wood) return null;
    if (p.name === (tree.name ?? "Tree")) return id;
    if (p.name !== undefined) return null;
    const stack = f.child ? [f.child] : [];
    let visited = 0;
    while (stack.length && visited++ < 500) {
      const child = stack.pop(), src = child.memoizedProps?.src;
      if (typeof src === "string" && /\/resources\/(?:tree\/[^?#]*|[^/?#]*)stump[^/?#]*\.(png|webp)/i.test(src))
        return id;
      if (child.sibling) stack.push(child.sibling);
      if (child.child) stack.push(child.child);
    }
    return null;
  }

  function powerStatus(message) {
    const pStatus = uiEl("power-status");
    const text = `Power Skills: ${message}`;
    if (pStatus && pStatus.textContent !== text) pStatus.textContent = text;
  }

  function renderPowerSkills(skills, game = null, force = false) {
    const list = uiEl("power-skills-list");
    if (!list) return;
    const skillArr = Array.isArray(skills) ? skills : [];
    renderPowerSkills._lastSkills = skillArr;
    if (game) renderPowerSkills._lastGame = game;
    if (!force && ((typeof document !== "undefined" && document.hidden) ||
      (typeof isMinimized !== "undefined" && isMinimized) || uiEl("power-settings")?.hidden)) return;
    const unlockedSet = new Set(skillArr);
    const ordered = [
      ...SUPPORTED_POWER_SKILLS.filter(name => unlockedSet.has(name)),
      ...SUPPORTED_POWER_SKILLS.filter(name => !unlockedSet.has(name)),
    ];
    const structKey = ordered.map(name => `${name}:${unlockedSet.has(name) ? 1 : 0}`).join("|");
    if (structKey !== list.dataset.skills) {
      list.dataset.skills = structKey;
      list.replaceChildren(...ordered.map(name => {
        const unlocked = unlockedSet.has(name);
        const label = document.createElement("label");
        label.dataset.powerSkillCard = name;
        if (!unlocked) label.className = "ps-locked";
        const input = document.createElement("input");
        input.type = "checkbox";
        input.dataset.powerSkill = name;
        input.checked = unlocked && Boolean(powerSkillSelections[name]);
        input.disabled = !unlocked;
        if (unlocked) {
          input.addEventListener("change", () => {
            powerSkillSelections[name] = input.checked;
            saveSettings();
          });
        }
        const info = document.createElement("span");
        info.className = "ps-info";
        const title = document.createElement("span");
        title.className = "ps-name";
        title.textContent = name;
        const meta = document.createElement("span");
        meta.className = "ps-meta";
        info.append(title, meta);
        label.append(input, info);
        return label;
      }));
    }
    const refGame = game || renderPowerSkills._lastGame;
    const now = Date.now();
    for (const label of list.children || []) {
      const name = label.dataset?.powerSkillCard;
      const meta = label.querySelector?.(".ps-meta");
      if (!name || !meta) continue;
      let nextText = "Chưa mở khóa", nextCls = "ps-meta";
      if (unlockedSet.has(name)) {
        if (refGame && typeof powerReadyAt === "function") {
          const readyAt = powerReadyAt(refGame, name);
          if (readyAt <= now) {
            nextText = "Sẵn sàng";
            nextCls = "ps-meta ready";
          } else {
            const mins = Math.max(1, Math.ceil((readyAt - now) / 60000));
            const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
            nextText = d > 0 ? `Còn ${d}n ${h}g` : h > 0 ? `Còn ${h}g ${m}p` : `Còn ${m}p`;
            nextCls = "ps-meta cd";
          }
        } else {
          nextText = "Đã mở khóa";
        }
      }
      if (meta.textContent !== nextText) meta.textContent = nextText;
      if (meta.className !== nextCls) meta.className = nextCls;
    }
  }

  function clickableElement(el) {
    for (let node = el; node && node !== document.body; node = node.parentElement) {
      if (node.matches('[disabled],[aria-disabled="true"],[inert]')) return null;
      const key = Object.keys(node).find(k => k.startsWith("__reactProps$"));
      if (key && typeof node[key]?.onClick === "function") return node;
      if (node.matches('button,[role="button"]')) return node;
    }
    return null;
  }

  const seedControls = Object.fromEntries(["crop", "fruit"].map(kind => [kind, {
    selected: uiEl(`${kind}-seed`),
    fertilizer: uiEl(`${kind}-fertilizer`),
    status: uiEl(`${kind}-seed-status`),
    priorities: [1, 2, 3, 4].map(rank => ui.querySelector(rank === 2 ? `#${kind}-backup-seed` : `#${kind}-priority-${rank}`)),
  }]));
  const autoNextSeedControl = uiEl("auto-next-seed");
  function activeSeedPlan(kind, game) {
    const season = game?.season?.season;
    if (typeof seasonalPresets !== "undefined" && season && seasonalPresets[kind]?.[season]) {
      return seasonalPresets[kind][season];
    }
    const controls = seedControls[kind];
    const seeds = (controls.priorities || []).map(s => s?.value || "none");
    const legacyFert = controls.fertilizer?.value?.trim() || "none";
    const fertAllCtrl = uiEl(`${kind}-fert-all`);
    const fertCount = typeof fertAllCtrl?.checked === "boolean"
      ? (fertAllCtrl.checked ? 4 : 1)
      : (kind === "crop" ? (autoNextSeedControl.checked ? 4 : 1) : 1);
    const ferts = seeds.map((_, i) => (i < fertCount ? legacyFert : "none"));
    return { seeds, ferts };
  }
  function selectAvailableSeed(game) {
    for (const kind of ["crop", "fruit"]) {
      if (!enabled[kind]) continue;
      const controls = seedControls[kind];
      const select = controls.selected;
      const plan = activeSeedPlan(kind, game);
      const allowed = kind === "crop" ? seasonalCropSeeds(game.season?.season, game) : seasonalFruitSeeds(game);
      const ranks = autoNextSeedControl.checked ? [1, 2, 3, 4] : [1];
      const next = ranks.map(rank => plan.seeds[rank - 1] || "none")
        .find(seed => seed !== "none" && (!allowed || allowed.includes(seed)) && Number(game.inventory[seed] ?? 0) >= 1);
      const value = next || "";
      const seedStatus = controls.status;
      const message = next ? `Hạt đang dùng: ${next} · còn ${Number(game.inventory[next] ?? 0)}.`
        : ranks.map(rank => {
          const seed = plan.seeds[rank - 1] || "none";
          return seed === "none" ? null : `${seed}: ${Number(game.inventory[seed] ?? 0)}${allowed && !allowed.includes(seed) ? " (ngoài mùa/sự kiện)" : ""}`;
        }).filter(Boolean).join(" · ") || "Chưa chọn hạt.";
      if (seedStatus.textContent !== message) seedStatus.textContent = message;
      if (next && ![...select.options].some(option => option.value === next))
        select.append(new Option(next, next));
      if (select.value === value) continue;
      select.value = value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      log(next ? `Chọn ${next} theo thứ tự ưu tiên ${kind}.` : `Chưa có hạt ${kind} phù hợp trong 4 ô đã chọn; đang chờ.`);
    }
  }

  function scan(nodes = null) {
    const root = reactRoot();
    if (!root) throw new Error("Không tìm thấy React Fiber; adapter chưa tương thích.");
    nodes ??= fibers(root);
    const context = gameContext(nodes);
    const service = context?.gameService;
    const snapshot = service?.getSnapshot?.() ?? service?.state;
    const game = snapshot?.context?.state;
    if (!game?.inventory || !game.crops) throw new Error("Không đọc được trạng thái game.");
    syncCropSeason(game);
    selectAvailableSeed(game);
    syncSaltNodeStatus(game);
    if (typeof syncCraftingOptions === "function") syncCraftingOptions(game);

    const tables = { wood: game.trees, stone: game.stones, crop: game.crops, fruit: game.fruitPatches };
    const candidates = new Map();
    const recoveringTrees = new Map();
    const needsTreeRecovery = uiEl("power").checked;
    const waiting = new Set();
    const cropSeed = seedControls.crop.selected.value.trim();
    const cropPlan = typeof activeSeedPlan === "function" ? activeSeedPlan("crop", game) : {
      seeds: seedControls.crop.priorities.map(s => s.value),
      ferts: (() => {
        const f = seedControls.crop.fertilizer.value.trim();
        const c = uiEl("crop-fert-all");
        const n = typeof c?.checked === "boolean" ? (c.checked ? 4 : 1) : (autoNextSeedControl.checked ? 4 : 1);
        return [0, 1, 2, 3].map(i => i < n ? f : "none");
      })(),
    };
    const cropFertMap = new Map();
    for (let i = 0; i < cropPlan.seeds.length; i++) {
      const s = cropPlan.seeds[i], f = cropPlan.ferts[i];
      if (s && s !== "none" && f && f !== "none") {
        const name = s.replace(/ Seed$/, "");
        if (!cropFertMap.has(name)) cropFertMap.set(name, f);
      }
    }
    const fruitSeed = seedControls.fruit.selected.value.trim();
    const fruitPlan = typeof activeSeedPlan === "function" ? activeSeedPlan("fruit", game) : {
      seeds: (seedControls.fruit.priorities || []).map(s => s.value),
      ferts: (() => {
        const f = seedControls.fruit.fertilizer.value.trim();
        const c = uiEl("fruit-fert-all");
        const n = typeof c?.checked === "boolean" && seedControls.fruit.priorities?.length ? (c.checked ? 4 : 1) : 1;
        return [0, 1, 2, 3].map(i => i < n ? f : "none");
      })(),
    };
    const fruitFertMap = new Map();
    if (fruitPlan.seeds.length) {
      for (let i = 0; i < fruitPlan.seeds.length; i++) {
        const s = fruitPlan.seeds[i], f = fruitPlan.ferts[i];
        if (s && s !== "none" && f && f !== "none") {
          const name = s.replace(/ (Seed|Plant)$/, "");
          if (!fruitFertMap.has(name)) fruitFertMap.set(name, f);
        }
      }
    } else if (fruitSeed && seedControls.fruit.fertilizer?.value?.trim() && seedControls.fruit.fertilizer.value.trim() !== "none") {
      fruitFertMap.set(fruitSeed.replace(/ (Seed|Plant)$/, ""), seedControls.fruit.fertilizer.value.trim());
    }
    let requiredItem = null;
    const requireItem = item => {
      if (!item || item === "none") {
        waiting.add("Chưa chọn được hạt Fruit còn trong kho theo thứ tự ưu tiên.");
        return false;
      }
      if (Number(game.inventory[item] ?? 0) < 1) {
        waiting.add(`Hết ${item} trong kho.`);
        return false;
      }
      if (context.selectedItem !== item && typeof context.shortcutItem !== "function") {
        waiting.add(`Hãy chọn ${item} trên thanh công cụ game (đang chọn ${context.selectedItem || "trống"}).`);
        return false;
      }
      requiredItem = item;
      return true;
    };

    for (const f of nodes) {
      requiredItem = null;
      if (typeof f.type === "string") continue;
      const p = f.memoizedProps;
      if (!p || typeof p !== "object") continue;

      const treeID = needsTreeRecovery ? recoveringTreeID(f, game.trees) : null;
      if (treeID !== null) recoveringTrees.set(treeID, p.timeLeft);

      let kind, action, fruitHost;
      // FruitTree renders a host whose handler identifies the live growth stage.
      // Reuse that decision so boosts/cooldowns stay owned by the game.
      if (["plantTree", "harvestFruit", "removeTree", "fertilise"].every(key =>
        typeof p[key] === "function")) {
        const host = f.child;
        const handler = host?.memoizedProps?.onClick;
        fruitHost = host?.stateNode;
        if (handler === p.harvestFruit) { kind = "fruit"; action = "thu hoạch"; }
        else if (handler === p.removeTree) {
          if (!p.hasAxes) { if (enabled.fruit) waiting.add("Không đủ Axe để chặt cây trái đã hết lượt thu hoạch."); continue; }
          kind = "fruitStump"; action = "chặt gốc trái cây";
        } else if (handler === p.plantTree) {
          kind = "fruit";
          action = "trồng";
        } else if (handler === p.fertilise && !p.fertiliser &&
          fruitFertMap.size > 0) {
          kind = "fruit"; action = "bón phân fruit";
        }
      }
      if (enabled.wood && p.hasTool === false && "showHelper" in p && "touchCount" in p)
        waiting.add("Không đủ Axe để chặt cây gỗ.");
      if (p.hasTool === true && typeof p.touchCount === "number" && p.island && p.season) {
        if ("stoneRockName" in p) kind = "stone";
        else if ("id" in p && "showHelper" in p) kind = "wood";
        action = "khai thác";
      } else if ("cropName" in p && "stage" in p && p.island) {
        kind = "crop";
        const needsFertilizer = cropFertMap.size > 0;

        if (p.stage === "ready" && p.cropName) {
          action = "thu hoạch";
        } else if (!p.cropName && p.stage === undefined) {
          action = "trồng";
        } else if (p.cropName && ["seedling", "halfway", "almost"].includes(p.stage) && needsFertilizer) {
          action = "bón phân crop";
        }
      }

      if (!kind || !action) continue;
      if (!enabled[kind === "fruitStump" ? "fruit" : kind]) continue;
      const targetTable = kind === "fruitStump" ? game.fruitPatches : tables[kind];
      const id = resourceID(f, targetTable);
      const el = fruitHost || clickHost(f);
      if (id === null || !el) continue;

      const resource = targetTable[id];

      if (kind === "crop") {
        const seed = cropSeed;
        if (action === "trồng" && !seed) {
          const ranks = uiEl("auto-next-seed").checked ? [1, 2, 3, 4] : [1];
          const details = ranks.map(rank => {
            const name = cropPlan.seeds[rank - 1] || "none";
            return name === "none" ? null : `${name}: ${Number(game.inventory[name] ?? 0)}`;
          }).filter(Boolean);
          waiting.add(`Crop đang chờ hạt: ${details.join(", ") || "chưa chọn hạt"}.${ranks.length === 1 ? " Chế độ 1 → 4 đang tắt." : ""}`);
          continue;
        }

        if (action === "bón phân crop") {
          const fert = resource.crop ? cropFertMap.get(resource.crop.name) : null;
          if (!fert || resource.fertiliser || !requireItem(fert)) continue;
        }

        if (action === "trồng") {
          if (!seasonalCropSeeds(game.season?.season, game).includes(seed)) {
            waiting.add("Chưa có hạt Crop phù hợp mùa hiện tại.");
            continue;
          }
          if (resource.crop || !requireItem(seed)) continue;
        }
      }

      if (kind === "fruit") {
        const seed = fruitSeed;

        if (action === "bón phân fruit") {
          const fert = resource.fruit ? fruitFertMap.get(resource.fruit.name) : null;
          if (!fert || resource.fertiliser || !requireItem(fert)) continue;
        }

        if (action === "trồng") {
          if (resource.fruit || !requireItem(seed)) continue;
        }
      }

      const key = `${kind}:${id}`;
      // Several fibers can identify the same plot. Perform layout reads only
      // once, and only after inventory and growth checks have passed.
      if (candidates.has(key) || !visible(el)) continue;
      candidates.set(key, { key, kind, id, el, action, requiredItem, touchCount: p.touchCount, before: fingerprint(resource) });
    }
    const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
    const isPhaser = Boolean(bridge || (typeof document !== "undefined" && !document.getElementById("genesisBlock") && document.querySelector("canvas")));
    if (isPhaser) {
      const now = Date.now();
      const surfaces = [game.collectibles, game.home?.collectibles, game.interior?.ground?.collectibles, game.interior?.level_one?.collectibles].filter(Boolean);
      const hasBuilt = name => typeof hasBuiltCollectible === "function"
        ? hasBuiltCollectible(game, name, now)
        : surfaces.some(s => Array.isArray(s?.[name]) && s[name].some(item =>
            Boolean(item && item.coordinates !== undefined && item.coordinates !== null &&
              Number(item.readyAt ?? 0) <= now && !item.used)));
      if (enabled.crop) {
        const seed = cropSeed;
        const allowedCrops = seasonalCropSeeds(game.season?.season, game);
        for (const [id, plot] of Object.entries(game.crops || {})) {
          if (!Number.isFinite(plot?.x) || !Number.isFinite(plot?.y)) continue;
          if (phaserPlotWeatherLocked(id, plot, game, now)) continue;
          const key = `crop:${id}`;
          if (candidates.has(key)) continue;
          requiredItem = null;
          if (plot.crop) {
            const slotFert = cropFertMap.get(plot.crop.name);
            if (phaserCropReady(plot, game, now)) {
              candidates.set(key, {
                key, kind: "crop", id: String(id), action: "thu hoạch", phaser: true, bridge, service,
                event: { type: "crop.harvested", index: String(id) },
                before: fingerprint(plot),
              });
            } else if (slotFert && !plot.fertiliser && requireItem(slotFert)) {
              candidates.set(key, {
                key, kind: "crop", id: String(id), action: "bón phân crop", requiredItem, phaser: true, bridge, service,
                event: { type: "plot.fertilised", plotID: String(id), fertiliser: slotFert },
                before: fingerprint(plot),
              });
            }
          } else {
            if (!phaserPlotFertile(id, game, now)) continue;
            if (!seed) {
              const ranks = uiEl("auto-next-seed").checked ? [1, 2, 3, 4] : [1];
              const details = ranks.map(rank => {
                const name = cropPlan.seeds[rank - 1] || "none";
                return name === "none" ? null : `${name}: ${Number(game.inventory[name] ?? 0)}`;
              }).filter(Boolean);
              waiting.add(`Crop đang chờ hạt: ${details.join(", ") || "chưa chọn hạt"}.${ranks.length === 1 ? " Chế độ 1 → 4 đang tắt." : ""}`);
            } else if (!allowedCrops.includes(seed)) {
              waiting.add("Chưa có hạt Crop phù hợp mùa hiện tại.");
            } else if (requireItem(seed)) {
              candidates.set(key, {
                key, kind: "crop", id: String(id), action: "trồng", requiredItem, seedItem: seed, phaser: true, bridge, service,
                before: fingerprint(plot),
              });
            }
          }
        }
        if (![...candidates.values()].some(c => c.kind === "crop") && now - _lastCropDiagAt > 60000) {
          _lastCropDiagAt = now;
          const entries = Object.entries(game.crops || {}).filter(([, p]) => p?.crop);
          const sample = entries.map(([id, p]) => {
            const baseMs = p.crop.baseDurationMs ?? (CROP_GROW_SECONDS[p.crop.name] || 60) * 1000;
            const accrued = workAccruedAt(p.crop.plantedAt, now, phaserCropWindows(p, game));
            return { id, name: p.crop.name, leftS: Math.round((baseMs - accrued) / 1000), baseS: Math.round(baseMs / 1000), fert: p.fertiliser?.name || null, locked: phaserPlotWeatherLocked(id, p, game, now) };
          }).sort((a, b) => a.leftS - b.leftS).slice(0, 3);
          if (sample.length) console.info("[AutoBot] Crop scan (0 ready):", { totalPlots: Object.keys(game.crops || {}).length, bridge: Boolean(bridge), sample });
        }
      }
      if (enabled.fruit) {
        const seed = fruitSeed;
        const allowedFruits = seasonalFruitSeeds(game);
        const hasBeaver = hasBuilt("Foreman Beaver");
        const noAxeSkill = Boolean(game.bumpkin?.skills?.["No Axe No Worries"]);
        for (const [id, patch] of Object.entries(game.fruitPatches || {})) {
          if (!Number.isFinite(patch?.x) || !Number.isFinite(patch?.y)) continue;
          const stage = phaserFruitStage(patch, game, now);
          requiredItem = null;
          if (stage === "Replenished") {
            const key = `fruit:${id}`;
            if (!candidates.has(key)) candidates.set(key, {
              key, kind: "fruit", id: String(id), action: "thu hoạch", phaser: true, bridge, service,
              event: { type: "fruit.harvested", index: String(id) },
              before: fingerprint(patch),
            });
          } else if (stage === "Dead") {
            if (!hasBeaver && !noAxeSkill && Number(game.inventory?.Axe || 0) < 1) {
              waiting.add("Không đủ Axe để chặt cây trái đã hết lượt thu hoạch.");
              continue;
            }
            const key = `fruitStump:${id}`;
            if (!candidates.has(key)) candidates.set(key, {
              key, kind: "fruitStump", id: String(id), action: "chặt gốc trái cây", phaser: true, bridge, service,
              event: { type: "fruitTree.removed", index: String(id), selectedItem: "Axe" },
              before: fingerprint(patch),
            });
          } else if (stage === "Empty") {
            const key = `fruit:${id}`;
            if (seed && allowedFruits.includes(seed) && !candidates.has(key) && requireItem(seed)) candidates.set(key, {
              key, kind: "fruit", id: String(id), action: "trồng", requiredItem, phaser: true, bridge, service,
              event: { type: "fruit.planted", index: String(id), seed },
              before: fingerprint(patch),
            });
          } else if (!patch.fertiliser && patch.fruit?.name) {
            const slotFert = fruitFertMap.get(patch.fruit.name);
            if (slotFert && requireItem(slotFert)) {
              const key = `fruit:${id}`;
              if (!candidates.has(key)) candidates.set(key, {
                key, kind: "fruit", id: String(id), action: "bón phân fruit", requiredItem, phaser: true, bridge, service,
                event: { type: "fruitPatch.fertilised", patchID: String(id), fertiliser: slotFert },
                before: fingerprint(patch),
              });
            }
          }
        }
      }
      if (enabled.wood || needsTreeRecovery) {
        const hasBeaver = hasBuilt("Foreman Beaver");
        const hasLogger = Number(game.inventory?.Logger || 0) >= 1;
        for (const [id, tree] of Object.entries(game.trees || {})) {
          if (!Number.isFinite(tree?.x) || !Number.isFinite(tree?.y)) continue;
          const readyAt = phaserTreeReadyAt(tree, game);
          if (now <= readyAt) {
            if (needsTreeRecovery) recoveringTrees.set(String(id), Math.max(1, (readyAt - now) / 1000));
            continue;
          }
          if (!enabled.wood) continue;
          const reqAxe = hasBeaver ? 0 : (hasLogger ? 0.5 : 1) * (tree.multiplier ?? 1);
          if (Number(game.inventory?.Axe || 0) < reqAxe) {
            waiting.add("Không đủ Axe để chặt cây gỗ.");
            continue;
          }
          const key = `wood:${id}`;
          if (!candidates.has(key)) candidates.set(key, {
            key, kind: "wood", id: String(id), action: "khai thác", phaser: true, bridge, service,
            event: { type: "timber.chopped", index: String(id), item: "Axe" },
            before: fingerprint(tree),
          });
        }
      }
      if (enabled.stone) {
        for (const [id, rock] of Object.entries(game.stones || {})) {
          if (!Number.isFinite(rock?.x) || !Number.isFinite(rock?.y)) continue;
          if (now <= phaserStoneReadyAt(rock, game)) continue;
          const reqPick = rock.multiplier ?? 1;
          if (Number(game.inventory?.Pickaxe || 0) < reqPick) {
            waiting.add("Không đủ Pickaxe để đào đá.");
            continue;
          }
          const key = `stone:${id}`;
          if (!candidates.has(key)) candidates.set(key, {
            key, kind: "stone", id: String(id), action: "khai thác", phaser: true, bridge, service,
            event: { type: "stoneRock.mined", index: String(id) },
            before: fingerprint(rock),
          });
        }
      }
    }
    // Finish harvesting/planting the crop batch before switching to fertiliser.
    // Only actionable plots count, so unavailable seeds do not block fertilising.
    const cropPlantingPending = [...candidates.values()].some(candidate =>
      candidate.kind === "crop" && ["thu hoạch", "trồng"].includes(candidate.action));
    if (cropPlantingPending) {
      for (const [key, candidate] of candidates) {
        if (candidate.kind === "crop" && candidate.action === "bón phân crop") candidates.delete(key);
      }
    }
    return { candidates, tables, game, context, recoveringTrees, waiting: [...waiting], saveState: {
      playing: snapshot.matches?.("playing") === true,
      autosaving: snapshot.matches?.("autosaving") === true,
      unsaved: Array.isArray(snapshot.context?.actions) ? snapshot.context.actions.length : null,
    } };
  }

  function powerDialog() {
    const dialogs = [...document.querySelectorAll('[role="dialog"],[aria-modal="true"],.modal.show')]
      .filter(el => visible(el) && /Power Skills/.test(el.textContent || ""));
    if (dialogs.length === 1) return dialogs[0];
    // The game sometimes builds its pixel-art popup with ordinary divs.
    const titles = [...document.querySelectorAll("div,span,h1,h2,h3,h4,p")].filter(el =>
      visible(el) && /^(?:⚡\s*)?Power Skills$/.test(el.textContent?.trim() || "") &&
      ![...el.children].some(child => /^(?:⚡\s*)?Power Skills$/.test(child.textContent?.trim() || "")));
    for (const title of titles) {
      for (let node = title.parentElement; node && node !== document.body; node = node.parentElement) {
        const rect = node.getBoundingClientRect();
        if (rect.width >= 340 && rect.height >= 180 &&
          /\bUse\b/.test(node.textContent || "") &&
          SUPPORTED_POWER_SKILLS.some(name => (node.textContent || "").includes(name))) return node;
      }
    }
    return null;
  }

  function powerButton(dialog, text) {
    // React can split a label across nodes; CSS can change its displayed case.
    const normalize = value => (value || "").normalize("NFKC")
      .replace(/[\s\u200B-\u200D\uFEFF]+/g, "").toLowerCase();
    const target = normalize(text);
    const matches = el => normalize(el.textContent) === target;
    const available = el => visible(el) &&
      !el.closest('[disabled],[aria-disabled="true"],[inert]');
    const button = [...dialog.querySelectorAll('button,[role="button"]')].find(el =>
      available(el) && matches(el));
    if (button) return button;
    // The game's button may be a clickable div around a text label.
    return [...dialog.querySelectorAll("span,div,p,a")]
      .filter(el => matches(el) && available(el) &&
        ![...el.children].some(matches))
      .map(el => {
        const clickable = clickableElement(el);
        return clickable && dialog.contains(clickable) ? clickable : el;
      }).find(available);
  }

  function powerAlertVisible(icon, opener) {
    // Only open Power Skills when the orange ! badge is present.
    const a = icon.getBoundingClientRect(), b = opener.getBoundingClientRect();
    const r = b.width > a.width ? b : a;
    let scope = opener;
    for (let node = opener.parentElement, depth = 0; node && depth < 3; node = node.parentElement, depth++) {
      const x = node.getBoundingClientRect();
      if (x.width > 300 || x.height > 400) break;
      scope = node;
    }
    const nearBadge = el => {
      if (el === icon || el === opener || el.contains(icon) || !visible(el)) return false;
      const x = el.getBoundingClientRect();
      if (x.width < 4 || x.height < 8 || x.width > 24 || x.height > 35) return false;
      return x.left >= r.right - 13 && x.left <= r.right + 18 &&
        x.top >= r.top - 19 && x.top <= r.top + r.height * 0.32;
    };
    const isBadge = el => {
      if (!nearBadge(el)) return false;
      const label = [el.getAttribute("alt"), el.getAttribute("title"),
        el.getAttribute("aria-label"), el.getAttribute("src"),
        el.getAttribute("class")].filter(Boolean).join(" ");
      if (/exclamation|alert|notification|warning|badge|attention|indicator/i.test(label)) return true;
      if (!el.children.length && el.textContent?.trim() === "!") return true;
      const box = el.getBoundingClientRect();
      const image = getComputedStyle(el).backgroundImage;
      if (/exclamation|alert|notification|warning|badge/i.test(image)) return true;
      // Match the thin pixel-art sprite in the supplied screenshot, including
      // sprites rendered as CSS backgrounds instead of <img> elements.
      return box.width >= 6 && box.width <= 16 && box.height >= 12 && box.height <= 29 &&
        box.left >= r.right - 9 && box.top <= r.top + r.height * 0.23 &&
        (el.matches("img,svg") || image !== "none");
    };
    if ([...scope.querySelectorAll("img,svg,span,div,[aria-label],[title]")].some(isBadge)) return true;
    // Some game themes draw the indicator using ::before/::after.
    for (const node of [opener, opener.parentElement]) {
      if (!node) continue;
      for (const pseudo of ["::before", "::after"]) {
        const css = getComputedStyle(node, pseudo);
        if (/^['"]!['"]$/.test(css.content) ||
          /exclamation|alert|notification|warning|badge/i.test(`${css.content} ${css.backgroundImage}`)) return true;
      }
    }
    return false;
  }

  function powerOpener() {
    const isBottomLeft = el => {
      const r = el.getBoundingClientRect();
      return visible(el) && r.left < innerWidth * 0.18 && r.top > innerHeight * 0.48;
    };
    const namedImages = [...document.querySelectorAll("img")].filter(el =>
      /(?:lightning|power[-_ ]?skills?|skill[-_ ]?power|bolt)/i.test(
        [el.currentSrc, el.getAttribute("src"), el.alt, el.title].filter(Boolean).join(" ")) &&
      isBottomLeft(el));
    const namedButtons = [...new Set(namedImages.map(clickableElement)
      .filter(el => el && isBottomLeft(el) && hitPoint(el)))];
    if (namedButtons.length === 1) {
      const icon = namedImages.filter(el => clickableElement(el) === namedButtons[0])
        .sort((a, b) => {
          const x = a.getBoundingClientRect(), y = b.getBoundingClientRect();
          return y.width * y.height - x.width * x.height;
        })[0];
      return { icon, opener: namedButtons[0] };
    }
    if (namedButtons.length > 1) return null;

    // The left sidebar in the screenshot contains exactly four round buttons:
    // chat, Power Skills, fruit, world. The second is ⚡. This fallback is used
    // only when the icon image has no descriptive filename or alt text.
    const buttons = [...new Set([...document.querySelectorAll("img")]
      .filter(isBottomLeft).map(clickableElement).filter(el => {
        if (!el || !isBottomLeft(el) || !hitPoint(el)) return false;
        const r = el.getBoundingClientRect();
        return r.left < 90 && r.width >= 32 && r.width <= 80 &&
          r.height >= 32 && r.height <= 80;
      }))].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    if (buttons.length === 4) return { icon: buttons[1], opener: buttons[1] };
    // Fallback when new widgets (e.g. Year in Review) shift left-bar count: locate PowerSkillsButton via React fiber.
    for (const f of fibers(reactRoot())) {
      if (!/PowerSkillsButton/i.test(f.type?.displayName || f.type?.name || "")) continue;
      let stack = f.child ? [f.child] : [], seen = 0;
      while (stack.length && seen++ < 60) {
        const cur = stack.pop();
        const el = cur.stateNode;
        if (el instanceof HTMLElement && isBottomLeft(el) && hitPoint(el) &&
          (typeof cur.memoizedProps?.onClick === "function" || el.matches('button,[role="button"]'))) {
          const icon = el.querySelector("img") || el;
          return { icon, opener: el };
        }
        if (cur.sibling) stack.push(cur.sibling);
        if (cur.child) stack.push(cur.child);
      }
    }
    return null;
  }

  function powerCardState(dialog, skillName, sharedNodes = null) {
    // SkillBox is keyed by the skill name and exposes isSelected; neither
    // depends on viewport size, image filenames or card order.
    for (const f of (sharedNodes || fibers(reactRoot()))) {
      const p = f.memoizedProps;
      if (f.key !== skillName || typeof p?.isSelected !== "boolean" ||
        typeof p.onClick !== "function" || p.disabled || p.locked) continue;
      const stack = f.child ? [f.child] : [];
      while (stack.length) {
        const child = stack.pop();
        const el = child.stateNode;
        if (el instanceof HTMLElement && child.memoizedProps?.onClick === p.onClick &&
          dialog.contains(el) && visible(el)) return { el, selected: p.isSelected };
        if (child.sibling) stack.push(child.sibling);
        if (child.child) stack.push(child.child);
      }
    }
    return null;
  }

  function powerCard(dialog, skillName, sharedNodes = null) {
    const card = powerCardState(dialog, skillName, sharedNodes);
    if (card) return card.el;
    const slug = skillName.toLowerCase().replace(/[^a-z0-9]/g, "");
    const images = [...dialog.querySelectorAll("img")];
    const icon = images.find(el => {
      const label = [el.currentSrc, el.getAttribute("src"), el.getAttribute("alt"),
        el.getAttribute("title")].filter(Boolean).join(" ").toLowerCase().replace(/[^a-z0-9]/g, "");
      return label.includes(slug) && clickableElement(el);
    });
    if (icon) return clickableElement(icon);

    return null;
  }

  function selectedPowerSkill(dialog, skillName, sharedNodes = null) {
    const card = powerCardState(dialog, skillName, sharedNodes);
    if (card) return card.selected;
    return [...dialog.querySelectorAll("span,p,h1,h2,h3,h4,strong")].some(el =>
      visible(el) && el.textContent?.trim() === skillName && !clickableElement(el));
  }

  function powerCloseButton(dialog) {
    const r = dialog.getBoundingClientRect();
    const close = [...dialog.querySelectorAll("img,button,[role='button']")].find(el => {
      if (!visible(el)) return false;
      const b = el.getBoundingClientRect();
      const label = [el.getAttribute("src"), el.getAttribute("alt"),
        el.getAttribute("aria-label"), el.getAttribute("title"), el.textContent].filter(Boolean).join(" ");
      return b.left >= r.right - 95 && b.top <= r.top + 75 &&
        (/\bclose\b|\bcross\b|\bexit\b/i.test(label) || label.trim() === "×" || label.trim() === "X");
    });
    return clickableElement(close) || clickableElement([...dialog.querySelectorAll('img[alt="back"]')].find(visible));
  }

  function powerClick(el, action) {
    if (!el || !visible(el)) return false;
    return click({ el, key: "Power Skills", action });
  }

  function allTreesChopped(game, recoveringTrees) {
    const stats = treeBlitzRecoveryStats(game, recoveringTrees);
    return stats.count > 0 && stats.allRecovering && stats.avgRatio >= 0.75;
  }

  function placedEntries(table) {
    const entries = Object.entries(table || {});
    const hasCoords = entries.some(([, item]) => item && (Number.isFinite(item.x) || Number.isFinite(item.y)));
    return hasCoords ? entries.filter(([, item]) => Number.isFinite(item?.x) && Number.isFinite(item?.y)) : entries;
  }

  function treeRecoveryFullSeconds(tree, game) {
    const choppedAt = Number(tree?.wood?.choppedAt || 0);
    if (Number.isFinite(tree?.wood?.baseDurationMs) && choppedAt > 0) {
      if (typeof phaserTreeReadyAt === "function") {
        return Math.max(1, (phaserTreeReadyAt(tree, game) - choppedAt) / 1000);
      }
      if (typeof collectBoostWindows === "function" && typeof computeReadyAt === "function") {
        const w = collectBoostWindows(game, {
          "Super Totem": 2, "Time Warp Totem": 2, "Timber Hourglass": 1.35, "Badger Shrine": 1.35,
        });
        return Math.max(1, (computeReadyAt(choppedAt, Number(tree.wood.baseDurationMs), w) - choppedAt) / 1000);
      }
      return Math.max(1, Number(tree.wood.baseDurationMs) / 1000);
    }
    let totalSec = 7200;
    const hasBeaver = ["Apprentice Beaver", "Foreman Beaver"].some(name =>
      typeof hasBuiltCollectible === "function"
        ? hasBuiltCollectible(game, name)
        : [game?.collectibles, game?.home?.collectibles, game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles]
            .filter(Boolean).some(s => Array.isArray(s?.[name]) && s[name].some(item =>
              Boolean(item && item.coordinates !== undefined && item.coordinates !== null &&
                Number(item.readyAt ?? 0) <= Date.now() && !item.used)))
    );
    if (hasBeaver) totalSec *= 0.5;
    const tcVal = game?.bumpkin?.skills?.["Tree Charge"];
    if (tcVal) {
      const lvl = Math.max(1, Math.min(3, Number(tcVal) || 1));
      totalSec *= [0.9, 0.8, 0.7][Math.floor(lvl) - 1];
    }
    if (choppedAt > 0 && typeof collectBoostWindows === "function" && typeof computeReadyAt === "function") {
      const w = collectBoostWindows(game, {
        "Super Totem": 2, "Time Warp Totem": 2, "Timber Hourglass": 1.35, "Badger Shrine": 1.35,
      });
      return Math.max(1, (computeReadyAt(choppedAt, totalSec * 1000, w) - choppedAt) / 1000);
    }
    return totalSec;
  }

  function treeBlitzRecoveryStats(game, recoveringTrees) {
    const entries = placedEntries(game.trees);
    if (!entries.length) return { count: 0, allRecovering: false, avgRatio: 0 };
    let allRecovering = true, weightedRatio = 0, totalWeight = 0;
    for (const [id, tree] of entries) {
      const weight = Math.max(1, Number(tree?.multiplier) || 1);
      totalWeight += weight;
      const seconds = recoveringTrees.get(id);
      if (!Number.isFinite(seconds) || seconds <= 0) {
        allRecovering = false;
        continue;
      }
      const fullSec = treeRecoveryFullSeconds(tree, game);
      const ratio = fullSec > 0 ? Math.min(1, Math.max(0, seconds / fullSec)) : 0;
      weightedRatio += ratio * weight;
    }
    return {
      count: entries.length,
      allRecovering,
      avgRatio: totalWeight > 0 ? weightedRatio / totalWeight : 0,
    };
  }

  function powerReadyAt(game, name) {
    const cooldowns = {
      "Instant Growth": [72, 60, 48],
      "Tree Blitz": [24, 18, 12],
      "Salt Surge": [72, 60, 48],
      "Barnyard Rouse": [120, 96, 84],
      "Petal Blessed": [96, 84, 72],
      "Instant Gratification": [96, 84, 72],
      "Greenhouse Guru": [96, 84, 72],
      "Grease Lightning": [96, 84, 72],
    };
    const ranks = cooldowns[name] || [72, 60, 48];
    const level = Math.max(1, Math.min(3, Number(game.bumpkin?.skills?.[name]) || 1));
    const equipped = new Set([
      ...Object.values(game.bumpkin?.equipped || {}),
      ...Object.values(game.farmHands?.bumpkins || {}).flatMap(hand => Object.values(hand.equipped || {})),
    ]);
    let cooldown = ranks[Math.floor(level) - 1] * 60 * 60 * 1000;
    if (equipped.has("Luna's Crescent")) cooldown *= 0.5;
    if (equipped.has("Ascension Staff")) cooldown *= 0.9;
    return Number(game.bumpkin?.previousPowerUseAt?.[name] || 0) + cooldown;
  }

  function tickPower(game, candidates, recoveringTrees, sharedNodes = null) {
    const isSelectedSkill = name => powerSkillSelections[name] !== undefined
      ? Boolean(powerSkillSelections[name])
      : (name === "Instant Growth" || name === "Tree Blitz");
    const placedOf = table => {
      if (typeof placedEntries === "function") return placedEntries(table);
      const entries = Object.entries(table || {});
      const hasCoords = entries.some(([, item]) => item && (Number.isFinite(item.x) || Number.isFinite(item.y)));
      return hasCoords ? entries.filter(([, item]) => Number.isFinite(item?.x) && Number.isFinite(item?.y)) : entries;
    };
    const checkSkill = (name, now) => {
      switch (name) {
        case "Tree Blitz": {
          const hasReadyTree = [...candidates.values()].some(c => c.kind === "wood");
          const ok = enabled.wood && !saving && !hasReadyTree && allTreesChopped(game, recoveringTrees);
          if (ok) return { ok: true, reason: "" };
          const stats = typeof treeBlitzRecoveryStats === "function"
            ? treeBlitzRecoveryStats(game, recoveringTrees) : null;
          const pct = stats && stats.count > 0 ? Math.round(stats.avgRatio * 100) : null;
          if (!enabled.wood || saving || hasReadyTree || !stats || !stats.allRecovering) {
            return {
              ok: false,
              reason: pct !== null
                ? `Tree Blitz chờ chặt/lưu hết cây (TB hồi ${pct}%/75%).`
                : "Tree Blitz chờ chặt/lưu hết cây (TB hồi ≥ 75%).",
            };
          }
          return { ok: false, reason: `Tree Blitz chờ TB hồi đạt 75% (hiện tại ${pct}%/75%).` };
        }
        case "Instant Growth": {
          if (enabled.crop && [...candidates.values()].some(c => c.kind === "crop" && ["thu hoạch", "trồng"].includes(c.action))) {
            return { ok: false, reason: "Instant Growth chờ thu hoạch & trồng xong hết ô crop." };
          }
          if (!game.crops || typeof game.crops !== "object") return { ok: true, reason: "" };
          const plots = placedOf(game.crops);
          const hasGrowing = plots.some(([, p]) => p?.crop && (typeof phaserCropReady === "function" ? !phaserCropReady(p, game, now) : true));
          return { ok: hasGrowing, reason: hasGrowing ? "" : "Instant Growth chờ có cây hoa màu đang lớn." };
        }
        case "Salt Surge": {
          const nodes = Object.values(game.saltFarm?.nodes || game.saltNodes || {});
          if (!nodes.length) return { ok: false, reason: "Salt Surge: chưa mở khóa Salt Farm." };
          const isNodeReady = n => typeof saltNodeReady === "function"
            ? saltNodeReady(n, now)
            : (Number(n?.salt?.storedCharges || 0) > 0 || (Number.isFinite(Number(n?.salt?.nextChargeAt)) && Number(n.salt.nextChargeAt) <= now));
          const hasIdol = typeof hasBuiltCollectible === "function"
            ? hasBuiltCollectible(game, "Ascended Idol", now)
            : [game?.collectibles, game?.home?.collectibles, game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles]
                .filter(Boolean).some(s => Array.isArray(s?.["Ascended Idol"]) && s["Ascended Idol"].some(item =>
                  Boolean(item && item.coordinates !== undefined && item.coordinates !== null &&
                    Number(item.readyAt ?? 0) <= now && !item.used)));
          const saltNodeOn = Boolean((typeof enabled !== "undefined" && enabled.saltNode) || (typeof uiEl === "function" && uiEl("auto-salt-node")?.checked));
          const autoRake = saltNodeOn && (hasIdol || Number(game.inventory?.["Salt Rake"] || 0) >= 1);
          if (autoRake && nodes.some(isNodeReady)) {
            return { ok: false, reason: "Salt Surge chờ cào hết charge muối sẵn sàng." };
          }
          const lvl = Number(game.sculptures?.["Salt Sculpture"]?.level || 0);
          const maxCharges = 3 + (lvl >= 3 ? 1 : 0) + (lvl >= 6 ? 1 : 0);
          const needsCharge = nodes.some(n => {
            const stored = Number(n?.salt?.storedCharges || 0);
            const extra = Number.isFinite(Number(n?.salt?.nextChargeAt)) && Number(n.salt.nextChargeAt) <= now ? 1 : 0;
            return stored + extra < maxCharges;
          });
          return { ok: needsCharge, reason: needsCharge ? "" : "Salt Surge: tất cả mỏ muối đã đầy charge." };
        }
        case "Barnyard Rouse": {
          const animals = [
            ...Object.values(game.henHouse?.animals || {}),
            ...Object.values(game.barn?.animals || {}),
          ];
          if (!animals.length) return { ok: false, reason: "Barnyard Rouse: chưa có thú trong chuồng." };
          const awakeOf = a => typeof henAwakeAt === "function" ? henAwakeAt(a, game) : Number(a?.awakeAt || 0);
          if (!animals.some(a => awakeOf(a) >= now)) {
            return { ok: false, reason: "Barnyard Rouse: chưa có thú nào đang ngủ." };
          }
          const henAnimals = Object.values(game.henHouse?.animals || {});
          const autoHen = Boolean((typeof enabled !== "undefined" && enabled.hen) || (typeof uiEl === "function" && uiEl("auto-hen")?.checked));
          if (autoHen && henAnimals.some(a => awakeOf(a) < now && a.state !== "sick")) {
            return { ok: false, reason: "Barnyard Rouse chờ chăm xong thú đang thức." };
          }
          return { ok: true, reason: "" };
        }
        case "Petal Blessed": {
          const beds = placedOf(game.flowers?.flowerBeds);
          if (!beds.length) return { ok: false, reason: "Petal Blessed: chưa đặt luống hoa." };
          const fWindows = typeof collectBoostWindows === "function" ? collectBoostWindows(
            game,
            { "Blossom Hourglass": 1.35, "Moth Shrine": 1.35 },
            typeof weatherFloodWindows === "function" ? weatherFloodWindows(game) : []
          ) : [];
          const isFlowerReady = fl => {
            if (!fl) return false;
            if (fl.baseDurationMs === 0) return true;
            const seed = typeof FLOWER_RECIPES === "object" ? FLOWER_RECIPES[fl.name]?.seed : null;
            const days = typeof FLOWER_GROW_DAYS === "object" && seed ? (FLOWER_GROW_DAYS[seed] || 1) : 1;
            const baseMs = Number.isFinite(fl.baseDurationMs) ? fl.baseDurationMs : days * 86400 * 1000;
            const readyAt = typeof computeReadyAt === "function"
              ? computeReadyAt(Number(fl.plantedAt || 0), baseMs, fWindows)
              : Number(fl.plantedAt || 0) + baseMs;
            return now > readyAt;
          };
          const flowerOn = Boolean((typeof enabled !== "undefined" && enabled.flower) || (typeof uiEl === "function" && uiEl("auto-flower")?.checked));
          const autoFlower = flowerOn && typeof uiEl === "function" && Boolean(uiEl("auto-plant-flower")?.checked || uiEl("auto-harvest-flower")?.checked);
          if (autoFlower && beds.some(([, b]) => !b?.flower || isFlowerReady(b.flower))) {
            return { ok: false, reason: "Petal Blessed chờ thu & trồng kín luống hoa." };
          }
          const hasGrowing = beds.some(([, b]) => b?.flower && !isFlowerReady(b.flower));
          return { ok: hasGrowing, reason: hasGrowing ? "" : "Petal Blessed: chưa có hoa đang mọc." };
        }
        case "Instant Gratification": {
          const bNames = typeof COOKING_BUILDINGS === "object"
            ? Object.values(COOKING_BUILDINGS)
            : ["Fire Pit", "Kitchen", "Bakery", "Deli", "Smoothie Shack", "Fish Market"];
          const cooking = bNames.some(bn => {
            const b = game.buildings?.[bn]?.[0];
            return Boolean(b?.coordinates) && Array.isArray(b.crafting) &&
              b.crafting.some(item => Number(item?.readyAt || 0) > now);
          });
          return { ok: cooking, reason: cooking ? "" : "Instant Gratification: chưa có nhà bếp nào đang nấu." };
        }
        case "Greenhouse Guru": {
          const pots = Object.values(game.greenhouse?.pots || {});
          const ghGrowMs = { Rice: 32 * 3600000, Olive: 44 * 3600000, Grape: 12 * 3600000 };
          const growing = pots.some(pot => {
            const pl = pot?.plant;
            if (!pl || pl.baseDurationMs === 0) return false;
            const baseMs = Number.isFinite(pl.baseDurationMs) ? pl.baseDurationMs : (ghGrowMs[pl.name] || 12 * 3600000);
            if (typeof collectBoostWindows === "function" && typeof computeReadyAt === "function") {
              const speedMap = {
                "Super Totem": 2, "Time Warp Totem": 2, "Tortoise Shrine": 1.5,
                ...(pl.name === "Grape" ? { "Orchard Hourglass": 1.35 } : { "Harvest Hourglass": 1.35 }),
              };
              const extra = pot?.fertiliser?.name === "Greenhouse Glow" && Number.isFinite(pot.fertiliser.fertilisedAt)
                ? [{ from: pot.fertiliser.fertilisedAt, to: Number.MAX_SAFE_INTEGER, speed: 1.25 }] : [];
              const windows = collectBoostWindows(game, speedMap, extra);
              return computeReadyAt(Number(pl.plantedAt || 0), baseMs, windows) > now;
            }
            return Number(pl.plantedAt || 0) + baseMs > now;
          });
          return { ok: growing, reason: growing ? "" : "Greenhouse Guru: chưa có chậu Greenhouse đang trồng." };
        }
        case "Grease Lightning": {
          const reserves = placedOf(game.oilReserves);
          const oilWindows = typeof collectBoostWindows === "function"
            ? collectBoostWindows(
              game,
              { "Stag Shrine": 1.35 },
              typeof weatherFloodWindows === "function" ? weatherFloodWindows(game) : []
            ) : [];
          const refilling = reserves.some(([, r]) => {
            const oil = r?.oil;
            if (!oil) return false;
            const baseMs = oil.baseDurationMs ?? 20 * 3600 * 1000;
            const readyAt = typeof computeReadyAt === "function"
              ? computeReadyAt(Number(oil.drilledAt || 0), baseMs, oilWindows)
              : Number(oil.drilledAt || 0) + baseMs;
            return now <= readyAt;
          });
          return { ok: refilling, reason: refilling ? "" : "Grease Lightning: chưa có mỏ dầu đang hồi." };
        }
        default:
          return { ok: true, reason: "" };
      }
    };
    const getDispatcher = () => {
      const bridge = typeof gameBridge === "function" ? gameBridge(sharedNodes) : null;
      if (typeof bridge?.dispatch === "function") return evt => bridge.dispatch(evt);
      const service = typeof gameContext === "function" ? gameContext(sharedNodes)?.gameService : null;
      if (typeof service?.send === "function") return evt => service.send(evt);
      return null;
    };
    const unlockedSkills = SUPPORTED_POWER_SKILLS.filter(name =>
      Object.hasOwn(game.bumpkin?.skills || {}, name));
    renderPowerSkills(unlockedSkills, game);
    if (!power) {
      const now = Date.now();
      const chosenSkills = unlockedSkills.filter(isSelectedSkill);
      let firstBlocked = "";
      const selectedSkills = chosenSkills.filter(name => {
        const check = checkSkill(name, now);
        if (!check.ok && !firstBlocked) firstBlocked = check.reason;
        return check.ok;
      });
      const readySkills = selectedSkills.filter(name => powerReadyAt(game, name) <= now);
      let waiting = "";
      const powerCb = uiEl("power");
      if (!powerCb || !powerCb.checked) waiting = "đang tắt.";
      else if (!unlockedSkills.length) waiting = "chưa mở khóa skill nào.";
      else if (!chosenSkills.length) waiting = "chưa chọn skill nào để tự dùng.";
      else if (pending) waiting = "chờ xác nhận thao tác cuối.";
      else if (Date.now() < nextPowerCheck) waiting = "chờ lần kiểm tra tiếp theo.";
      else if (!selectedSkills.length) waiting = firstBlocked || "đang chờ điều kiện kích hoạt skill.";
      if (waiting) { powerStatus(waiting); return false; }
      if (!readySkills.length) {
        const minutes = Math.max(1, Math.ceil((Math.min(...selectedSkills.map(name => powerReadyAt(game, name))) - now) / 60000));
        powerStatus(`skill đã chọn đang hồi; còn ${Math.floor(minutes / 60)} giờ ${minutes % 60} phút.`);
        return false;
      }
      const dispatch = getDispatcher();
      if (dispatch) {
        const skillName = readySkills[0];
        try {
          dispatch({ type: "skill.used", skill: skillName });
          power = {
            mode: "direct", stage: "verify", started: Date.now(), skillName,
            beforeUses: { ...(game.bumpkin?.previousPowerUseAt || {}) },
          };
          powerStatus(`đang kích hoạt ${skillName}...`);
          return true;
        } catch (err) {
          log(`Power Skills (${skillName}): ${err?.message || err}`, "warn");
          nextPowerCheck = Date.now() + 15000;
          return false;
        }
      }
      nextPowerCheck = Date.now() + 2000;
      const target = powerOpener();
      if (!target) {
        powerStatus("chưa xác định được nút ⚡; chờ giao diện ổn định.");
        return false;
      }
      if (!powerAlertVisible(target.icon, target.opener)) {
        powerStatus("chưa có dấu ! trên nút ⚡; chưa có skill sẵn sàng.");
        return false;
      }
      power = { stage: "open", started: Date.now(), beforeUses: { ...(game.bumpkin.previousPowerUseAt || {}) },
        unlockedSkills, skills: readySkills,
        skillIndex: 0, skillName: "" };
      suspendDialogClosing();
      if (!powerClick(target.opener, "mở Power Skills")) {
        power = null;
        restoreDialogClosing();
      }
      return true;
    }
    const powerCb = uiEl("power");
    if (!powerCb || !powerCb.checked) {
      if (power.mode === "direct") {
        power = null;
        return false;
      }
      stop("Tự dùng Power Skills đã tắt; hãy đóng bảng skill.");
      return true;
    }
    if (power.mode === "direct") {
      const usedAt = game.bumpkin?.previousPowerUseAt?.[power.skillName] ?? 0;
      if (usedAt > (power.beforeUses[power.skillName] ?? 0)) {
        log(`Đã xác nhận dùng ${power.skillName}.`, "success");
        powerStatus(`đã kích hoạt ${power.skillName}.`);
        power = null;
        nextPowerCheck = Date.now() + 5000;
        pending = null;
        return true;
      }
      if (Date.now() - power.started > 6000) {
        log(`Power Skills: chưa xác nhận được ${power.skillName}; thử lại sau.`, "warn");
        power = null;
        nextPowerCheck = Date.now() + 15000;
        return false;
      }
      powerStatus(`đang xác nhận ${power.skillName}...`);
      return true;
    }
    const dialog = powerDialog();
    if (Date.now() - power.started > 15000) {
      if (power.stage === "close" || !dialog) {
        log("Power Skills: quá thời gian chờ; thử lại sau.", "warn");
        power = null;
        nextPowerCheck = Date.now() + 10000;
        return false;
      }
      if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
        log("Power Skills: quá thời gian chờ; tự phục hồi sau 60s.", "warn");
        const closeBtn = powerCloseButton(dialog);
        if (closeBtn) powerClick(closeBtn);
        if (typeof restoreDialogClosing === "function") restoreDialogClosing();
        power = null;
        nextPowerCheck = Date.now() + 60000;
        return false;
      }
      stop("Power Skills quá thời gian chờ; hãy kiểm tra bảng skill thủ công.");
      return true;
    }
    powerStatus(`đang xử lý bước ${power.stage}.`);
    const usedAt = game.bumpkin?.previousPowerUseAt?.[power.skillName] ?? 0;
    if (["confirm", "verify"].includes(power.stage) &&
      usedAt > (power.beforeUses[power.skillName] ?? 0)) {
      log(`Đã xác nhận dùng ${power.skillName}.`, "success");
      power.used = true;
      power.stage = "close";
    }
    if (power.stage === "closing") {
      if (!dialog) {
        nextPowerCheck = Date.now() + (power.used ? 10000 : 60000);
        power = null;
        restoreDialogClosing();
        pending = null;
      }
      return true;
    }
    if (power.stage === "close") {
      if (!dialog) {
        nextPowerCheck = Date.now() + (power.used ? 10000 : 60000);
        power = null;
        restoreDialogClosing();
        pending = null;
        return true;
      }
      if (powerClick(powerCloseButton(dialog), "đóng Power Skills")) power.stage = "closing";
      return true;
    }
    if (!dialog) return true;
    if (power.stage === "open") {
      while (power.skills[power.skillIndex] &&
        (!isSelectedSkill(power.skills[power.skillIndex]) ||
          powerReadyAt(game, power.skills[power.skillIndex]) > Date.now()))
        power.skillIndex++;
      power.skillName = power.skills[power.skillIndex] || "";
      const openCheck = power.skillName ? checkSkill(power.skillName, Date.now()) : { ok: true, reason: "" };
      if (!power.skillName) { power.stage = "close"; }
      else if (!openCheck.ok) {
        powerStatus(openCheck.reason || `Bỏ qua ${power.skillName}: chưa đủ điều kiện.`);
        power.skillIndex++;
      }
      else {
        const card = selectedPowerSkill(dialog, power.skillName, sharedNodes) ? true : powerCard(dialog, power.skillName, sharedNodes);
        if (card === true || (card && powerClick(card, `chọn ${power.skillName}`))) {
          power.stage = "selected";
          power.selectedAt = Date.now();
        } else {
          powerStatus(`chưa tìm thấy thẻ ${power.skillName} có thể bấm; hãy kiểm tra bảng skill.`);
        }
      }
      return true;
    }
    const skillName = power.skillName;
    if (!skillName) return true;
    if (["selected", "confirm"].includes(power.stage) && !isSelectedSkill(skillName)) {
      power.stage = "close";
      return true;
    }
    if (power.stage === "selected" && !selectedPowerSkill(dialog, skillName, sharedNodes)) {
      if (Date.now() - power.selectedAt >= 1800) {
        powerStatus(`không xác nhận được mục ${skillName}; bỏ qua.`);
        power.skillIndex++;
        power.stage = "open";
      }
      return true;
    }
    if (["selected", "confirm"].includes(power.stage)) {
      const recheck = checkSkill(skillName, Date.now());
      if (!recheck.ok) {
        powerStatus(`Bỏ qua ${skillName}: ${recheck.reason}`);
        power.skillIndex++;
        power.stage = "open";
      }
    }
    if (power.stage === "selected") {
      if (!/Power Skill Ready/.test(dialog.textContent)) {
        powerStatus(`${skillName} chưa sẵn sàng; thử skill đã chọn tiếp theo.`);
        power.skillIndex++;
        power.stage = "open";
      } else {
        const use = powerButton(dialog, "Use");
        if (use && !powerButton(dialog, "Cancel") && powerClick(use, `sử dụng ${skillName}`)) {
          power.stage = "confirm";
          power.confirmAt = Date.now();
        }
      }
    } else if (power.stage === "confirm") {
      if (/Power Skill Ready/.test(dialog.textContent) && powerButton(dialog, "Cancel") &&
        powerClick(powerButton(dialog, "Use"), `xác nhận ${skillName}`)) {
        power.stage = "verify";
      } else if (Date.now() - power.confirmAt >= 1500) {
        // Some skills activate immediately without a second confirmation dialog.
        power.stage = "verify";
      }
    }
    return true;
  }

  function hitPoint(el) {
    const r = el.getBoundingClientRect();
    for (const [fx, fy] of [[0.5, 0.5], [0.3, 0.6], [0.7, 0.6]]) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const hit = document.elementFromPoint(x, y);
      if (hit && (hit === el || el.contains(hit)) &&
        !hit.closest('[disabled],[aria-disabled="true"],[inert]')) return { x, y, hit };
    }
    return null;
  }

  function click(candidate) {
    if (candidate?.phaser) {
      if (waitForDialog() || !running) return false;
      const evt = candidate.event || (candidate.kind === "crop" && candidate.action === "trồng"
        ? { type: "seed.planted", index: String(candidate.id), item: candidate.seedItem || candidate.requiredItem, cropId: randomCropId() }
        : null);
      if (!evt) return false;
      const dispatch = typeof candidate.bridge?.dispatch === "function"
        ? (e => candidate.bridge.dispatch(e))
        : typeof candidate.service?.send === "function"
          ? (e => candidate.service.send(e))
          : null;
      if (!dispatch) return false;
      const toolOrItem = candidate.kind === "wood" || candidate.kind === "fruitStump"
        ? "Axe"
        : candidate.kind === "stone"
          ? "Pickaxe"
          : (candidate.seedItem || candidate.requiredItem || null);
      if (toolOrItem) candidate.bridge?.selectItem?.(toolOrItem);
      dispatch(evt);
      _snapTick = -1;
      lastClick = performance.now();
      log(`Đã gửi thao tác ${candidate.action}: ${candidate.key}; chờ xác nhận.`);
      return true;
    }
    const point = hitPoint(candidate.el);
    if (!point || waitForDialog()) return false;
    if (!simClick(point, null, () => {
      if (waitForDialog()) return false;
      if (!running || !point.hit.isConnected) {
        stop("Trạng thái thay đổi trong lúc tương tác.");
        return false;
      }
      return true;
    })) return false;
    lastClick = performance.now();
    log(`Đã gửi thao tác ${candidate.action}: ${candidate.key}; chờ xác nhận.`);
    return true;
  }

  function findSaveButtons() {
    const matches = [];
    const saveDoc = typeof pageDocument === "function" ? pageDocument() : document;
    for (const button of saveDoc.querySelectorAll('button,[role="button"],div.cursor-pointer')) {
      if (!visible(button) || button.closest('[disabled],[aria-disabled="true"],[inert]')) continue;
      const rect = button.getBoundingClientRect();
      if (rect.left <= innerWidth * 0.75 || rect.top <= innerHeight * 0.5 ||
        rect.width < 16 || rect.height < 16 || rect.width > 120 || rect.height > 120) continue;
      if (!button.querySelector("img")) continue;
      const key = Object.keys(button).find(name => name.startsWith("__reactProps$"));
      const handler = key && button[key]?.onClick;
      if (typeof handler !== "function") continue;
      const source = Function.prototype.toString.call(handler);
      // Inspect the UI handler only; never invoke it or climb to map containers.
      if (!/\.send\(\s*["']SAVE["']\s*\)/.test(source) || !hitPoint(button)) continue;
      matches.push(button);
    }
    return matches;
  }

  function tickSave(saveState, finishWoodRow = false) {
    if (tickSave._cooldownUntil && Date.now() < tickSave._cooldownUntil && !finishWoodRow) return false;
    // RoundButton is a div: disabled is represented by absence of cursor-pointer,
    // not a disabled attribute. Use its own icon and immediate button container.
    const buttons = findSaveButtons();
    const saveAvailable = buttons.length === 1;
    if (!saveAvailable && saveState.playing && saveState.unsaved === 0) {
      if (saving) log("Đã xác nhận game lưu xong.", "success");
      saving = null;
      tickSave._cooldownUntil = 0;
      return false;
    }
    if (!saving && (saveAvailable || saveState.unsaved > 0)) {
      saving = { started: Date.now(), clicked: false };
    }
    if (saveState.autosaving && !saveAvailable) return true;
    if (saving?.clicked) {
      if (Date.now() - saving.clickedAt < 5000 || !saveAvailable) return true;
      if (saving.attempts >= 3) {
        if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
          log("Save chưa xác nhận sau 3 lần; tự thử lại sau 60s.", "warn");
          saving = null;
          tickSave._cooldownUntil = Date.now() + 60000;
          return false;
        }
        stop("Đã bấm Save 3 lần nhưng chưa xác nhận lưu; kiểm tra kết nối/game rồi bấm Bật.");
        return true;
      }
      saving.clicked = false;
    }
    if (!saving || power) return finishWoodRow;
    if (saveAvailable && !waitForDialog() && running) {
      const point = hitPoint(buttons[0]);
      if (!point) return true;
      buttons[0].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true,
        composed: true, view: typeof unsafeWindow !== "undefined" ? unsafeWindow : window, clientX: point.x, clientY: point.y, button: 0 }));
      saving.clicked = true;
      saving.clickedAt = Date.now();
      saving.attempts = (saving.attempts || 0) + 1;
      log(`Đã chủ động bấm Save (lần ${saving.attempts}); chờ game xác nhận.`);
      return true;
    }
    if (!saveAvailable && saveState.playing && saveState.unsaved > 0 && !saveState.autosaving &&
      !waitForDialog() && running && Date.now() - saving.started > 4000) {
      const service = gameContext(fibers(reactRoot()))?.gameService;
      if (typeof service?.send === "function") {
        service.send({ type: "SAVE" });
        saving.clicked = true;
        saving.clickedAt = Date.now();
        saving.attempts = (saving.attempts || 0) + 1;
        log(`Đã gửi lệnh SAVE trực tiếp (lần ${saving.attempts}); chờ game xác nhận.`);
        return true;
      }
    }
    status.textContent = "Còn thay đổi chưa lưu; đang chờ nút Save trên giao diện có thể bấm.";
    return true;
  }

  function beginWoodRow(candidates, trees) {
    const ready = [...candidates.values()].filter(c => c.kind === "wood" &&
      Number.isFinite(trees[c.id]?.x) && Number.isFinite(trees[c.id]?.y));
    ready.sort((a, b) => trees[b.id].y - trees[a.id].y || trees[a.id].x - trees[b.id].x);
    if (!ready.length) return null;
    const y = trees[ready[0].id].y;
    return { y, ids: ready.filter(c => trees[c.id].y === y).map(c => c.id) };
  }

  const compostTypes = { "Compost Bin": "compost-bin", "Turbo Composter": "compost-turbo", "Premium Composter": "compost-premium" };
  const compostRetry = new Map();
  const compostBlocked = new Map();
  function requirementsAvailable(requirements, game) {
    return Object.entries(requirements.resources || {}).every(([name, amount]) =>
      Number(game.inventory?.[name] || 0) >= Number(amount)) &&
      Number(game.coins || 0) >= Number(requirements.coins || 0);
  }
  let saltNodeTask = null, nextSaltNodeCheck = 0;
  const saltNodeCooldown = new Map();
  function saltNodeFiberId(f, saltNodes) {
    for (let p = f, depth = 0; p && depth < 20; p = p.return, depth++) {
      const props = p.memoizedProps;
      for (const candidate of [props?.id, props?.nodeId, props?.saltNodeId, p.key]) {
        if (candidate != null && Object.hasOwn(saltNodes, candidate)) return String(candidate);
      }
    }
    return null;
  }
  function saltNodeReady(node, now = Date.now()) {
    const s = node?.salt;
    if (!s) return false;
    return Number(s.storedCharges || 0) > 0 ||
      (Number.isFinite(Number(s.nextChargeAt)) && Number(s.nextChargeAt) <= now);
  }
  function syncSaltNodeStatus(game, force = false) {
    const el = uiEl("salt-node-status");
    if (!el || !game) return;
    syncSaltNodeStatus._lastGame = game;
    if (!force && ((typeof document !== "undefined" && document.hidden) ||
      (typeof isMinimized !== "undefined" && isMinimized) || uiEl("salt-node-settings")?.hidden)) return;
    const saltNodes = game.saltFarm?.nodes || game.saltNodes;
    const rakes = Number(game.inventory?.["Salt Rake"] || 0);
    let nextText;
    if (!saltNodes || typeof saltNodes !== "object" || !Object.keys(saltNodes).length) {
      nextText = `Salt Nodes: chưa mở khóa · Salt Rake: ${rakes}.`;
    } else {
      const now = Date.now();
      const list = Object.values(saltNodes);
      const readyNodes = list.filter(n => saltNodeReady(n, now)).length;
      const nextTimes = list.map(n => Number(n?.salt?.nextChargeAt)).filter(t => Number.isFinite(t) && t > now);
      const nextStr = nextTimes.length ? new Date(Math.min(...nextTimes)).toLocaleTimeString("vi-VN") : "—";
      nextText = readyNodes > 0
        ? `Salt Nodes: ${readyNodes}/${list.length} ô sẵn sàng cào · Salt Rake: ${rakes}.`
        : `Salt Nodes: ${list.length} ô đang hồi (mốc tiếp: ${nextStr}) · Salt Rake: ${rakes}.`;
    }
    if (el.textContent !== nextText) el.textContent = nextText;
  }
  function findSaltNodeCandidate(game, nodes) {
    const saltNodes = game.saltFarm?.nodes || game.saltNodes;
    if (!saltNodes || typeof saltNodes !== "object") return null;
    const now = Date.now();
    const readyIds = Object.keys(saltNodes).filter(id =>
      (saltNodeCooldown.get(id) || 0) <= now && saltNodeReady(saltNodes[id], now));
    if (!readyIds.length) return null;
    for (const f of nodes) {
      const el = f.stateNode;
      const p = f.memoizedProps;
      if (!(el instanceof HTMLElement) || typeof p?.onClick !== "function") continue;
      const id = saltNodeFiberId(f, saltNodes);
      if (id === null || !readyIds.includes(id)) continue;
      let hasSaltAnc = false, blocked = false;
      for (let anc = f, depth = 0; anc && depth < 12; anc = anc.return, depth++) {
        const ap = anc.memoizedProps;
        if (ap?.charges !== undefined && Number(ap.charges) <= 0) { blocked = true; break; }
        if (ap?.canHarvest === false) { blocked = true; break; }
        if (ap?.salt || ap?.node?.salt ||
          /salt/i.test(`${ap?.name || ""} ${anc.type?.displayName || ""} ${anc.type?.name || ""}`))
          hasSaltAnc = true;
      }
      if (blocked || !visible(el) || !hitPoint(el)) continue;
      const imgs = [...el.querySelectorAll("img")];
      if (imgs.some(img => /salt[_-]?(?:node[_-]?)?0\b|empty/i.test(img.src))) continue;
      const hasSaltImg = imgs.some(img => /salt/i.test(`${img.src} ${img.alt}`) &&
        !/stone|rock|tree|wood|shed|sculpture|gnome|lick|rake/i.test(`${img.src} ${img.alt}`));
      if (!hasSaltAnc && !hasSaltImg) continue;
      return {
        key: `saltNode:${id}`, id, el, action: "cào muối",
        before: fingerprint(saltNodes[id]),
        beforeSalt: Number(game.inventory?.Salt || 0),
        sentAt: performance.now(),
      };
    }
    const board = document.getElementById("game-board");
    if (board) {
      for (const img of board.querySelectorAll("img")) {
        if (!visible(img)) continue;
        const label = `${img.src} ${img.alt}`;
        if (!/salt/i.test(label) || /stone|rock|tree|wood|shed|sculpture|gnome|lick|rake|bag|jar|salt[_-]?(?:node[_-]?)?0\b|empty/i.test(label)) continue;
        const el = clickableElement(img);
        if (!el || !board.contains(el) || !hitPoint(el)) continue;
        const key = img.src.split(/[?#]/)[0];
        if ((saltNodeCooldown.get(key) || 0) > now) continue;
        return {
          key: `saltNode:${key}`, id: null, cooldownKey: key, el, action: "cào muối",
          before: fingerprint(saltNodes),
          beforeSalt: Number(game.inventory?.Salt || 0),
          sentAt: performance.now(),
        };
      }
    }
    const bridge = gameBridge(nodes);
    const isPhaser = Boolean(bridge && (typeof document === "undefined" || !document.getElementById("genesisBlock")));
    if (isPhaser && readyIds.length) {
      const id = readyIds[0];
      return {
        key: `saltNode:${id}`, id, phaser: true, bridge, action: "cào muối",
        event: { type: "salt.harvested", id: String(id) },
        before: fingerprint(saltNodes[id]),
        beforeSalt: Number(game.inventory?.Salt || 0),
        sentAt: performance.now(),
      };
    }
    return null;
  }
  function tickSaltNode(game, nodes, saveState) {
    if (saltNodeTask) {
      const saltNodes = game.saltFarm?.nodes || game.saltNodes;
      const current = saltNodeTask.id != null ? saltNodes?.[saltNodeTask.id] : saltNodes;
      const changed = (current && fingerprint(current) !== saltNodeTask.before) ||
        Number(game.inventory?.Salt || 0) > saltNodeTask.beforeSalt;
      if (changed) {
        log(`Đã cào muối ở Salt Node${saltNodeTask.id != null ? ` ${saltNodeTask.id}` : ""}.`, "success");
        if (saveState.unsaved > 0 && !saving) saving = { started: Date.now(), clicked: false };
        saltNodeTask = null;
        nextSaltNodeCheck = Date.now() + 800;
        return false;
      }
      if (performance.now() - saltNodeTask.sentAt > 8000) {
        saltNodeCooldown.set(saltNodeTask.cooldownKey || saltNodeTask.id, Date.now() + 60000);
        saltNodeTask = null;
        nextSaltNodeCheck = Date.now() + 2000;
        return false;
      }
      status.textContent = `Đang chờ xác nhận cào muối Salt Node${saltNodeTask.id != null ? ` ${saltNodeTask.id}` : ""}...`;
      return true;
    }
    if (!enabled.saltNode || Date.now() < nextSaltNodeCheck ||
      activeKind || pending || preparedTarget || itemSelection || power || saving ||
      woodRow || saltTask || axeRestockTask || seedBuyTask || henTask || compostTask ||
      honeyTask || !saveState.playing || saveState.autosaving) return false;
    const hasIdol = typeof hasBuiltCollectible === "function"
      ? hasBuiltCollectible(game, "Ascended Idol")
      : [game?.collectibles, game?.home?.collectibles, game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles]
          .filter(Boolean).some(s => Array.isArray(s?.["Ascended Idol"]) && s["Ascended Idol"].some(item =>
            Boolean(item && item.coordinates !== undefined && item.coordinates !== null &&
              Number(item.readyAt ?? 0) <= Date.now() && !item.used)));
    if (!hasIdol && Number(game.inventory?.["Salt Rake"] || 0) < 1) return false;
    nextSaltNodeCheck = Date.now() + 5000;
    const candidate = findSaltNodeCandidate(game, nodes);
    if (!candidate) return false;
    if (candidate.phaser && !hasIdol) candidate.bridge?.selectItem?.("Salt Rake");
    if (click(candidate)) {
      saltNodeTask = candidate;
      return true;
    }
    return false;
  }

  let compostTask = null;
  let saltTask = null, nextSaltCheck = 0, agingRackCap = null;
  const saltDeferUntil = new Map();
  let saltFishSignature = null;
  function syncSaltFishOptions(game) {
    const sig = SALT_FISH_NAMES.map(name => Number(game.inventory?.[name] || 0)).join(",");
    if (sig === saltFishSignature) return;
    saltFishSignature = sig;
    for (let rank = 1; rank <= 4; rank++) {
      const select = uiEl(`salt-fish-${rank}`);
      if (!select) continue;
      const old = select.value;
      const available = SALT_FISH_NAMES;
      select.replaceChildren(new Option(`Cá ${rank}`, "none"), ...available.map(name => new Option(`${name} · ${Number(game.inventory?.[name] || 0)}`, name)));
      select.value = available.includes(old) ? old : "none";
      priorityRenderers.get(select)?.();
    }
  }
  function selectedSaltFish(game) {
    syncSaltFishOptions(game);
    const ager = Math.max(0, Math.min(3, Math.floor(Number(game.bumpkin?.skills?.Ager || 0))));
    const fishCost = ager ? ager + 1 : 1;
    for (let rank = 1; rank <= 4; rank++) {
      const fish = uiEl(`salt-fish-${rank}`)?.value;
      const amount = Number(uiEl(`salt-fish-amount-${rank}`)?.value || 0);
      const owned = Number(game.inventory?.[fish] || 0);
      if (fish && fish !== "none" && Number.isInteger(amount) && amount > 0 && owned >= fishCost)
        return { fish, amount: Math.min(amount, Math.floor(owned / fishCost)), rank };
    }
    return null;
  }
  function fermentationWork(game, now = Date.now()) {
    if (!uiEl("auto-fermentation")?.checked) return null;
    const placed = (game.buildings?.["Aging Shed"] || []).some(b => b.coordinates && Number(b.readyAt) <= now);
    const fermJobs = game.agingShed?.racks?.fermentation;
    if (!placed || !Array.isArray(fermJobs)) return null;
    if (fermJobs.some(job => Number(job.readyAt) <= now)) return { action: "Collect", rack: "fermentation" };
    const maxSlots = Math.max(1, Math.min(6, Number(game.agingShed?.level) || 1));
    const ager = Math.max(0, Math.min(3, Math.floor(Number(game.bumpkin?.skills?.Ager || 0))));
    const mult = ager ? ager + 1 : 1;
    for (let rank = 1; rank <= 4; rank++) {
      const recipe = uiEl(`ferm-recipe-${rank}`)?.value;
      const amount = Number(uiEl(`ferm-amount-${rank}`)?.value || 0);
      if (!recipe || recipe === "none" || !Number.isInteger(amount) || amount <= 0) continue;
      const def = FERMENTATION_RECIPES[recipe];
      if (!def) continue;
      const [timed, ingredients] = def;
      if (timed && fermJobs.length >= maxSlots) continue;
      const entries = Object.entries(ingredients);
      const hasAll = entries.every(([ing, qty]) => Number(game.inventory?.[ing] || 0) >= qty * mult);
      if (!hasAll) continue;
      const checkIng = entries[0]?.[0] || null;
      return {
        action: "Start", rack: "fermentation", recipe, rank, timed: Boolean(timed),
        checkIng, beforeIng: checkIng ? Number(game.inventory?.[checkIng] || 0) : 0,
      };
    }
    return null;
  }
  function saltWork(game, now = Date.now()) {
    const spiceJobs = game.agingShed?.racks?.spice;
    const agingJobs = game.agingShed?.racks?.aging || [];
    const placed = (game.buildings?.["Aging Shed"] || []).some(b => b.coordinates && Number(b.readyAt) <= now);
    if (!placed || !Array.isArray(spiceJobs)) return null;
    const readyAging = agingJobs.find(job => Number(job.readyAt) <= now);
    if (readyAging) return { action: "Collect", id: readyAging.id, rack: "aging" };
    const readySpice = spiceJobs.find(job => job.recipe === "Refined Salt" && Number(job.readyAt) <= now);
    if (readySpice) return { action: "Collect", id: readySpice.id };
    const slots = Math.max(1, Math.min(6, Number(game.agingShed.level) || 1));
    const agingCap = agingRackCap ? Math.min(slots, agingRackCap) : slots;
    const deferMap = typeof saltDeferUntil !== "undefined" ? saltDeferUntil : null;
    const fishEnabled = typeof ui === "undefined" || uiEl("auto-salt-fish")?.checked;
    const refinedEnabled = typeof ui === "undefined" || uiEl("auto-refined-salt")?.checked !== false;
    const isDeliverySalt = typeof deliverySaltRequest !== "undefined" && Boolean(deliverySaltRequest);
    if (isDeliverySalt) {
      const reqs = Array.isArray(deliverySaltRequest.requests)
        ? deliverySaltRequest.requests
        : [deliverySaltRequest];
      for (const req of reqs) {
        if (!req || req.collectOnly) continue;
        const rack = req.rack === "aging" ? "aging" : "spice";
        const recipe = req.recipe || (rack === "spice" ? "Refined Salt" : "");
        if (!recipe) continue;
        if (Number(req.needed) > 0 && req.item) {
          const owned = Number(game.inventory?.[req.item] || 0);
          const rackJobs = rack === "aging" ? agingJobs : spiceJobs;
          const queued = rackJobs.filter(j => (rack === "aging" ? j.fish : j.recipe) === recipe).length;
          if (owned + queued >= Number(req.needed)) continue;
        }
        if (!saltCanStartJob(game, rack, recipe, agingCap, now, deferMap)) continue;
        if (rack === "aging") {
          return { action: "Start", recipe, amount: 1, rank: null, rack: "aging", deliveryItem: req.item };
        }
        return { action: "Start", recipe, rack: "spice", deliveryItem: req.item };
      }
      return null;
    }
    const fish = fishEnabled && typeof selectedSaltFish === "function" ? selectedSaltFish(game) : null;
    if (fish && saltCanStartJob(game, "aging", fish.fish, agingCap, now, deferMap))
      return { action: "Start", recipe: fish.fish, amount: fish.amount, rank: fish.rank, rack: "aging" };
    const refinedAmtRaw = typeof uiEl === "function" ? String(uiEl("refined-salt-amount")?.value ?? "").trim() : "";
    const refinedQuotaOk = refinedAmtRaw === "" || (Number.isInteger(Number(refinedAmtRaw)) && Number(refinedAmtRaw) > 0);
    if (refinedEnabled && refinedQuotaOk && saltCanStartJob(game, "spice", "Refined Salt", agingCap, now, deferMap))
      return { action: "Start", recipe: "Refined Salt", rack: "spice" };
    return null;
  }
  function saltDeferKey(rack, recipe) {
    return `${rack === "aging" ? "aging" : "spice"}:${String(recipe || "Refined Salt")}`;
  }
  function saltIsDeferred(deferMap, rack, recipe, now = Date.now()) {
    if (!(deferMap instanceof Map)) return false;
    const until = Number(deferMap.get(saltDeferKey(rack, recipe)) || 0);
    return until > now;
  }
  const AGING_FISH_BASE_XP = {
    Anchovy: 80, Angelfish: 250, "Barred Knifejaw": 580, Blowfish: 170,
    "Blue Marlin": 200, Butterflyfish: 110, Clownfish: 210, Cobia: 310,
    Coelacanth: 410, "Football fish": 200, Halibut: 220, "Hammerhead shark": 750,
    "Horse Mackerel": 250, "Mahi Mahi": 200, "Moray Eel": 220, Muskellunge: 250,
    Napoleanfish: 180, Oarfish: 220, "Olive Flounder": 180, Parrotfish: 440,
    Porgy: 250, Ray: 430, "Red Snapper": 100, "Rock Blackfish": 320,
    "Saw Shark": 1920, "Sea Bass": 140, "Sea Horse": 240, Squid: 250,
    Sunfish: 200, Surgeonfish: 210, Tilapia: 190, Trout: 330,
    Tuna: 200, Walleye: 210, Weakfish: 210, "Whale Shark": 1370,
    "White Shark": 2000, "Zebra Turkeyfish": 220,
  };
  function agingSaltCost(fish, game) {
    const baseXP = AGING_FISH_BASE_XP[fish];
    const maxXP = baseXP
      ? (baseXP <= 200 ? baseXP * 3 : baseXP <= 330 ? baseXP * 4 : baseXP * 5)
      : 0;
    const baseCost = baseXP ? Math.round(maxXP / 50) : 1;
    const ager = Math.max(0, Math.min(3, Math.floor(Number(game?.bumpkin?.skills?.Ager || 0))));
    const mult = ager ? ager + 1 : 1;
    let cost = baseCost * mult;
    const hasSurferHair = Object.values(game?.bumpkin?.equipped || {}).includes("Surfer Hair") ||
      Object.values(game?.farmHands?.bumpkins || {}).some(h => Object.values(h?.equipped || {}).includes("Surfer Hair"));
    if (hasSurferHair) cost *= 0.5;
    return cost;
  }
  function saltCanStartJob(game, rack, recipe, agingCap = null, now = Date.now(), deferMap = null) {
    const placed = (game?.buildings?.["Aging Shed"] || []).some(b => b.coordinates && Number(b.readyAt) <= now);
    const spiceJobs = game?.agingShed?.racks?.spice;
    const agingJobs = game?.agingShed?.racks?.aging || [];
    if (!placed || !Array.isArray(spiceJobs) || !recipe) return false;
    const normRack = rack === "aging" ? "aging" : "spice";
    if (saltIsDeferred(deferMap, normRack, recipe, now)) return false;
    const slots = Math.max(1, Math.min(6, Number(game.agingShed?.level) || 1));
    const cap = agingCap ? Math.min(slots, agingCap) : slots;
    const ager = Math.max(0, Math.min(3, Math.floor(Number(game.bumpkin?.skills?.Ager || 0))));
    const mult = ager ? ager + 1 : 1;
    if (normRack === "aging") {
      if (agingJobs.length >= cap) return false;
      return Number(game.inventory?.[recipe] || 0) >= 1 * mult && Number(game.inventory?.Salt || 0) >= agingSaltCost(recipe, game);
    }
    if (spiceJobs.length >= slots) return false;
    return Number(game.inventory?.Salt || 0) >= 10 * mult;
  }
  function tickSalt(startGame = null, sharedNodes = null) {
    const isDeliverySalt = typeof deliverySaltRequest !== "undefined" && Boolean(deliverySaltRequest);
    const resolveSaltDispatch = (nodes, context) => {
      const service = context?.gameService;
      const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
      return bridge?.dispatch ? (evt => bridge.dispatch(evt)) : (service?.send ? (evt => service.send(evt)) : null);
    };
    const startSaltDirect = (work, game, dispatch) => {
      const now = Date.now();
      const rack = work.rack === "aging" ? "aging" : "spice";
      const recipe = work.recipe || (rack === "spice" ? "Refined Salt" : "");
      const rackJobs = game.agingShed?.racks?.[rack] || [];
      const jobId = work.action === "Start"
        ? (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10))
        : null;
      const evt = rack === "aging"
        ? (work.action === "Collect" ? { type: "agingRack.collected" } : { type: "agingRack.started", fish: recipe, slotId: jobId })
        : (work.action === "Collect" ? { type: "spiceRack.collected" } : { type: "spiceRack.started", recipe, jobId });
      try {
        dispatch(evt);
      } catch (err) {
        if (rack === "aging" && /slot/i.test(err?.message || "") && rackJobs.length > 0) {
          agingRackCap = rackJobs.length;
        }
        const nextReady = rackJobs.map(j => Number(j.readyAt)).filter(t => Number.isFinite(t) && t > now);
        const deferAt = nextReady.length ? Math.min(...nextReady) + 1000 : now + 60000;
        if (work.action === "Start" && typeof saltDeferUntil !== "undefined") {
          saltDeferUntil.set(saltDeferKey(rack, recipe), deferAt);
        }
        if (work.deliveryItem && typeof deliveryCookBlocked !== "undefined") {
          deliveryCookBlocked.set(work.deliveryItem, deferAt);
        }
        log(`${rack === "aging" ? "Aging cá" : "Refined Salt"}: gửi lệnh trực tiếp thất bại (${err?.message || "lỗi"}); hoãn ${recipe || work.action}.`, "warn");
        saltTask = null;
        if (typeof deliverySaltRequest !== "undefined" && deliverySaltRequest && !saltWork(game)) {
          deliverySaltRequest = null;
        }
        nextSaltCheck = now + 3000;
        return false;
      }
      saltTask = { ...work, rack, recipe, stage: "direct", jobId, before: rackJobs.map(j => j.id), at: now };
      if (typeof _snapTick === "number") _snapTick = -1;
      return true;
    };
    if (!saltTask) {
      if (!startGame || (!uiEl("auto-salt").checked && !isDeliverySalt) || Date.now() < nextSaltCheck ||
        activeKind || pending || preparedTarget || itemSelection || saving || power || henTask ||
        compostTask || honeyTask || seedBuyTask || axeRestockTask) return false;
      if (typeof isBuildingTornadoDisabled === "function" &&
        isBuildingTornadoDisabled(startGame, "Aging Shed", undefined, Date.now())) {
        const lbl = uiEl("ferm-status");
        if (lbl) lbl.textContent = "Aging Shed đang bị khóa bởi bão Tornado.";
        nextSaltCheck = Date.now() + 15000;
        return false;
      }
      const ferm = !isDeliverySalt && typeof fermentationWork === "function" ? fermentationWork(startGame) : null;
      if (ferm) {
        const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
        const dispatch = resolveSaltDispatch(nodes, context);
        if (dispatch) {
          const now = Date.now();
          const jobId = ferm.action === "Start"
            ? (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10))
            : null;
          const before = (startGame.agingShed?.racks?.fermentation || []).map(j => j.id);
          saltTask = { ...ferm, stage: "ferm", jobId, before, at: now };
          dispatch(ferm.action === "Collect"
            ? { type: "fermentation.collected" }
            : { type: "fermentation.started", recipe: ferm.recipe, jobId });
          if (typeof _snapTick === "number") _snapTick = -1;
          const lbl = uiEl("ferm-status");
          if (lbl) lbl.textContent = ferm.action === "Collect" ? "Fermentation: đang thu mẻ chín..." : `Fermentation: đang lên men ${ferm.recipe}...`;
          return true;
        }
      }
      const work = saltWork(startGame);
      if (!work) return false;
      const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
      const dispatch = resolveSaltDispatch(nodes, context);
      if (dispatch) {
        return startSaltDirect(work, startGame, dispatch);
      }
      saltTask = { ...work, stage: "open", at: Date.now() };
    }
    const task = saltTask, snapshot = errorDialogSnapshot();
    if (taskGuardCaptcha(task, snapshot.blocked)) return true;
    if (task.stage === "direct") {
      const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
      const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
      const game = state?.context?.state;
      if (!game || !state.matches?.("playing")) return true;
      const rack = task.rack === "aging" ? "aging" : "spice";
      const directTimeout = taskEvaluateTimeout(task, Date.now(), {
        timeoutMs: 15000,
        hasPendingAction: true,
        autoRecover: typeof uiEl === "function" && Boolean(uiEl("auto-recover")?.checked),
      });
      if (directTimeout.action !== "none") {
        if (directTimeout.action === "recover" || directTimeout.action === "recover-keep-pending") {
          if (task.action === "Start" && typeof saltDeferUntil !== "undefined") {
            saltDeferUntil.set(saltDeferKey(rack, task.recipe || "Refined Salt"), Date.now() + directTimeout.deferMs);
          }
          if (task.deliveryItem && typeof deliveryCookBlocked !== "undefined") {
            deliveryCookBlocked.set(task.deliveryItem, Date.now() + 60000);
          }
          if (typeof deliverySaltRequest !== "undefined" && deliverySaltRequest) deliverySaltRequest = null;
          saltTask = null;
          log(`${rack === "aging" ? "Aging cá" : "Refined Salt"}: quá thời gian xác nhận trực tiếp (${task.action}); tự phục hồi sau 30s.`, "warn");
          nextSaltCheck = Date.now() + directTimeout.deferMs;
          return false;
        }
        saltTask = null;
        stop(`${rack === "aging" ? "Aging cá" : "Refined Salt"}: chưa xác nhận ${task.action}; đã dừng để tránh gửi lặp.`);
        return true;
      }
      const rackJobs = game.agingShed?.racks?.[rack] || [];
      const confirmed = task.action === "Collect"
        ? (!rackJobs.some(j => j.id === task.id) && !rackJobs.some(j => Number(j.readyAt) <= task.at))
        : rackJobs.some(j => j.id === task.jobId || ((rack === "aging" ? j.fish : j.recipe) === (task.recipe || "Refined Salt") && !task.before.includes(j.id)));
      if (!confirmed) return true;
      if (task.action === "Start" && rack === "aging" && Number.isInteger(task.rank)) {
        const amount = uiEl(`salt-fish-amount-${task.rank}`);
        const fish = uiEl(`salt-fish-${task.rank}`);
        if (amount && fish?.value === task.recipe) {
          amount.value = String(Math.max(0, Number(amount.value || 0) - 1));
          saveSettings();
        }
      } else if (task.action === "Start" && rack === "spice" &&
        (task.recipe || "Refined Salt") === "Refined Salt" && !task.deliveryItem) {
        const rAmt = uiEl("refined-salt-amount");
        if (rAmt && String(rAmt.value ?? "").trim() !== "") {
          const cur = Number(rAmt.value);
          if (Number.isInteger(cur) && cur > 0) {
            rAmt.value = String(cur - 1);
            saveSettings();
          }
        }
      }
      log(`${rack === "aging" ? "Aging cá" : "Refined Salt"}: đã xác nhận ${task.action}.`, "success");
      saltTask = null;
      const saltActive = uiEl("auto-salt")?.checked || isDeliverySalt;
      const nextWork = saltActive ? saltWork(game) : null;
      if (nextWork) {
        const dispatch = resolveSaltDispatch(nodes, context);
        if (dispatch) return startSaltDirect(nextWork, game, dispatch);
      }
      if (state.context?.actions?.length && !saving) saving = { started: Date.now(), clicked: false };
      if (typeof deliverySaltRequest !== "undefined" && deliverySaltRequest) deliverySaltRequest = null;
      nextSaltCheck = Date.now() + 3000;
      return true;
    }
    if (task.stage === "ferm") {
      const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
      const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
      const game = state?.context?.state;
      if (!game || !state.matches?.("playing")) return true;
      const fermTimeout = taskEvaluateTimeout(task, Date.now(), {
        timeoutMs: 15000,
        hasPendingAction: true,
        autoRecover: typeof uiEl === "function" && Boolean(uiEl("auto-recover")?.checked),
      });
      if (fermTimeout.action !== "none") {
        saltTask = null;
        if (fermTimeout.action === "recover" || fermTimeout.action === "recover-keep-pending") {
          log(`Fermentation: quá thời gian xác nhận ${task.action === "Collect" ? "thu mẻ chín" : task.recipe}; tự phục hồi sau 30s.`, "warn");
          nextSaltCheck = Date.now() + fermTimeout.deferMs;
          return false;
        }
        stop(`Fermentation: chưa xác nhận ${task.action === "Collect" ? "thu mẻ chín" : task.recipe}; đã dừng để tránh gửi lặp.`);
        return true;
      }
      const fermJobs = game.agingShed?.racks?.fermentation || [];
      const confirmed = task.action === "Collect"
        ? !fermJobs.some(j => Number(j.readyAt) <= task.at)
        : task.timed
          ? fermJobs.some(j => j.id === task.jobId || (j.recipe === task.recipe && !task.before.includes(j.id)))
          : (task.checkIng ? Number(game.inventory?.[task.checkIng] || 0) < task.beforeIng : true);
      if (!confirmed) return true;
      if (task.action === "Start" && Number.isInteger(task.rank)) {
        const amtEl = uiEl(`ferm-amount-${task.rank}`);
        const recEl = uiEl(`ferm-recipe-${task.rank}`);
        if (amtEl && recEl?.value === task.recipe) {
          amtEl.value = String(Math.max(0, Number(amtEl.value || 0) - 1));
          saveSettings();
        }
      }
      log(task.action === "Collect" ? "Fermentation: đã thu mẻ chín." : `Fermentation: đã bắt đầu ${task.recipe}.`, "success");
      const lbl = uiEl("ferm-status");
      if (lbl) lbl.textContent = task.action === "Collect" ? "Fermentation: đã thu mẻ chín." : `Fermentation: xong lượt ${task.recipe}.`;
      saltTask = null;
      const nextFerm = uiEl("auto-salt").checked && typeof fermentationWork === "function" ? fermentationWork(game) : null;
      if (nextFerm) {
        const service = context?.gameService;
        const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
        const dispatch = bridge?.dispatch ? (evt => bridge.dispatch(evt)) : (service ? evt => service.send(evt) : null);
        if (dispatch) {
          const now = Date.now();
          const jobId = nextFerm.action === "Start"
            ? (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10))
            : null;
          saltTask = { ...nextFerm, stage: "ferm", jobId, before: fermJobs.map(j => j.id), at: now };
          dispatch(nextFerm.action === "Collect"
            ? { type: "fermentation.collected" }
            : { type: "fermentation.started", recipe: nextFerm.recipe, jobId });
          if (typeof _snapTick === "number") _snapTick = -1;
          return true;
        }
      }
      if (state.context?.actions?.length && !saving) saving = { started: Date.now(), clicked: false };
      nextSaltCheck = Date.now() + 3000;
      return true;
    }
    if (snapshot.dialogs.length > 1) { task.at = Date.now(); return true; }
    const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
    const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
    const game = state?.context?.state;
    if (!game || !state.matches?.("playing")) return true;
    const jobs = game.agingShed?.racks?.[task.rack || "spice"] || [];
    const dialog = (task.dialog && snapshot.dialogs.includes(task.dialog)) ? task.dialog : snapshot.dialogs[0];
    const saltPending = task.stage === "verify" && Boolean(dialog);
    const saltTimeout = taskEvaluateTimeout(task, Date.now(), {
      timeoutMs: 20000,
      hasPendingAction: saltPending,
      autoRecover: (typeof uiEl === "function" && Boolean(uiEl("auto-recover")?.checked)) || !saltPending,
    });
    if (saltTimeout.action !== "none") {
      if (saltTimeout.action === "recover" || saltTimeout.action === "recover-keep-pending") {
        log(saltTimeout.action === "recover-keep-pending"
          ? "Aging Shed: quá thời gian xác nhận; đóng hộp thoại và tự phục hồi sau 30s."
          : `Aging Shed: quá thời gian ở bước ${task.stage}; thử lại sau 30s.`, "warn");
        if (dialog) {
          const icons = [...dialog.querySelectorAll("img")].filter(el => /close|cross/i.test(`${el.getAttribute("src")} ${el.alt}`))
            .map(clickableElement).filter(el => el && hitPoint(el));
          const close = powerCloseButton(dialog) || ([...new Set(icons)].length === 1 ? icons[0] : null);
          if (close) compostClick(close);
        }
        if (task.deliveryItem && typeof deliveryCookBlocked !== "undefined") deliveryCookBlocked.set(task.deliveryItem, Date.now() + 60000);
        if (typeof deliverySaltRequest !== "undefined" && deliverySaltRequest) deliverySaltRequest = null;
        saltTask = null;
        nextSaltCheck = Date.now() + saltTimeout.deferMs;
        return false;
      }
      stop("Aging Shed: chưa xác nhận thao tác; hãy kiểm tra cửa sổ Spice."); return true;
    }
    const keyed = key => nodes.find(node => {
      if (!(node.stateNode instanceof HTMLElement) || !dialog?.contains(node.stateNode) ||
        typeof node.memoizedProps?.onClick !== "function") return false;
      for (let p = node; p; p = p.return) if (p.key === key || p.key?.endsWith(`$${key}`)) return true;
      return false;
    })?.stateNode;
    const send = (el, stage) => {
      if (el && compostClick(el)) { taskAdvance(task, stage); return true; }
      return false;
    };
    if (task.stage === "open") {
      if (dialog) { saltTask = null; nextSaltCheck = Date.now() + 10000; return false; }
      const host = nodes.find(node => {
        if (!(node.stateNode instanceof HTMLElement) || typeof node.memoizedProps?.onClick !== "function") return false;
        for (let p = node.return, depth = 0; p && depth < 6; p = p.return, depth++)
          if (p.memoizedProps?.name === "Aging Shed") return true;
        return false;
      })?.stateNode;
      if (host) send(host, "tab");
      else if (openPhaserModal(nodes, "agingShed")) { task.stage = "tab"; task.at = Date.now(); }
      return true;
    }
    if (task.stage === "close") {
      if (!dialog) {
        if (state.context.actions?.length && !saving) saving = { started: Date.now(), clicked: false };
        const defer = task.deferUntil;
        if (typeof deliverySaltRequest !== "undefined" && deliverySaltRequest) deliverySaltRequest = null;
        saltTask = null; nextSaltCheck = defer || (Date.now() + 3000); return true;
      }
      if (dialog !== task.dialog || task.closeSent) return true;
      const icons = [...dialog.querySelectorAll("img")].filter(el => /close|cross/i.test(`${el.getAttribute("src")} ${el.alt}`))
        .map(clickableElement).filter(el => el && hitPoint(el));
      const close = powerCloseButton(dialog) || ([...new Set(icons)].length === 1 ? icons[0] : null);
      if (close && compostClick(close)) { task.closeSent = true; task.at = Date.now(); }
      return true;
    }
    if (!dialog) return true;
    if (task.stage === "tab") {
      task.dialog = dialog;
      if (nodes.some(n => n.memoizedProps?.currentTab === (task.rack === "aging" ? "agingRack" : "spiceRack"))) task.stage = "select";
      else send(powerButton(dialog, task.rack === "aging" ? "Aging" : "Spice"), "waitTab");
      return true;
    }
    if (task.stage === "waitTab") {
      if (nodes.some(n => n.memoizedProps?.currentTab === (task.rack === "aging" ? "agingRack" : "spiceRack"))) { task.stage = "select"; task.at = Date.now(); }
      return true;
    }
    if (dialog !== task.dialog) return true;
    if (task.stage === "verify") {
      const confirmed = task.action === "Collect" ? !jobs.some(j => j.id === task.id) :
        task.rack === "aging"
          ? jobs.some(j => j.fish === task.recipe && !task.before.includes(j.id))
          : jobs.some(j => j.recipe === (task.recipe || "Refined Salt") && !task.before.includes(j.id));
      if (confirmed) {
        delete task.captchaInterrupted;
        if (task.action === "Start" && task.rack === "aging" && Number.isInteger(task.rank)) {
          const amount = uiEl(`salt-fish-amount-${task.rank}`);
          const fish = uiEl(`salt-fish-${task.rank}`);
          if (amount && fish?.value === task.recipe) {
            amount.value = String(Math.max(0, Number(amount.value || 0) - 1));
            saveSettings();
          }
        } else if (task.action === "Start" && (task.rack || "spice") === "spice" &&
          (task.recipe || "Refined Salt") === "Refined Salt" && !task.deliveryItem) {
          const rAmt = uiEl("refined-salt-amount");
          if (rAmt && String(rAmt.value ?? "").trim() !== "") {
            const cur = Number(rAmt.value);
            if (Number.isInteger(cur) && cur > 0) {
              rAmt.value = String(cur - 1);
              saveSettings();
            }
          }
        }
        log(`${task.rack === "aging" ? "Aging cá" : "Refined Salt"}: đã xác nhận ${task.action}.`, "success");
        const saltActive = uiEl("auto-salt").checked || isDeliverySalt;
        const next = saltActive ? saltWork(game) : null;
        // Keep the Aging Shed dialog open while slots remain to collect or fill
        // across aging and spice racks before closing once.
        const prevRack = task.rack || "spice";
        task.stage = next ? ((next.rack || "spice") !== prevRack ? "tab" : "select") : "close";
        task.at = Date.now();
        if (next) {
          task.action = next.action;
          task.id = next.id;
          task.recipe = next.recipe;
          task.rack = next.rack;
          task.rank = next.rank;
          task.amount = next.amount;
          task.deliveryItem = next.deliveryItem;
          delete task.before;
        }
      } else if (taskShouldRetryPostCaptcha(task, Date.now(), 4000, true)) {
        delete task.before;
        taskAdvance(task, "select");
        log("Aging Shed: tiếp tục lại thao tác sau khi giải CAPTCHA.");
      }
      return true;
    }
    if ((!uiEl("auto-salt").checked && !isDeliverySalt) || !saltWork(game)) { task.stage = "close"; return true; }
    const selectedJob = task.rack === "aging"
      ? nodes.find(n => n.memoizedProps?.slot && typeof n.memoizedProps?.onCollect === "function")?.memoizedProps.slot
      : nodes.find(n => n.memoizedProps?.job && typeof n.memoizedProps?.onCollect === "function")?.memoizedProps.job;
    if (task.stage === "select") {
      if (task.action === "Collect") {
        if (selectedJob?.id === task.id) task.stage = "act";
        else send(keyed(task.id), "waitSelect");
      } else if (selectedJob) send(keyed(selectedJob.id), "waitEmpty");
      else if (task.rack === "aging" ? nodes.some(n => n.memoizedProps?.selectedFish === task.recipe) : nodes.some(n => n.memoizedProps?.selectedRecipeId === (task.recipe || "Refined Salt"))) task.stage = "act";
      else send(keyed(task.recipe || "Refined Salt"), "waitSelect");
      return true;
    }
    if (task.stage === "waitEmpty") {
      if (!selectedJob) { task.stage = "select"; task.at = Date.now(); } return true;
    }
    if (task.stage === "waitSelect") {
      if (task.action === "Collect" ? selectedJob?.id === task.id : task.rack === "aging" ? nodes.some(n => n.memoizedProps?.selectedFish === task.recipe) : nodes.some(n => n.memoizedProps?.selectedRecipeId === (task.recipe || "Refined Salt"))) {
        task.stage = "act"; task.at = Date.now();
      }
      return true;
    }
    if (task.stage === "act") {
      task.before = jobs.map(j => j.id);
      const actionLabel = task.action === "Start" && task.rack === "aging" ? "Start Aging" : task.action;
      if (!send(powerButton(dialog, actionLabel), "verify")) {
        if (task.rack === "aging" && jobs.length > 0 && /upgrade your aging shed for more slots/i.test(dialog.textContent || "")) {
          agingRackCap = jobs.length;
        }
        const nextReady = jobs.map(j => Number(j.readyAt)).filter(t => Number.isFinite(t) && t > Date.now());
        const deferAt = nextReady.length ? Math.min(...nextReady) + 1000 : Date.now() + 60000;
        const curRack = task.rack || "spice";
        const curRecipe = task.recipe || "Refined Salt";
        if (typeof saltDeferUntil !== "undefined") {
          saltDeferUntil.set(saltDeferKey(curRack, curRecipe), deferAt);
        }
        if (task.deliveryItem && typeof deliveryCookBlocked !== "undefined") {
          deliveryCookBlocked.set(task.deliveryItem, deferAt);
        }
        log(`Aging Shed: nút ${actionLabel} chưa khả dụng (đầy slot hoặc thiếu nguyên liệu); hoãn ${curRecipe} và kiểm tra việc khác.`, "warn");
        const alt = (uiEl("auto-salt").checked || isDeliverySalt) ? saltWork(game) : null;
        if (alt) {
          task.stage = (alt.rack || "spice") !== curRack ? "tab" : "select";
          task.action = alt.action;
          task.id = alt.id;
          task.recipe = alt.recipe;
          task.rack = alt.rack;
          task.rank = alt.rank;
          task.amount = alt.amount;
          task.deliveryItem = alt.deliveryItem;
          delete task.before;
          task.at = Date.now();
        } else {
          task.deferUntil = deferAt;
          task.stage = "close"; task.at = Date.now();
        }
      }
    }
    return true;
  }
  let honeyTask = null, nextHoneyCheck = 0;
  function honeyProducedNow(hive, now = Date.now()) {
    let produced = Number(hive?.honey?.produced || 0);
    const updatedAt = Number(hive?.honey?.updatedAt || 0);
    for (const f of hive?.flowers || []) {
      const from = Math.max(updatedAt, Number(f.attachedAt || 0));
      const to = Math.min(now, Number(f.attachedUntil || 0));
      if (to > from) produced += (to - from) * Number(f.rate || 1);
    }
    return produced;
  }
  function tickHoney(game, saveState, sharedNodes = null) {
    if (honeyTask) {
      if (Number(game.inventory.Honey ?? 0) > honeyTask.before) honeyTask.confirmed = true;
      if (honeyTask.confirmed) {
        if (tickSave(saveState, true)) return true;
        honeyTask = null;
        log("Đã thu mật ong và xác nhận lưu xong.", "success");
        return true;
      }
      if (Date.now() - honeyTask.at > 20000) {
        log("Chưa xác nhận thu mật ong; thử lại sau.", "warn");
        honeyTask = null;
        nextHoneyCheck = Date.now() + 10000;
        return false;
      }
      status.textContent = "Đã bấm thu mật ong; đang chờ game xác nhận.";
      return true;
    }
    if (!uiEl("auto-honey").checked || Date.now() < nextHoneyCheck ||
      activeKind || pending || preparedTarget || itemSelection || power || compostTask || saving ||
      !saveState.playing || saveState.autosaving) return false;
    nextHoneyCheck = Date.now() + 10000;
    // The ready class is set by the game's honeyReady state, not by a timer estimate.
    for (const drop of document.querySelectorAll('img.honey-drop-ready[alt="Honey Drop"]')) {
      if (!visible(drop)) continue;
      const hive = clickableElement(drop);
      if (!hive || !hive.querySelector('img[alt="Beehive"]') || !hitPoint(hive)) continue;
      const before = Number(game.inventory.Honey ?? 0);
      if (click({ el: hive, key: "Honey", action: "thu mật ong đầy" })) {
        honeyTask = { before, at: Date.now(), confirmed: false };
        return true;
      }
    }
    const nodes = sharedNodes || fibers(reactRoot());
    const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
    const isPhaser = Boolean(bridge || (typeof document !== "undefined" && !document.getElementById("genesisBlock") && document.querySelector("canvas")));
    if (isPhaser) {
      const now = Date.now();
      for (const [id, hive] of Object.entries(game.beehives || {})) {
        if (!Number.isFinite(hive?.x) || !Number.isFinite(hive?.y)) continue;
        if (honeyProducedNow(hive, now) < 86400000) continue;
        const before = Number(game.inventory?.Honey ?? 0);
        if (click({ key: `honey:${id}`, id, phaser: true, bridge, action: "thu mật ong đầy", event: { type: "beehive.harvested", id: String(id) } })) {
          honeyTask = { before, at: Date.now(), confirmed: false };
          return true;
        }
      }
    }
    return false;
  }
  function compostClick(el) {
    if (!running || !el) return false;
    const snapshot = errorDialogSnapshot();
    if (snapshot.blocked) return false;
    const point = hitPoint(el);
    if (!point) return false;
    point.hit.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true,
      composed: true, view: typeof unsafeWindow !== "undefined" ? unsafeWindow : window, clientX: point.x, clientY: point.y }));
    _snapTick = -1;
    return true;
  }
  function tickComposter(game = null, sharedNodes = null) {
    if (!compostTask) {
      if (!enabled.compost || !game || pending || preparedTarget || itemSelection || power || saving || activeKind) return false;
      for (const [name, control] of Object.entries(compostTypes)) {
        if (!uiEl(`${control}`).checked) continue;
        const building = game.buildings?.[name]?.[0];
        if (!building || building.producing?.readyAt > Date.now()) continue;
        if (typeof isBuildingTornadoDisabled === "function" &&
          isBuildingTornadoDisabled(game, name, building.id, Date.now())) {
          compostRetry.set(name, Date.now() + 15000);
          continue;
        }
        if (Date.now() < (compostRetry.get(name) || 0)) continue;
        const blocked = compostBlocked.get(name);
        if (!building.producing && blocked && !requirementsAvailable(blocked, game)) continue;
        const icon = [...document.querySelectorAll("img")].find(el => el.alt === name && visible(el));
        const opener = icon && clickableElement(icon);
        const canDom = Boolean(opener && hitPoint(opener));
        const nodes = sharedNodes || fibers(reactRoot());
        if (!canDom && !gameBridge(nodes)) continue;
        compostTask = { name, id: building.id, stage: "open", at: Date.now(), service: null };
        if (canDom ? !compostClick(opener) : !openPhaserModal(nodes, "composter", { name })) { compostTask = null; continue; }
        log(`Composter: mở ${name}.`);
        return true;
      }
      return false;
    }
    const task = compostTask;
    const snapshot = errorDialogSnapshot();
    if (taskGuardCaptcha(task, snapshot.blocked)) return true;
    if (snapshot.dialogs.length > 1) { task.at = Date.now(); return true; }
    const dialog = snapshot.dialogs.length === 1 ? snapshot.dialogs[0] : null;
    if (!task.service) {
      const nodes = sharedNodes || fibers(reactRoot());
      task.service = gameContext(nodes)?.gameService;
    }
    const state = task.service?.getSnapshot?.() ?? task.service?.state;
    const building = state?.context?.state?.buildings?.[task.name]?.find(item => item.id === task.id);
    const finish = (deferMs = 30000) => {
      if (state?.context?.actions?.length > 0 && !saving)
        saving = { started: Date.now(), clicked: false };
      compostRetry.set(task.name, building?.producing?.readyAt > Date.now()
        ? Number(building.producing.readyAt) + 1000 : Date.now() + deferMs);
      compostTask = null;
    };
    if (!dialog) {
      if (task.stage === "close" || Date.now() - task.at > 10000) finish();
      return true;
    }
    const text = (dialog.textContent || "").toLowerCase();
    if (!/compost|fertilis|fertiliz|bait|worm|sprout|rapid root|fruitful|turbo|premium/i.test(text) &&
      !powerButton(dialog, "Collect") && !powerButton(dialog, "Compost")) {
      finish();
      return true;
    }
    if (!building) { taskAdvance(task, "close"); }
    if (task.stage === "collect") {
      if (!building?.producing && (!task.before || taskHasChanged(task.before, building?.producing || null))) {
        delete task.captchaInterrupted;
        taskAdvance(task, "open");
      } else if (taskShouldRetryPostCaptcha(task, Date.now(), 4000, true)) {
        taskAdvance(task, "open");
        log(`${task.name}: tiếp tục lại sau khi giải CAPTCHA.`);
      } else {
        const compTimeout = taskEvaluateTimeout(task, Date.now(), { timeoutMs: 15000, hasPendingAction: true, autoRecover: true });
        if (compTimeout.action === "none") return true;
        compostRetry.set(task.name, Date.now() + compTimeout.deferMs);
        taskAdvance(task, "close");
      }
    }
    if (task.stage === "compost") {
      if (building?.producing?.readyAt > Date.now() && (!task.before || taskHasChanged(task.before, building.producing))) {
        delete task.captchaInterrupted;
        taskAdvance(task, "close");
      } else if (taskShouldRetryPostCaptcha(task, Date.now(), 4000, true)) {
        taskAdvance(task, "open");
        log(`${task.name}: tiếp tục lại sau khi giải CAPTCHA.`);
      } else {
        const compTimeout = taskEvaluateTimeout(task, Date.now(), { timeoutMs: 15000, hasPendingAction: true, autoRecover: true });
        if (compTimeout.action === "none") return true;
        compostRetry.set(task.name, Date.now() + compTimeout.deferMs);
        taskAdvance(task, "close");
      }
    }
    if (task.stage === "open") {
      if (!building) { taskAdvance(task, "close"); return true; }
      const action = building.producing ? "Collect" : "Compost";
      if (building.producing?.readyAt > Date.now()) taskAdvance(task, "close");
      else {
        const button = powerButton(dialog, action);
        if (button && compostClick(button)) {
          task.before = taskSnapshotBefore(building.producing || null);
          taskAdvance(task, action.toLowerCase());
          log(`${task.name}: đã bấm ${action}; chờ xác nhận.`);
          return true;
        }
        if (Date.now() - task.at < 3000) return true;
        if (action === "Compost") {
          const currentGame = state?.context?.state;
          const requirements = (sharedNodes || fibers(reactRoot())).filter(node => {
            if (!node.memoizedProps?.requirements?.resources) return false;
            let child = node.child;
            while (child && !(child.stateNode instanceof HTMLElement)) child = child.child;
            return child?.stateNode && dialog.contains(child.stateNode);
          }).map(node => node.memoizedProps.requirements)
            .find(req => Object.keys(req.resources).length && !requirementsAvailable(req, currentGame));
          if (requirements) compostBlocked.set(task.name, requirements);
        }
        taskAdvance(task, "close");
      }
    }
    if (task.stage === "close") {
      const close = workbenchCloseButton(dialog);
      if (!task.closeSent && close && compostClick(close)) {
        task.closeSent = true;
        task.at = Date.now();
      }
      status.textContent = "Composter: chờ đóng hộp thoại; nếu bị kẹt hãy đóng bằng nút X.";
    }
    return true;
  }

  let axeRestockTask = null, nextAxeRestockCheck = 0;
  const nextToolBuyCheck = new Map();
  function workbenchClick(el) {
    if (!running || !el || errorDialogSnapshot().blocked) return false;
    const point = hitPoint(el);
    if (!point) return false;
    // Headless UI tracks the pointer-down target before deciding whether a click
    // is outside its modal. A bare click can reuse the previous map target.
    return simPointerClick(point, null, () => running && !errorDialogSnapshot().blocked);
  }
  function canRestockAxes(game) {
    const req = minToolRequired(game, "Axe");
    return req > 0 && Number(game.inventory?.Axe || 0) < req && Number(game.stock?.Axe || 0) <= 0 &&
      ((uiEl("auto-daily-shipment")?.checked && canRestockShipment(game)) ||
        (uiEl("auto-axe-restock").checked && Number(game.inventory?.Gem || 0) >= 10));
  }
  function canRestockShipment(game, now = Date.now()) {
    if (!game?.shipments || typeof game.shipments !== "object") return false;
    const restockedAt = new Date(game.shipments.restockedAt || 0).toISOString().slice(0, 10);
    return restockedAt !== new Date(now).toISOString().slice(0, 10);
  }
  function canRestockTool(name, game) {
    if (name === "Axe") return canRestockAxes(game);
    if (name === "Pickaxe") {
      const req = minToolRequired(game, "Pickaxe");
      return req > 0 && Number(game.inventory?.Pickaxe || 0) < req && Number(game.stock?.Pickaxe || 0) <= 0 &&
        Boolean(uiEl("auto-daily-shipment")?.checked && canRestockShipment(game));
    }
    return false;
  }
  function minToolRequired(game, name) {
    if (name === "Axe") {
      const hasForeman = typeof hasBuiltCollectible === "function"
        ? hasBuiltCollectible(game, "Foreman Beaver")
        : [game?.collectibles, game?.home?.collectibles, game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles]
            .filter(Boolean).some(s => Array.isArray(s?.["Foreman Beaver"]) && s["Foreman Beaver"].some(item =>
              Boolean(item && item.coordinates !== undefined && item.coordinates !== null &&
                Number(item.readyAt ?? 0) <= Date.now() && !item.used)));
      if (hasForeman) return 0;
      const unit = Number(game?.inventory?.Logger || 0) >= 1 ? 0.5 : 1;
      const placed = Object.values(game?.trees || {}).filter(t => Number.isFinite(t?.x) && Number.isFinite(t?.y));
      const maxMult = placed.reduce((m, t) => Math.max(m, Number(t.multiplier || 1)), 1);
      return Math.max(1, unit * maxMult);
    }
    if (name === "Pickaxe") {
      const placed = Object.values(game?.stones || {}).filter(r => Number.isFinite(r?.x) && Number.isFinite(r?.y));
      return placed.reduce((m, r) => Math.max(m, Number(r.multiplier || 1)), 1);
    }
    return 1;
  }
  function workbenchCloseButton(dialog) {
    // Headless UI's dialog fills the viewport; its X belongs to the smaller panel.
    // Do not compare the X position with the outer dialog's top-right corner.
    const icons = [...dialog.querySelectorAll("img,button,[role='button'],[aria-label],[title]")]
      .filter(el => visible(el) && /(?:^|[\s/_-])(close|cross|exit)(?:[\s/_.-]|$)|^[×X]$/i.test(
        [el.getAttribute("src"), el.getAttribute("alt"), el.getAttribute("aria-label"),
          el.getAttribute("title"), el.tagName === "IMG" ? "" : el.textContent].filter(Boolean).join(" ").trim()))
      .map(clickableElement).filter(el => el && dialog.contains(el) && hitPoint(el));
    const unique = [...new Set(icons)];
    return unique.length === 1 ? unique[0] : powerCloseButton(dialog);
  }
  function workbenchToolSelected(dialog, nodes, name) {
    // Read the displayed details too: a root fiber traversal may contain stale alternates.
    return [...dialog.querySelectorAll("p,span")].some(el =>
      el.textContent?.trim() === name && visible(el)) ||
      nodes.some(node => (node.key === name || node.key?.endsWith(`$${name}`)) &&
        node.memoizedProps?.isSelected === true);
  }
  function toolBuyAmount(name) {
    const control = name === "Axe" ? "axe-buy-amount" : name === "Pickaxe" ? "pickaxe-buy-amount" : "salt-rake-buy-amount";
    const raw = String(uiEl(`${control}`)?.value ?? "").trim().toLowerCase();
    if (raw === "max") return Infinity;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? Math.min(1000, Math.max(1, Math.floor(value))) : 10;
  }
  function toolBuyChoice(game) {
    return [
      { name: "Axe", control: "auto-buy-axe", kinds: ["wood", "fruit"] },
      { name: "Pickaxe", control: "auto-buy-pickaxe", kinds: ["stone"] },
      { name: "Salt Rake", control: "auto-buy-salt-rake", active: () => enabled.saltNode },
    ].find(tool => {
      const req = minToolRequired(game, tool.name);
      return (tool.active ? tool.active() : tool.kinds.some(kind => enabled[kind]) && (!activeKind || tool.kinds.includes(activeKind))) &&
        uiEl(`${tool.control}`).checked &&
        req > 0 && Number(game.inventory?.[tool.name] || 0) < req &&
        Date.now() >= (nextToolBuyCheck.get(tool.name) || 0);
    });
  }
  function tickAxeRestock(startGame = null, sharedNodes = null) {
    if (!axeRestockTask) {
      if (!startGame || pending || preparedTarget || itemSelection || saving || power ||
        henTask || compostTask || honeyTask || seedBuyTask) return false;
      const tool = toolBuyChoice(startGame);
      if (tool) {
        nextToolBuyCheck.set(tool.name, Date.now() + 60000);
        axeRestockTask = { name: tool.name, control: tool.control, buying: true,
          target: toolBuyAmount(tool.name), purchased: 0,
          stage: "open", at: Date.now() };
      } else {
        const freeOn = Boolean(uiEl("auto-daily-shipment")?.checked);
        const axeWant = enabled.wood && (freeOn || uiEl("auto-axe-restock").checked) &&
          (!activeKind || activeKind === "wood") && canRestockAxes(startGame);
        const pickWant = !axeWant && enabled.stone && freeOn &&
          (!activeKind || activeKind === "stone") && canRestockTool("Pickaxe", startGame);
        if ((!axeWant && !pickWant) || Date.now() < nextAxeRestockCheck) return false;
        nextAxeRestockCheck = Date.now() + 60000;
        const rName = axeWant ? "Axe" : "Pickaxe";
        const useFree = freeOn && canRestockShipment(startGame);
        axeRestockTask = {
          name: rName,
          control: useFree ? "auto-daily-shipment" : "auto-axe-restock",
          stage: "open", at: Date.now(), gems: Number(startGame.inventory?.Gem || 0),
        };
      }
    }
    const task = axeRestockTask;
    const snapshot = errorDialogSnapshot();
    if (taskGuardCaptcha(task, snapshot.blocked)) return true;
    const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
    const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
    const game = state?.context?.state;
    if (!game || !state.matches?.("playing")) return true;
    const dialog = snapshot.dialogs[snapshot.dialogs.length - 1];
    if (Date.now() - task.at > 20000) {
      if (task.stage === "close" || !dialog) {
        log(`Workbench: quá thời gian ở bước ${task.stage} (${task.name}); thử lại sau.`, "warn");
        axeRestockTask = null;
        nextAxeRestockCheck = Date.now() + 10000;
        return false;
      }
      if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
        log(`Workbench: quá thời gian ở bước ${task.stage} (${task.name}); tự phục hồi sau 60s.`, "warn");
        const closeBtn = powerCloseButton(dialog);
        if (closeBtn) compostClick(closeBtn);
        axeRestockTask = null;
        nextAxeRestockCheck = Date.now() + 60000;
        return false;
      }
      stop(`Workbench: quá thời gian ở bước ${task.stage} (${task.name}); hãy kiểm tra hộp thoại.`); return true;
    }
    status.textContent = `Workbench: ${task.name} · bước ${task.stage} · kho ${Number(game.inventory?.[task.name] || 0)} · hàng ${Number(game.stock?.[task.name] || 0)}.`;
    if (!uiEl(`${task.control}`)?.checked && !["verify", "verifyBuy"].includes(task.stage)) task.stage = "close";
    if (["restock", "confirm"].includes(task.stage) &&
      !uiEl("auto-axe-restock").checked && !(uiEl("auto-daily-shipment")?.checked && canRestockShipment(game))) {
      task.stage = "close";
    }
    if (task.stage === "open") {
      if (dialog) { axeRestockTask = null; return false; }
      const host = nodes.find(node => {
        if (!(node.stateNode instanceof HTMLElement) || typeof node.memoizedProps?.onClick !== "function") return false;
        for (let p = node.return, depth = 0; p && depth < 5; p = p.return, depth++)
          if (/^work\s?bench$/i.test(p.memoizedProps?.name || "") && typeof p.memoizedProps?.onClick === "function") return true;
        return false;
      })?.stateNode;
      if (!(host ? workbenchClick(host) : openPhaserModal(nodes, "workbench"))) { axeRestockTask = null; return false; }
      task.stage = "select"; task.at = Date.now(); return true;
    }
    if (task.stage === "verify") {
      const stockOk = Number(game.stock?.[task.name || "Axe"] || 0) > 0;
      const done = task.usedShipment
        ? stockOk && Number(game.shipments?.restockedAt || 0) !== task.shipmentAt
        : stockOk && Number(game.inventory.Gem) === task.gems - 10;
      if (done) {
        delete task.captchaInterrupted;
        task.restocked = true;
        task.stage = task.buying ? "resumeBuy" : "close"; task.at = Date.now();
        log(task.usedShipment
          ? "Đã dùng Daily Shipment miễn phí để bổ sung hàng."
          : "Đã Restock Workbench bằng 10 gem. Hàng rìu đã được bổ sung.", "success");
        nextToolBuyCheck.delete("Axe");
        nextToolBuyCheck.delete("Pickaxe");
      } else if (task.captchaInterrupted && Date.now() - task.at > 4000) {
        delete task.captchaInterrupted;
        task.stage = "restock"; task.at = Date.now();
        log("Workbench: tiếp tục lại bước Restock sau khi giải CAPTCHA.");
      }
      return true;
    }
    if (task.stage === "resumeBuy") {
      if (dialog === task.shop) {
        task.stage = "buy"; task.at = Date.now(); return true;
      }
      if (dialog === task.confirmation && !task.restockCloseSent) {
        const close = workbenchCloseButton(dialog);
        if (close && workbenchClick(close)) { task.restockCloseSent = true; task.at = Date.now(); }
      }
      return true;
    }
    if (task.stage === "close") {
      if (!dialog) {
        if ((task.bought || task.restocked) && !saving) saving = { started: Date.now(), clicked: false };
        axeRestockTask = null;
        if (!task.buying) nextAxeRestockCheck = Date.now() + 60000;
        return true;
      }
      if (dialog !== task.shop && dialog !== task.confirmation) return true;
      const close = workbenchCloseButton(dialog) || powerButton(dialog, "Cancel");
      if (close && !task.closed?.has(dialog) && workbenchClick(close)) {
        (task.closed ||= new WeakSet()).add(dialog);
      }
      return true;
    }
    if (!dialog) return true;
    if (task.stage === "select") {
      task.shop = dialog;
      if (workbenchToolSelected(dialog, nodes, task.name)) {
        task.stage = task.buying ? "buy" : "restock"; task.at = Date.now(); return true;
      }
      const box = nodes.find(node => {
        if (!(node.stateNode instanceof HTMLElement) || !dialog.contains(node.stateNode) || typeof node.memoizedProps?.onClick !== "function") return false;
        for (let p = node; p; p = p.return)
          if ((p.key === task.name || p.key?.endsWith(`$${task.name}`)) && typeof p.memoizedProps?.isSelected === "boolean") return true;
        return false;
      })?.stateNode;
      if (box && !hitPoint(box)) box.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
      if (box && workbenchClick(box)) { task.stage = task.buying ? "buy" : "restock"; task.at = Date.now(); }
      else if (Date.now() - task.at > 3000) { task.stage = "close"; task.at = Date.now(); }
      return true;
    }
    if (task.stage === "verifyBuy") {
      if (Number(game.inventory?.[task.name] || 0) > task.before) {
        delete task.captchaInterrupted;
        task.purchased = (task.purchased || 0) + Number(game.inventory[task.name]) - task.before;
        task.bought = true;
        task.stage = task.target && task.purchased < task.target ? "buy" : "close";
        task.at = Date.now();
        log(`Đã mua ${task.amount} ${task.name} vào kho.`, "success");
        return true;
      }
      if (task.amount > 10 && !task.craftConfirmed && dialog !== task.shop &&
        new RegExp(`\\b${task.name}s?\\b`, "i").test(dialog.textContent || "")) {
        task.confirmation = dialog;
        if (!uiEl(`${task.control}`).checked) {
          task.stage = "close"; task.at = Date.now(); return true;
        }
        const confirm = powerButton(dialog, task.craftLabel);
        if (confirm && workbenchClick(confirm)) {
          task.craftConfirmed = true; task.at = Date.now();
          log(`Đã xác nhận ${task.craftLabel} ${task.name}; chờ công cụ vào kho.`);
        }
      } else if (task.captchaInterrupted && Date.now() - task.at > 4000) {
        delete task.captchaInterrupted;
        task.stage = "buy"; task.at = Date.now();
        log(`Workbench: tiếp tục lại mua ${task.name} sau khi giải CAPTCHA.`);
      }
      return true;
    }
    if (task.stage === "buy") {
      if (dialog !== task.shop) return true;
      const remaining = task.target == null ? 10 : task.target - (task.purchased || 0);
      if (remaining <= 0 || (!task.target && Number(game.inventory?.[task.name] || 0) >= minToolRequired(game, task.name))) {
        task.stage = "close"; return true;
      }
      const selected = workbenchToolSelected(dialog, nodes, task.name);
      if (!selected) {
        if (Date.now() - task.at > 3000) { task.stage = "close"; task.at = Date.now(); }
        return true;
      }
      // Use enabled game offers so boosts, tutorial prices and ingredients stay game-owned.
      // Only 350 or max opts into the bottom bulk offer; other quantities use 1/10.
      // Craft-all (>10) opens a confirmation handled by verifyBuy.
      const offers = [...new Set([...dialog.querySelectorAll("button,div,span")]
        .map(el => el.textContent?.trim()).filter(text => /^Craft\s+[\d,]+$/i.test(text || "")))]
        .map(label => ({ label, amount: Number(label.replace(/[^\d]/g, "")) }))
        .filter(offer => offer.amount > 0 && offer.amount <= remaining &&
          (task.target === 350 || task.target === Infinity || offer.amount <= 10))
        .sort((a, b) => b.amount - a.amount);
      for (const offer of offers) {
        const button = powerButton(dialog, offer.label);
        if (!button) continue;
        task.before = Number(game.inventory?.[task.name] || 0);
        if (!workbenchClick(button)) continue;
        task.amount = offer.amount; task.craftLabel = offer.label; task.craftConfirmed = false;
        task.stage = "verifyBuy"; task.at = Date.now();
        return true;
      }
      if ((task.name === "Axe" || task.name === "Pickaxe") && canRestockTool(task.name, game) && !task.restocked && powerButton(dialog, "Restock")) {
        task.stage = "restock"; task.at = Date.now();
        const useFree = Boolean(uiEl("auto-daily-shipment")?.checked && canRestockShipment(game));
        log(useFree
          ? `Hết hàng ${task.name}: chuyển sang Daily Shipment miễn phí.`
          : "Hết hàng rìu: chuyển sang Restock Workbench 10 gem.");
        return true;
      }
      log(`Chưa mua được ${task.name}: hết hàng hoặc chưa đủ xu/nguyên liệu.`, "warn");
      task.stage = "close"; task.at = Date.now();
      return true;
    }
    const toolName = task.name || "Axe";
    if (Number(game.inventory?.[toolName] || 0) >= minToolRequired(game, toolName) || Number(game.stock?.[toolName] || 0) > 0) { task.stage = "close"; return true; }
    if (task.stage === "restock") {
      if (dialog !== task.shop || !canRestockTool(toolName, game)) { task.stage = "close"; return true; }
      const selected = workbenchToolSelected(dialog, nodes, toolName);
      const button = selected && powerButton(dialog, "Restock");
      if (button && workbenchClick(button)) {
        task.stage = "confirm";
        delete task.optionSent;
        delete task.shipmentOptionSent;
        task.at = Date.now();
      }
      else status.textContent = `Workbench: ${selected ? "chờ nút Restock có thể bấm" : `chờ xác nhận đã chọn ${toolName}`}.`;
      return true;
    }
    if (task.stage === "confirm") {
      task.confirmation = dialog;
      const wantShipment = Boolean(uiEl("auto-daily-shipment")?.checked && canRestockShipment(game));
      if (wantShipment) {
        const confirmBtn = (task.shipmentOptionSent || powerButton(dialog, "Close")) && powerButton(dialog, "Restock");
        if (confirmBtn) {
          task.usedShipment = true;
          task.shipmentAt = Number(game.shipments?.restockedAt || 0);
          if (workbenchClick(confirmBtn)) { task.stage = "verify"; task.at = Date.now(); }
          return true;
        }
        if (!task.shipmentOptionSent) {
          const cards = [...dialog.querySelectorAll("p,span,div")]
            .filter(el => /^daily\s+shipment$/i.test(el.textContent?.trim() || ""))
            .map(clickableElement)
            .filter(el => el && dialog.contains(el) && /free/i.test(el.textContent || "") &&
              !/full\s+restock|work\s?bench\s+restock|restock\s+work\s?bench/i.test(el.textContent || "") &&
              !el.closest?.('[disabled],[aria-disabled="true"],.pointer-events-none'));
          const unique = [...new Set(cards)];
          if (unique.length === 1 && workbenchClick(unique[0])) {
            task.shipmentOptionSent = true; task.at = Date.now();
            log("Đã chọn Daily Shipment miễn phí; chờ nút xác nhận Restock.");
          } else {
            status.textContent = "Workbench: đang tìm gói Daily Shipment miễn phí.";
          }
        }
        return true;
      }
      if (toolName !== "Axe" || !uiEl("auto-axe-restock").checked) { task.stage = "close"; return true; }
      const isWorkbench = /work\s?bench/i.test(dialog.textContent || "") &&
        (/blacksmith/i.test(dialog.textContent || "") ||
          nodes.some(node => node.memoizedProps?.npc === "blacksmith"));
      const button = isWorkbench && powerButton(dialog, "Restock 10");
      if (!button && isWorkbench && !task.optionSent) {
        const options = [...dialog.querySelectorAll("p,span")]
          .filter(el => /^(?:restock\s+work\s?bench|work\s?bench(?:\s+restock)?)$/i.test(el.textContent?.trim() || ""))
          .map(clickableElement).filter(el => el && dialog.contains(el) &&
            /(?:^|\D)10(?:\D|$)/.test(el.textContent || "") && !/full\s+restock/i.test(el.textContent || ""));
        const unique = [...new Set(options)];
        if (unique.length === 1 && workbenchClick(unique[0])) {
          task.optionSent = true; task.at = Date.now();
          log("Đã chọn Workbench Restock 10 gem; chờ nút xác nhận.");
        } else {
          status.textContent = "Workbench: đang tìm gói Workbench Restock 10 gem có thể bấm.";
        }
        return true;
      }
      if (!button || Number(game.inventory.Gem || 0) < 10) return true;
      task.usedShipment = false;
      task.gems = Number(game.inventory.Gem);
      if (workbenchClick(button)) { task.stage = "verify"; task.at = Date.now(); }
      return true;
    }
    return true;
  }

  // stock, coin price, required XP, planting spot, inventory multiplier.
  // Source: sunflower-land main constants.ts and crop/fruit/flower seed definitions.
  const SEED_BUY_RULES = {
    "Rice Seed": [10, 240.0, 480405, "Greenhouse", 5],
    "Olive Seed": [10, 320.0, 480405, "Greenhouse", 5],
    "Sunflower Seed": [800, 0.01, 0, "Crop Plot", 2.5],
    "Potato Seed": [400, 0.1, 0, "Crop Plot", 2.5],
    "Rhubarb Seed": [400, 0.15, 0, "Crop Plot", 2.5],
    "Pumpkin Seed": [300, 0.2, 2, "Crop Plot", 2.5],
    "Zucchini Seed": [400, 0.2, 2, "Crop Plot", 2.5],
    "Carrot Seed": [200, 0.5, 2, "Crop Plot", 2.5],
    "Yam Seed": [180, 0.5, 2, "Crop Plot", 2.5],
    "Cabbage Seed": [180, 1.0, 22, "Crop Plot", 2.5],
    "Broccoli Seed": [180, 1.0, 22, "Crop Plot", 2.5],
    "Soybean Seed": [180, 1.5, 22, "Crop Plot", 2.5],
    "Beetroot Seed": [160, 2.0, 22, "Crop Plot", 2.5],
    "Pepper Seed": [160, 2.0, 22, "Crop Plot", 2.5],
    "Cauliflower Seed": [160, 3.0, 205, "Crop Plot", 2.5],
    "Parsnip Seed": [120, 5.0, 205, "Crop Plot", 2.5],
    "Eggplant Seed": [100, 6.0, 555, "Crop Plot", 2.5],
    "Corn Seed": [100, 7.0, 555, "Crop Plot", 2.5],
    "Onion Seed": [100, 7.0, 555, "Crop Plot", 2.5],
    "Radish Seed": [80, 7.0, 555, "Crop Plot", 2.5],
    "Wheat Seed": [80, 5.0, 555, "Crop Plot", 2.5],
    "Turnip Seed": [80, 5.0, 1155, "Crop Plot", 2.5],
    "Kale Seed": [60, 7.0, 2155, "Crop Plot", 2.5],
    "Artichoke Seed": [60, 7.0, 3405, "Crop Plot", 2.5],
    "Barley Seed": [60, 10.0, 22905, "Crop Plot", 2.5],
    "Saltwort Seed": [0, 10.0, 0, "Crop Plot", 2.5],
    "Crystal Leaf Seed": [0, 10.0, 0, "Crop Plot", 2.5],
    "Tomato Seed": [20, 5.0, 18405, "Fruit Patch", 2.5],
    "Lemon Seed": [20, 15.0, 14405, "Fruit Patch", 2.5],
    "Blueberry Seed": [20, 30.0, 18405, "Fruit Patch", 2],
    "Orange Seed": [20, 50.0, 22905, "Fruit Patch", 2],
    "Apple Seed": [20, 70.0, 27905, "Fruit Patch", 1.5],
    "Banana Plant": [20, 70.0, 33655, "Fruit Patch", 1.5],
    "Celestine Seed": [0, 300.0, 14405, "Fruit Patch", 2.5],
    "Lunara Seed": [0, 750.0, 14405, "Fruit Patch", 2.5],
    "Duskberry Seed": [0, 1250.0, 14405, "Fruit Patch", 2.5],
    "Grape Seed": [10, 160.0, 480405, "Greenhouse", 5],
    "Sunpetal Seed": [16, 16.0, 18405, "Flower Bed", 2.5],
    "Bloom Seed": [8, 32.0, 84655, "Flower Bed", 2.5],
    "Lily Seed": [4, 48.0, 152905, "Flower Bed", 2.5],
    "Edelweiss Seed": [4, 96.0, 320405, "Flower Bed", 2.5],
    "Gladiolus Seed": [4, 96.0, 320405, "Flower Bed", 2.5],
    "Lavender Seed": [4, 96.0, 320405, "Flower Bed", 2.5],
    "Clover Seed": [4, 96.0, 320405, "Flower Bed", 2.5],
  };
  let seedBuyTask = null;
  const seedBuyRetry = new Map();
  const seedBuyBlocked = new Map();
  function seedBuyCapacity(name, game) {
    const rule = SEED_BUY_RULES[name];
    if (!rule) return 0;
    const [baseStock, , , , multiplier] = rule;
    const warehouse = (game.buildings?.Warehouse || []).some(item => Number(item.readyAt) <= Date.now());
    let stock = warehouse ? Math.ceil(baseStock * 1.2) : baseStock;
    if (["Tomato Seed", "Lemon Seed"].includes(name)) {
      const rank = Math.max(0, Math.min(3, Math.floor(Number(game.bumpkin?.skills?.["Crime Fruit"] || 0))));
      stock += [0, 10, 25, 50][rank];
    }
    return Math.max(0, Math.ceil(stock * multiplier) - Math.floor(Number(game.inventory?.[name] || 0)));
  }
  function seedBuyPrice(name, game) {
    const rule = SEED_BUY_RULES[name];
    if (!rule) return Infinity;
    const built = item => [game.collectibles, game.home?.collectibles,
      game.interior?.ground?.collectibles, game.interior?.level_one?.collectibles]
      .some(items => (items?.[item] || []).some(entry =>
        Boolean(entry && !entry.used && (entry.coordinates === undefined || entry.coordinates !== null) &&
          Number(entry.readyAt ?? entry.createdAt ?? 0) <= Date.now())));
    const flower = rule[3] === "Flower Bed", fruit = rule[3] === "Fruit Patch";
    const equipped = Object.values(game.bumpkin?.equipped || {});
    if (built("Kuebiko") || (flower && built("Hungry Caterpillar")) ||
      (name === "Sunflower Seed" && equipped.includes("Sunflower Shield"))) return 0;
    let price = rule[1];
    if (name === "Onion Seed" && equipped.includes("Ladybug Suit")) price *= 0.75;
    if (Number(game.inventory?.Artist || 0) >= 1) price *= 0.9;
    const skill = flower ? "Flower Sale" : fruit ? "Fruity Heaven" : null;
    const rank = Math.max(0, Math.min(3, Math.floor(Number(game.bumpkin?.skills?.[skill] || 0))));
    if (rank) price *= (flower ? [1, 0.8, 0.75, 0.7] : [1, 0.9, 0.85, 0.8])[rank];
    return price;
  }
  function seedBuyConditions(name, game) {
    return [Number(game.stock?.[name] || 0), seedBuyCapacity(name, game),
      Number(game.coins || 0), seedBuyPrice(name, game), Number(game.bumpkin?.experience || 0),
      Number(game.island?.ascensionLevel || 0), Number(game.inventory?.[SEED_BUY_RULES[name]?.[3]] || 0)].join("|");
  }
  function canBuySeed(name, game) {
    const rule = SEED_BUY_RULES[name];
    if (!rule || Number(game.stock?.[name] || 0) < 1 || seedBuyCapacity(name, game) < 1 ||
      Number(game.inventory?.[rule[3]] || 0) < 1 || !game.bumpkin) return false;
    if (!(Number(game.island?.ascensionLevel || 0) > 0) && Number(game.bumpkin.experience || 0) < rule[2]) return false;
    if (Number(game.coins || 0) < seedBuyPrice(name, game)) return false;
    return seedBuyBlocked.get(name) !== seedBuyConditions(name, game);
  }
  function selectedBuySeeds(kind, game) {
    if (kind === "flower" && !uiEl("auto-flower").checked) return [];
    if (!uiEl(`buy-seed-${kind}`).checked) return [];
    const season = game?.season?.season;
    if (!Object.hasOwn(CROP_SEASONS, season || "")) return [];
    if (kind === "flower") return seasonalFlowerSeeds(season);
    if (kind === "fruit") return FRUIT_SEASONS[season];
    return seasonalCropSeeds(season, game);
  }
  function tickSeedBuy(startGame = null, kind = null, sharedNodes = null) {
    if (!seedBuyTask) {
      if (!startGame || !kind || activeKind || pending || preparedTarget || itemSelection || saving || power || henTask || compostTask || honeyTask) return false;
      const order = [...new Set([kind, ...kinds.filter(group => ["crop", "fruit"].includes(group)), "flower"])];
      const queue = order.flatMap(group => selectedBuySeeds(group, startGame)
        .filter(seed => canBuySeed(seed, startGame) && Date.now() >= (seedBuyRetry.get(seed) || 0))
        .map(name => ({ name, kind: group })));
      if (!queue.length) return false;
      const first = queue.shift();
      seedBuyRetry.set(first.name, Date.now() + 60000);
      seedBuyTask = { ...first, queue, batchBought: false, stage: "open", at: Date.now(),
        before: Number(startGame.inventory[first.name] || 0) };
    }
    const task = seedBuyTask;
    const snapshot = errorDialogSnapshot();
    if (taskGuardCaptcha(task, snapshot.blocked)) return true;
    const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
    const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
    const game = state?.context?.state;
    if (!game || !state.matches?.("playing")) return true;
    syncSeedInventory(game);
    const finish = (shop = null) => {
      seedBuyRetry.set(task.name, Date.now() + 60000);
      const batchBought = task.batchBought || task.bought;
      let next;
      while (task.queue.length) {
        const entry = task.queue.shift();
        if (selectedBuySeeds(entry.kind, game).includes(entry.name) && canBuySeed(entry.name, game)) {
          next = entry;
          break;
        }
      }
      if (next) {
        seedBuyTask = { ...next, queue: task.queue, batchBought, shop, stage: shop ? "select" : "open", at: Date.now(),
          before: Number(game.inventory[next.name] || 0) };
        log(`Tiếp tục mua ${next.name}; chưa bấm Save cho tới hết lượt mua.`);
        return;
      }
      if (shop) {
        task.batchBought = batchBought;
        taskAdvance(task, "close");
        return;
      }
      if (batchBought) {
        if (!saving) saving = { started: Date.now(), clicked: false };
        log("Đã hoàn tất lượt mua các nhóm hạt đã tích; chuyển sang lưu game.");
      }
      seedBuyTask = null;
    };
    const dialog = snapshot.dialogs.find(el => el.contains(task.shop)) || snapshot.dialogs[0];
    const seedPending = task.stage === "verify";
    const seedTimeout = taskEvaluateTimeout(task, Date.now(), {
      timeoutMs: 20000,
      hasPendingAction: seedPending,
      autoRecover: (typeof uiEl === "function" && Boolean(uiEl("auto-recover")?.checked)) || task.stage === "close" || !dialog,
    });
    if (seedTimeout.action !== "none") {
      if (seedTimeout.action === "recover" || seedTimeout.action === "recover-keep-pending") {
        log(seedTimeout.action === "recover-keep-pending"
          ? `Mua ${task.name}: quá thời gian xác nhận; đóng Market và hoãn 30s để tránh mua trùng.`
          : `Mua ${task.name}: quá thời gian chờ; thử lại sau 30s.`, "warn");
        if (dialog) {
          const closeBtn = powerCloseButton(dialog);
          if (closeBtn) compostClick(closeBtn);
        }
        finish();
        seedBuyRetry.set(task.name, Date.now() + seedTimeout.deferMs);
        return false;
      }
      stop(`Mua ${task.name}: chưa xác nhận thao tác; hãy kiểm tra Market.`);
      return true;
    }
    if (task.stage === "open") {
      if (!canBuySeed(task.name, game)) { finish(); return true; }
      if (snapshot.dialogs.length) { finish(); return true; }
      const host = nodes.find(node => {
        if (!(node.stateNode instanceof HTMLElement) || typeof node.memoizedProps?.onClick !== "function") return false;
        for (let p = node.return, depth = 0; p && depth < 5; p = p.return, depth++)
          if (p.memoizedProps?.name === "Market" && typeof p.memoizedProps?.onClick === "function") return true;
        return false;
      })?.stateNode;
      if (!(host ? compostClick(host) : openPhaserModal(nodes, "market"))) { finish(); return true; }
      taskAdvance(task, "select");
      return true;
    }
    if (task.stage === "close") {
      if (!dialog) { finish(); return true; }
      if (dialog !== task.shop) return true;
      const closeIcons = [...dialog.querySelectorAll("img,[aria-label],[title]")].filter(el =>
        /\b(close|cross|exit)\b/i.test([el.getAttribute("src"), el.getAttribute("alt"),
          el.getAttribute("aria-label"), el.getAttribute("title")].filter(Boolean).join(" ")))
        .map(clickableElement).filter(el => el && hitPoint(el));
      const closeButton = powerCloseButton(dialog) || ([...new Set(closeIcons)].length === 1 ? closeIcons[0] : null);
      if (!task.closeSent && compostClick(closeButton)) task.closeSent = true;
      return true;
    }
    if (!dialog) return true;
    if (!selectedBuySeeds(task.kind, game).includes(task.name) && task.stage !== "verify") {
      task.shop ||= dialog;
      taskAdvance(task, "close"); return true;
    }
    if (task.stage === "select") {
      task.shop = dialog;
      const box = nodes.find(node => {
        if (!(node.stateNode instanceof HTMLElement) || !dialog.contains(node.stateNode) || typeof node.memoizedProps?.onClick !== "function") return false;
        for (let p = node; p; p = p.return)
          if ((p.key === task.name || p.key?.endsWith(`$${task.name}`)) && typeof p.memoizedProps?.isSelected === "boolean") return true;
        return false;
      })?.stateNode;
      if (box && !hitPoint(box)) {
        box.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
      }
      if (box && compostClick(box)) { taskAdvance(task, "buy"); return true; }
      if (Date.now() - task.at > 3000) {
        log(`Bỏ qua ${task.name}: không thấy ô hạt có thể chọn trong Market.`);
        taskAdvance(task, "close");
      }
      return true;
    }
    if (task.stage === "verify") {
      const currentCount = Number(game.inventory[task.name] || 0);
      if ((task.beforeSnap ? taskHasChanged(task.beforeSnap, currentCount) : true) && currentCount > task.before) {
        delete task.captchaInterrupted;
        task.bought = true; taskAdvance(task, "buy");
        log(`Đã nhận ${task.name} vào kho.`, "success");
        return true;
      }
      const confirmation = snapshot.dialogs.find(el => el !== task.shop &&
        (el.textContent || "").includes(task.name));
      if (confirmation && !task.confirmed) {
        const button = powerButton(confirmation, task.label);
        if (button && compostClick(button)) task.confirmed = true;
      } else if (task.captchaInterrupted && Date.now() - task.at > 4000) {
        taskShouldRetryPostCaptcha(task, Date.now(), 4000, false);
        log(`Market: phát hiện CAPTCHA sau khi bấm mua ${task.name}; đóng và hoãn 30s để tránh mua trùng.`, "warn");
        seedBuyRetry.set(task.name, Date.now() + 30000);
        taskAdvance(task, "close");
      }
      return true;
    }
    if (task.stage === "buy") {
      if (dialog !== task.shop) return true;
      if (!canBuySeed(task.name, game)) { finish(dialog); return true; }
      const selected = nodes.some(node => node.memoizedProps?.details?.item === task.name ||
        ((node.key === task.name || node.key?.endsWith(`$${task.name}`)) && node.memoizedProps?.isSelected === true)) &&
        context.selectedItem === task.name;
      if (!selected) {
        if (Date.now() - task.at > 3000) task.stage = "close";
        return true;
      }
      const labels = [...dialog.querySelectorAll("button,div,span")]
        .map(el => el.textContent?.trim()).filter(text => /^Buy\s+[\d,]+$/i.test(text || ""));
      const offers = [...new Set(labels)].map(text => ({ text, amount: Number(text.replace(/[^\d]/g, "")) }))
        .filter(offer => offer.amount > 0 && offer.amount <= Number(game.stock[task.name]) &&
          offer.amount <= seedBuyCapacity(task.name, game) && offer.amount * seedBuyPrice(task.name, game) <= Number(game.coins || 0))
        .sort((a, b) => b.amount - a.amount);
      for (const offer of offers) {
        const button = powerButton(dialog, offer.text);
        if (!button || !hitPoint(button)) continue;
        task.before = Number(game.inventory[task.name] || 0);
        task.beforeSnap = taskSnapshotBefore(task.before);
        if (!compostClick(button)) continue;
        task.amount = offer.amount; task.label = offer.text; task.confirmed = false;
        taskAdvance(task, "verify");
        log(`Mua ${offer.amount} ${task.name}; chờ xác nhận.`);
        return true;
      }
      seedBuyBlocked.set(task.name, seedBuyConditions(task.name, game));
      finish(dialog);
    }
    return true;
  }

  let henTask = null, nextHenCheck = 0;
  const henBlockedMeals = new Map();
  const henFoods = new Set(["Kernel Blend", "Hay", "NutriBarley", "Mixed Grain"]);
  const henFoodControls = { "Kernel Blend": "hen-food-kernel", Hay: "hen-food-hay",
    NutriBarley: "hen-food-barley", "Mixed Grain": "hen-food-mixed" };
  const henTools = new Set(["Petting Hand", "Brush", "Music Box"]);
  function henAwakeAt(animal, game) {
    let cursor = Number(animal.asleepAt), remaining;
    if (animal.baseDurationMs === undefined) {
      const storedAwake = Number(animal.awakeAt || 0);
      if (!Number.isFinite(cursor) || cursor <= 0 || !Number.isFinite(storedAwake) || storedAwake <= cursor) {
        return storedAwake;
      }
      remaining = storedAwake - cursor;
    } else {
      remaining = Number(animal.baseDurationMs);
    }
    if (!Number.isFinite(cursor) || !Number.isFinite(remaining)) return Infinity;
    const type = animal.type || "Chicken";
    const shrineName = type === "Chicken" ? "Bantam Shrine"
      : (type === "Cow" || type === "Sheep") ? "Collie Shrine" : null;
    if (!shrineName) return cursor + Math.max(0, remaining);
    if (typeof collectBoostWindows === "function" && typeof computeReadyAt === "function") {
      return computeReadyAt(cursor, Math.max(0, remaining), collectBoostWindows(game, { [shrineName]: 1.35 }));
    }
    const surfaces = [game?.collectibles, game?.home?.collectibles,
      game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles].filter(Boolean);
    const placed = surfaces.flatMap(items => items?.[shrineName] || []);
    const goldenPlaced = surfaces.flatMap(items => items?.["Golden Shrine"] || [])
      .filter(item => item?.coordinates !== undefined && Number.isFinite(item?.placedAt))
      .map(item => ({ from: item.placedAt, to: Number.MAX_SAFE_INTEGER }));
    const windows = [
      ...(game?.boostHistory?.[shrineName] || []),
      ...(game?.boostHistory?.["Golden Shrine"] || []),
      ...goldenPlaced,
      ...placed
        .filter(item => (item?.coordinates !== undefined || item?.removedAt !== undefined) && Number.isFinite(item.createdAt))
        .map(item => ({ from: item.createdAt, to: Math.min(item.removedAt ?? Infinity,
          item.createdAt + 7 * 24 * 60 * 60 * 1000 + (item.extendedMs || 0)) })),
    ].filter(window => window.to > cursor && window.to > window.from)
      .sort((a, b) => a.from - b.from);
    const merged = [];
    for (const window of windows) {
      const last = merged[merged.length - 1];
      if (last && window.from <= last.to) last.to = Math.max(last.to, window.to);
      else merged.push({ from: window.from, to: window.to });
    }
    for (const window of merged) {
      const from = Math.max(cursor, window.from);
      if (remaining <= from - cursor) return cursor + remaining;
      remaining -= from - cursor;
      const work = (window.to - from) * 1.35;
      if (remaining <= work) return from + remaining / 1.35;
      remaining -= work;
      cursor = window.to;
    }
    return cursor + Math.max(0, remaining);
  }
  function henCareAt(animal, awakeAt) {
    const asleepAt = Number(animal.asleepAt), lovedAt = Number(animal.lovedAt || 0);
    if (!Number.isFinite(asleepAt) || !Number.isFinite(awakeAt) || awakeAt <= asleepAt) return Infinity;
    const count = lovedAt <= asleepAt ? 0 : Number(animal.lovesThisSleep ?? 1);
    if (count >= 2) return Infinity;
    const third = (awakeAt - asleepAt) / 3;
    const at = Math.max(asleepAt + third, lovedAt + third);
    return at < awakeAt ? at : Infinity;
  }
  const CHICKEN_LEVEL_XP = [0, 60, 120, 240, 360, 480, 660, 840, 1020, 1200, 1440, 1680, 1920, 2160, 2400, 2720];
  function henLevelFromXp(xp) {
    let lvl = 0;
    for (let i = 0; i < CHICKEN_LEVEL_XP.length; i++) {
      if (xp >= CHICKEN_LEVEL_XP[i]) lvl = i;
      else break;
    }
    return lvl;
  }
  function henBountyLevel(animal) {
    const lvl = henLevelFromXp(Number(animal?.experience || 0));
    if (Number.isFinite(animal?.claimedExperience)) {
      const cl = henLevelFromXp(Number(animal.claimedExperience));
      return lvl > cl && lvl < 15 ? cl : lvl;
    }
    if (animal?.state === "ready" && lvl > 0 && lvl < 15) return lvl - 1;
    return lvl;
  }
  function henCapacity(game) {
    const level = Math.max(1, Number(game?.henHouse?.level || 1));
    const base = 10 + (level - 1) * 5;
    const surfaces = [game?.collectibles, game?.home?.collectibles, game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles].filter(Boolean);
    const hasCoop = surfaces.some(s => s?.["Chicken Coop"]?.some(i => i?.coordinates !== undefined));
    return base + (hasCoop ? 5 * level : 0);
  }
  function henBountyMatch(game, now = Date.now()) {
    const wantTicket = Boolean(uiEl("hen-bounty-ticket")?.checked);
    const wantCoins = Boolean(uiEl("hen-bounty-coins")?.checked);
    const rawDiff = Number(uiEl("hen-bounty-max-diff")?.value ?? 2);
    const maxDiff = Number.isFinite(rawDiff) && rawDiff >= 0 ? Math.min(15, Math.floor(rawDiff)) : 2;
    const requests = Array.isArray(game?.bounties?.requests) ? game.bounties.requests : [];
    const completed = new Set((game?.bounties?.completed || []).map(c => c?.id));
    const chickenDeals = requests.filter(r => r && r.name === "Chicken" && !completed.has(r.id)).map(deal => {
      const isCoins = Number(deal.coins || 0) > 0;
      const isTicket = !isCoins && deal.items && Object.keys(deal.items).length > 0;
      return { deal, isCoins, isTicket, level: Number(deal.level || 0) };
    });
    const sickChickens = Object.entries(game?.henHouse?.animals || {})
      .filter(([, a]) => a && a.type === "Chicken" && a.state === "sick")
      .map(([id, a]) => {
        const awakeAt = Number(a.awakeAt || 0) > 0 ? henAwakeAt(a, game) : 0;
        return { id, animal: a, level: henBountyLevel(a), awake: !awakeAt || awakeAt <= now };
      });
    const statusEl = uiEl("hen-bounty-status");
    if (statusEl) {
      const dealTxt = chickenDeals.map(d => `Lv${d.level} (${d.isTicket ? "Vé" : "Coins"})`).join(" · ") || "không có";
      statusEl.textContent = `Bounty gà mở: ${dealTxt} · Gà ốm: ${sickChickens.length}.`;
    }
    if (!wantTicket && !wantCoins) return null;
    const enabledDeals = chickenDeals
      .filter(d => (d.isTicket && wantTicket) || (d.isCoins && wantCoins))
      .sort((a, b) => (a.isTicket === b.isTicket ? a.level - b.level : a.isTicket ? -1 : 1));
    for (const d of enabledDeals) {
      const match = sickChickens
        .filter(c => c.awake && c.level >= d.level && c.level - d.level <= maxDiff)
        .sort((a, b) => a.level - b.level)[0];
      if (match) return { deal: d.deal, animalId: match.id, level: match.level, kind: d.isTicket ? "ticket" : "coins" };
    }
    return null;
  }
  function henCanAutoBuy(game) {
    if (!uiEl("hen-auto-buy")?.checked) return false;
    if (!game?.henHouse?.animals) return false;
    const count = Object.keys(game.henHouse.animals).length;
    return count < henCapacity(game) && Number(game.coins || 0) >= 50;
  }
  function henHasGoldEgg(game) {
    return [game?.collectibles, game?.home?.collectibles,
      game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles]
      .filter(Boolean)
      .some(s => s?.["Gold Egg"]?.some(item => item?.coordinates !== undefined));
  }
  function henCureCost(game) {
    const equipped = [
      ...Object.values(game?.bumpkin?.equipped || {}),
      ...Object.values(game?.farmHands?.bumpkins || {}).flatMap(h => Object.values(h?.equipped || {})),
    ];
    if (equipped.includes("Oracle Syringe")) return 0;
    if (equipped.includes("Medic Apron")) return 0.5;
    return 1;
  }
  function henFavFood(xp) {
    const lv = henLevelFromXp(Number(xp || 0));
    return lv < 3 ? "Kernel Blend" : lv < 6 ? "Hay" : lv < 10 ? "NutriBarley" : "Mixed Grain";
  }
  function henFormatCountdown(ms) {
    const mins = Math.max(1, Math.ceil(Math.max(0, Number(ms) || 0) / 60000));
    const hrs = Math.floor(mins / 60), rem = mins % 60;
    return hrs > 0 ? (rem > 0 ? `${hrs}g ${rem}p` : `${hrs}g`) : `${mins}p`;
  }
  function henScheduleFeedableIds(game) {
    if (typeof henFeedableIds === "function") return henFeedableIds(game);
    const entries = Object.entries(game?.henHouse?.animals || {});
    const capacity = henCapacity(game);
    if (entries.length <= capacity) return new Set(entries.map(([id]) => id));
    const locked = new Set(entries
      .map(([id, a], idx) => ({ id, createdAt: Number(a?.createdAt ?? 0), idx }))
      .sort((a, b) => a.createdAt - b.createdAt || a.idx - b.idx)
      .slice(0, entries.length - capacity)
      .map(x => x.id));
    return new Set(entries.map(([id]) => id).filter(id => !locked.has(id)));
  }
  function henSchedule(game, now = Date.now()) {
    if (typeof isBuildingTornadoDisabled === "function" &&
      isBuildingTornadoDisabled(game, "Hen House", undefined, now)) {
      const label = uiEl("hen-timing-status");
      if (label) label.textContent = "Hen House đang bị khóa bởi bão Tornado.";
      return { ready: false, next: Infinity, nextKind: "" };
    }
    let ready = false, next = Infinity, nextKind = "";
    const considerNext = (at, kind) => {
      if (Number.isFinite(at) && at < next) { next = at; nextKind = kind; }
    };
    const bounty = henBountyMatch(game, now);
    if (bounty || henCanAutoBuy(game)) ready = true;
    const wantTicket = Boolean(uiEl("hen-bounty-ticket")?.checked);
    const wantCoins = Boolean(uiEl("hen-bounty-coins")?.checked);
    const rawDiff = Number(uiEl("hen-bounty-max-diff")?.value ?? 2);
    const maxDiff = Number.isFinite(rawDiff) && rawDiff >= 0 ? Math.min(15, Math.floor(rawDiff)) : 2;
    const completedBounties = new Set((game?.bounties?.completed || []).map(c => c?.id));
    const enabledBountyDeals = (wantTicket || wantCoins)
      ? (Array.isArray(game?.bounties?.requests) ? game.bounties.requests : [])
          .filter(r => r && r.name === "Chicken" && !completedBounties.has(r.id))
          .filter(deal => {
            const isCoins = Number(deal.coins || 0) > 0;
            const isTicket = !isCoins && deal.items && Object.keys(deal.items).length > 0;
            return (isTicket && wantTicket) || (isCoins && wantCoins);
          })
          .map(deal => Number(deal.level || 0))
      : [];
    const hasGoldEgg = henHasGoldEgg(game);
    const cureCost = henCureCost(game);
    const feedableIds = henScheduleFeedableIds(game);
    const foodCtrlMap = { "Kernel Blend": "hen-food-kernel", Hay: "hen-food-hay",
      NutriBarley: "hen-food-barley", "Mixed Grain": "hen-food-mixed" };
    for (const [id, animal] of Object.entries(game.henHouse?.animals || {})) {
      if (animal.state === "sick") {
        if (bounty?.animalId === id) { ready = true; continue; }
        if (uiEl("hen-cure")?.checked && Number(game.inventory?.["Barn Delight"] || 0) >= cureCost) {
          ready = true; continue;
        }
        if (enabledBountyDeals.length && animal.type === "Chicken") {
          const lvl = henBountyLevel(animal);
          if (enabledBountyDeals.some(dl => lvl >= dl && lvl - dl <= maxDiff)) {
            const sickAwake = Number(animal.awakeAt || 0) > 0 ? henAwakeAt(animal, game) : 0;
            if (sickAwake > now) considerNext(sickAwake + 1000, "Thức");
          }
        }
        continue;
      }
      const awakeAt = henAwakeAt(animal, game);
      if (!hasGoldEgg && uiEl("hen-care")?.checked && henTools.has(animal.item) && Number(game.inventory?.[animal.item] || 0) >= 1) {
        const careAt = henCareAt(animal, awakeAt) + 1000;
        if (now < awakeAt) {
          if (careAt <= now) ready = true;
          else if (careAt < awakeAt) considerNext(careAt, "Chăm");
        }
      }
      const canCollect = animal.state === "ready" && Boolean(uiEl("hen-collect")?.checked) && !animal.reward?.items?.length;
      let canFeed = false;
      if (animal.state !== "ready" && Boolean(uiEl("hen-feed")?.checked) && feedableIds.has(id)) {
        const fav = henFavFood(animal.experience);
        const foodEl = hasGoldEgg ? null : uiEl(foodCtrlMap[fav]);
        const foodAllowed = hasGoldEgg || !foodEl || Boolean(foodEl.checked);
        if (foodAllowed && (!henBlockedMeals.has(id) || henBlockedMeals.get(id).animal !== fingerprint(animal) ||
          requirementsAvailable(henBlockedMeals.get(id), game) ||
          Number(game.inventory?.[henBlockedMeals.get(id).item] || 0) >= henBlockedMeals.get(id).needed)) {
          canFeed = true;
        }
      }
      if (canCollect || canFeed) {
        if (awakeAt <= now) ready = true;
        else considerNext(awakeAt + 1000, "Thức");
      }
    }
    const label = uiEl("hen-timing-status");
    if (label) {
      label.textContent = ready ? "Đã đến mốc chăm/cho ăn/thu sản phẩm; chờ tới lượt Hen House." :
        Number.isFinite(next) ? `Mốc tiếp theo: ${nextKind} lúc ${new Date(next).toLocaleTimeString("vi-VN")} (còn ${henFormatCountdown(next - now)}).` :
        "Chưa có việc phù hợp; kiểm tra tùy chọn và Animal Tools trong kho.";
    }
    return { ready, next, nextKind };
  }
  function henFeedShortfall(needed, owned) {
    return Math.max(0, Math.ceil(Number(needed) - Number(owned || 0)));
  }
  function henSkillLevel(skills, name) {
    const raw = skills?.[name];
    if (raw === true) return 1;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.min(3, Math.floor(n)) : 0;
  }
  function henCollectibleSurfaces(game) {
    return [game?.collectibles, game?.home?.collectibles,
      game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles].filter(Boolean);
  }
  function henHasPlacedCollectible(game, name, now = Date.now()) {
    if (typeof hasBuiltCollectible === "function") return hasBuiltCollectible(game, name, now);
    return henCollectibleSurfaces(game).some(s =>
      Array.isArray(s?.[name]) && s[name].some(i =>
        Boolean(i && i.coordinates !== undefined && i.coordinates !== null &&
          Number(i.readyAt ?? 0) <= now && !i.used)
      )
    );
  }
  function henHasActiveBantamShrine(game, now = Date.now()) {
    const ttl = 7 * 24 * 60 * 60 * 1000;
    const surfaces = henCollectibleSurfaces(game);
    const hasBantam = surfaces.some(s => s?.["Bantam Shrine"]?.some(item =>
      item && item.coordinates !== undefined && !item.removedAt && Number.isFinite(item.createdAt) &&
      item.createdAt + ttl + Number(item.extendedMs || 0) > now));
    if (hasBantam) return true;
    return surfaces.some(s => s?.["Golden Shrine"]?.some(item =>
      item && item.coordinates !== undefined && Number.isFinite(item.placedAt) && item.placedAt <= now));
  }
  function henFeedUnitCost(game, animal, now = Date.now()) {
    let qty = 1;
    if (henHasPlacedCollectible(game, "Fat Chicken")) qty *= 0.9;
    if (henHasPlacedCollectible(game, "Cluckulator")) qty *= 0.75;
    const skills = game?.bumpkin?.skills;
    const effLvl = henSkillLevel(skills, "Efficient Feeding");
    if (effLvl) qty *= [0.95, 0.94, 0.925][effLvl - 1];
    const cluckyLvl = henSkillLevel(skills, "Clucky Grazing");
    if (cluckyLvl) qty *= [0.75, 0.65, 0.5][cluckyLvl - 1];
    for (const debuffSkill of ["Sheepwise Diet", "Cow-Smart Nutrition", "Swill Savvy"]) {
      const lvl = henSkillLevel(skills, debuffSkill);
      if (lvl) qty *= [1.5, 1.55, 1.65][lvl - 1];
    }
    const chonkyLvl = henSkillLevel(skills, "Chonky Feed");
    if (chonkyLvl) qty *= [1.5, 1.75, 2][chonkyLvl - 1];
    if (henHasActiveBantamShrine(game, now)) qty *= 0.95;
    if (animal?.feedBuff?.name === "Honey Treat") qty *= 0.75;
    return qty;
  }
  function henXpUntilReady(xp) {
    const levels = typeof CHICKEN_LEVEL_XP !== "undefined"
      ? CHICKEN_LEVEL_XP
      : [0, 60, 120, 240, 360, 480, 660, 840, 1020, 1200, 1440, 1680, 1920, 2160, 2400, 2720];
    const cur = Math.max(0, Number(xp || 0));
    const maxXp = levels[levels.length - 1];
    if (cur < maxXp) {
      let lvl = 0;
      for (let i = 0; i < levels.length; i++) {
        if (cur >= levels[i]) lvl = i;
        else break;
      }
      return levels[lvl + 1] - cur;
    }
    const cycleXp = maxXp - levels[levels.length - 2];
    return cycleXp - ((cur - maxXp) % cycleXp);
  }
  function henFeedBatchSize(game, animal) {
    const levels = typeof CHICKEN_LEVEL_XP !== "undefined"
      ? CHICKEN_LEVEL_XP
      : [0, 60, 120, 240, 360, 480, 660, 840, 1020, 1200, 1440, 1680, 1920, 2160, 2400, 2720];
    const cur = Math.max(0, Number(animal?.experience || 0));
    let lvl = 0;
    for (let i = 0; i < levels.length; i++) {
      if (cur >= levels[i]) lvl = i;
      else break;
    }
    let foodXp = lvl >= 10 ? 80 : 60;
    const chonkyLvl = henSkillLevel(game?.bumpkin?.skills, "Chonky Feed");
    if (chonkyLvl) foodXp *= [2, 2.5, 3][chonkyLvl - 1];
    const equipped = [
      ...Object.values(game?.bumpkin?.equipped || {}),
      ...Object.values(game?.farmHands?.bumpkins || {}).flatMap(h => Object.values(h?.equipped || {})),
    ];
    if (equipped.includes("Pig Onesie")) foodXp *= 1.05;
    if (Number(animal?.mud?.harvestsRemaining || 0) > 0) foodXp *= 1.25;
    return Math.max(1, Math.ceil((henXpUntilReady(cur) - 1e-9) / foodXp));
  }
  function henFeedBatchCost(game, animal, now = Date.now()) {
    return henFeedUnitCost(game, animal, now) * henFeedBatchSize(game, animal);
  }
  function henFeedableIds(game) {
    const animals = game?.henHouse?.animals || {};
    const entries = Object.entries(animals);
    const level = Math.max(1, Number(game?.henHouse?.level || 1));
    const cap = typeof henCapacity === "function"
      ? henCapacity(game)
      : 10 + (level - 1) * 5 + (henHasPlacedCollectible(game, "Chicken Coop") ? 5 * level : 0);
    if (entries.length <= cap) return new Set(entries.map(([id]) => id));
    const lockedCount = entries.length - cap;
    const oldestFirst = entries
      .map(([id, animal], index) => ({ id, createdAt: Number(animal?.createdAt || 0), index }))
      .sort((a, b) => (a.createdAt !== b.createdAt ? a.createdAt - b.createdAt : a.index - b.index));
    const locked = new Set(oldestFirst.slice(0, lockedCount).map(e => e.id));
    return new Set(entries.map(([id]) => id).filter(id => !locked.has(id)));
  }
  function henDialogFibers(dialog, nodes) {
    const out = Array.isArray(nodes) ? [...nodes] : [];
    if (!dialog || typeof dialog !== "object") return out;
    const seen = new Set(out);
    const kids = dialog.children && typeof dialog.children[Symbol.iterator] === "function" ? [...dialog.children] : [];
    for (const el of [dialog, ...kids]) {
      if (!el || typeof el !== "object") continue;
      const fk = Object.keys(el).find(k => k.startsWith("__reactFiber$") || k.startsWith("__reactContainer$"));
      if (!fk || !el[fk]) continue;
      const stack = [el[fk]];
      let walked = 0;
      while (stack.length && walked++ < 4000) {
        const f = stack.pop();
        if (!f || seen.has(f)) continue;
        seen.add(f);
        out.push(f);
        if (f.sibling) stack.push(f.sibling);
        if (f.child) stack.push(f.child);
      }
    }
    return out;
  }
  function henCloseMixerDialog(dialog, nodes) {
    let closed = false;
    if (dialog) {
      const closeBtn = (typeof workbenchCloseButton === "function" && workbenchCloseButton(dialog)) ||
        (typeof powerCloseButton === "function" && powerCloseButton(dialog));
      if (closeBtn && compostClick(closeBtn)) closed = true;
    }
    if (typeof gameBridge === "function") {
      const modal = gameBridge(nodes)?.animalHouseModal;
      if (typeof modal?.set === "function") {
        modal.set(null);
        closed = true;
      }
    }
    return closed;
  }
  const HEN_BULK_MAX_BATCHES = 10;
  function henBulkItemAllowed(item) {
    if (!item || typeof uiEl !== "function") return false;
    if (henFoodControls[item]) return Boolean(uiEl(henFoodControls[item])?.checked);
    if (item === "Barn Delight") return Boolean(uiEl("hen-cure")?.checked);
    return false;
  }
  function henBulkMixerRows(dialog) {
    if (!dialog || typeof dialog.querySelectorAll !== "function") return [];
    return [...dialog.querySelectorAll('[role="checkbox"][aria-label]')].map(el => {
      const item = (el.getAttribute?.("aria-label") || "").trim();
      return {
        item,
        el,
        checked: el.getAttribute?.("aria-checked") === "true",
        disabled: el.getAttribute?.("aria-disabled") === "true",
        allowed: henBulkItemAllowed(item),
      };
    }).filter(row => row.item);
  }
  function henIsBulkMixerDone(dialog) {
    const text = dialog?.textContent || "";
    return /all\s+requests\s+covered|free\s+feeding\s+active|no\s+requests\s+right\s+now/i.test(text);
  }
  function henBulkMixDisabled(dialog) {
    if (!dialog || typeof dialog.querySelectorAll !== "function") return false;
    if (typeof powerButton === "function" && powerButton(dialog, "Bulk Mix")) return false;
    const norm = v => (v || "").normalize("NFKC").replace(/[\s\u200B-\u200D\uFEFF]+/g, "").toLowerCase();
    return [...dialog.querySelectorAll('button,[role="button"]')].some(el =>
      norm(el.textContent) === "bulkmix" &&
      (el.disabled || el.getAttribute?.("aria-disabled") === "true" ||
        (typeof el.closest === "function" && Boolean(el.closest('[disabled],[aria-disabled="true"],[inert]'))))
    );
  }
  function henIsBulkMixerActive(dialog) {
    if (!dialog) return false;
    if (henBulkMixerRows(dialog).length > 0) return true;
    if (henIsBulkMixerDone(dialog)) return true;
    if (typeof powerButton === "function" && powerButton(dialog, "Bulk Mix")) return true;
    if (henBulkMixDisabled(dialog)) return true;
    return /select\s+foods\s+to\s+mix/i.test(dialog.textContent || "");
  }
  function tickHenMix(task, game, nodes, snapshot) {
    const mix = task.mix;
    const dialog = snapshot.dialogs.find(el => el === mix.dialog) || snapshot.dialogs[0];
    if (mix.stage !== "close" && Date.now() - mix.at > 20000) {
      if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
        log(`Hen House: quá thời gian làm ${mix.item}; đóng máy trộn và bỏ qua gà này.`, "warn");
        if (mix.id != null) task.skipped?.add?.(mix.id);
        mix.dialog = dialog || mix.dialog || null;
        mix.stage = "close";
        mix.at = Date.now();
        mix.closeSent = false;
        mix.timedOut = true;
        if (henCloseMixerDialog(dialog, nodes)) mix.closeSent = true;
        return;
      }
      stop(`Hen House: chưa xác nhận làm ${mix.item}; kiểm tra máy trộn thức ăn.`);
      return;
    }
    if (mix.stage === "open") {
      if (dialog) return;
      const icons = [...document.querySelectorAll("img")].filter(el =>
        /(?:feeder[_-]?machine|grinder)/i.test(el.getAttribute("src") || ""));
      const opener = icons.map(clickableElement).find(el => el && hitPoint(el));
      if (opener && compostClick(opener)) {
        mix.stage = "bulk-tab"; mix.at = Date.now(); mix.bulkTabClicked = false; mix.bulkBatches = 0;
      } else {
        const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
        if (bridge?.animalHouseModal?.set) {
          bridge.animalHouseModal.set("feeder");
          mix.stage = "bulk-tab"; mix.at = Date.now(); mix.bulkTabClicked = false; mix.bulkBatches = 0;
        }
      }
      return;
    }
    if (mix.stage === "close") {
      if (!dialog) { task.mix = null; task.at = Date.now(); return; }
      if (mix.timedOut && Date.now() - mix.at > 5000) {
        henCloseMixerDialog(dialog, nodes);
        task.mix = null;
        task.at = Date.now();
        return;
      }
      if (mix.dialog && dialog !== mix.dialog) return;
      if (!mix.closeSent && henCloseMixerDialog(dialog, nodes)) mix.closeSent = true;
      return;
    }
    if (!dialog) return;
    if (mix.stage === "bulk-tab") {
      mix.dialog = dialog;
      if (henIsBulkMixerActive(dialog)) {
        mix.stage = "bulk-prepare"; mix.at = Date.now();
        return;
      }
      if (!mix.bulkTabClicked) {
        const tab = typeof powerButton === "function" ? powerButton(dialog, "Bulk Mixer") : null;
        if (tab && compostClick(tab)) {
          mix.bulkTabClicked = true; mix.at = Date.now();
          return;
        }
        mix.stage = "select"; mix.at = Date.now();
        return;
      }
      if (Date.now() - mix.at > 2000) {
        mix.stage = "select"; mix.at = Date.now();
      }
      return;
    }
    if (mix.stage === "food-tab") {
      mix.dialog = dialog;
      if (!henIsBulkMixerActive(dialog)) {
        mix.stage = "select"; mix.at = Date.now();
        return;
      }
      if (!mix.foodTabClicked) {
        const tab = typeof powerButton === "function" ? powerButton(dialog, "Food") : null;
        if (tab && compostClick(tab)) {
          mix.foodTabClicked = true; mix.at = Date.now();
          return;
        }
        mix.stage = "select"; mix.at = Date.now();
        return;
      }
      if (Date.now() - mix.at > 2000) {
        mix.stage = "select"; mix.at = Date.now();
      }
      return;
    }
    if (mix.stage === "bulk-verify") {
      if (dialog !== mix.dialog) return;
      const gained = [];
      for (const [name, before] of Object.entries(mix.bulkBefore || {})) {
        const after = Number(game.inventory?.[name] || 0);
        if (after > before) gained.push(`${name} +${Number((after - before).toFixed(2))}`);
      }
      if (gained.length) {
        delete mix.captchaInterrupted;
        mix.bulkBefore = null;
        mix.bulkBatches = (mix.bulkBatches || 0) + 1;
        mix.stage = mix.bulkBatches >= HEN_BULK_MAX_BATCHES ? "close" : "bulk-prepare";
        mix.at = Date.now();
        log(`Hen House (Bulk Mixer): đã trộn ${gained.join(", ")}.`, "success");
      } else if (mix.captchaInterrupted && Date.now() - mix.at > 4000) {
        delete mix.captchaInterrupted;
        mix.bulkBefore = null;
        mix.stage = "bulk-prepare";
        mix.at = Date.now();
        log("Hen House (Bulk Mixer): tiếp tục kiểm tra sau khi giải CAPTCHA.");
      }
      return;
    }
    if (mix.stage === "bulk-prepare") {
      if (dialog !== mix.dialog) return;
      if (Date.now() - mix.at < henInterval()) return;
      if (!uiEl("auto-hen")?.checked || !uiEl("hen-feed")?.checked || !henBulkItemAllowed(mix.item)) {
        mix.stage = "close"; mix.at = Date.now(); return;
      }
      if (henIsBulkMixerDone(dialog)) {
        if (/all\s+requests\s+covered|free\s+feeding\s+active/i.test(dialog.textContent || "") && mix.item) {
          if (!task.bulkCovered) task.bulkCovered = new Set();
          task.bulkCovered.add(mix.item);
        }
        mix.stage = "close"; mix.at = Date.now(); return;
      }
      const rows = henBulkMixerRows(dialog);
      const disallowed = rows.find(r => !r.allowed && r.checked && !r.disabled);
      if (disallowed) {
        if (compostClick(disallowed.el)) mix.at = Date.now();
        return;
      }
      const checkedAllowed = rows.filter(r => r.allowed && r.checked && !r.disabled);
      const bulkBtn = typeof powerButton === "function" ? powerButton(dialog, "Bulk Mix") : null;
      if (checkedAllowed.length > 0 && bulkBtn) {
        mix.bulkBefore = Object.fromEntries(checkedAllowed.map(r => [r.item, Number(game.inventory?.[r.item] || 0)]));
        if (compostClick(bulkBtn)) {
          mix.stage = "bulk-verify"; mix.at = Date.now();
        }
        return;
      }
      if (checkedAllowed.length >= 2 && henBulkMixDisabled(dialog)) {
        const drop = [...checkedAllowed].reverse().find(r => r.item !== mix.item);
        if (drop && compostClick(drop.el)) {
          mix.at = Date.now();
          return;
        }
      }
      const ownedMain = Number(game.inventory?.[mix.item] || 0);
      const mainStillShort = henFeedShortfall(mix.needed, ownedMain) > 0;
      const targetRow = rows.find(r => r.item === mix.item);
      if (mainStillShort && (!targetRow || targetRow.disabled || !checkedAllowed.length)) {
        log(`Hen House (Bulk Mixer): chưa đủ nguyên liệu trộn cả đàn cho ${mix.item}; chuyển sang thẻ Food để trộn lẻ.`);
        mix.stage = "food-tab"; mix.foodTabClicked = false; mix.at = Date.now();
        return;
      }
      mix.stage = "close"; mix.at = Date.now();
      return;
    }
    if (mix.stage === "select") {
      const allNodes = henDialogFibers(dialog, nodes);
      const box = allNodes.find(node => {
        if (!(node.stateNode instanceof HTMLElement) || !dialog.contains(node.stateNode) ||
          typeof node.memoizedProps?.onClick !== "function") return false;
        for (let p = node; p; p = p.return)
          if ((p.key === mix.item || p.key?.endsWith(`$${mix.item}`)) && typeof p.memoizedProps?.isSelected === "boolean") return true;
        return false;
      })?.stateNode;
      if (box) {
        if (!hitPoint(box)) box.scrollIntoView({ block: "nearest", inline: "nearest" });
        if (compostClick(box)) { mix.dialog = dialog; mix.stage = "mix"; mix.at = Date.now(); }
        return;
      }
      const hasItemHeading = (dialog.textContent || "").toLowerCase().includes(mix.item.toLowerCase());
      if (hasItemHeading && powerButton(dialog, "Mix 1")) {
        mix.dialog = dialog;
        mix.stage = "mix";
        mix.at = Date.now();
      }
      return;
    }
    if (dialog !== mix.dialog) return;
    const owned = Number(game.inventory[mix.item] || 0);
    if (mix.stage === "verify") {
      if (owned >= mix.before + mix.amount) {
        delete mix.captchaInterrupted;
        mix.stage = "mix"; mix.at = Date.now();
        log(`Đã làm ${mix.amount} ${mix.item}; kiểm tra phần còn thiếu.`, "success");
      } else if (mix.captchaInterrupted && Date.now() - mix.at > 4000) {
        delete mix.captchaInterrupted;
        mix.stage = "mix"; mix.at = Date.now();
        log(`Hen House: tiếp tục lại làm ${mix.item} sau khi giải CAPTCHA.`);
      }
      return;
    }
    if (Date.now() - mix.at < henInterval()) return;
    const missing = henFeedShortfall(mix.needed, owned);
    if (!missing || !uiEl("auto-hen").checked || !uiEl("hen-feed").checked ||
      !uiEl(`${henFoodControls[mix.item]}`).checked) {
      mix.stage = "close"; mix.at = Date.now(); return;
    }
    const allNodes = henDialogFibers(dialog, nodes);
    const recipe = allNodes.find(node => node.memoizedProps?.details?.item === mix.item &&
      node.memoizedProps?.requirements?.resources)?.memoizedProps.requirements;
    if (!recipe) return;
    if (Object.entries(recipe.resources).some(([item, count]) => Number(game.inventory[item] || 0) < Number(count) * missing) ||
      Number(game.coins || 0) < Number(recipe.coins || 0) * missing) {
      task.skipped.add(mix.id); mix.stage = "close"; mix.at = Date.now();
      henBlockedMeals.set(mix.id, { item: mix.item, needed: mix.needed,
        animal: fingerprint(game.henHouse?.animals?.[mix.id]),
        resources: Object.fromEntries(Object.entries(recipe.resources).map(([name, count]) => [name, Number(count) * missing])),
        coins: Number(recipe.coins || 0) * missing });
      log(`Không đủ nguyên liệu làm ${missing} ${mix.item}; bỏ qua gà ${mix.id} trong lượt này.`);
      return;
    }
    const amount = missing >= 10 && powerButton(dialog, "Mix 10") ? 10 : 1;
    const button = powerButton(dialog, `Mix ${amount}`);
    if (button && compostClick(button)) {
      mix.before = owned; mix.amount = amount; mix.stage = "verify"; mix.at = Date.now();
    }
  }
  function tickHen(startGame = null, sharedNodes = null) {
    if (!henTask) {
      if (!uiEl("auto-hen").checked || !startGame ||
        activeKind || pending || preparedTarget || power || saving || compostTask || honeyTask || itemSelection) return false;
      const now = Date.now();
      if (now < (tickHen._cooldownUntil || 0)) return false;
      if (typeof isBuildingTornadoDisabled === "function" &&
        isBuildingTornadoDisabled(startGame, "Hen House", undefined, now)) {
        const label = uiEl("hen-timing-status");
        if (label) label.textContent = "Hen House đang bị khóa bởi bão Tornado.";
        nextHenCheck = now + 15000;
        return false;
      }
      const bounty = henBountyMatch(startGame, now);
      if (bounty) {
        const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
        const service = context?.gameService;
        const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
        const dispatch = bridge?.dispatch ? (evt => bridge.dispatch(evt)) : (service ? evt => service.send(evt) : null);
        if (dispatch) {
          henTask = { stage: "bounty", mode: "sell", requestId: bounty.deal.id, animalId: bounty.animalId, level: bounty.level, kind: bounty.kind, at: now, home: location.href };
          dispatch({ type: "animal.sold", requestId: bounty.deal.id, animalId: bounty.animalId });
          if (typeof _snapTick === "number") _snapTick = -1;
          status.textContent = `Hen House: đang đổi gà ốm Lv${bounty.level} lấy Bounty ${bounty.kind === "ticket" ? "Vé" : "Coins"}...`;
          return true;
        }
      }
      if (henCanAutoBuy(startGame)) {
        const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
        const service = context?.gameService;
        const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
        const dispatch = bridge?.dispatch ? (evt => bridge.dispatch(evt)) : (service ? evt => service.send(evt) : null);
        if (dispatch) {
          const newId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID() : `ch-${now}-${Math.random().toString(36).slice(2, 8)}`;
          const beforeCount = Object.keys(startGame.henHouse?.animals || {}).length;
          henTask = { stage: "bounty", mode: "buy", id: newId, beforeCount, at: now, home: location.href };
          dispatch({ type: "animal.bought", id: newId, animal: "Chicken" });
          if (typeof _snapTick === "number") _snapTick = -1;
          status.textContent = "Hen House: đang mua gà mới lấp chỗ trống...";
          return true;
        }
      }
      const schedule = henSchedule(startGame, now);
      if (!schedule.ready) {
        nextHenCheck = schedule.next;
        return false;
      }
      henTask = { stage: "enter", at: now, home: location.href, pending: null, skipped: new Set(), bulkCovered: new Set(), mixFallbackIds: new Set() };
    }
    const task = henTask;
    const snapshot = errorDialogSnapshot();
    if (snapshot.blocked) {
      const now = Date.now();
      task.at = now;
      task.captchaInterrupted = true;
      if (task.pending) task.pending.at = now;
      if (task.selecting) task.selecting.at = now;
      if (task.mix) { task.mix.at = now; task.mix.captchaInterrupted = true; }
      status.textContent = "Hen House: đang chờ xử lý CAPTCHA.";
      return true;
    }
    if (task.stage === "bounty") {
      const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
      const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
      const game = state?.context?.state;
      if (!game || !state.matches?.("playing")) return true;
      if (Date.now() - task.at > 15000) {
        henTask = null;
        if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
          log(`Hen House: quá thời gian xác nhận ${task.mode === "sell" ? "đổi Bounty gà ốm" : "mua gà mới"}; tự phục hồi sau 60s.`, "warn");
          tickHen._cooldownUntil = Date.now() + 60000;
          nextHenCheck = tickHen._cooldownUntil;
          return false;
        }
        stop(`Hen House: chưa xác nhận ${task.mode === "sell" ? "đổi Bounty gà ốm" : "mua gà mới"}; đã dừng để tránh gửi lặp.`);
        return true;
      }
      const confirmed = task.mode === "sell"
        ? (!game.henHouse?.animals?.[task.animalId] || Boolean(game.bounties?.completed?.some(c => c?.id === task.requestId)))
        : (Boolean(game.henHouse?.animals?.[task.id]) || Object.keys(game.henHouse?.animals || {}).length > task.beforeCount);
      if (!confirmed) return true;
      log(task.mode === "sell"
        ? `Hen House: đã đổi gà ốm Lv${task.level} lấy Bounty ${task.kind === "ticket" ? "Vé sự kiện" : "Coins"}.`
        : "Hen House: đã mua gà mới lấp chỗ trống.", "success");
      henTask = null;
      if (state.context?.actions?.length && !saving) saving = { started: Date.now(), clicked: false };
      tickHen._cooldownUntil = 0;
      nextHenCheck = 0;
      return true;
    }
    if (snapshot.dialogs.length && (!task.mix || snapshot.dialogs.length > 1)) {
      const now = Date.now();
      task.at = now;
      if (task.pending) task.pending.at = now;
      if (task.selecting) task.selecting.at = now;
      if (task.mix) task.mix.at = now;
      if (!task.dialogStuckAt) task.dialogStuckAt = now;
      if (!task.mix && typeof uiEl === "function" && uiEl("auto-recover")?.checked && now - task.dialogStuckAt > 10000) {
        const nodes = sharedNodes || fibers(reactRoot());
        const d = snapshot.dialogs[snapshot.dialogs.length - 1];
        henCloseMixerDialog(d, nodes);
        task.dialogStuckAt = now;
        log("Hen House: hộp thoại tồn đọng quá 10 giây; đã tự gửi lệnh đóng để tiếp tục.", "warn");
      } else {
        status.textContent = "Hen House: đang chờ hộp thoại đóng; xử lý thủ công nếu cần.";
      }
      return true;
    }
    task.dialogStuckAt = 0;
    const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
    const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
    const game = state?.context?.state;
    if (!game || !state.matches?.("playing")) return true;
    if (task.mix) { tickHenMix(task, game, nodes, snapshot); return true; }
    const inside = /\/hen-house(?:[/?]|$)/.test(location.hash || location.pathname) ||
      (typeof phaserScene === "function" && phaserScene(nodes)?.location === "henHouse");
    const animals = game.henHouse?.animals || {};
    if (task.stage === "enter") {
      if (inside) { task.stage = "work"; initialURL = location.href; }
      else if (task.opened) {
        if (Date.now() - task.at > 15000) { henTask = null; tickHen._cooldownUntil = Date.now() + 60000; log("Chưa vào được Hen House; sẽ thử lại sau."); }
        return true;
      } else {
        let host = nodes.find(node => {
          if (!(node.stateNode instanceof HTMLElement) || typeof node.memoizedProps?.onClick !== "function") return false;
          for (let parent = node.return, depth = 0; parent && depth < 6; parent = parent.return, depth++)
            if (parent.memoizedProps?.name === "Hen House" && typeof parent.memoizedProps?.onClick === "function") return true;
          return false;
        })?.stateNode;
        if (!host) {
          const img = [...document.querySelectorAll('img[alt="Hen House"]')].find(visible);
          host = img && clickableElement(img);
        }
        if (host) {
          if (!hitPoint(host)) host.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
          if (!compostClick(host)) {
            if (!visible(host)) { henTask = null; return false; }
            host.click();
          }
          task.opened = true; task.at = Date.now();
          return true;
        }
        const bridge = gameBridge(nodes);
        if (bridge?.navigateTo) {
          bridge.navigateTo("/hen-house");
          task.opened = true; task.at = Date.now();
          return true;
        }
        henTask = null; return false;
      }
    }
    if (task.stage === "exit") {
      if (!inside) {
        initialURL = location.href;
        const hadSkipped = Boolean(task.skipped?.size);
        henTask = null;
        lastMapBoard = null;
        tickHen._cooldownUntil = hadSkipped ? Date.now() + 60000 : 0;
        nextHenCheck = hadSkipped ? tickHen._cooldownUntil : 0;
        return true;
      }
      if (!task.exitSent) {
        const bridge = gameBridge(nodes);
        const exit = powerButton(document.body, "Exit");
        if (exit && compostClick(exit)) task.exitSent = true;
        else if (bridge?.navigateTo) { bridge.navigateTo("/"); task.exitSent = true; }
      }
      status.textContent = "Hen House: chờ trở về nông trại.";
      return true;
    }
    if (!inside) { stop("Đã rời Hen House ngoài lượt tự động; hãy bấm Bật lại."); return true; }
    if (task.pending) {
      const current = animals[task.pending.id];
      if (current && fingerprint(current) !== task.pending.before) {
        delete task.captchaInterrupted;
        task.bulkCovered?.clear?.();
        task.lastMode = task.pending.mode;
        task.pending = null; task.at = Date.now();
        log("Hen House: đã xác nhận thao tác.", "success");
      } else if (task.captchaInterrupted && Date.now() - task.pending.at > 4000) {
        delete task.captchaInterrupted;
        task.pending = null; task.at = Date.now();
        log("Hen House: tiếp tục lại thao tác sau khi giải CAPTCHA.");
      } else if (Date.now() - task.pending.at > 20000) {
        if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
          log("Hen House: quá thời gian xác nhận thao tác; bỏ qua con gà này để tiếp tục.", "warn");
          if (task.pending.id != null) task.skipped.add(task.pending.id);
          task.pending = null;
          task.at = Date.now();
        } else {
          stop("Hen House: chưa xác nhận thao tác; kiểm tra game rồi bấm Bật.");
        }
      }
      return true;
    }
    if (Date.now() - task.at < henInterval()) return true;
    if (uiEl("auto-hen").checked) {
      const domHasGoldEgg = typeof henHasGoldEgg === "function" ? henHasGoldEgg(game) :
        [game.collectibles, game.home?.collectibles, game.interior?.ground?.collectibles, game.interior?.level_one?.collectibles]
          .filter(Boolean).some(s => s?.["Gold Egg"]?.some(item => item?.coordinates !== undefined));
      const domCureCost = typeof henCureCost === "function" ? henCureCost(game) : 1;
      for (const [id, animal] of Object.entries(animals)) {
      if (task.skipped.has(id)) continue;
      const sickCure = animal.state === "sick";
      if (sickCure && (!uiEl("hen-cure")?.checked || Number(game.inventory["Barn Delight"] || 0) < domCureCost)) continue;
      const cell = document.getElementById(`chicken-${id}`);
      const chickenComponent = nodes.find(node => String(node.memoizedProps?.id) === id &&
        typeof node.memoizedProps?.disabled === "boolean" && !(node.stateNode instanceof HTMLElement));
      if (!chickenComponent || chickenComponent.memoizedProps.disabled) continue;
      const icon = cell?.querySelector('img[alt$=" Chicken"]') || (sickCure ? cell?.querySelector("img") : null);
      if (!icon || !visible(icon)) continue;
      const mode = sickCure ? "sick" : icon.alt.replace(/ Chicken$/, "").toLowerCase();
      if (!["needslove", "idle", "ready", "sick"].includes(mode)) continue;
      if (!sickCure && cell.querySelector('img[alt*="capacity" i]')) continue;
      const request = nodes.find(node => typeof node.memoizedProps?.request === "string" &&
        resourceID(node, animals) === id)?.memoizedProps;
      let item;
      const directCare = mode === "needslove" && uiEl("hen-care").checked && !domHasGoldEgg;
      if (sickCure) {
        item = "Barn Delight";
      } else {
        const awakeAt = henAwakeAt(animal, game), now = Date.now();
        if (directCare ? now >= awakeAt || now < henCareAt(animal, awakeAt) : now < awakeAt) continue;
        if (directCare && henTools.has(request?.request)) item = request.request;
        if (mode === "idle" && uiEl("hen-feed").checked && henFoods.has(request?.request) &&
          uiEl(`${henFoodControls[request.request]}`).checked) item = request.request;
        if (mode === "ready") {
          if (!uiEl("hen-collect").checked || animal.reward?.items?.length) continue;
          item = "Petting Hand";
        } else if (!item) continue;
        else if (Number(game.inventory[item] ?? 0) < (request?.quantity || 1)) {
          if (mode === "idle" && henFoods.has(item)) {
            task.mix = { id, item, needed: Number(request?.quantity || 1), stage: "open", at: Date.now() };
            log(`Hen House: thiếu ${item}; chuẩn bị làm đủ phần ăn cho gà ${id}.`);
            return true;
          }
          continue;
        }
      }
      if (!directCare && context.selectedItem !== item) {
        if (task.selecting?.item === item && Date.now() - task.selecting.at > 10000) {
          task.skipped.add(id); task.selecting = null; continue;
        }
        if (!task.selecting || task.selecting.item !== item) task.selecting = { item, at: Date.now() };
        if (!task.selecting.sent) {
          context.shortcutItem(item); task.selecting.sent = true; task.at = Date.now();
        }
        return true;
      }
      task.selecting = null;
      const host = clickableElement(icon);
      if (host && cell.contains(host) && compostClick(host)) {
        task.pending = { id, before: fingerprint(animal), at: Date.now(), mode };
        log(`Hen House: ${mode === "ready" ? "thu sản phẩm" : `dùng ${item}`} cho gà ${id}.`);
        return true;
      }
      task.skipped.add(id);
      }
    }
    const bridge = gameBridge(nodes);
    if (uiEl("auto-hen").checked && bridge && !document.querySelector('[id^="chicken-"]')) {
      const hasGoldEgg = typeof henHasGoldEgg === "function" ? henHasGoldEgg(game) :
        [game.collectibles, game.home?.collectibles, game.interior?.ground?.collectibles, game.interior?.level_one?.collectibles]
          .filter(Boolean).some(s => s?.["Gold Egg"]?.some(item => item?.coordinates !== undefined));
      const cureCost = typeof henCureCost === "function" ? henCureCost(game) : (() => {
        const eq = [...Object.values(game.bumpkin?.equipped || {}), ...Object.values(game.farmHands?.bumpkins || {}).flatMap(h => Object.values(h?.equipped || {}))];
        return eq.includes("Oracle Syringe") ? 0 : eq.includes("Medic Apron") ? 0.5 : 1;
      })();
      const chickenLevels = [0, 60, 120, 240, 360, 480, 660, 840, 1020, 1200, 1440, 1680, 1920, 2160, 2400, 2720];
      const feedableIds = henFeedableIds(game);
      const favChickenFood = xp => typeof henFavFood === "function" ? henFavFood(xp) : (() => {
        let lv = 0;
        for (let i = 0; i < chickenLevels.length; i++) if (xp >= chickenLevels[i]) lv = i;
        return lv < 3 ? "Kernel Blend" : lv < 6 ? "Hay" : lv < 10 ? "NutriBarley" : "Mixed Grain";
      })();
      for (const [id, animal] of Object.entries(animals)) {
        if (task.skipped.has(id)) continue;
        const sickCure = animal.state === "sick";
        if (sickCure) {
          if (!uiEl("hen-cure")?.checked) continue;
          if (Number(game.inventory["Barn Delight"] || 0) < cureCost) continue;
          task.pending = { id, before: fingerprint(animal), at: Date.now(), mode: "sick" };
          bridge.dispatch({ type: "animal.fed", animal: "Chicken", id, item: "Barn Delight" });
          log(`Hen House (Phaser): chữa bệnh gà ${id}.`);
          return true;
        }
        const awakeAt = henAwakeAt(animal, game), now = Date.now();
        if (now < awakeAt) {
          if (!hasGoldEgg && uiEl("hen-care").checked && now >= henCareAt(animal, awakeAt) &&
            henTools.has(animal.item) && Number(game.inventory[animal.item] || 0) >= 1) {
            bridge.selectItem?.(animal.item);
            task.pending = { id, before: fingerprint(animal), at: Date.now(), mode: "needslove" };
            bridge.dispatch({ type: "animal.loved", animal: "Chicken", id, item: animal.item });
            log(`Hen House (Phaser): dùng ${animal.item} cho gà ${id}.`);
            return true;
          }
          continue;
        }
        if (animal.state === "ready") {
          if (!uiEl("hen-collect").checked || animal.reward?.items?.length) continue;
          task.pending = { id, before: fingerprint(animal), at: Date.now(), mode: "ready" };
          bridge.dispatch({ type: "produce.claimed", animal: "Chicken", id });
          log(`Hen House (Phaser): thu sản phẩm gà ${id}.`);
          return true;
        }
        if (!uiEl("hen-feed").checked || !feedableIds.has(id)) continue;
        if (hasGoldEgg) {
          task.pending = { id, before: fingerprint(animal), at: Date.now(), mode: "idle" };
          bridge.dispatch({ type: "animal.fed", animal: "Chicken", id });
          log(`Hen House (Phaser): cho gà ${id} ăn (Gold Egg).`);
          return true;
        }
        const xp = Number(animal.experience || 0);
        const fav = favChickenFood(xp);
        if (!uiEl(`${henFoodControls[fav]}`)?.checked) continue;
        const batchCost = henFeedBatchCost(game, animal, now);
        const owned = Number(game.inventory[fav] || 0);
        if (!task.bulkCovered?.has(fav) && owned + 1e-9 < batchCost) {
          const needed = Math.max(1, Math.ceil(batchCost));
          task.mix = { id, item: fav, needed, stage: "open", at: Date.now() };
          log(`Hen House (Phaser): thiếu ${fav} (cần ${Number(batchCost.toFixed(3))}); chuẩn bị trộn thức ăn cho gà ${id}.`);
          return true;
        }
        bridge.selectItem?.(fav);
        const before = fingerprint(animal);
        try {
          bridge.dispatch({ type: "animal.fed", animal: "Chicken", id, item: fav });
        } catch (err) {
          const msg = String(err?.message || err || "");
          task.pending = null;
          if (/not (?:have )?enough/i.test(msg)) {
            task.bulkCovered?.delete?.(fav);
            if (!task.mixFallbackIds) task.mixFallbackIds = new Set();
            if (!task.mixFallbackIds.has(id)) {
              task.mixFallbackIds.add(id);
              const needed = Math.max(1, Math.ceil(batchCost));
              task.mix = { id, item: fav, needed, stage: "open", at: Date.now() };
              log(`Hen House (Phaser): game báo thiếu ${fav} (${msg}); chuyển sang trộn thức ăn cho gà ${id}.`, "warn");
              return true;
            }
          }
          task.skipped.add(id);
          log(`Hen House (Phaser): không thể cho gà ${id} ăn ${fav} (${msg}); bỏ qua trong lượt này.`, "warn");
          return true;
        }
        task.pending = { id, before, at: Date.now(), mode: "idle" };
        log(`Hen House (Phaser): cho gà ${id} ăn ${fav}.`);
        return true;
      }
    }
    if (tickSave({ playing: true, unsaved: state.context.actions?.length ?? null, autosaving: false }, true)) return true;
    task.stage = "exit";
    return true;
  }

  let cookingTask = null;
  let petCookRequest = null;
  const petCookBlocked = new Map();
  const cookingNextCheck = new Map();
  const cookingRecipeCache = new Map();
  let fishmarketSingleSlot = false;
  function buildingJobs(building) {
    if (Array.isArray(building?.crafting)) return building.crafting;
    if (Array.isArray(building?.processing)) return building.processing;
    if (building?.producing) return [building.producing];
    if (building?.processing) return [building.processing];
    return [];
  }
  const COOKING_BOOST_SPEED = {
    "Super Totem": 2,
    "Time Warp Totem": 2,
    "Gourmet Hourglass": 2,
    "Legendary Shrine": 2,
    "Boar Shrine": 1.25,
  };
  const COOKING_OIL_RATE = { "Fire Pit": 1, Kitchen: 5, "Smoothie Shack": 8, Bakery: 10, Deli: 12 };
  const COOKING_OIL_CLOCK_RATE = { "Fire Pit": 1.25, Kitchen: 6.75, "Smoothie Shack": 11.5, Bakery: 15.5, Deli: 20 };
  function cookingQueueReadyAts(building, game = null, buildingName = null) {
    const jobs = buildingJobs(building);
    if (!jobs.length) return [];
    if (buildingName === "Fish Market" || Array.isArray(building?.processing) || !game ||
      typeof collectBoostWindows !== "function" || typeof computeReadyAt !== "function" ||
      typeof workAccruedAt !== "function") {
      return jobs.map(job => Number(job.readyAt));
    }
    const windows = collectBoostWindows(game, COOKING_BOOST_SPEED);
    const oil = building?.oilSettledAt !== undefined && COOKING_OIL_RATE[buildingName]
      ? {
          tank: Math.max(Number(building.oil || 0), 0),
          settledAt: Number(building.oilSettledAt),
          ratePerDay: COOKING_OIL_RATE[buildingName],
          clockRatePerDay: COOKING_OIL_CLOCK_RATE[buildingName],
        }
      : null;
    const DAY = 86400000;
    let previousReadyAt;
    let tank = oil ? oil.tank : 0;
    return jobs.map(recipe => {
      const baseDurationMs = recipe?.baseDurationMs;
      const startedAt = recipe?.startedAt ?? previousReadyAt;
      if (baseDurationMs === undefined || startedAt === undefined) {
        previousReadyAt = Number(recipe?.readyAt);
        return previousReadyAt;
      }
      if (!oil || recipe?.oilBoost === undefined || tank <= 0) {
        const readyAt = computeReadyAt(startedAt, baseDurationMs, windows);
        previousReadyAt = readyAt;
        return readyAt;
      }
      const from = Math.max(startedAt, oil.settledAt);
      const speed = 1 / (1 - recipe.oilBoost);
      if (recipe.oilRate === undefined) {
        const fuelled = { from, to: from + (tank / oil.clockRatePerDay) * DAY, speed };
        const readyAt = computeReadyAt(startedAt, baseDurationMs, [...windows, fuelled]);
        previousReadyAt = readyAt;
        const to = Math.min(readyAt, fuelled.to);
        if (to > from) tank -= ((to - from) / DAY) * oil.clockRatePerDay;
        return readyAt;
      }
      const oilRate = recipe.oilRate;
      if (!(oilRate > 0)) {
        const readyAt = computeReadyAt(startedAt, baseDurationMs, windows);
        previousReadyAt = readyAt;
        return readyAt;
      }
      const fuelledWork = Math.min(
        baseDurationMs - workAccruedAt(startedAt, from, windows),
        (tank / oilRate) * DAY
      );
      if (!(fuelledWork > 0)) {
        const readyAt = computeReadyAt(startedAt, baseDurationMs, windows);
        previousReadyAt = readyAt;
        return readyAt;
      }
      const to = computeReadyAt(from, fuelledWork, [...windows, { from, to: from + fuelledWork, speed }]);
      const readyAt = computeReadyAt(startedAt, baseDurationMs, [...windows, { from, to, speed }]);
      previousReadyAt = readyAt;
      tank -= (fuelledWork / DAY) * oilRate;
      return readyAt;
    });
  }
  function cookingHasReady(building, nodes, now = Date.now(), game = null, kind = null) {
    const readyAts = cookingQueueReadyAts(building, game, kind ? COOKING_BUILDINGS[kind] : null);
    return readyAts.some(t => Number.isFinite(t) && t <= now) ||
      nodes.some(node => node.memoizedProps?.buildingId === building.id && node.memoizedProps.readyRecipes?.length > 0);
  }
  function cookingWaitingUntil(building, nodes, now = Date.now(), game = null, kind = null) {
    const readyAts = cookingQueueReadyAts(building, game, kind ? COOKING_BUILDINGS[kind] : null);
    if (!readyAts.length || readyAts.some(t => !Number.isFinite(t) || t <= now)) return 0;
    // A live ready recipe takes precedence over stored timers (boosts can shorten them).
    if (nodes.some(node => node.memoizedProps?.buildingId === building.id &&
      node.memoizedProps.readyRecipes?.length > 0)) return 0;
    return Math.min(...readyAts);
  }
  function cookingCapacity(game, now = Date.now(), kind = null) {
    if (kind === "fishmarket" && fishmarketSingleSlot) return 1;
    const vip = Number(game.inventory?.["Lifetime Farmer Banner"] || 0) > 0 ||
      Number(game.vip?.expiresAt || 0) > now ||
      (!!game.vip?.trialStartedAt && Number(game.vip.trialStartedAt) > now - 7 * 24 * 60 * 60 * 1000);
    return vip ? 4 : 1;
  }
  function cookingQueueFull(game, building, nodes, now = Date.now(), kind = null) {
    const jobs = buildingJobs(building);
    if (jobs.length < cookingCapacity(game, now, kind)) return false;
    const identity = job => String(job.id ?? `${job.name}:${job.readyAt}`);
    const keys = new Set(jobs.map(identity));
    // Modal props stay mounted even while closed and include live boosted timers.
    const live = nodes.map(node => node.memoizedProps).find(p => {
      if (p?.buildingId !== building.id || !Array.isArray(p.readyRecipes) || !Array.isArray(p.queue)) return false;
      const displayed = [...p.readyRecipes, ...p.queue, ...(p.cooking ? [p.cooking] : [])];
      return displayed.length === jobs.length && displayed.every(job => keys.has(identity(job)));
    });
    if (live) return !!live.cooking && live.readyRecipes.length === 0;
    // If the UI is not mounted, only defer while every derived timer is in the future.
    const readyAts = cookingQueueReadyAts(building, game, kind ? COOKING_BUILDINGS[kind] : null);
    return readyAts.every(t => Number.isFinite(t) && t > now);
  }
  function cookingPlanKey(farmId, kind) { return `sfl-cooking-v1:${farmId}:${kind}`; }
  function writeCookingPlan(key, plan) {
    // Persist before clicking so a reload cannot silently submit the same cook again.
    localStorage.setItem(key, JSON.stringify(plan));
  }
  function cookingConfirmed(plan, game, building) {
    const p = plan.pending;
    if (!p) return false;
    const jobs = buildingJobs(building);
    if (p.action === "collect") return jobs.length < p.queue.length;
    return jobs.some(job => job.name === plan.food && !p.queue.includes(String(job.id ?? `${job.name}:${job.readyAt}`))) ||
      Number(game.farmActivity?.[`${plan.food} Cooked`] || 0) > p.activity ||
      Number(game.farmActivity?.[`${plan.food} Crafted`] || 0) > p.activity ||
      Number(game.inventory?.[plan.food] || 0) > p.inventory;
  }
  for (const kind of Object.keys(COOKING_BUILDINGS)) {
    for (let rank = 1; rank <= 4; rank++) {
      for (const id of [`${kind}-food-${rank}`, `${kind}-amount-${rank}`])
        ui.getElementById(id)?.addEventListener("change", () => cookingNextCheck.delete(kind));
    }
  }
  function cookingSlots(kind) {
    const slots = [];
    for (let rank = 1; rank <= 4; rank++) {
      const food = ui.getElementById(`${kind}-food-${rank}`)?.value;
      const amountEl = ui.getElementById(`${kind}-amount-${rank}`);
      const raw = amountEl?.value.trim() || "";
      const qty = Number(raw);
      if (food && food !== "none" && raw !== "" && Number.isInteger(qty) && qty > 0) {
        slots.push({ rank, food, qty, amountEl });
      }
    }
    return slots;
  }

  function hasCookingIngredients(game, recipe, count = 1) {
    if (!recipe || !game?.inventory) return true;
    const resources = recipe.ingredients || recipe.requirements?.resources || recipe.resources;
    if (resources && typeof resources === "object") {
      for (const [item, reqQty] of Object.entries(resources)) {
        if (Number(game.inventory[item] || 0) < Number(reqQty || 0) * count) return false;
      }
    }
    const coins = Number(recipe.coins ?? recipe.requirements?.coins ?? 0);
    if (coins > 0 && Number(game.coins || 0) < coins * count) return false;
    return true;
  }
  function tickCooking(startGame = null, kind = null, sharedNodes = null) {
    const isPetCook = petCookRequest?.kind === kind;
    const isDeliveryCook = typeof deliveryCookRequest !== "undefined" && deliveryCookRequest?.kind === kind;
    // Avoid a full React traversal for disabled, throttled, or blocked kitchens.
    if (!cookingTask && (!startGame || !COOKING_BUILDINGS[kind] || (!enabled[kind] && !isPetCook && !isDeliveryCook) ||
      Date.now() < (cookingNextCheck.get(kind) || 0) || activeKind || pending || preparedTarget ||
      itemSelection || saving || power || woodRow)) return false;
    const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
    const snapshot = context?.gameService?.getSnapshot();
    const c = snapshot?.context, game = c?.state;
    if (!c || !game) return !!cookingTask;
    if (!cookingTask) {
      if (c.visitorId !== undefined || !snapshot.matches("playing") || danger()) return false;
      const label = ui.getElementById(`${kind}-status`);
      const userSlots = enabled[kind] ? cookingSlots(kind) : [];
      const slots = userSlots.length ? userSlots
        : (isPetCook ? [{ rank: 0, food: petCookRequest.food, qty: 1, amountEl: null }]
          : isDeliveryCook ? [{ rank: 0, food: deliveryCookRequest.food, qty: 1, amountEl: null }] : []);
      if (!slots.length) {
        label.textContent = "Chọn món và nhập số lượt nấu (1–1000) ở ô 1 → 4."; return false;
      }
      const { rank: slotRank, food, qty: target } = slots[0];
      if (target > 1000) {
        label.textContent = "Nhập số lượt nấu từ 1 đến 1000."; return false;
      }
      const key = cookingPlanKey(c.farmId, kind);
      let plan;
      try { plan = JSON.parse(localStorage.getItem(key) || "null"); } catch { stop("Không đọc được tiến độ nấu ăn đã lưu."); return true; }
      if (plan?.pending && (plan.food !== food || plan.slotRank !== slotRank) && !errorDialogSnapshot().dialogs.length) {
        delete plan.pending;
      }
      if (!plan || (!plan.pending && (plan.food !== food || plan.slotRank !== slotRank || (plan.target - plan.done) !== target))) {
        plan = { food, target, done: 0, slotRank };
        writeCookingPlan(key, plan);
      }
      const now = Date.now();
      const bName = COOKING_BUILDINGS[kind];
      const buildings = game.buildings?.[bName] || [];
      const isTornadoBlocked = b => typeof isBuildingTornadoDisabled === "function" &&
        isBuildingTornadoDisabled(game, bName, b.id, now);
      const placedReady = buildings.filter(b => b.coordinates && (b.readyAt || 0) <= now);
      const building = plan.pending ? buildings.find(b => b.id === plan.pending.buildingId) :
        placedReady.find(b => !isTornadoBlocked(b));
      if (!plan.pending && !building && placedReady.length > 0 && placedReady.every(isTornadoBlocked)) {
        label.textContent = `${bName} đang bị khóa bởi bão Tornado.`;
        cookingNextCheck.set(kind, now + 15000);
        return false;
      }
      if (!building?.coordinates) { label.textContent = `Chưa có ${bName} đã xây trên đảo.`; return false; }
      if (plan.pending && isTornadoBlocked(building)) {
        label.textContent = `${bName} đang bị khóa bởi bão Tornado.`;
        cookingNextCheck.set(kind, now + 15000);
        return false;
      }
      const waitingUntil = cookingWaitingUntil(building, nodes, now, game, kind);
      const hasReady = cookingHasReady(building, nodes, now, game, kind);
      if (!plan.pending && !hasReady && (cookingQueueFull(game, building, nodes, Date.now(), kind) ||
        plan.done >= plan.target)) {
        label.textContent = waitingUntil
          ? `${COOKING_BUILDINGS[kind]} đang nấu; mốc món chín: ${new Date(waitingUntil).toLocaleTimeString("vi-VN")}.`
          : plan.done >= plan.target
            ? `Đã xong ${plan.done}/${plan.target} lượt ${plan.food}. Đổi món hoặc số lượng để nấu thêm.`
            : `${COOKING_BUILDINGS[kind]} đang nấu và đã đầy hàng chờ; chờ món chín.`;
        // Refresh state periodically for boosts, without opening the kitchen.
        cookingNextCheck.set(kind, waitingUntil ? Math.min(waitingUntil + 1000, Date.now() + 30000) : Date.now() + 5000);
        return false;
      }
      if (!plan.pending && plan.done >= plan.target && !buildingJobs(building).some(job => job.name === plan.food)) {
        label.textContent = `Đã xong ${plan.done}/${plan.target} lượt ${plan.food}. Đổi món hoặc số lượng để nấu thêm.`; return false;
      }
      cookingTask = { kind, buildingId: building.id, farmId: c.farmId, url: location.href, plan, key,
        collectOnly: Boolean(isDeliveryCook && deliveryCookRequest?.collectOnly),
        stage: plan.pending ? "verify" : "open", at: Date.now() };
    }
    const task = cookingTask, name = COOKING_BUILDINGS[task.kind], plan = task.plan;
    const label = ui.getElementById(`${task.kind}-status`);
    const dialogs = errorDialogSnapshot();
    if (c.visitorId !== undefined || c.farmId !== task.farmId || location.href !== task.url) {
      stop(`${name}: farm đã thay đổi; đã dừng.`); return true;
    }
    if (taskGuardCaptcha(task, dialogs.blocked)) return true;
    if (dialogs.dialogs.length > 1) { task.at = Date.now(); return true; }
    if (!snapshot.matches("playing")) return true;
    const building = game.buildings?.[name]?.find(b => b.id === task.buildingId);
    if (!building) { stop(`${name}: không còn tìm thấy bếp.`); return true; }
    const dialog = (task.dialog && dialogs.dialogs.includes(task.dialog)) ? task.dialog : dialogs.dialogs[0];
    const recipesNode = nodes.find(f => f.memoizedProps?.buildingName === name &&
      f.memoizedProps.buildingId === task.buildingId && Array.isArray(f.memoizedProps.recipes) &&
      typeof f.memoizedProps.setSelected === "function");
    const recipes = recipesNode?.memoizedProps;
    const hasPendingCook = task.stage === "verify" && Boolean(plan.pending);
    const cookTimeout = taskEvaluateTimeout(task, Date.now(), {
      timeoutMs: 20000,
      hasPendingAction: hasPendingCook,
      autoRecover: (typeof uiEl === "function" && Boolean(uiEl("auto-recover")?.checked)) || !hasPendingCook,
    });
    if (cookTimeout.action !== "none") {
      if (cookTimeout.action === "recover" || cookTimeout.action === "recover-keep-pending") {
        log(cookTimeout.action === "recover-keep-pending"
          ? `${name}: quá thời gian xác nhận; đóng hộp thoại, giữ nguyên tiến độ chờ và thử lại sau 30s.`
          : `${name}: quá thời gian ở bước ${task.stage}; thử lại sau 30s.`, "warn");
        if (dialog && task.stage !== "open") {
          if (recipes && typeof recipes.onClose === "function") recipes.onClose();
          else { const close = workbenchCloseButton(dialog); if (close) workbenchClick(close); }
        }
        if (cookTimeout.action === "recover-keep-pending" && plan.slotRank === 0 && typeof deliveryCookRequest !== "undefined" && deliveryCookRequest?.kind === task.kind) {
          deliveryCookRequest = null;
        }
        cookingNextCheck.set(task.kind, Date.now() + cookTimeout.deferMs);
        cookingTask = null;
        return false;
      }
      stop(`${name}: chưa xác nhận bước ${task.stage}; giữ tiến độ để tránh nấu lặp.`); return true;
    }
    if (Array.isArray(recipes?.recipes)) {
      cookingRecipeCache.set(`${task.kind}:${task.buildingId}`, recipes.recipes);
    }
    const advance = stage => taskAdvance(task, stage);
    label.textContent = `${plan.food}: đã nấu ${plan.done}/${plan.target} lượt · ${task.stage}`;
    if (task.stage === "verify") {
      if (cookingConfirmed(plan, game, building)) {
        delete task.captchaInterrupted;
        if (plan.pending.action === "cook") {
          plan.done++;
          if (plan.slotRank) {
            const foodSel = ui.getElementById(`${task.kind}-food-${plan.slotRank}`);
            const amtEl = ui.getElementById(`${task.kind}-amount-${plan.slotRank}`);
            const curQty = Number(amtEl?.value || 0);
            if (foodSel?.value === plan.food && amtEl && Number.isFinite(curQty) && curQty > 0) {
              amtEl.value = String(curQty - 1);
              saveSettings();
            }
          }
        }
        delete plan.pending;
        writeCookingPlan(task.key, plan);
        // Refill in the same kitchen after collection (or a confirmed queued cook).
        // Each submission still goes through selection, capacity and button checks.
        const slotFood = plan.slotRank ? ui.getElementById(`${task.kind}-food-${plan.slotRank}`)?.value : null;
        const slotAmt = plan.slotRank ? Number(ui.getElementById(`${task.kind}-amount-${plan.slotRank}`)?.value || 0) : 0;
        const refill = plan.slotRank > 0 && dialog && dialog === task.dialog && (recipes || task.customModal) && enabled[task.kind] &&
          plan.food === slotFood && slotAmt > 0 &&
          plan.done < plan.target && buildingJobs(building).length < cookingCapacity(game, Date.now(), task.kind);
        advance(refill ? "select" : "close");
      } else if (taskShouldRetryPostCaptcha(task, Date.now(), 4000, !plan.pending)) {
        advance("select");
        log(`${name}: tiếp tục lại thao tác sau khi giải CAPTCHA.`);
      }
      return true;
    }
    if (task.stage === "close") {
      if (!dialog) {
        if (c.actions?.length && !saving) saving = { started: Date.now(), clicked: false };
        label.textContent = task.message || `${plan.food}: đã nấu ${plan.done}/${plan.target} lượt; tự thu khi chín.`;
        cookingNextCheck.set(task.kind, Date.now() + (task.message ? 30000 : 3000));
        if (plan.slotRank === 0 && petCookRequest?.kind === task.kind) {
          if (task.message) petCookBlocked.set(plan.food, Date.now() + 60000);
          petCookRequest = null;
        }
        if (plan.slotRank === 0 && typeof deliveryCookRequest !== "undefined" && deliveryCookRequest?.kind === task.kind) {
          if (task.message && typeof deliveryCookBlocked !== "undefined") deliveryCookBlocked.set(deliveryCookRequest.item || plan.food, Date.now() + 60000);
          deliveryCookRequest = null;
        }
        cookingTask = null;
        return true;
      }
      if (task.dialog && dialog !== task.dialog) { stop(`${name}: xuất hiện hộp thoại khác; hãy kiểm tra game.`); return true; }
      if (task.closeSent) return true;
      if (recipes && typeof recipes.onClose === "function") { recipes.onClose(); task.closeSent = true; }
      else {
        const close = workbenchCloseButton(dialog);
        if (close && workbenchClick(close)) task.closeSent = true;
      }
      return true;
    }
    const activeSlotFood = plan.slotRank ? ui.getElementById(`${task.kind}-food-${plan.slotRank}`)?.value : null;
    const activeSlotAmt = plan.slotRank ? Number(ui.getElementById(`${task.kind}-amount-${plan.slotRank}`)?.value || 0) : 0;
    const keepPetCook = plan.slotRank === 0 && petCookRequest?.kind === task.kind && enabled.pet && uiEl("pet-auto-cook")?.checked;
    const keepDeliveryCook = plan.slotRank === 0 && typeof deliveryCookRequest !== "undefined" && deliveryCookRequest?.kind === task.kind && enabled.delivery && uiEl("delivery-auto-cook")?.checked;
    if (!keepPetCook && !keepDeliveryCook && (!enabled[task.kind] || plan.food !== activeSlotFood || activeSlotAmt <= 0)) { advance("close"); return true; }
    if (task.stage === "open") {
      const hasReadyDish = buildingJobs(building).some(job => Number.isFinite(job.readyAt) && job.readyAt <= Date.now()) ||
        nodes.some(node => node.memoizedProps?.buildingId === task.buildingId && node.memoizedProps.readyRecipes?.length > 0);
      if (task.collectOnly && !hasReadyDish) {
        if (dialog) { advance("close"); return true; }
        if (c.actions?.length && !saving) saving = { started: Date.now(), clicked: false };
        label.textContent = `Delivery: đã thu ${plan.food} từ ${name}.`;
        if (typeof deliveryCookRequest !== "undefined" && deliveryCookRequest?.kind === task.kind) deliveryCookRequest = null;
        if (typeof nextDeliveryCheck === "number") nextDeliveryCheck = 0;
        cookingNextCheck.set(task.kind, Date.now() + 2000);
        cookingTask = null;
        return true;
      }
      if (!dialog && !hasReadyDish && cookingQueueFull(game, building, nodes, Date.now(), task.kind)) {
        label.textContent = `${name} đã đầy hàng chờ; chưa mở bếp.`;
        cookingNextCheck.set(task.kind, Date.now() + 30000);
        if (plan.slotRank === 0 && petCookRequest?.kind === task.kind) petCookRequest = null;
        if (plan.slotRank === 0 && typeof deliveryCookRequest !== "undefined" && deliveryCookRequest?.kind === task.kind) deliveryCookRequest = null;
        cookingTask = null;
        return false;
      }
      const nextSlot = cookingSlots(task.kind)[0];
      const checkFood = nextSlot?.food || plan.food;
      const cachedRecipes = cookingRecipeCache.get(`${task.kind}:${task.buildingId}`);
      const cachedRecipe = cachedRecipes?.find(r => r.name === plan.food);
      if (!dialog && !task.collectOnly && checkFood && cachedRecipe && !hasReadyDish && !hasCookingIngredients(game, cachedRecipe, 1)) {
        label.textContent = `${name}: thiếu nguyên liệu nấu ${checkFood}; chưa mở bếp.`;
        cookingNextCheck.set(task.kind, Date.now() + 20000);
        if (plan.slotRank === 0 && petCookRequest?.kind === task.kind) {
          petCookBlocked.set(checkFood, Date.now() + 60000);
          petCookRequest = null;
        }
        if (plan.slotRank === 0 && typeof deliveryCookRequest !== "undefined" && deliveryCookRequest?.kind === task.kind) {
          if (typeof deliveryCookBlocked !== "undefined") deliveryCookBlocked.set(deliveryCookRequest.item || checkFood, Date.now() + 60000);
          deliveryCookRequest = null;
        }
        cookingTask = null;
        return false;
      }
      if (dialog && recipes) {
        task.dialog = dialog;
        advance(task.collectOnly ? "close" : "select");
        return true;
      }
      if (dialog) { cookingNextCheck.set(task.kind, Date.now() + 5000); cookingTask = null; return false; }
      const host = nodes.find(f => {
        if (!(f.stateNode instanceof HTMLElement) || typeof f.memoizedProps?.onClick !== "function") return false;
        let hasName = false, hasId = false;
        for (let p = f; p; p = p.return) {
          if (p.memoizedProps?.name === name) hasName = true;
          if (p.memoizedProps?.buildingId === task.buildingId) hasId = true;
          if (hasName && hasId) return true;
        }
        return false;
      })?.stateNode;
      // Clicking an idle building can collect ready dishes directly. Re-scan next tick.
      if (!task.openSent) {
        if (host && workbenchClick(host)) { task.openSent = true; advance("opened"); }
        else if (!host && gameBridge(nodes)) {
          const ok = task.kind === "fishmarket"
            ? openPhaserModal(nodes, "fishMarket", { buildingId: task.buildingId })
            : openPhaserModal(nodes, "cooking", { building: name, buildingId: task.buildingId });
          if (ok) { task.openSent = true; advance("opened"); }
        }
      }
      return true;
    }
    if (task.stage === "opened") {
      if (dialog && recipes) { task.dialog = dialog; advance("select"); }
      else if (dialog && task.kind === "fishmarket" && Date.now() - task.at > 1000) {
        task.dialog = dialog; task.customModal = true; advance("select");
      }
      else if (!dialog && Date.now() - task.at > 1500) { advance("close"); }
      return true;
    }
    if (!dialog || dialog !== task.dialog || (!recipes && !task.customModal)) return true;
    // Keep the picker forward compatible with recipes added by the game.
    if (recipes) {
      const foodSelects = [1, 2, 3, 4].map(rank => ui.getElementById(`${task.kind}-food-${rank}`)).filter(Boolean);
      for (const recipe of recipes.recipes) {
        for (const select of foodSelects) {
          if (![...select.options].some(option => option.value === recipe.name))
            select.add(new Option(recipe.name, recipe.name));
        }
      }
    }
    if (task.stage === "select") {
      if (task.customModal) {
        if (workbenchToolSelected(dialog, nodes, plan.food)) { advance("act"); return true; }
        const box = nodes.find(node => {
          if (!(node.stateNode instanceof HTMLElement) || !dialog.contains(node.stateNode) || typeof node.memoizedProps?.onClick !== "function") return false;
          for (let p = node; p; p = p.return)
            if ((p.key === plan.food || p.key?.endsWith(`$${plan.food}`)) && typeof p.memoizedProps?.isSelected === "boolean") return true;
          return false;
        })?.stateNode || powerButton(dialog, plan.food);
        if (box && !hitPoint(box)) box.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
        if (box && workbenchClick(box)) advance("selected");
        else if (Date.now() - task.at > 3000) { task.message = `${name}: không tìm thấy ${plan.food}.`; advance("close"); }
        return true;
      }
      const selected = recipes.recipes.find(recipe => recipe.name === plan.food);
      if (!selected) { task.message = `${plan.food} chưa có trong danh sách món hiện tại của game.`; advance("close"); return true; }
      if (recipes.selected?.name !== plan.food) { recipes.setSelected(selected); advance("selected"); }
      else advance("act");
      return true;
    }
    if (task.stage === "selected") {
      if (task.customModal) {
        if (workbenchToolSelected(dialog, nodes, plan.food) || Date.now() - task.at > 1000) advance("act");
        return true;
      }
      if (recipes.selected?.name === plan.food) advance("act");
      return true;
    }
    if (task.stage === "act") {
      if (!task.customModal && recipes.selected?.name !== plan.food) { advance("select"); return true; }
      const collect = task.customModal
        ? Boolean(powerButton(dialog, "Collect") || powerButton(dialog, "Thu thập"))
        : recipes.readyRecipes?.length > 0;
      if (!collect && plan.done >= plan.target) { task.message = `Đủ ${plan.target} lượt; đang chờ món chín để thu.`; advance("close"); return true; }
      // Recheck capacity immediately before submission; ready dishes are collected first.
      const capacity = cookingCapacity(game, Date.now(), task.kind);
      if (!collect && buildingJobs(building).length >= capacity) {
        task.message = `${name}: hàng chờ đã đầy; chờ món chín.`;
        advance("close"); return true;
      }
      const button = collect
        ? powerButton(dialog, "Collect") || powerButton(dialog, "Thu thập")
        : powerButton(dialog, "Cook") || powerButton(dialog, "Nấu") ||
          powerButton(dialog, "Craft") || powerButton(dialog, "Craft 1") || powerButton(dialog, "Chế tạo") ||
          powerButton(dialog, "Process") || powerButton(dialog, "Make") ||
          (capacity > 1 && (powerButton(dialog, "Add to Queue") || powerButton(dialog, "Thêm vào hàng chờ")));
      if (!button) {
        if (task.kind === "fishmarket") {
          console.log("[AutoBot] Fish Market debug:", {
            food: plan.food,
            building,
            buttons: [...dialog.querySelectorAll('button,[role="button"]')].map(b => ({
              text: b.textContent?.trim(),
              disabled: Boolean(b.disabled || b.closest('[disabled],[aria-disabled="true"],[inert]')),
            })),
          });
        }
        if (task.kind === "fishmarket" && !collect && buildingJobs(building).length >= 1 &&
          !powerButton(dialog, "Add to Queue") && !powerButton(dialog, "Thêm vào hàng chờ")) {
          fishmarketSingleSlot = true;
        }
        task.message = `${name}: bếp đang bận hoặc chưa đủ nguyên liệu; sẽ kiểm tra lại.`; advance("close"); return true;
      }
      plan.pending = { action: collect ? "collect" : "cook", buildingId: task.buildingId,
        queue: buildingJobs(building).map(job => String(job.id ?? `${job.name}:${job.readyAt}`)),
        activity: Number(game.farmActivity?.[`${plan.food} Cooked`] || 0), inventory: Number(game.inventory?.[plan.food] || 0) };
      writeCookingPlan(task.key, plan);
      if (workbenchClick(button)) advance("verify");
      else { delete plan.pending; writeCookingPlan(task.key, plan); }
      return true;
    }
    return true;
  }

  // Social actions use the same game-service events as the visitor controls.
  // Never send another effect until the server has confirmed the previous one.
  let socialTask = null;
  const SOCIAL_PROJECT_CHEERS = {
    "Big Orange": 25, "Big Apple": 50, "Big Banana": 200,
    "Basic Cooking Pot": 10, "Expert Cooking Pot": 50, "Advanced Cooking Pot": 100,
    "Farmer's Monument": 100, "Woodcutter's Monument": 1000, "Miner's Monument": 10000,
    "Teamwork Monument": 100, Cornucopia: 1000, "Poseidon's Throne": 2000,
    "Crystal Altar": 1000, "Ascension Monument": 1000, "Duende Monument": 1000,
  };
  const socialDay = () => new Date().toISOString().slice(0, 10);
  const socialDailyMemory = new Set();
  const socialDailyKey = (owner, target, action) => `sfl-social-daily:${owner}:${socialDay()}:${target}:${action}`;
  function socialDoneToday(owner, target, action) {
    const key = socialDailyKey(owner, target, action);
    try { return socialDailyMemory.has(key) || localStorage.getItem(key) === "done"; } catch { return socialDailyMemory.has(key); }
  }
  function rememberSocialDone(owner, target, action) {
    const key = socialDailyKey(owner, target, action);
    socialDailyMemory.add(key);
    try { localStorage.setItem(key, "done"); } catch {}
  }
  function socialFarmEntries(text) {
    const tokens = String(text || "").trim().split(/[\s,;]+/).filter(Boolean);
    const seen = new Map();
    for (const token of tokens) {
      const match = token.match(/^(\d+)(?::(hc|ch|h|c|-))?$/);
      if (!match || !Number.isSafeInteger(Number(match[1])) || Number(match[1]) <= 0)
        throw new Error("Farm ID phải là số nguyên dương; nhập mỗi farm trên một dòng.");
      const id = Number(match[1]), flags = match[2];
      if (!seen.has(id)) {
        seen.set(id, {
          id,
          help: flags ? flags.includes("h") : true,
          cheer: flags ? flags.includes("c") : true,
        });
      }
    }
    return [...seen.values()];
  }
  function socialFarmIDs(text) {
    return socialFarmEntries(text).map(entry => entry.id);
  }
  function socialSurfaces(game) {
    return [game.collectibles, game.home?.collectibles, game.interior?.ground?.collectibles,
      game.interior?.level_one?.collectibles].filter(Boolean);
  }
  function socialHelpActions(game) {
    if (!game.socialFarming || !game.collectibles) throw new Error("Chưa đọc được dữ liệu giúp farm.");
    const actions = Object.keys(game.socialFarming.clutter?.locations || {}).map(id =>
      ({ type: "garbage.collected", id }));
    const surfaces = socialSurfaces(game);
    const placed = name => surfaces.some(items => items[name]?.some(item => item.coordinates));
    for (const [project, value] of Object.entries(game.socialFarming.villageProjects || {})) {
      if (!placed(project) || value.helpedAt) continue;
      if (!(project in SOCIAL_PROJECT_CHEERS)) {
        console.warn(`[AutoBot] Bỏ qua dự án chưa hỗ trợ trong SOCIAL_PROJECT_CHEERS: ${project}`);
        continue;
      }
      if ((value.cheers || 0) < SOCIAL_PROJECT_CHEERS[project]) actions.push({ type: "project.helped", project });
    }
    const petHouse = game.buildings?.["Pet House"]?.some(item => item.coordinates);
    for (const [pet, value] of Object.entries(game.pets?.common || {})) {
      if (!value.visitedAt && (placed(pet) || petHouse && game.petHouse?.pets?.[pet]?.some(item => item.coordinates)))
        actions.push({ type: "pet.visitingPets", pet });
    }
    for (const [id, value] of Object.entries(game.pets?.nfts || {})) {
      if (!value.visitedAt && (["farm", "home", "interior", "level_one"].includes(value.location) ||
        petHouse && value.location === "petHouse")) actions.push({ type: "pet.visitingPets", pet: Number(id) });
    }
    return actions;
  }
  function socialHelpLimit(game) {
    const surfaces = socialSurfaces(game);
    const monuments = ["Farmer's Monument", "Woodcutter's Monument", "Miner's Monument", "Teamwork Monument"];
    const bonus = monuments.filter(name =>
      (game.socialFarming?.villageProjects?.[name]?.cheers || 0) >= SOCIAL_PROJECT_CHEERS[name] &&
      surfaces.some(items => items[name]?.some(item => item.coordinates && !item.used && (item.readyAt || 0) <= Date.now()))).length;
    const bought = (game.socialFarming?.helpIncrease?.boughtAt || []).filter(date => {
      const value = new Date(date);
      return Number.isFinite(value.getTime()) && value.toISOString().slice(0, 10) === socialDay();
    }).length;
    return 5 + bonus + bought;
  }
  function socialCheered(game, farmId) {
    const given = game.socialFarming?.cheersGiven;
    return given?.date === socialDay() && given.farms?.some(id => Number(id) === farmId);
  }
  function socialReport(message) {
    uiEl("social-status").textContent = message;
    if (socialTask) status.textContent = message;
  }
  let socialLastKey = "";
  uiEl("social-again").addEventListener("click", () => {
    if (socialTask) return socialReport("Đang chạy danh sách, hãy chờ hoàn tất.");
    if (socialLastKey) { try { localStorage.removeItem(socialLastKey); } catch {} }
    socialLastKey = "";
    socialReport("Đã xếp lại danh sách. Bật bot để chạy; vẫn kiểm tra lượt đã giúp/Cheers hôm nay.");
  });
  const GIANT_FRUITS = ["Big Orange", "Big Apple", "Big Banana"];
  let giantFruitTask = null, nextGiantFruitCheck = 0;
  function giantFruitRefreshButton(dialog) {
    const buttons = [...dialog.querySelectorAll('button,[role="button"]')].filter(el =>
      visible(el) && !el.closest('[disabled],[aria-disabled="true"],[inert]'));
    return buttons.find(btn => {
      const text = (btn.textContent || "").trim();
      if (!text || /^(cancel|close|complete|ok)$/i.test(text)) return false;
      if (/obsidian|gem/i.test(text)) return false;
      if ([...btn.querySelectorAll("img")].some(img => /obsidian|gem/i.test(`${img.src} ${img.alt}`))) return false;
      const hasCoinImg = [...btn.querySelectorAll("img")].some(img => /coin/i.test(`${img.src} ${img.alt}`));
      return hasCoinImg || /\b(start|restart|refresh|reset|renew|another)\b/i.test(text);
    }) || null;
  }
  function findCollectibleHost(nodes, name) {
    return nodes.find(node => {
      if (!(node.stateNode instanceof HTMLElement) || typeof node.memoizedProps?.onClick !== "function") return false;
      for (let p = node.return, depth = 0; p && depth < 6; p = p.return, depth++)
        if (p.memoizedProps?.name === name) return true;
      return false;
    })?.stateNode || null;
  }
  function tickGiantFruit(startGame = null, sharedNodes = null) {
    if (!giantFruitTask) {
      if (!startGame || !uiEl("auto-giant-fruit")?.checked || Date.now() < nextGiantFruitCheck ||
        activeKind || pending || preparedTarget || itemSelection || saving || power || henTask ||
        compostTask || honeyTask || seedBuyTask || axeRestockTask || saltTask || cookingTask ||
        flowerPlantTask || socialTask) return false;
      const hasFruit = name => typeof hasBuiltCollectible === "function"
        ? hasBuiltCollectible(startGame, name)
        : [startGame?.collectibles, startGame?.home?.collectibles, startGame?.interior?.ground?.collectibles, startGame?.interior?.level_one?.collectibles]
            .filter(Boolean).some(s => Array.isArray(s?.[name]) && s[name].some(item =>
              Boolean(item && item.coordinates !== undefined && item.coordinates !== null &&
                Number(item.readyAt ?? 0) <= Date.now() && !item.used)));
      const target = GIANT_FRUITS.find(name =>
        hasFruit(name) &&
        (startGame.socialFarming?.villageProjects?.[name]?.cheers || 0) >= SOCIAL_PROJECT_CHEERS[name]);
      if (!target) return false;
      giantFruitTask = { name: target, stage: "open", at: Date.now() };
    }
    const task = giantFruitTask, snapshot = errorDialogSnapshot();
    if (snapshot.blocked) { task.at = Date.now(); return true; }
    const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
    const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
    const game = state?.context?.state;
    if (!game || !state.matches?.("playing")) return true;
    const dialog = snapshot.dialogs[snapshot.dialogs.length - 1];
    if (Date.now() - task.at > 20000) {
      log(`${task.name}: quá thời gian ở bước ${task.stage}; thử lại sau.`, "warn");
      if (dialog) { const close = workbenchCloseButton(dialog) || powerButton(dialog, "Cancel"); if (close) workbenchClick(close); }
      giantFruitTask = null;
      nextGiantFruitCheck = Date.now() + 10000;
      return false;
    }
    if (task.stage === "open") {
      if (dialog) { giantFruitTask = null; nextGiantFruitCheck = Date.now() + 5000; return false; }
      const host = findCollectibleHost(nodes, task.name);
      if (!(host ? workbenchClick(host) : openPhaserModal(nodes, "villageProject", { project: task.name }))) {
        giantFruitTask = null; nextGiantFruitCheck = Date.now() + 5000; return false;
      }
      task.stage = "complete"; task.at = Date.now();
      return true;
    }
    if (task.stage === "close") {
      if (!dialog) {
        if (task.completed || task.refreshed) {
          if (!saving) saving = { started: Date.now(), clicked: false };
        }
        giantFruitTask = null; nextGiantFruitCheck = Date.now() + 5000;
        return true;
      }
      if (!task.closeSent) {
        const close = workbenchCloseButton(dialog) || powerButton(dialog, "Cancel");
        if (close && workbenchClick(close)) task.closeSent = true;
      }
      return true;
    }
    if (task.stage === "complete") {
      if (!dialog) return true;
      const btn = powerButton(dialog, "Complete");
      if (btn && workbenchClick(btn)) {
        task.stage = "verifyComplete"; task.at = Date.now();
        return true;
      }
      if (giantFruitRefreshButton(dialog)) {
        task.stage = "refresh"; task.at = Date.now();
        return true;
      }
      if (Date.now() - task.at > 3000) { task.stage = "close"; task.at = Date.now(); }
      return true;
    }
    if (task.stage === "verifyComplete") {
      const cheers = game.socialFarming?.villageProjects?.[task.name]?.cheers || 0;
      if (cheers < SOCIAL_PROJECT_CHEERS[task.name]) {
        task.completed = true;
        log(`${task.name}: đã nhận thưởng hoàn thành.`, "success");
        task.stage = "refresh"; task.at = Date.now();
      }
      return true;
    }
    if (task.stage === "refresh") {
      if (!dialog) {
        if (!task.reopenTried) {
          task.reopenTried = true;
          const host = findCollectibleHost(nodes, task.name);
          if (host ? workbenchClick(host) : openPhaserModal(nodes, "villageProject", { project: task.name })) { task.at = Date.now(); return true; }
        }
        if (Date.now() - task.at > 2000) {
          if (!saving) saving = { started: Date.now(), clicked: false };
          giantFruitTask = null; nextGiantFruitCheck = Date.now() + 5000;
        }
        return true;
      }
      const btn = giantFruitRefreshButton(dialog);
      if (btn && workbenchClick(btn)) {
        task.refreshed = true;
        task.stage = "verifyRefresh"; task.at = Date.now();
        log(`${task.name}: đã bấm làm mới bằng Coin.`, "success");
        return true;
      }
      if (Date.now() - task.at > 2500) {
        log(`${task.name}: không thấy nút làm mới bằng Coin (có thể thiếu Coin hoặc đã tự làm mới).`, "warn");
        task.stage = "close"; task.at = Date.now();
      }
      return true;
    }
    if (task.stage === "verifyRefresh") {
      if (!dialog || Date.now() - task.at > 2500) { task.stage = "close"; task.at = Date.now(); }
      return true;
    }
    return true;
  }

  function tickSocial(nodes = null) {
    const service = gameContext(nodes ?? fibers(reactRoot()))?.gameService;
    const snapshot = service?.getSnapshot();
    const c = snapshot?.context;
    if (!c) return !!socialTask;
    const visiting = c.visitorId !== undefined;
    const help = uiEl("social-help").checked;
    const cheer = uiEl("social-cheer").checked;
    if (!socialTask) {
      if (visiting || /\/visit\//.test(location.hash)) {
        stop("Đang ở farm bạn bè. Hãy bấm End visit về farm nhà trước khi bật bot.");
        return true;
      }
      if (!help && !cheer) return false;
      if (!snapshot.matches("playing") || pending || preparedTarget || itemSelection || saving || power ||
        woodRow || saltTask || axeRestockTask || seedBuyTask || henTask || compostTask || honeyTask) return false;
      // Let the normal dialog/safety handler settle the home screen first.
      if (danger()) return false;
      const allEntries = socialFarmEntries(uiEl("social-farms").value).filter(e => e.id !== Number(c.farmId));
      if (!allEntries.length) { socialReport("Nhập Farm ID bạn bè để bắt đầu."); return false; }
      const activeEntries = allEntries.filter(e => (help && e.help) || (cheer && e.cheer));
      if (!activeEntries.length) { socialReport("Chưa có Farm ID nào bật Giúp hoặc Cheers."); return false; }
      const limit = Math.min(100, Math.max(1, Math.floor(Number(uiEl("social-limit").value) || 5)));
      const selectedEntries = activeEntries.slice(0, limit);
      const sig = selectedEntries.map(e => `${e.id}:${(e.help ? "h" : "") + (e.cheer ? "c" : "")}`).join(",");
      const key = `sfl-social:${c.farmId}:${socialDay()}:${help}:${cheer}:${sig}:${limit}`;
      if (socialLastKey === key) return false;
      socialLastKey = key;
      try {
        if (localStorage.getItem(key)) return false;
        localStorage.setItem(key, "started");
      } catch {}
      socialTask = { owner: Number(c.farmId), entries: selectedEntries, ids: selectedEntries.map(e => e.id), index: 0, help, cheer,
        stage: "save", at: Date.now(), url: location.href, helped: 0, cheered: 0, key };
    }
    const task = socialTask;
    const clearBatchLock = () => {
      try { localStorage.removeItem(task.key); } catch {}
      socialLastKey = "";
    };
    const target = task.ids[task.index];
    if (!navigator.onLine || document.querySelector(CAPTCHA_SELECTOR)) {
      clearBatchLock();
      stop("Bạn bè: mất mạng hoặc CAPTCHA; hãy xử lý rồi về farm nhà."); return true;
    }
    const normSocialUrl = u => String(u || "").replace(/#\/?$/, "");
    const allowedVisitHash = Boolean(target) && location.hash === `#/visit/${target}` &&
      task.stage !== "save" && task.stage !== "saved" && task.stage !== "next";
    const allowedHomeReturn = task.stage === "home" &&
      normSocialUrl(location.href) === normSocialUrl(String(task.url || "").replace(/#\/visit\/[^#]*$/, "#/"));
    if (normSocialUrl(location.href) !== normSocialUrl(task.url) && !allowedVisitHash && !allowedHomeReturn) {
      clearBatchLock();
      stop("Bạn bè: đã chuyển trang thủ công; dừng danh sách."); return true;
    }
    // Các bước thông thường timeout sau 45 giây.
    // Riêng loaded phải chờ theo timeout tải farm riêng.
    if (task.stage !== "loaded" && Date.now() - task.at > 120000) {
      clearBatchLock();
      stop(`Bạn bè: chưa xác nhận bước ${task.stage}; không gửi lặp. Hãy kiểm tra game và về farm nhà.`);
      return true;
    }
    const advance = stage => { task.stage = stage; task.at = Date.now(); };
    const send = (event, stage) => { advance(stage); service.send(event); };
    const abortVisitAndSkip = msg => {
      if (typeof log === "function") log(msg, "warn");
      if (typeof gameBridge === "function") gameBridge(nodes)?.farmModal?.close?.("farmHelped");
      if (/\/visit\//.test(location.hash)) {
        location.hash = "#/";
        task.url = location.href;
      }
      send({ type: "END_VISIT" }, "home");
    };
    const currentEntry = task.entries?.[task.index];
    const farmHelp = Boolean(task.help && help && (currentEntry ? currentEntry.help : true));
    const farmCheer = Boolean(task.cheer && cheer && (currentEntry ? currentEntry.cheer : true));
    socialReport(`Bạn bè ${Math.min(task.index + 1, task.ids.length)}/${task.ids.length} · Farm ${target || task.owner} · ${task.stage} · Giúp ${task.helped}, Cheers ${task.cheered}`);
    if (task.stage === "save") {
      if (visiting || Number(c.farmId) !== task.owner) throw new Error("Không ở đúng farm nhà.");
      if (!snapshot.matches("playing")) return true;
      if (c.actions?.length) send({ type: "SAVE" }, "saved");
      else advance("next");
      return true;
    }
    if (task.stage === "saved") {
      if (snapshot.matches("playing") && !c.actions?.length) advance("next");
      return true;
    }
    if (task.stage === "next") {
      if (!snapshot.matches("playing") || visiting || Number(c.farmId) !== task.owner) return true;
      if (target && (!farmHelp || socialDoneToday(task.owner, target, "help")) &&
        (!farmCheer || socialDoneToday(task.owner, target, "cheer") || socialCheered(c.state, target))) {
        task.index++; advance("next"); return true;
      }
      if (!target || (!help && !cheer)) {
        socialTask = null;
        try { localStorage.setItem(task.key, "done"); } catch {}
        socialReport(`Hoàn tất ${task.index} farm · Đã giúp ${task.helped}, Cheers ${task.cheered}. Đã về farm nhà.`);
        initialURL = location.href;
        return true;
      }
      advance("loaded");
      task.visitTriedHash = false;
      service.send({ type: "VISIT", landId: target });
      return true;
    }
    if (task.stage === "home") {
      if (!visiting && !/\/visit\//.test(location.hash) &&
        snapshot.matches("playing") && Number(c.farmId) === task.owner) {
        task.url = location.href;
        initialURL = location.href;
        task.index++;
        advance("next");
      }
      return true;
    }
    const effectState = task.stage === "helpConfirm" ? "helpingFarm" :
      task.stage === "cheerConfirm" ? "cheeringFarmVisiting" : null;
    if (snapshot.matches("landToVisitNotFound")) {
      abortVisitAndSkip(`Bạn bè: không tìm thấy hoặc lỗi tải farm ${target}; về farm nhà và bỏ qua sang farm tiếp theo.`);
      return true;
    }
    if (effectState && snapshot.matches(`${effectState}Failed`)) {
      if (typeof log === "function") {
        log(`Bạn bè: lỗi xác nhận ${task.stage === "helpConfirm" ? "Giúp" : "Cheers"} ở farm ${target}; bỏ qua và về farm nhà.`, "warn");
      }
      send({ type: "CONTINUE" }, "return");
      return true;
    }
    if (effectState && snapshot.matches(`${effectState}Success`)) {
      if (!visiting || Number(c.visitorId) !== task.owner || Number(c.farmId) !== target)
        throw new Error("Sai farm khi xác nhận giúp/Cheers.");
      service.send({ type: "CONTINUE" });
      return true;
    }

    if (task.stage === "loaded") {
      const stateValue = typeof snapshot.value === "string"
        ? snapshot.value
        : JSON.stringify(snapshot.value);
      const isVisitingNow = visiting || /\/visit\//.test(location.hash) ||
        snapshot.matches?.("visiting") === true;

      if (isVisitingNow && c.state) {
        if (!c.visitorState) return true;
        if (c.visitorId !== undefined && Number(c.visitorId) !== task.owner) {
          return true;
        }
        if (target && Number(c.farmId) !== target) {
          return true;
        }
        task.url = location.href;
        advance("help");
        return true;
      }

      if (!task.visitTriedHash && Date.now() - task.at > 2000 && !isVisitingNow) {
        task.visitTriedHash = true;
        location.hash = `#/visit/${target}`;
        task.url = location.href;
        return true;
      }

      if (snapshot.matches?.("visitingFailed")) {
        abortVisitAndSkip(`Bạn bè: lỗi tải farm ${target}; về farm nhà và bỏ qua sang farm tiếp theo.`);
        return true;
      }

      if (Date.now() - task.at > 25000) {
        abortVisitAndSkip(`Bạn bè: không vào được farm ${target} (state=${stateValue}); về farm nhà và bỏ qua sang farm tiếp theo.`);
        return true;
      }

      return true;
    }

    if (!visiting) return true;
    if (c.visitorId !== undefined && Number(c.visitorId) !== task.owner) return true;
    if (target && Number(c.farmId) !== target) return true;
    const own = c.visitorState;
    if (!own || !c.state) return true;
    socialReport(`Bạn bè ${task.index + 1}/${task.ids.length} · Farm ${target} · ${task.stage} · Đã giúp ${task.helped}, Cheers ${task.cheered}. Còn ${Math.max(0, socialHelpLimit(own) - (c.totalHelpedToday || 0))} lượt giúp, ${Number(own.inventory?.Cheer || 0)} Cheers.`);
    if (task.stage === "helpAction") {
      if (!socialHelpActions(c.state).some(action => JSON.stringify(action) === task.action)) advance("help");
      return true;
    }
    if (task.stage === "helpConfirm") {
      if (c.hasHelpedPlayerToday === true) { rememberSocialDone(task.owner, target, "help"); task.helped++; advance("cheer"); }
      return true;
    }
    if (task.stage === "cheerConfirm") {
      if (socialCheered(own, target)) { rememberSocialDone(task.owner, target, "cheer"); task.cheered++; advance("return"); }
      return true;
    }
    if (task.stage === "help") {
      if (c.hasHelpedPlayerToday === true) rememberSocialDone(task.owner, target, "help");
      if (!farmHelp || c.hasHelpedPlayerToday === true || socialDoneToday(task.owner, target, "help") ||
        !Number.isFinite(c.totalHelpedToday) || c.totalHelpedToday >= socialHelpLimit(own)) {
        advance("cheer"); return true;
      }
      const action = socialHelpActions(c.state)[0];
      if (action) {
        task.action = JSON.stringify(action);
        send({ ...action, visitedFarmId: target, totalHelpedToday: c.totalHelpedToday }, "helpAction");
      } else send({ type: "farm.helped", effect: { type: "farm.helped", visitedFarmId: target } }, "helpConfirm");
      return true;
    }
    if (task.stage === "cheer") {
      if (farmCheer && Number(own.inventory?.Cheer || 0) > 0 && !socialCheered(own, target))
        send({ type: "farm.cheered", effect: { type: "farm.cheered", cheeredFarmId: target, visitedFarmId: target } }, "cheerConfirm");
      else advance("return");
      return true;
    }
    if (task.stage === "return") {
      if (typeof gameBridge === "function") gameBridge(nodes)?.farmModal?.close?.("farmHelped");
      if (/\/visit\//.test(location.hash)) {
        location.hash = "#/";
        task.url = location.href;
      }
      send({ type: "END_VISIT" }, "home");
    }
    return true;
  }

  let flowerPlantTask = null, nextFlowerCheck = 0;
  function flowerHarvestChoice(game, nodes) {
    // Read the game's rendered growth stage; its timer includes temporary boosts.
    for (const f of nodes) {
      const p = f.memoizedProps;
      if (!p?.flower || p.id === undefined) continue;
      const bed = game.flowers?.flowerBeds?.[p.id], flower = bed?.flower;
      if (!flower || flower.dirty || !Number.isFinite(bed.x) || !Number.isFinite(bed.y) ||
        p.flower.plantedAt !== flower.plantedAt || p.flower.name !== flower.name) continue;
      const expected = `/${flower.name.toLowerCase().replace(/ /g, "_")}_ready.webp`;
      const stack = f.child ? [f.child] : [];
      let count = 0;
      while (stack.length && count++ < 1000) {
        const child = stack.pop(), src = child.memoizedProps?.src;
        if (child.type === "img" && typeof src === "string" && src.split(/[?#]/)[0].endsWith(expected))
          return { id: String(p.id), action: "harvest", name: flower.name };
        if (child.sibling) stack.push(child.sibling);
        if (child.child) stack.push(child.child);
      }
    }
    if (typeof gameBridge === "function" && gameBridge(nodes) && (typeof document === "undefined" || !document.getElementById("genesisBlock"))) {
      const now = Date.now();
      const windows = collectBoostWindows(
        game,
        { "Blossom Hourglass": 1.35, "Moth Shrine": 1.35 },
        typeof weatherFloodWindows === "function" ? weatherFloodWindows(game) : []
      );
      for (const [id, bed] of Object.entries(game.flowers?.flowerBeds || {})) {
        const flower = bed?.flower;
        if (!flower || flower.dirty || !Number.isFinite(bed.x) || !Number.isFinite(bed.y)) continue;
        const seed = FLOWER_RECIPES[flower.name]?.seed;
        const baseMs = flower.baseDurationMs ?? ((FLOWER_GROW_DAYS[seed] || 1) * 86400 * 1000);
        if (now > computeReadyAt(flower.plantedAt, baseMs, windows)) {
          return { id: String(id), action: "harvest", name: flower.name };
        }
      }
    }
    return null;
  }
  function flowerRecipeStep(game, target, visiting = new Set(), allowedSeeds = null) {
    const recipe = FLOWER_RECIPES[target];
    if (!recipe || visiting.has(target)) return null;
    if (allowedSeeds?.size && !allowedSeeds.has(recipe.seed)) return null;
    const seen = new Set(visiting).add(target);
    const allowed = FLOWER_BREEDS[FLOWER_COMMON_SEEDS.includes(recipe.seed) ? 0 : 1];
    const chain = recipe.chain;
    const preferred = chain.length > 1 ? chain[chain.length - 2] : null;
    const inputs = preferred
      ? [preferred, ...recipe.inputs.filter(name => name !== preferred)]
      : recipe.inputs;
    // Use a suitable ingredient already owned before growing intermediate flowers.
    const available = inputs.find(name => allowed[name] && Number(game.inventory?.[name] || 0) >= allowed[name]);
    if (available) return { target, seed: recipe.seed, crossbreed: available, chain: chain.length ? chain : [target] };
    for (const input of inputs) {
      const step = flowerRecipeStep(game, input, seen, allowedSeeds);
      if (step) return { ...step, chain: chain.length ? chain : [...step.chain, target] };
    }
    return null;
  }
  function flowerTargetChoice(game) {
    if (uiEl("flower-mode").value === "manual") return flowerPlantChoice(game, uiEl("flower-seed").value, uiEl("flower-crossbreed").value);
    const ranks = [1, 2, 3, 4].filter(rank => {
      const quantity = uiEl(`flower-quantity-${rank}`).value.trim();
      return uiEl(`flower-target-${rank}`).value !== "none" && quantity && Number.isInteger(Number(quantity)) && Number(quantity) > 0;
    });
    if (!ranks.length) return { reason: "Chọn hoa và nhập số lượng ở ít nhất một ô để trồng Best recipe." };
    const allowedSeeds = new Set(seasonalFlowerSeeds(game.season?.season));
    const label = uiEl("flower-recipe-status");
    let firstReason = "";
    for (const rank of ranks) {
      const target = uiEl(`flower-target-${rank}`).value;
      const step = flowerRecipeStep(game, target, new Set(), allowedSeeds);
      if (!step) {
        firstReason ||= `Chưa đủ nguyên liệu hoặc khác mùa cho chuỗi ${target}.`;
        continue;
      }
      // Do not fill all beds with duplicate intermediate flowers while one is growing.
      if (step.target !== target && Object.values(game.flowers?.flowerBeds || {}).some(bed =>
        bed.flower && bed.flower.crossbreed === step.crossbreed &&
        (bed.flower.name === step.target || FLOWER_RECIPES[bed.flower.name]?.seed === step.seed))) {
        firstReason ||= `Đang chờ thu hoa trung gian cho chuỗi ${target}.`;
        continue;
      }
      const choice = flowerPlantChoice(game, step.seed, step.crossbreed);
      if (choice.reason) {
        firstReason ||= choice.reason;
        continue;
      }
      label.textContent = `${step.chain.join(" → ")} · Ô ${rank}: ${step.seed} + ${step.crossbreed} → ${step.target}`;
      return { ...choice, planRank: step.target === target ? rank : null, planTarget: target,
        planQuantity: uiEl(`flower-quantity-${rank}`).value };
    }
    label.textContent = firstReason;
    return { reason: firstReason };
  }
  function flowerPlantChoice(game, seed, crossbreed) {
    if (!FLOWER_SEASON_SEEDS[game.season?.season]) return { reason: "Chưa đọc được mùa trong game." };
    if (!seasonalFlowerSeeds(game.season?.season).includes(seed))
      return { reason: "Hạt hoa đã chọn không đúng mùa." };
    const amount = FLOWER_BREEDS[FLOWER_COMMON_SEEDS.includes(seed) ? 0 : 1][crossbreed];
    if (!amount) return { reason: "Chọn nguyên liệu lai phù hợp với loại hạt hoa." };
    if (Number(game.inventory?.[seed] || 0) < 1) return { reason: `Hết ${seed}; đang chờ hạt.` };
    if (Number(game.inventory?.[crossbreed] || 0) < amount)
      return { reason: `Cần ${amount} ${crossbreed}/luống; không đủ trong kho.` };
    const placedBeds = Object.entries(game.flowers?.flowerBeds || {}).filter(([, bed]) =>
      Number.isFinite(bed.x) && Number.isFinite(bed.y));
    const entry = placedBeds.find(([, bed]) => !bed.flower);
    if (!entry) return { reason: placedBeds.length
      ? "Các luống hoa trên đảo đều đang có hoa; chờ thu hoạch."
      : "Không có luống hoa trống đã đặt trên đảo." };
    return { id: entry[0], seed, crossbreed, amount };
  }
  function tickFlowerPlant(game = null, sharedNodes = null) {
    const label = uiEl("flower-plant-status");
    if (!flowerPlantTask && (!game || Date.now() < nextFlowerCheck || (!uiEl("auto-plant-flower").checked && !uiEl("auto-harvest-flower").checked) ||
      pending || preparedTarget || itemSelection || power || saving || activeKind || woodRow)) return false;
    const nodes = sharedNodes || fibers(reactRoot());
    const service = gameContext(nodes)?.gameService;
    const snapshot = service?.getSnapshot?.() ?? service?.state;
    const c = snapshot?.context;
    if (flowerPlantTask) {
      const task = flowerPlantTask;
      if (Date.now() - task.at > 15000) {
        if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
          log("Trồng hoa: quá thời gian xác nhận; tự phục hồi sau 60s.", "warn");
          flowerPlantTask = null;
          nextFlowerCheck = Date.now() + 60000;
          return false;
        }
        stop("Trồng hoa: chưa xác nhận thao tác, đã dừng để tránh trồng lặp."); return true;
      }
      if (!c) return true;
      if (c.visitorId !== undefined || c.farmId !== task.farmId || location.href !== task.url) {
        stop("Trồng hoa: farm đã thay đổi; dừng thao tác."); return true;
      }
      const flower = c.state.flowers?.flowerBeds?.[task.id]?.flower;
      const confirmed = task.action === "harvest" ? !!c.state.flowers?.flowerBeds?.[task.id] && !flower :
        flower?.plantedAt && flower.crossbreed === task.crossbreed && Number(c.state.inventory?.[task.seed] || 0) <= task.seedBefore - 1;
      if (confirmed) {
        if (task.planRank && uiEl(`flower-target-${task.planRank}`).value === task.planTarget) {
          const quantity = uiEl(`flower-quantity-${task.planRank}`);
          if (quantity.value === task.planQuantity) {
            quantity.value = String(Math.max(0, Number(quantity.value) - 1));
            saveSettings();
          }
        }
        flowerPlantTask = null;
        saving = { started: Date.now(), clicked: false };
        label.textContent = task.action === "harvest" ? `Đã thu ${task.name} ở luống ${task.id}.` :
          `Đã trồng luống ${task.id}: ${task.seed} + ${task.amount} ${task.crossbreed}.`;
        log(label.textContent, "success");
      }
      return true;
    }
    if (!c || c.visitorId !== undefined || !snapshot.matches("playing") || danger()) return false;
    const harvest = uiEl("auto-harvest-flower").checked && flowerHarvestChoice(c.state, nodes);
    const choice = harvest || (uiEl("auto-plant-flower").checked ?
      flowerTargetChoice(c.state) :
      { reason: "Chưa có hoa sẵn sàng thu hoạch trên bản đồ." });
    if (choice.reason) { label.textContent = choice.reason; return false; }
    flowerPlantTask = { ...choice, at: Date.now(), farmId: c.farmId, url: location.href,
      seedBefore: Number(c.state.inventory[choice.seed]) };
    label.textContent = `Đang ${harvest ? "thu hoạch" : "trồng"} luống ${choice.id}; chờ game xác nhận…`;
    const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
    const dispatch = bridge?.dispatch ? (evt => bridge.dispatch(evt)) : (service?.send ? (evt => service.send(evt)) : null);
    if (!dispatch) { flowerPlantTask = null; return false; }
    dispatch(harvest ? { type: "flower.harvested", id: choice.id } :
      { type: "flower.planted", id: choice.id, seed: choice.seed, crossbreed: choice.crossbreed });
    if (typeof _snapTick === "number") _snapTick = -1;
    return true;
  }

  let petTask = null, nextPetCheck = 0;
  function petFoodBuilding(food) {
    return ["firepit", "kitchen", "bakery", "deli", "smoothie"].find(kind => COOKING_FOODS[kind].includes(food)) || null;
  }
  function petLevelFromXp(xp) {
    return Math.floor((1 + Math.sqrt(1 + 0.08 * Math.max(0, Number(xp) || 0))) / 2);
  }
  function petSameUtcDay(a, b) {
    if (!Number.isFinite(a) || a <= 0) return false;
    return Math.floor(a / 86400000) === Math.floor(b / 86400000);
  }
  function petIsNeglected(pet, isNft, now = Date.now()) {
    if (!pet || Number(pet.experience || 0) <= 0) return false;
    const lastFedAt = Math.max(Number(pet.requests?.fedAt || 0), Number(pet.cheeredAt || 0));
    const dayMs = 86400000;
    const lastDay = Math.floor(lastFedAt / dayMs);
    const today = Math.floor(now / dayMs);
    return today - lastDay >= (isNft ? 7 : 3);
  }
  function petNftTypeFedToday(nfts, petType, excludeId, now = Date.now()) {
    if (!petType) return false;
    return Object.values(nfts || {}).some(other =>
      other && other.id !== excludeId && other.traits?.type === petType &&
      Number(other.experience || 0) > 0 && petSameUtcDay(Number(other.requests?.fedAt || 0), now));
  }
  function petFoodDifficulty(food) {
    if (PET_REQUESTS.easy.includes(food)) return "easy";
    if (PET_REQUESTS.medium.includes(food)) return "medium";
    if (PET_REQUESTS.hard.includes(food)) return "hard";
    return null;
  }
  function petFilteredRequests(pet, isNft, now = Date.now()) {
    const raw = Array.isArray(pet?.requests?.food) ? pet.requests.food : [];
    const level = petLevelFromXp(pet?.experience);
    let list;
    if (isNft) {
      if (level < 30 || level < 200) {
        const maxMedium = level < 30 ? 1 : 2;
        const maxTotal = level < 30 ? 3 : 4;
        let easy = 0, medium = 0, hard = 0;
        list = [];
        for (const food of raw) {
          const diff = petFoodDifficulty(food);
          if (diff === "easy" && easy < 1) { list.push(food); easy++; }
          else if (diff === "medium" && medium < maxMedium) { list.push(food); medium++; }
          else if (diff === "hard" && hard < 1) { list.push(food); hard++; }
          if (list.length === maxTotal) break;
        }
      } else {
        list = [...raw];
      }
    } else if (level < 10) {
      list = [];
      for (const food of raw) {
        const diff = petFoodDifficulty(food);
        if (diff && diff !== "hard") {
          list.push(food);
          if (list.length === 2) break;
        }
      }
    } else {
      list = [...raw];
    }
    const fedToday = petSameUtcDay(Number(pet?.requests?.fedAt || 0), now) && Array.isArray(pet?.requests?.foodFed)
      ? pet.requests.foodFed : [];
    return list.filter(food => !fedToday.includes(food));
  }
  function petIsPlaced(pet, id, isNft, game) {
    if (!pet) return false;
    if (isNft) return Boolean(pet.coordinates);
    return [game.collectibles, game.home?.collectibles, game.interior?.ground?.collectibles,
      game.interior?.level_one?.collectibles].some(s => s?.[id]?.some(item => item?.coordinates)) ||
      Boolean(game.petHouse?.pets?.[id]?.some(item => item?.coordinates));
  }
  function petAllowedFoods() {
    return new Set(PET_ALL_FOODS.filter(food => uiEl(PET_FOOD_ID(food))?.checked));
  }
  function petSortFoods(foods, order) {
    if (order !== "easy" && order !== "hard") return foods;
    const rank = { easy: 0, medium: 1, hard: 2 };
    return [...foods].sort((a, b) => {
      const da = rank[petFoodDifficulty(a)] ?? 1;
      const db = rank[petFoodDifficulty(b)] ?? 1;
      if (da !== db) return order === "easy" ? da - db : db - da;
      const xa = Number(typeof PET_FOOD_XP !== "undefined" ? PET_FOOD_XP[a] : 0) || 0;
      const xb = Number(typeof PET_FOOD_XP !== "undefined" ? PET_FOOD_XP[b] : 0) || 0;
      return order === "easy" ? xa - xb : xb - xa;
    });
  }
  let petListSignature = "";
  function renderPetList(pets, game, now, allowed, reqAmount) {
    const container = uiEl("pet-list");
    if (!container || typeof container.replaceChildren !== "function") return;
    if (!pets.length) {
      if (petListSignature !== "empty") {
        petListSignature = "empty";
        container.hidden = true;
        container.replaceChildren();
      }
      return;
    }
    const order = uiEl("pet-feed-order")?.value || "default";
    const rows = pets.map(item => {
      const xp = Number(item.pet.experience || 0);
      const level = petLevelFromXp(xp);
      const energy = Number(item.pet.energy || 0);
      const sleeping = now - Number(item.pet.pettedAt || 0) >= PET_NAP_MS;
      const fedToday = petSameUtcDay(Number(item.pet.requests?.fedAt || 0), now) && Array.isArray(item.pet.requests?.foodFed)
        ? item.pet.requests.foodFed : [];
      const wanted = petSortFoods(petFilteredRequests(item.pet, item.isNft, now), order);
      const chips = [
        ...fedToday.map(food => ({ food, state: "fed", label: `✅ ${food}` })),
        ...wanted.map(food => {
          const have = Number(game.inventory?.[food] || 0);
          const ready = have >= reqAmount;
          const picked = allowed.has(food);
          return {
            food,
            state: ready ? "ready" : "missing",
            label: `${ready ? "🍖" : "🍳"} ${food} (${have})${picked ? "" : " · tắt"}`,
          };
        }),
      ];
      if (!item.isNft && level < 10) chips.push({ food: "lock", state: "locked", label: "🔒 Lv10" });
      return { id: item.id, level, energy, xp, sleeping, chips };
    });
    const sig = JSON.stringify(rows);
    if (sig === petListSignature) return;
    petListSignature = sig;
    container.hidden = false;
    container.replaceChildren(...rows.map(row => {
      const card = document.createElement("div");
      card.className = "pet-card";
      const head = document.createElement("div");
      head.className = "pet-card-head";
      const name = document.createElement("span");
      name.textContent = `${row.sleeping ? "😴" : "🐾"} ${row.id}`;
      const stats = document.createElement("span");
      stats.className = "pet-card-meta";
      stats.textContent = `Lv.${row.level} · ⚡${row.energy} · XP ${row.xp}`;
      head.append(name, stats);
      const reqs = document.createElement("div");
      reqs.className = "pet-card-reqs";
      for (const chip of row.chips) {
        const el = document.createElement("span");
        el.className = `pet-req-chip ${chip.state}`;
        el.textContent = chip.label;
        reqs.append(el);
      }
      card.append(head, reqs);
      return card;
    }));
  }
  function tickPet(startGame = null, sharedNodes = null) {
    const label = uiEl("pet-status");
    if (!petTask && (!startGame || !enabled.pet || Date.now() < nextPetCheck || pending || preparedTarget ||
      itemSelection || power || saving || woodRow || cookingTask || flowerPlantTask || saltTask || saltNodeTask ||
      axeRestockTask || seedBuyTask || henTask || compostTask || honeyTask ||
      (typeof craftingTask !== "undefined" && craftingTask) ||
      (typeof deliveryTask !== "undefined" && deliveryTask) ||
      (typeof socialTask !== "undefined" && socialTask) ||
      (typeof giantFruitTask !== "undefined" && giantFruitTask))) return false;
    const nodes = sharedNodes || fibers(reactRoot());
    const service = gameContext(nodes)?.gameService;
    const snapshot = service?.getSnapshot?.() ?? service?.state;
    const c = snapshot?.context, game = c?.state;
    if (petTask) {
      const task = petTask;
      if (Date.now() - task.at > 15000) {
        petTask = null;
        nextPetCheck = Date.now() + 10000;
        if (label) label.textContent = `Pet House: quá thời gian xác nhận ${task.id}; thử lại sau.`;
        return false;
      }
      if (!c || c.visitorId !== undefined || c.farmId !== task.farmId || location.href !== task.url) {
        petTask = null;
        return false;
      }
      const current = task.isNft ? game?.pets?.nfts?.[task.id] : game?.pets?.common?.[task.id];
      const confirmed = task.action === "pet"
        ? Number(current?.pettedAt || 0) > task.beforePettedAt || Number(current?.experience || 0) > task.beforeXp
        : (petSameUtcDay(Number(current?.requests?.fedAt || 0), Date.now()) &&
          Boolean(current?.requests?.foodFed?.includes(task.food))) || Number(current?.experience || 0) > task.beforeXp;
      if (confirmed) {
        const msg = task.action === "pet"
          ? `Pet House: đã đánh thức ${task.id} (+EXP ${task.beforeXp} → ${Number(current?.experience || 0)}).`
          : `Pet House: đã cho ${task.id} ăn ${task.food} (+EXP ${task.beforeXp} → ${Number(current?.experience || 0)}).`;
        if (label) label.textContent = msg;
        log(msg, "success");
        petTask = null;
        nextPetCheck = Date.now() + 500;
        if (!saving) saving = { started: Date.now(), clicked: false };
      }
      return true;
    }
    if (!c || !game || c.visitorId !== undefined || !snapshot.matches("playing") || danger()) return false;
    const now = Date.now();
    const pets = [];
    for (const [id, pet] of Object.entries(game.pets?.common || {})) {
      if (petIsPlaced(pet, id, false, game)) pets.push({ id, petId: id, pet, isNft: false });
    }
    for (const [id, pet] of Object.entries(game.pets?.nfts || {})) {
      if (petIsPlaced(pet, id, true, game)) pets.push({ id, petId: Number(id), pet, isNft: true });
    }
    if (!pets.length) {
      if (label) label.textContent = "Pet House: chưa thấy pet đang đặt trên đảo hoặc trong Pet House.";
      nextPetCheck = now + 15000;
      return false;
    }

    const allowed = petAllowedFoods();
    const reqAmount = Object.values(game.bumpkin?.equipped || {}).includes("Paw Aura") ? 0 : 1;
    const feedOrder = uiEl("pet-feed-order")?.value || "default";
    renderPetList(pets, game, now, allowed, reqAmount);

    if (uiEl("pet-wake")?.checked) {
      for (const item of pets) {
        const pettedAt = Number(item.pet.pettedAt || 0);
        if (now - pettedAt < PET_NAP_MS) continue;
        if (item.isNft && (!item.pet.traits || petNftTypeFedToday(game.pets?.nfts, item.pet.traits.type, item.pet.id, now))) continue;
        petTask = {
          id: item.id, isNft: item.isNft, action: "pet",
          beforePettedAt: pettedAt, beforeXp: Number(item.pet.experience || 0),
          at: now, farmId: c.farmId, url: location.href,
        };
        if (label) label.textContent = `Pet House: đang đánh thức ${item.id}…`;
        service.send({ type: "pet.pet", petId: item.petId });
        return true;
      }
    }

    if (uiEl("pet-feed")?.checked) {
      const missingFoods = [];
      for (const item of pets) {
        if (now - Number(item.pet.pettedAt || 0) >= PET_NAP_MS) continue;
        if (petIsNeglected(item.pet, item.isNft, now)) continue;
        if (item.isNft && (!item.pet.traits || petNftTypeFedToday(game.pets?.nfts, item.pet.traits.type, item.pet.id, now))) continue;
        const wanted = petSortFoods(
          petFilteredRequests(item.pet, item.isNft, now).filter(food => allowed.has(food)),
          feedOrder
        );
        for (const food of wanted) {
          if (Number(game.inventory?.[food] || 0) >= reqAmount) {
            petTask = {
              id: item.id, isNft: item.isNft, action: "feed", food,
              beforeXp: Number(item.pet.experience || 0),
              at: now, farmId: c.farmId, url: location.href,
            };
            if (label) label.textContent = `Pet House: đang cho ${item.id} ăn ${food}…`;
            service.send({ type: "pet.fed", petId: item.petId, food });
            return true;
          }
          if (!missingFoods.includes(food)) missingFoods.push(food);
        }
      }

      if (uiEl("pet-auto-cook")?.checked) {
        const tryPetCook = (food, statusPrefix) => {
          const kind = petFoodBuilding(food);
          if (!kind || (petCookBlocked.get(food) || 0) > now || now < (cookingNextCheck.get(kind) || 0)) return false;
          const building = (game.buildings?.[COOKING_BUILDINGS[kind]] || [])
            .find(b => b.coordinates && (b.readyAt || 0) <= now);
          if (!building) return false;
          if (!cookingHasReady(building, nodes) && cookingQueueFull(game, building, nodes, now, kind)) return false;
          petCookRequest = { kind, food };
          if (tickCooking(game, kind, nodes)) {
            if (label) label.textContent = `${statusPrefix} ${food}; đang nấu tại ${COOKING_BUILDINGS[kind]}.`;
            return true;
          }
          petCookRequest = null;
          return false;
        };
        for (const food of petSortFoods(missingFoods, feedOrder)) {
          if (tryPetCook(food, "Pet House: thiếu")) return true;
        }
        const keepStock = Math.max(0, Math.min(99, Math.floor(Number(uiEl("pet-keep-stock")?.value || 0))));
        if (keepStock > 0 && allowed.size) {
          const queuedCount = food => {
            const kind = petFoodBuilding(food);
            if (!kind) return 0;
            return (game.buildings?.[COOKING_BUILDINGS[kind]] || []).reduce((sum, b) => {
              const jobs = typeof buildingJobs === "function" ? buildingJobs(b) : (Array.isArray(b?.crafting) ? b.crafting : []);
              return sum + jobs.filter(j => j.name === food).length;
            }, 0);
          };
          for (const food of petSortFoods([...allowed], feedOrder)) {
            if (Number(game.inventory?.[food] || 0) + queuedCount(food) >= keepStock) continue;
            if (tryPetCook(food, "Pet House: nấu dự trữ")) return true;
          }
        }
      }
      if (label) {
        label.textContent = !allowed.size
          ? "Pet House: chưa tích chọn món nào được phép cho ăn."
          : missingFoods.length
            ? `Pet House: thiếu ${missingFoods.slice(0, 3).join(", ")}${missingFoods.length > 3 ? "…" : ""}.`
            : "Pet House: chưa có pet cần đánh thức hoặc cho ăn.";
      }
    } else if (label) {
      label.textContent = "Pet House: chưa có pet cần đánh thức.";
    }
    nextPetCheck = now + 5000;
    return false;
  }

  function findSleepingPetCandidate(game, nodes) {
    const now = Date.now();
    const entries = [];

    for (const [id, pet] of Object.entries(game.pets?.common || {})) {
      if (!pet) continue;
      const pettedAt = Number(pet.pettedAt || 0);
      if (now - pettedAt >= PET_NAP_MS) {
        entries.push({ key: `pet:${id}`, id: String(id), pet, isNft: false });
      }
    }

    for (const [id, pet] of Object.entries(game.pets?.nfts || {})) {
      if (!pet) continue;
      const pettedAt = Number(pet.pettedAt || 0);
      if (now - pettedAt >= PET_NAP_MS) {
        entries.push({ key: `pet-nft:${id}`, id: String(id), pet, isNft: true });
      }
    }

    for (const item of entries) {
      const match = nodes.find(f => {
        if (!(f.stateNode instanceof HTMLElement) || typeof f.memoizedProps?.onClick !== "function") return false;
        for (let p = f, depth = 0; p && depth < 12; p = p.return, depth++) {
          const props = p.memoizedProps;
          if (
            props?.name === item.id ||
            props?.pet?.name === item.id ||
            String(props?.id) === item.id
          ) {
            return true;
          }
        }
        return false;
      });
      const el = match?.stateNode;
      if (el && visible(el) && hitPoint(el)) {
        return {
          ...item,
          el,
          action: "đánh thức/vuốt pet lấy EXP",
          beforePettedAt: Number(item.pet.pettedAt || 0),
          beforePetXp: Number(item.pet.experience || 0),
          sentAt: performance.now(),
        };
      }
    }

    return null;
  }

  function tickPetWake(game, nodes, saveState) {
    if ((typeof enabled !== "undefined" && !enabled.pet) || !uiEl("pet-wake")?.checked) {
      petWakePending = null;
      return false;
    }
    if (petWakePending) {
      const current = petWakePending.isNft
        ? game.pets?.nfts?.[petWakePending.id]
        : game.pets?.common?.[petWakePending.id];
      const currentPettedAt = Number(current?.pettedAt || 0);
      const currentPetXp = Number(current?.experience || 0);

      if (current && (currentPettedAt > petWakePending.beforePettedAt || currentPetXp > petWakePending.beforePetXp)) {
        log(`Đã đánh thức ${petWakePending.id} (+EXP pet: ${petWakePending.beforePetXp} → ${currentPetXp}).`, "success");
        petWakePending = null;
        nextPetWakeCheck = Date.now() + 2000;
        if (saveState.unsaved > 0 && !saving) {
          saving = { started: Date.now(), clicked: false };
        }
        return true;
      }

      if (performance.now() - petWakePending.sentAt > 15000) {
        petWakePending = null;
        nextPetWakeCheck = Date.now() + 10000;
        return false;
      }

      status.textContent = `Đang chờ xác nhận đánh thức ${petWakePending.id}...`;
      return true;
    }

    if (Date.now() < nextPetWakeCheck || pending || preparedTarget || itemSelection ||
      power || saving || woodRow || saltTask || axeRestockTask || seedBuyTask ||
      henTask || compostTask || honeyTask || !saveState.playing || saveState.autosaving) {
      return false;
    }

    const candidate = findSleepingPetCandidate(game, nodes);
    if (!candidate) return false;

    if (click(candidate)) {
      petWakePending = candidate;
      return true;
    }
    return false;
  }

  let deliveryTask = null, nextDeliveryCheck = 0, deliveryRenderSig = "";
  let deliverySelectedOrderId = null, deliveryManualPoll = null;
  const DELIVERY_NPC_ANIMATION_BASE = "https://animations.sunflower-land.com/animated_webp";
  const DELIVERY_NPC_FALLBACK_ICON = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/npcs/silhouette.webp";
  const DELIVERY_NPC_URIS = Object.freeze({
    "pumpkin' pete": "0_v1_392_3_42_14_19_22_23_178_0_0_0_0_0_0_0_0_0_540_550",
    bert: "0_v1_392_1_184_185_187_188_23_424_0_0_0_0_0_0_0_0_0_545",
    finley: "0_v1_48_3_52_219_234_237_240_136_0_0_0_0_0_0_0_0_0_546",
    raven: "0_v1_392_193_192_0_0_34_123_196_0_0_0_0_0_189_190_0_0_0_554",
    miranda: "0_v1_48_1_201_85_0_34_23_87_0_0_86_0_0_0_0_0_0_540",
    finn: "0_v1_48_3_42_218_234_237_240_225",
    pharaoh: "0_v1_352_3_51_0_0_362_318_349_0_0_0_0_0_0_363",
    cornwell: "0_v1_392_1_180_181_182_34_183_0_0_179_0_0_0_0_0_177",
    timmy: "0_v1_392_1_42_137_18_41_103_0_0_0_0_105_0_0_0_0_0_541_549",
    tywin: "0_v1_392_1_42_33_36_34_45_0_0_0_0_0_0_0_0_0_0_542_548",
    jester: "0_v1_394_1_74_13_18_34_145_340_0_0_0_0_345_0_0_0_0_541",
    peggy: "0_v1_392_1_346_13_20_22_56_0_0_0_16",
    blacksmith: "0_v1_392_3_63_40_19_34_64",
    betty: "0_v1_392_1_6_13_18_22_56_0_0_0_0_0_0_0_0_0_0_540_550",
    corale: "0_v1_48_242_67_0_0_22_226",
    tango: "0_v1_48_243_42_0_0_22_96",
    "old salty": "0_v1_352_90_42_88_93_89_96_91_0_0_92_0_0_0_0_0_0_0_552",
    victoria: "0_v1_394_1_346_0_0_34_318_343_0_0_0_0_0_0_344_0_0_0_554",
    grimbly: "0_v1_392_4_63_14_35_22_64_0_0_0_0_0_0_0_0_0_0_0_551",
    grimtooth: "0_v1_392_4_63_13_19_22_64_424_0_0_0_0_0_0_0_0_0_0_551",
    grubnuk: "0_v1_393_4_42_40_20_22_96_0_0_0_0_0_0_0_0_0_0_0_551",
    gambit: "0_v1_394_4_51_66_20_34_103_341_0_0_0_0_0_0_0_0_0_539_551",
    gordo: "0_v1_393_4_51_104_20_22_56_0_0_0_0_0_0_0_0_0_0_0_551",
    guria: "0_v1_393_4_6_13_19_22_96_0_0_0_0_0_0_0_0_0_0_0_551",
  });
  const DELIVERY_CHAPTER_TICKETS = Object.freeze([
    Object.freeze({
      name: "Salt Rock",
      panelKey: "delivery-ticket-salt",
      icon: "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/icons/salt_rock_ticket.webp",
      start: Date.parse("2026-05-04T00:00:00.000Z"),
      end: Date.parse("2026-08-03T00:00:00.000Z"),
    }),
    Object.freeze({
      name: "Shiny Feather",
      panelKey: "delivery-ticket-ascension",
      icon: "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/icons/shiny_feather.webp",
      start: Date.parse("2026-08-03T00:00:00.000Z"),
      end: Date.parse("2026-11-02T00:00:00.000Z"),
    }),
    Object.freeze({
      name: "Duende Cap",
      panelKey: "delivery-ticket-duende",
      icon: "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/icons/beetle_wing.webp",
      start: Date.parse("2026-11-02T00:00:00.000Z"),
      end: Date.parse("2027-02-01T00:00:00.000Z"),
    }),
  ]);
  const DELIVERY_DEFAULT_TICKET = Object.freeze({
    name: "Tickets",
    panelKey: "delivery-ticket",
    icon: "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/icons/ticket.png",
  });
  function deliveryNpcAvatarUrls(npc) {
    const key = String(npc || "").trim().toLowerCase();
    const uri = DELIVERY_NPC_URIS[key];
    return uri ? [`${DELIVERY_NPC_ANIMATION_BASE}/${uri}/idle-small`, DELIVERY_NPC_FALLBACK_ICON] : [DELIVERY_NPC_FALLBACK_ICON];
  }
  function deliveryChapterTicketInfo(now = Date.now()) {
    const ts = Number(now);
    if (Number.isFinite(ts)) {
      for (const ch of DELIVERY_CHAPTER_TICKETS) {
        if (ts >= ch.start && ts < ch.end) return ch;
      }
    }
    return DELIVERY_DEFAULT_TICKET;
  }
  function deliveryHasOrderItems(order, game) {
    if (!order || !order.items || typeof order.items !== "object") return false;
    for (const [name, rawAmt] of Object.entries(order.items)) {
      const amount = Number(rawAmt || 0);
      if (!(amount > 0)) continue;
      if (name === "sfl") {
        if (Number(game?.balance || 0) < amount) return false;
        continue;
      }
      if (name === "coins") {
        if (Number(game?.coins || 0) < amount) return false;
        continue;
      }
      if (Number(game?.inventory?.[name] || 0) < amount) return false;
    }
    return true;
  }
  function deliveryManualDeliverBlockReason(order, game, now = Date.now()) {
    if (!order || !order.id) return "Đơn không hợp lệ";
    if (order.completedAt) return "Đã giao";
    if (Number(order.readyAt || 0) > now) return "Chưa đến giờ mở";
    const npc = String(order.from || "").toLowerCase();
    if (Number(order.reward?.sfl || 0) > 0 && game?.ban?.status === "investigating") return "Đơn FLOWER tạm khóa";
    if (DELIVERY_REPUTATION_NPCS.has(npc) && !deliveryHasCropkeeper(game, now)) return "Chưa đủ uy tín Cropkeeper";
    const items = order.items || {};
    for (const [name, rawAmt] of Object.entries(items)) {
      const amount = Number(rawAmt || 0);
      if (!(amount > 0)) continue;
      if (name === "sfl") {
        if (Number(game?.balance || 0) < amount) return `Thiếu FLOWER (${Number(game?.balance || 0).toFixed(2)}/${amount})`;
        continue;
      }
      if (name === "coins") {
        if (Number(game?.coins || 0) < amount) return `Thiếu Coins (${Math.floor(Number(game?.coins || 0))}/${amount})`;
        continue;
      }
      const owned = Number(game?.inventory?.[name] || 0);
      if (owned < amount) return `Thiếu ${name} (${Math.floor(owned)}/${amount})`;
    }
    return null;
  }
  const DELIVERY_TICKET_REWARDS = {
    "pumpkin' pete": 1, bert: 2, miranda: 2, finley: 2, raven: 4,
    finn: 5, timmy: 5, cornwell: 3, tywin: 10, jester: 4, pharaoh: 6,
  };
  const DELIVERY_TICKET_SET = new Set(Object.keys(DELIVERY_TICKET_REWARDS));
  const DELIVERY_REPUTATION_NPCS = new Set(["grimtooth", "grubnuk", "gordo", "guria", "gambit"]);
  const DELIVERY_PRICES_KEY = "sfl-auto-farmer-prices-v1";
  const DELIVERY_PRICES_TTL = 15 * 60 * 1000;
  const DELIVERY_BETTY_SELL_PRICES = {
    Sunflower: 0.02, Potato: 0.14, Rhubarb: 0.24, Pumpkin: 0.4, Zucchini: 0.4,
    Carrot: 0.8, Yam: 0.8, Cabbage: 1.5, Broccoli: 1.5, Soybean: 2.3,
    Beetroot: 2.8, Pepper: 3, Cauliflower: 4.25, Parsnip: 6.5, Eggplant: 8,
    Corn: 9, Onion: 10, Radish: 9.5, Wheat: 7, Turnip: 8, Kale: 10,
    Artichoke: 12, Barley: 12, Saltwort: 50, "Crystal Leaf": 50,
    Rice: 320, Olive: 400,
    Tomato: 2, Lemon: 6, Blueberry: 12, Orange: 18, Apple: 25, Banana: 25,
    Celestine: 200, Lunara: 500, Duskberry: 1000,
    Grape: 240,
  };
  let deliveryPrices = { p2p: null, coinsPerFlower: 0, bestItem: "", fetchedAt: 0, loading: false, error: null };
  function deliveryBestCoinRate(p2p) {
    if (!p2p || typeof p2p !== "object") return { rate: 0, item: "" };
    let bestRatio = 0, bestItem = "";
    for (const [name, sell] of Object.entries(DELIVERY_BETTY_SELL_PRICES)) {
      const price = Number(p2p[name] || 0);
      if (price > 0 && sell > 0) {
        const ratio = sell / price;
        if (ratio > bestRatio) { bestRatio = ratio; bestItem = name; }
      }
    }
    return bestRatio > 0 ? { rate: Math.round(bestRatio), item: bestItem } : { rate: 0, item: "" };
  }
  function deliverySyncCoinsPerFlower(rate, prevRate = 0, force = false) {
    if (!(rate > 0)) return false;
    const cpfInput = uiEl("delivery-coins-per-flower");
    if (!cpfInput) return false;
    const cur = Number(cpfInput.value || 0);
    if (force || !cur || cur === 1219 || cur === 320 || (prevRate > 0 && cur === prevRate)) {
      cpfInput.value = String(rate);
      if (typeof saveSettings === "function") saveSettings();
      return true;
    }
    return false;
  }
  try {
    const cached = typeof localStorage !== "undefined" ? JSON.parse(localStorage.getItem(DELIVERY_PRICES_KEY) || "null") : null;
    if (cached && cached.p2p && typeof cached.p2p === "object" && Object.keys(cached.p2p).length) {
      deliveryPrices.p2p = cached.p2p;
      deliveryPrices.fetchedAt = Number(cached.fetchedAt || 0);
      const best = deliveryBestCoinRate(cached.p2p);
      if (best.rate > 0) {
        deliveryPrices.coinsPerFlower = best.rate;
        deliveryPrices.bestItem = best.item;
        deliverySyncCoinsPerFlower(best.rate, Number(cached.coinsPerFlower || 0), false);
      } else {
        deliveryPrices.coinsPerFlower = Number(cached.coinsPerFlower || 0);
        deliveryPrices.bestItem = typeof cached.bestItem === "string" ? cached.bestItem : "";
      }
    }
  } catch {}
  function saveDeliveryPricesCache() {
    try {
      localStorage.setItem(DELIVERY_PRICES_KEY, JSON.stringify({
        p2p: deliveryPrices.p2p,
        coinsPerFlower: deliveryPrices.coinsPerFlower,
        bestItem: deliveryPrices.bestItem,
        fetchedAt: deliveryPrices.fetchedAt,
      }));
    } catch {}
  }
  function updateDeliveryPriceMeta() {
    const el = uiEl("delivery-price-meta");
    if (!el) return;
    const count = deliveryPrices.p2p ? Object.keys(deliveryPrices.p2p).length : 0;
    if (deliveryPrices.loading && !count) { el.textContent = "Giá P2P: đang tải sfl.world..."; return; }
    if (count) {
      const time = deliveryPrices.fetchedAt ? new Date(deliveryPrices.fetchedAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "cache";
      const ratePart = deliveryPrices.coinsPerFlower > 0
        ? ` · 1🌸=${deliveryPrices.coinsPerFlower}${deliveryPrices.bestItem ? ` · ${deliveryPrices.bestItem}` : ""}`
        : "";
      el.textContent = `Giá P2P: ${count} món${ratePart} · ${time}${deliveryPrices.error ? " (lỗi cập nhật)" : ""}`;
    } else {
      el.textContent = deliveryPrices.error ? `Giá P2P: ${deliveryPrices.error}` : "Giá P2P: chưa tải được.";
    }
  }
  function refreshDeliveryPrices(force = false) {
    const now = Date.now();
    if (deliveryPrices.loading) return;
    if (!force && deliveryPrices.p2p && deliveryPrices.coinsPerFlower > 0 && now - deliveryPrices.fetchedAt < DELIVERY_PRICES_TTL) return;
    if (typeof GM_xmlhttpRequest !== "function") {
      deliveryPrices.error = "thiếu GM_xmlhttpRequest";
      updateDeliveryPriceMeta();
      return;
    }
    deliveryPrices.loading = true;
    deliveryPrices.error = null;
    updateDeliveryPriceMeta();
    GM_xmlhttpRequest({
      method: "GET",
      url: "https://sfl.world/api/v1/prices",
      timeout: 10000,
      onload: res => {
        try {
          const parsed = JSON.parse(res.responseText);
          const p2p = parsed?.data?.p2p;
          if (p2p && typeof p2p === "object" && Object.keys(p2p).length) {
            const prevRate = deliveryPrices.coinsPerFlower;
            deliveryPrices.p2p = p2p;
            deliveryPrices.fetchedAt = Date.now();
            deliveryPrices.error = null;
            const best = deliveryBestCoinRate(p2p);
            if (best.rate > 0) {
              deliveryPrices.coinsPerFlower = best.rate;
              deliveryPrices.bestItem = best.item;
              deliverySyncCoinsPerFlower(best.rate, prevRate, force);
            }
            saveDeliveryPricesCache();
            deliveryRenderSig = "";
            nextDeliveryCheck = 0;
          } else {
            deliveryPrices.error = "dữ liệu trống";
          }
        } catch {
          deliveryPrices.error = "lỗi đọc JSON";
        }
        deliveryPrices.loading = false;
        updateDeliveryPriceMeta();
      },
      onerror: () => {
        deliveryPrices.error = "không kết nối được sfl.world";
        deliveryPrices.loading = false;
        updateDeliveryPriceMeta();
      },
      ontimeout: () => {
        deliveryPrices.error = "quá thời gian tải giá";
        deliveryPrices.loading = false;
        updateDeliveryPriceMeta();
      },
    });
  }
  updateDeliveryPriceMeta();
  let deliveryCookRequest = null, deliverySaltRequest = null;
  const deliveryCookBlocked = new Map();
  const DELIVERY_CAT_ORDER = { sfl: 0, coins: 1, ticket: 2 };
  const DELIVERY_SKILL_RANKS = {
    "Betty's Friend": [0.3, 0.45, 0.6],
    "Victoria's Secretary": [0.5, 0.75, 1.0],
    "Forge-Ward Profits": [0.2, 0.3, 0.4],
    "Fruity Profit": [0.5, 0.75, 1.0],
    "Fishy Fortune": [1, 1.25, 1.5],
    "Nom Nom": [0.1, 0.3, 0.5],
  };
  const DELIVERY_FRUITS = new Set(["Tomato", "Lemon", "Blueberry", "Orange", "Apple", "Banana", "Celestine", "Lunara", "Duskberry"]);
  const DELIVERY_CAKES = new Set(["Sunflower Cake", "Potato Cake", "Pumpkin Cake", "Carrot Cake", "Cabbage Cake", "Beetroot Cake", "Cauliflower Cake", "Parsnip Cake", "Eggplant Cake", "Radish Cake", "Wheat Cake", "Orange Cake", "Honey Cake", "Lemon Cheesecake", "Truffle Cake"]);
  const DELIVERY_FACTION_CROWNS = { bumpkins: "Bumpkin Crown", goblins: "Goblin Crown", nightshades: "Nightshade Crown", sunflorians: "Sunflorian Crown" };
  const DELIVERY_COOK_RECIPES = {"Furikake Sprinkle":["firepit",{"Fish Flake":1,"Seaweed":1}],"Mashed Potato":["firepit",{"Potato":8}],"Pumpkin Soup":["firepit",{"Pumpkin":10}],"Reindeer Carrot":["firepit",{"Carrot":5}],"Mushroom Soup":["firepit",{"Wild Mushroom":5}],"Popcorn":["firepit",{"Sunflower":100,"Corn":5}],"Bumpkin Broth":["firepit",{"Carrot":10,"Cabbage":5}],"Cabbers n Mash":["firepit",{"Mashed Potato":10,"Cabbage":20}],"Boiled Eggs":["firepit",{"Egg":10}],"Kale Stew":["firepit",{"Kale":10}],"Kale Omelette":["firepit",{"Egg":40,"Kale":5}],"Gumbo":["firepit",{"Potato":50,"Pumpkin":30,"Carrot":20,"Red Snapper":3}],"Rapid Roast":["firepit",{"Magic Mushroom":1,"Pumpkin":40}],"Saltbite":["firepit",{"Saltwort":10}],"Crystal Cookie":["firepit",{"Crystal Leaf":10}],"Fried Tofu":["firepit",{"Soybean":15,"Sunflower":200}],"Rice Bun":["firepit",{"Rice":2,"Wheat":50}],"Antipasto":["firepit",{"Olive":2,"Grape":2}],"Pizza Margherita":["firepit",{"Tomato":30,"Cheese":5,"Wheat":20}],"Rhubarb Tart":["firepit",{"Rhubarb":3}],"Ember-Roasted Truffle Potatoes":["firepit",{"Truffle":1,"Potato":30}],"Surimi Rice Bowl":["kitchen",{"Fish Stick":1,"Rice":1,"Onion":1}],"Creamy Crab Bite":["kitchen",{"Crab Stick":1,"Cheese":3}],"Crimstone Infused Fish Oil":["kitchen",{"Fish Oil":1,"Crimstone":1}],"Sunflower Crunch":["kitchen",{"Sunflower":300}],"Mushroom Jacket Potatoes":["kitchen",{"Wild Mushroom":10,"Potato":5}],"Fruit Salad":["kitchen",{"Apple":1,"Orange":1,"Blueberry":1}],"Pancakes":["kitchen",{"Wheat":10,"Egg":10,"Honey":6}],"Roast Veggies":["kitchen",{"Cauliflower":15,"Carrot":10}],"Cauliflower Burger":["kitchen",{"Cauliflower":15,"Wheat":5}],"Club Sandwich":["kitchen",{"Sunflower":100,"Carrot":25,"Wheat":5}],"Bumpkin Salad":["kitchen",{"Beetroot":20,"Parsnip":10}],"Bumpkin ganoush":["kitchen",{"Eggplant":30,"Potato":50,"Parsnip":10}],"Goblin's Treat":["kitchen",{"Pumpkin":10,"Radish":20,"Cabbage":10}],"Chowder":["kitchen",{"Beetroot":10,"Wheat":10,"Parsnip":5,"Anchovy":3}],"Bumpkin Roast":["kitchen",{"Mashed Potato":20,"Roast Veggies":5}],"Goblin Brunch":["kitchen",{"Boiled Eggs":5,"Goblin's Treat":1}],"Beetroot Blaze":["kitchen",{"Magic Mushroom":2,"Beetroot":50}],"Steamed Red Rice":["kitchen",{"Rice":3,"Beetroot":50}],"Tofu Scramble":["kitchen",{"Soybean":20,"Egg":20,"Cauliflower":10}],"Fried Calamari":["kitchen",{"Sunflower":200,"Wheat":15,"Squid":1}],"Fish Burger":["kitchen",{"Beetroot":10,"Wheat":10,"Horse Mackerel":1}],"Fish Omelette":["kitchen",{"Egg":40,"Surgeonfish":1,"Butterflyfish":2}],"Ocean's Olive":["kitchen",{"Olive Flounder":1,"Olive":2}],"Seafood Basket":["kitchen",{"Blowfish":2,"Napoleanfish":2,"Sunfish":2}],"Fish n Chips":["kitchen",{"Fancy Fries":1,"Halibut":1}],"Sushi Roll":["kitchen",{"Angelfish":1,"Seaweed":1,"Rice":2}],"Caprese Salad":["kitchen",{"Cheese":1,"Tomato":25,"Kale":20}],"Spaghetti al Limone":["kitchen",{"Wheat":10,"Lemon":15,"Cheese":3}],"Creamy Truffle Risotto":["kitchen",{"Truffle":8,"Rice":3,"Wild Mushroom":5}],"Apple Pie":["bakery",{"Apple":5,"Wheat":10,"Egg":20}],"Orange Cake":["bakery",{"Orange":5,"Egg":30,"Wheat":10}],"Kale & Mushroom Pie":["bakery",{"Wild Mushroom":10,"Kale":5,"Wheat":5}],"Sunflower Cake":["bakery",{"Sunflower":1000,"Wheat":10,"Egg":30}],"Honey Cake":["bakery",{"Honey":10,"Wheat":10,"Egg":20}],"Potato Cake":["bakery",{"Potato":500,"Wheat":10,"Egg":30}],"Pumpkin Cake":["bakery",{"Pumpkin":130,"Wheat":10,"Egg":30}],"Cornbread":["bakery",{"Corn":15,"Wheat":5,"Egg":10}],"Carrot Cake":["bakery",{"Carrot":120,"Wheat":10,"Egg":30}],"Cabbage Cake":["bakery",{"Cabbage":90,"Wheat":10,"Egg":30}],"Beetroot Cake":["bakery",{"Beetroot":100,"Wheat":10,"Egg":30}],"Cauliflower Cake":["bakery",{"Cauliflower":60,"Wheat":10,"Egg":30}],"Parsnip Cake":["bakery",{"Parsnip":45,"Wheat":10,"Egg":30}],"Eggplant Cake":["bakery",{"Eggplant":30,"Wheat":10,"Egg":30}],"Radish Cake":["bakery",{"Radish":25,"Wheat":10,"Egg":30}],"Wheat Cake":["bakery",{"Wheat":35,"Egg":30}],"Lemon Cheesecake":["bakery",{"Lemon":20,"Cheese":5,"Egg":40}],"Truffle Cake":["bakery",{"Truffle":15,"Wheat":30,"Egg":30,"Honey":5}],"Blueberry Jam":["deli",{"Blueberry":5}],"Fermented Carrots":["deli",{"Carrot":20}],"Sauerkraut":["deli",{"Cabbage":20}],"Fancy Fries":["deli",{"Sunflower":500,"Potato":500}],"Fermented Fish":["deli",{"Tuna":6}],"Shroom Syrup":["deli",{"Magic Mushroom":3,"Honey":20}],"Cheese":["deli",{"Milk":3}],"Blue Cheese":["deli",{"Cheese":2,"Blueberry":10}],"Honey Cheddar":["deli",{"Cheese":3,"Honey":5}],"Purple Smoothie":["smoothie",{"Blueberry":5,"Cabbage":10}],"Orange Juice":["smoothie",{"Orange":5}],"Apple Juice":["smoothie",{"Apple":5}],"Power Smoothie":["smoothie",{"Blueberry":10,"Kale":5}],"Bumpkin Detox":["smoothie",{"Apple":5,"Orange":5,"Carrot":10}],"Banana Blast":["smoothie",{"Banana":10,"Egg":10}],"Grape Juice":["smoothie",{"Grape":5,"Radish":20}],"The Lot":["smoothie",{"Blueberry":1,"Orange":1,"Grape":1,"Apple":1,"Banana":1}],"Carrot Juice":["smoothie",{"Carrot":30}],"Quick Juice":["smoothie",{"Sunflower":50,"Pumpkin":40}],"Slow Juice":["smoothie",{"Grape":10,"Kale":100}],"Sour Shake":["smoothie",{"Lemon":20}],"Refined Salt":["spice",{"Salt":10}]};
  function deliveryHasVip(game, now = Date.now()) {
    const vip = game?.vip;
    return Boolean(vip?.bundles?.some(b => Number(b?.expiresAt || 0) > now) ||
      Number(vip?.expiresAt || 0) > now || Number(vip?.trialStartedAt || 0) + 7 * 86400000 > now ||
      game?.inventory?.["Lifetime Farmer Banner"]);
  }
  function deliverySkillBonus(game, skillName) {
    const ranks = DELIVERY_SKILL_RANKS[skillName];
    const raw = game?.bumpkin?.skills?.[skillName];
    const lvl = raw === true ? 1 : Number(raw || 0);
    return ranks && lvl > 0 ? (ranks[Math.min(lvl, ranks.length) - 1] || 0) : 0;
  }
  function deliveryWearableActive(game, name) {
    const eq = game?.bumpkin?.equipped;
    return Boolean(eq && Object.values(eq).includes(name));
  }
  function deliveryHasDoubleDelivery(game, npc, now = Date.now()) {
    const dateKey = new Date(now).toISOString().slice(0, 10);
    const completedAt = game?.npcs?.[npc]?.deliveryCompletedAt;
    if (completedAt && new Date(completedAt).toISOString().slice(0, 10) === dateKey) return false;
    const cal = game?.calendar;
    if (Array.isArray(cal?.dates) && cal.dates.some(d => d?.name === "doubleDelivery" && d?.date === dateKey)) return true;
    const started = Number(cal?.doubleDelivery?.startedAt || 0);
    return started > 0 && now >= started && now - started < 86400000;
  }
  function deliveryRecipeInfo(name) {
    const entry = DELIVERY_COOK_RECIPES[name];
    if (entry) return { kind: entry[0], recipe: name, ingredients: entry[1] };
    if (typeof FERMENTATION_STATIC_RECIPES !== "undefined" && FERMENTATION_STATIC_RECIPES[name]) {
      return { kind: "fermentation", recipe: name, ingredients: FERMENTATION_STATIC_RECIPES[name][1] };
    }
    if (typeof name === "string" && name.startsWith("Aged ") && name.length > 5) {
      const fish = name.slice(5);
      return { kind: "aging", recipe: fish, ingredients: { [fish]: 1, Salt: 1 } };
    }
    return null;
  }
  function deliveryRecipeCost(name, prices, depth = 0, coinsPerFlower = 320) {
    if (!prices || depth > 3) return 0;
    const info = deliveryRecipeInfo(name);
    if (!info) return 0;
    let sum = 0;
    for (const [ing, qty] of Object.entries(info.ingredients)) {
      if (ing === "coins") { sum += qty / coinsPerFlower; continue; }
      const unit = Number(prices[ing]);
      if (Number.isFinite(unit) && unit > 0) sum += qty * unit * 0.9;
      else if (deliveryRecipeInfo(ing)) sum += qty * deliveryRecipeCost(ing, prices, depth + 1, coinsPerFlower);
    }
    return sum;
  }
  function deliveryEffectiveReward(order, game, now = Date.now(), coinsPerFlower = 320) {
    const cat = deliveryOrderCategory(order);
    const npc = String(order?.from || "").toLowerCase();
    const itemNames = Object.keys(order?.items || {});
    const isDouble = game ? deliveryHasDoubleDelivery(game, npc, now) : false;
    if (cat === "ticket") {
      let tickets = DELIVERY_TICKET_REWARDS[npc] || 1;
      let boosted = false;
      if (game && deliveryHasVip(game, now)) { tickets += 2; boosted = true; }
      if (isDouble) { tickets *= 2; boosted = true; }
      return { cat, tickets, rewardCoins: 0, rewardSfl: 0, rewardFlower: 0, boosted };
    }
    let mul = 1;
    const hasCoins = Number(order?.reward?.coins || 0) > 0;
    if (game) {
      if (hasCoins && npc === "betty") mul += deliverySkillBonus(game, "Betty's Friend");
      if (hasCoins && npc === "victoria") mul += deliverySkillBonus(game, "Victoria's Secretary");
      if (hasCoins && npc === "blacksmith") mul += deliverySkillBonus(game, "Forge-Ward Profits");
      if (hasCoins && npc === "tango" && itemNames.some(n => DELIVERY_FRUITS.has(n))) mul += deliverySkillBonus(game, "Fruity Profit");
      if (hasCoins && npc === "corale") mul += deliverySkillBonus(game, "Fishy Fortune");
      if (itemNames.some(n => Boolean(DELIVERY_COOK_RECIPES[n]))) mul += deliverySkillBonus(game, "Nom Nom");
      if (itemNames.some(n => DELIVERY_CAKES.has(n)) && deliveryWearableActive(game, "Chef Apron")) mul += 0.2;
      const crown = DELIVERY_FACTION_CROWNS[game.faction?.name];
      if (crown && deliveryWearableActive(game, crown)) mul += 0.25;
      if (isDouble) mul *= 2;
    }
    const rewardSfl = cat === "sfl" ? Number(order?.reward?.sfl || 0) * mul : 0;
    const rewardCoins = cat === "coins" ? Number(order?.reward?.coins || 0) * mul : 0;
    const rewardFlower = cat === "sfl" ? rewardSfl : rewardCoins / coinsPerFlower;
    return { cat, tickets: 0, rewardCoins, rewardSfl, rewardFlower, boosted: mul > 1 };
  }
  function deliveryOrderEconomics(order, prices, coinsPerFlower, game = null, now = Date.now()) {
    const items = order?.items || {};
    let cost = 0, hasUnpriced = false, expensiveOwnedItem = null, expensiveOwnedCost = 0;
    const unpricedItems = [];
    for (const [name, rawAmt] of Object.entries(items)) {
      const amount = Number(rawAmt || 0);
      if (!(amount > 0)) continue;
      if (name === "sfl") { cost += amount; continue; }
      if (name === "coins") { cost += amount / coinsPerFlower; continue; }
      const unit = prices ? Number(prices[name]) : NaN;
      if (Number.isFinite(unit) && unit > 0) {
        cost += amount * unit * 0.9; // sfl.world P2P -10% tax
      } else {
        hasUnpriced = true;
        unpricedItems.push(name);
        const recipeCost = prices && deliveryRecipeInfo(name) ? deliveryRecipeCost(name, prices, 0, coinsPerFlower) * amount : 0;
        if (recipeCost > 0) {
          cost += recipeCost;
          if (game && Number(game.inventory?.[name] || 0) >= amount && recipeCost > 1 && !expensiveOwnedItem) {
            expensiveOwnedItem = name;
            expensiveOwnedCost = recipeCost;
          }
        }
      }
    }
    const rew = deliveryEffectiveReward(order, game, now, coinsPerFlower);
    const costPerTicket = rew.tickets > 0 ? cost / rew.tickets : 0;
    const profit = rew.cat === "ticket" ? 0 : rew.rewardFlower - cost;
    return {
      cat: rew.cat, cost, hasUnpriced, unpricedItems,
      expensiveOwnedItem, expensiveOwnedCost,
      rewardFlower: rew.rewardFlower, tickets: rew.tickets,
      costPerTicket, profit, boosted: rew.boosted,
    };
  }
  function deliveryHasCropkeeper(game, now = Date.now()) {
    if (deliveryHasVip(game, now)) return true;
    let pts = 0;
    const island = game?.island?.type || "basic";
    if (island !== "basic") pts += 100;
    if (island !== "basic" && island !== "spring") pts += 50;
    if (island !== "basic" && island !== "spring" && island !== "desert") pts += 50;
    if (game?.discord?.verified) pts += 50;
    if (game?.verified || game?.faceRecognition?.history?.some(e => e?.event === "succeeded")) pts += 100;
    const exp = Number(game?.bumpkin?.experience || 0);
    const asc = Number(game?.island?.ascensionLevel || 0);
    if (asc > 0 || exp >= 14405) pts += 50;
    if (asc > 0 || exp >= 480405) pts += 150;
    if (game?.buds && Object.keys(game.buds).length > 0) pts += 300;
    return pts >= 600;
  }
  function deliveryOrderCategory(order) {
    const npc = String(order?.from || "").toLowerCase();
    if (DELIVERY_TICKET_SET.has(npc)) return "ticket";
    if (Number(order?.reward?.sfl || 0) > 0) return "sfl";
    if (Number(order?.reward?.coins || 0) > 0) return "coins";
    return "ticket";
  }
  function deliveryConfig() {
    const rawBlacklist = String(uiEl("delivery-blacklist")?.value || "");
    const blacklist = new Set(rawBlacklist.split(/[\n,;]+/).map(s => s.trim().toLowerCase()).filter(Boolean));
    const maxCoinsRaw = Number(uiEl("delivery-max-coins")?.value || 0);
    const maxCoins = Number.isFinite(maxCoinsRaw) && maxCoinsRaw > 0 ? Math.floor(maxCoinsRaw) : 0;
    const defaultCpf = deliveryPrices.coinsPerFlower > 0 ? deliveryPrices.coinsPerFlower : 320;
    const cpfRaw = Number(uiEl("delivery-coins-per-flower")?.value || defaultCpf);
    const coinsPerFlower = Number.isFinite(cpfRaw) && cpfRaw >= 1 ? cpfRaw : defaultCpf;
    const maxTicketRaw = Number(uiEl("delivery-max-ticket-cost")?.value ?? 0.5);
    const maxTicketCost = Number.isFinite(maxTicketRaw) && maxTicketRaw > 0 ? maxTicketRaw : 0;
    return {
      ticket: Boolean(uiEl("delivery-tickets")?.checked),
      coins: Boolean(uiEl("delivery-coins")?.checked),
      sfl: Boolean(uiEl("delivery-sfl")?.checked),
      profitOnly: Boolean(uiEl("delivery-profit-only")?.checked),
      autoCook: Boolean(uiEl("delivery-auto-cook")?.checked),
      autoSkip: Boolean(uiEl("delivery-auto-skip")?.checked),
      coinsPerFlower,
      maxTicketCost,
      prices: deliveryPrices.p2p,
      allowSflCost: Boolean(uiEl("delivery-allow-sfl-cost")?.checked),
      maxCoins,
      blacklist,
      disabledNpcs: typeof deliveryDisabledNpcs !== "undefined" ? deliveryDisabledNpcs : new Set(),
    };
  }
  function deliveryBlockedReason(order, game, cfg, now = Date.now(), precomputedEcon = null) {
    if (!order || !order.id) return "Đơn không hợp lệ";
    if (order.completedAt) return "Đã giao";
    if (Number(order.readyAt || 0) > now) return "Chưa đến giờ mở";
    const npc = String(order.from || "").toLowerCase();
    const cat = deliveryOrderCategory(order);
    if (!cfg[cat]) return `Tắt nhóm ${cat === "ticket" ? "Vé sự kiện" : cat === "coins" ? "Coins" : "FLOWER"}`;
    if (cfg.disabledNpcs.has(npc)) return "Đã tắt NPC này";
    if (Number(order.reward?.sfl || 0) > 0 && game?.ban?.status === "investigating") return "Đơn FLOWER tạm khóa";
    if (DELIVERY_REPUTATION_NPCS.has(npc) && !deliveryHasCropkeeper(game, now)) return "Chưa đủ uy tín Cropkeeper";
    const items = order.items || {};
    for (const [name, rawAmt] of Object.entries(items)) {
      const amount = Number(rawAmt || 0);
      if (!(amount > 0)) continue;
      if (name === "sfl") { if (!cfg.allowSflCost) return "Chặn đơn đòi FLOWER"; continue; }
      if (name === "coins") { if (amount > cfg.maxCoins) return `Đòi ${amount} Coins (> ${cfg.maxCoins})`; continue; }
      if (cfg.blacklist.has(name.toLowerCase())) return `Vật phẩm cấm: ${name}`;
    }
    if (cfg.profitOnly) {
      if (!cfg.prices || !Object.keys(cfg.prices).length) return "Chưa có bảng giá P2P";
      const econ = precomputedEcon || deliveryOrderEconomics(order, cfg.prices, cfg.coinsPerFlower, game, now);
      if (econ.expensiveOwnedItem) return `Món kho đắt (${econ.expensiveOwnedItem}: ${econ.expensiveOwnedCost.toFixed(2)} > 1🌸)`;
      if (cat === "ticket") {
        if (cfg.maxTicketCost > 0 && econ.costPerTicket > cfg.maxTicketCost)
          return `Đắt (${econ.costPerTicket.toFixed(2)} > ${cfg.maxTicketCost}🌸/vé)`;
      } else if (econ.cost >= econ.rewardFlower) {
        return `Lỗ (${econ.cost.toFixed(2)} ≥ ${econ.rewardFlower.toFixed(2)}🌸)`;
      }
    }
    for (const [name, rawAmt] of Object.entries(items)) {
      const amount = Number(rawAmt || 0);
      if (!(amount > 0)) continue;
      if (name === "sfl") {
        if (Number(game?.balance || 0) < amount) return `Thiếu FLOWER (${Number(game?.balance || 0).toFixed(2)}/${amount})`;
        continue;
      }
      if (name === "coins") {
        if (Number(game?.coins || 0) < amount) return `Thiếu Coins (${Math.floor(Number(game?.coins || 0))}/${amount})`;
        continue;
      }
      const owned = Number(game?.inventory?.[name] || 0);
      if (owned < amount) return `Thiếu ${name} (${Math.floor(owned)}/${amount})`;
    }
    return null;
  }
  function deliveryCanSkipOrder(order, now = Date.now()) {
    if (!order || !order.id || order.completedAt) return false;
    if (Number(order.readyAt || 0) > now) return false;
    const created = Number(order.createdAt || 0);
    return created > 0 && now - created >= 86400000;
  }
  function deliverySkipReason(order, game, cfg, now = Date.now()) {
    if (!cfg.autoSkip || !deliveryCanSkipOrder(order, now)) return null;
    const npc = String(order.from || "").toLowerCase();
    if (cfg.disabledNpcs.has(npc)) return "NPC đã tắt";
    const items = order.items || {};
    for (const [name, rawAmt] of Object.entries(items)) {
      const amount = Number(rawAmt || 0);
      if (!(amount > 0)) continue;
      if (name === "sfl" && !cfg.allowSflCost) return "Đòi FLOWER";
      if (name === "coins" && amount > cfg.maxCoins) return "Vượt trần Coins";
      if (name !== "sfl" && name !== "coins" && cfg.blacklist.has(name.toLowerCase())) return `Vật phẩm cấm: ${name}`;
    }
    if (cfg.profitOnly && cfg.prices && Object.keys(cfg.prices).length) {
      const cat = deliveryOrderCategory(order);
      const econ = deliveryOrderEconomics(order, cfg.prices, cfg.coinsPerFlower, game, now);
      if (cat === "ticket") {
        if (cfg.maxTicketCost > 0 && econ.costPerTicket > cfg.maxTicketCost) return "Vé quá đắt";
      } else if (econ.cost >= econ.rewardFlower) {
        return "Đơn lỗ";
      }
    }
    return null;
  }
  function deliverySortOrders(orders, game, cfg, now = Date.now()) {
    const scored = orders.map((order, idx) => ({
      order, idx,
      cat: deliveryOrderCategory(order),
      econ: deliveryOrderEconomics(order, cfg.prices, cfg.coinsPerFlower, game, now),
    }));
    scored.sort((a, b) => {
      const ca = DELIVERY_CAT_ORDER[a.cat] ?? 9, cb = DELIVERY_CAT_ORDER[b.cat] ?? 9;
      if (ca !== cb) return ca - cb;
      if (a.cat === "ticket") {
        const diff = a.econ.costPerTicket - b.econ.costPerTicket;
        if (Math.abs(diff) > 1e-9) return diff;
      } else {
        const diff = b.econ.profit - a.econ.profit;
        if (Math.abs(diff) > 1e-9) return diff;
      }
      return a.idx - b.idx;
    });
    return scored;
  }
  function deliveryItemIcons(name) {
    const raw = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets";
    const ga = "https://sunflower-land.com/game-assets";
    if (name === "coins") return [`${ga}/ui/coins.png`, `${raw}/icons/coins.webp`];
    if (name === "sfl") return [`${raw}/icons/flower_token.webp`];
    const urls = [];
    const add = u => { if (u && !urls.includes(u)) urls.push(u); };
    if (typeof cookingIcon === "function") add(cookingIcon(name));
    if (typeof fermentationIcon === "function") add(fermentationIcon(name));
    const isPrimeAged = name.startsWith("Prime Aged ");
    const isAged = !isPrimeAged && name.startsWith("Aged ");
    const fishName = isPrimeAged ? name.slice(11) : isAged ? name.slice(5) : name;
    if (isPrimeAged || isAged) {
      const kebab = fishName.toLowerCase().replace(/\s+/g, "-");
      add(`${raw}/fish/aged/generated/${isPrimeAged ? "prime-aged" : "aged"}-${kebab}.webp`);
    }
    const specialFish = {
      Butterflyfish: "butterfly_fish.png",
      "Sea Horse": "seahorse.png",
      Napoleanfish: "napoleonfish.png",
      "Giant Isopod": "isopod.webp",
      "Longhorn Cowfish": "cow_fish.webp",
      Angelfish: "angel_fish.png",
      Parrotfish: "parrot_fish.png",
      Weakfish: "weak_fish.png",
      Cobia: "copia.png",
    };
    if (fishName === "Giant Isopod") {
      add(`${ga}/crustaceans/isopod.webp`);
      add(`${raw}/fish/isopod.webp`);
    } else if (specialFish[fishName]) {
      add(`${raw}/fish/${specialFish[fishName]}`);
    } else if (isAged || isPrimeAged || (typeof SALT_FISH_NAMES !== "undefined" && SALT_FISH_NAMES.includes(fishName))) {
      const fSlug = (typeof SALT_FISH_ICONS !== "undefined" && SALT_FISH_ICONS[fishName]) || fishName.toLowerCase().replace(/\s+/g, "_");
      add(`${raw}/fish/${fSlug}.png`);
      add(`${raw}/fish/${fSlug}.webp`);
    }
    const special = {
      Earthworm: `${raw}/composters/earthworm.png`,
      Grub: `${raw}/composters/grub.png`,
      "Red Wiggler": `${raw}/composters/red_wiggler.png`,
      Apple: `${raw}/resources/apple.png`,
      Blueberry: `${raw}/resources/blueberry.png`,
      Orange: `${raw}/resources/orange.png`,
      Banana: `${raw}/resources/banana.png`,
      Tomato: `${raw}/fruit/tomato/tomato.webp`,
      Lemon: `${raw}/resources/lemon.webp`,
      Celestine: `${raw}/fruit/celestine/celestine.webp`,
      Lunara: `${raw}/fruit/lunara/lunara.webp`,
      Duskberry: `${raw}/fruit/duskberry/duskberry.webp`,
      Grape: `${raw}/greenhouse/grape.webp`,
      Olive: `${raw}/greenhouse/olive.webp`,
      Rice: `${raw}/greenhouse/rice.webp`,
      Seaweed: `${raw}/sfts/treasure/seaweed.webp`,
      Crab: `${ga}/resources/treasures/crab.png`,
      Starfish: `${ga}/resources/treasures/starfish.png`,
      Coral: `${ga}/resources/treasures/coral.png`,
      "Sea Cucumber": `${ga}/resources/treasures/sea_cucumber.png`,
      "Clam Shell": `${ga}/resources/treasures/clam_shell.webp`,
      Sand: `${ga}/resources/treasures/sand.webp`,
      "Pirate Bounty": `${ga}/resources/treasures/pirate_bounty.webp`,
      "Old Bottle": `${raw}/sfts/treasure/old_bottle.png`,
      "Camel Bone": `${raw}/resources/camel_bone.webp`,
      Pearl: `${raw}/sfts/treasure/pearl.webp`,
      Pipi: `${raw}/sfts/treasure/pipi.webp`,
      Hieroglyph: `${raw}/resources/hieroglyph.webp`,
      Scarab: `${raw}/resources/scarab.webp`,
      Vase: `${raw}/resources/vase.webp`,
      "Cockle Shell": `${raw}/resources/cockle_shell.webp`,
      "Amber Fossil": `${raw}/icons/amber_fossil.webp`,
      "Dinosaur Bone": `${raw}/sfts/dinosaur_bone.webp`,
      "Wooden Compass": `${raw}/sfts/treasure/wooden_compass.webp`,
      "Iron Compass": `${raw}/sfts/treasure/iron_compass.webp`,
      "Emerald Compass": `${raw}/sfts/treasure/emerald_compass.webp`,
      "Treasure Map": `${raw}/sfts/treasure/treasure_map.webp`,
      "Sprout Mix": `${raw}/composters/sprout_mix.png`,
      "Rapid Root": `${raw}/composters/rapid_root.png`,
      "Fruitful Blend": `${raw}/composters/fruitful_blend.png`,
      "Fishing Lure": `${raw}/composters/fishing_lure.png`,
      "Kernel Blend": `${ga}/animals/foods/kernel_blend_v2.webp`,
      Hay: `${ga}/animals/foods/hay.webp`,
      NutriBarley: `${ga}/animals/foods/nutri_barley_v2.webp`,
      "Mixed Grain": `${ga}/animals/foods/mixed_grain_v2.webp`,
      "Barn Delight": `${ga}/animals/foods/barn_delight.webp`,
      Omnifeed: `${ga}/animals/foods/omnifeed.webp`,
      Axe: `${ga}/tools/axe.png`,
      Pickaxe: `${ga}/tools/wood_pickaxe.png`,
      "Stone Pickaxe": `${ga}/tools/stone_pickaxe.png`,
      "Iron Pickaxe": `${ga}/tools/iron_pickaxe.png`,
      "Gold Pickaxe": `${ga}/tools/gold_pickaxe.png`,
      Rod: `${ga}/tools/fishing_rod.png`,
      Shovel: `${ga}/tools/shovel.png`,
      "Rusty Shovel": `${ga}/tools/rusty_shovel.png`,
      "Power Shovel": `${ga}/tools/power_shovel.png`,
      "Sand Shovel": `${ga}/tools/sand_shovel.png`,
      "Sand Drill": `${raw}/icons/drill.png`,
      "Oil Drill": `${raw}/icons/oil_drill.webp`,
      "Salt Rake": `${ga}/tools/salt_rake.webp`,
      "Crab Pot": `${ga}/tools/crab_pot.webp`,
      "Mariner Pot": `${ga}/tools/mariner_pot.webp`,
      Hammer: `${ga}/tools/hammer.png`,
      Acorn: `${ga}/resources/acorn.webp`,
      Ruffroot: `${ga}/resources/ruffroot.webp`,
      Moonfur: `${ga}/resources/moonfur.webp`,
      "Chewed Bone": `${ga}/resources/chewed_bone.webp`,
      Ribbon: `${ga}/resources/ribbon.webp`,
      "Frost Pebble": `${ga}/resources/frost_pebble.webp`,
      "Fossil Shell": `${ga}/resources/fossil_shell.webp`,
      "Wild Grass": `${ga}/resources/wild_grass.webp`,
      Egg: `${ga}/resources/animals/egg.png`,
      Milk: `${ga}/resources/animals/milk.webp`,
      Leather: `${ga}/resources/animals/leather.webp`,
      Wool: `${ga}/resources/animals/wool.webp`,
      "Merino Wool": `${ga}/resources/animals/merino_wool.webp`,
      Feather: `${ga}/resources/animals/feather.webp`,
      Honey: `${raw}/resources/honey.png`,
      Salt: `${raw}/resources/salt.webp`,
      "Refined Salt": `${raw}/resources/refined_salt.webp`,
      Wood: `${ga}/resources/wood.png`,
      Stone: `${ga}/resources/stone.png`,
      Iron: `${raw}/resources/iron_ore.png`,
      Gold: `${raw}/resources/gold_ore.png`,
      Crimstone: `${raw}/resources/crimstone.png`,
      Sunstone: `${raw}/resources/sunstone/sunstone.png`,
      Oil: `${raw}/resources/oil.webp`,
      Obsidian: `${raw}/resources/obsidian.webp`,
      "Wild Mushroom": `${ga}/resources/wild_mushroom.png`,
      "Magic Mushroom": `${ga}/resources/magic_mushroom.png`,
      Truffle: `${raw}/resources/truffle.webp`,
      "Heart Leaf": `${ga}/resources/heartleaf.webp`,
      "Heart leaf": `${ga}/resources/heartleaf.webp`,
      "Kale & Mushroom Pie": `${raw}/food/mushroom_kale_pie.png`,
      "Mushroom Jacket Potatoes": `${raw}/food/mushroom_jacket_potato.png`,
      Cornbread: `${raw}/food/corn_bread.png`,
      "Pirate Cake": `${raw}/food/cakes/pirate_cake.webp`,
      "Fish Flake": `${raw}/processedFoods/fish_flake.webp`,
      "Fish Stick": `${raw}/processedFoods/fish_stick.webp`,
      "Fish Oil": `${raw}/processedFoods/fish_oil.webp`,
      "Crab Stick": `${raw}/processedFoods/crab_stick.webp`,
      "Furikake Sprinkle": `${raw}/processedFoods/furikake_sprinkle.webp`,
      "Surimi Rice Bowl": `${raw}/processedFoods/surimi_rice_bowl.webp`,
      "Creamy Crab Bite": `${raw}/processedFoods/creamy_crab_bite.webp`,
      "Crimstone Infused Fish Oil": `${raw}/processedFoods/crimstone_infused_fish_oil.webp`,
      Saltbite: `${raw}/food/salt_snack.png`,
      "Fish n Chips": `${raw}/food/fish_and_chips.webp`,
      "Steamed Red Rice": `${raw}/food/red_rice.webp`,
      "Pizza Margherita": `${raw}/food/pizza_marguerita.webp`,
      "Honey Cheddar": `${raw}/food/honey_chedder.webp`,
      "Spiced Cheese": `${raw}/food/honey_chedder.webp`,
      "Spaghetti al Limone": `${raw}/food/spaghetti_al_limone2.webp`,
    };
    if (special[name]) add(special[name]);
    if (typeof craftingIcon === "function") {
      const cu = craftingIcon(name, true);
      if (Array.isArray(cu)) cu.forEach(add);
    }
    const slug = String(name || "").toLowerCase().replace(/'/g, "").replace(/[ -]+/g, "_");
    const cropSlug = slug === "broccoli" ? "brocolli" : slug;
    add(`${ga}/crops/${cropSlug}/crop.png`);
    add(`${ga}/tools/${slug}.png`);
    add(`${ga}/tools/${slug}.webp`);
    add(`${ga}/crustaceans/${slug}.webp`);
    add(`${ga}/resources/${slug}.webp`);
    add(`${ga}/resources/${slug}.png`);
    add(`${raw}/flowers/${slug}.webp`);
    add(`${raw}/flowers/${slug}.png`);
    add(`${raw}/fish/${slug}.png`);
    add(`${raw}/fish/${slug}.webp`);
    add(`${raw}/pickled_crops/${slug}.webp`);
    add(`${raw}/food/${slug}.webp`);
    add(`${raw}/food/${slug}.png`);
    add(`${raw}/processedFoods/${slug}.webp`);
    add(`${raw}/resources/${slug}.png`);
    add(`${raw}/resources/${slug}.webp`);
    return urls;
  }
  function deliveryFindCookCandidate(orders, game, cfg, now = Date.now()) {
    if (!cfg.autoCook) return null;
    if (cfg.profitOnly && (!cfg.prices || !Object.keys(cfg.prices).length)) return null;
    let queueFallback = null;
    const saltRequests = [];
    const seenSaltKey = new Set();
    const ager = Math.max(0, Math.min(3, Math.floor(Number(game?.bumpkin?.skills?.Ager || 0))));
    const saltMult = ager ? ager + 1 : 1;
    const saltSlots = Math.max(1, Math.min(6, Number(game?.agingShed?.level) || 1));
    const saltAgingCap = typeof agingRackCap === "number" && agingRackCap > 0 ? Math.min(saltSlots, agingRackCap) : saltSlots;
    const saltDeferMap = typeof saltDeferUntil !== "undefined" ? saltDeferUntil : null;
    for (const { order, cat, econ } of deliverySortOrders(orders, game, cfg, now)) {
      if (!order || !order.id || order.completedAt || Number(order.readyAt || 0) > now) continue;
      const npc = String(order.from || "").toLowerCase();
      if (!cfg[cat] || cfg.disabledNpcs.has(npc)) continue;
      if (Number(order.reward?.sfl || 0) > 0 && game?.ban?.status === "investigating") continue;
      if (DELIVERY_REPUTATION_NPCS.has(npc) && !deliveryHasCropkeeper(game, now)) continue;
      if (cfg.profitOnly && cat !== "ticket" && econ.cost >= econ.rewardFlower) continue;
      if (cfg.profitOnly && cat === "ticket" && cfg.maxTicketCost > 0 && econ.costPerTicket > cfg.maxTicketCost) continue;
      const items = order.items || {};
      let guardrailBlocked = false;
      for (const [name, rawAmt] of Object.entries(items)) {
        const amount = Number(rawAmt || 0);
        if (!(amount > 0)) continue;
        if (name === "sfl" && !cfg.allowSflCost) { guardrailBlocked = true; break; }
        if (name === "coins" && amount > cfg.maxCoins) { guardrailBlocked = true; break; }
        if (name !== "sfl" && name !== "coins" && cfg.blacklist.has(name.toLowerCase())) { guardrailBlocked = true; break; }
      }
      if (guardrailBlocked) continue;
      for (const [name, rawAmt] of Object.entries(items)) {
        const amount = Number(rawAmt || 0);
        if (!(amount > 0)) continue;
        const owned = Number(game.inventory?.[name] || 0);
        if (owned >= amount) continue;
        const info = deliveryRecipeInfo(name);
        if (!info || info.kind === "fermentation" || (deliveryCookBlocked.get(name) || 0) > now) continue;
        // Count queued & ready copies in building / aging shed
        let queued = 0, readyCount = 0;
        if (info.kind === "aging" || info.kind === "spice") {
          const rack = info.kind === "aging" ? "aging" : "spice";
          const rackJobs = game.agingShed?.racks?.[rack] || [];
          const matching = rackJobs.filter(j => (rack === "aging" ? j.fish : j.recipe) === info.recipe);
          queued = matching.length;
          readyCount = matching.filter(j => Number.isFinite(Number(j.readyAt)) && Number(j.readyAt) <= now).length;
        } else if (typeof COOKING_BUILDINGS !== "undefined" && COOKING_BUILDINGS[info.kind]) {
          for (const b of (game.buildings?.[COOKING_BUILDINGS[info.kind]] || [])) {
            const jobs = typeof buildingJobs === "function" ? buildingJobs(b) : (Array.isArray(b?.crafting) ? b.crafting : []);
            const matching = jobs.filter(j => j.name === info.recipe);
            queued += matching.length;
            readyCount += matching.filter(j => Number.isFinite(Number(j.readyAt)) && Number(j.readyAt) <= now).length;
          }
        }
        // Prioritize collecting already-finished dishes/aged fish so disabled kitchens still harvest!
        if (readyCount > 0) return { order, item: name, kind: info.kind, recipe: info.recipe, collectOnly: true };
        if (owned + queued >= amount) continue;
        if (info.kind === "aging" || info.kind === "spice") {
          const rack = info.kind === "aging" ? "aging" : "spice";
          const hasShedEntry = Boolean(game.buildings && Object.prototype.hasOwnProperty.call(game.buildings, "Aging Shed"));
          const canStart = hasShedEntry && typeof saltCanStartJob === "function"
            ? saltCanStartJob(game, rack, info.recipe, saltAgingCap, now, saltDeferMap)
            : (() => {
              if (hasShedEntry) {
                const placed = (game.buildings["Aging Shed"] || []).some(b => b.coordinates && Number(b.readyAt) <= now);
                if (!placed) return false;
              }
              if (game.agingShed?.racks) {
                const rackJobs = game.agingShed.racks[rack];
                if (!Array.isArray(game.agingShed.racks.spice)) return false;
                const cap = rack === "aging" ? saltAgingCap : saltSlots;
                if ((rackJobs || []).length >= cap) return false;
              }
              if (typeof saltIsDeferred === "function" && saltIsDeferred(saltDeferMap, rack, info.recipe, now)) return false;
              return Object.entries(info.ingredients).every(([ing, qty]) => Number(game.inventory?.[ing] || 0) >= qty * saltMult);
            })();
          if (!canStart) continue;
          const rKey = `${rack}:${info.recipe}`;
          if (!seenSaltKey.has(rKey)) {
            seenSaltKey.add(rKey);
            saltRequests.push({ order, item: name, kind: info.kind, rack, recipe: info.recipe, needed: amount, collectOnly: false });
          }
          if (!queueFallback) {
            queueFallback = { order, item: name, kind: info.kind, recipe: info.recipe, needed: amount, collectOnly: false, requests: saltRequests };
          }
          continue;
        }
        if (queueFallback) continue;
        // Verify ingredients are available in inventory
        const hasIngredients = Object.entries(info.ingredients).every(([ing, qty]) => Number(game.inventory?.[ing] || 0) >= qty);
        if (!hasIngredients) continue;
        queueFallback = { order, item: name, kind: info.kind, recipe: info.recipe, collectOnly: false };
      }
    }
    return queueFallback;
  }
  function deliveryAttachImgFallback(img, urls, onExhausted) {
    let idx = 0;
    img.src = urls[0];
    img.addEventListener("error", () => {
      idx++;
      if (idx < urls.length) img.src = urls[idx];
      else if (typeof onExhausted === "function") onExhausted();
    });
  }
  function deliveryToggleNpc(npcName) {
    const npc = String(npcName || "").trim().toLowerCase();
    if (!npc || typeof deliveryDisabledNpcs === "undefined") return false;
    const wasDisabled = deliveryDisabledNpcs.has(npc);
    if (wasDisabled) deliveryDisabledNpcs.delete(npc);
    else deliveryDisabledNpcs.add(npc);
    if (typeof renderDeliveryNpcControls === "function") renderDeliveryNpcControls();
    if (typeof saveSettings === "function") saveSettings();
    deliveryRenderSig = "";
    nextDeliveryCheck = 0;
    if (renderDeliveryOrders._lastGame) renderDeliveryOrders(renderDeliveryOrders._lastGame, Date.now(), true);
    return wasDisabled;
  }
  function deliveryManualAction(mode, orderId) {
    if ((mode !== "deliver" && mode !== "skip") || !orderId) return false;
    const label = uiEl("delivery-status");
    if (deliveryTask) {
      if (label) label.textContent = "Delivery: đang xử lý đơn khác; chờ hoàn tất...";
      return false;
    }
    const dialogSnap = errorDialogSnapshot();
    if (dialogSnap.blocked || danger()) {
      if (label) label.textContent = "Delivery: game đang có hộp thoại chặn; chưa thể thao tác.";
      return false;
    }
    const nodes = fibers(reactRoot());
    const context = gameContext(nodes);
    const service = context?.gameService;
    const snapshot = service?.getSnapshot?.() ?? service?.state;
    const c = snapshot?.context;
    const game = c?.state;
    if (!service || !game || c.visitorId !== undefined || !snapshot.matches?.("playing") || !game.bumpkin) {
      if (label) label.textContent = "Delivery: game chưa sẵn sàng để thao tác thủ công.";
      return false;
    }
    const now = Date.now();
    const orders = Array.isArray(game.delivery?.orders) ? game.delivery.orders : [];
    const order = orders.find(o => o.id === orderId);
    if (!order) {
      if (deliverySelectedOrderId === orderId) deliverySelectedOrderId = null;
      deliveryRenderSig = "";
      renderDeliveryOrders(game, now, true);
      return false;
    }
    const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
    const dispatch = bridge?.dispatch ? (evt => bridge.dispatch(evt)) : (evt => service.send(evt));
    if (mode === "deliver") {
      const block = deliveryManualDeliverBlockReason(order, game, now);
      if (block) {
        if (label) label.textContent = `Delivery: không thể giao (${block}).`;
        return false;
      }
      deliveryTask = { mode: "deliver", id: order.id, npc: order.from, at: now, farmId: c.farmId, url: location.href, manual: true };
      if (label) label.textContent = `Delivery: đang giao thủ công cho ${order.from}...`;
      log(`Delivery: giao thủ công đơn ${order.from}...`, "info");
      dispatch({ type: "order.delivered", id: order.id, friendship: true });
    } else {
      if (!deliveryCanSkipOrder(order, now)) {
        if (label) label.textContent = "Delivery: đơn chưa đủ 24 giờ để bỏ qua.";
        return false;
      }
      deliveryTask = { mode: "skip", id: order.id, npc: order.from, reason: "Thủ công", at: now, farmId: c.farmId, url: location.href, manual: true };
      if (label) label.textContent = `Delivery: đang bỏ qua thủ công đơn ${order.from}...`;
      log(`Delivery: bỏ qua thủ công đơn ${order.from}...`, "info");
      dispatch({ type: "order.skipped", id: order.id });
    }
    if (typeof _snapTick === "number") _snapTick = -1;
    deliveryRenderSig = "";
    renderDeliveryOrders(game, now, true);
    if (typeof running !== "undefined" && !running) {
      if (deliveryManualPoll) { clearTimeout(deliveryManualPoll); deliveryManualPoll = null; }
      const pollManual = () => {
        deliveryManualPoll = null;
        if (!deliveryTask || !deliveryTask.manual) return;
        const task = deliveryTask;
        const pNodes = fibers(reactRoot());
        const pCtx = gameContext(pNodes);
        const pSvc = pCtx?.gameService;
        const pSnap = pSvc?.getSnapshot?.() ?? pSvc?.state;
        const pC = pSnap?.context;
        const pGame = pC?.state;
        if (!pSvc || !pGame || pC.visitorId !== undefined || pC.farmId !== task.farmId || location.href !== task.url) {
          deliveryTask = null;
          deliveryRenderSig = "";
          return;
        }
        const pOrders = Array.isArray(pGame.delivery?.orders) ? pGame.delivery.orders : [];
        const curOrder = pOrders.find(o => o.id === task.id);
        const confirmed = task.mode === "skip" ? !curOrder : (!curOrder || Boolean(curOrder.completedAt));
        if (confirmed) {
          log(task.mode === "skip"
            ? `Delivery: đã bỏ qua thủ công đơn ${task.npc}.`
            : `Delivery: đã giao thủ công đơn cho ${task.npc}.`, "success");
          deliveryTask = null;
          if (task.mode === "skip" && deliverySelectedOrderId === task.id) deliverySelectedOrderId = null;
          if (pC.actions?.length) {
            const pBridge = typeof gameBridge === "function" ? gameBridge(pNodes) : null;
            const pDispatch = pBridge?.dispatch ? (evt => pBridge.dispatch(evt)) : (evt => pSvc.send(evt));
            try { pDispatch({ type: "SAVE" }); } catch {}
          }
          deliveryRenderSig = "";
          renderDeliveryOrders(pGame, Date.now(), true);
          return;
        }
        if (Date.now() - task.at > 15000) {
          log(`Delivery: quá thời gian xác nhận thao tác thủ công (${task.npc}).`, "warn");
          deliveryTask = null;
          deliveryRenderSig = "";
          renderDeliveryOrders(pGame, Date.now(), true);
          return;
        }
        deliveryManualPoll = setTimeout(pollManual, 400);
      };
      deliveryManualPoll = setTimeout(pollManual, 400);
    }
    return true;
  }
  function renderDeliveryOrders(game, now = Date.now(), force = false) {
    const listEl = uiEl("delivery-orders-list");
    const detailEl = uiEl("delivery-detail-panel");
    const statusEl = uiEl("delivery-status");
    if (!listEl) return;
    renderDeliveryOrders._lastGame = game;
    if (!force && ((typeof document !== "undefined" && document.hidden) ||
      (typeof isMinimized !== "undefined" && isMinimized) || uiEl("delivery-settings")?.hidden)) return;
    if (!force && renderDeliveryOrders._lastRunAt && now - renderDeliveryOrders._lastRunAt < 1500) return;
    renderDeliveryOrders._lastRunAt = now;
    const cfg = deliveryConfig();
    if (cfg.profitOnly) refreshDeliveryPrices(false);
    const orders = Array.isArray(game?.delivery?.orders) ? game.delivery.orders : [];
    const filter = typeof deliveryFilter !== "undefined" ? deliveryFilter : "all";
    const chapterTicket = deliveryChapterTicketInfo(now);
    const rawIconBase = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets";
    const gaIconBase = "https://sunflower-land.com/game-assets";
    const confirmIconUrl = `${gaIconBase}/icons/confirm.png`;
    const heartIconUrl = `${rawIconBase}/icons/delivery_heart.webp`;
    const medalIconUrl = `${rawIconBase}/icons/red_medal_short.webp`;
    const flowerIconUrl = `${rawIconBase}/icons/flower_token.webp`;
    const coinsIconUrl = `${gaIconBase}/ui/coins.png`;
    const rows = deliverySortOrders(orders, game, cfg, now).map(({ order, cat, econ }) => {
      const reason = deliveryBlockedReason(order, game, cfg, now, econ);
      const completed = Boolean(order.completedAt);
      const state = completed ? "done" : reason ? "skip" : "ready";
      const items = Object.entries(order.items || {}).filter(([, v]) => Number(v || 0) > 0).map(([k, v]) => {
        const amt = Number(v);
        const have = k === "sfl" ? Number(game?.balance || 0) : k === "coins" ? Number(game?.coins || 0) : Number(game?.inventory?.[k] || 0);
        return { name: k, amount: amt, have, short: !completed && have < amt };
      });
      const hasItems = deliveryHasOrderItems(order, game);
      const manualBlock = deliveryManualDeliverBlockReason(order, game, now);
      const canSkip = deliveryCanSkipOrder(order, now);
      const rew = deliveryEffectiveReward(order, game, now, cfg.coinsPerFlower);
      const rewardAmountText = cat === "ticket"
        ? String(rew.tickets)
        : cat === "sfl"
          ? rew.rewardSfl.toFixed(2)
          : String(Math.round(rew.rewardCoins));
      const rewardIconUrl = cat === "ticket" ? chapterTicket.icon : cat === "sfl" ? flowerIconUrl : coinsIconUrl;
      const rewardLabel = cat === "ticket"
        ? `${rew.tickets} ${chapterTicket.name}`
        : cat === "sfl"
          ? `${rew.rewardSfl.toFixed(2)} FLOWER`
          : `${Math.round(rew.rewardCoins)} Coins`;
      const profitText = !cfg.prices ? ""
        : cat === "ticket"
          ? `${econ.costPerTicket.toFixed(2)}🌸/vé${econ.boosted ? "⚡" : ""}`
          : `${econ.profit >= 0 ? "+" : ""}${econ.profit.toFixed(2)}🌸${econ.boosted ? "⚡" : ""}`;
      const profitCls = cat === "ticket" ? "ticket" : econ.profit > 0 ? "pos" : "neg";
      return {
        id: order.id, order, npc: order.from || "?", cat, state, items, hasItems, manualBlock, canSkip,
        rewardAmountText, rewardIconUrl, rewardLabel, profitText, profitCls, econ, rew, completed, reason,
      };
    });
    if (deliverySelectedOrderId && !rows.some(r => r.id === deliverySelectedOrderId)) {
      deliverySelectedOrderId = null;
    }
    const readyCount = rows.filter(r => r.state === "ready").length;
    const doneCount = rows.filter(r => r.state === "done").length;
    const skipCount = rows.filter(r => r.state === "skip").length;
    const filtered = filter === "all" ? rows : rows.filter(r => r.state === filter);
    const disabledCount = typeof deliveryDisabledNpcs !== "undefined" ? deliveryDisabledNpcs.size : 0;
    const sig = `${enabled.delivery ? 1 : 0}|${filter}|${deliverySelectedOrderId || ""}|${deliveryTask ? deliveryTask.id : ""}|${disabledCount}|${chapterTicket.name}|${deliveryPrices.fetchedAt}|${rows.map(r => `${r.id}:${r.reason || "OK"}:${r.manualBlock || "OK"}:${r.canSkip ? 1 : 0}:${r.rewardAmountText}:${r.profitText}:${r.items.map(i => `${Math.floor(i.have)}/${i.short ? 1 : 0}`).join(",")}`).join("|")}`;
    if (sig === deliveryRenderSig) return;
    deliveryRenderSig = sig;
    const filterBar = uiEl("delivery-filter-bar");
    if (filterBar) {
      const counts = { all: rows.length, ready: readyCount, done: doneCount, skip: skipCount };
      const labels = { all: "Tất cả", ready: "Sẵn sàng", done: "Đã giao", skip: "Bị chặn" };
      for (const b of filterBar.querySelectorAll("button[data-filter]")) {
        const f = b.dataset.filter;
        b.textContent = `${labels[f]} (${counts[f] ?? 0})`;
      }
    }
    if (statusEl && !deliveryTask) {
      statusEl.textContent = !orders.length ? "Delivery: chưa đọc được bảng đơn."
        : `${enabled.delivery ? "Delivery đang bật" : "Delivery đang tắt"} · ${readyCount} sẵn sàng · ${doneCount}/${orders.length} đã giao.`;
    }
    if (detailEl) {
      const sel = deliverySelectedOrderId ? rows.find(r => r.id === deliverySelectedOrderId) : null;
      if (!sel) {
        detailEl.hidden = true;
        detailEl.replaceChildren();
      } else {
        detailEl.hidden = false;
        const head = document.createElement("div");
        head.className = "delivery-detail-head";
        const avatar = document.createElement("img");
        avatar.className = "delivery-detail-avatar";
        avatar.alt = sel.npc;
        avatar.loading = "lazy";
        deliveryAttachImgFallback(avatar, deliveryNpcAvatarUrls(sel.npc));
        const titleWrap = document.createElement("div");
        titleWrap.className = "delivery-detail-title";
        const npcNameEl = document.createElement("div");
        npcNameEl.className = "delivery-detail-npc";
        npcNameEl.textContent = sel.npc;
        const rewEl = document.createElement("div");
        rewEl.className = "delivery-detail-reward";
        const rewImg = document.createElement("img");
        rewImg.alt = "";
        rewImg.loading = "lazy";
        deliveryAttachImgFallback(rewImg, [sel.rewardIconUrl]);
        rewEl.append(document.createTextNode(`+${sel.rewardLabel}${sel.rew.boosted ? " ⚡" : ""}`), rewImg);
        titleWrap.append(npcNameEl, rewEl);
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "delivery-detail-close";
        closeBtn.dataset.uiOnly = "true";
        closeBtn.textContent = "×";
        closeBtn.title = "Đóng chi tiết";
        closeBtn.addEventListener("click", () => {
          deliverySelectedOrderId = null;
          deliveryRenderSig = "";
          renderDeliveryOrders(renderDeliveryOrders._lastGame || game, Date.now(), true);
        });
        head.append(avatar, titleWrap, closeBtn);

        const itemsWrap = document.createElement("div");
        itemsWrap.className = "delivery-detail-items";
        for (const item of sel.items) {
          const chip = document.createElement("span");
          chip.className = `delivery-detail-chip${item.short ? " short" : ""}`;
          const urls = deliveryItemIcons(item.name);
          if (urls.length) {
            const img = document.createElement("img");
            img.alt = "";
            img.loading = "lazy";
            deliveryAttachImgFallback(img, urls, () => img.remove());
            chip.append(img);
          }
          const haveText = item.name === "sfl" ? item.have.toFixed(2) : String(Math.floor(item.have));
          chip.append(document.createTextNode(`${item.name}: ${haveText}/${item.amount}`));
          itemsWrap.append(chip);
        }

        const metaRow = document.createElement("div");
        metaRow.className = "delivery-detail-meta";
        const econSpan = document.createElement("span");
        if (cfg.prices) {
          econSpan.textContent = sel.cat === "ticket"
            ? `Chi phí: ${sel.econ.cost.toFixed(2)}🌸 (${sel.econ.costPerTicket.toFixed(2)}🌸/vé)`
            : `Chi phí: ${sel.econ.cost.toFixed(2)}🌸 · Thưởng: ${sel.econ.rewardFlower.toFixed(2)}🌸 (${sel.profitText})`;
        } else {
          econSpan.textContent = "Chưa có giá P2P";
        }
        const statusPill = document.createElement("span");
        statusPill.className = `delivery-detail-status ${sel.state}`;
        statusPill.textContent = sel.completed ? "Đã giao" : sel.reason || "Sẵn sàng giao";
        metaRow.append(econSpan, statusPill);

        const actionsRow = document.createElement("div");
        actionsRow.className = "delivery-detail-actions";
        const deliverBtn = document.createElement("button");
        deliverBtn.type = "button";
        deliverBtn.dataset.uiOnly = "true";
        deliverBtn.className = sel.manualBlock ? "" : "primary";
        deliverBtn.textContent = deliveryTask?.id === sel.id && deliveryTask.mode === "deliver" ? "Đang giao..." : "Giao ngay";
        deliverBtn.disabled = Boolean(sel.manualBlock) || Boolean(deliveryTask);
        deliverBtn.title = sel.manualBlock || "Gửi giao đơn ngay lập tức";
        deliverBtn.addEventListener("click", () => deliveryManualAction("deliver", sel.id));

        const skipBtn = document.createElement("button");
        skipBtn.type = "button";
        skipBtn.dataset.uiOnly = "true";
        skipBtn.className = sel.canSkip ? "warn" : "";
        skipBtn.textContent = deliveryTask?.id === sel.id && deliveryTask.mode === "skip" ? "Đang skip..." : "Skip";
        skipBtn.disabled = !sel.canSkip || Boolean(deliveryTask);
        if (sel.completed) {
          skipBtn.title = "Đơn đã giao";
        } else if (!sel.canSkip) {
          const created = Number(sel.order?.createdAt || 0);
          const remMs = created > 0 ? Math.max(0, created + 86400000 - now) : 0;
          const remH = remMs > 0 ? Math.ceil(remMs / 3600000) : 24;
          skipBtn.title = `Chưa đủ 24 giờ để bỏ qua (còn ~${remH}g)`;
        } else {
          skipBtn.title = "Bỏ qua đơn hàng này";
        }
        skipBtn.addEventListener("click", () => deliveryManualAction("skip", sel.id));

        const npcKey = String(sel.npc || "").toLowerCase();
        const isNpcOff = typeof deliveryDisabledNpcs !== "undefined" && deliveryDisabledNpcs.has(npcKey);
        const npcBtn = document.createElement("button");
        npcBtn.type = "button";
        npcBtn.dataset.uiOnly = "true";
        npcBtn.className = isNpcOff ? "npc-off" : "";
        npcBtn.textContent = isNpcOff ? "Bật NPC" : "Tắt NPC";
        npcBtn.title = isNpcOff ? `Bật lại tự động giao cho ${sel.npc}` : `Tắt tự động giao cho ${sel.npc}`;
        npcBtn.addEventListener("click", () => deliveryToggleNpc(sel.npc));

        actionsRow.append(deliverBtn, skipBtn, npcBtn);
        detailEl.replaceChildren(head, itemsWrap, metaRow, actionsRow);
      }
    }
    const sections = [
      ["sfl", "delivery-sfl", "FLOWER", false],
      ["coins", "delivery-coins", "Coins", true],
      ["ticket", chapterTicket.panelKey, chapterTicket.name, true],
    ];
    const frag = [];
    for (const [catKey, iconKey, title, showMedal] of sections) {
      const list = filtered.filter(r => r.cat === catKey);
      if (!list.length) continue;
      const sec = document.createElement("div");
      sec.className = "delivery-section";
      const headRow = document.createElement("div");
      headRow.className = "delivery-section-row";
      const head = document.createElement("div");
      head.className = "delivery-section-head";
      if (typeof createPanelGameIcon === "function") {
        head.append(createPanelGameIcon(iconKey, title[0]));
      }
      head.append(document.createTextNode(`${title} (${list.length})`));
      headRow.append(head);
      if (showMedal) {
        const medal = document.createElement("img");
        medal.className = "delivery-section-medal";
        medal.alt = "";
        medal.loading = "lazy";
        deliveryAttachImgFallback(medal, [medalIconUrl], () => medal.remove());
        headRow.append(medal);
      }
      const grid = document.createElement("div");
      grid.className = "delivery-board-grid";
      for (const r of list) {
        const isSel = r.id === deliverySelectedOrderId;
        const card = document.createElement("div");
        card.className = `delivery-card ${r.state}${isSel ? " selected" : ""}`;
        card.dataset.orderId = r.id;
        card.title = `${r.npc} · ${r.rewardLabel}${r.reason ? ` · ${r.reason}` : r.completed ? " · Đã giao" : " · Sẵn sàng"}`;
        card.addEventListener("click", () => {
          deliverySelectedOrderId = deliverySelectedOrderId === r.id ? null : r.id;
          deliveryRenderSig = "";
          renderDeliveryOrders(renderDeliveryOrders._lastGame || game, Date.now(), true);
        });
        if (isSel) {
          for (const pos of ["tl", "tr", "bl", "br"]) {
            const cEl = document.createElement("span");
            cEl.className = `delivery-sel-corner ${pos}`;
            card.append(cEl);
          }
        }
        const top = document.createElement("div");
        top.className = "delivery-card-top";
        if (r.profitText) {
          const prof = document.createElement("span");
          prof.className = `delivery-profit ${r.profitCls}`;
          prof.textContent = r.profitText;
          top.append(prof);
        }
        if (!r.completed && r.hasItems) {
          const heart = document.createElement("img");
          heart.className = "delivery-card-heart";
          heart.alt = "";
          heart.loading = "lazy";
          heart.title = "Kho đã đủ vật phẩm";
          deliveryAttachImgFallback(heart, [heartIconUrl], () => heart.remove());
          top.append(heart);
        }
        const stage = document.createElement("div");
        stage.className = "delivery-card-stage";
        const avatar = document.createElement("img");
        avatar.className = "delivery-npc-avatar";
        avatar.alt = r.npc;
        avatar.loading = "lazy";
        deliveryAttachImgFallback(avatar, deliveryNpcAvatarUrls(r.npc));
        const itemsWrap = document.createElement("div");
        itemsWrap.className = "delivery-card-items";
        for (const item of r.items) {
          const chip = document.createElement("span");
          chip.className = `delivery-card-item${item.short ? " short" : ""}`;
          chip.title = `${item.amount} ${item.name} (có ${item.name === "sfl" ? item.have.toFixed(2) : Math.floor(item.have)})`;
          const urls = deliveryItemIcons(item.name);
          const qtySpan = document.createElement("span");
          qtySpan.className = "delivery-item-qty";
          qtySpan.textContent = `×${item.amount}`;
          if (urls.length) {
            const img = document.createElement("img");
            img.alt = "";
            img.loading = "lazy";
            deliveryAttachImgFallback(img, urls, () => {
              img.remove();
              chip.classList.add("text-only");
              qtySpan.className = "";
              qtySpan.textContent = `${item.amount} ${item.name}`;
            });
            chip.append(img, qtySpan);
          } else {
            chip.classList.add("text-only");
            qtySpan.className = "";
            qtySpan.textContent = `${item.amount} ${item.name}`;
            chip.append(qtySpan);
          }
          itemsWrap.append(chip);
        }
        stage.append(avatar, itemsWrap);
        const bar = document.createElement("div");
        bar.className = `delivery-card-bar ${r.state}`;
        if (r.completed) {
          const chk = document.createElement("img");
          chk.alt = "✓";
          chk.loading = "lazy";
          deliveryAttachImgFallback(chk, [confirmIconUrl], () => {
            chk.remove();
            bar.textContent = "✓";
          });
          bar.append(chk);
          bar.title = `Đã giao · ${r.rewardLabel}`;
        } else {
          const amtSpan = document.createElement("span");
          amtSpan.textContent = r.rewardAmountText;
          const rewImg = document.createElement("img");
          rewImg.alt = "";
          rewImg.loading = "lazy";
          deliveryAttachImgFallback(rewImg, [r.rewardIconUrl], () => rewImg.remove());
          bar.append(amtSpan, rewImg);
          bar.title = r.reason ? `${r.reason} · Thưởng ${r.rewardLabel}` : `Sẵn sàng · Thưởng ${r.rewardLabel}`;
        }
        card.append(top, stage, bar);
        grid.append(card);
      }
      sec.append(headRow, grid);
      frag.push(sec);
    }
    listEl.replaceChildren(...frag);
  }
  function tickDelivery(startGame = null, sharedNodes = null) {
    const label = uiEl("delivery-status");
    if (!deliveryTask) {
      if (!startGame || !enabled.delivery || activeKind || pending || preparedTarget || itemSelection ||
        saving || power || woodRow || cookingTask || flowerPlantTask || petTask || socialTask ||
        saltTask || craftingTask || giantFruitTask || axeRestockTask || seedBuyTask || henTask ||
        compostTask || honeyTask || saltNodeTask) return false;
      if (Date.now() < nextDeliveryCheck) return false;
    }
    const dialogSnap = errorDialogSnapshot();
    if (dialogSnap.blocked) {
      if (deliveryTask) deliveryTask.at = Date.now();
      return Boolean(deliveryTask);
    }
    const nodes = sharedNodes || fibers(reactRoot());
    const context = gameContext(nodes);
    const service = context?.gameService;
    const snapshot = service?.getSnapshot?.() ?? service?.state;
    const c = snapshot?.context;
    const game = c?.state;
    if (!service || !game) return Boolean(deliveryTask);
    const now = Date.now();
    renderDeliveryOrders(game, now);
    const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
    const dispatch = bridge?.dispatch ? (evt => bridge.dispatch(evt)) : (evt => service.send(evt));
    const orders = Array.isArray(game.delivery?.orders) ? game.delivery.orders : [];
    const cfg = deliveryConfig();

    const pickNextDeliver = curNow => deliverySortOrders(orders, game, cfg, curNow)
      .map(s => s.order)
      .find(o => !deliveryBlockedReason(o, game, cfg, curNow));
    const pickNextSkip = curNow => orders.find(o => Boolean(deliverySkipReason(o, game, cfg, curNow)));

    const sendDeliver = order => {
      deliveryTask = { mode: "deliver", id: order.id, npc: order.from, at: Date.now(), farmId: c.farmId, url: location.href };
      if (label) label.textContent = `Delivery: đang giao đơn cho ${order.from}...`;
      dispatch({ type: "order.delivered", id: order.id, friendship: true });
      if (typeof _snapTick === "number") _snapTick = -1;
      return true;
    };
    const sendSkip = (order, reason) => {
      deliveryTask = { mode: "skip", id: order.id, npc: order.from, reason, at: Date.now(), farmId: c.farmId, url: location.href };
      if (label) label.textContent = `Delivery: đang bỏ qua đơn ${order.from} (${reason})...`;
      dispatch({ type: "order.skipped", id: order.id });
      if (typeof _snapTick === "number") _snapTick = -1;
      return true;
    };

    if (deliveryTask) {
      const task = deliveryTask;
      if (Date.now() - task.at > 15000) {
        deliveryTask = null;
        if (task.manual && typeof running !== "undefined" && !running) {
          log(`Delivery: quá thời gian xác nhận thao tác thủ công (${task.npc}).`, "warn");
          return false;
        }
        if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
          log(`Delivery: quá thời gian xác nhận (${task.npc}); tự phục hồi sau 60s.`, "warn");
          nextDeliveryCheck = Date.now() + 60000;
          return false;
        }
        stop(`Delivery: chưa xác nhận ${task.mode === "skip" ? "bỏ qua" : "giao"} đơn cho ${task.npc}; đã dừng để tránh gửi lặp.`);
        return true;
      }
      if (c.visitorId !== undefined || c.farmId !== task.farmId || location.href !== task.url) {
        deliveryTask = null;
        stop("Delivery: farm đã thay đổi; dừng thao tác.");
        return true;
      }
      const curOrder = orders.find(o => o.id === task.id);
      const confirmed = task.mode === "skip" ? !curOrder : (!curOrder || Boolean(curOrder.completedAt));
      if (!confirmed) return true;
      log(task.mode === "skip"
        ? `Delivery: đã bỏ qua đơn ${task.npc} (${task.reason}).`
        : `Delivery: đã giao đơn cho ${task.npc}.`, "success");
      deliveryTask = null;
      deliveryRenderSig = "";
      const afterNow = Date.now();
      renderDeliveryOrders(game, afterNow);
      if (enabled.delivery && c.visitorId === undefined && snapshot.matches?.("playing") && !danger()) {
        const nextOrder = pickNextDeliver(afterNow);
        if (nextOrder && sendDeliver(nextOrder)) return true;
        const nextSkip = pickNextSkip(afterNow);
        if (nextSkip && sendSkip(nextSkip, deliverySkipReason(nextSkip, game, cfg, afterNow))) return true;
      }
      if (c.actions?.length && !saving) saving = { started: Date.now(), clicked: false };
      nextDeliveryCheck = Date.now() + 10000;
      return true;
    }

    if (c.visitorId !== undefined || !snapshot.matches?.("playing") || danger() || !game.bumpkin) return false;
    const eligible = pickNextDeliver(now);
    if (eligible) return sendDeliver(eligible);
    const skippable = pickNextSkip(now);
    if (skippable) return sendSkip(skippable, deliverySkipReason(skippable, game, cfg, now));
    const cookCand = deliveryFindCookCandidate(orders, game, cfg, now);
    if (cookCand) {
      if ((cookCand.kind === "aging" || cookCand.kind === "spice") && typeof tickSalt === "function") {
        deliverySaltRequest = {
          rack: cookCand.kind,
          recipe: cookCand.recipe,
          item: cookCand.item,
          needed: cookCand.needed || 0,
          collectOnly: Boolean(cookCand.collectOnly),
          requests: Array.isArray(cookCand.requests) && cookCand.requests.length ? cookCand.requests : undefined,
        };
        if (cookCand.collectOnly && typeof nextSaltCheck === "number") nextSaltCheck = 0;
        if (tickSalt(game, nodes)) {
          if (label) label.textContent = cookCand.collectOnly
            ? `Delivery: đang thu ${cookCand.item} từ Aging Shed...`
            : `Delivery: thiếu ${cookCand.item}; đang gửi Aging Shed...`;
          return true;
        }
        deliverySaltRequest = null;
      } else if (typeof tickCooking === "function" && typeof COOKING_BUILDINGS !== "undefined" && COOKING_BUILDINGS[cookCand.kind]) {
        const building = (game.buildings?.[COOKING_BUILDINGS[cookCand.kind]] || []).find(b => b.coordinates && (b.readyAt || 0) <= now);
        const canQueue = building && (cookCand.collectOnly || typeof cookingHasReady !== "function" || cookingHasReady(building, nodes) ||
          typeof cookingQueueFull !== "function" || !cookingQueueFull(game, building, nodes, now, cookCand.kind));
        if (cookCand.collectOnly && typeof cookingNextCheck !== "undefined") cookingNextCheck.set(cookCand.kind, 0);
        if (canQueue && (typeof cookingNextCheck === "undefined" || now >= (cookingNextCheck.get(cookCand.kind) || 0))) {
          deliveryCookRequest = { kind: cookCand.kind, food: cookCand.recipe, item: cookCand.item, collectOnly: Boolean(cookCand.collectOnly) };
          if (tickCooking(game, cookCand.kind, nodes)) {
            if (label) label.textContent = cookCand.collectOnly
              ? `Delivery: đang thu ${cookCand.item} từ ${COOKING_BUILDINGS[cookCand.kind]}...`
              : `Delivery: thiếu ${cookCand.item}; đang gửi ${COOKING_BUILDINGS[cookCand.kind]}...`;
            return true;
          }
          deliveryCookRequest = null;
        }
      }
    }
    nextDeliveryCheck = now + 10000;
    return false;
  }

  let craftingTask = null, nextCraftingCheck = 0, craftingOptionsSig = null;
  const CRAFTING_RESOURCE_ACCESSORS = {
    Tree: g => g.trees,
    "Stone Rock": g => g.stones,
    "Iron Rock": g => g.iron,
    "Gold Rock": g => g.gold,
    "Crimstone Rock": g => g.crimstone,
    "Sunstone Rock": g => g.sunstones,
    "Crop Plot": g => g.crops,
    "Fruit Patch": g => g.fruitPatches,
    "Flower Bed": g => g.flowers?.flowerBeds,
    Beehive: g => g.beehives,
    "Oil Reserve": g => g.oilReserves,
    "Lava Pit": g => g.lavaPits,
  };
  function padCraftingIngredients(recipe) {
    const list = Array.isArray(recipe?.ingredients) ? recipe.ingredients : [];
    return Array.from({ length: 9 }, (_, i) => list[i] ?? null);
  }
  function craftingCollectibleFree(game, name) {
    const total = Math.floor(Number(game.inventory?.[name] || 0));
    if (total <= 0) return 0;
    let placed = 0;
    for (const s of [game.collectibles, game.home?.collectibles, game.interior?.ground?.collectibles, game.interior?.level_one?.collectibles]) {
      if (Array.isArray(s?.[name])) placed += s[name].filter(item => item?.coordinates !== undefined).length;
    }
    if (Array.isArray(game.buildings?.[name])) placed += game.buildings[name].filter(b => b?.coordinates !== undefined).length;
    if (Array.isArray(game.petHouse?.pets?.[name])) placed += game.petHouse.pets[name].filter(p => p?.coordinates !== undefined).length;
    const resAcc = CRAFTING_RESOURCE_ACCESSORS[name];
    if (resAcc) {
      placed += Object.values(resAcc(game) || {}).filter(r => r && r.x !== undefined && r.y !== undefined && (!r.name || r.name === name)).length;
    }
    return Math.max(0, total - placed);
  }
  function craftingWearableFree(game, name) {
    const total = Math.floor(Number(game.wardrobe?.[name] || 0));
    if (total <= 0) return 0;
    let equipped = 0;
    const sets = [game.bumpkin?.equipped, ...Object.values(game.farmHands?.bumpkins || {}).map(f => f?.equipped)].filter(Boolean);
    for (const eq of sets) {
      for (const item of Object.values(eq)) if (item === name) equipped++;
    }
    return Math.max(0, total - equipped);
  }
  function craftingMaxBatches(game, recipe) {
    if (!Array.isArray(recipe?.ingredients) || !recipe.ingredients.some(Boolean)) return 0;
    const needCol = new Map(), needWear = new Map();
    for (const slot of recipe.ingredients.slice(0, 9)) {
      if (!slot) continue;
      if (slot.collectible) needCol.set(slot.collectible, (needCol.get(slot.collectible) || 0) + 1);
      else if (slot.wearable) needWear.set(slot.wearable, (needWear.get(slot.wearable) || 0) + 1);
      else return 0;
    }
    if (!needCol.size && !needWear.size) return 0;
    let max = Infinity;
    for (const [name, need] of needCol) max = Math.min(max, Math.floor(craftingCollectibleFree(game, name) / need));
    for (const [name, need] of needWear) max = Math.min(max, Math.floor(craftingWearableFree(game, name) / need));
    return Number.isFinite(max) ? Math.max(0, max) : 0;
  }
  function craftingOutputCount(game, recipe) {
    return recipe?.type === "wearable"
      ? Number(game.wardrobe?.[recipe.name] || 0)
      : Number(game.inventory?.[recipe?.name] || 0);
  }
  function isCraftingBoxDisabled(game, now = Date.now()) {
    if (typeof isBuildingTornadoDisabled === "function") {
      return isBuildingTornadoDisabled(game, "Crafting Box", undefined, now);
    }
    const calTornado = game.calendar?.tornado;
    const pick = game.weather?.tornado;
    if (!Array.isArray(pick?.buildings) || !pick.buildings.length) return false;
    if (calTornado && (calTornado.protected || new Date(calTornado.startedAt || 0).getTime() <= now - 86400000)) return false;
    if (!calTornado && (!pick.startAt || pick.startAt <= now - 86400000)) return false;
    const copies = game.buildings?.["Crafting Box"] || [];
    const placed = copies.filter(b => b?.coordinates !== undefined);
    const checked = placed.length ? placed : copies;
    return checked.length > 0 && checked.every(b => pick.buildings.some(p => p.name === "Crafting Box" && p.id === b.id));
  }
  function craftingQueueReadyAts(queue, game) {
    const windows = collectBoostWindows(game, { "Super Totem": 2, "Time Warp Totem": 2, "Fox Shrine": 1.35 });
    let boxFreeAt;
    return (queue || []).map(craft => {
      const base = craft.baseDurationMs;
      const startedAt = craft.startedAt ?? boxFreeAt;
      const readyAt = base === undefined || startedAt === undefined
        ? Number(craft.readyAt)
        : computeReadyAt(startedAt, base, windows);
      const occupies = base === undefined
        ? (craft.startedAt === undefined || Number(craft.readyAt) > Number(craft.startedAt))
        : base > 0;
      if (occupies) boxFreeAt = readyAt;
      return readyAt;
    });
  }
  function craftingIcon(name, strict = false) {
    if (!name || name === "none") return [];
    const gameAssets = "https://sunflower-land.com/game-assets";
    const rawAssets = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets";
    const materialSlugs = {
      Cushion: "cushion", Timber: "timber", "Bee Box": "bee_box", Crimsteel: "crimsteel",
      "Merino Cushion": "merino_cushion", "Ocean's Treasure": "oceans_treasure_2",
      "Royal Bedding": "royal_bedding", "Royal Ornament": "royal_ornament",
      "Kelp Fibre": "kelp_fibre", "Hardened Leather": "hardened_leather",
      "Synthetic Fabric": "synthetic_fabric",
    };
    const specialIcons = {
      "Basic Bed": `${gameAssets}/decorations/bed.png`,
      "Floral Bed": `${rawAssets}/bumpkins/flower_bed.webp`,
      "Double Bed": `${rawAssets}/sfts/double_bed.webp`,
      "Messy Bed": `${rawAssets}/sfts/messy_bed.webp`,
      "Pearl Bed": `${rawAssets}/sfts/pearl_bed.webp`,
      "Pet Bed": `${rawAssets}/sfts/pet_bed.webp`,
      "Salt Crystal Bed": `${rawAssets}/sfts/salt_crystal_bed.webp`,
      "Sizzle Doll": `${rawAssets}/sfts/dolls/sizzler_doll.webp`,
      "Cluck Doll": `${rawAssets}/sfts/dolls/cluky_doll.webp`,
      "Pig Doll": `${rawAssets}/sfts/pig_doll.webp`,
      "Basic Bear": `${rawAssets}/sfts/bears/basic_bear.png`,
      "Bear Trap": `${rawAssets}/sfts/bears/bear_trap.png`,
      "Jacuzzi Bear": `${rawAssets}/sfts/bears/spa_bear.webp`,
      "Pig Plush": `${rawAssets}/sfts/pig_plush.webp`,
    };
    if (materialSlugs[name]) return [`${gameAssets}/crafting/${materialSlugs[name]}.webp`];
    if (specialIcons[name]) return [specialIcons[name]];
    const snake = name.toLowerCase().replace(/'/g, "").replace(/[ -]+/g, "_");
    if (name === "Doll" || / Doll$/.test(name)) return [`${rawAssets}/sfts/dolls/${snake}.webp`, `${rawAssets}/sfts/${snake}.webp`];
    if (/ Bed$/.test(name)) return [`${rawAssets}/bumpkins/${snake}.webp`, `${rawAssets}/sfts/${snake}.webp`];
    if (/ Bear$/.test(name)) {
      const webpBears = new Set(["goblin_bear", "human_bear", "lifeguard_bear", "pirate_bear", "snorkel_bear", "spa_bear", "turtle_bear", "vampire_bear", "whale_bear"]);
      return webpBears.has(snake)
        ? [`${rawAssets}/sfts/bears/${snake}.webp`, `${rawAssets}/sfts/bears/${snake}.png`]
        : [`${rawAssets}/sfts/bears/${snake}.png`, `${rawAssets}/sfts/bears/${snake}.webp`];
    }
    if (/ Plush$/.test(name)) return [`${rawAssets}/sfts/${snake}.webp`];
    return strict ? [] : [`${gameAssets}/crafting/${snake}.webp`, `${rawAssets}/sfts/${snake}.webp`];
  }
  function formatCraftDuration(ms) {
    const n = Number(ms || 0);
    if (n <= 0) return "Instant";
    const mins = Math.round(n / 60000);
    return mins >= 60 ? `${+(mins / 60).toFixed(1)}h` : `${Math.max(1, mins)}m`;
  }
  function syncCraftingOptions(game, force = false) {
    if (!game) return;
    syncCraftingOptions._lastGame = game;
    if (!force && craftingOptionsSig !== null &&
      syncCraftingOptions._lastInv === game.inventory &&
      syncCraftingOptions._lastWardrobe === game.wardrobe &&
      syncCraftingOptions._lastCollectibles === game.collectibles &&
      syncCraftingOptions._lastHomeCollectibles === game.home?.collectibles &&
      syncCraftingOptions._lastRecipes === game.craftingBox?.recipes) return;
    if (!force && ((typeof document !== "undefined" && document.hidden) ||
      (typeof isMinimized !== "undefined" && isMinimized) || uiEl("crafting-settings")?.hidden)) return;
    syncCraftingOptions._lastInv = game.inventory;
    syncCraftingOptions._lastWardrobe = game.wardrobe;
    syncCraftingOptions._lastCollectibles = game.collectibles;
    syncCraftingOptions._lastHomeCollectibles = game.home?.collectibles;
    syncCraftingOptions._lastRecipes = game.craftingBox?.recipes;
    const recipesObj = game.craftingBox?.recipes || {};
    const list = Object.values(recipesObj)
      .filter(r => r?.name && Array.isArray(r.ingredients) && r.ingredients.some(Boolean))
      .sort((a, b) => (Number(a.time || 0) === 0 ? 0 : 1) - (Number(b.time || 0) === 0 ? 0 : 1) || a.name.localeCompare(b.name));
    const sig = list.map(r => `${r.name}:${craftingMaxBatches(game, r)}`).join("|");
    if (sig === craftingOptionsSig) return;
    craftingOptionsSig = sig;
    for (let rank = 1; rank <= 4; rank++) {
      const select = uiEl(`crafting-recipe-${rank}`);
      if (!select) continue;
      const old = select.value;
      const opts = [new Option(`Món ${rank}`, "none"), ...list.map(r =>
        new Option(`${r.name} (${formatCraftDuration(r.time)}) · ×${craftingMaxBatches(game, r)}`, r.name))];
      if (old && old !== "none" && !list.some(r => r.name === old)) opts.push(new Option(`${old} (chưa mở khóa)`, old));
      select.replaceChildren(...opts);
      select.value = old && [...select.options].some(o => o.value === old) ? old : "none";
      if (typeof priorityRenderers !== "undefined") priorityRenderers.get(select)?.();
    }
  }
  function craftingRecipeNeeds(recipe) {
    if (!Array.isArray(recipe?.ingredients) || !recipe.ingredients.some(Boolean)) return null;
    const map = new Map();
    for (const slot of recipe.ingredients.slice(0, 9)) {
      if (!slot) continue;
      const kind = slot.collectible ? "collectible" : slot.wearable ? "wearable" : null;
      const name = slot.collectible || slot.wearable;
      if (!kind || !name) return null;
      const key = `${kind}:${name}`;
      const entry = map.get(key) || { kind, name, need: 0 };
      entry.need++;
      map.set(key, entry);
    }
    return map.size ? [...map.values()] : null;
  }
  function craftingResolveSlot(game, targetName, queue, cap, visiting = new Set()) {
    const recipes = game.craftingBox?.recipes || {};
    const recipe = recipes[targetName];
    if (!recipe) return { blocked: "chưa mở khóa công thức" };
    if (visiting.has(targetName)) return { blocked: "lỗi vòng lặp công thức" };
    const needs = craftingRecipeNeeds(recipe);
    if (!needs?.length) return { blocked: "công thức không hợp lệ" };
    const missingBase = [];
    const subNeeds = [];
    for (const item of needs) {
      const free = item.kind === "wearable"
        ? craftingWearableFree(game, item.name)
        : craftingCollectibleFree(game, item.name);
      if (free >= item.need) continue;
      if (recipes[item.name] && !visiting.has(item.name)) {
        subNeeds.push({ ...item, free });
      } else {
        missingBase.push(`${item.name} (${free}/${item.need})`);
      }
    }
    // Never waste resources crafting sub-ingredients if a non-craftable base ingredient is missing.
    if (missingBase.length) return { blocked: `thiếu ${missingBase.join(", ")}` };
    let waitingSub = "", subBlocked = "";
    const nextVisiting = new Set(visiting).add(targetName);
    for (const item of subNeeds) {
      const inQueue = queue.filter(q => q?.name === item.name).length;
      if (item.free + inQueue >= item.need) {
        if (!waitingSub) waitingSub = `đang chờ ${item.name} trong hàng chờ`;
        continue;
      }
      const sub = craftingResolveSlot(game, item.name, queue, cap, nextVisiting);
      if (sub.start) return { start: sub.start, isSub: true };
      if (!subBlocked) subBlocked = `${item.name}: ${sub.blocked}`;
    }
    if (subBlocked) return { blocked: subBlocked };
    if (waitingSub) return { blocked: waitingSub };
    const isInstant = Number(recipe.time || 0) === 0;
    if (!isInstant && queue.length >= cap) return { blocked: `hàng chờ đầy (${queue.length}/${cap} slot)` };
    return { start: { recipeName: recipe.name, recipe, isInstant }, isSub: false };
  }
  function craftingWork(game, now = Date.now()) {
    craftingWork._lastBlocked = "";
    const placed = (game.buildings?.["Crafting Box"] || []).some(b => b?.coordinates !== undefined && Number(b.readyAt || 0) <= now);
    if (!placed || isCraftingBoxDisabled(game, now)) return null;
    const queue = game.craftingBox?.queue || [];
    const readyAts = craftingQueueReadyAts(queue, game);
    const collectOn = typeof ui === "undefined" || uiEl("auto-crafting-collect")?.checked !== false;
    if (collectOn && readyAts.some(t => Number.isFinite(t) && t <= now)) {
      const readyIds = queue.filter((_, i) => readyAts[i] <= now).map(q => q.id);
      return { action: "collect", readyIds, beforeQueueLen: queue.length };
    }
    const queueOn = typeof ui === "undefined" || uiEl("auto-crafting-queue")?.checked !== false;
    if (!queueOn) return null;
    const cap = cookingCapacity(game, now);
    for (let rank = 1; rank <= 4; rank++) {
      const name = uiEl(`crafting-recipe-${rank}`)?.value;
      const qty = Number(uiEl(`crafting-amount-${rank}`)?.value || 0);
      if (!name || name === "none" || !Number.isInteger(qty) || qty <= 0) continue;
      const res = craftingResolveSlot(game, name, queue, cap);
      if (res.start) {
        return {
          action: "start", rank, recipeName: res.start.recipeName, recipe: res.start.recipe,
          isInstant: res.start.isInstant, isSub: Boolean(res.isSub), targetName: name,
        };
      }
      if (!craftingWork._lastBlocked && res.blocked) {
        craftingWork._lastBlocked = `Ô ${rank} (${name}): ${res.blocked}`;
      }
    }
    return null;
  }
  function tickCraftingBox(startGame = null, sharedNodes = null) {
    const label = uiEl("crafting-status");
    if (!craftingTask && (!startGame || !enabled.crafting || Date.now() < nextCraftingCheck ||
      activeKind || pending || preparedTarget || itemSelection || saving || power || woodRow)) return false;
    const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
    const service = context?.gameService;
    const snapshot = service?.getSnapshot?.() ?? service?.state;
    const c = snapshot?.context, game = c?.state;
    if (!c || !game) return !!craftingTask;
    syncCraftingOptions(game);
    const now = Date.now();
    const queue = game.craftingBox?.queue || [];
    const readyAts = craftingQueueReadyAts(queue, game);
    const cap = cookingCapacity(game, now);
    const nextReadyAt = readyAts.filter(t => Number.isFinite(t) && t > now).sort((a, b) => a - b)[0];
    const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
    const dispatch = bridge?.dispatch ? (evt => bridge.dispatch(evt)) : (service?.send ? (evt => service.send(evt)) : null);

    const sendNext = work => {
      if (typeof dispatch !== "function") return false;
      if (work.action === "collect") {
        craftingTask = { action: "collect", readyIds: work.readyIds, beforeQueueLen: work.beforeQueueLen,
          at: Date.now(), farmId: c.farmId, url: location.href };
        if (label) label.textContent = `Đang thu ${work.readyIds.length} món đã chế tạo xong...`;
        dispatch({ type: "crafting.collected" });
      } else {
        const queueItemId = randomCropId();
        craftingTask = {
          action: "start", rank: work.rank, recipeName: work.recipeName, recipe: work.recipe,
          isInstant: work.isInstant, isSub: Boolean(work.isSub), targetName: work.targetName || work.recipeName,
          queueItemId, beforeOutput: craftingOutputCount(game, work.recipe),
          at: Date.now(), farmId: c.farmId, url: location.href,
        };
        if (label) {
          label.textContent = work.isSub
            ? `Đang chế tạo ${work.recipeName} (trung gian cho ${work.targetName}, Ô ${work.rank})...`
            : `Đang chế tạo ${work.recipeName} (Ô ${work.rank})...`;
        }
        dispatch({ type: "crafting.started", ingredients: padCraftingIngredients(work.recipe), queueItemId });
      }
      if (typeof _snapTick === "number") _snapTick = -1;
      return true;
    };

    if (craftingTask) {
      const task = craftingTask;
      if (Date.now() - task.at > 15000) {
        craftingTask = null;
        if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
          log(`Crafting Box: quá thời gian xác nhận (${task.action}); tự phục hồi sau 60s.`, "warn");
          nextCraftingCheck = Date.now() + 60000;
          return false;
        }
        stop(`Crafting Box: chưa xác nhận bước ${task.action}; đã dừng để tránh chế tạo lặp.`);
        return true;
      }
      if (c.visitorId !== undefined || c.farmId !== task.farmId || location.href !== task.url) {
        craftingTask = null;
        stop("Crafting Box: farm đã thay đổi; dừng thao tác.");
        return true;
      }
      const confirmed = task.action === "collect"
        ? queue.length < task.beforeQueueLen || !task.readyIds.some(id => queue.some(q => q.id === id))
        : task.isInstant
          ? craftingOutputCount(game, task.recipe) > task.beforeOutput
          : queue.some(q => q.id === task.queueItemId) || craftingOutputCount(game, task.recipe) > task.beforeOutput;
      if (!confirmed) return true;
      if (task.action === "start") {
        if (!task.isSub) {
          const sel = uiEl(`crafting-recipe-${task.rank}`);
          const amt = uiEl(`crafting-amount-${task.rank}`);
          const cur = Number(amt?.value || 0);
          if (sel?.value === task.recipeName && amt && Number.isFinite(cur) && cur > 0) {
            amt.value = String(Math.max(0, cur - 1));
            saveSettings();
          }
          log(`Crafting Box: đã chế tạo ${task.recipeName} (Ô ${task.rank}).`, "success");
        } else {
          log(`Crafting Box: đã chế tạo nguyên liệu trung gian ${task.recipeName} cho ${task.targetName} (Ô ${task.rank}).`, "success");
        }
      } else {
        log(`Crafting Box: đã thu ${task.readyIds.length} thành phẩm.`, "success");
      }
      craftingTask = null;
      syncCraftingOptions(game, true);
      if (enabled.crafting && c.visitorId === undefined && snapshot.matches?.("playing") && !danger()) {
        const more = craftingWork(game, Date.now());
        if (more && sendNext(more)) return true;
      }
      if (c.actions?.length && !saving) saving = { started: Date.now(), clicked: false };
      const freshReady = craftingQueueReadyAts(game.craftingBox?.queue || [], game).filter(t => Number.isFinite(t) && t > Date.now()).sort((a, b) => a - b)[0];
      nextCraftingCheck = freshReady ? Math.min(freshReady + 500, Date.now() + 20000) : Date.now() + 5000;
      if (label) {
        const qLen = (game.craftingBox?.queue || []).length;
        const blocked = craftingWork._lastBlocked;
        label.textContent = freshReady
          ? `${blocked ? `${blocked} · ` : ""}Hàng chờ: ${qLen}/${cap} slot · mốc chín tiếp: ${new Date(freshReady).toLocaleTimeString("vi-VN")}.`
          : blocked ? `${blocked}.` : `Đã hoàn tất đợt chế tạo · Hàng chờ: ${qLen}/${cap} slot.`;
      }
      return true;
    }

    if (c.visitorId !== undefined || !snapshot.matches?.("playing") || danger()) return false;
    const placed = (game.buildings?.["Crafting Box"] || []).some(b => b?.coordinates !== undefined && Number(b.readyAt || 0) <= now);
    if (!placed) {
      if (label) label.textContent = "Chưa có Crafting Box đã đặt trên đảo.";
      nextCraftingCheck = now + 15000;
      return false;
    }
    if (isCraftingBoxDisabled(game, now)) {
      if (label) label.textContent = "Crafting Box đang bị khóa bởi bão Tornado.";
      nextCraftingCheck = now + 15000;
      return false;
    }
    const work = craftingWork(game, now);
    if (!work) {
      if (label) {
        const reason = craftingWork._lastBlocked;
        label.textContent = reason && nextReadyAt
          ? `${reason} · Hàng chờ: ${queue.length}/${cap} slot · mốc chín: ${new Date(nextReadyAt).toLocaleTimeString("vi-VN")}.`
          : reason
            ? `${reason}.`
            : nextReadyAt
              ? `Hàng chờ: ${queue.length}/${cap} slot · mốc chín: ${new Date(nextReadyAt).toLocaleTimeString("vi-VN")}.`
              : "Chọn công thức & nhập số lượng ở Ô 1 → 4.";
      }
      nextCraftingCheck = nextReadyAt ? Math.min(nextReadyAt + 500, now + 20000) : now + 5000;
      return false;
    }
    return sendNext(work);
  }

  const LOVE_ISLAND_VISIT_LIMIT_MS = 300000;
  const LOVE_ISLAND_RETRY_COOLDOWN_MS = 300000;
  const LOVE_ISLAND_NAVIGATE_TIMEOUT_MS = 10000;
  const LOVE_ISLAND_SCENE_WAIT_MS = 20000;
  const LOVE_ISLAND_SERVER_SWITCH_TIMEOUT_MS = 15000;
  const LOVE_ISLAND_SERVER_CHECK_INTERVAL_MS = 5000;
  const LOVE_ISLAND_RETURN_TIMEOUT_MS = 15000;
  const LOVE_ISLAND_SERVER_MAX_PLAYERS = 125;
  const LOVE_ISLAND_BOULDER_SPOT = { x: 620, y: 362 };
  const LOVE_ISLAND_BOULDER_STAND = { x: 620, y: 392 };
  const LOVE_ISLAND_BOULDER_REACH = 50;
  const LOVE_ISLAND_BOULDER_HIT_INTERVAL_MS = 300;
  const LOVE_ISLAND_KRAKEN_SPOT = { x: 306, y: 566 };
  const LOVE_ISLAND_KRAKEN_ZONE_HALF_DEG = 18;
  const LOVE_ISLAND_TILE_PX = 16;
  const LOVE_ISLAND_MAP_WIDTH = 80;
  const LOVE_ISLAND_MAP_HEIGHT = 60;
  const LOVE_ISLAND_STUCK_MS = 1200;
  const LOVE_ISLAND_UNSTUCK_MS = 450;
  const LOVE_ISLAND_WALKABLE_B64 =
    "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
    "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
    "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwDwAAAAAAAAAA8A8AAAAAAAAAAPAPAAAAAAAAAADwDw" +
    "AAAAAAAAAA/A8AAAAAAAAAAP4PAAAAAAAAAAD+AAAAAAAAAAAA/gAAAAAAAAAAAA4EAAAAAADA" +
    "PwAEAAAAAAAAwD8AAAAAAAAAAOA/APADAAAAAADgDwDwAwAAAAAA4E8A8CcAAAAAAPDPAPwPAB" +
    "AAAAD4zwEfHxIAAAAA+A+BHz8BAAAAAMwPgfkjAAgAAAAMAOD58wQIAAAAPAAw/58HCAAAADwA" +
    "Jv+f/w8AAAA8AOb///8PAAAAPOD/////DwAAADzg/////wMAAAA8AD7/5/8jAAAAPMAv/2cAAA" +
    "AAADyA4f8PAA8AAAA8EMD/A/8PAAAA+HCA8wP+AAAAABAAEPIAAAAAAAAAgAH8AQAAAAAAwP/g" +
    "+AMAAAAAAIA/gOELAAAAAAAAAAD5AQAAAAAAAAAA+P8AAAAAAAAAAPjBAAAAAAAAAAAAAAAAAA" +
    "AAAAAAAAAAAAAAAAAAAPjjAQAAAAAAAADgAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
    "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  const LOVE_ISLAND_WALKABLE_BYTES = (() => {
    try {
      if (typeof atob === "function") {
        const bin = atob(LOVE_ISLAND_WALKABLE_B64);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
      }
      if (typeof Buffer !== "undefined") {
        return new Uint8Array(Buffer.from(LOVE_ISLAND_WALKABLE_B64, "base64"));
      }
    } catch {}
    return new Uint8Array(0);
  })();
  const LOVE_ISLAND_PUSH_PUSHERS_NEEDED = 5;
  const LOVE_ISLAND_PUSH_TARGETS = [
    { x: 37, y: 34 },
    { x: 38, y: 34 },
    { x: 37, y: 35 },
    { x: 38, y: 35 },
  ];
  const LOVE_ISLAND_PUSH_DELTAS = {
    north: { x: 0, y: -1 },
    east: { x: 1, y: 0 },
    south: { x: 0, y: 1 },
    west: { x: -1, y: 0 },
  };
  const LOVE_ISLAND_PUSH_DIRECTIONS = ["north", "east", "south", "west"];
  const LOVE_ISLAND_BUTTONS_MIN_PLAYERS = 15;
  const LOVE_ISLAND_BUTTONS_HALF_SIZE = 10;
  const LOVE_ISLAND_BUTTONS_STAND_PAD = 7;
  const LOVE_ISLAND_BOULDER_COMBO_REACH = 46;
  const LOVE_ISLAND_BUTTONS_OPPORTUNISTIC_ENTER = 20;
  const LOVE_ISLAND_BUTTONS_OPPORTUNISTIC_EXIT = 17;
  const LOVE_ISLAND_BOX_NAMES = ["Bronze Love Box", "Bronze Food Box"];
  const LOVE_ISLAND_BOX_THROTTLE_MS = 2000;
  const LOVE_ISLAND_BOX_RESAVE_MS = 8000;
  const LOVE_ISLAND_DAILY_GAMES = {
    0: "love_kraken",
    1: "love_boulder",
    2: "love_kraken",
    3: "love_boulder",
    4: "love_boulder",
    5: "love_kraken",
    6: "love_boulder",
  };
  const LOVE_ISLAND_CENTRE_PUZZLE_ROTATION = ["love_push", "love_buttons"];
  const LOVE_ISLAND_GAME_LABELS = {
    love_boulder: "Love Boulder",
    love_kraken: "Love Kraken",
    love_push: "Lover's Push",
    love_buttons: "Love Buttons",
  };

  let loveIslandTask = null;
  let loveIslandNextCheck = 0;
  let loveIslandBoxActionAt = 0;
  let _lastLoveIslandScene = null;

  function loveIslandUtcDayKey(ms = Date.now()) {
    return new Date(ms).toISOString().slice(0, 10);
  }

  function getActiveLoveIslandSchedule(game, now = Date.now()) {
    const schedule = game?.floatingIsland?.schedule;
    if (!Array.isArray(schedule) || !schedule.length) return null;
    for (const slot of schedule) {
      if (!slot || typeof slot !== "object") continue;
      const startAt = Number(slot.startAt);
      const endAt = Number(slot.endAt);
      if (Number.isFinite(startAt) && Number.isFinite(endAt) && now >= startAt && now <= endAt) {
        return { startAt, endAt };
      }
    }
    return null;
  }

  function loveIslandDailyCrowdGame(now = Date.now()) {
    const day = new Date(now).getUTCDay();
    return LOVE_ISLAND_DAILY_GAMES[day] || "love_boulder";
  }

  function loveIslandDailyCentrePuzzle(now = Date.now()) {
    const dayIndex = Math.floor(now / 86400000);
    const idx = ((dayIndex % LOVE_ISLAND_CENTRE_PUZZLE_ROTATION.length) + LOVE_ISLAND_CENTRE_PUZZLE_ROTATION.length) %
      LOVE_ISLAND_CENTRE_PUZZLE_ROTATION.length;
    return LOVE_ISLAND_CENTRE_PUZZLE_ROTATION[idx];
  }

  function getLoveIslandClaimsToday(game, now = Date.now()) {
    const claims = game?.floatingIsland?.prizeClaims;
    if (!Array.isArray(claims) || !claims.length) return [];
    const today = loveIslandUtcDayKey(now);
    return claims.filter(claim =>
      claim && Number.isFinite(Number(claim.claimedAt)) && loveIslandUtcDayKey(Number(claim.claimedAt)) === today
    );
  }

  function loveIslandPendingGames(game, now = Date.now()) {
    const claimed = new Set(
      getLoveIslandClaimsToday(game, now).map(c => c?.game).filter(Boolean)
    );
    const ordered = [loveIslandDailyCrowdGame(now), loveIslandDailyCentrePuzzle(now)];
    return ordered.filter(g => !claimed.has(g));
  }

  function shouldSwitchLoveIslandServer(gameName, playerCount, stalledMs = 0, needButtonsCrowd = false) {
    const count = Number.isFinite(Number(playerCount)) ? Math.max(0, Math.floor(Number(playerCount))) : 0;
    const stalled = Number.isFinite(Number(stalledMs)) ? Math.max(0, Number(stalledMs)) : 0;
    if (needButtonsCrowd && count < LOVE_ISLAND_BUTTONS_MIN_PLAYERS) return true;
    if (gameName === "love_push") return count < LOVE_ISLAND_PUSH_PUSHERS_NEEDED;
    if (gameName === "love_buttons") return count < LOVE_ISLAND_BUTTONS_MIN_PLAYERS;
    if (gameName === "love_boulder" || gameName === "love_kraken") {
      return count < 2 || (count < 3 && stalled >= 15000);
    }
    return false;
  }

  function pickBestLoveIslandServer(
    servers,
    currentServerId,
    currentPopulation = 0,
    triedServers = null,
    maxPlayers = LOVE_ISLAND_SERVER_MAX_PLAYERS
  ) {
    if (!Array.isArray(servers) || !servers.length) return null;
    const curPop = Number.isFinite(Number(currentPopulation)) ? Number(currentPopulation) : 0;
    const candidates = [];
    for (let i = 0; i < servers.length; i++) {
      const s = servers[i];
      if (!s || typeof s.id !== "string" || !s.id) continue;
      if (s.id === currentServerId) continue;
      if (triedServers instanceof Set && triedServers.has(s.id)) continue;
      const pop = Number(s.population ?? 0);
      if (!Number.isFinite(pop) || pop >= maxPlayers || pop <= curPop) continue;
      candidates.push({ server: s, pop, index: i });
    }
    if (!candidates.length) return null;
    candidates.sort((a, b) => (b.pop - a.pop) || (a.index - b.index));
    return candidates[0].server;
  }

  function computeLoveIslandWalkKeys(fromPos, targetPos, arrivalPx = 8) {
    if (!fromPos || !targetPos) {
      return { left: false, right: false, up: false, down: false, arrived: true };
    }
    const dx = Number(targetPos.x) - Number(fromPos.x);
    const dy = Number(targetPos.y) - Number(fromPos.y);
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) <= arrivalPx) {
      return { left: false, right: false, up: false, down: false, arrived: true };
    }
    const dead = Math.max(4, arrivalPx * 0.5);
    return {
      left: dx < -dead,
      right: dx > dead,
      up: dy < -dead,
      down: dy > dead,
      arrived: false,
    };
  }

  function isLoveIslandTileWalkable(tx, ty, blockedTiles = null) {
    if (tx < 0 || ty < 0 || tx >= LOVE_ISLAND_MAP_WIDTH || ty >= LOVE_ISLAND_MAP_HEIGHT) return false;
    if (!LOVE_ISLAND_WALKABLE_BYTES.length) return !(blockedTiles instanceof Set && blockedTiles.has(`${tx},${ty}`));
    const idx = ty * LOVE_ISLAND_MAP_WIDTH + tx;
    const ok = Boolean((LOVE_ISLAND_WALKABLE_BYTES[idx >> 3] >> (idx & 7)) & 1);
    if (!ok) return false;
    return !(blockedTiles instanceof Set && blockedTiles.has(`${tx},${ty}`));
  }

  function isLoveIslandLineClear(fromPos, toPos, blockedTiles = null, padPx = 6) {
    if (!fromPos || !toPos) return true;
    const ax = Number(fromPos.x), ay = Number(fromPos.y);
    const bx = Number(toPos.x), by = Number(toPos.y);
    const dist = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(dist / 4));
    const offsets = padPx > 0 ? [[0, 0], [padPx, 0], [-padPx, 0], [0, padPx], [0, -padPx]] : [[0, 0]];
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      for (const [ox, oy] of offsets) {
        const tx = Math.floor((x + ox) / LOVE_ISLAND_TILE_PX);
        const ty = Math.floor((y + oy) / LOVE_ISLAND_TILE_PX);
        if (!isLoveIslandTileWalkable(tx, ty, blockedTiles)) return false;
      }
    }
    return true;
  }

  function findLoveIslandNextWaypoint(fromPos, targetPos, blockedTiles = null) {
    if (!fromPos || !targetPos) return targetPos;
    if (isLoveIslandLineClear(fromPos, targetPos, blockedTiles)) return targetPos;
    const tileCenter = (tx, ty) => ({
      x: tx * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2,
      y: ty * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2,
    });
    const snapWalkable = (px, py) => {
      const tx0 = Math.floor(Number(px) / LOVE_ISLAND_TILE_PX);
      const ty0 = Math.floor(Number(py) / LOVE_ISLAND_TILE_PX);
      if (isLoveIslandTileWalkable(tx0, ty0, blockedTiles)) return [tx0, ty0, false];
      let best = null, bestD = Infinity;
      for (let r = 1; r <= 4; r++) {
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const tx = tx0 + dx, ty = ty0 + dy;
            if (!isLoveIslandTileWalkable(tx, ty, blockedTiles)) continue;
            const d = dx * dx + dy * dy;
            if (d < bestD) { bestD = d; best = [tx, ty, true]; }
          }
        }
        if (best) return best;
      }
      return null;
    };
    const start = snapWalkable(fromPos.x, fromPos.y);
    const goal = snapWalkable(targetPos.x, targetPos.y);
    if (!start || !goal) return targetPos;
    if (start[2]) return tileCenter(start[0], start[1]);
    if (start[0] === goal[0] && start[1] === goal[1]) return targetPos;

    const W = LOVE_ISLAND_MAP_WIDTH;
    const key = (x, y) => y * W + x;
    const q = [[start[0], start[1]]];
    const prev = new Map();
    prev.set(key(start[0], start[1]), -1);
    let head = 0, found = false;
    const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    while (head < q.length) {
      const [cx, cy] = q[head++];
      if (cx === goal[0] && cy === goal[1]) { found = true; break; }
      for (const [dx, dy] of dirs) {
        const nx = cx + dx, ny = cy + dy;
        if (!isLoveIslandTileWalkable(nx, ny, blockedTiles)) continue;
        const k = key(nx, ny);
        if (prev.has(k)) continue;
        prev.set(k, key(cx, cy));
        q.push([nx, ny]);
      }
    }
    if (!found) return targetPos;
    const path = [];
    let cur = key(goal[0], goal[1]);
    while (cur !== -1) {
      path.push([cur % W, Math.floor(cur / W)]);
      cur = prev.get(cur);
    }
    path.reverse();
    if (path.length < 2) return targetPos;
    for (let i = path.length - 1; i >= 1; i--) {
      const c = tileCenter(path[i][0], path[i][1]);
      if (isLoveIslandLineClear(fromPos, c, blockedTiles)) return c;
    }
    return tileCenter(path[1][0], path[1][1]);
  }

  function computeLoveIslandPathWalkKeys(fromPos, targetPos, arrivalPx = 8, blockedTiles = null) {
    if (!fromPos || !targetPos) {
      return { left: false, right: false, up: false, down: false, arrived: true, waypoint: targetPos };
    }
    const dist = Math.hypot(Number(targetPos.x) - Number(fromPos.x), Number(targetPos.y) - Number(fromPos.y));
    if (!Number.isFinite(dist) || dist <= arrivalPx) {
      return { left: false, right: false, up: false, down: false, arrived: true, waypoint: targetPos };
    }
    const waypoint = findLoveIslandNextWaypoint(fromPos, targetPos, blockedTiles);
    let keys = computeLoveIslandWalkKeys(fromPos, waypoint, Math.min(arrivalPx, 6));
    if (keys.arrived) {
      keys = computeLoveIslandWalkKeys(fromPos, targetPos, arrivalPx);
    }
    return {
      left: keys.left,
      right: keys.right,
      up: keys.up,
      down: keys.down,
      arrived: false,
      waypoint,
    };
  }

  function computeLoveIslandUnstuckKeys(fromPos, blockedTiles = null, attempt = 0) {
    const dirs = [
      { left: false, right: true, up: false, down: true },
      { left: true, right: false, up: false, down: true },
      { left: false, right: true, up: true, down: false },
      { left: true, right: false, up: true, down: false },
    ];
    if (fromPos && Number.isFinite(Number(fromPos.x)) && Number.isFinite(Number(fromPos.y))) {
      const tx0 = Math.floor(Number(fromPos.x) / LOVE_ISLAND_TILE_PX);
      const ty0 = Math.floor(Number(fromPos.y) / LOVE_ISLAND_TILE_PX);
      let best = null, bestScore = -1;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const tx = tx0 + dx, ty = ty0 + dy;
        if (!isLoveIslandTileWalkable(tx, ty, blockedTiles)) continue;
        let score = 0;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (isLoveIslandTileWalkable(tx + ox, ty + oy, blockedTiles)) score++;
        }
        if (score > bestScore) {
          bestScore = score;
          best = { left: dx < 0, right: dx > 0, up: dy < 0, down: dy > 0 };
        }
      }
      if (best && attempt % 2 === 0) return best;
    }
    return dirs[((attempt % dirs.length) + dirs.length) % dirs.length];
  }

  function isLoveKrakenRingOnTarget(ring, toleranceDeg = LOVE_ISLAND_KRAKEN_ZONE_HALF_DEG) {
    if (!ring || !Number.isFinite(Number(ring.angle)) || !Number.isFinite(Number(ring.zoneAngle))) return false;
    const gap = Math.abs(Number(ring.angle) - Number(ring.zoneAngle)) % 360;
    const diff = Math.min(gap, 360 - gap);
    return diff <= toleranceDeg;
  }

  function lovePushDirectionKeys(direction) {
    return {
      left: direction === "west",
      right: direction === "east",
      up: direction === "north",
      down: direction === "south",
    };
  }

  function pickLovePushTarget(round, playerPos) {
    const boulders = Array.isArray(round?.boulders) ? round.boulders : [];
    const sunk = Array.isArray(round?.sunk) ? round.sunk : [];
    const pushes = Array.isArray(round?.pushes) ? round.pushes : [];
    if (!boulders.length) return null;

    const px = Number(playerPos?.x ?? 0);
    const py = Number(playerPos?.y ?? 0);
    let bestCrowd = null;

    for (let i = 0; i < boulders.length; i++) {
      if (sunk[i]) continue;
      const tile = boulders[i];
      if (!tile || !Number.isFinite(Number(tile.x)) || !Number.isFinite(Number(tile.y))) continue;
      const entry = pushes[i];
      if (!entry) continue;
      for (let d = 0; d < LOVE_ISLAND_PUSH_DIRECTIONS.length; d++) {
        const dir = LOVE_ISLAND_PUSH_DIRECTIONS[d];
        const count = Array.isArray(entry) ? Number(entry[d] ?? 0) : Number(entry[dir] ?? 0);
        if (count <= 0) continue;
        const cx = tile.x * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2;
        const cy = tile.y * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2;
        const dist = Math.hypot(cx - px, cy - py);
        if (!bestCrowd || count > bestCrowd.count || (count === bestCrowd.count && dist < bestCrowd.dist)) {
          bestCrowd = { boulder: i, tile, direction: dir, count, dist };
        }
      }
    }

    let chosen = bestCrowd;
    if (!chosen) {
      const occupiedTargets = new Set();
      for (let i = 0; i < boulders.length; i++) {
        if (sunk[i] && boulders[i]) occupiedTargets.add(`${boulders[i].x},${boulders[i].y}`);
      }
      const freeTargets = LOVE_ISLAND_PUSH_TARGETS.filter(t => !occupiedTargets.has(`${t.x},${t.y}`));
      const targets = freeTargets.length ? freeTargets : LOVE_ISLAND_PUSH_TARGETS;

      for (let i = 0; i < boulders.length; i++) {
        if (sunk[i]) continue;
        const tile = boulders[i];
        if (!tile || !Number.isFinite(Number(tile.x)) || !Number.isFinite(Number(tile.y))) continue;
        const cx = tile.x * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2;
        const cy = tile.y * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2;
        const dist = Math.hypot(cx - px, cy - py);
        let bestTarget = targets[0];
        let bestTargetDist = Infinity;
        for (const t of targets) {
          const td = Math.abs(t.x - tile.x) + Math.abs(t.y - tile.y);
          if (td < bestTargetDist) { bestTargetDist = td; bestTarget = t; }
        }
        const dx = bestTarget.x - tile.x;
        const dy = bestTarget.y - tile.y;
        const direction = Math.abs(dx) >= Math.abs(dy)
          ? (dx >= 0 ? "east" : "west")
          : (dy >= 0 ? "south" : "north");
        if (!chosen || dist < chosen.dist) {
          chosen = { boulder: i, tile, direction, count: 0, dist };
        }
      }
    }

    if (!chosen) return null;
    const delta = LOVE_ISLAND_PUSH_DELTAS[chosen.direction];
    const cx = chosen.tile.x * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2;
    const cy = chosen.tile.y * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2;
    return {
      boulder: chosen.boulder,
      direction: chosen.direction,
      approachPos: {
        x: cx - delta.x * LOVE_ISLAND_TILE_PX,
        y: cy - delta.y * LOVE_ISLAND_TILE_PX,
      },
      pushKeys: lovePushDirectionKeys(chosen.direction),
    };
  }

  function pickLoveButtonTarget(round, playerPos, myFarmId = null) {
    const buttons = Array.isArray(round?.buttons) ? round.buttons : [];
    if (!buttons.length) return null;
    const standing = round?.standing && typeof round.standing === "object" ? round.standing : {};
    const me = myFarmId !== null && myFarmId !== undefined ? String(myFarmId) : null;
    const occupiedByOther = new Set();
    for (const [id, btnIdx] of Object.entries(standing)) {
      if (me !== null && String(id) === me) continue;
      if (Number.isInteger(btnIdx) && btnIdx >= 0) occupiedByOther.add(btnIdx);
    }

    const px = Number(playerPos?.x ?? 0);
    const py = Number(playerPos?.y ?? 0);
    let bestFree = null;
    let bestAny = null;

    for (let i = 0; i < buttons.length; i++) {
      const tile = buttons[i];
      if (!tile || !Number.isFinite(Number(tile.x)) || !Number.isFinite(Number(tile.y))) continue;
      const targetPos = {
        x: tile.x * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2,
        y: tile.y * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2,
      };
      const dist = Math.hypot(targetPos.x - px, targetPos.y - py);
      if (!bestAny || dist < bestAny.dist) bestAny = { index: i, targetPos, dist };
      if (!occupiedByOther.has(i) && (!bestFree || dist < bestFree.dist)) {
        bestFree = { index: i, targetPos, dist };
      }
    }

    const chosen = bestFree || bestAny;
    return chosen ? { index: chosen.index, targetPos: chosen.targetPos } : null;
  }

  function countLoveButtonsPressed(round, now = Date.now()) {
    const buttons = Array.isArray(round?.buttons) ? round.buttons : [];
    if (!buttons.length) return 0;
    const pressed = new Set();
    const standing = round?.standing;
    if (standing && typeof standing.forEach === "function") {
      standing.forEach(btnIdx => {
        const idx = Number(btnIdx);
        if (Number.isInteger(idx) && idx >= 0 && idx < buttons.length) pressed.add(idx);
      });
    } else if (standing && typeof standing === "object") {
      for (const btnIdx of Object.values(standing)) {
        const idx = Number(btnIdx);
        if (Number.isInteger(idx) && idx >= 0 && idx < buttons.length) pressed.add(idx);
      }
    }
    const heldUntil = Array.isArray(round?.heldUntil) ? round.heldUntil : [];
    for (let i = 0; i < Math.min(buttons.length, heldUntil.length); i++) {
      if (Number(heldUntil[i] || 0) > now) pressed.add(i);
    }
    return pressed.size;
  }

  function pickLoveBoulderButtonTarget(buttonsRound, playerPos, myFarmId = null) {
    if (!buttonsRound || buttonsRound.solved) return null;
    const buttons = Array.isArray(buttonsRound.buttons) ? buttonsRound.buttons : [];
    if (!buttons.length) return null;
    const standing = buttonsRound.standing;
    const me = myFarmId !== null && myFarmId !== undefined ? String(myFarmId) : null;
    const occupiedByOther = new Set();
    let myStandingIdx = -1;
    const recordStanding = (id, btnIdx) => {
      const idx = Number(btnIdx);
      if (!Number.isInteger(idx) || idx < 0 || idx >= buttons.length) return;
      if (me !== null && String(id) === me) myStandingIdx = idx;
      else occupiedByOther.add(idx);
    };
    if (standing && typeof standing.forEach === "function") {
      standing.forEach((btnIdx, id) => recordStanding(id, btnIdx));
    } else if (standing && typeof standing === "object") {
      for (const [id, btnIdx] of Object.entries(standing)) recordStanding(id, btnIdx);
    }

    const px = Number(playerPos?.x ?? LOVE_ISLAND_BOULDER_STAND.x);
    const py = Number(playerPos?.y ?? LOVE_ISLAND_BOULDER_STAND.y);
    const inReach = [];
    for (let i = 0; i < buttons.length; i++) {
      const tile = buttons[i];
      if (!tile || !Number.isFinite(Number(tile.x)) || !Number.isFinite(Number(tile.y))) continue;
      const bx = tile.x * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2;
      const by = tile.y * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2;
      if (myStandingIdx < 0 && Math.abs(px - bx) <= LOVE_ISLAND_BUTTONS_HALF_SIZE && Math.abs(py - by) <= LOVE_ISLAND_BUTTONS_HALF_SIZE) {
        myStandingIdx = i;
      }
      let sx = bx, sy = by;
      const centerDist = Math.hypot(bx - LOVE_ISLAND_BOULDER_SPOT.x, by - LOVE_ISLAND_BOULDER_SPOT.y);
      if (centerDist > LOVE_ISLAND_BOULDER_COMBO_REACH || !isLoveIslandTileWalkable(tile.x, tile.y)) {
        sx = Math.max(bx - LOVE_ISLAND_BUTTONS_STAND_PAD, Math.min(bx + LOVE_ISLAND_BUTTONS_STAND_PAD, LOVE_ISLAND_BOULDER_SPOT.x));
        sy = Math.max(by - LOVE_ISLAND_BUTTONS_STAND_PAD, Math.min(by + LOVE_ISLAND_BUTTONS_STAND_PAD, LOVE_ISLAND_BOULDER_SPOT.y));
        if (Math.hypot(sx - LOVE_ISLAND_BOULDER_SPOT.x, sy - LOVE_ISLAND_BOULDER_SPOT.y) > LOVE_ISLAND_BOULDER_COMBO_REACH) continue;
        if (!isLoveIslandTileWalkable(Math.floor(sx / LOVE_ISLAND_TILE_PX), Math.floor(sy / LOVE_ISLAND_TILE_PX))) continue;
      }
      const distToPlayer = Math.hypot(sx - px, sy - py);
      inReach.push({ index: i, targetPos: { x: sx, y: sy }, unoccupied: !occupiedByOther.has(i), dist: distToPlayer });
    }
    if (!inReach.length) return null;

    const cur = myStandingIdx >= 0 ? inReach.find(b => b.index === myStandingIdx) : null;
    if (cur && cur.unoccupied) return { index: cur.index, targetPos: cur.targetPos, unoccupied: true };

    const free = inReach.filter(b => b.unoccupied).sort((a, b) => a.dist - b.dist);
    if (free.length) return { index: free[0].index, targetPos: free[0].targetPos, unoccupied: true };

    if (cur) return { index: cur.index, targetPos: cur.targetPos, unoccupied: false };

    inReach.sort((a, b) => a.dist - b.dist);
    return { index: inReach[0].index, targetPos: inReach[0].targetPos, unoccupied: false };
  }

  function nextLoveIslandBoxAction(game, now = Date.now(), lastActionAt = 0) {
    if (!game || typeof game !== "object") return null;
    const throttled = Number.isFinite(lastActionAt) && lastActionAt > 0 && now - lastActionAt < LOVE_ISLAND_BOX_THROTTLE_MS;
    const boxes = game.rewardBoxes || {};
    const inv = game.inventory || {};

    for (const name of LOVE_ISLAND_BOX_NAMES) {
      if (boxes[name]?.reward) {
        return throttled ? { type: "wait_throttle", name } : { type: "acknowledge", name };
      }
    }
    for (const name of LOVE_ISLAND_BOX_NAMES) {
      const spunAt = Number(boxes[name]?.spunAt ?? 0);
      if (spunAt > 0) {
        return {
          type: "wait_save",
          name,
          stale: !throttled && (now - spunAt >= LOVE_ISLAND_BOX_RESAVE_MS),
        };
      }
    }
    for (const name of LOVE_ISLAND_BOX_NAMES) {
      const qty = Number(inv[name] ?? 0);
      if (Number.isFinite(qty) && qty >= 1) {
        return throttled ? { type: "wait_throttle", name } : { type: "open", name };
      }
    }
    return null;
  }

  function findWorldMmoService(nodes) {
    const pick = f => (typeof f?.memoizedProps?.mmoService?.getSnapshot === "function" ? f.memoizedProps.mmoService : null);
    for (const f of nodes || []) {
      const m = pick(f);
      if (m) return m;
    }
    return typeof findBodyFiber === "function" ? findBodyFiber(pick) : null;
  }

  function findLoveIslandScene(nodes) {
    const pick = f => {
      for (let h = f?.memoizedState, steps = 0; h && typeof h === "object" && steps++ < 40; h = h.next) {
        const cur = h.memoizedState?.current;
        if (typeof cur?.scene?.getScene === "function") {
          const s = cur.scene.getScene("love_island");
          if (s && s.sys?.isActive?.() !== false) return s;
        }
      }
      return null;
    };
    for (const f of nodes || []) {
      const s = pick(f);
      if (s) return s;
    }
    return typeof findBodyFiber === "function" ? findBodyFiber(pick) : null;
  }

  // === UNVERIFIED: LoveIslandScene runtime properties (xác minh trên live production build) ===
  function resolveLoveIslandSceneApi(scene, service = null, now = Date.now()) {
    if (!scene || typeof scene !== "object") return null;
    const player = scene.currentPlayer || null;
    const bodyCenter = player?.body?.center
      ? { x: Number(player.body.center.x) || 0, y: Number(player.body.center.y) || 0 }
      : player
        ? { x: Number(player.x) || 0, y: Number(player.y) || 0 }
        : null;
    const cursorKeys = scene.cursorKeys || null;
    const mmoServer = scene.mmoServer || null;
    const statePlayersSize = Number(mmoServer?.state?.players?.size ?? 0);
    const entityCount = scene.playerEntities && typeof scene.playerEntities === "object"
      ? Object.keys(scene.playerEntities).length + (player ? 1 : 0)
      : (player ? 1 : 0);
    const playerCount = statePlayersSize > 0 ? statePlayersSize : entityCount;

    const remoteBoulder = mmoServer?.state?.loveBoulder || null;
    const boulderRound = typeof scene.getBoulderRound === "function"
      ? scene.getBoulderRound(now)
      : remoteBoulder && Number(remoteBoulder.hits ?? 0) > 0
        ? {
          roundId: Number(remoteBoulder.roundId ?? 0),
          hits: Number(remoteBoulder.hits ?? 0),
          hitsRemaining: Number(remoteBoulder.hitsRemaining ?? 0),
          broken: Number(remoteBoulder.brokenAt ?? 0) > 0,
          brokenAt: Number(remoteBoulder.brokenAt ?? 0),
          respawnAt: Number(remoteBoulder.respawnAt ?? 0),
        }
        : null;

    const remoteKraken = mmoServer?.state?.loveKraken || null;
    const krakenRound = typeof scene.getKrakenRound === "function"
      ? scene.getKrakenRound(now)
      : remoteKraken && Number(remoteKraken.health ?? 0) > 0
        ? {
          roundId: Number(remoteKraken.roundId ?? 0),
          health: Number(remoteKraken.health ?? 0),
          progress: Number(remoteKraken.progress ?? 0),
          caught: Number(remoteKraken.caughtAt ?? 0) > 0,
          caughtAt: Number(remoteKraken.caughtAt ?? 0),
          respawnAt: Number(remoteKraken.respawnAt ?? 0),
        }
        : null;

    const remotePush = mmoServer?.state?.lovePush || null;
    const pushRound = typeof scene.getPushRound === "function"
      ? scene.getPushRound(now)
      : remotePush
        ? {
          roundId: Number(remotePush.roundId ?? 0),
          boulders: Array.isArray(remotePush.boulders) ? remotePush.boulders : [],
          sunk: Array.isArray(remotePush.sunk) ? remotePush.sunk : [],
          pushes: Array.isArray(remotePush.pushes) ? remotePush.pushes : [],
          solved: Boolean(remotePush.solved),
        }
        : null;

    const remoteButtons = mmoServer?.state?.loveButtons || null;
    const buttonsRound = typeof scene.getButtonsRound === "function"
      ? scene.getButtonsRound(now)
      : remoteButtons
        ? (() => {
          const standing = {};
          if (remoteButtons.standing && typeof remoteButtons.standing.forEach === "function") {
            remoteButtons.standing.forEach((btnIdx, fid) => { standing[String(fid)] = Number(btnIdx); });
          } else if (remoteButtons.standing && typeof remoteButtons.standing === "object") {
            Object.assign(standing, remoteButtons.standing);
          }
          const rawBtns = Array.from(remoteButtons.buttons || []);
          const buttons = rawBtns
            .map(b => (typeof b === "number"
              ? { x: b % LOVE_ISLAND_MAP_WIDTH, y: Math.floor(b / LOVE_ISLAND_MAP_WIDTH) }
              : b))
            .filter(b => b && Number.isFinite(Number(b.x)) && Number.isFinite(Number(b.y)));
          const heldUntil = Array.from(remoteButtons.heldUntil || []).map(v => Number(v || 0));
          return {
            roundId: Number(remoteButtons.roundId ?? 0),
            buttons,
            standing,
            heldUntil,
            solved: Boolean(remoteButtons.solved || Number(remoteButtons.solvedAt ?? 0) > 0),
          };
        })()
        : null;

    return {
      player,
      bodyCenter,
      cursorKeys,
      mmoServer,
      playerCount,
      boulderRound,
      krakenRound,
      pushRound,
      buttonsRound,
      krakenWalking: Boolean(scene.krakenWalk),
      krakenCasting: Boolean(scene.krakenCasting && player?.isFishing),
      hitBoulder: () => {
        if (typeof scene.hitBoulder === "function") {
          scene.hitBoulder();
          return true;
        }
        if (mmoServer?.send && boulderRound) {
          mmoServer.send("loveBoulder.hit", { roundId: boulderRound.roundId });
          return true;
        }
        return false;
      },
      claimBoulderReward: () => {
        if (typeof scene.claimBoulderReward === "function") {
          scene.claimBoulderReward();
          return true;
        }
        if (service?.send && boulderRound) {
          service.send({ type: "floatingIslandPrize.claimed", amount: 0, game: "love_boulder", roundId: boulderRound.roundId });
          return true;
        }
        return false;
      },
      castOrReelKraken: () => {
        if (typeof scene.castOrReelKraken === "function") {
          scene.castOrReelKraken();
          return true;
        }
        if (mmoServer?.send && krakenRound) {
          mmoServer.send("loveKraken.reel", { roundId: krakenRound.roundId });
          return true;
        }
        return false;
      },
      getKrakenRing: (round, t) => (
        typeof scene.getKrakenRing === "function" ? scene.getKrakenRing(round, t) : null
      ),
    };
  }
  // === END UNVERIFIED ===

  function applyLoveIslandWalkKeys(cursorKeys, keys) {
    if (!cursorKeys || typeof cursorKeys !== "object") return;
    try {
      for (const dir of ["left", "right", "up", "down"]) {
        if (cursorKeys[dir] && typeof cursorKeys[dir] === "object") {
          cursorKeys[dir].isDown = Boolean(keys?.[dir]);
        }
      }
    } catch {}
  }

  function releaseLoveIslandKeys(scene = null) {
    for (const s of [scene, _lastLoveIslandScene]) {
      if (s?.cursorKeys) applyLoveIslandWalkKeys(s.cursorKeys, null);
    }
  }

  function closeLoveIslandNoticeboard(snapshot) {
    if (!snapshot || snapshot.blocked || !snapshot.dialogs?.length) return false;
    const dialog = snapshot.dialogs[snapshot.dialogs.length - 1];
    const text = (dialog?.textContent || "").replace(/\s+/g, " ");
    if (/Connection problem|Oops!|Reward\s*Discovered|Tap\s+to\s+(open|collect)/i.test(text)) return false;
    const btn = (typeof powerButton === "function" && (powerButton(dialog, "Ok") || powerButton(dialog, "OK") || powerButton(dialog, "Close"))) ||
      (typeof powerCloseButton === "function" && powerCloseButton(dialog));
    const pt = btn && typeof hitPoint === "function" && hitPoint(btn);
    if (pt && typeof simClick === "function" && simClick(pt, dialog, () => running)) {
      log("Love Island: đã đóng hộp thoại hướng dẫn mở đầu.");
      return true;
    }
    return false;
  }

  function tickLoveIslandBoxOpen(game, service, state, now = Date.now()) {
    if (!game || !service?.send) return false;
    if (state && !state.matches?.("playing") && !state.matches?.("autosaving")) return false;
    const action = nextLoveIslandBoxAction(game, now, loveIslandBoxActionAt);
    if (!action) return false;
    if (action.type === "open") {
      loveIslandBoxActionAt = now;
      service.send({ type: "rewardBox.opened", name: action.name });
      service.send({ type: "SAVE" });
      log(`Love Island: đang mở ngay ${action.name}.`);
      return true;
    }
    if (action.type === "acknowledge") {
      loveIslandBoxActionAt = now;
      service.send({ type: "rewardBox.acknowledged", name: action.name });
      service.send({ type: "SAVE" });
      log(`Love Island: đã nhận xong phần thưởng từ ${action.name}.`, "success");
      return true;
    }
    if (action.type === "wait_throttle") {
      return true;
    }
    if (action.type === "wait_save") {
      if (action.stale && state?.matches?.("playing")) {
        loveIslandBoxActionAt = now;
        service.send({ type: "SAVE" });
      }
      return true;
    }
    return false;
  }

  function tickLoveIsland(startGame = null, sharedNodes = null) {
    const now = Date.now();
    const enabledIsland = Boolean(uiEl("auto-love-island")?.checked);
    const enabledBox = enabledIsland || Boolean(uiEl("auto-reward-box")?.checked);

    if (!loveIslandTask) {
      if (!startGame) return false;
      const snap = errorDialogSnapshot();
      if (snap.blocked || snap.dialogs.length) return false;
      if (activeKind || pending || preparedTarget || itemSelection || saving || power ||
        henTask || compostTask || honeyTask || seedBuyTask || axeRestockTask || saltTask ||
        cookingTask || flowerPlantTask || socialTask || giantFruitTask || saltNodeTask ||
        (typeof woodRow !== "undefined" && woodRow) ||
        (typeof craftingTask !== "undefined" && craftingTask) ||
        (typeof deliveryTask !== "undefined" && deliveryTask) ||
        (typeof dailyRewardTask !== "undefined" && dailyRewardTask) ||
        (typeof giftTask !== "undefined" && giftTask) ||
        (typeof rewardBoxTask !== "undefined" && rewardBoxTask)) return false;

      const nodes = sharedNodes || fibers(reactRoot());
      const ctx = gameContext(nodes);
      const service = ctx?.gameService;
      const state = service?.getSnapshot?.() ?? service?.state;
      const c = state?.context;
      if (!c || c.visitorId !== undefined || /\/visit\//.test(location.hash)) return false;

      if (enabledBox && tickLoveIslandBoxOpen(startGame, service, state, now)) return true;

      if (!enabledIsland || now < loveIslandNextCheck) return false;
      if (!state?.matches?.("playing")) return false;
      const scene = typeof phaserScene === "function" ? phaserScene(nodes) : null;
      if (scene?.location && scene.location !== "farm") return false;

      if (!getActiveLoveIslandSchedule(startGame, now)) return false;
      const pendingGames = loveIslandPendingGames(startGame, now);
      if (!pendingGames.length) return false;

      loveIslandTask = {
        stage: "navigate",
        visitStartedAt: now,
        at: now,
        captchaInterrupted: false,
        captchaPausedAt: null,
        activeGame: pendingGames[0],
        triedServers: new Set(),
        targetServerId: null,
        lastBoulderHitAt: 0,
        lastServerCheckAt: 0,
        crowdStallSince: null,
        crowdLastProgress: null,
        walkLastPos: null,
        walkProgressAt: 0,
        unstuckUntil: 0,
        unstuckKeys: null,
        unstuckAttempt: 0,
        opportunisticButtons: false,
        pendingDelayMs: 500,
        returnReason: "",
        returnSentAt: 0,
        initialFarmUrl: typeof initialURL === "string" ? initialURL : location.href,
      };
      const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
      if (typeof bridge?.navigateTo === "function") {
        bridge.navigateTo("/world/love_island");
      } else {
        location.hash = "#/world/love_island";
      }
      log(`Love Island: đảo đang mở (còn ${pendingGames.map(g => LOVE_ISLAND_GAME_LABELS[g] || g).join(", ")}); đang di chuyển sang Love Island.`);
      return true;
    }

    const task = loveIslandTask;
    const snap = errorDialogSnapshot();
    if (snap.blocked) {
      releaseLoveIslandKeys();
      if (task.captchaPausedAt === null) task.captchaPausedAt = now;
      task.captchaInterrupted = true;
      task.at = now;
      task.pendingDelayMs = 500;
      return true;
    }
    if (task.captchaPausedAt !== null) {
      const pausedMs = Math.max(0, now - task.captchaPausedAt);
      task.visitStartedAt += pausedMs;
      task.at += pausedMs;
      task.captchaPausedAt = null;
    }

    const nodes = sharedNodes || fibers(reactRoot());
    const ctx = gameContext(nodes);
    const service = ctx?.gameService;
    const state = service?.getSnapshot?.() ?? service?.state;
    const c = state?.context;
    const game = c?.state;
    const farmId = c?.farmId ?? null;

    const beginReturn = (reason, message, withCooldown = false) => {
      releaseLoveIslandKeys();
      task.walkLastPos = null;
      task.walkProgressAt = 0;
      task.unstuckUntil = 0;
      task.unstuckKeys = null;
      task.unstuckAttempt = 0;
      task.opportunisticButtons = false;
      task.stage = "return_farm";
      task.returnReason = reason;
      task.at = now;
      task.returnSentAt = 0;
      task.pendingDelayMs = 500;
      if (withCooldown) loveIslandNextCheck = now + LOVE_ISLAND_RETRY_COOLDOWN_MS;
      if (message) log(message, reason === "done" ? "success" : "warn");
    };

    if (!enabledIsland && task.stage !== "return_farm") {
      beginReturn("disabled", "Love Island: người dùng đã tắt tính năng; đang quay về nông trại.", false);
    }

    if (game && service && tickLoveIslandBoxOpen(game, service, state, now)) {
      releaseLoveIslandKeys();
      task.pendingDelayMs = 400;
      return true;
    }

    if (task.stage !== "return_farm" && game) {
      const remaining = loveIslandPendingGames(game, now);
      if (!remaining.length) {
        beginReturn("done", "Love Island: đã nhận đủ cả 2 phần thưởng hôm nay (UTC); quay về nông trại ngay.", false);
      } else if (!getActiveLoveIslandSchedule(game, now)) {
        beginReturn("closed", "Love Island: khung giờ mở đảo đã kết thúc; quay về nông trại.", false);
      } else if (now - task.visitStartedAt >= LOVE_ISLAND_VISIT_LIMIT_MS) {
        beginReturn("timeout", "Love Island: đã hết giới hạn 5 phút; quay về nông trại và sẽ thử lại sau 5 phút.", true);
      } else {
        task.activeGame = remaining[0];
      }
    }

    if (task.stage === "navigate") {
      if (/\/world\/love_island/.test(location.hash)) {
        task.stage = "wait_scene";
        task.at = now;
        task.pendingDelayMs = 500;
        return true;
      }
      if (now - task.at >= LOVE_ISLAND_NAVIGATE_TIMEOUT_MS) {
        beginReturn("error", "Love Island: quá thời gian chuyển sang bản đồ đảo; thử lại sau 5 phút.", true);
        return true;
      }
      location.hash = "#/world/love_island";
      task.pendingDelayMs = 500;
      return true;
    }

    if (task.stage === "wait_scene") {
      const mmoService = findWorldMmoService(nodes);
      const scene = findLoveIslandScene(nodes);
      if (scene) _lastLoveIslandScene = scene;
      const mmoSnap = mmoService?.getSnapshot?.();
      const serverId = mmoSnap?.context?.serverId || null;
      if (scene && (scene.currentPlayer || mmoSnap?.matches?.("joined"))) {
        if (serverId) task.triedServers.add(serverId);
        task.stage = "play";
        task.at = now;
        task.lastServerCheckAt = now;
        task.pendingDelayMs = 400;
        log(`Love Island: đã vào đảo${serverId ? ` (máy chủ ${serverId})` : ""}; bắt đầu chơi ${LOVE_ISLAND_GAME_LABELS[task.activeGame] || task.activeGame}.`);
        return true;
      }
      if (now - task.at >= LOVE_ISLAND_SCENE_WAIT_MS) {
        beginReturn("error", "Love Island: không tải được bản đồ Love Island sau 20 giây; quay về nông trại và thử lại sau 5 phút.", true);
      }
      task.pendingDelayMs = 500;
      return true;
    }

    if (task.stage === "switch_server") {
      releaseLoveIslandKeys();
      const mmoService = findWorldMmoService(nodes);
      const mmoSnap = mmoService?.getSnapshot?.();
      const scene = findLoveIslandScene(nodes);
      if (scene) _lastLoveIslandScene = scene;
      const curServerId = mmoSnap?.context?.serverId || null;
      if (mmoSnap?.matches?.("joined") && (!task.targetServerId || curServerId === task.targetServerId) && scene) {
        task.stage = "play";
        task.at = now;
        task.lastServerCheckAt = now;
        task.crowdStallSince = null;
        task.crowdLastProgress = null;
        task.walkLastPos = null;
        task.walkProgressAt = 0;
        task.unstuckUntil = 0;
        task.unstuckKeys = null;
        task.unstuckAttempt = 0;
        task.opportunisticButtons = false;
        task.pendingDelayMs = 400;
        log(`Love Island: đã chuyển sang máy chủ ${curServerId}; tiếp tục chơi ${LOVE_ISLAND_GAME_LABELS[task.activeGame] || task.activeGame}.`);
        return true;
      }
      if (mmoSnap?.matches?.("error") || now - task.at >= LOVE_ISLAND_SERVER_SWITCH_TIMEOUT_MS) {
        task.stage = "play";
        task.at = now;
        task.lastServerCheckAt = now;
        task.pendingDelayMs = 500;
        log("Love Island: quá thời gian đổi máy chủ; tiếp tục trên phòng hiện tại.", "warn");
      }
      return true;
    }

    if (task.stage === "play") {
      if (snap.dialogs.length && closeLoveIslandNoticeboard(snap)) {
        task.pendingDelayMs = 400;
        return true;
      }
      const scene = findLoveIslandScene(nodes);
      if (scene) _lastLoveIslandScene = scene;
      const api = resolveLoveIslandSceneApi(scene, service, now);
      if (!api || !api.bodyCenter) {
        task.pendingDelayMs = 500;
        return true;
      }

      const activeGame = task.activeGame;
      const pendingGamesNow = game ? loveIslandPendingGames(game, now) : [activeGame];
      const buttonsPending = pendingGamesNow.includes("love_buttons") && Boolean(api.buttonsRound && !api.buttonsRound.solved);
      let stalledMs = 0;
      if (activeGame === "love_boulder" && api.boulderRound) {
        const curProg = Number(api.boulderRound.hitsRemaining ?? 0);
        if (task.crowdLastProgress === null || task.crowdLastProgress !== curProg) {
          task.crowdLastProgress = curProg;
          task.crowdStallSince = now;
        } else if (task.crowdStallSince !== null) {
          stalledMs = now - task.crowdStallSince;
        }
      } else if (activeGame === "love_kraken" && api.krakenRound) {
        const curProg = Number(api.krakenRound.progress ?? 0);
        if (task.crowdLastProgress === null || task.crowdLastProgress !== curProg) {
          task.crowdLastProgress = curProg;
          task.crowdStallSince = now;
        } else if (task.crowdStallSince !== null) {
          stalledMs = now - task.crowdStallSince;
        }
      }

      if (now - task.lastServerCheckAt >= LOVE_ISLAND_SERVER_CHECK_INTERVAL_MS) {
        task.lastServerCheckAt = now;
        if (shouldSwitchLoveIslandServer(activeGame, api.playerCount, stalledMs, buttonsPending)) {
          const mmoService = findWorldMmoService(nodes);
          const mmoSnap = mmoService?.getSnapshot?.();
          const mmoCtx = mmoSnap?.context;
          const curServerId = mmoCtx?.serverId || null;
          const servers = mmoCtx?.availableServers || [];
          const curServerPop = servers.find(s => s?.id === curServerId)?.population ?? api.playerCount;
          if (curServerId) task.triedServers.add(curServerId);
          const nextServer = pickBestLoveIslandServer(
            servers,
            curServerId,
            curServerPop,
            task.triedServers,
            LOVE_ISLAND_SERVER_MAX_PLAYERS
          );
          if (nextServer && mmoService?.send) {
            releaseLoveIslandKeys(scene);
            task.triedServers.add(nextServer.id);
            task.targetServerId = nextServer.id;
            task.stage = "switch_server";
            task.at = now;
            task.pendingDelayMs = 500;
            try { localStorage.setItem("mmo_server", nextServer.id); } catch {}
            mmoService.send({
              type: mmoSnap?.matches?.("connected") ? "PICK_SERVER" : "CHANGE_SERVER",
              serverId: nextServer.id,
            });
            log(`Love Island: phòng hiện tại vắng (${api.playerCount} người cho ${LOVE_ISLAND_GAME_LABELS[activeGame] || activeGame}); đổi sang máy chủ ${nextServer.name || nextServer.id} (${nextServer.population}/${LOVE_ISLAND_SERVER_MAX_PLAYERS}).`);
            return true;
          }
        }
      }

      const resetWalkTracker = () => {
        task.walkLastPos = null;
        task.walkProgressAt = 0;
        task.unstuckUntil = 0;
        task.unstuckKeys = null;
        task.unstuckAttempt = 0;
      };
      const driveLoveIslandWalk = (targetPos, arrivalPx, blockedTiles = null) => {
        const walk = computeLoveIslandPathWalkKeys(api.bodyCenter, targetPos, arrivalPx, blockedTiles);
        if (walk.arrived) {
          resetWalkTracker();
          return true;
        }
        if (task.unstuckUntil > now && task.unstuckKeys) {
          applyLoveIslandWalkKeys(api.cursorKeys, task.unstuckKeys);
          return false;
        }
        if (!task.walkLastPos || Math.hypot(api.bodyCenter.x - task.walkLastPos.x, api.bodyCenter.y - task.walkLastPos.y) >= 4) {
          task.walkLastPos = { x: api.bodyCenter.x, y: api.bodyCenter.y };
          task.walkProgressAt = now;
          task.unstuckAttempt = 0;
        } else if (now - task.walkProgressAt >= LOVE_ISLAND_STUCK_MS) {
          task.unstuckKeys = computeLoveIslandUnstuckKeys(api.bodyCenter, blockedTiles, task.unstuckAttempt++);
          task.unstuckUntil = now + LOVE_ISLAND_UNSTUCK_MS;
          task.walkProgressAt = now;
          log("Love Island: phát hiện vướng vật cản; đang tự lách đường tránh.", "warn");
          applyLoveIslandWalkKeys(api.cursorKeys, task.unstuckKeys);
          return false;
        }
        applyLoveIslandWalkKeys(api.cursorKeys, walk);
        return false;
      };

      const runOpportunisticButtons = () => {
        const target = pickLoveButtonTarget(api.buttonsRound, api.bodyCenter, farmId);
        if (!target) {
          resetWalkTracker();
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 300;
          return true;
        }
        const arrived = driveLoveIslandWalk(target.targetPos, 8);
        if (!arrived) {
          task.pendingDelayMs = 100;
        } else {
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 400;
        }
        return true;
      };

      if (activeGame === "love_boulder") {
        const round = api.boulderRound;
        if (!round) {
          resetWalkTracker();
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 400;
          return true;
        }
        const distToBoulder = Math.hypot(
          api.bodyCenter.x - LOVE_ISLAND_BOULDER_SPOT.x,
          api.bodyCenter.y - LOVE_ISLAND_BOULDER_SPOT.y
        );
        if (round.broken) {
          task.opportunisticButtons = false;
          if (distToBoulder > LOVE_ISLAND_BOULDER_REACH - 4) {
            driveLoveIslandWalk(LOVE_ISLAND_BOULDER_STAND, 8);
            task.pendingDelayMs = 100;
            return true;
          }
          resetWalkTracker();
          releaseLoveIslandKeys(scene);
          if (!round.respawnAt || now < round.respawnAt) {
            api.claimBoulderReward();
          }
          task.pendingDelayMs = 200;
          return true;
        }
        if (buttonsPending) {
          const comboBtn = pickLoveBoulderButtonTarget(api.buttonsRound, api.bodyCenter, farmId);
          if (comboBtn) {
            task.opportunisticButtons = false;
            const onBtn = Math.hypot(
              api.bodyCenter.x - comboBtn.targetPos.x,
              api.bodyCenter.y - comboBtn.targetPos.y
            ) <= 6;
            if (!onBtn) {
              driveLoveIslandWalk(comboBtn.targetPos, 6);
              if (distToBoulder <= LOVE_ISLAND_BOULDER_REACH - 4 &&
                now - task.lastBoulderHitAt >= LOVE_ISLAND_BOULDER_HIT_INTERVAL_MS) {
                if (api.hitBoulder()) task.lastBoulderHitAt = now;
              }
              task.pendingDelayMs = 100;
              return true;
            }
            resetWalkTracker();
            releaseLoveIslandKeys(scene);
            if (now - task.lastBoulderHitAt >= LOVE_ISLAND_BOULDER_HIT_INTERVAL_MS) {
              if (api.hitBoulder()) task.lastBoulderHitAt = now;
            }
            task.pendingDelayMs = 150;
            return true;
          }
          const pressed = countLoveButtonsPressed(api.buttonsRound, now);
          if (!task.opportunisticButtons && pressed >= LOVE_ISLAND_BUTTONS_OPPORTUNISTIC_ENTER) {
            task.opportunisticButtons = true;
            log(`Love Island: Love Buttons đạt ${pressed}/25; tạm sang đứng nút nhận thưởng trước.`);
          } else if (task.opportunisticButtons && pressed < LOVE_ISLAND_BUTTONS_OPPORTUNISTIC_EXIT) {
            task.opportunisticButtons = false;
            log(`Love Island: Love Buttons giảm còn ${pressed}/25; quay lại đập Love Boulder.`);
          }
          if (task.opportunisticButtons) {
            return runOpportunisticButtons();
          }
        } else {
          task.opportunisticButtons = false;
        }
        if (distToBoulder > LOVE_ISLAND_BOULDER_REACH - 8) {
          driveLoveIslandWalk(LOVE_ISLAND_BOULDER_STAND, 8);
          task.pendingDelayMs = 100;
          return true;
        }
        resetWalkTracker();
        releaseLoveIslandKeys(scene);
        if (now - task.lastBoulderHitAt >= LOVE_ISLAND_BOULDER_HIT_INTERVAL_MS) {
          if (api.hitBoulder()) {
            task.lastBoulderHitAt = now;
          }
        }
        task.pendingDelayMs = 150;
        return true;
      }

      if (activeGame === "love_kraken") {
        const round = api.krakenRound;
        if (round && !round.caught && buttonsPending) {
          const pressed = countLoveButtonsPressed(api.buttonsRound, now);
          if (!task.opportunisticButtons && pressed >= LOVE_ISLAND_BUTTONS_OPPORTUNISTIC_ENTER) {
            task.opportunisticButtons = true;
            log(`Love Island: Love Buttons đạt ${pressed}/25; tạm sang đứng nút nhận thưởng trước.`);
          } else if (task.opportunisticButtons && pressed < LOVE_ISLAND_BUTTONS_OPPORTUNISTIC_EXIT) {
            task.opportunisticButtons = false;
            log(`Love Island: Love Buttons giảm còn ${pressed}/25; quay lại câu Love Kraken.`);
          }
          if (task.opportunisticButtons) {
            return runOpportunisticButtons();
          }
        } else {
          task.opportunisticButtons = false;
        }
        resetWalkTracker();
        releaseLoveIslandKeys(scene);
        if (!round || round.caught) {
          task.pendingDelayMs = 300;
          return true;
        }
        if (api.krakenWalking) {
          task.pendingDelayMs = 200;
          return true;
        }
        if (!api.krakenCasting) {
          api.castOrReelKraken();
          task.pendingDelayMs = 250;
          return true;
        }
        const ring = api.getKrakenRing(round, now);
        if (ring && isLoveKrakenRingOnTarget(ring, LOVE_ISLAND_KRAKEN_ZONE_HALF_DEG)) {
          api.castOrReelKraken();
        }
        task.pendingDelayMs = 100;
        return true;
      }

      if (activeGame === "love_push") {
        const round = api.pushRound;
        if (!round || round.solved) {
          resetWalkTracker();
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 300;
          return true;
        }
        const target = pickLovePushTarget(round, api.bodyCenter);
        if (!target) {
          resetWalkTracker();
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 300;
          return true;
        }
        const blockedBoulders = new Set();
        const bList = Array.isArray(round.boulders) ? round.boulders : [];
        const sunkList = Array.isArray(round.sunk) ? round.sunk : [];
        for (let i = 0; i < bList.length; i++) {
          if (sunkList[i] || !bList[i]) continue;
          blockedBoulders.add(`${bList[i].x},${bList[i].y}`);
        }
        const arrived = driveLoveIslandWalk(target.approachPos, 8, blockedBoulders);
        if (arrived) {
          applyLoveIslandWalkKeys(api.cursorKeys, target.pushKeys);
        }
        task.pendingDelayMs = 100;
        return true;
      }

      if (activeGame === "love_buttons") {
        const round = api.buttonsRound;
        if (!round || round.solved) {
          resetWalkTracker();
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 300;
          return true;
        }
        const target = pickLoveButtonTarget(round, api.bodyCenter, farmId);
        if (!target) {
          resetWalkTracker();
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 300;
          return true;
        }
        const arrived = driveLoveIslandWalk(target.targetPos, 8);
        if (!arrived) {
          task.pendingDelayMs = 100;
        } else {
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 400;
        }
        return true;
      }

      task.pendingDelayMs = 400;
      return true;
    }

    if (task.stage === "return_farm") {
      releaseLoveIslandKeys();
      const onIsland = /\/world\/love_island/.test(location.hash);
      if (onIsland) {
        if (!task.returnSentAt || now - task.returnSentAt >= 3000) {
          task.returnSentAt = now;
          location.hash = "#/";
        }
        if (now - task.at < LOVE_ISLAND_RETURN_TIMEOUT_MS) {
          task.pendingDelayMs = 500;
          return true;
        }
      }
      const bridgeReady = typeof gameBridge === "function" && Boolean(gameBridge(nodes));
      if (!bridgeReady && now - task.at < LOVE_ISLAND_RETURN_TIMEOUT_MS && !onIsland) {
        task.pendingDelayMs = 500;
        return true;
      }
      if (task.returnReason === "timeout" || task.returnReason === "error") {
        loveIslandNextCheck = Math.max(loveIslandNextCheck, now + LOVE_ISLAND_RETRY_COOLDOWN_MS);
      }
      if (typeof initialURL !== "undefined") initialURL = location.href;
      _lastLoveIslandScene = null;
      loveIslandTask = null;
      log("Love Island: đã quay về nông trại; tiếp tục chu kỳ farm.");
      return false;
    }

    return true;
  }
  const DAILY_REWARD_LEVEL_3_XP = 22;
  const DAILY_REWARD_ROLLOVER_MIN_MS = 15000;
  const DAILY_REWARD_ROLLOVER_MAX_MS = 60000;
  const DAILY_REWARD_RETRY_MS = 15000;
  const DAILY_REWARD_FAIL_BACKOFF_MS = 300000;
  const DAILY_REWARD_MAX_FAILS = 3;

  let dailyRewardTask = null;
  let dailyRewardScheduler = { lastUtcDay: "", readyAt: 0, nextCheck: 0, failCount: 0 };

  function utcDayKey(ms = Date.now()) {
    return new Date(ms).toISOString().slice(0, 10);
  }

  function isDailyRewardReady(game, now = Date.now()) {
    if (!game || typeof game !== "object") return false;
    const ascensionLevel = Number(game.island?.ascensionLevel ?? 0) || 0;
    const bumpkinExperience = Number(game.bumpkin?.experience ?? 0) || 0;
    const isUnlocked = ascensionLevel >= 1 || bumpkinExperience >= DAILY_REWARD_LEVEL_3_XP;
    if (!isUnlocked) return false;
    if (!game.dailyRewards) return true;
    const collectedAt = Number(game.dailyRewards.chest?.collectedAt ?? 0) || 0;
    if (collectedAt <= 0) return true;
    return utcDayKey(collectedAt) !== utcDayKey(now);
  }

  function evaluateDailyRewardSchedule(scheduler, ready, now = Date.now(), rng = Math.random) {
    const today = utcDayKey(now);
    const prev = scheduler && typeof scheduler === "object" ? scheduler : {};
    const state = {
      lastUtcDay: typeof prev.lastUtcDay === "string" ? prev.lastUtcDay : "",
      readyAt: Number.isFinite(prev.readyAt) ? prev.readyAt : 0,
      nextCheck: Number.isFinite(prev.nextCheck) ? prev.nextCheck : 0,
      failCount: Number.isFinite(prev.failCount) ? Math.max(0, Math.floor(prev.failCount)) : 0,
    };
    const pickJitter = () => {
      const r = Math.min(0.999999, Math.max(0, Number(rng())));
      return DAILY_REWARD_ROLLOVER_MIN_MS + Math.floor(r * (DAILY_REWARD_ROLLOVER_MAX_MS - DAILY_REWARD_ROLLOVER_MIN_MS + 1));
    };
    if (!state.lastUtcDay) {
      state.lastUtcDay = today;
      const d = new Date(now);
      const utcMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      const msIntoDay = now - utcMidnight;
      state.readyAt = msIntoDay < DAILY_REWARD_ROLLOVER_MIN_MS ? utcMidnight + pickJitter() : 0;
    } else if (state.lastUtcDay !== today) {
      state.lastUtcDay = today;
      state.failCount = 0;
      state.nextCheck = 0;
      state.readyAt = now + pickJitter();
    }
    const shouldRun = Boolean(ready && now >= state.readyAt && now >= state.nextCheck);
    return { shouldRun, state };
  }

  function recordDailyRewardFailure(scheduler, now = Date.now()) {
    const prev = scheduler && typeof scheduler === "object" ? scheduler : {};
    const nextFailCount = (Number.isFinite(prev.failCount) ? Math.max(0, Math.floor(prev.failCount)) : 0) + 1;
    const backedOff = nextFailCount >= DAILY_REWARD_MAX_FAILS;
    const waitMs = backedOff ? DAILY_REWARD_FAIL_BACKOFF_MS : DAILY_REWARD_RETRY_MS;
    const state = {
      lastUtcDay: typeof prev.lastUtcDay === "string" ? prev.lastUtcDay : utcDayKey(now),
      readyAt: Number.isFinite(prev.readyAt) ? prev.readyAt : 0,
      nextCheck: now + waitMs,
      failCount: backedOff ? 0 : nextFailCount,
    };
    return { backedOff, waitMs, failCount: nextFailCount, state };
  }

  function isDailyRewardAlreadyClaimedText(text) {
    return /come\s*back\s*tomorrow|return\s*tomorrow/i.test(text || "");
  }

  function findMailboxOpener() {
    const imgs = [...document.querySelectorAll("img")].filter(el =>
      visible(el) && /(?:letter[-_ ]?box|mail[-_ ]?box)/i.test(
        [el.currentSrc, el.getAttribute("src"), el.alt, el.title, el.getAttribute("aria-label")].filter(Boolean).join(" ")
      )
    );
    for (const img of imgs) {
      const opener = clickableElement(img) || img;
      if (visible(opener) && hitPoint(opener)) return opener;
    }
    return null;
  }

  function findDailyGiftTab(dialog) {
    if (!dialog) return null;
    const byText = powerButton(dialog, "Daily Gift");
    if (byText) return byText;
    const giftImg = [...dialog.querySelectorAll("img")].find(el =>
      visible(el) && /(?:^|\/)gift\.(?:png|webp)/i.test(el.currentSrc || el.getAttribute("src") || "")
    );
    if (giftImg) {
      const opener = clickableElement(giftImg);
      if (opener && dialog.contains(opener) && visible(opener) && hitPoint(opener)) return opener;
    }
    return null;
  }

  function tickDailyReward(startGame = null, sharedNodes = null) {
    const now = Date.now();
    if (!dailyRewardTask) {
      if (!startGame || !uiEl("auto-daily-reward")?.checked) return false;
      if (activeKind || pending || preparedTarget || itemSelection || saving || power ||
        henTask || compostTask || honeyTask || seedBuyTask || axeRestockTask || saltTask ||
        cookingTask || flowerPlantTask || socialTask || giantFruitTask || saltNodeTask ||
        (typeof craftingTask !== "undefined" && craftingTask) ||
        (typeof deliveryTask !== "undefined" && deliveryTask) ||
        (typeof giftTask !== "undefined" && giftTask) ||
        (typeof rewardBoxTask !== "undefined" && rewardBoxTask)) return false;
      const snap = errorDialogSnapshot();
      if (snap.blocked || snap.dialogs.length) return false;
      const ready = isDailyRewardReady(startGame, now);
      const sched = evaluateDailyRewardSchedule(dailyRewardScheduler, ready, now);
      dailyRewardScheduler = sched.state;
      if (!sched.shouldRun) return false;
      dailyRewardTask = {
        stage: "open",
        at: now,
        beforeCollectedAt: startGame.dailyRewards?.chest?.collectedAt ?? null,
        utcDay: utcDayKey(now),
        closeSent: false,
      };
    }

    const task = dailyRewardTask;
    const snapshot = errorDialogSnapshot();
    if (snapshot.blocked) {
      if (typeof taskGuardCaptcha === "function") taskGuardCaptcha(task, true, now);
      else { task.at = now; task.captchaInterrupted = true; }
      return true;
    }

    const nodes = sharedNodes || fibers(reactRoot());
    const context = gameContext(nodes);
    const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
    const game = state?.context?.state;
    if (state?.matches?.("visiting")) {
      dailyRewardTask = null;
      return false;
    }
    if (!game || (!state?.matches?.("playing") && !state?.matches?.("autosaving"))) return true;

    const dialog = snapshot.dialogs[snapshot.dialogs.length - 1] || null;
    const timeout = typeof taskEvaluateTimeout === "function"
      ? taskEvaluateTimeout(task, now, { timeoutMs: 20000, autoRecover: true })
      : { action: now - task.at > 20000 ? "recover" : "none" };
    if (timeout.action !== "none") {
      if (dialog) {
        const closeBtn = (typeof workbenchCloseButton === "function" && workbenchCloseButton(dialog)) ||
          powerCloseButton(dialog) || powerButton(dialog, "Close");
        const closePt = closeBtn && hitPoint(closeBtn);
        if (closePt) simClick(closePt, dialog, () => running);
      }
      const fail = recordDailyRewardFailure(dailyRewardScheduler, now);
      dailyRewardScheduler = fail.state;
      dailyRewardTask = null;
      log(fail.backedOff
        ? `Daily Reward: quá thời gian ở bước ${task.stage} (3 lần liên tiếp); tạm giãn cách 5 phút.`
        : `Daily Reward: quá thời gian ở bước ${task.stage}; sẽ thử lại sau 15 giây.`, "warn");
      return false;
    }

    if (task.stage === "open") {
      if (dialog) {
        dailyRewardTask = null;
        dailyRewardScheduler.nextCheck = now + 5000;
        return false;
      }
      let opened = openPhaserModal(nodes, "letterBox");
      if (!opened) {
        const mailbox = findMailboxOpener();
        const pt = mailbox && hitPoint(mailbox);
        if (pt) opened = simClick(pt, null, () => running);
      }
      if (!opened) {
        const fail = recordDailyRewardFailure(dailyRewardScheduler, now);
        dailyRewardScheduler = fail.state;
        dailyRewardTask = null;
        log(fail.backedOff
          ? "Daily Reward: không mở được LetterBox sau 3 lần thử; tạm giãn cách 5 phút."
          : "Daily Reward: chưa mở được LetterBox; sẽ thử lại sau.", "warn");
        return false;
      }
      if (typeof taskAdvance === "function") taskAdvance(task, "tab", now);
      else { task.stage = "tab"; task.at = now; }
      log("Daily Reward: đã mở LetterBox; đang chuyển sang tab Daily Gift.");
      return true;
    }

    if (task.stage === "tab") {
      if (!dialog) return true;
      if (powerButton(dialog, "Claim") || isDailyRewardAlreadyClaimedText(dialog.textContent)) {
        if (typeof taskAdvance === "function") taskAdvance(task, "claim", now);
        else { task.stage = "claim"; task.at = now; }
        return true;
      }
      const tabBtn = findDailyGiftTab(dialog);
      const pt = tabBtn && hitPoint(tabBtn);
      if (pt && simClick(pt, dialog, () => running)) {
        if (typeof taskAdvance === "function") taskAdvance(task, "claim", now);
        else { task.stage = "claim"; task.at = now; }
        log("Daily Reward: đã chọn tab Daily Gift.");
      }
      return true;
    }

    if (task.stage === "claim") {
      if (!dialog) return true;
      if (!isDailyRewardReady(game, now) || isDailyRewardAlreadyClaimedText(dialog.textContent)) {
        if (typeof taskAdvance === "function") taskAdvance(task, "close", now);
        else { task.stage = "close"; task.at = now; }
        log("Daily Reward: hôm nay đã nhận thưởng rồi; đang đóng LetterBox.");
        return true;
      }
      const claimBtn = powerButton(dialog, "Claim");
      const pt = claimBtn && hitPoint(claimBtn);
      if (pt && simClick(pt, dialog, () => running)) {
        if (typeof taskAdvance === "function") taskAdvance(task, "verify", now);
        else { task.stage = "verify"; task.at = now; }
        log("Daily Reward: đã bấm Claim; chờ mở hộp thưởng.");
      }
      return true;
    }

    if (task.stage === "verify") {
      const currentCollectedAt = game.dailyRewards?.chest?.collectedAt ?? null;
      if (currentCollectedAt !== task.beforeCollectedAt || !isDailyRewardReady(game, now)) {
        dailyRewardScheduler.failCount = 0;
        dailyRewardScheduler.nextCheck = now + 10000;
        dailyRewardTask = null;
        log("Daily Reward: đã xác nhận nhận thưởng ngày mới; chuyển sang thu hộp thưởng.", "success");
        return false;
      }
      return true;
    }

    if (task.stage === "close") {
      if (!dialog) {
        dailyRewardScheduler.failCount = 0;
        dailyRewardScheduler.nextCheck = now + 10000;
        dailyRewardTask = null;
        return true;
      }
      if (!task.closeSent) {
        const closeBtn = (typeof workbenchCloseButton === "function" && workbenchCloseButton(dialog)) ||
          powerCloseButton(dialog) || powerButton(dialog, "Close");
        const pt = closeBtn && hitPoint(closeBtn);
        if (pt && simClick(pt, dialog, () => running)) task.closeSent = true;
      }
      return true;
    }

    return false;
  }
  const GIFT_ROLLOVER_MIN_MS = 15000;
  const GIFT_ROLLOVER_MAX_MS = 60000;
  const GIFT_RETRY_MS = 15000;
  const GIFT_FAIL_BACKOFF_MS = 300000;
  const GIFT_MAX_FAILS = 3;
  const GIFT_SEARCH_SETTLE_MS = 600;

  let giftTask = null;
  let giftSendScheduler = { lastUtcDay: "", readyAt: 0, nextCheck: 0, failCount: 0 };
  let giftClaimNextCheck = 0;
  let giftClaimFailCount = 0;
  const giftSentMemory = new Set();

  function parseGiftTargetFarmId(raw) {
    const cleaned = String(raw ?? "").trim();
    if (!/^\d+$/.test(cleaned)) return null;
    const id = Number(cleaned);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }

  function canSendPlayerGift(game, now = Date.now()) {
    if (!game || typeof game !== "object") return false;
    if (typeof deliveryHasVip === "function") return Boolean(deliveryHasVip(game, now));
    const vip = game.vip;
    return Boolean(
      Number(game.inventory?.["Lifetime Farmer Banner"] || 0) > 0 ||
      vip?.bundles?.some(b => Number(b?.expiresAt || 0) > now) ||
      Number(vip?.expiresAt || 0) > now ||
      (Number(vip?.trialStartedAt || 0) > 0 && Number(vip.trialStartedAt) + 7 * 86400000 > now)
    );
  }

  function giftSentStorageKey(owner, day) {
    return `sfl-player-gift-sent:${owner}:${day}`;
  }

  function hasGiftSentToday(owner, day) {
    const key = giftSentStorageKey(owner, day);
    if (giftSentMemory.has(key)) return true;
    try { return localStorage.getItem(key) === "done"; } catch { return false; }
  }

  function rememberGiftSentToday(owner, day, persist = true) {
    const key = giftSentStorageKey(owner, day);
    giftSentMemory.add(key);
    if (persist) {
      try { localStorage.setItem(key, "done"); } catch {}
    }
  }

  function evaluateGiftSendSchedule(scheduler, eligible, now = Date.now(), rng = Math.random) {
    const today = utcDayKey(now);
    const prev = scheduler && typeof scheduler === "object" ? scheduler : {};
    const state = {
      lastUtcDay: typeof prev.lastUtcDay === "string" ? prev.lastUtcDay : "",
      readyAt: Number.isFinite(prev.readyAt) ? prev.readyAt : 0,
      nextCheck: Number.isFinite(prev.nextCheck) ? prev.nextCheck : 0,
      failCount: Number.isFinite(prev.failCount) ? Math.max(0, Math.floor(prev.failCount)) : 0,
    };
    const pickJitter = () => {
      const r = Math.min(0.999999, Math.max(0, Number(rng())));
      return GIFT_ROLLOVER_MIN_MS + Math.floor(r * (GIFT_ROLLOVER_MAX_MS - GIFT_ROLLOVER_MIN_MS + 1));
    };
    if (!state.lastUtcDay) {
      state.lastUtcDay = today;
      const d = new Date(now);
      const utcMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      const msIntoDay = now - utcMidnight;
      state.readyAt = msIntoDay < GIFT_ROLLOVER_MIN_MS ? utcMidnight + pickJitter() : 0;
    } else if (state.lastUtcDay !== today) {
      state.lastUtcDay = today;
      state.failCount = 0;
      state.nextCheck = 0;
      state.readyAt = now + pickJitter();
    }
    const shouldRun = Boolean(eligible && now >= state.readyAt && now >= state.nextCheck);
    return { shouldRun, state };
  }

  function recordGiftFailure(scheduler, now = Date.now()) {
    const prev = scheduler && typeof scheduler === "object" ? scheduler : {};
    const nextFailCount = (Number.isFinite(prev.failCount) ? Math.max(0, Math.floor(prev.failCount)) : 0) + 1;
    const backedOff = nextFailCount >= GIFT_MAX_FAILS;
    const waitMs = backedOff ? GIFT_FAIL_BACKOFF_MS : GIFT_RETRY_MS;
    const state = {
      lastUtcDay: typeof prev.lastUtcDay === "string" ? prev.lastUtcDay : utcDayKey(now),
      readyAt: Number.isFinite(prev.readyAt) ? prev.readyAt : 0,
      nextCheck: now + waitMs,
      failCount: backedOff ? 0 : nextFailCount,
    };
    return { backedOff, waitMs, failCount: nextFailCount, state };
  }

  function setReactInputValue(input, value) {
    if (!input) return false;
    try {
      const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
      if (proto && typeof proto.set === "function") proto.set.call(input, value);
      else input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    } catch {
      return false;
    }
  }

  function findGiftWaitingButton() {
    const imgs = [...document.querySelectorAll('img[alt="A gift for you"],img[src*="gift."]')].filter(el => {
      if (!visible(el)) return false;
      const r = el.getBoundingClientRect();
      return r.left < innerWidth * 0.2 && r.top > innerHeight * 0.35;
    });
    for (const img of imgs) {
      if (img.getAttribute("alt") && !/gift\s+for\s+you/i.test(img.getAttribute("alt"))) continue;
      const opener = clickableElement(img) || img;
      if (visible(opener) && hitPoint(opener)) return opener;
    }
    return null;
  }

  function findWorldFeedButton() {
    const imgs = [...document.querySelectorAll('img[src*="expression_chat"]')].filter(el => {
      if (!visible(el)) return false;
      const r = el.getBoundingClientRect();
      return r.left < innerWidth * 0.2 && r.top > innerHeight * 0.35;
    });
    for (const img of imgs) {
      const opener = clickableElement(img) || img;
      if (visible(opener) && hitPoint(opener)) return opener;
    }
    return null;
  }

  function findFeedSendGiftIcon() {
    const imgs = [...document.querySelectorAll('img[alt="Send a gift"],img[title="Send a gift"]')].filter(visible);
    for (const img of imgs) {
      const opener = clickableElement(img) || img;
      if (visible(opener) && hitPoint(opener)) return opener;
    }
    return null;
  }

  function findFeedGiftCardButton() {
    const btn = [...document.querySelectorAll('button[aria-label="Open gift"]')].find(el => visible(el) && hitPoint(el));
    if (btn) return btn;
    const textEl = [...document.querySelectorAll("span,p,div")].find(el =>
      visible(el) && /sent\s+you\s+a\s+gift!/i.test((el.textContent || "").trim()) &&
      ![...(el.children || [])].some(ch => /sent\s+you\s+a\s+gift!/i.test((ch.textContent || "").trim()))
    );
    if (!textEl) return null;
    const opener = clickableElement(textEl) || textEl;
    return visible(opener) && hitPoint(opener) ? opener : null;
  }

  function findFeedCloseButton() {
    const giftIcon = findFeedSendGiftIcon();
    const header = giftIcon?.parentElement;
    if (header) {
      const closeImg = [...header.querySelectorAll('img[src*="close"],img[alt*="close" i]')].find(el => visible(el) && hitPoint(el));
      if (closeImg) return clickableElement(closeImg) || closeImg;
    }
    return null;
  }

  function findSendGiftSearchInput(dialog) {
    if (!dialog) return null;
    return [...dialog.querySelectorAll("input")].find(el =>
      visible(el) && !el.disabled && (/search\s+players/i.test(el.placeholder || "") || el.type === "text" || el.type === "search" || !el.type)
    ) || null;
  }

  function findSendGiftTargetRow(dialog, targetId) {
    if (!dialog) return null;
    const targetStr = String(targetId);
    const scrollBox = [...dialog.querySelectorAll("div")].find(el =>
      visible(el) && /overflow-y-auto|scrollable/.test(el.className || "") && el.children.length > 0
    );
    const candidates = scrollBox ? [...scrollBox.children].filter(visible) : [];
    if (!candidates.length) return null;
    // Match exact React fiber key first (SendGiftModal renders <ButtonPanel key={farmId} ...>)
    for (const row of candidates) {
      const fk = Object.keys(row).find(k => k.startsWith("__reactFiber$"));
      let f = fk ? row[fk] : null;
      for (let d = 0; f && d < 6; f = f.return, d++) {
        if (String(f.key) === targetStr) return row;
      }
      if (new RegExp(`#${targetStr}\\b`).test(row.textContent || "")) return row;
    }
    // When searching by exact numeric Farm ID and server returns exactly 1 mutual match
    if (candidates.length === 1) return candidates[0];
    return null;
  }

  function findSendGiftSubmitButton(dialog) {
    if (!dialog) return null;
    return [...dialog.querySelectorAll('button,[role="button"]')].find(el =>
      visible(el) && !el.closest('[disabled],[aria-disabled="true"],[inert]') &&
      /^Send\s+gift(?:\s+to\b.*)?$/i.test((el.textContent || "").replace(/\s+/g, " ").trim())
    ) || null;
  }

  function giftReport(message, level = "info") {
    const el = uiEl("gift-status");
    if (el) el.textContent = message;
    log(message, level);
  }

  function tickPlayerGifts(startGame = null, sharedNodes = null) {
    const now = Date.now();
    const claimEnabled = Boolean(uiEl("auto-gift-claim")?.checked);
    const sendEnabled = Boolean(uiEl("auto-gift-send")?.checked);

    if (!giftTask) {
      if (!startGame || (!claimEnabled && !sendEnabled)) return false;
      if (activeKind || pending || preparedTarget || itemSelection || saving || power ||
        henTask || compostTask || honeyTask || seedBuyTask || axeRestockTask || saltTask ||
        cookingTask || flowerPlantTask || socialTask || giantFruitTask || saltNodeTask ||
        (typeof craftingTask !== "undefined" && craftingTask) ||
        (typeof deliveryTask !== "undefined" && deliveryTask) ||
        (typeof dailyRewardTask !== "undefined" && dailyRewardTask) ||
        (typeof rewardBoxTask !== "undefined" && rewardBoxTask)) return false;
      const snap = errorDialogSnapshot();
      if (snap.blocked || snap.dialogs.length) return false;

      const nodes = sharedNodes || fibers(reactRoot());
      const ctx = gameContext(nodes);
      const state = ctx?.gameService?.getSnapshot?.() ?? ctx?.gameService?.state;
      const c = state?.context;
      if (!c || c.visitorId !== undefined || /\/visit\//.test(location.hash)) return false;
      if (!state?.matches?.("playing")) return false;

      // Priority 1: Claim waiting gift (for all accounts, VIP or non-VIP)
      if (claimEnabled && now >= giftClaimNextCheck) {
        const waitingBtn = findGiftWaitingButton();
        if (waitingBtn) {
          giftTask = { mode: "claim", stage: "openFeed", at: now, claimedCount: 0 };
        }
      }

      // Priority 2: Send 1 daily gift (VIP only, fixed target Farm ID)
      if (!giftTask && sendEnabled) {
        const owner = Number(c.farmId);
        const targetId = parseGiftTargetFarmId(uiEl("gift-target-farm")?.value);
        const today = utcDayKey(now);
        const eligible = Boolean(
          owner > 0 && targetId && targetId !== owner &&
          canSendPlayerGift(startGame, now) &&
          !hasGiftSentToday(owner, today)
        );
        const sched = evaluateGiftSendSchedule(giftSendScheduler, eligible, now);
        giftSendScheduler = sched.state;
        if (sched.shouldRun) {
          giftTask = { mode: "send", stage: "openFeed", at: now, owner, targetId, utcDay: today };
        }
      }
      if (!giftTask) return false;
    }

    const task = giftTask;
    const snapshot = errorDialogSnapshot();
    if (snapshot.blocked) {
      if (typeof taskGuardCaptcha === "function") taskGuardCaptcha(task, true, now);
      else { task.at = now; task.captchaInterrupted = true; }
      return true;
    }

    const nodes = sharedNodes || fibers(reactRoot());
    const context = gameContext(nodes);
    const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
    const c = state?.context;
    if (c?.visitorId !== undefined || state?.matches?.("visiting")) {
      giftTask = null;
      return false;
    }

    const dialog = snapshot.dialogs[snapshot.dialogs.length - 1] || null;
    const timeout = typeof taskEvaluateTimeout === "function"
      ? taskEvaluateTimeout(task, now, { timeoutMs: 25000, autoRecover: true })
      : { action: now - task.at > 25000 ? "recover" : "none" };
    if (timeout.action !== "none") {
      if (dialog) {
        const closeBtn = (typeof workbenchCloseButton === "function" && workbenchCloseButton(dialog)) ||
          powerCloseButton(dialog) || powerButton(dialog, "Close");
        const pt = closeBtn && hitPoint(closeBtn);
        if (pt) simClick(pt, dialog, () => running);
      }
      const feedClose = findFeedCloseButton();
      const feedPt = feedClose && hitPoint(feedClose);
      if (feedPt) simClick(feedPt, null, () => running);
      if (task.mode === "send") {
        const fail = recordGiftFailure(giftSendScheduler, now);
        giftSendScheduler = fail.state;
        giftReport(fail.backedOff
          ? `Gửi quà: quá thời gian ở bước ${task.stage} (3 lần); tạm giãn cách 5 phút.`
          : `Gửi quà: quá thời gian ở bước ${task.stage}; sẽ thử lại sau 15 giây.`, "warn");
      } else {
        giftClaimFailCount++;
        const backedOff = giftClaimFailCount >= GIFT_MAX_FAILS;
        giftClaimNextCheck = now + (backedOff ? GIFT_FAIL_BACKOFF_MS : GIFT_RETRY_MS);
        if (backedOff) giftClaimFailCount = 0;
        giftReport(backedOff
          ? `Nhận quà: quá thời gian ở bước ${task.stage} (3 lần); tạm giãn cách 5 phút.`
          : `Nhận quà: quá thời gian ở bước ${task.stage}; sẽ thử lại sau 15 giây.`, "warn");
      }
      giftTask = null;
      return false;
    }

    const advance = stage => {
      if (typeof taskAdvance === "function") taskAdvance(task, stage, now);
      else { task.stage = stage; task.at = now; }
    };

    // ==================== CLAIM FLOW ====================
    if (task.mode === "claim") {
      if (task.stage === "openFeed") {
        if (findFeedGiftCardButton()) { advance("openCard"); return true; }
        const btn = findGiftWaitingButton();
        const pt = btn && hitPoint(btn);
        if (!pt || !simClick(pt, null, () => running)) {
          giftTask = null;
          giftClaimNextCheck = now + 5000;
          return false;
        }
        advance("openCard");
        giftReport("Nhận quà: đã mở danh sách quà chờ.");
        return true;
      }
      if (task.stage === "openCard") {
        if (dialog && /a\s+gift\s+for\s+you|sent\s+you\s+a\s+gift/i.test(dialog.textContent || "")) {
          advance("claim");
          return true;
        }
        const cardBtn = findFeedGiftCardButton();
        const pt = cardBtn && hitPoint(cardBtn);
        if (pt && simClick(pt, null, () => running)) {
          advance("claim");
          return true;
        }
        if (now - task.at > 4000) {
          advance("closeFeed");
        }
        return true;
      }
      if (task.stage === "claim") {
        if (!dialog) return true;
        const text = dialog.textContent || "";
        if (/gift\s+opened!/i.test(text)) {
          task.claimedCount++;
          advance("closeClaim");
          return true;
        }
        const openBtn = powerButton(dialog, "Open gift") || powerButton(dialog, "Claim");
        const pt = openBtn && hitPoint(openBtn);
        if (pt && simClick(pt, dialog, () => running)) {
          advance("closeClaim");
          giftReport("Nhận quà: đã bấm Open gift; chờ xác nhận.");
        }
        return true;
      }
      if (task.stage === "closeClaim") {
        if (!dialog) {
          advance("checkMore");
          return true;
        }
        const text = dialog.textContent || "";
        if (/gift\s+opened!/i.test(text) || (!powerButton(dialog, "Open gift") && powerButton(dialog, "Close"))) {
          const closeBtn = powerButton(dialog, "Close") || powerCloseButton(dialog);
          const pt = closeBtn && hitPoint(closeBtn);
          if (pt && simClick(pt, dialog, () => running)) {
            task.claimedCount = Math.max(task.claimedCount, 1);
            advance("checkMore");
          }
        }
        return true;
      }
      if (task.stage === "checkMore") {
        if (dialog) return true;
        if (now - task.at < 800) return true;
        if (findFeedGiftCardButton()) {
          advance("openCard");
          return true;
        }
        advance("closeFeed");
        return true;
      }
      if (task.stage === "closeFeed") {
        const closeBtn = findFeedCloseButton();
        const pt = closeBtn && hitPoint(closeBtn);
        if (pt) simClick(pt, null, () => running);
        giftClaimFailCount = 0;
        giftClaimNextCheck = now + 10000;
        const count = task.claimedCount;
        giftTask = null;
        giftReport(count > 0
          ? `Nhận quà: đã nhận xong ${count} quà từ bạn bè.`
          : "Nhận quà: không còn quà chờ nào.", "success");
        return false;
      }
      return false;
    }

    // ==================== SEND FLOW (VIP) ====================
    if (task.mode === "send") {
      if (task.stage === "openFeed") {
        if (findFeedSendGiftIcon()) { advance("openSend"); return true; }
        const feedBtn = findWorldFeedButton();
        const pt = feedBtn && hitPoint(feedBtn);
        if (!pt || !simClick(pt, null, () => running)) {
          const fail = recordGiftFailure(giftSendScheduler, now);
          giftSendScheduler = fail.state;
          giftTask = null;
          giftReport("Gửi quà: không tìm thấy nút Feed/Chat; sẽ thử lại sau.", "warn");
          return false;
        }
        advance("openSend");
        return true;
      }
      if (task.stage === "openSend") {
        if (dialog && /send\s+a\s+gift/i.test(dialog.textContent || "")) {
          advance("search");
          return true;
        }
        const icon = findFeedSendGiftIcon();
        const pt = icon && hitPoint(icon);
        if (pt && simClick(pt, null, () => running)) {
          advance("search");
          giftReport(`Gửi quà: đã mở hộp thoại gửi quà cho Farm #${task.targetId}.`);
        }
        return true;
      }
      if (task.stage === "search") {
        if (!dialog) return true;
        const text = dialog.textContent || "";
        if (/your\s+gift\s+is\s+on\s+its\s+way|already\s+sent\s+today/i.test(text)) {
          rememberGiftSentToday(task.owner, task.utcDay, true);
          giftReport("Gửi quà: hôm nay đã gửi quà rồi; đang đóng hộp thoại.");
          advance("closeSend");
          return true;
        }
        if (/nobody\s+you\s+follow\s+is\s+following\s+you\s+back/i.test(text)) {
          rememberGiftSentToday(task.owner, task.utcDay, false);
          giftReport("Gửi quà: chưa có mutual follower nào; bỏ qua hôm nay.", "warn");
          advance("closeSend");
          return true;
        }
        const input = findSendGiftSearchInput(dialog);
        if (input && setReactInputValue(input, String(task.targetId))) {
          advance("pick");
        }
        return true;
      }
      if (task.stage === "pick") {
        if (!dialog) { advance("closeSend"); return true; }
        if (now - task.at < GIFT_SEARCH_SETTLE_MS) return true;
        const text = dialog.textContent || "";
        if (/no\s+match/i.test(text)) {
          rememberGiftSentToday(task.owner, task.utcDay, false);
          giftReport(`Gửi quà: Farm #${task.targetId} không phải mutual follower; bỏ qua hôm nay.`, "warn");
          advance("closeSend");
          return true;
        }
        const row = findSendGiftTargetRow(dialog, task.targetId);
        const pt = row && hitPoint(row);
        if (pt && simClick(pt, dialog, () => running)) {
          advance("send");
        }
        return true;
      }
      if (task.stage === "send") {
        if (!dialog) { advance("closeSend"); return true; }
        const text = dialog.textContent || "";
        if (/your\s+gift\s+is\s+on\s+its\s+way/i.test(text)) {
          rememberGiftSentToday(task.owner, task.utcDay, true);
          giftSendScheduler.failCount = 0;
          giftReport(`Gửi quà: đã gửi quà thành công cho Farm #${task.targetId}.`, "success");
          advance("closeSend");
          return true;
        }
        if (/vip\s+access|upgrade\s+to\s+vip/i.test(text)) {
          rememberGiftSentToday(task.owner, task.utcDay, false);
          giftReport("Gửi quà: tài khoản cần VIP để gửi quà; bỏ qua hôm nay.", "warn");
          advance("closeSend");
          return true;
        }
        const submitBtn = findSendGiftSubmitButton(dialog);
        const pt = submitBtn && hitPoint(submitBtn);
        if (pt && simClick(pt, dialog, () => running)) {
          advance("confirm");
        }
        return true;
      }
      if (task.stage === "confirm") {
        if (!dialog) {
          rememberGiftSentToday(task.owner, task.utcDay, true);
          giftSendScheduler.failCount = 0;
          giftReport(`Gửi quà: đã gửi quà cho Farm #${task.targetId}.`, "success");
          advance("closeFeed");
          return true;
        }
        const text = dialog.textContent || "";
        if (/your\s+gift\s+is\s+on\s+its\s+way/i.test(text)) {
          rememberGiftSentToday(task.owner, task.utcDay, true);
          giftSendScheduler.failCount = 0;
          giftReport(`Gửi quà: đã gửi quà thành công cho Farm #${task.targetId}.`, "success");
          advance("closeSend");
          return true;
        }
        if (/would\s+you\s+like\s+to\s+send\s+a\s+gift/i.test(text)) {
          const confirmBtn = powerButton(dialog, "Send gift");
          const pt = confirmBtn && hitPoint(confirmBtn);
          if (pt && simClick(pt, dialog, () => running)) {
            advance("verify");
          }
        }
        return true;
      }
      if (task.stage === "verify") {
        if (!dialog || /your\s+gift\s+is\s+on\s+its\s+way/i.test(dialog.textContent || "")) {
          rememberGiftSentToday(task.owner, task.utcDay, true);
          giftSendScheduler.failCount = 0;
          giftReport(`Gửi quà: đã gửi quà thành công cho Farm #${task.targetId}.`, "success");
          advance(dialog ? "closeSend" : "closeFeed");
          return true;
        }
        if (/no\s+longer\s+follow|can't\s+be\s+sent\s+a\s+gift|already\s+sent\s+today/i.test(dialog.textContent || "")) {
          rememberGiftSentToday(task.owner, task.utcDay, /already\s+sent/i.test(dialog.textContent || ""));
          giftReport(`Gửi quà: không thể gửi cho Farm #${task.targetId} hôm nay; đang đóng.`, "warn");
          advance("closeSend");
          return true;
        }
        return true;
      }
      if (task.stage === "closeSend") {
        if (!dialog) { advance("closeFeed"); return true; }
        const closeBtn = (typeof workbenchCloseButton === "function" && workbenchCloseButton(dialog)) ||
          powerCloseButton(dialog) || powerButton(dialog, "Close");
        const pt = closeBtn && hitPoint(closeBtn);
        if (pt && simClick(pt, dialog, () => running)) advance("closeFeed");
        return true;
      }
      if (task.stage === "closeFeed") {
        const closeBtn = findFeedCloseButton();
        const pt = closeBtn && hitPoint(closeBtn);
        if (pt) simClick(pt, null, () => running);
        giftSendScheduler.nextCheck = now + 10000;
        giftTask = null;
        return false;
      }
    }
    return false;
  }
  const AIRDROP_TIMEOUT_MS = 20000;
  const AIRDROP_RETRY_MS = 15000;
  const AIRDROP_FAIL_BACKOFF_MS = 300000;
  const AIRDROP_MAX_FAILS = 3;
  const AIRDROP_BETWEEN_MIN_MS = 1500;
  const AIRDROP_BETWEEN_MAX_MS = 3000;

  let rewardBoxTask = null;
  let rewardBoxNextCheck = 0;
  let rewardBoxFailCount = 0;
  const rewardBoxSkippedIds = new Map();

  function isNegativeAirdrop(airdrop) {
    if (!airdrop || typeof airdrop !== "object") return false;
    for (const field of ["sfl", "coins", "vipDays", "xp", "factionPoints"]) {
      const val = airdrop[field];
      if (val !== undefined && val !== null && Number(val) < 0) return true;
    }
    if (airdrop.items && typeof airdrop.items === "object") {
      for (const amount of Object.values(airdrop.items)) {
        if (Number(amount) < 0) return true;
      }
    }
    return false;
  }

  function collectClaimableMapAirdrops(game, skippedIds = null, now = Date.now()) {
    const list = Array.isArray(game?.airdrops) ? game.airdrops : [];
    const result = [];
    for (const airdrop of list) {
      if (!airdrop || typeof airdrop.id !== "string" || !airdrop.id.trim()) continue;
      if (!airdrop.coordinates) continue;
      if (isNegativeAirdrop(airdrop)) continue;
      if (skippedIds instanceof Set && skippedIds.has(airdrop.id)) continue;
      if (skippedIds instanceof Map) {
        const exp = skippedIds.get(airdrop.id);
        if (Number.isFinite(exp) && exp > now) continue;
      }
      result.push(airdrop);
    }
    return result;
  }

  function pickAirdropBetweenDelay(rng = Math.random) {
    const r = Math.min(0.999999, Math.max(0, Number(rng())));
    return AIRDROP_BETWEEN_MIN_MS + Math.floor(r * (AIRDROP_BETWEEN_MAX_MS - AIRDROP_BETWEEN_MIN_MS + 1));
  }

  function recordRewardBoxFailure(failCount, now = Date.now()) {
    const nextFailCount = (Number.isFinite(failCount) ? Math.max(0, Math.floor(failCount)) : 0) + 1;
    const backedOff = nextFailCount >= AIRDROP_MAX_FAILS;
    const waitMs = backedOff ? AIRDROP_FAIL_BACKOFF_MS : AIRDROP_RETRY_MS;
    return {
      backedOff,
      waitMs,
      failCount: backedOff ? 0 : nextFailCount,
      nextCheck: now + waitMs,
    };
  }

  function findMapAirdropChest() {
    const imgs = [...document.querySelectorAll('img[src*="treasure_chest"]')].filter(el =>
      visible(el) && !el.closest('[role="dialog"],[aria-modal="true"],.modal.show,#sfl-auto-farmer')
    );
    for (const img of imgs) {
      const opener = clickableElement(img) || img;
      if (visible(opener) && hitPoint(opener)) return opener;
    }
    return null;
  }

  function closeRewardBoxDialog(dialog) {
    if (!dialog) return false;
    const closeBtn = (typeof workbenchCloseButton === "function" && workbenchCloseButton(dialog)) ||
      powerCloseButton(dialog) || powerButton(dialog, "Close");
    const pt = closeBtn && hitPoint(closeBtn);
    return Boolean(pt && simClick(pt, dialog, () => running));
  }

  function tickRewardBox(startGame = null, sharedNodes = null) {
    const now = Date.now();
    const enabledBox = Boolean(uiEl("auto-reward-box")?.checked);

    if (!rewardBoxTask) {
      if (!startGame || !enabledBox || now < rewardBoxNextCheck) return false;
      if (activeKind || pending || preparedTarget || itemSelection || saving || power ||
        henTask || compostTask || honeyTask || seedBuyTask || axeRestockTask || saltTask ||
        cookingTask || flowerPlantTask || socialTask || giantFruitTask || saltNodeTask ||
        (typeof craftingTask !== "undefined" && craftingTask) ||
        (typeof deliveryTask !== "undefined" && deliveryTask) ||
        (typeof dailyRewardTask !== "undefined" && dailyRewardTask) ||
        (typeof giftTask !== "undefined" && giftTask)) return false;
      const snap = errorDialogSnapshot();
      if (snap.blocked || snap.dialogs.length) return false;

      const nodes = sharedNodes || fibers(reactRoot());
      const ctx = gameContext(nodes);
      const state = ctx?.gameService?.getSnapshot?.() ?? ctx?.gameService?.state;
      const c = state?.context;
      if (!c || c.visitorId !== undefined || /\/visit\//.test(location.hash)) return false;
      if (!state?.matches?.("playing")) return false;
      const scene = typeof phaserScene === "function" ? phaserScene(nodes) : null;
      if (scene?.location && scene.location !== "farm") return false;

      const claimable = collectClaimableMapAirdrops(startGame, rewardBoxSkippedIds, now);
      if (!claimable.length) return false;
      const target = claimable[0];
      rewardBoxTask = {
        airdropId: target.id,
        stage: "open",
        at: now,
        openAttempts: 0,
        claimClicked: false,
        captchaInterrupted: false,
      };
    }

    const task = rewardBoxTask;
    if (!enabledBox) {
      rewardBoxTask = null;
      return false;
    }

    const snapshot = errorDialogSnapshot();
    if (snapshot.blocked) {
      if (typeof taskGuardCaptcha === "function") taskGuardCaptcha(task, true, now);
      else { task.at = now; task.captchaInterrupted = true; }
      return true;
    }

    const nodes = sharedNodes || fibers(reactRoot());
    const context = gameContext(nodes);
    const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
    const c = state?.context;
    const game = c?.state;
    if (c?.visitorId !== undefined || state?.matches?.("visiting") || /\/visit\//.test(location.hash)) {
      rewardBoxTask = null;
      return false;
    }
    if (!game || (!state?.matches?.("playing") && !state?.matches?.("autosaving"))) return true;

    const dialog = snapshot.dialogs[snapshot.dialogs.length - 1] || null;
    const timeout = typeof taskEvaluateTimeout === "function"
      ? taskEvaluateTimeout(task, now, { timeoutMs: AIRDROP_TIMEOUT_MS, autoRecover: true })
      : { action: now - task.at > AIRDROP_TIMEOUT_MS ? "recover" : "none" };
    if (timeout.action !== "none") {
      if (dialog) closeRewardBoxDialog(dialog);
      const fail = recordRewardBoxFailure(rewardBoxFailCount, now);
      rewardBoxFailCount = fail.failCount;
      rewardBoxNextCheck = fail.nextCheck;
      rewardBoxTask = null;
      log(fail.backedOff
        ? `Hộp quà: quá thời gian ở bước ${task.stage} (3 lần liên tiếp); tạm giãn cách 5 phút.`
        : `Hộp quà: quá thời gian ở bước ${task.stage}; sẽ thử lại sau 15 giây.`, "warn");
      return false;
    }

    if (task.stage === "open") {
      if (dialog) {
        if (typeof taskAdvance === "function") taskAdvance(task, "claim", now);
        else { task.stage = "claim"; task.at = now; }
        return true;
      }
      if (task.openAttempts < 2) {
        task.openAttempts++;
        let opened = typeof openPhaserModal === "function"
          ? openPhaserModal(nodes, "airdrop", { id: task.airdropId })
          : false;
        if (!opened) {
          const chest = findMapAirdropChest();
          const pt = chest && hitPoint(chest);
          if (pt) opened = simClick(pt, null, () => running);
        }
        if (!opened) {
          const fail = recordRewardBoxFailure(rewardBoxFailCount, now);
          rewardBoxFailCount = fail.failCount;
          rewardBoxNextCheck = fail.nextCheck;
          rewardBoxTask = null;
          log(fail.backedOff
            ? "Hộp quà: không mở được Airdrop trên đảo sau 3 lần thử; tạm giãn cách 5 phút."
            : "Hộp quà: chưa mở được Airdrop trên đảo; sẽ thử lại sau 15 giây.", "warn");
          return false;
        }
        if (typeof taskAdvance === "function") taskAdvance(task, "claim", now);
        else { task.stage = "claim"; task.at = now; }
        log(`Hộp quà: đã mở Airdrop (${task.airdropId}); đang chờ nút Claim.`);
      }
      return true;
    }

    if (task.stage === "claim") {
      const stillExists = Boolean(game.airdrops?.some(a => a?.id === task.airdropId));
      if (!stillExists) {
        rewardBoxFailCount = 0;
        if (typeof taskAdvance === "function") taskAdvance(task, "close", now);
        else { task.stage = "close"; task.at = now; }
        return true;
      }
      if (!dialog) return true;
      const claimBtn = powerButton(dialog, "Claim");
      const pt = claimBtn && hitPoint(claimBtn);
      if (pt && simClick(pt, dialog, () => running)) {
        task.claimClicked = true;
        if (typeof taskAdvance === "function") taskAdvance(task, "verify", now);
        else { task.stage = "verify"; task.at = now; }
        log(`Hộp quà: đã bấm Claim cho Airdrop (${task.airdropId}); chờ game xác nhận.`);
      }
      return true;
    }

    if (task.stage === "verify") {
      const stillExists = Boolean(game.airdrops?.some(a => a?.id === task.airdropId));
      if (!stillExists) {
        rewardBoxFailCount = 0;
        log(`Hộp quà: đã nhận thành công Airdrop (${task.airdropId}).`, "success");
        if (typeof taskAdvance === "function") taskAdvance(task, "close", now);
        else { task.stage = "close"; task.at = now; }
        return true;
      }
      return true;
    }

    if (task.stage === "close") {
      if (!dialog) {
        const remaining = collectClaimableMapAirdrops(game, rewardBoxSkippedIds, now);
        rewardBoxNextCheck = now + (remaining.length ? pickAirdropBetweenDelay() : 2000);
        rewardBoxTask = null;
        return true;
      }
      closeRewardBoxDialog(dialog);
      return true;
    }

    return true;
  }
  function tick() {
    if (!running) return;
    _tickId++;
    let nextDelay = MIN_DELAY + Math.floor(Math.random() * (MAX_DELAY - MIN_DELAY + 1));
    let lastAttemptedKey = null;
    try {
      const tickNow = Date.now();
      if (!tick._lastPruneAt) tick._lastPruneAt = tickNow;
      if (!tick._lastHealthyAt) tick._lastHealthyAt = tickNow;
      if (!tick._lastSaveAt) tick._lastSaveAt = tickNow;
      if (tickNow - tick._lastPruneAt > 300000) {
        tick._lastPruneAt = tickNow;
        const todayPrefix = new Date(tickNow).toISOString().slice(0, 10);
        const maps = [
          typeof deliveryCookBlocked !== "undefined" ? deliveryCookBlocked : null,
          typeof petCookBlocked !== "undefined" ? petCookBlocked : null,
          typeof cookingNextCheck !== "undefined" ? cookingNextCheck : null,
          typeof compostRetry !== "undefined" ? compostRetry : null,
          typeof compostBlocked !== "undefined" ? compostBlocked : null,
          typeof saltNodeCooldown !== "undefined" ? saltNodeCooldown : null,
          typeof saltDeferUntil !== "undefined" ? saltDeferUntil : null,
          typeof failures !== "undefined" ? failures : null,
          typeof nextToolBuyCheck !== "undefined" ? nextToolBuyCheck : null,
          typeof seedBuyRetry !== "undefined" ? seedBuyRetry : null,
          typeof seedBuyBlocked !== "undefined" ? seedBuyBlocked : null,
          typeof henBlockedMeals !== "undefined" ? henBlockedMeals : null,
          typeof rewardBoxSkippedIds !== "undefined" ? rewardBoxSkippedIds : null,
        ];
        const dailySet = typeof socialDailyMemory !== "undefined" ? socialDailyMemory : null;
        if (typeof pruneExpiredMaps === "function") pruneExpiredMaps(maps, tickNow, dailySet, todayPrefix);
        else for (const m of maps) if (m instanceof Map) for (const [k, exp] of m) if (Number(exp) <= tickNow) m.delete(k);
      }
      let _tickNodes = null;
      const getTickNodes = () => _tickNodes ??= fibers(reactRoot());
      if (uiEl("auto-solve-captcha")?.checked) {
        const capSnap = errorDialogSnapshot();
        const pauseTaskTimers = () => {
          const now = Date.now();
          for (const t of [cookingTask, flowerPlantTask, petTask, saltTask, saltNodeTask, socialTask, craftingTask, deliveryTask, giantFruitTask, axeRestockTask, seedBuyTask, henTask, henTask?.mix, henTask?.pending, henTask?.selecting, compostTask, honeyTask, typeof dailyRewardTask !== "undefined" ? dailyRewardTask : null, typeof giftTask !== "undefined" ? giftTask : null, typeof rewardBoxTask !== "undefined" ? rewardBoxTask : null, typeof loveIslandTask !== "undefined" ? loveIslandTask : null]) {
            if (t) {
              if (typeof taskGuardCaptcha === "function") taskGuardCaptcha(t, true, now);
              else { t.at = now; t.captchaInterrupted = true; }
            }
          }
          if (typeof loveIslandTask !== "undefined" && loveIslandTask) {
            if (loveIslandTask.captchaPausedAt === null) loveIslandTask.captchaPausedAt = now;
            if (typeof releaseLoveIslandKeys === "function") releaseLoveIslandKeys();
          }
          if (power) power.started = now;
          if (saving) saving.started = now;
          if (pending) pending.sentAt = performance.now();
        };
        if (capSnap.blocked && trySolveCaptcha(capSnap)) { pauseTaskTimers(); nextDelay = 500; return; }
        if (!capSnap.blocked && tryContinueCaptchaSuccess(capSnap)) { pauseTaskTimers(); nextDelay = 500; return; }
      }
      if (typeof evaluateSessionBreak === "function" && typeof sessionBreak !== "undefined") {
        const breakEnabled = typeof uiEl === "function" && Boolean(uiEl("anti-ban-break")?.checked);
        const busyModal = Boolean(cookingTask || flowerPlantTask || petTask || saltTask ||
          (typeof craftingTask !== "undefined" && craftingTask) || (typeof deliveryTask !== "undefined" && deliveryTask) ||
          giantFruitTask || (typeof dailyRewardTask !== "undefined" && dailyRewardTask) || (typeof giftTask !== "undefined" && giftTask) || (typeof rewardBoxTask !== "undefined" && rewardBoxTask) || (typeof loveIslandTask !== "undefined" && loveIslandTask) || axeRestockTask || seedBuyTask || henTask || compostTask || honeyTask ||
          saltNodeTask || socialTask || saving || pending || power || woodRow);
        if (sessionBreak.breakUntil > 0 || !busyModal) {
          const runMins = Number(uiEl("anti-ban-run-mins")?.value || 45);
          const breakMins = Number(uiEl("anti-ban-break-mins")?.value || 4);
          const br = evaluateSessionBreak(sessionBreak, tickNow, breakEnabled, runMins, breakMins);
          sessionBreak = br.state;
          if (br.startedBreak) {
            log(`Session Guard: bắt đầu nghỉ giải lao ${Math.round(br.remainingMs / 60000)} phút.`);
          } else if (br.endedBreak) {
            log("Session Guard: hết giờ nghỉ giải lao; tiếp tục chạy.", "success");
          }
          if (br.onBreak) {
            if (status) status.textContent = `Đang nghỉ giải lao (Session Guard): còn ${formatCountdownMs(br.remainingMs)}.`;
            nextDelay = Math.min(1000, Math.max(250, br.remainingMs));
            return;
          }
        }
      }
      if (cookingTask && tickCooking(null, null, getTickNodes())) { nextDelay = 500; return; }
      if (flowerPlantTask && tickFlowerPlant(null, getTickNodes())) { nextDelay = 500; return; }
      if (petTask && tickPet(null, getTickNodes())) { nextDelay = 500; return; }
      if (tickSocial(getTickNodes())) { nextDelay = 600; return; }
      if (saltTask && tickSalt(null, getTickNodes())) { nextDelay = 500; return; }
      if (typeof craftingTask !== "undefined" && craftingTask && tickCraftingBox(null, getTickNodes())) { nextDelay = 500; return; }
      if (typeof deliveryTask !== "undefined" && deliveryTask && tickDelivery(null, getTickNodes())) { nextDelay = 500; return; }
      if (giantFruitTask && tickGiantFruit(null, getTickNodes())) { nextDelay = 500; return; }
      if (typeof dailyRewardTask !== "undefined" && dailyRewardTask && tickDailyReward(null, getTickNodes())) { nextDelay = 500; return; }
      if (typeof giftTask !== "undefined" && giftTask && tickPlayerGifts(null, getTickNodes())) { nextDelay = 500; return; }
      if (typeof rewardBoxTask !== "undefined" && rewardBoxTask && tickRewardBox(null, getTickNodes())) { nextDelay = 500; return; }
      if (typeof loveIslandTask !== "undefined" && loveIslandTask && tickLoveIsland(null, getTickNodes())) { nextDelay = loveIslandTask?.pendingDelayMs || 500; return; }
      if (axeRestockTask && tickAxeRestock(null, getTickNodes())) { nextDelay = 500; return; }
      if (seedBuyTask && tickSeedBuy(null, null, getTickNodes())) { nextDelay = 500; return; }
      if (henTask && tickHen(null, getTickNodes())) { nextDelay = henTask?.stage === "work" ? 100 : 500; return; }
      if (compostTask && tickComposter(null, getTickNodes())) { nextDelay = 500; return; }
      if (waitForDialog()) { nextDelay = 400; return; }
      if (applyMapView()) { nextDelay = 200; return; }
      const tickNodes = getTickNodes();
      const { candidates, tables, game, context, recoveringTrees, saveState, waiting } = scan(tickNodes);
      if (typeof failures !== "undefined" && failures.size) {
        for (const [key, retryAfter] of failures) {
          if (retryAfter > tickNow) candidates.delete(key);
          else failures.delete(key);
        }
      }
      tick._errCount = 0;
      const autoRecover = typeof uiEl === "function" && Boolean(uiEl("auto-recover")?.checked);
      if (game) {
        tick._lastHealthyAt = Date.now();
        if (autoRecover && !saving && saveState?.unsaved > 0 && Date.now() - tick._lastSaveAt > 300000) {
          tick._lastSaveAt = Date.now();
          saving = { started: Date.now(), clicked: false };
        }
      } else if (autoRecover && typeof errorDialogSnapshot === "function" && !errorDialogSnapshot().blocked && Date.now() - tick._lastHealthyAt > 180000) {
        const now = Date.now();
        const guard = typeof readErrorRefreshHistory === "function" ? readErrorRefreshHistory(now) : { ok: false };
        if (guard.ok && typeof recordErrorRefresh === "function" && recordErrorRefresh(guard.history, now)) {
          if (typeof rememberRunning === "function") rememberRunning(true);
          log("Watchdog 24/7: không đọc được trạng thái game quá 3 phút; tự tải lại trang.", "warn");
          location.reload();
          return;
        }
        tick._lastHealthyAt = now;
      }
      if (typeof renderDeliveryOrders === "function" && game?.delivery?.orders) renderDeliveryOrders(game, Date.now());
      if ((typeof gameBridge !== "function" || !gameBridge(tickNodes)) && tickPetWake(game, tickNodes, saveState)) { nextDelay = 400; return; }
      if (tickAxeRestock(game, tickNodes)) { nextDelay = 500; return; }
      if (saltNodeTask && tickSaltNode(game, tickNodes, saveState)) { nextDelay = 500; return; }
      if (tickGiantFruit(game, tickNodes)) { nextDelay = 500; return; }
      if (typeof tickDailyReward === "function" && tickDailyReward(game, tickNodes)) { nextDelay = 500; return; }
      if (typeof tickPlayerGifts === "function" && tickPlayerGifts(game, tickNodes)) { nextDelay = 500; return; }
      if (typeof tickRewardBox === "function" && tickRewardBox(game, tickNodes)) { nextDelay = 500; return; }
      if (typeof tickLoveIsland === "function" && tickLoveIsland(game, tickNodes)) { nextDelay = loveIslandTask?.pendingDelayMs || 500; return; }
      if (honeyTask && tickHoney(game, saveState, tickNodes)) { nextDelay = 500; return; }
      if (candidates.size || pending || preparedTarget || power || itemSelection) idleScans = 0;
      if (preparedTarget) {
        const fresh = candidates.get(preparedTarget.key);
        // Keep the chosen plot through item selection and pacing. Re-read its
        // DOM node each tick; cancel preparation if its operation has changed.
        if (!fresh || fresh.before !== preparedTarget.before ||
          fresh.action !== preparedTarget.action || fresh.requiredItem !== preparedTarget.requiredItem) {
          preparedTarget = null;
          itemSelection = null;
          nextDelay = 400;
          return;
        }
      }
      if (itemSelection) {
        if (context.selectedItem !== itemSelection.item) {
          nextDelay = 200;
          status.textContent = `Đang chờ chọn ${itemSelection.item}; chưa gửi thao tác khác.`;
          return;
        }
        itemSelection = null;
      }
      if (pending) {
        const targetTable = pending.kind === "fruitStump" ? game.fruitPatches : tables[pending.kind];
        const current = targetTable?.[pending.id];
        if (current && fingerprint(current) !== pending.before) {
          if (pending.kind === "wood" && woodRow &&
            current.wood?.choppedAt !== JSON.parse(pending.before).wood?.choppedAt) {
            woodRow.ids = woodRow.ids.filter(id => id !== pending.id);
            lastWoodChopAt = performance.now();
          }
          log(`Đã xác nhận thay đổi ${pending.key} sau ${pending.action}.`, "success");
          if (["crop", "fruit"].includes(taskKind(pending)) && saveState.unsaved > 0)
            saving = { started: Date.now(), clicked: false };
          pending = null;
        } else {
          const fresh = candidates.get(pending.key);
          const hitConfirmed = isMining(pending.kind) && Number.isFinite(pending.touchCount) &&
            Number.isFinite(fresh?.touchCount) && fresh.touchCount > pending.touchCount;
          if (!hitConfirmed) {
            nextDelay = 400;
            const elapsed = performance.now() - pending.sentAt;
            const retryDelay = Math.min(60000, 10000 * 2 ** Math.min(pending.retries || 0, 3));
            // A dispatched DOM event is not an acknowledgement. Re-scan before
            // retrying the SAME operation, after the game's action queue drains.
            // Never reuse a detached node or advance to another target on timeout.
            // A React remount or interrupted mining animation can reset the
            // local hit counter. This is not completion, but must not prevent
            // retrying the same unchanged resource after the normal cooldown.
            const miningCountRetryable = !isMining(pending.kind) ||
              (Number.isFinite(pending.touchCount) && Number.isFinite(fresh?.touchCount)
                ? fresh.touchCount <= pending.touchCount
                : fresh?.touchCount === pending.touchCount);
            const sameOperation = current && fresh && fresh.before === pending.before &&
              fresh.action === pending.action && fresh.requiredItem === pending.requiredItem &&
              miningCountRetryable;
            const settled = saveState.playing && !saveState.autosaving && saveState.unsaved === 0;
            if (elapsed >= 20000 && settled && !sameOperation) {
              pending.staleSince ??= performance.now();
              if (performance.now() - pending.staleSince >= 3000) {
                log(`Quét lại ${pending.key}: thao tác cũ không còn phù hợp sau khi game đồng bộ.`);
                pending = null;
                preparedTarget = null;
                itemSelection = null;
                nextDelay = 400;
                return;
              }
            } else pending.staleSince = null;
            const canRetry = sameOperation && saveState.playing && !saveState.autosaving &&
              saveState.unsaved === 0 && !power && !saving?.clicked &&
              (fresh.phaser || !fresh.requiredItem || context.selectedItem === fresh.requiredItem) &&
              (fresh.phaser || hitPoint(fresh.el));
            if (elapsed >= retryDelay && canRetry) {
              lastAttemptedKey = fresh.key;
              if (click(fresh)) {
                pending = { ...fresh, before: pending.before,
                  retries: (pending.retries || 0) + 1, sentAt: performance.now() };
                log(`Thử lại ${pending.action} (${pending.key}), lần ${pending.retries}; chờ xác nhận.`);
              }
            } else if (elapsed > 10000) {
              const pendingKind = pending.kind === "fruitStump" ? "fruit" : pending.kind;
              status.textContent = !enabled[pendingKind]
                ? `Đang chờ ${pending.key}; bật lại nhóm tài nguyên này hoặc bấm Tắt để hủy.`
                : !fresh && waiting.length
                ? `Đang chờ ${pending.key}. ${waiting.join(" ")}`
                : sameOperation
                ? `Chờ xác nhận ${pending.action} (${pending.key}); chỉ thử lại mục tiêu này khi game lưu xong, không bị che và đúng công cụ.`
                : `Chờ đồng bộ ${pending.key}; chưa thấy lại mục tiêu với trạng thái phù hợp, chưa chuyển sang thao tác khác.`;
            }
            return;
          }
        }
      }
      if (!pending) {
        if (woodRow && woodRow.ids.length === 0) {
          woodRow = null;
        }
        if (activeKind === "wood" && !woodRow && lastWoodChopAt !== null &&
          ![...candidates.values()].some(c => c.kind === "wood")) {
          if (tickSave(saveState, true)) {
            status.textContent = "Đã chặt hết cây; đang xử lý Save, chờ game lưu xong.";
            nextDelay = 400;
            return;
          }
          lastWoodChopAt = null;
          log("Đã xác nhận lưu xong lượt chặt gỗ.", "success");
        }
        if (activeKind && !preparedTarget && !woodRow) {
          const hasWork = enabled[activeKind] && [...candidates.values()].some(c => taskKind(c) === activeKind);
          if (hasWork) {
            activeKindEmptySince = null;
          } else {
            // Allow React to show planting/fertilising after harvesting before
            // declaring this group finished and switching to another group.
            if (activeKindEmptySince === null) activeKindEmptySince = performance.now();
            if (enabled[activeKind] && performance.now() - activeKindEmptySince < 1000) {
              nextDelay = 400;
              return;
            }
            if (["stone", "crop", "fruit"].includes(activeKind) && tickSave(saveState, true)) {
              nextDelay = 400;
              return;
            }
            activeKind = null;
            activeKindEmptySince = null;
          }
        }
        const batchBusy = ["stone", "crop", "fruit"].includes(activeKind) &&
          [...candidates.values()].some(c => taskKind(c) === activeKind);
        if (((activeKind !== "wood" && !batchBusy) || saving?.clicked || saveState.autosaving) && tickSave(saveState)) {
          nextDelay = 400;
          return;
        }
        if (!activeKind && !woodRow && !preparedTarget && tickPower(game, candidates, recoveringTrees, tickNodes)) { nextDelay = 400; return; }
      }
      if (!saveState.playing || saveState.autosaving) { nextDelay = 400; return; }
      let target = pending ? candidates.get(pending.key) : preparedTarget ? candidates.get(preparedTarget.key) : null;
      if (!target && woodRow) {
        if (!enabled.wood) {
          woodRow = null;
        } else {
          const nowMs = Date.now();
          woodRow.ids = woodRow.ids.filter(id => {
            const tree = tables.wood?.[id];
            if (!tree) return false;
            if (typeof phaserTreeReadyAt === "function" && tree.wood?.choppedAt && nowMs <= phaserTreeReadyAt(tree, game)) return false;
            return true;
          });
          if (!woodRow.ids.length) {
            woodRow = null;
          } else {
            const actionable = id => {
              const c = candidates.get(`wood:${id}`);
              return c && (c.phaser || hitPoint(c.el)) ? c : null;
            };
            target = actionable(woodRow.ids[0]);
            if (!target) {
              const altIdx = woodRow.ids.findIndex(id => Boolean(actionable(id)));
              if (altIdx > 0) {
                woodRow.ids.unshift(woodRow.ids.splice(altIdx, 1)[0]);
                target = actionable(woodRow.ids[0]);
              }
            }
            if (target) {
              woodRow.missingSince = null;
            } else {
              const outOfAxes = waiting.some(w => /Axe/i.test(w));
              if (outOfAxes || performance.now() - (woodRow.missingSince ??= performance.now()) >= 5000) {
                woodRow = null;
                if (activeKind === "wood" && ![...candidates.values()].some(c => c.kind === "wood")) {
                  activeKind = null;
                  activeKindEmptySince = null;
                }
              } else {
                status.textContent = "Đang chặt dở hàng gỗ; chờ cây tiếp theo có thể bấm. Kiểm tra rìu, bật Gỗ và vị trí bản đồ.";
                nextDelay = 1000;
                return;
              }
            }
          }
        }
      }
      if (pending && !enabled[pending.kind === "fruitStump" ? "fruit" : pending.kind]) {
        nextDelay = 400;
        status.textContent = "Đang có tài nguyên khai thác dở; bật lại nhóm đó để hoàn tất hoặc bấm Tắt để hủy.";
        return;
      }
      if (!target) {
        pending = null;
        for (const kind of kinds) {
          if (activeKind && kind !== activeKind) continue;
          if (["crop", "fruit"].includes(kind) && tickSeedBuy(game, kind, tickNodes)) { nextDelay = 500; return; }
          if (!enabled[kind]) continue;
          if (COOKING_BUILDINGS[kind]) {
            if (tickCooking(game, kind, tickNodes)) { nextDelay = 500; return; }
            continue;
          }
          if (kind === "flower") {
            if (tickFlowerPlant(game, tickNodes) || tickSeedBuy(game, "flower", tickNodes)) { nextDelay = 500; return; }
            continue;
          }
          if (kind === "salt") {
            if (tickSalt(game, tickNodes)) { nextDelay = 500; return; }
            continue;
          }
          if (kind === "crafting") {
            if (tickCraftingBox(game, tickNodes)) { nextDelay = 500; return; }
            continue;
          }
          if (kind === "delivery") {
            if (tickDelivery(game, tickNodes)) { nextDelay = 500; return; }
            continue;
          }
          if (kind === "saltNode") {
            if (tickSaltNode(game, tickNodes, saveState)) { nextDelay = 500; return; }
            continue;
          }
          if (["hen", "pet", "compost", "honey"].includes(kind)) {
            const started = kind === "hen" ? tickHen(game, tickNodes) :
              kind === "pet" ? tickPet(game, tickNodes) :
              kind === "compost" ? tickComposter(game, tickNodes) : tickHoney(game, saveState, tickNodes);
            if (started) { nextDelay = 500; return; }
            continue;
          }
          const matching = [...candidates.values()].filter(c => {
            const checkKind = c.kind === "fruitStump" ? "fruit" : c.kind;
            return checkKind === kind && (c.phaser || hitPoint(c.el));
          });
          target = (kind === "crop" ? matching.find(c => c.action === "thu hoạch")
            : kind === "fruit" ? (matching.find(c => c.action === "thu hoạch") || matching.find(c => c.kind === "fruitStump"))
            : null) || matching[0];
          if (target?.kind === "wood") {
            woodRow = beginWoodRow(candidates, tables.wood);
            if (!woodRow) {
              status.textContent = "Chưa đọc được tọa độ hàng cây; chờ đồng bộ bản đồ.";
              nextDelay = 1000;
              return;
            }
            target = candidates.get(`wood:${woodRow.ids[0]}`);
          }
          if (target) break;
        }
      }
      if (target && !pending) {
        activeKind = taskKind(target);
        activeKindEmptySince = null;
        preparedTarget = target;
      }
      if (!target?.phaser && target?.requiredItem && context.selectedItem !== target.requiredItem) {
        nextDelay = 200;
        if (waitForDialog()) return;
        itemSelection = { item: target.requiredItem };
        context.shortcutItem(target.requiredItem);
        log(`Đang chọn ${target.requiredItem}; chờ game xác nhận.`);
        return;
      }
      itemSelection = null;
      if (target && isMining(target.kind)) {
        const speed = miningSpeed(target.kind);
        const interval = Math.max(10, speed.interval / speed.clicks);
        nextDelay = interval;
        const before = pending?.before ?? target.before;
        if (performance.now() - lastClick >= interval) {
          lastAttemptedKey = target.key;
          if (click(target)) {
            pending = { ...target, before, sentAt: performance.now() };
            preparedTarget = null;
          }
        }
      } else if (target) {
        const interval = actionInterval(target);
        const remaining = interval - (performance.now() - lastClick);
        nextDelay = Math.max(10, remaining > 0 ? remaining : interval);
        if (remaining <= 0) {
          lastAttemptedKey = target.key;
          if (click(target)) {
            pending = { ...target, sentAt: performance.now() };
            preparedTarget = null;
          }
        }
      } else if (!target) {
        nextDelay = Math.min(15000, 2000 + ++idleScans * 1000);
        if (status) status.textContent = waiting.length ? waiting.join(" ") : candidates.size
          ? "Có mục tiêu nhưng đang bị che, ngoài màn hình hoặc chờ thử lại."
          : "Chưa có tài nguyên sẵn sàng trên bản đồ ";
      }
    } catch (error) {
      console.error("[AutoBot]", error);
      let deferredNote = "";
      if (lastAttemptedKey && typeof failures !== "undefined") {
        failures.set(lastAttemptedKey, Date.now() + 30000);
        deferredNote = ` — tạm bỏ qua ${lastAttemptedKey} 30s`;
      }
      tick._errCount = (tick._errCount || 0) + 1;
      if (typeof uiEl === "function" && uiEl("auto-recover")?.checked && tick._errCount < 5) {
        log(`Tự phục hồi sau lỗi (${tick._errCount}/4): ${error.message}${deferredNote}`, "warn");
        pending = null; preparedTarget = null; itemSelection = null;
        if (lastAttemptedKey) { activeKind = null; activeKindEmptySince = null; }
        nextDelay = 5000;
      } else {
        stop(`Dừng an toàn: ${error.message}${deferredNote}`);
      }
    } finally {
      if (running) {
        const jitterOn = typeof uiEl === "function" && Boolean(uiEl("anti-ban-jitter")?.checked);
        const scheduled = jitterOn && typeof humanizeDelay === "function"
          ? humanizeDelay(nextDelay, true, 10)
          : nextDelay;
        timer = window.setTimeout(tick, scheduled);
      }
    }
  }

  let stopArmUntil = 0, stopArmTimer = 0;
  function resetStopConfirm() {
    stopArmUntil = 0;
    clearTimeout(stopArmTimer);
    stopArmTimer = 0;
    const stopBtn = uiEl("stop");
    if (stopBtn) stopBtn.textContent = "■ Tắt";
    const miniBtn = uiEl("mini-toggle-btn");
    if (miniBtn) {
      miniBtn.classList.remove("is-confirming");
      const active = running || autoStartPending;
      miniBtn.textContent = active ? "■" : "▶";
      miniBtn.classList.toggle("is-running", active);
      miniBtn.title = active ? "Tắt Auto Farmer (bấm 2 lần)" : "Bật Auto Farmer";
      miniBtn.setAttribute("aria-label", miniBtn.title);
    }
  }
  uiEl("start").addEventListener("click", () => {
    uiEl("start").blur();
    resetStopConfirm();
    autoStartPending = false;
    clearTimeout(autoStartTimer);
    if (running) return;
    initialURL = location.href;
    const reason = danger();
    if (reason && reason !== DIALOG_WAIT) return stop(reason);
    if (!Object.values(enabled).some(Boolean) && !uiEl("power").checked &&
      !["crop", "fruit", "flower"].some(kind => uiEl(`buy-seed-${kind}`).checked) &&
      !uiEl("social-help").checked && !uiEl("social-cheer").checked &&
      !uiEl("auto-plant-flower").checked && !uiEl("auto-harvest-flower").checked &&
      !uiEl("auto-salt-node")?.checked && !uiEl("auto-buy-salt-rake")?.checked &&
      !uiEl("auto-buy-axe")?.checked && !uiEl("auto-buy-pickaxe")?.checked &&
      !uiEl("auto-daily-shipment")?.checked && !uiEl("auto-axe-restock")?.checked &&
      !uiEl("auto-daily-reward")?.checked && !uiEl("auto-reward-box")?.checked &&
      !uiEl("auto-love-island")?.checked &&
      !uiEl("auto-gift-claim")?.checked && !uiEl("auto-gift-send")?.checked &&
      !uiEl("auto-giant-fruit")?.checked)
      return log("Hãy bật ít nhất một tính năng.", "warn");
    running = true;
    startKeepAlive();
    rememberRunning(true);
    log("Đã bật. Nhấn Esc để tắt hoặc hủy thao tác tự động đang chờ.");
    waitForDialog();
    timer = window.setTimeout(tick, enabled.wood || enabled.stone ? miningSpeed().interval : MIN_DELAY);
  });
  uiEl("stop").addEventListener("click", e => {
    uiEl("stop").blur();
    console.info("[AutoBot] stop click:", {
      isTrusted: e.isTrusted,
      detail: e.detail,
      x: e.clientX,
      y: e.clientY,
      hasFocus: document.hasFocus(),
      visibility: document.visibilityState,
    });
    if ((running || autoStartPending) && Date.now() > stopArmUntil) {
      stopArmUntil = Date.now() + 2000;
      uiEl("stop").textContent = "■ Bấm lại để tắt";
      const miniBtn = uiEl("mini-toggle-btn");
      if (miniBtn) {
        miniBtn.classList.add("is-confirming");
        miniBtn.textContent = "!";
        miniBtn.title = "Bấm lại trong 2s để xác nhận tắt";
        miniBtn.setAttribute("aria-label", miniBtn.title);
      }
      log("Đã bấm Tắt (1/2) — bấm lại trong 2s để xác nhận dừng.", "warn");
      clearTimeout(stopArmTimer);
      stopArmTimer = window.setTimeout(resetStopConfirm, 2000);
      return;
    }
    resetStopConfirm();
    stop("Đã tắt và hủy thao tác tự động đang chờ.");
  });
  window.addEventListener("keydown", e => {
    if (e.key === "Escape") stop("Đã tắt bằng Esc và hủy thao tác tự động đang chờ.");
  }, true);
  window.addEventListener("offline", () => stop("Mất kết nối mạng."));
  function stopForUnload() {
    if (running || autoStartPending) {
      rememberRunning(true);
    }
    stop("Rời trang hoặc reload.", true);
  }
  window.addEventListener("pagehide", stopForUnload);
  window.addEventListener("beforeunload", stopForUnload);

  log("Sẵn sàng. Chọn tab để thiết lập; bật/tắt nhóm chạy và thứ tự ưu tiên trong Cài đặt.");

  // Respect saved RUN_STATE_KEY on page load ("0" stays stopped; "1" or null auto-starts).
  {
    let savedRunState = null;
    try { savedRunState = localStorage.getItem(RUN_STATE_KEY); } catch {}
    if (savedRunState === "0") {
      log("Đang tắt.");
    } else {
      autoStartPending = true;
      log("Tự động bật Auto Farmer: đang chờ game sẵn sàng.");
      let attempts = 0;
      function startWhenReady() {
        if (!autoStartPending) return;
        const reason = danger();
        if (reason === DIALOG_WAIT) {
          handleWaitingDialog();
          if (status) status.textContent = "Đang chờ hộp thoại đóng.";
          autoStartTimer = window.setTimeout(startWhenReady, 1000);
          return;
        }
        if (reason) return stop(reason);
        let ready = false;
        try {
          const state = scan();
          ready = state.saveState.playing && !!state.game.fruitPatches;
        } catch {}
        if (ready) {
          const startBtn = uiEl("start");
          if (startBtn) startBtn.click();
          return;
        }
        if (++attempts >= 120)
          return stop("Game chưa sẵn sàng sau 2 phút; hãy kiểm tra rồi bấm Bật.");
        autoStartTimer = window.setTimeout(startWhenReady, 1000);
      }
      autoStartTimer = window.setTimeout(startWhenReady, 1000);
    }
  }
})();
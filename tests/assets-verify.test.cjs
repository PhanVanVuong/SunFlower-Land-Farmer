const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const ASSETS_DIR = path.join(ROOT, "assets");
const SUNNYSIDE_FILE = path.join(ASSETS_DIR, "sunnyside.ts");
const HAS_LOCAL_ASSETS = fs.existsSync(ASSETS_DIR) && fs.existsSync(SUNNYSIDE_FILE);

const source = fs.readFileSync(path.join(ROOT, "sunflower_land_auto_farmer.js"), "utf8");

function loadIconApi() {
  const gdBody = source.slice(
    source.indexOf("  const SUPPORTED_POWER_SKILLS ="),
    source.indexOf("  const FLOWER_COMMON_SEEDS =")
  );
  const craftBody = source.slice(
    source.indexOf("  function craftingIcon("),
    source.indexOf("  function formatCraftDuration(")
  );
  const delBody = source.slice(
    source.indexOf("  function deliveryItemIcons("),
    source.indexOf("  function deliveryFindCookCandidate(")
  );
  return new Function(
    `${gdBody}\n${craftBody}\n${delBody}\nreturn { SALT_FISH_NAMES, SALT_FISH_ICONS, FERMENTATION_RECIPES, fermentationIcon, COOKING_FOODS, PET_ALL_FOODS, cookingIcon, craftingIcon, deliveryItemIcons };`
  )();
}

function buildLocalAssetIndex() {
  const localAssets = new Set();
  function walk(dir, rel = "") {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${ent.name}` : ent.name;
      if (ent.isDirectory()) walk(path.join(dir, ent.name), r);
      else localAssets.add(r);
    }
  }
  walk(ASSETS_DIR);

  const sunnysideText = fs.readFileSync(SUNNYSIDE_FILE, "utf8");
  const sunnysidePaths = new Set();
  for (const m of sunnysideText.matchAll(/\$\{CONFIG\.PROTECTED_IMAGE_URL\}\/([A-Za-z0-9_./-]+)/g)) {
    sunnysidePaths.add(m[1]);
  }
  return { localAssets, sunnysidePaths };
}

function verifyUrlExists(url, localAssets, sunnysidePaths) {
  assert.ok(typeof url === "string" && url.startsWith("https://"), `URL must start with https://: ${url}`);
  assert.ok(!/\s/.test(url), `URL must not contain whitespace: ${url}`);
  const mRaw = url.match(/^https:\/\/raw\.githubusercontent\.com\/sunflower-land\/sunflower-land\/main\/src\/assets\/(.+)$/);
  if (mRaw) {
    assert.ok(localAssets.has(mRaw[1]), `Missing raw asset in local assets/: ${mRaw[1]}`);
    return "raw";
  }
  const mGa = url.match(/^https:\/\/sunflower-land\.com\/game-assets\/(.+)$/);
  if (mGa) {
    const rel = mGa[1];
    if (/^crops\/[a-z0-9_]+\/(seed|crop)\.png$/.test(rel)) return "ga-crop";
    assert.ok(sunnysidePaths.has(rel), `Missing game-assets path in assets/sunnyside.ts: ${rel}`);
    return "ga";
  }
  assert.fail(`Unexpected icon host: ${url}`);
}

test("012-US1: deliveryItemIcons fixes broken items, blocks 404 crafting fallback for non-crafting items, and panel-controls normalizes Crystal Leaf Seed", (t) => {
  const api = loadIconApi();

  // Strict craftingIcon returns [] for non-crafting items
  for (const nonCraft of ["Sunflower", "Crab", "Old Bottle", "Camel Bone", "Saltwort", "Crystal Leaf"]) {
    assert.deepEqual(api.craftingIcon(nonCraft, true), [], `strict craftingIcon must return [] for ${nonCraft}`);
  }
  // Delivery crops go directly to game-assets/crops without crafting 404s first
  assert.equal(api.deliveryItemIcons("Sunflower")[0], "https://sunflower-land.com/game-assets/crops/sunflower/crop.png");
  assert.equal(api.deliveryItemIcons("Crystal Leaf")[0], "https://sunflower-land.com/game-assets/crops/crystal_leaf/crop.png");
  assert.equal(api.deliveryItemIcons("Saltwort")[0], "https://sunflower-land.com/game-assets/crops/saltwort/crop.png");
  assert.equal(api.deliveryItemIcons("Broccoli")[0], "https://sunflower-land.com/game-assets/crops/brocolli/crop.png");

  // panel-controls crop seed slug normalizes whitespace -> "_"
  assert.ok(
    source.includes('cropName === "Broccoli" ? "brocolli" : cropName.toLowerCase().replace(/\\s+/g, "_")'),
    "panel-controls.js must normalize crop seed whitespace to underscores"
  );

  if (!HAS_LOCAL_ASSETS) {
    t.skip("local assets/ folder not present");
    return;
  }
  const { localAssets, sunnysidePaths } = buildLocalAssetIndex();
  const fixedItems = [
    "Seaweed", "Celestine", "Lunara", "Duskberry", "Crab", "Starfish", "Coral",
    "Sea Cucumber", "Clam Shell", "Sand", "Pirate Bounty", "Old Bottle", "Camel Bone",
    "Pearl", "Pipi", "Acorn", "Ruffroot", "Moonfur", "Chewed Bone", "Ribbon",
    "Frost Pebble", "Fossil Shell", "Wild Grass",
  ];
  for (const item of fixedItems) {
    const urls = api.deliveryItemIcons(item);
    assert.ok(urls.length > 0, `No URLs for ${item}`);
    verifyUrlExists(urls[0], localAssets, sunnysidePaths);
  }
});

test("012-US2: all 76 Aged and Prime Aged fish resolve dedicated aged/generated icons with fresh fish fallback", (t) => {
  const api = loadIconApi();
  assert.equal(api.SALT_FISH_NAMES.length, 38);

  if (!HAS_LOCAL_ASSETS) {
    t.skip("local assets/ folder not present");
    return;
  }
  const { localAssets, sunnysidePaths } = buildLocalAssetIndex();
  for (const fish of api.SALT_FISH_NAMES) {
    for (const prefix of ["Aged ", "Prime Aged "]) {
      const urls = api.deliveryItemIcons(`${prefix}${fish}`);
      assert.ok(urls.length >= 2, `Expected primary aged icon + fresh fallback for ${prefix}${fish}`);
      assert.match(urls[0], /\/fish\/aged\/generated\/(prime-)?aged-[a-z0-9-]+\.webp$/);
      verifyUrlExists(urls[0], localAssets, sunnysidePaths);
      verifyUrlExists(urls[1], localAssets, sunnysidePaths);
    }
  }
});

test("012-US3: game-assets priority & 100% match across cooking, fermentation, fish, crafting, and flowers", (t) => {
  const api = loadIconApi();

  // game-assets priority checks
  assert.equal(api.cookingIcon("Fish Oil"), "https://sunflower-land.com/game-assets/animals/foods/fish_oil.webp");
  for (const item of ["coins", "Fish Oil", "Giant Isopod", "Crab", "Acorn", "Ruffroot", "Moonfur", "Cushion", "Timber", "Basic Bed", "Egg", "Milk", "Wood", "Stone"]) {
    const u0 = api.deliveryItemIcons(item)[0];
    assert.ok(u0.startsWith("https://sunflower-land.com/game-assets/"), `${item} must prioritize game-assets, got ${u0}`);
  }
  // Fallback raw URL preserved for dual-source items
  assert.equal(api.deliveryItemIcons("coins")[1], "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/icons/coins.webp");
  assert.equal(api.deliveryItemIcons("Fish Oil")[1], "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/processedFoods/fish_oil.webp");
  assert.equal(api.deliveryItemIcons("Giant Isopod")[1], "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/fish/isopod.webp");

  if (!HAS_LOCAL_ASSETS) {
    t.skip("local assets/ folder not present");
    return;
  }
  const { localAssets, sunnysidePaths } = buildLocalAssetIndex();

  // All cooking & pet foods
  const allFoods = [...new Set([...Object.values(api.COOKING_FOODS).flat(), ...api.PET_ALL_FOODS])];
  for (const food of allFoods) {
    verifyUrlExists(api.cookingIcon(food), localAssets, sunnysidePaths);
  }

  // All fermentation recipes
  const seenFerm = new Set();
  for (const r of Object.keys(api.FERMENTATION_RECIPES)) {
    const u = api.fermentationIcon(r);
    if (seenFerm.has(u)) continue;
    seenFerm.add(u);
    verifyUrlExists(u, localAssets, sunnysidePaths);
  }

  // All 38 salt fish
  for (const fish of api.SALT_FISH_NAMES) {
    const slug = api.SALT_FISH_ICONS[fish] || fish.toLowerCase().replace(/ /g, "_");
    verifyUrlExists(`https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/fish/${slug}.png`, localAssets, sunnysidePaths);
  }

  // Crafting: 11 materials + specialIcons (including 5 sfts/ beds) + dolls + bears
  const craftKnown = [
    "Cushion", "Timber", "Bee Box", "Crimsteel", "Merino Cushion", "Ocean's Treasure",
    "Royal Bedding", "Royal Ornament", "Kelp Fibre", "Hardened Leather", "Synthetic Fabric",
    "Basic Bed", "Floral Bed", "Double Bed", "Messy Bed", "Pearl Bed", "Pet Bed", "Salt Crystal Bed",
    "Sizzle Doll", "Cluck Doll", "Pig Doll", "Basic Bear", "Bear Trap", "Jacuzzi Bear", "Pig Plush",
    "Doll", "Bloom Doll", "Salt Doll", "Lunar Doll", "Juicy Doll", "Wooly Doll", "Moo Doll",
    "Lumber Doll", "Shadow Doll", "Angler Doll", "Harvest Doll", "Sturdy Bed", "Fisher Bed",
    "Desert Bed", "Cow Bed", "Pirate Bed", "Royal Bed", "Chef Bear", "Farmer Bear", "Sunflower Bear",
  ];
  for (const item of craftKnown) {
    const urls = api.craftingIcon(item, true);
    assert.ok(urls.length > 0, `Expected craftingIcon(true) match for ${item}`);
    verifyUrlExists(urls[0], localAssets, sunnysidePaths);
  }

  // Flowers: 7 flower seeds + 50 bred flowers
  for (const seed of ["Sunpetal Seed", "Bloom Seed", "Lily Seed", "Lavender Seed", "Gladiolus Seed", "Clover Seed", "Edelweiss Seed"]) {
    verifyUrlExists(`https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/flowers/${seed.toLowerCase().replace(/ /g, "_")}.webp`, localAssets, sunnysidePaths);
  }
  for (const sp of ["Pansy", "Cosmos", "Balloon Flower", "Daffodil", "Carnation", "Lotus", "Edelweiss", "Gladiolus", "Lavender", "Clover"]) {
    for (const col of ["Red", "Yellow", "Purple", "White", "Blue"]) {
      const slug = `${col} ${sp}`.toLowerCase().replace(/[ -]+/g, "_");
      assert.ok(
        localAssets.has(`flowers/${slug}.webp`) || localAssets.has(`flowers/${slug}.png`),
        `Missing flower asset for ${col} ${sp}`
      );
    }
  }
});

test("012-US4: .gitignore excludes local assets/ mirror cleanly", () => {
  const gitignore = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8");
  assert.ok(/(?:^|\r?\n)assets\/(?:\r?\n|$)/.test(gitignore), ".gitignore must contain assets/");
});

test("013-panel-icons: all PANEL_GAME_ICONS URLs exist in sunnyside.ts / local assets/, zero tofu rock emoji remains, and zero inline onerror handlers", (t) => {
  const start = source.indexOf("  const PANEL_GA =");
  const end = source.indexOf("  function panelIconHtml(", start);
  assert.ok(start > 0 && end > start, "PANEL_GAME_ICONS block must exist in bundled script");
  const panelIcons = new Function(`${source.slice(start, end)}; return PANEL_GAME_ICONS;`)();
  const keys = Object.keys(panelIcons);
  assert.ok(keys.length >= 65, `Expected >= 65 panel icon entries, got ${keys.length}`);

  // No broken tofu rock or coin emoji anywhere in bundled script
  assert.equal(/🪨/u.test(source), false, "No broken rock emoji 🪨 may remain in bundled script");
  assert.equal(/🪙/u.test(source), false, "No broken coin emoji 🪙 may remain in bundled script");

  // CSP-safe: panelIconHtml must not emit inline onerror=
  const fnEnd = source.indexOf("  const host =", end);
  const panelIconFn = source.slice(end, fnEnd);
  assert.equal(/onerror\s*=/i.test(panelIconFn), false, "panelIconHtml must not use inline onerror=");

  if (!HAS_LOCAL_ASSETS) {
    t.skip("local assets/ folder not present");
    return;
  }
  const { localAssets, sunnysidePaths } = buildLocalAssetIndex();
  for (const [key, url] of Object.entries(panelIcons)) {
    verifyUrlExists(url, localAssets, sunnysidePaths);
  }

  // Delivery tools, desert/beach treasures, fertilizers & animal foods
  const api = loadIconApi();
  const extraDeliveryItems = [
    "Sand Shovel", "Sand Drill", "Oil Drill", "Salt Rake", "Axe", "Pickaxe",
    "Stone Pickaxe", "Iron Pickaxe", "Gold Pickaxe", "Rod", "Shovel", "Rusty Shovel",
    "Power Shovel", "Crab Pot", "Mariner Pot", "Hammer",
    "Hieroglyph", "Scarab", "Vase", "Cockle Shell", "Amber Fossil", "Dinosaur Bone",
    "Wooden Compass", "Iron Compass", "Emerald Compass", "Treasure Map",
    "Sprout Mix", "Rapid Root", "Fruitful Blend", "Fishing Lure",
    "Kernel Blend", "Hay", "NutriBarley", "Mixed Grain", "Barn Delight", "Omnifeed",
  ];
  for (const item of extraDeliveryItems) {
    const urls = api.deliveryItemIcons(item);
    assert.ok(urls.length > 0, `Missing deliveryItemIcons for ${item}`);
    verifyUrlExists(urls[0], localAssets, sunnysidePaths);
  }
});

test("014-delivery-game-ui: new Delivery UI icons exist in PANEL_GAME_ICONS & local assets/, and renderDeliveryOrders is CSP-safe", (t) => {
  const start = source.indexOf("  const PANEL_GA =");
  const end = source.indexOf("  function panelIconHtml(", start);
  const panelIcons = new Function(`${source.slice(start, end)}; return PANEL_GAME_ICONS;`)();
  const requiredKeys = [
    "delivery-confirm",
    "delivery-heart",
    "delivery-medal",
    "delivery-npc-fallback",
    "delivery-ticket-duende",
    "delivery-ticket-ascension",
    "delivery-ticket-salt",
  ];
  for (const k of requiredKeys) {
    assert.ok(panelIcons[k], `Missing PANEL_GAME_ICONS key: ${k}`);
  }

  const rStart = source.indexOf("  function renderDeliveryOrders(");
  const rEnd = source.indexOf("  function tickDelivery(", rStart);
  assert.ok(rStart > 0 && rEnd > rStart, "renderDeliveryOrders block must exist");
  const renderFn = source.slice(rStart, rEnd);
  assert.equal(/\.onerror\s*=|onerror\s*=/i.test(renderFn), false, "renderDeliveryOrders must not assign .onerror or inline onerror=");

  if (!HAS_LOCAL_ASSETS) {
    t.skip("local assets/ folder not present");
    return;
  }
  const { localAssets, sunnysidePaths } = buildLocalAssetIndex();
  for (const k of requiredKeys) {
    verifyUrlExists(panelIcons[k], localAssets, sunnysidePaths);
  }
});

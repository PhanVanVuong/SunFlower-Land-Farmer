const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const assert = require("node:assert/strict");

const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, "utf8");
const boostBody = source.slice(
  source.indexOf("  function randomCropId("),
  source.indexOf("  function phaserPlotWeatherLocked(")
);
const cropBody = source.slice(
  source.indexOf("  let _lastCropDiagAt = 0;"),
  source.indexOf("  function clickHost(")
);

const {
  BOOST_EXPIRY_MS,
  mergeBoostWindows,
  collectBoostWindows,
  weatherFloodWindows,
  workAccruedAt,
  computeReadyAt,
  phaserCropWindows,
  phaserCropReady,
  phaserFruitStage,
  phaserTreeReadyAt,
  phaserStoneReadyAt,
} = new Function(
  `${boostBody}\n${cropBody}\nreturn { BOOST_EXPIRY_MS, mergeBoostWindows, collectBoostWindows, weatherFloodWindows, workAccruedAt, computeReadyAt, phaserCropWindows, phaserCropReady, phaserFruitStage, phaserTreeReadyAt, phaserStoneReadyAt };`
)();

test("mergeBoostWindows merges overlapping, adjacent, and nested intervals while preserving disjoint ones", () => {
  const merged = mergeBoostWindows([
    { from: 200, to: 400, speed: 2 },
    { from: 100, to: 200, speed: 2 },
    { from: 250, to: 350, speed: 2 },
    { from: 600, to: 800, speed: 2 },
    { from: 500, to: 400, speed: 2 }, // invalid
    { from: NaN, to: 900, speed: 2 }, // invalid
  ]);
  assert.deepEqual(merged, [
    { from: 100, to: 400, speed: 2 },
    { from: 600, to: 800, speed: 2 },
  ]);
});

test("collectBoostWindows merges Super Totem + Time Warp Totem to 2x (never 4x) and ignores unplaced collectibles", () => {
  const t0 = 1_000_000;
  const game = {
    collectibles: {
      "Super Totem": [
        { coordinates: { x: 1, y: 1 }, createdAt: t0 },
        { createdAt: t0 }, // unplaced in inventory -> must be ignored
      ],
      "Time Warp Totem": [
        { coordinates: { x: 2, y: 2 }, createdAt: t0 + 1000 },
      ],
      "Harvest Hourglass": [
        { createdAt: t0 }, // unplaced in inventory -> must be ignored
      ],
    },
    boostHistory: {
      "Time Warp Totem": [{ from: t0, to: t0 + 7200000 }],
    },
  };
  const windows = collectBoostWindows(game, {
    "Super Totem": 2,
    "Time Warp Totem": 2,
    "Harvest Hourglass": 1.35,
  });
  // Only 1 merged 2x Totem window; Harvest Hourglass unplaced is ignored
  assert.equal(windows.length, 1);
  assert.equal(windows[0].speed, 2);
  // 10 minutes elapsed under merged Totem -> 20 minutes work (not 40 minutes)
  assert.equal(workAccruedAt(t0, t0 + 600000, windows), 1200000);

  // Removed collectible with removedAt still contributes its historical [createdAt, removedAt] window
  const removedGame = {
    collectibles: {
      "Harvest Hourglass": [{ createdAt: t0, removedAt: t0 + 600000 }],
    },
  };
  const removedWins = collectBoostWindows(removedGame, { "Harvest Hourglass": 1.35 });
  assert.deepEqual(removedWins, [{ from: t0, to: t0 + 600000, speed: 1.35 }]);
});

test("phaserCropWindows applies 0.5x flood slowdown unless protected by Guardian or Sandbag", () => {
  const t0 = 10_000_000;
  // Sunflower baseDurationMs = 60,000ms
  const plot = { crop: { name: "Sunflower", plantedAt: t0, baseDurationMs: 60000 } };
  const floodForecast = [{ name: "flood", startAt: t0, endAt: t0 + 120000 }];

  const unprotectedGame = {
    collectibles: {},
    weather: { forecast: floodForecast },
  };
  // After 60s of flood (0.5x), only 30s of work accrued -> NOT ready
  assert.equal(phaserCropReady(plot, unprotectedGame, t0 + 60000), false);
  // After 120s of flood (0.5x), 60s of work accrued -> ready
  assert.equal(phaserCropReady(plot, unprotectedGame, t0 + 120000), true);
  assert.equal(computeReadyAt(t0, 60000, phaserCropWindows(plot, unprotectedGame)), t0 + 120000);

  // Protected by Sandbag -> normal 1x speed -> ready at 60s
  const sandbagGame = {
    collectibles: { Sandbag: [{ coordinates: { x: 0, y: 0 }, createdAt: t0 - 1000 }] },
    weather: { forecast: floodForecast },
  };
  assert.equal(phaserCropReady(plot, sandbagGame, t0 + 60000), true);

  // Protected by Season Guardian -> normal 1x speed -> ready at 60s
  const guardianGame = {
    collectibles: { "Spring Guardian": [{ coordinates: { x: 0, y: 0 }, createdAt: t0 - 1000 }] },
    weather: { forecast: floodForecast },
  };
  assert.equal(phaserCropReady(plot, guardianGame, t0 + 60000), true);
});

test("006-US1: BOOST_EXPIRY_MS matches upstream durations and Golden Shrine proxies supported shrines without double-stacking", () => {
  assert.equal(BOOST_EXPIRY_MS["Time Warp Totem"], 4 * 3600000);
  assert.equal(BOOST_EXPIRY_MS["Harvest Hourglass"], 9 * 3600000);
  assert.equal(BOOST_EXPIRY_MS["Orchard Hourglass"], 8 * 3600000);
  assert.equal(BOOST_EXPIRY_MS["Ore Hourglass"], 5 * 3600000);
  assert.equal(BOOST_EXPIRY_MS["Blossom Hourglass"], 12 * 3600000);
  assert.equal(BOOST_EXPIRY_MS["Stag Shrine"], 7 * 86400000);
  assert.equal(BOOST_EXPIRY_MS["Collie Shrine"], 7 * 86400000);
  assert.equal(BOOST_EXPIRY_MS["Tortoise Shrine"], 7 * 86400000);
  assert.equal(BOOST_EXPIRY_MS["Boar Shrine"], 7 * 86400000);
  assert.equal(BOOST_EXPIRY_MS["Legendary Shrine"], 24 * 3600000);
  assert.equal(BOOST_EXPIRY_MS["Obsidian Shrine"], 14 * 86400000);

  const t0 = 5_000_000;
  // Extended Harvest Hourglass (9h + 1h extended = 10h)
  const extGame = {
    collectibles: {
      "Harvest Hourglass": [{ coordinates: { x: 1, y: 1 }, createdAt: t0, extendedMs: 3600000 }],
    },
  };
  const extWins = collectBoostWindows(extGame, { "Harvest Hourglass": 1.35 });
  assert.deepEqual(extWins, [{ from: t0, to: t0 + 10 * 3600000, speed: 1.35 }]);

  // Golden Shrine placed + Sparrow Shrine placed -> merged into 1 single 1.35x window (not stacked twice)
  const goldenGame = {
    collectibles: {
      "Golden Shrine": [{ coordinates: { x: 0, y: 0 }, placedAt: t0 }],
      "Sparrow Shrine": [{ coordinates: { x: 1, y: 0 }, createdAt: t0 + 1000 }],
    },
  };
  const sparrowWins = collectBoostWindows(goldenGame, { "Sparrow Shrine": 1.35 });
  assert.equal(sparrowWins.length, 1);
  assert.equal(sparrowWins[0].from, t0);
  assert.equal(sparrowWins[0].speed, 1.35);
  assert.equal(workAccruedAt(t0, t0 + 100000, sparrowWins), 135000);

  // Golden Shrine does NOT proxy Legendary Shrine or Trading Shrine
  const legWins = collectBoostWindows(goldenGame, { "Legendary Shrine": 2 });
  assert.deepEqual(legWins, []);

  // Golden Shrine in boostHistory applies to Stag Shrine
  const histGame = {
    collectibles: {},
    boostHistory: { "Golden Shrine": [{ from: t0, to: t0 + 3600000 }] },
  };
  assert.deepEqual(
    collectBoostWindows(histGame, { "Stag Shrine": 1.35 }),
    [{ from: t0, to: t0 + 3600000, speed: 1.35 }]
  );
});

test("006-US2: Sun Shower distinguishes 1-day (2x/3x/4x) vs multi-day (1.3x/1.6x/2x) and Flood slows Fruit, Tree, Stone by 0.5x", () => {
  const oneDayStart = Date.UTC(2026, 11, 28, 0, 0, 0);
  const oneDayPlot = { crop: { name: "Sunflower", plantedAt: oneDayStart, baseDurationMs: 120000 } };
  const oneDayForecast = [{ name: "sunshower", startAt: oneDayStart, endAt: oneDayStart + 86400000 }];

  // 1-day base 2x -> 120s work in 60s
  assert.equal(computeReadyAt(oneDayStart, 120000, phaserCropWindows(oneDayPlot, { collectibles: {}, weather: { forecast: oneDayForecast } })), oneDayStart + 60000);
  // 1-day with Shade Cloth 3x -> 120s work in 40s
  assert.equal(computeReadyAt(oneDayStart, 120000, phaserCropWindows(oneDayPlot, {
    collectibles: { "Shade Cloth": [{ coordinates: { x: 0, y: 0 }, createdAt: oneDayStart }] },
    weather: { forecast: oneDayForecast },
  })), oneDayStart + 40000);
  // 1-day with Shade Cloth + Guardian 4x -> 120s work in 30s
  assert.equal(computeReadyAt(oneDayStart, 120000, phaserCropWindows(oneDayPlot, {
    collectibles: {
      "Shade Cloth": [{ coordinates: { x: 0, y: 0 }, createdAt: oneDayStart }],
      "Winter Guardian": [{ coordinates: { x: 1, y: 0 }, createdAt: oneDayStart }],
    },
    weather: { forecast: oneDayForecast },
  })), oneDayStart + 30000);

  // Legacy multi-day (> 24h before 2026-12-28) -> base 1.3x
  const oldStart = Date.UTC(2026, 10, 1, 0, 0, 0);
  const multiForecast = [{ name: "sunshower", startAt: oldStart, endAt: oldStart + 3 * 86400000 }];
  const oldPlot = { crop: { name: "Sunflower", plantedAt: oldStart, baseDurationMs: 130000 } };
  assert.equal(computeReadyAt(oldStart, 130000, phaserCropWindows(oldPlot, { collectibles: {}, weather: { forecast: multiForecast } })), oldStart + 100000);

  // Flood 0.5x on Fruit, Tree, Stone
  const t0 = 20_000_000;
  const floodGame = {
    collectibles: {},
    weather: { forecast: [{ name: "flood", startAt: t0, endAt: t0 + 10_000_000 }] },
  };
  const patch = { fruit: { name: "Tomato", plantedAt: t0, harvestsLeft: 3, baseDurationMs: 100000 } };
  assert.equal(phaserFruitStage(patch, floodGame, t0 + 150000), "Seedling");
  assert.equal(phaserFruitStage(patch, floodGame, t0 + 200000), "Replenished");

  const tree = { wood: { choppedAt: t0, baseDurationMs: 100000 } };
  assert.equal(phaserTreeReadyAt(tree, floodGame), t0 + 200000);

  const rock = { stone: { minedAt: t0, baseDurationMs: 100000 } };
  assert.equal(phaserStoneReadyAt(rock, floodGame), t0 + 200000);

  // Protected by Sandbag -> no 0.5x slowdown
  const safeGame = {
    collectibles: { Sandbag: [{ coordinates: { x: 0, y: 0 }, createdAt: t0 }] },
    weather: floodGame.weather,
  };
  assert.equal(phaserTreeReadyAt(tree, safeGame), t0 + 100000);
  assert.equal(phaserStoneReadyAt(rock, safeGame), t0 + 100000);
});

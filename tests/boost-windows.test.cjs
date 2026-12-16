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
  source.indexOf("  function phaserFruitStage(")
);

const {
  mergeBoostWindows,
  collectBoostWindows,
  workAccruedAt,
  computeReadyAt,
  phaserCropWindows,
  phaserCropReady,
} = new Function(
  `${boostBody}\n${cropBody}\nreturn { mergeBoostWindows, collectBoostWindows, workAccruedAt, computeReadyAt, phaserCropWindows, phaserCropReady };`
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

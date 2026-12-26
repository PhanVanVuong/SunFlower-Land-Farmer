const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
test('sleeping hens wait until waking, with care only at its scheduled time', () => {
  const body = source.slice(source.indexOf('  function henAwakeAt('), source.indexOf('  function henFeedShortfall('));
  const controls = { '#hen-care': { checked: false }, '#hen-feed': { checked: true }, '#hen-collect': { checked: true }, '#hen-timing-status': {} };
  const schedule = new Function('ui', 'uiEl', `const henTools=new Set(['Brush']),henBlockedMeals=new Map(); ${body}; return henSchedule;`)({ querySelector: id => controls[id] }, id => controls[`#${id}`]);
  const game = { inventory: { Brush: 1 }, henHouse: { animals: { 1: { state: 'sleeping', asleepAt: 1000, awakeAt: 91000, item: 'Brush' } } } };
  assert.equal(schedule(game, 2000).ready, false);
  assert.equal(schedule(game, 2000).next, 92000);
  assert.equal(schedule(game, 92000).ready, true);
  controls['#hen-care'].checked = true;
  assert.equal(schedule(game, 2000).next, 32000);
  assert.equal(schedule(game, 32000).ready, true);
});
test('power cooldown follows rank and previous use timestamp', () => {
  const body = source.slice(source.indexOf('  function powerReadyAt('), source.indexOf('  function tickPower('));
  const readyAt = new Function(`${body}; return powerReadyAt;`)();
  const game = { bumpkin: { skills: { 'Tree Blitz': 3 }, previousPowerUseAt: { 'Tree Blitz': 1000 } } };
  assert.equal(readyAt(game, 'Tree Blitz'), 1000 + 12 * 3600000);
  game.bumpkin.equipped = { tool: "Luna's Crescent" };
  assert.equal(readyAt(game, 'Tree Blitz'), 1000 + 6 * 3600000);
});

test('006-US3: henAwakeAt applies per-species shrines (Bantam/Collie/none) and Golden Shrine without double-stacking', () => {
  const body = source.slice(source.indexOf('  function henAwakeAt('), source.indexOf('  function henFeedShortfall('));
  const henAwakeAt = new Function(`${body}; return henAwakeAt;`)();
  const t0 = 1_000_000;
  const baseMs = 135_000; // 100_000ms under 1.35x

  // Chicken uses Bantam Shrine, ignores Collie Shrine
  const gBantam = { collectibles: { 'Bantam Shrine': [{ coordinates: { x: 0, y: 0 }, createdAt: t0 }] } };
  const gCollie = { collectibles: { 'Collie Shrine': [{ coordinates: { x: 0, y: 0 }, createdAt: t0 }] } };
  assert.equal(henAwakeAt({ type: 'Chicken', asleepAt: t0, baseDurationMs: baseMs }, gBantam), t0 + 100_000);
  assert.equal(henAwakeAt({ type: 'Chicken', asleepAt: t0, baseDurationMs: baseMs }, gCollie), t0 + 135_000);

  // Cow & Sheep use Collie Shrine, ignore Bantam Shrine
  assert.equal(henAwakeAt({ type: 'Cow', asleepAt: t0, baseDurationMs: baseMs }, gCollie), t0 + 100_000);
  assert.equal(henAwakeAt({ type: 'Sheep', asleepAt: t0, baseDurationMs: baseMs }, gCollie), t0 + 100_000);
  assert.equal(henAwakeAt({ type: 'Cow', asleepAt: t0, baseDurationMs: baseMs }, gBantam), t0 + 135_000);

  // Pig gets no shrine boost even with Golden Shrine
  const gGolden = {
    collectibles: {
      'Golden Shrine': [{ coordinates: { x: 1, y: 1 }, placedAt: t0 }],
      'Bantam Shrine': [{ coordinates: { x: 2, y: 2 }, createdAt: t0 }],
    },
  };
  assert.equal(henAwakeAt({ type: 'Pig', asleepAt: t0, baseDurationMs: baseMs }, gGolden), t0 + 135_000);
  // Chicken with both Golden Shrine + Bantam Shrine -> merged 1.35x (not 1.35^2)
  assert.equal(henAwakeAt({ type: 'Chicken', asleepAt: t0, baseDurationMs: baseMs }, gGolden), t0 + 100_000);
  // Cow with Golden Shrine -> proxies Collie Shrine 1.35x
  assert.equal(henAwakeAt({ type: 'Cow', asleepAt: t0, baseDurationMs: baseMs }, gGolden), t0 + 100_000);
});

test('006-US3: powerReadyAt matches all 8 Power Skills x 3 ranks and cooldown wearables', () => {
  const body = source.slice(source.indexOf('  function powerReadyAt('), source.indexOf('  function tickPower('));
  const powerReadyAt = new Function(`${body}; return powerReadyAt;`)();
  const expected = {
    'Instant Growth': [72, 60, 48],
    'Tree Blitz': [24, 18, 12],
    'Salt Surge': [72, 60, 48],
    'Barnyard Rouse': [120, 96, 84],
    'Petal Blessed': [96, 84, 72],
    'Instant Gratification': [96, 84, 72],
    'Greenhouse Guru': [96, 84, 72],
    'Grease Lightning': [96, 84, 72],
  };
  const usedAt = 5000;
  for (const [skill, ranks] of Object.entries(expected)) {
    ranks.forEach((hrs, idx) => {
      const rank = idx + 1;
      const g = { bumpkin: { skills: { [skill]: rank }, previousPowerUseAt: { [skill]: usedAt } } };
      assert.equal(powerReadyAt(g, skill), usedAt + hrs * 3600000, `${skill} rank ${rank}`);
    });
  }
  // Both Luna's Crescent (0.5x) on Bumpkin and Ascension Staff (0.9x) on Farm Hand -> 0.45x
  const gBoth = {
    bumpkin: {
      skills: { 'Instant Growth': 3 },
      previousPowerUseAt: { 'Instant Growth': usedAt },
      equipped: { tool: "Luna's Crescent" },
    },
    farmHands: { bumpkins: { 1: { equipped: { tool: 'Ascension Staff' } } } },
  };
  assert.equal(powerReadyAt(gBoth, 'Instant Growth'), usedAt + 48 * 3600000 * 0.5 * 0.9);
});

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

test("007-US1: henAwakeAt applies Shrine to legacy animals without baseDurationMs and henCareAt allows caring when state==='ready' while sleeping", () => {
  const body = source.slice(source.indexOf('  function henAwakeAt('), source.indexOf('  function henFeedShortfall('));
  const { henAwakeAt, henCareAt } = new Function(`${body}; return { henAwakeAt, henCareAt };`)();
  const t0 = 1_000_000;

  // Legacy animal (baseDurationMs === undefined) with Bantam Shrine -> 135_000ms sleep finishes in 100_000ms
  const gBantam = { collectibles: { 'Bantam Shrine': [{ coordinates: { x: 0, y: 0 }, createdAt: t0 }] } };
  assert.equal(henAwakeAt({ type: 'Chicken', asleepAt: t0, awakeAt: t0 + 135_000 }, gBantam), t0 + 100_000);

  // Legacy animal with Golden Shrine -> same 1.35x speedup
  const gGolden = { collectibles: { 'Golden Shrine': [{ coordinates: { x: 0, y: 0 }, placedAt: t0 }] } };
  assert.equal(henAwakeAt({ type: 'Chicken', asleepAt: t0, awakeAt: t0 + 135_000 }, gGolden), t0 + 100_000);

  // Newly bought animal (asleepAt: 0, awakeAt: 0) -> 0
  assert.equal(henAwakeAt({ type: 'Chicken', asleepAt: 0, awakeAt: 0 }, gBantam), 0);

  // Sleeping chicken with state === 'ready' (banked claim or post-love level-up) still gets care slots 1 & 2
  const awakeAt = t0 + 90_000;
  // Slot 1: lovedAt <= asleepAt resets count to 0 -> care at t0 + 30_000
  assert.equal(henCareAt({ state: 'ready', asleepAt: t0, lovedAt: t0 - 5000, lovesThisSleep: 2 }, awakeAt), t0 + 30_000);
  // Slot 2: loved once at t0 + 30_000 -> next care at t0 + 60_000
  assert.equal(henCareAt({ state: 'ready', asleepAt: t0, lovedAt: t0 + 30_000, lovesThisSleep: 1 }, awakeAt), t0 + 60_000);
  // Cap at 2 loves per sleep -> Infinity
  assert.equal(henCareAt({ state: 'ready', asleepAt: t0, lovedAt: t0 + 60_000, lovesThisSleep: 2 }, awakeAt), Infinity);
});

test('007-US3: henSchedule formats #hen-timing-status with Chăm/Thức label and countdown and returns nextKind', () => {
  const body = source.slice(source.indexOf('  function henAwakeAt('), source.indexOf('  function henFeedShortfall('));
  const controls = {
    'hen-care': { checked: true },
    'hen-feed': { checked: true },
    'hen-collect': { checked: true },
    'hen-timing-status': { textContent: '' },
  };
  const { henSchedule, henFormatCountdown } = new Function(
    'uiEl',
    `const henTools=new Set(['Brush']), henBlockedMeals=new Map(); ${body}; return { henSchedule, henFormatCountdown };`
  )(id => controls[id]);

  assert.equal(henFormatCountdown(10_000), '1p');
  assert.equal(henFormatCountdown(12 * 60_000), '12p');
  assert.equal(henFormatCountdown(120 * 60_000), '2g');
  assert.equal(henFormatCountdown(97 * 60_000), '1g 37p');

  const now = 1_000_000;
  // Care comes first (at +30m) while awake is at +90m
  const gameCare = {
    inventory: { Brush: 1 },
    henHouse: { animals: { 1: { state: 'idle', asleepAt: now, awakeAt: now + 90 * 60_000, item: 'Brush' } } },
  };
  const rCare = henSchedule(gameCare, now);
  assert.equal(rCare.ready, false);
  assert.equal(rCare.nextKind, 'Chăm');
  assert.match(controls['hen-timing-status'].textContent, /^Mốc tiếp theo: Chăm lúc .+ \(còn 31p\)\.$/);

  // Awake comes next when already loved twice (at +97m)
  const gameAwake = {
    inventory: { Brush: 1 },
    henHouse: { animals: { 1: { state: 'ready', asleepAt: now - 3 * 60_000, awakeAt: now + 97 * 60_000, lovedAt: now - 1000, lovesThisSleep: 2, item: 'Brush' } } },
  };
  const rAwake = henSchedule(gameAwake, now);
  assert.equal(rAwake.ready, false);
  assert.equal(rAwake.nextKind, 'Thức');
  assert.match(controls['hen-timing-status'].textContent, /^Mốc tiếp theo: Thức lúc .+ \(còn 1g 38p\)\.$/);
});

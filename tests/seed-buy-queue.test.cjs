const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
const runnerBody = source.slice(source.indexOf('  function taskAdvance('), source.indexOf('  const SUPPORTED_POWER_SKILLS ='));
const body = source.slice(source.indexOf('  const SEED_BUY_RULES ='), source.indexOf('  let henTask = null,'));

test('sold-out seed advances in the same Market, saves only after the final close', () => {
  const shop = { contains: el => el === shop };
  const snapshot = { blocked: false, dialogs: [shop] };
  const game = { coins: 1000, bumpkin: { experience: 1000000 }, season: { season: 'winter' }, inventory: { 'Cabbage Seed': 182, 'Crop Plot': 1 },
    stock: { 'Cabbage Seed': 0, 'Kale Seed': 10 } };
  const deps = {
    syncSeedInventory: () => {},
    ui: { querySelector: () => ({ checked: true }) }, uiEl: () => ({ checked: true }), CROP_SEASONS: { winter: [] },
    seasonalCropSeeds: () => ['Cabbage Seed', 'Kale Seed'],
    errorDialogSnapshot: () => snapshot, fibers: () => [], reactRoot: () => null,
    gameContext: () => ({ gameService: { getSnapshot: () => ({ context: { state: game }, matches: () => true }) } }),
    log: () => {}, stop: () => assert.fail('Unexpected timeout'),
  };
  const api = new Function(...Object.keys(deps), `let saving = null; ${runnerBody} ${body}
    return { tick: tickSeedBuy, set: value => seedBuyTask = value,
      get: () => seedBuyTask, saved: () => saving };`)(...Object.values(deps));
  api.set({ name: 'Cabbage Seed', kind: 'crop', shop, stage: 'buy', at: Date.now(),
    bought: true, queue: [{ name: 'Kale Seed', kind: 'crop' }] });
  api.tick();
  assert.equal(api.get().name, 'Kale Seed');
  assert.equal(api.get().stage, 'select');
  assert.equal(api.get().shop, shop);
  assert.equal(api.saved(), null);
  api.get().stage = 'buy';
  game.stock['Kale Seed'] = 0;
  api.tick();
  assert.equal(api.get().stage, 'close');
  assert.equal(api.saved(), null);
  snapshot.dialogs = [];
  api.tick();
  assert.equal(api.get(), null);
  assert.ok(api.saved());
});

const rules = new Function(`${body}; return { canBuySeed, seedBuyCapacity, seedBuyPrice, seedBuyBlocked, seedBuyConditions };`)();
function farm() {
  return { coins: 1000, bumpkin: { experience: 1000000, skills: {} },
    inventory: { 'Crop Plot': 1, 'Fruit Patch': 1, 'Flower Bed': 1 },
    stock: { 'Cabbage Seed': 100, 'Apple Seed': 20, 'Sunpetal Seed': 16 } };
}
test('skips full inventories, exhausted stock, insufficient coins and locked seeds', () => {
  for (const change of [g => g.inventory['Cabbage Seed'] = 450,
    g => g.stock['Cabbage Seed'] = 0, g => g.coins = 0,
    g => g.bumpkin.experience = 0, g => g.inventory['Crop Plot'] = 0]) {
    const g = farm(); change(g);
    assert.equal(rules.canBuySeed('Cabbage Seed', g), false);
  }
});
test('rechecks after planting or restock; honors Warehouse and fruit/flower capacities', () => {
  const g = farm(); g.inventory['Cabbage Seed'] = 450;
  assert.equal(rules.canBuySeed('Cabbage Seed', g), false);
  g.inventory['Cabbage Seed']--;
  assert.equal(rules.canBuySeed('Cabbage Seed', g), true);
  g.buildings = { Warehouse: [{ readyAt: 0 }] };
  assert.equal(rules.seedBuyCapacity('Cabbage Seed', g), 91);
  assert.equal(rules.seedBuyCapacity('Apple Seed', g), 36);
  assert.equal(rules.seedBuyCapacity('Sunpetal Seed', g), 50);
  g.stock['Cabbage Seed'] = 0;
  assert.equal(rules.canBuySeed('Cabbage Seed', g), false);
  g.stock['Cabbage Seed'] = 1;
  assert.equal(rules.canBuySeed('Cabbage Seed', g), true);
});
test('free seeds can be bought without coins, but only with built boost', () => {
  const g = farm(); g.coins = 0;
  g.collectibles = { Kuebiko: [{ readyAt: Date.now() + 60000 }] };
  assert.equal(rules.canBuySeed('Cabbage Seed', g), false);
  g.collectibles.Kuebiko[0].readyAt = 0;
  assert.equal(rules.canBuySeed('Cabbage Seed', g), true);
});
test('does not retry unavailable UI offer until purchasing conditions change', () => {
  const g = farm();
  rules.seedBuyBlocked.set('Cabbage Seed', rules.seedBuyConditions('Cabbage Seed', g));
  assert.equal(rules.canBuySeed('Cabbage Seed', g), false);
  g.inventory['Cabbage Seed'] = 2;
  assert.equal(rules.canBuySeed('Cabbage Seed', g), true);
  rules.seedBuyBlocked.clear();
});
test('does not open Market if every seed is unavailable', () => {
  const g = farm(); g.inventory['Cabbage Seed'] = 450;
  const deps = { ui: { querySelector: id => ({ checked: id === '#buy-seed-crop' }) }, uiEl: id => ({ checked: id === 'buy-seed-crop' }), CROP_SEASONS: { winter: [] },
    seasonalCropSeeds: () => ['Cabbage Seed'], FRUIT_SEASONS: { winter: [] },
    errorDialogSnapshot: () => assert.fail('Should not start Market task') };
  g.season = { season: 'winter' };
  const tick = new Function(...Object.keys(deps), `let activeKind, pending, preparedTarget, itemSelection, saving, power, henTask, compostTask, honeyTask;
    const kinds = ['crop']; ${body}; return tickSeedBuy;`)(...Object.values(deps));
  assert.equal(tick(g, 'crop'), false);
});
test('ended Chapter Crop Week event seeds stay unbuyable in Market, hidden when unowned, and selectable when owned', () => {
  const g = farm();
  g.stock['Crystal Leaf Seed'] = 36;
  g.stock['Saltwort Seed'] = 36;
  g.inventory['Crystal Leaf Seed'] = 0;
  g.inventory['Saltwort Seed'] = 0;
  g.features = { CHAPTER_CROP_WEEK_EARLY_ACCESS: true };
  assert.equal(rules.canBuySeed('Crystal Leaf Seed', g), false);
  assert.equal(rules.canBuySeed('Saltwort Seed', g), false);
  assert.equal(rules.seedBuyPrice('Crystal Leaf Seed', g), 10);
  assert.equal(rules.seedBuyPrice('Saltwort Seed', g), 10);
  const seasonSlice = source.slice(source.indexOf('  const CROP_SEASONS ='), source.indexOf('  const _uiCache ='));
  const seasonalCropSeeds = new Function(`${seasonSlice}; return seasonalCropSeeds;`)();
  for (const s of ['spring', 'summer', 'autumn', 'winter']) {
    const emptyList = seasonalCropSeeds(s, g);
    assert.equal(emptyList.includes('Crystal Leaf Seed'), false);
    assert.equal(emptyList.includes('Saltwort Seed'), false);
  }
  g.inventory['Crystal Leaf Seed'] = 5;
  g.inventory['Saltwort Seed'] = 2;
  for (const s of ['spring', 'summer', 'autumn', 'winter']) {
    const ownedList = seasonalCropSeeds(s, g);
    assert.equal(ownedList.includes('Crystal Leaf Seed'), true);
    assert.equal(ownedList.includes('Saltwort Seed'), true);
  }
});

test('seedBuyTask never auto-rebuys after CAPTCHA and closes + defers 30s on verify timeout with auto-recover', () => {
  const shop = { contains: el => el === shop, querySelectorAll: () => [] };
  const snapshot = { blocked: false, dialogs: [shop] };
  const game = { coins: 1000, bumpkin: { experience: 1000000 }, season: { season: 'winter' }, inventory: { 'Cabbage Seed': 10, 'Crop Plot': 1 },
    stock: { 'Cabbage Seed': 100 } };
  const clicks = [];
  const deps = {
    syncSeedInventory: () => {},
    ui: { querySelector: () => ({ checked: true }) },
    uiEl: id => ({ checked: id === 'auto-recover' || id === 'buy-seed-crop' }),
    CROP_SEASONS: { winter: [] },
    seasonalCropSeeds: () => ['Cabbage Seed'],
    errorDialogSnapshot: () => snapshot, fibers: () => [], reactRoot: () => null,
    gameContext: () => ({ gameService: { getSnapshot: () => ({ context: { state: game }, matches: () => true }) } }),
    powerCloseButton: () => 'close-btn',
    compostClick: el => { clicks.push(el); return true; },
    log: () => {}, stop: msg => assert.fail(`Unexpected stop: ${msg}`),
  };
  const api = new Function(...Object.keys(deps), `let saving = null; ${runnerBody} ${body}
    return { tick: tickSeedBuy, set: v => seedBuyTask = v, get: () => seedBuyTask, retry: () => seedBuyRetry };`)(...Object.values(deps));

  // Case 1: CAPTCHA interrupted during verify -> after 4s, closes instead of returning to 'buy'
  api.set({ name: 'Cabbage Seed', kind: 'crop', shop, stage: 'verify', at: Date.now() - 5000, before: 10, beforeSnap: '10', captchaInterrupted: true, queue: [] });
  api.tick();
  assert.equal(api.get().stage, 'close', 'must move to close, never back to buy');
  assert.ok(api.retry().get('Cabbage Seed') > Date.now() + 25000, 'must defer ~30s');

  // Case 2: verify timeout with auto-recover ON -> closes Market and defers 30s without stopping bot
  api.set({ name: 'Cabbage Seed', kind: 'crop', shop, stage: 'verify', at: Date.now() - 25000, before: 10, beforeSnap: '10', queue: [] });
  assert.equal(api.tick(), false);
  assert.equal(api.get(), null);
  assert.ok(clicks.includes('close-btn'));
  assert.ok(api.retry().get('Cabbage Seed') > Date.now() + 25000);
});

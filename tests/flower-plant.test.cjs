const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
const constants = source.slice(source.indexOf('  const FLOWER_COMMON_SEEDS'), source.indexOf('  const CAPTCHA_SELECTOR'));
const body = source.slice(source.indexOf('  let flowerPlantTask ='), source.indexOf('  function tick()'));
function setup() {
  const game = { season: { season: 'spring' }, inventory: { 'Sunpetal Seed': 2, Sunflower: 100 },
    flowers: { flowerBeds: { 1: { x: 0, y: 0 }, 2: { x: 2, y: 0 } } } };
  const c = { farmId: 1, state: game };
  const controls = { 'auto-plant-flower': { checked: true }, 'flower-seed': { value: 'Sunpetal Seed' },
    'auto-harvest-flower': { checked: false }, 'flower-mode': { value: 'manual' }, 'flower-recipe-status': {},
    ...Object.fromEntries([1,2,3,4].flatMap(rank => [[`flower-target-${rank}`, { value: 'none' }], [`flower-quantity-${rank}`, { value: '' }]])),
    'flower-crossbreed': { value: 'Sunflower' }, 'flower-plant-status': {} };
  const events = [], stops = [], nodes = [];
  const deps = { ui: { querySelector: id => controls[id.slice(1)] }, uiEl: id => controls[id],
    gameContext: () => ({ gameService: { getSnapshot: () => ({ context: c, matches: () => true }), send: e => events.push(e) } }),
    fibers: () => nodes, reactRoot: () => null, location: { href: 'home' }, danger: () => null,
    saveSettings: () => {}, log: () => {}, stop: reason => stops.push(reason) };
  const api = new Function(...Object.keys(deps), `${constants}
    let pending, preparedTarget, itemSelection, power, saving, activeKind, woodRow;
    ${body}
    return { recipes: FLOWER_RECIPES, step: flowerRecipeStep, target: flowerTargetChoice, harvest: flowerHarvestChoice, choice: flowerPlantChoice, tick: tickFlowerPlant, task: () => flowerPlantTask, saved: () => saving };
  `)(...Object.values(deps));
  return { api, game, c, controls, events, stops, nodes };
}
test('selects only empty placed beds, including zero coordinates', () => {
  const { api, game } = setup();
  game.flowers.flowerBeds[0] = {};
  assert.equal(api.choice(game, 'Sunpetal Seed', 'Sunflower').id, '1');
  game.flowers.flowerBeds[1].flower = { plantedAt: 1 };
  assert.equal(api.choice(game, 'Sunpetal Seed', 'Sunflower').id, '2');
});
test('requires correct season, selected crossbreed and enough seed and ingredients', () => {
  const { api, game } = setup();
  for (const [seed, breed] of [['Clover Seed', 'Barley'], ['Sunpetal Seed', 'Rhubarb'], ['Sunpetal Seed', 'none']])
    assert.ok(api.choice(game, seed, breed).reason);
  game.inventory.Sunflower = 49;
  assert.ok(api.choice(game, 'Sunpetal Seed', 'Sunflower').reason);
  game.inventory.Sunflower = 50; game.inventory['Sunpetal Seed'] = 0;
  assert.ok(api.choice(game, 'Sunpetal Seed', 'Sunflower').reason);
  game.inventory['Lavender Seed'] = 1; game.inventory.Barley = 5;
  assert.equal(api.choice(game, 'Lavender Seed', 'Barley').amount, 5);
  game.season = {};
  assert.ok(api.choice(game, 'Lavender Seed', 'Barley').reason);
});
test('sends once, verifies planting and seed consumption, then schedules save', () => {
  const { api, game, events } = setup();
  api.tick(game); api.tick(); api.tick();
  assert.deepEqual(events, [{ type: 'flower.planted', id: '1', seed: 'Sunpetal Seed', crossbreed: 'Sunflower' }]);
  game.flowers.flowerBeds[1].flower = { plantedAt: Date.now(), crossbreed: 'Sunflower' };
  api.tick(); assert.ok(api.task());
  game.inventory['Sunpetal Seed']--; api.tick();
  assert.equal(api.task(), null); assert.ok(api.saved());
  api.tick(game); assert.equal(events.length, 1);
});
test('does not plant when disabled or visiting', () => {
  const s = setup(); s.controls['auto-plant-flower'].checked = false;
  assert.equal(s.api.tick(s.game), false);
  s.controls['auto-plant-flower'].checked = true; s.c.visitorId = 99;
  assert.equal(s.api.tick(s.game), false); assert.equal(s.events.length, 0);
});
test('timeout stops without resending', () => {
  const s = setup(); s.api.tick(s.game); s.api.task().at = 0; s.api.tick();
  assert.equal(s.stops.length, 1); assert.equal(s.events.length, 1);
});
test('harvests ready flower before planting; waits for bed removal and saves', () => {
  const s = setup();
  const flower = { name: 'Red Pansy', plantedAt: 123, crossbreed: 'Sunflower' };
  s.game.flowers.flowerBeds[1].flower = flower;
  s.controls['auto-harvest-flower'].checked = true;
  s.nodes.push({ memoizedProps: { id: '1', flower }, child: { type: 'img', memoizedProps: { src: '/flowers/basic/spring/red_pansy_ready.webp' } } });
  s.api.tick(s.game); s.api.tick();
  assert.deepEqual(s.events, [{ type: 'flower.harvested', id: '1' }]);
  delete s.game.flowers.flowerBeds[1].flower;
  s.api.tick(); assert.equal(s.api.task(), null); assert.ok(s.api.saved());
});
test('never harvests growing, dirty, lifted, stale or mismatched flower render', () => {
  const s = setup();
  const flower = { name: 'Red Pansy', plantedAt: 123 };
  const bed = s.game.flowers.flowerBeds[1]; bed.flower = flower;
  const img = { type: 'img', memoizedProps: { src: '/flowers/red_pansy_almost.webp' } };
  const f = { memoizedProps: { id: '1', flower: { ...flower } }, child: img };
  assert.equal(s.api.harvest(s.game, [f]), null);
  img.memoizedProps.src = '/flowers/red_pansy_ready.webp'; flower.dirty = true;
  assert.equal(s.api.harvest(s.game, [f]), null);
  delete flower.dirty; delete bed.x;
  assert.equal(s.api.harvest(s.game, [f]), null);
  bed.x = 0; f.memoizedProps.flower.plantedAt = 456;
  assert.equal(s.api.harvest(s.game, [f]), null);
  f.memoizedProps.flower.plantedAt = 123; img.memoizedProps.src = '/flowers/blue_pansy_ready.webp';
  assert.equal(s.api.harvest(s.game, [f]), null);
});
test('harvest works without planting seeds or crossbreed inventory', () => {
  const s = setup(); s.controls['auto-plant-flower'].checked = false; s.controls['auto-harvest-flower'].checked = true;
  s.game.inventory = {};
  const flower = { name: 'Blue Lotus', plantedAt: 1 };
  s.game.flowers.flowerBeds[1].flower = flower;
  s.nodes.push({ memoizedProps: { id: '1', flower }, child: { type: 'img', memoizedProps: { src: '/flowers/blue_lotus_ready.webp' } } });
  s.api.tick(s.game); assert.equal(s.events[0].type, 'flower.harvested');
});

test('SFL World best recipe chains contain valid seed and ingredient transitions', () => {
  const { api } = setup();
  for (const [name, recipe] of Object.entries(api.recipes)) {
    if (!recipe.chain.length) continue;
    assert.equal(recipe.chain.at(-1), name);
    for (let i = 1; i < recipe.chain.length; i++)
      assert.ok(api.recipes[recipe.chain[i]].inputs.includes(recipe.chain[i - 1]), `${name}: invalid step`);
  }
});
test('Purple Pansy follows Purple Cosmos then Blue Pansy and reuses owned intermediates', () => {
  const { api, game } = setup();
  game.inventory = { Beetroot: 10 };
  assert.equal(api.step(game, 'Purple Pansy').target, 'Purple Cosmos');
  game.inventory['Purple Cosmos'] = 1;
  assert.equal(api.step(game, 'Purple Pansy').target, 'Blue Pansy');
  game.inventory['Blue Pansy'] = 1;
  assert.equal(api.step(game, 'Purple Pansy').target, 'Purple Pansy');
});
test('recipe mode waits for seeds and growing intermediate instead of planting duplicates', () => {
  const { api, game, controls } = setup();
  controls['flower-mode'].value = 'best';
  controls['flower-target-1'].value = 'Purple Pansy';
  controls['flower-quantity-1'].value = '2';
  game.inventory = { Beetroot: 10 };
  assert.ok(api.target(game).reason);
  game.inventory['Sunpetal Seed'] = 1;
  assert.equal(api.target(game).crossbreed, 'Beetroot');
  game.flowers.flowerBeds[1].flower = { name: 'Purple Cosmos', crossbreed: 'Beetroot' };
  assert.ok(api.target(game).reason);
});

test('best recipe skips blank/zero quantities and selects next enabled slot', () => {
  const { api, game, controls } = setup();
  controls['flower-mode'].value = 'best';
  controls['flower-target-1'].value = 'Yellow Pansy';
  assert.ok(api.target(game).reason);
  controls['flower-quantity-1'].value = '0';
  controls['flower-target-2'].value = 'Yellow Pansy';
  controls['flower-quantity-2'].value = '1';
  assert.equal(api.target(game).planRank, 2);
});
test('quantity decreases only after acknowledged final planting and stops at zero', () => {
  const { api, game, controls, events } = setup();
  controls['flower-mode'].value = 'best';
  controls['flower-target-1'].value = 'Yellow Pansy';
  controls['flower-quantity-1'].value = '1';
  api.tick(game);
  assert.equal(controls['flower-quantity-1'].value, '1');
  api.tick(game);
  assert.equal(events.length, 1);
  game.inventory['Sunpetal Seed']--;
  game.flowers.flowerBeds[1].flower = { plantedAt: Date.now(), crossbreed: 'Sunflower', name: 'Yellow Pansy' };
  api.tick(game);
  assert.equal(controls['flower-quantity-1'].value, '0');
  assert.ok(api.target(game).reason);
});

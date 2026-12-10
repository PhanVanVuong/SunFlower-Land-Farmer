const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
const body = source.slice(source.indexOf('  function scan('), source.indexOf('  function allTreesChopped('));

function scanFruit(stage, { hasAxes = true, selectedItem = 'Apple Seed', fertiliser, fert = 'none', fruitName = 'Apple', fertAll, priorities } = {}) {
  const props = { plantTree() {}, harvestFruit() {}, removeTree() {}, fertilise() {}, hasAxes, fertiliser };
  const el = {};
  const fruit = stage === 'plantTree' ? undefined : { name: fruitName, harvestsLeft: stage === 'removeTree' ? 0 : 2 };
  const game = { inventory: { 'Apple Seed': 3, 'Fruitful Blend': 2 }, crops: {}, fruitPatches: { 1: { fruit, fertiliser } } };
  const snapshot = { context: { state: game }, matches: () => true };
  const deps = {
    syncCropSeason: () => {},
    reactRoot: () => ({}), fibers: () => [{ memoizedProps: props, child: { stateNode: el, memoizedProps: { onClick: props[stage] } } }],
    gameContext: () => ({ selectedItem, gameService: { getSnapshot: () => snapshot } }),
    recoveringTreeID: () => null, resourceID: () => '1', clickHost: () => { throw Error('wrong host'); },
    visible: () => true, fingerprint: JSON.stringify, enabled: { fruit: true },
    ui: { querySelector: id => ({ value: id === '#fruit-seed' ? 'Apple Seed' : fert }) },
    uiEl: id => id === 'fruit-fert-all' ? (fertAll === undefined ? {} : { checked: fertAll }) : ({ value: id === 'fruit-seed' ? 'Apple Seed' : fert }),
    seedControls: { crop: { selected: { value: 'Sunflower Seed' }, fertilizer: { value: 'none' }, priorities: [] }, fruit: { selected: { value: 'Apple Seed' }, fertilizer: { value: fert }, priorities: priorities || [] } },
    autoNextSeedControl: { checked: false },
    selectAvailableSeed: () => 'Apple Seed',
    syncSaltNodeStatus: () => {},
  };
  return new Function(...Object.keys(deps), `${body}; return scan();`)(...Object.values(deps));
}

test('ready fruit is harvested without nonexistent harvestable prop', () => {
  assert.equal(scanFruit('harvestFruit').candidates.get('fruit:1').action, 'thu hoạch');
});
test('dead fruit requires hasAxes, growing fruit is left alone', () => {
  assert.equal(scanFruit('removeTree').candidates.get('fruitStump:1').action, 'chặt gốc trái cây');
  assert.equal(scanFruit('removeTree', { hasAxes: false }).candidates.size, 0);
  assert.equal(scanFruit('fertilise').candidates.size, 0);
});
test('empty soil can plant and reports the wrong selected item', () => {
  assert.equal(scanFruit('plantTree').candidates.get('fruit:1').action, 'trồng');
  const result = scanFruit('plantTree', { selectedItem: 'Axe' });
  assert.equal(result.candidates.size, 0);
  assert.match(result.waiting.join(' '), /Apple Seed/);
});
test('fertiliser spelling prevents repeated application and allows planting', () => {
  assert.equal(scanFruit('fertilise', { fert: 'Fruitful Blend', selectedItem: 'Fruitful Blend' }).candidates.get('fruit:1').action, 'bón phân fruit');
  assert.equal(scanFruit('plantTree', { fert: 'Fruitful Blend', fertiliser: { name: 'Fruitful Blend' } }).candidates.get('fruit:1').action, 'trồng');
});

test('fruit-fert-all toggles fertilizing all 4 priority slots vs slot 1 only', () => {
  const priorities = [{ value: 'Apple Seed' }, { value: 'Banana Plant' }, { value: 'none' }, { value: 'none' }];
  assert.equal(scanFruit('fertilise', { fert: 'Fruitful Blend', selectedItem: 'Fruitful Blend', fruitName: 'Banana', fertAll: false, priorities }).candidates.size, 0);
  assert.equal(scanFruit('fertilise', { fert: 'Fruitful Blend', selectedItem: 'Fruitful Blend', fruitName: 'Apple', fertAll: false, priorities }).candidates.get('fruit:1')?.action, 'bón phân fruit');
  assert.equal(scanFruit('fertilise', { fert: 'Fruitful Blend', selectedItem: 'Fruitful Blend', fruitName: 'Banana', fertAll: true, priorities }).candidates.get('fruit:1')?.action, 'bón phân fruit');
});

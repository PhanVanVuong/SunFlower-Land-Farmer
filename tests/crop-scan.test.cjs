const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
const body = source.slice(source.indexOf('  function scan('), source.indexOf('  function powerDialog()'));

function scanCrop(stage, options = {}) {
  const { fertiliser, fert = 'Sprout Mix', selectedItem = fert, stock = 2, active = true, cropName = 'Sunflower', fertAll, priorities } = options;
  const crop = stage ? { name: cropName, plantedAt: 1 } : undefined;
  const game = { season: { season: options.season || 'spring' }, inventory: { [fert]: stock, 'Sunflower Seed': 3 }, crops: { 1: { crop, fertiliser } } };
  const deps = {
    syncCropSeason: () => {}, seasonalCropSeeds: season => season === 'spring' ? ['Sunflower Seed', 'Potato Seed'] : ['Potato Seed'],
    reactRoot: () => ({}),
    fibers: () => [{ memoizedProps: { cropName: crop?.name, stage, island: {} } }],
    gameContext: () => ({ selectedItem, shortcutItem: options.shortcutItem, gameService: { getSnapshot: () => ({ context: { state: game } }) } }),
    recoveringTreeID: () => null, resourceID: () => '1', clickHost: () => ({}),
    visible: () => true, fingerprint: JSON.stringify, enabled: { crop: active },
    ui: { querySelector: id => ({ value: id === '#crop-seed' ? 'Sunflower Seed' : fert }) },
    uiEl: id => id === 'crop-fert-all' ? (fertAll === undefined ? {} : { checked: fertAll }) : ({ value: id === 'crop-seed' ? 'Sunflower Seed' : fert }),
    seedControls: { crop: { selected: { value: 'Sunflower Seed' }, fertilizer: { value: fert }, priorities: priorities || [{ value: 'Sunflower Seed' }] }, fruit: { selected: { value: 'Apple Seed' }, fertilizer: { value: 'none' }, priorities: [{ value: 'Apple Seed' }] } },
    autoNextSeedControl: { checked: false },
    selectAvailableSeed: () => 'Sunflower Seed',
    syncSaltNodeStatus: () => {},
  };
  return new Function(...Object.keys(deps), `${body}; return scan();`)(...Object.values(deps));
}

test('compost works on growing crop stages', () => {
  for (const fert of ['Sprout Mix', 'Rapid Root']) {
    for (const stage of ['seedling', 'halfway', 'almost']) {
      assert.equal(scanCrop(stage, { fert }).candidates.get('crop:1')?.action, 'bón phân crop');
    }
  }
});
test('ready crops are harvested; fertilised growing crops are skipped', () => {
  assert.equal(scanCrop('ready').candidates.get('crop:1')?.action, 'thu hoạch');
  assert.equal(scanCrop('halfway', { fertiliser: { name: 'Sprout Mix' } }).candidates.size, 0);
  assert.equal(scanCrop(undefined, { fertiliser: { name: 'Sprout Mix' }, selectedItem: 'Sunflower Seed' }).candidates.get('crop:1')?.action, 'trồng');
});
test('missing compost and wrong toolbar selection explain why fertilising is blocked', () => {
  for (const options of [{ stock: 0 }, { selectedItem: 'Axe' }]) {
    const result = scanCrop('seedling', options);
    assert.equal(result.candidates.size, 0);
    assert.match(result.waiting.join(' '), /Sprout Mix/);
  }
});
test('disabled crop automation, no compost and unknown growth stage do not fertilise', () => {
  assert.equal(scanCrop('seedling', { active: false }).candidates.size, 0);
  assert.equal(scanCrop('seedling', { fert: 'none' }).candidates.size, 0);
  assert.equal(scanCrop('unknown').candidates.size, 0);
});

test('out-of-season crop planting is blocked while harvesting remains allowed', () => {
  const result = scanCrop(undefined, { season: 'autumn', fert: 'none', selectedItem: 'Sunflower Seed' });
  assert.equal(result.candidates.size, 0);
  assert.match(result.waiting.join(' '), /mùa/);
  assert.equal(scanCrop('ready', { season: 'autumn' }).candidates.get('crop:1')?.action, 'thu hoạch');
});

test('automatic selection prepares the required compost or seed without changing toolbar during scan', () => {
  let selections = 0;
  const shortcutItem = () => selections++;
  const compost = scanCrop('halfway', { selectedItem: 'Axe', shortcutItem });
  assert.equal(compost.candidates.get('crop:1').requiredItem, 'Sprout Mix');
  const seed = scanCrop(undefined, { selectedItem: 'Axe', shortcutItem, fertiliser: { name: 'Sprout Mix' } });
  assert.equal(seed.candidates.get('crop:1').requiredItem, 'Sunflower Seed');
  assert.equal(selections, 0);
  assert.equal(scanCrop('halfway', { selectedItem: 'Axe', shortcutItem, stock: 0 }).candidates.size, 0);
});

test('crop-fert-all toggles fertilizing all 4 priority slots vs slot 1 only', () => {
  const priorities = [{ value: 'Sunflower Seed' }, { value: 'Potato Seed' }, { value: 'none' }, { value: 'none' }];
  assert.equal(scanCrop('seedling', { cropName: 'Potato', fertAll: false, priorities }).candidates.size, 0);
  assert.equal(scanCrop('seedling', { cropName: 'Sunflower', fertAll: false, priorities }).candidates.get('crop:1')?.action, 'bón phân crop');
  assert.equal(scanCrop('seedling', { cropName: 'Potato', fertAll: true, priorities }).candidates.get('crop:1')?.action, 'bón phân crop');
});

const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
const body = source.slice(source.indexOf('  function henFeedShortfall('), source.indexOf('  function tickHen(startGame'));
function setup(crop = 100) {
  const dialog = {}, clicks = [];
  const game = { coins: 100, inventory: { Hay: 2, Wheat: crop } };
  const task = { skipped: new Set(), mix: { id: '1', item: 'Hay', needed: 5, stage: 'mix', at: Date.now(), dialog } };
  const nodes = [{ memoizedProps: { details: { item: 'Hay' }, requirements: { resources: { Wheat: 1 } } } }];
  const deps = { fingerprint: JSON.stringify, henBlockedMeals: new Map(), ui: { querySelector: () => ({ checked: true }) }, uiEl: () => ({ checked: true }), henFoodControls: { Hay: 'hen-food-hay' },
    henInterval: () => 0, log: () => {}, stop: () => assert.fail('Unexpected stop'),
    powerButton: (_, label) => ({ label }), compostClick: el => { clicks.push(el.label); return true; } };
  const run = new Function(...Object.keys(deps), `${body}; return tickHenMix;`)(...Object.values(deps));
  return { game, task, clicks, tick: () => run(task, game, nodes, { dialogs: [dialog] }) };
}
test('mixes only the shortfall and waits for inventory confirmation before another click', () => {
  const s = setup();
  s.tick(); s.tick(); s.tick();
  assert.deepEqual(s.clicks, ['Mix 1']);
  for (let owned = 3; owned <= 5; owned++) {
    s.game.inventory.Hay = owned;
    s.tick(); // acknowledge
    s.tick(); // next mix, or close
  }
  assert.deepEqual(s.clicks, ['Mix 1', 'Mix 1', 'Mix 1']);
  assert.equal(s.task.mix.stage, 'close');
});
test('insufficient crops skips chicken without partial production', () => {
  const s = setup(2); s.tick();
  assert.equal(s.clicks.length, 0);
  assert.equal(s.task.mix.stage, 'close');
  assert.ok(s.task.skipped.has('1'));
});
test('does not mix when inventory already covers the request', () => {
  const s = setup(); s.game.inventory.Hay = 5; s.tick();
  assert.equal(s.clicks.length, 0);
  assert.equal(s.task.mix.stage, 'close');
});

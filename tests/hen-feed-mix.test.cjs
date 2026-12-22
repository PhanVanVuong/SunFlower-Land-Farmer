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

test('portal dialog fiber lookup finds food box and recipe when #root nodes are empty', () => {
  class FakeEl { constructor(label) { this.label = label; } scrollIntoView() {} }
  const boxEl = new FakeEl('Kernel Blend box');
  const boxLeafFiber = {
    stateNode: boxEl,
    memoizedProps: { onClick: () => {} },
    return: { key: 'Kernel Blend', memoizedProps: { isSelected: false }, return: null },
    child: null,
    sibling: null,
  };
  const recipeFiber = {
    memoizedProps: { details: { item: 'Kernel Blend' }, requirements: { resources: { Corn: 1 } } },
    child: null,
    sibling: boxLeafFiber,
  };
  const dialog = {
    __reactFiber$portal: { child: recipeFiber, sibling: null },
    contains: el => el === boxEl,
    textContent: 'Food Care Bulk Mixer Kernel Blend Mix 1 Mix 10',
  };
  const clicks = [];
  const game = { coins: 100, inventory: { 'Kernel Blend': 0.52, Corn: 177.89 } };
  const task = { skipped: new Set(), mix: { id: 'c1', item: 'Kernel Blend', needed: 1, stage: 'select', at: Date.now(), dialog: null } };
  const deps = {
    HTMLElement: FakeEl,
    fingerprint: JSON.stringify,
    henBlockedMeals: new Map(),
    uiEl: () => ({ checked: true }),
    henFoodControls: { 'Kernel Blend': 'hen-food-kernel' },
    henInterval: () => 0,
    hitPoint: () => ({ x: 10, y: 10 }),
    log: () => {},
    stop: () => assert.fail('Unexpected stop'),
    powerButton: (_, label) => ({ label }),
    compostClick: el => { clicks.push(el.label); return true; },
  };
  const run = new Function(...Object.keys(deps), `${body}; return tickHenMix;`)(...Object.values(deps));
  // Step 1: select finds boxEl inside portal dialog fiber
  run(task, game, [], { dialogs: [dialog] });
  assert.equal(task.mix.stage, 'mix');
  assert.equal(task.mix.dialog, dialog);
  // Step 2: mix reads recipe from portal dialog fiber and clicks Mix 1 (ceil(1 - 0.52) === 1)
  run(task, game, [], { dialogs: [dialog] });
  assert.equal(task.mix.stage, 'verify');
  assert.deepEqual(clicks, ['Kernel Blend box', 'Mix 1']);
});

test('pre-selected food item DOM fallback advances from select to mix without stalling', () => {
  const dialog = {
    contains: () => false,
    textContent: 'Food Kernel Blend 177.89/1 Mix 1 Mix 10',
  };
  const clicks = [];
  const game = { coins: 100, inventory: { 'Kernel Blend': 0.52, Corn: 10 } };
  const task = { skipped: new Set(), mix: { id: 'c2', item: 'Kernel Blend', needed: 1, stage: 'select', at: Date.now(), dialog: null } };
  const deps = {
    HTMLElement: class {},
    fingerprint: JSON.stringify,
    henBlockedMeals: new Map(),
    uiEl: () => ({ checked: true }),
    henFoodControls: { 'Kernel Blend': 'hen-food-kernel' },
    henInterval: () => 0,
    log: () => {},
    stop: () => assert.fail('Unexpected stop'),
    powerButton: (_, label) => label === 'Mix 1' ? { label } : null,
    compostClick: el => { clicks.push(el.label); return true; },
  };
  const run = new Function(...Object.keys(deps), `${body}; return tickHenMix;`)(...Object.values(deps));
  run(task, game, [], { dialogs: [dialog] });
  assert.equal(task.mix.stage, 'mix');
  assert.equal(task.mix.dialog, dialog);
});

test('20s timeout recovery closes modal via workbenchCloseButton + animalHouseModal.set(null), skips chicken, and never corrupts henBlockedMeals', () => {
  const dialog = {};
  const clicks = [];
  const modalCalls = [];
  const henBlockedMeals = new Map();
  let clock = 100000;
  const RealDate = Date;
  const MockDate = class extends RealDate {
    static now() { return clock; }
  };
  const task = { skipped: new Set(), mix: { id: 'c3', item: 'Kernel Blend', needed: 1, stage: 'select', at: 70000, dialog: null } };
  const deps = {
    Date: MockDate,
    henBlockedMeals,
    uiEl: id => ({ checked: id === 'auto-recover' }),
    workbenchCloseButton: () => ({ label: 'X' }),
    powerCloseButton: () => null,
    gameBridge: () => ({ animalHouseModal: { set: v => modalCalls.push(v) } }),
    compostClick: el => { clicks.push(el.label); return true; },
    log: () => {},
    stop: () => assert.fail('Unexpected stop'),
  };
  const run = new Function(...Object.keys(deps), `${body}; return tickHenMix;`)(...Object.values(deps));
  run(task, { inventory: {} }, [], { dialogs: [dialog] });
  assert.equal(task.skipped.has('c3'), true);
  assert.equal(henBlockedMeals.size, 0, 'henBlockedMeals must not store raw timestamps keyed by food name');
  assert.equal(task.mix.stage, 'close');
  assert.equal(task.mix.timedOut, true);
  assert.deepEqual(clicks, ['X']);
  assert.deepEqual(modalCalls, [null]);
  // Next tick after dialog disappears -> clears task.mix cleanly
  run(task, { inventory: {} }, [], { dialogs: [] });
  assert.equal(task.mix, null);
});

test('tickHen auto-closes a lingering non-CAPTCHA dialog after 10s when auto-recover is enabled', () => {
  const tickHenStart = source.indexOf('  function tickHen(startGame');
  const tickHenEnd = source.indexOf('  let cookingTask = null;', tickHenStart);
  const fullBody = source.slice(source.indexOf('  function henFeedShortfall('), tickHenEnd);
  let clock = 50000;
  const RealDate = Date;
  const MockDate = class extends RealDate { static now() { return clock; } };
  const clicks = [], modalCalls = [], logs = [];
  const dialog = {};
  const status = {};
  const deps = {
    Date: MockDate,
    henTask: { stage: 'work', at: 50000, skipped: new Set(), mix: null },
    status,
    uiEl: id => ({ checked: id === 'auto-recover' }),
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [dialog] }),
    fibers: () => [],
    reactRoot: () => null,
    workbenchCloseButton: () => ({ label: 'X' }),
    powerCloseButton: () => null,
    gameBridge: () => ({ animalHouseModal: { set: v => modalCalls.push(v) } }),
    compostClick: el => { clicks.push(el.label); return true; },
    log: msg => logs.push(msg),
  };
  const runTickHen = new Function(...Object.keys(deps), `${fullBody}; return tickHen;`)(...Object.values(deps));
  // First tick: records dialogStuckAt, waits without closing
  assert.equal(runTickHen(null, []), true);
  assert.equal(clicks.length, 0);
  // After 11s: auto-closes lingering dialog via henCloseMixerDialog
  clock += 11000;
  assert.equal(runTickHen(null, []), true);
  assert.deepEqual(clicks, ['X']);
  assert.deepEqual(modalCalls, [null]);
  assert.ok(logs.some(m => /hộp thoại tồn đọng quá 10 giây/.test(m)));
});

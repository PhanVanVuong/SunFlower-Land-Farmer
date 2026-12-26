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

function createBulkEnv(opts = {}) {
  let tab = opts.initialTab || 'food';
  let bulkDoneText = opts.bulkDoneText || '';
  let bulkDisabled = Boolean(opts.bulkDisabled);
  const rowsState = (opts.rows || []).map(r => ({ ...r }));
  const clicks = [];
  const logs = [];
  const uiState = {
    'auto-hen': true,
    'hen-feed': true,
    'hen-food-kernel': true,
    'hen-food-hay': true,
    'hen-food-barley': true,
    'hen-food-mixed': true,
    'hen-cure': false,
    'auto-recover': true,
    ...(opts.ui || {}),
  };
  let clock = opts.clock ?? 100000;
  const RealDate = Date;
  const MockDate = class extends RealDate { static now() { return clock; } };
  const makeCheckboxEl = r => ({
    label: `checkbox:${r.item}`,
    getAttribute: attr => {
      if (attr === 'aria-label') return r.item;
      if (attr === 'aria-checked') return String(Boolean(r.checked));
      if (attr === 'aria-disabled') return r.disabled ? 'true' : null;
      return null;
    },
    _row: r,
  });
  const dialog = {
    get textContent() {
      if (tab === 'bulk') return bulkDoneText || 'Select foods to mix Bulk Mix';
      return opts.foodText || 'Food Kernel Blend Mix 1 Mix 10';
    },
    contains: () => false,
    querySelectorAll: sel => {
      if (tab !== 'bulk') return [];
      if (sel.includes('role="checkbox"')) return bulkDoneText ? [] : rowsState.map(makeCheckboxEl);
      if (sel.includes('button')) {
        if (bulkDoneText) return [];
        return [{
          textContent: 'Bulk Mix',
          disabled: bulkDisabled,
          getAttribute: attr => (attr === 'aria-disabled' && bulkDisabled ? 'true' : null),
          closest: () => null,
        }];
      }
      return [];
    },
  };
  const game = { coins: 100, inventory: { ...(opts.inventory || {}) } };
  const task = {
    skipped: new Set(),
    mix: { id: 'c1', item: opts.item || 'Kernel Blend', needed: opts.needed ?? 4, stage: opts.stage || 'open', at: clock, dialog: opts.stage === 'open' ? null : dialog },
  };
  const modalCalls = [];
  const deps = {
    Date: MockDate,
    HTMLElement: class {},
    document: { querySelectorAll: () => [] },
    clickableElement: el => el,
    hitPoint: () => null,
    fingerprint: JSON.stringify,
    henBlockedMeals: new Map(),
    henFoodControls: { 'Kernel Blend': 'hen-food-kernel', Hay: 'hen-food-hay', NutriBarley: 'hen-food-barley', 'Mixed Grain': 'hen-food-mixed' },
    uiEl: id => ({ checked: Boolean(uiState[id]) }),
    henInterval: () => 0,
    log: msg => logs.push(msg),
    stop: () => assert.fail('Unexpected stop'),
    workbenchCloseButton: () => ({ label: 'X' }),
    powerCloseButton: () => null,
    gameBridge: () => ({ animalHouseModal: { set: v => modalCalls.push(v) } }),
    powerButton: (_, label) => {
      if (label === 'Bulk Mixer') return opts.hideBulkTab ? null : { label: 'Bulk Mixer' };
      if (label === 'Food') return { label: 'Food' };
      if (label === 'Bulk Mix') return (tab === 'bulk' && !bulkDoneText && !bulkDisabled) ? { label: 'Bulk Mix' } : null;
      if (label === 'Mix 1') return tab === 'food' ? { label: 'Mix 1' } : null;
      return null;
    },
    compostClick: el => {
      clicks.push(el.label);
      if (el.label === 'Bulk Mixer') tab = 'bulk';
      else if (el.label === 'Food') tab = 'food';
      else if (el._row && !el._row.disabled) {
        el._row.checked = !el._row.checked;
        if (typeof opts.onCheckboxToggle === 'function') {
          bulkDisabled = Boolean(opts.onCheckboxToggle(rowsState));
        }
      }
      return true;
    },
  };
  const run = new Function(...Object.keys(deps), `${body}; return tickHenMix;`)(...Object.values(deps));
  return {
    dialog, game, task, clicks, logs, modalCalls, rowsState,
    setTab: v => { tab = v; },
    setDoneText: v => { bulkDoneText = v; },
    setBulkDisabled: v => { bulkDisabled = v; },
    advance: ms => { clock += ms; },
    tick: (dialogs = [dialog], nodes = opts.nodes || []) => run(task, game, nodes, { dialogs }),
  };
}

test('US1: Bulk Mixer opens via bridge, switches tab, mixes multiple foods once, verifies inventory and closes on covered state', () => {
  const env = createBulkEnv({
    inventory: { 'Kernel Blend': 0, Hay: 1 },
    rows: [
      { item: 'Kernel Blend', checked: true, disabled: false },
      { item: 'Hay', checked: true, disabled: false },
    ],
  });
  // open -> bulk-tab via bridge.animalHouseModal.set('feeder')
  env.tick([]);
  assert.equal(env.task.mix.stage, 'bulk-tab');
  assert.deepEqual(env.modalCalls, ['feeder']);
  // bulk-tab clicks Bulk Mixer tab
  env.tick();
  assert.deepEqual(env.clicks, ['Bulk Mixer']);
  // bulk-tab detects active Bulk Mixer -> bulk-prepare
  env.tick();
  assert.equal(env.task.mix.stage, 'bulk-prepare');
  // bulk-prepare clicks Bulk Mix -> bulk-verify
  env.tick();
  assert.equal(env.task.mix.stage, 'bulk-verify');
  assert.deepEqual(env.clicks, ['Bulk Mixer', 'Bulk Mix']);
  // Inventory updates -> confirmed, returns to bulk-prepare
  env.game.inventory['Kernel Blend'] = 4;
  env.game.inventory.Hay = 3;
  env.tick();
  assert.equal(env.task.mix.stage, 'bulk-prepare');
  assert.ok(env.logs.some(m => /Bulk Mixer.*Kernel Blend \+4.*Hay \+2/.test(m)));
  // Game shows All requests covered -> closes modal
  env.setDoneText('All requests covered');
  env.tick();
  assert.equal(env.task.mix.stage, 'close');
});

test('US1: Bulk Mixer unchecks foods disabled on panel and Barn Delight when #hen-cure is off before clicking Bulk Mix', () => {
  const env = createBulkEnv({
    stage: 'bulk-prepare',
    initialTab: 'bulk',
    ui: { 'hen-food-hay': false, 'hen-cure': false },
    inventory: { 'Kernel Blend': 0, Hay: 0, 'Barn Delight': 0 },
    rows: [
      { item: 'Kernel Blend', checked: true, disabled: false },
      { item: 'Hay', checked: true, disabled: false },
      { item: 'Barn Delight', checked: true, disabled: false },
    ],
  });
  env.tick(); // unchecks Hay
  env.tick(); // unchecks Barn Delight
  env.tick(); // clicks Bulk Mix
  assert.deepEqual(env.clicks, ['checkbox:Hay', 'checkbox:Barn Delight', 'Bulk Mix']);
  assert.equal(env.task.mix.stage, 'bulk-verify');
  assert.deepEqual(Object.keys(env.task.mix.bulkBefore), ['Kernel Blend']);
});

test('US1: Capped Bulk Mix clicks a second batch in the same modal before closing', () => {
  const env = createBulkEnv({
    stage: 'bulk-prepare',
    initialTab: 'bulk',
    inventory: { 'Kernel Blend': 0 },
    rows: [{ item: 'Kernel Blend', checked: true, disabled: false }],
  });
  env.tick(); // batch 1
  assert.equal(env.task.mix.stage, 'bulk-verify');
  env.game.inventory['Kernel Blend'] = 100;
  env.tick(); // verify batch 1 -> bulk-prepare
  assert.equal(env.task.mix.stage, 'bulk-prepare');
  assert.equal(env.task.mix.bulkBatches, 1);
  env.tick(); // batch 2
  assert.equal(env.task.mix.stage, 'bulk-verify');
  env.game.inventory['Kernel Blend'] = 120;
  env.tick(); // verify batch 2 -> bulk-prepare
  assert.equal(env.task.mix.bulkBatches, 2);
  env.setDoneText('All requests covered');
  env.tick(); // closes
  assert.equal(env.task.mix.stage, 'close');
  assert.deepEqual(env.clicks, ['Bulk Mix', 'Bulk Mix']);
});

test('US2: Shared-ingredient conflict drops secondary checked feed while preserving primary mix.item', () => {
  const env = createBulkEnv({
    stage: 'bulk-prepare',
    initialTab: 'bulk',
    item: 'Kernel Blend',
    bulkDisabled: true,
    inventory: { 'Kernel Blend': 0, Hay: 0 },
    rows: [
      { item: 'Kernel Blend', checked: true, disabled: false },
      { item: 'Hay', checked: true, disabled: false },
    ],
    onCheckboxToggle: rows => rows.filter(r => r.checked).length > 1,
  });
  env.tick(); // unchecks secondary Hay
  assert.deepEqual(env.clicks, ['checkbox:Hay']);
  env.tick(); // Bulk Mix now enabled -> clicks Bulk Mix
  assert.deepEqual(env.clicks, ['checkbox:Hay', 'Bulk Mix']);
  assert.equal(env.task.mix.stage, 'bulk-verify');
  assert.deepEqual(Object.keys(env.task.mix.bulkBefore), ['Kernel Blend']);
});

test('US2: Partial-ingredient shortfall (primary row disabled in Bulk Mixer) falls back to Food tab Mix 1', () => {
  const recipeNode = { memoizedProps: { details: { item: 'Kernel Blend' }, requirements: { resources: { Corn: 1 } } } };
  const env = createBulkEnv({
    stage: 'bulk-prepare',
    initialTab: 'bulk',
    item: 'Kernel Blend',
    needed: 1,
    bulkDisabled: true,
    inventory: { 'Kernel Blend': 0, Corn: 2 },
    rows: [{ item: 'Kernel Blend', checked: false, disabled: true }],
    nodes: [recipeNode],
  });
  env.tick(); // transitions to food-tab
  assert.equal(env.task.mix.stage, 'food-tab');
  env.tick(); // clicks Food tab
  assert.deepEqual(env.clicks, ['Food']);
  env.tick(); // Food tab active -> select
  assert.equal(env.task.mix.stage, 'select');
  env.tick(); // DOM fallback sees Kernel Blend + Mix 1 -> mix
  assert.equal(env.task.mix.stage, 'mix');
  env.tick(); // clicks Mix 1 -> verify
  assert.equal(env.task.mix.stage, 'verify');
  assert.deepEqual(env.clicks, ['Food', 'Mix 1']);
});

test('US3: Missing Bulk Mixer tab falls back immediately to Food tab select stage', () => {
  const env = createBulkEnv({
    stage: 'bulk-tab',
    initialTab: 'food',
    hideBulkTab: true,
    inventory: { 'Kernel Blend': 0, Corn: 10 },
  });
  env.tick();
  assert.equal(env.task.mix.stage, 'select');
});

test('US3: CAPTCHA interruption during bulk-verify resumes bulk-prepare after 4s and 20s timeout closes cleanly', () => {
  const env = createBulkEnv({
    stage: 'bulk-verify',
    initialTab: 'bulk',
    inventory: { 'Kernel Blend': 0 },
    rows: [{ item: 'Kernel Blend', checked: true, disabled: false }],
  });
  env.task.mix.bulkBefore = { 'Kernel Blend': 0 };
  env.task.mix.captchaInterrupted = true;
  env.advance(4500);
  env.tick();
  assert.equal(env.task.mix.stage, 'bulk-prepare');
  assert.equal(env.task.mix.captchaInterrupted, undefined);
  // Now simulate 20s timeout in bulk-prepare
  env.advance(21000);
  env.tick();
  assert.equal(env.task.mix.stage, 'close');
  assert.equal(env.task.mix.timedOut, true);
  assert.ok(env.task.skipped.has('c1'));
  assert.ok(env.clicks.includes('X'));
  assert.ok(env.modalCalls.includes(null));
});

test('005-US1: henFeedUnitCost applies NFTs, active/expired Bantam Shrine, Honey Treat, and all 6 Bumpkin skills rank 1-3', () => {
  const helpers = new Function(`${body}; return { henSkillLevel, henFeedUnitCost, henFeedableIds };`)();
  const now = 1_000_000_000;
  // Base cost = 1
  assert.equal(helpers.henFeedUnitCost({}, {}, now), 1);
  // Fat Chicken (0.9) * Cluckulator (0.75) = 0.675
  const nftGame = {
    collectibles: {
      'Fat Chicken': [{ coordinates: { x: 0, y: 0 } }],
      Cluckulator: [{ coordinates: { x: 1, y: 1 } }],
    },
  };
  assert.ok(Math.abs(helpers.henFeedUnitCost(nftGame, {}, now) - 0.675) < 1e-12);
  // Active Bantam Shrine (0.95) vs expired Bantam Shrine (1.0)
  const activeShrine = { collectibles: { 'Bantam Shrine': [{ coordinates: { x: 0, y: 0 }, createdAt: now - 1000 }] } };
  const expiredShrine = { collectibles: { 'Bantam Shrine': [{ coordinates: { x: 0, y: 0 }, createdAt: now - 8 * 86400000 }] } };
  assert.ok(Math.abs(helpers.henFeedUnitCost(activeShrine, {}, now) - 0.95) < 1e-12);
  assert.equal(helpers.henFeedUnitCost(expiredShrine, {}, now), 1);
  // Honey Treat (0.75)
  assert.ok(Math.abs(helpers.henFeedUnitCost({}, { feedBuff: { name: 'Honey Treat' } }, now) - 0.75) < 1e-12);
  // Bumpkin skills: Efficient Feeding rk3 (0.925) * Clucky Grazing rk3 (0.5) * Sheepwise Diet rk1 (1.5) * Chonky Feed rk2 (1.75)
  const skillGame = {
    bumpkin: {
      skills: {
        'Efficient Feeding': 3,
        'Clucky Grazing': 3,
        'Sheepwise Diet': true, // legacy boolean -> rank 1 (1.5)
        'Chonky Feed': 2,
      },
    },
  };
  const expected = 0.925 * 0.5 * 1.5 * 1.75;
  assert.ok(Math.abs(helpers.henFeedUnitCost(skillGame, {}, now) - expected) < 1e-12);
});

test('005-US1 & US2: Phaser tickHen feeds directly with 0.68 Mixed Grain under buffs, and All requests covered prevents infinite reopen loop', () => {
  const tickHenStart = source.indexOf('  function tickHen(startGame');
  const tickHenEnd = source.indexOf('  let cookingTask = null;', tickHenStart);
  const fullBody = source.slice(source.indexOf('  function henFeedShortfall('), tickHenEnd);
  const dispatched = [];
  const game = {
    collectibles: {
      'Fat Chicken': [{ coordinates: { x: 0, y: 0 } }],
      Cluckulator: [{ coordinates: { x: 1, y: 1 } }],
    },
    inventory: { 'Mixed Grain': 0.68 },
    henHouse: {
      level: 1,
      animals: {
        '44fd741a': { id: '44fd741a', type: 'Chicken', state: 'idle', experience: 1620, awakeAt: 0, createdAt: 100 },
      },
    },
  };
  const task = { stage: 'work', at: 0, skipped: new Set(), bulkCovered: new Set(), mix: null, pending: null };
  const deps = {
    henTask: task,
    henAwakeAt: () => 0,
    henCareAt: () => Infinity,
    henTools: new Set(['Petting Hand', 'Brush', 'Music Box']),
    henFoodControls: { 'Kernel Blend': 'hen-food-kernel', Hay: 'hen-food-hay', NutriBarley: 'hen-food-barley', 'Mixed Grain': 'hen-food-mixed' },
    henInterval: () => 0,
    fingerprint: JSON.stringify,
    status: {},
    location: { hash: '#/hen-house', pathname: '/hen-house', href: 'https://sunflower-land.com/#/hen-house' },
    document: { querySelector: () => null, getElementById: () => null },
    uiEl: () => ({ checked: true }),
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [] }),
    fibers: () => [],
    reactRoot: () => null,
    gameContext: () => ({ gameService: { getSnapshot: () => ({ matches: () => true, context: { state: game, actions: [] } }) } }),
    gameBridge: () => ({ selectItem: () => {}, dispatch: evt => dispatched.push(evt) }),
    log: () => {},
    stop: msg => assert.fail(`Unexpected stop: ${msg}`),
    tickSave: () => false,
  };
  const runTickHen = new Function(...Object.keys(deps), `${fullBody}; return tickHen;`)(...Object.values(deps));
  // Case 1 (US1): 0.68 >= 0.675 -> feeds directly with 0 mixer opens
  assert.equal(runTickHen(null, []), true);
  assert.equal(task.mix, null);
  assert.deepEqual(dispatched, [{ type: 'animal.fed', animal: 'Chicken', id: '44fd741a', item: 'Mixed Grain' }]);
  // Confirm pending clears bulkCovered
  task.bulkCovered.add('Mixed Grain');
  game.henHouse.animals['44fd741a'].experience = 1680;
  assert.equal(runTickHen(null, []), true);
  assert.equal(task.pending, null);
  assert.equal(task.bulkCovered.size, 0);

  // Case 2 (US2): If Bulk Mixer says "All requests covered", tickHenMix sets task.bulkCovered and next tickHen feeds directly
  const env = createBulkEnv({
    stage: 'bulk-prepare',
    initialTab: 'bulk',
    item: 'Mixed Grain',
    bulkDoneText: 'All requests covered',
    inventory: { 'Mixed Grain': 0.5 },
  });
  env.tick();
  assert.equal(env.task.mix.stage, 'close');
  assert.equal(env.task.bulkCovered.has('Mixed Grain'), true);
  // Now on tickHen with inventory 0.5 (< 0.675) but bulkCovered has 'Mixed Grain' -> dispatches feed instead of reopening mixer
  game.inventory['Mixed Grain'] = 0.5;
  task.bulkCovered.add('Mixed Grain');
  dispatched.length = 0;
  assert.equal(runTickHen(null, []), true);
  assert.equal(task.mix, null);
  assert.deepEqual(dispatched, [{ type: 'animal.fed', animal: 'Chicken', id: '44fd741a', item: 'Mixed Grain' }]);
});

test('005-US3: henFeedableIds scales Chicken Coop with level and locks oldest animals by createdAt when over capacity', () => {
  const helpers = new Function(`${body}; return { henFeedableIds };`)();
  // Level 2 Hen House + Chicken Coop -> 15 + 5*2 = 25 capacity
  const animals25 = {};
  for (let i = 1; i <= 25; i++) animals25[`c${i}`] = { createdAt: i * 100 };
  const coopLv2 = {
    henHouse: { level: 2, animals: animals25 },
    interior: { ground: { collectibles: { 'Chicken Coop': [{ coordinates: { x: 0, y: 0 } }] } } },
  };
  assert.equal(helpers.henFeedableIds(coopLv2).size, 25);

  // Level 1 Hen House (capacity 10) with 12 chickens -> oldest 2 by createdAt locked
  const animals12 = {};
  for (let i = 1; i <= 12; i++) animals12[`c${i}`] = { createdAt: i === 1 ? 50 : i === 2 ? 60 : i * 100 };
  const overCap = { henHouse: { level: 1, animals: animals12 } };
  const feedable = helpers.henFeedableIds(overCap);
  assert.equal(feedable.size, 10);
  assert.equal(feedable.has('c1'), false);
  assert.equal(feedable.has('c2'), false);
  assert.equal(feedable.has('c3'), true);
  assert.equal(feedable.has('c12'), true);
});

test('006-US1: Golden Shrine activates Bantam Shrine 5% chicken feed cost reduction', () => {
  const helpers = new Function(`${body}; return { henHasActiveBantamShrine, henFeedUnitCost };`)();
  const now = 10_000_000;
  const gameWithGolden = {
    collectibles: { 'Golden Shrine': [{ coordinates: { x: 1, y: 1 }, placedAt: now - 5000 }] },
  };
  assert.equal(helpers.henHasActiveBantamShrine(gameWithGolden, now), true);
  assert.ok(Math.abs(helpers.henFeedUnitCost(gameWithGolden, {}, now) - 0.95) < 1e-9);

  // Unplaced Golden Shrine (no coordinates) must not count
  const unplacedGolden = {
    collectibles: { 'Golden Shrine': [{ placedAt: now - 5000 }] },
  };
  assert.equal(helpers.henHasActiveBantamShrine(unplacedGolden, now), false);
});

test('007-US2: henSchedule matches tickHen for Gold Egg, over-capacity, disabled food toggles, and reward.items', () => {
  const schedBody = source.slice(source.indexOf('  function henAwakeAt('), source.indexOf('  function henFeedShortfall('));
  const mkSchedule = controls => new Function(
    'uiEl',
    `const henTools=new Set(['Petting Hand','Brush','Music Box']), henBlockedMeals=new Map(); ${schedBody}; return henSchedule;`
  )(id => controls[id]);

  const now = 1_000_000;
  const baseControls = () => ({
    'hen-care': { checked: true },
    'hen-feed': { checked: true },
    'hen-collect': { checked: true },
    'hen-food-kernel': { checked: true },
    'hen-food-hay': { checked: true },
    'hen-food-barley': { checked: true },
    'hen-food-mixed': { checked: true },
    'hen-timing-status': { textContent: '' },
  });

  // (a) Gold Egg: skips care (ready=false even at care time) and allows free feed even when hen-food-kernel is unchecked
  const cGold = baseControls();
  cGold['hen-food-kernel'].checked = false;
  const schedGold = mkSchedule(cGold);
  const goldSleeping = {
    collectibles: { 'Gold Egg': [{ coordinates: { x: 0, y: 0 } }] },
    inventory: { Brush: 1 },
    henHouse: { animals: { 1: { state: 'idle', asleepAt: now - 40_000, awakeAt: now + 50_000, item: 'Brush', experience: 0 } } },
  };
  const rGoldSleep = schedGold(goldSleeping, now);
  assert.equal(rGoldSleep.ready, false);
  assert.equal(rGoldSleep.nextKind, 'Thức');

  const goldAwake = {
    collectibles: { 'Gold Egg': [{ coordinates: { x: 0, y: 0 } }] },
    inventory: {},
    henHouse: { animals: { 1: { state: 'idle', asleepAt: 0, awakeAt: 0, experience: 0 } } },
  };
  assert.equal(schedGold(goldAwake, now).ready, true);

  // (b) Over-capacity locked awake chicken -> ready=false for feed, but ready=true if state==='ready' for collect
  const cCap = baseControls();
  const schedCap = mkSchedule(cCap);
  const animals11 = {};
  for (let i = 1; i <= 11; i++) {
    animals11[`c${i}`] = {
      state: 'idle',
      createdAt: i * 100,
      asleepAt: i === 1 ? 0 : now,
      awakeAt: i === 1 ? 0 : now + 3600_000, // only oldest c1 is awake -> locked over capacity!
      experience: 0,
    };
  }
  const overCapGame = { inventory: {}, henHouse: { level: 1, animals: animals11 } };
  assert.equal(schedCap(overCapGame, now).ready, false);
  animals11.c1.state = 'ready';
  assert.equal(schedCap(overCapGame, now).ready, true);

  // (c) Disabled favorite food checkbox (Lv10 Mixed Grain with hen-food-mixed unchecked) -> ready=false
  const cFood = baseControls();
  cFood['hen-food-mixed'].checked = false;
  const schedFood = mkSchedule(cFood);
  const disabledFoodGame = {
    inventory: {},
    henHouse: { animals: { 1: { state: 'idle', asleepAt: 0, awakeAt: 0, experience: 1440 } } },
  };
  assert.equal(schedFood(disabledFoodGame, now).ready, false);

  // (d) Ready chicken with reward.items -> skipped (ready=false)
  const cReward = baseControls();
  const schedReward = mkSchedule(cReward);
  const rewardGame = {
    inventory: {},
    henHouse: { animals: { 1: { state: 'ready', asleepAt: 0, awakeAt: 0, reward: { items: [{ name: 'Gold Egg', amount: 1 }] } } } },
  };
  assert.equal(schedReward(rewardGame, now).ready, false);
});

test('008-US1: henFeedBatchCost computes multi-feed batch cost (Lv5 Hay x1.425 vs 0.93 opens mixer, Lv10+ 80XP, Lv15 320XP cycle, Chonky Feed, Pig Onesie, Mud)', () => {
  const helpers = new Function(`${body}; return { henXpUntilReady, henFeedBatchSize, henFeedBatchCost };`)();
  const now = 10_000_000;

  // XP until ready across levels and max-level 320 XP cycle
  assert.equal(helpers.henXpUntilReady(540), 120);
  assert.equal(helpers.henXpUntilReady(2720), 320);
  assert.equal(helpers.henXpUntilReady(2800), 240);
  assert.equal(helpers.henXpUntilReady(3040), 320);

  // Lv5 chicken (xp=540 -> 120 XP to Lv6 = 2 feeds of Hay) with Cluckulator (0.75) + Bantam Shrine (0.95) -> 0.7125 * 2 = 1.425
  const lv5Game = {
    collectibles: {
      Cluckulator: [{ coordinates: { x: 0, y: 0 } }],
      'Bantam Shrine': [{ coordinates: { x: 1, y: 0 }, createdAt: now - 1000 }],
    },
    inventory: { Hay: 0.93 },
    henHouse: {
      level: 1,
      animals: {
        c5: { id: 'c5', type: 'Chicken', state: 'idle', experience: 540, awakeAt: 0, createdAt: 100 },
      },
    },
  };
  assert.equal(helpers.henFeedBatchSize(lv5Game, lv5Game.henHouse.animals.c5), 2);
  assert.ok(Math.abs(helpers.henFeedBatchCost(lv5Game, lv5Game.henHouse.animals.c5, now) - 1.425) < 1e-9);

  // Phaser tickHen with 0.93 Hay (< 1.425) opens mixer instead of dispatching animal.fed
  const tickHenStart = source.indexOf('  function tickHen(startGame');
  const tickHenEnd = source.indexOf('  let cookingTask = null;', tickHenStart);
  const fullBody = source.slice(source.indexOf('  function henFeedShortfall('), tickHenEnd);
  const dispatched = [];
  const task = { stage: 'work', at: 0, skipped: new Set(), bulkCovered: new Set(), mixFallbackIds: new Set(), mix: null, pending: null };
  const deps = {
    henTask: task,
    henAwakeAt: () => 0,
    henCareAt: () => Infinity,
    henTools: new Set(['Petting Hand', 'Brush', 'Music Box']),
    henFoodControls: { 'Kernel Blend': 'hen-food-kernel', Hay: 'hen-food-hay', NutriBarley: 'hen-food-barley', 'Mixed Grain': 'hen-food-mixed' },
    henInterval: () => 0,
    fingerprint: JSON.stringify,
    status: {},
    location: { hash: '#/hen-house', pathname: '/hen-house', href: 'https://sunflower-land.com/#/hen-house' },
    document: { querySelector: () => null, getElementById: () => null },
    uiEl: () => ({ checked: true }),
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [] }),
    fibers: () => [],
    reactRoot: () => null,
    gameContext: () => ({ gameService: { getSnapshot: () => ({ matches: () => true, context: { state: lv5Game, actions: [] } }) } }),
    gameBridge: () => ({ selectItem: () => {}, dispatch: evt => dispatched.push(evt) }),
    log: () => {},
    stop: msg => assert.fail(`Unexpected stop: ${msg}`),
    tickSave: () => false,
  };
  const runTickHen = new Function(...Object.keys(deps), `${fullBody}; return tickHen;`)(...Object.values(deps));
  assert.equal(runTickHen(null, []), true);
  assert.equal(dispatched.length, 0);
  assert.equal(task.mix?.item, 'Hay');
  assert.equal(task.mix?.needed, 2);
  assert.equal(task.mix?.stage, 'open');

  // Lv10 Mixed Grain (80 XP/feed): 240 XP -> 3 feeds; Chonky Feed rank 1 (2x -> 160 XP) -> 2 feeds
  assert.equal(helpers.henFeedBatchSize({}, { experience: 1440 }), 3);
  assert.equal(helpers.henFeedBatchSize({ bumpkin: { skills: { 'Chonky Feed': 1 } } }, { experience: 1440 }), 2);

  // Pig Onesie (1.05x) + Mud (1.25x) -> 80 * 1.05 * 1.25 = 105 XP/feed
  const onesieMudGame = { farmHands: { bumpkins: { 1: { equipped: { onesie: 'Pig Onesie' } } } } };
  assert.equal(helpers.henFeedBatchSize(onesieMudGame, { experience: 1440, mud: { harvestsRemaining: 1 } }), 3);
  // Exact multiple: 1680 - 1470 = 210 XP / 105 XP = exactly 2 (float-safe)
  assert.equal(helpers.henFeedBatchSize(onesieMudGame, { experience: 1470, mud: { harvestsRemaining: 1 } }), 2);
});

test('008-US2: Phaser tickHen catches synchronous animal.fed errors without crashing or hanging pending, falls back to mixer once, then skips', () => {
  const tickHenStart = source.indexOf('  function tickHen(startGame');
  const tickHenEnd = source.indexOf('  let cookingTask = null;', tickHenStart);
  const fullBody = source.slice(source.indexOf('  function henFeedShortfall('), tickHenEnd);
  let throwMsg = 'Player does not have enough Hay';
  const game = {
    inventory: { Hay: 0.93 },
    henHouse: {
      level: 1,
      animals: {
        c5: { id: 'c5', type: 'Chicken', state: 'idle', experience: 540, awakeAt: 0, createdAt: 100 },
        c6: { id: 'c6', type: 'Chicken', state: 'idle', experience: 540, awakeAt: 0, createdAt: 200 },
      },
    },
  };
  const task = { stage: 'work', at: 0, skipped: new Set(), bulkCovered: new Set(['Hay']), mix: null, pending: null };
  const deps = {
    henTask: task,
    henAwakeAt: () => 0,
    henCareAt: () => Infinity,
    henTools: new Set(['Petting Hand', 'Brush', 'Music Box']),
    henFoodControls: { 'Kernel Blend': 'hen-food-kernel', Hay: 'hen-food-hay', NutriBarley: 'hen-food-barley', 'Mixed Grain': 'hen-food-mixed' },
    henInterval: () => 0,
    fingerprint: JSON.stringify,
    status: {},
    location: { hash: '#/hen-house', pathname: '/hen-house', href: 'https://sunflower-land.com/#/hen-house' },
    document: { querySelector: () => null, getElementById: () => null },
    uiEl: () => ({ checked: true }),
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [] }),
    fibers: () => [],
    reactRoot: () => null,
    gameContext: () => ({ gameService: { getSnapshot: () => ({ matches: () => true, context: { state: game, actions: [] } }) } }),
    gameBridge: () => ({ selectItem: () => {}, dispatch: () => { throw new Error(throwMsg); } }),
    log: () => {},
    stop: msg => assert.fail(`Unexpected stop: ${msg}`),
    tickSave: () => false,
  };
  const runTickHen = new Function(...Object.keys(deps), `${fullBody}; return tickHen;`)(...Object.values(deps));

  // Call 1: Player does not have enough Hay -> caught, pending=null, clears bulkCovered, opens mixer once
  assert.equal(runTickHen(null, []), true);
  assert.equal(task.pending, null);
  assert.equal(task.bulkCovered.has('Hay'), false);
  assert.equal(task.mixFallbackIds.has('c5'), true);
  assert.equal(task.mix?.item, 'Hay');
  assert.equal(task.mix?.stage, 'open');

  // Call 2: after mixer closes without solving it, second throw skips c5 cleanly (no infinite loop)
  task.mix = null;
  task.bulkCovered.add('Hay');
  assert.equal(runTickHen(null, []), true);
  assert.equal(task.pending, null);
  assert.equal(task.mix, null);
  assert.equal(task.skipped.has('c5'), true);

  // Call 3: non-shortfall error on c6 -> caught, pending=null, skips c6 without opening mixer
  throwMsg = 'Building disabled';
  task.bulkCovered.add('Hay');
  assert.equal(runTickHen(null, []), true);
  assert.equal(task.pending, null);
  assert.equal(task.mix, null);
  assert.equal(task.skipped.has('c6'), true);
});

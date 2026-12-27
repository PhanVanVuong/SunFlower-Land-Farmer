const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
const runnerBody = source.slice(source.indexOf('  function taskAdvance('), source.indexOf('  const SUPPORTED_POWER_SKILLS ='));
const body = source.slice(source.indexOf('  function saltWork('), source.indexOf('  function tickSalt('));
const saltWork = new Function(`let agingRackCap = null; ${body}; return saltWork;`)();
function farm() {
  return { buildings: { 'Aging Shed': [{ coordinates: { x: 1, y: 1 }, readyAt: 0 }] },
    agingShed: { level: 1, racks: { spice: [] } }, inventory: { Salt: 10 }, bumpkin: { skills: {} } };
}
test('only starts with a placed shed, available slot and sufficient salt', () => {
  const g = farm(); assert.equal(saltWork(g).action, 'Start');
  g.inventory.Salt = 9; assert.equal(saltWork(g), null);
  g.inventory.Salt = 10; g.buildings['Aging Shed'] = []; assert.equal(saltWork(g), null);
});
test('waits until readyAt before collecting and ignores unfinished batches', () => {
  const g = farm(); g.agingShed.racks.spice = [{ id: 'a', recipe: 'Refined Salt', readyAt: 2000 }];
  assert.equal(saltWork(g, 1999), null);
  assert.deepEqual(saltWork(g, 2000), { action: 'Collect', id: 'a' });
});
test('accounts for Ager input multiplier and occupied slots of other recipes', () => {
  const g = farm(); g.bumpkin.skills.Ager = 2;
  assert.equal(saltWork(g), null);
  g.inventory.Salt = 30; assert.equal(saltWork(g).action, 'Start');
  g.agingShed.racks.spice = [{ id: 'other', recipe: 'Salt Lick', readyAt: 0 }];
  assert.equal(saltWork(g), null);
});

function flow() {
  const game = farm(), clicks = [], dialog = { querySelectorAll: () => [] };
  const snapshot = { dialogs: [dialog] }, control = { checked: true };
  const deps = { saltWork, ui: { querySelector: () => control }, uiEl: () => control,
    errorDialogSnapshot: () => snapshot, reactRoot: () => null,
    fibers: () => [{ memoizedProps: { selectedRecipeId: 'Refined Salt' } }],
    gameContext: () => ({ gameService: { getSnapshot: () => ({ context: { state: game, actions: [{}] }, matches: () => true }) } }),
    compostClick: value => { clicks.push(value); return true; }, powerButton: (_, label) => label,
    powerCloseButton: () => 'Close', clickableElement: x => x, hitPoint: () => true,
    log: () => {}, stop: message => assert.fail(message) };
  const tickBody = source.slice(source.indexOf('  function tickSalt('), source.indexOf('  let honeyTask ='));
  const api = new Function(...Object.keys(deps), `let saltTask = null, nextSaltCheck = 0, agingRackCap = null, saving = null;
    ${runnerBody}
    ${tickBody}
    return { tick: tickSalt, set: t => saltTask=t, get:()=>saltTask, saved:()=>saving };`)(...Object.values(deps));
  api.set({ stage: 'verify', action: 'Collect', id: 'old', dialog, at: Date.now() });
  return { api, game, clicks, snapshot, control };
}
test('collect then start in the same dialog, verify each action and close once', () => {
  const s = flow();
  s.game.agingShed.racks.spice = [{ id: 'old', recipe: 'Refined Salt', readyAt: 0 }];
  s.api.tick(); assert.equal(s.api.get().stage, 'verify'); assert.deepEqual(s.clicks, []);
  s.game.agingShed.racks.spice = [];
  s.api.tick(); assert.equal(s.api.get().action, 'Start'); assert.equal(s.api.get().stage, 'select');
  s.api.tick(); s.api.tick(); s.api.tick();
  assert.deepEqual(s.clicks, ['Start']); assert.equal(s.api.get().stage, 'verify');
  s.game.agingShed.racks.spice = [{ id: 'new', recipe: 'Refined Salt', readyAt: Date.now()+60000 }];
  s.api.tick(); assert.equal(s.api.get().stage, 'close');
  s.api.tick(); s.api.tick(); assert.deepEqual(s.clicks, ['Start', 'Close']);
  s.snapshot.dialogs = []; s.api.tick(); assert.equal(s.api.get(), null); assert.ok(s.api.saved());
});
test('after collection closes without starting when salt is insufficient or automation is disabled', () => {
  for (const reason of ['empty', 'disabled']) {
    const s = flow();
    if (reason === 'empty') s.game.inventory.Salt = 0;
    else s.control.checked = false;
    s.api.tick(); assert.equal(s.api.get().stage, 'close');
    s.api.tick(); assert.deepEqual(s.clicks, ['Close']);
  }
});
test('collects remaining ready batches before selecting replacement recipe', () => {
  const s = flow(); s.game.agingShed.level = 2;
  s.game.agingShed.racks.spice = [{ id: 'second', recipe: 'Refined Salt', readyAt: 0 }];
  s.api.tick(); assert.equal(s.api.get().action, 'Collect'); assert.equal(s.api.get().id, 'second');
  assert.equal(s.api.get().stage, 'select'); assert.deepEqual(s.clicks, []);
});
test('collect then start aging fish preserves rank, decrements queued amount, and switches tab across racks', () => {
  const game = farm(), clicks = [], dialog = { querySelectorAll: () => [] };
  game.agingShed.racks.aging = [{ id: 'old-fish', fish: 'Anchovy', readyAt: 0 }];
  game.inventory.Anchovy = 3;
  const controls = {
    'auto-salt': { checked: true },
    'salt-fish-1': { value: 'Anchovy' },
    'salt-fish-amount-1': { value: '2' }
  };
  let savedCount = 0;
  const deps = {
    saltWork: g => {
      const aging = g.agingShed.racks.aging || [];
      const ready = aging.find(j => j.readyAt <= Date.now());
      if (ready) return { action: 'Collect', id: ready.id, rack: 'aging' };
      return aging.length < (g.agingShed.level || 1) && Number(controls['salt-fish-amount-1'].value) > 0
        ? { action: 'Start', recipe: 'Anchovy', amount: 2, rank: 1, rack: 'aging' }
        : null;
    },
    ui: { querySelector: () => controls['auto-salt'] },
    uiEl: id => controls[id],
    saveSettings: () => { savedCount++; },
    errorDialogSnapshot: () => ({ dialogs: [dialog] }),
    reactRoot: () => null,
    fibers: () => [{ memoizedProps: { currentTab: 'agingRack', selectedFish: 'Anchovy' } }],
    gameContext: () => ({ gameService: { getSnapshot: () => ({ context: { state: game, actions: [{}] }, matches: () => true }) } }),
    compostClick: value => { clicks.push(value); return true; },
    powerButton: (_, label) => label,
    powerCloseButton: () => 'Close',
    clickableElement: x => x,
    hitPoint: () => true,
    log: () => {},
    stop: message => assert.fail(message)
  };
  const tickBody = source.slice(source.indexOf('  function tickSalt('), source.indexOf('  let honeyTask ='));
  const api = new Function(...Object.keys(deps), `let saltTask = null, nextSaltCheck = 0, agingRackCap = null, saving = null;
    ${runnerBody}
    ${tickBody}
    return { tick: tickSalt, set: t => saltTask=t, get:()=>saltTask };`)(...Object.values(deps));

  api.set({ stage: 'verify', action: 'Collect', id: 'old-fish', rack: 'aging', dialog, at: Date.now() });
  game.agingShed.racks.aging = [];
  api.tick();
  assert.equal(api.get().action, 'Start');
  assert.equal(api.get().rank, 1);
  assert.equal(api.get().stage, 'select');

  api.tick(); api.tick(); api.tick();
  assert.deepEqual(clicks, ['Start Aging']);
  assert.equal(api.get().stage, 'verify');

  game.agingShed.racks.aging = [{ id: 'new-fish', fish: 'Anchovy', readyAt: Date.now() + 60000 }];
  api.tick();
  assert.equal(controls['salt-fish-amount-1'].value, '1');
  assert.equal(savedCount, 1);
  assert.equal(api.get().stage, 'close');

  // Switching from spice Collect to aging Start returns to tab stage
  api.set({ stage: 'verify', action: 'Collect', id: 'old-spice', rack: 'spice', dialog, at: Date.now() });
  game.agingShed.racks.spice = [];
  game.agingShed.racks.aging = [];
  api.tick();
  assert.equal(api.get().rack, 'aging');
  assert.equal(api.get().stage, 'tab');
});

test('multi-slot Aging Shed queues all fish consecutively across ranks without closing early, then closes once', () => {
  const game = farm(), clicks = [];
  class MockEl {}
  const tunaEl = new MockEl();
  const dialog = { querySelectorAll: () => [], contains: el => el === tunaEl };
  game.agingShed.level = 3;
  game.agingShed.racks.aging = [];
  game.inventory = { Salt: 50, Anchovy: 5, Tuna: 5 };
  const controls = {
    'auto-salt': { checked: true },
    'auto-salt-fish': { checked: true },
    'auto-refined-salt': { checked: false },
    'salt-fish-1': { value: 'Anchovy' },
    'salt-fish-amount-1': { value: '2' },
    'salt-fish-2': { value: 'Tuna' },
    'salt-fish-amount-2': { value: '1' },
    'salt-fish-3': { value: 'none' },
    'salt-fish-amount-3': { value: '0' },
    'salt-fish-4': { value: 'none' },
    'salt-fish-amount-4': { value: '0' },
  };
  let selectedFish = 'Anchovy';
  const selectBody = source.slice(source.indexOf('  function selectedSaltFish('), source.indexOf('  let honeyTask ='));
  const deps = {
    ui: { querySelector: () => controls['auto-salt'] },
    uiEl: id => controls[id],
    syncSaltFishOptions: () => {},
    saveSettings: () => {},
    errorDialogSnapshot: () => ({ dialogs: [dialog] }),
    reactRoot: () => null,
    fibers: () => [
      { memoizedProps: { currentTab: 'agingRack', selectedFish } },
      { key: '.$Tuna', stateNode: tunaEl, memoizedProps: { onClick: () => {} }, return: null },
    ],
    HTMLElement: MockEl,
    gameContext: () => ({ gameService: { getSnapshot: () => ({ context: { state: game, actions: [{}] }, matches: () => true }) } }),
    compostClick: value => {
      if (value === tunaEl) { selectedFish = 'Tuna'; clicks.push('Select:Tuna'); }
      else clicks.push(value);
      return true;
    },
    powerButton: (_, label) => label,
    powerCloseButton: () => 'Close',
    clickableElement: x => x,
    hitPoint: () => true,
    log: () => {},
    stop: message => assert.fail(message),
  };
  const api = new Function(...Object.keys(deps), `let saltTask = null, nextSaltCheck = 0, agingRackCap = null, saving = null,
    activeKind, pending, preparedTarget, itemSelection, power, henTask, compostTask, honeyTask, seedBuyTask, axeRestockTask;
    ${runnerBody}
    ${selectBody}
    return { tick: tickSalt, set: t => saltTask = t, get: () => saltTask };`)(...Object.values(deps));

  // Start already inside open Aging Shed on agingRack tab for slot 1 (Anchovy #1)
  api.set({ stage: 'select', action: 'Start', recipe: 'Anchovy', rank: 1, rack: 'aging', dialog, at: Date.now() });
  api.tick(); // select -> act (Anchovy already selected)
  api.tick(); // act -> verify (clicks Start Aging #1)
  assert.deepEqual(clicks, ['Start Aging']);
  game.agingShed.racks.aging.push({ id: 'slot-1', fish: 'Anchovy', readyAt: Date.now() + 60000 });
  game.inventory.Anchovy--;
  api.tick(); // verify #1 -> stays open in 'select' for Anchovy #2!
  assert.equal(controls['salt-fish-amount-1'].value, '1');
  assert.equal(api.get().stage, 'select');
  assert.equal(api.get().recipe, 'Anchovy');

  api.tick(); // select -> act
  api.tick(); // act -> verify (clicks Start Aging #2)
  assert.deepEqual(clicks, ['Start Aging', 'Start Aging']);
  game.agingShed.racks.aging.push({ id: 'slot-2', fish: 'Anchovy', readyAt: Date.now() + 60000 });
  game.inventory.Anchovy--;
  api.tick(); // verify #2 -> amount-1 hits 0, advances immediately to rank 2 (Tuna) without closing!
  assert.equal(controls['salt-fish-amount-1'].value, '0');
  assert.equal(api.get().stage, 'select');
  assert.equal(api.get().recipe, 'Tuna');
  assert.equal(api.get().rank, 2);

  api.tick(); // clicks Tuna box -> waitSelect
  api.tick(); // waitSelect -> act
  api.tick(); // act -> verify (clicks Start Aging #3)
  assert.deepEqual(clicks, ['Start Aging', 'Start Aging', 'Select:Tuna', 'Start Aging']);
  game.agingShed.racks.aging.push({ id: 'slot-3', fish: 'Tuna', readyAt: Date.now() + 60000 });
  game.inventory.Tuna--;
  api.tick(); // verify #3 -> all 3 slots full, amount-2 hits 0 -> NOW transitions to 'close' once!
  assert.equal(controls['salt-fish-amount-2'].value, '0');
  assert.equal(api.get().stage, 'close');
  api.tick();
  assert.deepEqual(clicks, ['Start Aging', 'Start Aging', 'Select:Tuna', 'Start Aging', 'Close']);
});

test('fermentation rack collects ready jobs, starts timed & instant recipes via XState, honors Ager multiplier and decrements quota', () => {
  const fermConstBody = source.slice(
    source.indexOf('  const FERMENTATION_STATIC_RECIPES ='),
    source.indexOf('  const COOKING_FOODS =')
  );
  const fermWorkBody = source.slice(
    source.indexOf('  function fermentationWork('),
    source.indexOf('  function saltWork(')
  );
  const tickBody = source.slice(source.indexOf('  function tickSalt('), source.indexOf('  let honeyTask ='));
  const sent = [];
  let savedSettings = 0;
  const controls = {
    'auto-salt': { checked: true },
    'auto-fermentation': { checked: true },
    'ferm-recipe-1': { value: 'Pickled Radish' },
    'ferm-amount-1': { value: '1' },
    'ferm-recipe-2': { value: 'Salt from Seaweed' },
    'ferm-amount-2': { value: '1' },
    'ferm-status': { textContent: '' },
  };
  const game = {
    buildings: { 'Aging Shed': [{ coordinates: { x: 1, y: 1 }, readyAt: 0 }] },
    agingShed: { level: 1, racks: { spice: [], aging: [], fermentation: [{ id: 'done1', recipe: 'Pickled Radish', readyAt: 0 }] } },
    inventory: { Radish: 20, Salt: 10, Seaweed: 8 },
    bumpkin: { skills: { Ager: 1 } }, // 2x multiplier: Pickled Radish needs 20 Radish + 10 Salt; Salt from Seaweed needs 8 Seaweed
  };
  const deps = {
    uiEl: id => controls[id] || null,
    saltWork: () => null,
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [] }),
    fibers: () => [],
    reactRoot: () => null,
    gameContext: () => ({
      gameService: {
        getSnapshot: () => ({ context: { state: game, actions: [{ type: 'fermentation.collected' }] }, matches: () => true }),
        send: evt => sent.push(evt),
      },
    }),
    saveSettings: () => { savedSettings++; },
    log: () => {},
    stop: msg => assert.fail(msg),
  };
  const api = new Function(...Object.keys(deps), `
    let saltTask = null, nextSaltCheck = 0, agingRackCap = null, saving = null,
      activeKind = null, pending = null, preparedTarget = null, itemSelection = null, power = null,
      henTask = null, compostTask = null, honeyTask = null, seedBuyTask = null, axeRestockTask = null, _snapTick = 0;
    ${fermConstBody}
    ${fermWorkBody}
    ${runnerBody}
    ${tickBody}
    return { tickSalt, fermentationWork, recipes: FERMENTATION_RECIPES, task: () => saltTask, saved: () => saving };
  `)(...Object.values(deps));

  assert.ok(api.recipes['Capsule Bait (Aged Anchovy, Pickled Zucchini)']);

  // Tick 1: collects ready fermentation job
  assert.equal(api.tickSalt(game), true);
  assert.deepEqual(sent[0], { type: 'fermentation.collected' });

  // Confirm collect -> immediately chains to Start Pickled Radish (rank 1)
  game.agingShed.racks.fermentation = [];
  assert.equal(api.tickSalt(), true);
  assert.equal(sent[1].type, 'fermentation.started');
  assert.equal(sent[1].recipe, 'Pickled Radish');
  assert.ok(sent[1].jobId);

  // Confirm timed Pickled Radish -> decrements rank 1 to 0, slot 1/1 is now full, chains to instant Salt from Seaweed (rank 2)!
  game.agingShed.racks.fermentation = [{ id: sent[1].jobId, recipe: 'Pickled Radish', readyAt: Date.now() + 60000 }];
  game.inventory.Radish = 0;
  game.inventory.Salt = 0;
  assert.equal(api.tickSalt(), true);
  assert.equal(controls['ferm-amount-1'].value, '0');
  assert.equal(sent[2].type, 'fermentation.started');
  assert.equal(sent[2].recipe, 'Salt from Seaweed');

  // Confirm instant Salt from Seaweed (Seaweed 8 -> 0) -> decrements rank 2 to 0, finishes and schedules save
  game.inventory.Seaweed = 0;
  assert.equal(api.tickSalt(), true);
  assert.equal(controls['ferm-amount-2'].value, '0');
  assert.equal(api.task(), null);
  assert.ok(api.saved());
  assert.equal(savedSettings, 2);
});

test('refined-salt-amount: blank = unlimited, 0 = skip, positive integer decrements on start confirmation', () => {
  const controls = {
    'auto-salt': { checked: true },
    'auto-salt-fish': { checked: false },
    'auto-refined-salt': { checked: true },
    'refined-salt-amount': { value: '' },
  };
  const sw = new Function('uiEl', `let agingRackCap = null; const ui = {}; ${body}; return saltWork;`)(id => controls[id]);
  const g = farm();
  assert.equal(sw(g)?.recipe, 'Refined Salt');
  controls['refined-salt-amount'].value = '0';
  assert.equal(sw(g), null);
  controls['refined-salt-amount'].value = '2';
  assert.equal(sw(g)?.recipe, 'Refined Salt');
});

test('009-US2: Tornado guard blocks Aging Shed in tickSalt and Composters in tickComposter', () => {
  const fermConstBody = source.slice(
    source.indexOf('  const FERMENTATION_STATIC_RECIPES ='),
    source.indexOf('  const COOKING_FOODS =')
  );
  const fermWorkBody = source.slice(
    source.indexOf('  function fermentationWork('),
    source.indexOf('  function saltWork(')
  );
  const tickSaltBody = source.slice(source.indexOf('  function tickSalt('), source.indexOf('  let honeyTask ='));
  const compostBody = source.slice(source.indexOf('  function tickComposter('), source.indexOf('  let axeRestockTask ='));

  const sent = [];
  const opened = [];
  const controls = {
    'auto-salt': { checked: true },
    'ferm-status': { textContent: '' },
    'compost-bin': { checked: true },
    'compost-turbo': { checked: false },
    'compost-premium': { checked: false },
  };
  const game = {
    buildings: {
      'Aging Shed': [{ id: 'as-1', coordinates: { x: 1, y: 1 }, readyAt: 0 }],
      'Compost Bin': [{ id: 'cb-1', coordinates: { x: 2, y: 2 }, readyAt: 0 }],
    },
    agingShed: { level: 1, racks: { spice: [], fermentation: [{ id: 'f1', recipe: 'Pickled Radish', readyAt: 1 }] } },
    inventory: { Salt: 20 },
    bumpkin: { skills: {} },
  };
  const disabledNames = new Set(['Aging Shed', 'Compost Bin']);
  const deps = {
    saltWork,
    ui: { querySelector: () => ({ checked: true }) },
    uiEl: id => controls[id] || { checked: false, value: 'none' },
    errorDialogSnapshot: () => ({ dialogs: [], blocked: false }),
    reactRoot: () => null,
    fibers: () => [],
    gameContext: () => ({ gameService: { getSnapshot: () => ({ context: { state: game, actions: [] }, matches: () => true }), send: e => sent.push(e) } }),
    gameBridge: () => ({ dispatch: e => sent.push(e) }),
    isBuildingTornadoDisabled: (_g, name) => disabledNames.has(name),
    openPhaserModal: (_nodes, kind, opts) => { opened.push({ kind, opts }); return true; },
    document: { querySelectorAll: () => [] },
    visible: () => false,
    clickableElement: () => null,
    hitPoint: () => null,
    compostClick: () => false,
    requirementsAvailable: () => true,
    enabled: { compost: true },
    log: () => {},
    stop: m => assert.fail(m),
    saveSettings: () => {},
  };
  const api = new Function(
    ...Object.keys(deps),
    `let saltTask = null, nextSaltCheck = 0, agingRackCap = null, saving = null, activeKind = null, pending = null, preparedTarget = null, itemSelection = null, power = null, henTask = null, compostTask = null, honeyTask = null, seedBuyTask = null, axeRestockTask = null;
     const compostTypes = { "Compost Bin": "compost-bin", "Turbo Composter": "compost-turbo", "Premium Composter": "compost-premium" };
     const compostRetry = new Map(), compostBlocked = new Map();
     ${fermConstBody}
     ${fermWorkBody}
     ${runnerBody}
     ${tickSaltBody}
     ${compostBody}
     return { tickSalt, tickComposter, compostRetry };`
  )(...Object.values(deps));

  assert.equal(api.tickSalt(game), false);
  assert.equal(sent.length, 0);
  assert.match(controls['ferm-status'].textContent, /Aging Shed đang bị khóa bởi bão Tornado/);

  assert.equal(api.tickComposter(game), false);
  assert.equal(opened.length, 0);
  assert.ok((api.compostRetry.get('Compost Bin') || 0) > Date.now());
});

test('010-US3: tickSalt prefers direct dispatch for Aging Rack & Spice Rack and decrements quotas on confirm', () => {
  const tickBody = source.slice(source.indexOf('  function tickSalt('), source.indexOf('  let honeyTask ='));
  const sent = [];
  let savedCount = 0;
  const now = Date.now();
  const game = farm();
  game.agingShed.level = 2;
  game.agingShed.racks.aging = [{ id: 'done-a', fish: 'Anchovy', readyAt: now - 1000 }];
  game.agingShed.racks.spice = [{ id: 'done-s', recipe: 'Refined Salt', readyAt: now - 1000 }];
  game.inventory = { Salt: 50, Anchovy: 5 };
  const controls = {
    'auto-salt': { checked: true },
    'auto-salt-fish': { checked: true },
    'auto-refined-salt': { checked: true },
    'salt-fish-1': { value: 'Anchovy' },
    'salt-fish-amount-1': { value: '1' },
    'refined-salt-amount': { value: '2' },
    'auto-recover': { checked: true },
  };
  const deps = {
    ui: { querySelector: () => controls['auto-salt'] },
    uiEl: id => controls[id] || null,
    selectedSaltFish: () => Number(controls['salt-fish-amount-1'].value) > 0
      ? { fish: 'Anchovy', amount: Number(controls['salt-fish-amount-1'].value), rank: 1 } : null,
    errorDialogSnapshot: () => ({ dialogs: [], blocked: false }),
    reactRoot: () => null,
    fibers: () => [],
    gameBridge: () => ({ dispatch: evt => sent.push(evt) }),
    gameContext: () => ({ gameService: { getSnapshot: () => ({ context: { state: game, actions: [{}] }, matches: () => true }) } }),
    log: () => {},
    stop: m => assert.fail(m),
    saveSettings: () => { savedCount++; },
  };
  const api = new Function(...Object.keys(deps), `
    let saltTask = null, nextSaltCheck = 0, agingRackCap = null, saving = null,
      activeKind = null, pending = null, preparedTarget = null, itemSelection = null,
      power = null, henTask = null, compostTask = null, honeyTask = null, seedBuyTask = null, axeRestockTask = null;
    ${body}
    ${runnerBody}
    ${tickBody}
    return { tickSalt, getTask: () => saltTask, getSaving: () => saving };
  `)(...Object.values(deps));

  // 1. Collect ready aging fish
  assert.equal(api.tickSalt(game), true);
  assert.deepEqual(sent[0], { type: 'agingRack.collected' });
  game.agingShed.racks.aging = [];
  // 2. Confirm aging collect -> chains directly to spiceRack.collected
  assert.equal(api.tickSalt(), true);
  assert.deepEqual(sent[1], { type: 'spiceRack.collected' });
  game.agingShed.racks.spice = [];
  // 3. Confirm spice collect -> chains directly to agingRack.started
  assert.equal(api.tickSalt(), true);
  assert.equal(sent[2].type, 'agingRack.started');
  assert.equal(sent[2].fish, 'Anchovy');
  assert.ok(sent[2].slotId);
  game.agingShed.racks.aging.push({ id: sent[2].slotId, fish: 'Anchovy', readyAt: Date.now() + 60000 });
  // 4. Confirm aging start -> decrements salt-fish-amount-1 to 0, chains to spiceRack.started
  assert.equal(api.tickSalt(), true);
  assert.equal(controls['salt-fish-amount-1'].value, '0');
  assert.equal(sent[3].type, 'spiceRack.started');
  assert.equal(sent[3].recipe, 'Refined Salt');
  assert.ok(sent[3].jobId);
  game.agingShed.racks.spice.push({ id: sent[3].jobId, recipe: 'Refined Salt', readyAt: Date.now() + 60000 });
  // 5. Confirm spice start -> decrements refined-salt-amount to 1
  assert.equal(api.tickSalt(), true);
  assert.equal(controls['refined-salt-amount'].value, '1');
  assert.equal(savedCount, 2);
});

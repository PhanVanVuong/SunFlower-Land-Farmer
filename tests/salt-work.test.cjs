const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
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
      const ready = (g.agingShed.racks.aging || []).find(j => j.readyAt <= Date.now());
      if (ready) return { action: 'Collect', id: ready.id, rack: 'aging' };
      return Number(controls['salt-fish-amount-1'].value) > 0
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

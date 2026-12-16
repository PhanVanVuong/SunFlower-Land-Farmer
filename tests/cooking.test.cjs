const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
const runnerBody = source.slice(source.indexOf('  function taskAdvance('), source.indexOf('  const SUPPORTED_POWER_SKILLS ='));
const body = source.slice(source.indexOf('  let cookingTask ='), source.indexOf('  // Social actions'));
function setup(kind = 'firepit') {
  const controls = {};
  for (const k of ['firepit', 'deli']) {
    for (const suffix of ['new-batch', 'status', 'food', 'amount'])
      controls[`${k}-${suffix}`] = { value: suffix === 'amount' ? '2' : 'Mashed Potato', options: [{ value: 'Mashed Potato' }],
        addEventListener() {}, add(option) { this.options.push(option); } };
    controls[`${k}-food-1`] = controls[`${k}-food`];
    controls[`${k}-amount-1`] = controls[`${k}-amount`];
    for (const r of [2, 3, 4]) {
      controls[`${k}-food-${r}`] = { value: 'none', options: [{ value: 'none' }], addEventListener() {}, add(option) { this.options.push(option); } };
      controls[`${k}-amount-${r}`] = { value: '', addEventListener() {} };
    }
  }
  const building = { id: 'b1', coordinates: { x: 0, y: 0 }, crafting: [] };
  const name = kind === 'firepit' ? 'Fire Pit' : 'Deli';
  const game = { buildings: { [name]: [building] }, inventory: {}, farmActivity: {} };
  const c = { farmId: 123, state: game, actions: [] };
  const dialogs = { dialogs: [], blocked: false };
  const store = new Map(), clicks = [], errors = [];
  class Element {}
  const host = new Element();
  const p = { buildingName: name, buildingId: 'b1', recipes: [{ name: 'Mashed Potato' }], selected: { name: 'Mashed Potato' },
    readyRecipes: [], setSelected(recipe) { this.selected = recipe; }, onClose() { dialogs.dialogs = []; } };
  const nodes = [{ stateNode: host, memoizedProps: { onClick() {} }, return: { memoizedProps: { name, buildingId: 'b1' } } },
    { memoizedProps: p }];
  const enabled = { firepit: true, deli: true };
  let button = true, traversals = 0;
  const deps = { COOKING_BUILDINGS: { firepit: 'Fire Pit', deli: 'Deli' }, enabled,
    ui: { getElementById: id => controls[id] }, uiEl: id => controls[id], localStorage: { getItem: key => store.get(key), setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
    fibers: () => { traversals++; return nodes; }, reactRoot: () => null, gameContext: () => ({ gameService: { getSnapshot: () => ({ context: c, matches: () => true }) } }),
    danger: () => null, errorDialogSnapshot: () => dialogs, HTMLElement: Element,
    location: { href: 'home' }, powerButton: (_, text) => (Array.isArray(button) ? button.includes(text) : button) ? text : null, workbenchCloseButton: () => 'close',
    workbenchClick: el => { clicks.push(el); return true; }, log: () => {}, stop: msg => errors.push(msg), saveSettings: () => {}, Option: function(label, value) { this.value = value; } };
  const api = new Function(...Object.keys(deps), `let activeKind,pending,preparedTarget,itemSelection,saving,power,woodRow;
    ${runnerBody}
    ${body}
    return { full:cookingQueueFull, tick: tickCooking, get:()=>cookingTask, confirm:cookingConfirmed,
      saved:()=>saving, clear:()=>{cookingTask=null; cookingNextCheck.clear(); saving=null;} };
  `)(...Object.values(deps));
  const key = `sfl-cooking-v1:123:${kind}`;
  const plan = () => JSON.parse(store.get(key));
  const open = () => { api.tick(game, kind); dialogs.dialogs = [{}]; api.tick(); api.tick(); api.tick(); };
  return { api, game, c, building, controls, p, nodes, enabled, clicks, store, errors, dialogs, key, plan, open,
    traversals: () => traversals, button: value => button = value };
}
for (const kind of ['firepit', 'deli']) test(`${kind}: cook once, confirm queue, persist progress, close and save`, () => {
  const s = setup(kind); s.open();
  assert.equal(s.clicks.filter(x => x === 'Cook').length, 1);
  s.api.tick(); assert.equal(s.clicks.filter(x => x === 'Cook').length, 1);
  s.building.crafting.push({ id: 'r1', name: 'Mashed Potato' }); s.c.actions = [{}];
  s.api.tick(); assert.equal(s.plan().done, 1); assert.equal(s.plan().pending, undefined);
  s.api.tick(); s.api.tick(); assert.equal(s.api.get(), null); assert.ok(s.api.saved());
});
test('reload reconciles persisted pending cook instead of sending again', () => {
  const s = setup(); s.open(); s.api.clear();
  s.building.crafting.push({ id: 'r1', name: 'Mashed Potato' });
  s.api.tick(s.game, 'firepit');
  assert.equal(s.plan().done, 1); assert.equal(s.clicks.filter(x => x === 'Cook').length, 1);
});
test('instant recipe confirms from inventory and is not duplicated', () => {
  const s = setup(); s.open(); s.game.inventory['Mashed Potato'] = 2; s.api.tick();
  assert.equal(s.plan().done, 1);
});
test('completed quota never queues more; skips opening even with ready food', () => {
  const s = setup(); s.controls['firepit-amount'].value = '0'; s.store.set(s.key, JSON.stringify({ food: 'Mashed Potato', target: 2, done: 2, slotRank: 1 }));
  assert.equal(s.api.tick(s.game, 'firepit'), false);
  s.building.crafting = [{ id: 'r1', name: 'Mashed Potato' }]; s.p.readyRecipes = [...s.building.crafting];
  assert.equal(s.api.tick(s.game, 'firepit'), false);
  assert.ok(!s.clicks.includes('Cook'));
  assert.equal(s.plan().done, 2);
});
test('disabled cook button closes and yields when ingredients are missing or chef is busy', () => {
  const s = setup(); s.button(false); s.open();
  assert.equal(s.api.get().stage, 'close'); assert.equal(s.plan().done, 0); assert.equal(s.plan().pending, undefined);
});
test('wrong building, visitor and invalid quantity cannot start cooking', () => {
  const s = setup(); s.c.visitorId = 456; assert.equal(s.api.tick(s.game, 'firepit'), false);
  delete s.c.visitorId; s.controls['firepit-amount'].value = '1.5'; assert.equal(s.api.tick(s.game, 'firepit'), false);
  s.controls['firepit-amount'].value = '2'; s.building.coordinates = undefined; assert.equal(s.api.tick(s.game, 'firepit'), false);
  assert.equal(s.clicks.length, 0);
});
test('unconfirmed action times out without clearing journal or resending', () => {
  const s = setup(); s.open(); s.api.get().at = 0; s.api.tick();
  assert.equal(s.errors.length, 1); assert.ok(s.plan().pending); assert.equal(s.clicks.filter(x => x === 'Cook').length, 1);
});
test('changing selection before sending closes instead of cooking wrong food', () => {
  const s = setup(); s.api.tick(s.game, 'firepit'); s.controls['firepit-food'].value = 'Pumpkin Soup'; s.api.tick();
  assert.equal(s.api.get().stage, 'close'); assert.ok(!s.clicks.includes('Cook'));
});
for (const kind of ['firepit', 'deli']) test(`${kind}: full non-VIP kitchen is skipped without opening`, () => {
  const s = setup(kind);
  s.building.crafting = [{ id: 'busy', name: 'Mashed Potato', readyAt: Date.now() + 60000 }];
  assert.equal(s.api.tick(s.game, kind), false);
  assert.equal(s.api.get(), null); assert.equal(s.clicks.length, 0);
});
test('VIP capacity is four, including trial and lifetime access', () => {
  for (const vip of ['paid', 'trial', 'lifetime']) {
    const s = setup();
    if (vip === 'paid') s.game.vip = { expiresAt: Date.now() + 60000 };
    if (vip === 'trial') s.game.vip = { trialStartedAt: Date.now() - 1000 };
    if (vip === 'lifetime') s.game.inventory['Lifetime Farmer Banner'] = 1;
    s.building.crafting = Array.from({ length: 3 }, (_, id) => ({ id, name: 'Mashed Potato', readyAt: Date.now() + 60000 }));
    assert.equal(s.api.full(s.game, s.building, []), false);
    s.building.crafting.push({ id: 4, name: 'Mashed Potato', readyAt: Date.now() + 120000 });
    assert.equal(s.api.tick(s.game, 'firepit'), false); assert.equal(s.clicks.length, 0);
  }
});
test('live ready dishes override stale future timers so collection is not blocked', () => {
  const s = setup(); const job = { id: 'ready', name: 'Mashed Potato', readyAt: Date.now() + 60000 };
  s.building.crafting = [job]; s.p.readyRecipes = [job]; s.p.queue = [];
  assert.equal(s.api.full(s.game, s.building, s.nodes), false);
  s.open(); assert.ok(s.clicks.includes('Collect'));
});
test('pending cook is reconciled even when it fills the last slot', () => {
  const s = setup(); s.open(); s.api.clear();
  s.building.crafting = [{ id: 'last', name: 'Mashed Potato', readyAt: Date.now() + 60000 }];
  s.api.tick(s.game, 'firepit'); assert.equal(s.plan().done, 1);
  assert.equal(s.clicks.filter(x => x === 'Cook').length, 1);
});
test('inactive and throttled kitchens do not rescan React', () => {
  const s = setup();
  s.api.tick(); assert.equal(s.traversals(), 0);
  s.enabled.firepit = false; s.api.tick(s.game, 'firepit'); assert.equal(s.traversals(), 0);
  s.enabled.firepit = true;
  s.building.crafting = [{ id: 'busy', name: 'Mashed Potato', readyAt: Date.now()+60000 }];
  s.api.tick(s.game, 'firepit'); assert.equal(s.traversals(), 1);
  s.api.tick(s.game, 'firepit'); assert.equal(s.traversals(), 1);
});

for (const kind of ['firepit', 'deli']) test(`${kind}: queues once and counts only after confirmation`, () => {
  const s = setup(kind);
  s.game.vip = { expiresAt: Date.now() + 60000 };
  s.building.crafting = [{ id: 'busy', name: 'Soup', readyAt: Date.now() + 60000 }];
  s.button(['Add to Queue']); s.open();
  assert.equal(s.clicks.filter(x => x === 'Add to Queue').length, 1);
  assert.equal(s.plan().done, 0); assert.equal(s.plan().pending.action, 'cook');
  s.api.tick(); assert.equal(s.clicks.filter(x => x === 'Add to Queue').length, 1);
  s.building.crafting.push({ id: 'queued', name: 'Mashed Potato', readyAt: Date.now() + 120000 });
  s.api.tick(); assert.equal(s.plan().done, 1); assert.equal(s.plan().pending, undefined);
});

test('queue filling after opening prevents submission', () => {
  const s = setup(); s.game.vip = { expiresAt: Date.now() + 60000 };
  s.api.tick(s.game, 'firepit'); s.dialogs.dialogs = [{}]; s.api.tick(); s.api.tick();
  s.building.crafting = Array.from({ length: 4 }, (_, id) => ({ id, name: 'Soup', readyAt: Date.now() + 60000 }));
  s.button(['Add to Queue']); s.api.tick();
  assert.equal(s.api.get().stage, 'close'); assert.equal(s.plan().pending, undefined);
  assert.ok(!s.clicks.includes('Add to Queue'));
});

test('non-VIP never opens the queue upgrade prompt', () => {
  const s = setup(); s.button(['Add to Queue']); s.open();
  assert.ok(!s.clicks.includes('Add to Queue')); assert.equal(s.plan().pending, undefined);
});

test('quota reached prevents another queued dish', () => {
  const s = setup(); s.game.vip = { expiresAt: Date.now() + 60000 };
  s.controls['firepit-amount'].value = '0'; s.store.set(s.key, JSON.stringify({ food: 'Mashed Potato', target: 2, done: 2 }));
  s.building.crafting = [{ id: 'busy', name: 'Mashed Potato', readyAt: Date.now() + 60000 }];
  s.button(['Add to Queue']);
  assert.equal(s.api.tick(s.game, 'firepit'), false);
  assert.equal(s.api.get(), null);
  assert.equal(s.clicks.length, 0);
  assert.ok(!s.clicks.includes('Add to Queue')); assert.equal(s.plan().pending, undefined);
});

for (const kind of ['firepit', 'deli']) test(`${kind}: collect then refill queue in the same dialog and close once`, () => {
  const s = setup(kind); s.game.vip = { expiresAt: Date.now() + 60000 };
  const ready = { id: 'ready', name: 'Mashed Potato', readyAt: 1 };
  const busy = { id: 'busy', name: 'Soup', readyAt: Date.now() + 60000 };
  s.building.crafting = [ready, busy]; s.p.readyRecipes = [ready];
  let closes = 0; s.p.onClose = () => { closes++; s.dialogs.dialogs = []; };
  s.button(['Collect']); s.open(); const dialog = s.dialogs.dialogs[0];
  s.api.tick(); assert.equal(s.clicks.filter(x => x === 'Collect').length, 1);
  s.building.crafting = [busy]; s.p.readyRecipes = []; s.button(['Add to Queue']);
  s.api.tick(); assert.equal(s.api.get().stage, 'select'); assert.equal(closes, 0);
  for (let i = 1; i <= 2; i++) {
    s.api.tick(); s.api.tick();
    assert.equal(s.dialogs.dialogs[0], dialog);
    assert.equal(s.clicks.filter(x => x === 'Add to Queue').length, i);
    s.api.tick(); assert.equal(s.clicks.filter(x => x === 'Add to Queue').length, i);
    s.building.crafting.push({ id: `new${i}`, name: 'Mashed Potato', readyAt: Date.now() + i * 120000 });
    s.api.tick(); assert.equal(s.plan().done, i);
  }
  assert.equal(s.api.get().stage, 'close'); s.api.tick(); s.api.tick();
  assert.equal(closes, 1); assert.equal(s.api.get(), null);
});

test('after collection opt-out, changed food, quota or missing ingredients closes without cooking', () => {
  for (const mode of ['disabled', 'changed', 'quota', 'ingredients']) {
    const s = setup();
    const ready = { id: 'ready', name: 'Mashed Potato', readyAt: 1 };
    s.building.crafting = [ready]; s.p.readyRecipes = [ready]; s.open();
    s.building.crafting = []; s.p.readyRecipes = [];
    if (mode === 'disabled') s.enabled.firepit = false;
    if (mode === 'changed') s.controls['firepit-food'].value = 'Pumpkin Soup';
    if (mode === 'quota') s.controls['firepit-amount'].value = '0';
    if (mode === 'ingredients') s.button(false);
    s.api.tick();
    if (mode === 'ingredients') { s.api.tick(); s.api.tick(); }
    assert.equal(s.api.get().stage, 'close', mode);
    assert.ok(!s.clicks.includes('Cook')); assert.ok(!s.clicks.includes('Add to Queue'));
  }
});

test('auto-recover on verify timeout closes dialog, defers 30s, and preserves pending journal without resending', () => {
  const s = setup();
  s.controls['auto-recover'] = { checked: true };
  s.open();
  assert.ok(s.plan().pending, 'pending cook should be recorded');
  s.api.get().at = 0;
  const result = s.api.tick();
  assert.equal(result, false);
  assert.equal(s.api.get(), null, 'stuck cookingTask should be cleared');
  assert.equal(s.errors.length, 0, 'auto-recover must not stop the bot');
  assert.ok(s.plan().pending, 'pending journal MUST be preserved to prevent duplicate cooking');
  assert.equal(s.dialogs.dialogs.length, 0, 'dialog should be closed on recover');
});

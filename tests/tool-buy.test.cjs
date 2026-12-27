const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
const runnerBody = source.slice(source.indexOf('  function taskAdvance('), source.indexOf('  const SUPPORTED_POWER_SKILLS ='));
const body = source.slice(source.indexOf('  let axeRestockTask ='), source.indexOf('  // stock, coin price'));
function setup(name = 'Axe') {
  const shop = { querySelectorAll: () => ['Craft 1', 'Craft 10', 'Craft 60'].map(textContent => ({ textContent })) };
  const game = { inventory: {}, stock: { Axe: 5, Pickaxe: 5 } };
  const snapshot = { dialogs: [shop] };
  const clicked = [];
  const controls = { 'auto-buy-axe': true, 'auto-buy-pickaxe': true, 'pickaxe-buy-amount': '10', 'axe-buy-amount': '10' };
  const deps = {
    enabled: { wood: true, stone: true, fruit: true },
    ui: { querySelector: id => ({ checked: !!controls[id.slice(1)], value: controls[id.slice(1)] }) },
    uiEl: id => ({ checked: !!controls[id], value: controls[id] }),
    errorDialogSnapshot: () => snapshot, fibers: () => [{ key: `.$${name}`, memoizedProps: { isSelected: true } }, { memoizedProps: { npc: 'blacksmith' } }],
    reactRoot: () => null,
    gameContext: () => ({ selectedItem: name, gameService: { getSnapshot: () => ({ context: { state: game }, matches: () => true }) } }),
    powerButton: (dialog, label) => dialog.availableLabels
      ? (dialog.availableLabels.includes(label) ? label : null) : label === 'Craft 10' ? null : label,
    compostClick: button => { if (!button) return false; clicked.push(button); return true; },
    powerCloseButton: () => 'close', log: () => {}, stop: () => assert.fail('Unexpected stop'),
    visible: el => !!el.visible, clickableElement: el => el.clickable,
    hitPoint: () => ({}), status: { textContent: '' },
  };
  const api = new Function(...Object.keys(deps), `let activeKind = null, saving = null;
    let pending, preparedTarget, itemSelection, power, henTask, compostTask, honeyTask, seedBuyTask, saltTask, saltNodeTask, cookingTask, flowerPlantTask, petWakePending, socialTask, giantFruitTask;
    ${runnerBody}
    ${body}
    workbenchClick = compostClick;
    return { close: workbenchCloseButton, selected: workbenchToolSelected,
      amount: toolBuyAmount, choice: toolBuyChoice, tick: tickAxeRestock, set: value => axeRestockTask = value,
      get: () => axeRestockTask, saved: () => saving, active: value => activeKind = value,
      cooldown: name => nextToolBuyCheck.set(name, Date.now() + 60000) };`)(...Object.values(deps));
  return { api, shop, game, snapshot, clicked, controls };
}
for (const name of ['Axe', 'Pickaxe']) test(`${name}: buys affordable offer once, verifies inventory and saves after close`, () => {
  const { api, shop, game, snapshot, clicked } = setup(name);
  api.set({ name, control: name === 'Axe' ? 'auto-buy-axe' : 'auto-buy-pickaxe', buying: true, stage: 'buy', shop, at: Date.now() });
  api.tick();
  assert.deepEqual(clicked, ['Craft 1']);
  assert.equal(api.get().stage, 'verifyBuy');
  api.tick();
  assert.deepEqual(clicked, ['Craft 1']);
  game.inventory[name] = 1;
  api.tick();
  assert.equal(api.get().stage, 'close');
  assert.equal(api.saved(), null);
  api.tick();
  assert.deepEqual(clicked, ['Craft 1', 'close']);
  snapshot.dialogs = [];
  api.tick();
  assert.equal(api.get(), null);
  assert.ok(api.saved());
});
test('tool choice honors inventory, toggles, current group and independent cooldowns', () => {
  const { api, game, controls } = setup();
  assert.equal(api.choice(game).name, 'Axe');
  api.cooldown('Axe');
  assert.equal(api.choice(game).name, 'Pickaxe');
  game.inventory.Pickaxe = 1;
  assert.equal(api.choice(game), undefined);
  game.inventory.Pickaxe = 0;
  controls['auto-buy-pickaxe'] = false;
  assert.equal(api.choice(game), undefined);
  controls['auto-buy-pickaxe'] = true;
  api.active('crop');
  assert.equal(api.choice(game), undefined);
});
test('turning purchase off closes without crafting', () => {
  const { api, shop, controls, clicked } = setup();
  controls['auto-buy-axe'] = false;
  api.set({ name: 'Axe', control: 'auto-buy-axe', buying: true, stage: 'buy', shop, at: Date.now() });
  api.tick();
  assert.deepEqual(clicked, ['close']);
});
test('sold-out tools close without spending gems or claiming a purchase', () => {
  const { api, shop, game, snapshot, clicked } = setup();
  shop.querySelectorAll = () => [{ textContent: 'Restock' }];
  game.stock.Axe = 0;
  api.set({ name: 'Axe', control: 'auto-buy-axe', buying: true, stage: 'buy', shop, at: Date.now() });
  api.tick();
  assert.equal(api.get().stage, 'close');
  assert.deepEqual(clicked, []);
  snapshot.dialogs = [];
  api.tick();
  assert.equal(api.saved(), null);
});
test('wrong selected tool cannot trigger a purchase', () => {
  const { api, shop, clicked } = setup('Pickaxe');
  api.set({ name: 'Axe', control: 'auto-buy-axe', buying: true, stage: 'buy', shop, at: Date.now() - 4000 });
  api.tick();
  assert.deepEqual(clicked, []);
  assert.equal(api.get().stage, 'close');
});
for (const name of ['Axe', 'Pickaxe']) test(`${name}: custom quantity buys in verified batches without overshooting`, () => {
  const { api, shop, game, clicked } = setup(name);
  api.set({ name, control: name === 'Axe' ? 'auto-buy-axe' : 'auto-buy-pickaxe', buying: true,
    target: 3, purchased: 0, stage: 'buy', shop, at: Date.now() });
  for (let count = 1; count <= 3; count++) {
    api.tick();
    assert.equal(api.get().stage, 'verifyBuy');
    api.tick();
    assert.equal(clicked.length, count);
    game.inventory[name] = count;
    api.tick();
  }
  assert.equal(api.get().stage, 'close');
  assert.equal(api.get().purchased, 3);
  assert.deepEqual(clicked, ['Craft 1', 'Craft 1', 'Craft 1']);
});
for (const name of ['Axe', 'Pickaxe']) test(`${name}: quantity defaults and bounds invalid input`, () => {
  const { api, controls } = setup();
  for (const [input, expected] of [['', 10], ['abc', 10], ['0', 10], ['-1', 10], ['3.8', 3], ['1500', 1000], ['25', 25], ['max', Infinity], [' MAX ', Infinity]]) {
    controls[name === 'Axe' ? 'axe-buy-amount' : 'pickaxe-buy-amount'] = input;
    assert.equal(api.amount(name), expected);
  }
});
test('partial purchase closes and saves when remaining tools become unavailable', () => {
  const { api, shop, game, snapshot } = setup('Pickaxe');
  api.set({ name: 'Pickaxe', control: 'auto-buy-pickaxe', buying: true,
    target: 5, purchased: 0, stage: 'buy', shop, at: Date.now() });
  api.tick();
  game.inventory.Pickaxe = 1;
  api.tick();
  shop.querySelectorAll = () => [];
  api.tick();
  assert.equal(api.get().stage, 'close');
  snapshot.dialogs = [];
  api.tick();
  assert.ok(api.saved());
});
test('sold-out Axe restocks once then resumes the requested purchase', () => {
  const { api, shop, game, snapshot, controls, clicked } = setup();
  controls['auto-axe-restock'] = true;
  game.inventory.Gem = 50;
  game.stock.Axe = 0;
  shop.querySelectorAll = () => [{ textContent: 'Restock' }];
  api.set({ name: 'Axe', control: 'auto-buy-axe', buying: true,
    target: 2, purchased: 0, stage: 'buy', shop, at: Date.now() });
  api.tick();
  assert.equal(api.get().stage, 'restock');
  api.tick();
  assert.deepEqual(clicked, ['Restock']);
  const confirmation = { textContent: 'Restock Workbench 10', querySelectorAll: () => [] };
  snapshot.dialogs.push(confirmation);
  api.tick();
  assert.equal(api.get().stage, 'verify');
  api.tick();
  assert.deepEqual(clicked, ['Restock', 'Restock 10']);
  game.stock.Axe = 200;
  api.tick();
  assert.equal(api.get().stage, 'verify');
  game.inventory.Gem = 40;
  api.tick();
  assert.equal(api.get().stage, 'resumeBuy');
  api.tick();
  assert.equal(clicked.at(-1), 'close');
  snapshot.dialogs = [shop];
  api.tick();
  shop.querySelectorAll = () => [{ textContent: 'Craft 1' }];
  for (let count = 1; count <= 2; count++) {
    api.tick();
    game.inventory.Axe = count;
    api.tick();
  }
  assert.equal(api.get().stage, 'close');
  assert.equal(api.get().purchased, 2);
  assert.equal(clicked.filter(label => label === 'Restock 10').length, 1);
});
test('restock is skipped without enough gems and cancelled when toggled off', () => {
  const { api, shop, game, controls, clicked } = setup();
  controls['auto-axe-restock'] = true;
  game.inventory.Gem = 9;
  game.stock.Axe = 0;
  shop.querySelectorAll = () => [];
  const task = { name: 'Axe', control: 'auto-buy-axe', buying: true, stage: 'buy', shop, at: Date.now() };
  api.set(task);
  api.tick();
  assert.equal(task.stage, 'close');
  assert.deepEqual(clicked, []);
  game.inventory.Gem = 50;
  controls['auto-axe-restock'] = false;
  task.stage = 'confirm';
  api.tick();
  assert.equal(task.stage, 'close');
  assert.deepEqual(clicked, ['close']);
});
test('finds panel close icon inside a fullscreen dialog without corner assumptions', () => {
  const { api } = setup();
  const button = {};
  const icon = { visible: true, tagName: 'IMG', clickable: button,
    getAttribute: name => name === 'src' ? '/assets/cross.png' : null };
  const dialog = { querySelectorAll: () => [icon], contains: el => el === button };
  assert.equal(api.close(dialog), button);
});
test('visible tool details override missing selected fiber and toolbar state', () => {
  const { api, shop } = setup();
  shop.querySelectorAll = () => [{ textContent: 'Axe', visible: true }];
  assert.equal(api.selected(shop, [], 'Axe'), true);
  assert.equal(api.selected(shop, [], 'Pickaxe'), false);
  api.set({ name: 'Axe', control: 'auto-buy-axe', buying: true, stage: 'select', at: Date.now() });
  api.tick();
  assert.equal(api.get().stage, 'buy');
});
test('missing zero stock entry still reaches Restock when the game offers it', () => {
  const { api, shop, game, controls, clicked } = setup();
  delete game.stock.Axe;
  game.inventory.Gem = 20;
  controls['auto-axe-restock'] = true;
  shop.querySelectorAll = () => [{ textContent: 'Restock' }];
  api.set({ name: 'Axe', control: 'auto-buy-axe', buying: true, target: 10,
    stage: 'buy', shop, at: Date.now() });
  api.tick();
  assert.equal(api.get().stage, 'restock');
  api.tick();
  assert.deepEqual(clicked, ['Restock']);
});
test('Workbench dispatches pointer and mouse down/up before click and respects blockers', () => {
  const clickHelpers = source.slice(source.indexOf('  function dispatchClickEvents('), source.indexOf('  const continuedDisasters ='));
  const clickSource = source.slice(source.indexOf('  function workbenchClick('), source.indexOf('  function canRestockAxes('));
  const events = [];
  let blocked = false, obstructed = false;
  const hit = { isConnected: true, dispatchEvent: event => events.push(event.type) };
  class Event { constructor(type, options) { this.type = type; Object.assign(this, options); } }
  const click = new Function('running', 'errorDialogSnapshot', 'hitPoint', 'document', 'window', 'PointerEvent', 'MouseEvent',
    `let _snapTick = 0; ${clickHelpers} ${clickSource}; return workbenchClick;`)(true, () => ({ blocked }), () => ({ hit, x: 1, y: 2 }),
      { elementFromPoint: () => obstructed ? {} : hit }, {}, Event, Event);
  assert.equal(click(hit), true);
  assert.deepEqual(events, ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']);
  events.length = 0;
  blocked = true;
  assert.equal(click(hit), false);
  blocked = false; obstructed = true;
  assert.equal(click(hit), false);
  assert.deepEqual(events, []);
});
for (const title of ['Workbench Restock', 'Restock Workbench']) {
  test(`${title}: selects the 10-gem card once before final confirmation`, () => {
    const { api, shop, game, snapshot, controls, clicked } = setup();
    controls['auto-axe-restock'] = true;
    game.stock.Axe = 0; game.inventory.Gem = 50;
    // React textContent joins adjacent labels without spaces, as on the real card.
    const card = { textContent: `${title}Tools10` };
    const full = { textContent: 'Full RestockSeedsToolsDigging20' };
    const dialog = {
      textContent: `Blacksmith ran out of stock. ${card.textContent}${full.textContent}`,
      availableLabels: [],
      querySelectorAll: () => [
        { textContent: title, clickable: card },
        { textContent: 'Full Restock', clickable: full },
      ],
      contains: el => el === card || el === full,
    };
    snapshot.dialogs = [shop, dialog];
    api.set({ name: 'Axe', control: 'auto-buy-axe', buying: true,
      stage: 'confirm', shop, at: Date.now() });
    api.tick();
    assert.deepEqual(clicked, [card]);
    assert.equal(api.get().optionSent, true);
    api.tick();
    assert.deepEqual(clicked, [card]);
    dialog.availableLabels = ['Cancel', 'Restock 10'];
    api.tick();
    assert.equal(api.get().stage, 'verify');
    assert.deepEqual(clicked, [card, 'Restock 10']);
    api.tick();
    assert.equal(clicked.length, 2);
  });
}
test('does not select a Workbench card with a different gem price', () => {
  const { api, shop, game, snapshot, controls, clicked } = setup();
  controls['auto-axe-restock'] = true;
  game.stock.Axe = 0; game.inventory.Gem = 50;
  const card = { textContent: 'Workbench RestockTools20' };
  snapshot.dialogs = [{ textContent: 'Blacksmith Workbench Restock', availableLabels: [],
    querySelectorAll: () => [{ textContent: 'Workbench Restock', clickable: card }],
    contains: el => el === card }];
  api.set({ name: 'Axe', control: 'auto-buy-axe', buying: true,
    stage: 'confirm', shop, at: Date.now() });
  api.tick();
  assert.deepEqual(clicked, []);
});
for (const amount of [350, 230]) test(`crafts ${amount} with the bulk button and confirms only once`, () => {
  const { api, shop, game, snapshot, clicked } = setup();
  shop.querySelectorAll = () => ['Craft 1', 'Craft 10', `Craft ${amount}`].map(textContent => ({ textContent }));
  shop.availableLabels = ['Craft 1', 'Craft 10', `Craft ${amount}`];
  api.set({ name: 'Axe', control: 'auto-buy-axe', buying: true, target: 350,
    purchased: 350 - amount, stage: 'buy', shop, at: Date.now() });
  api.tick();
  assert.deepEqual(clicked, [`Craft ${amount}`]);
  api.tick();
  assert.equal(clicked.length, 1);
  const confirmation = { textContent: `Are you sure you want to craft ${amount} Axes?`, availableLabels: [`Craft ${amount}`] };
  snapshot.dialogs.push(confirmation);
  api.tick(); api.tick();
  assert.deepEqual(clicked, [`Craft ${amount}`, `Craft ${amount}`]);
  game.inventory.Axe = amount;
  snapshot.dialogs = [shop];
  api.tick();
  assert.equal(api.get().stage, 'close');
  assert.equal(api.get().purchased, 350);
});
test('bulk offer cannot exceed configured quantity', () => {
  const { api, shop, clicked } = setup();
  shop.availableLabels = ['Craft 1', 'Craft 10', 'Craft 60'];
  api.set({ name: 'Axe', control: 'auto-buy-axe', buying: true, target: 25,
    purchased: 0, stage: 'buy', shop, at: Date.now() });
  api.tick();
  assert.deepEqual(clicked, ['Craft 10']);
});
test('does not confirm another tool or continue a bulk purchase after opt-out', () => {
  const { api, shop, snapshot, controls, clicked } = setup();
  api.set({ name: 'Axe', control: 'auto-buy-axe', buying: true, target: 350,
    before: 0, amount: 350, craftLabel: 'Craft 350', stage: 'verifyBuy', shop, at: Date.now() });
  const confirmation = { textContent: 'Craft 350 Pickaxes?', availableLabels: ['Craft 350'] };
  snapshot.dialogs.push(confirmation);
  api.tick();
  assert.deepEqual(clicked, []);
  confirmation.textContent = 'Craft 350 Axe?';
  controls['auto-buy-axe'] = false;
  api.tick();
  assert.deepEqual(clicked, []);
  assert.equal(api.get().stage, 'close');
});
for (const [target, expected] of [[230, 'Craft 10'], [500, 'Craft 10'], [350, 'Craft 230'], [Infinity, 'Craft 230']]) {
  test(`quantity ${target}: chooses ${expected}`, () => {
    const { api, shop, clicked } = setup();
    shop.availableLabels = ['Craft 1', 'Craft 10', 'Craft 230'];
    shop.querySelectorAll = () => shop.availableLabels.map(textContent => ({ textContent }));
    api.set({ name: 'Axe', control: 'auto-buy-axe', buying: true, target,
      purchased: 0, stage: 'buy', shop, at: Date.now() });
    api.tick();
    assert.deepEqual(clicked, [expected]);
  });
}
test('prefers free Daily Shipment before 10-gem Workbench Restock, even with 0 Gems, then falls back to 10-gem once used today', () => {
  const { api, shop, game, snapshot, controls, clicked } = setup();
  controls['auto-daily-shipment'] = true;
  controls['auto-axe-restock'] = true;
  game.inventory.Gem = 0;
  game.stock.Axe = 0;
  game.shipments = { restockedAt: 0 };
  shop.querySelectorAll = () => [{ textContent: 'Restock' }];
  api.set({ name: 'Axe', control: 'auto-buy-axe', buying: true, target: 1, purchased: 0, stage: 'buy', shop, at: Date.now() });
  api.tick();
  assert.equal(api.get().stage, 'restock');
  api.tick();
  assert.deepEqual(clicked, ['Restock']);
  const freeCard = { textContent: 'Daily ShipmentFreeBasic SeedsMedium SeedsTools' };
  const gemCard = { textContent: 'Workbench RestockTools10' };
  const dialog = {
    textContent: `Blacksmith ran out of stock. ${freeCard.textContent}${gemCard.textContent}`,
    availableLabels: [],
    querySelectorAll: () => [
      { textContent: 'Daily Shipment', clickable: freeCard },
      { textContent: 'Workbench Restock', clickable: gemCard },
    ],
    contains: el => el === freeCard || el === gemCard,
  };
  snapshot.dialogs = [shop, dialog];
  api.tick();
  assert.deepEqual(clicked, ['Restock', freeCard]);
  dialog.availableLabels = ['Close', 'Restock'];
  api.tick();
  assert.equal(api.get().stage, 'verify');
  assert.deepEqual(clicked, ['Restock', freeCard, 'Restock']);
  game.stock.Axe = 50;
  game.shipments.restockedAt = Date.now();
  api.tick();
  assert.equal(api.get().stage, 'resumeBuy');
  assert.equal(game.inventory.Gem, 0);

  // Now simulate running out again on the same UTC day: must fall back to 10-gem Workbench Restock.
  clicked.length = 0;
  game.inventory.Gem = 50;
  game.stock.Axe = 0;
  dialog.availableLabels = [];
  snapshot.dialogs = [shop, dialog];
  api.set({ name: 'Axe', control: 'auto-buy-axe', buying: true, target: 1, purchased: 0, stage: 'confirm', shop, at: Date.now() });
  api.tick();
  assert.deepEqual(clicked, [gemCard]);
  dialog.availableLabels = ['Cancel', 'Restock 10'];
  api.tick();
  assert.equal(api.get().stage, 'verify');
  assert.deepEqual(clicked, [gemCard, 'Restock 10']);
});

test('upgraded trees/rocks raise Axe and Pickaxe buy/restock thresholds; Foreman Beaver skips Axe buying', () => {
  const { api, shop, game, controls, clicked } = setup('Axe');
  game.trees = { t1: { x: 1, y: 1, multiplier: 4 } };
  game.stones = { s1: { x: 2, y: 2, multiplier: 3 } };
  game.inventory = { Axe: 2, Pickaxe: 1, Gem: 20 };
  game.stock = { Axe: 0, Pickaxe: 0 };
  controls['auto-axe-restock'] = true;

  // Axe = 2 < 4 (upgraded tree multiplier) -> triggers Axe buy
  assert.equal(api.choice(game)?.name, 'Axe');

  // Restock stage must NOT close prematurely when Axe = 2 < 4
  shop.availableLabels = ['Restock'];
  api.set({ name: 'Axe', control: 'auto-axe-restock', buying: false, stage: 'restock', shop, at: Date.now() });
  api.tick();
  assert.equal(api.get().stage, 'confirm');
  assert.deepEqual(clicked, ['Restock']);

  // Pickaxe = 1 < 3 (upgraded stone multiplier) -> triggers Pickaxe buy when Axe is satisfied
  game.inventory.Axe = 4;
  assert.equal(api.choice(game)?.name, 'Pickaxe');

  // Foreman Beaver placed -> Axe required = 0, never buys Axe even with 0 Axes
  game.inventory.Axe = 0;
  game.inventory.Pickaxe = 3;
  game.collectibles = { 'Foreman Beaver': [{ coordinates: { x: 0, y: 0 } }] };
  assert.equal(api.choice(game), undefined);

  // Foreman Beaver placed in home.collectibles or interior.level_one.collectibles -> Axe req = 0
  game.collectibles = {};
  game.home = { collectibles: { 'Foreman Beaver': [{ coordinates: { x: 1, y: 1 }, readyAt: 0 }] } };
  assert.equal(api.choice(game), undefined);
  // Unfinished (readyAt > now) or used -> NOT active, Axe still required
  game.home.collectibles['Foreman Beaver'][0].readyAt = Date.now() + 60000;
  assert.equal(api.choice(game)?.name, 'Axe');
  game.home.collectibles['Foreman Beaver'][0].readyAt = 0;
  game.home.collectibles['Foreman Beaver'][0].used = true;
  assert.equal(api.choice(game)?.name, 'Axe');
});

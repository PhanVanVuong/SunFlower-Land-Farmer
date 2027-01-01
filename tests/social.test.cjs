const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
const body = source.slice(source.indexOf('  let socialTask ='), source.indexOf('  function tick()'));
function setup() {
  const controls = {
    'social-help': { checked: true }, 'social-cheer': { checked: true },
    'social-farms': { value: '2, 3' }, 'social-limit': { value: '5' },
    'social-status': {}, 'social-again': { addEventListener(_, fn) { this.click = fn; } },
  };
  const own = { inventory: { Cheer: 3 }, collectibles: {}, socialFarming: {} };
  const farm = () => ({ collectibles: {}, socialFarming: { clutter: { locations: { a: { type: 'Weed' } } } } });
  const c = { farmId: 1, state: own, actions: [] };
  let mode = 'playing';
  const events = [], errors = [], logs = [], storage = new Map();
  const deps = {
    ui: { querySelector: id => controls[id.slice(1)] }, uiEl: id => controls[id],
    gameContext: () => ({ gameService: {
      getSnapshot: () => ({ context: c, matches: value => mode === value }),
      send: event => events.push(event),
    } }),
    fibers: () => [], reactRoot: () => null,
    location: { href: 'https://sunflower-land.com/play/#/', hash: '#/' },
    navigator: { onLine: true }, document: { querySelector: () => null }, CAPTCHA_SELECTOR: 'captcha',
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    status: {}, danger: () => null, stop: message => errors.push(message),
    log: (msg, level) => logs.push({ msg, level }),
  };
  const api = new Function(...Object.keys(deps), `
    let pending, preparedTarget, itemSelection, saving, power, woodRow, saltTask, axeRestockTask,
      seedBuyTask, henTask, compostTask, honeyTask, initialURL;
    ${body}
    return { tick: tickSocial, ids: socialFarmIDs, actions: socialHelpActions, limit: socialHelpLimit,
      cheered: socialCheered, get: () => socialTask, busy: v => pending = v };
  `)(...Object.values(deps));
  return { api, c, controls, own, events, errors, logs, storage, deps,
    mode: value => mode = value,
    visit(id = 2) { mode = 'visiting'; Object.assign(c, { farmId: id, visitorId: 1, visitorState: own,
      state: farm(), totalHelpedToday: 0, hasHelpedPlayerToday: false }); },
    home() { mode = 'playing'; Object.assign(c, { farmId: 1, visitorId: undefined, visitorState: undefined, state: own }); },
  };
}
test('IDs are deduplicated and invalid IDs rejected', () => {
  const { api } = setup();
  assert.deepEqual(api.ids('2, 3; 2\n004'), [2, 3, 4]);
  for (const bad of ['2,abc', '-1', '0', '1.5', '9007199254740993']) assert.throws(() => api.ids(bad));
});
test('help includes interior projects and pets, excludes stored or completed items and missing pet house', () => {
  const { api } = setup();
  const placed = [{ coordinates: { x: 0, y: 0 } }];
  const game = { collectibles: {}, interior: { ground: { collectibles: { 'Big Apple': placed, Dog: placed } } },
    petHouse: { pets: { Cat: placed } }, pets: { common: { Dog: {}, Cat: {} }, nfts: { 7: { location: 'farm' }, 8: { location: 'petHouse' } } },
    socialFarming: { villageProjects: { 'Big Apple': { cheers: 2 }, 'Big Orange': { cheers: 0 } } } };
  assert.deepEqual(api.actions(game), [{ type: 'project.helped', project: 'Big Apple' },
    { type: 'pet.visitingPets', pet: 'Dog' }, { type: 'pet.visitingPets', pet: 7 }]);
  game.socialFarming.villageProjects['Big Apple'].helpedAt = 1;
  game.pets.common.Dog.visitedAt = 1;
  assert.equal(api.actions(game).length, 1);
});
test('help limit counts only completed built monuments and current-day purchased increases', () => {
  const { api, own } = setup();
  const today = Date.now();
  own.collectibles["Farmer's Monument"] = [{ coordinates: {}, readyAt: today - 1 }];
  own.collectibles['Teamwork Monument'] = [{ coordinates: {}, readyAt: today + 100000 }];
  own.socialFarming = { villageProjects: { "Farmer's Monument": { cheers: 100 }, 'Teamwork Monument': { cheers: 100 } },
    helpIncrease: { boughtAt: [today, 0] } };
  assert.equal(api.limit(own), 7);
});
test('saves before visiting and never sends a pending visit twice', () => {
  const s = setup(); s.c.actions = [{}];
  s.api.tick(); s.api.tick();
  assert.deepEqual(s.events, [{ type: 'SAVE' }]);
  s.c.actions = []; s.api.tick(); s.api.tick(); s.api.tick();
  assert.deepEqual(s.events, [{ type: 'SAVE' }, { type: 'VISIT', landId: 2 }]);
});
test('complete help and Cheers cycle confirms server effects and returns home before next farm', () => {
  const s = setup();
  s.api.tick(); s.api.tick(); s.visit(); s.api.tick(); s.api.tick(); s.api.tick();
  assert.equal(s.events.filter(e => e.type === 'garbage.collected').length, 1);
  delete s.c.state.socialFarming.clutter.locations.a;
  s.api.tick(); s.api.tick(); s.api.tick();
  assert.equal(s.events.filter(e => e.type === 'farm.helped').length, 1);
  s.c.hasHelpedPlayerToday = true; s.mode('helpingFarmSuccess'); s.api.tick();
  assert.equal(s.events.at(-1).type, 'CONTINUE');
  s.mode('visiting'); s.api.tick(); s.api.tick(); s.api.tick();
  assert.equal(s.events.filter(e => e.type === 'farm.cheered').length, 1);
  s.own.socialFarming.cheersGiven = { date: new Date().toISOString().slice(0, 10), farms: [2] };
  s.mode('cheeringFarmVisitingSuccess'); s.api.tick(); s.mode('visiting'); s.api.tick(); s.api.tick();
  assert.equal(s.events.at(-1).type, 'END_VISIT');
  s.api.tick(); assert.equal(s.events.filter(e => e.type === 'END_VISIT').length, 1);
  s.home(); s.api.tick(); s.api.tick();
  assert.deepEqual(s.events.at(-1), { type: 'VISIT', landId: 3 });
  assert.equal(s.api.get().helped, 1); assert.equal(s.api.get().cheered, 1);
  assert.deepEqual(s.errors, []);
});
for (const reason of ['already helped', 'limit reached', 'disabled']) test(`skip help: ${reason}`, () => {
  const s = setup(); s.api.tick(); s.api.tick(); s.visit();
  if (reason === 'already helped') s.c.hasHelpedPlayerToday = true;
  if (reason === 'limit reached') s.c.totalHelpedToday = 5;
  if (reason === 'disabled') s.controls['social-help'].checked = false;
  s.own.inventory.Cheer = 0;
  for (let i = 0; i < 5; i++) s.api.tick();
  assert.deepEqual(s.events.map(e => e.type), ['VISIT', 'END_VISIT']);
});
test('already cheered today is skipped and old date is not', () => {
  const s = setup();
  s.own.socialFarming.cheersGiven = { date: new Date().toISOString().slice(0, 10), farms: [2] };
  assert.equal(s.api.cheered(s.own, 2), true);
  s.own.socialFarming.cheersGiven.date = '2000-01-01';
  assert.equal(s.api.cheered(s.own, 2), false);
});
test('wrong farm, CAPTCHA, external navigation and timeout cannot send effects', () => {
  for (const reason of ['wrong farm', 'captcha', 'navigation', 'timeout']) {
    const s = setup(); s.api.tick(); s.api.tick(); s.visit(reason === 'wrong farm' ? 99 : 2);
    if (reason === 'captcha') s.deps.document.querySelector = () => ({});
    if (reason === 'navigation') s.deps.location.href += 'other';
    if (reason === 'timeout') { s.api.get().stage = 'help'; s.api.get().at = 0; }
    if (reason === 'wrong farm') { s.api.tick(); assert.equal(s.errors.length, 0); }
    else { s.api.tick(); assert.equal(s.errors.length, 1); }
    assert.equal(s.events.length, 1);
  }
});
test('busy farm work postpones social and manual visiting blocks normal farming', () => {
  const s = setup(); s.api.busy({}); assert.equal(s.api.tick(), false); assert.equal(s.events.length, 0);
  s.api.busy(null); s.visit(); assert.equal(s.api.tick(), true); assert.equal(s.errors.length, 1);
});
test('finished batch does not restart until explicitly requested', () => {
  const s = setup(); s.controls['social-farms'].value = '2'; s.controls['social-help'].checked = false;
  s.own.inventory.Cheer = 0;
  s.api.tick(); s.api.tick(); s.visit(); for (let i = 0; i < 4; i++) s.api.tick();
  s.home(); s.api.tick(); s.api.tick(); assert.equal(s.api.get(), null);
  assert.equal(s.api.tick(), false);
  s.controls['social-again'].click(); s.api.tick(); assert.ok(s.api.get());
});

test('persisted daily help skips visits even after rerun; previous day does not block', () => {
  for (const currentDay of [true, false]) {
    const s = setup();
    s.controls['social-farms'].value = '2';
    s.controls['social-cheer'].checked = false;
    const day = currentDay ? new Date().toISOString().slice(0, 10) : '2000-01-01';
    s.storage.set(`sfl-social-daily:1:${day}:2:help`, 'done');
    for (let i = 0; i < 5; i++) s.api.tick();
    assert.equal(s.events.some(e => e.type === 'VISIT'), !currentDay);
    if (currentDay) {
      s.controls['social-again'].click();
      for (let i = 0; i < 5; i++) s.api.tick();
      assert.equal(s.events.length, 0);
    }
  }
});

test('per-farm flags (:h, :c, :-) run only selected actions per ID and skip muted rows', () => {
  const s = setup();
  s.controls['social-farms'].value = '2:h\n3:c\n4:-';
  // Farm 2 (:h) -> Help only, must NOT send farm.cheered
  s.api.tick(); s.api.tick();
  assert.deepEqual(s.events.at(-1), { type: 'VISIT', landId: 2 });
  s.visit(2); s.api.tick(); s.api.tick(); s.api.tick();
  assert.equal(s.events.filter(e => e.type === 'garbage.collected').length, 1);
  delete s.c.state.socialFarming.clutter.locations.a;
  s.api.tick(); s.api.tick(); s.api.tick();
  assert.equal(s.events.filter(e => e.type === 'farm.helped').length, 1);
  s.c.hasHelpedPlayerToday = true; s.mode('helpingFarmSuccess'); s.api.tick();
  s.mode('visiting'); s.api.tick(); s.api.tick(); s.api.tick();
  assert.equal(s.events.filter(e => e.type === 'farm.cheered').length, 0);
  assert.equal(s.events.at(-1).type, 'END_VISIT');

  // Farm 3 (:c) -> Cheer only, must NOT send garbage.collected or farm.helped; Farm 4 (:-) skipped
  s.home(); s.api.tick(); s.api.tick();
  assert.deepEqual(s.events.at(-1), { type: 'VISIT', landId: 3 });
  s.visit(3); s.api.tick(); s.api.tick(); s.api.tick();
  assert.equal(s.events.filter(e => e.type === 'garbage.collected').length, 1);
  assert.equal(s.events.filter(e => e.type === 'farm.helped').length, 1);
  assert.equal(s.events.filter(e => e.type === 'farm.cheered').length, 1);
  s.own.socialFarming.cheersGiven = { date: new Date().toISOString().slice(0, 10), farms: [3] };
  s.mode('cheeringFarmVisitingSuccess'); s.api.tick();
  s.mode('visiting'); s.api.tick(); s.api.tick();
  assert.equal(s.events.at(-1).type, 'END_VISIT');
  s.home(); s.api.tick(); s.api.tick();
  assert.equal(s.api.get(), null);
  assert.equal(s.events.some(e => e.type === 'VISIT' && e.landId === 4), false);
});

test('010-US2: tickGiantFruit skips unfinished or used giant fruits and triggers only for built ones', () => {
  const gfStart = source.indexOf('  const GIANT_FRUITS =');
  const gfEnd = source.indexOf('  function tickSocial(', gfStart);
  const gfBody = source.slice(gfStart, gfEnd);
  let opened = 0;
  const runGiant = collectibles => {
    opened = 0;
    const game = {
      collectibles,
      socialFarming: { villageProjects: { 'Big Orange': { cheers: 25 } } },
    };
    const deps = {
      SOCIAL_PROJECT_CHEERS: { 'Big Orange': 25, 'Big Apple': 50, 'Big Banana': 200 },
      uiEl: () => ({ checked: true }),
      errorDialogSnapshot: () => ({ blocked: false, dialogs: [] }),
      fibers: () => [],
      reactRoot: () => null,
      gameContext: () => ({ gameService: { getSnapshot: () => ({ context: { state: game }, matches: () => true }) } }),
      openPhaserModal: () => { opened++; return true; },
      workbenchClick: () => true,
      workbenchCloseButton: () => null,
      powerButton: () => null,
      visible: () => true,
      log: () => {},
    };
    const fn = new Function(...Object.keys(deps), `
      let activeKind = null, pending = null, preparedTarget = null, itemSelection = null,
        saving = null, power = null, henTask = null, compostTask = null, honeyTask = null,
        seedBuyTask = null, axeRestockTask = null, saltTask = null, cookingTask = null,
        flowerPlantTask = null, socialTask = null;
      ${gfBody}
      return tickGiantFruit;
    `)(...Object.values(deps));
    return fn(game);
  };
  assert.equal(runGiant({ 'Big Orange': [{ coordinates: { x: 0, y: 0 }, readyAt: Date.now() + 60000 }] }), false);
  assert.equal(runGiant({ 'Big Orange': [{ coordinates: { x: 0, y: 0 }, readyAt: 0, used: true }] }), false);
  assert.equal(runGiant({ 'Big Orange': [{ coordinates: { x: 0, y: 0 }, readyAt: 0 }] }), true);
  assert.equal(opened, 1);
});

test('016-US1: landToVisitNotFound (HTTP 500) sends END_VISIT, returns home without stopping, and advances to next farm', () => {
  const s = setup();
  s.api.tick(); // save -> next
  s.api.tick(); // next -> loaded + VISIT 2
  assert.deepEqual(s.events.at(-1), { type: 'VISIT', landId: 2 });

  // Server returns 500 -> XState enters landToVisitNotFound with visitorId set and URL hash #/visit/2
  s.mode('landToVisitNotFound');
  s.deps.location.hash = '#/visit/2';
  s.deps.location.href = 'https://sunflower-land.com/play/#/visit/2';
  Object.assign(s.c, { farmId: 1, visitorId: 1, visitorState: s.own, state: {} });

  s.api.tick();
  assert.deepEqual(s.errors, [], 'Must NOT stop bot on landToVisitNotFound');
  assert.equal(s.deps.location.hash, '#/');
  assert.deepEqual(s.events.at(-1), { type: 'END_VISIT' });
  assert.equal(s.api.get().stage, 'home');
  assert.ok(s.logs.some(l => /lỗi tải farm 2/.test(l.msg)));

  // Game processes END_VISIT -> returns to playing on home farm -> advances to farm 3
  s.deps.location.href = 'https://sunflower-land.com/play/#/';
  s.home();
  s.api.tick(); // home -> index++ -> next
  s.api.tick(); // next -> VISIT 3
  assert.deepEqual(s.events.at(-1), { type: 'VISIT', landId: 3 });

  // Farm 2 was NOT marked done today so transient 500 can still be retried later
  const day = new Date().toISOString().slice(0, 10);
  assert.equal(s.storage.get(`sfl-social-daily:1:${day}:2:help`), undefined);
});

test('016-US2: helpingFarmFailed and cheeringFarmVisitingFailed send CONTINUE then END_VISIT and advance to next farm', () => {
  // 1) helpingFarmFailed
  const s1 = setup();
  s1.api.tick(); s1.api.tick();
  s1.visit(2);
  delete s1.c.state.socialFarming.clutter.locations.a;
  s1.api.tick(); // loaded -> help
  s1.api.tick(); // help -> helpConfirm + farm.helped
  assert.equal(s1.events.at(-1).type, 'farm.helped');

  s1.mode('helpingFarmFailed');
  s1.api.tick();
  assert.deepEqual(s1.errors, [], 'Must NOT stop bot on helpingFarmFailed');
  assert.deepEqual(s1.events.at(-1), { type: 'CONTINUE' });
  assert.equal(s1.api.get().stage, 'return');

  s1.mode('visiting');
  s1.api.tick();
  assert.deepEqual(s1.events.at(-1), { type: 'END_VISIT' });
  assert.equal(s1.api.get().stage, 'home');

  s1.home();
  s1.api.tick(); s1.api.tick();
  assert.deepEqual(s1.events.at(-1), { type: 'VISIT', landId: 3 });

  // 2) cheeringFarmVisitingFailed
  const s2 = setup();
  s2.controls['social-help'].checked = false;
  s2.api.tick(); s2.api.tick();
  s2.visit(2);
  s2.api.tick(); // loaded -> help
  s2.api.tick(); // help -> cheer
  s2.api.tick(); // cheer -> cheerConfirm + farm.cheered
  assert.equal(s2.events.at(-1).type, 'farm.cheered');

  s2.mode('cheeringFarmVisitingFailed');
  s2.api.tick();
  assert.deepEqual(s2.errors, [], 'Must NOT stop bot on cheeringFarmVisitingFailed');
  assert.deepEqual(s2.events.at(-1), { type: 'CONTINUE' });
  assert.equal(s2.api.get().stage, 'return');

  s2.mode('visiting');
  s2.api.tick();
  assert.deepEqual(s2.events.at(-1), { type: 'END_VISIT' });
  assert.equal(s2.api.get().stage, 'home');
});

test('016-US3: mid-batch abort clears localStorage task.key so rerun is not blocked', () => {
  const s = setup();
  s.api.tick();
  const key = s.api.get().key;
  assert.equal(s.storage.get(key), 'started');

  s.deps.navigator.onLine = false;
  s.api.tick();
  assert.equal(s.errors.length, 1);
  assert.equal(s.storage.get(key), undefined, 'Batch lock key must be cleared on mid-batch abort');
});

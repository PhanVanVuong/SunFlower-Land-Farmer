const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
const body = source.slice(source.indexOf('  const dialogCloseAttempts'), source.indexOf('  let _cachedRoot ='));
function setup({ captcha = false, enabled = true, map = false, power = null, daily = false } = {}) {
  const events = [];
  const hit = { isConnected: true, closest: () => null, dispatchEvent: e => events.push(e.type) };
  const panel = { contains: () => false, querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 100, right: 400, top: 100, bottom: 400, width: 300, height: 300 }) };
  const closeIcon = { getAttribute: name => name === 'alt' ? 'close' : null };
  const claim = { textContent: 'Claim', getAttribute: () => null };
  let rewardStage = 'Claim';
  if (daily) { panel.contains = el => el === closeIcon; panel.querySelectorAll = () => [claim, closeIcon]; }
  let dialog = { textContent: daily ? 'Daily Reward Claim' : 'Notice', querySelector: () => panel, contains: () => !map };
  const deps = { running: true, autoStartPending: false, power, ui: { querySelector: () => ({ checked: enabled }) }, uiEl: () => ({ checked: enabled }),
    status: {}, continuedDisasters: new WeakMap(), errorDialogSnapshot: () => ({ blocked: captcha, dialogs: [dialog] }),
    simClick: (pt, dlg, guard) => { if (guard && !guard()) return false; for (const t of ['mousedown', 'mouseup', 'click']) pt.hit.dispatchEvent({ type: t }); return true; },
    simPointerClick: (pt, dlg, guard) => { if (guard && !guard()) return false; for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) pt.hit.dispatchEvent({ type: t }); return true; },
    document: { querySelectorAll: selector => selector.startsWith('iframe') ? (captcha ? [{}] : []) : [dialog], elementFromPoint: () => hit },
    visible: () => true, powerButton: (_, text) => daily && text === rewardStage ? claim : null, powerCloseButton: () => null,
    clickableElement: el => el, hitPoint: () => ({ hit, x: 10, y: 10 }), innerWidth: 1366, innerHeight: 768, window: {}, log: () => {},
    PointerEvent: class { constructor(type) { this.type = type; } }, MouseEvent: class { constructor(type) { this.type = type; } } };
  const close = new Function(...Object.keys(deps), `${body}; return tryCloseDialog;`)(...Object.values(deps));
  return { close, events, continueReward: () => { rewardStage = 'Continue'; },
    discoverReward: (replace = false) => {
      if (replace) dialog = { ...dialog };
      dialog.textContent = 'Reward Discovered10 x Rod6 x EarthwormClaim';
      rewardStage = 'Claim';
    } };
}
function setupTapFlow({ text = 'Daily Reward 20x Rod Tap to collect', labelText = 'Tap to collect', labelHit = true, now = 10000 } = {}) {
  let clock = now;
  const events = [], logs = [];
  const hit = { isConnected: true, closest: () => null, dispatchEvent: e => events.push(e.type) };
  const label = { textContent: labelText, children: [], parentElement: null };
  const panel = {
    contains: el => el === label,
    querySelectorAll: () => [label],
    getBoundingClientRect: () => ({ left: 100, right: 400, top: 100, bottom: 400, width: 300, height: 300 }),
  };
  label.parentElement = panel;
  const dialog = {
    textContent: text,
    querySelector: () => panel,
    querySelectorAll: () => [label],
    contains: el => el === panel || el === label,
  };
  const status = {};
  const deps = {
    running: true, autoStartPending: false, power: null,
    ui: { querySelector: () => ({ checked: true }) }, uiEl: () => ({ checked: true }),
    status, continuedDisasters: new WeakMap(),
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [dialog] }),
    simClick: (pt, dlg, guard) => { if (guard && !guard()) return false; for (const t of ['mousedown', 'mouseup', 'click']) pt.hit.dispatchEvent({ type: t }); return true; },
    simPointerClick: (pt, dlg, guard) => { if (guard && !guard()) return false; for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) pt.hit.dispatchEvent({ type: t }); return true; },
    document: { querySelectorAll: () => [dialog], elementFromPoint: () => hit },
    visible: () => true, powerButton: () => null, powerCloseButton: () => null,
    clickableElement: el => el,
    hitPoint: el => (!labelHit && el === label) ? null : ({ hit, x: 200, y: 200 }),
    innerWidth: 1366, innerHeight: 768, window: {},
    Date: { now: () => clock },
    log: msg => logs.push(msg),
    PointerEvent: class { constructor(type) { this.type = type; } },
    MouseEvent: class { constructor(type) { this.type = type; } },
  };
  const close = new Function(...Object.keys(deps), `${body}; return tryCloseDialog;`)(...Object.values(deps));
  return { close, events, logs, status, advance: ms => { clock += ms; } };
}
test('clicks outside the panel only once for each dialog', () => {
  const s = setup();
  assert.equal(s.close(), true);
  assert.deepEqual(s.events, ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']);
  assert.equal(s.close(), false);
});
test('never clicks the map, CAPTCHA, active power dialog or when disabled', () => {
  for (const options of [{ map: true }, { captcha: true }, { power: {} }, { enabled: false }]) {
    const s = setup(options);
    assert.equal(s.close(), false);
    assert.equal(s.events.length, 0);
  }
});
test('Daily Reward claims once, waits, then continues once without closing by X', () => {
  const s = setup({ daily: true });
  assert.equal(s.close(), true);
  assert.deepEqual(s.events, ['mousedown', 'mouseup', 'click']);
  assert.equal(s.close(), true);
  assert.equal(s.events.length, 3);
  s.continueReward();
  assert.equal(s.close(), true);
  assert.equal(s.events.length, 6);
  s.close();
  assert.equal(s.events.length, 6);
});

test('claims again after Reward Discovered, for both reused and replaced dialog elements', () => {
  for (const replace of [false, true]) {
    const s = setup({ daily: true });
    s.close();
    s.close();
    assert.equal(s.events.length, 3);
    s.discoverReward(replace);
    assert.equal(s.close(), true);
    assert.equal(s.events.length, 6);
    s.close();
    assert.equal(s.events.length, 6);
    s.continueReward();
    s.close();
    assert.equal(s.events.length, 9);
  }
});

test('Daily Reward with Tap to open yields to tryOpenRewardBox instead of stalling', () => {
  const s = setupTapFlow({ text: 'Daily Reward Tap to open', labelText: 'Tap to open' });
  assert.equal(s.close(true), false);
  assert.equal(s.events.length, 0);
});

test('Daily Reward with Tap to collect clicks overlay fallback, waits 5s, and stops after 3 attempts', () => {
  const s = setupTapFlow({ text: 'Daily Reward 20x Rod Tap to collect', labelText: 'Tap to collect', labelHit: false });
  assert.equal(s.close(true), true);
  assert.deepEqual(s.events, ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']);
  // Within 5s cooldown: does not click again
  assert.equal(s.close(true), true);
  assert.equal(s.events.length, 5);
  // Attempt 2 and 3 after 5s each
  s.advance(5000);
  assert.equal(s.close(true), true);
  assert.equal(s.events.length, 10);
  s.advance(5000);
  assert.equal(s.close(true), true);
  assert.equal(s.events.length, 15);
  // Attempt 4 blocked by max-3 guard
  s.advance(5000);
  assert.equal(s.close(true), true);
  assert.equal(s.events.length, 15);
  assert.match(s.status.textContent, /sau 3 lần/);
});

test('Generic reward modal with Tap to collect clicks without Daily Reward heading', () => {
  const s = setupTapFlow({ text: '1x Golden Egg Tap to collect', labelText: 'Tap to collect' });
  assert.equal(s.close(true), true);
  assert.equal(s.events.length, 5);
});

test('v3.1.6 DailyRewardBox animating (Daily Reward + canvas, no Tap to collect yet) waits without closing', () => {
  const events = [];
  const hit = { isConnected: true, closest: () => null, dispatchEvent: e => events.push(e.type) };
  const canvas = {};
  const panel = {
    contains: () => false,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 100, right: 400, top: 100, bottom: 400, width: 300, height: 300 }),
  };
  const dialog = {
    textContent: 'Daily Reward',
    querySelector: sel => sel === 'canvas' ? canvas : panel,
    querySelectorAll: () => [],
    contains: el => el === panel,
  };
  const status = {};
  const deps = {
    running: true, autoStartPending: false, power: null,
    ui: { querySelector: () => ({ checked: true }) }, uiEl: () => ({ checked: true }),
    status, continuedDisasters: new WeakMap(),
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [dialog] }),
    simClick: (pt, dlg, guard) => { if (guard && !guard()) return false; events.push('click'); return true; },
    simPointerClick: (pt, dlg, guard) => { if (guard && !guard()) return false; events.push('pointerclick'); return true; },
    document: { querySelectorAll: () => [dialog], elementFromPoint: () => hit },
    visible: () => true, powerButton: () => null, powerCloseButton: () => null,
    clickableElement: el => el, hitPoint: () => ({ hit, x: 10, y: 10 }),
    innerWidth: 1366, innerHeight: 768, window: {}, log: () => {},
    PointerEvent: class { constructor(type) { this.type = type; } },
    MouseEvent: class { constructor(type) { this.type = type; } },
  };
  const close = new Function(...Object.keys(deps), `${body}; return tryCloseDialog;`)(...Object.values(deps));
  assert.equal(close(false), true);
  assert.equal(events.length, 0);
  assert.match(status.textContent, /đang chờ hộp thưởng mở xong/);
});

test('v3.1.6 DailyRewardClaim already claimed today (Come back tomorrow, no Claim/canvas) closes safely', () => {
  const events = [];
  const hit = { isConnected: true, closest: () => null, dispatchEvent: e => events.push(e.type) };
  const panel = {
    contains: () => false,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 100, right: 400, top: 100, bottom: 400, width: 300, height: 300 }),
  };
  const dialog = {
    textContent: 'Daily Reward Claimed Come back tomorrow 12h 30m left',
    querySelector: sel => sel === 'canvas' ? null : panel,
    querySelectorAll: () => [],
    contains: el => el !== panel,
  };
  const deps = {
    running: true, autoStartPending: false, power: null,
    ui: { querySelector: () => ({ checked: true }) }, uiEl: () => ({ checked: true }),
    status: {}, continuedDisasters: new WeakMap(),
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [dialog] }),
    simClick: (pt, dlg, guard) => { if (guard && !guard()) return false; events.push('click'); return true; },
    simPointerClick: (pt, dlg, guard) => { if (guard && !guard()) return false; events.push('pointerclick'); return true; },
    document: { querySelectorAll: () => [dialog], elementFromPoint: () => hit },
    visible: () => true, powerButton: () => null, powerCloseButton: () => null,
    clickableElement: el => el, hitPoint: () => ({ hit, x: 10, y: 10 }),
    innerWidth: 1366, innerHeight: 768, window: {}, log: () => {},
    PointerEvent: class { constructor(type) { this.type = type; } },
    MouseEvent: class { constructor(type) { this.type = type; } },
  };
  const close = new Function(...Object.keys(deps), `${body}; return tryCloseDialog;`)(...Object.values(deps));
  assert.equal(close(true), false);
  assert.equal(close(false), true);
  assert.deepEqual(events, ['pointerclick']);
});

test('v3.1.6 InventoryBox Tap to open works without chest img (canvas-based BoxOpening)', () => {
  const openBody = source.slice(source.indexOf('  const openedRewardBoxes ='), source.indexOf('  const ERROR_REFRESH_KEY ='));
  const helperBody = source.slice(source.indexOf('  function findRewardLeafLabel('), source.indexOf('  function tryCloseDialog('));
  const events = [];
  const container = {
    isConnected: true,
    closest: () => null,
    querySelectorAll: () => [],
    dispatchEvent: e => events.push(e.type),
  };
  const label = { textContent: 'Tap to open', children: [], parentElement: container };
  const dialog = {
    textContent: 'Tap to open',
    querySelectorAll: sel => sel.includes('img') ? [] : [label],
    contains: el => el === container || el === label,
  };
  container.parentElement = dialog;
  const deps = {
    running: true, autoStartPending: false, power: null, status: {},
    visible: () => true,
    clickableElement: el => el === label ? container : null,
    hitPoint: el => el === container ? ({ hit: container, x: 200, y: 200 }) : null,
    simClick: (pt, dlg, guard, onClick) => { if (guard && !guard()) return false; onClick?.(); events.push('click'); return true; },
    log: () => {},
  };
  const tryOpen = new Function(...Object.keys(deps), `${helperBody}\n${openBody}; return tryOpenRewardBox;`)(...Object.values(deps));
  assert.equal(tryOpen({ blocked: false, dialogs: [dialog] }), true);
  assert.deepEqual(events, ['click']);
});

test('InventoryBox animating (Bronze Love Box + OpeningCanvas, no Tap to collect yet) waits without closing', () => {
  const events = [];
  const hit = { isConnected: true, closest: () => null, dispatchEvent: e => events.push(e.type) };
  const canvas = {};
  const panel = {
    contains: () => false,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 100, right: 400, top: 100, bottom: 400, width: 300, height: 300 }),
  };
  const dialog = {
    textContent: 'Bronze Love Box',
    querySelector: sel => (sel === 'canvas' || sel.includes('pointer-events-none')) ? canvas : panel,
    querySelectorAll: () => [],
    contains: el => el === panel,
  };
  const status = {};
  const deps = {
    running: true, autoStartPending: false, power: null,
    ui: { querySelector: () => ({ checked: true }) },
    uiEl: id => ({ checked: true }),
    status, continuedDisasters: new WeakMap(),
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [dialog] }),
    simClick: (pt, dlg, guard) => { if (guard && !guard()) return false; events.push('click'); return true; },
    simPointerClick: (pt, dlg, guard) => { if (guard && !guard()) return false; events.push('pointerclick'); return true; },
    document: { querySelectorAll: () => [dialog], elementFromPoint: () => hit },
    visible: () => true, powerButton: () => null, powerCloseButton: () => null,
    clickableElement: el => el, hitPoint: () => ({ hit, x: 10, y: 10 }),
    innerWidth: 1366, innerHeight: 768, window: {}, log: () => {},
    PointerEvent: class { constructor(type) { this.type = type; } },
    MouseEvent: class { constructor(type) { this.type = type; } },
  };
  const close = new Function(...Object.keys(deps), `${body}; return tryCloseDialog;`)(...Object.values(deps));
  assert.equal(close(false), true);
  assert.equal(events.length, 0);
  assert.match(status.textContent, /đang chờ hộp thưởng mở xong/);
});

test('ClaimReward with custom title on top of stacked dialogs clicks Claim instead of Close', () => {
  const events = [];
  const hit = { isConnected: true, closest: () => null, dispatchEvent: e => events.push(e.type) };
  const claimBtn = { textContent: 'Claim' };
  const bgDialog = { textContent: 'Background Modal', querySelector: () => null, querySelectorAll: () => [], contains: () => false };
  const topDialog = {
    textContent: 'Special Airdrop Bonus 50 Coins Claim Close',
    querySelector: sel => sel.includes('treasure_chest') ? {} : null,
    querySelectorAll: () => [],
    contains: () => true,
  };
  const deps = {
    running: true, autoStartPending: false, power: null,
    ui: { querySelector: () => ({ checked: true }) },
    uiEl: () => ({ checked: true }),
    status: {}, continuedDisasters: new WeakMap(),
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [bgDialog, topDialog] }),
    simClick: (pt, dlg, guard) => { if (guard && !guard()) return false; events.push(pt.hit.textContent || 'click'); return true; },
    simPointerClick: () => true,
    document: { querySelectorAll: () => [bgDialog, topDialog], elementFromPoint: () => hit },
    visible: () => true,
    powerButton: (root, text) => (root === topDialog && text === 'Claim') ? claimBtn : null,
    powerCloseButton: () => null,
    clickableElement: el => el,
    hitPoint: el => ({ hit: el, x: 10, y: 10 }),
    innerWidth: 1366, innerHeight: 768, window: {}, log: () => {},
    PointerEvent: class { constructor(type) { this.type = type; } },
    MouseEvent: class { constructor(type) { this.type = type; } },
  };
  const close = new Function(...Object.keys(deps), `${body}; return tryCloseDialog;`)(...Object.values(deps));
  assert.equal(close(true), true);
  assert.deepEqual(events, ['Claim']);
});

test('Unchecking #auto-reward-box blocks generic reward popups but keeps Daily Reward & Gift active', () => {
  const events = [];
  const claimBtn = { textContent: 'Claim' };
  const makeDialog = text => ({
    textContent: text,
    querySelector: () => null,
    querySelectorAll: () => [],
    contains: () => true,
  });
  let currentDialog = makeDialog('Reward Discovered 10 Wood Claim');
  const deps = {
    running: true, autoStartPending: false, power: null,
    ui: { querySelector: () => ({ checked: true }) },
    uiEl: id => ({ checked: id !== 'auto-reward-box' }),
    status: {}, continuedDisasters: new WeakMap(),
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [currentDialog] }),
    simClick: (pt, dlg, guard) => { if (guard && !guard()) return false; events.push('click'); return true; },
    simPointerClick: () => { events.push('pointer'); return true; },
    document: { querySelectorAll: () => [currentDialog], elementFromPoint: () => claimBtn },
    visible: () => true,
    powerButton: (_, text) => text === 'Claim' ? claimBtn : null,
    powerCloseButton: () => null,
    clickableElement: el => el,
    hitPoint: el => ({ hit: el, x: 10, y: 10 }),
    innerWidth: 1366, innerHeight: 768, window: {}, log: () => {},
    PointerEvent: class { constructor(type) { this.type = type; } },
    MouseEvent: class { constructor(type) { this.type = type; } },
  };
  const close = new Function(...Object.keys(deps), `${body}; return tryCloseDialog;`)(...Object.values(deps));
  // Generic Reward Discovered is skipped when #auto-reward-box is unchecked
  assert.equal(close(false), false);
  assert.equal(events.length, 0);

  // Daily Reward still works when #auto-reward-box is unchecked
  currentDialog = makeDialog('Daily Reward Claim');
  assert.equal(close(true), true);
  assert.deepEqual(events, ['click']);
});

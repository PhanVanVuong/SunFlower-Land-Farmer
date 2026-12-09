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

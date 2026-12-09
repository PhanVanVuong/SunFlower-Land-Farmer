const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
const body = source.slice(source.indexOf('  const continuedDisasters'), source.indexOf('  function waitForDialog()'));
function setup(text, blocked = false, closeDialog = () => false) {
  let now = 1000, clicks = 0;
  const hit = { isConnected: true, dispatchEvent: e => { if (e.type === 'click') clicks++; } };
  const dialog = { textContent: text };
  const deps = { running: false, autoStartPending: true, power: null,
    CAPTCHA_SELECTOR: 'iframe[src*="captcha"]',
    ui: { querySelector: () => ({ checked: true }) }, uiEl: () => ({ checked: true }), status: {},
    errorDialogSnapshot: () => ({ blocked: false, dialogs: [dialog] }),
    simClick: (pt) => { pt.hit.dispatchEvent({ type: 'click' }); return true; },
    document: { querySelectorAll: q => q.startsWith('iframe') ? [] : [dialog], elementFromPoint: () => hit },
    visible: () => true, tryCloseDialog: closeDialog, powerButton: () => ({}), hitPoint: () => blocked ? null : ({ hit, x: 10, y: 10 }),
    MouseEvent: class { constructor(type) { this.type = type; } }, window: {}, log: () => {}, Date: { now: () => now } };
  return { run: new Function(...Object.keys(deps), `${body}; return tryContinueDisaster;`)(...Object.values(deps)),
    advance: () => { now += 2100; }, clicks: () => clicks };
}
test('recognises concatenated React title and result, never falls through to backdrop, limits retries', () => {
  const s = setup('Special Event - TsunamiYou protected your farm from the tsunami!None of your crops were destroyed.Continue');
  assert.equal(s.run(), true);
  assert.equal(s.clicks(), 1);
  assert.equal(s.run(), true);
  assert.equal(s.clicks(), 1);
  for (let i = 0; i < 4; i++) { s.advance(); assert.equal(s.run(), true); }
  assert.equal(s.clicks(), 3);
});
test('waits for an obstructed Continue and ignores unrelated notices', () => {
  const s = setup('Special Event - TsunamiYou protected your farm', true);
  assert.equal(s.run(), true);
  assert.equal(s.clicks(), 0);
  assert.equal(setup('Purchase confirmation Continue').run(), false);
});
test('waits two seconds after Continue before closing a lingering disaster dialog', () => {
  let closes = 0;
  const s = setup('Special Event - TsunamiYou protected your farm', false, () => { closes++; return true; });
  s.run();
  s.run();
  assert.equal(closes, 0);
  s.advance();
  assert.equal(s.run(), true);
  assert.equal(closes, 1);
  assert.equal(s.clicks(), 1);
});

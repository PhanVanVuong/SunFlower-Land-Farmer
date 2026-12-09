const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, 'utf8');
const body = source.slice(source.indexOf('  function waitForDialog()'), source.indexOf('  const dialogCloseAttempts'));

test('dialogs pause, resume and exclude wait time from action deadlines; other errors stop', () => {
  let reason = 'dialog', now = 1000;
  const logs = [], stops = [];
  const state = new Function('danger', 'Date', 'log', 'stop', `
    const DIALOG_WAIT = 'dialog'; let dialogWaitAt = null, nextDialogActionAt = 0, connectionRetryAt = 0, connectionRetryCount = 0;
    const running = false, autoStartPending = false;
    const errorDialogSnapshot = () => ({ blocked: false, dialogs: [] });
    const captchaCanRun = () => false, trySolveCaptcha = () => false, handleWaitingDialog = () => false;
    const power = { started: 100 }, saving = { started: 200 }, pending = { sentAt: 300 };
    ${body}
    return { waitForDialog, power, saving, pending };
  `)(() => reason, { now: () => now }, message => logs.push(message), message => stops.push(message));
  assert.equal(state.waitForDialog(), true);
  now = 61000;
  assert.equal(state.waitForDialog(), true);
  assert.equal(logs.length, 1);
  assert.equal(stops.length, 0);
  reason = '';
  assert.equal(state.waitForDialog(), false);
  assert.equal(state.power.started, 60100);
  assert.equal(state.saving.started, 60200);
  assert.equal(state.pending.sentAt, 60300);
  state.waitForDialog();
  assert.equal(state.power.started, 60100);
  reason = 'offline';
  assert.equal(state.waitForDialog(), true);
  assert.deepEqual(stops, ['offline']);
});

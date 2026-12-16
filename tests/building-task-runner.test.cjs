const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const assert = require("node:assert/strict");

const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, "utf8");
const runnerStart = source.indexOf("  function taskAdvance(");
const runnerEnd = source.indexOf("  const SUPPORTED_POWER_SKILLS =");
const {
  taskAdvance,
  taskGuardCaptcha,
  taskShouldRetryPostCaptcha,
  taskEvaluateTimeout,
  taskSnapshotBefore,
  taskHasChanged,
} = new Function(
  `${source.slice(runnerStart, runnerEnd)}\nreturn { taskAdvance, taskGuardCaptcha, taskShouldRetryPostCaptcha, taskEvaluateTimeout, taskSnapshotBefore, taskHasChanged };`
)();

test("taskAdvance transitions lifecycle open -> select -> act -> verify -> close and refreshes timestamp", () => {
  const task = { stage: "open", at: 1000 };
  for (const [stage, ts] of [["select", 2000], ["act", 3000], ["verify", 4000], ["close", 5000]]) {
    taskAdvance(task, stage, ts);
    assert.equal(task.stage, stage);
    assert.equal(task.at, ts);
  }
  assert.equal(taskAdvance(null, "close", 6000), null);
});

test("taskGuardCaptcha freezes timeout timer and sets captchaInterrupted while blocked", () => {
  const task = { stage: "verify", at: 1000 };
  assert.equal(taskGuardCaptcha(task, false, 5000), false);
  assert.equal(task.at, 1000);
  assert.equal(task.captchaInterrupted, undefined);

  assert.equal(taskGuardCaptcha(task, true, 12000), true);
  assert.equal(task.at, 12000);
  assert.equal(task.captchaInterrupted, true);

  // Repeated CAPTCHA keeps freezing task.at so timeout never trips during CAPTCHA
  assert.equal(taskGuardCaptcha(task, true, 25000), true);
  assert.equal(task.at, 25000);
  assert.equal(taskEvaluateTimeout(task, 30000, { timeoutMs: 18000, autoRecover: false }).action, "none");
});

test("taskShouldRetryPostCaptcha waits 4s, clears flag, and blocks resend when allowRetry is false", () => {
  const safeTask = { stage: "verify", at: 10000, captchaInterrupted: true };
  assert.equal(taskShouldRetryPostCaptcha(safeTask, 14000, 4000, true), false);
  assert.equal(safeTask.captchaInterrupted, true);
  assert.equal(taskShouldRetryPostCaptcha(safeTask, 14001, 4000, true), true);
  assert.equal(safeTask.captchaInterrupted, undefined);

  // Coin-spending or pending-action task must never auto-resend after CAPTCHA
  const spendTask = { stage: "verify", at: 10000, captchaInterrupted: true };
  assert.equal(taskShouldRetryPostCaptcha(spendTask, 15000, 4000, false), false);
  assert.equal(spendTask.captchaInterrupted, undefined);
});

test("taskEvaluateTimeout separates pre-send recover, pending recover-keep-pending, and stop", () => {
  const task = { stage: "select", at: 1000 };
  assert.deepEqual(taskEvaluateTimeout(task, 19000, { timeoutMs: 18000, autoRecover: true }), {
    action: "none",
    elapsedMs: 18000,
    deferMs: 0,
  });
  assert.deepEqual(taskEvaluateTimeout(task, 19001, { timeoutMs: 18000, hasPendingAction: false, autoRecover: true }), {
    action: "recover",
    elapsedMs: 18001,
    deferMs: 30000,
  });
  assert.deepEqual(taskEvaluateTimeout(task, 19001, { timeoutMs: 18000, hasPendingAction: true, autoRecover: true }), {
    action: "recover-keep-pending",
    elapsedMs: 18001,
    deferMs: 30000,
  });
  assert.deepEqual(taskEvaluateTimeout(task, 19001, { timeoutMs: 18000, hasPendingAction: true, autoRecover: false }), {
    action: "stop",
    elapsedMs: 18001,
    deferMs: 0,
  });
});

test("taskSnapshotBefore and taskHasChanged detect actual state changes", () => {
  const before = taskSnapshotBefore({ readyAt: 1000, items: { Worm: 1 } });
  assert.equal(taskHasChanged(before, { readyAt: 1000, items: { Worm: 1 } }), false);
  assert.equal(taskHasChanged(before, { readyAt: 2000, items: { Worm: 1 } }), true);
  assert.equal(taskHasChanged(taskSnapshotBefore(undefined), null), true);
});

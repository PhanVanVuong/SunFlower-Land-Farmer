const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const assert = require("node:assert/strict");

const source = readFileSync(`${__dirname}/../sunflower_land_auto_farmer.js`, "utf8");
const helperSlice = source.slice(
  source.indexOf("  function humanizeDelay("),
  source.indexOf("  const SUPPORTED_POWER_SKILLS =")
);
const helpers = new Function(`${helperSlice}; return { humanizeDelay, formatCountdownMs, evaluateSessionBreak, recordCaptchaOutcome };`)();

test("humanizeDelay applies ±20% jitter, enforces hard minMs floor, and bypasses when disabled", () => {
  const { humanizeDelay } = helpers;
  assert.equal(humanizeDelay(1000, true, 10, () => 0), 800);
  assert.equal(humanizeDelay(1000, true, 10, () => 0.5), 1000);
  assert.equal(humanizeDelay(1000, true, 10, () => 1), 1200);
  // Hard minimum floor preserved even when 0.80x drops below minMs
  assert.equal(humanizeDelay(100, true, 100, () => 0), 100);
  assert.equal(humanizeDelay(10, true, 10, () => 0), 10);
  // Disabled returns exact rounded base (clamped to minMs)
  assert.equal(humanizeDelay(1500, false, 100, () => 0), 1500);
  assert.equal(humanizeDelay(50, false, 100, () => 1), 100);
  // Non-positive / invalid returns floor
  assert.equal(humanizeDelay(0, true, 10), 10);
  assert.equal(humanizeDelay(NaN, true, 100), 100);
});

test("evaluateSessionBreak & formatCountdownMs manage periodic run/break cycles and countdown", () => {
  const { evaluateSessionBreak, formatCountdownMs } = helpers;
  assert.equal(formatCountdownMs(0), "00:00");
  assert.equal(formatCountdownMs(61000), "01:01");
  assert.equal(formatCountdownMs(4 * 60000), "04:00");
  assert.equal(formatCountdownMs(2500), "00:03");

  // Disabled resets state
  const off = evaluateSessionBreak({ runStartedAt: 1000, breakUntil: 5000 }, 2000, false, 45, 4);
  assert.equal(off.onBreak, false);
  assert.deepEqual(off.state, { runStartedAt: 0, breakUntil: 0 });

  // Enabled: initializes runStartedAt, runs for 45m, then breaks for 4m
  const t0 = 1_000_000;
  const r0 = evaluateSessionBreak({ runStartedAt: 0, breakUntil: 0 }, t0, true, 45, 4);
  assert.equal(r0.onBreak, false);
  assert.equal(r0.state.runStartedAt, t0);
  assert.equal(r0.remainingMs, 45 * 60000);

  const tMid = t0 + 20 * 60000;
  const rMid = evaluateSessionBreak(r0.state, tMid, true, 45, 4);
  assert.equal(rMid.onBreak, false);
  assert.equal(rMid.remainingMs, 25 * 60000);

  // Hit 45m -> starts 4m break
  const tBreakStart = t0 + 45 * 60000;
  const rStart = evaluateSessionBreak(rMid.state, tBreakStart, true, 45, 4);
  assert.equal(rStart.onBreak, true);
  assert.equal(rStart.startedBreak, true);
  assert.equal(rStart.remainingMs, 4 * 60000);
  assert.equal(rStart.state.breakUntil, tBreakStart + 4 * 60000);

  // Mid-break countdown
  const rDuring = evaluateSessionBreak(rStart.state, tBreakStart + 90000, true, 45, 4);
  assert.equal(rDuring.onBreak, true);
  assert.equal(rDuring.startedBreak, false);
  assert.equal(formatCountdownMs(rDuring.remainingMs), "02:30");

  // Break finished -> ends break and starts fresh run cycle
  const tBreakEnd = tBreakStart + 4 * 60000;
  const rEnd = evaluateSessionBreak(rDuring.state, tBreakEnd, true, 45, 4);
  assert.equal(rEnd.onBreak, false);
  assert.equal(rEnd.endedBreak, true);
  assert.equal(rEnd.state.runStartedAt, tBreakEnd);
  assert.equal(rEnd.state.breakUntil, 0);
});

test("recordCaptchaOutcome counts consecutive failures, triggers stop at threshold, and resets on success", () => {
  const { recordCaptchaOutcome } = helpers;
  let state = recordCaptchaOutcome(0, false, 3);
  assert.deepEqual(state, { fails: 1, shouldStop: false, limit: 3 });

  state = recordCaptchaOutcome(state.fails, false, 3);
  assert.deepEqual(state, { fails: 2, shouldStop: false, limit: 3 });

  // Reset on success
  state = recordCaptchaOutcome(state.fails, true, 3);
  assert.deepEqual(state, { fails: 0, shouldStop: false, limit: 3 });

  // 3 consecutive failures -> shouldStop = true
  state = recordCaptchaOutcome(0, false, 3);
  state = recordCaptchaOutcome(state.fails, false, 3);
  state = recordCaptchaOutcome(state.fails, false, 3);
  assert.deepEqual(state, { fails: 3, shouldStop: true, limit: 3 });

  // Threshold clamped to [1, 10]
  assert.equal(recordCaptchaOutcome(0, false, 99).limit, 10);
  assert.equal(recordCaptchaOutcome(0, false, 1).shouldStop, true);
});

test("UI controls, stop() cleanup, actionInterval jitter and playAlertBeep safety", () => {
  // Verify controls exist in panel markup with expected defaults & without data-ui-only
  assert.ok(source.includes('<input id="anti-ban-jitter" type="checkbox" checked>'));
  assert.ok(source.includes('<input id="anti-ban-break" type="checkbox">'));
  assert.ok(source.includes('<input id="anti-ban-run-mins" type="number" min="5" max="240" step="1" value="45">'));
  assert.ok(source.includes('<input id="anti-ban-break-mins" type="number" min="1" max="60" step="1" value="4">'));
  assert.ok(source.includes('<input id="captcha-max-fails" type="number" min="1" max="10" step="1" value="3">'));

  // Verify stop() clears break state and CAPTCHA failure streak
  const stopStart = source.indexOf("  function stop(reason,");
  const stopEnd = source.indexOf("  function danger(", stopStart);
  const stopBody = source.slice(stopStart, stopEnd);
  assert.ok(stopBody.includes("captchaConsecutiveFails = 0;"));
  assert.ok(stopBody.includes("sessionBreak = { runStartedAt: 0, breakUntil: 0 };"));

  // Verify actionInterval respects applyJitter flag and #anti-ban-jitter checkbox
  const aiStart = source.indexOf("  function actionInterval(");
  const aiEnd = source.indexOf("  function henInterval(", aiStart);
  const aiSlice = source.slice(aiStart, aiEnd);
  const runAI = (jitterChecked, rngVal) => {
    const fn = new Function("MIN_DELAY", "ui", "uiEl", "humanizeDelay", `${aiSlice}; return actionInterval;`)(
      1500,
      { querySelector: () => ({ value: "1000" }) },
      id => id === "anti-ban-jitter" ? { checked: jitterChecked } : null,
      (base, en, min) => helpers.humanizeDelay(base, en, min, () => rngVal)
    );
    return { jittered: fn({ kind: "crop", action: "trồng" }, true), exact: fn({ kind: "crop", action: "trồng" }, false) };
  };
  assert.deepEqual(runAI(true, 0), { jittered: 800, exact: 1000 });
  assert.deepEqual(runAI(true, 1), { jittered: 1200, exact: 1000 });
  assert.deepEqual(runAI(false, 0), { jittered: 1000, exact: 1000 });

  // Verify playAlertBeep returns false safely when AudioContext is unavailable
  const beepStart = source.indexOf("  function playAlertBeep()");
  const beepEnd = source.indexOf("  function stop(reason,", beepStart);
  const playAlertBeep = new Function("window", `${source.slice(beepStart, beepEnd)}; return playAlertBeep;`)({});
  assert.equal(playAlertBeep(), false);
});

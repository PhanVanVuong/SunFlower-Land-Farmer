const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "..", "sunflower_land_auto_farmer.js"), "utf8");
const start = source.indexOf("  const DAILY_REWARD_LEVEL_3_XP =");
const end = source.indexOf("  const GIFT_ROLLOVER_MIN_MS =", start);
assert.ok(start > 0 && end > start, "daily-reward module slice must exist in bundled script");
const moduleBody = source.slice(start, end);

function loadDailyReward(overrides = {}) {
  const logs = [];
  const clicks = [];
  const modalOpens = [];
  let clock = overrides.now ?? Date.UTC(2026, 11, 18, 12, 0, 0);
  const deps = {
    Date: { now: () => clock, UTC: Date.UTC },
    Math,
    activeKind: null,
    pending: null,
    preparedTarget: null,
    itemSelection: null,
    saving: null,
    power: null,
    henTask: null,
    compostTask: null,
    honeyTask: null,
    seedBuyTask: null,
    axeRestockTask: null,
    saltTask: null,
    cookingTask: null,
    flowerPlantTask: null,
    socialTask: null,
    giantFruitTask: null,
    saltNodeTask: null,
    craftingTask: null,
    deliveryTask: null,
    running: true,
    uiEl: id => ({ checked: id === "auto-daily-reward" ? (overrides.enabled ?? true) : false }),
    errorDialogSnapshot: () => overrides.snapshot ? overrides.snapshot() : ({ blocked: false, dialogs: [] }),
    fibers: () => [],
    reactRoot: () => null,
    gameContext: () => ({
      gameService: {
        getSnapshot: () => ({
          matches: s => s === (overrides.machineState || "playing"),
          context: { state: overrides.game ? overrides.game() : null },
        }),
      },
    }),
    openPhaserModal: (nodes, name) => {
      modalOpens.push(name);
      return overrides.openPhaserModal ? overrides.openPhaserModal(name) : true;
    },
    document: { querySelectorAll: () => [] },
    visible: () => true,
    clickableElement: el => el,
    hitPoint: el => (el ? { hit: el, x: 100, y: 100 } : null),
    simClick: (pt, dlg, guard) => {
      if (guard && !guard()) return false;
      clicks.push(pt.hit.label || pt.hit.textContent || "click");
      return true;
    },
    powerButton: (dialog, text) => overrides.powerButton ? overrides.powerButton(dialog, text) : null,
    powerCloseButton: () => overrides.closeBtn || null,
    workbenchCloseButton: () => overrides.closeBtn || null,
    taskAdvance: (task, stage, now) => { task.stage = stage; task.at = now; return task; },
    taskGuardCaptcha: (task, blocked, now) => { if (!blocked) return false; task.at = now; task.captchaInterrupted = true; return true; },
    taskEvaluateTimeout: (task, now, opts = {}) => ({
      action: now - task.at > (opts.timeoutMs || 20000) ? "recover" : "none",
    }),
    log: (msg, level = "info") => logs.push({ msg, level }),
  };
  // Use native Date constructor inside module while overriding Date.now
  const RealDate = Date;
  deps.Date = class MockDate extends RealDate {
    constructor(...args) {
      super(...(args.length ? args : [clock]));
    }
    static now() { return clock; }
    static UTC(...args) { return RealDate.UTC(...args); }
  };
  const api = new Function(
    ...Object.keys(deps),
    `${moduleBody}; return {
      isDailyRewardReady, evaluateDailyRewardSchedule, recordDailyRewardFailure,
      isDailyRewardAlreadyClaimedText, tickDailyReward,
      getTask: () => dailyRewardTask,
      getScheduler: () => dailyRewardScheduler,
      setScheduler: s => { dailyRewardScheduler = s; },
    };`,
  )(...Object.values(deps));
  return { ...api, logs, clicks, modalOpens, setClock: t => { clock = t; }, advance: ms => { clock += ms; } };
}

test("isDailyRewardReady enforces level 3 / ascension gate and UTC day comparison", () => {
  const { isDailyRewardReady } = loadDailyReward();
  const today = Date.UTC(2026, 11, 18, 10, 0, 0);
  const yesterday = Date.UTC(2026, 11, 17, 23, 59, 0);

  // Below level 3 (XP < 22, ascension 0) -> false
  assert.equal(isDailyRewardReady({ bumpkin: { experience: 21 }, island: { ascensionLevel: 0 } }, today), false);
  // Exactly level 3 (XP === 22) & never claimed -> true
  assert.equal(isDailyRewardReady({ bumpkin: { experience: 22 }, island: { ascensionLevel: 0 } }, today), true);
  // Ascension >= 1 always unlocked even with 0 experience -> true
  assert.equal(isDailyRewardReady({ bumpkin: { experience: 0 }, island: { ascensionLevel: 1 } }, today), true);
  // Claimed yesterday -> true
  assert.equal(isDailyRewardReady({
    bumpkin: { experience: 100 },
    island: { ascensionLevel: 0 },
    dailyRewards: { streaks: 4, chest: { collectedAt: yesterday } },
  }, today), true);
  // Already claimed today UTC -> false
  assert.equal(isDailyRewardReady({
    bumpkin: { experience: 100 },
    island: { ascensionLevel: 0 },
    dailyRewards: { streaks: 5, chest: { collectedAt: Date.UTC(2026, 11, 18, 0, 1, 0) } },
  }, today), false);
});

test("evaluateDailyRewardSchedule applies 15-60s random jitter on 00:00 UTC rollover and allows immediate run after window", () => {
  const { evaluateDailyRewardSchedule } = loadDailyReward();
  const tStart = Date.UTC(2026, 11, 17, 23, 59, 50);
  const first = evaluateDailyRewardSchedule(null, false, tStart, () => 0.5);
  assert.equal(first.shouldRun, false);
  assert.equal(first.state.lastUtcDay, "2026-12-17");

  // Rollover across 00:00 UTC
  const tRollover = Date.UTC(2026, 11, 18, 0, 0, 1);
  const minJitter = evaluateDailyRewardSchedule(first.state, true, tRollover, () => 0);
  assert.equal(minJitter.shouldRun, false);
  assert.equal(minJitter.state.readyAt, tRollover + 15000);

  const maxJitter = evaluateDailyRewardSchedule(first.state, true, tRollover, () => 0.999999);
  assert.equal(maxJitter.shouldRun, false);
  assert.equal(maxJitter.state.readyAt, tRollover + 60000);

  // Once past readyAt -> shouldRun true
  const ready = evaluateDailyRewardSchedule(minJitter.state, true, tRollover + 15000, () => 0);
  assert.equal(ready.shouldRun, true);

  // Starting fresh mid-day (well past 00:00 UTC) -> immediate run
  const midday = evaluateDailyRewardSchedule(null, true, Date.UTC(2026, 11, 18, 12, 0, 0), () => 0.5);
  assert.equal(midday.shouldRun, true);
});

test("recordDailyRewardFailure backs off for 5 minutes after 3 consecutive failures", () => {
  const { recordDailyRewardFailure } = loadDailyReward();
  const t0 = Date.UTC(2026, 11, 18, 10, 0, 0);
  const f1 = recordDailyRewardFailure({ lastUtcDay: "2026-12-18", readyAt: 0, nextCheck: 0, failCount: 0 }, t0);
  assert.equal(f1.backedOff, false);
  assert.equal(f1.waitMs, 15000);
  assert.equal(f1.state.failCount, 1);

  const f2 = recordDailyRewardFailure(f1.state, t0 + 15000);
  assert.equal(f2.backedOff, false);
  assert.equal(f2.state.failCount, 2);

  const f3 = recordDailyRewardFailure(f2.state, t0 + 30000);
  assert.equal(f3.backedOff, true);
  assert.equal(f3.waitMs, 300000);
  assert.equal(f3.state.failCount, 0);
  assert.equal(f3.state.nextCheck, t0 + 30000 + 300000);
});

test("tickDailyReward walks open -> tab -> claim -> verify cleanly via LetterBox", () => {
  const gameState = {
    bumpkin: { experience: 500 },
    island: { ascensionLevel: 0 },
    dailyRewards: { streaks: 2, chest: { collectedAt: Date.UTC(2026, 11, 17, 5, 0, 0) } },
  };
  let dialogs = [];
  let onDailyGiftTab = false;
  const dialog = {
    textContent: "News",
    querySelectorAll: () => [],
    contains: () => true,
  };
  const tabBtn = { label: "Daily Gift", textContent: "Daily Gift" };
  const claimBtn = { label: "Claim", textContent: "Claim" };

  const env = loadDailyReward({
    now: Date.UTC(2026, 11, 18, 8, 0, 0),
    game: () => gameState,
    snapshot: () => ({ blocked: false, dialogs }),
    openPhaserModal: name => {
      if (name === "letterBox") { dialogs = [dialog]; return true; }
      return false;
    },
    powerButton: (dlg, text) => {
      if (text === "Daily Gift" && !onDailyGiftTab) return tabBtn;
      if (text === "Claim" && onDailyGiftTab) return claimBtn;
      return null;
    },
  });

  // Tick 1: starts task & opens letterBox -> stage becomes tab
  assert.equal(env.tickDailyReward(gameState, []), true);
  assert.deepEqual(env.modalOpens, ["letterBox"]);
  assert.equal(env.getTask().stage, "tab");

  // Tick 2: clicks Daily Gift tab -> stage becomes claim
  assert.equal(env.tickDailyReward(null, []), true);
  assert.deepEqual(env.clicks, ["Daily Gift"]);
  assert.equal(env.getTask().stage, "claim");

  // Tick 3: clicks Claim -> stage becomes verify
  onDailyGiftTab = true;
  assert.equal(env.tickDailyReward(null, []), true);
  assert.deepEqual(env.clicks, ["Daily Gift", "Claim"]);
  assert.equal(env.getTask().stage, "verify");

  // Tick 4: game updates collectedAt -> task finishes and hands off to dialogs.js
  gameState.dailyRewards.chest.collectedAt = Date.UTC(2026, 11, 18, 8, 0, 2);
  assert.equal(env.tickDailyReward(null, []), false);
  assert.equal(env.getTask(), null);
});

test("tickDailyReward does not run when #auto-daily-reward is disabled and freezes timeout during CAPTCHA", () => {
  const gameState = {
    bumpkin: { experience: 500 },
    island: { ascensionLevel: 0 },
    dailyRewards: { streaks: 1, chest: { collectedAt: Date.UTC(2026, 11, 17, 1, 0, 0) } },
  };
  const disabledEnv = loadDailyReward({ enabled: false, game: () => gameState });
  assert.equal(disabledEnv.tickDailyReward(gameState, []), false);
  assert.equal(disabledEnv.modalOpens.length, 0);

  let blocked = false;
  const dialog = { textContent: "News", querySelectorAll: () => [], contains: () => true };
  let dialogs = [];
  const capEnv = loadDailyReward({
    now: Date.UTC(2026, 11, 18, 8, 0, 0),
    game: () => gameState,
    snapshot: () => ({ blocked, dialogs }),
    openPhaserModal: () => { dialogs = [dialog]; return true; },
  });
  assert.equal(capEnv.tickDailyReward(gameState, []), true);
  assert.equal(capEnv.getTask().stage, "tab");

  // CAPTCHA blocks for 30s -> task.at is refreshed, no timeout
  blocked = true;
  capEnv.advance(30000);
  assert.equal(capEnv.tickDailyReward(null, []), true);
  assert.equal(capEnv.getTask().captchaInterrupted, true);
  assert.equal(capEnv.getTask().stage, "tab");
});

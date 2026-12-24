const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "..", "sunflower_land_auto_farmer.js"), "utf8");
const start = source.indexOf("  const GIFT_ROLLOVER_MIN_MS =");
const end = source.indexOf("  const AIRDROP_TIMEOUT_MS =", start);
assert.ok(start > 0 && end > start, "player-gifts module slice must exist in bundled script");
const moduleBody = source.slice(start, end);

function loadPlayerGifts(overrides = {}) {
  const logs = [];
  const clicks = [];
  let clock = overrides.now ?? Date.UTC(2026, 11, 19, 10, 0, 0);
  const storage = new Map();
  const statusEl = { textContent: "" };
  const RealDate = Date;
  const MockDate = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [clock])); }
    static now() { return clock; }
    static UTC(...args) { return RealDate.UTC(...args); }
  };

  const deps = {
    Date: MockDate,
    Math,
    HTMLInputElement: { prototype: {} },
    Event: class { constructor(type) { this.type = type; } },
    localStorage: {
      getItem: k => storage.has(k) ? storage.get(k) : null,
      setItem: (k, v) => { storage.set(k, String(v)); },
    },
    location: { hash: overrides.hash || "#/" },
    innerWidth: 1366,
    innerHeight: 768,
    utcDayKey: (ms = clock) => new RealDate(ms).toISOString().slice(0, 10),
    activeKind: null, pending: null, preparedTarget: null, itemSelection: null,
    saving: null, power: null, henTask: null, compostTask: null, honeyTask: null,
    seedBuyTask: null, axeRestockTask: null, saltTask: null, cookingTask: null,
    flowerPlantTask: null, socialTask: null, giantFruitTask: null, saltNodeTask: null,
    craftingTask: null, deliveryTask: null, dailyRewardTask: null,
    running: true,
    uiEl: id => {
      if (id === "auto-gift-claim") return { checked: overrides.claimEnabled ?? true };
      if (id === "auto-gift-send") return { checked: overrides.sendEnabled ?? false };
      if (id === "gift-target-farm") return { value: overrides.targetFarm ?? "" };
      if (id === "gift-status") return statusEl;
      return { checked: false, value: "" };
    },
    errorDialogSnapshot: () => overrides.snapshot ? overrides.snapshot() : ({ blocked: false, dialogs: [] }),
    fibers: () => [],
    reactRoot: () => null,
    gameContext: () => ({
      gameService: {
        getSnapshot: () => ({
          matches: s => s === (overrides.machineState || "playing"),
          context: {
            farmId: overrides.ownerId ?? 999,
            visitorId: overrides.visitorId,
            state: overrides.game ? overrides.game() : null,
          },
        }),
      },
    }),
    document: {
      querySelectorAll: sel => overrides.querySelectorAll ? overrides.querySelectorAll(sel) : [],
    },
    visible: () => true,
    clickableElement: el => el,
    hitPoint: el => (el ? { hit: el, x: 50, y: 500 } : null),
    simClick: (pt, dlg, guard) => {
      if (guard && !guard()) return false;
      clicks.push(pt.hit.label || pt.hit.textContent || "click");
      if (typeof pt.hit.onClick === "function") pt.hit.onClick();
      return true;
    },
    powerButton: (dialog, text) => overrides.powerButton ? overrides.powerButton(dialog, text) : null,
    powerCloseButton: dlg => overrides.closeBtn ? overrides.closeBtn(dlg) : null,
    workbenchCloseButton: dlg => overrides.closeBtn ? overrides.closeBtn(dlg) : null,
    taskAdvance: (task, stage, now) => { task.stage = stage; task.at = now; return task; },
    taskGuardCaptcha: (task, blocked, now) => { if (!blocked) return false; task.at = now; task.captchaInterrupted = true; return true; },
    taskEvaluateTimeout: (task, now, opts = {}) => ({
      action: now - task.at > (opts.timeoutMs || 25000) ? "recover" : "none",
    }),
    log: (msg, level = "info") => logs.push({ msg, level }),
  };

  const api = new Function(
    ...Object.keys(deps),
    `${moduleBody}; return {
      parseGiftTargetFarmId, canSendPlayerGift, evaluateGiftSendSchedule, recordGiftFailure,
      hasGiftSentToday, tickPlayerGifts,
      getTask: () => giftTask,
      getSendScheduler: () => giftSendScheduler,
    };`,
  )(...Object.values(deps));

  return { ...api, logs, clicks, statusEl, storage, advance: ms => { clock += ms; } };
}

test("parseGiftTargetFarmId validates positive integer Farm IDs only", () => {
  const { parseGiftTargetFarmId } = loadPlayerGifts();
  assert.equal(parseGiftTargetFarmId("12345"), 12345);
  assert.equal(parseGiftTargetFarmId("  777  "), 777);
  assert.equal(parseGiftTargetFarmId(""), null);
  assert.equal(parseGiftTargetFarmId("0"), null);
  assert.equal(parseGiftTargetFarmId("-5"), null);
  assert.equal(parseGiftTargetFarmId("123abc"), null);
  assert.equal(parseGiftTargetFarmId("123,456"), null);
});

test("canSendPlayerGift detects VIP access via expiresAt, bundles, trial, or Lifetime Farmer Banner", () => {
  const now = Date.UTC(2026, 11, 19, 10, 0, 0);
  const { canSendPlayerGift } = loadPlayerGifts({ now });
  assert.equal(canSendPlayerGift({ vip: { expiresAt: now + 1000 } }, now), true);
  assert.equal(canSendPlayerGift({ vip: { bundles: [{ expiresAt: now + 5000 }] } }, now), true);
  assert.equal(canSendPlayerGift({ vip: { trialStartedAt: now - 3 * 86400000 } }, now), true);
  assert.equal(canSendPlayerGift({ inventory: { "Lifetime Farmer Banner": 1 } }, now), true);
  assert.equal(canSendPlayerGift({ vip: { expiresAt: now - 1000 } }, now), false);
  assert.equal(canSendPlayerGift({}, now), false);
});

test("evaluateGiftSendSchedule applies 15-60s rollover jitter at 00:00 UTC and recordGiftFailure backs off 5m after 3 fails", () => {
  const { evaluateGiftSendSchedule, recordGiftFailure } = loadPlayerGifts();
  const beforeMidnight = Date.UTC(2026, 11, 18, 23, 59, 55);
  const s0 = evaluateGiftSendSchedule(null, false, beforeMidnight, () => 0.5);
  assert.equal(s0.shouldRun, false);

  const afterMidnight = Date.UTC(2026, 11, 19, 0, 0, 1);
  const sMin = evaluateGiftSendSchedule(s0.state, true, afterMidnight, () => 0);
  assert.equal(sMin.shouldRun, false);
  assert.equal(sMin.state.readyAt, afterMidnight + 15000);
  const sMax = evaluateGiftSendSchedule(s0.state, true, afterMidnight, () => 0.999999);
  assert.equal(sMax.state.readyAt, afterMidnight + 60000);
  assert.equal(evaluateGiftSendSchedule(sMin.state, true, afterMidnight + 15000, () => 0).shouldRun, true);

  const f1 = recordGiftFailure(s0.state, afterMidnight);
  assert.equal(f1.backedOff, false);
  assert.equal(f1.waitMs, 15000);
  const f2 = recordGiftFailure(f1.state, afterMidnight + 15000);
  assert.equal(f2.backedOff, false);
  const f3 = recordGiftFailure(f2.state, afterMidnight + 30000);
  assert.equal(f3.backedOff, true);
  assert.equal(f3.waitMs, 300000);
});

test("tickPlayerGifts claim flow opens GiftWaitingButton -> GiftReceivedCard -> Open gift -> Close (no Say thanks)", () => {
  let feedOpen = false;
  let cardPresent = true;
  let claimModal = null;
  const waitingBtn = {
    label: "GiftWaitingButton",
    getAttribute: attr => attr === "alt" ? "A gift for you" : null,
    getBoundingClientRect: () => ({ left: 20, top: 500 }),
    onClick: () => { feedOpen = true; },
  };
  const cardBtn = {
    label: "OpenGiftCard",
    onClick: () => {
      claimModal = { textContent: "A gift for you Bob sent you a gift! Open gift" };
    },
  };
  const openGiftBtn = {
    label: "Open gift",
    onClick: () => {
      claimModal.textContent = "Gift opened! Thanks for the gift! Close";
      cardPresent = false;
    },
  };
  const closeClaimBtn = {
    label: "Close",
    onClick: () => { claimModal = null; },
  };
  const feedCloseImg = {
    label: "FeedClose",
    onClick: () => { feedOpen = false; },
  };
  const feedHeader = { querySelectorAll: () => [feedCloseImg] };
  const feedGiftIcon = { parentElement: feedHeader };

  const env = loadPlayerGifts({
    claimEnabled: true,
    sendEnabled: false,
    game: () => ({}),
    snapshot: () => ({ blocked: false, dialogs: claimModal ? [claimModal] : [] }),
    querySelectorAll: sel => {
      if (sel.includes('alt="A gift for you"')) return cardPresent ? [waitingBtn] : [];
      if (sel.includes('aria-label="Open gift"')) return feedOpen && cardPresent ? [cardBtn] : [];
      if (sel.includes('alt="Send a gift"')) return feedOpen ? [feedGiftIcon] : [];
      return [];
    },
    powerButton: (dlg, text) => {
      if (text === "Open gift" && /Open gift/.test(dlg.textContent)) return openGiftBtn;
      if (text === "Close" && /Gift opened!/.test(dlg.textContent)) return closeClaimBtn;
      return null;
    },
  });

  // Tick 1: starts claim task & clicks GiftWaitingButton
  assert.equal(env.tickPlayerGifts({}, []), true);
  assert.equal(env.getTask().stage, "openCard");
  // Tick 2: clicks GiftReceivedCard
  assert.equal(env.tickPlayerGifts(null, []), true);
  assert.equal(env.getTask().stage, "claim");
  // Tick 3: clicks Open gift
  assert.equal(env.tickPlayerGifts(null, []), true);
  assert.equal(env.getTask().stage, "closeClaim");
  // Tick 4: clicks Close (never clicks Thanks for the gift!)
  assert.equal(env.tickPlayerGifts(null, []), true);
  assert.equal(env.getTask().stage, "checkMore");
  // Tick 5: waits 800ms then moves to closeFeed
  env.advance(900);
  assert.equal(env.tickPlayerGifts(null, []), true);
  assert.equal(env.getTask().stage, "closeFeed");
  // Tick 6: closes Feed & finishes
  assert.equal(env.tickPlayerGifts(null, []), false);
  assert.equal(env.getTask(), null);
  assert.deepEqual(env.clicks, ["GiftWaitingButton", "OpenGiftCard", "Open gift", "Close", "FeedClose"]);
});

test("tickPlayerGifts send flow searches fixed Farm ID, skips non-mutual safely, and completes VIP send with confirmation", () => {
  const now = Date.UTC(2026, 11, 19, 10, 0, 0);
  const vipGame = { vip: { expiresAt: now + 86400000 } };

  // Non-VIP account never starts send task
  const nonVip = loadPlayerGifts({ now, claimEnabled: false, sendEnabled: true, targetFarm: "12345", game: () => ({}) });
  assert.equal(nonVip.tickPlayerGifts({}, []), false);
  assert.equal(nonVip.getTask(), null);

  // VIP full send flow for fixed target Farm ID 12345
  let feedOpen = false;
  let sendModal = null;
  let searchValue = "";
  let pickedRow = false;
  let confirming = false;
  let sentDone = false;

  const feedBtn = {
    label: "WorldFeedButton",
    getBoundingClientRect: () => ({ left: 20, top: 550 }),
    onClick: () => { feedOpen = true; },
  };
  const feedCloseImg = { label: "FeedClose", onClick: () => { feedOpen = false; } };
  const feedHeader = { querySelectorAll: () => [feedCloseImg] };
  const sendGiftIcon = {
    label: "SendGiftIcon",
    parentElement: feedHeader,
    onClick: () => { sendModal = makeSendModal(); },
  };
  const searchInput = {
    type: "text",
    placeholder: "Search players who follow you back",
    disabled: false,
    set value(v) { searchValue = v; },
    get value() { return searchValue; },
    dispatchEvent: () => {},
  };
  const targetRow = {
    label: "MutualRow#12345",
    textContent: "Alice #12345",
    onClick: () => { pickedRow = true; },
  };
  const scrollBox = { className: "overflow-y-auto scrollable", children: [targetRow] };
  const submitBtn = {
    label: "Send gift to Alice",
    textContent: "Send gift to Alice",
    closest: () => null,
    onClick: () => { confirming = true; },
  };
  const confirmBtn = {
    label: "ConfirmSendGift",
    textContent: "Send gift",
    onClick: () => { confirming = false; sentDone = true; },
  };
  const modalCloseBtn = {
    label: "CloseSendModal",
    onClick: () => { sendModal = null; },
  };

  function makeSendModal() {
    return {
      get textContent() {
        if (sentDone) return "Send a gift Your gift is on its way to Alice!";
        if (confirming) return "Would you like to send a gift to Alice? Send gift";
        return "Send a gift";
      },
      querySelectorAll: sel => {
        if (sel === "input") return [searchInput];
        if (sel === "div") return searchValue === "12345" ? [scrollBox] : [];
        if (sel.includes("button")) return pickedRow && !confirming && !sentDone ? [submitBtn] : [];
        return [];
      },
    };
  }

  const env = loadPlayerGifts({
    now,
    claimEnabled: false,
    sendEnabled: true,
    targetFarm: "12345",
    ownerId: 999,
    game: () => vipGame,
    snapshot: () => ({ blocked: false, dialogs: sendModal ? [sendModal] : [] }),
    querySelectorAll: sel => {
      if (sel.includes("expression_chat")) return [feedBtn];
      if (sel.includes('alt="Send a gift"')) return feedOpen ? [sendGiftIcon] : [];
      return [];
    },
    powerButton: (dlg, text) => {
      if (text === "Send gift" && confirming) return confirmBtn;
      return null;
    },
    closeBtn: () => modalCloseBtn,
  });

  // 1: openFeed
  assert.equal(env.tickPlayerGifts(vipGame, []), true);
  assert.equal(env.getTask().stage, "openSend");
  // 2: openSend
  assert.equal(env.tickPlayerGifts(null, []), true);
  assert.equal(env.getTask().stage, "search");
  // 3: search types "12345"
  assert.equal(env.tickPlayerGifts(null, []), true);
  assert.equal(searchValue, "12345");
  assert.equal(env.getTask().stage, "pick");
  // 4: pick after 600ms settle
  env.advance(650);
  assert.equal(env.tickPlayerGifts(null, []), true);
  assert.equal(env.getTask().stage, "send");
  // 5: send clicks "Send gift to Alice"
  assert.equal(env.tickPlayerGifts(null, []), true);
  assert.equal(env.getTask().stage, "confirm");
  // 6: confirm clicks "Send gift" in ConfirmationModal
  assert.equal(env.tickPlayerGifts(null, []), true);
  assert.equal(env.getTask().stage, "verify");
  // 7: verify sees "Your gift is on its way" -> closeSend
  assert.equal(env.tickPlayerGifts(null, []), true);
  assert.equal(env.getTask().stage, "closeSend");
  assert.equal(env.hasGiftSentToday(999, "2026-12-19"), true);
  // 8: closeSend -> closeFeed
  assert.equal(env.tickPlayerGifts(null, []), true);
  assert.equal(env.getTask().stage, "closeFeed");
  // 9: closeFeed finishes
  assert.equal(env.tickPlayerGifts(null, []), false);
  assert.equal(env.getTask(), null);
  assert.deepEqual(env.clicks, [
    "WorldFeedButton", "SendGiftIcon", "MutualRow#12345",
    "Send gift to Alice", "ConfirmSendGift", "CloseSendModal", "FeedClose",
  ]);
});

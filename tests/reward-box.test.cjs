const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "..", "sunflower_land_auto_farmer.js"), "utf8");
const start = source.indexOf("  const AIRDROP_TIMEOUT_MS =");
const end = source.indexOf("  function tick() {", start);
assert.ok(start > 0 && end > start, "reward-box module slice must exist in bundled script");
const moduleBody = source.slice(start, end);

function loadRewardBox(overrides = {}) {
  const logs = [];
  const clicks = [];
  const phaserOpens = [];
  let clock = overrides.now ?? Date.UTC(2026, 11, 24, 5, 0, 0);
  const RealDate = Date;
  const MockDate = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [clock])); }
    static now() { return clock; }
    static UTC(...args) { return RealDate.UTC(...args); }
  };

  let currentGame = overrides.game ?? { airdrops: [] };
  const deps = {
    Date: MockDate,
    Math,
    location: { hash: overrides.hash || "#/" },
    activeKind: null, pending: null, preparedTarget: null, itemSelection: null,
    saving: null, power: null, henTask: null, compostTask: null, honeyTask: null,
    seedBuyTask: null, axeRestockTask: null, saltTask: null, cookingTask: null,
    flowerPlantTask: null, socialTask: null, giantFruitTask: null, saltNodeTask: null,
    craftingTask: null, deliveryTask: null, dailyRewardTask: null, giftTask: null,
    running: true,
    uiEl: id => {
      if (id === "auto-reward-box") return { checked: overrides.enabled ?? true };
      return { checked: false, value: "" };
    },
    errorDialogSnapshot: () => overrides.snapshot ? overrides.snapshot() : ({ blocked: false, dialogs: [] }),
    fibers: () => [],
    reactRoot: () => null,
    phaserScene: () => overrides.scene ?? ({ location: "farm" }),
    gameContext: () => ({
      gameService: {
        getSnapshot: () => ({
          matches: s => s === (overrides.machineState || "playing"),
          context: {
            farmId: overrides.farmId ?? 12345,
            visitorId: overrides.visitorId,
            state: currentGame,
          },
        }),
      },
    }),
    openPhaserModal: (nodes, name, data) => {
      phaserOpens.push({ name, data });
      if (overrides.onOpenPhaser) return overrides.onOpenPhaser(name, data);
      return overrides.phaserOpenResult ?? true;
    },
    document: overrides.document || { querySelectorAll: () => [] },
    visible: () => true,
    clickableElement: el => el,
    hitPoint: el => el ? ({ hit: el, x: 100, y: 100 }) : null,
    simClick: (pt, dlg, guard) => {
      if (guard && !guard()) return false;
      clicks.push({ pt, dlg });
      if (overrides.onClick) overrides.onClick(pt, dlg);
      return true;
    },
    powerButton: (root, text) => overrides.powerButton ? overrides.powerButton(root, text) : null,
    powerCloseButton: root => overrides.powerCloseButton ? overrides.powerCloseButton(root) : null,
    workbenchCloseButton: root => overrides.workbenchCloseButton ? overrides.workbenchCloseButton(root) : null,
    taskGuardCaptcha: (task, blocked, now) => {
      if (blocked) { task.at = now; task.captchaInterrupted = true; return true; }
      return false;
    },
    taskEvaluateTimeout: (task, now, opts) => ({
      action: now - task.at > (opts?.timeoutMs || 20000) ? "recover" : "none",
    }),
    taskAdvance: (task, stage, now) => { task.stage = stage; task.at = now; },
    log: (msg, level = "info") => logs.push({ msg, level }),
  };

  const fn = new Function(
    ...Object.keys(deps),
    `${moduleBody}
    return {
      isNegativeAirdrop,
      collectClaimableMapAirdrops,
      pickAirdropBetweenDelay,
      recordRewardBoxFailure,
      tickRewardBox,
      getState: () => ({ rewardBoxTask, rewardBoxNextCheck, rewardBoxFailCount }),
    };`
  );
  const api = fn(...Object.values(deps));
  return {
    ...api,
    logs,
    clicks,
    phaserOpens,
    advance: ms => { clock += ms; },
    setGame: g => { currentGame = g; },
  };
}

test("isNegativeAirdrop & collectClaimableMapAirdrops filter coordinates and skip negative airdrops", () => {
  const ctx = loadRewardBox();
  const game = {
    airdrops: [
      { id: "ok-1", coordinates: { x: 1, y: 2 }, items: { Gold: 2 }, coins: 50 },
      { id: "no-coord", items: { Gold: 1 } },
      { id: "neg-item", coordinates: { x: 2, y: 2 }, items: { Wood: -5 } },
      { id: "neg-coins", coordinates: { x: 3, y: 2 }, coins: -10 },
      { id: "ok-2", coordinates: { x: 4, y: 2 }, sfl: 1 },
    ],
  };
  assert.equal(ctx.isNegativeAirdrop(game.airdrops[0]), false);
  assert.equal(ctx.isNegativeAirdrop(game.airdrops[2]), true);
  assert.equal(ctx.isNegativeAirdrop(game.airdrops[3]), true);

  const list = ctx.collectClaimableMapAirdrops(game);
  assert.deepEqual(list.map(a => a.id), ["ok-1", "ok-2"]);

  const skipped = new Set(["ok-1"]);
  assert.deepEqual(ctx.collectClaimableMapAirdrops(game, skipped).map(a => a.id), ["ok-2"]);
});

test("tickRewardBox completes full Phaser open -> Claim -> verify -> close flow for multiple airdrops", () => {
  let dialogs = [];
  const claimBtn = { textContent: "Claim" };
  const closeBtn = { textContent: "Close" };
  const modal = { id: "airdrop-modal" };
  let game = {
    airdrops: [
      { id: "drop-1", coordinates: { x: 1, y: 1 }, items: { Wood: 5 } },
      { id: "drop-2", coordinates: { x: 2, y: 1 }, items: { Stone: 3 } },
    ],
  };

  const ctx = loadRewardBox({
    game,
    snapshot: () => ({ blocked: false, dialogs }),
    onOpenPhaser: () => { dialogs = [modal]; return true; },
    powerButton: (root, text) => {
      if (root === modal && text === "Claim") return claimBtn;
      if (root === modal && text === "Close") return closeBtn;
      return null;
    },
    onClick: pt => {
      if (pt.hit === claimBtn) {
        game = { airdrops: game.airdrops.slice(1) };
        ctx.setGame(game);
      } else if (pt.hit === closeBtn) {
        dialogs = [];
      }
    },
  });

  // Tick 1: starts task and opens drop-1 via Phaser
  assert.equal(ctx.tickRewardBox(game, []), true);
  assert.equal(ctx.phaserOpens.length, 1);
  assert.deepEqual(ctx.phaserOpens[0], { name: "airdrop", data: { id: "drop-1" } });
  assert.equal(ctx.getState().rewardBoxTask.stage, "claim");

  // Tick 2: clicks Claim
  assert.equal(ctx.tickRewardBox(null, []), true);
  assert.equal(ctx.getState().rewardBoxTask.stage, "verify");

  // Tick 3: verifies drop-1 gone -> transitions to close
  assert.equal(ctx.tickRewardBox(null, []), true);
  assert.equal(ctx.getState().rewardBoxTask.stage, "close");

  // Tick 4: clicks Close -> dialogs empty
  assert.equal(ctx.tickRewardBox(null, []), true);
  // Tick 5: sees dialog closed -> clears task & sets between-delay
  assert.equal(ctx.tickRewardBox(null, []), true);
  assert.equal(ctx.getState().rewardBoxTask, null);

  // Before jitter elapsed, does not open drop-2 yet
  assert.equal(ctx.tickRewardBox(game, []), false);

  // After 3.5s, opens drop-2
  ctx.advance(3500);
  assert.equal(ctx.tickRewardBox(game, []), true);
  assert.equal(ctx.phaserOpens.length, 2);
  assert.deepEqual(ctx.phaserOpens[1], { name: "airdrop", data: { id: "drop-2" } });
});

test("tickRewardBox falls back to DOM treasure_chest click when Phaser open fails", () => {
  const chestImg = {
    getAttribute: () => "treasure_chest.png",
    closest: () => null,
  };
  const game = { airdrops: [{ id: "dom-drop", coordinates: { x: 0, y: 0 }, coins: 100 }] };
  const ctx = loadRewardBox({
    game,
    phaserOpenResult: false,
    document: { querySelectorAll: () => [chestImg] },
  });
  assert.equal(ctx.tickRewardBox(game, []), true);
  assert.equal(ctx.clicks.length, 1);
  assert.equal(ctx.clicks[0].pt.hit, chestImg);
  assert.equal(ctx.getState().rewardBoxTask.stage, "claim");
});

test("tickRewardBox pauses timer on CAPTCHA and closes modal + backs off 5m after 3 timeouts", () => {
  let blocked = false;
  const modal = { id: "stuck-modal" };
  const closeBtn = { textContent: "Close" };
  let dialogs = [modal];
  const game = { airdrops: [{ id: "stuck-1", coordinates: { x: 1, y: 1 }, coins: 10 }] };

  const ctx = loadRewardBox({
    game,
    snapshot: () => ({ blocked, dialogs }),
    powerCloseButton: () => closeBtn,
    onOpenPhaser: () => { dialogs = [modal]; return true; },
  });

  // Start with empty dialogs then open sets modal
  dialogs = [];
  assert.equal(ctx.tickRewardBox(game, []), true);
  assert.equal(ctx.getState().rewardBoxTask.stage, "claim");

  // CAPTCHA appears at +15s -> freezes task.at
  ctx.advance(15000);
  blocked = true;
  assert.equal(ctx.tickRewardBox(null, []), true);
  blocked = false;
  // +15s after CAPTCHA cleared -> still within 20s timeout
  ctx.advance(15000);
  assert.equal(ctx.tickRewardBox(null, []), true);
  assert.ok(ctx.getState().rewardBoxTask !== null);

  // +6s more (> 20s since CAPTCHA cleared) -> timeout 1, closes modal, retries in 15s
  ctx.advance(6000);
  assert.equal(ctx.tickRewardBox(null, []), false);
  assert.equal(ctx.getState().rewardBoxTask, null);
  assert.equal(ctx.getState().rewardBoxFailCount, 1);
  assert.equal(ctx.clicks.some(c => c.pt.hit === closeBtn), true);

  // Trigger 2 more failures -> 3rd triggers 5-minute backoff
  for (let i = 0; i < 2; i++) {
    dialogs = [];
    ctx.advance(16000);
    assert.equal(ctx.tickRewardBox(game, []), true);
    ctx.advance(21000);
    assert.equal(ctx.tickRewardBox(null, []), false);
  }
  assert.equal(ctx.getState().rewardBoxFailCount, 0);
  assert.ok(ctx.logs.some(l => /giãn cách 5 phút/.test(l.msg)));
});

test("tickRewardBox does not run when #auto-reward-box is unchecked or when visiting", () => {
  const game = { airdrops: [{ id: "drop-x", coordinates: { x: 1, y: 1 }, coins: 5 }] };
  const disabled = loadRewardBox({ game, enabled: false });
  assert.equal(disabled.tickRewardBox(game, []), false);
  assert.equal(disabled.phaserOpens.length, 0);

  const visiting = loadRewardBox({ game, enabled: true, visitorId: 777, hash: "#/visit/777" });
  assert.equal(visiting.tickRewardBox(game, []), false);
  assert.equal(visiting.phaserOpens.length, 0);
});

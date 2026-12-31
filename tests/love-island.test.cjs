const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "..", "sunflower_land_auto_farmer.js"), "utf8");
const start = source.indexOf("  const LOVE_ISLAND_VISIT_LIMIT_MS =");
const end = source.indexOf("  const DAILY_REWARD_LEVEL_3_XP =", start);
assert.ok(start > 0 && end > start, "love-island module slice must exist in bundled script");
const moduleBody = source.slice(start, end);

function makeCursorKeys() {
  return {
    left: { isDown: false },
    right: { isDown: false },
    up: { isDown: false },
    down: { isDown: false },
  };
}

function loadLoveIsland(overrides = {}) {
  const logs = [];
  const gameEvents = [];
  const mmoEvents = [];
  const navCalls = [];
  const storage = new Map();
  let clock = overrides.now ?? Date.UTC(2026, 11, 28, 12, 0, 0); // Monday UTC -> love_boulder
  const RealDate = Date;
  const MockDate = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [clock])); }
    static now() { return clock; }
    static UTC(...args) { return RealDate.UTC(...args); }
  };

  let currentGame = overrides.game ?? {
    floatingIsland: {
      schedule: [{ startAt: clock - 60000, endAt: clock + 3600000 }],
      prizeClaims: [],
    },
    inventory: {},
    rewardBoxes: {},
  };
  let currentHash = overrides.hash ?? "#/";
  let currentState = overrides.state ?? "playing";
  let currentDialogSnap = overrides.dialogSnap ?? { blocked: false, dialogs: [], allDialogs: [], hasCaptchaEl: false };
  let currentMmoState = overrides.mmoState ?? "joined";
  let currentServerId = overrides.serverId ?? "sunflorea_bliss";
  let currentServers = overrides.servers ?? [
    { id: "sunflorea_bliss", name: "Bliss", population: 20, purpose: "Chill & Chat" },
    { id: "sunflorea_dream", name: "Dream", population: 90, purpose: "Chill & Chat" },
    { id: "sunflorea_oasis", name: "Bumpkin Bazaar", population: 125, purpose: "Trading" },
  ];
  let currentScene = overrides.scene ?? null;
  let hasFarmBridge = overrides.hasFarmBridge ?? true;
  let enabledIsland = overrides.enabled ?? true;
  let enabledBox = overrides.boxEnabled ?? true;

  const locationObj = {
    get hash() { return currentHash; },
    set hash(v) { currentHash = String(v); },
    get href() { return `https://sunflower-land.com/play/${currentHash}`; },
  };

  const gameService = {
    getSnapshot: () => ({
      matches: s => s === currentState,
      context: {
        farmId: overrides.farmId ?? 1001,
        visitorId: overrides.visitorId,
        state: currentGame,
      },
    }),
    send: ev => {
      gameEvents.push(ev);
      if (typeof overrides.onGameSend === "function") overrides.onGameSend(ev, currentGame);
    },
  };

  const mmoService = {
    getSnapshot: () => ({
      matches: s => s === currentMmoState,
      context: {
        serverId: currentServerId,
        availableServers: currentServers,
      },
    }),
    send: ev => {
      mmoEvents.push(ev);
      if (typeof overrides.onMmoSend === "function") overrides.onMmoSend(ev);
    },
  };

  const makeNodes = () => {
    const nodes = [];
    if (currentScene) {
      nodes.push({
        memoizedProps: { mmoService },
        memoizedState: {
          memoizedState: {
            current: {
              scene: {
                getScene: key => (key === "love_island" ? currentScene : null),
              },
            },
          },
          next: null,
        },
      });
    } else {
      nodes.push({ memoizedProps: { mmoService }, memoizedState: null });
    }
    return nodes;
  };

  const deps = {
    Date: MockDate,
    Math,
    location: locationObj,
    initialURL: overrides.initialURL ?? "https://sunflower-land.com/play/",
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
    },
    activeKind: null, pending: null, preparedTarget: null, itemSelection: null,
    saving: null, power: null, henTask: null, compostTask: null, honeyTask: null,
    seedBuyTask: null, axeRestockTask: null, saltTask: null, cookingTask: null,
    flowerPlantTask: null, socialTask: null, giantFruitTask: null, saltNodeTask: null,
    woodRow: null, craftingTask: null, deliveryTask: null, dailyRewardTask: null,
    giftTask: null, rewardBoxTask: null,
    running: true,
    uiEl: id => {
      if (id === "auto-love-island") return { checked: enabledIsland };
      if (id === "auto-reward-box") return { checked: enabledBox };
      return { checked: false };
    },
    errorDialogSnapshot: () => currentDialogSnap,
    fibers: () => makeNodes(),
    reactRoot: () => ({}),
    findBodyFiber: () => null,
    gameContext: () => ({ gameService }),
    phaserScene: () => (currentHash === "#/" ? { location: "farm" } : null),
    gameBridge: () => (hasFarmBridge && currentHash === "#/"
      ? {
        navigateTo: target => {
          navCalls.push(target);
          currentHash = `#${target}`;
        },
      }
      : null),
    powerButton: (dialog, label) => dialog?.buttons?.[label] || null,
    powerCloseButton: dialog => dialog?.closeBtn || null,
    hitPoint: el => (el ? { x: 10, y: 10, hit: el } : null),
    simClick: (pt, dialog) => {
      if (dialog?.onClick) dialog.onClick(pt.hit);
      return true;
    },
    log: (msg, level) => logs.push({ msg, level }),
  };

  const fn = new Function(
    ...Object.keys(deps),
    `${moduleBody};
    return {
      LOVE_ISLAND_VISIT_LIMIT_MS,
      LOVE_ISLAND_RETRY_COOLDOWN_MS,
      LOVE_ISLAND_BOULDER_HIT_INTERVAL_MS,
      LOVE_ISLAND_BOULDER_SPOT,
      LOVE_ISLAND_BOULDER_STAND,
      getActiveLoveIslandSchedule,
      loveIslandDailyCrowdGame,
      loveIslandDailyCentrePuzzle,
      getLoveIslandClaimsToday,
      loveIslandPendingGames,
      shouldSwitchLoveIslandServer,
      pickBestLoveIslandServer,
      computeLoveIslandWalkKeys,
      isLoveIslandTileWalkable,
      findLoveIslandNextWaypoint,
      computeLoveIslandPathWalkKeys,
      isLoveKrakenRingOnTarget,
      pickLovePushTarget,
      pickLoveButtonTarget,
      countLoveButtonsPressed,
      pickLoveBoulderButtonTarget,
      nextLoveIslandBoxAction,
      releaseLoveIslandKeys,
      tickLoveIsland,
      getTask: () => loveIslandTask,
      getNextCheck: () => loveIslandNextCheck,
      setNextCheck: v => { loveIslandNextCheck = v; },
      getInitialURL: () => initialURL,
    };`
  );

  const api = fn(...Object.values(deps));
  return {
    ...api,
    logs,
    gameEvents,
    mmoEvents,
    navCalls,
    storage,
    setClock: ms => { clock = ms; },
    advance: ms => { clock += ms; },
    setGame: g => { currentGame = g; },
    getGame: () => currentGame,
    setHash: h => { currentHash = h; },
    getHash: () => currentHash,
    setState: s => { currentState = s; },
    setDialogSnap: s => { currentDialogSnap = s; },
    setMmoState: s => { currentMmoState = s; },
    setServerId: id => { currentServerId = id; },
    setServers: s => { currentServers = s; },
    setScene: s => { currentScene = s; },
    setHasFarmBridge: b => { hasFarmBridge = b; },
    setEnabled: b => { enabledIsland = b; },
    setBoxEnabled: b => { enabledBox = b; },
  };
}

test("011-US1: schedule, UTC daily rotation, claims filter, and Crowd -> Centre priority order", () => {
  const ctx = loadLoveIsland();
  const mon = Date.UTC(2026, 11, 28, 12, 0, 0); // Monday (1) -> love_boulder
  const tue = Date.UTC(2026, 11, 29, 12, 0, 0); // Tuesday (2) -> love_kraken
  const wed = Date.UTC(2026, 11, 30, 12, 0, 0); // Wednesday (3) -> love_boulder
  const sun = Date.UTC(2026, 11, 27, 12, 0, 0); // Sunday (0) -> love_kraken

  assert.equal(ctx.loveIslandDailyCrowdGame(sun), "love_kraken");
  assert.equal(ctx.loveIslandDailyCrowdGame(mon), "love_boulder");
  assert.equal(ctx.loveIslandDailyCrowdGame(tue), "love_kraken");
  assert.equal(ctx.loveIslandDailyCrowdGame(wed), "love_boulder");

  // Centre puzzle strictly alternates between consecutive UTC days
  const c1 = ctx.loveIslandDailyCentrePuzzle(mon);
  const c2 = ctx.loveIslandDailyCentrePuzzle(tue);
  assert.ok(["love_push", "love_buttons"].includes(c1));
  assert.notEqual(c1, c2);

  // Schedule active check
  const game = {
    floatingIsland: {
      schedule: [{ startAt: mon - 1000, endAt: mon + 1000 }],
      prizeClaims: [
        { claimedAt: mon - 86400000, amount: 0, game: "love_boulder" }, // yesterday UTC -> ignored
      ],
    },
  };
  assert.ok(ctx.getActiveLoveIslandSchedule(game, mon));
  assert.equal(ctx.getActiveLoveIslandSchedule(game, mon + 2000), null);
  assert.deepEqual(ctx.loveIslandPendingGames(game, mon), ["love_boulder", c1]);

  // Claiming crowd game leaves only centre puzzle
  game.floatingIsland.prizeClaims.push({ claimedAt: mon, amount: 0, game: "love_boulder" });
  assert.deepEqual(ctx.loveIslandPendingGames(game, mon), [c1]);

  // Claiming both returns empty
  game.floatingIsland.prizeClaims.push({ claimedAt: mon, amount: 0, game: c1 });
  assert.deepEqual(ctx.loveIslandPendingGames(game, mon), []);
});

test("011-US1: Love Boulder walks into reach, hits at 1 hit / 300ms, and claims in 5s window", () => {
  const keys = makeCursorKeys();
  let hits = 0;
  let claims = 0;
  const now0 = Date.UTC(2026, 11, 28, 12, 0, 0); // Monday -> love_boulder
  let round = { roundId: 7, hits: 10000, hitsRemaining: 500, broken: false, respawnAt: 0 };
  const player = { x: 500, y: 500, body: { center: { x: 500, y: 500 } } };
  const scene = {
    sys: { isActive: () => true },
    currentPlayer: player,
    cursorKeys: keys,
    playerEntities: { a: {}, b: {}, c: {}, d: {}, e: {} },
    getBoulderRound: () => round,
    hitBoulder: () => { hits++; },
    claimBoulderReward: () => { claims++; },
  };
  const ctx = loadLoveIsland({ now: now0, scene });

  // Farm -> navigate -> wait_scene -> play
  assert.equal(ctx.tickLoveIsland(ctx.getGame()), true);
  assert.equal(ctx.navCalls[0], "/world/love_island");
  assert.equal(ctx.tickLoveIsland(), true); // navigate -> wait_scene
  assert.equal(ctx.tickLoveIsland(), true); // wait_scene -> play

  // Too far from boulder -> walks toward LOVE_ISLAND_BOULDER_STAND
  assert.equal(ctx.tickLoveIsland(), true);
  assert.equal(keys.right.isDown, true);
  assert.equal(keys.up.isDown, true);
  assert.equal(hits, 0);

  // Move player within reach -> releases keys & hits immediately
  player.body.center = { x: 620, y: 392 };
  assert.equal(ctx.tickLoveIsland(), true);
  assert.equal(keys.right.isDown, false);
  assert.equal(hits, 1);

  // +150ms: must NOT hit yet (enforces 300ms interval)
  ctx.advance(150);
  assert.equal(ctx.tickLoveIsland(), true);
  assert.equal(hits, 1);

  // +150ms (total 300ms): hits again
  ctx.advance(150);
  assert.equal(ctx.tickLoveIsland(), true);
  assert.equal(hits, 2);

  // Boulder breaks -> claims within 5s window
  round = { roundId: 7, hits: 10000, hitsRemaining: 0, broken: true, respawnAt: now0 + 5300 };
  ctx.advance(100);
  assert.equal(ctx.tickLoveIsland(), true);
  assert.equal(claims, 1);
});

test("011-US1: Love Kraken ring targeting & key release during krakenWalk", () => {
  const ctx = loadLoveIsland();
  assert.equal(ctx.isLoveKrakenRingOnTarget({ angle: 90, zoneAngle: 100 }), true);
  assert.equal(ctx.isLoveKrakenRingOnTarget({ angle: 355, zoneAngle: 5 }), true); // wrap-around 10 deg
  assert.equal(ctx.isLoveKrakenRingOnTarget({ angle: 0, zoneAngle: 30 }), false);

  const keys = makeCursorKeys();
  keys.left.isDown = true;
  let casts = 0;
  let ring = { angle: 120, zoneAngle: 10 }; // off target
  const tue = Date.UTC(2026, 11, 29, 12, 0, 0); // Tuesday -> love_kraken
  const scene = {
    sys: { isActive: () => true },
    currentPlayer: { x: 350, y: 560, isFishing: true, body: { center: { x: 350, y: 560 } } },
    cursorKeys: keys,
    playerEntities: { a: {}, b: {}, c: {} },
    krakenWalk: true,
    krakenCasting: false,
    getKrakenRound: () => ({ roundId: 3, health: 100, progress: 20, caught: false }),
    getKrakenRing: () => ring,
    castOrReelKraken: () => { casts++; },
  };
  const krakenCtx = loadLoveIsland({ now: tue, scene });
  krakenCtx.tickLoveIsland(krakenCtx.getGame()); // navigate
  krakenCtx.tickLoveIsland(); // wait_scene
  krakenCtx.tickLoveIsland(); // play
  krakenCtx.tickLoveIsland(); // walking -> releases keys, does not cast
  assert.equal(keys.left.isDown, false);
  assert.equal(casts, 0);

  // Finished walk, casting, off target -> does not reel
  scene.krakenWalk = false;
  scene.krakenCasting = true;
  krakenCtx.tickLoveIsland();
  assert.equal(casts, 0);

  // Ring enters target -> reels!
  ring = { angle: 15, zoneAngle: 10 };
  krakenCtx.tickLoveIsland();
  assert.equal(casts, 1);
  assert.equal(krakenCtx.getTask().pendingDelayMs, 100);
});

test("011-US2: Lover's Push & Love Buttons target selection, early exit on 2/2 done, and 5m timeout + 5m cooldown", () => {
  const ctx = loadLoveIsland();

  // Lover's Push prefers boulder with highest crowd push count
  const pushRound = {
    boulders: [{ x: 30, y: 30 }, { x: 40, y: 34 }],
    sunk: [false, false],
    pushes: [{ north: 0, east: 1, south: 0, west: 0 }, { north: 0, east: 0, south: 0, west: 4 }],
  };
  const pushTarget = ctx.pickLovePushTarget(pushRound, { x: 500, y: 500 });
  assert.equal(pushTarget.boulder, 1);
  assert.equal(pushTarget.direction, "west");
  assert.equal(pushTarget.pushKeys.left, true);
  // Approach position is 1 tile east of boulder 1 (40*16+8 + 16 = 664)
  assert.equal(pushTarget.approachPos.x, 664);

  // Love Buttons picks nearest unoccupied button
  const btnRound = {
    buttons: [{ x: 10, y: 10 }, { x: 12, y: 10 }, { x: 30, y: 30 }],
    standing: { "999": 0 }, // button 0 occupied by another player
  };
  const btnTarget = ctx.pickLoveButtonTarget(btnRound, { x: 168, y: 168 }, 1001);
  assert.equal(btnTarget.index, 1);
  assert.deepEqual(btnTarget.targetPos, { x: 12 * 16 + 8, y: 10 * 16 + 8 });

  // Early return when both daily games are claimed
  const mon = Date.UTC(2026, 11, 28, 12, 0, 0);
  const centre = ctx.loveIslandDailyCentrePuzzle(mon);
  const scene = {
    sys: { isActive: () => true },
    currentPlayer: { x: 620, y: 392, body: { center: { x: 620, y: 392 } } },
    cursorKeys: makeCursorKeys(),
    playerEntities: { a: {}, b: {}, c: {}, d: {}, e: {} },
    getBoulderRound: () => ({ roundId: 1, hits: 100, hitsRemaining: 50, broken: false }),
  };
  const runCtx = loadLoveIsland({ now: mon, scene });
  runCtx.tickLoveIsland(runCtx.getGame()); // navigate
  runCtx.tickLoveIsland(); // wait_scene
  runCtx.tickLoveIsland(); // play
  assert.equal(runCtx.getTask().stage, "play");

  // Mark both games claimed -> immediately transitions to return_farm & finishes back on farm
  runCtx.getGame().floatingIsland.prizeClaims.push(
    { claimedAt: mon, amount: 0, game: "love_boulder" },
    { claimedAt: mon, amount: 0, game: centre }
  );
  runCtx.tickLoveIsland(); // switches to return_farm & sets location.hash = "#/"
  assert.equal(runCtx.getHash(), "#/");
  assert.equal(runCtx.tickLoveIsland(), false); // completes return_farm
  assert.equal(runCtx.getTask(), null);
  // Will not re-enter same UTC day
  assert.equal(runCtx.tickLoveIsland(runCtx.getGame()), false);

  // 5-minute visit limit -> returns to farm with 5-minute retry cooldown
  const timeoutCtx = loadLoveIsland({ now: mon, scene });
  timeoutCtx.tickLoveIsland(timeoutCtx.getGame()); // navigate
  timeoutCtx.tickLoveIsland(); // wait_scene
  timeoutCtx.tickLoveIsland(); // play
  timeoutCtx.advance(300000); // 5 minutes elapsed
  timeoutCtx.tickLoveIsland(); // triggers return_farm + sets cooldown
  assert.equal(timeoutCtx.getHash(), "#/");
  assert.equal(timeoutCtx.tickLoveIsland(), false); // completes return_farm
  assert.equal(timeoutCtx.getNextCheck(), mon + 600000);
  // Blocked during 5m cooldown
  timeoutCtx.advance(299000);
  assert.equal(timeoutCtx.tickLoveIsland(timeoutCtx.getGame()), false);
});

test("011-US3: low-population server switching picks #1 or #2 non-full server and prevents loops", () => {
  const ctx = loadLoveIsland();
  assert.equal(ctx.shouldSwitchLoveIslandServer("love_push", 4, 0), true);
  assert.equal(ctx.shouldSwitchLoveIslandServer("love_push", 5, 0), false);
  assert.equal(ctx.shouldSwitchLoveIslandServer("love_buttons", 14, 0), true);
  assert.equal(ctx.shouldSwitchLoveIslandServer("love_buttons", 15, 0), false);
  assert.equal(ctx.shouldSwitchLoveIslandServer("love_boulder", 1, 0), true);
  assert.equal(ctx.shouldSwitchLoveIslandServer("love_boulder", 2, 15000), true);
  assert.equal(ctx.shouldSwitchLoveIslandServer("love_boulder", 2, 5000), false);

  const servers = [
    { id: "s_full", name: "Full", population: 125 },
    { id: "s_top1", name: "Top 1", population: 110 },
    { id: "s_top2", name: "Top 2", population: 85 },
    { id: "s_cur", name: "Current", population: 3 },
  ];
  const tried = new Set(["s_cur"]);

  // Skips full (125), picks #1 non-full (s_top1)
  const first = ctx.pickBestLoveIslandServer(servers, "s_cur", 3, tried, 125);
  assert.equal(first.id, "s_top1");

  // Once s_top1 is tried, picks #2 non-full (s_top2)
  tried.add("s_top1");
  const second = ctx.pickBestLoveIslandServer(servers, "s_top1", 3, tried, 125);
  assert.equal(second.id, "s_top2");

  // Once s_top2 is also tried, returns null (no loop)
  tried.add("s_top2");
  assert.equal(ctx.pickBestLoveIslandServer(servers, "s_top2", 3, tried, 125), null);

  // Live switch_server flow saves mmo_server & dispatches CHANGE_SERVER
  const mon = Date.UTC(2026, 11, 28, 12, 0, 0);
  const scene = {
    sys: { isActive: () => true },
    currentPlayer: { x: 620, y: 392, body: { center: { x: 620, y: 392 } } },
    cursorKeys: makeCursorKeys(),
    playerEntities: {}, // only 1 player -> low pop for love_boulder
    getBoulderRound: () => ({ roundId: 1, hits: 100, hitsRemaining: 50, broken: false }),
  };
  const swCtx = loadLoveIsland({
    now: mon,
    scene,
    serverId: "s_cur",
    servers,
  });
  swCtx.tickLoveIsland(swCtx.getGame()); // navigate
  swCtx.tickLoveIsland(); // wait_scene
  swCtx.tickLoveIsland(); // play
  swCtx.advance(5000); // server check interval
  swCtx.tickLoveIsland(); // switches to s_top1
  assert.equal(swCtx.getTask().stage, "switch_server");
  assert.equal(swCtx.storage.get("mmo_server"), "s_top1");
  assert.deepEqual(swCtx.mmoEvents[0], { type: "CHANGE_SERVER", serverId: "s_top1" });
});

test("011-US4: opens Bronze Love Box / Bronze Food Box immediately on Love Island with 2s throttle", () => {
  const mon = Date.UTC(2026, 11, 28, 12, 0, 0);
  const scene = {
    sys: { isActive: () => true },
    currentPlayer: { x: 620, y: 392, body: { center: { x: 620, y: 392 } } },
    cursorKeys: makeCursorKeys(),
    playerEntities: { a: {}, b: {}, c: {}, d: {}, e: {} },
    getBoulderRound: () => ({ roundId: 1, hits: 100, hitsRemaining: 50, broken: false }),
  };
  const ctx = loadLoveIsland({
    now: mon,
    scene,
    onGameSend: (ev, game) => {
      if (ev.type === "rewardBox.opened") {
        game.inventory[ev.name] = 0;
        game.rewardBoxes[ev.name] = { spunAt: mon };
      } else if (ev.type === "rewardBox.acknowledged") {
        delete game.rewardBoxes[ev.name];
      }
    },
  });

  ctx.tickLoveIsland(ctx.getGame()); // navigate
  ctx.tickLoveIsland(); // wait_scene
  ctx.tickLoveIsland(); // play

  // Receive Bronze Love Box right on Love Island
  ctx.getGame().inventory["Bronze Love Box"] = 1;
  ctx.tickLoveIsland();
  assert.deepEqual(ctx.gameEvents.slice(0, 2), [
    { type: "rewardBox.opened", name: "Bronze Love Box" },
    { type: "SAVE" },
  ]);

  // While waiting for server reward (spunAt), does not re-open
  ctx.advance(500);
  ctx.tickLoveIsland();
  assert.equal(ctx.gameEvents.length, 2);

  // Server populates reward; throttled until 2000ms after open
  ctx.getGame().rewardBoxes["Bronze Love Box"].reward = { coins: 100 };
  ctx.tickLoveIsland();
  assert.equal(ctx.gameEvents.length, 2);

  // At +2000ms total -> acknowledges & saves immediately on Love Island
  ctx.advance(1600);
  ctx.tickLoveIsland();
  assert.deepEqual(ctx.gameEvents.slice(2, 4), [
    { type: "rewardBox.acknowledged", name: "Bronze Love Box" },
    { type: "SAVE" },
  ]);
  assert.equal(ctx.getHash(), "#/world/love_island"); // still on island, no farm detour required
});

test("011-US5: CAPTCHA freezes 5-minute visit timer and releases held movement keys", () => {
  const mon = Date.UTC(2026, 11, 28, 12, 0, 0);
  const keys = makeCursorKeys();
  keys.right.isDown = true;
  const scene = {
    sys: { isActive: () => true },
    currentPlayer: { x: 500, y: 500, body: { center: { x: 500, y: 500 } } },
    cursorKeys: keys,
    playerEntities: { a: {}, b: {}, c: {}, d: {}, e: {} },
    getBoulderRound: () => ({ roundId: 1, hits: 100, hitsRemaining: 50, broken: false }),
  };
  const ctx = loadLoveIsland({ now: mon, scene });
  ctx.tickLoveIsland(ctx.getGame()); // navigate
  ctx.tickLoveIsland(); // wait_scene
  ctx.tickLoveIsland(); // play
  ctx.tickLoveIsland(); // starts walking right

  // CAPTCHA pops up at +60s and lasts 45s
  ctx.advance(60000);
  ctx.setDialogSnap({ blocked: true, dialogs: [{}], allDialogs: [{}], hasCaptchaEl: true });
  assert.equal(ctx.tickLoveIsland(), true);
  assert.equal(keys.right.isDown, false); // keys released
  assert.equal(ctx.getTask().captchaInterrupted, true);

  // Clear CAPTCHA after 45s
  ctx.advance(45000);
  ctx.setDialogSnap({ blocked: false, dialogs: [], allDialogs: [], hasCaptchaEl: false });
  ctx.tickLoveIsland();
  assert.equal(ctx.getTask().stage, "play");

  // At original +300s mark (255s active + 45s paused) -> MUST NOT time out yet
  ctx.advance(195000);
  ctx.tickLoveIsland();
  assert.equal(ctx.getTask().stage, "play");

  // At +345s total (300s active) -> NOW times out cleanly
  ctx.advance(45000);
  ctx.tickLoveIsland();
  assert.equal(ctx.getTask().stage, "return_farm");
});

test("011-pathfinding: routes around central stone pedestal from spawn and pedestal face to Love Boulder", () => {
  const ctx = loadLoveIsland();

  // Central stone pedestal tiles (37..39, 28..29) are blocked; flanks and endpoints are walkable
  for (const ty of [28, 29]) {
    for (const tx of [37, 38, 39]) {
      assert.equal(ctx.isLoveIslandTileWalkable(tx, ty), false, `Pedestal tile (${tx},${ty}) must be blocked`);
    }
    assert.equal(ctx.isLoveIslandTileWalkable(36, ty), true, `West flank (36,${ty}) must be walkable`);
    assert.equal(ctx.isLoveIslandTileWalkable(40, ty), true, `East flank (40,${ty}) must be walkable`);
  }
  assert.equal(ctx.isLoveIslandTileWalkable(38, 48), true); // spawn (608, 770)
  assert.equal(ctx.isLoveIslandTileWalkable(38, 24), true); // LOVE_ISLAND_BOULDER_STAND (620, 392)

  // Standing right under the stone pedestal (616, 488): must steer horizontally around it, NOT straight up
  const fromUnder = ctx.computeLoveIslandPathWalkKeys({ x: 616, y: 488 }, ctx.LOVE_ISLAND_BOULDER_STAND, 8);
  assert.equal(fromUnder.arrived, false);
  assert.ok(fromUnder.left || fromUnder.right, "Must move horizontally to clear stone pedestal");

  // Simulate full walk from spawn (608, 770) to LOVE_ISLAND_BOULDER_STAND (620, 392)
  const pos = { x: 608, y: 770 };
  let reached = false;
  for (let step = 0; step < 300; step++) {
    const k = ctx.computeLoveIslandPathWalkKeys(pos, ctx.LOVE_ISLAND_BOULDER_STAND, 8);
    if (k.arrived) { reached = true; break; }
    const speed = 4;
    const vx = (k.right ? 1 : 0) - (k.left ? 1 : 0);
    const vy = (k.down ? 1 : 0) - (k.up ? 1 : 0);
    const len = Math.hypot(vx, vy) || 1;
    pos.x += (vx / len) * speed;
    pos.y += (vy / len) * speed;
    const tx = Math.floor(pos.x / 16);
    const ty = Math.floor(pos.y / 16);
    assert.equal(ctx.isLoveIslandTileWalkable(tx, ty), true, `Step ${step} entered blocked tile (${tx},${ty}) at (${pos.x.toFixed(1)},${pos.y.toFixed(1)})`);
  }
  assert.equal(reached, true, `Failed to reach LOVE_ISLAND_BOULDER_STAND; ended at (${pos.x.toFixed(1)},${pos.y.toFixed(1)})`);
});

test("011-pathfinding: Lover's Push routes around dynamically blocked boulder tile and stuck guard triggers escape", () => {
  const ctx = loadLoveIsland();

  // Boulder at tile (38, 35) -> player south at (38, 36) wants north side (38, 34)
  const blocked = new Set(["38,35"]);
  const walk = ctx.computeLoveIslandPathWalkKeys({ x: 38 * 16 + 8, y: 36 * 16 + 8 }, { x: 38 * 16 + 8, y: 34 * 16 + 8 }, 8, blocked);
  assert.equal(walk.arrived, false);
  assert.ok(walk.left || walk.right, "Must step sideways around blocked push boulder tile");

  // Stuck guard: player fails to move for >= 1200ms -> emits warn log and sets unstuckUntil
  const mon = Date.UTC(2026, 11, 28, 12, 0, 0);
  const keys = makeCursorKeys();
  const scene = {
    sys: { isActive: () => true },
    currentPlayer: { x: 616, y: 488, body: { center: { x: 616, y: 488 } } },
    cursorKeys: keys,
    playerEntities: { a: {}, b: {}, c: {}, d: {} },
    getBoulderRound: () => ({ roundId: 9, hits: 100, hitsRemaining: 50, broken: false }),
  };
  const stuckCtx = loadLoveIsland({ now: mon, scene });
  stuckCtx.tickLoveIsland(stuckCtx.getGame()); // navigate
  stuckCtx.tickLoveIsland(); // wait_scene
  stuckCtx.tickLoveIsland(); // play
  stuckCtx.tickLoveIsland(); // record walkLastPos
  stuckCtx.advance(1300);
  stuckCtx.tickLoveIsland(); // triggers unstuck
  assert.ok(stuckCtx.logs.some(l => /vướng vật cản/.test(l.msg)), "Must log stuck recovery");
  assert.ok(stuckCtx.getTask().unstuckUntil > mon + 1300, "Must set unstuck window");
  assert.ok(keys.left.isDown || keys.right.isDown || keys.up.isDown || keys.down.isDown, "Must apply escape keys");
});

test("011-return-box-throttle: holds on Love Island during 2s throttle until Bronze Love Box is acknowledged", () => {
  const mon = Date.UTC(2026, 11, 28, 12, 0, 0);
  const scene = {
    sys: { isActive: () => true },
    currentPlayer: { x: 620, y: 392, body: { center: { x: 620, y: 392 } } },
    cursorKeys: makeCursorKeys(),
    playerEntities: { a: {}, b: {}, c: {}, d: {}, e: {} },
    getBoulderRound: () => ({ roundId: 1, hits: 100, hitsRemaining: 50, broken: false }),
  };
  const ctx = loadLoveIsland({
    now: mon,
    scene,
    onGameSend: (ev, g) => {
      if (ev.type === "rewardBox.opened") {
        g.inventory[ev.name] = Math.max(0, (g.inventory[ev.name] || 0) - 1);
        g.rewardBoxes[ev.name] = { spunAt: Date.now() };
      } else if (ev.type === "rewardBox.acknowledged") {
        delete g.rewardBoxes[ev.name];
      }
    },
  });
  ctx.tickLoveIsland(ctx.getGame()); // navigate
  ctx.tickLoveIsland(); // wait_scene
  ctx.tickLoveIsland(); // play

  // Both daily games now claimed AND Bronze Love Box received at the same time
  const c1 = ctx.loveIslandDailyCentrePuzzle(mon);
  ctx.getGame().floatingIsland.prizeClaims = [
    { claimedAt: mon, amount: 0, game: "love_boulder" },
    { claimedAt: mon, amount: 0, game: c1 },
  ];
  ctx.getGame().inventory["Bronze Love Box"] = 1;

  // Opens Bronze Love Box on Love Island (does NOT return to farm yet)
  ctx.tickLoveIsland();
  assert.deepEqual(ctx.gameEvents.slice(0, 2), [
    { type: "rewardBox.opened", name: "Bronze Love Box" },
    { type: "SAVE" },
  ]);
  assert.equal(ctx.getTask().stage, "play");

  // Server returns reward after 500ms (< 2000ms throttle) -> must WAIT on island, NOT beginReturn!
  ctx.advance(500);
  ctx.getGame().rewardBoxes["Bronze Love Box"].reward = { items: { "Love Charm": 100 } };
  assert.deepEqual(
    ctx.nextLoveIslandBoxAction(ctx.getGame(), mon + 500, mon),
    { type: "wait_throttle", name: "Bronze Love Box" }
  );
  ctx.tickLoveIsland();
  assert.equal(ctx.getTask().stage, "play", "Must stay on Love Island while throttled box reward is unacknowledged");
  assert.equal(ctx.gameEvents.length, 2);

  // After 2000ms total -> acknowledges & saves on Love Island
  ctx.advance(1600);
  ctx.tickLoveIsland();
  assert.deepEqual(ctx.gameEvents.slice(2, 4), [
    { type: "rewardBox.acknowledged", name: "Bronze Love Box" },
    { type: "SAVE" },
  ]);
  assert.equal(ctx.getTask().stage, "play");

  // Next tick: box is clean and both daily claims done -> NOW cleanly begins return_farm
  ctx.tickLoveIsland();
  assert.equal(ctx.getTask().stage, "return_farm");
});

test("011-return-initialURL-sync: updates initialURL on return and danger() normalizes /play/ vs /play/#/", () => {
  const mon = Date.UTC(2026, 11, 28, 12, 0, 0);
  const scene = {
    sys: { isActive: () => true },
    currentPlayer: { x: 620, y: 392, body: { center: { x: 620, y: 392 } } },
    cursorKeys: makeCursorKeys(),
    playerEntities: { a: {}, b: {}, c: {}, d: {}, e: {} },
    getBoulderRound: () => ({ roundId: 1, hits: 100, hitsRemaining: 50, broken: false }),
  };
  const ctx = loadLoveIsland({
    now: mon,
    scene,
    hash: "",
    initialURL: "https://sunflower-land.com/play/",
  });
  // Enter Love Island from /play/ (no hash)
  ctx.setHash("#/");
  ctx.tickLoveIsland(ctx.getGame()); // navigate -> #/world/love_island
  ctx.tickLoveIsland(); // wait_scene
  ctx.tickLoveIsland(); // play

  // Finish both games -> return_farm sets location.hash = "#/" -> location.href = https://sunflower-land.com/play/#/
  const c1 = ctx.loveIslandDailyCentrePuzzle(mon);
  ctx.getGame().floatingIsland.prizeClaims = [
    { claimedAt: mon, amount: 0, game: "love_boulder" },
    { claimedAt: mon, amount: 0, game: c1 },
  ];
  ctx.tickLoveIsland(); // beginReturn -> return_farm
  assert.equal(ctx.getTask().stage, "return_farm");
  ctx.tickLoveIsland(); // sends location.hash = "#/"
  assert.equal(ctx.getHash(), "#/");
  ctx.tickLoveIsland(); // bridgeReady on #/ -> completes return_farm & syncs initialURL
  assert.equal(ctx.getTask(), null);
  assert.equal(ctx.getInitialURL(), "https://sunflower-land.com/play/#/");

  // Verify danger() in bundled script normalizes trailing #/
  const dStart = source.indexOf("  function danger(");
  const dEnd = source.indexOf("  function dispatchClickEvents(", dStart);
  assert.ok(dStart > 0 && dEnd > dStart, "danger must exist in bundled script");
  const testDanger = (href, initUrl) => new Function(
    "navigator", "location", "initialURL", "errorDialogSnapshot", "DIALOG_WAIT", "power", "powerDialog",
    `${source.slice(dStart, dEnd)}; return danger();`
  )(
    { onLine: true },
    { href },
    initUrl,
    () => ({ hasCaptchaEl: false, allDialogs: [] }),
    "__WAIT__",
    null,
    () => null
  );
  assert.equal(testDanger("https://sunflower-land.com/play/#/", "https://sunflower-land.com/play/"), "");
  assert.equal(testDanger("https://sunflower-land.com/play/", "https://sunflower-land.com/play/#/"), "");
  assert.equal(testDanger("https://sunflower-land.com/play/#/world/love_island", "https://sunflower-land.com/play/"), "Game đã chuyển trang.");
  assert.equal(testDanger("https://sunflower-land.com/play/#/visit/123", "https://sunflower-land.com/play/#/"), "Game đã chuyển trang.");
});

test("015-US1: Love Boulder dual-stands on in-reach Love Button, shifts to empty button, falls back to shared, and stays put after claim", () => {
  const mon = Date.UTC(2026, 11, 28, 12, 0, 0); // Monday -> love_boulder + love_buttons
  const ctx = loadLoveIsland({ now: mon });
  assert.equal(ctx.loveIslandDailyCentrePuzzle(mon), "love_buttons");

  // Two walkable tiles within 46px of LOVE_ISLAND_BOULDER_SPOT (620, 362):
  // tile (37, 24) -> center (600, 392), dist=36.1; tile (39, 24) -> center (632, 392), dist=32.3
  // One far tile (38, 35) -> center (616, 568), dist=206 (out of reach)
  const buttons = [{ x: 37, y: 24 }, { x: 39, y: 24 }, { x: 38, y: 35 }];

  // 1) Prefers unoccupied button in reach (button 1 is occupied by farm 999 -> picks button 0)
  const pick1 = ctx.pickLoveBoulderButtonTarget({ buttons, standing: { "999": 1 }, solved: false }, { x: 620, y: 392 }, 1001);
  assert.equal(pick1.index, 0);
  assert.equal(pick1.unoccupied, true);
  assert.deepEqual(pick1.targetPos, { x: 600, y: 392 });

  // 2) Player stands on button 0, then another player shares button 0 while button 1 becomes free -> auto-shifts to button 1
  const pick2 = ctx.pickLoveBoulderButtonTarget({ buttons, standing: { "1001": 0, "888": 0 }, solved: false }, { x: 600, y: 392 }, 1001);
  assert.equal(pick2.index, 1);
  assert.equal(pick2.unoccupied, true);

  // 3) Both in-reach buttons occupied -> falls back to sharing nearest in-reach button
  const pick3 = ctx.pickLoveBoulderButtonTarget({ buttons, standing: { "888": 0, "999": 1 }, solved: false }, { x: 620, y: 392 }, 1001);
  assert.equal(pick3.index, 1);
  assert.equal(pick3.unoccupied, false);

  // 4) Live tickLoveIsland: walks onto button 0, hits boulder while on button 0, and stays put after love_buttons claimed
  const keys = makeCursorKeys();
  let hits = 0;
  const player = { x: 620, y: 392, body: { center: { x: 620, y: 392 } } };
  const btnRound = { roundId: 1, buttons, standing: { "999": 1 }, heldUntil: [], solved: false };
  const scene = {
    sys: { isActive: () => true },
    currentPlayer: player,
    cursorKeys: keys,
    playerEntities: Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`p${i}`, {}])),
    getBoulderRound: () => ({ roundId: 2, hits: 1000, hitsRemaining: 500, broken: false }),
    getButtonsRound: () => btnRound,
    hitBoulder: () => { hits++; },
  };
  const runCtx = loadLoveIsland({ now: mon, scene });
  runCtx.tickLoveIsland(runCtx.getGame()); // navigate
  runCtx.tickLoveIsland(); // wait_scene
  runCtx.tickLoveIsland(); // play
  runCtx.tickLoveIsland(); // walks left toward button 0 (600, 392)
  assert.equal(keys.left.isDown, true);

  // Arrive on button 0 -> releases keys and hits Love Boulder
  player.body.center = { x: 600, y: 392 };
  runCtx.advance(350);
  runCtx.tickLoveIsland();
  assert.equal(keys.left.isDown, false);
  assert.equal(hits >= 1, true);

  // Claim love_buttons -> stays right at (600, 392) (still in boulder reach) and keeps hitting without walking
  const prevHits = hits;
  runCtx.getGame().floatingIsland.prizeClaims.push({ claimedAt: mon, amount: 0, game: "love_buttons" });
  runCtx.advance(350);
  runCtx.tickLoveIsland();
  assert.equal(keys.left.isDown, false);
  assert.equal(keys.right.isDown, false);
  assert.equal(hits, prevHits + 1);
});

test("015-US2: opportunistic Love Buttons jump at >=20/25 with <17/25 hysteresis, never interrupting broken/caught", () => {
  const mon = Date.UTC(2026, 11, 28, 12, 0, 0); // Monday -> love_boulder + love_buttons
  const farButtons = Array.from({ length: 25 }, (_, i) => ({ x: 35 + (i % 5), y: 32 + Math.floor(i / 5) }));
  const makeStanding = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [`f${i}`, i]));

  const keys = makeCursorKeys();
  let hits = 0, claims = 0;
  let boulderRound = { roundId: 5, hits: 1000, hitsRemaining: 300, broken: false, respawnAt: 0 };
  let buttonsRound = { roundId: 9, buttons: farButtons, standing: makeStanding(19), heldUntil: [], solved: false };
  const player = { x: 620, y: 392, body: { center: { x: 620, y: 392 } } };
  const scene = {
    sys: { isActive: () => true },
    currentPlayer: player,
    cursorKeys: keys,
    playerEntities: Object.fromEntries(Array.from({ length: 22 }, (_, i) => [`p${i}`, {}])),
    getBoulderRound: () => boulderRound,
    getButtonsRound: () => buttonsRound,
    hitBoulder: () => { hits++; },
    claimBoulderReward: () => { claims++; },
  };
  const ctx = loadLoveIsland({ now: mon, scene });
  assert.equal(ctx.countLoveButtonsPressed(buttonsRound, mon), 19);

  ctx.tickLoveIsland(ctx.getGame()); // navigate
  ctx.tickLoveIsland(); // wait_scene
  ctx.tickLoveIsland(); // play

  // 19/25 -> stays on Love Boulder and hits
  ctx.tickLoveIsland();
  assert.equal(ctx.getTask().opportunisticButtons, false);
  assert.equal(hits, 1);

  // 20/25 -> switches opportunistically to Love Buttons and starts walking south
  buttonsRound.standing = makeStanding(20);
  ctx.advance(350);
  ctx.tickLoveIsland();
  assert.equal(ctx.getTask().opportunisticButtons, true);
  assert.equal(hits, 1);
  assert.ok(keys.down.isDown || keys.left.isDown || keys.right.isDown, "Must walk toward free Love Button");

  // 18/25 (within hysteresis band 17..19) -> stays in opportunisticButtons
  buttonsRound.standing = makeStanding(18);
  ctx.advance(200);
  ctx.tickLoveIsland();
  assert.equal(ctx.getTask().opportunisticButtons, true);

  // 16/25 (< 17) -> exits opportunisticButtons and returns to Love Boulder
  buttonsRound.standing = makeStanding(16);
  ctx.advance(350);
  ctx.tickLoveIsland();
  assert.equal(ctx.getTask().opportunisticButtons, false);
  assert.equal(hits, 2);

  // Broken boulder claim window -> NEVER interrupts even at 24/25
  buttonsRound.standing = makeStanding(24);
  boulderRound = { roundId: 5, hits: 1000, hitsRemaining: 0, broken: true, respawnAt: mon + 5000 };
  ctx.advance(200);
  ctx.tickLoveIsland();
  assert.equal(ctx.getTask().opportunisticButtons, false);
  assert.equal(claims, 1);
});

test("015-US3: prioritizes crowded server (>=15 players) from the start on Love Buttons days", () => {
  const mon = Date.UTC(2026, 11, 28, 12, 0, 0); // Monday -> love_boulder + love_buttons
  const ctx = loadLoveIsland({ now: mon });
  assert.equal(ctx.shouldSwitchLoveIslandServer("love_boulder", 10, 0, false), false);
  assert.equal(ctx.shouldSwitchLoveIslandServer("love_boulder", 10, 0, true), true);
  assert.equal(ctx.shouldSwitchLoveIslandServer("love_boulder", 15, 0, true), false);

  const servers = [
    { id: "s_cur", name: "Quiet", population: 6 },
    { id: "s_crowd", name: "Crowded", population: 95 },
  ];
  const scene = {
    sys: { isActive: () => true },
    currentPlayer: { x: 620, y: 392, body: { center: { x: 620, y: 392 } } },
    cursorKeys: makeCursorKeys(),
    playerEntities: { a: {}, b: {}, c: {}, d: {}, e: {} }, // 6 players total (<15)
    getBoulderRound: () => ({ roundId: 1, hits: 100, hitsRemaining: 50, broken: false }),
    getButtonsRound: () => ({ roundId: 1, buttons: [{ x: 38, y: 35 }], standing: {}, heldUntil: [], solved: false }),
  };
  const swCtx = loadLoveIsland({ now: mon, scene, serverId: "s_cur", servers });
  swCtx.tickLoveIsland(swCtx.getGame()); // navigate
  swCtx.tickLoveIsland(); // wait_scene
  swCtx.tickLoveIsland(); // play
  swCtx.advance(5000);
  swCtx.tickLoveIsland(); // switches to s_crowd because Love Buttons is pending & room < 15
  assert.equal(swCtx.getTask().stage, "switch_server");
  assert.equal(swCtx.storage.get("mmo_server"), "s_crowd");
});

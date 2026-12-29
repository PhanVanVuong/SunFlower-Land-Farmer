  const LOVE_ISLAND_VISIT_LIMIT_MS = 300000;
  const LOVE_ISLAND_RETRY_COOLDOWN_MS = 300000;
  const LOVE_ISLAND_NAVIGATE_TIMEOUT_MS = 10000;
  const LOVE_ISLAND_SCENE_WAIT_MS = 20000;
  const LOVE_ISLAND_SERVER_SWITCH_TIMEOUT_MS = 15000;
  const LOVE_ISLAND_SERVER_CHECK_INTERVAL_MS = 5000;
  const LOVE_ISLAND_RETURN_TIMEOUT_MS = 15000;
  const LOVE_ISLAND_SERVER_MAX_PLAYERS = 125;
  const LOVE_ISLAND_BOULDER_SPOT = { x: 620, y: 362 };
  const LOVE_ISLAND_BOULDER_STAND = { x: 620, y: 392 };
  const LOVE_ISLAND_BOULDER_REACH = 50;
  const LOVE_ISLAND_BOULDER_HIT_INTERVAL_MS = 300;
  const LOVE_ISLAND_KRAKEN_SPOT = { x: 306, y: 566 };
  const LOVE_ISLAND_KRAKEN_ZONE_HALF_DEG = 18;
  const LOVE_ISLAND_TILE_PX = 16;
  const LOVE_ISLAND_PUSH_PUSHERS_NEEDED = 5;
  const LOVE_ISLAND_PUSH_TARGETS = [
    { x: 37, y: 34 },
    { x: 38, y: 34 },
    { x: 37, y: 35 },
    { x: 38, y: 35 },
  ];
  const LOVE_ISLAND_PUSH_DELTAS = {
    north: { x: 0, y: -1 },
    east: { x: 1, y: 0 },
    south: { x: 0, y: 1 },
    west: { x: -1, y: 0 },
  };
  const LOVE_ISLAND_PUSH_DIRECTIONS = ["north", "east", "south", "west"];
  const LOVE_ISLAND_BUTTONS_MIN_PLAYERS = 15;
  const LOVE_ISLAND_BOX_NAMES = ["Bronze Love Box", "Bronze Food Box"];
  const LOVE_ISLAND_BOX_THROTTLE_MS = 2000;
  const LOVE_ISLAND_BOX_RESAVE_MS = 8000;
  const LOVE_ISLAND_DAILY_GAMES = {
    0: "love_kraken",
    1: "love_boulder",
    2: "love_kraken",
    3: "love_boulder",
    4: "love_boulder",
    5: "love_kraken",
    6: "love_boulder",
  };
  const LOVE_ISLAND_CENTRE_PUZZLE_ROTATION = ["love_push", "love_buttons"];
  const LOVE_ISLAND_GAME_LABELS = {
    love_boulder: "Love Boulder",
    love_kraken: "Love Kraken",
    love_push: "Lover's Push",
    love_buttons: "Love Buttons",
  };

  let loveIslandTask = null;
  let loveIslandNextCheck = 0;
  let loveIslandBoxActionAt = 0;
  let _lastLoveIslandScene = null;

  function loveIslandUtcDayKey(ms = Date.now()) {
    return new Date(ms).toISOString().slice(0, 10);
  }

  function getActiveLoveIslandSchedule(game, now = Date.now()) {
    const schedule = game?.floatingIsland?.schedule;
    if (!Array.isArray(schedule) || !schedule.length) return null;
    for (const slot of schedule) {
      if (!slot || typeof slot !== "object") continue;
      const startAt = Number(slot.startAt);
      const endAt = Number(slot.endAt);
      if (Number.isFinite(startAt) && Number.isFinite(endAt) && now >= startAt && now <= endAt) {
        return { startAt, endAt };
      }
    }
    return null;
  }

  function loveIslandDailyCrowdGame(now = Date.now()) {
    const day = new Date(now).getUTCDay();
    return LOVE_ISLAND_DAILY_GAMES[day] || "love_boulder";
  }

  function loveIslandDailyCentrePuzzle(now = Date.now()) {
    const dayIndex = Math.floor(now / 86400000);
    const idx = ((dayIndex % LOVE_ISLAND_CENTRE_PUZZLE_ROTATION.length) + LOVE_ISLAND_CENTRE_PUZZLE_ROTATION.length) %
      LOVE_ISLAND_CENTRE_PUZZLE_ROTATION.length;
    return LOVE_ISLAND_CENTRE_PUZZLE_ROTATION[idx];
  }

  function getLoveIslandClaimsToday(game, now = Date.now()) {
    const claims = game?.floatingIsland?.prizeClaims;
    if (!Array.isArray(claims) || !claims.length) return [];
    const today = loveIslandUtcDayKey(now);
    return claims.filter(claim =>
      claim && Number.isFinite(Number(claim.claimedAt)) && loveIslandUtcDayKey(Number(claim.claimedAt)) === today
    );
  }

  function loveIslandPendingGames(game, now = Date.now()) {
    const claimed = new Set(
      getLoveIslandClaimsToday(game, now).map(c => c?.game).filter(Boolean)
    );
    const ordered = [loveIslandDailyCrowdGame(now), loveIslandDailyCentrePuzzle(now)];
    return ordered.filter(g => !claimed.has(g));
  }

  function shouldSwitchLoveIslandServer(gameName, playerCount, stalledMs = 0) {
    const count = Number.isFinite(Number(playerCount)) ? Math.max(0, Math.floor(Number(playerCount))) : 0;
    const stalled = Number.isFinite(Number(stalledMs)) ? Math.max(0, Number(stalledMs)) : 0;
    if (gameName === "love_push") return count < LOVE_ISLAND_PUSH_PUSHERS_NEEDED;
    if (gameName === "love_buttons") return count < LOVE_ISLAND_BUTTONS_MIN_PLAYERS;
    if (gameName === "love_boulder" || gameName === "love_kraken") {
      return count < 2 || (count < 3 && stalled >= 15000);
    }
    return false;
  }

  function pickBestLoveIslandServer(
    servers,
    currentServerId,
    currentPopulation = 0,
    triedServers = null,
    maxPlayers = LOVE_ISLAND_SERVER_MAX_PLAYERS
  ) {
    if (!Array.isArray(servers) || !servers.length) return null;
    const curPop = Number.isFinite(Number(currentPopulation)) ? Number(currentPopulation) : 0;
    const candidates = [];
    for (let i = 0; i < servers.length; i++) {
      const s = servers[i];
      if (!s || typeof s.id !== "string" || !s.id) continue;
      if (s.id === currentServerId) continue;
      if (triedServers instanceof Set && triedServers.has(s.id)) continue;
      const pop = Number(s.population ?? 0);
      if (!Number.isFinite(pop) || pop >= maxPlayers || pop <= curPop) continue;
      candidates.push({ server: s, pop, index: i });
    }
    if (!candidates.length) return null;
    candidates.sort((a, b) => (b.pop - a.pop) || (a.index - b.index));
    return candidates[0].server;
  }

  function computeLoveIslandWalkKeys(fromPos, targetPos, arrivalPx = 8) {
    if (!fromPos || !targetPos) {
      return { left: false, right: false, up: false, down: false, arrived: true };
    }
    const dx = Number(targetPos.x) - Number(fromPos.x);
    const dy = Number(targetPos.y) - Number(fromPos.y);
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) <= arrivalPx) {
      return { left: false, right: false, up: false, down: false, arrived: true };
    }
    const dead = Math.max(4, arrivalPx * 0.5);
    return {
      left: dx < -dead,
      right: dx > dead,
      up: dy < -dead,
      down: dy > dead,
      arrived: false,
    };
  }

  function isLoveKrakenRingOnTarget(ring, toleranceDeg = LOVE_ISLAND_KRAKEN_ZONE_HALF_DEG) {
    if (!ring || !Number.isFinite(Number(ring.angle)) || !Number.isFinite(Number(ring.zoneAngle))) return false;
    const gap = Math.abs(Number(ring.angle) - Number(ring.zoneAngle)) % 360;
    const diff = Math.min(gap, 360 - gap);
    return diff <= toleranceDeg;
  }

  function lovePushDirectionKeys(direction) {
    return {
      left: direction === "west",
      right: direction === "east",
      up: direction === "north",
      down: direction === "south",
    };
  }

  function pickLovePushTarget(round, playerPos) {
    const boulders = Array.isArray(round?.boulders) ? round.boulders : [];
    const sunk = Array.isArray(round?.sunk) ? round.sunk : [];
    const pushes = Array.isArray(round?.pushes) ? round.pushes : [];
    if (!boulders.length) return null;

    const px = Number(playerPos?.x ?? 0);
    const py = Number(playerPos?.y ?? 0);
    let bestCrowd = null;

    for (let i = 0; i < boulders.length; i++) {
      if (sunk[i]) continue;
      const tile = boulders[i];
      if (!tile || !Number.isFinite(Number(tile.x)) || !Number.isFinite(Number(tile.y))) continue;
      const entry = pushes[i];
      if (!entry) continue;
      for (let d = 0; d < LOVE_ISLAND_PUSH_DIRECTIONS.length; d++) {
        const dir = LOVE_ISLAND_PUSH_DIRECTIONS[d];
        const count = Array.isArray(entry) ? Number(entry[d] ?? 0) : Number(entry[dir] ?? 0);
        if (count <= 0) continue;
        const cx = tile.x * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2;
        const cy = tile.y * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2;
        const dist = Math.hypot(cx - px, cy - py);
        if (!bestCrowd || count > bestCrowd.count || (count === bestCrowd.count && dist < bestCrowd.dist)) {
          bestCrowd = { boulder: i, tile, direction: dir, count, dist };
        }
      }
    }

    let chosen = bestCrowd;
    if (!chosen) {
      const occupiedTargets = new Set();
      for (let i = 0; i < boulders.length; i++) {
        if (sunk[i] && boulders[i]) occupiedTargets.add(`${boulders[i].x},${boulders[i].y}`);
      }
      const freeTargets = LOVE_ISLAND_PUSH_TARGETS.filter(t => !occupiedTargets.has(`${t.x},${t.y}`));
      const targets = freeTargets.length ? freeTargets : LOVE_ISLAND_PUSH_TARGETS;

      for (let i = 0; i < boulders.length; i++) {
        if (sunk[i]) continue;
        const tile = boulders[i];
        if (!tile || !Number.isFinite(Number(tile.x)) || !Number.isFinite(Number(tile.y))) continue;
        const cx = tile.x * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2;
        const cy = tile.y * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2;
        const dist = Math.hypot(cx - px, cy - py);
        let bestTarget = targets[0];
        let bestTargetDist = Infinity;
        for (const t of targets) {
          const td = Math.abs(t.x - tile.x) + Math.abs(t.y - tile.y);
          if (td < bestTargetDist) { bestTargetDist = td; bestTarget = t; }
        }
        const dx = bestTarget.x - tile.x;
        const dy = bestTarget.y - tile.y;
        const direction = Math.abs(dx) >= Math.abs(dy)
          ? (dx >= 0 ? "east" : "west")
          : (dy >= 0 ? "south" : "north");
        if (!chosen || dist < chosen.dist) {
          chosen = { boulder: i, tile, direction, count: 0, dist };
        }
      }
    }

    if (!chosen) return null;
    const delta = LOVE_ISLAND_PUSH_DELTAS[chosen.direction];
    const cx = chosen.tile.x * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2;
    const cy = chosen.tile.y * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2;
    return {
      boulder: chosen.boulder,
      direction: chosen.direction,
      approachPos: {
        x: cx - delta.x * LOVE_ISLAND_TILE_PX,
        y: cy - delta.y * LOVE_ISLAND_TILE_PX,
      },
      pushKeys: lovePushDirectionKeys(chosen.direction),
    };
  }

  function pickLoveButtonTarget(round, playerPos, myFarmId = null) {
    const buttons = Array.isArray(round?.buttons) ? round.buttons : [];
    if (!buttons.length) return null;
    const standing = round?.standing && typeof round.standing === "object" ? round.standing : {};
    const me = myFarmId !== null && myFarmId !== undefined ? String(myFarmId) : null;
    const occupiedByOther = new Set();
    for (const [id, btnIdx] of Object.entries(standing)) {
      if (me !== null && String(id) === me) continue;
      if (Number.isInteger(btnIdx) && btnIdx >= 0) occupiedByOther.add(btnIdx);
    }

    const px = Number(playerPos?.x ?? 0);
    const py = Number(playerPos?.y ?? 0);
    let bestFree = null;
    let bestAny = null;

    for (let i = 0; i < buttons.length; i++) {
      const tile = buttons[i];
      if (!tile || !Number.isFinite(Number(tile.x)) || !Number.isFinite(Number(tile.y))) continue;
      const targetPos = {
        x: tile.x * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2,
        y: tile.y * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2,
      };
      const dist = Math.hypot(targetPos.x - px, targetPos.y - py);
      if (!bestAny || dist < bestAny.dist) bestAny = { index: i, targetPos, dist };
      if (!occupiedByOther.has(i) && (!bestFree || dist < bestFree.dist)) {
        bestFree = { index: i, targetPos, dist };
      }
    }

    const chosen = bestFree || bestAny;
    return chosen ? { index: chosen.index, targetPos: chosen.targetPos } : null;
  }

  function nextLoveIslandBoxAction(game, now = Date.now(), lastActionAt = 0) {
    if (!game || typeof game !== "object") return null;
    const throttled = Number.isFinite(lastActionAt) && lastActionAt > 0 && now - lastActionAt < LOVE_ISLAND_BOX_THROTTLE_MS;
    const boxes = game.rewardBoxes || {};
    const inv = game.inventory || {};

    for (const name of LOVE_ISLAND_BOX_NAMES) {
      if (boxes[name]?.reward) {
        return throttled ? null : { type: "acknowledge", name };
      }
    }
    for (const name of LOVE_ISLAND_BOX_NAMES) {
      const spunAt = Number(boxes[name]?.spunAt ?? 0);
      if (spunAt > 0) {
        return {
          type: "wait_save",
          name,
          stale: !throttled && (now - spunAt >= LOVE_ISLAND_BOX_RESAVE_MS),
        };
      }
    }
    for (const name of LOVE_ISLAND_BOX_NAMES) {
      const qty = Number(inv[name] ?? 0);
      if (Number.isFinite(qty) && qty >= 1) {
        return throttled ? null : { type: "open", name };
      }
    }
    return null;
  }

  function findWorldMmoService(nodes) {
    const pick = f => (typeof f?.memoizedProps?.mmoService?.getSnapshot === "function" ? f.memoizedProps.mmoService : null);
    for (const f of nodes || []) {
      const m = pick(f);
      if (m) return m;
    }
    return typeof findBodyFiber === "function" ? findBodyFiber(pick) : null;
  }

  function findLoveIslandScene(nodes) {
    const pick = f => {
      for (let h = f?.memoizedState, steps = 0; h && typeof h === "object" && steps++ < 40; h = h.next) {
        const cur = h.memoizedState?.current;
        if (typeof cur?.scene?.getScene === "function") {
          const s = cur.scene.getScene("love_island");
          if (s && s.sys?.isActive?.() !== false) return s;
        }
      }
      return null;
    };
    for (const f of nodes || []) {
      const s = pick(f);
      if (s) return s;
    }
    return typeof findBodyFiber === "function" ? findBodyFiber(pick) : null;
  }

  // === UNVERIFIED: LoveIslandScene runtime properties (xác minh trên live production build) ===
  function resolveLoveIslandSceneApi(scene, service = null, now = Date.now()) {
    if (!scene || typeof scene !== "object") return null;
    const player = scene.currentPlayer || null;
    const bodyCenter = player?.body?.center
      ? { x: Number(player.body.center.x) || 0, y: Number(player.body.center.y) || 0 }
      : player
        ? { x: Number(player.x) || 0, y: Number(player.y) || 0 }
        : null;
    const cursorKeys = scene.cursorKeys || null;
    const mmoServer = scene.mmoServer || null;
    const statePlayersSize = Number(mmoServer?.state?.players?.size ?? 0);
    const entityCount = scene.playerEntities && typeof scene.playerEntities === "object"
      ? Object.keys(scene.playerEntities).length + (player ? 1 : 0)
      : (player ? 1 : 0);
    const playerCount = statePlayersSize > 0 ? statePlayersSize : entityCount;

    const remoteBoulder = mmoServer?.state?.loveBoulder || null;
    const boulderRound = typeof scene.getBoulderRound === "function"
      ? scene.getBoulderRound(now)
      : remoteBoulder && Number(remoteBoulder.hits ?? 0) > 0
        ? {
          roundId: Number(remoteBoulder.roundId ?? 0),
          hits: Number(remoteBoulder.hits ?? 0),
          hitsRemaining: Number(remoteBoulder.hitsRemaining ?? 0),
          broken: Number(remoteBoulder.brokenAt ?? 0) > 0,
          brokenAt: Number(remoteBoulder.brokenAt ?? 0),
          respawnAt: Number(remoteBoulder.respawnAt ?? 0),
        }
        : null;

    const remoteKraken = mmoServer?.state?.loveKraken || null;
    const krakenRound = typeof scene.getKrakenRound === "function"
      ? scene.getKrakenRound(now)
      : remoteKraken && Number(remoteKraken.health ?? 0) > 0
        ? {
          roundId: Number(remoteKraken.roundId ?? 0),
          health: Number(remoteKraken.health ?? 0),
          progress: Number(remoteKraken.progress ?? 0),
          caught: Number(remoteKraken.caughtAt ?? 0) > 0,
          caughtAt: Number(remoteKraken.caughtAt ?? 0),
          respawnAt: Number(remoteKraken.respawnAt ?? 0),
        }
        : null;

    const remotePush = mmoServer?.state?.lovePush || null;
    const pushRound = typeof scene.getPushRound === "function"
      ? scene.getPushRound(now)
      : remotePush
        ? {
          roundId: Number(remotePush.roundId ?? 0),
          boulders: Array.isArray(remotePush.boulders) ? remotePush.boulders : [],
          sunk: Array.isArray(remotePush.sunk) ? remotePush.sunk : [],
          pushes: Array.isArray(remotePush.pushes) ? remotePush.pushes : [],
          solved: Boolean(remotePush.solved),
        }
        : null;

    const remoteButtons = mmoServer?.state?.loveButtons || null;
    const buttonsRound = typeof scene.getButtonsRound === "function"
      ? scene.getButtonsRound(now)
      : remoteButtons
        ? {
          roundId: Number(remoteButtons.roundId ?? 0),
          buttons: Array.isArray(remoteButtons.buttons) ? remoteButtons.buttons : [],
          standing: remoteButtons.standing || {},
          solved: Boolean(remoteButtons.solved),
        }
        : null;

    return {
      player,
      bodyCenter,
      cursorKeys,
      mmoServer,
      playerCount,
      boulderRound,
      krakenRound,
      pushRound,
      buttonsRound,
      krakenWalking: Boolean(scene.krakenWalk),
      krakenCasting: Boolean(scene.krakenCasting && player?.isFishing),
      hitBoulder: () => {
        if (typeof scene.hitBoulder === "function") {
          scene.hitBoulder();
          return true;
        }
        if (mmoServer?.send && boulderRound) {
          mmoServer.send("loveBoulder.hit", { roundId: boulderRound.roundId });
          return true;
        }
        return false;
      },
      claimBoulderReward: () => {
        if (typeof scene.claimBoulderReward === "function") {
          scene.claimBoulderReward();
          return true;
        }
        if (service?.send && boulderRound) {
          service.send({ type: "floatingIslandPrize.claimed", amount: 0, game: "love_boulder", roundId: boulderRound.roundId });
          return true;
        }
        return false;
      },
      castOrReelKraken: () => {
        if (typeof scene.castOrReelKraken === "function") {
          scene.castOrReelKraken();
          return true;
        }
        if (mmoServer?.send && krakenRound) {
          mmoServer.send("loveKraken.reel", { roundId: krakenRound.roundId });
          return true;
        }
        return false;
      },
      getKrakenRing: (round, t) => (
        typeof scene.getKrakenRing === "function" ? scene.getKrakenRing(round, t) : null
      ),
    };
  }
  // === END UNVERIFIED ===

  function applyLoveIslandWalkKeys(cursorKeys, keys) {
    if (!cursorKeys || typeof cursorKeys !== "object") return;
    try {
      for (const dir of ["left", "right", "up", "down"]) {
        if (cursorKeys[dir] && typeof cursorKeys[dir] === "object") {
          cursorKeys[dir].isDown = Boolean(keys?.[dir]);
        }
      }
    } catch {}
  }

  function releaseLoveIslandKeys(scene = null) {
    for (const s of [scene, _lastLoveIslandScene]) {
      if (s?.cursorKeys) applyLoveIslandWalkKeys(s.cursorKeys, null);
    }
  }

  function closeLoveIslandNoticeboard(snapshot) {
    if (!snapshot || snapshot.blocked || !snapshot.dialogs?.length) return false;
    const dialog = snapshot.dialogs[snapshot.dialogs.length - 1];
    const text = (dialog?.textContent || "").replace(/\s+/g, " ");
    if (/Connection problem|Oops!|Reward\s*Discovered|Tap\s+to\s+(open|collect)/i.test(text)) return false;
    const btn = (typeof powerButton === "function" && (powerButton(dialog, "Ok") || powerButton(dialog, "OK") || powerButton(dialog, "Close"))) ||
      (typeof powerCloseButton === "function" && powerCloseButton(dialog));
    const pt = btn && typeof hitPoint === "function" && hitPoint(btn);
    if (pt && typeof simClick === "function" && simClick(pt, dialog, () => running)) {
      log("Love Island: đã đóng hộp thoại hướng dẫn mở đầu.");
      return true;
    }
    return false;
  }

  function tickLoveIslandBoxOpen(game, service, state, now = Date.now()) {
    if (!game || !service?.send) return false;
    if (state && !state.matches?.("playing") && !state.matches?.("autosaving")) return false;
    const action = nextLoveIslandBoxAction(game, now, loveIslandBoxActionAt);
    if (!action) return false;
    if (action.type === "open") {
      loveIslandBoxActionAt = now;
      service.send({ type: "rewardBox.opened", name: action.name });
      service.send({ type: "SAVE" });
      log(`Love Island: đang mở ngay ${action.name}.`);
      return true;
    }
    if (action.type === "acknowledge") {
      loveIslandBoxActionAt = now;
      service.send({ type: "rewardBox.acknowledged", name: action.name });
      service.send({ type: "SAVE" });
      log(`Love Island: đã nhận xong phần thưởng từ ${action.name}.`, "success");
      return true;
    }
    if (action.type === "wait_save") {
      if (action.stale && state?.matches?.("playing")) {
        loveIslandBoxActionAt = now;
        service.send({ type: "SAVE" });
      }
      return true;
    }
    return false;
  }

  function tickLoveIsland(startGame = null, sharedNodes = null) {
    const now = Date.now();
    const enabledIsland = Boolean(uiEl("auto-love-island")?.checked);
    const enabledBox = enabledIsland || Boolean(uiEl("auto-reward-box")?.checked);

    if (!loveIslandTask) {
      if (!startGame) return false;
      const snap = errorDialogSnapshot();
      if (snap.blocked || snap.dialogs.length) return false;
      if (activeKind || pending || preparedTarget || itemSelection || saving || power ||
        henTask || compostTask || honeyTask || seedBuyTask || axeRestockTask || saltTask ||
        cookingTask || flowerPlantTask || socialTask || giantFruitTask || saltNodeTask ||
        (typeof woodRow !== "undefined" && woodRow) ||
        (typeof craftingTask !== "undefined" && craftingTask) ||
        (typeof deliveryTask !== "undefined" && deliveryTask) ||
        (typeof dailyRewardTask !== "undefined" && dailyRewardTask) ||
        (typeof giftTask !== "undefined" && giftTask) ||
        (typeof rewardBoxTask !== "undefined" && rewardBoxTask)) return false;

      const nodes = sharedNodes || fibers(reactRoot());
      const ctx = gameContext(nodes);
      const service = ctx?.gameService;
      const state = service?.getSnapshot?.() ?? service?.state;
      const c = state?.context;
      if (!c || c.visitorId !== undefined || /\/visit\//.test(location.hash)) return false;

      if (enabledBox && tickLoveIslandBoxOpen(startGame, service, state, now)) return true;

      if (!enabledIsland || now < loveIslandNextCheck) return false;
      if (!state?.matches?.("playing")) return false;
      const scene = typeof phaserScene === "function" ? phaserScene(nodes) : null;
      if (scene?.location && scene.location !== "farm") return false;

      if (!getActiveLoveIslandSchedule(startGame, now)) return false;
      const pendingGames = loveIslandPendingGames(startGame, now);
      if (!pendingGames.length) return false;

      loveIslandTask = {
        stage: "navigate",
        visitStartedAt: now,
        at: now,
        captchaInterrupted: false,
        captchaPausedAt: null,
        activeGame: pendingGames[0],
        triedServers: new Set(),
        targetServerId: null,
        lastBoulderHitAt: 0,
        lastServerCheckAt: 0,
        crowdStallSince: null,
        crowdLastProgress: null,
        pendingDelayMs: 500,
        returnReason: "",
        returnSentAt: 0,
        initialFarmUrl: typeof initialURL === "string" ? initialURL : location.href,
      };
      const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
      if (typeof bridge?.navigateTo === "function") {
        bridge.navigateTo("/world/love_island");
      } else {
        location.hash = "#/world/love_island";
      }
      log(`Love Island: đảo đang mở (còn ${pendingGames.map(g => LOVE_ISLAND_GAME_LABELS[g] || g).join(", ")}); đang di chuyển sang Love Island.`);
      return true;
    }

    const task = loveIslandTask;
    const snap = errorDialogSnapshot();
    if (snap.blocked) {
      releaseLoveIslandKeys();
      if (task.captchaPausedAt === null) task.captchaPausedAt = now;
      task.captchaInterrupted = true;
      task.at = now;
      task.pendingDelayMs = 500;
      return true;
    }
    if (task.captchaPausedAt !== null) {
      const pausedMs = Math.max(0, now - task.captchaPausedAt);
      task.visitStartedAt += pausedMs;
      task.at += pausedMs;
      task.captchaPausedAt = null;
    }

    const nodes = sharedNodes || fibers(reactRoot());
    const ctx = gameContext(nodes);
    const service = ctx?.gameService;
    const state = service?.getSnapshot?.() ?? service?.state;
    const c = state?.context;
    const game = c?.state;
    const farmId = c?.farmId ?? null;

    const beginReturn = (reason, message, withCooldown = false) => {
      releaseLoveIslandKeys();
      task.stage = "return_farm";
      task.returnReason = reason;
      task.at = now;
      task.returnSentAt = 0;
      task.pendingDelayMs = 500;
      if (withCooldown) loveIslandNextCheck = now + LOVE_ISLAND_RETRY_COOLDOWN_MS;
      if (message) log(message, reason === "done" ? "success" : "warn");
    };

    if (!enabledIsland && task.stage !== "return_farm") {
      beginReturn("disabled", "Love Island: người dùng đã tắt tính năng; đang quay về nông trại.", false);
    }

    if (game && service && tickLoveIslandBoxOpen(game, service, state, now)) {
      releaseLoveIslandKeys();
      task.pendingDelayMs = 400;
      return true;
    }

    if (task.stage !== "return_farm" && game) {
      const remaining = loveIslandPendingGames(game, now);
      if (!remaining.length) {
        beginReturn("done", "Love Island: đã nhận đủ cả 2 phần thưởng hôm nay (UTC); quay về nông trại ngay.", false);
      } else if (!getActiveLoveIslandSchedule(game, now)) {
        beginReturn("closed", "Love Island: khung giờ mở đảo đã kết thúc; quay về nông trại.", false);
      } else if (now - task.visitStartedAt >= LOVE_ISLAND_VISIT_LIMIT_MS) {
        beginReturn("timeout", "Love Island: đã hết giới hạn 5 phút; quay về nông trại và sẽ thử lại sau 5 phút.", true);
      } else {
        task.activeGame = remaining[0];
      }
    }

    if (task.stage === "navigate") {
      if (/\/world\/love_island/.test(location.hash)) {
        task.stage = "wait_scene";
        task.at = now;
        task.pendingDelayMs = 500;
        return true;
      }
      if (now - task.at >= LOVE_ISLAND_NAVIGATE_TIMEOUT_MS) {
        beginReturn("error", "Love Island: quá thời gian chuyển sang bản đồ đảo; thử lại sau 5 phút.", true);
        return true;
      }
      location.hash = "#/world/love_island";
      task.pendingDelayMs = 500;
      return true;
    }

    if (task.stage === "wait_scene") {
      const mmoService = findWorldMmoService(nodes);
      const scene = findLoveIslandScene(nodes);
      if (scene) _lastLoveIslandScene = scene;
      const mmoSnap = mmoService?.getSnapshot?.();
      const serverId = mmoSnap?.context?.serverId || null;
      if (scene && (scene.currentPlayer || mmoSnap?.matches?.("joined"))) {
        if (serverId) task.triedServers.add(serverId);
        task.stage = "play";
        task.at = now;
        task.lastServerCheckAt = now;
        task.pendingDelayMs = 400;
        log(`Love Island: đã vào đảo${serverId ? ` (máy chủ ${serverId})` : ""}; bắt đầu chơi ${LOVE_ISLAND_GAME_LABELS[task.activeGame] || task.activeGame}.`);
        return true;
      }
      if (now - task.at >= LOVE_ISLAND_SCENE_WAIT_MS) {
        beginReturn("error", "Love Island: không tải được bản đồ Love Island sau 20 giây; quay về nông trại và thử lại sau 5 phút.", true);
      }
      task.pendingDelayMs = 500;
      return true;
    }

    if (task.stage === "switch_server") {
      releaseLoveIslandKeys();
      const mmoService = findWorldMmoService(nodes);
      const mmoSnap = mmoService?.getSnapshot?.();
      const scene = findLoveIslandScene(nodes);
      if (scene) _lastLoveIslandScene = scene;
      const curServerId = mmoSnap?.context?.serverId || null;
      if (mmoSnap?.matches?.("joined") && (!task.targetServerId || curServerId === task.targetServerId) && scene) {
        task.stage = "play";
        task.at = now;
        task.lastServerCheckAt = now;
        task.crowdStallSince = null;
        task.crowdLastProgress = null;
        task.pendingDelayMs = 400;
        log(`Love Island: đã chuyển sang máy chủ ${curServerId}; tiếp tục chơi ${LOVE_ISLAND_GAME_LABELS[task.activeGame] || task.activeGame}.`);
        return true;
      }
      if (mmoSnap?.matches?.("error") || now - task.at >= LOVE_ISLAND_SERVER_SWITCH_TIMEOUT_MS) {
        task.stage = "play";
        task.at = now;
        task.lastServerCheckAt = now;
        task.pendingDelayMs = 500;
        log("Love Island: quá thời gian đổi máy chủ; tiếp tục trên phòng hiện tại.", "warn");
      }
      return true;
    }

    if (task.stage === "play") {
      if (snap.dialogs.length && closeLoveIslandNoticeboard(snap)) {
        task.pendingDelayMs = 400;
        return true;
      }
      const scene = findLoveIslandScene(nodes);
      if (scene) _lastLoveIslandScene = scene;
      const api = resolveLoveIslandSceneApi(scene, service, now);
      if (!api || !api.bodyCenter) {
        task.pendingDelayMs = 500;
        return true;
      }

      const activeGame = task.activeGame;
      let stalledMs = 0;
      if (activeGame === "love_boulder" && api.boulderRound) {
        const curProg = Number(api.boulderRound.hitsRemaining ?? 0);
        if (task.crowdLastProgress === null || task.crowdLastProgress !== curProg) {
          task.crowdLastProgress = curProg;
          task.crowdStallSince = now;
        } else if (task.crowdStallSince !== null) {
          stalledMs = now - task.crowdStallSince;
        }
      } else if (activeGame === "love_kraken" && api.krakenRound) {
        const curProg = Number(api.krakenRound.progress ?? 0);
        if (task.crowdLastProgress === null || task.crowdLastProgress !== curProg) {
          task.crowdLastProgress = curProg;
          task.crowdStallSince = now;
        } else if (task.crowdStallSince !== null) {
          stalledMs = now - task.crowdStallSince;
        }
      }

      if (now - task.lastServerCheckAt >= LOVE_ISLAND_SERVER_CHECK_INTERVAL_MS) {
        task.lastServerCheckAt = now;
        if (shouldSwitchLoveIslandServer(activeGame, api.playerCount, stalledMs)) {
          const mmoService = findWorldMmoService(nodes);
          const mmoSnap = mmoService?.getSnapshot?.();
          const mmoCtx = mmoSnap?.context;
          const curServerId = mmoCtx?.serverId || null;
          const servers = mmoCtx?.availableServers || [];
          const curServerPop = servers.find(s => s?.id === curServerId)?.population ?? api.playerCount;
          if (curServerId) task.triedServers.add(curServerId);
          const nextServer = pickBestLoveIslandServer(
            servers,
            curServerId,
            curServerPop,
            task.triedServers,
            LOVE_ISLAND_SERVER_MAX_PLAYERS
          );
          if (nextServer && mmoService?.send) {
            releaseLoveIslandKeys(scene);
            task.triedServers.add(nextServer.id);
            task.targetServerId = nextServer.id;
            task.stage = "switch_server";
            task.at = now;
            task.pendingDelayMs = 500;
            try { localStorage.setItem("mmo_server", nextServer.id); } catch {}
            mmoService.send({
              type: mmoSnap?.matches?.("connected") ? "PICK_SERVER" : "CHANGE_SERVER",
              serverId: nextServer.id,
            });
            log(`Love Island: phòng hiện tại vắng (${api.playerCount} người cho ${LOVE_ISLAND_GAME_LABELS[activeGame] || activeGame}); đổi sang máy chủ ${nextServer.name || nextServer.id} (${nextServer.population}/${LOVE_ISLAND_SERVER_MAX_PLAYERS}).`);
            return true;
          }
        }
      }

      if (activeGame === "love_boulder") {
        const round = api.boulderRound;
        if (!round) {
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 400;
          return true;
        }
        const distToBoulder = Math.hypot(
          api.bodyCenter.x - LOVE_ISLAND_BOULDER_SPOT.x,
          api.bodyCenter.y - LOVE_ISLAND_BOULDER_SPOT.y
        );
        if (distToBoulder > LOVE_ISLAND_BOULDER_REACH - 8) {
          const keys = computeLoveIslandWalkKeys(api.bodyCenter, LOVE_ISLAND_BOULDER_STAND, 8);
          applyLoveIslandWalkKeys(api.cursorKeys, keys);
          task.pendingDelayMs = 100;
          return true;
        }
        releaseLoveIslandKeys(scene);
        if (round.broken) {
          if (!round.respawnAt || now < round.respawnAt) {
            api.claimBoulderReward();
          }
          task.pendingDelayMs = 200;
          return true;
        }
        if (now - task.lastBoulderHitAt >= LOVE_ISLAND_BOULDER_HIT_INTERVAL_MS) {
          if (api.hitBoulder()) {
            task.lastBoulderHitAt = now;
          }
        }
        task.pendingDelayMs = 150;
        return true;
      }

      if (activeGame === "love_kraken") {
        releaseLoveIslandKeys(scene);
        const round = api.krakenRound;
        if (!round || round.caught) {
          task.pendingDelayMs = 300;
          return true;
        }
        if (api.krakenWalking) {
          task.pendingDelayMs = 200;
          return true;
        }
        if (!api.krakenCasting) {
          api.castOrReelKraken();
          task.pendingDelayMs = 250;
          return true;
        }
        const ring = api.getKrakenRing(round, now);
        if (ring && isLoveKrakenRingOnTarget(ring, LOVE_ISLAND_KRAKEN_ZONE_HALF_DEG)) {
          api.castOrReelKraken();
        }
        task.pendingDelayMs = 100;
        return true;
      }

      if (activeGame === "love_push") {
        const round = api.pushRound;
        if (!round || round.solved) {
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 300;
          return true;
        }
        const target = pickLovePushTarget(round, api.bodyCenter);
        if (!target) {
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 300;
          return true;
        }
        const walk = computeLoveIslandWalkKeys(api.bodyCenter, target.approachPos, 8);
        if (!walk.arrived) {
          applyLoveIslandWalkKeys(api.cursorKeys, walk);
        } else {
          applyLoveIslandWalkKeys(api.cursorKeys, target.pushKeys);
        }
        task.pendingDelayMs = 100;
        return true;
      }

      if (activeGame === "love_buttons") {
        const round = api.buttonsRound;
        if (!round || round.solved) {
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 300;
          return true;
        }
        const target = pickLoveButtonTarget(round, api.bodyCenter, farmId);
        if (!target) {
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 300;
          return true;
        }
        const walk = computeLoveIslandWalkKeys(api.bodyCenter, target.targetPos, 8);
        if (!walk.arrived) {
          applyLoveIslandWalkKeys(api.cursorKeys, walk);
          task.pendingDelayMs = 100;
        } else {
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 400;
        }
        return true;
      }

      task.pendingDelayMs = 400;
      return true;
    }

    if (task.stage === "return_farm") {
      releaseLoveIslandKeys();
      const onIsland = /\/world\/love_island/.test(location.hash);
      if (onIsland) {
        if (!task.returnSentAt || now - task.returnSentAt >= 3000) {
          task.returnSentAt = now;
          location.hash = "#/";
        }
        if (now - task.at < LOVE_ISLAND_RETURN_TIMEOUT_MS) {
          task.pendingDelayMs = 500;
          return true;
        }
      }
      const bridgeReady = typeof gameBridge === "function" && Boolean(gameBridge(nodes));
      if (!bridgeReady && now - task.at < LOVE_ISLAND_RETURN_TIMEOUT_MS && !onIsland) {
        task.pendingDelayMs = 500;
        return true;
      }
      if (task.returnReason === "timeout" || task.returnReason === "error") {
        loveIslandNextCheck = Math.max(loveIslandNextCheck, now + LOVE_ISLAND_RETRY_COOLDOWN_MS);
      }
      _lastLoveIslandScene = null;
      loveIslandTask = null;
      log("Love Island: đã quay về nông trại; tiếp tục chu kỳ farm.");
      return false;
    }

    return true;
  }

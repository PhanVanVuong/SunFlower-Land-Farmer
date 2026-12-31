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
  const LOVE_ISLAND_MAP_WIDTH = 80;
  const LOVE_ISLAND_MAP_HEIGHT = 60;
  const LOVE_ISLAND_STUCK_MS = 1200;
  const LOVE_ISLAND_UNSTUCK_MS = 450;
  const LOVE_ISLAND_WALKABLE_B64 =
    "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
    "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
    "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwDwAAAAAAAAAA8A8AAAAAAAAAAPAPAAAAAAAAAADwDw" +
    "AAAAAAAAAA/A8AAAAAAAAAAP4PAAAAAAAAAAD+AAAAAAAAAAAA/gAAAAAAAAAAAA4EAAAAAADA" +
    "PwAEAAAAAAAAwD8AAAAAAAAAAOA/APADAAAAAADgDwDwAwAAAAAA4E8A8CcAAAAAAPDPAPwPAB" +
    "AAAAD4zwEfHxIAAAAA+A+BHz8BAAAAAMwPgfkjAAgAAAAMAOD58wQIAAAAPAAw/58HCAAAADwA" +
    "Jv+f/w8AAAA8AOb///8PAAAAPOD/////DwAAADzg/////wMAAAA8AD7/5/8jAAAAPMAv/2cAAA" +
    "AAADyA4f8PAA8AAAA8EMD/A/8PAAAA+HCA8wP+AAAAABAAEPIAAAAAAAAAgAH8AQAAAAAAwP/g" +
    "+AMAAAAAAIA/gOELAAAAAAAAAAD5AQAAAAAAAAAA+P8AAAAAAAAAAPjBAAAAAAAAAAAAAAAAAA" +
    "AAAAAAAAAAAAAAAAAAAPjjAQAAAAAAAADgAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
    "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  const LOVE_ISLAND_WALKABLE_BYTES = (() => {
    try {
      if (typeof atob === "function") {
        const bin = atob(LOVE_ISLAND_WALKABLE_B64);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
      }
      if (typeof Buffer !== "undefined") {
        return new Uint8Array(Buffer.from(LOVE_ISLAND_WALKABLE_B64, "base64"));
      }
    } catch {}
    return new Uint8Array(0);
  })();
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
  const LOVE_ISLAND_BUTTONS_HALF_SIZE = 10;
  const LOVE_ISLAND_BUTTONS_STAND_PAD = 7;
  const LOVE_ISLAND_BOULDER_COMBO_REACH = 46;
  const LOVE_ISLAND_BUTTONS_OPPORTUNISTIC_ENTER = 20;
  const LOVE_ISLAND_BUTTONS_OPPORTUNISTIC_EXIT = 17;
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

  function shouldSwitchLoveIslandServer(gameName, playerCount, stalledMs = 0, needButtonsCrowd = false) {
    const count = Number.isFinite(Number(playerCount)) ? Math.max(0, Math.floor(Number(playerCount))) : 0;
    const stalled = Number.isFinite(Number(stalledMs)) ? Math.max(0, Number(stalledMs)) : 0;
    if (needButtonsCrowd && count < LOVE_ISLAND_BUTTONS_MIN_PLAYERS) return true;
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

  function isLoveIslandTileWalkable(tx, ty, blockedTiles = null) {
    if (tx < 0 || ty < 0 || tx >= LOVE_ISLAND_MAP_WIDTH || ty >= LOVE_ISLAND_MAP_HEIGHT) return false;
    if (!LOVE_ISLAND_WALKABLE_BYTES.length) return !(blockedTiles instanceof Set && blockedTiles.has(`${tx},${ty}`));
    const idx = ty * LOVE_ISLAND_MAP_WIDTH + tx;
    const ok = Boolean((LOVE_ISLAND_WALKABLE_BYTES[idx >> 3] >> (idx & 7)) & 1);
    if (!ok) return false;
    return !(blockedTiles instanceof Set && blockedTiles.has(`${tx},${ty}`));
  }

  function isLoveIslandLineClear(fromPos, toPos, blockedTiles = null, padPx = 6) {
    if (!fromPos || !toPos) return true;
    const ax = Number(fromPos.x), ay = Number(fromPos.y);
    const bx = Number(toPos.x), by = Number(toPos.y);
    const dist = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(dist / 4));
    const offsets = padPx > 0 ? [[0, 0], [padPx, 0], [-padPx, 0], [0, padPx], [0, -padPx]] : [[0, 0]];
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      for (const [ox, oy] of offsets) {
        const tx = Math.floor((x + ox) / LOVE_ISLAND_TILE_PX);
        const ty = Math.floor((y + oy) / LOVE_ISLAND_TILE_PX);
        if (!isLoveIslandTileWalkable(tx, ty, blockedTiles)) return false;
      }
    }
    return true;
  }

  function findLoveIslandNextWaypoint(fromPos, targetPos, blockedTiles = null) {
    if (!fromPos || !targetPos) return targetPos;
    if (isLoveIslandLineClear(fromPos, targetPos, blockedTiles)) return targetPos;
    const tileCenter = (tx, ty) => ({
      x: tx * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2,
      y: ty * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2,
    });
    const snapWalkable = (px, py) => {
      const tx0 = Math.floor(Number(px) / LOVE_ISLAND_TILE_PX);
      const ty0 = Math.floor(Number(py) / LOVE_ISLAND_TILE_PX);
      if (isLoveIslandTileWalkable(tx0, ty0, blockedTiles)) return [tx0, ty0, false];
      let best = null, bestD = Infinity;
      for (let r = 1; r <= 4; r++) {
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const tx = tx0 + dx, ty = ty0 + dy;
            if (!isLoveIslandTileWalkable(tx, ty, blockedTiles)) continue;
            const d = dx * dx + dy * dy;
            if (d < bestD) { bestD = d; best = [tx, ty, true]; }
          }
        }
        if (best) return best;
      }
      return null;
    };
    const start = snapWalkable(fromPos.x, fromPos.y);
    const goal = snapWalkable(targetPos.x, targetPos.y);
    if (!start || !goal) return targetPos;
    if (start[2]) return tileCenter(start[0], start[1]);
    if (start[0] === goal[0] && start[1] === goal[1]) return targetPos;

    const W = LOVE_ISLAND_MAP_WIDTH;
    const key = (x, y) => y * W + x;
    const q = [[start[0], start[1]]];
    const prev = new Map();
    prev.set(key(start[0], start[1]), -1);
    let head = 0, found = false;
    const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    while (head < q.length) {
      const [cx, cy] = q[head++];
      if (cx === goal[0] && cy === goal[1]) { found = true; break; }
      for (const [dx, dy] of dirs) {
        const nx = cx + dx, ny = cy + dy;
        if (!isLoveIslandTileWalkable(nx, ny, blockedTiles)) continue;
        const k = key(nx, ny);
        if (prev.has(k)) continue;
        prev.set(k, key(cx, cy));
        q.push([nx, ny]);
      }
    }
    if (!found) return targetPos;
    const path = [];
    let cur = key(goal[0], goal[1]);
    while (cur !== -1) {
      path.push([cur % W, Math.floor(cur / W)]);
      cur = prev.get(cur);
    }
    path.reverse();
    if (path.length < 2) return targetPos;
    for (let i = path.length - 1; i >= 1; i--) {
      const c = tileCenter(path[i][0], path[i][1]);
      if (isLoveIslandLineClear(fromPos, c, blockedTiles)) return c;
    }
    return tileCenter(path[1][0], path[1][1]);
  }

  function computeLoveIslandPathWalkKeys(fromPos, targetPos, arrivalPx = 8, blockedTiles = null) {
    if (!fromPos || !targetPos) {
      return { left: false, right: false, up: false, down: false, arrived: true, waypoint: targetPos };
    }
    const dist = Math.hypot(Number(targetPos.x) - Number(fromPos.x), Number(targetPos.y) - Number(fromPos.y));
    if (!Number.isFinite(dist) || dist <= arrivalPx) {
      return { left: false, right: false, up: false, down: false, arrived: true, waypoint: targetPos };
    }
    const waypoint = findLoveIslandNextWaypoint(fromPos, targetPos, blockedTiles);
    let keys = computeLoveIslandWalkKeys(fromPos, waypoint, Math.min(arrivalPx, 6));
    if (keys.arrived) {
      keys = computeLoveIslandWalkKeys(fromPos, targetPos, arrivalPx);
    }
    return {
      left: keys.left,
      right: keys.right,
      up: keys.up,
      down: keys.down,
      arrived: false,
      waypoint,
    };
  }

  function computeLoveIslandUnstuckKeys(fromPos, blockedTiles = null, attempt = 0) {
    const dirs = [
      { left: false, right: true, up: false, down: true },
      { left: true, right: false, up: false, down: true },
      { left: false, right: true, up: true, down: false },
      { left: true, right: false, up: true, down: false },
    ];
    if (fromPos && Number.isFinite(Number(fromPos.x)) && Number.isFinite(Number(fromPos.y))) {
      const tx0 = Math.floor(Number(fromPos.x) / LOVE_ISLAND_TILE_PX);
      const ty0 = Math.floor(Number(fromPos.y) / LOVE_ISLAND_TILE_PX);
      let best = null, bestScore = -1;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const tx = tx0 + dx, ty = ty0 + dy;
        if (!isLoveIslandTileWalkable(tx, ty, blockedTiles)) continue;
        let score = 0;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (isLoveIslandTileWalkable(tx + ox, ty + oy, blockedTiles)) score++;
        }
        if (score > bestScore) {
          bestScore = score;
          best = { left: dx < 0, right: dx > 0, up: dy < 0, down: dy > 0 };
        }
      }
      if (best && attempt % 2 === 0) return best;
    }
    return dirs[((attempt % dirs.length) + dirs.length) % dirs.length];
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

  function countLoveButtonsPressed(round, now = Date.now()) {
    const buttons = Array.isArray(round?.buttons) ? round.buttons : [];
    if (!buttons.length) return 0;
    const pressed = new Set();
    const standing = round?.standing;
    if (standing && typeof standing.forEach === "function") {
      standing.forEach(btnIdx => {
        const idx = Number(btnIdx);
        if (Number.isInteger(idx) && idx >= 0 && idx < buttons.length) pressed.add(idx);
      });
    } else if (standing && typeof standing === "object") {
      for (const btnIdx of Object.values(standing)) {
        const idx = Number(btnIdx);
        if (Number.isInteger(idx) && idx >= 0 && idx < buttons.length) pressed.add(idx);
      }
    }
    const heldUntil = Array.isArray(round?.heldUntil) ? round.heldUntil : [];
    for (let i = 0; i < Math.min(buttons.length, heldUntil.length); i++) {
      if (Number(heldUntil[i] || 0) > now) pressed.add(i);
    }
    return pressed.size;
  }

  function pickLoveBoulderButtonTarget(buttonsRound, playerPos, myFarmId = null) {
    if (!buttonsRound || buttonsRound.solved) return null;
    const buttons = Array.isArray(buttonsRound.buttons) ? buttonsRound.buttons : [];
    if (!buttons.length) return null;
    const standing = buttonsRound.standing;
    const me = myFarmId !== null && myFarmId !== undefined ? String(myFarmId) : null;
    const occupiedByOther = new Set();
    let myStandingIdx = -1;
    const recordStanding = (id, btnIdx) => {
      const idx = Number(btnIdx);
      if (!Number.isInteger(idx) || idx < 0 || idx >= buttons.length) return;
      if (me !== null && String(id) === me) myStandingIdx = idx;
      else occupiedByOther.add(idx);
    };
    if (standing && typeof standing.forEach === "function") {
      standing.forEach((btnIdx, id) => recordStanding(id, btnIdx));
    } else if (standing && typeof standing === "object") {
      for (const [id, btnIdx] of Object.entries(standing)) recordStanding(id, btnIdx);
    }

    const px = Number(playerPos?.x ?? LOVE_ISLAND_BOULDER_STAND.x);
    const py = Number(playerPos?.y ?? LOVE_ISLAND_BOULDER_STAND.y);
    const inReach = [];
    for (let i = 0; i < buttons.length; i++) {
      const tile = buttons[i];
      if (!tile || !Number.isFinite(Number(tile.x)) || !Number.isFinite(Number(tile.y))) continue;
      const bx = tile.x * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2;
      const by = tile.y * LOVE_ISLAND_TILE_PX + LOVE_ISLAND_TILE_PX / 2;
      if (myStandingIdx < 0 && Math.abs(px - bx) <= LOVE_ISLAND_BUTTONS_HALF_SIZE && Math.abs(py - by) <= LOVE_ISLAND_BUTTONS_HALF_SIZE) {
        myStandingIdx = i;
      }
      let sx = bx, sy = by;
      const centerDist = Math.hypot(bx - LOVE_ISLAND_BOULDER_SPOT.x, by - LOVE_ISLAND_BOULDER_SPOT.y);
      if (centerDist > LOVE_ISLAND_BOULDER_COMBO_REACH || !isLoveIslandTileWalkable(tile.x, tile.y)) {
        sx = Math.max(bx - LOVE_ISLAND_BUTTONS_STAND_PAD, Math.min(bx + LOVE_ISLAND_BUTTONS_STAND_PAD, LOVE_ISLAND_BOULDER_SPOT.x));
        sy = Math.max(by - LOVE_ISLAND_BUTTONS_STAND_PAD, Math.min(by + LOVE_ISLAND_BUTTONS_STAND_PAD, LOVE_ISLAND_BOULDER_SPOT.y));
        if (Math.hypot(sx - LOVE_ISLAND_BOULDER_SPOT.x, sy - LOVE_ISLAND_BOULDER_SPOT.y) > LOVE_ISLAND_BOULDER_COMBO_REACH) continue;
        if (!isLoveIslandTileWalkable(Math.floor(sx / LOVE_ISLAND_TILE_PX), Math.floor(sy / LOVE_ISLAND_TILE_PX))) continue;
      }
      const distToPlayer = Math.hypot(sx - px, sy - py);
      inReach.push({ index: i, targetPos: { x: sx, y: sy }, unoccupied: !occupiedByOther.has(i), dist: distToPlayer });
    }
    if (!inReach.length) return null;

    const cur = myStandingIdx >= 0 ? inReach.find(b => b.index === myStandingIdx) : null;
    if (cur && cur.unoccupied) return { index: cur.index, targetPos: cur.targetPos, unoccupied: true };

    const free = inReach.filter(b => b.unoccupied).sort((a, b) => a.dist - b.dist);
    if (free.length) return { index: free[0].index, targetPos: free[0].targetPos, unoccupied: true };

    if (cur) return { index: cur.index, targetPos: cur.targetPos, unoccupied: false };

    inReach.sort((a, b) => a.dist - b.dist);
    return { index: inReach[0].index, targetPos: inReach[0].targetPos, unoccupied: false };
  }

  function nextLoveIslandBoxAction(game, now = Date.now(), lastActionAt = 0) {
    if (!game || typeof game !== "object") return null;
    const throttled = Number.isFinite(lastActionAt) && lastActionAt > 0 && now - lastActionAt < LOVE_ISLAND_BOX_THROTTLE_MS;
    const boxes = game.rewardBoxes || {};
    const inv = game.inventory || {};

    for (const name of LOVE_ISLAND_BOX_NAMES) {
      if (boxes[name]?.reward) {
        return throttled ? { type: "wait_throttle", name } : { type: "acknowledge", name };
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
        return throttled ? { type: "wait_throttle", name } : { type: "open", name };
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
        ? (() => {
          const standing = {};
          if (remoteButtons.standing && typeof remoteButtons.standing.forEach === "function") {
            remoteButtons.standing.forEach((btnIdx, fid) => { standing[String(fid)] = Number(btnIdx); });
          } else if (remoteButtons.standing && typeof remoteButtons.standing === "object") {
            Object.assign(standing, remoteButtons.standing);
          }
          const rawBtns = Array.from(remoteButtons.buttons || []);
          const buttons = rawBtns
            .map(b => (typeof b === "number"
              ? { x: b % LOVE_ISLAND_MAP_WIDTH, y: Math.floor(b / LOVE_ISLAND_MAP_WIDTH) }
              : b))
            .filter(b => b && Number.isFinite(Number(b.x)) && Number.isFinite(Number(b.y)));
          const heldUntil = Array.from(remoteButtons.heldUntil || []).map(v => Number(v || 0));
          return {
            roundId: Number(remoteButtons.roundId ?? 0),
            buttons,
            standing,
            heldUntil,
            solved: Boolean(remoteButtons.solved || Number(remoteButtons.solvedAt ?? 0) > 0),
          };
        })()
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
    if (action.type === "wait_throttle") {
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
        walkLastPos: null,
        walkProgressAt: 0,
        unstuckUntil: 0,
        unstuckKeys: null,
        unstuckAttempt: 0,
        opportunisticButtons: false,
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
      task.walkLastPos = null;
      task.walkProgressAt = 0;
      task.unstuckUntil = 0;
      task.unstuckKeys = null;
      task.unstuckAttempt = 0;
      task.opportunisticButtons = false;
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
        task.walkLastPos = null;
        task.walkProgressAt = 0;
        task.unstuckUntil = 0;
        task.unstuckKeys = null;
        task.unstuckAttempt = 0;
        task.opportunisticButtons = false;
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
      const pendingGamesNow = game ? loveIslandPendingGames(game, now) : [activeGame];
      const buttonsPending = pendingGamesNow.includes("love_buttons") && Boolean(api.buttonsRound && !api.buttonsRound.solved);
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
        if (shouldSwitchLoveIslandServer(activeGame, api.playerCount, stalledMs, buttonsPending)) {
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

      const resetWalkTracker = () => {
        task.walkLastPos = null;
        task.walkProgressAt = 0;
        task.unstuckUntil = 0;
        task.unstuckKeys = null;
        task.unstuckAttempt = 0;
      };
      const driveLoveIslandWalk = (targetPos, arrivalPx, blockedTiles = null) => {
        const walk = computeLoveIslandPathWalkKeys(api.bodyCenter, targetPos, arrivalPx, blockedTiles);
        if (walk.arrived) {
          resetWalkTracker();
          return true;
        }
        if (task.unstuckUntil > now && task.unstuckKeys) {
          applyLoveIslandWalkKeys(api.cursorKeys, task.unstuckKeys);
          return false;
        }
        if (!task.walkLastPos || Math.hypot(api.bodyCenter.x - task.walkLastPos.x, api.bodyCenter.y - task.walkLastPos.y) >= 4) {
          task.walkLastPos = { x: api.bodyCenter.x, y: api.bodyCenter.y };
          task.walkProgressAt = now;
          task.unstuckAttempt = 0;
        } else if (now - task.walkProgressAt >= LOVE_ISLAND_STUCK_MS) {
          task.unstuckKeys = computeLoveIslandUnstuckKeys(api.bodyCenter, blockedTiles, task.unstuckAttempt++);
          task.unstuckUntil = now + LOVE_ISLAND_UNSTUCK_MS;
          task.walkProgressAt = now;
          log("Love Island: phát hiện vướng vật cản; đang tự lách đường tránh.", "warn");
          applyLoveIslandWalkKeys(api.cursorKeys, task.unstuckKeys);
          return false;
        }
        applyLoveIslandWalkKeys(api.cursorKeys, walk);
        return false;
      };

      const runOpportunisticButtons = () => {
        const target = pickLoveButtonTarget(api.buttonsRound, api.bodyCenter, farmId);
        if (!target) {
          resetWalkTracker();
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 300;
          return true;
        }
        const arrived = driveLoveIslandWalk(target.targetPos, 8);
        if (!arrived) {
          task.pendingDelayMs = 100;
        } else {
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 400;
        }
        return true;
      };

      if (activeGame === "love_boulder") {
        const round = api.boulderRound;
        if (!round) {
          resetWalkTracker();
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 400;
          return true;
        }
        const distToBoulder = Math.hypot(
          api.bodyCenter.x - LOVE_ISLAND_BOULDER_SPOT.x,
          api.bodyCenter.y - LOVE_ISLAND_BOULDER_SPOT.y
        );
        if (round.broken) {
          task.opportunisticButtons = false;
          if (distToBoulder > LOVE_ISLAND_BOULDER_REACH - 4) {
            driveLoveIslandWalk(LOVE_ISLAND_BOULDER_STAND, 8);
            task.pendingDelayMs = 100;
            return true;
          }
          resetWalkTracker();
          releaseLoveIslandKeys(scene);
          if (!round.respawnAt || now < round.respawnAt) {
            api.claimBoulderReward();
          }
          task.pendingDelayMs = 200;
          return true;
        }
        if (buttonsPending) {
          const comboBtn = pickLoveBoulderButtonTarget(api.buttonsRound, api.bodyCenter, farmId);
          if (comboBtn) {
            task.opportunisticButtons = false;
            const onBtn = Math.hypot(
              api.bodyCenter.x - comboBtn.targetPos.x,
              api.bodyCenter.y - comboBtn.targetPos.y
            ) <= 6;
            if (!onBtn) {
              driveLoveIslandWalk(comboBtn.targetPos, 6);
              if (distToBoulder <= LOVE_ISLAND_BOULDER_REACH - 4 &&
                now - task.lastBoulderHitAt >= LOVE_ISLAND_BOULDER_HIT_INTERVAL_MS) {
                if (api.hitBoulder()) task.lastBoulderHitAt = now;
              }
              task.pendingDelayMs = 100;
              return true;
            }
            resetWalkTracker();
            releaseLoveIslandKeys(scene);
            if (now - task.lastBoulderHitAt >= LOVE_ISLAND_BOULDER_HIT_INTERVAL_MS) {
              if (api.hitBoulder()) task.lastBoulderHitAt = now;
            }
            task.pendingDelayMs = 150;
            return true;
          }
          const pressed = countLoveButtonsPressed(api.buttonsRound, now);
          if (!task.opportunisticButtons && pressed >= LOVE_ISLAND_BUTTONS_OPPORTUNISTIC_ENTER) {
            task.opportunisticButtons = true;
            log(`Love Island: Love Buttons đạt ${pressed}/25; tạm sang đứng nút nhận thưởng trước.`);
          } else if (task.opportunisticButtons && pressed < LOVE_ISLAND_BUTTONS_OPPORTUNISTIC_EXIT) {
            task.opportunisticButtons = false;
            log(`Love Island: Love Buttons giảm còn ${pressed}/25; quay lại đập Love Boulder.`);
          }
          if (task.opportunisticButtons) {
            return runOpportunisticButtons();
          }
        } else {
          task.opportunisticButtons = false;
        }
        if (distToBoulder > LOVE_ISLAND_BOULDER_REACH - 8) {
          driveLoveIslandWalk(LOVE_ISLAND_BOULDER_STAND, 8);
          task.pendingDelayMs = 100;
          return true;
        }
        resetWalkTracker();
        releaseLoveIslandKeys(scene);
        if (now - task.lastBoulderHitAt >= LOVE_ISLAND_BOULDER_HIT_INTERVAL_MS) {
          if (api.hitBoulder()) {
            task.lastBoulderHitAt = now;
          }
        }
        task.pendingDelayMs = 150;
        return true;
      }

      if (activeGame === "love_kraken") {
        const round = api.krakenRound;
        if (round && !round.caught && buttonsPending) {
          const pressed = countLoveButtonsPressed(api.buttonsRound, now);
          if (!task.opportunisticButtons && pressed >= LOVE_ISLAND_BUTTONS_OPPORTUNISTIC_ENTER) {
            task.opportunisticButtons = true;
            log(`Love Island: Love Buttons đạt ${pressed}/25; tạm sang đứng nút nhận thưởng trước.`);
          } else if (task.opportunisticButtons && pressed < LOVE_ISLAND_BUTTONS_OPPORTUNISTIC_EXIT) {
            task.opportunisticButtons = false;
            log(`Love Island: Love Buttons giảm còn ${pressed}/25; quay lại câu Love Kraken.`);
          }
          if (task.opportunisticButtons) {
            return runOpportunisticButtons();
          }
        } else {
          task.opportunisticButtons = false;
        }
        resetWalkTracker();
        releaseLoveIslandKeys(scene);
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
          resetWalkTracker();
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 300;
          return true;
        }
        const target = pickLovePushTarget(round, api.bodyCenter);
        if (!target) {
          resetWalkTracker();
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 300;
          return true;
        }
        const blockedBoulders = new Set();
        const bList = Array.isArray(round.boulders) ? round.boulders : [];
        const sunkList = Array.isArray(round.sunk) ? round.sunk : [];
        for (let i = 0; i < bList.length; i++) {
          if (sunkList[i] || !bList[i]) continue;
          blockedBoulders.add(`${bList[i].x},${bList[i].y}`);
        }
        const arrived = driveLoveIslandWalk(target.approachPos, 8, blockedBoulders);
        if (arrived) {
          applyLoveIslandWalkKeys(api.cursorKeys, target.pushKeys);
        }
        task.pendingDelayMs = 100;
        return true;
      }

      if (activeGame === "love_buttons") {
        const round = api.buttonsRound;
        if (!round || round.solved) {
          resetWalkTracker();
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 300;
          return true;
        }
        const target = pickLoveButtonTarget(round, api.bodyCenter, farmId);
        if (!target) {
          resetWalkTracker();
          releaseLoveIslandKeys(scene);
          task.pendingDelayMs = 300;
          return true;
        }
        const arrived = driveLoveIslandWalk(target.targetPos, 8);
        if (!arrived) {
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
      if (typeof initialURL !== "undefined") initialURL = location.href;
      _lastLoveIslandScene = null;
      loveIslandTask = null;
      log("Love Island: đã quay về nông trại; tiếp tục chu kỳ farm.");
      return false;
    }

    return true;
  }

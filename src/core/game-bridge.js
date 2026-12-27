  const pageDocument = () => (typeof unsafeWindow !== "undefined" && unsafeWindow?.document) ? unsafeWindow.document : document;
  let _cachedRoot = null;
  function reactRoot() {
    if (_cachedRoot?.containerInfo?.isConnected && _cachedRoot.current) return _cachedRoot.current;
    for (const rootEl of pageDocument().querySelectorAll("#root,#__next")) {
      for (const el of [rootEl, ...rootEl.children]) {
        const key = Object.keys(el).find(k => k.startsWith("__reactFiber$") ||
          k.startsWith("__reactContainer$"));
        let fiber = key && el[key];
        if (!fiber) continue;
        while (fiber.return) fiber = fiber.return;
        if (fiber.stateNode?.current) {
          _cachedRoot = fiber.stateNode;
          return _cachedRoot.current;
        }
      }
    }
    _cachedRoot = null;
    return null;
  }

  let _fibersTick = -1, _fibersRoot = null, _fibersVal = null;
  function fibers(root) {
    if (!root) return [];
    if (typeof _tickId === "number" && _tickId && _fibersTick === _tickId && _fibersRoot === root) return _fibersVal;
    const result = [], stack = [root];
    let sp = 1;
    while (sp > 0 && result.length < 60000) {
      const f = stack[--sp];
      result.push(f);
      if (f.sibling) stack[sp++] = f.sibling;
      if (f.child) stack[sp++] = f.child;
    }
    if (typeof _tickId === "number" && _tickId) { _fibersTick = _tickId; _fibersRoot = root; _fibersVal = result; }
    return result;
  }

  let lastMapBoard = null, lastMapHref = "", lastMapCheckAt = 0, mapViewRequested = false;
  function applyMapView(sharedNodes = null) {
    if (!mapViewRequested && !uiEl("auto-map-view").checked) return false;
    if (!mapViewRequested && lastMapBoard && lastMapBoard !== true && lastMapBoard.isConnected &&
      lastMapHref === location.href && Date.now() - lastMapCheckAt < 3000) return false;
    const board = document.getElementById("game-board");
    const island = document.getElementById("genesisBlock");
    if (!board || !island || !board.contains(island)) {
      const nodes = sharedNodes || fibers(reactRoot());
      const scene = phaserScene(nodes);
      const cam = scene?.farmCamera;
      lastMapHref = location.href;
      lastMapCheckAt = Date.now();
      if (!scene || scene.location !== "farm" || !cam) { lastMapBoard = null; return false; }
      const canvas = scene.game?.canvas || document.querySelector("canvas");
      if (!mapViewRequested && lastMapBoard === canvas) return false;
      if (pending || preparedTarget || itemSelection || power || saving || henTask || compostTask || honeyTask || seedBuyTask || giantFruitTask || saltNodeTask) return false;
      const dialogState = errorDialogSnapshot();
      if (dialogState.blocked || dialogState.dialogs.length) return false;
      const input = uiEl("map-zoom");
      const zoom = Math.min(100, Math.max(50, Number(input.value) || 75));
      input.value = String(zoom);
      if (typeof cam.setUserZoom === "function") cam.setUserZoom(zoom / 100);
      else { cam.userZoom = zoom / 100; cam.applyZoom?.(); }
      const season = gameContext(nodes)?.gameService?.getSnapshot?.()?.context?.state?.season?.season;
      const cx = season === "winter" ? 0 : -12;
      const cy = 1 / 2.625;
      scene.cameras?.main?.centerOn?.(cx, cy);
      scene.bridge?.anchors?.reprojectAll?.();
      lastMapBoard = canvas || true;
      mapViewRequested = false;
      saveSettings();
      log(`Bản đồ (Phaser): zoom ${zoom}%, đã căn giữa đảo.`);
      return true;
    }
    if (!mapViewRequested && (!uiEl("auto-map-view").checked || lastMapBoard === board)) return false;
    if (pending || preparedTarget || itemSelection || power || saving || henTask || compostTask || honeyTask || seedBuyTask || giantFruitTask || saltNodeTask) return false;
    const dialogState = errorDialogSnapshot();
    if (dialogState.blocked || dialogState.dialogs.length) return false;
    const key = Object.keys(board).find(name => name.startsWith("__reactFiber$"));
    let scale = null;
    for (let node = key && board[key]; node && !scale; node = node.return) {
      for (let context = node.dependencies?.firstContext; context; context = context.next) {
        const candidate = context.memoizedValue?.scale;
        if (typeof candidate?.get === "function" && typeof candidate?.set === "function") { scale = candidate; break; }
      }
    }
    if (!scale) return false;
    const input = uiEl("map-zoom");
    const zoom = Math.min(100, Math.max(50, Number(input.value) || 75));
    input.value = String(zoom);
    scale.set(zoom / 100);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (island.isConnected && document.getElementById("game-board") === board)
        island.scrollIntoView({ behavior: "instant", block: "center", inline: "center" });
    }));
    lastMapBoard = board;
    mapViewRequested = false;
    saveSettings();
    log(`Bản đồ: zoom ${zoom}%, đã căn giữa đảo.`);
    return true;
  }
  uiEl("apply-map-view").addEventListener("click", () => {
    mapViewRequested = true;
    if (!applyMapView()) log("Chờ về đảo và hoàn tất thao tác hiện tại để áp dụng zoom.");
  });
  uiEl("map-zoom").addEventListener("change", () => {
    mapViewRequested = true;
    applyMapView();
  });
  uiEl("auto-map-view").addEventListener("change", () => { lastMapBoard = null; });
  window.addEventListener("resize", () => { lastMapBoard = null; });

  let _ctxTick = -1, _ctxNodes = null, _ctxVal = null;
  function gameContext(nodes) {
    if (_tickId && _ctxTick === _tickId && _ctxNodes === nodes) return _ctxVal;
    for (const f of nodes) {
      for (let d = f.dependencies?.firstContext; d; d = d.next) {
        const value = d.memoizedValue;
        if (value?.gameService && "selectedItem" in value) {
          if (_tickId) { _ctxTick = _tickId; _ctxNodes = nodes; _ctxVal = value; }
          return value;
        }
      }
      const value = f.memoizedProps?.value;
      if (value?.gameService && "selectedItem" in value) {
        if (_tickId) { _ctxTick = _tickId; _ctxNodes = nodes; _ctxVal = value; }
        return value;
      }
    }
    return null;
  }

  function findBodyFiber(pick) {
    const doc = typeof pageDocument === "function" ? pageDocument() : (typeof document !== "undefined" ? document : null);
    if (!doc?.body) return null;
    for (const el of doc.body.children) {
      const key = Object.keys(el).find(k => k.startsWith("__reactFiber$"));
      if (!key) continue;
      const stack = [el[key]];
      let seen = 0;
      while (stack.length && seen++ < 4000) {
        const f = stack.pop();
        const hit = pick(f);
        if (hit) return hit;
        if (f.sibling) stack.push(f.sibling);
        if (f.child) stack.push(f.child);
      }
    }
    return null;
  }

  let _bridgeTick = -1, _bridgeNodes = null, _bridgeVal = null;
  function gameBridge(nodes) {
    if (typeof _tickId === "number" && _tickId && _bridgeTick === _tickId && _bridgeNodes === nodes) return _bridgeVal;
    const pickBridge = f => {
      const b = f?.memoizedProps?.bridge;
      return typeof b?.dispatch === "function" && typeof b?.farmModal?.open === "function" ? b : null;
    };
    let found = null;
    for (const f of nodes || []) { found = pickBridge(f); if (found) break; }
    if (!found) found = findBodyFiber(pickBridge);
    if (found && typeof _tickId === "number" && _tickId) { _bridgeTick = _tickId; _bridgeNodes = nodes; _bridgeVal = found; }
    return found;
  }

  let _sceneTick = -1, _sceneNodes = null, _sceneVal = null;
  function phaserScene(nodes) {
    if (typeof _tickId === "number" && _tickId && _sceneTick === _tickId && _sceneNodes === nodes) return _sceneVal;
    const pickScene = f => {
      const s = f?.memoizedProps?.scene;
      if (s?.farmCamera && s?.cameras?.main) return s;
      if (typeof f?.memoizedProps?.getCamera === "function") {
        const cam = f.memoizedProps.getCamera();
        if (cam?.scene) return cam.scene;
      }
      return null;
    };
    let found = null;
    for (const f of nodes || []) { found = pickScene(f); if (found) break; }
    if (!found) found = findBodyFiber(pickScene);
    if (typeof _tickId === "number" && _tickId) { _sceneTick = _tickId; _sceneNodes = nodes; _sceneVal = found; }
    return found;
  }

  function openPhaserModal(nodes, modalName, data) {
    const bridge = gameBridge(nodes);
    if (!bridge || errorDialogSnapshot().blocked) return false;
    bridge.farmModal.open(modalName, data);
    _snapTick = -1;
    return true;
  }

  function randomCropId() {
    return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10).padEnd(8, "0");
  }

  const CROP_GROW_SECONDS = {
    Sunflower: 60, Potato: 300, Rhubarb: 600, Pumpkin: 1800, Zucchini: 1800,
    Carrot: 3600, Yam: 3600, Cabbage: 7200, Broccoli: 7200, Soybean: 10800,
    Beetroot: 14400, Pepper: 14400, Cauliflower: 28800, Parsnip: 43200,
    Eggplant: 57600, Corn: 72000, Onion: 72000, Radish: 86400, Wheat: 86400,
    Turnip: 86400, Kale: 129600, Artichoke: 129600, Barley: 172800,
    Saltwort: 43200, "Crystal Leaf": 86400,
  };
  const FRUIT_GROW_SECONDS = {
    Tomato: 7200, Lemon: 14400, Blueberry: 21600, Orange: 28800,
    Apple: 43200, Banana: 43200, Celestine: 21600, Lunara: 43200, Duskberry: 86400,
  };
  const FLOWER_GROW_DAYS = {
    "Sunpetal Seed": 1, "Bloom Seed": 2, "Lily Seed": 5,
    "Edelweiss Seed": 3, "Gladiolus Seed": 3, "Lavender Seed": 3, "Clover Seed": 3,
  };
  const BOOST_EXPIRY_MS = {
    "Super Totem": 7 * 86400000, "Time Warp Totem": 4 * 3600000,
    "Gourmet Hourglass": 6 * 3600000, "Harvest Hourglass": 9 * 3600000,
    "Timber Hourglass": 4 * 3600000, "Ore Hourglass": 5 * 3600000,
    "Orchard Hourglass": 8 * 3600000, "Blossom Hourglass": 12 * 3600000,
    "Fisher's Hourglass": 4 * 3600000,
    "Legendary Shrine": 24 * 3600000, "Obsidian Shrine": 14 * 86400000,
    "Trading Shrine": 30 * 86400000,
    "Sparrow Shrine": 7 * 86400000, "Toucan Shrine": 7 * 86400000,
    "Badger Shrine": 7 * 86400000, "Mole Shrine": 7 * 86400000,
    "Moth Shrine": 7 * 86400000, "Bantam Shrine": 7 * 86400000,
    "Fox Shrine": 7 * 86400000, "Stag Shrine": 7 * 86400000,
    "Collie Shrine": 7 * 86400000, "Tortoise Shrine": 7 * 86400000,
    "Boar Shrine": 7 * 86400000,
  };
  const GOLDEN_SHRINE_BUFFS = new Set([
    "Obsidian Shrine", "Sparrow Shrine", "Toucan Shrine", "Badger Shrine",
    "Mole Shrine", "Moth Shrine", "Bantam Shrine", "Fox Shrine",
    "Stag Shrine", "Collie Shrine", "Tortoise Shrine", "Boar Shrine",
  ]);
  const ONE_DAY_WEATHER_FROM = Date.UTC(2026, 11, 28);
  function collectibleSurfaces(game) {
    return [game?.collectibles, game?.home?.collectibles, game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles].filter(Boolean);
  }
  function hasBuiltCollectible(game, name, now = Date.now()) {
    return collectibleSurfaces(game).some(s =>
      Array.isArray(s?.[name]) && s[name].some(item =>
        Boolean(item && item.coordinates !== undefined && item.coordinates !== null &&
          Number(item.readyAt ?? 0) <= now && !item.used)
      )
    );
  }
  function goldenShrinePeriods(game) {
    const periods = [];
    for (const s of collectibleSurfaces(game)) {
      for (const item of s["Golden Shrine"] || []) {
        if (item?.coordinates !== undefined && Number.isFinite(item?.placedAt)) {
          periods.push({ from: item.placedAt, to: Number.MAX_SAFE_INTEGER });
        }
      }
    }
    for (const w of game?.boostHistory?.["Golden Shrine"] || []) {
      if (Number.isFinite(w?.from) && Number.isFinite(w?.to) && w.to > w.from) {
        periods.push({ from: w.from, to: w.to });
      }
    }
    return periods;
  }
  const WEATHER_GUARDIANS = {
    spring: "Spring Guardian",
    summer: "Summer Guardian",
    autumn: "Autumn Guardian",
    winter: "Winter Guardian",
  };
  const WEATHER_THREAT_ITEMS = {
    flood: "Sandbag",
    tornado: "Balk",
    insectPlague: "Pest Smoker",
    greatFreeze: "Thaw Stone",
    heavyRains: "Merino Wool Insulation",
  };
  const WEATHER_ITEM_EVENTS = {
    Sandbag: "flood",
    Balk: "tornado",
    "Pest Smoker": "insectPlague",
    "Thaw Stone": "greatFreeze",
    "Merino Wool Insulation": "heavyRains",
  };
  const FIRST_SEASON_WEEK_START_AT = Date.UTC(2024, 11, 16);
  function weatherSeasonAt(at) {
    const days = Math.floor((at - FIRST_SEASON_WEEK_START_AT) / 86400000);
    const weeks = Math.max(Math.floor(days / 7), 0);
    return ["spring", "summer", "autumn", "winter"][weeks % 4];
  }
  function weatherGuardianOutAt(game, startAt) {
    const guardian = WEATHER_GUARDIANS[weatherSeasonAt(startAt)];
    if (!guardian) return false;
    const placed = collectibleSurfaces(game).some(s =>
      (s?.[guardian] || []).some(p => p && p.coordinates !== undefined && (p.placedAt ?? 0) <= startAt));
    if (placed) return true;
    return (game?.boostHistory?.[guardian] || []).some(w =>
      Number.isFinite(w?.from) && Number.isFinite(w?.to) && w.from <= startAt && startAt < w.to);
  }
  function weatherIsCoveredByGuardian(game, event) {
    return Boolean(event?.name && event.name !== "heavyRains" && Number.isFinite(event.startAt) &&
      weatherGuardianOutAt(game, event.startAt));
  }
  function weatherEventsList(game) {
    if (game?.island?.type === "basic") return [];
    return Array.isArray(game?.weather?.forecast) ? game.weather.forecast : [];
  }
  function weatherFindUsedEvent(game, item, from, to, events) {
    const eventName = WEATHER_ITEM_EVENTS[item];
    if (!eventName) return undefined;
    return events.find(ev =>
      ev?.name === eventName && Number.isFinite(ev.startAt) && Number.isFinite(ev.endAt) &&
      ev.startAt < to && from < ev.endAt && !weatherIsCoveredByGuardian(game, ev));
  }
  function weatherItemUsedUntil(game, item, placement, events, now) {
    if (placement?.usedUntil !== undefined) return placement.usedUntil;
    if (!placement || placement.coordinates === undefined) return undefined;
    const from = Math.max(Number(placement.placedAt ?? 0), Number(placement.weatherCheckedUntil ?? 0));
    return weatherFindUsedEvent(game, item, from, now, events)?.endAt;
  }
  function weatherUnprotectedThreat(game, name, now = Date.now()) {
    const events = weatherEventsList(game);
    const event = events.find(ev =>
      ev?.name === name && Number.isFinite(ev.startAt) && Number.isFinite(ev.endAt) &&
      ev.startAt <= now && now < ev.endAt);
    if (!event || weatherIsCoveredByGuardian(game, event)) return null;
    const item = WEATHER_THREAT_ITEMS[name];
    if (item) {
      const covered = collectibleSurfaces(game).some(s =>
        (s?.[item] || []).some(p => {
          if (!p || p.coordinates === undefined) return false;
          const usedUntil = weatherItemUsedUntil(game, item, p, events, now);
          return usedUntil === undefined || usedUntil === event.endAt;
        }));
      if (covered) return null;
    }
    return event;
  }
  function isBuildingTornadoDisabled(game, name, id = undefined, now = Date.now()) {
    if (!game || !name) return false;
    const pick = game.weather?.tornado;
    if (!Array.isArray(pick?.buildings) || !pick.buildings.length) return false;
    const hasForecast = Array.isArray(game.weather?.forecast);
    if (hasForecast) {
      const active = weatherUnprotectedThreat(game, "tornado", now);
      if (!active || pick.startAt !== active.startAt) return false;
    } else {
      const calTornado = game.calendar?.tornado;
      if (calTornado && (calTornado.protected || new Date(calTornado.startedAt || 0).getTime() <= now - 86400000)) return false;
      if (!calTornado && (!pick.startAt || pick.startAt <= now - 86400000)) return false;
    }
    const copies = (game.buildings?.[name] || []).filter(b => id === undefined || b?.id === id);
    const placed = copies.filter(b => b?.coordinates !== undefined);
    const checked = id === undefined && placed.length > 0 ? placed : copies;
    return checked.length > 0 && checked.every(b =>
      pick.buildings.some(p => p?.name === name && p?.id === b?.id));
  }
  function weatherFloodWindows(game) {
    const events = weatherEventsList(game);
    const floods = events.filter(ev => ev?.name === "flood" && Number.isFinite(ev.startAt) && Number.isFinite(ev.endAt) && ev.endAt > ev.startAt);
    if (!floods.length) return [];
    const surfaces = collectibleSurfaces(game);
    const sandbagHistory = (game?.boostHistory?.Sandbag || []).filter(w => Number.isFinite(w?.from) && Number.isFinite(w?.to) && w.to > w.from);
    const placedSandbags = surfaces.flatMap(s => (s?.Sandbag || []).filter(p => p && p.coordinates !== undefined));
    const uncovered = [];
    for (const ev of floods) {
      if (weatherIsCoveredByGuardian(game, ev)) continue;
      const covers = [];
      for (const w of sandbagHistory) {
        const from = Math.max(ev.startAt, w.from), to = Math.min(ev.endAt, w.to);
        if (to > from) covers.push({ from, to, speed: 1 });
      }
      for (const p of placedSandbags) {
        const matched = p.usedUntil !== undefined
          ? p.usedUntil === ev.endAt
          : weatherFindUsedEvent(game, "Sandbag", Math.max(Number(p.placedAt ?? 0), Number(p.weatherCheckedUntil ?? 0)), Number.MAX_SAFE_INTEGER, events) === ev;
        if (!matched) continue;
        const from = Math.max(ev.startAt, Number(p.placedAt ?? 0));
        if (ev.endAt > from) covers.push({ from, to: ev.endAt, speed: 1 });
      }
      const mergedCovers = mergeBoostWindows(covers);
      let cursor = ev.startAt;
      for (const c of mergedCovers) {
        if (c.from > cursor) uncovered.push({ from: cursor, to: c.from, speed: 0.5 });
        cursor = Math.max(cursor, c.to);
      }
      if (cursor < ev.endAt) uncovered.push({ from: cursor, to: ev.endAt, speed: 0.5 });
    }
    return mergeBoostWindows(uncovered);
  }
  function mergeBoostWindows(windows) {
    const valid = (windows || []).filter(w => Number.isFinite(w?.from) && Number.isFinite(w?.to) && w.to > w.from);
    if (valid.length <= 1) return valid.map(w => ({ from: w.from, to: w.to, speed: w.speed }));
    const sorted = valid.map(w => ({ from: w.from, to: w.to, speed: w.speed })).sort((a, b) => a.from - b.from || a.to - b.to);
    const merged = [sorted[0]];
    for (let i = 1; i < sorted.length; i++) {
      const prev = merged[merged.length - 1], cur = sorted[i];
      if (cur.from <= prev.to) prev.to = Math.max(prev.to, cur.to);
      else merged.push(cur);
    }
    return merged;
  }
  const TOTEM_BOOST_NAMES = new Set(["Super Totem", "Time Warp Totem"]);
  function collectBoostWindows(game, speedMap, extra = []) {
    const windows = [...extra];
    const surfaces = collectibleSurfaces(game);
    const goldenPeriods = goldenShrinePeriods(game);
    const totemRaw = [];
    let totemSpeed = 2;
    for (const [name, speed] of Object.entries(speedMap)) {
      const dur = BOOST_EXPIRY_MS[name];
      if (!dur) continue;
      const isTotem = TOTEM_BOOST_NAMES.has(name);
      const bucket = isTotem ? totemRaw : [];
      if (isTotem) totemSpeed = speed;
      for (const s of surfaces) {
        for (const item of s[name] || []) {
          if (item?.coordinates === undefined && item?.removedAt === undefined) continue;
          if (!Number.isFinite(item?.createdAt)) continue;
          const exp = item.createdAt + dur + (item.extendedMs || 0);
          const to = item.removedAt !== undefined ? Math.min(exp, item.removedAt) : exp;
          if (to > item.createdAt) bucket.push({ from: item.createdAt, to, speed });
        }
      }
      for (const w of game?.boostHistory?.[name] || []) {
        if (w?.to > w?.from) bucket.push({ from: w.from, to: w.to, speed });
      }
      if (GOLDEN_SHRINE_BUFFS.has(name)) {
        for (const p of goldenPeriods) bucket.push({ from: p.from, to: p.to, speed });
      }
      if (!isTotem && bucket.length) windows.push(...mergeBoostWindows(bucket));
    }
    if (totemRaw.length) {
      windows.push(...mergeBoostWindows(totemRaw.map(w => ({ from: w.from, to: w.to, speed: totemSpeed }))));
    }
    return windows;
  }
  function workAccruedAt(startedAt, at, windows) {
    if (at <= startedAt) return 0;
    const clipped = windows.map(w => ({ from: Math.max(w.from, startedAt), to: w.to, speed: w.speed })).filter(w => w.to > w.from);
    if (!clipped.length) return at - startedAt;
    const bounds = [...new Set([startedAt, ...clipped.flatMap(w => [w.from, w.to])])].sort((a, b) => a - b);
    let work = 0;
    for (let i = 0; i < bounds.length - 1; i++) {
      const from = bounds[i], to = bounds[i + 1];
      if (at <= from) return work;
      const mid = (from + to) / 2;
      const speed = clipped.reduce((acc, w) => (w.from <= mid && mid < w.to ? acc * w.speed : acc), 1);
      work += (Math.min(at, to) - from) * speed;
      if (at <= to) return work;
    }
    const tail = bounds[bounds.length - 1];
    return at > tail ? work + (at - tail) : work;
  }
  function computeReadyAt(startedAt, baseDurationMs, windows) {
    if (baseDurationMs <= 0) return startedAt;
    const clipped = windows.map(w => ({ from: Math.max(w.from, startedAt), to: w.to, speed: w.speed })).filter(w => w.to > w.from);
    if (!clipped.length) return startedAt + baseDurationMs;
    const bounds = [...new Set([startedAt, ...clipped.flatMap(w => [w.from, w.to])])].sort((a, b) => a - b);
    let acc = 0;
    for (let i = 0; i < bounds.length - 1; i++) {
      const from = bounds[i], to = bounds[i + 1], mid = (from + to) / 2;
      const speed = clipped.reduce((s, w) => (w.from <= mid && mid < w.to ? s * w.speed : s), 1);
      const segWork = (to - from) * speed;
      if (acc + segWork >= baseDurationMs) return from + (baseDurationMs - acc) / speed;
      acc += segWork;
    }
    return bounds[bounds.length - 1] + (baseDurationMs - acc);
  }
  function phaserPlotWeatherLocked(id, plot, game, now) {
    const freezeEv = weatherUnprotectedThreat(game, "greatFreeze", now);
    if (freezeEv && game?.weather?.greatFreeze?.startAt === freezeEv.startAt &&
      Array.isArray(game.weather.greatFreeze.plotIds)) {
      return game.weather.greatFreeze.plotIds.includes(id) ||
        game.weather.greatFreeze.plotIds.includes(String(id));
    }
    if (weatherEventsList(game).some(ev =>
      ev?.name === "greatFreeze" && Number.isFinite(ev.startAt) && Number.isFinite(ev.endAt) &&
      ev.startAt <= now && now < ev.endAt)) {
      return false;
    }
    const cal = game?.calendar;
    if (!cal) return false;
    const active = ["tornado", "tsunami", "greatFreeze"].find(ev => {
      const e = cal[ev];
      return e?.startedAt && new Date(e.startedAt).getTime() > now - 86400000 && !e.protected;
    });
    if (!active) return false;
    const frozen = game.weather?.greatFreeze?.plotIds || game.calendar?.greatFreeze?.plotIds;
    if (active === "greatFreeze" && Array.isArray(frozen)) return frozen.includes(id) || frozen.includes(String(id));
    return Boolean(plot?.weather?.[active]);
  }
  function phaserPlotFertile(id, game, now = Date.now()) {
    const initial = game.island?.type === "basic" ? 17 : 18;
    const hasWell = (game.buildings?.["Water Well"] || []).some(b => b?.coordinates !== undefined);
    let effectiveLevel = Number(game.waterWell?.level || 1);
    if (Number(game.waterWell?.upgradeReadyAt || 0) > now) effectiveLevel = Math.max(0, effectiveLevel - 1);
    const supported = !hasWell ? initial : (effectiveLevel >= 4 ? Infinity : effectiveLevel * 8 + initial);
    const placedIds = Object.entries(game.crops || {})
      .filter(([, p]) => p && p.x !== undefined && p.y !== undefined)
      .sort(([, a], [, b]) => (Number(a.createdAt || 0) > Number(b.createdAt || 0) ? 1 : -1))
      .map(([plotId]) => plotId);
    const pos = placedIds.indexOf(String(id));
    return pos !== -1 && pos < supported;
  }
  let _lastCropDiagAt = 0;
  function phaserCropWindows(plot, game) {
    const extra = [];
    if (plot?.fertiliser?.name === "Rapid Root" || plot?.fertiliser?.name === "Sproutroot Surprise") {
      extra.push({ from: plot.fertiliser.fertilisedAt || 0, to: Number.MAX_SAFE_INTEGER, speed: 2 });
    }
    const powerHour = game.buffs?.["Power hour"];
    if (Number.isFinite(powerHour?.startedAt) && Number.isFinite(powerHour?.durationMS) && powerHour.durationMS > 0) {
      extra.push({ from: powerHour.startedAt, to: powerHour.startedAt + powerHour.durationMS, speed: 2 });
    }
    for (const w of game.boostHistory?.["Power hour"] || []) {
      if (w?.to > w?.from && w.from !== powerHour?.startedAt) extra.push({ from: w.from, to: w.to, speed: 2 });
    }
    const surfaces = collectibleSurfaces(game);
    const guardianNames = ["Spring Guardian", "Summer Guardian", "Autumn Guardian", "Winter Guardian"];
    const hasGuardian = guardianNames.some(g => surfaces.some(s => s?.[g]?.some(i => i?.coordinates)) || (game.boostHistory?.[g]?.length > 0));
    const hasShadeCloth = surfaces.some(s => s?.["Shade Cloth"]?.some(i => i?.coordinates)) || (game.boostHistory?.["Shade Cloth"]?.length > 0);
    const weatherForecast = Array.isArray(game.weather?.forecast) ? game.weather.forecast : [];
    const weatherSunshowers = weatherForecast.filter(ev => ev?.name === "sunshower" && Number.isFinite(ev.startAt) && Number.isFinite(ev.endAt) && ev.endAt > ev.startAt);
    for (const ev of weatherSunshowers) {
      const oneDay = ev.startAt >= ONE_DAY_WEATHER_FROM || (ev.endAt - ev.startAt) <= 86400000;
      const speed = oneDay
        ? (hasGuardian && hasShadeCloth ? 4 : (hasGuardian || hasShadeCloth ? 3 : 2))
        : (hasGuardian && hasShadeCloth ? 2 : (hasGuardian || hasShadeCloth ? 1.6 : 1.3));
      extra.push({ from: ev.startAt, to: ev.endAt, speed });
    }
    extra.push(...weatherFloodWindows(game));
    if (!weatherSunshowers.length) {
      const sunshowerAt = game.calendar?.sunshower?.startedAt;
      const sunHist = game.boostHistory?.Sunshower || [];
      const calSun = [];
      for (const w of sunHist) if (w?.to > w?.from) calSun.push({ from: w.from, to: w.to });
      if (Number.isFinite(sunshowerAt) && !sunHist.some(w => w?.from === sunshowerAt)) {
        const d = new Date(sunshowerAt);
        const endOfDay = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
        if (endOfDay > sunshowerAt) calSun.push({ from: sunshowerAt, to: endOfDay });
      }
      for (const w of calSun) {
        extra.push({ from: w.from, to: w.to, speed: 2 });
        if (hasGuardian) extra.push({ from: w.from, to: w.to, speed: 2 });
      }
    }
    return collectBoostWindows(game, {
      "Sparrow Shrine": 1.35, "Harvest Hourglass": 1.35, "Super Totem": 2, "Time Warp Totem": 2,
    }, extra);
  }
  function phaserCropReady(plot, game, now) {
    const crop = plot?.crop;
    if (!crop) return false;
    const baseMs = crop.baseDurationMs ?? (CROP_GROW_SECONDS[crop.name] || 60) * 1000;
    return workAccruedAt(crop.plantedAt, now, phaserCropWindows(plot, game)) >= baseMs;
  }
  function phaserFruitStage(patch, game, now) {
    const fruit = patch?.fruit;
    if (!fruit) return "Empty";
    if (Number(fruit.harvestsLeft || 0) <= 0) return "Dead";
    const startedAt = fruit.harvestedAt || fruit.plantedAt;
    const baseMs = fruit.baseDurationMs ?? (FRUIT_GROW_SECONDS[fruit.name] || 7200) * 1000;
    const extra = [
      ...(patch.fertiliser?.name === "Turbofruit Mix"
        ? [{ from: patch.fertiliser.fertilisedAt || 0, to: Number.MAX_SAFE_INTEGER, speed: 1.25 }] : []),
      ...weatherFloodWindows(game),
    ];
    const windows = collectBoostWindows(game, {
      "Super Totem": 2, "Time Warp Totem": 2, "Orchard Hourglass": 1.35, "Toucan Shrine": 1.35,
    }, extra);
    if (workAccruedAt(startedAt, now, windows) < baseMs) return fruit.harvestedAt ? "Replenishing" : "Seedling";
    return "Replenished";
  }
  function phaserTreeReadyAt(tree, game) {
    const baseMs = tree.wood?.baseDurationMs ?? 7200 * 1000;
    const windows = collectBoostWindows(game, {
      "Super Totem": 2, "Time Warp Totem": 2, "Timber Hourglass": 1.35, "Badger Shrine": 1.35,
    }, weatherFloodWindows(game));
    return computeReadyAt(Number(tree.wood?.choppedAt || 0), baseMs, windows);
  }
  function phaserStoneReadyAt(rock, game) {
    const baseMs = rock.stone?.baseDurationMs ?? 14400 * 1000;
    const windows = collectBoostWindows(game, {
      "Super Totem": 2, "Time Warp Totem": 2, "Ore Hourglass": 2, "Badger Shrine": 1.35,
    }, weatherFloodWindows(game));
    return computeReadyAt(Number(rock.stone?.minedAt || 0), baseMs, windows);
  }

  function clickHost(f) {
    for (let p = f.return, depth = 0; p && depth < 15; p = p.return, depth++) {
      if (p.stateNode instanceof HTMLElement && typeof p.memoizedProps?.onClick === "function")
        return p.stateNode;
    }
    return null;
  }

  function resourceID(f, table) {
    for (let p = f, depth = 0; p && depth < 20; p = p.return, depth++) {
      const id = p.memoizedProps?.id;
      if (id != null && Object.hasOwn(table || {}, id)) return String(id);
    }
    return null;
  }

  function fingerprint(resource) {
    return JSON.stringify(resource);
  }

  function recoveringTreeID(f, trees) {
    const p = f.memoizedProps;
    if (!Number.isFinite(p?.timeLeft) || p.timeLeft <= 0 || !p.island || !p.season)
      return null;
    const id = resourceID(f, trees), tree = id === null ? null : trees[id];
    if (!tree?.wood) return null;
    if (p.name === (tree.name ?? "Tree")) return id;
    if (p.name !== undefined) return null;
    const stack = f.child ? [f.child] : [];
    let visited = 0;
    while (stack.length && visited++ < 500) {
      const child = stack.pop(), src = child.memoizedProps?.src;
      if (typeof src === "string" && /\/resources\/(?:tree\/[^?#]*|[^/?#]*)stump[^/?#]*\.(png|webp)/i.test(src))
        return id;
      if (child.sibling) stack.push(child.sibling);
      if (child.child) stack.push(child.child);
    }
    return null;
  }


  const compostTypes = { "Compost Bin": "compost-bin", "Turbo Composter": "compost-turbo", "Premium Composter": "compost-premium" };
  const compostRetry = new Map();
  const compostBlocked = new Map();
  function requirementsAvailable(requirements, game) {
    return Object.entries(requirements.resources || {}).every(([name, amount]) =>
      Number(game.inventory?.[name] || 0) >= Number(amount)) &&
      Number(game.coins || 0) >= Number(requirements.coins || 0);
  }
  let saltNodeTask = null, nextSaltNodeCheck = 0;
  const saltNodeCooldown = new Map();
  function saltNodeFiberId(f, saltNodes) {
    for (let p = f, depth = 0; p && depth < 20; p = p.return, depth++) {
      const props = p.memoizedProps;
      for (const candidate of [props?.id, props?.nodeId, props?.saltNodeId, p.key]) {
        if (candidate != null && Object.hasOwn(saltNodes, candidate)) return String(candidate);
      }
    }
    return null;
  }
  function saltNodeReady(node, now = Date.now()) {
    const s = node?.salt;
    if (!s) return false;
    return Number(s.storedCharges || 0) > 0 ||
      (Number.isFinite(Number(s.nextChargeAt)) && Number(s.nextChargeAt) <= now);
  }
  function syncSaltNodeStatus(game, force = false) {
    const el = uiEl("salt-node-status");
    if (!el || !game) return;
    syncSaltNodeStatus._lastGame = game;
    if (!force && ((typeof document !== "undefined" && document.hidden) ||
      (typeof isMinimized !== "undefined" && isMinimized) || uiEl("salt-node-settings")?.hidden)) return;
    const saltNodes = game.saltFarm?.nodes || game.saltNodes;
    const rakes = Number(game.inventory?.["Salt Rake"] || 0);
    let nextText;
    if (!saltNodes || typeof saltNodes !== "object" || !Object.keys(saltNodes).length) {
      nextText = `Salt Nodes: chưa mở khóa · Salt Rake: ${rakes}.`;
    } else {
      const now = Date.now();
      const list = Object.values(saltNodes);
      const readyNodes = list.filter(n => saltNodeReady(n, now)).length;
      const nextTimes = list.map(n => Number(n?.salt?.nextChargeAt)).filter(t => Number.isFinite(t) && t > now);
      const nextStr = nextTimes.length ? new Date(Math.min(...nextTimes)).toLocaleTimeString("vi-VN") : "—";
      nextText = readyNodes > 0
        ? `Salt Nodes: ${readyNodes}/${list.length} ô sẵn sàng cào · Salt Rake: ${rakes}.`
        : `Salt Nodes: ${list.length} ô đang hồi (mốc tiếp: ${nextStr}) · Salt Rake: ${rakes}.`;
    }
    if (el.textContent !== nextText) el.textContent = nextText;
  }
  function findSaltNodeCandidate(game, nodes) {
    const saltNodes = game.saltFarm?.nodes || game.saltNodes;
    if (!saltNodes || typeof saltNodes !== "object") return null;
    const now = Date.now();
    const readyIds = Object.keys(saltNodes).filter(id =>
      (saltNodeCooldown.get(id) || 0) <= now && saltNodeReady(saltNodes[id], now));
    if (!readyIds.length) return null;
    for (const f of nodes) {
      const el = f.stateNode;
      const p = f.memoizedProps;
      if (!(el instanceof HTMLElement) || typeof p?.onClick !== "function") continue;
      const id = saltNodeFiberId(f, saltNodes);
      if (id === null || !readyIds.includes(id)) continue;
      let hasSaltAnc = false, blocked = false;
      for (let anc = f, depth = 0; anc && depth < 12; anc = anc.return, depth++) {
        const ap = anc.memoizedProps;
        if (ap?.charges !== undefined && Number(ap.charges) <= 0) { blocked = true; break; }
        if (ap?.canHarvest === false) { blocked = true; break; }
        if (ap?.salt || ap?.node?.salt ||
          /salt/i.test(`${ap?.name || ""} ${anc.type?.displayName || ""} ${anc.type?.name || ""}`))
          hasSaltAnc = true;
      }
      if (blocked || !visible(el) || !hitPoint(el)) continue;
      const imgs = [...el.querySelectorAll("img")];
      if (imgs.some(img => /salt[_-]?(?:node[_-]?)?0\b|empty/i.test(img.src))) continue;
      const hasSaltImg = imgs.some(img => /salt/i.test(`${img.src} ${img.alt}`) &&
        !/stone|rock|tree|wood|shed|sculpture|gnome|lick|rake/i.test(`${img.src} ${img.alt}`));
      if (!hasSaltAnc && !hasSaltImg) continue;
      return {
        key: `saltNode:${id}`, id, el, action: "cào muối",
        before: fingerprint(saltNodes[id]),
        beforeSalt: Number(game.inventory?.Salt || 0),
        sentAt: performance.now(),
      };
    }
    const board = document.getElementById("game-board");
    if (board) {
      for (const img of board.querySelectorAll("img")) {
        if (!visible(img)) continue;
        const label = `${img.src} ${img.alt}`;
        if (!/salt/i.test(label) || /stone|rock|tree|wood|shed|sculpture|gnome|lick|rake|bag|jar|salt[_-]?(?:node[_-]?)?0\b|empty/i.test(label)) continue;
        const el = clickableElement(img);
        if (!el || !board.contains(el) || !hitPoint(el)) continue;
        const key = img.src.split(/[?#]/)[0];
        if ((saltNodeCooldown.get(key) || 0) > now) continue;
        return {
          key: `saltNode:${key}`, id: null, cooldownKey: key, el, action: "cào muối",
          before: fingerprint(saltNodes),
          beforeSalt: Number(game.inventory?.Salt || 0),
          sentAt: performance.now(),
        };
      }
    }
    const bridge = gameBridge(nodes);
    const isPhaser = Boolean(bridge && (typeof document === "undefined" || !document.getElementById("genesisBlock")));
    if (isPhaser && readyIds.length) {
      const id = readyIds[0];
      return {
        key: `saltNode:${id}`, id, phaser: true, bridge, action: "cào muối",
        event: { type: "salt.harvested", id: String(id) },
        before: fingerprint(saltNodes[id]),
        beforeSalt: Number(game.inventory?.Salt || 0),
        sentAt: performance.now(),
      };
    }
    return null;
  }
  function tickSaltNode(game, nodes, saveState) {
    if (saltNodeTask) {
      const saltNodes = game.saltFarm?.nodes || game.saltNodes;
      const current = saltNodeTask.id != null ? saltNodes?.[saltNodeTask.id] : saltNodes;
      const changed = (current && fingerprint(current) !== saltNodeTask.before) ||
        Number(game.inventory?.Salt || 0) > saltNodeTask.beforeSalt;
      if (changed) {
        log(`Đã cào muối ở Salt Node${saltNodeTask.id != null ? ` ${saltNodeTask.id}` : ""}.`, "success");
        if (saveState.unsaved > 0 && !saving) saving = { started: Date.now(), clicked: false };
        saltNodeTask = null;
        nextSaltNodeCheck = Date.now() + 800;
        return false;
      }
      if (performance.now() - saltNodeTask.sentAt > 8000) {
        saltNodeCooldown.set(saltNodeTask.cooldownKey || saltNodeTask.id, Date.now() + 60000);
        saltNodeTask = null;
        nextSaltNodeCheck = Date.now() + 2000;
        return false;
      }
      status.textContent = `Đang chờ xác nhận cào muối Salt Node${saltNodeTask.id != null ? ` ${saltNodeTask.id}` : ""}...`;
      return true;
    }
    if (!enabled.saltNode || Date.now() < nextSaltNodeCheck ||
      activeKind || pending || preparedTarget || itemSelection || power || saving ||
      woodRow || saltTask || axeRestockTask || seedBuyTask || henTask || compostTask ||
      honeyTask || !saveState.playing || saveState.autosaving) return false;
    const hasIdol = typeof hasBuiltCollectible === "function"
      ? hasBuiltCollectible(game, "Ascended Idol")
      : [game?.collectibles, game?.home?.collectibles, game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles]
          .filter(Boolean).some(s => Array.isArray(s?.["Ascended Idol"]) && s["Ascended Idol"].some(item =>
            Boolean(item && item.coordinates !== undefined && item.coordinates !== null &&
              Number(item.readyAt ?? 0) <= Date.now() && !item.used)));
    if (!hasIdol && Number(game.inventory?.["Salt Rake"] || 0) < 1) return false;
    nextSaltNodeCheck = Date.now() + 5000;
    const candidate = findSaltNodeCandidate(game, nodes);
    if (!candidate) return false;
    if (candidate.phaser && !hasIdol) candidate.bridge?.selectItem?.("Salt Rake");
    if (click(candidate)) {
      saltNodeTask = candidate;
      return true;
    }
    return false;
  }

  let compostTask = null;
  let saltTask = null, nextSaltCheck = 0, agingRackCap = null;
  const saltDeferUntil = new Map();
  let saltFishSignature = null;
  function syncSaltFishOptions(game) {
    const sig = SALT_FISH_NAMES.map(name => Number(game.inventory?.[name] || 0)).join(",");
    if (sig === saltFishSignature) return;
    saltFishSignature = sig;
    for (let rank = 1; rank <= 4; rank++) {
      const select = uiEl(`salt-fish-${rank}`);
      if (!select) continue;
      const old = select.value;
      const available = SALT_FISH_NAMES;
      select.replaceChildren(new Option(`Cá ${rank}`, "none"), ...available.map(name => new Option(`${name} · ${Number(game.inventory?.[name] || 0)}`, name)));
      select.value = available.includes(old) ? old : "none";
      priorityRenderers.get(select)?.();
    }
  }
  function selectedSaltFish(game) {
    syncSaltFishOptions(game);
    const ager = Math.max(0, Math.min(3, Math.floor(Number(game.bumpkin?.skills?.Ager || 0))));
    const fishCost = ager ? ager + 1 : 1;
    for (let rank = 1; rank <= 4; rank++) {
      const fish = uiEl(`salt-fish-${rank}`)?.value;
      const amount = Number(uiEl(`salt-fish-amount-${rank}`)?.value || 0);
      const owned = Number(game.inventory?.[fish] || 0);
      if (fish && fish !== "none" && Number.isInteger(amount) && amount > 0 && owned >= fishCost)
        return { fish, amount: Math.min(amount, Math.floor(owned / fishCost)), rank };
    }
    return null;
  }
  function fermentationWork(game, now = Date.now()) {
    if (!uiEl("auto-fermentation")?.checked) return null;
    const placed = (game.buildings?.["Aging Shed"] || []).some(b => b.coordinates && Number(b.readyAt) <= now);
    const fermJobs = game.agingShed?.racks?.fermentation;
    if (!placed || !Array.isArray(fermJobs)) return null;
    if (fermJobs.some(job => Number(job.readyAt) <= now)) return { action: "Collect", rack: "fermentation" };
    const maxSlots = Math.max(1, Math.min(6, Number(game.agingShed?.level) || 1));
    const ager = Math.max(0, Math.min(3, Math.floor(Number(game.bumpkin?.skills?.Ager || 0))));
    const mult = ager ? ager + 1 : 1;
    for (let rank = 1; rank <= 4; rank++) {
      const recipe = uiEl(`ferm-recipe-${rank}`)?.value;
      const amount = Number(uiEl(`ferm-amount-${rank}`)?.value || 0);
      if (!recipe || recipe === "none" || !Number.isInteger(amount) || amount <= 0) continue;
      const def = FERMENTATION_RECIPES[recipe];
      if (!def) continue;
      const [timed, ingredients] = def;
      if (timed && fermJobs.length >= maxSlots) continue;
      const entries = Object.entries(ingredients);
      const hasAll = entries.every(([ing, qty]) => Number(game.inventory?.[ing] || 0) >= qty * mult);
      if (!hasAll) continue;
      const checkIng = entries[0]?.[0] || null;
      return {
        action: "Start", rack: "fermentation", recipe, rank, timed: Boolean(timed),
        checkIng, beforeIng: checkIng ? Number(game.inventory?.[checkIng] || 0) : 0,
      };
    }
    return null;
  }
  function saltWork(game, now = Date.now()) {
    const spiceJobs = game.agingShed?.racks?.spice;
    const agingJobs = game.agingShed?.racks?.aging || [];
    const placed = (game.buildings?.["Aging Shed"] || []).some(b => b.coordinates && Number(b.readyAt) <= now);
    if (!placed || !Array.isArray(spiceJobs)) return null;
    const readyAging = agingJobs.find(job => Number(job.readyAt) <= now);
    if (readyAging) return { action: "Collect", id: readyAging.id, rack: "aging" };
    const readySpice = spiceJobs.find(job => job.recipe === "Refined Salt" && Number(job.readyAt) <= now);
    if (readySpice) return { action: "Collect", id: readySpice.id };
    const slots = Math.max(1, Math.min(6, Number(game.agingShed.level) || 1));
    const agingCap = agingRackCap ? Math.min(slots, agingRackCap) : slots;
    const deferMap = typeof saltDeferUntil !== "undefined" ? saltDeferUntil : null;
    const fishEnabled = typeof ui === "undefined" || uiEl("auto-salt-fish")?.checked;
    const refinedEnabled = typeof ui === "undefined" || uiEl("auto-refined-salt")?.checked !== false;
    const isDeliverySalt = typeof deliverySaltRequest !== "undefined" && Boolean(deliverySaltRequest);
    if (isDeliverySalt) {
      const reqs = Array.isArray(deliverySaltRequest.requests)
        ? deliverySaltRequest.requests
        : [deliverySaltRequest];
      for (const req of reqs) {
        if (!req || req.collectOnly) continue;
        const rack = req.rack === "aging" ? "aging" : "spice";
        const recipe = req.recipe || (rack === "spice" ? "Refined Salt" : "");
        if (!recipe) continue;
        if (Number(req.needed) > 0 && req.item) {
          const owned = Number(game.inventory?.[req.item] || 0);
          const rackJobs = rack === "aging" ? agingJobs : spiceJobs;
          const queued = rackJobs.filter(j => (rack === "aging" ? j.fish : j.recipe) === recipe).length;
          if (owned + queued >= Number(req.needed)) continue;
        }
        if (!saltCanStartJob(game, rack, recipe, agingCap, now, deferMap)) continue;
        if (rack === "aging") {
          return { action: "Start", recipe, amount: 1, rank: null, rack: "aging", deliveryItem: req.item };
        }
        return { action: "Start", recipe, rack: "spice", deliveryItem: req.item };
      }
      return null;
    }
    const fish = fishEnabled && typeof selectedSaltFish === "function" ? selectedSaltFish(game) : null;
    if (fish && saltCanStartJob(game, "aging", fish.fish, agingCap, now, deferMap))
      return { action: "Start", recipe: fish.fish, amount: fish.amount, rank: fish.rank, rack: "aging" };
    const refinedAmtRaw = typeof uiEl === "function" ? String(uiEl("refined-salt-amount")?.value ?? "").trim() : "";
    const refinedQuotaOk = refinedAmtRaw === "" || (Number.isInteger(Number(refinedAmtRaw)) && Number(refinedAmtRaw) > 0);
    if (refinedEnabled && refinedQuotaOk && saltCanStartJob(game, "spice", "Refined Salt", agingCap, now, deferMap))
      return { action: "Start", recipe: "Refined Salt", rack: "spice" };
    return null;
  }
  function saltDeferKey(rack, recipe) {
    return `${rack === "aging" ? "aging" : "spice"}:${String(recipe || "Refined Salt")}`;
  }
  function saltIsDeferred(deferMap, rack, recipe, now = Date.now()) {
    if (!(deferMap instanceof Map)) return false;
    const until = Number(deferMap.get(saltDeferKey(rack, recipe)) || 0);
    return until > now;
  }
  const AGING_FISH_BASE_XP = {
    Anchovy: 80, Angelfish: 250, "Barred Knifejaw": 580, Blowfish: 170,
    "Blue Marlin": 200, Butterflyfish: 110, Clownfish: 210, Cobia: 310,
    Coelacanth: 410, "Football fish": 200, Halibut: 220, "Hammerhead shark": 750,
    "Horse Mackerel": 250, "Mahi Mahi": 200, "Moray Eel": 220, Muskellunge: 250,
    Napoleanfish: 180, Oarfish: 220, "Olive Flounder": 180, Parrotfish: 440,
    Porgy: 250, Ray: 430, "Red Snapper": 100, "Rock Blackfish": 320,
    "Saw Shark": 1920, "Sea Bass": 140, "Sea Horse": 240, Squid: 250,
    Sunfish: 200, Surgeonfish: 210, Tilapia: 190, Trout: 330,
    Tuna: 200, Walleye: 210, Weakfish: 210, "Whale Shark": 1370,
    "White Shark": 2000, "Zebra Turkeyfish": 220,
  };
  function agingSaltCost(fish, game) {
    const baseXP = AGING_FISH_BASE_XP[fish];
    const maxXP = baseXP
      ? (baseXP <= 200 ? baseXP * 3 : baseXP <= 330 ? baseXP * 4 : baseXP * 5)
      : 0;
    const baseCost = baseXP ? Math.round(maxXP / 50) : 1;
    const ager = Math.max(0, Math.min(3, Math.floor(Number(game?.bumpkin?.skills?.Ager || 0))));
    const mult = ager ? ager + 1 : 1;
    let cost = baseCost * mult;
    const hasSurferHair = Object.values(game?.bumpkin?.equipped || {}).includes("Surfer Hair") ||
      Object.values(game?.farmHands?.bumpkins || {}).some(h => Object.values(h?.equipped || {}).includes("Surfer Hair"));
    if (hasSurferHair) cost *= 0.5;
    return cost;
  }
  function saltCanStartJob(game, rack, recipe, agingCap = null, now = Date.now(), deferMap = null) {
    const placed = (game?.buildings?.["Aging Shed"] || []).some(b => b.coordinates && Number(b.readyAt) <= now);
    const spiceJobs = game?.agingShed?.racks?.spice;
    const agingJobs = game?.agingShed?.racks?.aging || [];
    if (!placed || !Array.isArray(spiceJobs) || !recipe) return false;
    const normRack = rack === "aging" ? "aging" : "spice";
    if (saltIsDeferred(deferMap, normRack, recipe, now)) return false;
    const slots = Math.max(1, Math.min(6, Number(game.agingShed?.level) || 1));
    const cap = agingCap ? Math.min(slots, agingCap) : slots;
    const ager = Math.max(0, Math.min(3, Math.floor(Number(game.bumpkin?.skills?.Ager || 0))));
    const mult = ager ? ager + 1 : 1;
    if (normRack === "aging") {
      if (agingJobs.length >= cap) return false;
      return Number(game.inventory?.[recipe] || 0) >= 1 * mult && Number(game.inventory?.Salt || 0) >= agingSaltCost(recipe, game);
    }
    if (spiceJobs.length >= slots) return false;
    return Number(game.inventory?.Salt || 0) >= 10 * mult;
  }
  function tickSalt(startGame = null, sharedNodes = null) {
    const isDeliverySalt = typeof deliverySaltRequest !== "undefined" && Boolean(deliverySaltRequest);
    const resolveSaltDispatch = (nodes, context) => {
      const service = context?.gameService;
      const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
      return bridge?.dispatch ? (evt => bridge.dispatch(evt)) : (service?.send ? (evt => service.send(evt)) : null);
    };
    const startSaltDirect = (work, game, dispatch) => {
      const now = Date.now();
      const rack = work.rack === "aging" ? "aging" : "spice";
      const recipe = work.recipe || (rack === "spice" ? "Refined Salt" : "");
      const rackJobs = game.agingShed?.racks?.[rack] || [];
      const jobId = work.action === "Start"
        ? (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10))
        : null;
      const evt = rack === "aging"
        ? (work.action === "Collect" ? { type: "agingRack.collected" } : { type: "agingRack.started", fish: recipe, slotId: jobId })
        : (work.action === "Collect" ? { type: "spiceRack.collected" } : { type: "spiceRack.started", recipe, jobId });
      try {
        dispatch(evt);
      } catch (err) {
        if (rack === "aging" && /slot/i.test(err?.message || "") && rackJobs.length > 0) {
          agingRackCap = rackJobs.length;
        }
        const nextReady = rackJobs.map(j => Number(j.readyAt)).filter(t => Number.isFinite(t) && t > now);
        const deferAt = nextReady.length ? Math.min(...nextReady) + 1000 : now + 60000;
        if (work.action === "Start" && typeof saltDeferUntil !== "undefined") {
          saltDeferUntil.set(saltDeferKey(rack, recipe), deferAt);
        }
        if (work.deliveryItem && typeof deliveryCookBlocked !== "undefined") {
          deliveryCookBlocked.set(work.deliveryItem, deferAt);
        }
        log(`${rack === "aging" ? "Aging cá" : "Refined Salt"}: gửi lệnh trực tiếp thất bại (${err?.message || "lỗi"}); hoãn ${recipe || work.action}.`, "warn");
        saltTask = null;
        if (typeof deliverySaltRequest !== "undefined" && deliverySaltRequest && !saltWork(game)) {
          deliverySaltRequest = null;
        }
        nextSaltCheck = now + 3000;
        return false;
      }
      saltTask = { ...work, rack, recipe, stage: "direct", jobId, before: rackJobs.map(j => j.id), at: now };
      if (typeof _snapTick === "number") _snapTick = -1;
      return true;
    };
    if (!saltTask) {
      if (!startGame || (!uiEl("auto-salt").checked && !isDeliverySalt) || Date.now() < nextSaltCheck ||
        activeKind || pending || preparedTarget || itemSelection || saving || power || henTask ||
        compostTask || honeyTask || seedBuyTask || axeRestockTask) return false;
      if (typeof isBuildingTornadoDisabled === "function" &&
        isBuildingTornadoDisabled(startGame, "Aging Shed", undefined, Date.now())) {
        const lbl = uiEl("ferm-status");
        if (lbl) lbl.textContent = "Aging Shed đang bị khóa bởi bão Tornado.";
        nextSaltCheck = Date.now() + 15000;
        return false;
      }
      const ferm = !isDeliverySalt && typeof fermentationWork === "function" ? fermentationWork(startGame) : null;
      if (ferm) {
        const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
        const dispatch = resolveSaltDispatch(nodes, context);
        if (dispatch) {
          const now = Date.now();
          const jobId = ferm.action === "Start"
            ? (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10))
            : null;
          const before = (startGame.agingShed?.racks?.fermentation || []).map(j => j.id);
          saltTask = { ...ferm, stage: "ferm", jobId, before, at: now };
          dispatch(ferm.action === "Collect"
            ? { type: "fermentation.collected" }
            : { type: "fermentation.started", recipe: ferm.recipe, jobId });
          if (typeof _snapTick === "number") _snapTick = -1;
          const lbl = uiEl("ferm-status");
          if (lbl) lbl.textContent = ferm.action === "Collect" ? "Fermentation: đang thu mẻ chín..." : `Fermentation: đang lên men ${ferm.recipe}...`;
          return true;
        }
      }
      const work = saltWork(startGame);
      if (!work) return false;
      const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
      const dispatch = resolveSaltDispatch(nodes, context);
      if (dispatch) {
        return startSaltDirect(work, startGame, dispatch);
      }
      saltTask = { ...work, stage: "open", at: Date.now() };
    }
    const task = saltTask, snapshot = errorDialogSnapshot();
    if (taskGuardCaptcha(task, snapshot.blocked)) return true;
    if (task.stage === "direct") {
      const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
      const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
      const game = state?.context?.state;
      if (!game || !state.matches?.("playing")) return true;
      const rack = task.rack === "aging" ? "aging" : "spice";
      const directTimeout = taskEvaluateTimeout(task, Date.now(), {
        timeoutMs: 15000,
        hasPendingAction: true,
        autoRecover: typeof uiEl === "function" && Boolean(uiEl("auto-recover")?.checked),
      });
      if (directTimeout.action !== "none") {
        if (directTimeout.action === "recover" || directTimeout.action === "recover-keep-pending") {
          if (task.action === "Start" && typeof saltDeferUntil !== "undefined") {
            saltDeferUntil.set(saltDeferKey(rack, task.recipe || "Refined Salt"), Date.now() + directTimeout.deferMs);
          }
          if (task.deliveryItem && typeof deliveryCookBlocked !== "undefined") {
            deliveryCookBlocked.set(task.deliveryItem, Date.now() + 60000);
          }
          if (typeof deliverySaltRequest !== "undefined" && deliverySaltRequest) deliverySaltRequest = null;
          saltTask = null;
          log(`${rack === "aging" ? "Aging cá" : "Refined Salt"}: quá thời gian xác nhận trực tiếp (${task.action}); tự phục hồi sau 30s.`, "warn");
          nextSaltCheck = Date.now() + directTimeout.deferMs;
          return false;
        }
        saltTask = null;
        stop(`${rack === "aging" ? "Aging cá" : "Refined Salt"}: chưa xác nhận ${task.action}; đã dừng để tránh gửi lặp.`);
        return true;
      }
      const rackJobs = game.agingShed?.racks?.[rack] || [];
      const confirmed = task.action === "Collect"
        ? (!rackJobs.some(j => j.id === task.id) && !rackJobs.some(j => Number(j.readyAt) <= task.at))
        : rackJobs.some(j => j.id === task.jobId || ((rack === "aging" ? j.fish : j.recipe) === (task.recipe || "Refined Salt") && !task.before.includes(j.id)));
      if (!confirmed) return true;
      if (task.action === "Start" && rack === "aging" && Number.isInteger(task.rank)) {
        const amount = uiEl(`salt-fish-amount-${task.rank}`);
        const fish = uiEl(`salt-fish-${task.rank}`);
        if (amount && fish?.value === task.recipe) {
          amount.value = String(Math.max(0, Number(amount.value || 0) - 1));
          saveSettings();
        }
      } else if (task.action === "Start" && rack === "spice" &&
        (task.recipe || "Refined Salt") === "Refined Salt" && !task.deliveryItem) {
        const rAmt = uiEl("refined-salt-amount");
        if (rAmt && String(rAmt.value ?? "").trim() !== "") {
          const cur = Number(rAmt.value);
          if (Number.isInteger(cur) && cur > 0) {
            rAmt.value = String(cur - 1);
            saveSettings();
          }
        }
      }
      log(`${rack === "aging" ? "Aging cá" : "Refined Salt"}: đã xác nhận ${task.action}.`, "success");
      saltTask = null;
      const saltActive = uiEl("auto-salt")?.checked || isDeliverySalt;
      const nextWork = saltActive ? saltWork(game) : null;
      if (nextWork) {
        const dispatch = resolveSaltDispatch(nodes, context);
        if (dispatch) return startSaltDirect(nextWork, game, dispatch);
      }
      if (state.context?.actions?.length && !saving) saving = { started: Date.now(), clicked: false };
      if (typeof deliverySaltRequest !== "undefined" && deliverySaltRequest) deliverySaltRequest = null;
      nextSaltCheck = Date.now() + 3000;
      return true;
    }
    if (task.stage === "ferm") {
      const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
      const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
      const game = state?.context?.state;
      if (!game || !state.matches?.("playing")) return true;
      const fermTimeout = taskEvaluateTimeout(task, Date.now(), {
        timeoutMs: 15000,
        hasPendingAction: true,
        autoRecover: typeof uiEl === "function" && Boolean(uiEl("auto-recover")?.checked),
      });
      if (fermTimeout.action !== "none") {
        saltTask = null;
        if (fermTimeout.action === "recover" || fermTimeout.action === "recover-keep-pending") {
          log(`Fermentation: quá thời gian xác nhận ${task.action === "Collect" ? "thu mẻ chín" : task.recipe}; tự phục hồi sau 30s.`, "warn");
          nextSaltCheck = Date.now() + fermTimeout.deferMs;
          return false;
        }
        stop(`Fermentation: chưa xác nhận ${task.action === "Collect" ? "thu mẻ chín" : task.recipe}; đã dừng để tránh gửi lặp.`);
        return true;
      }
      const fermJobs = game.agingShed?.racks?.fermentation || [];
      const confirmed = task.action === "Collect"
        ? !fermJobs.some(j => Number(j.readyAt) <= task.at)
        : task.timed
          ? fermJobs.some(j => j.id === task.jobId || (j.recipe === task.recipe && !task.before.includes(j.id)))
          : (task.checkIng ? Number(game.inventory?.[task.checkIng] || 0) < task.beforeIng : true);
      if (!confirmed) return true;
      if (task.action === "Start" && Number.isInteger(task.rank)) {
        const amtEl = uiEl(`ferm-amount-${task.rank}`);
        const recEl = uiEl(`ferm-recipe-${task.rank}`);
        if (amtEl && recEl?.value === task.recipe) {
          amtEl.value = String(Math.max(0, Number(amtEl.value || 0) - 1));
          saveSettings();
        }
      }
      log(task.action === "Collect" ? "Fermentation: đã thu mẻ chín." : `Fermentation: đã bắt đầu ${task.recipe}.`, "success");
      const lbl = uiEl("ferm-status");
      if (lbl) lbl.textContent = task.action === "Collect" ? "Fermentation: đã thu mẻ chín." : `Fermentation: xong lượt ${task.recipe}.`;
      saltTask = null;
      const nextFerm = uiEl("auto-salt").checked && typeof fermentationWork === "function" ? fermentationWork(game) : null;
      if (nextFerm) {
        const service = context?.gameService;
        const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
        const dispatch = bridge?.dispatch ? (evt => bridge.dispatch(evt)) : (service ? evt => service.send(evt) : null);
        if (dispatch) {
          const now = Date.now();
          const jobId = nextFerm.action === "Start"
            ? (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10))
            : null;
          saltTask = { ...nextFerm, stage: "ferm", jobId, before: fermJobs.map(j => j.id), at: now };
          dispatch(nextFerm.action === "Collect"
            ? { type: "fermentation.collected" }
            : { type: "fermentation.started", recipe: nextFerm.recipe, jobId });
          if (typeof _snapTick === "number") _snapTick = -1;
          return true;
        }
      }
      if (state.context?.actions?.length && !saving) saving = { started: Date.now(), clicked: false };
      nextSaltCheck = Date.now() + 3000;
      return true;
    }
    if (snapshot.dialogs.length > 1) { task.at = Date.now(); return true; }
    const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
    const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
    const game = state?.context?.state;
    if (!game || !state.matches?.("playing")) return true;
    const jobs = game.agingShed?.racks?.[task.rack || "spice"] || [];
    const dialog = (task.dialog && snapshot.dialogs.includes(task.dialog)) ? task.dialog : snapshot.dialogs[0];
    const saltPending = task.stage === "verify" && Boolean(dialog);
    const saltTimeout = taskEvaluateTimeout(task, Date.now(), {
      timeoutMs: 20000,
      hasPendingAction: saltPending,
      autoRecover: (typeof uiEl === "function" && Boolean(uiEl("auto-recover")?.checked)) || !saltPending,
    });
    if (saltTimeout.action !== "none") {
      if (saltTimeout.action === "recover" || saltTimeout.action === "recover-keep-pending") {
        log(saltTimeout.action === "recover-keep-pending"
          ? "Aging Shed: quá thời gian xác nhận; đóng hộp thoại và tự phục hồi sau 30s."
          : `Aging Shed: quá thời gian ở bước ${task.stage}; thử lại sau 30s.`, "warn");
        if (dialog) {
          const icons = [...dialog.querySelectorAll("img")].filter(el => /close|cross/i.test(`${el.getAttribute("src")} ${el.alt}`))
            .map(clickableElement).filter(el => el && hitPoint(el));
          const close = powerCloseButton(dialog) || ([...new Set(icons)].length === 1 ? icons[0] : null);
          if (close) compostClick(close);
        }
        if (task.deliveryItem && typeof deliveryCookBlocked !== "undefined") deliveryCookBlocked.set(task.deliveryItem, Date.now() + 60000);
        if (typeof deliverySaltRequest !== "undefined" && deliverySaltRequest) deliverySaltRequest = null;
        saltTask = null;
        nextSaltCheck = Date.now() + saltTimeout.deferMs;
        return false;
      }
      stop("Aging Shed: chưa xác nhận thao tác; hãy kiểm tra cửa sổ Spice."); return true;
    }
    const keyed = key => nodes.find(node => {
      if (!(node.stateNode instanceof HTMLElement) || !dialog?.contains(node.stateNode) ||
        typeof node.memoizedProps?.onClick !== "function") return false;
      for (let p = node; p; p = p.return) if (p.key === key || p.key?.endsWith(`$${key}`)) return true;
      return false;
    })?.stateNode;
    const send = (el, stage) => {
      if (el && compostClick(el)) { taskAdvance(task, stage); return true; }
      return false;
    };
    if (task.stage === "open") {
      if (dialog) { saltTask = null; nextSaltCheck = Date.now() + 10000; return false; }
      const host = nodes.find(node => {
        if (!(node.stateNode instanceof HTMLElement) || typeof node.memoizedProps?.onClick !== "function") return false;
        for (let p = node.return, depth = 0; p && depth < 6; p = p.return, depth++)
          if (p.memoizedProps?.name === "Aging Shed") return true;
        return false;
      })?.stateNode;
      if (host) send(host, "tab");
      else if (openPhaserModal(nodes, "agingShed")) { task.stage = "tab"; task.at = Date.now(); }
      return true;
    }
    if (task.stage === "close") {
      if (!dialog) {
        if (state.context.actions?.length && !saving) saving = { started: Date.now(), clicked: false };
        const defer = task.deferUntil;
        if (typeof deliverySaltRequest !== "undefined" && deliverySaltRequest) deliverySaltRequest = null;
        saltTask = null; nextSaltCheck = defer || (Date.now() + 3000); return true;
      }
      if (dialog !== task.dialog || task.closeSent) return true;
      const icons = [...dialog.querySelectorAll("img")].filter(el => /close|cross/i.test(`${el.getAttribute("src")} ${el.alt}`))
        .map(clickableElement).filter(el => el && hitPoint(el));
      const close = powerCloseButton(dialog) || ([...new Set(icons)].length === 1 ? icons[0] : null);
      if (close && compostClick(close)) { task.closeSent = true; task.at = Date.now(); }
      return true;
    }
    if (!dialog) return true;
    if (task.stage === "tab") {
      task.dialog = dialog;
      if (nodes.some(n => n.memoizedProps?.currentTab === (task.rack === "aging" ? "agingRack" : "spiceRack"))) task.stage = "select";
      else send(powerButton(dialog, task.rack === "aging" ? "Aging" : "Spice"), "waitTab");
      return true;
    }
    if (task.stage === "waitTab") {
      if (nodes.some(n => n.memoizedProps?.currentTab === (task.rack === "aging" ? "agingRack" : "spiceRack"))) { task.stage = "select"; task.at = Date.now(); }
      return true;
    }
    if (dialog !== task.dialog) return true;
    if (task.stage === "verify") {
      const confirmed = task.action === "Collect" ? !jobs.some(j => j.id === task.id) :
        task.rack === "aging"
          ? jobs.some(j => j.fish === task.recipe && !task.before.includes(j.id))
          : jobs.some(j => j.recipe === (task.recipe || "Refined Salt") && !task.before.includes(j.id));
      if (confirmed) {
        delete task.captchaInterrupted;
        if (task.action === "Start" && task.rack === "aging" && Number.isInteger(task.rank)) {
          const amount = uiEl(`salt-fish-amount-${task.rank}`);
          const fish = uiEl(`salt-fish-${task.rank}`);
          if (amount && fish?.value === task.recipe) {
            amount.value = String(Math.max(0, Number(amount.value || 0) - 1));
            saveSettings();
          }
        } else if (task.action === "Start" && (task.rack || "spice") === "spice" &&
          (task.recipe || "Refined Salt") === "Refined Salt" && !task.deliveryItem) {
          const rAmt = uiEl("refined-salt-amount");
          if (rAmt && String(rAmt.value ?? "").trim() !== "") {
            const cur = Number(rAmt.value);
            if (Number.isInteger(cur) && cur > 0) {
              rAmt.value = String(cur - 1);
              saveSettings();
            }
          }
        }
        log(`${task.rack === "aging" ? "Aging cá" : "Refined Salt"}: đã xác nhận ${task.action}.`, "success");
        const saltActive = uiEl("auto-salt").checked || isDeliverySalt;
        const next = saltActive ? saltWork(game) : null;
        // Keep the Aging Shed dialog open while slots remain to collect or fill
        // across aging and spice racks before closing once.
        const prevRack = task.rack || "spice";
        task.stage = next ? ((next.rack || "spice") !== prevRack ? "tab" : "select") : "close";
        task.at = Date.now();
        if (next) {
          task.action = next.action;
          task.id = next.id;
          task.recipe = next.recipe;
          task.rack = next.rack;
          task.rank = next.rank;
          task.amount = next.amount;
          task.deliveryItem = next.deliveryItem;
          delete task.before;
        }
      } else if (taskShouldRetryPostCaptcha(task, Date.now(), 4000, true)) {
        delete task.before;
        taskAdvance(task, "select");
        log("Aging Shed: tiếp tục lại thao tác sau khi giải CAPTCHA.");
      }
      return true;
    }
    if ((!uiEl("auto-salt").checked && !isDeliverySalt) || !saltWork(game)) { task.stage = "close"; return true; }
    const selectedJob = task.rack === "aging"
      ? nodes.find(n => n.memoizedProps?.slot && typeof n.memoizedProps?.onCollect === "function")?.memoizedProps.slot
      : nodes.find(n => n.memoizedProps?.job && typeof n.memoizedProps?.onCollect === "function")?.memoizedProps.job;
    if (task.stage === "select") {
      if (task.action === "Collect") {
        if (selectedJob?.id === task.id) task.stage = "act";
        else send(keyed(task.id), "waitSelect");
      } else if (selectedJob) send(keyed(selectedJob.id), "waitEmpty");
      else if (task.rack === "aging" ? nodes.some(n => n.memoizedProps?.selectedFish === task.recipe) : nodes.some(n => n.memoizedProps?.selectedRecipeId === (task.recipe || "Refined Salt"))) task.stage = "act";
      else send(keyed(task.recipe || "Refined Salt"), "waitSelect");
      return true;
    }
    if (task.stage === "waitEmpty") {
      if (!selectedJob) { task.stage = "select"; task.at = Date.now(); } return true;
    }
    if (task.stage === "waitSelect") {
      if (task.action === "Collect" ? selectedJob?.id === task.id : task.rack === "aging" ? nodes.some(n => n.memoizedProps?.selectedFish === task.recipe) : nodes.some(n => n.memoizedProps?.selectedRecipeId === (task.recipe || "Refined Salt"))) {
        task.stage = "act"; task.at = Date.now();
      }
      return true;
    }
    if (task.stage === "act") {
      task.before = jobs.map(j => j.id);
      const actionLabel = task.action === "Start" && task.rack === "aging" ? "Start Aging" : task.action;
      if (!send(powerButton(dialog, actionLabel), "verify")) {
        if (task.rack === "aging" && jobs.length > 0 && /upgrade your aging shed for more slots/i.test(dialog.textContent || "")) {
          agingRackCap = jobs.length;
        }
        const nextReady = jobs.map(j => Number(j.readyAt)).filter(t => Number.isFinite(t) && t > Date.now());
        const deferAt = nextReady.length ? Math.min(...nextReady) + 1000 : Date.now() + 60000;
        const curRack = task.rack || "spice";
        const curRecipe = task.recipe || "Refined Salt";
        if (typeof saltDeferUntil !== "undefined") {
          saltDeferUntil.set(saltDeferKey(curRack, curRecipe), deferAt);
        }
        if (task.deliveryItem && typeof deliveryCookBlocked !== "undefined") {
          deliveryCookBlocked.set(task.deliveryItem, deferAt);
        }
        log(`Aging Shed: nút ${actionLabel} chưa khả dụng (đầy slot hoặc thiếu nguyên liệu); hoãn ${curRecipe} và kiểm tra việc khác.`, "warn");
        const alt = (uiEl("auto-salt").checked || isDeliverySalt) ? saltWork(game) : null;
        if (alt) {
          task.stage = (alt.rack || "spice") !== curRack ? "tab" : "select";
          task.action = alt.action;
          task.id = alt.id;
          task.recipe = alt.recipe;
          task.rack = alt.rack;
          task.rank = alt.rank;
          task.amount = alt.amount;
          task.deliveryItem = alt.deliveryItem;
          delete task.before;
          task.at = Date.now();
        } else {
          task.deferUntil = deferAt;
          task.stage = "close"; task.at = Date.now();
        }
      }
    }
    return true;
  }
  let honeyTask = null, nextHoneyCheck = 0;
  function honeyProducedNow(hive, now = Date.now()) {
    let produced = Number(hive?.honey?.produced || 0);
    const updatedAt = Number(hive?.honey?.updatedAt || 0);
    for (const f of hive?.flowers || []) {
      const from = Math.max(updatedAt, Number(f.attachedAt || 0));
      const to = Math.min(now, Number(f.attachedUntil || 0));
      if (to > from) produced += (to - from) * Number(f.rate || 1);
    }
    return produced;
  }
  function tickHoney(game, saveState, sharedNodes = null) {
    if (honeyTask) {
      if (Number(game.inventory.Honey ?? 0) > honeyTask.before) honeyTask.confirmed = true;
      if (honeyTask.confirmed) {
        if (tickSave(saveState, true)) return true;
        honeyTask = null;
        log("Đã thu mật ong và xác nhận lưu xong.", "success");
        return true;
      }
      if (Date.now() - honeyTask.at > 20000) {
        log("Chưa xác nhận thu mật ong; thử lại sau.", "warn");
        honeyTask = null;
        nextHoneyCheck = Date.now() + 10000;
        return false;
      }
      status.textContent = "Đã bấm thu mật ong; đang chờ game xác nhận.";
      return true;
    }
    if (!uiEl("auto-honey").checked || Date.now() < nextHoneyCheck ||
      activeKind || pending || preparedTarget || itemSelection || power || compostTask || saving ||
      !saveState.playing || saveState.autosaving) return false;
    nextHoneyCheck = Date.now() + 10000;
    // The ready class is set by the game's honeyReady state, not by a timer estimate.
    for (const drop of document.querySelectorAll('img.honey-drop-ready[alt="Honey Drop"]')) {
      if (!visible(drop)) continue;
      const hive = clickableElement(drop);
      if (!hive || !hive.querySelector('img[alt="Beehive"]') || !hitPoint(hive)) continue;
      const before = Number(game.inventory.Honey ?? 0);
      if (click({ el: hive, key: "Honey", action: "thu mật ong đầy" })) {
        honeyTask = { before, at: Date.now(), confirmed: false };
        return true;
      }
    }
    const nodes = sharedNodes || fibers(reactRoot());
    const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
    const isPhaser = Boolean(bridge || (typeof document !== "undefined" && !document.getElementById("genesisBlock") && document.querySelector("canvas")));
    if (isPhaser) {
      const now = Date.now();
      for (const [id, hive] of Object.entries(game.beehives || {})) {
        if (!Number.isFinite(hive?.x) || !Number.isFinite(hive?.y)) continue;
        if (honeyProducedNow(hive, now) < 86400000) continue;
        const before = Number(game.inventory?.Honey ?? 0);
        if (click({ key: `honey:${id}`, id, phaser: true, bridge, action: "thu mật ong đầy", event: { type: "beehive.harvested", id: String(id) } })) {
          honeyTask = { before, at: Date.now(), confirmed: false };
          return true;
        }
      }
    }
    return false;
  }
  function compostClick(el) {
    if (!running || !el) return false;
    const snapshot = errorDialogSnapshot();
    if (snapshot.blocked) return false;
    const point = hitPoint(el);
    if (!point) return false;
    point.hit.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true,
      composed: true, view: typeof unsafeWindow !== "undefined" ? unsafeWindow : window, clientX: point.x, clientY: point.y }));
    _snapTick = -1;
    return true;
  }
  function tickComposter(game = null, sharedNodes = null) {
    if (!compostTask) {
      if (!enabled.compost || !game || pending || preparedTarget || itemSelection || power || saving || activeKind) return false;
      for (const [name, control] of Object.entries(compostTypes)) {
        if (!uiEl(`${control}`).checked) continue;
        const building = game.buildings?.[name]?.[0];
        if (!building || building.producing?.readyAt > Date.now()) continue;
        if (typeof isBuildingTornadoDisabled === "function" &&
          isBuildingTornadoDisabled(game, name, building.id, Date.now())) {
          compostRetry.set(name, Date.now() + 15000);
          continue;
        }
        if (Date.now() < (compostRetry.get(name) || 0)) continue;
        const blocked = compostBlocked.get(name);
        if (!building.producing && blocked && !requirementsAvailable(blocked, game)) continue;
        const icon = [...document.querySelectorAll("img")].find(el => el.alt === name && visible(el));
        const opener = icon && clickableElement(icon);
        const canDom = Boolean(opener && hitPoint(opener));
        const nodes = sharedNodes || fibers(reactRoot());
        if (!canDom && !gameBridge(nodes)) continue;
        compostTask = { name, id: building.id, stage: "open", at: Date.now(), service: null };
        if (canDom ? !compostClick(opener) : !openPhaserModal(nodes, "composter", { name })) { compostTask = null; continue; }
        log(`Composter: mở ${name}.`);
        return true;
      }
      return false;
    }
    const task = compostTask;
    const snapshot = errorDialogSnapshot();
    if (taskGuardCaptcha(task, snapshot.blocked)) return true;
    if (snapshot.dialogs.length > 1) { task.at = Date.now(); return true; }
    const dialog = snapshot.dialogs.length === 1 ? snapshot.dialogs[0] : null;
    if (!task.service) {
      const nodes = sharedNodes || fibers(reactRoot());
      task.service = gameContext(nodes)?.gameService;
    }
    const state = task.service?.getSnapshot?.() ?? task.service?.state;
    const building = state?.context?.state?.buildings?.[task.name]?.find(item => item.id === task.id);
    const finish = (deferMs = 30000) => {
      if (state?.context?.actions?.length > 0 && !saving)
        saving = { started: Date.now(), clicked: false };
      compostRetry.set(task.name, building?.producing?.readyAt > Date.now()
        ? Number(building.producing.readyAt) + 1000 : Date.now() + deferMs);
      compostTask = null;
    };
    if (!dialog) {
      if (task.stage === "close" || Date.now() - task.at > 10000) finish();
      return true;
    }
    const text = (dialog.textContent || "").toLowerCase();
    if (!/compost|fertilis|fertiliz|bait|worm|sprout|rapid root|fruitful|turbo|premium/i.test(text) &&
      !powerButton(dialog, "Collect") && !powerButton(dialog, "Compost")) {
      finish();
      return true;
    }
    if (!building) { taskAdvance(task, "close"); }
    if (task.stage === "collect") {
      if (!building?.producing && (!task.before || taskHasChanged(task.before, building?.producing || null))) {
        delete task.captchaInterrupted;
        taskAdvance(task, "open");
      } else if (taskShouldRetryPostCaptcha(task, Date.now(), 4000, true)) {
        taskAdvance(task, "open");
        log(`${task.name}: tiếp tục lại sau khi giải CAPTCHA.`);
      } else {
        const compTimeout = taskEvaluateTimeout(task, Date.now(), { timeoutMs: 15000, hasPendingAction: true, autoRecover: true });
        if (compTimeout.action === "none") return true;
        compostRetry.set(task.name, Date.now() + compTimeout.deferMs);
        taskAdvance(task, "close");
      }
    }
    if (task.stage === "compost") {
      if (building?.producing?.readyAt > Date.now() && (!task.before || taskHasChanged(task.before, building.producing))) {
        delete task.captchaInterrupted;
        taskAdvance(task, "close");
      } else if (taskShouldRetryPostCaptcha(task, Date.now(), 4000, true)) {
        taskAdvance(task, "open");
        log(`${task.name}: tiếp tục lại sau khi giải CAPTCHA.`);
      } else {
        const compTimeout = taskEvaluateTimeout(task, Date.now(), { timeoutMs: 15000, hasPendingAction: true, autoRecover: true });
        if (compTimeout.action === "none") return true;
        compostRetry.set(task.name, Date.now() + compTimeout.deferMs);
        taskAdvance(task, "close");
      }
    }
    if (task.stage === "open") {
      if (!building) { taskAdvance(task, "close"); return true; }
      const action = building.producing ? "Collect" : "Compost";
      if (building.producing?.readyAt > Date.now()) taskAdvance(task, "close");
      else {
        const button = powerButton(dialog, action);
        if (button && compostClick(button)) {
          task.before = taskSnapshotBefore(building.producing || null);
          taskAdvance(task, action.toLowerCase());
          log(`${task.name}: đã bấm ${action}; chờ xác nhận.`);
          return true;
        }
        if (Date.now() - task.at < 3000) return true;
        if (action === "Compost") {
          const currentGame = state?.context?.state;
          const requirements = (sharedNodes || fibers(reactRoot())).filter(node => {
            if (!node.memoizedProps?.requirements?.resources) return false;
            let child = node.child;
            while (child && !(child.stateNode instanceof HTMLElement)) child = child.child;
            return child?.stateNode && dialog.contains(child.stateNode);
          }).map(node => node.memoizedProps.requirements)
            .find(req => Object.keys(req.resources).length && !requirementsAvailable(req, currentGame));
          if (requirements) compostBlocked.set(task.name, requirements);
        }
        taskAdvance(task, "close");
      }
    }
    if (task.stage === "close") {
      const close = workbenchCloseButton(dialog);
      if (!task.closeSent && close && compostClick(close)) {
        task.closeSent = true;
        task.at = Date.now();
      }
      status.textContent = "Composter: chờ đóng hộp thoại; nếu bị kẹt hãy đóng bằng nút X.";
    }
    return true;
  }


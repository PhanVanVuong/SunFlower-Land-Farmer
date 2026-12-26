  let cookingTask = null;
  let petCookRequest = null;
  const petCookBlocked = new Map();
  const cookingNextCheck = new Map();
  const cookingRecipeCache = new Map();
  let fishmarketSingleSlot = false;
  function buildingJobs(building) {
    if (Array.isArray(building?.crafting)) return building.crafting;
    if (Array.isArray(building?.processing)) return building.processing;
    if (building?.producing) return [building.producing];
    if (building?.processing) return [building.processing];
    return [];
  }
  const COOKING_BOOST_SPEED = {
    "Super Totem": 2,
    "Time Warp Totem": 2,
    "Gourmet Hourglass": 2,
    "Legendary Shrine": 2,
    "Boar Shrine": 1.25,
  };
  const COOKING_OIL_RATE = { "Fire Pit": 1, Kitchen: 5, "Smoothie Shack": 8, Bakery: 10, Deli: 12 };
  const COOKING_OIL_CLOCK_RATE = { "Fire Pit": 1.25, Kitchen: 6.75, "Smoothie Shack": 11.5, Bakery: 15.5, Deli: 20 };
  function cookingQueueReadyAts(building, game = null, buildingName = null) {
    const jobs = buildingJobs(building);
    if (!jobs.length) return [];
    if (buildingName === "Fish Market" || Array.isArray(building?.processing) || !game ||
      typeof collectBoostWindows !== "function" || typeof computeReadyAt !== "function" ||
      typeof workAccruedAt !== "function") {
      return jobs.map(job => Number(job.readyAt));
    }
    const windows = collectBoostWindows(game, COOKING_BOOST_SPEED);
    const oil = building?.oilSettledAt !== undefined && COOKING_OIL_RATE[buildingName]
      ? {
          tank: Math.max(Number(building.oil || 0), 0),
          settledAt: Number(building.oilSettledAt),
          ratePerDay: COOKING_OIL_RATE[buildingName],
          clockRatePerDay: COOKING_OIL_CLOCK_RATE[buildingName],
        }
      : null;
    const DAY = 86400000;
    let previousReadyAt;
    let tank = oil ? oil.tank : 0;
    return jobs.map(recipe => {
      const baseDurationMs = recipe?.baseDurationMs;
      const startedAt = recipe?.startedAt ?? previousReadyAt;
      if (baseDurationMs === undefined || startedAt === undefined) {
        previousReadyAt = Number(recipe?.readyAt);
        return previousReadyAt;
      }
      if (!oil || recipe?.oilBoost === undefined || tank <= 0) {
        const readyAt = computeReadyAt(startedAt, baseDurationMs, windows);
        previousReadyAt = readyAt;
        return readyAt;
      }
      const from = Math.max(startedAt, oil.settledAt);
      const speed = 1 / (1 - recipe.oilBoost);
      if (recipe.oilRate === undefined) {
        const fuelled = { from, to: from + (tank / oil.clockRatePerDay) * DAY, speed };
        const readyAt = computeReadyAt(startedAt, baseDurationMs, [...windows, fuelled]);
        previousReadyAt = readyAt;
        const to = Math.min(readyAt, fuelled.to);
        if (to > from) tank -= ((to - from) / DAY) * oil.clockRatePerDay;
        return readyAt;
      }
      const oilRate = recipe.oilRate;
      if (!(oilRate > 0)) {
        const readyAt = computeReadyAt(startedAt, baseDurationMs, windows);
        previousReadyAt = readyAt;
        return readyAt;
      }
      const fuelledWork = Math.min(
        baseDurationMs - workAccruedAt(startedAt, from, windows),
        (tank / oilRate) * DAY
      );
      if (!(fuelledWork > 0)) {
        const readyAt = computeReadyAt(startedAt, baseDurationMs, windows);
        previousReadyAt = readyAt;
        return readyAt;
      }
      const to = computeReadyAt(from, fuelledWork, [...windows, { from, to: from + fuelledWork, speed }]);
      const readyAt = computeReadyAt(startedAt, baseDurationMs, [...windows, { from, to, speed }]);
      previousReadyAt = readyAt;
      tank -= (fuelledWork / DAY) * oilRate;
      return readyAt;
    });
  }
  function cookingHasReady(building, nodes, now = Date.now(), game = null, kind = null) {
    const readyAts = cookingQueueReadyAts(building, game, kind ? COOKING_BUILDINGS[kind] : null);
    return readyAts.some(t => Number.isFinite(t) && t <= now) ||
      nodes.some(node => node.memoizedProps?.buildingId === building.id && node.memoizedProps.readyRecipes?.length > 0);
  }
  function cookingWaitingUntil(building, nodes, now = Date.now(), game = null, kind = null) {
    const readyAts = cookingQueueReadyAts(building, game, kind ? COOKING_BUILDINGS[kind] : null);
    if (!readyAts.length || readyAts.some(t => !Number.isFinite(t) || t <= now)) return 0;
    // A live ready recipe takes precedence over stored timers (boosts can shorten them).
    if (nodes.some(node => node.memoizedProps?.buildingId === building.id &&
      node.memoizedProps.readyRecipes?.length > 0)) return 0;
    return Math.min(...readyAts);
  }
  function cookingCapacity(game, now = Date.now(), kind = null) {
    if (kind === "fishmarket" && fishmarketSingleSlot) return 1;
    const vip = Number(game.inventory?.["Lifetime Farmer Banner"] || 0) > 0 ||
      Number(game.vip?.expiresAt || 0) > now ||
      (!!game.vip?.trialStartedAt && Number(game.vip.trialStartedAt) > now - 7 * 24 * 60 * 60 * 1000);
    return vip ? 4 : 1;
  }
  function cookingQueueFull(game, building, nodes, now = Date.now(), kind = null) {
    const jobs = buildingJobs(building);
    if (jobs.length < cookingCapacity(game, now, kind)) return false;
    const identity = job => String(job.id ?? `${job.name}:${job.readyAt}`);
    const keys = new Set(jobs.map(identity));
    // Modal props stay mounted even while closed and include live boosted timers.
    const live = nodes.map(node => node.memoizedProps).find(p => {
      if (p?.buildingId !== building.id || !Array.isArray(p.readyRecipes) || !Array.isArray(p.queue)) return false;
      const displayed = [...p.readyRecipes, ...p.queue, ...(p.cooking ? [p.cooking] : [])];
      return displayed.length === jobs.length && displayed.every(job => keys.has(identity(job)));
    });
    if (live) return !!live.cooking && live.readyRecipes.length === 0;
    // If the UI is not mounted, only defer while every derived timer is in the future.
    const readyAts = cookingQueueReadyAts(building, game, kind ? COOKING_BUILDINGS[kind] : null);
    return readyAts.every(t => Number.isFinite(t) && t > now);
  }
  function cookingPlanKey(farmId, kind) { return `sfl-cooking-v1:${farmId}:${kind}`; }
  function writeCookingPlan(key, plan) {
    // Persist before clicking so a reload cannot silently submit the same cook again.
    localStorage.setItem(key, JSON.stringify(plan));
  }
  function cookingConfirmed(plan, game, building) {
    const p = plan.pending;
    if (!p) return false;
    const jobs = buildingJobs(building);
    if (p.action === "collect") return jobs.length < p.queue.length;
    return jobs.some(job => job.name === plan.food && !p.queue.includes(String(job.id ?? `${job.name}:${job.readyAt}`))) ||
      Number(game.farmActivity?.[`${plan.food} Cooked`] || 0) > p.activity ||
      Number(game.farmActivity?.[`${plan.food} Crafted`] || 0) > p.activity ||
      Number(game.inventory?.[plan.food] || 0) > p.inventory;
  }
  for (const kind of Object.keys(COOKING_BUILDINGS)) {
    for (let rank = 1; rank <= 4; rank++) {
      for (const id of [`${kind}-food-${rank}`, `${kind}-amount-${rank}`])
        ui.getElementById(id)?.addEventListener("change", () => cookingNextCheck.delete(kind));
    }
  }
  function cookingSlots(kind) {
    const slots = [];
    for (let rank = 1; rank <= 4; rank++) {
      const food = ui.getElementById(`${kind}-food-${rank}`)?.value;
      const amountEl = ui.getElementById(`${kind}-amount-${rank}`);
      const raw = amountEl?.value.trim() || "";
      const qty = Number(raw);
      if (food && food !== "none" && raw !== "" && Number.isInteger(qty) && qty > 0) {
        slots.push({ rank, food, qty, amountEl });
      }
    }
    return slots;
  }

  function hasCookingIngredients(game, recipe, count = 1) {
    if (!recipe || !game?.inventory) return true;
    const resources = recipe.ingredients || recipe.requirements?.resources || recipe.resources;
    if (resources && typeof resources === "object") {
      for (const [item, reqQty] of Object.entries(resources)) {
        if (Number(game.inventory[item] || 0) < Number(reqQty || 0) * count) return false;
      }
    }
    const coins = Number(recipe.coins ?? recipe.requirements?.coins ?? 0);
    if (coins > 0 && Number(game.coins || 0) < coins * count) return false;
    return true;
  }
  function tickCooking(startGame = null, kind = null, sharedNodes = null) {
    const isPetCook = petCookRequest?.kind === kind;
    const isDeliveryCook = typeof deliveryCookRequest !== "undefined" && deliveryCookRequest?.kind === kind;
    // Avoid a full React traversal for disabled, throttled, or blocked kitchens.
    if (!cookingTask && (!startGame || !COOKING_BUILDINGS[kind] || (!enabled[kind] && !isPetCook && !isDeliveryCook) ||
      Date.now() < (cookingNextCheck.get(kind) || 0) || activeKind || pending || preparedTarget ||
      itemSelection || saving || power || woodRow)) return false;
    const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
    const snapshot = context?.gameService?.getSnapshot();
    const c = snapshot?.context, game = c?.state;
    if (!c || !game) return !!cookingTask;
    if (!cookingTask) {
      if (c.visitorId !== undefined || !snapshot.matches("playing") || danger()) return false;
      const label = ui.getElementById(`${kind}-status`);
      const userSlots = enabled[kind] ? cookingSlots(kind) : [];
      const slots = userSlots.length ? userSlots
        : (isPetCook ? [{ rank: 0, food: petCookRequest.food, qty: 1, amountEl: null }]
          : isDeliveryCook ? [{ rank: 0, food: deliveryCookRequest.food, qty: 1, amountEl: null }] : []);
      if (!slots.length) {
        label.textContent = "Chọn món và nhập số lượt nấu (1–1000) ở ô 1 → 4."; return false;
      }
      const { rank: slotRank, food, qty: target } = slots[0];
      if (target > 1000) {
        label.textContent = "Nhập số lượt nấu từ 1 đến 1000."; return false;
      }
      const key = cookingPlanKey(c.farmId, kind);
      let plan;
      try { plan = JSON.parse(localStorage.getItem(key) || "null"); } catch { stop("Không đọc được tiến độ nấu ăn đã lưu."); return true; }
      if (plan?.pending && (plan.food !== food || plan.slotRank !== slotRank) && !errorDialogSnapshot().dialogs.length) {
        delete plan.pending;
      }
      if (!plan || (!plan.pending && (plan.food !== food || plan.slotRank !== slotRank || (plan.target - plan.done) !== target))) {
        plan = { food, target, done: 0, slotRank };
        writeCookingPlan(key, plan);
      }
      const now = Date.now();
      const bName = COOKING_BUILDINGS[kind];
      const buildings = game.buildings?.[bName] || [];
      const isTornadoBlocked = b => typeof isBuildingTornadoDisabled === "function" &&
        isBuildingTornadoDisabled(game, bName, b.id, now);
      const placedReady = buildings.filter(b => b.coordinates && (b.readyAt || 0) <= now);
      const building = plan.pending ? buildings.find(b => b.id === plan.pending.buildingId) :
        placedReady.find(b => !isTornadoBlocked(b));
      if (!plan.pending && !building && placedReady.length > 0 && placedReady.every(isTornadoBlocked)) {
        label.textContent = `${bName} đang bị khóa bởi bão Tornado.`;
        cookingNextCheck.set(kind, now + 15000);
        return false;
      }
      if (!building?.coordinates) { label.textContent = `Chưa có ${bName} đã xây trên đảo.`; return false; }
      if (plan.pending && isTornadoBlocked(building)) {
        label.textContent = `${bName} đang bị khóa bởi bão Tornado.`;
        cookingNextCheck.set(kind, now + 15000);
        return false;
      }
      const waitingUntil = cookingWaitingUntil(building, nodes, now, game, kind);
      const hasReady = cookingHasReady(building, nodes, now, game, kind);
      if (!plan.pending && !hasReady && (cookingQueueFull(game, building, nodes, Date.now(), kind) ||
        plan.done >= plan.target)) {
        label.textContent = waitingUntil
          ? `${COOKING_BUILDINGS[kind]} đang nấu; mốc món chín: ${new Date(waitingUntil).toLocaleTimeString("vi-VN")}.`
          : plan.done >= plan.target
            ? `Đã xong ${plan.done}/${plan.target} lượt ${plan.food}. Đổi món hoặc số lượng để nấu thêm.`
            : `${COOKING_BUILDINGS[kind]} đang nấu và đã đầy hàng chờ; chờ món chín.`;
        // Refresh state periodically for boosts, without opening the kitchen.
        cookingNextCheck.set(kind, waitingUntil ? Math.min(waitingUntil + 1000, Date.now() + 30000) : Date.now() + 5000);
        return false;
      }
      if (!plan.pending && plan.done >= plan.target && !buildingJobs(building).some(job => job.name === plan.food)) {
        label.textContent = `Đã xong ${plan.done}/${plan.target} lượt ${plan.food}. Đổi món hoặc số lượng để nấu thêm.`; return false;
      }
      cookingTask = { kind, buildingId: building.id, farmId: c.farmId, url: location.href, plan, key,
        collectOnly: Boolean(isDeliveryCook && deliveryCookRequest?.collectOnly),
        stage: plan.pending ? "verify" : "open", at: Date.now() };
    }
    const task = cookingTask, name = COOKING_BUILDINGS[task.kind], plan = task.plan;
    const label = ui.getElementById(`${task.kind}-status`);
    const dialogs = errorDialogSnapshot();
    if (c.visitorId !== undefined || c.farmId !== task.farmId || location.href !== task.url) {
      stop(`${name}: farm đã thay đổi; đã dừng.`); return true;
    }
    if (taskGuardCaptcha(task, dialogs.blocked)) return true;
    if (dialogs.dialogs.length > 1) { task.at = Date.now(); return true; }
    if (!snapshot.matches("playing")) return true;
    const building = game.buildings?.[name]?.find(b => b.id === task.buildingId);
    if (!building) { stop(`${name}: không còn tìm thấy bếp.`); return true; }
    const dialog = (task.dialog && dialogs.dialogs.includes(task.dialog)) ? task.dialog : dialogs.dialogs[0];
    const recipesNode = nodes.find(f => f.memoizedProps?.buildingName === name &&
      f.memoizedProps.buildingId === task.buildingId && Array.isArray(f.memoizedProps.recipes) &&
      typeof f.memoizedProps.setSelected === "function");
    const recipes = recipesNode?.memoizedProps;
    const hasPendingCook = task.stage === "verify" && Boolean(plan.pending);
    const cookTimeout = taskEvaluateTimeout(task, Date.now(), {
      timeoutMs: 20000,
      hasPendingAction: hasPendingCook,
      autoRecover: (typeof uiEl === "function" && Boolean(uiEl("auto-recover")?.checked)) || !hasPendingCook,
    });
    if (cookTimeout.action !== "none") {
      if (cookTimeout.action === "recover" || cookTimeout.action === "recover-keep-pending") {
        log(cookTimeout.action === "recover-keep-pending"
          ? `${name}: quá thời gian xác nhận; đóng hộp thoại, giữ nguyên tiến độ chờ và thử lại sau 30s.`
          : `${name}: quá thời gian ở bước ${task.stage}; thử lại sau 30s.`, "warn");
        if (dialog && task.stage !== "open") {
          if (recipes && typeof recipes.onClose === "function") recipes.onClose();
          else { const close = workbenchCloseButton(dialog); if (close) workbenchClick(close); }
        }
        if (cookTimeout.action === "recover-keep-pending" && plan.slotRank === 0 && typeof deliveryCookRequest !== "undefined" && deliveryCookRequest?.kind === task.kind) {
          deliveryCookRequest = null;
        }
        cookingNextCheck.set(task.kind, Date.now() + cookTimeout.deferMs);
        cookingTask = null;
        return false;
      }
      stop(`${name}: chưa xác nhận bước ${task.stage}; giữ tiến độ để tránh nấu lặp.`); return true;
    }
    if (Array.isArray(recipes?.recipes)) {
      cookingRecipeCache.set(`${task.kind}:${task.buildingId}`, recipes.recipes);
    }
    const advance = stage => taskAdvance(task, stage);
    label.textContent = `${plan.food}: đã nấu ${plan.done}/${plan.target} lượt · ${task.stage}`;
    if (task.stage === "verify") {
      if (cookingConfirmed(plan, game, building)) {
        delete task.captchaInterrupted;
        if (plan.pending.action === "cook") {
          plan.done++;
          if (plan.slotRank) {
            const foodSel = ui.getElementById(`${task.kind}-food-${plan.slotRank}`);
            const amtEl = ui.getElementById(`${task.kind}-amount-${plan.slotRank}`);
            const curQty = Number(amtEl?.value || 0);
            if (foodSel?.value === plan.food && amtEl && Number.isFinite(curQty) && curQty > 0) {
              amtEl.value = String(curQty - 1);
              saveSettings();
            }
          }
        }
        delete plan.pending;
        writeCookingPlan(task.key, plan);
        // Refill in the same kitchen after collection (or a confirmed queued cook).
        // Each submission still goes through selection, capacity and button checks.
        const slotFood = plan.slotRank ? ui.getElementById(`${task.kind}-food-${plan.slotRank}`)?.value : null;
        const slotAmt = plan.slotRank ? Number(ui.getElementById(`${task.kind}-amount-${plan.slotRank}`)?.value || 0) : 0;
        const refill = plan.slotRank > 0 && dialog && dialog === task.dialog && (recipes || task.customModal) && enabled[task.kind] &&
          plan.food === slotFood && slotAmt > 0 &&
          plan.done < plan.target && buildingJobs(building).length < cookingCapacity(game, Date.now(), task.kind);
        advance(refill ? "select" : "close");
      } else if (taskShouldRetryPostCaptcha(task, Date.now(), 4000, !plan.pending)) {
        advance("select");
        log(`${name}: tiếp tục lại thao tác sau khi giải CAPTCHA.`);
      }
      return true;
    }
    if (task.stage === "close") {
      if (!dialog) {
        if (c.actions?.length && !saving) saving = { started: Date.now(), clicked: false };
        label.textContent = task.message || `${plan.food}: đã nấu ${plan.done}/${plan.target} lượt; tự thu khi chín.`;
        cookingNextCheck.set(task.kind, Date.now() + (task.message ? 30000 : 3000));
        if (plan.slotRank === 0 && petCookRequest?.kind === task.kind) {
          if (task.message) petCookBlocked.set(plan.food, Date.now() + 60000);
          petCookRequest = null;
        }
        if (plan.slotRank === 0 && typeof deliveryCookRequest !== "undefined" && deliveryCookRequest?.kind === task.kind) {
          if (task.message && typeof deliveryCookBlocked !== "undefined") deliveryCookBlocked.set(deliveryCookRequest.item || plan.food, Date.now() + 60000);
          deliveryCookRequest = null;
        }
        cookingTask = null;
        return true;
      }
      if (task.dialog && dialog !== task.dialog) { stop(`${name}: xuất hiện hộp thoại khác; hãy kiểm tra game.`); return true; }
      if (task.closeSent) return true;
      if (recipes && typeof recipes.onClose === "function") { recipes.onClose(); task.closeSent = true; }
      else {
        const close = workbenchCloseButton(dialog);
        if (close && workbenchClick(close)) task.closeSent = true;
      }
      return true;
    }
    const activeSlotFood = plan.slotRank ? ui.getElementById(`${task.kind}-food-${plan.slotRank}`)?.value : null;
    const activeSlotAmt = plan.slotRank ? Number(ui.getElementById(`${task.kind}-amount-${plan.slotRank}`)?.value || 0) : 0;
    const keepPetCook = plan.slotRank === 0 && petCookRequest?.kind === task.kind && enabled.pet && uiEl("pet-auto-cook")?.checked;
    const keepDeliveryCook = plan.slotRank === 0 && typeof deliveryCookRequest !== "undefined" && deliveryCookRequest?.kind === task.kind && enabled.delivery && uiEl("delivery-auto-cook")?.checked;
    if (!keepPetCook && !keepDeliveryCook && (!enabled[task.kind] || plan.food !== activeSlotFood || activeSlotAmt <= 0)) { advance("close"); return true; }
    if (task.stage === "open") {
      const hasReadyDish = buildingJobs(building).some(job => Number.isFinite(job.readyAt) && job.readyAt <= Date.now()) ||
        nodes.some(node => node.memoizedProps?.buildingId === task.buildingId && node.memoizedProps.readyRecipes?.length > 0);
      if (task.collectOnly && !hasReadyDish) {
        if (dialog) { advance("close"); return true; }
        if (c.actions?.length && !saving) saving = { started: Date.now(), clicked: false };
        label.textContent = `Delivery: đã thu ${plan.food} từ ${name}.`;
        if (typeof deliveryCookRequest !== "undefined" && deliveryCookRequest?.kind === task.kind) deliveryCookRequest = null;
        if (typeof nextDeliveryCheck === "number") nextDeliveryCheck = 0;
        cookingNextCheck.set(task.kind, Date.now() + 2000);
        cookingTask = null;
        return true;
      }
      if (!dialog && !hasReadyDish && cookingQueueFull(game, building, nodes, Date.now(), task.kind)) {
        label.textContent = `${name} đã đầy hàng chờ; chưa mở bếp.`;
        cookingNextCheck.set(task.kind, Date.now() + 30000);
        if (plan.slotRank === 0 && petCookRequest?.kind === task.kind) petCookRequest = null;
        if (plan.slotRank === 0 && typeof deliveryCookRequest !== "undefined" && deliveryCookRequest?.kind === task.kind) deliveryCookRequest = null;
        cookingTask = null;
        return false;
      }
      const nextSlot = cookingSlots(task.kind)[0];
      const checkFood = nextSlot?.food || plan.food;
      const cachedRecipes = cookingRecipeCache.get(`${task.kind}:${task.buildingId}`);
      const cachedRecipe = cachedRecipes?.find(r => r.name === plan.food);
      if (!dialog && !task.collectOnly && checkFood && cachedRecipe && !hasReadyDish && !hasCookingIngredients(game, cachedRecipe, 1)) {
        label.textContent = `${name}: thiếu nguyên liệu nấu ${checkFood}; chưa mở bếp.`;
        cookingNextCheck.set(task.kind, Date.now() + 20000);
        if (plan.slotRank === 0 && petCookRequest?.kind === task.kind) {
          petCookBlocked.set(checkFood, Date.now() + 60000);
          petCookRequest = null;
        }
        if (plan.slotRank === 0 && typeof deliveryCookRequest !== "undefined" && deliveryCookRequest?.kind === task.kind) {
          if (typeof deliveryCookBlocked !== "undefined") deliveryCookBlocked.set(deliveryCookRequest.item || checkFood, Date.now() + 60000);
          deliveryCookRequest = null;
        }
        cookingTask = null;
        return false;
      }
      if (dialog && recipes) {
        task.dialog = dialog;
        advance(task.collectOnly ? "close" : "select");
        return true;
      }
      if (dialog) { cookingNextCheck.set(task.kind, Date.now() + 5000); cookingTask = null; return false; }
      const host = nodes.find(f => {
        if (!(f.stateNode instanceof HTMLElement) || typeof f.memoizedProps?.onClick !== "function") return false;
        let hasName = false, hasId = false;
        for (let p = f; p; p = p.return) {
          if (p.memoizedProps?.name === name) hasName = true;
          if (p.memoizedProps?.buildingId === task.buildingId) hasId = true;
          if (hasName && hasId) return true;
        }
        return false;
      })?.stateNode;
      // Clicking an idle building can collect ready dishes directly. Re-scan next tick.
      if (!task.openSent) {
        if (host && workbenchClick(host)) { task.openSent = true; advance("opened"); }
        else if (!host && gameBridge(nodes)) {
          const ok = task.kind === "fishmarket"
            ? openPhaserModal(nodes, "fishMarket", { buildingId: task.buildingId })
            : openPhaserModal(nodes, "cooking", { building: name, buildingId: task.buildingId });
          if (ok) { task.openSent = true; advance("opened"); }
        }
      }
      return true;
    }
    if (task.stage === "opened") {
      if (dialog && recipes) { task.dialog = dialog; advance("select"); }
      else if (dialog && task.kind === "fishmarket" && Date.now() - task.at > 1000) {
        task.dialog = dialog; task.customModal = true; advance("select");
      }
      else if (!dialog && Date.now() - task.at > 1500) { advance("close"); }
      return true;
    }
    if (!dialog || dialog !== task.dialog || (!recipes && !task.customModal)) return true;
    // Keep the picker forward compatible with recipes added by the game.
    if (recipes) {
      const foodSelects = [1, 2, 3, 4].map(rank => ui.getElementById(`${task.kind}-food-${rank}`)).filter(Boolean);
      for (const recipe of recipes.recipes) {
        for (const select of foodSelects) {
          if (![...select.options].some(option => option.value === recipe.name))
            select.add(new Option(recipe.name, recipe.name));
        }
      }
    }
    if (task.stage === "select") {
      if (task.customModal) {
        if (workbenchToolSelected(dialog, nodes, plan.food)) { advance("act"); return true; }
        const box = nodes.find(node => {
          if (!(node.stateNode instanceof HTMLElement) || !dialog.contains(node.stateNode) || typeof node.memoizedProps?.onClick !== "function") return false;
          for (let p = node; p; p = p.return)
            if ((p.key === plan.food || p.key?.endsWith(`$${plan.food}`)) && typeof p.memoizedProps?.isSelected === "boolean") return true;
          return false;
        })?.stateNode || powerButton(dialog, plan.food);
        if (box && !hitPoint(box)) box.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
        if (box && workbenchClick(box)) advance("selected");
        else if (Date.now() - task.at > 3000) { task.message = `${name}: không tìm thấy ${plan.food}.`; advance("close"); }
        return true;
      }
      const selected = recipes.recipes.find(recipe => recipe.name === plan.food);
      if (!selected) { task.message = `${plan.food} chưa có trong danh sách món hiện tại của game.`; advance("close"); return true; }
      if (recipes.selected?.name !== plan.food) { recipes.setSelected(selected); advance("selected"); }
      else advance("act");
      return true;
    }
    if (task.stage === "selected") {
      if (task.customModal) {
        if (workbenchToolSelected(dialog, nodes, plan.food) || Date.now() - task.at > 1000) advance("act");
        return true;
      }
      if (recipes.selected?.name === plan.food) advance("act");
      return true;
    }
    if (task.stage === "act") {
      if (!task.customModal && recipes.selected?.name !== plan.food) { advance("select"); return true; }
      const collect = task.customModal
        ? Boolean(powerButton(dialog, "Collect") || powerButton(dialog, "Thu thập"))
        : recipes.readyRecipes?.length > 0;
      if (!collect && plan.done >= plan.target) { task.message = `Đủ ${plan.target} lượt; đang chờ món chín để thu.`; advance("close"); return true; }
      // Recheck capacity immediately before submission; ready dishes are collected first.
      const capacity = cookingCapacity(game, Date.now(), task.kind);
      if (!collect && buildingJobs(building).length >= capacity) {
        task.message = `${name}: hàng chờ đã đầy; chờ món chín.`;
        advance("close"); return true;
      }
      const button = collect
        ? powerButton(dialog, "Collect") || powerButton(dialog, "Thu thập")
        : powerButton(dialog, "Cook") || powerButton(dialog, "Nấu") ||
          powerButton(dialog, "Craft") || powerButton(dialog, "Craft 1") || powerButton(dialog, "Chế tạo") ||
          powerButton(dialog, "Process") || powerButton(dialog, "Make") ||
          (capacity > 1 && (powerButton(dialog, "Add to Queue") || powerButton(dialog, "Thêm vào hàng chờ")));
      if (!button) {
        if (task.kind === "fishmarket") {
          console.log("[AutoBot] Fish Market debug:", {
            food: plan.food,
            building,
            buttons: [...dialog.querySelectorAll('button,[role="button"]')].map(b => ({
              text: b.textContent?.trim(),
              disabled: Boolean(b.disabled || b.closest('[disabled],[aria-disabled="true"],[inert]')),
            })),
          });
        }
        if (task.kind === "fishmarket" && !collect && buildingJobs(building).length >= 1 &&
          !powerButton(dialog, "Add to Queue") && !powerButton(dialog, "Thêm vào hàng chờ")) {
          fishmarketSingleSlot = true;
        }
        task.message = `${name}: bếp đang bận hoặc chưa đủ nguyên liệu; sẽ kiểm tra lại.`; advance("close"); return true;
      }
      plan.pending = { action: collect ? "collect" : "cook", buildingId: task.buildingId,
        queue: buildingJobs(building).map(job => String(job.id ?? `${job.name}:${job.readyAt}`)),
        activity: Number(game.farmActivity?.[`${plan.food} Cooked`] || 0), inventory: Number(game.inventory?.[plan.food] || 0) };
      writeCookingPlan(task.key, plan);
      if (workbenchClick(button)) advance("verify");
      else { delete plan.pending; writeCookingPlan(task.key, plan); }
      return true;
    }
    return true;
  }

  // Social actions use the same game-service events as the visitor controls.
  // Never send another effect until the server has confirmed the previous one.

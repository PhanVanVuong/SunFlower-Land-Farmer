  let flowerPlantTask = null, nextFlowerCheck = 0;
  function flowerHarvestChoice(game, nodes) {
    // Read the game's rendered growth stage; its timer includes temporary boosts.
    for (const f of nodes) {
      const p = f.memoizedProps;
      if (!p?.flower || p.id === undefined) continue;
      const bed = game.flowers?.flowerBeds?.[p.id], flower = bed?.flower;
      if (!flower || flower.dirty || !Number.isFinite(bed.x) || !Number.isFinite(bed.y) ||
        p.flower.plantedAt !== flower.plantedAt || p.flower.name !== flower.name) continue;
      const expected = `/${flower.name.toLowerCase().replace(/ /g, "_")}_ready.webp`;
      const stack = f.child ? [f.child] : [];
      let count = 0;
      while (stack.length && count++ < 1000) {
        const child = stack.pop(), src = child.memoizedProps?.src;
        if (child.type === "img" && typeof src === "string" && src.split(/[?#]/)[0].endsWith(expected))
          return { id: String(p.id), action: "harvest", name: flower.name };
        if (child.sibling) stack.push(child.sibling);
        if (child.child) stack.push(child.child);
      }
    }
    if (typeof gameBridge === "function" && gameBridge(nodes) && (typeof document === "undefined" || !document.getElementById("genesisBlock"))) {
      const now = Date.now();
      const windows = collectBoostWindows(
        game,
        { "Blossom Hourglass": 1.35, "Moth Shrine": 1.35 },
        typeof weatherFloodWindows === "function" ? weatherFloodWindows(game) : []
      );
      for (const [id, bed] of Object.entries(game.flowers?.flowerBeds || {})) {
        const flower = bed?.flower;
        if (!flower || flower.dirty || !Number.isFinite(bed.x) || !Number.isFinite(bed.y)) continue;
        const seed = FLOWER_RECIPES[flower.name]?.seed;
        const baseMs = flower.baseDurationMs ?? ((FLOWER_GROW_DAYS[seed] || 1) * 86400 * 1000);
        if (now > computeReadyAt(flower.plantedAt, baseMs, windows)) {
          return { id: String(id), action: "harvest", name: flower.name };
        }
      }
    }
    return null;
  }
  function flowerRecipeStep(game, target, visiting = new Set(), allowedSeeds = null) {
    const recipe = FLOWER_RECIPES[target];
    if (!recipe || visiting.has(target)) return null;
    if (allowedSeeds?.size && !allowedSeeds.has(recipe.seed)) return null;
    const seen = new Set(visiting).add(target);
    const allowed = FLOWER_BREEDS[FLOWER_COMMON_SEEDS.includes(recipe.seed) ? 0 : 1];
    const chain = recipe.chain;
    const preferred = chain.length > 1 ? chain[chain.length - 2] : null;
    const inputs = preferred
      ? [preferred, ...recipe.inputs.filter(name => name !== preferred)]
      : recipe.inputs;
    // Use a suitable ingredient already owned before growing intermediate flowers.
    const available = inputs.find(name => allowed[name] && Number(game.inventory?.[name] || 0) >= allowed[name]);
    if (available) return { target, seed: recipe.seed, crossbreed: available, chain: chain.length ? chain : [target] };
    for (const input of inputs) {
      const step = flowerRecipeStep(game, input, seen, allowedSeeds);
      if (step) return { ...step, chain: chain.length ? chain : [...step.chain, target] };
    }
    return null;
  }
  function flowerTargetChoice(game) {
    if (uiEl("flower-mode").value === "manual") return flowerPlantChoice(game, uiEl("flower-seed").value, uiEl("flower-crossbreed").value);
    const ranks = [1, 2, 3, 4].filter(rank => {
      const quantity = uiEl(`flower-quantity-${rank}`).value.trim();
      return uiEl(`flower-target-${rank}`).value !== "none" && quantity && Number.isInteger(Number(quantity)) && Number(quantity) > 0;
    });
    if (!ranks.length) return { reason: "Chọn hoa và nhập số lượng ở ít nhất một ô để trồng Best recipe." };
    const allowedSeeds = new Set(seasonalFlowerSeeds(game.season?.season));
    const label = uiEl("flower-recipe-status");
    let firstReason = "";
    for (const rank of ranks) {
      const target = uiEl(`flower-target-${rank}`).value;
      const step = flowerRecipeStep(game, target, new Set(), allowedSeeds);
      if (!step) {
        firstReason ||= `Chưa đủ nguyên liệu hoặc khác mùa cho chuỗi ${target}.`;
        continue;
      }
      // Do not fill all beds with duplicate intermediate flowers while one is growing.
      if (step.target !== target && Object.values(game.flowers?.flowerBeds || {}).some(bed =>
        bed.flower && bed.flower.crossbreed === step.crossbreed &&
        (bed.flower.name === step.target || FLOWER_RECIPES[bed.flower.name]?.seed === step.seed))) {
        firstReason ||= `Đang chờ thu hoa trung gian cho chuỗi ${target}.`;
        continue;
      }
      const choice = flowerPlantChoice(game, step.seed, step.crossbreed);
      if (choice.reason) {
        firstReason ||= choice.reason;
        continue;
      }
      label.textContent = `${step.chain.join(" → ")} · Ô ${rank}: ${step.seed} + ${step.crossbreed} → ${step.target}`;
      return { ...choice, planRank: step.target === target ? rank : null, planTarget: target,
        planQuantity: uiEl(`flower-quantity-${rank}`).value };
    }
    label.textContent = firstReason;
    return { reason: firstReason };
  }
  function flowerPlantChoice(game, seed, crossbreed) {
    if (!FLOWER_SEASON_SEEDS[game.season?.season]) return { reason: "Chưa đọc được mùa trong game." };
    if (!seasonalFlowerSeeds(game.season?.season).includes(seed))
      return { reason: "Hạt hoa đã chọn không đúng mùa." };
    const amount = FLOWER_BREEDS[FLOWER_COMMON_SEEDS.includes(seed) ? 0 : 1][crossbreed];
    if (!amount) return { reason: "Chọn nguyên liệu lai phù hợp với loại hạt hoa." };
    if (Number(game.inventory?.[seed] || 0) < 1) return { reason: `Hết ${seed}; đang chờ hạt.` };
    if (Number(game.inventory?.[crossbreed] || 0) < amount)
      return { reason: `Cần ${amount} ${crossbreed}/luống; không đủ trong kho.` };
    const placedBeds = Object.entries(game.flowers?.flowerBeds || {}).filter(([, bed]) =>
      Number.isFinite(bed.x) && Number.isFinite(bed.y));
    const entry = placedBeds.find(([, bed]) => !bed.flower);
    if (!entry) return { reason: placedBeds.length
      ? "Các luống hoa trên đảo đều đang có hoa; chờ thu hoạch."
      : "Không có luống hoa trống đã đặt trên đảo." };
    return { id: entry[0], seed, crossbreed, amount };
  }
  function tickFlowerPlant(game = null, sharedNodes = null) {
    const label = uiEl("flower-plant-status");
    if (!flowerPlantTask && (!game || Date.now() < nextFlowerCheck || (!uiEl("auto-plant-flower").checked && !uiEl("auto-harvest-flower").checked) ||
      pending || preparedTarget || itemSelection || power || saving || activeKind || woodRow)) return false;
    const nodes = sharedNodes || fibers(reactRoot());
    const service = gameContext(nodes)?.gameService;
    const snapshot = service?.getSnapshot?.() ?? service?.state;
    const c = snapshot?.context;
    if (flowerPlantTask) {
      const task = flowerPlantTask;
      if (Date.now() - task.at > 15000) {
        if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
          log("Trồng hoa: quá thời gian xác nhận; tự phục hồi sau 60s.", "warn");
          flowerPlantTask = null;
          nextFlowerCheck = Date.now() + 60000;
          return false;
        }
        stop("Trồng hoa: chưa xác nhận thao tác, đã dừng để tránh trồng lặp."); return true;
      }
      if (!c) return true;
      if (c.visitorId !== undefined || c.farmId !== task.farmId || location.href !== task.url) {
        stop("Trồng hoa: farm đã thay đổi; dừng thao tác."); return true;
      }
      const flower = c.state.flowers?.flowerBeds?.[task.id]?.flower;
      const confirmed = task.action === "harvest" ? !!c.state.flowers?.flowerBeds?.[task.id] && !flower :
        flower?.plantedAt && flower.crossbreed === task.crossbreed && Number(c.state.inventory?.[task.seed] || 0) <= task.seedBefore - 1;
      if (confirmed) {
        if (task.planRank && uiEl(`flower-target-${task.planRank}`).value === task.planTarget) {
          const quantity = uiEl(`flower-quantity-${task.planRank}`);
          if (quantity.value === task.planQuantity) {
            quantity.value = String(Math.max(0, Number(quantity.value) - 1));
            saveSettings();
          }
        }
        flowerPlantTask = null;
        saving = { started: Date.now(), clicked: false };
        label.textContent = task.action === "harvest" ? `Đã thu ${task.name} ở luống ${task.id}.` :
          `Đã trồng luống ${task.id}: ${task.seed} + ${task.amount} ${task.crossbreed}.`;
        log(label.textContent, "success");
      }
      return true;
    }
    if (!c || c.visitorId !== undefined || !snapshot.matches("playing") || danger()) return false;
    const harvest = uiEl("auto-harvest-flower").checked && flowerHarvestChoice(c.state, nodes);
    const choice = harvest || (uiEl("auto-plant-flower").checked ?
      flowerTargetChoice(c.state) :
      { reason: "Chưa có hoa sẵn sàng thu hoạch trên bản đồ." });
    if (choice.reason) { label.textContent = choice.reason; return false; }
    flowerPlantTask = { ...choice, at: Date.now(), farmId: c.farmId, url: location.href,
      seedBefore: Number(c.state.inventory[choice.seed]) };
    label.textContent = `Đang ${harvest ? "thu hoạch" : "trồng"} luống ${choice.id}; chờ game xác nhận…`;
    const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
    const dispatch = bridge?.dispatch ? (evt => bridge.dispatch(evt)) : (service?.send ? (evt => service.send(evt)) : null);
    if (!dispatch) { flowerPlantTask = null; return false; }
    dispatch(harvest ? { type: "flower.harvested", id: choice.id } :
      { type: "flower.planted", id: choice.id, seed: choice.seed, crossbreed: choice.crossbreed });
    if (typeof _snapTick === "number") _snapTick = -1;
    return true;
  }


  let craftingTask = null, nextCraftingCheck = 0, craftingOptionsSig = null;
  const CRAFTING_RESOURCE_ACCESSORS = {
    Tree: g => g.trees,
    "Stone Rock": g => g.stones,
    "Iron Rock": g => g.iron,
    "Gold Rock": g => g.gold,
    "Crimstone Rock": g => g.crimstone,
    "Sunstone Rock": g => g.sunstones,
    "Crop Plot": g => g.crops,
    "Fruit Patch": g => g.fruitPatches,
    "Flower Bed": g => g.flowers?.flowerBeds,
    Beehive: g => g.beehives,
    "Oil Reserve": g => g.oilReserves,
    "Lava Pit": g => g.lavaPits,
  };
  function padCraftingIngredients(recipe) {
    const list = Array.isArray(recipe?.ingredients) ? recipe.ingredients : [];
    return Array.from({ length: 9 }, (_, i) => list[i] ?? null);
  }
  function craftingCollectibleFree(game, name) {
    const total = Math.floor(Number(game.inventory?.[name] || 0));
    if (total <= 0) return 0;
    let placed = 0;
    for (const s of [game.collectibles, game.home?.collectibles, game.interior?.ground?.collectibles, game.interior?.level_one?.collectibles]) {
      if (Array.isArray(s?.[name])) placed += s[name].filter(item => item?.coordinates !== undefined).length;
    }
    if (Array.isArray(game.buildings?.[name])) placed += game.buildings[name].filter(b => b?.coordinates !== undefined).length;
    if (Array.isArray(game.petHouse?.pets?.[name])) placed += game.petHouse.pets[name].filter(p => p?.coordinates !== undefined).length;
    const resAcc = CRAFTING_RESOURCE_ACCESSORS[name];
    if (resAcc) {
      placed += Object.values(resAcc(game) || {}).filter(r => r && r.x !== undefined && r.y !== undefined && (!r.name || r.name === name)).length;
    }
    return Math.max(0, total - placed);
  }
  function craftingWearableFree(game, name) {
    const total = Math.floor(Number(game.wardrobe?.[name] || 0));
    if (total <= 0) return 0;
    let equipped = 0;
    const sets = [game.bumpkin?.equipped, ...Object.values(game.farmHands?.bumpkins || {}).map(f => f?.equipped)].filter(Boolean);
    for (const eq of sets) {
      for (const item of Object.values(eq)) if (item === name) equipped++;
    }
    return Math.max(0, total - equipped);
  }
  function craftingMaxBatches(game, recipe) {
    if (!Array.isArray(recipe?.ingredients) || !recipe.ingredients.some(Boolean)) return 0;
    const needCol = new Map(), needWear = new Map();
    for (const slot of recipe.ingredients.slice(0, 9)) {
      if (!slot) continue;
      if (slot.collectible) needCol.set(slot.collectible, (needCol.get(slot.collectible) || 0) + 1);
      else if (slot.wearable) needWear.set(slot.wearable, (needWear.get(slot.wearable) || 0) + 1);
      else return 0;
    }
    if (!needCol.size && !needWear.size) return 0;
    let max = Infinity;
    for (const [name, need] of needCol) max = Math.min(max, Math.floor(craftingCollectibleFree(game, name) / need));
    for (const [name, need] of needWear) max = Math.min(max, Math.floor(craftingWearableFree(game, name) / need));
    return Number.isFinite(max) ? Math.max(0, max) : 0;
  }
  function craftingOutputCount(game, recipe) {
    return recipe?.type === "wearable"
      ? Number(game.wardrobe?.[recipe.name] || 0)
      : Number(game.inventory?.[recipe?.name] || 0);
  }
  function isCraftingBoxDisabled(game, now = Date.now()) {
    if (typeof isBuildingTornadoDisabled === "function") {
      return isBuildingTornadoDisabled(game, "Crafting Box", undefined, now);
    }
    const calTornado = game.calendar?.tornado;
    const pick = game.weather?.tornado;
    if (!Array.isArray(pick?.buildings) || !pick.buildings.length) return false;
    if (calTornado && (calTornado.protected || new Date(calTornado.startedAt || 0).getTime() <= now - 86400000)) return false;
    if (!calTornado && (!pick.startAt || pick.startAt <= now - 86400000)) return false;
    const copies = game.buildings?.["Crafting Box"] || [];
    const placed = copies.filter(b => b?.coordinates !== undefined);
    const checked = placed.length ? placed : copies;
    return checked.length > 0 && checked.every(b => pick.buildings.some(p => p.name === "Crafting Box" && p.id === b.id));
  }
  function craftingQueueReadyAts(queue, game) {
    const windows = collectBoostWindows(game, { "Super Totem": 2, "Time Warp Totem": 2, "Fox Shrine": 1.35 });
    let boxFreeAt;
    return (queue || []).map(craft => {
      const base = craft.baseDurationMs;
      const startedAt = craft.startedAt ?? boxFreeAt;
      const readyAt = base === undefined || startedAt === undefined
        ? Number(craft.readyAt)
        : computeReadyAt(startedAt, base, windows);
      const occupies = base === undefined
        ? (craft.startedAt === undefined || Number(craft.readyAt) > Number(craft.startedAt))
        : base > 0;
      if (occupies) boxFreeAt = readyAt;
      return readyAt;
    });
  }
  function craftingIcon(name, strict = false) {
    if (!name || name === "none") return [];
    const gameAssets = "https://sunflower-land.com/game-assets";
    const rawAssets = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets";
    const materialSlugs = {
      Cushion: "cushion", Timber: "timber", "Bee Box": "bee_box", Crimsteel: "crimsteel",
      "Merino Cushion": "merino_cushion", "Ocean's Treasure": "oceans_treasure_2",
      "Royal Bedding": "royal_bedding", "Royal Ornament": "royal_ornament",
      "Kelp Fibre": "kelp_fibre", "Hardened Leather": "hardened_leather",
      "Synthetic Fabric": "synthetic_fabric",
    };
    const specialIcons = {
      "Basic Bed": `${gameAssets}/decorations/bed.png`,
      "Floral Bed": `${rawAssets}/bumpkins/flower_bed.webp`,
      "Double Bed": `${rawAssets}/sfts/double_bed.webp`,
      "Messy Bed": `${rawAssets}/sfts/messy_bed.webp`,
      "Pearl Bed": `${rawAssets}/sfts/pearl_bed.webp`,
      "Pet Bed": `${rawAssets}/sfts/pet_bed.webp`,
      "Salt Crystal Bed": `${rawAssets}/sfts/salt_crystal_bed.webp`,
      "Sizzle Doll": `${rawAssets}/sfts/dolls/sizzler_doll.webp`,
      "Cluck Doll": `${rawAssets}/sfts/dolls/cluky_doll.webp`,
      "Pig Doll": `${rawAssets}/sfts/pig_doll.webp`,
      "Basic Bear": `${rawAssets}/sfts/bears/basic_bear.png`,
      "Bear Trap": `${rawAssets}/sfts/bears/bear_trap.png`,
      "Jacuzzi Bear": `${rawAssets}/sfts/bears/spa_bear.webp`,
      "Pig Plush": `${rawAssets}/sfts/pig_plush.webp`,
    };
    if (materialSlugs[name]) return [`${gameAssets}/crafting/${materialSlugs[name]}.webp`];
    if (specialIcons[name]) return [specialIcons[name]];
    const snake = name.toLowerCase().replace(/'/g, "").replace(/[ -]+/g, "_");
    if (name === "Doll" || / Doll$/.test(name)) return [`${rawAssets}/sfts/dolls/${snake}.webp`, `${rawAssets}/sfts/${snake}.webp`];
    if (/ Bed$/.test(name)) return [`${rawAssets}/bumpkins/${snake}.webp`, `${rawAssets}/sfts/${snake}.webp`];
    if (/ Bear$/.test(name)) {
      const webpBears = new Set(["goblin_bear", "human_bear", "lifeguard_bear", "pirate_bear", "snorkel_bear", "spa_bear", "turtle_bear", "vampire_bear", "whale_bear"]);
      return webpBears.has(snake)
        ? [`${rawAssets}/sfts/bears/${snake}.webp`, `${rawAssets}/sfts/bears/${snake}.png`]
        : [`${rawAssets}/sfts/bears/${snake}.png`, `${rawAssets}/sfts/bears/${snake}.webp`];
    }
    if (/ Plush$/.test(name)) return [`${rawAssets}/sfts/${snake}.webp`];
    return strict ? [] : [`${gameAssets}/crafting/${snake}.webp`, `${rawAssets}/sfts/${snake}.webp`];
  }
  function formatCraftDuration(ms) {
    const n = Number(ms || 0);
    if (n <= 0) return "Instant";
    const mins = Math.round(n / 60000);
    return mins >= 60 ? `${+(mins / 60).toFixed(1)}h` : `${Math.max(1, mins)}m`;
  }
  function syncCraftingOptions(game, force = false) {
    if (!game) return;
    syncCraftingOptions._lastGame = game;
    if (!force && craftingOptionsSig !== null &&
      syncCraftingOptions._lastInv === game.inventory &&
      syncCraftingOptions._lastWardrobe === game.wardrobe &&
      syncCraftingOptions._lastCollectibles === game.collectibles &&
      syncCraftingOptions._lastHomeCollectibles === game.home?.collectibles &&
      syncCraftingOptions._lastRecipes === game.craftingBox?.recipes) return;
    if (!force && ((typeof document !== "undefined" && document.hidden) ||
      (typeof isMinimized !== "undefined" && isMinimized) || uiEl("crafting-settings")?.hidden)) return;
    syncCraftingOptions._lastInv = game.inventory;
    syncCraftingOptions._lastWardrobe = game.wardrobe;
    syncCraftingOptions._lastCollectibles = game.collectibles;
    syncCraftingOptions._lastHomeCollectibles = game.home?.collectibles;
    syncCraftingOptions._lastRecipes = game.craftingBox?.recipes;
    const recipesObj = game.craftingBox?.recipes || {};
    const list = Object.values(recipesObj)
      .filter(r => r?.name && Array.isArray(r.ingredients) && r.ingredients.some(Boolean))
      .sort((a, b) => (Number(a.time || 0) === 0 ? 0 : 1) - (Number(b.time || 0) === 0 ? 0 : 1) || a.name.localeCompare(b.name));
    const sig = list.map(r => `${r.name}:${craftingMaxBatches(game, r)}`).join("|");
    if (sig === craftingOptionsSig) return;
    craftingOptionsSig = sig;
    for (let rank = 1; rank <= 4; rank++) {
      const select = uiEl(`crafting-recipe-${rank}`);
      if (!select) continue;
      const old = select.value;
      const opts = [new Option(`Món ${rank}`, "none"), ...list.map(r =>
        new Option(`${r.name} (${formatCraftDuration(r.time)}) · ×${craftingMaxBatches(game, r)}`, r.name))];
      if (old && old !== "none" && !list.some(r => r.name === old)) opts.push(new Option(`${old} (chưa mở khóa)`, old));
      select.replaceChildren(...opts);
      select.value = old && [...select.options].some(o => o.value === old) ? old : "none";
      if (typeof priorityRenderers !== "undefined") priorityRenderers.get(select)?.();
    }
  }
  function craftingRecipeNeeds(recipe) {
    if (!Array.isArray(recipe?.ingredients) || !recipe.ingredients.some(Boolean)) return null;
    const map = new Map();
    for (const slot of recipe.ingredients.slice(0, 9)) {
      if (!slot) continue;
      const kind = slot.collectible ? "collectible" : slot.wearable ? "wearable" : null;
      const name = slot.collectible || slot.wearable;
      if (!kind || !name) return null;
      const key = `${kind}:${name}`;
      const entry = map.get(key) || { kind, name, need: 0 };
      entry.need++;
      map.set(key, entry);
    }
    return map.size ? [...map.values()] : null;
  }
  function craftingResolveSlot(game, targetName, queue, cap, visiting = new Set()) {
    const recipes = game.craftingBox?.recipes || {};
    const recipe = recipes[targetName];
    if (!recipe) return { blocked: "chưa mở khóa công thức" };
    if (visiting.has(targetName)) return { blocked: "lỗi vòng lặp công thức" };
    const needs = craftingRecipeNeeds(recipe);
    if (!needs?.length) return { blocked: "công thức không hợp lệ" };
    const missingBase = [];
    const subNeeds = [];
    for (const item of needs) {
      const free = item.kind === "wearable"
        ? craftingWearableFree(game, item.name)
        : craftingCollectibleFree(game, item.name);
      if (free >= item.need) continue;
      if (recipes[item.name] && !visiting.has(item.name)) {
        subNeeds.push({ ...item, free });
      } else {
        missingBase.push(`${item.name} (${free}/${item.need})`);
      }
    }
    // Never waste resources crafting sub-ingredients if a non-craftable base ingredient is missing.
    if (missingBase.length) return { blocked: `thiếu ${missingBase.join(", ")}` };
    let waitingSub = "", subBlocked = "";
    const nextVisiting = new Set(visiting).add(targetName);
    for (const item of subNeeds) {
      const inQueue = queue.filter(q => q?.name === item.name).length;
      if (item.free + inQueue >= item.need) {
        if (!waitingSub) waitingSub = `đang chờ ${item.name} trong hàng chờ`;
        continue;
      }
      const sub = craftingResolveSlot(game, item.name, queue, cap, nextVisiting);
      if (sub.start) return { start: sub.start, isSub: true };
      if (!subBlocked) subBlocked = `${item.name}: ${sub.blocked}`;
    }
    if (subBlocked) return { blocked: subBlocked };
    if (waitingSub) return { blocked: waitingSub };
    const isInstant = Number(recipe.time || 0) === 0;
    if (!isInstant && queue.length >= cap) return { blocked: `hàng chờ đầy (${queue.length}/${cap} slot)` };
    return { start: { recipeName: recipe.name, recipe, isInstant }, isSub: false };
  }
  function craftingWork(game, now = Date.now()) {
    craftingWork._lastBlocked = "";
    const placed = (game.buildings?.["Crafting Box"] || []).some(b => b?.coordinates !== undefined && Number(b.readyAt || 0) <= now);
    if (!placed || isCraftingBoxDisabled(game, now)) return null;
    const queue = game.craftingBox?.queue || [];
    const readyAts = craftingQueueReadyAts(queue, game);
    const collectOn = typeof ui === "undefined" || uiEl("auto-crafting-collect")?.checked !== false;
    if (collectOn && readyAts.some(t => Number.isFinite(t) && t <= now)) {
      const readyIds = queue.filter((_, i) => readyAts[i] <= now).map(q => q.id);
      return { action: "collect", readyIds, beforeQueueLen: queue.length };
    }
    const queueOn = typeof ui === "undefined" || uiEl("auto-crafting-queue")?.checked !== false;
    if (!queueOn) return null;
    const cap = cookingCapacity(game, now);
    for (let rank = 1; rank <= 4; rank++) {
      const name = uiEl(`crafting-recipe-${rank}`)?.value;
      const qty = Number(uiEl(`crafting-amount-${rank}`)?.value || 0);
      if (!name || name === "none" || !Number.isInteger(qty) || qty <= 0) continue;
      const res = craftingResolveSlot(game, name, queue, cap);
      if (res.start) {
        return {
          action: "start", rank, recipeName: res.start.recipeName, recipe: res.start.recipe,
          isInstant: res.start.isInstant, isSub: Boolean(res.isSub), targetName: name,
        };
      }
      if (!craftingWork._lastBlocked && res.blocked) {
        craftingWork._lastBlocked = `Ô ${rank} (${name}): ${res.blocked}`;
      }
    }
    return null;
  }
  function tickCraftingBox(startGame = null, sharedNodes = null) {
    const label = uiEl("crafting-status");
    if (!craftingTask && (!startGame || !enabled.crafting || Date.now() < nextCraftingCheck ||
      activeKind || pending || preparedTarget || itemSelection || saving || power || woodRow)) return false;
    const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
    const service = context?.gameService;
    const snapshot = service?.getSnapshot?.() ?? service?.state;
    const c = snapshot?.context, game = c?.state;
    if (!c || !game) return !!craftingTask;
    syncCraftingOptions(game);
    const now = Date.now();
    const queue = game.craftingBox?.queue || [];
    const readyAts = craftingQueueReadyAts(queue, game);
    const cap = cookingCapacity(game, now);
    const nextReadyAt = readyAts.filter(t => Number.isFinite(t) && t > now).sort((a, b) => a - b)[0];
    const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
    const dispatch = bridge?.dispatch ? (evt => bridge.dispatch(evt)) : (service?.send ? (evt => service.send(evt)) : null);

    const sendNext = work => {
      if (typeof dispatch !== "function") return false;
      if (work.action === "collect") {
        craftingTask = { action: "collect", readyIds: work.readyIds, beforeQueueLen: work.beforeQueueLen,
          at: Date.now(), farmId: c.farmId, url: location.href };
        if (label) label.textContent = `Đang thu ${work.readyIds.length} món đã chế tạo xong...`;
        dispatch({ type: "crafting.collected" });
      } else {
        const queueItemId = randomCropId();
        craftingTask = {
          action: "start", rank: work.rank, recipeName: work.recipeName, recipe: work.recipe,
          isInstant: work.isInstant, isSub: Boolean(work.isSub), targetName: work.targetName || work.recipeName,
          queueItemId, beforeOutput: craftingOutputCount(game, work.recipe),
          at: Date.now(), farmId: c.farmId, url: location.href,
        };
        if (label) {
          label.textContent = work.isSub
            ? `Đang chế tạo ${work.recipeName} (trung gian cho ${work.targetName}, Ô ${work.rank})...`
            : `Đang chế tạo ${work.recipeName} (Ô ${work.rank})...`;
        }
        dispatch({ type: "crafting.started", ingredients: padCraftingIngredients(work.recipe), queueItemId });
      }
      if (typeof _snapTick === "number") _snapTick = -1;
      return true;
    };

    if (craftingTask) {
      const task = craftingTask;
      if (Date.now() - task.at > 15000) {
        craftingTask = null;
        if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
          log(`Crafting Box: quá thời gian xác nhận (${task.action}); tự phục hồi sau 60s.`, "warn");
          nextCraftingCheck = Date.now() + 60000;
          return false;
        }
        stop(`Crafting Box: chưa xác nhận bước ${task.action}; đã dừng để tránh chế tạo lặp.`);
        return true;
      }
      if (c.visitorId !== undefined || c.farmId !== task.farmId || location.href !== task.url) {
        craftingTask = null;
        stop("Crafting Box: farm đã thay đổi; dừng thao tác.");
        return true;
      }
      const confirmed = task.action === "collect"
        ? queue.length < task.beforeQueueLen || !task.readyIds.some(id => queue.some(q => q.id === id))
        : task.isInstant
          ? craftingOutputCount(game, task.recipe) > task.beforeOutput
          : queue.some(q => q.id === task.queueItemId) || craftingOutputCount(game, task.recipe) > task.beforeOutput;
      if (!confirmed) return true;
      if (task.action === "start") {
        if (!task.isSub) {
          const sel = uiEl(`crafting-recipe-${task.rank}`);
          const amt = uiEl(`crafting-amount-${task.rank}`);
          const cur = Number(amt?.value || 0);
          if (sel?.value === task.recipeName && amt && Number.isFinite(cur) && cur > 0) {
            amt.value = String(Math.max(0, cur - 1));
            saveSettings();
          }
          log(`Crafting Box: đã chế tạo ${task.recipeName} (Ô ${task.rank}).`, "success");
        } else {
          log(`Crafting Box: đã chế tạo nguyên liệu trung gian ${task.recipeName} cho ${task.targetName} (Ô ${task.rank}).`, "success");
        }
      } else {
        log(`Crafting Box: đã thu ${task.readyIds.length} thành phẩm.`, "success");
      }
      craftingTask = null;
      syncCraftingOptions(game, true);
      if (enabled.crafting && c.visitorId === undefined && snapshot.matches?.("playing") && !danger()) {
        const more = craftingWork(game, Date.now());
        if (more && sendNext(more)) return true;
      }
      if (c.actions?.length && !saving) saving = { started: Date.now(), clicked: false };
      const freshReady = craftingQueueReadyAts(game.craftingBox?.queue || [], game).filter(t => Number.isFinite(t) && t > Date.now()).sort((a, b) => a - b)[0];
      nextCraftingCheck = freshReady ? Math.min(freshReady + 500, Date.now() + 20000) : Date.now() + 5000;
      if (label) {
        const qLen = (game.craftingBox?.queue || []).length;
        const blocked = craftingWork._lastBlocked;
        label.textContent = freshReady
          ? `${blocked ? `${blocked} · ` : ""}Hàng chờ: ${qLen}/${cap} slot · mốc chín tiếp: ${new Date(freshReady).toLocaleTimeString("vi-VN")}.`
          : blocked ? `${blocked}.` : `Đã hoàn tất đợt chế tạo · Hàng chờ: ${qLen}/${cap} slot.`;
      }
      return true;
    }

    if (c.visitorId !== undefined || !snapshot.matches?.("playing") || danger()) return false;
    const placed = (game.buildings?.["Crafting Box"] || []).some(b => b?.coordinates !== undefined && Number(b.readyAt || 0) <= now);
    if (!placed) {
      if (label) label.textContent = "Chưa có Crafting Box đã đặt trên đảo.";
      nextCraftingCheck = now + 15000;
      return false;
    }
    if (isCraftingBoxDisabled(game, now)) {
      if (label) label.textContent = "Crafting Box đang bị khóa bởi bão Tornado.";
      nextCraftingCheck = now + 15000;
      return false;
    }
    const work = craftingWork(game, now);
    if (!work) {
      if (label) {
        const reason = craftingWork._lastBlocked;
        label.textContent = reason && nextReadyAt
          ? `${reason} · Hàng chờ: ${queue.length}/${cap} slot · mốc chín: ${new Date(nextReadyAt).toLocaleTimeString("vi-VN")}.`
          : reason
            ? `${reason}.`
            : nextReadyAt
              ? `Hàng chờ: ${queue.length}/${cap} slot · mốc chín: ${new Date(nextReadyAt).toLocaleTimeString("vi-VN")}.`
              : "Chọn công thức & nhập số lượng ở Ô 1 → 4.";
      }
      nextCraftingCheck = nextReadyAt ? Math.min(nextReadyAt + 500, now + 20000) : now + 5000;
      return false;
    }
    return sendNext(work);
  }


  let petTask = null, nextPetCheck = 0;
  function petFoodBuilding(food) {
    return ["firepit", "kitchen", "bakery", "deli", "smoothie"].find(kind => COOKING_FOODS[kind].includes(food)) || null;
  }
  function petLevelFromXp(xp) {
    return Math.floor((1 + Math.sqrt(1 + 0.08 * Math.max(0, Number(xp) || 0))) / 2);
  }
  function petSameUtcDay(a, b) {
    if (!Number.isFinite(a) || a <= 0) return false;
    return Math.floor(a / 86400000) === Math.floor(b / 86400000);
  }
  function petIsNeglected(pet, isNft, now = Date.now()) {
    if (!pet || Number(pet.experience || 0) <= 0) return false;
    const lastFedAt = Math.max(Number(pet.requests?.fedAt || 0), Number(pet.cheeredAt || 0));
    const dayMs = 86400000;
    const lastDay = Math.floor(lastFedAt / dayMs);
    const today = Math.floor(now / dayMs);
    return today - lastDay >= (isNft ? 7 : 3);
  }
  function petNftTypeFedToday(nfts, petType, excludeId, now = Date.now()) {
    if (!petType) return false;
    return Object.values(nfts || {}).some(other =>
      other && other.id !== excludeId && other.traits?.type === petType &&
      Number(other.experience || 0) > 0 && petSameUtcDay(Number(other.requests?.fedAt || 0), now));
  }
  function petFoodDifficulty(food) {
    if (PET_REQUESTS.easy.includes(food)) return "easy";
    if (PET_REQUESTS.medium.includes(food)) return "medium";
    if (PET_REQUESTS.hard.includes(food)) return "hard";
    return null;
  }
  function petFilteredRequests(pet, isNft, now = Date.now()) {
    const raw = Array.isArray(pet?.requests?.food) ? pet.requests.food : [];
    const level = petLevelFromXp(pet?.experience);
    let list;
    if (isNft) {
      if (level < 30 || level < 200) {
        const maxMedium = level < 30 ? 1 : 2;
        const maxTotal = level < 30 ? 3 : 4;
        let easy = 0, medium = 0, hard = 0;
        list = [];
        for (const food of raw) {
          const diff = petFoodDifficulty(food);
          if (diff === "easy" && easy < 1) { list.push(food); easy++; }
          else if (diff === "medium" && medium < maxMedium) { list.push(food); medium++; }
          else if (diff === "hard" && hard < 1) { list.push(food); hard++; }
          if (list.length === maxTotal) break;
        }
      } else {
        list = [...raw];
      }
    } else if (level < 10) {
      list = [];
      for (const food of raw) {
        const diff = petFoodDifficulty(food);
        if (diff && diff !== "hard") {
          list.push(food);
          if (list.length === 2) break;
        }
      }
    } else {
      list = [...raw];
    }
    const fedToday = petSameUtcDay(Number(pet?.requests?.fedAt || 0), now) && Array.isArray(pet?.requests?.foodFed)
      ? pet.requests.foodFed : [];
    return list.filter(food => !fedToday.includes(food));
  }
  function petIsPlaced(pet, id, isNft, game) {
    if (!pet) return false;
    if (isNft) return Boolean(pet.coordinates);
    return [game.collectibles, game.home?.collectibles, game.interior?.ground?.collectibles,
      game.interior?.level_one?.collectibles].some(s => s?.[id]?.some(item => item?.coordinates)) ||
      Boolean(game.petHouse?.pets?.[id]?.some(item => item?.coordinates));
  }
  function petAllowedFoods() {
    return new Set(PET_ALL_FOODS.filter(food => uiEl(PET_FOOD_ID(food))?.checked));
  }
  function petSortFoods(foods, order) {
    if (order !== "easy" && order !== "hard") return foods;
    const rank = { easy: 0, medium: 1, hard: 2 };
    return [...foods].sort((a, b) => {
      const da = rank[petFoodDifficulty(a)] ?? 1;
      const db = rank[petFoodDifficulty(b)] ?? 1;
      if (da !== db) return order === "easy" ? da - db : db - da;
      const xa = Number(typeof PET_FOOD_XP !== "undefined" ? PET_FOOD_XP[a] : 0) || 0;
      const xb = Number(typeof PET_FOOD_XP !== "undefined" ? PET_FOOD_XP[b] : 0) || 0;
      return order === "easy" ? xa - xb : xb - xa;
    });
  }
  let petListSignature = "";
  function renderPetList(pets, game, now, allowed, reqAmount) {
    const container = uiEl("pet-list");
    if (!container || typeof container.replaceChildren !== "function") return;
    if (!pets.length) {
      if (petListSignature !== "empty") {
        petListSignature = "empty";
        container.hidden = true;
        container.replaceChildren();
      }
      return;
    }
    const order = uiEl("pet-feed-order")?.value || "default";
    const rows = pets.map(item => {
      const xp = Number(item.pet.experience || 0);
      const level = petLevelFromXp(xp);
      const energy = Number(item.pet.energy || 0);
      const sleeping = now - Number(item.pet.pettedAt || 0) >= PET_NAP_MS;
      const fedToday = petSameUtcDay(Number(item.pet.requests?.fedAt || 0), now) && Array.isArray(item.pet.requests?.foodFed)
        ? item.pet.requests.foodFed : [];
      const wanted = petSortFoods(petFilteredRequests(item.pet, item.isNft, now), order);
      const chips = [
        ...fedToday.map(food => ({ food, state: "fed", label: `✅ ${food}` })),
        ...wanted.map(food => {
          const have = Number(game.inventory?.[food] || 0);
          const ready = have >= reqAmount;
          const picked = allowed.has(food);
          return {
            food,
            state: ready ? "ready" : "missing",
            label: `${ready ? "🍖" : "🍳"} ${food} (${have})${picked ? "" : " · tắt"}`,
          };
        }),
      ];
      if (!item.isNft && level < 10) chips.push({ food: "lock", state: "locked", label: "🔒 Lv10" });
      return { id: item.id, level, energy, xp, sleeping, chips };
    });
    const sig = JSON.stringify(rows);
    if (sig === petListSignature) return;
    petListSignature = sig;
    container.hidden = false;
    container.replaceChildren(...rows.map(row => {
      const card = document.createElement("div");
      card.className = "pet-card";
      const head = document.createElement("div");
      head.className = "pet-card-head";
      const name = document.createElement("span");
      name.textContent = `${row.sleeping ? "😴" : "🐾"} ${row.id}`;
      const stats = document.createElement("span");
      stats.className = "pet-card-meta";
      stats.textContent = `Lv.${row.level} · ⚡${row.energy} · XP ${row.xp}`;
      head.append(name, stats);
      const reqs = document.createElement("div");
      reqs.className = "pet-card-reqs";
      for (const chip of row.chips) {
        const el = document.createElement("span");
        el.className = `pet-req-chip ${chip.state}`;
        el.textContent = chip.label;
        reqs.append(el);
      }
      card.append(head, reqs);
      return card;
    }));
  }
  function tickPet(startGame = null, sharedNodes = null) {
    const label = uiEl("pet-status");
    if (!petTask && (!startGame || !enabled.pet || Date.now() < nextPetCheck || pending || preparedTarget ||
      itemSelection || power || saving || woodRow || cookingTask || flowerPlantTask || saltTask || saltNodeTask ||
      axeRestockTask || seedBuyTask || henTask || compostTask || honeyTask ||
      (typeof craftingTask !== "undefined" && craftingTask) ||
      (typeof deliveryTask !== "undefined" && deliveryTask) ||
      (typeof socialTask !== "undefined" && socialTask) ||
      (typeof giantFruitTask !== "undefined" && giantFruitTask))) return false;
    const nodes = sharedNodes || fibers(reactRoot());
    const service = gameContext(nodes)?.gameService;
    const snapshot = service?.getSnapshot?.() ?? service?.state;
    const c = snapshot?.context, game = c?.state;
    if (petTask) {
      const task = petTask;
      if (Date.now() - task.at > 15000) {
        petTask = null;
        nextPetCheck = Date.now() + 10000;
        if (label) label.textContent = `Pet House: quá thời gian xác nhận ${task.id}; thử lại sau.`;
        return false;
      }
      if (!c || c.visitorId !== undefined || c.farmId !== task.farmId || location.href !== task.url) {
        petTask = null;
        return false;
      }
      const current = task.isNft ? game?.pets?.nfts?.[task.id] : game?.pets?.common?.[task.id];
      const confirmed = task.action === "pet"
        ? Number(current?.pettedAt || 0) > task.beforePettedAt || Number(current?.experience || 0) > task.beforeXp
        : (petSameUtcDay(Number(current?.requests?.fedAt || 0), Date.now()) &&
          Boolean(current?.requests?.foodFed?.includes(task.food))) || Number(current?.experience || 0) > task.beforeXp;
      if (confirmed) {
        const msg = task.action === "pet"
          ? `Pet House: đã đánh thức ${task.id} (+EXP ${task.beforeXp} → ${Number(current?.experience || 0)}).`
          : `Pet House: đã cho ${task.id} ăn ${task.food} (+EXP ${task.beforeXp} → ${Number(current?.experience || 0)}).`;
        if (label) label.textContent = msg;
        log(msg, "success");
        petTask = null;
        nextPetCheck = Date.now() + 500;
        if (!saving) saving = { started: Date.now(), clicked: false };
      }
      return true;
    }
    if (!c || !game || c.visitorId !== undefined || !snapshot.matches("playing") || danger()) return false;
    const now = Date.now();
    const pets = [];
    for (const [id, pet] of Object.entries(game.pets?.common || {})) {
      if (petIsPlaced(pet, id, false, game)) pets.push({ id, petId: id, pet, isNft: false });
    }
    for (const [id, pet] of Object.entries(game.pets?.nfts || {})) {
      if (petIsPlaced(pet, id, true, game)) pets.push({ id, petId: Number(id), pet, isNft: true });
    }
    if (!pets.length) {
      if (label) label.textContent = "Pet House: chưa thấy pet đang đặt trên đảo hoặc trong Pet House.";
      nextPetCheck = now + 15000;
      return false;
    }

    const allowed = petAllowedFoods();
    const reqAmount = Object.values(game.bumpkin?.equipped || {}).includes("Paw Aura") ? 0 : 1;
    const feedOrder = uiEl("pet-feed-order")?.value || "default";
    renderPetList(pets, game, now, allowed, reqAmount);

    if (uiEl("pet-wake")?.checked) {
      for (const item of pets) {
        const pettedAt = Number(item.pet.pettedAt || 0);
        if (now - pettedAt < PET_NAP_MS) continue;
        if (item.isNft && (!item.pet.traits || petNftTypeFedToday(game.pets?.nfts, item.pet.traits.type, item.pet.id, now))) continue;
        petTask = {
          id: item.id, isNft: item.isNft, action: "pet",
          beforePettedAt: pettedAt, beforeXp: Number(item.pet.experience || 0),
          at: now, farmId: c.farmId, url: location.href,
        };
        if (label) label.textContent = `Pet House: đang đánh thức ${item.id}…`;
        service.send({ type: "pet.pet", petId: item.petId });
        return true;
      }
    }

    if (uiEl("pet-feed")?.checked) {
      const missingFoods = [];
      for (const item of pets) {
        if (now - Number(item.pet.pettedAt || 0) >= PET_NAP_MS) continue;
        if (petIsNeglected(item.pet, item.isNft, now)) continue;
        if (item.isNft && (!item.pet.traits || petNftTypeFedToday(game.pets?.nfts, item.pet.traits.type, item.pet.id, now))) continue;
        const wanted = petSortFoods(
          petFilteredRequests(item.pet, item.isNft, now).filter(food => allowed.has(food)),
          feedOrder
        );
        for (const food of wanted) {
          if (Number(game.inventory?.[food] || 0) >= reqAmount) {
            petTask = {
              id: item.id, isNft: item.isNft, action: "feed", food,
              beforeXp: Number(item.pet.experience || 0),
              at: now, farmId: c.farmId, url: location.href,
            };
            if (label) label.textContent = `Pet House: đang cho ${item.id} ăn ${food}…`;
            service.send({ type: "pet.fed", petId: item.petId, food });
            return true;
          }
          if (!missingFoods.includes(food)) missingFoods.push(food);
        }
      }

      if (uiEl("pet-auto-cook")?.checked) {
        const tryPetCook = (food, statusPrefix) => {
          const kind = petFoodBuilding(food);
          if (!kind || (petCookBlocked.get(food) || 0) > now || now < (cookingNextCheck.get(kind) || 0)) return false;
          const building = (game.buildings?.[COOKING_BUILDINGS[kind]] || [])
            .find(b => b.coordinates && (b.readyAt || 0) <= now);
          if (!building) return false;
          if (!cookingHasReady(building, nodes) && cookingQueueFull(game, building, nodes, now, kind)) return false;
          petCookRequest = { kind, food };
          if (tickCooking(game, kind, nodes)) {
            if (label) label.textContent = `${statusPrefix} ${food}; đang nấu tại ${COOKING_BUILDINGS[kind]}.`;
            return true;
          }
          petCookRequest = null;
          return false;
        };
        for (const food of petSortFoods(missingFoods, feedOrder)) {
          if (tryPetCook(food, "Pet House: thiếu")) return true;
        }
        const keepStock = Math.max(0, Math.min(99, Math.floor(Number(uiEl("pet-keep-stock")?.value || 0))));
        if (keepStock > 0 && allowed.size) {
          const queuedCount = food => {
            const kind = petFoodBuilding(food);
            if (!kind) return 0;
            return (game.buildings?.[COOKING_BUILDINGS[kind]] || []).reduce((sum, b) => {
              const jobs = typeof buildingJobs === "function" ? buildingJobs(b) : (Array.isArray(b?.crafting) ? b.crafting : []);
              return sum + jobs.filter(j => j.name === food).length;
            }, 0);
          };
          for (const food of petSortFoods([...allowed], feedOrder)) {
            if (Number(game.inventory?.[food] || 0) + queuedCount(food) >= keepStock) continue;
            if (tryPetCook(food, "Pet House: nấu dự trữ")) return true;
          }
        }
      }
      if (label) {
        label.textContent = !allowed.size
          ? "Pet House: chưa tích chọn món nào được phép cho ăn."
          : missingFoods.length
            ? `Pet House: thiếu ${missingFoods.slice(0, 3).join(", ")}${missingFoods.length > 3 ? "…" : ""}.`
            : "Pet House: chưa có pet cần đánh thức hoặc cho ăn.";
      }
    } else if (label) {
      label.textContent = "Pet House: chưa có pet cần đánh thức.";
    }
    nextPetCheck = now + 5000;
    return false;
  }

  function findSleepingPetCandidate(game, nodes) {
    const now = Date.now();
    const entries = [];

    for (const [id, pet] of Object.entries(game.pets?.common || {})) {
      if (!pet) continue;
      const pettedAt = Number(pet.pettedAt || 0);
      if (now - pettedAt >= PET_NAP_MS) {
        entries.push({ key: `pet:${id}`, id: String(id), pet, isNft: false });
      }
    }

    for (const [id, pet] of Object.entries(game.pets?.nfts || {})) {
      if (!pet) continue;
      const pettedAt = Number(pet.pettedAt || 0);
      if (now - pettedAt >= PET_NAP_MS) {
        entries.push({ key: `pet-nft:${id}`, id: String(id), pet, isNft: true });
      }
    }

    for (const item of entries) {
      const match = nodes.find(f => {
        if (!(f.stateNode instanceof HTMLElement) || typeof f.memoizedProps?.onClick !== "function") return false;
        for (let p = f, depth = 0; p && depth < 12; p = p.return, depth++) {
          const props = p.memoizedProps;
          if (
            props?.name === item.id ||
            props?.pet?.name === item.id ||
            String(props?.id) === item.id
          ) {
            return true;
          }
        }
        return false;
      });
      const el = match?.stateNode;
      if (el && visible(el) && hitPoint(el)) {
        return {
          ...item,
          el,
          action: "đánh thức/vuốt pet lấy EXP",
          beforePettedAt: Number(item.pet.pettedAt || 0),
          beforePetXp: Number(item.pet.experience || 0),
          sentAt: performance.now(),
        };
      }
    }

    return null;
  }

  function tickPetWake(game, nodes, saveState) {
    if ((typeof enabled !== "undefined" && !enabled.pet) || !uiEl("pet-wake")?.checked) {
      petWakePending = null;
      return false;
    }
    if (petWakePending) {
      const current = petWakePending.isNft
        ? game.pets?.nfts?.[petWakePending.id]
        : game.pets?.common?.[petWakePending.id];
      const currentPettedAt = Number(current?.pettedAt || 0);
      const currentPetXp = Number(current?.experience || 0);

      if (current && (currentPettedAt > petWakePending.beforePettedAt || currentPetXp > petWakePending.beforePetXp)) {
        log(`Đã đánh thức ${petWakePending.id} (+EXP pet: ${petWakePending.beforePetXp} → ${currentPetXp}).`, "success");
        petWakePending = null;
        nextPetWakeCheck = Date.now() + 2000;
        if (saveState.unsaved > 0 && !saving) {
          saving = { started: Date.now(), clicked: false };
        }
        return true;
      }

      if (performance.now() - petWakePending.sentAt > 15000) {
        petWakePending = null;
        nextPetWakeCheck = Date.now() + 10000;
        return false;
      }

      status.textContent = `Đang chờ xác nhận đánh thức ${petWakePending.id}...`;
      return true;
    }

    if (Date.now() < nextPetWakeCheck || pending || preparedTarget || itemSelection ||
      power || saving || woodRow || saltTask || axeRestockTask || seedBuyTask ||
      henTask || compostTask || honeyTask || !saveState.playing || saveState.autosaving) {
      return false;
    }

    const candidate = findSleepingPetCandidate(game, nodes);
    if (!candidate) return false;

    if (click(candidate)) {
      petWakePending = candidate;
      return true;
    }
    return false;
  }


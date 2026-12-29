  let henTask = null, nextHenCheck = 0;
  const henBlockedMeals = new Map();
  const henFoods = new Set(["Kernel Blend", "Hay", "NutriBarley", "Mixed Grain"]);
  const henFoodControls = { "Kernel Blend": "hen-food-kernel", Hay: "hen-food-hay",
    NutriBarley: "hen-food-barley", "Mixed Grain": "hen-food-mixed" };
  const henTools = new Set(["Petting Hand", "Brush", "Music Box"]);
  function henAwakeAt(animal, game) {
    let cursor = Number(animal.asleepAt), remaining;
    if (animal.baseDurationMs === undefined) {
      const storedAwake = Number(animal.awakeAt || 0);
      if (!Number.isFinite(cursor) || cursor <= 0 || !Number.isFinite(storedAwake) || storedAwake <= cursor) {
        return storedAwake;
      }
      remaining = storedAwake - cursor;
    } else {
      remaining = Number(animal.baseDurationMs);
    }
    if (!Number.isFinite(cursor) || !Number.isFinite(remaining)) return Infinity;
    const type = animal.type || "Chicken";
    const shrineName = type === "Chicken" ? "Bantam Shrine"
      : (type === "Cow" || type === "Sheep") ? "Collie Shrine" : null;
    if (!shrineName) return cursor + Math.max(0, remaining);
    if (typeof collectBoostWindows === "function" && typeof computeReadyAt === "function") {
      return computeReadyAt(cursor, Math.max(0, remaining), collectBoostWindows(game, { [shrineName]: 1.35 }));
    }
    const surfaces = [game?.collectibles, game?.home?.collectibles,
      game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles].filter(Boolean);
    const placed = surfaces.flatMap(items => items?.[shrineName] || []);
    const goldenPlaced = surfaces.flatMap(items => items?.["Golden Shrine"] || [])
      .filter(item => item?.coordinates !== undefined && Number.isFinite(item?.placedAt))
      .map(item => ({ from: item.placedAt, to: Number.MAX_SAFE_INTEGER }));
    const windows = [
      ...(game?.boostHistory?.[shrineName] || []),
      ...(game?.boostHistory?.["Golden Shrine"] || []),
      ...goldenPlaced,
      ...placed
        .filter(item => (item?.coordinates !== undefined || item?.removedAt !== undefined) && Number.isFinite(item.createdAt))
        .map(item => ({ from: item.createdAt, to: Math.min(item.removedAt ?? Infinity,
          item.createdAt + 7 * 24 * 60 * 60 * 1000 + (item.extendedMs || 0)) })),
    ].filter(window => window.to > cursor && window.to > window.from)
      .sort((a, b) => a.from - b.from);
    const merged = [];
    for (const window of windows) {
      const last = merged[merged.length - 1];
      if (last && window.from <= last.to) last.to = Math.max(last.to, window.to);
      else merged.push({ from: window.from, to: window.to });
    }
    for (const window of merged) {
      const from = Math.max(cursor, window.from);
      if (remaining <= from - cursor) return cursor + remaining;
      remaining -= from - cursor;
      const work = (window.to - from) * 1.35;
      if (remaining <= work) return from + remaining / 1.35;
      remaining -= work;
      cursor = window.to;
    }
    return cursor + Math.max(0, remaining);
  }
  function henCareAt(animal, awakeAt) {
    const asleepAt = Number(animal.asleepAt), lovedAt = Number(animal.lovedAt || 0);
    if (!Number.isFinite(asleepAt) || !Number.isFinite(awakeAt) || awakeAt <= asleepAt) return Infinity;
    const count = lovedAt <= asleepAt ? 0 : Number(animal.lovesThisSleep ?? 1);
    if (count >= 2) return Infinity;
    const third = (awakeAt - asleepAt) / 3;
    const at = Math.max(asleepAt + third, lovedAt + third);
    return at < awakeAt ? at : Infinity;
  }
  const CHICKEN_LEVEL_XP = [0, 60, 120, 240, 360, 480, 660, 840, 1020, 1200, 1440, 1680, 1920, 2160, 2400, 2720];
  function henLevelFromXp(xp) {
    let lvl = 0;
    for (let i = 0; i < CHICKEN_LEVEL_XP.length; i++) {
      if (xp >= CHICKEN_LEVEL_XP[i]) lvl = i;
      else break;
    }
    return lvl;
  }
  function henBountyLevel(animal) {
    const lvl = henLevelFromXp(Number(animal?.experience || 0));
    if (Number.isFinite(animal?.claimedExperience)) {
      const cl = henLevelFromXp(Number(animal.claimedExperience));
      return lvl > cl && lvl < 15 ? cl : lvl;
    }
    if (animal?.state === "ready" && lvl > 0 && lvl < 15) return lvl - 1;
    return lvl;
  }
  function henCapacity(game) {
    const level = Math.max(1, Number(game?.henHouse?.level || 1));
    const base = 10 + (level - 1) * 5;
    const surfaces = [game?.collectibles, game?.home?.collectibles, game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles].filter(Boolean);
    const hasCoop = surfaces.some(s => s?.["Chicken Coop"]?.some(i => i?.coordinates !== undefined));
    return base + (hasCoop ? 5 * level : 0);
  }
  function henBountyMatch(game, now = Date.now()) {
    const wantTicket = Boolean(uiEl("hen-bounty-ticket")?.checked);
    const wantCoins = Boolean(uiEl("hen-bounty-coins")?.checked);
    const rawDiff = Number(uiEl("hen-bounty-max-diff")?.value ?? 2);
    const maxDiff = Number.isFinite(rawDiff) && rawDiff >= 0 ? Math.min(15, Math.floor(rawDiff)) : 2;
    const requests = Array.isArray(game?.bounties?.requests) ? game.bounties.requests : [];
    const completed = new Set((game?.bounties?.completed || []).map(c => c?.id));
    const chickenDeals = requests.filter(r => r && r.name === "Chicken" && !completed.has(r.id)).map(deal => {
      const isCoins = Number(deal.coins || 0) > 0;
      const isTicket = !isCoins && deal.items && Object.keys(deal.items).length > 0;
      return { deal, isCoins, isTicket, level: Number(deal.level || 0) };
    });
    const sickChickens = Object.entries(game?.henHouse?.animals || {})
      .filter(([, a]) => a && a.type === "Chicken" && a.state === "sick")
      .map(([id, a]) => {
        const awakeAt = Number(a.awakeAt || 0) > 0 ? henAwakeAt(a, game) : 0;
        return { id, animal: a, level: henBountyLevel(a), awake: !awakeAt || awakeAt <= now };
      });
    const statusEl = uiEl("hen-bounty-status");
    if (statusEl) {
      const dealTxt = chickenDeals.map(d => `Lv${d.level} (${d.isTicket ? "Vé" : "Coins"})`).join(" · ") || "không có";
      statusEl.textContent = `Bounty gà mở: ${dealTxt} · Gà ốm: ${sickChickens.length}.`;
    }
    if (!wantTicket && !wantCoins) return null;
    const enabledDeals = chickenDeals
      .filter(d => (d.isTicket && wantTicket) || (d.isCoins && wantCoins))
      .sort((a, b) => (a.isTicket === b.isTicket ? a.level - b.level : a.isTicket ? -1 : 1));
    for (const d of enabledDeals) {
      const match = sickChickens
        .filter(c => c.awake && c.level >= d.level && c.level - d.level <= maxDiff)
        .sort((a, b) => a.level - b.level)[0];
      if (match) return { deal: d.deal, animalId: match.id, level: match.level, kind: d.isTicket ? "ticket" : "coins" };
    }
    return null;
  }
  function henCanAutoBuy(game) {
    if (!uiEl("hen-auto-buy")?.checked) return false;
    if (!game?.henHouse?.animals) return false;
    const count = Object.keys(game.henHouse.animals).length;
    return count < henCapacity(game) && Number(game.coins || 0) >= 50;
  }
  function henHasGoldEgg(game) {
    return [game?.collectibles, game?.home?.collectibles,
      game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles]
      .filter(Boolean)
      .some(s => s?.["Gold Egg"]?.some(item => item?.coordinates !== undefined));
  }
  function henCureCost(game) {
    const equipped = [
      ...Object.values(game?.bumpkin?.equipped || {}),
      ...Object.values(game?.farmHands?.bumpkins || {}).flatMap(h => Object.values(h?.equipped || {})),
    ];
    if (equipped.includes("Oracle Syringe")) return 0;
    if (equipped.includes("Medic Apron")) return 0.5;
    return 1;
  }
  function henFavFood(xp) {
    const lv = henLevelFromXp(Number(xp || 0));
    return lv < 3 ? "Kernel Blend" : lv < 6 ? "Hay" : lv < 10 ? "NutriBarley" : "Mixed Grain";
  }
  function henFormatCountdown(ms) {
    const mins = Math.max(1, Math.ceil(Math.max(0, Number(ms) || 0) / 60000));
    const hrs = Math.floor(mins / 60), rem = mins % 60;
    return hrs > 0 ? (rem > 0 ? `${hrs}g ${rem}p` : `${hrs}g`) : `${mins}p`;
  }
  function henScheduleFeedableIds(game) {
    if (typeof henFeedableIds === "function") return henFeedableIds(game);
    const entries = Object.entries(game?.henHouse?.animals || {});
    const capacity = henCapacity(game);
    if (entries.length <= capacity) return new Set(entries.map(([id]) => id));
    const locked = new Set(entries
      .map(([id, a], idx) => ({ id, createdAt: Number(a?.createdAt ?? 0), idx }))
      .sort((a, b) => a.createdAt - b.createdAt || a.idx - b.idx)
      .slice(0, entries.length - capacity)
      .map(x => x.id));
    return new Set(entries.map(([id]) => id).filter(id => !locked.has(id)));
  }
  function henSchedule(game, now = Date.now()) {
    if (typeof isBuildingTornadoDisabled === "function" &&
      isBuildingTornadoDisabled(game, "Hen House", undefined, now)) {
      const label = uiEl("hen-timing-status");
      if (label) label.textContent = "Hen House đang bị khóa bởi bão Tornado.";
      return { ready: false, next: Infinity, nextKind: "" };
    }
    let ready = false, next = Infinity, nextKind = "";
    const considerNext = (at, kind) => {
      if (Number.isFinite(at) && at < next) { next = at; nextKind = kind; }
    };
    const bounty = henBountyMatch(game, now);
    if (bounty || henCanAutoBuy(game)) ready = true;
    const wantTicket = Boolean(uiEl("hen-bounty-ticket")?.checked);
    const wantCoins = Boolean(uiEl("hen-bounty-coins")?.checked);
    const rawDiff = Number(uiEl("hen-bounty-max-diff")?.value ?? 2);
    const maxDiff = Number.isFinite(rawDiff) && rawDiff >= 0 ? Math.min(15, Math.floor(rawDiff)) : 2;
    const completedBounties = new Set((game?.bounties?.completed || []).map(c => c?.id));
    const enabledBountyDeals = (wantTicket || wantCoins)
      ? (Array.isArray(game?.bounties?.requests) ? game.bounties.requests : [])
          .filter(r => r && r.name === "Chicken" && !completedBounties.has(r.id))
          .filter(deal => {
            const isCoins = Number(deal.coins || 0) > 0;
            const isTicket = !isCoins && deal.items && Object.keys(deal.items).length > 0;
            return (isTicket && wantTicket) || (isCoins && wantCoins);
          })
          .map(deal => Number(deal.level || 0))
      : [];
    const hasGoldEgg = henHasGoldEgg(game);
    const cureCost = henCureCost(game);
    const feedableIds = henScheduleFeedableIds(game);
    const foodCtrlMap = { "Kernel Blend": "hen-food-kernel", Hay: "hen-food-hay",
      NutriBarley: "hen-food-barley", "Mixed Grain": "hen-food-mixed" };
    for (const [id, animal] of Object.entries(game.henHouse?.animals || {})) {
      if (animal.state === "sick") {
        if (bounty?.animalId === id) { ready = true; continue; }
        if (uiEl("hen-cure")?.checked && Number(game.inventory?.["Barn Delight"] || 0) >= cureCost) {
          ready = true; continue;
        }
        if (enabledBountyDeals.length && animal.type === "Chicken") {
          const lvl = henBountyLevel(animal);
          if (enabledBountyDeals.some(dl => lvl >= dl && lvl - dl <= maxDiff)) {
            const sickAwake = Number(animal.awakeAt || 0) > 0 ? henAwakeAt(animal, game) : 0;
            if (sickAwake > now) considerNext(sickAwake + 1000, "Thức");
          }
        }
        continue;
      }
      const awakeAt = henAwakeAt(animal, game);
      if (!hasGoldEgg && uiEl("hen-care")?.checked && henTools.has(animal.item) && Number(game.inventory?.[animal.item] || 0) >= 1) {
        const careAt = henCareAt(animal, awakeAt) + 1000;
        if (now < awakeAt) {
          if (careAt <= now) ready = true;
          else if (careAt < awakeAt) considerNext(careAt, "Chăm");
        }
      }
      const canCollect = animal.state === "ready" && Boolean(uiEl("hen-collect")?.checked) && !animal.reward?.items?.length;
      let canFeed = false;
      if (animal.state !== "ready" && Boolean(uiEl("hen-feed")?.checked) && feedableIds.has(id)) {
        const fav = henFavFood(animal.experience);
        const foodEl = hasGoldEgg ? null : uiEl(foodCtrlMap[fav]);
        const foodAllowed = hasGoldEgg || !foodEl || Boolean(foodEl.checked);
        if (foodAllowed && (!henBlockedMeals.has(id) || henBlockedMeals.get(id).animal !== fingerprint(animal) ||
          requirementsAvailable(henBlockedMeals.get(id), game) ||
          Number(game.inventory?.[henBlockedMeals.get(id).item] || 0) >= henBlockedMeals.get(id).needed)) {
          canFeed = true;
        }
      }
      if (canCollect || canFeed) {
        if (awakeAt <= now) ready = true;
        else considerNext(awakeAt + 1000, "Thức");
      }
    }
    const label = uiEl("hen-timing-status");
    if (label) {
      label.textContent = ready ? "Đã đến mốc chăm/cho ăn/thu sản phẩm; chờ tới lượt Hen House." :
        Number.isFinite(next) ? `Mốc tiếp theo: ${nextKind} lúc ${new Date(next).toLocaleTimeString("vi-VN")} (còn ${henFormatCountdown(next - now)}).` :
        "Chưa có việc phù hợp; kiểm tra tùy chọn và Animal Tools trong kho.";
    }
    return { ready, next, nextKind };
  }
  function henFeedShortfall(needed, owned) {
    return Math.max(0, Math.ceil(Number(needed) - Number(owned || 0)));
  }
  function henSkillLevel(skills, name) {
    const raw = skills?.[name];
    if (raw === true) return 1;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.min(3, Math.floor(n)) : 0;
  }
  function henCollectibleSurfaces(game) {
    return [game?.collectibles, game?.home?.collectibles,
      game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles].filter(Boolean);
  }
  function henHasPlacedCollectible(game, name, now = Date.now()) {
    if (typeof hasBuiltCollectible === "function") return hasBuiltCollectible(game, name, now);
    return henCollectibleSurfaces(game).some(s =>
      Array.isArray(s?.[name]) && s[name].some(i =>
        Boolean(i && i.coordinates !== undefined && i.coordinates !== null &&
          Number(i.readyAt ?? 0) <= now && !i.used)
      )
    );
  }
  function henHasActiveBantamShrine(game, now = Date.now()) {
    const ttl = 7 * 24 * 60 * 60 * 1000;
    const surfaces = henCollectibleSurfaces(game);
    const hasBantam = surfaces.some(s => s?.["Bantam Shrine"]?.some(item =>
      item && item.coordinates !== undefined && !item.removedAt && Number.isFinite(item.createdAt) &&
      item.createdAt + ttl + Number(item.extendedMs || 0) > now));
    if (hasBantam) return true;
    return surfaces.some(s => s?.["Golden Shrine"]?.some(item =>
      item && item.coordinates !== undefined && Number.isFinite(item.placedAt) && item.placedAt <= now));
  }
  function henFeedUnitCost(game, animal, now = Date.now()) {
    let qty = 1;
    if (henHasPlacedCollectible(game, "Fat Chicken")) qty *= 0.9;
    if (henHasPlacedCollectible(game, "Cluckulator")) qty *= 0.75;
    const skills = game?.bumpkin?.skills;
    const effLvl = henSkillLevel(skills, "Efficient Feeding");
    if (effLvl) qty *= [0.95, 0.94, 0.925][effLvl - 1];
    const cluckyLvl = henSkillLevel(skills, "Clucky Grazing");
    if (cluckyLvl) qty *= [0.75, 0.65, 0.5][cluckyLvl - 1];
    for (const debuffSkill of ["Sheepwise Diet", "Cow-Smart Nutrition", "Swill Savvy"]) {
      const lvl = henSkillLevel(skills, debuffSkill);
      if (lvl) qty *= [1.5, 1.55, 1.65][lvl - 1];
    }
    const chonkyLvl = henSkillLevel(skills, "Chonky Feed");
    if (chonkyLvl) qty *= [1.5, 1.75, 2][chonkyLvl - 1];
    if (henHasActiveBantamShrine(game, now)) qty *= 0.95;
    if (animal?.feedBuff?.name === "Honey Treat") qty *= 0.75;
    return qty;
  }
  function henXpUntilReady(xp) {
    const levels = typeof CHICKEN_LEVEL_XP !== "undefined"
      ? CHICKEN_LEVEL_XP
      : [0, 60, 120, 240, 360, 480, 660, 840, 1020, 1200, 1440, 1680, 1920, 2160, 2400, 2720];
    const cur = Math.max(0, Number(xp || 0));
    const maxXp = levels[levels.length - 1];
    if (cur < maxXp) {
      let lvl = 0;
      for (let i = 0; i < levels.length; i++) {
        if (cur >= levels[i]) lvl = i;
        else break;
      }
      return levels[lvl + 1] - cur;
    }
    const cycleXp = maxXp - levels[levels.length - 2];
    return cycleXp - ((cur - maxXp) % cycleXp);
  }
  function henFeedBatchSize(game, animal) {
    const levels = typeof CHICKEN_LEVEL_XP !== "undefined"
      ? CHICKEN_LEVEL_XP
      : [0, 60, 120, 240, 360, 480, 660, 840, 1020, 1200, 1440, 1680, 1920, 2160, 2400, 2720];
    const cur = Math.max(0, Number(animal?.experience || 0));
    let lvl = 0;
    for (let i = 0; i < levels.length; i++) {
      if (cur >= levels[i]) lvl = i;
      else break;
    }
    let foodXp = lvl >= 10 ? 80 : 60;
    const chonkyLvl = henSkillLevel(game?.bumpkin?.skills, "Chonky Feed");
    if (chonkyLvl) foodXp *= [2, 2.5, 3][chonkyLvl - 1];
    const equipped = [
      ...Object.values(game?.bumpkin?.equipped || {}),
      ...Object.values(game?.farmHands?.bumpkins || {}).flatMap(h => Object.values(h?.equipped || {})),
    ];
    if (equipped.includes("Pig Onesie")) foodXp *= 1.05;
    if (Number(animal?.mud?.harvestsRemaining || 0) > 0) foodXp *= 1.25;
    return Math.max(1, Math.ceil((henXpUntilReady(cur) - 1e-9) / foodXp));
  }
  function henFeedBatchCost(game, animal, now = Date.now()) {
    return henFeedUnitCost(game, animal, now) * henFeedBatchSize(game, animal);
  }
  function henFeedableIds(game) {
    const animals = game?.henHouse?.animals || {};
    const entries = Object.entries(animals);
    const level = Math.max(1, Number(game?.henHouse?.level || 1));
    const cap = typeof henCapacity === "function"
      ? henCapacity(game)
      : 10 + (level - 1) * 5 + (henHasPlacedCollectible(game, "Chicken Coop") ? 5 * level : 0);
    if (entries.length <= cap) return new Set(entries.map(([id]) => id));
    const lockedCount = entries.length - cap;
    const oldestFirst = entries
      .map(([id, animal], index) => ({ id, createdAt: Number(animal?.createdAt || 0), index }))
      .sort((a, b) => (a.createdAt !== b.createdAt ? a.createdAt - b.createdAt : a.index - b.index));
    const locked = new Set(oldestFirst.slice(0, lockedCount).map(e => e.id));
    return new Set(entries.map(([id]) => id).filter(id => !locked.has(id)));
  }
  function henDialogFibers(dialog, nodes) {
    const out = Array.isArray(nodes) ? [...nodes] : [];
    if (!dialog || typeof dialog !== "object") return out;
    const seen = new Set(out);
    const kids = dialog.children && typeof dialog.children[Symbol.iterator] === "function" ? [...dialog.children] : [];
    for (const el of [dialog, ...kids]) {
      if (!el || typeof el !== "object") continue;
      const fk = Object.keys(el).find(k => k.startsWith("__reactFiber$") || k.startsWith("__reactContainer$"));
      if (!fk || !el[fk]) continue;
      const stack = [el[fk]];
      let walked = 0;
      while (stack.length && walked++ < 4000) {
        const f = stack.pop();
        if (!f || seen.has(f)) continue;
        seen.add(f);
        out.push(f);
        if (f.sibling) stack.push(f.sibling);
        if (f.child) stack.push(f.child);
      }
    }
    return out;
  }
  function henCloseMixerDialog(dialog, nodes) {
    let closed = false;
    if (dialog) {
      const closeBtn = (typeof workbenchCloseButton === "function" && workbenchCloseButton(dialog)) ||
        (typeof powerCloseButton === "function" && powerCloseButton(dialog));
      if (closeBtn && compostClick(closeBtn)) closed = true;
    }
    if (typeof gameBridge === "function") {
      const modal = gameBridge(nodes)?.animalHouseModal;
      if (typeof modal?.set === "function") {
        modal.set(null);
        closed = true;
      }
    }
    return closed;
  }
  const HEN_BULK_MAX_BATCHES = 10;
  function henBulkItemAllowed(item) {
    if (!item || typeof uiEl !== "function") return false;
    if (henFoodControls[item]) return Boolean(uiEl(henFoodControls[item])?.checked);
    if (item === "Barn Delight") return Boolean(uiEl("hen-cure")?.checked);
    return false;
  }
  function henBulkMixerRows(dialog) {
    if (!dialog || typeof dialog.querySelectorAll !== "function") return [];
    return [...dialog.querySelectorAll('[role="checkbox"][aria-label]')].map(el => {
      const item = (el.getAttribute?.("aria-label") || "").trim();
      return {
        item,
        el,
        checked: el.getAttribute?.("aria-checked") === "true",
        disabled: el.getAttribute?.("aria-disabled") === "true",
        allowed: henBulkItemAllowed(item),
      };
    }).filter(row => row.item);
  }
  function henIsBulkMixerDone(dialog) {
    const text = dialog?.textContent || "";
    return /all\s+requests\s+covered|free\s+feeding\s+active|no\s+requests\s+right\s+now/i.test(text);
  }
  function henBulkMixDisabled(dialog) {
    if (!dialog || typeof dialog.querySelectorAll !== "function") return false;
    if (typeof powerButton === "function" && powerButton(dialog, "Bulk Mix")) return false;
    const norm = v => (v || "").normalize("NFKC").replace(/[\s\u200B-\u200D\uFEFF]+/g, "").toLowerCase();
    return [...dialog.querySelectorAll('button,[role="button"]')].some(el =>
      norm(el.textContent) === "bulkmix" &&
      (el.disabled || el.getAttribute?.("aria-disabled") === "true" ||
        (typeof el.closest === "function" && Boolean(el.closest('[disabled],[aria-disabled="true"],[inert]'))))
    );
  }
  function henIsBulkMixerActive(dialog) {
    if (!dialog) return false;
    if (henBulkMixerRows(dialog).length > 0) return true;
    if (henIsBulkMixerDone(dialog)) return true;
    if (typeof powerButton === "function" && powerButton(dialog, "Bulk Mix")) return true;
    if (henBulkMixDisabled(dialog)) return true;
    return /select\s+foods\s+to\s+mix/i.test(dialog.textContent || "");
  }
  function tickHenMix(task, game, nodes, snapshot) {
    const mix = task.mix;
    const dialog = snapshot.dialogs.find(el => el === mix.dialog) || snapshot.dialogs[0];
    if (mix.stage !== "close" && Date.now() - mix.at > 20000) {
      if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
        log(`Hen House: quá thời gian làm ${mix.item}; đóng máy trộn và bỏ qua gà này.`, "warn");
        if (mix.id != null) task.skipped?.add?.(mix.id);
        mix.dialog = dialog || mix.dialog || null;
        mix.stage = "close";
        mix.at = Date.now();
        mix.closeSent = false;
        mix.timedOut = true;
        if (henCloseMixerDialog(dialog, nodes)) mix.closeSent = true;
        return;
      }
      stop(`Hen House: chưa xác nhận làm ${mix.item}; kiểm tra máy trộn thức ăn.`);
      return;
    }
    if (mix.stage === "open") {
      if (dialog) return;
      const icons = [...document.querySelectorAll("img")].filter(el =>
        /(?:feeder[_-]?machine|grinder)/i.test(el.getAttribute("src") || ""));
      const opener = icons.map(clickableElement).find(el => el && hitPoint(el));
      if (opener && compostClick(opener)) {
        mix.stage = "bulk-tab"; mix.at = Date.now(); mix.bulkTabClicked = false; mix.bulkBatches = 0;
      } else {
        const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
        if (bridge?.animalHouseModal?.set) {
          bridge.animalHouseModal.set("feeder");
          mix.stage = "bulk-tab"; mix.at = Date.now(); mix.bulkTabClicked = false; mix.bulkBatches = 0;
        }
      }
      return;
    }
    if (mix.stage === "close") {
      if (!dialog) { task.mix = null; task.at = Date.now(); return; }
      if (mix.timedOut && Date.now() - mix.at > 5000) {
        henCloseMixerDialog(dialog, nodes);
        task.mix = null;
        task.at = Date.now();
        return;
      }
      if (mix.dialog && dialog !== mix.dialog) return;
      if (!mix.closeSent && henCloseMixerDialog(dialog, nodes)) mix.closeSent = true;
      return;
    }
    if (!dialog) return;
    if (mix.stage === "bulk-tab") {
      mix.dialog = dialog;
      if (henIsBulkMixerActive(dialog)) {
        mix.stage = "bulk-prepare"; mix.at = Date.now();
        return;
      }
      if (!mix.bulkTabClicked) {
        const tab = typeof powerButton === "function" ? powerButton(dialog, "Bulk Mixer") : null;
        if (tab && compostClick(tab)) {
          mix.bulkTabClicked = true; mix.at = Date.now();
          return;
        }
        mix.stage = "select"; mix.at = Date.now();
        return;
      }
      if (Date.now() - mix.at > 2000) {
        mix.stage = "select"; mix.at = Date.now();
      }
      return;
    }
    if (mix.stage === "food-tab") {
      mix.dialog = dialog;
      if (!henIsBulkMixerActive(dialog)) {
        mix.stage = "select"; mix.at = Date.now();
        return;
      }
      if (!mix.foodTabClicked) {
        const tab = typeof powerButton === "function" ? powerButton(dialog, "Food") : null;
        if (tab && compostClick(tab)) {
          mix.foodTabClicked = true; mix.at = Date.now();
          return;
        }
        mix.stage = "select"; mix.at = Date.now();
        return;
      }
      if (Date.now() - mix.at > 2000) {
        mix.stage = "select"; mix.at = Date.now();
      }
      return;
    }
    if (mix.stage === "bulk-verify") {
      if (dialog !== mix.dialog) return;
      const gained = [];
      for (const [name, before] of Object.entries(mix.bulkBefore || {})) {
        const after = Number(game.inventory?.[name] || 0);
        if (after > before) gained.push(`${name} +${Number((after - before).toFixed(2))}`);
      }
      if (gained.length) {
        delete mix.captchaInterrupted;
        mix.bulkBefore = null;
        mix.bulkBatches = (mix.bulkBatches || 0) + 1;
        mix.stage = mix.bulkBatches >= HEN_BULK_MAX_BATCHES ? "close" : "bulk-prepare";
        mix.at = Date.now();
        log(`Hen House (Bulk Mixer): đã trộn ${gained.join(", ")}.`, "success");
      } else if (mix.captchaInterrupted && Date.now() - mix.at > 4000) {
        delete mix.captchaInterrupted;
        mix.bulkBefore = null;
        mix.stage = "bulk-prepare";
        mix.at = Date.now();
        log("Hen House (Bulk Mixer): tiếp tục kiểm tra sau khi giải CAPTCHA.");
      }
      return;
    }
    if (mix.stage === "bulk-prepare") {
      if (dialog !== mix.dialog) return;
      if (Date.now() - mix.at < henInterval()) return;
      if (!uiEl("auto-hen")?.checked || !uiEl("hen-feed")?.checked || !henBulkItemAllowed(mix.item)) {
        mix.stage = "close"; mix.at = Date.now(); return;
      }
      if (henIsBulkMixerDone(dialog)) {
        if (/all\s+requests\s+covered|free\s+feeding\s+active/i.test(dialog.textContent || "") && mix.item) {
          if (!task.bulkCovered) task.bulkCovered = new Set();
          task.bulkCovered.add(mix.item);
        }
        mix.stage = "close"; mix.at = Date.now(); return;
      }
      const rows = henBulkMixerRows(dialog);
      const disallowed = rows.find(r => !r.allowed && r.checked && !r.disabled);
      if (disallowed) {
        if (compostClick(disallowed.el)) mix.at = Date.now();
        return;
      }
      const checkedAllowed = rows.filter(r => r.allowed && r.checked && !r.disabled);
      const bulkBtn = typeof powerButton === "function" ? powerButton(dialog, "Bulk Mix") : null;
      if (checkedAllowed.length > 0 && bulkBtn) {
        mix.bulkBefore = Object.fromEntries(checkedAllowed.map(r => [r.item, Number(game.inventory?.[r.item] || 0)]));
        if (compostClick(bulkBtn)) {
          mix.stage = "bulk-verify"; mix.at = Date.now();
        }
        return;
      }
      if (checkedAllowed.length >= 2 && henBulkMixDisabled(dialog)) {
        const drop = [...checkedAllowed].reverse().find(r => r.item !== mix.item);
        if (drop && compostClick(drop.el)) {
          mix.at = Date.now();
          return;
        }
      }
      const ownedMain = Number(game.inventory?.[mix.item] || 0);
      const mainStillShort = henFeedShortfall(mix.needed, ownedMain) > 0;
      const targetRow = rows.find(r => r.item === mix.item);
      if (mainStillShort && (!targetRow || targetRow.disabled || !checkedAllowed.length)) {
        log(`Hen House (Bulk Mixer): chưa đủ nguyên liệu trộn cả đàn cho ${mix.item}; chuyển sang thẻ Food để trộn lẻ.`);
        mix.stage = "food-tab"; mix.foodTabClicked = false; mix.at = Date.now();
        return;
      }
      mix.stage = "close"; mix.at = Date.now();
      return;
    }
    if (mix.stage === "select") {
      const allNodes = henDialogFibers(dialog, nodes);
      const box = allNodes.find(node => {
        if (!(node.stateNode instanceof HTMLElement) || !dialog.contains(node.stateNode) ||
          typeof node.memoizedProps?.onClick !== "function") return false;
        for (let p = node; p; p = p.return)
          if ((p.key === mix.item || p.key?.endsWith(`$${mix.item}`)) && typeof p.memoizedProps?.isSelected === "boolean") return true;
        return false;
      })?.stateNode;
      if (box) {
        if (!hitPoint(box)) box.scrollIntoView({ block: "nearest", inline: "nearest" });
        if (compostClick(box)) { mix.dialog = dialog; mix.stage = "mix"; mix.at = Date.now(); }
        return;
      }
      const hasItemHeading = (dialog.textContent || "").toLowerCase().includes(mix.item.toLowerCase());
      if (hasItemHeading && powerButton(dialog, "Mix 1")) {
        mix.dialog = dialog;
        mix.stage = "mix";
        mix.at = Date.now();
      }
      return;
    }
    if (dialog !== mix.dialog) return;
    const owned = Number(game.inventory[mix.item] || 0);
    if (mix.stage === "verify") {
      if (owned >= mix.before + mix.amount) {
        delete mix.captchaInterrupted;
        mix.stage = "mix"; mix.at = Date.now();
        log(`Đã làm ${mix.amount} ${mix.item}; kiểm tra phần còn thiếu.`, "success");
      } else if (mix.captchaInterrupted && Date.now() - mix.at > 4000) {
        delete mix.captchaInterrupted;
        mix.stage = "mix"; mix.at = Date.now();
        log(`Hen House: tiếp tục lại làm ${mix.item} sau khi giải CAPTCHA.`);
      }
      return;
    }
    if (Date.now() - mix.at < henInterval()) return;
    const missing = henFeedShortfall(mix.needed, owned);
    if (!missing || !uiEl("auto-hen").checked || !uiEl("hen-feed").checked ||
      !uiEl(`${henFoodControls[mix.item]}`).checked) {
      mix.stage = "close"; mix.at = Date.now(); return;
    }
    const allNodes = henDialogFibers(dialog, nodes);
    const recipe = allNodes.find(node => node.memoizedProps?.details?.item === mix.item &&
      node.memoizedProps?.requirements?.resources)?.memoizedProps.requirements;
    if (!recipe) return;
    if (Object.entries(recipe.resources).some(([item, count]) => Number(game.inventory[item] || 0) < Number(count) * missing) ||
      Number(game.coins || 0) < Number(recipe.coins || 0) * missing) {
      task.skipped.add(mix.id); mix.stage = "close"; mix.at = Date.now();
      henBlockedMeals.set(mix.id, { item: mix.item, needed: mix.needed,
        animal: fingerprint(game.henHouse?.animals?.[mix.id]),
        resources: Object.fromEntries(Object.entries(recipe.resources).map(([name, count]) => [name, Number(count) * missing])),
        coins: Number(recipe.coins || 0) * missing });
      log(`Không đủ nguyên liệu làm ${missing} ${mix.item}; bỏ qua gà ${mix.id} trong lượt này.`);
      return;
    }
    const amount = missing >= 10 && powerButton(dialog, "Mix 10") ? 10 : 1;
    const button = powerButton(dialog, `Mix ${amount}`);
    if (button && compostClick(button)) {
      mix.before = owned; mix.amount = amount; mix.stage = "verify"; mix.at = Date.now();
    }
  }
  function tickHen(startGame = null, sharedNodes = null) {
    if (!henTask) {
      if (!uiEl("auto-hen").checked || !startGame ||
        activeKind || pending || preparedTarget || power || saving || compostTask || honeyTask || itemSelection) return false;
      const now = Date.now();
      if (now < (tickHen._cooldownUntil || 0)) return false;
      if (typeof isBuildingTornadoDisabled === "function" &&
        isBuildingTornadoDisabled(startGame, "Hen House", undefined, now)) {
        const label = uiEl("hen-timing-status");
        if (label) label.textContent = "Hen House đang bị khóa bởi bão Tornado.";
        nextHenCheck = now + 15000;
        return false;
      }
      const bounty = henBountyMatch(startGame, now);
      if (bounty) {
        const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
        const service = context?.gameService;
        const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
        const dispatch = bridge?.dispatch ? (evt => bridge.dispatch(evt)) : (service ? evt => service.send(evt) : null);
        if (dispatch) {
          henTask = { stage: "bounty", mode: "sell", requestId: bounty.deal.id, animalId: bounty.animalId, level: bounty.level, kind: bounty.kind, at: now, home: location.href };
          dispatch({ type: "animal.sold", requestId: bounty.deal.id, animalId: bounty.animalId });
          if (typeof _snapTick === "number") _snapTick = -1;
          status.textContent = `Hen House: đang đổi gà ốm Lv${bounty.level} lấy Bounty ${bounty.kind === "ticket" ? "Vé" : "Coins"}...`;
          return true;
        }
      }
      if (henCanAutoBuy(startGame)) {
        const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
        const service = context?.gameService;
        const bridge = typeof gameBridge === "function" ? gameBridge(nodes) : null;
        const dispatch = bridge?.dispatch ? (evt => bridge.dispatch(evt)) : (service ? evt => service.send(evt) : null);
        if (dispatch) {
          const newId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID() : `ch-${now}-${Math.random().toString(36).slice(2, 8)}`;
          const beforeCount = Object.keys(startGame.henHouse?.animals || {}).length;
          henTask = { stage: "bounty", mode: "buy", id: newId, beforeCount, at: now, home: location.href };
          dispatch({ type: "animal.bought", id: newId, animal: "Chicken" });
          if (typeof _snapTick === "number") _snapTick = -1;
          status.textContent = "Hen House: đang mua gà mới lấp chỗ trống...";
          return true;
        }
      }
      const schedule = henSchedule(startGame, now);
      if (!schedule.ready) {
        nextHenCheck = schedule.next;
        return false;
      }
      henTask = { stage: "enter", at: now, home: location.href, pending: null, skipped: new Set(), bulkCovered: new Set(), mixFallbackIds: new Set() };
    }
    const task = henTask;
    const snapshot = errorDialogSnapshot();
    if (snapshot.blocked) {
      const now = Date.now();
      task.at = now;
      task.captchaInterrupted = true;
      if (task.pending) task.pending.at = now;
      if (task.selecting) task.selecting.at = now;
      if (task.mix) { task.mix.at = now; task.mix.captchaInterrupted = true; }
      status.textContent = "Hen House: đang chờ xử lý CAPTCHA.";
      return true;
    }
    if (task.stage === "bounty") {
      const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
      const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
      const game = state?.context?.state;
      if (!game || !state.matches?.("playing")) return true;
      if (Date.now() - task.at > 15000) {
        henTask = null;
        if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
          log(`Hen House: quá thời gian xác nhận ${task.mode === "sell" ? "đổi Bounty gà ốm" : "mua gà mới"}; tự phục hồi sau 60s.`, "warn");
          tickHen._cooldownUntil = Date.now() + 60000;
          nextHenCheck = tickHen._cooldownUntil;
          return false;
        }
        stop(`Hen House: chưa xác nhận ${task.mode === "sell" ? "đổi Bounty gà ốm" : "mua gà mới"}; đã dừng để tránh gửi lặp.`);
        return true;
      }
      const confirmed = task.mode === "sell"
        ? (!game.henHouse?.animals?.[task.animalId] || Boolean(game.bounties?.completed?.some(c => c?.id === task.requestId)))
        : (Boolean(game.henHouse?.animals?.[task.id]) || Object.keys(game.henHouse?.animals || {}).length > task.beforeCount);
      if (!confirmed) return true;
      log(task.mode === "sell"
        ? `Hen House: đã đổi gà ốm Lv${task.level} lấy Bounty ${task.kind === "ticket" ? "Vé sự kiện" : "Coins"}.`
        : "Hen House: đã mua gà mới lấp chỗ trống.", "success");
      henTask = null;
      if (state.context?.actions?.length && !saving) saving = { started: Date.now(), clicked: false };
      tickHen._cooldownUntil = 0;
      nextHenCheck = 0;
      return true;
    }
    if (snapshot.dialogs.length && (!task.mix || snapshot.dialogs.length > 1)) {
      const now = Date.now();
      task.at = now;
      if (task.pending) task.pending.at = now;
      if (task.selecting) task.selecting.at = now;
      if (task.mix) task.mix.at = now;
      if (!task.dialogStuckAt) task.dialogStuckAt = now;
      if (!task.mix && typeof uiEl === "function" && uiEl("auto-recover")?.checked && now - task.dialogStuckAt > 10000) {
        const nodes = sharedNodes || fibers(reactRoot());
        const d = snapshot.dialogs[snapshot.dialogs.length - 1];
        henCloseMixerDialog(d, nodes);
        task.dialogStuckAt = now;
        log("Hen House: hộp thoại tồn đọng quá 10 giây; đã tự gửi lệnh đóng để tiếp tục.", "warn");
      } else {
        status.textContent = "Hen House: đang chờ hộp thoại đóng; xử lý thủ công nếu cần.";
      }
      return true;
    }
    task.dialogStuckAt = 0;
    const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
    const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
    const game = state?.context?.state;
    if (!game || !state.matches?.("playing")) return true;
    if (task.mix) { tickHenMix(task, game, nodes, snapshot); return true; }
    const inside = /\/hen-house(?:[/?]|$)/.test(location.hash || location.pathname) ||
      (typeof phaserScene === "function" && phaserScene(nodes)?.location === "henHouse");
    const animals = game.henHouse?.animals || {};
    if (task.stage === "enter") {
      if (inside) { task.stage = "work"; initialURL = location.href; }
      else if (task.opened) {
        if (Date.now() - task.at > 15000) { henTask = null; tickHen._cooldownUntil = Date.now() + 60000; log("Chưa vào được Hen House; sẽ thử lại sau."); }
        return true;
      } else {
        let host = nodes.find(node => {
          if (!(node.stateNode instanceof HTMLElement) || typeof node.memoizedProps?.onClick !== "function") return false;
          for (let parent = node.return, depth = 0; parent && depth < 6; parent = parent.return, depth++)
            if (parent.memoizedProps?.name === "Hen House" && typeof parent.memoizedProps?.onClick === "function") return true;
          return false;
        })?.stateNode;
        if (!host) {
          const img = [...document.querySelectorAll('img[alt="Hen House"]')].find(visible);
          host = img && clickableElement(img);
        }
        if (host) {
          if (!hitPoint(host)) host.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
          if (!compostClick(host)) {
            if (!visible(host)) { henTask = null; return false; }
            host.click();
          }
          task.opened = true; task.at = Date.now();
          return true;
        }
        const bridge = gameBridge(nodes);
        if (bridge?.navigateTo) {
          bridge.navigateTo("/hen-house");
          task.opened = true; task.at = Date.now();
          return true;
        }
        henTask = null; return false;
      }
    }
    if (task.stage === "exit") {
      if (!inside) {
        initialURL = location.href;
        const hadSkipped = Boolean(task.skipped?.size);
        henTask = null;
        lastMapBoard = null;
        tickHen._cooldownUntil = hadSkipped ? Date.now() + 60000 : 0;
        nextHenCheck = hadSkipped ? tickHen._cooldownUntil : 0;
        return true;
      }
      if (!task.exitSent) {
        const bridge = gameBridge(nodes);
        const exit = powerButton(document.body, "Exit");
        if (exit && compostClick(exit)) task.exitSent = true;
        else if (bridge?.navigateTo) { bridge.navigateTo("/"); task.exitSent = true; }
      }
      status.textContent = "Hen House: chờ trở về nông trại.";
      return true;
    }
    if (!inside) { stop("Đã rời Hen House ngoài lượt tự động; hãy bấm Bật lại."); return true; }
    if (task.pending) {
      const current = animals[task.pending.id];
      if (current && fingerprint(current) !== task.pending.before) {
        delete task.captchaInterrupted;
        task.bulkCovered?.clear?.();
        task.lastMode = task.pending.mode;
        task.pending = null; task.at = Date.now();
        log("Hen House: đã xác nhận thao tác.", "success");
      } else if (task.captchaInterrupted && Date.now() - task.pending.at > 4000) {
        delete task.captchaInterrupted;
        task.pending = null; task.at = Date.now();
        log("Hen House: tiếp tục lại thao tác sau khi giải CAPTCHA.");
      } else if (Date.now() - task.pending.at > 20000) {
        if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
          log("Hen House: quá thời gian xác nhận thao tác; bỏ qua con gà này để tiếp tục.", "warn");
          if (task.pending.id != null) task.skipped.add(task.pending.id);
          task.pending = null;
          task.at = Date.now();
        } else {
          stop("Hen House: chưa xác nhận thao tác; kiểm tra game rồi bấm Bật.");
        }
      }
      return true;
    }
    if (Date.now() - task.at < henInterval()) return true;
    if (uiEl("auto-hen").checked) {
      const domHasGoldEgg = typeof henHasGoldEgg === "function" ? henHasGoldEgg(game) :
        [game.collectibles, game.home?.collectibles, game.interior?.ground?.collectibles, game.interior?.level_one?.collectibles]
          .filter(Boolean).some(s => s?.["Gold Egg"]?.some(item => item?.coordinates !== undefined));
      const domCureCost = typeof henCureCost === "function" ? henCureCost(game) : 1;
      for (const [id, animal] of Object.entries(animals)) {
      if (task.skipped.has(id)) continue;
      const sickCure = animal.state === "sick";
      if (sickCure && (!uiEl("hen-cure")?.checked || Number(game.inventory["Barn Delight"] || 0) < domCureCost)) continue;
      const cell = document.getElementById(`chicken-${id}`);
      const chickenComponent = nodes.find(node => String(node.memoizedProps?.id) === id &&
        typeof node.memoizedProps?.disabled === "boolean" && !(node.stateNode instanceof HTMLElement));
      if (!chickenComponent || chickenComponent.memoizedProps.disabled) continue;
      const icon = cell?.querySelector('img[alt$=" Chicken"]') || (sickCure ? cell?.querySelector("img") : null);
      if (!icon || !visible(icon)) continue;
      const mode = sickCure ? "sick" : icon.alt.replace(/ Chicken$/, "").toLowerCase();
      if (!["needslove", "idle", "ready", "sick"].includes(mode)) continue;
      if (!sickCure && cell.querySelector('img[alt*="capacity" i]')) continue;
      const request = nodes.find(node => typeof node.memoizedProps?.request === "string" &&
        resourceID(node, animals) === id)?.memoizedProps;
      let item;
      const directCare = mode === "needslove" && uiEl("hen-care").checked && !domHasGoldEgg;
      if (sickCure) {
        item = "Barn Delight";
      } else {
        const awakeAt = henAwakeAt(animal, game), now = Date.now();
        if (directCare ? now >= awakeAt || now < henCareAt(animal, awakeAt) : now < awakeAt) continue;
        if (directCare && henTools.has(request?.request)) item = request.request;
        if (mode === "idle" && uiEl("hen-feed").checked && henFoods.has(request?.request) &&
          uiEl(`${henFoodControls[request.request]}`).checked) item = request.request;
        if (mode === "ready") {
          if (!uiEl("hen-collect").checked || animal.reward?.items?.length) continue;
          item = "Petting Hand";
        } else if (!item) continue;
        else if (Number(game.inventory[item] ?? 0) < (request?.quantity || 1)) {
          if (mode === "idle" && henFoods.has(item)) {
            task.mix = { id, item, needed: Number(request?.quantity || 1), stage: "open", at: Date.now() };
            log(`Hen House: thiếu ${item}; chuẩn bị làm đủ phần ăn cho gà ${id}.`);
            return true;
          }
          continue;
        }
      }
      if (!directCare && context.selectedItem !== item) {
        if (task.selecting?.item === item && Date.now() - task.selecting.at > 10000) {
          task.skipped.add(id); task.selecting = null; continue;
        }
        if (!task.selecting || task.selecting.item !== item) task.selecting = { item, at: Date.now() };
        if (!task.selecting.sent) {
          context.shortcutItem(item); task.selecting.sent = true; task.at = Date.now();
        }
        return true;
      }
      task.selecting = null;
      const host = clickableElement(icon);
      if (host && cell.contains(host) && compostClick(host)) {
        task.pending = { id, before: fingerprint(animal), at: Date.now(), mode };
        log(`Hen House: ${mode === "ready" ? "thu sản phẩm" : `dùng ${item}`} cho gà ${id}.`);
        return true;
      }
      task.skipped.add(id);
      }
    }
    const bridge = gameBridge(nodes);
    if (uiEl("auto-hen").checked && bridge && !document.querySelector('[id^="chicken-"]')) {
      const hasGoldEgg = typeof henHasGoldEgg === "function" ? henHasGoldEgg(game) :
        [game.collectibles, game.home?.collectibles, game.interior?.ground?.collectibles, game.interior?.level_one?.collectibles]
          .filter(Boolean).some(s => s?.["Gold Egg"]?.some(item => item?.coordinates !== undefined));
      const cureCost = typeof henCureCost === "function" ? henCureCost(game) : (() => {
        const eq = [...Object.values(game.bumpkin?.equipped || {}), ...Object.values(game.farmHands?.bumpkins || {}).flatMap(h => Object.values(h?.equipped || {}))];
        return eq.includes("Oracle Syringe") ? 0 : eq.includes("Medic Apron") ? 0.5 : 1;
      })();
      const chickenLevels = [0, 60, 120, 240, 360, 480, 660, 840, 1020, 1200, 1440, 1680, 1920, 2160, 2400, 2720];
      const feedableIds = henFeedableIds(game);
      const favChickenFood = xp => typeof henFavFood === "function" ? henFavFood(xp) : (() => {
        let lv = 0;
        for (let i = 0; i < chickenLevels.length; i++) if (xp >= chickenLevels[i]) lv = i;
        return lv < 3 ? "Kernel Blend" : lv < 6 ? "Hay" : lv < 10 ? "NutriBarley" : "Mixed Grain";
      })();
      for (const [id, animal] of Object.entries(animals)) {
        if (task.skipped.has(id)) continue;
        const sickCure = animal.state === "sick";
        if (sickCure) {
          if (!uiEl("hen-cure")?.checked) continue;
          if (Number(game.inventory["Barn Delight"] || 0) < cureCost) continue;
          task.pending = { id, before: fingerprint(animal), at: Date.now(), mode: "sick" };
          bridge.dispatch({ type: "animal.fed", animal: "Chicken", id, item: "Barn Delight" });
          log(`Hen House (Phaser): chữa bệnh gà ${id}.`);
          return true;
        }
        const awakeAt = henAwakeAt(animal, game), now = Date.now();
        if (now < awakeAt) {
          if (!hasGoldEgg && uiEl("hen-care").checked && now >= henCareAt(animal, awakeAt) &&
            henTools.has(animal.item) && Number(game.inventory[animal.item] || 0) >= 1) {
            bridge.selectItem?.(animal.item);
            task.pending = { id, before: fingerprint(animal), at: Date.now(), mode: "needslove" };
            bridge.dispatch({ type: "animal.loved", animal: "Chicken", id, item: animal.item });
            log(`Hen House (Phaser): dùng ${animal.item} cho gà ${id}.`);
            return true;
          }
          continue;
        }
        if (animal.state === "ready") {
          if (!uiEl("hen-collect").checked || animal.reward?.items?.length) continue;
          task.pending = { id, before: fingerprint(animal), at: Date.now(), mode: "ready" };
          bridge.dispatch({ type: "produce.claimed", animal: "Chicken", id });
          log(`Hen House (Phaser): thu sản phẩm gà ${id}.`);
          return true;
        }
        if (!uiEl("hen-feed").checked || !feedableIds.has(id)) continue;
        if (hasGoldEgg) {
          task.pending = { id, before: fingerprint(animal), at: Date.now(), mode: "idle" };
          bridge.dispatch({ type: "animal.fed", animal: "Chicken", id });
          log(`Hen House (Phaser): cho gà ${id} ăn (Gold Egg).`);
          return true;
        }
        const xp = Number(animal.experience || 0);
        const fav = favChickenFood(xp);
        if (!uiEl(`${henFoodControls[fav]}`)?.checked) continue;
        const batchCost = henFeedBatchCost(game, animal, now);
        const owned = Number(game.inventory[fav] || 0);
        if (!task.bulkCovered?.has(fav) && owned + 1e-9 < batchCost) {
          const needed = Math.max(1, Math.ceil(batchCost));
          task.mix = { id, item: fav, needed, stage: "open", at: Date.now() };
          log(`Hen House (Phaser): thiếu ${fav} (cần ${Number(batchCost.toFixed(3))}); chuẩn bị trộn thức ăn cho gà ${id}.`);
          return true;
        }
        bridge.selectItem?.(fav);
        const before = fingerprint(animal);
        try {
          bridge.dispatch({ type: "animal.fed", animal: "Chicken", id, item: fav });
        } catch (err) {
          const msg = String(err?.message || err || "");
          task.pending = null;
          if (/not (?:have )?enough/i.test(msg)) {
            task.bulkCovered?.delete?.(fav);
            if (!task.mixFallbackIds) task.mixFallbackIds = new Set();
            if (!task.mixFallbackIds.has(id)) {
              task.mixFallbackIds.add(id);
              const needed = Math.max(1, Math.ceil(batchCost));
              task.mix = { id, item: fav, needed, stage: "open", at: Date.now() };
              log(`Hen House (Phaser): game báo thiếu ${fav} (${msg}); chuyển sang trộn thức ăn cho gà ${id}.`, "warn");
              return true;
            }
          }
          task.skipped.add(id);
          log(`Hen House (Phaser): không thể cho gà ${id} ăn ${fav} (${msg}); bỏ qua trong lượt này.`, "warn");
          return true;
        }
        task.pending = { id, before, at: Date.now(), mode: "idle" };
        log(`Hen House (Phaser): cho gà ${id} ăn ${fav}.`);
        return true;
      }
    }
    if (tickSave({ playing: true, unsaved: state.context.actions?.length ?? null, autosaving: false }, true)) return true;
    task.stage = "exit";
    return true;
  }


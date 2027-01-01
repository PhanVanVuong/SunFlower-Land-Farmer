  let socialTask = null;
  const SOCIAL_PROJECT_CHEERS = {
    "Big Orange": 25, "Big Apple": 50, "Big Banana": 200,
    "Basic Cooking Pot": 10, "Expert Cooking Pot": 50, "Advanced Cooking Pot": 100,
    "Farmer's Monument": 100, "Woodcutter's Monument": 1000, "Miner's Monument": 10000,
    "Teamwork Monument": 100, Cornucopia: 1000, "Poseidon's Throne": 2000,
    "Crystal Altar": 1000, "Ascension Monument": 1000, "Duende Monument": 1000,
  };
  const socialDay = () => new Date().toISOString().slice(0, 10);
  const socialDailyMemory = new Set();
  const socialDailyKey = (owner, target, action) => `sfl-social-daily:${owner}:${socialDay()}:${target}:${action}`;
  function socialDoneToday(owner, target, action) {
    const key = socialDailyKey(owner, target, action);
    try { return socialDailyMemory.has(key) || localStorage.getItem(key) === "done"; } catch { return socialDailyMemory.has(key); }
  }
  function rememberSocialDone(owner, target, action) {
    const key = socialDailyKey(owner, target, action);
    socialDailyMemory.add(key);
    try { localStorage.setItem(key, "done"); } catch {}
  }
  function socialFarmEntries(text) {
    const tokens = String(text || "").trim().split(/[\s,;]+/).filter(Boolean);
    const seen = new Map();
    for (const token of tokens) {
      const match = token.match(/^(\d+)(?::(hc|ch|h|c|-))?$/);
      if (!match || !Number.isSafeInteger(Number(match[1])) || Number(match[1]) <= 0)
        throw new Error("Farm ID phải là số nguyên dương; nhập mỗi farm trên một dòng.");
      const id = Number(match[1]), flags = match[2];
      if (!seen.has(id)) {
        seen.set(id, {
          id,
          help: flags ? flags.includes("h") : true,
          cheer: flags ? flags.includes("c") : true,
        });
      }
    }
    return [...seen.values()];
  }
  function socialFarmIDs(text) {
    return socialFarmEntries(text).map(entry => entry.id);
  }
  function socialSurfaces(game) {
    return [game.collectibles, game.home?.collectibles, game.interior?.ground?.collectibles,
      game.interior?.level_one?.collectibles].filter(Boolean);
  }
  function socialHelpActions(game) {
    if (!game.socialFarming || !game.collectibles) throw new Error("Chưa đọc được dữ liệu giúp farm.");
    const actions = Object.keys(game.socialFarming.clutter?.locations || {}).map(id =>
      ({ type: "garbage.collected", id }));
    const surfaces = socialSurfaces(game);
    const placed = name => surfaces.some(items => items[name]?.some(item => item.coordinates));
    for (const [project, value] of Object.entries(game.socialFarming.villageProjects || {})) {
      if (!placed(project) || value.helpedAt) continue;
      if (!(project in SOCIAL_PROJECT_CHEERS)) {
        console.warn(`[AutoBot] Bỏ qua dự án chưa hỗ trợ trong SOCIAL_PROJECT_CHEERS: ${project}`);
        continue;
      }
      if ((value.cheers || 0) < SOCIAL_PROJECT_CHEERS[project]) actions.push({ type: "project.helped", project });
    }
    const petHouse = game.buildings?.["Pet House"]?.some(item => item.coordinates);
    for (const [pet, value] of Object.entries(game.pets?.common || {})) {
      if (!value.visitedAt && (placed(pet) || petHouse && game.petHouse?.pets?.[pet]?.some(item => item.coordinates)))
        actions.push({ type: "pet.visitingPets", pet });
    }
    for (const [id, value] of Object.entries(game.pets?.nfts || {})) {
      if (!value.visitedAt && (["farm", "home", "interior", "level_one"].includes(value.location) ||
        petHouse && value.location === "petHouse")) actions.push({ type: "pet.visitingPets", pet: Number(id) });
    }
    return actions;
  }
  function socialHelpLimit(game) {
    const surfaces = socialSurfaces(game);
    const monuments = ["Farmer's Monument", "Woodcutter's Monument", "Miner's Monument", "Teamwork Monument"];
    const bonus = monuments.filter(name =>
      (game.socialFarming?.villageProjects?.[name]?.cheers || 0) >= SOCIAL_PROJECT_CHEERS[name] &&
      surfaces.some(items => items[name]?.some(item => item.coordinates && !item.used && (item.readyAt || 0) <= Date.now()))).length;
    const bought = (game.socialFarming?.helpIncrease?.boughtAt || []).filter(date => {
      const value = new Date(date);
      return Number.isFinite(value.getTime()) && value.toISOString().slice(0, 10) === socialDay();
    }).length;
    return 5 + bonus + bought;
  }
  function socialCheered(game, farmId) {
    const given = game.socialFarming?.cheersGiven;
    return given?.date === socialDay() && given.farms?.some(id => Number(id) === farmId);
  }
  function socialReport(message) {
    uiEl("social-status").textContent = message;
    if (socialTask) status.textContent = message;
  }
  let socialLastKey = "";
  uiEl("social-again").addEventListener("click", () => {
    if (socialTask) return socialReport("Đang chạy danh sách, hãy chờ hoàn tất.");
    if (socialLastKey) { try { localStorage.removeItem(socialLastKey); } catch {} }
    socialLastKey = "";
    socialReport("Đã xếp lại danh sách. Bật bot để chạy; vẫn kiểm tra lượt đã giúp/Cheers hôm nay.");
  });
  const GIANT_FRUITS = ["Big Orange", "Big Apple", "Big Banana"];
  let giantFruitTask = null, nextGiantFruitCheck = 0;
  function giantFruitRefreshButton(dialog) {
    const buttons = [...dialog.querySelectorAll('button,[role="button"]')].filter(el =>
      visible(el) && !el.closest('[disabled],[aria-disabled="true"],[inert]'));
    return buttons.find(btn => {
      const text = (btn.textContent || "").trim();
      if (!text || /^(cancel|close|complete|ok)$/i.test(text)) return false;
      if (/obsidian|gem/i.test(text)) return false;
      if ([...btn.querySelectorAll("img")].some(img => /obsidian|gem/i.test(`${img.src} ${img.alt}`))) return false;
      const hasCoinImg = [...btn.querySelectorAll("img")].some(img => /coin/i.test(`${img.src} ${img.alt}`));
      return hasCoinImg || /\b(start|restart|refresh|reset|renew|another)\b/i.test(text);
    }) || null;
  }
  function findCollectibleHost(nodes, name) {
    return nodes.find(node => {
      if (!(node.stateNode instanceof HTMLElement) || typeof node.memoizedProps?.onClick !== "function") return false;
      for (let p = node.return, depth = 0; p && depth < 6; p = p.return, depth++)
        if (p.memoizedProps?.name === name) return true;
      return false;
    })?.stateNode || null;
  }
  function tickGiantFruit(startGame = null, sharedNodes = null) {
    if (!giantFruitTask) {
      if (!startGame || !uiEl("auto-giant-fruit")?.checked || Date.now() < nextGiantFruitCheck ||
        activeKind || pending || preparedTarget || itemSelection || saving || power || henTask ||
        compostTask || honeyTask || seedBuyTask || axeRestockTask || saltTask || cookingTask ||
        flowerPlantTask || socialTask) return false;
      const hasFruit = name => typeof hasBuiltCollectible === "function"
        ? hasBuiltCollectible(startGame, name)
        : [startGame?.collectibles, startGame?.home?.collectibles, startGame?.interior?.ground?.collectibles, startGame?.interior?.level_one?.collectibles]
            .filter(Boolean).some(s => Array.isArray(s?.[name]) && s[name].some(item =>
              Boolean(item && item.coordinates !== undefined && item.coordinates !== null &&
                Number(item.readyAt ?? 0) <= Date.now() && !item.used)));
      const target = GIANT_FRUITS.find(name =>
        hasFruit(name) &&
        (startGame.socialFarming?.villageProjects?.[name]?.cheers || 0) >= SOCIAL_PROJECT_CHEERS[name]);
      if (!target) return false;
      giantFruitTask = { name: target, stage: "open", at: Date.now() };
    }
    const task = giantFruitTask, snapshot = errorDialogSnapshot();
    if (snapshot.blocked) { task.at = Date.now(); return true; }
    const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
    const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
    const game = state?.context?.state;
    if (!game || !state.matches?.("playing")) return true;
    const dialog = snapshot.dialogs[snapshot.dialogs.length - 1];
    if (Date.now() - task.at > 20000) {
      log(`${task.name}: quá thời gian ở bước ${task.stage}; thử lại sau.`, "warn");
      if (dialog) { const close = workbenchCloseButton(dialog) || powerButton(dialog, "Cancel"); if (close) workbenchClick(close); }
      giantFruitTask = null;
      nextGiantFruitCheck = Date.now() + 10000;
      return false;
    }
    if (task.stage === "open") {
      if (dialog) { giantFruitTask = null; nextGiantFruitCheck = Date.now() + 5000; return false; }
      const host = findCollectibleHost(nodes, task.name);
      if (!(host ? workbenchClick(host) : openPhaserModal(nodes, "villageProject", { project: task.name }))) {
        giantFruitTask = null; nextGiantFruitCheck = Date.now() + 5000; return false;
      }
      task.stage = "complete"; task.at = Date.now();
      return true;
    }
    if (task.stage === "close") {
      if (!dialog) {
        if (task.completed || task.refreshed) {
          if (!saving) saving = { started: Date.now(), clicked: false };
        }
        giantFruitTask = null; nextGiantFruitCheck = Date.now() + 5000;
        return true;
      }
      if (!task.closeSent) {
        const close = workbenchCloseButton(dialog) || powerButton(dialog, "Cancel");
        if (close && workbenchClick(close)) task.closeSent = true;
      }
      return true;
    }
    if (task.stage === "complete") {
      if (!dialog) return true;
      const btn = powerButton(dialog, "Complete");
      if (btn && workbenchClick(btn)) {
        task.stage = "verifyComplete"; task.at = Date.now();
        return true;
      }
      if (giantFruitRefreshButton(dialog)) {
        task.stage = "refresh"; task.at = Date.now();
        return true;
      }
      if (Date.now() - task.at > 3000) { task.stage = "close"; task.at = Date.now(); }
      return true;
    }
    if (task.stage === "verifyComplete") {
      const cheers = game.socialFarming?.villageProjects?.[task.name]?.cheers || 0;
      if (cheers < SOCIAL_PROJECT_CHEERS[task.name]) {
        task.completed = true;
        log(`${task.name}: đã nhận thưởng hoàn thành.`, "success");
        task.stage = "refresh"; task.at = Date.now();
      }
      return true;
    }
    if (task.stage === "refresh") {
      if (!dialog) {
        if (!task.reopenTried) {
          task.reopenTried = true;
          const host = findCollectibleHost(nodes, task.name);
          if (host ? workbenchClick(host) : openPhaserModal(nodes, "villageProject", { project: task.name })) { task.at = Date.now(); return true; }
        }
        if (Date.now() - task.at > 2000) {
          if (!saving) saving = { started: Date.now(), clicked: false };
          giantFruitTask = null; nextGiantFruitCheck = Date.now() + 5000;
        }
        return true;
      }
      const btn = giantFruitRefreshButton(dialog);
      if (btn && workbenchClick(btn)) {
        task.refreshed = true;
        task.stage = "verifyRefresh"; task.at = Date.now();
        log(`${task.name}: đã bấm làm mới bằng Coin.`, "success");
        return true;
      }
      if (Date.now() - task.at > 2500) {
        log(`${task.name}: không thấy nút làm mới bằng Coin (có thể thiếu Coin hoặc đã tự làm mới).`, "warn");
        task.stage = "close"; task.at = Date.now();
      }
      return true;
    }
    if (task.stage === "verifyRefresh") {
      if (!dialog || Date.now() - task.at > 2500) { task.stage = "close"; task.at = Date.now(); }
      return true;
    }
    return true;
  }

  function tickSocial(nodes = null) {
    const service = gameContext(nodes ?? fibers(reactRoot()))?.gameService;
    const snapshot = service?.getSnapshot();
    const c = snapshot?.context;
    if (!c) return !!socialTask;
    const visiting = c.visitorId !== undefined;
    const help = uiEl("social-help").checked;
    const cheer = uiEl("social-cheer").checked;
    if (!socialTask) {
      if (visiting || /\/visit\//.test(location.hash)) {
        stop("Đang ở farm bạn bè. Hãy bấm End visit về farm nhà trước khi bật bot.");
        return true;
      }
      if (!help && !cheer) return false;
      if (!snapshot.matches("playing") || pending || preparedTarget || itemSelection || saving || power ||
        woodRow || saltTask || axeRestockTask || seedBuyTask || henTask || compostTask || honeyTask) return false;
      // Let the normal dialog/safety handler settle the home screen first.
      if (danger()) return false;
      const allEntries = socialFarmEntries(uiEl("social-farms").value).filter(e => e.id !== Number(c.farmId));
      if (!allEntries.length) { socialReport("Nhập Farm ID bạn bè để bắt đầu."); return false; }
      const activeEntries = allEntries.filter(e => (help && e.help) || (cheer && e.cheer));
      if (!activeEntries.length) { socialReport("Chưa có Farm ID nào bật Giúp hoặc Cheers."); return false; }
      const limit = Math.min(100, Math.max(1, Math.floor(Number(uiEl("social-limit").value) || 5)));
      const selectedEntries = activeEntries.slice(0, limit);
      const sig = selectedEntries.map(e => `${e.id}:${(e.help ? "h" : "") + (e.cheer ? "c" : "")}`).join(",");
      const key = `sfl-social:${c.farmId}:${socialDay()}:${help}:${cheer}:${sig}:${limit}`;
      if (socialLastKey === key) return false;
      socialLastKey = key;
      try {
        if (localStorage.getItem(key)) return false;
        localStorage.setItem(key, "started");
      } catch {}
      socialTask = { owner: Number(c.farmId), entries: selectedEntries, ids: selectedEntries.map(e => e.id), index: 0, help, cheer,
        stage: "save", at: Date.now(), url: location.href, helped: 0, cheered: 0, key };
    }
    const task = socialTask;
    const clearBatchLock = () => {
      try { localStorage.removeItem(task.key); } catch {}
      socialLastKey = "";
    };
    const target = task.ids[task.index];
    if (!navigator.onLine || document.querySelector(CAPTCHA_SELECTOR)) {
      clearBatchLock();
      stop("Bạn bè: mất mạng hoặc CAPTCHA; hãy xử lý rồi về farm nhà."); return true;
    }
    const normSocialUrl = u => String(u || "").replace(/#\/?$/, "");
    const allowedVisitHash = Boolean(target) && location.hash === `#/visit/${target}` &&
      task.stage !== "save" && task.stage !== "saved" && task.stage !== "next";
    const allowedHomeReturn = task.stage === "home" &&
      normSocialUrl(location.href) === normSocialUrl(String(task.url || "").replace(/#\/visit\/[^#]*$/, "#/"));
    if (normSocialUrl(location.href) !== normSocialUrl(task.url) && !allowedVisitHash && !allowedHomeReturn) {
      clearBatchLock();
      stop("Bạn bè: đã chuyển trang thủ công; dừng danh sách."); return true;
    }
    // Các bước thông thường timeout sau 45 giây.
    // Riêng loaded phải chờ theo timeout tải farm riêng.
    if (task.stage !== "loaded" && Date.now() - task.at > 120000) {
      clearBatchLock();
      stop(`Bạn bè: chưa xác nhận bước ${task.stage}; không gửi lặp. Hãy kiểm tra game và về farm nhà.`);
      return true;
    }
    const advance = stage => { task.stage = stage; task.at = Date.now(); };
    const send = (event, stage) => { advance(stage); service.send(event); };
    const abortVisitAndSkip = msg => {
      if (typeof log === "function") log(msg, "warn");
      if (typeof gameBridge === "function") gameBridge(nodes)?.farmModal?.close?.("farmHelped");
      if (/\/visit\//.test(location.hash)) {
        location.hash = "#/";
        task.url = location.href;
      }
      send({ type: "END_VISIT" }, "home");
    };
    const currentEntry = task.entries?.[task.index];
    const farmHelp = Boolean(task.help && help && (currentEntry ? currentEntry.help : true));
    const farmCheer = Boolean(task.cheer && cheer && (currentEntry ? currentEntry.cheer : true));
    socialReport(`Bạn bè ${Math.min(task.index + 1, task.ids.length)}/${task.ids.length} · Farm ${target || task.owner} · ${task.stage} · Giúp ${task.helped}, Cheers ${task.cheered}`);
    if (task.stage === "save") {
      if (visiting || Number(c.farmId) !== task.owner) throw new Error("Không ở đúng farm nhà.");
      if (!snapshot.matches("playing")) return true;
      if (c.actions?.length) send({ type: "SAVE" }, "saved");
      else advance("next");
      return true;
    }
    if (task.stage === "saved") {
      if (snapshot.matches("playing") && !c.actions?.length) advance("next");
      return true;
    }
    if (task.stage === "next") {
      if (!snapshot.matches("playing") || visiting || Number(c.farmId) !== task.owner) return true;
      if (target && (!farmHelp || socialDoneToday(task.owner, target, "help")) &&
        (!farmCheer || socialDoneToday(task.owner, target, "cheer") || socialCheered(c.state, target))) {
        task.index++; advance("next"); return true;
      }
      if (!target || (!help && !cheer)) {
        socialTask = null;
        try { localStorage.setItem(task.key, "done"); } catch {}
        socialReport(`Hoàn tất ${task.index} farm · Đã giúp ${task.helped}, Cheers ${task.cheered}. Đã về farm nhà.`);
        initialURL = location.href;
        return true;
      }
      advance("loaded");
      task.visitTriedHash = false;
      service.send({ type: "VISIT", landId: target });
      return true;
    }
    if (task.stage === "home") {
      if (!visiting && !/\/visit\//.test(location.hash) &&
        snapshot.matches("playing") && Number(c.farmId) === task.owner) {
        task.url = location.href;
        initialURL = location.href;
        task.index++;
        advance("next");
      }
      return true;
    }
    const effectState = task.stage === "helpConfirm" ? "helpingFarm" :
      task.stage === "cheerConfirm" ? "cheeringFarmVisiting" : null;
    if (snapshot.matches("landToVisitNotFound")) {
      abortVisitAndSkip(`Bạn bè: không tìm thấy hoặc lỗi tải farm ${target}; về farm nhà và bỏ qua sang farm tiếp theo.`);
      return true;
    }
    if (effectState && snapshot.matches(`${effectState}Failed`)) {
      if (typeof log === "function") {
        log(`Bạn bè: lỗi xác nhận ${task.stage === "helpConfirm" ? "Giúp" : "Cheers"} ở farm ${target}; bỏ qua và về farm nhà.`, "warn");
      }
      send({ type: "CONTINUE" }, "return");
      return true;
    }
    if (effectState && snapshot.matches(`${effectState}Success`)) {
      if (!visiting || Number(c.visitorId) !== task.owner || Number(c.farmId) !== target)
        throw new Error("Sai farm khi xác nhận giúp/Cheers.");
      service.send({ type: "CONTINUE" });
      return true;
    }

    if (task.stage === "loaded") {
      const stateValue = typeof snapshot.value === "string"
        ? snapshot.value
        : JSON.stringify(snapshot.value);
      const isVisitingNow = visiting || /\/visit\//.test(location.hash) ||
        snapshot.matches?.("visiting") === true;

      if (isVisitingNow && c.state) {
        if (!c.visitorState) return true;
        if (c.visitorId !== undefined && Number(c.visitorId) !== task.owner) {
          return true;
        }
        if (target && Number(c.farmId) !== target) {
          return true;
        }
        task.url = location.href;
        advance("help");
        return true;
      }

      if (!task.visitTriedHash && Date.now() - task.at > 2000 && !isVisitingNow) {
        task.visitTriedHash = true;
        location.hash = `#/visit/${target}`;
        task.url = location.href;
        return true;
      }

      if (snapshot.matches?.("visitingFailed")) {
        abortVisitAndSkip(`Bạn bè: lỗi tải farm ${target}; về farm nhà và bỏ qua sang farm tiếp theo.`);
        return true;
      }

      if (Date.now() - task.at > 25000) {
        abortVisitAndSkip(`Bạn bè: không vào được farm ${target} (state=${stateValue}); về farm nhà và bỏ qua sang farm tiếp theo.`);
        return true;
      }

      return true;
    }

    if (!visiting) return true;
    if (c.visitorId !== undefined && Number(c.visitorId) !== task.owner) return true;
    if (target && Number(c.farmId) !== target) return true;
    const own = c.visitorState;
    if (!own || !c.state) return true;
    socialReport(`Bạn bè ${task.index + 1}/${task.ids.length} · Farm ${target} · ${task.stage} · Đã giúp ${task.helped}, Cheers ${task.cheered}. Còn ${Math.max(0, socialHelpLimit(own) - (c.totalHelpedToday || 0))} lượt giúp, ${Number(own.inventory?.Cheer || 0)} Cheers.`);
    if (task.stage === "helpAction") {
      if (!socialHelpActions(c.state).some(action => JSON.stringify(action) === task.action)) advance("help");
      return true;
    }
    if (task.stage === "helpConfirm") {
      if (c.hasHelpedPlayerToday === true) { rememberSocialDone(task.owner, target, "help"); task.helped++; advance("cheer"); }
      return true;
    }
    if (task.stage === "cheerConfirm") {
      if (socialCheered(own, target)) { rememberSocialDone(task.owner, target, "cheer"); task.cheered++; advance("return"); }
      return true;
    }
    if (task.stage === "help") {
      if (c.hasHelpedPlayerToday === true) rememberSocialDone(task.owner, target, "help");
      if (!farmHelp || c.hasHelpedPlayerToday === true || socialDoneToday(task.owner, target, "help") ||
        !Number.isFinite(c.totalHelpedToday) || c.totalHelpedToday >= socialHelpLimit(own)) {
        advance("cheer"); return true;
      }
      const action = socialHelpActions(c.state)[0];
      if (action) {
        task.action = JSON.stringify(action);
        send({ ...action, visitedFarmId: target, totalHelpedToday: c.totalHelpedToday }, "helpAction");
      } else send({ type: "farm.helped", effect: { type: "farm.helped", visitedFarmId: target } }, "helpConfirm");
      return true;
    }
    if (task.stage === "cheer") {
      if (farmCheer && Number(own.inventory?.Cheer || 0) > 0 && !socialCheered(own, target))
        send({ type: "farm.cheered", effect: { type: "farm.cheered", cheeredFarmId: target, visitedFarmId: target } }, "cheerConfirm");
      else advance("return");
      return true;
    }
    if (task.stage === "return") {
      if (typeof gameBridge === "function") gameBridge(nodes)?.farmModal?.close?.("farmHelped");
      if (/\/visit\//.test(location.hash)) {
        location.hash = "#/";
        task.url = location.href;
      }
      send({ type: "END_VISIT" }, "home");
    }
    return true;
  }


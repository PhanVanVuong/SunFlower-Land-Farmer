  let axeRestockTask = null, nextAxeRestockCheck = 0;
  const nextToolBuyCheck = new Map();
  function workbenchClick(el) {
    if (!running || !el || errorDialogSnapshot().blocked) return false;
    const point = hitPoint(el);
    if (!point) return false;
    // Headless UI tracks the pointer-down target before deciding whether a click
    // is outside its modal. A bare click can reuse the previous map target.
    return simPointerClick(point, null, () => running && !errorDialogSnapshot().blocked);
  }
  function canRestockAxes(game) {
    const req = minToolRequired(game, "Axe");
    return req > 0 && Number(game.inventory?.Axe || 0) < req && Number(game.stock?.Axe || 0) <= 0 &&
      ((uiEl("auto-daily-shipment")?.checked && canRestockShipment(game)) ||
        (uiEl("auto-axe-restock").checked && Number(game.inventory?.Gem || 0) >= 10));
  }
  function canRestockShipment(game, now = Date.now()) {
    if (!game?.shipments || typeof game.shipments !== "object") return false;
    const restockedAt = new Date(game.shipments.restockedAt || 0).toISOString().slice(0, 10);
    return restockedAt !== new Date(now).toISOString().slice(0, 10);
  }
  function canRestockTool(name, game) {
    if (name === "Axe") return canRestockAxes(game);
    if (name === "Pickaxe") {
      const req = minToolRequired(game, "Pickaxe");
      return req > 0 && Number(game.inventory?.Pickaxe || 0) < req && Number(game.stock?.Pickaxe || 0) <= 0 &&
        Boolean(uiEl("auto-daily-shipment")?.checked && canRestockShipment(game));
    }
    return false;
  }
  function minToolRequired(game, name) {
    if (name === "Axe") {
      const hasForeman = typeof hasBuiltCollectible === "function"
        ? hasBuiltCollectible(game, "Foreman Beaver")
        : [game?.collectibles, game?.home?.collectibles, game?.interior?.ground?.collectibles, game?.interior?.level_one?.collectibles]
            .filter(Boolean).some(s => Array.isArray(s?.["Foreman Beaver"]) && s["Foreman Beaver"].some(item =>
              Boolean(item && item.coordinates !== undefined && item.coordinates !== null &&
                Number(item.readyAt ?? 0) <= Date.now() && !item.used)));
      if (hasForeman) return 0;
      const unit = Number(game?.inventory?.Logger || 0) >= 1 ? 0.5 : 1;
      const placed = Object.values(game?.trees || {}).filter(t => Number.isFinite(t?.x) && Number.isFinite(t?.y));
      const maxMult = placed.reduce((m, t) => Math.max(m, Number(t.multiplier || 1)), 1);
      return Math.max(1, unit * maxMult);
    }
    if (name === "Pickaxe") {
      const placed = Object.values(game?.stones || {}).filter(r => Number.isFinite(r?.x) && Number.isFinite(r?.y));
      return placed.reduce((m, r) => Math.max(m, Number(r.multiplier || 1)), 1);
    }
    return 1;
  }
  function workbenchCloseButton(dialog) {
    // Headless UI's dialog fills the viewport; its X belongs to the smaller panel.
    // Do not compare the X position with the outer dialog's top-right corner.
    const icons = [...dialog.querySelectorAll("img,button,[role='button'],[aria-label],[title]")]
      .filter(el => visible(el) && /(?:^|[\s/_-])(close|cross|exit)(?:[\s/_.-]|$)|^[×X]$/i.test(
        [el.getAttribute("src"), el.getAttribute("alt"), el.getAttribute("aria-label"),
          el.getAttribute("title"), el.tagName === "IMG" ? "" : el.textContent].filter(Boolean).join(" ").trim()))
      .map(clickableElement).filter(el => el && dialog.contains(el) && hitPoint(el));
    const unique = [...new Set(icons)];
    return unique.length === 1 ? unique[0] : powerCloseButton(dialog);
  }
  function workbenchToolSelected(dialog, nodes, name) {
    // Read the displayed details too: a root fiber traversal may contain stale alternates.
    return [...dialog.querySelectorAll("p,span")].some(el =>
      el.textContent?.trim() === name && visible(el)) ||
      nodes.some(node => (node.key === name || node.key?.endsWith(`$${name}`)) &&
        node.memoizedProps?.isSelected === true);
  }
  function toolBuyAmount(name) {
    const control = name === "Axe" ? "axe-buy-amount" : name === "Pickaxe" ? "pickaxe-buy-amount" : "salt-rake-buy-amount";
    const raw = String(uiEl(`${control}`)?.value ?? "").trim().toLowerCase();
    if (raw === "max") return Infinity;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? Math.min(1000, Math.max(1, Math.floor(value))) : 10;
  }
  function toolBuyChoice(game) {
    return [
      { name: "Axe", control: "auto-buy-axe", kinds: ["wood", "fruit"] },
      { name: "Pickaxe", control: "auto-buy-pickaxe", kinds: ["stone"] },
      { name: "Salt Rake", control: "auto-buy-salt-rake", active: () => enabled.saltNode },
    ].find(tool => {
      const req = minToolRequired(game, tool.name);
      return (tool.active ? tool.active() : tool.kinds.some(kind => enabled[kind]) && (!activeKind || tool.kinds.includes(activeKind))) &&
        uiEl(`${tool.control}`).checked &&
        req > 0 && Number(game.inventory?.[tool.name] || 0) < req &&
        Date.now() >= (nextToolBuyCheck.get(tool.name) || 0);
    });
  }
  function tickAxeRestock(startGame = null, sharedNodes = null) {
    if (!axeRestockTask) {
      if (!startGame || pending || preparedTarget || itemSelection || saving || power ||
        henTask || compostTask || honeyTask || seedBuyTask) return false;
      const tool = toolBuyChoice(startGame);
      if (tool) {
        nextToolBuyCheck.set(tool.name, Date.now() + 60000);
        axeRestockTask = { name: tool.name, control: tool.control, buying: true,
          target: toolBuyAmount(tool.name), purchased: 0,
          stage: "open", at: Date.now() };
      } else {
        const freeOn = Boolean(uiEl("auto-daily-shipment")?.checked);
        const axeWant = enabled.wood && (freeOn || uiEl("auto-axe-restock").checked) &&
          (!activeKind || activeKind === "wood") && canRestockAxes(startGame);
        const pickWant = !axeWant && enabled.stone && freeOn &&
          (!activeKind || activeKind === "stone") && canRestockTool("Pickaxe", startGame);
        if ((!axeWant && !pickWant) || Date.now() < nextAxeRestockCheck) return false;
        nextAxeRestockCheck = Date.now() + 60000;
        const rName = axeWant ? "Axe" : "Pickaxe";
        const useFree = freeOn && canRestockShipment(startGame);
        axeRestockTask = {
          name: rName,
          control: useFree ? "auto-daily-shipment" : "auto-axe-restock",
          stage: "open", at: Date.now(), gems: Number(startGame.inventory?.Gem || 0),
        };
      }
    }
    const task = axeRestockTask;
    const snapshot = errorDialogSnapshot();
    if (taskGuardCaptcha(task, snapshot.blocked)) return true;
    const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
    const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
    const game = state?.context?.state;
    if (!game || !state.matches?.("playing")) return true;
    const dialog = snapshot.dialogs[snapshot.dialogs.length - 1];
    if (Date.now() - task.at > 20000) {
      if (task.stage === "close" || !dialog) {
        log(`Workbench: quá thời gian ở bước ${task.stage} (${task.name}); thử lại sau.`, "warn");
        axeRestockTask = null;
        nextAxeRestockCheck = Date.now() + 10000;
        return false;
      }
      if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
        log(`Workbench: quá thời gian ở bước ${task.stage} (${task.name}); tự phục hồi sau 60s.`, "warn");
        const closeBtn = powerCloseButton(dialog);
        if (closeBtn) compostClick(closeBtn);
        axeRestockTask = null;
        nextAxeRestockCheck = Date.now() + 60000;
        return false;
      }
      stop(`Workbench: quá thời gian ở bước ${task.stage} (${task.name}); hãy kiểm tra hộp thoại.`); return true;
    }
    status.textContent = `Workbench: ${task.name} · bước ${task.stage} · kho ${Number(game.inventory?.[task.name] || 0)} · hàng ${Number(game.stock?.[task.name] || 0)}.`;
    if (!uiEl(`${task.control}`)?.checked && !["verify", "verifyBuy"].includes(task.stage)) task.stage = "close";
    if (["restock", "confirm"].includes(task.stage) &&
      !uiEl("auto-axe-restock").checked && !(uiEl("auto-daily-shipment")?.checked && canRestockShipment(game))) {
      task.stage = "close";
    }
    if (task.stage === "open") {
      if (dialog) { axeRestockTask = null; return false; }
      const host = nodes.find(node => {
        if (!(node.stateNode instanceof HTMLElement) || typeof node.memoizedProps?.onClick !== "function") return false;
        for (let p = node.return, depth = 0; p && depth < 5; p = p.return, depth++)
          if (/^work\s?bench$/i.test(p.memoizedProps?.name || "") && typeof p.memoizedProps?.onClick === "function") return true;
        return false;
      })?.stateNode;
      if (!(host ? workbenchClick(host) : openPhaserModal(nodes, "workbench"))) { axeRestockTask = null; return false; }
      task.stage = "select"; task.at = Date.now(); return true;
    }
    if (task.stage === "verify") {
      const stockOk = Number(game.stock?.[task.name || "Axe"] || 0) > 0;
      const done = task.usedShipment
        ? stockOk && Number(game.shipments?.restockedAt || 0) !== task.shipmentAt
        : stockOk && Number(game.inventory.Gem) === task.gems - 10;
      if (done) {
        delete task.captchaInterrupted;
        task.restocked = true;
        task.stage = task.buying ? "resumeBuy" : "close"; task.at = Date.now();
        log(task.usedShipment
          ? "Đã dùng Daily Shipment miễn phí để bổ sung hàng."
          : "Đã Restock Workbench bằng 10 gem. Hàng rìu đã được bổ sung.", "success");
        nextToolBuyCheck.delete("Axe");
        nextToolBuyCheck.delete("Pickaxe");
      } else if (task.captchaInterrupted && Date.now() - task.at > 4000) {
        delete task.captchaInterrupted;
        task.stage = "restock"; task.at = Date.now();
        log("Workbench: tiếp tục lại bước Restock sau khi giải CAPTCHA.");
      }
      return true;
    }
    if (task.stage === "resumeBuy") {
      if (dialog === task.shop) {
        task.stage = "buy"; task.at = Date.now(); return true;
      }
      if (dialog === task.confirmation && !task.restockCloseSent) {
        const close = workbenchCloseButton(dialog);
        if (close && workbenchClick(close)) { task.restockCloseSent = true; task.at = Date.now(); }
      }
      return true;
    }
    if (task.stage === "close") {
      if (!dialog) {
        if ((task.bought || task.restocked) && !saving) saving = { started: Date.now(), clicked: false };
        axeRestockTask = null;
        if (!task.buying) nextAxeRestockCheck = Date.now() + 60000;
        return true;
      }
      if (dialog !== task.shop && dialog !== task.confirmation) return true;
      const close = workbenchCloseButton(dialog) || powerButton(dialog, "Cancel");
      if (close && !task.closed?.has(dialog) && workbenchClick(close)) {
        (task.closed ||= new WeakSet()).add(dialog);
      }
      return true;
    }
    if (!dialog) return true;
    if (task.stage === "select") {
      task.shop = dialog;
      if (workbenchToolSelected(dialog, nodes, task.name)) {
        task.stage = task.buying ? "buy" : "restock"; task.at = Date.now(); return true;
      }
      const box = nodes.find(node => {
        if (!(node.stateNode instanceof HTMLElement) || !dialog.contains(node.stateNode) || typeof node.memoizedProps?.onClick !== "function") return false;
        for (let p = node; p; p = p.return)
          if ((p.key === task.name || p.key?.endsWith(`$${task.name}`)) && typeof p.memoizedProps?.isSelected === "boolean") return true;
        return false;
      })?.stateNode;
      if (box && !hitPoint(box)) box.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
      if (box && workbenchClick(box)) { task.stage = task.buying ? "buy" : "restock"; task.at = Date.now(); }
      else if (Date.now() - task.at > 3000) { task.stage = "close"; task.at = Date.now(); }
      return true;
    }
    if (task.stage === "verifyBuy") {
      if (Number(game.inventory?.[task.name] || 0) > task.before) {
        delete task.captchaInterrupted;
        task.purchased = (task.purchased || 0) + Number(game.inventory[task.name]) - task.before;
        task.bought = true;
        task.stage = task.target && task.purchased < task.target ? "buy" : "close";
        task.at = Date.now();
        log(`Đã mua ${task.amount} ${task.name} vào kho.`, "success");
        return true;
      }
      if (task.amount > 10 && !task.craftConfirmed && dialog !== task.shop &&
        new RegExp(`\\b${task.name}s?\\b`, "i").test(dialog.textContent || "")) {
        task.confirmation = dialog;
        if (!uiEl(`${task.control}`).checked) {
          task.stage = "close"; task.at = Date.now(); return true;
        }
        const confirm = powerButton(dialog, task.craftLabel);
        if (confirm && workbenchClick(confirm)) {
          task.craftConfirmed = true; task.at = Date.now();
          log(`Đã xác nhận ${task.craftLabel} ${task.name}; chờ công cụ vào kho.`);
        }
      } else if (task.captchaInterrupted && Date.now() - task.at > 4000) {
        delete task.captchaInterrupted;
        task.stage = "buy"; task.at = Date.now();
        log(`Workbench: tiếp tục lại mua ${task.name} sau khi giải CAPTCHA.`);
      }
      return true;
    }
    if (task.stage === "buy") {
      if (dialog !== task.shop) return true;
      const remaining = task.target == null ? 10 : task.target - (task.purchased || 0);
      if (remaining <= 0 || (!task.target && Number(game.inventory?.[task.name] || 0) >= minToolRequired(game, task.name))) {
        task.stage = "close"; return true;
      }
      const selected = workbenchToolSelected(dialog, nodes, task.name);
      if (!selected) {
        if (Date.now() - task.at > 3000) { task.stage = "close"; task.at = Date.now(); }
        return true;
      }
      // Use enabled game offers so boosts, tutorial prices and ingredients stay game-owned.
      // Only 350 or max opts into the bottom bulk offer; other quantities use 1/10.
      // Craft-all (>10) opens a confirmation handled by verifyBuy.
      const offers = [...new Set([...dialog.querySelectorAll("button,div,span")]
        .map(el => el.textContent?.trim()).filter(text => /^Craft\s+[\d,]+$/i.test(text || "")))]
        .map(label => ({ label, amount: Number(label.replace(/[^\d]/g, "")) }))
        .filter(offer => offer.amount > 0 && offer.amount <= remaining &&
          (task.target === 350 || task.target === Infinity || offer.amount <= 10))
        .sort((a, b) => b.amount - a.amount);
      for (const offer of offers) {
        const button = powerButton(dialog, offer.label);
        if (!button) continue;
        task.before = Number(game.inventory?.[task.name] || 0);
        if (!workbenchClick(button)) continue;
        task.amount = offer.amount; task.craftLabel = offer.label; task.craftConfirmed = false;
        task.stage = "verifyBuy"; task.at = Date.now();
        return true;
      }
      if ((task.name === "Axe" || task.name === "Pickaxe") && canRestockTool(task.name, game) && !task.restocked && powerButton(dialog, "Restock")) {
        task.stage = "restock"; task.at = Date.now();
        const useFree = Boolean(uiEl("auto-daily-shipment")?.checked && canRestockShipment(game));
        log(useFree
          ? `Hết hàng ${task.name}: chuyển sang Daily Shipment miễn phí.`
          : "Hết hàng rìu: chuyển sang Restock Workbench 10 gem.");
        return true;
      }
      log(`Chưa mua được ${task.name}: hết hàng hoặc chưa đủ xu/nguyên liệu.`, "warn");
      task.stage = "close"; task.at = Date.now();
      return true;
    }
    const toolName = task.name || "Axe";
    if (Number(game.inventory?.[toolName] || 0) >= minToolRequired(game, toolName) || Number(game.stock?.[toolName] || 0) > 0) { task.stage = "close"; return true; }
    if (task.stage === "restock") {
      if (dialog !== task.shop || !canRestockTool(toolName, game)) { task.stage = "close"; return true; }
      const selected = workbenchToolSelected(dialog, nodes, toolName);
      const button = selected && powerButton(dialog, "Restock");
      if (button && workbenchClick(button)) {
        task.stage = "confirm";
        delete task.optionSent;
        delete task.shipmentOptionSent;
        task.at = Date.now();
      }
      else status.textContent = `Workbench: ${selected ? "chờ nút Restock có thể bấm" : `chờ xác nhận đã chọn ${toolName}`}.`;
      return true;
    }
    if (task.stage === "confirm") {
      task.confirmation = dialog;
      const wantShipment = Boolean(uiEl("auto-daily-shipment")?.checked && canRestockShipment(game));
      if (wantShipment) {
        const confirmBtn = (task.shipmentOptionSent || powerButton(dialog, "Close")) && powerButton(dialog, "Restock");
        if (confirmBtn) {
          task.usedShipment = true;
          task.shipmentAt = Number(game.shipments?.restockedAt || 0);
          if (workbenchClick(confirmBtn)) { task.stage = "verify"; task.at = Date.now(); }
          return true;
        }
        if (!task.shipmentOptionSent) {
          const cards = [...dialog.querySelectorAll("p,span,div")]
            .filter(el => /^daily\s+shipment$/i.test(el.textContent?.trim() || ""))
            .map(clickableElement)
            .filter(el => el && dialog.contains(el) && /free/i.test(el.textContent || "") &&
              !/full\s+restock|work\s?bench\s+restock|restock\s+work\s?bench/i.test(el.textContent || "") &&
              !el.closest?.('[disabled],[aria-disabled="true"],.pointer-events-none'));
          const unique = [...new Set(cards)];
          if (unique.length === 1 && workbenchClick(unique[0])) {
            task.shipmentOptionSent = true; task.at = Date.now();
            log("Đã chọn Daily Shipment miễn phí; chờ nút xác nhận Restock.");
          } else {
            status.textContent = "Workbench: đang tìm gói Daily Shipment miễn phí.";
          }
        }
        return true;
      }
      if (toolName !== "Axe" || !uiEl("auto-axe-restock").checked) { task.stage = "close"; return true; }
      const isWorkbench = /work\s?bench/i.test(dialog.textContent || "") &&
        (/blacksmith/i.test(dialog.textContent || "") ||
          nodes.some(node => node.memoizedProps?.npc === "blacksmith"));
      const button = isWorkbench && powerButton(dialog, "Restock 10");
      if (!button && isWorkbench && !task.optionSent) {
        const options = [...dialog.querySelectorAll("p,span")]
          .filter(el => /^(?:restock\s+work\s?bench|work\s?bench(?:\s+restock)?)$/i.test(el.textContent?.trim() || ""))
          .map(clickableElement).filter(el => el && dialog.contains(el) &&
            /(?:^|\D)10(?:\D|$)/.test(el.textContent || "") && !/full\s+restock/i.test(el.textContent || ""));
        const unique = [...new Set(options)];
        if (unique.length === 1 && workbenchClick(unique[0])) {
          task.optionSent = true; task.at = Date.now();
          log("Đã chọn Workbench Restock 10 gem; chờ nút xác nhận.");
        } else {
          status.textContent = "Workbench: đang tìm gói Workbench Restock 10 gem có thể bấm.";
        }
        return true;
      }
      if (!button || Number(game.inventory.Gem || 0) < 10) return true;
      task.usedShipment = false;
      task.gems = Number(game.inventory.Gem);
      if (workbenchClick(button)) { task.stage = "verify"; task.at = Date.now(); }
      return true;
    }
    return true;
  }

  // stock, coin price, required XP, planting spot, inventory multiplier.
  // Source: sunflower-land main constants.ts and crop/fruit/flower seed definitions.
  const SEED_BUY_RULES = {
    "Rice Seed": [10, 240.0, 480405, "Greenhouse", 5],
    "Olive Seed": [10, 320.0, 480405, "Greenhouse", 5],
    "Sunflower Seed": [800, 0.01, 0, "Crop Plot", 2.5],
    "Potato Seed": [400, 0.1, 0, "Crop Plot", 2.5],
    "Rhubarb Seed": [400, 0.15, 0, "Crop Plot", 2.5],
    "Pumpkin Seed": [300, 0.2, 2, "Crop Plot", 2.5],
    "Zucchini Seed": [400, 0.2, 2, "Crop Plot", 2.5],
    "Carrot Seed": [200, 0.5, 2, "Crop Plot", 2.5],
    "Yam Seed": [180, 0.5, 2, "Crop Plot", 2.5],
    "Cabbage Seed": [180, 1.0, 22, "Crop Plot", 2.5],
    "Broccoli Seed": [180, 1.0, 22, "Crop Plot", 2.5],
    "Soybean Seed": [180, 1.5, 22, "Crop Plot", 2.5],
    "Beetroot Seed": [160, 2.0, 22, "Crop Plot", 2.5],
    "Pepper Seed": [160, 2.0, 22, "Crop Plot", 2.5],
    "Cauliflower Seed": [160, 3.0, 205, "Crop Plot", 2.5],
    "Parsnip Seed": [120, 5.0, 205, "Crop Plot", 2.5],
    "Eggplant Seed": [100, 6.0, 555, "Crop Plot", 2.5],
    "Corn Seed": [100, 7.0, 555, "Crop Plot", 2.5],
    "Onion Seed": [100, 7.0, 555, "Crop Plot", 2.5],
    "Radish Seed": [80, 7.0, 555, "Crop Plot", 2.5],
    "Wheat Seed": [80, 5.0, 555, "Crop Plot", 2.5],
    "Turnip Seed": [80, 5.0, 1155, "Crop Plot", 2.5],
    "Kale Seed": [60, 7.0, 2155, "Crop Plot", 2.5],
    "Artichoke Seed": [60, 7.0, 3405, "Crop Plot", 2.5],
    "Barley Seed": [60, 10.0, 22905, "Crop Plot", 2.5],
    "Saltwort Seed": [0, 10.0, 0, "Crop Plot", 2.5],
    "Crystal Leaf Seed": [0, 10.0, 0, "Crop Plot", 2.5],
    "Tomato Seed": [20, 5.0, 18405, "Fruit Patch", 2.5],
    "Lemon Seed": [20, 15.0, 14405, "Fruit Patch", 2.5],
    "Blueberry Seed": [20, 30.0, 18405, "Fruit Patch", 2],
    "Orange Seed": [20, 50.0, 22905, "Fruit Patch", 2],
    "Apple Seed": [20, 70.0, 27905, "Fruit Patch", 1.5],
    "Banana Plant": [20, 70.0, 33655, "Fruit Patch", 1.5],
    "Celestine Seed": [0, 300.0, 14405, "Fruit Patch", 2.5],
    "Lunara Seed": [0, 750.0, 14405, "Fruit Patch", 2.5],
    "Duskberry Seed": [0, 1250.0, 14405, "Fruit Patch", 2.5],
    "Grape Seed": [10, 160.0, 480405, "Greenhouse", 5],
    "Sunpetal Seed": [16, 16.0, 18405, "Flower Bed", 2.5],
    "Bloom Seed": [8, 32.0, 84655, "Flower Bed", 2.5],
    "Lily Seed": [4, 48.0, 152905, "Flower Bed", 2.5],
    "Edelweiss Seed": [4, 96.0, 320405, "Flower Bed", 2.5],
    "Gladiolus Seed": [4, 96.0, 320405, "Flower Bed", 2.5],
    "Lavender Seed": [4, 96.0, 320405, "Flower Bed", 2.5],
    "Clover Seed": [4, 96.0, 320405, "Flower Bed", 2.5],
  };
  let seedBuyTask = null;
  const seedBuyRetry = new Map();
  const seedBuyBlocked = new Map();
  function seedBuyCapacity(name, game) {
    const rule = SEED_BUY_RULES[name];
    if (!rule) return 0;
    const [baseStock, , , , multiplier] = rule;
    const warehouse = (game.buildings?.Warehouse || []).some(item => Number(item.readyAt) <= Date.now());
    let stock = warehouse ? Math.ceil(baseStock * 1.2) : baseStock;
    if (["Tomato Seed", "Lemon Seed"].includes(name)) {
      const rank = Math.max(0, Math.min(3, Math.floor(Number(game.bumpkin?.skills?.["Crime Fruit"] || 0))));
      stock += [0, 10, 25, 50][rank];
    }
    return Math.max(0, Math.ceil(stock * multiplier) - Math.floor(Number(game.inventory?.[name] || 0)));
  }
  function seedBuyPrice(name, game) {
    const rule = SEED_BUY_RULES[name];
    if (!rule) return Infinity;
    const built = item => [game.collectibles, game.home?.collectibles,
      game.interior?.ground?.collectibles, game.interior?.level_one?.collectibles]
      .some(items => (items?.[item] || []).some(entry =>
        Boolean(entry && !entry.used && (entry.coordinates === undefined || entry.coordinates !== null) &&
          Number(entry.readyAt ?? entry.createdAt ?? 0) <= Date.now())));
    const flower = rule[3] === "Flower Bed", fruit = rule[3] === "Fruit Patch";
    const equipped = Object.values(game.bumpkin?.equipped || {});
    if (built("Kuebiko") || (flower && built("Hungry Caterpillar")) ||
      (name === "Sunflower Seed" && equipped.includes("Sunflower Shield"))) return 0;
    let price = rule[1];
    if (name === "Onion Seed" && equipped.includes("Ladybug Suit")) price *= 0.75;
    if (Number(game.inventory?.Artist || 0) >= 1) price *= 0.9;
    const skill = flower ? "Flower Sale" : fruit ? "Fruity Heaven" : null;
    const rank = Math.max(0, Math.min(3, Math.floor(Number(game.bumpkin?.skills?.[skill] || 0))));
    if (rank) price *= (flower ? [1, 0.8, 0.75, 0.7] : [1, 0.9, 0.85, 0.8])[rank];
    return price;
  }
  function seedBuyConditions(name, game) {
    return [Number(game.stock?.[name] || 0), seedBuyCapacity(name, game),
      Number(game.coins || 0), seedBuyPrice(name, game), Number(game.bumpkin?.experience || 0),
      Number(game.island?.ascensionLevel || 0), Number(game.inventory?.[SEED_BUY_RULES[name]?.[3]] || 0)].join("|");
  }
  function canBuySeed(name, game) {
    const rule = SEED_BUY_RULES[name];
    if (!rule || Number(game.stock?.[name] || 0) < 1 || seedBuyCapacity(name, game) < 1 ||
      Number(game.inventory?.[rule[3]] || 0) < 1 || !game.bumpkin) return false;
    if (!(Number(game.island?.ascensionLevel || 0) > 0) && Number(game.bumpkin.experience || 0) < rule[2]) return false;
    if (Number(game.coins || 0) < seedBuyPrice(name, game)) return false;
    return seedBuyBlocked.get(name) !== seedBuyConditions(name, game);
  }
  function selectedBuySeeds(kind, game) {
    if (kind === "flower" && !uiEl("auto-flower").checked) return [];
    if (!uiEl(`buy-seed-${kind}`).checked) return [];
    const season = game?.season?.season;
    if (!Object.hasOwn(CROP_SEASONS, season || "")) return [];
    if (kind === "flower") return seasonalFlowerSeeds(season);
    if (kind === "fruit") return FRUIT_SEASONS[season];
    return seasonalCropSeeds(season, game);
  }
  function tickSeedBuy(startGame = null, kind = null, sharedNodes = null) {
    if (!seedBuyTask) {
      if (!startGame || !kind || activeKind || pending || preparedTarget || itemSelection || saving || power || henTask || compostTask || honeyTask) return false;
      const order = [...new Set([kind, ...kinds.filter(group => ["crop", "fruit"].includes(group)), "flower"])];
      const queue = order.flatMap(group => selectedBuySeeds(group, startGame)
        .filter(seed => canBuySeed(seed, startGame) && Date.now() >= (seedBuyRetry.get(seed) || 0))
        .map(name => ({ name, kind: group })));
      if (!queue.length) return false;
      const first = queue.shift();
      seedBuyRetry.set(first.name, Date.now() + 60000);
      seedBuyTask = { ...first, queue, batchBought: false, stage: "open", at: Date.now(),
        before: Number(startGame.inventory[first.name] || 0) };
    }
    const task = seedBuyTask;
    const snapshot = errorDialogSnapshot();
    if (taskGuardCaptcha(task, snapshot.blocked)) return true;
    const nodes = sharedNodes || fibers(reactRoot()), context = gameContext(nodes);
    const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
    const game = state?.context?.state;
    if (!game || !state.matches?.("playing")) return true;
    syncSeedInventory(game);
    const finish = (shop = null) => {
      seedBuyRetry.set(task.name, Date.now() + 60000);
      const batchBought = task.batchBought || task.bought;
      let next;
      while (task.queue.length) {
        const entry = task.queue.shift();
        if (selectedBuySeeds(entry.kind, game).includes(entry.name) && canBuySeed(entry.name, game)) {
          next = entry;
          break;
        }
      }
      if (next) {
        seedBuyTask = { ...next, queue: task.queue, batchBought, shop, stage: shop ? "select" : "open", at: Date.now(),
          before: Number(game.inventory[next.name] || 0) };
        log(`Tiếp tục mua ${next.name}; chưa bấm Save cho tới hết lượt mua.`);
        return;
      }
      if (shop) {
        task.batchBought = batchBought;
        taskAdvance(task, "close");
        return;
      }
      if (batchBought) {
        if (!saving) saving = { started: Date.now(), clicked: false };
        log("Đã hoàn tất lượt mua các nhóm hạt đã tích; chuyển sang lưu game.");
      }
      seedBuyTask = null;
    };
    const dialog = snapshot.dialogs.find(el => el.contains(task.shop)) || snapshot.dialogs[0];
    const seedPending = task.stage === "verify";
    const seedTimeout = taskEvaluateTimeout(task, Date.now(), {
      timeoutMs: 20000,
      hasPendingAction: seedPending,
      autoRecover: (typeof uiEl === "function" && Boolean(uiEl("auto-recover")?.checked)) || task.stage === "close" || !dialog,
    });
    if (seedTimeout.action !== "none") {
      if (seedTimeout.action === "recover" || seedTimeout.action === "recover-keep-pending") {
        log(seedTimeout.action === "recover-keep-pending"
          ? `Mua ${task.name}: quá thời gian xác nhận; đóng Market và hoãn 30s để tránh mua trùng.`
          : `Mua ${task.name}: quá thời gian chờ; thử lại sau 30s.`, "warn");
        if (dialog) {
          const closeBtn = powerCloseButton(dialog);
          if (closeBtn) compostClick(closeBtn);
        }
        finish();
        seedBuyRetry.set(task.name, Date.now() + seedTimeout.deferMs);
        return false;
      }
      stop(`Mua ${task.name}: chưa xác nhận thao tác; hãy kiểm tra Market.`);
      return true;
    }
    if (task.stage === "open") {
      if (!canBuySeed(task.name, game)) { finish(); return true; }
      if (snapshot.dialogs.length) { finish(); return true; }
      const host = nodes.find(node => {
        if (!(node.stateNode instanceof HTMLElement) || typeof node.memoizedProps?.onClick !== "function") return false;
        for (let p = node.return, depth = 0; p && depth < 5; p = p.return, depth++)
          if (p.memoizedProps?.name === "Market" && typeof p.memoizedProps?.onClick === "function") return true;
        return false;
      })?.stateNode;
      if (!(host ? compostClick(host) : openPhaserModal(nodes, "market"))) { finish(); return true; }
      taskAdvance(task, "select");
      return true;
    }
    if (task.stage === "close") {
      if (!dialog) { finish(); return true; }
      if (dialog !== task.shop) return true;
      const closeIcons = [...dialog.querySelectorAll("img,[aria-label],[title]")].filter(el =>
        /\b(close|cross|exit)\b/i.test([el.getAttribute("src"), el.getAttribute("alt"),
          el.getAttribute("aria-label"), el.getAttribute("title")].filter(Boolean).join(" ")))
        .map(clickableElement).filter(el => el && hitPoint(el));
      const closeButton = powerCloseButton(dialog) || ([...new Set(closeIcons)].length === 1 ? closeIcons[0] : null);
      if (!task.closeSent && compostClick(closeButton)) task.closeSent = true;
      return true;
    }
    if (!dialog) return true;
    if (!selectedBuySeeds(task.kind, game).includes(task.name) && task.stage !== "verify") {
      task.shop ||= dialog;
      taskAdvance(task, "close"); return true;
    }
    if (task.stage === "select") {
      task.shop = dialog;
      const box = nodes.find(node => {
        if (!(node.stateNode instanceof HTMLElement) || !dialog.contains(node.stateNode) || typeof node.memoizedProps?.onClick !== "function") return false;
        for (let p = node; p; p = p.return)
          if ((p.key === task.name || p.key?.endsWith(`$${task.name}`)) && typeof p.memoizedProps?.isSelected === "boolean") return true;
        return false;
      })?.stateNode;
      if (box && !hitPoint(box)) {
        box.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
      }
      if (box && compostClick(box)) { taskAdvance(task, "buy"); return true; }
      if (Date.now() - task.at > 3000) {
        log(`Bỏ qua ${task.name}: không thấy ô hạt có thể chọn trong Market.`);
        taskAdvance(task, "close");
      }
      return true;
    }
    if (task.stage === "verify") {
      const currentCount = Number(game.inventory[task.name] || 0);
      if ((task.beforeSnap ? taskHasChanged(task.beforeSnap, currentCount) : true) && currentCount > task.before) {
        delete task.captchaInterrupted;
        task.bought = true; taskAdvance(task, "buy");
        log(`Đã nhận ${task.name} vào kho.`, "success");
        return true;
      }
      const confirmation = snapshot.dialogs.find(el => el !== task.shop &&
        (el.textContent || "").includes(task.name));
      if (confirmation && !task.confirmed) {
        const button = powerButton(confirmation, task.label);
        if (button && compostClick(button)) task.confirmed = true;
      } else if (task.captchaInterrupted && Date.now() - task.at > 4000) {
        taskShouldRetryPostCaptcha(task, Date.now(), 4000, false);
        log(`Market: phát hiện CAPTCHA sau khi bấm mua ${task.name}; đóng và hoãn 30s để tránh mua trùng.`, "warn");
        seedBuyRetry.set(task.name, Date.now() + 30000);
        taskAdvance(task, "close");
      }
      return true;
    }
    if (task.stage === "buy") {
      if (dialog !== task.shop) return true;
      if (!canBuySeed(task.name, game)) { finish(dialog); return true; }
      const selected = nodes.some(node => node.memoizedProps?.details?.item === task.name ||
        ((node.key === task.name || node.key?.endsWith(`$${task.name}`)) && node.memoizedProps?.isSelected === true)) &&
        context.selectedItem === task.name;
      if (!selected) {
        if (Date.now() - task.at > 3000) task.stage = "close";
        return true;
      }
      const labels = [...dialog.querySelectorAll("button,div,span")]
        .map(el => el.textContent?.trim()).filter(text => /^Buy\s+[\d,]+$/i.test(text || ""));
      const offers = [...new Set(labels)].map(text => ({ text, amount: Number(text.replace(/[^\d]/g, "")) }))
        .filter(offer => offer.amount > 0 && offer.amount <= Number(game.stock[task.name]) &&
          offer.amount <= seedBuyCapacity(task.name, game) && offer.amount * seedBuyPrice(task.name, game) <= Number(game.coins || 0))
        .sort((a, b) => b.amount - a.amount);
      for (const offer of offers) {
        const button = powerButton(dialog, offer.text);
        if (!button || !hitPoint(button)) continue;
        task.before = Number(game.inventory[task.name] || 0);
        task.beforeSnap = taskSnapshotBefore(task.before);
        if (!compostClick(button)) continue;
        task.amount = offer.amount; task.label = offer.text; task.confirmed = false;
        taskAdvance(task, "verify");
        log(`Mua ${offer.amount} ${task.name}; chờ xác nhận.`);
        return true;
      }
      seedBuyBlocked.set(task.name, seedBuyConditions(task.name, game));
      finish(dialog);
    }
    return true;
  }


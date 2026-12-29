  function createPanelGameIcon(key, fallback = "•") {
    const src = typeof PANEL_GAME_ICONS !== "undefined" ? PANEL_GAME_ICONS[key] : "";
    if (!src) return document.createTextNode(fallback);
    const img = document.createElement("img");
    img.className = "panel-game-icon";
    img.src = src;
    img.alt = "";
    img.loading = "lazy";
    img.addEventListener("error", () => {
      img.replaceWith(document.createTextNode(fallback));
    }, { once: true });
    return img;
  }
  ui.querySelectorAll("img.panel-game-icon").forEach(img => {
    img.addEventListener("error", () => {
      const span = document.createElement("span");
      span.setAttribute("aria-hidden", "true");
      span.textContent = img.dataset.fallback || "•";
      img.replaceWith(span);
    }, { once: true });
  });
  const cropSeedSelect = uiEl("crop-seed");
  cropSeedSelect.replaceChildren(...[...new Set(Object.values(CROP_SEASONS).flat())].map(name => {
    const option = document.createElement("option");
    option.value = option.textContent = `${name} Seed`;
    return option;
  }));

  const settingsKey = "sfl-auto-farmer-settings-v1";
  let savedSettings = {};
  try {
    const stored = JSON.parse(localStorage.getItem(settingsKey));
    if (stored && typeof stored === "object" && !Array.isArray(stored)) savedSettings = stored;
  } catch {}
  const storedOrder = Array.isArray(savedSettings.kindOrder) ? savedSettings.kindOrder : [];
  kinds.splice(0, kinds.length, ...new Set([...storedOrder.filter(kind =>
    Object.prototype.hasOwnProperty.call(enabled, kind)), ...kinds]));
  const priorityContainer = uiEl("group-priorities");
  for (const [kind, id, text] of [["hen", "auto-hen", "Gà"], ["pet", "auto-pet", "Pet House"], ["honey", "auto-honey", "Mật ong"], ["salt", "auto-salt", "Aging Shed"], ["crafting", "auto-crafting", "Crafting Box"], ["delivery", "auto-delivery", "Delivery"], ["saltNode", "auto-salt-node", "Cào muối"], ["firepit", "auto-firepit", "Fire Pit"], ["kitchen", "auto-kitchen", "Kitchen"], ["bakery", "auto-bakery", "Bakery"], ["deli", "auto-deli", "Deli"], ["smoothie", "auto-smoothie", "Smoothie Shack"], ["fishmarket", "auto-fishmarket", "Fish Market"]]) {
    const original = uiEl(`${id}`);
    const input = document.createElement("input");
    input.type = "checkbox";
    input.id = `priority-${kind}`;
    input.checked = original.checked;
    input.dataset.kind = kind;
    const label = document.createElement("label");
    label.append(input, document.createTextNode(` ${text}`));
    priorityContainer.append(label);
  }
  const compostLabel = document.createElement("label");
  compostLabel.innerHTML = '<input id="auto-compost" type="checkbox" data-kind="compost" checked> Composter';
  priorityContainer.append(compostLabel);
  const flowerLabel = document.createElement("label");
  flowerLabel.innerHTML = '<input id="auto-flower" type="checkbox" data-kind="flower" checked> Hoa';
  priorityContainer.append(flowerLabel);
  const priorityNames = { wood: "Chặt cây", stone: "Đào đá", crop: "Hoa màu", fruit: "Trái cây", flower: "Hoa", hen: "Chăm gà", pet: "Pet House", honey: "Mật ong", compost: "Ủ phân", salt: "Aging Shed", crafting: "Crafting Box", delivery: "Delivery", saltNode: "Cào muối", firepit: "Fire Pit", kitchen: "Kitchen", bakery: "Bakery", deli: "Deli", smoothie: "Smoothie Shack", fishmarket: "Fish Market" };
  const priorityIcons = { wood: "🪓", stone: "⛏️", crop: "🌾", fruit: "🍎", flower: "🌸", hen: "🐔", pet: "🐾", honey: "🍯", compost: "🪱", salt: "🧂", crafting: "🧰", delivery: "📦", saltNode: "🌊", firepit: "🔥", kitchen: "🍳", bakery: "🧁", deli: "🥪", smoothie: "🥤", fishmarket: "🐟" };
  let priorityOnlyEnabled = false;
  let draggingPriorityKind = null;
  const priorityRows = new Map();
  const movePriorityKind = (fromKind, toIndex) => {
    const fromIndex = kinds.indexOf(fromKind);
    if (fromIndex < 0) return;
    const bounded = Math.max(0, Math.min(kinds.length - 1, toIndex));
    if (fromIndex === bounded) return;
    kinds.splice(fromIndex, 1);
    kinds.splice(bounded, 0, fromKind);
    renderGroupPriorities();
    saveSettings();
  };
  for (const kind of kinds) {
    const oldLabel = priorityContainer.querySelector(`input[data-kind="${kind}"]`).parentElement;
    const input = oldLabel.querySelector("input");
    oldLabel.remove();
    const row = document.createElement("div");
    row.className = "priority-tile";
    row.draggable = true;
    row.tabIndex = 0;
    row.dataset.kind = kind;
    row.title = `Kéo để đổi thứ tự ${priorityNames[kind]} (hoặc bấm ↑/↓)`;
    const head = document.createElement("div");
    head.className = "priority-tile-head";
    const meta = document.createElement("div");
    meta.className = "priority-tile-meta";
    const grip = document.createElement("span");
    grip.className = "priority-grip";
    grip.textContent = "⋮⋮";
    grip.setAttribute("aria-hidden", "true");
    const rank = document.createElement("span");
    rank.className = "priority-rank";
    meta.append(grip, rank);
    input.setAttribute("aria-label", `Bật/tắt ${priorityNames[kind]}`);
    head.append(meta, input);
    const body = document.createElement("div");
    body.className = "priority-tile-body";
    const icon = document.createElement("span");
    icon.className = "priority-tile-icon";
    icon.append(createPanelGameIcon(kind, priorityIcons[kind] || "🧩"));
    icon.setAttribute("aria-hidden", "true");
    const name = document.createElement("span");
    name.className = "priority-tile-name";
    name.textContent = priorityNames[kind];
    body.append(icon, name);
    row.append(head, body);
    input.addEventListener("change", renderGroupPriorities);
    row.addEventListener("dragstart", event => {
      if (event.target === input) { event.preventDefault(); return; }
      draggingPriorityKind = kind;
      row.classList.add("priority-dragging");
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", kind);
      }
    });
    row.addEventListener("dragover", event => {
      if (!draggingPriorityKind || draggingPriorityKind === kind) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      row.classList.add("priority-drop-target");
    });
    row.addEventListener("dragleave", () => row.classList.remove("priority-drop-target"));
    row.addEventListener("drop", event => {
      event.preventDefault();
      row.classList.remove("priority-drop-target");
      const dragged = draggingPriorityKind || event.dataTransfer?.getData("text/plain");
      if (!dragged || dragged === kind) return;
      movePriorityKind(dragged, kinds.indexOf(kind));
    });
    row.addEventListener("dragend", () => {
      draggingPriorityKind = null;
      for (const item of priorityRows.values())
        item.row.classList.remove("priority-dragging", "priority-drop-target");
    });
    row.addEventListener("keydown", event => {
      if (event.target === input) return;
      const idx = kinds.indexOf(kind);
      if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        event.preventDefault(); movePriorityKind(kind, idx - 1); row.focus();
      } else if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        event.preventDefault(); movePriorityKind(kind, idx + 1); row.focus();
      }
    });
    priorityRows.set(kind, { row, rank, input });
  }
  function renderGroupPriorities() {
    const query = (uiEl("priority-search")?.value || "").trim().toLowerCase();
    kinds.forEach((kind, index) => {
      const { row, rank, input } = priorityRows.get(kind);
      rank.textContent = `#${index + 1}`;
      const matchQuery = !query || priorityNames[kind].toLowerCase().includes(query) || kind.toLowerCase().includes(query);
      row.hidden = (priorityOnlyEnabled && !input.checked) || !matchQuery;
      row.classList.toggle("priority-off", !input.checked);
      priorityContainer.append(row);
    });
    uiEl("priority-count").textContent = `${[...priorityRows.values()].filter(item => item.input.checked).length}/${kinds.length} nhóm bật`;
  }
  uiEl("priority-search")?.addEventListener("input", renderGroupPriorities);
  uiEl("priority-filter").addEventListener("click", event => {
    priorityOnlyEnabled = !priorityOnlyEnabled;
    event.currentTarget.setAttribute("aria-pressed", String(priorityOnlyEnabled));
    event.currentTarget.textContent = priorityOnlyEnabled ? "Hiện tất cả" : "Chỉ hiện đang bật";
    renderGroupPriorities();
  });
  renderGroupPriorities();
  const PRESET_SEASONS = ["spring", "summer", "autumn", "winter"];
  const PRESET_SEASON_LABELS = { spring: "🌸 Xuân", summer: "☀️ Hè", autumn: "🍂 Thu", winter: "❄️ Đông" };
  const SLOT_FERT_OPTIONS = {
    crop: [["none", "—"], ["Sprout Mix", "Sprout"], ["Rapid Root", "Rapid"], ["Sproutroot Surprise", "Surprise"]],
    fruit: [["none", "—"], ["Fruitful Blend", "Fruitful"], ["Turbofruit Mix", "Turbo"]],
  };
  const seasonalView = { crop: "spring", fruit: "spring" };
  const seasonalManualPick = { crop: false, fruit: false };
  const seasonalLive = { crop: null, fruit: null };
  const seasonalPresets = { crop: {}, fruit: {} };
  for (const kind of ["crop", "fruit"]) {
    const legacySeeds = [1, 2, 3, 4].map(rank => {
      let v = savedSettings.controls?.[rank === 2 ? `${kind}-backup-seed` : `${kind}-priority-${rank}`];
      if (rank === 1 && !v) v = savedSettings.controls?.[`${kind}-seed`];
      if (kind === "fruit" && v === "Banana Seed") v = "Banana Plant";
      return typeof v === "string" && v ? v : "none";
    });
    const legacyFert = typeof savedSettings.controls?.[`${kind}-fertilizer`] === "string" ? savedSettings.controls[`${kind}-fertilizer`] : "none";
    const legacyAll = savedSettings.controls?.[`${kind}-fert-all`];
    const legacyFerts = [0, 1, 2, 3].map(i => (i === 0 || (kind === "crop" ? legacyAll !== false : legacyAll === true)) ? legacyFert : "none");
    for (const s of PRESET_SEASONS) {
      const saved = savedSettings.seasonalPresets?.[kind]?.[s];
      const seeds = Array.isArray(saved?.seeds) && saved.seeds.length === 4 ? saved.seeds.map(v => (kind === "fruit" && v === "Banana Seed" ? "Banana Plant" : String(v || "none"))) : [...legacySeeds];
      const ferts = Array.isArray(saved?.ferts) && saved.ferts.length === 4 ? saved.ferts.map(v => String(v || "none")) : [...legacyFerts];
      seasonalPresets[kind][s] = { seeds, ferts };
    }
  }
  for (const kind of ["crop", "fruit"]) {
    const source = uiEl(`${kind}-seed`);
    const backup = uiEl(`${kind}-backup-seed`);
    const backupLabel = backup.parentElement;
    source.parentElement.hidden = true;
    const group = document.createElement("div");
    group.className = "seed-priority-row";
    group.dataset.kind = kind;
    group.dataset.allowed = "[]";
    for (let rank = 1; rank <= 4; rank++) {
      const cell = document.createElement("div");
      cell.className = "seed-priority-cell";
      const label = document.createElement("label");
      label.textContent = `${rank}`;
      const select = rank === 2 ? backup : document.createElement("select");
      select.id = rank === 2 ? `${kind}-backup-seed` : `${kind}-priority-${rank}`;
      select.replaceChildren(new Option("Không dùng", "none"),
        ...[...source.options].map(option => option.cloneNode(true)));
      if (rank === 1) select.value = source.value;
      label.append(select);
      const fertSelect = document.createElement("select");
      fertSelect.id = `${kind}-fert-${rank}`;
      fertSelect.className = "slot-fert-select";
      fertSelect.dataset.uiOnly = "true";
      fertSelect.title = `Phân bón cho Ô ${rank}`;
      for (const [val, txt] of SLOT_FERT_OPTIONS[kind]) fertSelect.add(new Option(txt, val));
      cell.append(label, fertSelect);
      group.append(cell);
    }
    backupLabel.remove();
    const oldLabel = uiEl(`${kind}-fertilizer`).parentElement;
    source.closest("details.section-group").insertBefore(group, oldLabel);
    const seedStatus = document.createElement("small");
    seedStatus.id = `${kind}-seed-status`;
    seedStatus.textContent = "Đang đọc số hạt trong kho…";
    group.after(seedStatus);
  }
  const settingsControls = [...ui.querySelectorAll("input:not([data-ui-only]),textarea:not([data-ui-only]),select:not([data-ui-only])")];
  const powerSkillSelections = Object.fromEntries(SUPPORTED_POWER_SKILLS.map(name => {
    const saved = savedSettings.powerSkills?.[name];
    return [name, typeof saved === "boolean" ? saved : DEFAULT_ENABLED_POWER_SKILLS.has(name)];
  }));
  const DELIVERY_TICKET_NPCS = ["pumpkin' pete", "bert", "finley", "raven", "miranda", "finn", "pharaoh", "cornwell", "timmy", "tywin", "jester"];
  const DELIVERY_COIN_NPCS = ["peggy", "blacksmith", "betty", "corale", "tango", "old salty", "victoria"];
  const DELIVERY_SFL_NPCS = ["grimbly", "grimtooth", "grubnuk", "gambit", "gordo", "guria"];
  const DELIVERY_ALL_NPCS = [...DELIVERY_TICKET_NPCS, ...DELIVERY_COIN_NPCS, ...DELIVERY_SFL_NPCS];
  let deliveryFilter = "all";
  const deliveryDisabledNpcs = new Set(Array.isArray(savedSettings.deliveryDisabledNpcs)
    ? savedSettings.deliveryDisabledNpcs.map(name => String(name).toLowerCase()) : []);
  const settingName = input => input.type === "checkbox" && input.dataset.kind ? `kind:${input.dataset.kind}` : input.id;
  for (const input of settingsControls) {
    let value = savedSettings.controls?.[settingName(input)] ?? savedSettings.controls?.[input.id] ?? savedSettings.controls?.[{ "priority-salt": "auto-salt", "priority-hen": "auto-hen", "priority-honey": "auto-honey" }[input.id]] ?? (input.id === "grow-interval"
      ? savedSettings.controls?.["crop-plant-interval"] ?? savedSettings.controls?.["fruit-harvest-interval"]
      : input.id === "harvest-interval"
        ? String(Math.max(Number(savedSettings.controls?.["crop-harvest-interval"] || savedSettings.controls?.["grow-interval"] || 1500),
          Number(savedSettings.controls?.["fruit-harvest-interval"] || savedSettings.controls?.["grow-interval"] || 1500))) : input.id.endsWith("-priority-1")
          ? savedSettings.controls?.[input.id.replace("-priority-1", "-seed")] : undefined);
    if (input.id.startsWith("fruit-") && value === "Banana Seed") value = "Banana Plant";
    if (input.type === "checkbox") {
      if (typeof value === "boolean") input.checked = value;
    } else if (input.id === "social-farms") {
      if (typeof value === "string") input.value = value.trim().split(/[\s,;]+/).filter(Boolean).join("\n");
    } else if (input.id === "gift-target-farm") {
      const cleaned = typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
      input.value = /^\d+$/.test(cleaned) && Number(cleaned) > 0 && Number.isSafeInteger(Number(cleaned)) ? cleaned : "";
    } else if (input.id === "delivery-blacklist") {
      if (typeof value === "string") input.value = value;
    } else if (input.id === "delivery-max-coins") {
      input.value = typeof value === "string" && value.trim() && Number.isFinite(Number(value))
        ? String(Math.min(10000000, Math.max(0, Math.floor(Number(value))))) : "0";
    } else if (input.id === "delivery-coins-per-flower") {
      input.value = typeof value === "string" && value.trim() && Number.isFinite(Number(value))
        ? String(Math.min(1000000, Math.max(1, Math.floor(Number(value))))) : "320";
    } else if (input.id === "delivery-max-ticket-cost") {
      input.value = typeof value === "string" && value.trim() && Number.isFinite(Number(value))
        ? String(Math.min(100, Math.max(0, Number(value)))) : "0.5";
    } else if (input.id === "hen-bounty-max-diff") {
      input.value = typeof value === "string" && value.trim() && Number.isFinite(Number(value))
        ? String(Math.min(15, Math.max(0, Math.floor(Number(value))))) : "2";
    } else if (input.id.startsWith("flower-quantity-")) {
      input.value = typeof value === "string" && value.trim() && Number.isFinite(Number(value))
        ? String(Math.min(9999, Math.max(0, Math.floor(Number(value))))) : "";
    } else if (input.tagName === "SELECT") {
      if (input.dataset.food && typeof value === "string" && value !== "none" &&
        ![...input.options].some(option => option.value === value))
        input.add(new Option(value, value));
      if (input.id.startsWith("salt-fish-") && typeof value === "string" && SALT_FISH_LEGACY_MAP[value])
        value = SALT_FISH_LEGACY_MAP[value];
      if ([...input.options].some(option => option.value === value)) input.value = value;
    } else if (/^(axe|pickaxe|salt-rake)-buy-amount$/.test(input.id) && String(value).trim().toLowerCase() === "max") {
      input.value = "max";
    } else if (/^(firepit|kitchen|bakery|deli|smoothie|fishmarket|crafting|ferm)-amount-\d$/.test(input.id) || input.id === "refined-salt-amount") {
      const cap = (input.id.startsWith("crafting-") || input.id.startsWith("ferm-") || input.id === "refined-salt-amount") ? 9999 : 1000;
      input.value = typeof value === "string" && value.trim() && Number.isFinite(Number(value))
        ? String(Math.min(cap, Math.max(0, Math.floor(Number(value))))) : "";
    } else if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) {
      const min = Number(input.min || 10), max = Number(input.max || 60000);
      input.value = String(Math.min(max, Math.max(min, Math.floor(Number(value)))));
    }
    if (input.type === "checkbox" && input.dataset.kind) enabled[input.dataset.kind] = input.checked;
  }
  const prioritySection = uiEl("priority-section");
  for (const [kind, id] of [["hen", "auto-hen"], ["pet", "auto-pet"], ["honey", "auto-honey"], ["salt", "auto-salt"], ["crafting", "auto-crafting"], ["delivery", "auto-delivery"], ["saltNode", "auto-salt-node"], ["firepit", "auto-firepit"], ["kitchen", "auto-kitchen"], ["bakery", "auto-bakery"], ["deli", "auto-deli"], ["smoothie", "auto-smoothie"], ["fishmarket", "auto-fishmarket"]]) {
    const control = ui.getElementById(id), mirror = priorityRows.get(kind).input;
    control.checked = mirror.checked;
    control.addEventListener("change", () => {
      mirror.checked = control.checked;
      enabled[kind] = control.checked;
      renderGroupPriorities();
    });
    mirror.addEventListener("change", () => { control.checked = mirror.checked; });
  }
  renderGroupPriorities();
  prioritySection.open = savedSettings.priorityExpanded === true;
  const stoneSection = uiEl("stone-settings");
  stoneSection.open = savedSettings.stoneExpanded === true;
  for (const suffix of ["clicks", "interval"]) {
    if (savedSettings.controls?.[`stone-${suffix}`] === undefined)
      uiEl(`stone-${suffix}`).value = uiEl(`mining-${suffix}`).value;
  }
  const settingsGroups = [...ui.querySelectorAll("details.section-group:not(#priority-section):not(#stone-settings)")];
  settingsGroups.forEach((group, index) => {
    const expanded = savedSettings.groupOpen?.[group.id] ?? savedSettings.groups?.[index];
    if (typeof expanded === "boolean") group.open = expanded;
  });
  if (uiEl("power").checked)
    uiEl("power-status").textContent = "Power Skills: đã bật, chờ thông báo.";

  function saveSettings() {
    const controls = {};
    for (const input of settingsControls) {
      if (input.id.startsWith("flower-quantity-")) {
        controls[input.id] = input.value.trim();
        continue;
      }
      if (/^(firepit|kitchen|bakery|deli|smoothie|fishmarket|crafting|ferm)-amount-\d$/.test(input.id) || input.id === "refined-salt-amount") {
        controls[input.id] = input.value.trim();
        continue;
      }
      if (input.id === "social-farms" || input.id === "delivery-blacklist") {
        controls[input.id] = input.value;
        continue;
      }
      if (input.id === "gift-target-farm") {
        const raw = input.value.trim();
        if (raw === "") {
          controls[input.id] = "";
        } else if (/^\d+$/.test(raw) && Number(raw) > 0 && Number.isSafeInteger(Number(raw))) {
          controls[input.id] = raw;
        } else {
          controls[input.id] = savedSettings.controls?.[input.id] ?? "";
        }
        continue;
      }
      if (/^(axe|pickaxe|salt-rake)-buy-amount$/.test(input.id) && input.value.trim().toLowerCase() === "max") {
        controls[settingName(input)] = "max";
        continue;
      }
      if (input.type !== "checkbox" && input.tagName !== "SELECT" &&
        (!input.value.trim() || !Number.isFinite(Number(input.value)))) {
        controls[settingName(input)] = savedSettings.controls?.[settingName(input)];
        continue;
      }
      controls[settingName(input)] = input.type === "checkbox" ? input.checked : input.value;
      if (input.id === "auto-close-dialog" && autoCloseBeforePower !== null)
        controls[input.id] = autoCloseBeforePower;
    }
    savedSettings = { ...savedSettings, controls, kindOrder: [...kinds], stoneExpanded: stoneSection.open, priorityExpanded: prioritySection.open, groups: settingsGroups.map(group => group.open),
      groupOpen: Object.fromEntries([...ui.querySelectorAll("details.panel-card[id]")].map(group => [group.id, group.open])),
      uiTab: ui.querySelector(".panel-nav button[aria-pressed=true]")?.dataset.tab || savedSettings.uiTab || "farm",
      minimized: isMinimized, panelWide: isWide, powerSkills: { ...powerSkillSelections },
      deliveryDisabledNpcs: [...deliveryDisabledNpcs],
      seasonalPresets: JSON.parse(JSON.stringify(seasonalPresets)) };
    try { localStorage.setItem(settingsKey, JSON.stringify(savedSettings)); }
    catch { console.warn("[AutoBot] Không lưu được thiết lập: bộ nhớ trình duyệt không khả dụng."); }
    if (uiInitComplete && typeof syncPanelTabDots === "function") syncPanelTabDots();
    if (uiInitComplete && typeof syncCardBadges === "function") syncCardBadges();
  }

  let uiInitComplete = false;
  let seedInventory = null, seedBadgesDirty = false;
  const minimizeBtn = uiEl("minimize-btn");
  const miniToggleBtn = uiEl("mini-toggle-btn");
  const widthBtn = uiEl("width-btn");
  const panelContent = uiEl("panel-content");
  let isMinimized = savedSettings.minimized === true;
  let isWide = savedSettings.panelWide === true;
  function flushVisiblePanelUI() {
    if (!uiInitComplete || document.hidden || isMinimized) return;
    if (typeof flushSeedBadges === "function") flushSeedBadges();
    const activeTab = ui.querySelector(".panel-nav button[aria-pressed=true]")?.dataset.tab;
    if (activeTab === "delivery" && typeof renderDeliveryOrders === "function" && renderDeliveryOrders._lastGame)
      renderDeliveryOrders(renderDeliveryOrders._lastGame, Date.now(), true);
    if (activeTab === "craft" && typeof syncCraftingOptions === "function" && syncCraftingOptions._lastGame)
      syncCraftingOptions(syncCraftingOptions._lastGame, true);
    if (activeTab === "mining" && typeof syncSaltNodeStatus === "function" && syncSaltNodeStatus._lastGame)
      syncSaltNodeStatus(syncSaltNodeStatus._lastGame, true);
    if (activeTab === "settings" && typeof renderPowerSkills === "function")
      renderPowerSkills(renderPowerSkills._lastSkills || [], renderPowerSkills._lastGame || null, true);
  }
  function renderMinimized() {
    panelContent.style.display = isMinimized ? "none" : "block";
    host.toggleAttribute("data-collapsed", isMinimized);
    minimizeBtn.textContent = isMinimized ? "+" : "−";
    minimizeBtn.setAttribute("aria-expanded", String(!isMinimized));
    minimizeBtn.setAttribute("aria-label", isMinimized ? "Mở rộng bảng" : "Thu nhỏ bảng");
    if (!isMinimized) flushVisiblePanelUI();
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) flushVisiblePanelUI(); });
  function renderWide() {
    host.toggleAttribute("data-wide", isWide);
    if (widthBtn) {
      widthBtn.textContent = isWide ? "⇥" : "↔";
      widthBtn.title = isWide ? "Thu gọn bảng (320px)" : "Mở rộng bảng (400px)";
      widthBtn.setAttribute("aria-pressed", String(isWide));
      widthBtn.setAttribute("aria-label", widthBtn.title);
    }
  }
  renderMinimized();
  renderWide();
  minimizeBtn.addEventListener("click", () => {
    isMinimized = !isMinimized;
    renderMinimized();
    saveSettings();
  });
  miniToggleBtn?.addEventListener("click", () => {
    (running || autoStartPending ? uiEl("stop") : uiEl("start"))?.click();
  });
  widthBtn?.addEventListener("click", () => {
    isWide = !isWide;
    renderWide();
    if (typeof movePanel === "function") {
      const rect = host.getBoundingClientRect();
      movePanel(rect.left, rect.top);
      savePanelPosition();
    }
    saveSettings();
  });
  ui.addEventListener("input", saveSettings);
  ui.addEventListener("change", saveSettings);
  const socialStorage = ui.getElementById("social-farms");
  const socialRows = ui.getElementById("social-farm-rows");
  const socialMeta = ui.getElementById("social-list-meta");
  function parseSocialRowToken(raw = "") {
    const match = String(raw).trim().match(/^([^:]*?)(?::(hc|ch|h|c|-))?$/);
    if (!match) return { id: String(raw).trim(), help: true, cheer: true };
    const flags = match[2];
    return {
      id: match[1].trim(),
      help: flags ? flags.includes("h") : true,
      cheer: flags ? flags.includes("c") : true,
    };
  }
  function renderSocialMeta() {
    const gHelp = uiEl("social-help").checked, gCheer = uiEl("social-cheer").checked;
    const limit = Math.min(100, Math.max(1, Math.floor(Number(uiEl("social-limit").value) || 5)));
    const seen = new Set();
    let activeOrder = 0, runCount = 0, helpCount = 0, cheerCount = 0, totalValid = 0;
    for (const row of socialRows.querySelectorAll(".social-farm-row")) {
      const idxEl = row.querySelector(".social-row-idx");
      const raw = row.querySelector('input[type="text"]').value.trim();
      const h = row.querySelector('input[data-role="help"]').checked;
      const c = row.querySelector('input[data-role="cheer"]').checked;
      row.classList.remove("is-muted", "is-over-limit", "is-invalid");
      if (!raw) { idxEl.textContent = "·"; continue; }
      const num = Number(raw);
      if (!/^\d+$/.test(raw) || !Number.isSafeInteger(num) || num <= 0) {
        row.classList.add("is-invalid"); idxEl.textContent = "!"; idxEl.title = "Farm ID không hợp lệ"; continue;
      }
      if (seen.has(num)) {
        row.classList.add("is-muted"); idxEl.textContent = "≡"; idxEl.title = "Trùng Farm ID ở dòng trên (sẽ bỏ qua)"; continue;
      }
      seen.add(num);
      totalValid++;
      const effH = gHelp && h, effC = gCheer && c;
      if (!effH && !effC) {
        row.classList.add("is-muted"); idxEl.textContent = "—"; idxEl.title = "Đang tắt cả Giúp & Cheers (bỏ qua)"; continue;
      }
      activeOrder++;
      if (activeOrder > limit) {
        row.classList.add("is-over-limit"); idxEl.textContent = `>${limit}`; idxEl.title = `Vượt giới hạn ${limit} farm/đợt`; continue;
      }
      runCount++;
      if (effH) helpCount++;
      if (effC) cheerCount++;
      idxEl.textContent = String(activeOrder);
      idxEl.title = `Chạy thứ #${activeOrder} trong đợt`;
    }
    if (socialMeta) {
      socialMeta.textContent = !totalValid
        ? "Chưa có Farm ID"
        : `${runCount}/${totalValid} farm sẽ chạy · 🤝 ${helpCount} · 📣 ${cheerCount}`;
    }
  }
  function saveSocialRows() {
    socialStorage.value = [...socialRows.querySelectorAll(".social-farm-row")].map(row => {
      const id = row.querySelector('input[type="text"]').value.trim();
      if (!id) return "";
      const h = row.querySelector('input[data-role="help"]').checked;
      const c = row.querySelector('input[data-role="cheer"]').checked;
      const flags = (h ? "h" : "") + (c ? "c" : "") || "-";
      return `${id}:${flags}`;
    }).filter(Boolean).join("\n");
    renderSocialMeta();
    saveSettings();
  }
  function addSocialRow(value = "", afterRow = null) {
    const parsed = parseSocialRowToken(value);
    const row = document.createElement("div");
    row.className = "social-farm-row";
    const idx = document.createElement("span");
    idx.className = "social-row-idx"; idx.textContent = "·";
    const input = document.createElement("input");
    input.type = "text"; input.inputMode = "numeric"; input.placeholder = "Nhập Farm ID";
    input.setAttribute("aria-label", "Farm ID"); input.value = parsed.id;
    const mkFlag = (role, icon, title, checked) => {
      const lbl = document.createElement("label");
      lbl.className = "social-farm-flag"; lbl.dataset.role = role; lbl.title = title;
      const cb = document.createElement("input");
      cb.type = "checkbox"; cb.dataset.role = role; cb.dataset.uiOnly = "true"; cb.checked = checked;
      cb.setAttribute("aria-label", title);
      cb.addEventListener("change", saveSocialRows);
      const sp = document.createElement("span");
      sp.setAttribute("aria-hidden", "true"); sp.textContent = icon;
      lbl.append(cb, sp);
      return lbl;
    };
    const helpFlag = mkFlag("help", "🤝", "Dọn rác, dự án và thăm pet", parsed.help);
    const cheerFlag = mkFlag("cheer", "📣", "Tặng Cheers", parsed.cheer);
    input.addEventListener("input", () => {
      const parts = input.value.trim().split(/[\s,;]+/).filter(Boolean);
      if (parts.length > 1) {
        const curH = helpFlag.querySelector("input").checked;
        const curC = cheerFlag.querySelector("input").checked;
        const defFlags = (curH ? "h" : "") + (curC ? "c" : "") || "-";
        const first = parseSocialRowToken(parts[0]);
        input.value = first.id;
        if (parts[0].includes(":")) {
          helpFlag.querySelector("input").checked = first.help;
          cheerFlag.querySelector("input").checked = first.cheer;
        }
        let anchor = row;
        for (const token of parts.slice(1)) {
          const nextInput = addSocialRow(token.includes(":") ? token : `${token}:${defFlags}`, anchor);
          anchor = nextInput.closest(".social-farm-row");
        }
      }
      saveSocialRows();
    });
    const remove = document.createElement("button");
    remove.type = "button"; remove.textContent = "×"; remove.title = "Xóa farm"; remove.setAttribute("aria-label", "Xóa farm");
    remove.addEventListener("click", () => { row.remove(); if (!socialRows.children.length) addSocialRow(); saveSocialRows(); });
    row.append(idx, input, helpFlag, cheerFlag, remove);
    if (afterRow) afterRow.after(row); else socialRows.append(row);
    return input;
  }
  const initialFarmIDs = socialStorage.value.trim().split(/[\s,;]+/).filter(Boolean);
  for (const id of initialFarmIDs.length ? initialFarmIDs : [""]) addSocialRow(id);
  renderSocialMeta();
  ui.getElementById("social-add-farm").addEventListener("click", () => { const inp = addSocialRow(); renderSocialMeta(); inp.focus(); });
  for (const id of ["social-help", "social-cheer", "social-limit"]) {
    ui.getElementById(id).addEventListener("change", renderSocialMeta);
    ui.getElementById(id).addEventListener("input", renderSocialMeta);
  }
  for (const btn of ui.querySelectorAll(".social-col-btn")) {
    btn.addEventListener("click", () => {
      const role = btn.dataset.role;
      const boxes = [...socialRows.querySelectorAll(`.social-farm-row input[data-role="${role}"]`)];
      if (!boxes.length) return;
      const nextChecked = boxes.some(cb => !cb.checked);
      for (const cb of boxes) cb.checked = nextChecked;
      saveSocialRows();
    });
  }
  settingsGroups.forEach(group => group.addEventListener("toggle", saveSettings));
  prioritySection.addEventListener("toggle", saveSettings);
  stoneSection.addEventListener("toggle", saveSettings);

  const ITEM_ICONS = {"Turbofruit Mix": "data:image/webp;base64,UklGRpAAAABXRUJQVlA4TIMAAAAvD0ACEEegJgDQhDTUICXF9JX5GqmNZIN6/Rf2QagCISWIiDYgfOlezSsmidr8BwAYSSfytmZyK1i/DpvAKLbtJm/19y8OQnOAgTQD/OzpOAAL33cGDxH9nwBgNRMA60TugrUMdOGUkgfPoOeTB7qg75oHMqiseTZbVNbaVCna5PP7BQA=", "Sprout Mix": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAICAYAAADA+m62AAAAAXNSR0IArs4c6QAAAKtJREFUGJVtkLEKglAYhb8b2dLWEkJLlxLa0iVcbGzsYXwOHyoXadExqNAluGjQpgQOtngvCZ7x45z/5xxBrzDwO0YUxYkAENq029oUhwW2NwdApTXr64fbQxHFiZiGgd+dT3sAvt4MgKzNcT2J87Zw5BKgm+gX97wE4PJ64lpywACMsU9yXG3I2nzAjLGpFE2lUGkNgGtJVFobPrhYlLUpoQOaDVqPTfM/0Q81AUYm90CvAwAAAABJRU5ErkJggg==", "Blueberry Seed": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAkAAAAJAgMAAACd/+6DAAAADFBMVEUAAAAaYc0RTYkDl92BEBmNAAAAAXRSTlMAQObYZgAAAB9JREFUCNdjYFrAwMD9g4FBN46BYWt4AwwD+WBxkDwAo38JBSnOMAkAAAAASUVORK5CYII=", "Apple Seed": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAkAAAAJAgMAAACd/+6DAAAACVBMVEUAAADpQUqyKDcAKEvxAAAAAXRSTlMAQObYZgAAACtJREFUCNdj4GpgYFBNYGCYGcHAMC2MgWHq1AYG1dQGBs7IBgamUKDkKgYAiqUIBE1ZIjIAAAAASUVORK5CYII=", "Banana Seed": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAMAAAC67D+PAAAAAXNSR0IArs4c6QAAABhQTFRFAAAAwoVp5KZyuG9QY8dNJlxCTadvPolIBHEHkwAAAAh0Uk5TAP/////////VylQyAAAAL0lEQVQImWNgwA7Y2NigBDsLCwsbG5BgZ2AFkSA+KwMDKysrOzuQgCiH0ahMDAAAMG0Ax0M6L2sAAAAASUVORK5CYII=", "Rapid Root": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAICAYAAADA+m62AAAAAXNSR0IArs4c6QAAALVJREFUGJVtkKEOglAYhT8cDYsEmJtFN9k0aWRXqSZn4U18Dt6EZjGjd0SbbrJpZBCgiMWAAXXejRPPvrP/P0fjo63n1rQoiGINQPtCk3GfQ29BJQQAhpQsyyOXJCWIYk3fem69Wc0A2E8bKMxNfCFwzgnOyAaoO98T11sGwO70wLcKxQP4gZ8k63mXMDcVD0AHeOZp81cpqYTAtwoMKXm+UhUEuGcVDJoS/97QNlBat03zP9EbgCg9q6elC/4AAAAASUVORK5CYII=", "Orange Seed": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAkAAAAJBAMAAAASvxsjAAAAD1BMVEUAAAD+rjT143v+52H/8Z0Uh7ElAAAAAXRSTlMAQObYZgAAADJJREFUCNdjYBAUZGBgYDQ2FmBgEDZSNgSSSkpADpBUAZJGQBIoq+QCknZxBCkVFGAAAHIiBFdUjbgHAAAAAElFTkSuQmCC", "Tomato Seed": "data:image/webp;base64,UklGRkYAAABXRUJQVlA4TDkAAAAvBUABEB+gkG0EODSg+zhOIEAYEOD/Q5tAIMVD7NH8B+SrNoFCAECb/pULssENIZOI/seDo+vvq4MA", "Fruitful Blend": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAICAYAAADA+m62AAAAAXNSR0IArs4c6QAAALVJREFUGJVt0LFqwmAUhuEnwaHgItIQMqUVW+jWKeDi2rEX43V4Uy5CbkBopa1T+GsJLjab6RKLAb/x5T2cc75Il8V81rqS5WodQXSWnh4yt19HRToGZaj93A1t3ivL1ToaLOaz9vXlGUybAzjt9oo8sZ2MPE5SaOPzirePAA7bSpwnPQb/YjdpNM2cdvsegwH8flfdXY0iHYvzRBlqN0nTF+EzHGViZahdsvt0qPf1tWouK/oDwkw9oii9HTMAAAAASUVORK5CYII="}; // Embedded game icons.
  const FRUIT_ICON_BASE = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/fruit";
  ITEM_ICONS["Banana Plant"] = ITEM_ICONS["Banana Seed"];
  ITEM_ICONS["Lemon Seed"] = `${FRUIT_ICON_BASE}/lemon/lemonSeed.webp`;
  ITEM_ICONS["Celestine Seed"] = `${FRUIT_ICON_BASE}/celestine/celestine_seed.webp`;
  ITEM_ICONS["Lunara Seed"] = `${FRUIT_ICON_BASE}/lunara/lunara_seed.webp`;
  ITEM_ICONS["Duskberry Seed"] = `${FRUIT_ICON_BASE}/duskberry/duskberry_seed.webp`;
  ITEM_ICONS["Sproutroot Surprise"] = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/icons/sproutroot_surprise.webp";
  const priorityRenderers = new Map();
  const seedCountFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
  function updateSeedCount(badge) {
    const count = seedInventory ? Math.max(0, Math.floor(Number(seedInventory[badge.dataset.seedCount] || 0))) : null;
    const text = count === null ? "…" : seedCountFormat.format(count);
    if (badge.textContent !== text) badge.textContent = text;
    badge.title = count === null ? "Chưa đọc được kho" : `Còn ${text} trong kho`;
    badge.classList.toggle("empty", count === 0);
  }
  function seedCountBadge(seed) {
    const badge = document.createElement("span");
    badge.className = "seed-count";
    badge.dataset.seedCount = seed;
    updateSeedCount(badge);
    return badge;
  }
  function flushSeedBadges() {
    if (!seedBadgesDirty || !seedInventory) return;
    seedBadgesDirty = false;
    for (const badge of ui.querySelectorAll("[data-seed-count]")) updateSeedCount(badge);
  }
  function syncSeedInventory(game, force = false) {
    const next = game.inventory || null;
    if (!force && next === seedInventory && !seedBadgesDirty) return;
    seedInventory = next;
    if (!force && (document.hidden || isMinimized)) {
      seedBadgesDirty = true;
      return;
    }
    seedBadgesDirty = false;
    for (const badge of ui.querySelectorAll("[data-seed-count]")) updateSeedCount(badge);
  }
  function positionPickerPopover(picker, list) {
    if (!picker.open) {
      picker.classList.remove("open-up");
      list.style.maxHeight = "";
      return;
    }
    const container = uiEl("panel-content");
    if (!container) return;
    const anchor = picker.closest("#flower-plan,#ferm-plan,#fish-salt-plan,[id$='-plan-grid'],.seed-priority-row,.flower-choices") || picker;
    const cRect = container.getBoundingClientRect();
    const aRect = anchor.getBoundingClientRect();
    const spaceBelow = cRect.bottom - aRect.bottom;
    const spaceAbove = aRect.top - cRect.top;
    if (shouldOpenPickerUp(spaceBelow, spaceAbove, 200)) {
      picker.classList.add("open-up");
      list.style.maxHeight = `${Math.max(130, Math.min(240, Math.floor(spaceAbove - 10)))}px`;
    } else {
      picker.classList.remove("open-up");
      list.style.maxHeight = `${Math.max(150, Math.min(240, Math.floor(Math.max(spaceBelow, 160) - 10)))}px`;
      requestAnimationFrame(() => {
        if (picker.open && typeof list.scrollIntoView === "function") list.scrollIntoView({ block: "nearest" });
      });
    }
  }
  function createItemPicker(id, title) {
    const select = uiEl(`${id}`);
    const flowerTarget = id.startsWith("flower-target-");
    const saltFish = id.startsWith("salt-fish-");
    const fermRecipe = id.startsWith("ferm-recipe-");
    const craftingRecipe = id.startsWith("crafting-recipe-");
    const flowerPicker = id === "flower-seed" || id === "flower-crossbreed";
    const slotFert = /^(crop|fruit)-fert-\d+$/.test(id);
    const fertilizerPicker = id === "crop-fertilizer" || id === "fruit-fertilizer" || slotFert;
    const priorityGroup = slotFert ? null : select.closest(".seed-priority-row");
    select.hidden = true;
    const picker = document.createElement("details");
    picker.className = "item-picker";
    if (fertilizerPicker) picker.classList.add("fertilizer-picker");
    if (slotFert) picker.classList.add("slot-fert-picker");
    picker.id = `${id}-picker`;
    const summary = document.createElement("summary");
    summary.setAttribute("aria-label", title);
    const current = document.createElement("span");
    current.className = "item-current";
    summary.append(current);
    const list = document.createElement("div");
    list.className = "item-options";
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", title);
    picker.append(summary, list);
    if (slotFert) {
      select.after(picker);
    } else if (flowerTarget || saltFish || fermRecipe || craftingRecipe || select.dataset.food) {
      const cell = document.createElement("div");
      cell.style.minWidth = "0";
      select.before(cell); cell.append(select, picker);
      if (flowerTarget || saltFish || fermRecipe || craftingRecipe) picker.classList.add("flower-target-picker");
      if (saltFish || fermRecipe || craftingRecipe) picker.classList.add("salt-fish-picker");
    } else if (id.startsWith("flower-")) {
      const label = select.parentElement, field = document.createElement("div"), caption = document.createElement("span");
      field.className = "field-card";
      caption.textContent = title;
      caption.style.cssText = "font-size:10px;color:var(--muted)";
      label.before(field);
      field.append(caption, select, picker);
      label.remove();
    } else select.parentElement.after(picker);
    function content(value, label) {
      if (flowerTarget) {
        const icon = document.createElement(value === "none" ? "span" : "img");
        if (value === "none") icon.textContent = "—";
        else {
          const raw = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets";
          const slug = value.toLowerCase().replace(/'/g, "").replace(/[ -]+/g, "_");
          const urls = [`${raw}/flowers/${slug}.webp`, `${raw}/flowers/${slug}.png`];
          let idx = 0;
          icon.src = urls[0];
          icon.alt = "";
          icon.loading = "lazy";
          icon.addEventListener("error", () => {
            idx++;
            if (idx < urls.length) { icon.src = urls[idx]; return; }
            icon.hidden = true;
          });
        }
        const name = document.createElement("span"); name.textContent = label;
        return [icon, name];
      }
      if (craftingRecipe) {
        const icon = document.createElement(value === "none" ? "span" : "img");
        if (value === "none") icon.textContent = "🧰";
        else {
          const urls = craftingIcon(value);
          icon.src = urls[0];
          icon.alt = ""; icon.loading = "lazy";
          let idx = 0;
          icon.addEventListener("error", () => {
            idx++;
            if (idx < urls.length) { icon.src = urls[idx]; return; }
            const fallback = document.createElement("span");
            fallback.className = "item-no-icon";
            fallback.textContent = "🧰";
            icon.replaceWith(fallback);
          });
        }
        const name = document.createElement("span"); name.textContent = label;
        return [icon, name];
      }
      if (fermRecipe) {
        const src = fermentationIcon(value);
        const icon = document.createElement(src ? "img" : "span");
        if (!src) {
          icon.className = "item-no-icon";
          icon.textContent = "🧪";
        } else {
          icon.src = src;
          icon.alt = ""; icon.loading = "lazy";
          icon.addEventListener("error", () => {
            const fallback = document.createElement("span");
            fallback.className = "item-no-icon";
            fallback.textContent = "🧪";
            icon.replaceWith(fallback);
          }, { once: true });
        }
        const name = document.createElement("span"); name.textContent = label;
        return [icon, name];
      }
      if (saltFish) {
        const icon = document.createElement(value === "none" ? "span" : "img");
        if (value === "none") icon.textContent = "🐟";
        else {
          icon.src = `https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets/fish/${SALT_FISH_ICONS[value] || value.toLowerCase().replace(/ /g, "_")}.png`;
          icon.alt = ""; icon.loading = "lazy";
          icon.addEventListener("error", () => {
            const fallback = document.createElement("span");
            fallback.className = "item-no-icon";
            fallback.textContent = "🐟";
            icon.replaceWith(fallback);
          }, { once: true });
        }
        const name = document.createElement("span"); name.textContent = label;
        return [icon, name];
      }
      const cropName = value.replace(/ Seed$/, "");
      const cropBase = priorityGroup?.dataset.iconBase || "https://sunflower-land.com/game-assets/crops";
      const cropIcon = priorityGroup?.dataset.kind === "crop" && value !== "none"
        ? `${cropBase}/${cropName === "Broccoli" ? "brocolli" : cropName.toLowerCase().replace(/\s+/g, "_")}/seed.png` : "";
      let flowerIcon = "";
      if (flowerPicker && value && value !== "none") {
        const raw = "https://raw.githubusercontent.com/sunflower-land/sunflower-land/main/src/assets";
        const file = value.toLowerCase().replace(/ /g, "_");
        const crops = ["Sunflower", "Beetroot", "Cauliflower", "Parsnip", "Eggplant", "Radish", "Kale", "Rhubarb", "Pepper", "Onion", "Artichoke", "Barley"];
        if (["Apple", "Blueberry", "Banana"].includes(value)) flowerIcon = `${raw}/resources/${file}.png`;
        else if (crops.includes(value)) {
          const base = ui.querySelector('.seed-priority-row[data-kind="crop"]')?.dataset.iconBase || "https://sunflower-land.com/game-assets/crops";
          flowerIcon = `${base}/${file === "broccoli" ? "brocolli" : file}/crop.png`;
        } else flowerIcon = `${raw}/flowers/${file}.webp`;
      }
      const src = flowerIcon || ITEM_ICONS[value] || (select.dataset.food ? cookingIcon(value) : cropIcon);
      const fallbackText = select.dataset.food ? "🍲" : id === "flower-seed" ? "🌸" : id === "flower-crossbreed" ? "🌾" : ["Celestine Seed", "Lunara Seed", "Duskberry Seed"].includes(value) ? "🌕" : value === "Lemon Seed" ? "🍋" : "—";
      const icon = document.createElement(src ? "img" : "span");
      if (src) {
        icon.src = src; icon.alt = ""; icon.loading = "lazy";
        icon.addEventListener("error", () => {
          const fallback = document.createElement("span");
          fallback.className = "item-no-icon";
          fallback.textContent = fallbackText;
          fallback.setAttribute("aria-hidden", "true");
          icon.replaceWith(fallback);
        }, { once: true });
      } else {
        icon.className = "item-no-icon";
        icon.textContent = fallbackText;
        icon.setAttribute("aria-hidden", "true");
      }
      return [icon, document.createTextNode(label)];
    }
    function render() {
      summary.setAttribute("aria-disabled", String(select.disabled));
      if (select.disabled) picker.open = false;
      const selected = select.selectedOptions[0];
      current.replaceChildren(...content(select.value, selected?.textContent || title));
      if (slotFert) {
        const textNode = current.lastChild;
        if (textNode && textNode.nodeType === 3) {
          const sp = document.createElement("span");
          sp.textContent = select.value === "none" ? "Phân" : textNode.textContent;
          textNode.replaceWith(sp);
        }
        summary.title = select.value === "none" ? title : select.value;
      } else if ((flowerPicker || fertilizerPicker) && select.value && select.value !== "none") {
        current.append(seedCountBadge(select.value));
      }
      if (priorityGroup) {
        const name = document.createElement("span");
        name.className = "seed-short-name";
        name.textContent = select.value === "none" ? "Chọn hạt" : select.value.replace(/ (Seed|Plant)$/, "");
        current.lastChild.replaceWith(name);
        if (select.value && select.value !== "none") current.append(seedCountBadge(select.value));
        summary.title = selected?.textContent || title;
      }
      if (!picker.open) {
        if (list.childElementCount) list.replaceChildren();
        return;
      }
      const used = priorityGroup ? new Set([...priorityGroup.querySelectorAll("select")]
        .filter(other => other !== select).map(other => other.value)) : new Set();
      const allowed = priorityGroup ? JSON.parse(priorityGroup.dataset.allowed) : null;
      list.replaceChildren(...[...select.options].filter(option => option.value === "none" ||
        (!used.has(option.value) && (!allowed || allowed.includes(option.value)))).map(option => {
        const button = document.createElement("button");
        button.type = "button";
        const optLabel = slotFert ? (option.value === "none" ? "Không bón" : option.value) : option.textContent;
        button.title = optLabel;
        button.setAttribute("aria-pressed", String(option.value === select.value));
        button.append(...content(option.value, optLabel));
        if ((priorityGroup || flowerPicker || fertilizerPicker) && option.value && option.value !== "none") button.append(seedCountBadge(option.value));
        button.addEventListener("click", () => {
          select.value = option.value;
          select.dispatchEvent(new Event("change", { bubbles: true }));
          picker.open = false;
        });
        return button;
      }));
    }
    priorityRenderers.set(select, render);
    summary.addEventListener("click", event => { if (select.disabled) event.preventDefault(); });
    if (priorityGroup) {
      select.addEventListener("change", () => {
        for (const other of priorityGroup.querySelectorAll("select")) priorityRenderers.get(other)?.();
      });
      picker.addEventListener("toggle", () => {
        if (picker.open) {
          for (const other of ui.querySelectorAll("details.item-picker[open]")) if (other !== picker) other.open = false;
        }
        render();
        positionPickerPopover(picker, list);
      });
    } else {
      select.addEventListener("change", render);
      picker.addEventListener("toggle", () => {
        if (picker.open) {
          for (const other of ui.querySelectorAll("details.item-picker[open]")) if (other !== picker) other.open = false;
        }
        render();
        positionPickerPopover(picker, list);
      });
    }
    render();
  }
  ui.addEventListener("click", event => {
    if (event.target?.closest?.("details.item-picker")) return;
    for (const openPicker of ui.querySelectorAll("details.item-picker[open]")) openPicker.open = false;
  });
  for (const kind of ["crop", "fruit"]) {
    for (let rank = 1; rank <= 4; rank++) {
      createItemPicker(rank === 2 ? `${kind}-backup-seed` : `${kind}-priority-${rank}`,
        `Hạt ${kind} ưu tiên ${rank}`);
      createItemPicker(`${kind}-fert-${rank}`, `Phân bón ${kind} Ô ${rank}`);
    }
  }
  createItemPicker("crop-fertilizer", "Phân bón Crop");
  createItemPicker("fruit-fertilizer", "Phân bón Fruit");
  createItemPicker("flower-seed", "Chọn hạt hoa");
  createItemPicker("flower-crossbreed", "Chọn nguyên liệu lai");
  for (const rank of [1, 2, 3, 4]) createItemPicker(`flower-target-${rank}`, `Hoa ${rank}`);
  const flowerChoices = document.createElement("div");
  flowerChoices.className = "flower-choices";
  const flowerSeedField = ui.getElementById("flower-seed").parentElement;
  flowerSeedField.before(flowerChoices);
  flowerChoices.append(flowerSeedField, ui.getElementById("flower-crossbreed").parentElement);
  function syncFlowerManualControls() {
    const automatic = ui.getElementById("flower-mode").value === "best";
    const plan = ui.getElementById("flower-plan");
    plan.hidden = !automatic;
    plan.inert = !automatic;
    plan.style.opacity = automatic ? "1" : "0.45";
    for (const control of plan.querySelectorAll("input,select")) {
      control.disabled = !automatic;
      priorityRenderers.get(control)?.();
    }
    flowerChoices.hidden = automatic;
    for (const id of ["flower-seed", "flower-crossbreed"]) {
      const select = ui.getElementById(id);
      select.disabled = automatic || (id === "flower-seed" && ![...select.options].some(option => / Seed$/.test(option.value)));
      const picker = ui.getElementById(`${id}-picker`);
      picker.inert = select.disabled;
      picker.style.opacity = select.disabled ? "0.45" : "1";
      picker.title = automatic ? "Đang dùng công thức tự động; chọn Thủ công để chỉnh." : "";
      priorityRenderers.get(select)?.();
    }
  }
  ui.getElementById("flower-mode").addEventListener("change", syncFlowerManualControls);
  syncFlowerManualControls();
  for (let rank = 1; rank <= 4; rank++) createItemPicker(`salt-fish-${rank}`, `Chọn cá muối ${rank}`);
  function syncSaltFishControls() {
    const enabled = uiEl("auto-salt-fish").checked;
    for (let rank = 1; rank <= 4; rank++) {
      const select = uiEl(`salt-fish-${rank}`);
      const amount = uiEl(`salt-fish-amount-${rank}`);
      select.disabled = !enabled;
      amount.disabled = !enabled;
      priorityRenderers.get(select)?.();
      const picker = uiEl(`salt-fish-${rank}-picker`);
      picker.style.opacity = enabled ? "1" : "0.45";
      picker.title = enabled ? "" : "Bật Muối cá tự động để chọn cá.";
    }
  }
  uiEl("auto-salt-fish").addEventListener("change", syncSaltFishControls);
  syncSaltFishControls();
  for (let rank = 1; rank <= 4; rank++) createItemPicker(`ferm-recipe-${rank}`, `Chọn lên men ${rank}`);
  function syncFermControls() {
    const on = uiEl("auto-fermentation").checked;
    for (let rank = 1; rank <= 4; rank++) {
      const select = uiEl(`ferm-recipe-${rank}`);
      const amount = uiEl(`ferm-amount-${rank}`);
      select.disabled = !on;
      amount.disabled = !on;
      priorityRenderers.get(select)?.();
      const picker = uiEl(`ferm-recipe-${rank}-picker`);
      if (picker) {
        picker.style.opacity = on ? "1" : "0.45";
        picker.title = on ? "" : "Bật Fermentation Rack để chọn món lên men.";
      }
    }
  }
  uiEl("auto-fermentation").addEventListener("change", syncFermControls);
  syncFermControls();
  for (let rank = 1; rank <= 4; rank++) createItemPicker(`crafting-recipe-${rank}`, `Chọn món chế tạo ${rank}`);
  function syncCraftingControls() {
    const enabledQueue = uiEl("auto-crafting-queue").checked;
    for (let rank = 1; rank <= 4; rank++) {
      const select = uiEl(`crafting-recipe-${rank}`);
      const amount = uiEl(`crafting-amount-${rank}`);
      select.disabled = !enabledQueue;
      amount.disabled = !enabledQueue;
      priorityRenderers.get(select)?.();
      const picker = uiEl(`crafting-recipe-${rank}-picker`);
      if (picker) {
        picker.style.opacity = enabledQueue ? "1" : "0.45";
        picker.title = enabledQueue ? "" : "Bật Tự xếp hàng chờ để chọn công thức.";
      }
    }
  }
  uiEl("auto-crafting-queue").addEventListener("change", syncCraftingControls);
  syncCraftingControls();
  for (const kind of Object.keys(COOKING_BUILDINGS)) {
    for (let rank = 1; rank <= 4; rank++) {
      createItemPicker(`${kind}-food-${rank}`, `Chọn món ${COOKING_BUILDINGS[kind]} · Ô ${rank}`);
    }
  }
  const optionDescriptions = {
    "auto-buy-axe": ["🪓", "Tự mua rìu", "Mua theo số lượng bên dưới khi hết rìu"],
    "auto-buy-pickaxe": ["⛏", "Tự mua cuốc đào đá", "Mua theo số lượng bên dưới khi hết cuốc"],
    "auto-buy-salt-rake": ["🧹", "Tự mua Salt Rake", "Mua tại Workbench theo số lượng bên dưới khi hết"],
    "auto-daily-shipment": ["📦", "Daily Shipment (Free)", "Tự dùng gói Free mỗi ngày trước khi dùng 10 gem"],
    "auto-axe-restock": ["💎", "Restock Workbench (10 gem)", "Dùng 10 gem khi hết rìu và đã hết lượt Free trong ngày"],
    "buy-seed-crop": ["🌱", "Mua hạt Crop", "Tất cả hạt đúng mùa đang bán"],
    "buy-seed-fruit": ["🍎", "Mua hạt Fruit", "Tất cả hạt đúng mùa đang bán"],
    "buy-seed-flower": ["🌸", "Mua hạt Flower", "Tất cả hạt đúng mùa đang bán"],
    "auto-harvest-flower": ["✂️", "Thu hoạch hoa", "Tự thu khi hoa trên luống đã chín"],
    "auto-plant-flower": ["🌷", "Trồng hoa", "Tự trồng hoa trên luống trống"],
    power: ["⚡", "Tự dùng Power Skills", "Chỉ kiểm tra skill đã chọn khi hết hồi"],
    "auto-map-view": ["◎", "Tự căn giữa đảo", "Áp dụng mức zoom khi vào đảo"],
    "compost-bin": ["♧", "Compost Bin", "Thu phân rồi bắt đầu lượt ủ mới"],
    "compost-turbo": ["⚡", "Turbo Composter", "Thu phân rồi bắt đầu lượt ủ mới"],
    "compost-premium": ["✦", "Premium Composter", "Thu phân rồi bắt đầu lượt ủ mới"],
    "auto-next-seed": ["↦", "Đổi hạt theo ưu tiên", "Bật: ô 1 → 4 · Tắt: chỉ dùng ô 1"],
    "auto-recover": ["🛡️", "Tự phục hồi 24/7", "Cooldown 60s khi kẹt + tự reload an toàn khi treo >3 phút"],
    "auto-continue-disaster": ["☀", "Tiếp tục sự kiện", "Xử lý thông báo thời tiết và chuyển mùa"],
    "auto-close-dialog": ["×", "Tự đóng hộp thoại", "Bấm bên ngoài hoặc nút đóng"],
    "auto-daily-reward": ["🎁", "Auto Daily Reward", "Tự mở LetterBox nhận thưởng ngày mới sau 00:00 UTC (trễ 15–60s)"],
    "auto-reward-box": ["📦", "Tự nhận hộp quà / Airdrop", "Tự mở rương Airdrop rơi trên đảo và bấm trọn luồng popup hộp thưởng"],
    "auto-love-island": ["🏝️", "Tự động Love Island", "Tự canh lịch mở đảo, chơi Boulder/Kraken + Push/Buttons, đổi server đông & mở box ngay"],
    "auto-gift-claim": ["🎀", "Tự nhận quà chờ", "Tự mở nút hộp quà trên nút Chat, bấm Open gift và đóng ngay"],
    "auto-gift-send": ["💌", "Tự gửi quà VIP mỗi ngày", "Gửi 1 quà miễn phí/ngày UTC tới đúng Farm ID mutual đã nhập"],
    "auto-solve-captcha": ["🧩", "Tự giải CAPTCHA", "Rotate, Drag Crop & Jigsaw khi đang chạy"],
    "anti-ban-jitter": ["🎲", "Humanize Jitter ±20%", "Dao động ngẫu nhiên độ trễ thao tác để tránh nhịp cố định"],
    "anti-ban-break": ["☕", "Nghỉ giải lao định kỳ", "Tạm nghỉ theo chu kỳ Chạy / Nghỉ và đếm ngược trên trạng thái"],
    "auto-reload": ["↻", "Làm mới mỗi ngày", "07:00 · Giờ Việt Nam (UTC+7)"],
    "auto-giant-fruit": ["🍊", "Big Orange / Apple / Banana", "Tự nhận thưởng & làm mới bằng Coin"],
    "pet-wake": ["🐾", "Đánh thức / vuốt pet", "Nhận +10 EXP khi pet đang ngủ (mỗi 2 giờ)"],
    "pet-feed": ["🍖", "Cho pet ăn food", "Theo yêu cầu hàng ngày của pet và món đã chọn"],
    "pet-auto-cook": ["🍳", "Tự nấu món thiếu", "Gửi sang Fire Pit / Kitchen / Deli / Smoothie Shack"],
  };
  for (const [id, [icon, title, description]] of Object.entries(optionDescriptions)) {
    const input = ui.getElementById(id), label = input.closest("label");
    label.classList.add("option-card");
    const symbol = document.createElement("span");
    symbol.className = "option-icon";
    symbol.setAttribute("aria-hidden", "true");
    symbol.append(createPanelGameIcon(id, icon));
    const copy = document.createElement("span");
    copy.className = "option-copy";
    const name = document.createElement("b"), hint = document.createElement("small");
    name.textContent = title;
    hint.textContent = description;
    copy.append(name, hint);
    label.replaceChildren(symbol, copy, input);
  }
  function syncSeedSeasonUI(kind) {
    const season = seasonalView[kind];
    const preset = seasonalPresets[kind][season];
    const group = ui.querySelector(`.seed-priority-row[data-kind="${kind}"]`);
    if (group) {
      const allowed = kind === "crop" ? seasonalCropSeeds(season) : seasonalFruitSeeds({ season: { season } });
      group.dataset.allowed = JSON.stringify(allowed);
    }
    for (let rank = 1; rank <= 4; rank++) {
      const sel = ui.getElementById(rank === 2 ? `${kind}-backup-seed` : `${kind}-priority-${rank}`);
      const fert = ui.getElementById(`${kind}-fert-${rank}`);
      if (sel) {
        sel.value = [...sel.options].some(o => o.value === preset.seeds[rank - 1]) ? preset.seeds[rank - 1] : "none";
        priorityRenderers.get(sel)?.();
      }
      if (fert) {
        fert.value = [...fert.options].some(o => o.value === preset.ferts[rank - 1]) ? preset.ferts[rank - 1] : "none";
        priorityRenderers.get(fert)?.();
      }
    }
    const bar = ui.getElementById(`${kind}-season-bar`);
    if (bar) {
      for (const b of bar.querySelectorAll("button[data-season]")) {
        b.classList.toggle("active", b.dataset.season === season);
        b.classList.toggle("live", b.dataset.season === seasonalLive[kind]);
      }
    }
  }
  for (const kind of ["crop", "fruit"]) {
    const seeds = ui.querySelector(`.seed-priority-row[data-kind="${kind}"]`);
    const block = document.createElement("div");
    block.className = "seed-block";
    const caption = document.createElement("span");
    caption.className = "block-caption";
    caption.textContent = "HẠT GIỐNG & PHÂN BÓN THEO MÙA · Ô 1 → 4";
    const bar = document.createElement("div");
    bar.id = `${kind}-season-bar`;
    bar.className = "season-preset-bar";
    for (const s of PRESET_SEASONS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.season = s;
      btn.textContent = PRESET_SEASON_LABELS[s];
      btn.addEventListener("click", () => {
        seasonalView[kind] = s;
        seasonalManualPick[kind] = true;
        syncSeedSeasonUI(kind);
      });
      bar.append(btn);
    }
    seeds.before(block);
    block.append(caption, bar, seeds, ui.getElementById(`${kind}-seed-status`));
    for (let rank = 1; rank <= 4; rank++) {
      const sel = ui.getElementById(rank === 2 ? `${kind}-backup-seed` : `${kind}-priority-${rank}`);
      const fert = ui.getElementById(`${kind}-fert-${rank}`);
      sel?.addEventListener("change", () => {
        seasonalPresets[kind][seasonalView[kind]].seeds[rank - 1] = sel.value;
        saveSettings();
      });
      fert?.addEventListener("change", () => {
        seasonalPresets[kind][seasonalView[kind]].ferts[rank - 1] = fert.value;
        saveSettings();
      });
    }
    syncSeedSeasonUI(kind);
    const fertilizerLabel = ui.getElementById(`${kind}-fertilizer`).closest("label");
    const fertilizerPicker = fertilizerLabel.nextElementSibling;
    fertilizerLabel.hidden = true;
    if (fertilizerPicker?.classList.contains("item-picker")) fertilizerPicker.hidden = true;
  }
  for (const id of ["auto-hen", "auto-pet", "auto-honey", "auto-salt", "auto-crafting", "auto-firepit", "auto-kitchen", "auto-bakery", "auto-deli", "auto-smoothie", "auto-fishmarket"]) {
    const input = ui.getElementById(id);
    const label = input?.closest("label");
    if (!label) continue;
    label.classList.add("feature-switch");
    const span = document.createElement("span");
    span.textContent = label.textContent.trim();
    label.replaceChildren(span, input);
  }
  for (const [kind, cardId, labelText] of [
    ["wood", "wood-settings", "Bật Chặt cây"],
    ["stone", "stone-settings", "Bật Đào đá"],
    ["crop", "crop-settings", "Bật Trồng & thu Hoa màu"],
    ["fruit", "fruit-settings", "Bật Trồng & thu Trái cây"],
    ["flower", "seed-buy-settings", "Bật nhóm Hoa (Thu & Trồng)"],
    ["compost", "composter-settings", "Bật Ủ phân (Composter)"],
  ]) {
    const card = ui.getElementById(cardId);
    const mirror = priorityRows.get(kind)?.input;
    if (!card || !mirror) continue;
    const label = document.createElement("label");
    label.className = "feature-switch";
    const span = document.createElement("span");
    span.textContent = labelText;
    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.id = `toggle-${kind}`;
    toggle.dataset.uiOnly = "true";
    toggle.checked = mirror.checked;
    toggle.addEventListener("change", () => {
      mirror.checked = toggle.checked;
      enabled[kind] = toggle.checked;
      renderGroupPriorities();
      saveSettings();
    });
    mirror.addEventListener("change", () => { toggle.checked = mirror.checked; });
    label.append(span, toggle);
    card.querySelector("summary").after(label);
  }
  const cardBadgeBindings = [];
  for (const [cardId, inputIds] of [
    ["crop-settings", ["toggle-crop"]],
    ["fruit-settings", ["toggle-fruit"]],
    ["seed-buy-settings", ["toggle-flower"]],
    ["wood-settings", ["toggle-wood"]],
    ["stone-settings", ["toggle-stone"]],
    ["salt-node-settings", ["auto-salt-node"]],
    ["hen-settings", ["auto-hen"]],
    ["pet-settings", ["auto-pet"]],
    ["honey-settings", ["auto-honey"]],
    ["composter-settings", ["toggle-compost"]],
    ...Object.keys(COOKING_BUILDINGS).map(kind => [`${kind}-settings`, [`auto-${kind}`]]),
    ["salt-settings", ["auto-salt"]],
    ["crafting-settings", ["auto-crafting"]],
    ["delivery-settings", ["auto-delivery"]],
    ["social-settings", ["social-help", "social-cheer"]],
    ["gift-settings", ["auto-gift-claim", "auto-gift-send"]],
    ["power-settings", ["power"]],
  ]) {
    const card = ui.getElementById(cardId);
    const summary = card?.querySelector(":scope > summary");
    const inputs = inputIds.map(id => ui.getElementById(id)).filter(Boolean);
    if (!card || !summary || !inputs.length) continue;
    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "card-pill";
    pill.title = "Bấm để bật/tắt nhanh mục này";
    pill.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      const next = !inputs.some(inp => inp.checked);
      for (const inp of inputs) {
        if (inp.checked !== next) {
          inp.checked = next;
          inp.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
      saveSettings();
    });
    summary.append(pill);
    cardBadgeBindings.push({ card, pill, inputs });
  }
  function syncCardBadges() {
    for (const { card, pill, inputs } of cardBadgeBindings) {
      const on = inputs.some(inp => inp.checked);
      pill.classList.toggle("on", on);
      pill.textContent = on ? "BẬT" : "TẮT";
      pill.setAttribute("aria-pressed", String(on));
      card.classList.toggle("card-on", on);
    }
  }
  const panelNav = ui.querySelector(".panel-nav");
  const panelCards = [...panelContent.querySelectorAll(":scope > details.panel-card")];
  for (const card of panelCards) {
    if (typeof savedSettings.groupOpen?.[card.id] === "boolean") card.open = savedSettings.groupOpen[card.id];
    if (!settingsGroups.includes(card) && card.id !== "priority-section" && card.id !== "stone-settings")
      card.addEventListener("toggle", saveSettings);
  }
  function showPanelTab(tab) {
    for (const card of panelCards) card.hidden = card.dataset.tab !== tab;
    for (const button of panelNav.querySelectorAll("button"))
      button.setAttribute("aria-pressed", String(button.dataset.tab === tab));
    panelContent.scrollTop = 0;
    fitPanelHeight();
    if (tab === "delivery" && typeof renderDeliveryOrders === "function" && renderDeliveryOrders._lastGame)
      renderDeliveryOrders(renderDeliveryOrders._lastGame, Date.now(), true);
    if (tab === "craft" && typeof syncCraftingOptions === "function" && syncCraftingOptions._lastGame)
      syncCraftingOptions(syncCraftingOptions._lastGame, true);
    if (tab === "mining" && typeof syncSaltNodeStatus === "function" && syncSaltNodeStatus._lastGame)
      syncSaltNodeStatus(syncSaltNodeStatus._lastGame, true);
    if (typeof flushSeedBadges === "function") flushSeedBadges();
  }
  function renderDeliveryNpcControls() {
    const hostEl = uiEl("delivery-npc-groups");
    if (!hostEl) return;
    hostEl.replaceChildren();
    const updateCount = () => {
      const countEl = uiEl("delivery-npc-count");
      if (countEl) countEl.textContent = `${DELIVERY_ALL_NPCS.length - deliveryDisabledNpcs.size}/${DELIVERY_ALL_NPCS.length}`;
    };
    const groups = [
      ["Vé sự kiện (Tickets)", DELIVERY_TICKET_NPCS],
      ["Coins", DELIVERY_COIN_NPCS],
      ["FLOWER (SFL)", DELIVERY_SFL_NPCS],
    ];
    for (const [title, list] of groups) {
      const wrap = document.createElement("div");
      wrap.className = "delivery-npc-group";
      const head = document.createElement("div");
      head.className = "delivery-npc-head";
      const span = document.createElement("span");
      span.textContent = title;
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      const syncBtn = () => {
        const allOn = list.every(npc => !deliveryDisabledNpcs.has(npc));
        toggleBtn.textContent = allOn ? "Tắt nhóm" : "Bật nhóm";
      };
      const grid = document.createElement("div");
      grid.className = "delivery-npc-grid";
      const boxes = [];
      for (const npc of list) {
        const label = document.createElement("label");
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = !deliveryDisabledNpcs.has(npc);
        cb.addEventListener("change", () => {
          if (cb.checked) deliveryDisabledNpcs.delete(npc);
          else deliveryDisabledNpcs.add(npc);
          syncBtn(); updateCount(); saveSettings();
          deliveryRenderSig = "";
        });
        boxes.push([npc, cb]);
        label.append(cb, document.createTextNode(npc));
        grid.append(label);
      }
      toggleBtn.addEventListener("click", () => {
        const turnOn = list.some(npc => deliveryDisabledNpcs.has(npc));
        for (const [npc, cb] of boxes) {
          cb.checked = turnOn;
          if (turnOn) deliveryDisabledNpcs.delete(npc);
          else deliveryDisabledNpcs.add(npc);
        }
        syncBtn(); updateCount(); saveSettings();
        deliveryRenderSig = "";
      });
      syncBtn();
      head.append(span, toggleBtn);
      wrap.append(head, grid);
      hostEl.append(wrap);
    }
    updateCount();
  }
  renderDeliveryNpcControls();
  for (const id of ["auto-delivery", "delivery-tickets", "delivery-coins", "delivery-sfl", "delivery-profit-only", "delivery-auto-cook", "delivery-auto-skip", "delivery-coins-per-flower", "delivery-max-ticket-cost", "delivery-allow-sfl-cost", "delivery-max-coins", "delivery-blacklist"]) {
    uiEl(id)?.addEventListener("input", () => { deliveryRenderSig = ""; nextDeliveryCheck = 0; });
    uiEl(id)?.addEventListener("change", () => { deliveryRenderSig = ""; nextDeliveryCheck = 0; });
  }
  uiEl("delivery-filter-bar")?.addEventListener("click", e => {
    const btn = e.target.closest("button[data-filter]");
    if (!btn) return;
    deliveryFilter = btn.dataset.filter || "all";
    for (const b of uiEl("delivery-filter-bar").querySelectorAll("button[data-filter]"))
      b.classList.toggle("active", b === btn);
    deliveryRenderSig = "";
    if (typeof renderDeliveryOrders === "function" && renderDeliveryOrders._lastGame)
      renderDeliveryOrders(renderDeliveryOrders._lastGame, Date.now(), true);
  });
  uiEl("delivery-price-refresh")?.addEventListener("click", () => {
    if (typeof refreshDeliveryPrices === "function") refreshDeliveryPrices(true);
  });
  const panelTabs = [
    ["farm", "🌱", "Trồng"],
    ["mining", "⛏", "Khai thác"],
    ["care", "🐾", "Chăm sóc"],
    ["cooking", "🍳", "Bếp"],
    ["craft", "🔨", "Craft"],
    ["delivery", "📦", "Đơn"],
    ["social", "🤝", "Bạn bè"],
    ["settings", "⚙", "Cài đặt"],
  ];
  for (const [tab, icon, label] of panelTabs) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.tab = tab;
    const tabIcon = document.createElement("span");
    tabIcon.className = "tab-icon";
    tabIcon.setAttribute("aria-hidden", "true");
    tabIcon.append(createPanelGameIcon(`tab-${tab}`, icon));
    const tabLabel = document.createElement("span");
    tabLabel.className = "tab-label";
    tabLabel.textContent = label;
    button.append(tabIcon, tabLabel);
    button.addEventListener("click", () => { showPanelTab(tab); saveSettings(); });
    panelNav.append(button);
  }
  function syncPanelTabDots() {
    if (!panelNav) return;
    const activeTabs = {
      farm: Boolean(enabled.crop || enabled.fruit || (enabled.flower && (uiEl("auto-plant-flower")?.checked || uiEl("auto-harvest-flower")?.checked)) || uiEl("buy-seed-crop")?.checked || uiEl("buy-seed-fruit")?.checked || uiEl("buy-seed-flower")?.checked),
      mining: Boolean(enabled.wood || enabled.stone || uiEl("auto-salt-node")?.checked || uiEl("auto-buy-axe")?.checked || uiEl("auto-buy-pickaxe")?.checked || uiEl("auto-buy-salt-rake")?.checked),
      care: Boolean(enabled.hen || enabled.pet || enabled.honey || enabled.compost),
      cooking: Boolean(enabled.firepit || enabled.kitchen || enabled.bakery || enabled.deli || enabled.smoothie || enabled.fishmarket || enabled.salt),
      craft: Boolean(enabled.crafting),
      delivery: Boolean(enabled.delivery),
      social: Boolean(uiEl("social-help")?.checked || uiEl("social-cheer")?.checked || uiEl("auto-gift-claim")?.checked || uiEl("auto-gift-send")?.checked),
      settings: Boolean(uiEl("power")?.checked || uiEl("auto-daily-reward")?.checked || uiEl("auto-reward-box")?.checked || uiEl("auto-love-island")?.checked || uiEl("auto-giant-fruit")?.checked),
    };
    for (const btn of panelNav.querySelectorAll("button[data-tab]")) {
      btn.classList.toggle("has-active", Boolean(activeTabs[btn.dataset.tab]));
    }
  }
  showPanelTab(panelTabs.some(([tab]) => tab === savedSettings.uiTab) ? savedSettings.uiTab : "farm");
  uiEl("gift-target-farm")?.addEventListener("change", () => {
    const input = uiEl("gift-target-farm");
    if (!input) return;
    const raw = input.value.trim();
    if (raw === "") {
      input.value = "";
    } else if (/^\d+$/.test(raw) && Number(raw) > 0 && Number.isSafeInteger(Number(raw))) {
      input.value = raw;
    } else {
      input.value = savedSettings.controls?.["gift-target-farm"] ?? "";
    }
  });
  syncPanelTabDots();
  syncCardBadges();
  uiInitComplete = true;
  if (typeof renderPowerSkills === "function") renderPowerSkills([], null, true);
  function syncPetFoodSummary() {
    const boxes = [...ui.querySelectorAll("[data-pet-food]")];
    const checkedCount = boxes.filter(b => b.checked).length;
    const summary = uiEl("pet-food-summary");
    if (summary) summary.textContent = `Món được phép cho ăn (${checkedCount}/${boxes.length})`;
  }
  for (const img of ui.querySelectorAll(".pet-food-icon")) img.addEventListener("error", () => img.remove());
  syncPetFoodSummary();
  uiEl("pet-food-picker")?.addEventListener("change", syncPetFoodSummary);
  function filterPetFoods() {
    const query = (uiEl("pet-food-search")?.value || "").trim().toLowerCase();
    for (const label of ui.querySelectorAll(".pet-food-list label")) {
      label.hidden = Boolean(query && !label.dataset.search?.includes(query));
    }
  }
  uiEl("pet-food-search")?.addEventListener("input", filterPetFoods);
  uiEl("pet-food-all")?.addEventListener("click", () => {
    for (const label of ui.querySelectorAll(".pet-food-list label")) {
      if (!label.hidden) { const box = label.querySelector("input"); if (box) box.checked = true; }
    }
    syncPetFoodSummary();
    saveSettings();
  });
  uiEl("pet-food-none")?.addEventListener("click", () => {
    for (const label of ui.querySelectorAll(".pet-food-list label")) {
      if (!label.hidden) { const box = label.querySelector("input"); if (box) box.checked = false; }
    }
    syncPetFoodSummary();
    saveSettings();
  });
  for (const btn of ui.querySelectorAll("[data-pet-diff]")) {
    btn.addEventListener("click", () => {
      const diff = btn.dataset.petDiff;
      const boxes = [...ui.querySelectorAll(`.pet-food-list label[data-diff="${diff}"] input`)];
      const target = !boxes.length || boxes.some(b => !b.checked);
      for (const box of boxes) box.checked = target;
      syncPetFoodSummary();
      saveSettings();
    });
  }
  function copyTextToClipboard(text) {
    if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
    return new Promise((resolve, reject) => {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.cssText = "position:fixed;opacity:0;pointer-events:none";
        document.body.append(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        resolve();
      } catch (err) { reject(err); }
    });
  }
  {
    const cfgStatus = uiEl("cfg-backup-status");
    const pasteWrap = uiEl("cfg-paste-wrap");
    const jsonBox = uiEl("cfg-json-box");
    const fileInput = uiEl("cfg-import-file");
    const resetBtn = uiEl("cfg-reset");
    const setCfgStatus = (msg, isErr = false) => {
      if (!cfgStatus) return;
      cfgStatus.textContent = msg;
      cfgStatus.style.color = isErr ? "#f8b4b4" : "#b5e09b";
    };
    const applyImportedSettings = raw => {
      try {
        const parsed = parseSettingsBackup(raw);
        localStorage.setItem(settingsKey, JSON.stringify(parsed));
        setCfgStatus("Đã khôi phục cấu hình — đang tải lại trang…");
        window.setTimeout(() => location.reload(), 400);
      } catch (err) {
        setCfgStatus(err?.message || "Không thể nhập cấu hình.", true);
      }
    };
    uiEl("cfg-copy")?.addEventListener("click", () => {
      saveSettings();
      copyTextToClipboard(JSON.stringify(savedSettings, null, 2))
        .then(() => setCfgStatus("Đã copy toàn bộ cấu hình JSON vào bộ nhớ tạm."))
        .catch(() => setCfgStatus("Trình duyệt chặn copy — hãy dùng nút Tải file .json.", true));
    });
    uiEl("cfg-download")?.addEventListener("click", () => {
      saveSettings();
      try {
        const blob = new Blob([JSON.stringify(savedSettings, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        const d = new Date();
        const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        a.href = url;
        a.download = `sfl-auto-farmer-config-${stamp}.json`;
        document.body.append(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setCfgStatus("Đã tải xuống file cấu hình .json.");
      } catch { setCfgStatus("Không tạo được file tải xuống.", true); }
    });
    uiEl("cfg-paste-toggle")?.addEventListener("click", () => {
      if (!pasteWrap) return;
      pasteWrap.hidden = !pasteWrap.hidden;
      if (!pasteWrap.hidden && jsonBox) { jsonBox.value = ""; jsonBox.focus(); }
    });
    uiEl("cfg-paste-cancel")?.addEventListener("click", () => {
      if (pasteWrap) pasteWrap.hidden = true;
    });
    uiEl("cfg-paste-apply")?.addEventListener("click", () => {
      applyImportedSettings(jsonBox?.value || "");
    });
    uiEl("cfg-upload-btn")?.addEventListener("click", () => {
      if (fileInput) { fileInput.value = ""; fileInput.click(); }
    });
    fileInput?.addEventListener("change", () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      if (typeof file.text === "function") {
        file.text().then(applyImportedSettings).catch(() => setCfgStatus("Không đọc được file đã chọn.", true));
      } else {
        const reader = new FileReader();
        reader.onload = () => applyImportedSettings(String(reader.result || ""));
        reader.onerror = () => setCfgStatus("Không đọc được file đã chọn.", true);
        reader.readAsText(file);
      }
    });
    let resetTimer = null;
    resetBtn?.addEventListener("click", () => {
      if (!resetBtn.classList.contains("confirming")) {
        resetBtn.classList.add("confirming");
        resetBtn.textContent = "⚠ Bấm lại trong 5s để xác nhận Reset";
        resetTimer = window.setTimeout(() => {
          resetBtn.classList.remove("confirming");
          resetBtn.textContent = "↺ Reset cấu hình mặc định";
        }, 5000);
        return;
      }
      window.clearTimeout(resetTimer);
      rememberRunning(false);
      try {
        localStorage.removeItem(settingsKey);
        localStorage.removeItem("sfl-auto-farmer-panel-position");
      } catch {}
      setCfgStatus("Đã xóa cấu hình — đang tải lại trang về mặc định…");
      window.setTimeout(() => location.reload(), 400);
    });
  }

  let fruitSeedSignature = null;
  let flowerSeasonSignature = null;
  function syncFlowerSeason(game) {
    const season = game.season?.season, seeds = seasonalFlowerSeeds(season);
    const signature = seeds.join("|");
    if (signature === flowerSeasonSignature) return;
    flowerSeasonSignature = signature;
    const select = ui.getElementById("flower-seed");
    const previous = select.value && select.value !== "none" ? select.value : savedSettings.controls?.["flower-seed"] || "Sunpetal Seed";
    select.replaceChildren(new Option(seeds.length ? "Chọn hạt đúng mùa" : "Đang đọc mùa…", "none"),
      ...seeds.map(seed => new Option(seed, seed)));
    select.disabled = !seeds.length;
    select.value = seeds.includes(previous) ? previous : "none";
    syncFlowerManualControls();
    priorityRenderers.get(select)?.();
    ui.getElementById("flower-season").textContent = seeds.length
      ? `Mùa ${{ spring: "Xuân", summer: "Hè", autumn: "Thu", winter: "Đông" }[season]} · ${seeds.length} loại hạt hoa`
      : "Chưa đọc được mùa — tạm chờ trồng hoa.";
    if (seeds.length && select.value === "none")
      ui.getElementById("flower-plant-status").textContent = "Hãy chọn hạt hoa phù hợp mùa hiện tại; giữ nguyên nguyên liệu lai đã chọn.";
  }
  function syncFruitSeason(game) {
    const season = game.season?.season;
    const seeds = seasonalFruitSeeds(game);
    const signature = `${season}|${seeds.join("|")}`;
    if (signature === fruitSeedSignature) return;
    fruitSeedSignature = signature;
    if (PRESET_SEASONS.includes(season)) {
      seasonalLive.fruit = season;
      if (!seasonalManualPick.fruit) seasonalView.fruit = season;
      syncSeedSeasonUI("fruit");
    }
    const group = ui.querySelector('.seed-priority-row[data-kind="fruit"]');
    if (seasonalView.fruit === season) {
      group.dataset.allowed = JSON.stringify(seeds);
      for (const select of group.querySelectorAll("select:not(.slot-fert-select)")) priorityRenderers.get(select)?.();
    }
  }
  let cropSeason = null, cropIconBase = "", cropSeedSignature = "";
  function syncCropSeason(game) {
    syncSeedInventory(game);
    syncFruitSeason(game);
    syncFlowerSeason(game);
    const season = game.season?.season;
    const seeds = seasonalCropSeeds(season, game);
    const signature = seeds.join("|");
    // Asset URLs stay fixed during this page session. Avoid querying every
    // image on every farming tick once the season and icon base are known.
    if (season === cropSeason && cropIconBase && signature === cropSeedSignature) return;
    const image = [...document.querySelectorAll("img")].find(img => /\/crops\/[^/]+\/(?:seed|seedling|halfway|almost|ready|crop)\.png(?:\?|$)/.test(img.src));
    const base = image?.src.match(/^(.*?)\/crops\//)?.[1]?.replace(/\/volcano$/, "");
    const iconBase = base ? `${base}/crops` : (cropIconBase || "https://sunflower-land.com/game-assets/crops");
    if (season === cropSeason && iconBase === cropIconBase && signature === cropSeedSignature) return;
    cropSeason = season;
    cropSeedSignature = signature;
    cropIconBase = iconBase;
    const priorityGroup = ui.querySelector('.seed-priority-row[data-kind="crop"]');
    priorityGroup.dataset.iconBase = iconBase;
    if (PRESET_SEASONS.includes(season)) {
      seasonalLive.crop = season;
      if (!seasonalManualPick.crop) seasonalView.crop = season;
      syncSeedSeasonUI("crop");
    }
    if (seasonalView.crop === season) priorityGroup.dataset.allowed = JSON.stringify(seeds);
    for (const id of ["flower-seed", "flower-crossbreed"]) priorityRenderers.get(ui.getElementById(id))?.();
    for (const select of priorityGroup.querySelectorAll("select:not(.slot-fert-select)")) priorityRenderers.get(select)?.();
    const previous = cropSeedSelect.value || savedSettings.controls?.["crop-seed"];
    cropSeedSelect.replaceChildren(...seeds.map(seed => {
      const option = document.createElement("option");
      option.value = option.textContent = seed;
      return option;
    }));
    cropSeedSelect.disabled = !seeds.length;
    cropSeedSelect.value = seeds.includes(previous) ? previous
      : seeds.find(seed => Number(game.inventory[seed] ?? 0) >= 1) || seeds[0] || "";
    uiEl("crop-season").textContent = seeds.length
      ? `Mùa ${{ spring: "Xuân", summer: "Hè", autumn: "Thu", winter: "Đông" }[season]} · ${seeds.length} loại hạt`
      : "Chưa đọc được mùa — tạm chờ trồng crop.";
    if (seeds.length) saveSettings();
  }
  window.setInterval(() => {
    if (running || document.hidden || isMinimized) return;
    try {
      const context = gameContext(fibers(reactRoot()));
      const snapshot = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
      if (snapshot?.context?.state?.inventory) {
        syncCropSeason(snapshot.context.state);
        syncCraftingOptions(snapshot.context.state);
        renderPowerSkills(Object.keys(snapshot.context.state.bumpkin?.skills || {}), snapshot.context.state);
      }
    } catch {}
  }, 10000);

  const dragHandle = uiEl("drag-handle");
  const positionKey = "sfl-auto-farmer-panel-position";
  let drag = null;
  function fitPanelHeight() {
    const viewportHeight = window.visualViewport?.height || innerHeight;
    const top = Math.max(0, Math.min(host.getBoundingClientRect().top, Math.max(0, viewportHeight - 160)));
    host.style.top = `${top}px`;
    host.style.setProperty("--panel-top", `${top}px`);
    ui.querySelector("section").style.maxHeight = `${Math.max(0, viewportHeight - top - 12)}px`;
  }
  function movePanel(x, y) {
    const rect = host.getBoundingClientRect();
    host.style.right = "auto";
    host.style.left = `${Math.max(0, Math.min(x, innerWidth - rect.width))}px`;
    host.style.top = `${Math.max(0, Math.min(y, innerHeight - rect.height))}px`;
    fitPanelHeight();
  }
  function savePanelPosition() {
    const { left: x, top: y } = host.getBoundingClientRect();
    try { localStorage.setItem(positionKey, JSON.stringify({ x, y })); } catch {}
  }
  try {
    const position = JSON.parse(localStorage.getItem(positionKey));
    if (Number.isFinite(position?.x) && Number.isFinite(position?.y))
      movePanel(position.x, position.y);
  } catch {}
  const UI_RECOVERY_KEY = "sfl-auto-farmer-ui-restored-v1.9.7";
  function recoverPanel(reset = false) {
    mountPanel();
    // Keep the shadow UI above the game, including after page/fullscreen changes.
    for (const [name, value] of Object.entries({
      display: "block", visibility: "visible", opacity: "1", "z-index": "2147483647",
      position: "fixed"
    })) {
      if (host.style.getPropertyValue(name) !== value || host.style.getPropertyPriority(name) !== "important")
        host.style.setProperty(name, value, "important");
    }
    if (reset) {
      isMinimized = false;
      renderMinimized();
      host.style.left = "12px";
      host.style.right = "auto";
      host.style.top = "70px";
      fitPanelHeight();
      savePanelPosition();
      saveSettings();
      return;
    }
    const rect = host.getBoundingClientRect();
    if (rect.width < 100 || rect.height < 20 || rect.right < 30 || rect.bottom < 20 ||
        rect.left > innerWidth - 30 || rect.top > innerHeight - 20) {
      host.style.left = "12px";
      host.style.right = "auto";
      host.style.top = "70px";
      savePanelPosition();
    }
    fitPanelHeight();
  }
  window.visualViewport?.addEventListener("resize", fitPanelHeight);
  // On the first run of this UI repair version, open the panel and reset its
  // saved position once so a previously hidden panel becomes visible again.
  try {
    if (localStorage.getItem(UI_RECOVERY_KEY) !== "1") {
      recoverPanel(true);
      localStorage.setItem(UI_RECOVERY_KEY, "1");
    } else recoverPanel();
  } catch { recoverPanel(); }
  window.setInterval(() => { if (!document.hidden) recoverPanel(); }, 5000);
  document.addEventListener("fullscreenchange", () => recoverPanel());
  window.addEventListener("keydown", event => {
    if (event.ctrlKey && event.altKey && event.key.toLowerCase() === "f") {
      event.preventDefault();
      recoverPanel(true);
      console.info("[AutoBot] Đã khôi phục giao diện Auto Farmer.");
    }
  }, true);
  dragHandle.addEventListener("pointerdown", event => {
    if (event.target.closest("button")) return;
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = host.getBoundingClientRect();
    drag = { id: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top };
    dragHandle.setPointerCapture(event.pointerId);
    dragHandle.classList.add("dragging");
  });
  dragHandle.addEventListener("pointermove", event => {
    if (!drag || event.pointerId !== drag.id) return;
    event.preventDefault();
    event.stopPropagation();
    movePanel(event.clientX - drag.dx, event.clientY - drag.dy);
  });
  function endPanelDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    drag = null;
    dragHandle.classList.remove("dragging");
    if (dragHandle.hasPointerCapture(event.pointerId))
      dragHandle.releasePointerCapture(event.pointerId);
    savePanelPosition();
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    dragHandle.addEventListener(type, endPanelDrag);
  window.addEventListener("resize", () => {
    const rect = host.getBoundingClientRect();
    movePanel(rect.left, rect.top);
    savePanelPosition();
  });


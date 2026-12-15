  function hitPoint(el) {
    const r = el.getBoundingClientRect();
    for (const [fx, fy] of [[0.5, 0.5], [0.3, 0.6], [0.7, 0.6]]) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const hit = document.elementFromPoint(x, y);
      if (hit && (hit === el || el.contains(hit)) &&
        !hit.closest('[disabled],[aria-disabled="true"],[inert]')) return { x, y, hit };
    }
    return null;
  }

  function click(candidate) {
    if (candidate?.phaser) {
      if (waitForDialog() || !running) return false;
      const evt = candidate.event || (candidate.kind === "crop" && candidate.action === "trồng"
        ? { type: "seed.planted", index: String(candidate.id), item: candidate.seedItem || candidate.requiredItem, cropId: randomCropId() }
        : null);
      if (!evt) return false;
      const dispatch = typeof candidate.bridge?.dispatch === "function"
        ? (e => candidate.bridge.dispatch(e))
        : typeof candidate.service?.send === "function"
          ? (e => candidate.service.send(e))
          : null;
      if (!dispatch) return false;
      const toolOrItem = candidate.kind === "wood" || candidate.kind === "fruitStump"
        ? "Axe"
        : candidate.kind === "stone"
          ? "Pickaxe"
          : (candidate.seedItem || candidate.requiredItem || null);
      if (toolOrItem) candidate.bridge?.selectItem?.(toolOrItem);
      dispatch(evt);
      _snapTick = -1;
      lastClick = performance.now();
      log(`Đã gửi thao tác ${candidate.action}: ${candidate.key}; chờ xác nhận.`);
      return true;
    }
    const point = hitPoint(candidate.el);
    if (!point || waitForDialog()) return false;
    if (!simClick(point, null, () => {
      if (waitForDialog()) return false;
      if (!running || !point.hit.isConnected) {
        stop("Trạng thái thay đổi trong lúc tương tác.");
        return false;
      }
      return true;
    })) return false;
    lastClick = performance.now();
    log(`Đã gửi thao tác ${candidate.action}: ${candidate.key}; chờ xác nhận.`);
    return true;
  }

  function findSaveButtons() {
    const matches = [];
    const saveDoc = typeof pageDocument === "function" ? pageDocument() : document;
    for (const button of saveDoc.querySelectorAll('button,[role="button"],div.cursor-pointer')) {
      if (!visible(button) || button.closest('[disabled],[aria-disabled="true"],[inert]')) continue;
      const rect = button.getBoundingClientRect();
      if (rect.left <= innerWidth * 0.75 || rect.top <= innerHeight * 0.5 ||
        rect.width < 16 || rect.height < 16 || rect.width > 120 || rect.height > 120) continue;
      if (!button.querySelector("img")) continue;
      const key = Object.keys(button).find(name => name.startsWith("__reactProps$"));
      const handler = key && button[key]?.onClick;
      if (typeof handler !== "function") continue;
      const source = Function.prototype.toString.call(handler);
      // Inspect the UI handler only; never invoke it or climb to map containers.
      if (!/\.send\(\s*["']SAVE["']\s*\)/.test(source) || !hitPoint(button)) continue;
      matches.push(button);
    }
    return matches;
  }

  function tickSave(saveState, finishWoodRow = false) {
    if (tickSave._cooldownUntil && Date.now() < tickSave._cooldownUntil && !finishWoodRow) return false;
    // RoundButton is a div: disabled is represented by absence of cursor-pointer,
    // not a disabled attribute. Use its own icon and immediate button container.
    const buttons = findSaveButtons();
    const saveAvailable = buttons.length === 1;
    if (!saveAvailable && saveState.playing && saveState.unsaved === 0) {
      if (saving) log("Đã xác nhận game lưu xong.", "success");
      saving = null;
      tickSave._cooldownUntil = 0;
      return false;
    }
    if (!saving && (saveAvailable || saveState.unsaved > 0)) {
      saving = { started: Date.now(), clicked: false };
    }
    if (saveState.autosaving && !saveAvailable) return true;
    if (saving?.clicked) {
      if (Date.now() - saving.clickedAt < 5000 || !saveAvailable) return true;
      if (saving.attempts >= 3) {
        if (typeof uiEl === "function" && uiEl("auto-recover")?.checked) {
          log("Save chưa xác nhận sau 3 lần; tự thử lại sau 60s.", "warn");
          saving = null;
          tickSave._cooldownUntil = Date.now() + 60000;
          return false;
        }
        stop("Đã bấm Save 3 lần nhưng chưa xác nhận lưu; kiểm tra kết nối/game rồi bấm Bật.");
        return true;
      }
      saving.clicked = false;
    }
    if (!saving || power) return finishWoodRow;
    if (saveAvailable && !waitForDialog() && running) {
      const point = hitPoint(buttons[0]);
      if (!point) return true;
      buttons[0].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true,
        composed: true, view: typeof unsafeWindow !== "undefined" ? unsafeWindow : window, clientX: point.x, clientY: point.y, button: 0 }));
      saving.clicked = true;
      saving.clickedAt = Date.now();
      saving.attempts = (saving.attempts || 0) + 1;
      log(`Đã chủ động bấm Save (lần ${saving.attempts}); chờ game xác nhận.`);
      return true;
    }
    if (!saveAvailable && saveState.playing && saveState.unsaved > 0 && !saveState.autosaving &&
      !waitForDialog() && running && Date.now() - saving.started > 4000) {
      const service = gameContext(fibers(reactRoot()))?.gameService;
      if (typeof service?.send === "function") {
        service.send({ type: "SAVE" });
        saving.clicked = true;
        saving.clickedAt = Date.now();
        saving.attempts = (saving.attempts || 0) + 1;
        log(`Đã gửi lệnh SAVE trực tiếp (lần ${saving.attempts}); chờ game xác nhận.`);
        return true;
      }
    }
    status.textContent = "Còn thay đổi chưa lưu; đang chờ nút Save trên giao diện có thể bấm.";
    return true;
  }

  function beginWoodRow(candidates, trees) {
    const ready = [...candidates.values()].filter(c => c.kind === "wood" &&
      Number.isFinite(trees[c.id]?.x) && Number.isFinite(trees[c.id]?.y));
    ready.sort((a, b) => trees[b.id].y - trees[a.id].y || trees[a.id].x - trees[b.id].x);
    if (!ready.length) return null;
    const y = trees[ready[0].id].y;
    return { y, ids: ready.filter(c => trees[c.id].y === y).map(c => c.id) };
  }


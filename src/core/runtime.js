  function miningSpeed(kind = "wood") {
    const prefix = kind === "stone" ? "stone" : "mining";
    const read = (id, fallback, min, max) => {
      const value = Number(ui.querySelector(id).value);
      return Number.isFinite(value) && value > 0 ?
        Math.min(max, Math.max(min, Math.floor(value))) : fallback;
    };
    return {
      clicks: read(`#${prefix}-clicks`, 3, 1, 30),
      interval: read(`#${prefix}-interval`, 300, 10, 60000),
    };
  }
  function showMiningSpeed() {
    for (const kind of ["wood", "stone"]) {
      const { clicks, interval } = miningSpeed(kind);
      const rateEl = ui.querySelector(kind === "stone" ? "#stone-rate" : "#mining-rate");
      if (rateEl) rateEl.textContent = `${clicks} click / ${interval} ms · tối đa ~${Math.round(clicks * 1000 / interval)} click/s`;
    }
  }
  function actionInterval(candidate, applyJitter = true) {
    const id = candidate.action === "bón phân crop" || candidate.action === "bón phân fruit"
      ? "#fertilizer-interval"
      : ["crop", "fruit"].includes(candidate.kind)
        ? candidate.action === "thu hoạch" ? "#harvest-interval"
          : candidate.action === "trồng" ? "#grow-interval" : null
        : null;
    if (!id) {
      const jitterOn = applyJitter && typeof uiEl === "function" && Boolean(uiEl("anti-ban-jitter")?.checked);
      return jitterOn && typeof humanizeDelay === "function" ? humanizeDelay(MIN_DELAY, true, 100) : MIN_DELAY;
    }
    const value = Number(ui.querySelector(id).value);
    const base = Number.isFinite(value) && value > 0
      ? Math.min(60000, Math.max(100, Math.floor(value))) : id === "#fertilizer-interval" ? 300 : 1500;
    const jitterOn = applyJitter && typeof uiEl === "function" && Boolean(uiEl("anti-ban-jitter")?.checked);
    return jitterOn && typeof humanizeDelay === "function" ? humanizeDelay(base, true, 100) : base;
  }
  function henInterval() {
    const value = Number(uiEl("hen-interval").value);
    return Number.isFinite(value) && value > 0 ? Math.min(60000, Math.max(100, Math.floor(value))) : 100;
  }
  uiEl("hen-interval").addEventListener("change", () => {
    uiEl("hen-interval").value = henInterval();
    saveSettings();
  });
  for (const id of ["#fertilizer-interval", "#grow-interval", "#harvest-interval"]) {
    ui.querySelector(id).addEventListener("change", () => {
      const candidate = id === "#fertilizer-interval"
        ? { action: "bón phân crop" } : id === "#grow-interval"
          ? { kind: "crop", action: "trồng" }
          : { kind: "crop", action: "thu hoạch" };
      ui.querySelector(id).value = actionInterval(candidate, false);
      if (running && !power && !saving) {
        clearTimeout(timer);
        timer = window.setTimeout(tick, 0);
      }
    });
  }
  for (const id of ["#mining-clicks", "#mining-interval", "#stone-clicks", "#stone-interval"]) {
    ui.querySelector(id).addEventListener("input", showMiningSpeed);
    ui.querySelector(id).addEventListener("change", () => {
      const prefix = id.startsWith("#stone") ? "stone" : "mining";
      const speed = miningSpeed(prefix === "stone" ? "stone" : "wood");
      uiEl(`${prefix}-clicks`).value = speed.clicks;
      uiEl(`${prefix}-interval`).value = speed.interval;
      showMiningSpeed();
    });
  }
  showMiningSpeed();
  ui.querySelectorAll("input[data-kind]").forEach(input => {
    input.addEventListener("change", () => { enabled[input.dataset.kind] = input.checked; });
  });
  for (const id of ["auto-plant-flower", "auto-harvest-flower", "buy-seed-flower"]) {
    ui.getElementById(id).addEventListener("change", event => {
      if (!event.target.checked) return;
      ui.getElementById("auto-flower").checked = enabled.flower = true;
      renderGroupPriorities();
    });
  }
  uiEl("power").addEventListener("change", () => {
    nextPowerCheck = 0;
    if (power) stop("Đã đổi tùy chọn Power Skills; hãy đóng bảng skill rồi bấm Bật lại.");
  });

  let reloadTimer = 0, reloadAt = 0, reloading = false;
  function hasActiveBlockingTask() {
    return Boolean(
      (typeof socialTask !== "undefined" && socialTask) ||
      (typeof flowerPlantTask !== "undefined" && flowerPlantTask) ||
      (typeof cookingTask !== "undefined" && cookingTask) ||
      (typeof henTask !== "undefined" && henTask) ||
      (typeof petTask !== "undefined" && petTask) ||
      (typeof saltTask !== "undefined" && saltTask) ||
      (typeof saltNodeTask !== "undefined" && saltNodeTask) ||
      (typeof craftingTask !== "undefined" && craftingTask) ||
      (typeof deliveryTask !== "undefined" && deliveryTask) ||
      (typeof axeRestockTask !== "undefined" && axeRestockTask) ||
      (typeof seedBuyTask !== "undefined" && seedBuyTask) ||
      (typeof giantFruitTask !== "undefined" && giantFruitTask) ||
      (typeof dailyRewardTask !== "undefined" && dailyRewardTask) ||
      (typeof giftTask !== "undefined" && giftTask) ||
      (typeof rewardBoxTask !== "undefined" && rewardBoxTask) ||
      (typeof loveIslandTask !== "undefined" && loveIslandTask) ||
      (typeof compostTask !== "undefined" && compostTask) ||
      (typeof honeyTask !== "undefined" && honeyTask) ||
      (typeof power !== "undefined" && power) ||
      (typeof saving !== "undefined" && saving) ||
      (typeof pending !== "undefined" && pending) ||
      (typeof woodRow !== "undefined" && woodRow) ||
      (typeof preparedTarget !== "undefined" && preparedTarget) ||
      (typeof itemSelection !== "undefined" && itemSelection)
    );
  }
  function checkAutoReload() {
    if (hasActiveBlockingTask()) return;
    if (reloading || !uiEl("auto-reload").checked ||
      !reloadAt || Date.now() < reloadAt) return;
    reloading = true;
    stop("Đã đến 07:00 (UTC+7); đang tự làm mới trang.", true);
    window.location.reload();
  }
  function scheduleAutoReload() {
    window.clearTimeout(reloadTimer);
    reloadAt = 0;
    if (!uiEl("auto-reload").checked) return;
    const now = Date.now();
    reloadAt = (Math.floor(now / RELOAD_DAY) + 1) * RELOAD_DAY;
    reloadTimer = window.setTimeout(function waitForReload() {
      checkAutoReload();
      if (!reloading && reloadAt && uiEl("auto-reload").checked)
        reloadTimer = window.setTimeout(waitForReload, Math.min(60000, Math.max(1, reloadAt - Date.now())));
    }, Math.min(60000, reloadAt - now));
  }
  uiEl("auto-reload").addEventListener("change", scheduleAutoReload);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkAutoReload();
  });
  window.addEventListener("pageshow", checkAutoReload);
  scheduleAutoReload();

  function visible(el) {
    if (!(el instanceof Element) || !el.isConnected) return false;
    const r = el.getBoundingClientRect(), css = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && css.display !== "none" &&
      css.visibility === "visible" && Number(css.opacity) > 0;
  }

  function suspendDialogClosing() {
    const input = uiEl("auto-close-dialog");
    if (autoCloseBeforePower === null) autoCloseBeforePower = input.checked;
    input.checked = false;
    input.disabled = true;
    input.title = "Tạm ngưng trong khi kiểm tra Power Skills";
  }
  function restoreDialogClosing() {
    if (autoCloseBeforePower === null) return;
    const input = uiEl("auto-close-dialog");
    input.checked = autoCloseBeforePower;
    input.disabled = false;
    input.title = "";
    autoCloseBeforePower = null;
  }
  let _keepAliveCtx = null, _keepAliveUnlock = null;
  function startKeepAlive() {
    if (!_keepAliveUnlock && navigator.locks?.request) {
      navigator.locks.request("sfl-auto-farmer-keepalive", { mode: "exclusive" },
        () => new Promise(resolve => { _keepAliveUnlock = resolve; })).catch(() => {});
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!_keepAliveCtx) {
        _keepAliveCtx = new AC();
        const osc = _keepAliveCtx.createOscillator();
        const gain = _keepAliveCtx.createGain();
        gain.gain.value = 0;
        osc.connect(gain);
        gain.connect(_keepAliveCtx.destination);
        osc.start();
      }
      if (_keepAliveCtx.state === "suspended") _keepAliveCtx.resume().catch(() => {});
    } catch {}
  }
  function stopKeepAlive() {
    if (_keepAliveUnlock) { _keepAliveUnlock(); _keepAliveUnlock = null; }
    if (_keepAliveCtx) { _keepAliveCtx.close().catch(() => {}); _keepAliveCtx = null; }
  }
  function playAlertBeep() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const ctx = new AC();
      const now = ctx.currentTime;
      for (const offset of [0, 0.22, 0.44]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.18, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.17);
      }
      window.setTimeout(() => ctx.close().catch(() => {}), 900);
      return true;
    } catch { return false; }
  }

  function stop(reason, preserveResume = false) {
    petTask = null;
    petWakePending = null;
    nextPetWakeCheck = 0;
    petCookRequest = null;
    deliveryCookRequest = null;
    deliverySaltRequest = null;
    cookingTask = null;
    flowerPlantTask = null;
    socialTask = null;
    axeRestockTask = null;
    seedBuyTask = null;
    henTask = null;
    if (typeof tickHen === "function") tickHen._cooldownUntil = 0;
    if (typeof nextHenCheck !== "undefined") nextHenCheck = 0;
    saltTask = null;
    craftingTask = null;
    deliveryTask = null;
    if (typeof deliveryManualPoll !== "undefined" && deliveryManualPoll) { clearTimeout(deliveryManualPoll); deliveryManualPoll = null; }
    saltNodeTask = null;
    giantFruitTask = null;
    if (typeof dailyRewardTask !== "undefined") dailyRewardTask = null;
    if (typeof dailyRewardScheduler !== "undefined") dailyRewardScheduler.nextCheck = 0;
    if (typeof giftTask !== "undefined") giftTask = null;
    if (typeof giftClaimNextCheck !== "undefined") giftClaimNextCheck = 0;
    if (typeof giftClaimFailCount !== "undefined") giftClaimFailCount = 0;
    if (typeof giftSendScheduler !== "undefined") giftSendScheduler.nextCheck = 0;
    if (typeof rewardBoxTask !== "undefined") rewardBoxTask = null;
    if (typeof rewardBoxNextCheck !== "undefined") rewardBoxNextCheck = 0;
    if (typeof rewardBoxFailCount !== "undefined") rewardBoxFailCount = 0;
    if (typeof rewardBoxSkippedIds !== "undefined") rewardBoxSkippedIds.clear();
    if (typeof releaseLoveIslandKeys === "function") releaseLoveIslandKeys();
    if (typeof loveIslandTask !== "undefined") loveIslandTask = null;
    if (typeof loveIslandNextCheck !== "undefined") loveIslandNextCheck = 0;
    if (typeof loveIslandBoxActionAt !== "undefined") loveIslandBoxActionAt = 0;
    if (typeof tick === "function") tick._errCount = 0;
    honeyTask = null;
    compostTask = null;
    stopKeepAlive();
    restoreDialogClosing();
    if (!preserveResume) {
      rememberRunning(false);
    }
    autoStartPending = false;
    clearTimeout(autoStartTimer);
    running = false;
    woodRow = null;
    lastWoodChopAt = null;
    activeKind = null;
    activeKindEmptySince = null;
    itemSelection = null;
    preparedTarget = null;
    idleScans = 0;
    dialogWaitAt = null;
    nextCaptchaAttemptAt = 0;
    lastCaptchaSolvedAt = 0;
    captchaConsecutiveFails = 0;
    sessionBreak = { runStartedAt: 0, breakUntil: 0 };
    if (typeof saltDeferUntil !== "undefined") saltDeferUntil.clear();
    if (typeof failures !== "undefined") failures.clear();
    clearTimeout(timer);
    pending = null;
    power = null;
    saving = null;
    log(reason, "warn");
  }

  function danger(allowedDialog = null) {
    if (!navigator.onLine) return "Mất kết nối mạng.";
    if (String(location.href || "").replace(/#\/?$/, "") !== String(initialURL || "").replace(/#\/?$/, "")) return "Game đã chuyển trang.";
    const snap = errorDialogSnapshot();
    if (snap.hasCaptchaEl) return DIALOG_WAIT;
    if (!snap.allDialogs.length) return "";
    const allowed = allowedDialog || (power ? powerDialog() : null);
    if (snap.allDialogs.some(el => el !== allowed)) return DIALOG_WAIT;
    return "";
  }

  function dispatchClickEvents(types, point, dialog = null, guard = null, onClick = null) {
    for (const type of types) {
      if (guard && guard() === false) return false;
      if (!point.hit.isConnected || (dialog && !visible(dialog)) ||
        document.elementFromPoint(point.x, point.y) !== point.hit) return false;
      if (type === "click" && onClick && onClick() === false) return false;
      const options = {
        bubbles: true, cancelable: true, composed: true, view: typeof unsafeWindow !== "undefined" ? unsafeWindow : window,
        clientX: point.x, clientY: point.y, button: 0,
        buttons: type.endsWith("down") ? 1 : 0,
      };
      point.hit.dispatchEvent(type.startsWith("pointer")
        ? new PointerEvent(type, { ...options, pointerId: 1, pointerType: "mouse", isPrimary: true })
        : new MouseEvent(type, options));
    }
    _snapTick = -1;
    return true;
  }

  function simClick(point, dialog = null, guard = null, onClick = null) {
    return dispatchClickEvents(["mousedown", "mouseup", "click"], point, dialog, guard, onClick);
  }

  function simPointerClick(point, dialog = null, guard = null) {
    return dispatchClickEvents(["pointerdown", "mousedown", "pointerup", "mouseup", "click"], point, dialog, guard);
  }

  const continuedDisasters = new WeakMap();
  function tryContinueDisaster(snapshot = errorDialogSnapshot()) {
    if ((!running && !autoStartPending) || power || !uiEl("auto-continue-disaster").checked) return false;
    if (snapshot.blocked || snapshot.dialogs.length !== 1) return false;
    const dialog = snapshot.dialogs[0];
    // Only acknowledge known weather/event notices, not other Continue flows.
    // Adjacent React elements can produce "TsunamiYou protected..." in textContent.
    const compact = (dialog.textContent || "").toLowerCase().replace(/[^a-z]/g, "");
    // Protection and damage variants have different body text, but the same title.
    // Documented events: https://docs.sunflower-land.com/game-guides/seasons-and-weather
    const eventName = ["Tsunami", "Tornado", "Great Freeze", "Insect Plague",
      "Sunshower", "Bountiful Harvest", "Fish Frenzy", "Full Moon", "Double Delivery"]
      .find(name => compact.includes(`specialevent${name.toLowerCase().replace(/\s/g, "")}`));
    const season = ["Spring", "Summer", "Autumn", "Winter"].find(name =>
      compact.includes(`${name.toLowerCase()}hasbegun`) && compact.includes(`enter${name.toLowerCase()}`));
    if (!eventName && !season) return false;
    const action = season ? `Enter ${season}` : "Continue";
    const stage = season || eventName;
    const previousAttempt = continuedDisasters.get(dialog);
    const attempt = previousAttempt?.stage === stage ? previousAttempt : null;
    if (attempt && Date.now() - attempt.at < 2000) return true;
    // Give Continue time to complete, then dismiss a lingering weather notice.
    if (attempt && !season && tryCloseDialog(false, snapshot)) return true;
    if (attempt?.count >= 3) {
      status.textContent = `Chưa đóng được thông báo sau 3 lần; hãy bấm ${action} thủ công.`;
      return true;
    }
    const button = powerButton(dialog, action);
    if (!button) {
      status.textContent = `Đã nhận diện sự kiện; đang chờ nút ${action}.`;
      return true;
    }
    const point = hitPoint(button);
    if (!point) {
      status.textContent = `Nút ${action} đang bị che; chờ nút có thể bấm.`;
      return true;
    }
    continuedDisasters.set(dialog, { stage, at: Date.now(), count: (attempt?.count || 0) + 1 });
    simClick(point, dialog, () => running || autoStartPending);
    log(`Đã bấm ${action} ở thông báo ${stage}; chờ game tiếp tục.`);
    return true;
  }

  let connectionRetryAt = 0;
  let connectionRetryCount = 0;
  let _tickId = 0, _snapTick = -1, _snapVal = null;
  function errorDialogSnapshot() {
    if (_tickId && _snapTick === _tickId) return _snapVal;
    const allDialogs = [...new Set(document.querySelectorAll('[role="dialog"],[aria-modal="true"],.modal.show'))].filter(visible);
    const hasCaptchaEl = [...document.querySelectorAll(CAPTCHA_SELECTOR)].some(visible);
    const snap = {
      hasCaptchaEl,
      allDialogs,
      blocked: hasCaptchaEl ||
        allDialogs.some(el => /captcha|quick check|complete this challenge|verify you are human|xác minh.*con người|drag the crop into the empty slot|rotate the item until it is upright/i.test(el.textContent || "")),
      dialogs: allDialogs.filter(el => !allDialogs.some(other => other !== el && el.contains(other))),
    };
    if (_tickId) { _snapTick = _tickId; _snapVal = snap; }
    return snap;
  }

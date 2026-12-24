  const GIFT_ROLLOVER_MIN_MS = 15000;
  const GIFT_ROLLOVER_MAX_MS = 60000;
  const GIFT_RETRY_MS = 15000;
  const GIFT_FAIL_BACKOFF_MS = 300000;
  const GIFT_MAX_FAILS = 3;
  const GIFT_SEARCH_SETTLE_MS = 600;

  let giftTask = null;
  let giftSendScheduler = { lastUtcDay: "", readyAt: 0, nextCheck: 0, failCount: 0 };
  let giftClaimNextCheck = 0;
  let giftClaimFailCount = 0;
  const giftSentMemory = new Set();

  function parseGiftTargetFarmId(raw) {
    const cleaned = String(raw ?? "").trim();
    if (!/^\d+$/.test(cleaned)) return null;
    const id = Number(cleaned);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }

  function canSendPlayerGift(game, now = Date.now()) {
    if (!game || typeof game !== "object") return false;
    if (typeof deliveryHasVip === "function") return Boolean(deliveryHasVip(game, now));
    const vip = game.vip;
    return Boolean(
      Number(game.inventory?.["Lifetime Farmer Banner"] || 0) > 0 ||
      vip?.bundles?.some(b => Number(b?.expiresAt || 0) > now) ||
      Number(vip?.expiresAt || 0) > now ||
      (Number(vip?.trialStartedAt || 0) > 0 && Number(vip.trialStartedAt) + 7 * 86400000 > now)
    );
  }

  function giftSentStorageKey(owner, day) {
    return `sfl-player-gift-sent:${owner}:${day}`;
  }

  function hasGiftSentToday(owner, day) {
    const key = giftSentStorageKey(owner, day);
    if (giftSentMemory.has(key)) return true;
    try { return localStorage.getItem(key) === "done"; } catch { return false; }
  }

  function rememberGiftSentToday(owner, day, persist = true) {
    const key = giftSentStorageKey(owner, day);
    giftSentMemory.add(key);
    if (persist) {
      try { localStorage.setItem(key, "done"); } catch {}
    }
  }

  function evaluateGiftSendSchedule(scheduler, eligible, now = Date.now(), rng = Math.random) {
    const today = utcDayKey(now);
    const prev = scheduler && typeof scheduler === "object" ? scheduler : {};
    const state = {
      lastUtcDay: typeof prev.lastUtcDay === "string" ? prev.lastUtcDay : "",
      readyAt: Number.isFinite(prev.readyAt) ? prev.readyAt : 0,
      nextCheck: Number.isFinite(prev.nextCheck) ? prev.nextCheck : 0,
      failCount: Number.isFinite(prev.failCount) ? Math.max(0, Math.floor(prev.failCount)) : 0,
    };
    const pickJitter = () => {
      const r = Math.min(0.999999, Math.max(0, Number(rng())));
      return GIFT_ROLLOVER_MIN_MS + Math.floor(r * (GIFT_ROLLOVER_MAX_MS - GIFT_ROLLOVER_MIN_MS + 1));
    };
    if (!state.lastUtcDay) {
      state.lastUtcDay = today;
      const d = new Date(now);
      const utcMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      const msIntoDay = now - utcMidnight;
      state.readyAt = msIntoDay < GIFT_ROLLOVER_MIN_MS ? utcMidnight + pickJitter() : 0;
    } else if (state.lastUtcDay !== today) {
      state.lastUtcDay = today;
      state.failCount = 0;
      state.nextCheck = 0;
      state.readyAt = now + pickJitter();
    }
    const shouldRun = Boolean(eligible && now >= state.readyAt && now >= state.nextCheck);
    return { shouldRun, state };
  }

  function recordGiftFailure(scheduler, now = Date.now()) {
    const prev = scheduler && typeof scheduler === "object" ? scheduler : {};
    const nextFailCount = (Number.isFinite(prev.failCount) ? Math.max(0, Math.floor(prev.failCount)) : 0) + 1;
    const backedOff = nextFailCount >= GIFT_MAX_FAILS;
    const waitMs = backedOff ? GIFT_FAIL_BACKOFF_MS : GIFT_RETRY_MS;
    const state = {
      lastUtcDay: typeof prev.lastUtcDay === "string" ? prev.lastUtcDay : utcDayKey(now),
      readyAt: Number.isFinite(prev.readyAt) ? prev.readyAt : 0,
      nextCheck: now + waitMs,
      failCount: backedOff ? 0 : nextFailCount,
    };
    return { backedOff, waitMs, failCount: nextFailCount, state };
  }

  function setReactInputValue(input, value) {
    if (!input) return false;
    try {
      const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
      if (proto && typeof proto.set === "function") proto.set.call(input, value);
      else input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    } catch {
      return false;
    }
  }

  function findGiftWaitingButton() {
    const imgs = [...document.querySelectorAll('img[alt="A gift for you"],img[src*="gift."]')].filter(el => {
      if (!visible(el)) return false;
      const r = el.getBoundingClientRect();
      return r.left < innerWidth * 0.2 && r.top > innerHeight * 0.35;
    });
    for (const img of imgs) {
      if (img.getAttribute("alt") && !/gift\s+for\s+you/i.test(img.getAttribute("alt"))) continue;
      const opener = clickableElement(img) || img;
      if (visible(opener) && hitPoint(opener)) return opener;
    }
    return null;
  }

  function findWorldFeedButton() {
    const imgs = [...document.querySelectorAll('img[src*="expression_chat"]')].filter(el => {
      if (!visible(el)) return false;
      const r = el.getBoundingClientRect();
      return r.left < innerWidth * 0.2 && r.top > innerHeight * 0.35;
    });
    for (const img of imgs) {
      const opener = clickableElement(img) || img;
      if (visible(opener) && hitPoint(opener)) return opener;
    }
    return null;
  }

  function findFeedSendGiftIcon() {
    const imgs = [...document.querySelectorAll('img[alt="Send a gift"],img[title="Send a gift"]')].filter(visible);
    for (const img of imgs) {
      const opener = clickableElement(img) || img;
      if (visible(opener) && hitPoint(opener)) return opener;
    }
    return null;
  }

  function findFeedGiftCardButton() {
    const btn = [...document.querySelectorAll('button[aria-label="Open gift"]')].find(el => visible(el) && hitPoint(el));
    if (btn) return btn;
    const textEl = [...document.querySelectorAll("span,p,div")].find(el =>
      visible(el) && /sent\s+you\s+a\s+gift!/i.test((el.textContent || "").trim()) &&
      ![...(el.children || [])].some(ch => /sent\s+you\s+a\s+gift!/i.test((ch.textContent || "").trim()))
    );
    if (!textEl) return null;
    const opener = clickableElement(textEl) || textEl;
    return visible(opener) && hitPoint(opener) ? opener : null;
  }

  function findFeedCloseButton() {
    const giftIcon = findFeedSendGiftIcon();
    const header = giftIcon?.parentElement;
    if (header) {
      const closeImg = [...header.querySelectorAll('img[src*="close"],img[alt*="close" i]')].find(el => visible(el) && hitPoint(el));
      if (closeImg) return clickableElement(closeImg) || closeImg;
    }
    return null;
  }

  function findSendGiftSearchInput(dialog) {
    if (!dialog) return null;
    return [...dialog.querySelectorAll("input")].find(el =>
      visible(el) && !el.disabled && (/search\s+players/i.test(el.placeholder || "") || el.type === "text" || el.type === "search" || !el.type)
    ) || null;
  }

  function findSendGiftTargetRow(dialog, targetId) {
    if (!dialog) return null;
    const targetStr = String(targetId);
    const scrollBox = [...dialog.querySelectorAll("div")].find(el =>
      visible(el) && /overflow-y-auto|scrollable/.test(el.className || "") && el.children.length > 0
    );
    const candidates = scrollBox ? [...scrollBox.children].filter(visible) : [];
    if (!candidates.length) return null;
    // Match exact React fiber key first (SendGiftModal renders <ButtonPanel key={farmId} ...>)
    for (const row of candidates) {
      const fk = Object.keys(row).find(k => k.startsWith("__reactFiber$"));
      let f = fk ? row[fk] : null;
      for (let d = 0; f && d < 6; f = f.return, d++) {
        if (String(f.key) === targetStr) return row;
      }
      if (new RegExp(`#${targetStr}\\b`).test(row.textContent || "")) return row;
    }
    // When searching by exact numeric Farm ID and server returns exactly 1 mutual match
    if (candidates.length === 1) return candidates[0];
    return null;
  }

  function findSendGiftSubmitButton(dialog) {
    if (!dialog) return null;
    return [...dialog.querySelectorAll('button,[role="button"]')].find(el =>
      visible(el) && !el.closest('[disabled],[aria-disabled="true"],[inert]') &&
      /^Send\s+gift(?:\s+to\b.*)?$/i.test((el.textContent || "").replace(/\s+/g, " ").trim())
    ) || null;
  }

  function giftReport(message, level = "info") {
    const el = uiEl("gift-status");
    if (el) el.textContent = message;
    log(message, level);
  }

  function tickPlayerGifts(startGame = null, sharedNodes = null) {
    const now = Date.now();
    const claimEnabled = Boolean(uiEl("auto-gift-claim")?.checked);
    const sendEnabled = Boolean(uiEl("auto-gift-send")?.checked);

    if (!giftTask) {
      if (!startGame || (!claimEnabled && !sendEnabled)) return false;
      if (activeKind || pending || preparedTarget || itemSelection || saving || power ||
        henTask || compostTask || honeyTask || seedBuyTask || axeRestockTask || saltTask ||
        cookingTask || flowerPlantTask || socialTask || giantFruitTask || saltNodeTask ||
        (typeof craftingTask !== "undefined" && craftingTask) ||
        (typeof deliveryTask !== "undefined" && deliveryTask) ||
        (typeof dailyRewardTask !== "undefined" && dailyRewardTask) ||
        (typeof rewardBoxTask !== "undefined" && rewardBoxTask)) return false;
      const snap = errorDialogSnapshot();
      if (snap.blocked || snap.dialogs.length) return false;

      const nodes = sharedNodes || fibers(reactRoot());
      const ctx = gameContext(nodes);
      const state = ctx?.gameService?.getSnapshot?.() ?? ctx?.gameService?.state;
      const c = state?.context;
      if (!c || c.visitorId !== undefined || /\/visit\//.test(location.hash)) return false;
      if (!state?.matches?.("playing")) return false;

      // Priority 1: Claim waiting gift (for all accounts, VIP or non-VIP)
      if (claimEnabled && now >= giftClaimNextCheck) {
        const waitingBtn = findGiftWaitingButton();
        if (waitingBtn) {
          giftTask = { mode: "claim", stage: "openFeed", at: now, claimedCount: 0 };
        }
      }

      // Priority 2: Send 1 daily gift (VIP only, fixed target Farm ID)
      if (!giftTask && sendEnabled) {
        const owner = Number(c.farmId);
        const targetId = parseGiftTargetFarmId(uiEl("gift-target-farm")?.value);
        const today = utcDayKey(now);
        const eligible = Boolean(
          owner > 0 && targetId && targetId !== owner &&
          canSendPlayerGift(startGame, now) &&
          !hasGiftSentToday(owner, today)
        );
        const sched = evaluateGiftSendSchedule(giftSendScheduler, eligible, now);
        giftSendScheduler = sched.state;
        if (sched.shouldRun) {
          giftTask = { mode: "send", stage: "openFeed", at: now, owner, targetId, utcDay: today };
        }
      }
      if (!giftTask) return false;
    }

    const task = giftTask;
    const snapshot = errorDialogSnapshot();
    if (snapshot.blocked) {
      if (typeof taskGuardCaptcha === "function") taskGuardCaptcha(task, true, now);
      else { task.at = now; task.captchaInterrupted = true; }
      return true;
    }

    const nodes = sharedNodes || fibers(reactRoot());
    const context = gameContext(nodes);
    const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
    const c = state?.context;
    if (c?.visitorId !== undefined || state?.matches?.("visiting")) {
      giftTask = null;
      return false;
    }

    const dialog = snapshot.dialogs[snapshot.dialogs.length - 1] || null;
    const timeout = typeof taskEvaluateTimeout === "function"
      ? taskEvaluateTimeout(task, now, { timeoutMs: 25000, autoRecover: true })
      : { action: now - task.at > 25000 ? "recover" : "none" };
    if (timeout.action !== "none") {
      if (dialog) {
        const closeBtn = (typeof workbenchCloseButton === "function" && workbenchCloseButton(dialog)) ||
          powerCloseButton(dialog) || powerButton(dialog, "Close");
        const pt = closeBtn && hitPoint(closeBtn);
        if (pt) simClick(pt, dialog, () => running);
      }
      const feedClose = findFeedCloseButton();
      const feedPt = feedClose && hitPoint(feedClose);
      if (feedPt) simClick(feedPt, null, () => running);
      if (task.mode === "send") {
        const fail = recordGiftFailure(giftSendScheduler, now);
        giftSendScheduler = fail.state;
        giftReport(fail.backedOff
          ? `Gửi quà: quá thời gian ở bước ${task.stage} (3 lần); tạm giãn cách 5 phút.`
          : `Gửi quà: quá thời gian ở bước ${task.stage}; sẽ thử lại sau 15 giây.`, "warn");
      } else {
        giftClaimFailCount++;
        const backedOff = giftClaimFailCount >= GIFT_MAX_FAILS;
        giftClaimNextCheck = now + (backedOff ? GIFT_FAIL_BACKOFF_MS : GIFT_RETRY_MS);
        if (backedOff) giftClaimFailCount = 0;
        giftReport(backedOff
          ? `Nhận quà: quá thời gian ở bước ${task.stage} (3 lần); tạm giãn cách 5 phút.`
          : `Nhận quà: quá thời gian ở bước ${task.stage}; sẽ thử lại sau 15 giây.`, "warn");
      }
      giftTask = null;
      return false;
    }

    const advance = stage => {
      if (typeof taskAdvance === "function") taskAdvance(task, stage, now);
      else { task.stage = stage; task.at = now; }
    };

    // ==================== CLAIM FLOW ====================
    if (task.mode === "claim") {
      if (task.stage === "openFeed") {
        if (findFeedGiftCardButton()) { advance("openCard"); return true; }
        const btn = findGiftWaitingButton();
        const pt = btn && hitPoint(btn);
        if (!pt || !simClick(pt, null, () => running)) {
          giftTask = null;
          giftClaimNextCheck = now + 5000;
          return false;
        }
        advance("openCard");
        giftReport("Nhận quà: đã mở danh sách quà chờ.");
        return true;
      }
      if (task.stage === "openCard") {
        if (dialog && /a\s+gift\s+for\s+you|sent\s+you\s+a\s+gift/i.test(dialog.textContent || "")) {
          advance("claim");
          return true;
        }
        const cardBtn = findFeedGiftCardButton();
        const pt = cardBtn && hitPoint(cardBtn);
        if (pt && simClick(pt, null, () => running)) {
          advance("claim");
          return true;
        }
        if (now - task.at > 4000) {
          advance("closeFeed");
        }
        return true;
      }
      if (task.stage === "claim") {
        if (!dialog) return true;
        const text = dialog.textContent || "";
        if (/gift\s+opened!/i.test(text)) {
          task.claimedCount++;
          advance("closeClaim");
          return true;
        }
        const openBtn = powerButton(dialog, "Open gift") || powerButton(dialog, "Claim");
        const pt = openBtn && hitPoint(openBtn);
        if (pt && simClick(pt, dialog, () => running)) {
          advance("closeClaim");
          giftReport("Nhận quà: đã bấm Open gift; chờ xác nhận.");
        }
        return true;
      }
      if (task.stage === "closeClaim") {
        if (!dialog) {
          advance("checkMore");
          return true;
        }
        const text = dialog.textContent || "";
        if (/gift\s+opened!/i.test(text) || (!powerButton(dialog, "Open gift") && powerButton(dialog, "Close"))) {
          const closeBtn = powerButton(dialog, "Close") || powerCloseButton(dialog);
          const pt = closeBtn && hitPoint(closeBtn);
          if (pt && simClick(pt, dialog, () => running)) {
            task.claimedCount = Math.max(task.claimedCount, 1);
            advance("checkMore");
          }
        }
        return true;
      }
      if (task.stage === "checkMore") {
        if (dialog) return true;
        if (now - task.at < 800) return true;
        if (findFeedGiftCardButton()) {
          advance("openCard");
          return true;
        }
        advance("closeFeed");
        return true;
      }
      if (task.stage === "closeFeed") {
        const closeBtn = findFeedCloseButton();
        const pt = closeBtn && hitPoint(closeBtn);
        if (pt) simClick(pt, null, () => running);
        giftClaimFailCount = 0;
        giftClaimNextCheck = now + 10000;
        const count = task.claimedCount;
        giftTask = null;
        giftReport(count > 0
          ? `Nhận quà: đã nhận xong ${count} quà từ bạn bè.`
          : "Nhận quà: không còn quà chờ nào.", "success");
        return false;
      }
      return false;
    }

    // ==================== SEND FLOW (VIP) ====================
    if (task.mode === "send") {
      if (task.stage === "openFeed") {
        if (findFeedSendGiftIcon()) { advance("openSend"); return true; }
        const feedBtn = findWorldFeedButton();
        const pt = feedBtn && hitPoint(feedBtn);
        if (!pt || !simClick(pt, null, () => running)) {
          const fail = recordGiftFailure(giftSendScheduler, now);
          giftSendScheduler = fail.state;
          giftTask = null;
          giftReport("Gửi quà: không tìm thấy nút Feed/Chat; sẽ thử lại sau.", "warn");
          return false;
        }
        advance("openSend");
        return true;
      }
      if (task.stage === "openSend") {
        if (dialog && /send\s+a\s+gift/i.test(dialog.textContent || "")) {
          advance("search");
          return true;
        }
        const icon = findFeedSendGiftIcon();
        const pt = icon && hitPoint(icon);
        if (pt && simClick(pt, null, () => running)) {
          advance("search");
          giftReport(`Gửi quà: đã mở hộp thoại gửi quà cho Farm #${task.targetId}.`);
        }
        return true;
      }
      if (task.stage === "search") {
        if (!dialog) return true;
        const text = dialog.textContent || "";
        if (/your\s+gift\s+is\s+on\s+its\s+way|already\s+sent\s+today/i.test(text)) {
          rememberGiftSentToday(task.owner, task.utcDay, true);
          giftReport("Gửi quà: hôm nay đã gửi quà rồi; đang đóng hộp thoại.");
          advance("closeSend");
          return true;
        }
        if (/nobody\s+you\s+follow\s+is\s+following\s+you\s+back/i.test(text)) {
          rememberGiftSentToday(task.owner, task.utcDay, false);
          giftReport("Gửi quà: chưa có mutual follower nào; bỏ qua hôm nay.", "warn");
          advance("closeSend");
          return true;
        }
        const input = findSendGiftSearchInput(dialog);
        if (input && setReactInputValue(input, String(task.targetId))) {
          advance("pick");
        }
        return true;
      }
      if (task.stage === "pick") {
        if (!dialog) { advance("closeSend"); return true; }
        if (now - task.at < GIFT_SEARCH_SETTLE_MS) return true;
        const text = dialog.textContent || "";
        if (/no\s+match/i.test(text)) {
          rememberGiftSentToday(task.owner, task.utcDay, false);
          giftReport(`Gửi quà: Farm #${task.targetId} không phải mutual follower; bỏ qua hôm nay.`, "warn");
          advance("closeSend");
          return true;
        }
        const row = findSendGiftTargetRow(dialog, task.targetId);
        const pt = row && hitPoint(row);
        if (pt && simClick(pt, dialog, () => running)) {
          advance("send");
        }
        return true;
      }
      if (task.stage === "send") {
        if (!dialog) { advance("closeSend"); return true; }
        const text = dialog.textContent || "";
        if (/your\s+gift\s+is\s+on\s+its\s+way/i.test(text)) {
          rememberGiftSentToday(task.owner, task.utcDay, true);
          giftSendScheduler.failCount = 0;
          giftReport(`Gửi quà: đã gửi quà thành công cho Farm #${task.targetId}.`, "success");
          advance("closeSend");
          return true;
        }
        if (/vip\s+access|upgrade\s+to\s+vip/i.test(text)) {
          rememberGiftSentToday(task.owner, task.utcDay, false);
          giftReport("Gửi quà: tài khoản cần VIP để gửi quà; bỏ qua hôm nay.", "warn");
          advance("closeSend");
          return true;
        }
        const submitBtn = findSendGiftSubmitButton(dialog);
        const pt = submitBtn && hitPoint(submitBtn);
        if (pt && simClick(pt, dialog, () => running)) {
          advance("confirm");
        }
        return true;
      }
      if (task.stage === "confirm") {
        if (!dialog) {
          rememberGiftSentToday(task.owner, task.utcDay, true);
          giftSendScheduler.failCount = 0;
          giftReport(`Gửi quà: đã gửi quà cho Farm #${task.targetId}.`, "success");
          advance("closeFeed");
          return true;
        }
        const text = dialog.textContent || "";
        if (/your\s+gift\s+is\s+on\s+its\s+way/i.test(text)) {
          rememberGiftSentToday(task.owner, task.utcDay, true);
          giftSendScheduler.failCount = 0;
          giftReport(`Gửi quà: đã gửi quà thành công cho Farm #${task.targetId}.`, "success");
          advance("closeSend");
          return true;
        }
        if (/would\s+you\s+like\s+to\s+send\s+a\s+gift/i.test(text)) {
          const confirmBtn = powerButton(dialog, "Send gift");
          const pt = confirmBtn && hitPoint(confirmBtn);
          if (pt && simClick(pt, dialog, () => running)) {
            advance("verify");
          }
        }
        return true;
      }
      if (task.stage === "verify") {
        if (!dialog || /your\s+gift\s+is\s+on\s+its\s+way/i.test(dialog.textContent || "")) {
          rememberGiftSentToday(task.owner, task.utcDay, true);
          giftSendScheduler.failCount = 0;
          giftReport(`Gửi quà: đã gửi quà thành công cho Farm #${task.targetId}.`, "success");
          advance(dialog ? "closeSend" : "closeFeed");
          return true;
        }
        if (/no\s+longer\s+follow|can't\s+be\s+sent\s+a\s+gift|already\s+sent\s+today/i.test(dialog.textContent || "")) {
          rememberGiftSentToday(task.owner, task.utcDay, /already\s+sent/i.test(dialog.textContent || ""));
          giftReport(`Gửi quà: không thể gửi cho Farm #${task.targetId} hôm nay; đang đóng.`, "warn");
          advance("closeSend");
          return true;
        }
        return true;
      }
      if (task.stage === "closeSend") {
        if (!dialog) { advance("closeFeed"); return true; }
        const closeBtn = (typeof workbenchCloseButton === "function" && workbenchCloseButton(dialog)) ||
          powerCloseButton(dialog) || powerButton(dialog, "Close");
        const pt = closeBtn && hitPoint(closeBtn);
        if (pt && simClick(pt, dialog, () => running)) advance("closeFeed");
        return true;
      }
      if (task.stage === "closeFeed") {
        const closeBtn = findFeedCloseButton();
        const pt = closeBtn && hitPoint(closeBtn);
        if (pt) simClick(pt, null, () => running);
        giftSendScheduler.nextCheck = now + 10000;
        giftTask = null;
        return false;
      }
    }
    return false;
  }

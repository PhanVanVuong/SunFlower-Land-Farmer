  const DAILY_REWARD_LEVEL_3_XP = 22;
  const DAILY_REWARD_ROLLOVER_MIN_MS = 15000;
  const DAILY_REWARD_ROLLOVER_MAX_MS = 60000;
  const DAILY_REWARD_RETRY_MS = 15000;
  const DAILY_REWARD_FAIL_BACKOFF_MS = 300000;
  const DAILY_REWARD_MAX_FAILS = 3;

  let dailyRewardTask = null;
  let dailyRewardScheduler = { lastUtcDay: "", readyAt: 0, nextCheck: 0, failCount: 0 };

  function utcDayKey(ms = Date.now()) {
    return new Date(ms).toISOString().slice(0, 10);
  }

  function isDailyRewardReady(game, now = Date.now()) {
    if (!game || typeof game !== "object") return false;
    const ascensionLevel = Number(game.island?.ascensionLevel ?? 0) || 0;
    const bumpkinExperience = Number(game.bumpkin?.experience ?? 0) || 0;
    const isUnlocked = ascensionLevel >= 1 || bumpkinExperience >= DAILY_REWARD_LEVEL_3_XP;
    if (!isUnlocked) return false;
    if (!game.dailyRewards) return true;
    const collectedAt = Number(game.dailyRewards.chest?.collectedAt ?? 0) || 0;
    if (collectedAt <= 0) return true;
    return utcDayKey(collectedAt) !== utcDayKey(now);
  }

  function evaluateDailyRewardSchedule(scheduler, ready, now = Date.now(), rng = Math.random) {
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
      return DAILY_REWARD_ROLLOVER_MIN_MS + Math.floor(r * (DAILY_REWARD_ROLLOVER_MAX_MS - DAILY_REWARD_ROLLOVER_MIN_MS + 1));
    };
    if (!state.lastUtcDay) {
      state.lastUtcDay = today;
      const d = new Date(now);
      const utcMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      const msIntoDay = now - utcMidnight;
      state.readyAt = msIntoDay < DAILY_REWARD_ROLLOVER_MIN_MS ? utcMidnight + pickJitter() : 0;
    } else if (state.lastUtcDay !== today) {
      state.lastUtcDay = today;
      state.failCount = 0;
      state.nextCheck = 0;
      state.readyAt = now + pickJitter();
    }
    const shouldRun = Boolean(ready && now >= state.readyAt && now >= state.nextCheck);
    return { shouldRun, state };
  }

  function recordDailyRewardFailure(scheduler, now = Date.now()) {
    const prev = scheduler && typeof scheduler === "object" ? scheduler : {};
    const nextFailCount = (Number.isFinite(prev.failCount) ? Math.max(0, Math.floor(prev.failCount)) : 0) + 1;
    const backedOff = nextFailCount >= DAILY_REWARD_MAX_FAILS;
    const waitMs = backedOff ? DAILY_REWARD_FAIL_BACKOFF_MS : DAILY_REWARD_RETRY_MS;
    const state = {
      lastUtcDay: typeof prev.lastUtcDay === "string" ? prev.lastUtcDay : utcDayKey(now),
      readyAt: Number.isFinite(prev.readyAt) ? prev.readyAt : 0,
      nextCheck: now + waitMs,
      failCount: backedOff ? 0 : nextFailCount,
    };
    return { backedOff, waitMs, failCount: nextFailCount, state };
  }

  function isDailyRewardAlreadyClaimedText(text) {
    return /come\s*back\s*tomorrow|return\s*tomorrow/i.test(text || "");
  }

  function findMailboxOpener() {
    const imgs = [...document.querySelectorAll("img")].filter(el =>
      visible(el) && /(?:letter[-_ ]?box|mail[-_ ]?box)/i.test(
        [el.currentSrc, el.getAttribute("src"), el.alt, el.title, el.getAttribute("aria-label")].filter(Boolean).join(" ")
      )
    );
    for (const img of imgs) {
      const opener = clickableElement(img) || img;
      if (visible(opener) && hitPoint(opener)) return opener;
    }
    return null;
  }

  function findDailyGiftTab(dialog) {
    if (!dialog) return null;
    const byText = powerButton(dialog, "Daily Gift");
    if (byText) return byText;
    const giftImg = [...dialog.querySelectorAll("img")].find(el =>
      visible(el) && /(?:^|\/)gift\.(?:png|webp)/i.test(el.currentSrc || el.getAttribute("src") || "")
    );
    if (giftImg) {
      const opener = clickableElement(giftImg);
      if (opener && dialog.contains(opener) && visible(opener) && hitPoint(opener)) return opener;
    }
    return null;
  }

  function tickDailyReward(startGame = null, sharedNodes = null) {
    const now = Date.now();
    if (!dailyRewardTask) {
      if (!startGame || !uiEl("auto-daily-reward")?.checked) return false;
      if (activeKind || pending || preparedTarget || itemSelection || saving || power ||
        henTask || compostTask || honeyTask || seedBuyTask || axeRestockTask || saltTask ||
        cookingTask || flowerPlantTask || socialTask || giantFruitTask || saltNodeTask ||
        (typeof craftingTask !== "undefined" && craftingTask) ||
        (typeof deliveryTask !== "undefined" && deliveryTask) ||
        (typeof giftTask !== "undefined" && giftTask) ||
        (typeof rewardBoxTask !== "undefined" && rewardBoxTask)) return false;
      const snap = errorDialogSnapshot();
      if (snap.blocked || snap.dialogs.length) return false;
      const ready = isDailyRewardReady(startGame, now);
      const sched = evaluateDailyRewardSchedule(dailyRewardScheduler, ready, now);
      dailyRewardScheduler = sched.state;
      if (!sched.shouldRun) return false;
      dailyRewardTask = {
        stage: "open",
        at: now,
        beforeCollectedAt: startGame.dailyRewards?.chest?.collectedAt ?? null,
        utcDay: utcDayKey(now),
        closeSent: false,
      };
    }

    const task = dailyRewardTask;
    const snapshot = errorDialogSnapshot();
    if (snapshot.blocked) {
      if (typeof taskGuardCaptcha === "function") taskGuardCaptcha(task, true, now);
      else { task.at = now; task.captchaInterrupted = true; }
      return true;
    }

    const nodes = sharedNodes || fibers(reactRoot());
    const context = gameContext(nodes);
    const state = context?.gameService?.getSnapshot?.() ?? context?.gameService?.state;
    const game = state?.context?.state;
    if (state?.matches?.("visiting")) {
      dailyRewardTask = null;
      return false;
    }
    if (!game || (!state?.matches?.("playing") && !state?.matches?.("autosaving"))) return true;

    const dialog = snapshot.dialogs[snapshot.dialogs.length - 1] || null;
    const timeout = typeof taskEvaluateTimeout === "function"
      ? taskEvaluateTimeout(task, now, { timeoutMs: 20000, autoRecover: true })
      : { action: now - task.at > 20000 ? "recover" : "none" };
    if (timeout.action !== "none") {
      if (dialog) {
        const closeBtn = (typeof workbenchCloseButton === "function" && workbenchCloseButton(dialog)) ||
          powerCloseButton(dialog) || powerButton(dialog, "Close");
        const closePt = closeBtn && hitPoint(closeBtn);
        if (closePt) simClick(closePt, dialog, () => running);
      }
      const fail = recordDailyRewardFailure(dailyRewardScheduler, now);
      dailyRewardScheduler = fail.state;
      dailyRewardTask = null;
      log(fail.backedOff
        ? `Daily Reward: quá thời gian ở bước ${task.stage} (3 lần liên tiếp); tạm giãn cách 5 phút.`
        : `Daily Reward: quá thời gian ở bước ${task.stage}; sẽ thử lại sau 15 giây.`, "warn");
      return false;
    }

    if (task.stage === "open") {
      if (dialog) {
        dailyRewardTask = null;
        dailyRewardScheduler.nextCheck = now + 5000;
        return false;
      }
      let opened = openPhaserModal(nodes, "letterBox");
      if (!opened) {
        const mailbox = findMailboxOpener();
        const pt = mailbox && hitPoint(mailbox);
        if (pt) opened = simClick(pt, null, () => running);
      }
      if (!opened) {
        const fail = recordDailyRewardFailure(dailyRewardScheduler, now);
        dailyRewardScheduler = fail.state;
        dailyRewardTask = null;
        log(fail.backedOff
          ? "Daily Reward: không mở được LetterBox sau 3 lần thử; tạm giãn cách 5 phút."
          : "Daily Reward: chưa mở được LetterBox; sẽ thử lại sau.", "warn");
        return false;
      }
      if (typeof taskAdvance === "function") taskAdvance(task, "tab", now);
      else { task.stage = "tab"; task.at = now; }
      log("Daily Reward: đã mở LetterBox; đang chuyển sang tab Daily Gift.");
      return true;
    }

    if (task.stage === "tab") {
      if (!dialog) return true;
      if (powerButton(dialog, "Claim") || isDailyRewardAlreadyClaimedText(dialog.textContent)) {
        if (typeof taskAdvance === "function") taskAdvance(task, "claim", now);
        else { task.stage = "claim"; task.at = now; }
        return true;
      }
      const tabBtn = findDailyGiftTab(dialog);
      const pt = tabBtn && hitPoint(tabBtn);
      if (pt && simClick(pt, dialog, () => running)) {
        if (typeof taskAdvance === "function") taskAdvance(task, "claim", now);
        else { task.stage = "claim"; task.at = now; }
        log("Daily Reward: đã chọn tab Daily Gift.");
      }
      return true;
    }

    if (task.stage === "claim") {
      if (!dialog) return true;
      if (!isDailyRewardReady(game, now) || isDailyRewardAlreadyClaimedText(dialog.textContent)) {
        if (typeof taskAdvance === "function") taskAdvance(task, "close", now);
        else { task.stage = "close"; task.at = now; }
        log("Daily Reward: hôm nay đã nhận thưởng rồi; đang đóng LetterBox.");
        return true;
      }
      const claimBtn = powerButton(dialog, "Claim");
      const pt = claimBtn && hitPoint(claimBtn);
      if (pt && simClick(pt, dialog, () => running)) {
        if (typeof taskAdvance === "function") taskAdvance(task, "verify", now);
        else { task.stage = "verify"; task.at = now; }
        log("Daily Reward: đã bấm Claim; chờ mở hộp thưởng.");
      }
      return true;
    }

    if (task.stage === "verify") {
      const currentCollectedAt = game.dailyRewards?.chest?.collectedAt ?? null;
      if (currentCollectedAt !== task.beforeCollectedAt || !isDailyRewardReady(game, now)) {
        dailyRewardScheduler.failCount = 0;
        dailyRewardScheduler.nextCheck = now + 10000;
        dailyRewardTask = null;
        log("Daily Reward: đã xác nhận nhận thưởng ngày mới; chuyển sang thu hộp thưởng.", "success");
        return false;
      }
      return true;
    }

    if (task.stage === "close") {
      if (!dialog) {
        dailyRewardScheduler.failCount = 0;
        dailyRewardScheduler.nextCheck = now + 10000;
        dailyRewardTask = null;
        return true;
      }
      if (!task.closeSent) {
        const closeBtn = (typeof workbenchCloseButton === "function" && workbenchCloseButton(dialog)) ||
          powerCloseButton(dialog) || powerButton(dialog, "Close");
        const pt = closeBtn && hitPoint(closeBtn);
        if (pt && simClick(pt, dialog, () => running)) task.closeSent = true;
      }
      return true;
    }

    return false;
  }

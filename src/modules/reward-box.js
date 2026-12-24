  const AIRDROP_TIMEOUT_MS = 20000;
  const AIRDROP_RETRY_MS = 15000;
  const AIRDROP_FAIL_BACKOFF_MS = 300000;
  const AIRDROP_MAX_FAILS = 3;
  const AIRDROP_BETWEEN_MIN_MS = 1500;
  const AIRDROP_BETWEEN_MAX_MS = 3000;

  let rewardBoxTask = null;
  let rewardBoxNextCheck = 0;
  let rewardBoxFailCount = 0;
  const rewardBoxSkippedIds = new Map();

  function isNegativeAirdrop(airdrop) {
    if (!airdrop || typeof airdrop !== "object") return false;
    for (const field of ["sfl", "coins", "vipDays", "xp", "factionPoints"]) {
      const val = airdrop[field];
      if (val !== undefined && val !== null && Number(val) < 0) return true;
    }
    if (airdrop.items && typeof airdrop.items === "object") {
      for (const amount of Object.values(airdrop.items)) {
        if (Number(amount) < 0) return true;
      }
    }
    return false;
  }

  function collectClaimableMapAirdrops(game, skippedIds = null, now = Date.now()) {
    const list = Array.isArray(game?.airdrops) ? game.airdrops : [];
    const result = [];
    for (const airdrop of list) {
      if (!airdrop || typeof airdrop.id !== "string" || !airdrop.id.trim()) continue;
      if (!airdrop.coordinates) continue;
      if (isNegativeAirdrop(airdrop)) continue;
      if (skippedIds instanceof Set && skippedIds.has(airdrop.id)) continue;
      if (skippedIds instanceof Map) {
        const exp = skippedIds.get(airdrop.id);
        if (Number.isFinite(exp) && exp > now) continue;
      }
      result.push(airdrop);
    }
    return result;
  }

  function pickAirdropBetweenDelay(rng = Math.random) {
    const r = Math.min(0.999999, Math.max(0, Number(rng())));
    return AIRDROP_BETWEEN_MIN_MS + Math.floor(r * (AIRDROP_BETWEEN_MAX_MS - AIRDROP_BETWEEN_MIN_MS + 1));
  }

  function recordRewardBoxFailure(failCount, now = Date.now()) {
    const nextFailCount = (Number.isFinite(failCount) ? Math.max(0, Math.floor(failCount)) : 0) + 1;
    const backedOff = nextFailCount >= AIRDROP_MAX_FAILS;
    const waitMs = backedOff ? AIRDROP_FAIL_BACKOFF_MS : AIRDROP_RETRY_MS;
    return {
      backedOff,
      waitMs,
      failCount: backedOff ? 0 : nextFailCount,
      nextCheck: now + waitMs,
    };
  }

  function findMapAirdropChest() {
    const imgs = [...document.querySelectorAll('img[src*="treasure_chest"]')].filter(el =>
      visible(el) && !el.closest('[role="dialog"],[aria-modal="true"],.modal.show,#sfl-auto-farmer')
    );
    for (const img of imgs) {
      const opener = clickableElement(img) || img;
      if (visible(opener) && hitPoint(opener)) return opener;
    }
    return null;
  }

  function closeRewardBoxDialog(dialog) {
    if (!dialog) return false;
    const closeBtn = (typeof workbenchCloseButton === "function" && workbenchCloseButton(dialog)) ||
      powerCloseButton(dialog) || powerButton(dialog, "Close");
    const pt = closeBtn && hitPoint(closeBtn);
    return Boolean(pt && simClick(pt, dialog, () => running));
  }

  function tickRewardBox(startGame = null, sharedNodes = null) {
    const now = Date.now();
    const enabledBox = Boolean(uiEl("auto-reward-box")?.checked);

    if (!rewardBoxTask) {
      if (!startGame || !enabledBox || now < rewardBoxNextCheck) return false;
      if (activeKind || pending || preparedTarget || itemSelection || saving || power ||
        henTask || compostTask || honeyTask || seedBuyTask || axeRestockTask || saltTask ||
        cookingTask || flowerPlantTask || socialTask || giantFruitTask || saltNodeTask ||
        (typeof craftingTask !== "undefined" && craftingTask) ||
        (typeof deliveryTask !== "undefined" && deliveryTask) ||
        (typeof dailyRewardTask !== "undefined" && dailyRewardTask) ||
        (typeof giftTask !== "undefined" && giftTask)) return false;
      const snap = errorDialogSnapshot();
      if (snap.blocked || snap.dialogs.length) return false;

      const nodes = sharedNodes || fibers(reactRoot());
      const ctx = gameContext(nodes);
      const state = ctx?.gameService?.getSnapshot?.() ?? ctx?.gameService?.state;
      const c = state?.context;
      if (!c || c.visitorId !== undefined || /\/visit\//.test(location.hash)) return false;
      if (!state?.matches?.("playing")) return false;
      const scene = typeof phaserScene === "function" ? phaserScene(nodes) : null;
      if (scene?.location && scene.location !== "farm") return false;

      const claimable = collectClaimableMapAirdrops(startGame, rewardBoxSkippedIds, now);
      if (!claimable.length) return false;
      const target = claimable[0];
      rewardBoxTask = {
        airdropId: target.id,
        stage: "open",
        at: now,
        openAttempts: 0,
        claimClicked: false,
        captchaInterrupted: false,
      };
    }

    const task = rewardBoxTask;
    if (!enabledBox) {
      rewardBoxTask = null;
      return false;
    }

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
    const game = c?.state;
    if (c?.visitorId !== undefined || state?.matches?.("visiting") || /\/visit\//.test(location.hash)) {
      rewardBoxTask = null;
      return false;
    }
    if (!game || (!state?.matches?.("playing") && !state?.matches?.("autosaving"))) return true;

    const dialog = snapshot.dialogs[snapshot.dialogs.length - 1] || null;
    const timeout = typeof taskEvaluateTimeout === "function"
      ? taskEvaluateTimeout(task, now, { timeoutMs: AIRDROP_TIMEOUT_MS, autoRecover: true })
      : { action: now - task.at > AIRDROP_TIMEOUT_MS ? "recover" : "none" };
    if (timeout.action !== "none") {
      if (dialog) closeRewardBoxDialog(dialog);
      const fail = recordRewardBoxFailure(rewardBoxFailCount, now);
      rewardBoxFailCount = fail.failCount;
      rewardBoxNextCheck = fail.nextCheck;
      rewardBoxTask = null;
      log(fail.backedOff
        ? `Hộp quà: quá thời gian ở bước ${task.stage} (3 lần liên tiếp); tạm giãn cách 5 phút.`
        : `Hộp quà: quá thời gian ở bước ${task.stage}; sẽ thử lại sau 15 giây.`, "warn");
      return false;
    }

    if (task.stage === "open") {
      if (dialog) {
        if (typeof taskAdvance === "function") taskAdvance(task, "claim", now);
        else { task.stage = "claim"; task.at = now; }
        return true;
      }
      if (task.openAttempts < 2) {
        task.openAttempts++;
        let opened = typeof openPhaserModal === "function"
          ? openPhaserModal(nodes, "airdrop", { id: task.airdropId })
          : false;
        if (!opened) {
          const chest = findMapAirdropChest();
          const pt = chest && hitPoint(chest);
          if (pt) opened = simClick(pt, null, () => running);
        }
        if (!opened) {
          const fail = recordRewardBoxFailure(rewardBoxFailCount, now);
          rewardBoxFailCount = fail.failCount;
          rewardBoxNextCheck = fail.nextCheck;
          rewardBoxTask = null;
          log(fail.backedOff
            ? "Hộp quà: không mở được Airdrop trên đảo sau 3 lần thử; tạm giãn cách 5 phút."
            : "Hộp quà: chưa mở được Airdrop trên đảo; sẽ thử lại sau 15 giây.", "warn");
          return false;
        }
        if (typeof taskAdvance === "function") taskAdvance(task, "claim", now);
        else { task.stage = "claim"; task.at = now; }
        log(`Hộp quà: đã mở Airdrop (${task.airdropId}); đang chờ nút Claim.`);
      }
      return true;
    }

    if (task.stage === "claim") {
      const stillExists = Boolean(game.airdrops?.some(a => a?.id === task.airdropId));
      if (!stillExists) {
        rewardBoxFailCount = 0;
        if (typeof taskAdvance === "function") taskAdvance(task, "close", now);
        else { task.stage = "close"; task.at = now; }
        return true;
      }
      if (!dialog) return true;
      const claimBtn = powerButton(dialog, "Claim");
      const pt = claimBtn && hitPoint(claimBtn);
      if (pt && simClick(pt, dialog, () => running)) {
        task.claimClicked = true;
        if (typeof taskAdvance === "function") taskAdvance(task, "verify", now);
        else { task.stage = "verify"; task.at = now; }
        log(`Hộp quà: đã bấm Claim cho Airdrop (${task.airdropId}); chờ game xác nhận.`);
      }
      return true;
    }

    if (task.stage === "verify") {
      const stillExists = Boolean(game.airdrops?.some(a => a?.id === task.airdropId));
      if (!stillExists) {
        rewardBoxFailCount = 0;
        log(`Hộp quà: đã nhận thành công Airdrop (${task.airdropId}).`, "success");
        if (typeof taskAdvance === "function") taskAdvance(task, "close", now);
        else { task.stage = "close"; task.at = now; }
        return true;
      }
      return true;
    }

    if (task.stage === "close") {
      if (!dialog) {
        const remaining = collectClaimableMapAirdrops(game, rewardBoxSkippedIds, now);
        rewardBoxNextCheck = now + (remaining.length ? pickAirdropBetweenDelay() : 2000);
        rewardBoxTask = null;
        return true;
      }
      closeRewardBoxDialog(dialog);
      return true;
    }

    return true;
  }

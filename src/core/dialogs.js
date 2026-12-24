  let nextDialogActionAt = 0;
  function handleWaitingDialog(snapshot = errorDialogSnapshot()) {
    if ((!running && !autoStartPending) || Date.now() < nextDialogActionAt) return;
    nextDialogActionAt = Date.now() + 1000;
    if (snapshot.blocked) {
      trySolveCaptcha(snapshot);
      return;
    }
    if (tryContinueCaptchaSuccess(snapshot)) return;
    if (!tryErrorRefresh(snapshot) && !tryConnectionAgain(snapshot) && !tryCloseDialog(true, snapshot) &&
      !tryOpenRewardBox(snapshot) && !tryContinueDisaster(snapshot)) tryCloseDialog(false, snapshot);
  }
  const openedRewardBoxes = new WeakMap();
  function tryOpenRewardBox(snapshot) {
    if (snapshot.blocked || power || (!running && !autoStartPending) || !snapshot.dialogs.length) return false;
    const dialog = snapshot.dialogs[snapshot.dialogs.length - 1];
    const text = (dialog.textContent || "").replace(/\s+/g, " ").trim();
    if (/Reward\s*Discovered/i.test(text)) return false; // Existing Claim flow.
    const isDailyBox = /daily\s*reward/i.test(text);
    const autoRewardBoxOn = typeof uiEl === "function" && uiEl("auto-reward-box")
      ? Boolean(uiEl("auto-reward-box").checked) : true;
    if (!autoRewardBoxOn && !isDailyBox) return false;
    // A whole modal can have exactly this text too. Start from the leaf
    // label, then find the chest image and its shared clickable container.
    const isOpenLabel = el => /^Tap\s+to\s+open$/i.test((el.textContent || "").trim());
    const label = [...dialog.querySelectorAll("span,p,div")].find(el =>
      isOpenLabel(el) && ![...el.children].some(isOpenLabel) && visible(el));
    if (!label) return false;
    const attempt = openedRewardBoxes.get(dialog);
    if (attempt && Date.now() - attempt.at < 5000) return true;
    if (attempt?.count >= 3) {
      status.textContent = "Mở rương: chưa có phản hồi sau 3 lần; hãy bấm thủ công.";
      return true;
    }
    let point = null;
    for (let parent = label.parentElement; parent && dialog.contains(parent); parent = parent.parentElement) {
      for (const icon of parent.querySelectorAll("img")) {
        if (!visible(icon)) continue;
        const opener = clickableElement(icon);
        if (!opener || !dialog.contains(opener) || !opener.contains(label)) continue;
        point = hitPoint(icon);
        if (point) break;
      }
      if (point || parent === dialog) break;
    }
    if (!point) {
      const opener = clickableElement(label);
      point = (opener && (opener === dialog || dialog.contains(opener)) && hitPoint(opener)) ||
        hitPoint(label) || findRewardTapPoint(label, null, dialog);
    }
    if (!point) {
      status.textContent = "Đã nhận diện Tap to open; chưa tìm được vùng rương có thể bấm.";
      return true;
    }
    if (!simClick(point, dialog, () => running || autoStartPending, () => {
      openedRewardBoxes.set(dialog, { at: Date.now(), count: (attempt?.count || 0) + 1 });
    })) return true;
    log("Đã bấm mở rương; chờ hiện phần thưởng để nhận.");
    return true;
  }
  const ERROR_REFRESH_KEY = "sfl-auto-farmer-error-refresh-history";
  function readErrorRefreshHistory(now = Date.now()) {
    let history;
    try {
      const stored = JSON.parse(sessionStorage.getItem(ERROR_REFRESH_KEY) || "[]");
      history = (Array.isArray(stored) ? stored : []).filter(at => Number.isFinite(at) && now - at < 600000);
    } catch {
      return { ok: false, message: "Không lưu được giới hạn tải lại; hãy tải lại trang thủ công." };
    }
    if (history.length >= 3) {
      return { ok: false, message: "Lỗi lặp lại: đã tải lại 3 lần trong 10 phút; đang chờ, hãy kiểm tra game." };
    }
    const retryAt = history.length ? Math.max(...history) + 60000 : 0;
    if (!navigator.onLine || now < retryAt) {
      return {
        ok: false,
        message: !navigator.onLine ? "Mất mạng; đang chờ kết nối để tải lại."
          : `Chờ ${Math.ceil((retryAt - now) / 1000)} giây trước lần tải lại tiếp theo.`,
      };
    }
    return { ok: true, history };
  }
  function recordErrorRefresh(history, now = Date.now()) {
    try {
      sessionStorage.setItem(ERROR_REFRESH_KEY, JSON.stringify([...history, now]));
      return true;
    } catch {
      return false;
    }
  }
  function tryConnectionAgain(snapshot = errorDialogSnapshot()) {
    if (!running && !autoStartPending) return false;
    if (snapshot.blocked) return false;
    const { dialogs } = snapshot;
    if (dialogs.length !== 1) return false;
    const dialog = dialogs[0];
    const text = (dialog.textContent || "").replace(/\s+/g, " ");
    const matchesError = /Connection problem|AUTOSAVE_TIMEOUT|AUTOSAVE_FAILED|Could not reach the server|Network\s*Error|Failed to fetch|Unable to connect/i.test(text);
    if (!matchesError) return false;
    const button = powerButton(dialog, "Try again") || powerButton(dialog, "Retry");
    if (!button && !/Connection problem/i.test(text)) return false;
    // Own this error dialog so generic closing never dismisses a failed save.
    const now = Date.now();
    if (!navigator.onLine || now < connectionRetryAt) return true;
    if (connectionRetryCount >= 3) {
      const guard = readErrorRefreshHistory(now);
      if (!guard.ok) {
        status.textContent = guard.message;
        return true;
      }
      if (!recordErrorRefresh(guard.history, now)) {
        status.textContent = "Không lưu được giới hạn tải lại; hãy tải lại trang thủ công.";
        return true;
      }
      if (running || autoStartPending) rememberRunning(true);
      log("Kết nối chưa phục hồi sau 3 lần thử; tự tải lại trang.");
      location.reload();
      return true;
    }
    if (!connectionRetryAt) {
      connectionRetryAt = now + 3000;
      status.textContent = "Lỗi kết nối; chờ 3 giây rồi bấm thử lại.";
      return true;
    }
    const point = button && hitPoint(button);
    if (!point) return true;
    if (!simClick(point, dialog, () => running || autoStartPending)) return true;
    connectionRetryCount++;
    connectionRetryAt = now + Math.min(60000, 10000 * 2 ** (connectionRetryCount - 1));
    log(`Đã bấm thử lại lần ${connectionRetryCount}; chờ game kết nối và lưu lại.`);
    return true;
  }

  const refreshErrorSeen = new WeakMap();
  const refreshedErrors = new WeakSet();
  function tryErrorRefresh(snapshot = errorDialogSnapshot()) {
    if (!running && !autoStartPending) return false;
    if (snapshot.blocked) return false;
    const dialogs = snapshot.dialogs.filter(el => /Oops!\s*Something\s+went\s+wrong!/i.test(el.textContent || ""));
    if (dialogs.length !== 1) return false;
    const dialog = dialogs[0];
    if (refreshedErrors.has(dialog)) return true;
    const now = Date.now();
    if (!refreshErrorSeen.has(dialog)) refreshErrorSeen.set(dialog, now);
    if (now - refreshErrorSeen.get(dialog) < 3000) {
      status.textContent = "Oops! Something went wrong! — chờ 3 giây rồi bấm Refresh.";
      return true;
    }
    const guard = readErrorRefreshHistory(now);
    if (!guard.ok) {
      status.textContent = guard.message;
      return true;
    }
    const button = powerButton(dialog, "Refresh");
    const point = button && hitPoint(button);
    if (!point) {
      status.textContent = "Đã nhận diện lỗi; chờ nút Refresh có thể bấm.";
      return true;
    }
    simClick(point, dialog, () => running || autoStartPending, () => {
      // Persist before clicking: Refresh can unload the page synchronously.
      if (!recordErrorRefresh(guard.history, now)) {
        status.textContent = "Không lưu được giới hạn tải lại; hãy bấm Refresh thủ công.";
        return false;
      }
      refreshedErrors.add(dialog);
      log("Đã gửi Refresh ở hộp thoại Oops! Something went wrong!; chờ game tải lại.");
    });
    return true;
  }

  function waitForDialog() {
    const reason = danger();
    if (reason && reason !== DIALOG_WAIT) {
      stop(reason);
      return true;
    }
    if (reason === DIALOG_WAIT) {
      const snap = errorDialogSnapshot();
      if (dialogWaitAt === null) {
        dialogWaitAt = Date.now();
        log(snap.blocked && captchaCanRun()
          ? "Phát hiện CAPTCHA; đang tự động xử lý..."
          : "Đang chờ hộp thoại đóng; sẽ tự tiếp tục. Nếu có CAPTCHA, hãy xử lý thủ công.", "warn");
      }
      if (snap.blocked && captchaCanRun()) {
        trySolveCaptcha(snap);
      } else if (Date.now() - dialogWaitAt >= 800) {
        handleWaitingDialog(snap);
      }
      return true;
    }
    if (dialogWaitAt !== null) {
      nextDialogActionAt = 0;
      connectionRetryAt = 0;
      connectionRetryCount = 0;
      const elapsed = Math.max(0, Date.now() - dialogWaitAt);
      // Exclude time spent in an unrelated dialog from action timeouts.
      if (power) power.started += elapsed;
      if (saving) saving.started += elapsed;
      if (pending) pending.sentAt += elapsed;
      dialogWaitAt = null;
      log("Hộp thoại đã đóng; tiếp tục tự động.");
    }
    return false;
  }

  const dialogCloseAttempts = new WeakMap();
  const dailyRewardActions = new WeakMap();
  function findRewardLeafLabel(root, pattern) {
    if (!root || typeof root.querySelectorAll !== "function") return null;
    const matches = el => pattern.test((el.textContent || "").trim());
    return [...root.querySelectorAll("span,p,div,button")].find(el =>
      matches(el) && ![...(el.children || [])].some(matches) && visible(el)) || null;
  }
  function findRewardTapPoint(label, panel, dialog) {
    const inside = el => Boolean(el && (el === dialog || dialog.contains(el)));
    const clickTarget = clickableElement(label);
    if (inside(clickTarget)) {
      const pt = hitPoint(clickTarget);
      if (pt) return pt;
    }
    for (let cur = label; inside(cur); cur = cur.parentElement) {
      const pt = hitPoint(cur);
      if (pt) return pt;
      if (cur === dialog) break;
    }
    return (panel && hitPoint(panel)) || hitPoint(dialog) || null;
  }
  function tryCloseDialog(rewardOnly = false, snapshot = errorDialogSnapshot()) {
    if ((!running && !autoStartPending) || power) return false;
    if (snapshot.blocked || !snapshot.dialogs.length) return false;
    const dialog = snapshot.dialogs[snapshot.dialogs.length - 1];
    // Only click a recognised modal's own overlay, never the map underneath it.
    const panel = dialog.querySelector('[id^="headlessui-dialog-panel"],[data-headlessui-dialog-panel],.modal-dialog');
    const yearInReview = /year\s*in\s*review/i.test(dialog.textContent);
    if (yearInReview) {
      const notNow = powerButton(panel || dialog, "Not now");
      const point = notNow && hitPoint(notNow);
      if (point && simClick(point, dialog, () => running || autoStartPending)) {
        log("Year in Review: đã bấm Not now để tiếp tục farm.");
        return true;
      }
    }
    const autoRewardBoxOn = typeof uiEl === "function" && uiEl("auto-reward-box")
      ? Boolean(uiEl("auto-reward-box").checked) : true;
    const dailyReward = /daily\s*reward/i.test(dialog.textContent);
    const rewardCanvas = typeof dialog.querySelector === "function" ? dialog.querySelector("canvas") : null;
    const hasRewardCanvas = Boolean(rewardCanvas && rewardCanvas !== panel);
    const dailyAlreadyClaimed = dailyReward && !hasRewardCanvas &&
      /come\s*back\s*tomorrow|return\s*tomorrow/i.test(dialog.textContent || "");
    const rewardDiscovered = /reward\s*discovered/i.test(dialog.textContent);
    const marketplaceSold = /item\s*sold/i.test(dialog.textContent) &&
      /your\s*item\(s\)\s*sold\s*while\s*you\s*were\s*away/i.test(dialog.textContent);
    const giftReceived = /sent\s*you\s*a\s*gift|gift\s*received|a\s*gift\s*for\s*you|gift\s*opened!/i.test(dialog.textContent);
    const beeSwarm = /bee\s*swarm/i.test(dialog.textContent);
    const collectLabel = !marketplaceSold
      ? findRewardLeafLabel(panel || dialog, /^Tap\s+to\s+collect$/i) ||
        (panel && panel !== dialog ? findRewardLeafLabel(dialog, /^Tap\s+to\s+collect$/i) : null)
      : null;
    const claimButton = powerButton(panel || dialog, "Claim") || (giftReceived ? powerButton(panel || dialog, "Open gift") : null);
    const treasureIcon = typeof dialog.querySelector === "function" ? dialog.querySelector('img[src*="treasure_chest"]') : null;
    const hasTreasureIcon = Boolean(treasureIcon && treasureIcon !== panel);
    const customClaimReward = Boolean(
      claimButton && !dailyReward && !giftReceived && !marketplaceSold && !beeSwarm &&
      (hasTreasureIcon || /airdrop|reward|bonus|referral|gift|chest|prize/i.test(dialog.textContent || ""))
    );
    const openingCanvas = typeof dialog.querySelector === "function"
      ? dialog.querySelector(".cursor-pointer canvas, canvas.pointer-events-none") : null;
    const hasOpeningCanvas = Boolean(
      hasRewardCanvas && !dailyAlreadyClaimed && !marketplaceSold && !giftReceived && !beeSwarm &&
      (
        (openingCanvas && openingCanvas !== panel) ||
        /reward\s*box|love\s*box|tool\s*box|food\s*box|flower\s*box|farmer\s*box|fishing\s*box|buff\s*box|resource\s*box|xp\s*box|streak\s*box|weekly\s*box|mystery\s*box/i.test(dialog.textContent || "")
      )
    );
    const independentReward = (dailyReward && !dailyAlreadyClaimed) || marketplaceSold || giftReceived || beeSwarm;
    const genericReward = rewardDiscovered || customClaimReward || Boolean(collectLabel) || hasOpeningCanvas;
    if (genericReward && !independentReward && !autoRewardBoxOn) {
      dailyRewardActions.delete(dialog);
      return false;
    }
    if (independentReward || genericReward) {
      const continueButton = !marketplaceSold && !claimButton ? powerButton(panel || dialog, "Continue") : null;
      const closeRewardBtn = !marketplaceSold && !claimButton && !continueButton && (giftReceived || beeSwarm)
        ? powerButton(panel || dialog, "Close") : null;
      const button = claimButton || continueButton || closeRewardBtn;
      const openLabel = !button && !collectLabel
        ? findRewardLeafLabel(panel || dialog, /^Tap\s+to\s+open$/i) ||
          (panel && panel !== dialog ? findRewardLeafLabel(dialog, /^Tap\s+to\s+open$/i) : null)
        : null;
      // Let tryOpenRewardBox handle the "Tap to open" chest step even when titled "Daily Reward".
      if (openLabel) return false;
      const action = claimButton ? "Claim" : closeRewardBtn ? "Close" : continueButton ? "Continue" : "Tap to collect";
      const stage = marketplaceSold ? "Marketplace" : rewardDiscovered ? "Reward Discovered" : customClaimReward ? "Hộp quà" : giftReceived ? "Gift" : beeSwarm ? "Bee Swarm" : dailyReward ? "Daily Reward" : hasOpeningCanvas ? "Hộp quà" : "Reward";
      const actionKey = `${stage}:${action}`;
      const previous = dailyRewardActions.get(dialog);
      const attempt = previous?.actionKey === actionKey ? previous : null;
      // Wait for the reward animation/response rather than closing the panel prematurely.
      if (!button && !collectLabel) {
        status.textContent = (dailyReward || hasOpeningCanvas) && hasRewardCanvas
          ? `${dailyReward ? "Daily Reward" : "Hộp quà"}: đang chờ hộp thưởng mở xong (Tap to collect).`
          : `${stage}: đang chờ nút Claim / Continue / Tap to collect.`;
        return true;
      }
      if (attempt && Date.now() - attempt.at < 5000) return true;
      if (attempt?.count >= 3) {
        status.textContent = `${stage}: chưa có phản hồi sau 3 lần; hãy nhận thưởng thủ công.`;
        return true;
      }
      const point = button ? hitPoint(button) : findRewardTapPoint(collectLabel, panel, dialog);
      if (!point) return true;
      const clicked = button
        ? simClick(point, dialog, () => running || autoStartPending)
        : simPointerClick(point, dialog, () => running || autoStartPending);
      if (clicked) {
        dailyRewardActions.set(dialog, { actionKey, at: Date.now(), count: (attempt?.count || 0) + 1 });
        log(`${stage}: đã bấm ${action}; chờ game phản hồi.`);
      }
      return true;
    }
    dailyRewardActions.delete(dialog);
    if (rewardOnly || snapshot.dialogs.length !== 1 || !uiEl("auto-close-dialog").checked) return false;
    if (!panel || !visible(panel)) return false;
    const closeAttempt = dialogCloseAttempts.get(dialog);
    if (closeAttempt && (Date.now() - closeAttempt.at < 2000 || closeAttempt.count >= 3)) return false;
    const findCloseBtn = () => {
      const closes = [...new Set([...panel.querySelectorAll('button,[role="button"],img,[aria-label],[title]')]
        .filter(el => {
          const label = [el.getAttribute("alt"), el.getAttribute("aria-label"), el.getAttribute("title"),
            el.getAttribute("src")].filter(Boolean).join(" ");
          return visible(el) && (/close|cross|exit/i.test(label) || /^(?:Close|×|✕|✖|X)$/.test(el.textContent?.trim()));
        }).map(clickableElement).filter(el => el && panel.contains(el) && visible(el) && hitPoint(el)))];
      return closes.length === 1 ? closes[0] : (powerButton(panel, "Close") || powerCloseButton(dialog));
    };
    const isDisasterAfterContinue = /special\s*event\s*[-–—:]\s*(tsunami|tornado|great\s*freeze)/i.test(dialog.textContent) &&
      continuedDisasters.has(dialog);
    // Prefer clicking outside on attempt 1 (except post-Continue weather notices), then fall back to Close/X.
    if (!isDisasterAfterContinue && !closeAttempt) {
      const r = panel.getBoundingClientRect();
      const points = [[r.left - 16, r.top + r.height / 2], [r.right + 16, r.top + r.height / 2],
        [r.left + r.width / 2, r.top - 16], [r.left + r.width / 2, r.bottom + 16]];
      for (const [x, y] of points) {
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        const hit = document.elementFromPoint(x, y);
        if (!hit || !dialog.contains(hit) || panel.contains(hit) ||
          hit.closest('button,a,input,select,textarea,[role="button"]')) continue;
        dialogCloseAttempts.set(dialog, { at: Date.now(), count: 1 });
        simPointerClick({ x, y, hit }, dialog, () => running || autoStartPending);
        log("Đã bấm ngoài hộp thoại; chờ đóng để tiếp tục.");
        return true;
      }
    }
    const closeBtn = findCloseBtn();
    const closePoint = closeBtn && hitPoint(closeBtn);
    if (closePoint) {
      dialogCloseAttempts.set(dialog, { at: Date.now(), count: (closeAttempt?.count || 0) + 1 });
      simClick(closePoint, dialog, () => running || autoStartPending);
      log(isDisasterAfterContinue
        ? "Đã bấm đóng thông báo thiên tai sau Continue; chờ tiếp tục farm."
        : "Đã bấm nút đóng hộp thoại (Close/×); chờ tiếp tục farm.");
      return true;
    }
    return false;
  }


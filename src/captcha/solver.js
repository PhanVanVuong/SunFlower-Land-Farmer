const CAPTCHA_SOLVER_CONFIG = {
    rotate: {
      stepDeg: 45,       // Verified from RotateCollectibleGame.tsx: STEPS = 8 (360 / 8)
      clickDelayMs: 260, // uncalibrated: > 200ms CSS transition-transform duration-200
      maxRotateClicks: 10,
      // Optional: endpoint nhận { imageBase64 } -> trả { stepsRight: 0 | 1 | 2 | 3 }
      visionApiUrl: null,
    },
    dragCrop: {
      // Verified from PuzzleDragGame.tsx: 300x150 canvas, PIECE_SIZE=36, TOLERANCE=12, silhouette=#3e2731
      canvasWidth: 300,
      canvasHeight: 150,
      pieceSize: 36,
      pieceStartX: 15,
      slotRgb: [62, 39, 49], // #3e2731
      slotColorTol: 24,      // uncalibrated: L1 RGB tolerance for #3e2731
      minSlotPixels: 25,     // uncalibrated
      bgDiffThreshold: 45,   // uncalibrated: L1 RGB distance from grass background
      minCropPixels: 25,     // uncalibrated
      dragSteps: 20,         // uncalibrated
      stepDelayMs: 16,       // uncalibrated
      releaseDelayMs: 24,    // uncalibrated: wait 1-2 frames before pointerup
    },
    chest: {
      clickDelayMs: 250,     // uncalibrated
    },
    // Verified from Captcha.tsx: 400ms snap (PuzzleDragGame) + 1800ms FEEDBACK_MS
    feedbackWaitMs: 2400,
    cooldownMs: 3000,
    maxAttemptsPerDialog: 2, // Verified from Captcha.tsx: MAX_FAILURES = 2
  };

  let captchaSolving = false;
  let nextCaptchaAttemptAt = 0;
  let lastCaptchaSolvedAt = 0;
  const captchaDialogAttempts = new WeakMap();
  const captchaSleep = ms => new Promise(resolve => window.setTimeout(resolve, ms));
  const captchaCanRun = () => (running || autoStartPending) && Boolean(uiEl("auto-solve-captcha")?.checked);

  function captureCaptchaImageData(el) {
    const width = el.naturalWidth || el.width || el.clientWidth;
    const height = el.naturalHeight || el.height || el.clientHeight;
    if (!width || !height) return null;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(el, 0, 0, width, height);
    try {
      return { width, height, data: ctx.getImageData(0, 0, width, height).data };
    } catch (err) {
      console.error("[AutoBot][Captcha] Không đọc được pixel (CORS tainted canvas):", err);
      return null;
    }
  }

  function captchaElementToBase64(el) {
    const width = el.naturalWidth || el.width || el.clientWidth;
    const height = el.naturalHeight || el.height || el.clientHeight;
    if (!width || !height) return null;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(el, 0, 0, width, height);
    try {
      return canvas.toDataURL("image/png");
    } catch (err) {
      console.error("[AutoBot][Captcha] Không xuất được base64 (CORS tainted canvas):", err);
      return null;
    }
  }

  function getCaptchaDialogs(snapshot) {
    const dialogs = [...(snapshot?.allDialogs || [])].reverse().filter(visible);
    if (dialogs.length) return dialogs;
    return [...document.querySelectorAll('[role="dialog"],[aria-modal="true"]')].reverse().filter(visible);
  }

  function findCaptchaLockoutContext(snapshot) {
    const rawLock = window.localStorage?.getItem("captcha.lockedUntil");
    const lockedUntil = Number(rawLock);
    const localLocked = Number.isFinite(lockedUntil) && lockedUntil > Date.now();

    for (const root of getCaptchaDialogs(snapshot)) {
      const hasStopwatch = [...root.querySelectorAll("img")].some(
        el => visible(el) && /icons\/stopwatch/i.test(el.currentSrc || el.getAttribute("src") || "")
      );
      const hasGameControls = Boolean(
        root.querySelector("canvas") ||
        [...root.querySelectorAll("img")].some(el => /arrow_(?:left|right)/i.test(el.currentSrc || el.getAttribute("src") || ""))
      );
      if (hasStopwatch && !hasGameControls) {
        return { root, lockedUntil: localLocked ? lockedUntil : null };
      }
    }
    return null;
  }

  function isCaptchaFeedbackVisible(root) {
    if (!root || !root.isConnected || !visible(root)) return { done: true, outcome: "closed" };
    const imgs = [...root.querySelectorAll("img")].filter(visible);
    if (imgs.some(el => /icons\/confirm/i.test(el.currentSrc || el.getAttribute("src") || ""))) {
      return { done: true, outcome: "correct" };
    }
    if (imgs.some(el => /icons\/cancel/i.test(el.currentSrc || el.getAttribute("src") || ""))) {
      // Distinguish full-screen wrong feedback (w-12) from small failure counter icons
      const bigCancel = imgs.some(el => {
        if (!/icons\/cancel/i.test(el.currentSrc || el.getAttribute("src") || "")) return false;
        const r = el.getBoundingClientRect();
        return r.width >= 36;
      });
      if (bigCancel) return { done: true, outcome: "wrong" };
    }
    return { done: false, outcome: "pending" };
  }

  async function waitCaptchaOutcome(root, timeoutMs = CAPTCHA_SOLVER_CONFIG.feedbackWaitMs) {
    const deadline = Date.now() + timeoutMs;
    let sawCorrect = false;
    while (Date.now() < deadline) {
      if (!captchaCanRun()) return false;
      const state = isCaptchaFeedbackVisible(root);
      if (state.outcome === "closed") return true;
      if (state.outcome === "wrong") return false;
      if (state.outcome === "correct") sawCorrect = true;
      await captchaSleep(150);
    }
    if (!root || !root.isConnected || !visible(root)) return true;
    return sawCorrect;
  }

  function findRotateContext(snapshot) {
    const dialogs = getCaptchaDialogs(snapshot);
    for (const root of dialogs) {
      const media = [...root.querySelectorAll("img")].filter(visible);
      const leftArrowImg = media.find(el => /arrow_left/i.test(el.currentSrc || el.getAttribute("src") || ""));
      const rightArrowImg = media.find(el => /arrow_right/i.test(el.currentSrc || el.getAttribute("src") || ""));
      if (!leftArrowImg || !rightArrowImg) continue;

      const rotateLeftBtn = clickableElement(leftArrowImg) || leftArrowImg.closest('button,[role="button"]');
      const rotateRightBtn = clickableElement(rightArrowImg) || rightArrowImg.closest('button,[role="button"]');
      if (!rotateLeftBtn || !rotateRightBtn || rotateLeftBtn === rotateRightBtn) continue;

      const nonArrow = media.filter(el => el !== leftArrowImg && el !== rightArrowImg && !el.closest('button,[role="button"]'));
      const img = nonArrow.find(el => getInlineCssRotationDegrees(el) !== null) ||
        nonArrow.find(el => getCssRotationDegrees(el) !== null) ||
        nonArrow.sort((a, b) => {
          const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
          return (rb.width * rb.height) - (ra.width * ra.height);
        })[0] ||
        null;

      const buttons = [...root.querySelectorAll('button,[role="button"]')].filter(visible);
      const submitBtn = buttons.find(b => b !== rotateLeftBtn && b !== rotateRightBtn && b.textContent?.trim().toLowerCase() === "submit") ||
        buttons.find(b => b !== rotateLeftBtn && b !== rotateRightBtn) ||
        null;

      if (img && submitBtn) {
        return { root, img, rotateLeftBtn, rotateRightBtn, submitBtn };
      }
    }
    return null;
  }

  function normalizeAngleDeg(deg) {
    return ((Math.round(deg) % 360) + 360) % 360;
  }

  function parseRotationString(str) {
    if (!str || str === "none") return null;
    const degMatch = str.match(/rotate(?:Z)?\(\s*(-?\d+(?:\.\d+)?)deg\s*\)/i) ||
      str.match(/^\s*(-?\d+(?:\.\d+)?)deg\s*$/i);
    if (degMatch) {
      const deg = Number(degMatch[1]);
      return Number.isFinite(deg) ? normalizeAngleDeg(deg) : null;
    }
    const radMatch = str.match(/rotate(?:Z)?\(\s*(-?\d+(?:\.\d+)?)rad\s*\)/i) ||
      str.match(/^\s*(-?\d+(?:\.\d+)?)rad\s*$/i);
    if (radMatch) {
      const rad = Number(radMatch[1]);
      return Number.isFinite(rad) ? normalizeAngleDeg(rad * (180 / Math.PI)) : null;
    }
    const turnMatch = str.match(/rotate(?:Z)?\(\s*(-?\d+(?:\.\d+)?)turn\s*\)/i) ||
      str.match(/^\s*(-?\d+(?:\.\d+)?)turn\s*$/i);
    if (turnMatch) {
      const turn = Number(turnMatch[1]);
      return Number.isFinite(turn) ? normalizeAngleDeg(turn * 360) : null;
    }
    const matMatch = str.match(/^matrix(?:3d)?\(([^)]+)\)$/);
    if (matMatch) {
      const values = matMatch[1].split(",").map(Number);
      if (values.length >= 2 && values.every(Number.isFinite)) {
        const [a, b] = values;
        return normalizeAngleDeg(Math.atan2(b, a) * (180 / Math.PI));
      }
    }
    return null;
  }

  function getInlineCssRotationDegrees(el) {
    for (const target of [el, el.parentElement]) {
      if (!target || !target.style) continue;
      const inlineAngle = parseRotationString(target.style.transform) ??
        parseRotationString(target.style.rotate);
      if (inlineAngle !== null) return inlineAngle;
    }
    return null;
  }

  function getCssRotationDegrees(el) {
    // 1. Prefer inline style first so CSS transition interpolation never causes overshoot
    const inlineAngle = getInlineCssRotationDegrees(el);
    if (inlineAngle !== null) return inlineAngle;
    // 2. Fallback to computed style (supports matrix, matrix3d, and standalone CSS rotate)
    for (const target of [el, el.parentElement]) {
      if (!target) continue;
      const style = window.getComputedStyle(target);
      const computedAngle = parseRotationString(style.transform || style.webkitTransform) ??
        parseRotationString(style.rotate);
      if (computedAngle !== null) return computedAngle;
    }
    return null;
  }

  async function detectRotateStepsFromPixels(imgEl) {
    if (!CAPTCHA_SOLVER_CONFIG.rotate.visionApiUrl) {
      log("CAPTCHA Rotate: ảnh không có CSS rotate và chưa cấu hình visionApiUrl; hãy xử lý thủ công.", "warn");
      return null;
    }
    const imageBase64 = captchaElementToBase64(imgEl);
    if (!imageBase64) return null;
    const res = await fetch(CAPTCHA_SOLVER_CONFIG.rotate.visionApiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64 }),
    });
    if (!res.ok) throw new Error(`Vision API HTTP ${res.status}`);
    const data = await res.json();
    const steps = Number(data?.stepsRight);
    return Number.isInteger(steps) && steps >= 0 && steps <= 7 ? steps : null;
  }

  function clickCaptchaButton(btn, root) {
    const point = hitPoint(btn);
    if (point) return simClick(point, root, captchaCanRun);
    if (!captchaCanRun() || !btn.isConnected) return false;
    btn.click();
    _snapTick = -1;
    return true;
  }

  function angleDistanceToZero(deg) {
    const n = ((deg % 360) + 360) % 360;
    return Math.min(n, 360 - n);
  }

  async function solveRotateCaptcha(ctx) {
    const { root, img, rotateLeftBtn, rotateRightBtn, submitBtn } = ctx;
    const cssDeg = getCssRotationDegrees(img);

    if (cssDeg === null) {
      const stepsRight = await detectRotateStepsFromPixels(img);
      if (stepsRight === null) return false;
      const plan = stepsRight > 4
        ? { direction: "left", clicks: 8 - stepsRight }
        : { direction: "right", clicks: stepsRight };
      const clicks = Math.min(plan.clicks, CAPTCHA_SOLVER_CONFIG.rotate.maxRotateClicks);
      const targetBtn = plan.direction === "left" && rotateLeftBtn ? rotateLeftBtn : rotateRightBtn;
      for (let i = 0; i < clicks; i++) {
        if (!captchaCanRun() || !targetBtn.isConnected || !visible(root)) return false;
        if (!clickCaptchaButton(targetBtn, root)) return false;
        await captchaSleep(CAPTCHA_SOLVER_CONFIG.rotate.clickDelayMs);
      }
      if (!captchaCanRun() || !submitBtn.isConnected || !visible(root)) return false;
      if (!clickCaptchaButton(submitBtn, root)) return false;
      const verified = await waitCaptchaOutcome(root);
      if (verified) log("CAPTCHA Rotate (Vision): đã xoay và xác nhận thành công.", "success");
      return verified;
    }

    // Closed-loop CSS rotation (RotateCollectibleGame.tsx: 45°/step, inline style.transform)
    let preferLeft = cssDeg > 0 && cssDeg <= 180;
    let unchangedStreak = 0;
    for (let i = 0; i < CAPTCHA_SOLVER_CONFIG.rotate.maxRotateClicks; i++) {
      const currentDeg = getCssRotationDegrees(img);
      if (currentDeg === null) return false;
      const distBefore = angleDistanceToZero(currentDeg);
      if (distBefore <= 5) break;

      const btn = preferLeft && rotateLeftBtn ? rotateLeftBtn : rotateRightBtn;
      if (!captchaCanRun() || !btn.isConnected || !visible(root)) return false;
      if (!clickCaptchaButton(btn, root)) return false;
      await captchaSleep(CAPTCHA_SOLVER_CONFIG.rotate.clickDelayMs);

      const nextDeg = getCssRotationDegrees(img);
      if (nextDeg === null) return false;
      const distAfter = angleDistanceToZero(nextDeg);
      if (distAfter <= 5) break;
      if (nextDeg === currentDeg) {
        if (++unchangedStreak >= 3) break;
        continue;
      }
      unchangedStreak = 0;
      if (distAfter > distBefore) preferLeft = !preferLeft;
    }

    const finalDeg = getCssRotationDegrees(img);
    if (finalDeg === null || angleDistanceToZero(finalDeg) > 5) {
      log(`CAPTCHA Rotate: góc cuối còn ${finalDeg}° sau khi xoay; dừng để tránh bấm Submit sai.`, "warn");
      return false;
    }

    if (!captchaCanRun() || !submitBtn.isConnected || !visible(root)) return false;
    if (!clickCaptchaButton(submitBtn, root)) return false;

    const verified = await waitCaptchaOutcome(root);
    if (verified) log("CAPTCHA Rotate: đã xoay về 0° và xác nhận thành công.", "success");
    return verified;
  }

  function findDragCropContext(snapshot) {
    for (const root of getCaptchaDialogs(snapshot)) {
      const canvas = [...root.querySelectorAll("canvas")].find(el => {
        if (!visible(el)) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 150 || r.height < 80) return false;
        // Verified from PuzzleDragGame.tsx: intrinsic 300x150 (aspect 2:1)
        const isExact = el.width === CAPTCHA_SOLVER_CONFIG.dragCrop.canvasWidth &&
          el.height === CAPTCHA_SOLVER_CONFIG.dragCrop.canvasHeight;
        const ratio = r.width / r.height;
        return isExact || (ratio >= 1.7 && ratio <= 2.3);
      });
      if (canvas) return { root, canvas };
    }
    return null;
  }

  function analyzeDragCropCanvas(canvas) {
    const img = captureCaptchaImageData(canvas);
    if (!img) return null;
    const { width, height, data } = img;
    const cfg = CAPTCHA_SOLVER_CONFIG.dragCrop;
    const [slotR, slotG, slotB] = cfg.slotRgb;
    const scaleX = width / cfg.canvasWidth;
    const scaleY = height / cfg.canvasHeight;

    // 1. Find empty silhouette slot (#3e2731) in the right half (PuzzleDragGame.tsx: x >= CANVAS_WIDTH/2 + 20)
    const slotMinX = Math.max(0, Math.floor(width * 0.5));
    let slotCount = 0, slotSumX = 0, slotSumY = 0;
    for (let y = 0; y < height; y++) {
      for (let x = slotMinX; x < width; x++) {
        const p = (y * width + x) * 4;
        if (data[p + 3] < 200) continue;
        const dist = Math.abs(data[p] - slotR) + Math.abs(data[p + 1] - slotG) + Math.abs(data[p + 2] - slotB);
        if (dist <= cfg.slotColorTol) {
          slotCount++;
          slotSumX += x;
          slotSumY += y;
        }
      }
    }
    if (slotCount < cfg.minSlotPixels) return null;
    const slot = { cx: slotSumX / slotCount, cy: slotSumY / slotCount };

    // 2. Estimate grass background color from the guaranteed-empty middle strip (x in [70..140])
    const midX0 = Math.floor(70 * scaleX);
    const midX1 = Math.min(width, Math.floor(140 * scaleX));
    const bucketCounts = new Map();
    let bestBucket = 0, bestCount = 0;
    for (let y = 0; y < height; y += 2) {
      for (let x = midX0; x < midX1; x += 2) {
        const p = (y * width + x) * 4;
        if (data[p + 3] < 200) continue;
        const key = ((data[p] >> 4) << 8) | ((data[p + 1] >> 4) << 4) | (data[p + 2] >> 4);
        const c = (bucketCounts.get(key) || 0) + 1;
        bucketCounts.set(key, c);
        if (c > bestCount) { bestCount = c; bestBucket = key; }
      }
    }
    const bgR = ((bestBucket >> 8) & 0xf) * 16 + 8;
    const bgG = ((bestBucket >> 4) & 0xf) * 16 + 8;
    const bgB = (bestBucket & 0xf) * 16 + 8;

    // 3. Find draggable crop inside its fixed left strip (PuzzleDragGame.tsx: x=15, size=36)
    const cropX0 = Math.max(0, Math.floor((cfg.pieceStartX - 2) * scaleX));
    const cropX1 = Math.min(width, Math.ceil((cfg.pieceStartX + cfg.pieceSize + 2) * scaleX));
    const cropY0 = Math.max(0, Math.floor(8 * scaleY));
    const cropY1 = Math.min(height, Math.ceil((cfg.canvasHeight - 8) * scaleY));

    let cropCount = 0, cropSumX = 0, cropSumY = 0;
    for (let y = cropY0; y < cropY1; y++) {
      for (let x = cropX0; x < cropX1; x++) {
        const p = (y * width + x) * 4;
        if (data[p + 3] < 128) continue;
        const diff = Math.abs(data[p] - bgR) + Math.abs(data[p + 1] - bgG) + Math.abs(data[p + 2] - bgB);
        if (diff >= cfg.bgDiffThreshold) {
          cropCount++;
          cropSumX += x;
          cropSumY += y;
        }
      }
    }
    if (cropCount < cfg.minCropPixels) return null;
    const crop = { cx: cropSumX / cropCount, cy: cropSumY / cropCount };

    if (!Number.isFinite(crop.cx) || !Number.isFinite(crop.cy) || !Number.isFinite(slot.cx) || !Number.isFinite(slot.cy)) {
      return null;
    }
    return { width, height, crop, slot };
  }

  async function dragCanvasPointer(canvas, startX, startY, endX, endY) {
    const { dragSteps, stepDelayMs, releaseDelayMs } = CAPTCHA_SOLVER_CONFIG.dragCrop;
    let lastX = startX, lastY = startY;
    const fire = (type, clientX, clientY, buttons) => {
      const opts = {
        bubbles: true, cancelable: true, composed: true,
        view: typeof unsafeWindow !== "undefined" ? unsafeWindow : window,
        clientX, clientY, button: 0, buttons,
        pointerId: 1, pointerType: "mouse", isPrimary: true,
      };
      canvas.dispatchEvent(new PointerEvent(type, opts));
    };

    fire("pointerdown", startX, startY, 1);
    try {
      for (let i = 1; i <= dragSteps; i++) {
        if (!captchaCanRun() || !canvas.isConnected) return false;
        const t = i / dragSteps;
        const eased = 1 - Math.pow(1 - t, 3);
        lastX = startX + (endX - startX) * eased;
        lastY = startY + (endY - startY) * eased;
        fire("pointermove", lastX, lastY, 1);
        await captchaSleep(stepDelayMs);
      }
      lastX = endX;
      lastY = endY;
      fire("pointermove", lastX, lastY, 1);
      await captchaSleep(releaseDelayMs);
      return true;
    } finally {
      if (canvas.isConnected) fire("pointerup", lastX, lastY, 0);
    }
  }

  async function solveDragCropCaptcha(ctx) {
    const { root, canvas } = ctx;
    const analysis = analyzeDragCropCanvas(canvas);
    if (!analysis) {
      log("CAPTCHA Drag Crop: không tìm thấy silhouette #3e2731 hoặc cây ở mép trái.", "warn");
      return false;
    }

    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / analysis.width;
    const scaleY = rect.height / analysis.height;
    const startX = rect.left + analysis.crop.cx * scaleX;
    const startY = rect.top + analysis.crop.cy * scaleY;
    const endX = rect.left + analysis.slot.cx * scaleX;
    const endY = rect.top + analysis.slot.cy * scaleY;

    const dragged = await dragCanvasPointer(canvas, startX, startY, endX, endY);
    if (!dragged) return false;

    const verified = await waitCaptchaOutcome(root);
    if (verified) {
      log(`CAPTCHA Drag Crop: đã kéo (${Math.round(analysis.crop.cx)}, ${Math.round(analysis.crop.cy)}) → (${Math.round(analysis.slot.cx)}, ${Math.round(analysis.slot.cy)}) và xác nhận thành công.`, "success");
    }
    return verified;
  }

  // Verified from ChestCaptcha.tsx: relative wrapper with full-width background <img> + absolute w-16 chest <img> with perspective(9cm)
  function findChestCaptchaContext(snapshot) {
    for (const root of getCaptchaDialogs(snapshot)) {
      const containers = [...root.querySelectorAll("div.relative")].filter(visible);
      for (const box of containers) {
        const imgs = [...box.querySelectorAll("img")].filter(visible);
        if (imgs.length !== 2) continue;
        const chestImg = imgs.find(el =>
          el.classList.contains("absolute") &&
          (/perspective\(9cm\)/i.test(el.style.transform || "") || el.classList.contains("w-16"))
        );
        const bgImg = imgs.find(el => el !== chestImg);
        if (!chestImg || !bgImg) continue;
        const bgRect = bgImg.getBoundingClientRect();
        const chestRect = chestImg.getBoundingClientRect();
        if (bgRect.width >= 150 && chestRect.width >= 20 && chestRect.width < bgRect.width * 0.5) {
          return { root, chestImg };
        }
      }
    }
    return null;
  }

  async function solveChestCaptcha(ctx) {
    const { root, chestImg } = ctx;
    if (!captchaCanRun() || !chestImg.isConnected || !visible(chestImg)) return false;
    if (!clickCaptchaButton(chestImg, root)) return false;
    await captchaSleep(CAPTCHA_SOLVER_CONFIG.chest.clickDelayMs);
    const closed = !chestImg.isConnected || !visible(chestImg);
    if (closed) log("CAPTCHA Chest: đã bấm trúng rương.", "success");
    return closed;
  }

  // Verified from StopTheGoblins.tsx: 4x4 grid of 16 w-1/4 tiles with perspective(9cm) imgs; 3 fails triggers bot.detected
  function findStopTheGoblinsContext(snapshot) {
    for (const root of getCaptchaDialogs(snapshot)) {
      const transformedImgs = [...root.querySelectorAll("img")].filter(
        el => visible(el) && /perspective\(9cm\)/i.test(el.style.transform || "")
      );
      if (transformedImgs.length >= 10) {
        return { root };
      }
    }
    return null;
  }

  function trySolveCaptcha(snapshot = errorDialogSnapshot()) {
    if (!captchaCanRun() || !snapshot.blocked) return false;
    if (captchaSolving || Date.now() < nextCaptchaAttemptAt) return true;

    const lockCtx = findCaptchaLockoutContext(snapshot);
    if (lockCtx) {
      const mins = lockCtx.lockedUntil ? Math.max(1, Math.ceil((lockCtx.lockedUntil - Date.now()) / 60000)) : 5;
      status.textContent = `CAPTCHA đang bị khóa (~${mins} phút); dừng an toàn.`;
      if (running) {
        if (typeof playAlertBeep === "function") playAlertBeep();
        stop(`Dừng an toàn: CAPTCHA đang bị khóa 5 phút; hãy chờ hết đếm ngược.`);
      }
      return true;
    }

    const goblinsCtx = findStopTheGoblinsContext(snapshot);
    if (goblinsCtx) {
      status.textContent = "Phát hiện CAPTCHA Stop the Goblins; cần bấm thủ công.";
      if (running) {
        if (typeof playAlertBeep === "function") playAlertBeep();
        stop("Dừng an toàn: CAPTCHA Stop the Goblins (sai 3 lần sẽ báo bot.detected); hãy bấm thủ công.");
      }
      return true;
    }

    const rotateCtx = findRotateContext(snapshot);
    const dragCropCtx = rotateCtx ? null : findDragCropContext(snapshot);
    const chestCtx = (rotateCtx || dragCropCtx) ? null : findChestCaptchaContext(snapshot);
    const activeCtx = rotateCtx || dragCropCtx || chestCtx;
    if (!activeCtx) return false;

    const mode = rotateCtx ? "Rotate" : dragCropCtx ? "Drag Crop" : "Chest";
    const maxFails = Math.min(10, Math.max(1, Math.floor(Number(uiEl("captcha-max-fails")?.value || CAPTCHA_SOLVER_CONFIG.maxAttemptsPerDialog))));
    const attemptLimit = Math.min(maxFails, CAPTCHA_SOLVER_CONFIG.maxAttemptsPerDialog);
    const attempts = captchaDialogAttempts.get(activeCtx.root) || 0;
    if (attempts >= attemptLimit) {
      status.textContent = `Tự giải CAPTCHA thất bại sau ${attempts} lần; hãy xử lý thủ công.`;
      if (running) {
        if (typeof playAlertBeep === "function") playAlertBeep();
        stop(`Dừng an toàn: tự giải CAPTCHA (${mode}) thất bại liên tiếp; hãy xử lý thủ công.`);
      }
      return true;
    }

    captchaDialogAttempts.set(activeCtx.root, attempts + 1);
    captchaSolving = true;
    log(`Đang tự động giải CAPTCHA (${mode}) lần ${attempts + 1}...`);

    const runner = rotateCtx
      ? solveRotateCaptcha(rotateCtx)
      : dragCropCtx
        ? solveDragCropCaptcha(dragCropCtx)
        : solveChestCaptcha(chestCtx);

    for (const t of [saltTask, cookingTask, axeRestockTask, seedBuyTask, henTask, henTask?.mix]) {
      if (t) t.captchaInterrupted = true;
    }
    const handleOutcome = solved => {
      if (solved) {
        lastCaptchaSolvedAt = Date.now();
        captchaConsecutiveFails = 0;
        return;
      }
      const res = typeof recordCaptchaOutcome === "function"
        ? recordCaptchaOutcome(captchaConsecutiveFails, false, maxFails)
        : { fails: captchaConsecutiveFails + 1, shouldStop: captchaConsecutiveFails + 1 >= maxFails, limit: maxFails };
      captchaConsecutiveFails = res.fails;
      if (res.shouldStop && running) {
        if (typeof playAlertBeep === "function") playAlertBeep();
        stop(`Dừng an toàn: giải CAPTCHA thất bại ${res.fails}/${res.limit} lần liên tiếp; hãy xử lý thủ công.`);
      }
    };
    runner
      .then(ok => handleOutcome(Boolean(ok)))
      .catch(err => {
        console.error("[AutoBot][Captcha] Lỗi khi giải:", err);
        handleOutcome(false);
      })
      .finally(() => {
        captchaSolving = false;
        _snapTick = -1;
        nextCaptchaAttemptAt = Date.now() + CAPTCHA_SOLVER_CONFIG.cooldownMs;
      });
    return true;
  }

  const captchaSuccessAttempts = new WeakMap();
  function tryContinueCaptchaSuccess(snapshot = errorDialogSnapshot()) {
    if (!captchaCanRun() || snapshot.blocked) return false;
    let dialog = null, button = null;
    const containers = [];
    for (let i = snapshot.allDialogs.length - 1; i >= 0; i--) {
      const d = snapshot.allDialogs[i];
      const panels = [...d.querySelectorAll('[id^="headlessui-dialog-panel"],[data-headlessui-dialog-panel],.modal-dialog')].filter(visible);
      for (let j = panels.length - 1; j >= 0; j--) containers.push(panels[j]);
      containers.push(d);
    }
    for (const candidate of containers) {
      const compact = (candidate.textContent || "").replace(/\s+/g, " ").trim();
      if (!(/\bsuccess!/i.test(compact) || /\bwoohoo/i.test(compact)) || compact.length > 160) continue;
      const btn = powerButton(candidate, "Continue") || powerButton(candidate, "Claim") || powerButton(candidate, "Close");
      if (btn) { dialog = candidate; button = btn; break; }
    }
    if (!dialog && lastCaptchaSolvedAt && Date.now() - lastCaptchaSolvedAt < 30000) {
      for (const btn of document.querySelectorAll('button,[role="button"]')) {
        if (!visible(btn) || btn.closest('[disabled],[aria-disabled="true"],[inert]')) continue;
        const label = (btn.textContent || "").trim().toLowerCase();
        if (label !== "continue" && label !== "claim") continue;
        for (let p = btn.parentElement, depth = 0; p && depth < 6 && p !== document.body; p = p.parentElement, depth++) {
          const compact = (p.textContent || "").replace(/\s+/g, " ").trim();
          if ((/\bsuccess!/i.test(compact) || /\bwoohoo/i.test(compact)) && compact.length <= 160) {
            dialog = p; button = btn; break;
          }
        }
        if (dialog) break;
      }
    }
    if (!dialog || !button) return false;

    const prev = captchaSuccessAttempts.get(dialog);
    if (prev && Date.now() - prev.at < 2000) return true;
    if (prev?.count >= 3) {
      status.textContent = "CAPTCHA Success/Reward: chưa đóng sau 3 lần bấm; hãy bấm thủ công.";
      return true;
    }

    if (clickCaptchaButton(button, dialog)) {
      captchaConsecutiveFails = 0;
      captchaSuccessAttempts.set(dialog, { at: Date.now(), count: (prev?.count || 0) + 1 });
      log("CAPTCHA Success/Reward: đã bấm xác nhận; chờ đóng hộp thoại.", "success");
    }
    return true;
  }
  const CAPTCHA_SOLVER_CONFIG = {
    // Build-dependent DOM selectors — UNVERIFIED, cần inspect lại bằng DevTools (F12) trên game thật
    rotate: {
      selectors: {
        modalContainer: '[data-testid="captcha-modal"]',
        captchaImage: 'img[alt="captcha"]',
        rotateLeftBtn: 'button[aria-label="Rotate Left"]',
        rotateRightBtn: 'button[aria-label="Rotate Right"]',
      },
      clickDelayMs: 300, // uncalibrated
      maxRotateClicks: 16,
      // Optional: endpoint nhận { imageBase64 } -> trả { stepsRight: 0 | 1 | 2 | 3 }
      visionApiUrl: null,
    },
    jigsaw: {
      selectors: {
        modalContainer: '[data-testid="jigsaw-modal"]',
        bgCanvasOrImg: 'canvas.jigsaw-bg, img.jigsaw-bg',
        pieceCanvasOrImg: 'canvas.jigsaw-piece, img.jigsaw-piece',
        sliderHandle: '[role="slider"], .slider-handle, input[type="range"]',
      },
      scan: {
        minXRatio: 0.2,    // uncalibrated
        maxXRatio: 0.92,   // uncalibrated
        stepPx: 2,
        edgeThreshold: 35, // uncalibrated
      },
      drag: {
        steps: 24,         // uncalibrated
        stepDelayMs: 16,   // uncalibrated
        maxDistancePx: 500,
      },
    },
    dragCrop: {
      // Verified from DOM dump: single <canvas> (~454x227) with onPointerDown/Move/Up
      bgDiffThreshold: 55, // uncalibrated: L1 RGB distance from median grass background
      minBlobPixels: 80,   // uncalibrated: filter out tiny grass tufts & decorative flowers
      sampleStep: 2,       // downsample step for fast connected-component scan
      dragSteps: 22,       // uncalibrated
      stepDelayMs: 16,     // uncalibrated
    },
    cooldownMs: 3000,
    maxAttemptsPerDialog: 3,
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

  function findRotateContext(snapshot) {
    let root = document.querySelector(CAPTCHA_SOLVER_CONFIG.rotate.selectors.modalContainer) ||
      [...snapshot.allDialogs].reverse().find(el => /rotate the item until it is upright/i.test(el.textContent || "")) ||
      null;
    if (!root) {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (node.nodeValue && /rotate the item until it is upright/i.test(node.nodeValue)) {
          root = node.parentElement?.closest('[role="dialog"],[aria-modal="true"],div');
          break;
        }
      }
    }
    if (!root || !visible(root)) return null;

    const media = [...root.querySelectorAll("img, canvas")].filter(visible);
    // Verified from DOM dump: arrow_left/arrow_right are 24x26 icons inside buttons;
    // the rotated item is the larger image (e.g. 91x91) outside buttons with CSS matrix transform.
    const isArrowIcon = el => el.tagName === "IMG" && /arrow_(?:left|right)/i.test(el.currentSrc || el.getAttribute("src") || "");
    const nonArrow = media.filter(el => !isArrowIcon(el) && !el.closest('button,[role="button"]'));
    const img = root.querySelector(CAPTCHA_SOLVER_CONFIG.rotate.selectors.captchaImage) ||
      nonArrow.find(el => getCssRotationDegrees(el) !== null) ||
      nonArrow.sort((a, b) => {
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        return (rb.width * rb.height) - (ra.width * ra.height);
      })[0] ||
      null;

    const buttons = [...root.querySelectorAll('button,[role="button"]')].filter(visible);
    const submitBtn = buttons.find(b => b.textContent?.trim().toLowerCase() === "submit") || null;
    const leftArrowImg = media.find(el => el.tagName === "IMG" && /arrow_left/i.test(el.currentSrc || el.getAttribute("src") || ""));
    const rightArrowImg = media.find(el => el.tagName === "IMG" && /arrow_right/i.test(el.currentSrc || el.getAttribute("src") || ""));
    const rotateLeftBtn = root.querySelector(CAPTCHA_SOLVER_CONFIG.rotate.selectors.rotateLeftBtn) ||
      (leftArrowImg && clickableElement(leftArrowImg)) ||
      buttons.find(b => b !== submitBtn) || null;
    const rotateRightBtn = root.querySelector(CAPTCHA_SOLVER_CONFIG.rotate.selectors.rotateRightBtn) ||
      (rightArrowImg && clickableElement(rightArrowImg)) ||
      buttons.find(b => b !== submitBtn && b !== rotateLeftBtn) || null;

    if (!img || !rotateRightBtn || !submitBtn) return null;
    return { root, img, rotateLeftBtn, rotateRightBtn, submitBtn };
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

  function getCssRotationDegrees(el) {
    // 1. Prefer inline style first so CSS transition interpolation never causes overshoot
    for (const target of [el, el.parentElement]) {
      if (!target || !target.style) continue;
      const inlineAngle = parseRotationString(target.style.transform) ??
        parseRotationString(target.style.rotate);
      if (inlineAngle !== null) return inlineAngle;
    }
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
      log("CAPTCHA Rotate: ảnh không dùng CSS transform và chưa cấu hình visionApiUrl; hãy xử lý thủ công.", "warn");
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
    return Number.isInteger(steps) && steps >= 0 && steps <= 3 ? steps : null;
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
    let cssDeg = getCssRotationDegrees(img);

    if (cssDeg === null) {
      const style = window.getComputedStyle(img);
      const transform = style.transform || style.webkitTransform;
      if (transform === "none") {
        cssDeg = 0;
      } else {
        const stepsRight = await detectRotateStepsFromPixels(img);
        if (stepsRight === null) return false;
        const plan = stepsRight === 3
          ? { direction: "left", clicks: 1 }
          : { direction: "right", clicks: stepsRight };
        const clicks = Math.min(plan.clicks, CAPTCHA_SOLVER_CONFIG.rotate.maxRotateClicks);
        const targetBtn = plan.direction === "left" && rotateLeftBtn ? rotateLeftBtn : rotateRightBtn;
        for (let i = 0; i < clicks; i++) {
          if (!captchaCanRun() || !targetBtn.isConnected || !visible(root)) return false;
          if (!clickCaptchaButton(targetBtn, root)) return false;
          await captchaSleep(CAPTCHA_SOLVER_CONFIG.rotate.clickDelayMs);
        }
        if (!captchaCanRun() || !submitBtn.isConnected || !visible(root)) return false;
        if (clickCaptchaButton(submitBtn, root)) {
          log("CAPTCHA Rotate: đã xoay và bấm Submit.", "success");
          return true;
        }
        return false;
      }
    }

    // Closed-loop CSS rotation: supports 15°/30°/45°/90°/any step size and auto-verifies direction
    let preferLeft = cssDeg > 0 && cssDeg <= 180;
    let unchangedStreak = 0;
    for (let i = 0; i < CAPTCHA_SOLVER_CONFIG.rotate.maxRotateClicks; i++) {
      const currentDeg = getCssRotationDegrees(img) ?? 0;
      const distBefore = angleDistanceToZero(currentDeg);
      if (distBefore <= 5) break;

      const btn = preferLeft && rotateLeftBtn ? rotateLeftBtn : rotateRightBtn;
      if (!captchaCanRun() || !btn.isConnected || !visible(root)) return false;
      if (!clickCaptchaButton(btn, root)) return false;
      await captchaSleep(CAPTCHA_SOLVER_CONFIG.rotate.clickDelayMs);

      const nextDeg = getCssRotationDegrees(img) ?? 0;
      const distAfter = angleDistanceToZero(nextDeg);
      if (distAfter <= 5) break;
      if (nextDeg === currentDeg) {
        if (++unchangedStreak >= 3) break;
        continue;
      }
      unchangedStreak = 0;
      if (distAfter > distBefore) preferLeft = !preferLeft;
    }

    const finalDeg = getCssRotationDegrees(img) ?? 0;
    if (angleDistanceToZero(finalDeg) > 5) {
      log(`CAPTCHA Rotate: góc cuối còn ${finalDeg}° sau khi xoay; dừng để tránh bấm Submit sai.`, "warn");
      return false;
    }

    if (!captchaCanRun() || !submitBtn.isConnected || !visible(root)) return false;
    if (clickCaptchaButton(submitBtn, root)) {
      log("CAPTCHA Rotate: đã xoay về 0° và bấm Submit.", "success");
      return true;
    }
    return false;
  }

  function findJigsawContext(snapshot) {
    const root = document.querySelector(CAPTCHA_SOLVER_CONFIG.jigsaw.selectors.modalContainer) ||
      snapshot.dialogs[0] || document;
    const bgEl = root.querySelector(CAPTCHA_SOLVER_CONFIG.jigsaw.selectors.bgCanvasOrImg);
    const pieceEl = root.querySelector(CAPTCHA_SOLVER_CONFIG.jigsaw.selectors.pieceCanvasOrImg);
    const handleEl = root.querySelector(CAPTCHA_SOLVER_CONFIG.jigsaw.selectors.sliderHandle);
    if (!bgEl || !pieceEl || !handleEl || !visible(bgEl) || !visible(handleEl)) return null;
    return { root: root === document ? bgEl.closest("div") || document.body : root, bgEl, pieceEl, handleEl };
  }

  function toGrayscale(rgba, width, height) {
    const gray = new Float32Array(width * height);
    for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
      gray[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
    }
    return gray;
  }

  function getPieceBounds(pieceImg) {
    const { width, height, data } = pieceImg;
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 128) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX <= minX || maxY <= minY) return null;
    return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }

  function findJigsawOffsetX(bgImg, pieceImg) {
    const bounds = getPieceBounds(pieceImg);
    if (!bounds) return null;
    const bgGray = toGrayscale(bgImg.data, bgImg.width, bgImg.height);
    const pieceAlpha = pieceImg.data;
    const edgePoints = [];

    for (let y = bounds.y + 1; y < bounds.y + bounds.h - 1; y++) {
      for (let x = bounds.x + 1; x < bounds.x + bounds.w - 1; x++) {
        if (pieceAlpha[(y * pieceImg.width + x) * 4 + 3] <= 128) continue;
        const leftA = pieceAlpha[(y * pieceImg.width + (x - 1)) * 4 + 3];
        const rightA = pieceAlpha[(y * pieceImg.width + (x + 1)) * 4 + 3];
        const upA = pieceAlpha[((y - 1) * pieceImg.width + x) * 4 + 3];
        const downA = pieceAlpha[((y + 1) * pieceImg.width + x) * 4 + 3];
        if (leftA <= 128 || rightA <= 128 || upA <= 128 || downA <= 128) {
          edgePoints.push({ dx: x - bounds.x, dy: y - bounds.y });
        }
      }
    }
    if (!edgePoints.length) return null;

    const { minXRatio, maxXRatio, stepPx, edgeThreshold } = CAPTCHA_SOLVER_CONFIG.jigsaw.scan;
    const startX = Math.max(1, Math.floor(bgImg.width * minXRatio));
    const endX = Math.min(bgImg.width - bounds.w - 2, Math.floor(bgImg.width * maxXRatio));
    let bestX = null, bestScore = -1;

    for (let candidateX = startX; candidateX <= endX; candidateX += stepPx) {
      let score = 0;
      for (let i = 0; i < edgePoints.length; i++) {
        const px = candidateX + edgePoints[i].dx;
        const py = bounds.y + edgePoints[i].dy;
        if (px <= 0 || px >= bgImg.width - 1 || py <= 0 || py >= bgImg.height - 1) continue;
        const idx = py * bgImg.width + px;
        const grad = Math.abs(bgGray[idx + 1] - bgGray[idx - 1]) +
          Math.abs(bgGray[idx + bgImg.width] - bgGray[idx - bgImg.width]);
        if (grad >= edgeThreshold) score += grad;
      }
      if (score > bestScore) { bestScore = score; bestX = candidateX; }
    }
    return bestX === null ? null : Math.max(0, bestX - bounds.x);
  }

  async function dragJigsawSlider(handleEl, distancePx) {
    const { steps, stepDelayMs, maxDistancePx } = CAPTCHA_SOLVER_CONFIG.jigsaw.drag;
    if (!Number.isFinite(distancePx) || distancePx <= 0 || distancePx > maxDistancePx) return false;

    if (handleEl.tagName === "INPUT" && handleEl.type === "range") {
      if (!captchaCanRun()) return false;
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
      const min = Number(handleEl.min) || 0;
      const max = Number(handleEl.max) || 100;
      const trackWidth = handleEl.getBoundingClientRect().width || distancePx;
      const ratio = Math.min(1, Math.max(0, distancePx / trackWidth));
      const targetVal = String(Math.round(min + ratio * (max - min)));
      if (nativeSetter) nativeSetter.call(handleEl, targetVal);
      else handleEl.value = targetVal;
      handleEl.dispatchEvent(new Event("input", { bubbles: true }));
      handleEl.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }

    const rect = handleEl.getBoundingClientRect();
    const startX = rect.left + rect.width / 2;
    const startY = rect.top + rect.height / 2;
    let lastX = startX, lastY = startY;
    const firePointer = (type, clientX, clientY, buttons) => {
      const opts = { bubbles: true, cancelable: true, composed: true, view: typeof unsafeWindow !== "undefined" ? unsafeWindow : window, clientX, clientY, buttons, button: 0 };
      handleEl.dispatchEvent(new PointerEvent(type.replace("mouse", "pointer"), { ...opts, pointerId: 1, pointerType: "mouse", isPrimary: true }));
      handleEl.dispatchEvent(new MouseEvent(type, opts));
    };

    firePointer("mousedown", startX, startY, 1);
    try {
      for (let i = 1; i <= steps; i++) {
        if (!captchaCanRun() || !handleEl.isConnected) return false;
        const t = i / steps;
        const eased = 1 - Math.pow(1 - t, 3);
        lastX = startX + distancePx * eased;
        lastY = startY + (Math.random() - 0.5) * 2;
        firePointer("mousemove", lastX, lastY, 1);
        await captchaSleep(stepDelayMs);
      }
      lastX = startX + distancePx;
      lastY = startY;
      return true;
    } finally {
      if (handleEl.isConnected) firePointer("mouseup", lastX, lastY, 0);
    }
  }

  async function solveJigsawCaptcha(ctx) {
    const { bgEl, pieceEl, handleEl } = ctx;
    const bgImg = captureCaptchaImageData(bgEl);
    const pieceImg = captureCaptchaImageData(pieceEl);
    if (!bgImg || !pieceImg) return false;
    const rawOffsetX = findJigsawOffsetX(bgImg, pieceImg);
    if (rawOffsetX === null) return false;
    const scaleX = bgEl.getBoundingClientRect().width / bgImg.width;
    const cssDistancePx = rawOffsetX * scaleX;
    const ok = await dragJigsawSlider(handleEl, cssDistancePx);
    if (ok) log(`CAPTCHA Jigsaw: đã kéo slider ${cssDistancePx.toFixed(1)}px.`, "success");
    return ok;
  }

  function findDragCropContext(snapshot) {
    let root = [...snapshot.allDialogs].reverse().find(el => /drag the crop into the empty slot/i.test(el.textContent || "")) || null;
    if (!root) {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (node.nodeValue && /drag the crop into the empty slot/i.test(node.nodeValue)) {
          root = node.parentElement?.closest('[role="dialog"],[aria-modal="true"],div');
          break;
        }
      }
    }
    if (!root || !visible(root)) return null;
    const canvas = [...root.querySelectorAll("canvas")].find(el => {
      if (!visible(el)) return false;
      const r = el.getBoundingClientRect();
      return r.width >= 150 && r.height >= 100;
    }) || null;
    if (!canvas) return null;
    return { root, canvas };
  }

  function analyzeDragCropCanvas(canvas) {
    const img = captureCaptchaImageData(canvas);
    if (!img) return null;
    const { width, height, data } = img;
    const { bgDiffThreshold, minBlobPixels, sampleStep } = CAPTCHA_SOLVER_CONFIG.dragCrop;

    // 1. Estimate dominant grass background color via coarse sampling
    const rHist = new Uint32Array(16), gHist = new Uint32Array(16), bHist = new Uint32Array(16);
    for (let y = 0; y < height; y += 4) {
      for (let x = 0; x < width; x += 4) {
        const p = (y * width + x) * 4;
        if (data[p + 3] < 200) continue;
        rHist[data[p] >> 4]++;
        gHist[data[p + 1] >> 4]++;
        bHist[data[p + 2] >> 4]++;
      }
    }
    const peakBin = hist => {
      let best = 0;
      for (let i = 1; i < hist.length; i++) if (hist[i] > hist[best]) best = i;
      return best * 16 + 8;
    };
    const bgR = peakBin(rHist), bgG = peakBin(gHist), bgB = peakBin(bHist);

    // 2. Build downsampled foreground mask (pixels differing significantly from grass)
    const gw = Math.ceil(width / sampleStep);
    const gh = Math.ceil(height / sampleStep);
    const mask = new Uint8Array(gw * gh);
    const lumGrid = new Float32Array(gw * gh);

    for (let gy = 0; gy < gh; gy++) {
      const y = Math.min(height - 1, gy * sampleStep);
      for (let gx = 0; gx < gw; gx++) {
        const x = Math.min(width - 1, gx * sampleStep);
        const p = (y * width + x) * 4;
        if (data[p + 3] < 128) continue;
        const r = data[p], g = data[p + 1], b = data[p + 2];
        const diff = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const idx = gy * gw + gx;
        lumGrid[idx] = lum;
        if (diff >= bgDiffThreshold || lum < 75) {
          mask[idx] = 1;
        }
      }
    }

    // 3. Connected-components (radius-2 neighborhood so sprite parts merge into 1 blob)
    const visited = new Uint8Array(gw * gh);
    const blobs = [];
    const minCells = Math.max(12, Math.floor(minBlobPixels / (sampleStep * sampleStep)));
    const queue = new Int32Array(gw * gh);

    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const start = gy * gw + gx;
        if (!mask[start] || visited[start]) continue;

        let head = 0, tail = 0;
        queue[tail++] = start;
        visited[start] = 1;

        let count = 0, sumX = 0, sumY = 0, sumLum = 0, sumLumSq = 0;
        while (head < tail) {
          const cur = queue[head++];
          const cy = Math.floor(cur / gw);
          const cx = cur - cy * gw;
          count++;
          sumX += cx;
          sumY += cy;
          const lum = lumGrid[cur];
          sumLum += lum;
          sumLumSq += lum * lum;

          for (let dy = -2; dy <= 2; dy++) {
            const ny = cy + dy;
            if (ny < 0 || ny >= gh) continue;
            for (let dx = -2; dx <= 2; dx++) {
              const nx = cx + dx;
              if (nx < 0 || nx >= gw) continue;
              const nIdx = ny * gw + nx;
              if (mask[nIdx] && !visited[nIdx]) {
                visited[nIdx] = 1;
                queue[tail++] = nIdx;
              }
            }
          }
        }

        if (count >= minCells) {
          const meanLum = sumLum / count;
          const varLum = Math.max(0, (sumLumSq / count) - meanLum * meanLum);
          blobs.push({
            count,
            cx: (sumX / count) * sampleStep,
            cy: (sumY / count) * sampleStep,
            meanLum,
            stdLum: Math.sqrt(varLum),
          });
        }
      }
    }

    if (blobs.length < 2) return null;
    blobs.sort((a, b) => b.count - a.count);
    const [a, b] = blobs;

    const scoreA = a.meanLum + a.stdLum * 0.8;
    const scoreB = b.meanLum + b.stdLum * 0.8;
    const crop = scoreA >= scoreB ? a : b;
    const slot = scoreA >= scoreB ? b : a;

    return { width, height, crop, slot };
  }

  async function dragCanvasPointer(canvas, startX, startY, endX, endY) {
    const { dragSteps, stepDelayMs } = CAPTCHA_SOLVER_CONFIG.dragCrop;
    let lastX = startX, lastY = startY;
    const fire = (type, clientX, clientY, buttons) => {
      const opts = {
        bubbles: true, cancelable: true, composed: true, view: typeof unsafeWindow !== "undefined" ? unsafeWindow : window,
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
      return true;
    } finally {
      if (canvas.isConnected) fire("pointerup", lastX, lastY, 0);
    }
  }

  async function solveDragCropCaptcha(ctx) {
    const { canvas } = ctx;
    const analysis = analyzeDragCropCanvas(canvas);
    if (!analysis) {
      log("CAPTCHA Drag Crop: không phân tách được cây và ô bóng đen trên canvas.", "warn");
      return false;
    }

    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / analysis.width;
    const scaleY = rect.height / analysis.height;
    const startX = rect.left + analysis.crop.cx * scaleX;
    const startY = rect.top + analysis.crop.cy * scaleY;
    const endX = rect.left + analysis.slot.cx * scaleX;
    const endY = rect.top + analysis.slot.cy * scaleY;

    const ok = await dragCanvasPointer(canvas, startX, startY, endX, endY);
    if (ok) {
      log(`CAPTCHA Drag Crop: đã kéo từ (${Math.round(analysis.crop.cx)}, ${Math.round(analysis.crop.cy)}) → (${Math.round(analysis.slot.cx)}, ${Math.round(analysis.slot.cy)}).`, "success");
    }
    return ok;
  }

  function trySolveCaptcha(snapshot = errorDialogSnapshot()) {
    if (!captchaCanRun() || !snapshot.blocked) return false;
    if (captchaSolving || Date.now() < nextCaptchaAttemptAt) return true;

    const rotateCtx = findRotateContext(snapshot);
    const dragCropCtx = rotateCtx ? null : findDragCropContext(snapshot);
    const jigsawCtx = (rotateCtx || dragCropCtx) ? null : findJigsawContext(snapshot);
    const activeCtx = rotateCtx || dragCropCtx || jigsawCtx;
    if (!activeCtx) return false;

    const mode = rotateCtx ? "Rotate" : dragCropCtx ? "Drag Crop" : "Jigsaw";
    const maxFails = Math.min(10, Math.max(1, Math.floor(Number(uiEl("captcha-max-fails")?.value || 3))));
    const attempts = captchaDialogAttempts.get(activeCtx.root) || 0;
    if (attempts >= CAPTCHA_SOLVER_CONFIG.maxAttemptsPerDialog) {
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
        : solveJigsawCaptcha(jigsawCtx);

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
    // Scan innermost/topmost dialogs and nested modal panels so CAPTCHA Success is handled
    // even when a building modal (e.g. Aging Shed, Deli, Market) is open underneath.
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
      if (!/\bsuccess!/i.test(compact) || compact.length > 120) continue;
      const btn = powerButton(candidate, "Continue");
      if (btn) { dialog = candidate; button = btn; break; }
    }
    if (!dialog && lastCaptchaSolvedAt && Date.now() - lastCaptchaSolvedAt < 30000) {
      for (const btn of document.querySelectorAll('button,[role="button"]')) {
        if (!visible(btn) || btn.closest('[disabled],[aria-disabled="true"],[inert]')) continue;
        if ((btn.textContent || "").trim().toLowerCase() !== "continue") continue;
        for (let p = btn.parentElement, depth = 0; p && depth < 6 && p !== document.body; p = p.parentElement, depth++) {
          const compact = (p.textContent || "").replace(/\s+/g, " ").trim();
          if (/\bsuccess!/i.test(compact) && compact.length <= 120) {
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
      status.textContent = "CAPTCHA Success: chưa đóng sau 3 lần bấm Continue; hãy bấm thủ công.";
      return true;
    }

    if (clickCaptchaButton(button, dialog)) {
      captchaConsecutiveFails = 0;
      captchaSuccessAttempts.set(dialog, { at: Date.now(), count: (prev?.count || 0) + 1 });
      log("CAPTCHA Success: đã bấm Continue; chờ đóng hộp thoại.", "success");
    }
    return true;
  }


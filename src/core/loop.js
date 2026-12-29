  function tick() {
    if (!running) return;
    _tickId++;
    let nextDelay = MIN_DELAY + Math.floor(Math.random() * (MAX_DELAY - MIN_DELAY + 1));
    let lastAttemptedKey = null;
    try {
      const tickNow = Date.now();
      if (!tick._lastPruneAt) tick._lastPruneAt = tickNow;
      if (!tick._lastHealthyAt) tick._lastHealthyAt = tickNow;
      if (!tick._lastSaveAt) tick._lastSaveAt = tickNow;
      if (tickNow - tick._lastPruneAt > 300000) {
        tick._lastPruneAt = tickNow;
        const todayPrefix = new Date(tickNow).toISOString().slice(0, 10);
        const maps = [
          typeof deliveryCookBlocked !== "undefined" ? deliveryCookBlocked : null,
          typeof petCookBlocked !== "undefined" ? petCookBlocked : null,
          typeof cookingNextCheck !== "undefined" ? cookingNextCheck : null,
          typeof compostRetry !== "undefined" ? compostRetry : null,
          typeof compostBlocked !== "undefined" ? compostBlocked : null,
          typeof saltNodeCooldown !== "undefined" ? saltNodeCooldown : null,
          typeof saltDeferUntil !== "undefined" ? saltDeferUntil : null,
          typeof failures !== "undefined" ? failures : null,
          typeof nextToolBuyCheck !== "undefined" ? nextToolBuyCheck : null,
          typeof seedBuyRetry !== "undefined" ? seedBuyRetry : null,
          typeof seedBuyBlocked !== "undefined" ? seedBuyBlocked : null,
          typeof henBlockedMeals !== "undefined" ? henBlockedMeals : null,
          typeof rewardBoxSkippedIds !== "undefined" ? rewardBoxSkippedIds : null,
        ];
        const dailySet = typeof socialDailyMemory !== "undefined" ? socialDailyMemory : null;
        if (typeof pruneExpiredMaps === "function") pruneExpiredMaps(maps, tickNow, dailySet, todayPrefix);
        else for (const m of maps) if (m instanceof Map) for (const [k, exp] of m) if (Number(exp) <= tickNow) m.delete(k);
      }
      let _tickNodes = null;
      const getTickNodes = () => _tickNodes ??= fibers(reactRoot());
      if (uiEl("auto-solve-captcha")?.checked) {
        const capSnap = errorDialogSnapshot();
        const pauseTaskTimers = () => {
          const now = Date.now();
          for (const t of [cookingTask, flowerPlantTask, petTask, saltTask, saltNodeTask, socialTask, craftingTask, deliveryTask, giantFruitTask, axeRestockTask, seedBuyTask, henTask, henTask?.mix, henTask?.pending, henTask?.selecting, compostTask, honeyTask, typeof dailyRewardTask !== "undefined" ? dailyRewardTask : null, typeof giftTask !== "undefined" ? giftTask : null, typeof rewardBoxTask !== "undefined" ? rewardBoxTask : null, typeof loveIslandTask !== "undefined" ? loveIslandTask : null]) {
            if (t) {
              if (typeof taskGuardCaptcha === "function") taskGuardCaptcha(t, true, now);
              else { t.at = now; t.captchaInterrupted = true; }
            }
          }
          if (typeof loveIslandTask !== "undefined" && loveIslandTask) {
            if (loveIslandTask.captchaPausedAt === null) loveIslandTask.captchaPausedAt = now;
            if (typeof releaseLoveIslandKeys === "function") releaseLoveIslandKeys();
          }
          if (power) power.started = now;
          if (saving) saving.started = now;
          if (pending) pending.sentAt = performance.now();
        };
        if (capSnap.blocked && trySolveCaptcha(capSnap)) { pauseTaskTimers(); nextDelay = 500; return; }
        if (!capSnap.blocked && tryContinueCaptchaSuccess(capSnap)) { pauseTaskTimers(); nextDelay = 500; return; }
      }
      if (typeof evaluateSessionBreak === "function" && typeof sessionBreak !== "undefined") {
        const breakEnabled = typeof uiEl === "function" && Boolean(uiEl("anti-ban-break")?.checked);
        const busyModal = Boolean(cookingTask || flowerPlantTask || petTask || saltTask ||
          (typeof craftingTask !== "undefined" && craftingTask) || (typeof deliveryTask !== "undefined" && deliveryTask) ||
          giantFruitTask || (typeof dailyRewardTask !== "undefined" && dailyRewardTask) || (typeof giftTask !== "undefined" && giftTask) || (typeof rewardBoxTask !== "undefined" && rewardBoxTask) || (typeof loveIslandTask !== "undefined" && loveIslandTask) || axeRestockTask || seedBuyTask || henTask || compostTask || honeyTask ||
          saltNodeTask || socialTask || saving || pending || power || woodRow);
        if (sessionBreak.breakUntil > 0 || !busyModal) {
          const runMins = Number(uiEl("anti-ban-run-mins")?.value || 45);
          const breakMins = Number(uiEl("anti-ban-break-mins")?.value || 4);
          const br = evaluateSessionBreak(sessionBreak, tickNow, breakEnabled, runMins, breakMins);
          sessionBreak = br.state;
          if (br.startedBreak) {
            log(`Session Guard: bắt đầu nghỉ giải lao ${Math.round(br.remainingMs / 60000)} phút.`);
          } else if (br.endedBreak) {
            log("Session Guard: hết giờ nghỉ giải lao; tiếp tục chạy.", "success");
          }
          if (br.onBreak) {
            if (status) status.textContent = `Đang nghỉ giải lao (Session Guard): còn ${formatCountdownMs(br.remainingMs)}.`;
            nextDelay = Math.min(1000, Math.max(250, br.remainingMs));
            return;
          }
        }
      }
      if (cookingTask && tickCooking(null, null, getTickNodes())) { nextDelay = 500; return; }
      if (flowerPlantTask && tickFlowerPlant(null, getTickNodes())) { nextDelay = 500; return; }
      if (petTask && tickPet(null, getTickNodes())) { nextDelay = 500; return; }
      if (tickSocial(getTickNodes())) { nextDelay = 600; return; }
      if (saltTask && tickSalt(null, getTickNodes())) { nextDelay = 500; return; }
      if (typeof craftingTask !== "undefined" && craftingTask && tickCraftingBox(null, getTickNodes())) { nextDelay = 500; return; }
      if (typeof deliveryTask !== "undefined" && deliveryTask && tickDelivery(null, getTickNodes())) { nextDelay = 500; return; }
      if (giantFruitTask && tickGiantFruit(null, getTickNodes())) { nextDelay = 500; return; }
      if (typeof dailyRewardTask !== "undefined" && dailyRewardTask && tickDailyReward(null, getTickNodes())) { nextDelay = 500; return; }
      if (typeof giftTask !== "undefined" && giftTask && tickPlayerGifts(null, getTickNodes())) { nextDelay = 500; return; }
      if (typeof rewardBoxTask !== "undefined" && rewardBoxTask && tickRewardBox(null, getTickNodes())) { nextDelay = 500; return; }
      if (typeof loveIslandTask !== "undefined" && loveIslandTask && tickLoveIsland(null, getTickNodes())) { nextDelay = loveIslandTask?.pendingDelayMs || 500; return; }
      if (axeRestockTask && tickAxeRestock(null, getTickNodes())) { nextDelay = 500; return; }
      if (seedBuyTask && tickSeedBuy(null, null, getTickNodes())) { nextDelay = 500; return; }
      if (henTask && tickHen(null, getTickNodes())) { nextDelay = henTask?.stage === "work" ? 100 : 500; return; }
      if (compostTask && tickComposter(null, getTickNodes())) { nextDelay = 500; return; }
      if (waitForDialog()) { nextDelay = 400; return; }
      if (applyMapView()) { nextDelay = 200; return; }
      const tickNodes = getTickNodes();
      const { candidates, tables, game, context, recoveringTrees, saveState, waiting } = scan(tickNodes);
      if (typeof failures !== "undefined" && failures.size) {
        for (const [key, retryAfter] of failures) {
          if (retryAfter > tickNow) candidates.delete(key);
          else failures.delete(key);
        }
      }
      tick._errCount = 0;
      const autoRecover = typeof uiEl === "function" && Boolean(uiEl("auto-recover")?.checked);
      if (game) {
        tick._lastHealthyAt = Date.now();
        if (autoRecover && !saving && saveState?.unsaved > 0 && Date.now() - tick._lastSaveAt > 300000) {
          tick._lastSaveAt = Date.now();
          saving = { started: Date.now(), clicked: false };
        }
      } else if (autoRecover && typeof errorDialogSnapshot === "function" && !errorDialogSnapshot().blocked && Date.now() - tick._lastHealthyAt > 180000) {
        const now = Date.now();
        const guard = typeof readErrorRefreshHistory === "function" ? readErrorRefreshHistory(now) : { ok: false };
        if (guard.ok && typeof recordErrorRefresh === "function" && recordErrorRefresh(guard.history, now)) {
          if (typeof rememberRunning === "function") rememberRunning(true);
          log("Watchdog 24/7: không đọc được trạng thái game quá 3 phút; tự tải lại trang.", "warn");
          location.reload();
          return;
        }
        tick._lastHealthyAt = now;
      }
      if (typeof renderDeliveryOrders === "function" && game?.delivery?.orders) renderDeliveryOrders(game, Date.now());
      if ((typeof gameBridge !== "function" || !gameBridge(tickNodes)) && tickPetWake(game, tickNodes, saveState)) { nextDelay = 400; return; }
      if (tickAxeRestock(game, tickNodes)) { nextDelay = 500; return; }
      if (saltNodeTask && tickSaltNode(game, tickNodes, saveState)) { nextDelay = 500; return; }
      if (tickGiantFruit(game, tickNodes)) { nextDelay = 500; return; }
      if (typeof tickDailyReward === "function" && tickDailyReward(game, tickNodes)) { nextDelay = 500; return; }
      if (typeof tickPlayerGifts === "function" && tickPlayerGifts(game, tickNodes)) { nextDelay = 500; return; }
      if (typeof tickRewardBox === "function" && tickRewardBox(game, tickNodes)) { nextDelay = 500; return; }
      if (typeof tickLoveIsland === "function" && tickLoveIsland(game, tickNodes)) { nextDelay = loveIslandTask?.pendingDelayMs || 500; return; }
      if (honeyTask && tickHoney(game, saveState, tickNodes)) { nextDelay = 500; return; }
      if (candidates.size || pending || preparedTarget || power || itemSelection) idleScans = 0;
      if (preparedTarget) {
        const fresh = candidates.get(preparedTarget.key);
        // Keep the chosen plot through item selection and pacing. Re-read its
        // DOM node each tick; cancel preparation if its operation has changed.
        if (!fresh || fresh.before !== preparedTarget.before ||
          fresh.action !== preparedTarget.action || fresh.requiredItem !== preparedTarget.requiredItem) {
          preparedTarget = null;
          itemSelection = null;
          nextDelay = 400;
          return;
        }
      }
      if (itemSelection) {
        if (context.selectedItem !== itemSelection.item) {
          nextDelay = 200;
          status.textContent = `Đang chờ chọn ${itemSelection.item}; chưa gửi thao tác khác.`;
          return;
        }
        itemSelection = null;
      }
      if (pending) {
        const targetTable = pending.kind === "fruitStump" ? game.fruitPatches : tables[pending.kind];
        const current = targetTable?.[pending.id];
        if (current && fingerprint(current) !== pending.before) {
          if (pending.kind === "wood" && woodRow &&
            current.wood?.choppedAt !== JSON.parse(pending.before).wood?.choppedAt) {
            woodRow.ids = woodRow.ids.filter(id => id !== pending.id);
            lastWoodChopAt = performance.now();
          }
          log(`Đã xác nhận thay đổi ${pending.key} sau ${pending.action}.`, "success");
          if (["crop", "fruit"].includes(taskKind(pending)) && saveState.unsaved > 0)
            saving = { started: Date.now(), clicked: false };
          pending = null;
        } else {
          const fresh = candidates.get(pending.key);
          const hitConfirmed = isMining(pending.kind) && Number.isFinite(pending.touchCount) &&
            Number.isFinite(fresh?.touchCount) && fresh.touchCount > pending.touchCount;
          if (!hitConfirmed) {
            nextDelay = 400;
            const elapsed = performance.now() - pending.sentAt;
            const retryDelay = Math.min(60000, 10000 * 2 ** Math.min(pending.retries || 0, 3));
            // A dispatched DOM event is not an acknowledgement. Re-scan before
            // retrying the SAME operation, after the game's action queue drains.
            // Never reuse a detached node or advance to another target on timeout.
            // A React remount or interrupted mining animation can reset the
            // local hit counter. This is not completion, but must not prevent
            // retrying the same unchanged resource after the normal cooldown.
            const miningCountRetryable = !isMining(pending.kind) ||
              (Number.isFinite(pending.touchCount) && Number.isFinite(fresh?.touchCount)
                ? fresh.touchCount <= pending.touchCount
                : fresh?.touchCount === pending.touchCount);
            const sameOperation = current && fresh && fresh.before === pending.before &&
              fresh.action === pending.action && fresh.requiredItem === pending.requiredItem &&
              miningCountRetryable;
            const settled = saveState.playing && !saveState.autosaving && saveState.unsaved === 0;
            if (elapsed >= 20000 && settled && !sameOperation) {
              pending.staleSince ??= performance.now();
              if (performance.now() - pending.staleSince >= 3000) {
                log(`Quét lại ${pending.key}: thao tác cũ không còn phù hợp sau khi game đồng bộ.`);
                pending = null;
                preparedTarget = null;
                itemSelection = null;
                nextDelay = 400;
                return;
              }
            } else pending.staleSince = null;
            const canRetry = sameOperation && saveState.playing && !saveState.autosaving &&
              saveState.unsaved === 0 && !power && !saving?.clicked &&
              (fresh.phaser || !fresh.requiredItem || context.selectedItem === fresh.requiredItem) &&
              (fresh.phaser || hitPoint(fresh.el));
            if (elapsed >= retryDelay && canRetry) {
              lastAttemptedKey = fresh.key;
              if (click(fresh)) {
                pending = { ...fresh, before: pending.before,
                  retries: (pending.retries || 0) + 1, sentAt: performance.now() };
                log(`Thử lại ${pending.action} (${pending.key}), lần ${pending.retries}; chờ xác nhận.`);
              }
            } else if (elapsed > 10000) {
              const pendingKind = pending.kind === "fruitStump" ? "fruit" : pending.kind;
              status.textContent = !enabled[pendingKind]
                ? `Đang chờ ${pending.key}; bật lại nhóm tài nguyên này hoặc bấm Tắt để hủy.`
                : !fresh && waiting.length
                ? `Đang chờ ${pending.key}. ${waiting.join(" ")}`
                : sameOperation
                ? `Chờ xác nhận ${pending.action} (${pending.key}); chỉ thử lại mục tiêu này khi game lưu xong, không bị che và đúng công cụ.`
                : `Chờ đồng bộ ${pending.key}; chưa thấy lại mục tiêu với trạng thái phù hợp, chưa chuyển sang thao tác khác.`;
            }
            return;
          }
        }
      }
      if (!pending) {
        if (woodRow && woodRow.ids.length === 0) {
          woodRow = null;
        }
        if (activeKind === "wood" && !woodRow && lastWoodChopAt !== null &&
          ![...candidates.values()].some(c => c.kind === "wood")) {
          if (tickSave(saveState, true)) {
            status.textContent = "Đã chặt hết cây; đang xử lý Save, chờ game lưu xong.";
            nextDelay = 400;
            return;
          }
          lastWoodChopAt = null;
          log("Đã xác nhận lưu xong lượt chặt gỗ.", "success");
        }
        if (activeKind && !preparedTarget && !woodRow) {
          const hasWork = enabled[activeKind] && [...candidates.values()].some(c => taskKind(c) === activeKind);
          if (hasWork) {
            activeKindEmptySince = null;
          } else {
            // Allow React to show planting/fertilising after harvesting before
            // declaring this group finished and switching to another group.
            if (activeKindEmptySince === null) activeKindEmptySince = performance.now();
            if (enabled[activeKind] && performance.now() - activeKindEmptySince < 1000) {
              nextDelay = 400;
              return;
            }
            if (["stone", "crop", "fruit"].includes(activeKind) && tickSave(saveState, true)) {
              nextDelay = 400;
              return;
            }
            activeKind = null;
            activeKindEmptySince = null;
          }
        }
        const batchBusy = ["stone", "crop", "fruit"].includes(activeKind) &&
          [...candidates.values()].some(c => taskKind(c) === activeKind);
        if (((activeKind !== "wood" && !batchBusy) || saving?.clicked || saveState.autosaving) && tickSave(saveState)) {
          nextDelay = 400;
          return;
        }
        if (!activeKind && !woodRow && !preparedTarget && tickPower(game, candidates, recoveringTrees, tickNodes)) { nextDelay = 400; return; }
      }
      if (!saveState.playing || saveState.autosaving) { nextDelay = 400; return; }
      let target = pending ? candidates.get(pending.key) : preparedTarget ? candidates.get(preparedTarget.key) : null;
      if (!target && woodRow) {
        if (!enabled.wood) {
          woodRow = null;
        } else {
          const nowMs = Date.now();
          woodRow.ids = woodRow.ids.filter(id => {
            const tree = tables.wood?.[id];
            if (!tree) return false;
            if (typeof phaserTreeReadyAt === "function" && tree.wood?.choppedAt && nowMs <= phaserTreeReadyAt(tree, game)) return false;
            return true;
          });
          if (!woodRow.ids.length) {
            woodRow = null;
          } else {
            const actionable = id => {
              const c = candidates.get(`wood:${id}`);
              return c && (c.phaser || hitPoint(c.el)) ? c : null;
            };
            target = actionable(woodRow.ids[0]);
            if (!target) {
              const altIdx = woodRow.ids.findIndex(id => Boolean(actionable(id)));
              if (altIdx > 0) {
                woodRow.ids.unshift(woodRow.ids.splice(altIdx, 1)[0]);
                target = actionable(woodRow.ids[0]);
              }
            }
            if (target) {
              woodRow.missingSince = null;
            } else {
              const outOfAxes = waiting.some(w => /Axe/i.test(w));
              if (outOfAxes || performance.now() - (woodRow.missingSince ??= performance.now()) >= 5000) {
                woodRow = null;
                if (activeKind === "wood" && ![...candidates.values()].some(c => c.kind === "wood")) {
                  activeKind = null;
                  activeKindEmptySince = null;
                }
              } else {
                status.textContent = "Đang chặt dở hàng gỗ; chờ cây tiếp theo có thể bấm. Kiểm tra rìu, bật Gỗ và vị trí bản đồ.";
                nextDelay = 1000;
                return;
              }
            }
          }
        }
      }
      if (pending && !enabled[pending.kind === "fruitStump" ? "fruit" : pending.kind]) {
        nextDelay = 400;
        status.textContent = "Đang có tài nguyên khai thác dở; bật lại nhóm đó để hoàn tất hoặc bấm Tắt để hủy.";
        return;
      }
      if (!target) {
        pending = null;
        for (const kind of kinds) {
          if (activeKind && kind !== activeKind) continue;
          if (["crop", "fruit"].includes(kind) && tickSeedBuy(game, kind, tickNodes)) { nextDelay = 500; return; }
          if (!enabled[kind]) continue;
          if (COOKING_BUILDINGS[kind]) {
            if (tickCooking(game, kind, tickNodes)) { nextDelay = 500; return; }
            continue;
          }
          if (kind === "flower") {
            if (tickFlowerPlant(game, tickNodes) || tickSeedBuy(game, "flower", tickNodes)) { nextDelay = 500; return; }
            continue;
          }
          if (kind === "salt") {
            if (tickSalt(game, tickNodes)) { nextDelay = 500; return; }
            continue;
          }
          if (kind === "crafting") {
            if (tickCraftingBox(game, tickNodes)) { nextDelay = 500; return; }
            continue;
          }
          if (kind === "delivery") {
            if (tickDelivery(game, tickNodes)) { nextDelay = 500; return; }
            continue;
          }
          if (kind === "saltNode") {
            if (tickSaltNode(game, tickNodes, saveState)) { nextDelay = 500; return; }
            continue;
          }
          if (["hen", "pet", "compost", "honey"].includes(kind)) {
            const started = kind === "hen" ? tickHen(game, tickNodes) :
              kind === "pet" ? tickPet(game, tickNodes) :
              kind === "compost" ? tickComposter(game, tickNodes) : tickHoney(game, saveState, tickNodes);
            if (started) { nextDelay = 500; return; }
            continue;
          }
          const matching = [...candidates.values()].filter(c => {
            const checkKind = c.kind === "fruitStump" ? "fruit" : c.kind;
            return checkKind === kind && (c.phaser || hitPoint(c.el));
          });
          target = (kind === "crop" ? matching.find(c => c.action === "thu hoạch")
            : kind === "fruit" ? (matching.find(c => c.action === "thu hoạch") || matching.find(c => c.kind === "fruitStump"))
            : null) || matching[0];
          if (target?.kind === "wood") {
            woodRow = beginWoodRow(candidates, tables.wood);
            if (!woodRow) {
              status.textContent = "Chưa đọc được tọa độ hàng cây; chờ đồng bộ bản đồ.";
              nextDelay = 1000;
              return;
            }
            target = candidates.get(`wood:${woodRow.ids[0]}`);
          }
          if (target) break;
        }
      }
      if (target && !pending) {
        activeKind = taskKind(target);
        activeKindEmptySince = null;
        preparedTarget = target;
      }
      if (!target?.phaser && target?.requiredItem && context.selectedItem !== target.requiredItem) {
        nextDelay = 200;
        if (waitForDialog()) return;
        itemSelection = { item: target.requiredItem };
        context.shortcutItem(target.requiredItem);
        log(`Đang chọn ${target.requiredItem}; chờ game xác nhận.`);
        return;
      }
      itemSelection = null;
      if (target && isMining(target.kind)) {
        const speed = miningSpeed(target.kind);
        const interval = Math.max(10, speed.interval / speed.clicks);
        nextDelay = interval;
        const before = pending?.before ?? target.before;
        if (performance.now() - lastClick >= interval) {
          lastAttemptedKey = target.key;
          if (click(target)) {
            pending = { ...target, before, sentAt: performance.now() };
            preparedTarget = null;
          }
        }
      } else if (target) {
        const interval = actionInterval(target);
        const remaining = interval - (performance.now() - lastClick);
        nextDelay = Math.max(10, remaining > 0 ? remaining : interval);
        if (remaining <= 0) {
          lastAttemptedKey = target.key;
          if (click(target)) {
            pending = { ...target, sentAt: performance.now() };
            preparedTarget = null;
          }
        }
      } else if (!target) {
        nextDelay = Math.min(15000, 2000 + ++idleScans * 1000);
        if (status) status.textContent = waiting.length ? waiting.join(" ") : candidates.size
          ? "Có mục tiêu nhưng đang bị che, ngoài màn hình hoặc chờ thử lại."
          : "Chưa có tài nguyên sẵn sàng trên bản đồ ";
      }
    } catch (error) {
      console.error("[AutoBot]", error);
      let deferredNote = "";
      if (lastAttemptedKey && typeof failures !== "undefined") {
        failures.set(lastAttemptedKey, Date.now() + 30000);
        deferredNote = ` — tạm bỏ qua ${lastAttemptedKey} 30s`;
      }
      tick._errCount = (tick._errCount || 0) + 1;
      if (typeof uiEl === "function" && uiEl("auto-recover")?.checked && tick._errCount < 5) {
        log(`Tự phục hồi sau lỗi (${tick._errCount}/4): ${error.message}${deferredNote}`, "warn");
        pending = null; preparedTarget = null; itemSelection = null;
        if (lastAttemptedKey) { activeKind = null; activeKindEmptySince = null; }
        nextDelay = 5000;
      } else {
        stop(`Dừng an toàn: ${error.message}${deferredNote}`);
      }
    } finally {
      if (running) {
        const jitterOn = typeof uiEl === "function" && Boolean(uiEl("anti-ban-jitter")?.checked);
        const scheduled = jitterOn && typeof humanizeDelay === "function"
          ? humanizeDelay(nextDelay, true, 10)
          : nextDelay;
        timer = window.setTimeout(tick, scheduled);
      }
    }
  }

  let stopArmUntil = 0, stopArmTimer = 0;
  function resetStopConfirm() {
    stopArmUntil = 0;
    clearTimeout(stopArmTimer);
    stopArmTimer = 0;
    const stopBtn = uiEl("stop");
    if (stopBtn) stopBtn.textContent = "■ Tắt";
    const miniBtn = uiEl("mini-toggle-btn");
    if (miniBtn) {
      miniBtn.classList.remove("is-confirming");
      const active = running || autoStartPending;
      miniBtn.textContent = active ? "■" : "▶";
      miniBtn.classList.toggle("is-running", active);
      miniBtn.title = active ? "Tắt Auto Farmer (bấm 2 lần)" : "Bật Auto Farmer";
      miniBtn.setAttribute("aria-label", miniBtn.title);
    }
  }
  uiEl("start").addEventListener("click", () => {
    uiEl("start").blur();
    resetStopConfirm();
    autoStartPending = false;
    clearTimeout(autoStartTimer);
    if (running) return;
    initialURL = location.href;
    const reason = danger();
    if (reason && reason !== DIALOG_WAIT) return stop(reason);
    if (!Object.values(enabled).some(Boolean) && !uiEl("power").checked &&
      !["crop", "fruit", "flower"].some(kind => uiEl(`buy-seed-${kind}`).checked) &&
      !uiEl("social-help").checked && !uiEl("social-cheer").checked &&
      !uiEl("auto-plant-flower").checked && !uiEl("auto-harvest-flower").checked &&
      !uiEl("auto-salt-node")?.checked && !uiEl("auto-buy-salt-rake")?.checked &&
      !uiEl("auto-buy-axe")?.checked && !uiEl("auto-buy-pickaxe")?.checked &&
      !uiEl("auto-daily-shipment")?.checked && !uiEl("auto-axe-restock")?.checked &&
      !uiEl("auto-daily-reward")?.checked && !uiEl("auto-reward-box")?.checked &&
      !uiEl("auto-love-island")?.checked &&
      !uiEl("auto-gift-claim")?.checked && !uiEl("auto-gift-send")?.checked &&
      !uiEl("auto-giant-fruit")?.checked)
      return log("Hãy bật ít nhất một tính năng.", "warn");
    running = true;
    startKeepAlive();
    rememberRunning(true);
    log("Đã bật. Nhấn Esc để tắt hoặc hủy thao tác tự động đang chờ.");
    waitForDialog();
    timer = window.setTimeout(tick, enabled.wood || enabled.stone ? miningSpeed().interval : MIN_DELAY);
  });
  uiEl("stop").addEventListener("click", e => {
    uiEl("stop").blur();
    console.info("[AutoBot] stop click:", {
      isTrusted: e.isTrusted,
      detail: e.detail,
      x: e.clientX,
      y: e.clientY,
      hasFocus: document.hasFocus(),
      visibility: document.visibilityState,
    });
    if ((running || autoStartPending) && Date.now() > stopArmUntil) {
      stopArmUntil = Date.now() + 2000;
      uiEl("stop").textContent = "■ Bấm lại để tắt";
      const miniBtn = uiEl("mini-toggle-btn");
      if (miniBtn) {
        miniBtn.classList.add("is-confirming");
        miniBtn.textContent = "!";
        miniBtn.title = "Bấm lại trong 2s để xác nhận tắt";
        miniBtn.setAttribute("aria-label", miniBtn.title);
      }
      log("Đã bấm Tắt (1/2) — bấm lại trong 2s để xác nhận dừng.", "warn");
      clearTimeout(stopArmTimer);
      stopArmTimer = window.setTimeout(resetStopConfirm, 2000);
      return;
    }
    resetStopConfirm();
    stop("Đã tắt và hủy thao tác tự động đang chờ.");
  });
  window.addEventListener("keydown", e => {
    if (e.key === "Escape") stop("Đã tắt bằng Esc và hủy thao tác tự động đang chờ.");
  }, true);
  window.addEventListener("offline", () => stop("Mất kết nối mạng."));
  function stopForUnload() {
    if (running || autoStartPending) {
      rememberRunning(true);
    }
    stop("Rời trang hoặc reload.", true);
  }
  window.addEventListener("pagehide", stopForUnload);
  window.addEventListener("beforeunload", stopForUnload);

  log("Sẵn sàng. Chọn tab để thiết lập; bật/tắt nhóm chạy và thứ tự ưu tiên trong Cài đặt.");

  // Respect saved RUN_STATE_KEY on page load ("0" stays stopped; "1" or null auto-starts).
  {
    let savedRunState = null;
    try { savedRunState = localStorage.getItem(RUN_STATE_KEY); } catch {}
    if (savedRunState === "0") {
      log("Đang tắt.");
    } else {
      autoStartPending = true;
      log("Tự động bật Auto Farmer: đang chờ game sẵn sàng.");
      let attempts = 0;
      function startWhenReady() {
        if (!autoStartPending) return;
        const reason = danger();
        if (reason === DIALOG_WAIT) {
          handleWaitingDialog();
          if (status) status.textContent = "Đang chờ hộp thoại đóng.";
          autoStartTimer = window.setTimeout(startWhenReady, 1000);
          return;
        }
        if (reason) return stop(reason);
        let ready = false;
        try {
          const state = scan();
          ready = state.saveState.playing && !!state.game.fruitPatches;
        } catch {}
        if (ready) {
          const startBtn = uiEl("start");
          if (startBtn) startBtn.click();
          return;
        }
        if (++attempts >= 120)
          return stop("Game chưa sẵn sàng sau 2 phút; hãy kiểm tra rồi bấm Bật.");
        autoStartTimer = window.setTimeout(startWhenReady, 1000);
      }
      autoStartTimer = window.setTimeout(startWhenReady, 1000);
    }
  }
})();
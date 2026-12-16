  const MIN_DELAY = 1500, MAX_DELAY = 4000;
  const RELOAD_DAY = 24 * 60 * 60 * 1000;
  const RUN_STATE_KEY = "sfl-auto-farmer-running";
  function rememberRunning(value) {
    try { localStorage.setItem(RUN_STATE_KEY, value ? "1" : "0"); } catch {}
  }
  function formatLogTime(ts) {
    const d = new Date(ts);
    const pad = n => String(n).padStart(2, "0");
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }
  function pushStatusLog(entries, text, now = Date.now(), max = 15) {
    const clean = String(text || "").trim();
    if (!clean || entries[0]?.text === clean) return false;
    entries.unshift({ time: formatLogTime(now), text: clean });
    if (entries.length > max) entries.length = max;
    return true;
  }
  const SETTINGS_BACKUP_KEYS = [
    "controls", "kindOrder", "stoneExpanded", "priorityExpanded", "groups",
    "groupOpen", "uiTab", "minimized", "panelWide", "powerSkills",
    "deliveryDisabledNpcs", "seasonalPresets",
  ];
  function parseSettingsBackup(raw) {
    let data;
    try { data = JSON.parse(String(raw || "").trim()); }
    catch { throw new Error("JSON không hợp lệ — hãy kiểm tra lại chuỗi sao lưu."); }
    if (!data || typeof data !== "object" || Array.isArray(data))
      throw new Error("Dữ liệu cấu hình phải là đối tượng JSON.");
    const isPlainObj = v => Boolean(v && typeof v === "object" && !Array.isArray(v));
    if (data.controls !== undefined && !isPlainObj(data.controls))
      throw new Error("Trường controls không đúng định dạng.");
    if (data.kindOrder !== undefined && (!Array.isArray(data.kindOrder) || !data.kindOrder.every(x => typeof x === "string")))
      throw new Error("Trường kindOrder không đúng định dạng.");
    if (data.deliveryDisabledNpcs !== undefined && (!Array.isArray(data.deliveryDisabledNpcs) || !data.deliveryDisabledNpcs.every(x => typeof x === "string")))
      throw new Error("Trường deliveryDisabledNpcs không đúng định dạng.");
    if (data.seasonalPresets !== undefined && !isPlainObj(data.seasonalPresets))
      throw new Error("Trường seasonalPresets không đúng định dạng.");
    if (data.powerSkills !== undefined && !isPlainObj(data.powerSkills))
      throw new Error("Trường powerSkills không đúng định dạng.");
    const cleaned = {};
    for (const key of SETTINGS_BACKUP_KEYS) {
      if (Object.prototype.hasOwnProperty.call(data, key) && data[key] !== undefined)
        cleaned[key] = data[key];
    }
    const coreKeys = ["controls", "kindOrder", "seasonalPresets", "powerSkills", "deliveryDisabledNpcs"];
    if (!coreKeys.some(k => Object.prototype.hasOwnProperty.call(cleaned, k)))
      throw new Error("Không tìm thấy dữ liệu cài đặt Auto Farmer hợp lệ trong JSON.");
    return cleaned;
  }
  function shouldOpenPickerUp(spaceBelow, spaceAbove, minHeight = 200) {
    return Number(spaceBelow) < minHeight && Number(spaceAbove) > Number(spaceBelow);
  }
  function pruneExpiredMaps(maps, now, dailySet = null, todayPrefix = "") {
    let removed = 0;
    for (const m of maps || []) {
      if (!(m instanceof Map)) continue;
      for (const [k, exp] of m) {
        if (Number.isFinite(Number(exp)) && Number(exp) <= now) {
          m.delete(k);
          removed++;
        }
      }
    }
    if (dailySet instanceof Set && todayPrefix) {
      for (const key of dailySet) {
        if (!String(key).includes(todayPrefix)) {
          dailySet.delete(key);
          removed++;
        }
      }
    }
    return removed;
  }
  function humanizeDelay(baseMs, enabled = true, minMs = 10, rng = Math.random) {
    const base = Number(baseMs);
    const floor = Math.max(0, Number(minMs) || 0);
    if (!Number.isFinite(base) || base <= 0) return floor;
    if (!enabled) return Math.max(floor, Math.round(base));
    const r = typeof rng === "function" ? Number(rng()) : Math.random();
    const clamped = Number.isFinite(r) ? Math.min(1, Math.max(0, r)) : 0.5;
    const factor = 0.8 + clamped * 0.4;
    return Math.max(floor, Math.round(base * factor));
  }
  function formatCountdownMs(ms) {
    const totalSec = Math.max(0, Math.ceil(Number(ms || 0) / 1000));
    const m = Math.floor(totalSec / 60), s = totalSec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  function evaluateSessionBreak(state, now, enabled, runMins = 45, breakMins = 4) {
    if (!enabled) {
      return { onBreak: false, startedBreak: false, endedBreak: false, remainingMs: 0, state: { runStartedAt: 0, breakUntil: 0 } };
    }
    const runMs = Math.min(240, Math.max(5, Math.floor(Number(runMins) || 45))) * 60000;
    const breakMs = Math.min(60, Math.max(1, Math.floor(Number(breakMins) || 4))) * 60000;
    const prev = state && typeof state === "object" ? state : { runStartedAt: 0, breakUntil: 0 };
    if (prev.breakUntil > 0) {
      if (now < prev.breakUntil) {
        return { onBreak: true, startedBreak: false, endedBreak: false, remainingMs: prev.breakUntil - now, state: prev };
      }
      return { onBreak: false, startedBreak: false, endedBreak: true, remainingMs: 0, state: { runStartedAt: now, breakUntil: 0 } };
    }
    const runStartedAt = prev.runStartedAt > 0 ? prev.runStartedAt : now;
    if (now - runStartedAt >= runMs) {
      const breakUntil = now + breakMs;
      return { onBreak: true, startedBreak: true, endedBreak: false, remainingMs: breakMs, state: { runStartedAt: 0, breakUntil } };
    }
    return { onBreak: false, startedBreak: false, endedBreak: false, remainingMs: runMs - (now - runStartedAt), state: { runStartedAt, breakUntil: 0 } };
  }
  function recordCaptchaOutcome(prevFails, solved, maxFails = 3) {
    const limit = Math.min(10, Math.max(1, Math.floor(Number(maxFails) || 3)));
    if (solved) return { fails: 0, shouldStop: false, limit };
    const fails = Math.max(0, Math.floor(Number(prevFails) || 0)) + 1;
    return { fails, shouldStop: fails >= limit, limit };
  }
  function taskAdvance(task, stage, now = Date.now()) {
    if (!task || typeof task !== "object") return task;
    task.stage = stage;
    task.at = now;
    return task;
  }
  function taskGuardCaptcha(task, blocked, now = Date.now()) {
    if (!blocked || !task || typeof task !== "object") return false;
    task.at = now;
    task.captchaInterrupted = true;
    return true;
  }
  function taskShouldRetryPostCaptcha(task, now = Date.now(), waitMs = 4000, allowRetry = true) {
    if (!task?.captchaInterrupted || !Number.isFinite(task.at)) return false;
    if (now - task.at <= waitMs) return false;
    delete task.captchaInterrupted;
    return Boolean(allowRetry);
  }
  function taskEvaluateTimeout(task, now = Date.now(), opts = {}) {
    const timeoutMs = Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0 ? opts.timeoutMs : 18000;
    const deferMs = Number.isFinite(opts.deferMs) && opts.deferMs > 0 ? opts.deferMs : 30000;
    const elapsedMs = task && Number.isFinite(task.at) ? Math.max(0, now - task.at) : 0;
    if (!task || !Number.isFinite(task.at) || elapsedMs <= timeoutMs) {
      return { action: "none", elapsedMs, deferMs: 0 };
    }
    if (!opts.autoRecover) return { action: "stop", elapsedMs, deferMs: 0 };
    return { action: opts.hasPendingAction ? "recover-keep-pending" : "recover", elapsedMs, deferMs };
  }
  function taskSnapshotBefore(value) {
    if (value === undefined) return "undefined";
    try { return JSON.stringify(value); } catch { return String(value); }
  }
  function taskHasChanged(before, after) {
    return taskSnapshotBefore(after) !== before;
  }

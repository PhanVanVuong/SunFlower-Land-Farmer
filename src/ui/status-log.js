  const status = uiEl("status");
  const statusHead = uiEl("status-head");
  const statusLogPanel = uiEl("status-log-panel");
  const statusLogMeta = uiEl("status-log-meta");
  const statusLogCount = uiEl("status-log-count");
  const statusLogList = uiEl("status-log-list");
  const statusLogEntries = [];
  function renderStatusLog() {
    const open = statusLogPanel && !statusLogPanel.hidden;
    if (statusLogMeta) statusLogMeta.textContent = open ? "Thu gọn ▴" : `Lịch sử (${statusLogEntries.length}) ▾`;
    if (statusLogCount) statusLogCount.textContent = `${statusLogEntries.length} dòng gần nhất`;
    if (!statusLogList || !open) return;
    statusLogList.replaceChildren(...statusLogEntries.map(item => {
      const row = document.createElement("div");
      row.className = "status-log-row";
      const time = document.createElement("span");
      time.className = "status-log-time";
      time.textContent = `[${item.time}]`;
      const msg = document.createElement("span");
      msg.textContent = item.text;
      row.append(time, msg);
      return row;
    }));
  }
  function toggleStatusLog() {
    if (!statusLogPanel) return;
    statusLogPanel.hidden = !statusLogPanel.hidden;
    statusHead?.setAttribute("aria-expanded", String(!statusLogPanel.hidden));
    renderStatusLog();
  }
  pushStatusLog(statusLogEntries, status.textContent);
  renderStatusLog();
  if (typeof MutationObserver === "function") {
    new MutationObserver(() => {
      if (pushStatusLog(statusLogEntries, status.textContent)) renderStatusLog();
    }).observe(status, { childList: true, characterData: true, subtree: true });
  }
  statusHead?.addEventListener("click", toggleStatusLog);
  statusHead?.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggleStatusLog(); }
  });
  status.addEventListener("click", toggleStatusLog);
  uiEl("status-log-copy")?.addEventListener("click", () => {
    const btn = uiEl("status-log-copy");
    const dump = statusLogEntries.map(e => `[${e.time}] ${e.text}`).join("\n");
    copyTextToClipboard(dump || status.textContent).then(() => {
      if (!btn) return;
      btn.textContent = "✓ Đã copy";
      window.setTimeout(() => { btn.textContent = "📋 Copy"; }, 1200);
    }).catch(() => {});
  });
  uiEl("status-log-clear")?.addEventListener("click", () => {
    statusLogEntries.length = 0;
    pushStatusLog(statusLogEntries, status.textContent);
    renderStatusLog();
  });

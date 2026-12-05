(function () {
  const cfg = globalThis.YTBoostConfig;
  if (!cfg) return;

  const THUMB_RANK = { off: 0, blur: 1, blank: 2 };
  const SHORTS_ACTION_RANK = { off: 0, redirect: 1, block: 2 };
  const HOLD_DURATION_MS = 3000;

  const THUMB_HINTS = {
    off: "Showing original video thumbnails",
    blur: "Thumbnails blurred to reduce clickbait",
    blank: "Thumbnails replaced with clean boxes"
  };

  const FOCUS_SHIELD_KEYS = [
    "hideHomeFeed",
    "hideWatchSidebar",
    "disableAutoplayAndEndScreens",
    "hideComments",
    "hideNotificationsAndChat",
    "deClickbaitTitles",
    "hideMetrics",
    "cleanExploreAndPosts"
  ];

  let currentSettings = cfg.normalizeSettings(cfg.DEFAULT_SETTINGS);
  let activeTabContext = null;
  let currentUsageMinutes = 0;
  let frictionUnlocked = false;
  let pendingChange = null;
  let holdFrame = null;
  let holdStartTime = 0;
  let savePillTimer = null;

  const els = {
    masterToggle: document.getElementById("master-toggle"),
    savePill: document.getElementById("save-pill"),
    activeSummary: document.getElementById("active-summary"),
    pausedBanner: document.getElementById("paused-banner"),
    resumeBtn: document.getElementById("resume-btn"),
    channelContextBar: document.getElementById("channel-context-bar"),
    contextChannelName: document.getElementById("context-channel-name"),
    contextPeekBtn: document.getElementById("context-peek-btn"),
    contextTrustBtn: document.getElementById("context-trust-btn"),
    controlsBody: document.getElementById("controls-body"),
    frictionBanner: document.getElementById("friction-banner"),
    unlockHoldBtn: document.getElementById("unlock-hold-btn"),
    holdProgress: document.getElementById("hold-progress"),
    holdLabel: document.getElementById("hold-label"),
    presetBtns: Array.from(document.querySelectorAll(".preset-btn")),
    tabBtns: Array.from(document.querySelectorAll(".tab-btn")),
    tabPanels: Array.from(document.querySelectorAll(".tab-panel")),
    shieldsCountBadge: document.getElementById("shields-count-badge"),
    liveYtPreview: document.getElementById("live-yt-preview"),
    thumbPreview: document.getElementById("thumb-preview"),
    thumbModeHint: document.getElementById("thumb-mode-hint"),
    thumbBtns: Array.from(document.querySelectorAll("[data-thumb]")),
    thumbSuboptions: document.getElementById("thumb-suboptions"),
    toggleHidePreviews: document.getElementById("toggle-hide-previews"),
    toggleRevealHover: document.getElementById("toggle-reveal-hover"),
    toggleShorts: document.getElementById("toggle-shorts"),
    shortsActionWrap: document.getElementById("shorts-action-wrap"),
    shortsActionBtns: Array.from(document.querySelectorAll("[data-shorts-action]")),
    togglePlayables: document.getElementById("toggle-playables"),
    toggleAds: document.getElementById("toggle-ads"),
    toggleHome: document.getElementById("toggle-home"),
    toggleSidebar: document.getElementById("toggle-sidebar"),
    toggleEndscreens: document.getElementById("toggle-endscreens"),
    toggleComments: document.getElementById("toggle-comments"),
    toggleNotifChat: document.getElementById("toggle-notif-chat"),
    toggleDeclickbait: document.getElementById("toggle-declickbait"),
    toggleMetrics: document.getElementById("toggle-metrics"),
    toggleCleanExtra: document.getElementById("toggle-clean-extra"),
    usageBadge: document.getElementById("usage-badge"),
    usageProgressWrap: document.getElementById("usage-progress-wrap"),
    usageFill: document.getElementById("usage-fill"),
    limitPills: Array.from(document.querySelectorAll(".limit-pill")),
    resetUsageBtn: document.getElementById("reset-usage-btn"),
    toggleSchedule: document.getElementById("toggle-schedule"),
    scheduleFields: document.getElementById("schedule-fields"),
    inputSchedStart: document.getElementById("input-sched-start"),
    inputSchedEnd: document.getElementById("input-sched-end"),
    selectSchedPreset: document.getElementById("select-sched-preset"),
    dayPills: Array.from(document.querySelectorAll(".day-pill")),
    inputKeyword: document.getElementById("input-keyword"),
    addKeywordBtn: document.getElementById("add-keyword-btn"),
    keywordsList: document.getElementById("keywords-list"),
    inputChannel: document.getElementById("input-channel"),
    addChannelBtn: document.getElementById("add-channel-btn"),
    channelsList: document.getElementById("channels-list"),
    toggleFriction: document.getElementById("toggle-friction"),
    exportBtn: document.getElementById("export-btn"),
    importBtn: document.getElementById("import-btn"),
    importFile: document.getElementById("import-file"),
    resetBtn: document.getElementById("reset-btn")
  };

  const SHIELD_TOGGLES = [
    ["togglePlayables", "removePlayables"],
    ["toggleAds", "removeAds"],
    ["toggleHome", "hideHomeFeed"],
    ["toggleSidebar", "hideWatchSidebar"],
    ["toggleEndscreens", "disableAutoplayAndEndScreens"],
    ["toggleComments", "hideComments"],
    ["toggleNotifChat", "hideNotificationsAndChat"],
    ["toggleDeclickbait", "deClickbaitTitles"],
    ["toggleMetrics", "hideMetrics"],
    ["toggleCleanExtra", "cleanExploreAndPosts"]
  ];

  function countActiveProtections(s) {
    let count = 0;
    if (s.thumbnailMode !== "off") count += 1;
    if (s.removeShorts) count += 1;
    SHIELD_TOGGLES.forEach(([, key]) => {
      if (s[key]) count += 1;
    });
    return count;
  }

  function isWeakeningChange(prev, next) {
    if (prev.enabled && !next.enabled) return true;
    if (prev.frictionLock && !next.frictionLock) return true;
    if (THUMB_RANK[next.thumbnailMode] < THUMB_RANK[prev.thumbnailMode]) return true;
    if (!prev.revealThumbOnHover && next.revealThumbOnHover) return true;
    if (prev.hideHoverPreviews && !next.hideHoverPreviews) return true;
    if (prev.removeShorts && !next.removeShorts) return true;
    if (SHORTS_ACTION_RANK[next.shortsUrlAction] < SHORTS_ACTION_RANK[prev.shortsUrlAction]) {
      return true;
    }
    if (prev.scheduleEnabled && !next.scheduleEnabled) return true;
    if (
      prev.dailyLimitMinutes > 0 &&
      (next.dailyLimitMinutes === 0 || next.dailyLimitMinutes > prev.dailyLimitMinutes)
    ) {
      return true;
    }
    if (next.blockedKeywords.length < prev.blockedKeywords.length) return true;

    return SHIELD_TOGGLES.some(([, key]) => prev[key] && !next[key]);
  }

  function flashSavedIndicator(text = "Saved") {
    els.savePill.textContent = text;
    els.savePill.hidden = false;
    if (savePillTimer !== null) {
      clearTimeout(savePillTimer);
    }
    savePillTimer = setTimeout(() => {
      savePillTimer = null;
      els.savePill.hidden = true;
    }, 1300);
  }

  function switchTab(targetTab) {
    els.tabBtns.forEach((btn) => {
      const active = btn.dataset.tab === targetTab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    els.tabPanels.forEach((panel) => {
      const active = panel.id === "panel-" + targetTab;
      panel.classList.toggle("active", active);
      panel.hidden = !active;
    });
  }

  function renderChips(container, items, onRemove) {
    container.textContent = "";
    items.forEach((item) => {
      const chip = document.createElement("span");
      chip.className = "chip";
      const label = document.createElement("span");
      label.textContent = item;
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.setAttribute("aria-label", `Remove ${item}`);
      removeBtn.textContent = "×";
      removeBtn.addEventListener("click", () => onRemove(item));
      chip.append(label, removeBtn);
      container.appendChild(chip);
    });
  }

  function renderChannelContext() {
    if (!activeTabContext || !activeTabContext.isYouTube) {
      els.channelContextBar.hidden = true;
      return;
    }
    els.channelContextBar.hidden = false;
    if (activeTabContext.channelId) {
      const isTrusted = currentSettings.trustedChannels.includes(activeTabContext.channelId);
      els.contextChannelName.textContent = activeTabContext.channelName || activeTabContext.channelId;
      els.contextTrustBtn.hidden = false;
      els.contextTrustBtn.textContent = isTrusted ? "Trusted ✓" : "Trust Channel";
      els.contextTrustBtn.classList.toggle("trusted", isTrusted);
    } else {
      els.contextChannelName.textContent = "YouTube";
      els.contextTrustBtn.hidden = true;
    }
  }

  function renderUsageProgress() {
    const limit = currentSettings.dailyLimitMinutes || 0;
    if (limit <= 0) {
      els.usageBadge.textContent = `${currentUsageMinutes}m today`;
      els.usageProgressWrap.hidden = true;
      return;
    }

    els.usageBadge.textContent = `${currentUsageMinutes}m / ${limit}m`;
    els.usageProgressWrap.hidden = false;
    const pct = Math.min(100, Math.round((currentUsageMinutes / limit) * 100));
    els.usageFill.style.width = pct + "%";
    els.usageFill.classList.toggle("warn", pct >= 75 && pct < 100);
    els.usageFill.classList.toggle("full", pct >= 100);
  }

  function render() {
    const s = currentSettings;

    document.body.dataset.paused = String(!s.enabled);

    els.masterToggle.checked = s.enabled;
    els.pausedBanner.hidden = s.enabled;
    els.controlsBody.classList.toggle("disabled", !s.enabled);

    const totalActive = countActiveProtections(s);
    const presetLabel = s.activePreset.charAt(0).toUpperCase() + s.activePreset.slice(1);
    const onYouTubeTab = Boolean(activeTabContext && activeTabContext.isYouTube);
    if (!s.enabled) {
      els.activeSummary.textContent = "Paused on YouTube";
    } else if (onYouTubeTab) {
      els.activeSummary.textContent = `${presetLabel} · ${totalActive} shield${totalActive === 1 ? "" : "s"} active`;
    } else {
      els.activeSummary.textContent = `${presetLabel} · ${totalActive} active · YouTube only`;
    }

    const shieldsOnCount = FOCUS_SHIELD_KEYS.filter((k) => s[k]).length;
    els.shieldsCountBadge.textContent = `${shieldsOnCount}/${FOCUS_SHIELD_KEYS.length}`;

    els.presetBtns.forEach((btn) => {
      btn.classList.toggle("active", s.enabled && s.activePreset === btn.dataset.preset);
    });

    els.thumbPreview.dataset.mode = s.thumbnailMode;
    els.liveYtPreview.dataset.calm = String(s.deClickbaitTitles);
    els.liveYtPreview.dataset.metrics = String(!s.hideMetrics);
    els.thumbModeHint.textContent = THUMB_HINTS[s.thumbnailMode] || THUMB_HINTS.blur;
    els.thumbBtns.forEach((btn) => {
      btn.classList.toggle("active", s.thumbnailMode === btn.dataset.thumb);
    });

    const thumbActive = s.thumbnailMode !== "off";
    els.thumbSuboptions.classList.toggle("dimmed", !thumbActive);
    els.toggleHidePreviews.checked = s.hideHoverPreviews;
    els.toggleHidePreviews.disabled = !thumbActive;
    els.toggleRevealHover.checked = s.revealThumbOnHover;
    els.toggleRevealHover.disabled = !thumbActive;

    els.toggleShorts.checked = s.removeShorts;
    els.shortsActionWrap.classList.toggle("dimmed", !s.removeShorts);
    els.shortsActionBtns.forEach((btn) => {
      btn.classList.toggle("active", s.shortsUrlAction === btn.dataset.shortsAction);
      btn.disabled = !s.removeShorts;
    });

    SHIELD_TOGGLES.forEach(([elKey, settingKey]) => {
      els[elKey].checked = s[settingKey];
    });

    // Rules tab
    const limitVal = Number(s.dailyLimitMinutes || 0);
    els.limitPills.forEach((btn) => {
      const isMatch = Number(btn.dataset.limit) === limitVal;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-pressed", String(isMatch));
    });
    renderUsageProgress();

    els.toggleSchedule.checked = s.scheduleEnabled;
    els.scheduleFields.classList.toggle("dimmed", !s.scheduleEnabled);
    els.inputSchedStart.value = s.scheduleStart;
    els.inputSchedEnd.value = s.scheduleEnd;
    els.selectSchedPreset.value = s.schedulePreset;
    els.dayPills.forEach((btn) => {
      const day = Number(btn.dataset.day);
      btn.classList.toggle("active", s.scheduleDays.includes(day));
    });

    renderChips(els.keywordsList, s.blockedKeywords, (kw) => {
      proposeUpdate({
        blockedKeywords: currentSettings.blockedKeywords.filter((item) => item !== kw)
      });
    });

    renderChips(els.channelsList, s.trustedChannels, (ch) => {
      proposeUpdate({
        trustedChannels: currentSettings.trustedChannels.filter((item) => item !== ch)
      });
    });

    els.toggleFriction.checked = s.frictionLock;
    if (!s.frictionLock || frictionUnlocked) {
      els.frictionBanner.hidden = true;
    }

    renderChannelContext();
  }

  function saveSettings(nextSettings, showSaved = true) {
    const normalized = cfg.normalizeSettings(nextSettings);
    currentSettings = normalized;
    render();
    if (showSaved) {
      flashSavedIndicator();
    }
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.set({ [cfg.STORAGE_KEY]: normalized });
    }
  }

  function proposeUpdate(patchOrNext) {
    const candidate = cfg.normalizeSettings(Object.assign({}, currentSettings, patchOrNext));
    if (currentSettings.frictionLock && !frictionUnlocked && isWeakeningChange(currentSettings, candidate)) {
      pendingChange = candidate;
      els.frictionBanner.hidden = false;
      els.holdLabel.textContent = "Hold 3s";
      els.holdProgress.style.width = "0%";
      render();
      els.unlockHoldBtn.focus();
      return;
    }
    saveSettings(candidate);
  }

  function cancelHold() {
    if (holdFrame !== null) {
      cancelAnimationFrame(holdFrame);
      holdFrame = null;
    }
    els.holdProgress.style.width = "0%";
    els.holdLabel.textContent = "Hold 3s";
  }

  function startHold() {
    if (holdFrame !== null) return;
    holdStartTime = performance.now();
    els.holdLabel.textContent = "Hold…";

    function tick(now) {
      const elapsed = now - holdStartTime;
      const pct = Math.min(100, (elapsed / HOLD_DURATION_MS) * 100);
      els.holdProgress.style.width = pct.toFixed(1) + "%";

      if (elapsed >= HOLD_DURATION_MS) {
        holdFrame = null;
        frictionUnlocked = true;
        els.frictionBanner.hidden = true;
        els.holdProgress.style.width = "0%";
        if (pendingChange) {
          const toApply = pendingChange;
          pendingChange = null;
          saveSettings(toApply);
        }
        return;
      }
      holdFrame = requestAnimationFrame(tick);
    }

    holdFrame = requestAnimationFrame(tick);
  }

  function addKeywordsFromInput() {
    const raw = els.inputKeyword.value || "";
    const additions = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (additions.length === 0) return;
    els.inputKeyword.value = "";
    proposeUpdate({
      blockedKeywords: [...currentSettings.blockedKeywords, ...additions]
    });
  }

  function addChannelFromInput() {
    const clean = cfg.normalizeChannelId(els.inputChannel.value || "");
    if (!clean) return;
    els.inputChannel.value = "";
    proposeUpdate({
      trustedChannels: [...currentSettings.trustedChannels, clean]
    });
  }

  function refreshUsageBadge() {
    if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) return;
    const today = cfg.getLocalDateKey();
    chrome.storage.local.get(cfg.USAGE_STORAGE_KEY, (res) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      const usage = (res && res[cfg.USAGE_STORAGE_KEY]) || {};
      currentUsageMinutes = usage.date === today ? Math.floor((usage.seconds || 0) / 60) : 0;
      renderUsageProgress();
    });
  }

  function queryActiveTabContext() {
    if (typeof chrome === "undefined" || !chrome.tabs) return;
    chrome.tabs.query(
      { active: true, currentWindow: true, url: cfg.YOUTUBE_URL_PATTERNS },
      (tabs) => {
        if ((chrome.runtime && chrome.runtime.lastError) || !tabs || !tabs[0] || !tabs[0].id) {
          return;
        }
        const tab = tabs[0];
        if (!cfg.isYouTubePageUrl(tab.url)) return;
        chrome.tabs.sendMessage(tab.id, { type: "YTB_GET_PAGE_CONTEXT" }, (resp) => {
          if (chrome.runtime && chrome.runtime.lastError) return;
          if (resp && resp.isYouTube) {
            activeTabContext = Object.assign({ tabId: tab.id }, resp);
            renderChannelContext();
            render();
          }
        });
      }
    );
  }

  // Tabs
  els.tabBtns.forEach((btn, idx) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    btn.addEventListener("keydown", (event) => {
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        const delta = event.key === "ArrowRight" ? 1 : -1;
        const nextIdx = (idx + delta + els.tabBtns.length) % els.tabBtns.length;
        const nextBtn = els.tabBtns[nextIdx];
        switchTab(nextBtn.dataset.tab);
        nextBtn.focus();
      }
    });
  });

  // Core & Shields
  els.masterToggle.addEventListener("change", () => {
    proposeUpdate({ enabled: els.masterToggle.checked });
  });

  els.resumeBtn.addEventListener("click", () => {
    proposeUpdate({ enabled: true });
  });

  els.contextPeekBtn.addEventListener("click", () => {
    if (!activeTabContext || !activeTabContext.tabId || !chrome.tabs) return;
    chrome.tabs.sendMessage(activeTabContext.tabId, { type: "YTB_TOGGLE_PEEK" }, (resp) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      if (resp && typeof resp.peeking === "boolean") {
        els.contextPeekBtn.textContent = resp.peeking ? "Unpeek" : "Peek";
      }
    });
  });

  els.contextTrustBtn.addEventListener("click", () => {
    if (!activeTabContext || !activeTabContext.channelId) return;
    const ch = activeTabContext.channelId;
    const exists = currentSettings.trustedChannels.includes(ch);
    const nextList = exists
      ? currentSettings.trustedChannels.filter((c) => c !== ch)
      : [...currentSettings.trustedChannels, ch];
    proposeUpdate({ trustedChannels: nextList });
  });

  els.presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const preset = cfg.PRESETS[btn.dataset.preset];
      if (!preset) return;
      proposeUpdate(preset);
    });
  });

  els.thumbBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      proposeUpdate({ thumbnailMode: btn.dataset.thumb });
    });
  });

  els.toggleHidePreviews.addEventListener("change", () => {
    proposeUpdate({ hideHoverPreviews: els.toggleHidePreviews.checked });
  });

  els.toggleRevealHover.addEventListener("change", () => {
    proposeUpdate({ revealThumbOnHover: els.toggleRevealHover.checked });
  });

  els.toggleShorts.addEventListener("change", () => {
    proposeUpdate({ removeShorts: els.toggleShorts.checked });
  });

  els.shortsActionBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      proposeUpdate({ shortsUrlAction: btn.dataset.shortsAction });
    });
  });

  SHIELD_TOGGLES.forEach(([elKey, settingKey]) => {
    els[elKey].addEventListener("change", () => {
      proposeUpdate({ [settingKey]: els[elKey].checked });
    });
  });

  // Rules & Time
  els.limitPills.forEach((btn) => {
    btn.addEventListener("click", () => {
      proposeUpdate({ dailyLimitMinutes: Number(btn.dataset.limit) });
    });
  });

  els.resetUsageBtn.addEventListener("click", () => {
    if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) return;
    const today = cfg.getLocalDateKey();
    chrome.storage.local.set(
      { [cfg.USAGE_STORAGE_KEY]: { date: today, seconds: 0, snoozeBonusSeconds: 0, lastTickAt: 0 } },
      () => {
        currentUsageMinutes = 0;
        renderUsageProgress();
        flashSavedIndicator("Reset");
      }
    );
  });

  els.toggleSchedule.addEventListener("change", () => {
    proposeUpdate({ scheduleEnabled: els.toggleSchedule.checked });
  });

  els.inputSchedStart.addEventListener("change", () => {
    proposeUpdate({ scheduleStart: els.inputSchedStart.value });
  });

  els.inputSchedEnd.addEventListener("change", () => {
    proposeUpdate({ scheduleEnd: els.inputSchedEnd.value });
  });

  els.selectSchedPreset.addEventListener("change", () => {
    proposeUpdate({ schedulePreset: els.selectSchedPreset.value });
  });

  els.dayPills.forEach((btn) => {
    btn.addEventListener("click", () => {
      const day = Number(btn.dataset.day);
      const exists = currentSettings.scheduleDays.includes(day);
      const nextDays = exists
        ? currentSettings.scheduleDays.filter((d) => d !== day)
        : [...currentSettings.scheduleDays, day];
      proposeUpdate({ scheduleDays: nextDays });
    });
  });

  els.addKeywordBtn.addEventListener("click", addKeywordsFromInput);
  els.inputKeyword.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addKeywordsFromInput();
    }
  });

  els.addChannelBtn.addEventListener("click", addChannelFromInput);
  els.inputChannel.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addChannelFromInput();
    }
  });

  els.toggleFriction.addEventListener("change", () => {
    proposeUpdate({ frictionLock: els.toggleFriction.checked });
  });

  els.exportBtn.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(currentSettings, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "ytboost-settings.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    flashSavedIndicator("Exported");
  });

  els.importBtn.addEventListener("click", () => {
    els.importFile.value = "";
    els.importFile.click();
  });

  els.importFile.addEventListener("change", () => {
    const file = els.importFile.files && els.importFile.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        proposeUpdate(parsed);
        flashSavedIndicator("Imported");
      } catch (_err) {
        flashSavedIndicator("Invalid JSON");
      }
    };
    reader.readAsText(file);
  });

  els.resetBtn.addEventListener("click", () => {
    proposeUpdate(cfg.DEFAULT_SETTINGS);
  });

  // Hold-to-unlock
  els.unlockHoldBtn.addEventListener("pointerdown", startHold);
  els.unlockHoldBtn.addEventListener("pointerup", cancelHold);
  els.unlockHoldBtn.addEventListener("pointerleave", cancelHold);
  els.unlockHoldBtn.addEventListener("pointercancel", cancelHold);
  els.unlockHoldBtn.addEventListener("blur", cancelHold);
  els.unlockHoldBtn.addEventListener("keydown", (event) => {
    if ((event.key === " " || event.key === "Enter") && !event.repeat) {
      event.preventDefault();
      startHold();
    }
  });
  els.unlockHoldBtn.addEventListener("keyup", (event) => {
    if (event.key === " " || event.key === "Enter") {
      cancelHold();
    }
  });

  // Initialize
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.sync) {
    chrome.storage.sync.get(cfg.STORAGE_KEY, (result) => {
      if (chrome.runtime && chrome.runtime.lastError) {
        render();
        return;
      }
      currentSettings = cfg.normalizeSettings(result ? result[cfg.STORAGE_KEY] : undefined);
      render();
    });
  } else {
    render();
  }

  refreshUsageBadge();
  queryActiveTabContext();
})();

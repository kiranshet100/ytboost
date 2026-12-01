(function () {
  const cfg = globalThis.YTBoostConfig;
  const helpers = globalThis.__ytbHelpers;
  if (!cfg || !helpers) return;

  let blockedNoticeKind = null; // "shorts" | "playables" | null
  let lastAutoplayCheck = 0;
  let mutationTimer = null;
  let toastTimer = null;
  let adSkipTimer = null;
  let usageTimer = null;
  let priorAdAudioState = null;
  let lastSkipClickAt = 0;
  let pendingMutationRoots = new Set();

  const SKIP_BUTTON_SELECTORS = [
    "button.ytp-skip-ad-button",
    "button.ytp-ad-skip-button",
    "button.ytp-ad-skip-button-modern",
    ".ytp-ad-skip-button-container button",
    ".ytp-ad-skip-button-slot button",
    ".ytp-ad-survey-interstitial-action-button",
    'button[id^="skip-button"]'
  ].join(", ");

  const METRIC_TEXT_RE =
    /^([\d.,\sKMBkmb+]+\s*(views?|watching(\s+now)?|subscribers?)\b|no\s+views)$/i;

  const CARD_SELECTOR = [
    "ytd-rich-item-renderer",
    "ytd-video-renderer",
    "ytd-compact-video-renderer",
    "ytd-grid-video-renderer",
    "yt-lockup-view-model",
    "ytm-video-with-context-renderer",
    "ytm-rich-item-renderer"
  ].join(", ");

  function getSettings() {
    return globalThis.__ytbCurrentSettings || cfg.DEFAULT_SETTINGS;
  }

  function getBlockedMessage(kind) {
    if (kind === "playables") {
      return "YouTube Playables is blocked while Focus Mode is active.";
    }
    return "A YouTube Shorts link was blocked while Focus Mode is active.";
  }

  function showToast(message) {
    const parent = document.body || document.documentElement;
    if (!parent) return;

    let toast = document.getElementById("ytb-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "ytb-toast";
      toast.setAttribute("role", "status");
      parent.appendChild(toast);
    }
    toast.textContent = message;
    toast.hidden = false;

    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(() => {
      toastTimer = null;
      if (toast) toast.hidden = true;
    }, 4000);
  }

  function checkBlockedParam() {
    try {
      const url = new URL(window.location.href);
      const blocked = url.searchParams.get("ytb_blocked");
      if (blocked === "shorts" || blocked === "playables") {
        blockedNoticeKind = blocked;
        url.searchParams.delete("ytb_blocked");
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);

        const settings = getSettings();
        if (settings.enabled && !settings.hideHomeFeed) {
          showToast(getBlockedMessage(blocked));
        }
      }
    } catch (_err) {
      // Ignore malformed URL.
    }
  }

  function updateHomeState(overridePathname) {
    const pathname =
      typeof overridePathname === "string" ? overridePathname : window.location.pathname;
    const isHome = pathname === "/";
    document.documentElement.setAttribute("data-ytb-is-home", String(isHome));
    if (!isHome) {
      blockedNoticeKind = null;
      return;
    }

    const settings = getSettings();
    if (!settings.enabled || !settings.hideHomeFeed) return;
    ensureFocusHomeCard();
  }

  function focusSearchInput() {
    const input =
      document.querySelector('ytd-masthead input[name="search_query"]') ||
      document.querySelector("#masthead input#search") ||
      document.querySelector('input[name="search_query"]');
    if (input) {
      input.focus();
      input.select();
    } else {
      const mobileSearchBtn = document.querySelector('button[aria-label="Search YouTube"]');
      if (mobileSearchBtn) mobileSearchBtn.click();
    }
  }

  function ensureFocusHomeCard() {
    const existing = document.getElementById("ytb-focus-home");
    const targetParent =
      document.querySelector('ytd-browse[page-subtype="home"] #primary') ||
      document.querySelector('ytd-browse[page-subtype="home"]') ||
      document.querySelector("ytm-browse");

    if (!targetParent) return;

    if (existing) {
      const notice = existing.querySelector(".ytb-focus-notice");
      if (notice) {
        notice.hidden = !blockedNoticeKind;
        if (blockedNoticeKind) {
          notice.textContent = getBlockedMessage(blockedNoticeKind);
        }
      }
      if (existing.parentElement !== targetParent) {
        targetParent.prepend(existing);
      }
      return;
    }

    const card = document.createElement("section");
    card.id = "ytb-focus-home";
    card.setAttribute("aria-label", "YTBoost Focus Mode");

    const badge = document.createElement("div");
    badge.className = "ytb-focus-badge";
    badge.textContent = "YTBoost Focus Mode";

    const heading = document.createElement("h2");
    heading.textContent = "Home feed hidden to protect your focus";

    const desc = document.createElement("p");
    desc.textContent =
      "Use search for intentional lookup, or jump straight to your subscriptions and saved playlists.";

    const notice = document.createElement("div");
    notice.className = "ytb-focus-notice";
    notice.hidden = !blockedNoticeKind;
    if (blockedNoticeKind) {
      notice.textContent = getBlockedMessage(blockedNoticeKind);
    }

    const actions = document.createElement("div");
    actions.className = "ytb-focus-actions";

    const searchBtn = document.createElement("button");
    searchBtn.type = "button";
    searchBtn.className = "ytb-btn-primary";
    searchBtn.textContent = "Search YouTube";
    searchBtn.addEventListener("click", focusSearchInput);

    const subsLink = document.createElement("a");
    subsLink.className = "ytb-btn-secondary";
    subsLink.href = "/feed/subscriptions";
    subsLink.textContent = "Subscriptions";

    const wlLink = document.createElement("a");
    wlLink.className = "ytb-btn-secondary";
    wlLink.href = "/playlist?list=WL";
    wlLink.textContent = "Watch Later";

    actions.append(searchBtn, subsLink, wlLink);
    card.append(badge, heading, desc, notice, actions);
    targetParent.prepend(card);
  }

  function disableAutoplayIfNeeded() {
    const settings = getSettings();
    if (!settings.enabled || !settings.disableAutoplayAndEndScreens) return;

    const now = Date.now();
    if (now - lastAutoplayCheck < 1000) return;

    const btn = document.querySelector("#movie_player .ytp-autonext-button, .ytp-autonext-button");
    if (btn && btn.getAttribute("aria-checked") === "true" && !btn.disabled) {
      lastAutoplayCheck = now;
      btn.click();
    }
  }

  function silenceHoverPreviewVideo() {
    const settings = getSettings();
    if (!settings.enabled || settings.thumbnailMode === "off" || !settings.hideHoverPreviews) {
      return;
    }
    const previewVideos = document.querySelectorAll("ytd-video-preview video, #video-preview video");
    previewVideos.forEach((video) => {
      if (!video.paused) {
        video.pause();
      }
      video.muted = true;
    });
  }

  function queryAcrossRoots(roots, selector) {
    if (!roots) {
      return Array.from(document.querySelectorAll(selector));
    }
    const results = new Set();
    roots.forEach((root) => {
      if (!root || root.nodeType !== 1) return;
      if (typeof root.matches === "function" && root.matches(selector)) {
        results.add(root);
      }
      if (typeof root.querySelectorAll === "function") {
        root.querySelectorAll(selector).forEach((el) => results.add(el));
      }
    });
    return Array.from(results);
  }

  function toggleHiddenGroup(attrName, isEnabled, matchFn) {
    if (!isEnabled) {
      document.querySelectorAll(`[${attrName}="true"]`).forEach((el) => {
        el.removeAttribute(attrName);
      });
      return;
    }
    matchFn((el) => el.setAttribute(attrName, "true"));
  }

  function pruneDynamicSections(roots) {
    const settings = getSettings();

    toggleHiddenGroup("data-ytb-hidden-shorts", settings.enabled && settings.removeShorts, (hide) => {
      queryAcrossRoots(roots, "ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer").forEach((entry) => {
        const link = entry.querySelector("a#endpoint, a");
        if (!link) return;
        const href = link.getAttribute("href") || "";
        const title = (link.getAttribute("title") || "").trim().toLowerCase();
        const label = (link.textContent || "").trim().toLowerCase();
        if (href.startsWith("/shorts") || title === "shorts" || label === "shorts") {
          hide(entry);
        }
      });

      queryAcrossRoots(roots, "yt-tab-shape, tp-yt-paper-tab").forEach((tab) => {
        const tabTitle = (tab.getAttribute("tab-title") || "").trim().toLowerCase();
        const text = (tab.textContent || "").trim().toLowerCase();
        if (tabTitle === "shorts" || text === "shorts") {
          hide(tab);
        }
      });

      queryAcrossRoots(roots, "yt-chip-cloud-chip-renderer").forEach((chip) => {
        if ((chip.textContent || "").trim().toLowerCase() === "shorts") {
          hide(chip);
        }
      });
    });

    toggleHiddenGroup(
      "data-ytb-hidden-playables",
      settings.enabled && settings.removePlayables,
      (hide) => {
        queryAcrossRoots(roots, "ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer").forEach(
          (entry) => {
            const link = entry.querySelector("a#endpoint, a");
            if (!link) return;
            const href = link.getAttribute("href") || "";
            const title = (link.getAttribute("title") || "").trim().toLowerCase();
            const label = (link.textContent || "").trim().toLowerCase();
            if (href.startsWith("/playables") || title === "playables" || label === "playables") {
              hide(entry);
            }
          }
        );

        queryAcrossRoots(
          roots,
          "ytd-rich-shelf-renderer, grid-shelf-view-model, ytd-rich-section-renderer"
        ).forEach((shelf) => {
          const titleEl = shelf.querySelector("#title, h2, .yt-shelf-header-layout__title");
          const shelfTitle = (titleEl ? titleEl.textContent : "").trim().toLowerCase();
          if (shelfTitle === "playables" || shelfTitle === "youtube playables") {
            hide(shelf);
          }
        });
      }
    );

    toggleHiddenGroup(
      "data-ytb-hidden-extra",
      settings.enabled && settings.cleanExploreAndPosts,
      (hide) => {
        queryAcrossRoots(roots, "ytd-guide-section-renderer").forEach((section) => {
          const titleEl = section.querySelector("#guide-section-title");
          const sectionTitle = (titleEl ? titleEl.textContent : "").trim().toLowerCase();
          if (sectionTitle === "explore" || sectionTitle === "more from youtube") {
            hide(section);
          }
        });
      }
    );
  }

  function pruneVanityMetrics(roots) {
    const settings = getSettings();
    const active = settings.enabled && settings.hideMetrics;
    const selector = [
      "ytd-video-meta-block #metadata-line span",
      ".yt-content-metadata-view-model__metadata-text",
      "ytd-watch-info-text #info span",
      "#info-container #info span",
      "ytm-badge-and-byline-renderer span"
    ].join(", ");

    if (!active) {
      document.querySelectorAll('[data-ytb-metric-hidden="true"]').forEach((el) => {
        el.removeAttribute("data-ytb-metric-hidden");
      });
      return;
    }

    queryAcrossRoots(roots, selector).forEach((span) => {
      const txt = (span.textContent || "").trim();
      if (METRIC_TEXT_RE.test(txt)) {
        span.setAttribute("data-ytb-metric-hidden", "true");
      } else if (span.hasAttribute("data-ytb-metric-hidden")) {
        span.removeAttribute("data-ytb-metric-hidden");
      }
    });
  }

  function detectActiveChannelContext() {
    const pathname = window.location.pathname;
    if (pathname.startsWith("/watch")) {
      const ownerLink = document.querySelector(
        'ytd-watch-metadata ytd-video-owner-renderer a[href*="/@"], ' +
          'ytd-watch-metadata ytd-video-owner-renderer a[href*="/channel/"], ' +
          'ytd-watch-metadata ytd-video-owner-renderer a[href*="/c/"], ' +
          'ytd-watch-metadata ytd-video-owner-renderer a[href*="/user/"]'
      );
      if (!ownerLink) return { channelId: "", channelName: "" };
      const channelId = cfg.normalizeChannelId(ownerLink.getAttribute("href") || "");
      const nameEl = document.querySelector(
        "ytd-watch-metadata ytd-video-owner-renderer #channel-name yt-formatted-string a, " +
          "ytd-watch-metadata ytd-video-owner-renderer #channel-name"
      );
      const channelName = (nameEl ? nameEl.textContent : "").trim() || channelId;
      return { channelId, channelName };
    }

    const channelId = cfg.normalizeChannelId(pathname);
    if (channelId) {
      const titleEl = document.querySelector(
        "#channel-header #text, yt-page-header-renderer h1, #channel-name #text"
      );
      const channelName = (titleEl ? titleEl.textContent : "").trim() || channelId;
      return { channelId, channelName };
    }

    return { channelId: "", channelName: "" };
  }

  function updateTrustedChannelState(roots) {
    const settings = getSettings();
    const trustedSet = new Set(
      Array.isArray(settings.trustedChannels) ? settings.trustedChannels : []
    );

    const { channelId } = detectActiveChannelContext();
    const pageTrusted = settings.enabled && Boolean(channelId) && trustedSet.has(channelId);
    document.documentElement.setAttribute("data-ytb-trusted-channel", String(pageTrusted));

    if (!settings.enabled || trustedSet.size === 0) {
      document.querySelectorAll('[data-ytb-trusted-card="true"]').forEach((el) => {
        el.removeAttribute("data-ytb-trusted-card");
      });
      return;
    }

    queryAcrossRoots(roots, CARD_SELECTOR).forEach((card) => {
      const link = card.querySelector(
        'a[href*="/@"], a[href*="/channel/"], a[href*="/c/"], a[href*="/user/"]'
      );
      const cardChannel = link ? cfg.normalizeChannelId(link.getAttribute("href") || "") : "";
      if (cardChannel && trustedSet.has(cardChannel)) {
        card.setAttribute("data-ytb-trusted-card", "true");
      } else if (card.hasAttribute("data-ytb-trusted-card")) {
        card.removeAttribute("data-ytb-trusted-card");
      }
    });
  }

  function applyKeywordFilter(roots) {
    const settings = getSettings();
    const keywords = Array.isArray(settings.blockedKeywords) ? settings.blockedKeywords : [];

    if (!settings.enabled || keywords.length === 0) {
      document.querySelectorAll('[data-ytb-hidden-keyword="true"]').forEach((el) => {
        el.removeAttribute("data-ytb-hidden-keyword");
      });
      return;
    }

    queryAcrossRoots(roots, CARD_SELECTOR).forEach((card) => {
      const titleEl = card.querySelector(
        "#video-title, .yt-lockup-metadata-view-model__title, h3"
      );
      const channelEl = card.querySelector("#channel-name, ytd-channel-name, .yt-content-metadata-view-model__metadata-row");
      const combined = (
        (titleEl ? titleEl.textContent : "") +
        " " +
        (channelEl ? channelEl.textContent : "")
      ).toLowerCase();

      const matched = combined.trim() && keywords.some((kw) => combined.includes(kw));
      if (matched) {
        card.setAttribute("data-ytb-hidden-keyword", "true");
      } else if (card.hasAttribute("data-ytb-hidden-keyword")) {
        card.removeAttribute("data-ytb-hidden-keyword");
      }
    });
  }

  function dismissEnforcementDialogs() {
    const settings = getSettings();
    if (!settings.enabled || !settings.removeAds) return;

    const enforcement = document.querySelector(
      "tp-yt-paper-dialog[opened] ytd-enforcement-message-view-model, ytd-enforcement-message-view-model"
    );
    if (!enforcement) return;

    const dialog = enforcement.closest("tp-yt-paper-dialog");
    if (dialog) {
      if (typeof dialog.close === "function") {
        try {
          dialog.close();
        } catch (_err) {
          // Fallback below.
        }
      }
      dialog.removeAttribute("opened");
      dialog.style.display = "none";
    }

    const anyOpenDialog = document.querySelector("tp-yt-paper-dialog[opened]");
    if (!anyOpenDialog) {
      document.querySelectorAll("tp-yt-iron-overlay-backdrop").forEach((backdrop) => {
        backdrop.removeAttribute("opened");
        backdrop.style.display = "none";
      });
      const ytdApp = document.querySelector("ytd-app");
      if (ytdApp) {
        ytdApp.removeAttribute("inert");
        ytdApp.removeAttribute("aria-hidden");
      }
      if (document.body && document.body.style.overflow === "hidden") {
        document.body.style.overflow = "";
      }
    }

    const video = document.querySelector("#movie_player video.html5-main-video");
    if (video && video.paused) {
      video.play().catch(() => {});
    }
  }

  function stopAdSkipLoop() {
    if (adSkipTimer !== null) {
      window.clearInterval(adSkipTimer);
      adSkipTimer = null;
    }
  }

  function readRateEntry(store) {
    try {
      const raw = store.getItem("yt-player-playback-rate");
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const rate = Number(parsed && parsed.data);
      if (!Number.isFinite(rate) || rate < 0.25 || rate > 4) return null;
      return { rate, creation: Number(parsed && parsed.creation) || 0 };
    } catch (_err) {
      return null;
    }
  }

  function getStoredYoutubePlaybackRate() {
    const sess =
      typeof window.sessionStorage !== "undefined" ? readRateEntry(window.sessionStorage) : null;
    const loc =
      typeof window.localStorage !== "undefined" ? readRateEntry(window.localStorage) : null;
    if (sess && loc) return sess.creation >= loc.creation ? sess.rate : loc.rate;
    if (sess) return sess.rate;
    if (loc) return loc.rate;
    return null;
  }

  function syncPlaybackRateFromSetting(targetVideo) {
    const player = document.getElementById("movie_player");
    if (player && isPlayerShowingAd(player)) return;

    const video = targetVideo || (player && player.querySelector("video.html5-main-video"));
    if (!video) return;

    const storedRate = getStoredYoutubePlaybackRate();
    if (storedRate !== null && Math.abs(video.playbackRate - storedRate) > 0.01) {
      video.playbackRate = storedRate;
    }
  }

  function restoreAudioState(video) {
    if (!priorAdAudioState || !video) return;
    video.muted = priorAdAudioState.muted;
    const preferredRate = getStoredYoutubePlaybackRate();
    video.playbackRate = preferredRate !== null ? preferredRate : priorAdAudioState.rate;
    priorAdAudioState = null;
  }

  function clickSkipButtons() {
    const now = Date.now();
    if (now - lastSkipClickAt < 250) return;

    let clicked = false;
    document.querySelectorAll(SKIP_BUTTON_SELECTORS).forEach((btn) => {
      if (btn && !btn.disabled && typeof btn.click === "function") {
        btn.click();
        clicked = true;
      }
    });
    if (clicked) {
      lastSkipClickAt = now;
    }
  }

  function isPlayerShowingAd(player) {
    return (
      player.classList.contains("ad-showing") || player.classList.contains("ad-interrupting")
    );
  }

  function handlePlayerAds() {
    const settings = getSettings();
    const player = document.getElementById("movie_player");
    if (!player) {
      stopAdSkipLoop();
      return;
    }

    const video = player.querySelector("video.html5-main-video");
    if (!settings.enabled || !settings.removeAds || !isPlayerShowingAd(player)) {
      stopAdSkipLoop();
      restoreAudioState(video);
      return;
    }

    if (video && !priorAdAudioState) {
      priorAdAudioState = {
        muted: video.muted,
        rate: video.playbackRate || 1
      };
    }

    clickSkipButtons();

    // Re-check immediately in case clicking Skip already exited the ad.
    if (!isPlayerShowingAd(player)) {
      stopAdSkipLoop();
      restoreAudioState(video);
      return;
    }

    if (video) {
      video.muted = true;

      if (video.paused) {
        video.play().catch(() => {});
      }

      if (video.readyState >= 1 && Number.isFinite(video.duration) && video.duration > 0.3) {
        if (video.playbackRate < 16) {
          video.playbackRate = 16;
        }
        const targetTime = Math.max(0, video.duration - 0.05);
        if (video.currentTime < targetTime) {
          video.currentTime = targetTime;
        }
      }
    }

    if (adSkipTimer === null) {
      adSkipTimer = window.setInterval(handlePlayerAds, 50);
    }
  }

  function ensurePlayerAdObserver() {
    const player = document.getElementById("movie_player");
    if (!player) return;

    if (player.dataset.ytbAdWatched !== "true") {
      player.dataset.ytbAdWatched = "true";
      const playerObserver = new MutationObserver(handlePlayerAds);
      playerObserver.observe(player, {
        attributes: true,
        attributeFilter: ["class"]
      });
    }

    const video = player.querySelector("video.html5-main-video");
    if (video && video.dataset.ytbSpeedWatched !== "true") {
      video.dataset.ytbSpeedWatched = "true";
      const onVideoReady = () => syncPlaybackRateFromSetting(video);
      video.addEventListener("loadedmetadata", onVideoReady);
      video.addEventListener("loadeddata", onVideoReady);
      video.addEventListener("playing", onVideoReady);
    }
  }

  function togglePeekMode(forceState) {
    const currentlyPeeking = document.documentElement.getAttribute("data-ytb-peek") === "true";
    const nextState = typeof forceState === "boolean" ? forceState : !currentlyPeeking;
    document.documentElement.setAttribute("data-ytb-peek", String(nextState));

    const parent = document.body || document.documentElement;
    if (!parent) return;

    let banner = document.getElementById("ytb-peek-banner");
    if (nextState) {
      if (!banner) {
        banner = document.createElement("div");
        banner.id = "ytb-peek-banner";
        const span = document.createElement("span");
        span.textContent = "Peek mode active";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = "Hide Again";
        btn.addEventListener("click", () => togglePeekMode(false));
        banner.append(span, btn);
        parent.appendChild(banner);
      }
      banner.hidden = false;
    } else if (banner) {
      banner.hidden = true;
    }
  }

  function hideLimitOverlay() {
    const existing = document.getElementById("ytb-limit-overlay");
    if (existing) existing.hidden = true;
  }

  function showLimitOverlay(limitMinutes) {
    const parent = document.body || document.documentElement;
    if (!parent) return;

    document.querySelectorAll("video").forEach((v) => {
      if (!v.paused) v.pause();
    });

    let overlay = document.getElementById("ytb-limit-overlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "ytb-limit-overlay";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");

      const card = document.createElement("div");
      card.className = "ytb-limit-card";

      const title = document.createElement("h2");
      title.textContent = "Daily YouTube limit reached";

      const desc = document.createElement("p");
      desc.className = "ytb-limit-desc";

      const actions = document.createElement("div");
      actions.className = "ytb-limit-actions";

      const homeLink = document.createElement("a");
      homeLink.className = "ytb-limit-primary";
      homeLink.href = "/";
      homeLink.textContent = "Step Away / Go Home";

      const snoozeBtn = document.createElement("button");
      snoozeBtn.type = "button";
      snoozeBtn.className = "ytb-limit-secondary";
      snoozeBtn.textContent = "Snooze +10 min";
      snoozeBtn.addEventListener("click", snoozeDailyLimit);

      actions.append(homeLink, snoozeBtn);
      card.append(title, desc, actions);
      overlay.appendChild(card);
      parent.appendChild(overlay);
    }

    const descEl = overlay.querySelector(".ytb-limit-desc");
    if (descEl) {
      descEl.textContent = `You have reached your ${limitMinutes}-minute daily YouTube budget. Ready to take a break?`;
    }
    overlay.hidden = false;
  }

  function snoozeDailyLimit() {
    if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) {
      hideLimitOverlay();
      return;
    }
    const today = cfg.getLocalDateKey();
    chrome.storage.local.get(cfg.USAGE_STORAGE_KEY, (res) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      const cur = (res && res[cfg.USAGE_STORAGE_KEY]) || {};
      const base =
        cur.date === today
          ? cur
          : { date: today, seconds: 0, snoozeBonusSeconds: 0, lastTickAt: 0 };
      const updated = Object.assign({}, base, {
        snoozeBonusSeconds: (base.snoozeBonusSeconds || 0) + 600
      });
      chrome.storage.local.set({ [cfg.USAGE_STORAGE_KEY]: updated }, () => {
        hideLimitOverlay();
      });
    });
  }

  function evaluateDailyLimit(incrementSeconds) {
    const settings = getSettings();
    if (!settings.enabled || !settings.dailyLimitMinutes || settings.dailyLimitMinutes <= 0) {
      hideLimitOverlay();
      return;
    }
    if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) return;

    const today = cfg.getLocalDateKey();
    const now = Date.now();

    chrome.storage.local.get(cfg.USAGE_STORAGE_KEY, (res) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      const stored = (res && res[cfg.USAGE_STORAGE_KEY]) || {};
      let usage =
        stored.date === today
          ? Object.assign({}, stored)
          : { date: today, seconds: 0, snoozeBonusSeconds: 0, lastTickAt: 0 };

      if (
        incrementSeconds > 0 &&
        document.visibilityState === "visible" &&
        (!usage.lastTickAt || now - usage.lastTickAt >= 10000)
      ) {
        usage.seconds = (usage.seconds || 0) + incrementSeconds;
        usage.lastTickAt = now;
        chrome.storage.local.set({ [cfg.USAGE_STORAGE_KEY]: usage });
      }

      const thresholdSeconds = settings.dailyLimitMinutes * 60 + (usage.snoozeBonusSeconds || 0);
      if ((usage.seconds || 0) >= thresholdSeconds) {
        showLimitOverlay(settings.dailyLimitMinutes);
      } else {
        hideLimitOverlay();
      }
    });
  }

  function startUsageTracker() {
    if (usageTimer !== null) return;
    usageTimer = window.setInterval(() => {
      evaluateDailyLimit(15);
    }, 15000);
    evaluateDailyLimit(0);
  }

  function resolveRestrictedDestination(pathname) {
    const settings = getSettings();
    if (!settings.enabled) return null;

    if (settings.removeShorts && settings.shortsUrlAction !== "off" && cfg.isShortsPath(pathname)) {
      if (settings.shortsUrlAction === "redirect") {
        const id = cfg.extractShortsVideoId(pathname);
        if (id) {
          return window.location.origin + "/watch?v=" + id;
        }
      }
      blockedNoticeKind = "shorts";
      return window.location.origin + "/?ytb_blocked=shorts";
    }

    if (settings.removePlayables && cfg.isPlayablesPath(pathname)) {
      blockedNoticeKind = "playables";
      return window.location.origin + "/?ytb_blocked=playables";
    }

    return null;
  }

  function handleRestrictedClickCapture(event) {
    const target = event.target;
    if (!target || typeof target.closest !== "function") return;
    const anchor = target.closest('a[href*="/shorts"], a[href*="/playables"]');
    if (!anchor) return;

    let parsed;
    try {
      parsed = new URL(anchor.href, window.location.origin);
    } catch (_err) {
      return;
    }

    const destination = resolveRestrictedDestination(parsed.pathname);
    if (!destination) return;

    event.preventDefault();
    event.stopPropagation();
    window.location.assign(destination);
  }

  function runAllChecks() {
    checkBlockedParam();
    const settings = getSettings();
    helpers.maybeHandleRestrictedUrls(settings);
    updateHomeState();
    disableAutoplayIfNeeded();
    silenceHoverPreviewVideo();
    pruneDynamicSections();
    pruneVanityMetrics();
    updateTrustedChannelState();
    applyKeywordFilter();
    dismissEnforcementDialogs();
    ensurePlayerAdObserver();
    handlePlayerAds();
    syncPlaybackRateFromSetting();
    evaluateDailyLimit(0);
  }

  function scheduleMutationWork(mutations) {
    if (
      Array.isArray(mutations) &&
      mutations.length > 0 &&
      mutations.every(
        (m) => m.target && typeof m.target.closest === "function" && m.target.closest("#movie_player")
      )
    ) {
      return;
    }

    if (Array.isArray(mutations)) {
      for (const m of mutations) {
        if (m.addedNodes) {
          for (const node of m.addedNodes) {
            if (node && node.nodeType === 1) {
              pendingMutationRoots.add(node);
            }
          }
        }
      }
    }

    if (document.querySelector("tp-yt-paper-dialog[opened] ytd-enforcement-message-view-model")) {
      dismissEnforcementDialogs();
    }

    if (mutationTimer !== null) return;
    mutationTimer = window.setTimeout(() => {
      mutationTimer = null;
      const roots =
        pendingMutationRoots.size > 0 && pendingMutationRoots.size <= 80
          ? Array.from(pendingMutationRoots)
          : null;
      pendingMutationRoots.clear();

      updateHomeState();
      disableAutoplayIfNeeded();
      silenceHoverPreviewVideo();
      pruneDynamicSections(roots);
      pruneVanityMetrics(roots);
      updateTrustedChannelState(roots);
      applyKeywordFilter(roots);
      dismissEnforcementDialogs();
      ensurePlayerAdObserver();
    }, 240);
  }

  window.addEventListener("yt-navigate-start", (event) => {
    priorAdAudioState = null;
    const nextUrlStr = event && event.detail && event.detail.url;
    if (typeof nextUrlStr !== "string") return;
    try {
      const nextUrl = new URL(nextUrlStr, window.location.origin);
      const destination = resolveRestrictedDestination(nextUrl.pathname);
      if (destination) {
        window.location.replace(destination);
        return;
      }
      updateHomeState(nextUrl.pathname);
    } catch (_err) {
      // Ignore parse failures.
    }
  });

  window.addEventListener("yt-navigate-finish", runAllChecks);
  window.addEventListener("yt-page-data-updated", runAllChecks);
  window.addEventListener("popstate", runAllChecks);
  window.addEventListener("ytb-settings-updated", runAllChecks);
  document.addEventListener("visibilitychange", () => {
    evaluateDailyLimit(0);
    if (document.visibilityState === "visible") {
      syncPlaybackRateFromSetting();
      window.setTimeout(() => syncPlaybackRateFromSetting(), 150);
    }
  });
  document.addEventListener("click", handleRestrictedClickCapture, true);

  if (typeof chrome !== "undefined") {
    if (chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        if (!message || typeof message !== "object") return false;
        if (message.type === "YTB_TOGGLE_PEEK") {
          togglePeekMode();
          sendResponse({ peeking: document.documentElement.getAttribute("data-ytb-peek") === "true" });
          return false;
        }
        if (message.type === "YTB_GET_PAGE_CONTEXT") {
          const ctx = detectActiveChannelContext();
          const settings = getSettings();
          const isTrusted =
            Boolean(ctx.channelId) &&
            Array.isArray(settings.trustedChannels) &&
            settings.trustedChannels.includes(ctx.channelId);
          sendResponse({
            isYouTube: true,
            channelId: ctx.channelId,
            channelName: ctx.channelName,
            isTrusted
          });
          return false;
        }
        return false;
      });
    }

    if (chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === "local" && changes[cfg.USAGE_STORAGE_KEY]) {
          evaluateDailyLimit(0);
        }
      });
    }
  }

  const rootTarget = document.body || document.documentElement;
  if (rootTarget) {
    const observer = new MutationObserver(scheduleMutationWork);
    observer.observe(rootTarget, {
      childList: true,
      subtree: true
    });
  }

  startUsageTracker();
  runAllChecks();
})();

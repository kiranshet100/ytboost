(function () {
  const cfg = globalThis.YTBoostConfig;
  if (!cfg) return;

  function readCachedSettings() {
    try {
      const raw = window.localStorage.getItem(cfg.LOCAL_CACHE_KEY);
      if (!raw) return cfg.normalizeSettings(cfg.DEFAULT_SETTINGS);
      return cfg.normalizeSettings(JSON.parse(raw));
    } catch (_err) {
      return cfg.normalizeSettings(cfg.DEFAULT_SETTINGS);
    }
  }

  function writeCachedSettings(settings) {
    try {
      window.localStorage.setItem(cfg.LOCAL_CACHE_KEY, JSON.stringify(settings));
    } catch (_err) {
      // Ignore storage quota or sandbox restrictions.
    }
  }

  function buildShortsRedirectUrl(action) {
    if (action === "redirect") {
      const videoId = cfg.extractShortsVideoId(window.location.pathname);
      if (videoId) {
        const nextUrl = new URL(window.location.href);
        nextUrl.pathname = "/watch";
        nextUrl.searchParams.set("v", videoId);
        return nextUrl.toString();
      }
    }
    const homeUrl = new URL(window.location.origin);
    homeUrl.pathname = "/";
    homeUrl.searchParams.set("ytb_blocked", "shorts");
    return homeUrl.toString();
  }

  function maybeHandleRestrictedUrls(settings) {
    if (!settings.enabled) return false;

    if (
      settings.removeShorts &&
      settings.shortsUrlAction !== "off" &&
      cfg.isShortsPath(window.location.pathname)
    ) {
      const targetUrl = buildShortsRedirectUrl(settings.shortsUrlAction);
      if (targetUrl && targetUrl !== window.location.href) {
        window.location.replace(targetUrl);
        return true;
      }
    }

    if (settings.removePlayables && cfg.isPlayablesPath(window.location.pathname)) {
      const homeUrl = new URL(window.location.origin);
      homeUrl.pathname = "/";
      homeUrl.searchParams.set("ytb_blocked", "playables");
      const targetUrl = homeUrl.toString();
      if (targetUrl !== window.location.href) {
        window.location.replace(targetUrl);
        return true;
      }
    }

    return false;
  }

  function applyPathTrustedChannel(settings) {
    if (!document.documentElement) return;
    const pathChannel = cfg.normalizeChannelId(window.location.pathname);
    const trusted =
      Boolean(pathChannel) &&
      Array.isArray(settings.trustedChannels) &&
      settings.trustedChannels.includes(pathChannel);
    if (trusted) {
      document.documentElement.setAttribute("data-ytb-trusted-channel", "true");
    } else if (!window.location.pathname.startsWith("/watch")) {
      document.documentElement.setAttribute("data-ytb-trusted-channel", "false");
    }
  }

  function applySettings(settings) {
    const normalized = cfg.normalizeSettings(settings);
    globalThis.__ytbCurrentSettings = normalized;
    cfg.applyDocumentAttributes(document, normalized);
    applyPathTrustedChannel(normalized);
    writeCachedSettings(normalized);
    window.dispatchEvent(new CustomEvent("ytb-settings-updated", { detail: normalized }));
    maybeHandleRestrictedUrls(normalized);
    return normalized;
  }

  // Apply cached (or default) attributes synchronously before first paint.
  const initialSettings = readCachedSettings();
  globalThis.__ytbCurrentSettings = initialSettings;
  cfg.applyDocumentAttributes(document, initialSettings);
  applyPathTrustedChannel(initialSettings);
  maybeHandleRestrictedUrls(initialSettings);

  globalThis.__ytbHelpers = {
    buildShortsRedirectUrl,
    maybeHandleRestrictedUrls,
    applySettings
  };

  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.sync) {
    chrome.storage.sync.get(cfg.STORAGE_KEY, (result) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      const stored = result ? result[cfg.STORAGE_KEY] : undefined;
      if (stored !== undefined) {
        applySettings(stored);
      } else {
        writeCachedSettings(initialSettings);
      }
    });

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "sync" || !changes[cfg.STORAGE_KEY]) return;
      applySettings(changes[cfg.STORAGE_KEY].newValue);
    });
  }
})();

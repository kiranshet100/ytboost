(function () {
  if (window.__ytbMainAdGuardInstalled) return;
  window.__ytbMainAdGuardInstalled = true;

  const LOCAL_CACHE_KEY = "__ytb_settings_cache_v1";
  const nativeJsonParse = JSON.parse;

  function isAdRemovalActive() {
    const docEl = document.documentElement;
    if (docEl && docEl.hasAttribute("data-ytb-ads")) {
      return (
        docEl.getAttribute("data-ytb-enabled") === "true" &&
        docEl.getAttribute("data-ytb-ads") === "true"
      );
    }

    try {
      const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
      if (raw) {
        const parsed = nativeJsonParse(raw);
        if (parsed && typeof parsed === "object") {
          return Boolean(parsed.enabled) && parsed.removeAds !== false;
        }
      }
    } catch (_err) {
      // Fallback to active default when localStorage is inaccessible.
    }

    return true;
  }

  function stripAdKeys(obj) {
    if (!obj || typeof obj !== "object" || Array.isArray(obj) || Object.isFrozen(obj)) {
      return obj;
    }

    if ("adPlacements" in obj) delete obj.adPlacements;
    if ("playerAds" in obj) delete obj.playerAds;
    if ("adSlots" in obj) delete obj.adSlots;
    if ("adBreakHeartbeatParams" in obj) delete obj.adBreakHeartbeatParams;

    if (obj.playerResponse && typeof obj.playerResponse === "object") {
      stripAdKeys(obj.playerResponse);
    }

    return obj;
  }

  function sanitizeIfRelevant(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return data;
    }
    if (
      !("adPlacements" in data) &&
      !("playerAds" in data) &&
      !("adSlots" in data) &&
      !("adBreakHeartbeatParams" in data) &&
      !("playerResponse" in data)
    ) {
      return data;
    }
    if (!isAdRemovalActive()) {
      return data;
    }
    return stripAdKeys(data);
  }

  // Trap initial server-rendered ytInitialPlayerResponse payload
  const initialDesc = Object.getOwnPropertyDescriptor(window, "ytInitialPlayerResponse");
  if (!initialDesc || initialDesc.configurable) {
    let storedPlayerResponse =
      initialDesc && "value" in initialDesc
        ? sanitizeIfRelevant(initialDesc.value)
        : undefined;

    Object.defineProperty(window, "ytInitialPlayerResponse", {
      configurable: true,
      enumerable: true,
      get() {
        return storedPlayerResponse;
      },
      set(nextVal) {
        storedPlayerResponse = sanitizeIfRelevant(nextVal);
      }
    });
  } else if ("value" in initialDesc) {
    sanitizeIfRelevant(initialDesc.value);
  }

  // Only inspect fetch() JSON responses from /youtubei/v1/player (never hijack global JSON.parse)
  if (
    typeof Response !== "undefined" &&
    Response.prototype &&
    typeof Response.prototype.json === "function"
  ) {
    const origRespJson = Response.prototype.json;
    Response.prototype.json = function (...args) {
      const respUrl = this && typeof this.url === "string" ? this.url : "";
      const promise = origRespJson.apply(this, args);
      if (!respUrl.includes("/youtubei/v1/player")) {
        return promise;
      }
      return promise.then((data) => sanitizeIfRelevant(data));
    };
  }
})();

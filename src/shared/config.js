(function (root) {
  if (root.YTBoostConfig) return;

  const STORAGE_KEY = "ytb_settings_v1";
  const LOCAL_CACHE_KEY = "__ytb_settings_cache_v1";
  const USAGE_STORAGE_KEY = "ytb_usage_v1";
  const SCHEDULE_STATE_KEY = "ytb_schedule_state_v1";
  const YOUTUBE_URL_PATTERNS = ["*://www.youtube.com/*", "*://m.youtube.com/*"];

  function isYouTubePageUrl(rawUrl) {
    if (typeof rawUrl !== "string" || !rawUrl) return false;
    try {
      const parsed = new URL(rawUrl);
      return (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        (parsed.hostname === "www.youtube.com" || parsed.hostname === "m.youtube.com")
      );
    } catch (_err) {
      return false;
    }
  }

  const PRESET_KEYS = [
    "enabled",
    "thumbnailMode",
    "revealThumbOnHover",
    "hideHoverPreviews",
    "removeShorts",
    "shortsUrlAction",
    "removePlayables",
    "removeAds",
    "hideHomeFeed",
    "hideWatchSidebar",
    "disableAutoplayAndEndScreens",
    "hideComments",
    "hideNotificationsAndChat",
    "deClickbaitTitles",
    "hideMetrics",
    "cleanExploreAndPosts",
    "frictionLock"
  ];

  const PRESETS = {
    light: {
      enabled: true,
      thumbnailMode: "blur",
      revealThumbOnHover: false,
      hideHoverPreviews: true,
      removeShorts: true,
      shortsUrlAction: "redirect",
      removePlayables: true,
      removeAds: true,
      hideHomeFeed: false,
      hideWatchSidebar: false,
      disableAutoplayAndEndScreens: true,
      hideComments: false,
      hideNotificationsAndChat: false,
      deClickbaitTitles: false,
      hideMetrics: false,
      cleanExploreAndPosts: true,
      frictionLock: false
    },
    study: {
      enabled: true,
      thumbnailMode: "blur",
      revealThumbOnHover: false,
      hideHoverPreviews: true,
      removeShorts: true,
      shortsUrlAction: "redirect",
      removePlayables: true,
      removeAds: true,
      hideHomeFeed: true,
      hideWatchSidebar: true,
      disableAutoplayAndEndScreens: true,
      hideComments: true,
      hideNotificationsAndChat: true,
      deClickbaitTitles: false,
      hideMetrics: true,
      cleanExploreAndPosts: true,
      frictionLock: false
    },
    lockdown: {
      enabled: true,
      thumbnailMode: "blank",
      revealThumbOnHover: false,
      hideHoverPreviews: true,
      removeShorts: true,
      shortsUrlAction: "block",
      removePlayables: true,
      removeAds: true,
      hideHomeFeed: true,
      hideWatchSidebar: true,
      disableAutoplayAndEndScreens: true,
      hideComments: true,
      hideNotificationsAndChat: true,
      deClickbaitTitles: true,
      hideMetrics: true,
      cleanExploreAndPosts: true,
      frictionLock: true
    }
  };

  const DEFAULT_RULES = {
    blockedKeywords: [],
    trustedChannels: [],
    dailyLimitMinutes: 0,
    scheduleEnabled: false,
    scheduleStart: "09:00",
    scheduleEnd: "18:00",
    scheduleDays: [1, 2, 3, 4, 5],
    schedulePreset: "study",
    scheduleOffPreset: "light"
  };

  const DEFAULT_SETTINGS = Object.assign({}, PRESETS.study, DEFAULT_RULES, {
    activePreset: "study"
  });

  const VALID_THUMB_MODES = ["off", "blur", "blank"];
  const VALID_SHORTS_ACTIONS = ["off", "redirect", "block"];
  const VALID_DAILY_LIMITS = [0, 15, 30, 45, 60, 90, 120];
  const VALID_SCHEDULE_PRESETS = ["study", "lockdown"];
  const VALID_SCHEDULE_OFF_PRESETS = ["light", "study", "off"];

  function normalizeTimeString(value, fallback) {
    if (typeof value !== "string") return fallback;
    const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return fallback;
    const hh = Number(match[1]);
    const mm = Number(match[2]);
    if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
      return fallback;
    }
    return String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0");
  }

  function normalizeKeywordList(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const item of list) {
      if (typeof item !== "string") continue;
      const clean = item.trim().toLowerCase().slice(0, 40);
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
      if (out.length >= 50) break;
    }
    return out;
  }

  function normalizeChannelId(raw) {
    if (typeof raw !== "string") return "";
    let val = raw.trim();
    if (!val) return "";
    if (/^https?:\/\//i.test(val)) {
      try {
        val = new URL(val).pathname;
      } catch (_err) {
        return "";
      }
    }
    val = val.split(/[?#]/)[0].replace(/^\/+|\/+$/g, "");
    if (!val) return "";

    const handleMatch = val.match(/^(@[^/]+)/);
    if (handleMatch) return handleMatch[1].toLowerCase();

    const prefixMatch = val.match(/^(channel|c|user)\/([^/]+)/i);
    if (prefixMatch) {
      return (prefixMatch[1] + "/" + prefixMatch[2]).toLowerCase();
    }

    if (/^[A-Za-z0-9_.-]{2,60}$/.test(val)) {
      return val.startsWith("@") ? val.toLowerCase() : "@" + val.toLowerCase();
    }
    return "";
  }

  function normalizeChannelList(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const item of list) {
      const clean = normalizeChannelId(item);
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
      if (out.length >= 100) break;
    }
    return out;
  }

  function normalizeScheduleDays(days) {
    if (!Array.isArray(days)) return DEFAULT_RULES.scheduleDays.slice();
    const valid = Array.from(
      new Set(
        days
          .map((d) => Number(d))
          .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
      )
    ).sort((a, b) => a - b);
    return valid;
  }

  function normalizeSettings(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const merged = Object.assign({}, DEFAULT_SETTINGS, src);

    merged.enabled = Boolean(merged.enabled);
    merged.thumbnailMode = VALID_THUMB_MODES.includes(merged.thumbnailMode)
      ? merged.thumbnailMode
      : DEFAULT_SETTINGS.thumbnailMode;
    merged.revealThumbOnHover = Boolean(merged.revealThumbOnHover);
    merged.hideHoverPreviews = Boolean(merged.hideHoverPreviews);
    merged.removeShorts = Boolean(merged.removeShorts);
    merged.shortsUrlAction = VALID_SHORTS_ACTIONS.includes(merged.shortsUrlAction)
      ? merged.shortsUrlAction
      : DEFAULT_SETTINGS.shortsUrlAction;
    merged.removePlayables = Boolean(merged.removePlayables);
    merged.removeAds = Boolean(merged.removeAds);
    merged.hideHomeFeed = Boolean(merged.hideHomeFeed);
    merged.hideWatchSidebar = Boolean(merged.hideWatchSidebar);
    merged.disableAutoplayAndEndScreens = Boolean(merged.disableAutoplayAndEndScreens);
    merged.hideComments = Boolean(merged.hideComments);
    merged.hideNotificationsAndChat = Boolean(merged.hideNotificationsAndChat);
    merged.deClickbaitTitles = Boolean(merged.deClickbaitTitles);
    merged.hideMetrics = Boolean(merged.hideMetrics);
    merged.cleanExploreAndPosts = Boolean(merged.cleanExploreAndPosts);
    merged.frictionLock = Boolean(merged.frictionLock);

    merged.blockedKeywords = normalizeKeywordList(src.blockedKeywords);
    merged.trustedChannels = normalizeChannelList(src.trustedChannels);

    const parsedLimit = Number(src.dailyLimitMinutes);
    merged.dailyLimitMinutes = VALID_DAILY_LIMITS.includes(parsedLimit)
      ? parsedLimit
      : Number.isFinite(parsedLimit) && parsedLimit >= 0 && parsedLimit <= 360
      ? Math.round(parsedLimit)
      : 0;

    merged.scheduleEnabled = Boolean(merged.scheduleEnabled);
    merged.scheduleStart = normalizeTimeString(src.scheduleStart, DEFAULT_RULES.scheduleStart);
    merged.scheduleEnd = normalizeTimeString(src.scheduleEnd, DEFAULT_RULES.scheduleEnd);
    merged.scheduleDays = normalizeScheduleDays(src.scheduleDays);
    merged.schedulePreset = VALID_SCHEDULE_PRESETS.includes(src.schedulePreset)
      ? src.schedulePreset
      : DEFAULT_RULES.schedulePreset;
    merged.scheduleOffPreset = VALID_SCHEDULE_OFF_PRESETS.includes(src.scheduleOffPreset)
      ? src.scheduleOffPreset
      : DEFAULT_RULES.scheduleOffPreset;

    merged.activePreset = detectPreset(merged);
    return merged;
  }

  function detectPreset(settings) {
    for (const [name, preset] of Object.entries(PRESETS)) {
      const matches = PRESET_KEYS.every((key) => settings[key] === preset[key]);
      if (matches) return name;
    }
    return "custom";
  }

  function applyDocumentAttributes(doc, settings) {
    if (!doc || !doc.documentElement) return;
    const el = doc.documentElement;
    el.setAttribute("data-ytb-enabled", String(settings.enabled));
    el.setAttribute("data-ytb-thumb", settings.thumbnailMode);
    el.setAttribute("data-ytb-reveal-hover", String(settings.revealThumbOnHover));
    el.setAttribute("data-ytb-hide-previews", String(settings.hideHoverPreviews));
    el.setAttribute("data-ytb-shorts", String(settings.removeShorts));
    el.setAttribute("data-ytb-playables", String(settings.removePlayables));
    el.setAttribute("data-ytb-ads", String(settings.removeAds));
    el.setAttribute("data-ytb-home", String(settings.hideHomeFeed));
    el.setAttribute("data-ytb-sidebar", String(settings.hideWatchSidebar));
    el.setAttribute("data-ytb-endscreens", String(settings.disableAutoplayAndEndScreens));
    el.setAttribute("data-ytb-comments", String(settings.hideComments));
    el.setAttribute("data-ytb-notif-chat", String(settings.hideNotificationsAndChat));
    el.setAttribute("data-ytb-declickbait", String(settings.deClickbaitTitles));
    el.setAttribute("data-ytb-metrics", String(settings.hideMetrics));
    el.setAttribute("data-ytb-clean-extra", String(settings.cleanExploreAndPosts));
  }

  function extractShortsVideoId(pathname) {
    if (!pathname) return null;
    const match = pathname.match(/^\/shorts\/([A-Za-z0-9_-]{6,})/);
    return match ? match[1] : null;
  }

  function isShortsPath(pathname) {
    return typeof pathname === "string" && /^\/shorts(\/|$)/.test(pathname);
  }

  function isPlayablesPath(pathname) {
    return typeof pathname === "string" && /^\/playables(\/|$)/.test(pathname);
  }

  function parseMinutes(hhmm) {
    const parts = hhmm.split(":");
    return Number(parts[0]) * 60 + Number(parts[1]);
  }

  function toValidDate(input) {
    if (input && typeof input.getDay === "function" && !Number.isNaN(input.getTime())) {
      return input;
    }
    return new Date();
  }

  function isWithinSchedule(settings, nowDate) {
    if (!settings || !settings.scheduleEnabled) return false;
    const days = Array.isArray(settings.scheduleDays) ? settings.scheduleDays : [];
    if (days.length === 0) return false;

    const now = toValidDate(nowDate);
    const today = now.getDay();
    const yesterday = (today + 6) % 7;
    const curMin = now.getHours() * 60 + now.getMinutes();

    const startMin = parseMinutes(normalizeTimeString(settings.scheduleStart, "09:00"));
    const endMin = parseMinutes(normalizeTimeString(settings.scheduleEnd, "18:00"));

    if (startMin === endMin) {
      return days.includes(today);
    }
    if (startMin < endMin) {
      return days.includes(today) && curMin >= startMin && curMin < endMin;
    }
    // Overnight wraparound (e.g. 22:00 -> 06:00)
    if (curMin >= startMin) {
      return days.includes(today);
    }
    if (curMin < endMin) {
      return days.includes(yesterday);
    }
    return false;
  }

  function getLocalDateKey(date) {
    const d = toValidDate(date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  root.YTBoostConfig = {
    STORAGE_KEY,
    LOCAL_CACHE_KEY,
    USAGE_STORAGE_KEY,
    SCHEDULE_STATE_KEY,
    YOUTUBE_URL_PATTERNS,
    PRESET_KEYS,
    PRESETS,
    DEFAULT_RULES,
    DEFAULT_SETTINGS,
    VALID_DAILY_LIMITS,
    normalizeSettings,
    normalizeChannelId,
    normalizeKeywordList,
    normalizeChannelList,
    detectPreset,
    applyDocumentAttributes,
    extractShortsVideoId,
    isShortsPath,
    isPlayablesPath,
    isYouTubePageUrl,
    isWithinSchedule,
    getLocalDateKey
  };
})(globalThis);

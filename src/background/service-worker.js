importScripts("../shared/config.js");

const cfg = globalThis.YTBoostConfig;
const ALARM_NAME = "ytb_schedule_tick";

function ensureAlarm() {
  chrome.alarms.get(ALARM_NAME, (existing) => {
    if (chrome.runtime.lastError) return;
    if (!existing) {
      chrome.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
    }
  });
}

function evaluateSchedule() {
  if (!cfg) return;
  chrome.storage.sync.get(cfg.STORAGE_KEY, (syncRes) => {
    if (chrome.runtime.lastError) return;
    const settings = cfg.normalizeSettings(syncRes ? syncRes[cfg.STORAGE_KEY] : undefined);
    if (!settings.scheduleEnabled) {
      chrome.storage.local.remove(cfg.SCHEDULE_STATE_KEY);
      return;
    }

    const inWindow = cfg.isWithinSchedule(settings, new Date());
    chrome.storage.local.get(cfg.SCHEDULE_STATE_KEY, (localRes) => {
      if (chrome.runtime.lastError) return;
      const prevState = (localRes && localRes[cfg.SCHEDULE_STATE_KEY]) || {
        lastInSchedule: null
      };

      if (prevState.lastInSchedule === inWindow) {
        return;
      }

      let patch = null;
      if (inWindow) {
        const targetPreset = cfg.PRESETS[settings.schedulePreset] || cfg.PRESETS.study;
        patch = Object.assign({}, targetPreset);
      } else {
        if (settings.scheduleOffPreset === "off") {
          patch = { enabled: false };
        } else {
          patch = Object.assign({}, cfg.PRESETS[settings.scheduleOffPreset] || cfg.PRESETS.light);
        }
      }

      const nextSettings = cfg.normalizeSettings(Object.assign({}, settings, patch));
      chrome.storage.local.set(
        {
          [cfg.SCHEDULE_STATE_KEY]: {
            lastInSchedule: inWindow,
            updatedAt: Date.now()
          }
        },
        () => {
          chrome.storage.sync.set({ [cfg.STORAGE_KEY]: nextSettings });
        }
      );
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  ensureAlarm();
  evaluateSchedule();
});

chrome.runtime.onStartup.addListener(() => {
  ensureAlarm();
  evaluateSchedule();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm && alarm.name === ALARM_NAME) {
    evaluateSchedule();
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "sync" || !changes[cfg.STORAGE_KEY]) return;
  const oldVal = changes[cfg.STORAGE_KEY].oldValue || {};
  const newVal = changes[cfg.STORAGE_KEY].newValue || {};
  const scheduleKeys = [
    "scheduleEnabled",
    "scheduleStart",
    "scheduleEnd",
    "scheduleDays",
    "schedulePreset",
    "scheduleOffPreset"
  ];
  const scheduleChanged = scheduleKeys.some(
    (k) => JSON.stringify(oldVal[k]) !== JSON.stringify(newVal[k])
  );
  if (scheduleChanged) {
    chrome.storage.local.remove(cfg.SCHEDULE_STATE_KEY, () => {
      evaluateSchedule();
    });
  }
});

chrome.commands.onCommand.addListener((command) => {
  if (command !== "toggle-peek" || !cfg) return;
  chrome.tabs.query(
    { active: true, currentWindow: true, url: cfg.YOUTUBE_URL_PATTERNS },
    (tabs) => {
      if (chrome.runtime.lastError || !tabs || !tabs[0] || !tabs[0].id) return;
      if (!cfg.isYouTubePageUrl(tabs[0].url)) return;
      chrome.tabs.sendMessage(tabs[0].id, { type: "YTB_TOGGLE_PEEK" }, () => {
        void chrome.runtime.lastError;
      });
    }
  );
});

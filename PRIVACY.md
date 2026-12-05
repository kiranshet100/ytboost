# YTBoost Privacy Policy

YTBoost processes all settings, schedules, keyword lists, trusted channel lists, and daily watch counters locally inside your browser.

- **Data Stored**:
  - `chrome.storage.sync`: Extension preferences (preset, toggles, schedule, keyword list, trusted channels).
  - `chrome.storage.local`: Daily YouTube watch-time counter (`YYYY-MM-DD` and elapsed seconds) and local schedule transition state.
  - `youtube.com` `localStorage`: Synchronous mirror of your preferences used solely to prevent visual flicker before first paint.
- **Data Shared or Transmitted**: None. YTBoost makes zero network requests, collects zero analytics or telemetry, and never reads or transmits browsing history outside `youtube.com`.
- **Permissions**:
  - `storage`: Saves and syncs your extension preferences and daily watch budget.
  - `alarms`: Evaluates your configured Focus Schedule once per minute.
  - Host access (`www.youtube.com`, `m.youtube.com` only): Applies Focus Mode shields and reads the active YouTube channel handle on YouTube tabs only; never reads or runs on any other domain.

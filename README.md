# YTBoost — Focus Mode for YouTube

A lightweight, Manifest V3 Chrome extension designed to remove YouTube distractions with zero flicker and minimal permissions.

## Features

- **Thumbnail Control**: Choose **Normal**, **Blur**, or **Blank** thumbnails, optionally suppress hover video previews, peek on hover, or press `Alt+Shift+B` to toggle **Quick Peek** on the current tab.
- **Shorts & Playables Removal**: Hides Shorts and Playables across shelves, search, sidebars, and channel tabs; automatically redirects `/shorts/<id>` links to the standard `/watch?v=<id>` player or blocks them completely, and blocks `/playables`.
- **Multi-Layer Ad Removal**: Strips player ad metadata (`adPlacements`, `playerAds`, `adSlots`) on `/youtubei/v1/player` and `ytInitialPlayerResponse`, auto-skips/mutes/fast-forwards any `.ad-showing` fallback ads, and hides feed/banner/overlay ads.
- **Focus Shields**: Hide Home Feed (replaced with Search/Subscriptions/Watch Later actions), Hide "Up Next" Sidebar (preserves playlists and open engagement panels), Stop Autoplay & End Cards, Hide Comments, Hide Bell & Live Chat, Calm Video Titles, Hide View & Subscriber Counts, and Clean Sidebar & Community Posts.
- **Rules & Safety**: Daily watch limit with break reminder & snooze, weekday/time Focus Schedule, Keyword Blocker, Trusted Channels allowlist, 3-second Willpower Lock, and JSON Export/Import.

## Installation (Unpacked)

1. Open `chrome://extensions` in Chrome and enable **Developer mode**.
2. Click **Load unpacked** and select this folder.
3. Pin **YTBoost** to your toolbar and open `youtube.com`.

## Packaging for Chrome Web Store

Run:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-release.ps1
```

This creates `dist/ytboost-v1.1.0.zip` containing only `manifest.json`, `icons/`, and `src/`.

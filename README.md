# YTBoost — Focus Mode for YouTube

YTBoost is a Chrome extension for people who open YouTube to watch a specific video and want fewer distractions along the way. You can hide the home feed, blur thumbnails, and open Shorts in the regular video player. Search, Subscriptions, and Watch Later stay accessible when you hide the feed.

## Install from source

1. [Download the source ZIP](https://github.com/kiranshet100/ytboost/archive/refs/heads/main.zip) and extract it, or clone this repository.
2. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
3. Select **Load unpacked** and choose the folder containing [manifest.json](manifest.json).
4. Open [YouTube](https://www.youtube.com/) or reload an existing YouTube tab. Click **YTBoost** in the Chrome extensions menu to adjust your settings.

## Choose a focus mode

| Preset | What you see |
| --- | --- |
| **Light** | Keep the home feed, recommendations, and comments. Blur thumbnails and hide Shorts and hover previews. |
| **Study** (default) | Hide the home feed, recommendations, comments, live chat, and view counts. Open Shorts links in the regular player. |
| **Lockdown** | Start with Study, then blank thumbnails, block Shorts links, simplify video titles, and add a three-second delay before disabling focus mode. |

All three presets hide Playables, suppress autoplay and end screens, and enable ad filtering. You can adjust individual controls in the popup.

- **Check a thumbnail** with `Alt+Shift+B` to toggle Quick Peek on the current YouTube tab. Press it again to restore your thumbnail setting.
- **Set a daily watch limit** to get a break reminder when you reach it. You can snooze the reminder for 10 minutes.
- **Schedule focus time** by day and hour. For example, use Study from 9 a.m. to 6 p.m. on weekdays and Light outside those hours.
- **Customize your feed** with blocked keywords and trusted channels. Export or import settings as JSON.

## Permissions and privacy

YTBoost uses Chrome Manifest V3. Its site access is limited to `www.youtube.com` and `m.youtube.com`.

| Permission | Purpose |
| --- | --- |
| `storage` | Save preferences in Chrome sync storage and keep daily watch time and schedule state in local extension storage. |
| `alarms` | Check the focus schedule once a minute. |
| YouTube site access | Apply filters to the page, identify the current channel, and manage playback. |

The extension also caches preferences in YouTube's local storage so it can apply your settings before the page appears. See the [privacy policy](PRIVACY.md) for details.

## Maintenance and contributions

YTBoost is maintained by [Kiran Shet](https://github.com/kiranshet100). YouTube can change its player and page layout without a full page reload. Recent fixes [preserved playback speed across navigation and ads](https://github.com/kiranshet100/ytboost/commit/09ced255ed6dbfcfeb79c0a82a105bcc3f1e3c53) and [restricted extension access to YouTube](https://github.com/kiranshet100/ytboost/commit/d3cbb9c25912ebcaee887ea556ea00a38869a7cd).

If a filter stops working, [open an issue](https://github.com/kiranshet100/ytboost/issues/new) with your Chrome and YTBoost versions, the page type, your preset, and steps to reproduce the problem. Describe what you expected and what happened. Remove account details from screenshots.

For a pull request, start from `main` on a separate branch. Reload the extension in `chrome://extensions` after editing, refresh YouTube, and include the results of relevant checks in your PR.

- Switch between Light and Study on the home page. Check that the feed changes and Search, Subscriptions, and Watch Later stay accessible.
- Open a Shorts link in Study and then in Lockdown. Verify that Study redirects to the regular player and Lockdown blocks the link.
- Set playback speed to 1.5×, then open another video in the same tab. Check that the speed persists and that playlist controls remain visible on playlist pages.
- Open a second YouTube tab and toggle Quick Peek. Check that only the active tab changes.

## Build a release ZIP

Run the [packaging script](scripts/build-release.ps1) in PowerShell from the repository root.

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-release.ps1
```

The script reads the version from the manifest and writes `dist/ytboost-v<version>.zip` with the manifest, icons, and source files.

## License

[MIT License](LICENSE) © 2026 Kiran Shet.

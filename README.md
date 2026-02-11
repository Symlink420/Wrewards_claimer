# Wrewards Auto-Claimer

A Chrome extension that automatically claims rewards on [wrewards.com](https://wrewards.com) Treasury page—chests, daily claimer, and 7-day calendar—so you don’t have to.

![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-4285F4?logo=googlechrome)  
**Requires:** Chrome (or Chromium-based browser) with the Treasury page open.

---

## Features

- **Treasury cases** – Auto-claim Minute, Hourly, Daily, and Weekly chests when ready
- **Daily claimer** – Claims the daily 50,000 game coins banner when available
- **7-day calendar** – Claims each day’s reward (Days 1–7), including the secret Day 7 reward
- **Claim history** – View recent claims with amounts and timestamps
- **Settings** – Choose which reward types to auto-claim, polling frequency, and notifications
- **Sync** – Settings sync across your Chrome profile

---

## Installation

### From source (load unpacked)

1. **Download or clone this repo**
   ```bash
   git clone https://github.com/YOUR_USERNAME/wrewards-auto-claimer.git
   cd wrewards-auto-claimer
   ```

2. **Open Chrome** → go to `chrome://extensions`

3. **Enable Developer mode** (toggle in the top-right)

4. **Load unpacked** → choose the folder that contains `manifest.json` (this repo root)

5. **Open** [https://wrewards.com/treasury](https://wrewards.com/treasury) and keep the tab open (or in the background). The extension will check periodically and claim when rewards are available.

---

## Usage

1. **Turn on auto-claim** – Click the extension icon and flip the main toggle to **Enabled**.
2. **Optional:** Open **Settings** (gear) to:
   - Enable/disable specific reward types (cases, daily claimer, 7-day calendar)
   - Set polling frequency (seconds)
   - Turn browser notifications on/off
3. **Claim history** – View recent claims in the popup. Use **Clear Data** to clear history only or reset all extension data.

The extension only runs on `https://wrewards.com/treasury/*`. For best results, keep a Treasury tab open (it can be in the background).

---

## Permissions

| Permission   | Purpose |
|-------------|---------|
| `storage`   | Save settings and claim history |
| `alarms`    | Run periodic checks (every minute) |
| `tabs`      | Find the Treasury tab to run checks |
| `scripting` | Inject the content script when needed |
| `notifications` | Optional browser notifications on claim |
| `https://wrewards.com/treasury/*` | Only accesses the Treasury page |

---

## Project structure

```
├── manifest.json    # Extension manifest (Manifest V3)
├── background.js    # Service worker: alarms, storage, messaging
├── content.js       # Runs on Treasury page: detect & claim
├── popup.html       # Popup UI
├── popup.js         # Popup logic
├── popup.css        # Popup styles
├── options.html     # Options page
├── options.js       # Options logic
├── icon.svg         # Extension icon (vector)
├── icon.jpg         # Icon for notifications
├── README.md
├── LICENSE
└── .gitignore
```

---

## Development

- **Debug logging:** In `background.js` and `content.js`, set `const DEBUG = true` to see console logs.
- **Reload:** After code changes, go to `chrome://extensions` and click the reload icon on the extension.

---

## Disclaimer

This extension is not affiliated with or endorsed by wrewards.com. Use at your own risk. It only automates actions on the Treasury page that a user could perform manually.

---

## License

MIT License. See [LICENSE](LICENSE) for details.

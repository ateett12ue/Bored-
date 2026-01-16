# Focus Extension (Chrome)

A Chrome extension (Manifest V3) that helps you stay focused by blocking distracting websites and providing a Pomodoro timer.

## Features

- **Website Blocking**: Blocks distracting sites by default (Instagram Reels, YouTube Shorts, Netflix, Prime Video, Hotstar)
- **Custom Block List**: Add your own URL patterns to block
- **Temporary Unblocking**: Unblock sites for specific durations (15m, 30m, 1h, 1.5h, 2h)
- **Extended Unblocking**: For unblocks longer than 2 hours, requires typing an exact "confession" text
- **Pomodoro Timer**: Built-in focus timer with configurable focus/break durations (default: 45 min focus, 5 min break)
- **Privacy-First**: No external servers, no analytics, no tracking - everything runs locally

## Installation

1. **Download or Clone** this repository to your local machine

2. **Open Chrome Extensions Page**
   - Navigate to `chrome://extensions/` in Chrome
   - Or go to Menu → More Tools → Extensions

3. **Enable Developer Mode**
   - Toggle the "Developer mode" switch in the top-right corner

4. **Load the Extension**
   - Click "Load unpacked"
   - Select the folder containing this extension

5. **Add Icons (Optional)**
   - The extension expects icon files: `icon16.png`, `icon48.png`, `icon128.png`
   - If you don't have icons, you can create simple placeholder images or remove the icon references from `manifest.json`
   - For a quick solution, you can use any 16x16, 48x48, and 128x128 pixel PNG images

## Usage

### Popup (Timer)
- Click the extension icon in the Chrome toolbar
- The popup shows only the Pomodoro timer (no blocked sites are displayed)
- Use the buttons to:
  - **Start Focus**: Begin a focus session (default 45 minutes)
  - **Start Break**: Begin a break session (default 5 minutes)
  - **Pause**: Pause the current timer
  - **Reset**: Reset the timer to idle
- Click **Settings** to manage blocked sites

### Settings Page
- Access via the Settings button in the popup, or right-click the extension icon → Options
- **View Blocked Sites**: See all currently blocked sites with their status
- **Toggle Blocking**: Turn blocking on/off for individual sites
- **Unblock Temporarily**: When toggling a site off, choose a duration:
  - Quick options: 15m, 30m, 1h, 1.5h, 2h
  - For longer than 2h: Type the exact confession text (no copy/paste allowed)
- **Add New Site**: Enter a label and URL pattern (e.g., `*://*.twitter.com/*`)
- **Remove Site**: Click Remove to permanently delete a blocked site

### URL Pattern Examples
- Domain only: `twitter.com` (will match all protocols)
- Full pattern: `*://*.youtube.com/shorts/*`
- Specific protocol: `https://*.instagram.com/reels/*`

## Technical Details

- **Manifest Version**: 3
- **Blocking Method**: `chrome.declarativeNetRequest` (DNR) dynamic rules
- **Storage**: 
  - `chrome.storage.sync`: Block list and unblock windows (syncs across devices)
  - `chrome.storage.local`: Pomodoro timer state
- **Alarms**: Uses `chrome.alarms` to automatically re-block sites after unblock duration expires
- **Permissions**: Minimal required permissions (storage, alarms, declarativeNetRequest)

## Security

- No external network calls
- No remote code execution
- No inline scripts (CSP compliant)
- Input validation for URL patterns
- Dangerous protocols (javascript:, data:, etc.) are rejected

## Development

### File Structure
```
├── manifest.json       # Extension manifest
├── background.js       # Service worker (blocking logic, alarms)
├── popup.html          # Popup UI
├── popup.js            # Popup logic
├── settings.html       # Settings page UI
├── settings.js         # Settings page logic
├── styles.css          # Shared styles
└── README.md           # This file
```

### Testing
1. Load the extension in Chrome (see Installation)
2. Test blocking by visiting blocked URLs
3. Test unblocking via Settings
4. Test Pomodoro timer functionality
5. Test adding/removing custom blocked sites

## Notes

- The extension works in normal Chrome mode (not required in incognito)
- Blocking persists across browser restarts
- Unblock windows are restored and alarms rescheduled on extension startup
- When a focus session starts, all currently unblocked sites are immediately re-blocked

## License

This project is provided as-is for personal use.

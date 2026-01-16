# bored+ — Focus Extension (Chrome)

A Chrome extension that helps you stay focused by blocking distracting websites, providing a Pomodoro timer, and tracking your focus metrics with streaks and weekly goals.

## Features

### Core Functionality
- **Website Blocking**: Blocks distracting sites by default (Instagram Reels, YouTube Shorts, Netflix, Prime Video, Hotstar)
- **Custom Block List**: Add your own URL patterns to block
- **Temporary Unblocking**: Unblock sites for specific durations (15m, 30m, 1h, 1.5h, 2h)
- **Extended Unblocking**: For unblocks longer than 2 hours, requires typing an exact "confession" text
- **Pomodoro Timer**: Built-in focus timer with configurable focus/break durations (default: 45 min focus, 5 min break)
- **Focus Tracking**: Automatically tracks focus minutes when Pomodoro is running in focus mode

### Focus Metrics & Gamification
- **Daily Focus Goal**: Track progress toward 120 minutes of daily focus
- **Streak System**: Maintain a streak by achieving 120+ focus minutes each day
  - Streaks only increment after midnight (not during the day)
  - Shows "pending" status when you've reached 120 minutes but the day hasn't ended
- **Weekly Perfect Week**: Achieve perfect weeks by completing 5+ days with 120+ minutes in the same week
- **Visual Calendar**: See your last 14 days of focus activity at a glance
- **Weekly Summary**: View your last 4 weeks with perfect week achievements

### Privacy & Security
- **Privacy-First**: No external servers, no analytics, no tracking - everything runs locally
- **Manifest V3**: Uses modern Chrome extension APIs
- **Secure Blocking**: Uses declarativeNetRequest for efficient, secure blocking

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
- The popup shows:
  - **Pomodoro Timer**: Current countdown and mode (focus/break/idle)
  - **Today's Focus**: Progress toward 120-minute daily goal (e.g., "today: 45 / 120")
  - **Streak Status**: Current streak count or "pending" if you've reached 120 minutes today
- Use the buttons to:
  - **Start Focus**: Begin a focus session (default 45 minutes) - automatically tracks focus minutes
  - **Start Break**: Begin a break session (default 5 minutes)
  - **Pause**: Pause the current timer (stops focus tracking)
  - **Reset**: Reset the timer to idle
- Click **Settings** to manage blocked sites and view detailed stats

### Settings Page
- Access via the Settings button in the popup, or right-click the extension icon → Options

#### Focus Calendar
- **14-Day Calendar**: Visual grid showing your last 14 days of focus
  - Empty: 0 minutes
  - Light: Less than 120 minutes
  - Solid: 120+ minutes (goal achieved)

#### Weekly Summary
- **Last 4 Weeks**: View your weekly progress
  - Format: "Week XX — X/5 ✔" (checkmark indicates perfect week)
  - Perfect week requires 5+ days with 120+ minutes each

#### Blocked Sites Management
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
  - `chrome.storage.local`: 
    - Pomodoro timer state
    - Focus log (daily focus minutes by date)
    - Streak metadata (current streak, last evaluated date)
    - Weekly stats (perfect week achievements by week)
- **Alarms**: 
  - Uses `chrome.alarms` to automatically re-block sites after unblock duration expires
  - Midnight alarm for streak and weekly evaluation
- **Focus Tracking**: 
  - Tracks focus minutes only when `pomodoro.running === true` and `pomodoro.mode === "focus"`
  - Increments every minute automatically
  - Evaluates streaks and weekly stats at midnight (local time)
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
├── background.js       # Service worker (blocking logic, alarms, focus tracking, midnight evaluation)
├── popup.html          # Popup UI
├── popup.js            # Popup logic (timer, focus stats display)
├── settings.html       # Settings page UI
├── settings.js         # Settings page logic (calendar, weekly summary, block management)
├── styles.css          # Shared styles
├── bubble.js           # Content script (timer bubble on pages)
├── bubble.css          # Bubble styles
├── tab-guard.js        # Tab switching detection
├── spa-guard.js        # SPA navigation detection
├── sounds.js           # Sound functionality (deprecated - moved to popup)
├── sounds/             # Audio files
│   ├── startingsound.mp3
│   └── last15sec.mp3
└── README.md           # This file
```

### Testing
1. Load the extension in Chrome (see Installation)
2. Test blocking by visiting blocked URLs
3. Test unblocking via Settings
4. Test Pomodoro timer functionality
5. Test adding/removing custom blocked sites

## Focus Metrics Rules

### Daily Focus Goal
- **Target**: 120 minutes of focus per day
- **Tracking**: Only counts minutes when Pomodoro is running in focus mode
- **Increment**: Automatically increments every minute during active focus sessions

### Streak System
- **Requirement**: 120+ focus minutes in a day to count toward streak
- **Evaluation**: Streaks are evaluated at midnight (local time)
- **Pending State**: If you reach 120 minutes during the day, streak shows "pending" until midnight
- **Increment**: Streak only increments after midnight, never during the day
- **Reset**: Streak resets to 0 if a day doesn't meet the 120-minute threshold

### Weekly Perfect Week
- **Requirement**: 5+ days with 120+ minutes each in the same ISO week (Monday-Sunday)
- **Evaluation**: Calculated at midnight along with streak evaluation
- **Status**: Binary - either achieved (✔) or not
- **No Partial Credit**: Must complete 5 full days in the same week

### Data Integrity
- **Midnight Evaluation**: Automatic evaluation at local midnight using chrome.alarms
- **Startup Check**: On extension startup, checks if evaluation is needed and catches up
- **Time Manipulation Protection**: Basic safeguards against system time changes
- **Focus Minutes Cap**: Maximum 1440 minutes per day (safety limit)

## Notes

- The extension works in normal Chrome mode (not required in incognito)
- Blocking persists across browser restarts
- Unblock windows are restored and alarms rescheduled on extension startup
- When a focus session starts, all currently unblocked sites are immediately re-blocked
- Focus tracking only occurs when Pomodoro is actively running in focus mode
- Streak and weekly stats are evaluated at midnight - changes during the day won't affect them until evaluation
- All data is stored locally - no cloud sync for focus metrics (only block list syncs)

## License

This project is provided as-is for personal use.

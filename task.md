# Tasks (Build Plan) — Focus Extension (Chrome MV3)

## Goal
Build a Chrome extension that:
- Blocks distracting URLs using DNR dynamic rules.
- Allows temporary unblocking via Settings with a max 2h quick-unblock.
- Requires exact typed confession text for >2h unblocks.
- Provides a Pomodoro timer in the popup without listing blocked sites.

---

## Step 0 — Project Skeleton
Create files:
- manifest.json
- background.js (service worker)
- popup.html
- popup.js
- settings.html
- settings.js
- styles.css
- README.md

No inline scripts in HTML.

---

## Step 1 — Manifest V3
Implement manifest.json with least privileges:
- action -> default_popup: popup.html
- permissions (minimum):
  - storage
  - alarms
  - declarativeNetRequest
  - declarativeNetRequestWithHostAccess (if needed for dynamic rules)
- host_permissions:
  - Start with a small set for defaults:
    *://*.instagram.com/*
    *://*.youtube.com/*
    *://*.netflix.com/*
    *://*.primevideo.com/*
    *://*.hotstar.com/*
  - Plus support user-added domains by adding them to host_permissions only if required by DNR in MV3 (prefer patterns inside DNR rules; keep host_permissions minimal and stable if possible).
- options_page or settings page:
  - Use chrome.runtime.openOptionsPage() OR a dedicated settings.html opened via chrome.tabs.create({ url: chrome.runtime.getURL("settings.html") }).

Acceptance:
- Extension loads without warnings in chrome://extensions
- No extra permissions beyond what’s needed

---

## Step 2 — Default Block Rules (DNR Dynamic Rules)
In background.js:
- Define default blocked patterns:
  - *://*.instagram.com/reels/*
  - *://*.youtube.com/shorts/*
  - *://*.netflix.com/*
  - *://*.primevideo.com/*
  - *://*.hotstar.com/*
- Create deterministic rule IDs (e.g., 1000+ for defaults, 2000+ for user-added).
- On install/update:
  - Load saved block list from storage.sync (or use defaults if empty).
  - Compute desired rules and apply via chrome.declarativeNetRequest.updateDynamicRules.

Acceptance:
- Visiting those URLs shows blocked (Chrome “blocked by extension” page)

---

## Step 3 — Data Model in storage
In chrome.storage.sync store:
- blockedItems: array of objects, each:
  - id (string stable)
  - label (string for settings only)
  - pattern (string DNR urlFilter or a safe match pattern)
  - enabled (boolean; true means blocked)
- unblockWindows: map keyed by item id:
  - allowedUntil (epoch ms)

In chrome.storage.local store:
- pomodoro:
  - mode: "focus" | "break" | "idle"
  - endsAt: epoch ms or null
  - focusMinutes: number (default 45)
  - breakMinutes: number (default 5)
  - running: boolean

Acceptance:
- Data persists after browser restart

---

## Step 4 — Temporary Unblocking + Alarms
Implement in background.js:
- Function unblockItem(id, durationMinutes):
  - Remove/disable the block DNR rule for that item
  - Set unblockWindows[id].allowedUntil = now + durationMinutes
  - Create chrome.alarms.create("reblock:"+id, { when: allowedUntil })
- On alarm:
  - Re-enable the block rule for that id
  - Clear unblockWindows entry for id
- On service worker startup:
  - Read unblockWindows
  - Re-schedule missing alarms
  - If allowedUntil already passed, re-block immediately

Acceptance:
- Unblock for 15m works and auto-reblocks
- Works across Chrome restart

---

## Step 5 — Settings Page UI
settings.html:
- List blocked items with:
  - Label
  - Toggle switch (Blocked ON/OFF)
- Add new pattern:
  - input for domain or pattern
  - Add button
- For each toggle turning OFF (request unblock):
  - Show modal:
    - Duration options up to 2h
    - “More than 2h” option reveals confession gate
  - If duration <= 120 minutes:
    - Call background to unblockItem(id, duration)
  - If duration > 120 minutes:
    - Require typing exact confession text (no paste)
    - Only then enable confirm

Implementation details:
- Use chrome.runtime.sendMessage from settings.js to background.js for unblock/reblock/add/remove operations
- Rendering: use textContent only (no innerHTML)

Acceptance:
- Block list visible ONLY on settings page
- Toggle OFF triggers modal (doesn’t instantly unblock)
- Confession gate works exactly; paste disabled; exact match required

---

## Step 6 — Popup UI (Pomodoro only)
popup.html:
- Countdown display (mm:ss)
- Buttons: Start Focus, Start Break, Pause, Reset
- Settings button (opens settings page)
- Do NOT display blocked sites or list

popup.js:
- Uses storage.local pomodoro state
- Calculates remaining time from endsAt
- Updates UI every 1s (setInterval in popup)
- Sends messages to background to start/stop pomodoro (so state persists even when popup closes)

Background behavior for pomodoro:
- When focus starts:
  - Ensure all blocks are active (re-apply blocking for all enabled items not currently in an unblock

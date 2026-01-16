# Focus Extension (Chrome) — Context

We are building a Chrome Extension (Manifest V3) that helps the user stay focused by blocking distracting websites and providing a Pomodoro timer.

Core idea:
- Distractions are blocked by default (Instagram Reels, YouTube Shorts, Netflix, Prime Video, Hotstar, and user-added sites).
- The extension must NOT surface blocked site names on the main popup because seeing them can trigger cravings to unblock.
- All management of blocked sites and unblocking is inside a Settings page behind a settings button.

Unblocking is intentionally friction-based:
- The user can temporarily unblock a specific site via a toggle in Settings.
- When toggled to unblock, a modal appears to select a duration (15m / 30m / 1h / 1.5h / 2h). Max without typing is 2 hours.
- If the user wants to unblock for longer than 2 hours, they must type an exact “confession” sentence word-for-word (no paste allowed). Only then can the longer unblock be granted.

The extension also includes a Pomodoro feature:
- Popup shows only the timer controls and countdown (focus/break).
- Default preset: 45 min focus, 5 min break (configurable later).
- During focus sessions, blocking must be active.
- During breaks, blocking can remain active (keep it simple for MVP) unless explicitly configured later.

Technical approach:
- Use chrome.declarativeNetRequest (DNR) dynamic rules to block URLs reliably.
- Use chrome.storage (sync preferred for settings, local for timers) and chrome.alarms to re-enable blocking when an unblock window expires.
- No backend, no external servers, no analytics, no trackers.
- Works only in normal Chrome mode (no incognito requirement).

Security baseline:
- Least privilege permissions.
- No remote code. No eval. No inline scripts.
- Strict input validation for user-added URL patterns.
- Make it resilient to common extension abuse patterns and avoid dangerous permissions.

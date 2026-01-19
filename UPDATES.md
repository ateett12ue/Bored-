# bored+ — Updates Summary

## Round 1: Bug Fixes & Core Improvements

### 1. Bubble: Hide When Timer Not Running
- **Issue:** Bubble stayed visible when the timer was stopped.
- **Change:** `updateBubble()` in `bubble.js` now calls `removeBubble()` when `!pomodoro || !pomodoro.running || !pomodoro.endsAt`.

### 2. Bubble: Movable & Persisted Position
- **Issue:** Bubble position was fixed.
- **Change:** 
  - `setupBubbleDrag()`: mousedown/touchstart, mousemove, mouseup/touchend to drag the bubble.
  - Position saved to `chrome.storage.local` as `bubblePosition: { left, top }` on drop.
  - On create, position is restored from storage; default `bottom: 20px; right: 20px` if none saved.
  - Click opens settings only when the bubble was not dragged (`_dragged` flag).

### 3. End Sound: Stop 15s Clip and Use Short Alarm
- **Issue:** `last15sec.mp3` (15s) kept playing after the timer ended.
- **Change:** 
  - 15s warning: store `bubble.warningAudio` and call `pause()` / `currentTime = 0` when `remaining <= 0`.
  - Play a short end chime (`startingsound.mp3`, later `pomodore.mp3`) once per expiry.
  - Send `onTimerEnded` to background so focus→break or break→focus can run.

### 4. Total Minutes: Only Count Full Minutes
- **Issue:** Starting and stopping immediately still added 1 minute.
- **Change:** Removed the immediate `incrementFocusMinutes()` in `startPomodoro()`. Focus is incremented only by the 60s interval in `startFocusTracking()`.

### 5. Calendar: Use Local Date
- **Issue:** `focusLog` keys used UTC (`toISOString().split('T')[0]`), so calendar and “today” could be wrong by timezone.
- **Change:** 
  - `getLocalDateStr(d)` in `background.js` and `settings.js`: `YYYY-MM-DD` from local date.
  - `incrementFocusMinutes`, `getFocusStats`, `evaluateMidnight`, `checkMidnightEvaluation`, calendar, and weekly summary now use local date strings.

### 6. Block List: Remove Sites
- **Issue:** Remove did not work reliably.
- **Change:** In `settings.js`, the Remove button’s handler is `async` and `await removeBlockedItem(item.id)`. `removeBlockedItem` in `background.js` was already correct.

### 7. Bubble: Show When Timer Starts (Not Only on New Tab)
- **Issue:** Bubble seemed to appear only when moving to a new site.
- **Change:** Bubble logic was already driven by `pomodoro.running` and `storage.onChanged`. Improvements elsewhere (e.g. correct remove when not running, alarm at `endsAt`) make behavior consistent. The bubble shows whenever a tab’s content script runs and `pomodoro.running` is true.

### 8. Streak: “Pending” After 120 Min
- **Issue:** Reaching 120 min today showed “streak: pending” and felt wrong.
- **Change:** `getFocusStats` no longer returns `isPending`. Popup always shows `streak: X days`; “today ✓” style was left for later.

### 9. Pomodoro: No Manual Break; Auto Focus↔Break
- **Issue:** Break was a separate button; flow was not automatic.
- **Change:** 
  - Removed the Break button from the popup.
  - `handlePomodoroEnd()` in `background.js`: on focus end → auto-start break; on break end → auto-start focus (or idle if not continuous).
  - `pomodoroEnd` alarm at `endsAt` so the transition runs even when no content script is active. Bubble also sends `onTimerEnded` when `remaining <= 0`.

### 10. Editable Timer Lengths
- **Issue:** Focus and break durations were fixed.
- **Change:** 
  - Popup: inputs for focus, short break, long break (and related settings in Round 2).
  - `updatePomodoroSettings` in `background.js` to persist `focusMinutes`, `breakShortMinutes`, `breakLongMinutes`, etc. `resetPomodoro` and `getPomodoroState` keep these instead of hardcoding 45/5.

---

## Round 2: Pomodoro, Audio, Reports & UI

### Pomodoro Behavior

| Feature | Description |
|--------|-------------|
| **Pause / Resume** | Pause stores `pausedAt` and closes the current focus session. Resume computes new `endsAt` from remaining time, reapplies `pomodoroEnd` and `pomodoroPreEnd` alarms, pushes a new focus session, and restarts focus tracking. |
| **Durations** | Popup: Focus, Short break, Long break (minutes). Stored in `pomodoro` and used in `startPomodoro` / `handlePomodoroEnd`. |
| **Pre-end notification** | `pomodoroPreEnd` alarm at `endsAt - (preEndMinutes * 60 * 1000)`. On fire, `chrome.notifications` shows “X minute(s) left”. Cleared on pause, reset, and when a phase ends. |
| **Short vs long break** | `focusSessionsInRound` incremented when a focus ends. Every 4th focus → long break; otherwise short. `breakWasLong` stored; after a long break, `focusSessionsInRound` is reset to 0. |
| **Skip break** | “Skip break” in popup when `mode === 'break'` and running. `handleSkipBreak()` clears alarms and calls `startPomodoro('focus', focusMin)`. |
| **Continuous mode** | `pomodoro.continuousMode`. If `true`, break end → next focus. If `false`, break end → `mode: 'idle'`, `running: false`, alarms cleared. |

### Focus Sessions (for Reports & Gantt)

- **Storage:** `focusSessions: [{ startTs, endTs, minutes, dateStr }]`, capped at 500.
- **Start:** In `startPomodoro()` when `mode === 'focus'`, push `{ startTs: now, endTs: null }`. Also push a new session on `resumePomodoro()` when resuming focus.
- **End:** `closeLastFocusSession()` sets `endTs`, `minutes`, `dateStr` on the last open session. Called from:
  - `pausePomodoro()` when `mode === 'focus'`
  - `resetPomodoro()` when `mode === 'focus'` and running
  - `handlePomodoroEnd()` when transitioning from focus to break

### Audio

| Item | Behavior |
|------|----------|
| **Timer-finished alarm** | In `bubble.js`, when `remaining <= 0`: `stopAllBubbleAudio()`, then play `sounds/pomodore.mp3` once (if `soundEnabled`). `navigator.vibrate([200,100,200])` when available. |
| **15s warning** | Play `last15sec.mp3` when `0 < remaining <= 15s` and `soundEnabled`. Kept in `bubble.warningAudio` and stopped in `stopAllBubbleAudio()` when the timer ends. |
| **White noise** | Options: `none`, `white`, `pink`, `brown`. Web Audio: `createNoiseBuffer()` and `BufferSource` with `loop: true`. `ensureWhiteNoise(shouldPlay, soundEnabled, whiteNoise)` in `bubble.js`. Only when `mode === 'focus'` and running. If context is `suspended`, resume; if `closed`, tear down and recreate. |
| **Stop all when timer ends** | `stopAllBubbleAudio()`: pauses `warningAudio`, stops and disconnects white noise source, closes `whiteNoiseCtx`. Called when `remaining <= 0` and from `removeBubble()`. |
| **Sound on/off** | `pomodoro.soundEnabled`. Bubble: 15s, end alarm, white noise all check it. Popup: start chime only when `soundEnabled !== false`. |

### Reports (Settings)

- **Total focus time:** Sum of `minutes` from `focusSessions` (with `focusLog` for legacy/days without sessions).
- **Gantt:** List of last ~40 sessions: `dateStr`, start time, `minutes`, and a bar (width ∝ minutes).
- **By day of week:** `byDayOfWeek[0..6]` from `focusSessions`, rendered as rows with label, bar, and minutes.
- **By hour:** `byHour[0..23]`, same style in a grid.
- **Trend:** `trendByDate` for last 30 days (from sessions; gaps filled from `focusLog`), bar height ∝ minutes.

- **New message:** `getReportData` returns `{ focusSessions, totalMinutes, byDayOfWeek, byHour, trendByDate }`.

### Popup UI

- **Timer inputs:** Focus, Short, Long (numbers). Pre-end “min left” (0–10). Continuous (checkbox). Sound (checkbox). White noise (select: none, white, pink, brown).
- **Buttons:** **focus**, **pause** / **resume** (one button; label and `resumePomodoro` vs `pausePomodoro` by `pausedAt`), **skip break** (only when `mode === 'break'` and running), **reset**.
- **Save:** `saveTimerSettings()` on change of the above controls → `updatePomodoroSettings` with `focusMinutes`, `breakShortMinutes`, `breakLongMinutes`, `preEndMinutes`, `continuousMode`, `soundEnabled`, `whiteNoise`.
- **Load:** `loadPomodoroState()` fills inputs and disables Focus/Short/Long when `running` (or in a paused session).

### Settings UI

- **Report block:** `reportTotal`, `reportGantt`, `reportDistribution`, `reportTrend`. `loadReportSection()` calls `getReportData` and renders total, Gantt list, day-of-week and hour bars, and trend bars.
- **Calendar / weekly:** Use `getLocalDateStr()` for `focusLog` keys and labels.
- **Block list:** Remove handler uses `await removeBlockedItem(item.id)`.

### Background

- **New / updated functions:** `closeLastFocusSession`, `resumePomodoro`, `handleSkipBreak`, `handlePomodoroEnd` (short/long, continuous, `closeLastFocusSession`), `getReportData`.
- **Alarms:** `pomodoroEnd` (at `endsAt`), `pomodoroPreEnd` (at `endsAt - preEndMinutes`). Both cleared on pause, reset, and when a phase ends; re-created on start and resume.
- **`startPomodoro(mode, durationMinutes, opts)`:** `opts` can include `breakWasLong`, `focusSessionsInRound`. Pushes focus session when `mode === 'focus'`. Creates `pomodoroPreEnd` when `preEndMinutes > 0`. Keeps `focusMinutes`, `breakShortMinutes`, `breakLongMinutes`, `preEndMinutes`, `continuousMode`, `soundEnabled`, `whiteNoise`.
- **`updatePomodoroSettings`:** Handles `focusMinutes`, `breakShortMinutes`, `breakLongMinutes`, `preEndMinutes`, `continuousMode`, `soundEnabled`, `whiteNoise`.
- **`getPomodoroState`:** Returns `pausedAt`, `breakShortMinutes`, `breakLongMinutes`, `preEndMinutes`, `continuousMode`, `soundEnabled`, `whiteNoise`.
- **Message actions:** `resumePomodoro`, `skipBreak`, `getReportData`.

### Bubble

- **`stopAllBubbleAudio()`:** Stops `warningAudio`, white noise source, and closes `whiteNoiseCtx`. Used when timer ends and in `removeBubble()`.
- **`createNoiseBuffer(ctx, type)`:** `white` = random; `pink` / `brown` = one-pole smoothing.
- **`ensureWhiteNoise(shouldPlay, soundEnabled, whiteNoise)`:** Starts looped noise when focus and sound on; stops when not. Resumes suspended context; if closed, clears and recreates.
- **`updateBubble()` when `remaining <= 0`:** `stopAllBubbleAudio()`, play end sound (if `soundEnabled`), vibrate, `onTimerEnded`. 15s and white noise only when `remaining > 0` and `soundEnabled` / `whiteNoise` allow.
- **End sound:** Uses `sounds/pomodore.mp3` (replace with `startingsound.mp3` or another short file if `pomodore.mp3` is missing).

### Styles

- **Popup:** `.input-num`, `.timer-settings`, `.timer-inputs`, `.timer-options`, `.opt`, `.timer-options select`.
- **Reports:** `.report-total`, `.report-gantt`, `.gantt-list`, `.gantt-item`, `.gantt-bar`, `.gantt-label`, `.dist-bars`, `.dist-row`, `.dist-bar`, `.dist-bars.by-hour`, `.trend-chart`, `.trend-bar`, `.trend-labels`.

---

## Files Touched

| File | Main changes |
|------|--------------|
| `background.js` | `getLocalDateStr`, `closeLastFocusSession`, `FOCUS_SESSIONS_MAX`, `startPomodoro` (opts, focus session, `pomodoroPreEnd`), `pausePomodoro` (pausedAt, `closeLastFocusSession`, clear `pomodoroPreEnd`), `resumePomodoro`, `resetPomodoro` (preserve settings, `closeLastFocusSession` when focus), `handlePomodoroEnd` (short/long, continuous, `closeLastFocusSession`), `handleSkipBreak`, alarm handler for `pomodoroPreEnd`, `updatePomodoroSettings`, `getPomodoroState`, `getReportData`, message handler for `resumePomodoro`, `skipBreak`, `getReportData`. |
| `bubble.js` | `stopAllBubbleAudio`, `createNoiseBuffer`, `ensureWhiteNoise`, drag logic and `bubblePosition`, `remaining <= 0` (stop all, end sound, vibrate, `onTimerEnded`), 15s only when `remaining > 0` and `soundEnabled`, white noise for focus only, `removeBubble` calls `stopAllBubbleAudio`. |
| `popup.html` | Timer inputs (focus, short, long, pre-end, continuous, sound, white noise), one **pause/resume** button, **skip break** button, **focus** and **reset**. |
| `popup.js` | `saveTimerSettings`, `loadPomodoroState` (fill inputs, disable when running), `togglePauseResume`, `skipBreak`, `updateUI` (pause/resume, skip break), start chime only when `soundEnabled`, `updateFocusStats` without `isPending`. |
| `settings.html` | Report section: `reportTotal`, `reportGantt`, `reportDistribution`, `reportTrend`. |
| `settings.js` | `getLocalDateStr`, `loadReportSection`, `loadFocusCalendar` and weekly summary with local dates, `loadReportSection` (total, Gantt, distribution, trend), Remove handler `await removeBlockedItem`. |
| `styles.css` | Popup: `.input-num`, `.timer-settings`, `.timer-inputs`, `.timer-options`, `.opt`, `select`. Report: `.report-total`, `.gantt-*`, `.dist-*`, `.trend-*`. |

---

## Data & Storage

- **`pomodoro`** (local): `mode`, `endsAt`, `running`, `pausedAt`, `focusMinutes`, `breakShortMinutes`, `breakLongMinutes`, `breakWasLong`, `focusSessionsInRound`, `preEndMinutes`, `continuousMode`, `soundEnabled`, `whiteNoise`.
- **`bubblePosition`** (local): `{ left, top }` for the bubble.
- **`focusSessions`** (local): `[{ startTs, endTs, minutes, dateStr }]`, last 500.
- **`focusLog`** (local): `{ [dateStr]: minutes }`, local date, still used for streaks, calendar, and trend fill-in.

---

## Optional / Notes

- **`sounds/pomodore.mp3`:** Used for the finished alarm. If missing, use `startingsound.mp3` or add a short alarm file.
- **Vibration:** Only where `navigator.vibrate` exists (e.g. Android, some browsers).
- **White noise:** Looped; if the tab was in the background and the AudioContext was closed, it is recreated on the next `updateBubble` when the timer is still running in focus.

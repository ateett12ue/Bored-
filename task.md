# bored — Task List

## Task 1: Neumorphic Styling
- Refactor styles.css:
  - add CSS variables
  - apply soft neumorphism to popup
  - apply pressed state to buttons
  - update bubble styling
- Remove bright colors and backgrounds
- Ensure popup feels like a tool panel

Files:
- styles.css
- bubble.css

---

## Task 2: Popup Cleanup
- Reorder popup layout:
  - title
  - timer
  - mode
  - today progress
  - streak
  - controls
- Hide break button during focus
- Ensure popup is only loaded via action.default_popup

Files:
- popup.html
- popup.js
- manifest.json

---

## Task 3: SPA Guard 강화
- Lock Instagram feed, reels, explore during focus
- Lock YouTube Shorts during focus
- Detect SPA URL change
- Force reload on blocked routes

Files:
- spa-guard.js
- manifest.json

---

## Task 4: Floating Bubble Finalization
- Reduce bubble size
- Make bubble peripheral
- Apply neumorphic styling
- Color text by focus/break
- Ensure bubble is only injected UI

Files:
- bubble.js
- bubble.css
- manifest.json

---

## Task 5: Sound System
- Add subtle sound cues:
  - focus start
  - 10s warning (focus)
  - break start
  - 10s warning (break)
- Ensure sounds are web-accessible
- Prevent repeat firing

Files:
- sounds.js
- bubble.js
- manifest.json

---

## Task 6: Streak Locking (Midnight)
- Implement midnight evaluation engine
- Prevent streak increment during day
- Add “pending” state logic
- Persist streakMeta correctly

Files:
- background.js
- popup.js

---

## Task 7: Weekly Perfect Week
- Compute ISO week
- Track days ≥120 min
- Mark perfectWeek if daysCompleted ≥5

Files:
- background.js

---

## Task 8: Visual Calendar (Settings)
- Add 14-day calendar grid
- Intensity based on minutes
- No colors beyond neutral
- Add weekly summary (last 4 weeks)

Files:
- settings.html
- settings.js
- styles.css

---

## Done Criteria
- Neumorphic UI implemented
- Bubble visible + subtle
- Focus blocks instant
- Sounds trigger correctly
- Streak locked until midnight
- Weekly perfect week works
- Calendar renders accurately

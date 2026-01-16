# bored — Canonical Config

## Visual Design
- Design style: soft neumorphism (dark)
- No gradients
- No blur / backdrop-filter
- No animations beyond hover/press
- Shadows:
  - One dark (bottom-right)
  - One light (top-left)
- Apply neumorphism only to:
  - popup container
  - buttons
  - floating bubble

## Popup Rules
- Popup is shown ONLY via chrome.action.default_popup
- Popup hierarchy:
  1. timer
  2. mode
  3. today progress
  4. streak info
  5. controls
- During focus:
  - hide break button
- Popup must never inject into web pages

## Floating Bubble Rules
- Bubble is injected via content script
- Always visible during running pomodoro
- Peripheral (bottom-right)
- Size ≤44px
- Color by state:
  - focus → red text
  - break → green text
- No glow, no pulse

## Focus Blocking Rules
- During focus:
  - Instagram feed, reels, explore are blocked
  - YouTube Shorts are blocked
- SPA navigation must be handled:
  - Detect URL change
  - Force reload if blocked route detected

## Audio Rules
- Use short, subtle sounds only
- Events:
  - focus start
  - 10s before focus end
  - break start
  - 10s before break end
- No looping
- Volume low

## Metrics Rules
- Focus minutes counted only when:
  - pomodoro.running === true
  - pomodoro.mode === "focus"
- Streak:
  - requires ≥120 min/day
  - evaluated only after midnight
  - show "pending" before midnight
- Weekly perfect week:
  - ISO week (Mon–Sun)
  - requires 5 days ≥120 min

## Storage
chrome.storage.local:
- focusLog: { YYYY-MM-DD: minutes }
- streakMeta:
  - currentStreak
  - lastEvaluatedDate
- weeklyStats:
  - YYYY-WW:
    - daysCompleted
    - perfectWeek

## UI Tone
- Neutral
- Factual
- No motivation language
- No encouragement text

## Prohibited
- No analytics
- No remote calls
- No inline scripts
- No gamification

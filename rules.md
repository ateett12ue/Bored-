# Non-Negotiable Rules (Cursor must follow)

## UX / Product Rules
1. Popup UI must NEVER list blocked sites, blocked domains, or “temptation” items.
   - Popup can show: pomodoro countdown, focus/break state, start/pause/reset, and a settings button only.
2. Block list UI exists ONLY inside Settings page.
3. Unblocking happens ONLY via Settings page toggles (not via popup).
4. Unblock duration selector:
   - Allow: 15m, 30m, 1h, 1.5h, 2h
   - Max without typing: 2h
5. If user wants >2h unblock, they MUST type the exact text below, character-for-character:
   Hey my name is Ateet and I am a coward who goes back on his words. I am not some high performing indiviual but a losser who can't even stay away from these distractions/
   - No copy/paste allowed into the textbox
   - Must match exactly (including punctuation and slash)
6. User can add new URL patterns/domains to block in Settings.
7. MVP: Pomodoro does NOT auto-unblock anything during breaks. Blocking stays ON unless the user explicitly unblocks via Settings.

## Technical Rules
1. Manifest V3 only.
2. Blocking MUST use chrome.declarativeNetRequest dynamic rules (not webRequest).
3. Use chrome.alarms for unblock expiry (must survive browser restart).
4. Persist:
   - Block list and per-site unblock windows in chrome.storage.sync (preferred).
   - Pomodoro timer state in chrome.storage.local (fine).
5. No external network calls. No remote config. No CDNs.
6. No inline scripts in HTML. Use separate JS files and add CSP via MV3 defaults (and don’t weaken it).
7. Validate all user input (blocked URL patterns) to prevent malformed patterns breaking rules.
8. Least-privilege permissions. Only request what is required.

## Security / “Hard to hack” Guidelines (within realistic limits)
1. Don’t store secrets (none needed). Don’t accept remote commands.
2. Never use eval / new Function / dynamic script injection.
3. Do not request dangerous permissions like: <all_urls> unless truly necessary. Prefer narrow host permissions and DNR rules for known domains + user-added ones.
4. Ensure Settings page cannot be exploited via HTML injection:
   - Always render user input as textContent, never innerHTML.
5. Use a strict allowlist for URL pattern formats we accept:
   - Domain-only (e.g., hotstar.com)
   - Full match patterns with wildcards in a safe subset (e.g., *://*.youtube.com/shorts/*)
   - Reject javascript:, data:, file:, chrome://, edge://, about:, blob:
6. Protect against “easy bypass”:
   - When focus mode is active, blocked rules must be applied immediately.
   - Unblock windows must end reliably and restore blocks.
7. Clearly handle race conditions:
   - Multiple unblocks in parallel
   - Repeated toggles quickly
   - Extension reload

## Code Quality Rules
1. Keep files small and readable. Use modules/patterns but no heavy framework required.
2. Add comments only where needed (logic, edge cases).
3. Prefer deterministic IDs for DNR rules.
4. Provide a README with install + usage steps.

// Background service worker for Focus Extension

// Import additional modules
importScripts('tab-guard.js');

// Default blocked patterns
const DEFAULT_BLOCKED_ITEMS = [
  {
    id: 'instagram-reels',
    label: 'Instagram Reels',
    enabled: true,
    patterns: [
      '*://*.instagram.com/',
      '*://instagram.com/',
      '*://www.instagram.com/',
      '*://*.instagram.com/reels/*',
      '*://*.instagram.com/reel/*',
      '*://*.instagram.com/p/*',
      '*://*.instagram.com/explore/*',
      '*://instagram.com/reels/*',
      '*://instagram.com/reel/*',
      '*://instagram.com/p/*',
      '*://instagram.com/explore/*'
    ]
  },
  {
    id: 'youtube-shorts',
    label: 'YouTube Shorts',
    enabled: true,
    patterns: [
      '*://*.youtube.com/shorts/*',
      '*://youtube.com/shorts/*',
      '*://www.youtube.com/shorts/*',
      '*://m.youtube.com/shorts/*',
      'www.youtube.com/shorts/*'
    ]
  },
  {
    id: 'netflix',
    label: 'Netflix',
    enabled: true,
    patterns: [
      '*://*.netflix.com/*',
      '*://netflix.com/*'
    ]
  },
  {
    id: 'primevideo',
    label: 'Prime Video',
    enabled: true,
    patterns: [
      '*://*.primevideo.com/*',
      '*://primevideo.com/*'
    ]
  },
  {
    id: 'hotstar',
    label: 'Hotstar',
    enabled: true,
    patterns: [
      '*://*.hotstar.com/*',
      '*://hotstar.com/*'
    ]
  }
];

// Rule ID ranges: 1000+ for defaults, 2000+ for user-added
const DEFAULT_RULE_ID_START = 1000;
const USER_RULE_ID_START = 2000;

// Initialize extension on install
chrome.runtime.onInstalled.addListener(async () => {
  await initializeExtension();
});

// Initialize on startup (service worker may restart)
chrome.runtime.onStartup.addListener(async () => {
  await initializeExtension();
});

// Migrate old format (pattern) to new format (patterns)
function migrateBlockedItems(blockedItems) {
  if (!blockedItems || blockedItems.length === 0) return blockedItems;
  
  let needsMigration = false;
  const migrated = blockedItems.map(item => {
    // If item has old 'pattern' format, convert to 'patterns' array
    if (item.pattern && !item.patterns) {
      needsMigration = true;
      return {
        ...item,
        patterns: [item.pattern]
      };
    }
    // If item has neither, it's invalid - skip it
    if (!item.patterns && !item.pattern) {
      return null;
    }
    return item;
  }).filter(item => item !== null);
  
  return { items: migrated, needsMigration };
}

// Initialize extension data and rules
async function initializeExtension() {
  const result = await chrome.storage.sync.get(['blockedItems', 'unblockWindows']);
  
  let blockedItems = result.blockedItems;
  if (!blockedItems || blockedItems.length === 0) {
    // First install: use defaults
    blockedItems = DEFAULT_BLOCKED_ITEMS;
    await chrome.storage.sync.set({ blockedItems });
  } else {
    // Migrate old format to new format if needed
    const migration = migrateBlockedItems(blockedItems);
    if (migration.needsMigration) {
      blockedItems = migration.items;
      await chrome.storage.sync.set({ blockedItems });
      console.log('[Focus Extension] Migrated blocked items to new format');
    }
  }
  
  // Restore unblock windows and reschedule alarms
  const unblockWindows = result.unblockWindows || {};
  await restoreUnblockWindows(unblockWindows);
  
  // Apply DNR rules
  await applyBlockRules(blockedItems, unblockWindows);
  
  // Check if midnight evaluation is needed
  await checkMidnightEvaluation();
  
  // Schedule midnight alarm
  await scheduleMidnightAlarm();
  
  // Restart focus tracking if pomodoro is running
  const pomodoroResult = await chrome.storage.local.get(['pomodoro']);
  const pomodoro = pomodoroResult.pomodoro || {};
  if (pomodoro.running && pomodoro.mode === 'focus') {
    await startFocusTracking();
  }
}

// Apply DNR rules based on blocked items and unblock windows
async function applyBlockRules(blockedItems, unblockWindows) {
  const rules = [];
  let ruleId = DEFAULT_RULE_ID_START;
  
  for (const item of blockedItems) {
    // Skip if item is disabled or currently unblocked
    if (!item.enabled) continue;
    if (unblockWindows[item.id] && unblockWindows[item.id].allowedUntil > Date.now()) {
      continue; // Currently unblocked
    }
    
    // Handle both old format (pattern) and new format (patterns)
    const patterns = item.patterns || (item.pattern ? [item.pattern] : []);
    
    // Create one rule per pattern
    // For YouTube Shorts, create a single comprehensive regex rule instead of multiple urlFilter rules
    if (item.id === 'youtube-shorts' && patterns.length > 0) {
      // Create one regex rule that covers all YouTube Shorts URLs
      rules.push({
        id: ruleId++,
        priority: 1,
        action: { type: 'block' },
        condition: {
          regexFilter: '^https?://(www\\.|m\\.)?youtube\\.com/shorts/.*',
          resourceTypes: ['main_frame']
        }
      });
      console.log('[Focus Extension] Created YouTube Shorts block rule with regexFilter');
    } else {
      // For other items, use urlFilter
      patterns.forEach(pattern => {
        rules.push({
          id: ruleId++,
          priority: 1,
          action: { type: 'block' },
          condition: {
            urlFilter: pattern,
            resourceTypes: ['main_frame']
          }
        });
      });
    }
  }
  
  // Get existing rules to remove old ones
  const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
  const ruleIdsToRemove = existingRules.map(r => r.id);
  
  // Update rules - remove old and add new in one call
  try {
    if (ruleIdsToRemove.length > 0 || rules.length > 0) {
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: ruleIdsToRemove,
        addRules: rules
      });
      console.log(`[Focus Extension] Applied ${rules.length} block rules, removed ${ruleIdsToRemove.length} old rules`);
    }
  } catch (error) {
    console.error('[Focus Extension] Error applying block rules:', error);
    // Try to apply rules separately if combined update fails
    if (ruleIdsToRemove.length > 0) {
      try {
        await chrome.declarativeNetRequest.updateDynamicRules({
          removeRuleIds: ruleIdsToRemove
        });
      } catch (e) {
        console.error('[Focus Extension] Error removing old rules:', e);
      }
    }
    if (rules.length > 0) {
      try {
        await chrome.declarativeNetRequest.updateDynamicRules({
          addRules: rules
        });
      } catch (e) {
        console.error('[Focus Extension] Error adding new rules:', e);
      }
    }
  }
}

// Restore unblock windows and reschedule alarms
async function restoreUnblockWindows(unblockWindows) {
  const now = Date.now();
  
  for (const [itemId, window] of Object.entries(unblockWindows)) {
    if (window.allowedUntil <= now) {
      // Expired: remove from unblock windows
      delete unblockWindows[itemId];
      // Re-block will happen in applyBlockRules
    } else {
      // Reschedule alarm
      const alarmName = `reblock:${itemId}`;
      chrome.alarms.create(alarmName, { when: window.allowedUntil });
    }
  }
  
  // Save updated unblock windows
  await chrome.storage.sync.set({ unblockWindows });
}

// Handle alarms (unblock expiry, midnight, and pomodoro end)
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name.startsWith('reblock:')) {
    const itemId = alarm.name.replace('reblock:', '');
    await reblockItem(itemId);
  } else if (alarm.name === 'midnightEvaluation') {
    await evaluateMidnight();
    await scheduleMidnightAlarm();
  } else if (alarm.name === 'pomodoroEnd') {
    await handlePomodoroEnd();
  } else if (alarm.name === 'pomodoroPreEnd') {
    const r = await chrome.storage.local.get(['pomodoro']);
    const p = r.pomodoro || {};
    if (p.running && p.endsAt) {
      const pre = (p.preEndMinutes || 1);
      try {
        chrome.notifications.create('', {
          type: 'basic',
          iconUrl: 'icon128.png',
          title: 'bored+',
          message: pre <= 1 ? '1 minute left' : pre + ' minutes left'
        });
      } catch (_) {}
    }
  }
});

// Re-block an item after unblock window expires
async function reblockItem(itemId) {
  const result = await chrome.storage.sync.get(['blockedItems', 'unblockWindows']);
  const blockedItems = result.blockedItems || [];
  let unblockWindows = result.unblockWindows || {};
  
  // Remove from unblock windows
  delete unblockWindows[itemId];
  await chrome.storage.sync.set({ unblockWindows });
  
  // Re-apply rules
  await applyBlockRules(blockedItems, unblockWindows);
}

// Unblock an item for a duration
async function unblockItem(itemId, durationMinutes) {
  const result = await chrome.storage.sync.get(['blockedItems', 'unblockWindows']);
  const blockedItems = result.blockedItems || [];
  let unblockWindows = result.unblockWindows || {};
  
  const allowedUntil = Date.now() + (durationMinutes * 60 * 1000);
  unblockWindows[itemId] = { allowedUntil };
  
  await chrome.storage.sync.set({ unblockWindows });
  
  // Create alarm for re-blocking
  const alarmName = `reblock:${itemId}`;
  chrome.alarms.create(alarmName, { when: allowedUntil });
  
  // Remove block rule immediately
  await applyBlockRules(blockedItems, unblockWindows);
  
  return { success: true };
}

// Validate URL pattern
function validateUrlPattern(pattern) {
  if (!pattern || typeof pattern !== 'string') return false;
  
  // Reject dangerous protocols
  const dangerousProtocols = ['javascript:', 'data:', 'file:', 'chrome:', 'edge:', 'about:', 'blob:'];
  const lowerPattern = pattern.toLowerCase();
  if (dangerousProtocols.some(proto => lowerPattern.startsWith(proto))) {
    return false;
  }
  
  // Allow domain-only or wildcard patterns
  // Simple validation: must contain at least one dot or be a wildcard pattern
  if (pattern.includes('://') || pattern.includes('*') || pattern.includes('.')) {
    return true;
  }
  
  return false;
}

// Add new blocked item
async function addBlockedItem(label, pattern) {
  if (!validateUrlPattern(pattern)) {
    return { success: false, error: 'Invalid URL pattern' };
  }
  
  const result = await chrome.storage.sync.get(['blockedItems']);
  const blockedItems = result.blockedItems || [];
  
  // Generate ID for user-added item: find max numeric ID starting from USER_RULE_ID_START
  let maxId = USER_RULE_ID_START - 1;
  for (const item of blockedItems) {
    const numId = parseInt(item.id);
    if (!isNaN(numId) && numId >= USER_RULE_ID_START && numId > maxId) {
      maxId = numId;
    }
  }
  
  const newId = (maxId + 1).toString();
  const newItem = {
    id: newId,
    label: label || pattern,
    patterns: [pattern], // Convert single pattern to patterns array
    enabled: true
  };
  
  blockedItems.push(newItem);
  await chrome.storage.sync.set({ blockedItems });
  
  const unblockWindows = (await chrome.storage.sync.get(['unblockWindows'])).unblockWindows || {};
  await applyBlockRules(blockedItems, unblockWindows);
  
  return { success: true, item: newItem };
}

// Remove blocked item
async function removeBlockedItem(itemId) {
  const result = await chrome.storage.sync.get(['blockedItems', 'unblockWindows']);
  let blockedItems = result.blockedItems || [];
  let unblockWindows = result.unblockWindows || {};
  
  blockedItems = blockedItems.filter(item => item.id !== itemId);
  delete unblockWindows[itemId];
  
  await chrome.storage.sync.set({ blockedItems, unblockWindows });
  
  // Cancel alarm if exists
  const alarmName = `reblock:${itemId}`;
  chrome.alarms.clear(alarmName);
  
  await applyBlockRules(blockedItems, unblockWindows);
  
  return { success: true };
}

// Toggle item enabled state
async function toggleItemEnabled(itemId, enabled) {
  const result = await chrome.storage.sync.get(['blockedItems']);
  const blockedItems = result.blockedItems || [];
  
  const item = blockedItems.find(i => i.id === itemId);
  if (!item) return { success: false, error: 'Item not found' };
  
  item.enabled = enabled;
  await chrome.storage.sync.set({ blockedItems });
  
  const unblockWindows = (await chrome.storage.sync.get(['unblockWindows'])).unblockWindows || {};
  await applyBlockRules(blockedItems, unblockWindows);
  
  return { success: true };
}

// Focus tracking: increment by 1 after each full elapsed minute when running in focus
let focusTrackingInterval = null;

async function startFocusTracking() {
  if (focusTrackingInterval) clearInterval(focusTrackingInterval);
  focusTrackingInterval = setInterval(async () => {
    const result = await chrome.storage.local.get(['pomodoro']);
    const pomodoro = result.pomodoro || {};
    if (pomodoro.running && pomodoro.mode === 'focus') await incrementFocusMinutes();
  }, 60000);
}

async function stopFocusTracking() {
  if (focusTrackingInterval) {
    clearInterval(focusTrackingInterval);
    focusTrackingInterval = null;
  }
}

function getLocalDateStr(d) {
  if (!d) d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

const FOCUS_SESSIONS_MAX = 500;

async function closeLastFocusSession() {
  const r = await chrome.storage.local.get(['focusSessions']);
  let list = r.focusSessions || [];
  const last = list.length ? list[list.length - 1] : null;
  if (!last || last.endTs != null) return;
  const now = Date.now();
  last.endTs = now;
  last.minutes = Math.max(1, Math.round((now - last.startTs) / 60000));
  last.dateStr = getLocalDateStr(new Date(last.startTs));
  if (list.length > FOCUS_SESSIONS_MAX) list = list.slice(-FOCUS_SESSIONS_MAX);
  await chrome.storage.local.set({ focusSessions: list });
}

async function incrementFocusMinutes() {
  const today = getLocalDateStr();
  const result = await chrome.storage.local.get(['focusLog']);
  const focusLog = result.focusLog || {};
  const currentMinutes = focusLog[today] || 0;
  if (currentMinutes < 1440) {
    focusLog[today] = currentMinutes + 1;
    await chrome.storage.local.set({ focusLog });
  }
}

// Get ISO week number (Monday-Sunday week)
function getISOWeek(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-${String(weekNum).padStart(2, '0')}`;
}

// Get start of ISO week (Monday)
function getWeekStart(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Adjust when day is Sunday
  return new Date(d.setDate(diff));
}

// Evaluate streak and weekly stats at midnight (local date)
async function evaluateMidnight() {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = getLocalDateStr(yesterday);
  const result = await chrome.storage.local.get(['focusLog', 'streakMeta', 'weeklyStats']);
  const focusLog = result.focusLog || {};
  const streakMeta = result.streakMeta || { currentStreak: 0, lastEvaluatedDate: null };
  const weeklyStats = result.weeklyStats || {};
  if (streakMeta.lastEvaluatedDate === yesterdayStr) return;
  if (streakMeta.lastEvaluatedDate) {
    try {
      const lastEval = new Date(streakMeta.lastEvaluatedDate + 'T12:00:00');
      if (lastEval > yesterday) {
        streakMeta.lastEvaluatedDate = null;
      }
    } catch (_) {}
  }
  const yesterdayMinutes = focusLog[yesterdayStr] || 0;
  streakMeta.currentStreak = yesterdayMinutes >= 120 ? (streakMeta.currentStreak || 0) + 1 : 0;
  streakMeta.lastEvaluatedDate = yesterdayStr;
  const weekStart = getWeekStart(yesterday);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  let daysCompleted = 0;
  for (let d = new Date(weekStart); d <= weekEnd; d.setDate(d.getDate() + 1)) {
    const mins = focusLog[getLocalDateStr(d)] || 0;
    if (mins >= 120) daysCompleted++;
  }
  weeklyStats[getISOWeek(yesterday)] = { daysCompleted, perfectWeek: daysCompleted >= 5 };
  await chrome.storage.local.set({ streakMeta, weeklyStats });
}

// Check if midnight evaluation is needed on startup
async function checkMidnightEvaluation() {
  const todayStr = getLocalDateStr();
  const result = await chrome.storage.local.get(['streakMeta']);
  const streakMeta = result.streakMeta || { lastEvaluatedDate: null };
  if (!streakMeta.lastEvaluatedDate) {
    await evaluateMidnight();
    return;
  }
  try {
    const lastEval = new Date(streakMeta.lastEvaluatedDate + 'T12:00:00');
    const todayDate = new Date(todayStr + 'T12:00:00');
    const daysDiff = Math.round((todayDate - lastEval) / 86400000);
    if (daysDiff > 1 && daysDiff <= 7) {
      for (let i = 1; i < daysDiff; i++) await evaluateMidnight();
    } else if (daysDiff === 1) {
      await evaluateMidnight();
    } else if (daysDiff > 7) {
      await chrome.storage.local.set({ streakMeta: { currentStreak: 0, lastEvaluatedDate: null } });
      await evaluateMidnight();
    }
  } catch (_) {
    await evaluateMidnight();
  }
}

// Schedule midnight alarm
async function scheduleMidnightAlarm() {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0); // Next midnight
  
  chrome.alarms.create('midnightEvaluation', { when: midnight.getTime() });
}

// Pomodoro functions
async function startPomodoro(mode, durationMinutes, opts = {}) {
  chrome.alarms.clear('pomodoroEnd');
  chrome.alarms.clear('pomodoroPreEnd');
  const now = Date.now();
  const endsAt = now + (durationMinutes * 60 * 1000);
  const prev = (await chrome.storage.local.get(['pomodoro'])).pomodoro || {};
  const pomodoro = {
    mode,
    endsAt,
    running: true,
    focusMinutes: prev.focusMinutes ?? 45,
    breakShortMinutes: prev.breakShortMinutes ?? 5,
    breakLongMinutes: prev.breakLongMinutes ?? 15,
    breakWasLong: opts.breakWasLong !== undefined ? opts.breakWasLong : prev.breakWasLong,
    focusSessionsInRound: opts.focusSessionsInRound !== undefined ? opts.focusSessionsInRound : (prev.focusSessionsInRound ?? 0),
    preEndMinutes: prev.preEndMinutes ?? 1,
    continuousMode: prev.continuousMode !== false,
    soundEnabled: prev.soundEnabled !== false,
    whiteNoise: prev.whiteNoise || 'none'
  };
  // Focus session: push when starting focus
  if (mode === 'focus') {
    let list = (await chrome.storage.local.get(['focusSessions'])).focusSessions || [];
    list.push({ startTs: now, endTs: null });
    if (list.length > FOCUS_SESSIONS_MAX) list = list.slice(-FOCUS_SESSIONS_MAX);
    await chrome.storage.local.set({ focusSessions: list });
  }
  await chrome.storage.local.set({ pomodoro });
  chrome.alarms.create('pomodoroEnd', { when: endsAt });
  const preM = (pomodoro.preEndMinutes || 0) * 60 * 1000;
  if (preM > 0 && endsAt - preM > now) {
    chrome.alarms.create('pomodoroPreEnd', { when: endsAt - preM });
  }
  if (mode === 'focus') await startFocusTracking();
  
  if (mode === 'focus') {
    const result = await chrome.storage.sync.get(['blockedItems', 'unblockWindows']);
    const blockedItems = result.blockedItems || [];
    const unblockWindows = result.unblockWindows || {};
    
    // Clear all unblock windows when focus starts
    const clearedUnblockWindows = {};
    await chrome.storage.sync.set({ unblockWindows: clearedUnblockWindows });
    
    // Cancel all alarms
    const alarms = await chrome.alarms.getAll();
    for (const alarm of alarms) {
      if (alarm.name.startsWith('reblock:')) {
        chrome.alarms.clear(alarm.name);
      }
    }
    
    // Re-apply all blocks with empty unblock windows (force block everything)
    await applyBlockRules(blockedItems, {});
  }
  
  return { success: true };
}

async function pausePomodoro() {
  const result = await chrome.storage.local.get(['pomodoro']);
  const pomodoro = result.pomodoro || {};
  pomodoro.running = false;
  pomodoro.pausedAt = Date.now();
  await chrome.storage.local.set({ pomodoro });
  chrome.alarms.clear('pomodoroEnd');
  chrome.alarms.clear('pomodoroPreEnd');
  await stopFocusTracking();
  if (pomodoro.mode === 'focus') await closeLastFocusSession();
  return { success: true };
}

async function resumePomodoro() {
  const result = await chrome.storage.local.get(['pomodoro']);
  const pomodoro = result.pomodoro || {};
  if (pomodoro.running || !pomodoro.pausedAt || !pomodoro.endsAt) return { success: false, error: 'Not paused' };
  const now = Date.now();
  const rem = Math.max(0, pomodoro.endsAt - pomodoro.pausedAt);
  pomodoro.endsAt = now + rem;
  pomodoro.running = true;
  delete pomodoro.pausedAt;
  await chrome.storage.local.set({ pomodoro });
  chrome.alarms.clear('pomodoroEnd');
  chrome.alarms.clear('pomodoroPreEnd');
  chrome.alarms.create('pomodoroEnd', { when: pomodoro.endsAt });
  const preM = (pomodoro.preEndMinutes || 0) * 60 * 1000;
  if (preM > 0 && pomodoro.endsAt - preM > now) {
    chrome.alarms.create('pomodoroPreEnd', { when: pomodoro.endsAt - preM });
  }
  if (pomodoro.mode === 'focus') {
    let list = (await chrome.storage.local.get(['focusSessions'])).focusSessions || [];
    list.push({ startTs: now, endTs: null });
    if (list.length > FOCUS_SESSIONS_MAX) list = list.slice(-FOCUS_SESSIONS_MAX);
    await chrome.storage.local.set({ focusSessions: list });
    await startFocusTracking();
  }
  return { success: true };
}

async function resetPomodoro() {
  const prev = (await chrome.storage.local.get(['pomodoro'])).pomodoro || {};
  if (prev.mode === 'focus' && prev.running) await closeLastFocusSession();
  const pomodoro = {
    mode: 'idle',
    endsAt: null,
    running: false,
    focusMinutes: prev.focusMinutes ?? 45,
    breakShortMinutes: prev.breakShortMinutes ?? 5,
    breakLongMinutes: prev.breakLongMinutes ?? 15,
    preEndMinutes: prev.preEndMinutes ?? 1,
    continuousMode: prev.continuousMode !== false,
    soundEnabled: prev.soundEnabled !== false,
    whiteNoise: prev.whiteNoise || 'none'
  };
  await chrome.storage.local.set({ pomodoro });
  chrome.alarms.clear('pomodoroEnd');
  chrome.alarms.clear('pomodoroPreEnd');
  await stopFocusTracking();
  return { success: true };
}

// Auto-transition: focus -> break -> focus -> ...
async function handlePomodoroEnd() {
  chrome.alarms.clear('pomodoroPreEnd');
  const result = await chrome.storage.local.get(['pomodoro']);
  const pomodoro = result.pomodoro || {};
  if (!pomodoro.running || !pomodoro.endsAt || Date.now() < pomodoro.endsAt) return;
  const focusMin = pomodoro.focusMinutes ?? 45;
  const shortM = pomodoro.breakShortMinutes ?? 5;
  const longM = pomodoro.breakLongMinutes ?? 15;
  await stopFocusTracking();
  if (pomodoro.mode === 'focus') {
    await closeLastFocusSession();
    const fs = (pomodoro.focusSessionsInRound ?? 0) + 1;
    const useLong = (fs % 4 === 0);
    const breakMin = useLong ? longM : shortM;
    await startPomodoro('break', breakMin, { breakWasLong: useLong, focusSessionsInRound: fs });
  } else {
    const fs = pomodoro.breakWasLong ? 0 : undefined;
    if (pomodoro.continuousMode !== false) {
      await startPomodoro('focus', focusMin, { focusSessionsInRound: fs });
    } else {
      const p = { ...pomodoro, mode: 'idle', endsAt: null, running: false };
      await chrome.storage.local.set({ pomodoro: p });
      chrome.alarms.clear('pomodoroEnd');
    }
  }
}

async function handleSkipBreak() {
  const result = await chrome.storage.local.get(['pomodoro']);
  const pomodoro = result.pomodoro || {};
  if (pomodoro.mode !== 'break' || !pomodoro.running) return { success: false, error: 'Not in break' };
  chrome.alarms.clear('pomodoroEnd');
  chrome.alarms.clear('pomodoroPreEnd');
  const focusMin = pomodoro.focusMinutes ?? 45;
  await startPomodoro('focus', focusMin, { focusSessionsInRound: pomodoro.focusSessionsInRound });
  return { success: true };
}

// Message handler
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  (async () => {
    try {
      switch (request.action) {
        case 'unblockItem':
          sendResponse(await unblockItem(request.itemId, request.durationMinutes));
          break;
        case 'addBlockedItem':
          sendResponse(await addBlockedItem(request.label, request.pattern));
          break;
        case 'removeBlockedItem':
          sendResponse(await removeBlockedItem(request.itemId));
          break;
        case 'toggleItemEnabled':
          sendResponse(await toggleItemEnabled(request.itemId, request.enabled));
          break;
        case 'startPomodoro':
          sendResponse(await startPomodoro(request.mode, request.durationMinutes));
          break;
        case 'pausePomodoro':
          sendResponse(await pausePomodoro());
          break;
        case 'resumePomodoro':
          sendResponse(await resumePomodoro());
          break;
        case 'skipBreak':
          sendResponse(await handleSkipBreak());
          break;
        case 'resetPomodoro':
          sendResponse(await resetPomodoro());
          break;
        case 'onTimerEnded':
          await handlePomodoroEnd();
          sendResponse({ success: true });
          break;
        case 'updatePomodoroSettings': {
          const { focusMinutes, breakShortMinutes, breakLongMinutes, preEndMinutes, continuousMode, soundEnabled, whiteNoise } = request;
          const s = await chrome.storage.local.get(['pomodoro']);
          const p = s.pomodoro || {};
          if (typeof focusMinutes === 'number' && focusMinutes >= 1 && focusMinutes <= 999) p.focusMinutes = focusMinutes;
          if (typeof breakShortMinutes === 'number' && breakShortMinutes >= 1 && breakShortMinutes <= 999) p.breakShortMinutes = breakShortMinutes;
          if (typeof breakLongMinutes === 'number' && breakLongMinutes >= 1 && breakLongMinutes <= 999) p.breakLongMinutes = breakLongMinutes;
          if (typeof preEndMinutes === 'number' && preEndMinutes >= 0 && preEndMinutes <= 10) p.preEndMinutes = preEndMinutes;
          if (typeof continuousMode === 'boolean') p.continuousMode = continuousMode;
          if (typeof soundEnabled === 'boolean') p.soundEnabled = soundEnabled;
          if (['none','on'].includes(whiteNoise)) p.whiteNoise = whiteNoise;
          else if (['white','pink','brown'].includes(whiteNoise)) p.whiteNoise = 'on';
          await chrome.storage.local.set({ pomodoro: p });
          sendResponse({ success: true });
          break;
        }
        case 'getPomodoroState': {
          const state = await chrome.storage.local.get(['pomodoro']);
          const p = state.pomodoro || {};
          const pomodoro = {
            mode: p.mode || 'idle', endsAt: p.endsAt ?? null, running: !!p.running, pausedAt: p.pausedAt,
            focusMinutes: p.focusMinutes ?? 45, breakShortMinutes: p.breakShortMinutes ?? 5, breakLongMinutes: p.breakLongMinutes ?? 15,
            preEndMinutes: p.preEndMinutes ?? 1, continuousMode: p.continuousMode !== false, soundEnabled: p.soundEnabled !== false, whiteNoise: p.whiteNoise || 'none'
          };
          sendResponse({ success: true, pomodoro });
          break;
        }
        case 'getReportData': {
          const r = await chrome.storage.local.get(['focusSessions', 'focusLog']);
          const sessions = (r.focusSessions || []).filter(s => s.endTs != null);
          const focusLog = r.focusLog || {};
          let totalMinutes = 0;
          const byDay = [0,0,0,0,0,0,0];
          const byHour = Array(24).fill(0);
          const trend = {};
          for (const s of sessions) {
            totalMinutes += s.minutes || 0;
            const d = new Date(s.startTs);
            byDay[d.getDay()] += (s.minutes || 0);
            byHour[d.getHours()] += (s.minutes || 0);
            const ds = s.dateStr || getLocalDateStr(d);
            trend[ds] = (trend[ds] || 0) + (s.minutes || 0);
          }
          for (let i = 29; i >= 0; i--) {
            const d = new Date(); d.setDate(d.getDate() - i);
            const ds = getLocalDateStr(d);
            if (!trend[ds]) trend[ds] = focusLog[ds] || 0;
          }
          sendResponse({ success: true, focusSessions: sessions.slice(-200), totalMinutes, byDayOfWeek: byDay, byHour, trendByDate: trend });
          break;
        }
        case 'getFocusStats': {
          const todayStr = getLocalDateStr();
          const statsResult = await chrome.storage.local.get(['focusLog', 'streakMeta']);
          const focusLog = statsResult.focusLog || {};
          const streakMeta = statsResult.streakMeta || { currentStreak: 0, lastEvaluatedDate: null };
          const todayFocus = focusLog[todayStr] || 0;
          sendResponse({ success: true, todayFocus, streak: streakMeta.currentStreak || 0 });
          break;
        }
        default:
          sendResponse({ success: false, error: 'Unknown action' });
      }
    } catch (error) {
      sendResponse({ success: false, error: error.message });
    }
  })();
  return true; // Keep channel open for async response
});

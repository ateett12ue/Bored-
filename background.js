// Background service worker for Focus Extension

// Import additional modules
importScripts('sounds.js', 'tab-guard.js');

// Default blocked patterns
const DEFAULT_BLOCKED_ITEMS = [
  {
    id: 'instagram-reels',
    label: 'Instagram Reels',
    enabled: true,
    patterns: [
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
      '*://m.youtube.com/shorts/*'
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

// Handle alarms (unblock expiry)
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name.startsWith('reblock:')) {
    const itemId = alarm.name.replace('reblock:', '');
    await reblockItem(itemId);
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

// Pomodoro functions
async function startPomodoro(mode, durationMinutes) {
  const endsAt = Date.now() + (durationMinutes * 60 * 1000);
  const pomodoro = {
    mode: mode,
    endsAt: endsAt,
    running: true
  };
  
  await chrome.storage.local.set({ pomodoro });
  
  // If starting focus, ensure all blocks are active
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
  await chrome.storage.local.set({ pomodoro });
  return { success: true };
}

async function resetPomodoro() {
  const pomodoro = {
    mode: 'idle',
    endsAt: null,
    focusMinutes: 45,
    breakMinutes: 5,
    running: false
  };
  await chrome.storage.local.set({ pomodoro });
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
        case 'resetPomodoro':
          sendResponse(await resetPomodoro());
          break;
        case 'getPomodoroState':
          const state = await chrome.storage.local.get(['pomodoro']);
          const pomodoro = state.pomodoro || {
            mode: 'idle',
            endsAt: null,
            focusMinutes: 45,
            breakMinutes: 5,
            running: false
          };
          sendResponse({ success: true, pomodoro });
          break;
        default:
          sendResponse({ success: false, error: 'Unknown action' });
      }
    } catch (error) {
      sendResponse({ success: false, error: error.message });
    }
  })();
  return true; // Keep channel open for async response
});

// Settings page script

const CONFESSION_TEXT = "Hey my name is Ateet and I am a coward who goes back on his words. I am not some high performing indiviual but a losser who can't even stay away from these distractions/";

let currentUnblockItemId = null;

// Initialize settings page
document.addEventListener('DOMContentLoaded', async () => {
  await loadBlockedItems();
  await loadFocusCalendar();
  await loadWeeklySummary();
  setupEventListeners();
});

// Setup event listeners
function setupEventListeners() {
  document.getElementById('addItemBtn').addEventListener('click', addNewItem);
  document.getElementById('closeModalBtn').addEventListener('click', closeModal);
  document.getElementById('cancelUnblockBtn').addEventListener('click', closeModal);
  document.getElementById('moreThan2hBtn').addEventListener('click', showConfessionGate);
  document.getElementById('confirmUnblockBtn').addEventListener('click', confirmUnblock);
  
  // Duration buttons
  document.querySelectorAll('.duration-btn').forEach(btn => {
    if (btn.id !== 'moreThan2hBtn') {
      btn.addEventListener('click', () => {
        const minutes = parseInt(btn.dataset.minutes);
        handleUnblock(currentUnblockItemId, minutes);
        closeModal();
      });
    }
  });
  
  // Confession input validation
  const confessionInput = document.getElementById('confessionInput');
  const customDuration = document.getElementById('customDuration');
  
  confessionInput.addEventListener('input', () => {
    validateConfession();
  });
  
  confessionInput.addEventListener('paste', (e) => {
    e.preventDefault(); // Disable paste
  });
  
  customDuration.addEventListener('input', () => {
    validateConfession();
  });
}

// Load blocked items from storage
async function loadBlockedItems() {
  const result = await chrome.storage.sync.get(['blockedItems', 'unblockWindows']);
  const blockedItems = result.blockedItems || [];
  const unblockWindows = result.unblockWindows || {};
  
  renderBlockedItems(blockedItems, unblockWindows);
}

// Render blocked items list
function renderBlockedItems(blockedItems, unblockWindows) {
  const listContainer = document.getElementById('blockedItemsList');
  listContainer.textContent = ''; // Clear existing
  
  if (blockedItems.length === 0) {
    const emptyMsg = document.createElement('p');
    emptyMsg.textContent = 'No blocked sites yet. Add one below.';
    emptyMsg.className = 'empty-message';
    listContainer.appendChild(emptyMsg);
    return;
  }
  
  blockedItems.forEach(item => {
    const itemDiv = document.createElement('div');
    itemDiv.className = 'blocked-item';
    
    const labelSpan = document.createElement('span');
    labelSpan.className = 'item-label';
    labelSpan.textContent = item.label;
    
    const patternSpan = document.createElement('span');
    patternSpan.className = 'item-pattern';
    // Display all patterns (handle both old format with pattern and new format with patterns)
    const patterns = item.patterns || (item.pattern ? [item.pattern] : []);
    patternSpan.textContent = patterns.join(', ');
    
    // Check if currently unblocked
    const unblockWindow = unblockWindows[item.id];
    const isUnblocked = unblockWindow && unblockWindow.allowedUntil > Date.now();
    
    const statusSpan = document.createElement('span');
    statusSpan.className = isUnblocked ? 'status unblocked' : 'status blocked';
    if (isUnblocked) {
      const remaining = Math.ceil((unblockWindow.allowedUntil - Date.now()) / 60000);
      statusSpan.textContent = `Unblocked (${remaining}m remaining)`;
    } else {
      statusSpan.textContent = item.enabled ? 'Blocked' : 'Disabled';
    }
    
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = item.enabled && !isUnblocked;
    toggle.className = 'toggle-switch';
    toggle.addEventListener('change', () => {
      if (item.enabled && toggle.checked) {
        // Already blocked, do nothing
        return;
      }
      if (item.enabled && !toggle.checked) {
        // Request unblock
        showUnblockModal(item.id);
      } else {
        // Enable blocking
        toggleItemEnabled(item.id, true);
      }
    });
    
    const removeBtn = document.createElement('button');
    removeBtn.textContent = 'Remove';
    removeBtn.className = 'btn btn-danger btn-small';
    removeBtn.addEventListener('click', () => {
      if (confirm(`Remove "${item.label}" from blocked sites?`)) {
        removeBlockedItem(item.id);
      }
    });
    
    itemDiv.appendChild(labelSpan);
    itemDiv.appendChild(patternSpan);
    itemDiv.appendChild(statusSpan);
    itemDiv.appendChild(toggle);
    itemDiv.appendChild(removeBtn);
    
    listContainer.appendChild(itemDiv);
  });
}

// Show unblock modal
function showUnblockModal(itemId) {
  currentUnblockItemId = itemId;
  const modal = document.getElementById('unblockModal');
  modal.style.display = 'flex';
  
  // Reset modal state
  document.getElementById('confessionGate').style.display = 'none';
  document.getElementById('confessionInput').value = '';
  document.getElementById('customDuration').value = '';
  document.getElementById('customDuration').style.display = 'none';
  document.getElementById('confirmUnblockBtn').disabled = true;
}

// Close modal
function closeModal() {
  const modal = document.getElementById('unblockModal');
  modal.style.display = 'none';
  currentUnblockItemId = null;
}

// Show confession gate
function showConfessionGate() {
  document.getElementById('confessionGate').style.display = 'block';
  document.getElementById('customDuration').style.display = 'block';
  document.getElementById('confessionInput').focus();
}

// Validate confession text
function validateConfession() {
  const input = document.getElementById('confessionInput');
  const customDuration = document.getElementById('customDuration');
  const confirmBtn = document.getElementById('confirmUnblockBtn');
  
  const inputText = input.value.trim();
  const duration = parseInt(customDuration.value);
  
  const isExactMatch = inputText === CONFESSION_TEXT;
  const hasValidDuration = duration && duration > 120;
  
  confirmBtn.disabled = !(isExactMatch && hasValidDuration);
}

// Confirm unblock with confession
async function confirmUnblock() {
  const customDuration = document.getElementById('customDuration');
  const duration = parseInt(customDuration.value);
  
  if (duration > 120 && currentUnblockItemId) {
    await handleUnblock(currentUnblockItemId, duration);
    closeModal();
  }
}

// Handle unblock action
async function handleUnblock(itemId, durationMinutes) {
  const response = await chrome.runtime.sendMessage({
    action: 'unblockItem',
    itemId: itemId,
    durationMinutes: durationMinutes
  });
  
  if (response && response.success) {
    await loadBlockedItems();
  } else {
    alert('Failed to unblock: ' + (response?.error || 'Unknown error'));
  }
}

// Toggle item enabled state
async function toggleItemEnabled(itemId, enabled) {
  const response = await chrome.runtime.sendMessage({
    action: 'toggleItemEnabled',
    itemId: itemId,
    enabled: enabled
  });
  
  if (response && response.success) {
    await loadBlockedItems();
  } else {
    alert('Failed to update: ' + (response?.error || 'Unknown error'));
  }
}

// Add new blocked item
async function addNewItem() {
  const labelInput = document.getElementById('newItemLabel');
  const patternInput = document.getElementById('newItemPattern');
  const errorDiv = document.getElementById('addItemError');
  
  const label = labelInput.value.trim();
  const pattern = patternInput.value.trim();
  
  errorDiv.textContent = '';
  
  if (!pattern) {
    errorDiv.textContent = 'URL pattern is required';
    return;
  }
  
  const response = await chrome.runtime.sendMessage({
    action: 'addBlockedItem',
    label: label || pattern,
    pattern: pattern
  });
  
  if (response && response.success) {
    labelInput.value = '';
    patternInput.value = '';
    await loadBlockedItems();
  } else {
    errorDiv.textContent = response?.error || 'Failed to add item';
  }
}

// Remove blocked item
async function removeBlockedItem(itemId) {
  const response = await chrome.runtime.sendMessage({
    action: 'removeBlockedItem',
    itemId: itemId
  });
  
  if (response && response.success) {
    await loadBlockedItems();
  } else {
    alert('Failed to remove: ' + (response?.error || 'Unknown error'));
  }
}

// Load and render focus calendar (last 14 days)
async function loadFocusCalendar() {
  const result = await chrome.storage.local.get(['focusLog']);
  const focusLog = result.focusLog || {};
  
  const calendarContainer = document.getElementById('focusCalendar');
  if (!calendarContainer) return;
  
  calendarContainer.textContent = ''; // Clear existing
  
  // Get last 14 days
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const dateStr = date.toISOString().split('T')[0];
    const minutes = focusLog[dateStr] || 0;
    days.push({ date: date, dateStr: dateStr, minutes: minutes });
  }
  
  // Create calendar grid
  days.forEach(day => {
    const daySquare = document.createElement('div');
    daySquare.className = 'calendar-day';
    
    // Determine intensity
    if (day.minutes === 0) {
      daySquare.classList.add('empty');
    } else if (day.minutes < 120) {
      daySquare.classList.add('light');
    } else {
      daySquare.classList.add('solid');
    }
    
    // Add date label (just the day number)
    const dayLabel = document.createElement('div');
    dayLabel.className = 'calendar-day-label';
    dayLabel.textContent = day.date.getDate();
    daySquare.appendChild(dayLabel);
    
    calendarContainer.appendChild(daySquare);
  });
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

// Load and render weekly summary (last 4 weeks)
async function loadWeeklySummary() {
  const result = await chrome.storage.local.get(['focusLog', 'weeklyStats']);
  const focusLog = result.focusLog || {};
  const weeklyStats = result.weeklyStats || {};
  
  const summaryContainer = document.getElementById('weeklySummary');
  if (!summaryContainer) return;
  
  summaryContainer.textContent = ''; // Clear existing
  
  // Get last 4 weeks
  const weeks = [];
  for (let i = 3; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - (i * 7));
    const weekKey = getISOWeek(date);
    
    // Calculate days completed for this week if not in stats
    let weekData = weeklyStats[weekKey];
    if (!weekData) {
      // Calculate on the fly - get Monday of the week
      const weekStart = new Date(date);
      const dayNum = weekStart.getDay();
      const diff = weekStart.getDate() - dayNum + (dayNum === 0 ? -6 : 1); // Adjust when day is Sunday
      weekStart.setDate(diff);
      weekStart.setHours(0, 0, 0, 0);
      
      let daysCompleted = 0;
      for (let i = 0; i < 7; i++) {
        const d = new Date(weekStart);
        d.setDate(d.getDate() + i);
        const dateStr = d.toISOString().split('T')[0];
        const minutes = focusLog[dateStr] || 0;
        if (minutes >= 120) {
          daysCompleted++;
        }
      }
      
      weekData = {
        daysCompleted: daysCompleted,
        perfectWeek: daysCompleted >= 5
      };
    }
    
    weeks.push({ weekKey: weekKey, data: weekData });
  }
  
  // Render weeks
  weeks.forEach(week => {
    const weekDiv = document.createElement('div');
    weekDiv.className = 'week-item';
    
    const weekNum = week.weekKey.split('-')[1];
    const checkmark = week.data.perfectWeek ? ' ✔' : '';
    weekDiv.textContent = `Week ${weekNum} — ${week.data.daysCompleted}/5${checkmark}`;
    
    summaryContainer.appendChild(weekDiv);
  });
}

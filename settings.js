// Settings page script

const CONFESSION_TEXT = "Hey my name is Ateet and I am a coward who goes back on his words. I am not some high performing indiviual but a losser who can't even stay away from these distractions/";

let currentUnblockItemId = null;

function getLocalDateStr(d) {
  if (!d) d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

const COLLAPSED_KEY = 'settingsUICollapsed';
const DEFAULT_COLLAPSED = { pomodoro: true, report: true, calendar: true, weeklySummary: true, blockedSites: false };

document.addEventListener('DOMContentLoaded', async () => {
  await loadCollapsibleState();
  await loadPomodoroSettings();
  await loadBlockedItems();
  await loadFocusCalendar();
  await loadWeeklySummary();
  await loadReportSection();
  setupEventListeners();
  setupCollapsibleSections();
  
  // Listen for storage changes to update UI when unblock windows expire
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'sync' && changes.unblockWindows) {
      loadBlockedItems();
    }
    if (areaName === 'sync' && changes.blockedItems) {
      loadBlockedItems();
    }
  });
  
  // Periodic refresh to catch expired unblock windows (in case storage listener doesn't fire)
  setInterval(() => {
    loadBlockedItems();
  }, 5000); // Check every 5 seconds
});

async function loadCollapsibleState() {
  const r = await chrome.storage.local.get(COLLAPSED_KEY);
  const state = { ...DEFAULT_COLLAPSED, ...r[COLLAPSED_KEY] };
  ['pomodoro', 'report', 'calendar', 'weeklySummary', 'blockedSites'].forEach(id => {
    const el = document.querySelector(`.section.collapsible[data-section="${id}"]`);
    if (el && state[id]) {
      el.classList.add('collapsed');
      const btn = el.querySelector('.section-toggle');
      if (btn) btn.textContent = '+';
    }
  });
}

function setupCollapsibleSections() {
  document.querySelectorAll('.section.collapsible .section-toggle').forEach(btn => {
    btn.addEventListener('click', async () => {
      const section = btn.closest('.section');
      const id = section?.dataset?.section;
      if (!id) return;
      section.classList.toggle('collapsed');
      const collapsed = section.classList.contains('collapsed');
      btn.textContent = collapsed ? '+' : '−';
      const r = await chrome.storage.local.get(COLLAPSED_KEY);
      const state = { ...DEFAULT_COLLAPSED, ...r[COLLAPSED_KEY] };
      state[id] = collapsed;
      await chrome.storage.local.set({ [COLLAPSED_KEY]: state });
    });
  });
}

async function loadPomodoroSettings() {
  const res = await chrome.runtime.sendMessage({ action: 'getPomodoroState' });
  const p = (res?.success && res.pomodoro) ? res.pomodoro : {};
  const f = document.getElementById('settingsFocusMin');
  const s = document.getElementById('settingsShortMin');
  const l = document.getElementById('settingsLongMin');
  const pre = document.getElementById('settingsPreEndMin');
  const c = document.getElementById('settingsContinuous');
  if (f) f.value = p.focusMinutes ?? 25;
  if (s) s.value = p.breakShortMinutes ?? 5;
  if (l) l.value = p.breakLongMinutes ?? 15;
  if (pre) pre.value = p.preEndMinutes ?? 1;
  if (c) c.checked = p.continuousMode !== false;
}

async function savePomodoroSettings() {
  const msg = { action: 'updatePomodoroSettings' };
  const f = parseInt(document.getElementById('settingsFocusMin')?.value, 10);
  const s = parseInt(document.getElementById('settingsShortMin')?.value, 10);
  const l = parseInt(document.getElementById('settingsLongMin')?.value, 10);
  const pre = parseInt(document.getElementById('settingsPreEndMin')?.value, 10);
  const c = document.getElementById('settingsContinuous')?.checked;
  if (f >= 1 && f <= 999) msg.focusMinutes = f;
  if (s >= 1 && s <= 99) msg.breakShortMinutes = s;
  if (l >= 1 && l <= 99) msg.breakLongMinutes = l;
  if (!isNaN(pre) && pre >= 0 && pre <= 10) msg.preEndMinutes = pre;
  if (typeof c === 'boolean') msg.continuousMode = c;
  await chrome.runtime.sendMessage(msg);
}

// Setup event listeners
function setupEventListeners() {
  document.getElementById('savePomodoroBtn')?.addEventListener('click', () => savePomodoroSettings());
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
    toggle.addEventListener('change', async () => {
      // Current state: item.enabled && !isUnblocked means blocked (checked)
      const wasBlocked = item.enabled && !isUnblocked;
      
      if (toggle.checked && !wasBlocked) {
        // User is checking - wants to block
        if (isUnblocked) {
          // Currently unblocked, cancel the unblock window
          const result = await chrome.storage.sync.get(['unblockWindows']);
          const unblockWindows = result.unblockWindows || {};
          delete unblockWindows[item.id];
          await chrome.storage.sync.set({ unblockWindows });
          // Cancel the alarm
          const alarmName = `reblock:${item.id}`;
          chrome.alarms.clear(alarmName);
          // Re-apply rules via background script
          await chrome.runtime.sendMessage({
            action: 'toggleItemEnabled',
            itemId: item.id,
            enabled: true
          });
        } else if (!item.enabled) {
          // Currently disabled, enable it
          await toggleItemEnabled(item.id, true);
        }
        await loadBlockedItems(); // Refresh to update UI
      } else if (!toggle.checked && wasBlocked) {
        // User is unchecking - wants to unblock
        // Revert checkbox until unblock is confirmed
        toggle.checked = true;
        showUnblockModal(item.id);
      }
    });
    
    const removeBtn = document.createElement('button');
    removeBtn.textContent = 'Remove';
    removeBtn.className = 'btn btn-danger btn-small';
    removeBtn.addEventListener('click', async () => {
      if (confirm(`Remove "${item.label}" from blocked sites?`)) {
        await removeBlockedItem(item.id);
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

// Report: total, Gantt, distribution, trend
async function loadReportSection() {
  const res = await chrome.runtime.sendMessage({ action: 'getReportData' });
  if (!res?.success) return;
  const { totalMinutes, focusSessions, byDayOfWeek, byHour, trendByDate } = res;

  const totalEl = document.getElementById('reportTotal');
  if (totalEl) {
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    totalEl.innerHTML = `<strong>Total focus time:</strong> ${h}h ${m}m`;
  }

  const ganttEl = document.getElementById('reportGantt');
  if (ganttEl) {
    ganttEl.innerHTML = '<h3>Focus sessions (Gantt)</h3>';
    const list = focusSessions.slice(-40).reverse();
    if (list.length === 0) {
      ganttEl.innerHTML += '<p class="empty-message">No sessions yet.</p>';
    } else {
      const ul = document.createElement('ul');
      ul.className = 'gantt-list';
      list.forEach(s => {
        const d = new Date(s.startTs);
        const ds = getLocalDateStr(d);
        const t = String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
        const li = document.createElement('li');
        li.className = 'gantt-item';
        const bar = document.createElement('span');
        bar.className = 'gantt-bar';
        bar.style.width = Math.min(200, (s.minutes || 0) * 2) + 'px';
        li.appendChild(bar);
        const txt = document.createElement('span');
        txt.className = 'gantt-label';
        txt.textContent = ds + ' ' + t + ' — ' + (s.minutes || 0) + 'm';
        li.appendChild(txt);
        ul.appendChild(li);
      });
      ganttEl.appendChild(ul);
    }
  }

  const distEl = document.getElementById('reportDistribution');
  if (distEl) {
    const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    const maxD = Math.max(1, ...byDayOfWeek);
    let html = '<h3>By day of week</h3><div class="dist-bars">' +
      byDayOfWeek.map((v, i) => `<div class="dist-row"><span>${DAYS[i]}</span><div class="dist-bar" style="width:${(v/maxD)*100}%"></div><span>${v}m</span></div>`).join('') +
      '</div><h3>By hour</h3><div class="dist-bars by-hour">';
    const maxH = Math.max(1, ...byHour);
    for (let i = 0; i < 24; i++) {
      const v = byHour[i] || 0;
      html += `<div class="dist-row"><span>${i}:00</span><div class="dist-bar" style="width:${(v/maxH)*100}%"></div><span>${v}m</span></div>`;
    }
    html += '</div>';
    distEl.innerHTML = html;
  }

  const trendEl = document.getElementById('reportTrend');
  if (trendEl) {
    const entries = Object.entries(trendByDate || {}).sort((a,b)=>a[0].localeCompare(b[0])).slice(-30);
    const maxT = Math.max(1, ...entries.map(([,v])=>v));
    trendEl.innerHTML = '<h3>Trend (last 30 days)</h3><div class="trend-chart">' +
      entries.map(([d,v]) => `<div class="trend-bar" style="height:${maxT? (v/maxT)*60 : 0}px" title="${d}: ${v}m">${v}</div>`).join('') +
      '</div><div class="trend-labels">' + entries.map(([d])=>d.slice(5)).join(' ') + '</div>';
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

// Load and render focus calendar (last 14 days, local date)
async function loadFocusCalendar() {
  const result = await chrome.storage.local.get(['focusLog']);
  const focusLog = result.focusLog || {};
  const calendarContainer = document.getElementById('focusCalendar');
  if (!calendarContainer) return;
  calendarContainer.textContent = '';
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const dateStr = getLocalDateStr(date);
    const minutes = focusLog[dateStr] || 0;
    days.push({ date, dateStr, minutes });
  }
  
  const todayStr = getLocalDateStr();
  days.forEach(day => {
    const daySquare = document.createElement('div');
    daySquare.className = 'calendar-day';
    if (day.dateStr === todayStr) daySquare.classList.add('calendar-day-today');
    if (day.minutes === 0) daySquare.classList.add('empty');
    else if (day.minutes < 120) daySquare.classList.add('light');
    else daySquare.classList.add('solid');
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
        const dateStr = getLocalDateStr(d);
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

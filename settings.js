// Settings page script

const CONFESSION_TEXT = "Hey my name is Ateet and I am a coward who goes back on his words. I am not some high performing indiviual but a losser who can't even stay away from these distractions/";

let currentUnblockItemId = null;

// Initialize settings page
document.addEventListener('DOMContentLoaded', async () => {
  await loadBlockedItems();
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

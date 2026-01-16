// bubble.js
let bubble;
let interval;
let isContextValid = true;

function removeBubble() {
  if (bubble) {
    bubble.remove();
    bubble = null;
  }
}

function createBubble() {
  if (bubble) return;

  bubble = document.createElement('div');
  bubble.id = 'bored-bubble';
  bubble.onclick = () => {
    // Handle promise rejection from openOptionsPage
    if (checkContextValid()) {
      chrome.runtime.openOptionsPage().catch(() => {
        // Ignore errors - context may be invalidated
      });
    }
  };
  document.body.appendChild(bubble);
}

function checkContextValid() {
  try {
    return chrome.runtime && chrome.runtime.id && chrome.storage;
  } catch (e) {
    return false;
  }
}

async function updateBubble() {
  // Check context validity first
  if (!checkContextValid()) {
    isContextValid = false;
    if (interval) {
      clearInterval(interval);
      interval = null;
    }
    removeBubble();
    return;
  }

  try {
    const result = await chrome.storage.local.get('pomodoro').catch(() => null);
    
    if (!result) {
      // Context invalidated during the call
      isContextValid = false;
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
      removeBubble();
      return;
    }

    const pomodoro = result.pomodoro;

    if (!pomodoro || !pomodoro.running || !pomodoro.endsAt) {
      removeBubble();
      return;
    }

    createBubble();

    const remaining = Math.max(0, pomodoro.endsAt - Date.now());
    const min = Math.floor(remaining / 60000);
    const sec = Math.floor((remaining % 60000) / 1000);

    bubble.textContent = `${min}:${String(sec).padStart(2, '0')}`;
    bubble.dataset.mode = pomodoro.mode;
    
    // 15-second warning sound (for both focus and break)
    if (remaining <= 15000 && !bubble.warned) {
      bubble.warned = true;
      try {
        if (checkContextValid()) {
          const audio = new Audio(chrome.runtime.getURL('sounds/last15sec.mp3'));
          audio.play().catch(() => {});
        }
      } catch (e) {
        // Ignore audio errors
      }
    }
    
    if (remaining > 15000) {
      bubble.warned = false;
    }
  } catch (error) {
    // Any error means context is likely invalidated
    isContextValid = false;
    if (interval) {
      clearInterval(interval);
      interval = null;
    }
    removeBubble();
  }
}

// Initialize with proper error handling
function init() {
  if (!checkContextValid()) {
    return;
  }

  try {
    // Add storage listener with error handling
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (!isContextValid || !checkContextValid()) {
        return;
      }
      try {
        if (areaName === 'local' && changes.pomodoro) {
          updateBubble();
        }
      } catch (e) {
        // Ignore errors in listener
      }
    });

    // Start interval
    interval = setInterval(() => {
      if (isContextValid && checkContextValid()) {
        updateBubble();
      } else {
        if (interval) {
          clearInterval(interval);
          interval = null;
        }
        removeBubble();
      }
    }, 1000);
    
    // Initial update
    updateBubble();
  } catch (error) {
    // If initialization fails, context is invalid
    isContextValid = false;
  }
}

// Start initialization
init();

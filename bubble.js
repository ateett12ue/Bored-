// bubble.js
let bubble;
let interval;
let isContextValid = true;

function stopAllBubbleAudio() {
  if (bubble && bubble.warningAudio) {
    try { bubble.warningAudio.pause(); bubble.warningAudio.currentTime = 0; } catch (_) {}
    bubble.warningAudio = null;
  }
}

function removeBubble() {
  stopAllBubbleAudio();
  if (bubble) {
    bubble.remove();
    bubble = null;
  }
}

function createBubble() {
  if (bubble) return;

  bubble = document.createElement('div');
  bubble.id = 'bored-bubble';
  bubble.onclick = (e) => {
    if (bubble._dragged) { bubble._dragged = false; return; }
    if (e && e.target === bubble && checkContextValid()) {
      chrome.runtime.openOptionsPage().catch(() => {});
    }
  };
  document.body.appendChild(bubble);

  // Restore or set default position
  chrome.storage.local.get('bubblePosition', (r) => {
    if (!bubble) return;
    const pos = r.bubblePosition;
    if (pos && typeof pos.left === 'number' && typeof pos.top === 'number') {
      bubble.style.left = pos.left + 'px';
      bubble.style.top = pos.top + 'px';
      bubble.style.right = 'auto';
      bubble.style.bottom = 'auto';
    } else {
      bubble.style.bottom = '20px';
      bubble.style.right = '20px';
    }
  });

  setupBubbleDrag(bubble);
}

function setupBubbleDrag(el) {
  let drag = null;
  function onDown(e) {
    if (e.button !== 0 && e.type === 'mousedown') return;
    e.preventDefault();
    drag = { x: (e.clientX ?? e.touches?.[0]?.clientX) - el.getBoundingClientRect().left, y: (e.clientY ?? e.touches?.[0]?.clientY) - el.getBoundingClientRect().top };
  }
  function onMove(e) {
    if (!drag) return;
    el._dragged = true;
    const cx = e.clientX ?? e.touches?.[0]?.clientX;
    const cy = e.clientY ?? e.touches?.[0]?.clientY;
    if (cx == null || cy == null) return;
    let l = cx - drag.x, t = cy - drag.y;
    const size = 44, W = document.documentElement.clientWidth, H = document.documentElement.clientHeight;
    l = Math.max(0, Math.min(W - size, l));
    t = Math.max(0, Math.min(H - size, t));
    el.style.left = l + 'px';
    el.style.top = t + 'px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
  }
  function onUp() {
    if (!drag) return;
    drag = null;
    const r = el.getBoundingClientRect();
    const pos = { left: Math.round(r.left), top: Math.round(r.top) };
    try { chrome.storage.local.set({ bubblePosition: pos }); } catch (_) {}
  }
  el.addEventListener('mousedown', onDown);
  el.addEventListener('touchstart', onDown, { passive: false });
  document.addEventListener('mousemove', onMove);
  document.addEventListener('touchmove', onMove, { passive: false });
  document.addEventListener('mouseup', onUp);
  document.addEventListener('touchend', onUp);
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
      isContextValid = false;
      if (interval) { clearInterval(interval); interval = null; }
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

    const soundOn = pomodoro.soundEnabled !== false;

    // When timer has ended: stop 15s warning, vibrate, notify (no end sound)
    if (remaining <= 0) {
      stopAllBubbleAudio();
      if (!bubble.endedNotifiedFor || bubble.endedNotifiedFor !== pomodoro.endsAt) {
        bubble.endedNotifiedFor = pomodoro.endsAt;
        if (typeof navigator.vibrate === 'function') navigator.vibrate([200, 100, 200]);
        chrome.runtime.sendMessage({ action: 'onTimerEnded' }).catch(() => {});
      }
      bubble.textContent = pomodoro.mode === 'break' ? 'break · 0:00' : '0:00';
      bubble.dataset.mode = pomodoro.mode;
      return;
    }

    bubble.textContent = pomodoro.mode === 'break' ? `break · ${min}:${String(sec).padStart(2, '0')}` : `${min}:${String(sec).padStart(2, '0')}`;
    bubble.dataset.mode = pomodoro.mode;

    // 15s warning: only when 0 < remaining <= 15 and sound on
    if (remaining <= 15000 && !bubble.warned && soundOn) {
      bubble.warned = true;
      try {
        if (checkContextValid()) {
          const a = new Audio(chrome.runtime.getURL('sounds/last15sec.mp3'));
          bubble.warningAudio = a;
          a.play().catch(() => {});
        }
      } catch (_) {}
    }
    if (remaining > 15000) {
      bubble.warned = false;
      if (bubble.warningAudio) { try { bubble.warningAudio.pause(); bubble.warningAudio.currentTime = 0; } catch (_) {} bubble.warningAudio = null; }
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

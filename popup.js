// Popup script for Pomodoro timer

let updateInterval = null;

// Sound functionality (Audio API is available in popup context)
const startingSound = new Audio(chrome.runtime.getURL('sounds/startingsound.mp3'));

function playStartingSound() {
  startingSound?.play().catch(() => {});
}

// Listen for pomodoro state changes to play sounds
chrome.storage.onChanged.addListener((changes) => {
  if (!changes.pomodoro) return;

  const oldP = changes.pomodoro.oldValue;
  const newP = changes.pomodoro.newValue;

  if (!newP) return;

  // Play starting sound when pomodoro starts (both focus and break)
  if (!oldP?.running && newP.running) {
    playStartingSound();
  }
});

// Initialize popup
document.addEventListener('DOMContentLoaded', async () => {
  await loadPomodoroState();
  await loadFocusStats();
  setupEventListeners();
  startUpdateInterval();
});

// Setup event listeners
function setupEventListeners() {
  document.getElementById('startFocusBtn').addEventListener('click', () => startPomodoro('focus'));
  document.getElementById('startBreakBtn').addEventListener('click', () => startPomodoro('break'));
  document.getElementById('pauseBtn').addEventListener('click', pausePomodoro);
  document.getElementById('resetBtn').addEventListener('click', resetPomodoro);
  document.getElementById('settingsBtn').addEventListener('click', openSettings);
}

// Load pomodoro state from storage
async function loadPomodoroState() {
  const response = await chrome.runtime.sendMessage({ action: 'getPomodoroState' });
  if (response && response.success) {
    updateUI(response.pomodoro);
  } else {
    // Initialize default state
    const defaultPomodoro = {
      mode: 'idle',
      endsAt: null,
      focusMinutes: 45,
      breakMinutes: 5,
      running: false
    };
    updateUI(defaultPomodoro);
  }
}

// Start pomodoro timer
async function startPomodoro(mode) {
  const response = await chrome.runtime.sendMessage({ action: 'getPomodoroState' });
  const pomodoro = response && response.success ? response.pomodoro : {};
  
  const durationMinutes = mode === 'focus' 
    ? (pomodoro.focusMinutes || 45)
    : (pomodoro.breakMinutes || 5);
  
  await chrome.runtime.sendMessage({
    action: 'startPomodoro',
    mode: mode,
    durationMinutes: durationMinutes
  });
  
  await loadPomodoroState();
  await loadFocusStats();
}

// Pause pomodoro
async function pausePomodoro() {
  await chrome.runtime.sendMessage({ action: 'pausePomodoro' });
  await loadPomodoroState();
  await loadFocusStats();
}

// Reset pomodoro
async function resetPomodoro() {
  await chrome.runtime.sendMessage({ action: 'resetPomodoro' });
  await loadPomodoroState();
  await loadFocusStats();
}

// Update UI based on pomodoro state
function updateUI(pomodoro) {
  const timerDisplay = document.getElementById('timerDisplay');
  const timerMode = document.getElementById('timerMode');
  const startFocusBtn = document.getElementById('startFocusBtn');
  const startBreakBtn = document.getElementById('startBreakBtn');
  const pauseBtn = document.getElementById('pauseBtn');
  const resetBtn = document.getElementById('resetBtn');
  
  if (!pomodoro || pomodoro.mode === 'idle' || !pomodoro.endsAt) {
    timerDisplay.textContent = '00:00';
    timerMode.textContent = pomodoro?.mode || 'idle';
    startFocusBtn.classList.remove('hidden');
    startBreakBtn.classList.remove('hidden');
    pauseBtn.classList.add('hidden');
    return;
  }
  
  const now = Date.now();
  const remaining = Math.max(0, pomodoro.endsAt - now);
  const minutes = Math.floor(remaining / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  
  timerDisplay.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  
  timerMode.textContent = pomodoro.mode || 'idle';
  
  // Hide break button during focus - force conscious reset
  if (pomodoro.running && pomodoro.mode === 'focus') {
    startBreakBtn.classList.add('hidden');
  } else {
    startBreakBtn.classList.remove('hidden');
  }
  
  if (pomodoro.running) {
    startFocusBtn.classList.add('hidden');
    pauseBtn.classList.remove('hidden');
  } else {
    startFocusBtn.classList.remove('hidden');
    pauseBtn.classList.add('hidden');
  }
  
  // If timer expired, reset
  if (remaining === 0 && pomodoro.running) {
    resetPomodoro();
  }
}

// Load focus stats
async function loadFocusStats() {
  const response = await chrome.runtime.sendMessage({ action: 'getFocusStats' });
  if (response && response.success) {
    updateFocusStats(response.todayFocus, response.streak, response.isPending);
  }
}

// Update focus stats display
function updateFocusStats(todayFocus, streak, isPending) {
  const todayFocusEl = document.getElementById('todayFocus');
  const streakDisplayEl = document.getElementById('streakDisplay');
  
  if (todayFocusEl) {
    todayFocusEl.textContent = `today: ${todayFocus} / 120`;
  }
  
  if (streakDisplayEl) {
    if (isPending) {
      streakDisplayEl.textContent = 'streak: pending';
    } else {
      streakDisplayEl.textContent = `streak: ${streak} days`;
    }
  }
}

// Start update interval
function startUpdateInterval() {
  if (updateInterval) {
    clearInterval(updateInterval);
  }
  
  updateInterval = setInterval(async () => {
    await loadPomodoroState();
    await loadFocusStats();
  }, 1000);
}

// Open settings page
function openSettings() {
  chrome.runtime.openOptionsPage();
}

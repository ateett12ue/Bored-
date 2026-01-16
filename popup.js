// Popup script for Pomodoro timer

let updateInterval = null;

// Initialize popup
document.addEventListener('DOMContentLoaded', async () => {
  await loadPomodoroState();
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
}

// Pause pomodoro
async function pausePomodoro() {
  await chrome.runtime.sendMessage({ action: 'pausePomodoro' });
  await loadPomodoroState();
}

// Reset pomodoro
async function resetPomodoro() {
  await chrome.runtime.sendMessage({ action: 'resetPomodoro' });
  await loadPomodoroState();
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

// Start update interval
function startUpdateInterval() {
  if (updateInterval) {
    clearInterval(updateInterval);
  }
  
  updateInterval = setInterval(async () => {
    await loadPomodoroState();
  }, 1000);
}

// Open settings page
function openSettings() {
  chrome.runtime.openOptionsPage();
}

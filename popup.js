// Popup script for Pomodoro timer

let updateInterval = null;
let draftSettings = null;
let isEditingSettings = false;

const startingSound = new Audio(chrome.runtime.getURL('sounds/startingsound.mp3'));

function playStartingSound() {
  startingSound?.play().catch(() => {});
}

chrome.storage.onChanged.addListener((changes) => {
  if (!changes.pomodoro) return;
  const oldP = changes.pomodoro.oldValue;
  const newP = changes.pomodoro.newValue;
  if (!newP) return;
  if (!oldP?.running && newP.running && newP.soundEnabled !== false) {
    playStartingSound();
  }
});

function buildSettingsFromDOM() {
  const o = {};
  const focusMin = document.getElementById('focusMin');
  const soundEnabled = document.getElementById('soundEnabled');
  const whiteNoise = document.getElementById('whiteNoise');
  if (focusMin) o.focusMinutes = parseInt(focusMin.value, 10) || 25;
  if (soundEnabled) o.soundEnabled = soundEnabled.checked;
  if (whiteNoise && ['none','on'].includes(whiteNoise.value)) o.whiteNoise = whiteNoise.value;
  return o;
}

async function saveSettings(settings) {
  if (Object.keys(settings).length === 0) return;
  await chrome.runtime.sendMessage({ action: 'updatePomodoroSettings', ...settings });
}

document.addEventListener('DOMContentLoaded', async () => {
  await loadPomodoroState();
  await loadFocusStats();
  setupEventListeners();
  startUpdateInterval();
});

function setupEventListeners() {
  document.getElementById('startFocusBtn').addEventListener('click', () => startPomodoro());
  document.getElementById('pauseResumeBtn').addEventListener('click', togglePauseResume);
  document.getElementById('skipBreakBtn').addEventListener('click', skipBreak);
  document.getElementById('resetBtn').addEventListener('click', resetPomodoro);
  document.getElementById('settingsBtn').addEventListener('click', () => chrome.runtime.openOptionsPage());

  const focusMin = document.getElementById('focusMin');
  const soundEnabled = document.getElementById('soundEnabled');
  const whiteNoise = document.getElementById('whiteNoise');

  function onFocus() {
    isEditingSettings = true;
    if (!draftSettings) draftSettings = buildSettingsFromDOM();
  }
  function onBlur() {
    if (!draftSettings) return;
    const settings = buildSettingsFromDOM();
    saveSettings(settings).catch(() => {});
    draftSettings = null;
    isEditingSettings = false;
  }
  if (focusMin) {
    focusMin.addEventListener('focus', onFocus);
    focusMin.addEventListener('blur', onBlur);
    focusMin.addEventListener('input', (e) => { if (draftSettings) draftSettings.focusMinutes = Number(e.target.value); });
  }
  [soundEnabled, whiteNoise].forEach(el => {
    if (!el) return;
    el.addEventListener('change', () => {
      if (isEditingSettings) return;
      saveSettings(buildSettingsFromDOM()).catch(() => {});
    });
  });
}

async function loadPomodoroState() {
  const res = await chrome.runtime.sendMessage({ action: 'getPomodoroState' });
  const p = (res && res.success) ? res.pomodoro : { mode: 'idle', endsAt: null, running: false, focusMinutes: 25, soundEnabled: true, whiteNoise: 'none' };
  updateUI(p);
  if (isEditingSettings) return;
  const focusMin = document.getElementById('focusMin');
  const soundEnabled = document.getElementById('soundEnabled');
  const whiteNoise = document.getElementById('whiteNoise');
  if (focusMin) focusMin.value = p.focusMinutes || 25;
  if (soundEnabled) soundEnabled.checked = p.soundEnabled !== false;
  if (whiteNoise) whiteNoise.value = ['white','pink','brown','on'].includes(p.whiteNoise) ? 'on' : 'none';
  if (focusMin) focusMin.disabled = !!p.running;
}

async function startPomodoro() {
  const res = await chrome.runtime.sendMessage({ action: 'getPomodoroState' });
  const p = res?.success ? res.pomodoro : {};
  const el = document.getElementById('focusMin');
  const dur = (el && parseInt(el.value, 10)) || p.focusMinutes || 25;
  await chrome.runtime.sendMessage({ action: 'startPomodoro', mode: 'focus', durationMinutes: dur });
  await loadPomodoroState();
  await loadFocusStats();
}

async function togglePauseResume() {
  const res = await chrome.runtime.sendMessage({ action: 'getPomodoroState' });
  const p = res?.success ? res.pomodoro : {};
  if (p.pausedAt != null) {
    await chrome.runtime.sendMessage({ action: 'resumePomodoro' });
  } else {
    await chrome.runtime.sendMessage({ action: 'pausePomodoro' });
  }
  await loadPomodoroState();
  await loadFocusStats();
}

async function skipBreak() {
  await chrome.runtime.sendMessage({ action: 'skipBreak' });
  await loadPomodoroState();
  await loadFocusStats();
}

async function resetPomodoro() {
  await chrome.runtime.sendMessage({ action: 'resetPomodoro' });
  await loadPomodoroState();
  await loadFocusStats();
}

function updateUI(p) {
  const timerDisplay = document.getElementById('timerDisplay');
  const timerMode = document.getElementById('timerMode');
  const stats = document.getElementById('stats');
  const timerSettingsIdle = document.getElementById('timerSettingsIdle');
  const timerSettingsRunning = document.getElementById('timerSettingsRunning');
  const startFocusBtn = document.getElementById('startFocusBtn');
  const pauseResumeBtn = document.getElementById('pauseResumeBtn');
  const skipBreakBtn = document.getElementById('skipBreakBtn');
  const resetBtn = document.getElementById('resetBtn');

  const idle = !p || p.mode === 'idle' || !p.endsAt;
  const inSession = !idle && (!!p.running || p.pausedAt != null);

  if (timerMode) timerMode.classList.toggle('hidden', idle);
  if (stats) stats.classList.toggle('hidden', idle);
  if (timerSettingsIdle) timerSettingsIdle.classList.toggle('hidden', !idle);
  if (timerSettingsRunning) timerSettingsRunning.classList.toggle('hidden', idle);

  if (idle) {
    timerDisplay.textContent = '00:00';
    if (timerMode) timerMode.textContent = '';
    startFocusBtn.classList.remove('hidden');
    pauseResumeBtn.classList.add('hidden');
    skipBreakBtn.classList.add('hidden');
    if (resetBtn) resetBtn.classList.add('hidden');
    return;
  }

  const remaining = Math.max(0, p.endsAt - Date.now());
  const min = Math.floor(remaining / 60000);
  const sec = Math.floor((remaining % 60000) / 1000);
  timerDisplay.textContent = `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  if (timerMode) timerMode.textContent = (p.mode || '').toUpperCase();

  const running = !!p.running;
  const paused = p.pausedAt != null;
  const inBreak = p.mode === 'break';

  startFocusBtn.classList.toggle('hidden', inSession);
  pauseResumeBtn.classList.toggle('hidden', !inSession);
  pauseResumeBtn.textContent = paused ? 'resume' : 'pause';
  skipBreakBtn.classList.toggle('hidden', !(running && inBreak));
  if (resetBtn) resetBtn.classList.remove('hidden');
}

async function loadFocusStats() {
  const res = await chrome.runtime.sendMessage({ action: 'getFocusStats' });
  if (res?.success) updateFocusStats(res.todayFocus, res.streak);
}

function updateFocusStats(todayFocus, streak) {
  const el = document.getElementById('todayFocus');
  const strel = document.getElementById('streakDisplay');
  if (el) el.textContent = `today: ${todayFocus || 0} / 120`;
  if (strel) strel.textContent = `streak: ${streak || 0} days`;
}

function startUpdateInterval() {
  if (updateInterval) clearInterval(updateInterval);
  updateInterval = setInterval(async () => {
    await loadPomodoroState();
    await loadFocusStats();
  }, 1000);
}

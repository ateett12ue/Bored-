// sounds.js
const startingSound = new Audio(chrome.runtime.getURL('sounds/startingsound.mp3'));

function playStartingSound() {
  startingSound?.play().catch(() => {});
}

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

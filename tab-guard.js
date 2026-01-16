// tab-guard.js
let tabSwitches = [];

chrome.tabs.onActivated.addListener(() => {
  const now = Date.now();
  tabSwitches.push(now);
  tabSwitches = tabSwitches.filter(t => now - t < 20000);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!tab.url) return;

  chrome.storage.local.get('pomodoro', ({ pomodoro }) => {
    if (!pomodoro || pomodoro.mode !== 'focus' || !pomodoro.running) return;

    if (tab.url.includes('youtube.com') && tabSwitches.length >= 5) {
      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icon128.png',
        title: 'bored',
        message: 'Are you distracted?'
      });

      tabSwitches = [];
    }
  });
});

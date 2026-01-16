// spa-guard.js
let lastUrl = location.href;

function isBlockedInstagram(url) {
  return (
    url === 'https://www.instagram.com/' ||
    url.startsWith('https://www.instagram.com/?') ||
    url.includes('/reels/') ||
    url.includes('/reel/') ||
    url.includes('/explore/')
  );
}

function isBlockedYouTube(url) {
  return url.includes('/shorts/');
}

setInterval(() => {
  const currentUrl = location.href;
  if (currentUrl !== lastUrl) {
    lastUrl = currentUrl;

    chrome.storage.local.get('pomodoro', ({ pomodoro }) => {
      if (!pomodoro || pomodoro.mode !== 'focus' || !pomodoro.running) return;

      if (isBlockedInstagram(currentUrl) || isBlockedYouTube(currentUrl)) {
        location.reload();
      }
    });
  }
}, 400);

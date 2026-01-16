// bubble.js
let bubble;
let interval;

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
  bubble.onclick = () => chrome.runtime.openOptionsPage();
  document.body.appendChild(bubble);
}

async function updateBubble() {
  const { pomodoro } = await chrome.storage.local.get('pomodoro');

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
    const audio = new Audio(chrome.runtime.getURL('sounds/last15sec.mp3'));
    audio.play().catch(() => {});
  }
  
  if (remaining > 15000) {
    bubble.warned = false;
  }
}

chrome.storage.onChanged.addListener(updateBubble);

// Keep interval running to update timer every second
interval = setInterval(updateBubble, 1000);
updateBubble();

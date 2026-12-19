const DEFAULT_SETTINGS = {
  lastMessagesPreview: true,
  allMessages: false,
  userNames: false,
  profilePictures: false,
  mediaPreview: false,
  textInput: false,
  blurStrength: 5,
  unblurDelay: 0.4,
  autoLockMinutes: 0,
  lockPassword: '',
  isLocked: false
};

const BLUR_KEYS = [
  'lastMessagesPreview',
  'allMessages',
  'userNames',
  'profilePictures',
  'mediaPreview',
  'textInput'
];

const ICON_SIZES = [16, 32, 48];
const DOT_COLOR_ON = '#00d757';
const DOT_COLOR_OFF = '#ff4d4f';
const DOT_RING_COLOR = '#111b21';

let baseIconsPromise = null;
let renderSeq = 0;

function hasAnyBlurEnabled(items) {
  return BLUR_KEYS.some((key) => Boolean(items[key]));
}

function loadBaseIcons() {
  if (!baseIconsPromise) {
    baseIconsPromise = Promise.all(
      ICON_SIZES.map(async (size) => {
        const res = await fetch(chrome.runtime.getURL(`icons/icon${size}.png`));
        const blob = await res.blob();
        const bitmap = await createImageBitmap(blob);
        return [size, bitmap];
      })
    ).catch((err) => {
      baseIconsPromise = null;
      throw err;
    });
  }
  return baseIconsPromise;
}

async function updateIndicator(active) {
  const seq = ++renderSeq;
  chrome.action.setBadgeText({ text: '' });
  chrome.action.setTitle({
    title: active ? 'Veiln1ty (Blur aktif)' : 'Veiln1ty (Blur nonaktif)'
  });

  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
    return;
  }

  try {
    const entries = await loadBaseIcons();
    if (seq !== renderSeq) return;

    const imageData = {};
    for (const [size, bitmap] of entries) {
      const canvas = new OffscreenCanvas(size, size);
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(bitmap, 0, 0, size, size);

      const ringRadius = size * 0.225;
      const dotRadius = size * 0.15625;
      const cx = size - ringRadius;
      const cy = size - ringRadius;

      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
      ctx.fillStyle = DOT_RING_COLOR;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, dotRadius, 0, Math.PI * 2);
      ctx.fillStyle = active ? DOT_COLOR_ON : DOT_COLOR_OFF;
      ctx.fill();

      imageData[size] = ctx.getImageData(0, 0, size, size);
    }

    if (seq === renderSeq) {
      chrome.action.setIcon({ imageData });
    }
  } catch (err) {
    console.warn('Veiln1ty icon indicator update failed:', err);
  }
}

function syncIndicator() {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
    updateIndicator(hasAnyBlurEnabled(items));
  });
}

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    chrome.storage.sync.set(DEFAULT_SETTINGS, () => {
      chrome.storage.sync.remove('enabled');
      updateIndicator(true);
    });
    return;
  }

  chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
    chrome.storage.sync.set(items, () => {
      chrome.storage.sync.remove('enabled');
      updateIndicator(hasAnyBlurEnabled(items));
    });
  });
});

chrome.runtime.onStartup.addListener(syncIndicator);

chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace !== 'sync') return;
  if (BLUR_KEYS.some((key) => changes[key] !== undefined)) {
    syncIndicator();
  }
});

// Sync via storage so shortcuts work even when the active tab is not WhatsApp Web.
chrome.commands.onCommand.addListener((command) => {
  if (command === 'toggle-blur') {
    chrome.storage.sync.get({ allMessages: false, isLocked: false }, (items) => {
      if (items.isLocked) return;
      chrome.storage.sync.set({ allMessages: !items.allMessages });
    });
  } else if (command === 'lock-screen') {
    chrome.storage.sync.get({ isLocked: false, lockPassword: '' }, (items) => {
      if (!items.isLocked) {
        chrome.storage.sync.set({ isLocked: true });
      } else if (!items.lockPassword || items.lockPassword.trim() === '') {
        chrome.storage.sync.set({ isLocked: false });
      }
    });
  }
});

syncIndicator();

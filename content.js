(() => {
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

  let currentSettings = { ...DEFAULT_SETTINGS };
  let idleTimer = null;
  let lockOverlay = null;
  let lastActivityReset = 0;
  let tornDown = false;

  const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'click', 'touchstart'];

  function isContextValid() {
    try {
      return Boolean(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
    } catch {
      return false;
    }
  }

  function teardownOrphanedContext() {
    if (tornDown) return;
    tornDown = true;
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    ACTIVITY_EVENTS.forEach((evt) => {
      window.removeEventListener(evt, handleActivity);
    });
    window.removeEventListener('keydown', handleKeydown, true);
  }

  function safeStorageSet(patch) {
    if (!isContextValid()) {
      teardownOrphanedContext();
      return false;
    }
    try {
      chrome.storage.sync.set(patch);
      return true;
    } catch {
      teardownOrphanedContext();
      return false;
    }
  }

  function applyStyles(settings) {
    const root = document.documentElement;
    const anyBlurActive = Boolean(
      settings.lastMessagesPreview ||
      settings.allMessages ||
      settings.userNames ||
      settings.profilePictures ||
      settings.mediaPreview ||
      settings.textInput
    );

    root.classList.toggle('wa-active', anyBlurActive);
    toggleRootClass(root, 'wa-blur-preview', settings.lastMessagesPreview);
    toggleRootClass(root, 'wa-blur-messages', settings.allMessages);
    toggleRootClass(root, 'wa-blur-names', settings.userNames);
    toggleRootClass(root, 'wa-blur-photos', settings.profilePictures);
    toggleRootClass(root, 'wa-blur-media', settings.mediaPreview);
    toggleRootClass(root, 'wa-blur-input', settings.textInput);
    toggleRootClass(root, 'wa-is-locked', settings.isLocked);

    if (anyBlurActive) {
      const strength = Number(settings.blurStrength) || 5;
      const rawDelay = Number(settings.unblurDelay);
      const delay = Number.isFinite(rawDelay) ? rawDelay : 0.4;

      root.style.setProperty('--wa-blur-preview-val', `${Math.min(5, strength)}px`);
      root.style.setProperty('--wa-blur-messages-val', `${strength}px`);
      root.style.setProperty('--wa-blur-names-val', `${Math.max(4, strength - 1)}px`);
      root.style.setProperty('--wa-blur-photos-val', `${Math.min(5, Math.max(4, strength - 1))}px`);
      root.style.setProperty('--wa-blur-media-val', `${Math.max(10, strength + 4)}px`);
      root.style.setProperty('--wa-blur-input-val', `${Math.max(4, strength)}px`);
      root.style.setProperty('--wa-unblur-delay', `${delay}s`);
    }

    updateLockState(Boolean(settings.isLocked));
    resetIdleTracker();
  }

  function toggleRootClass(el, className, condition) {
    el.classList.toggle(className, Boolean(condition));
  }

  async function verifyPassword(inputVal, storedVal) {
    if (!storedVal || storedVal.trim() === '') return true;
    if (storedVal.startsWith('sha256:') && typeof crypto !== 'undefined' && crypto.subtle) {
      const bytes = new TextEncoder().encode(inputVal);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
      return `sha256:${hex}` === storedVal;
    }
    return inputVal === storedVal;
  }

  function setPageInert(locked) {
    if (!document.body) return;
    const skipTags = new Set(['SCRIPT', 'STYLE', 'LINK', 'NOSCRIPT']);
    for (const child of document.body.children) {
      if (child === lockOverlay || skipTags.has(child.tagName)) continue;
      child.inert = Boolean(locked);
    }
  }

  // Mount lock screen lazily to avoid idle backdrop-filter compositor overhead.
  function createLockScreen() {
    const existing = document.getElementById('wa-privacy-lock-screen');
    if (existing) {
      lockOverlay = existing;
      return;
    }

    lockOverlay = document.createElement('div');
    lockOverlay.id = 'wa-privacy-lock-screen';
    lockOverlay.setAttribute('role', 'dialog');
    lockOverlay.setAttribute('aria-modal', 'true');
    lockOverlay.setAttribute('aria-labelledby', 'wa-lock-title');

    lockOverlay.innerHTML = `
      <div class="wa-lock-card">
        <div class="wa-lock-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/>
          </svg>
        </div>
        <h2 class="wa-lock-title" id="wa-lock-title">WhatsApp Terkunci</h2>
        <p class="wa-lock-subtitle">Mode privasi aktif. Buka kunci untuk melihat chat.</p>
        <div class="wa-lock-password-container" id="wa-password-container" hidden>
          <label for="wa-lock-input" class="wa-lock-label">Password kunci layar</label>
          <input type="password" id="wa-lock-input" class="wa-lock-input" placeholder="Masukkan password" autocomplete="off" />
          <div class="wa-lock-error" id="wa-lock-error" role="alert" hidden>Password salah. Coba lagi.</div>
        </div>
        <button type="button" class="wa-unlock-btn" id="wa-unlock-btn">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 17c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm6-9h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm0 12H6V10h12v10z"/>
          </svg>
          Buka kunci
        </button>
        <span class="wa-lock-hint">Tekan <kbd>Alt</kbd> + <kbd>L</kbd> untuk kunci/buka layar</span>
      </div>
    `;

    document.body.appendChild(lockOverlay);

    const unlockBtn = document.getElementById('wa-unlock-btn');
    const lockInput = document.getElementById('wa-lock-input');
    const errorDiv = document.getElementById('wa-lock-error');

    function clearError() {
      errorDiv.hidden = true;
      lockInput.removeAttribute('aria-invalid');
    }

    async function attemptUnlock() {
      const hasPassword = Boolean(currentSettings.lockPassword && currentSettings.lockPassword.trim() !== '');
      if (hasPassword) {
        const matched = await verifyPassword(lockInput.value, currentSettings.lockPassword);
        if (matched) {
          clearError();
          lockInput.value = '';
          unlockScreen();
        } else {
          errorDiv.hidden = false;
          lockInput.setAttribute('aria-invalid', 'true');
          lockInput.focus();
          lockInput.select();
        }
      } else {
        unlockScreen();
      }
    }

    ['keydown', 'keyup', 'keypress'].forEach((evt) => {
      lockOverlay.addEventListener(evt, (e) => e.stopPropagation());
    });

    unlockBtn.addEventListener('click', attemptUnlock);
    lockInput.addEventListener('input', clearError);
    lockInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        attemptUnlock();
      }
    });
  }

  function updateLockState(isLocked) {
    if (!isLocked && (!lockOverlay || !lockOverlay.isConnected)) {
      setPageInert(false);
      return;
    }
    if ((!lockOverlay || !lockOverlay.isConnected) && document.body) {
      createLockScreen();
    }
    if (!lockOverlay || !lockOverlay.isConnected) return;

    const pwdContainer = document.getElementById('wa-password-container');
    const lockInput = document.getElementById('wa-lock-input');
    const unlockBtn = document.getElementById('wa-unlock-btn');
    const errorDiv = document.getElementById('wa-lock-error');
    const hasPassword = Boolean(currentSettings.lockPassword && currentSettings.lockPassword.trim() !== '');

    pwdContainer.hidden = !hasPassword;
    if (errorDiv) errorDiv.hidden = true;
    if (lockInput) lockInput.removeAttribute('aria-invalid');

    if (isLocked) {
      lockOverlay.classList.add('is-locked');
      setPageInert(true);
      setTimeout(() => {
        if (!currentSettings.isLocked) return;
        if (hasPassword && lockInput) {
          lockInput.focus();
        } else if (unlockBtn) {
          unlockBtn.focus();
        }
      }, 50);
    } else {
      lockOverlay.classList.remove('is-locked');
      setPageInert(false);
    }
  }

  function lockScreen() {
    if (!isContextValid()) {
      teardownOrphanedContext();
      return;
    }
    currentSettings.isLocked = true;
    toggleRootClass(document.documentElement, 'wa-is-locked', true);
    updateLockState(true);
    safeStorageSet({ isLocked: true });
  }

  function unlockScreen() {
    currentSettings.isLocked = false;
    toggleRootClass(document.documentElement, 'wa-is-locked', false);
    updateLockState(false);
    if (safeStorageSet({ isLocked: false })) {
      resetIdleTracker();
    }
  }

  function resetIdleTracker() {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    if (!isContextValid()) {
      teardownOrphanedContext();
      return;
    }
    if (currentSettings.autoLockMinutes > 0 && !currentSettings.isLocked) {
      idleTimer = setTimeout(lockScreen, currentSettings.autoLockMinutes * 60 * 1000);
    }
  }

  function handleActivity() {
    if (!isContextValid()) {
      teardownOrphanedContext();
      return;
    }
    if (!currentSettings.isLocked && currentSettings.autoLockMinutes > 0) {
      const now = Date.now();
      if (now - lastActivityReset > 1000) {
        lastActivityReset = now;
        resetIdleTracker();
      }
    }
  }

  ACTIVITY_EVENTS.forEach((evt) => {
    window.addEventListener(evt, handleActivity, { passive: true });
  });

  // Capture-phase listener isolates the lock screen and handles fallback shortcuts.
  function handleKeydown(e) {
    if (!isContextValid()) {
      teardownOrphanedContext();
      return;
    }
    const isBareAlt = !e.repeat && e.altKey && !e.ctrlKey && !e.shiftKey && !e.metaKey;
    const key = e.key.toLowerCase();

    if (isBareAlt && key === 'l') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (currentSettings.isLocked) {
        if (!currentSettings.lockPassword || currentSettings.lockPassword.trim() === '') {
          unlockScreen();
        } else {
          const lockInput = document.getElementById('wa-lock-input');
          if (lockInput) lockInput.focus();
        }
      } else {
        lockScreen();
      }
      return;
    }

    if (!currentSettings.isLocked && isBareAlt && key === 'x') {
      e.preventDefault();
      e.stopImmediatePropagation();
      currentSettings.allMessages = !currentSettings.allMessages;
      safeStorageSet({ allMessages: currentSettings.allMessages });
      applyStyles(currentSettings);
      return;
    }

    if (currentSettings.isLocked) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if ((!lockOverlay || !lockOverlay.contains(e.target)) && e.key !== 'Tab') {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }
  }

  window.addEventListener('keydown', handleKeydown, true);

  if (isContextValid()) {
    try {
      chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
        if (!isContextValid()) {
          teardownOrphanedContext();
          return;
        }
        currentSettings = { ...DEFAULT_SETTINGS, ...items };
        applyStyles(currentSettings);
      });
    } catch {
      teardownOrphanedContext();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      updateLockState(Boolean(currentSettings.isLocked));
    });
  } else {
    updateLockState(Boolean(currentSettings.isLocked));
  }

  chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace !== 'sync') return;
    for (const key in changes) {
      currentSettings[key] = changes[key].newValue;
    }
    applyStyles(currentSettings);
  });

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === 'LOCK_NOW') {
      lockScreen();
      sendResponse({ status: 'locked' });
    } else if (msg.action === 'UNLOCK_NOW') {
      unlockScreen();
      sendResponse({ status: 'unlocked' });
    } else if (msg.action === 'GET_STATUS') {
      sendResponse(currentSettings);
    }
  });
})();

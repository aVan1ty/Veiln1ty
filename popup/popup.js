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

// Fallback in-memory store allows standalone browser preview outside chrome-extension://.
const hasChromeStorage = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;
const memoryStore = { ...DEFAULT_SETTINGS };

document.addEventListener('DOMContentLoaded', () => {
  const popupMain = document.getElementById('popup-main');
  const popupStatus = document.getElementById('popup-status');

  const toggleLastMessagesPreview = document.getElementById('toggle-lastMessagesPreview');
  const toggleAllMessages = document.getElementById('toggle-allMessages');
  const toggleUserNames = document.getElementById('toggle-userNames');
  const toggleProfilePictures = document.getElementById('toggle-profilePictures');
  const toggleMediaPreview = document.getElementById('toggle-mediaPreview');
  const toggleTextInput = document.getElementById('toggle-textInput');
  const toggleAutolock = document.getElementById('toggle-autolock');
  const inputAutolock = document.getElementById('input-autolock');

  const btnLockNow = document.getElementById('btn-lock-now');
  const btnToggleSettings = document.getElementById('btn-toggle-settings');
  const btnCloseSettings = document.getElementById('btn-close-settings');
  const settingsPanel = document.getElementById('settings-panel');

  const rangeBlur = document.getElementById('range-blur');
  const labelBlurVal = document.getElementById('label-blur-val');
  const rangeDelay = document.getElementById('range-delay');
  const labelDelayVal = document.getElementById('label-delay-val');
  const inputPassword = document.getElementById('input-password');
  const btnSavePwd = document.getElementById('btn-save-pwd');
  const pwdMsg = document.getElementById('pwd-msg');

  let statusTimer = null;
  let blurWriteTimer = null;
  let delayWriteTimer = null;
  let currentHasPassword = false;
  let currentIsLocked = false;

  async function hashPassword(raw) {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const bytes = new TextEncoder().encode(raw);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
      return `sha256:${hex}`;
    }
    return raw;
  }

  function showStatus(message, isError = false) {
    if (statusTimer) clearTimeout(statusTimer);
    popupStatus.textContent = message;
    popupStatus.classList.toggle('is-error', isError);
    popupStatus.hidden = false;
    if (!isError) {
      statusTimer = setTimeout(() => {
        popupStatus.hidden = true;
      }, 2500);
    }
  }

  function readSettings(callback) {
    if (!hasChromeStorage) {
      callback({ ...memoryStore });
      return;
    }
    chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
      if (chrome.runtime.lastError) {
        showStatus('Gagal memuat pengaturan dari penyimpanan browser.', true);
        callback({ ...DEFAULT_SETTINGS });
        return;
      }
      callback(items);
    });
  }

  function writeSettings(patch, onDone) {
    if (!hasChromeStorage) {
      Object.assign(memoryStore, patch);
      if (onDone) onDone();
      return;
    }
    chrome.storage.sync.set(patch, () => {
      if (chrome.runtime.lastError) {
        showStatus('Gagal menyimpan perubahan. Coba lagi.', true);
        return;
      }
      if (onDone) onDone();
    });
  }

  function syncAutolockState(enabled) {
    inputAutolock.disabled = !enabled;
  }

  function syncPasswordControls(justSaved = false) {
    if (currentIsLocked && currentHasPassword) {
      inputPassword.disabled = true;
      btnSavePwd.disabled = true;
      inputPassword.value = '';
      inputPassword.placeholder = 'Layar sedang terkunci';
      pwdMsg.classList.remove('is-saved');
      pwdMsg.textContent = 'Buka kunci layar WhatsApp terlebih dahulu untuk mengubah password.';
      return;
    }

    inputPassword.disabled = false;
    btnSavePwd.disabled = false;
    inputPassword.placeholder = currentHasPassword
      ? 'Password baru (kosongkan untuk hapus)'
      : 'Kosongkan jika tanpa password';
    pwdMsg.classList.toggle('is-saved', justSaved);
    if (justSaved) {
      pwdMsg.textContent = currentHasPassword
        ? 'Password disimpan.'
        : 'Password dihapus (kunci tanpa PIN).';
    } else {
      pwdMsg.textContent = currentHasPassword
        ? 'Password aktif untuk kunci layar.'
        : 'Belum ada password aktif (kunci tanpa PIN).';
    }
  }

  function formatDelay(value) {
    return `${Number(value).toFixed(1)} detik`;
  }

  function openDrawer() {
    settingsPanel.hidden = false;
    popupMain.inert = true;
    btnToggleSettings.setAttribute('aria-expanded', 'true');
    btnCloseSettings.focus();
  }

  function closeDrawer() {
    settingsPanel.hidden = true;
    popupMain.inert = false;
    btnToggleSettings.setAttribute('aria-expanded', 'false');
    btnToggleSettings.focus();
  }

  btnToggleSettings.addEventListener('click', openDrawer);
  btnCloseSettings.addEventListener('click', closeDrawer);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !settingsPanel.hidden) {
      e.preventDefault();
      e.stopPropagation();
      closeDrawer();
    }
  });

  readSettings((settings) => {
    toggleLastMessagesPreview.checked = Boolean(settings.lastMessagesPreview);
    toggleAllMessages.checked = Boolean(settings.allMessages);
    toggleUserNames.checked = Boolean(settings.userNames);
    toggleProfilePictures.checked = Boolean(settings.profilePictures);
    toggleMediaPreview.checked = Boolean(settings.mediaPreview);
    toggleTextInput.checked = Boolean(settings.textInput);

    const autoMinutes = Number(settings.autoLockMinutes) || 0;
    toggleAutolock.checked = autoMinutes > 0;
    inputAutolock.value = autoMinutes > 0 ? autoMinutes : 10;
    syncAutolockState(toggleAutolock.checked);

    const blurVal = Number(settings.blurStrength) || 5;
    rangeBlur.value = blurVal;
    labelBlurVal.textContent = `${blurVal}px`;

    const rawDelay = Number(settings.unblurDelay);
    const delayVal = Number.isFinite(rawDelay) ? rawDelay : 0.4;
    rangeDelay.value = delayVal;
    labelDelayVal.textContent = formatDelay(delayVal);

    currentIsLocked = Boolean(settings.isLocked);
    currentHasPassword = Boolean(settings.lockPassword && settings.lockPassword.trim() !== '');
    inputPassword.value = '';
    syncPasswordControls(false);
  });

  const blurToggleBindings = [
    [toggleLastMessagesPreview, 'lastMessagesPreview'],
    [toggleAllMessages, 'allMessages'],
    [toggleUserNames, 'userNames'],
    [toggleProfilePictures, 'profilePictures'],
    [toggleMediaPreview, 'mediaPreview'],
    [toggleTextInput, 'textInput']
  ];

  blurToggleBindings.forEach(([el, key]) => {
    el.addEventListener('change', () => {
      writeSettings({ [key]: el.checked });
    });
  });

  if (hasChromeStorage) {
    chrome.storage.onChanged.addListener((changes, namespace) => {
      if (namespace !== 'sync') return;
      blurToggleBindings.forEach(([el, key]) => {
        if (changes[key] !== undefined) {
          el.checked = Boolean(changes[key].newValue);
        }
      });
      let passwordStateChanged = false;
      if (changes.isLocked !== undefined) {
        currentIsLocked = Boolean(changes.isLocked.newValue);
        passwordStateChanged = true;
      }
      if (changes.lockPassword !== undefined) {
        const nextPwd = changes.lockPassword.newValue;
        currentHasPassword = Boolean(nextPwd && nextPwd.trim() !== '');
        passwordStateChanged = true;
      }
      if (passwordStateChanged) {
        syncPasswordControls(false);
      }
    });
  }

  toggleAutolock.addEventListener('change', () => {
    syncAutolockState(toggleAutolock.checked);
    const minutes = toggleAutolock.checked
      ? Math.max(1, Math.min(120, parseInt(inputAutolock.value, 10) || 10))
      : 0;
    if (toggleAutolock.checked) inputAutolock.value = minutes;
    writeSettings({ autoLockMinutes: minutes });
  });

  inputAutolock.addEventListener('change', () => {
    const minutes = Math.max(1, Math.min(120, parseInt(inputAutolock.value, 10) || 10));
    inputAutolock.value = minutes;
    if (toggleAutolock.checked) {
      writeSettings({ autoLockMinutes: minutes });
    }
  });

  // Debounce slider writes to stay within Chrome's 120/min sync quota.
  rangeBlur.addEventListener('input', () => {
    const val = parseInt(rangeBlur.value, 10);
    labelBlurVal.textContent = `${val}px`;
    if (blurWriteTimer) clearTimeout(blurWriteTimer);
    blurWriteTimer = setTimeout(() => writeSettings({ blurStrength: val }), 150);
  });

  rangeBlur.addEventListener('change', () => {
    if (blurWriteTimer) clearTimeout(blurWriteTimer);
    writeSettings({ blurStrength: parseInt(rangeBlur.value, 10) });
  });

  rangeDelay.addEventListener('input', () => {
    const val = parseFloat(rangeDelay.value);
    labelDelayVal.textContent = formatDelay(val);
    if (delayWriteTimer) clearTimeout(delayWriteTimer);
    delayWriteTimer = setTimeout(() => writeSettings({ unblurDelay: val }), 150);
  });

  rangeDelay.addEventListener('change', () => {
    if (delayWriteTimer) clearTimeout(delayWriteTimer);
    writeSettings({ unblurDelay: parseFloat(rangeDelay.value) });
  });

  function savePassword() {
    readSettings(async (latest) => {
      currentIsLocked = Boolean(latest.isLocked);
      currentHasPassword = Boolean(latest.lockPassword && latest.lockPassword.trim() !== '');
      if (currentIsLocked && currentHasPassword) {
        syncPasswordControls(false);
        return;
      }

      const raw = inputPassword.value;
      const storedValue = raw.trim() !== '' ? await hashPassword(raw) : '';
      writeSettings({ lockPassword: storedValue }, () => {
        inputPassword.value = '';
        currentHasPassword = storedValue !== '';
        syncPasswordControls(true);
      });
    });
  }

  btnSavePwd.addEventListener('click', savePassword);
  inputPassword.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      savePassword();
    }
  });

  btnLockNow.addEventListener('click', () => {
    writeSettings({ isLocked: true }, () => {
      if (hasChromeStorage) {
        window.close();
      } else {
        showStatus('Layar WhatsApp Web dikunci (mode pratinjau).');
      }
    });
  });
});

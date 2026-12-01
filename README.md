# Vanity: WhatsApp Web Privacy Extension

[![Manifest V3](https://img.shields.io/badge/Manifest-V3-success?style=for-the-badge&logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/)
[![Vanilla JS & CSS](https://img.shields.io/badge/Dependencies-Zero-blue?style=for-the-badge)](manifest.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)

A Manifest V3 extension for Chromium browsers that blurs sensitive WhatsApp Web elements and provides a manual or idle-triggered lock screen during screen sharing or public use.

Instead of observing and mutating individual message nodes while scrolling, the content script toggles CSS classes and custom properties on `document.documentElement` (`styles/blur.css` + `content.js`). Navigation rails, archive rows, and composer footer buttons remain unblurred.

## Features

| Feature | Behavior |
| :--- | :--- |
| Last messages preview | Blurs recent message snippets in the left chat list |
| All messages in chat | Blurs message bubbles inside the active conversation |
| Users / group names | Blurs contact names and group titles in headers and lists |
| Profile pictures | Blurs contact and group avatars |
| Media preview | Blurs images, videos, voice notes, and stickers |
| Text input | Blurs draft text in the message composer |
| Hover to reveal | Temporarily clears the blur on hover after a configurable delay (`0` to `2.0` s) |
| Lock screen | Covers WhatsApp Web immediately (`Alt+X`) or after idle time (`1` to `120` min), with an optional password |
| Configurable blur strength | Adjusts blur intensity from `3px` to `15px` via the settings drawer |

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Alt + Z` | Toggle privacy blur on or off |
| `Alt + X` | Lock or unlock the WhatsApp Web screen |

## Installation

Works on Manifest V3 Chromium browsers (Google Chrome, Microsoft Edge, Brave, Opera, Vivaldi).

1. Clone or download this repository:
   ```bash
   git clone https://github.com/aVan1ty/WA-Privacy-by-Vanity.git
   ```
2. Open your browser's extension management page (`chrome://extensions`, `edge://extensions`, or `brave://extensions`).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the `WA-Privacy-by-Vanity` folder containing `manifest.json`.
5. Open or reload [web.whatsapp.com](https://web.whatsapp.com).

## Updating

After pulling changes or modifying files locally, open `chrome://extensions`, click the reload button on the **Vanity** card, and refresh the WhatsApp Web tab.

## Project Structure

```text
.
├── manifest.json       # Manifest V3 configuration, permissions, and keyboard commands
├── background.js       # Service worker managing badge state and shortcut commands
├── content.js          # Root-class toggle logic, idle timer, and lock overlay
├── popup/
│   ├── popup.html      # Extension popup controls and settings drawer
│   ├── popup.css       # Dark theme styles
│   └── popup.js        # Storage sync bindings and form handlers
├── styles/
│   └── blur.css        # CSS blur filters, custom properties, and control immunities
├── icons/              # Extension icons (16, 32, 48, 128 px)
└── LICENSE
```

## Privacy & Permissions

- Requests only `storage` permission and host access to `https://web.whatsapp.com/*` in `manifest.json`.
- Stores preferences locally using `chrome.storage.sync`.
- Makes zero external network requests and collects no analytics or chat data.

## License

Licensed under the [MIT License](LICENSE).
